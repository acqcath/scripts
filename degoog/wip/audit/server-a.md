# audit: server 0x modules
Read: 01-base, 02-net, 03-data, 04-pages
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
