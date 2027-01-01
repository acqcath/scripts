// ----- page/09n-place.js: where the card goes (ansPass), the slot deadline, tap to copy -----
// a card's rows are fitted after the browser lays it out, before paint (fitting in the pass forced a layout mid-pass)
const fitAll = (el) => { el.querySelectorAll(".ct-fit").forEach(fitLine); el.querySelectorAll(".ct-snip").forEach(snipFit); };
const fitRO = typeof ResizeObserver === "function" ? new ResizeObserver((es) => es.forEach((e) => fitAll(e.target))) : null, fitOn = (el) => (fitRO ? fitRO.observe(el) : fitAll(el));
// Where a card goes on the one scale (answer card, info panel): before the first shown result worth less, or null =
// on top (also without the AI, or before the results are on the page)
// A result's whole group: the result plus what hangs under it (its "N more from…" fold rows and the folded or hidden
// results behind them). Boxes placed "after a result" go after the group, never inside it.
const endOf = (el) => {
  let n = el;
  for (let x = n.nextElementSibling; x && (x.classList.contains("ct-fold") || x.classList.contains("ct-grouped") || x.classList.contains("result-item") && (x.hidden || x.style.display === "none")); x = x.nextElementSibling) n = x;
  return n;
};
// task 368 (SPEC.md The AI answer): the AI box only when the gate said yes by the time the results are drawn; no, or not
// known yet = no box, and none comes later (this pass runs once per search with the results)
const aiGate = (key) => ready("aiwg", key) === 1;
const ansPass = () => {
  const g = document.getElementById("at-a-glance");
  if (!g) return;
  const key = searchId(), page = pageOf(key);
  if (ansFor !== key) {
    ansFor = key;
    let q = "";
    try { q = (keyURL(key).searchParams.get("q") || "").trim(); } catch {}
    ansVal = webTab && page <= 1 && SHOW.ans !== false ? CT.answer(q, Date.now(), { fx: FX }) : null;
    // a card that is not worth the box (CT.cardUseful) is never drawn: the AI answer has it, before paint
    if (ansVal && CT.cardUseful(ansVal, q, { off: liveOff })) ansVal = null;
    aiVal = webTab && page <= 1 && !ansVal && aiWanted(q) && aiGate(key); // reserved at first paint only when the gate is known
    g.querySelectorAll(".ct-ans, .ct-ai").forEach((x) => x.remove());
    document.querySelectorAll("#results-list > .ct-ans").forEach((x) => x.remove());
  }
  // Network answers (endoflife.date...): only in the pass that draws the results, and only if already in hand;
  // later than that they're dropped for this page (the server keeps them for the next search)
  if (!ansVal && drawnFor !== key && document.querySelector("#results-list .result-item")) {
    let q = "";
    try { q = keyURL(key).searchParams.get("q") || ""; } catch {}
    const j = ready("eol", key), w = ready("wd", key), cm = ready("cmu", key), fd = ready("food", key);
    // food calories and nutrients, only when USDA had the exact food by the time the results draw (none = no box)
    const fa = fd && fd.f && webTab && page <= 1 && SHOW.ans !== false ? CT.foodAnswer(CT.foodQuery(q), fd) : null;
    // sun, moon, eclipses, public holidays, on this day: the same way (source down or nothing found = no box)
    const cd = !fa && webTab && page <= 1 && SHOW.ans !== false ? ready("cal", key) : null, ca = cd && cd.c ? CT.calAnswer(CT.calQuery(q), cd.c) : null;
    // a physical constant, the same way (NIST down = no box)
    const cs = !fa && !ca && webTab && page <= 1 && SHOW.ans !== false ? ready("cst", key) : null, csa = cs && cs.c ? CT.cstAnswer(CT.cstQuery(q), cs.c) : null;
    if (fa) ansVal = fa;
    else if (ca) ansVal = ca;
    else if (csa) ansVal = csa;
    else if (j && j.cycles) ansVal = CT.eolAnswer(CT.eolQuery(q), j.cycles);
    else if (w && w.d) ansVal = CT.wdAnswer(CT.wdQuery(q), w.d);
    else if (cm && cm.c) ansVal = CT.cmuAnswer(cmuQ(q), cm.c.course, cm.c.fces);
    else if (ready("dict", key)?.d) { const dq = CT.dictQuery(q); ansVal = CT.dictAnswer(ready("dict", key).d, dq ? dq.mode : "def"); }
    if (!ansVal && webTab && page <= 1 && SHOW.ans !== false && SHOW.kp !== false && recipeSearch(q)) ansVal = rcpFirst(key, q);
    if (!ansVal && !(j && j.cycles) && !(w && w.d) && !(cm && cm.c)) {
      // Round 5 weather: in hand -> the card; still coming -> its slot reserved now at its final size
      const wx = early.get("wx");
      if (wx && wx.key === key && wx.data === undefined) ansVal = { kind: "wx", wait: true, label: (() => { try { return JSON.parse(wx.sig).p; } catch { return ""; } })(), src: "Open-Meteo" };
      else if (wx && wx.key === key && wx.data && wx.data.w) ansVal = wxVal(wx.data.w);
      // Round 5 stock card: the same way (in hand -> the card; still coming -> its slot at its final size)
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
    if (ansVal && CT.cardUseful(ansVal, q, { off: liveOff })) ansVal = null; // same gate for the cards with data
    // (the user: the quote "sucks", no quote fallback): no quoted sentence anywhere. Every Web search the
    // answers above don't cover gets the top box (one fixed size), opened on loading lines, then the at-a-glance facts
    // for the format that fits the search (gone v349); no facts -> the AI's answer; no AI -> this line.
    if (!ansVal && SHOW.ans !== false && webTab && !TYPE_WORDS.test(q) && !shaped(q) && page <= 1
      && !(aiVal && SHOW.kp !== false && prodEarly(key)) && !cmdShown(g) && aiGate(key))
      ansVal = { kind: "nosnip", label: "At a glance", value: "No quick answer in these results", detail: "" };
    // task 368: no card and the gate said yes by now: the AI spot is drawn in this pass, with the results
    if (!ansVal && !aiVal && webTab && page <= 1 && aiWanted(q) && aiGate(key)) aiVal = true;
  }
  // An answer or snippet found in the results pass takes the AI spot (same pass, before paint: nothing moves)
  if (ansVal && aiVal) { aiVal = false; g.querySelectorAll(".ct-ai").forEach((x) => x.remove()); }
  aiPass(g, key);
  if (!ansVal || g.querySelector(".ct-ans") || document.querySelector("#results-list > .ct-ans")) return;
  // the next search is loading (its address may still be the old one): the finished search's box is over with it
  if (drawnFor === key && document.querySelector("#results-list > :is(.skeleton-results:not(.skeleton-results--more), .skeleton-image-grid)")) return;
  const had = BOXES.has(ansVal), card = boxFor(ansVal);
  // Always the first thing under the tabs (the user: "snippet should be top result always, and if no
  // snippet then the AI summary"): it is the answer, so it never goes below a result by worth any more. It takes the
  // AI summary's spot (above), so the AI summary is on top only when there is no answer or snippet.
  g.style.display = ""; g.prepend(card);
  seen(card);
  fitOn(card);
  // no card = the AI answer at once, streamed (no glance facts first: model-filled cards were 1 in the
  // v278 sample, and waiting for them was most of the box's 3.7 s)
  // a facts box never turns into the AI answer (its follow-up field asks under the facts)
  if (ansVal.kind === "nosnip" && !had) { card._auto = true; aiOpen(card); }
};
// (SPEC.md AI answer: a slot never loads forever): the box's loading lines end by a deadline, whatever
// the server does (its model calls can each wait up to 20-90 s). Past it: the same as no answer (the AI answer next,
// or no box at all; your tap says "unavailable"). A late answer still lands in the server's cache for the next load.
const SLOT_MS = globalThis.CT_SLOT_MS || 30000; // (a test sets CT_SLOT_MS)
const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), Math.max(0, ms)))]);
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
