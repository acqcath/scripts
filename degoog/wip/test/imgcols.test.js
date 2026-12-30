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
const W = path.join(import.meta.dir, "..");
const tmp = process.env.TMPDIR || os.tmpdir();
const pwDir = [process.env.CT_PW, path.join(W, "node_modules/playwright-core"), path.join(tmp, "ct-pw/node_modules/playwright-core"), "/tmp/ct-pw/node_modules/playwright-core", "/usr/lib/node_modules/playwright-core", "/opt/node22/lib/node_modules/playwright-core"].find((d) => d && fs.existsSync(d));
const chrome = [process.env.CT_CHROME, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/opt/pw-browsers/chromium", ...((root) => { try { return fs.readdirSync(root).filter((d) => d.startsWith("chromium_headless_shell-")).map((d) => path.join(root, d, process.platform === "win32" ? "chrome-headless-shell-win64/chrome-headless-shell.exe" : "chrome-linux/headless_shell")); } catch { return []; } })(process.env.PLAYWRIGHT_BROWSERS_PATH || (process.platform === "win32" ? path.join(process.env.LOCALAPPDATA || "", "ms-playwright") : path.join(os.homedir(), ".cache/ms-playwright")))].find((c) => c && fs.existsSync(c));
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
  const browser = await chromium.launch({ executablePath: chrome, args: ["--no-sandbox"] });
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
