#!/usr/bin/env python3
"""ctl.py (task 97): what to start, done-by order, new log lines only, and CONTROL.md stays short."""
import os, sys, time
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(here, "..")); sys.dont_write_bytecode = True
import ctl

now = time.time()
opens = [(1, "[claimed x] [area: control] a"), (2, "[area: all] b"), (3, "[area: topbox] c"), (4, "[area: topbox] d"),
         (5, "[area: page] [wait: x; when: manual] e"), (6, "[area: control] f"), (7, "[area: rank] g")]
run, start, queued, waiting = ctl.plan(opens, {1: now}, 3600, {7}, now)
ids = lambda rows: [int(r.split()[0]) for r in rows]
assert ids(run) == [1] and ids(start) == [3], (run, start)   # a held `all` task blocks nobody
assert sorted(ids(queued)) == [2, 4, 6, 7] and waiting == ["5"], (queued, waiting)
assert ids(ctl.plan(opens, {2: now}, 3600, set(), now)[1]) == []   # a live `all` lane runs alone

old = ["- 2026-12-11 07:00 UTC task 1: done v1 (a) ; next: none"]
new = ["- 2026-12-11 07:00 UTC task 1: done v1 (a) (cost $1) ; next: none",
       "- 2026-12-11 07:09 UTC task 2: done v2 (" + "long " * 200 + ") ; next: none"]
got = ctl.shipped(new, old)
assert len(got) == 1 and "task 2" in got[0] and "UTC" not in got[0] and len(got[0]) <= 321, got
many = [f"- 2026-12-11 06:{i:02d} UTC task {i}: done v{i} (x) ; next: none" for i in range(40)]
assert len(ctl.shipped(many, None)) == ctl.NO_MARK and len(ctl.shipped(many, [])) == ctl.SHOWN + 1

import status as S
lg = S.lane_log(["- 2026-12-11 07:00 UTC task 5: done v9 (a) ; next: none"])
assert lg and lg[0][1] == "task 5", lg   # 'UTC ' must not stay in who (median_run skipped every such line)
_sh = S.sh
S.sh = lambda *a: str(int(lg[0][0]) - 600) + "\n" if any("--grep=claim task 5" in x for x in a) else ""
assert S.median_run(lg) == 600, S.median_run(lg)
S.sh = _sh

assert os.path.getsize(os.path.join(here, "..", "CONTROL.md")) < 3500, "CONTROL.md grew: move detail to CONTROL-MORE.md"
print("ctl ok")
