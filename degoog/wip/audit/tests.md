# Audit slice 'tests' (task 107): degoog/wip/test/
Baseline run (sandbox, no rec/, `bun install` then `bun test`): 412 tests in 29 files, 368 pass, 44 skip, 0 fail, 63 s wall (31 s CPU, so ~30 s is waiting).
Read in full, line by line: etrial, ladder, rcp, min, film, actw, pkg, flt, replay(+.test), typo, cv, blocked, wx, thumbs, rk, probe, gsp, stk, dict,
aiw, meta, pcjob, determinism, speed, render.js, lane_check.sh, release_check.sh, lanecost_check.py, ctl_check.py, rerank_equiv.py, embed_check.py,
fixtures list, core.test.js 1-130 and 228-266, page.test.js 1-123, server.test.js 1-25.
Read by test name + targeted grep only (NOT line by line): page.test.js 124-1866, server.test.js 26-1906 (bodies), flag.test.js, answers.test.js,
core.test.js 130-227 and 267-543, headless/run.cjs 60-473, headless/replay.cjs 40-157, headless/shot.cjs 30-96, chat_check.py 25-114, fixtures/*.
A later pass should read those bodies; claims below about them rest on names and greps and say so.

## Bugs (tests that do not test what they say)
1. core.test.js:74 "snippet date cleanup" and answers.test.js:209 (its `A.snipSentences("Jun 29, 2011 ...")` line) are gated by HAS_RECS but only
   assert on string literals. Without rec/ (every lane, CI-like run) they are skipped for no reason; the cleanSnippet/relDate/snipSentences checks
   never run off Alex's PC. Evidence: read the bodies, no REC use. Fix: drop the gate / split the rec-using line out. S
2. Gate and data disagree: core.test.js:228 gates on rec/ct-recordings.json.gz but reads rec/tab-searches.json (line 231). One file present, the
   other absent = a hard failure, not a skip. Fix: gate on the file actually read. S
3. 44 of 412 tests (11%) skip without rec/: page.test.js ~37 of 61 (all `(HAS_RECS ? test : test.skip)`), core.test.js 5, answers.test.js 1; counted by
   grep + run. The release gate (`bun test` in release.sh:44) therefore proves none of the page behaviour (folds, dates on source line, menus, cards)
   on the lanes that ship releases. headless/run.cjs already has a made-up STUB set (`stubRec`), page.test.js has none. Fix: a public synthetic
   fixture set (like stubRec) so the generic page tests run everywhere; keep rec/ only for the ones that need real recordings. L, biggest gain here.
4. Order-dependent shared state across files: bun runs all files in one process and caches the module; `S.default.init(...)` re-inits one shared
   server (blocked, thumbs, speed, dict, cv, determinism, server.test all call it with their own fake fetch). thumbs.test.js:14 admits it ("an earlier
   file's typo-suggestion lookups (meta.test ...) can land here late") and filters those URLs by regex. Also CT_NO_TIMERS is read at import
   (index.js:2151, 2312 arm symLoad/geoLoad 25 s / 20 s timers) so whichever file imports index.js first decides: actw/etrial/ladder/blocked/thumbs/
   probe/rk/speed/aiw/typo/determinism import without setting it, and `actw.test.js` would load first if Bun goes alphabetically (not verified). A >20 s run then really starts the GeoNames/Nasdaq
   downloads. determinism.test.js:147 sets the env var after import, which does nothing for module-level reads. Fix: one preload (bunfig `preload`) that
   sets CT_NO_TIMERS and resets/guards globals; each test restores what it changes. M
5. Real network from tests: during my run the proxy refused connections to duckduckgo.com, api.bing.com, www.youtube.com, www.wikidata.org
   (these come from meta/server/etc. tests that call the hooks with no fetch mock; meta.test.js:108 has a 20 s timeout for it). Tests that touch
   the network are slow offline and flaky online; the late answers also land in later files (see 4). Fix: install a throwing global fetch in the
   preload, so any unmocked call fails loudly. M
6. Env leaks: server.test.js:1786 sets DEGOOG_DATA_DIR and never restores it (lines 12 and 61 do delete it); it stays set for every later test in the
   process. S
7. Cleanup is not in finally: typo.test.js `_typoSet(null)` at the end of 4 tests, aiw.test.js `srv.stop(true)` (5 tests) and `_setVis(...)` restore,
   speed.test.js `fake.stop(true)`, gsp/blocked inits. A failing expect leaves a Bun.serve port open and the global state set, so one failure
   cascades into the following tests. S
8. Time/randomness flakiness (each real, none fired in my run):
   - meta.test.js:73-78 "parsing a big answer takes a few ms" asserts < 60 ms wall clock: fails on a busy PC/CI box. Use a ratio or a generous bound.
   - thumbs.test.js:49-50 asserts `up[0] >= 25` and `disk[0] < 25` ms against a 30 ms fake delay: fails under load.
   - determinism.test.js:75,85 `< 200` ms and :20 `Math.random()` timing on purpose (the test wants different timing each run) but a failure cannot be
     replayed; log the seed (they have seedRnd).
   - core.test.js:52-62 checksums use unseeded Math.random with statistical bounds (50..160 of 1000, 120..290 of 2000): not flaky in practice
     (about 5 sigma) but a failure is unreproducible; seed it. S
9. Fixed sleeps cost ~30 s of the 63 s run: page.test.js has 1700 ms x5 (lines 363, 379, 424, 796), 1000 (800), 700 x7, 300, 250/200 x4; server.test.js:663
   waits 2200 ms for a fake slow rank, :675 1000. Evidence: user 31 s vs real 63 s. Fix: fake timers or have the page expose its settle promise. M
10. Tests that grep source text instead of running code (cannot catch a behaviour bug, only a rename):
   - pcjob.test.js (13 tests, ~176 lines) regex-matches PowerShell source of autoupdate-job.ps1 (PowerShell not runnable here). Documented, but
     any refactor that keeps behaviour breaks it and any change that breaks behaviour with the same words passes. Keep only the few that pin a
     past incident; the ct-wait.js test (line 104) is a real run and is the model to follow.
   - speed.test.js:135 greps app.py text then runs chat_check.py only if torch exists (silently returns otherwise, line 142).
   - thumbs.test.js:67 slices inline.js between two comment strings (`// v243 (task 40)...`, `// Google's order (v153)`): renaming a comment breaks it.
   - min.test.js hard-codes names (`pslParse`, `BOX_RANK`) and size ratios 0.65 / 0.75: a size check, not a behaviour check. S each

## Dead / no reason to exist
11. rk.test.js:47 pins `snap.tags.rk` to "v211" and gsp.test.js:95 `st.v` to "v2", m75 sizes 38 / 27: asserts constants, so a deliberate tag bump
    needs a test edit. They are the "meaning changed" markers, so keep one test of the mechanism (probe.test.js:58 already does it) and drop these
    constant pins. S
12. Closed experiments still under test: probe.test.js:22 "none are sent any more (v220: probe numbers disagreed with real ones)" and the next test
    that sets `batch: 3` to exercise the same disabled machinery; ladder.test.js ("v195 shadow probe"), etrial.test.js (11 lines, one assertion block
    over etrMetrics/etrKeep). The code behind them (server/16-probe.js probe batch, 15-ladder.js, 14-etrial.js) is decided in the server slices;
    if it goes, these tests go with it. Check there before removing. S
13. Unused exports: wx.test.js:8 `export const omReply`, stk.test.js:23 `export const yReply`: only used in their own file (grep). Test files
    should not export. S
14. page.test.js:6 and :11 define the same flag twice (`HAS_RECS` and `HAS_REC`), same file, same path; core.test.js:3 and :87-88 likewise. S
15. test/rerank_equiv.py: a one-off "old copy vs new" comparison tool, needs a hand-made /tmp/old.py, run by nothing (grep: no reference outside
    its own header). Its question (was the rewrite equivalent) is closed. Remove, or keep only if the rerank is rewritten again. S
    embed_check.py and chat_check.py are run by nobody except chat_check via speed.test.js (torch-gated); embed_check.py has no caller at all: wire
    it into the same torch-gated test or delete. S
16. Test names carry version/task numbers (`v185`, `M3b`, `F6`, `task 88:`) and "fails on v281" comments (aiw.test.js:2, typo.test.js:2,
    speed.test.js:48...). They were positive-control notes for a past build and now only add noise; the version a test appeared in is in git. Rename
    by behaviour. core.test.js:253 is titled "on the user's recordings" but uses made-up strings (no recordings). S

## Done twice (unify)
17. The stub results page + page-script bootstrap is written three times: headless/run.cjs (stubRec, PNG, TPL/CODE/CSS/PSL reads), headless/replay.cjs
    and headless/shot.cjs (identical `PAGE` string at replay.cjs:22-24 and shot.cjs:13-15, same five readFileSync lines, same render require), plus the
    happy-dom version in page.test.js:14-123 (template, bridge fake, MutationObserver stand-in). One `test/harness.cjs` (page string, readers, PNG, stub
    searches) used by all four would make the stub set from finding 3 free. M
18. Each test file builds its own tmp dir + fake-fetch init: `mkdtempSync` appears 43 times, `rmSync` 3 times, so ~40 temp dirs are left in
    os.tmpdir() per run. One helper `withServer({fetch})` that creates, inits and removes (afterAll) fixes both this and findings 4, 6, 7. S/M
19. `import(".../index.js")` styles differ: top-level `await import` (actw, ladder, rk...), static `import * as S` (rcp, film), and dynamic inside each test
    (wx, stk, dict, cv). Harmless but there is no one way; with one preload it can be one static import. S

## Behaviour with no test (checked by grep over test/)
20. Installer-side scripts: files/safeoff.js (9 KB, rewrites the engines' Safe Search settings on the user's server), files/setcss.js, patch_installer.py,
    build.py, cssmin.py (only min.test.js checks its output), enc.py, status.py. server.test.js has one "installer: ai-summary 2-minute cache" test for
    aittl.js; nothing for the rest. safeoff.js is the riskiest (writes settings, runs before restart). Fix: a throwaway-dir test per script like
    lane_check.sh does for lane.sh. M
21. autoupdate-job.ps1 beyond the regexes (finding 10), record-*.ps1, shot.sh, vision/app.py endpoints (only chat/embed/rerank via torch scripts that
    most lanes cannot run: no torch in the sandbox, speed.test.js:142 returns silently), files/fixed.json (no reference in test/). M
22. The headless checks (run.cjs layout shift, replay.cjs, shot.cjs) are manual or, for run.cjs, best-effort inside release.sh:63-67 (skipped with a
    message when playwright is missing, which it is in the lanes). So layout-shift 0 (Alex's top complaint class) is not gated where releases are
    made. Same remedy as 3: make the stub run reachable. M

## Slow / cost
23. Whole suite 63 s per release (release.sh:44 runs it, and lane builds run it again): ~30 s is the fixed sleeps in 9, ~3 s is the ct-wait
    process wait in pcjob.test.js:118 (kills the child at 3000 ms to prove "nothing within 3 s"), determinism.test.js runs 30 x 5 real engine timeouts
    (up to 30 s budget, 60 s for the hook one). Fake timers or smaller N (the 5 runs find ordering races; 30 searches add little over 10) would cut
    ~40 s. M

## What is good (keep)
replay.test.js (permanent ranking regression rows, public), lane_check.sh / release_check.sh (offline repo + fake gh: the best tests here),
determinism.test.js (the invariant Alex asked for, with a debug diff), thumbs fixture proxy.ts patch test, pcjob ct-wait run, aiw fake-vision server.

COMPLETE
