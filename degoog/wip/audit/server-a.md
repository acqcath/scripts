# audit: server 0x modules
Read (every line): 01-base, 02-net, 03-data, 04-pages, 05-sports, 05-stk, 05-wx, 06-seo, 07-typo, 08-vision, 09-flags (05-dict/05-flt/05-pkg: see above)
## Bugs / risks
- SA1 02-net:196 `max` reads the whole body before checking its size: no protection against a huge page (memory, time); check
  content-length first / stream with a byte cap. S
- SA2 01-base Sites: since task 88 the Settings list is Hide-only, yet SITE_SCORE/CHOICES/prefer/lower paths (applySites score
  writes, sitesFromLists prefer/lower) remain; setting a hidden site back to Normal also deletes that site's untouched score
  line (applySites :123 filters score lines for every delta site). And degoog itself still applies domainScoreList in its own
  merge (claim "stored Prefer/Lower rows ... unapplied" unverified against degoog's code). S
- SA3 04-pages:182 says productFor runs on EVERY page-1 Web search (6 outside page fetches each, through WARP) while :241 says
  "when the needs call rates a product panel": check the caller (11-rank) — if every search, that's the biggest hidden cost per
  search for a panel most searches never show. M
## Unify
- SA4 one cache pattern written ~10 times (_eol,_wd,_kp(x3 keys),_arch,_qv,_prod,_src,_cmu, LDQ): Map + TTL + "failure kept 10
  min" (`Date.now() - TTL + 600000`) + `if size > N clear()` (drops the whole cache at once). Only kpFor/productFor share an
  in-flight run. One `memo(map, key, ttl, fn)` (LRU evict, negative TTL, in-flight sharing) removes ~60 lines and the
  whole-cache drops. S-M
- SA5 two Wikidata fact paths: wdFor/wdOne (single fact, "answer card", WD map) and kpCard (glance card rows). Check whether wdFor
  is still called (routes) — if the card covers its facts, it is a second implementation of the same job.
## Small
- qvFrom(html, base): `base` unused. productFrom computes ldImg(v.image) twice. WD_UA "degoog-clean-titles/50". archFind
  endpoints "from knowledge, NOT live-checked" (WHY.arch never recorded, so nothing shows whether it works).
## Bugs / risks (05-sports .. 09-flags)
- SA6 05-stk:15 stkClean's `new` in the strip regex (`\b(common stock|...|new)\b.*$`) cuts from the first "New": CHECKED with bun:
  "New York Community Bancorp" -> "", "New Relic" -> "", "Bank of New York Mellon (The)" -> "bank of". Empty = not indexed by name
  (and BK = "bank of" is a wrong key). Searching "new relic" / "bank of new york mellon" can't resolve by name. Fix: drop `new`
  (it was meant for "...Common Stock New") or only strip a trailing `\bnew$`. S
- SA7 09-flags:255 aiAsk = `(await aiSummaryAsk()) ?? visChat()`: aiSummaryAsk returns `out` = "" when the model streams nothing, and
  `""` is not nullish, so ct-vision's chat is never tried and the caller gets an empty answer. Use `||` / test trimmed text. S
- SA8 two readers of plugin-settings.json disagree: aiStatus (05-sports:119) accepts only the exact key "ai-summary-slot"
  (case-insensitive); aiSummaryAsk (09-flags:258) also takes any key matching /ai-summary/i. A differently named key = AI answers
  work while the status says the AI is off (page then doesn't reserve its spot). Also the data-dir default is written twice. One
  `aiSettings()` returning {key, raw}, used by both. S
- SA9 07-typo:195-216 `suggestions` (Bing, then DDG) tries url x 2 UAs x {degoog fetch, plain fetch} = up to 8 sequential 1.5 s
  calls per query; only Bing has a down-backoff, DDG never. `check()` (before searching, via the interceptor) waits on it, and
  has no overall deadline (webSlip has 1.5 s, the rest none; whether degoog caps an interceptor is unproven). `questions()` adds 12
  parallel suggestion queries per page-1 search. Two callers asking the same key at once (`check0` suggestions(qn) and
  `questions` suggestions(""+qn)) make two requests: only `check` shares an in-flight run. Misses are not cached, so a failing
  engine is retried by every search. Fix: one in-flight map + negative cache + total 2 s budget; DDG gets the same backoff;
  one fetch client. Also sends the search text to DuckDuckGo, which the comment ("Bing already gets your searches as an engine") doesn't cover (is DDG an engine here?). M
- SA10 07-typo:313-318 localFix: two-letter edits (`edits(edits(w))`, ~230k strings for an 8-letter word) run synchronously on
  the event loop, time-boxed 250 ms per search, so a typo search can freeze every other request for 250 ms. The project already
  downloads SymSpell's dictionary but not its algorithm: a delete-index (max edit 2) answers in microseconds. Also `dist` allocates a
  full matrix per call (used by soundAlike, meantFrom, bingFix, gspOk: many calls per search). M
- SA11 05-wx:131 geocode: `gc[k] = { t: now, v }` is written even when Open-Meteo's geocoder failed (status != 200 breaks the
  loop, v stays null), so one outage makes that place "not found" for 24 h. Store the null only when status was 200. S
- SA12 05-stk:113 / 05-wx:79 symLoad / geoLoad have no failure memory: while the file is missing and the download fails, EVERY
  stock / weather search starts a new download (nasdaqtrader: 2 files, 30 s timeouts) and waits 1.5 s. A `retryAt` (like
  trend/ensureData's day-later retry) is needed. Same for 05-sports teamsList.last (never cleared after a good fetch). S
- SA13 05-stk:96 STK_ALIAS "nintendo" -> NTDOY (an OTC symbol): Nasdaq Trader's two files list only exchange-listed securities, so
  `idx.sym.get("NTDOY")` should be undefined and the alias returns null (could not download the file here: proxy 403; UNPROVEN).
  Also the aliases uber/spotify/shopify/snapchat/sony/toyota/lilly are what the name index finds anyway. Check, then drop the
  ones that resolve without an alias (a shorter table). S
- SA14 05-stk:150 Yahoo down: nothing is cached for a miss, so each search spends 2.5 s (x2 for 1D: the 5-day retry runs after a
  200 only, good) before the stale answer is returned. A 60 s negative entry would do. 06-seo:231 seoListRefresh sets
  `SEOL.at = now` even when every download failed (offline) = no retry for 24 h; set it only when one list answered. S
- SA15 06-seo:190 seoRules strips the trailing `*` of every path, so "/blog/post" (exact in uBlacklist) and "/blog/post*" both
  become the prefix "/blog/post": it also lowers "/blog/post-2". Keep a flag for "exact". S (low)
- SA16 09-flags:303 flagPick: when even the one newest flag is over `max` the result is `s.slice(0, max)` = cut JSON, though the
  comment promises the newest always stays whole. Drop its optional parts (log, snapshot items) before cutting. S
- SA17 09-flags:111 SHOT_TOPIC "degoog-ct-shots-5b1e7d93c04a" sits in a public repo: ntfy topics are open, so anyone can post into
  it (junk, fill the 3 h store) or read the ciphertext; contents stay safe (AES-GCM, key only in the prompt), but the
  topic is secret-by-obscurity. Reads fine for now; if it matters, take the topic from an env var. S
- SA18 07-typo:236 comment "refreshed twice a day" (trendSchedule runs every 12 h) but trendRefresh skips when < 20 h old, so it
  runs once a day. 05-wx:131 wxShape: `findIndex` = -1 when every hour is before `current.time` shows the first (past) hours. S
## Dead / no reason to exist
- SA19 08-vision:159-176 + 08-vision doiLoad/doiSave/doiAsk/DOIP/doiNice: the Crossref "prefix -> publisher name" path is never
  called: doiNames (the only caller, 11-rank:685) uses doiHostAsk only; doiAsk and doiLoad have no caller; only
  test/server.test.js tests doiNice. ~25 lines, a file (doi-prefixes.json) never read, a header comment describing the dead
  design. Remove doiAsk, doiLoad, doiSave, DOIP, doiNice (+ its test) and fix the comment. S
- SA20 06-seo kindOf: exported, called by tests only (no production caller); the M6 "shadow" judgments (7 /rank calls per 32 results,
  400 results queued, 20,000 kept) feed only the counts in status `kind` ("both / list only / model only"). Ask whether that
  question is closed (no list was ever replaced by it); if nobody reads status.kind, cut kindStep/KINDJ/KINDQ/seoDoc/kindOf/
  seoDrain with the GPU work. Needs the PC feed value (`kind` counts) to decide: UNVERIFIED. M
- SA21 06-seo seoListBase: re-checks arithmetic for a decision GATE.md v185 already made ("not built"); it runs at every
  refresh and start, reads eval-data/*.json from disk, and only fills status.seo.lists.base. Keep only if the PC still looks at
  it. 09-flags FLAG_RESEND "2026-12-09-account" is a one-time migration that ran; the token logic can go once every install has
  (flagResend + readFlags branch). 07-typo `fits`: `f === ""` can't happen (fit returns number|null). S
- SA22 07-typo gspFrom/gspPut/gspBacked (~90 lines): reader for Startpage's answer layout "isn't documented and can't be
  reached from the build sandbox"; MEANT.gn/g/gk exist to find out whether it ever fires. Read the live status: if `g` is still 0
  after weeks of `gn`, the guess is wrong and the code should go; if > 0, replace the guessing walk with the one real path (gk
  tells which). UNVERIFIED (needs the feed). S-M
## Unify (05-sports .. 09-flags)
- SA23 the same memo again (SA4): _games, _stk, _wx, GSP, _fix, _slip, _sug, SHOT_LINKS, EMBC: Map + TTL + size cap (clear() or
  delete-first = FIFO, not the LRU 08-vision:104 claims: hits never refresh) + stale-on-failure. One `memo()` carries all. Adds:
  the failure/stale-answer rule (05-stk, 05-wx, 05-sports each write it by hand).
- SA24 three "is this a known word" tests: localFix `known`, `knownW` (07-typo:451, adds learned.fix), and `isName`; two key-adjacency
  tests: `slip` (single swapped key) and `keyNear` (identical expression). Make one `known(w, extra)` and have slip use keyNear. S
- SA25 three copies of "sort an events list into live / past / next": pickGame, sportsFor `xs`/lastE/nextE, and 05-sports boardMerge's
  state read; and the schedule JSON is parsed twice (`JSON.parse(r.text)` for events, again for `.team`, up to 5 MB). One pass. S
- SA26 other-fetch paths: 05-wx geoLoad uses `_fetch || fetch` (no size cap) while every other download uses `net()`; 07-typo
  suggestions uses `_fetch`/`fetch` directly; 08-vision uses plain fetch (own timeouts). `net()` should be the only route. S-M
- SA27 09-flags is five modules in one file named for one: flags + screenshots (ntfy), the PC-job wake (pc.json, socket, waits), AI ask
  (aiAsk/aiSummaryAsk/enMsgs/EN_RULE, belongs next to 08-vision visChat), needs.json reader. 05-sports:134 comment says "server/09 aiAsk" for
  a function whose neighbours (visChat) are in 08. Split by job (no behaviour change). M
- SA28 two persistence helpers repeated: write-tmp-then-rename (trend, learned, doi x2, flags, pc.json) vs plain writeFileSync (stk/geo
  files, wx-geo.json, sites-auto.json, seo-lists.json: a crash mid-write = corrupt JSON, read as {} = learned/auto state lost
  silently). One `writeAtomic(file, text)`. S
## Small
- 05-stk: `UA_BROWSER` is declared after symLoad uses it (works only because the use is later); STK_COIN/COIN_NAME are two maps for one
  fact; `let sess` could be const. 05-sports: `normT` vs 05-stk `stkNorm` vs 05-wx `wxNorm` are three near-identical normalisers (the
  last two differ only by "&" and ".com"). 07-typo: `webSlip`'s 1.5 s race timer is never cleared (a dangling timer per call);
  `ensureData` never retries names.txt (names.js failing leaves NAMES empty until restart). 08-vision visChatName returns "" the
  first call after start (so aiWith says "no AI" until the 2 s /health lands): fine but undocumented; favFor's dynamic import of
  degoog's `proxy-sign.ts` is a private-API dependency that is tried once and never again after one miss (FAV=false).
- NOT bugs (checked, kept so no one re-raises them): LEARN switched on after load reads learned.json (12-routes:789 readLearned), so
  no data loss; trendWords precedence is as intended; unzipOne reads the central directory (stored/deflate OK, zip64 not needed
  for cities15000).
COMPLETE
