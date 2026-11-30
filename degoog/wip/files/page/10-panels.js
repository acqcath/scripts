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
// Drawn before paint from this browser's copy (ct-qvs, 12 h); results not in it are asked for after the results are
// drawn (server reads their pages, skipping sites that block it) and kept for the next visit: never inserted late.
const QVS_KEY = "ct-qvs";
const qvs = (() => { let m = {}; try { const c = JSON.parse(localStorage.getItem(QVS_KEY) || "{}"); if (c && typeof c === "object") m = c; } catch {} const now = Date.now(); for (const k of Object.keys(m)) if (!(now - m[k][1] < 432e5)) delete m[k]; return m; })();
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
    try { localStorage.setItem(QVS_KEY, JSON.stringify(qvs)); } catch {}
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
  return row;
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
    chips = alts && CT.meaningSwitch(q, alts, rows.map((x) => x.textContent || ""));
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
let kpKey = "";
const glanceCard = (g, kind) => {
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
  if (g.act || g.src) {
    const foot = mk("div", "ct-gl-foot");
    if (g.act && /^https?:\/\//.test(g.act.u)) { const b = mk("a", "ct-gl-act", g.act.t); b.href = g.act.u; b.rel = "noopener"; foot.append(b); }
    if (g.src && /^https?:\/\//.test(g.src.u)) { const s = mk("a", "ct-gl-src", `${g.src.t} ↗`); s.href = g.src.u; s.rel = "noopener"; foot.append(s); }
    box.append(foot);
  }
  return box;
};
// The card's other meanings (v135): one swipe row under its facts, the shown one marked; a tap swaps the card in place
// (no new search: its data comes with the first answer or, for the rest, one /kp?id= ask) and is remembered for this
// search in this browser tab (sessionStorage ct-kpsel). A meaning whose card can't be had opens its search instead.
const KPSEL = "ct-kpsel";
const meanStrip = (chips, curId, cards, q) => {
  const nav = mk("nav", "ct-gl-alts"); nav.setAttribute("aria-label", "Other meanings");
  for (const c of CT.meaningOrder(chips, curId)) {
    const cur = c.id === curId, b = mk(cur ? "span" : "a", `ct-mean-a${cur ? " ct-mean-cur" : ""}`, c.text);
    b.title = c.title || "";
    if (cur) b.setAttribute("aria-current", "true");
    else {
      b.href = goTo(c.q);
      b.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; // a new tab: the plain search
        e.preventDefault();
        const box = nav.closest(".ct-glance");
        const swap = (kp) => {
          if (!kp || !kp.title || !box || !box.isConnected) { location.href = b.href; return; }
          cards[c.id] = kp;
          try { const m = JSON.parse(sessionStorage.getItem(KPSEL) || "{}"); m[q.toLowerCase()] = c.id; sessionStorage.setItem(KPSEL, JSON.stringify(m)); } catch {}
          const nb = glanceCard(CT.kpGlance(kp, q), "kp"), ns = meanStrip(chips, c.id, cards, q);
          nb.append(ns); box.replaceWith(nb); fadeIn(nb);
        };
        if (cards[c.id]) swap(cards[c.id]);
        else { b.setAttribute("aria-busy", "true"); bridge("kp", { id: c.id }).then((j) => swap(j && j.kp)).catch(() => { location.href = b.href; }); }
      });
    }
    nav.append(b);
  }
  return nav;
};
const glanceOn = (list) => [...list.children].find((x) => x.classList.contains("ct-glance"));
const kpPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (kpKey !== key) { kpKey = key; document.querySelectorAll(".ct-glance").forEach((x) => x.remove()); }
  if (!list || !webTab || SHOW.kp === false || glanceOn(list)) return;
  const d = ready("kp", key), kp0 = d && d.kp;
  if (!kp0 || early.get("kp").meanOnly) return;
  const late = drawnFor === key;
  // Late (after the results are on screen): only in place of the AI spot, so the list moves by the small difference
  // in height instead of the whole card
  const spot = document.querySelector("#at-a-glance > .ct-ai");
  if (late && !spot) return;
  const rows = [...list.querySelectorAll(".result-item")];
  if (!rows.length) return;
  // Which meaning (v135): the one these results are about (CT.meaningPick), not just Wikidata's first item
  const q = curQ();
  const cards = { ...(kp0.cards || {}) };
  if (kp0.qid && kp0.title) cards[kp0.qid] = kp0;
  const chips = kp0.alts ? CT.meaningSwitch(q, kp0.alts, rows.map((r) => r.textContent || "")) : null;
  let mine = ""; try { mine = (JSON.parse(sessionStorage.getItem(KPSEL) || "{}"))[q.toLowerCase()] || ""; } catch {}
  const best = chips && CT.meaningPick(chips, (id) => !!cards[id], mine);
  const kp = best ? cards[best.id] : kp0;
  if (!kp || !kp.title || !kp.name) return;
  const m = CT.kpMatch(kp.title, rows.map((r) => r.querySelector("a.result-title")?.href || ""), kp.hosts, kp.desc);
  // backed by an encyclopedia page among the results, or by the results themselves: 2+ of them about this meaning
  if (!m.ok && !(best && (best.cov >= 2 || best.id === mine))) return;
  if (!late) for (const i of m.wiki) rows[i].dataset.ctKp = "1"; // the card replaces that result (before paint only)
  const card = glanceCard(CT.kpGlance(kp, q), "kp");
  if (chips) { card.append(meanStrip(chips, kp.qid || (best && best.id), cards, q)); if (!late) document.querySelectorAll(".ct-mean").forEach((x) => x.remove()); } // the row above would repeat it (never removed once on screen)
  // Its place by worth (M2): the info share x the AI's score for the page it replaces; else on top
  const fit = Math.max(...m.wiki.map((i) => info(rows[i])?.ai).filter((x) => typeof x === "number"));
  const at = !late && isFinite(fit) && byWorth("info", fit);
  if (at) { if (at.before) at.before.before(card); else endOf(at.after).after(card); } else meanTop(list, card);
  if (aiVal) { aiVal = false; document.querySelectorAll("#at-a-glance > .ct-ai").forEach((x) => x.remove()); const g = document.getElementById("at-a-glance"); if (g) aiPass(g, key); } // the card is what's on top now
};

// Product / repo / package / paper card: asked once the results are on the page (every first page: whether there is
// one is decided by the real signal, product data or an API answer for the top pages). It arrives after the results
// are drawn, so it goes in before paint only when it can (never pushing seen results): otherwise at the first result
// below the screen. One card per search: a knowledge card already shown wins.
const PD = { key: "", asked: false, d: null, done: false };
const productPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (PD.key !== key) { Object.assign(PD, { key, asked: false, d: null, done: false }); document.querySelectorAll(".ct-gl-prod").forEach((x) => x.remove()); }
  if (!webTab || SHOW.kp === false || PD.done || !list) return;
  if (!PD.asked) {
    const nd = ready("needs", key);
    if (nd === undefined || !list.querySelector(".result-item")) return;
    PD.asked = true;
    let pg = 1; try { pg = Number(keyURL(key).searchParams.get("page") || 1); } catch {}
    if (pg > 1 || shaped()) { PD.done = true; return; }
    const rs = topRes(6), q = curQ();
    bridge("product", { q, u: rs.map((r) => r.u).join("|") }).then((j) => {
      if (PD.key !== key) return;
      PD.d = j && j.src && j.src.name ? CT.srcGlance(j.src, q) : CT.prodShow(j && j.v) ? CT.prodGlance(j.v, q) : null;
      if (!PD.d) PD.done = true; else safe("prod", productPass);
    }, () => { PD.done = true; });
    return;
  }
  if (!PD.d) return;
  if (glanceOn(list)) { PD.done = true; return; }
  const card = glanceCard(PD.d, "prod");
  if (drawnFor !== key) { PD.done = true; meanTop(list, card); return; }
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
    const s = getComputedStyle(e);
    if (/auto|scroll/.test(s.overflowX) && !/auto|scroll/.test(s.overflowY)) return e;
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
