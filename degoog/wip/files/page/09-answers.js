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
const AIS = { key: "", got: false, fail: false, open: false, t: 0, shape: undefined, asked: false };
const aiBox = () => {
  const box = mk("div", "ct-ai");
  const label = mk("div", "ct-ai-label");
  label.append(mk("span", "ct-ai-star", "✦"), " AI summary");
  const text = mk("div", "ct-ai-text");
  for (let i = 0; i < 3; i++) text.append(mk("span", "ct-ai-line"));
  text.append(mk("div", "ct-ai-err", "AI summary unavailable"));
  const more = mk("button", "ct-ai-more", "⌄");
  more.type = "button";
  more.setAttribute("aria-label", "Show the whole AI summary");
  box.append(label, text, more);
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
};
// No AI summary (failed or never came): the best sentence from the first results fills the same 3 lines instead of
// "AI summary unavailable" (same size, so nothing moves); the label names its page. Only that message when none fits.
const aiFb = (box) => {
  if (box.dataset.ctFb) return;
  box.dataset.ctFb = "1";
  let f = null;
  try {
    const q = curQ(), rs = [...document.querySelectorAll("#results-list .result-item")].filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped")).slice(0, 6).map(info).filter(Boolean);
    f = CT.featuredSnippetAI(q, rs) || CT.featuredSnippet(q, rs);
  } catch {}
  if (!f || !f.text) return;
  const lab = box.querySelector(".ct-ai-label"), err = box.querySelector(".ct-ai-err");
  if (!lab || !err) return;
  const l = mk("a", "", f.h); l.href = f.href; l.rel = "noopener";
  lab.replaceChildren("From ", l);
  err.textContent = f.text;
  box.classList.add("ct-ai-fb");
};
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

// ===== Contested check (M4): question-style searches only (needs call). ai-summary's model reads the top results;
// only when credible ones actually disagree, a both-sides panel goes in below the fold (never above what you see),
// waiting for a result below the screen if none is there yet. =====
const SD = { key: "", asked: false, d: null, done: false };
const sidesPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (SD.key !== key) { Object.assign(SD, { key, asked: false, d: null, done: false }); document.querySelectorAll(".ct-sides").forEach((x) => x.remove()); }
  if (!webTab || SD.done || !list || shaped()) return;
  if (!SD.asked) {
    const nd = ready("needs", key);
    if (nd === undefined || !list.querySelector(".result-item")) return;
    SD.asked = true;
    let pg = 1; try { pg = Number(keyURL(key).searchParams.get("page") || 1); } catch {}
    if (!nd || pg > 1 || !CT.questionStyle(nd)) { SD.done = true; return; }
    const rs = topRes(8);
    SD.rs = rs;
    bridge("sides", {}, JSON.stringify({ q: curQ(), r: rs })).then((j) => { if (SD.key !== key) return; SD.d = j && j.d; if (!SD.d || !SD.d.split) SD.done = true; else safe("sides", sidesPass); }, () => { SD.done = true; });
    return;
  }
  if (!SD.d) return;
  const v = [...list.querySelectorAll(".result-item")].filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped"));
  const below = v.find((el) => el.getBoundingClientRect().top >= innerHeight);
  if (!below) return; // wait for endless scroll to put a result below the screen
  SD.done = true;
  const s = section("ct-sides", "Sources disagree");
  const cols = mk("div", "ct-sides-cols");
  for (const side of [SD.d.a, SD.d.b]) {
    const c = mk("div", "ct-sides-c");
    c.append(mk("div", "ct-sides-claim", side.claim));
    const p = mk("div", "ct-sh-src");
    side.src.map((i) => SD.rs[i]).filter(Boolean).forEach((r, i) => { if (i) p.append(" · "); const l = mk("a", "", r.h); l.href = r.u; l.rel = "noopener"; p.append(l); });
    c.append(p);
    cols.append(c);
  }
  s.append(cols);
  below.before(s);
};
addEventListener("scroll", () => { if (SD.d && !SD.done) safe("sides", sidesPass); }, { passive: true });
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
  box.dataset.kind = a.kind;
  if (a.copy) { box.tabIndex = 0; box.setAttribute("role", "button"); box.dataset.copy = a.copy; box.setAttribute("aria-label", `${a.value || a.title || a.copy}. Copy`); }
  const label = mk("div", "ct-ans-label");
  label.append(mk("span", "ct-ans-l", a.src ? `${a.label} · ${a.src}` : a.label), mk("span", "ct-ans-copied", "Copied"));
  box.append(label);
  if (a.kind === "snippet" || a.kind === "nosnip" || a.kind === "info") {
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
    { const k = mk("button", "ct-snip-ai", "✦ AI"); k.type = "button"; k.setAttribute("aria-pressed", "false"); label.append(k); }
    box._ans = a;
  } else if (a.href) { const t = mk("a", "ct-ans-title", a.title); t.href = a.href; t.rel = "noopener"; box.append(t); }
  else if (a.kind !== "sports") {
    const v = mk("div", "ct-ans-value");
    if (a.swatch) { const sw = mk("span", "ct-ans-sw"); sw.style.background = a.swatch; v.append(sw); }
    v.append(a.value);
    box.append(v);
  }
  if (a.detail && a.kind !== "sports" && a.kind !== "nosnip") box.append(mk("div", "ct-ans-detail", a.detail));
  if (a.kind === "sports") {
    // Label line: "NFL · Final" or "NFL · ● Live · Q3 4:12" (pulsing red dot); then logos, teams and scores
    const l = box.querySelector(".ct-ans-l");
    l.textContent = `${a.label} · `;
    if (a.live) l.append(mk("span", "ct-live-dot"), "Live · ");
    l.append(mk("span", "ct-sp-status", a.status));
    const row = mk("div", "ct-sp");
    a.teams.forEach((t, i) => {
      const side = mk("span", `ct-sp-team${t.winner ? " ct-win" : ""}`);
      const logo = mk("span", "ct-sp-logo");
      if (t.logo) { const im = new Image(); im.alt = ""; im.decoding = "async"; im.onload = () => im.classList.add("ct-on"); im.src = t.logo; logo.append(im); }
      side.append(logo, mk("span", "ct-sp-abbr", t.abbr));
      if (a.showScore) side.append(mk("span", "ct-sp-score", t.score));
      if (i === 0) side.classList.add("ct-sp-away");
      row.append(side);
      if (i === 0) row.append(mk("span", "ct-sp-dash", a.showScore ? "–" : "at"));
    });
    box.append(row);
    if (a.detail) box.append(mk("div", "ct-ans-detail", a.detail));
  }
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
    box.querySelectorAll(".ct-sp-score").forEach((el, i) => { el.textContent = a.teams[i].score; });
    box.querySelectorAll(".ct-sp-team").forEach((el, i) => el.classList.toggle("ct-win", !!a.teams[i].winner));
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
// The card's own text: the quoted sentences (snippet), the plain check's line (nosnip), or what's known about the
// thing searched (info, v172 ⚑: Wikipedia / song / product / repo facts in the same fixed-size box): its name and
// kind, its facts in one line, then the summary, each dropped whole by snipFit when it doesn't fit
const snipBody = (tx, a) => {
  tx.replaceChildren();
  if (a.kind === "info") {
    const head = mk("span", "ct-snip-s ct-info-h");
    const n = mk(a.link ? "a" : "b", "ct-info-n", a.name);
    if (a.link) { n.href = a.link; n.rel = "noopener"; }
    head.append(n);
    if (a.what) head.append(` · ${a.what}`);
    tx.append(head);
    // v186: each fact its own piece (key muted, value bold) so snipFit drops whole facts from the end, never one cut
    (a.facts || []).slice(0, 8).forEach((f) => { const sp = mk("span", "ct-snip-s ct-info-f"); sp.append("· ", mk("span", "ct-info-k", `${f.k} `), mk("b", "", f.v)); tx.append(sp); });
    if (a.x) tx.append(mk("span", "ct-snip-s", ` · ${a.x.split(/(?<=[.!?])\s+/).slice(0, 3).join(" ")}`));
    return;
  }
  // v184: the search's words (and, for how much/many/when, the answer's number or date) in bold (CT.snipMarks)
  const q = a.kind === "snippet" ? curQ() : "";
  [a.text || `${a.value}. ${a.detail || ""}`.trim(), ...(a.more || [])].forEach((x, i) => { if (i) tx.append(" "); const sp = mk("span", "ct-snip-s");
    for (const [t, b] of CT.snipMarks(q, x)) sp.append(b ? mk("b", "", t) : t); tx.append(sp); });
};
// A glance card's data as the top box (page/10 kpPass / productPass): it takes the snippet's place, or the AI spot's,
// in place (same size, so nothing moves even when product data lands after paint). An answer that isn't a snippet
// (math, units, a score...) keeps the spot: false, and the caller draws the card in the list as before.
const infoTop = (g, kind) => {
  const top = document.getElementById("at-a-glance");
  if (!top || !g || !g.name) return false;
  const kids = [...top.children], cur = kids.find((x) => x.classList.contains("ct-ans"));
  if (cur && !["snippet", "nosnip", "info"].includes(cur.dataset.kind)) return false;
  // the AI's at-a-glance facts never replace Wikipedia / product / repo facts (those are checked data)
  if (kind === "ai" && cur && cur.dataset.kind === "info") return false;
  const a = { kind: "info", from: kind, label: g.label || (g.src && g.src.t ? `From ${g.src.t}` : "About"), name: g.name, what: g.what || "", facts: g.facts || [], x: g.x || "", link: g.link || "", href: (g.src && g.src.u) || (g.act && g.act.u) || "", title: g.act && g.act.t ? `${g.act.t} ↗` : "", g };
  const card = ansCard(a);
  kids.forEach((x) => { if (x.classList.contains("ct-ans") || x.classList.contains("ct-ai")) x.remove(); });
  ansVal = a; aiVal = false;
  top.style.display = ""; top.prepend(card);
  card.querySelectorAll(".ct-snip").forEach(snipFit);
  if (fitRO) fitRO.observe(card);
  if (snipAIWas(curQ().trim().toLowerCase()) === true) snipAI(card, true);
  return true;
};
const snipFit = (tx) => {
  const ss = [...tx.querySelectorAll(".ct-snip-s")];
  tx.classList.remove("ct-clamp");
  ss.forEach((x) => { x.hidden = false; });
  for (let k = ss.length - 1; k > 0 && tx.scrollHeight > tx.clientHeight + 1; k--) ss[k].hidden = true;
  if (tx.scrollHeight > tx.clientHeight + 1) tx.classList.add("ct-clamp"); // one long sentence: "…" at the end of line 3
};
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
  box.classList.remove("ct-snip-open");
  b.setAttribute("aria-pressed", on ? "true" : "false");
  if (!on) {
    box.classList.remove("ct-snip-aion", "ct-snip-load"); snipAIKeep(q, false);
    lab.textContent = a.label; b.textContent = "✦ AI";
    snipBody(tx, a); snipFit(tx); return;
  }
  box.classList.add("ct-snip-aion", "ct-snip-load"); snipAIKeep(q, true);
  lab.textContent = "✦ AI summary"; b.textContent = a.kind === "nosnip" ? "Hide AI" : a.kind === "info" ? "Info" : "Snippet";
  tx.classList.remove("ct-clamp"); tx.replaceChildren(...[0, 1, 2, 3, 4].map(() => mk("span", "ct-ai-line")));
  let p = SUMC.get(q);
  if (!p) { p = bridge("sumai", {}, JSON.stringify({ q: curQ(), r: topRes(6) })).then((j) => (j && typeof j.a === "string" && j.a.trim() ? j.a.trim() : null), () => null); SUMC.set(q, p); p.then((t) => { if (!t) SUMC.delete(q); }); }
  p.then((t) => {
    if (!box.classList.contains("ct-snip-aion")) return;
    box.classList.remove("ct-snip-load");
    // No answer: why, in the same lines (no model set at all, or the model didn't answer)
    // v187: a snippet search whose AI can't answer falls back to the page's own sentences (the quote is last resort)
    if (!t && a.kind === "snippet" && box._auto) { box._auto = false; snipAI(box, false); return; }
    const why = AI_ON.model === false ? "AI not ready yet: its model is still loading (first start downloads it), or none is set." : "AI summary unavailable right now.";
    tx.replaceChildren(mk("span", "ct-snip-s", t || why));
    snipFit(tx);
  });
};
document.addEventListener("click", (e) => {
  const t = e.target && e.target.closest ? e.target : null;
  const b = t && t.closest(".ct-snip-ai");
  if (b) { const box = b.closest(".ct-ans"); if (box) snipAI(box, !box.classList.contains("ct-snip-aion")); return; }
  const tx = t && t.closest(".ct-ans.ct-snip-aion:not(.ct-snip-load) .ct-snip");
  if (tx && (tx.classList.contains("ct-clamp") || tx.closest(".ct-snip-open"))) { const box = tx.closest(".ct-ans"); box.classList.toggle("ct-snip-open"); snipFit(tx); }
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
// The snippet shown for a search stays that search's snippet (v155 ⚑, the user: "that better persist no matter what"):
// any later pick for the same words (back/forward, a reload, a redraw, AI verdicts lost meanwhile) shows the same
// sentence while its page is still among the results. This tab only (sessionStorage), last 100 searches.
const SNIP_KEY = "ct-snip";
const snipMem = (q, v) => {
  const k = String(q || "").trim().toLowerCase();
  let m = {}; try { m = JSON.parse(sessionStorage.getItem(SNIP_KEY) || "{}") || {}; } catch {}
  if (v === undefined) return m[k];
  delete m[k]; m[k] = v;
  const ks = Object.keys(m); for (const x of ks.slice(0, Math.max(0, ks.length - 100))) delete m[x];
  try { sessionStorage.setItem(SNIP_KEY, JSON.stringify(m)); } catch {}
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
    else { const sp = ready("sports", key); if (sp && sp.g) { ansVal = CT.sportsAnswer(sp.g); if (ansVal && ansVal.live) livePoll(key, q); } }
    // Featured snippet (fact / how-to wording): a whole sentence from one of the first results now on the page,
    // drawn in this same pass. Not on page 2+, plain-list searches, or when an answer above came first.
    let pg = 1;
    try { pg = Number(keyURL(key).searchParams.get("page") || 1); } catch {}
    // A shaped answer picked by the needs call (steps, table...) is the richer answer for the spot: no snippet then
    const shapeNext = aiVal && !!CT.shapePick(ready("needs", key));
    if (globalThis.CT_NOSNIP !== true && !ansVal && !shapeNext && SHOW.ans !== false && webTab && !TYPE_WORDS.test(q) && !shaped(q) && pg <= 1) {
      const rs = [...document.querySelectorAll("#results-list .result-item")].filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped")).map(info).filter((r) => r && !CT.storePage(r)).slice(0, 6);
      // M2b: this search says the same as the one before it in this tab, in other words: that search's snippet missed,
      // so its page isn't the snippet again (the same words again keep theirs: v155)
      const pq = tabPrev(q)[0], miss = pq && CT.sameMeaning(q, pq) && (snipMem(pq) || {}).href;
      if (miss) for (let i = rs.length - 1; i >= 0; i--) if (aiKey(rs[i].href || "") === aiKey(miss)) rs.splice(i, 1);
      const kept = snipMem(q), urls = new Set([...document.querySelectorAll("#results-list .result-item a.result-title")].map((a) => aiKey(a.href)));
      // v161 ⚑ ("there should always be a snippet for any search"): after the fact / question pickers, the last resort
      // for any wording (CT.leadSnippet), so the spot is never empty while the results have a sentence about the search
      const f = (kept && kept.href && urls.has(aiKey(kept.href)) && !CT.storePage(kept) ? kept : null) || CT.featuredSnippetAI(q, rs) || (rs.some((r) => r.best) ? null : CT.featuredSnippet(q, rs)) || CT.leadSnippet(q, rs);
      // When the product/repo card's data came with these results and the search isn't a question, the AI summary
      // answers in the spot instead (v149 ⚑ "yamaha dbr10": a store's sales sentence held the top spot); with the AI
      // summary off the snippet stays (something is always there, v161)
      if (f && !(aiVal && SHOW.kp !== false && !CT.snipQuery(q) && prodEarly(key))) { ansVal = { ...f, label: `From ${f.h}` }; snipMem(q, { kind: "snippet", text: f.text, more: f.more || [], href: f.href, title: f.title, h: f.h }); }
      // Nothing to quote (v165 ⚑ "if there's nothing then it should be ai"): the same fixed-size card, opened on the
      // AI's answer from the results; "Hide AI" shows this line. No gibberish check (v180 ⚑: it was ruining results)
      else if (!f) ansVal = { kind: "nosnip", label: "No snippet", value: "No sentence in these results is about the search", detail: "" };
    }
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
  card.querySelectorAll(".ct-fit").forEach(fitLine);
  card.querySelectorAll(".ct-snip").forEach(snipFit);
  if (fitRO) fitRO.observe(card);
  const was = snipAIWas(curQ().trim().toLowerCase());
  if (card.querySelector(".ct-snip-ai") && (was === true || (was === undefined && ansVal.kind === "nosnip"))) snipAI(card, true);
  // v187 ⚑ (the quote "sucks"): a snippet search opens on the at-a-glance facts, loading lines until they land; no
  // facts -> the AI's answer; no AI either -> the quote (snipAI's fallback). The user's own Snippet tap still shows it.
  else if (ansVal.kind === "snippet" && was === undefined) snipWait(card);
  if (ansVal.kind === "snippet" || ansVal.kind === "nosnip") glanceAsk(key, ansVal, card);
};
// At a glance (v186, the user: "a lot" of formats, "very compact ... all the extremely useful info ... at a glance"):
// the model's facts for this search (server /glance: the format that fits it, only facts the results state, numbers
// checked against them) take the snippet's card in place (same fixed size: nothing moves), the snippet's sentence
// after them while there's room. Not over Wikipedia / product facts (infoTop "ai").
const GLC = new Map();
const snipWait = (box) => {
  const tx = box.querySelector(".ct-snip"), lab = box.querySelector(".ct-ans-l");
  if (!tx || !lab) return;
  box.classList.add("ct-snip-load", "ct-gl-wait"); lab.textContent = "At a glance";
  tx.classList.remove("ct-clamp"); tx.replaceChildren(...[0, 1, 2, 3, 4].map(() => mk("span", "ct-ai-line")));
};
const glanceAsk = (key, snip, card) => {
  const q = curQ(), k = q.trim().toLowerCase(), rs = topRes(6);
  const miss = () => { if (card && card.isConnected && card.classList.contains("ct-gl-wait")) { card.classList.remove("ct-gl-wait"); card._auto = true; snipAI(card, true); } };
  if (rs.length < 2) { miss(); return; }
  let p = GLC.get(k);
  if (!p) { p = bridge("glance", {}, JSON.stringify({ q, r: rs })).then((j) => (j && j.a && Array.isArray(j.a.facts) && j.a.facts.length >= 2 ? j.a : null), () => null); GLC.set(k, p); p.then((a) => { if (!a) GLC.delete(k); }); }
  p.then((a) => {
    if (searchId() !== key) return;
    if (!a) { miss(); return; }
    // v187: the model's own one-line summary, never a quoted sentence; no source line (like the Wikipedia card)
    if (!infoTop({ name: a.name || q, what: a.type ? a.type.charAt(0).toUpperCase() + a.type.slice(1) : "", facts: a.facts, x: a.sum || "", link: "", label: "At a glance" }, "ai")) miss();
  });
};
// Tap (or Enter) on an instant answer copies it; "Copied" shows in its label line for a moment (same line, no shift)
const ansCopy = (e) => {
  const box = e.target.closest && e.target.closest(".ct-ans[data-copy]");
  if (!box || e.target.closest("a")) return;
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

