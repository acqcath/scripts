// v212 speed (NEXT task 19): where the wait is, measured; the product card's page reads shared, never done twice
import { test, expect } from "bun:test";
import fs from "fs";
import os from "os";
import path from "path";
const S = await import("../files/index.js");

test("speed: the hook's parts and the page's timings become p50/p90 per tab and device; probes and cached tabs stay out", () => {
  const r = { results: [], engineTimings: [{ name: "Bing", time: 150 }, { name: "Startpage", time: 520 }] };
  S.spdHook(r, { type: "web" }, "", 700, { meant: 0, rank: 600, widen: 0 });
  expect(r.ctT).toEqual({ e: 520, h: 700 }); // the page reads this from the answer
  const pr = { results: [], engineTimings: [{ name: "Bing", time: 9000 }] };
  S.spdHook(pr, { type: "web" }, "probe", 9000, { meant: 0, rank: 0, widen: 0 });
  expect(pr.ctT.e).toBe(9000);
  S.spdHook({ results: [], engineTimings: [] }, { type: "images", page: 2 }, "", 40, { meant: 0, rank: 30, widen: 0 });
  S.spdPage({ ty: "web", dev: "phone", first: 1400, box: 7000, net: 1100, e: 520, h: 700, kb: 60, load: 2600, kpLate: 1 });
  S.spdPage({ ty: "web", dev: "phone", first: 90, box: 90, hit: 1 });
  S.spdPage({ ty: "weird<x>", dev: "tv", first: 10 });
  const st = S.spdStatus();
  expect(st.srv.web.n).toBe(1); // the probe search isn't counted
  expect(st.srv.web.e).toEqual([520, 520]);
  expect(st.srv.web.rank).toEqual([600, 600]);
  expect(st.srv["images+"].n).toBe(1); // page 2+ apart from first pages
  expect(st.pg["web|phone"]).toMatchObject({ n: 2, hit: 1, kpLate: 1, first: [1400, 1400], box: [7000, 7000], load: [2600, 2600] });
  expect(st.pg["weirdx|pc"].n).toBe(1);
  expect(S.pct([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9)).toBe(10);
  expect(S.pct([], 0.5)).toBe(null);
});

test("speed: the page's product ask joins the results hook's run for the same search instead of reading its pages again", async () => {
  let reads = 0;
  const prod = `<title>Quorvex Lamp 9</title><script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Quorvex Lamp 9", brand: "Quorvex", offers: { price: "49.00", priceCurrency: "USD" } })}</script>`;
  S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-spd-")), fetch: async (u) => { reads++; await new Promise((r) => setTimeout(r, 30)); return new Response(/shop/.test(u) ? prod : "<title>Quorvex Lamp 9 review</title><p>text</p>", { status: 200 }); } });
  const ok = () => Promise.resolve(true);
  const hook = ["https://shop.example/q9", "https://b.example/1", "https://c.example/2", "https://d.example/3"];
  const a = S.productFor("quorvex lamp 9", hook, ok);
  const b = S.productFor("quorvex lamp 9", hook.slice(0, 3), ok); // the page's own list: a part of the hook's
  const [va, vb] = await Promise.all([a, b]);
  expect(vb).toEqual(va);
  expect(reads).toBeLessThanOrEqual(hook.length);
  // a list with a page the hook's run never read is read on its own
  const before = reads;
  await S.productFor("quorvex lamp 9", ["https://e.example/9", ...hook.slice(0, 2)], ok);
  expect(reads).toBeGreaterThan(before);
});

// Alex's complaint ("its incredibly slow"), as a permanent check: page-1 Web results never wait for the top box's
// card / product data. Fails on v212 (the hook held them up to 1.6 s for slow product pages / Wikidata).
test("speed: results go out when the reranker is done, not when the slow card/product reads are", async () => {
  const real = globalThis.fetch;
  const slow = (ms) => new Promise((r) => setTimeout(r, ms));
  const prod = `<title>Quorvex Lamp 9</title><script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Quorvex Lamp 9", brand: "Quorvex", offers: { price: "49.00", priceCurrency: "USD" } })}</script>`;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/rank")) { await slow(40); return new Response(JSON.stringify({ s: [0.9, 0.8, 0.7, 0.6], ms: 40 })); }
    if (u.includes("ct-vision")) return new Response("", { status: 404 });
    await slow(1500); // result pages, Wikidata: slow
    return new Response(/shop2/.test(u) ? prod : "<title>Quorvex Lamp 9 review</title><p>text</p>", { status: 200 });
  };
  const S2 = await import("../files/index.js");
  S2._setVis("http://ct-vision:8077");
  S2.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-spd2-")), fetch: globalThis.fetch });
  try {
    const r = { results: ["https://shop2.example/q9", "https://b2.example/1", "https://c2.example/2", "https://d2.example/3"].map((url, i) => ({ url, title: `Quorvex Lamp 9 ${i}`, snippet: "A lamp." })), engineTimings: [{ name: "Bing", time: 150, resultCount: 4, status: "ok" }] };
    const t0 = Date.now();
    await globalThis.__ctResults(r, "quorvex lamp 9", { type: "web" });
    const took = Date.now() - t0;
    expect(took).toBeLessThan(700); // v212 waited ~1500 ms here
    expect(r.ctAi).toBe(1); // the reranker's part is still waited for
    expect(r.ctT.h).toBeLessThan(700);
    expect(S2.spdStatus().late).toBeGreaterThan(0);
  } finally { globalThis.fetch = real; }
}, 10000);
