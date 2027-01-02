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
  fitOn(nb);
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

// Meanings row (spec 9; v232 SPEC.md Meanings): when the search's words name several things, ONE row of
// pills right under the tabs, on every tab, phone and PC, never inside the box or anywhere else. No "All" pill: the
// first meaning (most of the top results) is the plain search and is marked by default; every other pill switches the
// WHOLE search to it ("mercury planet": engines, results, box, every tab). The row is kept for this browser tab
// (sessionStorage ct-mean: {base, chips}), so a switched search and every tab show the same row with that pill
// marked. A new row is drawn in the pass that draws the results only (its data comes with them: server ctResults waits
// for it), never later: it never moves what's on screen; a kept row is drawn at once. One meaning: no row.
// this search as meant (server/07 meantSwap / readMeant): pills and cards are judged by it, not by a typed
// word nobody writes. "Search instead" = as typed.
const meantQ = (q = curQ()) => { try { const m = globalThis.__ctMEANT; return m && m.to && m.q === lower(q) && !new URL(location.href).searchParams.has("ct_keep") ? m.to : q; } catch { return q; } };
let meanKey = "";
const MEAN_KEY = "ct-mean";
// Task 370 (reports 1798734236603, 1798734078823): the row is on every search, every tab: first the pill to type in
// (what is typed is added to the search on screen), then the meanings, then the searches people type next (CT.nextPills).
// One input per page, moved from row to row, so typing in it while results land is never lost.
let meanIn = null;
// Task 373 (report 1798734236603: "type anything and ai will try to decipher which pill i most likely want or do a diff
// search entirely"): Enter = one of three, straight to its results (no screen between: the page waits on the typed words,
// nothing drawn): a pill it means (turned on as if tapped), the search it means (the PC's model, server /pick), or the
// words added to the search (clear refinements at once by CT.pickPlain; the model busy or slow, over PICK_WAIT).
const PICK_WAIT = 900; // the server's own 0.7 s for the model + the trip
let pickRun = 0;
const meanPick = async (i, v) => {
  const q = curQ(), row = i.closest(".ct-mean");
  const els = row ? [...row.children].filter((x) => x !== i && x.classList.contains("ct-mean-a")) : [];
  const pills = els.map((x) => ({ text: (x.textContent || "").trim(), q: x.href ? new URL(x.href, location.href).searchParams.get("q") || "" : q, next: x.classList.contains("ct-mean-nx"), cur: x.classList.contains("ct-mean-cur") }));
  const list = document.getElementById("results-list");
  const texts = list ? [...list.querySelectorAll(".result-item, .image-card, .video-card")].filter((x) => x.style.display !== "none").map((x) => x.textContent || "") : [];
  const me = ++pickRun;
  let a = CT.pickPlain(q, v, texts, pills);
  if (!a) {
    i.readOnly = true;
    let t;
    a = await Promise.race([bridge("pick", {}, JSON.stringify({ q, t: v, p: pills.map((p) => [p.text, p.q]) })).catch(() => null), new Promise((r) => { t = setTimeout(() => r(null), PICK_WAIT); })]);
    clearTimeout(t);
    i.readOnly = false;
    if (me !== pickRun || curQ() !== q) return; // another search started meanwhile: that one wins
  }
  i.value = "";
  i.blur();
  const el = a && a.k === "p" ? els[a.i] : null;
  if (el) { if (el.href) el.click(); return; } // the current pill: already on
  const to = goTo(a && a.k === "q" && typeof a.q === "string" && a.q.trim() ? a.q.trim() : `${q} ${v}`);
  if (!goSearch(to)) location.href = to;
};
const meanInput = () => {
  if (meanIn) return meanIn;
  const i = mk("input", "ct-mean-a ct-mean-in");
  i.type = "search"; i.enterKeyHint = "search"; i.autocomplete = "off"; i.spellcheck = false;
  i.placeholder = "Add"; i.setAttribute("aria-label", "Add words to this search");
  i.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    const v = i.value.trim().replace(/\s+/g, " ");
    e.preventDefault();
    if (!v || i.readOnly) return;
    meanPick(i, v).catch(() => {});
  });
  return (meanIn = i);
};
const meanRow = (chips) => {
  const row = mk("nav", "ct-mean");
  row.setAttribute("aria-label", "Meanings");
  row.append(meanInput());
  // task r1798833584466: a pill that was not in the row on screen comes in like a result (rise + fade, 20 ms apart); the ones already up, and the pill to type in, never replay
  const had = new Set([...document.querySelectorAll(".ct-mean .ct-mean-a:not(.ct-mean-in)")].map((x) => x.textContent));
  let fresh = 0;
  for (const c of chips || []) {
    const a = mk(c.cur ? "span" : "a", `ct-mean-a${c.cur ? " ct-mean-cur" : ""}${c.next ? " ct-mean-nx" : ""}`, c.text);
    if (c.cur) a.setAttribute("aria-current", "true"); else a.href = goTo(c.q);
    if (c.title) a.title = c.title;
    row.append(a);
    if (!had.has(c.text)) fadeIn(a, ++fresh);
  }
  return edgeRow(row);
};
const meanTop = (list, el) => { const m = list.firstElementChild; if (m && m.classList.contains("ct-mean")) m.after(el); else list.prepend(el); };
const meanKept = (q) => { try { const st = JSON.parse(sessionStorage.getItem(MEAN_KEY) || "null"); return (st && st.base && CT.meaningRow(st.chips, st.base, q)) || null; } catch { return null; } };
// the pills after the meanings: this search's next searches (the typo answer's nx), earned against the shown results
const meanNext = (key, q, chips, rows) => {
  const f = ready("fix", key);
  return CT.nextPills(q, f && f.nx, rows.map((x) => x.textContent || ""), (chips || []).filter((c) => !c.other).map((c) => c.text));
};
// This search's own row from its meanings (kp.alts + the /embed shares kp.ms); kept for the pills' searches and tabs
const meanOwn = (q, kp, rows) => {
  const ch = kp && kp.alts ? CT.meanOther(CT.meaningSwitch(q, kp.alts, rows.map((x) => x.textContent || ""), kp.ms), kp.oth) : null; // + the Other pill
  const row = ch && CT.meaningRow(ch, q, q);
  if (row) try { sessionStorage.setItem(MEAN_KEY, JSON.stringify({ base: q.trim(), chips: ch })); } catch {}
  return row;
};
// a tapped meaning pill searches its words, but the box keeps what you typed ("mercury", not "mercury planet")
const meanBox = () => {
  const box = document.getElementById("results-search-input");
  if (!box || box === document.activeElement) return;
  let st = null; try { st = JSON.parse(sessionStorage.getItem(MEAN_KEY) || "null"); } catch {}
  const typed = st && CT.meaningTyped(st.chips, st.base, curQ());
  if (typed && box.value !== typed) box.value = typed;
};
// ("the pill row should always be on top of everything"): the row goes above the answer box and
// the typo line too (#results-main's first box), not into the results list under them
const meanDraw = (row) => {
  const r = row ? (row.nodeType ? row : meanRow(row)) : null;
  document.querySelectorAll(".ct-mean").forEach((x) => { if (x !== r) x.remove(); });
  if (!r || r.isConnected) return;
  const main = document.getElementById("results-main"), list = document.getElementById("results-list");
  if (main && list && main.contains(list)) main.prepend(r); else if (list) list.prepend(r);
};
// the same pills already up: left as they are (a redraw would only flash them)
let meanSig = "";
const meanShow = (chips) => {
  const sig = JSON.stringify((chips || []).map((c) => [c.text, c.q, !!c.cur]));
  const up = document.querySelector(".ct-mean:not(.ct-mean-hold)");
  if (up && sig === meanSig && up.contains(meanInput())) return;
  meanSig = sig;
  meanDraw(chips || []);
};
// while a search is loading, room for a row only when this device's last searches of the kind had one (the
// skeleton's own guess, page/07 predTop: a read of what is saved here, no request, no wait): the row's height, empty
// While a search is loading the row is already there with its pill to type in (task 370: every search has it, so
// its place is kept from the first paint and nothing under it moves when the other pills land in it)
// a tapped meaning keeps its row where it is (its pill is marked by the tap); the last search's next searches go
const meanAt = (q, ty) => { if (SHOW.mean === false) return; if (!meanKept(q)) meanShow([]); else document.querySelectorAll(".ct-mean .ct-mean-nx").forEach((x) => x.remove()); };
const meanPass = () => {
  if (SHOW.mean !== false) meanBox();
  const key = searchId(), list = document.getElementById("results-list");
  if (!list || SHOW.mean === false || meanKey === key) return;
  const rows = [...list.querySelectorAll(".result-item, .image-card, .video-card")].filter((x) => x.style.display !== "none");
  const q = meantQ();
  let chips = meanKept(q);
  // (Alex: "the pills shouldnt disappear while loading"): a search the kept row belongs to (a tapped pill, a
  // tab, a reload) shows it at once, before the first paint, the tapped pill marked; never another search's row
  // drawn with the loading shapes (the same frame as them, so it is never a screen of its own); nothing loading and no
  // results (degoog not started yet, "no results", an error): another search's row goes, none is drawn
  if (!rows.length) {
    if (meanKey === key) return;
    if (list.querySelector(".skeleton-results, .skeleton-image-grid")) meanShow(chips || []);
    else if (document.querySelector(".ct-mean")) { meanSig = ""; meanDraw(null); }
    return;
  }
  if (!chips) {
    const e = early.get("kp"), d = e && e.key === key ? ready("kp", key) : null;
    // the meanings still coming (they normally come with the results): the next searches show meanwhile, in the row's
    // own place (nothing under it moves), and the meanings' answer runs this pass again (page/04 ask)
    if (d === undefined) { meanShow(meanNext(key, curQ(), [], rows)); return; }
    chips = meanOwn(q, d && d.kp, rows) || [];
  }
  // drawn once per search when the next searches are in hand (they never reshuffle under a finger); until then the row
  // has what is known, and the typo answer's arrival (page/04 ask) runs this pass again
  if (ready("fix", key) !== undefined) meanKey = key;
  meanShow([...chips, ...meanNext(key, curQ(), chips, rows)]);
};
// A pill switches in place (page/01 goSearch, the one path for pills, tabs' neighbours, filters and Tools): marked in
// the same frame as the tap; the row itself stays where it is
onClick("a.ct-mean-a", (e, a) => {
  if (!goSearch(a.href, e)) return;
  for (const x of a.parentElement.querySelectorAll(".ct-mean-cur")) { x.classList.remove("ct-mean-cur"); x.removeAttribute("aria-current"); }
  a.classList.add("ct-mean-cur");
  a.setAttribute("aria-current", "true");
});

// ===== Glance card (replaces the knowledge and product panels) =====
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
// a search worded any other way gets the card of what its results are about (kp.res): only searches that no
// other answer, site or plain-list mode owns
const kpAny = (q) => webTab && !!q && !shaped(q) && !bangFor(q) && !q.startsWith("!") && !CT.answer(q, Date.now(), { fx: FX }) && (() => { try { return !CT.namedSites(q, PSL()).size; } catch { return true; } })();
let kpKey = "";
// (Round 2 rule 3): action buttons carry a stroke icon (inline SVG, no request): doc = Manual, play = Listen/Trailer,
// pin = Directions, download, else the link arrow
const GL_ICON = [[/manual|docs|guide/i, "M6 3h9l3 3v15H6zM9 11h6M9 15h6"], [/listen|trailer|watch|play/i, "M7 4l13 8-13 8z"], [/direction|map/i, "M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zM12 10h.01"], [/download/i, "M12 4v11M7 11l5 5 5-5M5 20h14"]];
// (rule 3): fact labels carry meaning icons too: clock = Total time/Length/Hours, people = Serves, flame = Calories,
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
    // (Round 2 rule 4): 2 columns on PC when every value is short (more facts in the same height); else the first
    // GLANCE_ROWS only (CSS hides the .ct-gl-x rows; phone always 1 column of GLANCE_ROWS)
    const facts = mk("dl", CT.glanceTwo(g.facts) ? "ct-gl-facts ct-gl-2c" : "ct-gl-facts");
    g.facts.forEach((f, i) => { const r = mk("div", CT.glanceExtra(i) ? "ct-gl-f ct-gl-x" : "ct-gl-f"); const dt = mk("dt", "", FL_ICON[f.k] && FL_ONLY[f.k] ? "" : f.k); if (FL_ICON[f.k]) { dt.prepend(glIcon(f.k, FL_ICON[f.k])); if (FL_ONLY[f.k]) { dt.title = f.k; dt.setAttribute("aria-label", f.k); } } r.append(dt, mk("dd", "", f.v)); facts.append(r); });
    box.append(facts);
  }
  const foot = mk("div", "ct-gl-foot");
  if (g.act && /^https?:\/\//.test(g.act.u)) { const b = mk("a", "ct-gl-act"); b.append(glIcon(g.act.t), g.act.t); b.href = g.act.u; b.rel = "noopener"; foot.append(b); }
  if (g.src && /^https?:\/\//.test(g.src.u)) { const s = mk("a", "ct-gl-src", `${g.src.t} ↗`); s.href = g.src.u; s.rel = "noopener"; foot.append(s); }
  if (foot.childElementCount) box.append(foot);
  box.append(factsAsk(g)); // the same "Ask a follow-up" as every facts box (no ✦ swap any more)
  return box;
};
const glanceOn = (list) => [...list.children].find((x) => x.classList.contains("ct-glance")) || document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]');
// The top spot of Web: the card when there is one, else the AI answer (page/09a: its spot is drawn from the
// first paint at its final size). The card goes in only in the pass that draws the results, never after (zero
// layout shift): its data comes with the results (server ctResults, inline.js early), so a reload or a tab switch
// decides the same way.
let kpLateKey = "";
// the last card turned down for not being good, per search (headless checks, the report box): {key, from, name, why}
const cardWhy = (key, from, g, why) => { globalThis.__ctCardWhy = { key, from, name: (g && g.name) || "", kind: (g && g.kind) || "", why }; };
const kpPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (kpKey !== key) { kpKey = key; document.querySelectorAll(".ct-glance").forEach((x) => x.remove()); }
  // (speed): the results no longer wait for the card's data; when it lands after they're drawn it
  // still fills the top box, in place (same size: nothing moves), once per search; no list card, meaning row or hidden
  // result then (those would move what's already on screen)
  const late = drawnFor === key;
  if (!list || !webTab || SHOW.kp === false || glanceOn(list) || (late && kpLateKey === key)) return;
  const d = ready("kp", key), kp0 = d && d.kp;
  // a field question ("qellan bridge height") is the fact answer's while it holds an answer (or is on its way);
  // when it has none, the card of the thing keeps its good data (it used to be dropped)
  const wdE = early.get("wd"), wdOwns = !!((early.get("kp") || {}).wdOwn && wdE && wdE.key === key && (wdE.data === undefined || (wdE.data && wdE.data.d)));
  if (!kp0 || (early.get("kp") || {}).meanOnly || wdOwns || CT.vsQuery(curQ())) return; // "X vs Y": the AI answer's spot
  kpLateKey = key; // data in hand: decided once (in the pass that draws, or the first after it)
  const rows = [...list.querySelectorAll(".result-item")];
  if (!rows.length) return;
  // Which meaning (rule 1): the meanings row's first pill (the one most of the results are about), the same one
  // the row marks; a switched search ("mercury planet") is its own search with its own card
  const q = meantQ();
  const cards = { ...(kp0.cards || {}) };
  if (kp0.qid && kp0.title) cards[kp0.qid] = kp0;
  const chips = kp0.alts ? CT.meaningSwitch(q, kp0.alts, rows.map((r) => r.textContent || ""), kp0.ms) : null;
  const mrow = chips && CT.meaningRow(chips, q, q), best = mrow ? mrow[0] : null;
  const urls = rows.map((r) => r.querySelector("a.result-title")?.href || "");
  let kp = best ? cards[best.id] || null : kp0;
  let m = kp && kp.title && kp.name ? CT.kpMatch(kp.title, urls, kp.hosts, kp.desc) : { ok: false, wiki: [] };
  // the name's own card isn't what the results hold (or the search isn't a bare name): the card of what the
  // results are about (server kp.res), when its article is among them, in the same top box and layout
  // only a thing the search names (CT.namesIt), the same rule as every other card
  const r0 = kp0.res, mr = !m.ok && r0 && r0.title && r0.name && CT.namesIt(q, r0.name, "") ? CT.kpMatch(r0.title, urls, r0.hosts, r0.desc) : null;
  if (mr && mr.ok) { kp = r0; m = mr; }
  // (Round 2 rule 10): a cut kind (animal, "other": no CARD_KINDS kind) has no card; its row data stays (meanPass)
  if (!kp || !kp.title || !kp.name || !CT.cardKind(kp.type)) return;
  // (task 41(d), the perfume search that got a plant card): only when the search names the thing AND the page-1
  // results clearly agree on it and its kind (CT.kpAgree: most of the top 5), or the meaning holds most of the top
  // results by meaning vectors (sc > 1/2). Else no card.
  const top5 = rows.slice(0, 5).map((r, i) => ({ url: urls[i], text: r.textContent || "" }));
  // A name with 2+ meanings: every meaning's name is in every result, so only the meaning vectors can say which one
  // the results agree on (fresh-eyes review v234: "dune", "mercury")
  const shared = !!(chips && chips.some((c) => typeof c.sc === "number"));
  const agree = (shared ? !!(best && kp === cards[best.id] && CT.meanLead(chips, best)) : CT.kpAgree(kp, top5, q));
  // names it: most of the search's words are the thing's name or description ("apple watch band" is not Apple Inc.)
  if (!CT.namesIt(q, `${kp.name} ${kp.desc || ""}`, "") || !agree) return;
  const res = rows.filter((r) => r.style.display !== "none").map((r) => { const t = r.querySelector("a.result-title"); return { url: (t && t.href) || "", title: (t && t.textContent) || "" }; });
  // right AND good (CT.cardGood: holds the field the search asks for and its kind's must-haves), else the AI
  // answer keeps the box (decided here, in the pass that draws: nothing swaps later)
  const gl = CT.kpGlance(kp, q, res), bad = CT.cardUseful(gl, q, { off: kp0.off, res, at: kp0.at }); // the one gate (about it, 3+ useful facts, units, fresh, results agree)
  if (bad) { cardWhy(key, "kp", gl, bad); return; }
  if (late) { if (infoTop(gl, "kp")) spdMark("kpLate"); return; }
  // the article's row keeps the place the engines gave it (the card no longer hides it: fold, never hide)
  // (one box on top, never a snippet and a card: "that snippet could be product info, song info, or ai
  // summary"): the card's data goes in the top box; the list card only when an answer holds the top
  const put = infoTop(gl, "kp");
  if (!put) list.prepend(glanceCard(gl, "kp"));
  // the meanings row goes above it in the same pass (meanPass runs after this one)
  // the snippet / AI spot above stays: the card goes under it, never in its place ("there should always be a
  // reserved space for snippet")
};

// Product / repo / package / paper card: asked once the results are on the page (every first page: whether there is
// one is decided by the real signal, product data or an API answer for the top pages). It arrives after the results
// are drawn, so it goes in before paint only when it can (never pushing seen results): otherwise at the first result
// below the screen. One card per search: a knowledge card already shown wins.
const PD = { key: "", asked: false, d: null, done: false };
// (a made-up word got a GitHub repo card): a card shows only when the search names its subject (CT.namesIt)
const prodAbout = (d, q0, off) => {
  if (!d) return null;
  const q = meantQ(q0);
  // (SPEC.md: a swimming-goggles paper topped "wearing sports goggles uncomfy" on the one word "goggles"; its
  // page was about the search, so the old "page is about it" fallback let it in): the search must name the card's thing
  if (!CT.namesIt(q, d.name, `${d.link || ""} ${d.what || ""}`)) return null;
  // about it AND good (CT.cardGood), else no card: the AI answer keeps the box
  const bad = CT.cardUseful(d, q, { off, at: d.at || Date.now() }); // (the pages' own data, read for this search)
  if (bad) { cardWhy(searchId(), "prod", d, bad); return null; }
  return d;
};
// no product/repo: a top page's JSON-LD kind card (recipe, film, book, app, shop: CT.ldGlance)
const prodCard = (j, q) => (prodAbout(j && j.src && j.src.name ? CT.srcGlance(j.src, q) : j && j.ld ? CT.ldGlance(j.ld, q) : null, q, j && j.off));
// the card's data when it came with the results (server prodWith -> inline.js __ctPRW), else undefined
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
  if (recipeSearch(curQ())) { PD.done = true; return; } // the "Top recipes" card replaces one recipe's facts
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
  // product / repo / package facts are the top box (in place, same size: fine even after paint)
  const put = infoTop(PD.d, "prod");
  if (put) { PD.done = true; return; }
  const card = glanceCard(PD.d, "prod");
  if (drawnFor !== key) {
    // In the pass that draws the results it goes on top of the results, under the snippet / AI spot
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


// Sideways rows on a mouse: the meanings row and every other row that scrolls sideways (overflow-x auto, no
// vertical scroll) scrolls with a plain wheel and with a click-drag, like a trackpad swipe does on the Mac. Found by
// computed style, not by class, so any such row works. The wheel only takes over while the row can still move that
// way (at either end the page scrolls as usual); a drag of more than a few pixels never counts as a tap on a chip.
const sideRow = (t) => {
  for (let e = t instanceof Element ? t : null; e && e !== document.body; e = e.parentElement) {
    if (e.scrollWidth <= e.clientWidth + 1) continue;
    // ("can't scroll it on PC", reproduced in headless: wheel and drag moved it 0 px): overflow-x auto makes the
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
