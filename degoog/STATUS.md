# degoog status

Updated Thu 15:17 ET (made by GitHub on every push to main, no Claude, zero tokens).

## Needs you

- 2026-12-10 20:06 Task 38 (v309): the top box's name is now normal text size, semibold, not the big title size. Phone: https://github.com/acqcath/scripts/blob/main/degoog/wip/renders/t38-phone.png PC: https://github.com/acqcath/scripts/blob/main/degoog/wip/renders/t38-pc.png (made-up test page). Look at the two pictures and say if the box still looks off.

## Running now

- Task 69: Task 39 remainder (v267 shipped slice 1: top box ranked kp > prod > ai, v229 browser memo removed; local AI…. Started Thu 15:17 ET, done by about Thu 16:17 ET.
- Task 85: BUILD Top box round 5, category cards (weather done v299; stocks done v303; sports done v306; converter…. Started Thu 14:56 ET, done by about Thu 15:56 ET.
- Task 86: [big] RANKING RETHINK, opus, slices 2+ (slice 1 = v300: server/11 leadScore, one score with bounded…. Started Thu 14:50 ET, done by about Thu 15:50 ET.

## Queued next

- **all** · task 79 (waiting): SPEED + SMOOTHNESS PASS, opus, big work: gate it (Alex 2026-12-10: 'after all the current tasks are done can…
- **other** · task 4 (waiting): Report cost trims: v197 puts the last send's cost and prompt size on the status feed (`job.cost`,…
- **pcjob** · task 32 (waiting): Leftover of
- **rank** · task 80 (waiting): Task 77 leftovers (v282 removed the dead 'x' veto route and ct-gord). Not built: (a) per-topic-class gate…
- **topbox** · task 21 (waiting): Top box: same fields for every search of a kind, step 2 (Alex,
- **topbox** · task 82 (waiting): Task 76 part 2 (v284 shipped the measuring + the first two predicted pieces). Read feed spd.pred once 30+…
- **topbox** · task 83 (waiting): Task 42 part 2 (Round 4 speed gate, GATE v285): judge the streamed AI answer on the PC's feed, then fix what…
- **typo** · task 84 (waiting): Loosen or keep gspBacked on the PC's m75 v2: task 78 read v1 (n38 ok28 g7): Google corrected only…

## Shipped (newest first)

- Thu 15:40 ET · v308 · UTC task 85: Round 5 slice 4: converter card for units, cooking, currency and NEW time zones ("3pm est to pst", local Intl, day + gap line): head "Inches to centimeters" + source right, lead "[12] [inches ▾] ="…
- Thu 15:06 ET · v309 · UTC task 38: top box name = body size, semibold 600, was 21/18 px; renders in wip/renders/t38-*.png, linked in Needs Alex; headless full run clean
- Thu 14:53 ET · v307 · UTC task 86: slice b: a site search's own site shows its other pages as sitelinks under its row, up to 6, even when the AI scores everything ~1.0; was one 'N more from desmos.com' line; c-swap/d/e/f left in task…
- Thu 14:45 ET · v305 · UTC task 86: slice a: search intent is a leadScore term, forum threads sink on nav/fact/topic searches, kept on how-to, slightly up on opinion; b/c-swap/d/e/f left in task 86
- Thu 14:38 ET · v306 · UTC task 85: Round 5 slice 3: sports polish: head "NFL · Week 15" + status right (live dot / Final / "Today 1:00 PM · CBS"), scores in value size between logos 32 px + names (abbr on phones) + records, line score…
- Thu 14:09 ET · v304 · UTC task 71: job.lanes read: never-claimed chats all claimed at the next 5-h usage reset, so a noclaim now holds new starts until a claim or 5 h; resend no better than the start, so claude -p starts not built;…
- Thu 14:05 ET · v303 · UTC task 85: Round 5 slice 2: stock/index/crypto card: words resolved on the PC from Nasdaq Trader symbol files, only the symbol to Yahoo chart JSON; price in value size, ▲/▼ change, at-close/after-hours line,…
- Thu 13:48 ET · v302 · UTC task 82: step 1: spd.pred also measures the top box predicted vs final per class; feed pred n 2, so (a)(c) and drawing (b) wait on spd.pred.*>=30 x2

## PC

Last status post Thu 12:43 ET, version v295.

## Measurements

The PC's own probe sets (feed `probe.m*`, for lanes that can't read the feed).

- probe.m54: `{"v":"v1","n":3,"something":"music.apple.com 98|thebeatles.com 97|open.spotify.com 97|beatlesebooks.com 97|youtube.com 94|paulinoposada.github.io 94|musixmatch.com 94|youtube.com 90","zen password manager":"reddit.com 100|zenproducts.ai 100|zenyourden.com 100|facebook.com 100|zenpasswords.com 100|fosstodon.org 100|1password.community 99|github.com 99","how to play blu ray movies":"pcmag.com 100|acrok.com 100|discussion.fedoraproject.org 100|ign.com 100|popsci.com 100|youtube.com 100|dvdcreator.wondershare.com 100|youtube.com 100"}`
- probe.m65: `{"v":"v1","n":32,"img":768,"mx":0.019,"pct":"off 11.1 weak 8.5 nul 1 lq 0 exp 0 expOn 0"}`
- probe.m75: `{"v":"v2","n":38,"ok":30,"g":6,"gb":{"recieve pakage":"t3c6:recieve","restraunt near":"t0c1:restraunt","dyabeetus diet":"t8c0:dyabeetus","loose weight f":"common:loose","where to by sh":"short:by"},"recieve pakage tracking":"x g:receive package tracking d:recieve pakage tracking b:t3c6:recieve","accomodation rome":"ok g:- d:accommodation rome","definately maybe album":"ok g:- d:definitely maybe album","seperate bank acount":"ok g:- d:separate bank account","restraunt near times square":"x g:restaurant near times square d:restraunt near times square b:t0c1:restraunt","begginer guitar chords":"ok g:- d:beginner guitar chords","neccessary vitamins":"ok g:- d:necessary vitamins","fonetic alphabet":"ok g:- d:phonetic alphabet","sikology degree":"x g:sociology degree d:skiology degree","fizzics formulas":"x g:- d:fizzics formulas","newmonia symptoms":"ok g:- d:pneumonia symptoms","dyabeetus diet":"x g:diabeetus diet d:dyabeetus diet b:t8c0:dyabeetus","facebok login":"ok g:- d:facebook login","youtbue music":"ok g:- d:youtube music","amazom prime video":"ok g:- d:amazon prime video","spotfiy premium":"ok g:- d:spotify premium","wikipeida einstein":"ok g:- d:wikipedia einstein","how tomake pancakes":"ok g:- d:how to make pancakes","airpodspro case":"ok g:- d:airpods pro case","play station 5 price":"ok g:- d:playstation 5 price","loose weight fast":"x g:lose weight fast d:loose weight fast b:common:loose","peace of cake meaning":"x g:- d:peace of cake meaning","where to by shoes":"x `
