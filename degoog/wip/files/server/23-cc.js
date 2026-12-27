// ----- server/23-cc.js: reply counts for forum rows (task 167; Alex 2026-12-22 "comment counts on every forum row") -----
// The page asks AFTER the rows are drawn (route /cc), so no search waits; a row with no count shows nothing (never 0).
// Sources, each the site's own public API, batched where the API allows, cached 12 h (a failure 10 min, memoPut):
//   Stack Exchange  api.stackexchange.com/2.3/questions/{id;id;..}?site=  -> answer_count (one call per site, 100 ids)
//   Hacker News     hacker-news.firebaseio.com/v0/item/{id}.json            -> descendants
//   Discourse       <host>/t/{id}.json                                      -> posts_count - 1 (the first post is the topic)
//   Lemmy           <host>/api/v3/post?id={id}                              -> post_view.counts.comments
// Reddit is never called (its logged-out .json answers 403 since May 2026): its count comes only from what a search
// engine's own result carries (core commentCut / commentAny, read by the page).
// Status `cc` (public feed: site kinds and engine names only, never an address): rows = per kind [rows, with a count]
// (the share Alex asked for); eng = per engine, Reddit threads seen [n, count anywhere, count at the start].
const CC_TTL = 12 * 3600e3, CC_WAIT = 4000, CC_MAX_IDS = 40;
const CCM = new Lru(6000); // "kind|site|id" -> {t, v: count | null}
const CCH = new Lru(500); // host -> {t, v: 1 Discourse / Lemmy answered, null not one}: a host that isn't one is asked once a day
const CCR = {}; // kind -> [rows, with a count]
const CCE = {}; // engine -> [reddit threads, count anywhere, count at the start]
const CCX = {}; // kind -> last failing answers [{s: status, h: first 200 letters, n}] (hn / discourse / lemmy), no address, no search text
const CCF = {}; // engine -> { result field name: Reddit threads whose count sat in it }
const CC_SE = { "stackoverflow.com": "stackoverflow", "superuser.com": "superuser", "serverfault.com": "serverfault", "askubuntu.com": "askubuntu", "mathoverflow.net": "mathoverflow.net", "stackapps.com": "stackapps" };
const CC_LEMMY = /^(?:lemmy\.[\w.-]+|[\w.-]+\.lemmy\.[\w.-]+|sh\.itjust\.works|programming\.dev|lemm\.ee|beehaw\.org|feddit\.[\w.]+|lemmy\.world|lemmy\.ml|lemmy\.ca|lemmy\.dbzer0\.com|discuss\.tchncs\.de|slrpnk\.net|sopuli\.xyz|infosec\.pub|startrek\.website|midwest\.social|hexbear\.net|lemmygrad\.ml)$/;

// A thread address -> what to ask for it, or null (not a thread we can count)
export const ccKey = (url) => {
  let u; try { u = new URL(url); } catch { return null; }
  const h = u.hostname.toLowerCase().replace(/^(?:www|m|old|new)\./, ""), p = u.pathname;
  let m;
  if (/(^|\.)reddit\.com$/.test(h)) return /^\/r\/[^/]+\/comments\//.test(p) ? { kind: "reddit" } : null;
  if ((m = /^\/questions\/(\d+)/.exec(p))) {
    if (CC_SE[h]) return { kind: h === "stackoverflow.com" ? "stackoverflow" : "stackexchange", site: CC_SE[h], id: m[1] };
    const s = /^([a-z0-9-]+)\.stackexchange\.com$/.exec(h);
    if (s && s[1] !== "meta") return { kind: "stackexchange", site: s[1], id: m[1] };
  }
  if (h === "news.ycombinator.com") { const id = p === "/item" ? u.searchParams.get("id") : ""; return id && /^\d{1,10}$/.test(id) ? { kind: "hn", id } : null; }
  if ((m = /^\/post\/(\d{1,10})\/?$/.exec(p)) && CC_LEMMY.test(h)) return { kind: "lemmy", site: h, id: m[1] };
  // Discourse: /t/<slug>/<id>[/<post>] or /t/<id>[/<post>]
  if ((m = /^\/t\/([^/]+)(?:\/(\d{1,9}))?(?:\/\d+)?\/?$/.exec(p))) { const id = /^\d{1,9}$/.test(m[1]) ? m[1] : m[2]; if (id) return { kind: "discourse", site: h, id }; }
  if (/(^|\.)quora\.com$/.test(h)) return { kind: "quora" };
  if (/(^|\.)github\.com$/.test(h) && /\/discussions\/\d+/.test(p)) return { kind: "github" };
  return { kind: "other" };
};
const ccMk = (k) => `${k.kind}|${k.site || ""}|${k.id}`;
const ccNum = (x) => (Number.isFinite(+x) && +x >= 0 && x !== null && x !== "" ? Math.round(+x) : null);
const ccJson = (t) => { try { return JSON.parse(t); } catch { return null; } };

// Stack Exchange: one call per site for every id not cached (key-less quota is per IP: the cache keeps it small)
const ccSe = async (site, ids) => {
  const r = await net(`https://api.stackexchange.com/2.3/questions/${ids.join(";")}?site=${encodeURIComponent(site)}&pagesize=100&filter=default`, { accept: "application/json", timeout: CC_WAIT });
  const j = r.status === 200 ? ccJson(r.text) : null;
  const got = new Map((j && Array.isArray(j.items) ? j.items : []).map((x) => [String(x.question_id), ccNum(x.answer_count)]));
  for (const id of ids) memoPut(CCM, ccMk({ kind: "se", site, id }), j ? (got.has(id) ? { n: got.get(id) } : null) : null, CC_TTL);
};
const ccOne = async (k) => {
  let url, pick;
  if (k.kind === "hn") { url = `https://hacker-news.firebaseio.com/v0/item/${k.id}.json`; pick = (j) => ccNum(j && j.descendants); }
  else if (k.kind === "discourse") { url = `https://${k.site}/t/${k.id}.json`; pick = (j) => { const n = ccNum(j && j.posts_count); return n == null || n < 1 ? null : n - 1; }; }
  else if (k.kind === "lemmy") { url = `https://${k.site}/api/v3/post?id=${k.id}`; pick = (j) => ccNum(j && j.post_view && j.post_view.counts && j.post_view.counts.comments); }
  else return;
  if (k.kind !== "hn") {
    const hh = memoHit(CCH, k.site, 864e5);
    if (hh && !hh.v) return;
    if (!(await publicUrl(url))) { memoPut(CCH, k.site, null, 864e5); return; }
  }
  const r = await net(url, { accept: "application/json", timeout: CC_WAIT, max: 400_000, redirect: "manual" });
  const j = r.status === 200 ? ccJson(r.text) : null, n = j ? pick(j) : null;
  if (n == null) { // the reason a count is missing, for the feed (task 262)
    const a = CCX[k.kind] || (CCX[k.kind] = []);
    a.push({ s: r.status, h: String(r.text || "").replace(/https?:\/\/\S+/g, "<url>").replace(/\s+/g, " ").slice(0, 200), j: !!j });
    if (a.length > 3) a.shift();
  }
  if (k.kind !== "hn" && r.status) memoPut(CCH, k.site, j && n != null ? 1 : null, 864e5); // HTML or no such field: not one
  memoPut(CCM, ccMk(k), n != null ? { n } : null, CC_TTL);
};
const ccCached = (k) => { const e = memoHit(CCM, ccMk(k.kind === "stackoverflow" || k.kind === "stackexchange" ? { kind: "se", site: k.site, id: k.id } : k), CC_TTL); return e ? (e.v ? e.v.n : null) : undefined; };

// urls: forum rows' addresses; have: those whose count the page already read from the engine's text (counted only).
// -> { url: count } for the ones found. Waits at most CC_WAIT; what arrives later is cached for the next ask.
export const ccFor = async (urls, have = []) => {
  const out = {}, todo = [], se = new Map();
  const hv = new Set(have);
  for (const u of [...new Set([...urls, ...have])].slice(0, CC_MAX_IDS)) {
    const k = ccKey(u);
    if (!k) continue;
    const row = CCR[k.kind] || (CCR[k.kind] = [0, 0]);
    row[0]++;
    if (hv.has(u)) { row[1]++; continue; }
    if (!k.id) continue;
    const c = ccCached(k);
    if (c !== undefined) { if (c != null) { out[u] = c; row[1]++; } continue; }
    todo.push([u, k]);
    if (k.site && (k.kind === "stackoverflow" || k.kind === "stackexchange")) { const a = se.get(k.site) || []; if (!a.includes(k.id)) a.push(k.id); se.set(k.site, a); }
  }
  if (!todo.length) return out;
  const runs = [...se].map(([site, ids]) => shareRun(`cc:se:${site}:${ids.join(";")}`, () => ccSe(site, ids.slice(0, 100))));
  for (const [, k] of todo) if (!k.site || !(k.kind === "stackoverflow" || k.kind === "stackexchange")) runs.push(shareRun(`cc:${ccMk(k)}`, () => ccOne(k)));
  let timer;
  await Promise.race([Promise.allSettled(runs), new Promise((r) => { timer = setTimeout(r, CC_WAIT + 500); if (timer.unref) timer.unref(); })]);
  clearTimeout(timer);
  for (const [u, k] of todo) { const c = ccCached(k); if (c != null) { out[u] = c; CCR[k.kind][1]++; } }
  return out;
};

// Probe (task 167 part 1): which engines' Reddit results carry a comment count anywhere, and where. Read at the results
// hook from every text field of the result (degoog keeps one engine's snippet per result: `source`).
const CC_COUNT = /(\d[\d,.]*[kKmM]?)\+?\s+(?:comments?|replies|reply)\b/i;
export const ccProbe = (result) => {
  for (const r of (result && Array.isArray(result.results) ? result.results : []).slice(0, 50)) {
    try {
      if (!r || !r.url || !/^https?:\/\/(?:[\w-]+\.)?reddit\.com\/r\/[^/]+\/comments\//i.test(r.url)) continue;
      const eng = String(r.source || (Array.isArray(r.sources) && r.sources[0]) || "?").slice(0, 24).toLowerCase();
      const ents = Object.entries(r).filter(([k, v]) => typeof v === "string" && k !== "url" && k !== "thumbnail" && v.length < 4000);
      const hit = ents.filter(([, v]) => CC_COUNT.test(v)).map(([k]) => k.slice(0, 20));
      const any = hit.length > 0, start = !!commentCut(String(r.snippet || ""));
      const o = CCE[eng] || (CCE[eng] = [0, 0, 0]);
      if (any) { const f = CCF[eng] || (CCF[eng] = {}); for (const k of hit) f[k] = (f[k] || 0) + 1; }
      o[0]++; if (any) o[1]++; if (start) o[2]++;
    } catch {}
  }
};
export const ccStatus = () => ({ rows: { ...CCR }, eng: { ...CCE }, fld: { ...CCF }, err: { ...CCX } });
