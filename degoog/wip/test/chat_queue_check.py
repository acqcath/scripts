# Task 242: ct-vision's /chat queue, run from vision/app.py's own code on a fake model (stdlib only, no torch):
# 1. a box ask (pri 0) overtakes a whole (not streamed) background ask that already holds the GPU: the background one is
#    stopped at its next token and runs again after, and still returns its whole answer
# 2. a box ask that comes while the model loads (or is parked) waits for it instead of hearing 503; a background ask
#    still hears 503 at once
#   python3 test/chat_queue_check.py files/vision/app.py
import asyncio, heapq, re, sys, threading, time

src = open(sys.argv[1], encoding="utf8").read()
def grab(name, kind="def"):
    m = re.search(rf"^((?:async )?{kind} {name}\b.*\n(?:(?:    .*)?\n)+)", src, re.M)
    assert m, f"{name} not in app.py"
    return m.group(1)

class Resp:
    def __init__(self, d, status_code=200): self.d, self.status_code = d, status_code
log, runs = [], {}
def chat(messages, max_new, emit=None, stop=None):
    who = messages[0]["content"]
    runs[who] = runs.get(who, 0) + 1
    steps = 30 if who == "bg" else 5
    for i in range(steps):
        if stop is not None and stop.is_set(): return "cut"
        time.sleep(0.01)
    log.append(who)
    return f"{who} whole"
g = {"asyncio": asyncio, "heapq": heapq, "threading": threading, "time": time, "JSONResponse": Resp, "StreamingResponse": None,
     "chat": chat, "CH": {"model": object(), "tok": None, "name": "m", "state": "ok"}, "CH_STAT": {"toks": 0, "used": False}, "reload_chat": lambda: None, "ACT": {"t": 0}, "GAME": {"on": False}}
exec(grab("PLock", "class"), g)
exec("clock = PLock()", g)
for f in ("held_run", "chat_wait", "chat_stream", "chat_route"):
    try: exec(grab(f), g)
    except AssertionError:
        if f in ("chat_route",): raise
ask = lambda who, pri: g["chat_route"]({"messages": [{"role": "user", "content": who}], "pri": pri})

async def overtake():
    bg = asyncio.ensure_future(ask("bg", 2))
    await asyncio.sleep(0.08)  # the background answer is writing
    box = await ask("box", 0)
    b = await bg
    return box, b
box, b = asyncio.run(overtake())
assert log == ["box", "bg"], ("the box waited behind a background ask", log)
assert box["text"] == "box whole" and b["text"] == "bg whole", (box, b)
assert runs["bg"] == 2, runs
print("box ask overtakes background:", log, runs)

async def loading():
    g["CH"].update(model=None, state="loading")
    late = asyncio.get_running_loop().call_later(0.3, lambda: g["CH"].update(model=object(), state="ok"))
    bg = await ask("bg", 2)
    box = await ask("box", 0)
    return bg, box
bg, box = asyncio.run(loading())
assert isinstance(bg, Resp) and bg.status_code == 503, "a background ask never waits for the model"
assert isinstance(box, dict) and box["text"] == "box whole", ("a box ask heard 503 while the model loaded", box)
print("box ask waits for a loading model: ok")

# 3. task 252: the small chat model swaps up to the big one once the GPU has room (counting the small one's own memory),
#    only while nobody uses it (no ask for UP_IDLE s, GPU not busy: a game); a box ask during the swap gets the big one
class Cuda:
    free, util = 0, 0
    def mem_get_info(self): return (self.free, 16 * 2**30)
    def utilization(self): return self.util
    def empty_cache(self): pass
class Torch: cuda = Cuda()
class Small:
    def parameters(self):
        class P:
            def numel(self): return 1_700_000_000
            def element_size(self): return 2
        return [P()]
loads, FAIL = [], False
def load_chat1(names=("big", "small")):
    loads.append(names[0])
    time.sleep(0.1)
    if names[0] == "big" and FAIL: g["CH"].update(state="full"); return False
    g["CH"].update(name=names[0], model=object() if names[0] == "big" else Small(), tok=None, state="ok"); return True
g.update(os=__import__("os"), torch=Torch, dev="cuda", CHAT="big", CHAT_SMALL="small", NEED={"big": 10.0e9, "small": 4.5e9}, load_chat1=load_chat1)
m = re.search(r"^UP_IDLE, UP_EVERY = .*\nACT = .*\n", src, re.M)
assert m, "no swap-up settings (UP_IDLE, ACT) in app.py"
exec(m.group(0), g)
for f in ("gpu_busy", "model_bytes", "up_due", "chat_drop", "chat_up1"): exec(grab(f), g)
small = lambda: g["CH"].update(name="small", model=Small(), tok=None, state="ok")
def up(free, idle, util=0):
    small(); Torch.cuda.free, Torch.cuda.util = free, util
    g["ACT"]["t"] = time.time() - idle
    return asyncio.run(g["chat_up1"]())
assert not up(9e9, 30) and g["CH"]["name"] == "small" and not loads, "swapped while someone was searching"
assert not up(9e9, 900, util=80) and g["CH"]["name"] == "small" and not loads, "swapped while the GPU was busy (a game)"
assert not up(3e9, 900) and g["CH"]["name"] == "small" and not loads, "swapped with no room for the big model"
assert up(7e9, 900) and g["CH"]["name"] == "big" and loads == ["big"], ("never swapped up with room", g["CH"], loads)
print("small chat model swaps up once the GPU has room:", g["CH"]["name"])
async def box_mid_swap():
    small(); Torch.cuda.free = 7e9; g["ACT"]["t"] = time.time() - 900
    sw = asyncio.ensure_future(g["chat_up1"]())
    await asyncio.sleep(0.02)  # the small one is out, the big one loading
    box = await ask("box", 0)
    await sw
    return box
log.clear(); loads.clear()
box = asyncio.run(box_mid_swap())
assert isinstance(box, dict) and box["model"] == "big", ("a box ask during the swap", box)
loads.clear(); FAIL = True
assert not up(7e9, 900) and loads == ["big", "small"] and g["CH"]["name"] == "small" and g["CH"]["model"] is not None, ("the big one failed and the small one did not come back", g["CH"], loads)
print("a box ask during the swap gets the big model; a failed big load brings the small one back")
