// task 75: Google's own correction, read from the Startpage answer degoog already fetches, used as evidence (the
// results must back it, and a word the web knows as typed is never changed)
import { test, expect } from "bun:test";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");

const R = (title, snippet, url) => ({ title, snippet, url });
// 10 results, 3 of them about what was meant (too few for the results-only check, meantFrom, which needs 4 and half)
const few = (meant) => [
  ...Array.from({ length: 3 }, (_, i) => R(`${meant} degree guide ${i}`, `study ${meant} online`, `https://m${i}.example`)),
  ...Array.from({ length: 7 }, (_, i) => R(`Unrelated page ${i}`, "something else entirely", `https://u${i}.example`)),
];
const sp = (o) => `<html>\nReact.createElement(UIStartpage.AppSerpWeb, ${JSON.stringify({ render: { presenter: { regions: o } } })}),\n</html>`;

test("gspFrom: the correction from the mainline spellsuggest block only (SA22), never result text, only close to the typed search", () => {
  const block = { mainline: [{ display_type: "spellsuggest-google", results: [{ query: "psychology degree" }] }, { display_type: "web-google", results: [{ title: "psychology degree", description: "sikology" }] }] };
  expect(S.gspFrom({ render: { presenter: { regions: block } } }, "sikology degree").to).toBe("psychology degree");
  const sug = (t) => ({ render: { presenter: { regions: { mainline: [{ display_type: "spellsuggest-google", results: [{ query: t }] }] } } } });
  expect(S.gspFrom(sug("<b>receive</b> package"), "recieve package").to).toBe("receive package");
  expect(S.gspFrom(sug("how to make pancakes"), "how tomake pancakes").to).toBe("how to make pancakes"); // spacing
  expect(S.gspFrom({ render: { spellingCorrection: { text: "receive package" } } }, "recieve package")).toBe(null); // only the one real place
  // a web block's results are never read as a spelling, however close
  expect(S.gspFrom({ render: { presenter: { regions: { mainline: [{ display_type: "web-google", results: [{ title: "psychology degree", spelling: "psychology degree" }] }] } } } }, "sikology degree")).toBe(null);
  // far from the typed search / the typed search itself / another search entirely
  expect(S.gspFrom(sug("cheap flights to paris"), "sikology degree")).toBe(null);
  expect(S.gspFrom(sug("sikology degree"), "sikology degree")).toBe(null);
  expect(S.gspFrom(sug("psychology degree online free"), "sikology degree")).toBe(null);
  expect(S.gspFrom(null, "x")).toBe(null);
});

test("gspBacked: Google corrects AND the results back it; a word the web knows as typed stays", () => {
  const common = (w) => ["degree", "of", "mind", "peace", "piece", "how", "to", "make", "face", "book"].includes(w);
  expect(S.meantFrom("sikology degree", few("psychology"), common)).toBe(null); // the results alone fall short
  expect(S.gspBacked("sikology degree", "psychology degree", few("psychology"), common)).toBe("psychology degree");
  // results that don't use the corrected word: no
  expect(S.gspBacked("sikology degree", "psychology degree", few("biology"), common)).toBe(null);
  // the results use the typed word too (a niche word the web knows): no
  const both = few("psychology").map((r, i) => (i > 7 ? { ...r, title: "sikology podcast" } : r));
  expect(S.gspBacked("sikology degree", "psychology degree", both, common)).toBe(null);
  // an everyday word is never changed ("peace of mind" stays, whatever Google says)
  const pc = Array.from({ length: 6 }, (_, i) => R(`piece of mind ${i}`, "piece", `https://p${i}.example`));
  expect(S.gspBacked("peace of mind", "piece of mind", pc, common)).toBe(null);
  // spacing, both ways, backed by the results
  const ff = Array.from({ length: 6 }, (_, i) => R(`Facebook log in ${i}`, "facebook", `https://f${i}.example`));
  expect(S.gspBacked("face book login", "facebook login", ff, common)).toBe("facebook login");
  const hm = Array.from({ length: 6 }, (_, i) => R(`How to make pancakes ${i}`, "", `https://h${i}.example`));
  expect(S.gspBacked("how tomake pancakes", "how to make pancakes", hm, common)).toBe("how to make pancakes");
  // fewer than 5 results: no opinion
  expect(S.gspBacked("sikology degree", "psychology degree", few("psychology").slice(0, 4), common)).toBe(null);
  // task 78: why it was refused, for the probe's `gb`
  const w = (q, to, rs) => { const o = {}; S.gspBacked(q, to, rs, common, o); return o.why; };
  expect(w("sikology degree", "psychology degree", few("psychology").slice(0, 4))).toBe("docs4");
  expect(w("peace of mind", "piece of mind", pc)).toBe("common:peace");
  expect(w("where to by shoes", "where to buy shoes", pc)).toBe("short:by");
  expect(w("sikology degree", "psychology degree", few("biology"))).toMatch(/^t0c0:sikology$/);
  expect(w("sikology degree", "psychology degree", few("psychology"))).toMatch(/^t0c\d+$/);
  // task 84: counts from probe m75 v2 gb (typed word on tn of the top 10, corrected word on cn)
  const tc = (typed, meant, tn, cn) => Array.from({ length: 10 }, (_, i) =>
    R(`page ${i} ${i < tn ? typed : ""} ${i >= 10 - cn ? meant : ""} tracking`, "about it", `https://t${i}.example`));
  expect(S.gspBacked("recieve tracking", "receive tracking", tc("recieve", "receive", 3, 6), common)).toBe("receive tracking"); // t3c6: now switches
  expect(S.gspBacked("restraunt tracking", "restaurant tracking", tc("restraunt", "restaurant", 0, 1), common)).toBe(null); // t0c1
  expect(S.gspBacked("dyabeetus tracking", "diabeetus tracking", tc("dyabeetus", "diabeetus", 8, 0), common)).toBe(null); // t8c0
  expect(S.gspBacked("sikology tracking", "sociology tracking", tc("sikology", "sociology", 2, 3), common)).toBe(null); // under 2x
  expect(S.gspBacked("sikology tracking", "sociology tracking", tc("sikology", "sociology", 4, 9), common)).toBe(null); // typed on 4: the web knows it
  expect(w("dyabeetus tracking", "diabeetus tracking", tc("dyabeetus", "diabeetus", 8, 0))).toBe("t8c0:dyabeetus");
  // task 224 (m75 v3): the corrected word on fewer than 3 pages counts the pages with its plural too (restraunt)
  const pl = (typed, one, many, tn) => Array.from({ length: 10 }, (_, i) => R(`page ${i} ${i < tn ? typed : ""} ${i === 9 ? one : i >= 7 ? many : ""} tracking`, "about it", `https://q${i}.example`));
  expect(S.gspBacked("restraunt tracking", "restaurant tracking", pl("restraunt", "restaurant", "restaurants", 0), common)).toBe("restaurant tracking"); // c1 + 2 plural = 3
  expect(w("restraunt tracking", "restaurant tracking", pl("restraunt", "restaurant", "restaurants", 0))).toBe("t0c3");
  expect(S.gspBacked("restraunt tracking", "restaurant tracking", tc("restraunt", "restaurant", 0, 1), common)).toBe(null); // no plural pages: still refused
  expect(S.gspBacked("dyabeetus tracking", "diabeetus tracking", pl("dyabeetus", "diabeetus", "diabeetuses", 8), common)).toBe(null); // typed on 8: refused
});

test("Startpage Web is wrapped only to read Google's correction; meantSwap switches on it with the undo line", async () => {
  S._gspClear();
  const body = sp({ mainline: [{ display_type: "spellsuggest-google", results: [{ query: "psychology degree" }] }, { display_type: "web-google", results: [] }] });
  const out = [{ url: "https://a.example", title: "a" }];
  const e = { name: "Startpage", async executeSearch(q, p, t, context) { await (await context.fetch("https://www.startpage.com/sp/search?query=x")).text(); return out; } };
  expect(S.mtWrap(e, "startpage")).toBe(true);
  const n0 = S.MEANT.gn, g0 = S.MEANT.g;
  expect(await e.executeSearch("sikology degree", 1, "any", { fetch: async () => new Response(body) })).toBe(out);
  expect(S.MEANT.gn).toBe(n0 + 1);
  expect(S.MEANT.g).toBe(g0 + 1);
  expect(S.MEANT.gk).toContain("spellsuggest-google");
  expect(S.gspGet("Sikology  degree")).toBe("psychology degree");
  expect(S.mtStatus().startpage).toBeUndefined(); // not counted as a video/science engine
  // page 2 isn't read
  await e.executeSearch("fizzics formulas", 2, "any", { fetch: async () => new Response(body.replace("psychology degree", "physics formulas")) });
  expect(S.gspGet("fizzics formulas")).toBe(null);
  // the hook: results alone fall short, Google's correction backed by them switches
  const asked = [];
  const hs = async (p) => { asked.push(p.query); return { results: few("psychology") }; };
  const res = { results: few("psychology") };
  const sw = S.MEANT.gsw;
  await S.meantSwap(res, "sikology degree", { type: "web" }, hs);
  expect(asked).toEqual(["psychology degree"]);
  expect(res.ctMeant).toEqual({ q: "sikology degree", to: "psychology degree" });
  expect(S.MEANT.gsw).toBe(sw + 1);
  // no correction from Google: nothing
  const res2 = { results: few("psychology") };
  await S.meantSwap(res2, "fizzics formulas", { type: "web" }, hs);
  expect(res2.ctMeant).toBe(undefined);
  expect(S.gspWhy("fizzics formulas")).toBe("nog"); // task 151: the probe's gb says Google's correction wasn't in hand
});

test("m75: the misspelling set runs on the PC and reports Google's correction and what degoog searched", () => {
  expect(S.MEAS.m75.q.some((q) => S.MEAS.m75.e[q] !== q)).toBe(true); // misspellings with their intended search
  expect(S.measTypo("grookie pokemon", { ctMeant: { q: "grookie pokemon", to: "grookey pokemon" } }, "grookey pokemon")).toMatch(/^ok g:\S+ d:grookey pokemon( b:\S+)?$/);
  expect(S.measTypo("zenodo", {}, "zenodo")).toBe("ok g:- d:zenodo");
  expect(S.measTypo("loose weight fast", {}, "lose weight fast")).toBe("x g:- d:loose weight fast");
  const st = S.probeStatus().m75;
  expect(typeof st.v).toBe("string");
  expect(st.n).toBe(0);
  expect(st.gb).toEqual({});
});

test("task r20261231.2: Startpage's block page is reported as blocked, not a parse error", async () => {
  const page = "<html><head><title>Startpage Blocked</title></head><body><a href=\"/sp/captcha-block\">x</a></body></html>";
  const ctxe = { engineError: (status, message) => Object.assign(new Error(message), { status }), fetch: async () => new Response(page) };
  const e = { name: "Startpage", async executeSearch(q, p, t, context) { await (await context.fetch("https://www.startpage.com/sp/search?query=x")).text(); throw context.engineError("parse_error", "Startpage returned a page without parseable results"); } };
  S.mtWrap(e, "startpage");
  let err; try { await e.executeSearch("x", 1, "any", ctxe); } catch (x) { err = x; }
  expect(err.status).toBe("blocked");
  // an ordinary unreadable page stays a parse error
  const e2 = { name: "Startpage", async executeSearch(q, p, t, context) { await (await context.fetch("https://www.startpage.com/sp/search?query=x")).text(); throw context.engineError("parse_error", "Startpage returned a page without parseable results"); } };
  S.mtWrap(e2, "startpage");
  try { await e2.executeSearch("x", 1, "any", { ...ctxe, fetch: async () => new Response("<html>hello</html>") }); } catch (x) { err = x; }
  expect(err.status).toBe("parse_error");
});
