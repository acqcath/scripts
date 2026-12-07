// ----- server/15-ladder.js: shadow probe for the top box's "always a snippet" lookup ladder (SNIPPETS.md 2026-12-06) -----
// GATE v195: does reading the top pages' own text give the card facts where the result snippets don't, and how slow is
// it? SHADOW: nothing shown changes. At idle (never while a search runs, same wait as the SEO drain) each Web search
// that asked /glance is replayed once on the text of its top 3 result pages (fetched like quick view, browser
// fingerprint retry), with the same model, prompt and grounding check (glanceParse against the pages' text).
// Status `ladder`: n searches, snip = cards from snippets, page = cards from page text, gain = page only, lost =
// snippets only, p = one-sided sign test of gain vs lost, fetch/model ms medians, median fact counts, blocked/fetched
// pages (blocked = HTTP refusal, or a page whose title shares no word with its result's title: a robot check).
// Memory only: searches are never stored.
// v205 (NEXT task 11): counts persist across restarts (server/16-probe.js ctrSave/ctrLoad: counts only, never a
// search); the fixed probe searches (16-probe.js) count in their own bucket LADP (status `ladder.pr`), the installer's
// self-check searches nowhere
const ladNew = () => ({ n: 0, snip: 0, page: 0, gain: 0, lost: 0, fetched: 0, blocked: 0, fMs: [], mMs: [], facts: [] });
const LADQ = [], LAD = ladNew(), LADP = ladNew();
let LAD_RUN = null;
const ladPush = (a, v) => { a.push(v); if (a.length > 100) a.shift(); };
export const ladWords = (t) => new Set(String(t || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
export const ladText = (html) => {
  const m = /<(article|main)\b[\s\S]*?<\/\1>/i.exec(html);
  const b = (m ? m[0] : (/<body\b[\s\S]*<\/body>/i.exec(html) || [html])[0]).replace(/<(script|style|noscript|svg|nav|header|footer|aside|form)\b[\s\S]*?<\/\1>/gi, " ");
  return ldStrip(b).replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim().slice(0, 3500);
};
// v196: the robot-check rule is shared with every page fetch (pageBlocked, server/04-pages.js); here any non-page
// answer counts too (the v195 probe's meaning of blocked)
export const ladBlocked = (status, html, resTitle) => status !== 200 || !html || pageBlocked(status, html, resTitle);
// one-sided sign test: P(at least `g` of the g+l disagreements go the page's way | both ways equally likely)
export const ladSign = (g, l) => { const n = g + l; if (!n) return null; let p = 0, c = 1; for (let k = 0; k <= n; k++) { if (k >= g) p += c; c = (c * (n - k)) / (k + 1); } return +(p / 2 ** n).toFixed(4); };
const ladPage = async (r, L = LAD) => {
  if (!r.u || !(await publicUrl(r.u).catch(() => false))) return null;
  const h = hostOf(r.u);
  if (hostBlocked(h)) { L.fetched++; L.blocked++; return null; } // a host skipped for blocking (v196) counts as blocked, unfetched
  const t0 = Date.now();
  const x = await net(r.u, { timeout: 6000, max: 3_000_000, accept: "text/html,application/xhtml+xml", headers: QV_UA, imp: true });
  ladPush(L.fMs, Date.now() - t0); L.fetched++;
  hostMark(h, pageBlocked(x.status, x.text, r.t));
  if (ladBlocked(x.status, x.text, r.t)) { L.blocked++; return null; }
  const s = ladText(x.text);
  return s.length >= 200 ? { t: r.t, u: r.u, s } : null;
};
const ladStep = async () => {
  const j = LADQ.shift();
  if (!j) return false;
  const L = j.p ? LADP : LAD;
  const pages = (await Promise.all(j.rs.map((r) => ladPage(r, L)))).filter(Boolean);
  let v = null;
  if (pages.length) {
    const t0 = Date.now();
    const t = await glAsk([{ role: "system", content: GLANCE_SYS }, { role: "user", content: `Search: ${j.q}\n\nResults:\n${pages.map((p, i) => `${i + 1}. ${p.t}: ${p.s}`).join("\n\n")}` }], 300);
    if (t == null) return true; // no model right now: this search isn't counted
    ladPush(L.mMs, Date.now() - t0);
    v = glanceParse(t, pages);
  }
  L.n++; if (j.snip) L.snip++; if (v) L.page++; if (v && !j.snip) L.gain++; if (!v && j.snip) L.lost++;
  ladPush(L.facts, [j.sf, v && v.facts ? v.facts.length : 0]);
  ctrSave();
  return true;
};
const ladderKick = () => {
  if (LAD_RUN) return;
  LAD_RUN = (async () => { while (LADQ.length) { while (SEO_BUSY || Date.now() - LAST_SEARCH < 15000) await seoSleep(15000); if (!(await ladStep())) break; } })().catch(() => {}).finally(() => { LAD_RUN = null; });
};
// v212 (NEXT task 1, GATE v195's kill signal met on 2026-12-07: n 67, gain 5 vs lost 36, blocked 127/200 > half of
// fetched): page reading is not built, so the shadow stops fetching pages and running the model at idle (PC GPU time
// for a decided question). The counts stay on the feed as they were (CUTS.md: set LAD_OFF false to measure again).
const LAD_OFF = true;
export const ladderQueue = (q, rs, v) => { if (LAD_OFF) return; const k = probeKind(q); if (LADQ.length >= 50 || k === "self") return; LADQ.push({ q, rs: rs.slice(0, 3), snip: !!v, sf: v && v.facts ? v.facts.length : 0, p: k === "probe" }); ladderKick(); };
const ladSum = (L) => ({ n: L.n, snip: L.snip, page: L.page, gain: L.gain, lost: L.lost, p: ladSign(L.gain, L.lost), blocked: `${L.blocked}/${L.fetched}` });
export const ladderStatus = () => ({ pr: ladSum(LADP), n: LAD.n, snip: LAD.snip, page: LAD.page, gain: LAD.gain, lost: LAD.lost, p: ladSign(LAD.gain, LAD.lost), fetchMs: median(LAD.fMs), modelMs: median(LAD.mMs), snipFacts: median(LAD.facts.map((f) => f[0])), pageFacts: median(LAD.facts.map((f) => f[1])), blocked: `${LAD.blocked}/${LAD.fetched}`, q: LADQ.length });
