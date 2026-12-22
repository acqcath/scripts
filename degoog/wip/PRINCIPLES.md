# degoog principles (Alex, 2026-12-07, approved in the control chat: "check everything")

Every change and every audit is judged against these and against Alex's degoog decisions in Claude memory
(/areas/degoog-design.md, not repeated here). Specific rules (SNIPPETS.md, NEXT.md) apply them; where a specific rule
and a principle clash, the specific rule wins and the decision is written into its spec file.

## Justified (the rule itself: memory, degoog-design)
Each element, count, size, spacing, order and position on screen has its reason written in its spec; "it was already
there" is not one. No reason = remove it or find the right value; counts follow what's actually worth showing, never a
fixed number picked by hand.

## Consistency
1. One rule per kind of thing: true on one tab/device/browser = true on all.
2. Predictable: the same kind of thing always looks the same, sits in the same place, does the same thing when tapped.
3. Earns its place: anything shown must be worth more than what it pushes aside, or it goes.
4. Reversible over destructive: set aside with a way back, unless Alex said a thing should never appear.
5. Quiet: no filler, no labels stating the obvious, no surprises, nothing that needs Alex.
6. Specific beats general: the rule made for the exact case wins; write the decision down so the clash never recurs.

## Sensibility (acts the way a thoughtful person would expect, without Alex having to think)
1. Matches intent, not just words (find a site, learn a fact, compare, browse).
2. No surprises: behaves the way Alex would guess before trying it.
3. Proportionate: small searches get small answers, big questions more; nothing louder or bigger than needed.
4. Fits the situation: this search, this device, right now; no fixed layout forced on everything.
5. No contradictions: never two things that disagree, never repeats itself, never undoes on one tab what another did.
6. No dead ends: always a next step (more results, another meaning, the source, a way back).
7. Fails gracefully: broken or empty -> quietly the next best thing, never an error, blank or junk.
8. Honest: no fact, number or label it can't back up; a guess is never dressed up as certain.
   No fallback numbers, ever (Alex 2026-12-21: "i dont want any fallback numbers at all. ever. i dont like lies like this whatsoever, it is far better to be honest that you do not know"): a value that isn't known shows as "unknown" or not at all, on degoog, in STATUS.md, in ctl.sh and in replies.
9. Respects time: best thing first, no waiting or digging; anything that slows Alex down must be worth it.
10. Good defaults: works well out of the box; settings are for taste, not for fixing bad behavior.
11. Only clear wins (the rule itself: memory, degoog-design "no benign additions"): close call = no change; cutting
    what doesn't pass the bar is a valid fix.
12. Fast and private (Alex 2026-12-10: 'dont make hella bandaid fixes only make really solid effective fixes that are worth building and dont add much latency; speed is a top priority here and so is privacy'): every change states its latency cost in the gate (first-results p50/p90 before/after, measured; nothing may wait on the model, a slow engine or an extra request before the page draws; extra work runs in parallel or after paint) and its privacy cost (nothing new leaves the device or reaches a new party; personal data stays local).
