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
  try { page = Number(new URL(key).searchParams.get("page") || 1); } catch {}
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

// Meaning line (spec 9): "Also: snakes · Monty Python" above the results when the words have several meanings and
// the results cover one (CT.meaningLine, from the knowledge panel's answer). Results pass only, never later.
let meanKey = "";
const meanPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (!webTab || !list || SHOW.mean === false || meanKey === key || drawnFor === key) return;
  const rows = [...list.querySelectorAll(".result-item")].filter((x) => x.style.display !== "none");
  if (!rows.length) return;
  meanKey = key;
  document.querySelectorAll(".ct-mean").forEach((x) => x.remove());
  const d = ready("kp", key), alts = d && d.kp && d.kp.alts;
  if (!alts) return;
  const q = curQ();
  const chips = CT.meaningLine(q, alts, rows.slice(0, 10).map((x) => `${x.querySelector("a.result-title")?.textContent || ""} ${x.querySelector(".result-snippet")?.textContent || ""}`));
  if (!chips) return;
  const line = mk("div", "ct-mean");
  line.append(mk("span", "ct-mean-l", "Also: "));
  chips.forEach((c, i) => { if (i) line.append(mk("span", "ct-mean-dot", " · ")); const a = mk("a", "ct-mean-a", c.text); a.href = goTo(c.q); line.append(a); });
  const after = [...list.children].find((x) => x.classList.contains("ct-kp") || x.classList.contains("ct-only"));
  if (after) after.after(line); else list.prepend(line);
};

// ===== Glance card (v104; replaces the knowledge and product panels) =====
// One card, the same on phone and PC and on every tab it shows on: name, a muted what-it-is line, a few decision facts
// ranked against the search (CT.glanceFacts), one action button + the source on the right. At the top of the results
// (no side column). Data: Wikidata/Wikipedia (kp, asked at page load), the top pages' JSON-LD (product) and, for a
// repo/package/paper among the top results, GitHub/npm/PyPI/OpenAlex (product route's src). People: only those with
// an English Wikipedia article (public figures). Glance-level only: deeper reading is the source's job.
const kpWanted = (q) => {
  if (!webTab || !CT.kpQuery(q) || shaped(q) || bangFor(q) || TYPE_WORDS.test(q) || CT.answer(q, Date.now(), { fx: FX }) || AI_WORDS.test(q)) return false;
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
const glanceOn = (list) => [...list.children].find((x) => x.classList.contains("ct-glance"));
const kpPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (kpKey !== key) { kpKey = key; document.querySelectorAll(".ct-glance").forEach((x) => x.remove()); }
  if (!list || !webTab || SHOW.kp === false || glanceOn(list)) return;
  const d = ready("kp", key), kp = d && d.kp;
  if (!kp || !kp.title || !kp.name) return;
  const late = drawnFor === key;
  // Late (after the results are on screen): only in place of the AI spot, so the list moves by the small difference
  // in height instead of the whole card
  const spot = document.querySelector("#at-a-glance > .ct-ai");
  if (late && !spot) return;
  const rows = [...list.querySelectorAll(".result-item")];
  if (!rows.length) return;
  const m = CT.kpMatch(kp.title, rows.map((r) => r.querySelector("a.result-title")?.href || ""), kp.hosts);
  if (!m.ok) return;
  if (!late) for (const i of m.wiki) rows[i].dataset.ctKp = "1"; // the card replaces that result (before paint only)
  const card = glanceCard(CT.kpGlance(kp, curQ()), "kp");
  // Its place by worth (M2): the info share x the AI's score for the page it replaces; else on top
  const fit = Math.max(...m.wiki.map((i) => info(rows[i])?.ai).filter((x) => typeof x === "number"));
  const at = !late && isFinite(fit) && byWorth("info", fit);
  if (at) { if (at.before) at.before.before(card); else endOf(at.after).after(card); } else list.prepend(card);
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
    let pg = 1; try { pg = Number(new URL(key).searchParams.get("page") || 1); } catch {}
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
  if (drawnFor !== key) { PD.done = true; list.prepend(card); return; }
  const v = [...list.querySelectorAll(".result-item")].filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped"));
  if (v[0] && v[0].getBoundingClientRect().top >= innerHeight) { PD.done = true; list.prepend(card); return; }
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
