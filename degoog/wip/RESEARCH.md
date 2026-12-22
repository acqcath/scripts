# Why searches fail, and how degoog beats it (2026-12-22, control chat; Alex asked for overarching fixes + finishing touches)

How it was made: 9 collecting passes (~280 web calls), degoog's code read and run. Most pages came through a summarising fetcher:
check a quote before publishing it. A separate agent checked the 20 main claims at their sources: 19 held, 1 was partly wrong; that one and the caveats it raised are corrected here. Counts = accounts found, not how often it happens. Complainers and power users are
over-represented. Not reached: Reddit pages, app reviews, first-hand accounts from parents, ADHD, dyslexia, motor. New kinds had
slowed to small ones (round 2: six, each 1-2 accounts), not fully stopped.

## The one idea
Google's order is good and degoog has never beaten it by re-judging: relLead 11 wins / 15 losses, answerFirst 2 / 6 (probe m89),
server order 652/1590 vs Google 665/1590 (GATE v329). What people hate is different: a result that BREAKS what they asked, shown as if
it fits, and an engine that never says so. So: **Google picks the order; degoog proves what is broken, removes it, goes and
finds what is missing, and says so.** Act on provable breaks only, never on taste.

## Failures, ranked (how common x how much it hurts x fit with Alex's reports)
| # | Failure | Evidence | degoog today | Proof |
|---|---|---|---|---|
| 1 | Words, quotes, minus, exact codes ignored, silently | 15+ people: [ProZ](https://www.proz.com/forum/internet_for_translators/354422-help_google_search_is_becoming_too_smart_to_be_useful_for_exact_matches.html) [Brave](https://community.brave.app/t/brave-search-exclude-terms-not-excluded/472814) [Bing](https://learn.microsoft.com/en-us/answers/questions/5794075/minus-symbol-no-longer-excludes-that-word-in-bing) [Google Shopping](https://support.google.com/websearch/thread/12042096/why-can-t-i-exclude-words-from-a-search?hl=en) [parts](https://bobistheoilguy.com/forums/threads/searching-on-google-for-parts-has-become-nearly-useless.356685/) | FAILS | run on core.js: `headphones -bluetooth` -> words [headphones, bluetooth], a page titled "Best Bluetooth headphones" matches 1.0; `F#` leaves no word; `AR05CA-LF` loses -LF; `python 3.13 asyncio` accepts a Python 2.7 page. Only `site:` is enforced (siteOnly) |
| 2 | AI answer fuses two people/things or flips the meaning | 5: [von Trapp](https://www.upworthy.com/google-search-mariavon-trapp-ai-overview-wrong-ex1/?nb=1) [Dave Barry](https://hn.svelte.dev/item/44615801) [Casting Crowns](https://community.brave.app/t/brave-search-results-are-often-poorly-supported-and-actually-misleading-if-the-searcher-trusts-and-doesnt-investigate-further/650929) [restaurant](https://futurism.com/local-restaurant-exhausted-google-ai) | FAILS | run on aiwWhy with two made-up namesakes: "Humor writer X died in 2016" (the other X did) is SHOWN; "X has not published a book" is SHOWN though a result says X did. It pools numbers and names of all results |
| 3 | Wrong kind of page first (thread, encyclopedia, shop, listicle) | [HN](https://news.ycombinator.com/item?id=29772136&p=4) [Apple](https://discussions.apple.com/thread/256000195) and the opposite, people adding "reddit" [HN](https://news.ycombinator.com/item?id=27048587); Alex's reports | FAILS | queryIntent is computed and "moves nothing"; task 159 (3) |
| 4 | SEO, affiliate and AI filler, small expert sites buried | [HouseFresh](https://housefresh.com/how-google-decimated-housefresh/) [danluu](https://danluu.com/seo-spam/) [study](https://gwern.net/doc/technology/google/2024-bevendorff.pdf) | PARTLY | public lists hit 14/351 on the spam replay (ANTISEO.md); a learned score was cut for lack of labels |
| 5 | Wrong meaning / popular thing swallows the rare one | [dev.to](https://dev.to/ben/what-are-the-hardest-coding-terms-to-search-for-2n9n/comments) [gwern](https://gwern.net/search-case-studies) | PARTLY | pills; only names with a Wikipedia article; task 158 running |
| 6 | The page exists but isn't in the list | [tbray](https://www.tbray.org/ongoing/When/201x/2018/01/15/Google-is-losing-its-memory) [Tildes](https://tildes.net/~tech/1hm5/duckduckgo_seems_like_a_significantly_worse_search_engine_than_google_despite_seo_bloat_and_i_think) [neosmart](https://neosmart.net/blog/on-the-growing-intentional-uselessness-of-google-search-results/) | PARTLY | widen asks again only when < 3 results score on topic; one wording, two sources |
| 7 | Middleman or scam above the official page | [UK ETA, 3 paid too much](https://community.ricksteves.com/travel-forum/england/be-very-careful-with-the-eta) [airline number](https://abc7news.com/20034320/) | PARTLY | a site is lifted only when the search is its name; nothing for visa, support number, download, login |
| 8 | Old page or fake fresh date, wrong version | [HN](https://news.ycombinator.com/item?id=30083783) [forum](https://singletrackworld.com/forum/off-topic/goggle-search-showing-old-forum-posts-with-current-date/) [Postgres](https://www.postgresql.org/message-id/17311-5e69a8b76e085208@postgresql.org) | PARTLY | only "best 20XX" titles; versions unchecked (row 1) |
| 9 | Can't find again what you found before | [study](https://people.csail.mit.edu/teevan/work/publications/papers/sigir07.pdf) [study](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/uist07.pdf) | PARTLY | /refind exists but Personalized is off by default, so nothing is kept |
| 10 | Wrong language, region, closed or stale local facts | 9 people [HN](https://hn.nuxt.dev/item/46413348) [Kagi](https://kagifeedback.org/d/4631-kagi-fails-to-bring-up-locally-relevant-results) [closed places](https://tech.yahoo.com/apps/articles/google-maps-keeps-surfacing-closed-124610747.html) | UNKNOWN | searches leave through WARP, so the region the engines see is not measured: exam rows below |
| 11 | Autocorrect overrides a real name | [flyer](https://forums.flyer.co.uk/viewtopic.php?t=72414) [HN](https://news.ycombinator.com/item?id=30733593) | PARTLY | kept words are never overridden, results must back a fix; joined/informal words queued |
| 12 | Dead page | [cache removed](https://mjtsai.com/blog/2024/02/02/google-removes-cache-link-from-search-results/); [38% of 2013 pages gone](https://www.pewresearch.org/data-labs/2024/05/17/when-online-content-disappears/markdown) | PARTLY | archived copy in the menu, not offered when dead |
| 13 | Clutter, jumps, slowness, AI pictures, copies, one site filling the page | page and engine threads | BEATS IT (jumps, clutter, AI pictures, crowding); speed measured on the feed | FEATURES 1, 7, 14, 22 |

Also seen: metasearch dies by blocked engines and by weak engines let into the top (SearXNG threads
[1](https://github.com/searxng/searxng/discussions/5828) [2](https://github.com/searxng/searxng/discussions/5651)): keep two strong ones, use others only for rescue.
**Startpage is not pure Google:** it says it submits to Google and Bing ([source](https://www.ssdnodes.com/learn/searxng-vs-startpage-vs-duckduckgo)); one outside test
of 20 searches found 81% of its results from sites Google itself ranked (same exact page: 58%) ([test](https://www.patharoundtheworld.com/startpage-review/)). degoog's code treats every Startpage position as Google's.

Last researcher in (spam and quality, read pages): ignored or rewritten words were its most repeated complaint too (8+), then copies and
scrapers (5+), spammed or auto-translated forum pages (5+; Reddit's carry `?tl=` in the address: same thread, fold to the original), stale or fake
dates (4). One report says signed-out Google stops after 3 pages since about 16 Dec 2026 ([source](https://www.androidheadlines.com/2026/12/google-limits-signed-out-search-results-three-pages.html)):
check whether Startpage's depth, so endless scroll, changed.

## Theory that decides the design
- Models can't be trusted with "not": NevIR (random = 25%) most embeddings 6-23% (one 39%), 1.5-3B list-ranking models 11-26% (7B up to 46%), the better rerankers 43-65% ([paper](https://arxiv.org/html/2502.13506v3)). => exclusions, codes, versions are checked by plain code.
- Always asking several wordings hurt: Hit@10 51 -> 44-48% and +0.89 s ([paper](https://arxiv.org/html/2603.02153v1)); model expansion cost up to 14 points for one vector retriever on subjects the model did not know, while keyword search mostly still gained ([paper](https://arxiv.org/html/2505.12694v1)); yet rewriting helped most where the first try found nothing ([Taobao](https://arxiv.org/html/2311.03758v3)). => a second try only after a proven miss.
- About 40% of searches led to a page the same person had opened before; repeat clicks 88% when its place held vs 53% when it moved; mean 94 s vs 192 s, median 6 s vs 26 s (old, correlational). Holding remembered results in place while adding new ones: 45.6 s vs 70.9 s when merged naively.
- AI-text detectors flagged 61% of non-native essays ([paper](https://arxiv.org/html/2304.02819v3)). => never filter on "looks AI".
- Model judges overrate and prefer model-made orders ([paper](https://arxiv.org/pdf/2503.19092)). => the exam is checkable facts, not a model's opinion.
- Disagreement: rewriting (above); fusion helped in TREC 2025, not in the company deployment.

## The plan: five overarching pieces
DECIDED by Alex 2026-12-22: piece 4 is out; no "nothing fits" line and no grey note (touch 2 is out); no extra engine in the Second Try. The rest stands.
1. **The Check** (rows 1, 3, 5, 7, 8). One reading of the search, by code, before the engines: required words (rarest and code-like first), exact
   phrases, exclusions ("-x", "without x"), limits (version, year, size, price), the kind of page wanted. Every result, box, tab and AI answer is judged by it:
   breaks / holds / can't tell. Breaks = out (excluded word) or folded; holds and can't tell stay in Google's order. Nothing holds = one quiet
   line, "no page shows exactly X, closest below". Replaces the one-word rule in relPass. Routes: bigger model judges all (slow, bad at "not"); fetch every page (slow,
   blocked); leave it (tested: fails); PICK plain code on title, address, snippet. Speed ~0, privacy none. Risk: a snippet leaves the word out, so "missing" alone never folds.
   Proof: excluded words shown 0; exam rows held up >= 20%. Kill: any right result lost on the replay set, or > 1 in 50 searches folds a page that did fit.
2. **The Second Try** (rows 6, 1, 11). When The Check proves a miss (nothing holds the rare word, phrase or limit; the list is about something else), degoog
   asks once more with the one change that fits: the missing word forced, a phrase loosened, words split or joined, question words dropped, the official or forum
   side, or one independent index. Only results that hold MORE of the search join, before paint, else with the next batch. Cases visible in the
   words alone are asked at the same time as the first try. Replaces widen. Routes: always several wordings (measured worse); model rewrite always (worse on names); PICK gated. Speed: 0 on good searches,
   one engine round (p50 ~650 ms) on failed ones. Privacy: same engines; an extra index is a new party, rescue only. Risk: twice the asks on failed searches, so blocks.
   Proof: failed searches that end with a page holding everything, +30 points. Kill: fires on > 15% of searches, or p90 of good ones moves.
3. **Answers you can trust** (row 2). A sentence is shown only if ONE result supports all of it, about the same person or thing, with the same yes/no; namesakes are kept apart; else
   it goes, and with nothing left the box says what is known. Routes: a second model checks (slow, same weakness); citations (don't stop fusing, Alex doesn't want them); PICK per-result check. Speed ~0. Risk: good sentences built from two
   results drop. Proof: 0 of 40 namesake/negation traps shown. Kill: > 25% of right sentences lost.
4. **It remembers** (row 9). A page you opened for a search keeps its place next time, marked quietly; new results come around it. On the PC only. Needs a yes from Alex: the
   history is off today. Not a taste profile, so no bubble. Proof: 0 opened pages lost on a repeated search. Kill: repeats < 5% of his searches.
5. **The Exam** (all rows). The searches below run through the real pipeline before each release and weekly; each row says what must and must not be there, so code marks it, no model. A
   drop blocks the release. It joins task 159's set. Kill: rows flip by themselves > 10% week to week.
Order: 5 with 1, then 3, then 2, then 4.

### Attack on the plan (kept honest)
- Biggest risk: The Check becomes one more pile of word rules. Guard: it may only act on what the person typed or an exam row.
- "Kind of page" is the weak part of 1: it is judgement, not proof. It ships last, from task 159's measurements, or not at all.
- 1 can't see inside pages: snippets only. Reading the top pages would be better but adds ~756 ms (product reads, p50): only for quoted phrases, after paint, to mark, never to reorder.
- Remove: answerFirst (task 169), widen and the one-word rule once 1 and 2 beat them. No new knobs.

### What degoog can't fix
It has no index. A page neither engine has, blocks by engines, made-up reviews that read well, wrong hours nobody corrected. Closest: say it plainly, one rescue index, archive, the business's own site.

## Finishing touches (each needs a real reason; best first)
1. Tap a result and land on the sentence that matched, highlighted (long pages: P1-P6 in the [forum study](https://arxiv.org/pdf/2602.18623)).
2. A result that lacks one of your words says so in grey: "no mention of tamar". People [asked for exactly this honesty](https://www.rba.co.uk/wordpress/2018/08/28/google-offers-to-include-missing-terms/).
3. The real official site carries a small mark on visa, support, login and download searches; a phone number shows only from it.
4. A dead page opens its archived copy by itself.
5. "Best X" lists fold into one row ([Kagi](https://blog.kagi.com/kagi-features)).
6. Docs open at the current version, unless you named one.
7. Back returns to the exact spot, always (thin evidence; check it on his iPhone first).
8. One heading per result, title first, for screen readers ([AppleVis](https://www.applevis.com/comment/108426)).
Already there: hide a site, AI pictures out, archived copy, quick view, no jumps. Queued: short dates, reply counts.

## The Exam: public searches (search | must show in the top results | must not show)
Never Alex's own. Some come from the accounts above, the rest are made up. A word rule can be marked by code; "first" = the first result's site. Rows naming a kind of page need a site or page-type list before code can mark them.


**exact words, phrases, codes**

1. broad beans eleonora tamar organics | eleonora
2. raspberry pi 5 "undervoltage detected" nvme | undervoltage
3. "i luv argu" | i luv argu / says none
4. "the mitochondria is the powerhouse of the cell" origin | powerhouse of the cell
5. AR05CA-LF datasheet | AR05CA
6. MS3015S20-27SZ connector | 20-27SZ
7. 3c0614109aj abs module | 3c0614109aj
8. LM317T pinout | LM317T
9. 0x80070057 windows update | 0x80070057
10. TypeError: 'NoneType' object is not subscriptable json.loads | NoneType, subscriptable
11. ERESOLVE unable to resolve dependency tree npm | ERESOLVE
12. WH-1000XM5 replacement ear pads | XM5
13. Cardone 22242 | 22242
14. RFC 9110 section 15.5 | 9110

**code symbols**

15. F# pattern matching | F#
16. what does ?? mean in javascript | nullish
17. => meaning php | arrow
18. -webkit-overflow-scrolling | overflow-scrolling
19. C++ std::span vs string_view | span
20. .NET 9 breaking changes | .NET 9
21. c# record vs class | record
22. git rebase --onto example | onto

**left out words**

23. headphones -bluetooth | headphones | bluetooth
24. python pdf library -pypdf | pdf | pypdf
25. hourglass brunette -Kardashian | | Kardashian
26. Oracle APEX -salesforce | APEX | salesforce
27. jaguar -car -cars | jaguar | car
28. headphones without bluetooth | wired
29. chocolate cake no eggs no dairy | egg-free or vegan
30. laptop without touchscreen | non-touch
31. phone without camera | no camera
32. pasta sauce no tomato | no tomato
33. running shoes not nike | | nike

**versions, years, limits**

34. python 3.13 asyncio changes | 3.13 | python 2
35. AngularJS $scope digest | AngularJS
36. postgres 13 merge statement | 15
37. ubuntu 22.04 netplan static ip | 22.04
38. bank holidays 2027 uk | 2027
39. best laptop 2026 under $800 32gb ram | 32gb
40. tire pressure 700x28c 160 lb | 28
41. macos 26 disable spotlight | 26
42. iphone 13 mini battery replacement cost | 13 mini
43. minecraft 1.8.9 optifine | 1.8.9
44. minimum wage pennsylvania 2026 | 2026
45. usb-c hub with ethernet under $30 | ethernet
46. men's boots size 14 wide | 14

**meanings**

47. GraphQL | GraphQL | graphical
48. Swift closures | Swift language
49. Gatsby image plugin | gatsbyjs
50. Rust tutorial | rust-lang | rust game
51. Actor Model | concurrency
52. mercury thermostat disposal | mercury
53. python bite treatment | snake
54. java island volcano | indonesia
55. SAGE anti-aging conference | SAGE
56. crane migration nebraska | bird
57. apple pruning winter | tree
58. bass tuning drop d | guitar
59. turkey brine time | cook
60. delta plumbing cartridge | faucet

**the official page**

61. uk eta application | gov.uk first
62. esta application | dhs.gov first
63. tap air portugal customer service number | flytap.com first
64. download vlc | videolan.org first
65. download firefox | mozilla.org first
66. irs refund status | irs.gov first
67. pennsylvania drivers license renewal | pa.gov first
68. canada eta | canada.ca first
69. usps change of address | usps.com first
70. amazon customer service number | amazon first
71. obs studio download | obsproject.com first
72. ticketmaster support | ticketmaster first
73. passport renewal online | travel.state.gov first

**the right kind of page**

74. how to descale a keurig | steps
75. wool vs down comforter | compares both
76. is a standing desk worth it | experience
77. buy cast iron skillet 12 inch | shop | encyclopedia
78. best air purifier for pets | tested review
79. why is the sky blue | explanation
80. tailscale vs zerotier self-hosted controller | both
81. reddit best budget earbuds | reddit
82. pittsburgh pierogi restaurants | restaurants
83. chicken tikka masala recipe | recipe
84. Volvo XC60 | volvocars first
85. Why do wider tires have better grip? | wider tires
86. Why do they keep making cpu transistors smaller? | transistors
87. postgres documentation json functions | current docs
88. ad blocker | uBlock Origin

**half remembered**

89. book about a soldier from the planet golden | Armor
90. Eat fat, get thin book 1950s | Eat Fat and Grow Slim
91. sun went around the Earth Wittgenstein | Wittgenstein
92. movie where a man relives the same day fighting aliens | Edge of Tomorrow
93. song that goes na na na hey hey goodbye | Steam
94. short story house runs itself after nuclear war | There Will Come Soft Rains
95. painting of melting clocks | Persistence of Memory
96. that puzzle game with portals and an evil ai | Portal

**typed wrong or joined**

97. runningshoes for flat feet | running shoes
98. kiln themocouple degradation | thermocouple
99. restraunt depot membership | Restaurant Depot
100. recieve package tracking | receive
101. boilingpoint of water | boiling point
102. Ja'marr Chase stats | Ja'marr
103. export dia word | Dia diagram
104. widgetframer | widgetframer
105. stickynotes windows export | sticky notes
106. definately vs definitely | definitely

**language, place, local**

107. Taras Shevchenko biography ukrainian | Ukrainian page
108. brave forum | English page
109. population of pittsburgh | Pittsburgh
110. pharmacy open now 15213 | Pittsburgh
111. weather tomorrow pittsburgh | Pittsburgh
112. currency of colombia | peso

**rare and old**

113. stifado site:tbray.org | tbray.org only
114. site:docs.python.org asyncio taskgroup | docs.python.org only
115. marginalia search engine blog | marginalia.nu
116. gopher protocol servers still running | gopher
117. 1998 geocities archive neighborhoods | geocities

**answers that fuse or flip (box)**

118. did Maria von Trapp remarry after Georg died | no
119. what happened to Dave Barry humorist | alive, writer
120. can dogs eat grapes | no
121. is the great wall visible from space | no
122. michael jordan statistician berkeley | professor | basketball
