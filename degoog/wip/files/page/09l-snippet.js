// ----- page/09l-snippet.js: snippet formats (facts, info card, fit, more, fact taps, swipe) + the ✦ AI switch -----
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
  const ws = CT.txtWords;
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
  const g0 = g; // task 175: the picture card's quiet lines replace the what-it-is line, so it keeps every fact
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
  const spot = cur || kids.find((x) => x.classList.contains("ct-ai"));
  if (!spot && !tapped && drawnFor === searchId()) return false;
  let lines = 0;
  if (!tapped && spot && spot.dataset.seen) { const t = spot.querySelector(".ct-snip"); lines = Number(spot.dataset.lines) || (t && Math.round(t.clientHeight / 24)) || SLOT_LINES; }
  const a = { kind: "info", from: kind, label: g.label || (g.src && g.src.t ? `From ${g.src.t}` : "About"), name: g.name, what: g.what || "", facts: g.facts || [], x: g.x || "", link: g.link || "", gl: g.gl || null, pic: "", href: (g.src && g.src.u) || (g.act && g.act.u) || "", title: g.act && g.act.t ? `${g.act.t} ↗` : "", g };
  // task 175: the picture card for a kind whose pictures passed the probe, only in the pass that draws the results
  // (its room is there before paint; late data or a tap keeps today's card in the room already on screen)
  const pic = !tapped && drawnFor !== searchId() && CT.picOn(g.kind, g.pk) && snipAIWas(curQ().trim().toLowerCase()) !== true;
  const card = pic ? picCard({ ...g0, ...(g.svc ? { svc: g.svc } : {}) }, a) : ansCard(a);
  kids.forEach((x) => { if (x.classList.contains("ct-ans") || x.classList.contains("ct-ai")) x.remove(); });
  ansVal = a; aiVal = false;
  if (!pic) setLines(card, lines);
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
const moreWords = (t) => CT.txtWords(t).join(" ");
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
const litNorm = (t) => CT.txtFold(t).replace(/[^\p{L}\p{N}.%$€£]+/gu, " ").trim();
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
  return [...document.querySelectorAll("#results-list .result-item")].filter((r) => r.style.display !== "none" && !r.hidden && !r.closest("[hidden]") && want.has(litKey(resultUrl(r))));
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
  const row = document.querySelector(".ct-mean");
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
