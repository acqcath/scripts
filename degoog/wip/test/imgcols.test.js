// Task 304 (Alex 2026-12-27: "sometimes images load in as four column rather than 2 on phone initially. loading screen
// shouldnt be like that."): Images' loading tiles and the pictures have one source for their column count, the grid's
// own CSS (custom.css ct-img), which degoog's grid reads through inline.js's patch. In a real browser (headless Chrome,
// the built page script and custom.css, degoog's grid code as of 1.2.0 with inline.js's patch applied), at 320, 393,
// 430, 768 and 1440 px, and when the page starts wide or hidden and then narrows to 393: the loading tiles show the same
// columns, in the same places, as the pictures that replace them (nothing jumps). Fails before task 304: the tiles kept
// the count read once at the first width (4 after a 1100 px start), and inline.js had no patch for the count.
// Chrome and playwright-core are found the way check.sh finds them (CT_CHROME / CT_PW first); a missing one FAILS.
// CT_SHOTS=<dir>: screenshots of the loading screen (393-loading.png is the one Alex asked for).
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
const chrome = findChrome();
const CODE = fs.readFileSync(path.join(W, "files/ct-page.js"), "utf8");
const CSS = fs.readFileSync(path.join(W, "files/custom.css"), "utf8");
// degoog 1.2.0's column count (src/public/app.js, minified as shipped), patched the way inline.js patches the bundle
const DEGOOG = 'KS=[{upTo:520,columns:2},{upTo:800,columns:3},{upTo:1100,columns:4},{upTo:1400,columns:5}],YS=6,xg=e=>{let t=e.clientWidth||window.innerWidth;return KS.find(n=>t<=n.upTo)?.columns??YS}';
const inl = fs.readFileSync(path.join(W, "files/inline.js"), "utf8").split("\n");
const line = (start) => inl.find((l) => l.trimStart().startsWith(start)) || "";
const patch = line("const colsFromCss = ") ? new Function(`${line("const cnt = ")}\n${line("const colsFromCss = ")}\nreturn colsFromCss;`)() : (s) => s; // none = degoog's own count
const XG = `var ${patch(DEGOOG)};`;
// degoog's own CSS for the two grids (themes/degoog-theme/style.css) and its placeholder (4 columns, render-media Ht)
const BASE = ".image-grid,.skeleton-image-grid{display:flex;gap:.25rem;padding:1rem 0}.image-column{flex:1;display:flex;flex-direction:column;gap:.25rem;min-width:0}.skeleton-media-card{background:#ddd;border-radius:8px}.image-thumb-wrap{display:block}";
const HT = '<div class="skeleton-image-grid">' + Array.from({ length: 4 }, () => '<div class="image-column">' + '<div class="skeleton-media-card" style="height:140px"></div>'.repeat(6) + "</div>").join("") + "</div>";
const PAGE = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><style>' + BASE + '</style><style id="ct">__CSS__</style></head><body class="has-results"><div id="results-page">' +
  '<div id="results-header"></div><div id="results-tabs"><div class="results-tab active" data-type="images">Images</div></div><div id="results-layout" class="media-mode"><div id="results-main">' +
  '<div id="results-list"></div></div><div id="sidebar-col"></div></div></div><script>' + XG + "</script></body></html>";
// the columns the screen shows: [left, width] of each one with a width
const cols = (sel) => {
  const g = document.querySelector(sel);
  if (!g) return null;
  return [...g.children].filter((c) => c.classList.contains("image-column") && c.getBoundingClientRect().width > 0).map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width)]; });
};
// degoog's grid replacing the placeholder: xg's count, cards spread over the columns
const pictures = () => {
  const L = document.getElementById("results-list"), g = document.createElement("div");
  g.className = "image-grid";
  L.replaceChildren(g);
  const n = xg(g); // eslint-disable-line no-undef
  for (let c = 0; c < n; c++) {
    const col = document.createElement("div");
    col.className = "image-column";
    for (let r = 0; r < 4; r++) { const k = document.createElement("div"); k.className = "image-card"; k.innerHTML = `<div class="image-thumb-wrap" style="aspect-ratio:1/${0.6 + ((c + r) % 3) * 0.3}"></div>`; col.append(k); }
    g.append(col);
  }
};
const run = async (browser, { w, start = w, hidden = false, shots }) => {
  const phone = w < 768;
  const bctx = await browser.newContext({ viewport: { width: start, height: 800 }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone && start === w });
  const p = await bctx.newPage(), errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === "/search") {
      const mod = `<script type="module">const __PLUGIN_ID__="clean-titles";\n${CODE.replace(/<\/script/gi, "<\\/script")}\n</script>`;
      return r.fulfill({ status: 200, contentType: "text/html", body: PAGE.replace("__CSS__", () => CSS).replace("</body>", () => `${mod}</body>`) });
    }
    return r.fulfill({ status: 404, body: "" });
  });
  await p.goto("https://degoog.local/search?q=red%20panda&type=images");
  await p.waitForTimeout(300);
  // degoog draws its placeholder; the page script redraws it in the shape of what comes
  await p.evaluate(([html, hide]) => { const L = document.getElementById("results-list"); if (hide) L.style.display = "none"; L.innerHTML = html; }, [HT, hidden]);
  await p.waitForFunction(() => document.querySelector(".skeleton-image-grid[data-ct-skel]"), null, { timeout: 5000 });
  if (start !== w) await p.setViewportSize({ width: w, height: 800 });
  if (hidden) await p.evaluate(() => { document.getElementById("results-list").style.display = ""; });
  await p.waitForTimeout(50);
  const tiles = await p.evaluate(cols, ".skeleton-image-grid");
  if (shots) await p.screenshot({ path: path.join(shots, `${w}${start !== w ? `-from${start}` : ""}${hidden ? "-hidden" : ""}-loading.png`) });
  await p.evaluate(pictures);
  const pics = await p.evaluate(cols, ".image-grid");
  await bctx.close();
  return { tiles, pics, errors };
};
test("Images: the loading tiles have the pictures' columns at 320-1440 px, also after a wide or hidden start", async () => {
  expect(pwDir ? "playwright-core" : "no playwright-core (set CT_PW)").toBe("playwright-core");
  expect(chrome ? "chrome" : "no Chrome (set CT_CHROME)").toBe("chrome");
  const { chromium } = await import(pwDir);
  const shots = process.env.CT_SHOTS || "";
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const browser = await launchChrome(chromium, chrome);
  try {
    for (const c of [{ w: 320 }, { w: 393 }, { w: 430 }, { w: 768 }, { w: 1440 }, { w: 393, start: 1100 }, { w: 393, hidden: true }]) {
      const { tiles, pics, errors } = await run(browser, { ...c, shots });
      if (shots) console.log(JSON.stringify(c), tiles.length, pics.length);
      expect(errors).toEqual([]);
      expect({ ...c, n: tiles.length }).toEqual({ ...c, n: pics.length });
      expect({ ...c, tiles }).toEqual({ ...c, tiles: pics }); // same places and widths: nothing jumps
      if (c.w < 768) expect({ ...c, n: tiles.length }).toEqual({ ...c, n: 2 }); // phones: 2 columns
    }
  } finally { await browser.close(); }
  expect(patch(DEGOOG)).toContain('getPropertyValue("--ct-cols")'); // degoog's grid takes the count from the CSS
}, 90000);

// ⚑ 1798691289416 (Alex: "whys there two loading screens now. goes from tall to short to variable"): the first-paint copy
// (inline.js), the placeholder and the frames of pictures still on their way are one and the same picture, whatever
// shapes the last search's pictures had. Fails up to v601: the copy, the placeholder and the frames each had their own.
const SRC = fs.readFileSync(path.join(W, "files/inline.js"), "utf8"), E0 = SRC.indexOf("const early = `");
const EARLY = (0, eval)(SRC.slice(E0 + 14, SRC.indexOf("`;\n", E0) + 1));
// (task 372: Chrome reports a 178.5 px tile as 178.49998 now and then; layout is in 1/64 px, so snap to that before
// rounding, or the same tile rounds to 178 one run and 179 the next)
const boxes = (sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 100 && r.height > 40 && r.top < innerHeight).map((r) => [r.left, r.top, r.width, r.height].map((v) => Math.round(Math.round(v * 64) / 64))).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const grid = (src) => {
  const L = document.getElementById("results-list"), g = document.createElement("div"), n = 2;
  g.className = "image-grid";
  g.innerHTML = Array.from({ length: n }, (_, c) => '<div class="image-column">' + Array.from({ length: 6 }, (_, r) => `<div class="image-card" data-idx="${c + r * n}"><div class="image-thumb-wrap"><img src="/${src}/${c}-${r}.svg"></div><div class="image-info"><span class="image-title">Red panda ${c} ${r}</span><span class="image-source">site${c}${r}.com</span></div></div>`).join("") + "</div>").join("");
  L.replaceChildren(g);
};
test("Images: one loading screen from the first paint until each picture is in", async () => {
  const { chromium } = await import(pwDir);
  const browser = await launchChrome(chromium, chrome);
  try {
    for (const w of [393, 1440]) {
      const p = await (await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 1 })).newPage();
      let load = 0;
      await p.route("**/*", async (r) => {
        const u = new URL(r.request().url());
        if (u.pathname === "/search") { load++; return r.fulfill({ status: 200, contentType: "text/html", body: PAGE.replace("__CSS__", () => CSS).replace("<style>", () => `<script>${EARLY}</script><style>`).replace("</body>", () => `<script type="module">const __PLUGIN_ID__="clean-titles";\n${CODE.replace(/<\/script/gi, "<\\/script")}\n</script></body>`) }); }
        // load 1's pictures are all tall, load 2's all flat; "slow" ones never come
        if (u.pathname.startsWith("/pic/")) return r.fulfill({ status: 200, contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="${load === 1 ? 340 : 110}"/>` });
        if (u.pathname.startsWith("/slow/")) return;
        return r.fulfill({ status: 404, body: "" });
      });
      const shown = async () => {
        await p.evaluate((h) => { document.getElementById("results-list").innerHTML = h; }, HT);
        await p.waitForFunction(() => document.querySelector(".skeleton-image-grid[data-ct-skel]"), null, { timeout: 5000 });
        await p.waitForTimeout(350);
        return p.evaluate(boxes, "#results-list .ct-skb-in");
      };
      const seen = [];
      for (let n = 1; n <= 3; n++) {
        await p.goto("https://degoog.local/search?q=red%20panda&type=images");
        await p.waitForTimeout(200);
        const copy = await p.evaluate(boxes, "#ct-sk0 > .ct-skb"), tiles = await shown();
        if (n > 1) expect({ w, n, copy }).toEqual({ w, n, copy: tiles });
        seen.push(JSON.stringify(tiles));
        if (n < 3) { await p.evaluate(grid, "pic"); await p.waitForTimeout(3200); continue; }
        if (w !== 393) continue;
        await p.evaluate(grid, "slow");
        await p.waitForTimeout(200);
        const frames = await p.evaluate(boxes, ".image-grid .image-thumb-wrap");
        // the first row sits exactly where its tiles were, in the same shapes; lower ones keep the shape too
        expect(frames.slice(0, 1)).toEqual(tiles.slice(0, 1));
        expect(frames.map((b) => [b[0], b[2], b[3]])).toEqual(tiles.map((b) => [b[0], b[2], b[3]]));
      }
      expect(new Set(seen).size).toBe(1); // tall or flat pictures last time: the same loading screen
    }
  } finally { await browser.close(); }
}, 60000);

// Task 356: with each picture's size from its engine (ctAR on the result, read by inline.js), every tile is drawn in its
// picture's shape before the picture arrives and keeps it: from the results landing to the last (slow) picture, nothing
// on the page moves (layout shift 0) at 390 and 1280 px. Fails before 356: tiles had the loading pattern's shapes and took
// the picture's on arrival (601 -> 512 px and the like on the PC).
const ARS = [1.5, 0.6, 1.2, 0.75, 1.8, 0.5, 1, 1.33, 0.7, 1.6, 0.9, 1.1];
const sized = (n) => {
  const L = document.getElementById("results-list"), g = document.createElement("div");
  g.className = "image-grid";
  g.innerHTML = Array.from({ length: n }, (_, c) => '<div class="image-column">' + Array.from({ length: 12 / n }, (_, r) => `<div class="image-card" data-idx="${c + r * n}"><div class="image-thumb-wrap"><img class="image-thumb" src="/sized/${c + r * n}.svg"></div><div class="image-info"><span class="image-title">Red panda ${c} ${r}</span><span class="image-source">site${c}${r}.com</span></div></div>`).join("") + "</div>").join("");
  globalThis.__ctLS = 0; globalThis.__ctT0 = performance.now();
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput && e.startTime > globalThis.__ctT0) globalThis.__ctLS += e.value; }).observe({ type: "layout-shift", buffered: true });
  L.replaceChildren(g);
};
test("Images: a tile has its picture's shape from the start, nothing moves while slow pictures arrive (task 356)", async () => {
  const { chromium } = await import(pwDir);
  const browser = await launchChrome(chromium, chrome);
  try {
    for (const w of [390, 1280]) {
      const p = await (await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 1 })).newPage();
      await p.route("**/*", async (r) => {
        const u = new URL(r.request().url());
        if (u.pathname === "/search") return r.fulfill({ status: 200, contentType: "text/html", body: PAGE.replace("__CSS__", () => CSS).replace("<style>", () => `<script>${EARLY}</script><style>`).replace("</body>", () => `<script type="module">const __PLUGIN_ID__="clean-titles";\n${CODE.replace(/<\/script/gi, "<\/script")}\n</script></body>`) });
        if (u.pathname === "/api/search") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ results: ARS.map((a, i) => ({ url: `https://site${i}.com/p`, title: `Red panda ${i}`, thumbnail: `/sized/${i}.svg`, ctAR: a })) }) });
        const m = /^\/sized\/(\d+)\.svg$/.exec(u.pathname);
        if (m) { await new Promise((ok) => setTimeout(ok, 300 + 150 * +m[1])); return r.fulfill({ status: 200, contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="${Math.round(300 * ARS[+m[1]])}"/>` }); }
        return r.fulfill({ status: 404, body: "" });
      });
      await p.goto("https://degoog.local/search?q=red%20panda&type=images");
      await p.evaluate(() => fetch("/api/search?q=red%20panda&type=images").then((x) => x.json()));
      await p.waitForTimeout(200);
      await p.evaluate(sized, w < 768 ? 2 : 4);
      if (process.env.CT_SHOTS) { await p.waitForTimeout(150); await p.screenshot({ path: path.join(process.env.CT_SHOTS, `${w}-356-loading.png`) }); }
      await p.waitForFunction(() => [...document.querySelectorAll(".image-grid img")].every((i) => i.complete && i.naturalWidth), null, { timeout: 10000 });
      await p.waitForTimeout(300);
      const ls = await p.evaluate(() => globalThis.__ctLS);
      if (process.env.CT_SHOTS) await p.screenshot({ path: path.join(process.env.CT_SHOTS, `${w}-356-loaded.png`) });
      const shapes = await p.evaluate(() => [...document.querySelectorAll(".image-grid .image-thumb-wrap")].map((t) => { const r = t.getBoundingClientRect(); return Math.round((r.height / r.width) * 100) / 100; }));
      expect({ w, ls }).toEqual({ w, ls: 0 });
      expect(shapes.sort()).toEqual(ARS.map((a) => Math.round(a * 100) / 100).sort());
    }
  } finally { await browser.close(); }
}, 60000);
