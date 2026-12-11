# degoog status

Updated Fri 03:11 ET (made by GitHub on every push to main, no Claude, zero tokens).

## Needs you

- 2026-12-11 07:16 the Arrow Up fix for claude.ai is installed on your PC but untested: try Arrow Up in claude.ai and say if it works
- 2026-12-11 08:11 characters loaded, before -> after: notes every message 8,718 -> 6,553; project rules every chat 5,635 -> 3,874; quickstart 46,986 -> 22,820; task rules per read 16,114 -> 400-3,700; degoog note 11,571 -> 4,619

## Running now

- Task 96: Images tab throws "TypeError: can't access property 'style', this.closest(...) is null" (4x per search,…. Started Fri 03:08 ET, done by about Fri 04:08 ET.
- Task 95: Task 83 (a) from task 87 (GATE v332): the AI answer writes 18 words/s (v331 feed ai.aiw wps p50 18 / p90 32,…. Started Fri 03:03 ET, done by about Fri 04:03 ET.
- Task 97: CHEAP CONTROL START (Alex 2026-12-11: typing 'degoog control' should do it all fast, with as few tokens as…. Started Fri 03:01 ET, done by about Fri 04:01 ET.

## Queued next

- **all** · task 93 (ready): SPEED PASS part 3 (task 79 slices left, opus, gate it in GATE): v333 shipped the minified custom CSS (148k ->…
- **other** · task 4 (waiting): Report cost trims: v197 puts the last send's cost and prompt size on the status feed (`job.cost`,…
- **pcjob** · task 32 (waiting): Leftover of
- **rank** · task 80 (waiting): Task 77 leftovers (v282 removed the dead 'x' veto route and ct-gord). Not built: (a) per-topic-class gate…
- **rank** · task 89 (waiting): Task 88 follow-up: (a) read feed rk (dgSp vs sp per intent) and spd (hook ph.rank p50/p90) vs the v327…
- **tooling** · task 98 (ready): release.sh push fails from a detached checkout: line ~78 'git push ... origin HEAD:$v' needs…
- **topbox** · task 21 (waiting): Top box: same fields for every search of a kind, step 2 (Alex,
- **topbox** · task 82 (waiting): Task 76 part 2 (v284 shipped the measuring + the first two predicted pieces). Read feed spd.pred once 30+…
- **topbox** · task 94 (waiting): Task 87 part 2 (GATE v332): v331 feed at ai.aiw n 133: first p50 4.1 s / p90 12.7 s, piece p50 0.56 s, wait…
- **typo** · task 84 (waiting): Loosen or keep gspBacked on the PC's m75 v2: task 78 read v1 (n38 ok28 g7): Google corrected only…

## Shipped (newest first)

- Fri 03:05 ET · v332 · UTC task 87: v331 feed: first p50 4.1 s but piece 0.56 s; aiwCheck not the cause, d1 3/70; retry on 31/70 answers via 10 s no-first-words aborts; v332 counts why asks fail (spd.aiw.rw), splits first0/fp, fixes…
- Fri 03:02 ET · v335 · UTC task 79: slice 2: page loads stop re-downloading 2.4 MB: degoog's /public/*.js cache rule missed files in folders (page script, psl, theme CSS, 534 KB font sent with no cache header), inline.js adds a…
- Fri 02:52 ET · v334 · UTC task 91: anti-SEO: path rules no longer widened to whole sites, AI picture list on Images only, named site never list-lowered, signs lower one result not the site, +4 copycat/unsafe lists
- Fri 02:42 ET · v333 · UTC task 92: custom CSS minified copy: 147,893 -> 100,998 chars, -32%, same rules checked by test; slices 2-3 left as task 93
- Fri 02:21 ET · v330 · UTC task 90: FlightAware link now ICAO e.g. AAL100, not live-verified: host blocked in sandbox; soft flight number with a saved key shows key/limit/no-reply card instead of nothing, Not found stays hidden
- Fri 01:50 ET · v329 · UTC task 88: ranking rework: order = Google's own + named-site lift + anti-SEO applied once on the server (lists, auto-Lowered, page signs; Alex's 06:55 addendum) + relLead; agree/social/stale/Prefer/Lower/forum…
- Fri 01:40 ET · v327 · UTC task 85: Round 5 slice 11: song Listen / film Watch icons from the results, svcLinks; headless look not checked in sandbox
- Fri 01:09 ET · v326 · UTC task 69: CLOSED. Web video channels waited for while rank runs, no added wait. Speed not worse after the v283 hedge: feed v325 web box p50 phone 1.6 s / PC 3.3 s (v281: 2.4 / 3.7). Dropped: widen past WIDE_MS…

## PC

Last status post Fri 03:09 ET, version v335.

## Measurements

The PC's own probe sets (feed `probe.m*`, for lanes that can't read the feed).

- probe.m54: `{"v":"v1","n":3,"something":"music.apple.com 98|thebeatles.com 97|open.spotify.com 97|beatlesebooks.com 97|youtube.com 94|paulinoposada.github.io 94|musixmatch.com 94|youtube.com 90","zen password manager":"reddit.com 100|zenproducts.ai 100|zenyourden.com 100|facebook.com 100|zenpasswords.com 100|fosstodon.org 100|1password.community 99|github.com 99","how to play blu ray movies":"pcmag.com 100|acrok.com 100|discussion.fedoraproject.org 100|ign.com 100|popsci.com 100|youtube.com 100|dvdcreator.wondershare.com 100|youtube.com 100"}`
- probe.m65: `{"v":"v1","n":32,"img":768,"pct":"off 11.1 weak 8.5 nul 1 lq 0 exp 0 expOn 0","mx":0.019}`
- probe.m75: `{"v":"v2","n":38,"ok":30,"g":6,"gb":{"recieve pakage":"t3c6:recieve","restraunt near":"t0c1:restraunt","dyabeetus diet":"t8c0:dyabeetus","loose weight f":"common:loose","where to by sh":"short:by"},"recieve pakage tracking":"x g:receive package tracking d:recieve pakage tracking b:t3c6:recieve","accomodation rome":"ok g:- d:accommodation rome","definately maybe album":"ok g:- d:definitely maybe album","seperate bank acount":"ok g:- d:separate bank account","restraunt near times square":"x g:restaurant near times square d:restraunt near times square b:t0c1:restraunt","begginer guitar chords":"ok g:- d:beginner guitar chords","neccessary vitamins":"ok g:- d:necessary vitamins","fonetic alphabet":"ok g:- d:phonetic alphabet","sikology degree":"x g:sociology degree d:skiology degree","fizzics formulas":"x g:- d:fizzics formulas","newmonia symptoms":"ok g:- d:pneumonia symptoms","dyabeetus diet":"x g:diabeetus diet d:dyabeetus diet b:t8c0:dyabeetus","facebok login":"ok g:- d:facebook login","youtbue music":"ok g:- d:youtube music","amazom prime video":"ok g:- d:amazon prime video","spotfiy premium":"ok g:- d:spotify premium","wikipeida einstein":"ok g:- d:wikipedia einstein","how tomake pancakes":"ok g:- d:how to make pancakes","airpodspro case":"ok g:- d:airpods pro case","play station 5 price":"ok g:- d:playstation 5 price","loose weight fast":"x g:lose weight fast d:loose weight fast b:common:loose","peace of cake meaning":"x g:- d:peace of cake meaning","where to by shoes":"x `
