#!/bin/sh
# NEXT task 130 (Alex 2026-12-11: "prioritize preventing bugs now"): ONE pre-release check. release.sh runs it on the
# normal path; run it by hand any time:   sh check.sh vNNN      (vNNN = the version being built; default: main's + 1)
# Stages (a failed stage never stops the others, so one run shows every problem; exit 1 if any failed):
#   build    build.py rebuilds the generated files (files/index.js, ct-page*.js, MAP.md) + patch_installer.py (install.ps1)
#   tests    bun test (every test/*.test.js). Skips are counted: only the ones that need Alex's private rec/ may skip, and the
#            count is printed; any other skip, or a skip total that differs from the rec-only tests, fails (audit M4: silent skips)
#            --isolate: every test file starts clean (GitHub reads the files in another order; gallery.test.js left state that
#            failed three page tests there and hid here, 2026-12-22)
#   checks   test/lane_check.sh, release_check.sh, lanecost_check.py, ctl_check.py, est_check.py  (chat_check/embed_check need torch + a model stack: they stay manual, QUICKSTART)
#   consist  test/consistency_check.py: a comment/doc naming a removed function or route, a route with no caller
#   render   headless phone 390 + PC 1280: Web with every answer-card kind (python software card, steps, best, place,
#            contested, knowledge cards, command cards, AI answers) + Forums/News/Science, plus the same-page check (reload,
#            resize, background, double tap). A missing browser is a FAILURE (it installs playwright-core itself; never skipped)
# Positive control: test/check_control.sh breaks four things and needs this to fail for each. Time is printed (about 3 min).
cd "$(dirname "$0")" || exit 1
T0=$(date +%s); L=$(mktemp -d); trap 'rm -rf "$L"' EXIT; fails=
v=$1
[ -n "$v" ] || { m=$(git show origin/main:degoog/install.ps1 2>/dev/null | sed -n 's|^// clean-titles v\([0-9]*\)$|\1|p' | head -1); v="v$(( ${m:-0} + 1 ))"; }
export CT_VERSION=$v
stg() { sh lane.sh stage "$1" >/dev/null 2>&1 || true; }   # task 155: posted for this lane's done-by time (no claim = nothing)
stg check
stage() { n=$1; shift; s=$(date +%s); if "$@" >"$L/$n.log" 2>&1; then echo "check: $n ok ($(( $(date +%s) - s )) s)"; else echo "check: $n FAILED ($(( $(date +%s) - s )) s):"; tail -${CHECK_TAIL:-25} "$L/$n.log" | cut -c1-240 | sed 's/^/   | /'; fails="$fails $n"; fi; }

# ---- build (first: every other stage reads what it makes)
b() { [ -d node_modules ] || bun install >/dev/null 2>&1; python3 build.py >/dev/null && python3 patch_installer.py "$v" >/dev/null; }
stage build b

# ---- browser: find or install (never a skip)
pw=${CT_PW:-}; chrome=${CT_CHROME:-}
if [ -z "$pw" ]; then
  for d in "$PWD/node_modules/playwright-core" "${TMPDIR:-/tmp}/ct-pw/node_modules/playwright-core" /usr/lib/node_modules/playwright-core /opt/node22/lib/node_modules/playwright-core /opt/node22/lib/node_modules/playwright/node_modules/playwright-core; do [ -d "$d" ] && pw=$d && break; done
  [ -n "$pw" ] || { mkdir -p "${TMPDIR:-/tmp}/ct-pw" && (cd "${TMPDIR:-/tmp}/ct-pw" && npm i playwright-core >/dev/null 2>&1) && pw="${TMPDIR:-/tmp}/ct-pw/node_modules/playwright-core"; }
fi
if [ -z "$chrome" ]; then for c in /usr/bin/google-chrome /usr/bin/chromium /usr/bin/chromium-browser /opt/pw-browsers/chromium; do [ -x "$c" ] && chrome=$c && break; done; fi
hl() { [ -n "$pw" ] && [ -d "$pw" ] || { echo "no playwright-core (npm i playwright-core failed): the render check can NOT run, and a release does not ship unrendered"; return 1; }
  [ -n "$chrome" ] || { echo "no Chrome/Chromium found: set CT_CHROME"; return 1; }
  hn=$1; shift; env CT_PW="$pw" CT_CHROME="$chrome" CT_W="390|1280" "$@" timeout 900 node test/headless/run.cjs "$L/shots-$hn"; }
# every answer-card kind: software, steps, best, place, contested (the top box), knowledge cards (thing, person, song),
# command cards (unit, colour, date maths), an AI answer (why / vs) and the plain list
CARDS="react useEffect cleanup|best mechanical keyboard|apple support|python|is coffee bad for you|golden gate bridge|taylor swift|bohemian rhapsody|why is the sky blue|iphone 16 vs iphone 17|5 mi in km|15-213"
r1() { hl web env CT_CASES="$CARDS" CT_TABS="web"; }
r2() { hl tabs env CT_CASES="python|how to reset airpods" CT_TABS="forums|news|science"; }
r3() { hl same env CT_SAME=1 CT_CASES="python|pittsburgh steelers" CT_TABS="web|forums"; }

# ---- tests first, alone: many wait only 10-60 ms for the page, which three browsers beside them can use up (GitHub,
# 2026-12-22: one unrelated test failed that way). Then the three headless runs and the quick checks side by side (4 cores)
( stage tests sh -c 'bun test --isolate 2>&1 | tee "$0/bun.out" | tail -40; grep -q "^ *0 fail" "$0/bun.out" || exit 1
  sk=$(sed -n "s/^ *\([0-9][0-9]*\) skip.*/\1/p" "$0/bun.out" | tail -1); sk=${sk:-0}
  rec=$(grep -h "HAS_RECS ? test : test.skip" test/*.test.js | wc -l); [ -d rec ] && rec=0
  echo "skips: $sk (only the $rec tests that need the private rec/ may skip)"
  [ "$sk" -le "$rec" ] || { echo "SKIP: $sk tests skipped, more than the $rec rec-only ones: a test is silently off"; exit 1; }' "$L" ) >"$L/o-tests" 2>&1
( stage render-cards r1 ) >"$L/o-r1" 2>&1 &
( stage render-tabs r2 ) >"$L/o-r2" 2>&1 &
( stage render-same r3 ) >"$L/o-r3" 2>&1 &
c() { sh test/lane_check.sh && sh test/release_check.sh && python3 test/lanecost_check.py && python3 test/ctl_check.py && python3 test/est_check.py; }
stage checks c >"$L/o-c" 2>&1
stage consist python3 test/consistency_check.py >>"$L/o-c" 2>&1
wait
cat "$L/o-c" "$L/o-tests" "$L/o-r1" "$L/o-r2" "$L/o-r3"
for f in tests render-cards render-tabs render-same; do grep -q "check: $f FAILED" "$L"/o-* && fails="$fails $f"; done
el=$(( $(date +%s) - T0 ))
if [ -n "$(echo $fails)" ]; then stg check-failed; echo "check: FAILED:$fails ($el s). Nothing ships until this passes."; exit 1; fi
stg check-ok; echo "check: ALL OK ($el s)"
