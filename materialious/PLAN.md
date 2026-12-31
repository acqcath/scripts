# Materialious: make everything the best it can be (Alex, 2026-12-31)

"can we also do the same optimization thigns for all the bugs and ui and literallly everything we did for degoog., excc3ept now we make a plan thats tailored and speciaoly amade for materialous but carrying over thed same pirnciples of what u did and what u learned"
"unlike degoog i havent really gotten a bugs list but u can check the history of cahnges and u can do all the testiung yourself so u can see literally every ui bug or anything i could ever encounter and just fix them"
From degoog the same day: "i dont like when things go from point a to b to c [...] just go from point a to c"; "make sure theres never gaps anywhere"; "dont just make good enough fixes"; "all decisions make sense and raent just ther because i said sao or u said so".

## Principles, in this order (a clash: the higher one wins)
1. The video plays: it starts fast, never stops by itself, and nothing on the page slows or covers it.
2. True: a number, label or switch shows what is really so (the quality label, the counts), else it isn't shown.
3. Private and quiet: nothing new goes to YouTube or Google, no way past YouTube's bot check, no YouTube player, tests never make a sound.
4. Straight from A to C: one loading look, then the page, once. Known before drawn (window size, watch page or not). At most 2 different screens between a click and done, 1 when it is already here. Nothing moves by itself.
5. One thing, one way: the same thing looks and works the same on every page, width, embed and in fullscreen, made in one place.
6. Everything earns its spot: nothing new to say = gone; space sits under what is shown, so hidden and empty things take none.
7. The app does the work: its own setting first, then its own working parts, driven, never copied; a part we replace is cut off fully. Never a fork.
SPEC.md holds his decisions; one that clashes with these is brought to him, not changed quietly.

## What degoog taught, as rules for this work
- A test looks at the drawn page. A test that only finds a class name let a 44 px gap live for weeks.
- Never measure and push with a script what plain css can say: that script's gap was "fixed" 9 times.
- One place draws a thing. Two places = it flashes.
- Before a fix, find what else has the same cause; fix that, delete the patches. Fewer lines after than before.
- Check that the thing works at all before polishing it.
- A new test is proven on the old code first (it must fail there).

## Measured on his PC, 2026-12-31 6:15 PM ET (pages without video, 375 and 1280 px)
- Good: nothing moves while loading (shift 0 on all 12 loads), no sideways scroll, home, history, subscriptions and playlists show in 0.2 to 0.3 s.
- Search is EMPTY for 1.1 to 1.5 s: no loading look at all. The other pages have one or need none.
- Small click targets (under 24 px): 25 on search, 18 on history.
- 7 to 9 text sizes on one page; clean.css alone sets 11, 12, 14, 15, 16 and 20.
- About 2.9 MB and 109 to 132 files a page load (biggest: 740 KB code, 454 KB icon font, 464 KB text font). Whether the browser keeps them between pages: not proven, check first.
- Not measured: watch pages, embeds, his Zen, his phone.

## Steps (in this order; each ends with a merge and a line in "Done")
1. **See everything.** test-rig: one walker that goes through every page (home, search, channel, playlist, subscriptions, history, settings and each menu in it, watch, embed) at 375, 768, 1280, 1366x650, 1920 and 2560, embeds 560x315 and 340x191, Chrome and Firefox. For every click it counts the different screens until done, and lists: gaps not from the list of sizes, things that move, cut text, overlap, targets under 24 px, words or numbers said twice, console errors. Output = one list, worst first. It uses answers saved once from the PC (public videos only), so the pages are the real ones.
2. **The video.** Click to picture, seek, quality change, next video, back, fullscreen, keys, captions, end of video, embed. Start time before and after (3 videos, spaced; NOTES.md traps: at most 4 loads, then minutes of rest). Known and not ours: the one-minute hang (YouTube's bot check).
3. **One loading look** on every page and every move between pages. Search first.
4. **Every past change rechecked** (68 commits, SPEC.md, NOTES.md): made to happen again as it was, then everywhere else it could happen. One line each in Done: gone (what was seen) / fixed / can't be tested here (why).
5. **Break it.** Slow and failing internet, answers late or out of order, double clicks, back and reload in the middle; live, upcoming, private, deleted, age-limited, very long, upright and Shorts videos; no captions, comments off, no results, hour-long titles, chapters, a real playlist, 0 and 1 of everything.
6. **One source for the look.** clean.css: each thing styled once, sizes and spaces from one short list at its top. Same picture before and after, except bugs.
7. **Speed.** Only what a page needs to draw comes first; the rest after or never. Before and after on 5 pages, p50.
8. **Updates can't break it silently.** After each new Materialious version one check says which of our hooks no longer match.
9. **On his PC.** The same walker's list again on the real pages, muted, through test-page.js for videos.

## Rules while doing it
- Bugs are just fixed. Any other look change: one picture (now next to new) into "For Alex" below, not live. Video cards are PARKED by him ("today loooks fine lets revise later"): bugs only.
- What does not clearly win is undone the same step.
- Questions and results for him go into "For Alex"; the degoog chat of 2026-12-31 tells him. Never ask in a chat he doesn't see.

## Done
(nothing yet)

## For Alex
(nothing yet)
