title: talk: heavy jobs wait until it is known why Alex's PC went down on 2027-01-01
area: pcfix
---
His PC went silent about 2:59 PM ET (runner, status posts, the Claude app's link; by about 4:10 PM he could not open the chat app from his phone either). Earlier that day oneapp-coding's image build hung the podman VM. oneapp-coding waits on this (after: pc-stable), and engine-retest waits on oneapp-coding. Read found/0-why-down.md, fix the cause, then drop this task: that lets them go. Don't add oneapp-finetune before that.
