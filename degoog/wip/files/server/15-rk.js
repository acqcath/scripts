// ----- server/15-rk.js: are Web rankings helpful? measured, not eyeballed (NEXT task 14, v207) -----
// Alex (2026-12-07): "can u review that the rankings for shit are actually helpful". For every page-1 Web search the
// result that best serves the search's intent is picked WITHOUT looking at any order (rkTarget):
//   nav  = the search is a site's name (core navName, "asura scans" -> asurascans): that site's first result
//   item = a Wikipedia article named exactly like the search (address /wiki/<Search>, "(…)" qualifier allowed): it
//   info = otherwise the result the reranker scores highest (ctRel) among the first 20, when the reranker answered
// and whether it sits in the top 3 of each order a stage could produce (counts only; never a search or an address):
//   sp   = Startpage's (Google's) own order (ctPos)       vote = degoog's merge (score) order, before googleLead
//   bing = Bing's own order (fallback candidate)          dg   = what the server sends (googleLead, site rules, lists)
//   pg   = what the page really shows: slots = results and boxes in #results-list (page/08 rkReport -> /rkp)
// v211 (task 14, first read): a search naming a site that some engine has in its top 3 gets that site first (server/11
// googleLead navLead); see CODE.md "Ranking check" for the numbers each decision came from.
// Kill signal (task 14): dg or pg top-3 rate below sp's = the stage between them moves good results down: vote<sp
// on searches Startpage missed = the fallback; dg<sp where sp answered = googleLead's tiers; pg<dg = the page
// (site cap/copies, boxes above: `box` counts page reports with a box above a target the server had in its top 3).
// Real searches count in RK, the fixed probe searches (16-probe.js, now with sites/known items added) in RKP
// (status `rk.pr`); the installer's self-check nowhere. Saved across restarts with the other counters (16-probe).
// v211: a nav target is the SITE (its host), not one page of it: "Startpage had the site's home page 1st" used to
// miss when the merge's first page of that site was another page (nav sp 5/13 vs bing 12/13 on 2026-12-07).
// pgDg = the server had the target top 3 on searches the page reported (pg vs dg on the same searches);
// hid = page misses where the target was on the page but hidden (site cap, folded copy/look-alike).
// task 248: which box sat above a lost target (cols 13+): RKB names, then col 13+RKB.length = lost with no box and not hidden
export const RKB = ["forum", "video", "news", "paper", "site", "sl", "paa", "kp", "fold", "other"];
const RKL = 13 + RKB.length + 1;
// task 248 (found/243): the site lift (ctWhy "scope") on web page-1 searches: n fired of all; info = with a reranker pick;
// dg/sp = pick in top 3 of the server's / Startpage's order; multi = lifted hits from 2+ domains; led = first lifted is not Startpage's first
export const RKSC = { n: 0, all: 0, info: 0, dg: 0, sp: 0, multi: 0, led: 0 };
const rkNew = () => ({ nav: Array(RKL).fill(0), item: Array(RKL).fill(0), info: Array(RKL).fill(0) });
// per kind: [0 n, 1 spN, 2 sp, 3 dg, 4 dgSp, 5 vote, 6 bingN, 7 bing, 8 pgN, 9 pg, 10 box, 11 pgDg, 12 hid]
export const RK = rkNew(), RKP = rkNew();
const RKC = new Lru(40); // normalized search -> {k, key, dg, t}: what the page's report is checked against (last 40, 10 min)
const rkKey = (u) => { try { const x = new URL(u); return (x.hostname.replace(/^(www|m)\./, "") + x.pathname.replace(/\/$/, "")).toLowerCase(); } catch { return ""; } };
const rkWiki = (u) => { try { const x = new URL(u); return /(^|\.)wikipedia\.org$/i.test(x.hostname) && x.pathname.startsWith("/wiki/") ? decodeURIComponent(x.pathname.slice(6)) : ""; } catch { return ""; } };
const rkHost = (u) => { try { return "@" + new URL(u).hostname.replace(/^(www|m)\./, "").toLowerCase(); } catch { return ""; } };
const rkK = (k, u) => (k === "nav" ? rkHost(u) : rkKey(u));
// counters read back from an older save: padded to RKL; v207's nav counts compared pages, not sites: dropped
export const rkFix = (old) => { for (const R of [RK, RKP]) for (const k in R) { if (old === "v207" && k === "nav") R[k] = Array(RKL).fill(0); while (R[k].length < RKL) R[k].push(0); } };
const rkNorm = (s) => String(s || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// rs = results in degoog's merge order (vote). Returns {k, key} or null (no target = not counted)
export const rkTarget = (q, rs) => {
  const xs = (rs || []).filter((r) => r && /^https?:\/\//.test(r.url || ""));
  if (!xs.length) return null;
  const nav = navName(q);
  if (nav) {
    const hit = xs.find((r) => { let h = ""; try { h = new URL(r.url).hostname.toLowerCase(); } catch {} const ls = h.split(".").slice(0, -1).filter((l) => l !== "www"); return ls.some((l) => navDist(nav, l) <= 1); });
    if (hit) return { k: "nav", key: rkHost(hit.url) };
  }
  const n = rkNorm(q), n2 = n.replace(/^the /, "");
  if (n) {
    const w = xs.find((r) => { const t = rkNorm(rkWiki(r.url).replace(/_/g, " ").replace(/\s*\([^)]*\)\s*$/, "")); return t && (t === n || t === n2 || t.replace(/^the /, "") === n2); }); // v239: "beatles" = "The Beatles"
    if (w) return { k: "item", key: rkKey(w.url) };
  }
  let best = null;
  for (const r of xs.slice(0, 20)) if (typeof r.ctRel === "number" && (!best || r.ctRel > best.ctRel)) best = r;
  return best ? { k: "info", key: rkKey(best.url) } : null;
};
const engOrder = (rs, re) => rs.map((r) => { const p = r && r.ctPos; let b = null; if (p) for (const k in p) if (re.test(k) && !/image|news|video/i.test(k) && typeof p[k] === "number" && (b == null || p[k] < b)) b = p[k]; return [b, r]; }).filter((x) => x[0] != null).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const top3 = (list, t) => list.slice(0, 3).some((r) => rkK(t.k, r.url) === t.key);
// before googleLead: degoog's merge order, as addresses
export const rkPre = (result) => (result && Array.isArray(result.results) ? result.results.map((r) => r && r.url) : null);
// after the results hook: count this search (pk = probeKind: "probe" -> RKP, "self" -> nowhere)
export const rkAdd = (result, query, params, pre, pk) => {
  if (pk === "self" || !pre || !result || !Array.isArray(result.results)) return;
  if (mtType(params) !== "web" || Number((params && params.page) || 1) > 1) return;
  const q = String(query || "").trim();
  if (!q || q.startsWith("!")) return;
  const rs = result.results, by = new Map(rs.map((r) => [r && r.url, r]));
  if (pk !== "probe") RKSC.all++;
  const vote = pre.map((u) => by.get(u)).filter(Boolean);
  const t = rkTarget(q, vote);
  if (!t) return;
  const C = (pk === "probe" ? RKP : RK)[t.k];
  const sp = engOrder(rs, /startpage|google/i), bing = engOrder(rs, /bing/i), dg = top3(rs, t);
  C[0]++;
  if (sp.length >= 3) { C[1]++; if (top3(sp, t)) C[2]++; if (dg) C[4]++; }
  if (dg) C[3]++;
  if (top3(vote, t)) C[5]++;
  if (bing.length >= 3) { C[6]++; if (top3(bing, t)) C[7]++; }
  if (pk !== "probe") {
    const lift = rs.filter((r) => r && /(^|,)scope(,|$)/.test(String(r.ctWhy || "")));
    if (lift.length) {
      RKSC.n++;
      if (t.k === "info") { RKSC.info++; if (dg) RKSC.dg++; if (top3(sp, t)) RKSC.sp++; }
      const dm = new Set(lift.map((r) => { try { const h = new URL(r.url).hostname; return regDomain(h, null) || h; } catch { return r.url; } }));
      if (dm.size > 1) RKSC.multi++;
      const sl = engOrder(lift, /startpage|google/i)[0];
      if (sl && sl !== lift[0]) RKSC.led++;
    }
    RKC.set(rkNorm(q), { k: t.k, key: t.key, dg, t: Date.now() });
  }
  try { ctrSave(); } catch {}
};
// The page's report (route /rkp): slots = [[address, ...] per result or box, top to bottom], first 10; hid = addresses
// of results the page hid (cap, copies, look-alikes; v211). Counted once.
const rkBoxOf = (s) => { const t = String(s[0]).startsWith("box:") ? String(s[0]).slice(4) : ""; const i = RKB.indexOf(t); return i < 0 ? RKB.length - 1 : i; };
export const rkPage = (q, slots, hid) => {
  const c = RKC.get(rkNorm(q));
  if (!c || Date.now() - c.t > 600000 || !Array.isArray(slots)) return false;
  RKC.delete(rkNorm(q));
  const keys = slots.slice(0, 10).map((s) => (Array.isArray(s) ? s : [s]).slice(0, 12).map((u) => rkK(c.k, String(u || ""))));
  const i = keys.findIndex((ks) => ks.includes(c.key));
  const C = RK[c.k];
  C[8]++;
  if (c.dg) C[11]++;
  const hidden = i < 0 && Array.isArray(hid) && hid.slice(0, 30).some((u) => rkK(c.k, String(u || "")) === c.key);
  if (hidden) C[12]++;
  if (i >= 0 && i < 3) C[9]++;
  // a box (a slot of more than one address, or one marked "box") above a target the server had in its top 3
  else if (c.dg) {
    const bx = slots.slice(0, i < 0 ? 3 : i).find((s) => Array.isArray(s) && (s.length !== 1 || String(s[0]).startsWith("box")));
    if (bx) { C[10]++; C[13 + rkBoxOf(bx)]++; }
    else if (!hidden) C[13 + RKB.length]++;
  }
  try { ctrSave(); } catch {}
  return true;
};
const rkSum = (R) => Object.fromEntries(Object.entries(R).filter(([, c]) => c[0]).map(([k, c]) => [k, { n: c[0], sp: `${c[2]}/${c[1]}`, dg: `${c[3]}/${c[0]}`, dgSp: `${c[4]}/${c[1]}`, vote: `${c[5]}/${c[0]}`, bing: `${c[7]}/${c[6]}`, ...(c[8] ? { pg: `${c[9]}/${c[8]}`, pgDg: `${c[11] || 0}/${c[8]}`, box: c[10], hid: c[12] || 0, ...(c[10] ? { by: Object.fromEntries(RKB.map((b, j) => [b, c[13 + j] || 0]).filter((x) => x[1])) } : {}), unk: c[13 + RKB.length] || 0 } : {}) }]));
export const rkStatus = () => ({ ...rkSum(RK), pr: rkSum(RKP), navLed: NAVL.n, ...(RKSC.all ? { sc: { ...RKSC } } : {}) }); // navLed: searches navLead moved (v211)
