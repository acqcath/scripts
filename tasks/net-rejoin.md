title: fix: the PC gets its internet back by itself when wifi says connected but no name can be looked up
area: pcjob
system: yes
min: 60
---
Alex, 2027-01-01: "why keep happening pls prevent". From 2:59 PM to 2:19 AM the PC was on and wifi said connected, but nothing could be looked up, so search and the chat app were gone for him for 11 hours (found/0-why-down.md, found/0-why-offline.md: wifi's sign-in restarted three times at 3:01 and 3:07 PM, then no names; one wifi reconnect at 2:19:58 AM brought everything back a second later). Why the network broke is not known.
The watcher already wakes every 10 minutes then and logs "main's commit unreadable: could not resolve host". Hook in there, no new timer and no second program: when no name resolves on two wakes in a row (checked with two unrelated well-known names, so GitHub being down is not it) while wifi is up, reconnect to the same saved network once, without admin rights, and look again. Still nothing: try again after 30 minutes, then every hour. Never touch it when wifi is off or was disconnected by hand, when a cable carries the internet, or when names resolve. First see whether a fresh address and an emptied name cache (ipconfig, no admin needed for it) are enough, as the gentler step. Log times and outcomes only, never the network's name.
Test the decision with made-up states (fails on main). Do NOT disconnect his real wifi as a test before 2 AM or after 7 AM ET; say in the result that the real reconnect is unproven if it was not run.
Done when: the decision is tested for each case above and it is in the release.
