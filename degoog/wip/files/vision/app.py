# ct-vision: clean-titles' models in one container: SigLIP 2 pictures (/score, /near, below), the reranker (/rank),
# search embeddings (/embed) and the answer chat (/chat, /chat/park), each described where it is loaded.
# Pictures, answered fast from a cache:
#   POST /score {q, urls}  -> how well each image shows the search (0..1, SigLIP's own probability) + timing
#   POST /near  {url, urls} -> the urls ordered by how alike they look to url
# Images are fetched once, embedded once (fp16 on the GPU), kept by address (LRU), so the Images row, the Images tab
# and the preview's related images all reuse the same work. Nothing is stored on disk except the model download.
import asyncio, heapq, io, ipaddress, json, os, threading, time
from collections import OrderedDict
import httpx, torch
from PIL import Image
from fastapi import FastAPI
from fastapi.responses import JSONResponse, StreamingResponse
from transformers import AutoModel, AutoProcessor, AutoTokenizer

MODEL = os.environ.get("CT_VISION_MODEL", "google/siglip2-so400m-patch14-384")  # strongest open image-text model
dev = "cuda" if torch.cuda.is_available() else "cpu"
dtype = torch.float16 if dev == "cuda" else torch.float32
torch.set_num_threads(max(1, min(4, os.cpu_count() or 1)))
T_BOOT = time.time()
# Start fast after a restart: load from the local model cache with no network calls (the network may not be up yet at
# boot, and the hub check costs seconds); download only when the cache doesn't have the model yet
def load(fn, name, **kw):
    try: return fn(name, local_files_only=True, **kw)
    except Exception: return fn(name, **kw)
model = load(AutoModel.from_pretrained, MODEL, torch_dtype=dtype, low_cpu_mem_usage=True).to(dev).eval()
proc = load(AutoProcessor.from_pretrained, MODEL)
scale = model.logit_scale.exp().item()
bias = model.logit_bias.item()
gpu = torch.cuda.get_device_name(0) if dev == "cuda" else ""
# Text: Qwen3-Reranker reads the search and each passage together and answers "does this passage meet the search?"
# (probability of "yes"): what relevance, the featured snippet and "People also ask" need
RERANK = os.environ.get("CT_RERANK_MODEL", "Qwen/Qwen3-Reranker-0.6B")
from transformers import AutoModelForCausalLM, StoppingCriteria, StoppingCriteriaList
rtok = load(AutoTokenizer.from_pretrained, RERANK, padding_side="left")
rmodel = load(AutoModelForCausalLM.from_pretrained, RERANK, torch_dtype=dtype, low_cpu_mem_usage=True).to(dev).eval()
# Meaning of a search (personalization's "topic", M2): Qwen3-Embedding reads a search and gives a unit vector; searches
# that mean the same thing point the same way. Last-token pooling, left padding, the model's own query instruction.
# Fail-soft: if it can't load, /embed answers 503 and everything else keeps working (callers fall back to exact words).
EMBED = os.environ.get("CT_EMBED_MODEL", "Qwen/Qwen3-Embedding-0.6B")
try:
    etok = load(AutoTokenizer.from_pretrained, EMBED, padding_side="left")
    emodel = load(AutoModel.from_pretrained, EMBED, torch_dtype=dtype, low_cpu_mem_usage=True).to(dev).eval()
    E_EOS = etok.convert_tokens_to_ids("<|endoftext|>")
except Exception:
    etok = emodel = None
E_TASK = "Given a web search query, retrieve relevant passages that answer the query"
E_MAX = 128  # a search is short; longer text is cut
LOAD_S = round(time.time() - T_BOOT, 1)
# Chat (v172 ⚑ "the ai summary shouldnt be off"): the snippet card's AI answer when ai-summary has no model of its own.
# Qwen3-4B-Instruct-2507 when the GPU has room for it (~8 GB fp16), else Qwen3-1.7B (non-thinking). Loaded in the
# background after start (the other models answer meanwhile; /chat says 503 "loading"), straight onto the GPU
# (device_map: the container's 6 GB RAM cap would not hold the weights). Fail-soft: no chat model = 503, nothing else
# changes.
CHAT = os.environ.get("CT_CHAT_MODEL", "Qwen/Qwen3-4B-Instruct-2507")
CHAT_SMALL = os.environ.get("CT_CHAT_SMALL", "Qwen/Qwen3-1.7B")
CH = {"name": "", "tok": None, "model": None, "state": "loading"}
# task 242: a GPU too full at start (a game, another model) used to leave the chat at "none" until the next restart, so
# every box ask answered 503 for hours: now it says "full" (asks wait for it) and tries again every 30 s until a model fits
# task 257 (Alex 2026-12-26: "i want best ai possible, if the big one not available then just say on degoog it aint
# avialble"): while a game runs the chat model leaves the GPU (/chat/park {game: 1}, sent by the PC watcher when Windows
# reports a full-screen game) and comes back when the game closes ({game: 0}). Meanwhile /chat says 503 "chat game" at
# once (a box ask doesn't wait or end it; the page shows one plain line). Kept in a file, so a restart of this service
# mid-game doesn't load the model onto the game's GPU; never ended by a timer (the watcher ends it).
GAME_F = os.environ.get("CT_GAME_FILE", "/tmp/ct-game")
GAME = {"on": os.path.exists(GAME_F)}
def load_chat(tries=10**6):
    if GAME["on"]: CH["state"] = "game"; return
    # No GPU: none (on the CPU it would not fit the container's 6 GB with the other models, and would be too slow)
    if dev != "cuda" and not os.environ.get("CT_CHAT_CPU"): CH["state"] = "none (no GPU)"; return
    for k in range(tries):
        if load_chat1() or CH["state"] != "full": return
        time.sleep(30)
NEED = {CHAT: 10.0e9, CHAT_SMALL: 4.5e9}  # free GPU bytes each needs: weights + room to answer
def load_chat1(names=(CHAT, CHAT_SMALL)):
    full = False
    for name in names:
        need = NEED.get(name, 4.5e9)
        try:
            if dev == "cuda" and torch.cuda.mem_get_info()[0] < need: full = True; continue
            tok = load(AutoTokenizer.from_pretrained, name)
            m = load(AutoModelForCausalLM.from_pretrained, name, torch_dtype=torch.float16 if dev == "cuda" else torch.bfloat16, low_cpu_mem_usage=True, device_map=dev).eval()
            CH.update(name=name, tok=tok, model=m, state="ok")
            if GAME["on"]: chat_drop(); CH["state"] = "game"  # a game began while it loaded
            return True
        except Exception:
            if dev == "cuda": torch.cuda.empty_cache()
    CH["state"] = "full" if full else "none"  # full: no room on the GPU yet (asks wait, load_chat tries again)
    return False
# v217 (NEXT task 19): prompt lookup decoding. The top box's answer is mostly copied from the results it
# reads (names, numbers, the JSON keys of the prompt), so each step drafts the next tokens from where the last words
# already occur in the prompt and the model checks them all in one pass (HF generate's prompt_lookup_num_tokens; no
# second model). Greedy output stays the same token for token (test/chat_check.py); ~2x fewer model passes on
# glance-like answers (the v217 probe). It fails soft: any error from it = plain generate from then on.
CH_LOOKUP = int(os.environ.get("CT_CHAT_LOOKUP", "10"))
# The before/after judge (the v217 review): every 5th answer, until 20 of them since start, is decoded plain, so the
# feed's spd.ai compares ms per token with and without lookup on the same GPU, model and load (mptOff vs mpt)
CH_STAT = {"lookup": CH_LOOKUP > 0, "toks": 0, "used": False, "n": 0, "plain": 0}
# v282 (NEXT task 42): the top box's answer is streamed. Emit gets the model's tokens as generate writes
# them (prompt lookup drafts arrive several at a time) and hands on only the new text: the whole answer is decoded
# again each time (a few hundred tokens: microseconds) so a character split over two tokens is never sent half.
class Emit:
    def __init__(self, tok, out, cap=10**9):
        self.tok, self.out, self.ids, self.sent, self.prompt, self.cap = tok, out, [], "", True, cap
    def put(self, v):
        if self.prompt: self.prompt = False; return  # generate's first put is the prompt
        self.ids += [int(i) for i in v.reshape(-1).tolist()]
        s = self.tok.decode(self.ids[:self.cap], skip_special_tokens=True)  # same cap as the answer returned
        if s.endswith("\ufffd") or not s.startswith(self.sent): return
        if len(s) > len(self.sent): self.out(s[len(self.sent):]); self.sent = s
    def end(self): pass
class StopOn(StoppingCriteria):
    def __init__(self, ev): self.ev = ev
    def __call__(self, ids, scores, **k): return torch.full((ids.shape[0],), self.ev.is_set(), dtype=torch.bool, device=ids.device)
# emit (streamed answers): called with each new piece of text; stop (a threading.Event): set when nobody reads any more
def chat(messages, max_new, emit=None, stop=None):
    tok, m = CH["tok"], CH["model"]
    if m is None: raise RuntimeError("chat parked")  # an ask queued before /chat/park
    try: text = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True, enable_thinking=False)
    except TypeError: text = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    x = tok(text, return_tensors="pt", truncation=True, max_length=6000).to(dev)
    kw = dict(max_new_tokens=max_new, do_sample=False, pad_token_id=tok.pad_token_id or tok.eos_token_id)
    if stop is not None: kw["stopping_criteria"] = StoppingCriteriaList([StopOn(stop)])
    with torch.inference_mode():
        out = None
        CH_STAT["n"] += 1
        plain = CH_STAT["plain"] < 20 and CH_STAT["n"] % 5 == 0
        if plain: CH_STAT["plain"] += 1
        if CH_STAT["lookup"] and not plain:
            em = Emit(tok, emit, max_new) if emit else None
            try: out = m.generate(**x, prompt_lookup_num_tokens=CH_LOOKUP, **({"streamer": em} if em else {}), **kw)
            except Exception:
                if em is not None and em.sent: raise  # text already went out: never write it twice
                CH_STAT["lookup"] = False
        CH_STAT["used"] = out is not None
        if out is None: out = m.generate(**x, **({"streamer": Emit(tok, emit, max_new)} if emit else {}), **kw)
    new = out[0][x["input_ids"].shape[1]:][:max_new]  # a lookup step can run a few tokens past the cap
    CH_STAT["toks"] = int(new.shape[0])
    return tok.decode(new, skip_special_tokens=True).strip()
R_YES, R_NO = rtok.convert_tokens_to_ids("yes"), rtok.convert_tokens_to_ids("no")
R_PRE = rtok.encode('<|im_start|>system\nJudge whether the Document meets the requirements based on the Query and the Instruct provided. Note that the answer can only be "yes" or "no".<|im_end|>\n<|im_start|>user\n', add_special_tokens=False)
R_SUF = rtok.encode("<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n", add_special_tokens=False)
R_TASK = "Given a web search query, retrieve relevant passages that answer the query"
R_MAX = 512
R_TOK = int(os.environ.get("CT_RERANK_TOKENS", "24576"))  # padded tokens per GPU pass (0.6B fp16: well inside 16 GB)

@torch.inference_mode()
def rerank(q, docs, tasks=None):
    # tasks: one instruction per doc (None = the default retrieval task), so many different questions share one pass
    # Tokenize everything once, sort by length and cut into batches of at most R_TOK padded tokens: a search's 60-90
    # passages take 1-3 GPU passes instead of 4-6, with almost no padding. Only the last position's logits are kept.
    pairs = [f"<Instruct>: {(tasks[k] if tasks and tasks[k] else R_TASK)}\n<Query>: {q}\n<Document>: {d}" for k, d in enumerate(docs)]
    ids = rtok(pairs, padding=False, truncation="longest_first", return_attention_mask=False, max_length=R_MAX - len(R_PRE) - len(R_SUF), add_special_tokens=False)["input_ids"]
    ids = [R_PRE + x + R_SUF for x in ids]
    order = sorted(range(len(ids)), key=lambda k: len(ids[k]))
    out = [0.0] * len(ids)
    i = 0
    while i < len(order):
        j = i + 1
        while j < len(order) and len(ids[order[j]]) * (j + 1 - i) <= R_TOK: j += 1
        grp = order[i:j]
        x = rtok.pad({"input_ids": [ids[k] for k in grp]}, padding=True, return_tensors="pt").to(dev)
        h = rmodel.model(**x).last_hidden_state[:, -1, :]
        logits = rmodel.lm_head(h)
        two = torch.stack([logits[:, R_NO], logits[:, R_YES]], dim=1).float()
        for k, p in zip(grp, torch.nn.functional.softmax(two, dim=1)[:, 1].cpu().tolist()): out[k] = p
        i = j
    return out

@torch.inference_mode()
def embed(texts, task=None):
    # One batched pass; the end-of-text token is appended by hand so pooling reads the same token whatever the
    # tokenizer version does with special tokens
    pre = f"Instruct: {task or E_TASK}\nQuery:"
    ids = etok([pre + t for t in texts], padding=False, truncation=True, max_length=E_MAX - 1, return_attention_mask=False, add_special_tokens=False)["input_ids"]
    x = etok.pad({"input_ids": [i + [E_EOS] for i in ids]}, padding=True, return_tensors="pt").to(dev)
    h = emodel(**x).last_hidden_state[:, -1]
    return torch.nn.functional.normalize(h.float(), dim=-1).cpu()

class LRU(OrderedDict):
    def __init__(self, n): super().__init__(); self.n = n
    def get1(self, k):
        v = super().get(k)
        if v is not None: self.move_to_end(k)
        return v
    def put(self, k, v):
        self[k] = v; self.move_to_end(k)
        while len(self) > self.n: self.popitem(last=False)

IMG = LRU(40000)   # url -> unit embedding (cpu fp16), or False when the image can't be read
TXT = LRU(4000)    # query -> unit embedding
EMB = LRU(20000)   # (task, text) -> meaning vector (fp16 bytes, base64)
elock = asyncio.Lock()  # embedding model
# chat model (v282, task 42): one answer at a time on the GPU, taken in priority order instead of arrival order:
# pri 0 = an answer someone is looking at (the top box, a follow-up), 1 = page asks (facts), 2 = background (shapes,
# probes). Within one priority the NEWEST goes first: after a few quick searches the one on screen is the last asked,
# the older ones still finish (kept for back/reload) but never ahead of it. Was FIFO: the feed's ai.gl wait p50 4.0 s /
# p90 13.3 s and ai.sum 4.9 / 19.5 s (v281) was the biggest part of the box's 3.7 s.
# v323 (NEXT task 19): ...and it takes the GPU back. The feed (v321, aiw n 63): first p50 4.8 s, of it wait p50 1.85 s /
# p90 7.8 s = the box waited for a whole answer already running (a probe at pri 2, or the search Alex just left), since
# a model run was never stopped. Now a streamed run (it has a stop event) is stopped at its next token when an ask comes
# that it would have let go first: a lower pri number, or a pri-0 ask for a NEWER search (t = when its search started,
# so a stopped answer asking again never stops the newer one). The stopped stream ends with {"err": "Preempted"} and
# the caller asks again (greedy: the same words; only the part past what it showed is new). acquire -> the pri of the
# run holding the GPU when this ask came (-1 free): the feed's spd.ai.aiw held says what the box waits behind.
class PLock:
    def __init__(self): self.busy, self.q, self.cur = False, [], None
    async def acquire(self, pri=1, job=None, t=None):
        me = (pri, -(t if t is not None else time.time() * 1000), job)
        if not self.busy and not self.q: self.busy = True; self.cur = me; return -1
        c = self.cur
        held = c[0] if c else -1
        if c and c[2] is not None and not c[2].get("fin") and (pri < c[0] or (pri == 0 == c[0] and me[1] < c[1])): c[2]["pre"] = True; c[2]["stop"].set()
        f = asyncio.get_running_loop().create_future()
        heapq.heappush(self.q, (me[0], me[1], id(f), f, me))
        try: await f
        except asyncio.CancelledError:
            if f.done() and not f.cancelled(): self.release()  # handed the GPU just as the caller left: pass it on
            raise
        return held
    def release(self):
        while self.q:
            e = heapq.heappop(self.q)
            if not e[3].done(): self.cur = e[4]; e[3].set_result(True); return
        self.busy, self.cur = False, None
clock = PLock()
lock = asyncio.Lock()   # image model
rlock = asyncio.Lock()  # reranker
# audit SB24: picture URLs come from the page and from engines, so every request (redirects too) must go to a public
# address: a name resolving to this machine, the container network or the home network is refused (kept 10 min per host)
class NotPublic(Exception): pass
PUB = {}
async def public_only(request):
    h = request.url.host
    hit = PUB.get(h)
    if hit is None or time.time() - hit[1] > 600:
        try:
            infos = await asyncio.get_running_loop().getaddrinfo(h, None)
            ok = bool(infos) and all(ipaddress.ip_address(i[4][0].split("%")[0]).is_global for i in infos)
        except Exception:
            ok = False
        if len(PUB) > 5000: PUB.clear()
        hit = PUB[h] = (ok, time.time())
    if not hit[0]: raise NotPublic(h)
http = httpx.AsyncClient(timeout=httpx.Timeout(2.5, connect=1.5), follow_redirects=True, limits=httpx.Limits(max_connections=48), event_hooks={"request": [public_only]},
                         headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Accept": "image/avif,image/webp,image/*,*/*;q=0.8"})
app = FastAPI()

async def fetch(url):
    try:
        r = await http.get(url)
        if r.status_code != 200 or len(r.content) > 8_000_000: return None
        im = Image.open(io.BytesIO(r.content)); im.draft("RGB", (448, 448))
        return im.convert("RGB")
    except (httpx.TransportError, httpx.TimeoutException):
        return "retry"  # slow or unreachable once: not cached as a bad picture (audit SB15)
    except Exception:
        return None

@torch.inference_mode()
def embed_images(ims):
    out = []
    for i in range(0, len(ims), 32):
        x = proc(images=ims[i:i + 32], return_tensors="pt")["pixel_values"].to(dev, dtype)
        e = model.get_image_features(pixel_values=x)
        out.append(torch.nn.functional.normalize(e.float(), dim=-1).half().cpu())
    return torch.cat(out) if out else torch.empty(0)

@torch.inference_mode()
def embed_text(q):
    t = TXT.get1(q)
    if t is not None: return t
    x = proc(text=[f"a photo of {q.lower()}."], padding="max_length", max_length=64, truncation=True, return_tensors="pt").to(dev)
    e = torch.nn.functional.normalize(model.get_text_features(**x).float(), dim=-1)[0].half().cpu()
    TXT.put(q, e)
    return e

async def ensure(urls, budget):
    # Fetch what isn't cached (in parallel, within the time budget), then embed in one batch on the GPU
    todo = list(dict.fromkeys(u for u in urls if IMG.get1(u) is None))
    if todo:
        tasks = [asyncio.create_task(fetch(u)) for u in todo]
        done, pending = await asyncio.wait(tasks, timeout=budget)
        for t in pending: t.cancel()
        got = [(u, t.result()) for u, t in zip(todo, tasks) if t in done]
        ok = [(u, im) for u, im in got if im is not None and im != "retry"]
        for u, im in got:
            if im is None: IMG.put(u, False)
        if ok:
            async with lock:
                embs = await asyncio.to_thread(embed_images, [im for _, im in ok])
            for (u, _), e in zip(ok, embs): IMG.put(u, e)
    return [IMG.get1(u) for u in urls]

@app.on_event("startup")
async def warm():
    # First GPU calls compile kernels and take seconds; do that now, not on the first search
    try:
        async with rlock:
            await asyncio.to_thread(rerank, "warm up", ["warm up passage about a warm up query " * (3 + k) for k in range(48)])
        async with lock:
            await asyncio.to_thread(embed_images, [Image.new("RGB", (384, 384))] * 4)
            await asyncio.to_thread(embed_text, "warm up")
        if emodel is not None:
            async with elock:
                await asyncio.to_thread(embed, ["warm up"] * 8)
    except Exception:
        pass
    # the chat model last, in the background: everything above is already answering while it loads
    asyncio.get_running_loop().run_in_executor(None, load_chat)
    asyncio.get_running_loop().create_task(chat_up())

# task 252: the small chat model (loaded when the GPU was nearly full: a game, another model) stayed for good, so the AI
# answered with Qwen3-1.7B for days after the room came back. Now it swaps up to the big one once the GPU has room for
# it counting the small one's own memory, and only when nobody is using it: no search, card or answer for UP_IDLE s
# (so a search is never slowed by the load) and the GPU itself idle (a game running holds its memory and keeps it busy,
# so the swap never takes memory or time from one). Checked every UP_EVERY s (one memory read, no network). The swap
# holds the chat queue: a box ask in the middle waits for the new model (chat_wait); if the big one fails to load the
# small one comes back.
UP_IDLE, UP_EVERY = float(os.environ.get("CT_CHAT_UP_IDLE", "300")), float(os.environ.get("CT_CHAT_UP_EVERY", "60"))
ACT = {"t": time.time()}  # last search/card/answer (any route that uses the GPU)
def gpu_busy():
    try: return dev == "cuda" and torch.cuda.utilization() > 15
    except Exception: return False  # no NVML in the container: the free memory and idle time decide
def model_bytes(m):
    try: return sum(p.numel() * p.element_size() for p in m.parameters())
    except Exception: return 0
def up_due():
    if CH["name"] != CHAT_SMALL or CH["state"] != "ok" or CH["model"] is None or CHAT == CHAT_SMALL: return False
    if time.time() - ACT["t"] < UP_IDLE or dev != "cuda" or gpu_busy(): return False
    try: free = torch.cuda.mem_get_info()[0]
    except Exception: return False
    return free + model_bytes(CH["model"]) >= NEED[CHAT]
def chat_drop():
    CH.update(model=None, tok=None, state="loading")
    import gc; gc.collect()
    if dev == "cuda": torch.cuda.empty_cache()
async def chat_up1():
    if not up_due(): return False
    await clock.acquire(0, None, 0)  # waits for a running answer; asks that come meanwhile queue behind the swap
    try:
        if not up_due(): return False
        chat_drop()
        if await asyncio.to_thread(load_chat1, (CHAT,)): return True
        if dev == "cuda": torch.cuda.empty_cache()
        await asyncio.to_thread(load_chat1, (CHAT_SMALL,))  # the big one did not fit after all: the small one again
        return False
    finally: clock.release()
async def chat_up():
    while True:
        await asyncio.sleep(UP_EVERY)
        try: await chat_up1()
        except Exception: pass

def vram():
    try: return int(torch.cuda.mem_get_info()[0] // 2**20) if dev == "cuda" else 0
    except Exception: return 0

@app.get("/health")
async def health():
    return {"ok": True, "device": dev, "gpu": gpu, "vram": vram(), "model": MODEL, "rerank": RERANK, "embed": EMBED if emodel is not None else "", "chat": CH["name"], "chat_state": CH["state"], "cached": len(IMG), "load_s": LOAD_S, "up_s": round(time.time() - T_BOOT)}

# v335 (task 95): the llama.cpp probe needs the GPU memory the chat model holds (the real ct-llm would
# replace it, so the probe runs the way it would: chat model out, llama.cpp in). /chat/park {on: 1} waits for the
# running answer, unloads the model (/chat then says 503 "chat parked"); {on: 0} loads it again once the GPU has room
# for the model it had (the probe's llama.cpp container may still be stopping). A park left on 20 min ends by itself
# (the caller died mid-probe), so the AI can never stay off.
PARK = {"at": 0.0}
def reload_chat(want=None):
    want = want or NEED.get(CH["name"], 4.5e9)
    for _ in range(90):
        if dev != "cuda" or torch.cuda.mem_get_info()[0] >= want: break
        time.sleep(1)
    load_chat()
def unpark_after(at):
    time.sleep(1200)
    if CH["state"] == "parked" and PARK["at"] == at: CH["state"] = "loading"; reload_chat()

@app.post("/chat/park")
async def chat_park(body: dict):
    loop = asyncio.get_running_loop()
    if body.get("on"):
        if CH["model"] is not None:
            await clock.acquire(0, None, 0)  # behind the box's asks, ahead of facts/background; never stops a running one
            try:
                CH.update(model=None, tok=None, state="parked")
                import gc; gc.collect()
                if dev == "cuda": torch.cuda.empty_cache()
            finally: clock.release()
            PARK["at"] = time.time()
            loop.run_in_executor(None, unpark_after, PARK["at"])
    elif CH["state"] == "parked":
        CH["state"] = "loading"
        loop.run_in_executor(None, reload_chat)
    return {"ok": True, "chat": CH["name"], "chat_state": CH["state"], "vram": vram()}

@app.post("/chat/game")
async def chat_game(body: dict):
    on = bool(body.get("on"))
    if on and not GAME["on"]:
        GAME["on"] = True
        try: open(GAME_F, "w").close()
        except Exception: pass
        await clock.acquire(0, None, 0)  # waits for a running answer (seconds), then the model goes
        try:
            chat_drop(); CH["state"] = "game"
        finally: clock.release()
    elif not on and GAME["on"]:
        GAME["on"] = False
        try: os.remove(GAME_F)
        except Exception: pass
        if CH["model"] is None and not CH["state"].startswith("none"):
            CH["state"] = "loading"
            asyncio.get_running_loop().run_in_executor(None, reload_chat, NEED.get(CHAT, 10e9))  # the big one: the game's memory may take a moment to go
    return {"ok": True, "game": GAME["on"], "chat": CH["name"], "chat_state": CH["state"], "vram": vram()}

@app.post("/score")
async def score(body: dict):
    ACT["t"] = time.time()
    t0 = time.perf_counter()
    q = str(body.get("q") or "")[:200]
    urls = [str(u)[:2000] for u in (body.get("urls") or [])][:300]
    budget = min(4.0, max(0.3, float(body.get("budget") or 1.5)))
    if not q or not urls: return {"p": [], "ms": 0, "device": dev}
    embs = await ensure(urls, budget)
    async with lock:
        te = await asyncio.to_thread(embed_text, q)
    p = []
    for e in embs:
        if e is None or e is False: p.append(None); continue
        logit = float((e.float() @ te.float()).item()) * scale + bias
        p.append(round(1 / (1 + pow(2.718281828, -logit)), 5))
    return {"p": p, "ms": round((time.perf_counter() - t0) * 1000), "device": dev}

@app.post("/near")
async def near(body: dict):
    ACT["t"] = time.time()
    t0 = time.perf_counter()
    url = str(body.get("url") or "")[:2000]
    urls = [str(u)[:2000] for u in (body.get("urls") or [])][:300]
    if not url or not urls: return {"sim": [], "ms": 0}
    embs = await ensure([url] + urls, float(body.get("budget") or 1.0))
    a = embs[0]
    sim = [None if (a is None or a is False or e is None or e is False) else round(float((a.float() @ e.float()).item()), 4) for e in embs[1:]]
    return {"sim": sim, "ms": round((time.perf_counter() - t0) * 1000)}

@app.post("/rank")
async def rank(body: dict):
    ACT["t"] = time.time()
    t0 = time.perf_counter()
    q = str(body.get("q") or "")[:300]
    docs = [str(d)[:1500] for d in (body.get("docs") or [])][:96]
    tasks = body.get("tasks")
    tasks = [str(t or "")[:300] for t in tasks][:len(docs)] if isinstance(tasks, list) else None
    if tasks is not None: tasks += [""] * (len(docs) - len(tasks))
    if not q or not docs: return {"s": [], "ms": 0}
    async with rlock:
        t1 = time.perf_counter()
        s = await asyncio.to_thread(rerank, q, docs, tasks)
    t2 = time.perf_counter()
    # ms = whole call; wait = time queued behind other reranker calls; gpu = the model's own time
    return {"s": [round(x, 4) for x in s], "ms": round((t2 - t0) * 1000), "wait": round((t1 - t0) * 1000), "gpu": round((t2 - t1) * 1000)}

@app.post("/embed")
async def embed_route(body: dict):
    ACT["t"] = time.time()
    # {q: [texts], task?} -> {v: [base64 of little-endian fp16 unit vectors], dim, model, ms}; cached by text
    import base64, numpy as np
    t0 = time.perf_counter()
    if emodel is None: return JSONResponse({"error": "no embed model"}, status_code=503)
    task = str(body.get("task") or "")[:300] or None
    qs = [str(q)[:400] for q in (body.get("q") or [])][:64]
    todo = list(dict.fromkeys(q for q in qs if EMB.get1((task, q)) is None))
    if todo:
        async with elock:
            vs = await asyncio.to_thread(embed, todo, task)
        for q, v in zip(todo, vs): EMB.put((task, q), base64.b64encode(v.numpy().astype("<f2").tobytes()).decode())
    return {"v": [EMB.get1((task, q)) for q in qs], "dim": int(emodel.config.hidden_size), "model": EMBED, "ms": round((time.perf_counter() - t0) * 1000)}

@app.post("/chat")
async def chat_route(body: dict):
    ACT["t"] = time.time()
    # {messages: [{role, content}], max_tokens?, pri?, stream?} -> {text, model, ms}; 503 while loading or with no chat
    # model. stream (v282): application/x-ndjson lines {"d": new text} as it is written, then {"end": 1, model, wait,
    # gen, first, toks, lookup} or {"err": name} (the caller keeps what it got and decides)
    t0 = time.perf_counter()
    try: pri = max(0, min(2, int(body.get("pri", 1))))
    except Exception: pri = 1
    if CH["model"] is None and not await chat_wait(pri): return JSONResponse({"error": "chat " + CH["state"]}, status_code=503)
    msgs = [{"role": str(m.get("role") or "user")[:20], "content": str(m.get("content") or "")[:24000]} for m in (body.get("messages") or []) if isinstance(m, dict)][:12]
    if not msgs: return {"text": "", "model": CH["name"], "ms": 0}
    n = max(16, min(800, int(body.get("max_tokens") or 300)))
    try: tj = float(body["t"]) if body.get("t") is not None else None
    except Exception: tj = None
    if body.get("stream"): return StreamingResponse(chat_stream(msgs, n, pri, t0, tj), media_type="application/x-ndjson")
    (text, toks, used), t1 = await held_run(pri, lambda stop: (chat(msgs, n, stop=stop), CH_STAT["toks"], CH_STAT["used"]), tj)
    t2 = time.perf_counter()
    # v217: gen = the model's own time, wait = queued behind other chat calls, toks = tokens written, lookup = prompt
    # lookup decoding in use (the feed's spd.ai shows ms per token before/after)
    return {"text": text, "model": CH["name"], "ms": round((t2 - t0) * 1000), "wait": round((t1 - t0) * 1000), "gen": round((t2 - t1) * 1000), "toks": toks, "lookup": used}

# task 242: a whole (not streamed) ask - cards, facts, background jobs - held the GPU to its end, so the box's answer
# queued behind it (feed spd.ai.aiw wait p90 ~8 s). Now it can be stopped like a stream: a box ask that comes while it
# runs stops it at its next token, and it runs again after (greedy: the same words). fn(stop) -> its result.
async def held_run(pri, fn, tj=None):
    while True:
        stop = threading.Event()
        job = {"stop": stop, "pre": False}
        await clock.acquire(pri, job, tj)
        try:
            t1 = time.perf_counter()
            r = await asyncio.to_thread(fn, stop)
            if not job["pre"]: job["fin"] = True; return r, t1
        finally: clock.release()
# task 242 (task 234: 406 http 503 on 1028 answers): /chat said 503 at once while its model loaded, was parked or found
# the GPU full. A box ask (pri 0: someone is looking) waits for the model instead, and ends a park at once; others still
# hear 503 at once (they never hold a person up). True = the model is there.
async def chat_wait(pri, ms=8000):  # under the caller's 10 s for first words; longer loads: 503, the caller waits on /health
    if pri != 0 or CH["state"].startswith("none") or GAME["on"]: return False
    if CH["state"] == "parked":
        CH["state"] = "loading"
        asyncio.get_running_loop().run_in_executor(None, reload_chat)
    end = time.time() + ms / 1000
    while CH["model"] is None and time.time() < end and not CH["state"].startswith("none"): await asyncio.sleep(0.25)
    return CH["model"] is not None
async def chat_stream(msgs, n, pri, t0, tj=None):
    loop = asyncio.get_running_loop()
    q, stop, st = asyncio.Queue(), threading.Event(), {}
    job = {"stop": stop, "pre": False}
    held = await clock.acquire(pri, job, tj)
    t1 = time.perf_counter()
    def run():
        try: chat(msgs, n, emit=lambda d: loop.call_soon_threadsafe(q.put_nowait, d), stop=stop); job["fin"] = True; st.update(toks=CH_STAT["toks"], used=CH_STAT["used"])
        except Exception as e: loop.call_soon_threadsafe(q.put_nowait, e)
        finally: loop.call_soon_threadsafe(q.put_nowait, None)
    fut = loop.run_in_executor(None, run)
    fut.add_done_callback(lambda _: loop.call_soon_threadsafe(clock.release))  # the GPU is free once the model stopped
    first = None
    try:
        while True:
            d = await q.get()
            if d is None: break
            if isinstance(d, Exception): yield json.dumps({"err": type(d).__name__}) + "\n"; return
            if first is None: first = round((time.perf_counter() - t1) * 1000)
            yield json.dumps({"d": d}) + "\n"
        if job["pre"]: yield json.dumps({"err": "Preempted"}) + "\n"; return
        t2 = time.perf_counter()
        yield json.dumps({"end": 1, "model": CH["name"], "ms": round((t2 - t0) * 1000), "wait": round((t1 - t0) * 1000), "gen": round((t2 - t1) * 1000), "first": first, "toks": st.get("toks", 0), "lookup": st.get("used", False), "held": held}) + "\n"
    finally:
        stop.set()  # the reader left (or the answer is done): the model stops writing

@app.exception_handler(Exception)
async def err(_, e):
    return JSONResponse({"error": type(e).__name__}, status_code=500)
