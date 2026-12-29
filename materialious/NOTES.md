# Materialious: notes. Read first. Never retry a dead end below without a new reason.

## Setup
- https://libre.tigon-cat.ts.net:8444 (tailscale serve) -> nginx layer -> materialious-full on network materialious-net, over the home connection. No WARP.
- PC folder C:\Users\Alex\Materialious. On the PC: http://127.0.0.1:3010 = the app, :3011 = the app through the nginx layer.
- nginx looks up the name `materialious-warp-gateway` with a live resolver; the app carries that name as a network alias. Never pin container IPs.
- The old WARP gateway (Containerfile, entrypoint.sh, redsocks.conf) is gone from the repo; git history has it. Its copies in the PC folder were deleted 2026-12-25 too.
- Real `materialious.json` holds COOKIE_SECRET and `data/` holds the database: never commit either.
- `clean-layer/assets` are served no-store: editing them takes effect at once, no reload.

## What works (2026-12-24, tested on v1.19.10; now on v1.19.19, pages not retested yet)
- Search at desktop and phone width (no sideways overflow).
- The server mints the playback token (POST /api/poToken/ 200).

## What failed and why
- Video stuck / watch page "Internal Error": YouTube answers the WARP address with LOGIN_REQUIRED "Sign in to confirm you're not a bot"; 1.19.10 then crashes on the missing thumbnails (with or without the old clean layer).
- DEAD END, getting a cleaner WARP address: updated to 1.19.19 and restarted ct-warp 5 times (2 different exit addresses), all 6 checks refused. The one time video details did load through WARP, the video stream itself got 403. The script that did this was removed.
- Not possible: a throwaway Google account's cookies. The app's proxy drops the Cookie header (src/routes/api/proxy, FORWARDED_HEADERS).
- Worse than going direct: youTubeEmbedFallback loads YouTube's own player on each device.
- CORRECTION 2026-12-25: WARP is NOT proven to be the cause. After the switch to the home connection the same bare server request was refused 3 of 3 there too. The earlier "home is fine" test ran in a real browser on youtube.com, so it was not comparable.
- The bare /player request through /api/proxy is a bad test: use it for nothing. Only a real video playing in the app counts. That has not been seen on 1.19.19, on either route.
- If the app also fails from home, go back to WARP (it is the more private route and home gains nothing).
- Alex approved the home address on 2026-12-25 (SPEC.md).
- PUBLIC_DEFAULT_SETTINGS reached the app without its quotes (Windows PowerShell 5.1 strips them), so the defaults were never applied and every page logged a JSON error. Start-Materialious.ps1 now escapes them. Defaults only reach a browser on its first visit.
- Old clean layer (removed; in git history): its own player bar showed 0:00 / 0:00 over a dead player and hid the real Retry; it added an empty "Up next" column with a left border (the lines on the right); "subscribe" and likes were fake (browser storage only); it moved the app's own page elements around.
- Update-Materialious.ps1: `podman pull ... *> $null` under ErrorActionPreference Stop throws in Windows PowerShell 5.1 on podman's progress text. Now `| Out-Null`.

## Testing traps (not real bugs)
- On 127.0.0.1 the app refuses string POSTs without a content type (403 cross-site, since ORIGIN is the libre address). Set `content-type: application/json` on them or test on the real address.
- The PC app's built-in browser cannot load https://libre.tigon-cat.ts.net:8444 (failed again 2026-12-24); use 127.0.0.1:3011.
- ROOT CAUSE of "stuck at 0:00, spinning" (proven 2026-12-25): nginx drops headers with underscores by default. The app base64-encodes video requests and marks them `__is_base64_encoded`; without the mark the server passes base64 text on and YouTube answers `sabr.malformed_config` (31 bytes, HTTP 200). Fix: `underscores_in_headers on;` in the nginx layer. Same video: plays on :3010 (no nginx), fails on :3011, plays on :3011 when the request is sent raw.
- Testing playback locally works: open /watch/ID in a same-origin iframe and wrap its fetch BEFORE the app loads, giving string POSTs a content type (`application/x-protobuf` for the encoded ones, JSON otherwise). A wrapper added after load does nothing.
- Route, measured 2026-12-25 on 1.19.19 with the nginx fix, the app's own requests: WARP 2 of 6 refused ("not a bot"), the same video accepted once and refused minutes later; home 0 of 10 refused. The bare-request bot check said nothing about the app. Test copy: temporary containers on 127.0.0.1:3090.
- Donation banner: not worth code, "No thank you" hides it until next December (per browser).

## Seen on v1.19.19 over the home connection (2026-12-25)
- The app's own /player request is answered OK for 2 videos; watch pages show 20 comments and 40+ linked videos. A playing video on the real address is still unconfirmed.
- Setup screen inside embedded players (LibRedirect sends YouTube embeds to /embed/ID): browsers partition storage per embedding site, so setup reappeared on every site. PUBLIC_DEFAULT_SETTINGS can't fix it (the app reads it after the redirect to /setup). clean.js now picks the YouTube backend on first visit; tested with empty storage on /embed, /watch and /setup.
- Broken picture instead of a player on sites that show a thumbnail first (Know Your Meme uses lite-youtube): LibRedirect also redirects i.ytimg.com/vi/... to Materialious, which answered 404. nginx now fetches /vi/ and /vi_webp/ from i.ytimg.com (needs an nginx reload to go live).
- Theme: clean.js sets the app's own `advancedTheming` once per browser (flag `clean-theme`) and adds Dark Reader's official opt-out tag. Tested with empty storage, an existing user, and a theme changed later (it stays); phone search has no sideways overflow. PUBLIC_DEFAULT_SETTINGS alone can't do it: it only reaches new browsers.
- Embeds on other sites blank in Zen: SOLVED 2026-12-25, seen playing on Know Your Meme. Cause: Firefox local network access (on with Strict protection; counts Tailscale's 100.64/10 and fc00::/7 as private). Fix, per computer: about:config `network.lna.skip-domains` = `libre.tigon-cat.ts.net` (done on the PC, not on the Mac). The uBlock exception did not help.
- Embedded player filled only 80% of its frame: clean.css makes it fill (tested 732x412 and 340x191; the normal watch page is unaffected).

## Speed layer (2026-12-26, installed on the PC and checked with real videos)
- The app image holds ready-made .br/.gz copies of its code; nginx hid them by clearing Accept-Encoding everywhere. Now only pages lose that header (sub_filter needs plain text). inter.ttf (854 KB) had no cache time: 30 days now.
- clean.js loads before the app instead of deferred, so a first visit sets backend and theme with no reload.
- Early playback token (kept, see AFTER): clean.js asks /api/poToken for the video when the page or its /player request starts, and hands it over when the app asks. Any failure falls back to the app's own request.
- Measured on real 1.19.19 with empty storage, 20 Mbit/40 ms, YouTube unreachable: embed 6638 KB, 2 loads, 4.3 s -> 1992 KB, 1 load, 1.9 s. Watch page 9960 KB, 6.0 s -> 2877 KB, 2.5 s (time until the network is quiet, not until playing).
- BEFORE, on the PC, old layer, page load to playing, 2026-12-26: 4.4, 3.3, 7.1 s (aqz-KE-bpKQ, jNQXAC9IVRw, dQw4w9WgXcQ); the token was asked for at 1.5 to 2.0 s and took 0.4 to 1.5 s. Compare the same three after installing.
- AFTER, on the PC: jNQXAC9IVRw page load to playing 2.3 s with the early token, 2.8 s with it switched off (one spaced pair, same moment); first video request at 1.3 s instead of 1.9 s. dQw4w9WgXcQ 6.4 s: YouTube answers the first video request without video and the app waits 4 s (guess: YouTube's own wait for people without ads). The aqz-KE-bpKQ times above and in "BEFORE" are not valid: it jumps to a saved spot, so a moved clock is not playing.
- What is left before the first video request: the channel "browse" request (~0.4 s, only for the avatar) and a second token (~0.5 s) because YouTube calls the first one "pending"; it does that with and without the early token. Both are in the app's code: upstream only.
- TRAP: the server makes one token at a time. Many video loads in a row made it fail (500 after 11 s) for about a minute; it recovered alone. Space test loads by 3 s or more, count "playing" only when currentTime moves on from its first value, and run long tests in the background (the pane's script limit is 45 s).
- Trying a draft in the pane before it is installed: push it to a branch, read it with XMLHttpRequest from the GitHub contents API (the app's own fetch goes through its proxy), and eval it in the test frame before the app starts.
- Hang past the first minute (aqz-KE-bpKQ, stock app too): CAUSE FOUND 2026-12-26. YouTube marks the app's playback token "pending" (stream protection status 2) for that video and sends no video past about the first minute: 0:50 plays, 1:15, 3:20 don't (2 of about 12 tries past a minute did play). dQw4w9WgXcQ gets status 1 and plays anywhere. Tried without effect: binding the token to the visitor instead of the video, a fresh visitor identity. A better token would mean a better way past YouTube's bot check: not built here; it belongs to Materialious and its updates. Not known how many videos have it.
- Same hang, looked at again 2026-12-26 after he saw it on an embed (BUE-icVYRFU on ycombinator.com, stuck at 1:04): reproduced in the pane, media ends at 64.4 s, the clock stops at 63.9. The spinner stayed for at least 30 s with no error and no visible recovery. The app asks for one new token by itself; when YouTube accepts that one (status 2 then 1) the video plays on, when not it hangs. That is luck per load, which fits "i fixed it somehow" (guess: a reload).
- NOT the early token: jumping past the first minute, the 6 usable tries gave early 1 played, 2 stuck; app's own token 1 played, 2 stuck. Small sample, no sign of a difference, so it stays.
- 1.19.20 changes nothing in the token or stream code (diff of player/, api/youtubejs, shared/). Updating will not fix this.
- TRAP: after about 4 to 5 test loads in a row videos stop starting at all, even with 20 s between them and tokens answering 200. Cause unknown. Keep tests to 4 loads, then wait minutes.
- DROPPED 2026-12-27: handing a hung video to YouTube's own player. It would show Google what he watches, which is what this app is for avoiding. Don't offer it again. A reload sometimes gets an accepted token.
- Languages: 78uR65ljtUU (a YC video) carries 20 automatic dubs, Korean among them, and 21 caption tracks. The app picked the English original in the pane, so why he met Korean was not reproduced (guess: after a refused segment Shaka moves to another variant, a dub included). clean.js now drops the dubs from YouTube's answer, so none can be picked. Tested on that video, one Spanish video without English captions and one with an English dub.
- The one-minute hang hit him again on 78uR65ljtUU at 1:02; the same video ran past 2:00 in the pane (status 2, then more media).
- Comments: the app turns "1.2K" into 12 (extractNumber drops everything but digits), for totals, likes and reply counts. clean.js corrects the answer to the comments request; YouTube's exact total is in the same answer (countText).
- Arrow keys: the app's own handler is a hold-to-scrub (pause, seek to a clock up to 0.25 s old, resume), so 3 taps moved 0 s. Measured after: tap to landed 3 to 180 ms inside the buffer, no pause.
- Arrow keys and the bar: the app redraws only on "timeupdate", which comes when a seek has landed. clean.js sends one itself with the target. Measured: 2 ms from key to dot; 26 held steps never moved back; 100 s hold landed in 1.5 s.
- jei3690P23M is "pending" in the PC pane (nothing past the first minute) while his own Zen played it at 4:04 the same day: test long seeks on dQw4w9WgXcQ.
- SponsorBlock never skipped (found 2026-12-27): the switch was on but `sponsorBlockCategoriesv2` was empty (stored as `{"#$@__reference__":0}`), so the app never asked for segments. clean.js now sets them once (flag `clean-skip`). Tested in the pane: gxnptDPy47M jumps 36 s -> 53 s. A promo painted into the picture (YC's apply banner, 78uR65ljtUU has no segments) can't be skipped.
- Hang recovery, tried and removed (2026-12-27): reloading at ?time=62 never got accepted (0 of 8 loads, dC_3ys349bU). Loads from 0:00 went "pending" then "accepted" and played past 1:15 in 2 of 4; the other 2 stayed pending. Untested idea: reload from 0:00 and jump to the old spot only after "accepted". A token made in the pane's own browser gets no integrity token (with and without bgutils' user agent). Probe 2026-12-27 evening, 6 loads from 0:00: 2 stayed "pending", then 3 never started (no status at all). So reload-retrying is DROPPED: the reloads themselves stop videos starting. Next: why the server-minted token stays pending (app source: browserRuntime.ts and poToken.ts blame a Node fingerprint or ytcfg mismatch in the minting environment).
- HE HEARS HIS PC: load videos only through test-page.js (muted before anything plays), close the tab when done. 2026-12-27 he reported test sound, then found it was his own; a block on all playing in tests was built on that and taken out the same day (it would not have helped, and it stopped playing tests). If he reports sound again: first check what is open and muted in the pane, and say so, before taking the blame.
- Watch page layout: clean.js sets html[data-watch] on every pushState, before the app draws, so the side menu never flashes. #top-content covers #left-nav unless its z-index is !important. The loading placeholder (.recommended-item) has its own rule: keep it the same shape as the cards.
- The app caps the video at 80vh, so on wide or low windows it is narrower than its column: the watch grid's first column has the same cap. Check 1366x650, 1920x1000 and 2560x1300, not only 1280x900. Above 1800 px the side cards use other markup (.sideways-actions).
- Names are cut in the app's code (12 letters in comments, 14 for the channel); clean.js puts the full ones back from YouTube's answers. Channel names in the side list are still cut at the app's length.
- Replies: the texts of a reply page travel in frameworkUpdates.entityBatchUpdate.mutations, apart from the list of replies. Merging pages needs both, or the new ones stay invisible.
- The PC pane is often hidden: fades stand still there until a frame is drawn. A window that looks half faded in a picture is the pane; take a few screenshots in a row.
- Emoji in comments were broken images: YouTube's emoji pictures refuse cross-origin loads. clean.js puts the emoji's text there.
- Replies never showed (found 2026-12-29 next to YouTube, dQw4w9WgXcQ): YouTube sends commentRepliesRenderer.contents and bare commentViewModel items; the app (youtubei.js 18.3.0) reads only subThreads and commentThreadRenderer. clean.js reshapes the answer. Tested in the pane: counts, open (10 replies), hide, next batch. The app loads only the first batch of replies. After an update that reads "contents" itself the block does nothing harmful.
- YouTube's own page in the pane without sound: open a results page, override muted, volume and play on HTMLMediaElement.prototype, then click the video (no page load, the override stays).
- He can scroll the pane while a picture is taken: set pointer-events none on the test frame first.

## Testing without the PC
- Build the same version: clone Materialious/Materialious at its tag, node 24 (npm i node@24), PUBLIC_BUILD_WITH_BACKEND=true, npm ci --engine-strict=false --legacy-peer-deps, npm run build (~30 s), node build. Put nginx in front with the name and resolver swapped for 127.0.0.1:3000. YouTube is not reachable there, so playback and full pages still need the PC.
- Build with `npm run build` itself (vite alone fails: it skips the shared package). 1.19.21 built and started this way 2026-12-27. DATABASE_CONNECTION_URI and COOKIE_SECRET must be set.
- Video cards alone can be tested there: put a card's HTML in the page with VideoThumbnail.*.css added (a class named `m` is hidden by the app's own css, don't use it as a marker).
- 1.19.21 against 1.19.19: no database change for SQLite, so going back is safe. Token and stream code unchanged.
- The PC link dropped once in the middle of a pane test (2026-12-27: resize of a loaded watch page from 1280 to 375). Rerun of the same step: no stall over 20 ms, no DOM loop, link stayed up. Not the test as far as one rerun shows; cause unknown, same app version before and after.
- Tab names with double spaces were set again every 0.1 s, forever (the browser stores single spaces, so they never matched). Fixed 2026-12-27.
- Counts: extractNumber (src/lib/numbers.ts) is the only place the app turns text into a number, and the only `\D+` in its built code. clean.js corrects it there (2026-12-27, his words: "can we make more general fixes"), instead of one patch per page. After an app update, check that `\D+` is still in the build; upstream fixing it makes our block harmless.
