// ----- page/09d-convert.js: converter card (units, cooking, currency, time zones) + FX chart -----
// ===== Converter card (Round 5 5.1.4/5/7, task 85; SPEC.md Category cards: value size, flat card, one piece = the converter) =====
// Units, cooking, currency and time zones are one card: head "Inches to centimeters" in title size (source at the
// right: "ECB · Dec 10"), the lead line "[12] [inches] =" whose amount and unit are edited in place, the answer in
// value size (tap it to pick the other unit; ⇅ swaps), then the rule line ("1 in = 2.54 cm"). Everything is worked out
// on the device (CT.convert / CT.currency / CT.tzConvert with the same words a search would use), nothing leaves the
// PC, and every row has a fixed height, so editing never moves the page.
const cvOpts = (a) => { const c = a.cv; return c.set === "cur" ? CT.cvCurrencies(FX) : c.set === "tz" ? CT.TZ_LIST : CT.cvUnits(c.set); };
const cvPick = (cls, opts, cur, label, text) => {
  const w = mk("span", `ct-cv-pick ${cls}`), t = mk("span", "ct-cv-pt", text), sel = mk("select", "ct-cv-sel");
  sel.setAttribute("aria-label", label);
  const list = opts.some((o) => o.k === cur) ? opts : [{ k: cur, n: text }].concat(opts);
  for (const o of list) { const op = mk("option", "", o.n); op.value = o.k; if (o.k === cur) op.selected = true; sel.append(op); }
  w.append(t, sel);
  return w;
};
const cvBody = (box, label, a) => {
  const c = a.cv;
  box._cv = a;
  label.classList.add("ct-wx-head", "ct-cv-head");
  label.querySelector(".ct-ans-l").textContent = c.head;
  label.append(mk("span", "ct-wx-src", c.src || ""));
  const lead = mk("div", "ct-cv-lead"), n = mk("input", "ct-cv-n");
  n.type = "text"; n.value = c.n; n.inputMode = c.set === "tz" ? "text" : "decimal"; n.autocomplete = "off"; n.spellcheck = false;
  n.setAttribute("aria-label", c.set === "tz" ? "Time" : "Amount"); n.size = Math.max(2, c.n.length);
  // task 357: a one-digit amount is a 20 px field; the gap after it takes the tap too (a label focuses its field), so a finger hits it
  const nl = mk("label", "ct-cv-nl"); nl.append(n);
  lead.append(nl, cvPick("ct-cv-from", cvOpts(a), c.from, "Convert from", c.lead), mk("span", "ct-cv-eq", "="));
  const val = mk("div", "ct-cv-val");
  const sw = mk("button", "ct-cv-swap", "⇅"); sw.type = "button"; sw.setAttribute("aria-label", "Swap");
  val.append(cvPick("ct-cv-to", cvOpts(a), c.to, "Convert to", a.value), sw);
  // task 349: a rule that only says the answer again ("1 dozen = 12" under 12) isn't drawn, for the card's whole life
  // (redrawn from the pickers, so the card never grows a line while it's used)
  const dup = c.n === "1" && String(c.rule || "").endsWith(`= ${a.value}`);
  box.append(lead, val);
  if (!dup) box.append(mk("div", "ct-cv-rule", c.rule));
  if (c.set === "cur") fxBody(box);
};
// The currency card's one chart (5.1.4): the pair's ECB rate over 30D / 1Y / 5Y, from this server's copy of the ECB
// history. The chart and chips have their room from the first paint; holding the chart shows that day's rate in the
// rule line. The change over the range sits beside the chips (colour never alone).
const FXMEM = new Map();
const FX_CHIPS = [["30d", "30D"], ["1y", "1Y"], ["5y", "5Y"]];
const fxBody = (box) => {
  box._fxR = "30d";
  const chips = mk("div", "ct-stk-chips ct-fx-chips");
  chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Chart range");
  for (const [r, t] of FX_CHIPS) { const b = mk("button", "ct-stk-chip", t); b.type = "button"; b.dataset.r = r; b.setAttribute("aria-pressed", String(r === box._fxR)); chips.append(b); }
  chips.append(mk("span", "ct-fx-chg"));
  box.append(mk("div", "ct-stk-chart ct-fx-chart"), chips);
  fxLoad(box);
};
const fxDraw = (box, pts) => {
  const ch = box.querySelector(".ct-fx-chart"), chg = box.querySelector(".ct-fx-chg");
  box.classList.remove("ct-stk-up", "ct-stk-down", "ct-stk-flat");
  ch.classList.remove("ct-stk-on");
  if (!pts) { box._fx = null; ch._xy = null; chg.textContent = ""; ch.textContent = pts === null ? "No rate history yet" : ""; return; }
  const a = { chart: { pts, x0: pts[0][0], x1: pts[pts.length - 1][0], base: pts[0][1] } };
  box._fx = a.chart;
  stkChart(ch, a);
  const first = pts[0][1], last = pts[pts.length - 1][1], dir = last > first ? "up" : last < first ? "down" : "flat";
  box.classList.add(`ct-stk-${dir}`);
  chg.textContent = `${dir === "up" ? "▲ " : dir === "down" ? "▼ " : ""}${Math.abs(((last - first) / first) * 100).toFixed(2)}%`;
};
const fxLoad = (box) => {
  const c = box._cv.cv, r = box._fxR, k = `${c.from}|${c.to}|${r}`;
  if (box._fxKey === k) return;
  box._fxKey = k;
  if (FXMEM.has(k)) { fxDraw(box, FXMEM.get(k)); return; }
  fxDraw(box, undefined);
  const done = (pts) => {
    if (pts) FXMEM.set(k, pts);
    if (box._fxKey !== k) return;
    fxDraw(box, pts);
    if (!pts) box._fxKey = ""; // ask again on the next pick
  };
  bridge("fxh", { f: c.from, t: c.to, r }).then((j) => done(j && Array.isArray(j.pts) && j.pts.length > 1 ? j.pts : null), () => done(null));
};
onClick(".ct-fx-chips .ct-stk-chip", (e, b) => {
  const box = b.closest(".ct-ans");
  if (!box || !box._cv) return;
  e.preventDefault(); e.stopPropagation();
  box._fxR = b.dataset.r;
  box.querySelectorAll(".ct-fx-chips .ct-stk-chip").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  fxLoad(box);
}, true);
const fxHold = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-fx-chart"), box = ch && ch.closest(".ct-ans");
  if (!box || !box._fx || !ch._xy) return;
  const rc = ch.getBoundingClientRect();
  if (!rc.width) return;
  const { pts, x0, x1 } = box._fx, t = x0 + ((e.clientX - rc.left) / rc.width) * (x1 - x0);
  let k = 0;
  for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[k][0] - t)) k = i;
  const p = pts[k], x = ch._xy.X(p[0]) / 10, c = box._cv.cv;
  ch.classList.add("ct-stk-on");
  ch.querySelector(".ct-stk-x").style.left = `${x}%`;
  const dot = ch.querySelector(".ct-stk-pt"); dot.style.left = `${x}%`; dot.style.top = `${ch._xy.Y(p[1])}%`;
  const day = new Date(p[0]).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const rl = box.querySelector(".ct-cv-rule"); if (rl) rl.textContent = `${day} · 1 ${c.from.toUpperCase()} = ${p[1].toLocaleString("en-US", { maximumSignificantDigits: 5 })} ${c.to.toUpperCase()}`;
};
const fxLet = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-fx-chart"), box = ch && ch.closest(".ct-ans");
  if (!box || !box._cv) return;
  ch.classList.remove("ct-stk-on");
  const rl = box.querySelector(".ct-cv-rule"); if (rl) rl.textContent = box._cv.cv.rule;
};
document.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) fxHold(e); }, { passive: true });
document.addEventListener("pointerdown", fxHold, { passive: true });
document.addEventListener("pointerleave", (e) => { if (e.target.classList && e.target.classList.contains("ct-fx-chart")) fxLet(e); }, true);
document.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") fxLet(e); }, { passive: true });
document.addEventListener("pointercancel", fxLet, { passive: true });
// The same words a search would use, redone on the device: "12 in to cm", "2 cup of flour to g", "3:00pm est to pst"
const cvRedo = (c, n, from, to) => {
  const q = `${n} ${from}${c.ing ? ` of ${c.ing}` : ""} to ${to}`;
  return c.set === "cur" ? CT.currency(q, FX) : c.set === "tz" ? CT.tzConvert(q) : CT.convert(q);
};
// Fill the card in place from a new answer (the amount box keeps focus and what's being typed)
const cvSet = (box, a) => {
  const c = a.cv;
  box._cv = a; ansVal = a; box.dataset.copy = a.copy; box.setAttribute("aria-label", `${a.value}. Copy`);
  box.querySelector(".ct-ans-l").textContent = c.head;
  box.querySelector(".ct-wx-src").textContent = c.src || "";
  box.querySelector(".ct-cv-from .ct-cv-pt").textContent = c.lead;
  box.querySelector(".ct-cv-to .ct-cv-pt").textContent = a.value;
  box.querySelector(".ct-cv-from .ct-cv-sel").value = c.from;
  box.querySelector(".ct-cv-to .ct-cv-sel").value = c.to;
  const rl = box.querySelector(".ct-cv-rule"); if (rl) rl.textContent = c.rule;
  if (c.set === "cur") fxLoad(box);
};
const cvEdit = (box, swap) => {
  const old = box._cv, c = old.cv, n = box.querySelector(".ct-cv-n");
  let from = box.querySelector(".ct-cv-from .ct-cv-sel").value, to = box.querySelector(".ct-cv-to .ct-cv-sel").value;
  if (swap) [from, to] = [to, from];
  const v = n.value.trim().replace(/,/g, "");
  const a = v && from !== to ? cvRedo(c, v, from, to) : null;
  if (a && c.ing && !a.cv.ing) Object.assign(a.cv, { ing: c.ing, set: "cook" }); // cups to tbsp of flour: keep the ingredient for the way back to grams
  n.classList.toggle("ct-cv-bad", !a && !!v && from !== to);
  if (!a) { if (from === to) cvSet(box, old); return; } // same unit both sides: nothing to work out
  n.size = Math.max(2, n.value.length);
  cvSet(box, a);
};
document.addEventListener("input", (e) => { const box = e.target.closest && e.target.closest(".ct-ans .ct-cv-n") && e.target.closest(".ct-ans"); if (box && box._cv) cvEdit(box); });
document.addEventListener("change", (e) => { const box = e.target.closest && e.target.closest(".ct-ans .ct-cv-sel") && e.target.closest(".ct-ans"); if (box && box._cv) cvEdit(box); });
onClick(".ct-cv-swap", (e, b) => {
  const box = b.closest(".ct-ans");
  if (!box || !box._cv) return;
  e.preventDefault(); e.stopPropagation();
  cvEdit(box, true);
}, true);
