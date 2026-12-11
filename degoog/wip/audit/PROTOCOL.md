# Full audit (Alex 2026-12-11: "every nook and cranny. every line of code... optimal, unity, perfection. deepest dive possible")
Read EVERY line of your slice (in chunks; no skimming, no grep-only judging). READ-ONLY: change no code, add no task, claim no lane.
For each finding: file:line, what's wrong, evidence (checked, not guessed; say if unproven), the better way, size (S/M/L).
Look for: bugs; dead or unreachable code; experiments whose question is closed; anything with no reason to exist (check the
reason in SNIPPETS.md / GATE.md before calling it junk); the same job done differently in two places (name every place);
slow paths; contradictions between code, comments and docs. Anything may be proposed for removal if evidence says so.
Save after every file or two to your own audit/<slice>.md with `sh degoog/wip/lane.sh note "audit <slice>: ..."`, noting the last
file+line read, so a cut-off loses nothing. End the file with the line `COMPLETE`. audit/ is public: never Alex's searches or private data.
Already found: degoog/wip/AUDIT.md (verify those too where they touch your slice).
Runs as lanes (one task per slice, started by the PC job, Opus). No release: ship findings with `sh lane.sh note`, and add the
Lane log line `- <UTC> task N: done audit-<slice> ; next: none` in the same note. The slice that finishes LAST (all slice files
end with COMPLETE and audit/PLAN.md doesn't exist yet) does the synthesis: think across all slice files + AUDIT.md (how the parts
work together, what exists twice, what has no purpose, what should be built one same way), check the important claims against
the code, write audit/PLAN.md (bugs, removals, unification, speed; each with evidence, risk, gain; weak findings dropped; list
anything nobody read or verified), and add one "## Answers for Alex" line in NEXT.md: audit done, counts by type, top 3 in plain words.
