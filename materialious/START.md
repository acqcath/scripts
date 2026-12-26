# Materialious work: start here ("continue materialious")

The product is already good. This is UI polish and speed on top of stock Materialious, never a fork. Alex talks in one chat; everything happens there.
Lighter than degoog on purpose: no runner, no task chats, no release check. A change here is live the moment its file is saved.

## Every time
1. Read this, SPEC.md (his decisions) and NOTES.md (what works, dead ends, testing traps).
2. Order of tools: a built-in Materialious setting, then clean.css, then clean.js, then nginx. Check upstream first (github.com/Materialious/Materialious): it may already have it.
3. Edit on the PC with device tools: C:\Users\Alex\Materialious\clean-layer\assets\ (clean.css, clean.js) is served uncached, so it is live on reload. nginx\default.conf needs his reload command: `podman exec materialious-clean-layer nginx -s reload`.
4. Test in the PC app's browser pane on http://127.0.0.1:3011 with test-page.js (plays real videos locally). Look at the result at 1280, 375 and as a 560x315 embed.
5. Same turn: copy the files here, PR, merge. PC and repo must have the same md5. Didn't help = undone before the next try.
6. Small undoable look changes: just do them and show one before/after picture. Big ones: picture first.
7. His complaints and ideas go into Tasks below the same turn, in his words; done = removed here, decision in SPEC.md.

## Tasks (best first)
1. SPEED, the big one: app code is sent uncompressed. Measured 2026-12-26 on an embed: 61 files, 4323 KB, no content-encoding. Cause: nginx sends `Accept-Encoding ""` upstream (sub_filter needs plain HTML) and doesn't compress itself. Fix to test on local nginx first: gzip in nginx for js, css, json, svg, wasm; or strip Accept-Encoding only for HTML and pass the rest through. Measure sent KB before and after. Needs one nginx reload.
2. SPEED: time from click to playing was 2.9 to 3.7 s on the PC (measured 2026-12-25). The page waits for the ~500 ms "next" request before it asks for the playback token. Find what can run at the same time without a fork; upstream issue or PR if it can't.
3. SPEED: a site's first embed loads twice (clean.js saves the settings, then reloads). A blocking inline script placed before the app starts would avoid it. Fold into the same nginx reload as 1.
4. UI: go through home, subscriptions, search, watch, playlists, history and settings at 1280 and 375. List what is noisy or oversized (heavy cards and borders, big rounded buttons under the video), then one before/after picture of the whole set.
5. UI: TikTok boxes on other sites say "Player error" in his Zen. That is TikTok's player, not ours. Only look if he brings it up.
