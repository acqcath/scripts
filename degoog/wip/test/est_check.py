#!/usr/bin/env python3
"""est.py (task 155): too little history = no number anywhere; times never in the past; causes, waits, trim; replay of times.jsonl."""
import json, os, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.dont_write_bytecode = True
import est as E

T = 1_800_000_000
row = lambda i, mins, rel=4, **k: {"t": i, "v": f"v{i}", "c": "normal", "m": "x", "s": T + i, "e": T + i + mins * 60, "rel": rel * 60, **k}
rows = [row(i, m) for i, m in enumerate([10, 12, 14, 16, 18, 20, 30, 40, 50, 60])]
st = {"s": T, "c": "normal", "ev": [], "e0": 20}
# missing history or data never prints a number
digits = lambda s: any(c.isdigit() for c in s)
for h in ([], rows[:4]):
    assert E.estimate(st, T, h) is None and E.guess("normal", h) is None and not digits(E.words(st, T, h)), h
assert E.estimate({**st, "ev": [[T, "release"]]}, T + 9, [{**r, "rel": None} for r in rows]) is None
assert E.estimate({**st, "ev": [[T, "say", 5]]}, T + 9, []) is None
assert not digits(E.words(st, T + 3600 * 5, rows)) and not digits(E.score(rows).split("(")[0])
assert E.probes(None, T, T) == [] and E.probes({"m1": "x"}, T, T) == []
assert "finish time unknown" in E.probes({"m1": [2, 9, T * 1000, 2]}, T + 60, T + 60)[0]
assert "finish time unknown" in E.probes({"m1": [3, 4, T * 1000, 2]}, T + 60, T + 9999)[0]   # its own time has passed
assert "done by" in E.probes({"m1": [3, 9, T * 1000, 2]}, T + 60, T + 61)[0]
assert E.probes({"say": {"big": "downloading 4.1 of 13.3 GB"}}, T, T) == ["big: downloading 4.1 of 13.3 GB"]
# the time moves with the clock, the lane's counts and the release, and is never past
for m in range(0, 40):
    x = E.estimate(st, T + m * 60, rows); assert x is None or T + m * 60 < x["lo"] <= x["end"] <= x["hi"], (m, x)
say = {**st, "ev": [[T + 600, "say", 10]]}
assert E.estimate(say, T + 600, rows)["end"] == T + 600 + 14 * 60        # 10 min + the usual 4 min release
assert "not proven" in E.estimate(say, T + 600, rows)["why"]
slow = [{**r, "says": [[10, 20]]} for r in rows]                          # its counts were half the truth: corrected
assert E.estimate(say, T + 600, slow)["end"] == T + 600 + 24 * 60
rel = [row(i, 20, 4 + i / 10) for i in range(8)]
assert 0 < E.estimate({**st, "ev": [[T, "release"]]}, T + 60, rel)["end"] - T - 60 < 240
# the finish row: waits kept out, cause named from the numbers, the lane's words only for plain work
ev = [[T + 60, "say", 10], [T + 3000, "wait", "usage limit", 2400], [T + 3300, "release"], [T + 3301, "check"]]
r = E.finish({**st, "ev": ev}, "v99", 99, T + 3540, rows, "", "x")
assert r["why"].startswith("usage limit 40 min") and E.active(r) == 1140 and r["says"] == [[10, 14.0]] and r["rel"] == 240, r
import time as _t
d = lambda s: _t.strftime("%m-%d %H:%M", _t.gmtime(s))
note = f"- {d(T + 300)} done: read it; next: x\n- {d(T + 4200)} done: fought the parser; next: y\n"
r = E.finish({**st, "ev": [[T + 4500, "release"]]}, "v99", 99, T + 4740, rows, note, "x")
assert r["why"].startswith("work took 75 min") and "fought the parser" in r["why"], r["why"]
r = E.finish({**st, "ev": [[T + 900, "release"]]}, "v99", 99, T + 900 + 3000, rows, note, "x"); assert r["why"].startswith("release took 50 min"), r
assert E.finish({**st, "ev": [[T + 960, "release"]]}, "v99", 99, T + 1200, rows, "", "x")["why"] == ""   # on time
# a transcript gap: silence is a wait, a running tool is not
with tempfile.TemporaryDirectory() as p:
    os.mkdir(p + "/a"); iso = lambda s: _t.strftime("%Y-%m-%dT%H:%M:%S.000Z", _t.gmtime(s))
    L = [("user", T, "go", {}), ("assistant", T + 5, [{"type": "tool_use"}], {}), ("user", T + 1505, [{"type": "tool_result"}], {}),
         ("assistant", T + 1510, [{"type": "text", "text": "You've hit your limit"}], {"isApiErrorMessage": True}), ("user", T + 5000, "go", {})]
    open(p + "/a/s.jsonl", "w").write("\n".join(json.dumps({"type": k, "timestamp": iso(t), "message": {"content": c}, **x}) for k, t, c, x in L))
    assert E.stalls(T, p) == [[T + 5000, "usage limit", 3490]], E.stalls(T, p)
# the file: 60 rows, no doubles after a union merge
two = "\n".join(json.dumps(row(i % 70, 10)) for i in range(140)); assert len(E.load(two)) == 60 and len(E.load("junk\n" + two + "\n<<<<")) == 60
real = E.load(); assert len(real) == E.KEEP or len(real) > 0
if "--replay" in sys.argv:   # accuracy on the recorded history (only the clock and release stage are known for it)
    for lab, lo in (("all", 0), ("over 30 min", 1800)):
        for f in (0, .5, .75):
            n = ok = unk = 0
            for i, r in enumerate(real):
                d = r["e"] - r["s"]
                if i < 20 or d <= lo: continue
                now = r["s"] + d * f; ev = [[r["e"] - r["rel"], "release"]] if r.get("rel") else []
                x = E.estimate({"s": r["s"], "c": r["c"], "ev": ev}, now, real[:i]); n += 1
                if not x: unk += 1
                elif abs(x["end"] - r["e"]) <= .1 * d: ok += 1
            print(f"{lab}, at {f:.0%} of the run: within 10% {ok} of {n}, unknown {unk}")
print("est ok")
