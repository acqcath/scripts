title: fix: a pause for one task never starts it when finished tasks hold both seats waiting to release
area: runner
min: 25
system: yes
---
Happened 2026-12-31: `pause --for oneapp-pc` at 11:05 PM ET while 370 and 371 ran. Both finished their work, then waited in release() (runner.js, the guardF loop: no release under a pause for another task) and kept their seats; oneapp-pc waited for a free seat. Neither could move until the guarded task was dropped by hand at 11:46 PM.
Fix the cause in the simplest way: a task that only waits for the pause to send its release holds no seat (so the guarded one starts), or the guarded task's pause counts for releases only once that task runs. Pick the one that still keeps releases and installs away from the measurement while it runs.
A finished change is on branch kept/pause-seats-118b (full suite passed): take it over, check it, ship it.
Done when: a test with two seats, both tasks finished and waiting to release, and a pause for a third that has not started, fails on main and passes: the third starts, no release happens while it runs, both release after it.
