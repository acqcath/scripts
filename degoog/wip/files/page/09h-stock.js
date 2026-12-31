// ----- page/09h-stock.js: stock card (chart, range chips, crosshair) -----
// ===== Stock card (Round 5 5.1.1, task 85; SPEC.md Category cards: value size, flat card, one piece = the chart) =====
// Head: the name in title size + "AAPL · NASDAQ" after it, the source at the right ("Delayed 15 min" / "Yahoo Finance").
// Value row: the price in value size + currency; the change (▲/▼ + colour) for the chosen range; one meta line (as of /
// at close, after hours when the market is closed and it differs). Chart: line + faint fill in the range's colour,
// dashed previous close on 1D, crosshair on hover/drag (the value row shows that point while held, nothing moves);
// range chips 1D 5D 1M 6M 1Y 5Y; facts as label/value cells (3 per row PC, 2 phone) with the 52-week range bar. Every
// part has a fixed height, so the card is one size whatever the data or range.
const STK_CHIPS = [["1d", "1D"], ["5d", "5D"], ["1mo", "1M"], ["6mo", "6M"], ["1y", "1Y"], ["5y", "5Y"]];
const stkVal = (s, e) => { const a = CT.stkAnswer(s); if (a) { a.raw = s; a.ask = (() => { try { return JSON.parse(e.sig).p; } catch { return ""; } })(); a.rs = {}; } return a && !CT.cardUseful(a, curQ(), { off: liveOff }) ? a : null; }; // task 240
const SVGNS = "http://www.w3.org/2000/svg";
const stkSvg = (tag, at) => { const n = document.createElementNS(SVGNS, tag); for (const k in at) n.setAttribute(k, at[k]); return n; };
// The chart: x by time (1D = the whole session, so a day in progress fills part of the width), y over the points and
// (1D) the previous close, 8% headroom. Drawn in a 1000 x 100 box stretched to the card (strokes don't stretch).
const stkChart = (wrap, a) => {
  wrap.textContent = "";
  const c = a.chart, pts = c.pts;
  const ys = pts.map((p) => p[1]).concat(c.prev ? [c.base] : []);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = (y1 - y0) * 0.08 || Math.abs(y1) * 0.01 || 1; y0 -= pad; y1 += pad;
  const span = Math.max(1, c.x1 - c.x0);
  const X = (t) => Math.round(((t - c.x0) / span) * 10000) / 10;
  const Y = (v) => Math.round((1 - (v - y0) / (y1 - y0)) * 1000) / 10;
  const line = pts.map((p, i) => `${i ? "L" : "M"}${X(p[0])},${Y(p[1])}`).join("");
  const svg = stkSvg("svg", { viewBox: "0 0 1000 100", preserveAspectRatio: "none", "aria-hidden": "true" });
  svg.append(stkSvg("path", { d: `${line}L${X(pts[pts.length - 1][0])},100L${X(pts[0][0])},100Z`, class: "ct-stk-area" }));
  if (c.prev) svg.append(stkSvg("line", { x1: 0, x2: 1000, y1: Y(c.base), y2: Y(c.base), class: "ct-stk-prev", "vector-effect": "non-scaling-stroke" }));
  svg.append(stkSvg("path", { d: line, class: "ct-stk-line", "vector-effect": "non-scaling-stroke" }));
  wrap.append(svg);
  if (c.prev) { const l = mk("span", "ct-stk-pl", `Prev close ${CT.stkNum(c.base)}`); const yp = Y(c.base); l.style.top = yp > 80 ? `calc(${yp}% - 18px)` : `calc(${yp}% + 2px)`; wrap.append(l); }
  wrap.append(mk("span", "ct-stk-x"), mk("span", "ct-stk-pt"));
  wrap._xy = { X, Y };
};
const stkBody = (box, label, a) => {
  box._stk = a;
  label.classList.add("ct-wx-head");
  const l = label.querySelector(".ct-ans-l");
  l.textContent = a.label;
  if (a.sub) l.append(mk("span", "ct-stk-sub", ` · ${a.sub}`));
  label.append(mk("span", "ct-wx-src", a.src || ""));
  if (a.wait) { box.classList.add("ct-stk-wait"); box.append(mk("div", "ct-stk-ph")); return; }
  box.classList.add(`ct-stk-${a.dir}`);
  const v = mk("div", "ct-stk-now");
  v.append(mk("span", "ct-stk-v", a.value), mk("span", "ct-stk-cur", a.cur));
  const ch = mk("div", "ct-stk-chg");
  ch.append(mk("span", "ct-stk-d", a.chg), mk("span", "ct-stk-w", a.when ? ` ${a.when}` : ""));
  // the closing time and the after-hours price: one line on a PC, a line each on a phone; neither is ever dropped (v612)
  const meta = mk("div", "ct-stk-meta");
  String(a.meta || "").split(" · ").forEach((x, i) => { if (i) meta.append(mk("span", "ct-stk-dot", " · ")); meta.append(mk("span", "ct-stk-m", x)); });
  box.append(v, ch, meta);
  const chart = mk("div", "ct-stk-chart");
  stkChart(chart, a);
  box.append(chart);
  const chips = mk("div", "ct-stk-chips");
  chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Chart range");
  for (const [r, t] of STK_CHIPS) { const b = mk("button", "ct-stk-chip", t); b.type = "button"; b.dataset.r = r; b.setAttribute("aria-pressed", String(r === a.r)); chips.append(b); }
  box.append(chips);
  const facts = mk("div", "ct-stk-facts");
  for (const [k, val] of a.facts) { const f = mk("div", "ct-stk-f"); f.append(mk("span", "ct-stk-k", k), mk("span", "ct-stk-fv", val)); facts.append(f); }
  if (a.w52) {
    const f = mk("div", "ct-stk-f"), row = mk("span", "ct-stk-fv ct-stk-52");
    const bar = mk("span", "ct-wx-bar"), dot = mk("span", "ct-wx-dot"); dot.style.left = `${a.w52.at * 100}%`; bar.append(dot);
    row.append(mk("span", "", a.w52.lo), bar, mk("span", "", a.w52.hi));
    f.append(mk("span", "ct-stk-k", "52-wk range"), row); facts.append(f);
  }
  box.append(facts);
};
// A range chip: that range's points from the server (once per card), redrawn in place; the price row shows the
// change over that range
onClick(".ct-stk-chip", (e, b) => {
  const box = b.closest(".ct-ans[data-kind=stk]");
  if (!box || !box._stk || !box._stk.raw) return;
  e.preventDefault(); e.stopPropagation();
  const a0 = box._stk, r = b.dataset.r, key = searchId();
  const draw = (rs) => {
    if (!box.isConnected || searchId() !== key) return;
    const a = CT.stkAnswer(a0.raw, { r, rs });
    if (!a) return;
    Object.assign(a, { raw: a0.raw, ask: a0.ask, rs: a0.rs });
    box._stk = a; ansVal = a;
    box.classList.remove("ct-stk-up", "ct-stk-down", "ct-stk-flat"); box.classList.add(`ct-stk-${a.dir}`);
    box.querySelector(".ct-stk-v").textContent = a.value;
    box.querySelector(".ct-stk-d").textContent = a.chg;
    box.querySelector(".ct-stk-w").textContent = a.when ? ` ${a.when}` : "";
    stkChart(box.querySelector(".ct-stk-chart"), a);
    box.querySelectorAll(".ct-stk-chip").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.r === r)));
  };
  if (r === "1d") { draw(null); return; }
  if (a0.rs[r]) { draw(a0.rs[r]); return; }
  box.querySelectorAll(".ct-stk-chip").forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
  bridge("stk", { p: a0.ask, r }).then((j) => { if (j && j.s && Array.isArray(j.s.pts)) { a0.rs[r] = j.s; draw(j.s); } else draw(a0.r === "1d" ? null : a0.rs[a0.r]); }, () => {});
}, true);
// Crosshair: hover (mouse) or drag (touch/pen) over the chart shows the nearest point; the price row shows that point
// (its value, its change from the range's start, its time) while held, and goes back when let go. Nothing moves.
const stkHold = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-stk-chart");
  const box = ch && ch.closest(".ct-ans[data-kind=stk]");
  if (!box || !box._stk || !ch._xy) return;
  const a = box._stk, pts = a.chart.pts, rc = ch.getBoundingClientRect();
  if (!rc.width) return;
  const t = a.chart.x0 + ((e.clientX - rc.left) / rc.width) * (a.chart.x1 - a.chart.x0);
  let k = 0;
  for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[k][0] - t)) k = i;
  const p = pts[k], x = ch._xy.X(p[0]) / 10, y = ch._xy.Y(p[1]);
  ch.classList.add("ct-stk-on");
  ch.querySelector(".ct-stk-x").style.left = `${x}%`;
  const dot = ch.querySelector(".ct-stk-pt"); dot.style.left = `${x}%`; dot.style.top = `${y}%`;
  const c = CT.stkChg(p[1], a.chart.base);
  let when = "";
  try { when = new Date(p[0]).toLocaleString("en-US", { ...(a.chart.tz ? { timeZone: a.chart.tz } : {}), ...(a.chart.day ? { hour: "numeric", minute: "2-digit" } : {}), ...(a.r !== "1d" ? { month: "short", day: "numeric" } : {}), ...(a.r === "5y" ? { year: "numeric" } : {}) }); } catch {}
  box.querySelector(".ct-stk-v").textContent = CT.stkNum(p[1]);
  box.querySelector(".ct-stk-d").textContent = c.t;
  box.querySelector(".ct-stk-w").textContent = when ? ` ${when}` : "";
};
const stkLet = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-stk-chart");
  const box = ch && ch.closest(".ct-ans[data-kind=stk]");
  if (!box || !box._stk) return;
  const a = box._stk;
  ch.classList.remove("ct-stk-on");
  box.querySelector(".ct-stk-v").textContent = a.value;
  box.querySelector(".ct-stk-d").textContent = a.chg;
  box.querySelector(".ct-stk-w").textContent = a.when ? ` ${a.when}` : "";
};
document.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) stkHold(e); }, { passive: true });
document.addEventListener("pointerdown", stkHold, { passive: true });
document.addEventListener("pointerleave", (e) => { if (e.target.classList && e.target.classList.contains("ct-stk-chart")) stkLet(e); }, true);
document.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") stkLet(e); }, { passive: true });
document.addEventListener("pointercancel", stkLet, { passive: true });
// The quote came after the results were drawn: the reserved card is filled in place (same size), or goes if none
const stkFill = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=stk].ct-stk-wait");
  const e = early.get("stk"), a = e && e.key === key && e.data && e.data.s ? stkVal(e.data.s, e) : null;
  if (!box) return;
  if (!a) { box.remove(); if (ansVal && ansVal.kind === "stk") ansVal = null; return; }
  ansVal = a; box.replaceWith(ansCard(a));
  spdMark("box");
};
