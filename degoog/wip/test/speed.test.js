// v212 speed (NEXT task 19): where the wait is, measured; the product card's page reads shared, never done twice
import { test, expect } from "bun:test";
import fs from "fs";
import os from "os";
import path from "path";
const S = await import("../files/index.js");

test("speed: the hook's parts and the page's timings become p50/p90 per tab and device; probes and cached tabs stay out", () => {
  const r = { results: [], engineTimings: [{ name: "Bing", time: 150 }, { name: "Startpage", time: 520 }] };
  S.spdHook(r, { type: "web" }, "", 700, { meant: 0, rank: 600, widen: 0 });
  expect(r.ctT).toEqual({ e: 520, h: 700 }); // the page reads this from the answer
  const pr = { results: [], engineTimings: [{ name: "Bing", time: 9000 }] };
  S.spdHook(pr, { type: "web" }, "probe", 9000, { meant: 0, rank: 0, widen: 0 });
  expect(pr.ctT.e).toBe(9000);
  S.spdHook({ results: [], engineTimings: [] }, { type: "images", page: 2 }, "", 40, { meant: 0, rank: 30, widen: 0 });
  S.spdPage({ ty: "web", dev: "phone", first: 1400, box: 7000, net: 1100, e: 520, h: 700, kb: 60, load: 2600, kpLate: 1 });
  S.spdPage({ ty: "web", dev: "phone", first: 90, box: 90, hit: 1 });
  S.spdPage({ ty: "weird<x>", dev: "tv", first: 10 });
  const st = S.spdStatus();
  expect(st.srv.web.n).toBe(1); // the probe search isn't counted
  expect(st.srv.web.e).toEqual([520, 520]);
  expect(st.srv.web.rank).toEqual([600, 600]);
  expect(st.srv["images+"].n).toBe(1); // page 2+ apart from first pages
  expect(st.pg["web|phone"]).toMatchObject({ n: 2, hit: 1, kpLate: 1, first: [1400, 1400], box: [7000, 7000], load: [2600, 2600] });
  expect(st.pg["weirdx|pc"].n).toBe(1);
  expect(S.pct([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9)).toBe(10);
  expect(S.pct([], 0.5)).toBe(null);
});

test("speed: the page's product ask joins the results hook's run for the same search instead of reading its pages again", async () => {
  let reads = 0;
  const prod = `<title>Quorvex Lamp 9</title><script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Quorvex Lamp 9", brand: "Quorvex", offers: { price: "49.00", priceCurrency: "USD" } })}</script>`;
  S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-spd-")), fetch: async (u) => { reads++; await new Promise((r) => setTimeout(r, 30)); return new Response(/shop/.test(u) ? prod : "<title>Quorvex Lamp 9 review</title><p>text</p>", { status: 200 }); } });
  const ok = () => Promise.resolve(true);
  const hook = ["https://shop.example/q9", "https://b.example/1", "https://c.example/2", "https://d.example/3"];
  const a = S.productFor("quorvex lamp 9", hook, ok);
  const b = S.productFor("quorvex lamp 9", hook.slice(0, 3), ok); // the page's own list: a part of the hook's
  const [va, vb] = await Promise.all([a, b]);
  expect(vb).toEqual(va);
  expect(reads).toBeLessThanOrEqual(hook.length);
  // a list with a page the hook's run never read is read on its own
  const before = reads;
  await S.productFor("quorvex lamp 9", ["https://e.example/9", ...hook.slice(0, 2)], ok);
  expect(reads).toBeGreaterThan(before);
});

// Alex's complaint ("its incredibly slow"), as a permanent check: page-1 Web results never wait for the top box's
// card / product data. Fails on v212 (the hook held them up to 1.6 s for slow product pages / Wikidata).
test("speed: results go out when the reranker is done, not when the slow card/product reads are", async () => {
  const real = globalThis.fetch;
  const slow = (ms) => new Promise((r) => setTimeout(r, ms));
  const prod = `<title>Quorvex Lamp 9</title><script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "Quorvex Lamp 9", brand: "Quorvex", offers: { price: "49.00", priceCurrency: "USD" } })}</script>`;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/rank")) { await slow(40); return new Response(JSON.stringify({ s: [0.9, 0.8, 0.7, 0.6], ms: 40 })); }
    if (u.includes("ct-vision")) return new Response("", { status: 404 });
    // v232 (SNIPPETS Round 2 rule 1): the meanings row's Wikidata lookup IS waited for (it starts before the engines,
    // __ctPre), so here it answers at once (no meanings); the card's page reads stay slow and are not waited for
    if (u.includes("wikidata.org")) return new Response(JSON.stringify({ search: [] }), { status: 200 });
    await slow(1500); // result pages, Wikipedia: slow
    return new Response(/shop2/.test(u) ? prod : "<title>Quorvex Lamp 9 review</title><p>text</p>", { status: 200 });
  };
  const S2 = await import("../files/index.js");
  S2._setVis("http://ct-vision:8077");
  S2.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-spd2-")), fetch: globalThis.fetch });
  try {
    const r = { results: ["https://shop2.example/q9", "https://b2.example/1", "https://c2.example/2", "https://d2.example/3"].map((url, i) => ({ url, title: `Quorvex Lamp 9 ${i}`, snippet: "A lamp." })), engineTimings: [{ name: "Bing", time: 150, resultCount: 4, status: "ok" }] };
    const t0 = Date.now();
    await globalThis.__ctResults(r, "quorvex lamp 9", { type: "web" });
    const took = Date.now() - t0;
    expect(took).toBeLessThan(700); // v212 waited ~1500 ms here
    expect(r.ctAi).toBe(1); // the reranker's part is still waited for
    expect(r.ctT.h).toBeLessThan(700);
    expect(typeof S2.spdStatus().late).toBe("number"); // (v232: Wikidata answers at once here, so nothing counts as late)
  } finally { globalThis.fetch = real; }
}, 10000);

// v217 (task 19 step 2): on a glance miss the AI summary starts on the server the moment the miss is known; the
// page's own /sumai (same search, same results) joins that run instead of starting a second, later one. Fails on
// v213 (no summary run until the page asks). The chat model's timing (gen, toks, ms per token) lands in spd.ai.
test("speed: a glance miss starts the summary at once; the page's /sumai joins it; spd.ai has the model's ms per token", async () => {
  const chats = [];
  const fake = Bun.serve({ port: 0, async fetch(req) {
    if (req.method !== "POST") return Response.json({ ok: true, chat: "Qwen/Qwen3-1.7B" });
    if (!req.url.endsWith("/chat")) return new Response("no", { status: 404 });
    const b = await req.json();
    const sys = String(b.messages[0].content);
    chats.push(/at-a-glance/.test(sys) ? "glance" : "sum");
    await new Promise((r) => setTimeout(r, 60));
    return Response.json(/at-a-glance/.test(sys) ? { text: "{}", model: "Qwen/Qwen3-1.7B", gen: 50, wait: 0, toks: 2, lookup: true } : { text: "Zorvex is a made-up word.", model: "Qwen/Qwen3-1.7B", gen: 120, wait: 0, toks: 8, lookup: true });
  } });
  S._setVis(`http://localhost:${fake.port}`);
  const body = JSON.stringify({ q: "zorvex quandle meaning", r: [{ t: "Zorvex one", s: "a", u: "https://a.example/1" }, { t: "Zorvex two", s: "b", u: "https://b.example/2" }, { t: "Zorvex three", s: "c", u: "https://c.example/3" }] });
  const route = (p) => S.routes.find((x) => x.path === p);
  const g = await (await route("/glance").handler(new Request("http://l/glance", { method: "POST", body }))).json();
  expect(g.a).toBe(null); // a miss
  await new Promise((r) => setTimeout(r, 10));
  expect(chats).toEqual(["glance", "sum"]); // the summary is already running before the page asks
  const s = await (await route("/sumai").handler(new Request("http://l/sumai", { method: "POST", body }))).json();
  expect(s.a).toBe("Zorvex is a made-up word.");
  expect(chats).toEqual(["glance", "sum"]); // joined, not asked twice
  const ai = S.spdStatus().ai;
  expect(ai.gl).toMatchObject({ n: 1, look: 1, toks: [2, 2], mpt: [25, 25] });
  expect(ai.sum).toMatchObject({ n: 1, toks: [8, 8], mpt: [15, 15] });
  fake.stop(true);
});

// Task 49 (speed): the page's /sumai joins the summary its /glance miss started even when the page's top results moved
// in between (a late reorder): one model run per search, never a second one queued behind the first. Fails on v246
// (cached per search + result URLs: "sum" asked twice).
test("speed: the page's /sumai joins the miss's summary run even when its top results moved", async () => {
  const chats = [];
  const fake = Bun.serve({ port: 0, async fetch(req) {
    if (req.method !== "POST") return Response.json({ ok: true, chat: "Qwen/Qwen3-1.7B" });
    const b = await req.json();
    const gl = /at-a-glance/.test(String(b.messages[0].content));
    chats.push(gl ? "glance" : "sum");
    await new Promise((r) => setTimeout(r, 60));
    return Response.json(gl ? { text: "{}", model: "Qwen/Qwen3-1.7B" } : { text: "Plimbrook is a made-up town.", model: "Qwen/Qwen3-1.7B" });
  } });
  S._setVis(`http://localhost:${fake.port}`);
  const rs = [{ t: "Plimbrook one", s: "a", u: "https://a.example/1" }, { t: "Plimbrook two", s: "b", u: "https://b.example/2" }, { t: "Plimbrook three", s: "c", u: "https://c.example/3" }];
  const route = (p) => S.routes.find((x) => x.path === p);
  const g = await (await route("/glance").handler(new Request("http://l/glance", { method: "POST", body: JSON.stringify({ q: "plimbrook ferry times", r: rs }) }))).json();
  expect(g.a).toBe(null);
  const s = await (await route("/sumai").handler(new Request("http://l/sumai", { method: "POST", body: JSON.stringify({ q: "plimbrook ferry times", r: [rs[1], rs[0], rs[2]] }) }))).json();
  expect(s.a).toBe("Plimbrook is a made-up town.");
  expect(chats).toEqual(["glance", "sum"]);
  fake.stop(true);
});

// v217: the chat model decodes with prompt lookup (same tokens, ~2x fewer model passes on copy-heavy answers) and
// falls back to plain generate on any error. The full check (tiny random Qwen3: same tokens as plain greedy) needs
// torch: test/chat_check.py, run here when torch is installed.
test("speed: ct-vision's chat uses prompt lookup decoding with a plain fallback (and test/chat_check.py when torch is here)", () => {
  const src = fs.readFileSync(new URL("../files/vision/app.py", import.meta.url), "utf8");
  const fn = /def chat\(messages, max_new(?:, emit=None, stop=None)?\):\n((?: {4}.*\n)+)/.exec(src)[1];
  expect(fn).toContain("prompt_lookup_num_tokens=CH_LOOKUP");
  expect(fn).toMatch(/CH_STAT\["lookup"\] = False/);
  expect(fn).toMatch(/if out is None: out = m\.generate\(\*\*x, .*\*\*kw\)/);
  const py = Bun.spawnSync(["python3", "-c", "import torch, transformers"]);
  if (py.exitCode !== 0) return; // no torch in this sandbox
  const r = Bun.spawnSync(["python3", "test/chat_check.py", "files/vision/app.py"], { cwd: new URL("..", import.meta.url).pathname });
  expect(r.stdout.toString()).toContain("chat lookup ok");
  // v282 (task 42): streamed answers match the whole answer, the stop event ends one, the box's asks go first
  for (const ok of ["chat stream ok, lookup", "chat stream ok, plain", "chat stop ok", "chat lock ok"]) expect(r.stdout.toString()).toContain(ok);
}, 180000);

// v335 (task 79 slice 1): a page load no longer downloads the page script, suffix list, theme CSS and font again
// (degoog's `/public/*.js` cache rule misses files in folders) nor 148 KB of inline custom CSS: inline.js adds one
// cache rule to degoog's server and links custom.css as a content-named file where degoog's <style> went.
test("v335 page assets cached: public cache rule + custom.css as a cached file at degoog's own spot", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ct-inl-"));
  const src = `${root}/app/src`, tmp = `${root}/tmp/`;
  fs.mkdirSync(`${src}/public/themes/degoog-theme`, { recursive: true }); fs.mkdirSync(`${src}/server`, { recursive: true }); fs.mkdirSync(tmp, { recursive: true });
  const layout = `<html><head>\n<link rel="stylesheet" href="/public/themes/degoog-theme/style.css?v=1" />\n    __THEME_CSS__ __PLUGIN_ASSETS__ __CUSTOM_CSS__\n  </head><body>__PAGE_CONTENT__</body></html>`;
  const idx = "app.use(trimSlash());\napp.use(`${BASE_PATH}/public/*.js`, async (c, next) => {\n  await next();\n  c.res.headers.set(\"Cache-Control\", \"public, max-age=31536000, immutable\");\n});\n";
  const css = fs.readFileSync(new URL("../files/custom.css", import.meta.url), "utf8");
  const code = fs.readFileSync(new URL("../files/inline.js", import.meta.url), "utf8").replaceAll('"/tmp/', `"${tmp}`).replaceAll("/app/src", src).replaceAll("cp $d", "x");
  fs.writeFileSync(`${tmp}inline.js`, code);
  const run = (lay, ix) => {
    fs.writeFileSync(`${src}/public/themes/degoog-theme/layout.html`, lay); fs.writeFileSync(`${src}/server/index.ts`, ix);
    fs.writeFileSync(`${tmp}ct.js`, "// page\n"); fs.writeFileSync(`${tmp}psl.enc`, "x"); fs.writeFileSync(`${tmp}ct.css`, css);
    const r = Bun.spawnSync(["bun", `${tmp}inline.js`], { stdout: "pipe", stderr: "pipe" }); if (process.env.DBG) console.log(r.stderr.toString().slice(0, 800));
    return { out: r.stdout.toString(), h: fs.readFileSync(`${src}/public/themes/degoog-theme/layout.html`, "utf8"), ix: fs.readFileSync(`${src}/server/index.ts`, "utf8") };
  };
  const a = run(layout, idx);
  expect(a.out).toContain("public cache: patched");
  const m = /<link rel="stylesheet" href="\/public\/ct\/(css\.[0-9a-f]{12}\.css)" id="ct-css">/.exec(a.h);
  expect(m).not.toBeNull();
  expect(a.h).not.toContain("__CUSTOM_CSS__"); // degoog's inline <style> has no spot left
  expect(a.h.indexOf(m[0])).toBeGreaterThan(a.h.indexOf("__PLUGIN_ASSETS__")); // same place among the stylesheets
  expect(fs.readFileSync(`${src}/public/ct/${m[1]}`, "utf8")).toBe(css.trim()); // the very text degoog inlined
  expect(S.pagePartMissing(a.h.replace("<body>", '<body><script defer src="/public/ct/psl.0123456789ab.js" id="ct-psl"></script>\n<script type="module" src="/public/ct/ct.aaaaaaaaaaaa.js" id="ct-inline"></script>'), (p) => !p.includes("/css."))).toBe(true); // css file gone = reported
  // again (every install): idempotent, one rule, the link replaced in place
  const b = run(a.h, a.ix);
  expect(b.out).toContain("public cache: in place");
  expect(b.ix.split("public cache (v335)").length).toBe(2);
  expect(b.h).toBe(a.h);
  // degoog changed its static rule: nothing patched, custom CSS stays inline (degoog's own tag)
  const c = run(layout, "app.use(serveStatic());\n");
  expect(c.out).toContain("not patched");
  expect(c.h).toContain("__CUSTOM_CSS__");
  expect(c.h).not.toContain("ct-css");
  // the rule itself: content-named and ?v= files a year, fonts a day, pages and degoog's own header untouched
  const mw = /\/\/ clean-titles: public cache \(v335\)\n([\s\S]*?\n\}\);)\n/.exec(a.ix)[1];
  let fn = null;
  new Function("app", "BASE_PATH", mw)({ use: (pat, f) => { expect(pat).toBe("/public/*"); fn = f; } }, "");
  const cc = async (p, st = 200, pre = null) => {
    const c = { req: { path: p.split("?")[0], url: "http://x" + p }, res: new Response("x", { status: st, headers: pre ? { "Cache-Control": pre } : {} }) };
    await fn(c, async () => {}); return c.res.headers.get("Cache-Control");
  };
  return (async () => {
    expect(await cc("/public/ct/ct.0123456789ab.js")).toBe("public, max-age=31536000, immutable");
    expect(await cc(`/public/ct/${m[1]}`)).toBe("public, max-age=31536000, immutable");
    expect(await cc("/public/themes/degoog-theme/style.css?v=0.20.1")).toBe("public, max-age=31536000, immutable");
    expect(await cc("/public/themes/degoog-theme/fonts/google-sans/static/GoogleSans-Medium.woff2")).toBe("public, max-age=86400");
    expect(await cc("/public/themes/degoog-theme/style.css")).toBeNull(); // unversioned: as before
    expect(await cc("/public/settings.html?v=1")).toBeNull();
    expect(await cc("/public/ct/ct.0123456789ab.js", 404)).toBeNull();
    expect(await cc("/public/app.js?v=1", 200, "x-degoog")).toBe("x-degoog");
  })();
});
