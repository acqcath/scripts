// Task 327 (Alex 2026-12-29: "the ai is too reliant on [our results]"): the AI's page read (Quick view's reader, n 12)
// got nothing from spec comparison pages: uk.pcmag.com writes <p> without </p> (112 characters), gsmarena/gadgetsnow keep
// the figures in tables (0), soundguys/xda/pcspecs have a small Product/FAQ block that hid the page text, ereadersforum's
// first <article> is a related-posts card, rtings builds the page from JSON in data-props (0). Quick view (n 4) still
// shows paragraphs only and a script-only page stays a link; blocked sites stay skipped. All pages here are made up.
import { test, expect, beforeAll } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");

const PAGES = new Map(), seen = [];
beforeAll(() => {
  S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-327-")), fetch: async (u, init) => {
    const k = String(u);
    if (!/\.example\.com\//.test(k)) return globalThis.fetch(u, init);
    seen.push(k);
    const [st, html] = PAGES.get(k) || [404, ""];
    return new Response(html, { status: st, headers: { "Content-Type": "text/html" } });
  } });
});
const ok = (u) => Promise.resolve(/^https:\/\/[a-z0-9.]+\.example\.com\//.test(u));
const ai = (html, u = "https://a.example.com/x") => S.aiwPageText(S.qvFrom(html, u, 12));
const page = (body, head = "") => `<html><head><title>Zorbel 5 vs Quibble X specs</title>${head}</head><body>${body}</body></html>`;
const INTRO = "The Zorbel 5 and the Quibble X both arrived this autumn, and we lined up their spec sheets side by side for you.";

test("a page whose <p> are never closed (pcmag) is read paragraph by paragraph, in Quick view too", () => {
  const html = page(`<article><div id="t"><hr/><p>${INTRO}<div class="embed"></div></div><h2>Price</h2><p>The Zorbel 5 starts at $749 for 128GB, and the Quibble X starts at $829 for the same storage.&nbsp;<figure><img src="a.jpg"><figcaption>Zorbel 5</figcaption></figure><p>Both phones come in four colors, and both get seven years of updates from the day they launch.<p><b>Winner: Zorbel</b><hr/><h2>Design</h2><p>Both have aluminium frames with glass on the front and back, rounded corners and a big camera bump.</article>`);
  const t = ai(html);
  expect(t).toContain("$749");
  expect(t).toContain("$829");
  expect(t).toContain(INTRO);
  const qv = S.qvFrom(html, "https://a.example.com/x");
  expect(qv.text.length).toBe(4);
  expect(qv.text[1]).toBe("The Zorbel 5 starts at $749 for 128GB, and the Quibble X starts at $829 for the same storage.");
});

const SPEC = `<table><tr><th colspan="3">Display</th></tr><tr><td>Size</td><td>6.3 inches</td><td>6.1 inches</td></tr><tr><td>Refresh rate</td><td>120Hz</td><td>60Hz</td></tr></table><table><tr><th>Battery</th><td>4700 mAh</td><td>3561 mAh</td></tr><tr><td>Bands</td><td>${"1, 2, 3, 4, 5, 7, 8, 12, 13, 17, 18, 19, 20, 25, 26, 28, 30, 32, 38, 40, 41, 48, 66, 71".repeat(4)}</td><td>n1, n3</td></tr></table>`;

test("a spec table page (gsmarena) gives the AI one line per row; Quick view still shows no table", () => {
  const html = page(`<div class="nav"><a href="/">Home</a></div>${SPEC}`);
  const t = ai(html);
  expect(t).toContain("Size | 6.3 inches | 6.1 inches");
  expect(t).toContain("Refresh rate | 120Hz | 60Hz");
  expect(t).toContain("Battery | 4700 mAh | 3561 mAh");
  expect(t).toMatch(/Bands \| 1, 2, 3[^|\n]{0,80}… \| n1, n3/); // a long cell is clipped, not the row dropped
  expect(t).not.toContain("Display |"); // a one-cell row is a heading, not a figure
  expect(S.qvFrom(html, "https://a.example.com/x")).toBe(null);
});

test("a small Product or FAQ block no longer hides the page's text and tables from the AI", () => {
  const ld = `<script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Zorbel 5", brand: "Zorbel", description: "A phone." })}</script>`;
  const html = page(`<main><p>${INTRO}</p>${SPEC}</main>`, ld);
  const t = ai(html);
  expect(t).toContain("Brand: Zorbel");
  expect(t).toContain(INTRO);
  expect(t).toContain("Size | 6.3 inches | 6.1 inches");
  expect(S.qvFrom(html, "https://a.example.com/x").text).toEqual([]); // Quick view's product card as before
});

test("a related-posts card as the first <article> gives way to the page's own text", () => {
  const long = (i) => `In week ${i} of testing the Zorbel 5 lasted ${30 + i} hours on a charge, while the Quibble X managed ${20 + i} hours in the same loop.`;
  const html = page(`<div class="post">${[1, 2, 3, 4, 5].map((i) => `<p>${long(i)}</p>`).join("")}</div><article class="card"><p>Read next: our pick of the best budget phones you can buy this winter, tested.</p></article>`);
  expect(ai(html)).toContain("lasted 33 hours");
  expect(S.qvFrom(html, "https://a.example.com/x").text[0]).toBe(long(1));
});

test("a script-built page (rtings' data-props) gives the AI its sentences; Quick view keeps it a link", () => {
  const props = { tests: [{ name: "Battery", text: "<p>The Zorbel 5 lasted 31 hours in our video playback test, the Quibble X stopped at 22 hours.</p>" }, { name: "Build", text: "The build quality is great: the aluminium chassis has almost no flex, and the hinge holds the screen at any angle." }], id: "41268" };
  const attr = JSON.stringify(props).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = page(`<div id="app" data-props="${attr}"></div><script type="application/json" id="__NEXT_DATA__">${JSON.stringify({ props: { review: { summary: "Overall the Zorbel 5 wins on battery and screen, while the Quibble X costs $80 less and is lighter." } } })}</script>`);
  const t = ai(html);
  expect(t).toContain("lasted 31 hours in our video playback test");
  expect(t).toContain("the aluminium chassis has almost no flex");
  expect(t).toContain("costs $80 less");
  expect(S.qvFrom(html, "https://a.example.com/x")).toBe(null);
});

test("through the reader: the table reaches the AI's read; blocked and private pages stay unread", async () => {
  PAGES.set("https://t1.example.com/cmp", [200, page(`<article><p>${INTRO}</p>${SPEC}</article>`)]);
  const v = await S.qvFor("https://t1.example.com/cmp", ok, 12);
  expect(S.aiwPageText(v)).toContain("Battery | 4700 mAh | 3561 mAh");
  PAGES.set("https://t2.example.com/cmp", [200, `<html><head><title>Just a moment...</title></head><body><script src="https://challenges.cloudflare.com/x.js"></script><div data-props="{&quot;t&quot;:&quot;${"The Zorbel 5 lasted 31 hours in our video playback test, the Quibble X stopped at 22. ".repeat(2)}&quot;}"></div></body></html>`]);
  expect(await S.qvFor("https://t2.example.com/cmp", ok, 12)).toBe(null);
  const n = seen.length;
  expect(await S.qvFor("http://192.168.1.5/compare", S.publicUrl, 12)).toBe(null);
  expect(seen.length).toBe(n);
});
