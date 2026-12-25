# Materialious: notes. Read first. Never retry a dead end below without a new reason.

## Setup
- https://libre.tigon-cat.ts.net:8444 (tailscale serve) -> nginx layer -> materialious-warp-gateway:3000 -> materialious-full (shares the gateway's network) -> redsocks -> ct-warp (WARP, shared with degoog).
- PC folder C:\Users\Alex\Materialious. On the PC: http://127.0.0.1:3010 = the app, :3011 = the app through the nginx layer.
- nginx resolves the gateway by name with a live resolver. Never pin container IPs.
- redsocks looks `ct-warp` up only at start: after ct-warp restarts, restart the gateway and app too.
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
- Not proven: playback from the home address. A bare request from there returned the video details with no bot check, but no video has been played that way yet.
- Open decision (Alex, privacy): may Materialious use the home address?
- Old clean layer (removed; in git history): its own player bar showed 0:00 / 0:00 over a dead player and hid the real Retry; it added an empty "Up next" column with a left border (the lines on the right); "subscribe" and likes were fake (browser storage only); it moved the app's own page elements around.
- Update-Materialious.ps1: `podman pull ... *> $null` under ErrorActionPreference Stop throws in Windows PowerShell 5.1 on podman's progress text. Now `| Out-Null`.

## Testing traps (not real bugs)
- On 127.0.0.1 the app refuses string POSTs without a content type (403 cross-site, since ORIGIN is the libre address). Set `content-type: application/json` on them or test on the real address.
- The PC app's built-in browser cannot load https://libre.tigon-cat.ts.net:8444 (failed again 2026-12-24); use 127.0.0.1:3011.
