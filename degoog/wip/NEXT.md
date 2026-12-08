# NEXT.md: open degoog tasks (the ONLY place hand-offs live)

Why: memory, chat text and scheduled-task prompts belong to one Claude account and don't move to another; the repo does
(2026-12-06: the v194 task list and old design talk existed only on the old account). So:
- Any chat that leaves work open writes it here, self-contained, in its last PR (done tasks deleted, not ticked).
- Parallel lanes (the user, 2026-12-06: liked several chats at once): the degoog control chat (CONTROL.md) starts ONE chat per independent
  open task, at most 2 at a time (2026-12-06 cons check: lanes save wall time, not tokens; more = usage-limit
  bursts (99% hit 2026-12-04), clashing implicit decisions, and two releases at once make a ⚑ harder to pin on one), each prompt ONE line: "degoog: read
  degoog/wip/NEXT.md and QUICKSTART.md, then do task N." (the PC's own prompt points at `lane.sh claim N`, task 22). Tasks that touch the same module or depend on each other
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
- Edits reach running lanes (v215, task 23): edit a task here anytime; its lane sees the new text (`lane.sh save`, builds) and
  can't release until it covers it (`lane.sh ack covered`) or splits it into a new task (`lane.sh ack split M`, Lane log `next:` M).
- Who starts lanes (v200, v208): the PC job (../autoupdate-job.ps1 `Start-Lanes`) on every wake it already has (release,
  ⚑, its own retry time; never a timer) starts one chat per startable task, top of "## Open" first (order = priority:
  put urgent tasks on top), no count cap, never two with the same `[area: x]` (task 25). Startable = no
  `[wait: <signal>]`, not live (above), no start from the PC in the last 20 min, fewer than 4 starts in 24 h. A task that
  died is simply started again; usage/rate limits are silent (lanes wait for the reset, never a note); only a start still
  failing after 6 h becomes a note on degoog's page. v219: a failed start no longer stops the other tasks and gets its own retry wake 31 min later;
  every wake's decisions (started / why not) are on the status feed as `job.lanes`. 'go' in the degoog control chat is the fallback (PC off). A task that
  waits on data or a ⚑ carries `[wait: <signal>]` on its FIRST line; whoever sees the signal met (control on 'go', a
  reports chat, a lane) removes the mark in a small-edit PR, and the next wake starts it.
- Size (task 22, tokens): put `[small]` on a task's FIRST line when it is a small fix or check (not "big work: gate it");
  the PC starts it on Sonnet (half Opus's price), and on Opus if that chat doesn't finish it.
- Decisions go to their spec file (top box: SNIPPETS.md), commands/facts to QUICKSTART.md; this file only lists work.

## Needs Alex (pertinent items not yet relayed/done; only the control chat deletes a line; format in /CLAUDE.md)
- 2026-12-07 23:59 New degoog tasks only start themselves while the PC's job works. To fix that once (2 min): open claude.ai/code/routines > New task > Set up manually; repo acqcath/scripts; model Sonnet 5.5; trigger GitHub event, Pull request closed; filters: Is merged equals true, Head branch matches regex (v|next-t)[0-9].* ; prompt: degoog: from fresh origin/main run `cd degoog/wip && sh lane.sh claim next`; if it says stop, reply done; else do that task per NEXT.md and QUICKSTART.md. Then tap Create.
- 2026-12-08 00:57 The token-saving change you asked for is built but not in effect: the permission check refused to merge it (PR #347). One risk: it changes the PC's update script, which could not be syntax-checked. To turn it on, tell the degoog control chat: merge PR #347

## Open (2026-12-06)
28. [small] [area: pcjob] [wait: a release merged after 2026-12-07 23:59 UTC, and 20 min later the status feed still shows nothing newer than v217] Is the PC
   still installing and reporting? (from task 27) No status message 19:56 -> 23:58 UTC, no sign v218-v220 were installed. The silence
   began before v218 (21:15) and v219 (21:16), so v219 didn't start it; v219's job diff reads fine (not parse-checked: the
   permission check refused running a downloaded PowerShell). Server posts only on a restart, a ⚑, an engine change or every 6 h,
   so check watcher/job first. Also keep the status under ntfy's 4096 bytes (it is ~6 KB, so it is stored as an attachment that
   expires after 3 h). If the feed shows a newer ver, delete this task but still do the size fix.
   Control 00:10 UTC 2026-12-08: the feed's `ver v221` posts from 00:02 on (ai false, small n) are not on main, so they
   look like a lane's test server posting to the real status topic: not the PC, don't count them for the wait above.
   Confirm, and stop test servers from posting there (add a gate check).
   Task 20's lane 00:1x: confirmed, they were its local degoog running the built plugin (server stopped). The gate check
   is still to do.

<<<<<<< HEAD
30. [small] [area: pcjob] [wait: feed job.lanes shows a "lane started: task N (sonnet|opus)" line and 2+ entries after "lane cost:"] Did the
   token cuts work (from task 22)? Check the started lane's cost line names the model Start-Lanes asked for (if not, `claude
   --cloud` ignores `--model`: find another way); put the new cost per lane next to the "before" in QUICKSTART "Token
   cost"; if a chat's cost still comes mostly from its ~87k-token start, say so there. autoupdate-job.ps1 was NOT
   parse-checked (no PowerShell here; the permission check refused the command that would have installed a parser): if the
   feed has no PC post at all after task 22's merge, read the diff of that file first and revert it if broken.
=======
22. [area: pcjob] [wait: Alex's OK to merge PR #347] BUILT, in PR #347, not merged (the permission check refused it): do not rebuild or merge without that OK; once OK'd, NEXT.md in #347 needs updating to main first. Burn fewer tokens (Alex, 2026-12-07 18:4x UTC: "pls figure out a way to stop burning thru tokens so fast"). Small
   unless measuring needs more. (a) Measure first: per lane, tokens/cost from the PC CLI's own output (job.cost exists
   for reports) and what each lane spends on reading vs building; put the numbers in QUICKSTART. (b) The PC's
   `Start-Lanes` runs tasks NEXT.md marks "small" on a cheaper model (Sonnet) and keeps Opus for big work; a small task
   that fails its tests is retried once on Opus. (c) Cut lane reading: a lane reads QUICKSTART's fast-path section + its
   task + MAP.md line ranges only, never whole spec files (grep the section). (d) Reports chat: rotate sooner when cost
   per report rises (CostRetire exists: check it's firing). Report before/after cost per lane on the feed.
>>>>>>> origin/main

21. [area: topbox] [wait: feed `fill` n >= 30 on 5+ kinds (v220 counters)] Top box: same fields for every search of a kind, step 2 (Alex,
   2026-12-07: "i want the same info for every search", "i want it immediately"). v220 built step 1 (QUICKSTART "Card
   fields"; GATE v220): CARD_KINDS, every source mapped into it, JSON-LD kind cards with the results, the model limited
   to a kind's fields. Left, by the numbers: (a) fill-rate rule: a field under ~70% in `s.<kind>` leaves its kind (or
   (b) covers it); (b) the model fills a drawn structured card's missing field from text already fetched inside a hard
   budget measured first (own short prompt, its p50/p90 on the feed), labels drawn at once only where that in-budget
   fill rate is high (no rows popping in or out); (c) product subtypes (phone, laptop, headphones, speaker...: "price + the
   2-3 specs that define that product type") from Wikidata class / JSON-LD category. Big work: gate each. Then the control
   chat tells Alex what changed (v220: same rows per kind, recipes/films/books/apps/shops from the pages' own data).

19. [area: topbox] [wait: spd.ai.gl mptOff n >= 20 (v217 A/B; ct-vision decodes every 5th answer plain)] Speed, step 3 (Alex,
   2026-12-07: "optimize everything for speed. its incredibly slow right now"). v217 (GATE v217) made the top box's model
   decode with prompt lookup and starts the AI summary at once on a glance miss. Next, by GATE v217's kill signal: (a)
   `spd.ai.gl.look` 0 with gen set = lookup fails on the PC (fallback): find why; (b) mpt p50 not below ~0.8x mptOff =
   it doesn't pay: weigh static cache + torch.compile under its own GATE line; (c) read `spd.pg` web box/first (phone, PC)
   at n >= 20 and fix the next biggest column (v213: engines p90 2 s = Startpage timeouts; left, googleLead needs it);
   (d) Images visFlush (0.9 s): keep unless `spd.pg.images` shows it's large. Report before/after in QUICKSTART "Speed".

4. [small] [wait: 3+ sends with job.cost] Report cost trims: v197 puts the last send's cost and prompt size on the status feed (`job.cost`, `job.chars`).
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

14. [small] [wait: rk.nav n >= 30 or rk.info pg n >= 30 (v211 counters; Alex's word on site searches decides sooner)] Ranking check, second read (Alex, 2026-12-07:
   "can u review that the rankings for shit are actually helpful"). First read done in v211 (numbers + reading in
   QUICKSTART "Ranking check"): googleLead and the vote fallback stay; site-name searches now lead with the named site
   when an engine has it top 3 (server/11 navLead). Next, by GATE v211's kill signal: (a) `rk.nav` by site at n >= 30:
   dg below sp or bing = drop/fix navLead; (b) `rk.info` pg vs `pgDg` (same searches) at pg n >= 30: gap > 15 points
   with `hid` > half the misses = the page's site cap/copies hide the best result (planPage cap 2 in core.js): let
   a reranker-best result through the cap; gap with few `hid` = boxes or the contentAsk lead swap (`box` counts boxes
   above; Related searches' place is task 13's). (c) `item` n still 0 = rkTarget's Wikipedia rule never fires: fix it.
   Alex's other screenshot: `something` had r/beatles at #1 (an item search: (c) first). Feed `lead` counts every tab.

18. [area: all] Check everything against PRINCIPLES.md (Alex, 2026-12-07: "can we make sure we have consistent and sensible behavior
   everywhere" ... "check everything"). Big work: gate it. Walk every tab (Web, Images, Videos, Forums, News, Science,
   Tools, Settings, ⚑ box, notes), phone 390 px + PC 1280 px, real searches of each intent (site, fact, compare, browse,
   product, ambiguous name, definition): list each place that breaks a principle, then fix at the source, applying each
   fix everywhere it fits. Principle 11 rules the audit itself: only clear wins; removing a feature that doesn't earn its
   place is a fix. Taste calls: decide by the principles + Alex's stated rules, then the control chat tells Alex what
   changed (his reply is the test, GATE.md). Split into several releases if needed (Lane log `next: 18`). Coordinate with
   tasks 1, 14, 17 (don't redo their work; list their gaps for them).
   Include product searches: most product panels are thin even when no page was blocked (`blk.base` 4/21 had 2+ facts, 2026-12-07).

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
- 2026-12-07 19:29 task 25 (lanes: no cap, area rule): done v214 ; next: 22 (pcjob, free now), 2
- 2026-12-07 19:45 task 23 (edits to a running task never lost): done v215 (lane.sh claim records the task text; save/builds show an edit made on main; release.sh refuses until `ack covered` or `ack split M`; test/lane_check.sh runs on every release) ; next: none
- 2026-12-07 19:34 task 17 (dictionary pages): done v216 (dropped, not folded, from every tab, box, card, top box inputs and the folded row unless the search asks about the word; "x meaning" chips / "what does x mean?" questions too; status `dict`) ; next: none
- 2026-12-07 19:41 task 19 (speed step 2): done v217 (top box model: prompt lookup decoding, A/B in spd.ai mpt vs mptOff; glance miss starts the summary at once; spd tag v217) ; next: 20 (blank space), 21; 19 re-waits on spd.ai.gl mptOff n >= 20
- 2026-12-07 21:15 task 2 (blocked sites step 2): done v218 (tell Alex: nothing looks different; blocked sites aren't costing product panels facts (5/33 with a block vs 4/21 without), so no extra source was built; the 48 background test searches a day are off) ; next: 18
- 2026-12-07 21:16 task 26 (PC stopped starting lanes): done v219 (job.txt out of reach, so cause not proven: a failed start broke the loop for every task and waited for the next release/⚑ to retry (no wake), a usage hold was silent; now failures continue + retry wake 31 min, hold/skips logged, last 8 lane lines on the feed `job.lanes`; the ADDED "start the moment they can" ask split to task 27) ; next: 27, 22
- 2026-12-07 21:22 task 21 (same fields per kind): done v220 (CARD_KINDS: fixed rows per kind for every source, never reordered by wording; JSON-LD recipe/film/book/app/shop cards with the results; the model names a kind and fills only its fields; feed `fill`) ; next: none (21 step 2 waits on `fill` n >= 30)
- 2026-12-07 23:59 task 27 (starts without the PC): done, no release (`lane.sh claim next` + Needs Alex: the GitHub-triggered task only he can make) ; next: 24 (22 pcjob free now); 28 waits
- 2026-12-08 00:17 task 20 (page freezes, "so slow"): done v221 (cause: the "N folded" row at the end of the results rewrote itself in every DOM pass, an endless loop that froze the tab once scrolled to the end, PC and phone, Web and Images; tell Alex it is fixed) ; next: 29 (top box blank space, split off)
<<<<<<< HEAD
- 2026-12-08 00:20 task 22 (burn fewer tokens): done, no release (lane reading 53 KB -> 1.2 KB brief printed by claim; [small] tasks start on Sonnet, others Opus; cost per lane in the Lane log + feed job.lanes; cost $1.24 sonnet-5-5, 31 req, 52% before first edit) ; next: 29, 24, 18 (30 waits)
=======
- 2026-12-08 00:57 task 22 (burn fewer tokens): blocked: PR #347 merge refused by the permission check, waits for Alex's OK ; next: none
- 2026-12-08 01:15 task 29 (top box blank space): done v222 (tell Alex: the top box is now only as tall as what's in it, no empty space; while an answer loads it holds 4 lines, tap for more; nothing to show = no box) ; next: 24
>>>>>>> origin/main
