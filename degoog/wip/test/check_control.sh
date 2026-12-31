#!/bin/sh
# Positive control for check.sh (task 130): break things on purpose, the named check stage must fail for each.
# Quick (no browser): sh test/check_control.sh        Needs ~1 min (page-controls breaks too: sh test/check_control.sh page). Restores every file it touches.
cd "$(dirname "$0")/.." || exit 1
ok=1
trap 'git checkout -q -- files/server/12-routes.js test/pkg.test.js CODE.md 2>/dev/null; rm -f files/server/zz.tmp' EXIT
expect_fail() { what=$1; shift; if "$@" >/dev/null 2>&1; then echo "control: $what NOT caught (the check passed on broken code)"; ok=0; else echo "control: $what caught"; fi; }
# 1 dead route
printf '\n    path: "/zzdeadroute",\n' >> files/server/12-routes.js
expect_fail "a route with no caller" python3 test/consistency_check.py
git checkout -q -- files/server/12-routes.js
# 2 doc naming a removed function
printf '\n- uses `zzRemovedFunction()` to do the thing.\n' >> CODE.md
expect_fail "a doc naming a removed function" python3 test/consistency_check.py
git checkout -q -- CODE.md
# 3 a failing test
printf 'import {test,expect} from "bun:test";\ntest("control",()=>expect(1).toBe(2));\n' > test/zzcontrol.test.js
expect_fail "a failing test" bun test test/zzcontrol.test.js
rm -f test/zzcontrol.test.js
# 4 a silent skip: more skips than rec-only tests
printf 'import {test} from "bun:test";\ntest.skip("control",()=>{});\n' > test/zzskip.test.js
expect_fail "a silently skipped test" sh -c 'bun test 2>&1 | tee /tmp/zzbun.out >/dev/null; sk=$(sed -n "s/^ *\([0-9][0-9]*\) skip.*/\1/p" /tmp/zzbun.out | tail -1); rec=$(grep -h "HAS_RECS ? test : test.skip" test/*.test.js | wc -l); [ -d rec ] && rec=0; [ "${sk:-0}" -le "$rec" ]'
rm -f test/zzskip.test.js /tmp/zzbun.out
# 5-9 (task 344.6, needs the browser: `sh test/check_control.sh page`, CT_CHROME/CT_PW as for check.sh, ~2 min): the
# page-controls check (test/headless/controls.cjs) on a build broken on purpose, once per rule; it must fail on that rule
if [ "$1" = page ]; then
  T=$(mktemp -d); js=$(command -v node || command -v bun)
  # brk <rule> <what> <cases> <tabs> <python: old text> <new text>: the built page with one rule broken
  brk() { r=$1; what=$2; cs=$3; tb=$4
    python3 -c 'import sys; s=open(sys.argv[1],encoding="utf-8",newline="").read(); assert s.count(sys.argv[2])==1, "break not applied: "+sys.argv[2][:60]; open(sys.argv[3],"w",encoding="utf-8",newline="").write(s.replace(sys.argv[2],sys.argv[4]))' files/ct-page.js "$5" "$T/p$r.js" "$6" || { echo "control: rule $r break could not be made"; ok=0; return; }
    CT_CTRL=1 CT_CTRL_PAGE="$T/p$r.js" CT_CTRL_CASES="$cs" CT_CTRL_TABS="$tb" timeout 600 "$js" test/headless/run.cjs "$T/o$r" > "$T/l$r" 2>&1
    if grep -qE ":: (.*; )?$r " "$T/l$r" && grep -q "failed" "$T/l$r" && ! grep -q " 0 failed" "$T/l$r"; then echo "control: page rule $r ($what) caught"; else echo "control: page rule $r ($what) NOT caught"; tail -5 "$T/l$r"; ok=0; fi; }
  brk 1 "a tapped tab is not marked at once" python "web|news" 'if (!was && tab.style.display !== "none") for (const t of tab.parentElement.querySelectorAll(".results-tab")) t.classList.toggle("active", t === tab);' ''
  brk 2 "the tabs and pills move down while loading" python web 'sk.className = /images/.test(type || "") ? "skeleton-image-grid" : "skeleton-results";' 'sk.className = "skeleton-results"; document.getElementById("results-tabs").style.paddingTop = "4px";'
  brk 3 "the old results stay while loading" python "web|news" 'const loadingNow = (type, sg, ms = 2500, q) => {' 'const loadingNow = (type, sg, ms = 2500, q) => { return;'
  brk 4 "back asks the server again" python "web|news" 'if (c && performance.now() - backAt < 3000)' 'if (0)'
  brk 5 "pills switch in place on PC only" python web 'const goSearch = (to, e) => {' 'const goSearch = (to, e) => { if (innerWidth < 600) return false;'
  rm -rf "$T"
fi
[ $ok = 1 ] && echo "control: every break was caught" || { echo "control: FAILED"; exit 1; }
