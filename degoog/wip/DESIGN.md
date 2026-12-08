# degoog redesign (design first; nothing gets built until Alex approves it)

Alex, 2026-12-07, word for word: "ok btw it just change.d can we stop it from changing all the time esus christ. also i
dont think some of these things are even relevant at all, the general condition of it is shit right now. please stop
focusing on just making shit, lets focus on designing shit better"

## Where it stands (his PC, same search `wearing sports goggles uncomfy`, minutes apart)
- Top box first showed a "Concept" card: the search repeated as its title, "Origin: Reddit", off-topic questions.
- Then it changed to an unrelated research paper (swimming goggles and eye pressure; Cited by, Published in, Open access).
- Both sit above good results that answer the search. Text is tighter and smaller than the results under it.

## What the design must settle (look and keep/drop calls: Alex's feedback is the test; show him mockups, one pick)
- When the top box appears at all (nothing is better than something irrelevant).
- What is shown never gets replaced or moves once it's on screen.
- Every element of Web, Images, Videos, Forums, News, Science: keep, change or remove.
- One type scale and spacing, phone + PC.
- His open question: reports with a real screenshot (proposed: optional paste/attach in the report box; not approved).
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

## Always (Alex, 2026-12-07: "can u make it so we're always focused on the design before we just implement shit")
Every change to how degoog looks or behaves: design it, show Alex (mockup or plain words), build only what they approve.
Enforced by release.sh (exit 8). Fixing something broken back to its approved look needs no new approval ("report fix").

## Approved (one line each, added only after Alex says yes: `- approved task N: <what>, "<Alex's words>"`)
