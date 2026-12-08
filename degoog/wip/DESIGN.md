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
