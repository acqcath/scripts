title: fix: after GitHub refuses the PC's pushes for a while, the whole queue stands still until someone wakes it
area: runner
min: 40
---
Happened 2027-01-01: at 2:50 AM ET the runner stopped with "the queue branch refused the push 6 times: git push: remote: Invalid username or token" (job.txt). The same PC pushed fine at 11:11 AM, the moment a chat ran `wake`. In between nothing tried again: 8 hours, a whole night of jobs lost, and nothing told Alex.
Fix the cause: a stop over a refused push or sign-in sets its own next try (the job has Wake-At, a one-time wake): soon at first, then longer apart, at most 30 min, until a push goes through; the log keeps one line per stop, not per try. What had finished by then is sent, not done again. Find out why a good sign-in was refused if the PC's logs show it (GitHub down, or the token being renewed just then) and name it, or say it isn't known.
Done when: a test where pushes fail 6 times and then work fails on main and passes: the runner comes back by itself and starts the next task, with no outside wake.
