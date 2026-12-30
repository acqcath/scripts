# FEATURES.md: how every degoog feature works now (task 131; for Alex, plain language)

Read this to know what each feature does, what must stay true, where it lives and what guards it. It is checked by
`test/features.test.js` (runs in `bun test`): every `Where:` file and name must exist in the code, every `Guard:` test
name must exist in its test file, and every module in files/server, files/page, core.js and answers.js must be named by some
feature. A rename, a deleted test or a new module without an entry fails the run, so this file cannot drift.
Format of the machine lines: `` `path :: text that must appear in that file` ``. Older notes lose to the code: if they
disagree, fix the note. "Gap" = what no automatic check covers (none = covered).
How each feature must look and behave (Alex's decisions): SPEC.md.

## Results page

### 1. The result list (Web tab)
- Does: takes the server's order and only dedupes (one entry per document), drops Hide sites, shows 2 per site and folds the rest under "N from site", before anything is painted.
- Always true: the page never reorders (order is the server's alone); a search that names a site keeps all of its results; one control per action (a fold has one button).
- Where: `files/core.js :: planPage` `files/page/02-list.js :: listCtx` `files/page/07-layout.js :: ` `files/page/01-base.js :: `
- Guard: `test/replay.test.js :: the page plan never reorders`
- Gap: the page drawing all of a site's results when the search names it (its recorded-search test was removed; the plan itself is guarded by replay)

### 2. Site choices (Prefer / Normal / Lower / Hide)
- Does: one group in each result's menu and the same list in Settings, stored in degoog's own lists.
- Always true: Settings and the menu show the same list; your choice always beats anti-SEO automatic Lower.
- Where: `files/server/01-base.js :: applySites` `files/page/05-sites-tools.js :: `
- Guard: `test/server.test.js :: Sites in Settings mirror degoog`
- Gap: the menu's Show/Hide choices on the page (recorded-search test removed; server side guarded)

### 3. Anti-SEO auto-Lower
- Does: the page reports signs per search; a site with signs on most of 5+ searches is Lowered for good.
- Always true: your own choice wins and stops it; the page says in the menu when a site was auto-lowered.
- Where: `files/server/06-seo.js :: ` `files/page/05-sites-tools.js :: `
- Guard: `test/server.test.js :: anti-SEO lowers a site`
- Gap: the page sending signs once per search (recorded-search test removed; server side guarded)

### 4. Result order (Google's order leads)
- Does: Google's (Startpage's) order leads; Prefer/Lower and a few leads (named site) move results in tiers. A search word that names a result's own site ("cmu" -> cmu.edu) scopes the search: that site's pages whose title or address carry the rest of the topic words lead (up to 3, task 232). A search that names Wikipedia by a word ("<thing> wiki", "<thing> wikipedia") gets the article first, found by Wikipedia's own search even when the article's title is another name for the same thing (the searched name only a redirect to it): its title or that redirect carries every topic word (task 270). A source named in plain words anywhere ("wiki page for X", "X on wikipedia", "the reddit thread about X", "what does mayo clinic say about X": a word, or two side by side, that is a result's own site name) scopes the same way, the words saying "source" left out of the topic; "wiki" = the wiki Google ranks highest (a fan wiki may beat Wikipedia), "wikipedia" = Wikipedia; never when an off-site title says the source word beside its neighbour in the search ("Reddit stock", "How Wikipedia works": the site is the thing) (task 303). A comparison ("X vs Y ...") whose top 8 never names one side gets the best-placed result further down that names it (a page naming both sides first) into 3rd place; nothing is fetched, an SEO-lowered result never moves, a top that names both keeps Google's order (task 328).
- Always true: Wikipedia (task 287) keeps the place the engines gave it: never lifted (only a search naming it leads with it), never hidden as a site (its old block and score lines leave the lists once per install), and its card never hides its row; off the point it folds like any other row. Prefer is bounded by leadScore; a nav site beats a Prefer; forum threads keep Google's order; the same input gives the same page.
- Where: `files/server/11-rank.js :: googleLead` `files/server/11-rank.js :: vsLift` `files/server/19-same.js :: `
- Guard: `test/server.test.js :: leadScore bounds Prefer` `test/server.test.js :: task 270: a search naming Wikipedia gets the article under its other name` `test/source303.test.js :: task 303: 15 searches naming a source in plain words get that source first, 15 look-alikes keep Google's order` `test/source303.test.js :: task 303: Wikipedia is asked for the article in plain words, not when another wiki ranks higher or Wikipedia is the thing` `test/server.test.js :: task 287: Wikipedia's block and score lines leave the lists once, other lines and patterns stay` `test/page.test.js :: a Wikipedia article about the search keeps its place under its own card` `test/replay.test.js :: every row's wanted result leads in the server's order` `test/determinism.test.js :: 30 synthetic searches x 5 runs give the same page every run` `test/vs328.test.js :: task 328: 10 made-up comparisons get both products into the top 8 (before: one side only)` `test/vs328.test.js :: task 328: a top 8 that names both sides, or a search that is no comparison, keeps Google's order`
- Gap: none

### 5. Typo fixing, People also ask (no related searches: cut v229, its fetch task 250)
- Does: fixes a misspelled search without Google (sound-alikes, run-together words, real-word errors, Google's own correction as signal) and shows "what you meant" read from the results.
- Always true: "Search instead" keeps your words and is never overridden; niche words the results use stay; Google's correction counts only when the results back it. Every broken word gets its fix when the results back it (task 251: never half a search), a fix is a real word (a word spelled by sound is never forced into a spelling only the web knows), a word none of the results use is searched as its reading and kept only when those results use it, and a fix keeps the number typed.
- Where: `files/server/07-typo.js :: ` `files/server/11-rank.js :: fixWith`
- Guard: `test/typo.test.js :: a word kept with Search instead` `test/gsp.test.js :: gspBacked` `test/server.test.js :: what you meant is read from the results` `test/typo251.test.js :: every broken word` `test/typo.test.js :: the engines start without waiting for the typo check`
- Gap: none

### 6. Thin results, dedupe and snippet cleanup
- Does: thin Web results look wider (plain words + news); dictionary pages and question-frame-only results are dropped unless the search asks; a search that leaves something out in words ("headphones without bluetooth", "pasta sauce no tomato", "running shoes not nike"; read from its shape, so "how to live without sugar" or "no country for old men" leave nothing out) folds the pages the reranker finds to have that thing, never removes them, and a page that says it is free of it stays; a quoted phrase, a site: and an exact part or model code (one that 3+ of the first 10 results hold) are honoured: a result lacking it folds, and the folded row says what it lacks ("2 folded · without LM317T"); when no result holds the phrase or site, all stay; dates move from the snippet to the source line, worded short and relative on every row and card ("5 hr", "3 days", "2 yr"; "today" when only the day is known; a date still ahead stays exact).
- Two-word names (task 288): when the two words stand together in the search and 40%+ of the results write them together (core relPair), a result naming only one of them that the AI also scores weak folds (another person sharing a first name); the AI scoring it as about the search keeps it. A first batch under 5 results is judged by what it has (task 295: core words from 3-4 results that all hold them; the pair from most of 2-4, which folds only with a weak AI score), and the core words and the pair are read again with each batch until 5 are in; rows already shown never move.
- Always true: nothing unrelated is shown just to fill space; Forums never fold unrelated threads.
- Where: `files/server/04-pages.js :: ` `files/server/08-vision.js :: ` `files/server/11-rank.js :: notFold` `files/server/11-rank.js :: notOf` `files/server/11-rank.js :: exactFold` `files/server/11-rank.js :: exactMiss`
- Guard: `test/server.test.js :: thin Web results look wider` `test/server.test.js :: dictionary pages dropped from results unless the search asks` `test/core.test.js :: task 166: published dates, every edge` `test/not189.test.js :: rows 28-33 on made-up results` `test/not215.test.js :: verb forms after not leave nothing out; real left-out things stay` `test/page.test.js :: words that leave something out fold the pages that have it` `test/page.test.js :: page task 288: a page sharing one word of a two-word name the results write together folds when low` `test/core.test.js :: task 288: relPair = a two-word name the results write together` `test/page.test.js :: page task 295: a first batch of 3 results knows the two-word name and folds the off-topic person` `test/exact226.test.js :: a part code 3+ of the first 10 hold is required` `test/exact226.test.js :: a quoted phrase and site: are required` `test/exact226.test.js :: server: the marks ride on the results` `test/page.test.js :: a result lacking the searched part code folds`
- Gap: the page moving dates to the source line (recorded-search test removed; cleanSnippet guarded in core.test.js)

## Top box and answer cards

### 7. The top box (one box, always on top)
- Does: one box above the results: the checked AI answer, a card, or nothing (an X-vs-Y or how-to search too: the first answer's shapes were cut in task 244; a follow-up may be a checked table, task 309). A facts box (text card, picture card, glance card) ends in "Ask a follow-up": the question and its answer (a blue ✦ before it, from the card's facts plus the top results via /aiw, every sentence checked like the AI answer; earlier questions only tell what the new one means, task 242) land under the facts over a thin line, the field under them (task 220). The AI box (no good card) is blue-tinted with a "✦ AI answer" heading from its loading lines on.
- Always true: nothing is better than something irrelevant; once drawn it never moves or is replaced; never a quoted sentence; late answers are dropped, not inserted; no switch between facts and AI anywhere, and no AI text for a facts box until something is asked; a tap on the picture card's field never opens its sheet.
- Where: `files/page/08-blocks.js :: ` `files/page/09a-ai-spot.js :: ` `files/page/09c-card.js :: ` `files/page/09l-snippet.js :: ` `files/page/09n-place.js :: ` `files/page/09o-only.js :: ` `files/page/10-panels.js :: `
- Card name (task 274): a place asked by its size ("population of portugal", "how big is texas", "portugal population") and a search naming Wikipedia ("toaster ovens wikipedia") look the card up by the place or thing alone (kpQuery), and a card's name check ignores accents ("reykjavik" names Reykjavík). Guard: `test/answers.test.js :: task 274: a place asked by its size, and a site word, give the place's own name`
- Guard: `test/page.test.js :: the top box is always on top` `test/page.test.js :: task 244: a how-to and an X-vs-Y search get the checked AI answer` `test/server.test.js :: task 244: the shaped answers are gone` `test/page.test.js :: page: task 220 facts box asks under the facts` `test/flag.test.js :: page: glance card asks a follow-up under its facts`
- Gap: late answers dropped after the results are drawn (recorded-search test removed)

### 8. The AI answer
- Does: streams an answer written from the results by the PC's model, checked sentence by sentence.
- Always true: a sentence whose number or name is not in the results, or that says the opposite of its result (not/never, or an opposite word: alive vs died), is never shown (dropped, not shown then removed); a cut stream continues after the shown words; without a model nothing appears; the spot is reserved only when the answer is sure to come. While a game runs (task 257) the chat model is off the graphics card and the box shows one plain line saying so (no Load again, no retries, no smaller model); it loads again when the game closes. Task 278: the model is the 35B (Qwen4) in one Basalt process on Windows (127.0.0.1:18095, started and restarted by the PC watcher, two asks at once, thinking off for degoog); no other model ever answers: Basalt down = "The AI isn't available right now.", paused for a game = the game line. Alex's own chat is Basalt's page on the tailnet (https://<PC name>:18096, key in %LOCALAPPDATA%\clean-titlesasalt\key.txt). Task 311: a search's answer asks the model only after that search's ranking is done (at most 0.4 s), so the two never share the card (ranking p50 255 -> 116 ms on the PC, first words no later).
- Task 315: a new search's ranking first stops older answers' asks and background asks (never a follow-up, never an answer a page polled in the last 2.5 s); they ask again after that ranking, same words.
- Where: `files/server/11-aiw.js :: AIW_HEAD` `files/page/09m-ai-answer.js :: ` `files/server/08a-ai.js :: ` `files/server/20-llmp.js :: ` `files/server/13-eval.js :: `
- Guard: `test/aiw.test.js :: a sentence whose number or name is not in the results is never shown` `test/aiw.test.js :: no model at all` `test/basalt.test.js :: the box's answer is the 35B's, thinking off, with the key` `test/basalt.test.js :: paused for a game` `test/pcjob.test.js :: task 291: a program full screen for a few seconds, or not using the card, is never a game` `test/pcjob.test.js :: task 291: a real game still gets the whole card, also after a moment in another window` `test/basalt.test.js :: not running = 'isn't available' at once` `test/basalt.test.js :: a box ask stops a running background ask` `test/basalt.test.js :: the PC watcher runs one Basalt on 127.0.0.1` `test/basalt.test.js :: task 318: the watcher's Basalt config has 65536 tokens of context` `test/basalt.test.js :: task 318.1: a version bump installs packages before switching, and keeps the old version if that fails` `test/page.test.js :: the AI box says the AI is off while a game runs` `test/aiw.test.js :: task 242: the facts box's follow-up is checked` `test/aiw.test.js :: task 242: the feed counts box answers apart` `test/aiw188.test.js :: task 188: 0 opposite-word traps shown` `test/aiw188.test.js :: task 188: their right twins all kept` `test/server.test.js :: F1: eval run end to end` `test/aiw275.test.js :: task 275: a made-up article title is dropped, real ones kept` `test/aiw286.test.js :: the 35B's right sentences that v525 dropped now pass` `test/aiw286.test.js :: a hedged round number` `test/aiw286.test.js :: every sentence dropped = one line` `test/aiw315.test.js :: a new search's ranking stops the older unwatched answer's ask, which asks again after the ranking` `test/aiw315.test.js :: an answer a page is polling is not stopped by another search's ranking` `test/aiw311.test.js :: a search's AI answer is asked only after that search's ranking is done` `test/aiw311.test.js :: a hung ranking holds the answer no longer than AIW_GATE_MS`
- Follow-ups search when they need to (task 307): a follow-up (the AI box's field and the facts box's) may reply with up to 3 web searches instead of answering when the page's results (and the card) don't hold the answer, or when its page-only answer lost every sentence in the check; it then answers from the page's results and the new ones together, all checked. His names, nicknames, minus words and site: limits stay in the searches; a failed, empty or over-4-s search = the page's answer. The first answer too when its previews lack it (task 321). Guard: `test/aiw307.test.js :: a follow-up is answered from a fact only its own search has` `test/aiw307.test.js :: no search when the page's results hold the answer` `test/aiw307.test.js :: loses every sentence in the check searches` `test/aiw307.test.js :: a search that fails, comes back empty or takes over the limit` `test/aiw307.test.js :: a nickname he typed stays` `test/aiw307.test.js :: minus words and site: limits stay`
- Follow-ups open a page when the preview text isn't enough (task 308): next to search, a follow-up may open up to 2 of the results it already has and read their text through Quick view's reader (never this server's network, blocked sites skipped); the page text is quoted to the model as data, never instructions (lines in the tools' form are taken out, and the answer's ask offers no tool), and the sentence check reads it too. A page that fails, is blocked or takes over 4 s is skipped and the answer uses what there is. The first answer too when its previews lack it (task 321). Guard: `test/aiw308.test.js :: a follow-up is answered from a fact only the opened page's body has` `test/aiw308.test.js :: a page that takes over the limit is skipped` `test/aiw308.test.js :: a blocked page is skipped` `test/aiw308.test.js :: a planted line in the page changes nothing` `test/aiw308.test.js :: tool lines are read only within the results it has`
- The first answer reads further when the previews lack it (task 321): a person's search (never a probe's) is asked with a short line, in place of as many tokens of the head, letting the 35B reply "OPEN: <n>" (up to 2) and/or "SEARCH: <words>" instead of answering; held, never shown, the box keeps reading. Pages that lack it too may still search (only lines sharing a word with his search). Same reader, search, aiwSq and sentence check as tasks 307/308; no tables. On 20 made-up searches whose previews lacked the fact: 19 right and backed (main 0), no wrong number, first words p50 1.05 s; covered answers' prompts are as long as before. Guard: `test/aiw321.test.js :: a first answer whose previews lack what was asked opens the result` `test/aiw321.test.js :: an answer the previews cover is one ask` `test/aiw321.test.js :: with no page to open it searches` `test/aiw321.test.js :: an opened page that lacks it too` `test/aiw321.test.js :: a number no result or page holds` `test/aiw321.test.js :: probe searches (exam, samples) get no tools` `test/aiw286.test.js :: every sentence dropped = one line`
- The live-run tool for follow-ups (task 308.1, `runner/scratch308/run.mjs`, helper `test/live-timing.js`) keeps one search-wait counter per build and takes off a first word only the wait that had passed when it appeared, so no case shows a negative first-word time. Guard: `test/live-timing.test.js :: task 308.1: each build counts only its own search wait, and only up to its first word`
- Follow-ups can answer with a checked table (task 309): when he asks for a table, or the follow-up compares 2+ named things on 2+ facts (or "compare X, Y and Z"), never a how-to and never the first answer (server/11-aiw `aiwShape` reads his question). The 35B fills "| |" lines with his names as columns and rows (or, for "put that in a table", names the results hold), held whole, never streamed; each cell must sit in one result sentence next to a result naming its thing and pass the sentence check (`aiwCell`), else it says "not found"; under half backed = the text answer (searches and opened pages from 307/308 count as sources). /aiw `tb` = {c, r}; page/09m `aiwTable` draws it in the compare rows' look (2 things "a | fact | b", 3-4 the fact first, columns share the width). Feed: spd tool.tb / tool.tbx. Guard: `test/aiw309.test.js :: a compare follow-up gets a checked table; a cell no result backs says not found` `test/aiw309.test.js :: under half the cells backed: the text answer instead` `test/aiw309.test.js :: a how-to follow-up stays text: the model is never asked for a table` `test/aiw309.test.js :: the first answer is never a table, even for an X vs Y search with facts` `test/page.test.js :: task 309: a follow-up's checked table draws in the compare rows, a failed cell says not found`
- Sentence check: sentences, yes/no and differences (task 320): the answer is cut into sentences only at a real end, never after a short form like "vs.", "e.g." or an initial, or before a small letter or digit, so a dropped middle can't join two kept pieces into a wrong pair ("1.2 kg vs. 12 hours"); "vs.", "versus" and "compared to" join two parts that each must stand alone in a result. A negated sentence ("is not waterproof") stands when a result negates the same word; a result clause sharing only the name no longer reads as the opposite. A comparison's difference ("$300 more", "15 g lighter") passes when two result numbers with the same currency sign or unit differ by exactly it. Guard: `test/aiw320.test.js :: a sentence is never cut at 'vs.'` `test/aiw320.test.js :: a dropped middle never joins the pieces around it` `test/aiw320.test.js :: 'not waterproof' that a result says is shown` `test/aiw320.test.js :: a comparison's difference of two results' numbers` Task 323: "lighter at 1.2 kg compared to 1.3 kg, and 15 hours versus 12 hours" is kept (a comparing word like "lighter" ties nothing, the unit does; decimals match; the two numbers around vs/compared to must share a unit), and "15 grams" counts as "g". Guard: `test/aiw320.test.js :: task 323: a right comparison across two results is kept, a wrong pairing is not` `test/aiw320.test.js :: task 323: a difference written with a long unit word ('15 grams') matches the results' 'g'`
- Own site first (report 1798134615025): when a top-3 result's domain is the searched name, the AI answer is told not to repeat that site's pitch and to add what other pages say. Guard: `test/aiwown.test.js :: own site first: the model is told not to repeat its pitch` `test/aiwown.test.js :: other searches and follow-ups are unchanged`
- Gap: none

### 9. Local answers (math, units, cooking, tip, dates, patterns)
- Does: answered on the page with no network. A search that names one day ("march 14", "2027-06-09", "when is easter", "thanksgiving 2027 date") gets the date card (weekday, day of the year, how far away; no year = the nearest one); every date card (that day, days until/since, N days from today, today) has a small month calendar right of its text: the day marked, today ringed, the days between tinted when today is in those 6 weeks (task 324).
- Always true: look-alikes get nothing (checksums); same input, same answer; a month or a year alone, or a holiday's bare name, gets no date card or calendar; the calendar is always 6 weeks (one height) and drawn once with the card.
- Where: `files/answers/01-math.js :: ` `files/answers/02-units.js :: ` `files/answers/03-dates.js :: ` `files/answers/04-patterns.js :: ` `files/answers/10-expect.js :: ` `files/core.js :: ` `files/page/09c-card.js :: calBody`
- Guard: `test/answers.test.js :: math` `test/answers.test.js :: patterns with checksums` `test/page.test.js :: date card: a month calendar with the day marked; a month-only search draws none`
- Gap: none

### 10. Converter and currency
- Does: units, temperature, time zones and currency (ECB reference rates, with history). Task 331: also energy, power, pressure, force, frequency, angle, fuel economy (mpg <-> L/100 km), data rate, electric, light and radiation units; fun units with no amount meaning one ("marathon in km", "olympic pool in liters", "a dozen" = 12); oven gas marks, ISO/US paper sizes and tire sizes worked out from their definitions (a plain answer card); any currency ExchangeRate-API's open daily rates have (open.er-api.com, no key, fetched by the server after its own next-update time, fxo.json), named "ExchangeRate-API" on the card; the ECB stays the source when it has both currencies.
- Always true: no rates, no currency answer; the other source's rates over 3 days old = no answer; the card is flat with a big value; every unit factor is a definition, no fact table; a bare unit or count word alone ("score", "dozen roses", "a4 paper") gets nothing.
- Where: `files/server/03-data.js :: fxRefresh` `files/server/03-data.js :: fxoRefresh` `files/page/09d-convert.js :: ` `files/answers/05-currency-time.js :: ` `files/answers/02-units.js :: ovenGas`
- Guard: `test/cv.test.js :: currency names, ECB source, pickers` `test/cv.test.js :: fx history` `test/units-more.test.js :: units: energy, fuel, pressure, power, angle and data-rate families` `test/units-more.test.js :: units: fun units and counts, with no amount meaning one` `test/units-more.test.js :: units: gas marks, paper sizes and tire sizes` `test/units-more.test.js :: units: every converter key leads back to its own unit (the card redoes the sum with it)` `test/units-more.test.js :: units: ordinary searches get no new box` `test/units-more.test.js :: currency: codes the ECB lacks come from ExchangeRate-API's rates, the ECB stays first` `test/units-more.test.js :: server: ExchangeRate-API rates: shape check, asked again only after its next update, kept on failure`
- Gap: none

### 11. Weather, stocks, sports, dictionary, package, flight, food cards
- Does: each is a flat card from one public source: GeoNames + weather, Yahoo chart, ESPN, REST dictionary, registries, a flight provider. Task 332: food calories and nutrients ("calories in a banana", "protein in chicken breast", "banana vs apple calories") from USDA FoodData Central (SR Legacy, DEMO_KEY), in the plain answer card with USDA named; a food comparison is per 100 g.
- Always true: shown only when the search asks for it (dictionary: only about the word); never a pre-market price as previous close; no flight key = nothing is asked of the provider; food: only an exact generic raw food (another food named after it, a dish, brand or dried/canned/cooked form gets nothing), USDA down, refusing or over its 10 an hour / 50 a day = no box, only the food words go out, no nutrient table in the code.
- Where: `files/server/05-wx.js :: ` `files/server/05-stk.js :: ` `files/server/05-sports.js :: ` `files/server/05-dict.js :: ` `files/server/05-pkg.js :: ` `files/server/05-flt.js :: ` `files/server/05-food.js :: ` `files/page/09e-dict.js :: ` `files/page/09g-weather.js :: ` `files/page/09h-stock.js :: ` `files/page/09i-sports.js :: ` `files/page/09j-package.js :: ` `files/page/09k-flight.js :: ` `files/answers/07-cards.js :: ` `files/answers/11-live.js :: `
- Guard: `test/wx.test.js :: wx card data` `test/stk.test.js :: stk card data` `test/server.test.js :: sports: team names from ESPN` `test/dict.test.js :: dict query` `test/pkg.test.js :: package searches` `test/flt.test.js :: no key: nothing is asked of the provider` `test/food.test.js :: food searches` `test/food.test.js :: USDA rows -> the exact generic food only` `test/food.test.js :: the three searches` `test/food.test.js :: source down, refused or no exact food = no box`
- Gap: none

### 11a. Every top-box type: when it shows and whether it is useful (task 240)
- Does: one list of every type that can fill the top box (fact cards per kind, picture, compare, weather, stocks, sports, currency, units, calculator, dates, time, flights, dictionary, recipes, tracking, packages, business, chance, patterns, the AI answer); each has 8+ searches where it must show and 12+ look-alikes; one gate, cardUseful, decides before paint whether a card is worth the box (about the search, 3+ facts, no empty/cut/repeated values, units, fresh data, agrees with the results), else the AI answer has it.
- Always true: the types the words decide pass every row in bun; the others run on the PC's exam (probe.m165 + its own `cx` entry on the stats topic); a type with a wrong show is off until its rows pass.
- Where: `files/answers/13-snip.js :: cardUseful` `files/answers/13-snip.js :: snipWord` `files/answers/13-snip.js :: wxQuery` `files/server/21d-exam.js :: cxLive` `files/server/21d-exam.js :: cxPost` `files/server/21b-card.js :: smCard`
- Guard: `test/snip.test.js :: snip list` `test/snip.test.js :: snip rows: every type the words decide` `test/snip.test.js :: cardUseful about`
- Gap: none

### 11c2. Weak top-box types cut, the AI answers instead (task 241)
- Does: the types the v488 card exam (580 rows) found useful on under 60% of their must-show rows, or no better than the AI answer for a quick look (place, company, show, song, album, book, software, medication, product, business, package, paper, picture, compare, flights) are never drawn: the AI answer keeps the box; repo cards keep a dotted version number; the exam reads versions and course data the way the page does.
- Always true: a cut type's card is never shown (cardUseful / cardGood "cut <type>") and has no exam rows; kept types still show.
- Where: `files/answers/08-kp-glance.js :: SNIP_CUT` `files/answers/13-snip.js :: cardUseful` `files/server/21b-card.js :: smCard` `files/server/21d-exam.js :: CX_DATA`
- Guard: `test/snip-cut.test.js :: cut types` `test/snip-cut.test.js :: the wrong show` `test/snip-cut.test.js :: exam: versions and course`
- Gap: none

### 11d. More date answers: week and workdays, holidays, sun, moon, on this day (task 335)
- Does: computed on the page in the plain answer card: "week number" (ISO), "workdays between jan 1 and mar 1" (Mon-Fri, end day not counted), "is 2028 a leap year", "days in february 2028", "jan 1 + 45 days", "zodiac sign march 3" (from the sun's position), "chinese zodiac 1990", "today in hebrew calendar", and the days other calendars set: "ramadan 2027", "lunar new year 2027", Eids, Rosh Hashanah, Yom Kippur, Passover, Hanukkah (the browser's Intl calendars), "diwali 2027" (sun and moon positions). Looked up live when searched, source named in the card's head: "sunrise sunset london" / "day length" (Open-Meteo; no place = the browser's time zone city), "moon phase today", "next full moon", "next solar eclipse" (U.S. Naval Observatory), "public holidays germany 2027" (Nager.Date, nationwide ones), "today in history", "what happened on july 20 1969", "who was born today" (Wikipedia's on-this-day feed).
- Always true: no fact tables in the code; source down or nothing found = no box; only the card's words (place, date, country and year, month and day) and the browser's day and time zone go out; a bare topic word ("ramadan", "sunset boulevard", "zodiac killer", "full moon") gets no new box.
- Where: `files/answers/12b-cal.js :: calLocal` `files/answers/12b-cal.js :: calQuery` `files/answers/12b-cal.js :: calAnswer` `files/answers/12b-cal.js :: diwali` `files/server/05-cal.js :: calFor` `files/page/09n-place.js :: ansPass`
- Guard: `test/cal.test.js :: computed date answers` `test/cal.test.js :: ordinary searches get no new box` `test/cal.test.js :: live date answers: the right facts` `test/cal.test.js :: live date answers: source down`
- Gap: none

### 11b. Coin flip, dice and random number card
- Does: "flip a coin", "roll a die", "roll 2d6", "random number between 1 and 50" give a flat card at the top with the result and an again button; no AI, nothing else shown.
- Always true: exact wording only (never a topic word alone); the result is drawn once per search with crypto random and kept, "again" changes only the text inside (the card keeps its size).
- Where: `files/answers/12-chance.js :: chance` `files/page/09p-chance.js :: chRoll`
- Guard: `test/answers.test.js :: chance: coin, dice and random number intents` `test/page.test.js :: chance card`
- Gap: none

### 11c. Timer, stopwatch, countdown and metronome card (task 333)
- Does: "timer 5 minutes", "stopwatch", "countdown to jan 1", "metronome 120" give a flat card at the top in the chance card's look: the time or tempo in value size, its pill buttons (Start/Pause/Resume, Reset; metronome slower/faster) at the right, one line under it; the timer beeps at the end and the metronome clicks each beat (Web Audio, started by the Start tap); the countdown ticks to that day's local midnight. No AI, nothing sent anywhere.
- Always true: exact wording only (a topic like "kitchen timer", "the final countdown", "metronome app" gets nothing); the card keeps its size while it runs; a card that left the page stops its clock and sound.
- Where: `files/answers/14-timers.js :: timers` `files/page/09r-timers.js :: tmBody`
- Guard: `test/answers.test.js :: timers: timer, stopwatch, countdown and metronome intents` `test/page.test.js :: timers card` `test/snip.test.js :: snip rows: every type the words decide`
- Gap: none

### 11e. More calculator words: bases, roman numerals, primes, statistics, constants, geometry, loans, BMI (task 336)
- Does: "255 in hex", "1994 in roman numerals", "123 in words", "is 97 prime", "prime factors of 360", "gcd of 12 and 18", "10 choose 3", "average of 4 8 15", "area of a circle radius 5", "mortgage 300000 at 6.5% 30 years", "bmi 70kg 175cm", "5k in 25 minutes pace", "due date lmp oct 1 2026" are worked out on the page from the search's own numbers and shown in the calculator card (value, how it was worked out under it). "speed of light", "planck constant" and other physical constants show NIST's CODATA value, looked up live by the server (only NIST's one listing file is asked for, nothing of the search), the card naming NIST; NIST down = no box.
- Always true: exact wording only ("prime video", "mean girls", "roman empire", "mortgage rates", "bmi calculator", "life of pi" get nothing); no constant's value is stored in the code (only the words people type for NIST's name of it).
- Where: `files/answers/12c-calc.js :: moreCalc` `files/answers/12c-calc.js :: cstAnswer` `files/server/05-cst.js :: cstFor`
- Guard: `test/calc336.test.js :: calculator words: the examples give the right answer` `test/calc336.test.js :: calculator words: ordinary searches get no new box` `test/calc336.test.js :: constants: NIST's value, named, and nothing of the search goes out`
- Gap: none

### 11f. Developer tools: random values, hashes, encodings, lorem ipsum, unix time, chmod, cron, subnets, CSS sizes, screens, colors, resistors (task 337)
- Does: "random password 16", "random color", "random string", "random date" (crypto random, a new one each search), "md5 hello", "sha256 text" (also SHA-1, SHA-512), "base64 encode hello", "url encode a b", "html entities for &", "rot13 hello", "morse code sos", "hello in binary", "nato alphabet", "ascii for A", "lorem ipsum 3 paragraphs" (the first sentence shown, tap copies all), "unix timestamp 1700000000", "epoch now", "chmod 755", "cron 0 5 * * 1" (meaning and next run), "10.0.0.0/8", "subnet mask 255.255.255.0", "16px in em", "1920x1080 aspect ratio", "ppi of 27 inch 4k", "rgb(255,0,0)", "hsl(100 10% 10%)", "color red", "#f00 to cmyk", "resistor color code brown black red" are worked out on the page from the search itself and shown in the existing answer card (value, detail under it, tap to copy; colors with their swatch). Nothing is asked of any server.
- Always true: exact wording only ("md5 vs sha256", "binary options", "ascii art", "lorem ipsum", "nato summit", "ukraine in nato", "strong password", "resistor color code" get nothing); a CSS color name is read by the browser's own canvas, no color list in the code; only private, loopback and other special ranges are named on a subnet; a number with two dots is never a sum ("10.0.0.0/8" was 1000 ÷ 8).
- Where: `files/answers/12d-dev.js :: devTools` `files/answers/01-math.js :: NOT_MATH`
- Guard: `test/dev337.test.js :: dev tools: the examples give the right answer` `test/dev337.test.js :: dev tools: random values are crypto random, the right shape, new each search` `test/dev337.test.js :: dev tools: a CSS color name is read by the browser itself (no list in the code)` `test/dev337.test.js :: dev tools: ordinary searches get no new box`
- Gap: Pantone colors and a passphrase (both need a stored list) are not built; "color red" shows nothing outside a browser.

### 12. Glance card, knowledge, release cycles, CMU, film and recipe facts
- Does: (task 241: the kinds cut in 11c2 never get a card, the AI answers) a top result that is a repo, package, paper, film, recipe, product or entity gets a card from Wikidata/Wikipedia, endoflife.date, CMU courses or the page itself; film, show and album whose pictures passed the PC's picture probe (m175) get the picture card with its sheet (task 175); every other wiki kind is one facts look, with or without its picture: name 21 px, what it is, the kind's buttons, then up to 4 facts always showing in an aligned list, no sheet (task 221), the same for data that lands after the results are drawn (it takes the room already there) and for a field question the fact answer has no answer to (task 228).
- Always true: Wikidata is sent only the subject; the current preferred claim wins; missing data = no card. Task 334 fact answers ("capital of peru", "president of france", "area of texas", "country code germany", "dial code 44", "airport code jfk", "element 26", "symbol for gold", "molar mass of h2so4", "mass of jupiter", "distance earth to mars", "moons of saturn"): looked up live when searched at Wikidata (current claims only; the item named exactly so that holds the fact, and not when the name means something else first), PubChem (molar mass) or NASA's moons page; the card names its source; source down = no box; no fact tables in the code; "periodic table" gets no box (Alex 2026-12-30: the results lead there). A name Wikidata keeps only for all languages ("mul") is found, in the fact answers and in this card's facts and cast. "balance h2+o2=h2o" is solved locally (one whole-number solution or no box).
- Where: `files/server/03-data.js :: wdOne` `files/server/03-data.js :: wdRev` `files/server/03-data.js :: pubchemFor` `files/server/03-data.js :: nasaMoons` `files/answers/01-math.js :: balance` `files/server/03-data.js :: kpInfobox` `files/server/03-data.js :: cmuFor` `files/server/03-data.js :: eolFor` `files/page/09f-recipe.js :: ` `files/answers/06-facts.js :: ` `files/answers/08-kp-glance.js :: ` `files/server/21d-exam.js :: CX_SET` `files/server/24-pics.js :: pcOn` `files/page/09q-pic.js :: picCard` `files/page/09q-pic.js :: factCard` `files/server/21e-examrec.js :: `
- Guard: `test/server.test.js :: knowledge panel data` `test/pic.test.js :: probe m175` `test/page.test.js :: page: task 175 / task 241: the picture card is cut` `test/page.test.js :: page: task 221 one facts look` `test/page.test.js :: page: task 228 facts card is the same for early and late data` `test/server.test.js :: CMU course data` `test/server.test.js :: glance: repo/package/paper` `test/film.test.js :: film ratings` `test/rcp.test.js :: recipe rows` `test/price249.test.js :: product card shows the shops' price only for the same product` `test/facts334.test.js :: every example search answers from its named source` `test/facts334.test.js :: balancing an equation is math done here` `test/facts334.test.js :: ordinary searches get no new box` `test/facts334.test.js :: source down = no box` `test/facts334.test.js :: a name Wikidata holds only for all languages (mul) is found in the older cards too`
- Gap: none

### 13. Meaning switcher
- Does: a row at the top of every tab to switch between meanings of an ambiguous search; each pill shows only its own results (every tab, every endless-scroll page), and a last "Other" pill holds what fits none of them.
- Always true: items are named exactly the search and have an English Wikipedia article; after a tap the same row stays; pills ordered by share of the plain name's results on Web, Images and Videos (the other tabs asked once per name, so the order holds), the default is never Other, Other shows only when it holds something; a filter never empties a page; in the card vote a country and its own main island count as one meaning.
- Where: `files/page/04-early.js :: ` `files/answers/09-meaning.js :: meanOther` `files/server/21d-means.js :: MN_Q` `files/server/08-vision.js :: meanPlace` `files/server/11-rank.js :: meanPillOf` `files/server/11-rank.js :: meanSide` `files/server/03-data.js :: islandOf` `files/answers/09-meaning.js :: meanLead`
- Guard: `test/page.test.js :: meaning switcher at the top on every tab` `test/server.test.js :: meaning switcher data` `test/means.test.js :: m158` `test/means.test.js :: task 158: on the 6 labelled names` `test/means.test.js :: task 158: a tapped pill filters on every tab` `test/means.test.js :: task 218: the default pill is the meaning with the most labelled results` `test/island.test.js :: task 227: a country's own main island` `test/island.test.js :: task 227: in the card vote a country` `test/page.test.js :: page: task 227 iceland's country card shows`
- Gap: none

## Tabs

### 14. Images
- Does: Images tab hides AI-image sites (laylavish list), folds pictures with none of the search, opens a preview, uses thumbnails.
- Always true: the AI list is downloaded again only when changed; a failed thumbnail download is not kept; tiles show a loading frame.
- Where: `files/page/03-images.js :: ` `files/server/17-thumbs.js :: ` `files/server/03-data.js :: aiRefresh`
- Guard: `test/thumbs.test.js :: a failed download is not kept` `test/server.test.js :: AI-image list`
- Columns (task 304): one source for how many columns, the grid's own CSS (`files/custom.css :: container: ct-img / inline-size`, --ct-cols by the list's width: 2 up to 520 px, then 3/4/5/6); degoog's grid reads it (`files/inline.js :: colsFromCss`) and the loading tiles carry 6 columns that the same rules hide, so tiles and pictures never differ, also after a wide or hidden start. Guard: `test/imgcols.test.js :: Images: the loading tiles have the pictures' columns`
- Send arrow (task 306): `button.ct-aiw-go` looks 32 px but takes taps over 44 x 44 px (a `::before` out to the field's right, top and bottom edges, into the gap before it; never over the text field); the AI box and the facts box's follow-up field share it. Guard: `test/aiwgo.test.js`
- Browser tests find Chrome (task 336.1): `test/findchrome.js` looks at CT_CHROME, the Linux paths, then Playwright's own `chromium_headless_shell-*` (ms-playwright), so aiwgo and imgcols run on the Windows PC. Guard: `test/findchrome.test.js`
- Gap: the Images tab hiding AI-image sites on the page (recorded-search test removed)

### 15. Videos, News, Science, Forums
- Does: Videos holds only videos with channel and age; News draws Top stories; Science shows journal/year/citations; Forums keep Google's order; forum rows end with "· 84 replies" (engine text, or the site's API after the rows are drawn).
- Always true: a broken engine answer leaves the engine as it was; channels never use the search itself; Forums never fold unrelated threads.
- Where: `files/server/18-meta.js :: ` `files/server/02-net.js :: net` `files/server/23-cc.js :: ccFor`
- Guard: `test/meta.test.js :: Videos holds only videos` `test/server.test.js :: video channels ride with the results` `test/page.test.js :: Forums never folds unrelated threads` `test/meta.test.js :: reply counts`
- Gap: News Top stories only for news-like results (recorded-search test removed)

## Result menu

### 16. Quick view and archived copy
- Does: tap "Quick view" to read a result under it; "Open archived copy" looks up archives.
- Always true: asked only on your tap; quick view never fetches this server; JS-only pages give nothing; a tap opens/closes it.
- The AI's page read (task 327) uses the same reader, deeper: a paragraph ends at </p> or the next block tag (pages that never close <p>), and for the AI only: tables one row per line, the page text next to a Product/FAQ block, a first <article> under 500 characters giving way to <main> or the page, and a page whose HTML gives under 500 characters adds the sentences in its embedded JSON (script-built pages). Quick view itself still shows paragraphs only.
- Where: `files/server/04-pages.js :: `
- Guard: `test/server.test.js :: quick view: never fetches this server` `test/server.test.js :: archived copy` `test/qv327.test.js :: a page whose <p> are never closed (pcmag) is read paragraph by paragraph, in Quick view too` `test/qv327.test.js :: a spec table page (gsmarena) gives the AI one line per row; Quick view still shows no table` `test/qv327.test.js :: a script-built page (rtings' data-props) gives the AI its sentences; Quick view keeps it a link` `test/qv327.test.js :: through the reader: the table reaches the AI's read; blocked and private pages stay unread`
- Gap: quick view opening and closing on tap (recorded-search test removed)

### 17. Blocked sites
- Does: a site that answers with a refusal or robot check is skipped and the other results are read.
- Always true: never fights a block; a host is skipped for the median gap between its blocks and forgotten on an answer; kept in memory only.
- Where: `files/server/04-pages.js :: ROBOT_T`
- Guard: `test/blocked.test.js :: refusals and robot checks` `test/blocked.test.js :: a host is skipped for the median gap`
- Gap: none

## Learning and privacy

### 18. Personalized results (default OFF)
- Does: one Settings switch; on, this server keeps your searches and opens and learns order, typo words and layout.
- Always true: default is off; off keeps nothing and deletes everything it fed; nothing leaves the server except counts; never crosses tiers.
- Where: `files/server/10-pers.js :: ` `files/server/10-pers-record.js :: recSearch` `files/server/12-routes.js :: key: "personal"`
- Guard: `test/server.test.js :: M1: Personalized results recorder` `test/server.test.js :: M3: personalized order learns` `test/server.test.js :: M8: each rule proves itself`
- Gap: none

### 19. Browser history import and Delete all
- Does: Settings page imports Chrome/Firefox/Safari/Takeout search history and deletes everything kept.
- Always true: only search to page pairs kept; re-import adds nothing; Delete all leaves no learn file; disabled when Personalized is off.
- Where: `files/server/10-hist.js :: `
- Guard: `test/server.test.js :: M5: browser history import` `test/server.test.js :: B3 + B11`
- Gap: none

### 20. Unsolved-search learning (layout)
- Does: learns which box solves which kind of need; keyed by needs profile, never by sites or viewpoints.
- Always true: layout only; needs Personalized on.
- Where: `files/server/10-needs.js :: `
- Guard: `test/server.test.js :: M5: a same-need search right after leaves the first unsolved`
- Gap: none

## Reports and self-checks

### 20b. Result types gallery (task 147)
- Does: Settings > Result types opens a page showing every kind the Web tab draws (folds, sitelinks, boxes, rows, AI answer, cards, At a glance) with made-up results, each inside a results page and alone at the same size.
- Always true: it is degoog's real page and our real page code (only the searches and plugin answers are samples); nothing is searched, sent or kept (storage writes stay in the page); every kind shows whatever the Settings switches say.
- Where: `files/demo.js :: ` `files/server/22-demo.js :: galleryPage` `files/inline.js :: demoGate`
- Guard: `test/gallery.test.js :: is drawn from its sample pack` `test/gallery.test.js :: the page lists every sample pack`
- Gap: none

### 21. Flags (what's wrong with these results?)
- Does: the ⚑ sends a report with the screen as text and a drawn picture; a "fixed" note shows once when degoog is next opened.
- Always true: no count and no send link; a report is sent at once and survives a restart (outbox); a fixed note is told once, wherever opened first; signed feed posts verify.
- Where: `files/page/06-flag.js :: ` `files/server/09a-flags.js :: ` `files/server/09b-shots.js :: `
- Guard: `test/flag.test.js :: flag: ⚑ box saves` `test/flag.test.js :: flag: sent as soon as` `test/flag.test.js :: a fixed report is told once` `test/feedsig.test.js :: feed: a signed post verifies`
- Gap: none

### 22. Speed and loading skeletons
- Does: results go out when the reranker is done, not when slow cards are; skeletons have the shape of what will come.
- Always true: results wait at most 600 ms for the reranker's scores (task 312; cards and meanings keep 1.6 s), none once its median run is over that; page assets are cached.
- Where: `files/server/10-needs.js :: ` `files/page/11-init.js :: `
- Guard: `test/speed.test.js :: speed: results go out when the reranker is done` `test/speed.test.js :: speed: a late ranking holds the results at most 600 ms` `test/server.test.js :: task 76: spd.pred`
- Gap: none

### 23. ct-vision (PC GPU): reranker and meaning vectors
- Does: the PC's ct-vision service ranks and embeds (task 278: the picture check and the chat models are gone, CUTS.md); the plugin falls back when it is down.
- Always true: down means no result change, retried next time.
- Where: `files/server/08-vision.js :: ` `files/vision/app.py :: `
- Guard: `test/basalt.test.js :: the PC watcher runs one Basalt on 127.0.0.1` `test/server.test.js :: the AI falls back to ct-vision`
- The 35B's pack (task 338): Basalt runs svpak's Qwen4-35B-A3B-Uncensored-STQ-3.000bpw-16GB.basalt (pinned d224cd61, sha256 checked; API name stays qwen4); stq3.basalt stays on disk and starts instead (logged in basalt.txt) when the new file is missing or failed to load. A watcher that adopts a running Basalt whose config differs (running.json) restarts it once, when no answer is in flight and no game holds the card. Task 344: running.json counts only for the Basalt whose start (/v1/status "started", basaltunning-at.txt) the launching watcher recorded, so one relaunched by older code is restarted too; a loaded file (the engine's --model) that differs from degoog.json is a job.lanes line on the status feed; an install writes the new watcher.ps1 before the installer runs. `autoupdate-job.ps1 :: ModelRule` `autoupdate-job.ps1 :: Basalt-Mismatch` `test/basalt.test.js :: task 338` `test/basalt.test.js :: task 344`
- Gap: none

### 24. Engine health, probes and the self-check
- Does: counts which engines answered, probes and measures on your PC, and the self-check asks every bridge route; once, the 51 switched-off trial engines of task 126 are uninstalled (m178, task 178); on 100 public exam searches the probe counts how much of Startpage's top 10 Bing also lists and which country and language each engine returns (m179, task 212).
- Always true: every self-check search is in ctcheck.js; probe counters survive a restart; probes are never recorded or personalized; an engine that times out while degoog's searx runner is still being sent a page never takes degoog down (task 292: it died with EPIPE about 44 s after every restart).
- Where: `files/inline.js :: runner pipe: patched` `files/server/16-probe.js :: ` `files/server/15-rk.js :: ` `files/ctcheck.js :: ` `files/server/14-etrial.js :: _setEtrDegoog` `files/server/14b-egone.js :: egRun` `files/server/21f-engsplit.js :: esRun` `files/server/12-feed.js :: `
- Guard: `test/probe.test.js :: every self-check search is still in ctcheck.js` `test/rk.test.js :: rk: counters saved` `test/rk.test.js :: rk task 248: which box hid a lost target, and the site-lift counter` `test/ctcheck.test.js :: every bridge route it asks exists` `test/server.test.js :: engine health counts` `test/ctcheck_vision.test.js :: self-check waits for ct-vision to become ready, then checks once` `test/rankprio.test.js :: Web's /rank goes first in ct-vision's reranker queue` `test/egone.test.js :: probe m178` `test/engsplit.test.js :: probe m179` `test/epipe.test.js :: task 292: an engine timeout that kills degoog's runner mid-write`
- Gap: none

## Build and process

### 25. Build output and page script
- Does: build.py joins the modules into index.js and ct-page.js and minifies.
- Always true: the minified page script keeps the version header and parses; custom.css rules and strings kept.
- Where: `files/index.js :: ` `files/ct-page.min.js :: ` `files/inline.js :: ` `files/custom.css :: `
- Guard: `test/min.test.js :: min page script` `test/min.test.js :: min custom css`
- Gap: none

### 26. The task runner, releases and the PC job
- Does: one script on the PC runs every task chat and records how it ended; GitHub tests, numbers and merges; the PC job installs and wakes; `add` refuses an "add: " task whose title matches an entry here or in CUTS.md (plain word weights, up to 3 entries shown) unless its `fits:` line names the entry and what is new, or Alex bringing a cut one back (task 310). How: DG.md.
- Always true: every task ends with a visible outcome; a chat's "done" counts only after GitHub's check; after a limit the work goes on by itself; private report text never leaves the PC; a failed or stopped task gets exactly one repair by itself, a finished task's place-naming follow-ups are queued once (never a follow-up's own), and what starts by itself stays within the other tasks' cost of the same 7 days.
- Where: `../runner.js :: loop` `../runner.js :: status` `../runner.js :: fitRefusal` `../autoupdate-job.ps1 :: Start-Runner` `files/server/09c-pcwake.js :: ` `files/podman-start.ps1 :: ` (patch_installer.py copies it into ../install.ps1; the sign-in start: a podman machine start that hangs is stopped after 3 min and tried again, task 341)
- Guard: `test/runner.test.js :: ` `test/runner.test.js :: status tells a chat when another dg chat wrote` `test/runner.test.js :: task 310: an add task degoog has or has cut is refused with its entries, and goes in with a fits line` `test/leftovers.test.js :: ` `test/runner.test.js :: the weekly guard stops new starts by itself` `test/pcjob.test.js :: every read of main has three routes` `test/pcjob.test.js :: no install while a pause guards a task` `test/clip.test.js :: Set-Clipboard` `test/podmanstart.test.js :: a podman machine start that hangs is stopped and tried again`
- Guard: `test/picskip.test.js :: task 343: a change to a card's style runs the picture check` `test/picskip.test.js :: task 343: a change to the page code runs the picture check` `test/picskip.test.js :: task 343: a change to server-shared answer code a card is drawn from runs the picture check` `test/picskip.test.js :: task 343: a change to the PC job only (or to nothing) skips every picture check, saying why` `test/picskip.test.js :: task 343: two releases that add to FEATURES.md at the same place join without a clash` `test/runner.test.js :: task 343: a refusal that only says main moved meanwhile is paperwork` (the release check skips a picture check whose files, as run.cjs itself reads them, are all as on main, and says why; FEATURES.md and CUTS.md join by union; a refusal for main moving is checked again by itself)
- Gap: none

### 27. One palette for every control (task 233)
- Does: the search bar, tabs, pills, chips, buttons, inputs and card fills all take their fill and border from one blue-tinted palette in custom.css; no neutral gray.
- Always true: every fill and border colour in custom.css has some blue in it (saturation 0.2 or more); only black shadows and white ink are exempt.
- Where: `files/custom.css :: --search-bar-bg`
- Guard: `test/colors.test.js :: muted text and icon colours are tinted too, not gray` `test/colors.test.js :: no control, fill or border keeps an odd gray` `test/colors.test.js :: the search bar and pills use the palette's tokens`
- Guard: `test/textboxes1798504553398.test.js :: flag text box and AI follow-up box share ring, page colour and focus`
- Gap: none

### 28. A fresh browser shows results at once (task 290.1)
- Does: the one-time "DuckDuckGo on" step closes degoog's saved settings after use and creates none in a browser that has none, so degoog's own open is never blocked for 30 s.
- Always true: that step leaves no IndexedDB connection open.
- Where: `files/page/11-init.js :: DuckDuckGo on, once`
- Guard: `test/ddgidb.test.js :: task 290.1: DuckDuckGo-once closes degoog's database after use` `test/ddgidb.test.js :: task 290.1: DuckDuckGo-once creates no empty database in a fresh browser`
- Gap: none

### 29. His own chat app on the PC's model (Open WebUI, task 313)
- Does: the installer (run by the PC job at each release) sets up Open WebUI (a pinned release, data in volume ct-chat-data) on the 35B through Basalt's API, served on the tailnet only at https://<the PC's tailnet name>:8445 (installable on iPhone, Mac and PC browsers). The model searches the web through degoog's /owui route when it needs to (degoog's results in SearXNG's shape; a probe search: never recorded, no AI box answer of its own), saves and recalls memories across chats with Open WebUI's own tools, and runs Python in his browser (pyodide) so sums are calculated. Sign-in stays on; the first visit makes his account.
- Always true: listens on 127.0.0.1:3020 only; nothing goes to a hosted AI or phones home (Ollama, update checks, community sharing, tether, model downloads and telemetry off); the Basalt key goes in by a file deleted at once, never on a command line or in a log; no account or password is made for him.
- Where: `files/server/11-aiw.js :: owuiSearch` `files/server/12-routes.js :: path: "/owui"` `files/chatapp.ps1 :: function Sync-ChatApp` (patch_installer.py copies it into ../install.ps1)
- Guard: `test/chatapp.test.js :: task 313: the chat app's search gets degoog's results in SearXNG's shape, degoog's order kept` `test/chatapp.test.js :: task 313: the installer sets up Open WebUI pinned, on 127.0.0.1 and the tailnet only, on our model and search` `test/chatapp.test.js :: task 313: nothing phones home, sign-in stays his, the key never shows`
- Two ways to ask (task 316): the model list offers "Qwen" (thinking off, as the AI box) and "Qwen Thinking" (task 338's name: "Thinks first, then answers: for maths, logic and code."; an entry still named "Qwen, think harder" is renamed once, a name he gave it stays; `test/chatapp.test.js :: task 338`) (the same loaded model, Basalt reasoning_effort low, max 16000 tokens, temperature 1.0 / top_p 0.95 / top_k 20; Open WebUI shows a Thought block). Measured on 64 made-up questions with known answers: off 55 right in 160 s, low 64 in 107 s, high 64 in 156 s. The installer adds the two model rows to Open WebUI's database once his account exists, never touching a row that is there. `files/chatapp.ps1 :: function Sync-ChatModels` `test/chatapp.test.js :: task 316`
- Gap: settings set here seed only its first start (Open WebUI keeps its own config after that); a later change of them needs the volume's config or his admin page.

### 30. A coding agent on the PC's model (OpenCode, task 317)
- Does: the OpenCode v2.7.0 desktop app (Start > OpenCode, pick a folder, type) runs on the 35B through Basalt; `setup.ps1` installs the pinned, checksum-checked release for his user and writes the config (task 317.9). The Mac uses the same app and config over the tailnet. Thinking is on high for it only.
- Always true: only the Basalt provider, no sharing, no self-update, no opencode.ai model list (user switches), one Start entry, no desktop icon, nothing at sign-in; it asks before every edit, command and file outside the project; the key is read from a file and never printed or committed; context 65536 = the watcher's Basalt.
- Where: `../opencode/opencode.json :: ` `../opencode/START.md :: ` `../opencode/setup.ps1 :: $Sha256`
- Guard: `test/opencode317.test.js :: task 317: OpenCode uses only Basalt, shares nothing, never updates itself` `test/opencode317.test.js :: task 317: it asks before edits, commands and files outside the project` `test/opencode317.test.js :: task 317: the key is read from a file, never written in the config` `test/opencode317.test.js :: task 317: context equals the watcher's Basalt, thinking is on high for the agent only` `test/opencode3179.test.js :: task 317.9: the desktop app is pinned to v2.7.0 with its SHA-256 checked` `test/opencode3179.test.js :: task 317.9: the app gets the Basalt config with the key read from Basalt's file` `test/opencode3179.test.js :: task 317.9: no self-update, no opencode.ai model list, no free hosted models` `test/opencode3179.test.js :: task 317.9: one way in: Start > OpenCode, no desktop icon, nothing at sign-in, no terminal launcher` `test/opencode3179.test.js :: task 317.91: the thinking level shown (high) is the one sent; only Basalt-proven levels are offered` `test/opencode3179.test.js :: task 317.91: setup makes Projects, removes only an empty Default Project in OneDrive/iCloud Documents, names a non-empty one` `test/opencode3179.test.js :: task 317.91: the thinking level shown (high) is the one sent; only Basalt-proven levels are offered` `test/opencode3179.test.js :: task 317.91: setup makes Projects, removes only an empty Default Project in OneDrive/iCloud Documents, names a non-empty one`
- Bench (queue/found/317.md): 12 small made-up jobs, 12/12 on high and on low, about 10 s each, 9-11k tokens of context; small jobs only.
- Proof (317.9): opened from Start, it fixed a failing test in a made-up project on Basalt; during the session it connected only to 127.0.0.1 (Basalt 18095, its own server, a local Ollama probe).
- Gap: only small single-purpose jobs were measured; a long multi-file session is untested; the PC install is by hand (`setup.ps1`), not by install.ps1.
