// Task 363 (every past report made to happen again on a page drawn with degoog's own CSS): words drawn glued together.
// "Only reddit.com results ›" drew as "results›": the line is a flex box (for its 44 px tap) and a flex item drops a
// leading space, so the chevron's " ›" lost its space. Measured on the drawn line in headless Chrome, with degoog's
// compiled theme (test/fixtures/degoog-theme.css.gz, served by the PC's degoog 1.2.0), this build's custom.css and the
// chevron exactly as the BUILT page script makes it, at 320, 390, 768 and 1280 px.
// (test/headless/run.cjs checks every flex/grid box of the whole page the same way: its GLUED lines.)
// Chrome and playwright-core are found the way check.sh finds them (CT_CHROME / CT_PW first); a missing one FAILS.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import zlib from "node:zlib";
import { findChrome } from "./findchrome.js";
import { createRequire } from "node:module";
const launchChrome = createRequire(import.meta.url)("./chromeopts.cjs").launch;
const W = path.join(import.meta.dir, "..");
const tmp = process.env.TMPDIR || os.tmpdir();
const pwDir = [process.env.CT_PW, path.join(W, "node_modules/playwright-core"), path.join(tmp, "ct-pw/node_modules/playwright-core"), "/tmp/ct-pw/node_modules/playwright-core", "/usr/lib/node_modules/playwright-core", "/opt/node22/lib/node_modules/playwright-core"].find((d) => d && fs.existsSync(d));

test("task 363: 'Only reddit.com results ›' keeps its space before the chevron, on degoog's own CSS, 320/390/768/1280", async () => {
  expect(pwDir ? "playwright-core" : "no playwright-core (set CT_PW)").toBe("playwright-core");
  const BASE = zlib.gunzipSync(fs.readFileSync(path.join(W, "test/fixtures/degoog-theme.css.gz"))).toString("utf8");
  const CSS = fs.readFileSync(path.join(W, "files/custom.css"), "utf8");
  // the chevron's text as page/09o-only.js makes it in the built script
  const m = /mk\("span", "ct-chev", "([^"]*›)"\)/.exec(fs.readFileSync(path.join(W, "files/ct-page.js"), "utf8"));
  expect(m ? "found" : "no Only-line chevron in files/ct-page.js").toBe("found");
  const html = `<!doctype html><meta name="viewport" content="width=device-width"><style>${BASE}</style><style>${CSS}</style><body class="has-results"><div id="results-page"><div id="results-layout"><div id="results-main"><div id="results-list"><a class="ct-only" href="/search?q=x">Only reddit.com results<span class="ct-chev">${m[1]}</span></a></div></div></div></div></body>`;
  const { chromium } = await import(pwDir);
  const browser = await launchChrome(chromium, findChrome()), gaps = [];
  try {
    for (const w of [320, 390, 768, 1280]) {
      const p = await browser.newPage({ viewport: { width: w, height: 600 } });
      await p.setContent(html);
      gaps.push(await p.evaluate((w) => {
        const a = document.querySelector(".ct-only"), r = document.createRange();
        r.selectNodeContents(a.firstChild);
        const t = [...r.getClientRects()].pop(), c = a.querySelector(".ct-chev");
        r.selectNodeContents(c);
        const v = [...r.getClientRects()].filter((b) => b.width > 0.5)[0];
        return `${w}: ${(v.left - t.right).toFixed(1)} px`;
      }, w));
      await p.close();
    }
  } finally { await browser.close(); }
  // a space at 14 px is about 4 px; glued is 0
  for (const g of gaps) expect(`${g} ${parseFloat(g.split(": ")[1]) >= 3 ? "apart" : "glued"}`).toBe(`${g} apart`);
}, 60000);
