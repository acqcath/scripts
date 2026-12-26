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
     "chat": chat, "CH": {"model": object(), "tok": None, "name": "m", "state": "ok"}, "CH_STAT": {"toks": 0, "used": False}, "reload_chat": lambda: None}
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
