// ----- server/13-eval.js: the real models scored on PUBLIC labeled sets, at idle; metrics only (F1 of the Finish chain) -----
// Why: the reranker's yes-probability on judgment prompts never reached 1/2 (seo 0/1136, every kind 0/876 on the live
// feed), so the p >= 1/2 cuts were inert. A cut has to come from labeled data scored by the model that makes the call,
// and that model only runs on the PC. So the server fetches public labeled sets, scores them with ct-vision's /rank at
// idle (never while a search is answered: SEO_BUSY, and 15 s after the last search, the installer's idle rule), and
// posts only metrics to the status feed (`eval`). Nothing from your searches is read or written here.
// Sets (all public):
// - rel: TREC Deep Learning 2019 passage ranking (NIST qrels: grade 0 = off topic, 1 = related, 2-3 = relevant; texts
//   from MS MARCO's top-1000 file for those queries). On topic = grade >= 1 (the fold line: AI_LOW).
// - kind: Multilingual CORE, English dev split (TurkuNLP; register labels): paper = ra (research article), shop = ds
//   (description with intent to sell), forum = ID (interactive discussion), news = ne (news report). Puzzle, social and
//   paywall have no labels anywhere public: they stay shadow. CORE has full texts and no addresses, so each document
//   is shown to the model the way a result is (seoDoc: a title line, then up to 400 characters).
// - seo: no public text-level SEO-spam labels exist (PERSONAL.md research); the probe lists the ECIR-24 corpus files on
//   Zenodo so a later run can see whether domain labels are among them.
// Results are cached in eval.json by model + set + prompt signature: a new model or prompt re-runs it, nothing else.
const EVAL_URL = {
  qrels: "https://trec.nist.gov/data/deep/2019qrels-pass.txt",
  top: "https://msmarco.z22.web.core.windows.net/msmarcoranking/msmarco-passagetest2019-top1000.tsv.gz",
  core: "https://raw.githubusercontent.com/TurkuNLP/multilingual-CORE/main/en/dev.tsv.gz",
  zenodo: "https://zenodo.org/api/records/10797507",
};
export const _evalUrls = (o) => Object.assign(EVAL_URL, o || {}); // tests
const EVAL_KIND_CODE = { paper: "ra", shop: "ds", forum: "ID", news: "ne" };
const EVAL_V = 3; // bump when the metrics change (v2: kind priors, rel low, Zenodo files; v3: calibration blocks kept)
const DATA_V = 2; // bump when the sets or the sampling change (re-downloads them)
const evalFile = () => `${DIR}/eval.json`;
export const EVAL = { state: "idle", at: 0, err: "", res: null, sig: "" };

// ----- metrics (pure) -----
// AUC = P(a random positive scores above a random negative), ties count one half (Mann-Whitney)
export const evalAuc = (s, y) => {
  const ix = s.map((v, i) => i).sort((a, b) => s[a] - s[b]); let r = 0, np = 0, i = 0;
  const rank = new Array(s.length);
  while (i < ix.length) { let j = i; while (j + 1 < ix.length && s[ix[j + 1]] === s[ix[i]]) j++; for (let k = i; k <= j; k++) rank[ix[k]] = (i + j) / 2 + 1; i = j + 1; }
  for (let k = 0; k < s.length; k++) if (y[k]) { r += rank[k]; np++; }
  const nn = s.length - np;
  return np && nn ? (r - (np * (np + 1)) / 2) / (np * nn) : null;
};
// Isotonic calibration (pool adjacent violators): score -> P(positive), monotone, from the labels alone
export const evalPav = (s, y) => {
  const ix = s.map((v, i) => i).sort((a, b) => s[a] - s[b]), bl = [];
  for (const k of ix) {
    bl.push({ lo: s[k], hi: s[k], n: 1, p: y[k] ? 1 : 0 });
    while (bl.length > 1 && bl[bl.length - 2].p >= bl[bl.length - 1].p) { const b = bl.pop(), a = bl[bl.length - 1]; a.p = (a.p * a.n + b.p * b.n) / (a.n + b.n); a.n += b.n; a.hi = b.hi; }
  }
  return bl;
};
// The lowest score whose calibrated P(positive) >= t (t = 1/2: the cost-equal Bayes point), and the highest score
// whose calibrated P <= t (t = 0.05: the project's 95% rule, for folding off-topic results)
export const evalCutUp = (bl, t) => { const b = bl.find((x) => x.p >= t); return b ? b.lo : null; };
export const evalCutDown = (bl, t) => { let c = null; for (const b of bl) if (b.p <= t) c = b.hi; else break; return c; };
export const evalPrf = (s, y, cut) => {
  let tp = 0, fp = 0, fn = 0;
  for (let k = 0; k < s.length; k++) { const p = cut != null && s[k] >= cut; if (p && y[k]) tp++; else if (p) fp++; else if (y[k]) fn++; }
  const pr = tp + fp ? tp / (tp + fp) : 0, rc = tp + fn ? tp / (tp + fn) : 0;
  return { p: +pr.toFixed(3), r: +rc.toFixed(3), f1: pr + rc ? +((2 * pr * rc) / (pr + rc)).toFixed(3) : 0 };
};
// One set's summary: n, positives, AUC, the calibrated cut and its precision/recall/F1, the old p >= 1/2 rule's F1,
// the best F1 over all cuts (an upper bound, not a rule), positives' median score
export const evalSummary = (s, y) => {
  const bl = evalPav(s, y), cut = evalCutUp(bl, 0.5), pos = s.filter((v, k) => y[k]).sort((a, b) => a - b);
  let best = { f1: 0, cut: null };
  for (const c of [...new Set(s)]) { const f = evalPrf(s, y, c).f1; if (f > best.f1) best = { f1: f, cut: c }; }
  const r4 = (x) => (x == null ? null : +x.toPrecision(3));
  return { n: s.length, pos: pos.length, low: bl.length ? +bl[0].p.toFixed(3) : null, auc: r4(evalAuc(s, y)), cut: r4(cut), ...evalPrf(s, y, cut), old: evalPrf(s, y, 0.5).f1, best: best.f1, bestCut: r4(best.cut), med: r4(pos[pos.length >> 1]) };
};
// nDCG@10 per query over the judged pool (gain 2^grade - 1), averaged: reranking the judged passages only, so it is
// not comparable with full-collection numbers; it tracks whether a change helps
export const evalNdcg = (items, s) => {
  const by = new Map(); items.forEach((it, k) => { (by.get(it.qid) || by.set(it.qid, []).get(it.qid)).push([s[k], it.g]); });
  const dcg = (gs) => gs.slice(0, 10).reduce((a, g, i) => a + (2 ** g - 1) / Math.log2(i + 2), 0);
  let t = 0, n = 0;
  for (const v of by.values()) { const ideal = dcg(v.map((x) => x[1]).sort((a, b) => b - a)); if (!ideal) continue; t += dcg([...v].sort((a, b) => b[0] - a[0]).map((x) => x[1])) / ideal; n++; }
  return n ? +(t / n).toFixed(3) : null;
};

// ----- data (public sets, fetched once, kept in eval-data/) -----
const evalLines = async (url, onLine, gz) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15 * 60000), redirect: "follow" });
  if (!r.ok || !r.body) throw new Error(`${new URL(url).hostname} http ${r.status}`);
  let st = r.body; if (gz) st = st.pipeThrough(new DecompressionStream("gzip"));
  let buf = "";
  for await (const ch of st.pipeThrough(new TextDecoderStream())) { buf += ch; const ls = buf.split("\n"); buf = ls.pop(); for (const l of ls) onLine(l); }
  if (buf) onLine(buf);
};
const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// A CORE document shown the way a result is: a title line (its first sentence, up to 200 characters), then the text
export const evalDoc = (text) => { const t = String(text || "").replace(/\s+/g, " ").trim(), m = /^(.{20,200}?[.!?])\s/.exec(t), ti = m ? m[1] : t.slice(0, 120); return `${ti}\n\n${t.slice(ti.length, ti.length + 400).trim()}`; };
export const evalKindSample = (lines, per = 200) => {
  const rows = lines.map((l) => { const i = l.indexOf("\t"); return i > 0 ? { lab: l.slice(0, i).split(/\s+/), text: l.slice(i + 1) } : null; }).filter((x) => x && x.text.length > 80);
  const out = { prior: {} };
  for (const [k, c] of Object.entries(EVAL_KIND_CODE)) {
    out.prior[k] = rows.length ? rows.filter((x) => x.lab.includes(c)).length / rows.length : 0; // CORE = a random crawl of the open web: the kind's base rate
    const r = rng(7), pos = shuffle(rows.filter((x) => x.lab.includes(c)), r).slice(0, per), neg = shuffle(rows.filter((x) => !x.lab.includes(c)), r).slice(0, pos.length);
    out[k] = [...pos.map((x) => ({ d: evalDoc(x.text), y: 1 })), ...neg.map((x) => ({ d: evalDoc(x.text), y: 0 }))];
  }
  return out;
};
const evalData = async () => {
  const dd = `${DIR}/eval-data`, f = `${dd}/sets-v${DATA_V}.json`;
  try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch {}
  EVAL.state = "fetching";
  const qrels = new Map();
  await evalLines(EVAL_URL.qrels, (l) => { const p = l.trim().split(/\s+/); if (p.length >= 4) qrels.set(`${p[0]}|${p[2]}`, +p[3]); });
  const rel = [];
  await evalLines(EVAL_URL.top, (l) => { const p = l.split("\t"); if (p.length >= 4 && qrels.has(`${p[0]}|${p[1]}`)) rel.push({ qid: p[0], q: p[2], d: p[3].slice(0, 1200), g: qrels.get(`${p[0]}|${p[1]}`) }); }, true);
  const core = []; await evalLines(EVAL_URL.core, (l) => core.push(l), true);
  const sets = { rel, kind: evalKindSample(core), judged: qrels.size };
  try { fs.mkdirSync(dd, { recursive: true }); fs.writeFileSync(f, JSON.stringify(sets)); } catch {}
  return sets;
};

// ----- scoring at idle -----
let EVAL_IDLE_MS = 15000;
export const _evalIdleMs = (x) => { EVAL_IDLE_MS = x; }; // tests
const evalIdle = () => !SEO_BUSY && Date.now() - LAST_SEARCH >= EVAL_IDLE_MS;
const evalWaitIdle = async () => { while (!evalIdle()) await new Promise((r) => { const t = setTimeout(r, 15000); if (t.unref) t.unref(); }); };
// Score docs in batches of 32 (one /rank call each, the SEO drain's size), waiting for idle before each batch; a
// search arriving mid-batch waits behind at most that one batch
const evalScore = async (q, docs, task, label) => {
  const out = [];
  for (let i = 0; i < docs.length; i += 32) {
    await evalWaitIdle();
    const b = docs.slice(i, i + 32), qs = Array.isArray(q) ? q.slice(i, i + 32) : null;
    let j = null;
    for (let t = 0; t < 3 && !j; t++) {
      if (qs) { // relevance: one query per doc; group consecutive docs of the same query into one call
        const s = []; let k = 0;
        while (k < b.length) { let e = k; while (e + 1 < b.length && qs[e + 1] === qs[k]) e++; const r = await vis("/rank", { q: qs[k], docs: b.slice(k, e + 1) }, 8000); if (!(r && Array.isArray(r.s))) { s.length = 0; break; } s.push(...r.s); k = e + 1; }
        j = s.length === b.length ? { s } : null;
      } else { const r = await vis("/rank", { q, docs: b, tasks: b.map(() => task) }, 8000); j = r && Array.isArray(r.s) && r.s.length === b.length ? r : null; }
      if (!j) await new Promise((r) => { const t2 = setTimeout(r, 20000); if (t2.unref) t2.unref(); });
    }
    if (!j) throw new Error(`ct-vision /rank failed (${label})`);
    out.push(...j.s.map(Number));
    EVAL.state = `scoring ${label} ${Math.min(i + 32, docs.length)}/${docs.length}`;
  }
  return out;
};
const evalProbe = async () => {
  try {
    const r = await fetch(EVAL_URL.zenodo, { signal: AbortSignal.timeout(20000) }); if (!r.ok) return { err: `zenodo http ${r.status}` };
    const j = await r.json(), md = j.metadata || {};
    let files = Array.isArray(j.files) ? j.files : j.files && j.files.entries ? Object.values(j.files.entries) : [];
    if (!files.length) try { const f = await fetch(`${EVAL_URL.zenodo}/files`, { signal: AbortSignal.timeout(20000) }); if (f.ok) { const fj = await f.json(); files = Array.isArray(fj.entries) ? fj.entries : Object.values(fj.entries || {}); } } catch {}
    const fl = files.map((x) => `${x.key || x.filename || "?"} ${Math.round((x.size || x.filesize || 0) / 1e6)}MB`);
    return { access: md.access_right || (j.access && j.access.files) || "", files: fl.slice(0, 12), labels: fl.some((x) => /label|annot|class|spam/i.test(x)) };
  } catch (e) { return { err: String((e && e.message) || e).slice(0, 120) }; }
};
export const evalRun = async () => {
  if (EVAL.run) return EVAL.run;
  EVAL.run = (async () => {
    let model = "";
    try { const r = await fetch(VIS + "/health", { signal: AbortSignal.timeout(3000) }); model = ((await r.json()) || {}).rerank || ""; } catch {}
    if (!model) { EVAL.state = "waiting for ct-vision"; return; }
    const sig = JSON.stringify([EVAL_V, model, KINDS, SEO_TASK]);
    let saved = null; try { saved = JSON.parse(fs.readFileSync(evalFile(), "utf8")); } catch {}
    if (saved && saved.sig === sig && saved.res) { Object.assign(EVAL, { state: "done", res: saved.res, blk: saved.blk || null, at: saved.at, sig, err: "" }); return; }
    const t0 = Date.now();
    EVAL.state = "starting"; try { statusSoon(); } catch {}
    const sets = await evalData();
    const res = { model: model.split("/").pop() };
    if (sets.rel.length) {
      const s = await evalScore(sets.rel.map((x) => x.q), sets.rel.map((x) => x.d), null, "rel"), y = sets.rel.map((x) => (x.g >= 1 ? 1 : 0));
      const bl = evalPav(s, y), fold = evalCutDown(bl, 0.05);
      res.rel = { ...evalSummary(s, y), fold: fold == null ? null : +fold.toPrecision(3), ndcg10: evalNdcg(sets.rel, s), judged: sets.judged };
    } else res.rel = { n: 0, judged: sets.judged };
    res.kind = {};
    const blk = {};
    const prior = sets.kind.prior || {};
    for (const [k, items] of Object.entries(sets.kind)) {
      if (k === "prior" || !items.length) continue;
      const s = await evalScore(KINDS[k], items.map((x) => x.d), `Judge whether this search result is ${KINDS[k]}`, k), y = items.map((x) => x.y);
      // The sample is balanced (half positives), so its calibrated P is LR / (1 + LR). With the kind's real base rate
      // pi, P(kind | score) >= 1/2 exactly where that balanced P >= 1 - pi: the cut uses the web's base rate, not 50%.
      const pi = prior[k] || 0.5, sm = evalSummary(s, y), c = evalCutUp(evalPav(s, y), 1 - pi);
      blk[k] = evalPav(s, y).map((b) => [b.lo, b.n, Math.round(b.p * b.n)]); // the balanced calibration, for kindYes
      res.kind[k] = { ...sm, prior: +pi.toFixed(3), cut: c == null ? null : +c.toPrecision(3), ...evalPrf(s, y, c), cut50: sm.cut };
    }
    res.seo = await evalProbe();
    res.min = +((Date.now() - t0) / 60000).toFixed(1);
    Object.assign(EVAL, { state: "done", res, blk, at: Date.now(), sig, err: "" });
    try { fs.writeFileSync(evalFile(), JSON.stringify({ sig, res, blk, at: EVAL.at })); } catch {}
  })().catch((e) => { EVAL.state = "error"; EVAL.err = String((e && e.message) || e).slice(0, 160); const t = setTimeout(() => evalRun(), 30 * 60000); if (t.unref) t.unref(); }).finally(() => { EVAL.run = null; try { statusSoon(); } catch {} });
  return EVAL.run;
};
// After start (once ct-vision has had time to load), then every 6 h: a no-op when eval.json matches the model + prompts;
// a failed run retries at the next turn
export const evalSchedule = () => {
  // the last eval's cuts apply from the first search after a restart (the installer's self-check searches included);
  // evalRun re-checks the model 2 min later and re-runs only if the model or prompts changed
  try { const j = JSON.parse(fs.readFileSync(evalFile(), "utf8")); if (j && j.res) Object.assign(EVAL, { state: "done", res: j.res, blk: j.blk || null, at: j.at, sig: j.sig }); } catch {}
  benchSchedule(); mineSchedule();
  const go = () => { evalRun(); };
  const t = setTimeout(go, 120000); if (t.unref) t.unref();
  const iv = setInterval(go, 6 * 3600e3); if (iv.unref) iv.unref();
};
// Status: the summaries only (never documents or queries)
export const evalStatus = () => ({ ...(EVAL.res ? { ...EVAL.res, at: new Date(EVAL.at).toISOString() } : { state: EVAL.state, ...(EVAL.err ? { err: EVAL.err } : {}) }), seobench: benchStatus(), seowords: mineStatus() });

// ===== F3: the cuts, from the eval (the model in use, calibrated on public labeled data) =====
// kind k: judged yes at the score where the calibrated P(kind) reaches 1/2 (the Bayes point); a set scored but never
// reaching 1/2 = no yes at all; no eval yet = the model's own p >= 1/2. Relevance: a result folds when its calibrated
// P(on topic) <= 0.05 (fold = the highest such score); the page gets it through /sites (cal).
export const kindCut = (k) => { const r = EVAL.res && EVAL.res.kind && EVAL.res.kind[k]; return !r ? 0.5 : r.cut == null ? Infinity : r.cut; };
export const evalCal = () => (EVAL.res && EVAL.res.rel && EVAL.res.rel.n ? { fold: EVAL.res.rel.fold } : null);

// ===== Kind base rates from the results degoog actually shows (v178) =====
// v176 set each kind's prior from CORE (a random web crawl: forum 7%, paper 2%), which made forum and paper almost
// never say yes, while search results hold far more forums than the random web. The base rate among YOUR results is
// estimated from the model's own scores by EM (Saerens, Latinne & Decaestecker, Neural Computation 2002): start at the
// CORE rate, then repeatedly set the rate to the mean posterior P(kind | score) over the scores seen. A result is a kind
// when that posterior >= 1/2. Scores only, in memory (no addresses, nothing written); recomputed as they arrive.
const KSC = {}, KPI = {};
const blkP = (bl, s) => { let b = bl[0]; for (const x of bl) if (x[0] <= s) b = x; else break; return (b[2] + 1) / (b[1] + 2); }; // smoothed balanced P
const postK = (pb, pi) => { const lr = pb / (1 - pb); return (pi * lr) / (pi * lr + 1 - pi); };
export const emPrior = (pbs, pi0) => { let pi = pi0; if (!pbs.length) return pi; for (let it = 0; it < 200; it++) { const n = pbs.reduce((a, pb) => a + postK(pb, pi), 0) / pbs.length; if (Math.abs(n - pi) < 1e-5) return n; pi = n; } return pi; };
export const kindPrior = (k) => {
  const pi0 = (EVAL.res && EVAL.res.kind && EVAL.res.kind[k] && EVAL.res.kind[k].prior) || 0.5, bl = EVAL.blk && EVAL.blk[k], sc = KSC[k] || [];
  if (!bl || !sc.length) return pi0;
  const c = KPI[k]; if (c && c.n === sc.length) return c.pi;
  const pi = emPrior(sc.map((s) => blkP(bl, s)), pi0); KPI[k] = { n: sc.length, pi }; return pi;
};
// Is this score a yes for kind k? With calibration blocks: the posterior with your results' base rate; else v176's cut
export const kindYes = (k, s) => {
  const bl = EVAL.blk && EVAL.blk[k];
  (KSC[k] ||= []).push(s); if (KSC[k].length > 2000) KSC[k].shift();
  if (!bl) return s >= kindCut(k);
  return postK(blkP(bl, s), kindPrior(k)) >= 0.5;
};
export const kindPis = () => Object.fromEntries(Object.keys(EVAL.blk || {}).map((k) => [k, +kindPrior(k).toFixed(3)]));
export const _kindScoresReset = () => { for (const k of Object.keys(KSC)) delete KSC[k]; for (const k of Object.keys(KPI)) delete KPI[k]; };

// ===== Anti-SEO benchmark (F5, v178) =====
// No public text-level SEO-spam labels exist and Kagi's SlopStop data isn't released, so this follows Bevendorff et al.
// (ECIR 2024): their public product-review queries (7,392 "best X" searches, where SEO spam lives) run through degoog's
// own engines at idle on the PC; every result's site is labeled by BadWebsiteBlocklist (popcar2, GitHub: 400+ sites,
// each added through a public issue giving the evidence: AI-written, SEO spam, fake reviews). Every result is judged
// by each SEO prompt variant; status `eval.seobench` = per variant AUC (result level, with its standard error) and
// AUC by site (mean score), and the best variant's calibrated cut (natural mix of results, so P(listed | score) >= 1/2
// is the Bayes point) with precision/recall/F1. Unlisted spam counts as clean, so precision is a lower bound.
// Once the run is complete the live judgment uses the best variant and its cut (it was p >= 1/2 on one prompt, which
// never said yes). The searches bypass the results hook (nothing recorded, no learning, no engine stats).
// v181: the first run (v179: ECIR-24's product queries) found 0 listed sites among 717 results from 351 sites: those
// lists target how-to and AI content farms, not product roundups. So the queries are now a random sample of real Bing
// searches (MS MARCO's public queries, gz-compressed tar of tab-separated id + query) and the labels the union of two
// curated English lists: BadWebsiteBlocklist (popcar2, evidence issue per site) and ai-content-blocklist (agsimmons).
const BENCH_URL = {
  q: "https://msmarco.z22.web.core.windows.net/msmarcoranking/queries.tar.gz",
  labels: ["https://raw.githubusercontent.com/popcar2/BadWebsiteBlocklist/refs/heads/main/uBlacklist.txt", "https://raw.githubusercontent.com/agsimmons/ai-content-blocklist/refs/heads/main/uBlacklist.txt"],
};
export const _benchUrls = (o) => Object.assign(BENCH_URL, o || {}); // tests
export const SEO_VARS = [
  { q: SEO_Q, t: SEO_TASK }, // v166
  { q: "low-effort affiliate listicle or product roundup", t: "Judge whether this search result is a low-effort affiliate listicle, product roundup or review written to earn commissions or ad money rather than from hands-on testing" },
  { q: "content farm page stuffed with keywords", t: "Judge whether this search result comes from a content farm: generic, mass-produced or AI-written text stuffed with search keywords, on a site that publishes about everything" },
];
// 300 queries: ~6,000 judged results, enough for each AUC's standard error to be ~0.01-0.02 (reported as se)
const BENCH_Q = 300, BENCH_V = 2;
const benchFile = () => `${DIR}/eval-data/seo-bench-v${BENCH_V}.json`;
export const BENCH = { state: "idle", i: 0, rows: [], qs: null, lab: null, err: "" };
export const blockDomains = (txt) => { const out = new Set(); for (const l of String(txt).split("\n")) { const m = /^\*:\/\/(?:\*\.|www\.)?([a-z0-9.-]+\.[a-z]{2,})\/\*/i.exec(l.trim()); if (m) out.add(m[1].toLowerCase()); } return out; };
const benchHost = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };
export const benchListed = (h, lab) => { for (let d = h; d; d = d.includes(".") ? d.slice(d.indexOf(".") + 1) : "") { if (lab.has(d)) return true; if (!d.includes(".")) break; } return false; };
// Hanley & McNeil (1982) standard error of an AUC
export const aucSe = (a, np, nn) => { if (a == null || !np || !nn) return null; const q1 = a / (2 - a), q2 = (2 * a * a) / (1 + a); return Math.sqrt((a * (1 - a) + (np - 1) * (q1 - a * a) + (nn - 1) * (q2 - a * a)) / (np * nn)); };
export const benchMetrics = (rows) => {
  const y = rows.map((r) => r[1]), np = y.filter(Boolean).length, out = { q: `${BENCH.i}/${BENCH_Q}`, n: rows.length, pos: np, auc: [], se: [], dom: [] };
  const doms = [...new Set(rows.map((r) => r[0]))];
  out.sites = `${doms.filter((d) => rows.find((r) => r[0] === d)[1]).length}/${doms.length}`;
  SEO_VARS.forEach((v, k) => {
    const s = rows.map((r) => r[2 + k]), a = evalAuc(s, y);
    out.auc.push(a == null ? null : +a.toFixed(3)); out.se.push(a == null ? null : +aucSe(a, np, rows.length - np).toFixed(3));
    const by = new Map(); rows.forEach((r) => { const e = by.get(r[0]) || by.set(r[0], [0, 0, r[1]]).get(r[0]); e[0] += r[2 + k]; e[1]++; });
    const ds = [...by.values()], da = evalAuc(ds.map((e) => e[0] / e[1]), ds.map((e) => e[2]));
    out.dom.push(da == null ? null : +da.toFixed(3));
  });
  const best = out.auc.reduce((b, a, k) => (a != null && (b < 0 || a > out.auc[b]) ? k : b), -1);
  if (best >= 0) { const s = rows.map((r) => r[2 + best]), c = evalCutUp(evalPav(s, y), 0.5); Object.assign(out, { best, cut: c == null ? null : +c.toPrecision(3), ...evalPrf(s, y, c), old: evalPrf(s, y, 0.5).f1 }); }
  return out;
};
const benchSave = () => { try { fs.mkdirSync(`${DIR}/eval-data`, { recursive: true }); fs.writeFileSync(benchFile(), JSON.stringify({ i: BENCH.i, rows: BENCH.rows })); } catch {} };
const sleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });
export const benchStep = async () => {
  const hs = globalThis.__ctHS, hp = globalThis.__ctHP;
  if (!hs || !hp) { BENCH.state = "waiting for a first search"; return false; }
  if (!BENCH.qs) {
    // reservoir sample (Vitter's R, seeded): one pass, BENCH_Q queries kept, whatever the file's size
    const r = rng(11), qs = []; let seen = 0;
    await evalLines(BENCH_URL.q, (l) => { const m = /(\d+)\t([^\t]{3,200})$/.exec(l.replace(/\0/g, "")); if (!m) return; seen++; if (qs.length < BENCH_Q) qs.push(m[2].trim()); else { const j = Math.floor(r() * seen); if (j < BENCH_Q) qs[j] = m[2].trim(); } }, /\.gz$/.test(BENCH_URL.q));
    BENCH.qs = qs;
    BENCH.lab = new Set();
    for (const u of [].concat(BENCH_URL.labels)) for (const d of blockDomains(await (await fetch(u, { signal: AbortSignal.timeout(60000) })).text())) BENCH.lab.add(d);
    if (!BENCH.qs.length || !BENCH.lab.size) throw new Error("bench sets empty");
  }
  if (BENCH.i >= BENCH.qs.length) { BENCH.state = "done"; return false; }
  await evalWaitIdle();
  const q = BENCH.qs[BENCH.i];
  const r = await hs({ ...hp, query: q, page: 1 });
  const rs = (r && Array.isArray(r.results) ? r.results : []).filter((x) => x && x.url && x.title && x.snippet);
  if (rs.length) {
    const docs = rs.map((x) => seoDoc(x)), sc = [];
    for (const v of SEO_VARS) { await evalWaitIdle(); const j = await vis("/rank", { q: v.q, docs, tasks: docs.map(() => v.t) }, 8000); if (!(j && Array.isArray(j.s) && j.s.length === docs.length)) return false; sc.push(j.s.map(Number)); }
    rs.forEach((x, i) => { const h = benchHost(x.url); BENCH.rows.push([h, benchListed(h, BENCH.lab) ? 1 : 0, ...sc.map((s) => s[i])]); });
  }
  BENCH.i++; benchSave();
  BENCH.state = BENCH.i >= BENCH.qs.length ? "done" : "running";
  if (BENCH.i % 25 === 0 || BENCH.state === "done") { BENCH.m = benchMetrics(BENCH.rows); if (BENCH.state === "done") seoUseBest(); try { statusSoon(); } catch {} }
  return BENCH.state === "running";
};
// The live judgment: the best variant and its calibrated cut once the run is complete; before that v166's prompt, p >= 1/2
export const SEO_LIVE = { v: 0, cut: 0.5 };
export const seoUseBest = () => {
  const m = BENCH.m; if (!m || m.best == null || BENCH.i < BENCH_Q) return;
  const cut = m.cut == null ? Infinity : m.cut;
  if (SEO_LIVE.v !== m.best) SEOJ.clear(); // scores from another prompt mean something else
  SEO_LIVE.v = m.best; SEO_LIVE.cut = cut;
};
let BENCH_RUN = null;
export const benchSchedule = () => {
  try { const j = JSON.parse(fs.readFileSync(benchFile(), "utf8")); if (j && Array.isArray(j.rows)) { BENCH.i = j.i; BENCH.rows = j.rows; if (BENCH.rows.length) BENCH.m = benchMetrics(BENCH.rows); if (BENCH.i >= BENCH_Q) { BENCH.state = "done"; seoUseBest(); } } } catch {}
  if (process.env.CT_NO_TIMERS || BENCH_RUN) return;
  BENCH_RUN = (async () => {
    await sleep(180000); // after the eval's start
    for (let fails = 0; BENCH.state !== "done" && fails < 5;) {
      try { if (await benchStep()) { fails = 0; await sleep(15000); } else if (BENCH.state !== "done") { fails++; await sleep(60000 * fails); } }
      catch (e) { BENCH.err = String((e && e.message) || e).slice(0, 120); fails++; await sleep(60000 * fails); }
    }
    if (BENCH.state !== "done") { BENCH.state = "stopped"; try { statusSoon(); } catch {} }
  })().finally(() => { BENCH_RUN = null; });
};
export const benchStatus = () => ({ state: BENCH.state, ...(BENCH.m || { q: `${BENCH.i}/${BENCH_Q}` }), ...(BENCH.err ? { err: BENCH.err } : {}), live: SEO_LIVE.v });

// ===== SEO words, mined from the anti-SEO lists' own pages (v183, the user 2026-12-04: "go thru the anti seo list and
// find all the keywords that might exist to detect seo ... make sure non seo results come thru still") =====
// On the PC at idle (the sandbox can't reach those sites): one "site:" search per listed site (a seeded sample) gives
// their titles + snippets (SEO side); a seeded sample of MS MARCO's public Bing queries gives normal results (the
// other side; listed sites dropped). Words and two-word phrases are scored with the log-odds ratio and informative
// Dirichlet prior (Monroe, Colaresi & Quinn 2008, "Fightin' Words"), counting each page once.
// Kept only if: (1) z >= 3.29 (p < .001), (2) used by 3+ different listed sites, so a site's own name or topic never
// becomes a word (a word has to be a habit of SEO sites, not one site), and (3) the guard, so normal results come
// through: on held-out halves (sites and queries never used for picking), a page with the word is at least 19 times
// likelier to be from a listed site than from a normal result (P(SEO | word) >= 0.95 at even odds: the project's
// 0.95 rule). A hit is a sign ("bait") that only moves a result down within the page (Lower); nothing is hidden.
// Status eval.seowords: pages per side, words kept, held-out hit rates (SEO pages caught / normal results touched).
const MINE_N = 150, MINE_V = 1;
const mineFile = () => `${DIR}/eval-data/seo-words-v${MINE_V}.json`;
export const MINE = { state: "idle", pos: [], neg: [], di: 0, qi: 0, words: null, m: null, err: "" };
const mineSave = () => { try { fs.mkdirSync(`${DIR}/eval-data`, { recursive: true }); fs.writeFileSync(mineFile(), JSON.stringify({ pos: MINE.pos, neg: MINE.neg, di: MINE.di, qi: MINE.qi, words: MINE.words, m: MINE.m })); } catch {} };
const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
// pos: [[site, text]], neg: [[query no., text]] -> {words, m}
export const mineWords = (pos, neg) => {
  const half = (k) => fnv(String(k)) & 1; // 0 = pick, 1 = held out
  const dedup = (rows) => { const s = new Set(); return rows.filter((r) => !s.has(r[1]) && s.add(r[1])); };
  const P = dedup(pos), N = dedup(neg);
  const cnt = (rows) => { const c = new Map(); for (const r of rows) for (const t of mineToks(r[1])) c.set(t, (c.get(t) || 0) + 1); return c; };
  const Pt = P.filter((r) => !half(r[0])), Nt = N.filter((r) => !half(r[0])), Ph = P.filter((r) => half(r[0])), Nh = N.filter((r) => half(r[0]));
  const cp = cnt(Pt), cn = cnt(Nt), sites = new Map();
  for (const r of Pt) for (const t of mineToks(r[1])) (sites.get(t) || sites.set(t, new Set()).get(t)).add(r[0]);
  const np = Pt.length, nn = Nt.length, a0 = np + nn, out = [];
  if (!np || !nn) return { words: [], m: { pos: P.length, neg: N.length } };
  // Monroe et al. eq. 16-22 on page counts: prior = both sides pooled
  for (const [t, y1] of cp) {
    const y2 = cn.get(t) || 0, a = y1 + y2;
    const d = Math.log((y1 + a / a0 * 1) / (np + 1 - y1 - a / a0)) - Math.log((y2 + a / a0 * 1) / (nn + 1 - y2 - a / a0));
    const z = d / Math.sqrt(1 / (y1 + a / a0) + 1 / (y2 + a / a0));
    if (z >= 3.29 && sites.get(t).size >= 3) out.push([t, z]);
  }
  out.sort((x, y) => y[1] - x[1]);
  // the guard, on held-out pages: P(listed | word) >= 0.95 at even odds <=> held-out hit-rate ratio >= 19
  const hp = cnt(Ph), hn = cnt(Nh), kept = out.filter(([t]) => ((hp.get(t) || 0) + 1) / (Ph.length + 2) >= 19 * (((hn.get(t) || 0) + 1) / (Nh.length + 2))).map(([t]) => t);
  const W = new Set(kept), hit = (rows) => rows.filter((r) => [...mineToks(r[1])].some((t) => W.has(t))).length;
  return { words: kept, m: { pos: P.length, neg: N.length, cand: out.length, words: kept.length, caught: Ph.length ? +(hit(Ph) / Ph.length).toFixed(3) : null, touched: Nh.length ? +(hit(Nh) / Nh.length).toFixed(4) : null, top: kept.slice(0, 15) } };
};
let MINE_LAB = null, MINE_Q = null, MINE_RUN = null;
const mineText = (x) => `${String(x.title || "").slice(0, 200)} ${String(x.snippet || "").replace(/\s+/g, " ").slice(0, 400)}`;
export const mineStep = async () => {
  const hs = globalThis.__ctHS, hp = globalThis.__ctHP;
  if (!hs || !hp) { MINE.state = "waiting for a first search"; return false; }
  if (!MINE_LAB) {
    MINE_LAB = new Set();
    for (const u of [].concat(BENCH_URL.labels)) for (const d of blockDomains(await (await fetch(u, { signal: AbortSignal.timeout(60000) })).text())) MINE_LAB.add(d);
    MINE_LAB.list = shuffle([...MINE_LAB], rng(17)).slice(0, MINE_N);
  }
  if (MINE.di < MINE_LAB.list.length) { // SEO side
    await evalWaitIdle();
    const d = MINE_LAB.list[MINE.di], r = await hs({ ...hp, query: `site:${d}`, page: 1 });
    for (const x of (r && Array.isArray(r.results) ? r.results : [])) { const h = benchHost(x.url || ""); if (x.title && benchListed(h, MINE_LAB)) MINE.pos.push([d, mineText(x)]); }
    MINE.di++;
  } else if (MINE.qi < MINE_N) { // normal side
    if (!MINE_Q) { const r = rng(13), qs = []; let seen = 0; await evalLines(BENCH_URL.q, (l) => { const m = /(\d+)\t([^\t]{3,200})$/.exec(l.replace(/\0/g, "")); if (!m) return; seen++; if (qs.length < MINE_N) qs.push(m[2].trim()); else { const j = Math.floor(r() * seen); if (j < MINE_N) qs[j] = m[2].trim(); } }, /\.gz$/.test(BENCH_URL.q)); MINE_Q = qs; }
    await evalWaitIdle();
    const r = await hs({ ...hp, query: MINE_Q[MINE.qi], page: 1 });
    for (const x of (r && Array.isArray(r.results) ? r.results : [])) { const h = benchHost(x.url || ""); if (x.title && !benchListed(h, MINE_LAB)) MINE.neg.push([MINE.qi, mineText(x)]); }
    MINE.qi++;
  }
  const done = MINE.di >= MINE_LAB.list.length && MINE.qi >= MINE_N;
  if (done) { const w = mineWords(MINE.pos, MINE.neg); MINE.words = w.words; MINE.m = w.m; MINE.state = "done"; } else MINE.state = "running";
  mineSave();
  if (done || (MINE.di + MINE.qi) % 25 === 0) try { statusSoon(); } catch {}
  return !done;
};
export const seoWordsLive = () => (MINE.words && MINE.words.length ? MINE.words : null);
export const mineSchedule = () => {
  try { const j = JSON.parse(fs.readFileSync(mineFile(), "utf8")); if (j) { Object.assign(MINE, { pos: j.pos || [], neg: j.neg || [], di: j.di || 0, qi: j.qi || 0, words: j.words || null, m: j.m || null }); if (MINE.words) MINE.state = "done"; } } catch {}
  if (process.env.CT_NO_TIMERS || MINE_RUN || MINE.state === "done") return;
  MINE_RUN = (async () => {
    await sleep(240000); // after the eval and the benchmark's start
    for (let fails = 0; MINE.state !== "done" && fails < 5;) {
      try { if (await mineStep()) { fails = 0; await sleep(15000); } else if (MINE.state !== "done") { fails++; await sleep(60000 * fails); } }
      catch (e) { MINE.err = String((e && e.message) || e).slice(0, 120); fails++; await sleep(60000 * fails); }
    }
    if (MINE.state !== "done") { MINE.state = "stopped"; try { statusSoon(); } catch {} }
  })().finally(() => { MINE_RUN = null; });
};
export const mineStatus = () => ({ state: MINE.state, sites: `${MINE.di}/${MINE_N}`, queries: `${MINE.qi}/${MINE_N}`, ...(MINE.m || {}), ...(MINE.err ? { err: MINE.err } : {}) });
