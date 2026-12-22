#!/usr/bin/env python3
"""ctl.py (task 97): what to start, done-by order, new log lines only, and CONTROL.md stays short."""
import os, sys, time
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, "..")); sys.dont_write_bytecode = True
import ctl

now = time.time()
opens = [(1, "[claimed x] [area: control] a"), (2, "[area: all] b"), (3, "[area: topbox] c"), (4, "[area: topbox] d"),
         (5, "[area: page] [wait: x; when: manual] e"), (6, "[area: control] f"), (7, "[area: rank] g")]
rows = [{"t": i, "v": f"v{i}", "c": "normal", "s": 0, "e": 3600 + i, "rel": 200} for i in range(8)]
st = {"s": now, "c": "normal", "ev": []}
run, start, queued, waiting = ctl.plan(opens, {1: now}, {1: st}, rows, {7}, now)
assert all("done by" in r for r in run + start), (run, start)
# task 156: behind a task that is not running yet = how long only, no clock time
assert all("done by" not in r and "takes about" in r for r in queued if r.split()[0] in "24"), queued
assert all("done by" not in r and "takes about" in r for r in sum(ctl.plan(opens, {1: now}, {1: st}, rows, set(), now, paused=True)[1:3], [])), "paused"
assert all("takes unknown" in r for r in sum(ctl.plan(opens, {1: now}, {1: st}, [], set(), now, paused=True)[1:3], []))
none = ctl.plan(opens, {1: now}, {1: st}, [], {7}, now)   # no history: no time anywhere, never a default (Alex 2026-12-21)
assert none[:3] and all(("finish time unknown" in r or "takes unknown" in r) and "done by" not in r for x in none[:3] for r in x), none
ids = lambda rows: [int(r.split()[0]) for r in rows]
assert ids(run) == [1] and ids(start) == [3], (run, start)   # a held `all` task blocks nobody
assert sorted(ids(queued)) == [2, 4, 6, 7] and waiting == ["5"], (queued, waiting)
assert ids(ctl.plan(opens, {2: now}, {2: st}, rows, set(), now)[1]) == []   # a live `all` lane runs alone

old = ["- 2026-12-11 07:00 UTC task 1: done v1 (a) ; next: none"]
new = ["- 2026-12-11 07:00 UTC task 1: done v1 (a) (cost $1) ; next: none",
       "- 2026-12-11 07:09 UTC task 2: done v2 (" + "long " * 200 + ") ; next: none"]
got = ctl.shipped(new, old)
assert len(got) == 1 and "task 2" in got[0] and "UTC" not in got[0] and len(got[0]) <= 321, got
many = [f"- 2026-12-11 06:{i:02d} UTC task {i}: done v{i} (x) ; next: none" for i in range(40)]
assert len(ctl.shipped(many, None)) == ctl.NO_MARK and len(ctl.shipped(many, [])) == ctl.SHOWN + 1

import status as S
lg = S.lane_log(["- 2026-12-11 07:00 UTC task 5: done v9 (a) ; next: none"])
assert lg and lg[0][1] == "task 5", lg   # 'UTC ' must not stay in who 

# task 138: a post whose PC-job stamps are 12+ h older than it = dead job (Dec 11-19: job.ps1 failed to parse, unseen)
from datetime import datetime, timezone
post = datetime(2026, 12, 19, 6, 0, tzinfo=timezone.utc).timestamp()
assert ctl.job_stale({"job": {"at": "2026-12-19T05:00:00.123Z"}}, post) is None
assert ctl.job_stale({"job": {"lanes": ["2026-12-19T00:30:00 lanes this wake: started none"]}}, post) is None   # PC local (ET)
d = ctl.job_stale({"job": {"lanes": ["2026-12-11T07:00:00 install v353 ok", "lane cost: v1 $1"]}}, post)
assert d and d.startswith("!! ") and "h older" in d, d
assert ctl.job_stale({"job": {"at": "2026-12-11T07:00:00Z", "lanes": []}}, post).startswith("!! ")
assert "no PC-job stamp" in ctl.job_stale({"ver": "v353"}, post)
assert ctl.job_stale({"job": {"at": "junk", "lanes": ["2026-12-18T22:00:00 x"]}}, post) is None

# task 144: STATUS.md shows the same check (status.job_dead, one copy) on top of Needs you + the PC's last post
dead = {"job": {"at": "2026-12-11T07:00:00Z"}, "ver": "v400"}
_feed = S.feed
S.feed = lambda no_net: {"time": post, "ver": "v400", "dead": S.job_dead(dead, post)}
md = S.build()
assert "PC last posted" in md and "v400" in md.split("## Needs you")[0], md[:600]
top = md.split("## Needs you")[1].strip().splitlines()[0]
assert top.startswith("- The PC job stopped since ") and "h older" in top, top
S.feed = lambda no_net: {}
top = S.build().split("## Needs you")[1].strip().splitlines()[0]
assert top.startswith("- The PC has stopped posting"), top
S.feed = lambda no_net: {"time": post, "ver": "v400", "dead": None}
assert "PC job stopped" not in S.build() and "stopped posting" not in S.build()
S.feed = _feed

# task 153: the feed's waiting brainstorm reports (id, kind, note only) become "Brainstorm for Alex" rows
bs = ctl.bs_rows([{"id": 17, "kind": "looks", "note": "logo  too big"}, {"id": 18, "note": ""}, "junk"])
assert bs == ["?? ⚑17 [looks]: logo too big", "?? ⚑18: (no note)"], bs
assert ctl.bs_rows(None) == [] and len(ctl.bs_rows([{"id": 1, "note": "x" * 900}])[0]) <= 340

# task 168: stuck reports (feed `st`) print with the lane.sh add line, until queued (⚑id in NEXT.md) or handled (fixed.json)
st = ctl.st_rows([{"id": 21, "kind": "looks", "note": 'logo "big" $x'}, {"id": 22, "note": ""}, {"id": 23}, {"id": "x"}, "junk"],
                 "- 24. [needs: pc] ⚑23 stuck report", '{"22": "-"}')
assert len(st) == 1 and st[0].startswith("!? ⚑21 [looks]: logo 'big' 'x -> sh degoog/wip/lane.sh add \"[needs: pc] ⚑21 [looks] stuck report"), st
assert st[0].count('"') == 2 and "fixed.json" in st[0], st
assert ctl.st_rows([{"id": 2}], "⚑21", "")[0].startswith("!? ⚑2: (no note)") and ctl.st_rows(None) == []

assert os.path.getsize(os.path.join(here, "..", "CONTROL.md")) < 3500, "CONTROL.md grew: move detail to CONTROL-MORE.md"
print("ctl ok")
