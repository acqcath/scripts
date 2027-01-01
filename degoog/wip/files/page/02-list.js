// ----- page/02-list.js: list pass (Web): dedupe, site prefs, folds; tab/relevance passes; HD images; row() cleans one result -----
// ===== List pass (Web tab): dedupe -> site prefs -> 2 per site with folds, planned by core.js before paint =====
// Public suffix list: /public/ct/psl.<hash>.js, loaded with defer before this module, sets window.CT_PSL.
// If it failed to load, sites are whole host names (never a guessed suffix).
let PSL0;
const PSL = () => (PSL0 !== undefined ? PSL0 : (PSL0 = typeof window.CT_PSL === "string" && window.CT_PSL ? CT.pslParse(window.CT_PSL) : null));
// Parsed while the page waits for degoog's first results (idle time), not in the first results pass (~5-13 ms there)
idle(() => { try { PSL(); } catch {} });
// Hide per site: this browser's copy of your choices in degoog's lists ({domain: choice}), refreshed from the server on
// each page load. degoog already applied them on the server; the page hides those sites on later endless-scroll pages
// too. stored Prefer/Lower entries are ignored (order is the server's alone).
const SITES_KEY = "ct-sites";
let SITES = {};
try { const c = JSON.parse(localStorage.getItem(SITES_KEY) || "null"); if (c && typeof c === "object") SITES = c; } catch {}
const saveSites = () => { try { localStorage.setItem(SITES_KEY, JSON.stringify(SITES)); } catch {} };
// Sites lowered by the anti-SEO checks ("auto" in the menu), and whether those checks are on (Settings)
// Also: will ai-summary answer (a model set, not off, "only for questions"?), so its spot is kept only when it will come
// and the currency rates for the answer card (fx: the ECB's, plus ExchangeRate-API's as fx.o for the rest)
let SITES_AUTO = [], SEO_ON = false, AI_ON = { on: false }, FX = null, FOLD = null, WEAK = null;
try { const c = JSON.parse(localStorage.getItem("ct-sites-auto") || "null"); if (c && Array.isArray(c.auto)) { SITES_AUTO = c.auto; SEO_ON = !!c.seo; if (c.ai) AI_ON = c.ai; if (c.fx && (c.fx.rates || c.fx.o)) FX = c.fx; if (typeof c.fold === "number") FOLD = c.fold; if (typeof c.weak === "number") WEAK = c.weak; } } catch {}
const takeSites = (j) => {
  if (!j || !j.sites || typeof j.sites !== "object") return;
  SITES = j.sites; saveSites();
  SITES_AUTO = Array.isArray(j.auto) ? j.auto : []; SEO_ON = !!j.seo; AI_ON = j.ai && typeof j.ai === "object" ? j.ai : { on: false };
  if (j.fx && (j.fx.rates || j.fx.o)) FX = j.fx;
  FOLD = typeof j.fold === "number" ? j.fold : null; // the fold line from the eval
  WEAK = typeof j.weak === "number" ? j.weak : null; // under it = a weak score, a sign only
  try { localStorage.setItem("ct-sites-auto", JSON.stringify({ auto: SITES_AUTO, seo: SEO_ON, ai: AI_ON, fx: FX, fold: FOLD, weak: WEAK })); } catch {}
};
bridge("sites", {}).then(takeSites).catch(() => {});
// Only whole-site entries count here (a line for one subdomain is left to degoog's own filter)
const sitePrefs = () => { const o = {}; for (const [d, v] of Object.entries(SITES)) if (v === "hide" && siteOf(d) === d) o[d] = v; return o; };
const planned = new WeakSet();
let LP = null;
// News / Science / Forums: off-kind results (core tabLow) move to the end of the batch degoog just inserted, before
// paint; the same title twice from one site shows once. Web keeps everything (listPass does its own ordering).
const tabPlanned = new WeakSet();
let TP = { key: "", seen: new Map(), titles: new Map() };
const tabPass = () => {
  if (webTab) return;
  let tab = "";
  try { const t = new URL(location.href).searchParams.get("type") || ""; tab = /news/.test(t) ? "news" : /science/.test(t) ? "science" : /forum/.test(t) ? "forums" : ""; } catch {}
  if (!tab) return;
  const list = document.getElementById("results-list");
  if (!list) return;
  const fresh = [...list.children].filter((el) => el.classList.contains("result-item") && !tabPlanned.has(el));
  if (!fresh.length) return;
  const key = searchId();
  // titles: host|title -> the element showing it. ("everything disappeared for a sec ...
  // absolutely blank results"): degoog drawing the same search's results again (new elements) found every title
  // "already shown" by the elements it had just removed and hid them all. A copy is only a copy of one still on the page.
  if (TP.key !== key) TP = { key, seen: new Map(), titles: new Map() };
  const low = [];
  for (const el of fresh) {
    tabPlanned.add(el);
    if (el.style.display === "none") continue;
    const a = el.querySelector("a.result-title");
    if (!a) continue;
    let h = "";
    h = hostOf(resultUrl(el));
    const t = (a.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    const was = TP.titles.get(`${h}|${t}`);
    if (was && was !== el && was.isConnected) { el.style.display = "none"; el.dataset.ctDup = "1"; continue; }
    TP.titles.set(`${h}|${t}`, el);
    // Off-kind for this tab, or about something else entirely (no word of the search anywhere in it): moves down
    if (CT.tabLow(tab, h, a.textContent, TP.seen)) low.push(el);
  }
  const last = fresh[fresh.length - 1];
  if (low.length && low.length < fresh.length) { let at = last; for (const el of low) { if (el !== at) at.after(el); at = el; } }
};
// One folded row, at the very bottom (SPEC.md Results and folding, the user: "it would be at the bottom of the page
// and would only show if there were too few results"). Folded results (off-topic: ctUnrel; duplicates: ctDup) stay
// hidden where they ranked; no row mid-list or per batch. The row "N folded · off-topic, duplicates" goes at the very
// end once endless scroll truly ran out: on list tabs degoog removes its "more" line (.degoog-infinite,
// infinite-scroll.tsx teardownInfinite: no next page, or the next page came back empty) and it stays gone 600 ms; on
// Images/Videos (mediaEnd) its sentinel sits in reach with no load running and no card has come for 1.5 s. One tap
// restores them in place; the row stays where it was on screen (the page is scrolled by what opened above it).
// st: { key, out: [elements], why: Map(el -> "u" | "d"), row, open, since }
// why "x" = it lacks what the search insists on; st.miss = what (the row says it: 'without "i luv argu"')
const ufNew = (key) => ({ key, out: [], why: new Map(), row: null, open: false, since: 0, lab: null, miss: new Set() });
const UF = ufNew("");
const ufFlag = (w) => (w === "d" ? "ctDup" : "ctUnrel");
const ufAdd = (st, els, why) => { const k = searchId(); if (st.key !== k) { st.row?.remove(); Object.assign(st, ufNew(k)); } for (const el of els) if (!st.why.has(el) && !el.dataset.ctHide) { st.why.set(el, why); st.out.push(el); } };
const ufRow = (st, cls) => {
  const row = mk("div", `ct-fold ct-fold-unrel ct-fold-end${cls ? " " + cls : ""}`);
  const b = mk("button", "ct-fold-b", "");
  b.type = "button"; b.setAttribute("aria-expanded", "false");
  row.append(b);
  st.lab = () => {
    const n = st.out.length, ks = ["x", "u", "d"].filter((w) => st.out.some((el) => st.why.get(el) === w)).map((w) => (w === "d" ? (n > 1 ? "duplicates" : "duplicate") : w === "x" ? [...st.miss].join(", ") : "off-topic"));
    const text = st.open ? `Hide ${n} folded` : `${n} folded · ${ks.join(", ")}`;
    // (⚠ the page froze): lab runs in every DOM-change pass, so it writes ONLY when what it says changed. Writing
    // the same words again is itself a DOM change, which ran the pass again, forever (the browser's "page is slowing
    // down"). The rule for anything a pass redraws.
    if (b.firstChild && b.firstChild.textContent === text) return;
    b.replaceChildren(text, mk("span", st.open ? "ct-chev ct-chev-up" : "ct-chev", "⌄"));
    b.setAttribute("aria-expanded", String(st.open));
  };
  b.addEventListener("click", () => {
    const y0 = row.getBoundingClientRect().top;
    st.open = !st.open;
    st.out.forEach((el, n) => { const f = ufFlag(st.why.get(el)); if (st.open) { el.style.display = ""; delete el.dataset[f]; fadeIn(el, n); } else { el.style.display = "none"; el.dataset[f] = "1"; } });
    const dy = row.getBoundingClientRect().top - y0;
    if (dy) scrollBy(0, dy);
    st.lab();
  });
  st.lab();
  return row;
};
// List tabs (Web, Forums, News, Science): run in every pass and once more after the 600 ms wait
// how long the results must stay still before the folded row shows (a test sets CT_UF_MS, like CT_SLOT_MS)
const UF_MS = globalThis.CT_UF_MS || 600;
const ufCheck = () => {
  const key = searchId();
  if (UF.key !== key) { UF.row?.remove(); Object.assign(UF, ufNew(key)); }
  const list = document.getElementById("results-list");
  if (!list) return;
  if (!UF.open) UF.out = UF.out.filter((el) => el.isConnected && el.style.display === "none");
  if (!UF.out.length) { UF.row?.remove(); UF.row = null; return; }
  if (document.querySelector(".degoog-infinite")) { UF.since = 0; if (UF.row && !UF.open) { UF.row.remove(); UF.row = null; } return; }
  const now = performance.now();
  if (!UF.since) { UF.since = now; setTimeout(() => { try { ufCheck(); } catch {} }, UF_MS + 50); return; }
  if (now - UF.since < UF_MS) return;
  if (!UF.row) UF.row = ufRow(UF); else UF.lab();
  if (list.lastElementChild !== UF.row) list.append(UF.row);
};
// Relevance, one rule for every topic and tab (core related): a result that shows no sign of being about the
// search (none of its words, one engine only, not an identifier lookup's top 3) goes to the end of the batch it came
// in, hidden where it ranked and offered in the one row at the very bottom (ufCheck). Decided before paint; nothing is
// filtered by topic.
const relPlanned = new WeakSet();
// the fold line comes from the eval (server/13 foldLine via /sites: the highest answer-AI score whose calibrated
// P(on topic) on TREC DL 2019 is <= 0.05, else the lowest calibrated block's top; status eval.rel.fold/lowOff). At or
// below it a result isn't about the search (the first result too, since v146); no line yet = the AI folds nothing.
// -1 = the server found the page has what the search leaves out in words ("headphones without bluetooth":
// a Bluetooth pair; server/11 notFold): never about the search, whatever the line
const aiAbout = (p) => !(p < 0) && (FOLD == null || p > FOLD);
// (relevance on every tab and box: off-topic pictures showed on searches they had nothing to do with, their
// titles sharing a word with the search): the same line for every box's items and every Images/Videos card. A set
// where it would drop more than half of the scored items isn't judged by it (the line was drawn on web pages; a
// picture's short title may score lower overall): those keep the word rule only.
// Task 372: not in a search whose earlier items passed (aiKnown: relPass's whole-search rule): there a set that is
// mostly below the line is filler and folds
const aiKeep = (xs, get, known = aiKnown()) => { const sc = xs.filter((x) => typeof get(x) === "number"), low = sc.filter((x) => !aiAbout(get(x))); return low.length && (known || low.length * 2 <= sc.length) ? xs.filter((x) => !low.includes(x)) : xs; };
const aiKnown = () => RP.key === searchId() && (RP.ok >= 2 || (RP.ok >= 1 && !!RP.core && RP.core.length > 0));
// a weak score (under server/13 weakLine) folds nothing by itself: a right shop page can score that low
const aiWeak = (ai) => WEAK != null && !!ai && typeof ai.p === "number" && ai.p < WEAK;
// ok = results that passed so far; all = every result judged so far (mainTopic reads them)
const rpNew = (key) => ({ key, n: 0, ok: 0, rel: [], all: [], core: null, txt: [] });
let RP = rpNew("");
// Task 69 slice 10 (i; Alex 2026-12-10: same input -> same page): a first load whose reranker missed rankWait has no
// verdicts on the results (a reload reads them from the server's cache and folds). The page asks /rel once per search
// (the same run's scores, waited for fully); when they arrive the results are judged again with them, so the first
// load ends the way a reload draws it. Folds only more, never shows a folded result again.
const RL = { key: "" };
const relLate = (fresh) => {
  const key = searchId();
  if (RL.key === key || curType() !== "web" || fresh.some((el) => AIW.has(aiKey(resultUrl(el))))) return;
  RL.key = key;
  let q = ""; q = qRaw();
  if (!q || pageOf() > 1) return;
  bridge("rel", { q }).then((j) => {
    if (searchId() !== key || !j || !Array.isArray(j.r)) return;
    for (const [u, p] of j.r) if (typeof p === "number") AIW.set(aiKey(u), { p, best: null });
    RP = rpNew("");
    for (const el of document.querySelectorAll("#results-list > .result-item")) relPlanned.delete(el);
    safe("rel", relPass);
  }, () => {});
};
const relPass = () => {
  const list = document.getElementById("results-list");
  if (!list) return;
  const fresh = [...list.children].filter((el) => el.classList.contains("result-item") && !relPlanned.has(el));
  if (!fresh.length) return;
  const key = searchId();
  if (RP.key !== key) relLate(fresh);
  if (RP.key !== key) RP = rpNew(key);
  // Forums: every thread stays (the user); its own fold is per community (forumPass)
  if (curType() === "forums") { fresh.forEach((el) => relPlanned.add(el)); return; }
  // (task 159's exam): a result lacking what the search insists on (a quoted phrase, site:, a part code 3+
  // of the first 10 hold; server/11 exactFold, read by code, inline.js __ctMISSW) folds, and the row says what it
  // lacks. Only what THIS search insists on (the mark names a phrase, code or site: typed in it), and a batch never
  // folds all of its results.
  const MW = globalThis.__ctMISSW, tq = qRaw().toLowerCase();
  const mine = (m) => { const x = /^without (.+)$/.exec(m || ""), d = /^not on (.+)$/.exec(m || ""); return x ? tq.includes(x[1].toLowerCase()) : !!d && tq.includes(`site:${d[1]}`); };
  if (MW && MW.size) {
    const vis = fresh.filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped"));
    const xs = vis.filter((el) => mine(MW.get(aiKey(resultUrl(el)))));
    if (xs.length && xs.length < vis.length) {
      for (const el of xs) { relPlanned.add(el); el.style.display = "none"; el.dataset.ctUnrel = "1"; }
      ufAdd(UF, xs, "x");
      for (const el of xs) UF.miss.add(MW.get(aiKey(resultUrl(el))));
    }
  }
  // Words of the corrected search too, when degoog searched a typo fix ("Showing results for …")
  // (task 372): the typo answer as soon as it is in hand (it comes with the results: inline.js __ctFIXW), not only
  // once its line is drawn: that pass runs after this one, so the first batch was judged without the corrected word
  const fj = ready("fix", key);
  const fixQ = document.querySelector("#ct-fix a")?.textContent || (fj && (fj.fix || fj.dym)) || "";
  const words = [...new Set([...qWords, ...CT.relWords(fixQ)])];
  let q0 = "";
  q0 = meantQ(qRaw());
  if (!CT.relJudgeable(q0)) { fresh.forEach((el) => relPlanned.add(el)); return; }
  // The search's core words: those most of the results share ("dbr12" for "using dbr 12 on a pole"). A result needs
  // one of them, even when it shares a common word ("using") or the answer AI gave it a weak yes
  // Built from every result of this search so far, not one batch, and again while it is still empty: a first batch
  // that was small or mostly off-topic left the core empty for the whole search, so later off-topic results were
  // judged by the answer AI alone, which says yes to nearly anything for a made-up word (ten "commercial
  // property insurance" results in the middle of a one-word search, none folded)
  // a first batch under 5 is judged by what it has (core relCore: words all 3-4 hold; relPair: most of 2-4),
  // and both are asked again with each batch until 5 results are in. Only rows arriving now use them: a row already
  // shown never moves or goes.
  const grow = RP.txt.length < 5;
  if (grow || !RP.core || !RP.core.length) {
    for (const el of fresh) RP.txt.push(`${resultUrl(el)} ${el.querySelector("a.result-title")?.textContent || ""} ${el.querySelector(".result-snippet")?.textContent || ""}`);
    RP.core = CT.relCore(words, RP.txt);
  }
  // a two-word name or term the results write together (core relPair): a page naming one of its words is thin
  if (grow || RP.pair === undefined) RP.pair = [CT.relPair(q0, RP.txt), fixQ ? CT.relPair(fixQ, RP.txt) : null];
  const [pair, pairFix] = RP.pair || [];
  const core = RP.core || [];
  // (task 372, ⚑ "how does this happen": 20 trending videos, then adult ones, stayed under a one-word search): "a batch
  // never folds all of its results" is a rule for the whole search, not each batch. Once earlier batches of this search
  // showed what it is about (2+ results passed, or one and a core word), a later batch where every result fails (an
  // engine's or a later page's filler) folds like any other failed result; the first batch keeps the old rule
  const before = RP.ok, known = before >= 2 || (before >= 1 && core.length > 0);
  let out = [];
  for (const el of fresh) {
    relPlanned.add(el);
    if (el.style.display === "none" || el.classList.contains("ct-grouped")) continue;
    const pos = RP.n++;
    const a = el.querySelector("a.result-title");
    if (!a) continue;
    const r = { title: a.textContent || "", snippet: el.querySelector(".result-snippet")?.textContent || "" };
    const anchor = el.nextElementSibling?.classList.contains("ct-fold"); // a fold's anchor stays put
    // A result must name the search (one of its words, or a corrected search's) to stay: the answer AI can only
    // fold more (at or below FOLD), never keep one that names nothing of the search, and neither can several engines
    // returning it (the user: "fold regardless": ten insurance results in a one-word search went through on
    // the AI's yes and on two engines each). Results that use other words for the same topic come back in the
    // second look below (topicOf), so synonyms stay.
    const ai = AIW.get(aiKey(resultUrl(el)));
    if (ai) r.ai = true;
    const txt = `${resultUrl(el)} ${r.title} ${r.snippet}`;
    const coreOk = CT.matchShare(core, txt) > 0;
    if (!coreOk) r.core = false;
    const named = CT.matchShare(words, txt) > 0 || (qIdent && pos < 3);
    // The first result is judged like every other (a "DID" medical page and a store's home page sat at the top
    // of a politics question and a made-up word, both scored ~0 by the answer AI); a batch never folds all its results
    // a page on one word of a 3+ word search that the AI also scores low goes too, and shared topic words
    // don't bring it back (r.thin); also on one word of a two-word name the results write together
    r.weak = aiWeak(ai);
    r.not = !!ai && ai.p < 0; // shared topic words never bring it back
    r.thin = r.weak && !qIdent && CT.relThin(q0, txt, pair) && (!fixQ || CT.relThin(fixQ, txt, pairFix));
    RP.all.push(r);
    const ok = coreOk && named && (!ai || aiAbout(ai.p)) && !r.thin;
    if (ok) RP.ok++;
    if (anchor || ok) RP.rel.push(r);
    else out.push([el, r]);
  }
  // Second look: results that use other words for the same topic as the related ones stay (core topicOf)
  const failed = out;
  if (out.length) { const same = CT.topicOf(RP.rel, words); out = out.filter(([, r]) => r.thin || r.not || !same(r)); }
  const left = () => { const o = new Set(out.map(([el]) => el)); return fresh.filter((el) => !o.has(el) && el.style.display !== "none" && !el.classList.contains("ct-grouped")); };
  let shown = left();
  // nothing passed (no result holds a joined or misspelled word the engine understood by itself), or this whole
  // batch failed: the words can't judge, so the results do. Off the topic most of them share AND scored low = folded;
  // no shared topic or no score = all stay
  if (out.length && !known && (!RP.ok || !shown.length)) {
    const on = CT.mainTopic(RP.all);
    out = failed.filter(([, r]) => r.not || (on && r.weak && !on(r)));
    shown = left();
  }
  out = out.map(([el]) => el);
  if (!out.length || (!shown.length && !known)) return;
  for (const el of out) { el.style.display = "none"; el.dataset.ctUnrel = "1"; }
  ufAdd(UF, out, "u");
};
// Forums tab: each community shows its first thread; every other thread from it, from this page or any page
// loaded later, folds under that one line ("5+ more from r/ProtonMail"), hidden in the same pass it arrives in, so
// it never shows or moves anything. Each tap brings the next 5 in under the community, one level down; no folding
// back. One line per community for the whole search.
const forumStep = 5;
let FP = null;
const forumPass = () => {
  const list = document.getElementById("results-list");
  if (!list || curType() !== "forums") return;
  const key = searchId();
  if (!FP || FP.key !== key) FP = { key, seen: new WeakSet(), groups: new Map() };
  for (const el of list.querySelectorAll(":scope > .result-item")) {
    if (FP.seen.has(el)) continue;
    FP.seen.add(el);
    let u = null; try { u = new URL(resultUrl(el)); } catch { continue; }
    const h = hostOf(u), c = forumName(u, h) || h;
    const g = FP.groups.get(c);
    if (!g || !g.first.isConnected) { FP.groups.set(c, { first: el, last: el, els: [], shown: 0, row: null, b: null }); continue; }
    el.style.display = "none"; el.dataset.ctCap = "1";
    g.els.push(el);
    if (!g.row) {
      g.row = mk("div", "ct-fold"); g.b = mk("button", "ct-fold-b", ""); g.b.type = "button";
      g.b.append(mk("span", "ct-chev", "⌄")); g.row.append(g.b);
      g.b.addEventListener("click", () => {
        const next = g.els.slice(g.shown, g.shown + forumStep);
        for (const x of next) { g.row.before(x); x.style.display = ""; delete x.dataset.ctCap; x.classList.add("ct-sub"); fadeIn(x); }
        g.shown += next.length;
        if (next.length) g.last = next[next.length - 1];
        forumLab(g);
      });
    }
    if (!g.row.isConnected) g.last.after(g.row);
    forumLab(g);
  }
};
const forumLab = (g) => {
  const left = g.els.length - g.shown;
  g.row.style.display = left ? "" : "none";
  g.b.firstChild.textContent = left > forumStep ? `${forumStep}+ more from ` : `${left} more from `;
  g.b.firstChild.textContent += [...FP.groups].find(([, x]) => x === g)[0];
};
const listPass = () => {
  if (!webTab) return;
  const list = document.getElementById("results-list");
  if (!list) return;
  const fresh = [...list.querySelectorAll(".result-item")].filter((el) => !planned.has(el));
  if (!fresh.length) return;
  fresh.forEach((el) => planned.add(el));
  const key = searchId();
  // New search, or degoog redrew the whole list: start over
  if (!LP || LP.key !== key || !LP.first.isConnected) {
    list.querySelectorAll(".ct-fold").forEach((x) => x.remove());
    let q = "";
    q = qRaw();
    LP = { key, first: fresh[0], ctx: CT.listCtx(q, PSL(), sitePrefs()), pend: [] };
  }
  const items = [];
  for (const el of fresh) {
    if (junk(el)) continue;
    const a = el.querySelector("a.result-title");
    if (a) items.push({ el, url: resultUrl(el), ch: globalThis.__ctCHW?.get(aiKey(resultUrl(el))) || "", mass: !!globalThis.__ctSEOW?.has(aiKey(resultUrl(el))), title: a.textContent || "", snippet: (() => { const sn = el.querySelector(".result-snippet"), d = sn && sn.querySelector(".result-date"); return sn ? (sn.textContent || "").replace(d ? d.textContent : "", "").replace(/^\s*·\s*/, "") : ""; })() });
  }
  // Anti-SEO. Personalized results on: the first page's results go to the server, which adds the signs up per site
  // (worked out after this pass, so it never holds up drawing). the order itself is the server's (server/11
  // leadScore applies the lists, auto-Lowered sites and these same signs once); the page never moves a result.
  if (SEO_ON && PERS && !LP.seo && fresh[0] === LP.first && !/[?&]page=[2-9]/.test(key)) {
    LP.seo = true;
    const q = (() => { try { return keyURL(key).searchParams.get("q") || ""; } catch { return ""; } })();
    const seoItems = items.map((x) => ({ url: x.url, title: x.title, mass: x.mass, snippet: x.el.querySelector(".result-snippet")?.textContent || "" }));
    if (q && !q.startsWith("!") && seoItems.length >= 5) setTimeout(() => { try { const r = CT.seoSigns(seoItems, PSL()); bridge("seo", {}, JSON.stringify({ seen: r.seen, hit: r.hit })).catch(() => {}); } catch {} }, 0);
  }
  const p = CT.planPage(items, LP.ctx);
  const hide = (r, flag) => { r.el.style.display = "none"; r.el.dataset[flag] = "1"; };
  p.dups.forEach((r) => hide(r, "ctDup"));
  ufAdd(UF, p.dups.map((r) => r.el), "d"); // offered in the bottom row (fold, never hide)
  p.hidden.forEach((r) => hide(r, "ctHide"));
  p.capped.forEach((r) => hide(r, "ctCap")); // still usable as sitelinks, like v49
  for (const f of p.folds.values()) f.items.forEach((r) => hide(r, f.sim ? "ctSim" : "ctCap")); // copies never become sitelinks
  // Other versions of the one shown copy (papers): "PDF · HTML · v7 latest", drawn with the result
  for (const r of p.shown) if (r.alts.length) {
    const box = mk("div", "ct-alts");
    r.alts.forEach((x, i) => { if (i) box.append(" · "); const l = mk("a", "", x.label); l.href = x.url; box.append(l); });
    (r.el.querySelector(".result-snippet") || r.el.querySelector("a.result-title"))?.after(box);
  }
  for (const [site, f] of p.folds) { LP.pend.push({ site, label: f.label, sim: f.sim, after: f.after.el, els: f.items.map((r) => r.el) }); }
};
// A site's extra results (past the 2 per site) as its own box instead of "N more from <site>": when at least 2
// of them fit the search well enough to be worth the result the box pushes down (the answer AI's score x the text
// share vs that result's worth: CT.blockPick, the rule every box uses; how many = how many pass, up to 4) and they
// are different things, not one thread / one product told again (every title like the site's first: CT.vidSimilar).
// No AI scores, or nothing below to compare with: the fold line, as before. Returns the boxed elements + the box.
const siteBox = (f, els) => {
  if (!webTab || els.length < 2) return null;
  const fmt = fmtNow();
  if (!fmt) return null;
  const sc = (el) => AIW.get(aiKey(resultUrl(el)))?.p;
  let below = f.after.nextElementSibling;
  while (below && !(below.classList.contains("result-item") && below.style.display !== "none" && !below.classList.contains("ct-grouped"))) below = below.nextElementSibling;
  const bs = below ? sc(below) : undefined;
  if (typeof bs !== "number") return null;
  const pick = CT.blockPick(els.map((el) => ({ el, ai: sc(el) })), fmt.text, fmt.text * bs, LIST_MAX, 2);
  if (pick.length < 2) return null;
  const t0 = f.after.querySelector("a.result-title")?.textContent || "";
  if (pick.every((p) => CT.vidSimilar(t0, p.el.querySelector("a.result-title")?.textContent || ""))) return null;
  const label = f.label || f.site;
  const s = section("ct-site", `More from ${label}`);
  const row = mk("div", "ct-list");
  for (const p of pick) { const r = info(p.el); if (!r) continue; row.append(forumRow({ ...r, forum: label })); p.el.classList.add("ct-grouped"); }
  if (!row.children.length) { s.remove(); return null; }
  s.append(row);
  endOf(f.after).after(s);
  return Object.assign(pick.map((p) => p.el).filter((el) => el.classList.contains("ct-grouped")), { box: s });
};
// Folds go in after the boxes (sitelinks, Discussions) took what they use, in the same pass, so counts are final
const foldPass = () => {
  if (!LP || !LP.pend.length) return;
  const pend = LP.pend;
  LP.pend = [];
  for (const f of pend) {
    let els = f.els.filter((el) => el.isConnected && !el.classList.contains("ct-grouped"));
    if (!els.length || !f.after.isConnected || f.after.classList.contains("ct-grouped") || f.after.dataset.ctUnrel) continue;
    // a fold line or the site's own box ("More from <site>", Discussions-style), decided from the results'
    // signals, not a fixed rule (siteBox)
    // (a) ⚑ "why are there 2 appearances" (a shop-name search): a result that already shows its site's other
    // pages as sitelinks is that site's entry; a "More from <shop>" box or a "N more from <shop>" pill with the shop's
    // icon under it read as the shop a second time. Its leftovers become a plain "N more pages" line inside that entry.
    const own = !f.sim && !!f.after.querySelector(".ct-sl");
    // an entry with a "Search <site>" box reaches the rest of its own site from there, so that site's
    // leftovers stay out (no "N more pages" under it); other sites folded under it (look-alikes) still fold
    if (own && f.site !== "~alike" && f.after.querySelector(".ct-slq")) continue;
    const boxed = f.sim || own ? null : siteBox(f, els);
    if (boxed) { els = els.filter((el) => !boxed.includes(el)); if (!els.length) continue; f.after = boxed.box; }
    const row = mk("div", "ct-fold");
    const label = f.sim ? `+${els.length} similar page${els.length > 1 ? "s" : ""}` : own ? (f.site === "~alike" ? `${els.length} similar site${els.length > 1 ? "s" : ""}` : `${els.length} more page${els.length > 1 ? "s" : ""}`) : `${els.length} more from ${f.label || f.site}`;
    const b = mk("button", "ct-fold-b", label);
    b.type = "button";
    b.setAttribute("aria-expanded", "false");
    b.append(mk("span", "ct-chev", "⌄"));
    // the site's own icon leads the pill (the one its first result already loaded; put first by CSS order, so the
    // label stays the button's first child, which the toggles rewrite)
    const fav = !f.sim && !own && f.after.querySelector("img.result-favicon")?.getAttribute("src");
    if (fav) { const ic = mk("img", "ct-fold-ic"); ic.alt = ""; ic.src = fav; ic.onerror = () => ic.remove(); b.append(ic); }
    row.append(b);
    f.after.after(row);
    row.after(...els);
    // Tap: the folded results open in place under the line, smaller and set in under their site's first result (a
    // level below it, like sitelinks), folded away again from the top line (once open they could only be scrolled
    // past), or from "Show less" after the last one when the top line would be off screen there
    const keep = els.map((el) => ({ cap: el.dataset.ctCap, sim: el.dataset.ctSim }));
    const less = mk("div", "ct-fold ct-fold-less");
    const lb = mk("button", "ct-fold-b", "Show less");
    lb.type = "button"; lb.append(mk("span", "ct-chev ct-chev-up", "⌄"));
    less.append(lb);
    let open = false;
    const toggle = (fromBottom) => {
      open = !open;
      b.setAttribute("aria-expanded", String(open));
      if (open) {
        els.forEach((el) => { el.style.display = ""; delete el.dataset.ctCap; delete el.dataset.ctSim; el.classList.add("ct-sub"); fadeIn(el); });
        els[els.length - 1].after(less);
        b.firstChild.textContent = own ? `Hide ${els.length} page${els.length > 1 ? "s" : ""}` : `Hide ${els.length} from ${f.label || f.site}`;
        b.querySelector(".ct-chev").classList.add("ct-chev-up");
        // one button is enough while the top one can stay on screen: "Show less" only for a list taller than the screen
        if (less.getBoundingClientRect().bottom - row.getBoundingClientRect().top <= innerHeight) less.remove();
        return;
      }
      els.forEach((el, i) => { el.style.display = "none"; el.classList.remove("ct-sub"); if (keep[i].cap) el.dataset.ctCap = keep[i].cap; if (keep[i].sim) el.dataset.ctSim = keep[i].sim; });
      less.remove();
      b.firstChild.textContent = label;
      b.querySelector(".ct-chev").classList.remove("ct-chev-up");
      // folded from the bottom: the line you return to is put back on screen, so you carry on from there
      if (fromBottom) { const r = row.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) scrollBy(0, r.top - innerHeight / 3); }
    };
    b.addEventListener("click", () => toggle(false));
    lb.addEventListener("click", () => toggle(true));
  }
};

// HD thumbnails: only for hosts the plugin can upgrade, swapped in only once the sharp copy has loaded
const HD_HOST = /(^|\.)(ytimg\.com|bing\.com|mm\.bing\.net|imgs\.search\.brave\.com)$/i;
const canHD = (src) => {
  try {
    const u = new URL(src, location.href);
    const inner = u.pathname.includes("/api/proxy/image") ? u.searchParams.get("url") || "" : u.href;
    return HD_HOST.test(new URL(inner).hostname);
  } catch { return false; }
};
// News-tab layout (banner vs small thumbnail beside the text, class ct-lowres) is decided once, before paint, from
// what the address says: a host the plugin can upgrade (hdImg crossfades the sharp copy into the same box) or a
// size hint of 480px+ keeps the banner; anything else gets the thumbnail. v49 added ct-lowres after the picture
// loaded, which re-laid the card after paint. All recorded News pictures (steelers, nvidia) are bing.com th?w=234
// or Brave rs:fit:200, both upgradable, so they keep the banner.
const sizeHint = (src) => {
  try {
    const u = new URL(src, location.href);
    const inner = new URL(u.pathname.includes("/api/proxy/image") ? u.searchParams.get("url") || "" : u.href);
    const w = Number(inner.searchParams.get("w")) || Number((/\/rs:fit:(\d+)/.exec(inner.pathname) || [])[1]) || 0;
    return w;
  } catch { return 0; }
};
const lowres = (el, img) => { const src = img.getAttribute("src") || ""; if (!canHD(src) && sizeHint(src) < 480) el.classList.add("ct-lowres"); };
const hdImg = (img) => {
  // Wait for the small picture so its real size is known
  if (!img.complete) { img.addEventListener("load", () => hdImg(img), { once: true }); img.addEventListener("error", () => hdImg(img), { once: true }); return; }
  const nw = img.naturalWidth, nh = img.naturalHeight;
  // Size the picture actually fills on this screen (object-fit: cover), in real pixels
  const need = nw ? Math.ceil(Math.max(img.clientWidth, nh ? img.clientHeight * nw / nh : 0) * (window.devicePixelRatio || 1)) : 640;
  if (nw && need <= nw * 1.15) return; // already sharp at this size: no request at all
  const orig = img.getAttribute("src") || "";
  if (!canHD(orig)) return; // no bigger copy exists anywhere
  const probe = new Image();
  probe.onload = () => {
    const wrap = img.parentElement;
    // A frame degoog hid (small picture failed) stays hidden: showing it now would push the text over
    if (!(probe.naturalWidth > nw) || img.getAttribute("src") !== orig || !wrap || wrap.style.display === "none" || !img.isConnected) return;
    // Same-size crossfade: the sharp copy, decoded first, lies exactly over the small one (same box, same
    // object-fit) and fades in with opacity only, so nothing moves or blinks
    (probe.decode ? probe.decode() : Promise.resolve()).catch(() => {}).then(() => {
      if (!img.isConnected) return;
      probe.alt = "";
      probe.className = `${img.className} ct-hd`;
      wrap.append(probe);
    });
  };
  bridge("hd", { w: Math.min(1280, Math.max(160, need)), src: orig })
    .then((j) => { if (j && j.to) probe.src = j.to; })
    .catch(() => {});
};

const PHONE = matchMedia("(max-width: 767px)");
// Phone-style presentation (bottom sheet, sizes for reading at arm's length, tap targets) is for touch phones only; a
// desktop window squeezed narrow keeps the desktop look and only reflows what no longer fits (same query as custom.css)
const TOUCH = matchMedia("(max-width: 767px) and (pointer: coarse)");
// v50 cut: v49 fetched missing YouTube descriptions and appended them after the result was on screen. That
// grows the result (text changes, everything below moves) and it isn't sure to arrive, so no space can be kept for it.

// One shared watcher: runs a result's network work once it comes within ~1.5 screens
const work = new WeakMap();
const near = new IntersectionObserver((list) => {
  for (const e of list) {
    if (!e.isIntersecting) continue;
    near.unobserve(e.target);
    const f = work.get(e.target);
    work.delete(e.target);
    if (f) f();
  }
}, { rootMargin: "800px 0px" });

// A picture's identity: the real address inside degoog's image proxy, without size/quality settings
const newsPic = (el) => {
  if (el.dataset.ctNp) return;
  el.dataset.ctNp = "1";
  const inner = el.querySelector(".result-item-inner") || el;
  let w = el.querySelector(".result-thumbnail-wrap");
  const fav = el.querySelector(".result-favicon")?.getAttribute("src") || "";
  const tile = () => {
    if (!w) { w = mk("div", "result-thumbnail-wrap"); inner.prepend(w); }
    w.removeAttribute("style"); w.classList.add("ct-nopic"); w.replaceChildren();
    // icon size set on the picture itself: the tab's own picture rules (fill the frame) are more specific than any class
    if (fav) { const i = mk("img"); i.alt = ""; i.src = fav; i.onerror = () => i.remove(); for (const [k, v] of [["width", "32px"], ["height", "32px"], ["object-fit", "contain"], ["position", "static"], ["border-radius", "6px"]]) i.style.setProperty(k, v, "important"); w.append(i); } else w.append(mk("span", "ct-nopic-dot"));
  };
  const im = w && w.querySelector("img");
  if (!w || !im || w.style.display === "none") { tile(); return; }
  if (im.complete && im.getAttribute("src") && !im.naturalWidth) { tile(); return; }
  // failed later (after degoog's own retries and ours): the tile instead, in the same box, so nothing moves
  new MutationObserver((_, mo) => { if (w.style.display === "none") { mo.disconnect(); tile(); } }).observe(w, { attributes: true, attributeFilter: ["style"] });
};
const newsPics = new Map();
const picKey = (src) => {
  try {
    const u = new URL(src, location.href);
    const inner = new URL(u.pathname.includes("/api/proxy/image") ? u.searchParams.get("url") || "" : u.href);
    for (const p of ["w", "h", "qlt", "q", "quality", "width", "height", "pid", "c", "rs", "dpr", "o"]) inner.searchParams.delete(p);
    return inner.hostname + inner.pathname.replace(/\/rs:[^/]*\//, "/") + inner.search;
  } catch { return ""; }
};
// CJK opening brackets (「『（【《…) carry half a character of blank space before the mark, so a title or snippet
// that starts with one looks indented next to the others: pull that first mark back by its blank half (every browser;
// CSS text-spacing-trim isn't in Firefox/Zen)
const HANG = /^[\u3008\u300A\u300C\u300E\u3010\u3014\u3016\u3018\u301A\u301D\uFF08\uFF3B\uFF5B\uFF5F]/;
const hang = (box) => {
  if (!box || [...box.children].some((c) => c.classList.contains("ct-hang"))) return;
  let n = box.firstChild;
  while (n && n.nodeType === 3 && !n.data.trim()) n = n.nextSibling;
  if (!n || n.nodeType !== 3) return;
  n.data = n.data.replace(/^\s+/, "");
  if (!HANG.test(n.data)) return;
  const sp = mk("span", "ct-hang", n.data[0]);
  n.data = n.data.slice(1);
  box.insertBefore(sp, n);
};
// A site icon that fails to load (degoog's own swap to a letter doesn't always happen) is a blank outlined square next to
// the site name, on every tab: the site's letter on the same grey square as degoog's own
const favGuard = (el, site) => {
  const fi = el.querySelector("img.result-favicon");
  if (!fi || fi.dataset.ctFg) return;
  fi.dataset.ctFg = "1";
  const letter = () => {
    if (!fi.isConnected) return;
    const s = mk("span", "result-favicon result-favicon-fallback", ((site || hostOf(resultUrl(el)) || "").replace(/^www\./, "")[0] || "").toUpperCase());
    fi.replaceWith(s);
  };
  if (fi.complete && fi.getAttribute("src") && !fi.naturalWidth) letter();
  else fi.addEventListener("error", letter, { once: true });
};
const row = (el) => {
  const a = el.querySelector("a.result-title");
  if (!a) return;
  if (junk(el)) { el.style.display = "none"; el.dataset.ctHide = "1"; return; } // dropped, not folded (page/01 junk)
  if (el.dataset.ctDup || el.dataset.ctHide) return; // never shown: no cleanup, no network work
  const text = a.textContent || "";
  let u = null;
  try { u = new URL(a.href); } catch {}
  // Engines leave spaces where they bolded the search words ("slang ?", "\" shit \""): core tidyText, every tab
  const out = CT.tidyTitle(cleanTitle(text, a.href) || text.replace(/\s+/g, " ").trim(), a.href);
  if (out && out !== text.replace(/\s+/g, " ").trim()) { a.title = text.trim(); a.textContent = out; }
  // Link line: just the site name, like Google on phones (the full address shows on hover)
  const cite = el.querySelector(".result-cite");
  let site = "";
  site = hostOf(resultUrl(el));
  // Forum threads (any tab): the community is the source ("r/Jersey", "Stack Overflow"), not repeated in the title,
  // and Reddit's "Archived post. New comments cannot be posted..." filler is dropped from the description
  // doi.org links: the site the DOI leads to and that site's icon (server), like any other result; the address
  // still shows on hover
  const [pub, pubFav] = (PUBW.get(aiKey(resultUrl(el))) || "").split("\n");
  if (pub) {
    site = pub;
    const fi = el.querySelector(".result-favicon");
    if (pubFav && fi) {
      if (fi.tagName === "IMG") fi.src = pubFav;
      else { const im = mk("img", "result-favicon favicon-hires"); im.alt = ""; im.src = pubFav; fi.replaceWith(im); }
    }
  }
  favGuard(el, site);
  const fn = u ? forumName(u, site) : "";
  if (fn) {
    site = fn;
    const t2 = a.textContent.replace(/\s*[:|\-–—]\s*r\/[\w-]+\s*$/i, "").trim();
    if (t2 && t2 !== a.textContent.trim()) { a.title = a.title || a.textContent.trim(); a.textContent = t2; }
    const sp = el.querySelector(".result-snippet");
    if (sp) for (const n of sp.childNodes) if (n.nodeType === 3) n.data = n.data.replace(/\s*Archived post\.\s*New comments (cannot be posted|\.\.\.)[^.]*\.?(\s*and votes cannot be cast\.?)?/gi, " ").replace(/\s{2,}/g, " ");
  }
  // Science: the journal in place of the site, then year and citations (server/18, drawn with the result)
  const sci = globalThis.__ctMETAW?.get(aiKey(resultUrl(el)))?.s;
  if (sci && sci.j) site = sci.j;
  // Videos tab: the channel in place of the site (unknown: the site), then the upload age (unknown: left off)
  const onVideos = curType() === "videos";
  const ch = onVideos ? globalThis.__ctCHW?.get(aiKey(resultUrl(el))) : "";
  const up = globalThis.__ctMETAW?.get(aiKey(resultUrl(el)))?.u || 0; // a video row on Web shows its age too
  if (ch) site = ch;
  if (cite && up) { const d = mk("span", "ct-date", CT.ageShort(up)); d.dataset.raw = new Date(up).toISOString().slice(0, 10); cite.after(d); }
  if (cite && site && cite.textContent.trim() !== site) { cite.title = cite.textContent.trim(); cite.textContent = site; }
  const sb = CT.sciBits(sci);
  if (cite && sb) cite.after(mk("span", "ct-sci", sb));
  hang(a);
  // Snippet: a leading date ("Feb 1, 2022 ... text", "3 days ago —") and junk ellipses go (core cleanSnippet);
  // the date (degoog's own first, else the one from the text) moves to the source line, after the site name
  const p0 = el.querySelector(".result-snippet");
  if (p0) {
    let dRaw = "", hrs = "";
    const rd = p0.querySelector(".result-date");
    if (rd) { dRaw = (rd.textContent || "").trim(); rd.remove(); }
    // Forums: the comment count moves from the description to the end of the source line ("r/x · 3 yr ·
    // 84 replies"); on a forum row also a count set off by separators later in the text
    const cc = CT.commentCut(p0.textContent, !!fn) || (fn ? CT.commentAny(p0.textContent) : null);
    if (cc && cite) {
      let skip = cc.at || 0, left = cc.len;
      const tw = document.createTreeWalker(p0, NodeFilter.SHOW_TEXT);
      for (let n; left > 0 && (n = tw.nextNode());) {
        if (skip >= n.data.length) { skip -= n.data.length; continue; }
        const k = Math.min(left, n.data.length - skip); n.data = n.data.slice(0, skip) + n.data.slice(skip + k); left -= k; skip = 0;
      }
      p0.querySelectorAll("b, strong, em").forEach((x) => { if (!x.textContent) x.remove(); });
      el.dataset.ctCom = String(cc.n);
    }
    let n0 = p0.firstChild;
    while (n0 && n0.nodeType === 3 && !n0.data.trim()) n0 = n0.nextSibling;
    if (n0 && n0.nodeType === 3) { const c = CT.cleanSnippet(n0.data); if (!dRaw) dRaw = c.date; else if (/^\d+ (?:s|mi|h)\w* ago$/i.test(c.date)) hrs = c.date; n0.data = c.text; }
    // the page's own date further down the description (after bold words too) moves out the same way
    if (!dRaw) { const tn = []; for (const n of p0.childNodes) if (n.nodeType === 3) tn.push(n); tn.forEach((n, i) => { const c = CT.cutStamp(n.data, i === tn.length - 1 && n === p0.lastChild); if (c.date && !dRaw) { dRaw = c.date; n.data = c.text; } }); }
    // Same stray-space fix in every text piece of the description (bold words stay bold)
    const ctxU = resultUrl(el);
    for (const n of p0.childNodes) if (n.nodeType === 3) n.data = CT.tidyText(n.data, ctxU);
    p0.querySelectorAll("b, strong, em").forEach((b) => { const x = b.firstChild; if (x && x.nodeType === 3) x.data = CT.tidyText(x.data); });
    const label = dRaw ? CT.dateLabel(hrs || dRaw) : ""; // degoog gives only the day: the text's own "3 hours ago" says more
    // never two dates: a paper's year is already there
    if (label && cite && !(sci && sci.y) && !up) { const d = mk("span", "ct-date", label); d.dataset.raw = dRaw; cite.after(d); }
    hang(p0);
  }
  // "Paywall": a word on the source line, drawn with the result (core PAYWALL_SITES)
  if (cite && u && SHOW.pw !== false && CT.paywalled(u.hostname, PSL())) { const t = mk("span", "ct-paywall", "Paywall"); (el.querySelector(".result-url-row .ct-date") || el.querySelector(".result-url-row .ct-sci") || cite).after(t); }
  // "PDF" on the source line for PDF files (any search), like the Paywall word
  if (cite && u && (/\.pdf$/i.test(u.pathname) || /(^|\.)arxiv\.org$/.test(u.hostname) && /^\/pdf\//.test(u.pathname))) { const t = mk("span", "ct-paywall ct-pdf", "PDF"); (el.querySelector(".result-url-row .ct-paywall, .result-url-row .ct-date") || el.querySelector(".result-url-row .ct-sci") || cite).after(t); }
  // the reply count last on the source line, in the date's grey; a forum row without one asks the server
  if (cite && el.dataset.ctCom) comPut(el, +el.dataset.ctCom);
  if (cite && fn) ccWant(el);
  // News: every story is the same card. One with no picture, or whose picture fails, gets its source's icon in the
  // picture's place (those became a different, plain-list format among the cards)
  if (/[?&]type=news\b/.test(location.search)) newsPic(el);
  const img = el.querySelector(".result-thumbnail-wrap:not(.ct-nopic) img");
  // News: the same picture twice is the same story told twice (one site's two write-ups, or a syndicated copy):
  // only the first is shown. Decided here, before paint, from the picture's address (sizes ignored).
  if (img && /[?&]type=news\b/.test(location.search)) {
    const k = picKey(img.getAttribute("src") || "");
    if (k) { const seen = newsPics.get(k); if (seen && seen !== el && seen.isConnected) { el.style.display = "none"; el.dataset.ctDup = "1"; return; } newsPics.set(k, el); }
  }
  if (img) { if (/[?&]type=news\b/.test(location.search)) lowres(el, img); work.set(el, () => hdImg(img)); near.observe(el); }
};

// ===== Reply counts on forum rows (server/23-cc) =====
// Rows are drawn first; the forum rows of the page are then asked about in one /cc call (Stack Exchange, Hacker News,
// Discourse, Lemmy; Reddit only from the engine's own text). The count goes last on the source line, whose height is
// fixed (custom.css .result-url-row), so nothing moves. No count = nothing shown.
const comPut = (el, n) => {
  const row = el.querySelector(".result-url-row");
  if (!row || !Number.isFinite(n) || n < 0 || row.querySelector(":scope > .ct-com")) return;
  const all = row.querySelectorAll(":scope > .result-cite, :scope > .ct-date, :scope > .ct-sci, :scope > .ct-paywall");
  const last = all[all.length - 1];
  if (last) last.after(mk("span", "ct-com", CT.commentLabel(n)));
  // the Discussions box's copy of this row (page/08 forumRow), if it was built before the count came
  const href = resultUrl(el);
  for (const a of document.querySelectorAll("a.ct-fi")) {
    if (a.href !== href || a.querySelector(".ct-com")) continue;
    const meta = a.querySelector(".ct-meta");
    if (meta) meta.append(mk("span", "ct-when ct-com", CT.commentLabel(n)));
  }
};
const CC = { want: [], t: 0, asked: new WeakSet() };
const ccWant = (el) => {
  if (CC.asked.has(el)) return;
  CC.asked.add(el); CC.want.push(el);
  if (!CC.t) CC.t = setTimeout(ccAsk, 300);
};
const ccAsk = () => {
  CC.t = 0;
  const els = CC.want.splice(0).filter((e) => e.isConnected);
  if (!els.length) return;
  const have = [], ask = [];
  for (const e of els) (e.dataset.ctCom ? have : ask).push(resultUrl(e));
  bridge("cc", { u: ask.join(" "), h: have.join(" ") }).then((j) => {
    const c = (j && j.c) || {};
    for (const e of els) { const n = c[resultUrl(e)]; if (!e.dataset.ctCom && typeof n === "number") { e.dataset.ctCom = String(n); comPut(e, n); } }
  }).catch(() => {});
};

// AI-image sites (laylavish's list, from the server; Images tab only): this browser's copy, checked each page load
let AIIMG = null, AIV = "";
try { const c = JSON.parse(localStorage.getItem("ct-aiimg") || "null"); if (c && Array.isArray(c.list)) { AIIMG = new Set(c.list); AIV = c.v || ""; } } catch {}
if (/[?&]type=images\b/.test(location.search)) bridge("aiimg", { v: AIV }).then((j) => {
  if (!j || typeof j.v !== "string") return;
  if (!j.v) { AIIMG = null; try { localStorage.removeItem("ct-aiimg"); } catch {} return; }
  if (Array.isArray(j.list)) { AIIMG = new Set(j.list); try { localStorage.setItem("ct-aiimg", JSON.stringify({ v: j.v, list: j.list })); } catch {} }
}).catch(() => {});
const aiImg = (host) => { if (!AIIMG || !host) return false; for (let h = host; h.includes("."); h = h.slice(h.indexOf(".") + 1)) if (AIIMG.has(h)) return true; return false; };
