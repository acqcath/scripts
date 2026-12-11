// ----- server/10-needs.js: what a search needs (one batched reranker pass), block cutoffs, unsolved-search learning -----
// ===== What a search needs (user, 2026-11-26): ONE batched reranker pass per search, before the results arrive, so
// the page can fetch and place blocks (Videos, Images, Forums, Top stories, Papers, info panel, answer card) on one
// scale with the results. Each question is a described option scored with its own instruction; no word lists.
// Groups: f = format shares (sum 1), n = needs (each 0..1, independent), b = block fits (each 0..1). Cached per search.
const NEED_TASK = "Given a web search query, judge whether the searcher needs this to be satisfied";
const FMT_TASK = "Given a web search query, judge whether this kind of result is the best way to give the searcher what they need";
const SHAPE_TASK = "Given a web search query, judge whether an answer in this shape would serve the searcher best";
const BLOCK_TASK = "Given a web search query, judge whether this block of results would help the searcher";
export const NEEDS = {
  f: [FMT_TASK, { video: "A video that shows it being done or demonstrated, step by step, in motion", image: "Pictures, photos, diagrams or charts that show what it looks like", text: "A written web page that explains or answers it in words" }],
  n: [NEED_TASK, { fresh: "Recent information: what is new, current or happening now", depth: "An in-depth, thorough explanation rather than a quick fact", trust: "An authoritative, expert or official source the searcher can rely on",
    people: "First-hand experiences and opinions from real people who tried it", doing: "Instructions to do or make something", knowing: "Information or an answer to understand or know something",
    question: "A direct answer to a specific question" }],
  b: [BLOCK_TASK, { forums: "Forum and discussion threads where people share their own experience", news: "Top news stories reporting recent events", papers: "Scientific papers and research studies",
    info: "A fact panel about one person, place, organization or thing", answer: "A short direct answer shown above the results",
    product: "A product panel with one specific product's price, specs, rating and release date",
    related: "Other searches people make about this, to narrow it down or look at it from another side",
    questions: "Questions other people ask about this, each with a short answer",
    web: "A list of ordinary web pages about it" }],
  s: [SHAPE_TASK, { steps: "Numbered steps to follow in order", compare: "A side-by-side table comparing two or more options", timeline: "A timeline of dates and events in order",
    chart: "A chart of numbers, amounts or shares", plain: "A short written summary paragraph" }],
};
export const needsParse = (s) => {
  let i = 0;
  const out = {};
  for (const [g, [, opts]] of Object.entries(NEEDS)) {
    out[g] = {};
    for (const k of Object.keys(opts)) { const v = s[i++]; if (typeof v !== "number") return null; out[g][k] = v; }
  }
  for (const g of ["f", "s"]) { const t = Object.values(out[g]).reduce((a, b) => a + b, 0); if (t > 0) for (const k of Object.keys(out[g])) out[g][k] /= t; }
  return out;
};
// First-screen cutoff (M2): the worth (text share x AI score) of the last result each page showed on its first screen,
// last 200 searches, kept in cut.json on this server. Its median decides which blocks are worth fetching (core blockGo).
const cutFile = () => `${DIR}/cut.json`;
let CUTS = null;
const readCuts = () => { if (CUTS) return CUTS; try { const j = JSON.parse(fs.readFileSync(cutFile(), "utf8")); CUTS = Array.isArray(j) ? j.filter((x) => typeof x === "number") : []; } catch { CUTS = []; } return CUTS; };
// M1: kept only with Personalized results on; off, no cutoff is kept and every block with a share is fetched, then
// placed (or left out) by this search's own results (page/08 place: worth of the results it would push down)
export const cutAdd = (w) => { if (!PERSONAL) return false; w = +w; if (!Number.isFinite(w) || w < 0 || w > 1) return false; const c = readCuts(); c.push(Math.round(w * 1e4) / 1e4); if (c.length > 200) c.splice(0, c.length - 200); try { fs.writeFileSync(`${cutFile()}.tmp`, JSON.stringify(c)); fs.renameSync(`${cutFile()}.tmp`, cutFile()); } catch {} return true; };
export const cutNow = () => { if (!PERSONAL) return null; const v = [...readCuts()].sort((a, b) => a - b); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
export const _cutReset = () => { CUTS = null; };
const NEEDC = new Map(), NEEDI = new Map();

// ===== Unsolved-search learning (M5): layout only, keyed by the needs profile, never sites or viewpoints =====
// The profile of a search: its top format, top need and top answer shape from the needs call ("video|doing|steps")
const topOf = (o) => { if (!o || typeof o !== "object") return ""; const e = Object.entries(o).filter(([, v]) => typeof v === "number").sort((a, b) => b[1] - a[1]); return e.length ? e[0][0] : ""; };
export const needsKey = (n) => (n ? [topOf(n.f), topOf(n.n), topOf(n.s)].join("|") : "");
// Which block a tapped link sat in, by the page's own block classes (videos and pictures are formats, the rest blocks)
export const LEARN_KINDS = { video: "f", image: "f", text: "f", forums: "b", news: "b", papers: "b", info: "b", answer: "b", web: "b" };
// Each kind's factor = (searches it solved + 1) / (the mean solves per kind in that group + 1): no solves -> 1 for all;
// a kind that solved more than its share rises, one that solved less falls, by the measured counts only
export const learnFactors = (st, keys) => {
  const s = st || {}, tot = keys.reduce((a, k) => a + (+s[k] || 0), 0), mean = tot / (keys.length || 1);
  return Object.fromEntries(keys.map((k) => [k, ((+s[k] || 0) + 1) / (mean + 1)]));
};
// The needs call's shares, nudged by what solved searches with this profile; each group keeps its total
export const nudgeNeeds = (n, st) => {
  if (!n || !st) return n;
  const out = { ...n };
  for (const g of ["f", "b"]) {
    const o = n[g];
    if (!o || typeof o !== "object") continue;
    const keys = Object.keys(o).filter((k) => typeof o[k] === "number" && LEARN_KINDS[k] === g);
    if (!keys.length) continue;
    const fac = learnFactors(st, keys), sum = keys.reduce((a, k) => a + o[k], 0), raw = keys.map((k) => o[k] * fac[k]), rs = raw.reduce((a, x) => a + x, 0);
    out[g] = { ...o };
    keys.forEach((k, i) => { out[g][k] = rs > 0 ? (raw[i] * sum) / rs : o[k]; });
  }
  return out;
};

// The log (private, this server only): each search's time, words and profile, the block of the last link opened
// from it, and whether the next search was the same need. Words are kept 30 days, the per-profile counts for good.
const learnFile = () => `${DIR}/learn.json`;
let UNS = null;
const learnLoad = () => { if (!UNS) { try { UNS = JSON.parse(fs.readFileSync(learnFile(), "utf8")); } catch {} if (!UNS || !Array.isArray(UNS.log)) UNS = { log: [], stat: {} }; } return UNS; };
let _lsT = 0;
const learnSave = () => { clearTimeout(_lsT); _lsT = setTimeout(() => { if (UNS == null) return; try { fs.writeFileSync(`${learnFile()}.tmp`, JSON.stringify(UNS)); fs.renameSync(`${learnFile()}.tmp`, learnFile()); } catch {} }, 1000); if (_lsT.unref) _lsT.unref(); };
// "Within minutes" = shorter than the median gap between your searches (measured from the log; 5+ gaps needed)
export const learnWindow = (log) => { const g = []; for (let i = 1; i < log.length; i++) g.push(log[i].t - log[i - 1].t); return g.length >= 5 ? median(g) : null; };
const SAME_SYS = "Two searches by one person, a few minutes apart. Answer with one word: SAME if the second search " +
  "looks for the same thing as the first (the first didn't give it: reworded, narrowed, fixed), NEXT if it is a " +
  "different or follow-up question (the first was answered).";
export const sameParse = (t) => { const m = /\b(same|next)\b/i.exec(String(t || "")); return m ? m[1].toLowerCase() : null; };
const credit = (e) => { if (e && e.open && e.k && !e.done) { const st = (UNS.stat[e.k] ||= {}); st[e.open] = (st[e.open] || 0) + 1; e.done = 1; e.ok = 1; } };
// A new search: the one before it is judged (only inside the window, by ai-summary's model) and credited if solved
export const learnSearch = async (q, n, now = Date.now(), ask = aiAsk, arms = null) => {
  const L = learnLoad(), k = needsKey(n);
  L.log = L.log.filter((e) => now - e.t < 30 * 86400000);
  const prev = L.log[L.log.length - 1];
  if (prev && prev.q.toLowerCase() === q.toLowerCase()) return; // the same page again (reload, endless scroll)
  const win = learnWindow(L.log), e = { t: now, q, k, open: "" };
  if (arms && Object.keys(arms).length) e.a = arms; // F6: which rules acted on this search (its A/B arms)
  L.log.push(e);
  if (L.log.length > 2000) L.log.splice(0, L.log.length - 2000);
  if (prev && !prev.done) {
    if (win != null && now - prev.t < win) {
      const v = sameParse(await ask([{ role: "system", content: SAME_SYS }, { role: "user", content: `First: ${prev.q}\nSecond: ${q}` }], 5).catch(() => null));
      if (v === "same") { prev.done = 1; prev.ok = 0; } // unsolved: what was opened from it gets no credit
      else if (v === "next") credit(prev);
    } else credit(prev);
  }
  learnSave();
};
// A link opened from a search's page: which block it sat in (the last one opened before the next search counts)
export const learnOpen = (q, kind) => {
  if (!LEARN_KINDS[kind]) return false;
  const L = learnLoad();
  for (let i = L.log.length - 1; i >= Math.max(0, L.log.length - 5); i--) if (L.log[i].q.toLowerCase() === q.toLowerCase()) { L.log[i].open = kind; learnSave(); return true; }
  return false;
};
const SHOW_LEARN = () => PERSONAL; // M1: part of Personalized results (its own switch is gone)
export const learnNudge = (n) => (n ? nudgeNeeds(n, learnLoad().stat[needsKey(n)]) : n);
export const _learnReset = (x) => { UNS = x || { log: [], stat: {} }; };

// ===== F6: layout learning (N) and the first-screen cutoff (C) prove themselves on your own searches =====
// Every search where a rule would act is a trial: Thompson sampling on the solved rate with the rule vs without
// (Beta(1 + solved, 1 + unsolved) per arm, one draw each, the higher draw's arm is used). The better arm gets most
// searches and the other keeps being tried, so a rule that starts losing turns itself off and comes back if it wins
// again (self-reversing; no fixed share or cut-off). Solved = a link was opened and the next search inside your window
// wasn't the same need; unsolved = it was (learnSearch); anything else isn't counted. Log window: 30 days.
// Flag = the rule's arm is worse than going without at 95% posterior probability (status pers.prove.flag).
const betaDraw = (a, b, rnd = Math.random) => { const u = Array.from({ length: a + b - 1 }, rnd).sort((x, y) => x - y); return u[a - 1]; }; // a-th of a+b-1 uniforms ~ Beta(a, b)
export const betaGreater = (a1, b1, a0, b0) => { // P(X1 > X0), X ~ Beta, on a grid
  const K = 2000, ld = (x, a, b) => (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x), xs = Array.from({ length: K }, (_, i) => (i + 0.5) / K);
  const w = (a, b) => { const l = xs.map((x) => ld(x, a, b)), m = Math.max(...l), e = l.map((v) => Math.exp(v - m)), t = e.reduce((p, v) => p + v, 0); return e.map((v) => v / t); };
  const p1 = w(a1, b1), p0 = w(a0, b0); let c0 = 0, r = 0;
  for (let i = 0; i < K; i++) { r += p1[i] * (c0 + p0[i] / 2); c0 += p0[i]; }
  return r;
};
export const armCounts = (log, R) => { const c = [0, 0, 0, 0]; for (const e of log || []) if (e.a && e.a[R] != null && e.ok != null) c[(e.a[R] ? 0 : 2) + (e.ok ? 0 : 1)]++; return c; }; // [solved with, unsolved with, solved without, unsolved without]
export const armPick = (log, R, rnd = Math.random) => { const [s1, f1, s0, f0] = armCounts(log, R); return betaDraw(1 + s1, 1 + f1, rnd) >= betaDraw(1 + s0, 1 + f0, rnd) ? 1 : 0; };
// The arms for this search: only rules that would change something get one; a reload of the same words keeps its arms
// Task 69: the coins are seeded by the words and the stored record's counts (seedRnd), never per load
export const layoutArms = (n, q, rnd = null) => {
  const L = learnLoad(), last = L.log[L.log.length - 1];
  if (last && last.q.toLowerCase() === String(q).toLowerCase()) return last.a || {};
  if (!rnd) rnd = seedRnd(`arms|${String(q).trim().toLowerCase()}|${armCounts(L.log, "N")}|${armCounts(L.log, "C")}`);
  const a = {}, st = L.stat[needsKey(n)];
  if (st && Object.values(st).some((v) => v > 0)) a.N = armPick(L.log, "N", rnd);
  if (cutNow() != null) a.C = armPick(L.log, "C", rnd);
  return a;
};
export const layoutProve = () => {
  const L = learnLoad(), out = { flag: [] };
  for (const [R, name] of [["N", "layout"], ["C", "cut"]]) {
    const [s1, f1, s0, f0] = armCounts(L.log, R);
    out[name] = `${s1}/${f1} vs ${s0}/${f0}`; // solved/unsolved with the rule vs without
    if (s1 + f1 > 0 && s0 + f0 > 0 && betaGreater(1 + s1, 1 + f1, 1 + s0, 1 + f0) <= 0.05) out.flag.push(name);
  }
  return out;
};
export const needsFor = async (q) => {
  q = String(q || "").trim().slice(0, 300);
  if (!q || q.startsWith("!")) return null;
  const k = q.toLowerCase();
  if (NEEDC.has(k)) return NEEDC.get(k);
  if (NEEDI.has(k)) return NEEDI.get(k);
  const run = (async () => {
    const docs = [], tasks = [];
    for (const [task, opts] of Object.values(NEEDS)) for (const d of Object.values(opts)) { docs.push(d); tasks.push(task); }
    const j = await vis("/rank", { q, docs, tasks }, 1500);
    const v = j && Array.isArray(j.s) && j.s.length === docs.length ? needsParse(j.s) : null;
    if (v) { v.ms = j.ms; NEEDC.set(k, v); if (NEEDC.size > 2000) NEEDC.delete(NEEDC.keys().next().value); }
    return v;
  })().finally(() => NEEDI.delete(k));
  NEEDI.set(k, run);
  return run;
};


// ===== Personalized results (M1, user 2026-12-03): one Settings switch, default OFF =====
// Off: nothing about your searches is kept beyond the open tab, and every feature works from the page in hand
// (typo fixer: dictionary + trends + names; layout: the needs call alone; anti-SEO: this page's own signs, lowered
// within this page; block cutoff: none kept; quick view: failures remembered by the running process only).
// On: the recorder below keeps, on this server only (never the repo or the status feed, which gets counts):
// each search (normalized words, tab, page, the shown order with each result's Google position) and each result
// opened (its place, and how long you were away when you came back). Turning it off deletes everything it fed.
let PERSONAL = false;
const persDir = () => `${DIR}/personal`;
const persLog = () => `${persDir()}/log.jsonl`;
const PERS_N = { s: 0, o: 0, b: 0, e: 0, read: false };
// Normalized searches that already have a meaning vector in the log (M2: one "e" line per distinct search, not per
// search: the vector depends only on the words)
const PERS_EQ = new Set();
export const normQ = (q) => String(q || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 200);
// Google's (Startpage's) position of a merged result (ctPos from inline.js), null when Google didn't have it
export const gPos = (r) => { const p = r && r.ctPos; let b = null; if (p) for (const k in p) if (GOOGLE.test(k) && !/image/i.test(k) && typeof p[k] === "number" && (b == null || p[k] < b)) b = p[k]; return b; };
const persCount = () => {
  if (PERS_N.read) return PERS_N;
  PERS_N.read = true;
  PERS_EQ.clear();
  try {
    for (const l of fs.readFileSync(persLog(), "utf8").split("\n")) {
      const k = l.slice(6, 7);
      if (!l.startsWith('{"k":"') || !(k in PERS_N)) continue;
      PERS_N[k]++;
      if (k === "e") try { PERS_EQ.add(JSON.parse(l).q); } catch {}
    }
  } catch {}
  return PERS_N;
};
// The log is capped by its size on disk (a 5 MB file holds ~10,000 searches): past it, the older half goes
const PERS_MAX = 5 * 1024 * 1024;
const persAppend = (e) => {
  if (!PERSONAL) return false;
  try {
    fs.mkdirSync(persDir(), { recursive: true });
    persCount();
    fs.appendFileSync(persLog(), JSON.stringify(e) + "\n");
    PERS_N[e.k]++;
    if (fs.statSync(persLog()).size > PERS_MAX) {
      const ls = fs.readFileSync(persLog(), "utf8").split("\n").filter(Boolean), keep = ls.slice(ls.length >> 1);
      fs.writeFileSync(`${persLog()}.tmp`, keep.join("\n") + "\n"); fs.renameSync(`${persLog()}.tmp`, persLog());
      PERS_N.read = false; PERS_N.s = PERS_N.o = PERS_N.b = PERS_N.e = 0;
    }
    return true;
  } catch { return false; }
};
// One search as shown: the order after googleLead (what the page draws), each result's Google position
export const recSearch = (result, query, params, now = Date.now(), live = null) => {
  if (!PERSONAL || !result || !Array.isArray(result.results)) return false;
  const q = normQ(query);
  if (!q || String(query).trim().startsWith("!")) return false;
  const page = Math.max(1, Number((params && params.page) || 1) || 1);
  // M4: an interleaved search is logged in Google's order, each place's team in il, moved ones marked (never learned from)
  const ok_ = (x) => x && /^https?:\/\//.test(x.url || "");
  const src = live ? live.list.concat(result.results.filter((x) => ok_(x) && x.ctWide)).slice(0, 60) : result.results.slice(0, 60).filter(ok_);
  const r = src.map((x, i) => { const e = [String(x.url).slice(0, 500), gPos(x)], t = persTier(x); if (live && live.moved.has(i)) e.push(t, 1); else if (t !== 1) e.push(t); return e; });
  if (!r.length) return false;
  const s = { k: "s", t: now, q, tab: mtType(params).slice(0, 20), page, r };
  if (live) s.il = live.il + "-".repeat(r.length - live.il.length); // widened results take no part
  // M8: what touched each result, for the per-feature proof (indices into r): S = judged mass-produced SEO (lowered
  // within the page), L = on a site anti-SEO lowered by itself, W = added by widen
  let auto = null;
  try { auto = new Set(autoList()); } catch { auto = new Set(); }
  const f = { S: [], L: [], W: [] };
  src.forEach((x, i) => { if (x.ctSeo) f.S.push(i); if (x.ctWide) f.W.push(i); if (persTier(x) === 2 && auto.size) { let h = ""; try { h = new URL(x.url).hostname.replace(/^www\./, ""); } catch {} for (const d of auto) if (h === d || h.endsWith(`.${d}`)) { f.L.push(i); break; } } });
  for (const k of Object.keys(f)) if (!f[k].length) delete f[k];
  if (Object.keys(f).length) s.f = f;
  const ok = persAppend(s);
  if (ok) { persVec(q); persShadowSoon(); }
  return ok;
};
// M2: the search's meaning vector (ct-vision /embed, Qwen3-Embedding), written once per distinct search as
// {k: "e", q, v (base64 fp16), m (model)}. ct-vision down -> no line, and the scorer matches exact normalized words;
// the next search with those words tries again.
const persVec = async (q) => {
  persCount();
  if (PERS_EQ.has(q)) return false;
  PERS_EQ.add(q);
  const e = await embFor([q]);
  if (!e || !e[0] || !PERSONAL) { PERS_EQ.delete(q); return false; }
  return persAppend({ k: "e", t: Date.now(), q, v: e[0], m: e.m });
};
// From the page: {k: "o", q, u, i} a result opened (i = its place among the shown results), {k: "b", q, u, away}
// you came back to the results after `away` ms
export const recEvent = (raw, now = Date.now()) => {
  if (!PERSONAL) return false;
  let j = null;
  try { j = typeof raw === "string" ? JSON.parse(raw) : raw; } catch { return false; }
  if (!j || (j.k !== "o" && j.k !== "b")) return false;
  const q = normQ(j.q), u = String(j.u || "").slice(0, 500);
  if (!q || !/^https?:\/\//.test(u)) return false;
  const e = { k: j.k, t: now, q, u };
  if (j.k === "o") { const i = Number(j.i); e.i = Number.isInteger(i) && i >= 0 && i < 500 ? i : null; e.tab = String(j.tab || "web").slice(0, 20); if (j.sub) e.sub = 1; }
  else { const a = Number(j.away); if (!(a >= 0 && a < 864e5)) return false; e.away = Math.round(a); }
  return persAppend(e);
};
export const persStatus = () => { const n = persCount(); return { on: PERSONAL, searches: n.s, opens: n.o, backs: n.b, vectors: n.e, ...persGate() }; };
// Everything the switch covers, deleted: the recorder, typo words, layout learning, block cutoffs, quick-view
// failures, and the anti-SEO counts (sites it set to Lower go back to Normal; your own choices stay)
const rmf = (f) => { try { fs.rmSync(f, { recursive: true, force: true }); } catch {} };
export const persDrop = async () => {
  rmf(persDir()); PGATE = null; PQUICK = new Set(); PM = null; PROVE = null; PERS_N.s = PERS_N.o = PERS_N.b = PERS_N.e = 0; PERS_N.read = true; PERS_EQ.clear();
  rmf(`${DIR}/learned.json`); rmf(`${DIR}/learned.json.tmp`); learned = EMPTY(); dirty = false;
  clearTimeout(_lsT); rmf(learnFile()); UNS = null; // a pending save would write learn.json = null back (audit SB20)
  rmf(cutFile()); CUTS = null;
  rmf(`${DIR}/qv-domains.json`);
  await seoGiveBack();
};
const persHas = () => [persDir(), `${DIR}/learned.json`, learnFile(), cutFile(), `${DIR}/qv-domains.json`, autoFile()].some((f) => fs.existsSync(f));
export const persSet = (on) => {
  on = !!on;
  const was = PERSONAL;
  PERSONAL = on;
  if (!on && (was || persHas())) return persDrop();
  return Promise.resolve();
};
