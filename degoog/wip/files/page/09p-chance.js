// ----- page/09p-chance.js: coin flip, dice and random number card (task 148) -----
// ===== Chance card (task 148; Alex 2026-12-19: build): head like the weather card (kind left, "2d6" / "1 to 50" right),
// one value row (the result in value size, the again button at its right), dice add one detail line. The card is the
// same size before and after "again": only the text inside changes. No AI, nothing else shown. =====
const chRnd = (n) => { // uniform 0..n-1 (rejection sampling: no modulo bias)
  const x = new Uint32Array(1), lim = 4294967296 - (4294967296 % n);
  do crypto.getRandomValues(x); while (x[0] >= lim);
  return x[0] % n;
};
const chRoll = (a) => {
  if (a.t === "coin") a.r = { v: chRnd(2) ? "Tails" : "Heads", d: "" };
  else if (a.t === "dice") { const f = Array.from({ length: a.n }, () => 1 + chRnd(a.sides)); a.r = { v: String(f.reduce((x, y) => x + y, 0)), d: a.n > 1 ? f.join(" + ") : "" }; }
  else a.r = { v: String(a.lo + chRnd(a.hi - a.lo + 1)), d: "" };
};
const chBody = (box, label, a) => {
  if (!a.r) chRoll(a);
  box._ch = a;
  label.classList.add("ct-wx-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  label.append(mk("span", "ct-wx-src", a.src));
  const row = mk("div", "ct-ch-row");
  const v = mk("span", "ct-ch-v", a.r.v); v.setAttribute("aria-live", "polite");
  const b = mk("button", "ct-ch-again", a.t === "coin" ? "Flip again" : a.t === "dice" ? "Roll again" : "Again"); b.type = "button";
  row.append(v, b);
  box.append(row);
  if (a.t === "dice" && a.n > 1) box.append(mk("div", "ct-ch-d", a.r.d)); // task 351: one die: the corner says "1d6", nothing under it
};
onClick(".ct-ch-again", (e, b) => {
  const box = b.closest(".ct-ans[data-kind=chance]");
  if (!box || !box._ch) return;
  e.preventDefault(); e.stopPropagation();
  chRoll(box._ch);
  box.querySelector(".ct-ch-v").textContent = box._ch.r.v;
  const d = box.querySelector(".ct-ch-d"); if (d) d.textContent = box._ch.r.d;
}, true);
