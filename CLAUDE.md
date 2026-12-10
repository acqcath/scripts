# acqcath/scripts

degoog (degoog/): start with degoog/wip/QUICKSTART.md, then MAP.md line ranges. Two rules are enforced by code
(degoog/wip/hooks/guard.py, wired in .claude/settings.json), not left to memory:
1. Big work gate: before building anything big, weigh every serious route, probe the riskiest assumption cheaply,
   set a kill signal; the release is blocked until that is written in degoog/wip/GATE.md (see its header).
2. One merged release per session, then hand off (QUICKSTART rule 000). A second release here is blocked.
   Hand-off (the user, 2026-12-07: lanes don't schedule anything; ONE control chat does, degoog/wip/CONTROL.md):
   in the release PR, write the open work into degoog/wip/NEXT.md AND append the Lane log line
   (`- <UTC> task N: done vNNN ; next: <startable tasks or none>`; release.sh refuses a release without it). Never
   call create_trigger from a lane (scheduled runs can't, and the control chat owns all scheduled tasks); never a
   timer/polling scheduled task (the user, 2026-12-06: wastes tokens). Startable tasks named on that line are started by
   the PC job itself on its release wake (v200, autoupdate-job.ps1 `Start-Lanes`; v208: a lane claims with `sh degoog/wip/lane.sh claim N`, a lane that goes quiet
   30 min is restarted, usage limits are silent, only a start failing 6 h becomes a Needs Alex note).
2b. Merge routes (task 61, enforced by guard.py + release.sh): code ships only with `sh release.sh vNNN` (it commits
   every degoog/ change itself and refuses a PR without code: never a follow-up PR); notes/NEXT.md edits only with
   `sh degoog/wip/lane.sh note "title"` (*.md only); a new task only with `sh degoog/wip/lane.sh add "<text>"` (it takes
   the number). A direct `gh api .../merge` or push to main is blocked.
3. Push back, don't just build (Alex, 2026-12-10: "if u think a change is shit, then dont implement it and just tell me why"): a ⚑ report or task asking for a change that would make degoog worse (or a no-op) is NOT built; instead add a NEXT.md "## Needs Alex" line: what was asked, why it's worse, the better option if any. The control chat relays it; Alex decides.
3b. Reject your own bad ideas silently (Alex, 2026-12-10: "gotta learn when to reject your own designs without asking me"): a design or change YOU thought of and judged worse or a no-op is dropped with one line in the Lane log, never a Needs Alex question. Needs Alex is only for what Alex asked for that you won't build (rule 3), a taste call between good options, a compromise that costs him something, or an action only he can do.
3c. Never reject a good idea because you can't pull it off yet (Alex, 2026-12-10: "not reject any ideas becuase you're imncompetent. try your best to make the good ideas fucking work before u reject them. but always reject the shit ideas"): hard, blocked or failing on the first route is not a reason. Try every serious route (other sources, other designs, probe it) before a good idea is dropped or pushed back, and say what was tried. A bad idea is still always rejected (3, 3b).
4. Design in proportion (degoog/wip/DESIGN.md "How we design"): how a thing works, not just looks; heavy for big
   things, light for fixes; make the best choice yourself, no approval step.
Unread chats (Alex, 2026-12-07: "im never gonna use these chats"): Alex never opens a lane, scheduled-task or reports
   chat, so nothing written there reaches them and no request made there will ever be answered or fulfilled. In those
   chats: no summaries, no questions; the final reply is ONE word (`done`, `waiting` or `blocked`). Everything worth
   keeping goes to the repo in the PR: result/blocker -> the Lane log line, open work -> NEXT.md, decisions -> their
   spec file, facts/timings -> QUICKSTART.
Pertinent news must reach Alex unasked and never get lost (Alex, 2026-12-07). Pertinent = something only they can do,
   or degoog broken/degraded in a way they'd notice and no lane can fix now. For each: (1) add a line to NEXT.md
   "## Needs Alex" (`- <UTC> <self-contained message, action last>`; only the control chat removes it, once done);
   (2) nothing else: Alex wants NO notifications (2026-12-07: no pushes, no toasts) and NOTHING about these on degoog
   itself (task 31: "it should only show up in this degoog control chat never on my degoog"). The control chat is the
   only place they reach Alex: it restates every Needs Alex line and PC note (feed `needsPc`). The PC is only a server (Alex, 2026-12-07: "shit can still run on my pc since its hosting it. i
   just dont wanna have to interact with it ever outside of claude and degoog"): anything may run there in the
   background, but nothing may need Alex at the PC: no pop-ups, toasts, visible windows or sign-in prompts. If the
   PC needs a human, that becomes a PC note the control chat restates, worded so it can be
   done from where they are. Nothing
   else is pertinent: no release summaries, no FYI pushes.
   (the user gave preemptive permission for anything degoog needs: never ask anything else). Skip the hand-off only if the user already handed off or said to wait.
Messages to the user (the control chat or a chat they opened): when they must do something, it is the LAST line, fully bold, starting
with the action verb, no "You:" label (the user, 2026-12-07), e.g. "**reply 'go' in the degoog control chat**".
When they don't, say nothing about it (no "You: nothing" line).
When the guard blocks something, do what its message says; never work around it (no other release route, no
editing the guard to pass). A rule that keeps failing gets fixed in the guard, at its source.
