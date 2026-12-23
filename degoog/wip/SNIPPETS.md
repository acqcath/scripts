# SNIPPETS.md: top box (snippet) design spec, word for word

Moved here 2026-12-05 from Alex's private claude.ai page "degoog snippet design spec" so any Claude account can read it.
This file is now the only copy that counts. Every snippet/top-box/folding decision Alex makes goes here word for word,
in the same turn, before anything else. Never summarize it into a handoff: point to this file.

## Read this first
How to use this page: build exactly what it shows. Section C/D/E of the 2026-12-05 chat are the newest decisions and win over the older design chat (GLANCE.md) where they differ. Values in mockups are made-up placeholders.

2026-12-05, later (Alex, word for word): "by the way stop tlelling me about stale deicisions and holding onto them. i gave u the formats and convos as inspiration. pretend that they were form somewhere else, let nothing persist too long. i need u to make use of imagination in order to truly better this into something useable"
=> Everything below is inspiration, not binding. Only what Alex approves in the current revision chat is decided.

2026-12-05 (Alex, word for word): "how about definitions  or anything related never appear anywhere unless i explicitly say definition or some equivalent thing or related thing"
=> Word cards, definition meaning-pills and anything dictionary-like (meaning, pronunciation, synonyms, spelling, etymology, acronym expansion) show only when the search itself asks for it ("define x", "x meaning", "what does x mean", "how to pronounce x", "synonym for x" or any equivalent). Detected by the model reading the search's wording, not a word list. Dictionary sites still appear as ordinary results when they rank; they're never boosted.

2026-12-07 18:2x UTC (Alex, word for word): "i thought dictionary shouldnt show up ever unless i do [a definition] search"
=> SUPERSEDES the fold for dictionary pages and the line above's "Dictionary sites still appear as ordinary results when they rank": dictionary/definition pages and anything dictionary-like (thesaurus, spelling, pronunciation, etymology, acronym pages; "x meaning"/"x synonym" related searches and "what does x mean?" questions) are DROPPED from every tab, box, card, the top box's inputs and the folded row unless the search asks for a definition or an equivalent ("define x", "x meaning", "what does x mean", "x synonym", "how to pronounce x", "how to spell x", "what does x stand for", "how do you say x"...). This rule beats "fold, never hide" (that one is for off-intent junk). Built v216 (NEXT task 17): core dictAsk/dictOff, one rule for server and page; the server drops them right after the engines answer (status `dict`: searches that lost one, pages dropped).

2026-12-05 (Alex, word for word): "how could filtering be helpful for searches. would it take extra time and would it be restrictive? im starting to think its not a bad idea" ... then: "yeah fold never hide"
=> Results filtering = fold, never hide. A result is folded only for not matching THIS search's intent (e.g. shopping pages on a how-to; dictionary pages are dropped instead, 2026-12-07 above), being junk (SEO filler, scraped copies, auto-generated listicles) or being a duplicate; never for its topic (anything relevant, NSFW included, still shows). Folded results leave the list and sit in one thin row at the end ("4 folded · off-topic, duplicates"); one tap restores them in place. Decided from the reranker scores already computed per search (no extra model pass, no added search time).

2026-12-05 (Alex, word for word): "no we're not doing 2. just do 1. but i was asking about where unrelated results appear i wasrevising that due ot inifinite scroll"
=> NOT doing meaning folding (tapping a meaning pill does not fold the other meanings' results under "other meanings (n)"). Only junk/off-intent/duplicate folding. Where the folded row sits with endless scroll: decided below.

2026-12-21 23:15 ET (Alex, word for word, control chat). On showing the old tab's results while a new tab loads: "i dont like this catch" => never: a tab switch never shows another tab's results. On pills: "could we just have a misc pill for results that dont fit, and could they also be ranked by popularity as well" => SUPERSEDES "a result about none of the meanings stays" (v377): those go in a last pill; the pills are ordered most popular first. On wrong results (random porn, reddit first, encyclopedias on shopping): "we need to do a thorough investigation into all of these and how they got in. then prevent anything like them or anything weirder or differnt from ahppening like them aver agian. i need my searchss to be  asbolutely steller"

2026-12-22 03:2x ET (Alex, word for word, control chat). Asked (1) may degoog say "no page shows exactly X, closest below", (2) may it remember opened pages, on the PC only, (3) may a failed search ask one extra engine: "1 nah just show them bruh. 2 no. 3 no"
=> When nothing fits exactly, the closest results are just shown, with no message or label. No remembering of opened pages. No extra engine for failed searches. Don't propose these again.

2026-12-22 picture card (Alex, word for word, control chat): on another degoog's film card "why are we so uncool"; "just take the nice sexy shit"; "u dont have to be unique bro."; places: "i just use apple map for mac"; going to sleep: "that shit better be doing shit while im asleep not waiting on me"
=> The familiar Google/Apple layout. Flat card, 18 px corners, 16 px padding, theme colours. Left: picture 104 px wide, 12 px corners (poster 2:3; album, place, product square; person photo square). Right: name 21 px/500; under it one or two quiet 13 px lines (film: "2026 · R · 2 h 53 min" then the director; album: "Album · 2024 · 11 songs" then the artist; place: what it is, then Open until, green). Film scores under that as plain 19 px numbers with 12 px names. Two pill buttons 44 px high, first one filled blue (film Watch + Trailer; album Spotify + Apple Music; place Directions + Call). Film/show: a row of 4 round 60 px cast photos, name and role. Tapping the card slides a sheet up over the dimmed page with the other facts. No plot paragraph, no stat tiles. Built task 175 (server/24-pics.js, page/09q-pic.js): a kind gets it once the PC's picture probe (feed probe.m175) finds a right picture for >= 60% of its fixed searches; the rest keep today's card.

2026-12-22 (Alex, word for word, control chat, about when the top box shows): "there should always be a box. the ai answers can be improved. the snippets can be improved. some of the snippets should not be there at all to be honest or it just shows up at ocmpletely cwrong tiomes and thats what we need to fo cous on. if the snippets are terrible then it should be ai. the default should be ai in the background, but it should always try to prioritize a snippet first. but that means we need to do proactive stufff to make sure the snippet is just good in general"
=> Always a box. Order: a card when it is right AND good, else the AI answer, which is prepared in the background by default. Focus: cards that show at the wrong time or are too weak go to the AI; weak card kinds may be cut. How "good" is judged and checked ahead of time: still being brainstormed (NEXT.md "Brainstorm for Alex" A).

2026-12-19 07:29 UTC (Alex, word for word, ⚑ 1797665350225, phone Web, "hello"): "when theres mult meanings, the search should be already on the default meaning thing. like if im on default meaning of salutaiton then adeles thing shouldnt show up for example unless i actually click the appropriate pill"
=> SUPERSEDES "results stay the plain search's" in Round 2 rule 1 (not the line above: nothing is folded): the default pill is a real filter. While the plain search (= the default pill) is on, results that are another pill's meaning are DROPPED on every tab and every endless-scroll page; tapping that pill (its own search) is the way to them. A result is another pill's when its meaning vector is closest to that meaning AND it names that meaning's own words and none of the default's (answers.js meanOther); results about none of the meanings (a magazine called Hello) stay. Built v377 (server/11-rank meanDrop, status `mdrop`).

2026-12-05 (Alex, word for word): "no i think what we decided was that it would be at the bottom of the page and would only show if there were too few results. what the fuck happened to that"
=> Folded results never appear mid-list (no per-batch rows). The folded row sits at the bottom of the page and shows only when there are too few results: when endless scroll reaches the real end (the engines have no more pages), the row "n folded · off-topic, duplicates" appears there; one tap restores them in place. While more pages keep loading, it never shows.
(Built today, v189: unrelated results fold at each batch's end under "N unrelated results", HANDOFF.md "Relevance (17:5x)" (cut: `git show 8feb427:degoog/wip/HANDOFF.md`). The build changes that to the rule above.)

2026-12-07 (Alex, word for word, v206 screenshots of `something` at ~870 and ~1270 px): "i cant lie this shit is still ugly as fuck"; on Related searches (`something borrowed blooms`): "not sure if i really need this or whether its in a helpful place"; 06:4x (phone, `ecoflow river3`): "all of the snippets look ugly as hell. and does it really need to say at a glance every time"
=> Built v210 (NEXT task 13): the top box has no header (no "At a glance"/"From ..." label; screen readers keep it), no Wikipedia paragraph and no summary that only repeats the facts; facts are one aligned list (labels capitalized, filler words like "currently" out of values); the what-it-is line is Wikidata's description made short ("Song by George Harrison"); meaning and related chips fade at the side that has more instead of being cut mid-word; Related searches = one compact row at the end of page 1 (kept or dropped from status `rel`, GATE v210); dictionary pages fold unless the search asks about the word (a one-word search no longer counts as asking); only result titles are link blue; list tabs centre the column on wide windows.

2026-12-06 revision chat. Claude proposed (new account): (1) every fact traced to a result that actually says it (words too, not just numbers); structured sources first (Wikidata, page JSON-LD, GitHub/npm/PyPI/OpenAlex), model reading snippets only fills gaps; (2) one fixed size (4 lines phone / 3 PC), long lists show their start and a tap grows the card in place; (3) spare lines filled with next searches, never blank; (4) last line = a real action only when one exists, else next searches; (5) long names: wrap 2 lines, then drop "· kind", then the Wikidata short name, never "…"; (6) tap a value = scroll to + light up the result it came from; ✦ = AI answer in place; (7) under 2 grounded facts = no card, the box opens on the AI answer.
Alex (word for word): "yes i like 2, but compare with s/m/l and pick best option. explain 3 better. agree with 4 but some formats should prolly always have a certain action. idk u figure it out. i always prioritize consisteny and sensibility, u oughta figure out how to determine that. im not  so sure about 5 if worth. i like taps, great ideas keep coming up with creative ideas like this. idk about 7 i feel like theres a better way to go about this, like revise how u look up info somehow, im not exaclty sure ur doing the best thing for the snippets, but i really like the idea of always having a snippet to reduce work the user has to do, so ifgure out how to achieve this goal if possible, ur option is more of a give up option which is practical and we should implement if we cannopt achieve our goal, basically try to achieve our goal but always see if its practical and if not then do a practical option that gives up like u just stated."
=> Decided: taps (6) yes, and keep inventing tap ideas. Actions (4): yes, plus some formats always carry a set action; Claude picks which by consistency and sensibility. Goal: ALWAYS a snippet (saves the user work): improve how facts are looked up first; the "no card -> AI answer" fallback (7) only where the goal proves impractical. Open: fixed size vs S/M/L (Claude to compare and pick), 5 (long names) unsure if worth it.
Claude's picks on what Alex delegated (2026-12-06, decided by delegation; build these):
- Size: ONE fixed height per device (start at today's 176 px, then set once from measured card fill), not S/M/L: results always start at the same spot, nothing jumps, no wrong-size guess. Long lists show their start; a tap grows the card in place.
- Spare lines: the next questions people ask (People also ask, already fetched; else autocomplete); a tap answers it inside the card with a back arrow.
- Actions: one fixed action per kind, same spot, picked from data (the word autocomplete most often adds after names of that kind: lyrics, recipe, install, directions, tickets, watch); if the exact target isn't in the results, the best result of that type; kinds with no dominant next step (person, concept, contested) never get one.
- Long names: wrap to 2 lines, then drop "· kind"; no short-name lookup (not worth a request).
- More taps: long-press a value = copy; tap "4 of 8 reviews" = light up those reviews; sideways swipe on the card = next meaning (not near screen edges).
- Always a snippet, lookup ladder: structured data for the thing the results are about -> the top 3 pages' text read by the model, every fact checked against its page -> result snippets -> a short answer paragraph from those pages -> only then AI answer / "no quick answer". Gate: ~50 searches, card coverage and fill time per step vs today; stop at the snippet step if page reading adds little or is noticeably slower.
=> Built v212 (NEXT task 1): lookup ladder decided by GATE v195's kill signal (2026-12-07: 67 searches, page text gave a card 5 times where snippets didn't and lost 36; 127 of 200 pages blocked) = no page reading: structured data -> result snippets -> AI answer / "no quick answer" (shadow probe stopped). Spare whole lines = next questions (tap = answer in the card, ← back). Long names wrap to 2 lines, then "· kind" goes. Tap a fact = its result lights up below (a best-X row: every result naming it); long-press a fact = copy; swipe the card sideways = next meaning (not from the screen edges). Size unchanged (one fixed box, tap grows it). Actions per kind: NEXT task 22 (needs autocomplete counts first).
=> v296 (task 72, Alex 2026-12-10 ⚑ 1796889660859 ideas (1)+(2), REPLACES the spare-line questions above): spare whole lines show the next FACTS WITH THEIR ANSWERS as rows under the card's own, in the same aligned list ("Written by  Paul McCartney"), no tap, no "?" questions, no answer-in-card view. Source: per kind, the next things people ask (server KP_SPARE: person Spouse/Born in; place Capital/Language; company Founded by/Owned by; structure Owned by/Built by; film Starring/Written by/Music by; show Created by/Starring; song Written by/Producer; album Producer/Genre; book Genre/Publisher; game Series/Genre; band Members/Label; software Written in/License), read from the same Wikidata item the card already fetched, labels in the same ask: no extra request, nothing new leaves the PC. A line shows only when: its label is not a card row; its value is not already in the name line, rows or the search; and a shown result says that value (same match as rule 13; each value of a list checked alone, unsaid ones cut). No sourced value = no line (never a question). Order: the field the search asks (highlighted like D1), then fields People also ask asks, then the kind's order; at most 3, only whole empty lines (no layout shift; the card's rows never move). Product/medication/recipe/business/repo cards: none yet (their rows are already the asked facts). Rejected: answering People-also-ask questions from result snippets (needs the model per question, slower and unsourced as a field), keeping tappable questions (Alex: answer, don't ask). Fill per kind: feed `fill` m.<kind>.

## Round 2 (2026-12-08): APPROVED spec, build it (canvas "degoog redesign", boards ThingsPC, AnswersPC, ScenariosPhone, States, KindsData, MoreKindsPC)
Alex approved the boards ("Approve, build it", 2026-12-08). Word for word from the design chat, then the decided rules. Wins over everything above where they differ.

Alex, word for word:
- "shoudlnt they all bethe same size or nah" -> no: as tall as what it holds (blank space came back with one fixed size); same width, 24 px grid, same spots for name/action/✦; the same kind always the same height (same fields).
- "it should always be pill at the top that ucan scroll thru. its the disambiguation thing and it shouldnt repeat any where else just at the top right beow tabs just like i aleways been saying"
- "will the pills be bad since some things have only one meaning and others have many. so it ight shift things down"
- "btw the disambgiuation is for the whole search right not just the snippet"
- "i feele like the mercury thing can just default to first meaning if all are popular. and thing for all meanings should just be gone."
- "dont do top results best passage that seeems likea terrible fallback opion . instaed how baout we just have the model never fail or try repeating or have a load oagain or all of the above and the laoad again is the albsolut lowest fallback. but the model should really never fail man"
- "stop doing fixes that log shit"
- "the two thing comparison looks trash rn btw. also i think some of these snippts can be livened up like the steelersscore for exaple. i mean just look at googles versions of snippets"
- "dont force thigns to be livelier at the cost of ux. things should look great and be reasdable t eh very ogod for info scanning. edont forget the poiint of thesee snippets man"
- "idk really rethink layout choices sizing of things whether thins are necessary or useful etc"
- "btw the thing about conssitne tbehavior no matter what i do on the page isnt just to snippets. its tl literally everything."
- "i dont think the asked value should be the eadline. thesnippet should be the same no matter what. its basiaclly like a wiki card remmber that"
- "io think the images are largeely unecessary and the space might be better used in other puruits."
- "also dont just use dots and colors. maybe icons could also be helpful"
- "look at the google sports card for example. that hs hella icons and team ios. thats just an example. be creative ... i need some viable things that are actually useful and can be implemented and not ruin any speed and be great"
- "i feel like the comparison card with low end vs to carry seems like it cant be applied broadly to all things ... i need great consistent reliable and sensible beahvior"
- Kinds list ("cut animal + other, fix product price, business hours, company CEO, keep the rest"): "OK as proposed".

Decided rules (the boards show each):
1. Meanings: ONLY the sideways-scrolling pill row right under the tabs, never inside the box or anywhere else. No "All" pill: the first meaning (most of the top results, ties = Wikipedia main article) is on by default and its card shows; results stay the plain search's (no extra search, no wait). A pill switches the WHOLE search (engines asked again with its qualifier, e.g. "mercury planet"; results, box and every tab), and stays on across tabs. The row and its order come in the same server response as the results (lookup runs during the engine wait; results wait for it if needed), so it never pops in later. One-meaning searches have no row.
2. The card is a wiki card about the thing: identical whatever the wording ("golden gate bridge height" = the "golden gate bridge" card; the asked value is NOT made the headline; replaces task 41(b)). Name line = name · kind, one action + ✦ at the right; one-line description; facts in aligned label/value pairs (2 columns on PC when short, 1 on phone). A fact whose value is already in the name line is dropped (no "Made by Yamaha" on a Yamaha card).
3. No pictures in cards (space goes to info) [OVERTURNED 2026-12-22 "picture card" below/above: task 175 built it for the kinds whose pictures pass the PC's probe m175]. Icons carry meaning, not only dots/colours: action icons (doc=Manual, play=Listen/Trailer, pin=Directions, download, arrow=link), clock in the Open chip, pin/phone icons replace Address/Phone labels, ball icon = possession, check/x on for/against, weather condition icons, clock/people/flame for recipe time/serves/calories. Stroke SVG inline (no requests). Site/service icons = favicons from the results, cached on the PC.
4. Scan first: every element must make the info faster to read, inside the 4-size type scale (no oversized numbers), one action per box, everything on the 24 px grid (no off-grid spacers/borders), no nested boxes. Ratings as "4.6 ★", not star strings. Steps: grey numbers. Kind labels ("· sandwich shop") never split across lines.
5. Every piece is a rule for its whole class; anything needing a per-case judgment that can't be checked is cut.
   - Compare (X vs Y, same kind only): mirrored rows, label in the middle, rows = fields both cards share; a check + bright value ONLY on fields with a fixed better direction set once per field in the kind table (lower price, higher rating, longer battery); woofer/weight/released etc get none. No written verdict. Different kinds = no compare card, AI answer.
   - Live score: one layout for every sport: team logos (from the scoreboard feed, cached on the PC) + records, one column per period the feed gives; >5 periods (baseball) = totals only (R H E); possession/serve/at-bat icon only when the feed has it; red dot + clock while live, Final + next game after; TV icon + network.
   - Live cards only where an exact current source is free: no key = weather (Open-Meteo), currency (ECB daily rates; ~30 currencies, others/crypto = number only if a result states it), scores (ESPN public scoreboard, unofficial). Stocks (Finnhub free tier) and flights (FlightAware free tier) need a one-time key Alex would create: without one, no card. Math, units, time zones computed locally.
   - Every optional piece (film scores, where-to-watch, hours bar, service icons) shows only when a result page states it; missing = that piece drops, the rest stays.
   - Business: Open/closed chip first; today's hours as a bar with a now marker (from the page's opening hours; split hours = segments).
   - Song: where to listen = the services' icons from the results, one tap each.
   - Currency: 30-day line from the same rate history. Weather: icon per 3 hours.
6. Sources disagree: the field shows the range (828–830 m), never one value at random, never a source line; clear majority = that value.
7. No box: navigation ("reddit"), news (Top stories leads), broad topics, live values with no live source.
8. AI answer (no card kind): exactly 4 lines always = 3 lines of answer + the "Ask a follow-up" field; the model writes to fit (short answer, then why), longer stops at a whole sentence with Show more. Never closes or grows by itself. Never fails: model kept loaded on the GPU, never unloaded; box requests jump ahead of background model jobs; input trimmed to fit; the PC watcher restarts the model server when its health check fails; while a game holds the GPU a small model kept loaded on the CPU answers. Error/no first words in time = retry at once, then the small model; cut off mid-answer = continue from the words shown. Every route failed = "Couldn't write an answer yet. Load again" in the same slot, and it fills itself when the model is back. No result-passage fallback.
9. Loading: the kind's labels draw at final size at once, values fade in; a missing value's cell is taken by the next field (no blank row); only a whole empty row is removed and only before first paint. Same search on any device = the first box it showed (server memo, task 37).
10. Kinds (feed fill, 2026-12-08): cut animal (22 cards, 0 fields) and other (mixed fields); fix product Price (2/16: from shops' JSON-LD offers in the results), business Hours (1/10: results' JSON-LD), company CEO (1/7: source it or drop); keep the rest; app + language fold into software.
11. Consistency is site-wide (not just the top box): whatever you do on the page, nothing shown moves, jumps, gets replaced or behaves differently for the same thing.
12. Design method: no "log it, then decide" fixes; a concrete mechanism now.
13. Details (Alex 2026-12-08, tappable picks, each the recommended one): ✦ on a card = "AI answer about it, in place" (card body swaps to the answer with a back arrow, box keeps its spot); tap a fact = "Jump to the result it came from" (scrolls to it and lights it up; long-press copies); misspelled search = "Auto-fix when sure, show undo line" ("Showing golden gate bridge · search golden gat brige instead"; unsure = search as typed); health = "Drug card + plain AI answer" (named drug: Used for / Common side effects from official labels; symptoms: AI answer from the top results, no diagnosis).

## No blank space (v222, NEXT task 29)
2026-12-07 18:3x UTC (Alex, word for word): "why does the snippet format allow blank space"
Rule (every kind, phone and PC; replaces the "one fixed height" size pick of 2026-12-06):
- The top box is exactly as tall as what it holds (up to 6 lines closed; your tap opens the rest). No minimum height, no padding to a size.
- While an answer is still coming it keeps a slot of 4 lines, and that answer is cut to the slot, so a late answer never grows the box. A shorter one closes the rest at once.
- Late data never makes a box on screen taller; only your tap does (✦ AI, a question, the text, a meaning).
- Nothing to show = no box (no "unavailable" or "no quick answer" line left standing). Once closed, late data doesn't reopen it above the results; the card goes lower, where nothing on screen moves.
- Every closed piece is a whole number of 24 px lines; a picture shrinks to the text beside it, or goes.
Check: test/headless/run.cjs `box` column (height/blank px; over 8 px blank fails the run).

## Proposed in the 2026-12-05 revision chat, NOT yet approved (inspiration for the next revision round)
- Card idea: headline = what you'd want right now (live score during a game, next game on a Tuesday, install command, open/closed); plain words, labels only where a value is ambiguous; one fixed size (4 lines phone / 3 PC); last line = next questions people ask (engine autocomplete), tap swaps the card in place, ✦ lives there; tap a fact = the result it came from lights up below; tap the headline = card grows in place.
- Long titles: Alex prefers "…" when too long; proposal: PC 1 line + "…", phone up to 2 lines + "…", "· type" kept after the cut, ✦ on line 1, a 2-line title pushes out the lowest-ranked fact, full title on hover/long-press.
- Kinds list proposal (instant: math, units, time zone, date math, holiday, tracking number, color; live: weather, currency, stock/crypto, team, league, is-it-down, transit; things: movie, TV, song, musician, album/podcast, book, game/app, product, public person, company, place, city, element, historical event, concept, medication, named condition, nutrition, word (only when asked, see above), translation, paper; doing: how-to, recipe, error message, code question, docs lookup, package, download, official task; deciding: X vs Y, best X, yes/no question; CMU: course, room/building, dining, academic calendar. No card: site/navigational searches, broad topics, news (Top stories covers it), contested health, symptom combos, events/tickets, flights/jobs/listings/vehicles/datasets, lyrics).

## 2026-12-05 chat: agreed formats, PC, resizing, window behavior, width check

# 2026-12-05 chat: agreed formats + window behavior (word for word from the chat; values are made-up placeholders)

## A. Current state (v188/v189, checked 2026-12-05)
- Top box = v188: one fixed 176 px card, 12 model-picked formats (answer, entity, steps, vs, recipe, place, word, software, best, news, contested, other), facts grounded in the results. Live is v189 (v189 changed nothing in the box).
- Phone render (390) showed: "…" cut-offs in steps 2-3, the Golden Gate type line, Python "Runs on"; Python meanings row sat UNDER the box (Alex wants it above); "✦ AI" and "·" showed as mojibake in the stub (guess: stub page lacks a charset).
- PC render (1280): the box is ~700 px wide (measured from the screenshot), one fact per line or empty right side, dead space at the bottom of fixed-height boxes.

## B. Rejected in this chat
- Flowing facts with no labels, 13+ facts per card, trivia (Claude's proposal; contradicts glance-level).
- A separate format label row ("Steps", "Most recommended") taking a line.

## C. The formats Alex approved as "best possible snippet formats right now" (to keep revising)

Every card:
- row 1 = name · what it is, ✦ at the right
- 2-4 label/value rows = the facts that decide for this kind, ordered by the search ("dune runtime" puts Length first)
- last row = one action. Labels are one muted word, values bold. 1 column on phone, 2 on PC.
- 3 sizes picked from the wording before paint: S direct question, M a thing, L lists/steps/comparisons
- no source line, no "…", nothing cut

```
S · direct answer                      S · word
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ 227 m (746 ft)                    ✦│ │ serendipity · noun                ✦│
│ Golden Gate Bridge tower height    │ │ finding good things by chance      │
│ Deck   67 m above water            │ │ Say    ser-en-DIP-i-tee  🔊        │
└────────────────────────────────────┘ └────────────────────────────────────┘
M · song                               M · movie / tv
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Something · song                  ✦│ │ Dune: Part Two · film             ✦│
│ By     The Beatles · 1969          │ │ Year   2024 · 2h 46m · PG-13       │
│ Album  Abbey Road                  │ │ Rated  8.5 IMDb · 92% RT           │
│ Length 3:03 · rock ballad          │ │ Next   Part Three, Dec 2026        │
│ ▶ Spotify · Apple · YouTube        │ │ ▶ Max · rent $5.99                 │
└────────────────────────────────────┘ └────────────────────────────────────┘
M · product                            M · medication
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Yamaha DBR10 · powered speaker    ✦│ │ Lithium carbonate · Rx            ✦│
│ List   $399 · 4.6 ★ (2.1k)         │ │ For    bipolar disorder (mania)    │
│ Power  1000 W · 129 dB max         │ │ Common nausea, tremor, thirst      │
│ Weight 23 lb · 10" woofer          │ │ Risk   needs blood-level checks    │
│ ↗ manual · specs                   │ │ ↗ full drug guide                  │
└────────────────────────────────────┘ └────────────────────────────────────┘
M · person (public)                    M · place / business
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ George Harrison · musician        ✦│ │ Primanti Bros. · sandwiches       ✦│
│ Known  Beatles lead guitarist      │ │ Open   now · till 2 am             │
│ Lived  1943 – 2001 · Liverpool     │ │ Rated  4.5 ★ · $$ · 1.2 mi         │
│ Hits   Something · My Sweet Lord   │ │ Busy   usually quiet now           │
│                                    │ │ ☎ call · ⤴ directions · menu       │
└────────────────────────────────────┘ └────────────────────────────────────┘
M · software / package                 M · team
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ uv · Python package manager       ✦│ │ Pittsburgh Steelers · NFL         ✦│
│ Latest 0.9.2 · Nov 2026 · MIT      │ │ Record 8-4 · 1st AFC North         │
│ Runs   Win · Mac · Linux           │ │ Last   W 24-17 vs BAL              │
│ ┌────────────────────────────────┐ │ │ Next   Sun 1 pm vs CIN · CBS       │
│ │ pipx install uv              ⧉ │ │ │ ↗ schedule · roster                │
│ └────────────────────────────────┘ │ └────────────────────────────────────┘
└────────────────────────────────────┘
M · course (CMU)                       M · event
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ 15-213 · Intro to Computer Systems✦│ │ Steelers vs Ravens · game         ✦│
│ Units  12 · Fall, Spring           │ │ When   Sun Dec 7 · 1:00 pm         │
│ Load   ~13 h/week                  │ │ Where  Acrisure Stadium            │
│ Prereq 15-122                      │ │ Seats  from $112                   │
│ ↗ syllabus · SIO                   │ │ 📺 CBS · Paramount+                 │
└────────────────────────────────────┘ └────────────────────────────────────┘
M · app / game                         M · paper
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Hades II · roguelike              ✦│ │ Attention Is All You Need         ✦│
│ Out    Sep 2025 · $29.99           │ │ By     Vaswani et al. · 2017       │
│ On     PC · Switch 2 · PS5         │ │ Idea   attention only, no RNN      │
│ Rated  Overwhelmingly Positive     │ │ Cited  190k · open access          │
│ Length ~25 h main                  │ │ ↗ PDF · code                       │
└────────────────────────────────────┘ └────────────────────────────────────┘

L · recipe                             L · how-to
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Chicken tikka masala · Indian     ✦│ │ Reset AirPods · ~1 min            ✦│
│ Time   45 min · serves 4 · easy    │ │ 1 both in case, lid shut 30 s      │
│ Rated  4.8 ★ (1.2k) · 520 cal      │ │ 2 Settings › Bluetooth › Forget    │
│ Needs  chicken thighs · yogurt ·   │ │ 3 lid open, hold back button 15 s  │
│        garam masala · cream        │ │ 4 light amber → white              │
│ Diet   gluten-free                 │ │ 5 hold near iPhone, tap Connect    │
│ ↗ jump to recipe                   │ │ ! Pro 2: button is on the case     │
└────────────────────────────────────┘ └────────────────────────────────────┘
L · best X                             L · X vs Y
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Best mechanical keyboards         ✦│ │ MX Keys vs K380                   ✦│
│ Keychron Q1 Max  overall  ●●●●●○○○ │ │          MX Keys     K380          │
│ Logitech MX Mech office   ●●●●○○○○ │ │ Price    $$          $             │
│ Wooting 80HE     gaming   ●●●○○○○○ │ │ Backlit  yes         no            │
│ NuPhy Air75      thin     ●●●○○○○○ │ │ Battery  10 days     2 years       │
│ Royal Kludge R65 budget   ●●○○○○○○ │ │ Devices  3           3             │
│ ● = how many of 8 reviews pick it  │ │ → K380 to travel, MX for a desk    │
└────────────────────────────────────┘ └────────────────────────────────────┘
L · contested                          L · news
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Is coffee bad for you?            ✦│ │ <topic> · latest                  ✦│
│ Mostly no · 2-4 cups/day   ●●●●●○○ │ │ 2 h ago  what happened, few words  │
│ ✓ lower type 2 diabetes risk       │ │ 5 h ago  what happened, few words  │
│ ✓ lower liver disease risk         │ │ Dec 3    what happened, few words  │
│ ✗ worse sleep if after ~2 pm       │ │ Dec 1    what happened, few words  │
│ ✗ pregnancy: under 200 mg/day      │ │                                    │
└────────────────────────────────────┘ └────────────────────────────────────┘
```
Meanings: the sliding pill row sits right above the card (`[All] │ song  word  band ›`); a tap swaps the card in place.

## D. PC (same facts, same order; only the layout changes)
1. Fact pairs flow 2-3 per row (as many whole pairs as fit), so M is 4 lines on PC vs 7 on phone.
2. Lists stay one item per line (steps, picks read top-down), but the width buys detail: full-length steps, and best picks get price + why.
3. Contested and vs put the two sides next to each other instead of stacked.
4. A picture sits at the right edge when the card has a real one (Wikidata image, product image); phone drops it first.
5. Sizes are still picked before paint, from wording + width, so nothing jumps.
Heights: S 3/2, M 7/4, L 11/7 lines (phone/PC).
Side option NOT taken: Google puts thing cards in a right column on PC; Alex decided the box stays on top of Web.

```
PC · song (M: 4 lines vs 6 on phone)
┌──────────────────────────────────────────────────────────────────────────┐
│ Something · song by The Beatles                                    ✦ ┌──┐│
│ Album  Abbey Road · 1969     Length  3:03         Genre  rock ballad │  ││
│ Writer George Harrison       Charts  #1 US                           └──┘│
│ ▶ Spotify · Apple Music · YouTube                                        │
└──────────────────────────────────────────────────────────────────────────┘
PC · product
┌──────────────────────────────────────────────────────────────────────────┐
│ Yamaha DBR10 · 10" powered PA speaker                              ✦ ┌──┐│
│ List   $399 · 4.6 ★ (2.1k)   Power   1000 W · 129 dB    Weight 23 lb │  ││
│ Inputs XLR/TRS ×2, RCA       vs      DBR12: +2" woofer, +6 lb        └──┘│
│ ↗ manual · specs                                                         │
└──────────────────────────────────────────────────────────────────────────┘
PC · how-to (L: one line per step, no wrapping)
┌──────────────────────────────────────────────────────────────────────────┐
│ Reset AirPods · ~1 min                                                 ✦ │
│ 1  Put both AirPods in the case, close the lid for 30 seconds            │
│ 2  On the iPhone: Settings › Bluetooth › ⓘ › Forget This Device          │
│ 3  Lid open, hold the button on the back of the case for 15 seconds      │
│ 4  Wait for the light to go amber, then white                            │
│ 5  Hold the case next to the iPhone and tap Connect                      │
│ !  AirPods Pro 2: the button is on the case, same steps                  │
└──────────────────────────────────────────────────────────────────────────┘
PC · best X (each pick gets price + why)
┌──────────────────────────────────────────────────────────────────────────┐
│ Best mechanical keyboards                                              ✦ │
│ Keychron Q1 Max    $219  overall   aluminum, wireless, hot-swap ●●●●●○○○ │
│ Logitech MX Mech   $150  office    quiet, 3 devices             ●●●●○○○○ │
│ Wooting 80HE       $199  gaming    analog keys, rapid trigger   ●●●○○○○○ │
│ NuPhy Air75 V2     $119  thin      low profile, Mac layout      ●●●○○○○○ │
│ Royal Kludge R65    $60  budget    wired + wireless             ●●○○○○○○ │
└──────────────────────────────────────────────────────────────────────────┘
PC · contested (sides next to each other)
┌──────────────────────────────────────────────────────────────────────────┐
│ Is coffee bad for you? · Mostly no, at 2-4 cups/day      ●●●●●○○       ✦ │
│ ✓ lower type 2 diabetes risk           ✗ worse sleep if after ~2 pm      │
│ ✓ lower liver disease risk             ✗ anxiety, reflux at high doses   │
│ ✓ linked to longer life (cohorts)      ✗ pregnancy: under 200 mg/day     │
└──────────────────────────────────────────────────────────────────────────┘
PC · direct answer (S: 2 lines)
┌──────────────────────────────────────────────────────────────────────────┐
│ 227 m (746 ft) · Golden Gate Bridge tower height                       ✦ │
│ Deck   67 m above water      Span    1,280 m           Built  1933–37    │
└──────────────────────────────────────────────────────────────────────────┘
```

## E. Squished vs stretched windows (approved: "make best implementation")
1. Columns come from the content: each row holds as many label/value pairs as fit, measured from that card's widest pair. Squishing goes 3 → 2 → 1 pairs per row; 1 = the phone layout.
2. The card stops growing at the results column's max width (~700 px at 1280); stretched, lines never get longer than easy reading. Extra space stays at the side.
3. Narrowing drops things in a fixed order: picture first, then the "why" text on best picks; contested/vs sides go from side by side to stacked; steps wrap at whole words. Never "…".
4. Height follows the width (fewer columns = taller), computed before the box draws; while resizing, the page stays anchored on what you're reading.
5. Cheap: plain CSS (container width + grid) does the reflow; the fit check reruns at most once per frame.

```
stretched (≥3 pairs fit)
┌──────────────────────────────────────────────────────────────────────────┐
│ Yamaha DBR10 · 10" powered PA speaker                              ✦ ┌──┐│
│ List   $399 · 4.6 ★      Power  1000 W · 129 dB    Weight 23 lb      │  ││
│ Inputs XLR/TRS ×2, RCA   vs     DBR12: +2", +6 lb                    └──┘│
│ ↗ manual · specs                                                         │
└──────────────────────────────────────────────────────────────────────────┘
half window (2 pairs fit, picture dropped)
┌──────────────────────────────────────────────────┐
│ Yamaha DBR10 · 10" powered PA speaker          ✦ │
│ List   $399 · 4.6 ★      Power  1000 W · 129 dB  │
│ Weight 23 lb             Inputs XLR/TRS ×2, RCA  │
│ ↗ manual · specs                                 │
└──────────────────────────────────────────────────┘
squished (1 pair fits = phone layout)
┌──────────────────────────────────┐
│ Yamaha DBR10 · powered speaker  ✦│
│ List   $399 · 4.6 ★ (2.1k)       │
│ Power  1000 W · 129 dB max       │
│ Weight 23 lb                     │
│ ↗ manual · specs                 │
└──────────────────────────────────┘
```

## F. Whole-site window behavior (Alex: "best behavior for my windows… perform well, look good, no bad text formatting at any point, always consistent and expectable")
Today in custom.css: 12 rules switch on width alone (max-width 767px), 22 only on narrow AND touch (max-width 767px and pointer: coarse: bigger text, 44 px rows, sitelinks list with chevrons, 72%-wide swipe cards).
Decided behavior:
1. Width decides layout, nothing else: the same window width always gives the same layout on any device; resizing passes through the same steps every time.
2. Each box reflows by its own width (container queries), not one page-wide 767 px switch: a half-width window gets the in-between layout, not a jump from PC to phone.
3. Touch only changes tap sizes (44 px rows, bigger text), never layout.
4. Text everywhere: wraps at whole words or whole pieces, never mid-word, never "…" (result titles today are one line with "…" on PC: they'd wrap instead); lines stop at a readable max width when stretched.
5. Fast: CSS-only reflow; resize JS limited to one fit check per frame; nothing added to searches.
6. Release-blocking width sweep (see G).
Devices: layout keys on CSS px, so the iPhone model / monitor / Mac only change the width (15 Pro = 393, SE = 375, Pro Max = 430; display scaling and zoom = narrower width). Fonts differ per OS, so fits are measured live in the browser, never precomputed; also run the sweep with the devices' fallback fonts; add 2560 to the sweep.

## G. Width sweep check (CT_SWEEP=1 in test/headless/run.cjs; patch below) and its first findings (stub page, 7 cases, 2 min 12 s)
The same loaded page is resized 320..2560 (40 px steps, plus 767/768/769) and checked at each width.
Real problems found:
1. Page scrolls sideways at narrow widths (91 hits): a muted piece of the top box (.ct-tb-mut) and a bold word in an answer go past the window.
2. Result titles get "…" on PC (46): our CSS does it on purpose (one line + ellipsis, Google-style).
3. Snippets, sitelinks (.ct-sl-t …, .ct-sl-d clamp) and the top box (.ct-snip-s …) cut text (~170 hits); ~25 clamp/ellipsis rules across custom.css.
4. The top box clips its own content between 560 and 1000 px (cut .ct-ans, 349 hits).
Checker false positives to fix: SVG parts counted as overlaps (circle/path); words breaking at their own hyphen ("one-mile-wide", "Copy-paste"); check "#results-list / .degoog-infinite" overlap (stub sentinel?).
Scope note: "never cut text" = removing ~25 clamps site-wide (titles wrap; snippets end at whole sentences instead of a line count) — a look change on every result. Order: fix 1 and 4 first, then the no-clamp change.

## GLANCE.md (2026-12-04 design chat): moved word for word to degoog/wip/SNIPPETS-1204.md (older inspiration; read only when a question needs it)

## Width sweep check patch (apply with git apply in acqcath/scripts)
Saved next to this file as degoog/wip/sweep.patch (byte-for-byte from the page).

## More proposals from the 2026-12-05 revision chat (NOT yet approved; continue revising from here)
- What a scan wants, in order: (1) is this the thing I meant, (2) the answer / deciding fact, (3) what to do next. Cut anything else.
- SUPERSEDED 2026-12-07 by Alex: "i dont want random snippet info every time i want the same info for every search". Fixed
  fields per kind of thing (song: artist, album, released; product: price + the 2-3 specs that define that product type;
  person, place, company, film, software...: one set each), same order every time. Filled from structured data first
  (Wikidata, the result pages' schema.org JSON-LD, infoboxes), no AI needed for those; the PC's model only fills a missing
  field from the top pages' text, checked against the page, never decides which fields show, and never holds up results.
  Cake and eat it (Alex: "if its left out doesnt that mean blank space? isnt there any other way"): a missing field
  never leaves a gap (the list is one line shorter, no empty slot or placeholder), and missing fields are made rare:
  each kind's fields are chosen from what structured sources actually fill for that kind (measure fill rate per field,
  keep fields that are filled nearly always), several structured sources are tried in turn, every filled card is
  cached per thing so repeats are instant and complete, and the PC's model fills a miss in the background into that
  cache for next time instead of popping it into the page. Never guessed.
  REPLACED same day (Alex: "i dont want it for next time ever. i want it immediately"): no "next time" fills. Complete
  on the first search: (1) Alex mostly searches from the Zen or Safari address bar (Safari via RedirectWeb from
  DuckDuckGo), so degoog usually never sees the typing: no build-while-typing as the plan. Only where the browser itself
  asks degoog for suggestions (a search engine entry with a suggest URL; check server logs that those requests arrive)
  may the card start early; everything below must make it complete on its own; (2) the kind is known first, so its rows (labels) are drawn at once at their exact final height and
  values fill in place: nothing shifts, no blank strip; (3) fill from structured data and the pages' spec tables
  (parsed, no model), and the PC's model only for a gap, on text already fetched, inside a hard time budget measured
  to fit; (4) cache so repeats are instant. A field that truly can't be backed is not in that kind's set (fill-rate
  rule), so a row going missing is the rare exception, not the plan. (Was: facts picked per search from autocomplete, not templates.)
  BUILT v220 (task 21): the kinds and their fields live in files/answers.js CARD_KINDS (one table: page, server and
  the model's prompt); every source maps into it; JSON-LD kind cards (recipe, film, book, app, shop) come with the
  results; the model names a kind and fills only its fields. Still open (task 21): model fill of a structured card's
  gap inside a measured budget, product subtypes; field sets get trimmed by feed `fill` (fill-rate rule).
- Searching for one attribute ("dune runtime") puts the answer on row 1, the rest of the card below.
- Freshness: values that change (record, open now, version) get "· 2 d ago" only when older than their update rate.
- Cut: store prices (keep MSRP), facts with no data source (e.g. "Busy"), unexplained dots (use "5 of 7 sources").
- Layout: labels left-aligned, label column = that card's widest label; PC max 2 pairs per row (readable line length); S answer ~1.4x text; actions = 44 px tap buttons; no color emoji; equal-width digits.
- No blank rows: a kind with no action gives that row to the next-ranked fact.
- Open question for Alex: news lines show the outlet name or not.

## Round 3 (2026-12-10): other tabs, PROPOSED, NOT approved, build nothing yet (canvas "degoog redesign", boards Tab*)

### Every tab
- Change: Meaning pill leaves your typed search alone. Your report. The qualifier ("mercury element") goes to the engines only, exactly like the default pill.
- Keep: Pills right under the tabs, above any box. Your report and Round 2 rule 1. Same order and same pill on every tab.
- Keep: One left edge, no centring (v249). Answers both reports: top part no longer moves between tabs, and a browser sidebar has nothing to throw off-centre.
- Keep: Top box on Web only. Other tabs are for browsing their own kind; a card would push that down.
- Keep: ⚑, endless scroll, folded row at the very bottom, site icon + name line. Already one rule everywhere.
- Remove / no: Filters, sort menus, related searches, side panel. None earns its space; related searches you declined twice.

### Images
- Keep: Columns of true picture shapes, 2 on phone. Your report: "full sending column" (task 64).
- Change: Caption = site icon + name only (was a cut-off title + site). A tile fits about 15 characters of a title, then "…", which breaks the no-cuts rule on phone. The site says whether to trust it. Full title shows when opened.
- Keep: Tap opens the preview; its picture and title go to the page; "more images" strip. Built to behave like Google.
- Keep: Off-topic, AI-image sites and duplicates folded or hidden as now. Tightening is task 65, measured first.
- Keep: Waiting = shimmer tiles in the same columns as the grid. Nothing jumps when pictures land.
- Remove / no: Sizes, price badges, filters bar. Not asked for; adds a line to every tile.

### Videos
- Keep: Thumbnail left, text right; description on PC only. Rows stay even when a video has no description.
- Keep: Length on the thumbnail when the engine gives it; same-channel stack "+N". Already built.
- Change: Channel · age as one line under the title, only when the engine gives them. The two things that pick between similar videos. Needs a check of what the engine really returns before building.
- Change: Results that are not videos go to the end, as News, Forums and Science already do. One rule for every tab. Today they sit mid-list as bare text rows.
- Remove / no: Inline autoplay, key moments, big first video. Autoplay moves things; moments need data this engine does not give.

### Forums
- Keep: No pictures; title and text up to 2+ lines; community as the source. Threads are picked by their words.
- Keep: One thread per community, then "5+ more from …". Your feedback built it (v126): stops one subreddit filling the page.
- Change: "84 comments · 3 mo" under the title when the thread states it. Tells a live thread from a dead one at a glance. Google shows the same pair. Missing = line drops.
- Remove / no: Top-answer preview. Needs reading each page, and most pages blocked us when measured for cards (127 of 200).

### News
- Change: One row for every story on phone and PC (replaces PC tiles + big lead + 2 other shapes). Pictures from the news engine are about 234 px wide, too small for banners, so PC now mixes four layouts. One shape scans straight down and matches the phone.
- Keep: Source · age first. Freshness and outlet are what you judge news by.
- Keep: No picture = the site icon in the same square. Rows line up.
- Keep: Same picture twice = same story, shown once. Built.
- Remove / no: "Full coverage" grouping of outlets. Needs a similarity cut-off I cannot justify; copies are already folded.

### Science
- Keep: No pictures; 2-line titles; "PDF" on the source line; other versions line. Built.
- New: One line: year · journal · cited N. How papers are judged. One batched lookup to OpenAlex (free, already used for paper cards), kept on the PC; must arrive with the results or not show. Speed not measured yet.
- Keep: Non-papers go to the end. Built.
- Remove / no: Author lists, cite and export buttons. Long, wraps badly on phone, and one tap away on the page.

### Other situations
- Videos</b><i>⚑</i></div><div class="r"><div class="sk" style="width:35%"></div><div class="sk" style="width:80%;margin-top:8px"></div><div class="sk" style="width:95%;margin-top:8px"></div></div><div class="r"><div class="sk" style="width:35%"></div><div class="sk" style="width:80%;margin-top:8px"></div><div class="sk" style="width:95%;margin-top:8px"></div></div><div class="r"><div class="sk" style="width:35%"></div><div class="sk" style="width:80%;margin-top:8px"></div><div class="sk" style="width:95%;margin-top:8px"></div></div></div><div class="pc"><div class="tb" style="grid-template-columns:200px 1fr"><b>Loading: Shaped placeholders of that tab (rows, or picture columns). One fade in.
- Slow engine: Placeholders stay. No error, no empty page.
- Engine returns nothing or fails: Ask again with a longer limit; then take that kind from the other engines and the Web results (video pages, forum threads, news sites, paper sites).
- Still nothing of that kind: The Web results for the search, in the Web row layout. Never "no results".
- Only a few results: Show them; folded row at the bottom with one tap to restore.
- Everything looks off-topic: A batch never folds all of its results (built). When no result holds the search's word, the topic over half of them share decides: off it and scored low folds; no shared topic = all stay (v412).
- Typo: Same "Showing … / search instead" line, same spot, every tab.
  - How it decides (v277, task 73 "best of the best"): sure = fixed before searching with the one-tap undo line;
    unsure = searched as typed + Did you mean; a word the web knows as typed is never changed. Opinions, in order:
    Bing/DDG suggestions (letters off), the word list (one slip; runs of words split into everyday words,
    "goldengatebridge"; a split word joined when its first half is no word, "ipho ne"), keyboard slips the web knows
    (v272), sound-alikes (same consonant sounds, "fonetic"/"sikology"/"fizzics": always candidates, never a sure fix,
    and they stop a closer-in-letters word being forced: "sikology" is not "biology"), real words in the wrong place
    (their/there, loose/lose, by/buy, form/from...: the whole search scored by word pairs, offered only when the
    suggestion engines know the swapped search, never forced), then the results (v189). "Search instead" with
    Personalized results on keeps that word from every opinion; a tapped fix is automatic from then on.
    v394 (task 163): a word no list knows gets all its readings at once (missing spaces x spelling x plural/-ing form,
    server/07 `readings`), and the results decide (`readMeant`): none holds the typed word, most hold one reading = that
    is what was meant, on every tab, for folds, pills, card and AI answer, with no second search. Names stay.
    Rejected: neural/LLM corrector (latency, invents words), query-log learning (no logs).
- One meaning: No pill row on any tab.
- Dictionary search not asked for: Dictionary pages never appear.
- Switch tab and back, reload, other device: Same order, same pill, nothing re-sorts.
- Window resized or sidebar opened: Left edge stays; only the Images column count changes.

Report ids this round answers (fixed.json once built or confirmed): 1796760979162, 1796760993952 (pills); 1796788839364, 1796788931968 (left edge, v249).

2026-12-10 (Alex: "delete everything im not wanting to look at"): the canvas now holds only the Round 3 Tab* boards. Round 2 and report boards are in its version history (version 1796882528-b671); this file stays the spec.

### Round 3 revision (2026-12-10), REPLACES the Round 3 list above; still not approved as a whole
Alex, word for word: "why are we doing just site instead of cut off titles, compare the designs and show me and decide what uthink is best ur self as well, i dont think the description is a good idea . also a bit curious why tools  are gone and why the tabs are not in the same order as they used to be. i think the previous order was quite logical. i think news was alreadygood, u gotta elaborate more on what changes ur actually making and whetheyre worth it.  everything else i like, pls check if those are the best places to place them and whether they are actually feasible and dont lose out on latency or speed compared to if they werent there"
- Tab row unchanged: Web, Images, Videos, Forums, News, Science, Tools, then flag (the earlier boards drew it wrong).
- Images captions unchanged (title one line + site). Site-only and full-title rejected. News unchanged.
- Meaning pill: typed search stays; qualifier goes to engines only (as v247 does for the default pill).
- Videos: channel name (ctCh, already fetched, no new wait) replaces the site on the source line; none known = site, never filled later. Non-videos to the end. No extra row; age stays where degoog already puts it.
- Forums: comment count on the source line ("r/x · 84 comments"), taken from the start of the Reddit/Hacker News snippet; no extra row, no new request.
- Science: no change. degoog's SearchResult has no journal or citation fields; they'd need a second lookup the results wait for.
- Empty tab ladder as above (costs time only when the tab would be empty).
- Seen while checking, not fixed: spd videos|pc hook p50 1118 ms; likely chWith's channel wait (CH_WAIT_MS 1200). Measure before changing.

Round 3 addition (2026-12-10, proposed). Alex: "i think title + site is still the way to go. would it add latency to add other metric to videos? that might be worth looking at, be creative and only add something thats really worth the sopace . also u never talked about the news taab again, idk"
- Images: title + site, unchanged. News: unchanged.
- Videos: add upload age only (not views) after the channel on the source line; left off when unknown, never filled late. No new requests: parse it from the responses the -videos engines already download (searxng's parsers show Bing `mc_vtvc_meta_block` and Brave `age` carry it; DuckDuckGo/Startpage unchecked). The official degoog engines drop it, so it needs an engine patch setting publishedAt. Probe presence on the PC before building; not timed.

Alex (2026-12-10): "brow aht did the old news thing look like, i want comparisons thats the whole point of this shit. im giving feedback but need compariosns". Canvas now draws every item side by side with the pick marked (News today vs all rows, Science today vs journal+citations, pill box today vs new, empty tab today vs new). Picks unchanged, none approved yet.

Science, Alex (2026-12-10): "i liked B for science, maybe just replace the link with like nature reviews for example and then have 2019 after than, then 1200 cit. u really gotta make use of space here"
- Source line = "<journal> · <year> · <N> cit." in place of the site; no journal = site name; missing parts left off; no extra row; nothing filled late. REPLACES "Science: no change" (that was wrong: no second lookup is needed).
- How: SearXNG paper engines already parse journal (europepmc, core, arxiv); degoog's searx bridge (bridge/actions.py _one_result) keeps publishedAt but drops journal/comments. Citations: openalex/semantic_scholar put them in `comments`; Europe PMC's response has citedByCount (engine doesn't parse it). Check which science engines the PC runs before building.

Videos, Alex (2026-12-10): "btw why the fuck is wiki how showing up under videos if it aint a vieo"
- Pages that are not videos (not on a video site and no length) are REMOVED from the Videos tab, not moved to the end (REPLACES "Non-videos to the end" for Videos). They stay on Web; the empty-tab ladder still applies if nothing is left. Confirm on a real saved response before building.

Alex (2026-12-10): "also maybe 1200 should be 1.2k instead smth like that. 10348 should be 10k"
- Counts on source lines (citations, forum comments): under 1,000 as is; 1,000-9,999 one decimal ("1.2k", "2k" not "2.0k"); 10,000+ whole thousands ("10k"); millions "1.4M".
- Mockups: phone tab row is a swipe row (upstream #results-tabs overflow-x:auto), ⚑ and gear sit in the header, not in the tab row.

2026-12-10: Round 3 APPROVED (Alex: "i loike it. just implement everything now and make sure its fast as fuck"). Build brief: wip/ROUND3-BUILD.md (cut: `git show b5ded46:degoog/wip/ROUND3-BUILD.md`).

## Round 4 (2026-12-10): top box rethink, APPROVED by Alex 2026-12-10 with the changes in 4.5 below (NEXT task 74; boards = artifact "Top box round 4", link at the end of this section)
Alex, word for word: "keep rethinking the snippet seriously. it needs to be better and right now theyre not all answering what i actually need from them"; "idk why the AI thing is 4 lines"; "speed and reliability and best results, accurate, well sourced, relevant, something i actually want to know".
Inputs: the ⚑ notes recorded in NEXT.md tasks 41/42/38/72 and the rounds above (a lane can't read the saved reports themselves: they live on the PC), and the status feed at v278 (2026-12-10 ~09:20 UTC: `spd`, `fill`, `actw`, `ladder`). Placeholders in the boards are made up; the numbers below are measured.

### 4.1 What Alex wanted from the box, search by search
| search / ⚑ | what he wanted first | what the box gave |
|---|---|---|
| "golden gate bridge height" (41b) | the height | the bridge card; height is one row among 5 (rule 2: same card whatever the wording) |
| "iphone 16 price", "dbr10 weight" (41b) | the price / the weight | the card; Price filled on 8 of 72 product cards |
| perfume search (41d) | the perfume (product) | a card about a plant (fixed v234: now no card -> AI answer) |
| "apple watch band" (41d) | bands to buy | Apple Inc. card (fixed v234: no card) |
| "ecoflow river3", phone | price, capacity, the specs that matter | "At a glance" + Made by / Released |
| steelers score (Round 2) | the live score | no live card yet (rule 5, not built) |
| "something" (Beatles), 1796760666629 | the song, and lyrics / listen | Artist / Released card; font too big |
| "cardamom", PC, 1796688068316 | what it is and what it's used for | box text looked broken |
| 1796669106550, phone | the answer the results below already had | the box failed |
| 1796637321767 | an answer, never "no answer" | "no answer" |
| 1796637404340 | correct text; "read more" that adds | mistakes; "read more" only repeated |
| 1796705194546, 1796682028643 | enough info, follow-ups like Gemini | weak, far too little |
| 1796849603089, 1796863713827 (PC, product) | a Gemini-like overview | a 3-line "✦ AI summary" with Hide AI; he tapped the switch 8 times in 9 s looking for it |
| 1796889660859 | facts he doesn't have yet | question lines restating the search |
| "why is it called X" (v26x) | the reason, one sentence | generic pages first (fixed in results, not in the box) |
| "ephemeral def" | the meaning | slot loaded empty over the card (fixed) |
| mercury / Sinatra / "dune" | the main meaning's card, other meanings one tap away | built (Round 2 rule 1) |

Feed (v278): Web box on screen p50 3.7 s / p90 22.2 s on PC (n 324), 2.4 s / 17.1 s on phone (n 135), while first results are 1.0 s / 0.9 s. The box was still loading at 30 s on 86 of 324 PC searches (27%) and 29 of 135 phone (21%). The model writing it is Qwen3-1.7B (chat 4.9 s per answer; 10.4 s median at v213). Card fields people want most fill worst: product Price 8/72, business Hours 6/40 and Rating 3/40, song Album 17/78 and Length 1/78, book Author 5/13, company CEO 5/23; model-filled cards: 1 in the whole sample. What people search next after a name (actw, 24 names per kind): song "lyrics" 22/24, recipe "recipe" 17/20, show "cast" 12/21, software "download" 12/22; every other kind has no word over 60%.

Three causes, in order of harm:
1. The AI part is slow and often never arrives (a fifth to a quarter of searches at 30 s) and is written by a 1.7B model (mistakes, thin). No layout can fix that; it is serving + model (task 42).
2. The box answers "what is this thing", not "what did I ask": the asked field is a row like any other, and the rows are the easy ones (Released, Made by), not the wanted ones (price, hours, lyrics).
3. The AI box is a fixed 4 lines whatever the question: too long for "how tall", too short for "why", so it is cut or padded.

### 4.2 Per intent: the one thing a reader wants first, and today
| intent | wanted first | today | gives it? |
|---|---|---|---|
| fact ("x height", "when did", "how old") | the value, one line, sourced | the thing's card (value buried) or 4 AI lines after 3.7 s | partly |
| person | who they are + known for, alive/age | Born / Died / Occupation / Known for (Known for 19/35) | mostly |
| thing (song, film, book, software, game) | its main next step: lyrics, latest version + download, where to watch | wiki facts; no action yet (task 24) | no for song/software |
| how-to | the steps, numbered, short | 3 AI lines or nothing | no |
| compare (x vs y) | the 2-4 differences that decide it | compare card for same-kind pairs (v279, task 41); else 3 AI lines | same kind yes, else no |
| product | price (range), rating, 3 specs that matter | Made by / Released; Price 8/72 | no |
| place / business | open now + today's hours, address | Address / Phone; Hours 6/40 | half |
| question (why, explain) | the answer in one sentence, then why | 4 AI lines, slow, errors | weakly |
| ambiguous | main meaning's card, others one tap | pill row + first meaning's card | yes |
| navigation ("reddit") | the site, no box | no box | yes |

### 4.3 Decisions: options, why the losers lose, pick
D1. Answering the asked part (search names a field of the thing: height, price, age, hours, length, version...)
- A. Today (rule 2): the same card whatever the wording. Loses: the asked value sits in row 2-5 at the same weight; Alex has to find it.
- B. PICK: same card, same rows, same height; the asked field moves to row 1 and its value is bold. Consistency kept (no new piece, nothing moves after paint: the field is known from the search words before the card draws). Matched to the card's own labels + their synonyms (CARD_KINDS); no match = card as today.
- C. A separate lead line above the card ("227 m"). Loses: a box that is a line taller on some wordings than others (Round 2: same kind = same height), and the value is shown twice.
- D. The value as the name line ("227 m · Golden Gate Bridge height"). Loses: breaks the name line's one job; long values wrap.
Taste call for Alex: B vs C.

D2. The AI answer's size ("idk why the AI thing is 4 lines": it was only so a late answer never moves the results)
- A. Today (rule 8): exactly 4 lines (3 text + follow-up field), Show more. Loses: one size for "how tall is x" and "why did rome fall"; short answers pad or close (results jump up), long ones are cut mid-thought.
- B. PICK: a length class from the search words, decided on the device at once (same predictor as task 76), reserved at first paint at its final height, and the model told the budget in words: short (fact, who/when/where, yes-no, define) 2 lines; explain (why, how does, what is <idea>) 5 lines; steps (how to) up to 6 numbered lines; compare = the compare rows; open (product overview, "best x", broad question) 6 lines. Plus the follow-up line under each. Text past the budget = Show more (your tap grows it); never grows by itself. Kill signal: over 100 real AI answers, class right (answer fills 75-100% of the slot) under 80% of the time or mean shift over 24 px -> back to A.
- C. First sentence at once, the rest streamed and the box growing as it comes. Loses: the results below move on every line (rule 11, "late data never makes a box taller").
- D. Always 2 lines + Show more. Loses: a "why" needs a tap every time; that's the "far too little info" report.
- E. AI answer below the first 2-3 results, any length. Loses: the best answer isn't first; on phone it's under the fold.
Streaming inside B: the reserved slot fills sentence by sentence as each passes its source check (D3); first sentence = the direct answer.
Taste call for Alex: the class heights (2/5/6/6), and B vs A.

D3. Sourced ("well sourced"; task 41 rule: every value checked against a page)
- A. Today: facts are checked; AI sentences are not. Loses: the "mistakes in the text" report.
- B. A source line under the answer. Loses: Alex rejected it ("No source line or result counts", task 42).
- C. PICK: every AI sentence is checked against the result it cites before it is shown (names and numbers must appear in that result; the rest must score above the reranker's cut against that result's text, the reranker already loaded on the GPU); a sentence that fails is dropped, never shown then removed. Each shown sentence ends with that result's site icon (16 px, inline, no extra line); tap = scroll to that result and light it up (same as rule 13 "tap a fact"). Latency: one reranker pass per sentence while the next one is written (to measure in the gate; nothing new leaves the PC).
- D. Same check, no visible mark, tap a sentence to see its result. Loses: nothing tells Alex it's sourced, and tapping text to find out is a hidden gesture.
Taste call for Alex: C (icons) vs D (invisible).

D4. "Dropped" cards (results disagree on the thing or its kind, v234 gate)
- A. Today: no card, the AI answer instead. Keep, with D3 (now sourced) and D2 (right size).
- B. Show the card of whatever most results are about anyway. Loses: that is exactly the perfume -> plant ⚑; a card is a claim "this is the thing", and the gate failing means we can't back it.
- C. PICK = A + D3: the AI answer from the top results, every sentence checked; a value the results disagree on is shown as their range ("828-830 m"), Round 2 rule 6. The best-sourced answer is what C already is.

D5. Wanted fields first (not taste: data)
- Each kind's rows are ordered by what is searched next / asked (actw, the reports), not by what fills easily: product Price, Rating, then the specs; business Open now + today's hours, Address; song Artist, Album + the Lyrics action (22/24, task 24); software Latest version + Download action (12/22 is under 60%: no action, version first); recipe Total time, Serves (the recipe itself is the top result). A row with no value drops (as now).
- Fill gaps are a root cause to fix, not a look: Price 8/72 and Hours 6/40 come from the results' own JSON-LD/offers only (no new site asked: privacy); task 41(e) finds why they miss.

D6. Never wait, never fail (not taste: required before any of the above ships)
- The page never waits on the model (already true); the reserved slot is the only thing that does.
- 27%/21% of boxes still loading at 30 s is the worst defect the box has. Task 42 first: a serving stack that streams (first words < 1 s, >= 40 words/s on the PC's GPU) and the never-fail chain (rule 8). D2's sizing ships only with it: a 6-line reserved slot that stays empty for 20 s is worse than today.

### 4.4 What this changes (if Alex approves)
- Rule 2: the card stays the same card; the asked field leads it (D1).
- Rule 8: "exactly 4 lines" replaced by D2's length classes; D3's checked sentences with site icons; everything else in rule 8 stays (never fails, Load again last).
- Task 42: builds D2 + D3 + D6 (serving + model first, measured). Task 24: song action Lyrics (only kind over 60% besides recipe, whose top result already is a recipe). Task 72: spare lines follow D3 (every line traced to a result). Task 41(e): D5's fill gaps. Task 38 is untouched by this round.
Boards: https://claude.ai/artifact/Ai21rpPix6bKwtZeR52VQW (artifact "Top box round 4": every decision drawn as today vs each option, pick marked; source kept in no repo file, re-publish from the control chat by URL if it needs changes). Taste calls for Alex: D1 (B asked row first vs C lead line), D2 (length classes and their heights vs today's 4 lines), D3 (C site icons vs D invisible). D4-D6 are data/reliability picks.

### 4.5 Alex's decisions on Round 4 (2026-12-10), word for word, these override 4.3 where they differ
"3.7 seconds is ufcking atrocious its gotta be faster than that man this is so bad we gotta step it up"
"i think b makes sense but only because of the highlight. i think in principel it should be the same exact card no priority in order. simply highlighted clenly." -> D1 = B CHANGED: the card keeps its exact rows and order (no row moves to first); the asked field is only highlighted, cleanly. Same card whatever the wording.
"i dont understand the w's or b's and h's in the ai thing. literally do not cite your sources, just have sources. idont care to see them." / "also i dont care to see the sources fior the ai shit. just have sources." -> D3: every AI sentence is still checked against the results before it shows (D3 C's check), but NO visible mark: no site icons, no source line, no citations, no tap-to-see. Sources are used, never shown.
"i like designs tho. make sure it aint cramped tho and the box has good design qualities and it shoudld feel like gemini, possibly better than it" -> D2 B approved (length classes 2/5/6/6 lines + follow-up line; Show more on tap); the box is roomy (generous padding and line spacing, not cramped), designed like Gemini's overview or better.
"d3 is great as long as its ufcking fast" / "its gotta be at least soemi reliable and trustworthy and lightning fast" / "i agrre with c in d4" -> D4 = C (no card when results disagree: AI answer, checked, value ranges). The check must not slow the box: if it can't be fast, the compromise goes to Alex first.
"ok overall everything looks great as long as ui can make it fast as fuckl. if not tell me what compromises u gotta make" -> speed is the gate for all of Round 4: measure first-words and box-on-screen times before/after (Web box on screen was p50 3.7 s / p90 22 s PC, 2.4 / 17.1 phone, v278); target far below 3.7 s p50; any compromise (model size, fewer checked sentences, a cut) is NOT shipped silently: a NEXT.md "## Needs Alex" line with what goes, ms saved, what he loses.

### 4.6 Correction (Alex 2026-12-10: "2, 5, 6 or 6 lines what the fuck kinda schizo phrase is this. really be logical here")
D2's "2/5/6/6" is replaced by THREE answer sizes, named by what the question needs: Short (facts: how tall, when, who, yes/no, define) = 2 lines; Medium (why, explain, what is, product overview, best x) = 5 lines; Steps (how to, lists) = 8 lines, numbered. Each size is reserved at first paint from the search words, then a follow-up field; text past the size = Show more on tap. Compare uses the compare table, not a size. Same rest of D2 (roomy, Gemini-like or better, never grows by itself, kill signal unchanged).

### 4.7 Alex's answers (2026-12-10)
Live-card compare (weather/currency/stocks): NOT built; "why would u even say some bullshit like this if u already know its a dumb idea. good creativity, im glad u came up with it, but also gotta learn when to reject your own designs without asking me". Images (task 65): ok, nothing more tightened. AI box v285: keep AI answer only, the Steps / Most recommended / Results disagree format cards stay gone.

### 4.8 One technology (Alex 2026-12-10)
"like the large format is still a snippet. everything is going into this snippet technology" / "that doesnt just apply to the larger format, everything interesting we're pursuing that should be in the top box is synonymous with the snippet and should utilize the same core ideas". RULE: anything shown in the top box is a snippet built from the same pieces and core ideas (Round 2 pieces, reserved slot, checked values, same look); a new card kind or size extends the snippet, never adds a parallel mechanism.
## Round 5 (2026-12-10): category cards (stocks, weather, scores...), APPROVED 2026-12-10 (answers at the end of this round) (NEXT task 81; boards = artifact "Top box round 5", link at the end)
Alex, word for word: "i want to work on another thing like getting ideas from ddg or google or other search engines brave, etc. like i remember dg for example had a stock thing that showed p and looked really good. and google had weather. like all of that shit really fucking looks good and i think we gotta pull out all the stops with the snippets for certain categories. just really good designs man, like thats what its all about".
Research (2026-12-10; descriptions from the engines' own help pages and press coverage, not screenshots: the cloud lane can't load result pages): Google (stock card: range tabs 1D-Max, dashed previous-close line, stat grid; weather: temp + feels like, Overview/Precipitation/Wind/Humidity tabs over a 24 h view, 10-day row, data weather.com; sports: logos, line score, Final + next game; converter: two editable rows + formula; flights: status chip + gate/terminal + progress line; dictionary: grouped meanings + audio; lyrics: licensed full text; recipes: carousel with rating/time). DuckDuckGo (finance card: Refinitiv data, 15 min delayed, previous close outside trading hours; currency from XE; weather from Apple: hourly strip + 10-day list with temperature range bars; package/tracking = link). Brave (rich results: calculator, crypto, currency, F1, package tracker, sports for 6 leagues, stock, unit conversion, unix time, weather; each with a provider credit). Bing (stock with after-hours row, weather with radar + "rain starting in" minutes, licensed lyrics). Kagi (27 widgets: weather from Open-Meteo, stock widget, sports, shipping with inline USPS/UPS/FedEx/AU/CA status, clock + conversions, dictionary from Wordnik, "Computer" for currency/crypto/units/hashes).

### 5.0 Rules for every category card (new; Round 2/4 rules stand where not named)
- Per 4.8 (one technology): every card here IS the snippet (same reserved slot, checked values, Round 2 pieces, same look); V1 extends its type scale, the chart/strip/range bar extend its pieces; no parallel mechanism.
- V1 Value size: a category card is ONE answer (a temperature, a price, a score, a result, a time), so that one number gets a fifth size "value": 40/48 px PC, 36/44 phone, weight 400, tabular figures. Everything else stays on the 4-size scale. Why: every engine leads these cards with one big number (the answer is that number, read in one glance); today's time card already breaks the scale at 44 px, so this makes it one rule instead of an exception. Changes Round 2 rule 4 ("no oversized numbers") for category cards only, wiki cards untouched: TASTE CALL T1.
- V2 Never waits: the kind is known on the device from the search words before results (weather word + place, ticker or company + stock/price, "x to y", math, "time in", team name, tracking pattern), so the slot is reserved at first paint at the kind's final height; its data request starts at submit, in parallel with the engines (sources below answer in 0.1-0.4 s, engines 1.0 s p50), so it normally fills before the results. Missing data: last cached value with "as of 14:05" in meta; no cache after 2.5 s = the slot becomes the AI answer at the same height class. Zero ms before paint for every card here.
- V3 One frame: head line = what it is (place, ticker, teams, words converted) in title size with the source + time as meta at the right ("Open-Meteo · 14:05", "Delayed 15 min"); value row; ONE piece (chart, hourly strip, line score, converter); facts in the Round 2 aligned pairs; at most one action. Tabs/chips only where the second view is a common next ask (stock ranges, weather Hourly/Week is NOT tabbed: both fit).
- V4 Colour carries data only: up/down = green #a6e3a1 / red #f38ba8 with ▲/▼ (never colour alone), weather icons in their own colours (sun #f9e2af, rain #89b4fa, cloud #9399b2), live = the existing red dot. Flat card background as every other card (a sky gradient behind weather = TASTE CALL T2, recommended no: one card style everywhere).
- V5 Privacy: only what the card strictly needs leaves the PC: a ticker symbol, a rounded position (0.1°, ~10 km), a team/league, a flight number, a package name. Place names, company names and currency codes are resolved on the PC from cached lists. Every reply cached on the PC.
- V6 Taps: long-press any value = copy (Round 2); tap a converter's amount or unit = edit in place, computed on the device; drag/hover on a chart = a crosshair with that point's time and value (replaces the head line's value while held, nothing moves).

### 5.1 Per category: today / best of others / ours / data, speed, privacy / now or Alex / losers
1. Stocks, indices, crypto
- Today: no card (Round 2 rule 5: Finnhub key needed).
- Best of others: Google's dashed previous-close line and 1D default; DDG's quiet card and "delayed 15 min" honesty; Bing's after-hours line.
- Ours: head "Apple Inc. · AAPL · NASDAQ" + meta "Delayed 15 min". Value "232.15" + "USD"; under it "▲ 2.31 (1.00%) today" in green; after hours as one meta line only when the market is closed and it differs. Piece: line chart, faint area fill under the line in the day's colour, dashed previous-close line, crosshair on hover/drag; range chips 1D 5D 1M 6M 1Y 5Y under it (1D default; 1D when closed = the last session). Facts (2 columns phone, 4 PC): Open, High, Low, Prev close, Volume, 52-wk range as a thin range bar with a marker (the same piece as the business hours bar with its now marker), Mkt cap and P/E only when the source has them. No action. Phone chart 120 px, PC 168 px.
- Data: Yahoo Finance chart JSON (no key, unofficial, like ESPN: price, previous close, intraday + range series, 52-wk high/low, volume); fallback Stooq CSV (no key: price + daily history, no intraday). Name -> ticker: SEC company_tickers.json cached weekly on the PC (US), CoinGecko coin list cached daily (crypto via CoinGecko /simple/price + /market_chart, no key, rate-limited: cache 60 s).
- Speed: one request at submit, ~0.2-0.4 s, cached 60 s while the market is open, until the next open when closed. Privacy: the ticker symbol only (Yahoo sees the PC's IP, as engines do).
- Feasible now. Kill signal: Yahoo fails on over 5% of a day's stock cards -> Stooq only (no 1D chart) and a Needs Alex line offering a key (Finnhub/Twelve Data).
- Losers: no card (Alex asked for it); Finnhub key (needs Alex to sign up, and the free tier's price history is limited); price only, no chart (the chart is what Alex remembered); candlesticks (slower to read than one line).

2. Weather
- Today: degoog's !weather plugin card, restyled (big temperature, details 2 per row on phones, a week table); no hourly; a place is required (no default city, on purpose).
- Best of others: Google's hourly view and feels-like next to the temperature; DDG/Apple's week list with temperature range bars on one shared scale (the week read in one look); Bing's "rain starting at" line; Kagi's keyless Open-Meteo source.
- Ours: head "Pittsburgh, PA" + meta "Open-Meteo · 14:05". Value row: condition icon (40 px, own colours) + "41°" + "Cloudy · Feels like 36°", right side "H 44° L 31°". One plain line only when it matters: "Rain from 6 PM, 80%" (precip >= 50% in the next 12 h) else nothing (no filler). Hourly strip: time / icon / temperature / rain % (only when >= 20%); PC 12 cells every 2 h, phone 8 cells every 3 h (Round 2's "icon per 3 hours"). Week: 7 rows, day / icon / rain % / low / range bar on the week's scale with today's now dot / high. °F or °C from the PC's locale; tap the unit to switch (kept per device). Phone ~452 px, PC ~436 px: the whole answer, nothing hidden behind tabs.
- Data: Open-Meteo forecast (no key; current, hourly temp/code/precip %, daily max/min). Place -> lat/lon on the PC from a cached GeoNames cities file (~3 MB, once); Open-Meteo's geocoder only for a place not in it.
- Speed: ~0.1-0.25 s at submit, cached per position 15 min. Privacy: a rounded position only (the place word never leaves for known cities).
- Feasible now.
- Losers: today's plugin (no hourly, unknown source, can't be redesigned past CSS); Google's temperature curve instead of the strip (TASTE CALL T3: a curve shows the trend, the strip reads each hour's exact value and icon faster; pick strip); radar map (map tiles leak the area per tile, heavy, rare need); tabs for precip/wind/humidity (a fourth of the card for a second view few open).

3. Sports scores
- Today: built (ESPN, page/09-answers.js): "NFL · Live · Q3 4:12", logos + abbreviations + scores in one row, one detail line.
- Best of others: Google's line score per period, Final + the next game, records under the names; Bing/ESPN's last-play line.
- Ours: Round 2 rule 5's layout, finished: head "NFL · Week 15" + meta (red dot "Q3 4:12" live / "Final"); value row = the two scores in value size beside logos (32 px) and team names, records as meta under them ("9-4"), possession icon when the feed has it; line score table (periods, T); live: one meta line with the last play when the feed has it. Team search with no game today: "Last" and "Next" rows (opponent logo, score or date + TV network) + a standing line "9-4 · 1st AFC North".
- Data: ESPN public scoreboard (built). Speed: built path, cache 15 s live, 10 min otherwise. Privacy: unchanged (team/league).
- Feasible now (page piece only).
- Losers: win-probability bar (not in the feed for every sport; Round 2 rule 5 "one layout for every sport"); stats/lineups tabs (the results cover them).

4. Currency
- Today: ECB daily rates cached on the PC (built), number answer; Round 2 approved a 30-day line.
- Best of others: Google's two editable amount + currency rows; DDG/XE's honest "mid-market" note.
- Ours: head "US dollar to euro" + meta "ECB · Dec 10". Value "92.13 EUR", above it "100 US dollars =". Tap the amount or either currency to edit (swap button between); chart 30D default with chips 30D 1Y 5Y (the ECB history file goes back to 1999: same local file); one meta line "1 USD = 0.9213 EUR". Crypto pairs through 1.'s CoinGecko path.
- Data: ECB (built). Speed 0, privacy 0 (nothing leaves the PC per search).
- Feasible now. Losers: intraday live rates (needs a key; the ECB date is shown honestly).

5. Unit conversion
- Today: answers.js convert (local, incl. cooking), plain answer card.
- Best of others: Google's editable from/to rows and the formula line ("multiply by 2.54").
- Ours: value "30.48 cm", above "12 inches =", meta formula "1 in = 2.54 cm"; tap either side to edit amount or unit. Local, 0 ms, nothing leaves.
- Losers: an "also in" line of other units (not a clear win, P11); a dimension dropdown (the search already names it).

6. Calculator
- Today: answers.js calc (local), degoog math card restyled.
- Best of others: Google/DDG's full keypad; Google's graph for functions.
- Ours: expression as body text grey "12 × 7.5 + 3 =", result in value size; on PC typing edits the expression in place; on phone a "Keypad" tap grows the card with the keypad (your tap grows it, Round 2). Local, 0 ms.
- Losers: always-on keypad (~260 px of buttons for a one-number answer: not proportionate, Sensibility 3); function graphs (rare; later if searches show them).

7. Time and time zones
- Today: degoog !time card restyled (44 px time, date, place, zone).
- Best of others: Google's one-sentence layout; time.is's "N hours ahead of you".
- Ours: value "4:05 AM" (ticks each minute), "Friday, Dec 11", meta "Tokyo, Japan · JST (UTC+9) · 14 h ahead of you". Conversion ("3pm est to pst"): two values with an arrow, "3:00 PM EST -> 12:00 PM PST", meta "same day". Local (Intl time-zone data; city -> zone from 2.'s cached cities file), 0 ms.
- Losers: analog clock (slower to read); world-clock list (not asked).

8. Flights
- Today: no card (Round 2: FlightAware key needed).
- Best of others: Google's status chip, scheduled vs actual times, terminal/gate, progress line with a plane.
- Ours (drawn, not buildable without a key): head "UA 123 · United" + status chip "On time"/"Delayed 25 min" (peach); route row "PIT 6:05 AM —✈— ORD 7:10 AM" with the plane on a progress line, actual times when they differ, terminal/gate under each; meta "Dec 11".
- Data: no keyless source has schedules, delays or gates (OpenSky, keyless, has only airborne positions: "on time" would be a guess, P8 Honest). Needs a key Alex creates (AeroDataBox via RapidAPI free tier, or FlightAware AeroAPI); privacy: the flight number only. Without a key: no card, results as today.
- Needs Alex (optional, see the Needs Alex line).

9. Dictionary (only when the search asks, 2026-12-07 rule unchanged)
- Today: degoog define card restyled, shown only on a definition search.
- Best of others: Google's meanings grouped by part of speech with grey examples and audio; Kagi/DDG's Wordnik compactness.
- Ours: head = the word in title size + IPA in meta + play icon (audio file only on tap); meanings grouped by part of speech, grey numbers (Round 2 steps style), example in grey under each; 2 per group, "More meanings" grows on tap. "synonym for x" shows synonyms first; "how to pronounce x" shows IPA + audio first; nothing dictionary-like the search didn't ask for.
- Data: Wiktionary REST definitions (no key; the word only; cached forever). Speed: at submit, ~0.2 s.
- Losers: Google's origin and use-over-time charts (no free source; not asked).

10. Lyrics
- Today: song card; its action is Lyrics (Round 4, task 24), opening the best lyrics result.
- Best of others: Google/Bing show full licensed lyrics in place (they pay LyricFind/Musixmatch).
- Ours: no change: the Lyrics action stays the answer. Losers: lyrics text in the card (no licensed free source; copying it from lyric sites or community databases republishes copyrighted text).

11. Recipes
- Today: recipe kind card (Total time, Serves); the top result is usually a recipe.
- Best of others: Google's recipe carousel: compare 3-5 recipes by rating and time before opening one.
- Ours: "Top recipes" = 3 rows from the results' own Recipe JSON-LD (already read for cards): site icon · recipe name · "4.8 ★ (1.2k)" · total time · calories when stated; tap = that result lights up (Round 2 tap rule) and opens. Replaces the one-recipe facts card for "x recipe" searches (actw: "recipe" 17/20 after a dish name). No photos (Round 2 rule 3).
- Data: results' pages (existing path). Speed: arrives with the card bundle (no new request). Privacy 0.
- Losers: one recipe's facts (answers "this recipe", not "which recipe"); photo carousel (Round 2 rule 3: no pictures; space goes to the compare).

12. Places and maps
- Today: business card (Round 2): Open/closed chip, today's hours bar with a now marker, pin/phone icons; Hours fill 6/40.
- Best of others: Google's hours + call/directions buttons; Google's popular times (no free source).
- Ours: no layout change; the work is fill (task 41(e)). Directions action opens the maps app with the address.
- Losers: inline map (tiles leak the area, heavy, a picture: Round 2 rule 3); "near me" lists (need a stored home location and send category + area to OpenStreetMap per search; thin data: rejected).

13. Films and shows
- Today: wiki card (Round 2: scores and where-to-watch only when a result page states them).
- Best of others: Google's ratings row (IMDb, Rotten Tomatoes, Metacritic side by side) and where-to-watch row.
- Ours: wiki card + ratings row "8.1 IMDb · 93% RT · 74 Metacritic", each with its favicon, from those sites' JSON-LD aggregateRating when they are in the results; where-to-watch = service icons from the results (same piece as the song's Listen icons). No cast photos.
- Data: results (no new request). Losers: cast carousel (pictures; not the first want).

14. Packages
- a) Tracking numbers. Today: answers.js detects UPS (check digit), USPS, FedEx, Amazon -> track link. Best of others: Kagi's inline status. Ours: no change but the frame: carrier name + number in monospace + one action "Track on UPS". Inline status needs carrier developer keys (UPS/FedEx OAuth accounts): not worth asking (rare search).
- b) Software packages (npm, PyPI, crates). Today: software card + install command row (ct-tb-cmd). Ours: head "react · npm" + meta "MIT"; value = latest version "19.2.1" + "released 3 weeks ago"; install command with copy; facts: weekly downloads, repo. Data: registry JSON (no key; the package name only), at submit, cached 1 h.

### 5.2 Picks and taste calls
Picks are 5.1's "Ours" for every category. Build order when approved (by searches that would show them, then size): weather, stocks, sports polish, currency + units + time (one converter piece), dictionary, recipes, films, packages. Flights only with a key.
Taste calls for Alex: T1 value size (40 px PC / 36 phone for the one answer number) vs today's 4-size scale; T2 weather sky gradient vs flat card (recommended flat); T3 weather hourly strip vs Google-style curve (recommended strip). Optional: a flight-status key.
Boards: https://claude.ai/artifact/1x4D4K7AS5bi8dpwBtdMCz (artifact "Top box round 5": per category today / best of others / data / ours at phone 390 + PC, losers; the three taste calls drawn side by side at the top; source kept in no repo file, re-publish from the control chat by URL if it needs changes). Build task: the control chat adds it once Alex answers T1-T3 (and the flight key, optional).

Alex 2026-12-10: "i want flight card btw" (decided: build the flight card; it needs a key Alex creates, ask for it only when the card is built and has a place to paste it). T1-T3 still open.
Alex 2026-12-21: "i already had the key from that site remember" = he already has the flight key. Never ask him for it or offer the setup again.
Alex 2026-12-10: "i agree with flat card" (T2 decided: flat, no sky gradient). T1 and T3 still open.
Alex 2026-12-10: "yeah drwaing looks good af dude. the flat tcard pick" (on a chat drawing of the pick: flat card, 36 px value number, hourly strip). So T1 = value size, T2 = flat, T3 = strip: all decided, Round 5 is APPROVED to build, flights included.
Built (task 85): currency chart v325 (server/03-data fxHist/fxSeries, route /fxh, page/09 fxBody; 5 years of ECB history in fxh.json; card 270 px phone / 298 px PC, room held before the data). flights v318 (server/05-flt, answers fltQuery/fltAnswer, page/09 fltBody; 152 px; only with the Settings key; bare numbers only for codes that name nothing else, shown only if in hand with the results; "On time" only with a live time, else "Scheduled"). packages v317 (server/05-pkg, answers pkgQuery/pkgAnswer, page/09 pkgBody; 144 px; registry or install-command wording only, bare names keep the software card; tracking numbers unchanged). weather v299 (server/05-wx, answers wxAnswer, page/09 wxBody; value 40/48 PC 36/44 phone; card ~480 px incl. the rain line). Stocks v303 (server/05-stk, answers stkQuery/stkAnswer, page/09 stkBody; card 458 px PC and phone; facts 3 per row PC since the chart source has no Mkt cap/P/E: 6 facts fill 2 rows, spec's 4-column grid assumed 8; Yahoo also serves the coins, so one source instead of CoinGecko; Stooq fallback waits on the kill signal: feed WHY.stk "ok n/all"). Sports v306 (server/05-sports boardMerge/etDay, answers sportsAnswer modes game/team, page/09 spBody/spFill): game view = live, started <24 h ago or starting <16 h; else team view (Last/Next + standing); line score + last play + possession from the day's scoreboard (schedule has none). Not reserved at first paint: the device can't tell a team name without the PC's team lists (V2 gap, kept). Converter v308. Dictionary v311 (server/05-dict dictFor/dictAudio, answers dictQuery/dictAnswer, page/09 dictBody): Wiktionary REST has no IPA/audio/synonyms, so the same page's wikitext (action=raw) gives them; audio via this server on tap as MP3 transcode (iPhone plays no Ogg); no reserved slot (height varies by word; in hand with the results or degoog's define card); extra wordings: how do you say x, how to spell x, what does x stand for (acronyms); etymology not built (no free source with it in the REST reply; spec Losers). Detection = word patterns inside core dictAsk (tested: every card search also passes dictAsk), a deliberate exception to 'the model reads the wording': the card needs the word itself, which a pattern reads exactly at no cost. Films v314 (server/04-pages filmRating/filmRatings, answers CARD_KINDS film 'Ratings' first): the line comes from the rating sites' own result pages, only on the page-data film card (ldGlance), not the Wikipedia card; WHY.flm measures it; where-to-watch icons not built. Recipes v313 (server/04-pages recipeRow/recipeList, answers recipesAnswer, page/09 rcpBody): "Top recipes" on searches with recipe(s) that name no other type or site, an exception to spec 8's plain list (specific beats general); 3 rows from the top pages' Recipe data in results' order, 2 at least or no card; PC one line a row 36 px (facts right), phone two lines 48 px; data with the results, else the 3 rows open at final size and fill in place (2 rows keep the room; none closes it); the AI spot and the one-recipe facts card give way. Feed WHY.rcp 'ok n/all'. Next in order: films, packages, flights.
