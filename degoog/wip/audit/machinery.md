# audit: machinery (build, release, lanes, guard, status, helpers)
Read so far: QUICKSTART.md, build.py, patch_installer.py, cssmin.py, enc.py, package.json, .gitignore, release.sh, hooks/guard.py,
lane.sh, status.py, lanecost.py, shot.sh, record-searches.ps1, record-tabs.ps1, .github/workflows/degoog-{ping,status}.yml, .claude/settings.json

## Bugs / risks
- M1 release.sh:35 GEN list lacks files/custom.min.css (generated since v332): two lanes touching custom.css -> rebase conflict in the
  min file -> "conflict in ... (not generated)" exit 4. lane.sh:42 GEN lacks ct-page.min.js and custom.min.css too (resume applies
  their diffs). Two hand-kept GEN lists that already drifted. Fix: one list (e.g. build.py prints it / a GENERATED file). S
- M2 release.sh never rebuilds or runs bun test on the normal path (only after a rebase, :44). A lane that edits a module after its
  last build ships stale files/index.js, ct-page.js and install.ps1 (the PC installs install.ps1, not the modules). Nothing checks
  the committed outputs equal a fresh build. Fix: release.sh always runs build.py + bun test + patch_installer and commits. S
- M3 degoog-ping.yml fires on ANY push under degoog/** : every claim PR, note PR, task add and every STATUS.md bot commit wakes the
  PC watcher (it then checks main by ls-remote/API). Only an installer change needs a wake. Fix: paths ["degoog/install.ps1",
  "degoog/autoupdate-job.ps1"] (whatever the PC actually consumes; verify in autoupdate-job). S
- M4 release.sh sameness check (:64) silently skips when playwright isn't installed, which is the normal lane case: the
  "same search draws the same page" release check likely never runs. Unproven how often (no log); make it install playwright-core
  or say so in the Lane log. S
## Remove
- M5 .github/workflows/degoog-status.yml + STATUS.md: a bot commit on main after every push (19 of the last 60 commits), each also
  pinging the PC (M3). Its stated second reason (lanes can't read ntfy) is gone: 2026-12-10 ntfy.sh was allowed for lanes. The
  control chat can run `python3 status.py --out /dev/stdout` on demand (task 97 ctl.sh is the natural home). M
- M6 committed caches: wip/__pycache__/*.pyc, files/vision/__pycache__/*.pyc (.gitignore lacks __pycache__). S
- M7 sweep.patch: does NOT apply to run.cjs any more (git apply --check fails at :304; run.cjs has no CT_SWEEP): dead. Drop it (or fold the sweep into run.cjs if the width sweep is still wanted). S
  ever has (gitignored, private), so the tests that need it always skip (QUICKSTART: 46). Merge into one, or drop with those tests. S
- M9 stale text: release.sh:8-9 and lane.sh:6-9 describe the GitHub-triggered routine (dropped 2026-12-09, QUICKSTART);
  QUICKSTART says install.ps1 is 540 KB (now 1.27 MB) and "[small] = Sonnet, else Opus" (memory: Sonnet is the default). S
## Unify
- M10 build.py copies 14 regex-cut excerpts of core.js/answers.js into the server (:37-92), each guarded by an assert that only
  checks the regex matched. Every shared rule = one more hand-written regex; a renamed helper breaks the build or, worse, a helper
  the excerpt calls but doesn't copy fails only at runtime. Better: build the server with `bun build` from an entry that imports
  core.js/answers.js (tree-shaken, all helpers included, no regexes), same as the page could. M
- M11 three PR-and-merge routines (release.sh merge, lane.sh merge_pr, lane.sh claim inline merge :192) with different retry/
  cleanup; claim does its own copy instead of merge_pr. One function. S
- M12 merge_pr and claim delete the head branch, but lane.sh:27 says deletes are refused from cloud chats; hundreds of leftover
  branches confirm deletes fail. GitHub "Automatically delete head branches" (one setting) ends it; then drop the delete calls and
  the lane.sh done 'released' marker dance. S
