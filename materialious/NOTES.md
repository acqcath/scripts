# Materialious: notes. Read first. Never retry a dead end below without a new reason.

## Setup
- https://libre.tigon-cat.ts.net:8444 (tailscale serve) -> nginx layer -> materialious-warp-gateway:3000 -> materialious-full (shares the gateway's network) -> redsocks -> ct-warp (WARP, shared with degoog).
- PC folder C:\Users\Alex\Materialious. On the PC: http://127.0.0.1:3010 = the app, :3011 = the app through the nginx layer.
- nginx resolves the gateway by name with a live resolver. Never pin container IPs.
- redsocks looks `ct-warp` up only at start: after ct-warp restarts, restart the gateway and app too.
- Real `materialious.json` holds COOKIE_SECRET and `data/` holds the database: never commit either.
- `clean-layer/assets` are served no-store: editing them takes effect at once, no reload.

## What works (2026-12-24, v1.19.10)
- Search at desktop and phone width (no sideways overflow).
- The server mints the playback token (POST /api/poToken/ 200).

## What failed and why
- Video stuck / watch page "Internal Error": YouTube answers the WARP address with LOGIN_REQUIRED "Sign in to confirm you're not a bot"; 1.19.10 then crashes on the missing thumbnails. The same bare request from the home address is not bot-checked. Fix: `fix-playback.ps1` (not yet run).
- Old clean layer (removed; in git history): its own player bar showed 0:00 / 0:00 over a dead player and hid the real Retry; it added an empty "Up next" column with a left border (the lines on the right); "subscribe" and likes were fake (browser storage only); it moved the app's own page elements around.
- Update-Materialious.ps1: `podman pull ... *> $null` under ErrorActionPreference Stop throws in Windows PowerShell 5.1 on podman's progress text. Now `| Out-Null`.

## Testing traps (not real bugs)
- On 127.0.0.1 the app refuses string POSTs without a content type (403 cross-site, since ORIGIN is the libre address). Set `content-type: application/json` on them or test on the real address.
- The PC app's built-in browser cannot load https://libre.tigon-cat.ts.net:8444 (failed again 2026-12-24); use 127.0.0.1:3011.
