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
  expect(p.sent.filter((s) => !/bridge (fix|qs) /.test(s))).toEqual(['/api/command {"query":"!cleantitles bridge boot"}']); // + task 360's early asks (below)
  // used once: a later ask (the tab order changed on this page) and one /boot lacks go to degoog as before
  await text(p.fetch("https://degoog.local/api/settings/tab-order"));
  await text(p.fetch("https://degoog.local/api/settings/languages"));
  expect(p.sent.slice(-2)).toEqual(["/api/settings/tab-order", "/api/settings/languages"]);
});

// The page script's own asks (page/04 earlyStart: `ask("fix", key, { q, w: 1 })`, `ask("qs", key, { q })`), body
// for body as page/01 bridgeReq writes them
const ask = (route, params) => JSON.stringify({ query: `!cleantitles bridge ${route} ${new URLSearchParams(params)}` });
test("task 360: People also ask and the typo check are asked at page load, and the page's own ask is answered from that one request", async () => {
  const p = page(null);
  const pre = p.sent.filter((s) => /bridge (fix|qs) /.test(s));
  expect(pre).toEqual([`/api/command ${ask("fix", { q: "red kite nests", w: 1 })}`, `/api/command ${ask("qs", { q: "red kite nests" })}`]);
  const post = (b) => p.fetch("/api/command", { method: "POST", headers: { "Content-Type": "application/json" }, body: b, cache: "no-store" });
  const r = await post(ask("qs", { q: "red kite nests" }));
  expect(r.ok).toBe(true);
  expect(JSON.parse((await r.json()).html.replace(/&lt;/g, "<").replace(/&amp;/g, "&"))).toEqual(BOOT);
  await text(post(ask("fix", { q: "red kite nests", w: 1 })));
  expect(p.sent.filter((s) => /bridge (fix|qs) /.test(s))).toHaveLength(2); // nothing asked twice
  // used once: the same ask again (the same search run again on this page) goes out as before
  await text(post(ask("qs", { q: "red kite nests" })));
  expect(p.sent.filter((s) => /bridge qs /.test(s))).toHaveLength(2);
  // an ask the page makes differently (another search) is not touched
  await text(post(ask("qs", { q: "red kites" })));
  expect(p.sent.filter((s) => /bridge qs /.test(s))).toHaveLength(3);
});

test("task 360: nothing is asked early where the page script would not ask it", () => {
  for (const u of ["https://degoog.local/search?q=red%20kite&type=news", "https://degoog.local/search?q=red%20kite&page=2", "https://degoog.local/search?q=!w%20red%20kite", "https://degoog.local/search?q=https%3A%2F%2Fa.example%2F", "https://degoog.local/settings?q=red%20kite"]) {
    const win = new Window({ url: u });
    const sent = [];
    win.fetch = async (x, init) => { sent.push(String(init && init.body || x)); return new win.Response("{}", { status: 200 }); };
    win.location.replace = () => {};
    const scope = new Proxy(win, { has: () => true, get: (t, k) => { if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = Reflect.get(t, k); return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v; }, set: (t, k, v) => { t[k] = v; return true; } });
    new Function("scope", `with (scope) {\n${early}\n}`)(scope);
    expect(sent.filter((s) => /bridge (fix|qs) /.test(s))).toEqual([]);
  }
});

// page/03-images.js: a picture or site icon that fails through degoog's proxy is tried again only when degoog was
// busy; "not found" (a site with no icon) is final, so the icon is asked once per search (facebook.com went 3-4 times)
const PAGE = fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8");
const retry = (status) => {
  const a = PAGE.indexOf('document.addEventListener("error", (e) => {'), b = PAGE.indexOf("}, true);", a) + "}, true);".length;
  expect(a).toBeGreaterThan(0);
  const win = new Window({ url: "https://degoog.local/search?q=red%20kite" });
  win.document.body.innerHTML = '<div id="results-list"><div class="result-item"><img class="result-favicon" src="/api/proxy/favicon?domain=www.facebook.com&amp;sig=ab&amp;s=64"></div></div>';
  const im = win.document.querySelector("img");
  const perf = { getEntriesByType: () => (status ? [{ name: "https://degoog.local/api/proxy/favicon?domain=www.facebook.com&sig=ab&s=64", responseStatus: status }] : []) };
  const timers = [];
  new Function("document", "performance", "location", "HTMLImageElement", "setTimeout", PAGE.slice(a, b))(win.document, perf, win.location, win.HTMLImageElement, (f, ms) => timers.push(ms));
  let degoog = 0;
  im.addEventListener("error", () => { degoog++; });
  im.dispatchEvent(new win.Event("error"));
  return { again: timers.length, degoog, tries: im.dataset.ctTry || "" };
};
test("task 360: a site icon degoog has none of is asked once; a busy one is still tried again", () => {
  expect(retry(404)).toEqual({ again: 0, degoog: 1, tries: "" }); // degoog's own step (the letter) at once
  expect(retry(403)).toEqual({ again: 0, degoog: 1, tries: "" });
  expect(retry(503)).toEqual({ again: 1, degoog: 0, tries: "1" });
  expect(retry(0)).toEqual({ again: 1, degoog: 0, tries: "1" }); // no request record (Safari): as before
});
