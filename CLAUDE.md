# acqcath/scripts

Alex's rules and decisions live in Claude memory; this repo holds procedures, code, tasks and progress, never a copy of
a memory rule. A chat without injected memory (lanes, scheduled-task and reports chats) starts with ONE memory_read of
/preferences.md, /topics/claude-procedures.md and /topics/project-work.md, plus /areas/degoog-design.md before changing
what degoog does or shows. Where a repo line disagrees with memory, memory wins: fix the repo line in your PR.

degoog/ work: start with degoog/wip/QUICKSTART.md, then MAP.md line ranges. Rules 1 and 2 are enforced by code
(degoog/wip/hooks/guard.py, wired in .claude/settings.json):
1. Big work gate (what is big and the steps: memory project-work): the version's GATE.md row, written before its
   release; release.sh is blocked until it is there (row format: GATE.md header).
2. One merged release per session, then hand off (QUICKSTART rule 000); a second release is blocked. Only the dg chat
   (it ran ctl.sh and holds no task) may release more than once. In the release PR,
   write open work into degoog/wip/NEXT.md AND append the Lane log line
   `- <UTC> task N: done vNNN ; next: <startable tasks or none>` (release.sh refuses without it). Only the control chat
   (degoog/wip/CONTROL.md) schedules: never create_trigger from a lane. The PC job starts the tasks named startable
   (claim: `sh degoog/wip/lane.sh claim N`). Skip the hand-off only if the user already handed off or said to wait.
2b. Merge routes (enforced by guard.py + release.sh): code ships only with `sh release.sh vNNN` (commits every degoog/
   change, refuses a PR without code: never a follow-up PR); notes/NEXT.md only with `sh degoog/wip/lane.sh note "title"`
   (*.md only); a new task only with `sh degoog/wip/lane.sh add "<text>"`. A direct `gh api .../merge` or push to main is
   blocked.
3. A requested change (⚑ report or task) that would make degoog worse or be a no-op is NOT built: add a NEXT.md
   "## Needs Alex" line: what was asked, why it's worse, the better option if any. Alex decides.
3b. Your OWN idea judged worse or a no-op is dropped with one Lane log line, never asked. Needs Alex is only for: what
   Alex asked for that you won't build, a taste call between good options, a compromise that costs Alex something, or
   an action only Alex can do.
3c. Blocked-no-PC (cloud cannot reach the PC, search engines or the feed): never end it as a plain open task. Split it
   into a cloud probe + a task waiting on `probe.mN`, or mark it `sh degoog/wip/lane.sh needpc <signal>|run` (release.sh
   refuses the Lane log line without it).

Unread chats (lanes, scheduled-task and reports chats): the final reply is ONE word (`done`, `waiting` or `blocked`);
everything worth keeping goes to the repo in the PR: result/blocker -> Lane log line, open work -> NEXT.md, decisions ->
their spec file, facts/timings -> QUICKSTART.

Pertinent news (only: something only Alex can do, or degoog broken/degraded in a way Alex would notice and no lane can
fix now) reaches Alex as a NEXT.md "## Needs Alex" line (`- <UTC> <self-contained message, action last>`); the control
chat restates these and the PC's notes (feed `needsPc`) and is the only one that removes a line, once done. The PC is
only a server: anything may run there in the background, but nothing may need Alex at it (no pop-ups, visible windows
or sign-in prompts); a needed human step is a PC note worded so it can be done from wherever Alex is.

When the guard blocks something, do what its message says; never work around it (no other release route, no editing the
guard to pass). A rule that keeps failing gets fixed in the guard, at its source.
