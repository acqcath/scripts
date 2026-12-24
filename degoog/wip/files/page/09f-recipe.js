// ----- page/09f-recipe.js: Top recipes card -----
// Round 5 "Top recipes" (task 85, SPEC.md Category cards 11): one row a recipe (site icon, name, rating · time · calories),
// compared before opening one; a tap opens the page and lights its result (Round 2 tap rule). Data with the results:
// drawn with them. Still being read: its 3 rows open at their final size and fill in place; fewer than 2 recipes
// closes it. A search naming another type or a site ("… recipe reddit") stays a plain list.
const recipeSearch = (q) => CT.shapeOf(q) === "recipe" && !CT.filterSite(q) && !/(?:^|\s)site:/i.test(q);
const rcpBody = (box, a) => {
  const list = mk("div", "ct-rcp");
  const res = a.wait ? [] : [...document.querySelectorAll("#results-list .result-item")];
  for (const x of a.wait ? [null, null, null] : a.rows) {
    const row = mk(x ? "a" : "div", `ct-rcp-r${x ? "" : " ct-rcp-ph"}`), ic = mk("span", "ct-rcp-i");
    if (x) {
      row.href = x.u; row.rel = "noopener"; row.dataset.u = x.u; row.title = x.n;
      const h = hostOf(x.u);
      const el = res.find((r) => litKey(resultUrl(r)) === litKey(x.u));
      const to = el && el.querySelector("a.result-title"); if (to && to.target) row.target = to.target;
      const src = favOf(h, (el && el.querySelector("img.result-favicon")?.src) || "");
      if (src) { const im = mk("img"); im.src = src; im.alt = ""; ic.append(im); }
      ic.setAttribute("aria-label", h);
    }
    if (x && x.ing) { row.classList.add("ct-rcp-d"); row.append(ic, mk("span", "ct-rcp-n", x.n), mk("span", "ct-rcp-g", x.ing), mk("span", "ct-rcp-h", x.how)); list.append(row); continue; }
    row.append(ic, mk("span", "ct-rcp-n", x ? x.n : ""), mk("span", "ct-rcp-f", x ? x.facts : ""));
    list.append(row);
  }
  box.classList.toggle("ct-rcp-wait", !!a.wait);
  box.append(list);
};
onClick("a.ct-rcp-r", (e, r) => {
  litUrls(r.dataset.u).forEach((x) => { x.classList.remove("ct-lit"); void x.offsetWidth; x.classList.add("ct-lit"); setTimeout(() => x.classList.remove("ct-lit"), 2200); });
});
// The card for the results being drawn: the list when it came with them, its waiting rows while the server is still
// reading the pages, null when there is none
const rcpFirst = (key, q) => {
  const w = globalThis.__ctPRW && globalThis.__ctPRW.get(q.trim().toLowerCase());
  if (w) return w.ld && w.ld.kind === "recipes" ? CT.recipesAnswer(w.ld.list) : null;
  const rs = topRes(6);
  if (rs.length < 2) return null;
  const wait = { kind: "recipes", wait: true, label: "Top recipes" };
  within(bridge("product", { q: q.trim(), u: rs.map((r) => r.u).join("|") }).catch(() => null), SLOT_MS).then((j) => {
    if (searchId() !== key || ansVal !== wait) return;
    const a = j && j.ld && j.ld.kind === "recipes" ? CT.recipesAnswer(j.ld.list) : null;
    const box = document.querySelector("#at-a-glance > .ct-ans.ct-rcp-wait");
    ansVal = a;
    if (!box) return;
    if (!a) { box.remove(); return; }
    const h = box.offsetHeight, card = ansCard(a);
    if (h) card.style.minHeight = `${h}px`; // 2 rows keep the 3 rows' room: nothing under it moves
    box.replaceWith(card);
    seen(card);
  });
  return wait;
};
