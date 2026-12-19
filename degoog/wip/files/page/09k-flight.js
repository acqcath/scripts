// ----- page/09k-flight.js: flight card -----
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
