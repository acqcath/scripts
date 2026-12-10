# Round 3 build brief (other tabs). APPROVED, build all of it. Written 2026-12-10 for the task 44 build chat.

Alex approved the canvas and said, word for word: "dont gotta fix the phone mockups no more. i loike it. just implement
everything now  and make sure its fast as fuck". This file wins over the older "Round 3" lists in SNIPPETS.md.
Canvas "degoog redesign" (reference only, don't edit): https://claude.ai/artifact/5pnZmsyxJjSJojxECQLwzC, slug
271097a0-e8d5-49f2-9b3b-25127bc5f295, boards project/Tab{News,Images,Videos,Science,Forums,Pills,States}.dc.html + TabsShared.

## What to build (nothing else)
1. Videos source line: channel name in place of "youtube.com", then upload age: "Chan Cooks · 2 yr ago". Unknown
   channel = site as today; unknown age = left off. Nothing filled in or moved after paint. No extra row.
2. Videos tab: pages that are not videos (not on a video site AND no length) are REMOVED (they stay on Web). If that
   leaves nothing, rule 5 applies.
3. Forums: comment count on the source line ("r/ProtonMail · 84 comments"), taken from the start of the Reddit /
   Hacker News snippet ("N comments", "N points · N comments · ...") and removed from the snippet. Same wherever a
   forum result shows its community.
4. Science source line: "Nature Reviews · 2019 · 1.2k cit." in place of the site. No journal = site name; any missing
   part left off. Year/count never cut off at 393 px; check the longest journal name.
5. A tab that would show nothing or failed: placeholders stay while it asks again for longer (the one retry on
   error already exists in __ctResults, server/11-rank.js ~326), then that kind of result from the other engines and
   Web, then plain Web results. Never "no results". Costs time only when the tab would be empty.
6. Meaning pill tapped: the search box keeps what Alex typed ("mercury", not "mercury planet"). Results identical.
Counts (3, 4): under 1,000 as is; 1,000-9,999 one decimal, no ".0" ("1.2k", "2k"); 10,000+ whole ("10k"); "1.4M".
UNCHANGED: Images captions (title + site), News layout, tab row and Tools.
Reports answered -> files/fixed.json: 1796760979162, 1796760993952 (pills), 1796788839364, 1796788931968 (v249).

## How (checked in code 2026-12-10; no new requests, no engine file patches)
- Get age/journal/year/citations/channel from what engines ALREADY download. Every engine fetches with
  `context?.fetch ?? fetch` (degoog's searx compat executeSearch too; upstream fccview/degoog
  src/server/extensions/compatibility-layer/searx/index.ts). So wrap each video/science engine instance's
  executeSearch: pass `Object.assign(Object.create(context||null), {fetch})`, keep `res.clone().text()`, parse after
  the engine returns. Instances: degoog internals like server/14-etrial.js etrDegoog() (`load.allEngineEntries()`,
  e.instance). Wrap at plugin start and again cheaply per search (engines reload); never wrap twice; any error =
  engine behaves exactly as unwrapped. New module e.g. server/18-meta.js.
- Videos key by address. Bing: `[mmeta]` tiles (murl) + meta block spans ("N views", "N years ago", channel).
  Brave: embedded `url:"..."` ... `age:"..."`. DuckDuckGo: JSON results[].content + published (uploader).
  Startpage: JSON items clickUrl + its date field. YouTube JSON: videoId ... publishedTimeText / ownerText.
- Science key by normalized title. JSON: Europe PMC (journalInfo.journal.title, pubYear, citedByCount), OpenAlex
  (primary_location.source.display_name, publication_year, cited_by_count), Semantic Scholar
  (journal.name, citationStats.numCitations), Crossref (container-title, is-referenced-by-count), CORE
  (journals[].title, yearPublished, citationCount); XML: arXiv (journal_ref, published), PubMed (Journal/Title, Year).
  degoog's bridge drops journal/citations (bridge/actions.py _one_result), hence reading the raw response.
  Which science engines the PC runs is unknown: support all above.
- Deliver like channels: set a field on result.results[i] in __ctResults, inline.js `read` (line ~56) keeps it in a
  map like __ctCHW, page/02-list.js row() draws it before paint (~line 544 sets `.result-cite` to the site; the date
  span `.ct-date` and `.ct-paywall` words are the existing styles to reuse; don't show two dates).
- Speed (Alex's main ask): parsing must stay a few ms (test on a big fixture). Videos hook p50 was 1118 ms, likely
  chWith's channel wait (CH_WAIT_MS 1200, server/11-rank.js ~405): measure, then take channels from the harvested
  responses first and make oEmbed only fill the rest with a much shorter wait (late answers fill the cache).
- Pills: in the meanings pass (page/10-panels.js ~104-145) when the current q is a non-default pill of the kept row
  (sessionStorage ct-mean {base,chips}), set #results-search-input value to base, only when it differs and the box is
  not focused. Safe: degoog sets the box per search, tabs use state.currentQuery, curQ() reads the address.
- Status feed: add `meta` {engine: results seen, results with data} so a parser that finds nothing on the PC shows
  (sandbox can't reach most of these APIs: build fixtures from the field names above / SearXNG's parsers on
  raw.githubusercontent.com). On a zero parse keep a short raw sample the way other parsers do.

## Ship
`git fetch -q --depth=30 origin main && git checkout -q -B work origin/main`, `sh lane.sh claim 44`, follow the lane
brief it prints. PRINCIPLES.md applies. GATE.md line (+ its fresh-eyes review for a big change), tests that fail on
the old build, headless check at 393 px and PC, one release with release.sh. Save with `sh lane.sh save` after each
step. Then confirm the version reaches the PC from the status feed (don't wait past ~10 min) and check `meta`.
