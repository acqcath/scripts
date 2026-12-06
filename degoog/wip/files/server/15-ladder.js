// ----- server/15-ladder.js: shadow probe for the top box's "always a snippet" lookup ladder (SNIPPETS.md 2026-12-06) -----
// GATE v195: does reading the top pages' own text give the card facts where the result snippets don't, and how slow is
// it? SHADOW: nothing shown changes. At idle (never while a search runs, same wait as the SEO drain) each Web search
// that asked /glance is replayed once on the text of its top 3 result pages (fetched like quick view, browser
// fingerprint retry), with the same model, prompt and grounding check (glanceParse against the pages' text).
// Status `ladder`: n searches, snip = cards from snippets, page = cards from page text, gain = page only, lost =
// snippets only, p = one-sided sign test of gain vs lost, fetch/model ms medians, median fact counts, blocked/fetched
// pages (blocked = HTTP refusal, or a page whose title shares no word with its result's title: a robot check).
// Memory only: searches are never stored.
const LADQ = [], LAD = { n: 0, snip: 0, page: 0, gain: 0, lost: 0, fetched: 0, blocked: 0, fMs: [], mMs: [], facts: [] };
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
const ladPage = async (r) => {
  if (!r.u || !(await publicUrl(r.u).catch(() => false))) return null;
  const h = hostOf(r.u);
  if (hostBlocked(h)) { LAD.fetched++; LAD.blocked++; return null; } // a host skipped for blocking (v196) counts as blocked, unfetched
  const t0 = Date.now();
  const x = await net(r.u, { timeout: 6000, max: 3_000_000, accept: "text/html,application/xhtml+xml", headers: QV_UA, imp: true });
  ladPush(LAD.fMs, Date.now() - t0); LAD.fetched++;
  hostMark(h, pageBlocked(x.status, x.text, r.t));
  if (ladBlocked(x.status, x.text, r.t)) { LAD.blocked++; return null; }
  const s = ladText(x.text);
  return s.length >= 200 ? { t: r.t, u: r.u, s } : null;
};
const ladStep = async () => {
  const j = LADQ.shift();
  if (!j) return false;
  const pages = (await Promise.all(j.rs.map(ladPage))).filter(Boolean);
  let v = null;
  if (pages.length) {
    const t0 = Date.now();
    const t = await glAsk([{ role: "system", content: GLANCE_SYS }, { role: "user", content: `Search: ${j.q}\n\nResults:\n${pages.map((p, i) => `${i + 1}. ${p.t}: ${p.s}`).join("\n\n")}` }], 300);
    if (t == null) return true; // no model right now: this search isn't counted
    ladPush(LAD.mMs, Date.now() - t0);
    v = glanceParse(t, pages);
  }
  LAD.n++; if (j.snip) LAD.snip++; if (v) LAD.page++; if (v && !j.snip) LAD.gain++; if (!v && j.snip) LAD.lost++;
  ladPush(LAD.facts, [j.sf, v && v.facts ? v.facts.length : 0]);
  return true;
};
const ladderKick = () => {
  if (LAD_RUN) return;
  LAD_RUN = (async () => { while (LADQ.length) { while (SEO_BUSY || Date.now() - LAST_SEARCH < 15000) await seoSleep(15000); if (!(await ladStep())) break; } })().catch(() => {}).finally(() => { LAD_RUN = null; });
};
export const ladderQueue = (q, rs, v) => { if (LADQ.length >= 50) return; LADQ.push({ q, rs: rs.slice(0, 3), snip: !!v, sf: v && v.facts ? v.facts.length : 0 }); ladderKick(); };
export const ladderStatus = () => ({ n: LAD.n, snip: LAD.snip, page: LAD.page, gain: LAD.gain, lost: LAD.lost, p: ladSign(LAD.gain, LAD.lost), fetchMs: median(LAD.fMs), modelMs: median(LAD.mMs), snipFacts: median(LAD.facts.map((f) => f[0])), pageFacts: median(LAD.facts.map((f) => f[1])), blocked: `${LAD.blocked}/${LAD.fetched}`, q: LADQ.length });
