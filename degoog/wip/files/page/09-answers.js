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
  facts.forEach((f) => { const k = String(f.k).trim(), v = glVal(f.v), c = mk("div", "ct-snip-s ct-tb-f"); c.append(mk("span", "ct-info-k", `${k.charAt(0).toUpperCase()}${k.slice(1)} `), mk("b", "", v)); c.title = `${k}: ${v}`; g.append(c); });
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
  tx.querySelectorAll(".ct-tb-qs").forEach((x) => x.remove()); // v212: spare-line questions are re-laid each fit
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
  if (!cut && !trunc && !over()) snipQs(tx, box);
};
// v212 (SNIPPETS 2026-12-06 picks, spare lines): whole lines the card leaves empty hold the next questions people ask
// (the People also ask list /qs already fetched for this search, best fit first); a tap answers it inside the card
// (qaOpen, same answer fetch as the PAA box) with a back arrow. Never on the AI answer, an opened card or an answer.
const QS_MAX = 3;
// v272 (⚑ 1796889660859 "not sure how helpful the question marks are": "What does X mean?" under the card for X): a question that only restates the search (no word of its own beyond the question frame) tells you
// nothing the card doesn't, so it never takes a line
const QS_FRAME = new Set("what whats does do did is are was were the a an of how who why when where which can could mean means meaning definition define to in it its this that".split(" "));
const qsEcho = (t, q0) => { const qw = new Set(String(q0 || "").toLowerCase().split(/[^\p{L}\p{N}]+/u)); return String(t || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !QS_FRAME.has(w) && !qw.has(w)).length === 0; };
const snipQs = (tx, box) => {
  if (!box || box.classList.contains("ct-snip-aion") || box.classList.contains("ct-snip-open") || box.dataset.qa || !["info", "nosnip"].includes(box.dataset.kind)) return;
  const j = ready("qs", searchId());
  if (!j || !Array.isArray(j.q) || !j.q.length) return;
  const lh = parseFloat(getComputedStyle(tx).lineHeight) || 24, top = tx.getBoundingClientRect().top;
  const used = Math.max(0, ...[...tx.children].filter((x) => !x.hidden && x.getClientRects().length).map((x) => x.getBoundingClientRect().bottom - top));
  const n = Math.min(QS_MAX, Math.floor(((parseFloat(getComputedStyle(tx).maxHeight) || tx.clientHeight) - used) / lh));
  if (n < 1) return;
  const q0 = curQ().trim().toLowerCase(), ix = j.q.map((t, i) => i).filter((i) => String(j.q[i]).trim().toLowerCase() !== q0);
  // v229 (DESIGN.md: "Why do skiers wear goggles?" under "wearing sports goggles uncomfy"): a question gets a line only
  // when it fits the search as well as a result must to stay unfolded (aiAbout, the same line results fold at); no
  // scores = no questions (a filler line on a guess is worse than a shorter box)
  if (!Array.isArray(j.s) || j.s.length !== j.q.length) return;
  for (let k = ix.length - 1; k >= 0; k--) if (typeof j.s[ix[k]] !== "number" || !aiAbout(j.s[ix[k]]) || qsEcho(j.q[ix[k]], q0)) ix.splice(k, 1);
  ix.sort((a, b) => (j.s[b] || 0) - (j.s[a] || 0));
  const wrap = mk("div", "ct-tb-qs");
  for (const i of ix.slice(0, n)) { const t = String(j.q[i]).trim(), b = mk("button", "ct-tb-q", t.charAt(0).toUpperCase() + t.slice(1)); b.type = "button"; b.dataset.q = t; wrap.append(b); }
  if (!wrap.children.length) return;
  tx.append(wrap);
  while (wrap.children.length && tx.scrollHeight > tx.clientHeight + 1) wrap.lastElementChild.remove();
  if (!wrap.children.length) wrap.remove();
};
// The question's answer in the card: "← question" (tap = back to the card), the answer passage, its page
const qaOpen = (box, text) => {
  const tx = box.querySelector(".ct-snip");
  if (!tx || !box._ans) return;
  box.dataset.qa = text;
  setLines(box, 0);
  const back = mk("button", "ct-snip-s ct-tb-back", `← ${text.charAt(0).toUpperCase()}${text.slice(1)}`); back.type = "button"; back.setAttribute("aria-label", `Back to the card (${text})`);
  tx.replaceChildren(back, ...waitLines(3));
  box.classList.add("ct-snip-load");
  qaGet(text).then((top) => {
    if (box.dataset.qa !== text) return;
    box.classList.remove("ct-snip-load");
    const kids = [back];
    if (!top) kids.push(mk("div", "ct-snip-s", "No page answers this one directly."));
    else {
      // the page first (one short line), then the answer, which keeps whatever lines are left ("…", a tap opens it)
      const a = mk("a", "ct-snip-s ct-tb-qsrc", cleanTitle(top.title || top.url, top.url)); a.href = top.url; a.rel = "noopener";
      kids.push(a, mk("div", "ct-snip-s ct-tb-sum ct-tb-qa", String(top.snippet || "").replace(/<[^>]+>/g, "").trim()));
    }
    tx.replaceChildren(...kids);
    snipFit(tx);
  });
};
const qaClose = (box) => { delete box.dataset.qa; box.classList.remove("ct-snip-load"); const tx = box.querySelector(".ct-snip"); if (tx && box._ans) { snipBody(tx, box._ans); snipFit(tx); } };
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
  delete box.dataset.qa; // v212: a question opened in the card closes with the switch
  box.classList.remove("ct-snip-open");
  b.setAttribute("aria-pressed", on ? "true" : "false");
  if (!on) {
    box.classList.remove("ct-snip-aion", "ct-snip-load"); snipAIKeep(q, false);
    lab.textContent = a.label; b.textContent = "✦ AI";
    snipBody(tx, a); snipFit(tx); return;
  }
  box.classList.add("ct-snip-aion", "ct-snip-load"); snipAIKeep(q, true);
  lab.textContent = "✦ AI summary"; b.textContent = a.kind === "nosnip" ? "Hide AI" : a.kind === "info" ? "Info" : "Snippet";
  tx.classList.remove("ct-clamp"); tx.replaceChildren(...waitLines(Number(box.dataset.lines) || slotLines()));
  let p = SUMC.get(q);
  if (!p) { p = bridge("sumai", {}, JSON.stringify({ q: curQ(), r: topRes(6) })).then((j) => (j && typeof j.a === "string" && j.a.trim() ? j.a.trim() : null), () => null); SUMC.set(q, p); p.then((t) => { if (!t) SUMC.delete(q); }); }
  // your tap: its own deadline; the box's own wait: what is left of the slot's (at least 5 s for the AI answer)
  const dl = !box._tapped && box._dl ? Math.max(Math.min(5000, SLOT_MS), box._dl - Date.now()) : SLOT_MS;
  within(p, dl).then((t) => {
    if (!box.classList.contains("ct-snip-aion")) return;
    box.classList.remove("ct-snip-load");
    // v222: nothing to show and you didn't ask = no box at all (never an empty one, never a "nothing here" line); a
    // card that had facts goes back to them
    if (!t && !box._tapped) {
      if (a.kind === "nosnip") { box.remove(); ansVal = null; aiVal = false; } else snipAI(box, false);
      spdMark("box"); // the slot's wait ended here
      return;
    }
    // No answer to your tap: why, in the same lines (no model set at all, or the model didn't answer)
    const why = AI_ON.model === false ? "AI not ready yet: its model is still loading (first start downloads it), or none is set." : "AI summary unavailable right now.";
    // v210: the box has no label row any more; AI text is marked by its own ✦ at the start
    const sp = mk("span", "ct-snip-s"); sp.append(mk("span", "ct-ai-star", "✦ "), t || why);
    tx.replaceChildren(sp);
    snipFit(tx);
    spdMark("box");
  });
};
document.addEventListener("click", (e) => {
  const t = e.target && e.target.closest ? e.target : null;
  const b = t && t.closest(".ct-snip-ai");
  if (b) { const box = b.closest(".ct-ans"); if (box) { box._tapped = true; setLines(box, 0); snipAI(box, !box.classList.contains("ct-snip-aion")); } return; }
  const cp = t && t.closest(".ct-tb-copy");
  if (cp) { e.preventDefault(); try { navigator.clipboard.writeText(cp.dataset.cmd || ""); } catch {} cp.textContent = "Copied"; setTimeout(() => { cp.textContent = "Copy"; }, 1500); return; }
  if (t && t.closest("a")) return;
  const qb = t && t.closest("#at-a-glance .ct-tb-q");
  if (qb) { const box = qb.closest(".ct-ans"); if (box) qaOpen(box, qb.dataset.q); return; }
  const bk = t && t.closest("#at-a-glance .ct-tb-back");
  if (bk) { const box = bk.closest(".ct-ans"); if (box) qaClose(box); return; }
  if (lpDone || swDone) { lpDone = swDone = false; return; }
  const fv = t && t.closest('#at-a-glance > .ct-ans:not(.ct-snip-aion) .ct-tb-f, #at-a-glance > .ct-ans:not(.ct-snip-aion) .ct-tb-ol > li');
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
  if (card.querySelector(".ct-snip-ai") && was === true) snipAI(card, true);
  else if (ansVal.kind === "nosnip") snipWait(card);
  if (ansVal.kind === "nosnip") glanceAsk(key, card);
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

