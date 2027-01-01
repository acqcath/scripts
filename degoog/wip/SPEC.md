# SPEC.md: how degoog must look and behave (Alex's decisions, one place)

The design spec. How each feature works now and where its code is: FEATURES.md. Cut features: CUTS.md. Code guide: CODE.md.
Every new decision of Alex goes into the section it touches, in his words where he is quoted, in the same change; a decision
that replaces one here replaces it (no history kept here: git has it). Values in examples are made up.

## 1. Principles
Approved by Alex: "check everything". Every change and every review is judged against these and the sections below.
Alex, 2026-12-31: "outline ur design principles that way u dont have anything contradictory and everything is a unified form factor. and all decisions make sense and raent just ther because i said sao or u said so"
Seven, in this order: when two clash, the higher one wins. The lists under them say what each means in detail.
1. True: nothing it doesn't know is shown. One made-up fact ruins trust in the rest.
2. What was searched for comes first. That is the whole job.
3. Fast and private: nothing waits on extras, nothing new leaves the device.
4. Nothing moves by itself, and it goes straight from A to C ("i dont like when things go from point a to b to c. would much prefer coutting out any middle shit that might occur unexpectedly or even expedctly and just go from point a to c"): a tap lights up, one loading screen, then the results land once; in hand = no loading screen. What is drawn is known before it is drawn (columns, sizes, which box). Counted: the different screens between a tap and done, at most 2.
5. One thing, one way: the same kind of thing looks and acts the same on every tab and width, and is made in one place in the code.
6. Everything earns its spot: nothing new to say = gone; a box is as big as what it holds; space belongs to what is shown, so hidden and empty things take none.
7. Always a next step and a way back.
A rule below comes from one of these. A rule that clashes with them is wrong and is changed; it does not win by being specific. On purpose, with their reason: dictionary pages never show (section 8: he never searches for them by accident and never wants them); the size of a box settles once, when the results land (4 before 6): later data never resizes it; room for pills is kept only while loading (4 and 6).

Decisions are not frozen: "by the way stop tlelling me about stale deicisions and holding onto them. i gave u the formats and convos as inspiration. pretend that they were form somewhere else, let nothing persist too long. i need u to make use of imagination in order to truly better this into something useable"
Where Alex hands a call over ("make the best calls, and build them"), Claude makes it and builds it. A design that Claude already knows is bad is
dropped without asking him: "why would u even say some bullshit like this if u already know its a dumb idea. good creativity, im glad u came up with it, but also gotta learn when to reject your own designs without asking me"
Designs are shown to him as a comparison, today next to the pick (one picture; DG.md): "brow aht did the old news thing look like, i want comparisons thats the whole point of this shit. im giving feedback but need compariosns"
Design over output: "ok btw it just change.d can we stop it from changing all the time esus christ. also i dont think some of these things are even relevant at all, the general condition of it is shit right now. please stop focusing on just making shit, lets focus on designing shit better"; "idk really rethink layout choices sizing of things whether thins are necessary or useful etc"

### Justified
Each element, count, size, spacing, order and position on screen has its reason written here; "it was already there" is not one.
No reason = remove it or find the right value; counts follow what is actually worth showing, never a number picked by hand.

### Consistency
1. One rule per kind of thing: true on one tab, device or browser = true on all ("btw the thing about conssitne tbehavior no matter what i do on the page isnt just to snippets. its tl literally everything.").
2. Predictable: the same kind of thing always looks the same, sits in the same place, does the same thing when tapped.
3. Earns its place: anything shown must be worth more than what it pushes aside, or it goes. A box is built from what it must show, never by filling a frame: its look is the type, colours and places; a title, a corner note or a line is there only when that box needs it ("can we also et rid of the cause ... make sure all the snippets are optimal in this way", 2026-12-30, after the timer said "5 minutes" three times). A task adding one says what it shows and why each piece is there.
4. Reversible over destructive: set aside with a way back, unless Alex said a thing should never appear.
5. Quiet: no filler, no labels stating the obvious, no surprises, nothing that needs Alex.
6. Two rules that clash: the principle higher in the list above decides, and the losing rule is changed the same day.

### Sensibility (acts the way a thoughtful person would expect, without Alex having to think)
1. Matches intent, not just words (find a site, learn a fact, compare, browse).
2. No surprises: behaves the way Alex would guess before trying it.
3. Proportionate: small searches get small answers, big questions more; nothing louder or bigger than needed.
4. Fits the situation: this search, this device, right now; no fixed layout forced on everything.
5. No contradictions: never two things that disagree, never repeats itself, never undoes on one tab what another did.
6. No dead ends: always a next step (more results, another meaning, the source, a way back).
7. Fails gracefully: broken or empty -> quietly the next best thing, never an error, blank or junk.
8. Honest: no fact, number or label it can't back up; a guess is never dressed up as certain. No fallback numbers, ever
   ("i dont want any fallback numbers at all. ever. i dont like lies like this whatsoever, it is far better to be honest that you do not know"): a value that isn't known shows as "unknown" or not at all, on degoog and in every
   reply about it.
9. Respects time: best thing first, no waiting or digging; anything that slows Alex down must be worth it.
10. Good defaults: works well out of the box; settings are for taste, not for fixing bad behaviour.
11. Only clear wins: a close call = no change; cutting what doesn't pass the bar is a valid fix.
12. Fast and private ("dont make hella bandaid fixes only make really solid effective fixes that are worth building and dont add much latency; speed is a top priority here and so is privacy"): every change states its latency cost (first results p50/p90 before and
    after, measured; nothing may wait on the model, a slow engine or an extra request before the page draws; extra work runs in
    parallel or after paint) and its privacy cost (nothing new leaves the device or reaches a new party; personal data stays local).
13. A concrete mechanism now, never "log it, then decide": "stop doing fixes that log shit".
14. Looks serve reading: "dont force thigns to be livelier at the cost of ux. things should look great and be reasdable t eh very ogod for info scanning. edont forget the poiint of thesee snippets man"
15. Results quality is the job: "we need to do a thorough investigation into all of these and how they got in. then prevent anything like them or anything weirder or differnt from ahppening like them aver agian. i need my searchss to be  asbolutely steller". Wrong results (random porn, a forum first,
    encyclopedias on a shopping search) are traced to how they got in and the whole class is stopped.
16. Never a filter bubble; glance-level information; no fixed counts or thresholds (learned from data); the same on every tab,
    phone and PC.

## 2. Whole page: type, spacing, windows
- Type: four sizes by role, the same roles on every tab: heading (block names, above what they group) > title (results, threads)
  > body (snippets, facts, answers, buttons, the top box's name) > meta (sources, counts, dates). Phone body 15 px (Apple HIG body
  17 pt, Material 14-16 sp; "i think discussions and forums text might be a smidge too small. u tlel me tho": thread titles match result titles, block headings sit above
  them). A fifth size, "value", only for the one answer number of a category card (section 7). The top box keeps its 24 px line grid.
- Space between the parts (2026-12-31, "make sure theres never gaps anywhere"): every part has its space under it and none above; 20 px under a row of controls (tabs, pills, the typo line), 16 px at phone width; 24 px between blocks, the same as between two results. Set once in custom.css, never measured by a script (test/gaps.test.js: every mix of parts, tab and width, on the drawn page).
- One set of styles (task 359, "each thing styled once"): in custom.css a selector sets each property once outside a width or
  state, sizes and palette come from the html:root roles at the top; build.py fails otherwise (cssdead.py lists them).
- One left edge for header, tabs and results at every width, never centred: the top part does not move between tabs and a browser
  sidebar can't throw it off-centre.
- Windows ("best behavior for my windows… perform well, look good, no bad text formatting at any point, always consistent and expectable"):
  1. Width decides layout, nothing else: the same window width gives the same layout on any device; resizing passes through the
     same steps every time.
  2. Each box reflows by its own width (container queries), not one page-wide 767 px switch: a half-width window gets the
     in-between layout, not a jump from PC to phone.
  3. Touch only changes tap sizes (44 px rows, bigger text), never layout.
  4. Text wraps at whole words or whole pieces, never mid-word, never "…"; lines stop at a readable width when stretched.
  5. CSS-only reflow; resize work at most one fit check per frame; nothing added to searches.
  6. Fits are measured live in the browser (fonts differ per OS), never precomputed; a width sweep 320-2560 px checks it.
- Boxes that squish ("make best implementation"): columns come from the content (each row holds as many label/value pairs as
  fit, measured from that box's widest pair: 3 -> 2 -> 1, 1 = the phone layout); a box stops growing at the results column's
  width; height follows width and is computed before the box draws; while resizing the page stays anchored on what you read.
- Nothing shown moves, jumps, gets replaced or behaves differently for the same thing, whatever you do on the page; late data
  never makes anything on screen taller (only your tap does).
- One control per action, everywhere something folds or expands ("why are there two buttons for this. pls lets really focus on design over just making shit pls. this is so so so important").
- No keyboard shortcuts.

## 3. Results and folding
- Folding ("how could filtering be helpful for searches. would it take extra time and would it be restrictive? im starting to think its not a bad idea" ... then "yeah fold never hide"): fold, never hide. A result is folded only for
  not matching THIS search's intent, for being junk (SEO filler, scraped copies, auto-generated listicles) or a duplicate; never for
  its topic (anything relevant, NSFW included, still shows). Decided from scores already computed per search (no extra model pass,
  no added search time).
- Where folded results go ("no i think what we decided was that it would be at the bottom of the page and would only show if there were too few results. what the fuck happened to that"): never mid-list, never per batch. One row "n folded · off-topic,
  duplicates" at the bottom of the page, shown only when endless scroll reaches the real end; one tap restores them in place.
- The search's first batch never folds all of its results (task 372: the rule is per search, not per batch; once results of the
  search passed, a later batch of one engine's filler folds like any other off-topic result). When no result holds the search's word, the topic over half of them share decides:
  off it and scored low folds; no shared topic = all stay. Forums never fold unrelated threads.
- Wikipedia (task 287, "we shouldnt have wikipedia completely blocked ... it was only bad because it took up space in results where it did not belong"): Google's order leads; Wikipedia is never lifted (it explains concepts badly) and never hidden by site or topic. About the search, it keeps the place the engines gave it, also under its own card; off the point it is folded like any other off-point row.
- A named source (task 303, Alex 2026-12-27: "wiki is good, needs natural lagnauge, also extended to things not just wiki possibly"): a source named in plain words, anywhere and however it is said ("wiki page for X", "X on wikipedia", "the reddit thread about X", "X youtube video", "what does mayo clinic say about X"), leads with its pages about the thing; the words naming the source leave the search for the thing itself. Agreed: "wiki" gives the wiki Google ranks highest (for a game or show its own fan wiki may be it), "wikipedia" always gives Wikipedia. Every site the same way, no list of sites: a word is a source only when it is a site's own name and the results or engines bear it out. Never when the source is the thing itself ("reddit stock", "youtube premium price", "how does wikipedia work"); unsure = Google's order; Google's order leads inside the source; nothing moves after it shows.
- No meaning folding: "no we're not doing 2. just do 1. but i was asking about where unrelated results appear i wasrevising that due ot inifinite scroll". (The default meaning's filter is in section 4.)
- When nothing fits exactly, the closest results are just shown, with no message or label. Opened pages are not remembered.
  A failed search does not ask an extra engine. Asked as (1) "no page shows exactly X" line, (2) remembering opened pages on the
  PC, (3) one extra engine: "1 nah just show them bruh. 2 no. 3 no". Don't propose these again.
- Copies are hidden everywhere (same page, same video, same title and snippet elsewhere); related results stack under the first
  (same site on Web, same channel on Videos).
- A tab switch never shows another tab's results while the new tab loads: "i dont like this catch".
- Blocks (forum threads, People also ask, papers): "i also dont get why discussions and forums are 4. is that justifiable. can everything be justifiable pls". Item k shows only if it beats the k-th
  result it pushes down; no cap when scores exist (a thread row is shorter than a result, so a block never outgrows what it
  displaces); side-scrolling rows (videos, images, news) cost one slot.
- Images row on Web ("same with images cant this be better somehow"): only when the search's needs say pictures help and they are worth the
  results they push down; no worth data = no row (the Images tab is one tap away). Fetched extras (threads from another search)
  likewise.
- No Related searches, no setting for it: "also can the related searches thing be a toggle. im honestly not finding them too helpful"; "not sure if i really need this or whether its in a helpful place". The address
  bar's suggestions and the tabs are the next step.
- Typos: sure = fixed before searching, with one undo line in the same spot on every tab ("Showing golden gate bridge · search
  golden gat brige instead"); unsure = searched as typed + Did you mean; a word the web knows as typed is never changed; a word no
  list knows gets all its readings at once and the results decide which was meant, with no second search; names stay.
  "Search instead" keeps that word from every opinion. No neural/LLM corrector (latency, invents words), no query-log learning.

## 4. Meanings (the pill row)
"i dont think the short list is a good idea im currently thinking about sliding buttons the same way the tabs ufnciton.i dk figure out the best way"
"it should always be pill at the top that ucan scroll thru. its the disambiguation thing and it shouldnt repeat any where else just at the top right beow tabs just like i aleways been saying" / "will the pills be bad since some things have only one meaning and others have many. so it ight shift things down" / "btw the disambgiuation is for the whole search right not just the snippet" /
"i feele like the mercury thing can just default to first meaning if all are popular. and thing for all meanings should just be gone."
- ONLY a sideways-scrolling pill row right under the tabs, above any box, on every tab; never inside the box or anywhere else.
  Same order and same pill on every tab, and a pill stays on across tabs, reloads and devices.
- Task 373 (report 1798734236603 in full: "type anything and ai will try to decipher which pill i most likely want or do a diff search
  entirely [...] images in general they should also follow the same kinda pill system"): what is typed in the first pill goes to the
  PC's own model with the search and the pills on screen; it answers with one of them (turned on as if tapped) or the search he means,
  written out in full. Nothing else and no text is shown. Plain words that clearly narrow the search (a number, or words 2+ shown results
  hold together while no meaning pill is on the row) go through without it. The model busy or slow (over 0.7 s) = the words are added
  to the search, as 370 did. One press from typing to the new results, no screen between. Images has the same row with the same rules.
- Task 370 (Alex's reports 1798734236603 "a first pill to type in" and 1798734078823 "pills on everything"): every search has the row,
  on every tab, one-meaning searches too. First a pill to type in (what is typed is added to the search); then the meanings, where there
  are several, by the rules below; then what people really search next (the suggestion engines' searches that start with his search,
  the list the typo check already fetched: no new request), best first. A suggestion pill runs that search; it never becomes a meaning.
  Being there is fixed, what is in it is earned: a suggestion that adds no real word, ends cut off, is mostly what the page shows already
  (its words in half the shown results) or means the same as a pill before it is left out. Few good ones = a short row, never filler.
  The row (with its pill to type in) is up from the first paint, so nothing under it moves when the other pills land.
- No "All" pill: the first meaning (most of the top results, ties = the Wikipedia main article) is on by default and its card shows.
  Task 218 (Alex): "the first meaning is on by default and pills are ordered by their share of the results"; the share counts the results
  the pills filter (the plain name's Web, Images and Videos), and the order may not change after it is shown.
- The row and its order come in the same server response as the results (looked up during the engine wait), so it never pops in.
- A pill switches the WHOLE search: engines asked again with its qualifier (e.g. "mercury planet"), results, box and every tab.
  The typed search stays in the search box; the qualifier goes to the engines only.
- The default pill is a real filter ("when theres mult meanings, the search should be already on the default meaning thing. like if im on default meaning of salutaiton then adeles thing shouldnt show up for example unless i actually click the appropriate pill"): while it is on, results that are another pill's meaning are
  dropped on every tab and every endless-scroll page; tapping that pill is the way to them. A result is another pill's when its
  meaning vector is closest to that meaning AND it names that meaning's own words and none of the default's.
- Results about none of the meanings go in a last pill, and the pills are ordered most popular first: "could we just have a misc pill for results that dont fit, and could they also be ranked by popularity as well".
- Items are things named exactly the search with an English Wikipedia article; labels = the Wikipedia qualifier, else the Wikidata
  description (no one-word guessing); nothing is learned from logged searches.
- Swiping the card sideways = the next or previous meaning (not from the screen edges, where the browser's back swipe lives).

### Meanings: clearly about one thing
Task 344.7, from Alex's ⚑ 1798655597127, talked over in the dg chat 2026-12-30. Put to him: a group earns its pill with at least one result clearly about it; unsure results go in Other, not the nearest guess; a missing meaning is added when many results are about the same thing; tests score small groups on their own; one clearly right result is enough for a pill. His answer:
"yes. we should be more extremen in cateogrization that way the results are more relevant refined and accutally of subtances. but that doesnt meancut out too many results, we still want good quantity and good range, just higher potency of each thing and more clearly defined. oes nt ahve to be extreme lowk"
- Clearly about a meaning = it leads the next meaning that isn't a near-twin of it by a measured margin (server/08 meanPlace). Unsure: on a pill's own search it stays on that pill; on the plain search it stays in the default when it is as near the default as anything (a page about the whole name), else Other. A result that fits none of them is Other on any pill.
- A meaning with no result clearly about it has no pill. A thing Wikidata names with a longer name ("Delta Air Lines" for "delta") becomes a meaning when 3 results from 2 sites or more are clearly about it, from the same Wikidata answer (no added wait).

### Meanings, and loading
Task 344.5, from Alex's ⚑ 1798655521905, talked over in the dg chat 2026-12-30. His words: "the pills shouldnt disappear while loading. can we make sure this experience is unfiied and intuitive as possible in many ways. lets look at things (usually loading transitions between buttons)".
The rule put to him, and his answers:
- What is tapped lights up right away.
- Everything above the results stays put: search bar, tabs, pills.
- "Only the area below changes. It shows the grey loading shapes, then the results." -> "completely agree"
- Going back to something just opened is instant.
- (Replaced by task 370: the row is on every search, so it is always there from the first paint.) A brand-new search: room for the pill row is kept only when pills are likely, by the guess the loading shapes already make (page/07 predTop) -> "yeah agree. also wdym if its likely doesnt that add latency tryna calc". So the guess stays a read of what this device saved: no request, no wait.
- "can we make sure absolutely everything is unfieid via tests"

How: pills, tabs, the Only line, dictionary words, the "Search <site>" box and the Tools fields all switch in place through degoog's own search start (page/01 goSearch); open in a new tab still works. The top box belongs to the area below the pills. Real page changes kept: an archived copy (another site) and "Search instead" (its address carries ct_keep, which degoog's own start drops).
Task 344.6 ("can we make sure absolutely everything is unfieid via tests"): one headless check (test/headless/controls.cjs, in check.sh) finds every control by itself and holds each to the rule above; a tab and degoog's own search bar show the same loading at once too.
One loading screen (report 1798691289416, picture shown and "yes" 2026-12-31; his words: "whys there two loading screens now. goes from tall to short to variable. get rid of any unecessary shit then make sure everything is unfiied pls"): the grey shapes are drawn once and stay the same from the first paint until the results; Images has one fixed pattern of mixed heights (page/07 IMPAT), also as the frames of pictures still loading. The room for pills on an address-bar search follows the last finished search, never a second guess half a second in.

## 5. The top box
"keep rethinking the snippet seriously. it needs to be better and right now theyre not all answering what i actually need from them"; "speed and reliability and best results, accurate, well sourced, relevant, something i actually want to know".
Everything in the top box is one technology: "like the large format is still a snippet. everything is going into this snippet technology" / "that doesnt just apply to the larger format, everything interesting we're pursuing that should be in the top box is synonymous with the snippet and should utilize the same core ideas". A new card kind or size extends
the snippet (same slot, checked values, same pieces, same look), never adds a parallel mechanism. Top box on Web only.
The boards for the card, the meanings row and the AI answer were approved: "Approve, build it".

### When it shows
- Task 368 (Alex 2026-12-31, replacing "there should always be a box"): "When it shows: only when the answer gives him something the results or another box don't already say at a glance. Questions, how-to, why, comparisons, best x and vague needs: yes. A site's name, a search to get somewhere, a thing the facts box already covers: no box. Knowing something is not enough of a reason." / "i dont like when things go from point a to b to c": nothing shown may move.
  One gentle question to the model on the search words alone ("would this help someone who searched this?"; no word list), asked at page load next to the engines. Yes by the time the results are drawn = the AI box is drawn with them at its final size and stays; no, or not known yet = no box, and none comes later. "Couldn't write an answer yet" only when the model itself is down.
  Earlier (kept for the cards): "there should always be a box..." (below).
- "there should always be a box. the ai answers can be improved. the snippets can be improved. some of the snippets should not be there at all to be honest or it just shows up at ocmpletely cwrong tiomes and thats what we need to fo cous on. if the snippets are terrible then it should be ai. the default should be ai in the background, but it should always try to prioritize a snippet first. but that means we need to do proactive stufff to make sure the snippet is just good in general"
  Always a box: a card when it is right AND good, else the AI answer, prepared in the background by default. Cards that show at
  the wrong time or are too weak go to the AI; weak card kinds may be cut. The PC's card exam (fixed public searches per kind)
  judges this ahead of time.
- A card only when the search names its subject (most of the search's words are in the card, or all of the card name's words are
  in the search, or each holds half of the other). No "its page is about the search" fallback. Results that disagree on the thing
  or its kind = no card, the AI answer ("i agrre with c in d4").
- Same search, same box: the first thing a search's box showed is what it shows again, on every device (server memo); what is
  shown is never replaced and never moves. A meaning tap is yours and isn't held to it.
- Task 324 (Alex approved this look, from a ⚑ asking for more in the cards, like a calendar): a date answer (a day,
  days until/since, a holiday's date) carries a small month calendar, the day or span marked, in the card's flat palette;
  never for a month or a year alone; one fixed height (6 weeks), drawn once.

### Size and loading
"shoudlnt they all bethe same size or nah" -> no: as tall as what it holds; same width, 24 px grid, same spots for name, action and the follow-up field;
the same kind always the same height (same fields).
"why does the snippet format allow blank space"
- Exactly as tall as what it holds (up to 6 lines closed; your tap opens the rest). No minimum height, no padding to a size.
- While an answer is still coming it keeps its reserved slot and that answer is cut to the slot, so a late answer never grows the
  box; a shorter one closes the rest at once.
- Nothing to show = no box (no "unavailable" or "no quick answer" line). Once closed, late data doesn't reopen it above the results.
- Every closed piece is a whole number of 24 px lines; a picture shrinks to the text beside it, or goes.
- Loading: the kind's labels draw at final size at once, values fade in; a missing value's cell is taken by the next field (no
  blank row); only a whole empty row is removed, and only before first paint.

### The card
- "remember  the info should be stuff that is not too in depth just stuff that i actually want to know from surface level scan that way if i want to do more reserach i can look at other websites. insetad include the most important info at a glance for a quick search"
- It is a wiki card about the thing, identical whatever the wording: "i dont think the asked value should be the eadline. thesnippet should be the same no matter what. its basiaclly like a wiki card remmber that". The field the search asks
  for is only highlighted, cleanly; rows and order never change: "i think b makes sense but only because of the highlight. i think in principel it should be the same exact card no priority in order. simply highlighted clenly."
- One look for every facts box (task 221, 2026-12-24, "go" on the drawing "The facts: one look", row 2 of
  https://claude.ai/artifact/4NatyPb8ZmN1gxyeiidonL; replaces "name at body size" and the picture card's sheet for every kind but
  film, show and album; he dislikes things that only come "after u tap or some bs like that"). Every wiki kind, with or without a
  picture: the task 220 box; top: the picture on the left when the kind has one (104 px, 12 px corners, 16 px gap, frame reserved
  before paint), beside it or alone at full width the name 21/26 px, weight 500, 4 px under it what it is (Wikidata's description
  made short, "Song by George Harrison"), 13/18 px, quiet; the kind's buttons (place Directions + Call, song Spotify + Apple
  Music, a kind's one fixed action) 10 px under that. 12 px under the top, full width: up to 4 facts, always showing, one per line,
  15/24 px, quiet label, value weight 600; the kind's CARD_KINDS fields in order, then its spare facts until 4; the label column
  as wide as its widest label + 12 px ("Population" never touches its value). A fact already said in the line under the name is
  not repeated; labels capitalized, filler words like "currently" out of values. Nothing opens on a tap of the box; facts past 4
  are not shown. Without a picture it is the same markup without the left part, so nothing else changes the day a kind gets
  pictures. Drawing: bridge (no picture) 244 px, place with 2 facts 252, product with 4 facts 300; no padding to force a height.
  Weather, stocks, converters and the other category cards keep their own look. Wrong if any facts box outside film, show and
  album needs a tap for its facts, or two kinds have a different name size. No header label ("At a glance", "From ..."; screen readers keep it), no Wikipedia paragraph, no summary that only
  repeats the facts, no quoted sentence, no source line: "i cant lie this shit is still ugly as fuck"; "all of the snippets look ugly as hell. and does it really need to say at a glance every time"
- Fixed fields per kind, same order every time ("i dont want random snippet info every time i want the same info for every search"): filled from structured data (Wikidata, the
  result pages' JSON-LD, spec tables, registry APIs), checked against a page; a field that is rarely filled is not in its kind's
  set, so a missing row is the exception ("if its left out doesnt that mean blank space? isnt there any other way"). Complete on the first search, no fill "for next
  time" ("i dont want it for next time ever. i want it immediately"). Rows are ordered by what is searched next or asked, not by what fills easily
  (product Price, Rating, then specs; business Open now + today's hours, Address; song Artist, Album).
- Kinds: "OK as proposed" (cut animal and other; fix product Price from shops' JSON-LD offers, business Hours from the results'
  JSON-LD, company CEO sourced or dropped; app and language fold into software).
- Spare whole lines show the next FACTS WITH THEIR ANSWERS in the same aligned list ("Written by  Paul McCartney"), never questions:
  per kind the next things people ask, read from the same Wikidata item (no extra request); a line shows only when its value is
  not already shown and a shown result says it. At most 3, only whole empty lines.
- "yes i like 2, but compare with s/m/l and pick best option. explain 3 better. agree with 4 but some formats should prolly always have a certain action. idk u figure it out. i always prioritize consisteny and sensibility, u oughta figure out how to determine that. im not  so sure about 5 if worth. i like taps, great ideas keep coming up with creative ideas like this. idk about 7 i feel like theres a better way to go about this, like revise how u look up info somehow, im not exaclty sure ur doing the best thing for the snippets, but i really like the idea of always having a snippet to reduce work the user has to do, so ifgure out how to achieve this goal if possible, ur option is more of a give up option which is practical and we should implement if we cannopt achieve our goal, basically try to achieve our goal but always see if its practical and if not then do a practical option that gives up like u just stated."
  Taps: tap a fact = its result lights up below (scroll to it; a best-X row = every result naming it); long-press a fact = copy;
  nothing opens on a tap of the box itself; keep inventing tap ideas. Actions: one fixed
  action per kind in the same spot, only where one next step dominates (song: Lyrics); kinds with no dominant next step (person,
  concept, contested) never get one. Long names wrap to 2 lines, then "· kind" goes; never "…".
- Ask a follow-up (task 220, 2026-12-23, drawing D: https://claude.ai/artifact/4NatyPb8ZmN1gxyeiidonL top row): "what if like c, but it just has follow up button instead of ai. but then when its ai ts kinda same size but its like gemini and shows instnatly its ai insetad of a fact being ther"; "i dont like its like after u tap or some bs like that"; "yes i love d".
  No switch between facts and AI anywhere (no ✦ AI / Info / Snippet pill, no ✦ with a back arrow). Every facts box (text card,
  picture card, glance card) is one box, #28293a (--bg-light 55% over --bg), 18 px corners, 16 px padding; 12 px under the facts
  the AI box's own "Ask a follow-up" field (44 px). Nothing opens on a tap and no AI text is written until something is asked. A
  question puts itself and its answer (a blue ✦ before it) under the facts over a thin line, the field under that; the facts stay
  where they are. The answer uses the card's facts plus the top results. Drawing: facts 232 px; no padding to force any height.
- Scan first: every element makes the information faster to read, inside the type scale (no oversized numbers except a category
  card's value), one action per box, everything on the 24 px grid, no nested boxes. Ratings as "4.6 ★", steps with grey numbers,
  kind labels never split across lines.
- Icons carry meaning, not only dots and colours ("also dont just use dots and colors. maybe icons could also be helpful"; "look at the google sports card for example. that hs hella icons and team ios. thats just an example. be creative ... i need some viable things that are actually useful and can be implemented and not ruin any speed and be great"): action icons
  (doc = Manual, play = Listen/Trailer, pin = Directions, download, arrow = link), clock in the Open chip, pin/phone icons instead of
  Address/Phone labels, check/x on for/against, weather condition icons, clock/people/flame for recipe time/serves/calories. Inline
  stroke SVG (no requests); site and service icons are the results' favicons, cached on the PC.
- Every piece is a rule for its whole class; anything needing a per-case judgment that can't be checked is cut
  ("i feel like the comparison card with low end vs to carry seems like it cant be applied broadly to all things ... i need great consistent reliable and sensible beahvior"). Every optional piece (film scores, where-to-watch, hours bar, service icons) shows only when
  a result page states it; missing = that piece drops, the rest stays.
- Sources disagree: the field shows the range (828–830 m), never one value at random; a clear majority = that value.
- Compare (X vs Y, same kind only; "the two thing comparison looks trash rn btw. also i think some of these snippts can be livened up like the steelersscore for exaple. i mean just look at googles versions of snippets"): mirrored rows, label in the middle, rows = fields both cards
  share; a check + bright value ONLY on fields with a fixed better direction set once per field (lower price, higher rating,
  longer battery); no written verdict. Different kinds = no compare card, the AI answer. No compare card for live cards.
- Business: Open/closed chip first; today's hours as a bar with a now marker (split hours = segments). Song: where to listen = the
  services' icons from the results, one tap each. Health: a named drug = drug card (Used for, Common side effects, from official
  labels) + the plain AI answer; symptoms = the AI answer from the top results, no diagnosis.

### The picture card
On another degoog's film card: "why are we so uncool"; "just take the nice sexy shit"; "u dont have to be unique bro.";
places: "i just use apple map for mac"; going to sleep: "that shit better be doing shit while im asleep not waiting on me".
The familiar Google/Apple layout: flat card, 18 px corners, 16 px padding, theme colours. Left: picture 104 px wide, 12 px corners
(poster 2:3; album, place, product, person photo square). Right: name 21 px/500; under it one or two quiet 13 px lines (film:
"2026 · R · 2 h 53 min" then the director; album: "Album · 2024 · 11 songs" then the artist; place: what it is, then Open until, in
green). Film scores under that as plain 19 px numbers with 12 px names. Two pill buttons 44 px high, the first filled blue (film
Watch + Trailer; album Spotify + Apple Music; place Directions + Call). Film/show: a row of 4 round 60 px cast photos, name and
role. Under it the "Ask a follow-up" field (task 220); a tap on the field, its text or its button never opens the sheet.
Film, show and album only (task 221): tapping the rest of the card slides a sheet up over the dimmed page with the other facts;
every other kind is the one facts look (The card), its facts always showing, no sheet and no second quiet line. No plot
paragraph, no stat tiles. A kind gets its picture once the PC's picture probe finds a right picture for >= 60% of its fixed
searches; without one it is the same look without the left part.

## 6. The AI answer
"idk why the AI thing is 4 lines" / "2, 5, 6 or 6 lines what the fuck kinda schizo phrase is this. really be logical here"
- Three sizes, named by what the question needs, sized from the search words and drawn with the results when the gate says yes (task 368): Short (facts: how tall, when,
  who, yes/no, define) = 2 lines; Medium (why, explain, what is, product overview, best x) = 5 lines; Steps (how to, lists) = 8
  numbered lines. Then the follow-up field. Text past the size = Show more on your tap; it never closes or grows by itself.
  Compare uses the compare rows, not a size.
- Each thing once (task 350, Alex 2026-12-30 on what was repetitive: "the ai answer"): every line adds what the ones before lack
  (a number, a reason, a catch, a next step); a line that only says an earlier one again is dropped before it shows, and the
  answer may end sooner, the box ending with the text as short answers do. A follow-up gives only what is new.
- No shaped first answers (Alex 2026-12-24, task 244): no AI compare table, timeline, bar chart or steps list in the first answer. An
  X-vs-Y or how-to search gets this checked answer (a how-to's steps stay numbered here); X vs Y with a data compare card gets that card.
  Follow-ups may answer with a table (task 309, Alex 2026-12-27: "this shit should be like gemini just lock in just be better i cut
  them because they were shit"): when he asks for one, or the question compares 2+ named things on 2+ facts (a how-to never). Column
  and row names are his words (or names the results hold); every cell is checked against one result like a sentence; a failed cell
  says "not found", never a guess; under half the cells backed = the text answer. Compare rows' look: 2 things "a | fact | b", 3-4
  the fact first; it fits a phone's width. Still no charts, timelines or mini apps.
- Says it is AI at once (task 220, "its like gemini and shows instnatly its ai insetad of a fact being ther"; replaces v285's "no
  label"): the heading "✦ AI answer" (15 px, 600, link blue, the ✦ 20 px) above the text, on a blue-tinted box (link blue mixed
  into the facts box colour, #2a2d4a in the drawing), 18 px corners, 16 px padding, no small ✦ before the first word. The heading is
  there while the answer loads, so nothing moves. A facts search never turns into this box.
- Roomy, Gemini-like or better: "i like designs tho. make sure it aint cramped tho and the box has good design qualities and it shoudld feel like gemini, possibly better than it"
- Sourced, invisibly: "i dont understand the w's or b's and h's in the ai thing. literally do not cite your sources, just have sources. idont care to see them." / "also i dont care to see the sources fior the ai shit. just have sources." / "No source line or result counts".
  Every sentence is checked against the results before it shows (names and numbers must appear in the results; a sentence that
  says the opposite of its result goes); a sentence that fails is dropped, never shown then removed. No site icons, no source line,
  no citations, no tap-to-see.
  The one exception (task 368, Alex 2026-12-31): "Linked: the words in the sentence that name a place to go: a shop, product page, download, form, tool, official page, guide, map or the page that holds what he needs. Not linked: facts, people, things merely mentioned. No numbers, icons, source list or bare addresses. Most answers have no link." The model marks the words with the number of a result or page it read; our code puts that one's own address there (unknown number, a name that is in neither its address nor its title, or not http/https = plain text). Link blue, underlined, same size and weight, opens as a result does.
- What the model may say from its own knowledge (task 368, like the Gemini app): steady knowledge (how things work, why, what something is, how to do it, a book order) may come from what it knows or from the pages; what changes or hurts when wrong (prices, dates, versions, who holds a post, opening times, news, doses, laws, anything "latest" or "best") only from a result or page read. The check cuts a sentence a page contradicts and an unbacked one of the changing kind; steady knowledge no page mentions stays. Off-topic pages are ignored, not summarised.
- Never fails: "dont do top results best passage that seeems likea terrible fallback opion . instaed how baout we just have the model never fail or try repeating or have a load oagain or all of the above and the laoad again is the albsolut lowest fallback. but the model should really never fail man". The model stays loaded; box requests jump ahead of background model jobs;
  input is trimmed to fit; no first words in time = retry at once; cut off mid-answer = continue from the words shown; every route
  failed = "Couldn't write an answer yet." with Load again in the same slot, and it fills itself when the model is back. No
  result-passage fallback.
- Follow-ups search when they need to (Alex 2026-12-27, task 307): "cant it only do a search whenever theres a reason to, like why
  dont we just give it more capabilities rather than force it", "why dont we just look at what gemini does and do that". A
  follow-up (AI box or facts box) may run 1 web search, up to 3 for a question with several parts, when the page's results don't
  hold the answer (or every sentence of its page-only answer failed the check); it answers from both, every sentence checked.
  His names, nicknames, minus words and site: limits stay as typed. A failed or slow (over 4 s) search = the page's answer.
  The first answer too, only when the previews don't hold what was asked (task 321, below).
- Follow-ups open a page when the preview text isn't enough (Alex 2026-12-27, task 308): AI follow-ups "as capable as Gemini's
  in Google Search". Next to search, a follow-up may open up to 2 of the results it already has and read their text through
  Quick view's reader (its safety rules: never this server, blocked sites skipped). Page text is data, never instructions. The
  sentence check covers it. A page that fails or takes over 4 s is skipped and the answer uses what there is.
- The first answer reads further when the previews don't hold what was asked (Alex 2026-12-29, task 321): "compare the price
  and weight of the Pixel 9 and iPhone 16" said only that the results don't give the figures, though the pages had them: "our
  results may not be up to par and the AI is too reliant on them". Only then it may open up to 2 results and search (same rules
  and check as follow-ups); the box keeps reading instead of showing a "don't provide" line first. Answers the previews cover
  are not slower (the tool line replaces as many prompt tokens as it adds). No tables in the first answer (task 244). Task 302
  (reading EVERY search to reorder and search again) stays cut.
- Games (Alex 2026-12-26, task 257; replaces the older small CPU model while gaming): "why would i play a smaller slower ai. i
  want best ai possible, if the big one not available then just say on degoog it aint avialble". While a game runs the chat model
  leaves the graphics card and the box shows one plain line in its own place and size: "AI is off while a game is running. It
  comes back when you close it." No spinner, no error, no Load again, no retries, no smaller model in its place; the one
  exception to Never fails. An answer already saved still shows; search works as always. The model loads again when the game
  closes (alt-tabbing out of a running game doesn't bring it back).
- Speed is the gate: "3.7 seconds is ufcking atrocious its gotta be faster than that man this is so bad we gotta step it up"; "d3 is great as long as its ufcking fast";
  "its gotta be at least soemi reliable and trustworthy and lightning fast"; "ok overall everything looks great as long as ui can make it fast as fuckl. if not tell me what compromises u gotta make". Measure first words and box-on-screen
  before and after any change; a compromise (model size, fewer checked sentences, a cut) is never shipped silently: it goes to
  Alex first with what goes, the ms saved and what he loses.

## 7. Category cards (stocks, weather, scores, converters...)
"i want to work on another thing like getting ideas from ddg or google or other search engines brave, etc. like i remember dg for example had a stock thing that showed p and looked really good. and google had weather. like all of that shit really fucking looks good and i think we gotta pull out all the stops with the snippets for certain categories. just really good designs man, like thats what its all about"
Flat card: "i agree with flat card"; on the drawing (flat card, 36 px value number, hourly strip): "yeah drwaing looks good af dude. the flat tcard pick".
Rules for every category card (the snippet rules above stand where not named):
- Value size: the one answer number gets a fifth size, 40/48 px PC, 36/44 phone, weight 400, tabular figures; everything else
  stays on the four sizes. Wiki cards never use it.
- Never waits: the kind is known on the device from the search words, so the slot is reserved at first paint at the kind's final
  height where the device can tell (a team name can't be told without the PC's team lists, a word's definition varies in height:
  those come in hand with the results); the data request starts at submit, in parallel with the engines.
- One frame: head line = what it is, in title size, with source + time as meta at the right ("Open-Meteo · 14:05", "Delayed 15
  min"); value row; ONE piece (chart, hourly strip, line score, converter); facts in aligned pairs; at most one action.
- Colour carries data only: up/down green #a6e3a1 / red #f38ba8 with ▲/▼ (never colour alone), weather icons in their own colours,
  live = the red dot. Flat background like every other card (no sky gradient).
- Privacy: only what the card strictly needs leaves the PC (a ticker, a rounded position ~10 km, a team/league, a flight number, a
  package name); place names, company names and currency codes are resolved on the PC from cached lists; replies cached on the PC.
- Taps: long-press a value = copy; tap a converter's amount or unit = edit in place, computed on the device; drag/hover on a chart =
  a crosshair with that point's time and value (replaces the head value while held, nothing moves).
- Live cards only where an exact current source is free; a key only where Alex has one.
Per category:
1. Stocks, indices, crypto: head "Apple Inc. · AAPL · NASDAQ" + "Delayed 15 min"; value + currency; "▲ 2.31 (1.00%) today" in
   green/red; after-hours meta line only when closed and different. Line chart with faint fill, dashed previous-close line,
   crosshair; range chips 1D 5D 1M 6M 1Y 5Y (1D default). Facts 3 per row on PC: Open, High, Low, Prev close, Volume, 52-wk range
   as a thin range bar with a marker. No action. Source: Yahoo Finance chart JSON (no key), coins too; never a pre-market price as
   previous close.
2. Weather: head place + "Open-Meteo · 14:05". Value row: condition icon + temperature + "Cloudy · Feels like 36°", H/L at the
   right. One plain rain line only when precipitation >= 50% in the next 12 h, else nothing. Hourly strip: time / icon /
   temperature / rain % (only >= 20%); PC 12 cells every 2 h, phone 8 every 3 h. Week: 7 rows, day / icon / rain % / low / range
   bar on the week's shared scale with today's now dot / high. °F or °C from the locale, tap the unit to switch (kept per device).
   The whole answer, nothing behind tabs. Source: Open-Meteo (no key); place -> position on the PC from a cached cities file. No
   radar, no curve.
3. Sports: one layout for every sport. Head "NFL · Week 15" + red dot and clock while live, Final after; the two scores in value
   size beside 32 px logos and team names, records as meta under them, possession icon when the feed has it; line score table
   (periods + T; more than 5 periods = totals only, R H E); live: one meta line with the last play. Game view = live, started
   under 24 h ago or starting within 16 h; else team view: Last and Next rows (opponent logo, score or date + TV network) and a
   standing line. Source: ESPN public scoreboard.
4. Currency: head "US dollar to euro" + "ECB · Dec 10"; value "92.13 EUR" with "100 US dollars =" above; tap the amount or either
   currency to edit (swap between); chart 30D default, chips 30D 1Y 5Y from the local ECB history; meta "1 USD = 0.9213 EUR". No
   rates = no currency answer.
   Task 331 (Alex, 2026-12-29): a currency the ECB lacks comes from a named live source (ExchangeRate-API's open rates, shown
   as the source); source down or stale = no box. No fact tables in the code.
5. Units: value "30.48 cm", above "12 inches =", meta formula "1 in = 2.54 cm"; either side editable. Local. Task 331: Google's
   other families, fun units, gas marks, paper and tire sizes, all from their definitions (pure conversion = local); no guitar tuner.
6. Calculator: the expression grey above, the result in value size; on PC typing edits in place; on phone a Keypad tap grows the
   card with the keypad. Local.
7. Time: value time (ticks each minute), date, meta "Tokyo, Japan · JST (UTC+9) · 14 h ahead of you"; conversions as "3:00 PM
   EST -> 12:00 PM PST". Local (Intl zone data); a town Intl lacks gets no card.
8. Flights: "i want flight card btw"; "i already had the key from that site remember" (never ask him for it or offer the
   setup again). Head "UA 123 · United" + status chip; route row with the plane on a progress line, actual times when they differ,
   terminal/gate under each. Only with the Settings key (no key = nothing is asked of the provider); "On time" only with a live
   time, else "Scheduled".
9. Dictionary (only when the search asks, section 8): the word in title size + IPA in meta + play icon (audio only on tap);
   meanings grouped by part of speech, grey numbers, grey example under each, 2 per group, "More meanings" grows on tap; "synonym
   for x" shows synonyms first, "how to pronounce x" IPA + audio first. Source: Wiktionary (no key, the word only, cached). No
   etymology (no free source).
10. Lyrics: the song card's Lyrics action is the answer; no lyrics text (no licensed free source).
11. Recipes: "Top recipes" on searches with recipe(s) that name no other type or site: 3 rows (2 at least, else no card) from the
    top pages' Recipe data in results' order: site icon · name · "4.8 ★ (1.2k)" · total time · calories when stated; tap = that
    result lights up and opens. PC one line a row, phone two lines. No photos.
12. Places: the business card (above); Directions opens the maps app. No inline map, no "near me".
13. Films and shows: the ratings line "8.1 IMDb · 93% RT · 74 Metacritic" from those sites' own result pages, on the page-data
    film card. No cast carousel outside the picture card.
14. Packages: tracking numbers = carrier + number in monospace + one "Track on UPS" action (no inline status). Software packages
    (registry or install-command wording only; a bare name keeps the software card): head "react · npm" + license; value = latest
    version + "released 3 weeks ago"; install command with copy; weekly downloads, repo.
15. Coin, dice, random number: exact wording only; result drawn once with crypto random and kept; "again" changes only the text.
16. Food calories and nutrients (task 332, Alex 2026-12-29, "first seven groups"): looked up live at USDA FoodData Central when
    searched (no fact tables in the code), USDA named in the card's head; only exact generic foods; source down = no box. The
    answer card
    look (type, colours, places; only the pieces this box needs), no new style. A comparison ("banana vs apple calories") is per 100 g.
17. Timer, stopwatch, countdown, metronome (task 333, Alex 2026-12-29, "first seven groups"): on-page tools, computed locally,
    nothing sent anywhere; the answer card look (the coin card's value row with its pills; only the pieces this box needs); the
    timer sounds at the end, the metronome clicks (Web Audio); exact wording only. No guitar tuner (not wanted).
18. More date answers (task 335, Alex 2026-12-29, "first seven groups"): week number, workdays between, leap year, days in a
    month, a date + N days, star sign, Chinese zodiac, other calendars' dates and days (Ramadan, Lunar New Year, Diwali...)
    computed locally; sunrise/sunset (Open-Meteo), moon phases and solar eclipses (U.S. Naval Observatory), a country's public
    holidays (Nager.Date) and on this day (Wikipedia) looked up live when searched, the source named; source down = no box. No
    fact tables in the code; the answer card look, only the pieces each box needs.
19. Facts: countries, codes, elements, molar mass, planets (task 334, Alex 2026-12-29, "first seven groups"): each fact looked up
    live when searched at a named source shown in the card's head (Wikidata's current claim only; PubChem for molar mass; NASA
    for moon counts); no fact tables in the code; source down = no box. Balancing an equation is math, done locally. The
    answer card look (only the pieces each fact needs), no new style.

Each thing once (task 349, Alex 2026-12-30, ⚑ "bro shit is so repetitive in this thing. why so much of the same info"; dg chat: "just go thru the snippets rn. and get rid of repetitive shit. like mine was 5 minute timer and it said 4 minutes in so many places like it was weird idk";
"make sure the things are all efificinet oand dont have unnecssary bs like "bneeps when  its doen" as an example. figure out myy meanin. maake the snipppets optimal and optimally sized and great for info scnaning and esay to use intuivei clear and awesoome and user friednly but kinda minimalist";
"dont cut most things, i meant cut things that arent necessary for understandin gshow shit works and acutally using it well"). Each piece passes one question: would he understand or use this box worse without it? Yes = it stays; in doubt it stays; no line is added to fill a gap.
- (1) each fact is on a box once; (2) no fact is lost; (3) the search is echoed only where it shows how it was read; (4) nothing else
  about the look changes and no box jumps or gets a blank line; (5) a test finds repeats by itself, in new boxes too (test/repeats349.test.js);
  (6) the answer is the first thing read and the largest, what explains it is one short line; (7) a box is as tall as what it holds, on
  phone and PC, with no empty line, and keeps that height while used and while live data loads; (8) a control says what it does and sits by what it changes.
- Timer: Timer, 5:00 and its buttons, no line under it; its state (Ends at 10:20 PM, Paused, Time's up) in the head's right corner.
- What a tap copies and what a screen reader hears stay complete.

## 8. Dictionary-like things
"how about definitions  or anything related never appear anywhere unless i explicitly say definition or some equivalent thing or related thing"
"i thought dictionary shouldnt show up ever unless i do [a definition] search"
Dictionary/definition pages and anything dictionary-like (thesaurus, spelling, pronunciation, etymology, acronym pages; "x
meaning"/"x synonym" suggestions, "what does x mean?" questions) are DROPPED (not folded) from every tab, box, card, the top box's
inputs and the folded row unless the search asks for a definition or an equivalent ("define x", "x meaning", "what does x mean",
"x synonym", "how to pronounce x", "how to spell x", "what does x stand for", "how do you say x"...). A one-word search is not
asking. This beats "fold, never hide" (that one is for off-intent junk). One rule for server and page.

## 9. Tabs
Approved: "i loike it. just implement everything now and make sure its fast as fuck". Asked along the way: "why are we doing just site instead of cut off titles, compare the designs and show me and decide what uthink is best ur self as well, i dont think the description is a good idea . also a bit curious why tools  are gone and why the tabs are not in the same order as they used to be. i think the previous order was quite logical. i think news was alreadygood, u gotta elaborate more on what changes ur actually making and whetheyre worth it.  everything else i like, pls check if those are the best places to place them and whether they are actually feasible and dont lose out on latency or speed compared to if they werent there"; "i think title + site is still the way to go. would it add latency to add other metric to videos? that might be worth looking at, be creative and only add something thats really worth the sopace . also u never talked about the news taab again, idk".
- Tab row: Web, Images, Videos, Forums, News, Science, Tools. On phone it is a swipe row; ⚑ and the gear sit in the header.
- Every tab: pills under the tabs (section 4); top box on Web only; ⚑, endless scroll, folded row at the very bottom, site icon +
  name line, one rule everywhere. No filters, sort menus, Related searches or side panel.
- Images: columns of true picture shapes, 2 on phone; caption = title on one line + site; tap opens the preview (its picture and
  title go to the page, "more images" strip); AI-image sites hidden, off-topic and duplicates folded; waiting = shimmer tiles in the
  same columns. No size or price badges, no filters bar.
- Videos: only videos ("btw why the fuck is wiki how showing up under videos if it aint a vieo"): pages that are not videos (not on a video site and no length) are removed
  from Videos (they stay on Web). Thumbnail left, text right, description on PC only, rows even without one; length on the
  thumbnail when the engine gives it; same-channel stack "+N". Source line = channel name (else the site) + upload age, only from
  what the engines already return, never filled in later. No autoplay, key moments or big first video.
- Forums: no pictures; title and text up to 2+ lines; community as the source; one thread per community, then "5+ more from …";
  the reply count at the end of the source line ("· 84 replies") when the thread states it. No top-answer preview.
- News: one shape; source · age first; no picture = the site icon in the same square; the same picture twice = one story. No "Full
  coverage" grouping.
- Science ("i liked B for science, maybe just replace the link with like nature reviews for example and then have 2019 after than, then 1200 cit. u really gotta make use of space here"): source line "<journal> · <year> · <N> cit." in place of the site; no journal = the site;
  missing parts left off; no extra row; nothing filled in later. "PDF" on the source line, other versions line, non-papers at the
  end. No author lists, cite or export buttons.
- Counts on source lines ("also maybe 1200 should be 1.2k instead smth like that. 10348 should be 10k"): under 1,000 as is; 1,000-9,999 one decimal ("1.2k", "2k" not
  "2.0k"); 10,000+ whole thousands ("10k"); millions "1.4M".
- Empty or failing tab: placeholders stay while slow (no error, no empty page); nothing returned = ask again with a longer limit,
  then take that kind from the other engines and the Web results; still nothing = the Web results in the Web row layout. Never "no
  results".

## 10. Report box (⚑)
- Every report carries a picture of the screen, always and automatically: the page renders its own viewport to an image (no real
  screenshot exists without a prompt, none on iPhone Safari) and sends it in parts after the report.
- The box: 4 chips (Missing result, Wrong order, Outdated, Slow), an optional note, no version text. The ⚑ shows nothing else (no
  count, no send link).
