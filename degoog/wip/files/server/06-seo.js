// ----- server/06-seo.js: anti-SEO auto-Lower -----
// ===== Anti-SEO auto-Lower =====
// Each search's first page sends its signs (core seoSigns: copies, stale "best 20XX" lists). Per site: searches it was
// in, and how many of those showed a sign. A site with
// sign rate above one half with 95% posterior probability (core seoVerdict, copied in by build.py) is set to Lower in degoog's score list, marked auto. Only Lower, ever.
// A site you've set yourself is never counted, and changing an auto one yourself stops auto for it for good.
// Kept in sites-auto.json here: site names and two counts, nothing about the searches.
// M1 (user 2026-12-03): counting across searches is kept only with Personalized results on (Settings). Off, the page
// judges each result from its own page alone and lowers it within that page (page/02 listPass); nothing is kept.
let SEO_ON = true;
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
export const seoStatus = () => { const A = readAuto(); return { on: SEO_ON, lowered: autoList().length, rate: SEO_RATES[seoRate(A)], lists: seoListStatus() }; };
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
// ===== v185: the public anti-SEO lists Lower listed sites at once (the user, 2026-12-04) =====
// Three curated public lists, in uBlacklist format: popcar2's BadWebsiteBlocklist (spam, misleading and copycat sites),
// agsimmons' AI Content Blocklist and laylavish's HUGE AI Blocklist. A result whose site (or a parent domain) is on any
// of them goes below the unlisted results of its page, in Google's order otherwise (server/11 googleLead, the same tier
// as a site you Lowered); never hidden, no badge, nothing personal (works with Personalized results off). A site you
// Prefer stays preferred. Checked once a day at idle; downloaded again only when changed (ETag); a list that suddenly
// parses to under half its last size is kept as it was. Kept in seo-lists.json.
// Task 91 (ANTISEO.md): plus dev copycat lists (arosh x2, quenhus) and fmhy's unsafe sites. laylavish's is a list of AI
// PICTURE sources (whole openai.com, claude.ai, huggingface.co on it): the Images tab only. A site the search names is
// never lowered by a list (server/11 leadScore).
// Not built (GATE.md v185): a learned score for unlisted sites. At the measured base rate (6 listed sites of 4,353 in
// 300 public searches) 95% precision needs a likelihood ratio near 14,000, and no held-out test on a few thousand
// normal sites can show more than ~1,500. The PC re-checks that arithmetic on the current lists (`seoListBase`).
export const SEO_LIST_URLS = [
  "https://raw.githubusercontent.com/popcar2/BadWebsiteBlocklist/refs/heads/main/uBlacklist.txt",
  "https://raw.githubusercontent.com/agsimmons/ai-content-blocklist/refs/heads/main/uBlacklist.txt",
  "https://raw.githubusercontent.com/laylavish/uBlockOrigin-HUGE-AI-Blocklist/main/list_uBlacklist.txt",
  "https://raw.githubusercontent.com/arosh/ublacklist-stackoverflow-translation/master/uBlacklist.txt",
  "https://raw.githubusercontent.com/arosh/ublacklist-github-translation/master/uBlacklist.txt",
  "https://raw.githubusercontent.com/quenhus/uBlock-Origin-dev-filter/main/dist/other_format/uBlacklist/all.txt",
  "https://raw.githubusercontent.com/fmhy/FMHYFilterlist/main/filterlist-wildcard-urls.txt",
];
const SEO_PIC_URL = SEO_LIST_URLS[2]; // pictures only
const SEO_PARSE = 2; // seo-lists.json's rules are from this seoRules; another number = download them all again
const seoListFile = () => `${DIR}/seo-lists.json`;
// uBlacklist rules -> [host, subdomains too (1/0), path pattern ("" = the whole site; "*" inside = any run)]: "*://*.x.com/*" = x.com and its
// subdomains, "*://x.com/*" = that host only, "*://*.x.com/blog/*" = only addresses under /blog/ (a list that names one
// part of a big site never lowers the rest of it). Regular-expression and title rules are skipped.
export const seoRules = (text) => {
  const out = [], seen = new Set();
  for (const raw of String(text || "").split("\n")) {
    const m = /^\*:\/\/(\*\.)?([a-z0-9.-]+\.[a-z0-9-]{2,})(\/\S*)?(?:\s+#.*)?$/i.exec(raw.trim());
    if (!m) continue;
    // The whole path is kept: cutting it at its first "*" turned "/*/blog/*" into all of the site (task 91)
    const path = (m[3] || "").replace(/\*+$/, ""), h = m[2].toLowerCase().replace(/^www\./, ""), p = path === "/" ? "" : path, k = `${h}|${p}|${m[1] ? 1 : 0}`;
    if (plainHost(h) && !seen.has(k)) { seen.add(k); out.push([h, m[1] ? 1 : 0, p]); }
  }
  return out;
};
export const SEOL = { by: null, map: new Map(), pic: new Map(), n: 0, at: 0, moved: 0, base: null };
const seoPath = (path, p) => {
  const [head, ...rest] = p.split("*");
  if (!path.startsWith(head)) return false;
  let at = head.length;
  for (const part of rest) { const i = path.indexOf(part, at); if (i < 0) return false; at = i + part.length; }
  return true;
};
const seoListBuild = () => {
  SEOL.map = new Map(); SEOL.pic = new Map(); let n = 0;
  for (const u of SEO_LIST_URLS) { const m = u === SEO_PIC_URL ? SEOL.pic : SEOL.map; for (const r of (SEOL.by[u] && SEOL.by[u].list) || []) if (Array.isArray(r)) { (m.get(r[0]) || m.set(r[0], []).get(r[0])).push(r); n++; } }
  SEOL.n = new Set([...SEOL.map.keys(), ...SEOL.pic.keys()]).size; SEOL.rules = n; return n;
};
const seoListRead = () => {
  if (SEOL.by) return;
  SEOL.by = {};
  try { const j = JSON.parse(fs.readFileSync(seoListFile(), "utf8")); if (j && j.by && typeof j.by === "object") { SEOL.by = j.by; SEOL.at = +j.at || 0; if (j.v !== SEO_PARSE) { SEOL.at = 0; for (const x of Object.values(SEOL.by)) if (x) x.etag = ""; } } } catch {}
  seoListBuild();
};
// an address (or a bare host: whole-site rules only) -> on a list; pics = a picture result (the AI picture list counts)
export const seoListed = (u, pics = false) => {
  seoListRead();
  if (!SEOL.map.size && !SEOL.pic.size) return false;
  let h = String(u || "").toLowerCase(), path = "", whole = true;
  if (/^https?:\/\//.test(h)) { try { const x = new URL(u); h = x.hostname.toLowerCase(); path = x.pathname + x.search; whole = false; } catch { return false; } }
  h = h.replace(/^www\./, "");
  for (const m of pics ? [SEOL.map, SEOL.pic] : [SEOL.map]) for (let d = h; d.includes("."); d = d.slice(d.indexOf(".") + 1)) for (const [, sub, p] of m.get(d) || []) if ((d === h || sub) && (p ? !whole && seoPath(path, p) : true)) return true;
  return false;
};
export const seoListRefresh = async () => {
  seoListRead();
  let changed = false;
  for (const u of SEO_LIST_URLS) {
    const cur = SEOL.by[u] || {};
    const r = await net(u, { etag: cur.etag || "", timeout: 30000 });
    if (r.status !== 200) continue;
    const list = seoRules(r.text);
    if (!list.length || (cur.list && list.length < cur.list.length / 2)) continue;
    SEOL.by[u] = { etag: r.etag || "", list }; changed = true;
  }
  SEOL.at = Date.now();
  if (changed) seoListBuild();
  try { fs.writeFileSync(seoListFile(), JSON.stringify({ v: SEO_PARSE, by: SEOL.by, at: SEOL.at })); } catch {}
  seoListBase();
  return changed;
};
// The arithmetic behind not building a learned score, on data: the sites the v178-v182 benchmark saw in 300 public
// searches (eval-data/seo-bench-v*.json rows [host, ...], kept on the PC), how many are on the lists now, the
// likelihood ratio 95% precision needs at that base rate, and the most a held-out half of the other sites could
// certify with no false positive (rule of three).
export const seoListBase = () => {
  let hosts = null;
  try {
    const dd = `${DIR}/eval-data`, f = fs.readdirSync(dd).filter((x) => /^seo-bench-v\d+\.json$/.test(x)).sort().pop();
    if (f) { const j = JSON.parse(fs.readFileSync(`${dd}/${f}`, "utf8")); hosts = new Set((Array.isArray(j.rows) ? j.rows : []).map((r) => String(r[0] || "")).filter(Boolean)); }
  } catch {}
  if (!hosts || !hosts.size) { SEOL.base = null; return null; }
  const k = [...hosts].filter((h) => seoListed(h)).length, n = hosts.size, half = Math.floor((n - k) / 2);
  SEOL.base = { sites: `${k}/${n}`, needLR: k ? Math.round((19 * (n - k)) / k) : null, maxLR: Math.floor(half / 3) };
  return SEOL.base;
};
let _seolT = null;
const seoSleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });
export const seoListSchedule = () => {
  seoListRead(); seoListBase();
  const run = async () => {
    _seolT = null;
    while (SEO_BUSY || Date.now() - LAST_SEARCH < 15000) await seoSleep(15000); // at idle: never while a search runs
    try { await seoListRefresh(); } catch {}
    try { statusSoon(); } catch {}
    _seolT = setTimeout(run, 86400000); if (_seolT.unref) _seolT.unref();
  };
  const due = SEOL.at ? Math.max(60000, SEOL.at + 86400000 - Date.now()) : 60000;
  _seolT = setTimeout(run, Math.min(due, 86400000)); if (_seolT.unref) _seolT.unref();
};
export const seoListStatus = () => { seoListRead(); return { n: SEOL.n, rules: SEOL.rules || 0, per: SEO_LIST_URLS.map((u) => ((SEOL.by[u] && SEOL.by[u].list) || []).length), at: SEOL.at ? new Date(SEOL.at).toISOString() : "", moved: SEOL.moved, ...(SEOL.base ? { base: SEOL.base } : {}) }; };
