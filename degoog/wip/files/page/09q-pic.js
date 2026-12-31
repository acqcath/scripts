// ===== the facts card (task 221; its picture card was cut in task 348) =====
const picRes = () => [...document.querySelectorAll("#results-list .result-item")].filter((el) => el.style.display !== "none").slice(0, 20).map((el) => { const t = el.querySelector("a.result-title"); return { url: (t && t.href) || "", title: (t && t.textContent) || "" }; });
// ===== task 221 (SPEC.md The card, Alex 2026-12-24 "go"): one look for every facts box, its facts always showing =====
// Every wiki kind but film/show/album (CT.factKind): the picture card's top (the picture only when the kind passed the
// probe and the card has one; otherwise the same markup without it), then up to 4 facts in one aligned list whose label
// column is as wide as its widest label. Nothing opens on a tap of the box: no sheet, no second quiet line.
// A fact keeps the text card's taps (its result lights up, long-press = copy: page/09l, page/09m).
const factCard = (g, a, res = picRes()) => {
  const box = mk("div", "ct-ans ct-pc ct-fc ct-pc-sq");
  box.dataset.kind = "info"; box.dataset.from = a.from || ""; box.dataset.fc = CT.factKind(g);
  const main = mk("div", "ct-pc-main");
  const body = mk("div", "ct-pc-body");
  const name = mk(g.link ? "a" : "div", "ct-pc-name", g.name);
  if (g.link) { name.href = g.link; name.rel = "noopener"; }
  body.append(name);
  if (g.what) body.append(mk("div", "ct-pc-line", g.what));
  main.append(body);
  box.append(main);
  const rows = CT.factRows(g);
  if (rows.length) {
    const dl = mk("dl", "ct-fc-facts");
    for (const f of rows) { const k = String(f.k).trim(), v = glVal(f.v), r = mk("div", "ct-fc-f"); r.append(mk("dt", "", `${k.charAt(0).toUpperCase()}${k.slice(1)}`), mk("dd", "", v)); r.title = `${k}: ${v}`; if (Array.isArray(f.u) && f.u.length) r.dataset.u = f.u.join(" "); dl.append(r); }
    box.append(dl);
  }
  box.append(factsAsk(g));
  box._ans = a;
  return box;
};
