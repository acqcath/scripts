# ct-vision: clean-titles' two small text models on the GPU: the reranker (/rank) and search embeddings (/embed), each
# described where it is loaded. Task 278 (the layout task 277 picked): the answer chat is the 35B in Basalt on Windows
# (degoog calls it directly; server/08-vision.js), so the chat models and their park/game/swap code are gone, and so is
# the SigLIP picture check (/score, /near): no room for it on the card beside the 35B, and 30-150x too slow on the
# processor (found/277.md). Those routes now answer 404 at once and the page keeps its word rules.
# These two load BEFORE Basalt takes the card: Basalt fills whatever is free when it loads.
import asyncio, ctypes, gc, os, time
from collections import OrderedDict
import torch
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from transformers import AutoModel, AutoModelForCausalLM, AutoTokenizer

dev = "cuda" if torch.cuda.is_available() else "cpu"
dtype = torch.float16 if dev == "cuda" else torch.float32
torch.set_num_threads(max(1, min(4, os.cpu_count() or 1)))
T_BOOT = time.time()
# Task 361.1: loading a model builds its weights in the CPU heap first; after .to(cuda) glibc keeps those freed pages
# (1 GB resident + 0.5 GB swapped measured on the PC) inside the podman VM's 4 GB, whose full swap stalled `podman`
# and `wsl` for a whole task run. give_back() hands the freed heap back to the system.
def give_back():
    gc.collect()
    try: ctypes.CDLL("libc.so.6").malloc_trim(0)
    except Exception: pass
# Start fast after a restart: load from the local model cache with no network calls (the network may not be up yet at
# boot, and the hub check costs seconds); download only when the cache doesn't have the model yet
def load(fn, name, **kw):
    try: return fn(name, local_files_only=True, **kw)
    except Exception: return fn(name, **kw)
gpu = torch.cuda.get_device_name(0) if dev == "cuda" else ""
# Text: Qwen3-Reranker reads the search and each passage together and answers "does this passage meet the search?"
# (probability of "yes"): what relevance, the featured snippet and "People also ask" need
RERANK = os.environ.get("CT_RERANK_MODEL", "Qwen/Qwen3-Reranker-0.6B")
rtok = load(AutoTokenizer.from_pretrained, RERANK, padding_side="left")
rmodel = load(AutoModelForCausalLM.from_pretrained, RERANK, torch_dtype=dtype, low_cpu_mem_usage=True).to(dev).eval()
give_back()
# Meaning of a search (personalization's "topic", M2): Qwen3-Embedding reads a search and gives a unit vector; searches
# that mean the same thing point the same way. Last-token pooling, left padding, the model's own query instruction.
# Fail-soft: if it can't load, /embed answers 503 and everything else keeps working (callers fall back to exact words).
EMBED = os.environ.get("CT_EMBED_MODEL", "Qwen/Qwen3-Embedding-0.6B")
try:
    etok = load(AutoTokenizer.from_pretrained, EMBED, padding_side="left")
    emodel = load(AutoModel.from_pretrained, EMBED, torch_dtype=dtype, low_cpu_mem_usage=True).to(dev).eval()
    give_back()
    E_EOS = etok.convert_tokens_to_ids("<|endoftext|>")
except Exception:
    etok = emodel = None
E_TASK = "Given a web search query, retrieve relevant passages that answer the query"
E_MAX = 128  # a search is short; longer text is cut
LOAD_S = round(time.time() - T_BOOT, 1)
R_YES, R_NO = rtok.convert_tokens_to_ids("yes"), rtok.convert_tokens_to_ids("no")
R_PRE = rtok.encode('<|im_start|>system\nJudge whether the Document meets the requirements based on the Query and the Instruct provided. Note that the answer can only be "yes" or "no".<|im_end|>\n<|im_start|>user\n', add_special_tokens=False)
R_SUF = rtok.encode("<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n", add_special_tokens=False)
R_TASK = "Given a web search query, retrieve relevant passages that answer the query"
R_MAX = 512
R_TOK = int(os.environ.get("CT_RERANK_TOKENS", "4096"))  # padded tokens per GPU pass: task 277 measured 4,096 beside the 35B (0.13 s p50, 2.9 GB peak)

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

EMB = LRU(20000)   # (task, text) -> meaning vector (fp16 bytes, base64)
elock = asyncio.Lock()  # embedding model
class PrioLock:
    # reranker lock: the waiting call with the lowest p goes first (ties: arrival order), so Web's /rank (p 0)
    # does not queue behind Images/News/Forums ranks (p 1) that arrived earlier
    def __init__(self): self.busy = False; self.q = []; self.n = 0
    async def acquire(self, p=1):
        if not self.busy and not self.q: self.busy = True; return
        import heapq
        f = asyncio.get_running_loop().create_future(); self.n += 1
        e = (p, self.n, f); heapq.heappush(self.q, e)
        try: await f
        except BaseException:
            if f.done() and not f.cancelled(): self.release()
            elif e in self.q: self.q.remove(e); heapq.heapify(self.q)
            raise
    def release(self):
        import heapq
        while self.q:
            _, _, f = heapq.heappop(self.q)
            if not f.done(): f.set_result(True); return
        self.busy = False
rlock = PrioLock()  # reranker
app = FastAPI()

@app.on_event("startup")
async def warm():
    # First GPU calls compile kernels and take seconds; do that now, not on the first search
    try:
        await rlock.acquire()
        try:
            await asyncio.to_thread(rerank, "warm up", ["warm up passage about a warm up query " * (3 + k) for k in range(48)])
        finally: rlock.release()
        if emodel is not None:
            async with elock:
                await asyncio.to_thread(embed, ["warm up"] * 8)
        give_back()
    except Exception:
        pass

def vram():
    try: return int(torch.cuda.mem_get_info()[0] // 2**20) if dev == "cuda" else 0
    except Exception: return 0

@app.get("/health")
async def health():
    return {"ok": True, "device": dev, "gpu": gpu, "vram": vram(), "rerank": RERANK, "embed": EMBED if emodel is not None else "", "load_s": LOAD_S, "up_s": round(time.time() - T_BOOT)}

@app.post("/rank")
async def rank(body: dict):
    t0 = time.perf_counter()
    q = str(body.get("q") or "")[:300]
    docs = [str(d)[:1500] for d in (body.get("docs") or [])][:96]
    tasks = body.get("tasks")
    tasks = [str(t or "")[:300] for t in tasks][:len(docs)] if isinstance(tasks, list) else None
    if tasks is not None: tasks += [""] * (len(docs) - len(tasks))
    if not q or not docs: return {"s": [], "ms": 0}
    try: prio = 0 if int(body.get("p") or 1) <= 0 else 1
    except Exception: prio = 1
    await rlock.acquire(prio)
    try:
        t1 = time.perf_counter()
        s = await asyncio.to_thread(rerank, q, docs, tasks)
    finally: rlock.release()
    t2 = time.perf_counter()
    # ms = whole call; wait = time queued behind other reranker calls; gpu = the model's own time
    return {"s": [round(x, 4) for x in s], "ms": round((t2 - t0) * 1000), "wait": round((t1 - t0) * 1000), "gpu": round((t2 - t1) * 1000)}

@app.post("/embed")
async def embed_route(body: dict):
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

@app.exception_handler(Exception)
async def err(_, e):
    return JSONResponse({"error": type(e).__name__}, status_code=500)
