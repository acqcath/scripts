// ----- page/04-early.js: weather/bang glance, early answers fetched before results, typo line -----
// Weather words anywhere ("weather in nyc tomorrow"): the leftover words are the place; no place = no card
const WX = /\b(weather|wether|forecast|temperature|temp)\b/i;
const WX_DROP = /\b(weather|wether|forecast|temperature|temp|today|tonight|tomorrow|tommorow|tmrw|now|current|currently|this|next|week|weekend|hourly|daily|10|day|radar|what'?s|whats|what|is|the|teh|how'?s|in|for|at|of|like|will|it|be)\b/gi;
// task 240: the types the PC's exam saw a wrong card of (server cxSend on every card route): none is drawn
let liveOff = [];
const bangFor = (q) => {
  const t = String(q || "").trim();
  if (!t || /(^|\s)!\S+/.test(t)) return null;
  const low = t.toLowerCase();
  for (const [w, trig] of tails) {
    if (!low.endsWith(" " + w)) continue;
    const rest = t.slice(0, t.length - w.length).trim();
    if (!rest || CODE_TAIL.test(rest)) return null;
    if (trig === "weather" && !CT.wxQuery(t)) return null; // task 240
    if (/^((what'?s|whats|what|is|the|my|current|local|right|now)\s*)+$/i.test(rest)) return `!${trig}`;
    return `!${trig} ${rest}`;
  }
  // task 240: the weather words are CT.wxQuery's ("curie temperature", "temp agency" are not the weather)
  const wq = CT.wxQuery(t);
  if (wq) return `!weather ${wq.p}`;
  return null;
};
const cardCache = new Map();
// Search whose results are already on screen (set at the end of each pass). From then on nothing goes in above them:
// a card that comes after that is kept for next time but not shown on this page
let drawnFor = "";
const markDrawn = () => {
  // task 157: the first-paint copy goes once anything but a placeholder is in the list (results, an error, "no results")
  const L = document.getElementById("results-list");
  if (L && L.firstElementChild && !L.querySelector(".skeleton-results:not(.skeleton-results--more), .skeleton-image-grid")) sk0Drop();
  if (!document.querySelector("#results-list .result-item, #results-list .image-card, #results-list .video-card")) return;
  const k = searchId();
  if (drawnFor !== k) { drawnFor = k; spdMark("first"); }
};
// ===== Speed, measured where Alex waits (v213, NEXT task 19) =====
// Per search, on this device: `first` = ms from the search's request (inline.js early: __ctT) to its results drawn,
// `box` = to the top box showing its content (no loading lines left; = first when nothing is loading), `net` = the
// request's own time (server + network), `srv` = the server's part of it (engines `e` + results hook `h`, from the
// answer's ctT), `load` = the page load's own time to first results (first search after opening degoog only). Sent
// once per search (the box filled or 30 s) to /spd; the status feed's `spd` gives p50/p90 per tab and phone/PC.
// Nothing here waits or changes what's shown.
let SPDN = 0; // searches drawn in this page's life (the first includes loading the page)
// Task 250 (feed: Forums PC load p90 66.5 s while its first/net p90 were 2.2 s): `load` is ms since the page opened, so a
// tab opened or restored in the background, or a page whose first drawn search isn't the one it opened with (a later
// tab switch or search), counted that idle time as waiting. `load` now only counts a page that stayed in view and drew
// the search it was opened with; the rest still send first/net/e/h.
const SPD_AT = (() => { try { return urlId(location.href); } catch { return ""; } })();
let SPD_HID = (() => { try { return document.visibilityState === "hidden" || !!document.prerendering; } catch { return false; } })();
try { addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") SPD_HID = true; }); } catch {}
const spdNavOk = () => { try { return !SPD_HID && urlId(location.href) === SPD_AT; } catch { return false; } };
const SPD = { key: "" };
const spdSend = () => {
  if (SPD.sent || !SPD.first) return;
  SPD.sent = true; clearTimeout(SPD.to);
  const t = SPD.t, r = (x) => (typeof x === "number" && isFinite(x) ? Math.max(0, Math.round(x)) : null);
  const th = spdTh();
  const b = { ...(th != null ? { th } : {}), ty: SPD.ty, dev: innerWidth < 700 ? "phone" : "pc", first: t ? r(SPD.first - t.t0) : null, box: t && SPD.box ? r(SPD.box - t.t0) : null, net: t && t.t1 ? r(t.t1 - t.t0) : null, e: t && t.srv ? r(t.srv.e) : null, h: t && t.srv ? r(t.srv.h) : null, kb: t && t.b ? Math.round(t.b / 1024) : null, hit: t && t.hit ? 1 : 0, hph: t && t.hit && skShown === SPD.key ? 1 : 0, ph: SPD.nav && globalThis.__ctSK0 ? r(globalThis.__ctSK0) : null, nph: SPD.nav && !globalThis.__ctSK0 ? 1 : 0, load: SPD.nav ? r(SPD.first) : null, kpLate: SPD.kpLate ? 1 : 0, noBox: SPD.box ? 0 : 1 };
  try { Object.assign(b, predFinal(SPD.q)); } catch {} // task 76: the skeleton's prediction vs the final page
  bridge("spd", {}, JSON.stringify(b)).catch(() => {});
};
// v243 (task 40): Images tab: how long the first screen's thumbnails took, request to last byte, as the browser timed
// them (Resource Timing; the grid's own <img> mostly finds the early download, page/01 mediaEarly): this search's p50
try { performance.setResourceTimingBufferSize?.(2000); } catch {}
const spdTh = () => {
  try {
    if (SPD.ty !== "images") return null;
    const from = SPD.t ? SPD.t.t0 - 50 : SPD.first - 15000;
    const d = performance.getEntriesByType("resource").filter((e) => e.startTime >= from && e.responseEnd > 0 && /\/api\/proxy\/image\?/.test(e.name))
      .sort((a, b) => a.startTime - b.startTime).slice(0, 18).map((e) => e.responseEnd - e.startTime).sort((a, b) => a - b);
    return d.length >= 3 ? Math.round(d[d.length >> 1]) : null;
  } catch { return null; }
};
// v282: the AI answer box is busy until its first text (or its Load again) is on screen
const spdBoxBusy = () => !!document.querySelector("#at-a-glance > .ct-ans.ct-snip-load, #at-a-glance > .ct-ans.ct-wx-wait, #at-a-glance > .ct-ans.ct-stk-wait, #at-a-glance > .ct-ans.ct-rcp-wait, #at-a-glance > .ct-ans > .ct-aiw > .ct-aiw-text.ct-aiw-wait, #at-a-glance > .ct-ai > .ct-aiw > .ct-aiw-text.ct-aiw-wait");
const spdMark = (what) => {
  try {
    const key = searchId(), now = performance.now();
    if (SPD.key !== key) {
      if (what !== "first") return;
      if (SPD.key && !SPD.sent) spdSend(); // the last search's report, box or not (a new search came first)
      let ty = "web"; try { ty = new URL(location.href).searchParams.get("type") || "web"; } catch {}
      const t = globalThis.__ctT, q = curQ().toLowerCase();
      clearTimeout(SPD.to);
      Object.assign(SPD, { key, ty, q, t: t && t.q === q && now - t.t0 < 120000 ? t : null, first: 0, box: 0, sent: false, kpLate: 0, nav: SPDN++ === 0 && spdNavOk(), to: 0 });
    }
    if (what === "first" && !SPD.first) {
      SPD.first = now;
      // the box's state is read after this pass (the answer pass may draw its loading lines in it)
      requestAnimationFrame(() => { if (SPD.key !== key) return; if (SPD.ty === "images") { SPD.box = SPD.box || SPD.first; SPD.to = setTimeout(spdSend, 6000); } // its thumbnails' time too
      else if (!SPD.ty || SPD.ty !== "web" || !spdBoxBusy()) { SPD.box = SPD.box || SPD.first; spdSend(); } else SPD.to = setTimeout(spdSend, 30000); });
    } else if (what === "kpLate") SPD.kpLate = 1;
    else if (what === "box" && SPD.first && !SPD.box && !spdBoxBusy()) { SPD.box = now; spdSend(); }
  } catch {}
};
// A command card on screen in the top box (degoog's own, or ours from a command word at the end: "ephemeral def").
// Task 49 (⚑ 1796784931577): once shown it IS the top box: no snippet slot is added over it (custom.css hides every
// other child of #at-a-glance under a .ct-ans, so the card vanished and the slot loaded with nothing to read)
const cmdShown = (g) => !!g && [...g.children].filter((c) => c.classList.contains("command-result")).some((c) => c.style.display !== "none" && !/^\s*Usage:/.test(c.textContent) && c.textContent.trim());
const glance = () => {
  const g = document.getElementById("at-a-glance");
  if (!g || !webTab) return;
  let q = "";
  q = curQ();
  const bang = bangFor(q);
  if (!bang) return;
  // Round 5 (task 85): weather is our own card (server /wx, page/09g wxVal); degoog's weather plugin only if ours has
  // nothing for this place
  { const e = early.get("wx"); if (/^!weather /.test(bang) && e && e.key === searchId() && e.data !== null && !(e.data && !e.data.w)) return; }
  // ...and the dictionary (task 85): our card while it's coming or in hand; degoog's define card only if ours has none
  { const e = early.get("dict"); if (/^!define /.test(bang) && e && e.key === searchId() && e.data !== null && !(e.data && !e.data.d)) return; }
  const good = [...g.querySelectorAll(".command-result")].some((c) => c.style.display !== "none" && c.parentElement?.style.display !== "none" && !/^\s*Usage:/.test(c.textContent));
  if (good) return;
  const put = (html) => {
    if (!html || g.querySelector(".ct-card")) return;
    g.style.display = "";
    g.innerHTML = `<div class="command-result ct-card">${html}</div>`;
    g.querySelectorAll("script").forEach((o) => { const n = document.createElement("script"); n.textContent = o.textContent; g.appendChild(n); });
  };
  const key = searchId();
  if (cardCache.has(bang)) { if (drawnFor !== key) put(cardCache.get(bang)); return; }
  cardCache.set(bang, "");
  fetch("/api/command", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: bang }), cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      const html = d && d.html && !/Usage:|not found|could not|no results|error/i.test(d.html.replace(/<[^>]+>/g, " ")) ? d.html : "";
      cardCache.set(bang, html);
      if (drawnFor !== key && sameSearch(key)) put(html); // results not drawn yet: nothing below it moves
    })
    .catch(() => cardCache.delete(bang));
};

// The card must be about what the search is about (v145 ⚑: "weather pgh" showed Pantnagar, India, the airport code's
// city, above ten Pittsburgh results). Once the results are in, a card with a place/subject heading that names
// neither what was asked nor what the results agree on (core resultsSubject) is asked again for that subject and
// filled in place (same card, same size: nothing under it moves); if that answer is wrong too or fails, the card
// goes (wrong data is worse than none). Every ! card with an argument goes through this, not only weather.
let cardChecked = "";
const cardCheck = () => {
  const g = document.getElementById("at-a-glance"), key = searchId();
  if (!g || !webTab || cardChecked === key) return;
  let q = "";
  q = curQ();
  const bang = bangFor(q), m = bang && /^!(\S+)\s+(.+)$/.exec(bang);
  if (!m) { cardChecked = key; return; }
  // folded copies and "more from" results count (they say what the search found); unrelated ones don't
  const titles = [...document.querySelectorAll("#results-list > .result-item")].filter((e) => !e.dataset.ctUnrel && !e.dataset.ctHide).slice(0, 10).map((e) => e.querySelector("a.result-title")?.textContent || "");
  if (titles.length < 4) return; // results still coming
  cardChecked = key;
  // Our weather card (task 85) gets the same check: a place the results don't agree on is asked again for their
  // subject and redrawn at the same size; wrong again or none -> the card goes
  const wb = m[1] === "weather" && g.querySelector(":scope > .ct-ans[data-kind=wx]:not(.ct-wx-wait)");
  if (wb && wb._wx) {
    const subj = CT.resultsSubject(titles, new RegExp(`^(${m[1]}|${WX.source.replace(/\\b/g, "")}|hourly|daily|radar|day|days|week)$`, "i"));
    if (!CT.cardOff(wb._wx.label, m[2], subj)) return;
    bridge("wx", { p: subj.slice(0, 80) }).then((j) => {
      if (!sameSearch(key) || !wb.isConnected) return;
      const a = j && j.w ? wxVal(j.w) : null;
      if (!a || CT.cardOff(a.label, m[2], subj)) { wb.remove(); return; }
      ansVal = a; wb.replaceWith(ansCard(a));
    }, () => {});
    return;
  }
  const c = [...g.querySelectorAll(".command-result")].find((x) => x.style.display !== "none" && x.querySelector("h3, h4"));
  if (!c) return;
  const head = c.querySelector(".weather-location, h3, h4")?.textContent || "";
  const subj = CT.resultsSubject(titles, new RegExp(`^(${m[1]}|${WX.source.replace(/\\b/g, "")}|hourly|daily|radar|day|days|week)$`, "i"));
  if (!CT.cardOff(head, m[2], subj)) return;
  const again = `!${m[1]} ${subj}`;
  c.dataset.ctFixing = "1"; c.style.visibility = "hidden";
  const done = (html) => {
    if (!sameSearch(key) || !c.isConnected) return;
    const t = document.createElement("div"); t.innerHTML = html || "";
    const h2 = t.querySelector(".weather-location, h3, h4")?.textContent || "";
    if (!html || CT.cardOff(h2, m[2], subj)) { c.remove(); return; }
    const inner = c.classList.contains("ct-card") || !c.querySelector(".command-result") ? c : c.querySelector(".command-result");
    inner.innerHTML = html;
    inner.querySelectorAll("script").forEach((o) => { const n = document.createElement("script"); n.textContent = o.textContent; o.replaceWith(n); });
    delete c.dataset.ctFixing; c.style.visibility = "";
    cardCache.set(bang, html);
  };
  fetch("/api/command", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: again }), cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => done(d && d.html && !/Usage:|not found|could not|no results|error/i.test(d.html.replace(/<[^>]+>/g, " ")) ? d.html : ""))
    .catch(() => done(""));
};

// Server answers a page needs for a search (typo fix + related searches, People also ask): asked as soon as the
// search's address is known (page load or a new search), in parallel with the engines. Used only if the answer is
// in hand when the results arrive, so it's drawn in the same pass; a later answer is dropped, never inserted after
// the results are on screen. data: undefined = still waiting, null = none.
const early = new Map();
// The typo fix is the same for a search on every tab: kept by what was asked, so switching tabs (whose results can
// come before the new answer) still shows the same line, in the same pass (v108: it went missing after a tab switch)
const FIXMEM = new Map();
const ask = (route, key, params) => {
  const e = { key, data: undefined, sig: JSON.stringify(params || {}) };
  early.set(route, e);
  bridge(route, params).then((j) => { e.data = j || null; if (j && Array.isArray(j.off)) liveOff = j.off; if (route === "fix") { FIXMEM.set(e.sig, e.data); if (FIXMEM.size > 50) FIXMEM.delete(FIXMEM.keys().next().value); } if (route === "kp") { safe("kp", kpPass); safe("mean", meanPass); } if (route === "wd" && !(e.data && e.data.d)) safe("kp", kpPass); if (route === "kpvs") safe("vs", vsPass); if (route === "wx") safe("wx", () => wxFill(e.key)); if (route === "dict" && !(e.data && e.data.d)) safe("glance", glance); if (route === "stk") safe("stk", () => stkFill(e.key)); if (route === "sports") safe("sports", () => spLate(e.key)); if (route === "pkg") safe("pkg", () => pkgFill(e.key)); if (route === "flt") safe("flt", () => fltFill(e.key)); if (route === "qs" && e.key === searchId()) safe("cardqs", () => document.querySelectorAll("#at-a-glance > .ct-ans .ct-snip").forEach(snipFit)); }, () => { e.data = null; if (route === "dict") safe("glance", glance); if (route === "sports") safe("sports", () => spLate(e.key)); if (route === "pkg") safe("pkg", () => pkgFill(e.key)); if (route === "flt") safe("flt", () => fltFill(e.key)); });
};
// The glance card's data also comes with the results themselves (v140, inline.js early: __ctKPW by name), so it's in
// hand in the pass that draws them even when this page's own ask is still out (a reload, a tab switch)
const kpWith = (e) => { try { const w = globalThis.__ctKPW, n = String(JSON.parse(e.sig).q || "").trim().toLowerCase(); return w && w.has(n) ? { kp: w.get(n) } : undefined; } catch { return undefined; } };
// v194: for kp the copy that came with the results wins (it carries kp.res, the results' own card, and the meanings'
// /embed shares kp.ms, which the page's own ask doesn't)
// v262: the typo answer likewise (server/11 fixWith, inline.js __ctFIXW), so a fast tab (Images) has it in the same pass
const fixWith = (e) => { try { const w = globalThis.__ctFIXW, n = String(JSON.parse(e.sig).q || "").toLowerCase().replace(/\s+/g, " ").trim(); return w && w.has(n) ? w.get(n) : undefined; } catch { return undefined; } };
// Images row (task 60): each thumbnail's width / height once loaded (by its address), so the Web tab's row draws its
// tiles in their true shapes from the start; the browser's cache then serves the row's own <img> at once
const IMRAT = new Map();
const imPre = (u) => {
  if (!u || IMRAT.has(u)) return;
  IMRAT.set(u, 0); if (IMRAT.size > 200) IMRAT.delete(IMRAT.keys().next().value);
  const i = new Image(); i.decoding = "async";
  i.onload = () => { if (i.naturalWidth && i.naturalHeight) IMRAT.set(u, Math.min(2, Math.max(0.5, i.naturalWidth / i.naturalHeight))); };
  i.src = u;
};
const ready = (route, key) => { const e = early.get(route); return e && e.key === key ? (e.data === undefined && route === "fix" ? (FIXMEM.get(e.sig) ?? fixWith(e)) : route === "kp" ? (kpWith(e) || e.data) : e.data) : undefined; };
let earlyFor = "";
const earlyStart = () => {
  const key = searchId();
  if (earlyFor === key) return;
  earlyFor = key;
  early.clear();
  newsPics.clear();
  let u;
  try { u = keyURL(key); } catch { return; }
  const q = (u.searchParams.get("q") || "").trim();
  if (!q) return;
  // !deepl: straight to DeepL with the text (your search box, your action), before anything else is asked
  const dl = CT.deeplUrl(q);
  if (dl) { location.replace(dl); return; }
  const from = (u.searchParams.get("ct_from") || "").trim();
  if (u.searchParams.get("type") === "images" && !q.startsWith("!")) visualSeen.add(qHash(q));
  tabAdd(q); // (v232: the meaning shown is the meanings row's, not guessed from this tab's earlier searches: M2b's ctx ask is gone)
  // v210: w = a page-1 Web search (its related searches count as shown), rel = this search came from a related-search tap
  const fixW = webTab && pageOf(key) <= 1 && !q.startsWith("!");
  ask("fix", key, { q, ...(u.searchParams.has("ct_keep") ? { keep: 1 } : {}), ...(u.searchParams.has("ct_acc") && from ? { acc: from } : {}), ...(fixW ? { w: 1 } : {}) });
  if (fixW) {
    ask("qs", key, { q });
    // Versions / support (endoflife.date): only the product name is sent; drawn with the results if in hand by then
    const eq = SHOW.ans !== false && CT.eolQuery(q);
    if (eq) ask("eol", key, { p: eq.slug });
    // Facts (Wikidata): only the fact asked and the subject's name are sent
    // Food calories and nutrients (task 332): a search that asks what is in a food; the server sends USDA only the food words
    const fdq = SHOW.ans !== false && !eq && CT.foodQuery(q);
    if (fdq) ask("food", key, { q });
    // More date answers (task 335): sun, moon, eclipses, a country's public holidays, on this day; only those words, the
    // browser's day and its time zone (a sun search without a place is for the time zone's city) go to the server
    const caq = SHOW.ans !== false && !eq && !fdq && CT.calQuery(q);
    if (caq) { const n = new Date(); ask("cal", key, { q, d: `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`, tz: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } })() }); }
    // Physical constants (task 336): only the search's words go to the server, which reads NIST's CODATA listing
    const csq = SHOW.ans !== false && !eq && !fdq && !caq && CT.cstQuery(q);
    if (csq) ask("cst", key, { q });
    const wq = SHOW.ans !== false && !eq && !fdq && !caq && !csq && !CT.answer(q, Date.now(), { fx: FX }) && CT.wdQuery(q);
    if (wq) ask("wd", key, { f: wq.fact, s: wq.s, ...(wq.s2 ? { s2: wq.s2 } : {}) });
    // CMU course card: "15-213" (and "15213", which the server answers only if that course exists: it's also a ZIP)
    const cq = SHOW.ans !== false && cmuQ(q);
    if (cq && cq.level) ask("cmu", key, { id: cq.id });
    // A team's game (ESPN): short searches made of words only go to this server, which knows the team names
    // Round 5 weather card (task 85): only the place words are sent; this server finds the place and asks Open-Meteo
    // with a rounded position. Asked now, in parallel with the engines (~0.2 s vs ~1 s), so it's in hand for the results.
    const wb = SHOW.ans !== false && bangFor(q), wm = wb && /^!weather\s+(.+)$/.exec(wb);
    // Round 5 stock card (task 85): the name/ticker words only; this server finds the symbol and asks Yahoo
    const sq = SHOW.ans !== false && !wm && !eq && !cq && CT.stkQuery(q);
    // Round 5 dictionary card (task 85): only on a search that asks about the word, and only the word is sent
    const dq = SHOW.ans !== false && !wm && !eq && !cq && CT.dictQuery(q);
    if (dq) ask("dict", key, { w: dq.w });
    // Round 5 package card (task 85): the registry and the package name only
    const pq = SHOW.ans !== false && CT.pkgQuery(q);
    if (pq) ask("pkg", key, { e: pq.eco, n: pq.n });
    // Round 5 flight card (task 85): the flight number only, and only once a key is saved in Settings
    const fq = SHOW.ans !== false && SHOW.flt && CT.fltQuery(q);
    if (fq) ask("flt", key, { n: fq.n });
    if (wm) ask("wx", key, { p: wm[1].slice(0, 80) });
    else if (sq) ask("stk", key, { p: sq.p });
    else if (SHOW.ans !== false && !pq && !fq && !dq && !eq && !wq && !cq && /^[a-z][a-z .'&-]*$/i.test(q) && q.split(/\s+/).length <= 6 && !CT.answer(q, Date.now(), { fx: FX })) ask("sports", key, { q });
    // Knowledge panel: only the name is sent (this server asks Wikidata/Wikipedia); shown only if the results agree
    // (a search another card answers still gets the meaning switcher: same answer, the panel just isn't drawn)
    // Round 2 rule 5 (task 41): "X vs Y": both things' cards (only the two names are sent), for the compare card
    const vq = SHOW.kp !== false && !fdq && !CT.SNIP_CUT.includes("compare") && CT.vsQuery(q); // task 241: compare cut = nothing asked // task 332: "banana vs apple calories" is the food box's
    if (vq) ask("kpvs", key, { a: vq[0], b: vq[1] });
    if ((SHOW.kp !== false || SHOW.mean !== false) && kpWanted(q)) { ask("kp", key, { q: CT.kpQuery(q) }); if (eq || cq || fdq || caq) early.get("kp").meanOnly = true; else if (wq) early.get("kp").wdOwn = true; }
    // v194: any other wording still gets the card of what its results are about (server ctResults kp.res, by the
    // whole search's words; nothing extra is asked from here). Not for searches another answer or a site owns.
    else if (SHOW.kp !== false && !fdq && !caq && kpAny(q)) early.set("kp", { key, data: undefined, sig: JSON.stringify({ q: q.toLowerCase() }) });
    // Images row (spec 12): the image search starts now, in parallel, for clearly visual searches: picture words, or
    // a search you opened the Images tab for in the last 12 h (degoog still has that image search cached)
    // ...or when the needs call (one GPU pass, asked now) says pictures serve this search better than an even split
    // of the formats (1 / number of formats). No AI answer: picture searches only, as before.
    // (imPre / IMRAT: top of this file)
    const imgGo = () => {
      if (early.get("img")?.key === key) return;
      const e = { key, data: undefined };
      early.set("img", e);
      fetch(`/api/search?q=${encodeURIComponent(q)}&type=images`, BG).then((x) => (x.ok ? x.json() : null))
        .then((j) => {
          e.data = j && Array.isArray(j.results) && !j.ctFall ? j : null; // task 44: a stand-in (empty tab) is no box
          // Image AI scores the row's pictures now, in parallel with the web results
          if (e.data && VISON) { visKey(); visAsk(q, [...new Set(e.data.results.slice(0, 40).map((x) => origOf(x.thumbnail || "")).filter(Boolean))]); }
          // task 60: the row's first pictures load now too, so their tiles are drawn in their true shapes (IMRAT)
          if (e.data) for (const x of e.data.results.slice(0, 16)) imPre(x && x.thumbnail);
        }, () => { e.data = null; });
    };
    // One search of another degoog type (news, forums, science), kept for this page as early[name]
    const typeGo = (name, type) => {
      if (early.get(name)?.key === key) return;
      const e = { key, data: undefined };
      early.set(name, e);
      const t0 = performance.now(); // task 276: one time per fetch kind (request -> answer read), never the search text
      const timed = () => { try { bridge("spd", {}, JSON.stringify({ bg: type, ms: Math.round(performance.now() - t0) })).catch(() => {}); } catch {} };
      fetch(`/api/search?q=${encodeURIComponent(q)}&type=${type}`, BG).then((x) => (x.ok ? x.json() : null))
        .then((j) => { e.data = j && Array.isArray(j.results) && !j.ctFall ? j : null; timed(); }, () => { e.data = null; });
    };
    const pic = SHOW.img !== false && !shaped(q) && (CT.visualQ(q) || visualSeen.has(qHash(q)));
    if (pic) imgGo();
    if (!shaped(q)) {
      const e = { key, data: undefined };
      early.set("needs", e);
      bridge("needs", { q }).then((j) => {
        e.data = j && j.n ? j.n : null;
        const f = e.data && CT.fmtShares(e.data.f);
        if (f && SHOW.img !== false && f.image > 1 / Object.keys(f).length) imgGo();
        // Forums, Top stories, papers (M2): fetched only when the block could beat the last result on the first
        // screen (share x a perfect fit > the server's measured cutoff, core blockGo)
        const go = (k) => CT.blockGo(CT.blockShare(f, e.data && e.data.b, k), e.data && e.data.cut);
        if (SHOW.forum !== false && go("forums") && CT.forumsAsked(e.data)) typeGo("forums", "forums"); // task 139 (b): no box, no fetch
        if (SHOW.news !== false && go("news")) typeGo("news", "news");
        if (SHOW.papers !== false && go("papers")) typeGo("papers", "science");
      }, () => { e.data = null; });
    }
    // Top stories: the News search starts now, in parallel, only for a search that looked like news last time
    if (SHOW.news && !shaped(q) && newsy.has(qHash(q))) typeGo("news", "news");
  }
  // Other tabs: the same Wikidata answer, for the meaning switcher only (cached on the server for 12 h, so a search
  // already made on Web costs nothing more)
  else if (pageOf(key) <= 1 && SHOW.mean !== false && kpWanted(q, true)) { ask("kp", key, { q: CT.kpQuery(q) }); early.get("kp").meanOnly = true; }
};

// Typo fix line above the results (Web tab), and learning from your results
const nearWord = (a, b) => {
  const lim = Math.max(1, Math.round(a.length / 3));
  if (Math.abs(a.length - b.length) > lim || a === b) return false;
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const r = [i];
    for (let j = 1; j <= b.length; j++) r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = r;
  }
  return p[b.length] <= lim;
};
const lower = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
const wordsOf = (s) => lower(s).replace(/[^\p{L}\p{N}']+/gu, " ").trim().split(" ").filter(Boolean);
let extrasFor = "";
const extras = () => {
  if (extrasFor === searchId()) return;
  const list = document.getElementById("results-list");
  if (!list || !list.querySelector(".result-item, .image-card, .video-card")) return;
  const key = (extrasFor = searchId());
  document.querySelectorAll("#ct-fix").forEach((e) => e.remove());
  let q = "", from = "";
  try {
    const u = keyURL(key);
    q = (u.searchParams.get("q") || "").trim();
    from = (u.searchParams.get("ct_from") || "").trim();
  } catch {}
  if (!q) return;
  const go = (text, extra) => goTo(text, extra, key);
  // What this page's results say: titles, descriptions and site addresses of the first 10 shown
  // (every tab: result rows, image and video cards; v133)
  const rows = [...list.querySelectorAll(".result-item, .image-card, .video-card")].filter((r) => r.style.display !== "none").slice(0, 10);
  const text = ` ${rows.map((r) => `${r.textContent} ${(r.querySelector("a.result-title, a[href]") || {}).href || ""}`).join(" ").toLowerCase().replace(/[^\p{L}\p{N}']+/gu, " ")} `;
  const count = (w) => text.split(` ${w} `).length - 1;
  if (webTab && rows.length && PERS) { // the typo fixer learns words only with Personalized results on (M1)
    const t = rows.filter((r) => r.classList.contains("result-item")).map((r) => (r.querySelector("a.result-title") || {}).textContent || "");
    bridge("learn", {}, JSON.stringify({ t })).catch(() => {});
  }
  ((j) => {
      // v189: the server read what was meant from the results and searched that (server/07 meantSwap): shown like a fix
      const mt = globalThis.__ctMEANT;
      let kept = false; try { kept = keyURL(key).searchParams.has("ct_keep"); } catch {}
      if (mt && !kept && mt.q === lower(q) && mt.to) j = { ...(j || {}), fix: mt.to, dym: null, words: [] };
      if (!j || !sameSearch(key) || !list.isConnected) return; // not in hand when the results came: dropped
      // Fixes that weren't sure before searching, like Google's "Did you mean": offered (never forced) only when
      // the results never use the typed word but clearly use one of its candidates (so names your results
      // know, like "Vitamix", stay as typed). Tap it once and that fix happens by itself from then on
      // One answer per search on every tab (v133: it showed on Web only): the first tab that decides it (Web's
      // results are the widest signal) is remembered for this search, so the other tabs say the same
      const dkey = wordsOf(q).join(" ");
      let dym = null, known = false;
      try { const v = JSON.parse(sessionStorage.getItem("ct-dym") || "{}")[dkey]; if (typeof v === "string") { dym = v || null; known = true; } } catch {}
      if (!known && !from && j.words && j.words.length) {
        const out = lower(j.fix || q).split(" ");
        let changed = false;
        const tokens = text.trim().split(" ").length;
        for (const { w, c, p } of j.words) {
          if (count(w)) continue;
          let best = null, bn = 1;
          // A candidate only counts when the results use it well beyond chance: 4x more than everyday English would
          for (const x of c) { const n = count(x); if (n > bn && n > 4 * tokens * ((p && p[x]) || 0)) { bn = n; best = x; } }
          // ...or the word or word pair the results use most that is a couple of letters away (new names:
          // "asurascxns" -> "asura scans" when the results keep saying "Asura Scans")
          if (w.length >= 4) {
            const tk = text.trim().split(" "), seen = new Map();
            tk.forEach((x, k) => { for (const y of [x, k + 1 < tk.length ? `${x} ${tk[k + 1]}` : ""]) if (y) seen.set(y, (seen.get(y) || 0) + 1); });
            for (const [y, n] of seen) if (n > bn && !/\d/.test(y) && nearWord(w, y.replace(/ /g, ""))) { bn = n; best = y; }
          }
          if (best) { for (let k = 0; k < out.length; k++) if (out[k] === w) out[k] = best; changed = true; }
        }
        if (changed) dym = out.join(" ");
      }
      if (!known && !dym && !from && j.dym) dym = lower(j.dym);
      // Keep words the results do use, written joined to a neighbour ("open ai" when they say "OpenAI")
      if (dym) {
        const qw = lower(j.fix || q).split(" "), dw = dym.split(" ");
        if (qw.length === dw.length) {
          for (let k = 0; k < qw.length; k++) if (dw[k] !== qw[k] && ((k > 0 && count(qw[k - 1] + qw[k])) || (k + 1 < qw.length && count(qw[k] + qw[k + 1])))) dw[k] = qw[k];
          dym = dw.join(" ") === qw.join(" ") ? null : dw.join(" ");
        }
      }
      // spelling the same words with other punctuation ("sign-in" / "sign in") is no fix (v133)
      if (dym && wordsOf(dym).join(" ") === dkey) dym = null;
      if (!known && !from) { try { const m = JSON.parse(sessionStorage.getItem("ct-dym") || "{}"); m[dkey] = dym || ""; const ks = Object.keys(m); for (const k of ks.slice(0, Math.max(0, ks.length - 50))) delete m[k]; sessionStorage.setItem("ct-dym", JSON.stringify(m)); } catch {} }
      const link = (s, href) => { const a = document.createElement("a"); a.href = href; a.textContent = s; return a; };
      // Like Google: the fixed words in bold italics, the rest plain
      const marked = (s, href) => {
        const a = document.createElement("a");
        a.href = href;
        // a word counts as typed when it matches one of the typed words letter for letter (punctuation aside)
        const was = new Set(wordsOf(q));
        s.split(" ").forEach((w, k) => {
          if (k) a.append(" ");
          if (wordsOf(w).every((x) => was.has(x))) a.append(w);
          else { const b = document.createElement("b"), i = document.createElement("i"); i.textContent = w; b.append(i); a.append(b); }
        });
        return a;
      };
      if (j.fix || dym) {
        const box = document.createElement("div");
        box.id = "ct-fix";
        const l1 = document.createElement("div");
        if (j.fix) {
          l1.append("Showing results for ", marked(j.fix, go(j.fix)));
          const l2 = document.createElement("div");
          l2.className = "ct-fix-alt";
          // v189 ⚑: the typed words as they are, not an exact-phrase search (quotes left a misspelling with almost no
          // results); the server is told first, so this search isn't fixed again (server/07 KEPT)
          const alt = link(q, go(q, { ct_keep: "1" }));
          alt.addEventListener("click", (e) => { e.preventDefault(); const h = alt.href; Promise.race([bridge("fix", { q, keep: 1 }).catch(() => {}), new Promise((r) => setTimeout(r, 1500))]).then(() => { location.href = h; }); });
          l2.append("Search instead for ", alt);
          box.append(l1, l2);
        } else {
          l1.append("Did you mean: ", marked(dym, go(dym, { ct_from: q, ct_acc: "1" })));
          box.append(l1);
        }
        // its own steady line on every tab: no fade, drawn with the results
        (document.getElementById("results-main") || list.parentElement).prepend(box);
        lineUp();
      }
      // v229 (SPEC.md; Alex twice: "not sure if i really need this", "im honestly not finding them too helpful"): no
      // Related searches row. Cut, not a setting: it didn't earn its place (SPEC.md "Earns its place"), and the
      // address bar's own suggestions already do this job where Alex starts searches
    })(ready("fix", key));
};

