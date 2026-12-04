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
