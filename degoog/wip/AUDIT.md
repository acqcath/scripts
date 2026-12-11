# degoog setup audit (control chat, 2026-12-11, v336). Findings only: nothing changed, nothing queued until Alex says.
Scope: structure, build/release/task machinery, key code paths, live feed. NOT a line-by-line read of the code.

## Remove (running or kept with no purpose)
1. server/15-ladder.js still queues every card search (11-rank ladderQueue) though its question is answered: page text
   gain 5 vs lost 39. Fetches 3 pages + a ~3 s model call each time.
2. M6 "kind" shadow (server/06): nothing it measures changes anything; model agrees with the forum list 0/23, so it can't
   replace the lists. Remove, or replace the judge.
3. Check etrial (idle), actw (task 24 already shipped), 16-probe measurements: drop each whose question is closed.
4. Dead files: wip/__pycache__, sweep.patch, renders/, ROUND3-BUILD.md, SNIPPETS-1204.md, HANDOFF.md (73k), NOTES.md
   (60k): fold anything live into SNIPPETS/QUICKSTART first. GATE.md is 170k and only grows.
5. STATUS.md commit after every merge (19 of the last 60 commits) + CONTROL step 0 ("?" = link) once task 97's ctl.sh lands.
## Unify
6. One way to start tasks: PC job Start-Lanes, control create_trigger and the unused `claim next` overlap.
7. build.py copies code from core.js/answers.js into the server by ~14 regex cuts: make one shared file both include.
8. ct-vision is called by hand in several places (health check written 4 times): one client.
9. 27 separate in-memory caches and 30+ JSON files, each with its own read/write: one cache + one store helper.
10. Every release commits four built copies of the same code (index.js, ct-page.js, .min.js, 1.27 MB install.ps1):
    have the installer fetch files at the commit instead.
## Fix
11. Tasks that can never start: 80 waits on Personalized-results data while the switch is off; 21, 32, 89, 94 wait "manual".
    Auto anti-SEO Lower also only runs with Personalized on (ANTISEO.md).
12. Install takes 74 s, 60 of them the self-check (feed 03:09).
13. Hundreds of merged branches pile up (cloud chats can't delete): GitHub "Automatically delete head branches".
14. CONTROL.md still describes the dropped GitHub-triggered routine; setup-autoupdate.ps1 says notes show on degoog's page.
