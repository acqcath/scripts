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

# PC side (task 106): autoupdate-job.ps1 (1055 lines, all read), the Docker->Podman move script (removed, task 186) (152), live-test.ps1 (114), setup-autoupdate.ps1 (24),
# install.ps1's own script lines (the ~115 lines outside the 15 embedded here-strings: 1-6, 8168-8171, 8214-8215, 8511-8512,
# 8695-8702, 9128-9205, 9223-9249, 9499-9505; the embedded bodies are other slices). Not run: nothing here executes in the cloud sandbox.
## Bugs / risks
- M13 autoupdate-job.ps1:258: `$retired += $id;  # capped at 50 ids (task 46) Lane-Log "reports session $id retired (...)": starting a new one`
  is ONE physical line, so the `#` comments out the Lane-Log call. The retire event (a chat rotated by sends/cost/repo request)
  is never written to job.txt or job.lanes; only the new-session line later shows it. Evidence: read the line; no other
  "retired" log call exists (grep). Fix: line break before Lane-Log (and Lane-Log writes the 8-line feed: use Log). S
- M14 Get-Cond (:446, used only when CT_MAIN is empty, :1018) caches install.ps1 as installer.ps1 + installer.ps1.etag, but the CT_MAIN
  path (:1020) overwrites installer.ps1 with another commit's text and never updates the .etag. After a watcher-less run, a 304
  hands back a body from a different commit than the etag names (e.g. main reverted to the etag's version: the old text is returned
  from the newer cache). Narrow (needs main's commit unreadable) but silent. Fix: drop Get-Cond; Read-Main already has 3 routes. S
- M15 job:1012 `$tPend ... -notmatch ' ok '`: tried.txt only ever gets 'fail' / 'pending' lines (Judge :997-1004) and is deleted on
  success, so ' ok ' never occurs: $tPend is just Test-Path $tried. Misleading, not wrong. job:1005 Remove-Item of
  watch-until.txt: nothing in the repo writes that file (grep) = dead. job:1005 `if (-not $aiPending)` is inside the branch where
  $aiPending is already false = always true. S
- M16 reports-sent.txt (:210, written each send) and new-session-attempt.txt (:142, written each attempt) are never read by any script
  or doc (grep whole repo): write-only files. job.txt already has the same lines. Drop both. S
- M17 Lane-BeatMin (:851-853) and Lane's "running" test call GitHub's unauthenticated API (60/h per shared campus address, the very
  limit the file's own header (:438) says it avoids for file fetches). A failure returns $null = "not live" => a live lane may be
  started a second time (lane.sh claim refuses a live one, so harmless but a wasted chat). Evidence: :903 treats null as not live.
  Better: lane.sh already pushes lane-tN; read it with the git route the job has (`ls-remote refs/heads/lane-tN` gives the sha;
  commit time needs fetch) or have lane.sh beat write the time into NEXT.md's claim stamp. M
## Duplicates (same job done more than once)
- M18 container lookup `docker ps -q | where inspect Mounts -match /app/data | first`: Issue (:37), SendReportsCore (:~206), Push-Needs (:773),
  PostStatus (:793), Met-Waits (:858), job's self-check branch (:1033), watcher Container (:576): 7 copies, each N+1 docker calls
  (one `inspect` per container). install.ps1:8171 already has the one-call form `docker ps -q --filter volume=/app/data` (live-test.ps1:16
  and the move script:140 too). One function `Get-Degoog` (fast filter, slow fallback) in the job; the watcher is a string, so it keeps one copy. S
- M19 three-route file read (raw -> git sparse clone -> GitHub API) exists twice: watcher Fetch/Main-Sha/Git-Exe (:492-552) and
  job Read-Main/Http-Text/Job-Git/Git-Out/Repo-Dir (:702-748); a third sparse-clone creation is inline in SendReportsCore (:~234) and a
  fourth HttpWebRequest reader in Get-Cond (:446) and Main-Sha. Different User-Agents, different timeouts, git called with a PowerShell pipe in
  one (code-page risk the other avoids with UTF-8 bytes, :716). Because the job is fetched by the watcher at a commit, the watcher
  could download ONE common file (say pc-lib.ps1) with the same Fetch and the job dot-source it. M
- M20 usage-limit time parsing: Limit-Until (:127) is copied inline in SendReportsCore (:285-293), and Start-Lanes' usage branch repeats
  Wake-At's body (:960-962) instead of calling it. The inline copy also uses a shorter regex than $usageRe (:103: no rate-limit, 429,
  overloaded, quota), so a rate-limit failure of a report send counts as a failure and, after 6 h, becomes a Needs Alex note, while the
  same text on a lane start is silently held. Make both call Start-Why/Limit-Until with $usageRe. S
- M21 screen-buffer-to-text in $newSessPs twice (:~85 id loop, :~96 hold) with different row-joining (the first joins wrapped rows, the
  second appends a space per row): the .screen text differs by path. One helper inside the here-string. S
- M22 the "write a bun script, docker cp, exec, rm" pattern with the same HTML-entity decode chain is in ct-flags.js (:~188), ct-status.js
  (:794), live-test's ct-live.js (:59) and ct-check; the decode chain is also in the server. One tiny `bridge.js <route> <qs>`
  copied once into the container (or served by the plugin) replaces both job scripts. S
- M23 `$env:Path = ...` re-set in SendReportsCore (:~217) repeats :9 (dead). S
- M24 engine detection (engine-podman.txt marker + podman.exe present) is written 4 times: job:12, watcher:478, install.ps1:3, live-test:12. install.ps1 and the
  watcher must stay separate (string / downloaded), the job and live-test could share. S
## Dead / closed experiments
- M25 the Docker->Podman move script (removed, task 186): a one-time Docker->Podman move (admin, clipboard result "paste it to Claude"). No doc or script runs it; its only
  trace is the engine-podman.txt marker. If the PC is already on Podman (marker exists; ask the status feed) the file is a
  closed experiment: delete it and the comments naming it (install.ps1:2, job:11,475,667). The Docker branches that remain
  (install.ps1:9177-9198, 9225-9229 docker-cli setup container, Judge/Issue docker path) only serve a PC that never moved:
  if the move is final, those are dead too. Needs the "is the PC on Podman" fact from Alex's feed before removal. M
- M26 install.ps1:9129-9198 keep a Docker Desktop autostart path and a Podman autostart path; the Podman path rewrites
  podman-start.ps1 and the Run key every install, copies ct-vision-src and runs `podman machine ssh` even when the image tag
  (f772a9dcc58a) is unchanged (setup.sh short-circuits at :9114 only after the ssh round trip). Skip run.sh when a marker file
  has the tag already; saves a WSL call per install. S
## Contradictions / human steps
- M27 "nothing may need Alex at the PC" (CLAUDE.md) vs install.ps1:9504 (`Set-Clipboard` of the whole table), live-test.ps1 and
  the Docker->Podman move script (removed, task 186) (clipboard, "paste it to Claude"). The job saves/restores the clipboard around the install (:1050-1052), which fails
  when a person copies during the install (race) and does nothing in a session with no clipboard. The feed (job.txt, last-run.txt)
  already holds the output: drop Set-Clipboard from install.ps1's tail, keep it only when run by hand (`$env:CT_WATCHER` unset). S
- M28 live-test.ps1:36 hardcodes the tailnet host `libre.tigon-cat.ts.net` in a public repo (audit/ and the repo are public): a private
  name. Read it from `tailscale status --json` (Self.DNSName). S
- M29 comments describe old behavior: job:4-6 "Fetched at main's exact commit each time" ok, but job:11 says the move script "moved this PC" as current;
  job:442 comment "Files come from raw.githubusercontent.com, not GitHub's API" yet Lane-BeatMin and live-test use the API; NEXT-task numbers in comments (45, 22, 10, 25...) are the only
  pointer to the reason and NEXT.md deletes those tasks: use the SNIPPETS.md section name instead. S
## Speed
- M30 every wake (a ⚑, a release) runs Check-Signin (`claude auth status`), SendReportsCore, Start-Lanes (+ N GitHub calls, M17), Setup-Watcher
  (COM shortcut check), Push-Needs and PostStatus, each with its own docker ps+inspect scan (M18) and `docker cp`/`exec`: roughly 10-14
  docker round trips of 0.3-1 s each (podman machine on WSL: slower) before anything useful. Folding M18/M22 halves them. S
## Checked, fine
- Notify/Clear-Note, Tail, CostRetire, Judge's backoff arithmetic (10*2^(n-1) capped 360), the sign-in helper (mutex, 24 h cap, account
  guard), the watcher loop (handled/$pre logic, self-hash restart, 30 min job kill), Setup-Watcher, setup-autoupdate.ps1 (24 lines, ok:
  copies the job once via raw, then the job does the rest; its headless probe duplicates nothing), the installer tail and timing line.
COMPLETE
