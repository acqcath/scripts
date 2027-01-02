title: fix: degoog can see whether the wall is on and proven, and asks Alex for approvals on his phone
area: pcjob
system: yes
min: 120
after: runner-killed
---
oneapp-wall.1 stopped for lacking system: yes. files/server/11b-wall.js needs wall.json and wall-proof.json inside degoog's container, and nothing copies them there; approvals from the phone need the same path back. Do it where needs.json is already copied in (autoupdate-job.ps1), the same way. The wall stays OFF: no proof file, an old one or a changed wall.json = off. Never run wall.ps1 or make the Windows account; that is Alex's own step later, after a review.
Done when: tests that fail on main show off without proof, off with a stale proof, on only with a fresh one, and an approval from the page reaching the PC once and only once.
