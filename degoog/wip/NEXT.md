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
- Claim first: a chat's FIRST push (small-edit path, before any build) marks its task `[claimed <UTC time>]` here,
  so no other chat takes it; a claim older than 3 h with no open PR is free again. No task given = the first
  unclaimed one.
- Decisions go to their spec file (top box: SNIPPETS.md), commands/facts to QUICKSTART.md; this file only lists work.

## Open (2026-12-06)
1. Top box: build SNIPPETS.md "Claude's picks on what Alex delegated (2026-12-06)" (big work: gate it). Lookup ladder:
   wait for status `ladder` (v195 shadow probe) to reach n >= 30, then apply GATE.md v195's kill signal. Unapproved
   proposals stay unbuilt; where a proposal conflicts with v194's rule (the knowledge card keeps the source's fact order), that rule wins.
2. Blocked sites, step 2 (v196 built detect + memory-only skip + next result fills the slot; status `blk`): once
   `blk.alt` counts >= 20 panels, apply GATE.md v196's kill signal: alt >= 60% = done (delete this task); below =
   build the next alternative (Wikidata / the maker's page by the same model number) under its own GATE line. Also
   watch `blk.blocked`: above half of fetched, or a ⚑ about missing stars/card for a site that opens fine, = drop
   the title-mismatch rule in `pageBlocked` (keep refusal codes + challenge marks).
3. PC CLI was re-signed to the new account (Alex, 2026-12-06): after the next ⚑, the status feed `job` should show a
   send to a new reports session; if it fails, fix per QUICKSTART "Another Claude account".
4. Report cost trims: v197 puts the last send's cost and prompt size on the status feed (`job.cost`, `job.chars`).
   Once 3+ sends show them (fresh-chat first reports vs later ones), trim flagPick (files/server/09-flags.js) only
   where the numbers show waste; no numbers yet = leave it.
5. Check v199 (NEXT task 1, built 2026-12-06) live once ~20 Web + 5 Images searches have run: (a) a "More from <site>"
   box shows only for well-fitting different pages (else the fold line); (b) the "N folded · off-topic, duplicates"
   row appears only at the very bottom after endless scroll ends; (c) People also ask sits where its worth beats
   the results, needs block `questions` present in /needs; (d) Images/Videos cards on unrelated searches fold.
   Any ⚑ about one of these: apply GATE.md v199's kill signal for it. No ⚑ by 2026-12-13 = delete this task.
6. [claimed 2026-12-07 02:47 UTC] Zero-touch hand-off (Alex, 2026-12-07: "if handoff is rejected can we figure something else out that way i dont
   gotta do shit every time"; at least act in one chat only, which the hub-chat line in /CLAUDE.md now covers). A
   scheduled run can't create scheduled tasks (refused 2026-12-06 22:14), and a standing trigger was refused without
   Alex's explicit OK. Build: the PC job (../autoupdate-job.ps1), after it installs a release, reads NEXT.md from
   main; if a task is startable (not waiting on data: mark waiting tasks `[wait: <signal>]` in this file) and
   unclaimed, it starts ONE new cloud chat the way `New-ReportsSession` does (`claude --cloud` in `conhost
   --headless`) with the one-line hand-off prompt, at most 2 lanes, and logs it in job.txt. No timer: only on a
   release wake. Big work: GATE line; probe = one headless `claude --cloud` start with a no-op prompt already works
   for reports sessions (check job.txt `New-ReportsSession` lines). Kill signal: a chat started twice for one task,
   or a start needing a visible window -> fall back to 'go' in the degoog control chat (CONTROL.md).

## Lane log (lanes -> the degoog control chat; format in CONTROL.md; newest last)
- 2026-12-06 22:14 task 4 (blocked sites): done v196 ; next: none (step 2 waits on `blk.alt` >= 20)
- 2026-12-06 22:16 task 6 (report cost on the feed): done v197 ; next: none (trims wait for 3+ sends, now task 4)
- 2026-12-06 22:27 task 2 (4 px shift at 390): done v198 ; next: task 1 (since done by v199)
- 2026-12-06 22:41 task 1 (folds, PAA place, relevance): done v199 ; next: none (live check is task 5, waits on searches)
- 2026-12-07 00:58 control setup (this file's Lane log + CONTROL.md): next: task 6 (zero-touch hand-off) is startable
