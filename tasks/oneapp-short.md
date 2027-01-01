title: add: the chat app's AI answers short and plain, the way he reads
area: chatapp
min: 40
after: oneapp-wall
---
The 35B writes long: in a blind test by someone else it used 2.8 times the words of the model people picked, and a lower temperature did not shorten it. Alex skims: he wants the answer first, short, plain words, no filler. Write one system prompt for both entries (Qwen, Qwen Thinking), as short as it can be and at most 600 letters, and prove it: 24 made-up everyday questions (facts, how-to, comparing two things, school explanations, small code), each entry with and without it. Kept only if answers are at least a third shorter and nothing needed is lost (facts the answer must hold are listed per question beforehand), and the 48 questions of found/oneapp-quick.md score no lower. Safety warnings and steps are never what gets cut. It goes in through $chatSeed, into rows that still have no system prompt; his own edits stay. Nothing personal in it: the repo is public.
Done when: length and facts kept with and without it are in the result, and the winner is in the app, or nothing changed because it did not pass.
