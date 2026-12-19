// ----- page/09c-card.js: the answer card's frame (ansCard) and its one-line facts (fitLine) -----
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
  else if (a.kind === "chance") chBody(box, label, a);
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
