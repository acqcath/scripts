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
- 2026-12-08 10:12 New degoog task chats may still not start: the PC's background watcher started before today's fix (v230) and only picks it up once GitHub answers it again or Windows restarts. If the status feed still shows v228 or v229 (or no new job.lanes line) when you read this, restart the PC once (or sign out of Windows and back in).

## Open (2026-12-06)
39. [area: all] Same page by construction, not by a page cache (Alex 2026-12-08: "the whole window will be layed out and look exactly the same no matter what i do and no matter what time of day i come back"; then: "couldnt u just make it so the behavior is consistent that way it doesnt even need to cache"). Why not a page snapshot: it adds a moving part, freezes a bad page for 12 h and fights every release. Instead every decision is a pure function of its inputs, and the inputs are the ones already kept for 12 h: (a) nothing on the page depends on arrival order: a slot's content is decided from the full input for that slot (late data fills only its own reserved slot, never replaces or reorders another), (b) the same inputs give the same output: the AI runs at temperature 0 with a fixed seed, and side data is kept alongside degoog's own result cache (its default, DEGOOG_CACHE_TTL_MS = 12 h; not ours, and consistency must not depend on it: it only saves time and engine calls), (c) no clock or random anywhere in layout; width only at the phone/PC breakpoint; back/forward restores scroll and opened folds. Then the v229 browser memo (page/09 boxWas/boxSet) is removed: it can only freeze a wrong first answer. Every control has one behaviour: a headless test per control taps it, checks the state, taps again, checks it is back; the cls-0 run adds a reload and a resize of each page and fails if any pixel of the layout differs between the two loads.
40. [area: all] Never "no results", never an error (Alex 2026-12-08: "sometimes tabs say results not found ... even if its gonna be slow it should at least appear not error out"). A tab never shows empty or an error while any engine can still answer: an engine that fails or times out is retried once and the others are waited for; empty is shown only after every engine answered empty twice. If engines fail, the last good results for that search are shown (served stale while refreshing). Images: thumbnails are fetched and cached on the PC (disk, kept with the results), served at the box size, every tile's box reserved before paint, lowest-res first. Speed targets in the feed (`spd`): results paint p50 < 1 s, thumbnails p50 < 300 ms; the release line reports before/after.
41. [claimed 2026-12-08 18:37:48] [area: topbox] BUILD the approved round 2 spec: [v231 BUILT: rule 10 / (c) field table (one label per meaning, app + language = software), rule 2 name-line dedupe, rule 3 no pictures, rule 6 product Price from shops (range when they disagree, outliers out). v232 BUILT: rule 1 (one pill row under the tabs on every tab, no "All", first meaning = plain search marked + its card, other pills switch the whole search, row data waited for with the results, lookup started before the engines via __ctPre, shares memoed per name). LEFT, next release first: cut animal + "other" kind cards (rule 10; server/03 kpRun must still return `alts` (and qid/title for the row) with no card fields for a cut kind, or "mercury" loses its row: test it) and the (d) agree-on-thing gate (perfume/plant) with a recorded test; then rule 4 2-column facts on PC with more rows (rows still capped at GLANCE_ROWS 4, so product specs rarely show), rule 3 icons, rule 5 compare + live cards, rule 9 loading, rule 11, rule 13 details, (e) fill/retry.] SNIPPETS.md "Round 2 (2026-12-08)" rules 1-7, 9-11 and 13 (canvas "degoog redesign" round 2 boards) win over (a)-(e) below where they differ; (b) is REPLACED by rule 2 (same wiki card whatever the wording). Earlier notes: Top box: one look built from what it holds, no redundant fields, shown only at the right time (Alex 2026-12-08: perfume search got a card about a plant; "theres always a time and place"; "price? shouldnt that be included in product? can we get rid of redundancies"; "when something is underneath the thing it should [be] the snippet that answers"; "the snippet appearance shouldnt depend on what the snippet is, it should depend on what the snippet contains").
   (a) Looks follow content, not kind: the box is drawn from a few content pieces, the same everywhere: name line (name · what it is, action + ✦ at the right), lead (the direct answer, one line, bold), facts (aligned label/value; 2 columns on PC when values are short), ordered list (light grey numbers; only for sequences: steps), plain list (picks, events), compare table (X vs Y), for/against (contested), picture (right side). No per-kind templates: answer/steps/vs/best/news/contested stop being "formats" and become pieces any box can hold.
   (b) A question about one part of a thing is answered first: "golden gate height", "dbr10 weight", "iphone 16 price" -> lead = that value; the thing's other facts below, and the asked field is not repeated in them.
   (c) Kinds only decide which facts to fetch. One field list per kind, no duplicates or near-duplicates, one label per meaning everywhere (Length for every duration, Made by for every maker, Price for the current price):
   person: Born, Died, Known for | place: Country, Population, Area | organization: Founded, CEO, Headquarters | landmark: Location, Height, Opened, Architect | film: Released, Director, Length | show: First aired, Network, Seasons | song: Artist, Album, Released, Length | album: Artist, Released, Label | book: Author, Published, Series | game: Made by, Released, Platforms | band/musician: Origin, Formed, Genre | software (apps, programs, programming languages): Made by, Latest version, Runs on, Price | product: Price, Rating, Released, Made by + up to 4 specs that matter for its category | recipe: Total time, Serves, Rating | business: Address, Hours, Rating, Phone | animal: Conservation status, Lifespan, Size | medication: Used for, Side effects.
   Removed as redundant: List price + Launch price (-> Price), Built (= Opened), Founders (CEO + Founded cover it), Running time (-> Length), Developer/Manufacturer (-> Made by), app + language folded into software, Discontinued/Predecessor/Successor (not glance facts).
   (d) A kind's card shows only when the page-1 results clearly agree on the thing and its kind (most of the top 5 are about that same thing; titles/JSON-LD) AND the search names it (core namesIt); not clear -> the AI answer (task 42), never a guess.
   (e) Filled from structured data first (page JSON-LD/Wikidata), then the model reading the top results with every value checked against a page; may arrive after the results; failed sources retried with backoff; if both fail the slot shows the AI answer, so it is never empty and never another thing. Test: dbr10 and dbr12 show the same fields; the perfume search shows a product card; "golden gate height" leads with the height; a recorded set of 30 searches gets zero cards about another thing.
42. [area: topbox] BUILD after 41 (same area): SNIPPETS.md "Round 2 (2026-12-08)" rule 8 (4-line slot, never-fail chain, Load again last) wins over the text below. AI answer like Gemini's (Alex 2026-12-08: "that should also be acting like gemini"; feed speed.glance p50 10.2 s is far too slow). For searches with no card kind: an answer written from the top results, streamed word by word into the box (as good as Gemini's AI overview, as fast: first words < 1 s, then >= 40 words/s. Measure on the PC's GPU and pick the best model that meets that; the model size is the only compromise allowed, recorded with the measurements in the GATE line; Alex: "i dont want something inferior, but only make compromises where absolutely necessary"), a few short paragraphs or bullets, the box grows only on a tap ("Show more"), and a follow-up field under it answers in place with the same results as context. No source line or result counts (Alex). Kept with the results at temperature 0 (task 39), so it is identical on reload. Never fails visibly: a model error retries; text already shown stays.
36. [area: report] ⚑ always sends a picture of the screen (Alex 2026-12-08: "cant the report always send a screenshot?"; replaces the v229 paperclip decision). Automatic, no button, no prompt: a web page can't take a real screenshot without a permission prompt every time (getDisplayMedia), and iPhone Safari can't at all, so the page renders what it shows itself: on ⚑, draw the visible viewport (the report's existing closed + open captures) to an image from the live DOM with its computed CSS (SVG foreignObject -> canvas -> PNG, images inlined or boxed), at the device's width; send it with the report; the reports chat gets it with the report text. Same release, the box itself (canvas "degoog redesign", boards Report/ReportTyping/ReportPC; Alex 2026-12-08: "phone report looks like shit. we've regressed so far" about a from-scratch redraw): keep today's box exactly (heading "What's wrong?" + ×, chips in the even 2-column grid, note "Anything else? (optional)", Send, the phone sheet and typing layout, Enter sends, drafts) and change only: 8 chips -> 4 (Missing result, Wrong order, Outdated, Slow: what the picture can't show), and no version text in the row. Test: a report from 390 and 1280 carries a PNG whose size matches the viewport; no layout shift; report send time stays under ~1 s.
38. [area: topbox] Box name size (Alex 2026-12-08 on v229: "idk if the big font really is doing it for me for the snippet"): the top box's name drops from the title size (21/18 px) to body size, semibold (600), on its 24 px line; the " · type" stays body, secondary colour (custom.css v229 type block: `#at-a-glance .ct-info-n`). Stays within the 4 sizes. Alex's eye is the test: show him phone + PC renders of a card search in the release line.
32. [small] [area: pcjob] [wait: control chat; needs a PowerShell parse check, which the safety check refused to lanes; when: manual] Leftover of
   task 31 (the note is already gone from degoog; nothing visible): in autoupdate-job.ps1 `Push-Needs` stop reading NEXT.md
   "## Needs Alex" (`$sec`, `$nl`, needs-next.txt, `next =` in needs.json; the server ignores it) and reword the comments
   there and in setup-autoupdate.ps1 that say notes show on degoog's page.

30. [small] [area: pcjob] [wait: feed job.lanes shows a "lane started: task N (sonnet|opus)" line and 2+ entries after "lane cost:"; when: job.lanes~lane started: task] Did the
   token cuts work (from task 22)? Check the started lane's cost line names the model Start-Lanes asked for (if not, `claude
   --cloud` ignores `--model`: find another way); put the new cost per lane next to the "before" in QUICKSTART "Token
   cost"; if a chat's cost still comes mostly from its ~87k-token start, say so there. autoupdate-job.ps1 parses with 0 errors (control, 2026-12-08); if the
   feed has no PC post at all after task 22's merge, read the diff of that file first and revert it if broken.

21. [area: topbox] [wait: feed `fill` n >= 30 on 5+ kinds (v220 counters); when: manual] Top box: same fields for every search of a kind, step 2 (Alex,
   2026-12-07: "i want the same info for every search", "i want it immediately"). v220 built step 1 (QUICKSTART "Card
   fields"; GATE v220): CARD_KINDS, every source mapped into it, JSON-LD kind cards with the results, the model limited
   to a kind's fields. Left, by the numbers: (a) fill-rate rule: a field under ~70% in `s.<kind>` leaves its kind (or
   (b) covers it); (b) the model fills a drawn structured card's missing field from text already fetched inside a hard
   budget measured first (own short prompt, its p50/p90 on the feed), labels drawn at once only where that in-budget
   fill rate is high (no rows popping in or out); (c) product subtypes (phone, laptop, headphones, speaker...: "price + the
   2-3 specs that define that product type") from Wikidata class / JSON-LD category. Big work: gate each. Then the control
   chat tells Alex what changed (v220: same rows per kind, recipes/films/books/apps/shops from the pages' own data).

19. [area: topbox] [wait: spd.ai.gl mptOff n >= 20 (v217 A/B; ct-vision decodes every 5th answer plain); when: spd.ai.gl.n>=100] Speed, step 3 (Alex,
   2026-12-07: "optimize everything for speed. its incredibly slow right now"). v217 (GATE v217) made the top box's model
   decode with prompt lookup and starts the AI summary at once on a glance miss. Next, by GATE v217's kill signal: (a)
   `spd.ai.gl.look` 0 with gen set = lookup fails on the PC (fallback): find why; (b) mpt p50 not below ~0.8x mptOff =
   it doesn't pay: weigh static cache + torch.compile under its own GATE line; (c) read `spd.pg` web box/first (phone, PC)
   at n >= 20 and fix the next biggest column (v213: engines p90 2 s = Startpage timeouts; left, googleLead needs it);
   (d) Images visFlush (0.9 s): keep unless `spd.pg.images` shows it's large. Report before/after in QUICKSTART "Speed".

4. [small] [wait: 3+ sends with job.cost; when: manual] Report cost trims: v197 puts the last send's cost and prompt size on the status feed (`job.cost`, `job.chars`).
   Once 3+ sends show them (fresh-chat first reports vs later ones), trim flagPick (files/server/09-flags.js) only
   where the numbers show waste; no numbers yet = leave it.
10. [wait: a `signin` PC note (feed `needsPc`) or Alex says 'sign the PC back in'; when: needsPc~sign] Sign the PC's Claude CLI in from afar
   (big work: gate it). v204 stopped every window on the PC: a signed-out CLI now only shows the note "the PC's Claude CLI
   is signed out ... Say 'sign the PC back in' in the degoog control chat" (key `signin`, autoupdate-job.ps1 `Start-Why`;
   job.txt logs the headless console's screen). Goal: Alex signs it in from his phone, never at the PC. Route to weigh
   first: the job runs `claude auth login` (or `claude setup-token`) in a headless console with the PC's browser kept
   shut (e.g. BROWSER set to a no-op), puts the sign-in URL into the note on degoog's page, and feeds the code Alex pastes
   into a field there (written to the plugin folder, wakes the job like a ⚑) into the waiting console. Probe first,
   cheaply: does the CLI print a URL and take a pasted code in a headless console without opening a browser?

14. [small] Ranking check, second read (Alex, 2026-12-07:
   "can u review that the rankings for shit are actually helpful"). First read done in v211 (numbers + reading in
   QUICKSTART "Ranking check"): googleLead and the vote fallback stay; site-name searches now lead with the named site
   when an engine has it top 3 (server/11 navLead). Next, by GATE v211's kill signal: (a) `rk.nav` by site at n >= 30:
   dg below sp or bing = drop/fix navLead; (b) `rk.info` pg vs `pgDg` (same searches) at pg n >= 30: gap > 15 points
   with `hid` > half the misses = the page's site cap/copies hide the best result (planPage cap 2 in core.js): let
   a reranker-best result through the cap; gap with few `hid` = boxes or the contentAsk lead swap (`box` counts boxes
   above; Related searches' place is task 13's). (c) `item` n still 0 = rkTarget's Wikipedia rule never fires: fix it.
   Alex's other screenshot: `something` had r/beatles at #1 (an item search: (c) first). Feed `lead` counts every tab.

18. [claimed 2026-12-08 02:33:35] [area: all] Check everything against PRINCIPLES.md (Alex, 2026-12-07: "can we make sure we have consistent and sensible behavior
   everywhere" ... "check everything"). Big work: gate it. Walk every tab (Web, Images, Videos, Forums, News, Science,
   Tools, Settings, ⚑ box, notes), phone 390 px + PC 1280 px, real searches of each intent (site, fact, compare, browse,
   product, ambiguous name, definition): list each place that breaks a principle, then fix at the source, applying each
   fix everywhere it fits. Principle 11 rules the audit itself: only clear wins; removing a feature that doesn't earn its
   place is a fix. Taste calls: decide by the principles + Alex's stated rules, then the control chat tells Alex what
   changed (his reply is the test, GATE.md). Split into several releases if needed (Lane log `next: 18`). Coordinate with
   tasks 1, 14, 17 (don't redo their work; list their gaps for them).
   Include product searches: most product panels are thin even when no page was blocked (`blk.base` 4/21 had 2+ facts, 2026-12-07).
     Release 1 done (v226): degoog's quoted-sentence box, off-screen active tab on phone, Images fold margin. Left to audit
     (don't redo the rest: Web 7 intents, all tabs, ⚑ box at 390+1280 with the answer AI off showed nothing else clear):
     top box + AI answers with the AI on and product panels (need live data: feed / reports), News rows on phone with real
     news items (no snippet, 16 px further in than other tabs), our Settings sections, notes, Tools. Local real degoog for
     renders: QUICKSTART "Sandbox limits" (engines are ESM, `export const type`; DEGOOG_DANGEROUSLY_NO_PASSWORD=true for Settings).

24. [area: topbox] Top box actions,
   step 2 (SNIPPETS.md "Claude's picks" 2026-12-06, Actions; GATE v223). Step 1 built v223: server/16-actw.js counts the word
   autocomplete adds after 24 fixed public names per CARD_KINDS kind; feed `actw.<kind>` = "n<names> word=<first added>/<added>".
   Now read it and decide: a kind gets an action only if one word that names a next step (not a kind word like "movie") is added
   for >= 60% of n >= 20 names and clearly leads the runner-up; person / contested / no such word = none (none anywhere = drop
   this task). Then build: one more fixed field of the kind, same spot (the card's action button); target = the exact page if in
   the results, else the best result of that type. Existing `act` (repo/package cards) stays. Gate it (fresh-eyes review).
46. [wait: v233 on the PC; when: ver~v233] [area: pcjob] Task 45's rest, once v233 runs on the PC. v233 (task 45) made a PC start count only once its chat claims: job.lanes now shows "lane claimed: task N, X min after its start" or "lane start failed: task N, chat <id> never claimed in 6 min; prompt sent to it again (CLI: ...)" (then a new chat 31 min later); starts use --permission-mode auto and keep the CLI attached 60 s after the id (before: killed within 2 s); job.txt gets the CLI screen after each start ("lane start (task N) screen after <id>"). Read job.lanes after the first PC start on v233: (a) claimed = the chain works: watch one release go through every step (push -> ping -> PC wakes -> start -> claim -> release -> install -> feed ver -> next start) with no nudge and write the measured times in QUICKSTART "Task starting"; (b) never claimed = read the screen line (ask for it as a PC note if job.txt is out of reach: add it to needs.json/job.lanes) and fix the cause it names (permission mode refused, prompt not delivered, repo/branch); if the re-sent prompt worked where the start didn't, make the start create the chat with a short title and send the prompt with `claude -p --cloud <id>` always. Also the cut audit still open: feed fields nothing reads (server status builder vs every reader: control chat CONTROL.md, QUICKSTART, tests), repo docs nobody reads (HANDOFF.md 74 KB, SPEC.md, PLAN.md, BUDGET.md, SNIPPETS-1204.md: each needs a reader named in QUICKSTART or goes), PC files without a limit (job.txt 200 KB and lanes-started.txt 7 days are capped; check the rest of %LOCALAPPDATA%\clean-titles). Record cuts in the GATE line.
44. [wait: design round; when: manual] [area: design] Next design round (Alex 2026-12-08: "Next design round"): the other tabs (Images, Videos, Forums, News, Science): every scenario, data from the feed, keep/change/remove each element, boards on the canvas "degoog redesign"; same rules as SNIPPETS.md Round 2 (scan first, every piece a rule for its whole class, site-wide consistency).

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
- 2026-12-08 00:20 task 22 (burn fewer tokens): done, no release (lane reading 53 KB -> 1.2 KB brief printed by claim; [small] tasks start on Sonnet, others Opus; cost per lane in the Lane log + feed job.lanes; cost $1.24 sonnet-5-5, 31 req, 52% before first edit) ; next: 29, 24, 18 (30 waits)
- 2026-12-08 00:57 task 22 (burn fewer tokens): blocked: PR #347 merge refused by the permission check, waits for Alex's OK ; next: none
- 2026-12-08 01:15 task 29 (top box blank space): done v222 (tell Alex: the top box is now only as tall as what's in it, no empty space; while an answer loads it holds 4 lines, tap for more; nothing to show = no box) ; next: 24
- 2026-12-08 01:25 task 22: PR #347 merged by control after Alex OK'd the syntax check (autoupdate-job.ps1 parses with 0 errors) ; next: 24, 28
- 2026-12-08 01:31 task 24 (top box actions) step 1: done v223 (server counts which word autocomplete adds per card kind, from a fixed public name list; feed `actw`; nothing visible; autocomplete is unreachable from the cloud, so the data is collected on the PC) (cost $0.62 sonnet-5-5, 17 req, 53% before first edit) ; next: none (step 2 waits on `actw.at` 456/456)
- 2026-12-08 02:29 task 28 (status feed, task starting): done v224 (feed lane list readable, every status message under 4096 bytes with the rest on the -stats topic, test servers do not post, releases refused if a branch name or a wait is not machine-readable; waits of 14 and 24 were already met and are removed. PC job half NOT merged: syntax check refused, branch t28-pcjob. Why 18/28 sat: 18 [all] is blocked while any lane counts as running (a start counts 20 min even after its release) and no later wake follows; 28 most likely had a start that never claimed, same missing wake; not provable, the lane list was unreadable. Can still stall until t28-pcjob merges: a dead lane or skipped task until the next release or flag, met waits. Can still stall after: PC off or asleep, signed-out CLI, `when: manual` waits (4, 10 needs the note), a NEXT.md edit pushed without release.sh whose wait lacks when:, more than 4 failed lanes a day) (cost $1.02 sonnet-5-5, 20 req, 60% before first edit) ; next: 24, 14
- 2026-12-08 02:40 task 28: t28-pcjob merged by control after Alex OK'd the syntax check (parses with 0 errors) ; next: none
- 2026-12-08 02:39 task 31 (remove the needs-you note): done v225 (tell Alex: the "things need you" note is gone from degoog; Needs Alex lines and PC notes now reach you only in the control chat; PC job cleanup left as task 32, nothing visible) (cost $0.76 sonnet-5-5, 18 req, 42% before first edit) ; next: none
- 2026-12-08 02:50 task 18 (principles audit) part 1: done v226 (what Alex will notice: the plain quoted-sentence box with 'Found on' is gone, results start right under the tabs when there's no answer; on the phone the selected tab (e.g. Videos) is always in view; Images 'folded' button lines up with the pictures) (cost $1.75 sonnet-5-5, 56 req, 20% before first edit) ; next: 18, 34
- 2026-12-08 02:46 task 33: done v227 (a report sent while degoog restarts for an update is kept on the device and sent by itself, once; same for Prefer/Lower/Hide and "Not for this topic"; "Couldn't send" only if degoog refuses it) (cost $0.71 sonnet-5-5, 17 req, 41% before first edit) ; next: none
- 2026-12-08 02:52 task 35: done v228 (small fix: an opened fold has only its top "Hide" button; "Show less" at the bottom appears only when the opened list is taller than the screen) (cost $0.33 sonnet-5-5, 11 req, 41% before first edit) ; next: none
- 2026-12-08 07:24 task 34+redesign: done v229 ; next: 36, 18, 24
- 2026-12-08 08:20 control note: next: 38, 36, 37, 18, 24
- 2026-12-08 08:40 control note: next: 38, 36, 41, 40, 39, 42
- 2026-12-08 08:55 control note: next: 38, 36, 40, 39 (41, 42 wait for the top box design round)
- 2026-12-08 10:12 task 45: done v230 (PC job: main read raw -> git -> API, watcher never keeps an old main commit, every silent stop now a job.lanes line; found: v229 was merged without its install.ps1 (main's installer stayed v228, so the PC rightly stayed on v228); v230's installer carries v229's code, and the job's "up to date" line now names main's installer version) (cost $4.37 opus-5-5, 57 req, 38% before first edit) ; next: none
- 2026-12-08 10:16 task 41: done v231 (top box round 2, part 1: one field list per kind with no redundant labels, Price on product cards from the shops in the results, no fact that repeats the name line, no pictures in cards) (cost $3.80 opus-5-5, 63 req, 34% before first edit) ; next: 41
- 2026-12-08 18:47 task 41: done v232 (meanings pills: one row under the tabs on every tab, no All, first meaning on by default with its card, other pills switch the whole search; row data arrives with the results) (cost $4.25 opus-5-5, 67 req, 38% before first edit) ; next: 41
- 2026-12-08 18:49 task 45: done v233 (first PR #397 carried only this line: release.sh never committed the staged work, fixed there; the code landed in the follow-up PR; PC-started chats: a start counts only once its chat claims (claim check after 6 min; no claim = a failed-start line in job.lanes, the prompt re-sent to that chat, new chat after 31 min), --permission-mode auto, CLI kept attached 60 s after the id instead of killed in 2 s, self-contained prompt, daily cap counts claimed chats (and 8 starts max); cut wip leftovers d2/, s2.js, 390-apple_support.png, WIP-v229.md; lanes-started.txt kept to 7 days) (cost $2.66 opus-5-5, 53 req, 31% before first edit) ; next: 46
