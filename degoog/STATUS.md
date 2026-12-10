# degoog status

Updated Thu 08:15 ET (made by GitHub on every push to main, no Claude, zero tokens).

## Needs you

Nothing.

## Running now

- Task 42: ALEX DECIDED Round 4 (2026-12-10, SNIPPETS.md 4.5 wins over everything below): D1 same exact card, same row…. Started Thu 08:15 ET, done by about Thu 08:22 ET.
- Task 80: Task 77 leftovers (v280 shipped the intent gate, per-topic cold start N=5, top1 fixed and +-3 bound,…. Started Thu 08:14 ET, done by about Thu 08:21 ET.
- Task 76: Right expectations before anything loads (Alex 2026-12-10: 'give users good expectations like where they will…. Started Thu 08:14 ET, done by about Thu 08:21 ET.
- Task 69: Task 39 remainder (v267 shipped slice 1: top box ranked kp > prod > ai, v229 browser memo removed; local AI…. Started Thu 08:14 ET, done by about Thu 08:21 ET.

## Queued next

- **all** · task 79 (waiting): SPEED + SMOOTHNESS PASS, opus, big work: gate it (Alex 2026-12-10: 'after all the current tasks are done can…
- **images** · task 65 (waiting): (Lanes can't read ntfy: read probe.m65 in degoog/STATUS.md "## Measurements" (v281), regenerated ~1 min after…
- **other** · task 4 (waiting): Report cost trims: v197 puts the last send's cost and prompt size on the status feed (`job.cost`,…
- **pcjob** · task 32 (waiting): Leftover of
- **pcjob** · task 71 (waiting): Task 46's rest (v273 did the cut audit + PC file cap). Lane chats get 403 on ntfy.sh, so job.lanes was…
- **topbox** · task 38 (ready): Box name size (Alex 2026-12-08 on v229: "idk if the big font really is doing it for me for the snippet"): the…
- **topbox** · task 21 (waiting): Top box: same fields for every search of a kind, step 2 (Alex,
- **topbox** · task 24 (ready): ALEX DECIDED Round 4 (2026-12-10, SNIPPETS.md 4.5 wins over everything below): D1 same exact card, same row…
- **topbox** · task 72 (ready): ALEX DECIDED Round 4 (2026-12-10, SNIPPETS.md 4.5 wins over everything below): D1 same exact card, same row…
- **topbox** · task 81 (ready): DESIGN ROUND, opus, no build (Alex 2026-12-10: 'i want to work on another thing like getting ideas from ddg…
- **typo** · task 78 (waiting): Judge task 75 (v278, Google's correction from Startpage's answer) on the PC's own probe: read probe.m75 (ok…

## Shipped (newest first)

- Thu 04:58 ET · v281 · task 65: feed probe.m* copied into STATUS.md for lanes; images work itself not started, feed unreadable here
- Thu 04:27 ET · v280 · task 77: cost $1.50 sonnet-5-5, 51 req, 26% before first edit
- Thu 04:22 ET · v279 · task 41: Round 2 rule 5 compare card: X vs Y same kind, mirrored rows from both Wikidata cards, checks only on fixed-direction fields; tests in answers.test + flag.test
- Thu 04:02 ET · v278 · task 75: Google's correction read from Startpage's answer, used only when the results back it; layout unseen from the sandbox, PC probe m75 measures it; task 78 waits on probe.m75
- Thu 03:54 ET · v277 · task 73: cost $2.45 opus-5-5, 37 req, 59% before first edit
- Thu 03:50 ET · v276 · task 41: Round 2 rule 13: card ✦ = AI answer about it in place with back arrow, retry once + Load again; test in flag.test
- Thu 03:37 ET · v275 · task 65: no task-65 code: task 70's v274 shipped the PC Images probe while this lane built the same, discarded; fixed thumbs.test leak that failed bun test in every cloud lane; 65 stays open, waits on…
- Thu 03:30 ET · v274 · task 70: 16-probe.js MEAS sets: 54's 3 searches + 32 generic Images searches run by the PC itself once per set version, feed probe.m54 / probe.m65; waits now when: probe.m54.n>=3 / probe.m65.n>=30

## PC

Last status post Thu 07:48 ET, version v281.

## Measurements

The PC's own probe sets (feed `probe.m*`, for lanes that can't read the feed).

- probe.m54: `{"v":"v1","n":3,"something":"music.apple.com 98|thebeatles.com 97|open.spotify.com 97|beatlesebooks.com 97|youtube.com 94|paulinoposada.github.io 94|musixmatch.com 94|youtube.com 90","zen password manager":"reddit.com 100|zenproducts.ai 100|zenyourden.com 100|facebook.com 100|zenpasswords.com 100|fosstodon.org 100|1password.community 99|github.com 99","how to play blu ray movies":"pcmag.com 100|acrok.com 100|discussion.fedoraproject.org 100|ign.com 100|popsci.com 100|youtube.com 100|dvdcreator.wondershare.com 100|youtube.com 100"}`
- probe.m65: `{"v":"v1","n":32,"img":768,"mx":0.019,"pct":"off 11.1 weak 8.5 nul 1 lq 0 exp 0 expOn 0"}`
- probe.m75: `{"v":"v1","n":3,"ok":2,"g":1,"recieve pakage tracking":"x g:receive package tracking d:recieve pakage tracking","accomodation rome":"ok g:- d:accommodation rome","definately maybe album":"ok g:- d:definitely maybe album"}`
