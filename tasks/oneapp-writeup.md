title: add: the chat app writes every write-up in one tone and one format
area: chatapp
min: 60
after: oneapp-short
---
Alex wants write-ups that always have the same tone and format, not ones that copy how he talks. Try the light way first: one reusable how-to in the app (an Open WebUI skill, or the smallest thing of its own that the 35B loads by itself when a write-up is asked for), on for both entries. Its rules: plain, clear, polished, first person where the task asks for it; connected sentences, each point a claim and a concrete example; simple headings, no bold inside sentences, a table only for results; every point the task asks for and nothing extra; no em dashes, semicolons, "not X but Y", lists of three for effect, or stock AI words; never a made-up source or number, a missing fact is named as missing. Plus one short made-up example of a good one.
Test: 12 made-up write-up tasks of different kinds (lab, reflection, design critique, research summary), three times each, with and without it, both entries. Count by code what code can count (headings, forbidden marks and words, length against what was asked), and judge blind if tone and format match across the three and across tasks. An ordinary question must not get write-up form.
Keep the 12 tasks and the counts as a test that the fine-tuning trial (finetune-dry) and any later version have to beat.
Done when: how often each rule held with and without it is in the result, and it is in the app if it clearly helps.
