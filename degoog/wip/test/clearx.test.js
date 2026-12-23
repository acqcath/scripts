// task 179: the x in the results search box is there from the first paint when the box holds the search
import { test, expect } from "bun:test";
import fs from "node:fs";
import { Window } from "happy-dom";
const load = async () => {
  const win = new Window({ url: "https://degoog.local/search?q=cats", width: 980, height: 800 });
  const { document } = win;
  document.body.innerHTML = '<div id="results-layout"><div id="results-header"><input id="results-search-input" value="cats"><button id="results-search-clear-btn" style="display: none"></button></div><div id="results-tabs"></div><div id="results-list"></div></div>';
  win.fetch = async () => new win.Response(JSON.stringify({ html: "{}" }), { status: 200, headers: { "Content-Type": "application/json" } });
  const mm = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  const scope = new Proxy(win, { has: () => true, get: (t, k) => { if (k === "matchMedia") return mm; if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = t[k]; return typeof v === "function" && !/^[A-Z]/.test(String(k)) ? v.bind(t) : v; } });
  globalThis.__ctAIW = win.__ctAIW = new Map(); globalThis.__ctPUBW = win.__ctPUBW = new Map();
  new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8")}\n}`)(scope);
  return { win, document };
};
test("the x is visible without touching the box, and a tap empties the box", async () => {
  const { win, document } = await load();
  const b = document.getElementById("results-search-clear-btn"), box = document.getElementById("results-search-input");
  expect(b.style.display).not.toBe("none");
  b.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
  expect(box.value).toBe("");
  expect(document.activeElement).toBe(box);
  await win.happyDOM.close();
});
