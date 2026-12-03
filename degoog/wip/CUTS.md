# Cut features waiting for the user's OK (kept so any can come back)

A row stays until the user approves that cut (or approves the cuts and the new version that replaced them); then
delete the row and keep going (user, 2026-12-03). Every cut adds a row here in the same commit: what it did, why it went, and how to restore it (the last commit that
still had it: `git show <ref>:degoog/wip/files/<file>`, or revert the cutting commit). Newest first.

| Cut in | What it did | Why | Restore from |
|---|---|---|---|
| v157 (M1) | Separate Settings switches "Learn the layout from searches" (default on) and "Typo fixer: learn words from my results" | folded into one "Personalized results" switch, default off (user 2026-12-03: one place; best experience with no personal data) | v156 server/12-routes.js settingsSchema `learnLayout`, `learnFromResults` |
| v157 (M1) | Kept by default, across searches: layout learning (learn.json), auto-Lower counts (sites-auto.json, and the sites it lowered), first-screen cutoff median (cut.json), quick-view failure counts (qv-domains.json), news/images/stars hashes in localStorage | only with Personalized results on now; off deletes them and gives auto-Lowered sites back. Off: anti-SEO lowers within the page, every block with a share is fetched and placed by the page's own results | v156 server/06-seo.js, 10-needs.js `cutAdd`/`cutNow`/`SHOW_LEARN`, 04-pages.js `qvCount`; page/08 `hashStore` |
| v156 (92e7498, PR #163) | "Official docs first": a hand list (react -> react.dev, python -> docs.python.org...) + CODEY word list moved that site's result to #1 on programming searches (core.js `DOCS`, `docsFor`, `planPage`) | overrode Google's order (user decision 2026-12-03: Google leads); hand-made list | cc30428 core.js, page/02-list.js; tests in test/core.test.js "docsFor" |
| v156 (92e7498) | Site searches ("asura scans") moved the matching site with the most results to #1 | overrode Google's order; Google's top matching site is now the one meant (look-alike folding kept) | cc30428 core.js `planPage` nav block (`unshift`) |
| v156 (92e7498) | Anti-SEO "AI wording" sign: phrase lists (`AI_STRONG`, `AI_WEAK`: "delve", "in conclusion"...) counted toward auto-Lower | wording detectors misfire (Liang et al., Patterns 2023); old site counts were restarted once | cc30428 core.js `aiTell`; server/06-seo.js |
| v156 (92e7498) | Auto-Lower after a fixed minimum of 5 searches with signs on most | magic number; replaced by 95% posterior (core `seoVerdict`) | cc30428 server/06-seo.js `SEO_MIN` |
| before v51 | YouTube description fetch appended to video results | grew a result already on screen (layout shift), not sure to arrive | HANDOFF.md "Cuts" |
