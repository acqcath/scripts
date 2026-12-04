# Big work gate: one line per degoog version, written BEFORE its release

Enforced by code: degoog/wip/hooks/guard.py (a PreToolUse hook in .claude/settings.json) blocks `release.sh vNNN`
until this file has a line starting `| vNNN |` with every column filled. Why (the user, 2026-12-04): big features
were built on assumptions nobody checked (an anti-SEO benchmark with 6 labeled results in 8,191), took hours, and
didn't work. Big = est. >~15 min, a new feature or system, more than one release, or anything resting on data, a
model or an outside source not yet seen working. For it: goal + the number that proves it worked; every serious
route incl. published ones, the best picked; the riskiest assumption probed cheaply (<=~5 min) BEFORE building,
with the probe's result; the kill signal that stops the build mid-way. Small fix: "small: <why>" in the routes
column, "none" where nothing applies. Same hook: one merged release per session (QUICKSTART rule 000: hand off).

| Version | Goal + success number | Routes weighed (pick + why) | Riskiest assumption: probe + result | Kill signal |
|---|---|---|---|---|
| v184 | report prompt >=40% shorter on a real-shaped report with every bug/error/shift/note/log kept (measured: 31,260 -> 18,581 chars, -41%; 3 reports 34,530 -> 21,315); snippets bold the search's words + the asked number/date/price (6 cases in test); guard actually enforced in claude.ai chats; usage limit = reports wait for the reset | prompt: drop repeats (open snapshot diff, titles already in page, URL junk, empty ctx) over a local-AI summary (lossy, slow) or a lower cap alone (loses data); snippet: Google-style bold of query terms (stems, existing SNIP_STOP) + answer span by question type, over a new layout; guard: run guard.py from release.sh (the only release route) over relying on hooks; limit: parse the CLI's reset time, NextRun, earliest wake wins | hooks run in claude.ai chats: probed with a guarded command, it ran unblocked (FAILED -> moved the check into release.sh, then guard blocked v184 without this line); transcript usage readable for a token-based handoff: no transcript in the sandbox (FAILED -> kept release-count rule) | prompt cut <25% on the probe, or any bug/note/log lost in the test; snippet bolding a word not from the search outside the answer span |
