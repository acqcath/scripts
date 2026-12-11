# audit: page (files/page/01-11, inline.js, ct-wait.js)
Read so far (every line): ct-wait.js, page/01-base.js, 02-list.js, 03-images.js, 04-early.js, 05-sites-tools.js. Last read: 05-sites-tools.js:372 (end).
Not yet: 06-flag, 07-layout, 08-blocks, 09-answers, 10-panels, 11-init, inline.js.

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
- B3 (proved, low) 04-early.js:308 `SHOW.news && ...` while every sibling is `SHOW.x !== false` (04:229,258,290; 303 `!== false`). If SHOW.news is
  undefined the early "Top stories" start is skipped though the block itself (08/303) is on: either a missed speed-up or a deliberate default; no comment says which. S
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
