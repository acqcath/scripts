# audit: page (files/page/01-11, inline.js, ct-wait.js)
Read: every line of ct-wait.js, page/01-base.js .. 11-init.js and inline.js (6,297 lines). Not verified by running: timings (B5), wheel speed (B10), heap growth (B2, S9).

## Dead code / closed experiments
- D1 (proved) Forums "step" fold: 02-list.js:340,357-370 (`f.step` branch in foldPass, ~14 lines). foldPass is Web-only (listPass returns on !webTab,
  02:259) and its queue entries (02:301 `LP.pend.push({site,label,sim,after,els})`) never carry `step`; core.js planPage has no `step` anywhere
  (grep -w step core.js: only AI_STEPS). Forums folding is forumPass (v126). Remove the branch. S
- D2 (proved) Related searches box, cut in v229 (04-early.js:443-446): still there: `RELBOX` (04:331, only `.key/.el/.done`; nothing ever sets
  RELBOX.el or .key, so 08-blocks.js:455-458 never runs), `#ct-related` removal (04:337), isBox's `el.id==="ct-related"` (08:224), custom.css
  `#ct-related` rules (lines 85-90, 1221-1223, 1404-1411: ~20 lines, three generations of the same selector). Remove all. S
- D3 (proved) `visQueue(el, kind)` stores kind in `VS.q.push([el, kind])` (03:38) but visFlush reads only `[el]` (03:47,50,54): the parameter and the tuple
  are dead. `VS.t` (03:13) is never read or written (grep `VS\.t\b`: none). `MR[kind].btn` (03:85,128) never read (grep `\.btn\b`: none). S
- D4 stale headers: 04-early.js:1 and :315 still say "related searches"; 03-images.js:152-155 comments (preview panel / unsolved-search learning)
  sit above code they don't describe (SEEN_KIND click handler); 01-base.js:93-95 comment ("One look for everything the plugin adds...") describes
  fadeIn (01:112) but sits above the history.replaceState patch; 04-early.js:237-239 ("A team's game (ESPN)") sits above the weather ask (the
  sports ask is at :254). Contradiction between comment and code. S

## Bugs / risks
- B1 (unproven impact, proved inconsistent) two "is this page 1?" rules: 02-list.js:282 `!/[?&]page=[2-9]/` (page=10+ counts as page 1) vs
  02:148 `page > 1` and 04:224 `Number(page||1) <= 1`. The `fresh[0]===LP.first` guard makes 02:282 harmless today. One helper `pageNo()`. S
- B2 (proved) unbounded growth in a long tab: `QA_ANS` (05:132, one entry per People-also-ask question, a promise holding 8 search results each, never
  evicted); `newsPics` (02:493, cleared only by earlyStart 04:212, fine) ; IntersectionObserver `near` (02:464) keeps every observed result that never
  came near. Cap QA_ANS like FIXMEM (04:182 deletes the oldest at 50). S
- B3 (downgraded: style only) three spellings of the same switch test: `SHOW.news &&` (04:308), `SHOW.x !== false` (04:229,258,290,303), `SHOW.x` (08:379,403,463). 08:215
  gives every key a default `true` and merges the saved answer over it, so they behave the same unless the server sends null. Pick one (`SHOW.x`). S
- B4 (proved, cosmetic) 03-images.js:157-162 SEEN_KIND click handler is registered (capture, runs `closest` x9 per click) for everyone and only then
  checks `PERS`; the other PERS-only handlers sit inside `if (PERS)` (03:173). Move inside. S

## Same job done in more than one place
- U1 URL of a result: `el.dataset.resultUrl || el.querySelector("a.result-title")?.href` appears 14x in 02-list.js (lines 145,160,179,197,199,231,277(x3),312,...) and
  01-base.js:?/08-blocks.js (1 each); with aiKey() around it 6x. One `resUrl(el)` / `resKey(el)`. M (mechanical)
- U2 `new URL(location.href).searchParams.get("q")` inside try/catch: 11x (01:1 [curQ], 02:3, 03:3, 04:2, 05:1) although `curQ()` exists (01:180; it trims).
  Differences: curQ trims, the others don't (02:147 `if(!q)` relPass, 03:45 visFlush sends untrimmed q to the AI). Use curQ() or a `qRaw()`. S
- U3 history patching twice: 01-base.js:98-110 (replaceState strips &loaded) and 01:162-172 (counts searches by wrapping pushState+replaceState); window.fetch
  patched twice: 01:57 and 03:194 (refind, PERS only, wraps the first). Fold into one wrapper each, in 01. M
- U4 "go to this search with other text" built twice: 04-early.js:345 `go()` and 05-sites-tools.js:3 `goTo()`, same five deleted params. One helper. S
- U5 page-of-an-image lookup `IMGU.get(src)||IMGU.get(origOf(src))||IMGU.get(im?.dataset.fallback||"")`: 03:92,292,374,395,417 (5x). One `imgPage(im)`. S
- U6 `/api/command` POST + "is this card usable" regex `/Usage:|not found|could not|no results|error/i` twice: 04:110-113 and 04:169-171; the
  "re-run the card's <script>s" loop twice: 04:105 and 04:165 (09 likely a third: check when 09 is read). One `cmdCard(bang)`. S
- U7 `CT.resultsSubject(titles, new RegExp(...))` built identically at 04:141 and 04:154 (weather branch + generic branch of cardCheck). S
- U8 requestIdleCallback-or-setTimeout shim: 02:8, 05:290, 07:178 (and inline.js:139 style). One `idle(f, ms)`. S
- U9 DOM building: `mk()` (used 02, 03, 05:22-45) vs raw `document.createElement`+className (05:191-282, 04:407-440, 05:322-353): two styles in the
  same files. Use mk everywhere. M (mechanical, no behavior)
- U10 `MR[kind]` initial object literal written twice: 03:85 and 03:128. `UF`/`ufNew` (02:78) is the same idea once more for the web list. S
- U11 `/[?&]type=news\b/.test(location.search)` 3x in row() (02:601,605,609) next to `curType()` which exists. S
- U12 nearWord (04:316) is a hand-written Levenshtein; core.js:215 has `lev`. Check whether lev can be exported (different limit rule) before merging. S

## Speed / structure
- S1 04-early.js:186 `ask()`: one 1,500-character line that dispatches every route's side effect (kp, kpvs, wx, dict, stk, sports, pkg, flt, qs) twice
  (success and failure branches repeat sports/pkg/flt/dict). A table `ON_DATA = {kp: [...], ...}` shrinks it and makes adding a card one line. M
- S2 04-early.js:361 and 05-sites-tools.js:171: a ~90-line body written as `((j) => {...})(ready(...))`, an IIFE with no reason to be one; `extras` and `paa`
  are really "wait for early data, then draw". Name the draw function. S
- S3 03-images.js:468-483 command-tail fetch (`/api/commands` on every page load, uncached) + `tails` + `CODE_TAIL` live in the images file but belong with
  bangFor (04). Cache the list in localStorage with the sites cache, or ask the server once per release. S
- S4 02-list.js:256 forumLab does `[...FP.groups].find(...)` per call (O(groups) per result); store the name on the group. S
- S5 02-list.js:136 aiKeep uses `low.includes` in a filter (O(n^2), n = batch, tiny). Ignore.
- S6 ct-wait.js: clean (the abort timer `dog` isn't cleared on a non-ok answer, harmless: the process exits on any result). No finding.

## Added by files 06-08
- D5 (proved) outbox sender `rec` (06-flag.js:634 `OUT_SEND.rec`) has no producer: the only `outAdd` calls are "site" (05:108), "shot" (06:423,425), "flag" (06:571); the
  recorder (03:170,183) calls `bridge("rec")` directly, so a failed record is lost instead of queued. Either delete the entry or (better, small) route 03's two
  `bridge("rec")` through outAdd so personalized-results records survive a restart like reports do. S
- D6 (proved) 06-flag.js:518 and :544 `box.requestSubmit ? box.requestSubmit() : box.dispatchEvent(...)`: requestSubmit exists in every browser the page
  supports (Safari 16+, Firefox 75+); the fallback is dead. S
- D7 07-layout.js:85 `Math.min(want, Math.max(A, Math.min(want, B)))`: the inner `Math.min(want, B)` is redundant (equals `Math.min(want, Math.max(A, B))`; checked by case: B>want
  -> both give want). S
- D8 stale comment vs code, 07-layout.js:214-216: says "a phone is always the 3 columns" and code gives 2 up to 520 px (v249). S
- D9 07-layout.js:123-124 orphan comment ("Where a box's text starts...") above restRect; it belongs to textTop (:134). 06-flag.js header (:1-4) says "Nothing else shows" fine.

## Bugs / risks (06-08)
- B5 (proved by reading, timing unproven) 06-flag.js:250-263 overlap check: for every pair of text elements `seenRect(a, ra0)` and `seenRect(b, rb0)` run BEFORE the cheap
  rectangle test, and seenRect walks every ancestor with getComputedStyle. `shown` entries already went through seenRect at :235 (result thrown away). n text boxes
  -> n^2/2 pairs x 2 x depth style reads. A results page has ~800-1500 text boxes: ~500k-1M pair visits at each ⚑ tap and each Send (twice per report, on a phone).
  Fix: store seenRect in `shown` at :235 (once per element), and test the raw rects first. M. Worth a timing run on a phone-size page before/after.
- B6 06-flag.js:118-119 + :176 two `error` listeners and :121 + :179 two layout-shift PerformanceObservers feed two stores (SNAP_ERR/SNAP_SHIFT, REC log). One listener each, two
  consumers. S
- B7 06-flag.js:577: the outside-click listeners are added in a setTimeout; if the box closes first (Escape fast, the outbox bounce) they're added after close() and never removed
  (harmless: both bail when #ct-flagbox is gone) -> leak of 2 listeners per open/close race. S
- B8 06-flag.js:587-588 two `blur` listeners on the note; merge. S

## Same job in more than one place (06-08)
- U13 three spellings of the SHOW test (see B3). S
- U14 host of a result address: `new URL(x).hostname.replace(/^www\./,"")` at 02:59,531, 03:?, 05:269, 08 (several) with THREE different strip rules: `(www)` (02), `(www|m|old)` (08:84,374), `(www|m)` (08:476),
  `(www|m|music)` (08:10 ytId). The same site gets different `h` in different boxes (m.youtube.com is "youtube.com" in Videos, "m.youtube.com" in a row's cite).
  One `hostOf(url)` in 01. S-M
- U15 relative-time formatting x3: page/08 `ago` (:40, "3 hours ago", Today/Yesterday/date), core `ageShort` (:517, "3 hr ago"), core `dateLabel` (:501). Same screen can show
  "3 hours ago" in a Discussions box and "3 hr ago" in a result row. One formatter (core). S
- U16 stacking of same-channel / similar videos twice: 03-images.js:297-320 `vidStack` (Videos tab) and 08-blocks.js:191-208 `vidBoxStack` (Web Videos box): same head finding
  (`ch` then CT.vidSimilar), same ".ct-vstack" "+N" badge, same title / aria-label text (" from ch" / " like this"), same click handler. Share `stackBadge(head)`. M
- U17 `mk()` (08:102) is the page's DOM helper but lives in the blocks file and is used from 02 on; `fadeIn`, `edgeRow` in 01. Move `mk` to 01-base. S
- U18 `box()` in groups() (08:335) takes 11 positional arguments (kind, test, max, build, title, tab, label, isRow, at, extra, stack), called with `undefined` holes (:403). An options object. S
- U19 `curType()` is defined in 06-flag.js:433 (used by 02, 03, 07, 09?...) and `tabNow` in 10-panels.js:445; `webTab` (01) derives from the same `type` parameter. Three ways to know
  "which tab": webTab, curType(), tabNow, plus ad-hoc `searchParams.get("type")` (03:181, 04:69). One `tab()` in 01. M
- U20 `q` read via `new URLSearchParams(location.search).get("q")` in 08:259,260,285,467 in addition to the 11 `new URL(location.href)` forms (U2 count is now 15+); `location.search` vs `location.href` give the same value. S

## Speed
- S7 06-flag.js:228 snapTake walks `document.body.querySelectorAll("*")` with getBoundingClientRect + getComputedStyle for every element, twice per report; only on a tap (not a hot path), fine apart from B5.
- S8 07-layout.js topGap runs `getComputedStyle` per top box and `first()` rect reads each pass; already "reads first, writes later" and gapSkip guards the endless-scroll case. No finding.

## Added by 09-answers
- B9 (BUG, proved) 09-answers.js:777 pkgFill: `if (a.nf && CT.fltQuery(curQ()).soft) { box.remove(); return; }` is fltFill's line pasted into the package card. For a
  package search `CT.fltQuery` returns null (answers.js:1653-1666 returns null unless the words are a flight number), so `.soft` throws TypeError (caught by `safe("pkg")`,
  console error each time) and a not-found package card is never removed; for the intended case the test must be `CT.pkgQuery(curQ()).soft` (pkgQuery returns {eco,n,cmd,soft},
  answers.js:1628). Effect: a "soft" package search ("lodash install"-style wording) whose registry says not-found keeps a "not found" card instead of vanishing. S, one word.
  (tests: page.test.js has no case for pkgFill with nf; add one.)
- D10 (proved) dead: `aiFb` (09:98 `() => {}`, called at :71), `slotLines()` (:28, a function returning the constant 4, used 4x), `globalThis.CT_NOSNIP` (:1395, set nowhere in repo incl.
  tests; CT_SLOT_MS is set by page.test.js:1356, keep). Stale: the comment at :9-10 (the "AI only where wording asks" rule) is overridden by aiWanted (:13-18, v140); AI_WORDS (:11) is NOT dead:
  its only user is kpWanted (10-panels.js:164), so it now means "don't build a knowledge card for judgement questions": rename it and move it next to kpWanted. S
- U21 the crosshair of the FX chart and the stock chart is the same code twice: fxHold/fxLet (09:299-324) and stkHold/stkLet (:711-745), each with its own 5 document
  pointer listeners (pointermove/down/leave/up/cancel), so every pointer move runs two closest() lookups. Only the label rewrite differs. One `chartHold(e)` with a per-kind
  `onPoint`. M
- U22 five "the answer came after the results were drawn: fill the reserved card in place" functions with one shape: wxFill (09:535), spLate (:630), stkFill (:747), pkgFill (:773),
  fltFill (:808): find the waiting box -> read early[route] -> build answer -> none = remove box and null ansVal, else replace + spdMark("box"). B9 above is the copy-paste
  risk of this. One `lateFill(route, boxSel, build)`; also removes the per-route lines in 04-early.js:186 `ask`. M
- U23 address normalizers: aiKey (01:46) and litKey (09:1078) differ only by trailing-slash regex (`\/$` vs `\/+$`) and where lowercase is applied. Use aiKey. S
- U24 text normalizers with NFKD + strip marks: glSumNew `ws` (09:883), moreWords (:1043), litNorm (:1067), plus 04's lower/wordsOf (:327-328) and core relWords. One `fold(t)`. S
- U25 page number parsed from the address 4x in 09 alone (`page`:1345, `rpg`:1368, `pg`:1389, onlyPass:1478) and in 02, 04, 05, 08 (see B1): 10+ copies of
  `Number(...searchParams.get("page") || 1)`. `pageNo()` once. S
- U26 18 `document.addEventListener("click", ...)` registrations (03 x3, 05 x2, 06 x2, 09 x9, 10, 11) each starting with its own `closest()` filter; every click runs all of them. One
  delegated table keyed by selector (also removes ordering bugs between capture/bubble copies). M
- S9 09-answers.js:1328 `fitRO` observes every card (:981, :1411) and never unobserves; cards are removed/replaced on each search (:975, :1352), so a long tab keeps removed cards
  alive through the observer's target list. (unproven; check in devtools heap after 30 searches.) `unobserve` where the card is removed. S
- S10 FXMEM (09:253), DICTAU (:451, object URLs never revoked), GLC (:1422), SUMC (:1125), AWC (:1158): five per-tab Maps with no cap (QA_ANS in B2 is the sixth); each holds one entry per
  search/word. FIXMEM (04:182) is the only one capped. One `lru(n)` helper. S
- U27 09-answers.js is 1,492 lines = 15 features (AI spot, shaped answers, answer card, converter, FX chart, dictionary, recipes, weather, stocks, sports, package, flight, snippet
  formats, AI answer box, ansPass, only-line). It is one file only because the build concatenates in numeric order. Split by card (09a-ai, 09b-card, 09c-cv, 09d-wx ... ) when U22 is done;
  nothing else needs it. L (mechanical)

## Added by 10-panels, 11-init, inline.js
- B10 (unproven, needs one headless check) wheel over a sideways row can scroll at double speed: `edgeRow` (01-base.js:121-126, on the row, scrollLeft += deltaY + preventDefault, no stopPropagation) AND the
  window-level handler 10-panels.js:462-471 (sideRow(ev.target) = the same row; scrollLeft += d; it never checks `ev.defaultPrevented`). Both run for the meanings row (meanRow -> edgeRow, 10:120).
  Check: test/headless/run.cjs:326 wheels over the meanings row; assert `scrollLeft` moved by exactly deltaY. Two implementations of one behaviour (U29): keep the window one (finds any row by computed style),
  drop edgeRow's wheel part. S
- B11 (BUG in dead code, proved) inline.js:81 (the early listener's `read`): `if(x&&x.ctPers&&x.url&&!GO())`: `GO` is defined nowhere (the early script's helper is lowercase `go`; grep `\bGO\b` finds only this use). If
  a result ever carried ctPers this throws ReferenceError and aborts reading the whole answer (AI verdicts, channels...). It never fires because the server emits no `ctPers` (grep -w ctPers files/server: 0 files):
  the Personalized-order feature (v167, page-side order) went in task 88. So: dead, and wrong if revived. Remove `__ctPERW` (inline.js:71 comment, :80 clear, :81 branch). S
- D11 (proved) 10-panels.js:442-445: the comment "Tab row: degoog redraws its tabs..." sits above `let tabNow = ""`; the code it describes is tabKeep in 11-init.js:3-26 (which writes tabNow at :15). Declare `tabNow` in 11 with tabKeep. S
- D12 inline.js (the name): it no longer holds any inline script; since v335 it is the installer's patch script (runs in the container, patches ten places of degoog's source, writes content-named files). Its first
  comment (:8-10) says so. Rename (`patch-degoog.js`) and the build/installer references. S
- U28 "who owns the top box / is this search another card's": decided in 6 places with six different conditions: kpWanted (10:163-167), kpAny (10:170), 04-early.js:232 (`!CT.answer` for Wikidata) and :254 (sports guard,
  a 9-term chain), aiWanted (09:13-18, `!bangFor`), the nosnip gate (09:1395, 8 terms) and vsPass. Each new card (weather, stock, dict, pkg, flight, recipes; Round 5) added one more term to each. One `ownerOf(q)` that
  returns the card kind (or none), computed once per search (CT side, testable), and the six call sites read it. M, and the biggest correctness lever on this slice (a card that shows when another one should have won).
- U29 wheel-to-sideways twice (B10); `edgeRow`'s scroll mask and `sideRow`'s drag are separate features. S
- U30 11-init.js:101-117 (`init`) and :120-132 (the MutationObserver) are two hand-typed pass lists that have drifted: init runs `glance` BEFORE `ansPass` (:106), the observer runs it LAST (:129); init lacks
  previewPass, aiPass, skelLearn; the observer lacks tabrescue/fixed (fine) and runs thumbs/skeleton/usage only on added nodes (init: whole body). Order inside a pass matters (cards "in the same pass"). One list
  `PASSES = [[name, fn, when], ...]` used by both, with the intentional differences written as data. M (risk: ordering; the existing page tests + headless cover it).
- U31 inline.js: the page-side copy of the early listener's answer reader (01-base.js:67-80, the `!globalThis.__ctEarly` branch) cannot run in the browser (the early script always sets __ctEarly=1 first, inline.js:85);
  it exists for page.test.js, which loads page/ without the early script. Two readers of the same fields (AIW, PUBW, caps at 3000/1000); the early one has 14 `globalThis.__ct*W` maps, each with its own
  `||(globalThis.X=new Map())` and its own cap loop (6 copies of `if(m.size>3000)Array.from(m.keys()).slice(0,1000)...`). Either make the page tests load the real early script, or make the page script the only reader. M
- U32 the ten degoog source patches in inline.js (:26-43 public cache, :133-153 settings, :154-166 shortcuts, :170-186 results hook, :190-200 pre hook, :204-214 query hook, :218-227 image proxy, :232-245 google order,
  :252-266 hedge, :272-278 anubis, :282-289 columns) repeat one shape: read file, if marker present say "in place", else regex/str match exactly once, write, log, else log "degoog's code changed, not patched". Eleven
  copies of the boilerplate. One `patch(file, marker, find, repl)`; also gives one place to report "N patches not applied" to the status feed, which today nothing does (grep `not patched` finds only the install log text).
  A degoog update that moves a line silently turns a feature off (results hook off = no AI scores, no shaped answers) and only the installer log says so. M, and valuable: a missing patch is invisible today.
- S11 11-init.js:141 a second whole-body subtree MutationObserver (`watch`) only to find five ids for a ResizeObserver, next to the main one (:119). Fold into the main pass (one `getElementById` x5). S
- S12 11-init.js:143-144 `scrollend` and a 150 ms debounced `scroll` both call atTop; on browsers with scrollend the second is redundant (keep for Safari<17). Feature-detect `"onscrollend" in window`. S
- S13 each mutation batch runs ~38 `safe()` passes (11:120-132); PASS_MS (per search, in every ⚑) already measures them. Nothing here is proven slow; the first thing to read in a ⚑ `passes` field. No change proposed
  without a measured top-3.
- X1 one-time DuckDuckGo switch (11-init.js:172-192): writes degoog's IndexedDB once per browser. Comment says "measured on this server". Could instead be the server-side default of the engine (degoog settings seed);
  unproven whether degoog exposes one. Low value, S.

## Verified and found fine (so nobody re-checks)
- ct-wait.js (76 lines): idle/update/timer/signin/reports logic is consistent with its header; the unclearable `dog` timeout on a non-ok answer is harmless (process exits on result).
- 01-base.js bridge/relay path (`post`, `bridgeReq` keepalive limit 60000 vs 64 KB) is right; `urlId`/`searchId` fix v105 holds; `cleanTitle0` has tests (page.test.js).
- 02-list.js relPass/relLate/ufCheck (the v221 "write only when changed" rule is followed everywhere checked: ufRow.lab, forumLab, meanBox).
- 04-early.js typo-fix pipeline (`extras`): `dkey`, ct-dym cache (50), `nearWord` bound: logic consistent. 05 saveSite/outbox contract (""/null/string) consistent with OUT_SEND.
- 07-layout.js topGap: reads before writes, one re-measure guard (`gapAgain`), gapSkip conservative.

## Counts
bugs/risks 11 (B1-B11; B9, B11 proved; B5, B10 need a run), dead code 12 (D1-D12), duplicates/unity 32 (U1-U32), speed/structure 13 (S1-S13, X1).
Top 3 for Alex: (1) pkgFill uses the flight check (B9: not-found package cards stay, console error each time); (2) six places decide which card owns the top box (U28) and 11 hand-copied patch blocks whose silent failure turns features off (U32);
(3) the ⚑ layout snapshot's overlap check is quadratic with style reads (B5): measure on a phone before ⚑ gets slower as pages grow.

COMPLETE
