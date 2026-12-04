# acqcath/scripts

degoog (degoog/): start with degoog/wip/QUICKSTART.md, then MAP.md line ranges. Two rules are enforced by code
(degoog/wip/hooks/guard.py, wired in .claude/settings.json), not left to memory:
1. Big work gate: before building anything big, weigh every serious route, probe the riskiest assumption cheaply,
   set a kill signal; the release is blocked until that is written in degoog/wip/GATE.md (see its header).
2. One merged release per session, then hand off (QUICKSTART rule 000). A second release here is blocked.
When the guard blocks something, do what its message says; never work around it (no other release route, no
editing the guard to pass). A rule that keeps failing gets fixed in the guard, at its source.
