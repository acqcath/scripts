// The space between the parts at the top of the page, measured on the drawn page (headless Chrome, the built custom.css), not
// read from the code. Up to v613 a script measured and pushed; its blank band was fixed at least 9 times, each time in one place.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { findChrome } from "./findchrome.js";
import { createRequire } from "node:module";
const launchChrome = createRequire(import.meta.url)("./chromeopts.cjs").launch;
const W = path.join(import.meta.dir, "..");
const tmp = process.env.TMPDIR || os.tmpdir();
const pwDir = [process.env.CT_PW, path.join(W, "node_modules/playwright-core"), path.join(tmp, "ct-pw/node_modules/playwright-core"), "/tmp/ct-pw/node_modules/playwright-core", "/usr/lib/node_modules/playwright-core", "/opt/node22/lib/node_modules/playwright-core"].find((d) => d && fs.existsSync(d));
const CSS = fs.readFileSync(path.join(W, "files/custom.css"), "utf8");
// every mix of parts that can stand above the results, shown, hidden or empty, on every tab's list
const PARTS = {
  pills: '<nav class="ct-mean"><a class="ct-mean-a ct-mean-cur">singer</a><a class="ct-mean-a">album</a></nav>',
  typo: '<div id="ct-fix">Showing results for <b>weather</b></div>',
  facts: '<div class="ct-ans ct-pc ct-fc" data-kind="info"><div class="ct-pc-name">Taylor Swift</div></div>',
  ai: '<div class="ct-ans ct-aiw-on" data-kind="nosnip"><div class="ct-aiw">Answer</div></div>',
  aiwait: '<div class="ct-ai ct-aiw-on"><div class="ct-aiw">...</div></div>',
  // degoog's own placeholder while a panel is pending: never drawn, so no room either (24 px for 0.3 s on every tab but Web)
  pending: '<div class="results-slot-panel"><div class="glance-box"><div class="skeleton-glance"></div></div></div>',
  stock: '<div class="ct-ans" data-kind="stk"><div class="ct-ans-label">NVDA</div></div>',
};
const row = (u, st = "") => `<div class="result-item" data-result-url="${u}"${st ? ` style="${st}"` : ""}><div class="result-item-inner"><div class="result-body"><div class="result-url-row">site.com</div><a class="result-title">A title</a></div></div></div>`;
const LISTS = {
  web: row("https://a.com/") + row("https://b.com/"),
  "first hidden": row("https://a.com/", "display: none;") + row("https://b.com/") + row("https://c.com/"),
  loading: '<div class="skeleton-results ct-skel-m" data-ct-skel="1"><div class="ct-skc" style="height:90px"></div></div>',
  images: '<div class="image-grid"><div class="image-column"><div class="image-card"><div class="image-thumb-wrap" style="height:90px"></div></div></div></div>',
};
const TABS = { web: "web", forums: "tab:engine:forums", news: "tab:engine:news", images: "images" };
const page = (above, box, list, tab) => `<!doctype html><meta name="viewport" content="width=device-width"><style>#results-layout{padding:0 16px}.image-grid{display:flex;padding:1rem 0}#slot-above-sidebar{margin-bottom:1rem}#at-a-glance:not(:empty){margin-bottom:1rem}</style><style>${CSS}</style><body class="has-results"><div id="results-page"><div id="results-tabs"><button class="results-tab active" data-type="${TABS[tab]}">x</button></div><div id="results-layout"${tab === "images" ? ' class="media-mode"' : ""}><div id="results-main">${above.map((k) => PARTS[k]).join("")}<div id="at-a-glance">${box ? PARTS[box] : ""}</div><div id="results-list">${LISTS[list]}</div></div><div id="sidebar-col"><div id="slot-above-sidebar" style="display:none">x</div><div id="results-sidebar"><div class="skeleton-sidebar-panel"></div></div></div></div></div></body>`;
test("space between the parts: one rule, whatever is shown, hidden or empty, on every tab and width", async () => {
  expect(pwDir ? "playwright-core" : "no playwright-core (set CT_PW)").toBe("playwright-core");
  const { chromium } = await import(pwDir);
  const browser = await launchChrome(chromium, findChrome()), bad = [];
  let n = 0;
  try {
    for (const w of [390, 768, 1280]) {
      const g = w < 768 ? 16 : 20, p = await browser.newPage({ viewport: { width: w, height: 900 } });
      for (const tab of Object.keys(TABS)) for (const list of Object.keys(LISTS)) {
        if ((list === "images") !== (tab === "images")) continue;
        for (const above of [[], ["pills"], ["typo"], ["pills", "typo"]]) for (const box of tab === "web" ? ["", "facts", "ai", "aiwait", "stock", "pending"] : ["", "pending"]) {
          await p.setContent(page(above, box, list, tab)); n++;
          const seen = await p.evaluate(() => [...document.querySelectorAll("#results-tabs, .ct-mean, #ct-fix, #at-a-glance > *, .result-url-row, .ct-skc, .image-card, .news-none")].map((e) => [e.id || e.className.split(" ")[0], e.getBoundingClientRect(), !!e.closest(".result-item, .ct-skc, .image-card")]).filter(([, r]) => r.height > 0).sort((a, b) => a[1].top - b[1].top).filter(([, , l], i, a) => !l || !a.slice(0, i).some((x) => x[2])).map(([k, r]) => [k, Math.round(r.top), Math.round(r.bottom)]));
          for (let i = 1; i < seen.length; i++) {
            const gap = seen[i][1] - seen[i - 1][2], block = /ct-ans|ct-ai/.test(seen[i - 1][0]);
            // News' cards and rows carry their own inside padding (the card's edge is what counts there)
            const want = block ? 24 : g, pad = tab === "news" && i === seen.length - 1 && list !== "loading" ? 12 : 0;
            if (gap < want || gap > want + pad + 1) bad.push(`${w} ${tab}/${list} [${[...above, box]}] ${seen[i - 1][0]} > ${seen[i][0]}: ${gap}, not ${want}`);
          }
        }
      }
      await p.close();
    }
  } finally { await browser.close(); }
  expect(bad.slice(0, 12)).toEqual([]);
  expect(n).toBeGreaterThan(250);
}, 90000);
