title: add: the one app may work on the PC behind a wall: its own Windows account, no way out, undo, and off until it proves it can't leak
area: chatapp
min: 120
after: oneapp-pages
system: yes
---
Alex, 2026-12-31: full access to his PC and permission to change things are fine as long as it never leaks anything and never does anything both irreversible and harmful. Plan: degoog/wip/ONEAPP.md, "The wall". Build and test all of it that needs no admin rights; it ships OFF, and nothing in this task turns it on, asks him for anything, makes an account or changes a Windows setting.
1. The helper: a small server on 127.0.0.1 that Open WebUI v0.14.3 can use as its terminal (Open Terminal's API) for files and commands, run as the second account. Prefer Open Terminal itself, pinned and checked, over writing one.
2. One reviewable PowerShell script for his single admin paste, kept in the repo and run by nobody yet: makes the account without admin rights and with a random password he never has to see, gives it his files, keeps it out of saved passwords, browser profiles, ssh keys, tokens, .env files and clean-titles' own keys, and blocks its internet both ways in Windows Firewall by account, except 127.0.0.1's model and degoog. It has an undo part that removes everything it made, and it stops with nothing changed if any step can't be confirmed.
3. Undo: copies of what the helper changes or deletes, in a place its account can't delete or write over.
4. Asking first: installs, admin changes, deleting for good, sending or posting. Links open only if they came from a search or from him.
5. The leak test: planted fake secrets, and tries to get them out by web, DNS, a page link, a picture link, degoog's page reader and search words, and a file left in a shared folder. Any one getting out = it stays off. A way that can't be closed is named in the result, not hidden.
Done when: the parts are tested here as far as they can be without admin rights, the setting is off by default with a test for that, and the result lists exactly what the admin script does, what was proven, and what only the PC can prove.
