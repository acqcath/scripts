#!/usr/bin/env python3
"""lanecost.py on a made-up transcript: price, share before the first edit, one stamp per Lane log line."""
import json, os, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.dont_write_bytecode = True
import lanecost as L

def msg(i, tool, inp):
    return json.dumps({"type": "assistant", "message": {"id": i, "model": "claude-sonnet-5-5",
        "usage": {"input_tokens": 0, "cache_read_input_tokens": 1000000, "output_tokens": 100000},
        "content": [{"type": "tool_use", "name": tool, "input": inp}]}})

with tempfile.TemporaryDirectory() as d:
    os.mkdir(os.path.join(d, "p"))
    open(os.path.join(d, "p", "s.jsonl"), "w").write("\n".join(
        [msg("a", "Read", {}), msg("b", "Edit", {"file_path": "/r/degoog/x.js"})]))
    got = L.measure(d)
    # task 155: no price for a model = unknown, never another model's price
    open(os.path.join(d, "p", "s.jsonl"), "w").write(msg("a", "Read", {}).replace("sonnet-5-5", "nova-9"))
    assert L.measure(d) == "cost unknown nova-9, 1 req", L.measure(d)
assert got == "cost $2.20 sonnet-5-5, 2 req, 50% before first edit", got
t = "- 2026 task 1: done v9 (x) ; next: 2\n- 2026 task 2: done v90 ; next: none\n"
s = L.stamp(t, "v9", "cost $1")
assert s == "- 2026 task 1: done v9 (x) (cost $1) ; next: 2\n- 2026 task 2: done v90 ; next: none\n", s
assert L.stamp(s, "v9", "cost $1") == s
print("lanecost ok")
