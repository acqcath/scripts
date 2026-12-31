# Cleanup: start here ("continue cleanup")

Goal (Alex, 2026-12-25): "i wanna elminate all ossoible forsm in any wya imagineable and reduce ... clean everything only to the things i actually use and still want on my pc andn know about". All leftovers and bloat, every project and the whole PC, not just Materialious.

## Next
1. DONE 2026-12-26: the look (look.ps1) came back whole; Alex tapped which apps go. Never put his app list or the result in this public repo.
2. DONE: rounds 1-2 of remove.ps1 (apps he picked, old containers, dead entries). Ollama was kept: port 11435 answers or a setting names it, so degoog may use it (code asks 11435 first, then ct-vision). Round 3 prints which is true.
3. Waiting for round 3's output (`irm .../cleanup/remove.ps1 | iex`): new degoog backup and then the 4 old copies (36 GB), google updater, small bits; prints backup.ps1, the OBS startup script, big folders.
   The weekly degoog backup made nothing since 2026-11-22 (it still runs; likely it calls docker, gone since the podman move): fix backup.ps1 from the output.
   After the shared-model decision (dg chat, task 254 then t7): remove the losing model files, then shrink podman's disk file (105 GB, never shrinks by itself): `cleanup/shrink-disk.ps1` in an admin terminal (task 353; dry run 2026-12-31: 121.9 GiB file, 39.9 used, ~82 to gain).
4. OBS: Alex wants it to start by itself when his phone streams through VDO.Ninja and quit when that stops (camera for Discord and Zoom, later others), instead of always running. Build from the startup script in round 3's output.
5. Then: Zen extensions and settings, the Mac, old Claude pages.
6. When all is done, delete this folder (and its /areas/cleanup.md in memory).

## How something counts as a leftover (the first look failed here: names only, no sizes)
Each item needs: size, what uses it, last change. No user or no recent change = flagged to Alex with its size. Kept on purpose = told to him too, with size and why, never silently.

## Known leftovers
- PC: AI model files from the 2026-12-23 test, about 52 GB in a container volume (likely ct-llm-cache, the rerun shows it). Kept only until the shared-model decision in the dg chat (queue task t7): the losers go then.
- PC: .NET SDK 8 is needed (icloud-app/install.ps1 builds with it): keep.
- PC: podman image `localhost/materialious-warp-gateway` (unused; `Gateway` in materialious.json is still used as a network name). `localhost/materialious-full:known-good` is the updater's rollback image: keep. Containers mat-warp-test* remove themselves 2 h after 2026-12-25 11:34 PM ET.
- PC: Materialious\clean-layer\nginx-backups and serve-backups (ChatGPT's old config copies).
- Zen: the uBlock line `@@||libre.tigon-cat.ts.net:8444^$image,subdocument` in My filters did not help. Not confirmed removed.
- GitHub: 210 old branches (listed in the commit message of branch archive/2026-12-25, which has every one of them as a parent, so nothing is lost). Deleting them failed from the cloud: git push --delete is cut off by the proxy, the REST call is refused (403). Works only from the PC's own git, if it is signed in. Delete each only if its tip still equals the archived one.
- GitHub: 5 open PRs from the retired lane system (440, 819, 884, 927, 929): degoog work, decide in the dg chat.
- Claude scheduled tasks: only two are active, both wanted (weekly memory cleanup, limit breaker grid). 17 finished or paused ones are off. Never delete them: that deletes their chats.
