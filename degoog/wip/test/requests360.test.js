// Task 360: a search makes only the requests it needs. inline.js's early listener (run on a stand-in degoog, as
// test/gallery.test.js does) starts the web search at page load in the shape degoog asked last time, answers
// degoog's start-up asks (engines, tabs, tab order, languages, theme, search-bar actions, streaming, commands) from
// one /boot call, and answers the easter-egg asks (uovadipasqua) with nothing: they never reach the network.
import { fwd } from "./winenv.js";
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Window } from "happy-dom";

const early = (() => {
  const root = fwd(fs.mkdtempSync(path.join(os.tmpdir(), "ct-req-")));
  const src = `${root}/app/src`, tmp = `${root}/tmp/`;
  fs.mkdirSync(`${src}/public/themes/degoog-theme`, { recursive: true }); fs.mkdirSync(`${src}/server`, { recursive: true }); fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(`${src}/public/themes/degoog-theme/layout.html`, "<html><head>\n__CUSTOM_CSS__\n</head><body>__PAGE_CONTENT__</body></html>");
  fs.writeFileSync(`${src}/server/index.ts`, "app.use(serveStatic());\n");
  const code = fs.readFileSync(new URL("../files/inline.js", import.meta.url), "utf8").replaceAll('"/tmp/', `"${tmp}`).replaceAll("/app/src", src).replaceAll("cp $d", "x");
  fs.writeFileSync(`${tmp}inline.js`, code);
  fs.writeFileSync(`${tmp}ct.js`, "// page\n"); fs.writeFileSync(`${tmp}psl.enc`, "x"); fs.copyFileSync(new URL("../files/demo.js", import.meta.url), `${tmp}ct-demo.js`);
  Bun.spawnSync(["bun", `${tmp}inline.js`], { stdout: "pipe", stderr: "pipe" });
  const dir = `${src}/public/ct`, f = fs.readdirSync(dir).find((x) => /^early\.[0-9a-f]{12}\.js$/.test(x));
  return f && fs.readFileSync(`${dir}/${f}`, "utf8");
})();

const SHAPE = "q=&a-engine=true&b-engine=false";
const BOOT = { d: { "/api/engines": { engines: [{ id: "a-engine" }] }, "/api/settings/tab-order": { engineTabsOrder: ["web"] }, "/api/search-tabs": { tabs: [] } } };
const page = (shape) => {
  const win = new Window({ url: "https://degoog.local/search?q=red%20kite%20nests" });
  if (shape != null) win.localStorage.setItem("ct-sq0", shape);
  const sent = [];
  win.fetch = async (u, init) => {
    const s = String(u).replace("https://degoog.local", "");
    sent.push(s + (init && init.body ? " " + init.body : ""));
    if (s === "/api/command") return new win.Response(JSON.stringify({ title: "", html: JSON.stringify(BOOT).replace(/&/g, "&amp;").replace(/</g, "&lt;") }), { status: 200 });
    if (s.startsWith("/api/search?")) return new win.Response(JSON.stringify({ results: [{ url: "https://a.example/", title: "A" }], engineTimings: [{ name: "a" }] }), { status: 200 });
    return new win.Response("{}", { status: 200 });
  };
  const scope = new Proxy(win, {
    has: () => true,
    get: (t, k) => {
      if (k === Symbol.unscopables) return undefined;
      if (!(k in t)) return globalThis[k];
      const v = Reflect.get(t, k);
      return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v;
    },
    set: (t, k, v) => { t[k] = v; return true; },
  });
  new Function("scope", `with (scope) {\n${early}\n}`)(scope);
  return { win, sent, fetch: (u, o) => win.fetch(u, o) };
};
const text = async (r) => (await r).text();

test("task 360: the web search starts at page load and degoog's own ask for it is answered from that one request", async () => {
  expect(early).toBeTruthy();
  const p = page(SHAPE);
  expect(p.sent.filter((s) => s.startsWith("/api/search?"))).toEqual(["/api/search?q=red+kite+nests&a-engine=true&b-engine=false"]);
  const sse = await text(p.fetch("https://degoog.local/api/search/stream?q=red+kite+nests&a-engine=true&b-engine=false", { headers: {} }));
  expect(sse).toContain("a.example");
  expect(p.sent.filter((s) => s.startsWith("/api/search"))).toHaveLength(1);
  // a search of another shape (an engine switched off since) is asked as before, and its shape is kept for next time
  const q = page(SHAPE);
  await text(q.fetch("https://degoog.local/api/search/stream?q=red+kite+nests&a-engine=false&b-engine=false", { headers: {} }));
  expect(q.sent.filter((s) => s.startsWith("/api/search"))).toHaveLength(2);
  expect(q.win.localStorage.getItem("ct-sq0")).toBe("q=&a-engine=false&b-engine=false");
  // first visit: nothing is guessed, degoog's ask goes out once and its shape is kept
  const n = page(null);
  expect(n.sent.filter((s) => s.startsWith("/api/search"))).toHaveLength(0);
  await text(n.fetch("https://degoog.local/api/search/stream?q=red+kite+nests&a-engine=true&b-engine=false", { headers: {} }));
  expect(n.sent.filter((s) => s.startsWith("/api/search"))).toHaveLength(1);
  expect(n.win.localStorage.getItem("ct-sq0")).toBe(SHAPE);
});

test("task 360: degoog's start-up asks come from one /boot answer, once each; easter eggs never leave the page", async () => {
  const p = page(null);
  expect(JSON.parse(await text(p.fetch("https://degoog.local/api/engines")))).toEqual(BOOT.d["/api/engines"]);
  expect(JSON.parse(await text(p.fetch("https://degoog.local/api/settings/tab-order")))).toEqual(BOOT.d["/api/settings/tab-order"]);
  expect(JSON.parse(await text(p.fetch("https://degoog.local/api/uovadipasqua/client-storage")))).toEqual({ bindings: [] });
  expect(JSON.parse(await text(p.fetch("https://degoog.local/api/uovadipasqua/match?q=x")))).toEqual({ matches: [] });
  expect(p.sent).toEqual(['/api/command {"query":"!cleantitles bridge boot"}']);
  // used once: a later ask (the tab order changed on this page) and one /boot lacks go to degoog as before
  await text(p.fetch("https://degoog.local/api/settings/tab-order"));
  await text(p.fetch("https://degoog.local/api/settings/languages"));
  expect(p.sent.slice(1)).toEqual(["/api/settings/tab-order", "/api/settings/languages"]);
});
