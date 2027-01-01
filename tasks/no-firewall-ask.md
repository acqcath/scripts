title: fix: the test browser makes Windows ask Alex about public and private networks
area: runner
min: 30
---
2027-01-01, 12:30 PM ET: Windows Firewall asked him to allow "chrome-headless-shell.exe". The tests' browser opens something that listens beyond 127.0.0.1 (a guess: Chrome's own device discovery, mDNS, or WebRTC). Find on the PC which socket it is (never click or change the firewall, no admin), and start the browser in every place that launches it without that, from one shared list of start options instead of each test its own.
Done when: a test checks that every launch uses the shared options, and on the PC a full picture run leaves no listening socket of that browser outside 127.0.0.1.
