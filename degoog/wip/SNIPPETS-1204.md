# SNIPPETS-1204.md: the 2026-12-04 design chat, moved word for word from SNIPPETS.md (2026-12-06)

## GLANCE.md: the 2026-12-04 design chat, word for word (+ gaps vs built)

# GLANCE.md: top box, meaning switcher, fact rows (decided design, kept word for word)

Read this before touching the top box, the meanings row or result fact rows. It replaces summaries in handoffs:
a handoff points here and never re-summarizes it. Mockup values are placeholders, not checked facts.

## Where newer decisions override the 2026-12-04 design chat (newest wins)
- No source line or "More ↗ source" link on the card (Alex, 2026-12-04). The ONE action row stays
  (listen / watch / call / install / jump to recipe): it's an action, not a source credit.
- No quoted-sentence snippet anywhere. The top box is ONE thing: the glance card (Alex, 2026-12-04).
- Fixed box size, zero layout shift. Proposed 2026-12-05, not yet decided: 3 sizes picked from the search's
  wording before paint (S 3 lines: direct question / M 7: a thing / L 11: how-to, best, vs).
- Rejected 2026-12-05 (Claude's own proposal, contradicted this design): flowing fact text with no labels,
  13+ facts and trivia per card. "Use the space well" = more glance-level rows (2 columns on PC), never deeper facts.
- The compact Wikipedia-style meanings list was rejected (Alex): the sliding pill row replaces it.

## Built vs designed (checked against QUICKSTART, 2026-12-05)
| part | designed (below) | built |
|---|---|---|
| card shape | label/value rows, label muted, value bold, 2 cols PC / 1 phone | v188: model-picked formats drawn as inline pieces, no label column |
| card content | per kind: what it is, 1-3 decision facts ranked against the search, one action | v188: 12 generic formats; "entity" covers every kind; no action row |
| card data | page JSON-LD, Wikidata, cached GitHub/npm/PyPI/OpenAlex | v188: an AI model reading result snippets (numbers grounded) |
| kinds | song, product, medication, element, recipe, movie, TV, book, app, code, game, course, place, event, paper, job, public person, company, city, team | not per kind |
| meanings | clustered from the search's own results, one-word labels, pill row like tabs, tap swaps card + reorders results | v105: Wikidata wbsearchentities chips, painted before load only |
| fact rows | one muted row per result, per kind, next visit only | not built ("next in the user's order") |

## Glance card (decided, glance level)
remember  the info should be stuff that is not too in depth just stuff that i actually want to know from surface level scan that way if i want to do more reserach i can look at other websites. insetad include the most important info at a glance for a quick search

Saved. Cards are now capped at glance level: about 4-5 rows of what you'd want from a quick scan, and anything deeper is a link to the source instead of more rows. Trimmed versions:

SONG — Something                  PRODUCT — Yamaha DBR10
The Beatles · Abbey Road · 1969   10" powered PA speaker
Rock ballad · 3:03                $399 list · 4.6 ★
Listen  Spotify · YouTube         1000 W · 23 lb
                                  Details ↗ yamaha.com

MEDICATION — Lithium carbonate    ELEMENT — Lithium (Li)
Mood stabilizer for bipolar       Alkali metal · atomic no. 3
Rx only · Lithobid / generic      Lightest metal, floats on water
Key risk  needs blood-level checks  Used in batteries
More ↗ MedlinePlus                More ↗ Wikipedia

RECIPE — Chicken tikka masala     MOVIE — Dune: Part Two
45 min · serves 4 · easy          2024 · 2h 46m · PG-13
4.8 ★ (1.2k)                      Sci-fi · 8.5 IMDb
Jump to recipe ↗                  Watch  Max

APP — Notion                      CODE — astral-sh/uv
Notes & docs · free + paid plans  Fast Python package manager
iOS, Android, Mac, Win, web       ★ 62k · v0.9.2 (Nov 2026)
4.7 ★                             pipx install uv  [copy]

PLACE — Primanti Bros. (Strip)    COURSE — 15-213
Open now · till 2 am · $$         Intro to Computer Systems
4.5 ★ · 46 18th St                12 units · Fall, Spring · ~13 h/wk
Call · Directions                 Prereq 15-122

TEAM — Pittsburgh Steelers        PERSON — George Harrison
8-4 · 1st AFC North               Beatles lead guitarist
Last  W 24-17 vs BAL              1943 – 2001 · Liverpool
Next  Sun 1 pm vs CIN · CBS       More ↗ Wikipedia

(Values are placeholders showing the format.)

What fits on a card:

First line: what it is.
Next: the 1-3 facts you'd decide on at a glance (time, rating, price, record, when).
Last: one action (listen, watch, call, install, jump to recipe).
Everything else: dropped, with a link to the source.

Which facts make it is still ranked against your search: "dune runtime" puts the length first, "lithium side effects" puts the key risk first.

## One card, not one per result; data; person cards
On profile-style snippets (ideas only, nothing built): if every result got a wiki-style profile, it would bring back the overload v103 just removed. My refined version: one profile card for the thing your search is about, and every other result keeps the one-line fact row.

How the card works:

Fields: each kind has a pool of possible fields. The reranker scores each field against your search, and the card shows only the ones that earn their place. "lithium dosage" shows the dosing rows, "lithium" shows the overview rows.
Layout: label/value rows, labels muted and values bold, the same on every kind. Two columns on pc, one on phone. It fits the first screen on its own, and a "more" link covers the rest.
Data: the page's own published data, Wikidata, and APIs already in use. Nothing is guessed, and a missing field is left out, never shown as "N/A".
This joins up with the meaning switcher: when a search has two meanings (lithium element vs medication), the buttons swap the whole card.

The serious flaw: a person card for a private individual would turn into a dossier. Person cards should only appear when Wikidata lists the person, meaning a public figure.

(medication key-risk row:) Medication: one key-risk row.

## Fact row for every other result
1. One snippet line for every kind of result

Every kind uses the same look: one muted row under the URL, 2-3 facts separated by ·, and only ★ and ✓ as icons. On a phone the least useful fact is dropped until the row fits, so nothing is ever cut off with "…".

RECIPE     4.8 ★ (1.2k) · 45 min · 520 cal
HOW-TO     25 min · 8 steps · needs a drill
PRODUCT    4.6 ★ · 2024 · 700 W, 10" woofer
REVIEW     verdict 8/10 · best: battery · worst: weight
APP        4.7 ★ · free · iOS, Android
BOOK       Ursula K. Le Guin · 1969 · 304 pages
MOVIE/TV   2023 · 2h 14m · 7.9 ★
SONG       The Beatles · Abbey Road · 1969 · 3:03
ALBUM      2026 · 11 tracks · 44 min
PODCAST    48 min · Nov 20
VIDEO      12:41 · 2.3M views · 2 yr ago
GAME       PC, PS5 · Mar 2025 · Very Positive (92%)
EVENT      Sat Dec 6 · Petersen Events Center
PLACE      open till 10 pm · $$ · 4.5 ★
ARTICLE    2 h ago · 4 min read · paywall
OPINION    Opinion · Nov 26 · by J. Smith
FORUM      r/DJs · 48 comments · top answer ✓ · 1 yr ago
Q&A        ✓ accepted · 312 votes · 2019
REPO       ★ 12.4k · TypeScript · updated 3 d ago
PACKAGE    v5.2.1 · 41M/week · MIT
DOCS       Python 3.13 · updated Oct 2026
PAPER      Nature · 2024 · 312 citations · open access
WIKIPEDIA  1969 Beatles song   (its one-line description)
DICTIONARY noun · /ˈsʌmθɪŋ/
HEALTH     Mayo Clinic · medically reviewed Jan 2026
GOV/LAW    .gov · updated Oct 2026
COURSE     15-213 · 12 units · Fall, Spring   (CMU card data)
JOB        $85-110k · Pittsburgh / remote · 3 d ago
VEHICLE    2019 · 42k mi
LISTING    3 bd · 2 ba · 1,400 sq ft
PDF        PDF · 24 pages · 2.1 MB
DATASET    CSV · 1.2M rows · updated monthly
DEAD PAGE  page gone · archived copy ↗

Where the facts come from:

Most come from data the pages already publish for search engines. Those ≤6 first-screen pages are already fetched, so there are no new fetches.
Videos, Reddit and Q&A sites use the metadata the engines already send.
Repos, packages and papers need one cached batch call each (GitHub, npm/PyPI, OpenAlex).

Which facts show: they're ranked against your search ("quick dinner" puts time first), and a fact that's the same on every result is dropped. A line only appears on the next visit, so nothing moves on screen.

The flaw: sites that block servers (Amazon, many stores) get no line.

## Meanings: finding, labels, tapping, no card
i dont think u should reuse wikidatas other meanings. idk maybe its a good idea maybe not. pls just do the best implementation of this and be fast and efficient and accurate as possible and extensive for any kind of search. i dont think this shoul dbe based off logged data at all. elaborate more on the atpaping mechanic. epxplain the no snippet. i think the labels should be pretty much one word only maybe 2 if absolutely necesssary. i do stilll kinda wnat a wikipedia style list but definitely more compacted if implemented. idk keep ideating on how that will work, maybe not what i want right now but is actually best

Ideas only, nothing built. My pick: find the meanings from the search's own results, label each with one word, show buttons when they fit one row and a compact list when they don't, and swap instantly on tap. It needs no Wikidata, no logged data and no extra network calls, so it works for any search.

Finding the meanings
Source: the results already fetched (page 1, plus page 2, which endless scroll already loads early).
Grouping: the reranker pass every search already makes also yields a vector per result. Results are grouped by similarity, and grouping stops where results in two groups are less alike than results within each group. The data sets that line, not a fixed number.
Meaning vs subtopic: groups only count as separate meanings if they're as far apart as unrelated pages are. "python tutorial" vs "python docs" stays one meaning; "python snake" vs "python language" splits.
Noise: a group needs at least 2 results, since one result is noise. When your search already names the meaning ("lithium battery"), only one group forms, so no buttons appear.
Order: popularity from the engines' own ranking: each group's results, weighted by how high they rank. No logs.
Labels: one word, two only when needed
Candidates are words that are common in one group and rare in the others ("beatles", "definition", "metal", "medication").
The reranker picks the word that fits its own group best and the other groups worst.
A second word is added only when two groups would get the same word, or the best word is the one you searched. Example: "Beatles song" vs "Taylor song".
The type of page breaks ties: lyrics and streaming pages → "song", dictionary pages → "definition".
What tapping does
something
[ All ]  song  definition  Seuss
Default is "All": your normal mixed results, with the most popular meaning's card on top.
Tap "song":
The card swaps to the song card instantly. Every meaning's card was ready in the same pass, and the card is sized for the tallest one, so nothing jumps.
The song results move to the top in their own order. The rest fold under one thin line, "other meanings (4)", which opens back in place.
One shared 120 ms fade, no sliding. The page stays pinned to the button row, so nothing moves under your finger.
More of that meaning: a refined search runs in the background, the search plus the label. Its results are added below the on-page ones, never above what you're reading.
Undo: tap "song" again or "All" to get the mixed order back. The choice goes in the address (&m=song), so Back and shared links keep it. Endless scroll pages that load later are sorted into the open meaning too.
Remembering: your last pick for that exact search, on that device only. Nothing is learned across searches.
When there's no snippet

Some searches show no answer or profile card: "something" on its own isn't a question, and some meanings have no reliable source. Then the buttons sit alone in one row above the first result and still do steps 2-5. Only the card part is skipped. A missing card never removes the switcher.
Remaining risk: a search with lots of news can split into story groups that look like meanings ("apple" in a launch week). Keeping groups that are mostly dated news out of the meaning split (they stay in Top stories) handles it.

## Meanings UI: sliding pill row (replaces buttons + list)
i dont think the short list is a good idea im currently thinking about sliding buttons the same way the tabs ufnciton.i dk figure out the best way

My pick: one sliding row of meaning buttons that scrolls sideways exactly like the tabs row. It replaces both the plain buttons and the list, so it works for 2 meanings or 12.

something
[All] │ song  definition  Seuss  album  ›
Same feel as the tabs: swipe sideways with momentum. On pc it uses the same ‹ › arrows the video and image rows already have (their existing scroller), so nothing new to learn.
Still clearly not a tab: smaller pill buttons inside the card area, under the tab row, so they don't read as Web/News/Images.
"All" stays pinned on the left while the meanings slide behind it, so going back is always one tap.
More meanings off to the right are shown by the next pill peeking past the edge plus a soft fade. No "…", and no count needed.
Order is most popular first, so the meanings you'd most likely want sit in view without swiping.
Tapping:
The pill highlights and slides into full view.
The card swaps instantly.
That meaning's results move up and the rest fold under "other meanings (n)".
One 120 ms fade, and the page stays pinned so nothing moves under your finger.
Tap the pill again, or "All", to undo.
Swiping the card left/right moves to the next or previous meaning, like flipping tabs. guess: it may clash with iPhone's back swipe, so that's skipped near the screen edges.
With no card, the same row sits alone above the first result and works the same way.

Risk: a swipe meant to scroll the row could change the card if they're too close. Keeping the row's swipe and the card's swipe as separate touch areas avoids that.

## Decided (Alex)
Decided (Alex): no store prices; consistent styling on every tab, phone and PC; never a filter bubble.
Decided (Alex): necessary, most-looked-for info only, scannable at a glance; no fixed counts or thresholds (learn them from data); consistent on every tab, phone and PC.
Decided (Alex): glance-level info only; no fixed counts or thresholds; consistent everywhere; never a filter bubble.

