// Task 163 (⚑ 1797743732691): joined words, informal and by-ear spelling, typos and plurals read together, the results
// decide. Test set: public searches written by hand with the right reading (typo163.json.gz: broken / keep, plus the
// part of the SymSpell lists they need). The results here are made up (the right words, or the typed name); eight
// searches were also run on the real web, their titles are in the second test.
import { test, expect } from "bun:test";
import fs from "node:fs";
import zlib from "node:zlib";
import * as S from "../files/index.js";
const D = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL("./fixtures/typo163.json.gz", import.meta.url))).toString());
const on = () => { S._typoSet(D.words, D.pairs, [], D.names); S._typoSug(() => []); S._gspClear(); };
const off = () => { S._typoSug(null); S._typoSet(null); };
const page = (t) => Array.from({ length: 8 }, (_, i) => ({ title: `${t} number ${i}`, snippet: i % 2 ? `all about ${t}` : "", url: `https://p${i}.example/` }));
const run = async (q, rs) => {
  let again = 0;
  const c = await S._typoCheck(q), res = { results: rs };
  await S.meantSwap(res, c.fix || q, { type: "web" }, async () => { again++; return { results: rs }; });
  return { to: (res.ctMeant && res.ctMeant.to) || c.fix || q, forced: c.fix, again };
};

test("typo 163: 90%+ of the broken searches are read right, no right one is changed, none before its results", async () => {
  on();
  try {
    const bad = [], hurt = [], ms = [];
    S._localFix("warm upp");
    for (const [q, g] of D.broken) { const ok = g.split("/"), t = performance.now(); S._localFix(q); ms.push(performance.now() - t); const r = await run(q, page(ok[0])); if (!ok.includes(r.to)) bad.push(`${q} -> ${r.to}`); }
    for (const q of D.keep) { const r = await run(q, page(q)); if (r.to !== q || r.forced) hurt.push(`${q} -> ${r.to}`); }
    ms.sort((a, b) => a - b);
    if (process.env.CT_SHOW) console.log(D.broken.length, "broken,", bad.length, "missed", bad, D.keep.length, "right,", hurt.length, "changed", hurt, "ms p50/p90/max", [0.5, 0.9, 0.999].map((x) => ms[Math.floor(ms.length * x)].toFixed(1)));
    expect(D.broken.length + D.keep.length).toBeGreaterThan(300);
    expect(D.keep.length * 2).toBeGreaterThanOrEqual(D.broken.length + D.keep.length - 10);
    expect(bad.length / D.broken.length).toBeLessThan(0.1);
    expect(hurt).toEqual([]);
  } finally { off(); }
}, 60000);

test("typo 163: real result titles: understood by the engines = that reading, without a second search; names stay", async () => {
  on();
  const T = (xs) => xs.map((x) => ({ title: x[0], snippet: "", url: `https://${x[1]}/` }));
  try {
    const atom = T([["Refillable Travel Atomizer Set", "www.sharperimage.com"], ["creed refillable travel perfume atomizer", "bluemercury.com"], ["refillable perfume atomiser black", "shop.app"], ["perfume travel atomizer", "www.fragrancex.com"], ["refillable travel cologne sprayer", "hawthorne.co"], ["travel perfume atomizers", "www.scento.com"], ["recomendations for a refillable travel atomizer", "www.badgerandblade.com"]]);
    expect(S.readMeant("travelatomizer refillable", atom, S._localFix("travelatomizer refillable"))).toBe("travel atomizer refillable");
    const brite = T([["Lite Brite", "en.wikipedia.org"], ["Lite Brite Toys", "www.ebay.com"], ["Lite-Brite", "www.target.com"], ["Lite Brite", "www.ifixit.com"], ["mini lite brite", "camp.com"], ["lite bright", "www.safariltd.com"]]);
    expect(S.readMeant("litebrite toy", brite, S._localFix("litebrite toy"))).toBe(null);
    const buy = T([["Best Buy Tech Fest Sale", "www.bestbuy.com"], ["optimum tv", "bestbuy.com"], ["best buy tv deals", "www.digitaltrends.com"], ["at best buy", "www.rtings.com"], ["Best Buy", "www.dealnews.com"]]);
    expect(S.readMeant("bestbuy tv", buy, S._localFix("bestbuy tv"))).toBe(null);
    // the results hold neither: as typed
    const back = T([["back strengthening exercises", "mindbodygreen.com"], ["Back exercises", "www.commonspirit.org"], ["bodyweight back exercises", "sweat.com"], ["Back press", "healthlinkbc.ca"], ["best back exercises", "www.hss.edu"]]);
    expect(S.readMeant("backpane exercises", back, S._localFix("backpane exercises"))).toBe(null);
    // the plural of letters is never a slip
    expect(S._localFix("pcbs manufacturer").words.filter((x) => x.w === "pcbs")).toEqual([]);
  } finally { off(); }
});

test("typo 163: the reading holds on the other tabs, the AI answer is one job for both spellings, Search instead ends it", async () => {
  on();
  try {
    const q = "wirelesmouse quiet"; // two broken things in one word
    // the reading is not close enough in letters for the older check: common words far apart on the pages
    const rs = Array.from({ length: 8 }, (_, i) => ({ title: `Mouse, silent and wireless ${i}`, snippet: i < 3 ? "a wireless mouse that is quiet" : "", url: `https://m${i}.example/` }));
    let n = 0;
    const web = { results: rs };
    await S.meantSwap(web, q, { type: "web" }, async () => { n++; return { results: rs }; });
    expect(web.ctMeant).toEqual({ q, to: "wireless mouse quiet" });
    expect(n).toBe(0);
    expect(web.results).toBe(rs);
    const img = { results: [] };
    await S.meantSwap(img, q, { type: "images" }, null);
    expect(img.ctMeant).toEqual({ q, to: "wireless mouse quiet" });
    expect(S.readAs(q)).toBe("wireless mouse quiet");
    S.keepOnce(q);
    expect(S.readAs(q)).toBe("");
    const kept = { results: rs };
    await S.meantSwap(kept, q, { type: "web" }, async () => ({ results: rs }));
    expect(kept.ctMeant).toBe(undefined);
    S.KEPT.delete(q);
  } finally { off(); }
});
