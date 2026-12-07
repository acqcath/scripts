# acqcath/scripts

degoog (degoog/): start with degoog/wip/QUICKSTART.md, then MAP.md line ranges. Two rules are enforced by code
(degoog/wip/hooks/guard.py, wired in .claude/settings.json), not left to memory:
1. Big work gate: before building anything big, weigh every serious route, probe the riskiest assumption cheaply,
   set a kill signal; the release is blocked until that is written in degoog/wip/GATE.md (see its header).
2. One merged release per session, then hand off (QUICKSTART rule 000). A second release here is blocked.
   Hand-off = write the open work into degoog/wip/NEXT.md (in the release PR), then try scheduled chats (one per
   independent task, max 2: NEXT.md "Parallel lanes"; each claims its task first)
   (create_trigger one-shot, run_once_at now + 1 min, prompt = the one line NEXT.md gives, initiation
   human_request, push on). If that call is refused or needs approval (scheduled runs can't create scheduled tasks),
   NEXT.md still holds the work. Never a timer/polling scheduled task as a fallback (the user, 2026-12-06: wastes
   tokens; same reason the PC has one sleeping watcher and no timers). Instead:
   append your Lane log line to NEXT.md (degoog/wip/CONTROL.md), and end with ONE notification whose last line is
   "**You:** reply 'go' in the degoog control chat" (the user, 2026-12-07: ONE control chat runs all lanes; never
   "reply in this chat").
   (the user gave preemptive permission for anything degoog needs: never ask anything else). Skip the hand-off only if the user already handed off or said to wait.
Messages and notifications to the user: when they must do something, it is the LAST line, starting "**You:**".
When they don't, say nothing about it (no "You: nothing" line).
When the guard blocks something, do what its message says; never work around it (no other release route, no
editing the guard to pass). A rule that keeps failing gets fixed in the guard, at its source.
