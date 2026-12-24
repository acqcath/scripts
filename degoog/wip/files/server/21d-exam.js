// ----- server/21d-exam.js: task 170's card exam: does each kind of top-box card show when it must and stay away when it must not? -----
// FIXED PUBLIC searches, never Alex's, run on the PC by degoog's own /api/search: idle-gated and tagged like
// the m75 probe (never recorded or personalized). Each answer goes through smCard (the page's own card rules, CT.cardGood
// included). Per kind: 6 searches where its card must show ("search|words the card's name holds", "/" between accepted
// ones) and 4 look-alikes ("-search") where a card of that kind is wrong.
// A result, one code per row: "s" the right thing's card showed (another kind's card of the same thing too: "o:film"),
// "a:no Price" the right card was not good enough, so the AI keeps the box (cardGood's why), "m" no card ("m:no kind": the
// step that dropped it, smCard o.lost, task 176), "w:song" a WRONG
// card of that kind showed (on a look-alike, or about another thing), "-" none, as it should be, "x" the search itself failed.
// OFF: a kind with a wrong show gets no card (the AI keeps the box) until its rows are run again without one: cxOff goes to
// the page with the card data (kp.off / prod.off) and to smCard. A low must-show rate alone never turns a kind off: the
// cards that do pass are right and good, and a slow Wikidata or an engine that is down would take them all away; those
// kinds are named on the feed (`low`) to be fixed at their source.
// Each kind is run again after CX_WEEK, one that had a wrong show after CX_DAY. Saved in counters.json (key cx), by row number.
// Feed: probe.m165 = {v, st, n, off, low, ai: {kind: {"no Price": 3}}, none: {kind: {"no kind": 2}}, k: {kind: "show 4/6 ai 1 none 1 | wrong 0/10"}, bad: ["song: <search>"]}.
// CX_V 2 (task 176): medicines and free software got a kind (server/03 kpLate) and "none" rows say why: all rows again.
// CX_V 3 (task 224): + `fail` (the must-show rows that did not show, with their code: m:<step it dropped at>, a:<why held>) and `ms` (the kind's exam time).
const CX_V = 3, CX_WEEK = 7 * 86400e3, CX_DAY = 20 * 3600e3, CX_TRIES = 3;
const CX_TEXT = `
# person
marie curie|curie
how old is dolly parton|dolly parton
david attenborough|attenborough
frida kahlo|kahlo
when was nelson mandela born|mandela
usain bolt|usain bolt
-curie temperature
-mandela effect
-dolly the sheep
-how to draw a portrait
# place
iceland|iceland
population of portugal|portugal
lisbon|lisbon
kyoto|kyoto
how big is texas|texas
nairobi|nairobi
-turkey sandwich
-china cabinet
-brazil nuts
-jordan shoes
# company
nintendo|nintendo
siemens|siemens
patagonia company|patagonia
lego company|lego
unilever|unilever
who is the ceo of costco|costco
-apple pie
-amazon rainforest
-shell pasta
-target heart rate
# structure
eiffel tower|eiffel
how tall is the burj khalifa|burj khalifa
golden gate bridge|golden gate
sagrada familia|sagrada
taj mahal|taj mahal
hoover dam|hoover
-tower of hanoi
-london bridge song
-bridge card game
-big ben roethlisberger
# film
the godfather|godfather
spirited away|spirited away
blade runner 2049|blade runner
parasite film|parasite
who directed jaws|jaws
the matrix|matrix
-jaws of life
-matrix multiplication
-frozen shoulder
-parasites in dogs
# show
breaking bad|breaking bad
the great british bake off|bake off
seinfeld|seinfeld
game of thrones|game of thrones
how many seasons of the office|office
stranger things|stranger things
-lost luggage
-how to make friends
-house for rent
-office chair
# song
bohemian rhapsody|bohemian rhapsody
hotel california|hotel california
billie jean|billie jean
smells like teen spirit|teen spirit
wonderwall|wonderwall
imagine john lennon song|imagine
-how to say hello in french
-imagine dragons
-thriller books
-yellow paint
# album
abbey road album|abbey road
the dark side of the moon|dark side
rumours fleetwood mac|rumours
nevermind nirvana|nevermind
back to black album|back to black
ok computer|ok computer
-abbey road studios
-far side of the moon
-nevermind meaning
-computer repair
# book
to kill a mockingbird|mockingbird
who wrote the remains of the day|remains of the day
pride and prejudice|pride and prejudice/pride prejudice
the catcher in the rye|catcher
dune novel|dune
sapiens book|sapiens
-sand dunes
-mockingbird bird
-homo sapiens
-baseball catcher gear
# game
hollow knight|hollow knight
elden ring|elden ring
stardew valley|stardew
the legend of zelda breath of the wild|breath of the wild
minecraft|minecraft
celeste game|celeste
-nuclear fallout
-portal vein
-rust removal
-civilization definition
# band
radiohead|radiohead
fleetwood mac|fleetwood
led zeppelin|led zeppelin
the rolling stones|rolling stones
arctic monkeys|arctic monkeys
daft punk|daft punk
-queen bee
-eagles nest
-foreigner visa
-rubber band sizes
# software
blender software|blender
vlc media player|vlc
obs studio|obs
audacity|audacity
notepad++|notepad
libreoffice|libreoffice
-smoothie blender
-python snake
-rust on car
-slack rope
# medication
ibuprofen|ibuprofen
metformin|metformin
amoxicillin|amoxicillin
omeprazole|omeprazole
what is lisinopril used for|lisinopril
cetirizine|cetirizine
-vitamin c serum
-pill bug
-medicine ball
-penicillin cocktail
# product
sony wh-1000xm5|1000xm5/wh1000xm5
airpods pro|airpods
galaxy s24|s24
instant pot duo|instant pot/duo
nintendo switch 2|switch 2
kindle paperwhite|kindle/paperwhite
-how to clean headphones
-waterproof hiking boots
-andromeda galaxy
-kindling wood
# recipe
chicken tikka masala|tikka masala
banana bread|banana bread
beef stroganoff|stroganoff
shakshuka|shakshuka/shakshouka
classic lasagna|lasagna/lasagne
tiramisu|tiramisu
-banana bread scented candle
-lasagna pan size
-bread maker
-pancake makeup
# business
powell's books portland|powell
katz's delicatessen|katz
strand bookstore|strand
pike place fish market|pike place
cafe du monde new orleans|cafe du monde
zingerman's delicatessen|zingerman
-used books
-how to open a deli
-beignet mix
-farmers market near me
# repo
neovim|neovim
ollama|ollama
excalidraw|excalidraw
llama.cpp|llama cpp
pi-hole|pi hole
yt-dlp|yt dlp
-flask water bottle
-dock worker salary
-react to a bee sting
-atom structure
# package
lodash|lodash
beautifulsoup4|beautifulsoup4/beautifulsoup/beautiful soup
left-pad|left pad
python requests library|requests
date-fns|date fns
scikit-learn|scikit
-express shipping
-moment of inertia
-requests for proposal
-chalk paint
`;
const cxParse = (t) => {
  const out = {}; let k = "";
  for (const l of t.split("\n").map((x) => x.trim()).filter(Boolean)) {
    if (l.startsWith("# ")) { k = l.slice(2); out[k] = []; } else if (l.startsWith("-")) out[k].push({ q: l.slice(1) });
    else { const [q, w] = l.split("|"); out[k].push({ q, want: w.split("/") }); }
  }
  return out;
};
export let CX_SET = cxParse(CX_TEXT);
// {kind: {at: when its rows were last all run, r: [codes], n: [codes of the run under way]}}
const CXR = { v: CX_V, k: {} };
let CX_ST = "", CX_SEARCH = null, CX_GAP = null, CX_TRY = {}, CX_ERR = "";
export const _cxSet = (o) => { const x = o || {}; if (x.reset) { CXR.k = {}; CX_ST = CX_ERR = ""; CX_TRY = {}; } if (x.set) CX_SET = cxParse(x.set); if ("look" in x) CX_SEARCH = x.look; if ("gap" in x) CX_GAP = x.gap; }; // tests
export const cxSnap = () => CXR;
export const cxPut = (j) => { if (j && j.v === CX_V && j.k && typeof j.k === "object") CXR.k = Object.fromEntries(Object.entries(j.k).filter(([k, x]) => CX_SET[k] && x && Array.isArray(x.r) && Array.isArray(x.n))); };
const cxOf = (k) => CXR.k[k] || (CXR.k[k] = { at: 0, r: [], n: [] });
const cxWrong = (x) => (x || []).filter((c) => c.startsWith("w:"));
// the kinds with no card for now: every kind a finished run saw a wrong card of
export const cxOff = () => [...new Set(Object.values(CXR.k).flatMap((x) => cxWrong(x.r)).map((c) => c.slice(2)))].sort();
// the card data as the page gets it: + the kinds that are off (nothing off: unchanged)
// task 175: + the kinds whose pictures passed the picture probe (server/24 pcOn: those get the picture card)
export const cxSend = (d) => { const off = d ? cxOff() : [], pk = d ? pcOn() : []; return off.length || pk.length ? { ...d, ...(off.length ? { off } : {}), ...(pk.length ? { pk } : {}) } : d; };

// one row's code, from the card shown (smCard's {name, kind}) and the card held back (kind, name, why), if any
export const cxCode = (kind, row, card, held, lost = "") => {
  const names = (n) => { const w = ` ${txtWords(n).join(" ")} `; return row.want.some((x) => w.includes(` ${txtWords(x).join(" ")} `)); };
  if (!row.want) return card && card.kind === kind ? `w:${kind}` : "-";
  if (card) return !names(card.name) ? `w:${card.kind}` : card.kind === kind ? "s" : `o:${card.kind}`;
  const h = (held || []).filter((x) => names(x.name)), y = h.find((x) => x.kind === kind) || h[0];
  return y ? `a:${y.why}` : lost ? `m:${lost}` : "m";
};
const cxOne = async (kind, row) => {
  const { all, kp, prod, vs } = await (CX_SEARCH || smLook)(row.q), held = [], o = { held };
  const card = smCard(row.q, all, kp, prod, vs, o);
  return cxCode(kind, row, card, held, o.lost);
};
const cxDue = (now) => Object.keys(CX_SET).filter((k) => { const x = cxOf(k); return x.n.length || now - x.at >= (cxWrong(x.r).length ? CX_DAY : CX_WEEK); });
export const cxRun = async (now = Date.now) => {
  let down = 0;
  for (const k of cxDue(now())) {
    const x = cxOf(k), rows = CX_SET[k];
    while (x.n.length < rows.length) {
      while (!prIdle()) await prSleep(15000);
      CX_ST = "run";
      const i = x.n.length, id = `${k}${i}`;
      let c = "";
      const t0 = Date.now();
      if (!i) x.ms = 0;
      try { c = await cxOne(k, rows[i]); down = 0; x.ms = (x.ms || 0) + Date.now() - t0; } catch (e) {
        CX_ERR = `${rows[i].q.slice(0, 20)}: ${String((e && e.message) || e).slice(0, 80)}`;
        // three in a row = the search is down, not these searches: none of them counts, on at the next wake
        if (++down >= 3) { CX_TRY = {}; CX_ST = "search failed"; ctrSave(); return; }
        if ((CX_TRY[id] = (CX_TRY[id] || 0) + 1) >= CX_TRIES) c = cxWrong([x.r[i] || ""])[0] || "x"; // a wrong show stays until it is seen gone
      }
      if (c) { x.n.push(c); delete CX_TRY[id]; ctrSave(); }
      await prSleep(CX_GAP == null ? PROBE_GAP : CX_GAP);
    }
    Object.assign(x, { r: x.n, n: [], at: now() });
    ctrSave();
  }
  CX_ST = ""; CX_ERR = "";
};
// the first full run, for the done-by time
export const cxProg = () => { const ks = Object.keys(CX_SET), d = (k) => { const x = CXR.k[k]; return !x ? 0 : x.r.length ? CX_SET[k].length : x.n.length; }; return [ks.reduce((a, k) => a + d(k), 0), ks.reduce((a, k) => a + CX_SET[k].length, 0)]; };
export const cxStatus = () => {
  const [d, n] = cxProg(), ai = {}, none = {}, ks = {}, low = [], bad = [], fail = [], ms = {};
  for (const [k, rows] of Object.entries(CX_SET)) {
    const r = (CXR.k[k] || {}).r || [];
    if (!r.length) continue;
    const must = r.filter((c, i) => rows[i] && rows[i].want && c !== "x"), look = r.filter((c, i) => rows[i] && !rows[i].want && c !== "x");
    const other = must.filter((c) => c.startsWith("o:")).length, show = must.filter((c) => c === "s").length, held = must.filter((c) => c.startsWith("a:"));
    for (const c of held) { const o = ai[k] || (ai[k] = {}), w = c.slice(2); o[w] = (o[w] || 0) + 1; }
    const miss = must.filter((c) => c === "m" || c.startsWith("m:"));
    for (const c of miss) { const o = none[k] || (none[k] = {}), w = c.slice(2) || "?"; o[w] = (o[w] || 0) + 1; }
    ks[k] = `show ${show}/${must.length}${other ? ` other ${other}` : ""} ai ${held.length} none ${miss.length} | wrong ${cxWrong(must).length + cxWrong(look).length}/${must.length + look.length}`;
    if (must.length && (show + other) * 2 < must.length) low.push(k);
    r.forEach((c, i) => { if (c.startsWith("w:") && rows[i]) bad.push(`${c.slice(2)}: ${rows[i].q}`); if (rows[i] && rows[i].want && c !== "s" && c !== "x" && !c.startsWith("w:") && !c.startsWith("o:")) fail.push(`${k}: ${rows[i].q} = ${c}`); });
    if (typeof CXR.k[k].ms === "number") ms[k] = CXR.k[k].ms;
  }
  return { v: CX_V, st: CX_ST || (d >= n ? "done" : "wait"), n: `${d}/${n}`, off: cxOff(), low, ai, none, k: ks, bad, fail, ms, ...(CX_ERR ? { err: CX_ERR } : {}) };
};
