// ----- server/10-pers-record.js: Personalized results: the switch (PERSONAL) and the recorder (searches, opens) -----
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
