Results (12 made-up asks x3 tries = 36 per rule, without -> with the how-to; Qwen / Qwen Thinking).
Simple headings: 1 -> 36 / 0 -> 36.
No bold: 17 -> 36 / 11 -> 36.
No bullets: 29 -> 35 / 27 -> 36.
No em dash: 16 -> 33 / 17 -> 36.
No semicolon: 32 -> 33 / 24 -> 36.
No "not X but Y": 32 -> 31 / 31 -> 35.
No list of three: 31 -> 27 / 26 -> 34.
No stock AI word: 29 -> 31 / 33 -> 36.
First person as asked: 28 -> 33 / 26 -> 32.
Missing fact named (12 asks): 8 -> 9 / 10 -> 12.
Length within 25% of the ask: 32 -> 31 / 36 -> 35.
Every point the ask names: 35 -> 33 / 35 -> 34.
Ordinary questions (16 x2): the form stayed the same (23 -> 24 of 32 / 31 -> 32). Word counts vary about +-15% between identical runs.
Blind judge, 1-5: same task three times 3.5 -> 4.0 / 3.9 -> 4.6; one style across the four kinds 2.1 -> 3.9 / 2.7 -> 4.1.
The two conflicts (09-meaning.js, runner.test.js) were the same two fixes main had made at the same time (the currency call's `now`, and a reset time 5 hours ahead). I kept main's wording in both and dropped mine. The marks are gone.
Full suite after the merge, with CT_TASK unset so the runner tests run: 838 pass, 0 fail. I restored install.ps1 and ct-page.js/ct-page.min.js to the merged version after the build.