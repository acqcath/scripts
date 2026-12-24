// ===== task 175: the picture card (SPEC.md The picture card) =====
// The familiar Google/Apple card in the top box: picture on the left (104 px wide, its frame reserved before paint, so
// the text never waits for it and nothing moves when it lands), name, one or two quiet lines, a film's scores, two pill
// buttons (first filled), a film/show's 4 cast photos. Tapping it slides a sheet up over the dimmed page with the other
// facts. No picture = the same card without the left part. Drawn only in the pass that draws the results (infoTop:
// never late, never for a tap) for a kind whose pictures passed the PC's probe (CT.picOn, card data `pk`); every
// picture is the PC's signed thumbnail-route URL from the server (never an outside host from the phone).
const picRes = () => [...document.querySelectorAll("#results-list .result-item")].filter((el) => el.style.display !== "none").slice(0, 20).map((el) => { const t = el.querySelector("a.result-title"); return { url: (t && t.href) || "", title: (t && t.textContent) || "" }; });
const picSrcOk = (u) => typeof u === "string" && /^\/api\/proxy\/image\?/.test(u);
const picImg = (u, cls) => {
  const im = mk("img", cls); im.alt = ""; im.decoding = "async"; im.loading = "eager";
  im.onerror = () => { im.style.visibility = "hidden"; };
  im.src = u;
  return im;
};
const picSheetClose = () => document.querySelectorAll(".ct-pc-dim, .ct-pc-sheet").forEach((x) => x.remove());
const picSheet = (g, rest) => {
  picSheetClose();
  const dim = mk("div", "ct-pc-dim"), sh = mk("div", "ct-pc-sheet");
  sh.setAttribute("role", "dialog"); sh.setAttribute("aria-modal", "true"); sh.setAttribute("aria-label", g.name);
  const x = mk("button", "ct-pc-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Close");
  sh.append(mk("div", "ct-pc-grab"), x, mk("div", "ct-pc-sname", g.name));
  if (g.what) sh.append(mk("div", "ct-pc-line", g.what));
  if (rest.length) { const dl = mk("dl", "ct-pc-facts"); for (const f of rest) { const r = mk("div", "ct-pc-f"); r.append(mk("dt", "", f.k), mk("dd", "", String(f.v))); dl.append(r); } sh.append(dl); }
  if (g.src && /^https?:\/\//.test(g.src.u)) { const s = mk("a", "ct-pc-src", `${g.src.t} ↗`); s.href = g.src.u; s.rel = "noopener"; sh.append(s); }
  const close = () => { dim.classList.remove("ct-pc-up"); sh.classList.remove("ct-pc-up"); setTimeout(picSheetClose, 220); };
  dim.addEventListener("click", close); x.addEventListener("click", close);
  sh.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  document.body.append(dim, sh);
  requestAnimationFrame(() => { dim.classList.add("ct-pc-up"); sh.classList.add("ct-pc-up"); x.focus({ preventScroll: true }); });
  return sh;
};
const picCard = (g, a, res = picRes()) => {
  const box = mk("div", `ct-ans ct-pc ct-pc-${CT.picShape(g.kind)}`);
  box.dataset.kind = "info"; box.dataset.from = a.from || ""; box.dataset.pic = g.kind;
  const main = mk("div", "ct-pc-main");
  if (picSrcOk(g.pic)) { const f = mk("div", "ct-pc-pic"); f.append(picImg(g.pic, "")); main.append(f); }
  const body = mk("div", "ct-pc-body");
  const name = mk(g.link ? "a" : "div", "ct-pc-name", g.name);
  if (g.link) { name.href = g.link; name.rel = "noopener"; }
  body.append(name);
  const { lines, open, rest } = CT.picLines(g);
  lines.forEach((t, i) => body.append(mk("div", i === 1 && open ? "ct-pc-line ct-pc-open" : "ct-pc-line", t)));
  if (g.kind === "film" || g.kind === "show") {
    const sc = CT.picScores(((g.facts || []).find((f) => f.k === "Ratings") || {}).v);
    if (sc.length) { const row = mk("div", "ct-pc-scores"); for (const s of sc) { const c = mk("div", "ct-pc-sc"); c.append(mk("b", "", s.n), mk("span", "", s.t)); row.append(c); } body.append(row); }
  }
  const bs = CT.picButtons(g, res);
  if (bs.length) { const row = mk("div", "ct-pc-btns"); bs.forEach((b, i) => { const l = mk("a", i ? "ct-pc-btn" : "ct-pc-btn ct-pc-fill"); l.append(glIcon(b.t), b.t); l.href = b.u; l.rel = "noopener"; if (b.s) l.title = `${b.t} on ${b.s}`; row.append(l); }); body.append(row); }
  main.append(body);
  box.append(main);
  const cast = (g.cast || []).filter((c) => c && c.n).slice(0, 4);
  if ((g.kind === "film" || g.kind === "show") && cast.length) {
    const row = mk("div", "ct-pc-cast");
    for (const c of cast) { const m = mk("div", "ct-pc-cm"), f = mk("div", "ct-pc-face"); if (picSrcOk(c.p)) f.append(picImg(c.p, "")); m.append(f, mk("div", "ct-pc-cn", c.n)); if (c.r) m.append(mk("div", "ct-pc-cr", c.r)); row.append(m); }
    box.append(row);
  }
  box.append(factsAsk(g)); // task 220: "Ask a follow-up" under the facts (it never opens the sheet)
  box.tabIndex = 0; box.setAttribute("role", "button"); box.setAttribute("aria-label", `${g.name}: more about it`);
  const go = (e) => { if (e.target.closest("a, button, .ct-fa")) return; picSheet(g, rest); };
  box.addEventListener("click", go);
  box.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === box) { e.preventDefault(); picSheet(g, rest); } });
  box._ans = a;
  return box;
};
