// The space between the parts at the top of the page, measured on the drawn page (headless Chrome, the built custom.css), not
// read from the code. The gap under the pills was reported twice: the first fix (r1798304650180) was a class whose rule lost
// to a stronger one on wide screens, and its test only looked for the class, so 44 px stayed. Fails up to v611: 44 at 1280.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { findChrome } from "./findchrome.js";
const W = path.join(import.meta.dir, "..");
const tmp = process.env.TMPDIR || os.tmpdir();
const pwDir = [process.env.CT_PW, path.join(W, "node_modules/playwright-core"), path.join(tmp, "ct-pw/node_modules/playwright-core"), "/tmp/ct-pw/node_modules/playwright-core", "/usr/lib/node_modules/playwright-core", "/opt/node22/lib/node_modules/playwright-core"].find((d) => d && fs.existsSync(d));
const CSS = fs.readFileSync(path.join(W, "files/custom.css"), "utf8");
const page = (side) => `<!doctype html><meta name="viewport" content="width=device-width"><style>${CSS}</style><body class="has-results"><div id="results-page"><div id="results-tabs"></div><div id="results-layout"><div id="results-main">
<nav class="ct-mean"><a class="ct-mean-a ct-mean-cur">singer</a><a class="ct-mean-a">album</a></nav><div id="at-a-glance"><div class="ct-ans" data-kind="info"><div class="ct-ans-text">Taylor Swift</div></div></div>
<div id="results-list"><div class="result-item"><div class="result-url-row">site.com</div></div></div></div><div id="sidebar-col">${side}</div></div></div></body>`;
test("the gap under the pills is 16 px on every width, whatever the empty side column holds", async () => {
  expect(pwDir ? "playwright-core" : "no playwright-core (set CT_PW)").toBe("playwright-core");
  const { chromium } = await import(pwDir);
  const browser = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
  try {
    for (const w of [390, 768, 1280, 1920]) for (const side of ["", '<div id="results-sidebar"></div>', '<div id="slot-above-sidebar" style="display:none">x</div><div id="results-sidebar"><div class="skeleton-sidebar-panel"></div></div>']) {
      const p = await browser.newPage({ viewport: { width: w, height: 800 } });
      await p.setContent(page(side));
      const gap = await p.evaluate(() => Math.round(document.querySelector(".ct-ans").getBoundingClientRect().top - document.querySelector(".ct-mean").getBoundingClientRect().bottom));
      expect({ w, side, gap }).toEqual({ w, side, gap: 16 });
      await p.close();
    }
  } finally { await browser.close(); }
}, 60000);
