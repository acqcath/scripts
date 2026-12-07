# NEXT.md: open degoog tasks (the ONLY place hand-offs live)

Why: memory, chat text and scheduled-task prompts belong to one Claude account and don't move to another; the repo does
(2026-12-06: the v194 task list and old design talk existed only on the old account). So:
- Any chat that leaves work open writes it here, self-contained, in its last PR (done tasks deleted, not ticked).
- Parallel lanes (the user, 2026-12-06: liked several chats at once): the degoog control chat (CONTROL.md) starts ONE chat per independent
  open task, at most 2 at a time (2026-12-06 cons check: lanes save wall time, not tokens; more = usage-limit
  bursts (99% hit 2026-12-04), clashing implicit decisions, and two releases at once make a ⚑ harder to pin on one), each prompt ONE line: "degoog: read
  degoog/wip/NEXT.md and QUICKSTART.md, then do task N." Tasks that touch the same module or depend on each other
  are one lane. Releases stay safe in parallel: release.sh refuses a number main already used (exit 3 = rebranch
  from origin/main as the next number) and each chat still releases once.
- Claim first (v208, task 15): a chat's FIRST command after reading is `cd degoog/wip && sh lane.sh claim N` (stamps
  `[claimed <UTC>]` here through its own merged PR). Exit 9 = task N is live in another chat (or gone): stop, change
  nothing, final reply `done`. A claim is live while its stamp or the lane's last push to branch `lane-tN` is < 30 min
  old; builds push that heartbeat by themselves (build.py -> `lane.sh beat`), a step with no build for 20+ min runs
  `sh lane.sh beat` itself. A lane cut off anywhere (usage limit, refused tool, crash) goes quiet, and 30 min later its
  claim is free: the next start's `lane.sh claim` takes it over and resumes (v209: applies the dead lane's work from `lane-tN`, prints its `lane.sh save` note;
  a dead lane's open release PR is closed by the next release.sh). main changes only on a merged claim or release, so a
  lane dying between steps never touches degoog. No task given = the first unclaimed one.
- Who starts lanes (v200, v208): the PC job (../autoupdate-job.ps1 `Start-Lanes`) on every wake it already has (release,
  ⚑, its own retry time; never a timer) starts one chat per startable task, top of "## Open" first (order = priority:
  put urgent tasks on top), no count cap, never two with the same `[area: x]` (task 25). Startable = no
  `[wait: <signal>]`, not live (above), no start from the PC in the last 20 min, fewer than 4 starts in 24 h. A task that
  died is simply started again; usage/rate limits are silent (lanes wait for the reset, never a note); only a start still
  failing after 6 h becomes a note on degoog's page. 'go' in the degoog control chat is the fallback (PC off). A task that
  waits on data or a ⚑ carries `[wait: <signal>]` on its FIRST line; whoever sees the signal met (control on 'go', a
  reports chat, a lane) removes the mark in a small-edit PR, and the next wake starts it.
- Decisions go to their spec file (top box: SNIPPETS.md), commands/facts to QUICKSTART.md; this file only lists work.

## Needs Alex (pertinent items not yet relayed/done; only the control chat deletes a line; format in /CLAUDE.md)

## Open (2026-12-06)
25. [claimed 2026-12-07 19:28:34] FIRST. [area: pcjob] Lanes: drop the daytime cap, run by area (Alex, 2026-12-07 19:2x UTC: "i will always have room to use
   claude myself. dont do that kinda bs. just do whatever is optimal for token useage for the week and also doesnt
   unnecessarily take up extra time"). Small. autoupdate-job.ps1 `Start-Lanes`: no lane count cap and no hours rule
   (Alex 19:3x: "i dont see why there should be a daytime limit at all"; drop the 10:00-23:00 cap of 1 and the cap of 2; fix the comment near line 586 and this file's header line); never start a task whose first-line
   `[area: x]` matches a live lane's (`all` = runs alone; no tag = no clash). Same Python-mirror probe as v208.
23. [claimed 2026-12-07 19:28:30] FIRST. [area: lanetools] No edit to a running task gets lost (Alex, 2026-12-07 18:4x UTC: "im not sure if ur task 19 is actually being
   edited since doesnt it read once then just run everything? i dont want my things to go unsolved"). Small. Enforce in
   code, not notes: `lane.sh claim N` records a hash of task N's text in NEXT.md; `lane.sh save` and release.sh re-read
   origin/main's NEXT.md and, if task N's text changed since the claim, print the new text and refuse the release until
   the lane covers it or splits the uncovered part into a new task (Lane log `next:` names it). Probe: claim, edit the
   task on main, release must refuse, then pass once handled. Today's backstop task 20 stays until 19 is checked.

22. [area: pcjob] Burn fewer tokens (Alex, 2026-12-07 18:4x UTC: "pls figure out a way to stop burning thru tokens so fast"). Small
   unless measuring needs more. (a) Measure first: per lane, tokens/cost from the PC CLI's own output (job.cost exists
   for reports) and what each lane spends on reading vs building; put the numbers in QUICKSTART. (b) The PC's
   `Start-Lanes` runs tasks NEXT.md marks "small" on a cheaper model (Sonnet) and keeps Opus for big work; a small task
   that fails its tests is retried once on Opus. (c) Cut lane reading: a lane reads QUICKSTART's fast-path section + its
   task + MAP.md line ranges only, never whole spec files (grep the section). (d) Reports chat: rotate sooner when cost
   per report rises (CostRetire exists: check it's firing). Report before/after cost per lane on the feed.

21. [area: topbox] Top box: the same fields for every search of a kind (Alex, 2026-12-07 18:3x UTC: "why does it need the pc's ai arent there
   better ways to go about filling in the snippet. i dont want random snippet info every time i want the same info for every
   search"). Big work: gate it. Spec: SNIPPETS.md, the SUPERSEDED line (fixed fields per kind, structured data first, AI only
   fills a missing field off the critical path). Overrides anything task 1 built on per-search fact picking; coordinate
   with 19 (speed: no AI on the critical path). Then the control chat tells Alex what changed.
   UPDATED 18:4x UTC (Alex: fields filled immediately on the first search, never "next time"): read SNIPPETS.md's
   REPLACED lines; if this task's lane started before them, its release must still cover them (or name task 21 as next).

19. [claimed 2026-12-07 19:28:32] [area: topbox] FIRST (before 17, 18). Speed, step 2 (Alex, 2026-12-07 18:2x UTC: "optimize everything for speed. its incredibly slow
   right now"). Big work: gate it (GATE.md v213 has step 1). v213 measures where the wait is (feed `spd`: per tab and
   phone/PC first results, top box filled, request vs server time, size; server parts engines/meant/rank/widen; real
   searches only; QUICKSTART "Speed") and stopped the card/product data from holding page-1 Web results. Now: (a) read
   `spd` (whatever n it has; more searches sharpen it, don't wait for them) and fix the biggest column at the source;
   (b) the top box regardless: glance = Qwen3-1.7B through plain HF generate in ct-vision (files/vision/app.py `chat`,
   feed chat median ~5.2 s, 6.4 s with queueing), and on a glance miss (gl 3/8 answered) the AI summary (/sumai,
   `spd.sum`) only starts after it: weigh faster decoding (static cache / compile, a smaller output) and starting the
   summary earlier, measured by `spd.pg.web|*.box` (coordinate with 21: fixed fields from structured data, AI off the
   critical path); (c) Images/Videos cards wait up to 0.9 s for the vision score (page/03 visFlush): keep only if `spd`
   shows it's small. Nothing on the page may wait on the AI/top box (results first, box fills in without shifting
   anything); cache what repeats; drop or defer work that doesn't earn its time (PRINCIPLES 9, 11). Bump the `spd`
   counters tag (server/16 CTR_TAGS) with a fix so before/after are apart; report before/after in QUICKSTART "Speed";
   the control chat tells Alex what changed. The blank-space paragraph added here at 18:33 is task 20 (v213 didn't do it).
   Report before/after numbers on the feed and in QUICKSTART; the control chat tells Alex what changed.

2. [no data wait: Alex 2026-12-07, "instead of those tests just tell me what changed and i'll give feedback"; build from what the counters show so far + Alex's screenshots, then the control chat tells Alex what changed] Blocked sites, step 2 (v196 built detect + memory-only skip + next result fills the slot; status `blk`).
   v203 found v196's `alt` (0/23 on 2026-12-07 04:50) counts EVERY page-1 Web search that lost a page, product or not, so
   it can't fire the kill signal; v203 adds `blk.altP` (same, product searches only) and `blk.base` (product panels that
   lost nothing and had >= 2 facts; v205: counts survive releases, probe searches add `blk.pr`, compared per GATE v205). Once `altP` counts >= 20 panels, apply GATE.md v203's kill signal: altP >= 60% (or
   within 15 points of `base`) = done (delete this task); below = build the next alternative (Wikidata / the maker's
   page by the same model number) under its own GATE line. Also watch `blk.blocked` (29/185 on 2026-12-07): above half
   of fetched, or a ⚑ about missing stars/card for a site that opens fine, = drop the title-mismatch rule in
   `pageBlocked` (keep refusal codes + challenge marks).
4. [wait: 3+ sends with job.cost] Report cost trims: v197 puts the last send's cost and prompt size on the status feed (`job.cost`, `job.chars`).
   Once 3+ sends show them (fresh-chat first reports vs later ones), trim flagPick (files/server/09-flags.js) only
   where the numbers show waste; no numbers yet = leave it.
10. [wait: a `signin` PC note (feed `needsPc`) or Alex says 'sign the PC back in'] Sign the PC's Claude CLI in from afar
   (big work: gate it). v204 stopped every window on the PC: a signed-out CLI now only shows the note "the PC's Claude CLI
   is signed out ... Say 'sign the PC back in' in the degoog control chat" (key `signin`, autoupdate-job.ps1 `Start-Why`;
   job.txt logs the headless console's screen). Goal: Alex signs it in from his phone, never at the PC. Route to weigh
   first: the job runs `claude auth login` (or `claude setup-token`) in a headless console with the PC's browser kept
   shut (e.g. BROWSER set to a no-op), puts the sign-in URL into the note on degoog's page, and feeds the code Alex pastes
   into a field there (written to the plugin folder, wakes the job like a ⚑) into the waiting console. Probe first,
   cheaply: does the CLI print a URL and take a pasted code in a headless console without opening a browser?

14. [wait: rk.nav n >= 30 or rk.info pg n >= 30 (v211 counters; Alex's word on site searches decides sooner)] Ranking check, second read (Alex, 2026-12-07:
   "can u review that the rankings for shit are actually helpful"). First read done in v211 (numbers + reading in
   QUICKSTART "Ranking check"): googleLead and the vote fallback stay; site-name searches now lead with the named site
   when an engine has it top 3 (server/11 navLead). Next, by GATE v211's kill signal: (a) `rk.nav` by site at n >= 30:
   dg below sp or bing = drop/fix navLead; (b) `rk.info` pg vs `pgDg` (same searches) at pg n >= 30: gap > 15 points
   with `hid` > half the misses = the page's site cap/copies hide the best result (planPage cap 2 in core.js): let
   a reranker-best result through the cap; gap with few `hid` = boxes or the contentAsk lead swap (`box` counts boxes
   above; Related searches' place is task 13's). (c) `item` n still 0 = rkTarget's Wikipedia rule never fires: fix it.
   Alex's other screenshot: `something` had r/beatles at #1 (an item search: (c) first). Feed `lead` counts every tab.

17. [claimed 2026-12-07 19:28:27] [area: results] Dictionary pages never show at all unless the search asks for a definition (Alex, 2026-12-07 18:2x UTC: "i thought dictionary
   shouldnt show up ever unless i do [a definition] search"). v210 FOLDS them, so they still sit in the folded row and come
   back with a tap: wrong. This rule beats "fold, never hide" (that one is for off-intent junk): dictionary/definition
   pages and anything dictionary-like are dropped from every tab, box, card and the folded row unless the search asks for
   a definition or an equivalent ("define x", "x meaning", "what does x mean", "x synonym"...); write it into SNIPPETS.md
   word for word. Small: no gate beyond "small: <why>"; then the control chat tells Alex.

18. [area: all] Check everything against PRINCIPLES.md (Alex, 2026-12-07: "can we make sure we have consistent and sensible behavior
   everywhere" ... "check everything"). Big work: gate it. Walk every tab (Web, Images, Videos, Forums, News, Science,
   Tools, Settings, ⚑ box, notes), phone 390 px + PC 1280 px, real searches of each intent (site, fact, compare, browse,
   product, ambiguous name, definition): list each place that breaks a principle, then fix at the source, applying each
   fix everywhere it fits. Principle 11 rules the audit itself: only clear wins; removing a feature that doesn't earn its
   place is a fix. Taste calls: decide by the principles + Alex's stated rules, then the control chat tells Alex what
   changed (his reply is the test, GATE.md). Split into several releases if needed (Lane log `next: 18`). Coordinate with
   tasks 1, 14, 17 (don't redo their work; list their gaps for them).

20. [area: topbox] Top box blank space: the paragraph added to task 19 at 18:33 UTC, after 19's lane had already started reading. If 19's
   release covers it, delete this task; else do it (small unless it needs 19's loading change redone).
24. [area: topbox] Top box actions (SNIPPETS.md "Claude's picks" 2026-12-06, Actions; v212 built the rest of the picks; big work: gate it): one fixed action per card kind,
   same spot, picked from data: the word autocomplete most often adds after names of that kind (lyrics, recipe, install, directions, tickets,
   watch...); if the exact target isn't in the results, the best result of that type; kinds with no dominant next step (person, concept,
   contested) never get one. Nobody collects those counts yet: first route to weigh = the server counts, per kp/glance kind, the next word
   of the autocomplete suggestions it already gets for card searches (counts only, persisted like v205's ctrSave; probe searches add theirs),
   a kind's action = a word with a clear majority once n is enough (set the bar in the gate). Existing `act` (repo/package cards) stays.
   Coordinate with 21 (fixed fields per kind): the action is one more fixed field of the kind.

## Lane log (lanes -> the degoog control chat; format in CONTROL.md; newest last)
- 2026-12-06 22:14 task 4 (blocked sites): done v196 ; next: none (step 2 waits on `blk.alt` >= 20)
- 2026-12-06 22:16 task 6 (report cost on the feed): done v197 ; next: none (trims wait for 3+ sends, now task 4)
- 2026-12-06 22:27 task 2 (4 px shift at 390): done v198 ; next: task 1 (since done by v199)
- 2026-12-06 22:41 task 1 (folds, PAA place, relevance): done v199 ; next: none (live check is task 5, waits on searches)
- 2026-12-07 00:58 control setup (this file's Lane log + CONTROL.md): next: task 6 (zero-touch hand-off) is startable
- 2026-12-07 02:51 task 6 (zero-touch hand-off): done v200 ; next: none (1-5 all [wait: ...]; from now on the PC starts startable tasks itself)
- 2026-12-07 03:15 task 7 (Needs Alex PC toast): done v201 ; next: task 8 (Needs Alex on degoog's page; its wait on this release is met)
- 2026-12-07 03:22 task 8 (Needs Alex on degoog's page, no toasts): done v202 ; next: task 9
- 2026-12-07 05:05 task 2 (blocked sites step 2): done v203 ; next: none (alt 0/23 counted non-product searches; v203 adds blk.altP/base, task 2 re-waits on altP >= 20)
- 2026-12-07 05:00 task 9 (PC headless, no windows): done v204 ; next: none (task 10 waits on a `signin` note)
- 2026-12-07 05:24 task 3 (PC CLI on the new account): done, no release (feed 05:23: job.sent 05:03, flags 0, no job.failed, v204) ; next: none
- 2026-12-07 05:46 task 11 (data waits off Alex's searching): done v205 ; next: none (12 claimed; 1, 2 now count saved + probe searches; 5 waits on 2026-12-13 or a ⚑)
- 2026-12-07 05:52 task 12 (settings: empty card, shortcuts, stale update check): done v206 ; next: none
- 2026-12-07 07:30 task 14 (are Web rankings helpful): done v207 (measuring: status `rk`) ; next: none (14 re-waits on rk n >= 30; 13, 15 claimed)
- 2026-12-07 07:32 task 15 (usage-proof lanes): done v208 ; next: 13 (its 06:02 claim is dead: the PC restarts it on this release's wake)
- 2026-12-07 10:20 task 16 (resume after a cut-off): done v209 ; next: none (13 claimed; 1, 2, 4, 5, 10, 14 wait)
- 2026-12-07 10:55 task 13 (Web looks ugly): done v210 ; next: none (13 re-waits on `rel.n` >= 50: keep or drop Related searches)
- 2026-12-07 18:20 task 14 (rankings helpful?): done v211 (site-name searches: the named site leads when an engine has it top 3; googleLead + fallback kept by the numbers; rk measures sites + pgDg/hid) ; next: none (14 re-waits on rk.nav or info pg n >= 30)
- 2026-12-07 18:36 task 1 (top box picks): done v212 (no page reading: ladder kill signal met, shadow stopped; card: questions in spare lines answered in place, long names wrap, tap a fact = its result lights up, long-press = copy, swipe = next meaning) ; next: 19, 21, then 22 (top box actions)
- 2026-12-07 18:52 task 19 (speed): done v213 (measuring: feed `spd`, real searches, per tab and phone/PC; page-1 Web results no longer wait for the card/product data, late card fills the box in place) ; next: 19 (step 2: biggest `spd` cost + top box model time), 20 (blank space, not covered)
