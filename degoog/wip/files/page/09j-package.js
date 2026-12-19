// ----- page/09j-package.js: package card -----
// Round 5 package card (task 85): name · registry + license, the latest version big, the install command, downloads and
// repo. One size in every state (waiting, found, not found), so nothing below ever moves.
const pkgBody = (box, label, a) => {
  label.classList.add("ct-pkg-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  if (a.lic) label.append(mk("span", "ct-pkg-lic", a.lic));
  const v = mk("div", "ct-pkg-main");
  v.append(mk("span", a.ok || a.wait ? "ct-pkg-v" : "ct-pkg-v ct-pkg-no", a.value), mk("span", "ct-pkg-w", a.when));
  const f = mk("div", "ct-pkg-facts");
  if (a.dl) { const s = mk("span", "", `${a.dlK} `); s.append(mk("b", "", a.dl)); f.append(s); }
  const link = (t, u) => { const l = mk("a", "ct-pkg-link", `${t} ↗`); l.href = u; l.rel = "noopener"; f.append(l); };
  if (a.repo) link(a.repo.replace(/^https?:\/\/(?:www\.)?(?:github\.com\/)?/, ""), a.repo); // owner/repo fits a phone
  if (!a.wait) link(a.site, a.url);
  box.append(v, glCmd(a.cmd), f);
};
const pkgVal = (key, q) => { const e = early.get("pkg"); return e && e.key === key ? CT.pkgAnswer(CT.pkgQuery(q), e.data === null ? null : e.data) : null; };
// The registry answered after the results were drawn: the card is filled in place (same size)
const pkgFill = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=pkg]"), a = box && pkgVal(key, curQ());
  if (!a || a.wait) return;
  if (a.nf && (CT.pkgQuery(curQ()) || {}).soft) { box.remove(); return; }
  ansVal = a; box.replaceWith(ansCard(a));
  spdMark("box");
};
