# NEXT.md: open degoog tasks (the ONLY place hand-offs live)

Why: memory, chat text and scheduled-task prompts belong to one Claude account and don't move to another; the repo does
(2026-12-06: the v194 task list and old design talk existed only on the old account). So:
- Any chat that leaves work open writes it here, self-contained, in its last PR (done tasks deleted, not ticked).
- Parallel lanes (the user, 2026-12-06: liked several chats at once): a hand-off schedules ONE chat per independent
  open task, at most 2 at a time (2026-12-06 cons check: lanes save wall time, not tokens; more = usage-limit
  bursts (99% hit 2026-12-04), clashing implicit decisions, and two releases at once make a ⚑ harder to pin on one), each prompt ONE line: "degoog: read
  degoog/wip/NEXT.md and QUICKSTART.md, then do task N." Tasks that touch the same module or depend on each other
  are one lane. Releases stay safe in parallel: release.sh refuses a number main already used (exit 3 = rebranch
  from origin/main as the next number) and each chat still releases once.
- Claim first: a chat's FIRST push (small-edit path, before any build) marks its task `[claimed <UTC time>]` here,
  so no other chat takes it; a claim older than 3 h with no open PR is free again. No task given = the first
  unclaimed one.
- Decisions go to their spec file (top box: SNIPPETS.md), commands/facts to QUICKSTART.md; this file only lists work.

## Open (2026-12-06)
1. Older asks, checked 2026-12-06 by the v194 chat against QUICKSTART/NOTES/MAP/GATE/CUTS: none built. Each is a
   build (big work: GATE.md line, probe, kill signal):
   a. "N more from <site>" folds vs a Discussions-style grouped box, decided from real signals (e.g. how the site's
      results score against the search, how many, whether they're one thread/one product), not a fixed rule.
   b. Folded/unrelated results only as ONE row at the very bottom, shown only when endless scroll truly ran out
      (SNIPPETS.md 2026-12-05 decision). Today: Web folds "N unrelated results" at each batch's end (v189, page/02
      relPass/foldPass); Images/Videos put their "N unrelated" row after the grid (page/03 mediaFoldAdd). This is the
      one remaining box from the v194 audit of things drawn at the end of the list.
   c. People also ask placed by how its questions rank against the results (same worth rule as page/08 place), not
      fixed after result 3 (page/05 paaAnchor).
   d. Relevance check on every tab and box (porn images showed on non-porn searches): relevance, not filtering; the
      images row / Images tab use image AI (page/03 mediaRel) but off-topic pictures still showed.
2. [claimed 2026-12-06T22:08Z] Headless: the 4 rows with cls 0.00325 at 390 (div#results-layout 214->218, react useEffect cleanup and others)
   make run.cjs exit 1 on main too (v193 and v194 identical): find the 4 px shift and fix it.
3. Top box: build SNIPPETS.md "Claude's picks on what Alex delegated (2026-12-06)" (big work: gate it). Lookup ladder:
   wait for status `ladder` (v195 shadow probe) to reach n >= 30, then apply GATE.md v195's kill signal. Unapproved
   proposals stay unbuilt; where a proposal conflicts with task 1D (don't reorder facts), 1D wins.
4. [claimed 2026-12-06 22:08 UTC] Blocked sites (Claude's pick, Alex 2026-12-06: "figure out the best option ... skipping the blocked sites entirely, or ... finding it thru alternatives"):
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
6. [claimed 2026-12-06 22:16 UTC] Report cost: the PC job already reads each send's total_cost_usd (autoupdate-job.ps1); put the last send's cost and
   prompt size on the status feed (`job.cost`, `job.chars`) so report-token fixes are based on numbers; trim flagPick
   only where the numbers show waste.
