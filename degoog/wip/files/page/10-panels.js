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
onClick(".ct-qv-b", async (e, b) => {
  e.preventDefault();
  e.stopPropagation();
  const el = b.closest(".result-item");
  const a = el && el.querySelector("a.result-title");
  const body = el && el.querySelector(".result-body");
  const u = (el ? resultUrl(el) : "");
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
  const page = pageOf(key);
  if (page > 1 || !starsWanted(curQ())) return;
  const ask = [];
  for (const el of rows) {
    const a = el.querySelector("a.result-title"), u = (resultUrl(el));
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

// Meanings row (spec 9, v105; v232 SPEC.md Meanings): when the search's words name several things, ONE row of
// pills right under the tabs, on every tab, phone and PC, never inside the box or anywhere else. No "All" pill: the
// first meaning (most of the top results) is the plain search and is marked by default; every other pill switches the
// WHOLE search to it ("mercury planet": engines, results, box, every tab). The row is kept for this browser tab
// (sessionStorage ct-mean: {base, chips}), so a switched search and every tab show the same row with that pill
// marked. Drawn in the pass that draws the results only (its data comes with them: server ctResults waits for it),
// never later: it never moves what's on screen. One meaning: no row.
// Task 163: this search as meant (server/07 meantSwap / readMeant): pills and cards are judged by it, not by a typed
// word nobody writes. "Search instead" = as typed.
const meantQ = (q = curQ()) => { try { const m = globalThis.__ctMEANT; return m && m.to && m.q === lower(q) && !new URL(location.href).searchParams.has("ct_keep") ? m.to : q; } catch { return q; } };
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
const meanKept = (q) => { try { const st = JSON.parse(sessionStorage.getItem(MEAN_KEY) || "null"); return (st && st.base && CT.meaningRow(st.chips, st.base, q)) || null; } catch { return null; } };
// This search's own row from its meanings (kp.alts + the /embed shares kp.ms); kept for the pills' searches and tabs
const meanOwn = (q, kp, rows) => {
  const ch = kp && kp.alts ? CT.meaningOther(CT.meaningSwitch(q, kp.alts, rows.map((x) => x.textContent || ""), kp.ms), kp.oth) : null; // task 158: + the Other pill
  const row = ch && CT.meaningRow(ch, q, q);
  if (row) try { sessionStorage.setItem(MEAN_KEY, JSON.stringify({ base: q.trim(), chips: ch })); } catch {}
  return row;
};
// task 44: a tapped meaning pill searches its words, but the box keeps what you typed ("mercury", not "mercury planet")
const meanBox = () => {
  const box = document.getElementById("results-search-input");
  if (!box || box === document.activeElement) return;
  let st = null; try { st = JSON.parse(sessionStorage.getItem(MEAN_KEY) || "null"); } catch {}
  const typed = st && CT.meaningTyped(st.chips, st.base, curQ());
  if (typed && box.value !== typed) box.value = typed;
};
const meanPass = () => {
  if (SHOW.mean !== false) meanBox();
  const key = searchId(), list = document.getElementById("results-list");
  if (!list || SHOW.mean === false || meanKey === key || drawnFor === key) return;
  const rows = [...list.querySelectorAll(".result-item, .image-card, .video-card")].filter((x) => x.style.display !== "none");
  if (!rows.length) return;
  const q = meantQ();
  let row = meanKept(q);
  if (!row) {
    const d = ready("kp", key);
    if (d === undefined) return; // still waiting: the next pass before paint tries again
    row = meanOwn(q, d && d.kp, rows);
  }
  meanKey = key;
  document.querySelectorAll(".ct-mean").forEach((x) => x.remove());
  if (!row) return;
  // ⚑ 1797708227452 ("the pill row should always be on top of everything"): the row goes above the answer box and
  // the typo line too (#results-main's first box), not into the results list under them
  const main = document.getElementById("results-main"), r = meanRow(row);
  if (main && main.contains(list)) main.prepend(r); else list.prepend(r);
};

// ===== Glance card (v104; replaces the knowledge and product panels) =====
// One card, the same on phone and PC and on every tab it shows on: name, a muted what-it-is line, a few decision facts
// ranked against the search (CT.glanceFacts), one action button + the source on the right. At the top of the results
// (no side column). Data: Wikidata/Wikipedia (kp, asked at page load), the top pages' JSON-LD (product) and, for a
// repo/package/paper among the top results, GitHub/npm/PyPI/OpenAlex (product route's src). People: only those with
// an English Wikipedia article (public figures). Glance-level only: deeper reading is the source's job.
// No knowledge card for judgement or explanation questions (the AI spot answers those)
const KP_SKIP = /^(?:why|how (?:does|do|did|is|are|can|come)|explain|what(?:'s| is| are) the (?:difference|best|point)|difference between|should i|is it worth)\b|\b(?:vs\.?|versus|compared? to|comparison|best|pros and cons|worth it|better than|or)\b/i;
const kpWanted = (q, anyTab) => {
  if ((!webTab && !anyTab) || !CT.kpQuery(q) || shaped(q) || bangFor(q) || TYPE_WORDS.test(q) || CT.answer(q, Date.now(), { fx: FX }) || KP_SKIP.test(q)) return false;
  try { if (CT.namedSites(q, PSL()).size) return false; } catch {}
  return true;
};
// v194: a search worded any other way gets the card of what its results are about (kp.res): only searches that no
// other answer, site or plain-list mode owns
const kpAny = (q) => webTab && !!q && !shaped(q) && !bangFor(q) && !q.startsWith("!") && !CT.answer(q, Date.now(), { fx: FX }) && (() => { try { return !CT.namedSites(q, PSL()).size; } catch { return true; } })();
let kpKey = "";
// v253 (Round 2 rule 3): action buttons carry a stroke icon (inline SVG, no request): doc = Manual, play = Listen/Trailer,
// pin = Directions, download, else the link arrow
const GL_ICON = [[/manual|docs|guide/i, "M6 3h9l3 3v15H6zM9 11h6M9 15h6"], [/listen|trailer|watch|play/i, "M7 4l13 8-13 8z"], [/direction|map/i, "M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zM12 10h.01"], [/download/i, "M12 4v11M7 11l5 5 5-5M5 20h14"]];
// v254 (rule 3): fact labels carry meaning icons too: clock = Total time/Length/Hours, people = Serves, flame = Calories,
// pin/phone replace the Address/Phone label (the label stays as the icon's name)
const FL_ICON = { "Total time": "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", Length: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", Hours: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", Serves: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 6a3 3 0 0 1 0 5M18 15c2 .6 3 2.2 3 5", Calories: "M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z", Address: "M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zM12 10h.01", Phone: "M5 4h4l2 5-2.5 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" };
const FL_ONLY = { Address: 1, Phone: 1 };
const glIcon = (t, d0) => {
  const d = d0 || (GL_ICON.find((x) => x[0].test(t)) || [0, "M7 17L17 7M9 7h8v8"])[1];
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ct-gl-ic"); s.setAttribute("aria-hidden", "true");
  p.setAttribute("d", d); s.append(p);
  return s;
};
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
    // v238 (Round 2 rule 4): 2 columns on PC when every value is short (more facts in the same height); else the first
    // GLANCE_ROWS only (CSS hides the .ct-gl-x rows; phone always 1 column of GLANCE_ROWS)
    const facts = mk("dl", CT.glanceTwo(g.facts) ? "ct-gl-facts ct-gl-2c" : "ct-gl-facts");
    g.facts.forEach((f, i) => { const r = mk("div", CT.glanceExtra(i) ? "ct-gl-f ct-gl-x" : "ct-gl-f"); const dt = mk("dt", "", FL_ICON[f.k] && FL_ONLY[f.k] ? "" : f.k); if (FL_ICON[f.k]) { dt.prepend(glIcon(f.k, FL_ICON[f.k])); if (FL_ONLY[f.k]) { dt.title = f.k; dt.setAttribute("aria-label", f.k); } } r.append(dt, mk("dd", "", f.v)); facts.append(r); });
    box.append(facts);
  }
  const foot = mk("div", "ct-gl-foot");
  if (g.act && /^https?:\/\//.test(g.act.u)) { const b = mk("a", "ct-gl-act"); b.append(glIcon(g.act.t), g.act.t); b.href = g.act.u; b.rel = "noopener"; foot.append(b); }
  if (AI_ON.on) { const k = mk("button", "ct-gl-act ct-gl-ask", "✦ AI"); k.type = "button"; k.setAttribute("aria-label", `AI answer about ${g.name}`); k.setAttribute("aria-expanded", "false"); k.addEventListener("click", () => askOpen(box, g)); foot.append(k); }
  if (g.src && /^https?:\/\//.test(g.src.u)) { const s = mk("a", "ct-gl-src", `${g.src.t} ↗`); s.href = g.src.u; s.rel = "noopener"; foot.append(s); }
  if (foot.childElementCount) box.append(foot);
  return box;
};
// ✦ on a card (Round 2 rule 13, task 41): "AI answer about it, in place": the card body (facts + actions) swaps to an
// AI answer about the thing with a back arrow; the name line and the box's spot stay (min-height = the card's height,
// so nothing below moves up). The answer is ai-summary's model (server askFor) from the card's facts and summary +
// the top results: 3 lines, then Show more when longer (rule 8), and the "Ask a follow-up" field under it; follow-ups
// stack above the field (your tap, so it may grow). No answer = retried once at once (rule 8), then a short line with
// Load again in the same slot. ← restores the card as it was; ✦ again shows the same answer (no second request).
const askOpen = (box, g) => {
  let v = box.querySelector(".ct-gl-aiv");
  if (!v) {
    v = mk("div", "ct-gl-aiv");
    const top = mk("div", "ct-gl-aitop");
    const back = mk("button", "ct-gl-back"); back.type = "button"; back.setAttribute("aria-label", `Back to the ${g.name} card`);
    back.append(glIcon("", "M15 5l-7 7 7 7"));
    back.addEventListener("click", () => { box.classList.remove("ct-gl-ai"); box.style.minHeight = ""; const k = box.querySelector(".ct-gl-ask"); if (k) { k.setAttribute("aria-expanded", "false"); k.focus({ preventScroll: true }); } });
    top.append(back, mk("span", "ct-gl-ailab", "✦ AI answer"));
    const log = mk("div", "ct-gl-log"); log.setAttribute("aria-live", "polite");
    const hist = [];
    const c = { name: g.name, what: g.what || "", facts: g.facts || [], x: g.x || "" };
    const ask = (a) => bridge("askai", {}, JSON.stringify({ q: curQ(), a, c, h: hist, r: topRes(6) })).then((j) => (j && typeof j.a === "string" && j.a.trim() ? j.a : null), () => null);
    // one turn: the asked line (follow-ups only), 3 shimmer lines at the answer's final size, the answer; retry once
    const turn = (a, shown) => {
      const qa = mk("div", "ct-gl-qa"), ans = mk("div", "ct-gl-qt");
      const wait = () => { qa.setAttribute("aria-busy", "true"); ans.replaceChildren(mk("span", "ct-ai-line"), mk("span", "ct-ai-line"), mk("span", "ct-ai-line")); };
      wait();
      if (shown) qa.append(mk("div", "ct-gl-qq", shown));
      qa.append(ans);
      log.append(qa);
      const run = () => ask(a).then((t) => t || ask(a)).then((t) => {
        qa.removeAttribute("aria-busy");
        if (t) {
          hist.push([a, t]);
          ans.replaceChildren(t);
          if (!shown && ans.scrollHeight > ans.clientHeight + 2) {
            const more = mk("button", "ct-gl-more", "Show more"); more.type = "button";
            more.addEventListener("click", () => { ans.classList.add("ct-gl-open"); more.remove(); });
            qa.append(more);
          }
        } else {
          const again = mk("button", "ct-gl-more", "Load again"); again.type = "button";
          again.addEventListener("click", () => { wait(); run(); });
          ans.replaceChildren("Couldn't write an answer yet. ", again);
        }
        return t;
      });
      return run();
    };
    const f = mk("form", "ct-gl-askf");
    const inp = mk("input", "ct-gl-in");
    Object.assign(inp, { type: "text", name: "a", autocomplete: "off", maxLength: 300, placeholder: "Ask a follow-up" });
    inp.enterKeyHint = "send";
    inp.setAttribute("aria-label", `Ask a follow-up about ${g.name}`);
    const go = mk("button", "ct-gl-send", "↑"); go.type = "submit"; go.setAttribute("aria-label", "Ask");
    f.append(inp, go);
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const a = inp.value.trim();
      if (!a || f.dataset.busy) return;
      inp.value = ""; f.dataset.busy = "1";
      turn(a, a).then(() => { delete f.dataset.busy; });
    });
    v.append(top, log, f);
    box.append(v);
    box.style.minHeight = `${box.offsetHeight}px`;
    box.classList.add("ct-gl-ai");
    f.dataset.busy = "1";
    turn(`What is ${g.name}${g.what ? ` (${g.what})` : ""}? The short answer, then what matters most about it.`, "").then(() => { delete f.dataset.busy; });
  } else {
    box.style.minHeight = `${box.offsetHeight}px`;
    box.classList.add("ct-gl-ai");
  }
  const k = box.querySelector(".ct-gl-ask"); if (k) k.setAttribute("aria-expanded", "true");
  const back = v.querySelector(".ct-gl-back"); if (back) back.focus({ preventScroll: true });
};
const glanceOn = (list) => [...list.children].find((x) => x.classList.contains("ct-glance")) || document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]');
// The top spot of Web (v140): the card when there is one, else the AI answer (page/09a: its spot is drawn from the
// first paint at its final size). The card goes in only in the pass that draws the results, never after (zero
// layout shift): its data comes with the results (server ctResults, inline.js early), so a reload or a tab switch
// decides the same way.
let kpLateKey = "";
// task 165: the last card turned down for not being good, per search (headless checks, the report box): {key, from, name, why}
const cardWhy = (key, from, g, why) => { globalThis.__ctCardWhy = { key, from, name: (g && g.name) || "", kind: (g && g.kind) || "", why }; };
const kpPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (kpKey !== key) { kpKey = key; document.querySelectorAll(".ct-glance").forEach((x) => x.remove()); }
  // v213 (NEXT task 19, speed): the results no longer wait for the card's data; when it lands after they're drawn it
  // still fills the top box, in place (same size: nothing moves), once per search; no list card, meaning row or hidden
  // result then (those would move what's already on screen)
  const late = drawnFor === key;
  if (!list || !webTab || SHOW.kp === false || glanceOn(list) || (late && kpLateKey === key)) return;
  const d = ready("kp", key), kp0 = d && d.kp;
  if (!kp0 || (early.get("kp") || {}).meanOnly || CT.vsQuery(curQ())) return; // "X vs Y": the compare card's spot (vsPass)
  kpLateKey = key; // data in hand: decided once (in the pass that draws, or the first after it)
  const rows = [...list.querySelectorAll(".result-item")];
  if (!rows.length) return;
  // Which meaning (v232, rule 1): the meanings row's first pill (the one most of the results are about), the same one
  // the row marks; a switched search ("mercury planet") is its own search with its own card
  const q = meantQ();
  const cards = { ...(kp0.cards || {}) };
  if (kp0.qid && kp0.title) cards[kp0.qid] = kp0;
  const chips = kp0.alts ? CT.meaningSwitch(q, kp0.alts, rows.map((r) => r.textContent || ""), kp0.ms) : null;
  const mrow = chips && CT.meaningRow(chips, q, q), best = mrow ? mrow[0] : null;
  const urls = rows.map((r) => r.querySelector("a.result-title")?.href || "");
  let kp = best ? cards[best.id] || null : kp0;
  let m = kp && kp.title && kp.name ? CT.kpMatch(kp.title, urls, kp.hosts, kp.desc) : { ok: false, wiki: [] };
  // v194: the name's own card isn't what the results hold (or the search isn't a bare name): the card of what the
  // results are about (server kp.res), when its article is among them, in the same top box and layout
  // v229: only a thing the search names (CT.namesIt), the same rule as every other card
  const r0 = kp0.res, mr = !m.ok && r0 && r0.title && r0.name && CT.namesIt(q, r0.name, "") ? CT.kpMatch(r0.title, urls, r0.hosts, r0.desc) : null;
  if (mr && mr.ok) { kp = r0; m = mr; }
  // v234 (Round 2 rule 10): a cut kind (animal, "other": no CARD_KINDS kind) has no card; its row data stays (meanPass)
  if (!kp || !kp.title || !kp.name || !CT.cardKind(kp.type)) return;
  // v234 (task 41(d), the perfume search that got a plant card): only when the search names the thing AND the page-1
  // results clearly agree on it and its kind (CT.kpAgree: most of the top 5), or the meaning holds most of the top
  // results by meaning vectors (sc > 1/2); a song's lyrics/chords search (v172) by that song's name. Else no card.
  const song = CT.kpSongAsk(q) && /\b(?:song|single)\b/i.test(kp.desc || "");
  const top5 = rows.slice(0, 5).map((r, i) => ({ url: urls[i], text: r.textContent || "" }));
  // A name with 2+ meanings: every meaning's name is in every result, so only the meaning vectors can say which one
  // the results agree on (fresh-eyes review v234: "dune", "mercury")
  const shared = !!(chips && chips.some((c) => typeof c.sc === "number"));
  const agree = song || (shared ? !!(best && kp === cards[best.id] && best.sc > 0.5) : CT.kpAgree(kp, top5, q));
  // names it: most of the search's words are the thing's name or description ("apple watch band" is not Apple Inc.)
  if (!CT.namesIt(q, `${kp.name} ${kp.desc || ""}`, "") || !agree) return;
  // v288 (task 24): a song card's Lyrics action targets a lyrics page among these results (CT.songAct)
  const res = rows.filter((r) => r.style.display !== "none").map((r) => { const t = r.querySelector("a.result-title"); return { url: (t && t.href) || "", title: (t && t.textContent) || "" }; });
  // task 165: right AND good (CT.cardGood: holds the field the search asks for and its kind's must-haves), else the AI
  // answer keeps the box (decided here, in the pass that draws: nothing swaps later)
  // task 175: the kinds whose pictures passed (pk); a Wikidata card with no picture takes the top page's one of the same thing
  const pj = globalThis.__ctPRW && globalThis.__ctPRW.get(curQ().trim().toLowerCase());
  const gl = { ...CT.picFill(CT.kpGlance(kp, q, res), pj && pj.ld), ...(kp0.pk ? { pk: kp0.pk } : {}) }, bad = CT.cardGood(gl, q, "", kp0.off);
  if (bad) { cardWhy(key, "kp", gl, bad); return; }
  if (late) { if (infoTop(gl, "kp")) spdMark("kpLate"); return; }
  for (const i of m.wiki) rows[i].dataset.ctKp = "1"; // the card replaces that result
  // v172 ⚑ (one box on top, never a snippet and a card: "that snippet could be product info, song info, or ai
  // summary"): the card's data goes in the top box; the list card only when an answer holds the top
  const put = infoTop(gl, "kp");
  if (!put) list.prepend(glanceCard(gl, "kp"));
  // the meanings row goes above it in the same pass (meanPass runs after this one)
  // v160 ⚑: the snippet / AI spot above stays: the card goes under it, never in its place ("there should always be a
  // reserved space for snippet")
};

// Round 2 rule 5 (task 41): "X vs Y" -> the compare card in the top box, from the two things' own cards (server /kpvs):
// both of one card kind (CT.kpCompare), each one what the results are about (CT.kpAgree, the single card's rule); else
// nothing here and the AI answer keeps the spot. Decided once per search, from the data alone (not arrival order:
// kpPass leaves a vs search to this pass).
const VS_WHAT = { structure: "landmark", company: "company" };
let vsKey = "";
// v286 (rule 5, products with no Wikidata item: "dbr10 vs dbr12"): each side searched on its own (degoog's own search,
// background), its top pages read like the single product card (server /product), then CT.prodCompare on the two glances.
// A side with no product card of its own = no compare card (the AI answer keeps the spot).
const vsSide = (side) => fetch(`/api/search?q=${encodeURIComponent(side)}`, BG).then((r) => (r.ok ? r.json() : null)).then((sj) => {
  const us = (sj && Array.isArray(sj.results) ? sj.results : []).map((x) => x && x.url).filter((u) => /^https?:\/\//.test(u || "")).slice(0, 6);
  return us.length ? bridge("product", { q: side, u: us.join("|") }) : null;
}).then((j) => { const g = j && CT.prodShow(j.v) ? CT.prodGlance(j.v, "") : null; return g && CT.namesIt(side, g.name, "") ? g : null; }).catch(() => null);
const vsProd = (key, a, b) => Promise.all([vsSide(a), vsSide(b)]).then(([x, y]) => {
  if (searchId() !== key) return;
  const c = CT.prodCompare(x, y);
  if (c) infoTop({ name: `${c.cols[0]} vs ${c.cols[1]}`, what: "product", facts: [], gl: { format: "cmp", ...c }, label: "Compared" }, "kp");
});
const vsPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (!list || !webTab || SHOW.kp === false || vsKey === key) return;
  const d = ready("kpvs", key);
  if (d === undefined) return;
  const rows = [...list.querySelectorAll(".result-item")];
  if (!rows.length) return;
  vsKey = key;
  const c = d && d.a && d.b ? CT.kpCompare(d.a, d.b) : null;
  if (!c) { const vq = CT.vsQuery(curQ()); if (vq) vsProd(key, vq[0], vq[1]); return; }
  const top5 = rows.slice(0, 5).map((r) => ({ url: r.querySelector("a.result-title")?.href || "", text: r.textContent || "" }));
  if (![d.a, d.b].every((k) => CT.kpAgree(k, top5, ""))) return;
  infoTop({ name: `${c.cols[0]} vs ${c.cols[1]}`, what: VS_WHAT[c.kind] || c.kind, facts: [], gl: { format: "cmp", ...c }, label: "Compared" }, "kp");
};

// Product / repo / package / paper card: asked once the results are on the page (every first page: whether there is
// one is decided by the real signal, product data or an API answer for the top pages). It arrives after the results
// are drawn, so it goes in before paint only when it can (never pushing seen results): otherwise at the first result
// below the screen. One card per search: a knowledge card already shown wins.
const PD = { key: "", asked: false, d: null, done: false };
// v165 ⚑ (a made-up word got a GitHub repo card): a card shows only when the search names its subject (CT.namesIt)
const prodAbout = (d, q0, off) => {
  if (!d) return null;
  const q = meantQ(q0);
  // v229 (SPEC.md: a swimming-goggles paper topped "wearing sports goggles uncomfy" on the one word "goggles"; its
  // page was about the search, so the old "page is about it" fallback let it in): the search must name the card's thing
  if (!CT.namesIt(q, d.name, `${d.link || ""} ${d.what || ""}`)) return null;
  // task 165: about it AND good (CT.cardGood), else no card: the AI answer keeps the box
  const bad = CT.cardGood(d, q, "", off);
  if (bad) { cardWhy(searchId(), "prod", d, bad); return null; }
  return d;
};
// v220 (task 21): no product/repo: a top page's JSON-LD kind card (recipe, film, book, app, shop: CT.ldGlance)
const prodCard = (j, q) => picPk(prodAbout(j && j.src && j.src.name ? CT.srcGlance(j.src, q) : CT.prodShow(j && j.v) ? CT.prodGlance(j.v, q) : j && j.ld ? CT.ldGlance(j.ld, q) : null, q, j && j.off), j);
const picPk = (d, j) => (d && j && j.pk ? { ...d, pk: j.pk } : d); // task 175
// v149: the card's data when it came with the results (server prodWith -> inline.js __ctPRW), else undefined
const prodEarly = (key) => {
  try {
    const u = keyURL(key), w = globalThis.__ctPRW;
    if (!w || pageOf(key) > 1) return undefined;
    const q = (u.searchParams.get("q") || "").trim(), j = w.get(q.toLowerCase());
    return j && !shaped(q) ? prodCard(j, q) || undefined : undefined;
  } catch { return undefined; }
};
const productPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (PD.key !== key) { Object.assign(PD, { key, asked: false, d: null, done: false }); document.querySelectorAll(".ct-gl-prod").forEach((x) => x.remove()); }
  if (!webTab || SHOW.kp === false || PD.done || !list) return;
  if (recipeSearch(curQ())) { PD.done = true; return; } // the "Top recipes" card replaces one recipe's facts (task 85)
  if (!PD.asked) {
    const pe = list.querySelector(".result-item") ? prodEarly(key) : undefined;
    if (pe) { PD.asked = true; PD.d = pe; }
    else {
      const nd = ready("needs", key);
      if (nd === undefined || !list.querySelector(".result-item")) return;
      PD.asked = true;
      const pg = pageOf(key);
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
  if (put) { PD.done = true; return; }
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
