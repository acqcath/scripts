# audit: server 1x modules + vision
Read in full, every line: server/10-hist, 10-needs, 10-pers, 11-aiw, 11-rank, 12-routes, 13-eval, 14-etrial, 15-ladder, 15-rk,
16-actw, 16-probe, 17-thumbs, 18-meta, 19-same; vision/app.py, Dockerfile, setup.sh. Checked against the page sources (page/*.js),
GATE.md v190/v212/v220/v223/v288 and AUDIT.md. Not run: findings marked "unproven" were read, not executed.
Sizes: S small, M medium, L large.

## A. Dead or finished code (biggest cleanup)
- SB1 The whole "glance" pipeline has no caller. page/09-answers.js:1439 `glanceAsk` is defined and never called (grep of page/ finds only the
  definition and a comment at :1394). So nothing asks `/glance`, `/sides` or `/sumai` any more (the top box is the streamed /aiw since v282).
  Dead as a result: 12-routes `/glance` `/sides` `/sumai`; 11-rank glanceFor, glAsk, GLANCE_SYS, GL_KINDS, GL_FORMATS, glanceParse, glNums,
  glAsks, GLANCE, sidesFor, SIDES_SYS, sidesParse, sumFor, SUM_SYS (~190 lines) and SPEED.glance/glChat/glSum/sum + status `glance`/`gl`/`glBy`.
  test/server.test.js tests sumFor/glanceParse, so removal needs those tests removed too. Unproven: that no other page file calls them by a
  built string (grep of the sources only). L
- SB2 Consequence of SB1: `persSplit` can never be true. splitSeen (10-pers:392) is fed only by glanceFor (contested format) and sidesFor, both dead.
  10-pers header and persLive promise "never boosts on a search whose results disagree (sidesFor split)", and persOrder has a `split` parameter:
  that guard is silently off. Either remove the claim and the parameter, or feed it from the live answer (aiw). M
- SB3 15-ladder.js is fully off: `LAD_OFF = true` (:65, v212, kill signal met: gain 5 vs lost 36) so `ladderQueue` returns at once; ladStep,
  ladPage, ladText, ladWords, ladSign, ladBlocked, LADQ, LAD/LADP, `ladderStatus`, counters in counters.json (ctrSnap lad/ladp), CTR_TAGS.lad,
  test/ladder.test.js stay. AUDIT.md item 1 says it "still queues every card search": wrong, LAD_OFF stops it (the dead weight is still true).
  Remove with SB1 (ladStep also calls glAsk/glanceParse). M
- SB4 16-actw.js: GATE v288 already read the data ("read the v223 data ... actw") and picked the actions; the question is closed. The collector
  (384 hardcoded names, 73 lines, evalSchedule wake, status `actw`, ACTW in counters.json, CTR_TAGS.actw) can go. S
- SB5 16-probe.js: `PROBE_DAY = 0` since v220 (GATE v205 kill signal fired), so `probeRun` returns at once; PROBE_Q (60 searches), probeSearch,
  PROBE_BATCH/GAP/IDLE knobs, PRB.ran/today/i and the long v205 header (which still explains ladder counts and `blk.altP` as live) are dead or
  stale. Keep probeKind/probeMark/CT_SELF (still used by rk, spd and measRun). S
- SB6 The three measurement sets m54/m65/m75 (16-probe:106-228): "tasks wait on `.n`" (tasks 54/65/75). If those tasks are closed, MEAS, measRun,
  measTypo/measImg/measTop, MEAS_R, measStatus and `probe.m54/m65/m75` can go; they are also the bulk of the status feed's `probe` key (m75 lists
  ~35 strings), which pushes the feed into the -stats parts. Check NEXT for tasks 54/65/75 before removing. M
- SB7 14-etrial.js (engine trial): done once (GATE v190), winners kept, losers uninstalled; yet the signature includes the reranker model
  (:139 `EVAL.res.model`), so every reranker model change re-installs ALL 21 candidates (also the ones it already dropped), runs 43 searches x
  every engine from the PC IP, and may switch current engines off. Engine quality does not depend on the judge model. It also imports degoog's
  private modules by path (`search/index.ts`, `store/item-lifecycle.ts`: breaks silently on a degoog update; `catch {}` on every layer).
  Also 18-meta uses `etrDegoog` (mtHook) so that import helper must move out first. Propose: delete the trial, keep etrDegoog as `degoog-hook.js`. M
- SB8 15-rk.js: `rkFix(old)` and the "v207"/v211 tag shim (:32, 16-probe:66) migrate a save format of two versions ago: dead after the first load. S
- SB9 11-rank: `SPEED.gpu`, `SPEED.queue` are only printed; fine, but `SPEED.kp`/`prod` are pushed from 03-data/04-pages while their status line
  duplicates between statusNow (12-routes:14) and `/speed` (12-routes:314): two printers of one object. S
- SB10 vision/__pycache__/app.cpython-313.pyc is tracked in git (and the Dockerfile builds Python 3.12): junk. `git rm` + ignore. S
- SB11 aiw: `.replace(/\.$/, "")` (11-aiw:37, :54) cannot match (the regex already ends in a digit); `hay.nums.has(n) ||` (:39) is redundant: nums is
  built from `raw`, so `raw.includes(n)` already covers it. glanceParse:141 `glFold(hay).includes(glFold(cmd)) &&` is implied by the second test. S

## B. Bugs and risks
- SB12 12-routes:386 `/relay` path check `^/api/plugin/[\w.-]+/[\w./-]*$` allows `..`; `fetch` normalizes dot segments, so
  `/api/plugin/x/../../api/<anything>` reaches ANY local degoog route with POST and a body, bypassing the "changes go through Settings sign-in"
  rule stated at /sites (:399). VERIFIED with bun in the synthesis: the regex accepts `/api/plugin/x/../../api/settings/admin` and
  `new URL(...)` resolves it to `/api/api/settings/admin` (more `..` reach `/admin` etc.). Fix: reject `..` / parse with `new URL` and re-test the resolved path. S (important)
- SB13 10-hist:89 re-import dedupe never matches for Chrome/Firefox/Takeout-Chrome files: stored pairs are `Math.round(p.t)` and `u.slice(0,500)`;
  `seen` is compared with the new pair's raw fractional `p.t` and un-sliced `p.u`. Importing the same file twice duplicates every pair, which
  counts as "kept twice" re-finding evidence (persLiveModel `x.n >= 2`). Fix: normalize before building the key. S
- SB14 10-hist:49-52 the upload is written to the fixed name `import.tmp.sqlite` (two imports clobber each other) and `.all()` loads every visit
  row (100k-1M+ in a real profile) into memory. Unique temp name; `where visit_time > cutoff order by ... limit`. S
- SB15 vision/app.py:211-248 `fetch` returns None on any error incl. the 2.5 s timeout, and `ensure` then caches `IMG.put(u, False)` for good
  (40,000-entry LRU, no expiry): a thumbnail that was merely slow once scores "null" until it ages out or the container restarts. Cache only
  decode/HTTP-status failures; timeouts: no entry or a short one. Probably inflates m65 `nul`. M
- SB16 11-rank:865 `speedAdd(SPEED.rank, ...)` only when the call succeeded. If the reranker hangs (every call hits the 6 s RANK_RUN_MS) no sample
  is ever added, so `rankWait` (median over the last 50 > 1600 ms -> 0 wait) never learns and every search keeps waiting 1.6 s. Record the timeout. S
- SB17 10-pers:145-150,183 `kernelWidth(H.vec)` (up to 300x300 dots of full vectors) runs in every `persModel`: once per sitting in persReplay and
  once per shadow run; it depends only on the vectors, and uses the newest 300 of the WHOLE history, so replay of an old sitting uses the future
  ("replay never sees the future" is not strictly true; the win/loss gate is slightly optimistic). Compute once per H. M
- SB18 10-pers:357,365 every recorded search triggers (2 s later) a full re-read of the log (cap 5 MB, mostly base64 vectors), JSON.parse of
  every line, f16 decode of every vector, persHistory, persQuickFrom, persLiveModel, proveFrom. Only the replay is incremental. Cost grows to the
  cap; cache the parsed history and append. M
- SB19 19-same:41 in the hedged branch `a.then(r => res(r))` ends the wait with the FIRST try's answer "good or bad": a transient failure at 70% of
  the timeout returns the failure while the second try (started at 60%) is still running; the header (:3-9, "first good answer wins") and the
  non-hedged branch (waits for the retry) say otherwise. Resolve with a only if `runOk(r) || !transient(r)`, else wait for b up to the timeout. S
- SB20 10-needs:276 persDrop sets `UNS = null` but a pending `learnSave` timer (1 s) then writes `learn.json` = `null`: the file reappears after
  "Delete all", so `persHas()` stays true and each later switch-off re-runs the drop. Clear `_lsT` in persDrop. S
- SB21 10-pers:363-376 an in-flight persShadow finishing after persDrop re-fills PGATE/PM/PQUICK/PROVE (the file write is guarded, the memory is
  not): `persGate()` reports live/replay of deleted data until restart. Check PERSONAL before assigning. S
- SB22 12-routes:6 STATUS_TOPIC is a hardcoded ntfy topic in a public repo, and ntfy topics are open: anyone can read the feed and post to it.
  CLAUDE.md has control read `needsPc` / `issue` from it and act: a forged post is an injection path into the control chat. Add an ntfy token or
  sign the payload (HMAC with a server secret, checked by status.py). Unproven that status.py/ctl trust the text blindly: read only 12-routes. M (important)
- SB23 12-routes `/rec`, `/learn`, `/perf`, `/spd`, `/rkp`, `/cut`, `/seen`: state-changing, no X-CT check (only /import and /delete have it), and
  /cut /seen /fix?keep/acc /status?push are GET. A web page you visit can POST text/plain (no preflight) to the server's address and inject
  fake opens into the personal log (Personalized order) or words into the typo learner. Needs the address (tailnet) and Personalized on: low. S
- SB24 17-thumbs:42 `thOk` guards SSRF by hostname shape only; a name resolving to a private address passes, and thWarm fetches engine-supplied
  URLs with the PC's network. The same job is done properly by `publicUrl` (04-pages:163, DNS check) in quick view and ladder. Same hole in vision
  (`/score`, `/near` fetch client-given URLs with redirects inside the container network; 12-routes /vis and /near pass `b.u` unchecked).
  Blind (only images are kept/decoded), so low. Use one `publicUrl`-style check. M
- SB25 13-eval etc: two meanings of "on topic": etrial uses `rel.cut` (P>=1/2) while aiOnTopic/foldLine (P<=0.05 low block) decide the page; the
  two are never reconciled in docs. S (resolved by SB7)
- SB26 11-aiw:98 the retry only uses text that starts with the text already read (`a.startsWith(job.raw)`); if the second greedy run differs
  (GPU batching can change tokens) its text is ignored silently and a half answer is final. Unproven, rare. Take the longer-match prefix, or restart the display. S
- SB27 11-aiw:46 `hay.text.includes(stem)` checks a name by substring of the whole results text with a 3-letter minimum stem: "Sam" passes if "same"
  appears anywhere. The number check (:39) is substring too ("30" passes inside "2030"). The grounding check is weaker than its comment. Whole-token match for
  numbers; word-start match for names. M
- SB28 15-rk:49 the "info" target is the result the reranker scores highest (ctRel), and since task 88 relLead moves results by that same ctRel: the
  check measures the reranker with the reranker, biasing dg upward for `info`. Pick the target from an independent signal or label it as agreement. S
- SB29 11-rank:671,751-755 `KPD` pending entries (kpbPend in __ctPre) are only cleared by ctResults' finally; if degoog never reaches the hook after
  __ctPre (engine error), /kp for that name waits RANK_RUN_MS (6 s) every time until a later search settles it. Unproven. S
- SB30 12-routes:493 `/kp` cuts q at 100 characters but the hook keys the bundle by `slice(0, 300)`: longer searches miss the bundle. Routes use 100,
  200 and 300 for "q" inconsistently. S
- SB31 16-probe:200-201 `measRun` returns on the first failure of any set, so one down service (image AI) blocks m75 until the next wake. S

## C. The same job done in several places (unity)
- SB32 Bounded Map caches written by hand, FIFO or LRU by accident: SHC (11-rank:44), CHC (:451), KPB (:746), PRDB (:826, uses capM), AIC (:870), RELB
  (:875, capM), MEANC/MEANW (capM), NEEDC (10-needs:166), SPLIT (10-pers:392), AIW (11-aiw:153, LRU on get), LAD.. One `boundedMap(n)` (insertion
  or LRU) would replace ~12 copies of `while (m.size > n) m.delete(m.keys().next().value)`. M
- SB33 JSON route boilerplate: `new Response(JSON.stringify(x), { headers: {"Content-Type":"application/json","Cache-Control":"no-store"} })` is
  inlined in 20+ routes in 12-routes although `jsonOut` (08-vision:146) exists; `let b = {}; try { b = await req.json(); } catch {}` is copied 13 times
  and `new URL(req.url).searchParams` 40 times. One `bodyOf(req)` + `jsonOut`. S
- SB34 Grounded-number check exists three times with three rules: aiwWhy (11-aiw), glanceParse `ok` / glNums (11-rank), and kpCard/other (04-pages, see
  server-a). One `grounded(text, hay)` with whole-token numbers. M (smaller after SB1)
- SB35 "gap -> two-component fit -> cut": histPairs (10-hist:32) and persHistory (10-pers:103, :105). One helper. S
- SB36 Beta posterior: betaAbove (core.js:427, 4000 pts), betaGreater (10-needs:126, 2000 pts), betaDraw (:125) + seoSure: one small Beta module. M
- SB37 mulberry32 twice: `rng` (13-eval:87) and `seedRnd` (19-same:12). S
- SB38 `http://127.0.0.1:${DEGOOG_PORT}` written in 12-routes:389, 16-probe:84, :165 (and 4444 default each time). `selfUrl()`. S
- SB39 Browser User-Agent string in 17-thumbs:51, vision/app.py:208 and QV_UA (04-pages:172). S
- SB40 ct-vision health/availability is probed by hand in several places (12-routes:12 statusNow, 13-eval:156, others; AUDIT item 8): one client. S
- SB41 Persistence of one feature is split across files: the personalized recorder, persDrop, layout learning and the cutoff live in 10-needs
  ("what a search needs"), the scorer/replay in 10-pers, import in 10-hist; PERSONAL/persDir are declared in 10-needs and used from 10-hist/10-pers;
  and the LEARN flag (typo learner, 03-data) is the same switch as PERSONAL, set twice in configure (12-routes:788-790). Regroup: needs.js, learn.js,
  record.js, personal.js; one flag. S (moves only)
- SB42 The status feed code (statusNow/statusPush/ntfy, ~110 lines) sits in 12-routes.js; the plugin settings schema and SHOW map repeat every toggle in
  three places (settingsSchema, SHOW, `off(...)`): derive SHOW from a table. S
- SB43 Defaults of the aiw counters are in two places: SPDS.aiwc literal (11-rank:251) and `aiwS()` (11-aiw:28). S
- SB44 `SHOW_LEARN = () => PERSONAL` (10-needs:114) is an alias left from a removed switch: inline PERSONAL. S

## D. Slow paths
- SB45 (see SB17, SB18) per-search personalization cost is O(log size).
- SB46 13-eval:61-66 `evalSummary` computes the best F1 over every distinct score with a full evalPrf each: O(n^2) (n up to ~9k rel pairs = ~80M ops) once per model change. Sorted sweep O(n log n). S
- SB47 10-needs:155 `layoutProve` -> betaGreater builds four 2000-point arrays per call; persGate()/status call it every post. Cache by counts. S
- SB48 ctrSave is called from spdPush callers, rkAdd, spdAi, spdPage, ... debounced to 5 s, but each write serializes the whole snapshot (SPDS, dead LAD/ACTW/MEAS_R
  included): shrinks after SB3-SB6. S
- SB49 17-thumbs: LRU `at` is kept in memory only; after a restart trimming order is file mtime (not last access): popular thumbnails are evicted first-written first. S
- SB50 11-rank:402-403 chWith fetches YouTube oEmbed for up to 60 results per search outside the cap `wait`; they are cached by id (5000), fine; but each
  uncached id is a separate outside request through WARP: batch is not possible (oEmbed is per id). Noted, no change.

## E. Contradictions between code, comments and docs
- SB51 10-pers:1-5 "Nothing here changes what you see yet (M4 turns it on)": M4 (persLive) is live below. S
- SB52 11-rank:521-527 header says "the answer AI only folds off-topic results, it never reorders" while relLead (:615) reorders by ctRel (RELW 5)
  and answerFirst moves results. The big narrative comment :530-544 mixes six versions. S
- SB53 11-aiw header (:3-5) and 11-rank:392-399: "replaced the glance ask" while 12-routes:280 still documents /glance as live (see SB1). S
- SB54 16-probe header (:1-25) describes ladder/blk probing as live (SB3, SB5). vision/app.py header "Two questions ... /score /near" while the file
  serves rank, embed, chat; Dockerfile comment names only SigLIP. `import base64, numpy as np` per request (np unused, :323). S
- SB55 Version tags (v187, v205, v213 ...) and "task N" are narrated through nearly every comment; GATE.md already holds them. About a third of the
  comment lines are history, not behavior. A pass to keep the one-line why and drop the story would cut ~15% of these files. S

## F. Small
- vision/app.py:290 `pow(2.718281828, -logit)` instead of math.exp (OverflowError if logit < -709: not reachable with SigLIP's range). :299 /near `budget` is
  uncapped (/score caps at 4 s). `@app.on_event("startup")` is deprecated (lifespan). Unpinned `torch>=2.7`: builds not reproducible. `err` handler hides
  the traceback (only the class name returns; logs at warning) so a failing model call is hard to debug. `R_TASK` = `E_TASK` text twice.
- 10-pers:241-243 persBound discovery slot swaps then undoes the swap when too far: compute the distance first.
- 10-pers:358 persLogLines keeps null for bad lines (histLines filters): two shapes of one reader.
- 11-rank:727 `setTimeout(r, 0)` race to detect "held": works (microtask vs timer) but obscure; use a settled flag.
- 11-rank:709/711 `wait()` creates two timers per call for the same delay.
- 12-routes `/fix?keep=..&acc=..` mutate state through GET; `/cut` and `/seen` too.
- 12-routes:813 every bridge call except flags/status, including background `rec`, `spd`, `perf`, `learn`, calls `searchSeen()`: background posts count as
  "a page in use" and delay installs/idle work (SB-minor).
- 15-rk header says the check is about `googleLead navLead`; the function was renamed (leadScore).
- 10-hist:105-118 histPage is inline CSS/JS with its own palette copy; other pages (04-pages) have a shell: check for a second copy (server-a).

## G. Verified AUDIT.md items touching this slice
- Item 1 (ladder still queues): the module is OFF (LAD_OFF), the claim is wrong; the dead code claim is right (SB3).
- Item 3 (etrial, actw, probes: drop those with closed questions): confirmed for actw (GATE v288), probes (PROBE_DAY 0), etrial runs once but re-triggers on model change (SB7).
- Item 8 (ct-vision client written by hand several times): confirmed (SB40).

## Not verified / not read
- test/ files (other slice): the removals above need their tests listed first.
- page/*.js only grepped for callers (page slice reads them).
- Runtime behavior: nothing here was executed; SB12, SB15, SB16, SB19 are the ones worth a quick reproduction before fixing.

COMPLETE
