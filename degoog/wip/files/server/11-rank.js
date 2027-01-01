// ----- server/11-rank.js: results text for the model, the results hook __ctResults (reranker scores, featured snippet) -----
// ===== Results as ai-summary's model reads them (used by /aiw and the samples probe) =====
const cell = (x, n = 80) => String(x == null ? "" : x).replace(/\s+/g, " ").trim().slice(0, n);
const resText = (rs) => rs.map((r, i) => `${i + 1}. ${cell(r.t, 200)} (${(() => { try { return new URL(r.u).hostname.replace(/^www\./, ""); } catch { return ""; } })()}): ${cell(r.s, 400)}`).join("\n");
const resIn = (b) => (Array.isArray(b.r) ? b.r : []).slice(0, 8).map((r) => ({ t: String((r && r.t) || ""), s: String((r && r.s) || ""), u: /^https?:\/\//.test(String((r && r.u) || "")) ? String(r.u) : "" })).filter((r) => r.t && r.u);
// The facts box asks /aiw with its card

// A slow answer is never thrown away: the rank call keeps running past the wait below and fills AIC when it lands, so
// the very next request for the same results (a tab switch, a reload) already has it. Same request twice at once
// shares one run (INFL).
const INFL = new Map();
// (Alex 2026-12-27, "make everything faster"): the results wait at most RANK_WAIT_MS for this search's scores
// (was 1.6 s: feed spd v532 PC hook p90 1607 ms, every late ranking held the results the full cap). Snapshot replay of
// made-up searches with the page's parallel tab fetches: Web rankings landed 36% by 300 ms, 74% by 500, 93% by 700,
// 98% by 1000. Google's order leads without scores (test/replay.js, the exam's top 3 don't read them); a late score
// lands in AIC and /rel as before. SIDE_WAIT_MS (the old 1.6 s) stays for the cards, meanings and "without" folds:
// they keep their measured miss rates and never hold results longer than before.
const RANK_WAIT_MS = 600, SIDE_WAIT_MS = 1600, RANK_RUN_MS = 6000;
// M7: the glance card (Wikidata) and product card asks wait as long as the reranker's own wait (they run alongside it,
// so that adds nothing), or the median of their own measured network runs (last 50, cache hits not counted) when that
// is longer; fewer than 5 runs measured: the reranker's wait. Replaced the guesses KP 2200 ms and PROD 1600 ms.
// A late answer still lands in the cache (the page's own ask, a tab switch or a reload has it).
export const sideWait = (runs) => { const m = median(runs); return runs.length >= 5 && m != null ? Math.max(SIDE_WAIT_MS, m) : SIDE_WAIT_MS; };
// Search time (measured): the last 50 reranker run times and the time this hook added to each search. When the
// reranker's median run is over the wait, waiting is wasted (it'd time out anyway): the search goes on at once and
// the scores are kept for the next request.
const SPEED = { rank: [], hook: [], gpu: [], queue: [], kp: [], prod: [] };
const speedAdd = (a, ms) => { a.push(ms); if (a.length > 50) a.shift(); };
// ===== Speed where Alex waits =====
// Real searches only (never probe or self-check ones). srv: per tab, the engines' wait (slowest engine's time, from
// degoog's engineTimings) and the results hook's time and its parts (meant = typo re-search, rank = reranker + side
// asks, widen = extra searches when few results are on topic). pg: per tab and phone/PC, what the page saw (page/04
// spdMark -> /spd): first results drawn, top box filled, request time, answer size, page load. Last 100 each, saved
// across restarts (server/16 ctrSave, tag spd); status `spd` = [p50, p90] and n. late = page-1 Web searches whose
// card/product data came after the results (they no longer wait for it).
// ai: the top box's model answers on ct-vision's chat model, per kind (aiw = the streamed answer): gen = the model's own ms, wait = queued behind another chat answer, toks = tokens
// written, mpt = ms per token with prompt lookup decoding, mptOff = without (every 5th answer, 20 per ct-vision start:
// the A/B that judges it), look = answers that used it.
export const SPDS = { late: 0, srv: {}, pg: {}, ai: {}, pred: {}, hedge: { n: 0, hedged: 0, retried: 0, saved: 0 }, th: { hit: 0, miss: 0, wait: 0, fail: 0 }, aiwc: { n: 0, fail: 0, kept: 0, drop: 0, d1: 0, retry: 0, sizes: {}, dk: [] }, mean: { mn: 0, mmiss: 0, mw: [] } }; // aiwc: server/11-aiw check counters // th: server/17 thumbnails kept on the PC
const spdPush = (o, k, v) => { if (typeof v !== "number" || !isFinite(v)) return; const a = o[k] || (o[k] = []); a.push(Math.round(v)); if (a.length > 100) a.shift(); };
export const spdHook = (result, params, pk, h, ph) => {
  const e = Math.max(0, ...((result && result.engineTimings) || []).map((t) => (t && +t.time) || 0));
  if (result) result.ctT = { e, h };
  if (pk) return;
  const ty = mtType(params).slice(0, 12) + (Number((params && params.page) || 1) > 1 ? "+" : "");
  const o = SPDS.srv[ty] || (SPDS.srv[ty] = { n: 0 });
  o.n++; spdPush(o, "e", e); spdPush(o, "h", h); spdPush(o, "meant", ph.meant); spdPush(o, "rank", ph.rank); spdPush(o, "widen", ph.widen);
  try { ctrSave(); } catch {}
};
export const spdPage = (b) => {
  if (!b || typeof b !== "object") return false;
  if (b.bg != null) { // a background fetch's own time (News, Forums, Science), one list per kind, feed spd.bg
    const k = String(b.bg).replace(/[^a-z]/g, "").slice(0, 12); if (!k || typeof b.ms !== "number") return false;
    const o = SPDS.bg || (SPDS.bg = {}), a = o[k] || (o[k] = { n: 0 }); a.n++; spdPush(a, "ms", b.ms);
    try { ctrSave(); } catch {}
    return true;
  }
  const ty = String(b.ty || "web").replace(/[^a-z]/g, "").slice(0, 12) || "web", dev = b.dev === "phone" ? "phone" : "pc", k = `${ty}|${dev}`;
  const o = SPDS.pg[k] || (SPDS.pg[k] = { n: 0, hit: 0, kpLate: 0, noBox: 0 });
  o.n++;
  if (b.kpLate) o.kpLate++;
  if (b.noBox) o.noBox++;
  if (b.load != null) spdPush(o, "load", +b.load);
  // ph = page start -> placeholder on screen (address-bar searches; the early listener's replay), nph = such
  // searches with none (nothing kept yet for this tab and width), hph = switches with results in hand that drew one (0)
  if (b.ph != null) spdPush(o, "ph", +b.ph);
  if (b.nph) o.nph = (o.nph || 0) + 1;
  if (b.hit) { o.hit++; if (b.hph) o.hph = (o.hph || 0) + 1; } else { for (const f of ["first", "box", "net", "e", "h", "kb"]) if (b[f] != null) spdPush(o, f, +b[f]); }
  spdPred(k, b);
  if (b.th != null) spdPush(o, "th", +b.th); // first screen's thumbnails, this search's p50 (cached searches too)
  try { ctrSave(); } catch {}
  return true;
};
// the skeleton's prediction vs the final page, per tab|phone/PC: n searches with a skeleton,
// skt = ms from the request to the skeleton on screen, sh = the first result's shift from where the skeleton put it (px),
// per word class (page CT.predClass): m = meanings row predicted and right / predicted / n, t = searches whose offset
// was predicted; cols = picture grid columns right / n. Status: rates and the shift's p50/p90 + mean.
const PRED_CLS = new Set(["none", "vs", "ask", "num", "name", "long"]);
const spdPred = (k, b) => {
  if (!b.pcl || !PRED_CLS.has(b.pcl)) return;
  const o = SPDS.pred[k] || (SPDS.pred[k] = { n: 0, cls: {} });
  o.n++;
  if (b.skt != null) spdPush(o, "skt", +b.skt);
  if (b.pcol != null) { const c = o.cols || (o.cols = [0, 0]); c[1]++; if (+b.pcol === +b.fcol) c[0]++; return; }
  if (b.sh == null) return;
  spdPush(o, "sh", +b.sh);
  const c = o.cls[b.pcl] || (o.cls[b.pcl] = { n: 0, m: 0, mOk: 0, t: 0, sh: 0, b: 0, bOk: 0, bh: 0, bhN: 0 });
  c.n++; c.sh += Math.min(2000, Math.max(0, +b.sh) || 0);
  if (b.pt) c.t++;
  if (b.pm === 0 || b.pm === 1) { c.m++; if (b.pm === b.fm) c.mOk++; }
  if (b.pb === 0 || b.pb === 1 || b.pb === 2) { c.b = (c.b || 0) + 1; if (b.pb === b.fb) c.bOk = (c.bOk || 0) + 1; }
  if (b.bsh != null && isFinite(+b.bsh)) { c.bhN = (c.bhN || 0) + 1; c.bh = (c.bh || 0) + Math.min(2000, Math.max(0, +b.bsh)); }
};
const predSum = (o) => ({
  n: o.n, skt: [quantile(o.skt, 0.5), quantile(o.skt, 0.9)], sh: [quantile(o.sh, 0.5), quantile(o.sh, 0.9)],
  shMean: Array.isArray(o.sh) && o.sh.length ? Math.round(o.sh.reduce((a, x) => a + x, 0) / o.sh.length) : null,
  cols: o.cols ? `${o.cols[0]}/${o.cols[1]}` : undefined,
  cls: Object.fromEntries(Object.entries(o.cls || {}).map(([c, v]) => [c, { n: v.n, mRate: v.m ? Math.round((v.mOk / v.m) * 100) / 100 : null, mPred: v.m, tPred: v.t, shMean: v.n ? Math.round(v.sh / v.n) : null, bRate: v.b ? Math.round((v.bOk / v.b) * 100) / 100 : null, bPred: v.b || 0, bhMean: v.bhN ? Math.round(v.bh / v.bhN) : null }])),
});
const spdSum = (o) => { const r = {}; for (const [k, v] of Object.entries(o)) r[k] = Array.isArray(v) ? [quantile(v, 0.5), quantile(v, 0.9)] : v; return r; };
// the pill row's wait. mn = real searches that waited for the meanings row's data, mmiss = how many of them
// went on without it (the timer won), mw = ms the results waited for it [p50, p90]. Own feed field `spd.mean`.
const meanSum = () => { const o = SPDS.mean || {}; return { mn: o.mn || 0, mmiss: o.mmiss || 0, mw: [quantile(o.mw || [], 0.5), quantile(o.mw || [], 0.9)] }; };
export const meanWaited = (ms, missed) => { const o = SPDS.mean && typeof SPDS.mean === "object" ? SPDS.mean : (SPDS.mean = { mn: 0, mmiss: 0, mw: [] }); if (!Array.isArray(o.mw)) o.mw = []; o.mn = (o.mn || 0) + 1; if (missed) o.mmiss = (o.mmiss || 0) + 1; spdPush(o, "mw", ms); };
export const spdStatus = () => {
  const m = (x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, spdSum(v)]));
  return { srv: m(SPDS.srv), pg: m(SPDS.pg), ai: m(SPDS.ai || {}), pred: Object.fromEntries(Object.entries(SPDS.pred || {}).map(([k, v]) => [k, predSum(v)])), th: spdSum(SPDS.th || {}), bg: m(SPDS.bg || {}), aiw: aiwStatus(), late: SPDS.late, mean: meanSum() };
};
// One rank-speed sample: an answer's time, or a hang that ran out RANK_RUN_MS (so rankWait learns a hung model and stops
// waiting 1.6 s on every search, audit SB16). A quick failure (model down, refused) says nothing about speed: none.
export const rankSample = (ok, ms) => (ok || ms >= RANK_RUN_MS - 100 ? ms : null);
export const rankWait = (runs) => { const m = median(runs); return m != null && runs.length >= 5 && m > RANK_WAIT_MS ? 0 : RANK_WAIT_MS; };
// (SPEC.md Dictionary-like things): dictionary pages (core dictOff) are dropped from the results on every tab
// unless the search asks about the word; never folded. Status `dict`: searches that lost one, pages dropped
export const DICTN = { s: 0, n: 0 };
const dictDrop = (result, query) => {
  if (!result || !Array.isArray(result.results) || dictAsk(query)) return;
  const keep = result.results.filter((r) => !r || !dictOff(query, r.url || "", stripT(r.title || "")));
  const d = result.results.length - keep.length;
  if (!d) return;
  result.results = keep; DICTN.s++; DICTN.n += d;
};
// ("why is it called <product>": "<artist> - Why (Official Music Video)" 7th, "Why - YouTube" 9th, and
// most rows below the 4 answers were generic "what is <product>" pages). One rule for every tab (core qOnly):
// a result that shares only the question's frame ("why", "called") and none of its content words is dropped, like
// a dictionary page: it matched the wording, not the thing. Status `qa`. the second half (pages stating the
// reason moved above the others) is gone: probe m89 had it 2 wins / 6 losses against Google's order.
export const QAN = { drop: 0 };
export const qOnlyDrop = (result, query) => {
  if (!result || !Array.isArray(result.results)) return;
  const keep = result.results.filter((r) => !r || !qOnly(query, `${r.url || ""} ${stripT(r.title || "")} ${stripT(r.snippet || "")}`));
  QAN.drop += result.results.length - keep.length;
  result.results = keep;
};
// a search's results -> opens the gate its AI answer waits behind (set by the hook, opened once its ranking is done)
const RKGATE = new WeakMap();
const rkOpen = (result) => { const f = RKGATE.get(result); if (f) { RKGATE.delete(result); f(); } };
globalThis.__ctResults = async (result, query, params, hs) => {
  const t0 = Date.now();
  if (hs) MEAN_HS = hs; // degoog's own engine search, for a name's other tabs (meanSide)
  seoBusy(1); // idle work (lists, the eval) waits while any search is being answered
  // a probe or self-check search (server/16-probe.js) is not degoog in use: it never moves the
  // last-search time (installs and idle work don't wait on it) and is never recorded or personalized
  const pk = (() => { try { return probeKind(query); } catch { return ""; } })();
  try { if (!pk) searchSeen(); } catch {}
  // Never "No results found" just because engines were slow (every tab reaches this, see inline.js early): an empty result where an engine timed out or
  // errored is asked again once (engines that answered are cached, so only the slow ones run again)
  try {
    const bad = (result.engineTimings || []).some((t) => t && ((t.status && t.status !== "ok") || t.errorReason)); // an error reason with an "ok" status counts too
    // "asks again for longer": a second ask when the first retry still got nothing (not past 6 s)
    for (let i = 0; i < 2 && hs && Array.isArray(result.results) && !result.results.length && bad && Date.now() - t0 < 6000; i++) {
      const r2 = await hs({ query: meanQual(query, mtType(params), params && params.page), ...(params || {}) }); // as the engines were first asked
      if (r2 && Array.isArray(r2.results) && r2.results.length) { result.results = r2.results; if (r2.engineTimings) result.engineTimings = r2.engineTimings; }
    }
  } catch {}
  try { thWarm(result, params); } catch {} // Images thumbnails start downloading to the PC now (server/17)
  if (mtType(params) === "web" && Number((params && params.page) || 1) <= 1) { const tm = teamNow(query); if (tm) result.ctTeam = tm; }
  const fxP = fixWith(result, query, params, t0).catch(() => {}); // alongside everything below, awaited before the end
  const tm = Date.now();
  try { await meantSwap(result, query, params, hs); } catch {} // the search as meant, read from its results
  // everything that judges by the search's words judges by the meant ones (nobody writes the typed one)
  const jq = result.ctMeant ? result.ctMeant.to : query;
  try { dictDrop(result, jq); } catch {} // dictionary pages never reach any tab, box or AI input
  try { qOnlyDrop(result, jq); } catch {} // results sharing only the question's frame leave
  const tab = mtType(params); // (server/18): Videos holds only videos; an empty tab gets the next best thing
  try { mtVideosOnly(result, tab); } catch {}
  try { ccProbe(result); } catch {} // which engines' Reddit results carry a comment count (status cc.eng)
  try { if (!pk && !result.results.length) { await mtFill(result, jq, params, hs); dictDrop(result, jq); } } catch {}
  try { minusDrop(result, query); } catch {} // excluded words, before the AI answer's input and the ranking
  try { exactFold(result, query); } catch {} // what the search insists on, before the AI answer's input
  const ph = { meant: Date.now() - tm, rank: 0, widen: 0 }; // where the hook's time goes
  try { engAdd(result.engineTimings); } catch {}
  let rkp = null; try { rkp = rkPre(result); } catch {} // degoog's merge order, for server/15-rk
  try { if (googleLead(result, jq, tab)) LEAD.led++; LEAD.n++; } catch {}
  // M4: the search's meaning vector is asked alongside the reranker (cached; also what the recorder stores).
  // (rule 4: personal order from the stored profile + the words only, never timing): the personalized order
  // waits for that ask to settle (embFor's own timeout, no race), so a first load and a reload use the same vector.
  // It runs beside the reranker + widen, so it adds no wait unless the embed model is slower than both.
  const pv = {};
  let pvP = null;
  try { if (!pk && persLiveReady()) pvP = embFor([normQ(query)]).then((e) => { if (e && e[0]) pv.v = f16(e[0]); }, () => {}); } catch {}
  try {
    // the top box's model work starts as soon as the engines answered (Web page 1), in parallel with the reranker's
    // wait (hook median 0.8 s), so the page's ask finds it running or done (cached per search words). 
    // the streamed AI answer (server/11-aiw), no longer the glance facts (model-filled cards: 1 in the v278 sample; the
    // glance ask held the GPU ahead of the answer)
    try {
      const gq = String(query || "").trim();
      // the answer's ask waits until this search's reranker is done (aiwRun, at most AIW_GATE_MS): writing it on
      // the same card at that moment made the ranking 2.2x slower (PC: 116 -> 255 ms p50), the loaded 35B alone nothing
      if (gq && !gq.startsWith("!") && !aiwToolQ(gq) && mtType(params) === "web" && Number((params && params.page) || 1) <= 1 && Array.isArray(result.results) && result.results.length >= 2)
      {
        const after = new Promise((res) => RKGATE.set(result, res));
        try { aiwYield(after); } catch {} // older answers' asks step aside for this ranking
        // task 367: the results are picked again once the gate opens (ranking done), so the answer reads the ranked list
        // without what the reranker folded as off topic (Bing alone answered "steam deck battery life hours" with 10
        // pages about Steam; the page folded them, the answer was written from them)
        const top = (rs) => rs.slice(0, 6).map((r) => ({ t: stripT(r.title || ""), s: stripT(r.snippet || ""), u: r.url }));
        aiwJob({ q: gq, r: top(result.results.filter((r) => !r.ctMiss)), pick: () => top(aiUse(result.results)), after });
      }
    } catch {}
    try { mtApply(result, tab); } catch {} // channels the video engines already sent: oEmbed only fills the rest
    const main = (async () => { const a = Date.now(); try { await ctResults(result, query, params, jq); try { fillerFold(result, jq); } catch {} } finally { rkOpen(result); } const b = Date.now(); ph.rank = b - a; await widen(result, jq, params, hs); ph.widen = Date.now() - b; })();
    await Promise.all([main, chWith(result, net, CH_WAIT_MS, main)]);
    if (!result.ctFall) try { mtVideosOnly(result, tab); } catch {} // widen can bring more
    try { mtApply(result, tab); } catch {}
    try { dictDrop(result, jq); } catch {} // widen can bring more
    try { minusDrop(result, query); } catch {} // so can it here
    try { await notFold(result, query); } catch {} // "without x" folds the pages that have x (after the scores)
    try { exactFold(result, query, true); } catch {} // again after widen, with the score that keeps them out of boxes
    try { fillerFold(result, jq); } catch {} // widen can bring more; the typo answer is in by now
    try { rkAdd(result, query, params, rkp, pk); } catch {} // is the best result for the intent in the top 3, per order
    let live = null;
    if (pvP) await pvP;
    if (!pk) try { live = persLive(result, query, params, pv.v || null); } catch {}
    if (!pk) try { recSearch(result, query, params, Date.now(), live); } catch {} // Personalized results on only (Settings); nothing otherwise
  } finally {
    await fxP;
    try { await qsWith(result, query, params); } catch {} // People also ask, in hand with the results
    // v189 meantSwap searched what was meant: that is the line, whatever the typo check said
    if (result.ctMeant && result.ctFix) delete result.ctFix;
    try { thWarm(result, params); } catch {} // a typo re-search or widen brought other pictures
    speedAdd(SPEED.hook, Date.now() - t0);
    try { spdHook(result, params, pk, Date.now() - t0, ph); } catch {}
    seoBusy(-1);
  }
};

// ===== Video channels =====
// The user: related results stack "thru very specific category like same website or same channel ... pick the best
// category". Engines don't say whose channel a video is, so each YouTube result's channel comes from YouTube's public
// oEmbed answer (only the video's own address is sent, never the search), cached per video for the server's life;
// asked side by side with the reranker and waited for no longer than CH_WAIT_MS (a late answer fills the cache for
// the next look). result.results[i].ctCh = channel name -> inline.js keeps it (__ctCHW) for the page's stacking.
// 1200 -> 250 ms (the Videos hook's p50 was this wait); most channels now come with the engines' answers (18)
const CH_WAIT_MS = 250, CHC = new Lru(5000);
export const ytId = (u) => {
  try {
    const x = new URL(u), h = x.hostname.replace(/^(?:www|m|music)\./, "");
    if (h === "youtu.be") return /^\/([\w-]{11})/.exec(x.pathname)?.[1] || "";
    if (h !== "youtube.com") return "";
    const v = x.searchParams.get("v");
    if (v && /^[\w-]{11}/.test(v)) return v.slice(0, 11);
    return /^\/(?:shorts|live|embed)\/([\w-]{11})/.exec(x.pathname)?.[1] || "";
  } catch { return ""; }
};
const chOf = (id, get) => {
  if (CHC.has(id)) return Promise.resolve(CHC.get(id));
  const p = get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, { timeout: 4000, max: 50000, accept: "application/json" }).then((r) => {
    let n = "";
    try { n = r.status === 200 ? String(JSON.parse(r.text).author_name || "").trim().slice(0, 80) : ""; } catch {}
    if (r.status === 200 || r.status === 401 || r.status === 404) CHC.set(id, n); else CHC.delete(id); // gone or private: no channel, known
    return n;
  });
  CHC.set(id, p);
  return p;
};
// `also` = the rest of the results hook (rank + widen). While it still runs, waiting costs nothing, so channels
// are waited for until it ends (never less than `wait`): the Web list's per-channel stacks match a reload's far more often.
export const chWith = async (result, get = net, wait = CH_WAIT_MS, also = null) => {
  const rs = (result && Array.isArray(result.results) ? result.results.slice(0, 60) : []).filter((r) => r && !r.ctCh && ytId(r.url));
  if (!rs.length) return;
  const run = Promise.all(rs.map((r) => chOf(ytId(r.url), get).then((n) => { if (n) r.ctCh = n; }, () => {})));
  const cap = new Promise((r) => { const t = setTimeout(r, wait); if (t.unref) t.unref(); });
  await Promise.race([run, Promise.all([cap, Promise.resolve(also).catch(() => {})])]);
};

// Task 69 slice 9: the page's own ask for the channels its Videos lacked (chWith's wait ran out; page/03 vidLate):
// waited for fully (chOf's own 4 s, one more try after a failed answer), so the page restacks the way a reload
// draws it. Only video ids come in (never the search); answers fill the same cache chWith reads.
export const chFor = async (ids, get = net) => {
  const ok = [...new Set(Array.isArray(ids) ? ids : [])].filter((x) => /^[\w-]{11}$/.test(x)).slice(0, 60), out = {};
  await Promise.all(ok.map((id) => chOf(id, get).catch(() => { CHC.delete(id); return ""; }).then((n) => (n || CHC.has(id) ? n : chOf(id, get).catch(() => { CHC.delete(id); return ""; }))).then((n) => { if (n) out[id] = n; })));
  return out;
};

// ===== One engine's filler (task 372, ⚑ "how does this happen") =====
// Bing sends a page of filler for a rare word (30 adult videos, 20 trending ones, cheap flights) while the other engines
// stay on topic. An engine whose answer holds 5+ results of which none names the search (nor its corrected words),
// while other engines' results do, sent filler: the results only it sent are off-topic for everyone (ctRel -1), so
// boxes, the page's fold and the AI answer agree. Fold only: the page keeps them one tap away. Every tab.
export const fillerFold = (result, q) => {
  const rs = result && Array.isArray(result.results) ? result.results : [];
  const fx = result && result.ctFix && result.ctFix.j ? result.ctFix.j.fix || "" : "";
  const ws = relWords(String(q || "")), wf = fx ? relWords(fx) : [];
  if (!ws.length || rs.length < 6) return 0;
  const named = (r) => { const t = `${r.url || ""} ${r.title || ""} ${r.snippet || ""}`; return matchShare(ws, t) > 0 || (wf.length > 0 && matchShare(wf, t) > 0); };
  const by = new Map();
  for (const r of rs) if (r && r.ctPos) for (const e of Object.keys(r.ctPos)) { if (!by.has(e)) by.set(e, []); by.get(e).push(r); }
  if (by.size < 2) return 0;
  const hit = new Map(rs.map((r) => [r, !!r && named(r)]));
  let n = 0;
  for (const [e, xs] of by) {
    if (xs.length < 5 || xs.some((r) => hit.get(r))) continue;
    if (![...by].some(([o, ys]) => o !== e && ys.some((r) => hit.get(r)))) continue;
    for (const r of xs) if (Object.keys(r.ctPos).length === 1 && r.ctRel !== -1) { r.ctRel = -1; delete r.ctBest; n++; }
  }
  return n;
};

// ===== Thin Web results look wider =====
// A niche subtopic (a game feature asked as a question) got two off-topic Web results while the same search's Top
// stories had the right pages: the engines' web index matched the question words, not the topic. When the reranker
// finds fewer than WIDE_MIN results about the search on Web page 1, the same search is asked again in plain words
// (question words and "?" dropped) and on the news engines, side by side and no longer than WIDE_MS; their results
// the reranker scores as about the search (≥ WIDE_REL) join the list after the on-topic ones, before the off-topic
// ones (which the page folds as before). Nothing changes when Web already has enough, or nothing can be scored.
const WIDE_MIN = 3, WIDE_REL = 0.1, WIDE_MS = 2500, WIDE_MAX = 8;
const QWORD = /^(?:what|whats|what's|how|who|whom|whose|when|where|why|which|is|are|was|were|can|could|does|do|did|should|will|would|has|have)\s+/i;
export const relaxQ = (q) => {
  let s = String(q || "").trim().replace(/[?!.]+$/, "").trim();
  for (let i = 0; i < 2 && QWORD.test(s); i++) s = s.replace(QWORD, "");
  s = s.replace(/\s+/g, " ").trim();
  return s.split(" ").length >= 2 && s.toLowerCase() !== String(q || "").trim().toLowerCase() ? s : "";
};
// (task 372: a long search only Bing answered, all of it off-topic, left Web with nothing on topic, since only a search
// starting with a question word was reworded): any search whose scored results ALL failed is asked again in other
// words: its content words alone (core relWords), or, when it is nothing but those, without its last one (3+ words).
// What comes back is kept only when the reranker scores it on topic for the search as typed, as before.
export const rewordQ = (q) => {
  const t = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/\s+/g, " "), w = relWords(t);
  if (!w.length) return "";
  const s = w.join(" ");
  if (s !== t && w.length >= 2) return s;
  return w.length >= 3 ? w.slice(0, -1).join(" ") : "";
};
// on topic = above the eval's fold line (server/13 foldLine, the page's FOLD: at or below it a result is folded);
// no eval yet = every scored result counts as on topic, as the page folds none by the AI then
const aiOnTopic = (s) => { const f = foldLine(); return f == null || s > f; };
// what an AI answer may read (task 367): a result the page folds as not about the search (scored at or below the fold
// line, or lacking what the search insists on) never reaches the model, the first answer, a follow-up's search and the chat
// app's search alike. Bing answers some 4+ word searches with pages about one word only ("snake plant repotting tips" ->
// snake games, the same for a plain browser from this address); the reranker scores those ~0. Unscored results stay.
export const aiUse = (rs) => (Array.isArray(rs) ? rs : []).filter((r) => r && !r.ctMiss && !(typeof r.ctRel === "number" && !aiOnTopic(r.ctRel)));
export const widen = async (result, query, params, hs, rank = rankPart) => {
  const type = mtType(params);
  if (!hs || !result || !result.ctAi || type !== "web" || Number((params && params.page) || 1) > 1 || !Array.isArray(result.results)) return;
  const q = String(query || "").trim().slice(0, 300);
  if (!q || q.startsWith("!")) return;
  const on = result.results.filter((r) => r && typeof r.ctRel === "number" && aiOnTopic(r.ctRel));
  if (on.length >= WIDE_MIN) return;
  const all = !on.length && result.results.some((r) => r && typeof r.ctRel === "number");
  const rq = relaxQ(q) || (all ? rewordQ(q) : "");
  const asks = [hs({ query: q, ...(params || {}), type: "news", searchType: "news", page: 1 })];
  if (rq) asks.push(hs({ query: rq, ...(params || {}), type: "web", searchType: "web", page: 1 }));
  const cap = new Promise((r) => { const t = setTimeout(() => r(null), WIDE_MS); if (t.unref) t.unref(); });
  const got = await Promise.all(asks.map((p) => Promise.race([Promise.resolve(p).catch(() => null), cap])));
  const seen = new Set(result.results.map((r) => r && r.url)), extra = [];
  for (const g of got) for (const x of (g && Array.isArray(g.results) ? g.results : [])) {
    if (!x || !/^https?:\/\//.test(x.url || "") || seen.has(x.url) || extra.length >= WIDE_MAX * 2) continue;
    seen.add(x.url);
    const { ctRel, ctBest, ...rest } = x; // its own search's scores were for other words
    extra.push(rest);
  }
  if (!extra.length) return;
  const tmp = { results: extra };
  await rank(tmp, q, extra, "web");
  if (!tmp.ctAi) return; // not scored: no way to know they're about the search
  const keep = extra.filter((r) => typeof r.ctRel === "number" && r.ctRel >= WIDE_REL).sort((a, b) => b.ctRel - a.ctRel).slice(0, WIDE_MAX);
  if (!keep.length) return;
  for (const r of keep) r.ctWide = 1;
  const off = result.results.filter((r) => !on.includes(r));
  result.results = [...on, ...keep, ...off];
};

// ===== Google's order leads =====
// The user wants Google's big-data ranking, not degoog's vote count: Google (Startpage) found the right explainer
// first while degoog's merge (+5 for each extra engine that has a result) let pages two engines agreed on outrank it.
// With the merge's own per-engine positions (ctPos, patched in by inline.js) every result Google ranked comes first in
// Google's order; the other engines' results only fill in after them, in degoog's order. Pictures stay first as degoog
// has them, and a search Google didn't answer keeps degoog's order (both without site rules since task 88). The answer AI folds off-topic results (page relPass);
// the reranker's score moves nothing (relLead removed by task 152: probe m89, 11 wins vs 15 losses on fixed labels).
const GOOGLE = /startpage|google/i;
const LEAD = { n: 0, led: 0 };
// a search that is a site's name gets that site first (navLead): Alex's screenshot
// "something borrowed blooms" had 2 reddit threads above the brand's own site, and the ranking check (rk.nav, 2026-12-07)
// had the named site in Startpage's top 3 on 5 of 13 such searches, Bing's on 12 of 13. Only when some engine (any)
// has that site in its own top 3, so a look-alike name deep in the list never jumps up; pictures stay first. Its first result moves; the rest of the order is unchanged.
// v300-v305 added more terms (agreement, anti-SEO list, social, stale text, Prefer/Lower, forum-by-intent, reranker);
// (Alex 2026-12-11 "rework this thing entirely") replayed each alone on test/replay.js (14 searches
// incl. every ranking complaint) and read feed rk (info dgSp 652/1590 vs Google 665/1590 = no gain; nav dgSp
// 62/84 vs 56/84 = gain). The named-site lift clearly helped (12/14 vs Google's 8/14); agreement (4/14), forum (9/14,
// wrong on opinion searches), social and stale text (rows where they fire: no gain) and Prefer/Lower (Alex's plan) are
// deleted. Kept although the replay can't judge them (Alex 06:55 UTC: anti-SEO "never be dropped"; a push the replay
// never exercises is no proof): anti-SEO (public lists, sites auto-Lowered from your searches, this page's own signs:
// copies, stale "best 20XX" lists, the model's mass-produced verdict), applied ONCE here.
// Order = Google's own positions; results Google didn't rank follow in degoog's merge order WITHOUT site rules
// (ctBase, the score before your stored Prefer/Lower: those are kept in degoog's list but no longer applied).
// Hide is degoog's own filter. Pictures stay first. ONE place decides order: here; the page never reorders.
// (a flagged "how to use <tool> <school>" search: the school's own page about the tool sat under forum threads
// and other schools' pages): a search word that names a result's own site (a host label: "cmu" -> cmu.edu) scopes the
// search to that site when the rest of the search's topic words (4+ letters, question frame dropped) are all in that
// result's title or address. Those results (up to SCOPE_MAX, their order kept) lead; a word that names a site whose
// page lacks the topic ("apple pie" -> apple.com) or a search with no other topic word moves nothing.
export const LEADW = { nav: 12, seo: 8, scope: 1000 };
const SCOPE_MAX = 3;
// (Alex 2026-12-27: "wiki is good, needs natural lagnauge, also extended to things not just wiki possibly"):
// a source named in plain words, anywhere and however it is said ("wiki page for X", "X on wikipedia", "the reddit
// thread about X", "X youtube video", "what does mayo clinic say about X"), counts like task 232's site word. A word
// (or two side by side: "mayo clinic" -> mayoclinic.org) is a source only when it is a result's own site name (a host
// label; the engines bear it out), or "wiki"/"wikipedia" (Wikipedia's own search bears those out: wikiNamed). The words
// that say "source" around it (on, from, the, thread, video, page, says, about...) leave the search with it: what is
// left is the thing. Never when the source is the thing itself ("reddit stock", "youtube premium price", "how does
// wikipedia work"): a result off that site whose title says the source word next to its neighbour in the search
// ("Reddit stock", "How Wikipedia works") shows the search is about the site, and Google's order stays. "wiki" = the
// wiki Google ranks highest (a game's own fan wiki may be it), "wikipedia" = always Wikipedia.
const SRC_SPAN = new Set("the a an on from at in via per by according to about for of what does do did say says said think thinks s thread threads post posts video videos clip clips page pages article articles entry channel".split(" "));
const SRC_ART = new Set(["a", "an", "the"]);
const srcToks = (t) => String(t || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const hostLabels = (r) => leadHost(r).split(".").slice(0, -1).filter((l) => l !== "www");
export const isWikiResult = (r) => {
  const h = leadHost(r); if (!h) return false;
  const L = h.split(".");
  if (L[L.length - 1] === "wiki" || L.slice(0, -1).some((l) => /^(wiki|wikipedia|fandom|wikia)$/.test(l))) return true;
  try { return /^\/wiki\//.test(new URL(r.url).pathname); } catch { return false; }
};
export const sourceOf = (rs, q) => {
  const s = String(q || "");
  if (/(?:^|\s)site:/i.test(s)) return [];
  const t = srcToks(s);
  if (t.length < 2) return [];
  const live = (rs || []).filter((r) => r && !r.visual && r.url);
  const out = [];
  for (let i = 0; i < t.length; i++) for (const n of [1, 2]) {
    if (i + n > t.length) continue;
    const name = t.slice(i, i + n).join("");
    if (name.length < 3 || (n === 2 && t.slice(i, i + 2).some((w) => SRC_SPAN.has(w)))) continue;
    const wiki = n === 1 && (name === "wiki" || name === "wikipedia");
    const on = name === "wiki" ? isWikiResult : name === "wikipedia" ? (r) => hostLabels(r).includes("wikipedia") : (r) => hostLabels(r).includes(name);
    if (!wiki && !live.some(on)) continue;
    // the source span: the name and the source-saying words on either side of it
    let a = i, b = i + n;
    while (a > 0 && SRC_SPAN.has(t[a - 1])) a--;
    while (b < t.length && SRC_SPAN.has(t[b])) b++;
    const rest = [...t.slice(0, a), ...t.slice(b)];
    const words = rest.join(" ");
    const topic = relWords(words).filter((w) => /\p{L}/u.test(w) && w !== name);
    if (!topic.length) continue;
    // the thing itself: an off-site title says the name beside its neighbour in the search (articles skipped)
    const q2 = t.filter((w) => !SRC_ART.has(w)), at = q2.indexOf(t[i]);
    const prev = at > 0 ? q2[at - 1] : "", next = q2[at + n] || "";
    const pl = (x, y) => x === y || x === `${y}s` || y === `${x}s`;
    const self = live.slice(0, 10).filter((r) => !on(r) && !(wiki && isWikiResult(r))).some((r) => {
      const tt = srcToks(r.title).filter((w) => !SRC_ART.has(w));
      for (let k = 0; k + n <= tt.length; k++) if (tt.slice(k, k + n).join("") === name && ((next && tt[k + n] && pl(tt[k + n], next)) || (prev && k > 0 && pl(tt[k - 1], prev)))) return true;
      return false;
    });
    if (self) continue;
    out.push({ name, on, words, topic, wiki });
  }
  return out;
};
export const scopeHits = (rs, q) => {
  const toks = (t) => new Set(srcToks(t));
  const out = new Set();
  for (const c of sourceOf(rs, q)) {
    let on = c.on;
    // "wiki": only the wiki Google ranks highest (its best-placed wiki result's site)
    if (c.name === "wiki") {
      const ws = rs.map((r, i) => ({ r, i, g: gPos(r) })).filter((x) => x.r && !x.r.visual && isWikiResult(x.r)).sort((a, b) => (a.g ?? 1e9) - (b.g ?? 1e9) || a.i - b.i);
      if (!ws.length) continue;
      const h = leadHost(ws[0].r);
      on = (r) => leadHost(r) === h;
    }
    rs.forEach((r, i) => {
      if (!r || r.visual || !on(r)) return;
      const labels = hostLabels(r);
      const topic = c.topic.filter((w) => w.length >= 4 && !labels.includes(w));
      if (!topic.length) return;
      let path = ""; try { path = decodeURIComponent(new URL(r.url).pathname); } catch {}
      // spacing and case inside a term never matter ("SPF 50" is "spf50"): adjacent tokens also count joined
      const withJoined = (t) => { const a = [...toks(t)], l = srcToks(t); for (let k = 0; k + 1 < l.length; k++) a.push(l[k] + l[k + 1]); return new Set(a); };
      const has = (set, w) => set.has(w) || set.has(`${w}s`) || (w.endsWith("s") && set.has(w.slice(0, -1)));
      const have = new Set([...withJoined(r.title), ...withJoined(path)]);
      const inTitle = topic.filter((w) => has(have, w));
      if (inTitle.length === topic.length) { out.add(i); return; }
      // the snippet may supply what the title lacks when the title already has half the topic words
      if (inTitle.length * 2 >= topic.length) { const sn = withJoined(r.snippet || r.description); if (topic.every((w) => has(have, w) || has(sn, w))) out.add(i); }
    });
  }
  return [...out].sort((a, b) => a - b);
};
// Search intent from the words alone (rk per intent reads result.ctIntent; it moves nothing)
const I_OPIN = /\b(best|top \d+|worst|better|review|reviews|versus|alternatives?|recommend(ed|ations?)?|compare|comparison|reddit|forums?|discussion|opinions?|worth it|any good|should i|anyone|experiences?|thoughts on|tips|ideas|advice)\b/;
// "vs" alone is not an opinion search ("word vs wrod" is a spelling question): it needs an opinion word, or two things of
// a kind people compare (both sides carry a digit/model number, or both are a known product kind)
const I_VS = /\s(vs\.?|v)\s/;
const vsOpinion = (s) => {
  const [a, b] = s.split(/\s+(?:vs\.?|v)\s+/);
  if (b == null) return false;
  const kind = /\d|\b(phones?|laptops?|cameras?|cars?|consoles?|xbox|iphone|android|macs?|pcs?|windows|linux|gpus?|cpus?|tvs?|headphones|keyboards?|monitors?|frameworks?|languages?|react|vue|python|java|javascript|rust|golang|node|bun|deno)\b/;
  return kind.test(a) && kind.test(b);
};
const I_HOW = /^(how (to|do|can|should|does)|ways to|steps to)\b|\b(fix|error|install|set ?up|tutorial|not working|troubleshoot|configure|command|crash(es|ing)?)\b/;
const I_BUY = /\b(buy|price|prices|cheap|cheapest|deals?|discount|coupon|for sale|shop|order online)\b/;
const I_FACT = /^(what|who|whom|when|where|which|why|is|are|was|were|does|did|do|can|define|meaning of|definition of|how (many|much|old|tall|long|far|big))\b|\b(meaning|definition|population|capital of|born|age of|height of|net worth)\b/;
export const queryIntent = (q, nav = false) => {
  const s = String(q || "").toLowerCase().trim();
  if (nav) return "nav";
  if (I_OPIN.test(s) || (I_VS.test(s) && vsOpinion(s))) return "opinion";
  if (I_HOW.test(s)) return "howto";
  if (I_BUY.test(s)) return "product";
  if (I_FACT.test(s)) return "fact";
  return "other";
};
const leadHost = (r) => { try { return new URL(r.url).hostname.toLowerCase().replace(/^(www|m)\./, ""); } catch { return ""; } };
const engPos = (r) => (r.ctPos ? Object.entries(r.ctPos).filter(([k, v]) => typeof v === "number" && !/image|news|video/i.test(k)).map(([, v]) => v) : []);
// "www.easeus.com" -> "easeus", "bbc.co.uk" -> "bbc"
const siteName = (h) => { const L = h.split("."); return String(L[L.length > 2 && L[L.length - 2].length <= 3 ? L.length - 3 : L.length - 2] || "").replace(/-/g, ""); };
export const leadScore = (rs, q = "", tab = "web") => {
  const nav = q ? navName(q) : "";
  const named = (h) => !!nav && h.split(".").slice(0, -1).filter((l) => l !== "www").some((l) => navDist(nav, l) <= 1);
  const gs = rs.map(gPos), maxG = Math.max(-1, ...gs.filter((g) => g != null));
  // The named site: some engine (any) has it in its own top 3, so a look-alike deep in the list never jumps
  let navSite = "", navP = 3;
  if (nav) rs.forEach((r) => { const h = leadHost(r); if (h && !r.visual && named(h)) for (const p of engPos(r)) if (p < navP) { navP = p; navSite = h; } });
  // Not ranked by Google: degoog's merge order without your stored site rules (ctBase), then the merge order itself
  const base = (r) => (typeof r.ctBase === "number" ? r.ctBase : typeof r.score === "number" ? r.score : 0);
  const rest = rs.map((r, i) => i).filter((i) => gs[i] == null);
  if (rest.some((i) => typeof rs[i].ctBase === "number" && typeof rs[i].score === "number" && rs[i].ctBase !== rs[i].score)) rest.sort((a, b) => base(rs[b]) - base(rs[a]) || a - b);
  const fill = new Map(rest.map((i, k) => [i, maxG + 1 + k]));
  const intent = queryIntent(q, !!navSite);
  // Anti-SEO, once, here (the page no longer moves anything): a listed site always; with "Lower SEO junk automatically"
  // on, a site auto-Lowered from your searches and this page's own signs (core seoSigns, as the page used to judge them)
  let sig = {}, auto = new Set();
  if (SEO_ON) {
    try { sig = seoSigns(rs.filter((r) => !r.visual).map((r) => ({ url: r.url, title: r.title || "", snippet: r.snippet || r.description || "", mass: !!r.ctSeo })), null).urls; } catch {}
    try { auto = new Set(autoList()); } catch {}
  }
  // a sign lowers that result only, never its site's other results; a list never lowers the site the search
  // names ("easeus", "wondershare filmora"); a year the search asks for is not a stale list
  const words = new Set([...String(q || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4), nav]);
  const years = String(q || "").match(/\b20\d\d\b/g) || [];
  const seoOf = (r) => {
    if (r.visual) return false;
    const h = leadHost(r), d = regDomain(h, null);
    const listed = !words.has(siteName(h)) && seoListed(r.url, tab === "images");
    const signs = (sig[r.url] || []).filter((w) => !(w === "stale" && years.some((y) => String(r.title).includes(y))));
    return listed || auto.has(d) || auto.has(h) || signs.length > 0;
  };
  const ks = rs.map((r, i) => ({ r, i, e: gs[i] != null ? gs[i] : fill.get(i), g: gs[i], why: [], nav: false, intent, listed: false }));
  for (const x of ks) if (seoOf(x.r)) { x.e += LEADW.seo; x.listed = true; x.why.push("seo"); }
  // Only the named site's best-placed result moves up; the rest of the order is unchanged
  const nx = navSite ? ks.filter((x) => !x.r.visual && !x.listed && leadHost(x.r) === navSite).sort((a, b) => a.e - b.e || a.i - b.i)[0] : null;
  if (nx) { nx.e -= LEADW.nav; nx.nav = true; nx.why.push("nav"); }
  // the article a search names Wikipedia for (wikiNamed: checked by its title or the redirect it matched) leads
  for (const x of ks) if (x.r.ctNamed && !x.listed) { x.e -= LEADW.scope; x.why.push("named"); }
  // a site the search is scoped to by one of its words leads with its on-topic pages (never on a site search)
  if (!navSite) {
    const sc = new Set(scopeHits(rs, q));
    ks.filter((x) => sc.has(x.i) && !x.listed).sort((a, b) => a.e - b.e || a.i - b.i).slice(0, SCOPE_MAX).forEach((x) => { x.e -= LEADW.scope; x.why.push("scope"); });
  }
  if (!/^(images?|videos?)$/i.test(tab)) vsLift(ks, q);
  return ks;
};
// (Alex, "macbook air m3 vs dell xps 13 price and weight": the top 8 were all Apple and store pages, no Dell page
// and no comparison page): an X-vs-Y search whose top VS_TOP results never name one side gets that side in. The best
// placed result further down that names it (a page naming every side first: the comparison) takes place VS_AT; nothing is
// fetched, nothing leaves, an SEO-lowered result never moves, and a search whose top already names every side is untouched.
// A side = the words next to "vs" (up to 4, cut at a joining word: "dell xps 13 price and weight" -> dell xps 13); a
// result names it when its title, snippet or address has 2 in 3 of them (spacing and plurals ignored: "XPS13").
const VS_TOP = 8, VS_AT = 3, VS_N = 4;
const VS_SPLIT = /\s+(?:vs\.?|versus|v\.?)\s+/i;
const VS_STOP = new Set("a an the and or with for of in on to at by from is are was which what who should i my your me better best worse which's vs versus v compared comparison compare review reviews".split(" "));
export const vsSides = (q) => {
  const parts = String(q || "").toLowerCase().split(VS_SPLIT);
  if (parts.length < 2) return [];
  const sides = parts.map((p, k) => {
    const t = srcToks(p);
    const out = [];
    if (k === 0) { for (let i = t.length - 1; i >= 0 && out.length < VS_N; i--) { if (VS_STOP.has(t[i])) { if (out.length) break; continue; } out.unshift(t[i]); } }
    else { for (let i = 0; i < t.length && out.length < VS_N; i++) { if (VS_STOP.has(t[i])) { if (out.length) break; continue; } out.push(t[i]); } }
    return out;
  });
  if (sides.some((s) => !s.length || !s.some((w) => /\p{L}/u.test(w)))) return [];
  const key = (s) => s.join(" ");
  return new Set(sides.map(key)).size === sides.length ? sides : [];
};
const vsBag = (r) => {
  let path = ""; try { const u = new URL(r.url); path = `${u.hostname} ${decodeURIComponent(u.pathname)}`; } catch {}
  const bag = new Set();
  for (const t of [r.title, r.snippet || r.description, path]) {
    const l = srcToks(t);
    l.forEach((w, k) => { bag.add(w); if (k + 1 < l.length) bag.add(w + l[k + 1]); });
  }
  return bag;
};
export const vsNames = (r, side, bag = vsBag(r)) => {
  const has = (w) => bag.has(w) || bag.has(`${w}s`) || (w.endsWith("s") && bag.has(w.slice(0, -1))) || [...bag].some((b) => b.length > w.length && b.startsWith(w) && /^\d/.test(b.slice(w.length)));
  const n = side.filter(has).length;
  return n * 3 >= side.length * 2;
};
export const vsLift = (ks, q) => {
  const sides = vsSides(q);
  if (!sides.length) return 0;
  const bags = new Map();
  const names = (x, s) => { if (!bags.has(x)) bags.set(x, vsBag(x.r)); return vsNames(x.r, s, bags.get(x)); };
  let moved = 0;
  for (let k = 0; k < sides.length; k++) {
    const order = ks.filter((x) => !x.r.visual && x.r.url).sort((a, b) => a.e - b.e || a.i - b.i);
    if (order.length <= VS_TOP) return moved;
    const top = order.slice(0, VS_TOP);
    const miss = sides.find((s) => !top.some((x) => names(x, s)));
    if (!miss) return moved;
    const cands = order.slice(VS_TOP).filter((x) => !x.listed && names(x, miss));
    if (!cands.length) return moved;
    const both = cands.find((x) => sides.every((s) => names(x, s)));
    const pick = both || cands[0];
    const at = order[VS_AT - 1];
    pick.e = at.e - 0.001; // just above the result now in place VS_AT (ties keep merge order: below the one before)
    if (order[VS_AT - 2] && order[VS_AT - 2].e >= pick.e) pick.e = (order[VS_AT - 2].e + at.e) / 2;
    pick.why.push("vs");
    moved++;
  }
  return moved;
};
export const googleLead = (result, q = "", tab = "web") => {
  const rs = result && result.results;
  if (!Array.isArray(rs) || rs.length < 2) return false;
  const ks = leadScore(rs, q, tab);
  result.ctIntent = ks[0].intent; // per-search intent (rk per intent reads it; never the words)
  ks.sort((a, b) => Number(!!b.r.visual) - Number(!!a.r.visual) || a.e - b.e || a.i - b.i);
  const before = rs.map((r) => r.url).join("\n");
  result.results = ks.map((x) => { x.r.ctWhy = x.why.length ? x.why.join(",") : undefined; x.r.ctE = x.e; return x.r; });
  const after = result.results.map((r) => r.url).join("\n");
  if (ks.some((x) => x.nav) && after !== before) NAVL.n++;
  if (after !== before) SEOL.moved += ks.filter((x) => x.listed).length;
  return ks.some((x) => x.g != null);
};
export const NAVL = { n: 0 };
export const leadStatus = () => (LEAD.n ? `${LEAD.led}/${LEAD.n}` : "");

// ===== Engine health from your own searches =====
// Which engines actually answered each search, from degoog's own engineTimings ({name, time, resultCount, status,
// errorReason}): no extra requests and nothing about the searches themselves. Kept per engine over its last 50 answers,
// shown on /status as eng: {name: {n, empty, ms, why}} so a dropped engine (Startpage blocked through WARP, a
// captcha, a timeout) is visible from the status feed instead of silently leaving one engine's results.
const ENG = new Map(); // name -> [{ok, ms, why}], newest last
const engFailing = () => [...ENG].filter(([, a]) => a.length && !a[a.length - 1].ok).map(([n]) => n).sort().join(",");
const engAdd = (timings) => {
  if (!Array.isArray(timings) || !timings.length) return;
  const before = engFailing();
  for (const t of timings) {
    if (!t || !t.name) continue;
    const why = t.errorReason || (t.status && t.status !== "ok" ? String(t.status) : "");
    const a = ENG.get(t.name) || [];
    a.push({ ok: !why && +t.resultCount > 0, ms: +t.time || 0, why: String(why).slice(0, 80) });
    if (a.length > 50) a.shift();
    ENG.set(t.name, a);
  }
  // An engine starting or stopping to answer is news: the status feed gets it now, not at the next 6-hourly post
  if (engFailing() !== before) globalThis.__ctStatusSoon?.();
};
// kept with the saved counters (server/16 ctrSnap), so the last 50 answers survive an install (a release every
// ~10 min had kept n at a handful: "always empty" could never be confirmed)
export const engSnap = () => Object.fromEntries(ENG);
export const engPut = (j) => {
  if (!j || typeof j !== "object") return;
  for (const [n, a] of Object.entries(j)) if (Array.isArray(a) && !ENG.has(n)) ENG.set(String(n).slice(0, 80), a.filter((x) => x && typeof x === "object").slice(-50).map((x) => ({ ok: !!x.ok, ms: +x.ms || 0, why: String(x.why || "").slice(0, 80) })));
};
export const engStatus = () => Object.fromEntries([...ENG].sort().map(([n, a]) => [n, {
  n: a.length,
  empty: a.filter((x) => !x.ok).length,
  ms: median(a.filter((x) => x.ok).map((x) => x.ms)),
  // the wait each engine costs a search, timeouts and empty answers included (ms above is answers only)
  p90: Math.round(quantile(a.map((x) => x.ms), 0.9) || 0),
  ...(a.findLast((x) => x.why) ? { why: a.findLast((x) => x.why).why } : {}),
}]));
const ctResults = async (result, query, params, judge = query) => {
  try { return await ctResults0(result, query, params, judge); } finally {
    try { const q = String(query || "").trim().slice(0, 300), kn = kpQuery(q); kpbOpen([kn && kn.toLowerCase(), q.toLowerCase()]); } catch {}
  }
};
// (d) ⚑ "a site:wikipedia.org search showed zero Wikipedia results, all travel sites": degoog hands the
// words to every engine as they are; engines that ignore the operator answer the rest of the words, so their pages
// filled the list. The operator is honored here, after the engines: only the named site's pages (and its subdomains)
// stay. For Wikipedia (its own engine reads "site:" as words and finds nothing) the article search is asked
// directly (the API the knowledge panel already uses), so a Wikipedia site search always has Wikipedia's articles.
// Nothing on the site from anywhere: the results stay as they were (an empty page helps no one). Status `site`.
export const SITEQ = { s: 0, kept: 0, wiki: 0, none: 0, named: 0 };
export const siteOf = (q) => { const m = /(?:^|\s)site:(\S+)/i.exec(String(q || "")); return m ? m[1].toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "").replace(/^\*\./, "") : ""; };
export const onSite = (url, d) => { try { const h = new URL(url).hostname.toLowerCase().replace(/^www\./, ""); return h === d || h.endsWith(`.${d}`); } catch { return false; } };
export const wikiSearch = async (words, page = 1, ask = net, timeout = 4000) => {
  const r = await ask(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(words)}&format=json&srlimit=15&sroffset=${(Math.max(1, page) - 1) * 15}&srprop=snippet%7Credirecttitle&utf8=1`, { timeout, max: 400000, accept: "application/json", headers: WD_UA });
  let j = null; try { j = JSON.parse(r.text || "null"); } catch {}
  const it = j && j.query && Array.isArray(j.query.search) ? j.query.search : [];
  return it.map((x) => ({ title: String(x.title || ""), url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(x.title || "").replace(/ /g, "_"))}`, snippet: String(x.snippet || "").replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").trim(), source: "Wikipedia", ...(x.redirecttitle ? { also: String(x.redirecttitle) } : {}) })).filter((x) => x.title);
};
export const siteOnly = async (result, q, params, ask = net) => {
  const d = siteOf(q);
  if (!d || !result || !Array.isArray(result.results)) return false;
  SITEQ.s++;
  const words = String(q).replace(/(?:^|\s)site:\S+/ig, " ").replace(/\s+/g, " ").trim();
  let keep = result.results.filter((r) => r && onSite(r.url, d));
  if (/(^|\.)wikipedia\.org$/.test(d) && words && keep.length < 10) {
    const w = await wikiSearch(words, Number((params && params.page) || 1), ask).catch(() => []);
    const have = new Set(keep.map((r) => String(r.url).replace(/^https?:\/\/(www\.|en\.m\.)?/, "")));
    const add = w.filter((x) => !have.has(x.url.replace(/^https?:\/\//, "")));
    if (add.length) SITEQ.wiki++;
    keep = keep.concat(add.map((x, i) => ({ ...x, score: (keep.length ? Math.min(...keep.map((r) => +r.score || 0)) : 1) - (i + 1) * 1e-3 })));
  }
  if (!keep.length) { SITEQ.none++; return false; }
  SITEQ.kept++;
  result.results = keep;
  return true;
};
// ("wiki should show up when i say wiki"): a search that names Wikipedia by a word ("<thing>
// wiki", "<thing> wikipedia"; any wording, sourceOf) wants the article, whose title may be another name for the same thing
// (the article under its main name, the searched name only a redirect to it: the engines' titles and the reranker
// never see that the two are one). Wikipedia's own search follows its redirects and says which one it matched
// (redirecttitle), so its article is the one whose title OR matched redirect carries every topic word of the search
// (the site word left out; a plural matches its singular). That article leads (ctNamed -> leadScore); it is added when
// the engines didn't bring it, or the engines' copy of it is moved up. Web, page 1; a slow Wikipedia never holds the
// results past WIKI_WAIT. Status `site.named`.
const WIKI_WAIT = 1500;
const wikiHit = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)));
const wikiKey = (u) => { try { const x = new URL(u); if (!/^en\.(?:m\.)?wikipedia\.org$/.test(x.hostname.replace(/^www\./, ""))) return ""; const m = /^\/wiki\/([^/?#]+)$/.exec(decodeURIComponent(x.pathname)); return m ? m[1].replace(/_/g, " ").toLowerCase() : ""; } catch { return ""; } };
export const wikiNamed = async (result, q, params, ask = net) => {
  if (!result || !Array.isArray(result.results) || Number((params && params.page) || 1) > 1) return false;
  // named in plain words anywhere (sourceOf: the source-saying words leave, never when Wikipedia is the
  // thing itself); "wiki" asks Wikipedia only when Google ranks no other wiki above it
  const cs = sourceOf(result.results, q), c = cs.find((x) => x.name === "wikipedia") || cs.find((x) => x.name === "wiki");
  if (!c) return false;
  if (c.name === "wiki") { const w = result.results.map((r, i) => ({ r, i, g: gPos(r) })).filter((x) => x.r && !x.r.visual && isWikiResult(x.r)).sort((a, b) => (a.g ?? 1e9) - (b.g ?? 1e9) || a.i - b.i)[0]; if (w && !/(^|\.)wikipedia\.org$/.test(leadHost(w.r))) return false; }
  const words = c.words, topic = c.topic;
  const named = (t) => { const ws = String(t || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean); return topic.every((w) => ws.some((x) => wikiHit(w, x))); };
  const hits = await wikiSearch(words, 1, ask, WIKI_WAIT).catch(() => []);
  const art = hits.slice(0, 3).find((x) => named(x.title) || named(x.also));
  if (!art) return false;
  const k = art.title.toLowerCase();
  const own = result.results.find((r) => r && wikiKey(r.url) === k);
  if (own) own.ctNamed = 1;
  else { const { also, ...a } = art; result.results.unshift({ ...a, ctNamed: 1, score: Math.max(1, ...result.results.map((r) => +(r && r.score) || 0)) + 1 }); }
  SITEQ.named++;
  return true;
};
// (RESEARCH.md exam 'left out words': "headphones -bluetooth" showed "Best Bluetooth headphones" first):
// an excluded word or phrase as typed (core minusOf: "-word", -"a phrase"; code like "--onto" is not one) is honored
// here, on every tab, before the AI answer's input and again after widen: a result naming it in its title, address
// or snippet leaves. Nothing would be left: all stay (an empty page helps no one). Status `minus`.
export const MINUSQ = { s: 0, n: 0, all: 0 };
const minusToks = (t) => String(t || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// a text naming an excluded word (or its plural: -car drops "cars", not "cartoon") or the phrase, word for word
const minusIn = (terms, text) => {
  const toks = minusToks(text), at = (i, w) => toks[i] === w || toks[i] === `${w}s` || toks[i] === `${w}es`;
  return terms.some((t) => toks.some((_, i) => t.every((w, j) => at(i + j, w))));
};
export const minusDrop = (result, q) => {
  const terms = minusOf(q);
  if (!terms.length || !result || !Array.isArray(result.results) || !result.results.length) return 0;
  const keep = result.results.filter((r) => !r || !minusIn(terms, `${r.url || ""} ${stripT(r.title || "")} ${stripT(r.snippet || "")}`));
  const d = result.results.length - keep.length;
  if (!d) return 0;
  if (!keep.length) { MINUSQ.all++; return 0; }
  MINUSQ.s++; MINUSQ.n += d; result.results = keep;
  return d;
};
// (exam rows 28-33: "headphones without bluetooth", "pasta sauce no tomato", "running shoes not nike"): the
// same leaving out, said in words. Read from the search's shape, and only where it clearly leaves something out: the
// marker (without, no, not, w/o) follows what is searched for (a content word right before it, the search not a
// question or a sentence: "how to live without sugar", "why does it not start" and "no country for old men" leave
// nothing out), and what follows is a thing, not a state ("printer not working"). Up to 2 words each, to the next
// marker. Naming it is no proof (a "sugar-free" page is a right one): notFold below asks the reranker what the page
// says about it, against the search as typed, which also guards phrases like "file not found". rest = the search
// without the left-out parts.
const NOT_MARK = new Set(["without", "no", "not", "w/o"]);
const NOT_FRAME = new Set("how why what whats who whos where when which whom whose can could should would will shall is are was were do does did am to i im ive my we you your if please".split(" "));
const NOT_FN = new Set("a an the and or of for in on at by to with from it its is are was were be been am do does did can could will would should must may might have has had i you we they he she this that these those there here so but if then than as just also very really".split(" "));
const notTok = (t) => String(t || "").toLowerCase().split(/\s+/).map((w) => (w === "w/o" ? w : w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))).filter(Boolean);
const NOT_PART = new Set("found broken taken given shown known written built sent lost done gone made seen set run shut bought held kept left put read sold told thrown stuck frozen hidden chosen driven fallen forgotten stolen torn worn begun".split(" "));
const notState = (w, mark) => (w.length > 5 && /ing$/.test(w)) || (w.length > 4 && /ed$/.test(w)) || (mark === "not" && (/^[a-z]{3,}ing$/.test(w) || /^[a-z]{3,}ed$/.test(w) || NOT_PART.has(w))); // after "not" a verb form is a state ("file not found")
export const notOf = (q) => {
  const t = notTok(qPlus(q));
  if (t.length < 3 || NOT_FRAME.has(t[0])) return { terms: [], rest: "" };
  const terms = [], gone = new Set();
  for (let i = 1; i < t.length; i++) {
    if (!NOT_MARK.has(t[i]) || NOT_FN.has(t[i - 1]) || NOT_MARK.has(t[i - 1])) continue; // a term before it is fine: "no eggs no dairy"
    const x = [];
    for (let j = i + 1; j < t.length && x.length < 2 && !NOT_MARK.has(t[j]) && /^[\p{L}\p{N}][\p{L}\p{N}-]*$/u.test(t[j]) && !(x.length && NOT_FN.has(t[j])); j++) x.push(t[j]);
    if (!x.length || NOT_FN.has(x[0]) || notState(x[0], t[i])) continue;
    terms.push(minusToks(x.join(" ")));
    for (let j = i; j <= i + x.length; j++) gone.add(j);
  }
  const rest = t.filter((_, i) => !gone.has(i)).join(" ");
  return terms.length && minusToks(rest).length ? { terms, rest } : { terms: [], rest: "" };
};
// a text naming a left-out thing: its word, plural or singular, also inside a compound ("egg-free", "non-touch")
export const notHit = (terms, text) => {
  if (!terms || !terms.length) return false;
  const toks = minusToks(text), base = (w) => (w.length > 4 && w.endsWith("es") && !w.endsWith("oes") ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
  const same = (a, b) => a === b || base(a) === base(b) || a === `${b}es` || b === `${a}es` || base(a) === b || a === base(b);
  return terms.some((x) => toks.some((_, i) => x.every((w, j) => toks[i + j] != null && same(toks[i + j], w))));
};
// the same in words ("headphones without bluetooth", notOf above). Naming the thing proves nothing (a
// "sugar-free" page is a right one), so each result naming it (notHit) is scored by the reranker twice: against
// the search as typed and against it with the thing wanted ("headphones bluetooth"). A page that fits the second
// clearly better (NOT_MARGIN) says it has the thing: its score becomes -1, which every tab, box and the page's fold
// read as "not about the search" (page/02 aiAbout): folded into the row at the bottom, never removed. No reranker =
// nothing changes. Status `not`: s searches read, n results folded, ask results judged, miss reranker not there.
export const NOTQ = { s: 0, n: 0, ask: 0, miss: 0 };
const NOT_MARGIN = 0.1, NOT_MAX = 20;
export const notFold = async (result, q) => {
  const { terms, rest } = notOf(q);
  if (!terms.length || !result || !Array.isArray(result.results)) return 0;
  NOTQ.s++;
  const rs = result.results.filter((r) => r && notHit(terms, `${r.url || ""} ${stripT(r.title || "")} ${stripT(r.snippet || "")}`)).slice(0, NOT_MAX);
  if (!rs.length) return 0;
  const docs = rs.map((r) => `${stripT(r.title)}. ${stripT(r.snippet)}`.slice(0, 1200)), typed = String(q).trim();
  const ask = (qq) => vis("/rank", { q: qq, docs }, SIDE_WAIT_MS);
  const [no, yes] = await Promise.all([ask(typed), ask(`${rest} ${terms.map((t) => t.join(" ")).join(" ")}`)]);
  if (!no || !yes || !Array.isArray(no.s) || !Array.isArray(yes.s)) { NOTQ.miss++; return 0; }
  NOTQ.ask += rs.length;
  let n = 0;
  rs.forEach((r, i) => { if (typeof no.s[i] === "number" && typeof yes.s[i] === "number" && yes.s[i] - no.s[i] > NOT_MARGIN) { r.ctRel = -1; delete r.ctBest; n++; } });
  if (n) { result.ctAi = 1; NOTQ.n += n; }
  return n;
};
// (task 159's exam, fixes 1 and 2; RESEARCH.md row 1): what the search insists on, checked by plain code on
// each result's address, title and snippet, never by a model (models can't be trusted with exactness). A quoted
// phrase (not an excluded -"x"), site:, and a part or model code (letters and digits, 5+ characters: "LM317T",
// "AR05CA-LF"; a pure number of 5+ digits only when the search has 2 or fewer other words). Spaces, dashes and dots
// never count ("ar05ca lf" holds AR05CA-LF); a code's trailing 1-2 letter suffix may be missing (LM317T -> LM317).
// A code is required only when 3+ of the first 10 results hold it (without that, tyre-size and zip-code pages that
// were right folded: 19-28 of them). A phrase or site that no result holds requires nothing: SPEC 3, when nothing
// fits exactly the closest just show. Measured on task 159's 122 exam searches: 9 of 82 wrong results fold, 0 of
// 1,107 right ones (the quoted and site: rows there had no result holding them, so they stay as they are).
// exactMiss -> per result "" (it holds everything) or what it lacks, as the folded row says it ('without "x"').
const EX_MINUS = /(^|\s)-(?:"([^"]+)"|(\p{L}[\p{L}\p{N}]*))(?=\s|$)/gu; // core MINUS_RE: excluded words are not required ones
const exN = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
export const exactOf = (q) => {
  const s = String(q || ""), out = [];
  const d = siteOf(s);
  if (d) out.push({ k: "s", d, lab: `not on ${d}` });
  const rest = s.replace(/(?:^|\s)site:\S+/gi, " ").replace(EX_MINUS, " ");
  for (const m of rest.matchAll(/"([^"]+)"/g)) { const n = exN(m[1]); if (n) out.push({ k: "p", v: [n], lab: `without "${m[1].trim()}"` }); }
  const toks = rest.replace(/"/g, " ").match(/[A-Za-z0-9][A-Za-z0-9.\-]*[A-Za-z0-9]/g) || [];
  const codes = [];
  for (const x of toks) {
    const n = exN(x);
    if (!((/\d/.test(x) && /[a-z]/i.test(x) && n.length >= 5) || (/^\d{5,}$/.test(x)))) continue;
    const v = [n], m = /^(.*\d)[a-z]{1,2}$/.exec(n);
    if (m && m[1].length >= 5) v.push(m[1]);
    codes.push({ k: "c", v, lab: `without ${x}` });
  }
  const other = (rest.match(/[\p{L}\p{N}_]+/gu) || []).length - codes.length;
  return out.concat(codes.filter((c) => /[a-z]/.test(c.v[0]) || other <= 2));
};
export const exactMiss = (q, items) => {
  const xs = Array.isArray(items) ? items : [], need = exactOf(q), no = xs.map(() => "");
  if (!need.length || !xs.length) return no;
  const txt = xs.map((r) => exN(`${(r && r.url) || ""} ${(r && r.title) || ""} ${(r && r.snippet) || ""}`));
  const has = (c, i) => (c.k === "s" ? !!xs[i] && onSite(xs[i].url, c.d) : c.v.some((y) => txt[i].includes(y)));
  for (const c of need.filter((c) => c.k !== "c")) {
    const by = xs.map((_, i) => has(c, i));
    if (by.some(Boolean)) by.forEach((h, i) => { if (!h && !no[i]) no[i] = c.lab; });
  }
  // codes: one held by 3+ of the first 10 is required; a result holding any such code stays
  const sup = need.filter((c) => c.k === "c" && xs.slice(0, 10).filter((_, i) => has(c, i)).length >= 3);
  if (sup.length) xs.forEach((_, i) => { if (!no[i] && !sup.some((c) => has(c, i))) no[i] = sup[0].lab; });
  return no;
};
// (task 159's exam: Startpage sends nothing for a quoted phrase or site:, and a neighbouring part number
// from the same brand scored 0.99): exactMiss above reads what the search insists on (a quoted phrase, site:, a part
// code 3+ of the first 10 hold); a result lacking it carries ctMiss (what it lacks: the page folds it under the
// row that says so, page/02 relPass) and, once the scores are in (fin), the score -1 that keeps it out of every box
// and the AI answer's input (page/02 aiAbout). Plain string checks on the list in hand: no wait. Status `exact`.
export const EXACTQ = { s: 0, n: 0 };
export const exactFold = (result, q, fin) => {
  if (!result || !Array.isArray(result.results) || !result.results.length) return 0;
  const rs = result.results, miss = exactMiss(q, rs.map((r) => ({ url: (r && r.url) || "", title: stripT((r && r.title) || ""), snippet: stripT((r && (r.snippet || r.description)) || "") })));
  let n = 0;
  rs.forEach((r, i) => { if (!r) return; if (miss[i]) { r.ctMiss = miss[i]; n++; if (fin) { r.ctRel = -1; delete r.ctBest; } } else delete r.ctMiss; });
  if (fin) { EXACTQ.s++; EXACTQ.n += n; if (n) result.ctAi = 1; }
  return n;
};
// judge: the search as meant; what the page looks up by its own (typed) words keeps those as its key
const ctResults0 = async (result, query, params, judge = query) => {
  const type = mtType(params);
  if (!result || !Array.isArray(result.results) || !query) return; // Videos ranked too (relevance on every tab)
  const typed = String(query).trim().slice(0, 300), q = String(judge).trim().slice(0, 300), same = q === typed, tn = (kpQuery(typed) || typed).toLowerCase();
  if (type === "web") await siteOnly(result, q, params).catch(() => false);
  if (type === "web") await wikiNamed(result, q, params).catch(() => false);
  const rs = result.results.slice(0, 60);
  if (!rs.length || q.startsWith("!")) return;
  // Publisher names and the reranker run side by side (they used to add up)
  const doi = doiNames(result.results).then((n) => { if (n) result.ctPub = 1; }, () => {});
  // The glance card's data comes with the results: the page has it in the pass that draws them, on a reload and
  // after a tab switch too, so the top spot is decided before paint (it used to arrive late and the card was skipped).
  // Asked in parallel with the reranker; a slow Wikidata answer only waits sideWait (M7), then lands in the cache.
  // the name's own card (kpFor, with its meanings) and the card for what the RESULTS are about (kpFromResults:
  // an encyclopedia article most top titles name, else the name most top titles share) are asked side by side; the
  // second rides along as kp.res and the page uses it when the first doesn't pass kpMatch (any wording: "how did
  // <name> die" gets the same card as "<name>"). Meanings get their /embed shares (kp.ms, meanScores) when in time.
  // (SPEC.md Meanings): the meanings row comes with the results on EVERY tab (page 1) and they wait for it
  // (up to sideWait; kpFor already started before the engines, __ctPre), so it is drawn with them, never later.
  // The meanings' shares are a function of the meanings + the Web results (meanFor): every tab and device
  // orders the pills, and picks the default, the same way.
  const pg1 = Number((params && params.page) || 1) <= 1, p1 = type === "web" && pg1, kn = pg1 ? kpQuery(q) : null;
  const ent = p1 ? kpFromResults(rs.map((r) => ({ url: r && r.url, title: stripT(r && r.title) }))) : null;
  const n = (kn || q).toLowerCase();
  const vP = kn ? kpFor(kn).catch(() => null) : Promise.resolve(null);
  // the shares count the name's results on Web, Images and Videos (meanSide asks the tabs this search isn't)
  const msP = vP.then((v) => (v && v.alts && v.alts.length > 1 ? meanFor(n, v, rs, type === "web", meanScores, type, params) : null)).catch(() => null);
  // (sameness): the card's three parts (the name's card, the results' own card, the meanings' shares) make ONE
  // bundle, put on the results only once all three are settled, never a part that beat a timer. A bundle not done by
  // sideWait is kept in flight by name (KPB) and the page's own /kp ask waits for it (kpBundle), so the page ends with
  // the same card and pill order whichever part was quicker (the /kp route alone has no kp.res nor kp.ms).
  const entP = ent ? (ent.wiki ? kpByTitle(ent.wiki) : kpFor(ent.name)).catch(() => null) : Promise.resolve(null);
  const bundle = kn || ent ? Promise.all([vP, entP, msP]).then(([v, rc, ms]) => kpMake(v, rc, ms), () => null) : null;
  if (bundle) kpbPut([n, kn && kn.toLowerCase(), q.toLowerCase(), tn, typed.toLowerCase()], bundle);
  const wait = () => new Promise((r) => { const t = setTimeout(r, sideWait(SPEED.kp)); if (t.unref) t.unref(); });
  let oth = 0; // how many of this page's results fit no meaning (the Other pill shows when > 0)
  const kpw = bundle ? Promise.race([bundle.then((kp) => { if (kp) result.ctKp = { n: same ? n : tn, kp: oth ? { ...cxSend(kp), oth } : cxSend(kp) }; }), wait()]) : null;
  // (a meant search's lookup starts only now, not before the engines: the results never wait for it)
  const meanW = kn && same ? Promise.race([Promise.all([vP, msP]).then(() => false), wait().then(() => true)]) : null;
  // the default pill is a real filter: another pill's results are dropped (meanDrop), every tab and page
  const mdP = !same ? null : Promise.race([meanDrop(q, rs, kn ? vP : null, kn ? msP : null), wait()]);
  // The product / repo / package / paper card's data rides with the results too ("yamaha dbr10": asked only
  // after paint, the card came late, went below the screen and a store's sales sentence held the top spot instead of
  // the card's specs, rating and list price). Same top pages the card is made from; waits no longer than the
  // reranker already does (they run side by side), a late answer lands in productFor's cache for the page's own ask.
  const pw = type === "web" && Number((params && params.page) || 1) <= 1 ? prodWith(result, q, rs, publicUrl, typed) : null;
  // (Alex: "optimize everything for speed"): the top box's data never holds the results. Whatever
  // the card / product asks have by the time the reranker's part is done rides along (they ran side by side); a later
  // answer lands in their caches, the page's own ask gets it and fills the top box in place (page/10 kpPass late,
  // productPass: same size, nothing moves). They used to hold every fresh page-1 Web search up to 1.6 s (sideWait):
  // productFor reads up to 6 result pages (feed median 756 ms) while the reranker needs ~190 ms.
  try { await rankPart(result, meanQual(q, type, params && params.page), rs, type, type === "web" && p1 ? typed.toLowerCase() : ""); } finally {
    rkOpen(result); // this search's ranking is done, its AI answer may start writing
    await doi;
    if (meanW) { // the meanings row's data before the results leave (rule 1)
      const w0 = Date.now(), missed = await meanW;
      if (!(() => { try { return probeKind(query); } catch { return ""; } })()) { meanWaited(Date.now() - w0, missed); try { ctrSave(); } catch {} }
    }
    const md = await mdP;
    meanCut(result, md); // after the reranker's own reorder, so nothing puts them back
    if (md && md.oth) { oth = md.oth; if (result.ctKp && result.ctKp.kp) result.ctKp.kp = { ...result.ctKp.kp, oth }; }
    const side = [kpw, pw].filter(Boolean);
    if (side.length) {
      const held = await Promise.race([Promise.all(side).then(() => false), new Promise((r) => setTimeout(() => r(true), 0))]);
      if (held && p1) SPDS.late++;
    }
  }
};
// (Alex 2026-12-19, "hello" showed Adele's song under the marked "salutation or greeting" pill) and task
// 158 (Alex 2026-12-21: pills truly filter + an Other pill): every result goes to its closest meaning (server/08
// meanNear: vectors with measured margins) and each pill shows only its own, on every tab and every endless-scroll page:
// the plain search = the default pill (highest share), "<name> <chip>" = that pill (meanPillOf), "<name> Other" = what
// fits no meaning (the engines get the plain name: meanQual). A result without a vector stays; /embed down or no
// shares for the name: unchanged. A filter that would leave nothing changes nothing (never an empty page).
// Status `mdrop`: searches that lost one, results dropped.
export const MDROP = { s: 0, n: 0 };
export const MEAN_OTHER_PILL = "Other";
// which pill a search is: {base, v, pill: meaning index | -1 (Other)} for "<name> <chip>" / "<name> Other" when the
// name's meanings are already in hand (kpPeek), "def" for the plain name, else null
export const meanPillOf = (q) => {
  const s = String(q || "").trim().replace(/\s+/g, " "), w = s.split(" ");
  for (let k = w.length - 1; k >= 1; k--) {
    const base = w.slice(0, k).join(" "), rest = w.slice(k).join(" ").toLowerCase(), v = kpPeek(base);
    if (!v || !Array.isArray(v.alts) || v.alts.length < 2) continue;
    if (rest === MEAN_OTHER_PILL.toLowerCase()) return { base, v, pill: -1 };
    const i = v.alts.findIndex((a) => chipText(a).toLowerCase() === rest);
    if (i >= 0) return { base, v, pill: i };
  }
  const kn = kpQuery(s);
  return kn && kn.toLowerCase() === s.toLowerCase() ? { base: kn, v: null, pill: "def" } : null;
};
export const meanDrop = async (q, rs, vP, msP, near = meanNear) => {
  try {
    const s = String(q || "").trim(), p = meanPillOf(s);
    if (!p || !rs || !rs.length) return;
    const n = p.base.toLowerCase();
    const [v, ms] = p.v ? [p.v, MEANW.get(n)] : await Promise.all([vP || kpPeek(p.base), msP ? msP.then((x) => x || MEANW.get(n)) : MEANW.get(n)]);
    if (!v || !Array.isArray(v.alts) || v.alts.length < 2 || !ms) return;
    const target = p.pill === "def" ? meanDef(v.alts, ms) : p.pill;
    if (target === -1 && p.pill === "def") return;
    const texts = rs.map((r) => `${stripT(r && r.title)}. ${stripT(r && r.snippet)}`.slice(0, 400));
    // on a pill's own search a result not clearly about another meaning stays (its page keeps what it had)
    const at = await near(v, texts, ms, SIDE_WAIT_MS, typeof p.pill === "number" && p.pill >= 0 ? p.pill : -1).catch(() => null);
    if (!at) return null;
    const gone = rs.filter((r, i) => typeof at[i] === "number" && at[i] !== target);
    if (gone.length === rs.length) return null; // never an empty page
    if (mnWatch(s, gone)) return null; // task 158's measurement (server/21d): noted, not dropped
    if (!gone.length) return null;
    const out = new Set(gone);
    if (p.pill === "def") out.oth = at.filter((x) => x === -1).length; // the Other pill shows only when it holds something
    return out;
  } catch { return null; }
};
export const meanCut = (result, gone) => {
  if (!gone || !gone.size || !result || !Array.isArray(result.results)) return;
  const keep = result.results.filter((r) => !gone.has(r));
  if (keep.length === result.results.length) return;
  MDROP.s++; MDROP.n += result.results.length - keep.length;
  result.results = keep;
};
// the card bundle as ctResults makes it, by name (kpMake: pure, from the three parts). KPB keeps the latest
// bundle per name (in flight or done; a newer search for the name replaces it), at most 500 names.
export const kpMake = (v, rc, ms) => {
  let res = null;
  if (rc) { const { alts, cards, ms: _m, res: _r, ...c } = rc; res = c; }
  if (res && !(res.title && !(v && v.title === res.title))) res = null;
  if (!v && !res) return null;
  return { ...(v || {}), ...(res ? { res } : {}), ...(ms ? { ms } : {}) };
};
// __ctPre (before the engines) marks the name pending (KPD) so a /kp ask that comes before the results waits for this
// search's bundle too; ctResults always settles it (its bundle, or "none": the plain card).
const KPB = new Lru(500), KPD = new Map();
export const kpbPut = (names, p) => {
  for (const k of new Set(names.filter(Boolean))) { const r = KPD.get(k); if (r) { KPD.delete(k); r(p); } KPB.set(k, p); }
};
// audit SB29: a mark the hook never settles (degoog stopped before ctResults: an engine error) expires after 2x
// RANK_RUN_MS; it used to stay, so every /kp for that name waited RANK_RUN_MS until a later search settled it
export const kpbPend = (k) => {
  if (!k || KPD.has(k)) return;
  let r; const p = new Promise((x) => { r = x; }); kpbPut([k], p); KPD.set(k, r);
  const t = setTimeout(() => { if (KPD.get(k) === r) kpbOpen([k]); }, 2 * RANK_RUN_MS); if (t.unref) t.unref();
};
const kpbOpen = (names) => { for (const k of names) { const r = k && KPD.get(k); if (r) { KPD.delete(k); KPB.delete(k); r(undefined); } } };
// The /kp route: the bundle for this name when a search made one (waited for, it settles when Wikidata and the
// embedder answer or fail), else the name's plain card. Bounded by RANK_RUN_MS so a hung part can't hold the page.
export const kpBundle = async (q, plain) => {
  const p = KPB.get(String(q || "").trim().toLowerCase());
  if (p) { const kp = await Promise.race([p, new Promise((r) => { const t = setTimeout(() => r(undefined), RANK_RUN_MS); if (t.unref) t.unref(); })]); if (kp !== undefined) return kp; }
  return plain();
};
// (Alex 2026-12-10: sameness by function, never a freeze; replaces v232's "first answer kept 12 h"): the
// meanings' shares are a function of meanScores' own input (the name's meanings + the results' titles and snippets),
// memoised by that input (MEANC). Every tab orders the pills and picks the default the same way: the Web tab's shares
// for the name (MEANW) are used on the other tabs and by meanQual; a tab with no Web shares for the name yet makes them.
// (Alex: "the first meaning is on by default and pills are ordered by their share of the results"; v458's
// "mercury" opened on the car brand while most of its results are the planet): the shares counted only Web's top 10,
// where 6 of mercury's 10 fit no meaning and leaned to Wikidata's first item (the car), while the pills filter every tab
// and Images/Videos are mostly the planet. Now the shares count what the pills hold: the plain name's first MEAN_TABS
// results per tab (Web 20, Images 6, Videos 6: the labelled set's mix), this search's own tab from its own results and the
// others asked once per name from degoog's engine search (meanSide; started before the engines when it can be, so the
// row still comes with the results). The order is fixed then: the asked tabs are kept per name (MEANS), so the same Web
// results give the same order. On test/means-labels.json the default is the meaning with the most labelled results for
// 11 of 12 names (10 before: mercury was the car; delta's one labelled result loses to its "none" ones either way).
const MEANC = new Lru(2000), MEANW = new Lru(2000), MEANS = new Lru(500);
export const MEAN_TABS = { web: 20, images: 6, videos: 6 }, MEAN_SIDE_MS = 4000;
let MEAN_HS = null;
export const _meanHs = (hs) => { MEAN_HS = hs; MEANS.clear(); }; // tests
export const meanSeed = (n, ms) => { MEANW.delete(n); MEANW.set(n, ms); }; // tests
// the plain name's results on tab `t`, asked once per name (a failed or empty ask is asked again next time)
const meanTab = (n, t, params, hs = MEAN_HS) => {
  const k = `${n}
${t}`; let p = MEANS.get(k);
  if (p) return p;
  if (!hs) return Promise.resolve([]);
  const cap = new Promise((r) => { const x = setTimeout(() => r(null), MEAN_SIDE_MS); if (x.unref) x.unref(); });
  const pr = { ...(params || {}), page: 1, type: t, ...(params && "searchType" in params ? { searchType: t } : {}) };
  p = Promise.race([Promise.resolve().then(() => hs({ ...pr, query: n })), cap])
    .then((r) => (r && Array.isArray(r.results) ? r.results.slice(0, MEAN_TABS[t]) : []), () => []);
  MEANS.set(k, p);
  p.then((x) => { if (!x.length && MEANS.get(k) === p) MEANS.delete(k); });
  return p;
};
// the other tabs' results for the name (this search's own tab `own` is its own results)
export const meanSide = (n, own, params, hs = MEAN_HS) => Promise.all(Object.keys(MEAN_TABS).filter((t) => t !== own).map((t) => meanTab(n, t, params, hs).then((rs) => [t, rs])));
const meanKey = (v, rs) => JSON.stringify([(v.alts || []).map((a) => [a.id, a.label, a.desc]), (rs || []).map((r) => [stripT(r && r.title), stripT(r && r.snippet)])]);
export const meanFor = async (n, v, rs, web = true, score = meanScores, own = web ? "web" : "", params = null) => {
  if (!web && MEANW.has(n)) return MEANW.get(n);
  const side = Object.fromEntries(await meanSide(n, own, params));
  const pool = Object.keys(MEAN_TABS).flatMap((t) => (t === own ? (rs || []) : side[t] || []).slice(0, MEAN_TABS[t]));
  if (!MEAN_TABS[own]) pool.push(...(rs || []).slice(0, 10)); // News: its own top 10 too
  const k = meanKey(v, pool);
  let p = MEANC.get(k);
  if (!p) { p = Promise.resolve().then(() => score(v, pool)).catch(() => null); MEANC.set(k, p); p.then((x) => { if (!x && MEANC.get(k) === p) MEANC.delete(k); }); }
  const ms = await p;
  if (ms) { MEANW.set(n, ms); }
  return ms;
};
// (Alex 2026-12-09 "something" + "Beatles song" pill showed Something Corporate merch): the meanings row's
// first pill is the plain search and is on by default; on Images, Videos and News (page 1) the search then carries
// that meaning ("something Beatles song") to the engines and to the rankers/image AI, so off-meaning pictures are
// dropped by the same AI rule as Web. Needs the row's data already in hand (the name's card lookup + the shares kept
// per name by any earlier tab): else, and for a search with one meaning or one already switched to a pill, unchanged.
const MEAN_QT = new Set(["images", "videos", "news"]);
export const meanQual = (q, type, page) => {
  try {
    const op = meanPillOf(q); // the Other pill's search asks the engines for the plain name
    if (op && op.pill === -1) return op.base;
    if (!MEAN_QT.has(String(type || "")) || Number(page || 1) > 1) return q;
    const s = String(q || "").trim(), kn = kpQuery(s);
    if (!kn || kn.toLowerCase() !== s.toLowerCase()) return q;
    const ms = MEANW.get(kn.toLowerCase()), v = kpPeek(kn);
    if (!ms || !v || !Array.isArray(v.alts) || v.alts.length < 2) return q;
    if (ms.other || !v.alts.every((a) => typeof ms[a.id] === "number")) return q; // results mostly of no listed meaning (server/08 meanOtherLead)
    const best = v.alts.reduce((b, a) => (ms[a.id] > ms[b.id] ? a : b), v.alts[0]);
    const t = chipText(best), sw = meanWords(s);
    if (!t || [...meanWords(t)].every((w) => sw.has(w))) return q;
    return `${s} ${t}`;
  } catch { return q; }
};
globalThis.__ctQ = (query, params) => meanQual(query, mtType(params), params && params.page);
// called by degoog's search route BEFORE the engines are asked (install.ps1 patch): the name's Wikidata lookup
// (meanings row + card) runs during the engine wait, so the results rarely wait for it
globalThis.__ctPre = (query, params) => {
  try {
    mtHook(); // the video and science engines keep their answers' channel / journal fields (server/18)
    const q = String(query || "").trim().slice(0, 300);
    if (!q || q.startsWith("!") || Number((params && params.page) || 1) > 1) return;
    const kn = kpQuery(q);
    if (kn) {
      const t = mtType(params), n = kn.toLowerCase();
      // a name with meanings has its other tabs asked during this search's engine wait (meanSide)
      kpFor(kn).then((v) => { if (v && Array.isArray(v.alts) && v.alts.length > 1 && !(t !== "web" && MEANW.has(n))) meanSide(n, t, params).catch(() => {}); }, () => {});
      if (t === "web") kpbPend(n);
    }
    check(q).catch(() => {}); // the typo check too, so it's in hand for the results (fixWith below)
  } catch {}
};
// (phone Images: no "Did you mean" where Web had one): the typo answer comes WITH the results on
// every tab (page 1), like the card data (ctKp), as result.ctFix {q, j} -> inline.js __ctFIXW -> page/04 ready("fix").
// The page's own /fix ask stays; this only makes sure a fast tab (Images) has it in the same pass that draws the
// results. Started before the engines (__ctPre) and cached, so it is normally done already; it never holds the results
// past FIX_WAIT_MS from the hook's start (a slow suggestion lookup = the page's own ask, as before).
const FIX_WAIT_MS = 300;
export const fixWith = async (result, query, params, t0 = Date.now()) => {
  const q = String(query || "").trim().slice(0, 300);
  if (!result || !q || q.startsWith("!") || Number((params && params.page) || 1) > 1) return;
  const cap = new Promise((r) => { const t = setTimeout(() => r(null), Math.max(0, t0 + FIX_WAIT_MS - Date.now())); if (t.unref) t.unref(); });
  const j = await Promise.race([check(q).catch(() => null), cap]);
  // the pills' next searches ride along (task 370): the list check() just fetched, read from its cache
  if (j) result.ctFix = { q: norm(q), j: { fix: j.fix || null, words: j.words || [], dym: j.dym || null, via: j.via || "", nx: await nextOf(j.fix || q, Math.max(1, t0 + FIX_WAIT_MS - Date.now())).catch(() => []) } };
};
// (sameness): the product / repo / JSON-LD card's data per search (PRDB: the latest per search, at most 500).
// prodWith keeps its run here; the page's own /product ask (when the run missed the results) gets that same run
// (top 10 with titles, srcFor over the same 6) instead of a second one over its own top 6, so the card no longer
// depends on which one was quicker. Bounded by RANK_RUN_MS; no run for the search -> the route's own (plain).
const PRDB = new Lru(500);
export const prbPut = (q, p) => { const k = String(q || "").trim().toLowerCase(); PRDB.set(k, p); };
export const prodBundle = async (q, plain) => {
  const p = PRDB.get(String(q || "").trim().toLowerCase());
  if (p) { const j = await Promise.race([p, new Promise((r) => { const t = setTimeout(() => r(undefined), RANK_RUN_MS); if (t.unref) t.unref(); })]); if (j) return j; }
  return plain();
};
export const prodWith = (result, q, rs, check = publicUrl, typed = q) => {
  // up to 10 pages: a host skipped for blocking gives its place to the next result (productFor reads 6)
  const xs = rs.filter((r) => r && /^https?:\/\//.test(r.url || "")).slice(0, 10), us = xs.map((r) => r.url);
  if (!us.length) return null;
  const data = Promise.all([productFor(q, us, check, xs.map((r) => stripT(r.title))), srcFor(us.slice(0, 6)).catch(() => null)]).then(([v, src]) => ({ v: v || null, src: src || null, ld: ldFor(q) }), () => null);
  prbPut(typed, data);
  // a recipe search says "nothing" too, so the page never opens its slot for a list that isn't coming
  const run = data.then((j) => { if (j && (j.v || j.src || j.ld || /\brecipes?\b/i.test(q))) result.ctProd = cxSend({ n: typed.toLowerCase(), v: j.v, src: j.src, ...(j.ld ? { ld: j.ld } : {}) }); });
  return Promise.race([run, new Promise((r) => { const t = setTimeout(r, sideWait(SPEED.prod)); if (t.unref) t.unref(); })]);
};
// Task 69 slice 10 (i): the web page 1 search's own rank run, kept per search (RELB, at most 300). A first load whose
// reranker missed rankWait has no ctRel/ctAi on the results; the page's /rel ask gets the same run's scores (waited for
// fully, RANK_RUN_MS) and folds like a reload (which reads AIC) would. Only the hook's call records one (pub).
const RELB = new Lru(300);
export const relBundle = async (q) => {
  const p = RELB.get(String(q || "").trim().toLowerCase());
  if (!p) return null;
  const g = await Promise.race([p, new Promise((r) => { const t = setTimeout(() => r(null), RANK_RUN_MS); if (t.unref) t.unref(); })]);
  return g || null;
};
const rankPart = async (result, q, rs, type, pub = "") => {
  const key = `${type}|${q}|${rs.map((r) => r.url).join("|")}`;
  let got = AIC.get(key);
  if (!got) {
    let run = INFL.get(key);
    if (!run) {
      const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
      const docs = rs.map((r) => (type === "images" ? `${stripT(r.title)}. Picture from ${host(r.url)}` : type === "videos" ? `${stripT(r.title)}. Video from ${host(r.url)}` : `${stripT(r.title)}. ${stripT(r.snippet)}`).slice(0, 1200));
      const sents = [];
      if (type === "web" && (QLIKE.test(q) || q.split(/\s+/).length >= 2)) rs.slice(0, 6).forEach((r, i) => sentences(r.snippet).slice(0, 4).forEach((x) => sents.push([i, x])));
      run = (async () => {
        const r0 = Date.now();
        const j = await vis("/rank", { q, docs: docs.concat(sents.map(([, x]) => x)), p: type === "web" ? 0 : 1 }, RANK_RUN_MS);
        const ms = rankSample(!!j, Date.now() - r0);
        if (ms != null) speedAdd(SPEED.rank, ms);
        if (j) { if (typeof j.gpu === "number") { speedAdd(SPEED.gpu, j.gpu); speedAdd(SPEED.queue, j.wait); } }
        if (!j || !Array.isArray(j.s)) return null;
        const g = { rel: j.s.slice(0, docs.length), best: {} };
        sents.forEach(([i, x], k) => { const v = j.s[docs.length + k]; if (typeof v === "number" && (!g.best[i] || v > g.best[i].p)) g.best[i] = { s: x, p: v }; });
        AIC.set(key, g);
        return g;
      })().finally(() => INFL.delete(key));
      INFL.set(key, run);
    }
    if (pub) { RELB.set(pub, run.then((g) => (g ? { u: rs.map((r) => r.url), rel: g.rel } : null))); }
    const wait = rankWait(SPEED.rank);
    got = !wait ? null : await Promise.race([run, new Promise((r) => { const t = setTimeout(() => r(null), wait); if (t.unref) t.unref(); })]);
    if (!got) return;
  }
  rs.forEach((r, i) => { if (typeof got.rel[i] === "number") r.ctRel = got.rel[i]; if (got.best[i]) r.ctBest = got.best[i]; });
  result.ctAi = 1;
};

