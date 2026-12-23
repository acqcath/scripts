# Audit plan (synthesis of machinery, server-a, server-b, shared, page, tests, notes + AUDIT.md), 2026-12-11
Source slices: audit/<slice>.md (ids M, SA, SB, shared #, page D/B/U/S, tests #, notes #). Nothing here is built; Alex decides what becomes tasks.
Each line: what, evidence, risk, gain. S/M/L = size. "verified" = I ran or re-read it in the synthesis; the rest is a slice's own read.
Weak or already-answered findings were dropped (kept as "Checked, fine" in the slice files so nobody re-raises them).

## 1. How the parts work together (the picture)
degoog is a plugin that patches degoog's source (inline.js, ten patches), adds ~40 routes (server/12-routes) the page reaches through the
"bridge" (page/01-base), and reads results through a hook (`__ctResults`, server/11-rank). A PC job (autoupdate-job.ps1) and release.sh/lane.sh move work.
Order is decided in ONE place server-side (googleLead + relLead); the page only folds and draws. The pieces drifted in three ways:
1. Features were replaced but their old path was left running or in place: glance (replaced by the streamed AI answer), the ladder probe, probe
   searches, actw/etrial/measurement sets (questions closed), Prefer/Lower scores (task 88), the Forums step fold, the related-searches box, the
   snippet picker in answers.js, the Crossref publisher path. All sit next to the new path, still built, still tested, still in status payloads.
2. The same small job is written many times with small differences (caches, "normalize and split" text, host lists, relative dates, Beta math, JSON
   routes, URL/q parsing in the page, container lookup in the PC job).
3. Comments, headers and docs narrate history (v187, task 44, ...) and in places now say the opposite of the code.

## 2. Bugs (fix first; evidence in the slice file)
| # | What | Evidence | Risk if left | Size |
|---|------|----------|--------------|------|
| B1 | `/relay` lets `..` through: any local degoog route (POST + body) reachable, bypassing Settings sign-in (SB12) | verified in bun: regex passes `/api/plugin/x/../../api/settings/admin`; fetch resolves it to `/api/api/settings/admin` | highest: anything that can call the bridge can change settings | S |
| B2 | Status feed and screenshot feed use hardcoded public ntfy topics (SB22, SA17); control reads `needsPc`/`issue` from the feed and acts | topics are in the public repo; ntfy topics are open to post | forged status text reaches the control chat (injection) | M |
| B3 | History re-import duplicates every pair (SB13) | verified: stored `Math.round(t)` != raw `t` in the dedupe key | fake "kept twice" re-finding evidence when Personalized is on | S |
| B4 | pkgFill uses the flight card's `soft` test, removing package cards (page B9) | proved by reading | wrong cards missing | S |
| B5 | stkClean drops every "New ..." company (SA6), fltUrl Y4/FI wrong URLs (shared 20), `days until feb 31` = March 3 (shared 23) | all three run with bun in their slices | wrong answers shown | S each |
| B6 | persSplit can never be true: its only feeders (glanceFor, sidesFor) are dead (SB2) | grep: splitSeen callers | "no boost when sources disagree" silently off, docs claim it is on | M |
| B7 | thumbnail slow once = "null" for good (vision `IMG.put(u, False)` on timeout, SB15) | app.py:211-248 | Images tab scores/drops slow pictures until restart; inflates m65 `nul` | M |
| B8 | rankWait never learns when the reranker hangs (SB16); hedge returns the first try's failure while the second is running (SB19) | 11-rank:865, 19-same:41 | 1.6 s wait on every search while the model is down; different page per load | S each |
| B9 | autoupdate-job.ps1:258 `$retired += $id;  # ... Lane-Log` is one line: retire event never logged (M13) | read | lost audit trail of chat rotation | S |
| B10 | release.sh/lane.sh GEN lists drifted (M1), release does not rebuild/test on the normal path (M2), width/sameness check silently skipped (M4) | read | stale generated files or merge conflicts shipped | S |
| B11 | persDrop leaves `learn.json = null` after Delete all (SB20), shadow run refills memory after drop (SB21) | read | "deleted" data object reappears | S |
| B12 | seo/flags: aiAsk returns "" not null on empty stream (SA7), two plugin-settings readers disagree (SA8), flagPick cut JSON (SA16), geocode failure cached as success (SA11) | read (slice) | silent wrong results | S each |
Medium-confidence, unproven (reproduce before fixing): wheel double speed (page B10), early `GO` undefined in dead code (B11 is dead code anyway),
aiw retry ignores a differing second run (SB26), KPD stays pending when the hook is never reached (SB29), SSRF-shaped fetches (SB24: thumbnails by hostname
shape, vision fetching client URLs).

## 3. Removals (dead or closed; each saves reading, build size, status noise, PC work)
Ordered by size of the win. Check test/ for each (tests that pin them go with them).
- R1 The glance pipeline: page `glanceAsk` has no caller (verified: only its definition and a comment), so /glance, /sumai, /sides, glanceFor, glAsk,
  glanceParse, GLANCE_SYS, GL_KINDS, sidesFor/sidesParse, sumFor, SUM_SYS, GLANCE counters, SPEED.glance/glChat/glSum/sum, status gl/glBy (~190 lines in
  11-rank + 3 routes + tests) plus answers.js glance helpers with no caller (shared 19, 27). L
- R2 Ladder (15-ladder + its counters, status, tests, LAD_OFF=true since v212, AUDIT item 1 wrong that it still queues) (SB3, notes 15). M
- R3 Closed collectors: 16-actw (GATE v288 read it), PROBE_Q/probeRun (PROBE_DAY 0), the m54/m65/m75 measurement sets once tasks 54/65/75 are closed
  (check NEXT), 14-etrial as a runner (keep `etrDegoog` for 18-meta). Together ~450 lines and the biggest part of the status feed (SB4-SB7). M
- R4 Page: Forums step fold, related-searches box leftovers, `visQueue` kind, outbox `rec`, aiFb/slotLines/CT_NOSNIP, orphan comments (page D1-D11). S
- R5 answers.js snippet picker block (snipQuery/snipMarks/snipSentences/wholeSentence/snipBlocked/snipMore, ~400 lines, shared 18), meaningPick/
  meaningOrder/kpLine, varietyOrder, the Crossref publisher path (SA19, shared 1). L
- R6 custom.css: dead classes (shared 33), `.wiki-card` styles hidden by another rule (34), degoog native card styles if proven unused (35). S-M
- R7 Prefer/Lower leftovers: SITE_SCORE/CHOICES/prefer/lower in 01-base (SA2), sports/typo gsp reader ~90 lines whose layout "isn't documented" (SA22), seoListBase (SA21), kindOf shadow (SA20). M
- R8 Repo debris: tracked `__pycache__/` (wip and vision), renders/, sweep.patch (does not apply), ROUND3-BUILD.md, the Docker->Podman move script (removed, task 186) once the PC is on Podman
  (needs one fact from Alex's feed), two write-only job files, probe-dependent notes (M6, M7, M16, M25, notes 21, 25). S
- R9 STATUS.md + degoog-status.yml bot commit (19 of last 60 commits, wakes the PC watcher; M3/M5). M
- R10 Test dead weight: closed-experiment tests, constant-pinning tests, unused exports, rerank_equiv.py (tests 11-15). S

## 4. Unification (build each once)
- U1 One bounded memo/cache helper (Map, TTL, negative TTL, in-flight sharing, LRU eviction): replaces ~25 hand-written caches (SA4, SA23, SB32,
  page S10/B2 unbounded per-tab maps, MEANC, KPB, PRDB, CHC...). M. Gain: fixes the clear()-all-at-once drops and the unbounded page maps for free.
- U2 One `grounded(text, haystack)` for numbers/names (aiwWhy, glanceParse ok/glNums, others), and fix its weakness (substring: "30" passes in "2030",
  3-letter stems) (SB27, SB34). M
- U3 One text normaliser `fold`/`words` (11 variants in answers.js alone plus core/page/server) (shared 9, 25; page U24). M
- U4 One Beta/binomial module (seoSure, betaAbove, betaGreater, betaDraw), one median/percentile (cutMedian, median, pct), one PRNG (shared 2, 4; SB36, SB37). S
- U5 Server routes: `jsonOut` + `bodyOf(req)` + `selfUrl()` instead of 20+ inline `new Response(JSON.stringify(...))` and 13 `req.json()` try/catch; one q-length rule (SB30, SB33, SB38). S
- U6 One relative-date/duration formatter (core relDate/dateLabel/ageShort, answers dayText/pkgAgo/spDay, page `ago`) (shared 24, page U15). M DONE v378 (task 133).
- U7 One airline table (ICAO vs FLT_AIR), one package-command route (pattern vs pkgQuery), one Wikidata fact path (wdFor vs kpCard) (shared 21, 22; SA5). M DONE v378 (task 133).
- U8 Page helpers: `resultUrl(el)` (14 copies), `curQ()` (15 copies), `page()` parse (10+), `idle()`, `imgPage()`, `hostOf()` with one strip rule, one `goTo`, one pass list for init and observer, one click delegator (page U1-U30). M DONE v378 (task 133).
- U9 PC job: `Get-Degoog`, one three-route file reader shared between watcher and job (pc-lib.ps1), one usage-limit parser, one bridge.js (M18-M22). M
- U10 Build: replace build.py's 14 regex excerpts with `bun build` from an entry that imports core/answers (M10); one merge routine in lane.sh/release.sh (M11); GitHub "delete head branches" setting instead of failing deletes (M12). M
- U11 Files by job: 09-flags (5 modules in one), 10-needs (the whole personalized recorder in the file named "needs"), status feed inside 12-routes, 09-answers.js 1,492 lines/15 features, answers.js 11 sections, custom.css as append-only patches with 699 `!important` (SA27, SB41, SB42, page U27, shared 31-32). L, do after removals
- U12 CSS: one token set (palette literals x30, two body-size systems), one rule for the three pill buttons and three source-line extras, GLANCE_ROWS from one place (shared 36-40). M

## 5. Speed (only what has evidence)
- P1 Personalized path is O(log size) per recorded search: full re-read + parse + f16 decode of up to 5 MB, and `kernelWidth` (300x300 dots) per persModel (SB17, SB18). Cache the parsed history and the kernel width. M. Gain: CPU on the PC after every search with Personalized on (and a correctness fix: the width currently uses the future).
- P2 `productFor` on every page-1 Web search (6 outside page fetches through WARP) though the needs call decides if a product panel is wanted (SA3, unproven which caller). M. Gain: the largest hidden per-search cost if confirmed.
- P3 `02-net` reads whole bodies before the size check (SA1); `07-typo` suggestions up to 8 sequential 1.5 s tries and sync 2-edit search (SA9, SA10). S-M
- P4 PC job wake costs 10-14 docker round trips (M18, M30); install self-check 60 of 74 s (AUDIT 12), safeoff probes up to 24 s (shared 42); whole test suite 63 s of which ~30 s fixed sleeps (tests 9, 23). S each.
- P5 custom.css 148 KB parsed every page load; removals R6/U12 plausibly 10-15% (measure with the cls check). M
- P6 status feed grows with dead counters and sets (m75 lists, LAD, ACTW): R2/R3 shrink the payload and ctrSave writes. S

## 6. Docs and notes (cheap, high clarity)
GATE.md 168 KB with 64% history: split an archive, add a "void numbers" line, tighten guard.py's column check (notes 1-6). HANDOFF.md (74 KB),
SNIPPETS-1204, parts of NOTES/SNIPPETS: archive or delete after folding live parts (notes 7-19). Comments with version/task tags: keep one-line why
(SB55). Contradictions to fix with the code they describe: 10-pers header ("changes nothing yet"), 11-rank "AI never reorders", 16-probe header,
vision/app.py header, custom.css "change these two numbers", QUICKSTART "dropped routine" vs a webhook-started lane (notes 8, 27).

## 7. Suggested order (each one release, small first)
1. B1 (/relay), B3, B8, B9, B11 (tiny fixes, each with a test). 2. B2 (feed trust) after Alex picks token vs signed payload.
3. R1+R2+R3 together (one dead-code release: remove glance/ladder/actw/probes/measurements and their tests; also fixes B6's false claim).
4. R4-R8 as one or two cleanup releases. 5. U1, U2, U5 (infrastructure that makes later removals smaller). 6. P1, P2.
7. The rest by value: answer bugs (B4, B5), CSS (R6, U12), PC job (U9), build (U10), docs (section 6).

## 8. Not read or not verified (so nothing is assumed covered)
- Runtime behavior: slices read code; only B1, B3, B5, B-fltUrl/feb31, the glanceAsk caller and the ladder flag were executed or grepped in the synthesis. B7, B8, B12, and the SSRF items are read-only findings: reproduce first.
- degoog's own source (not in this repo): selectors in custom.css that target it, `domainScoreList` behavior (SA2), whether the status/control tools trust feed text (B2).
- GATE.md, HANDOFF.md, NOTES.md, SNIPPETS.md were read by sub-readers in the notes slice, not line by line there.
- Whether the PC is on Podman (needed for R8 move script and the Docker branches).
- Tests that pin removed code were not listed per removal: list them when each removal is built.
- Slice counts (rough, by type): ~60 bugs/risks, ~45 dead or closed, ~70 same-job-twice, ~25 speed, ~60 contradictions/stale text/docs (about 270 findings across 7 slices; ~40 were dropped as weak or duplicates across slices).

COMPLETE
