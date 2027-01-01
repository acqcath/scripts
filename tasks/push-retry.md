title: fix: whenever the PC's job runner stops with work waiting, it comes back by itself (last night it stood still for 8 hours)
area: runner
min: 60
system: yes
---
Happened 2027-01-01: at 2:50 AM ET the runner stopped with "the queue branch refused the push 6 times: git push: remote: Invalid username or token" (job.txt). The same PC pushed fine at 11:11 AM, the moment a chat ran `wake`. In between nothing tried again: 8 hours, a whole night of jobs lost, and nothing told Alex.
Fix the cause: a stop over a refused push or sign-in sets its own next try (the job has Wake-At, a one-time wake): soon at first, then longer apart, at most 30 min, until a push goes through; the log keeps one line per stop, not per try. What had finished by then is sent, not done again. Find out why a good sign-in was refused if the PC's logs show it (GitHub down, or the token being renewed just then) and name it, or say it isn't known.
One rule for the whole class, not one for pushes: however the runner ends (refused push, no internet, a crash, its own time limit, an error it does not know), if work is waiting and Alex has not paused it, the job sets the next try, the same spacing for all. Only his pause, a game and a real need for him (an expired sign-in) end without one. Look at the past stops in job.txt and name which of them this would have caught.
Done when: each kind of stop above has a test that it comes back, a pause and a game still hold, and a test where pushes fail 6 times and then work fails on main and passes: the runner comes back by itself and starts the next task, with no outside wake.
