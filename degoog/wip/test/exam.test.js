// task 170: the card exam (server/21d-exam.js) and the kinds it turns off. FAILS on v409 (no cxRun / probe.m165, no
// `off` in cardGood). Made-up cards; the searches are the fixed public set.
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
const S = await import("../files/index.js");
import * as A from "../files/answers.js";
const SET = `
# band
glass rivers|glass rivers
paper moons band|paper moons
-glass repair
# game
acme zx40|zx40
acme zx50|zx50
acme zx60|zx60
-speaker stands
`;
// task 241: song and product are cut kinds (never drawn, the AI keeps the box): the made-up exam runs on band and game
const at = (t, w = "band from Leeds") => [1, 2, 3, 4, 5].map((i) => ({ title: `${t} ${i}`, snippet: `${t} ${w}`, url: i === 1 ? `https://en.wikipedia.org/wiki/${t.replace(/ /g, "_")}` : `https://s${i}.example.com/` }));
const song = (n) => ({ qid: "Q1", title: n, name: n, type: "band", desc: "band from Leeds", facts: [{ k: "Origin", v: "Leeds" }, { k: "Formed", v: "1981" }, { k: "Genre", v: "post-punk" }], site: "" });
const game = (n, ok) => ({ qid: "Q2", title: n, name: n, type: "game", desc: "video game", facts: [{ k: "Made by", v: "Acme" }, { k: "Released", v: ok ? "1999" : "Unknown" }, { k: "Platforms", v: "Windows" }], site: "" });
const world = (wrong) => async (q) => ({ all: /^acme/.test(q) ? at(q.toUpperCase(), "video game by Acme") : at(q === "glass repair" && wrong ? "Glass Repair" : q === "paper moons band" ? "Paper Moons" : q === "glass rivers" ? "Glass Rivers" : q), kp: q === "glass rivers" ? song("Glass Rivers") : q === "paper moons band" ? song("Paper Moons") : q === "glass repair" && wrong ? song("Glass Repair") : /^acme/.test(q) ? game(q.replace("acme", "Acme").toUpperCase(), q === "acme zx40") : null, prod: null, vs: null });
const real = Object.entries(S.CX_SET);

test("exam set: every must-have kind + repo and package, 6 must show and 4 look-alikes each, no search twice", () => {
  const ks = real.map(([k]) => k);
  // task 240: every live type of the top box (answers/13 SNIP_TYPES), 8+ must show and 12+ look-alikes each
  expect(ks.sort()).toEqual(A.SNIP_TYPES.filter((t) => t.how === "live" && !t.cut).map((t) => t.t).sort());
  for (const [k, r] of real) expect([k, r.filter((x) => x.want).length >= 8, r.filter((x) => !x.want).length >= 12]).toEqual([k, true, true]);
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
  expect(m).toMatchObject({ st: "done", n: "7/7", off: ["band"], low: ["game"], ai: { game: { "empty Released": 2 } }, bad: ["band: glass repair"] });
  expect(m.k).toEqual({ band: "show 2/2 ai 0 none 0 | wrong 1/3", game: "show 1/3 ai 2 none 0 | wrong 0/4" });
  // task 224: the rows that did not show, with the step they dropped at, and the kind's exam time
  expect(m.v).toBe(7);
  expect(m.fail).toEqual(["game: acme zx50 = a:empty Released", "game: acme zx60 = a:empty Released"]);
  expect(Object.keys(m.ms)).toEqual(["band", "game"]); expect(typeof m.ms.band).toBe("number");
  expect(S.progStatus(2000).m165).toBeUndefined();
  // on the card data, for the page; a kind that shows rarely but right stays on
  expect(S.cxSend({ kp: 1 })).toMatchObject({ kp: 1, off: ["band"] }); expect(typeof S.cxSend({ kp: 1 }).at).toBe("number"); expect(S.cxSend(null)).toBe(null); // task 240: + when it was sent
  expect(S.smCard("glass rivers", at("Glass Rivers"), song("Glass Rivers"), null, null, { off: S.cxOff() })).toBe(null);
  expect(S.smCard("glass rivers", at("Glass Rivers"), song("Glass Rivers"), null, null)).toMatchObject({ kind: "band" });
  // restart
  S.ctrWrite(); S._cxSet({ reset: 1 }); expect(S.cxOff()).toEqual([]); S.ctrLoad(); expect(S.cxOff()).toEqual(["band"]);
  // nothing due before its time; then only the kind with a wrong show
  let asked = []; const clean = world(false);
  S._cxSet({ look: async (q) => { asked.push(q); return clean(q); } });
  now += 3600e3; await S.cxRun(() => now); expect(asked).toEqual([]);
  now += 20 * 3600e3; await S.cxRun(() => now); expect(asked).toEqual(["glass rivers", "paper moons band", "glass repair"]);
  expect(S.cxOff()).toEqual([]);
  expect(S.cxSend({ kp: 1 })).toEqual({ kp: 1, at: expect.any(Number) }); expect(S.cxSend({ kp: 1, at: 5 })).toEqual({ kp: 1, at: 5 });
  now += 7 * 86400e3; asked = []; await S.cxRun(() => now); expect(asked.length).toBe(7);
});

test("exam: a search that is down stops the run, counts nothing and goes on where it was; one bad search is skipped", async () => {
  S._cxSet({ reset: 1, set: SET, look: async () => { throw new Error("search answered 503, 0 results"); }, gap: 0 });
  await S.cxRun(() => 1e12);
  expect(S.probeStatus().m165).toMatchObject({ st: "search failed", n: "0/7", off: [] });
  const ok = world(true); let bad = 0;
  S._cxSet({ look: async (q) => { if (q === "glass repair" && bad++ < 9 && bad % 3) throw new Error("x"); return ok(q); } });
  await S.cxRun(() => 1e12);
  expect(S.probeStatus().m165).toMatchObject({ st: "done", off: ["band"] });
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
  expect(A.cardGood(g, "lodash")).toBe("cut package"); // task 241: package cards are cut (its description's last word made it a product before)
  const r = A.srcGlance({ name: "redis", what: "in-memory database", facts: [{ k: "Stars", v: "68k" }], src: { t: "GitHub", u: "https://github.com/redis/redis" } }, "redis");
  expect(A.glanceKind(r)).toBe("repo");
  expect(A.cardGood(r, "redis", "", ["repo"])).toBe("off repo");
  expect(A.cardGood(r, "redis", "", ["film"])).toBe("");
});

// task 176: the exam's medication kind showed 0/6 and repo/package/software mostly no card: Wikidata types medicines
// "chemical compound" / "group of stereoisomers" and open programs only "free software", no card kind (feed probe.m165,
// v441; the PC's rows: every medication row "m"). FAILS on v441 (type "", no `none` on the feed).
test("card kinds: medicines by their ATC code, free software and libraries are software, after the subclass walk; a specific type wins", () => {
  const snak = (value) => ({ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value } } }), item = (id) => snak({ "entity-type": "item", id });
  const ibu = { claims: { P31: [item("Q113145171")], P267: [snak("M01AE01")], P2175: [item("Q81938")] }, sitelinks: { enwiki: { title: "Ibuprofen" } } };
  expect(S.kpPlan(ibu).type).toBe(""); // first look: kpCard then walks the subclasses
  expect(S.kpPlan(ibu, {})).toMatchObject({ type: "medication", rows: [{ k: "Used for" }] });
  expect(S.kpPlan({ claims: { P31: [item("Q59199015")], P2175: [item("Q1")] } }, {}).type).toBe(""); // no ATC code: not a medicine card
  const nvim = { claims: { P31: [item("Q341"), item("Q80592893")], P348: [snak("0.11.5")] } };
  expect(S.kpPlan(nvim, {}).type).toBe("software");
  expect(S.kpPlan({ claims: { P31: [item("Q341"), item("Q7889")] } }, {}).type).toBe("game");
  expect(S.kpPlan({ claims: { P31: [item("Q783866")] } }, { Q783866: ["Q188860"] }).type).toBe("software"); // Lodash: JavaScript library
});

test("exam: a row with no card says the step that dropped it, and the feed counts them per kind (`none`)", async () => {
  const typeless = { ...song("Glass Rivers"), type: "" };
  const o = {};
  expect(S.smCard("glass rivers", at("Glass Rivers"), typeless, null, null, o)).toBe(null);
  expect(o.lost).toBe("no kind/no page data");
  const o2 = {};
  expect(S.smCard("glass rivers", at("Glass Rivers"), null, null, null, o2)).toBe(null);
  expect(o2.lost).toBe("no data/no page data");
  const row = { q: "glass rivers", want: ["glass rivers"] };
  expect(S.cxCode("song", row, null, [], "no kind")).toBe("m:no kind");
  expect(S.cxCode("song", row, null, [])).toBe("m");
  const dir = fs.mkdtempSync(`${os.tmpdir()}/cx-`);
  S._setDegoog({}, dir); S.ctrLoad(); S._probeSet({ idle: 0, gap: 0 });
  S._cxSet({ reset: 1, set: "# band\nglass rivers|glass rivers\npaper moons band|paper moons\n-glass repair", look: async (q) => ({ all: at(q), kp: q === "glass rivers" ? typeless : q === "paper moons band" ? song("Paper Moons") : null, prod: null, vs: null }), gap: 0 });
  await S.cxRun(() => 1e12);
  const m = S.probeStatus().m165;
  expect(m.none).toEqual({ band: { "no kind/no page data": 1 } });
  expect(m.k.band).toBe("show 1/2 ai 0 none 1 | wrong 0/3");
  expect(m.v).toBe(7);
});

// task 230: smCard on a name with several meanings (scored chips) reaches meanLead: it must be a shared name, not "not defined"
test("smCard on a name with several meanings runs meanLead without error", () => {
  const kp = { ...song("Ada Vell"), alts: [{ id: "Q1", label: "Ada Vell", desc: "song by The Quills", wiki: "Ada Vell" }, { id: "Q2", label: "Ada Vell", desc: "American singer", wiki: "Ada Vell (singer)" }], ms: { Q1: 0.8, Q2: 0.2 } };
  const o = {};
  expect(() => S.smCard("ada vell", at("Ada Vell"), kp, null, null, o)).not.toThrow();
  expect(typeof S.meanLead).toBe("function");
});
