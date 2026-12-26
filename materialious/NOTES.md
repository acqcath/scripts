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
- 2026-12-25: after the /vi/ fix the box on Know Your Meme stayed blank in Alex's Zen (clicking gave no player), while a browser without extensions creates the player on click. Suspect, not confirmed: his uBlock list "Block outsider intrusion into LAN" (`*$strict3p,ipaddress=lan`); uBlock's isLAN() matches IPv6 fc/fd addresses, which is Tailscale's range. Proposed exception for My filters: `@@||libre.tigon-cat.ts.net:8444^$image,subdocument`. The /vi/ 404 was real but is not proven to be what he saw: the page's own thumbnail stays empty without extensions too.
- Theme: clean.js sets the app's own `advancedTheming` once per browser (flag `clean-theme`) and adds Dark Reader's official opt-out tag. Tested with empty storage, an existing user, and a theme changed later (it stays); phone search has no sideways overflow. PUBLIC_DEFAULT_SETTINGS alone can't do it: it only reaches new browsers.
- Embeds on other sites blank in Zen: the uBlock exception did NOT fix it (to be removed). Next suspect: Firefox local network access (on with Strict protection; its code counts 100.64/10 and fc00::/7, Tailscale's ranges, as private). Mozilla's allow list: about:config `network.lna.skip-domains` = `libre.tigon-cat.ts.net`. Result not seen yet; no help -> reset that pref.
