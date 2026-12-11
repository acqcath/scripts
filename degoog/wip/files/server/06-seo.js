// ----- server/06-seo.js: anti-SEO auto-Lower -----
// ===== Anti-SEO auto-Lower =====
// Each search's first page sends its signs (core seoSigns: copies, stale "best 20XX" lists, the reranker's
// mass-produced-SEO judgment). Per site: searches it was in, and how many of those showed a sign. A site with
// sign rate above one half with 95% posterior probability (core seoVerdict, copied in by build.py) is set to Lower in degoog's score list, marked auto. Only Lower, ever.
// A site you've set yourself is never counted, and changing an auto one yourself stops auto for it for good.
// Kept in sites-auto.json here: site names and two counts, nothing about the searches.
// M1 (user 2026-12-03): counting across searches is kept only with Personalized results on (Settings). Off, the page
// judges each result from its own page alone and lowers it within that page (page/02 listPass); nothing is kept.
// Task 88 (Alex 2026-12-11): Lower is no longer applied, so auto-Lower writes nothing (stays off; code left for task 89)
let SEO_ON = false;
const autoFile = () => `${DIR}/sites-auto.json`;
let AUTO = null;
const readAuto = () => { if (AUTO) return AUTO; try { const j = JSON.parse(fs.readFileSync(autoFile(), "utf8")); AUTO = j && typeof j === "object" && !Array.isArray(j) ? j : {}; } catch { AUTO = {}; } return AUTO; };
const autoList = () => Object.keys(readAuto()).filter((d) => AUTO[d].auto && !AUTO[d].off).sort();
let _seoHour = 0, _seoCount = 0;
// v166 (M3b): recent appearances weigh more, at a forgetting rate learned from your own data: every site keeps its
// counts under each rate in SEO_RATES (1 = never forget); before an appearance updates them, each rate is scored on how
// well it predicted that appearance's sign (log predictive, uniform Beta prior). The rate that predicts best decides.
// Self-reversing: an auto-Lowered site whose verdict falls below the bar goes back to Normal (and can earn Lower again).
// Personalized results on: your own quick backs (persQuick, server/10-pers) count as a sign too.
export const SEO_RATES = [1, 0.98, 0.95, 0.9, 0.8];
const seoRate = (A) => { const ll = Array.isArray(A._ll) && A._ll.length === SEO_RATES.length ? A._ll : SEO_RATES.map(() => 0); let b = 0; ll.forEach((v, i) => { if (v > ll[b]) b = i; }); return b; };
export const seoStep = (A, t, y) => {
  if (!Array.isArray(t.d) || t.d.length !== SEO_RATES.length) t.d = SEO_RATES.map(() => [t.seen || 0, t.hits || 0]);
  if (!Array.isArray(A._ll) || A._ll.length !== SEO_RATES.length) A._ll = SEO_RATES.map(() => 0);
  SEO_RATES.forEach((r, i) => { const [n, h] = t.d[i], p = (h + 1) / (n + 2); A._ll[i] += Math.log(y ? p : 1 - p); t.d[i] = [+(r * n + 1).toFixed(4), +(r * h + (y ? 1 : 0)).toFixed(4)]; });
  t.seen = (t.seen || 0) + 1; if (y) t.hits = (t.hits || 0) + 1;
};
export const seoIs = (A, t) => { if (!t || !Array.isArray(t.d)) return seoVerdict(t); const [n, h] = t.d[seoRate(A)]; return betaAbove(n, h) >= 0.95; };
export const seoReport = (raw) => queueSites(async () => {
  if (!SEO_ON || !PERSONAL) return;
  // At most 300 reports an hour (the bridge needs no sign-in)
  const hr = Math.floor(Date.now() / 3600000);
  if (hr !== _seoHour) { _seoHour = hr; _seoCount = 0; }
  if (++_seoCount > 300) return;
  let j = {};
  try { j = JSON.parse(raw); } catch { return; }
  const seen = (Array.isArray(j.seen) ? j.seen : []).map((d) => String(d).toLowerCase()).filter((d) => plainHost(d) && d.length < 100).slice(0, 60);
  const hit = j.hit && typeof j.hit === "object" ? j.hit : {};
  const dg = await degoog();
  let lists = null;
  try { lists = dg ? await dg.readDomainLists() : null; } catch {}
  const mine = lists ? sitesFromLists(lists.domainBlockList, lists.domainScoreList) : {};
  const A = readAuto(), delta = {};
  let gave = false;
  // v156: counts kept before then included the cut "AI wording" sign: start every site's count over once, and give
  // back sites it lowered (they re-earn Lower from the signs left). Sites you set or switched off are untouched.
  // v166: the same once more (the bait phrases and essay-site list are gone; the model's judgment replaces them).
  if (A._v !== 3 && lists) {
    const back = Object.keys(A).filter((d) => A[d] && A[d].auto && !A[d].off && mine[d] === "lower");
    for (const d of Object.keys(A)) if (d[0] !== "_" && A[d] && typeof A[d] === "object" && !A[d].off) A[d] = { seen: 0, hits: 0 };
    delete A._ll;
    if (back.length && dg) { const nx = applySites(lists.domainBlockList, lists.domainScoreList, Object.fromEntries(back.map((d) => [d, "normal"]))); await dg.writeDomainList("domainScoreList", nx.score); lists.domainScoreList = nx.score; for (const d of back) delete mine[d]; gave = true; }
    A._v = 3;
  }
  const quick = persQuick();
  for (const d of new Set(seen)) {
    const t = (A[d] ||= { seen: 0, hits: 0 });
    if (t.off) continue;
    if (t.auto && lists && mine[d] !== "lower") { t.off = true; continue; } // you changed it: auto stops
    if (!t.auto && mine[d]) continue; // your own choice: not counted
    seoStep(A, t, (Array.isArray(hit[d]) && hit[d].length > 0) || quick.has(d));
    const v = seoIs(A, t);
    if (v && !t.auto) { delta[d] = "lower"; t.auto = true; }
    else if (!v && t.auto) { delta[d] = "normal"; delete t.auto; }
  }
  if (Object.keys(delta).length && dg && lists) {
    const next = applySites(lists.domainBlockList, lists.domainScoreList, delta);
    await dg.writeDomainList("domainScoreList", next.score);
  } else for (const d of Object.keys(delta)) if (delta[d] === "lower") delete A[d].auto; else A[d].auto = true; // degoog's lists unreachable: nothing changed
  // Sites seen once and clean are dropped after 5,000 entries, so the file stays small
  const keys = Object.keys(A);
  if (keys.length > 5000) for (const d of keys) if (d[0] !== "_" && !A[d].auto && !A[d].off && !A[d].hits && A[d].seen <= 1) delete A[d];
  fs.writeFileSync(autoFile(), JSON.stringify(A));
  if ((Object.keys(delta).length || gave) && dg) { const now = await dg.readDomainLists(); await showSites(dg, sitesFromLists(now.domainBlockList, now.domainScoreList)); }
});
// v183: the reranker's per-result SEO judgment is gone (CUTS.md): it never said yes on live results and the benchmark
// (300 public searches, 6 listed sites of 4,353) had too few labels to calibrate it. The idle drain now only reads
// page kinds (M6, shadow). SEO_BUSY: nothing idle runs while a search is being answered.
let SEO_BUSY = 0;
const seoDoc = (r) => { let h = ""; try { h = new URL(r.url).hostname.replace(/^www\./, ""); } catch {} return `${String(r.title || "").slice(0, 200)}\n${h}\n${String(r.snippet || "").replace(/\s+/g, " ").slice(0, 400)}`; };
export const seoQueue = (result) => kindQueue(result);
export const seoBusy = (d) => { SEO_BUSY = Math.max(0, SEO_BUSY + d); };
let SEO_RUN = null;
export const seoDrain = () => {
  if (SEO_RUN || SEO_BUSY || !KINDQ.length) return SEO_RUN;
  SEO_RUN = (async () => { while (KINDQ.length && !SEO_BUSY) if (!(await kindStep())) break; })().catch(() => {}).finally(() => { SEO_RUN = null; });
  return SEO_RUN;
};
export const seoStatus = () => { const A = readAuto(); return { on: SEO_ON, lowered: autoList().length, rate: SEO_RATES[seoRate(A)] }; };
// ===== M6: page understanding, beside the hand lists (shadow: the lists still decide) =====
// Each result (title, site, snippet: what degoog has) is read by the reranker once per address at idle, the same way
// as the SEO judgment: is it a research paper, a news report, a forum discussion, a shop or buying page, puzzle
// answers, a social media post, behind a paywall? Kept in memory only. Nothing changes what you see yet: for every
// judged result the matching hand list's answer (core listKinds: SCHOLAR, SHOP+COMMERCE, PUZZLE, SOCIAL, FORUM_SITE,
// PAYWALL_SITES) is compared with the model's, and the status feed shows the counts (both / list only / model only).
// A list is replaced only after a comparison on public labeled data says the model wins (PERSONAL.md M6 notes).
const KINDS = {
  paper: "a scholarly research paper or academic publication",
  news: "a news report about a recent event",
  forum: "a forum thread, Q&A or discussion where people reply to each other",
  shop: "a shop, product listing or buying guide meant to sell something",
  puzzle: "answers or hints to a puzzle, crossword or word game",
  social: "a social media post",
  paywall: "an article that needs a paid subscription to read",
};
const KINDJ = new Map();
let KINDQ = [];
export const KIND_N = { judged: 0, cmp: {} };
export const kindQueue = (result) => {
  const add = [];
  for (const r of (result && Array.isArray(result.results) ? result.results : [])) if (r && r.url && !r.visual && r.title && r.snippet && !KINDJ.has(r.url) && !KINDQ.some((x) => x.url === r.url)) add.push({ url: r.url, doc: seoDoc(r), title: String(r.title) });
  KINDQ.push(...add);
  if (KINDQ.length > 400) KINDQ = KINDQ.slice(-400);
  return add.length;
};
const kindStep = async () => {
  const batch = KINDQ.slice(0, 32), out = batch.map(() => ({}));
  for (const [k, d] of Object.entries(KINDS)) {
    if (SEO_BUSY) return false;
    const j = await vis("/rank", { q: d, docs: batch.map((x) => x.doc), tasks: batch.map(() => `Judge whether this search result is ${d}`) }, 4000);
    if (!(j && Array.isArray(j.s) && j.s.length === batch.length)) return false; // busy or down: the next search tries again
    batch.forEach((x, i) => { out[i][k] = kindYes(k, +j.s[i]); }); // v183: the eval's cut (CORE's web base rate)
  }
  KINDQ.splice(0, batch.length);
  batch.forEach((x, i) => {
    KINDJ.set(x.url, out[i]); KIND_N.judged++;
    let h = ""; try { h = new URL(x.url).hostname; } catch {}
    const L = listKinds(h, x.title);
    for (const k of Object.keys(L)) { const c = KIND_N.cmp[k] || (KIND_N.cmp[k] = [0, 0, 0]); if (L[k] && out[i][k]) c[0]++; else if (L[k]) c[1]++; else if (out[i][k]) c[2]++; }
  });
  while (KINDJ.size > 20000) KINDJ.delete(KINDJ.keys().next().value);
  return true;
};
export const kindOf = (u) => KINDJ.get(u) || null;
export const kindStatus = () => ({ judged: KIND_N.judged, ...Object.fromEntries(Object.entries(KIND_N.cmp).map(([k, c]) => [k, c.join("/")])) });
export const _seoReset = () => { KINDJ.clear(); KINDQ = []; KIND_N.judged = 0; KIND_N.cmp = {}; SEO_BUSY = 0; };
// Personalized results turned off (or never on, after the v157 upgrade): sites this lowered go back to Normal
// (your own choices stay), and the counts are deleted
export const seoGiveBack = () => queueSites(async () => {
  const A = readAuto(), back = Object.keys(A).filter((d) => A[d] && A[d].auto && !A[d].off);
  if (back.length) {
    const dg = await degoog();
    let lists = null;
    try { lists = dg ? await dg.readDomainLists() : null; } catch {}
    if (lists) {
      const mine = sitesFromLists(lists.domainBlockList, lists.domainScoreList), give = back.filter((d) => mine[d] === "lower");
      if (give.length) {
        const nx = applySites(lists.domainBlockList, lists.domainScoreList, Object.fromEntries(give.map((d) => [d, "normal"])));
        await dg.writeDomainList("domainScoreList", nx.score);
        const now = await dg.readDomainLists(); await showSites(dg, sitesFromLists(now.domainBlockList, now.domainScoreList));
      }
    } else return; // degoog's lists not reachable yet: keep the file, so the sites are given back next time
  }
  AUTO = {};
  try { fs.rmSync(autoFile(), { force: true }); } catch {}
});
