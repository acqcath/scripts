// ⚑ 1797708068601 (iPhone): Images' loading tiles drew 4 columns while the page was still loading, because the early
// layout reads ~980 wide; since task 304 the grid's CSS decides at the width the list has, not a width read once
import { test, expect } from "bun:test";
import fs from "node:fs";
import { Window } from "happy-dom";
const run = async (coarse, screenW) => {
  const win = new Window({ url: "https://degoog.local/search?q=x&type=images", width: 980, height: 800 });
  const { document } = win;
  document.body.innerHTML = '<div id="results-layout"><div id="results-tabs"><div class="results-tab active" data-type="images">Images</div></div><div id="results-list"></div></div>';
  win.fetch = async () => new win.Response(JSON.stringify({ html: "{}" }), { status: 200, headers: { "Content-Type": "application/json" } });
  const mm = (q) => ({ matches: coarse && /pointer: coarse/.test(q) && !/max-width/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  Object.defineProperty(win, "screen", { value: { width: screenW, height: 852 }, configurable: true });
  const scope = new Proxy(win, { has: () => true, get: (t, k) => { if (k === "matchMedia") return mm; if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = Reflect.get(t, k); return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v; }, set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.__ctAIW = win.__ctAIW = new Map(); globalThis.__ctPUBW = win.__ctPUBW = new Map();
  new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8")}\n}`)(scope);
  await new Promise((r) => setTimeout(r, 30));
  Bun.gc(true); await new Promise((r) => setTimeout(r, 5)); Bun.gc(true); // the page's observer must survive a memory cleanup (setup.js)
  const g = document.createElement("div");
  g.className = "skeleton-image-grid";
  for (let i = 0; i < 4; i++) { const c = document.createElement("div"); c.className = "image-column"; g.append(c); }
  document.getElementById("results-list").append(g);
  for (let i = 0; i < 100 && !g.dataset.ctSkel; i++) await new Promise((r) => setTimeout(r, 20)); // until drawn, 2 s at most
  const n = g.dataset.ctSkel ? g.querySelectorAll(":scope > .image-column").length || [...g.children].filter((e) => e.className === "image-column").length : -1;
  await win.happyDOM.close();
  return n;
};
// Task 304: no width read picks the count any more; the tiles carry degoog's most (6) columns on every device and the
// grid's own CSS shows as many as the pictures get (test/imgcols.test.js checks that in a real browser)
test("skeleton: Images loading tiles never take their column count from an early width (980 px layout)", async () => {
  expect(await run(true, 393)).toBe(6);
  expect(await run(false, 1920)).toBe(6);
});
