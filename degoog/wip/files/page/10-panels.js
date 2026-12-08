// ----- page/10-panels.js: quick view, inline stars, meaning line, knowledge panel, product panel -----
// ===== Quick view (spec 11): your tap opens it under the result (it grows: your action), tap again to close =====
const QV_SHOW = { ingredients: 8, steps: 3, questions: 3 };
const qvBox = (v) => {
  const box = mk("div", "ct-qv");
  if (!v) { box.append(mk("div", "ct-qv-none", "No quick view for this page")); return box; }
  // Headline rating: number then 5 amber stars filled to the exact value (design system), count after
  const fl = mk("div", "ct-qv-facts ct-fit ct-fit-drop");
  for (const [k, x] of v.facts) {
    if (k === "Access") continue;
    const m = k === "Rating" && /^(\d+(?:\.\d)?) ★(.*)$/.exec(x);
    if (m) { const it = mk("span", "ct-it ct-rating", `${m[1]} `); const st = mk("span", "ct-stars", "★★★★★"); st.style.setProperty("--r", m[1]); st.setAttribute("aria-label", `${m[1]} out of 5`); it.append(st); if (m[2].trim()) it.append(m[2]); fl.append(it); continue; }
    fl.append(mk("span", "ct-it", k === "Total time" || k === "Time" ? x : `${k} ${x}`));
  }
  if (fl.children.length) box.append(fl);
  for (const l of v.lists) {
    if (l.para) { box.append(mk("p", "ct-qv-p", l.items[0])); continue; }
    const n = QV_SHOW[l.label] || 3;
    const ul = mk(l.ordered ? "ol" : "ul", `ct-qv-list${l.qa ? " ct-qv-qa" : ""}`);
    l.items.forEach((t, i) => {
      const li = mk("li");
      if (l.qa) { const [q, ...a] = t.split("\n"); li.append(mk("div", "ct-qv-q", q), mk("div", "ct-qv-a", a.join(" "))); } else li.textContent = t;
      if (i >= n) li.hidden = true;
      ul.append(li);
    });
    box.append(ul);
    if (l.items.length > n) {
      const more = mk("button", "ct-qv-more", `${l.items.length - n} more ${l.label} ⌄`);
      more.type = "button";
      more.onclick = () => { ul.querySelectorAll("li[hidden]").forEach((x) => { x.hidden = false; }); more.remove(); };
      box.append(more);
    }
  }
  v.text.slice(0, 3).forEach((t) => box.append(mk("p", "ct-qv-p", t)));
  return box;
};
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest(".ct-qv-b");
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  const el = b.closest(".result-item");
  const a = el && el.querySelector("a.result-title");
  const body = el && el.querySelector(".result-body");
  const u = (el && el.dataset.resultUrl) || (a && a.href) || "";
  const menu = b.closest(".result-actions-menu");
  if (menu) menu.hidden = true;
  if (!u || !body) return;
  const open = [...body.children].find((x) => x.classList.contains("ct-qv"));
  if (open) { open.remove(); b.textContent = "Quick view"; return; }
  const box = mk("div", "ct-qv"); box.append(mk("div", "ct-qv-none", "Loading quick view…"));
  body.append(box);
  b.textContent = "Close quick view";
  const j = await bridge("qv", { u }).catch(() => null);
  if (!box.isConnected) return;
  const v = j && j.v && Array.isArray(j.v.facts) && Array.isArray(j.v.lists) && Array.isArray(j.v.text) ? j.v : null;
  const nb = qvBox(v);
  box.replaceWith(nb);
  nb.querySelectorAll(".ct-fit").forEach(fitLine);
  if (fitRO) fitRO.observe(nb);
  // The page says it's for subscribers (isAccessibleForFree: false): the Paywall word joins the source line
  const cite = el.querySelector(".result-cite");
  if (v && v.facts.some(([k, x]) => k === "Access" && x === "Paywall") && cite && !el.querySelector(".result-url-row .ct-paywall:not(.ct-pdf)")) cite.after(mk("span", "ct-paywall", "Paywall"));
}, true);

// Inline "4.8 ★ · 45 min" on the source line of first-screen results for recipe and review searches (spec 11).
// Drawn before paint from this browser's copy (ct-qvs, 12 h; this tab only unless Personalized results is on); results not in it are asked for after the results are
// drawn (server reads their pages, skipping sites that block it) and kept for the next visit: never inserted late.
const QVS_KEY = "ct-qvs";
const qvs = (() => { let m = {}; try { const c = JSON.parse(KEEP.getItem(QVS_KEY) || "{}"); if (c && typeof c === "object") m = c; } catch {} const now = Date.now(); for (const k of Object.keys(m)) if (!(now - m[k][1] < 432e5)) delete m[k]; return m; })();
const starsWanted = (q) => CT.shapeOf(q) === "recipe" || /\b(?:reviews?|rating|ratings|rated)\b/i.test(q);
let starsKey = "";
const starsPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (!webTab || !list || SHOW.stars === false || starsKey === key || drawnFor === key) return;
  const rows = [...list.querySelectorAll(".result-item")].filter((x) => x.style.display !== "none" && !x.classList.contains("ct-grouped")).slice(0, 6);
  if (!rows.length) return;
  starsKey = key;
  let page = 1;
  try { page = Number(keyURL(key).searchParams.get("page") || 1); } catch {}
  if (page > 1 || !starsWanted(curQ())) return;
  const ask = [];
  for (const el of rows) {
    const a = el.querySelector("a.result-title"), u = (el.dataset.resultUrl || (a && a.href) || "");
    const c = u && qvs[qHash(u)], cite = el.querySelector(".result-cite");
    if (c && cite) {
      const t = mk("span", "ct-paywall ct-stars-l");
      const m = /^(\d+(?:\.\d)?) ★(.*)$/.exec(c[0]);
      if (m) { t.append(`${m[1]} `); const st = mk("span", "ct-stars", "★★★★★"); st.style.setProperty("--r", m[1]); st.setAttribute("aria-label", `${m[1]} out of 5`); t.append(st, m[2]); } else t.textContent = c[0];
      (el.querySelector(".result-url-row .ct-pdf, .result-url-row .ct-paywall, .result-url-row .ct-date") || cite).after(t);
    }
    else if (u && !c) ask.push(u);
  }
  if (ask.length) setTimeout(() => bridge("qvs", {}, JSON.stringify({ u: ask })).then((j) => {
    if (!j || !j.s || typeof j.s !== "object") return;
    for (const [u, t] of Object.entries(j.s)) if (typeof t === "string" && t.length < 60) qvs[qHash(u)] = [t, Date.now()];
    const ks = Object.keys(qvs); if (ks.length > 500) ks.sort((a, b) => qvs[a][1] - qvs[b][1]).slice(0, ks.length - 500).forEach((k) => delete qvs[k]);
    try { KEEP.setItem(QVS_KEY, JSON.stringify(qvs)); } catch {}
  }).catch(() => {}), 0);
};

// Meaning switcher (spec 9, v105): one row of chips when the search's words name several things (CT.meaningSwitch
// on the kp answer's alts); the meaning the results are about is marked. Every tab, phone and PC, at the very top of
// the results; drawn before paint only (never moves what's on screen). After a tap, the next page shows the same row
// with that chip marked and "All meanings" first (sessionStorage ct-mean: this tab of the browser only, never learned).
let meanKey = "";
const MEAN_KEY = "ct-mean";
const meanRow = (chips) => {
  const row = mk("nav", "ct-mean");
  row.setAttribute("aria-label", "Meanings");
  for (const c of chips) {
    const a = mk(c.cur ? "span" : "a", `ct-mean-a${c.cur ? " ct-mean-cur" : ""}`, c.text);
    if (c.cur) a.setAttribute("aria-current", "true"); else a.href = goTo(c.q);
    if (c.title) a.title = c.title;
    row.append(a);
  }
  return edgeRow(row);
};
const meanTop = (list, el) => { const m = list.firstElementChild; if (m && m.classList.contains("ct-mean")) m.after(el); else list.prepend(el); };
const meanPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (!list || SHOW.mean === false || meanKey === key || drawnFor === key) return;
  const rows = [...list.querySelectorAll(".result-item, .image-card, .video-card")].filter((x) => x.style.display !== "none");
  if (!rows.length) return;
  const q = curQ();
  let st = null; try { st = JSON.parse(sessionStorage.getItem(MEAN_KEY) || "null"); } catch {}
  let chips = st && st.base && String(st.base).toLowerCase() !== q.trim().toLowerCase() ? CT.meaningAfter(st.chips, st.base, q) : null;
  if (!chips) {
    const d = ready("kp", key);
    if (d === undefined) return; // still waiting: the next pass before paint tries again
    meanKey = key;
    const alts = d && d.kp && d.kp.alts;
    chips = alts && CT.meaningSwitch(q, alts, rows.map((x) => x.textContent || ""), d.kp.ms);
    if (chips) try { sessionStorage.setItem(MEAN_KEY, JSON.stringify({ base: q.trim(), chips })); } catch {}
  }
  meanKey = key;
  document.querySelectorAll(".ct-mean").forEach((x) => x.remove());
  if (chips) list.prepend(meanRow(chips));
};

// ===== Glance card (v104; replaces the knowledge and product panels) =====
// One card, the same on phone and PC and on every tab it shows on: name, a muted what-it-is line, a few decision facts
// ranked against the search (CT.glanceFacts), one action button + the source on the right. At the top of the results
// (no side column). Data: Wikidata/Wikipedia (kp, asked at page load), the top pages' JSON-LD (product) and, for a
// repo/package/paper among the top results, GitHub/npm/PyPI/OpenAlex (product route's src). People: only those with
// an English Wikipedia article (public figures). Glance-level only: deeper reading is the source's job.
const kpWanted = (q, anyTab) => {
  if ((!webTab && !anyTab) || !CT.kpQuery(q) || shaped(q) || bangFor(q) || TYPE_WORDS.test(q) || CT.answer(q, Date.now(), { fx: FX }) || AI_WORDS.test(q)) return false;
  try { if (CT.namedSites(q, PSL()).size) return false; } catch {}
  return true;
};
// v194: a search worded any other way gets the card of what its results are about (kp.res): only searches that no
// other answer, site or plain-list mode owns
const kpAny = (q) => webTab && !!q && !shaped(q) && !bangFor(q) && !q.startsWith("!") && !CT.answer(q, Date.now(), { fx: FX }) && (() => { try { return !CT.namedSites(q, PSL()).size; } catch { return true; } })();
let kpKey = "";
// The card on screen for this search (v140): its meanings (the row above it), their cards, the meaning shown, the
// default one ("All meanings": the one most of the results are about) and the user's own pick (if any)
const GL = { key: "", chips: null, cards: {}, q: "", def: "", pick: "" };
const glanceCard = (g, kind) => {
  g = CT.glanceClean(g);
  const box = mk("aside", `ct-kp ct-glance ct-gl-${kind}`);
  box.setAttribute("aria-label", `About ${g.name}`);
  const head = mk("div", "ct-kp-head");
  const name = mk(g.link ? "a" : "div", "ct-kp-name", g.name);
  if (g.link) { name.href = g.link; name.rel = "noopener"; }
  head.append(name);
  if (g.what) head.append(mk("div", "ct-kp-type", g.what));
  box.append(head);
  if (g.facts && g.facts.length) {
    const facts = mk("dl", "ct-gl-facts");
    for (const f of g.facts) { const r = mk("div", "ct-gl-f"); r.append(mk("dt", "", f.k), mk("dd", "", f.v)); facts.append(r); }
    box.append(facts);
  }
  const foot = mk("div", "ct-gl-foot");
  if (g.act && /^https?:\/\//.test(g.act.u)) { const b = mk("a", "ct-gl-act", g.act.t); b.href = g.act.u; b.rel = "noopener"; foot.append(b); }
  if (AI_ON.on) { const k = mk("button", "ct-gl-act ct-gl-ask", "✦ Ask AI"); k.type = "button"; k.addEventListener("click", () => askOpen(box, g)); foot.append(k); }
  if (g.src && /^https?:\/\//.test(g.src.u)) { const s = mk("a", "ct-gl-src", `${g.src.t} ↗`); s.href = g.src.u; s.rel = "noopener"; foot.append(s); }
  if (foot.childElementCount) box.append(foot);
  return box;
};
// Ask AI (v140): a follow-up about what the card shows, right in the card (your tap opens it, so it may grow): the
// answers stack above one text box; each is written by ai-summary's model from the card's facts and summary, the top
// results and the earlier turns (server askFor). No answer -> a short line in its place.
const askOpen = (box, g) => {
  let f = box.querySelector(".ct-gl-askf");
  if (!f) {
    f = mk("form", "ct-gl-askf");
    const inp = mk("input", "ct-gl-in");
    Object.assign(inp, { type: "text", name: "a", autocomplete: "off", maxLength: 300, placeholder: `Ask about ${g.name}` });
    inp.enterKeyHint = "send";
    inp.setAttribute("aria-label", `Ask AI about ${g.name}`);
    const go = mk("button", "ct-gl-send", "↑"); go.type = "submit"; go.setAttribute("aria-label", "Ask");
    f.append(inp, go);
    const log = mk("div", "ct-gl-log"); log.setAttribute("aria-live", "polite");
    const hist = [];
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const a = inp.value.trim();
      if (!a || f.dataset.busy) return;
      inp.value = ""; f.dataset.busy = "1";
      const qa = mk("div", "ct-gl-qa"), ans = mk("div", "ct-gl-qt");
      ans.append(mk("span", "ct-ai-line"), mk("span", "ct-ai-line"));
      qa.setAttribute("aria-busy", "true");
      qa.append(mk("div", "ct-gl-qq", a), ans);
      log.append(qa);
      bridge("askai", {}, JSON.stringify({ q: curQ(), a, c: { name: g.name, what: g.what || "", facts: g.facts || [], x: g.x || "" }, h: hist, r: topRes(6) }))
        .then((j) => (j && typeof j.a === "string" ? j.a : null), () => null)
        .then((t) => {
          qa.removeAttribute("aria-busy");
          ans.replaceChildren(t || "AI couldn't answer that right now");
          if (t) hist.push([a, t]); else ans.classList.add("ct-gl-qerr");
          delete f.dataset.busy;
        });
    });
    box.append(log, f);
  }
  f.querySelector("input").focus({ preventScroll: true });
};
// Picks are remembered for this search in this browser tab (sessionStorage ct-kpsel); "All meanings" forgets it
const KPSEL = "ct-kpsel";
const kpSel = (q, id) => { try { const m = JSON.parse(sessionStorage.getItem(KPSEL) || "{}"); if (id) m[q.toLowerCase()] = id; else delete m[q.toLowerCase()]; sessionStorage.setItem(KPSEL, JSON.stringify(m)); } catch {} };
// The meanings row above the card (v140, the user: only there, never repeated inside the card): "All meanings" first,
// then every meaning (most likely first, a fixed order), the one shown marked. A tap swaps the card in place (no new
// search: its data came with the first answer or comes from one /kp?id= ask); a meaning whose card can't be had opens
// its search instead (as does a tap with a modifier, for a new tab).
const glRow = () => {
  const chips = [{ text: "All meanings", q: GL.q, id: "", cur: !GL.pick, title: "The meaning most results are about" }, ...CT.meaningOrder(GL.chips, GL.def).map((c) => ({ ...c, cur: !!GL.pick && c.id === GL.pick }))];
  const row = meanRow(chips);
  [...row.children].forEach((a, i) => {
    const c = chips[i];
    if (c.cur) return;
    a.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); glanceSwap(c.id, a); });
  });
  return row;
};
const glanceSwap = (id, a) => {
  const box = document.querySelector("#results-list > .ct-gl-kp") || document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]'), want = id || GL.def;
  if (!box || GL.key !== searchId() || !want) { location.href = a.href; return; }
  const show = (kp) => {
    if (!kp || !kp.title || !box.isConnected) { location.href = a.href; return; }
    GL.cards[want] = kp; GL.pick = id; kpSel(GL.q, id);
    if (box.classList.contains("ct-ans")) infoTop(CT.kpGlance(kp, GL.q), "kp", true);
    else { const nb = glanceCard(CT.kpGlance(kp, GL.q), "kp"); box.replaceWith(nb); fadeIn(nb); }
    const old = document.querySelector("#results-list > .ct-mean");
    if (old) { const nr = glRow(); old.replaceWith(nr); nr.scrollLeft = old.scrollLeft; }
  };
  if (GL.cards[want]) show(GL.cards[want]);
  else { a.setAttribute("aria-busy", "true"); bridge("kp", { id: want }).then((j) => show(j && j.kp), () => { location.href = a.href; }); }
};
const glanceOn = (list) => [...list.children].find((x) => x.classList.contains("ct-glance")) || document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]');
// The top spot of Web (v140): the card when there is one, else the AI answer (page/09: its spot is drawn from the
// first paint at its final size). The card goes in only in the pass that draws the results, never after (zero
// layout shift): its data comes with the results (server ctResults, inline.js early), so a reload or a tab switch
// decides the same way.
let kpLateKey = "";
const kpPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (kpKey !== key) { kpKey = key; document.querySelectorAll(".ct-glance").forEach((x) => x.remove()); }
  // v213 (NEXT task 19, speed): the results no longer wait for the card's data; when it lands after they're drawn it
  // still fills the top box, in place (same size: nothing moves), once per search; no list card, meaning row or hidden
  // result then (those would move what's already on screen)
  const late = drawnFor === key;
  if (!list || !webTab || SHOW.kp === false || glanceOn(list) || (late && kpLateKey === key)) return;
  const d = ready("kp", key), kp0 = d && d.kp;
  if (!kp0 || (early.get("kp") || {}).meanOnly) return;
  kpLateKey = key; // data in hand: decided once (in the pass that draws, or the first after it)
  const rows = [...list.querySelectorAll(".result-item")];
  if (!rows.length) return;
  // Which meaning (v135): the user's pick for this search, else the one these results are about (CT.meaningPick)
  const q = curQ();
  const cards = { ...(kp0.cards || {}) };
  if (kp0.qid && kp0.title) cards[kp0.qid] = kp0;
  const chips = kp0.alts ? CT.meaningSwitch(q, kp0.alts, rows.map((r) => r.textContent || ""), kp0.ms) : null;
  let mine = ""; try { mine = (JSON.parse(sessionStorage.getItem(KPSEL) || "{}"))[q.toLowerCase()] || ""; } catch {}
  // ...then the meaning this tab's earlier searches point to (M2b, /ctx: only when it was in hand by now, never waited for)
  const cx = ready("ctx", key), ctxId = (!mine && cx && cx.pick) || "";
  const has = (id) => !!cards[id], best = chips && CT.meaningPick(chips, has, mine || ctxId);
  const urls = rows.map((r) => r.querySelector("a.result-title")?.href || "");
  let kp = best ? cards[best.id] : kp0;
  let m = kp && kp.title && kp.name ? CT.kpMatch(kp.title, urls, kp.hosts, kp.desc) : { ok: false, wiki: [] };
  // v194: the name's own card isn't what the results hold (or the search isn't a bare name): the card of what the
  // results are about (server kp.res), when its article is among them, in the same top box and layout
  // v229: only a thing the search names (CT.namesIt), the same rule as every other card
  const r0 = kp0.res, mr = !m.ok && r0 && r0.title && r0.name && CT.namesIt(q, r0.name, "") ? CT.kpMatch(r0.title, urls, r0.hosts, r0.desc) : null;
  if (mr && mr.ok) { kp = r0; m = mr; }
  if (!kp || !kp.title || !kp.name) return;
  // backed by an encyclopedia page among the results, or by the results themselves: 2+ of them about this meaning,
  // or by your pick / this tab's searches
  // ...or, for a song's lyrics or chords (v172 ⚑: "song info" on top; lyrics sites, not Wikipedia, fill those results),
  // a song or single by that name
  const song = CT.kpSongAsk(q) && /\b(?:song|single)\b/i.test(kp.desc || "");
  // (v194: with meaning vectors, "2+ results" = the meaning holds most of the top results, sc > 1/2)
  if (!m.ok && !song && !(best && kp === cards[best.id] && ((typeof best.sc === "number" ? best.sc > 0.5 : best.cov >= 2) || best.id === mine || best.id === ctxId))) return;
  if (late) { if (infoTop(CT.kpGlance(kp, q), "kp")) spdMark("kpLate"); return; }
  { const was = boxWas(q); if (was && was !== boxId("kp", CT.kpGlance(kp, q).name)) return; } // v229: before anything moves
  for (const i of m.wiki) rows[i].dataset.ctKp = "1"; // the card replaces that result
  const def = (chips && CT.meaningPick(chips, has, "")) || null;
  Object.assign(GL, { key, chips, cards, q, def: (def && def.id) || kp0.qid || (best && best.id) || "", pick: best && mine && best.id === mine ? mine : "" });
  document.querySelectorAll(".ct-mean").forEach((x) => x.remove());
  // v172 ⚑ (one box on top, never a snippet and a card: "that snippet could be product info, song info, or ai
  // summary"): the card's data goes in the top box; the list card only when an answer holds the top
  const put = infoTop(CT.kpGlance(kp, q), "kp");
  if (put === null) return; // v229: this search's box showed something else before
  if (!put) list.prepend(glanceCard(CT.kpGlance(kp, q), "kp"));
  if (chips && kp !== r0) { list.prepend(glRow()); meanKey = key; }
  // v160 ⚑: the snippet / AI spot above stays: the card goes under it, never in its place ("there should always be a
  // reserved space for snippet")
};

// Product / repo / package / paper card: asked once the results are on the page (every first page: whether there is
// one is decided by the real signal, product data or an API answer for the top pages). It arrives after the results
// are drawn, so it goes in before paint only when it can (never pushing seen results): otherwise at the first result
// below the screen. One card per search: a knowledge card already shown wins.
const PD = { key: "", asked: false, d: null, done: false };
// v165 ⚑ (a made-up word got a GitHub repo card): a card shows only when the search names its subject (CT.namesIt)
const prodAbout = (d, q) => {
  if (!d) return null;
  // v229 (DESIGN.md: a swimming-goggles paper topped "wearing sports goggles uncomfy" on the one word "goggles"; its
  // page was about the search, so the old "page is about it" fallback let it in): the search must name the card's thing
  return CT.namesIt(q, d.name, `${d.link || ""} ${d.what || ""}`) ? d : null;
};
// v220 (task 21): no product/repo: a top page's JSON-LD kind card (recipe, film, book, app, shop: CT.ldGlance)
const prodCard = (j, q) => prodAbout(j && j.src && j.src.name ? CT.srcGlance(j.src, q) : CT.prodShow(j && j.v) ? CT.prodGlance(j.v, q) : j && j.ld ? CT.ldGlance(j.ld, q) : null, q);
// v149: the card's data when it came with the results (server prodWith -> inline.js __ctPRW), else undefined
const prodEarly = (key) => {
  try {
    const u = keyURL(key), w = globalThis.__ctPRW;
    if (!w || Number(u.searchParams.get("page") || 1) > 1) return undefined;
    const q = (u.searchParams.get("q") || "").trim(), j = w.get(q.toLowerCase());
    return j && !shaped(q) ? prodCard(j, q) || undefined : undefined;
  } catch { return undefined; }
};
const productPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (PD.key !== key) { Object.assign(PD, { key, asked: false, d: null, done: false }); document.querySelectorAll(".ct-gl-prod").forEach((x) => x.remove()); }
  if (!webTab || SHOW.kp === false || PD.done || !list) return;
  if (!PD.asked) {
    const pe = list.querySelector(".result-item") ? prodEarly(key) : undefined;
    if (pe) { PD.asked = true; PD.d = pe; }
    else {
      const nd = ready("needs", key);
      if (nd === undefined || !list.querySelector(".result-item")) return;
      PD.asked = true;
      let pg = 1; try { pg = Number(keyURL(key).searchParams.get("page") || 1); } catch {}
      if (pg > 1 || shaped()) { PD.done = true; return; }
      const rs = topRes(6), q = curQ();
      bridge("product", { q, u: rs.map((r) => r.u).join("|") }).then((j) => {
        if (PD.key !== key) return;
        PD.d = prodCard(j, q);
        if (!PD.d) PD.done = true; else safe("prod", productPass);
      }, () => { PD.done = true; });
      return;
    }
  }
  if (!PD.d) return;
  if (glanceOn(list)) { PD.done = true; return; }
  // v172 ⚑: product / repo / package facts are the top box (in place, same size: fine even after paint)
  const put = infoTop(PD.d, "prod");
  if (put || put === null) { PD.done = true; return; } // v229: null = this search's box showed something else before
  const card = glanceCard(PD.d, "prod");
  if (drawnFor !== key) {
    // In the pass that draws the results it goes on top of the results (v149), under the snippet / AI spot (v160)
    PD.done = true; meanTop(list, card);
    return;
  }
  const v = [...list.querySelectorAll(".result-item")].filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped"));
  if (v[0] && v[0].getBoundingClientRect().top >= innerHeight) { PD.done = true; meanTop(list, card); return; }
  const below = v.find((el) => el.getBoundingClientRect().top >= innerHeight);
  if (!below) return; // wait for endless scroll to put a result below the screen
  PD.done = true;
  below.before(card);
};
addEventListener("scroll", () => { if (PD.d && !PD.done) safe("prod", productPass); }, { passive: true });

// Tab row: degoog redraws its tabs when the page comes back into view (and when extensions are saved) and can leave a
// copy of a tab, no active tab or the wrong one. One tab per kind, exactly one underlined (the one you're on), and
// Tools then ⚑ last, after every redraw.
let tabNow = "";

// Sideways rows on a mouse (v139): the meanings row and every other row that scrolls sideways (overflow-x auto, no
// vertical scroll) scrolls with a plain wheel and with a click-drag, like a trackpad swipe does on the Mac. Found by
// computed style, not by class, so any such row works. The wheel only takes over while the row can still move that
// way (at either end the page scrolls as usual); a drag of more than a few pixels never counts as a tap on a chip.
const sideRow = (t) => {
  for (let e = t instanceof Element ? t : null; e && e !== document.body; e = e.parentElement) {
    if (e.scrollWidth <= e.clientWidth + 1) continue;
    // v187 ⚑ ("can't scroll it on PC", reproduced in headless: wheel and drag moved it 0 px): overflow-x auto makes the
    // computed overflow-y auto too (CSS), so the old overflowY test rejected every row. "No vertical scroll" = its
    // content doesn't overflow it vertically.
    if (e.scrollHeight > e.clientHeight + 1) continue;
    if (/auto|scroll/.test(getComputedStyle(e).overflowX)) return e;
  }
  return null;
};
addEventListener("wheel", (ev) => {
  if (ev.ctrlKey || ev.shiftKey || Math.abs(ev.deltaX) >= Math.abs(ev.deltaY)) return; // trackpad sideways / zoom: the browser's own
  const row = sideRow(ev.target);
  if (!row) return;
  const d = ev.deltaY * (ev.deltaMode === 1 ? 40 : ev.deltaMode === 2 ? row.clientWidth : 1);
  const max = row.scrollWidth - row.clientWidth;
  if ((d > 0 && row.scrollLeft >= max - 1) || (d < 0 && row.scrollLeft <= 0)) return;
  ev.preventDefault();
  row.scrollLeft = Math.max(0, Math.min(max, row.scrollLeft + d));
}, { passive: false });
let sideDrag = null;
addEventListener("pointerdown", (ev) => {
  if (ev.pointerType !== "mouse" || ev.button) return;
  const row = sideRow(ev.target);
  sideDrag = row ? { row, x: ev.clientX, left: row.scrollLeft, moved: false } : null;
});
addEventListener("pointermove", (ev) => {
  const g = sideDrag;
  if (!g || !(ev.buttons & 1)) return;
  const dx = ev.clientX - g.x;
  if (!g.moved && Math.abs(dx) < 6) return;
  g.moved = true; g.row.scrollLeft = g.left - dx; ev.preventDefault();
});
addEventListener("click", (ev) => { if (sideDrag && sideDrag.moved) { ev.preventDefault(); ev.stopPropagation(); } sideDrag = null; }, true);
addEventListener("dragstart", (ev) => { if (sideDrag && sideRow(ev.target)) ev.preventDefault(); }, true); // links would start a native drag
