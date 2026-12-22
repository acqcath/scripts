// task 170: the card exam (server/21d-exam.js) and the kinds it turns off. FAILS on v409 (no cxRun / probe.m165, no
// `off` in cardGood). Made-up cards; the searches are the fixed public set.
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
const S = await import("../files/index.js");
import * as A from "../files/answers.js";
const SET = `
# song
glass rivers|glass rivers
paper moons song|paper moons
-glass repair
# product
acme zx40|zx40
acme zx50|zx50
acme zx60|zx60
-speaker stands
`;
const at = (t) => [1, 2, 3, 4, 5].map((i) => ({ title: `${t} ${i}`, snippet: `${t} song by The Quills`, url: i === 1 ? `https://en.wikipedia.org/wiki/${t.replace(/ /g, "_")}` : `https://s${i}.example.com/` }));
const song = (n) => ({ qid: "Q1", title: n, name: n, type: "song", desc: "song by The Quills", facts: [{ k: "Artist", v: "The Quills" }, { k: "Released", v: "1981" }, { k: "Album", v: "Night" }], site: "" });
const prod = (n, price) => ({ v: { name: n, brand: "Acme", url: "https://acme.example.com/x", price: price ? { lo: 599, hi: 599, cur: "USD" } : null, rating: { v: 4.7, n: 312 }, specs: [["Power", "700 W"]] } });
const world = (wrong) => async (q) => ({ all: at(q === "glass repair" && wrong ? "Glass Repair" : q === "paper moons song" ? "Paper Moons" : q === "glass rivers" ? "Glass Rivers" : q), kp: q === "glass rivers" ? song("Glass Rivers") : q === "paper moons song" ? song("Paper Moons") : q === "glass repair" && wrong ? song("Glass Repair") : null, prod: /^acme/.test(q) ? prod(q.replace("acme", "Acme").toUpperCase(), q === "acme zx40") : null, vs: null });
const real = Object.entries(S.CX_SET);

test("exam set: every must-have kind + repo and package, 6 must show and 4 look-alikes each, no search twice", () => {
  const ks = real.map(([k]) => k);
  expect(ks.sort()).toEqual([...Object.keys(A.CARD_MUST), "repo", "package"].sort());
  for (const [k, r] of real) expect([k, r.filter((x) => x.want).length, r.filter((x) => !x.want).length]).toEqual([k, 6, 4]);
  const qs = real.flatMap(([, r]) => r.map((x) => x.q));
  expect(new Set(qs).size).toBe(qs.length);
  // a must-show search of a shape or site filter never gets a product, repo or JSON-LD card: it would test nothing
  for (const [k, r] of real) if (["product", "recipe", "business", "repo", "package"].includes(k)) for (const x of r) if (x.want) expect([x.q, S.shapeOf(x.q) || S.filterSite(x.q)]).toEqual([x.q, ""]);
});

test("exam: right, sent to the AI and wrong cards counted; a wrong show turns that kind off, a clean later run turns it on; survives a restart", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/cx-`);
  S._setDegoog({}, dir); S.ctrLoad(); S._probeSet({ idle: 0, gap: 0 });
  S._cxSet({ reset: 1, set: SET, look: world(true), gap: 0 });
  expect(S.progStatus(1000).m165.slice(0, 2)).toEqual([0, 7]);
  let now = 1e12;
  await S.cxRun(() => now);
  let m = S.probeStatus().m165;
  expect(m).toMatchObject({ st: "done", n: "7/7", off: ["song"], low: ["product"], ai: { product: { "no Price": 2 } }, bad: ["song: glass repair"] });
  expect(m.k).toEqual({ song: "show 2/2 ai 0 none 0 | wrong 1/3", product: "show 1/3 ai 2 none 0 | wrong 0/4" });
  expect(S.progStatus(2000).m165).toBeUndefined();
  // on the card data, for the page; a kind that shows rarely but right stays on
  expect(S.cxSend({ kp: 1 })).toEqual({ kp: 1, off: ["song"] }); expect(S.cxSend(null)).toBe(null);
  expect(S.smCard("glass rivers", at("Glass Rivers"), song("Glass Rivers"), null, null, { off: S.cxOff() })).toBe(null);
  expect(S.smCard("glass rivers", at("Glass Rivers"), song("Glass Rivers"), null, null)).toMatchObject({ kind: "song" });
  // restart
  S.ctrWrite(); S._cxSet({ reset: 1 }); expect(S.cxOff()).toEqual([]); S.ctrLoad(); expect(S.cxOff()).toEqual(["song"]);
  // nothing due before its time; then only the kind with a wrong show
  let asked = []; const clean = world(false);
  S._cxSet({ look: async (q) => { asked.push(q); return clean(q); } });
  now += 3600e3; await S.cxRun(() => now); expect(asked).toEqual([]);
  now += 20 * 3600e3; await S.cxRun(() => now); expect(asked).toEqual(["glass rivers", "paper moons song", "glass repair"]);
  expect(S.cxOff()).toEqual([]);
  expect(S.cxSend({ kp: 1 })).toEqual({ kp: 1 });
  now += 7 * 86400e3; asked = []; await S.cxRun(() => now); expect(asked.length).toBe(7);
});

test("exam: a search that is down stops the run, counts nothing and goes on where it was; one bad search is skipped", async () => {
  S._cxSet({ reset: 1, set: SET, look: async () => { throw new Error("search answered 503, 0 results"); }, gap: 0 });
  await S.cxRun(() => 1e12);
  expect(S.probeStatus().m165).toMatchObject({ st: "search failed", n: "0/7", off: [] });
  const ok = world(true); let bad = 0;
  S._cxSet({ look: async (q) => { if (q === "glass repair" && bad++ < 9 && bad % 3) throw new Error("x"); return ok(q); } });
  await S.cxRun(() => 1e12);
  expect(S.probeStatus().m165).toMatchObject({ st: "done", off: ["song"] });
});

test("exam codes: another thing's card is wrong for the kind it is, another kind's card of the same thing is right", () => {
  const row = { q: "dune novel", want: ["dune"] };
  expect(S.cxCode("book", row, { kind: "film", name: "Dune (2021)" })).toBe("o:film");
  expect(S.cxCode("book", row, { kind: "place", name: "Dunedin" })).toBe("w:place");
  expect(S.cxCode("book", row, null, [{ kind: "book", name: "Dune", why: "no Author" }])).toBe("a:no Author");
  expect(S.cxCode("book", row, null, [])).toBe("m");
  expect(S.cxCode("company", { q: "apple pie" }, { kind: "recipe", name: "Apple Pie" })).toBe("-");
  expect(S.cxCode("company", { q: "apple pie" }, { kind: "company", name: "Apple" })).toBe("w:company");
});

test("cardGood: a kind that is off is not good; repo and package cards have a kind of their own", () => {
  const g = A.srcGlance({ name: "lodash", what: "a build product", facts: [{ k: "Latest", v: "4.17.21" }], src: { t: "npm", u: "https://www.npmjs.com/package/lodash" } }, "lodash");
  expect(A.glanceKind(g)).toBe("package");
  expect(A.cardGood(g, "lodash")).toBe(""); // its description's last word made it a product before
  expect(A.cardGood(g, "lodash", "", ["package"])).toBe("off package");
  expect(A.cardGood(g, "lodash", "", ["song"])).toBe("");
});
