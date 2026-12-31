// ----- page/09c-card.js: the answer card's frame (ansCard) and its one-line facts (fitLine) -----
const ansCard = (a) => {
  const box = mk("div", "ct-ans");
  box.dataset.kind = a.kind; box.dataset.from = a.from || "";
  if (a.copy) { box.tabIndex = 0; box.setAttribute("role", "button"); box.dataset.copy = a.copy; box.setAttribute("aria-label", `${a.say || a.value || a.title || a.copy}. Copy`); }
  const label = mk("div", "ct-ans-label");
  label.append(mk("span", "ct-ans-l", a.src ? `${a.label} · ${a.src}` : a.label), mk("span", "ct-ans-copied", "Copied"));
  box.append(label);
  if (a.kind === "nosnip" || a.kind === "info") {
    // The sentence as the page wrote it, then the page itself (title link, like a result)
    // Same size as the AI summary's spot (v150 ⚑): three lines, filled with the sentences that follow on the same page;
    // snipFit hides the ones that don't fit whole (never cut mid-sentence by them). v161 ⚑: the whole card is one fixed
    // size in every case (label, three lines, one footer line: exactly the AI spot's 122 px), so the snippet, the
    // "random letters" note and its loading lines never move anything.
    const tx = mk("div", "ct-ans-text ct-snip");
    snipBody(tx, a);
    box.append(tx);
    // v187 ⚑ (the user: "i dont think we need a source at all ... like a wiki card"): no source footer.
    // Task 220 (Alex 2026-12-23, "yes i love d"): no switch to the AI any more; the facts box ends in "Ask a follow-up"
    // (factsAsk, page/09m) and the AI writes nothing for it until something is asked. A search with no card (nosnip)
    // is the AI answer box itself (aiwOn, its "✦ AI answer" heading).
    // task 85 (Round 5): Watch (film) service icons from the results sit at the top right too;
    // --ct-xw adds their width to the first line's float, so no line moves
    if (a.kind === "info" && a.g && a.g.svc && a.g.svc.length) {
      const verb = "Watch";
      for (const v of a.g.svc) { const l = mk("a", "ct-ans-svc"); l.href = v.u; l.rel = "noopener"; l.title = `${verb} on ${v.t}`; l.setAttribute("aria-label", `${verb} on ${v.t}`); const im = mk("img"); im.alt = ""; im.src = v.f; im.onerror = () => { im.remove(); l.textContent = v.t[0]; }; if (v.f) l.append(im); else l.textContent = v.t[0]; label.append(l); }
      box.style.setProperty("--ct-xw", `${a.g.svc.length * 30}px`);
    }
    if (a.kind === "info") box.append(factsAsk(a));
    box._ans = a;
  } else if (a.href) { const t = mk("a", "ct-ans-title", a.title); t.href = a.href; t.rel = "noopener"; box.append(t); }
  else if (a.kind === "wx") wxBody(box, label, a);
  else if (a.kind === "chance") chBody(box, label, a);
  else if (a.kind === "timer") tmBody(box, label, a);
  else if (a.kind === "stk") stkBody(box, label, a);
  else if (a.kind === "dict") dictBody(box, label, a);
  else if (a.kind === "recipes") rcpBody(box, a);
  else if (a.cv) cvBody(box, label, a);
  else if (a.kind !== "sports") {
    const v = mk("div", "ct-ans-value");
    if (a.swatch) { const sw = mk("span", "ct-ans-sw"); sw.style.background = a.swatch; v.append(sw); }
    if (typeof a.value === "string") ansLine(v, a.value, 14); else v.append(a.value);
    box.append(v);
  }
  if (a.detail && !a.cv && a.kind !== "sports" && a.kind !== "nosnip" && a.kind !== "timer") box.append(ansLine(mk("div", "ct-ans-detail"), a.detail, 30));
  if (a.cal && a.kind === "date") calBody(box, a.cal);
  // task 332: the food card's facts line (portion, per 100 g, the other nutrients, USDA's entry), whole items only;
  // task 337: the developer tools' facts the same way (a subnet's mask, hosts and kind never cut mid-word on a phone)
  if ((a.kind === "food" || a.kind === "cal" || a.kind === "pattern") && Array.isArray(a.parts) && a.parts.length) { const l = mk("div", "ct-ans-detail ct-fit ct-fit-drop"); a.parts.forEach((x) => l.append(mk("span", "ct-it", x))); box.append(l); }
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
// Task 351 (pictures of every box at 390 px): a line of text breaks between its items, never inside one. "Wednesday, June
// 9, 2027" broke at "June / 9" beside the date's calendar, "interest / 382,633.47" and "(2005– / 2013)" in a detail line.
// An item (cut after ", " " – " in a value, after " · " in a detail) up to `max` letters keeps its words on one line
// (a longer one wraps at its words, so nothing runs out of the box); a year range "1977–1982" is one word too.
// "× 10^−34" is written as a power (10⁻³⁴ drawn small and high), as on paper. The text itself is unchanged.
const ansLine = (el, s, max) => {
  const sup = (to, t) => { const ps = t.split(/10\^([−-]?\d+)/); ps.forEach((x, i) => { if (i % 2) to.append("10", mk("sup", "", x)); else if (x) to.append(x); }); };
  const items = s.split(max > 20 ? /(?<= ·) (?=\S)/ : /(?<=,|–) (?=\S)|(?<=\S) (?=– )/);
  items.forEach((x, i) => {
    if (i) el.append(" ");
    if (x.length <= max && /\s/.test(x)) { const n = mk("span", "ct-nw"); sup(n, x); el.append(n); return; }
    for (const [j, w] of x.split(/(\(?\d{3,4}–\d{2,4}\)?[,;.]?)/).entries()) { if (j % 2) el.append(mk("span", "ct-nw", w)); else if (w) sup(el, w); }
  });
  return el;
};
// One line, items never cut (re-measured when the width changes): people that don't fit fold into "+N"; mixed
// facts (units, hours, rating, prereq) that don't fit are dropped whole from the end, never a bare "+N"
const fitLine = (line) => {
  const its = [...line.querySelectorAll(".ct-it")], more = line.querySelector(".ct-plus");
  if (!its.length) return;
  its.forEach((x) => { x.hidden = false; });
  if (more) more.hidden = true;
  line.classList.remove("ct-fit-wrap");
  let hid = 0;
  while (line.scrollWidth > line.clientWidth + 1 && hid < its.length - 1) { its[its.length - 1 - hid].hidden = true; hid++; if (more) { more.hidden = false; more.textContent = `+${hid}`; } }
  // task 354: one item wider than the line wraps at its words, never cut
  if (line.scrollWidth > line.clientWidth + 1) line.classList.add("ct-fit-wrap");
};
// Task 324 (Alex approved: a small month calendar in the top box for date searches): the month of the answer's day,
// that day marked, the days from today to it tinted (when today is in those weeks), today ringed. Always 6 weeks (8 rows of 18 px = 6 lines of 24),
// so every date card is the same height whatever the month; drawn with the card, never redrawn. Floats right of
// the card's text (CSS .ct-has-cal), which wraps beside it on a phone.
const calBody = (box, c) => {
  const day = (t) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t || "")); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const d = day(c.d);
  if (!d) return;
  const f = day(c.from), lo = f && f < d ? f : d, hi = f && f > d ? f : d, today = new Date(), t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const cal = mk("div", "ct-cal");
  cal.setAttribute("role", "img");
  cal.setAttribute("aria-label", `Calendar, ${d.toLocaleDateString("en-US", { month: "long", year: "numeric" })}`);
  cal.append(mk("div", "ct-cal-h", d.toLocaleDateString("en-US", { month: "long", year: "numeric" })));
  const g = mk("div", "ct-cal-g");
  for (const w of ["S", "M", "T", "W", "T", "F", "S"]) g.append(mk("span", "ct-cal-wd", w));
  const x = new Date(d.getFullYear(), d.getMonth(), 1 - new Date(d.getFullYear(), d.getMonth(), 1).getDay());
  // the span is tinted only when it starts in these 6 weeks: a day months away is just its day (no month-wide wash)
  const span = f && f >= x && f < new Date(x.getFullYear(), x.getMonth(), x.getDate() + 42);
  for (let i = 0; i < 42; i++, x.setDate(x.getDate() + 1)) {
    const el = mk("span", "ct-cal-d", String(x.getDate())), v = x.getTime();
    if (x.getMonth() !== d.getMonth()) el.classList.add("ct-cal-o");
    if (span && v >= lo.getTime() && v <= hi.getTime()) el.classList.add("ct-cal-in");
    if (v === d.getTime()) el.classList.add("ct-cal-on");
    if (v === t0.getTime()) el.classList.add("ct-cal-now");
    g.append(el);
  }
  cal.append(g);
  box.classList.add("ct-has-cal");
  box.prepend(cal);
};
