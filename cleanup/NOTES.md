# Cleanup: start here ("continue cleanup")

Goal (Alex, 2026-12-25): "i wanna elminate all ossoible forsm in any wya imagineable and reduce ... clean everything only to the things i actually use and still want on my pc andn know about". All leftovers and bloat, every project and the whole PC, not just Materialious.

## Next
1. Alex runs the look (read-only, changes nothing) on the PC and pastes the result (a file, pc-look.txt; the first text paste, 2026-12-26, was cut off partway through step 1, so 2-9 are still unseen). The removal command also deletes %TEMP%\pc-look.txt. Never put the result in this public repo:
   `irm https://api.github.com/repos/acqcath/scripts/contents/cleanup/look.ps1 -Headers @{Accept='application/vnd.github.raw'} | iex`
2. Compare it with memory (pc-apps, hotkeys, tech-setup, browser-setup, degoog, materialious): in use / leftover / unknown.
3. Decide everything that is clear. Ask only about things only he can know, as one tappable card.
4. Confirm permanent deletions once, as one list, then one removal command that prints what it removed.
5. Then: Zen extensions and settings, the Mac, old Claude pages.
6. When all is done, delete this folder (and its /areas/cleanup.md in memory).

## Known leftovers
- PC: .NET SDK 8 is needed (icloud-app/install.ps1 builds with it): keep.
- PC: podman image `localhost/materialious-warp-gateway` (unused; `Gateway` in materialious.json is still used as a network name). `localhost/materialious-full:known-good` is the updater's rollback image: keep. Containers mat-warp-test* remove themselves 2 h after 2026-12-25 11:34 PM ET.
- PC: Materialious\clean-layer\nginx-backups and serve-backups (ChatGPT's old config copies).
- Zen: the uBlock line `@@||libre.tigon-cat.ts.net:8444^$image,subdocument` in My filters did not help. Not confirmed removed.
- GitHub: 210 old branches (listed in the commit message of branch archive/2026-12-25, which has every one of them as a parent, so nothing is lost). Deleting them failed from the cloud: git push --delete is cut off by the proxy, the REST call is refused (403). Works only from the PC's own git, if it is signed in. Delete each only if its tip still equals the archived one.
- GitHub: 5 open PRs from the retired lane system (440, 819, 884, 927, 929): degoog work, decide in the dg chat.
- Claude scheduled tasks: only two are active, both wanted (weekly memory cleanup, limit breaker grid). 17 finished or paused ones are off. Never delete them: that deletes their chats.
