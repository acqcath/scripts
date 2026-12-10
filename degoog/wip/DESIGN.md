# degoog redesign (think it through, pick, build)

Alex, 2026-12-07, word for word: "ok btw it just change.d can we stop it from changing all the time esus christ. also i
dont think some of these things are even relevant at all, the general condition of it is shit right now. please stop
focusing on just making shit, lets focus on designing shit better"

## Where it stands (his PC, same search `wearing sports goggles uncomfy`, minutes apart)
- Top box first showed a "Concept" card: the search repeated as its title, "Origin: Reddit", off-topic questions.
- Then it changed to an unrelated research paper (swimming goggles and eye pressure; Cited by, Published in, Open access).
- Both sit above good results that answer the search. Text is tighter and smaller than the results under it.

## What the design must settle (make the call; Alex's feedback on the result is the test)
- When the top box appears at all (nothing is better than something irrelevant).
- What is shown never gets replaced or moves once it's on screen.
- Every element of Web, Images, Videos, Forums, News, Science: keep, change or remove.
- One type scale and spacing, phone + PC.
- His open question: reports with a real screenshot (idea: optional paste/attach in the report box; decide in the redesign).
Read first: PRINCIPLES.md, SNIPPETS.md (his earlier decisions).

- Alex, 2026-12-07: "i think discussions and forums text might be a smidge too small. u tlel me tho". Control's read of his
  PC screenshot: thread titles are smaller than the main result titles and the section heading is smaller still, so match
  titles to the main results and set the heading above them.

- Alex: "i also dont get why discussions and forums are 4. is that justifiable. can everything be justifiable pls". It is a
  hand-picked constant (files/page/08-blocks.js, `box("forum", ..., 4, ...)`): not justified. Count by what's worth showing.
- Alex: "same with images cant this be better somehow" (Images row on Web, same search, a discomfort question). Control's
  read: stock photos don't help that question, so the row shouldn't appear unless pictures answer the search; when it does,
  its size and count need reasons too.
- Alex: "also can the related searches thing be a toggle. im honestly not finding them too helpful" (second doubt, see
  SNIPPETS.md 2026-12-07). Control's pick: remove it outright rather than add a setting; if Alex wants the toggle, default off.
- Alex: "why are there two buttons for this. pls lets really focus on design over just making shit pls. this is so so so
  important". Opened "N from facebook.com" fold shows both "Hide 1 from facebook.com" and "Show less" (same job): one
  control per action, everywhere something folds or expands. Design quality outranks shipping anything.

## How we design (Alex, 2026-12-07; replaces the earlier approval gate and visual-only test)
Alex: "i also want u to just make the best choice. the real emphasis is that the way u design things (not just visually,
this is a super important distinction) plays a much larger role for bigger stuff and a smaller role in bug fixing"
**Design is deciding how a thing should work** (what it does, when and why, how it behaves and fails, how it's built, and
how it looks). **Its weight grows with how much the decision shapes the result and how costly a wrong one is.**
- Big (new feature, an area that feels bad, something many parts rest on): start from what Alex is trying to do, compare
  real alternatives incl. removing it, think through edge cases and how it fits everything else, probe the shakiest
  assumption (GATE.md), then build.
- Small (bug, typo, minor tweak): fix the real cause, check it fits the rest, ship.
- A bug that comes from a bad design is design work, sized to the design, not the symptom.
Make the best choice yourself and build it; no approval step. Alex judges the result and their feedback revises it.

## Decided (v229, 2026-12-08; Claude's calls, Alex: "make the best calls, and build them")
- Top box shows a card only when the search names its subject (core namesIt: most of the search's words are in the card, or all of the card name's words are in the search, or each holds half of the other). No "its page is about the search" fallback (that is how the goggles paper got in).
- The glance "word" card (dictionary-like) only when the search asks what a word means.
- Same search, same box: the first thing a search's box showed (a card, or the AI answer) is kept in this browser for 12 h (the results cache life); later loads never show another card. A meaning tap is yours and isn't held to it. Every device the same: task 37 (server-side memo).
- Next questions in the box's spare lines only when they fit the search as well as an unfolded result must; no scores = none (a filler line on a guess is worse than a shorter box).
- Block counts (forum threads, People also ask, papers): item k must beat the k-th result it pushes down. No cap when scores exist: a thread row is shorter than a result, so a block never outgrows what it displaces. Side-scrolling rows (videos, images, news) cost one slot.
- Images row only when the search's needs say pictures help and they are worth the results they push down; no worth data = no row (deliberate: the Images tab is one tap away). Fetched extras (threads from another search) likewise.
- No Related searches row (Alex twice: not helpful). The address bar's suggestions and the tabs are the next step.
- Type: four sizes by role, the same roles on every tab: heading (block names, above what they group) > title (results, threads) > body (the top box's name, semibold: task 38, Alex 2026-12-08 "idk if the big font really is doing it for me for the snippet"; snippets, facts, answers, buttons) > meta (sources, counts, dates). Phone body 13 -> 15 px (Apple HIG body 17 pt, Material 14-16 sp; Alex: forum text too small). The top box keeps its 24 px line grid.
- Fold: one button per opened fold (v228, another lane).
- ⚑ screenshot: always, automatic (Alex 2026-12-08): the page renders its own viewport to an image with each report (no real screenshot exists without a prompt; none on iPhone Safari), task 36. Built v236: clone of the live page + its CSS as text (@media decided against the real screen, :root -> the copy) -> SVG foreignObject -> PNG; sent in parts after the report; handed to the reports chat encrypted via ntfy (claude -p --cloud carries text only). Box: 4 chips (Missing result, Wrong order, Outdated, Slow), no version text, everything else as before.
- Top box name: body size, semibold (Alex 2026-12-08: the title-size name isn't doing it), task 38.
