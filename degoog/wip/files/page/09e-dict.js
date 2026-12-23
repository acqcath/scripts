// ----- page/09e-dict.js: dictionary card + its sound button -----
// ===== Dictionary card (Round 5 5.1.9, task 85; SPEC.md Category cards 9: only when the search asks about the word) =====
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
const DICTAU = new Map();
onClick(".ct-dict-mo, .ct-dict-play", (e, b) => {
  const box = b.closest(".ct-ans[data-kind=dict]");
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
