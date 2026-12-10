# degoog status

Updated Thu 08:53 ET (made by GitHub on every push to main, no Claude, zero tokens).

## Needs you

- 2026-12-10 13:23 UTC Images tightening (task 65) not built, measured first as you asked: on 32 varied Images searches (768 first-screen pictures, incl. massage, swimsuit fashion, bodybuilder, yoga pose) the image AI found 0 explicit pictures (top explicit score 0.019, line 0.05) and 0 blurry/low-quality ones; 11.1% were off-topic and are already folded into the 'unrelated' row; 1% didn't load.…
- 2026-12-10 13:44 UTC The AI answer box is rebuilt (v285, task 42) to be fast: it streams sentence by sentence, starts the moment the engines answer, jumps ahead of every other model job, and is sized Short 2 / Medium 5 / Steps 8 lines like you chose. Two compromises until task 83 measures it on your PC: (1) the words come at about 30 a second, not the 40 you asked for, because the model is still…

## Running now

- Task 78: Judge task 75 (v278, Google's correction from Startpage's answer) on the PC's own probe: read probe.m75 (ok…. Started Thu 08:53 ET, done by about Thu 09:33 ET.
- Task 24: ALEX DECIDED Round 4 (2026-12-10, SNIPPETS.md 4.5 wins over everything below): D1 same exact card, same row…. Started Thu 08:50 ET, done by about Thu 09:30 ET.
- Task 41: BUILD the approved round 2 spec: [v231 BUILT: rule 10 / (c) field table (one label per meaning, app +…. Started Thu 08:48 ET, done by about Thu 09:28 ET.

## Queued next

- **all** · task 69 (ready): Task 39 remainder (v267 shipped slice 1: top box ranked kp > prod > ai, v229 browser memo removed; local AI…
- **all** · task 79 (waiting): SPEED + SMOOTHNESS PASS, opus, big work: gate it (Alex 2026-12-10: 'after all the current tasks are done can…
- **other** · task 4 (waiting): Report cost trims: v197 puts the last send's cost and prompt size on the status feed (`job.cost`,…
- **pcjob** · task 32 (waiting): Leftover of
- **pcjob** · task 71 (waiting): Task 46's rest (v273 did the cut audit + PC file cap). Lane chats get 403 on ntfy.sh, so job.lanes was…
- **rank** · task 80 (waiting): Task 77 leftovers (v282 removed the dead 'x' veto route and ct-gord). Not built: (a) per-topic-class gate…
- **topbox** · task 38 (ready): Box name size (Alex 2026-12-08 on v229: "idk if the big font really is doing it for me for the snippet"): the…
- **topbox** · task 21 (waiting): Top box: same fields for every search of a kind, step 2 (Alex,
- **topbox** · task 72 (ready): ALEX DECIDED Round 4 (2026-12-10, SNIPPETS.md 4.5 wins over everything below): D1 same exact card, same row…
- **topbox** · task 81 (ready): DESIGN ROUND, opus, no build (Alex 2026-12-10: 'i want to work on another thing like getting ideas from ddg…
- **topbox** · task 82 (ready): Task 76 part 2 (v284 shipped the measuring + the first two predicted pieces). Read feed spd.pred once 30+…
- **topbox** · task 83 (waiting): Task 42 part 2 (Round 4 speed gate, GATE v285): judge the streamed AI answer on the PC's feed, then fix what…

## Shipped (newest first)

- Thu 10:00 ET · v287 · UTC task 41: Wikidata retry also on 5xx
- Thu 09:40 ET · v286 · UTC task 41: rule 5 compare for products without a Wikidata item
- Thu 09:20 ET · v284 · UTC task 76: skeleton predicts meanings row + first-result offset per word class only at 90% local agreement, else neutral slot; feed spd.pred = match rate per class, shift px, skeleton ms
- Thu 08:55 ET · v283 · task 69: slice 2: engine hedge + no transient-failure cache, seeded coins, test/determinism 30x5
- Thu 08:44 ET · v285 · UTC task 42: AI answer streamed + checked, Gemini-like box Short 2/Medium 5/Steps 8 + follow-up + Load again, chat priority lock, hook starts the answer not the glance, asked card row highlighted; ⚑ x9 in…
- Thu 08:23 ET · v1 · task 65: measured m65 v1: off 11.1 weak 8.5 nul 1 lq 0 exp 0 expOn 0 per 100, mx 0.019; explicit/low-quality is a no-op, off-topic already folded, folding title-matched low scorers would lose real matches…
- Thu 04:58 ET · v281 · task 65: feed probe.m* copied into STATUS.md for lanes; images work itself not started, feed unreadable here
- Thu 04:55 ET · v282 · task 80: cost $0.54 sonnet-5-5, 29 req, 35% before first edit

## PC

Last status post Thu 08:51 ET, version v287.

## Measurements

The PC's own probe sets (feed `probe.m*`, for lanes that can't read the feed).

- probe.m54: `{"v":"v1","n":3,"something":"music.apple.com 98|thebeatles.com 97|open.spotify.com 97|beatlesebooks.com 97|youtube.com 94|paulinoposada.github.io 94|musixmatch.com 94|youtube.com 90","zen password manager":"reddit.com 100|zenproducts.ai 100|zenyourden.com 100|facebook.com 100|zenpasswords.com 100|fosstodon.org 100|1password.community 99|github.com 99","how to play blu ray movies":"pcmag.com 100|acrok.com 100|discussion.fedoraproject.org 100|ign.com 100|popsci.com 100|youtube.com 100|dvdcreator.wondershare.com 100|youtube.com 100"}`
- probe.m65: `{"v":"v1","n":32,"img":768,"mx":0.019,"pct":"off 11.1 weak 8.5 nul 1 lq 0 exp 0 expOn 0"}`
- probe.m75: `{"v":"v1","n":38,"ok":28,"g":7,"recieve pakage tracking":"x g:receive package tracking d:recieve pakage tracking","accomodation rome":"ok g:- d:accommodation rome","definately maybe album":"ok g:- d:definitely maybe album","seperate bank acount":"x g:- d:separate bank accounts","restraunt near times square":"x g:restaurant near times square d:restraunt near times square","begginer guitar chords":"x g:beginner guitar chords d:begginer guitar chords","neccessary vitamins":"ok g:- d:necessary vitamins","fonetic alphabet":"ok g:- d:phonetic alphabet","sikology degree":"x g:sociology degree d:skiology degree","fizzics formulas":"x g:- d:fizzics formulas","newmonia symptoms":"ok g:- d:pneumonia symptoms","dyabeetus diet":"x g:diabeetus diet d:dyabeetus diet","facebok login":"ok g:- d:facebook login","youtbue music":"ok g:- d:youtube music","amazom prime video":"ok g:- d:amazon prime video","spotfiy premium":"ok g:- d:spotify premium","wikipeida einstein":"ok g:- d:wikipedia einstein","how tomake pancakes":"ok g:- d:how to make pancakes","airpodspro case":"ok g:- d:airpods pro case","play station 5 price":"ok g:- d:playstation 5 price","loose weight fast":"x g:lose weight fast d:loose weight fast","peace of cake meaning":"x g:- d:peace of cake meaning","where to by shoes":"x g:where to buy shoes d:where to by shoes","grookie pokemon":"ok g:- d:grookey pokemon","arnold schwarzeneger movies":"ok g:- d:arnold schwarzenegger movies","tchaikovsky nutcraker":"ok g:- d:tchaikovsky nutcrack`
