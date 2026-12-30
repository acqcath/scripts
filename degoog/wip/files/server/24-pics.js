// ----- server/24-pics.js: task 175's picture card: where its pictures come from, and the probe that decides which kinds get it -----
// (SPEC.md The picture card.) Pictures, no key, no sign-up: the JSON-LD image of the result pages the product
// reader already fetches (server/04 qvFrom img -> ld.pic), album covers from the Cover Art Archive (Wikidata P436 =
// the MusicBrainz release group), people, places and cast photos from Wikidata P18 (Wikimedia Commons). Every picture
// goes to the phone through the PC's thumbnail route (degoog's signed image proxy, kept on disk by server/17), never
// straight from the outside host: pcUrl.
// PROBE (m175): fixed PUBLIC searches, never Alex's, run like the card exam (idle-gated, 90 s apart, tagged probe):
// per row "p" the right card showed with a picture that loads, "n" the right card with no (loading) picture, "m" no
// right card (not counted), "x" the search failed. A kind passes at >= 60% p of p+n over at least PC_MIN rows; only a
// passing kind gets the picture card (pcOn -> the card data's `pk`, page/10 + answers picOn); the others keep today's
// card. Run again after PC_WEEK. Feed: probe.m175 = {v, st, n, on, k: {kind: "pic 7/8 none 1 nocard 0"}, miss: [...]}.
export const PC_V = 1, PC_PASS = 0.6, PC_MIN = 4, PC_WEEK = 7 * 86400e3;
const PC_TEXT = `
# film
dune part two|dune
oppenheimer film|oppenheimer
the godfather|godfather
parasite 2019 film|parasite
everything everywhere all at once|everything everywhere
spirited away|spirited away
the dark knight|dark knight
la la land|la la land
# show
breaking bad|breaking bad
the office us tv series|office
stranger things|stranger things
succession tv series|succession
the bear tv series|bear
game of thrones|game of thrones
the sopranos|sopranos
severance tv series|severance
# album
abbey road album|abbey road
thriller michael jackson album|thriller
rumours fleetwood mac|rumours
to pimp a butterfly|pimp a butterfly
the dark side of the moon|dark side of the moon
21 adele album|21
nevermind nirvana album|nevermind
blonde frank ocean|blonde
# book
to kill a mockingbird|mockingbird
pride and prejudice novel|pride and prejudice
the great gatsby|great gatsby
nineteen eighty-four novel|nineteen eighty/1984
the hobbit book|hobbit
beloved toni morrison|beloved
dune frank herbert novel|dune
the road cormac mccarthy|road
# game
the legend of zelda breath of the wild|breath of the wild
minecraft|minecraft
elden ring|elden ring
red dead redemption 2|red dead redemption
hollow knight|hollow knight
stardew valley|stardew valley
baldur's gate 3|baldur
the last of us part ii game|last of us
# person
marie curie|curie
david attenborough|attenborough
frida kahlo|kahlo
usain bolt|bolt
serena williams|serena williams
# place
iceland|iceland
kyoto|kyoto
lisbon|lisbon
yosemite national park|yosemite
eiffel tower|eiffel
# song
bohemian rhapsody|bohemian rhapsody
billie jean song|billie jean
hey jude|hey jude
smells like teen spirit|teen spirit
# product
iphone 15 pro|iphone 15
sony wh-1000xm5|1000xm5
nintendo switch oled|switch
kindle paperwhite|paperwhite
`;
const pcParse = (t) => { const out = {}; let k = ""; for (const l of t.split("\n").map((x) => x.trim()).filter(Boolean)) { if (l.startsWith("# ")) { k = l.slice(2); out[k] = []; } else { const [q, w] = l.split("|"); out[k].push({ q, want: w.split("/") }); } } return out; };
export let PC_SET = pcParse(PC_TEXT);
const PCR = { v: PC_V, k: {} };
let PC_ST = "", PC_SEARCH = null, PC_GAP = null, PC_ERR = "", PC_LOAD = null;
const PC_RAW = new Map(); // signed picture URL -> the outside URL (the probe checks it loads)
export const _pcSet = (o) => { const x = o || {}; if (x.reset) { PCR.k = {}; PC_ST = PC_ERR = ""; PC_RAW.clear(); } if (x.set) PC_SET = pcParse(x.set); if ("look" in x) PC_SEARCH = x.look; if ("gap" in x) PC_GAP = x.gap; if ("load" in x) PC_LOAD = x.load; if ("sign" in x) _sign = x.sign; }; // tests
export const pcSnap = () => PCR;
export const pcPut = (j) => { if (j && j.v === PC_V && j.k && typeof j.k === "object") PCR.k = Object.fromEntries(Object.entries(j.k).filter(([k, x]) => PC_SET[k] && x && Array.isArray(x.r) && Array.isArray(x.n))); };

// An outside picture -> the PC's signed thumbnail-route URL (kept on disk by server/17 once asked), "" when it can't be
export const pcUrl = (u) => {
  try {
    if (!u || typeof _sign !== "function" || !thOk(u)) return "";
    TH.known.set(u, Date.now()); // server/17 thServe fetches and keeps it on the first ask
    const s = _sign(u);
    if (s) { PC_RAW.set(s, u); if (PC_RAW.size > 3000) PC_RAW.delete(PC_RAW.keys().next().value); }
    return s || "";
  } catch { return ""; }
};
// A Wikidata card with no picture takes the top page's JSON-LD picture of the same thing (same name words); the
// page's own copy of this rule is answers picFill (the server keeps its own: build.py's shared list stays as it is)
export const pcFill = (g, ld) => {
  if (!g || g.pic || !ld || !ld.pic || !ld.title) return g;
  const a = txtWords(g.name).join(" "), b = txtWords(ld.title).join(" ");
  return a && (a === b || b.startsWith(`${a} `)) ? { ...g, pic: ld.pic } : g;
};
// The server's own copy of answers priceFill (task 249; build.py's shared list stays as it is): a Wikidata product card
// with no Price takes the shops' price when the page product is the same product (same name, a leading brand word aside)
export const pcPrice = (g, v) => {
  if (!g || g.kind !== "product" || !v || !v.price || !(v.price.lo > 0) || !v.name) return g;
  if ((g.facts || []).some((f) => f.k === "Price")) return g;
  const a = txtWords(g.name).join(" "), b = txtWords(v.name).join(" "), br = txtWords(v.brand).join(" ");
  if (!a || !(a === b || (br && (b === `${br} ${a}` || a === `${br} ${b}`)))) return g;
  const m = (n) => { try { return new Intl.NumberFormat("en-US", { style: "currency", currency: v.price.cur, maximumFractionDigits: n >= 100 ? 0 : 2 }).format(n); } catch { return `${n} ${v.price.cur}`; } };
  const { lo, hi } = v.price;
  return { ...g, facts: [{ k: "Price", v: hi > lo ? `${m(lo)}–${m(hi)}` : m(lo) }, ...(g.facts || [])] };
};
export const caaUrl = (mbid) => `https://coverartarchive.org/release-group/${mbid}/front-250`;
export const commonsUrl = (file, w = 330) => `https://commons.wikimedia.org/w/index.php?title=Special:FilePath/${encodeURIComponent(file)}&width=${w}`;
// A film/show's cast [{id, role}] -> [{n: name, r: role, p: photo}] (P18 of each actor; one labels ask + one claims ask each)
export const pcCast = async (cast) => {
  const ids = [...new Set(cast.flatMap((c) => [c.id, c.role]).filter((x) => /^Q\d+$/.test(x || "")))];
  const [lab, ...cl] = await Promise.all([wdGet({ action: "wbgetentities", ids: ids.join("|"), props: "labels", languages: "en|mul" }), ...cast.map((c) => wdGet({ action: "wbgetclaims", entity: c.id, property: "P18" }))]);
  const name = (id) => { const e = id && lab && lab.entities && lab.entities[id]; const l = e && e.labels && (e.labels.en || e.labels.mul); return (l && l.value) || ""; };
  return cast.map((c, i) => {
    const f = cl[i] && cl[i].claims ? wdBest(cl[i].claims.P18).map(wdValue).find((x) => typeof x === "string") : "";
    return { n: name(c.id), r: name(c.role), p: f ? pcUrl(commonsUrl(f, 120)) : "" };
  }).filter((c) => c.n);
};

const pcOf = (k) => PCR.k[k] || (PCR.k[k] = { at: 0, r: [], n: [] });
// one row's code from the card the search got (smCard's {name, kind, pic})
export const pcCode = async (row, card) => {
  if (!card || !card.name) return "m";
  const w = ` ${txtWords(card.name).join(" ")} `;
  if (!row.want.some((x) => w.includes(` ${txtWords(x).join(" ")} `))) return "m";
  if (!card.pic) return "n";
  const raw = PC_RAW.get(card.pic) || "";
  const got = raw ? await (PC_LOAD || thFetch)(raw).catch(() => null) : null;
  return got ? "p" : "n";
};
const pcOne = async (row) => {
  const { all, kp, prod, vs } = await (PC_SEARCH || smLook)(row.q);
  return pcCode(row, smCard(row.q, all, kp, prod, vs, { off: cxOff() }));
};
const pcCount = (r) => ({ p: r.filter((c) => c === "p").length, n: r.filter((c) => c === "n").length, m: r.filter((c) => c === "m").length });
// the kinds whose pictures passed: >= PC_PASS of the rows with the right card had a picture, over >= PC_MIN such rows
export const pcOn = () => Object.entries(PCR.k).filter(([k, x]) => { const c = pcCount(x.r); return PC_SET[k] && c.p + c.n >= PC_MIN && c.p >= PC_PASS * (c.p + c.n); }).map(([k]) => k).sort();
export const pcRun = async (now = Date.now) => {
  if (SNIP_CUT.includes("picture")) return; // task 241: the picture card is cut, so its probe spends no searches
  let down = 0;
  for (const k of Object.keys(PC_SET).filter((k) => { const x = pcOf(k); return x.n.length || now() - x.at >= PC_WEEK; })) {
    const x = pcOf(k), rows = PC_SET[k];
    while (x.n.length < rows.length) {
      while (!prIdle()) await prSleep(15000);
      PC_ST = "run";
      let c = "";
      try { c = await pcOne(rows[x.n.length]); down = 0; } catch (e) {
        PC_ERR = `${rows[x.n.length].q.slice(0, 20)}: ${String((e && e.message) || e).slice(0, 80)}`;
        if (++down >= 3) { PC_ST = "search failed"; ctrSave(); return; }
        c = "x";
      }
      x.n.push(c); ctrSave();
      await prSleep(PC_GAP == null ? PROBE_GAP : PC_GAP);
    }
    Object.assign(x, { r: x.n, n: [], at: now() });
    ctrSave();
  }
  PC_ST = ""; PC_ERR = "";
};
export const pcProg = () => { const ks = Object.keys(PC_SET), d = (k) => { const x = PCR.k[k]; return !x ? 0 : x.r.length ? PC_SET[k].length : x.n.length; }; return [ks.reduce((a, k) => a + d(k), 0), ks.reduce((a, k) => a + PC_SET[k].length, 0)]; };
export const pcStatus = () => {
  const [d, n] = pcProg(), k = {}, miss = [];
  for (const [kind, rows] of Object.entries(PC_SET)) {
    const r = (PCR.k[kind] || {}).r || [];
    if (!r.length) continue;
    const c = pcCount(r);
    k[kind] = `pic ${c.p}/${c.p + c.n} none ${c.n} nocard ${c.m}`;
    r.forEach((x, i) => { if (x === "n" && rows[i]) miss.push(`${kind}: ${rows[i].q}`); });
  }
  return { v: PC_V, st: PC_ST || (d >= n ? "done" : "wait"), n: `${d}/${n}`, on: pcOn(), k, miss, ...(PC_ERR ? { err: PC_ERR } : {}) };
};
