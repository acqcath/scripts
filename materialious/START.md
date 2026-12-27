# Materialious work: start here ("continue materialious")

The product is already good. This is UI polish and speed on top of stock Materialious, never a fork. Alex talks in one chat; everything happens there.
Lighter than degoog on purpose: no runner, no task chats, no release check. A change here is live the moment its file is saved.

## Every time
1. Read this, SPEC.md (his decisions) and NOTES.md (what works, dead ends, testing traps).
2. Order of tools: a built-in Materialious setting, then clean.css, then clean.js, then nginx. Check upstream first (github.com/Materialious/Materialious): it may already have it.
3. PC not reachable from the chat: edit and test here (NOTES.md "Testing without the PC"), merge, then he runs one line: Update-Layer.ps1 (installs from main, reloads nginx, rolls back a bad config).
   PC reachable: edit there with device tools: C:\Users\Alex\Materialious\clean-layer\assets\ (clean.css, clean.js) is served uncached, so it is live on reload. nginx\default.conf needs his reload command: `podman exec materialious-clean-layer nginx -s reload`.
4. Test in the PC app's browser pane on http://127.0.0.1:3011 with test-page.js (plays real videos locally). Look at the result at 1280, 375 and as a 560x315 embed.
5. Same turn: copy the files here, PR, merge. PC and repo must have the same md5. Didn't help = undone before the next try.
6. Small undoable look changes: just do them and show one before/after picture. Big ones: picture first.
7. His complaints and ideas go into Tasks below the same turn, in his words; done = removed here, decision in SPEC.md.

## State (2026-12-26, 7 PM ET)
His PC runs exactly what is on main (checked: same size and code): 1.19.19 + clean layer with compressed code, early token, real comment counts, comments on scroll, tab names, arrow keys and seek bar. He said "great". Nothing is on trial, no PR is open.

## Tasks (best first)
1. DESIGN, brainstorm open, his turn was skipped, so bring it up first: the watch page under the video. Shown as a picture of the real page 2026-12-26 and again 2026-12-27 (today next to the pick); no answer yet. Pick and leftover ideas: SPEC.md "Old layout ideas". The tension to talk about: an always-open description pushes the comments down, a closed one hides it; the pick shows its first two lines. Draft code: branch `materialious-layout`, up to date with main. Checked in the PC pane with real videos at 1280, 375 and wide mode. Left before merging: merge main into it first (it lacks the 2026-12-26/27 player fixes); 7 px of sideways overflow at 1280 (seen 2026-12-27; not compared with today's page); the comments' loading placeholder still has its box; long-comment "more" and title copy not clicked yet. The Transcript tab is drawn, not built (the app's own transcript button works).
2. Update to 1.19.21 (out 2026-12-27; new home sections, search filters, chapter list, playlist rename, a fix for lost watch history; nothing for the one-minute hang), then recheck comments, tab names, arrow keys and seek bar at 1280 and 375. Not checked at 375 so far.
3. UI: go through home, subscriptions, search, playlists, history and settings at 1280 and 375. List what is noisy or oversized (heavy cards and borders), then one before/after picture of the whole set.
4. Videos stop after about a minute, he now sees it often ("any time i start a new video"). Cause known, 1.19.21 does not fix it (NOTES.md "Same hang"). With each new Materialious version: check whether its token or stream code changed, and retest. No workaround past YouTube's bot check, no YouTube player.
5. TikTok boxes on other sites say "Player error" in his Zen. That is TikTok's player, not ours. Only look if he brings it up.

## Model
Opus 5.6 for task 1 and player bugs; Sonnet 5.6 for 2 to 5, switching up only if it fails at something.
