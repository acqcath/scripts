// ----- page/09i-sports.js: sports card + live score refresh -----
// ===== Sports card (Round 5 5.1.3, task 85): head "NFL · Week 15" + status at the right (red dot "Q3 4:12" live,
// "Final", "Today 1:00 PM · CBS"); game view = logos 32 px, names (abbreviations on phones) with records under them and
// the two scores in value size, then the line score and, live, the last play; team view = Last / Next rows + standing.
// spFill redraws everything under the head in place (the live refresh), so the head and the box never move.
const spLogo = (u, cls) => {
  const logo = mk("span", cls);
  if (u) { const im = new Image(); im.alt = ""; im.decoding = "async"; im.onload = () => im.classList.add("ct-on"); im.src = u; logo.append(im); }
  return logo;
};
const spFill = (box, a) => {
  box.querySelectorAll(":scope > .ct-sp-body").forEach((x) => x.remove());
  const body = mk("div", "ct-sp-body");
  if (a.mode === "team") {
    for (const [k, r] of [["Last", a.last], ["Next", a.next]]) {
      if (!r) continue;
      const row = mk("div", "ct-sp-row");
      const opp = mk("span", "ct-sp-opp");
      opp.append(`${r.at} `, spLogo(r.opp.logo, "ct-sp-logo ct-sp-sm"), mk("span", "ct-sp-nm", r.opp.name), mk("span", "ct-sp-abbr", r.opp.abbr));
      const res = mk("span", "ct-sp-res");
      if (r.res) res.append(mk("span", `ct-sp-wl ct-sp-${r.res.toLowerCase()}`, r.res), ` ${r.score}`);
      row.append(mk("span", "ct-sp-k", k), opp, res, mk("span", "ct-sp-when", r.when));
      body.append(row);
    }
    if (a.stand) body.append(mk("div", "ct-sp-stand", a.stand));
    box.append(body);
    return;
  }
  const row = mk("div", "ct-sp");
  a.teams.forEach((t, i) => {
    const side = mk("span", `ct-sp-team${t.winner ? " ct-win" : ""}${i === 0 ? " ct-sp-away" : " ct-sp-home"}`);
    const nm = mk("span", "ct-sp-who");
    const top = mk("span", "ct-sp-n");
    top.append(mk("span", "ct-sp-nm", t.name), mk("span", "ct-sp-abbr", t.abbr));
    if (a.poss === (i === 0 ? "away" : "home")) { const p = mk("span", "ct-sp-poss", "●"); p.title = "Has the ball"; top.append(p); }
    nm.append(top, mk("span", "ct-sp-rec", t.record));
    side.append(spLogo(t.logo, "ct-sp-logo"), nm);
    row.append(side);
  });
  const mid = mk("span", "ct-sp-mid");
  if (a.showScore) mid.append(mk("span", `ct-sp-score${a.teams[0].winner ? " ct-win" : ""}`, a.teams[0].score), mk("span", "ct-sp-dash", "–"), mk("span", `ct-sp-score${a.teams[1].winner ? " ct-win" : ""}`, a.teams[1].score));
  else mid.append(mk("span", "ct-sp-dash", "at"));
  row.insertBefore(mid, row.lastChild);
  body.append(row);
  if (a.lines) {
    const tb = mk("table", "ct-sp-ls"), hd = mk("tr", "");
    hd.append(mk("th", "", ""), ...a.lines.heads.map((h) => mk("th", "", h)));
    tb.append(hd);
    for (const r of a.lines.rows) { const tr = mk("tr", ""); tr.append(mk("th", "", r[0]), ...r.slice(1).map((v) => mk("td", "", v))); tb.append(tr); }
    body.append(tb);
  }
  if (a.play) body.append(mk("div", "ct-sp-play", a.play));
  box.append(body);
};
// The score came after the results were drawn: the held card is filled in place; none = the box a reload would draw
const spLate = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=sports].ct-sp-wait");
  if (!box) return;
  const e = early.get("sports"), a = e && e.key === key && e.data && e.data.g ? CT.sportsAnswer(e.data.g) : null;
  if (!a) { box.remove(); ansVal = null; drawnFor = ""; try { ansPass(); } finally { drawnFor = key; } return; }
  ansVal = a; box.replaceWith(ansCard(a));
  if (a.live) livePoll(key, JSON.parse(e.sig).q);
  spdMark("box");
};
const spBody = (box, a) => {
  box._sp = a;
  const label = box.querySelector(".ct-ans-label");
  label.classList.add("ct-wx-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  const st = mk("span", "ct-wx-src ct-sp-st");
  if (a.live) st.append(mk("span", "ct-live-dot"));
  st.append(mk("span", "ct-sp-status", a.wait ? "ESPN" : a.status));
  label.append(st);
  if (a.wait) { box.classList.add("ct-sp-wait"); box.append(mk("div", "ct-sp-body")); return; }
  spFill(box, a);
};
// Live game: score and status refreshed in place (same size: tabular digits, fixed logo boxes) while the game is on
// and this tab is visible, every 60 s: the server keeps a live game for 60 s, so asking more often gets the same.
let liveT = 0;
const livePoll = (key, q) => {
  clearTimeout(liveT);
  liveT = setTimeout(async () => {
    if (searchId() !== key) return;
    if (document.visibilityState !== "visible") { document.addEventListener("visibilitychange", () => livePoll(key, q), { once: true }); return; }
    const j = await bridge("sports", { q }).catch(() => null);
    const a = j && j.g && CT.sportsAnswer(j.g);
    const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=sports]");
    if (!a || !box || searchId() !== key) return;
    ansVal = a;
    box._sp = a;
    spFill(box, a);
    const st = box.querySelector(".ct-sp-status");
    if (st) st.textContent = a.status;
    if (!a.live) box.querySelector(".ct-live-dot")?.remove(); else livePoll(key, q);
  }, 60000);
};
