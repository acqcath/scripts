# degoog status

Updated Thu 03:28 ET (made by GitHub on every push to main, no Claude, zero tokens).

## Needs you

- 2026-12-10 06:21 degoog moved to https://libre.tigon-cat.ts.net/, so anything saved with the old address needs the new one: on the iPhone, the Redirect Engine extension's degoog address (https://libre.tigon-cat.ts.net/search?q=…&lang=en); in Zen on the Mac and the PC, the degoog search engine and any bookmarks. Settings you changed inside degoog on a device may need setting again (browsers keep…
- 2026-12-10 06:21 PC is now libre (ssh Alex@libre from the Mac). Materialious already uses libre:8444. Nothing publishes localhost:3000, so remove the unused 8443 entry: on the PC run `tailscale serve --https=8443 off`. [Alex 2026-12-10 in the design chat, after being given both: "already done gang". Control chat: drop without restating.]
- 2026-12-10 08:25 ⚑ 1796889660859 "we gotta do more work with this snippet idea. be creative and tell me": v271 drops question lines that only restate the search ("What does X mean?" under X). Ideas for next (say which to build): (1) answer, don't ask: a spare line shows a question WITH its one-line answer ("Who wrote it? George Harrison") instead of a tappable "?"; (2) only questions that add a…
- 2026-12-10 08:25 ⚑ 1796890730049 "why is reddit being prioritized / things changed after Images then Web": the AI box read the one-word search as a disputed question ("· Question / Mostly yes"); that marks the search as "sources disagree", which switches your personal order off, so the second load fell back to the engines' order with the reddit thread first. v271: a yes/no verdict card (and that…
- 2026-12-10 08:25 ⚑ 1796881522305 autocorrect: v271 tries words no dictionary knows one keyboard slip away (a key hit together with its neighbour, swapped letters, a neighbouring key), and asks Bing/DuckDuckGo suggestions which spelling exists as a search; only when the typed word is unknown to the web and exactly one slip-free spelling is known, it searches that ("Search instead" stays). A word…

## Running now

- Task 70: Unstick tasks 54 and 65: both wait on `when: manual` for a PC-side probe that nothing will ever run, so their…. Started Thu 03:26 ET, done by about Thu 03:45 ET.
- Task 46: Task 45's rest, once v233 runs on the PC. v233 (task 45) made a PC start count only once its chat claims:…. Started Thu 03:25 ET, done by about Thu 03:44 ET.
- Task 41: BUILD the approved round 2 spec: [v231 BUILT: rule 10 / (c) field table (one label per meaning, app +…. Started Thu 03:16 ET, done by about Thu 03:35 ET.

## Queued next

- **all** · task 69 (ready): Task 39 remainder (v267 shipped slice 1: top box ranked kp > prod > ai, v229 browser memo removed; local AI…
- **images** · task 65 (waiting): Images relevance, tightened without losing real matches (Alex 2026-12-10, re ⚑ 1796700263849 whose…
- **other** · task 4 (waiting): Report cost trims: v197 puts the last send's cost and prompt size on the status feed (`job.cost`,…
- **pcjob** · task 32 (waiting): Leftover of
- **pcjob** · task 71 (waiting): Task 46's rest (v271 did the cut audit + PC file cap). Lane chats get 403 on ntfy.sh, so job.lanes was…
- **rank** · task 54 (waiting): Task 51's rest: (b) PC "something" Web too swayed to songs (the meanings pill should win only its share of…
- **topbox** · task 42 (ready): BUILD after 41 (same area): SNIPPETS.md "Round 2 (2026-12-08)" rule 8 (4-line slot, never-fail chain, Load…
- **topbox** · task 38 (ready): Box name size (Alex 2026-12-08 on v229: "idk if the big font really is doing it for me for the snippet"): the…
- **topbox** · task 21 (waiting): Top box: same fields for every search of a kind, step 2 (Alex,
- **topbox** · task 24 (ready): Top box actions,

## Shipped (newest first)

- Thu 03:55 ET · v270 · task 67: re-landed v233's PC-start code from its orphan commit a6c843d: --permission-mode auto, CLI kept attached 60 s, claim check + failed-start line, cap counts claimed chats, cuts d2/s2.js/390…
- Thu 03:45 ET · v271 · task 64: picLoad drops .ct-frame on load on screen too; true shapes everywhere
- Thu 03:30 ET · v268 · task 68: server reads tab via mtType; real-degoog check and task 44 meta/p50 leftover not done: sandbox blocks engines
- Thu 03:25 ET · v272 · reports: ⚑ 1796881522305 web-attested keyboard-slip typo fix, 1796889660859 restating question lines dropped, 1796890730049 yes/no verdict only for questions, which also stops the forum-first reorder
- Thu 03:15 ET · v267 · task 39: top box ranked kp > prod > ai, v229 browser memo removed
- Thu 02:31 ET · v266 · task 44: Round 3: Videos channel · age and videos only, forum comment counts, science journal · year · citations, empty tabs filled, pill keeps typed words; real engines' answer formats unseen: status `meta`…
- Thu 01:21 ET · v265 · task -: degoog's new address libre.tigon-cat.ts.net in live-test.ps1 + QUICKSTART
- Wed 23:17 ET · v247 · UTC task 63: already in main: v247 meanQual restored by #512, bun test 265 pass

## PC

Last status post Thu 03:28 ET, version v272.
