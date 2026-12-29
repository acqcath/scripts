// Task 328 (Alex, named by task 321: "macbook air m3 vs dell xps 13 price and weight" had only Apple and store pages in
// the top 8, no Dell page and no comparison page): an X-vs-Y search whose top 8 never names one side gets that side in,
// a page naming both sides first; a top that names both sides, or a search that is no comparison, keeps Google's order.
import { test, expect } from "bun:test";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");
const R = (url, g, title, snippet = "") => ({ url, title, snippet, score: 10, ctBase: 10, ctPos: g == null ? { bing: 3 } : { startpage: g } });
// 8 Google-ranked pages about side A (and stores), then what lies further down
const one = (a, extra) => [
  R(`https://${a.site}/`, 0, `${a.name} - official site`), R(`https://${a.site}/specs`, 1, `${a.name} technical specifications`),
  R("https://shop1.example/p/1", 2, `${a.name} price and deals`), R("https://shop2.example/item/2", 3, `Buy ${a.name} online`),
  R("https://review.example/a", 4, `${a.name} review: still worth it`), R("https://tech.example/a", 5, `${a.name} hands-on`),
  R("https://shop3.example/a", 6, `${a.name} | Best Price`), R("https://wiki.example/a", 7, `${a.name} - Wikipedia`),
  R("https://forum.example/t/a", 8, `${a.name} battery question`), R("https://shop4.example/a", 9, `${a.name} refurbished`), ...extra];
const C = [
  ["macbook air m3 vs dell xps 13 price and weight", { name: "Apple MacBook Air M3", site: "apple.example" }, "dell xps 13", [R("https://www.dell.example/xps-13-laptop", 11, "XPS 13 Laptop | Dell"), R("https://www.notebookcheck.example/MacBook-Air-M3-vs-Dell-XPS-13.html", null, "MacBook Air M3 vs Dell XPS 13: which is lighter?")]],
  ["iphone 16 pro vs pixel 9 pro camera", { name: "iPhone 16 Pro", site: "apple.example" }, "pixel 9 pro", [R("https://store.google.example/pixel_9_pro", 12, "Pixel 9 Pro - Google Store")]],
  ["galaxy s24 ultra versus oneplus 12 battery", { name: "Samsung Galaxy S24 Ultra", site: "samsung.example" }, "oneplus 12", [R("https://www.oneplus.example/12", 10, "OnePlus 12 | Smooth beyond belief")]],
  ["sony wh-1000xm5 vs bose quietcomfort ultra", { name: "Sony WH-1000XM5", site: "sony.example" }, "bose quietcomfort ultra", [R("https://www.bose.example/qc-ultra-headphones", null, "Bose QuietComfort Ultra Headphones")]],
  ["ps5 vs xbox series x which is better", { name: "PlayStation 5 (PS5)", site: "playstation.example" }, "xbox series x", [R("https://www.xbox.example/consoles/xbox-series-x", 14, "Xbox Series X | Xbox")]],
  ["rtx 4070 vs rx 7800 xt 1440p", { name: "NVIDIA GeForce RTX 4070", site: "nvidia.example" }, "rx 7800 xt", [R("https://www.amd.example/radeon-rx-7800-xt", 13, "AMD Radeon RX 7800 XT graphics card")]],
  ["kindle paperwhite vs kobo clara 2e", { name: "Kindle Paperwhite", site: "amazon.example" }, "kobo clara 2e", [R("https://www.kobo.example/clara-2e", null, "Kobo Clara 2E eReader")]],
  ["thinkpad x1 carbon vs macbook pro 14", { name: "Lenovo ThinkPad X1 Carbon", site: "lenovo.example" }, "macbook pro 14", [R("https://www.apple.example/macbook-pro-14", 15, "MacBook Pro 14-inch - Apple")]],
  ["garmin forerunner 265 vs apple watch series 9 for running", { name: "Garmin Forerunner 265", site: "garmin.example" }, "apple watch series 9", [R("https://www.apple.example/apple-watch-series-9", 10, "Apple Watch Series 9 - Apple")]],
  ["dyson v15 vs shark stratos vacuum", { name: "Dyson V15 Detect", site: "dyson.example" }, "shark stratos", [R("https://www.sharkclean.example/stratos", 16, "Shark Stratos Cordless Vacuum")]],
];
const sides = (q) => S.vsSides(q);
const both = (q, list) => { const top = list.filter((r) => !r.visual).slice(0, 8); return sides(q).every((s) => top.some((r) => S.vsNames(r, s))); };
const google = (rs) => [...rs].sort((a, b) => (a.ctPos.startpage ?? 99) - (b.ctPos.startpage ?? 99)); // main's order: Google's

test("task 328: 10 made-up comparisons get both products into the top 8 (before: one side only)", () => {
  let before = 0, after = 0;
  for (const [q, a, b, extra] of C) {
    const rs = one(a, extra);
    expect(sides(q).some((s) => s.join(" ").startsWith(b))).toBe(true); // a trailing word ("battery") may ride along: 2 of 3 still names it
    if (both(q, google(rs))) before++;
    const r = { results: rs.map((x) => ({ ...x })) };
    S.googleLead(r, q);
    if (both(q, r.results)) after++; else console.log("missed", q, r.results.map((x) => x.title));
    // the page naming both sides is the one that moves when there is one
    if (/notebookcheck/.test(extra.map((x) => x.url).join())) expect(r.results.slice(0, 8).some((x) => /notebookcheck/.test(x.url))).toBe(true);
    // Google's own top 2 keep their places
    expect(r.results.slice(0, 2).map((x) => x.url)).toEqual(google(rs).slice(0, 2).map((x) => x.url));
  }
  console.log(`task 328: both products in the top 8: before ${before}/10, after ${after}/10`);
  expect(before).toBe(0);
  expect(after).toBe(10);
});

test("task 328: a top 8 that names both sides, or a search that is no comparison, keeps Google's order", () => {
  const a = { name: "MacBook Air M3", site: "apple.example" };
  const covered = one(a, [R("https://www.dell.example/xps-13", 11, "Dell XPS 13")]);
  covered[5] = R("https://tech.example/cmp", 5, "MacBook Air M3 vs Dell XPS 13 compared");
  for (const [q, rs] of [["macbook air m3 vs dell xps 13", covered], ["macbook air m3 price and weight", one(a, [R("https://www.dell.example/xps-13", 11, "Dell XPS 13")])], ["light laptops weight chart", one(a, [R("https://www.dell.example/xps-13", 11, "Dell XPS 13")])]]) {
    const r = { results: rs.map((x) => ({ ...x })) };
    S.googleLead(r, q);
    expect(r.results.map((x) => x.url)).toEqual(google(rs).map((x) => x.url));
  }
  // the missing side nowhere in the list: nothing moves, nothing is fetched
  const none = one(a, []);
  const r = { results: none.map((x) => ({ ...x })) };
  S.googleLead(r, "macbook air m3 vs dell xps 13");
  expect(r.results.map((x) => x.url)).toEqual(google(none).map((x) => x.url));
  // sides are the words next to "vs", cut at a joining word
  expect(sides("which is better macbook air m3 vs dell xps 13 price and weight")).toEqual([["macbook", "air", "m3"], ["dell", "xps", "13", "price"]]);
  expect(sides("iphone vs android for kids")).toEqual([["iphone"], ["android"]]);
  expect(sides("vs code")).toEqual([]);
});
