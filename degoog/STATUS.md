# degoog status

Updated Sat 01:23 ET (made by GitHub on every push to main, no Claude, zero tokens).

## Needs you

Nothing.

## Running now

- Task 138: [audit] ctl.sh + PC feed: flag a dead PC job. Dec 11-19 job.ps1 failed to parse (line 264 missing ')', fixed…. Started Sat 01:23 ET, done by about Sat 01:40 ET.
- Task 128: Task 122 follow-up: can At a Glance and AI Summary go off? Probe in a headless run of the real degoog page…. Started Sat 01:22 ET, done by about Sat 01:40 ET.
- Task 119: AUDIT FIX 10/11, PC job and build: B10, U9, U10, P4. Details: degoog/wip/audit/PLAN.md ids + their…. Started Sat 01:22 ET, done by about Sat 01:39 ET.
- Task 82: Task 76 part 2 (v284 shipped the measuring + the first two predicted pieces). Read feed spd.pred once 30+…. Started Sat 01:22 ET, done by about Sat 01:39 ET.

## Queued next

- **all** · task 139 (ready): Reports that reached an already-shipped reports chat (rule 000; searches left out, ids below go in…
- **all** · task 140 (ready): More reports that reached the already-shipped chat session_01F1Z6BAf4CApk3D3wwtWCQi (see task 139 (h);…
- **audit** · task 120 (ready): AUDIT FIX 11/11, the rest: U11, P3, reproduce-then-fix the medium-confidence list under section 2, docs…
- **audit** · task 127 (ready): AUDIT FIX 5b/11, cleanup rest: R5 (answers.js snippet picker block etc), R6 (custom.css dead classes), R7…
- **audit** · task 129 (ready): AUDIT FIX 6b/11 (rest of 115): U1 one bounded memo/cache helper (audit/PLAN.md U1 + evidence), U5 leftovers…
- **audit** · task 133 (ready): AUDIT FIX 8b/11, leftovers of task 117 (v363 did U3, U4 and U6's dayText; v365 did U8's resultUrl/qRaw/curQ):…
- **other** · task 4 (waiting): Report cost trims: v197 puts the last send's cost and prompt size on the status feed (`job.cost`,…
- **pcjob** · task 32 (waiting): Leftover of
- **pcjob** · task 137 (waiting): Task 136 leftover: the PC job's Start-Lanes only SKIPS a [needs: pc] task (v366: counted as waiting). It…
- **plugins** · task 126 (ready): [needs: pc] Check every degoog setting and engine we have not properly tried (Alex 2026-12-11: 'have we…
- **plugins** · task 132 (ready): AI Summary panel replacement (task 123 part 2; v363 shipped our own OpenAI-compatible client in Settings:…
- **rank** · task 80 (waiting): Task 77 leftovers (v282 removed the dead 'x' veto route and ct-gord). Not built: (a) per-topic-class gate…
- **rank** · task 89 (waiting): Task 88 follow-up: (a) read feed rk (dgSp vs sp per intent) and spd (hook ph.rank p50/p90) vs the v327…
- **topbox** · task 21 (waiting): Top box: same fields for every search of a kind, step 2 (Alex,
- **topbox** · task 101 (waiting): Task 95 step 2 (GATE v341): read probe.m95 (STATUS.md Measurements or the feed): hf vs ll tps/first/wps, s/d…
- **typo** · task 84 (waiting): Loosen or keep gspBacked on the PC's m75 v2: task 78 read v1 (n38 ok28 g7): Google corrected only…

## Shipped (newest first)

- Fri 17:20 ET · v368 · task 136: cost $0.47 sonnet-5-5, 18 req, 40% before first edit
- Fri 17:04 ET · v367 · task 135: PC probe for task 134: server/21-llm134.js + setup.sh loop, feed probe.m134; Inkling 2 Mini and Qwen4-35B-A3B on the 20 recorded prompts; task 134 now waits on probe.m134.st=done
- Fri 16:58 ET · v366 · task 118: U12: palette literals to tokens, one source-line rule, --ct-desc-pc/phone merged into --ct-b, one primary pill, glance extra rows marked in JS; P5 measured: custom.css 146549 -> 146190 B, minified…
- Fri 12:20 ET · v365 · task 117: dead lane's conflicts resolved; U8 part: one resultUrl(el) replaces 17 copies, qRaw()/curQ() replace 11 location-q parses; behaviour unchanged, 374 pass
- Fri 14:58 ET · v364 · task 130: cost $0.78 sonnet-5-5, 39 req, 26% before first edit
- Fri 14:42 ET · v363 · task 123: own OpenAI-compatible AI client as Settings fields aiBase/aiModel/aiKey/aiTimeout, no thinking, replaces reading ai-summary's provider code; panel/prompt/installer-off split to task 132
- Fri 13:50 ET · v362 · task 131: FEATURES.md: 26 features, each with does / always true / where / guard, Gap none; test/features.test.js fails on a missing file, name, guard test or an unlisted module
- Fri 06:35 ET · v360 · task 116: P1: kernelWidth memo per vec Map, log parsed incrementally: 20 persModel 507 -> 29 ms; the width still uses the whole history, the 'future' fix left as is. P2 dropped: productFor's page reads also…

## PC

Last status post Sat 01:22 ET, version v368.

## Measurements

The PC's own probe sets (feed `probe.m*`, for lanes that can't read the feed).

- probe.m134: `{"v":1,"st":"rec 20/20","rec":20,"ref":{"hf":{"n":20,"tps":[40.9,56.3],"first":[56,64],"wps":30.9,"s":64,"d":3,"pass":95.3},"ll":{"n":0,"tps":[null,null],"first":[null,null],"wps":null,"s":0,"d":0,"dec":null,"pass":null}},"rows":[{"m":"inkling2mini","st":"-","n":0,"tps":[null,null],"first":[null,null],"wps":null,"s":0,"d":0,"dec":null,"pass":null,"args":"-ngl 999 --n-cpu-moe 6 -fa on"},{"m":"qwen4-35b-a3b","st":"-","n":0,"tps":[null,null],"first":[null,null],"wps":null,"s":0,"d":0,"dec":null,"pass":null,"args":"-ngl 999 --n-cpu-moe 24 -fa on -ot per_layer_token_embd=CPU --reasoning off"}]}`
- probe.m75: `{"v":"v2","n":38,"ok":30,"g":6,"gb":{"recieve pakage":"t3c6:recieve","restraunt near":"t0c1:restraunt","dyabeetus diet":"t8c0:dyabeetus","loose weight f":"common:loose","where to by sh":"short:by"},"recieve pakage tracking":"x g:receive package tracking d:recieve pakage tracking b:t3c6:recieve","accomodation rome":"ok g:- d:accommodation rome","definately maybe album":"ok g:- d:definitely maybe album","seperate bank acount":"ok g:- d:separate bank account","restraunt near times square":"x g:restaurant near times square d:restraunt near times square b:t0c1:restraunt","begginer guitar chords":"ok g:- d:beginner guitar chords","neccessary vitamins":"ok g:- d:necessary vitamins","fonetic alphabet":"ok g:- d:phonetic alphabet","sikology degree":"x g:sociology degree d:skiology degree","fizzics formulas":"x g:- d:fizzics formulas","newmonia symptoms":"ok g:- d:pneumonia symptoms","dyabeetus diet":"x g:diabeetus diet d:dyabeetus diet b:t8c0:dyabeetus","facebok login":"ok g:- d:facebook login","youtbue music":"ok g:- d:youtube music","amazom prime video":"ok g:- d:amazon prime video","spotfiy premium":"ok g:- d:spotify premium","wikipeida einstein":"ok g:- d:wikipedia einstein","how tomake pancakes":"ok g:- d:how to make pancakes","airpodspro case":"ok g:- d:airpods pro case","play station 5 price":"ok g:- d:playstation 5 price","loose weight fast":"x g:lose weight fast d:loose weight fast b:common:loose","peace of cake meaning":"x g:- d:peace of cake meaning","where to by shoes":"x `
- probe.m95: `{"v":1,"st":"wait gguf","rec":20,"err":"no GGUF from setup.sh in 2 h","model":"Qwen/Qwen3-1.7B","gpu":"NVIDIA GeForce RTX 5070 Ti","runs":0,"hf":{"n":20,"tps":[40.9,56.3],"first":[56,64],"wps":30.9,"s":64,"d":3},"ll":{"n":0,"tps":[null,null],"first":[null,null],"wps":null,"s":0,"d":0,"dec":null}}`
