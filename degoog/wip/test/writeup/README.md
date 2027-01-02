# Write-up bench (task oneapp-writeup)

12 made-up write-up asks (tasks.cjs: 3 lab, 3 reflection, 3 design critique, 3 research summary; 4 of them ask for a fact they do not
give) + 16 ordinary questions. `count.cjs` counts by code, per answer: 2+ simple headings, no bold, no bullets, no em/en dash, no
semicolon, no "not X but Y", no list of three, no stock AI word, a table only in a lab, length within 25% of the ask, every named point,
no number or source the ask did not give, first person when asked (else none), a missing fact named as missing.

- `bun run.mjs <normal|think> <with|without> out.json 3` on the PC (needs Basalt); `bun run.mjs --count out.json [entry]` recounts saved answers.
  It prints each rule next to "to beat" = baseline.json's `<entry>_with` count. A version is better only if it holds every rule at least
  as often, and the ordinary questions stay at baseline.
- `bun judge.mjs out.json`: the 35B (thinking low) reads the 3 answers of each task, and one answer of each kind, shuffled and unlabelled,
  and scores 1-5 for one tone and one format. baseline.json `judge`.
- Result 2027-01-02 (held of 36; ordinary ok of 32, noise about +-3):
  normal without -> with: headings 1->36, no bold 17->36, no bullets 29->35, no em dash 16->33, no semicolon 32->33, no "not X but Y" 32->31,
  no list of three 31->27, no stock word 29->31, length 32->31, points 35->33, first person 28->33, missing fact named 8->9 of 12, ordinary 23->24.
  think without -> with: headings 0->36, no bold 11->36, no bullets 27->36, no em dash 17->36, no semicolon 24->36, not-but 31->35,
  list of three 26->34, stock 33->36, length 36->35, points 35->34, first person 26->32, missing named 10->12 of 12, ordinary 31->32.
  Judge (same task / across kinds): normal 3.50/2.11 -> 4.00/3.89, thinking 3.92/2.67 -> 4.58/4.11.
- "no_made_numbers" counts every number the ask did not give, so a sum or difference the write-up works out counts too (23->26, 23->30 of 36).
