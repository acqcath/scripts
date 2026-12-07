// v196 blocked sites (NEXT task 4): detect, skip in memory, read the next result instead; made-up pages only
import { test, expect } from "bun:test";
import fs from "fs";
import os from "os";
import path from "path";
const S = await import("../files/index.js");
test("blocked: refusals and robot checks, not ordinary pages", () => {
  for (const st of [401, 403, 429, 503]) expect(S.pageBlocked(st, "")).toBe(true);
  expect(S.pageBlocked(404, "")).toBe(false);
  expect(S.pageBlocked(0, "")).toBe(false);
  expect(S.pageBlocked(200, "<title>Just a moment...</title>")).toBe(true);
  expect(S.pageBlocked(200, '<title>quillmart.example</title><script src="https://ct.captcha-delivery.com/c.js"></script>')).toBe(true);
  expect(S.pageBlocked(200, "<title>Pardon Our Interruption</title>", "Zorblax Widget 3000")).toBe(true);
  // the result's own title names the phrase: a page about the error, not a robot check
  expect(S.pageBlocked(200, "<title>Fix Access Denied errors | Help</title>", "How to fix Access Denied errors")).toBe(false);
  // title sharing no word with the result's title = served something else
  expect(S.pageBlocked(200, "<title>Welcome</title>", "Zorblax Widget 3000 review")).toBe(true);
  expect(S.pageBlocked(200, "<title>Zorblax Widget 3000 | Quillmart</title>", "Zorblax Widget 3000 review")).toBe(false);
  expect(S.pageBlocked(200, "<title>Welcome</title>")).toBe(false); // no result title known: only the challenge rules
});
test("blocked: a host is skipped for the median gap between its blocks, and forgotten on an answer", () => {
  S._blkReset();
  const m = 60000;
  S.hostMark("a.example", true, 0);
  expect(S.hostBlocked("a.example", 29 * m)).toBe(true);
  expect(S.hostBlocked("a.example", 31 * m)).toBe(false); // first block: 30 min
  S.hostMark("a.example", true, 100 * m);
  expect(S.hostBlocked("a.example", 199 * m)).toBe(true); // gap 100 min -> skipped 100 min
  expect(S.hostBlocked("a.example", 201 * m)).toBe(false);
  S.hostMark("a.example", false, 300 * m);
  S.hostMark("a.example", true, 400 * m);
  expect(S.hostBlocked("a.example", 431 * m)).toBe(false); // history forgotten: back to 30 min
  expect(S.blkStatus(400 * m)).toEqual({ pr: { alt: "0/0", altP: "0/0", base: "0/0" }, hosts: 1, blocked: "3/4", skipped: 0, alt: "0/0", altP: "0/0", base: "0/0" });
});
test("blocked: the product panel reads the next result in a blocked store's place", async () => {
  S._blkReset();
  const prod = (name, extra) => `<title>${name}</title><script type="application/ld+json">${JSON.stringify({ "@type": "Product", name, brand: "Zorblax", ...extra })}</script>`;
  const seen = [];
  S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-blk-")), fetch: async (u) => {
    seen.push(u);
    if (/store1/.test(u)) return new Response("<title>Just a moment...</title>", { status: 200 });
    return new Response(prod("Zorblax Widget 3000", { releaseDate: "2025-03-01", aggregateRating: { ratingValue: 4.5, ratingCount: 20 } }), { status: 200 });
  } });
  const ok = () => Promise.resolve(true);
  const us = ["https://store1.example/w", ...[2, 3, 4, 5, 6, 7].map((i) => `https://s${i}.example/w`)];
  const v = await S.productFor("zorblax widget 3000", us, ok, us.map(() => "Zorblax Widget 3000"));
  expect(v && v.name).toBe("Zorblax Widget 3000");
  expect(S.hostBlocked("store1.example")).toBe(true);
  expect(S.blkStatus()).toMatchObject({ alt: "1/1", altP: "1/1" });
  seen.length = 0;
  await S.productFor("zorblax widget 3000 again", us, ok);
  expect(seen).not.toContain("https://store1.example/w");
  expect(seen).toContain("https://s7.example/w"); // the 7th result fills the skipped store's slot
});

test("blocked: altP counts only product searches, base counts product panels that lost nothing", async () => {
  S._blkReset();
  const prod = `<title>Zorblax Widget 3000</title><script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Zorblax Widget 3000", brand: "Zorblax", releaseDate: "2025-03-01", aggregateRating: { ratingValue: 4.5, ratingCount: 20 } })}</script>`;
  let storeOk = true;
  S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-blk-")), fetch: async (u) => {
    if (/store1/.test(u)) return storeOk ? new Response(prod, { status: 200 }) : new Response("no", { status: 403 });
    if (/forum/.test(u)) return new Response("no", { status: 403 });
    return new Response("<title>Zorblax news</title><p>text</p>", { status: 200 });
  } });
  const ok = () => Promise.resolve(true);
  const art = [2, 3, 4].map((i) => `https://a${i}.example/x`);
  // a non-product search losing a forum page: alt counts it, altP doesn't
  await S.productFor("zorblax history", ["https://forum.example/t", ...art], ok);
  expect(S.blkStatus()).toMatchObject({ alt: "0/1", altP: "0/0", base: "0/0" });
  // the store gives a product while it opens (base), then blocks: a product host lost = a product search lost
  await S.productFor("zorblax widget 3000", ["https://store1.example/w", ...art], ok);
  expect(S.blkStatus()).toMatchObject({ base: "1/1" });
  storeOk = false;
  await S.productFor("zorblax widget 3000 price", ["https://store1.example/w", ...art], ok);
  expect(S.blkStatus()).toMatchObject({ alt: "0/2", altP: "0/1" });
});
