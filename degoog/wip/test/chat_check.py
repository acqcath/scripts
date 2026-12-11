# Checks vision/app.py chat() on a tiny random Qwen3 (no model download): the chat template gets enable_thinking=False
# (Qwen3-1.7B would think first otherwise), only the new tokens come back, and max_new_tokens is honoured.
# v217: prompt lookup decoding is used and gives the same tokens as plain greedy generate (fails on v213: no lookup).
#   python3 test/chat_check.py files/vision/app.py
import re, sys, torch
from transformers import Qwen3Config, Qwen3ForCausalLM
torch.manual_seed(0)
cfg = Qwen3Config(vocab_size=300, hidden_size=64, intermediate_size=128, num_hidden_layers=2, num_attention_heads=4, num_key_value_heads=2, head_dim=16, max_position_embeddings=512)
m = Qwen3ForCausalLM(cfg).eval()
m.generation_config.eos_token_id = 1  # the real models' generation config names their end token
with torch.no_grad(): m.lm_head.weight.mul_(30)  # peaked logits: no near-ties for float rounding to flip
calls = []
_gen = m.generate
def gen(*a, **k): calls.append(k.get("prompt_lookup_num_tokens")); return _gen(*a, **k)
m.generate = gen
seen = {}
class Tok:
    pad_token_id = 0; eos_token_id = 1
    def apply_chat_template(self, msgs, tokenize=False, add_generation_prompt=True, **k):
        seen.update(k); return "".join(f"<{x['role']}>{x['content']}" for x in msgs) + "<assistant>"
    def __call__(self, text, return_tensors="pt", truncation=True, max_length=None):
        ids = [3 + (ord(c) % 290) for c in text][:max_length]
        class D(dict):
            def to(s, d): return s
        return D(input_ids=torch.tensor([ids]), attention_mask=torch.ones(1, len(ids), dtype=torch.long))
    def decode(self, ids, skip_special_tokens=True): seen["n"] = len(ids); return " ".join(str(int(i)) for i in ids) + "  "
src = open(sys.argv[1]).read()
g = {"torch": torch, "dev": "cpu", "CH": {"tok": Tok(), "model": m}, "CH_LOOKUP": 10, "CH_STAT": {"lookup": True, "toks": 0, "used": False, "n": 0, "plain": 20}}
exec(re.search(r"(def chat\(messages, max_new(?:, emit=None, stop=None)?\):\n(?:    .*\n)+)", src).group(1), g)
out = g["chat"]([{"role": "system", "content": "s"}, {"role": "user", "content": "Search: zorbel"}], 7)
assert seen.get("enable_thinking") is False, seen
assert seen["n"] <= 7, seen
assert out == out.strip() and out, out
print("chat ok", seen["n"], "new tokens")
# prompt lookup: used, and token for token what plain greedy decoding writes (a prompt that repeats itself, so the
# lookup really drafts and the model really accepts some drafts)
calls.clear()
msgs = [{"role": "user", "content": "facts: tower height 330 m; tower height 330 m; tower height 330 m; " * 6}]
look = g["chat"](msgs, 60)
assert calls and calls[-1] == 10, ("no prompt lookup", calls)
x = Tok()(Tok().apply_chat_template(msgs), max_length=6000)
with torch.inference_mode(): plain = _gen(**x, max_new_tokens=60, do_sample=False, pad_token_id=0)
plain = " ".join(str(int(i)) for i in plain[0][x["input_ids"].shape[1]:])
assert look == plain, (look, plain)
print("chat lookup ok: same tokens as plain greedy")
# v282 (task 42): streamed answers. The pieces Emit hands on, joined, are exactly the answer chat() returns, with and
# without prompt lookup, arrive in more than one piece, and a set stop event ends the answer early. (Fails on v281:
# chat() takes no emit/stop and there is no Emit.)
import threading
from transformers import StoppingCriteria, StoppingCriteriaList
g2 = dict(g); g2.update(StoppingCriteria=StoppingCriteria, StoppingCriteriaList=StoppingCriteriaList, threading=threading)
exec(re.search(r"(class Emit:\n(?:    .*\n)+)", src).group(1), g2)
exec(re.search(r"(class StopOn\(StoppingCriteria\):\n(?:    .*\n)+)", src).group(1), g2)
exec(re.search(r"(def chat\(messages, max_new, emit=None, stop=None\):\n(?:    .*\n)+)", src).group(1), g2)
class TokS(Tok):
    def decode(self, ids, skip_special_tokens=True): return "".join(chr(97 + int(i) % 26) for i in ids)
g2["CH"] = {"tok": TokS(), "model": m}
for look in (True, False):
    g2["CH_STAT"] = {"lookup": look, "toks": 0, "used": False, "n": 0, "plain": 20}
    parts = []
    whole = g2["chat"](msgs, 60, emit=parts.append)
    assert len(parts) > 1 and "".join(parts).strip() == whole, (look, parts, whole)
    assert g2["CH_STAT"]["used"] == look
    print("chat stream ok, lookup" if look else "chat stream ok, plain", len(parts), "pieces")
ev = threading.Event(); ev.set()
g2["CH_STAT"] = {"lookup": False, "toks": 0, "used": False, "n": 0, "plain": 20}
short = g2["chat"](msgs, 60, emit=lambda d: None, stop=ev)
assert g2["CH_STAT"]["toks"] <= 2, g2["CH_STAT"]
print("chat stop ok")
# v282: the chat lock serves the box first: with the GPU busy, a later pri-0 ask goes before earlier pri-1/2 asks, and
# among equals the newest goes first; a waiter that gives up never blocks the rest (fails on v281: a FIFO asyncio.Lock)
import asyncio, heapq, time
g3 = {"asyncio": asyncio, "heapq": heapq, "time": time}
exec(re.search(r"(class PLock:\n(?:    .*\n)+)", src).group(1), g3)
async def order():
    L, got = g3["PLock"](), []
    await L.acquire(2)
    async def ask(name, pri):
        await L.acquire(pri); got.append(name); await asyncio.sleep(0); L.release()
    ts = [asyncio.create_task(ask("bg", 2)), asyncio.create_task(ask("facts", 1))]
    await asyncio.sleep(0)
    gone = asyncio.create_task(ask("left", 0)); await asyncio.sleep(0); gone.cancel()
    ts += [asyncio.create_task(ask("box-old", 0))]; await asyncio.sleep(0)
    ts += [asyncio.create_task(ask("box-new", 0))]; await asyncio.sleep(0)
    L.release()
    await asyncio.gather(*ts)
    return got
got = asyncio.run(order())
assert got == ["box-new", "box-old", "facts", "bg"], got
print("chat lock ok:", got)
# v323: a streamed run is stopped when an ask comes that it would have let go first (a lower pri, or pri 0 for a newer
# search), never by an older search's ask, never once it finished; held = the pri that held the GPU (fails on v322)
async def preempt():
    L = g3["PLock"]()
    probe = {"stop": threading.Event(), "pre": False}
    assert await L.acquire(2, probe, 1000) == -1
    old = asyncio.create_task(L.acquire(0, None, 2000)); await asyncio.sleep(0)
    assert probe["pre"] and probe["stop"].is_set(), probe
    L.release(); assert await old == 2
    a = {"stop": threading.Event(), "pre": False}; L.release()
    assert await L.acquire(0, a, 2000) == -1
    older = asyncio.create_task(L.acquire(0, None, 1500)); await asyncio.sleep(0)
    assert not a["pre"], "an older search's ask stopped a newer answer"
    newer = asyncio.create_task(L.acquire(0, None, 3000)); await asyncio.sleep(0)
    assert a["pre"], "a newer search's ask did not stop the older answer"
    L.release(); assert await newer == 0
    assert not older.done(); L.release(); await older
    L.release()
    b = {"stop": threading.Event(), "pre": False, "fin": True}
    await L.acquire(2, b, 1); w = asyncio.create_task(L.acquire(0, None, 5)); await asyncio.sleep(0)
    assert not b["pre"], "a finished run was marked stopped"
    L.release(); await w; L.release()
asyncio.run(preempt())
print("chat preempt ok")
