# SNIPPETS.md: top box (snippet) design spec, word for word

Moved here 2026-12-05 from Alex's private claude.ai page "degoog snippet design spec" so any Claude account can read it.
This file is now the only copy that counts. Every snippet/top-box/folding decision Alex makes goes here word for word,
in the same turn, before anything else. Never summarize it into a handoff: point to this file.

## Read this first
How to use this page: build exactly what it shows. Section C/D/E of the 2026-12-05 chat are the newest decisions and win over the older design chat (GLANCE.md) where they differ. Values in mockups are made-up placeholders.

2026-12-05, later (Alex, word for word): "by the way stop tlelling me about stale deicisions and holding onto them. i gave u the formats and convos as inspiration. pretend that they were form somewhere else, let nothing persist too long. i need u to make use of imagination in order to truly better this into something useable"
=> Everything below is inspiration, not binding. Only what Alex approves in the current revision chat is decided.

2026-12-05 (Alex, word for word): "how about definitions  or anything related never appear anywhere unless i explicitly say definition or some equivalent thing or related thing"
=> Word cards, definition meaning-pills and anything dictionary-like (meaning, pronunciation, synonyms, spelling, etymology, acronym expansion) show only when the search itself asks for it ("define x", "x meaning", "what does x mean", "how to pronounce x", "synonym for x" or any equivalent). Detected by the model reading the search's wording, not a word list. Dictionary sites still appear as ordinary results when they rank; they're never boosted.

2026-12-05 (Alex, word for word): "how could filtering be helpful for searches. would it take extra time and would it be restrictive? im starting to think its not a bad idea" ... then: "yeah fold never hide"
=> Results filtering = fold, never hide. A result is folded only for not matching THIS search's intent (e.g. dictionary pages on a non-definition search, shopping pages on a how-to), being junk (SEO filler, scraped copies, auto-generated listicles) or being a duplicate; never for its topic (anything relevant, NSFW included, still shows). Folded results leave the list and sit in one thin row at the end ("4 folded · off-topic, duplicates"); one tap restores them in place. Decided from the reranker scores already computed per search (no extra model pass, no added search time).

2026-12-05 (Alex, word for word): "no we're not doing 2. just do 1. but i was asking about where unrelated results appear i wasrevising that due ot inifinite scroll"
=> NOT doing meaning folding (tapping a meaning pill does not fold the other meanings' results under "other meanings (n)"). Only junk/off-intent/duplicate folding. Where the folded row sits with endless scroll: decided below.

2026-12-05 (Alex, word for word): "no i think what we decided was that it would be at the bottom of the page and would only show if there were too few results. what the fuck happened to that"
=> Folded results never appear mid-list (no per-batch rows). The folded row sits at the bottom of the page and shows only when there are too few results: when endless scroll reaches the real end (the engines have no more pages), the row "n folded · off-topic, duplicates" appears there; one tap restores them in place. While more pages keep loading, it never shows.
(Built today, v189: unrelated results fold at each batch's end under "N unrelated results", HANDOFF.md "Relevance (17:5x)". The build changes that to the rule above.)

2026-12-06 revision chat. Claude proposed (new account): (1) every fact traced to a result that actually says it (words too, not just numbers); structured sources first (Wikidata, page JSON-LD, GitHub/npm/PyPI/OpenAlex), model reading snippets only fills gaps; (2) one fixed size (4 lines phone / 3 PC), long lists show their start and a tap grows the card in place; (3) spare lines filled with next searches, never blank; (4) last line = a real action only when one exists, else next searches; (5) long names: wrap 2 lines, then drop "· kind", then the Wikidata short name, never "…"; (6) tap a value = scroll to + light up the result it came from; ✦ = AI answer in place; (7) under 2 grounded facts = no card, the box opens on the AI answer.
Alex (word for word): "yes i like 2, but compare with s/m/l and pick best option. explain 3 better. agree with 4 but some formats should prolly always have a certain action. idk u figure it out. i always prioritize consisteny and sensibility, u oughta figure out how to determine that. im not  so sure about 5 if worth. i like taps, great ideas keep coming up with creative ideas like this. idk about 7 i feel like theres a better way to go about this, like revise how u look up info somehow, im not exaclty sure ur doing the best thing for the snippets, but i really like the idea of always having a snippet to reduce work the user has to do, so ifgure out how to achieve this goal if possible, ur option is more of a give up option which is practical and we should implement if we cannopt achieve our goal, basically try to achieve our goal but always see if its practical and if not then do a practical option that gives up like u just stated."
=> Decided: taps (6) yes, and keep inventing tap ideas. Actions (4): yes, plus some formats always carry a set action; Claude picks which by consistency and sensibility. Goal: ALWAYS a snippet (saves the user work): improve how facts are looked up first; the "no card -> AI answer" fallback (7) only where the goal proves impractical. Open: fixed size vs S/M/L (Claude to compare and pick), 5 (long names) unsure if worth it.

## Proposed in the 2026-12-05 revision chat, NOT yet approved (inspiration for the next revision round)
- Card idea: headline = what you'd want right now (live score during a game, next game on a Tuesday, install command, open/closed); plain words, labels only where a value is ambiguous; one fixed size (4 lines phone / 3 PC); last line = next questions people ask (engine autocomplete), tap swaps the card in place, ✦ lives there; tap a fact = the result it came from lights up below; tap the headline = card grows in place.
- Long titles: Alex prefers "…" when too long; proposal: PC 1 line + "…", phone up to 2 lines + "…", "· type" kept after the cut, ✦ on line 1, a 2-line title pushes out the lowest-ranked fact, full title on hover/long-press.
- Kinds list proposal (instant: math, units, time zone, date math, holiday, tracking number, color; live: weather, currency, stock/crypto, team, league, is-it-down, transit; things: movie, TV, song, musician, album/podcast, book, game/app, product, public person, company, place, city, element, historical event, concept, medication, named condition, nutrition, word (only when asked, see above), translation, paper; doing: how-to, recipe, error message, code question, docs lookup, package, download, official task; deciding: X vs Y, best X, yes/no question; CMU: course, room/building, dining, academic calendar. No card: site/navigational searches, broad topics, news (Top stories covers it), contested health, symptom combos, events/tickets, flights/jobs/listings/vehicles/datasets, lyrics).

## 2026-12-05 chat: agreed formats, PC, resizing, window behavior, width check

# 2026-12-05 chat: agreed formats + window behavior (word for word from the chat; values are made-up placeholders)

## A. Current state (v188/v189, checked 2026-12-05)
- Top box = v188: one fixed 176 px card, 12 model-picked formats (answer, entity, steps, vs, recipe, place, word, software, best, news, contested, other), facts grounded in the results. Live is v189 (v189 changed nothing in the box).
- Phone render (390) showed: "…" cut-offs in steps 2-3, the Golden Gate type line, Python "Runs on"; Python meanings row sat UNDER the box (Alex wants it above); "✦ AI" and "·" showed as mojibake in the stub (guess: stub page lacks a charset).
- PC render (1280): the box is ~700 px wide (measured from the screenshot), one fact per line or empty right side, dead space at the bottom of fixed-height boxes.

## B. Rejected in this chat
- Flowing facts with no labels, 13+ facts per card, trivia (Claude's proposal; contradicts glance-level).
- A separate format label row ("Steps", "Most recommended") taking a line.

## C. The formats Alex approved as "best possible snippet formats right now" (to keep revising)

Every card:
- row 1 = name · what it is, ✦ at the right
- 2-4 label/value rows = the facts that decide for this kind, ordered by the search ("dune runtime" puts Length first)
- last row = one action. Labels are one muted word, values bold. 1 column on phone, 2 on PC.
- 3 sizes picked from the wording before paint: S direct question, M a thing, L lists/steps/comparisons
- no source line, no "…", nothing cut

```
S · direct answer                      S · word
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ 227 m (746 ft)                    ✦│ │ serendipity · noun                ✦│
│ Golden Gate Bridge tower height    │ │ finding good things by chance      │
│ Deck   67 m above water            │ │ Say    ser-en-DIP-i-tee  🔊        │
└────────────────────────────────────┘ └────────────────────────────────────┘
M · song                               M · movie / tv
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Something · song                  ✦│ │ Dune: Part Two · film             ✦│
│ By     The Beatles · 1969          │ │ Year   2024 · 2h 46m · PG-13       │
│ Album  Abbey Road                  │ │ Rated  8.5 IMDb · 92% RT           │
│ Length 3:03 · rock ballad          │ │ Next   Part Three, Dec 2026        │
│ ▶ Spotify · Apple · YouTube        │ │ ▶ Max · rent $5.99                 │
└────────────────────────────────────┘ └────────────────────────────────────┘
M · product                            M · medication
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Yamaha DBR10 · powered speaker    ✦│ │ Lithium carbonate · Rx            ✦│
│ List   $399 · 4.6 ★ (2.1k)         │ │ For    bipolar disorder (mania)    │
│ Power  1000 W · 129 dB max         │ │ Common nausea, tremor, thirst      │
│ Weight 23 lb · 10" woofer          │ │ Risk   needs blood-level checks    │
│ ↗ manual · specs                   │ │ ↗ full drug guide                  │
└────────────────────────────────────┘ └────────────────────────────────────┘
M · person (public)                    M · place / business
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ George Harrison · musician        ✦│ │ Primanti Bros. · sandwiches       ✦│
│ Known  Beatles lead guitarist      │ │ Open   now · till 2 am             │
│ Lived  1943 – 2001 · Liverpool     │ │ Rated  4.5 ★ · $$ · 1.2 mi         │
│ Hits   Something · My Sweet Lord   │ │ Busy   usually quiet now           │
│                                    │ │ ☎ call · ⤴ directions · menu       │
└────────────────────────────────────┘ └────────────────────────────────────┘
M · software / package                 M · team
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ uv · Python package manager       ✦│ │ Pittsburgh Steelers · NFL         ✦│
│ Latest 0.9.2 · Nov 2026 · MIT      │ │ Record 8-4 · 1st AFC North         │
│ Runs   Win · Mac · Linux           │ │ Last   W 24-17 vs BAL              │
│ ┌────────────────────────────────┐ │ │ Next   Sun 1 pm vs CIN · CBS       │
│ │ pipx install uv              ⧉ │ │ │ ↗ schedule · roster                │
│ └────────────────────────────────┘ │ └────────────────────────────────────┘
└────────────────────────────────────┘
M · course (CMU)                       M · event
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ 15-213 · Intro to Computer Systems✦│ │ Steelers vs Ravens · game         ✦│
│ Units  12 · Fall, Spring           │ │ When   Sun Dec 7 · 1:00 pm         │
│ Load   ~13 h/week                  │ │ Where  Acrisure Stadium            │
│ Prereq 15-122                      │ │ Seats  from $112                   │
│ ↗ syllabus · SIO                   │ │ 📺 CBS · Paramount+                 │
└────────────────────────────────────┘ └────────────────────────────────────┘
M · app / game                         M · paper
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Hades II · roguelike              ✦│ │ Attention Is All You Need         ✦│
│ Out    Sep 2025 · $29.99           │ │ By     Vaswani et al. · 2017       │
│ On     PC · Switch 2 · PS5         │ │ Idea   attention only, no RNN      │
│ Rated  Overwhelmingly Positive     │ │ Cited  190k · open access          │
│ Length ~25 h main                  │ │ ↗ PDF · code                       │
└────────────────────────────────────┘ └────────────────────────────────────┘

L · recipe                             L · how-to
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Chicken tikka masala · Indian     ✦│ │ Reset AirPods · ~1 min            ✦│
│ Time   45 min · serves 4 · easy    │ │ 1 both in case, lid shut 30 s      │
│ Rated  4.8 ★ (1.2k) · 520 cal      │ │ 2 Settings › Bluetooth › Forget    │
│ Needs  chicken thighs · yogurt ·   │ │ 3 lid open, hold back button 15 s  │
│        garam masala · cream        │ │ 4 light amber → white              │
│ Diet   gluten-free                 │ │ 5 hold near iPhone, tap Connect    │
│ ↗ jump to recipe                   │ │ ! Pro 2: button is on the case     │
└────────────────────────────────────┘ └────────────────────────────────────┘
L · best X                             L · X vs Y
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Best mechanical keyboards         ✦│ │ MX Keys vs K380                   ✦│
│ Keychron Q1 Max  overall  ●●●●●○○○ │ │          MX Keys     K380          │
│ Logitech MX Mech office   ●●●●○○○○ │ │ Price    $$          $             │
│ Wooting 80HE     gaming   ●●●○○○○○ │ │ Backlit  yes         no            │
│ NuPhy Air75      thin     ●●●○○○○○ │ │ Battery  10 days     2 years       │
│ Royal Kludge R65 budget   ●●○○○○○○ │ │ Devices  3           3             │
│ ● = how many of 8 reviews pick it  │ │ → K380 to travel, MX for a desk    │
└────────────────────────────────────┘ └────────────────────────────────────┘
L · contested                          L · news
┌────────────────────────────────────┐ ┌────────────────────────────────────┐
│ Is coffee bad for you?            ✦│ │ <topic> · latest                  ✦│
│ Mostly no · 2-4 cups/day   ●●●●●○○ │ │ 2 h ago  what happened, few words  │
│ ✓ lower type 2 diabetes risk       │ │ 5 h ago  what happened, few words  │
│ ✓ lower liver disease risk         │ │ Dec 3    what happened, few words  │
│ ✗ worse sleep if after ~2 pm       │ │ Dec 1    what happened, few words  │
│ ✗ pregnancy: under 200 mg/day      │ │                                    │
└────────────────────────────────────┘ └────────────────────────────────────┘
```
Meanings: the sliding pill row sits right above the card (`[All] │ song  word  band ›`); a tap swaps the card in place.

## D. PC (same facts, same order; only the layout changes)
1. Fact pairs flow 2-3 per row (as many whole pairs as fit), so M is 4 lines on PC vs 7 on phone.
2. Lists stay one item per line (steps, picks read top-down), but the width buys detail: full-length steps, and best picks get price + why.
3. Contested and vs put the two sides next to each other instead of stacked.
4. A picture sits at the right edge when the card has a real one (Wikidata image, product image); phone drops it first.
5. Sizes are still picked before paint, from wording + width, so nothing jumps.
Heights: S 3/2, M 7/4, L 11/7 lines (phone/PC).
Side option NOT taken: Google puts thing cards in a right column on PC; Alex decided the box stays on top of Web.

```
PC · song (M: 4 lines vs 6 on phone)
┌──────────────────────────────────────────────────────────────────────────┐
│ Something · song by The Beatles                                    ✦ ┌──┐│
│ Album  Abbey Road · 1969     Length  3:03         Genre  rock ballad │  ││
│ Writer George Harrison       Charts  #1 US                           └──┘│
│ ▶ Spotify · Apple Music · YouTube                                        │
└──────────────────────────────────────────────────────────────────────────┘
PC · product
┌──────────────────────────────────────────────────────────────────────────┐
│ Yamaha DBR10 · 10" powered PA speaker                              ✦ ┌──┐│
│ List   $399 · 4.6 ★ (2.1k)   Power   1000 W · 129 dB    Weight 23 lb │  ││
│ Inputs XLR/TRS ×2, RCA       vs      DBR12: +2" woofer, +6 lb        └──┘│
│ ↗ manual · specs                                                         │
└──────────────────────────────────────────────────────────────────────────┘
PC · how-to (L: one line per step, no wrapping)
┌──────────────────────────────────────────────────────────────────────────┐
│ Reset AirPods · ~1 min                                                 ✦ │
│ 1  Put both AirPods in the case, close the lid for 30 seconds            │
│ 2  On the iPhone: Settings › Bluetooth › ⓘ › Forget This Device          │
│ 3  Lid open, hold the button on the back of the case for 15 seconds      │
│ 4  Wait for the light to go amber, then white                            │
│ 5  Hold the case next to the iPhone and tap Connect                      │
│ !  AirPods Pro 2: the button is on the case, same steps                  │
└──────────────────────────────────────────────────────────────────────────┘
PC · best X (each pick gets price + why)
┌──────────────────────────────────────────────────────────────────────────┐
│ Best mechanical keyboards                                              ✦ │
│ Keychron Q1 Max    $219  overall   aluminum, wireless, hot-swap ●●●●●○○○ │
│ Logitech MX Mech   $150  office    quiet, 3 devices             ●●●●○○○○ │
│ Wooting 80HE       $199  gaming    analog keys, rapid trigger   ●●●○○○○○ │
│ NuPhy Air75 V2     $119  thin      low profile, Mac layout      ●●●○○○○○ │
│ Royal Kludge R65    $60  budget    wired + wireless             ●●○○○○○○ │
└──────────────────────────────────────────────────────────────────────────┘
PC · contested (sides next to each other)
┌──────────────────────────────────────────────────────────────────────────┐
│ Is coffee bad for you? · Mostly no, at 2-4 cups/day      ●●●●●○○       ✦ │
│ ✓ lower type 2 diabetes risk           ✗ worse sleep if after ~2 pm      │
│ ✓ lower liver disease risk             ✗ anxiety, reflux at high doses   │
│ ✓ linked to longer life (cohorts)      ✗ pregnancy: under 200 mg/day     │
└──────────────────────────────────────────────────────────────────────────┘
PC · direct answer (S: 2 lines)
┌──────────────────────────────────────────────────────────────────────────┐
│ 227 m (746 ft) · Golden Gate Bridge tower height                       ✦ │
│ Deck   67 m above water      Span    1,280 m           Built  1933–37    │
└──────────────────────────────────────────────────────────────────────────┘
```

## E. Squished vs stretched windows (approved: "make best implementation")
1. Columns come from the content: each row holds as many label/value pairs as fit, measured from that card's widest pair. Squishing goes 3 → 2 → 1 pairs per row; 1 = the phone layout.
2. The card stops growing at the results column's max width (~700 px at 1280); stretched, lines never get longer than easy reading. Extra space stays at the side.
3. Narrowing drops things in a fixed order: picture first, then the "why" text on best picks; contested/vs sides go from side by side to stacked; steps wrap at whole words. Never "…".
4. Height follows the width (fewer columns = taller), computed before the box draws; while resizing, the page stays anchored on what you're reading.
5. Cheap: plain CSS (container width + grid) does the reflow; the fit check reruns at most once per frame.

```
stretched (≥3 pairs fit)
┌──────────────────────────────────────────────────────────────────────────┐
│ Yamaha DBR10 · 10" powered PA speaker                              ✦ ┌──┐│
│ List   $399 · 4.6 ★      Power  1000 W · 129 dB    Weight 23 lb      │  ││
│ Inputs XLR/TRS ×2, RCA   vs     DBR12: +2", +6 lb                    └──┘│
│ ↗ manual · specs                                                         │
└──────────────────────────────────────────────────────────────────────────┘
half window (2 pairs fit, picture dropped)
┌──────────────────────────────────────────────────┐
│ Yamaha DBR10 · 10" powered PA speaker          ✦ │
│ List   $399 · 4.6 ★      Power  1000 W · 129 dB  │
│ Weight 23 lb             Inputs XLR/TRS ×2, RCA  │
│ ↗ manual · specs                                 │
└──────────────────────────────────────────────────┘
squished (1 pair fits = phone layout)
┌──────────────────────────────────┐
│ Yamaha DBR10 · powered speaker  ✦│
│ List   $399 · 4.6 ★ (2.1k)       │
│ Power  1000 W · 129 dB max       │
│ Weight 23 lb                     │
│ ↗ manual · specs                 │
└──────────────────────────────────┘
```

## F. Whole-site window behavior (Alex: "best behavior for my windows… perform well, look good, no bad text formatting at any point, always consistent and expectable")
Today in custom.css: 12 rules switch on width alone (max-width 767px), 22 only on narrow AND touch (max-width 767px and pointer: coarse: bigger text, 44 px rows, sitelinks list with chevrons, 72%-wide swipe cards).
Decided behavior:
1. Width decides layout, nothing else: the same window width always gives the same layout on any device; resizing passes through the same steps every time.
2. Each box reflows by its own width (container queries), not one page-wide 767 px switch: a half-width window gets the in-between layout, not a jump from PC to phone.
3. Touch only changes tap sizes (44 px rows, bigger text), never layout.
4. Text everywhere: wraps at whole words or whole pieces, never mid-word, never "…" (result titles today are one line with "…" on PC: they'd wrap instead); lines stop at a readable max width when stretched.
5. Fast: CSS-only reflow; resize JS limited to one fit check per frame; nothing added to searches.
6. Release-blocking width sweep (see G).
Devices: layout keys on CSS px, so the iPhone model / monitor / Mac only change the width (15 Pro = 393, SE = 375, Pro Max = 430; display scaling and zoom = narrower width). Fonts differ per OS, so fits are measured live in the browser, never precomputed; also run the sweep with the devices' fallback fonts; add 2560 to the sweep.

## G. Width sweep check (CT_SWEEP=1 in test/headless/run.cjs; patch below) and its first findings (stub page, 7 cases, 2 min 12 s)
The same loaded page is resized 320..2560 (40 px steps, plus 767/768/769) and checked at each width.
Real problems found:
1. Page scrolls sideways at narrow widths (91 hits): a muted piece of the top box (.ct-tb-mut) and a bold word in an answer go past the window.
2. Result titles get "…" on PC (46): our CSS does it on purpose (one line + ellipsis, Google-style).
3. Snippets, sitelinks (.ct-sl-t …, .ct-sl-d clamp) and the top box (.ct-snip-s …) cut text (~170 hits); ~25 clamp/ellipsis rules across custom.css.
4. The top box clips its own content between 560 and 1000 px (cut .ct-ans, 349 hits).
Checker false positives to fix: SVG parts counted as overlaps (circle/path); words breaking at their own hyphen ("one-mile-wide", "Copy-paste"); check "#results-list / .degoog-infinite" overlap (stub sentinel?).
Scope note: "never cut text" = removing ~25 clamps site-wide (titles wrap; snippets end at whole sentences instead of a line count) — a look change on every result. Order: fix 1 and 4 first, then the no-clamp change.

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

## Width sweep check patch (apply with git apply in acqcath/scripts)
Saved next to this file as degoog/wip/sweep.patch (byte-for-byte from the page).

## More proposals from the 2026-12-05 revision chat (NOT yet approved; continue revising from here)
- What a scan wants, in order: (1) is this the thing I meant, (2) the answer / deciding fact, (3) what to do next. Cut anything else.
- Pick facts by what people ask about the thing (engine autocomplete for "<thing> ", one cached call), ranked by the search; not fixed per-kind templates (Google's panel fields matched user-chosen fields at most 67%, Eurecom study).
- Searching for one attribute ("dune runtime") puts the answer on row 1, the rest of the card below.
- Freshness: values that change (record, open now, version) get "· 2 d ago" only when older than their update rate.
- Cut: store prices (keep MSRP), facts with no data source (e.g. "Busy"), unexplained dots (use "5 of 7 sources").
- Layout: labels left-aligned, label column = that card's widest label; PC max 2 pairs per row (readable line length); S answer ~1.4x text; actions = 44 px tap buttons; no color emoji; equal-width digits.
- No blank rows: a kind with no action gives that row to the next-ranked fact.
- Open question for Alex: news lines show the outlet name or not.
