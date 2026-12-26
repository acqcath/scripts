title: talk: answer to Alex's ⚑ question on when the site-name rule should fire
area: talk
min: 5
---
Alex asked in ⚑ 1796974724393 (2026-12-11): "investigate whether we can distinguish between situations where the site name matching rule will apply vs when it should not ... then tell me about in claude".
Answer for Alex (no task needed unless he wants the guard):
- On that search the site-name rule did not fire. It only lifts a site whose name IS the search (or one letter off, 6+ letters) and only when some engine already has it in its top 3. The local restaurant that led has a longer name (name + city), so it was first by Google's own order (Google shows a nearby place) or by the reranker's small nudge, not by that rule.
- Its record at the time: the right site in the top 3 on 68 of 92 site searches vs Google's own 62.
- Where it could misfire: a search that is a common thing and also some company's exact name. Possible guard: lift only when the name's Wikidata entry lists that site as official, or the name has no other meaning. Measure on the site-search counter before shipping; drop it if it changes nothing.
- The real problems on that page are fixed by task r1796974724393 (forums box 3; the wrong film card and film-only Images when most results fit none of the listed meanings; the flag's tap area).
Done when: Alex has heard it and decided on the guard.
