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
//   is shown to the model the way a result is (a title line, the site, then up to 400 characters of snippet).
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
const EVAL_V = 5; // bump when the metrics change (v2: kind priors, rel low, Zenodo files; v3: calibration blocks; v4: AI_LOW checked, no blocks; v5: fold line from the data)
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
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// A CORE document shown the way a result is: a title line (its first sentence, up to 200 characters), then the text
export const evalDoc = (text) => { const t = String(text || "").replace(/\s+/g, " ").trim(), m = /^(.{20,200}?[.!?])\s/.exec(t), ti = m ? m[1] : t.slice(0, 120); return `${ti}\n\n${t.slice(ti.length, ti.length + 400).trim()}`; };
export const evalKindSample = (lines, per = 200) => {
  const rows = lines.map((l) => { const i = l.indexOf("\t"); return i > 0 ? { lab: l.slice(0, i).split(/\s+/), text: l.slice(i + 1) } : null; }).filter((x) => x && x.text.length > 80);
  const out = { prior: {} };
  for (const [k, c] of Object.entries(EVAL_KIND_CODE)) {
    out.prior[k] = rows.length ? rows.filter((x) => x.lab.includes(c)).length / rows.length : 0; // CORE = a random crawl of the open web: the kind's base rate
    const r = mulberry(7), pos = shuffle(rows.filter((x) => x.lab.includes(c)), r).slice(0, per), neg = shuffle(rows.filter((x) => !x.lab.includes(c)), r).slice(0, pos.length);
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
    const sig = JSON.stringify([EVAL_V, model, KINDS]);
    let saved = null; try { saved = JSON.parse(fs.readFileSync(evalFile(), "utf8")); } catch {}
    if (saved && saved.sig === sig && saved.res) { Object.assign(EVAL, { state: "done", res: saved.res, at: saved.at, sig, err: "" }); return; }
    const t0 = Date.now();
    EVAL.state = "starting"; try { statusSoon(); } catch {}
    const sets = await evalData();
    const res = { model: model.split("/").pop() };
    if (sets.rel.length) {
      const s = await evalScore(sets.rel.map((x) => x.q), sets.rel.map((x) => x.d), null, "rel"), y = sets.rel.map((x) => (x.g >= 1 ? 1 : 0));
      // v185: the fold line comes from these labels: the highest score whose calibrated P(on topic) <= 0.05 (the 95%
      // rule); where no score gets there (v183: lowest block .071), the top of the lowest calibrated block while it is
      // mostly off topic (P < 1/2): the most off-topic line the model can draw, flagged fold95 false. lowN/lowOff = the
      // judged passages at or below it and the share of them really off topic (v183's 0.02 line: 597, .856).
      const bl = evalPav(s, y), c95 = evalCutDown(bl, 0.05), fold = c95 != null ? c95 : bl.length && bl[0].p < 0.5 ? bl[0].hi : null;
      const lo = fold == null ? [] : s.map((v, k) => (v <= fold ? k : -1)).filter((k) => k >= 0);
      res.rel = { ...evalSummary(s, y), fold: fold == null ? null : +fold.toPrecision(4), fold95: c95 != null, lowN: lo.length, lowOff: lo.length ? +(lo.filter((k) => !y[k]).length / lo.length).toFixed(3) : null, ndcg10: evalNdcg(sets.rel, s), judged: sets.judged };
    } else res.rel = { n: 0, judged: sets.judged };
    res.kind = {};
    const prior = sets.kind.prior || {};
    for (const [k, items] of Object.entries(sets.kind)) {
      if (k === "prior" || !items.length) continue;
      const s = await evalScore(KINDS[k], items.map((x) => x.d), `Judge whether this search result is ${KINDS[k]}`, k), y = items.map((x) => x.y);
      // The sample is balanced (half positives), so its calibrated P is LR / (1 + LR). With the kind's real base rate
      // pi, P(kind | score) >= 1/2 exactly where that balanced P >= 1 - pi: the cut uses the web's base rate, not 50%.
      const pi = prior[k] || 0.5, sm = evalSummary(s, y), c = evalCutUp(evalPav(s, y), 1 - pi);
      res.kind[k] = { ...sm, prior: +pi.toFixed(3), cut: c == null ? null : +c.toPrecision(3), ...evalPrf(s, y, c), cut50: sm.cut };
    }
    res.seo = await evalProbe();
    res.min = +((Date.now() - t0) / 60000).toFixed(1);
    Object.assign(EVAL, { state: "done", res, at: Date.now(), sig, err: "" });
    try { fs.writeFileSync(evalFile(), JSON.stringify({ sig, res, at: EVAL.at })); } catch {}
  })().catch((e) => { EVAL.state = "error"; EVAL.err = String((e && e.message) || e).slice(0, 160); const t = setTimeout(() => evalRun(), 30 * 60000); if (t.unref) t.unref(); }).finally(() => { EVAL.run = null; try { statusSoon(); } catch {} });
  return EVAL.run;
};
// After start (once ct-vision has had time to load), then every 6 h: a no-op when eval.json matches the model + prompts;
// a failed run retries at the next turn
export const evalSchedule = () => {
  // the last eval's cuts apply from the first search after a restart (the installer's self-check searches included);
  // evalRun re-checks the model 2 min later and re-runs only if the model or prompts changed
  try { const j = JSON.parse(fs.readFileSync(evalFile(), "utf8")); if (j && j.res) Object.assign(EVAL, { state: "done", res: j.res, at: j.at, sig: j.sig }); } catch {}
  const go = () => { evalRun().catch(() => {}); try { probeKick(); } catch {} try { l134Kick(); } catch {} }; // the m75 measurement rides the same wakes (server/16-probe.js); v189: the engine trial runs after the eval (needs its cut), no-op once done
  const t = setTimeout(go, 120000); if (t.unref) t.unref();
  const iv = setInterval(go, 6 * 3600e3); if (iv.unref) iv.unref();
};
// Status: the summaries only (never documents or queries)
export const evalStatus = () => ({ ...(EVAL.res ? { ...EVAL.res, at: new Date(EVAL.at).toISOString() } : { state: EVAL.state, ...(EVAL.err ? { err: EVAL.err } : {}) }) });

// ===== F3: the cuts, from the eval (the model in use, calibrated on public labeled data) =====
// kind k: judged yes at the score where the calibrated P(kind) reaches 1/2 (the Bayes point); a set scored but never
// reaching 1/2 = no yes at all; no eval yet = the model's own p >= 1/2. 
// The relevance fold line (page FOLD via /sites, server/11 aiOnTopic): a result the answer AI scores at or below it is
// folded as not about the search; null (no eval yet, or no mostly-off block) = the AI folds nothing
export const foldLine = () => { const r = EVAL.res && EVAL.res.rel; return r && typeof r.fold === "number" ? r.fold : null; };
// Task 161: the line that splits on from off topic best on the same labels (highest F1). A score under it is a weak sign,
// never a verdict: the page folds on it only together with a second sign (page/02 relPass). null = not known, no fold
export const weakLine = () => { const r = EVAL.res && EVAL.res.rel; return r && typeof r.bestCut === "number" ? r.bestCut : null; };
export const kindCut = (k) => { const r = EVAL.res && EVAL.res.kind && EVAL.res.kind[k]; return !r ? 0.5 : r.cut == null ? Infinity : r.cut; };
// v183: kind k = yes at the eval cut (true P(kind) >= 1/2 with CORE's web base rate). v178 re-estimated the base
// rate from live scores by EM, but snippets score higher than CORE's full texts (shop 0.67): cut, CUTS.md.
export const kindYes = (k, s) => s >= kindCut(k);

