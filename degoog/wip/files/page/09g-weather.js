// ----- page/09g-weather.js: weather card -----
// ===== Weather card (Round 5 5.1.2, task 85; SPEC.md Category cards, Alex 2026-12-10: flat card, value size, hourly strip) =====
// Head: the place in title size, source + time at the right. Value row: condition icon, the temperature in value size
// (its unit is a button: °F/°C, kept per device), condition + feels like, today's high/low at the right. One line only
// when rain or snow matters in the next 12 h. Hourly strip (PC 12 x 2 h, phone 8 x 3 h: both drawn, CSS picks), then
// the week on one shared scale. Every part has a fixed height, so the card is one size whatever the data.
const WXI = {
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5" fill="#f9e2af"/><g stroke="#f9e2af" stroke-width="1.8" stroke-linecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5z" fill="#f9e2af"/></svg>',
  part: '<svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3.6" fill="#f9e2af"/><g stroke="#f9e2af" stroke-width="1.6" stroke-linecap="round"><path d="M9 2.4v1.5M2.4 9h1.5M4.3 4.3l1.1 1.1M13.7 4.3l-1.1 1.1"/></g><path d="M8 20h9.5a3.5 3.5 0 0 0 .2-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 8 20z" fill="#9ea6d8"/></svg>',
  partn: '<svg viewBox="0 0 24 24"><path d="M10.5 3a6 6 0 1 0 3.6 9.6A5 5 0 0 1 10.5 3z" fill="#f9e2af"/><path d="M8 20h9.5a3.5 3.5 0 0 0 .2-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 8 20z" fill="#9ea6d8"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M6.5 19h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 19z" fill="#9ea6d8"/></svg>',
  fog: '<svg viewBox="0 0 24 24"><path d="M6.5 13h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 13z" fill="#9ea6d8"/><g stroke="#9ea6d8" stroke-width="1.8" stroke-linecap="round"><path d="M4 16.5h16M6 20h12"/></g></svg>',
  rain: '<svg viewBox="0 0 24 24"><path d="M6.5 14h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 14z" fill="#9ea6d8"/><g stroke="#89b4fa" stroke-width="1.8" stroke-linecap="round"><path d="M8 17l-1 3M12.5 17l-1 3M17 17l-1 3"/></g></svg>',
  snow: '<svg viewBox="0 0 24 24"><path d="M6.5 14h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 14z" fill="#9ea6d8"/><g fill="#cdd6f4"><circle cx="8" cy="18" r="1.3"/><circle cx="12.5" cy="20" r="1.3"/><circle cx="17" cy="18" r="1.3"/></g></svg>',
  storm: '<svg viewBox="0 0 24 24"><path d="M6.5 14h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 14z" fill="#9ea6d8"/><path d="M12.5 13.5l-3 5h2.6l-1.3 4 4.2-5.6h-2.7l1.4-3.4z" fill="#f9e2af"/></svg>',
};
const wxIco = (k, cls) => { const s = mk("span", `ct-wx-i ${cls}`); s.innerHTML = WXI[k] || WXI.cloud; s.setAttribute("aria-hidden", "true"); return s; };
const wxF = () => { try { const v = localStorage.getItem("ct-wx-unit"); if (v === "F" || v === "C") return v === "F"; } catch {} return CT.wxFahr(navigator.language); };
const wxVal = (w) => { const a = CT.wxAnswer(w, { f: wxF() }); if (a) a.raw = w; return a && !CT.cardUseful(a, curQ(), { off: liveOff }) ? a : null; }; // task 240: old or missing data = no card
const wxBody = (box, label, a) => {
  box._wx = a;
  label.classList.add("ct-wx-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  label.append(mk("span", "ct-wx-src", a.src || ""));
  if (a.wait) { box.classList.add("ct-wx-wait"); box.append(mk("div", "ct-wx-ph")); return; }
  const now = mk("div", "ct-wx-now");
  const t = mk("span", "ct-wx-t", a.value.replace(/°$/, "")); // "41" + the "°F" button
  const u = mk("button", "ct-wx-unit", `°${a.unit}`); u.type = "button"; u.setAttribute("aria-label", `Show in °${a.unit === "F" ? "C" : "F"}`);
  const left = mk("div", "ct-wx-l"); left.append(t, u);
  const mid = mk("div", "ct-wx-m"); mid.append(mk("div", "ct-wx-cond", a.cond)); // task 349: today's high and low are in the week's Today row, not here too
  now.append(wxIco(a.icon, "ct-wx-big"), left, mid);
  box.append(now);
  if (a.line) box.append(mk("div", "ct-wx-line", a.line));
  for (const [cls, cells] of [["ct-wx-h2", a.h2], ["ct-wx-h3", a.h3]]) {
    const row = mk("div", `ct-wx-hours ${cls}`);
    for (const c of cells) { const it = mk("div", "ct-wx-hr"); it.append(mk("span", "ct-wx-hh", c.h), wxIco(c.icon, "ct-wx-sm"), mk("span", "ct-wx-ht", c.t), mk("span", "ct-wx-hp", c.p)); row.append(it); }
    box.append(row);
  }
  const wk = mk("div", "ct-wx-week");
  for (const d of a.week) {
    const r = mk("div", "ct-wx-day");
    const bar = mk("span", "ct-wx-bar"), fill = mk("span", "ct-wx-fill");
    fill.style.left = `${d.a * 100}%`; fill.style.right = `${(1 - d.b) * 100}%`; bar.append(fill);
    if (d.dot != null) { const dot = mk("span", "ct-wx-dot"); dot.style.left = `${d.dot * 100}%`; bar.append(dot); }
    r.append(mk("span", "ct-wx-dn", d.name), wxIco(d.icon, "ct-wx-sm"), mk("span", "ct-wx-hp", d.p), mk("span", "ct-wx-lo", d.lo), bar, mk("span", "ct-wx-hi", d.hi));
    wk.append(r);
  }
  box.append(wk);
};
// The unit button: °F <-> °C, kept on this device; the card is redrawn in place at the same size
onClick(".ct-wx-unit", (e, b) => {
  const box = b.closest(".ct-ans[data-kind=wx]");
  if (!box || !box._wx || !box._wx.raw) return;
  e.preventDefault(); e.stopPropagation();
  try { localStorage.setItem("ct-wx-unit", box._wx.unit === "F" ? "C" : "F"); } catch {}
  const a = wxVal(box._wx.raw);
  if (!a) return;
  ansVal = a; const n = ansCard(a); box.replaceWith(n); n.querySelector(".ct-wx-unit")?.focus();
}, true);
// The forecast came after the results were drawn: the reserved card is filled in place (same size), or goes if none
const wxFill = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=wx].ct-wx-wait");
  const e = early.get("wx"), a = e && e.key === key && e.data && e.data.w ? wxVal(e.data.w) : null;
  if (!box) { if (!a) safe("glance", glance); return; } // none for this place: degoog's weather card, if before the results
  if (!a) { box.remove(); if (ansVal && ansVal.kind === "wx") ansVal = null; return; }
  ansVal = a; box.replaceWith(ansCard(a));
  spdMark("box");
};
