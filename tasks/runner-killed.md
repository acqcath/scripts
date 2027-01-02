title: fix: a job runner killed from outside comes back by itself
area: pcjob
system: yes
min: 60
after: net-rejoin
---
push-retry.1 stopped for lacking system: yes. A runner killed from outside (for example taskkill /IM bun.exe) is not restarted until the next wake, because the watcher reads next-run.txt only before it sleeps (autoupdate-job.ps1, Ms-Until-Timer; files/ct-wait.js runs in the container and cannot see Windows' files). Let a time written during the sleep count too, the simplest way that adds no polling on Windows. Also keep job.txt for at least a day: it held only about 6 hours, so a bad night could not be read.
Done when: a test that fails on main shows a killed runner with work waiting coming back, and job.txt keeps a day.
