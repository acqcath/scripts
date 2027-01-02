title: fix: the chat app loses web search, page reading and running code after the first message of a new chat
area: chatapp
min: 60
after: oneapp-writeup
---
Alex asks a follow-up like "look it up" in the same chat and the 35B cannot search: found/oneapp-trace.md, "The second turn of every chat". Turn 1 of a new chat sends features web_search and code_interpreter true, turn 2 in the same open page sends both false, and a reload brings them back. It also makes the engine re-read about 5,300 tokens.
First reproduce it in a throwaway copy of the app (same image, made-up account, memory limit, never the live ct-chat), also at iPhone size and as a saved Home Screen app. Then fix it at one place, the simplest that survives an app update, in this order: a newer release of Open WebUI that has it fixed (name version and date, read what else changes); a setting; one small server-side filter made by the seed that turns both on for every message of both entries. Not a patch of the app's page code. If a person turns web search off by hand in a chat, say what happens to that.
Check before and after that degoog and ct-chat answer; stop and free everything if they don't.
Test: a made-up chat of 4 turns where turns 2 to 4 each need a search, a page or code, on both entries, three times: the tools must be there on every turn, and the engine must reuse the start of turn 2. Add a test that fails on main.
Done when: that holds and the fix is in the app, with the numbers before and after.
