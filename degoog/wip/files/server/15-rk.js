// ----- server/15-rk.js: are Web rankings helpful? measured, not eyeballed (NEXT task 14, v207, GATE.md v207) -----
// Alex (2026-12-07): "can u review that the rankings for shit are actually helpful". For every page-1 Web search the
// result that best serves the search's intent is picked WITHOUT looking at any order (rkTarget):
//   nav  = the search is a site's name (core navName, "asura scans" -> asurascans): that site's first result
//   item = a Wikipedia article named exactly like the search (address /wiki/<Search>, "(…)" qualifier allowed): it
//   info = otherwise the result the reranker scores highest (ctRel) among the first 20, when the reranker answered
// and whether it sits in the top 3 of each order a stage could produce (counts only; never a search or an address):
//   sp   = Startpage's (Google's) own order (ctPos)       vote = degoog's merge (score) order, before googleLead
//   bing = Bing's own order (fallback candidate)          dg   = what the server sends (googleLead, site rules, lists)
//   pg   = what the page really shows: slots = results and boxes in #results-list (page/08 rkReport -> /rkp)
// Kill signal (task 14): dg or pg top-3 rate below sp's = the stage between them moves good results down: vote<sp
// on searches Startpage missed = the fallback; dg<sp where sp answered = googleLead's tiers; pg<dg = the page
// (site cap/copies, boxes above: `box` counts page reports with a box above a target the server had in its top 3).
// Real searches count in RK, the fixed probe searches (16-probe.js, now with sites/known items added) in RKP
// (status `rk.pr`); the installer's self-check nowhere. Saved across restarts with the other counters (16-probe).
const rkNew = () => ({ nav: Array(11).fill(0), item: Array(11).fill(0), info: Array(11).fill(0) });
// per kind: [0 n, 1 spN, 2 sp, 3 dg, 4 dgSp, 5 vote, 6 bingN, 7 bing, 8 pgN, 9 pg, 10 box]
export const RK = rkNew(), RKP = rkNew();
const RKC = new Map(); // normalized search -> {k, key, dg, t}: what the page's report is checked against (last 40, 10 min)
const rkKey = (u) => { try { const x = new URL(u); return (x.hostname.replace(/^(www|m)\./, "") + x.pathname.replace(/\/$/, "")).toLowerCase(); } catch { return ""; } };
const rkWiki = (u) => { try { const x = new URL(u); return /(^|\.)wikipedia\.org$/i.test(x.hostname) && x.pathname.startsWith("/wiki/") ? decodeURIComponent(x.pathname.slice(6)) : ""; } catch { return ""; } };
const rkNorm = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// rs = results in degoog's merge order (vote). Returns {k, key} or null (no target = not counted)
export const rkTarget = (q, rs) => {
  const xs = (rs || []).filter((r) => r && /^https?:\/\//.test(r.url || ""));
  if (!xs.length) return null;
  const nav = navName(q);
  if (nav) {
    const hit = xs.find((r) => { let h = ""; try { h = new URL(r.url).hostname.toLowerCase(); } catch {} const ls = h.split(".").slice(0, -1).filter((l) => l !== "www"); return ls.some((l) => navDist(nav, l) <= 1); });
    if (hit) return { k: "nav", key: rkKey(hit.url) };
  }
  const n = rkNorm(q), n2 = n.replace(/^the /, "");
  if (n) {
    const w = xs.find((r) => { const t = rkNorm(rkWiki(r.url).replace(/_/g, " ").replace(/\s*\([^)]*\)\s*$/, "")); return t && (t === n || t === n2); });
    if (w) return { k: "item", key: rkKey(w.url) };
  }
  let best = null;
  for (const r of xs.slice(0, 20)) if (typeof r.ctRel === "number" && (!best || r.ctRel > best.ctRel)) best = r;
  return best ? { k: "info", key: rkKey(best.url) } : null;
};
const engOrder = (rs, re) => rs.map((r) => { const p = r && r.ctPos; let b = null; if (p) for (const k in p) if (re.test(k) && !/image|news|video/i.test(k) && typeof p[k] === "number" && (b == null || p[k] < b)) b = p[k]; return [b, r]; }).filter((x) => x[0] != null).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const top3 = (list, key) => list.slice(0, 3).some((r) => rkKey(r.url) === key);
// before googleLead: degoog's merge order, as addresses
export const rkPre = (result) => (result && Array.isArray(result.results) ? result.results.map((r) => r && r.url) : null);
// after the results hook: count this search (pk = probeKind: "probe" -> RKP, "self" -> nowhere)
export const rkAdd = (result, query, params, pre, pk) => {
  if (pk === "self" || !pre || !result || !Array.isArray(result.results)) return;
  if (String((params && params.type) || "web") !== "web" || Number((params && params.page) || 1) > 1) return;
  const q = String(query || "").trim();
  if (!q || q.startsWith("!")) return;
  const rs = result.results, by = new Map(rs.map((r) => [r && r.url, r]));
  const vote = pre.map((u) => by.get(u)).filter(Boolean);
  const t = rkTarget(q, vote);
  if (!t) return;
  const C = (pk === "probe" ? RKP : RK)[t.k];
  const sp = engOrder(rs, /startpage|google/i), bing = engOrder(rs, /bing/i), dg = top3(rs, t.key);
  C[0]++;
  if (sp.length >= 3) { C[1]++; if (top3(sp, t.key)) C[2]++; if (dg) C[4]++; }
  if (dg) C[3]++;
  if (top3(vote, t.key)) C[5]++;
  if (bing.length >= 3) { C[6]++; if (top3(bing, t.key)) C[7]++; }
  if (pk !== "probe") {
    RKC.set(rkNorm(q), { k: t.k, key: t.key, dg, t: Date.now() });
    if (RKC.size > 40) RKC.delete(RKC.keys().next().value);
  }
  try { ctrSave(); } catch {}
};
// The page's report (route /rkp): slots = [[address, ...] per result or box, top to bottom], first 10. Counted once.
export const rkPage = (q, slots) => {
  const c = RKC.get(rkNorm(q));
  if (!c || Date.now() - c.t > 600000 || !Array.isArray(slots)) return false;
  RKC.delete(rkNorm(q));
  const keys = slots.slice(0, 10).map((s) => (Array.isArray(s) ? s : [s]).slice(0, 12).map((u) => rkKey(String(u || ""))));
  const i = keys.findIndex((ks) => ks.includes(c.key));
  const C = RK[c.k];
  C[8]++;
  if (i >= 0 && i < 3) C[9]++;
  // a box (a slot of more than one address, or one marked "box") above a target the server had in its top 3
  else if (c.dg && slots.slice(0, i < 0 ? 3 : i).some((s) => Array.isArray(s) && (s.length !== 1 || s[0] === "box"))) C[10]++;
  try { ctrSave(); } catch {}
  return true;
};
const rkSum = (R) => Object.fromEntries(Object.entries(R).filter(([, c]) => c[0]).map(([k, c]) => [k, { n: c[0], sp: `${c[2]}/${c[1]}`, dg: `${c[3]}/${c[0]}`, dgSp: `${c[4]}/${c[1]}`, vote: `${c[5]}/${c[0]}`, bing: `${c[7]}/${c[6]}`, ...(c[8] ? { pg: `${c[9]}/${c[8]}`, box: c[10] } : {}) }]));
export const rkStatus = () => ({ ...rkSum(RK), pr: rkSum(RKP) });
