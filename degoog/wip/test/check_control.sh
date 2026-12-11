#!/bin/sh
# Positive control for check.sh (task 130): break things on purpose, the named check stage must fail for each.
# Quick (no browser): sh test/check_control.sh        Needs ~1 min. Restores every file it touches.
cd "$(dirname "$0")/.." || exit 1
ok=1
trap 'git checkout -q -- files/server/12-routes.js test/pkg.test.js QUICKSTART.md 2>/dev/null; rm -f files/server/zz.tmp' EXIT
expect_fail() { what=$1; shift; if "$@" >/dev/null 2>&1; then echo "control: $what NOT caught (the check passed on broken code)"; ok=0; else echo "control: $what caught"; fi; }
# 1 dead route
printf '\n    path: "/zzdeadroute",\n' >> files/server/12-routes.js
expect_fail "a route with no caller" python3 test/consistency_check.py
git checkout -q -- files/server/12-routes.js
# 2 doc naming a removed function
printf '\n- uses `zzRemovedFunction()` to do the thing.\n' >> QUICKSTART.md
expect_fail "a doc naming a removed function" python3 test/consistency_check.py
git checkout -q -- QUICKSTART.md
# 3 a failing test
printf 'import {test,expect} from "bun:test";\ntest("control",()=>expect(1).toBe(2));\n' > test/zzcontrol.test.js
expect_fail "a failing test" bun test test/zzcontrol.test.js
rm -f test/zzcontrol.test.js
# 4 a silent skip: more skips than rec-only tests
printf 'import {test} from "bun:test";\ntest.skip("control",()=>{});\n' > test/zzskip.test.js
expect_fail "a silently skipped test" sh -c 'bun test 2>&1 | tee /tmp/zzbun.out >/dev/null; sk=$(sed -n "s/^ *\([0-9][0-9]*\) skip.*/\1/p" /tmp/zzbun.out | tail -1); rec=$(grep -h "HAS_RECS ? test : test.skip" test/*.test.js | wc -l); [ -d rec ] && rec=0; [ "${sk:-0}" -le "$rec" ]'
rm -f test/zzskip.test.js /tmp/zzbun.out
[ $ok = 1 ] && echo "control: every break was caught" || { echo "control: FAILED"; exit 1; }
