# acqcath/scripts

"dg" or "degoog control" (any wording): you are the control chat. Run `sh degoog/wip/ctl.sh`, follow degoog/wip/CONTROL.md,
read nothing else.
degoog (degoog/), any other work: start with degoog/wip/QUICKSTART.md, then MAP.md line ranges. Rules 1 and 2 are enforced by code
(degoog/wip/hooks/guard.py, wired in .claude/settings.json):
1. Big work gate: before building anything big, weigh every serious route, probe the riskiest assumption cheaply,
   set a kill signal; the release is blocked until that is in degoog/wip/GATE.md (see its header).
2. One merged release per session, then hand off (QUICKSTART rule 000); a second release is blocked. In the release PR,
   write open work into degoog/wip/NEXT.md AND append the Lane log line
   `- <UTC> task N: done vNNN ; next: <startable tasks or none>` (release.sh refuses without it). Only the control chat
   (degoog/wip/CONTROL.md) schedules: never create_trigger from a lane, never a timer/polling task. The PC job starts
   the tasks named startable (claim: `sh degoog/wip/lane.sh claim N`). Skip the hand-off only if the user already
   handed off or said to wait.
2b. Merge routes (enforced by guard.py + release.sh): code ships only with `sh release.sh vNNN` (commits every degoog/
   change, refuses a PR without code: never a follow-up PR); notes/NEXT.md only with `sh degoog/wip/lane.sh note "title"`
   (*.md only); a new task only with `sh degoog/wip/lane.sh add "<text>"`. A direct `gh api .../merge` or push to main is
   blocked.
3. Push back, don't just build ("if u think a change is shit, then dont implement it and just tell me why"): a requested
   change (⚑ report or task) that would make degoog worse or be a no-op is NOT built; add a NEXT.md "## Needs Alex" line:
   what was asked, why it's worse, the better option if any. Alex decides.
3b. Your OWN idea judged worse or a no-op is dropped with one Lane log line, never asked. Needs Alex is only for: what
   Alex asked for that you won't build, a taste call between good options, a compromise that costs Alex something, or
   an action only Alex can do.
3c. Never reject a good idea because it's hard, blocked or failed on the first route: try every serious route (other
   sources, designs, probes) first and say what was tried. A bad idea is still always rejected.
3d. Blocked-no-PC (cloud cannot reach the PC, search engines or the feed): never end it as a plain open task. Split it into a cloud probe
   + a task waiting on `probe.mN`, or mark it `sh degoog/wip/lane.sh needpc <signal>|run` (release.sh refuses the Lane log line without it).
4. Design in proportion (degoog/wip/DESIGN.md "How we design"): how it works, not just looks; heavy for big things,
   light for fixes; make the best choice yourself, no approval step.

Unread chats (Alex never opens a lane, scheduled-task or reports chat): no summaries, no questions; the final reply is
ONE word (`done`, `waiting` or `blocked`). Everything worth keeping goes to the repo in the PR: result/blocker -> Lane
log line, open work -> NEXT.md, decisions -> their spec file, facts/timings -> QUICKSTART.

Pertinent news (only: something only Alex can do, or degoog broken/degraded in a way Alex would notice and no lane can
fix now) must reach Alex unasked and never get lost: add a NEXT.md "## Needs Alex" line
(`- <UTC> <self-contained message, action last>`; only the control chat removes it, once done). Nothing else: no pushes
or toasts, nothing on degoog itself (the control chat restates these and PC notes, feed `needsPc`), no release
summaries or FYIs. The PC is only a server: anything may run there in the background, but nothing may need Alex at it
(no pop-ups, visible windows or sign-in prompts); a needed human step is a PC note worded so it can be done from
wherever Alex is. Alex gave preemptive permission for anything degoog needs: never ask for it.

Messages to Alex (control chat or one they opened): an action they must do is the LAST line, fully bold, starting with
the verb, no "You:" label (e.g. "**reply 'go' in the degoog control chat**"); no action = say nothing about it.

When the guard blocks something, do what its message says; never work around it (no other release route, no editing the
guard to pass). A rule that keeps failing gets fixed in the guard, at its source.
