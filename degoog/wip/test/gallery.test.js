// Task 147: the Result-types gallery. Each kind's sample pack (files/demo.js) goes through the same chain as on the
// real page: inline.js's early listener (written after the demo, so its fetch is the demo's), degoog's stream answer
// rendered with degoog's result template, then the built page script; the kind must be drawn. The gallery page's list
// and the packs stay the same, and the alone view keeps only the kind.
import { fwd } from "./winenv.js";
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Window } from "happy-dom";
import * as S from "../files/index.js";
const { render, ctx } = require("./render.js");
const until = async (ok, max = 4000) => { const t0 = Date.now(); while (!ok() && Date.now() - t0 < max) await new Promise((r) => setTimeout(r, 10)); };
const TPL = fs.readFileSync(new URL("./fixtures/result.html", import.meta.url), "utf8");
const PSL = fs.readFileSync(new URL("../psl.enc", import.meta.url), "utf8");
const CODE = fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8");
const DEMO = fs.readFileSync(new URL("../files/demo.js", import.meta.url), "utf8");

// inline.js run on a stand-in degoog (as test/speed.test.js does): the early listener and the demo file it writes
const built = (() => {
  const root = fwd(fs.mkdtempSync(path.join(os.tmpdir(), "ct-demo-")));
  const src = `${root}/app/src`, tmp = `${root}/tmp/`;
  fs.mkdirSync(`${src}/public/themes/degoog-theme`, { recursive: true }); fs.mkdirSync(`${src}/server`, { recursive: true }); fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(`${src}/public/themes/degoog-theme/layout.html`, "<html><head>\n__CUSTOM_CSS__\n</head><body>__PAGE_CONTENT__</body></html>");
  fs.writeFileSync(`${src}/server/index.ts`, "app.use(serveStatic());\n");
  const code = fs.readFileSync(new URL("../files/inline.js", import.meta.url), "utf8").replaceAll('"/tmp/', `"${tmp}`).replaceAll("/app/src", src).replaceAll("cp $d", "x");
  fs.writeFileSync(`${tmp}inline.js`, code);
  fs.writeFileSync(`${tmp}ct.js`, "// page\n"); fs.writeFileSync(`${tmp}psl.enc`, "x"); fs.copyFileSync(new URL("../files/demo.js", import.meta.url), `${tmp}ct-demo.js`);
  const r = Bun.spawnSync(["bun", `${tmp}inline.js`], { stdout: "pipe", stderr: "pipe" });
  const dir = `${src}/public/ct`, files = fs.readdirSync(dir);
  const early = files.find((f) => /^early\.[0-9a-f]{12}\.js$/.test(f)), demo = files.find((f) => /^demo\.[0-9a-f]{12}\.js$/.test(f));
  return { out: r.stdout.toString() + r.stderr.toString(), early: early && fs.readFileSync(`${dir}/${early}`, "utf8"), demo: demo && fs.readFileSync(`${dir}/${demo}`, "utf8"), demoUrl: demo ? `/public/ct/${demo}` : "" };
})();

const run = async (kind, alone = false) => {
  const win = new Window({ url: `https://degoog.local/search?ctdemo=${kind}${alone ? "&ctalone=1" : ""}` });
  const { document } = win;
  document.body.innerHTML = '<div id="results-page"><div id="results-header"></div><div id="results-tabs"></div><div id="results-layout"><div id="results-main"><div id="at-a-glance"></div><div id="results-list"></div></div><div id="sidebar-col"></div></div></div>';
  win.CT_PSL = PSL;
  const sent = [];
  // the network under the demo: anything that gets here was sent for real
  win.fetch = async (u, init) => { sent.push(String(u) + " " + ((init && init.body) || "")); return new win.Response("{}", { status: 404 }); };
  win.IntersectionObserver = class { observe() {} unobserve() {} };
  const errors = [];
  win.console.error = (...a) => errors.push(a.join(" "));
  win.addEventListener("error", (e) => errors.push(String(e.error && e.error.stack || e.message)));
  const mos = [];
  class MO { constructor(cb) { this.cb = cb; mos.push(this); } observe() {} disconnect() {} takeRecords() { return []; } }
  const scope = new Proxy(win, {
    has: () => true,
    get: (t, k) => {
      if (k === "MutationObserver") return MO;
      if (k === Symbol.unscopables) return undefined;
      if (!(k in t)) return globalThis[k];
      const v = Reflect.get(t, k);
      return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v;
    },
    set: (t, k, v) => { t[k] = v; return true; },
  });
  const ev = (code) => new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${code}\n}`)(scope);
  ev(built.demo); // as the gate writes them: the demo, then the early listener again
  ev(built.early);
  ev(CODE);
  const asked = [];
  { const f1 = win.fetch; win.fetch = (u, o) => { asked.push(String(u && u.url || u).slice(0, 90) + " " + String((o && o.body) || "").slice(0, 120)); return f1(u, o); }; }
  const fire = (nodes) => { for (const m of mos) m.cb([{ type: "childList", addedNodes: nodes }], m); };
  const P = win.__ctDemoPacks[kind];
  // degoog: its streamed search (the early listener turns it into /api/search, answered by the demo), one insert
  const q = new URL(win.location.href).searchParams.get("q");
  const t = await (await win.fetch(`/api/search/stream?q=${encodeURIComponent(q)}`)).text();
  const res = JSON.parse(/event: engine-result\ndata: (.*)\n/.exec(t)[1]).results;
  const list = document.getElementById("results-list");
  list.innerHTML = res.map((r, i) => render(TPL, ctx(r, i))).join("");
  fire([...list.children]);
  await new Promise((r) => setTimeout(r, 250));
  fire([]);
  return { win, document, errors, sent, P, q, fire, asked };
};

test("gallery: inline.js writes the demo file and loads it only on a ctdemo= page, before the early listener", () => {
  expect(built.demo.trim()).toBe(DEMO.trim());
  expect(built.early.startsWith(`if(/[?&]ctdemo=/.test(location.search)&&!globalThis.__ctDemoW&&document.currentScript){globalThis.__ctDemoW=1;document.write('<script src="${built.demoUrl}"><\\/script><script src="'+document.currentScript.src+'"><\\/script>')}else (function(){`)).toBe(true);
});

test("gallery: the page lists every sample pack, each in a page and alone; Settings links it", () => {
  const page = S.galleryPage();
  // the packs, read on a page with no ctdemo (it then changes nothing: no fetch, no storage)
  const w = new Window({ url: "https://degoog.local/search?q=x" });
  new Function("scope", `with (scope) {\n${DEMO}\n}`)(new Proxy(w, { has: () => true, get: (t, k) => (k === Symbol.unscopables ? undefined : k in t ? Reflect.get(t, k) : globalThis[k]) }));
  expect(S.GALLERY.map(([k]) => k)).toEqual(Object.keys(w.__ctDemoPacks));
  for (const [k, l] of S.GALLERY) {
    expect(page).toContain(`src="/search?ctdemo=${k}"`);
    expect(page).toContain(`src="/search?ctdemo=${k}&amp;ctalone=1"`);
    expect(page).toContain(`<h2>${l}</h2>`);
  }
  expect(S.routes.some((r) => r.path === "/gallery")).toBe(true);
  expect(S.default.settingsSchema.find((x) => x.key === "gallery").description).toContain("(/api/plugin/clean-titles/gallery)");
  w.close();
});

// Each kind and where it must be: the gallery's own alone selector, found on the page the pack draws
const KINDS = ["fold", "sitelinks", "site", "forum", "video", "images", "news", "paper", "ai", "shape", "glance", "product", "weather", "stock", "dict", "convert"];
for (const kind of KINDS) test(`gallery: '${kind}' is drawn from its sample pack, nothing sent to the server but Settings`, async () => {
  const r = await run(kind);
  const { document, P } = r;
  if (process.env.DBG) console.log(kind, r.q, r.asked, r.errors.map((x) => x.slice(0, 300)));
  expect(r.q).toBe(P.q); // the pack's search went into the address
  await until(() => document.querySelector(P.alone), 3000);
  expect(r.errors).toEqual([]);
  expect(document.querySelector(P.alone)).not.toBeNull();
  // only reads left the page (Settings: bridge "sites"; degoog's command list); searches and other calls were answered here
  expect(r.sent.filter((s) => !/ bridge sites |^\/api\/commands /.test(s))).toEqual([]);
  r.win.close();
});

test("gallery: alone view keeps only the kind; writes stay in the page", async () => {
  const r = await run("forum", true);
  await until(() => r.document.querySelector(".ct-forum.ct-alone-on"), 3000);
  expect(r.document.documentElement.classList.contains("ct-alone")).toBe(true);
  expect(r.document.querySelector(".ct-forum").classList.contains("ct-alone-on")).toBe(true);
  expect(r.document.querySelectorAll(".result-item.ct-alone-on").length).toBe(0);
  const css = [...r.document.querySelectorAll("style")].map((s) => s.textContent).join("");
  expect(css).toContain("#results-list>*:not(.ct-alone-on):not(:has(.ct-alone-on))");
  // a write is read back in the page but never reaches the browser's storage
  r.win.localStorage.setItem("ct-demo-probe", "1");
  expect(r.win.localStorage.getItem("ct-demo-probe")).toBe("1");
  expect(Object.keys(r.win.localStorage)).not.toContain("ct-demo-probe");
  r.win.close();
});
