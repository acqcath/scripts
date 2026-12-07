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
   the PC job itself on its release wake (v200, autoupdate-job.ps1 `Start-Lanes`; it toasts "reply 'go' in the degoog
   control chat" only if its start fails).
Unread chats (Alex, 2026-12-07: "im never gonna use these chats"): Alex never opens a lane, scheduled-task or reports
   chat, so nothing written there reaches him and no request made there will ever be answered or fulfilled. In those
   chats: no summaries, no questions, no push notifications (create_trigger for lanes sets push off); the final reply
   is ONE word (`done`, `waiting` or `blocked`), nothing else. Everything worth keeping goes to the repo in the PR:
   result/blocker -> the Lane log line, open work -> NEXT.md, decisions -> their spec file, facts/timings ->
   QUICKSTART. Something only Alex can do -> Lane log line `needs Alex: <action>`; the control chat relays it.
   (the user gave preemptive permission for anything degoog needs: never ask anything else). Skip the hand-off only if the user already handed off or said to wait.
Messages to the user (the control chat or a chat he opened): when they must do something, it is the LAST line, fully bold, starting
with the action verb, no "You:" label (the user, 2026-12-07), e.g. "**reply 'go' in the degoog control chat**".
When they don't, say nothing about it (no "You: nothing" line).
When the guard blocks something, do what its message says; never work around it (no other release route, no
editing the guard to pass). A rule that keeps failing gets fixed in the guard, at its source.
