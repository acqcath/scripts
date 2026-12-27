# Task 257: the chat model leaves the GPU while a game runs, run from vision/app.py's own code on a fake model (stdlib
# only, no torch):
# 1. on: /chat/game {on: 1} unloads the model; /chat says 503 "chat game" at once, even to a box ask (no waiting)
# 2. a restart in between: the service starts again mid-game and does not load the model (the file kept the state)
# 3. off: /chat/game {on: 0} loads the big model again and /chat answers
# 4. a game that begins while the model is loading: the model leaves as soon as it is in
#   python3 test/game_park_check.py files/vision/app.py
import asyncio, heapq, os, re, sys, tempfile, threading, time

src = open(sys.argv[1], encoding="utf8").read()
def grab(name, kind="def"):
    m = re.search(rf"^((?:@app\.\w+\(.*\)\n)?(?:async )?{kind} {name}\b.*\n(?:(?:    .*)?\n)+)", src, re.M)
    assert m, f"{name} not in app.py"
    return re.sub(r"^@app\..*\n", "", m.group(1))
class Resp:
    def __init__(self, d, status_code=200): self.d, self.status_code = d, status_code
class Cuda:
    def mem_get_info(self): return (14 * 2**30, 16 * 2**30)
    def empty_cache(self): pass
class Torch: cuda, float16, bfloat16 = Cuda(), "f16", "bf16"
loads = []
class Model:
    def eval(self): return self
class Auto:
    @staticmethod
    def from_pretrained(name, **k): loads.append(name); time.sleep(0.05); return Model()
def chat(messages, max_new, emit=None, stop=None): return "an answer"
gf = os.path.join(tempfile.mkdtemp(), "ct-game")
os.environ["CT_GAME_FILE"] = gf
def boot():
    # a fresh start of the service: the module's state as app.py builds it, then its startup load
    g = {"asyncio": asyncio, "heapq": heapq, "threading": threading, "time": time, "os": os, "JSONResponse": Resp, "StreamingResponse": None,
         "chat": chat, "CH": {"model": None, "tok": None, "name": "", "state": "loading"}, "CH_STAT": {"toks": 0, "used": False}, "ACT": {"t": 0},
         "torch": Torch, "dev": "cuda", "CHAT": "big", "CHAT_SMALL": "small", "load": lambda f, name, **k: f(name, **k),
         "AutoTokenizer": Auto, "AutoModelForCausalLM": Auto, "vram": lambda: 0}
    m = re.search(r"^GAME_F = .*\nGAME = .*\n", src, re.M)
    assert m, "no game state (GAME_F, GAME) in app.py"
    exec(m.group(0), g)
    exec(grab("PLock", "class"), g)
    exec("clock = PLock()", g)
    exec(re.search(r"^NEED = .*\n", src, re.M).group(0), g)
    for f in ("load_chat", "load_chat1", "chat_drop", "reload_chat", "held_run", "chat_wait", "chat_stream", "chat_route", "chat_game"): exec(grab(f), g)
    g["load_chat"]()
    return g
ask = lambda g, pri=0: g["chat_route"]({"messages": [{"role": "user", "content": "q"}], "pri": pri})

g = boot()
assert g["CH"]["state"] == "ok" and g["CH"]["name"] == "big" and loads == ["big", "big"], (g["CH"], loads)
loads.clear()
async def on():
    r = await g["chat_game"]({"on": 1})
    t0 = time.time()
    a = await ask(g)
    return r, a, time.time() - t0
r, a, s = asyncio.run(on())
assert r["game"] and g["CH"]["model"] is None and g["CH"]["state"] == "game", ("the model stayed on the GPU", r, g["CH"])
assert isinstance(a, Resp) and a.status_code == 503 and a.d == {"error": "chat game"}, ("a box ask during a game", vars(a) if isinstance(a, Resp) else a)
assert s < 0.5 and not loads, ("a box ask waited for the model or loaded it during a game", s, loads)
print("on: the model left the GPU; a box ask hears 'chat game' at once:", round(s, 3), "s")

g = boot()  # the service restarts while the game still runs
time.sleep(0.2)
assert g["CH"]["state"] == "game" and g["CH"]["model"] is None and not loads, ("a restart mid-game loaded the model", g["CH"], loads)
print("a restart in between keeps the model off the GPU")

async def off():
    r = await g["chat_game"]({"on": 0})
    for _ in range(100):
        if g["CH"]["state"] == "ok": break
        await asyncio.sleep(0.02)
    return r, await ask(g)
r, a = asyncio.run(off())
assert not r["game"] and not os.path.exists(gf), r
assert g["CH"]["state"] == "ok" and g["CH"]["name"] == "big" and isinstance(a, dict) and a["text"] == "an answer", ("the model did not come back after the game", g["CH"], a)
print("off: the big model is back and answers:", g["CH"]["name"])

async def mid_load():
    g["CH"].update(model=None, state="loading")
    t = asyncio.get_running_loop().run_in_executor(None, g["load_chat"])
    await asyncio.sleep(0.02)  # loading
    await g["chat_game"]({"on": 1})
    await t
g = boot(); loads.clear()
asyncio.run(mid_load())
assert g["CH"]["model"] is None and g["CH"]["state"] == "game", ("a model that finished loading after the game began stayed", g["CH"])
asyncio.run(g["chat_game"]({"on": 0}))
print("a game that begins mid-load: the model leaves once it is in")
