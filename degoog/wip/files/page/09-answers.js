// ----- page/09-answers.js: answer card, AI summary spot, contested check, only-site line -----
// ===== Answer card, local answers (core answers.js: math, units, cooking, tip/percent, dates, patterns) =====
// Worked out from the search words alone, so it's drawn in the same pass that clears the panel area for a new
// search: in place before the results, nothing reserved, nothing late. While it's there, every other panel in the
// area (AI summary, math-slot...) is hidden by CSS (one answer per search; patterns and sums come first).
let ansFor = null, ansVal = null, aiVal = false;
// A course number, bare digits allowed here (the server knows whether that course exists)
const cmuQ = (q) => { const m = /^(\d{2})-?(\d{3})\b/.exec(String(q || "").trim()); return m ? CT.cmuCourse(q, new Set([`${m[1]}-${m[2]}`])) : null; };
// AI summary only where the wording asks for judgement or explanation (spec: best / vs / why / explain / compare);
// facts and how-tos get results (a snippet later). A search that names a site or a type gets a plain list, no AI.
const AI_WORDS = /^(?:why|how (?:does|do|did|is|are|can|come)|explain|what(?:'s| is| are) the (?:difference|best|point)|difference between|should i|is it worth)\b|\b(?:vs\.?|versus|compared? to|comparison|best|pros and cons|worth it|better than|or)\b/i;
const TYPE_WORDS = /\b(?:pdf|paper|reddit|docs|documentation|recipe|github|lab|lecture|slides|video|videos|youtube|wiki|wikipedia)\b/i;
const aiWanted = (q) => {
  if (!AI_ON.on || !q || q.startsWith("!")) return false;
  // Every Web search gets the spot at the top (v140, the user: something is always there, the AI answer when nothing
  // else fills it: the glance card, an answer or a featured snippet take its place, in the same pass)
  return !bangFor(q);
};
// The AI spot: label, 3 text lines and the ⌄ line, at its final size before the results are drawn. ai-summary's
// panel (it comes after the results) stays where degoog put it, so degoog's own panel bookkeeping keeps working
// (it clears and sweeps that area), but CSS lays it over the spot's 3 lines: it takes no room and its text covers
// the placeholder lines once it streams. It never grows by itself: ⌄ opens it (your tap). No panel within degoog's
// slot limit (SLOT_PLUGIN_TIMEOUT_MS 10 s, + 2 s for the trip) after the results, or a failed answer
// -> "AI summary unavailable" in the same space.
// v222 (task 29, Alex: "why does the snippet format allow blank space"; SNIPPETS "No blank space"): the top box is as
// tall as what it holds and no taller. Only while an answer is still coming does it keep a slot, of the lines that
// answer is cut to (4, phone and PC), so a late answer never grows it; a shorter one closes the rest at once.
const slotLines = () => 4;
const setLines = (box, n) => { if (n) { box.dataset.lines = String(n); box.style.setProperty("--ct-lines", String(n)); } else { delete box.dataset.lines; box.style.removeProperty("--ct-lines"); } };
const waitLines = (n) => Array.from({ length: n }, () => mk("span", "ct-ai-line"));
// "painted" = on the screen at least one frame: from then on nothing but your tap may make it taller
const seen = (el) => requestAnimationFrame(() => requestAnimationFrame(() => { el.dataset.seen = "1"; }));
const AIS = { key: "", got: false, fail: false, open: false, t: 0, shape: undefined, asked: false };
const aiBox = () => {
  const box = mk("div", "ct-ai");
  const label = mk("div", "ct-ai-label");
  label.append(mk("span", "ct-ai-star", "✦"), " AI summary");
  const text = mk("div", "ct-ai-text");
  text.append(...waitLines(slotLines()));
  text.append(mk("div", "ct-ai-err", "AI summary unavailable"));
  const more = mk("button", "ct-ai-more", "⌄");
  more.type = "button";
  more.setAttribute("aria-label", "Show the whole AI summary");
  box.append(label, text, more);
  seen(box);
  return box;
};
const aiPass = (g, key) => {
  if (AIS.key !== key) { clearTimeout(AIS.t); Object.assign(AIS, { key, got: false, fail: false, open: false, t: 0, shape: undefined, asked: false }); }
  // Answer shape (M4): decided by the needs call while ai-summary's panel hasn't come yet; the shaped answer fills
  // this same spot (same size, so nothing moves) and ai-summary's panel stays hidden. Text from ai-summary's model.
  if (aiVal && AIS.shape === undefined) { const nd = ready("needs", key); if (AIS.got || nd === null) AIS.shape = ""; else if (nd) AIS.shape = CT.shapePick(nd); }
  let n = 0;
  for (const p of g.querySelectorAll(".glance-ai")) {
    const w = [...g.children].find((c) => c.contains(p)) || p;
    // Not an AI search (or a second panel, or a shaped answer has the spot): never drawn
    if (!aiVal || AIS.shape || n++) { w.style.display = "none"; w.dataset.ctHid = "1"; w.classList.remove("ct-ai-panel"); continue; }
    if (w.dataset.ctHid) { delete w.dataset.ctHid; w.style.display = ""; } // shown again after a shaped answer fell through
    w.classList.add("ct-ai-panel");
    AIS.got = true;
    if (p.querySelector('.glance-ai-stream[data-state="error"]')) AIS.fail = true;
  }
  if (!aiVal) return;
  if (!AIS.shape && AIS.got && !n) AIS.fail = true; // ai-summary took its panel away ("hide on error")
  if (!AIS.shape && !AIS.got && AI_ON.qmark && !curQ().trim().endsWith("?") && drawnFor === key) AIS.fail = true; // it answers only "?" searches: the spot's fallback sentence at once
  if (AIS.shape && !AIS.asked && document.querySelector("#results-list .result-item")) shapeAsk(g, key);
  if (!AIS.got && !AIS.t && drawnFor === key) AIS.t = setTimeout(() => { if (!AIS.got && AIS.key === key) { AIS.fail = true; aiPass(g, key); } }, 12000);
  let box = [...g.children].find((c) => c.classList.contains("ct-ai"));
  if (!box) { g.style.display = ""; box = aiBox(); g.prepend(box); }
  box.classList.toggle("ct-ai-fail", AIS.fail);
  if (AIS.fail) aiFb(box);
  box.classList.toggle("ct-ai-open", AIS.open && !AIS.fail);
  box.classList.toggle("ct-shape", !!AIS.shape);
  g.classList.toggle("ct-ai-opened", AIS.open && !AIS.fail && !AIS.shape);
  if (!AIS.shape && AIS.got && !AIS.fail) aiHug(box, g);
};
// ai-summary writes into its own panel over the spot's lines: when its text has stood still for 1.5 s the spot takes
// exactly its height (at most the slot), and ⌄ shows only when there is more than that
const aiHug = (box, g) => {
  const st = g.querySelector(".ct-ai-panel .glance-ai-stream");
  if (!st || st.dataset.state === "pending" || box._hugT || box._hugged === st.textContent) return;
  const was = st.textContent;
  box._hugT = setTimeout(() => {
    box._hugT = 0;
    if (!box.isConnected) return;
    if (st.textContent !== was) return aiHug(box, g);
    box._hugged = was;
    const tx = box.querySelector(".ct-ai-text"), max = slotLines() * 24, h = st.scrollHeight;
    if (!h) return;
    tx.replaceChildren(...[...tx.children].filter((c) => !c.classList.contains("ct-ai-line")));
    tx.style.height = `${Math.min(h, max)}px`;
    box.style.setProperty("--ct-ai-h", tx.style.height);
    g.style.setProperty("--ct-ai-h", tx.style.height);
    box.classList.toggle("ct-ai-clip", h > max + 1);
  }, 1500);
};
// No AI summary (failed or never came): the spot's own "unavailable" line (v187: never a quoted sentence)
const aiFb = () => {};
// The top results as the model sees them (title, snippet, address)
const topRes = (n) => [...document.querySelectorAll("#results-list .result-item")].filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped")).slice(0, n).map(info).filter(Boolean)
  .map((r) => ({ t: r.title, s: r.snippet, u: r.href, h: r.h }));
const SHAPE_NAME = { steps: "Steps", compare: "Comparison", timeline: "Timeline", chart: "Chart" };
const shapeAsk = (g, key) => {
  AIS.asked = true;
  AIS.got = true; // the spot is ours now: ai-summary's timeout doesn't apply
  const q = curQ(), rs = topRes(6), k = AIS.shape;
  const back = () => { if (AIS.key !== key) return; AIS.shape = ""; AIS.got = false; clearTimeout(AIS.t); AIS.t = 0; aiPass(g, key); }; // no shaped answer: ai-summary's own text shows in the spot
  bridge("shape", {}, JSON.stringify({ q, k, r: rs })).then((j) => {
    if (AIS.key !== key) return;
    const a = j && j.a, box = [...g.children].find((c) => c.classList.contains("ct-ai"));
    if (!a || !box) return back();
    box.querySelector(".ct-ai-label").replaceChildren(mk("span", "ct-ai-star", "✦"), ` AI summary · ${SHAPE_NAME[a.k] || ""}`);
    box.querySelector(".ct-ai-text").append(shapeBody(a, rs));
    box.classList.add("ct-shaped");
    const tx = box.querySelector(".ct-ai-text");
    box.classList.toggle("ct-ai-clip", tx.scrollHeight > tx.clientHeight + 1);
  }, back);
};
const shapeBody = (a, rs) => {
  const body = mk("div", "ct-sh");
  if (a.k === "steps") { const ol = mk("ol", "ct-sh-steps"); a.steps.forEach((x) => ol.append(mk("li", "", x))); body.append(ol); }
  else if (a.k === "timeline") { const ol = mk("ol", "ct-sh-time"); a.events.forEach(([d, e]) => { const li = mk("li"); li.append(mk("span", "ct-sh-d", d), mk("span", "", e)); ol.append(li); }); body.append(ol); }
  else if (a.k === "compare") {
    const t = mk("table", "ct-sh-table"), hd = mk("tr");
    hd.append(mk("th"), ...a.cols.map((c) => mk("th", "", c)));
    t.append(hd);
    a.rows.forEach((r) => { const tr = mk("tr"); tr.append(mk("th", "", r[0]), ...r.slice(1).map((c) => mk("td", "", c))); t.append(tr); });
    body.append(t);
  } else if (a.k === "chart") {
    const max = Math.max(...a.bars.map((b) => b[1])) || 1, box = mk("div", "ct-sh-bars");
    a.bars.forEach(([l, v]) => { const row = mk("div", "ct-sh-bar"), tr = mk("span", "ct-sh-tr"), fill = mk("span", "ct-sh-fill"); fill.style.width = `${(100 * v) / max}%`; tr.append(fill); row.append(mk("span", "ct-sh-l", l), tr, mk("span", "ct-sh-v", `${v.toLocaleString()}${a.unit ? ` ${a.unit}` : ""}`)); box.append(row); });
    body.append(box);
  }
  const src = (a.src || []).map((i) => rs[i]).filter(Boolean);
  if (src.length) { const p = mk("div", "ct-sh-src"); p.append("From "); src.forEach((r, i) => { if (i) p.append(" · "); const l = mk("a", "", r.h); l.href = r.u; l.rel = "noopener"; p.append(l); }); body.append(p); }
  return body;
};

// The Both sides panel (M4 contested check) was replaced by the top box's contested format (v188, Alex: verdict first,
// "Mostly no · 5 of 7 results", then For / Against): server glanceFor / glanceParse.
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".ct-ai-more");
  if (!b || AIS.fail) return;
  const g = document.getElementById("at-a-glance");
  AIS.open = true;
  if (AIS.shape) { if (g) aiPass(g, AIS.key); return; } // a shaped answer just opens in place
  if (g) { aiPass(g, AIS.key); g.querySelector(".ct-ai-panel .glance-ai-expand")?.click(); } // ai-summary's own "read more": unclamps, opens its follow-up chat
});
const ansCard = (a) => {
  const box = mk("div", "ct-ans");
  box.dataset.kind = a.kind; box.dataset.from = a.from || "";
  if (a.copy) { box.tabIndex = 0; box.setAttribute("role", "button"); box.dataset.copy = a.copy; box.setAttribute("aria-label", `${a.value || a.title || a.copy}. Copy`); }
  const label = mk("div", "ct-ans-label");
  label.append(mk("span", "ct-ans-l", a.src ? `${a.label} · ${a.src}` : a.label), mk("span", "ct-ans-copied", "Copied"));
  box.append(label);
  if (a.kind === "nosnip" || a.kind === "info") {
    // The sentence as the page wrote it, then the page itself (title link, like a result)
    // Same size as the AI summary's spot (v150 ⚑): three lines, filled with the sentences that follow on the same page;
    // snipFit hides the ones that don't fit whole (never cut mid-sentence by them). v161 ⚑: the whole card is one fixed
    // size in every case (label, three lines, one footer line: exactly the AI spot's 122 px), so the snippet, the
    // "random letters" note, the AI switch and its loading lines never move anything.
    const tx = mk("div", "ct-ans-text ct-snip");
    snipBody(tx, a);
    box.append(tx);
    // v187 ⚑ (the user: "i dont think we need a source at all ... like a wiki card"): no source footer; the switch
    // sits at the right of the label row and the text gets that space (six lines)
    // ✦ AI: the same spot answered by the AI instead (v161 ⚑: "there should always be an option to switch snippet to
    // ai"); tap again for the snippet. Kept per search for this tab.
    // v165 ⚑: always there, also with ai-summary's own panel off (this plugin's AI needs only its model); with no model
    // the tap says so in the card instead of the button going missing
    // v288 (task 24): a kind's fixed action (song: Lyrics, CT.songAct) sits left of the switch, same pill; the first
    // line's float widens to match (ct-ans-act), so no line moves and the card keeps its rows and height
    if (a.kind === "info" && a.g && a.g.act && a.g.act.fix && /^https?:\/\//.test(a.g.act.u)) { const l = mk("a", "ct-ans-act", `${a.g.act.t} ↗`); l.href = a.g.act.u; l.rel = "noopener"; label.append(l); box.classList.add("ct-has-act"); }
    // task 85 (Round 5): Listen (song) / Watch (film) service icons from the results sit left of the pill and switch;
    // --ct-xw adds their width to the first line's float, so no line moves
    if (a.kind === "info" && a.g && a.g.svc && a.g.svc.length) {
      const verb = a.g.kind === "film" ? "Watch" : "Listen";
      for (const v of a.g.svc) { const l = mk("a", "ct-ans-svc"); l.href = v.u; l.rel = "noopener"; l.title = `${verb} on ${v.t}`; l.setAttribute("aria-label", `${verb} on ${v.t}`); const im = mk("img"); im.alt = ""; im.src = v.f; im.onerror = () => { im.remove(); l.textContent = v.t[0]; }; if (v.f) l.append(im); else l.textContent = v.t[0]; label.append(l); }
      box.style.setProperty("--ct-xw", `${a.g.svc.length * 30}px`);
    }
    { const k = mk("button", "ct-snip-ai", "✦ AI"); k.type = "button"; k.setAttribute("aria-pressed", "false"); label.append(k); }
    box._ans = a;
  } else if (a.href) { const t = mk("a", "ct-ans-title", a.title); t.href = a.href; t.rel = "noopener"; box.append(t); }
  else if (a.kind === "wx") wxBody(box, label, a);
  else if (a.kind === "stk") stkBody(box, label, a);
  else if (a.kind === "dict") dictBody(box, label, a);
  else if (a.kind === "recipes") rcpBody(box, a);
  else if (a.kind === "pkg") pkgBody(box, label, a);
  else if (a.kind === "flt") fltBody(box, label, a);
  else if (a.cv) cvBody(box, label, a);
  else if (a.kind !== "sports") {
    const v = mk("div", "ct-ans-value");
    if (a.swatch) { const sw = mk("span", "ct-ans-sw"); sw.style.background = a.swatch; v.append(sw); }
    v.append(a.value);
    box.append(v);
  }
  if (a.detail && !a.cv && a.kind !== "sports" && a.kind !== "nosnip") box.append(mk("div", "ct-ans-detail", a.detail));
  if (a.kind === "sports") spBody(box, a);
  if (a.kind === "cmu") {
    // Facts line: "12 units · 14.3 hrs/wk · 4.0 ★★★★☆ · prereq 15-122"; people line: "Spring 2026 · Railing 4.3 · +N"
    const facts = mk("div", "ct-ans-detail ct-fit ct-fit-drop");
    a.parts.forEach((p) => {
      if (typeof p === "string") { facts.append(mk("span", "ct-it", p)); return; }
      const r = mk("span", "ct-it ct-rating", `${p.stars.toFixed(1)} `);
      const st = mk("span", "ct-stars", "★★★★★");
      st.style.setProperty("--r", String(p.stars));
      st.setAttribute("aria-label", `${p.stars.toFixed(1)} out of 5`);
      r.append(st);
      facts.append(r);
    });
    const people = mk("div", "ct-ans-detail ct-fit");
    if (a.sem) people.append(mk("span", "", a.sem));
    for (const p of a.profs) { const it = mk("span", "ct-it"); it.append(mk("span", "ct-fn", `${p.full.slice(0, p.full.length - p.last.length)}`), `${p.last} ${p.r}`); people.append(it); }
    people.append(mk("span", "ct-plus"));
    if (a.prof) box.append(people, facts); else box.append(facts, people);
  }
  return box;
};
// ===== Converter card (Round 5 5.1.4/5/7, task 85; SNIPPETS.md Round 5: value size, flat card, one piece = the converter) =====
// Units, cooking, currency and time zones are one card: head "Inches to centimeters" in title size (source at the
// right: "ECB · Dec 10"), the lead line "[12] [inches] =" whose amount and unit are edited in place, the answer in
// value size (tap it to pick the other unit; ⇅ swaps), then the rule line ("1 in = 2.54 cm"). Everything is worked out
// on the device (CT.convert / CT.currency / CT.tzConvert with the same words a search would use), nothing leaves the
// PC, and every row has a fixed height, so editing never moves the page.
const cvOpts = (a) => { const c = a.cv; return c.set === "cur" ? CT.cvCurrencies(FX) : c.set === "tz" ? CT.TZ_LIST : CT.cvUnits(c.set); };
const cvPick = (cls, opts, cur, label, text) => {
  const w = mk("span", `ct-cv-pick ${cls}`), t = mk("span", "ct-cv-pt", text), sel = mk("select", "ct-cv-sel");
  sel.setAttribute("aria-label", label);
  const list = opts.some((o) => o.k === cur) ? opts : [{ k: cur, n: text }].concat(opts);
  for (const o of list) { const op = mk("option", "", o.n); op.value = o.k; if (o.k === cur) op.selected = true; sel.append(op); }
  w.append(t, sel);
  return w;
};
const cvBody = (box, label, a) => {
  const c = a.cv;
  box._cv = a;
  label.classList.add("ct-wx-head", "ct-cv-head");
  label.querySelector(".ct-ans-l").textContent = c.head;
  label.append(mk("span", "ct-wx-src", c.src || ""));
  const lead = mk("div", "ct-cv-lead"), n = mk("input", "ct-cv-n");
  n.type = "text"; n.value = c.n; n.inputMode = c.set === "tz" ? "text" : "decimal"; n.autocomplete = "off"; n.spellcheck = false;
  n.setAttribute("aria-label", c.set === "tz" ? "Time" : "Amount"); n.size = Math.max(2, c.n.length);
  lead.append(n, cvPick("ct-cv-from", cvOpts(a), c.from, "Convert from", c.lead), mk("span", "ct-cv-eq", "="));
  const val = mk("div", "ct-cv-val");
  const sw = mk("button", "ct-cv-swap", "⇅"); sw.type = "button"; sw.setAttribute("aria-label", "Swap");
  val.append(cvPick("ct-cv-to", cvOpts(a), c.to, "Convert to", a.value), sw);
  box.append(lead, val, mk("div", "ct-cv-rule", c.rule));
  if (c.set === "cur") fxBody(box);
};
// The currency card's one chart (5.1.4): the pair's ECB rate over 30D / 1Y / 5Y, from this server's copy of the ECB
// history. The chart and chips have their room from the first paint; holding the chart shows that day's rate in the
// rule line. The change over the range sits beside the chips (colour never alone).
const FXMEM = new Map();
const FX_CHIPS = [["30d", "30D"], ["1y", "1Y"], ["5y", "5Y"]];
const fxBody = (box) => {
  box._fxR = "30d";
  const chips = mk("div", "ct-stk-chips ct-fx-chips");
  chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Chart range");
  for (const [r, t] of FX_CHIPS) { const b = mk("button", "ct-stk-chip", t); b.type = "button"; b.dataset.r = r; b.setAttribute("aria-pressed", String(r === box._fxR)); chips.append(b); }
  chips.append(mk("span", "ct-fx-chg"));
  box.append(mk("div", "ct-stk-chart ct-fx-chart"), chips);
  fxLoad(box);
};
const fxDraw = (box, pts) => {
  const ch = box.querySelector(".ct-fx-chart"), chg = box.querySelector(".ct-fx-chg");
  box.classList.remove("ct-stk-up", "ct-stk-down", "ct-stk-flat");
  ch.classList.remove("ct-stk-on");
  if (!pts) { box._fx = null; ch._xy = null; chg.textContent = ""; ch.textContent = pts === null ? "No rate history yet" : ""; return; }
  const a = { chart: { pts, x0: pts[0][0], x1: pts[pts.length - 1][0], base: pts[0][1] } };
  box._fx = a.chart;
  stkChart(ch, a);
  const first = pts[0][1], last = pts[pts.length - 1][1], dir = last > first ? "up" : last < first ? "down" : "flat";
  box.classList.add(`ct-stk-${dir}`);
  chg.textContent = `${dir === "up" ? "▲ " : dir === "down" ? "▼ " : ""}${Math.abs(((last - first) / first) * 100).toFixed(2)}%`;
};
const fxLoad = (box) => {
  const c = box._cv.cv, r = box._fxR, k = `${c.from}|${c.to}|${r}`;
  if (box._fxKey === k) return;
  box._fxKey = k;
  if (FXMEM.has(k)) { fxDraw(box, FXMEM.get(k)); return; }
  fxDraw(box, undefined);
  const done = (pts) => {
    if (pts) FXMEM.set(k, pts);
    if (box._fxKey !== k) return;
    fxDraw(box, pts);
    if (!pts) box._fxKey = ""; // ask again on the next pick
  };
  bridge("fxh", { f: c.from, t: c.to, r }).then((j) => done(j && Array.isArray(j.pts) && j.pts.length > 1 ? j.pts : null), () => done(null));
};
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".ct-fx-chips .ct-stk-chip");
  const box = b && b.closest(".ct-ans");
  if (!box || !box._cv) return;
  e.preventDefault(); e.stopPropagation();
  box._fxR = b.dataset.r;
  box.querySelectorAll(".ct-fx-chips .ct-stk-chip").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  fxLoad(box);
}, true);
const fxHold = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-fx-chart"), box = ch && ch.closest(".ct-ans");
  if (!box || !box._fx || !ch._xy) return;
  const rc = ch.getBoundingClientRect();
  if (!rc.width) return;
  const { pts, x0, x1 } = box._fx, t = x0 + ((e.clientX - rc.left) / rc.width) * (x1 - x0);
  let k = 0;
  for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[k][0] - t)) k = i;
  const p = pts[k], x = ch._xy.X(p[0]) / 10, c = box._cv.cv;
  ch.classList.add("ct-stk-on");
  ch.querySelector(".ct-stk-x").style.left = `${x}%`;
  const dot = ch.querySelector(".ct-stk-pt"); dot.style.left = `${x}%`; dot.style.top = `${ch._xy.Y(p[1])}%`;
  const day = new Date(p[0]).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  box.querySelector(".ct-cv-rule").textContent = `${day} · 1 ${c.from.toUpperCase()} = ${p[1].toLocaleString("en-US", { maximumSignificantDigits: 5 })} ${c.to.toUpperCase()}`;
};
const fxLet = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-fx-chart"), box = ch && ch.closest(".ct-ans");
  if (!box || !box._cv) return;
  ch.classList.remove("ct-stk-on");
  box.querySelector(".ct-cv-rule").textContent = box._cv.cv.rule;
};
document.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) fxHold(e); }, { passive: true });
document.addEventListener("pointerdown", fxHold, { passive: true });
document.addEventListener("pointerleave", (e) => { if (e.target.classList && e.target.classList.contains("ct-fx-chart")) fxLet(e); }, true);
document.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") fxLet(e); }, { passive: true });
document.addEventListener("pointercancel", fxLet, { passive: true });
// The same words a search would use, redone on the device: "12 in to cm", "2 cup of flour to g", "3:00pm est to pst"
const cvRedo = (c, n, from, to) => {
  const q = `${n} ${from}${c.ing ? ` of ${c.ing}` : ""} to ${to}`;
  return c.set === "cur" ? CT.currency(q, FX) : c.set === "tz" ? CT.tzConvert(q) : CT.convert(q);
};
// Fill the card in place from a new answer (the amount box keeps focus and what's being typed)
const cvSet = (box, a) => {
  const c = a.cv;
  box._cv = a; ansVal = a; box.dataset.copy = a.copy; box.setAttribute("aria-label", `${a.value}. Copy`);
  box.querySelector(".ct-ans-l").textContent = c.head;
  box.querySelector(".ct-wx-src").textContent = c.src || "";
  box.querySelector(".ct-cv-from .ct-cv-pt").textContent = c.lead;
  box.querySelector(".ct-cv-to .ct-cv-pt").textContent = a.value;
  box.querySelector(".ct-cv-from .ct-cv-sel").value = c.from;
  box.querySelector(".ct-cv-to .ct-cv-sel").value = c.to;
  box.querySelector(".ct-cv-rule").textContent = c.rule;
  if (c.set === "cur") fxLoad(box);
};
const cvEdit = (box, swap) => {
  const old = box._cv, c = old.cv, n = box.querySelector(".ct-cv-n");
  let from = box.querySelector(".ct-cv-from .ct-cv-sel").value, to = box.querySelector(".ct-cv-to .ct-cv-sel").value;
  if (swap) [from, to] = [to, from];
  const v = n.value.trim().replace(/,/g, "");
  const a = v && from !== to ? cvRedo(c, v, from, to) : null;
  if (a && c.ing && !a.cv.ing) Object.assign(a.cv, { ing: c.ing, set: "cook" }); // cups to tbsp of flour: keep the ingredient for the way back to grams
  n.classList.toggle("ct-cv-bad", !a && !!v && from !== to);
  if (!a) { if (from === to) cvSet(box, old); return; } // same unit both sides: nothing to work out
  n.size = Math.max(2, n.value.length);
  cvSet(box, a);
};
document.addEventListener("input", (e) => { const box = e.target.closest && e.target.closest(".ct-ans .ct-cv-n") && e.target.closest(".ct-ans"); if (box && box._cv) cvEdit(box); });
document.addEventListener("change", (e) => { const box = e.target.closest && e.target.closest(".ct-ans .ct-cv-sel") && e.target.closest(".ct-ans"); if (box && box._cv) cvEdit(box); });
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".ct-cv-swap"), box = b && b.closest(".ct-ans");
  if (!box || !box._cv) return;
  e.preventDefault(); e.stopPropagation();
  cvEdit(box, true);
}, true);
// ===== Dictionary card (Round 5 5.1.9, task 85; SNIPPETS.md Round 5 9: only when the search asks about the word) =====
// Head: the word in title size, its IPA in meta grey, a play button (the sound is fetched only on that tap, through
// this server), "Wiktionary" at the right. Meanings grouped by part of speech, grey numbers, the example in grey
// under each; 2 a group, "More meanings" opens the rest in place (your tap: the card may grow then, never by itself).
// "synonym for x": the synonyms first, each one a search for its meaning (no dead end); "how to pronounce x": the
// head's play button is the answer, the meanings stay closed to 1 a group. In hand with the results or not at all
// (degoog's define card then, as before): no reserved slot, so nothing moves.
const dictLink = (w) => { const a = mk("a", "ct-dict-sl", w); try { const u = new URL(location.href); u.searchParams.set("q", `${w} meaning`); u.searchParams.delete("page"); a.href = u.pathname + u.search; } catch { a.href = `?q=${encodeURIComponent(`${w} meaning`)}`; } return a; };
const dictBody = (box, label, a) => {
  box._dict = a;
  label.classList.add("ct-dict-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  if (a.ipa) label.append(mk("span", "ct-dict-ipa", a.ipa));
  if (a.au) { const p = mk("button", "ct-dict-play"); p.type = "button"; p.dataset.f = a.au; p.setAttribute("aria-label", `Play how ${a.label} sounds`); p.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'; label.append(p); }
  label.append(mk("span", "ct-dict-src", a.src));
  const synRow = () => { const r = mk("div", "ct-dict-syn"); r.append(mk("span", "ct-dict-sk", "Similar")); a.syn.forEach((w, i) => { if (i) r.append(", "); r.append(dictLink(w)); }); return r; };
  if (a.mode === "syn") box.append(synRow());
  const keep = a.mode === "say" ? 1 : 2;
  let more = 0;
  for (const g of a.groups) {
    const gr = mk("div", "ct-dict-g");
    if (g.p) gr.append(mk("div", "ct-dict-pos", g.p.toLowerCase()));
    const ol = mk("ol", "ct-dict-ol");
    g.items.forEach((x, i) => {
      const li = mk("li", i >= keep ? "ct-dict-more" : "");
      li.append(mk("span", "ct-dict-t", x.t));
      if (x.ex) li.append(mk("div", "ct-dict-ex", x.ex));
      ol.append(li);
      if (i >= keep) more++;
    });
    gr.append(ol);
    box.append(gr);
  }
  if (a.mode !== "syn" && a.syn.length) { const r = synRow(); r.classList.add("ct-dict-more"); box.append(r); more++; }
  if (more) { const b = mk("button", "ct-more ct-dict-mo", "More meanings"); b.type = "button"; b.setAttribute("aria-expanded", "false"); box.append(b); }
};
// Round 5 "Top recipes" (task 85, SNIPPETS 5.1 #11): one row a recipe (site icon, name, rating · time · calories),
// compared before opening one; a tap opens the page and lights its result (Round 2 tap rule). Data with the results:
// drawn with them. Still being read: its 3 rows open at their final size and fill in place; fewer than 2 recipes
// closes it. A search naming another type or a site ("… recipe reddit") stays a plain list.
const recipeSearch = (q) => CT.shapeOf(q) === "recipe" && !CT.filterSite(q) && !/(?:^|\s)site:/i.test(q);
const rcpBody = (box, a) => {
  const list = mk("div", "ct-rcp");
  const res = a.wait ? [] : [...document.querySelectorAll("#results-list .result-item")];
  for (const x of a.wait ? [null, null, null] : a.rows) {
    const row = mk(x ? "a" : "div", `ct-rcp-r${x ? "" : " ct-rcp-ph"}`), ic = mk("span", "ct-rcp-i");
    if (x) {
      row.href = x.u; row.rel = "noopener"; row.dataset.u = x.u; row.title = x.n;
      const h = (() => { try { return new URL(x.u).hostname.replace(/^www\./, ""); } catch { return ""; } })();
      const el = res.find((r) => litKey(r.dataset.resultUrl || (r.querySelector("a.result-title") || {}).href || "") === litKey(x.u));
      const to = el && el.querySelector("a.result-title"); if (to && to.target) row.target = to.target;
      const src = favOf(h, (el && el.querySelector("img.result-favicon")?.src) || "");
      if (src) { const im = mk("img"); im.src = src; im.alt = ""; ic.append(im); }
      ic.setAttribute("aria-label", h);
    }
    if (x && x.ing) { row.classList.add("ct-rcp-d"); row.append(ic, mk("span", "ct-rcp-n", x.n), mk("span", "ct-rcp-g", x.ing), mk("span", "ct-rcp-h", x.how)); list.append(row); continue; }
    row.append(ic, mk("span", "ct-rcp-n", x ? x.n : ""), mk("span", "ct-rcp-f", x ? x.facts : ""));
    list.append(row);
  }
  box.classList.toggle("ct-rcp-wait", !!a.wait);
  box.append(list);
};
document.addEventListener("click", (e) => {
  const r = e.target.closest && e.target.closest("a.ct-rcp-r");
  if (!r) return;
  litUrls(r.dataset.u).forEach((x) => { x.classList.remove("ct-lit"); void x.offsetWidth; x.classList.add("ct-lit"); setTimeout(() => x.classList.remove("ct-lit"), 2200); });
});
// The card for the results being drawn: the list when it came with them, its waiting rows while the server is still
// reading the pages, null when there is none
const rcpFirst = (key, q) => {
  const w = globalThis.__ctPRW && globalThis.__ctPRW.get(q.trim().toLowerCase());
  if (w) return w.ld && w.ld.kind === "recipes" ? CT.recipesAnswer(w.ld.list) : null;
  const rs = topRes(6);
  if (rs.length < 2) return null;
  const wait = { kind: "recipes", wait: true, label: "Top recipes" };
  within(bridge("product", { q: q.trim(), u: rs.map((r) => r.u).join("|") }).catch(() => null), SLOT_MS).then((j) => {
    if (searchId() !== key || ansVal !== wait) return;
    const a = j && j.ld && j.ld.kind === "recipes" ? CT.recipesAnswer(j.ld.list) : null;
    const box = document.querySelector("#at-a-glance > .ct-ans.ct-rcp-wait");
    ansVal = a;
    if (!box) return;
    if (!a) { box.remove(); return; }
    const h = box.offsetHeight, card = ansCard(a);
    if (h) card.style.minHeight = `${h}px`; // 2 rows keep the 3 rows' room: nothing under it moves
    box.replaceWith(card);
    seen(card);
  });
  return wait;
};
const DICTAU = new Map();
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".ct-dict-mo, .ct-dict-play"), box = b && b.closest(".ct-ans[data-kind=dict]");
  if (!box) return;
  e.preventDefault(); e.stopPropagation();
  if (b.classList.contains("ct-dict-mo")) {
    const open = box.classList.toggle("ct-dict-open");
    b.textContent = open ? "Fewer meanings" : "More meanings"; b.setAttribute("aria-expanded", String(open));
    return;
  }
  const f = b.dataset.f, play = (u) => { try { new Audio(u).play().catch(() => b.classList.add("ct-dict-off")); } catch { b.classList.add("ct-dict-off"); } };
  if (DICTAU.has(f)) { play(DICTAU.get(f)); return; }
  b.classList.add("ct-dict-load");
  bridge("dicta", { f }).then((j) => {
    b.classList.remove("ct-dict-load");
    const x = j && j.a;
    if (!x || !x.a) { b.classList.add("ct-dict-off"); return; }
    const bin = atob(x.a), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const u = URL.createObjectURL(new Blob([u8], { type: x.t || "audio/mpeg" }));
    DICTAU.set(f, u); play(u);
  }, () => { b.classList.remove("ct-dict-load"); b.classList.add("ct-dict-off"); });
}, true);
// ===== Weather card (Round 5 5.1.2, task 85; SNIPPETS.md Round 5, Alex 2026-12-10: flat card, value size, hourly strip) =====
// Head: the place in title size, source + time at the right. Value row: condition icon, the temperature in value size
// (its unit is a button: °F/°C, kept per device), condition + feels like, today's high/low at the right. One line only
// when rain or snow matters in the next 12 h. Hourly strip (PC 12 x 2 h, phone 8 x 3 h: both drawn, CSS picks), then
// the week on one shared scale. Every part has a fixed height, so the card is one size whatever the data.
const WXI = {
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5" fill="#f9e2af"/><g stroke="#f9e2af" stroke-width="1.8" stroke-linecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5z" fill="#f9e2af"/></svg>',
  part: '<svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3.6" fill="#f9e2af"/><g stroke="#f9e2af" stroke-width="1.6" stroke-linecap="round"><path d="M9 2.4v1.5M2.4 9h1.5M4.3 4.3l1.1 1.1M13.7 4.3l-1.1 1.1"/></g><path d="M8 20h9.5a3.5 3.5 0 0 0 .2-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 8 20z" fill="#9399b2"/></svg>',
  partn: '<svg viewBox="0 0 24 24"><path d="M10.5 3a6 6 0 1 0 3.6 9.6A5 5 0 0 1 10.5 3z" fill="#f9e2af"/><path d="M8 20h9.5a3.5 3.5 0 0 0 .2-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 8 20z" fill="#9399b2"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M6.5 19h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 19z" fill="#9399b2"/></svg>',
  fog: '<svg viewBox="0 0 24 24"><path d="M6.5 13h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 13z" fill="#9399b2"/><g stroke="#9399b2" stroke-width="1.8" stroke-linecap="round"><path d="M4 16.5h16M6 20h12"/></g></svg>',
  rain: '<svg viewBox="0 0 24 24"><path d="M6.5 14h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 14z" fill="#9399b2"/><g stroke="#89b4fa" stroke-width="1.8" stroke-linecap="round"><path d="M8 17l-1 3M12.5 17l-1 3M17 17l-1 3"/></g></svg>',
  snow: '<svg viewBox="0 0 24 24"><path d="M6.5 14h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 14z" fill="#9399b2"/><g fill="#cdd6f4"><circle cx="8" cy="18" r="1.3"/><circle cx="12.5" cy="20" r="1.3"/><circle cx="17" cy="18" r="1.3"/></g></svg>',
  storm: '<svg viewBox="0 0 24 24"><path d="M6.5 14h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 14z" fill="#9399b2"/><path d="M12.5 13.5l-3 5h2.6l-1.3 4 4.2-5.6h-2.7l1.4-3.4z" fill="#f9e2af"/></svg>',
};
const wxIco = (k, cls) => { const s = mk("span", `ct-wx-i ${cls}`); s.innerHTML = WXI[k] || WXI.cloud; s.setAttribute("aria-hidden", "true"); return s; };
const wxF = () => { try { const v = localStorage.getItem("ct-wx-unit"); if (v === "F" || v === "C") return v === "F"; } catch {} return CT.wxFahr(navigator.language); };
const wxVal = (w) => { const a = CT.wxAnswer(w, { f: wxF() }); if (a) a.raw = w; return a; };
const wxBody = (box, label, a) => {
  box._wx = a;
  label.classList.add("ct-wx-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  label.append(mk("span", "ct-wx-src", a.src || ""));
  if (a.wait) { box.classList.add("ct-wx-wait"); box.append(mk("div", "ct-wx-ph")); return; }
  const now = mk("div", "ct-wx-now");
  const t = mk("span", "ct-wx-t", a.value.replace(/°$/, "")); // "41" + the "°F" button
  const u = mk("button", "ct-wx-unit", `°${a.unit}`); u.type = "button"; u.setAttribute("aria-label", `Show in °${a.unit === "F" ? "C" : "F"}`);
  const left = mk("div", "ct-wx-l"); left.append(t, u);
  const mid = mk("div", "ct-wx-m"); mid.append(mk("div", "ct-wx-cond", a.cond), mk("div", "ct-wx-hl", `H ${a.hi}  L ${a.lo}`));
  now.append(wxIco(a.icon, "ct-wx-big"), left, mid);
  box.append(now);
  if (a.line) box.append(mk("div", "ct-wx-line", a.line));
  for (const [cls, cells] of [["ct-wx-h2", a.h2], ["ct-wx-h3", a.h3]]) {
    const row = mk("div", `ct-wx-hours ${cls}`);
    for (const c of cells) { const it = mk("div", "ct-wx-hr"); it.append(mk("span", "ct-wx-hh", c.h), wxIco(c.icon, "ct-wx-sm"), mk("span", "ct-wx-ht", c.t), mk("span", "ct-wx-hp", c.p)); row.append(it); }
    box.append(row);
  }
  const wk = mk("div", "ct-wx-week");
  for (const d of a.week) {
    const r = mk("div", "ct-wx-day");
    const bar = mk("span", "ct-wx-bar"), fill = mk("span", "ct-wx-fill");
    fill.style.left = `${d.a * 100}%`; fill.style.right = `${(1 - d.b) * 100}%`; bar.append(fill);
    if (d.dot != null) { const dot = mk("span", "ct-wx-dot"); dot.style.left = `${d.dot * 100}%`; bar.append(dot); }
    r.append(mk("span", "ct-wx-dn", d.name), wxIco(d.icon, "ct-wx-sm"), mk("span", "ct-wx-hp", d.p), mk("span", "ct-wx-lo", d.lo), bar, mk("span", "ct-wx-hi", d.hi));
    wk.append(r);
  }
  box.append(wk);
};
// The unit button: °F <-> °C, kept on this device; the card is redrawn in place at the same size
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".ct-wx-unit");
  const box = b && b.closest(".ct-ans[data-kind=wx]");
  if (!box || !box._wx || !box._wx.raw) return;
  e.preventDefault(); e.stopPropagation();
  try { localStorage.setItem("ct-wx-unit", box._wx.unit === "F" ? "C" : "F"); } catch {}
  const a = wxVal(box._wx.raw);
  if (!a) return;
  ansVal = a; const n = ansCard(a); box.replaceWith(n); n.querySelector(".ct-wx-unit")?.focus();
}, true);
// The forecast came after the results were drawn: the reserved card is filled in place (same size), or goes if none
const wxFill = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=wx].ct-wx-wait");
  const e = early.get("wx"), a = e && e.key === key && e.data && e.data.w ? wxVal(e.data.w) : null;
  if (!box) { if (!a) safe("glance", glance); return; } // none for this place: degoog's weather card, if before the results
  if (!a) { box.remove(); if (ansVal && ansVal.kind === "wx") ansVal = null; return; }
  ansVal = a; box.replaceWith(ansCard(a));
  spdMark("box");
};
// ===== Stock card (Round 5 5.1.1, task 85; SNIPPETS.md Round 5: value size, flat card, one piece = the chart) =====
// Head: the name in title size + "AAPL · NASDAQ" after it, the source at the right ("Delayed 15 min" / "Yahoo Finance").
// Value row: the price in value size + currency; the change (▲/▼ + colour) for the chosen range; one meta line (as of /
// at close, after hours when the market is closed and it differs). Chart: line + faint fill in the range's colour,
// dashed previous close on 1D, crosshair on hover/drag (the value row shows that point while held, nothing moves);
// range chips 1D 5D 1M 6M 1Y 5Y; facts as label/value cells (3 per row PC, 2 phone) with the 52-week range bar. Every
// part has a fixed height, so the card is one size whatever the data or range.
const STK_CHIPS = [["1d", "1D"], ["5d", "5D"], ["1mo", "1M"], ["6mo", "6M"], ["1y", "1Y"], ["5y", "5Y"]];
const stkVal = (s, e) => { const a = CT.stkAnswer(s); if (a) { a.raw = s; a.ask = (() => { try { return JSON.parse(e.sig).p; } catch { return ""; } })(); a.rs = {}; } return a; };
const SVGNS = "http://www.w3.org/2000/svg";
const stkSvg = (tag, at) => { const n = document.createElementNS(SVGNS, tag); for (const k in at) n.setAttribute(k, at[k]); return n; };
// The chart: x by time (1D = the whole session, so a day in progress fills part of the width), y over the points and
// (1D) the previous close, 8% headroom. Drawn in a 1000 x 100 box stretched to the card (strokes don't stretch).
const stkChart = (wrap, a) => {
  wrap.textContent = "";
  const c = a.chart, pts = c.pts;
  const ys = pts.map((p) => p[1]).concat(c.prev ? [c.base] : []);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = (y1 - y0) * 0.08 || Math.abs(y1) * 0.01 || 1; y0 -= pad; y1 += pad;
  const span = Math.max(1, c.x1 - c.x0);
  const X = (t) => Math.round(((t - c.x0) / span) * 10000) / 10;
  const Y = (v) => Math.round((1 - (v - y0) / (y1 - y0)) * 1000) / 10;
  const line = pts.map((p, i) => `${i ? "L" : "M"}${X(p[0])},${Y(p[1])}`).join("");
  const svg = stkSvg("svg", { viewBox: "0 0 1000 100", preserveAspectRatio: "none", "aria-hidden": "true" });
  svg.append(stkSvg("path", { d: `${line}L${X(pts[pts.length - 1][0])},100L${X(pts[0][0])},100Z`, class: "ct-stk-area" }));
  if (c.prev) svg.append(stkSvg("line", { x1: 0, x2: 1000, y1: Y(c.base), y2: Y(c.base), class: "ct-stk-prev", "vector-effect": "non-scaling-stroke" }));
  svg.append(stkSvg("path", { d: line, class: "ct-stk-line", "vector-effect": "non-scaling-stroke" }));
  wrap.append(svg);
  if (c.prev) { const l = mk("span", "ct-stk-pl", `Prev close ${CT.stkNum(c.base)}`); const yp = Y(c.base); l.style.top = yp > 80 ? `calc(${yp}% - 18px)` : `calc(${yp}% + 2px)`; wrap.append(l); }
  wrap.append(mk("span", "ct-stk-x"), mk("span", "ct-stk-pt"));
  wrap._xy = { X, Y };
};
// ===== Sports card (Round 5 5.1.3, task 85): head "NFL · Week 15" + status at the right (red dot "Q3 4:12" live,
// "Final", "Today 1:00 PM · CBS"); game view = logos 32 px, names (abbreviations on phones) with records under them and
// the two scores in value size, then the line score and, live, the last play; team view = Last / Next rows + standing.
// spFill redraws everything under the head in place (the live refresh), so the head and the box never move.
const spLogo = (u, cls) => {
  const logo = mk("span", cls);
  if (u) { const im = new Image(); im.alt = ""; im.decoding = "async"; im.onload = () => im.classList.add("ct-on"); im.src = u; logo.append(im); }
  return logo;
};
const spFill = (box, a) => {
  box.querySelectorAll(":scope > .ct-sp-body").forEach((x) => x.remove());
  const body = mk("div", "ct-sp-body");
  if (a.mode === "team") {
    for (const [k, r] of [["Last", a.last], ["Next", a.next]]) {
      if (!r) continue;
      const row = mk("div", "ct-sp-row");
      const opp = mk("span", "ct-sp-opp");
      opp.append(`${r.at} `, spLogo(r.opp.logo, "ct-sp-logo ct-sp-sm"), mk("span", "ct-sp-nm", r.opp.name), mk("span", "ct-sp-abbr", r.opp.abbr));
      const res = mk("span", "ct-sp-res");
      if (r.res) res.append(mk("span", `ct-sp-wl ct-sp-${r.res.toLowerCase()}`, r.res), ` ${r.score}`);
      row.append(mk("span", "ct-sp-k", k), opp, res, mk("span", "ct-sp-when", r.when));
      body.append(row);
    }
    if (a.stand) body.append(mk("div", "ct-sp-stand", a.stand));
    box.append(body);
    return;
  }
  const row = mk("div", "ct-sp");
  a.teams.forEach((t, i) => {
    const side = mk("span", `ct-sp-team${t.winner ? " ct-win" : ""}${i === 0 ? " ct-sp-away" : " ct-sp-home"}`);
    const nm = mk("span", "ct-sp-who");
    const top = mk("span", "ct-sp-n");
    top.append(mk("span", "ct-sp-nm", t.name), mk("span", "ct-sp-abbr", t.abbr));
    if (a.poss === (i === 0 ? "away" : "home")) { const p = mk("span", "ct-sp-poss", "●"); p.title = "Has the ball"; top.append(p); }
    nm.append(top, mk("span", "ct-sp-rec", t.record));
    side.append(spLogo(t.logo, "ct-sp-logo"), nm);
    row.append(side);
  });
  const mid = mk("span", "ct-sp-mid");
  if (a.showScore) mid.append(mk("span", `ct-sp-score${a.teams[0].winner ? " ct-win" : ""}`, a.teams[0].score), mk("span", "ct-sp-dash", "–"), mk("span", `ct-sp-score${a.teams[1].winner ? " ct-win" : ""}`, a.teams[1].score));
  else mid.append(mk("span", "ct-sp-dash", "at"));
  row.insertBefore(mid, row.lastChild);
  body.append(row);
  if (a.lines) {
    const tb = mk("table", "ct-sp-ls"), hd = mk("tr", "");
    hd.append(mk("th", "", ""), ...a.lines.heads.map((h) => mk("th", "", h)));
    tb.append(hd);
    for (const r of a.lines.rows) { const tr = mk("tr", ""); tr.append(mk("th", "", r[0]), ...r.slice(1).map((v) => mk("td", "", v))); tb.append(tr); }
    body.append(tb);
  }
  if (a.play) body.append(mk("div", "ct-sp-play", a.play));
  box.append(body);
};
// The score came after the results were drawn: the held card is filled in place; none = the box a reload would draw
const spLate = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=sports].ct-sp-wait");
  if (!box) return;
  const e = early.get("sports"), a = e && e.key === key && e.data && e.data.g ? CT.sportsAnswer(e.data.g) : null;
  if (!a) { box.remove(); ansVal = null; drawnFor = ""; try { ansPass(); } finally { drawnFor = key; } return; }
  ansVal = a; box.replaceWith(ansCard(a));
  if (a.live) livePoll(key, JSON.parse(e.sig).q);
  spdMark("box");
};
const spBody = (box, a) => {
  box._sp = a;
  const label = box.querySelector(".ct-ans-label");
  label.classList.add("ct-wx-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  const st = mk("span", "ct-wx-src ct-sp-st");
  if (a.live) st.append(mk("span", "ct-live-dot"));
  st.append(mk("span", "ct-sp-status", a.wait ? "ESPN" : a.status));
  label.append(st);
  if (a.wait) { box.classList.add("ct-sp-wait"); box.append(mk("div", "ct-sp-body")); return; }
  spFill(box, a);
};
const stkBody = (box, label, a) => {
  box._stk = a;
  label.classList.add("ct-wx-head");
  const l = label.querySelector(".ct-ans-l");
  l.textContent = a.label;
  if (a.sub) l.append(mk("span", "ct-stk-sub", ` · ${a.sub}`));
  label.append(mk("span", "ct-wx-src", a.src || ""));
  if (a.wait) { box.classList.add("ct-stk-wait"); box.append(mk("div", "ct-stk-ph")); return; }
  box.classList.add(`ct-stk-${a.dir}`);
  const v = mk("div", "ct-stk-now");
  v.append(mk("span", "ct-stk-v", a.value), mk("span", "ct-stk-cur", a.cur));
  const ch = mk("div", "ct-stk-chg");
  ch.append(mk("span", "ct-stk-d", a.chg), mk("span", "ct-stk-w", a.when ? ` ${a.when}` : ""));
  box.append(v, ch, mk("div", "ct-stk-meta", a.meta));
  const chart = mk("div", "ct-stk-chart");
  stkChart(chart, a);
  box.append(chart);
  const chips = mk("div", "ct-stk-chips");
  chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Chart range");
  for (const [r, t] of STK_CHIPS) { const b = mk("button", "ct-stk-chip", t); b.type = "button"; b.dataset.r = r; b.setAttribute("aria-pressed", String(r === a.r)); chips.append(b); }
  box.append(chips);
  const facts = mk("div", "ct-stk-facts");
  for (const [k, val] of a.facts) { const f = mk("div", "ct-stk-f"); f.append(mk("span", "ct-stk-k", k), mk("span", "ct-stk-fv", val)); facts.append(f); }
  if (a.w52) {
    const f = mk("div", "ct-stk-f"), row = mk("span", "ct-stk-fv ct-stk-52");
    const bar = mk("span", "ct-wx-bar"), dot = mk("span", "ct-wx-dot"); dot.style.left = `${a.w52.at * 100}%`; bar.append(dot);
    row.append(mk("span", "", a.w52.lo), bar, mk("span", "", a.w52.hi));
    f.append(mk("span", "ct-stk-k", "52-wk range"), row); facts.append(f);
  }
  box.append(facts);
};
// A range chip: that range's points from the server (once per card), redrawn in place; the price row shows the
// change over that range
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".ct-stk-chip");
  const box = b && b.closest(".ct-ans[data-kind=stk]");
  if (!box || !box._stk || !box._stk.raw) return;
  e.preventDefault(); e.stopPropagation();
  const a0 = box._stk, r = b.dataset.r, key = searchId();
  const draw = (rs) => {
    if (!box.isConnected || searchId() !== key) return;
    const a = CT.stkAnswer(a0.raw, { r, rs });
    if (!a) return;
    Object.assign(a, { raw: a0.raw, ask: a0.ask, rs: a0.rs });
    box._stk = a; ansVal = a;
    box.classList.remove("ct-stk-up", "ct-stk-down", "ct-stk-flat"); box.classList.add(`ct-stk-${a.dir}`);
    box.querySelector(".ct-stk-v").textContent = a.value;
    box.querySelector(".ct-stk-d").textContent = a.chg;
    box.querySelector(".ct-stk-w").textContent = a.when ? ` ${a.when}` : "";
    stkChart(box.querySelector(".ct-stk-chart"), a);
    box.querySelectorAll(".ct-stk-chip").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.r === r)));
  };
  if (r === "1d") { draw(null); return; }
  if (a0.rs[r]) { draw(a0.rs[r]); return; }
  box.querySelectorAll(".ct-stk-chip").forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
  bridge("stk", { p: a0.ask, r }).then((j) => { if (j && j.s && Array.isArray(j.s.pts)) { a0.rs[r] = j.s; draw(j.s); } else draw(a0.r === "1d" ? null : a0.rs[a0.r]); }, () => {});
}, true);
// Crosshair: hover (mouse) or drag (touch/pen) over the chart shows the nearest point; the price row shows that point
// (its value, its change from the range's start, its time) while held, and goes back when let go. Nothing moves.
const stkHold = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-stk-chart");
  const box = ch && ch.closest(".ct-ans[data-kind=stk]");
  if (!box || !box._stk || !ch._xy) return;
  const a = box._stk, pts = a.chart.pts, rc = ch.getBoundingClientRect();
  if (!rc.width) return;
  const t = a.chart.x0 + ((e.clientX - rc.left) / rc.width) * (a.chart.x1 - a.chart.x0);
  let k = 0;
  for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[k][0] - t)) k = i;
  const p = pts[k], x = ch._xy.X(p[0]) / 10, y = ch._xy.Y(p[1]);
  ch.classList.add("ct-stk-on");
  ch.querySelector(".ct-stk-x").style.left = `${x}%`;
  const dot = ch.querySelector(".ct-stk-pt"); dot.style.left = `${x}%`; dot.style.top = `${y}%`;
  const c = CT.stkChg(p[1], a.chart.base);
  let when = "";
  try { when = new Date(p[0]).toLocaleString("en-US", { ...(a.chart.tz ? { timeZone: a.chart.tz } : {}), ...(a.chart.day ? { hour: "numeric", minute: "2-digit" } : {}), ...(a.r !== "1d" ? { month: "short", day: "numeric" } : {}), ...(a.r === "5y" ? { year: "numeric" } : {}) }); } catch {}
  box.querySelector(".ct-stk-v").textContent = CT.stkNum(p[1]);
  box.querySelector(".ct-stk-d").textContent = c.t;
  box.querySelector(".ct-stk-w").textContent = when ? ` ${when}` : "";
};
const stkLet = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-stk-chart");
  const box = ch && ch.closest(".ct-ans[data-kind=stk]");
  if (!box || !box._stk) return;
  const a = box._stk;
  ch.classList.remove("ct-stk-on");
  box.querySelector(".ct-stk-v").textContent = a.value;
  box.querySelector(".ct-stk-d").textContent = a.chg;
  box.querySelector(".ct-stk-w").textContent = a.when ? ` ${a.when}` : "";
};
document.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) stkHold(e); }, { passive: true });
document.addEventListener("pointerdown", stkHold, { passive: true });
document.addEventListener("pointerleave", (e) => { if (e.target.classList && e.target.classList.contains("ct-stk-chart")) stkLet(e); }, true);
document.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") stkLet(e); }, { passive: true });
document.addEventListener("pointercancel", stkLet, { passive: true });
// The quote came after the results were drawn: the reserved card is filled in place (same size), or goes if none
const stkFill = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=stk].ct-stk-wait");
  const e = early.get("stk"), a = e && e.key === key && e.data && e.data.s ? stkVal(e.data.s, e) : null;
  if (!box) return;
  if (!a) { box.remove(); if (ansVal && ansVal.kind === "stk") ansVal = null; return; }
  ansVal = a; box.replaceWith(ansCard(a));
  spdMark("box");
};
// Round 5 package card (task 85): name · registry + license, the latest version big, the install command, downloads and
// repo. One size in every state (waiting, found, not found), so nothing below ever moves.
const pkgBody = (box, label, a) => {
  label.classList.add("ct-pkg-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  if (a.lic) label.append(mk("span", "ct-pkg-lic", a.lic));
  const v = mk("div", "ct-pkg-main");
  v.append(mk("span", a.ok || a.wait ? "ct-pkg-v" : "ct-pkg-v ct-pkg-no", a.value), mk("span", "ct-pkg-w", a.when));
  const f = mk("div", "ct-pkg-facts");
  if (a.dl) { const s = mk("span", "", `${a.dlK} `); s.append(mk("b", "", a.dl)); f.append(s); }
  const link = (t, u) => { const l = mk("a", "ct-pkg-link", `${t} ↗`); l.href = u; l.rel = "noopener"; f.append(l); };
  if (a.repo) link(a.repo.replace(/^https?:\/\/(?:www\.)?(?:github\.com\/)?/, ""), a.repo); // owner/repo fits a phone
  if (!a.wait) link(a.site, a.url);
  box.append(v, glCmd(a.cmd), f);
};
const pkgVal = (key, q) => { const e = early.get("pkg"); return e && e.key === key ? CT.pkgAnswer(CT.pkgQuery(q), e.data === null ? null : e.data) : null; };
// The registry answered after the results were drawn: the card is filled in place (same size)
const pkgFill = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=pkg]"), a = box && pkgVal(key, curQ());
  if (!a || a.wait) return;
  if (a.nf && (CT.pkgQuery(curQ()) || {}).soft) { box.remove(); return; }
  ansVal = a; box.replaceWith(ansCard(a));
  spdMark("box");
};
// Round 5 flight card (task 85): number · airline + status, then departure —✈— arrival with each airport's own times,
// terminal and gate. One size in every state.
const fltBody = (box, label, a) => {
  label.classList.add("ct-flt-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  if (a.chip) label.append(mk("span", `ct-flt-chip${a.tone ? ` ct-flt-${a.tone}` : ""}`, a.chip));
  const main = mk("div", "ct-flt-main");
  if (a.ok) {
    const end = (s, cls) => {
      const c = mk("div", `ct-flt-end ${cls}`), t = mk("div", "ct-flt-t", s.t);
      t.append(mk("small", "", s.ap));
      c.append(mk("div", "ct-flt-ap", [s.code, s.city].filter(Boolean).join(" · ")), t, mk("div", "ct-flt-was", s.was ? `was ${s.was}` : ""), mk("div", "ct-flt-gate", s.gate));
      return c;
    };
    const line = mk("div", "ct-flt-line");
    line.style.setProperty("--at", String(a.at));
    line.append(mk("span", "ct-flt-plane", "✈\uFE0E"));
    main.append(end(a.dep, "ct-flt-dep"), line, end(a.arr, "ct-flt-arr"));
  } else if (a.msg) main.append(mk("div", "ct-flt-msg", a.msg), mk("div", "ct-flt-why", a.why));
  if (!a.ok) main.classList.add("ct-flt-none");
  const f = mk("div", "ct-flt-foot");
  f.append(mk("span", "", a.day || ""));
  if (!a.wait) { const l = mk("a", "ct-pkg-link", "FlightAware ↗"); l.href = a.url; l.rel = "noopener"; f.append(l); }
  box.append(main, f);
};
const fltVal = (key, q) => { const e = early.get("flt"); return e && e.key === key ? CT.fltAnswer(CT.fltQuery(q), e.data) : null; };
// The provider answered after the results were drawn: the card is filled in place (same size)
const fltFill = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=flt]"), a = box && fltVal(key, curQ());
  if (!a || a.wait) return;
  if (a.nf && CT.fltQuery(curQ()).soft) { box.remove(); return; }
  ansVal = a; box.replaceWith(ansCard(a));
  spdMark("box");
};
// Live game: score and status refreshed in place (same size: tabular digits, fixed logo boxes) while the game is on
// and this tab is visible, every 60 s: the server keeps a live game for 60 s, so asking more often gets the same.
let liveT = 0;
const livePoll = (key, q) => {
  clearTimeout(liveT);
  liveT = setTimeout(async () => {
    if (searchId() !== key) return;
    if (document.visibilityState !== "visible") { document.addEventListener("visibilitychange", () => livePoll(key, q), { once: true }); return; }
    const j = await bridge("sports", { q }).catch(() => null);
    const a = j && j.g && CT.sportsAnswer(j.g);
    const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=sports]");
    if (!a || !box || searchId() !== key) return;
    ansVal = a;
    box._sp = a;
    spFill(box, a);
    const st = box.querySelector(".ct-sp-status");
    if (st) st.textContent = a.status;
    if (!a.live) box.querySelector(".ct-live-dot")?.remove(); else livePoll(key, q);
  }, 60000);
};
// One line, items never cut (re-measured when the width changes): people that don't fit fold into "+N"; mixed
// facts (units, hours, rating, prereq) that don't fit are dropped whole from the end, never a bare "+N"
const fitLine = (line) => {
  const its = [...line.querySelectorAll(".ct-it")], more = line.querySelector(".ct-plus");
  if (!its.length) return;
  its.forEach((x) => { x.hidden = false; });
  if (more) more.hidden = true;
  let hid = 0;
  while (line.scrollWidth > line.clientWidth + 1 && hid < its.length - 1) { its[its.length - 1 - hid].hidden = true; hid++; if (more) { more.hidden = false; more.textContent = `+${hid}`; } }
};
// The card's own text: the plain line (nosnip), or the facts about the thing searched (info: Wikipedia / song /
// product / repo facts, or the AI's at-a-glance card) drawn in the format that fits the search (v188, the design
// canvas "degoog snippet formats"). Every piece is a .ct-snip-s, in priority order: snipFit hides whole pieces from the
// end (the picture before any of them), never one cut in half; a tap opens the rest in place.
const glHead = (a) => {
  const head = mk("div", "ct-snip-s ct-tb-h");
  const n = mk(a.link ? "a" : "b", "ct-info-n", a.name);
  if (a.link) { n.href = a.link; n.rel = "noopener"; }
  head.append(n);
  if (a.what) head.append(mk("span", "ct-tb-mut", ` · ${a.what}`));
  return head;
};
// v210 (NEXT task 13a2, Alex: "all of the snippets look ugly as hell"): facts are one aligned list (labels in one
// column, values in the next; every device), labels start with a capital, and a filler word the model left at the
// start of a value goes ("price currently $129" -> "Price $129")
const glVal = (v) => String(v || "").replace(/^(?:currently|presently|right now|now|as of now|today)[:,]?\s+(?=\S)/i, "");
const glKV = (facts) => {
  const g = mk("div", "ct-tb-kv");
  // v282 (task 42, D1): the row the search asks for is highlighted, in its own place (the first such row only)
  const q = curQ();
  let lit = false;
  facts.forEach((f) => { const k = String(f.k).trim(), v = glVal(f.v), c = mk("div", "ct-snip-s ct-tb-f"); c.append(mk("span", "ct-info-k", `${k.charAt(0).toUpperCase()}${k.slice(1)} `), mk("b", "", v)); c.title = `${k}: ${v}`; if (Array.isArray(f.u) && f.u.length) c.dataset.u = f.u.join(" "); if (!lit && CT.askedField(q, k)) { lit = true; c.classList.add("ct-tb-asked"); } g.append(c); });
  return g;
};
const glList = (tag, items) => { const l = mk(tag, `ct-tb-${tag}`); items.forEach((it) => l.append(it)); return l; };
const glCmd = (cmd) => {
  const r = mk("div", "ct-snip-s ct-tb-cmd");
  r.append(mk("code", "", cmd));
  const b = mk("button", "ct-tb-copy", "Copy"); b.type = "button"; b.dataset.cmd = cmd; b.setAttribute("aria-label", `Copy ${cmd}`);
  r.append(b);
  return r;
};
// The closing summary only when it says something the facts don't (v210, Alex: "the summary sentence just repeats the
// three facts"): most of its words already in the name/facts = left out. Never the Wikipedia article's own paragraph
// (SNIPPETS: no quote, the card's facts are the answer; snipBody passes no text for kind "kp").
const SUM_STOP = new Set("the and for with from that this are was were has have its it's into than then their there also which who what when where about over more most very can will been being such other".split(" "));
const glSumNew = (t, facts, name) => {
  const ws = (x) => String(x || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) || [];
  const have = new Set(ws(`${name || ""} ${(facts || []).map((f) => `${f.k} ${f.v}`).join(" ")}`));
  const own = ws(t).filter((w) => w.length >= 3 && !SUM_STOP.has(w));
  if (!own.length) return false;
  const hit = own.filter((w) => have.has(w) || [...have].some((h) => h.length >= 4 && w.length >= 4 && (h.startsWith(w) || w.startsWith(h)))).length;
  return (facts || []).length < 2 || hit / own.length < 0.6;
};
const glSum = (t, facts, name) => (t && (!facts || glSumNew(t, facts, name)) ? mk("div", "ct-snip-s ct-tb-sum", t.split(/(?<=[.!?])\s+/).slice(0, 3).join(" ")) : null);
const snipBody = (tx, a) => {
  tx.replaceChildren();
  if (a.kind !== "info") { tx.append(mk("span", "ct-snip-s", `${a.value}${a.detail ? `. ${a.detail}` : ""}`)); return; } // no facts and no AI: the plain line (v187: never a quoted sentence)
  const g = a.gl || {}, f = g.format || "entity", facts = (a.facts || []).slice(0, 8), put = (...xs) => xs.forEach((x) => x && tx.append(x));
  // v231 (Round 2 rule 3, "the images are largely unnecessary"): infoTop passes no picture, the space goes to facts
  if (a.pic) { const im = mk("img", "ct-tb-pic"); im.src = a.pic; im.alt = ""; im.loading = "lazy"; im.decoding = "async"; im.onerror = () => { im.remove(); snipFit(tx); }; tx.append(im); }
  const muted = (t) => mk("div", "ct-snip-s ct-tb-mut", t);
  if (f === "answer") {
    tx.append(glHead(a));
    put(mk("div", "ct-snip-s ct-tb-big", g.lead), g.ctx && muted(g.ctx), facts.length && glKV(facts), glSum(g.sum, facts, `${a.name} ${g.lead || ""}`));
  } else if (f === "steps") {
    if (a.name) tx.append(glHead(a));
    if (g.cmd) tx.append(glCmd(g.cmd));
    if (g.steps) tx.append(glList("ol", g.steps.map((s) => mk("li", "ct-snip-s", s))));
    put(g.ctx && muted(g.ctx));
  } else if (f === "cmp") {
    // Round 2 rule 5 (task 41): X vs Y of one kind, mirrored: A's value | the field | B's value, rows = the fields both
    // things' cards hold; a check + the bright value only on a field with a fixed better direction (CT.CMP_BETTER)
    tx.append(glHead(a));
    const grid = mk("div", "ct-cmp"), cell = (v, win, side) => { const d = mk("div", `ct-cmp-${side}${win ? " ct-cmp-win" : ""}`); if (win) d.append(glIcon("", "M5 12l5 5L20 7")); d.append(document.createTextNode(v)); d.title = v; return d; };
    for (const [k, va, vb, w] of g.rows || []) { const r = mk("div", "ct-snip-s ct-cmp-r"); r.append(cell(va, w < 0, "a"), mk("div", "ct-info-k ct-cmp-k", k), cell(vb, w > 0, "b")); r.title = `${k}: ${va} · ${vb}`; grid.append(r); }
    tx.append(grid);
  } else if (f === "vs") {
    const row = (cells, cls) => { const r = mk("div", `ct-snip-s ct-tb-vs ${cls || ""}`); cells.forEach((c, i) => { const d = mk("div", i ? "" : "ct-info-k", c || "—"); d.title = c || ""; r.append(d); }); return r; };
    tx.append(row(["", ...g.cols], "ct-tb-vh"));
    g.rows.forEach((r) => tx.append(row(r)));
    put(g.ctx && muted(g.ctx));
  } else if (f === "word") {
    tx.append(glHead(a));
    put(mk("div", "ct-snip-s", g.lead), g.ctx && muted(g.ctx), facts.length && glKV(facts));
  } else if (f === "best" || f === "news") {
    tx.append(glList(f === "best" ? "ol" : "ul", g.items.map((it) => {
      const li = mk("li", "ct-snip-s");
      if (f === "best") li.append(mk("b", "", it.t), mk("span", "ct-tb-mut", ` · ${it.n} of ${g.of} results${it.note ? ` · ${it.note}` : ""}`));
      else li.append(mk("span", "ct-tb-mut", `${it.note} · `), it.t);
      return li;
    })));
    put(glSum(g.sum));
  } else if (f === "contested") {
    const v = mk("div", "ct-snip-s ct-tb-h"); v.append(mk("b", "", g.lead), mk("span", "ct-tb-mut", ` · ${g.n} of ${g.of} results`));
    tx.append(v);
    for (const [k, t] of [["For", g.pro], ["Against", g.con]]) { const d = mk("div", "ct-snip-s"); d.append(mk("span", "ct-info-k", `${k} `), t); tx.append(d); }
  } else {
    // entity, recipe, place, software, other (and Wikipedia / product / repo cards): name · type, the direct answer or
    // today's hours, the 2-column facts, an install command, the one-line summary
    tx.append(glHead(a));
    if (g.lead) tx.append(mk("div", "ct-snip-s", g.lead));
    if (g.ctx && f !== "software") tx.append(f === "place" ? mk("div", "ct-snip-s", g.ctx) : muted(g.ctx));
    if (facts.length) tx.append(glKV(facts));
    if (g.cmd) tx.append(glCmd(g.cmd));
    put(glSum(g.sum || (a.from === "kp" ? "" : a.x), facts, `${a.name} ${a.what || ""} ${g.lead || ""}`));
  }
};
// A glance card's data as the top box (page/10 kpPass / productPass): it takes the snippet's place, or the AI spot's,
// in place (same size, so nothing moves even when product data lands after paint). An answer that isn't a snippet
// (math, units, a score...) keeps the spot: false, and the caller draws the card in the list as before.
// Task 39 (Alex: "couldnt u just make it so the behavior is consistent that way it doesnt even need to cache"): the top
// box is a pure function of what has arrived, never of the order it arrived in. Sources have a fixed rank (a checked
// Wikipedia card over product / repo facts over the AI's facts); a card only ever gives way to a higher rank, never to
// a later arrival of the same or a lower one. The v229 browser memo (it froze a wrong first answer for 12 h) is gone.
const BOX_RANK = { kp: 3, prod: 2, ai: 1 };
const infoTop = (g, kind, tapped) => {
  const top = document.getElementById("at-a-glance");
  if (!top || !g || !g.name) return false;
  g = CT.glanceClean(g); // v231 (Round 2 rule 2): no fact the name line already says
  // task 85 (Round 5): song Listen / film Watch icons from the page's results (CT.svcLinks)
  if (g.kind === "song" || g.kind === "film") {
    const res = [...document.querySelectorAll("#results-list .result-item")].filter((el) => el.style.display !== "none").slice(0, 20).map((el) => { const t = el.querySelector("a.result-title"); return { url: (t && t.href) || "", title: (t && t.textContent) || "", fav: (el.querySelector("img.result-favicon") || {}).src || "" }; });
    const svc = CT.svcLinks(g.kind, g.name, res, ((g.facts || []).find((f) => f.k === "Artist") || {}).v);
    if (svc.length) g = { ...g, svc };
  }
  if (!tapped && cmdShown(top)) return false; // task 49: a command card on screen keeps the box
  const kids = [...top.children], cur = kids.find((x) => x.classList.contains("ct-ans"));
  if (cur && !["nosnip", "info"].includes(cur.dataset.kind)) return false;
  // the AI's at-a-glance facts never replace Wikipedia / product / repo facts (those are checked data)
  if (!tapped && cur && cur.dataset.kind === "info" && (BOX_RANK[cur.dataset.from] || 0) > (BOX_RANK[kind] || 0)) return false;
  // Late data keeps the room that is already on screen, never more; no room left (the box had nothing and closed) = it
  // doesn't push the results, the caller puts the card where nothing seen moves
  const spot = cur || kids.find((x) => x.classList.contains("ct-ai") && !x.classList.contains("ct-ai-fail"));
  if (!spot && !tapped && drawnFor === searchId()) return false;
  let lines = 0;
  if (!tapped && spot && spot.dataset.seen) { const t = spot.querySelector(".ct-snip"); lines = Number(spot.dataset.lines) || (t && Math.round(t.clientHeight / 24)) || slotLines(); }
  const a = { kind: "info", from: kind, label: g.label || (g.src && g.src.t ? `From ${g.src.t}` : "About"), name: g.name, what: g.what || "", facts: g.facts || [], x: g.x || "", link: g.link || "", gl: g.gl || null, pic: "", href: (g.src && g.src.u) || (g.act && g.act.u) || "", title: g.act && g.act.t ? `${g.act.t} ↗` : "", g };
  const card = ansCard(a);
  kids.forEach((x) => { if (x.classList.contains("ct-ans") || x.classList.contains("ct-ai")) x.remove(); });
  ansVal = a; aiVal = false;
  setLines(card, lines);
  top.style.display = ""; top.prepend(card);
  seen(card);
  card.querySelectorAll(".ct-snip").forEach(snipFit);
  if (fitRO) fitRO.observe(card);
  if (snipAIWas(curQ().trim().toLowerCase()) === true) snipAI(card, true);
  spdMark("box");
  return true;
};
const snipFit = (tx) => {
  tx.querySelectorAll(".ct-tb-more, .ct-tb-spare").forEach((x) => x.remove()); // v296: spare lines are re-laid each fit
  const ss = [...tx.querySelectorAll(".ct-snip-s")], pic = tx.querySelector(".ct-tb-pic"), box = tx.closest(".ct-ans");
  const over = () => tx.scrollHeight > tx.clientHeight + 1;
  tx.classList.remove("ct-clamp");
  // v212 (SNIPPETS 2026-12-06 picks, long names): the name wraps to 2 lines; still too long = "· kind" goes first
  const hd = tx.querySelector(".ct-tb-h"), kd = hd && hd.querySelector(".ct-tb-mut");
  if (kd) { kd.hidden = false; if (hd.scrollHeight > hd.clientHeight + 1) kd.hidden = true; }
  ss.forEach((x) => { x.hidden = false; if (x.style.webkitLineClamp) { x.classList.remove("ct-tb-clamp"); x.style.webkitLineClamp = ""; } });
  if (pic) { pic.hidden = false; pic.style.width = pic.style.height = ""; }
  // v188: the picture never costs a fact: it goes first when anything doesn't fit beside it
  if (pic && over()) pic.hidden = true;
  let cut = 0;
  for (let k = ss.length - 1; k > 0 && over(); k--) { ss[k].hidden = true; cut++; }
  // only the closing summary didn't fit: it keeps the lines that are left ("…"), rather than leaving them empty
  const last = ss[ss.length - 1];
  if (cut === 1 && last && last.classList.contains("ct-tb-sum")) {
    last.hidden = false; last.classList.add("ct-tb-clamp");
    for (let n = 3; n >= 1; n--) { last.style.webkitLineClamp = String(n); if (!over()) break; if (n === 1) { last.hidden = true; last.classList.remove("ct-tb-clamp"); last.style.webkitLineClamp = ""; } }
  }
  if (over()) tx.classList.add("ct-clamp"); // one long sentence: "…" at the end of the last line
  // v222: beside a short card the picture shrinks to the text's height (under 48 px it goes): no blank under the text
  if (pic && !pic.hidden) {
    const end = Math.max(0, ...ss.filter((x) => !x.hidden && x.getClientRects().length).map((x) => x.getBoundingClientRect().bottom));
    const p = pic.getBoundingClientRect(), room = Math.floor(end - p.top);
    if (end && p.height && room < p.height) { if (room >= 48) pic.style.width = pic.style.height = `${room}px`; else pic.hidden = true; }
  }
  // v191: a fact value cut with "…" inside its cell is something hidden too (a tap opens it, wrapped in its cell)
  const trunc = [...tx.querySelectorAll(".ct-tb-f > b, .ct-tb-f > .ct-info-k")].some((x) => !x.closest("[hidden]") && x.scrollWidth > x.clientWidth + 1);
  if (box) box.classList.toggle("ct-snip-more", !!(cut || trunc || tx.classList.contains("ct-clamp") || (pic && pic.hidden)));
  if (!cut && !trunc && !over()) snipMore(tx, box);
};
// v296 (task 72, SNIPPETS Round 4 "spare lines answer, not ask"; Alex ⚑ 1796889660859 ideas (1)+(2)): whole lines
// the card leaves empty hold the next facts people ask about the thing, each WITH its answer ("Written by Paul
// McCartney"), no tap needed. From the card's own data (server KP_SPARE: same item, same fetch), never a new request.
// A line shows only when it adds something the card doesn't say (new label, value not in the name line, rows or the
// search) and a shown result says that value (the same match a tapped fact lights up, rule 13); a value no result
// says is dropped, never asked as a question. Order: the field the search asks, then what People also ask asks
// (already fetched), then the kind's order. Never on the AI answer or an opened card. Re-laid each fit.
const MORE_MAX = 3;
const moreLines = (box) => {
  const a = box._ans, g = (a && a.g) || {}, more = Array.isArray(g.more) ? g.more : [];
  if (!more.length) return [];
  const shown = new Set((a.facts || []).map((f) => String(f.k).toLowerCase()));
  const said = ` ${moreWords(`${a.name || ""} ${a.what || ""} ${(a.facts || []).map((f) => f.v).join(" ")} ${curQ()}`)} `;
  const q = curQ(), j = ready("qs", searchId()), qs = j && Array.isArray(j.q) ? j.q.map(String) : [];
  const out = [];
  for (const f of more) {
    const k = String((f && f.k) || "").trim();
    if (!k || shown.has(k.toLowerCase())) continue;
    const vs = String(f.v || "").split(/,\s+/).map((v) => v.trim()).filter((v) => { const w = moreWords(v); return w.length >= 2 && !said.includes(` ${w} `) && litFind(v).length; });
    if (!vs.length) continue;
    out.push({ k, v: vs.join(", "), asked: CT.askedField(q, k), paa: qs.some((t) => CT.askedField(t, k)) });
  }
  const rank = (x) => (x.asked ? 0 : x.paa ? 1 : 2);
  return out.map((x, i) => [x, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map((x) => x[0]);
};
const moreWords = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const snipMore = (tx, box) => {
  if (!box || box.classList.contains("ct-snip-aion") || box.classList.contains("ct-snip-open") || box.dataset.kind !== "info") return;
  const rows = moreLines(box);
  if (!rows.length) return;
  const lh = parseFloat(getComputedStyle(tx).lineHeight) || 24, top = tx.getBoundingClientRect().top;
  const used = Math.max(0, ...[...tx.children].filter((x) => !x.hidden && x.getClientRects().length).map((x) => x.getBoundingClientRect().bottom - top));
  const n = Math.min(MORE_MAX, Math.floor(((parseFloat(getComputedStyle(tx).maxHeight) || tx.clientHeight) - used) / lh));
  if (n < 1) return;
  // under the card's own rows, in the same aligned list (same label column), after its last row
  const kv = [...tx.querySelectorAll(":scope > .ct-tb-kv")].pop(), wrap = kv || mk("div", "ct-tb-kv ct-tb-more"), put = [];
  for (const f of rows.slice(0, n)) {
    const c = mk("div", "ct-snip-s ct-tb-f ct-tb-spare");
    c.append(mk("span", "ct-info-k", `${f.k} `), mk("b", "", f.v)); c.title = `${f.k}: ${f.v}`;
    if (f.asked) c.classList.add("ct-tb-asked");
    wrap.append(c); put.push(c);
  }
  if (!kv) tx.append(wrap);
  while (put.length && tx.scrollHeight > tx.clientHeight + 1) put.pop().remove();
  if (!kv && !put.length) wrap.remove();
};
// v212 (SNIPPETS 2026-12-06: taps): tap a fact = the result it came from (the first shown result whose title or text
// carries the value, else all its words) scrolls into view and lights up; a "best" row lights up every result naming
// it. Nothing found = the tap does what it did (opens the card).
const litNorm = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}.%$€£]+/gu, " ").trim();
const litFind = (v, all) => {
  const n = litNorm(v), ws = n.split(" ").filter((w) => w.length > 1 || /\d/.test(w));
  if (!n) return [];
  const rows = [...document.querySelectorAll("#results-list .result-item")].filter((x) => x.style.display !== "none" && !x.hidden && !x.closest("[hidden]"));
  const txt = rows.map((r) => ` ${litNorm([...r.querySelectorAll(".result-title, .result-snippet")].map((x) => x.textContent).join(" ") || r.textContent)} `);
  let hit = rows.filter((r, i) => txt[i].includes(` ${n} `) || txt[i].includes(n));
  if (!hit.length && ws.length) hit = rows.filter((r, i) => ws.every((w) => txt[i].includes(w)));
  return all ? hit : hit.slice(0, 1);
};
// task 41 (Round 2 rule 13): a fact that knows its source pages (data-u, product cards) lights exactly those results
const litKey = (u) => { try { const x = new URL(u); return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}${x.search}`.toLowerCase(); } catch { return ""; } };
const litUrls = (us) => {
  const want = new Set(String(us || "").split(" ").map(litKey).filter(Boolean));
  if (!want.size) return [];
  return [...document.querySelectorAll("#results-list .result-item")].filter((r) => r.style.display !== "none" && !r.hidden && !r.closest("[hidden]") && want.has(litKey(r.dataset.resultUrl || (r.querySelector("a.result-title") || {}).href || "")));
};
const litUp = (rows) => {
  if (!rows.length) return false;
  rows[0].scrollIntoView({ block: "center", behavior: "smooth" });
  rows.forEach((r) => { r.classList.remove("ct-lit"); void r.offsetWidth; r.classList.add("ct-lit"); setTimeout(() => r.classList.remove("ct-lit"), 2200); });
  return true;
};
// Long-press a fact = copy its value ("Copied" in its place for a moment); the click that follows is eaten
let lpT = 0, lpDone = false;
document.addEventListener("pointerdown", (e) => {
  const v = e.target && e.target.closest ? e.target.closest("#at-a-glance .ct-tb-f > b") : null;
  clearTimeout(lpT); lpDone = false;
  if (!v) return;
  lpT = setTimeout(() => {
    lpDone = true;
    const val = v.textContent;
    try { navigator.clipboard.writeText(val); } catch {}
    v.textContent = "Copied"; setTimeout(() => { if (v.textContent === "Copied") v.textContent = val; }, 1200);
  }, 550);
});
for (const ev of ["pointerup", "pointercancel", "pointermove"]) document.addEventListener(ev, (e) => { if (ev !== "pointermove" || Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) > 6) clearTimeout(lpT); }, true);
document.addEventListener("contextmenu", (e) => { if (lpDone && e.target && e.target.closest && e.target.closest("#at-a-glance .ct-tb-f > b")) e.preventDefault(); });
// Sideways swipe on the card = the next (left) / previous (right) meaning in the meanings row; not from the screen's
// edges (the browser's own back/forward swipe lives there)
let swX = null, swY = 0, swDone = false;
document.addEventListener("touchstart", (e) => {
  const c = e.touches.length === 1 && e.target.closest && e.target.closest('#at-a-glance > .ct-ans[data-kind="info"]'), x = c ? e.touches[0].clientX : 0;
  swX = c && x > 24 && x < innerWidth - 24 ? x : null; swY = c ? e.touches[0].clientY : 0; swDone = false;
}, { passive: true });
document.addEventListener("touchend", (e) => {
  if (swX == null || !e.changedTouches.length) return;
  const dx = e.changedTouches[0].clientX - swX, dy = e.changedTouches[0].clientY - swY; swX = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
  const row = document.querySelector("#results-list > .ct-mean");
  if (!row) return;
  const cs = [...row.children], at = cs.findIndex((x) => x.classList.contains("ct-mean-cur")), nx = cs[at + (dx < 0 ? 1 : -1)];
  if (at < 0 || !nx || nx.tagName !== "A") return;
  swDone = true; nx.scrollIntoView({ block: "nearest", inline: "center" }); nx.click();
}, { passive: true });
// The snippet's ✦ AI switch (v161): label, text and button swap in place; the AI's three loading lines are the AI
// spot's own (same place, same size), then its answer (ai-summary's model via /sumai, from the top results), clamped
// to the three lines; a tap on the text opens the rest. The choice is kept per search for this tab (ct-snipai).
const SUMC = new Map();
// Per search: true = AI chosen, false = snippet chosen (a search with no snippet starts on the AI: v165)
const snipAIKeep = (q, on) => { try { const m = JSON.parse(sessionStorage.getItem("ct-snipai2") || "[]").filter((x) => x[0] !== q); m.push([q, !!on]); sessionStorage.setItem("ct-snipai2", JSON.stringify(m.slice(-50))); } catch {} };
const snipAIWas = (q) => { try { const x = JSON.parse(sessionStorage.getItem("ct-snipai2") || "[]").find((y) => y[0] === q); return x ? x[1] : undefined; } catch { return undefined; } };
const snipAI = (box, on) => {
  const a = box._ans, tx = box.querySelector(".ct-snip"), lab = box.querySelector(".ct-ans-l"), b = box.querySelector(".ct-snip-ai");
  if (!a || !tx || !lab || !b) return;
  const q = curQ().trim().toLowerCase();
  box.classList.remove("ct-snip-open", "ct-snip-load", "ct-gl-wait");
  b.setAttribute("aria-pressed", on ? "true" : "false");
  if (!on) {
    box.classList.remove("ct-snip-aion", "ct-aiw-on"); snipAIKeep(q, false);
    lab.textContent = a.label; b.textContent = "✦ AI";
    snipBody(tx, a); snipFit(tx); return;
  }
  // v282 (task 42, ⚑ 1796849603089: the switch tapped 8 times in 9 s looking for the Gemini-like answer): the switch
  // opens the same streamed AI answer box as a search with no card, never a short snippet of its own
  box.classList.add("ct-snip-aion"); if (a.kind !== "nosnip") snipAIKeep(q, true);
  lab.textContent = "AI answer"; b.textContent = a.kind === "info" ? "Info" : "Snippet";
  setLines(box, 0);
  aiwOn(box);
};
// ===== The AI answer box (v282, NEXT task 42; SNIPPETS.md Round 2 rule 8 + Round 4 4.5/4.6; GATE.md v282) =====
// Like Gemini's overview, or better (Alex 2026-12-10): roomy (16 px text on 26 px lines, paragraph space, padding), a
// few short paragraphs, "- " bullets or numbered steps, no label, no "Hide AI", no sources shown ("just have sources":
// the server checks every sentence against the results before it is sent). Its size comes from the search words
// (core aiSize: Short 2 / Medium 5 / Steps 8 lines), reserved at first paint with loading lines, so text arriving never
// moves the results; text past it = "Show more" (your tap); a shorter answer closes the rest once it is complete (no
// blank space, v222). Text streams in: the server sends each checked sentence as the model writes it (long poll
// /aiw) and the page lays the new words in one by one (22 ms apart: ~45 words/s, Gemini's pace). Under it the
// follow-up field: the question answers in place, from the same results. Never fails visibly: no text in the slot's
// 30 s or no model = "Couldn't write an answer yet." with Load again, and it tries again by itself every 15 s (4 times).
const AIW_LH = 26;
const AWC = new Map(); // per search words: the finished answer text (a switch back and forth draws it at once)
const aiwBlocks = (t) => {
  const out = [];
  for (const raw of String(t || "").split(/\n+/)) {
    const l = raw.trim();
    if (!l) continue;
    const m = /^(\d{1,2})[.)]\s+(.*)$/.exec(l), u = /^[-•*]\s+(.*)$/.exec(l);
    const k = m ? "ol" : u ? "ul" : "p", x = m ? m[2] : u ? u[1] : l;
    const last = out[out.length - 1];
    if (k !== "p" && last && last.k === k) last.items.push(x); else out.push({ k, items: [x] });
  }
  return out;
};
// Draws t; words past the first `old` fade in one after another
const aiwDraw = (el, t, old = 0) => {
  let c = 0;
  const words = (s, into) => {
    for (const part of s.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { into.append(" "); continue; }
      if (c++ < old) { into.append(part); continue; }
      const w = mk("span", "ct-aiw-new", part);
      w.style.animationDelay = `${Math.min(c - old - 1, 120) * 22}ms`;
      into.append(w);
    }
  };
  const nodes = aiwBlocks(t).map((b) => {
    if (b.k === "p") { const p = mk("p", "ct-aiw-p"); words(b.items[0], p); return p; }
    const l = mk(b.k, `ct-aiw-${b.k}`);
    for (const it of b.items) { const li = mk("li", ""); words(it, li); l.append(li); }
    return l;
  });
  el.replaceChildren(...nodes);
  return c;
};
const aiwWords = (t) => (String(t || "").match(/\S+/g) || []).length;
const aiwFit = (w) => {
  const tx = w.querySelector(".ct-aiw-text"), more = w.querySelector(".ct-aiw-more");
  if (!tx || !more) return;
  const max = Number(w.dataset.lines || 5) * AIW_LH;
  const over = tx.scrollHeight > max + 2;
  more.hidden = !over && !w.classList.contains("ct-aiw-open");
  tx.classList.toggle("ct-aiw-clip", over && !w.classList.contains("ct-aiw-open")); // the last line fades out under Show more
};
const aiwBox = (lines) => {
  const w = mk("div", "ct-aiw");
  w.dataset.lines = String(lines);
  w.style.setProperty("--ct-aiw-lines", String(lines));
  const tx = mk("div", "ct-aiw-text");
  tx.setAttribute("aria-live", "polite");
  tx.append(...waitLines(lines));
  const more = mk("button", "ct-aiw-more", "Show more");
  more.type = "button"; more.hidden = true;
  const fu = mk("div", "ct-aiw-fu");
  const ask = mk("form", "ct-aiw-ask");
  const inp = mk("input", "ct-aiw-in");
  inp.type = "text"; inp.placeholder = "Ask a follow-up"; inp.setAttribute("aria-label", "Ask a follow-up"); inp.autocomplete = "off"; inp.maxLength = 300;
  const go = mk("button", "ct-aiw-go", "↑");
  go.type = "submit"; go.setAttribute("aria-label", "Ask");
  ask.append(inp, go);
  // Show more lies over the faded last line (it takes no room: text arriving never moves the results), then sits under
  // the text once opened
  const body = mk("div", "ct-aiw-body");
  body.append(tx, more);
  w.append(body, fu, ask);
  return w;
};
// Long poll of /aiw for body b, drawing into el; then(text) when done, fail() when there is no answer
const aiwAsk = (w, el, b, then, fail) => {
  const key = searchId(), t0 = Date.now();
  let n = 0, words = 0;
  const live = () => w.isConnected && searchId() === key;
  const step = () => bridge("aiw", {}, JSON.stringify({ ...b, n })).then((j) => {
    if (!live()) return;
    if (!j) return Date.now() - t0 < SLOT_MS ? setTimeout(step, 700) : fail();
    if (typeof j.t === "string" && j.t.length > n) {
      if (!n) { el.classList.remove("ct-aiw-wait"); if (el.classList.contains("ct-aiw-text")) spdMark("box"); }
      const was = words; words = aiwDraw(el, j.t, was); n = j.t.length; aiwFit(w);
    }
    if (j.x && !n) return fail();
    if (j.d) return then(j.t || "");
    if (!n && Date.now() - t0 > SLOT_MS) return fail();
    step();
  }, () => (live() && Date.now() - t0 < SLOT_MS ? setTimeout(step, 1000) : live() && fail()));
  step();
};
const aiwFail = (w, tx, retry) => {
  const why = AI_ON.model === false ? "Couldn't write an answer yet: the AI model is still loading." : "Couldn't write an answer yet.";
  const again = mk("button", "ct-aiw-again", "Load again");
  again.type = "button";
  again.onclick = retry;
  const p = mk("p", "ct-aiw-p ct-aiw-err", `${why} `);
  p.append(again);
  tx.replaceChildren(p);
  w.classList.add("ct-aiw-failed");
  spdMark("box");
};
const aiwOn = (box) => {
  const q = curQ(), k = q.trim().toLowerCase(), sz = CT.aiSize(q);
  let w = box.querySelector(":scope > .ct-aiw");
  box.classList.add("ct-aiw-on");
  if (w && w._k === k) return; // already showing (or writing) this search's answer
  if (w) w.remove();
  w = aiwBox(sz.lines); w._k = k; w.dataset.size = sz.k;
  box.append(w);
  seen(w);
  const tx = w.querySelector(".ct-aiw-text");
  const done = (t) => {
    w.classList.add("ct-aiw-done");
    if (t) AWC.set(k, t);
    // the answer is whole: the slot closes to what it holds (never taller than its size without your tap)
    const max = Number(w.dataset.lines) * AIW_LH;
    tx.style.minHeight = `${Math.min(max, Math.max(AIW_LH, tx.scrollHeight))}px`;
    w.classList.add("ct-aiw-fit");
    aiwFit(w);
  };
  if (AWC.has(k)) { aiwDraw(tx, AWC.get(k), 1e9); spdMark("box"); done(AWC.get(k)); return; }
  let tries = 0;
  const run = () => {
    w.classList.remove("ct-aiw-failed");
    tx.replaceChildren(...waitLines(sz.lines)); tx.classList.add("ct-aiw-wait");
    aiwAsk(w, tx, { q, r: topRes(6) }, done, () => {
      aiwFail(w, tx, () => { tries = 0; run(); });
      if (tries++ < 4) setTimeout(() => { if (w.isConnected && w.classList.contains("ct-aiw-failed") && searchId() === w._key) run(); }, 15000);
    });
  };
  w._key = searchId();
  run();
};
// Follow-up: your question and its answer under the main one (the box grows: your action), same results as context
const aiwFollow = (w, f) => {
  const box = w.closest(".ct-ans"), q = curQ(), tx = w.querySelector(".ct-aiw-text"), fu = w.querySelector(".ct-aiw-fu");
  if (!box || !f || !fu) return;
  const h = [...fu.querySelectorAll(".ct-aiw-turn")].map((x) => [x._q, x._a]).filter((x) => x[1]);
  const turn = mk("div", "ct-aiw-turn");
  turn._q = f;
  const a = mk("div", "ct-aiw-a ct-aiw-wait");
  a.append(...waitLines(2));
  turn.append(mk("div", "ct-aiw-q", f), a);
  fu.append(turn);
  w.classList.add("ct-aiw-open"); aiwFit(w);
  aiwAsk(w, a, { q, r: topRes(6), f, h, base: AWC.get(w._k) || (tx ? tx.textContent : "") }, (t) => { turn._a = t; }, () => { a.replaceChildren(mk("p", "ct-aiw-p ct-aiw-err", "Couldn't answer that yet. Ask again in a moment.")); });
};
document.addEventListener("submit", (e) => {
  const f = e.target && e.target.closest && e.target.closest(".ct-aiw-ask");
  if (!f) return;
  e.preventDefault();
  const inp = f.querySelector(".ct-aiw-in"), v = inp ? inp.value.trim() : "";
  if (!v) return;
  inp.value = "";
  aiwFollow(f.closest(".ct-aiw"), v);
});
document.addEventListener("click", (e) => {
  const t = e.target && e.target.closest ? e.target : null;
  const mo = t && t.closest(".ct-aiw-more");
  if (mo) { const w = mo.closest(".ct-aiw"); if (w) { w.classList.toggle("ct-aiw-open"); mo.textContent = w.classList.contains("ct-aiw-open") ? "Show less" : "Show more"; aiwFit(w); } return; }
  if (t && t.closest(".ct-aiw")) return; // the answer box's own taps (follow-up field, Load again) do nothing else
  const b = t && t.closest(".ct-snip-ai");
  if (b) { const box = b.closest(".ct-ans"); if (box) { box._tapped = true; setLines(box, 0); snipAI(box, !box.classList.contains("ct-snip-aion")); } return; }
  const cp = t && t.closest(".ct-tb-copy");
  if (cp) { e.preventDefault(); try { navigator.clipboard.writeText(cp.dataset.cmd || ""); } catch {} cp.textContent = "Copied"; setTimeout(() => { cp.textContent = "Copy"; }, 1500); return; }
  if (t && t.closest("a")) return;
  if (lpDone || swDone) { lpDone = swDone = false; return; }
  const fv = t && t.closest('#at-a-glance > .ct-ans:not(.ct-snip-aion) .ct-tb-f, #at-a-glance > .ct-ans:not(.ct-snip-aion) .ct-tb-ol > li');
  if (fv && fv.dataset.u && litUp(litUrls(fv.dataset.u))) return;
  if (fv && litUp(litFind(fv.matches("li") ? (fv.querySelector("b") || fv).textContent : (fv.querySelector("b") || {}).textContent, fv.matches("li")))) return;
  // v188: a tap anywhere on the card's text opens what didn't fit, in place (AI answer, facts, steps...); again closes
  const tx = t && t.closest(".ct-ans:not(.ct-snip-load) .ct-snip");
  if (tx && tx.closest(".ct-snip-more, .ct-snip-open")) { const box = tx.closest(".ct-ans"); box.classList.toggle("ct-snip-open"); snipFit(tx); }
});
const fitRO = typeof ResizeObserver === "function" ? new ResizeObserver((es) => es.forEach((e) => { e.target.querySelectorAll(".ct-fit").forEach(fitLine); e.target.querySelectorAll(".ct-snip").forEach(snipFit); })) : null;
// Where a card goes on the one scale (answer card, info panel): before the first shown result worth less, or null =
// on top (also without the AI, or before the results are on the page)
// A result's whole group: the result plus what hangs under it (its "N more from…" fold rows and the folded or hidden
// results behind them). Boxes placed "after a result" go after the group, never inside it.
const endOf = (el) => {
  let n = el;
  for (let x = n.nextElementSibling; x && (x.classList.contains("ct-fold") || x.classList.contains("ct-grouped") || x.classList.contains("result-item") && (x.hidden || x.style.display === "none")); x = x.nextElementSibling) n = x;
  return n;
};
const ansPass = () => {
  const g = document.getElementById("at-a-glance");
  if (!g) return;
  const key = searchId();
  if (ansFor !== key) {
    ansFor = key;
    let q = "", page = 1;
    try { const u = keyURL(key); q = (u.searchParams.get("q") || "").trim(); page = Number(u.searchParams.get("page") || 1); } catch {}
    ansVal = webTab && page <= 1 && SHOW.ans !== false ? CT.answer(q, Date.now(), { fx: FX }) : null;
    // a package named by its registry or install command: our card, not the plain link one ("express npm": only once
    // the registry has it, below)
    { const pq = webTab && page <= 1 && SHOW.ans !== false && CT.pkgQuery(q); if (pq && !pq.soft) ansVal = pkgVal(key, q) || ansVal; }
    { const fq = webTab && page <= 1 && SHOW.ans !== false && SHOW.flt && CT.fltQuery(q); if (fq && !fq.soft) ansVal = fltVal(key, q) || ansVal; }
    aiVal = webTab && page <= 1 && !ansVal && aiWanted(q);
    g.querySelectorAll(".ct-ans, .ct-ai").forEach((x) => x.remove());
    document.querySelectorAll("#results-list > .ct-ans").forEach((x) => x.remove());
  }
  // Network answers (endoflife.date...): only in the pass that draws the results, and only if already in hand;
  // later than that they're dropped for this page (the server keeps them for the next search)
  if (!ansVal && drawnFor !== key && document.querySelector("#results-list .result-item")) {
    let q = "";
    try { q = keyURL(key).searchParams.get("q") || ""; } catch {}
    const j = ready("eol", key), w = ready("wd", key), cm = ready("cmu", key);
    if (j && j.cycles) ansVal = CT.eolAnswer(CT.eolQuery(q), j.cycles);
    else if (w && w.d) ansVal = CT.wdAnswer(CT.wdQuery(q), w.d);
    else if (cm && cm.c) ansVal = CT.cmuAnswer(cmuQ(q), cm.c.course, cm.c.fces);
    else if (ready("dict", key)?.d) { const dq = CT.dictQuery(q); ansVal = CT.dictAnswer(ready("dict", key).d, dq ? dq.mode : "def"); }
    if (!ansVal && CT.pkgQuery(q)) { const a = pkgVal(key, q); if (a && a.ok) ansVal = a; }
    if (!ansVal && SHOW.flt && CT.fltQuery(q)) { const a = fltVal(key, q); if (a && (a.ok || !a.nf)) ansVal = a; }
    let rpg = 1;
    try { rpg = Number(keyURL(key).searchParams.get("page") || 1); } catch {}
    if (!ansVal && webTab && rpg <= 1 && SHOW.ans !== false && SHOW.kp !== false && recipeSearch(q)) ansVal = rcpFirst(key, q);
    if (!ansVal && !(j && j.cycles) && !(w && w.d) && !(cm && cm.c)) {
      // Round 5 weather (task 85): in hand -> the card; still coming -> its slot reserved now at its final size
      const wx = early.get("wx");
      if (wx && wx.key === key && wx.data === undefined) ansVal = { kind: "wx", wait: true, label: (() => { try { return JSON.parse(wx.sig).p; } catch { return ""; } })(), src: "Open-Meteo" };
      else if (wx && wx.key === key && wx.data && wx.data.w) ansVal = wxVal(wx.data.w);
      // Round 5 stock card (task 85): the same way (in hand -> the card; still coming -> its slot at its final size)
      const sk = early.get("stk");
      if (!ansVal && sk && sk.key === key && sk.data === undefined) ansVal = { kind: "stk", wait: true, label: (() => { try { return JSON.parse(sk.sig).p.replace(/^\$/, ""); } catch { return ""; } })(), src: "" };
      else if (!ansVal && sk && sk.key === key && sk.data && sk.data.s) ansVal = stkVal(sk.data.s, sk);
      // Task 69 iv: in hand -> the card; still coming and the results name a team (ctTeam) -> its spot, filled by spLate
      if (!ansVal) {
        const sp = ready("sports", key), e = early.get("sports"), tm = globalThis.__ctTEAMW?.get(q.trim().toLowerCase());
        if (sp && sp.g) { ansVal = CT.sportsAnswer(sp.g); if (ansVal && ansVal.live) livePoll(key, q); }
        else if (tm && e && e.key === key && e.data === undefined) ansVal = { kind: "sports", wait: true, label: tm };
      }
    }
    // Featured snippet (fact / how-to wording): a whole sentence from one of the first results now on the page,
    // drawn in this same pass. Not on page 2+, plain-list searches, or when an answer above came first.
    let pg = 1;
    try { pg = Number(keyURL(key).searchParams.get("page") || 1); } catch {}
    // A shaped answer picked by the needs call (steps, table...) is the richer answer for the spot: no snippet then
    const shapeNext = aiVal && !!CT.shapePick(ready("needs", key));
    // v187 ⚑ (the user: the quote "sucks", no quote fallback): no quoted sentence anywhere. Every Web search the
    // answers above don't cover gets the top box (one fixed size), opened on loading lines, then the at-a-glance facts
    // for the format that fits the search (glanceAsk); no facts -> the AI's answer; no AI -> this line.
    if (globalThis.CT_NOSNIP !== true && !ansVal && !shapeNext && SHOW.ans !== false && webTab && !TYPE_WORDS.test(q) && !shaped(q) && pg <= 1
      && !(aiVal && SHOW.kp !== false && prodEarly(key)) && !cmdShown(g))
      ansVal = { kind: "nosnip", label: "At a glance", value: "No quick answer in these results", detail: "" };
  }
  // An answer or snippet found in the results pass takes the AI spot (same pass, before paint: nothing moves)
  if (ansVal && aiVal) { aiVal = false; g.querySelectorAll(".ct-ai").forEach((x) => x.remove()); }
  aiPass(g, key);
  if (!ansVal || g.querySelector(".ct-ans") || document.querySelector("#results-list > .ct-ans")) return;
  const card = ansCard(ansVal);
  // Always the first thing under the tabs (v146 ⚑, the user: "snippet should be top result always, and if no
  // snippet then the AI summary"): it is the answer, so it never goes below a result by worth any more. It takes the
  // AI summary's spot (above), so the AI summary is on top only when there is no answer or snippet.
  g.style.display = ""; g.prepend(card);
  seen(card);
  card.querySelectorAll(".ct-fit").forEach(fitLine);
  card.querySelectorAll(".ct-snip").forEach(snipFit);
  if (fitRO) fitRO.observe(card);
  const was = snipAIWas(curQ().trim().toLowerCase());
  // v282 (task 42): no card = the AI answer at once, streamed (no glance facts first: model-filled cards were 1 in the
  // v278 sample, and waiting for them was most of the box's 3.7 s)
  if (ansVal.kind === "nosnip") { card._auto = true; snipAI(card, true); }
  else if (card.querySelector(".ct-snip-ai") && was === true) snipAI(card, true);
};
// At a glance (v186, the user: "a lot" of formats, "very compact ... all the extremely useful info ... at a glance"):
// the model's facts for this search (server /glance: the format that fits it, only facts the results state, numbers
// checked against them) take the snippet's card in place (same fixed size: nothing moves), the snippet's sentence
// after them while there's room. Not over Wikipedia / product facts (infoTop "ai").
const GLC = new Map();
// The label row says what the box is (the canvas's labels), so the format reads before its first line
const GL_LABEL = { answer: "Answer", steps: "Steps", vs: "Compared", recipe: "Recipe", word: "Meaning", software: "Software", best: "Most recommended", news: "Latest", contested: "Results disagree" };
const glLabel = (a) => (a.format === "steps" && !a.steps ? "Fix" : a.format === "place" && a.type ? a.type.charAt(0).toUpperCase() + a.type.slice(1) : GL_LABEL[a.format] || "At a glance");
// Task 49 (SNIPPETS Round 2 rule 8: a slot never loads forever): the box's loading lines end by a deadline, whatever
// the server does (its model calls can each wait up to 20-90 s). Past it: the same as no answer (the AI answer next,
// or no box at all; your tap says "unavailable"). A late answer still lands in the server's cache for the next load.
const SLOT_MS = globalThis.CT_SLOT_MS || 30000; // (a test sets CT_SLOT_MS)
const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), Math.max(0, ms)))]);
const snipWait = (box) => {
  const tx = box.querySelector(".ct-snip"), lab = box.querySelector(".ct-ans-l");
  if (!tx || !lab) return;
  box._dl = Date.now() + SLOT_MS;
  box.classList.add("ct-snip-load", "ct-gl-wait"); lab.textContent = "At a glance";
  setLines(box, slotLines());
  tx.classList.remove("ct-clamp"); tx.replaceChildren(...waitLines(slotLines()));
};
const glanceAsk = (key, card) => {
  const q = curQ(), k = q.trim().toLowerCase(), rs = topRes(6);
  const miss = () => { if (card && card.isConnected && card.classList.contains("ct-gl-wait")) { card.classList.remove("ct-gl-wait"); card._auto = true; snipAI(card, true); } };
  if (rs.length < 2) { miss(); return; }
  let p = GLC.get(k);
  if (!p) { p = bridge("glance", {}, JSON.stringify({ q, r: rs })).then((j) => (j && j.a && Array.isArray(j.a.facts) ? j.a : null), () => null); GLC.set(k, p); p.then((a) => { if (!a) GLC.delete(k); }); }
  // the facts get at most 20 s of the slot (ct-vision's own limit), so the AI answer still has time in it
  within(p, Math.min(20000, ((card && card._dl) || Date.now() + SLOT_MS) - Date.now())).then((a) => {
    if (searchId() !== key) return;
    if (!a) { miss(); return; }
    // v187: the model's own one-line summary, never a quoted sentence; no source line (like the Wikipedia card)
    // v188: drawn in the format the model picked (glanceParse checked every field against the results)
    const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : "");
    if (!infoTop({ name: a.name || q, what: cap(a.type), facts: a.facts || [], x: a.sum || "", link: "", label: glLabel(a), gl: a }, "ai")) miss();
  });
};
// Tap (or Enter) on an instant answer copies it; "Copied" shows in its label line for a moment (same line, no shift)
const ansCopy = (e) => {
  const box = e.target.closest && e.target.closest(".ct-ans[data-copy]");
  if (!box || e.target.closest("a, button, input, select, .ct-stk-chart")) return; // (a chip, the chart's crosshair or a converter's editors isn't a copy tap)
  if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
  e.preventDefault();
  const done = () => { box.classList.add("ct-copied"); clearTimeout(box._t); box._t = setTimeout(() => box.classList.remove("ct-copied"), 1500); };
  try { navigator.clipboard.writeText(box.dataset.copy).then(done, () => {}); } catch {}
};
document.addEventListener("click", ansCopy);
document.addEventListener("keydown", ansCopy);

// "Only reddit.com results ›": a search naming a site to filter by, where that site has few of the first results.
// Drawn above the results in the pass that draws them (never later); runs the site: search only when tapped.
let onlyKey = "";
const onlyPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (!webTab || !list || onlyKey === key || drawnFor === key) return;
  const rows = [...list.querySelectorAll(".result-item")].filter((x) => x.style.display !== "none");
  if (!rows.length) return;
  onlyKey = key;
  document.querySelectorAll(".ct-only").forEach((x) => x.remove());
  let page = 1;
  try { page = Number(keyURL(key).searchParams.get("page") || 1); } catch {}
  const q = curQ();
  if (page > 1) return;
  const d = CT.onlyLine(q, rows.map((x) => siteOf(rowHost(x))));
  if (!d) return;
  const a = mk("a", "ct-only", `Only ${d} results`);
  a.append(mk("span", "ct-chev", " ›"));
  const u = new URL(location.href);
  u.searchParams.set("q", CT.onlyQuery(q, d));
  u.searchParams.delete("page");
  a.href = u.pathname + u.search;
  const kpEl = [...list.children].find((x) => x.classList.contains("ct-kp"));
  if (kpEl) kpEl.after(a); else list.prepend(a);
};

