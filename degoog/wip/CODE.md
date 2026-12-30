# degoog's code: what a task needs to know

Code: [MAP.md](MAP.md) lists every section, function and route with file:line (rebuilt by build.py): `grep -n <name> MAP.md`, then read only
those lines. Never read install.ps1, MAP.md, SPEC.md or NOTES.md whole: grep the heading or word, cap output (`| head -c 3000`).
How the work runs (tasks, releases, the PC): DG.md.

- A design or behaviour change: SPEC.md's principles first, then the section it touches (Alex's decisions, in his words: top box,
  meanings, folding, tabs...); a new decision of his goes there in the same change. How each feature works now: FEATURES.md. Cut features: CUTS.md (a cut adds its row in the same change).
- Fix the cause for every place it can happen (all tabs, titles, snippets, rows, cards, phone and PC), driven by a real signal, never a one-off
  pattern or word list. Every complaint leaves one permanent test.

## Build and test
- `cd degoog/wip && bun install && CT_VERSION=v999 python3 build.py && bun test --isolate` (tests load the BUILT files/ct-page.js and files/index.js:
  rebuild after any edit of files/page, files/server or core.js, or the test runs old code; happy-dom has no `:scope`, use `[...g.children].find`).
  46 tests skip: they need private recordings in rec/. Generated files are listed in gen.list; never edit those.
- The whole check GitHub runs: `sh check.sh` (build, tests, test/consistency_check.py, headless renders at 390 and 1280; about 4 min).
  Known leftovers: test/consistency_allow.txt (may only shrink).
- Headless check: `npm i playwright-core` in the scratchpad, then `CT_CHROME=/usr/bin/google-chrome CT_PW=<scratch>/node_modules/playwright-core node test/headless/run.cjs <outdir>` (screenshots at 390 and 1280, one per search, land in <outdir>: the render check for page/CSS changes; measured 4.6 min: 5 searches x 2 widths x 4 tabs; `CT_TABS="web"` to narrow while iterating). Tabs: Web, Forums, News, Science (they use degoog's result markup, so the stub is real for them; each runs its own passes, e.g. Forums folds per community); Images and Videos draw their own cards from templates the stub lacks, so they aren't checked here. Without the private rec/ it runs on a stub page (degoog's ids, header and tabs, 30 made-up results on 9 sites, 20 with the search and 10 as endless scroll's page 2; no degoog base CSS, so layout shift is indicative, pass ms are real). Columns: cls (0), slow (5 slowest passes, ms per search), lost (0: nothing above endless scroll's page 2 went away), ahead (px before the end where the next page starts loading), page2 (its slowest passes). Exit 1 if cls, lost or errors aren't 0.
- Replay a report's taps: save its flag JSON OUTSIDE the repo, then `CT_CHROME=.. CT_PW=.. node test/headless/replay.cjs <file>` (~10 s: each bug, its step, which of the report's bugs came back; `--demo /tmp/x.json` = self-test). Chrome, not Safari, and the stub has no degoog CSS (its overlap lines are noise). Fixed = 0 of the bug.
- A freeze or anything between degoog's own code and ours: run the REAL degoog (clone, `bun install && bun run build`,
  symlink it to /app, copy index.js + names.js to data/plugins/clean-titles, files/ct-page.js to /tmp/ct.js + psl.enc to
  /tmp, `node files/inline.js`, `node files/setcss.js`, fake engines in data/engines/<name>/index.js). Start it with
  HTTPS_PROXY pointed at a dead port: the plugin otherwise posts to the REAL status feed (2026-12-08). IndexedDB hangs
  headless there: stub idbGet/idbSet in the test copy's src/client/utils/storage/db.ts. Found v221's loop this way after
  the stub page showed nothing. Rule it taught: anything a DOM-change pass redraws writes only when it changed.
- degoog's own source: `GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/degoog-org/degoog` (client: src/client; tabs modules/tabs/tabs.ts; search utils/search/actions/search-actions-perform.tsx).
- Python/torch: `pip install --break-system-packages torch transformers` works from PyPI (download.pytorch.org and huggingface.co are blocked), so vision/app.py logic can be checked on a tiny random-config model.

## Ranking check (numbers and ablations: NOTES.md "Ranking check")
- Server order = Google's own + named-site lift + anti-SEO + relLead after the reranker; results Google didn't rank follow in degoog's merge order without stored site rules. Prefer/Lower are gone. The page never reorders (core planPage: hide/fold/cap only).
- Any new push must win on test/replay.js (one row per ranking complaint; run by bun test) AND not lower feed `rk` dgSp vs sp. Code: server/15-rk.js, page/08 `rkReport`.

## Speed and card fields
- Feed `spd` = device waits and server parts [p50, p90], real searches only (history: NOTES.md "Speed"). degoog caches `/public/*.js` top level only; our `/public/*` rule in inline.js covers folders.
- Skeleton vs engine wait (task 82, feed v368): request -> skeleton on screen p50 4 ms PC (p90 6), 15 ms phone (p90 22) vs engine wait `spd.srv` web e p50 502 ms (p90 1102): the predicted page is up ~0.5 s before any engine answers. Predicted top box (kind 0/1/2 + height) is measured only, not drawn: right 0.82 PC / 0.81 phone, height off 39 px PC (< the 0.9 rule).
- Top-box card fields per kind: files/answers/08-kp-glance.js `CARD_KINDS` (files/answers/NN-*.js build files/answers.js: edit the modules) (details: NOTES.md "Card fields").

## The PC and the installer
- PC watcher (v93; the user: no checking on a timer, no backups, one silent sleeping watcher for everything):
  ../autoupdate-job.ps1 `$watcher` (written to %LOCALAPPDATA%\clean-titles\watcher.ps1 by `Setup-Watcher`, started
  hidden at logon from the Startup folder, single instance by a mutex, below normal priority, restarts itself when a
  release changes it). It sleeps inside `docker exec ... bun /tmp/ct-wait.js` (files/ct-wait.js), which returns only
  on: a release or new tasks (branch main or wake moved: ct-wait.js asks GitHub once a minute, ~200 bytes, no tokens; the release
  workflow's ping on ntfy.sh topic degoog-ct-acqcath-9f4k2x7q only makes it faster: ntfy refuses messages over a daily limit
  per address, which left tasks standing on 2026-12-23), a ⚑ (pc.json `rev` from the server,
  pushed down /tmp/ct-pc.sock and seen by fs.watch), or the job's own retry time (next-run.txt: a failed install in
  1 h, "AI pending" 10 -> 20 -> ... 360 min). Tasks start at once. Installs and retries wait until 10 min after degoog was last used (a search or a page call; pc.json
  `last`), because each one makes search unavailable for a few seconds, and while Windows reports a full-screen app (SHQueryUserNotificationState 2/3/4; the user saw ~20 s lag
  spikes from installs mid-game). Each job run is its own process, stopped after 30 min. Reads of main (v230, NEXT task 45): commit by ls-remote, else GitHub API (never the last one seen); files by raw, else git (repo\ sparse clone), else the API; every early stop writes a job.lanes line once per reason (`runner:`/`install:`/`main:`; test/pcjob.test.js). Logs: watcher.txt (wakes), job.txt (what each wake did; last-run.txt is only the last install's output). Reports already waiting when the watcher starts are sent then (v97: they used to count as handled and never went).
  The job also installs Materialious' clean layer from main (Sync-Materialious; materialious/START.md). There is no scheduled task any more: the old every-minute task's last run empties its launcher (update.ps1) and starts
  the watcher; the watcher's first job run removes the task (if it was made from an admin terminal it can't: the user
  is notified once to rerun ../setup-autoupdate.ps1 as admin). The user wants only this sleeping
  watcher (2026-11-28) and allowed one check: the minute look at GitHub (2026-12-23). Never add another timer, poll or fallback.
  At sign-in the Run key's podman-start.ps1 (source: files/podman-start.ps1, patch_installer.py embeds it) starts the machine and
  the restart-policy containers; the watcher sleeps on `podman events` until a container starts, so a sign-in start that hangs
  stops everything (task 341: 2026-12-30 `podman machine start` hung after the VM booted, 12:25 -> 12:34): each try is stopped after 3 min. Started = `podman ps` answers, never the `{{.State}}` word (task 342: "running" but its ssh port refused every command): running but not answering = wsl --shutdown, machine stop, next try.
- Live check on the PC (read-only, results to the clipboard): `irm https://api.github.com/repos/acqcath/scripts/contents/degoog/live-test.ps1 -Headers @{Accept='application/vnd.github.raw'} | iex` (containers, ct-net, WARP, port, Tailscale, watcher asleep, status, odd searches, tabs, then ctcheck.js). PowerShell: never name a function R (alias of Invoke-History, aliases win).
- Engine: Docker or Podman (full notes: NOTES.md "Engine: Docker or Podman"). On Podman a shim function routes `docker` to podman.exe, so keep new docker calls shim-compatible (plain CLI, no Docker-Desktop-only paths); a program started directly (ProcessStartInfo, Start-Process) must use the engine name (`$ENG`); only named networks resolve container names (ct-net).
- Installer docker calls (v87): all embedded files go in with ONE `docker cp $t\. :/tmp/ct-inst`, then one root exec (plugin
  files, inline.js) and one default-user exec (setcss, aittl, safeoff); add new embedded files to those, not new calls.
- Health/status check, no clone, one command: `curl -s 'https://ntfy.sh/degoog-ct-status-8ad2948359f5/json?poll=1&since=12h' | tail -1` (always by `curl` or the runner, never WebFetch: that asks Alex; nothing back = say so). Fields: `ver`, `flags` (reports waiting), `issue`, `post` (why degoog's own feed post failed), `job` (`lanes` = the PC job's last 8 lines), `eng`, `needsPc` (the PC's notes; they reach Alex only through the dg chat, never degoog's pages, no toasts; `Notify` = a PC note, `Clear-Note` drops it). Keys named in `more` are on the `-stats` topic.

## The AI and its measurements
- AI answer (task 278): the 35B (Qwen4) in ONE Basalt process on Windows, 127.0.0.1:18095 (API) and :18096 (its chat page), key in basalt\key.txt (copied to the data folder as basalt.key). The degoog container reaches it at 192.168.127.254 (podman user-mode networking = Windows' loopback; CT_AI_URL overrides). server/08-vision visChatStream = OpenAI SSE, thinking off; priority is kept on our side (RUN: a box ask stops background asks and an older search's box ask: why "Preempted"); /health paused = "game" (g 1), unreachable = "down" (g 2: "The AI isn't available right now."); no fallback model. The watcher (autoupdate-job.ps1 class Ct.Basalt) starts it after ct-vision answers, restarts it on exit (3 ends in 10 min = left off; basalt.txt), pauses+unloads it for a game and wakes+loads it after (task 296: the newest wanted state is kept until /health shows it, WakeRule; a refused wake is asked again, still paused after 4 asks = Basalt stopped and started fresh; an adopted Basalt hears the state too; Basalt logs to serve.log by cmd `>>`, never a watcher pipe: a dead pipe made every wake drop the connection), sets up `tailscale serve` for both ports (tailnet only). Basalt unloads after 12 h idle (next ask reloads, ~16 s). ct-vision keeps only /rank and /embed. server/11-aiw.js = one job per search words started by the results hook, sentence check (aiwCheck: 2+ digit numbers and capitalized names must be in the results/search), /aiw long poll {t, d, x, s, g} (g 3, task 280: every sentence dropped = "The results don't back an answer.", no Load again); page/09 aiwOn = the box (sizes from core aiSize). Feed: spd.ai.aiw (first, done, wait, gen, tok1, wps) + spd.aiw (n, fail, kept, drop, words per size).
- Reranker cost: never call the whole causal LM (`rmodel(**x).logits`): that's a vocab-sized row per token (GBs per pass). Use `rmodel.model(...).last_hidden_state[:, -1]` + `lm_head` (v69). /rank returns `gpu` and `wait` ms; status/speed show their medians.
- Which meaning each real result of 12 multi-meaning names is about (task 158; cosines, what today's filter would drop): `cd degoog/wip && python3 samples.py --means [name]` once feed `probe.m158.st`=done. Code: server/21d-means.js. The pills' rule (task 158: closest meaning by vectors under MEAN_TASK, Other = a kind beats every meaning by MEAN_OTHER, Wikidata order + share as priors): server/08 meanPlace; the 376 hand-labelled results it was tuned (6 names) and checked (6 others) on: test/means-labels.json (test/means.test.js computes both error rates).
- Card exam (task 170): feed `probe.m165`: `off` = kinds with no card now (a wrong one was seen), `bad` = those searches, `low` = kinds whose card shows on under half of its 6 must-show searches, `ai` = right cards sent to the AI per kind with why, `none` = rows with no card at all per kind with the step that dropped it (task 176: "no data" no Wikidata/page card, "no kind" the item's type is no card kind, "results disagree", "meaning", "not named"; then "/no page data" etc. for the product/repo/JSON-LD card), `k` = one line per kind. 180 fixed public searches 90 s apart while degoog is idle; again after 7 days, after 20 h for a kind that is off. Code + list: server/21d-exam.js (change the list = raise CX_V).
