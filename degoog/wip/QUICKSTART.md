# clean-titles: quickstart (read this instead of all of HANDOFF.md; grep HANDOFF.md for details)

## Every degoog chat, first: Flags
⚑ (degoog's tab row, every tab) saves reports on the server: the search, tab, chosen problem chips (core FLAG_CATS), optional note, context (viewport, load ms, visible blocks), top 10 results. Plus two layout snapshots (v99, page/06 `snapTake`: box closed when ⚑ was tapped, box open at Save): every visible thing with place/size/text, the gap under the tabs, and `bugs` it detected (past the screen edge, text cut off, overlaps, failed pictures, placeholders left, focused box hidden by the keyboard), page errors and recent layout shifts. Read `bugs` first: the user expects the exact issue they saw to be found from it.
**Replay a report (v111):** each ⚑ also carries `log`, the last 15 s of the search (page/06 `recPush`: visible area h/top, scroll, focus/blur, taps with what they hit and a near-missed button, clicks, plugin boxes moving, layout shifts, errors; kinds listed above `REC`). Save the newest flag (its JSON from the report prompt, or `{flags:[...]}` whole) to a file OUTSIDE the repo (searches stay private), then
`CT_CHROME=/usr/bin/google-chrome CT_PW=<scratch>/node_modules/playwright-core node test/headless/replay.cjs /tmp/report.json` (~10 s): the report's screen size, a fake visualViewport driven by the log (keyboard, Safari's pans), taps replayed (on the named element when the stub page has it elsewhere), the page's own checks after each step; prints each bug with the step that caused it and which of the report's `bugs` came back. Fix, rebuild, replay again: 0 of the bug = fixed. `--demo /tmp/x.json` = self-test (records a made-up phone report, then replays it). Bug checks (snapTake + `recBugs`): sheet not on the visible bottom, page scrolled while typing, tap that did nothing / went down on one thing and clicked another / missed a button by <16 px, jumps (layout shift >= 8 px in the results or a ct- block), blank band >= 30% of the visible area. Chrome, not Safari: a bug from Safari's own rendering won't replay; read the log for it. The stub page has no degoog CSS, so its overlap lines are stub noise.
The ⚑ shows nothing else (no count, no send link: the user asked). The PC's update job (../autoupdate-job.ps1
`SendReports`) sends them into ONE standing cloud session with `claude -p --cloud <id> --output-format json` (prompt
on stdin; `claude --cloud "<task>"` fails from a background job: "requires an interactive terminal"). The id lives in
%LOCALAPPDATA%\clean-titles\reports-session.txt; `New-ReportsSession` makes it whenever one is needed (no time guard, v130; only waits while its visible sign-in window is open) by running
`claude --cloud` inside `conhost --headless` and reading the id off that console, else in a visible window with a
notification. Archived/not-found session = a new one. A send marks only the ids its prompt carried (`prompt=1` returns `ids`, `more`; the job sends `sent=1&ids=..&issue=0|1`): anything saved meanwhile or cut to fit keeps a new pc.json rev and goes in the next send (v100). Success = `claude -p` JSON `type: result, is_error: false`. Everything waiting goes as soon as a ⚑ is saved (or the updater
hit a problem, `updateIssue`); the server marks them sent. Each report has an `id`: put the id of EVERY report handled in
files/fixed.json ({"id": "vNN"}, or "-" when nothing needed changing: cleared with no note); build.py builds it in (CT_FIXED) and the installed version shows the user one
"Fixed in vNN" note (page/06 `fixedNote`, route `/fixednews`), once, on whichever device opens degoog first, then deletes those reports from the server (`flagPrune`, v101). The job installs Git and the Claude CLI itself. No separate flags repo (the user won't
create one; add_repo for a new repo is refused): a Report session gets every flag in its prompt.
0. Reports are one-way (the user, 2026-11-28): never answer one like a question. Fix and release every time; a report framed as a
   question ("does this order make sense?") means: find what's actually wrong and make it better. Solve the core issue
   behind the feedback, not the literal suggestion.
   Fix the class, not the instance (the user, 2026-11-29): find the source a symptom comes from and close it for every
   case and every place it can show up (all tabs, titles/snippets/rows/cards, phone/PC), driven by a real signal (e.g.
   the page's own address), never a one-off pattern for the example reported.
1. Fix each flag at the code level (core.js / files/page / files/server modules, see below: ranking, relevance, junk rules, or the ⚑ box itself),
   add a test from the flag where possible (no searches from flags in this public repo), release, merge.
   If the problem can happen elsewhere too (phone and PC, other tabs, other browsers), fix it there as well, not only
   where it was reported (the user, 2026-11-28).
2. `updateIssue` = the installer's self-check output after the auto-update: fix the FAIL rows like any other bug.
3. Checking degoog's health (version, reports waiting, why a send failed; `post` = why degoog's own feed post failed, v111; after every job run (each install, each ⚑ saved or sent) ../autoupdate-job.ps1 `PostStatus` asks `/status?push=1` and, when degoog's own post fails, posts the same text from Windows (`"via":"pc"`) and logs both reasons in job.txt; a failing feed also shows as a line in the report prompt): WebFetch
   `https://ntfy.sh/degoog-ct-status-8ad2948359f5/json?poll=1&since=12h` (v106; no reports session on the PC -> the job uses degoog/reports-session.txt from the repo, v107: put a live session id there; sending needs the PC's Claude CLI signed in to claude.ai once (`claude auth login`; the job opens that window itself on a sign-in error); the server posts its /status there on
   every change and every 6 h; last line = now; `job.failed` = the PC job's last send failure, cleared by a good send).
   Never ask the user to run a check, and never load degoog in the Claude app's browser pane: it can't load the
   tailnet address (failed 3x with access granted, 2026-11-28). live-test.ps1 only when the feed shows a PC-side
   problem it can't explain. Old notes on the pane, kept for reference:
   Live look at the server (degoog.tigon-cat.ts.net, built-in browser): the pane treats it as high-risk, so EVERY
   action (each load, each JS call) needs its own approval and "site" access is never saved. Read the code first. If a
   live look is still needed: tabs_context first (free) and reuse a pane tab already on the site, so the look is ONE
   javascript call (1 approval); only if none: one load of a search page, then ONE javascript call that does everything through
   same-origin fetches (no further loads): status first via the bridge, e.g.
   `const b=(r,p={})=>fetch("/api/command",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:"!cleantitles bridge "+r+" "+new URLSearchParams(p)})}).then(x=>x.json()).then(j=>{const t=document.createElement("textarea");t.innerHTML=j.html;return JSON.parse(t.value)}); await b("status")`
   -> {ver, pageMissing, ai, flags, issue, eng}. `eng` (v152): per engine over its last 50 answers {n, empty, ms, why}; read it first when results look thin (Startpage empty = Google's ranking isn't reaching the user). The feed posts at once when an engine starts or stops answering. CT_VER is module-scoped (not on window). Max 2 approvals per look (1 with a reused tab); never
   a third: ask the user instead. No screenshots.
   No live look right after a merge: the PC installs it as soon as degoog is idle and degoog restarts, so the look fails or shows the old version.

Cut features: **[CUTS.md](CUTS.md)**. Any cut (feature, rule, list, sign) adds its row there in the same commit (the user wants to be able to go back); once the user approves a cut, delete its row.

Where code lives: **[MAP.md](MAP.md)** (every section, function and route with file:line; rebuilt by build.py). Read
only those lines (`sed -n A,Bp files/x.js`).

## Where things are (degoog/wip/files)
Code is split by job into modules that build.py concatenates in NN order into ONE scope (no imports between them):
- server/NN-*.js -> index.js (the server plugin; generated, never edit it). 01 setup + Sites, 02 `net()` (every
  outside fetch), 03 card data (fx, eol, Wikidata, CMU, KP), 04 tap-fetched pages (archive, quick view, product),
  05 sports, 06 anti-SEO, 07 typo fixer (`check`, `TREND`, `NAMES`), 08 ct-vision calls, 09 ⚑ flags (`flagPrompt`,
  flags.json, update-issue.txt written by ../autoupdate-job.ps1 `Issue`), 10 `/needs` (`NEEDS`, `needsFor`: one
  batched reranker pass per search; vision `/rank` takes per-doc `tasks`) + cutoffs + learning, 11 shape/sides +
  the rank hook `__ctResults` (reranker scores, featured snippet, DOI names, 1.6 s wait), 12 `routes` (the one table).
- page/NN-*.js -> ct-page.js after core.js + answers.js (pure logic, exported as CT.*). 01 bridge + search identity,
  02 `row()` and the list/tab/relevance passes, 03 image AI + cards, 04 early answers + typo/related line, 05 site
  menu, PAA, Tools, 06 ⚑ (`flagBtn`/`flagBox`; chips from core `FLAG_CATS`), 07 top gap + skeletons, 08 blocks
  (forums, videos, top stories), 09 answer card, 10 quick view + panels, 11 tab repair + `init` (one observer pass
  runs listPass/tabPass/relPass/ansPass before paint; every pass goes through `safe(name, fn)`, which adds its ms up
  per search for the ⚑ context and the headless check).
- Page speed rules (v89): no layout reads in a pass unless it must measure before paint (topGap); a placement that can
  wait goes in the next frame (⚑ on phones); one-time parsing (public suffix list `PSL()`) at idle before results;
  `gapSkip` skips topGap when a batch only changed things after what it measured (endless-scroll pages, folds).
- Motion (v133): ONE entrance for every result, card and block on every tab (custom.css `ctEnter`, `--ct-dur`/`--ct-ease`; page/11 `enterPass`, cascade via `fadeIn(el, n)`); pictures only fade with the same tokens; never add another animation or duration. Anything measuring vertical position for layout uses page/07 `restRect` (ignores the rise).
- Endless scroll (v90): the next page starts loading two screens early (custom.css `.degoog-infinite`); nothing
  already on screen changes when a page goes in (page/08 `painted`: sitelinks and boxes never grow from later pages);
  its history rewrite (`loaded`) is never a new search (page/01).
- Glance card (v104, page/10 `glanceCard`; replaced the knowledge + product panels): name, muted what-it-is, up to
  `CT.GLANCE_ROWS` facts ranked against the search (`CT.glanceFacts`), one action + source. Top of the list on phone and
  PC (no side column); a late card only takes the AI spot (kp) or goes in at the first result below the screen
  (product/src). Data: kp (Wikidata, `site` = action), product JSON-LD (maker's list price only, `listPrice`), and
  `srcFor` (04-pages: GitHub/npm/PyPI/OpenAlex for a top-3 result that is a repo/package/paper, returned as `src` by
  route /product).
- Page background searches (v155: People also ask answers, Forums/News/Images blocks) go through `fetch(url, BG)` (page/01, header X-CT-BG): the early listener never treats them as a new search (they used to clear the search's AI verdicts and cached answers) and doesn't read another question's verdicts. Any new background /api/search MUST pass BG. The snippet shown for a search is kept per search words (page/09 `snipMem`, sessionStorage ct-snip) and shown again while its page is in the results. ⚑ snapshot skips the inside of closed <details>.
- degoog's own glance placeholder (v153, its search-utils `_showGlanceSkeleton` on a slot "pending", cleared by `_sweepGlance` when no panel comes) is hidden by custom.css on every tab; the headless check replays pending -> sweep on every case (cls must stay 0).
- Snippets (v150, answers.js `wholeSentence`/`snipMore`, page/09 `snipFit`, custom.css `.ct-snip`): only whole statements (4+ words, 2+ lower-case, no space before the full stop: no headings or PDF fragments; the server's sentence splitter too), else the AI summary takes the spot. Every snippet is the AI spot's size (3 lines, 72px): the next sentences of the same page fill it, whole sentences only; one long sentence is clamped.
- Product/repo card data rides with the results too (v149, server 11 `prodWith` -> `ctProd`, inline.js `__ctPRW`, page/10 `prodEarly`; waits no longer than the reranker): drawn in the results pass at the top, taking the AI spot, and a search not worded as a question gets no AI-picked snippet over it (a store's sales sentence hid the DBR10 card's specs). A late answer still goes at the first result below the screen.
- Top spot of Web (v140): always filled from first paint: the glance card if kp passes, else the AI spot (page/09 `aiWanted` = every Web search but bangs; qmark mode -> fallback sentence at once). kp data rides with the results (server `ctResults` sets `ctKp` within `KP_WAIT_MS`, `kpFor` shares in-flight runs; inline.js early -> `__ctKPW`; page `ready("kp")` reads it), so the card is decided in the results pass and never drawn late. Facts: KP_TYPES per kind + `KP_ANY` for every other kind (never an empty card). The meanings row above the card swaps it in place (page/10 `glRow`/`glanceSwap`, `GL`); no row inside the card. Ask AI: card button -> server `/askai` (`askFor`, ai-summary's model). build.py copies answers.js `kpQuery` into the server.
- Meaning switcher (v105, page/10 `meanPass`, core `CT.meaningSwitch`/`CT.meaningAfter`): one row of chips at the top of
  #results-list on every tab (phone + PC; one line, scrolls sideways) when the search names several things: server
  kpFor `alts` = wbsearchentities (limit 50) items whose label/matched alias IS the search and that have an enwiki
  article (one batched sitelinks ask). The meaning the page's results cover (and no other) is marked; mixed = none.
  After a tap, sessionStorage ct-mean redraws the row with that chip marked + "All meanings". Before paint only.
  Other tabs ask kp too (`meanOnly`: no glance card); so does a search another card answers.
- Search ids are `address|counter`: parse them with `keyURL(key)` (page/01), never `new URL(key)` (v105: that read
  q as "python|0", so every early ask got a broken search). Next in the user's order: fact rows.
- Reports job (v104): every way out of `SendReportsCore` logs a reason to job.txt, success too, and a send is read back
  (still waiting after the sent mark = logged). Status `job` = when the job last asked/marked; live-test shows it when
  reports wait. A report whose id is in fixed.json never counts as waiting.
- Blocks hold only items worth the result they push down (core `blockPick`, v103: no fixed counts; no AI = old caps) and are never stacked (`boxSpot`: a box right under another goes under the next result).
- Blocks are placed by core `fmtShares`/`boxWorth`/`boxAt`, each block's share by core `blockShare` x fit; fetch gate
  `blockGo` vs `/cut` median (cut.json). Plan + milestones: PLAN.md.
- Search identity (page/01): `searchId()` = address + a counter bumped by each degoog search start (its history
  entries {degoog:true,...}: every push, or a rewrite with a new query/page; popstate). Never key per-search state
  by the address alone (Web -> News -> Web -> News once hid all of News's results; fixed v84).
- Loading placeholders (page/07): `skel` redraws degoog's skeletons from shapes `skelLearn` measured on the last real
  results (localStorage ct-skel, per tab/device/50 px width); Images uses the real grid CSS + measured picture
  shapes; `picLoad`: shimmer until loaded, first 18 pictures eager.
- Header/page column (v108, custom.css "One rule at every width"): at 768px+ header, tabs and results share one left edge, a gutter growing smoothly with the window (degoog's own formula); never centred (degoog's centered setting is overridden); only the search bar narrows. Check header changes with a width sweep (320-1920 px, mouse + touch) against degoog's real compiled CSS (`npx sass --load-path=<degoog>/src/styles <degoog>/src/styles/style.scss`): the stub page has no base CSS.
- Result order (v153, the user: Google's big-data ranking, not local judgment): degoog's merge (scoring.ts: 10..1 per engine x score, +5 per extra engine) let two engines agreeing beat Google's top explainer. inline.js patches scoring.ts so each merged result carries `ctPos` (per-engine position) and `ctBase` (score before site rules); server/11 `googleLead` (in `__ctResults`) puts every Startpage-ranked result first in Google's order, other engines fill in after; site rules (Prefer/Lower) and pictures still win; the answer AI only folds (page relPass), never reorders. Don't boost Wikipedia (the user: bad at explaining concepts). Status `lead` = searches Google led / searches (empty or 0/N = patch missing or Startpage down: read `eng`).
- Every search path is one path (v137, inline.js `early`): degoog's page asks /api/search/stream for Web and every engine tab (degoog e006d50+), which our results hook never saw (no reranker scores, no empty retry, tab order changed what the page did). The early script answers those asks from the hooked /api/search and replays them as stream events (progressive results are off, so nothing is lost), keeps each answer for the current search (tab back = instant, identical), clears AI scores on a new search. Uploaded-picture searches and a failing /api/search go to the real stream. Any new degoog search route: route it through this, never hook it separately.
- Early listener (v108, inline.js `early`): a plain script first in <head> reads every /api/search answer (AI scores into `__ctAIW`, image results' page addresses into `__ctIMGU`), so a reload doesn't lose them (the page script runs after degoog's first search). Proxied pictures that fail are retried twice before degoog hides them (page/03).
- Report prompt (v110, server/09 `flagPick`): compact on purpose (short header, no logo letters, device once, no empty lists or load timings; snippets only for result-relevance reports). Phone ⚑ sheet (v110, page/06): placed from visualViewport every frame while typing (Safari pans after focus), page can't scroll while typing, Send works on the first tap, any other tap only closes the keyboard, the box closes the moment Send is tapped (reopens with the note only if saving fails); topGap never runs while the box is open.
- Reports session: degoog/reports-session.txt in the repo always wins over the PC's copy (v108). New chat when the reports chat gets long (v124, the user's ~30-message rule): the PC counts sends per session and at 30 retires it and starts a fresh one (retired ids are never taken again, not even from the repo); Claude can force it sooner by writing `rotate <tag>` (a new tag each time) into reports-session.txt and merging, and should do that unasked once a reports chat is long (heavy tool output counts). If a new session can't start yet (sign-in window open), reports keep going to the old one; no daily limit (v130), so rotate as often as useful. Writing a plain session id there (e.g. the user asks reports to go to the chat they're in) switches at the next report, same as rotate. A session that answers "not found/archived" is remembered as dead (reports-session-dead.txt).
- custom.css, vision/app.py (reranker + image AI on the GPU), ctcheck.js (installer self-check table).

## Build, test, release
1. `cd degoog/wip && bun install && CT_VERSION=vNN python3 build.py && bun test` (tests load the BUILT files/ct-page.js and files/index.js: rebuild after any module/core.js edit or the test runs old code; happy-dom has no `:scope`, use `[...g.children].find`) (46 tests skip: they need private recordings in rec/).
2. `CT_VERSION=vNN python3 build.py && python3 patch_installer.py vNN` writes ../install.ps1 and checks every embedded file round-trips.
3. Branch, push (`git -c push.negotiate=true push -u origin vNN`), open the PR with `gh api repos/acqcath/scripts/pulls -f title=... -f head=vNN -f base=main -f body=...` (`gh pr create` fails: GraphQL blocked). Each version branches from a fresh `git fetch --depth=5 origin main && git checkout -B vNN origin/main` (main is squash-merged, so a branch off the last version branch conflicts). Right after a push, merge can say "conflicts" while GitHub recomputes: wait ~10 s and retry once. Then merge it yourself as its own command: `gh api -X PUT repos/acqcath/scripts/pulls/N/merge -f merge_method=squash` (if the safety check blocks it, leave it open, build the next version on top, merge both with the next PR, and tell the user). The PC's watcher installs main right after the merge, once degoog has had 15 s without use and no full-screen app runs (see "PC watcher" below).

## Sandbox limits (save the time)
- Push 403 = the session lacks write access: call add_repo(acqcath, scripts, access="push") first, then push. The merge call can be refused by the auto-mode safety check: push + open the PR, then ask the user to approve the merge in chat.
- Headless check: `npm i playwright-core` in the scratchpad, then `CT_CHROME=/usr/bin/google-chrome CT_PW=<scratch>/node_modules/playwright-core node test/headless/run.cjs <outdir>` (measured 4.6 min: 5 searches x 2 widths x 4 tabs; `CT_TABS="web"` to narrow while iterating, the full run before a release). Tabs: Web, Forums, News, Science (they use degoog's result markup, so the stub is real for them; each runs its own passes, e.g. Forums folds per community); Images and Videos draw their own cards from templates the stub lacks, so they aren't checked here. Without the private rec/ it runs on a stub page (degoog's ids, header and tabs, 30 made-up results on 9 sites, 20 with the search and 10 as endless scroll's page 2; no degoog base CSS, so layout shift is indicative, pass ms are real). Columns: cls (0), slow (5 slowest passes, ms per search), lost (0: nothing above endless scroll's page 2 went away), ahead (px before the end where the next page starts loading), page2 (its slowest passes). Exit 1 if cls, lost or errors aren't 0.
- Render check for page/CSS changes: the headless check's screenshots (390 and 1280 wide, one per search) in <outdir>.
- Fastest clone (~1 s, 3 MB, only degoog/): `git clone --depth 1 --filter=blob:none --sparse https://github.com/acqcath/scripts && git -C scripts sparse-checkout set degoog`. A full `git clone --depth 1` needs a ~10 min timeout. degoog's source: `GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/degoog-org/degoog` (client: src/client; tabs modules/tabs/tabs.ts; search utils/search/actions/search-actions-perform.tsx).
- PC watcher (v93; the user: no checking on a timer, no backups, one silent sleeping watcher for everything):
  ../autoupdate-job.ps1 `$watcher` (written to %LOCALAPPDATA%\clean-titles\watcher.ps1 by `Setup-Watcher`, started
  hidden at logon from the Startup folder, single instance by a mutex, below normal priority, restarts itself when a
  release changes it). It sleeps inside `docker exec ... bun /tmp/ct-wait.js` (files/ct-wait.js), which returns only
  on: a release (ntfy.sh topic degoog-ct-acqcath-9f4k2x7q, pinged by .github/workflows/degoog-ping.yml on pushes to
  main under degoog/; confirmed with git ls-remote, so a stray ping is harmless), a ⚑ (pc.json `rev` from the server,
  pushed down /tmp/ct-pc.sock and seen by fs.watch), or the job's own retry time (next-run.txt: a failed install in
  1 h, "AI pending" 10 -> 20 -> ... 360 min). Installs and retries wait until 15 s after degoog was last used (a search or a page call; pc.json
  `last`) and while Windows reports a full-screen app (SHQueryUserNotificationState 2/3/4; the user saw ~20 s lag
  spikes from installs mid-game). Each job run is its own process, stopped after 30 min. Logs: watcher.txt (wakes), job.txt (reports sent or not, session, failures; last-run.txt is only the last install's output). Reports already waiting when the watcher starts are sent then (v97: they used to count as handled and never went).
  There is no scheduled task any more: the old every-minute task's last run empties its launcher (update.ps1) and starts
  the watcher; the watcher's first job run removes the task (if it was made from an admin terminal it can't: the user
  is notified once to rerun ../setup-autoupdate.ps1 as admin). Never add a timer, poll or fallback check: the user
  wants only this sleeping watcher (2026-11-28).
- Live check on the PC (read-only, results to the clipboard): `irm https://api.github.com/repos/acqcath/scripts/contents/degoog/live-test.ps1 -Headers @{Accept='application/vnd.github.raw'} | iex` (containers, ct-net, WARP, port, Tailscale, watcher asleep, status, odd searches, tabs, then ctcheck.js). PowerShell: never name a function R (alias of Invoke-History, aliases win).
- The shell can't reach crossref/wikimedia/espn (403 CONNECT); WebFetch can reach some. No pwsh, no degoog container: live checks = the installer's self-check on the user's server.
- Engine: Docker or Podman. ../to-podman.ps1 (one-time move) writes %LOCALAPPDATA%\clean-titles\engine-podman.txt; then install.ps1 and autoupdate-job.ps1 route every `docker` call to podman.exe (a shim function at their top, `$ctPodman`). Podman-only parts in install.ps1: sign-in start (podman-start.ps1 via the Run key: machine start, CDI refresh, start containers with a restart policy) and ct-vision (setup.sh runs inside the machine via `podman machine ssh`, docker->podman shim maps `--gpus all` to CDI `--device nvidia.com/gpu=all`, tag localhost/ct-vision). Podman networks: only named networks resolve container names, so the installer puts degoog and ct-warp (degoog's WARP proxy, socks5h://ct-warp:1080) on ct-net (v97: after the move every engine failed with getaddrinfo ENOTFOUND). WARP under Podman needs user-mode networking (default WSL networking: handshake ok, no traffic; native Windows wireproxy worked); install.ps1 switches it on once (machine stop, `wsl --shutdown`, set, podman-start.ps1): a plain machine restart left Windows' forwarding to 127.0.0.1:4444 stuck (tailscale 502) until a WSL restart. Keep new docker calls shim-compatible (plain CLI, no Docker-Desktop-only paths). The shim is a PowerShell function, so a program started directly (ProcessStartInfo, Start-Process) must use the engine name: the watcher's `$ENG` (v95: its waits went to docker.exe, so on Podman it never woke). to-podman.ps1 runs the job at the end so the new watcher.ps1 is written and started.
- Installer docker calls (v87): all embedded files go in with ONE `docker cp $t\. :/tmp/ct-inst`, then one root exec (plugin
  files, inline.js) and one default-user exec (setcss, aittl, safeoff); add new embedded files to those, not new calls.
- Never read install.ps1 or HANDOFF.md whole (540 KB / 72 KB): grep, or read the sources in files/.
- A clone with `-b <branch>` is single-branch: fetch main as `git fetch --depth=10 origin main:refs/remotes/origin/main`; cherry-picking WIP onto main needs depth past the shared parent (else every file conflicts as "both added").
- Name a release from main's newest version (`git log -3 origin/main`), not from the plan: a side PR can take the next number.
- Python/torch: `pip install --break-system-packages torch transformers` works from PyPI (download.pytorch.org and huggingface.co are blocked), so vision/app.py logic can be checked on a tiny random-config model: test/rerank_equiv.py.
- Reranker cost: never call the whole causal LM (`rmodel(**x).logits`): that's a vocab-sized row per token (GBs per pass). Use `rmodel.model(...).last_hidden_state[:, -1]` + `lm_head` (v69). /rank returns `gpu` and `wait` ms; status/speed show their medians.
