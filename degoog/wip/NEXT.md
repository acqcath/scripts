# NEXT.md: open degoog tasks (the ONLY place hand-offs live)

Why: memory, chat text and scheduled-task prompts belong to one Claude account and don't move to another; the repo does
(2026-12-06: the v194 task list and old design talk existed only on the old account). So:
- Any chat that leaves work open writes it here, self-contained, in its last PR (done tasks deleted, not ticked).
- A scheduled hand-off prompt is ONE line: "degoog: read degoog/wip/NEXT.md and QUICKSTART.md, then do task 1."
- Decisions go to their spec file (top box: SNIPPETS.md), commands/facts to QUICKSTART.md; this file only lists work.

## Open (2026-12-06)
1. v194 (scheduled chat "degoog v194 follow-ups" started 2026-12-06 16:40 ET; if no v194 PR is merged, do it here).
   Big work: GATE.md line first, cheap probe, kill signal. v193's fixes were bandaids; fix the class:
   A. Related searches (page/04) through the normal box placement (core fmtShares/boxWorth/boxAt/boxSpot like
      page/08 place): drawn only where worth beats the results it pushes down. Audit every box drawn after
      #results-list for the same end-of-endless-scroll problem.
   B. Card meaning (answers.js meaningPick/meaningSwitch): ct-vision /embed similarity (meaning label+desc+extract vs
      top results) instead of word overlap; Wikipedia primary topic only a prior; old rule only when /embed is down;
      row order follows the scores.
   C. Chips: no single-word guessing; Wikipedia's (qualifier) or Wikidata's short description shortened to fit.
   D. Card entity from the RESULTS (encyclopedia article via kpMatch, or the name the top titles share), replacing
      v193 server/03 kpShorter. Whenever kpMatch passes, the same sourced card in the top box, same layout as for
      the plain name, never the AI summary instead. Don't reorder facts to lead with the asked one.
   Made-up names in tests; headless before/after numbers; PR body lists each ask.
2. Older asks, check if built (QUICKSTART/MAP/GATE/CUTS), else do: "N more from site" fold vs Discussions-style box
   from real signals; folded/unrelated results only as one row at the very end, shown only when endless scroll ran out
   (SNIPPETS 2026-12-05); People also ask placed by how its questions rank against the results; relevance check on
   every tab and box (porn images on non-porn searches): relevance, not filtering.
3. Top box: build SNIPPETS.md "Claude's picks on what Alex delegated (2026-12-06)" (big work: gate it, probe the lookup
   ladder first). Unapproved proposals stay unbuilt; where a proposal conflicts with task 1D (don't reorder facts), 1D wins.
4. Blocked sites (Claude's pick, Alex 2026-12-06: "figure out the best option ... skipping the blocked sites entirely, or ... finding it thru alternatives"):
   never fight blocks. (a) Detect: a fetched page whose title doesn't match its result's title (captcha/"are you a
   robot" served as 200) = blocked, same as 403/429/503 after the existing curl-impersonate retry. (b) Skip: remember
   blocked hosts (memory only, forget after the median gap between their blocks) and don't fetch them again; their
   result still shows normally, and the card still uses the engines' own snippet text for it. (c) Alternatives: take
   the facts from unblocked sources about the same thing: Wikidata, the maker's own page, other stores / review sites
   in the results (same model number), package/paper registries. Ruled out: retry from the PC's own IP (privacy, more
   parts), headless browser (RAM, still captchas), paid APIs, third-party readers (see your searches), archive copies
   (stale prices). Probe first: on ~20 product searches, count how often an unblocked result gives the card >=2 facts.
5. PC CLI was re-signed to the new account (Alex, 2026-12-06): after the next ⚑, the status feed `job` should show a
   send to a new reports session; if it fails, fix per QUICKSTART "Another Claude account".
6. Report cost: the PC job already reads each send's total_cost_usd (autoupdate-job.ps1); put the last send's cost and
   prompt size on the status feed (`job.cost`, `job.chars`) so report-token fixes are based on numbers; trim flagPick
   only where the numbers show waste.
