// ----- server/21b-card.js: the card the page would show for a search, and one public search with its card data -----
// Used by the card exam (21d-exam.js) and the pictures exam (24-pics.js). Task 154's samples and task 162's reads, which
// measured the removed small chat models, lived in this file and 21c-reads.js until task 280.
let SM_SEARCH = null;
export const _smSet = (o) => { ({ search: SM_SEARCH = SM_SEARCH } = o || {}); }; // tests
// ----- the card the page would show for this answer -----
// The page's own rules, on data (page/10 kpPass, vsPass, productPass): change them there, change them here.
// o.off = the kinds with no card now (cxOff); o.held gets {kind, name, why} of a card that was right but not good enough
// o.lost (task 176): why no card at all, the first step that dropped the name's card (the exam's "none" rows)
const lose0 = (o, w) => { if (!o.lost) o.lost = w; return null; };
export const smCard = (q, results, kp0, prod, vs, o = {}) => {
  const good = (g) => { const why = cardUseful(g, q, { off: o.off, res: rs, at: (kp0 && kp0.at) || (prod && (prod.at || Date.now())) }); // (the pages' data was read for this search) // task 240: the page's one gate
    if (why && o.held) o.held.push({ kind: glanceKind(g), name: g.name, why }); return !why; };
  const rs = (results || []).filter((r) => r && r.url), urls = rs.map((r) => r.url), text = rs.map((r) => `${stripT(r.title || "")} ${stripT(r.snippet || "")}`);
  const top5 = rs.slice(0, 5).map((r, i) => ({ url: r.url, text: text[i] }));
  const out = (from, g) => { const c = g && glanceClean(g); return c && c.name && c.facts && c.facts.length ? { from, kind: glanceKind(g), name: c.name, what: c.what || "", facts: c.facts.map((f) => [f.k, String(f.v)]), ...(c.pic ? { pic: c.pic } : {}) } : null; };
  if (vsQuery(q)) {
    if (SNIP_CUT.includes("compare")) return lose0(o, "cut compare"); // task 241
    const c = vs && vs[0] && vs[1] ? kpCompare(vs[0], vs[1]) : null;
    return c && vs.every((k) => kpAgree(k, top5, "")) ? { from: "vs", kind: c.kind, name: `${c.cols[0]} vs ${c.cols[1]}`, what: c.kind, facts: c.rows.map(([k, x, y]) => [k, `${c.cols[0]}: ${x}; ${c.cols[1]}: ${y}`]) } : null;
  }
  const lose = (w) => { if (!o.lost) o.lost = w; return null; };
  const kpg = (() => {
    if (!kp0) return lose("no data");
    const cards = { ...(kp0.cards || {}) };
    if (kp0.qid && kp0.title) cards[kp0.qid] = kp0;
    const chips = kp0.alts ? meaningSwitch(q, kp0.alts, text, kp0.ms) : null, row = chips && meaningRow(chips, q, q), best = row ? row[0] : null;
    let kp = best ? cards[best.id] || null : kp0, ok = !!(kp && kp.title && kp.name && kpMatch(kp.title, urls, kp.hosts, kp.desc).ok);
    const r0 = kp0.res;
    if (!ok && r0 && r0.title && r0.name && namesIt(q, r0.name, "") && kpMatch(r0.title, urls, r0.hosts, r0.desc).ok) kp = r0;
    if (!kp || !kp.title || !kp.name) return lose("no data");
    if (!cardKind(kp.type)) return lose("no kind");
    const song = kpSongAsk(q) && /\b(?:song|single)\b/i.test(kp.desc || ""), shared = !!(chips && chips.some((c) => typeof c.sc === "number"));
    const agree = song || (shared ? !!(best && kp === cards[best.id] && meanLead(chips, best)) : kpAgree(kp, top5, q));
    if (!agree) return lose(shared ? "meaning" : "results disagree");
    if (!namesIt(q, `${kp.name} ${kp.desc || ""}`, "")) return lose("not named");
    const g = pcPrice(pcFill(kpGlance(kp, q, []), prod && prod.ld), prod && prod.v); // task 175: a page's picture of the same thing
    return good(g) ? g : null; // task 165: the page's own "good" check
  })();
  const kpc = out("kp", kpg);
  if (kpc) return kpc;
  if (shapeOf(q) || filterSite(q)) return lose("own shape"); // productPass: a search of its own shape (recipe, site...) has no such card
  const j = prod || {}, p = j.src && j.src.name ? srcGlance(j.src, q) : prodShow(j.v) ? prodGlance(j.v, q) : j.ld ? ldGlance(j.ld, q) : null;
  const pw = !p ? "no page data" : !namesIt(q, p.name, `${p.link || ""} ${p.what || ""}`) ? "page card not named" : "";
  if (pw) { o.lost = o.lost ? `${o.lost}/${pw}` : pw; return null; }
  return good(p) ? out(j.src && j.src.name ? "src" : prodShow(j.v) ? "product" : "ld", p) : null;
};
// one public search on the PC, with the data its card is made from (task 170's exam uses it too)
export const smLook = async (q) => {
  probeMark(q);
  const got = await (SM_SEARCH || measSearch)(q, "web");
  const all = got && got.status === 200 && got.j && Array.isArray(got.j.results) ? got.j.results : null;
  if (!all || all.length < 2) throw new Error(`search answered ${got ? got.status : 0}, ${all ? all.length : 0} results`);
  const vq = vsQuery(q);
  const [kp, prod, vs] = await Promise.all([
    vq ? null : kpBundle(q, () => kpFor(kpQuery(q) || q)).catch(() => null),
    vq ? null : prodBundle(q, async () => got.j.ctProd || null).catch(() => null),
    vq ? Promise.all(vq.map((x) => kpFor(x).catch(() => null))) : null,
  ]);
  return { all, kp, prod, vs };
};
