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
  claim is free: the next start's `lane.sh claim` takes it over (the dead lane's work stays on `lane-tN` to reuse or drop;
  a dead lane's open release PR is closed by the next release.sh). main changes only on a merged claim or release, so a
  lane dying between steps never touches degoog. No task given = the first unclaimed one.
- Who starts lanes (v200, v208): the PC job (../autoupdate-job.ps1 `Start-Lanes`) on every wake it already has (release,
  ⚑, its own retry time; never a timer) starts one chat per startable task, top of "## Open" first (order = priority:
  put urgent tasks on top), at most 2 lanes overnight and 1 from 10:00 to 23:00 New York time. Startable = no
  `[wait: <signal>]`, not live (above), no start from the PC in the last 20 min, fewer than 4 starts in 24 h. A task that
  died is simply started again; usage/rate limits are silent (lanes wait for the reset, never a note); only a start still
  failing after 6 h becomes a note on degoog's page. 'go' in the degoog control chat is the fallback (PC off). A task that
  waits on data or a ⚑ carries `[wait: <signal>]` on its FIRST line; whoever sees the signal met (control on 'go', a
  reports chat, a lane) removes the mark in a small-edit PR, and the next wake starts it.
- Decisions go to their spec file (top box: SNIPPETS.md), commands/facts to QUICKSTART.md; this file only lists work.

## Needs Alex (pertinent items not yet relayed/done; only the control chat deletes a line; format in /CLAUDE.md)

## Open (2026-12-06)
1. [wait: ladder n + ladder.pr.n >= 30] Top box: build SNIPPETS.md "Claude's picks on what Alex delegated (2026-12-06)" (big work: gate it). Lookup ladder:
   wait for status `ladder` (v195 shadow probe) to reach n >= 30, then apply GATE.md v195's kill signal. Since v205 the
   counts survive releases and fixed probe searches add to `ladder.pr` (GATE v205: if `pr` and the real counts disagree
   once both have n >= 10, use the real ones only). Feed 2026-12-07 05:38: n 11, gain 1 lost 7, blocked 25/33 (already
   over half of fetched, v195's "don't build page reading" side). Unapproved
   proposals stay unbuilt; where a proposal conflicts with v194's rule (the knowledge card keeps the source's fact order), that rule wins.
2. [wait: blk.altP + blk.pr.altP >= 20 panels] Blocked sites, step 2 (v196 built detect + memory-only skip + next result fills the slot; status `blk`).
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
5. [wait: 2026-12-13, or a ⚑ about (a)-(d)] Check v199 (NEXT task 1, built 2026-12-06) live once ~20 Web + 5 Images searches have run: (a) a "More from <site>"
   box shows only for well-fitting different pages (else the fold line); (b) the "N folded · off-topic, duplicates"
   row appears only at the very bottom after endless scroll ends; (c) People also ask sits where its worth beats
   the results, needs block `questions` present in /needs; (d) Images/Videos cards on unrelated searches fold.
   Any ⚑ about one of these: apply GATE.md v199's kill signal for it. No ⚑ by 2026-12-13 = delete this task.
   (v205: these are page checks only Alex's own screen shows, so no probe can count them; the search-count wait was met,
   76 Web searches on v204 alone.)
10. [wait: a `signin` PC note (feed `needsPc`) or Alex says 'sign the PC back in'] Sign the PC's Claude CLI in from afar
   (big work: gate it). v204 stopped every window on the PC: a signed-out CLI now only shows the note "the PC's Claude CLI
   is signed out ... Say 'sign the PC back in' in the degoog control chat" (key `signin`, autoupdate-job.ps1 `Start-Why`;
   job.txt logs the headless console's screen). Goal: Alex signs it in from his phone, never at the PC. Route to weigh
   first: the job runs `claude auth login` (or `claude setup-token`) in a headless console with the PC's browser kept
   shut (e.g. BROWSER set to a no-op), puts the sign-in URL into the note on degoog's page, and feeds the code Alex pastes
   into a field there (written to the plugin folder, wakes the job like a ⚑) into the waiting console. Probe first,
   cheaply: does the CLI print a URL and take a pasted code in a headless console without opening a browser?

13. [claimed 2026-12-07 10:06:41] Web looks ugly (Alex, 2026-12-07 06:0x UTC, v206, screenshots of `something` on PC at ~870 px and ~1270 px wide: "i cant
   lie this shit is still ugly as fuck"). Big work: gate it. Redesign the Web page's look so it beats Google/Kagi at a glance,
   phone + PC, every tab; keep every SNIPPETS.md decision (rules there win; coordinate with task 1, don't build its picks).
   Seen in the screenshots, all to fix, plus anything unnamed you catch:
   (a) top box breaks SNIPPETS rules: a "From Wikipedia" source line and a long quoted Wikipedia paragraph (Alex wants no
       source line and no quote: wiki-card facts scraped from results); facts sit in a ragged grid (Artist | Album, then
       Released alone); the subtitle "Original song written and composed by George Harrison" reads like a raw description;
   (a2) Alex 06:4x (phone, `ecoflow river3`): "all of the snippets look ugly as hell. and does it really need to say at a
       glance every time": drop the "At a glance"/"From ..." label entirely (the box needs no header); fact labels are
       lowercase and loose ("capacity", "price currently $129": a word leaked into the value); the summary sentence just
       repeats the three facts; a big empty gap under the box; facts in a ragged 2-column grid. Every snippet kind, not just this one;
   (b) meaning pills run off the right edge, clipped mid-word ("Lasgo s", "T"), no sign there's more;
   (c) Related searches sits 2nd in the results as big pill buttons (5 full-width rows at 870 px) and pushes results down;
       Alex (06:0x, screenshot of `something borrowed blooms`): "not sure if i really need this or whether its in a helpful
       place". Decide from data, not taste: measure related-search clicks (and searches abandoned/rephrased right after);
       default = one compact row at the end of page 1 (where people look once results fail), never mid-results; drop
       junk suggestions (bare names like "zayah", "nina"); none at all when the measured click rate says it's dead weight.
       Same pass: the "More from <site>" heading and "More discussions" button are oversized vs the results around them;
   (d) a dictionary.com "Definition & Meaning" result on a non-definition search (Alex: definitions never appear unless asked);
   (e) no hierarchy: titles, fact values, pills, related searches and links are all the same blue on near-black; visited
       purple mixes in; spacing between blocks is uneven; at 1270 px the column sits left with a wide empty right side.
   Render and measure both widths + phone before release (QUICKSTART screenshot path), every similar element on every tab.

14. [wait: status `rk` (real) or `rk.pr` n >= 30 summed over nav+item+info] Act on the ranking numbers (Alex, 2026-12-07:
   "can u review that the rankings for shit are actually helpful"). v207 measures, per page-1 Web search, whether the
   intent's best result (nav = the site named, item = the Wikipedia article named like the search, info = reranker's
   best; picked without looking at any order, server/15-rk `rkTarget`) is in the top 3 of: `sp` Startpage's own order,
   `vote` degoog's merge order, `bing` Bing's order, `dg` what the server sends (googleLead), `pg` what the page shows
   (results + boxes as slots; `box` = page misses with a box above a target the server had top 3). Feed: `rk.<kind>`
   {n, sp, dg, dgSp (dg on searches Startpage answered), vote, bing, pg, box}; probes (14 nav/item searches added) in
   `rk.pr`. Apply GATE v207's kill signal stage by stage, write the numbers into QUICKSTART "Ranking check", fix/remove
   the stage responsible (big work: gate it): dgSp < sp = googleLead's tiers (site rules / anti-SEO lists); vote and dg
   below sp on searches Startpage missed = the fallback (use Bing's order when `bing` beats `vote`); pg < dg = page
   (site cap/copies, contentAsk lead swap, boxes placed above: Related searches/Discussions; coordinate with task 13,
   which owns Related searches' place and the dictionary result). Alex's screenshots (v206): `something borrowed
   blooms` had 2+ reddit threads and Related searches above the brand's own site; `something` had r/beatles at #1.
   Note: feed `lead` (53/141 on 2026-12-07) counts every tab, not only Web; don't read it as Startpage missing.

16. [claimed 2026-12-07 10:08:58] Lanes keep their progress through a cut-off (Alex, 2026-12-07: "for future when i dont tell u usage, i want things to be ok
   even if they get disrupted by usage midway. save credits by having progress not be totally ruined"). v208 restarts dead
   lanes; this makes the restart resume instead of redo: lane.sh (or release flow) commits + pushes WIP to the task's
   branch after each meaningful step with a short resume note there (done / next / gate decisions); `lane.sh claim N` on a
   task with such a branch checks it out and prints the note. Rule into QUICKSTART for every future task. Probe: kill a
   lane mid-task, restart, confirm it continues from the note without redoing finished steps.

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
