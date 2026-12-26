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

## Tasks (best first)
1. DESIGN, brainstorm open: the watch page under the video. Ideas in SPEC.md "Old layout ideas"; draft code on branch `materialious-layout` (tested only as a drawing: check it on the PC pane at 1280, 375 and wide mode first; the Transcript tab is drawn, not built).
2. CHECK on his PC after he runs Update-Layer.ps1: comments, tab names, arrow keys, seek bar at 1280 and 375. Then update to 1.19.20 (new home sections and search filters) before the UI pass.
3. UI: go through home, subscriptions, search, watch, playlists, history and settings at 1280 and 375. List what is noisy or oversized (heavy cards and borders, big rounded buttons under the video), then one before/after picture of the whole set.
4. UI: TikTok boxes on other sites say "Player error" in his Zen. That is TikTok's player, not ours. Only look if he brings it up.
