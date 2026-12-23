// ----- server/21b-samples.js: task 154's AI samples: what each model WRITES for 16 fixed public searches (GATE.md v391) -----
// Why: probe m134 keeps counts only; the top box is designed from real texts (Alex 2026-12-21). Public made-up searches,
// never Alex's. Each search is captured once by the PC's own /api/search, tagged like the m75 probe (never recorded or
// personalized): the 6 results today's box gets + the card the page would show (smCard: the page's own rules). Then the
// current chat model ("now") and each candidate of 21-llm134.js, while it is up, answer every search two ways:
//   a = today's box prompt (aiwMsgs), b = SM_B: + the card's checked facts, "what a glance needs, in the shape that fits, or NOTHING".
// Kept in llm-probe-134.samples.json: full text, f = ms to the first words, g = total ms, n = tokens, d = the sentences the
// box's check would drop. Feed: probe.m154 = {v, st, q, card, now, rows: {model: "32/32"}}; the texts go gzipped in parts on
// the -stats topic (smPost), read with `python3 samples.py` in degoog/wip.
const SM_V = 1, SM_TRIES = 3, SM_KEEP = 7 * 86400e3, SM_AGAIN = 11 * 3600e3, SM_PART = 3200;
export const SM_Q = [
  "how tall is mount kilimanjaro", "population of iceland", "who wrote the remains of the day", // a thing's fact, asked field
  "how to descale a kettle", "how to take a screenshot on windows 11", // how-to
  "why do cats purr", "is it safe to eat raw cookie dough", // why, yes/no
  "best budget mechanical keyboard", // best-X
  "sony wh-1000xm5", "buy waterproof hiking boots", // product, shopping
  "airpods pro vs sony wf-1000xm5", "lcd vs oled", // compare
  "photosynthesis", "roman empire", // broad topic
  "mercury", // ambiguous name
  "powell's books portland hours", // business
];
export const SM_B = "You write the glance at the top of a search results page: what a person takes in within two seconds. Use only the checked facts (when given) and the numbered search results below; never invent a number or a name. First decide what this search needs at a glance, then write only that, in the one shape that fits: ONE LINE (the fact with its unit, the name, yes or no with the reason, what the thing is), a SHORT LIST (2 to 5 lines starting with \"- \", for picks, differences or kinds), or STEPS (2 to 7 lines starting with \"1. \", each under 14 words). Under 60 words, steps under 90. The checked facts are right: when one answers the search, lead with it, and leave out facts the search doesn't need. Plain text only: no headings, no bold, no citations or source names, never mention 'the results', 'the facts' or 'the search'. If nothing below is worth showing at a glance, write exactly NOTHING.";
const SM = { v: SM_V, sets: {}, tries: {}, out: {}, name: "", err: "", end: 0, posted: { at: 0, key: "" } };
let SM_LOADED = "", SM_ST = "", SM_SEARCH = null, SM_GAP = null;
export const _smSet = (o) => { ({ search: SM_SEARCH = SM_SEARCH, gap: SM_GAP = SM_GAP } = o || {}); }; // tests
const smFile = () => `${DIR}/llm-probe-134.samples.json`;
const smLoad = () => {
  if (SM_LOADED === DIR) return;
  SM_LOADED = DIR; SM_ST = "";
  Object.assign(SM, { sets: {}, tries: {}, out: {}, name: "", err: "", end: 0, posted: { at: 0, key: "" } });
  try { const j = JSON.parse(fs.readFileSync(smFile(), "utf8")); if (j.v === SM_V) for (const k of Object.keys(SM)) if (k in j && typeof j[k] === typeof SM[k]) SM[k] = j[k]; } catch {}
};
const smSave = () => { try { fs.writeFileSync(`${smFile()}.tmp`, JSON.stringify(SM)); fs.renameSync(`${smFile()}.tmp`, smFile()); } catch {} };
// captured, or given up on after SM_TRIES
const smReady = () => SM_Q.every((q) => SM.sets[q] || (SM.tries[q] || 0) >= SM_TRIES);
const smAsks = () => SM_Q.filter((q) => SM.sets[q]).flatMap((q) => [[q, "a"], [q, "b"]]);
const smHas = (m, q, w) => !!(SM.out[m] && SM.out[m][q] && SM.out[m][q][w]);
// asks this model still owes (0 until the searches are captured: nothing to ask yet)
export const smLeft = (m) => { smLoad(); return smReady() ? smAsks().filter(([q, w]) => !smHas(m, q, w)).length : 0; };

// ----- the card the page would show for this answer -----
// The page's own rules, on data (page/10 kpPass, vsPass, productPass): change them there, change them here.
// o.off = the kinds with no card now (cxOff); o.held gets {kind, name, why} of a card that was right but not good enough
// o.lost (task 176): why no card at all, the first step that dropped the name's card (the exam's "none" rows)
export const smCard = (q, results, kp0, prod, vs, o = {}) => {
  const good = (g) => { const why = cardGood(g, q, "", o.off); if (why && o.held) o.held.push({ kind: glanceKind(g), name: g.name, why }); return !why; };
  const rs = (results || []).filter((r) => r && r.url), urls = rs.map((r) => r.url), text = rs.map((r) => `${stripT(r.title || "")} ${stripT(r.snippet || "")}`);
  const top5 = rs.slice(0, 5).map((r, i) => ({ url: r.url, text: text[i] }));
  const out = (from, g) => { const c = g && glanceClean(g); return c && c.name && c.facts && c.facts.length ? { from, kind: glanceKind(g), name: c.name, what: c.what || "", facts: c.facts.map((f) => [f.k, String(f.v)]), ...(c.pic ? { pic: c.pic } : {}) } : null; };
  if (vsQuery(q)) {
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
    const agree = song || (shared ? !!(best && kp === cards[best.id] && best.sc > 0.5) : kpAgree(kp, top5, q));
    if (!agree) return lose(shared ? "meaning" : "results disagree");
    if (!namesIt(q, `${kp.name} ${kp.desc || ""}`, "")) return lose("not named");
    const g = pcFill(kpGlance(kp, q, []), prod && prod.ld); // task 175: a page's picture of the same thing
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
    vq ? null : kpBundle(q, () => kpFor(q)).catch(() => null),
    vq ? null : prodBundle(q, async () => got.j.ctProd || null).catch(() => null),
    vq ? Promise.all(vq.map((x) => kpFor(x).catch(() => null))) : null,
  ]);
  return { all, kp, prod, vs };
};
const smOne = async (q) => {
  const { all, kp, prod, vs } = await smLook(q);
  // the very results today's box was asked with (the hook's own job), else the first 6 of the answer
  const job = AIW.get(`${q}||`);
  const rs = job && job.rs && job.rs.length ? job.rs : resIn({ r: all.slice(0, 6).map((r) => ({ t: stripT(r.title || ""), s: stripT(r.snippet || ""), u: r.url })) });
  let card = null;
  try { card = smCard(q, all, kp, prod, vs, { off: cxOff() }); } catch (e) { SM.err = `card: ${String((e && e.message) || e).slice(0, 80)}`; }
  SM.sets[q] = { rs: rs.map((r) => ({ t: r.t, s: r.s, u: r.u })), size: aiSize(q).k, card };
};
export const smCapture = async () => {
  smLoad();
  while (!smReady()) {
    for (const q of SM_Q) {
      if (SM.sets[q] || (SM.tries[q] || 0) >= SM_TRIES) continue;
      SM_ST = "search";
      while (!prIdle()) await prSleep(Math.min(15000, L134_POLL));
      try { await smOne(q); } catch (e) { SM.tries[q] = (SM.tries[q] || 0) + 1; SM.err = `${q.slice(0, 20)}: ${String((e && e.message) || e).slice(0, 80)}`; }
      smSave();
      await prSleep(SM_GAP == null ? PROBE_GAP : SM_GAP);
    }
  }
  // under half captured = the search was down, not the searches: from the start at the next wake
  if (Object.keys(SM.sets).length * 2 < SM_Q.length) { SM.tries = {}; SM_ST = "search failed"; smSave(); return false; }
  return true;
};

// ----- the asks -----
const smFacts = (c) => (c ? `Checked facts about ${c.name}${c.what ? ` (${c.what})` : ""}:\n${c.facts.map(([k, v]) => `- ${k}: ${v}`).join("\n")}` : "");
export const smMsgs = (q, w) => {
  const s = SM.sets[q];
  if (w === "a") return aiwMsgs(llpJob({ q, rs: s.rs, size: s.size }));
  const f = smFacts(s.card);
  return { msgs: enMsgs([{ role: "system", content: SM_B }, { role: "user", content: `Search: ${q}${f ? `\n\n${f}` : ""}\n\nResults:\n${resText(s.rs)}` }]), n: 240 };
};
// the sentences the box's check would drop, whole
export const smDrops = (q, w, text) => {
  const s = SM.sets[q], hay = aiwHay(q, s.rs, w === "b" ? smFacts(s.card) : ""), t = String(text || ""), out = [];
  for (let i = 0, e; (e = aiwCut(t, i, true)) > i; i = e) { const x = t.slice(i, e).replace(/\*\*|__/g, "").replace(/^(\s*)#+\s*/, "$1").trim(), y = x && aiwWhy(x, hay); if (y) out.push(`${x} [${y}]`); }
  return out;
};
const smPut = (m, q, w, x) => {
  const o = SM.out[m] || (SM.out[m] = {}), e = o[q] || (o[q] = {});
  e[w] = x.why ? { err: x.why } : { t: x.a, f: x.f > 0 ? x.f : null, g: x.g > 0 ? x.g : null, n: x.t > 0 ? x.t : null, ...(x.rc ? { rc: x.rc } : {}), d: smDrops(q, w, x.a) };
  smSave();
};
// a candidate that is up (called by l134Model): asks what is missing. stop() -> why to stop now, "" to go on.
// Returns "" (all asked) or why it ended; one ask that fails twice keeps its error and the next goes on, a dead server ends it.
export const smModel = async (m, url, stop, did) => {
  smLoad();
  for (const [q, w] of smReady() ? smAsks() : []) {
    if (smHas(m, q, w)) continue;
    const { msgs, n } = smMsgs(q, w);
    let x = null;
    for (let k = 0; k < 2 && !(x && !x.why); k++) {
      const s = stop(); if (s) return s;
      x = await llpAsk(url, msgs, n).catch((e) => ({ why: String((e && e.name) || e).slice(0, 40) }));
      if (x.why && !(await llpHealth(`${url}/health`))) return `sample ${x.why}`;
    }
    smPut(m, q, w, x); did();
  }
  return "";
};
// the current chat model, behind every real ask and only while degoog is idle
export const smBase = async (name) => {
  smLoad();
  for (const [q, w] of smReady() ? smAsks() : []) {
    if (smHas("now", q, w)) continue;
    SM_ST = "now"; SM.name = name;
    const { msgs, n } = smMsgs(q, w);
    let x = null;
    for (let k = 0, pre = 0; k < 2 && !(x && !x.why); k++) {
      while (!prIdle()) await prSleep(Math.min(15000, L134_POLL));
      let a = "";
      const r = await visChatStream(msgs, n, (d) => { a += d; }, { pri: 2, firstMs: 180000, ms: 30000 }), mt = r.meta || {};
      x = r.ok ? { a, g: mt.gen, t: mt.toks, f: mt.first } : { why: String(r.why || "?").slice(0, 40) };
      if (r.why === "Preempted" && pre++ < 20) k--;
    }
    if (x.why && !((await llpHealth(`${VIS}/health`)) || {}).chat) { SM.err = `now ${x.why}`; smSave(); return; }
    smPut("now", q, w, x);
  }
};

// ----- feed -----
const smCount = (m) => { const n = smAsks().filter(([q, w]) => smHas(m, q, w)).length; return `${n}/${smAsks().length}`; };
const smFull = (m) => smReady() && Object.keys(SM.sets).length > 0 && !smLeft(m);
// done = the current model and at least one candidate wrote everything, and no candidate has a run left to give
export const smState = () => {
  smLoad();
  const ms = L134_MODELS.map((M) => M.m);
  if (smFull("now") && ms.every((m) => smFull(m) || l134Over(m))) return ms.some(smFull) ? "done" : "failed";
  return !smReady() ? SM_ST || "wait" : !smFull("now") ? "now" : `wait ${ms.find((m) => !smFull(m) && !l134Over(m))}`;
};
export const smStatus = () => {
  const st = smState();
  return { v: SM_V, st, q: `${Object.keys(SM.sets).length}/${SM_Q.length}`, card: Object.values(SM.sets).filter((s) => s.card).length, ...(SM.name ? { now: SM.name } : {}), rows: Object.fromEntries(["now", ...L134_MODELS.map((M) => M.m)].map((m) => [m, smCount(m)])), ...(SM.err ? { err: SM.err } : {}), ...(SM.posted.at ? { posted: new Date(SM.posted.at).toISOString() } : {}) };
};
// the texts as signed messages for -stats: each {sm: <id>, i, of, z: <base64 piece of the gzipped JSON>}
export const smParts = (now = Date.now()) => {
  const j = JSON.stringify({ v: SM_V, at: new Date(now).toISOString(), st: smState(), now: SM.name, qs: SM_Q.filter((q) => SM.sets[q]), sets: SM.sets, out: SM.out, reads: rdOut() });
  const z = Buffer.from(Bun.gzipSync(Buffer.from(j), { level: 9 })).toString("base64"), of = Math.ceil(z.length / SM_PART);
  return Array.from({ length: of }, (_, i) => JSON.stringify({ sm: now, i: i + 1, of, z: z.slice(i * SM_PART, (i + 1) * SM_PART) }));
};
// Posted when one more model is complete, then again every 11 h for a week (ntfy keeps 12 h), inside the feed's own budget
let SM_POSTING = false;
export const smPost = async (now = Date.now(), send = (p) => ntfy(`${STATUS_TOPIC}-stats`, p), real = statusReal) => {
  smLoad();
  const key = ["now", ...L134_MODELS.map((M) => M.m)].filter(smFull).concat(L134_MODELS.filter((M) => rdFull(M.m)).map((M) => `r:${M.m}`)).join(",");
  if (!key || SM_POSTING || !real()) return 0;
  if (key !== SM.posted.key) SM.end = now;
  if (key === SM.posted.key && (now - SM.posted.at < SM_AGAIN || now - SM.end > SM_KEEP)) return 0;
  const ps = smParts(now);
  if ((NTFY.hit && now - NTFY.hit < QUIET_429) || ntfyUsed(now) + ps.length > FEED_DAY) return 0;
  SM_POSTING = true;
  try { for (const p of ps) { await send(p); await llpSleep(L134_POLL > 1000 ? 1000 : 1); } SM.posted = { at: now, key }; smSave(); return ps.length; }
  catch (e) { SM.err = `post: ${String((e && e.message) || e).slice(0, 80)}`; return 0; } finally { SM_POSTING = false; }
};
{ const iv = setInterval(() => { smPost().catch(() => {}); }, 30 * 60000); if (iv.unref) iv.unref(); }
