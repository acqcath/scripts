// The built page script (core + script.js) on real recorded results, rendered with degoog 1.2.0's own result
// template (test/fixtures/result.html, degoog-org/degoog e006d50) into a DOM (happy-dom). Checks what the user sees
// once the observer pass ran: copies merged, 2 per site with "N more" folds, dates on the source line.
import { test, expect } from "bun:test";
import fs from "node:fs";
import zlib from "node:zlib";
import { Window } from "happy-dom";
// task 141 (audit tests 9: ~10 s of this file was fixed sleeps): wait for the state the test needs, not a set time;
// gives up after `max` (longer than any old sleep), and the expect after it then fails as before. Waits that check
// something does NOT happen stay fixed sleeps.
const until = async (ok, max = 4000) => { const t0 = Date.now(); while (!ok() && Date.now() - t0 < max) await new Promise((r) => setTimeout(r, 10)); };
const REC_FILE = new URL("../rec/ct-recordings.json.gz", import.meta.url);
const HAS_RECS = fs.existsSync(REC_FILE); // recordings are private: kept with the user, not in the repo
const REC = HAS_RECS ? JSON.parse(zlib.gunzipSync(fs.readFileSync(REC_FILE))) : { searches: [], page: "", css: {} };
const TPL = fs.readFileSync(new URL("./fixtures/result.html", import.meta.url), "utf8");
const IMG_TPL = fs.readFileSync(new URL("./fixtures/image-card.html", import.meta.url), "utf8");
const PSL = fs.readFileSync(new URL("../psl.enc", import.meta.url), "utf8");
const CODE = fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8");
const { render, ctx } = require("./render.js");

const run = async (q, opts = {}) => {
  const win = new Window({ url: `https://degoog.local/search?q=${encodeURIComponent(q)}${opts.type ? `&type=${opts.type}` : ""}` });
  const { document } = win;
  document.body.innerHTML = '<div id="results-main"><div id="at-a-glance"></div><div id="results-list"></div></div>'; // degoog's search.html
  if (!opts.noPsl) win.CT_PSL = PSL;
  if (opts.sites) win.localStorage.setItem("ct-sites", JSON.stringify(opts.sites));
  for (const [k, v] of Object.entries(opts.store || {})) win.localStorage.setItem(k, v);
  for (const [k, v] of Object.entries(opts.session || {})) if (v != null) win.sessionStorage.setItem(k, v);
  for (const [k, v] of Object.entries(opts.globals || {})) globalThis[k] = win[k] = v; // page settings a test sets (CT_SLOT_MS)
  // The server: every bridge call fails, unless the test answers a route (opts.bridge[route] = {data, delay ms})
  win.fetch = async (url, init) => {
    // degoog's Settings routes (site choices): opts.settings(url, body) -> {status, json}
    if (String(url).startsWith("/api/settings/")) {
      const a = opts.settings ? opts.settings(String(url), init && init.body ? JSON.parse(init.body) : null, init && init.headers) : { status: 404 };
      return new win.Response(JSON.stringify(a.json || {}), { status: a.status || 200, headers: { "Content-Type": "application/json" } });
    }
    // The News search (Top stories): opts.news = {delay}, answered with the recorded news results for this search
    if (/^\/api\/search\?.*type=news/.test(String(url))) {
      const nr = opts.news && REC.searches.find((x) => x.type === "news" && q.includes(x.q));
      if (!nr) return new win.Response("{}", { status: 404 });
      await new Promise((r) => setTimeout(r, opts.news.delay || 0));
      return new win.Response(JSON.stringify({ results: nr.results }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    // Another type's search the page fetched (forums, science): opts.typed[type] = {results, delay}; opts.typedCalls logs them
    const ty = /^\/api\/search\?.*type=(forums|science)\b/.exec(String(url));
    if (ty) {
      if (opts.typedCalls) opts.typedCalls.push(ty[1]);
      const t = opts.typed && opts.typed[ty[1]];
      if (!t) return new win.Response("{}", { status: 404 });
      await new Promise((r) => setTimeout(r, t.delay || 0));
      return new win.Response(JSON.stringify({ results: t.results }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    // The Images search (images row): opts.images = {delay}, answered with the recorded image results for this search
    if (/^\/api\/search\?.*type=images/.test(String(url))) {
      if (opts.imgCalls) opts.imgCalls.push(String(url));
      const ir = opts.images && REC.searches.find((x) => x.type === "images" && q.includes(x.q));
      if (!ir) return new win.Response("{}", { status: 404 });
      await new Promise((r) => setTimeout(r, opts.images.delay || 0));
      return new win.Response(JSON.stringify({ results: ir.results }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    // A plain search the page made itself (People also ask answers): opts.search(q) -> results
    const ps = /^\/api\/search\?q=([^&]*)$/.exec(String(url));
    if (ps && opts.search) return new win.Response(JSON.stringify({ results: opts.search(decodeURIComponent(ps[1])) }), { status: 200, headers: { "Content-Type": "application/json" } });
    const query = init && init.body ? JSON.parse(init.body).query : "";
    const m = /^!cleantitles bridge (\w+)/.exec(query);
    // Another command (a card the page asks for, like "!weather pittsburgh"): opts.command = {html, delay}
    if (!m && opts.command && query.startsWith("!")) {
      const cmd = typeof opts.command === "function" ? opts.command(query) : opts.command; // a function: an answer per command
      if (opts.commands) opts.commands.push(query);
      await new Promise((r) => setTimeout(r, cmd.delay || 0));
      return new win.Response(JSON.stringify({ html: cmd.html }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (m && opts.calls) opts.calls.push({ route: m[1], params: new URLSearchParams(query.replace(/^!cleantitles bridge \w+ ?/, "")) });
    const a = m && opts.bridge && opts.bridge[m[1]];
    if (!a) return new win.Response("{}", { status: 404 });
    await new Promise((r) => setTimeout(r, a.delay || 0));
    let bd = {}; try { bd = JSON.parse(new URLSearchParams(query.replace(/^!cleantitles bridge \w+ ?/, "")).get("__body") || "{}"); } catch {}
    const html = JSON.stringify(typeof a.data === "function" ? a.data(bd) : a.data).replace(/&/g, "&amp;").replace(/</g, "&lt;");
    return new win.Response(JSON.stringify({ html }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  win.IntersectionObserver = class { observe() {} unobserve() {} };
  const errors = [];
  win.console.error = (...a) => errors.push(a.join(" "));
  win.console.warn = (...a) => errors.push(a.join(" "));
  win.addEventListener("error", (e) => errors.push(String(e.error && e.error.stack || e.message)));
  // Run it against this window's globals (document, location...), not the test runner's. MutationObserver is
  // replaced by one the test fires itself: browsers deliver records as a microtask right after the DOM change
  // (before paint), while happy-dom uses timers that sometimes never fire here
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
  globalThis.__ctAIW = win.__ctAIW = opts.aiw ? new Map(opts.aiw) : new Map(); // the page reads globalThis (the window, in a browser)
  globalThis.__ctPUBW = win.__ctPUBW = new Map(opts.pubw || []); // doi.org result -> publisher name from the server
  globalThis.__ctPRW = win.__ctPRW = new Map(opts.prw || []); // search -> product/repo card data from the server (v149)
  globalThis.__ctCHW = win.__ctCHW = new Map(opts.chw || []); // video address / thumbnail -> channel from the server (v164)
  globalThis.__ctIMGU = win.__ctIMGU = new Map((opts.res || []).filter((r) => r.thumbnail).map((r) => [r.thumbnail, r.url]));
  new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${CODE}\n}`)(scope);
  for (const k of Object.keys(opts.globals || {})) delete globalThis[k]; // read at load: never leaks into the next test
  const fire = (nodes) => { for (const m of mos) m.cb([{ type: "childList", addedNodes: nodes }], m); };
  const res = opts.res || REC.searches.find((x) => x.q === q && (opts.type ? x.type === opts.type : !x.type || x.type === "web")).results;
  // The page script starts at page load, before any results (as in degoog: results come from a later fetch)
  if (document.readyState === "loading") await new Promise((r) => document.addEventListener("DOMContentLoaded", r, { once: true }));
  await new Promise((r) => setTimeout(r, opts.engines || 0)); // the engines' time, while early answers arrive
  const list = document.getElementById("results-list");
  // Images tab: degoog's own image-card.html in a .image-card each (render-media.tsx _mediaCard), host without www.
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
  list.innerHTML = opts.type === "videos" ? `<div class="video-grid">${res.map((r, i) => `<div class="video-card" data-idx="${i}">${r.thumbnail ? `<div class="video-thumb-wrap"><img class="video-thumb" src="${r.thumbnail}"></div>` : ""}<span class="video-title">${r.title}</span><span class="video-source">${host(r.url)}</span></div>`).join("")}</div>`
    : opts.type === "images"
    ? res.map((r, i) => `<div class="image-card" data-idx="${i}">${render(IMG_TPL, { title: r.title, url: r.url, thumbnail_url: r.thumbnail || "", fallback_url: r.thumbnail || "", hostname: (() => { try { return new URL(r.url).hostname.replace(/^www\./, ""); } catch { return ""; } })() })}</div>`).join("")
    : res.map((r, i) => render(TPL, ctx(r, i))).join("");
  fire([...list.children]);
  const items = [...document.querySelectorAll("#results-list .result-item")];
  const visible = items.filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped"));
  return { win, document, res, items, visible, errors, fire, folds: [...document.querySelectorAll(".ct-fold")] };
};

(HAS_RECS ? test : test.skip)("page: real 'how to reset airpods' shows each document once and at most 2 per site", async () => {
  const { visible, errors } = await run("how to reset airpods");
  expect(errors).toEqual([]);
  const urls = visible.map((el) => el.querySelector("a.result-title").href);
  expect(urls).not.toContain("https://support.apple.com/en-gb/118531");
  expect(urls).not.toContain("https://m.youtube.com/watch?v=D0LZz3Zxk00");
  const per = {};
  for (const u of urls) { const h = new URL(u).hostname.split(".").slice(-2).join("."); per[h] = (per[h] || 0) + 1; }
  expect(Math.max(...Object.values(per))).toBeLessThanOrEqual(2);
});
(HAS_RECS ? test : test.skip)("page: real 'is windows 10 supported' folds the 3rd+ microsoft.com results under the 2nd; tap opens in place", async () => {
  const { folds, document } = await run("is windows 10 supported");
  expect(folds.length).toBe(1);
  const f = folds[0];
  expect(f.textContent).toBe("6 more from microsoft.com⌄");
  expect(f.previousElementSibling.querySelector("a.result-title").href).toBe("https://www.microsoft.com/en-us/windows/end-of-support");
  f.querySelector("button").click();
  expect(document.querySelectorAll(".ct-fold").length).toBe(0);
  const after = [...document.querySelectorAll("#results-list .result-item")];
  const i = after.findIndex((el) => el.querySelector("a.result-title").href === "https://www.microsoft.com/en-us/windows/end-of-support");
  const next6 = after.slice(i + 1, i + 7);
  expect(next6.every((el) => el.style.display === "" && /microsoft\.com/.test(new URL(el.querySelector("a.result-title").href).hostname))).toBe(true);
});
(HAS_RECS ? test : test.skip)("page: dates move from the snippet to the source line; snippet text keeps no leading date", async () => {
  const { items, res } = await run("steelers");
  let moved = 0;
  items.forEach((el, i) => {
    const d = el.querySelector(".result-url-row .ct-date");
    if (res[i].publishedAt && el.style.display !== "none") { expect(d).not.toBeNull(); moved++; }
    expect(el.querySelector(".result-snippet .result-date")).toBeNull();
  });
  expect(moved).toBeGreaterThan(0);
});
(HAS_RECS ? test : test.skip)("page: a search naming the site keeps all its results (mdn array map)", async () => {
  const { visible, folds } = await run("mdn array map");
  expect(visible.filter((el) => /developer\.mozilla\.org/.test(el.querySelector("a.result-title").href)).length).toBeGreaterThan(2);
  expect(folds.some((f) => /mozilla/.test(f.textContent))).toBe(false);
});
(HAS_RECS ? test : test.skip)("page: site prefs from the server (Hide, Prefer) apply before paint", async () => {
  const { visible } = await run("how to reset airpods", { sites: { "youtube.com": "hide", "wikihow.com": "prefer" } });
  expect(new URL(visible[0].querySelector("a.result-title").href).hostname).toBe("www.wikihow.com");
  expect(visible.some((el) => /youtube/.test(el.querySelector("a.result-title").href))).toBe(false);
});
(HAS_RECS ? test : test.skip)("page: public suffix file missing -> still works, sites = host names", async () => {
  const { visible } = await run("how to reset airpods", { noPsl: true });
  expect(visible.length).toBeGreaterThan(10);
});
(HAS_RECS ? test : test.skip)("page: arXiv copies merge into one result with version links", async () => {
  const { visible, document } = await run("attention is all you need pdf");
  const ax = visible.filter((el) => /arxiv\.org/.test(el.querySelector("a.result-title").href));
  expect(ax.length).toBe(1);
  expect(document.querySelectorAll(".ct-alts").length).toBeGreaterThan(0);
});
(HAS_RECS ? test : test.skip)("page: all recorded web searches replay without a single page-script error; merges and folds counted", async () => {
  const rows = [];
  for (const s of REC.searches.filter((x) => !x.type || x.type === "web")) {
    const { win, items, visible, folds, errors: errs } = await run(s.q);
    // safe() reports every step's error through console.error / console.warn
    const dups = items.filter((el) => el.dataset.ctDup).length, capped = items.filter((el) => el.dataset.ctCap).length;
    rows.push(`${s.q.padEnd(34)} ${String(items.length).padStart(2)} in · ${String(dups).padStart(2)} merged · ${String(visible.length).padStart(2)} shown · ${folds.length} fold lines`);
    win.close();
    expect(errs).toEqual([]);
  }
  if (process.env.CT_REPORT) console.log(rows.join("\n"));
  expect(rows.length).toBe(50);
}, 60000);

// Early answers: in hand when results arrive -> drawn in the same pass; late -> never drawn
const FIX = { fix: null, words: [], dym: "pyhton tutorial", related: ["python download", "python tutorial"] };
const QS = { q: ["What is Python used for?", "Is Python hard to learn?"] };
(HAS_RECS ? test : test.skip)("page: typo line, related searches and People also ask drawn with the results when their answers came first", async () => {
  const { document, win } = await run("python", { engines: 40, bridge: { fix: { data: FIX, delay: 5 }, qs: { data: QS, delay: 5 } } });
  expect(document.getElementById("ct-related")).not.toBeNull();
  expect(document.getElementById("ct-related").parentElement.id).toBe("results-list"); // v193: end of page 1, not under every endless-scroll page
  expect(document.getElementById("ct-qa")).not.toBeNull();
  expect(document.getElementById("ct-qa").querySelectorAll("details").length).toBe(2);
  win.close();
});
(HAS_RECS ? test : test.skip)("page: the same answers arriving after the results are dropped (nothing inserted later)", async () => {
  const { document, win, fire } = await run("python", { engines: 0, bridge: { fix: { data: FIX, delay: 60 }, qs: { data: QS, delay: 60 } } });
  await new Promise((r) => setTimeout(r, 120));
  const d = document.createElement("div");
  document.getElementById("results-list").append(d);
  fire([d]); // another pass after they came
  expect(document.getElementById("ct-related")).toBeNull();
  expect(document.getElementById("ct-qa")).toBeNull();
  expect(document.getElementById("ct-fix")).toBeNull();
  win.close();
});
(HAS_RECS ? test : test.skip)("page: a command card (weather at the end of the search) goes in only before the results are drawn", async () => {
  const card = { html: '<div class="wx">Pittsburgh 41°F</div>' };
  const a = await run("weather pittsburgh", { engines: 40, command: { ...card, delay: 5 } });
  expect(a.document.querySelector("#at-a-glance .ct-card")).not.toBeNull();
  a.win.close();
  const b = await run("weather pittsburgh", { engines: 0, command: { ...card, delay: 60 } });
  await new Promise((r) => setTimeout(r, 120));
  const d = b.document.createElement("div");
  b.document.getElementById("results-list").append(d);
  b.fire([d]);
  expect(!!b.document.querySelector("#at-a-glance .ct-card")).toBe(false);
  b.win.close();
});

(HAS_RECS ? test : test.skip)("page: Top stories only for news-like results, drawn before paint, never inserted later", async () => {
  // Not news-like (v49's rule fired here): nothing remembered, no News search
  const pers = { "ct-show": JSON.stringify({ pers: true }) }; // M1: kept past the tab only with Personalized results on
  const calm = await run("time in tokyo", { news: {}, store: pers });
  expect(calm.win.localStorage.getItem("ct-newsy")).toBeNull();
  // First visit to a news-like search: no News search was started, so nothing is added; the search is remembered
  const a = await run("steelers", { news: {}, store: pers });
  expect(a.errors).toEqual([]);
  expect(!!a.document.querySelector(".ct-news")).toBe(false);
  const store = { ...pers, "ct-newsy": a.win.localStorage.getItem("ct-newsy") };
  expect(store["ct-newsy"]).not.toContain("steelers"); // a hash, not the words
  // Next visit: the News search starts at page load; in hand before the results -> drawn in the same pass
  const b = await run("steelers", { news: { delay: 0 }, store, engines: 20 });
  expect(b.errors).toEqual([]);
  const box = b.document.querySelector(".ct-news");
  expect(box).not.toBeNull();
  expect(box.previousElementSibling.classList.contains("result-item")).toBe(true);
  // News answer slower than the engines: dropped, and nothing appears after the results are on screen
  const c = await run("steelers", { news: { delay: 60 }, store, engines: 0 });
  await new Promise((r) => setTimeout(r, 120));
  c.fire([]);
  expect(!!c.document.querySelector(".ct-news")).toBe(false);
});

(HAS_RECS ? test : test.skip)("page: News tab layout is decided before paint; recorded News pictures (upgradable hosts) keep the banner", async () => {
  for (const q of ["steelers", "nvidia"]) {
    const { items, errors } = await run(q, { type: "news" });
    expect(errors).toEqual([]);
    expect(items.length).toBeGreaterThan(40);
    expect(items.filter((el) => el.classList.contains("ct-lowres")).length).toBe(0);
  }
});

(HAS_RECS ? test : test.skip)("page: site choices in the result menu: Show / Hide, saved in degoog's block list, applied on the page", async () => {
  const calls = [];
  const lists = { domainBlockList: "example.org\nyoutube.com", domainScoreList: "" };
  const settings = (url, body, headers) => { calls.push([url, body, headers && headers["x-settings-token"]]); return url.endsWith("/general") ? { json: lists } : { json: { ok: true } }; };
  const { document, win, errors } = await run("how to reset airpods", { settings });
  win.sessionStorage.setItem("degoog-settings-token", "tok");
  expect(errors).toEqual([]);
  const yt = [...document.querySelectorAll("#results-list .result-item")].find((el) => /youtube\.com/.test(el.querySelector(".result-actions")?.dataset.host || ""));
  const seg = yt.querySelector(".result-actions-menu .ct-seg");
  expect([...seg.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Show", "Hide"]);
  expect(seg.querySelector('[aria-pressed="true"]').textContent).toBe("Show");
  // Hide: degoog's block list gets the site (not the subdomain); its results leave this page
  seg.querySelector('[data-ct-site="hide"]').click();
  await new Promise((r) => setTimeout(r, 20));
  expect(calls.at(-1)).toEqual(["/api/settings/domain-action", { kind: "block", source: "youtube.com" }, "tok"]);
  const ytRows = [...document.querySelectorAll("#results-list .result-item")].filter((el) => /youtube\.com/.test(el.querySelector(".result-actions")?.dataset.host || ""));
  expect(ytRows.every((el) => el.style.display === "none")).toBe(true);
  expect(JSON.parse(win.localStorage.getItem("ct-sites"))["youtube.com"]).toBe("hide");
  // Back to Show: the block line goes (other lines kept); no score line is written (an old one stays)
  calls.length = 0;
  seg.querySelector('[data-ct-site="normal"]').click();
  await new Promise((r) => setTimeout(r, 20));
  expect(calls.map((c) => c[0])).toEqual(["/api/settings/general", "/api/settings/field"]);
  expect(calls[1][1]).toEqual({ key: "domainBlockList", value: "example.org" });
  // Not signed in to Settings: nothing changes, the menu says why
  const b = await run("how to reset airpods", { settings: () => ({ status: 401 }) });
  const s2 = b.document.querySelector(".result-actions-menu .ct-seg");
  s2.querySelector('[data-ct-site="hide"]').click();
  await new Promise((r) => setTimeout(r, 20));
  expect(s2.parentElement.querySelector(".ct-seg-note").textContent).toBe("Sign in to Settings first");
  expect(b.win.localStorage.getItem("ct-sites")).toBeNull();
});
(HAS_RECS ? test : test.skip)("page: un-hiding never writes back a block list degoog left out for being too long", async () => {
  const calls = [];
  const settings = (url, body) => { calls.push(url); return url.endsWith("/general") ? { json: { domainBlockList: "", degoogOversizedFields: { domainBlockList: { chars: 70000, lines: 5000 } } } } : { json: { ok: true } }; };
  const { document } = await run("how to reset airpods", { settings, sites: { "youtube.com": "hide" } });
  const yt = [...document.querySelectorAll("#results-list .result-item")].find((el) => /youtube\.com/.test(el.querySelector(".result-actions")?.dataset.host || ""));
  const seg = yt.querySelector(".result-actions-menu .ct-seg");
  expect(seg.querySelector('[aria-pressed="true"]').textContent).toBe("Hide");
  seg.querySelector('[data-ct-site="normal"]').click();
  await new Promise((r) => setTimeout(r, 20));
  expect(calls).toEqual(["/api/settings/general"]);
  expect(seg.parentElement.querySelector(".ct-seg-note").textContent).toMatch(/too long/);
});

(HAS_RECS ? test : test.skip)("page: anti-SEO signs go to the server once per search, after the pass; auto-lowered sites say so in the menu", async () => {
  const calls = [];
  const { document, errors } = await run("mdn array map", { calls, store: { "ct-show": JSON.stringify({ pers: true }), "ct-sites-auto": JSON.stringify({ auto: ["w3schools.com"], seo: true }) }, sites: { "w3schools.com": "lower" } });
  expect(calls.filter((c) => c.route === "seo").length).toBe(0); // not inside the pass
  await new Promise((r) => setTimeout(r, 10));
  const seo = calls.filter((c) => c.route === "seo");
  expect(seo.length).toBe(1);
  const body = JSON.parse(seo[0].params.get("__body"));
  expect(body.hit["mdn2.netlify.app"]).toEqual(["copy"]);
  expect(body.seen).toContain("mozilla.org");
  const w3 = [...document.querySelectorAll(".result-item")].find((el) => (el.querySelector(".result-actions")?.dataset.host || "").includes("w3schools"));
  expect(w3 && w3.querySelector(".ct-seg-note")?.textContent).toBe("Lowered automatically (SEO signs). Your choice here wins.");
  expect(errors).toEqual([]);
  // Checks off in Settings: nothing sent
  const c2 = [];
  await run("mdn array map", { calls: c2, store: { "ct-sites-auto": JSON.stringify({ auto: [], seo: false }) } });
  await new Promise((r) => setTimeout(r, 10));
  expect(c2.filter((c) => c.route === "seo").length).toBe(0);
});

(HAS_RECS ? test : test.skip)("page: real '$AAPL' results from wsj.com carry the Paywall word on the source line, others don't", async () => {
  const { items, errors } = await run("$AAPL");
  const host = (el) => { try { return new URL(el.querySelector("a.result-title").href).hostname; } catch { return ""; } };
  const tagged = items.filter((el) => el.querySelector(".result-url-row .ct-paywall"));
  expect(tagged.length).toBeGreaterThan(0);
  for (const el of tagged) expect(/(^|\.)(wsj|marketwatch)\.com$/.test(host(el))).toBe(true);
  expect(tagged[0].querySelector(".ct-paywall").textContent).toBe("Paywall");
  expect(items.filter((el) => el.style.display !== "none" && /(^|\.)wsj\.com$/.test(host(el))).every((el) => el.querySelector(".ct-paywall"))).toBe(true);
  expect(errors).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: Images tab hides AI-image sites from the server's list before paint; the Web tab never uses it", async () => {
  const store = { "ct-aiimg": JSON.stringify({ v: "a1", list: ["canva.com", "magnific.com"] }) };
  const calls = [];
  const { document, errors } = await run("eiffel tower", { type: "images", store, calls });
  const cards = [...document.querySelectorAll(".image-card")];
  const src = (c) => c.querySelector(".image-source").textContent;
  expect(cards.filter((c) => c.style.display === "none").map(src).sort()).toEqual(cards.map(src).filter((h) => /(^|\.)(canva|magnific)\.com$/.test(h)).sort());
  expect(cards.some((c) => src(c) === "unsplash.com" && c.style.display !== "none")).toBe(true);
  expect(calls.find((c) => c.route === "aiimg").params.get("v")).toBe("a1");
  expect(errors).toEqual([]);
  const w = await run("how to reset airpods", { store, calls: [] });
  expect(w.errors).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: Images tab folds images with none of the search's words ('graphic' doesn't bring porn in); on-topic ones stay", async () => {
  const R = (title, url) => ({ title, url, thumbnail: "" });
  const res = [
    R("Inductive Sensor Proximity Sensor", "https://favpng.com/a"), R("Photo computer graphic video card", "https://www.freepik.com/b"),
    R("Researchers have created a bendable transparent display", "https://newatlas.com/c"), R("Proximity Sensor - Sensor Clipart", "https://flyclipart.com/d"),
    R("Gigi Rivera Cum Drenched Bukkake", "https://ge.xhamster.desi/e"), R("Cum drenched Foto Porno", "https://es.eporner.com/f"),
    R("A semi-transparent Sony camera", "https://petapixel.com/g"), R("Q26 Clear Object Detection Sensor", "https://www.bannerengineering.com/h"),
  ];
  const { document, errors } = await run("sensors graphic transparent", { type: "images", res });
  const cards = [...document.querySelectorAll(".image-card")];
  const hidden = cards.filter((c) => c.style.display === "none").map((c) => c.querySelector(".image-source").textContent).sort();
  expect(hidden).toEqual(["es.eporner.com", "ge.xhamster.desi"]);
  await until(() => document.querySelector(".ct-fold-img .ct-fold-b")); // v199: the row waits for endless scroll to run out
  const b = document.querySelector(".ct-fold-img .ct-fold-b");
  expect(b.textContent).toContain("2 folded · off-topic");
  b.click();
  expect(cards.every((c) => c.style.display !== "none")).toBe(true);
  expect(document.querySelector(".ct-fold-img")).toBe(null);
  expect(errors).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: Videos tab folds videos with none of the search's words, same rule as Images", async () => {
  const R = (title, url) => ({ title, url });
  const res = [R("How ultrasonic sensors work", "https://youtube.com/a"), R("Transparent graphic design tutorial", "https://vimeo.com/b"),
    R("Hot cum drenched compilation video", "https://xvideos.com/c"), R("Sensor basics explained simply", "https://youtube.com/d")];
  const { document, errors } = await run("sensors graphic transparent", { type: "videos", res });
  const hidden = [...document.querySelectorAll(".video-card")].filter((c) => c.style.display === "none").map((c) => c.querySelector(".video-source").textContent);
  expect(hidden).toEqual(["xvideos.com"]);
  await until(() => document.querySelector(".ct-fold-img .ct-fold-b")); // v199: the row waits for endless scroll to run out
  expect(document.querySelector(".ct-fold-img .ct-fold-b").textContent).toContain("1 folded · off-topic");
  expect(errors).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: image preview: picture and title open the page; 'more images' are the ones like the opened image, folded ones never", async () => {
  const R = (title, url, th) => ({ title, url, thumbnail: th });
  const res = [
    R("Fame FK-1 Mahogany Kalimba 17 keys", "https://musicstore.de/a", "/t/a"), R("Download Big Black Cock", "https://pngkit.com/b", "/t/b"),
    R("50+ Easy Kalimba Songs For Beginners", "https://carvedculture.com/c", "/t/c"), R("Kalimba 17 keys mahogany wood thumb piano", "https://amazon.com/d", "/t/d"),
    R("KALIMBA or calimba - Musical Instrument", "https://kaypacha.com.ar/e", "/t/e"), R("Mahogany 17 keys kalimba with hammer", "https://seeds.com/f", "/t/f"),
  ];
  const { document, win, fire, errors } = await run("kalimba", { type: "images", res });
  const cards = [...document.querySelectorAll(".image-card")];
  cards[0].classList.add("selected");
  const panel = document.createElement("div");
  panel.innerHTML = `<img id="media-preview-img" src="/big"><div id="media-preview-info"><h3 class="media-preview-title">Fame FK-1 Mahogany Kalimba 17 keys</h3><a class="media-preview-link" href="https://musicstore.de/a">musicstore.de</a></div><div id="media-preview-more"><div class="media-preview-more-grid">${cards.slice(1).map((c) => `<button class="media-preview-more-item"><img src="${c.querySelector("img").getAttribute("src")}"></button>`).join("")}</div></div>`;
  document.body.append(panel);
  fire([panel]);
  await new Promise((r) => setTimeout(r, 30)); // the AI isn't there (bridge fails): words order
  const strip = [...document.querySelectorAll("#media-preview-more .media-preview-more-img")].map((i) => i.getAttribute("src"));
  expect(strip.slice(0, 2).sort()).toEqual(["/t/d", "/t/f"]); // same 17 keys / mahogany first
  expect(strip).not.toContain("/t/b"); // folded (no "kalimba") never shown
  const a = document.querySelector("#media-preview-info .media-preview-title a");
  expect(a.getAttribute("href")).toBe("https://musicstore.de/a");
  expect(errors).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: image AI folds pictures that don't show the search (even titled with it), brings back ones the words rule folded, orders related images by look", async () => {
  const R = (title, url, th) => ({ title, url, thumbnail: th });
  const res = [
    R("Kalimba 17 keys mahogany", "https://a.com/1", "/t/1"), R("Kalimba thumb piano beginner", "https://b.com/2", "/t/2"),
    R("kalimba kalimba kalimba hot pics", "https://spam.com/3", "/t/3"), R("Kalimba songs for beginners", "https://c.com/4", "/t/4"),
    R("IMG 2231 wooden instrument photo", "https://d.com/5", "/t/5"), R("Kalimba with hammer and bag", "https://e.com/6", "/t/6"),
    R("Kalimba tuning chart", "https://f.com/7", "/t/7"),
  ];
  const p = [0.31, 0.22, 0.0002, 0.18, 0.4, 0.27, 0.12];
  const { document, fire, errors } = await run("kalimba", { type: "images", res, bridge: { vis: { data: { p }, delay: 5 }, near: { data: { sim: [0.9, 0.5, 0.8, 0.1, 0.2] }, delay: 5 } } });
  const cards = [...document.querySelectorAll(".image-card")];
  expect(cards.every((c) => c.classList.contains("ct-vpend") || c.style.display === "none")).toBe(true); // waiting, picture hidden
  await new Promise((r) => setTimeout(r, 40));
  const src = (c) => c.querySelector(".image-source").textContent;
  expect(cards.filter((c) => c.style.display === "none").map(src)).toEqual(["spam.com"]); // its title says kalimba, its picture doesn't
  expect(cards.find((c) => src(c) === "d.com").style.display).toBe(""); // words rule folded it, the AI sees a kalimba
  expect(cards.some((c) => c.classList.contains("ct-vpend"))).toBe(false);
  await until(() => document.querySelector(".ct-fold-img .ct-fold-b")); // v199: the row waits for endless scroll to run out
  expect(document.querySelector(".ct-fold-img .ct-fold-b").textContent).toContain("1 folded · off-topic");
  cards[0].classList.add("selected");
  const panel = document.createElement("div");
  panel.innerHTML = `<div id="media-preview-info"></div><div id="media-preview-more"><div class="media-preview-more-grid"><button class="media-preview-more-item"><img src="/x"></button></div></div>`;
  document.body.append(panel);
  fire([panel]);
  await new Promise((r) => setTimeout(r, 30));
  const strip = [...document.querySelectorAll("#media-preview-more .media-preview-more-img")].map((i) => i.getAttribute("src"));
  expect(strip.slice(0, 3)).toEqual(["/t/2", "/t/5", "/t/4"]); // most alike first (by the AI's similarity)
  expect(strip).not.toContain("/t/3");
  expect(errors).toEqual([]);
});

const aiKeyT = (u) => { try { const x = new URL(u); return (x.host.replace(/^www\./, "") + x.pathname.replace(/\/$/, "") + x.search).toLowerCase(); } catch { return u; } };
(HAS_RECS ? test : test.skip)("page: answer AI's verdicts (from the server, in degoog's search answer) decide relevance and the featured snippet", async () => {
  const rec = REC.searches.find((x) => x.q === "how tall is the eiffel tower" && !x.type).results;
  const off = rec[5].url;
  const best = { s: "The Eiffel Tower is 330 metres (1,083 ft) tall, about the same height as an 81-storey building.", p: 0.93 };
  const aiw = rec.map((r, i) => [aiKeyT(r.url), { p: r.url === off ? 0.001 : 0.6, best: i === 2 ? best : i === 0 ? { s: "Visit the tower every day of the year.", p: 0.2 } : null }]);
  const { document, items, errors, win } = await run("how tall is the eiffel tower", { aiw, engines: 40 });
  const hidden = items.filter((el) => el.dataset.ctUnrel).map((el) => el.dataset.resultUrl || el.querySelector("a.result-title").href);
  expect(hidden.map(aiKeyT)).toEqual([aiKeyT(off)]); // only the one the AI scored as off-topic folds
  const card = document.querySelector("#at-a-glance .ct-ans");
  expect(card && card.textContent).toContain("330 metres"); // the AI's best-answering sentence, not the word rule's pick
  expect(errors).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: AI snippet on a search not worded as a question only when the AI is sure (>= 0.8)", async () => {
  const rec = REC.searches.find((x) => x.q === "golden gate bridge" && !x.type).results;
  const mk = (p) => rec.map((r, i) => [aiKeyT(r.url), { p: 0.6, best: i === 1 ? { s: "The Golden Gate Bridge is a suspension bridge spanning the Golden Gate strait in San Francisco.", p } : null }]);
  let { document } = await run("golden gate bridge", { aiw: mk(0.92), engines: 40 });
  expect(document.querySelector("#at-a-glance .ct-ans")?.textContent || "").toContain("suspension bridge spanning");
  ({ document } = await run("golden gate bridge", { aiw: mk(0.6), engines: 40 }));
  expect(document.querySelector("#at-a-glance .ct-ans")?.textContent || "").not.toContain("suspension bridge spanning");
});

(HAS_RECS ? test : test.skip)("page: local answer card is in the panel area in the same pass as the results; back after degoog clears it; none on other searches", async () => {
  const { document, win, fire, errors } = await run("5 mi in km");
  const g = document.getElementById("at-a-glance");
  const card = g.querySelector(".ct-ans");
  expect(card && card.querySelector(".ct-ans-value").textContent).toBe("8.04672 km");
  expect(card.querySelector(".ct-ans-label").textContent).toContain("Unit converter");
  expect(card.dataset.copy).toBe("8.04672");
  expect(g.firstElementChild).toBe(card);
  // degoog clears the panel area at the start of each search: the card is put back in the same pass
  g.innerHTML = "";
  fire([]);
  expect(g.querySelector(".ct-ans .ct-ans-value").textContent).toBe("8.04672 km");
  // Pattern answer: a blue title link
  const p = await run("CVE-2021-44228");
  expect(p.document.querySelector("#at-a-glance .ct-ans a.ct-ans-title").getAttribute("href")).toBe("https://nvd.nist.gov/vuln/detail/CVE-2021-44228");
  const n = await run("how to reset airpods");
  expect(!!n.document.querySelector(".ct-ans")).toBe(false);
  // Tap copies and says so in the label line
  let copied = "";
  win.navigator.clipboard.writeText = async (t) => { copied = t; };
  g.querySelector(".ct-ans .ct-ans-value").dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
  await new Promise((r) => setTimeout(r, 5));
  expect(copied).toBe("8.04672");
  expect(g.querySelector(".ct-ans").classList.contains("ct-copied")).toBe(true);
  expect(errors).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: AI spot kept at its final size before the results on AI-worded searches; ai-summary's panel laid over it; failure says so in place", async () => {
  const store = { "ct-sites-auto": JSON.stringify({ auto: [], seo: false, ai: { on: true } }) };
  const { document, fire, errors } = await run("why is the sky blue", { store });
  const g = document.getElementById("at-a-glance");
  expect(g.firstElementChild.className).toBe("ct-ai");
  expect(g.querySelectorAll(".ct-ai .ct-ai-line").length).toBe(3);
  expect(g.querySelector(".ct-ai-label").textContent).toBe("✦ AI summary");
  // degoog places the panel after the results: first panel clears the area (search-utils _placeGlancePanel)
  const panel = () => { const w = document.createElement("div"); w.className = "results-slot-panel degoog-panel"; w.setAttribute("data-slot-order", "0"); w.innerHTML = '<div class="results-slot-panel-body"><div class="glance-ai" data-stream="1"><div class="glance-ai-summary-wrap"><div class="glance-ai-body glance-ai-body--clamped"><div class="glance-ai-stream" data-state="pending"></div></div><button class="glance-ai-expand">Read more</button></div></div></div>'; return w; };
  g.innerHTML = "";
  const w = panel();
  g.append(w);
  fire([w]);
  expect([...g.children].some((c) => c.classList.contains("ct-ai"))).toBe(true);
  expect(w.classList.contains("ct-ai-panel")).toBe(true);
  expect(w.style.display).toBe("");
  // degoog's sweep at the end removes what it didn't place (our spot): put back in the same pass
  g.querySelector(".ct-ai").remove();
  fire([]);
  expect([...g.children].some((c) => c.classList.contains("ct-ai"))).toBe(true);
  // The answer fails: same spot says so
  w.querySelector(".glance-ai-stream").dataset.state = "error";
  fire([]);
  expect(g.querySelector(".ct-ai").classList.contains("ct-ai-fail")).toBe(true);
  expect(errors).toEqual([]);
  // A how-to search: no spot, and ai-summary's panel is never drawn
  const h = await run("how to reset airpods", { store });
  const hg = h.document.getElementById("at-a-glance");
  expect(hg.querySelector(".ct-ai")).toBeNull();
  const w2 = panel();
  hg.append(w2);
  h.fire([w2]);
  expect(w2.style.display).toBe("none");
  // ai-summary not set up: nothing reserved even on an AI-worded search
  const off = await run("why is the sky blue");
  expect(off.document.querySelector(".ct-ai")).toBeNull();
  // ⌄ opens it (user's tap): ai-summary's own read-more is pressed
  const o = await run("iphone 16 vs iphone 17", { store });
  const og = o.document.getElementById("at-a-glance");
  const w3 = panel(); let pressed = 0; w3.querySelector(".glance-ai-expand").addEventListener("click", () => pressed++);
  og.append(w3); o.fire([w3]);
  og.querySelector(".ct-ai-more").dispatchEvent(new o.win.MouseEvent("click", { bubbles: true }));
  expect(pressed).toBe(1);
  expect(og.classList.contains("ct-ai-opened")).toBe(true);
});

(HAS_RECS ? test : test.skip)("page: endoflife.date answer drawn with the results when in hand; dropped when it comes later", async () => {
  const win = [{ cycle: "10-22h2-w", eol: "2025-10-14", latest: "10.0.19045" }];
  const calls = [];
  const a = await run("is windows 10 supported", { engines: 40, calls, bridge: { eol: { data: { cycles: win }, delay: 5 } } });
  expect(calls.find((c) => c.route === "eol").params.get("p")).toBe("windows");
  expect(a.document.querySelector("#at-a-glance .ct-ans .ct-ans-value").textContent).toBe("No");
  expect(a.document.querySelector("#at-a-glance .ct-ans .ct-ans-l").textContent).toBe("Windows 10 support · endoflife.date");
  const b = await run("is windows 10 supported", { engines: 0, bridge: { eol: { data: { cycles: win }, delay: 60 } } });
  await new Promise((r) => setTimeout(r, 80));
  b.fire([]);
  // The late answer is dropped; what's there is the featured snippet, drawn with the results in the same pass
  expect(b.document.querySelector(".ct-ans")?.dataset.kind ?? "none").toBe("snippet");
  expect(b.document.querySelector(".ct-ans .ct-ans-text").textContent).toContain("Windows 10");
  expect(a.errors.concat(b.errors)).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: Wikidata fact drawn with the results when in hand (pittsburgh population)", async () => {
  const calls = [];
  const d = { label: "Pittsburgh", desc: "city in Pennsylvania", v: [{ amount: "+302971", asOf: "+2020-04-01T00:00:00Z" }] };
  const a = await run("pittsburgh population", { engines: 40, calls, bridge: { wd: { data: { d }, delay: 5 } } });
  const c = calls.find((x) => x.route === "wd");
  expect([c.params.get("f"), c.params.get("s")]).toEqual(["population", "pittsburgh"]);
  expect(a.document.querySelector("#at-a-glance .ct-ans .ct-ans-value").textContent).toBe("302,971");
  expect(a.document.querySelector("#at-a-glance .ct-ans .ct-ans-l").textContent).toBe("Pittsburgh · population · Wikidata");
  expect(a.errors).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: CMU card for '15-213' and '15213' (server says the course exists), none for '15-213 malloc lab'", async () => {
  const c = { course: { name: "Introduction to Computer Systems", units: "12", prereqs: "15-122" }, fces: [{ year: 2026, semester: "spring", instructor: "RAILING, BRIAN", numRespondents: 100, responseRate: "50%", hrsPerWeek: 14.3, rating: [0, 0, 0, 0, 0, 0, 0, 4.3, 4.0], location: "Pittsburgh" }] };
  for (const q of ["15-213", "15213"]) {
    const calls = [];
    const a = await run(q, { engines: 40, calls, bridge: { cmu: { data: { c }, delay: 5 } } });
    expect(calls.find((x) => x.route === "cmu").params.get("id")).toBe("15-213");
    const card = a.document.querySelector("#at-a-glance .ct-ans");
    expect(card.querySelector("a.ct-ans-title").textContent).toBe("15-213 Introduction to Computer Systems");
    expect([...card.querySelectorAll(".ct-ans-detail")[0].children].map((x) => x.textContent)).toEqual(["12 units", "14.3 hrs/wk", "4.0 ★★★★★", "prereq 15-122"]);
    expect(card.querySelector(".ct-stars").style.getPropertyValue("--r")).toBe("4");
    expect(card.querySelectorAll(".ct-fit")[1].textContent).toContain("Spring 2026");
    expect(card.querySelectorAll(".ct-fit")[1].querySelector(".ct-it").textContent).toBe("Brian Railing 4.3");
    expect(a.errors).toEqual([]);
  }
  const calls = [];
  const m = await run("15-213 malloc lab", { engines: 40, calls, bridge: { cmu: { data: { c }, delay: 5 } } });
  expect(calls.some((x) => x.route === "cmu")).toBe(false);
  expect(!!m.document.querySelector(".ct-ans")).toBe(false);
});

(HAS_RECS ? test : test.skip)("page: sports card for 'steelers' drawn with the results when in hand: logos boxed, scores, winner, status", async () => {
  const g = { state: "post", detail: "Final", date: new Date(Date.now() - 4 * 3600000).toISOString(), league: "NFL", week: "Week 12", team: "PIT", away: { abbr: "CLE", name: "Browns", score: "17", record: "3-7", logo: "/api/proxy/image?url=x&sig=1", lines: ["0", "7", "3", "7"] }, home: { abbr: "PIT", name: "Steelers", score: "24", winner: true, record: "7-3", logo: "/api/proxy/image?url=y&sig=2", lines: ["7", "10", "0", "7"] } };
  const calls = [];
  const a = await run("steelers", { engines: 40, calls, bridge: { sports: { data: { g }, delay: 5 } } });
  expect(calls.find((x) => x.route === "sports").params.get("q")).toBe("steelers");
  const card = a.document.querySelector("#at-a-glance .ct-ans[data-kind=sports]");
  expect(card.querySelector(".ct-ans-l").textContent).toBe("NFL · Week 12");
  expect(card.querySelector(".ct-sp-status").textContent).toBe("Final");
  expect([...card.querySelectorAll(".ct-sp-score")].map((x) => x.textContent)).toEqual(["17", "24"]);
  expect([...card.querySelectorAll(".ct-sp-rec")].map((x) => x.textContent)).toEqual(["3–7", "7–3"]);
  expect(card.querySelectorAll(".ct-sp-logo").length).toBe(2);
  expect(card.querySelector(".ct-sp-team.ct-win .ct-sp-abbr").textContent).toBe("PIT");
  expect(card.querySelectorAll(".ct-sp-ls tr").length).toBe(3);
  expect(card.querySelector(".ct-ans-value")).toBeNull();
  expect(a.errors).toEqual([]);
  // A word that isn't a team: asked (the server knows team names) but no card
  const b = await run("python", { engines: 40, bridge: { sports: { data: { g: null }, delay: 5 } } });
  expect(!!b.document.querySelector(".ct-ans")).toBe(false);
});

(HAS_RECS ? test : test.skip)("page: knowledge panel for real 'taylor swift' (Britannica article in the results), compact on narrow screens; dropped when late; none without the article", async () => {
  const kp = { qid: "Q26876", title: "Taylor Swift", name: "Taylor Swift", type: "person", desc: "American singer-songwriter (born 1989)", extract: "Taylor Alison Swift is an American singer-songwriter.", facts: [{ k: "Born", v: "Dec 13, 1989" }, { k: "Occupation", v: "singer-songwriter, record producer" }], photo: "/api/proxy/image?url=x&sig=1" };
  const calls = [];
  const a = await run("taylor swift", { engines: 40, calls, bridge: { kp: { data: { kp }, delay: 5 } } });
  expect(calls.find((x) => x.route === "kp").params.get("q")).toBe("taylor swift");
  // v172 ⚑: the card's data is the top box (one fixed-size box), not a card in the list
  const card = a.document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]');
  expect(card).not.toBeNull();
  expect(a.document.querySelector("#results-list > .ct-kp")).toBeNull();
  expect(card.querySelector(".ct-info-n").textContent).toBe("Taylor Swift");
  expect(card.querySelector(".ct-info-n").getAttribute("href")).toBe("https://en.wikipedia.org/wiki/Taylor_Swift");
  expect(card.textContent).toContain("American singer-songwriter (born 1989)");
  expect(card.textContent).toContain("Born: Dec 13, 1989");
  expect(card.querySelector(".ct-ans-l").textContent).toBe("From Wikipedia");
  expect(a.errors).toEqual([]);
  // Same answer after the results are on screen: not put on top of them
  const b = await run("taylor swift", { engines: 0, bridge: { kp: { data: { kp }, delay: 60 } } });
  await new Promise((r) => setTimeout(r, 80));
  b.fire([]);
  expect(!!b.document.querySelector('.ct-kp, .ct-ans[data-kind="info"]')).toBe(false);
  // Real 'jaguar': no Jaguar article in the results (cars first) -> no panel; how-to searches never ask
  const c = await run("jaguar", { engines: 40, bridge: { kp: { data: { kp: { ...kp, title: "Jaguar", name: "Jaguar" } }, delay: 5 } } });
  expect(!!c.document.querySelector('.ct-kp, .ct-ans[data-kind="info"]')).toBe(false);
  const calls2 = [];
  await run("how to reset airpods", { engines: 0, calls: calls2 });
  expect(calls2.some((x) => x.route === "kp")).toBe(false);
});

(HAS_RECS ? test : test.skip)("page: same-shape results on real searches: reddit threads as plain results (no boxes, no PAA), PDF word, react.dev first", async () => {
  const r = await run("best mechanical keyboard reddit", { engines: 0 });
  expect(r.document.querySelectorAll(".ct-grp").length).toBe(0); // no Discussions / Videos box
  expect(r.document.getElementById("ct-qa")).toBeNull();
  expect(r.errors).toEqual([]);
  const p = await run("attention is all you need pdf", { engines: 0 });
  const pdfs = [...p.document.querySelectorAll(".result-item")].filter((el) => el.querySelector(".ct-pdf"));
  expect(pdfs.length).toBeGreaterThan(0);
  for (const el of pdfs) { const u = new URL(el.querySelector("a.result-title").href); expect(/\.pdf$/i.test(u.pathname) || /arxiv\.org$/.test(u.hostname)).toBe(true); }
  expect(p.document.querySelectorAll(".ct-grp").length).toBe(0);
  const d = await run("react useEffect cleanup", { engines: 0 });
  expect(new URL(d.visible[0].querySelector("a.result-title").href).hostname).toBe("react.dev");
  expect(!!d.document.querySelector(".ct-only")).toBe(false);
  // Not shaped: boxes still come (airpods has Discussions + Videos)
  const a = await run("how to reset airpods", { engines: 0 });
  expect(a.document.querySelectorAll(".ct-grp").length).toBeGreaterThan(0);
  expect(p.errors.concat(d.errors, a.errors)).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: 'Open archived copy' in each result's menu asks the server only on tap and opens what it found", async () => {
  const calls = [];
  const r = await run("$AAPL", { engines: 0, calls, bridge: { arch: { data: { a: { url: "https://archive.ph/AbC12", src: "archive.today" } }, delay: 5 } } });
  const items = [...r.document.querySelectorAll("#results-list .result-item")];
  expect(items.filter((el) => el.querySelector(".result-actions-menu .ct-arch")).length).toBe(items.filter((el) => el.querySelector(".result-actions-menu")).length);
  expect(calls.some((c) => c.route === "arch")).toBe(false); // nothing asked before the tap
  const wsj = items.find((el) => /(^|\.)wsj\.com$/.test(new URL(el.querySelector("a.result-title").href).hostname));
  const opened = [];
  r.win.open = () => { const w = { closed: false, document: { body: {} }, location: { replace: (u) => opened.push(u) } }; return w; };
  wsj.querySelector(".ct-arch:not(.ct-qv-b)").click();
  await new Promise((res) => setTimeout(res, 30));
  const c = calls.find((x) => x.route === "arch");
  expect(c.params.get("u")).toBe(wsj.querySelector("a.result-title").href);
  expect(c.params.get("pw")).toBe("1");
  expect(opened).toEqual(["https://archive.ph/AbC12"]);
  expect(r.errors).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: images row for a search you opened the Images tab for (real 'golden gate bridge' pictures), drawn with the results or not at all", async () => {
  const qh = (q) => { let h = 2166136261; for (const c of q) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
  const store = { "ct-visual": JSON.stringify({ [qh("golden gate bridge")]: Date.now() }) };
  const imgCalls = [];
  const a = await run("golden gate bridge", { engines: 40, store, imgCalls, images: { delay: 5 } });
  expect(imgCalls.length).toBe(1);
  const sec = a.document.querySelector(".ct-imgs");
  expect(sec).not.toBeNull();
  expect(sec.querySelectorAll(".ct-im").length).toBe(12);
  expect(sec.previousElementSibling.classList.contains("result-item")).toBe(true); // after the first result
  expect(a.errors).toEqual([]);
  // Late: dropped
  const b = await run("golden gate bridge", { engines: 0, store, images: { delay: 60 } });
  await new Promise((r) => setTimeout(r, 80));
  b.fire([]);
  expect(!!b.document.querySelector(".ct-imgs")).toBe(false);
  // Not visual (no picture words, never opened the Images tab): no image search at all
  const c = [];
  await run("golden gate bridge", { engines: 0, imgCalls: c, images: { delay: 0 } });
  expect(c.length).toBe(0);
});

(HAS_RECS ? test : test.skip)("page: Quick view opens under the result on tap (recipe: facts, 8 ingredients + 'N more', 3 steps), closes on a second tap", async () => {
  const calls = [];
  const v = { kind: "recipe", title: "Cookies", facts: [["Rating", "4.9 ★ (3,120)"], ["Total time", "1 hr 15 min"], ["Serves", "24"]], lists: [{ label: "ingredients", items: Array.from({ length: 11 }, (_, i) => `item ${i + 1}`) }, { label: "steps", items: ["a", "b", "c", "d"], ordered: true }], text: [] };
  const r = await run("chocolate chip cookie recipe", { engines: 0, calls, bridge: { qv: { data: { v }, delay: 5 } } });
  expect(calls.some((c) => c.route === "qv")).toBe(false);
  const el = r.visible[0];
  el.querySelector(".ct-qv-b").click();
  await new Promise((res) => setTimeout(res, 30));
  expect(calls.find((c) => c.route === "qv").params.get("u")).toBe(el.querySelector("a.result-title").href);
  const box = el.querySelector(".result-body > .ct-qv");
  expect([...box.querySelector(".ct-qv-facts").children].map((x) => x.textContent)).toEqual(["4.9 ★★★★★ (3,120)", "1 hr 15 min", "Serves 24"]);
  expect(box.querySelector(".ct-qv-facts .ct-stars").style.getPropertyValue("--r")).toBe("4.9");
  const [ing, st] = box.querySelectorAll(".ct-qv-list");
  expect([...ing.children].filter((x) => !x.hidden).length).toBe(8);
  expect(box.querySelector(".ct-qv-more").textContent).toBe("3 more ingredients ⌄");
  expect(st.tagName).toBe("OL");
  box.querySelector(".ct-qv-more").click();
  expect([...ing.children].filter((x) => !x.hidden).length).toBe(11);
  el.querySelector(".ct-qv-b").click();
  expect(el.querySelectorAll(".ct-qv").length).toBe(0);
  // A page with nothing readable says so
  const r2 = await run("chocolate chip cookie recipe", { engines: 0, bridge: { qv: { data: { v: null }, delay: 1 } } });
  r2.visible[1].querySelector(".ct-qv-b").click();
  await new Promise((res) => setTimeout(res, 20));
  expect(r2.visible[1].querySelector(".ct-qv").textContent).toBe("No quick view for this page");
  expect(r.errors.concat(r2.errors)).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: recipe search: stars + time on the source line from this browser's copy before paint; others asked after and kept for next time", async () => {
  const qh = (q) => { let h = 2166136261; for (const c of String(q).trim().toLowerCase()) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
  const res = REC.searches.find((x) => x.q === "chocolate chip cookie recipe" && !x.type).results;
  const first = res[0].url;
  const store = { "ct-qvs": JSON.stringify({ [qh(first)]: ["4.9 ★ · 1 hr 15 min", Date.now()] }) };
  const calls = [];
  const r = await run("chocolate chip cookie recipe", { engines: 0, store, calls, bridge: { qvs: { data: { s: { [res[1].url]: "4.7 ★ · 40 min" } }, delay: 1 } } });
  const lines = [...r.document.querySelectorAll(".ct-stars-l")].map((x) => x.textContent);
  expect(lines).toEqual(["4.9 ★★★★★ · 1 hr 15 min"]);
  await new Promise((res2) => setTimeout(res2, 30));
  const c = calls.find((x) => x.route === "qvs");
  expect(c).toBeTruthy();
  expect(r.document.querySelectorAll(".ct-stars-l").length).toBe(1); // nothing added after paint
  expect(JSON.parse(r.win.localStorage.getItem("ct-qvs"))[qh(res[1].url)][0]).toBe("4.7 ★ · 40 min");
  // Not a recipe/review search: nothing asked
  const calls2 = [];
  await run("how to reset airpods", { engines: 0, calls: calls2 });
  await new Promise((res2) => setTimeout(res2, 10));
  expect(calls2.some((x) => x.route === "qvs")).toBe(false);
  expect(r.errors).toEqual([]);
});

test("page: meaning switcher at the top on every tab; after a tap the same row with that meaning marked", async () => {
  const alts = [{ label: "Python", desc: "general-purpose programming language" }, { label: "Python", desc: "genus of reptiles" }, { label: "Pythonidae", desc: "family of snakes" }];
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Python tutorial ${i}`, url: `https://site${i}.com/python-${i}`, snippet: "Learn the programming language step by step.", sources: ["bing"] }));
  const store = {};
  const calls = [];
  const a = await run("python", { res, engines: 40, calls, bridge: { kp: { data: { kp: { alts } }, delay: 5 } } });
  const row = a.document.querySelector("#results-main > .ct-mean");
  // ⚑ 1797708227452: the row is on top of everything (above the answer box), not inside the results under it
  expect(row && row === a.document.getElementById("results-main").firstElementChild).toBe(true);
  expect(row.nextElementSibling.id).toBe("at-a-glance");
  expect([...row.children].map((c) => [c.textContent, c.classList.contains("ct-mean-cur")])).toEqual([["general-purpose programming language", true], ["genus of reptiles", false], ["family of snakes", false]]);
  expect(new URL(row.querySelector("a").href, "https://degoog.local").searchParams.get("q")).toBe("python genus of reptiles");
  store["ct-mean"] = a.win.sessionStorage.getItem("ct-mean");
  // News tab, same search: the row is there too (same data, asked on that tab)
  const n = await run("python", { res, engines: 40, type: "news", bridge: { kp: { data: { kp: { alts } }, delay: 5 } } });
  expect(n.document.querySelectorAll("#results-main > .ct-mean").length).toBe(1);
  // after tapping "snakes" (v232 rule 1: the whole search switched): the same row, no "All", snakes marked, the first
  // pill back to the plain search; the Images tab of that search shows the same row
  const s2 = await run("python family of snakes", { res, session: store });
  const r2 = s2.document.querySelector("#results-main > .ct-mean");
  expect([...r2.children].map((c) => [c.textContent, c.classList.contains("ct-mean-cur")])).toEqual([["general-purpose programming language", false], ["genus of reptiles", false], ["family of snakes", true]]);
  expect(new URL(r2.querySelector("a").href, "https://degoog.local").searchParams.get("q")).toBe("python");
  // a search with one meaning: no row
  const one = await run("python", { res, engines: 40, bridge: { kp: { data: { kp: { alts: alts.slice(0, 1) } }, delay: 5 } } });
  expect(one.document.querySelectorAll(".ct-mean").length).toBe(0);
  expect(a.errors.concat(n.errors, s2.errors, one.errors)).toEqual([]);
});

(HAS_RECS ? test : test.skip)("page: each feature's Settings switch turns it off (instant answers, quick view, paywall word)", async () => {
  const store = { "ct-show": JSON.stringify({ ans: false, qv: false, pw: false }) };
  const a = await run("5 mi in km", { engines: 0, store });
  expect(a.document.querySelectorAll(".ct-ans").length).toBe(0);
  expect(a.document.querySelectorAll(".ct-qv-b").length).toBe(0);
  expect(a.document.querySelectorAll(".ct-arch").length).toBeGreaterThan(0); // archive stays on
  const p = await run("$AAPL", { engines: 0, store });
  expect(p.document.querySelectorAll(".ct-paywall:not(.ct-pdf)").length).toBe(0);
  expect(a.errors.concat(p.errors)).toEqual([]);
});

test("page: a doi.org result shows the site the DOI leads to (server), else doi.org", async () => {
  const res = [
    { title: "Kalimba tines and vibration modes", url: "https://doi.org/10.9999/kal.1", snippet: "Tine length sets the pitch.", sources: ["bing"] },
    { title: "Another paper", url: "https://doi.org/10.1016/j.x.2020.1", snippet: "Elsevier prefix is in the page table.", sources: ["bing"] },
    { title: "Unknown prefix, no answer yet", url: "https://doi.org/10.8888/z.2", snippet: "Stays doi.org.", sources: ["bing"] },
  ];
  const { items, errors } = await run("kalimba physics", { res, type: "science", pubw: [["doi.org/10.9999/kal.1", "press.acme.org"], ["doi.org/10.1016/j.x.2020.1", "sciencedirect.com"]] });
  expect(errors).toEqual([]);
  const cites = items.map((el) => el.querySelector(".result-cite").textContent.trim());
  expect(cites).toEqual(["press.acme.org", "sciencedirect.com", "doi.org"]);
});
test("page: a tab tapped before degoog can take it is tapped again until it takes it, then stops", async () => {
  const { document, win } = await run("kalimba", { res: [{ title: "Kalimba", url: "https://example.com/k", snippet: "A thumb piano.", sources: ["bing"] }] });
  const bar = document.createElement("div"); bar.id = "results-tabs";
  bar.innerHTML = '<a class="results-tab active" data-type="web">Web</a><a class="results-tab" data-type="images">Images</a>';
  document.body.append(bar);
  const [web, img] = bar.querySelectorAll(".results-tab");
  let taps = 0; const t0 = Date.now();
  // degoog ignores taps for the first ~200 ms (no current search yet), then takes them and marks the tab active
  img.addEventListener("click", () => { taps++; if (Date.now() - t0 > 200) { web.classList.remove("active"); img.classList.add("active"); } });
  img.click();
  await until(() => img.classList.contains("active") && taps >= 2);
  expect(img.classList.contains("active")).toBe(true);
  expect(taps).toBeGreaterThanOrEqual(2);
  const n = taps;
  await new Promise((r) => setTimeout(r, 600)); // > one 450 ms repeat
  expect(taps).toBe(n); // stopped once taken
});

test("page M2: papers fetched only when they could beat the first screen, placed by worth; cutoff sample sent", async () => {
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Crispr off target effects explained part ${i + 1}`, url: `https://site${i}.example.com/crispr-${i}`, snippet: "Crispr off target effects and how they are measured in cells." }));
  const aiw = res.map((r) => [new URL(r.url).hostname.replace(/^www\./, "") + new URL(r.url).pathname, { p: 0.5, best: null }]);
  const papers = [0, 1, 2].map((i) => ({ title: `Off-target effects of CRISPR-Cas9 study ${i + 1}`, url: `https://journal${i}.example.org/crispr-off-target-${i}`, snippet: "We measure crispr off target effects genome wide.", ctRel: 0.95 }));
  const needs = (cut) => ({ n: { f: { video: 0, image: 0, text: 1 }, n: {}, b: { forums: 0.1, news: 0.1, papers: 0.9, info: 0.1, answer: 0.1, web: 0.3 }, ms: 5, cut } });
  const calls = [], typedCalls = [];
  const { document, errors } = await run("crispr off target effects study", { res, aiw, engines: 60, calls, typedCalls, store: { "ct-show": JSON.stringify({ pers: true }) }, bridge: { needs: { data: needs(0.5), delay: 5 }, cut: { data: { cut: 0.5 }, delay: 1 } }, typed: { science: { results: papers, delay: 5 } } });
  expect(errors).toEqual([]);
  expect(typedCalls).toEqual(["science"]);
  const s = document.querySelector(".ct-paper");
  expect(s).toBeTruthy();
  expect(s.querySelectorAll(".ct-fi").length).toBe(3);
  expect(s.previousElementSibling.classList.contains("result-item")).toBe(true); // right after the top result
  await new Promise((r) => setTimeout(r, 50));
  expect(calls.some((c) => c.route === "cut" && Number(c.params.get("w")) > 0)).toBe(true);
  const t2 = [];
  const b = await run("crispr off target effects study", { res, aiw, engines: 60, typedCalls: t2, bridge: { needs: { data: needs(5), delay: 5 } }, typed: { science: { results: papers, delay: 5 } } });
  expect(t2).toEqual([]); // 1 x 0.9 / 0.3 = 3 can't beat a cutoff of 5: never fetched
  expect(b.document.querySelector(".ct-paper")).toBe(null);
  // Personalized results off (M1): no cutoff sample is sent (the server keeps none)
  const c3 = [];
  await run("crispr off target effects study", { res, aiw, engines: 60, calls: c3, bridge: { needs: { data: needs(null), delay: 5 } }, typed: { science: { results: papers, delay: 5 } } });
  await new Promise((r) => setTimeout(r, 50));
  expect(c3.some((c) => c.route === "cut")).toBe(false);
});

test("the top box is always on top, whatever its worth, and never a quoted sentence (v187: the user removed the quote)", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Golden Gate Bridge facts and history ${i + 1}`, url: `https://gg${i}.example.com/golden-gate-${i}`, snippet: "The Golden Gate Bridge is a suspension bridge spanning the Golden Gate strait in San Francisco. It opened in 1937." }));
  const aiw = (p) => res.map((r, i) => [new URL(r.url).hostname + new URL(r.url).pathname, { p: 0.9, best: i === 1 ? { s: "The Golden Gate Bridge is a suspension bridge spanning the Golden Gate strait in San Francisco.", p } : null }]);
  const needs = (answer) => ({ n: { f: { video: 0, image: 0, text: 1 }, n: {}, b: { forums: 0, news: 0, papers: 0, info: 0, answer, web: 0.5 }, ms: 5, cut: 9 } });
  const ans = { data: { t: "The Golden Gate Bridge is a suspension bridge in San Francisco. It opened in 1937.", d: 1, x: 0, s: "medium" }, delay: 5 };
  for (const answer of [0.1, 0.9]) {
    const calls = [];
    const a = await run("what is the golden gate bridge", { res, calls, aiw: aiw(0.92), engines: 40, bridge: { needs: { data: needs(answer), delay: 5 }, aiw: ans } });
    expect(a.errors).toEqual([]);
    expect(a.document.querySelector("#results-list > .ct-ans")).toBe(null);
    const top = a.document.querySelector("#at-a-glance > .ct-ans");
    expect(top?.dataset.kind).toBe("nosnip");
    expect(top.textContent).not.toContain("spanning the Golden Gate strait"); // no quote while the answer loads
    // v282 (task 42): the AI answer at once, its size reserved from the words ("what is" = Medium, 5 lines)
    expect(top.querySelectorAll(".ct-aiw-text .ct-ai-line").length).toBe(5);
    expect(top.querySelector(".ct-aiw").dataset.size).toBe("medium");
    await new Promise((x) => setTimeout(x, 30));
    expect(top.querySelector(".ct-aiw-text").textContent).toContain("It opened in 1937.");
    expect(top.textContent).not.toContain("spanning the Golden Gate strait");
    expect(top.querySelector(".ct-snip-foot, .ct-ans-src")).toBeNull(); // no source line
    expect(calls.some((c) => c.route === "glance" || c.route === "sumai")).toBe(false); // never waits on the glance facts
  }
});

test("page M4: a shaped answer fills the AI spot (same box), falls back to ai-summary's text without one", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `How to tie a tie step by step guide ${i + 1}`, url: `https://tie${i}.example.com/how-to-tie-${i}`, snippet: "Drape the tie, cross the wide end over, loop it up and through, pull tight." }));
  const store = { "ct-sites-auto": JSON.stringify({ auto: [], seo: false, ai: { on: true } }) };
  const needs = { n: { f: { video: 0.5, image: 0.1, text: 0.4 }, n: { question: 0.1, doing: 0.9, knowing: 0.2 }, b: { web: 0.5 }, s: { steps: 0.6, compare: 0.1, timeline: 0.1, chart: 0.1, plain: 0.1 }, ms: 5, cut: 9 } };
  const steps = { a: { k: "steps", steps: ["Drape the tie", "Cross the wide end over", "Pull tight"], src: [0] } };
  const a = await run("how to tie a tie", { res, store, engines: 40, bridge: { needs: { data: needs, delay: 5 }, shape: { data: steps, delay: 5 } } });
  await new Promise((r) => setTimeout(r, 40));
  expect(a.errors).toEqual([]);
  const box = a.document.querySelector("#at-a-glance > .ct-ai");
  expect(box.classList.contains("ct-shaped")).toBe(true);
  expect(box.querySelectorAll(".ct-sh-steps li").length).toBe(3);
  expect(box.querySelector(".ct-ai-label").textContent).toContain("Steps");
  const b = await run("how to tie a tie", { res, store, engines: 40, bridge: { needs: { data: needs, delay: 5 }, shape: { data: { a: null }, delay: 5 } } });
  await new Promise((r) => setTimeout(r, 40));
  const box2 = b.document.querySelector("#at-a-glance > .ct-ai");
  expect(box2 && box2.classList.contains("ct-shape")).toBe(false); // the plain AI spot again
});

// v188's glance formats test was removed in v282 (task 42): a search with no card now gets the streamed AI answer at
// once (SNIPPETS 4.5 D4 = C), the page no longer asks /glance for its top box (model-filled cards: 1 in the v278 sample).

test("page M5: opening a result sends only its block kind (no address) for the learning log", async () => {
  const res = Array.from({ length: 4 }, (_, i) => ({ title: `Rust ownership explained clearly ${i + 1}`, url: `https://rs${i}.example.com/own-${i}`, snippet: "Ownership rules in Rust explained with examples." }));
  const calls = [];
  const a = await run("rust ownership", { res, calls, engines: 40, store: { "ct-show": JSON.stringify({ pers: true }) } });
  const links = [...a.document.querySelectorAll("#results-list .result-item a.result-title")];
  const link = links[1];
  link.addEventListener("click", (e) => e.preventDefault());
  link.click();
  await new Promise((r) => setTimeout(r, 10));
  const c = calls.find((x) => x.route === "seen");
  expect(c && c.params.get("k")).toBe("web");
  expect(c.params.get("q")).toBe("rust ownership");
  expect([...c.params.keys()].some((k) => /url|href|u$/.test(k))).toBe(false);
  // M1 recorder (Personalized results on): the result opened and its place; coming back sends how long you were away
  const o = calls.filter((x) => x.route === "rec").map((x) => JSON.parse(x.params.get("__body")));
  expect(o).toEqual([{ k: "o", q: "rust ownership", u: "https://rs1.example.com/own-1", i: 1, tab: "web" }]);
  Object.defineProperty(a.document, "visibilityState", { value: "hidden", configurable: true });
  a.document.dispatchEvent(new a.win.Event("visibilitychange"));
  Object.defineProperty(a.document, "visibilityState", { value: "visible", configurable: true });
  a.document.dispatchEvent(new a.win.Event("visibilitychange"));
  await new Promise((r) => setTimeout(r, 10));
  const b = calls.filter((x) => x.route === "rec").map((x) => JSON.parse(x.params.get("__body")));
  expect(b.length).toBe(2);
  expect(b[1]).toMatchObject({ k: "b", q: "rust ownership", u: "https://rs1.example.com/own-1" });
  expect(b[1].away).toBeGreaterThanOrEqual(0);
  // Off (the default): nothing about the search leaves the page, nothing kept past the tab
  const c2 = [];
  const off = await run("rust ownership", { res, calls: c2, engines: 40, store: { "ct-newsy": "{}", "ct-qvs": "{}" } });
  const l2 = off.document.querySelector("#results-list .result-item a.result-title");
  l2.addEventListener("click", (e) => e.preventDefault());
  l2.click();
  await new Promise((r) => setTimeout(r, 10));
  expect(c2.some((x) => ["rec", "seen", "learn", "cut", "seo"].includes(x.route))).toBe(false);
  expect(off.win.localStorage.getItem("ct-newsy")).toBe(null);
  expect(off.win.localStorage.getItem("ct-qvs")).toBe(null);
});

test("page: task 88: the page never moves a result (a stale list stays where the server put it; signs sent only with Personalized on)", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: i === 1 ? "The 10 Best Rust Books of 2019 ranked" : `Rust book chapter on ownership ${i + 1}`, url: `https://rustsite${i}.org/rust-${i}`, snippet: "Learn Rust ownership with examples and exercises." }));
  for (const show of [{}, { pers: true }]) {
    const calls = [];
    const a = await run("rust books", { res, calls, store: { "ct-sites-auto": JSON.stringify({ auto: [], seo: true }), "ct-show": JSON.stringify(show), "ct-sites": JSON.stringify({ "rustsite0.org": "lower", "rustsite5.org": "prefer" }) }, engines: 40 });
    await new Promise((r) => setTimeout(r, 10));
    expect(a.errors).toEqual([]);
    const order = [...a.document.querySelectorAll("#results-list .result-item")].filter((el) => el.style.display !== "none").map((el) => el.dataset.resultUrl || el.querySelector("a.result-title").href);
    expect(order).toEqual(res.map((r) => r.url));
    expect(calls.filter((c) => c.route === "seo").length).toBe(show.pers ? 1 : 0); // Personalized on: signs sent for the server to count
  }
});

test("page: News -> Web -> News again shows News's results (switching tabs fast left the list empty)", async () => {
  const res = [1, 2, 3, 4].map((i) => ({ title: `Kalimba story ${i}`, url: `https://news${i}.example.com/kalimba-${i}`, snippet: `Kalimba news number ${i}.`, sources: ["bing"] }));
  const { win, document, fire, errors } = await run("kalimba", { type: "news", res });
  const list = document.getElementById("results-list");
  const draw = (rows) => { list.innerHTML = rows.map((r, i) => render(TPL, ctx(r, i))).join(""); fire([...list.children]); };
  const shown = () => [...list.querySelectorAll(".result-item")].filter((el) => el.style.display !== "none").length;
  expect(shown()).toBe(4);
  win.history.pushState({ degoog: true, query: "kalimba", type: "web", page: 1 }, "", "/search?q=kalimba");
  draw(res.map((r) => ({ ...r, url: r.url.replace("news", "web") })));
  win.history.pushState({ degoog: true, query: "kalimba", type: "tab:engine:news", page: 1 }, "", "/search?q=kalimba&type=news");
  draw(res);
  expect(shown()).toBe(4);
  // endless scroll rewrites the entry: same search, so a copy of a shown result still folds
  win.history.replaceState({ degoog: true, query: "kalimba", type: "tab:engine:news", page: 1, loaded: 2 }, "", "/search?q=kalimba&type=news&loaded=2");
  list.insertAdjacentHTML("beforeend", render(TPL, ctx(res[0], 9)));
  fire([list.lastElementChild]);
  expect(shown()).toBe(4);
  // ...even when that rewrite names the search differently (v90: it started a new search and cleared what was above)
  win.history.replaceState({ degoog: true, query: "kalimba ", type: "tab:engine:news", page: 1, loaded: 3 }, "", "/search?q=kalimba&type=news&loaded=3");
  list.insertAdjacentHTML("beforeend", render(TPL, ctx(res[1], 10)));
  fire([list.lastElementChild]);
  expect(shown()).toBe(4);
  expect(errors).toEqual([]);
});

test("page v258 (task 50 ⚑ 1796781129661): the same results drawn again as new elements stay shown and never fade in again (no blank list)", async () => {
  const res = [1, 2, 3, 4].map((i) => ({ title: `Kalimba story ${i}`, url: `https://news${i}.example.com/kalimba-${i}`, snippet: `Kalimba news number ${i}.`, sources: ["bing"] }));
  const { document, fire, errors } = await run("kalimba", { type: "news", res });
  const list = document.getElementById("results-list");
  const entering = () => [...list.querySelectorAll(".result-item")].filter((el) => el.classList.contains("ct-in")).length;
  // degoog redraws the same search's results (a retry, a page drawn again): new elements, same results
  list.innerHTML = res.map((r, i) => render(TPL, ctx(r, i))).join("");
  fire([...list.children]);
  // every result still shows (they were all hidden as copies of the elements degoog had just removed: a blank list)
  expect([...list.querySelectorAll(".result-item")].filter((el) => el.style.display !== "none").length).toBe(4);
  expect(entering()).toBe(0);
  // a result this search hadn't shown yet still enters
  list.insertAdjacentHTML("beforeend", render(TPL, ctx({ ...res[0], title: "Kalimba story 5", url: "https://news5.example.com/kalimba-5" }, 4)));
  fire([list.lastElementChild]);
  expect(entering()).toBe(1);
  expect(errors).toEqual([]);
});

test("page v258 (task 50): Web: a result degoog draws again in place (its data changed) stays shown", async () => {
  const res = [1, 2, 3, 4, 5].map((i) => ({ title: `Kalimba guide ${i}`, url: `https://site${i}.example.com/kalimba-${i}`, snippet: `Kalimba tips number ${i}.`, sources: ["bing"] }));
  const { document, fire, errors } = await run("kalimba", { res });
  const list = document.getElementById("results-list");
  const shown = () => [...list.querySelectorAll(".result-item")].filter((el) => el.style.display !== "none").length;
  const before = shown();
  const old = [...list.querySelectorAll(".result-item")][2];
  const t = document.createElement("div"); t.innerHTML = render(TPL, ctx(res[2], 2));
  const nu = t.firstElementChild; old.replaceWith(nu); fire([nu]);
  expect(shown()).toBe(before);
  expect(errors).toEqual([]);
});

test("v258 (task 50): degoog's own placeholder never paints, and a drawn Images-row tile is never pulled out", () => {
  const css = fs.readFileSync(new URL("../files/custom.css", import.meta.url), "utf8");
  expect(css).toContain(":is(.skeleton-results, .skeleton-image-grid):not([data-ct-skel]) > * { visibility: hidden !important; }");
  expect(CODE).not.toMatch(/\.ct-imgs \.ct-im\[data-ct-v\][^\n]*\.remove\(\)/);
});

test("page v90: endless scroll's next page never changes what's already on screen (sitelinks don't grow)", async () => {
  const mkr = (h, p, t) => ({ title: t, url: `https://${h}/${p}`, snippet: `${t} for the rust programming language, with examples.`, sources: ["bing", "startpage"] });
  const res = [mkr("doc.rust-lang.org", "book/ch01-00-getting-started.html", "Getting Started - The Rust Programming Language"),
    mkr("doc.rust-lang.org", "book/ch04-01-what-is-ownership.html", "What is Ownership? - The Rust Programming Language"),
    mkr("doc.rust-lang.org", "book/ch08-01-vectors.html", "Storing Lists of Values with Vectors - The Rust Programming Language"),
    mkr("www.reddit.com", "r/rust/comments/abc/learning_rust_book/", "Learning the rust book in 2026 : r/rust"),
    mkr("stackoverflow.com", "questions/123/rust-book-chapter", "Rust book chapter question - Stack Overflow")];
  const { win, document, fire, errors } = await run("rust book", { res });
  const list = document.getElementById("results-list");
  const sl = () => document.querySelectorAll(".ct-sl .ct-sl-i").length;
  const before = sl();
  expect(before).toBe(2);
  await new Promise((r) => win.requestAnimationFrame(() => r()));
  await new Promise((r) => setTimeout(r, 5));
  win.history.replaceState({ degoog: true, query: "rust book", type: "web", page: 1, loaded: 2 }, "", "/search?q=rust+book&loaded=2");
  list.insertAdjacentHTML("beforeend", render(TPL, ctx(mkr("doc.rust-lang.org", "book/ch10-00-generics.html", "Generic Types, Traits, and Lifetimes - The Rust Programming Language"), 9)));
  fire([list.lastElementChild]);
  expect(sl()).toBe(before);
  expect(list.lastElementChild.classList.contains("ct-grouped")).toBe(false);
  expect(errors).toEqual([]);
});

// v141 ⚑ (phone: "description too short, smaller text, more of it"): every description (results on every tab,
// featured answer) takes its line count from one token, 3 lines on phones, and phone descriptions share one size.
test("descriptions: one line-count token, 3 lines on phones, one phone size", () => {
  const css = fs.readFileSync(new URL("../files/custom.css", import.meta.url), "utf8");
  expect(css).toMatch(/@media \(max-width: 767px\) and \(pointer: coarse\) \{ html:root \{ --ct-desc-lines: 3; \} \}/);
  const fixed = [...css.matchAll(/(\.result-snippet|\.ct-fs)[^{}]*\{[^{}]*-webkit-line-clamp:\s*(\d+)/g)].filter((m) => m[2] !== "1"); // 1 = folded copies (ct-sub), one line on purpose
  expect(fixed.map((m) => m[0].slice(0, 80))).toEqual([]);
  const phone = [...css.matchAll(/font-size: var\(--ct-b\)[^;]*; line-height: (var\(--ct-desc-lh-phone\))/g)].map((m) => m[1].trim());
  expect(phone.length).toBeGreaterThanOrEqual(2); // task 142: the News tab copy was dead (a later rule of its selector set it) and is gone
  expect([...new Set(phone)]).toEqual(["var(--ct-desc-lh-phone)"]);
});

// v142 ⚑ (a one-word made-up search): ten off-topic results in the middle of the list, none folded. The core words
// came from one batch; a first batch with too few results sharing the search word left them empty for the whole
// search, and the answer AI (which says yes to nearly anything for a made-up word) judged alone. Made-up results.
const offTopicRes = (q) => {
  const on = (i) => ({ title: `Thing ${i}`, url: `https://site${i}.example/${q}-${i}`, snippet: `About ${q} number ${i}.`, engines: ["a"] });
  const off = (i) => ({ title: `Commercial property insurance cost ${i}`, url: `https://ins${i}.example/commercial-insurance`, snippet: `Learn how commercial property insurance rates are calculated ${i}.`, engines: ["a", "b"] });
  const odd = (i) => ({ title: `Profile ${i}`, url: `https://people${i}.example/profile`, snippet: `See what this person shared ${i}.`, engines: ["a"] });
  return [on(0), odd(1), odd(2), odd(3), on(4), ...Array.from({ length: 9 }, (_, i) => on(i + 5)), ...Array.from({ length: 10 }, (_, i) => off(i)), ...Array.from({ length: 6 }, (_, i) => on(i + 20))];
};
const twoBatches = async (q, type) => {
  const res = offTopicRes(q), aiw = res.map((r) => [r.url.replace(/^https:\/\//, ""), { p: 0.99, best: null }]);
  const { document, fire } = await run(q, { res: res.slice(0, 5), aiw, type });
  const L = document.getElementById("results-list"), t = document.createElement("div");
  t.innerHTML = res.slice(5).map((r, i) => render(TPL, ctx(r, i + 5))).join("");
  const add = [...t.children]; L.append(...add); fire(add);
  return { document, shown: [...L.querySelectorAll(".result-item")].filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped")).map((e) => e.querySelector("a.result-title").textContent) };
};
test("unrelated results fold even when the first batch had no shared search word", async () => {
  const { shown, document } = await twoBatches("qzxqz");
  expect(shown.filter((t) => /insurance/i.test(t))).toEqual([]);
  expect(shown).toContain("Thing 25");
  // v199: no row mid-list; one row at the very bottom once endless scroll ran out (no "more" line here: 600 ms)
  expect(document.querySelector(".ct-fold-unrel")).toBe(null);
  await until(() => document.querySelector(".ct-fold-end"));
  const end = document.querySelector(".ct-fold-end");
  expect(end.textContent).toContain("13 folded · off-topic");
  expect(document.getElementById("results-list").lastElementChild).toBe(end);
});
test("Forums never folds unrelated threads (the user, v142)", async () => {
  const res = offTopicRes("qzxqz"), aiw = res.map((r) => [r.url.replace(/^https:\/\//, ""), { p: 0.99, best: null }]);
  const { visible, document } = await run("qzxqz", { globals: { CT_UF_MS: 60 }, res, aiw, type: "forums" });
  const shown = visible.map((e) => e.querySelector("a.result-title").textContent);
  expect(shown.filter((t) => /insurance/i.test(t)).length).toBe(10);
  expect([...document.querySelectorAll(".ct-fold")].map((e) => e.textContent).join(" ")).not.toContain("unrelated");
});
// v143 (the user: "fold regardless"): a result that names nothing of the search folds even when the answer AI says
// yes and two engines returned it, with no core words to go by (only 4 results). Made-up results.
test("a result naming nothing of the search folds despite an AI yes and two engines", async () => {
  const res = offTopicRes("qzxqz").filter((r, i) => [0, 4, 5, 14].includes(i));
  const aiw = res.map((r) => [r.url.replace(/^https:\/\//, ""), { p: 0.99, best: null }]);
  const { visible, document } = await run("qzxqz", { globals: { CT_UF_MS: 60 }, res, aiw });
  expect(visible.map((e) => e.querySelector("a.result-title").textContent)).toEqual(["Thing 0", "Thing 4", "Thing 5"]);
  await until(() => document.querySelector(".ct-fold-end"));
  expect(document.querySelector(".ct-fold-end").textContent).toContain("1 folded · off-topic");
});

// v145 ⚑: a card for another place than the search means ("pgh" read as an airport code's city) is asked again for
// what the results are about, in place. Made-up town names; results all name the same city.
test("a card about another place than the results is asked again for the results' place, in place", async () => {
  const card = (city) => ({ html: `<div class="weather-result"><h3 class="weather-location">${city}</h3><p class="weather-temp">60°F</p></div>`, delay: 1 });
  const commands = [];
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Brookvale, ZZ ${["Weather", "Hourly Weather", "10-Day Forecast", "Weather Conditions"][i % 4]} ${i}`, url: `https://wxsite${i}.com/brookvale`, snippet: "Forecast for Brookvale.", engines: ["a"] }));
  const { document, win } = await run("weather bvl", { res, engines: 20, commands, command: (q) => card(/brookvale/i.test(q) ? "Brookvale, Zedland" : "Bavlinsk, Elsewhere") });
  await new Promise((r) => setTimeout(r, 40));
  expect(commands).toEqual(["!weather bvl", "!weather Brookvale"]);
  const c = document.querySelector("#at-a-glance .command-result");
  expect(c.querySelector(".weather-location").textContent).toBe("Brookvale, Zedland");
  expect(c.style.visibility).toBe("");
});
test("a card that names what was asked is never asked again", async () => {
  const commands = [];
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Brookvale Weather ${i}`, url: `https://wxsite${i}.com/b`, snippet: "x", engines: ["a"] }));
  const { document } = await run("weather paris", { res, engines: 20, commands, command: { html: '<h3 class="weather-location">Paris, France</h3>', delay: 1 } });
  await new Promise((r) => setTimeout(r, 40));
  expect(commands).toEqual(["!weather paris"]);
  expect(document.querySelector("#at-a-glance .weather-location").textContent).toBe("Paris, France");
});
// v146 ⚑: the first result is judged like the others (a page about something else, scored ~0 by the answer AI, sat on top)
test("an unrelated first result folds too", async () => {
  const res = offTopicRes("qzxqz").filter((r, i) => [14, 0, 4, 5, 6].includes(i));
  res.sort((a, b) => (/insurance/i.test(a.title) ? -1 : /insurance/i.test(b.title) ? 1 : 0));
  const aiw = res.map((r) => [r.url.replace(/^https:\/\//, ""), { p: /insurance/i.test(r.title) ? 0.001 : 0.99, best: null }]);
  const { visible } = await run("qzxqz", { res, aiw });
  expect(visible.map((e) => e.querySelector("a.result-title").textContent)[0]).toBe("Thing 0");
  expect(visible.some((e) => /insurance/i.test(e.textContent))).toBe(false);
});

// v147 ⚑: People also ask answers are fetched in the background as soon as the box is drawn and are already in the
// closed rows, so a tap shows the answer at once. Made-up questions and pages.
test("People also ask answers are in the rows before any tap", async () => {
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Brookvale bridge facts ${i}`, url: `https://site${i}.com/brookvale-bridge`, snippet: "The Brookvale bridge is long.", engines: ["a"] }));
  const qs = { q: ["How long is the Brookvale bridge?", "Who built the Brookvale bridge?"] };
  const search = (q) => [{ title: `${q} answered`, url: `https://ans.example.com/${encodeURIComponent(q)}`, snippet: `${q.replace(/\?$/, "")}: the Brookvale bridge answer.` }];
  const { document } = await run("brookvale bridge", { res, engines: 40, search, bridge: { qs: { data: qs, delay: 5 }, rank: { data: { s: [0.9] }, delay: 1 } } });
  await new Promise((r) => setTimeout(r, 300));
  const rows = [...document.querySelectorAll("#ct-qa details")];
  expect(rows.length).toBe(2);
  for (const d of rows) {
    expect(d.open).toBe(false);
    expect(d.querySelector(".ct-qa-text")?.textContent || "").toContain("Brookvale bridge answer");
    expect(d.querySelector("a.ct-qa-src .ct-qa-tt")?.textContent || "").toContain("answered");
  }
});
// v147 ⚑ / v199: the folded row opens and folds back; they open in place (where they ranked), not under the row
test("the bottom folded row opens in place and folds back", async () => {
  const res = offTopicRes("qzxqz").filter((r, i) => [0, 4, 5, 6, 14, 15].includes(i));
  const aiw = res.map((r) => [r.url.replace(/^https:\/\//, ""), { p: 0.99, best: null }]);
  const { document } = await run("qzxqz", { globals: { CT_UF_MS: 60 }, res, aiw });
  await until(() => document.querySelector(".ct-fold-end"));
  const row = document.querySelector(".ct-fold-end"), b = row.querySelector(".ct-fold-b");
  const hidden = () => [...document.querySelectorAll("#results-list > .result-item")].filter((e) => /insurance/i.test(e.textContent) && e.style.display === "none").length;
  const order = () => [...document.querySelectorAll("#results-list > .result-item")].map((e) => e.querySelector("a.result-title").textContent);
  const before = order();
  expect(hidden()).toBe(2);
  b.click();
  expect(hidden()).toBe(0);
  expect(order()).toEqual(before);
  expect(document.getElementById("results-list").lastElementChild).toBe(row);
  expect(b.textContent).toContain("Hide 2 folded");
  b.click();
  expect(hidden()).toBe(2);
  expect(b.textContent).toContain("2 folded · off-topic");
});
// v199 (SNIPPETS.md 2026-12-05): while endless scroll can still load more (its "more" line is there) the row never
// shows; once degoog removes that line (no next page), it shows at the very bottom
test("the folded row waits for endless scroll to run out", async () => {
  const res = offTopicRes("qzxqz").filter((r, i) => [0, 4, 5, 6, 14, 15].includes(i));
  const aiw = res.map((r) => [r.url.replace(/^https:\/\//, ""), { p: 0.99, best: null }]);
  const { document, fire } = await run("qzxqz", { globals: { CT_UF_MS: 60 }, res, aiw });
  const sen = document.createElement("div"); sen.className = "degoog-infinite";
  document.getElementById("results-list").after(sen);
  fire([sen]);
  await new Promise((r) => setTimeout(r, 200)); // > CT_UF_MS + its timer: the row would be up by now without the line
  fire([]);
  expect(document.querySelector(".ct-fold-end")).toBe(null);
  sen.remove(); fire([]);
  await until(() => document.querySelector(".ct-fold-end"));
  expect(document.querySelector(".ct-fold-end").textContent).toContain("2 folded");
});
// v199 (a): a site's extra results become its own box when they fit the search well (worth the result the box pushes
// down) and are different pages; a weak fit or the same page told again stays a fold line. Made-up sites.
const siteRes = (titles) => [
  { title: "Brookvale ferry overview", url: "https://lead.example/brookvale-ferry", snippet: "Brookvale ferry times.", engines: ["a"] },
  ...titles.map((t, i) => ({ title: t, url: `https://docs.zedferry.example/${t.toLowerCase().replace(/\W+/g, "-")}`, snippet: `Brookvale ferry ${t}.`, engines: ["a"] })),
  ...Array.from({ length: 5 }, (_, i) => ({ title: `Brookvale ferry guide ${i}`, url: `https://other${i}.example/brookvale-ferry`, snippet: "Brookvale ferry.", engines: ["a"] })),
];
const siteRun = async (titles, siteP) => {
  const res = siteRes(titles);
  const aiw = res.map((r) => [r.url.replace(/^https:\/\//, ""), { p: /zedferry/.test(r.url) ? siteP : 0.3, best: null }]);
  return run("brookvale ferry", { res, aiw, engines: 20, bridge: { needs: { data: { n: { f: { video: 0, image: 0, text: 1 }, b: { web: 1 } } } } } });
};
const DIFF = ["Brookvale ferry timetable", "Brookvale ferry fares and passes", "Brookvale ferry parking", "Brookvale ferry accessibility", "Brookvale ferry lost property"];
test("a site's extra results that fit well and differ get their own box", async () => {
  const { document } = await siteRun(DIFF, 0.9);
  const box = document.querySelector(".ct-site");
  expect(box.querySelector(".ct-gh").textContent).toContain("More from");
  expect(box.querySelectorAll(".ct-fi").length).toBe(3);
  expect([...document.querySelectorAll(".ct-fold")].map((e) => e.textContent).join(" ")).not.toContain("more from");
});
test("a site's extra results that fit weakly stay a fold line", async () => {
  const { document } = await siteRun(DIFF, 0.1);
  expect(document.querySelector(".ct-site")).toBe(null);
  expect([...document.querySelectorAll(".ct-fold")].map((e) => e.textContent).join(" ")).toContain("3 more from");
});
test("an opened fold has one button; \"Show less\" too only when it is taller than the screen", async () => {
  const { win, document } = await siteRun(DIFF, 0.1);
  const b = [...document.querySelectorAll(".ct-fold-b")].find((x) => x.textContent.includes("3 more from"));
  b.click();
  expect(b.textContent).toContain("Hide 3 from");
  expect(document.querySelector(".ct-fold-less")).toBe(null);
  b.click();
  win.HTMLElement.prototype.getBoundingClientRect = function () { const y = this.classList.contains("ct-fold-less") ? win.innerHeight + 50 : 0; return { top: y, bottom: y, left: 0, right: 0, width: 0, height: 0 }; };
  b.click();
  expect(document.querySelector(".ct-fold-less").textContent).toContain("Show less");
});
test("one page told again (titles alike) stays a fold line even when it fits", async () => {
  const { document } = await siteRun(["Brookvale ferry timetable page 1", "Brookvale ferry timetable page 2", "Brookvale ferry timetable page 3", "Brookvale ferry timetable page 4", "Brookvale ferry timetable page 5"], 0.9);
  expect(document.querySelector(".ct-site")).toBe(null);
});
// v199 (c): People also ask goes where it's worth more than the results (same rule as every box), not after result 3
const paaRun = (s, share) => {
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Brookvale bridge facts ${i}`, url: `https://site${i}.com/brookvale-bridge`, snippet: "The Brookvale bridge is long.", engines: ["a"] }));
  const aiw = res.map((r, i) => [r.url.replace(/^https:\/\//, ""), { p: 0.9 - i * 0.1, best: null }]);
  const qs = { q: ["How long is the Brookvale bridge?", "Who built the Brookvale bridge?", "When did the Brookvale bridge open?"], s };
  return run("brookvale bridge", { res, aiw, engines: 40, bridge: { qs: { data: qs }, needs: { data: { n: { f: { video: 0, image: 0, text: 1 }, b: { web: 1, questions: share } } } } } });
};
test("People also ask is placed by its worth against the results", async () => {
  const { document } = await paaRun([0.9, 0.85, 0.8], 0.7);
  // worth 0.7 x 0.85 = 0.595: before the first result worth less (result 4, 0.5)
  const box = document.getElementById("ct-qa");
  const prev = box.previousElementSibling;
  expect(prev.querySelector("a.result-title").textContent).toBe("Brookvale bridge facts 3");
  expect(box.querySelectorAll("details").length).toBe(3);
});
test("People also ask worth more than none of the results is not drawn", async () => {
  const { document } = await paaRun([0.05, 0.04, 0.03], 0.2);
  expect(document.getElementById("ct-qa")).toBe(null);
});
// v199 (d): an Images card whose title shares a search word but whose page the answer AI puts below the fold line
// folds (made-up adult site); a batch where most cards fall below the line keeps them (the line doesn't fit there)
const imgRun = (lowN) => {
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Brookvale lighthouse photo ${i}`, url: `https://pics${i}.example/brookvale-lighthouse-${i}`, thumbnail: `https://pics${i}.example/t${i}.jpg` }));
  const aiw = res.map((r, i) => [r.url.replace(/^https:\/\//, ""), { p: i < lowN ? 0.001 : 0.8, best: null }]);
  return run("brookvale lighthouse", { type: "images", res, aiw, store: { "ct-sites-auto": JSON.stringify({ auto: [], fold: 0.02 }) } });
};
test("Images: a card naming the search folds when the answer AI says its page isn't about it", async () => {
  const { document } = await imgRun(2);
  await new Promise((r) => setTimeout(r, 10));
  const hidden = [...document.querySelectorAll(".image-card")].filter((c) => c.style.display === "none").length;
  expect(hidden).toBe(2);
});
test("Images: when most cards fall below the line, the line isn't used", async () => {
  const { document } = await imgRun(6);
  await new Promise((r) => setTimeout(r, 10));
  expect([...document.querySelectorAll(".image-card")].filter((c) => c.style.display === "none").length).toBe(0);
});
// v148 ⚑: every picture tile has a visible frame while its picture loads (Images grid: the expected shape; result
// thumbnails on Videos/News/Web: their fixed box shimmers). Made-up pictures.
test("picture tiles get a loading frame on Images and result thumbnails", async () => {
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Brookvale bridge photo ${i}`, url: `https://pics${i}.com/brookvale-bridge-${i}`, thumbnail: `https://pics${i}.com/t${i}.jpg` }));
  const a = await run("brookvale bridge", { res, type: "images" });
  const wraps = [...a.document.querySelectorAll(".image-card .image-thumb-wrap")];
  expect(wraps.length).toBe(8);
  for (const w of wraps) { expect(w.classList.contains("ct-frame")).toBe(true); expect(w.style.getPropertyValue("--ct-ar")).toMatch(/^1 \/ [\d.]+$/); }
  const vres = Array.from({ length: 4 }, (_, i) => ({ title: `Brookvale bridge video ${i}`, url: `https://vids${i}.com/watch-${i}`, snippet: "x", thumbnail: `https://vids${i}.com/t${i}.jpg`, engines: ["a"] }));
  const v = await run("brookvale bridge", { res: vres });
  const ims = [...v.document.querySelectorAll(".result-thumbnail-wrap img")];
  if (ims.length) expect(ims.every((im) => im.classList.contains("ct-ld"))).toBe(true);
});

// v149 ⚑: a product search whose card data came with the results gets the card on top (specs, rating), not a store's
// sales sentence picked as a snippet; without the data the snippet still shows (same results, same AI scores)
test("page: product card data with the results takes the top spot from a non-question snippet", async () => {
  const res = [
    { url: "https://forum.example.org/t/zx40-or-zx50", title: "Acme ZX40 or ZX50?", snippet: "Thinking about the Acme ZX40 for small gigs." },
    { url: "https://shop.example.com/acme-zx40", title: "Acme ZX40 700W 10-inch Powered Speaker", snippet: "Delivering an accurate, controlled performance, the Acme ZX40 is a great speaker for every stage." },
    { url: "https://acme.example.com/zx40", title: "ZX40 Overview", snippet: "The ZX40 is the most compact model in its series." },
  ];
  const best = { s: "Delivering an accurate, controlled performance, the Acme ZX40 is a great speaker for every stage.", p: 0.92 };
  const aiw = res.map((r, i) => [aiKeyT(r.url), { p: 0.9, best: i === 1 ? best : null }]);
  const v = { name: "ZX40 Powered Speaker", brand: "Acme", img: "", url: "https://acme.example.com/zx40", price: { lo: 599, hi: 599, cur: "USD" }, rating: { v: 4.7, n: 312 }, specs: [["Power", "700 W"], ["Woofer", "10 in"]], rel: "2016-01-21", from: ["acme.example.com", "shop.example.com"] };
  let { document, errors } = await run("acme zx40", { res, aiw, prw: [["acme zx40", { n: "acme zx40", v, src: null }]] });
  expect(errors).toEqual([]);
  // v172 ⚑: ONE box on top, the same fixed size: the product's facts, with ✦ AI in it; no second card in the list
  const top = document.querySelectorAll("#at-a-glance > .ct-ans");
  expect(top.length).toBe(1);
  expect(top[0].dataset.kind).toBe("info");
  expect(top[0].textContent).toContain("700 W");
  expect(top[0].querySelector(".ct-snip-ai")?.textContent).toBe("✦ AI");
  expect(document.querySelector(".ct-gl-prod")).toBeNull();
  expect(document.querySelector("#at-a-glance .ct-ai")).toBeNull();
  // ✦ AI and back in the same box
  const sb = top[0].querySelector(".ct-snip-ai");
  sb.dispatchEvent(new (top[0].ownerDocument.defaultView.MouseEvent)("click", { bubbles: true }));
  expect(top[0].querySelector(".ct-snip-ai").textContent).toBe("Info");
  top[0].querySelector(".ct-snip-ai").dispatchEvent(new (top[0].ownerDocument.defaultView.MouseEvent)("click", { bubbles: true }));
  expect(top[0].textContent).toContain("700 W");
  // task 165: the same card without its price (a product's must-have) is not good enough: the AI answer keeps the box
  ({ document } = await run("acme zx40", { res, aiw, prw: [["acme zx40", { n: "acme zx40", v: { ...v, price: null }, src: null }]] }));
  expect(document.querySelector("#at-a-glance .ct-ans")?.dataset.kind).toBe("nosnip");
  expect(document.querySelector(".ct-gl-prod")).toBeNull();
  // task 170: the card exam turned product cards off (server/21d cxOff, on the card data): the AI keeps the box; another kind off = no change
  ({ document } = await run("acme zx40", { res, aiw, prw: [["acme zx40", { n: "acme zx40", v, src: null, off: ["product"] }]] }));
  expect(document.querySelector("#at-a-glance .ct-ans")?.dataset.kind).toBe("nosnip");
  ({ document } = await run("acme zx40", { res, aiw, prw: [["acme zx40", { n: "acme zx40", v, src: null, off: ["song"] }]] }));
  expect(document.querySelector("#at-a-glance > .ct-ans")?.dataset.kind).toBe("info");
  // no product data: the top box (loading, then facts or the AI), never the store's quoted sentence (v187)
  ({ document } = await run("acme zx40", { res, aiw }));
  expect(document.querySelector("#at-a-glance .ct-ans")?.dataset.kind).toBe("nosnip");
  expect(document.querySelector("#at-a-glance .ct-ans")?.textContent || "").not.toContain("controlled performance");
  expect(document.querySelector(".ct-gl-prod")).toBeNull();
  // the AI summary on: the facts still take the box (the AI is one tap away in it)
  const store = { "ct-sites-auto": JSON.stringify({ auto: [], seo: false, ai: { on: true, model: true } }) };
  ({ document, errors } = await run("acme zx40", { res, aiw, store, prw: [["acme zx40", { n: "acme zx40", v, src: null }]] }));
  expect(errors).toEqual([]);
  expect(document.querySelector("#at-a-glance > .ct-ans")?.dataset.kind).toBe("info");
  expect(document.querySelector("#at-a-glance > .ct-ai")).toBeNull();
  // v165 ⚑: a card that names nothing of the search and whose page the answer AI scores off-topic never shows
  const src = { name: "someone/vibe-trend-classifier", what: "Python repository", facts: [["Stars", "0"]], src: { t: "github.com", u: "https://github.com/someone/vibe-trend-classifier" } };
  const jres = [{ url: "https://github.com/someone/vibe-trend-classifier", title: "someone/vibe-trend-classifier", snippet: "Vibration trend classifier." }, ...res];
  const jaiw = jres.map((r) => [aiKeyT(r.url), { p: 0.003, best: null }]);
  ({ document, errors } = await run("qwvbnkdf", { res: jres, aiw: jaiw, prw: [["qwvbnkdf", { n: "qwvbnkdf", v: null, src }]] }));
  expect(errors).toEqual([]);
  expect(document.querySelector(".ct-gl-prod")).toBeNull();
});

// v187 ⚑: every search gets the top box: loading lines, then the at-a-glance facts; no facts -> the AI's answer;
// ✦ AI swaps in place and back; no AI -> a plain line; never a quoted sentence
test("page: a one-word search gets the top box; no facts -> the AI; ✦ AI swaps in place; no quote ever", async () => {
  const res = [
    { url: "https://forum.example.org/t/1", title: "Can anybody explain the word zorbel?", snippet: "I think it's just a way of saying hello." },
    { url: "https://music.example.com/zorbel", title: "Zorbel - song", snippet: "Listen to Zorbel on Example Music." },
    { url: "https://dict.example.com/zorbel", title: "ZORBEL Definition & Meaning", snippet: "The meaning of ZORBEL is a small round object used as a counter in old board games. How to use zorbel in a sentence." },
  ];
  const store = { "ct-sites-auto": JSON.stringify({ auto: [], seo: false, ai: { on: true } }) };
  // v282 (task 42): the answer streams: the first long poll gets the first sentence, the next the rest
  const asks = [];
  const aiw = { data: (b) => { asks.push(b); if (b.f) return { t: "Old board games used it to keep score.", d: 1, x: 0 }; return b.n ? { t: "A zorbel is a small round counter from old board games.\n- Made of wood\n- Used to keep score", d: 1, x: 0 } : { t: "A zorbel is a small round counter from old board games.", d: 0, x: 0 }; }, delay: 5 };
  const r = await run("zorbel", { res, store, bridge: { aiw } });
  expect(r.errors).toEqual([]);
  const n = r.document.querySelector("#at-a-glance > .ct-ans");
  expect(n?.dataset.kind).toBe("nosnip");
  expect(n.querySelector(".ct-aiw").dataset.size).toBe("medium"); // a bare name wants an overview
  await new Promise((x) => setTimeout(x, 60));
  const tx = n.querySelector(".ct-aiw-text");
  expect(tx.querySelector("p").textContent).toBe("A zorbel is a small round counter from old board games.");
  expect([...tx.querySelectorAll("ul li")].map((x) => x.textContent)).toEqual(["Made of wood", "Used to keep score"]);
  expect(asks[0].r.length).toBeGreaterThan(1); // the results go with the ask (the server's job may be gone after a restart)
  expect(asks[1].n).toBe("A zorbel is a small round counter from old board games.".length); // the next poll asks only for more
  expect(n.textContent).not.toContain("small round object"); // never the dictionary's quoted sentence
  expect(n.textContent).not.toContain("Hide AI"); // no label, no hide switch (⚑ 1796863713827)
  expect(n.querySelector(".ct-ans-src, .ct-tb-qsrc")).toBeNull(); // no sources shown (Round 4 4.5 D3)
  // a follow-up answers in place, with the same results and the answer as context
  const inp = n.querySelector(".ct-aiw-in");
  inp.value = "what was it used for";
  n.querySelector(".ct-aiw-ask").dispatchEvent(new r.win.Event("submit", { bubbles: true, cancelable: true }));
  await new Promise((x) => setTimeout(x, 40));
  expect(n.querySelector(".ct-aiw-q").textContent).toBe("what was it used for");
  expect(n.querySelector(".ct-aiw-a").textContent).toBe("Old board games used it to keep score.");
  const fu = asks.find((b) => b.f);
  expect(fu.q).toBe("zorbel"); expect(fu.r.length).toBeGreaterThan(1); expect(fu.base).toContain("small round counter");
  // no model: says so in the same slot, with Load again (rule 8: never an empty box, never "no answer")
  const off = await run("zorbel", { res, store, bridge: { aiw: { data: { t: "", d: 1, x: 1 }, delay: 5 } } });
  await new Promise((x) => setTimeout(x, 40));
  const o = off.document.querySelector("#at-a-glance > .ct-ans");
  expect(o.textContent).toContain("Couldn't write an answer yet.");
  expect(o.querySelector(".ct-aiw-again").textContent).toBe("Load again");
  expect(off.win.sessionStorage.getItem("ct-snip")).toBeNull(); // no quoted-sentence memory any more
});

// Task 49 (⚑ 1796784931577): "ephemeral def" showed the definition card, then it vanished and only the snippet box
// kept loading, empty (the box's .ct-ans hid every other child of #at-a-glance). A command card once shown stays the
// top box: no snippet slot over it, no glance ask. Fails on v246 (a nosnip box with loading lines, the card hidden).
test("page: a definition card from '<word> def' stays the top box; no snippet slot loads over it", async () => {
  const res = [1, 2, 3, 4, 5].map((i) => ({ url: `https://site${i}.example.com/e`, title: `Ephemeral thing ${i}`, snippet: "Ephemeral means lasting a very short time." }));
  const commands = [], calls = [];
  const r = await run("ephemeral def", { res, engines: 40, commands, calls, command: { html: '<div class="define-result"><h3>ephemeral</h3><p>lasting a very short time</p></div>', delay: 1 }, bridge: { glance: { data: { a: null }, delay: 5 }, sumai: { data: { a: "x" }, delay: 5 } } });
  expect(r.errors).toEqual([]);
  expect(commands).toContain("!define ephemeral");
  await new Promise((x) => setTimeout(x, 40));
  const g = r.document.getElementById("at-a-glance");
  const card = g.querySelector(".command-result");
  expect(card?.textContent).toContain("lasting a very short time");
  expect(g.querySelector(".ct-ans")).toBeNull(); // nothing that hides the card (custom.css: #at-a-glance:has(> .ct-ans))
  expect(calls.some((c) => c.route === "glance" || c.route === "sumai")).toBe(false);
  r.win.close();
});

// Task 49 (SNIPPETS Round 2 rule 8): the snippet slot never loads forever. v282: the AI answer's long poll hangs =
// by the slot's deadline the loading lines give way to "Couldn't write an answer yet. Load again" (never empty, never
// loading on). Fails on v246 (the loading lines stay as long as the requests hang).
test("page: the top box's loading lines end by a deadline when the server never answers", async () => {
  const res = [1, 2, 3, 4].map((i) => ({ url: `https://s${i}.example.org/q`, title: `Quillmoss guide ${i}`, snippet: "Quillmoss is a garden plant." }));
  const store = { "ct-sites-auto": JSON.stringify({ auto: [], seo: false, ai: { on: true } }) };
  const r = await run("quillmoss", { res, store, globals: { CT_SLOT_MS: 120 }, bridge: { aiw: { data: { t: "", d: 0 }, delay: 60 } } });
  const g = r.document.getElementById("at-a-glance");
  expect(g.querySelector(".ct-aiw-text .ct-ai-line")).not.toBeNull(); // loading at first
  await new Promise((x) => setTimeout(x, 400));
  expect(g.querySelector(".ct-ai-line")).toBeNull();
  expect(g.querySelector(".ct-aiw-again")?.textContent).toBe("Load again");
  delete globalThis.CT_SLOT_MS;
  r.win.close();
});

// v161 ⚑: a swipe on the sideways meanings row (pointercancel / the row scrolling) is a pan, never "tap did nothing"
test("page: a pan or sideways swipe never reads as a missed or dead tap", async () => {
  const { win } = await run("acme", { res: [{ url: "https://a.example.com/1", title: "Acme", snippet: "Acme things." }] });
  const B = win.__ctRecBugs;
  expect(B([[0, "d", 331, 211, "a.ct-mean-a", ""]], {}, 5000)).toEqual(["tap on a.ct-mean-a at 331,211 did nothing (no click)"]);
  expect(B([[0, "d", 331, 211, "a.ct-mean-a", ""], [40, "p", "a.ct-mean-a"]], {}, 5000)).toEqual([]);
  expect(B([[0, "d", 331, 211, "a.ct-mean-a", ""], [60, "hs", "div.ct-mean", 120]], {}, 5000)).toEqual([]);
  expect(B([[0, "d", 324, 401, "aside.ct-kp", "a.ct-gl-src"], [30, "sc", 80]], {}, 5000)).toEqual([]);
  expect(B([[0, "d", 324, 401, "aside.ct-kp", "a.ct-gl-src"]], {}, 5000)).toEqual(["tap missed a.ct-gl-src (finger at 324,401 on aside.ct-kp)"]);
});

// v162-v164 (⚑ asked to stack similar videos; the user: exact copies hidden, related ones stacked by the most specific
// group: same channel, else similar): copies go, a channel's videos stack, similar ones stack, a different one stays
test("page: video copies are hidden; the same channel's and similar videos stack under the first; +N shows them", async () => {
  const yt = (id, title, th = true) => ({ url: `https://www.youtube.com/watch?v=${id}`, title, ...(th ? { thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } : {}) });
  const res = [
    yt("aaaaaaaaaaa", "Acme Band - Zorbel Song (Lyrics)"),
    yt("bbbbbbbbbbb", "Acme Band - Zorbel Song Live at Example Hall"),
    yt("eeeeeeeeeee", "Zorbel Song guitar tutorial for beginners"),
    { url: "https://m.youtube.com/watch?v=aaaaaaaaaaa", title: "Zorbel (official audio)", thumbnail: "https://i.ytimg.com/vi/aaaaaaaaaaa/mqdefault.jpg" },
    yt("fffffffffff", "Zorbel Song guitar lesson part 2 easy chords"),
    yt("ccccccccccc", "Acme Band - Zorbel Song (Lyrics)", false),
  ];
  const chw = [[res[2].thumbnail, "Guitar Example"], [res[4].thumbnail, "Guitar Example"]];
  const { document, errors, win } = await run("zorbel song", { type: "videos", res, chw });
  expect(errors).toEqual([]);
  const cards = [...document.querySelectorAll(".video-card")];
  expect(cards.filter((c) => c.dataset.ctDup).map((c) => c.dataset.idx)).toEqual(["3", "5"]); // same video id; same title on the same site
  expect(cards.filter((c) => c.dataset.ctCopy).map((c) => c.dataset.idx)).toEqual(["1", "4"]);
  expect(cards[0].querySelector(".ct-vstack").textContent).toBe("+1"); // similar title
  const chB = cards[2].querySelector(".ct-vstack");
  expect(chB.title).toBe("1 more from Guitar Example"); // same channel, though the titles differ
  chB.dispatchEvent(new win.MouseEvent("click", { bubbles: true }));
  expect(cards[2].nextElementSibling.dataset.idx).toBe("4");
  expect(cards[4].style.display).toBe("");
  expect(cards[3].style.display).toBe("none"); // copies never come back
});

// Task 69 slice 9 ((iii)): channels the results didn't carry come from the page's own /ch ask; the grid restacks so a
// first load ends like a reload that had them (same copies, same stacks, same "+N from" badges)
test("page: video channels that come late restack the grid the same as a reload that had them", async () => {
  const yt = (id, title) => ({ url: `https://www.youtube.com/watch?v=${id}`, title, thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` });
  const res = [
    yt("aaaaaaaaaaa", "Qorvan pottery wheel basics"),
    yt("bbbbbbbbbbb", "Qorvan pottery glazing with ash"),
    yt("ccccccccccc", "Qorvan pottery wheel basics again"),
    yt("ddddddddddd", "Qorvan pottery kiln wiring explained"),
    yt("eeeeeeeeeee", "Qorvan pottery wheel basics again today"),
  ];
  const chs = { bbbbbbbbbbb: "Ash Studio", ccccccccccc: "Ash Studio", ddddddddddd: "Ash Studio" };
  const look = (document) => {
    const cards = [...document.querySelectorAll(".video-card")];
    return { copy: cards.filter((c) => c.dataset.ctCopy).map((c) => c.dataset.idx), dup: cards.filter((c) => c.dataset.ctDup).map((c) => c.dataset.idx),
      shown: cards.filter((c) => c.style.display !== "none").map((c) => c.dataset.idx), badges: cards.map((c) => c.querySelector(".ct-vstack")?.title || "") };
  };
  const reload = await run("qorvan pottery", { type: "videos", res, chw: Object.entries(chs).map(([id, n]) => [`https://i.ytimg.com/vi/${id}/hqdefault.jpg`, n]) });
  const calls = [];
  const first = await run("qorvan pottery", { type: "videos", res, calls, bridge: { ch: { data: { ch: chs }, delay: 5 } } });
  const before = look(first.document);
  await new Promise((r) => setTimeout(r, 60));
  expect(first.errors).toEqual([]);
  const ask = calls.filter((c) => c.route === "ch");
  expect(ask.length).toBe(1); // one ask for the search, only the ids that had no channel
  expect(ask[0].params.get("ids").split(",").sort()).toEqual(["aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc", "ddddddddddd", "eeeeeeeeeee"]);
  const want = look(reload.document);
  expect(want.badges[1]).toBe("2 more from Ash Studio"); expect(want.copy).toEqual(["2", "3", "4"]); // a head (3) becomes a copy
  expect(before).not.toEqual(want); // the stacks did depend on the late channels
  expect(look(first.document)).toEqual(want);
});

// v172 ⚑: one fixed-size box on top. Wikipedia's card for the search is that box (not a snippet on top and a card
// under it), with ✦ AI in it; a song's lyrics search gets the song's card there too
test("page: the Wikipedia card is the top box, not a second box under a snippet; lyrics searches get the song", async () => {
  const res = [
    { url: "https://en.wikipedia.org/wiki/Zorbel", title: "Zorbel - Wikipedia", snippet: "A zorbel is a small round counter used in old board games." },
    { url: "https://games.example.com/zorbel", title: "Zorbel rules", snippet: "The zorbel is a small round counter used in old board games. Players move it clockwise." },
    { url: "https://shop.example.com/zorbel", title: "Buy zorbel sets", snippet: "Zorbel sets in stock." },
  ];
  const kp = { qid: "Q999001", title: "Zorbel", name: "Zorbel", type: "game", desc: "small round counter used in board games", extract: "A zorbel is a small round counter. It was used in old board games.", facts: [{ k: "Made by", v: "Example Isles" }, { k: "Released", v: "1890" }] };
  // v234 (Round 2 rule 10): the same card with a cut kind (animal / "other": no type) is no card at all
  const cut = await run("zorbel", { res, engines: 40, bridge: { kp: { data: { kp: { ...kp, type: "" } }, delay: 5 } } });
  expect(cut.document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]')).toBeNull();
  const a = await run("zorbel", { res, engines: 40, bridge: { kp: { data: { kp }, delay: 5 } } });
  expect(a.errors).toEqual([]);
  const top = a.document.querySelectorAll("#at-a-glance > .ct-ans");
  expect(top.length).toBe(1);
  expect(top[0].dataset.kind).toBe("info");
  expect(top[0].querySelector(".ct-info-n")?.textContent).toBe("Zorbel");
  expect(top[0].querySelector(".ct-ans-l").textContent).toBe("From Wikipedia");
  expect(top[0].querySelector(".ct-snip-ai")).not.toBeNull();
  expect(a.document.querySelector("#results-list > .ct-kp")).toBeNull();
  // lyrics: no Wikipedia page among lyrics sites, but the song by that name is the card
  const lres = [
    { url: "https://lyrics.example.com/zorbel-waltz", title: "Example Band - Zorbel Waltz Lyrics", snippet: "Zorbel Waltz lyrics: round and round we go." },
    { url: "https://words.example.org/zorbel-waltz", title: "Zorbel Waltz lyrics", snippet: "Full lyrics of Zorbel Waltz by Example Band." },
    { url: "https://forum.example.net/t/zorbel-waltz", title: "What is Zorbel Waltz about?", snippet: "Thread about the song." },
  ];
  const song = { qid: "Q999002", title: "Zorbel Waltz", name: "Zorbel Waltz", type: "song", desc: "2009 single by Example Band", extract: "Zorbel Waltz is a song by Example Band.", facts: [{ k: "Artist", v: "Example Band" }, { k: "Released", v: "2009" }] };
  const calls = [];
  const b = await run("zorbel waltz lyrics", { res: lres, engines: 40, calls, bridge: { kp: { data: { kp: song }, delay: 5 } } });
  expect(calls.find((x) => x.route === "kp")?.params.get("q")).toBe("zorbel waltz");
  const sb = b.document.querySelector("#at-a-glance > .ct-ans");
  expect(sb?.dataset.kind).toBe("info");
  expect(sb.textContent).toContain("Example Band");
});

// v173: a thread Google ranks first for content it doesn't hold (lyrics) joins the Discussions box under the first
// other result; Web's Videos box stacks videos from one channel / with similar titles as "+N" (like the Videos tab)
test("page: lyrics search: a leading thread joins Discussions; similar videos stack in Web's Videos box", async () => {
  const res = [
    { title: "What is Zorbel Song about? : r/acmeband", url: "https://www.reddit.com/r/acmeband/comments/abc123/what_is_zorbel_song_about/", snippet: "I keep hearing Zorbel Song by Acme Band and wonder what the lyrics mean." },
    { title: "Acme Band - Zorbel Song Lyrics", url: "https://lyricsite.example/acme-band/zorbel-song", snippet: "Zorbel Song lyrics by Acme Band: the full words of the song, verse by verse." },
    { title: "Zorbel Song lyrics thread", url: "https://forum.example/threads/zorbel-song-lyrics.42/", snippet: "Does anyone have the full Zorbel Song lyrics by Acme Band, verse by verse?" },
    { title: "Acme Band - Zorbel Song (Official Video)", url: "https://www.youtube.com/watch?v=AAAAAAAAAAA", snippet: "Acme Band Zorbel Song official video." },
    { title: "Acme Band - Zorbel Song (Lyrics)", url: "https://www.youtube.com/watch?v=BBBBBBBBBBB", snippet: "Acme Band Zorbel Song with lyrics." },
    { title: "Zorbel Song guitar lesson for beginners", url: "https://www.youtube.com/watch?v=CCCCCCCCCCC", snippet: "Learn Zorbel Song by Acme Band on guitar." },
    { title: "Acme Band Zorbel Song meaning explained", url: "https://songfacts.example/acme-band-zorbel-song", snippet: "The story behind Zorbel Song by Acme Band and its lyrics." },
    { title: "Acme Band discography", url: "https://music.example/acme-band", snippet: "Every Acme Band album and song, Zorbel Song lyrics included." },
  ];
  // task 139 (b): the Discussions box needs the needs call's sign that people's experience is asked for
  const asked = { needs: { data: { n: { f: { video: 0.3, image: 0, text: 0.7 }, n: {}, b: { forums: 0.6, web: 0.5 } } }, delay: 1 } };
  const { document, errors, visible } = await run("zorbel song lyrics", { res, bridge: asked });
  expect(errors).toEqual([]);
  expect(new URL(visible[0].querySelector("a.result-title").href).hostname).toBe("lyricsite.example");
  const f = document.querySelector(".ct-forum");
  expect(f).not.toBeNull();
  expect(f.querySelectorAll(".ct-fi").length).toBe(2);
  expect(f.previousElementSibling.querySelector("a.result-title").href).toBe("https://lyricsite.example/acme-band/zorbel-song");
  const v = document.querySelector(".ct-video");
  expect(v).not.toBeNull();
  const cards = [...v.querySelectorAll(".ct-vc")];
  expect(cards.length).toBe(2); // official + lyrics video stacked, the lesson its own card
  const b = cards[0].querySelector(".ct-vstack");
  expect(b.textContent).toBe("+1");
  b.click();
  expect(v.querySelectorAll(".ct-vc").length).toBe(3);
  expect(v.querySelector(".ct-vstack")).toBeNull();
  // A thread first when the search asks about talk, not the thing: stays first
  const o = await run("zorbel song lyrics reddit", { res });
  expect(new URL(o.visible[0].querySelector("a.result-title").href).hostname).toBe("www.reddit.com");
});

// Task 139 (b, c): no Discussions box without the needs call's sign (a shop-name search's threads stay results where
// they ranked); with it, a crosspost (one post in two subreddits) shows once
test("page task 139: Discussions box only when asked; crossposts once", async () => {
  const res = [
    { title: "Brindle Supply Co - Official Store", url: "https://brindlesupply.example/", snippet: "Shop Brindle Supply Co tools and gear." },
    { title: "Is Brindle Supply legit? : r/tools", url: "https://www.reddit.com/r/tools/comments/aaa111/is_brindle_supply_legit/", snippet: "Ordered from Brindle Supply last week, anyone else used them before?" },
    { title: "Is Brindle Supply legit? : r/BuyItForLife", url: "https://www.reddit.com/r/BuyItForLife/comments/bbb222/is_brindle_supply_legit/", snippet: "Ordered from Brindle Supply last week, anyone else used them before?" },
    { title: "Brindle Supply review thread", url: "https://forum.example/threads/brindle-supply-review.9/", snippet: "My experience with Brindle Supply orders and shipping times." },
    { title: "Brindle Supply Co on Instagram", url: "https://instagram.example/brindlesupply", snippet: "Brindle Supply Co photos." },
    { title: "Brindle Supply coupons", url: "https://coupons.example/brindle", snippet: "Brindle Supply discount codes." },
  ];
  const a = await run("brindle supply", { res });
  expect(a.errors).toEqual([]);
  expect(a.document.querySelector(".ct-forum")).toBeNull();
  const no = { needs: { data: { n: { f: { video: 0, image: 0, text: 1 }, n: { people: 0.2, knowing: 0.6 }, b: { forums: 0.2, web: 0.8 } } }, delay: 1 } };
  const b = await run("brindle supply", { res, bridge: no });
  expect(b.document.querySelector(".ct-forum")).toBeNull();
  const yes = { needs: { data: { n: { f: { video: 0, image: 0, text: 1 }, n: { people: 0.9, knowing: 0.4 }, b: { forums: 0.4, web: 0.6 } } }, delay: 1 } };
  const c = await run("brindle supply reviews", { res, bridge: yes });
  const f = c.document.querySelector(".ct-forum");
  expect(f).not.toBeNull();
  const links = [...f.querySelectorAll("a")].map((x) => x.href).filter((h) => /reddit/.test(h));
  expect(new Set(links.map((h) => h.split("/comments/")[1].split("/")[0])).size).toBe(1); // the crosspost once
  const shown = c.visible.map((el) => el.querySelector("a.result-title").href).filter((h) => /reddit/.test(h));
  expect(shown.length).toBe(0); // its twin left the list too
});

// v229 (DESIGN.md; Alex twice: "not finding them too helpful"): no Related searches row at all, whatever the worth
test("page v229: no Related searches row, even when the server sends related searches", async () => {
  const ps = [0.99, 0.97, 0.95, 0.93, 0.9, 0.88, 0.86, 0.84];
  const res = ps.map((p, i) => ({ title: `Zorbel quandry guide part ${i + 1}`, url: `https://alpha${i}.com/zorbel-${i}`, snippet: "Zorbel quandry explained in plain words." }));
  const aiw = res.map((r, i) => [new URL(r.url).hostname.replace(/^www\./, "") + new URL(r.url).pathname, { p: ps[i], best: null }]);
  const needs = { n: { f: { video: 0, image: 0, text: 1 }, n: {}, b: { forums: 0, news: 0, papers: 0, info: 0, answer: 0, related: 0.282, web: 0.3 }, ms: 5, cut: null } };
  const fix = { fix: null, words: [], dym: null, related: ["zorbel quandry tips", "zorbel quandry history"] };
  const a = await run("zorbel quandry", { res, aiw, engines: 40, bridge: { needs: { data: needs, delay: 1 }, fix: { data: fix, delay: 1 } } });
  expect(a.document.getElementById("ct-related")).toBeNull();
  expect(a.document.querySelector(".ct-rel-grid")).toBeNull();
  expect(a.errors).toEqual([]);
});

// v216 (NEXT task 17; was v210's fold): a dictionary page on a search that doesn't ask about the word is dropped, not
// folded: hidden and never in the folded row
test("page v216: dictionary result on a non-definition search is dropped, not folded", async () => {
  const res = [
    { title: "Zorbelquix - Official site", url: "https://zorbelquix.com/", snippet: "Zorbelquix home page." },
    { title: "ZORBELQUIX Definition & Meaning", url: "https://www.dictionary.com/browse/zorbelquix", snippet: "Zorbelquix definition." },
    ...Array.from({ length: 4 }, (_, i) => ({ title: `Zorbelquix review ${i + 1}`, url: `https://r${i}.example.com/zorbelquix`, snippet: "Zorbelquix reviewed." })),
  ];
  const a = await run("zorbelquix", { res, engines: 40 });
  const d = [...a.document.querySelectorAll("#results-list .result-item")].find((x) => (x.querySelector("a.result-title")?.href || "").includes("dictionary.com"));
  expect(d.style.display).toBe("none");
  expect(d.dataset.ctHide).toBe("1");
  expect(d.dataset.ctUnrel).toBe(undefined);
  expect(a.document.querySelector(".ct-fold-unrel")?.textContent || "").not.toMatch(/folded/);
  const b = await run("zorbelquix meaning", { res, engines: 40 });
  const d2 = [...b.document.querySelectorAll("#results-list .result-item")].find((x) => (x.querySelector("a.result-title")?.href || "").includes("dictionary.com"));
  expect(d2.style.display).not.toBe("none");
  expect(a.errors.concat(b.errors)).toEqual([]);
});

// v296 (task 72, SNIPPETS Round 4 "spare lines answer, not ask"): whole lines the card leaves empty show the next
// facts WITH their answers (server KP_SPARE, same item data), only values a shown result says, never a question; the
// field the search or People also ask asks goes first; a tapped fact lights up its result. Fails on v295 (questions).
test("task 72: spare card lines = facts with answers a result says, no question lines", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Golden Gate Bridge visitor guide ${i + 1}`, url: `https://g${i}.example.com/ggb-${i}`, snippet: i === 1 ? "The main span is 1,280 m long and opened in 1937. Engineer Joseph Strauss led the build." : `Visiting the Golden Gate Bridge, a suspension bridge: tip ${i + 1}: ${["parking", "walking", "views", "", "fog", "tolls"][i]} near the bridge, run by the Golden Gate Bridge District.` }));
  res.unshift({ title: "Golden Gate Bridge - Wikipedia", url: "https://en.wikipedia.org/wiki/Golden_Gate_Bridge", snippet: "The Golden Gate Bridge is a suspension bridge spanning the Golden Gate." });
  const kp = { qid: "Q44440", title: "Golden Gate Bridge", name: "Golden Gate Bridge", type: "structure", desc: "suspension bridge", extract: "", facts: [{ k: "Location", v: "San Francisco" }, { k: "Height", v: "1,280 m" }],
    // Built by: a result says it; Owned by: no result says it (dropped, never asked); Height: already a card row
    more: [{ k: "Owned by", v: "Acme Holdings" }, { k: "Built by", v: "Joseph Strauss" }, { k: "Height", v: "227 m" }] };
  const qs = { q: ["who built the golden gate bridge", "when was the golden gate bridge built"], s: [0.9, 0.8] };
  const r = await run("golden gate bridge", { res, engines: 40, bridge: { kp: { data: { kp }, delay: 5 }, qs: { data: qs, delay: 250 } } });
  await new Promise((x) => setTimeout(x, 25));
  const card = r.document.querySelector("#at-a-glance > .ct-ans"), tx = card.querySelector(".ct-snip");
  Object.defineProperty(tx, "clientHeight", { value: 144, configurable: true }); // happy-dom lays nothing out: 6 lines of room
  await new Promise((x) => setTimeout(x, 300)); // People also ask arriving re-lays the card's lines
  expect(card.querySelectorAll(".ct-tb-q, .ct-tb-qs").length).toBe(0);
  const sp = [...card.querySelectorAll(".ct-tb-spare")];
  expect(sp.map((x) => x.title)).toEqual(["Built by: Joseph Strauss"]);
  expect([...card.querySelectorAll(".ct-tb-f:not(.ct-tb-spare)")].map((x) => x.title)).toEqual(["Location: San Francisco", "Height: 1,280 m"]); // the card's own rows unchanged
  sp[0].click();
  const lit = [...r.document.querySelectorAll("#results-list .result-item.ct-lit")];
  expect(lit.length).toBe(1);
  expect(lit[0].textContent).toContain("Joseph Strauss");
  expect(r.errors).toEqual([]);
});
// task 41 (Round 2 rule 13): a product fact that knows its source pages lights exactly those results, even when
// their text doesn't carry the value (the price is in the shop page's JSON-LD, not its snippet)
test("task 41: a tapped product fact lights the result pages it came from", async () => {
  const res = [
    { url: "https://forum.example.org/t/zx40", title: "Acme ZX40 thoughts", snippet: "Thinking about the Acme ZX40 for small gigs." },
    { url: "https://shop.example.com/acme-zx40", title: "Acme ZX40 Powered Speaker", snippet: "Free delivery on the Acme ZX40." },
    { url: "https://store2.example.net/zx40", title: "ZX40 by Acme", snippet: "In stock now." },
  ];
  const v = { name: "ZX40 Powered Speaker", brand: "Acme", img: "", url: "https://shop.example.com/acme-zx40", price: { lo: 329, hi: 349, cur: "USD" }, rating: null, specs: [["Power", "700 W"]], rel: "", from: ["shop.example.com", "store2.example.net"],
    u: { Price: ["https://shop.example.com/acme-zx40", "https://store2.example.net/zx40/"], Power: ["https://store2.example.net/zx40"] } };
  const { document, errors } = await run("acme zx40", { res, prw: [["acme zx40", { n: "acme zx40", v, src: null }]] });
  const f = [...document.querySelectorAll("#at-a-glance .ct-tb-f")];
  const price = f.find((x) => x.textContent.startsWith("Price"));
  expect(price.dataset.u).toBe("https://shop.example.com/acme-zx40 https://store2.example.net/zx40/");
  price.click();
  expect([...document.querySelectorAll("#results-list .result-item.ct-lit")].map((x) => x.querySelector("a.result-title").href)).toEqual(["https://shop.example.com/acme-zx40", "https://store2.example.net/zx40"]);
  expect(errors).toEqual([]);
});
// v221 (Alex 2026-12-07: "the page is so cufking slow rn", the browser's "this page is slowing down"): the folded row
// was rewritten in every pass, and that write started the next pass, forever. A pass with nothing new writes nothing
test("v221: a pass with nothing new leaves the folded row alone (no redraw loop)", async () => {
  const res = offTopicRes("qzxqz").filter((r, i) => [0, 4, 5, 6, 14, 15].includes(i));
  const aiw = res.map((r) => [r.url.replace(/^https:\/\//, ""), { p: 0.99, best: null }]);
  const { document, fire } = await run("qzxqz", { globals: { CT_UF_MS: 60 }, res, aiw });
  await until(() => document.querySelector(".ct-fold-end .ct-fold-b"));
  const b = document.querySelector(".ct-fold-end .ct-fold-b"), words = b.firstChild;
  const x = document.createElement("div"); document.getElementById("results-list").parentElement.append(x);
  fire([x]); fire([x]);
  expect(b.firstChild === words).toBe(true);
});

test("v226: the tab in use is scrolled into the swipeable strip once, never against a swipe", () => {
  const src = CODE.slice(CODE.indexOf("const tabSee = "), CODE.indexOf("const tools = "));
  const box = (left, width) => () => ({ left, right: left + width, width });
  const tab = { getBoundingClientRect: box(480, 70) };
  const row = { clientWidth: 390, scrollLeft: 0, getBoundingClientRect: box(0, 390), querySelector: () => tab };
  const tabSee = new Function("document", `${src}; return tabSee;`)({ getElementById: () => row });
  tabSee();
  expect(row.scrollLeft).toBe(320);
  row.scrollLeft = 0; tabSee();
  expect(row.scrollLeft).toBe(0);
});

test("v226: degoog's own quoted-sentence box never shows", () => {
  const css = fs.readFileSync(new URL("../files/custom.css", import.meta.url), "utf8");
  expect(css).toContain(".results-slot-panel:has(.glance-box > .glance-sources), .glance-box:has(> .glance-sources) { display: none !important; }");
});

// v238 ⚑ (1796796760756, 1796796725414): Images pictures cover their tile (no letterboxed frame), and the grid adds no
// top padding of its own under the meanings row / typo line
test("Images: pictures never cropped (v249), no extra gap above the grid", () => {
  const css = fs.readFileSync(new URL("../files/custom.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.image-thumb-wrap\.ct-frame > img \{[^}]*object-fit: contain !important/);
  expect(css).not.toMatch(/\.image-thumb[^{]*\{[^}]*object-fit: cover/);
  expect(css).toMatch(/#results-layout\.media-mode :is\(\.image-grid, \.skeleton-image-grid\) \{ padding-top: 0 !important; \}/);
});

// v249 (task 55, Alex 2026-12-09: "i cant flick thru the rest since its just wider and adjusts the search bar weirdly"):
// the header and tabs sit at one left edge on every tab, so no tab may re-centre or re-size them; Images starts at that
// same edge; phones get 2 columns (loading tiles and degoog's own steps)
test("header never moves between tabs; Images start at the shared left edge; 2 columns up to 520px", () => {
  const css = fs.readFileSync(new URL("../files/custom.css", import.meta.url), "utf8");
  expect(css).not.toMatch(/--ct-gut:[^;]*100vw - 44rem/);
  expect(css).not.toMatch(/--ct-gut:[^;]*:not\(:has\(#results-layout\.media-mode\)\)/);
  expect((css.match(/--ct-gut:/g) || []).length).toBe(1);
  expect(css).toMatch(/#results-page #results-layout#results-layout\.media-mode \{ padding-inline: var\(--ct-gut\) 1rem !important; \}/);
  const inl = fs.readFileSync(new URL("../files/inline.js", import.meta.url), "utf8");
  expect(inl).toContain("{upTo:520,columns:2},{upTo:800,columns:3}");
  expect(fs.readFileSync(new URL("../files/page/07-layout.js", import.meta.url), "utf8")).toContain("dw <= 520 ? 2");
});

// Task 39 (v267; Alex: "the behavior is consistent that way it doesnt even need to cache"): the top box never depends on
// a browser memo or on arrival order. Fails on v229-v266 (ct-boxm memo, ai-over-info rule only).
test("page v267: top box has no browser memo and ranks sources kp > prod > ai", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "../files/ct-page.js"), "utf8");
  expect(src).not.toContain("ct-boxm");
  expect(src).not.toContain("boxWas");
  expect(src).not.toContain("boxSet");
  expect(src).toContain("const BOX_RANK = { kp: 3, prod: 2, ai: 1 }");
  expect(src).toContain("(BOX_RANK[cur.dataset.from] || 0) > (BOX_RANK[kind] || 0)");
});

// Round 5 weather card (task 85): our own card from /wx, in the results' pass; degoog's weather plugin isn't asked.
// A slower forecast gets its slot reserved at the results' pass and is filled in place (same size).
const wxW = () => ({
  place: "Pittsburgh, PA", at: Date.now(),
  now: { t: "2026-12-10T14:00", c: 5, feels: 2, code: 3, day: 1 },
  hours: Array.from({ length: 24 }, (_, i) => ({ t: `2026-12-${i < 9 ? 10 : 11}T${String((15 + i) % 24).padStart(2, "0")}:00`, c: 4, code: i >= 5 && i < 9 ? 63 : 3, p: i >= 5 && i < 9 ? 80 : 0, day: 1 })),
  days: Array.from({ length: 7 }, (_, i) => ({ d: `2026-12-${10 + i}`, hi: 6 + i, lo: -2 + i, code: 3, p: 0 })),
});
test("weather: our card (value size, 12/8-cell strips, 7-day week) and no degoog plugin card", async () => {
  const commands = [], calls = [];
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Pittsburgh, PA Weather ${i}`, url: `https://wxsite${i}.com/p`, snippet: "x", engines: ["a"] }));
  const { document } = await run("weather pittsburgh", { res, engines: 20, commands, calls, command: { html: '<h3 class="weather-location">Pittsburgh</h3>', delay: 1 }, bridge: { wx: { data: { w: wxW() }, delay: 1 } } });
  await new Promise((r) => setTimeout(r, 40));
  expect(calls.find((c) => c.route === "wx").params.get("p")).toBe("pittsburgh");
  expect(commands).toEqual([]);
  const c = document.querySelector("#at-a-glance > .ct-ans[data-kind=wx]");
  expect(c.querySelector(".ct-ans-l").textContent).toBe("Pittsburgh, PA");
  expect(c.querySelector(".ct-wx-src").textContent).toMatch(/^Open-Meteo · /);
  expect(/^-?\d+$/.test(c.querySelector(".ct-wx-t").textContent)).toBe(true);
  expect(c.querySelectorAll(".ct-wx-h2 .ct-wx-hr").length).toBe(12);
  expect(c.querySelectorAll(".ct-wx-h3 .ct-wx-hr").length).toBe(8);
  expect(c.querySelectorAll(".ct-wx-day").length).toBe(7);
  expect(c.querySelector(".ct-wx-line").textContent).toBe("Rain from 8 PM, 80%");
  // The unit button switches °F/°C in place
  const u0 = c.querySelector(".ct-wx-unit").textContent;
  c.querySelector(".ct-wx-unit").click();
  const c2 = document.querySelector("#at-a-glance > .ct-ans[data-kind=wx]");
  expect(c2.querySelector(".ct-wx-unit").textContent).not.toBe(u0);
  expect(c2.querySelector(".ct-wx-t").textContent).toBe(u0 === "°F" ? "5" : "41");
});
test("weather: a forecast slower than the results fills its reserved slot; none for the place -> no card", async () => {
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Pittsburgh Weather ${i}`, url: `https://wxsite${i}.com/p`, snippet: "x", engines: ["a"] }));
  const { document } = await run("pittsburgh weather", { res, engines: 5, bridge: { wx: { data: { w: wxW() }, delay: 120 } } });
  await new Promise((r) => setTimeout(r, 20));
  expect(document.querySelector("#at-a-glance > .ct-ans[data-kind=wx].ct-wx-wait .ct-wx-ph")).toBeTruthy();
  await until(() => !document.querySelector("#at-a-glance > .ct-ans[data-kind=wx].ct-wx-wait"));
  const c = document.querySelector("#at-a-glance > .ct-ans[data-kind=wx]");
  expect(c.classList.contains("ct-wx-wait")).toBe(false);
  expect(c.querySelectorAll(".ct-wx-day").length).toBe(7);
  const r2 = await run("weather atlantis", { res, engines: 5, bridge: { wx: { data: { w: null }, delay: 120 } } });
  await new Promise((r) => setTimeout(r, 250));
  expect(r2.document.querySelector("#at-a-glance > .ct-ans[data-kind=wx]")).toBe(null);
});

// Task 148: coin / dice / random number card: top spot, no AI, one result per search, "again" redraws only the text
test("chance card: dice and coin on top, same size after again, no AI, result kept for the search", async () => {
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Dice rules ${i}`, url: `https://dice${i}.com/p`, snippet: "x", engines: ["a"] }));
  const { document } = await run("roll 2d6", { res, engines: 5 });
  await new Promise((r) => setTimeout(r, 40));
  const c = document.querySelector("#at-a-glance > .ct-ans[data-kind=chance]");
  expect(c).toBeTruthy();
  expect(document.querySelector("#at-a-glance .ct-ai")).toBe(null);
  expect(c.querySelector(".ct-ans-l").textContent).toBe("Dice");
  expect(c.querySelector(".ct-wx-src").textContent).toBe("2d6");
  const tot = () => +c.querySelector(".ct-ch-v").textContent, faces = () => c.querySelector(".ct-ch-d").textContent.split(" + ").map(Number);
  expect(faces().length).toBe(2);
  expect(faces().every((x) => x >= 1 && x <= 6)).toBe(true);
  expect(tot()).toBe(faces()[0] + faces()[1]);
  const kids = c.children.length, seen = new Set();
  for (let i = 0; i < 60; i++) { c.querySelector(".ct-ch-again").click(); expect(tot()).toBe(faces()[0] + faces()[1]); seen.add(tot()); }
  expect(c.children.length).toBe(kids);
  expect(c.querySelector(".ct-ch-again").textContent).toBe("Roll again");
  expect(seen.size).toBeGreaterThan(4);
  const k = await run("flip a coin", { res, engines: 5 });
  await new Promise((r) => setTimeout(r, 40));
  const f = k.document.querySelector("#at-a-glance > .ct-ans[data-kind=chance]");
  const side = new Set();
  for (let i = 0; i < 40; i++) { f.querySelector(".ct-ch-again").click(); side.add(f.querySelector(".ct-ch-v").textContent); }
  expect([...side].sort()).toEqual(["Heads", "Tails"]);
  expect(f.querySelector(".ct-ch-again").textContent).toBe("Flip again");
  const n = await run("random number between 1 and 50", { res, engines: 5 });
  await new Promise((r) => setTimeout(r, 40));
  const g = n.document.querySelector("#at-a-glance > .ct-ans[data-kind=chance]");
  for (let i = 0; i < 80; i++) { g.querySelector(".ct-ch-again").click(); const x = +g.querySelector(".ct-ch-v").textContent; expect(x >= 1 && x <= 50).toBe(true); }
  expect(g.querySelector(".ct-wx-src").textContent).toBe("1 to 50");
});

// Round 5 stock card (task 85): our own card from /stk in the results' pass (only the words are sent); a slower quote
// gets its slot reserved and is filled in place; a range chip redraws the chart in place; nothing for the words -> no card.
const stkS = () => {
  const t0 = Date.parse("2026-12-10T14:30:00Z");
  return { sym: "AAPL", tick: "AAPL", exch: "NASDAQ", kind: "stock", name: "Apple Inc.", cur: "USD", type: "stock", r: "1d", price: 232.15, prev: 229.84, base: 229.84, t: t0 + 23400000, tz: "America/New_York", delay: 0, open: false, at: Date.now(), w52: [164.08, 260.1], openPx: 231.02, hi: 232.6, lo: 229.7, vol: 39000000, sess: [t0, t0 + 23400000], pts: Array.from({ length: 78 }, (_, i) => [t0 + i * 300000, 230 + (2.15 * i) / 77]) };
};
test("stocks: our card (value size, change, chart with previous close, range chips, facts) from the words only", async () => {
  const calls = [];
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Apple Inc. (AAPL) Stock Price ${i}`, url: `https://fin${i}.com/aapl`, snippet: "x", engines: ["a"] }));
  const { document } = await run("apple stock", { res, engines: 20, calls, bridge: { stk: { data: { s: stkS() }, delay: 1 } } });
  await new Promise((r) => setTimeout(r, 40));
  expect(calls.find((c) => c.route === "stk").params.get("p")).toBe("apple");
  expect(calls.some((c) => c.route === "sports")).toBe(false);
  const c = document.querySelector("#at-a-glance > .ct-ans[data-kind=stk]");
  expect(c.querySelector(".ct-ans-l").textContent).toBe("Apple Inc. · AAPL · NASDAQ");
  expect(c.querySelector(".ct-wx-src").textContent).toBe("Yahoo Finance");
  expect(c.querySelector(".ct-stk-v").textContent).toBe("232.15");
  expect(c.querySelector(".ct-stk-d").textContent).toBe("▲ 2.31 (1.01%)");
  expect(c.classList.contains("ct-stk-up")).toBe(true);
  expect(c.querySelector(".ct-stk-meta").textContent).toMatch(/^At close: Dec 10, 4:00 PM EST$/);
  expect(c.querySelector(".ct-stk-chart .ct-stk-prev")).toBeTruthy();
  expect(c.querySelector(".ct-stk-pl").textContent).toBe("Prev close 229.84");
  expect([...c.querySelectorAll(".ct-stk-chip")].map((b) => b.textContent)).toEqual(["1D", "5D", "1M", "6M", "1Y", "5Y"]);
  expect(c.querySelector(".ct-stk-chip[aria-pressed=true]").textContent).toBe("1D");
  expect([...c.querySelectorAll(".ct-stk-k")].map((k) => k.textContent)).toEqual(["Open", "High", "Low", "Prev close", "Volume", "52-wk range"]);
  // A range chip: asked once with the same words, chart redrawn in place (no previous-close line), change over the range
  c.querySelector(".ct-stk-chip[data-r='1mo']").click();
  await new Promise((r) => setTimeout(r, 20));
  const rc = calls.filter((x) => x.route === "stk");
  expect(rc[rc.length - 1].params.get("r")).toBe("1mo");
  expect(rc[rc.length - 1].params.get("p")).toBe("apple");
  const c2 = document.querySelector("#at-a-glance > .ct-ans[data-kind=stk]");
  expect(c2).toBe(c);
  expect(c.querySelector(".ct-stk-chip[aria-pressed=true]").textContent).toBe("1M");
  expect(c.querySelector(".ct-stk-w").textContent).toBe(" past month");
  expect(c.querySelector(".ct-stk-chart .ct-stk-prev")).toBe(null);
  // A chip tap is not a copy tap
  expect(c.classList.contains("ct-copied")).toBe(false);
});
test("stocks: a quote slower than the results fills its reserved slot; none for the words -> no card", async () => {
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `AAPL quote ${i}`, url: `https://fin${i}.com/q`, snippet: "x", engines: ["a"] }));
  const { document } = await run("$AAPL", { res, engines: 5, bridge: { stk: { data: { s: stkS() }, delay: 120 } } });
  await new Promise((r) => setTimeout(r, 20));
  expect(document.querySelector("#at-a-glance > .ct-ans[data-kind=stk].ct-stk-wait .ct-stk-ph")).toBeTruthy();
  await until(() => !document.querySelector("#at-a-glance > .ct-ans[data-kind=stk].ct-stk-wait"));
  const c = document.querySelector("#at-a-glance > .ct-ans[data-kind=stk]");
  expect(c.classList.contains("ct-stk-wait")).toBe(false);
  expect(c.querySelector(".ct-stk-v").textContent).toBe("232.15");
  const r2 = await run("atlantis widgets stock", { res, engines: 5, bridge: { stk: { data: { s: null }, delay: 120 } } });
  await new Promise((r) => setTimeout(r, 250));
  expect(r2.document.querySelector("#at-a-glance > .ct-ans[data-kind=stk]")).toBe(null);
});

// task 86 slice b (⚑ 1796924592223 'desmos'): a site search's own site gets its other pages as sitelinks under its row,
// not one "N more from desmos.com" line, even when the answer AI scores every result ~1.0 (nothing to tell apart).
test("page task 86b: a site search's own site shows its other pages as sitelinks, saturated AI scores or not", async () => {
  const mkr = (u, t, s) => ({ title: t, url: u, snippet: s, sources: ["bing", "startpage"] });
  const res = [mkr("https://www.desmos.com/", "Desmos | Let's learn together.", "Free graphing calculator and math tools."),
    mkr("https://www.reddit.com/r/math/comments/abc/desmos_is_great/", "Desmos is great : r/math", "Thread about desmos."),
    mkr("https://www.desmos.com/calculator", "Desmos | Graphing Calculator", "Graph functions, plot points."),
    mkr("https://www.desmos.com/scientific", "Desmos | Scientific Calculator", "A free scientific calculator."),
    mkr("https://www.k20center.ou.edu/desmos", "Desmos Home Page", "Desmos lessons for teachers."),
    mkr("https://www.desmos.com/geometry", "Desmos | Geometry", "Construct circles, lines and polygons.")];
  const aiw = res.map((r, i) => [aiKeyT(r.url), { p: i === 1 || i === 4 ? 1 : 0.97, best: null }]);
  const { document, errors } = await run("desmos", { res, aiw });
  const sl = [...document.querySelectorAll(".ct-sl .ct-sl-i")];
  expect(sl.map((a) => new URL(a.href).pathname)).toEqual(["/calculator", "/scientific", "/geometry"]);
  const head = document.querySelector(".ct-sl").closest(".result-item");
  expect(head.querySelector("a.result-title").href).toBe("https://www.desmos.com/");
  expect([...document.querySelectorAll(".ct-fold, .ct-more")].map((x) => x.textContent).join(" ")).not.toMatch(/desmos\.com/);
  expect(errors).toEqual([]);
});

// ⚑ 1797707770454 (a site search: 6 sitelinks + "2 more pages" under one result): at most 3 sitelinks, then a
// "Search <site>" box (the typed words, or the search, + site:<host>); the site's leftovers don't fold under it.
test("page flag 1797707770454: a site search keeps 3 sitelinks + a Search <site> box, no own-site leftovers fold", async () => {
  const mkr = (u, t, s) => ({ title: t, url: u, snippet: s, sources: ["bing", "startpage"] });
  const pages = ["calculator", "scientific", "geometry", "matrix", "fourfunction", "testing", "practice", "art"];
  const res = [mkr("https://www.desmos.com/", "Desmos | Let's learn together.", "Free graphing calculator and math tools."),
    mkr("https://www.reddit.com/r/math/comments/abc/desmos_is_great/", "Desmos is great : r/math", "Thread about desmos."),
    ...pages.map((p) => mkr(`https://www.desmos.com/${p}`, `Desmos | ${p[0].toUpperCase()}${p.slice(1)} page`, `The ${p} tool from desmos.`))];
  const aiw = res.map((r) => [aiKeyT(r.url), { p: 0.97, best: null }]);
  const { document, win, errors } = await run("desmos", { res, aiw });
  expect([...document.querySelectorAll(".ct-sl .ct-sl-i")].map((a) => new URL(a.href).pathname)).toEqual(["/calculator", "/scientific", "/geometry"]);
  const f = document.querySelector(".ct-sl .ct-slq");
  expect(f).toBeTruthy();
  expect(f.querySelector("input").placeholder).toBe("Search desmos.com");
  expect([...document.querySelectorAll(".ct-fold")].map((x) => x.textContent).join(" ")).not.toMatch(/more page/);
  let went = "";
  Object.defineProperty(win, "location", { configurable: true, value: new Proxy({ href: "http://x/search?q=desmos" }, { set: (o, k, v) => { if (k === "href") went = v; o[k] = v; return true; } }) });
  f.querySelector("input").value = "graph";
  f.dispatchEvent(new win.Event("submit", { cancelable: true, bubbles: true }));
  expect(new URL(went, "http://x").searchParams.get("q")).toBe("graph site:desmos.com");
  expect(errors).toEqual([]);
});

// Round 5 dictionary card (task 85): our card from /dict on a search that asks about the word (only the word sent);
// degoog's define plugin isn't asked while ours is coming or in hand; ours has none -> degoog's card, as before.
const dictD = () => ({ w: "ephemeral", ipa: "/ɪˈfɛm(ə)ɹəl/", au: "En-us-ephemeral.ogg", syn: ["transient", "fleeting"],
  pos: [{ p: "Adjective", d: [{ t: "Lasting a short time.", ex: "Fame is ephemeral." }, { t: "Existing one day only.", ex: "" }, { t: "(botany) Short-lived.", ex: "" }] }, { p: "Noun", d: [{ t: "A short-lived thing.", ex: "" }] }] });
test("dictionary: our card (word, IPA, play, groups, 2 a group, More meanings) and no degoog define card", async () => {
  const commands = [], calls = [];
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Ephemeral thing ${i}`, url: `https://site${i}.example.com/e`, snippet: "x", engines: ["a"] }));
  const { document, win } = await run("ephemeral def", { res, engines: 20, commands, calls, command: { html: '<div class="define-result"><h3>ephemeral</h3><p>old card</p></div>', delay: 1 },
    bridge: { dict: { data: { d: dictD() }, delay: 1 }, dicta: { data: { a: { t: "audio/mpeg", a: "AAAA" } }, delay: 1 } } });
  await new Promise((r) => setTimeout(r, 40));
  expect(calls.find((c) => c.route === "dict").params.get("w")).toBe("ephemeral");
  expect(commands).toEqual([]);
  const c = document.querySelector("#at-a-glance > .ct-ans[data-kind=dict]");
  expect(c.querySelector(".ct-ans-l").textContent).toBe("ephemeral");
  expect(c.querySelector(".ct-dict-ipa").textContent).toBe("/ɪˈfɛm(ə)ɹəl/");
  expect(c.querySelector(".ct-dict-src").textContent).toBe("Wiktionary");
  expect([...c.querySelectorAll(".ct-dict-pos")].map((x) => x.textContent)).toEqual(["adjective", "noun"]);
  expect(c.querySelectorAll(".ct-dict-ol li").length).toBe(4);
  expect(c.querySelectorAll(".ct-dict-ol li.ct-dict-more").length).toBe(1);
  expect(c.querySelector(".ct-dict-ex").textContent).toBe("Fame is ephemeral.");
  expect(c.querySelector(".ct-dict-syn.ct-dict-more")).toBeTruthy(); // synonyms only behind More on a meaning search
  const mo = c.querySelector(".ct-dict-mo");
  mo.click();
  expect(c.classList.contains("ct-dict-open")).toBe(true);
  expect(mo.textContent).toBe("Fewer meanings");
  // play: the sound comes through this server only on the tap
  const played = [];
  win.Audio = class { constructor(u) { this.u = u; } play() { played.push(this.u); return Promise.resolve(); } };
  win.URL.createObjectURL = () => "blob:x";
  expect(calls.some((x) => x.route === "dicta")).toBe(false);
  c.querySelector(".ct-dict-play").click();
  await new Promise((r) => setTimeout(r, 20));
  expect(calls.find((x) => x.route === "dicta").params.get("f")).toBe("En-us-ephemeral.ogg");
  expect(played).toEqual(["blob:x"]);
});
test("dictionary: 'synonyms for' puts the synonyms first (each a search); no entry -> degoog's define card", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Happy thing ${i}`, url: `https://site${i}.example.com/h`, snippet: "x", engines: ["a"] }));
  const { document } = await run("synonyms for ephemeral", { res, engines: 20, bridge: { dict: { data: { d: dictD() }, delay: 1 } } });
  await new Promise((r) => setTimeout(r, 30));
  const c = document.querySelector("#at-a-glance > .ct-ans[data-kind=dict]");
  expect(c.children[1].classList.contains("ct-dict-syn")).toBe(true);
  expect(c.querySelector(".ct-dict-sl").getAttribute("href")).toBe("/search?q=transient+meaning");
  const commands = [];
  const r = await run("zzqx def", { res, engines: 30, commands, command: { html: '<div class="define-result"><h3>zzqx</h3><p>old card</p></div>', delay: 1 }, bridge: { dict: { data: { d: null }, delay: 1 } } });
  await new Promise((x) => setTimeout(x, 30));
  expect(commands).toEqual(["!define zzqx"]);
  expect(r.document.querySelector("#at-a-glance .ct-ans[data-kind=dict]")).toBeNull();
  expect(r.document.querySelector("#at-a-glance .command-result")?.textContent).toContain("old card");
});

// Round 5 "Top recipes" (task 85): the list with the results (or its waiting rows, filled in place); under 2 recipes no
// box; a recipe search naming a site stays a plain list
test("Top recipes: in hand with the results; late rows fill the opened slot; nothing for a plain list", async () => {
  const res = [1, 2, 3].map((i) => ({ title: `Banana bread recipe ${i}`, url: `https://r${i}.ex/bread`, snippet: "Moist banana bread." }));
  const list = res.map((r, i) => ({ n: r.title, u: r.url, r: "4.8 ★ (1,200)", t: `${50 + i} min`, c: "" }));
  const card = (d) => d.querySelector("#at-a-glance > .ct-ans[data-kind=recipes]");
  const q = "banana bread recipe";
  const a = await run(q, { res, engines: 20, prw: [[q, { n: q, ld: { kind: "recipes", list } }]] });
  expect([...card(a.document).querySelectorAll("a.ct-rcp-r")].map((x) => x.getAttribute("href"))).toEqual(res.map((r) => r.url));
  expect(card(a.document).querySelector(".ct-rcp-f").textContent).toBe("4.8 ★ (1.2k) · 50 min");
  const calls = [];
  const b = await run(q, { res, engines: 20, calls, bridge: { product: { data: { ld: { kind: "recipes", list: list.slice(0, 2) } }, delay: 1 } } });
  await new Promise((r) => setTimeout(r, 50));
  expect(calls.filter((c) => c.route === "product").length).toBe(1);
  expect(card(b.document).querySelectorAll("a.ct-rcp-r").length).toBe(2);
  const c = await run(q, { res, engines: 20, prw: [[q, { n: q }]] });
  expect(card(c.document)).toBeNull();
  const d = await run(`${q} reddit`, { res, engines: 20 });
  expect(card(d.document)).toBeNull();
});

// Task 69 slice 10 (i): a first load whose reranker missed rankWait has no verdicts; the page's /rel ask folds like a reload would
test("page: late reranker scores (/rel) fold the same results a reload that had them folds", async () => {
  const mk = (h, p, t) => ({ title: t, url: `https://${h}/${p}`, snippet: `${t} about qorvan pottery wheels and kilns.`, sources: ["bing", "startpage"] });
  const res = [mk("a.example", "one", "Qorvan pottery wheel guide"), mk("b.example", "two", "Qorvan pottery kiln guide"), mk("c.example", "three", "Qorvan pottery glaze guide"),
    { title: "Qorvan weather", url: "https://d.example/four", snippet: "Qorvan weather today, sunny.", sources: ["bing"] }, mk("e.example", "five", "Qorvan pottery tools guide"), mk("f.example", "six", "Qorvan pottery history guide")];
  const store = { "ct-sites-auto": JSON.stringify({ auto: [], seo: false, ai: { on: true }, fold: 0.05 }) };
  const sc = (u) => (u.includes("d.example") ? 0.001 : 0.6);
  const hiddenOf = (items) => items.filter((el) => el.dataset.ctUnrel).map((el) => el.dataset.resultUrl || el.querySelector("a.result-title").href);
  const reload = await run("qorvan pottery", { res, store, aiw: res.map((r) => [aiKeyT(r.url), { p: sc(r.url), best: null }]) });
  const calls = [];
  const first = await run("qorvan pottery", { res, store, calls, bridge: { rel: { data: { r: res.map((r) => [r.url, sc(r.url)]) }, delay: 5 } } });
  expect(hiddenOf(first.items)).toEqual([]); // before the scores: nothing folded by the AI
  await new Promise((r) => setTimeout(r, 80));
  expect(calls.filter((c) => c.route === "rel").length).toBe(1);
  expect(first.errors).toEqual([]);
  expect(hiddenOf(reload.items).length).toBe(1);
  expect(hiddenOf(first.items)).toEqual(hiddenOf(reload.items));
});

test("page v336 (task 96 ⚑ 1796974961948): a picture taken out of its image card loses degoog's closest() error handler (no TypeError)", async () => {
  const res = [1, 2, 3].map((i) => ({ title: `Mimosa ${i}`, url: `https://site${i}.example.com/mimosa-${i}`, snippet: "", thumbnail: `https://img${i}.example.com/m${i}.jpg`, sources: ["bing"] }));
  const { document, errors } = await run("mimosas", { type: "images", res });
  const im = document.querySelector("#results-list .image-card img");
  expect(im.getAttribute("onerror")).toContain("closest");
  const card = im.closest(".image-card");
  document.body.append(im); // page code moved the picture out of its card
  im.dispatchEvent(new document.defaultView.Event("error"));
  expect(im.hasAttribute("onerror")).toBe(false);
  const other = document.querySelectorAll("#results-list .image-card img")[1];
  expect(other.hasAttribute("onerror")).toBe(true); // a picture still in its card keeps degoog's step
  expect(card).toBeTruthy();
  expect(errors).toEqual([]);
});

test("page: Images: every picture gets a title line, even when the engine gave none", async () => {
  const res = [
    { title: "", url: "https://pixabay.com/photos/wooden-letter-cubes-123456/", thumbnail: "https://t.example/1.jpg", snippet: "" },
    { title: "", url: "https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy", thumbnail: "https://t.example/2.jpg", snippet: "" },
  ];
  const { document, errors } = await run("dfjkdsfd", { type: "images", res });
  expect(errors).toEqual([]);
  expect([...document.querySelectorAll(".image-title")].map((x) => x.textContent)).toEqual(["Wooden letter cubes", "Spotify"]);
});
test("inline: picture page addresses are kept for streamed and POSTed searches too (titles from the address)", () => {
  const s = fs.readFileSync(new URL("../files/inline.js", import.meta.url), "utf8");
  expect(s.indexOf("I.set(x.thumbnail,x.url)")).toBeGreaterThan(0);
  expect(s.indexOf("I.set(x.thumbnail,x.url)")).toBeLessThan(s.indexOf("if(m){if(j&&"));
});

// Task 132: the AI spot is our own streamed answer box, never ai-summary's panel. A search no card covers (here a
// type word, so no "At a glance" card) gets .ct-ai holding .ct-aiw, which asks /aiw with the page's results and
// draws the text; an ai-summary panel arriving later is hidden, no 12 s "unavailable", no [N] marks. Fails on v370
// (the spot was 4 placeholder lines waiting for ai-summary's .glance-ai panel; no /aiw call).
test("page: the AI spot streams our own answer (/aiw) and never shows ai-summary's panel", async () => {
  const res = [1, 2, 3, 4].map((i) => ({ url: `https://s${i}.example.org/q`, title: `Quillmoss guide ${i}`, snippet: "Quillmoss is a garden plant." }));
  const store = { "ct-sites-auto": JSON.stringify({ auto: [], seo: false, ai: { on: true, model: true } }) };
  const calls = [];
  const r = await run("quillmoss reddit", { res, store, calls, bridge: { aiw: { data: { t: "Quillmoss is a garden plant.", d: 1 }, delay: 5 } } });
  await new Promise((x) => setTimeout(x, 200));
  const g = r.document.getElementById("at-a-glance");
  const spot = [...g.children].find((c) => c.classList.contains("ct-ai"));
  expect(spot?.dataset.mode).toBe("aiw");
  expect(spot.querySelector(".ct-aiw .ct-aiw-text")?.textContent).toContain("Quillmoss is a garden plant.");
  expect(spot.querySelector(".ct-aiw-in")).not.toBeNull(); // follow-up field
  const ask = calls.find((c) => c.route === "aiw");
  expect(ask).toBeTruthy();
  expect(JSON.parse(ask.params.get("__body")).r.length).toBeGreaterThan(0);
  // ai-summary's panel (if it is still switched on) arrives: hidden, our box stays
  const w = r.document.createElement("div"); w.className = "results-slot-panel"; w.innerHTML = '<div class="glance-ai"><div class="glance-ai-stream" data-state="error">x [1]</div></div>';
  g.append(w); r.fire([w]);
  expect(w.style.display).toBe("none");
  expect(g.querySelectorAll(".ct-ai .ct-aiw").length).toBe(1);
  expect(g.querySelector(".ct-ai-err, .ct-ai-panel")).toBeNull();
  expect(r.errors).toEqual([]);
  r.win.close();
});

// Task 164 (⚑ 1797825282236 1797749022893 1797732867138): every shape of list the model writes reads as that list; a
// tap on the follow-up field's rim focuses it; the box doesn't close its rest (moving the field) while the field has focus
test("task 164: the AI box draws each list shape as a list (lone markers, cut, run-on, numbering kept)", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Router reset guide ${i + 1}`, url: `https://rr${i}.example.com/reset-${i}`, snippet: "Unplug the router, wait, plug it back in." }));
  const needs = { n: { f: { video: 0, image: 0, text: 1 }, n: {}, b: { forums: 0, news: 0, papers: 0, info: 0, answer: 0.1, web: 0.5 }, ms: 5, cut: 9 } };
  const shapes = [
    ["Steps:\n1.\nUnplug it.\n2.\nWait a bit.\n-\nServe warm.", (b) => { expect(b.querySelectorAll(".ct-aiw-ol > li").length).toBe(2); expect(b.querySelector(".ct-aiw-ul > li").textContent).toBe("Serve warm."); expect(b.textContent).not.toMatch(/\d\.\s*$/m); }],
    ["Steps:\n1. Unplug it.\n2. Wait a bit.\n3.", (b) => { expect(b.querySelectorAll(".ct-aiw-ol > li").length).toBe(2); expect([...b.querySelectorAll(".ct-aiw-p")].map((p) => p.textContent)).toEqual(["Steps:"]); }],
    ["Do this: 1. Unplug the router. 2. Wait thirty seconds. 3. Plug it back in.", (b) => { expect([...b.querySelectorAll(".ct-aiw-ol > li")].map((l) => l.textContent)).toEqual(["Unplug the router.", "Wait thirty seconds.", "Plug it back in."]); }],
    ["You will need: - flour - sugar - eggs", (b) => { expect([...b.querySelectorAll(".ct-aiw-ul > li")].map((l) => l.textContent)).toEqual(["flour", "sugar", "eggs"]); }],
    ["- Eiffel Tower - 330 m tall\n- Louvre - art museum", (b) => { expect(b.querySelectorAll(".ct-aiw-ul > li").length).toBe(2); }],
    ["It depends.\n1. Open Settings.\n2. Tap About.\nIf that fails, call support.\n3. Restart.", (b) => { const ol = b.querySelectorAll(".ct-aiw-ol"); expect(ol.length).toBe(2); expect(ol[1].querySelector("li").value).toBe(3); }],
    ["Steps:\n1. Hold the button\nfor ten seconds.\n2. Let go.", (b) => { expect([...b.querySelectorAll(".ct-aiw-ol > li")].map((l) => l.textContent)).toEqual(["Hold the button for ten seconds.", "Let go."]); }],
    ["Step 1. Unplug it. Step 2. Wait.", (b) => { expect(b.querySelector(".ct-aiw-ol")).toBe(null); }],
  ];
  for (const [t, check] of shapes) {
    const a = await run("how to reset a router", { res, engines: 40, bridge: { needs: { data: needs, delay: 5 }, aiw: { data: { t, d: 1, x: 0, s: "steps" }, delay: 5 } } });
    await new Promise((x) => setTimeout(x, 30));
    expect(a.errors).toEqual([]);
    const b = a.document.querySelector("#at-a-glance .ct-aiw-text");
    check(b);
  }
});

test("task 164: a tap on the follow-up field's rim focuses it; the box keeps its size while the field has focus", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Router reset guide ${i + 1}`, url: `https://rr${i}.example.com/reset-${i}`, snippet: "Unplug the router, wait, plug it back in." }));
  const needs = { n: { f: { video: 0, image: 0, text: 1 }, n: {}, b: { forums: 0, news: 0, papers: 0, info: 0, answer: 0.1, web: 0.5 }, ms: 5, cut: 9 } };
  const a = await run("how to reset a router", { res, engines: 40, bridge: { needs: { data: needs, delay: 5 }, aiw: { data: { t: "Unplug it and wait.", d: 1, x: 0, s: "steps" }, delay: 60 } } });
  const w = a.document.querySelector("#at-a-glance .ct-aiw"), inp = w.querySelector(".ct-aiw-in");
  w.querySelector(".ct-aiw-ask").dispatchEvent(new a.win.MouseEvent("click", { bubbles: true }));
  expect(a.document.activeElement).toBe(inp);
  await new Promise((x) => setTimeout(x, 120));
  expect(w.querySelector(".ct-aiw-text").textContent).toContain("Unplug it");
  expect(w.classList.contains("ct-aiw-fit")).toBe(false); // the field stays where it was while you're in it
  inp.blur();
  await new Promise((x) => setTimeout(x, 10));
  expect(w.classList.contains("ct-aiw-fit")).toBe(true);
});

// Task 161: when no result holds the search's word the results decide (off their shared topic AND scored low folds);
// a page on one word of a 3+ word search folds when it also scores low; never on score alone
{
  const store = (weak = 0.08) => ({ "ct-sites-auto": JSON.stringify({ auto: [], seo: false, ai: { on: true }, fold: 0.0011, weak }) });
  const go = async (q, rows, st = store()) => {
    const res = rows.map(([title, snippet], i) => ({ title, snippet, url: `https://s${i}.example/p${i}`, sources: ["bing"] }));
    const aiw = rows.map((r, i) => [`s${i}.example/p${i}`, { p: r[2], best: null }]).filter((x) => x[1].p != null);
    const { items, errors } = await run(q, { res, store: st, aiw });
    expect(errors).toEqual([]);
    return items.map((el, i) => (el.dataset.ctUnrel ? i : -1)).filter((i) => i >= 0);
  };
  const bench = (i, p) => [`Garden bench model ${i}`, `Wooden garden bench number ${i}, seats two.`, p], odd = (i, p) => [`Casino bonus ${i}`, `Spin the casino slots, offer ${i}.`, p];
  const joined = [bench(1, 0.83), odd(1, 0.003), bench(2, 0.4), odd(2, 0.004), bench(3, 0.045), odd(3, 0.005), bench(4, 0.2), odd(4, 0.003), bench(5, 0.6), bench(6, 0.3)];
  test("page task 161: a joined word no result holds: off the shared topic and low folds, the rest stays", async () => {
    expect(await go("gardnbench", joined)).toEqual([1, 3, 5, 7]);
    expect(await go("gardnbench", joined.map((r) => [r[0], r[1], r[0].startsWith("Casino") ? 0.5 : 0.01]))).toEqual([]); // off topic but not low, low but on topic: stay
    expect(await go("gardnbench", joined.map((r) => [r[0], r[1], null]))).toEqual([]); // no scores: stay
    expect(await go("gardnbench", joined, store(null))).toEqual([]); // no line known: stay
  });
  test("page task 161: no shared topic keeps all", async () => {
    const mixed = ["Harbor lights", "Violin lessons", "Tomato seeds", "Winter tires", "Chess openings", "Marble floors"].map((t) => [t, "", 0.002]);
    expect(await go("qzorvexil", mixed)).toEqual([]);
  });
  test("page task 161: a page on one word of a 3-word search folds when low; a right page scored as low stays", async () => {
    const shop = (i, p) => [`Walnut desk organizer ${i}`, `Handmade walnut desk organizer, tray ${i}.`, p];
    const wiki = (p) => ["Walnut - Encyclopedia", "The walnut is the seed of a tree; handmade tray wood.", p];
    expect(await go("walnut desk organizer", [shop(1, 0.9), wiki(0.002), shop(2, 0.002), shop(3, 0.7), shop(4, 0.8), shop(5, 0.6)])).toEqual([1]);
    expect(await go("walnut desk organizer", [shop(1, 0.9), wiki(0.4), shop(2, 0.002), shop(3, 0.7), shop(4, 0.8), shop(5, 0.6)])).toEqual([]);
  });
}

// task 175 (SNIPPETS 2026-12-22 "picture card"): a kind whose pictures passed the PC's probe (card data pk) gets the
// picture card in the top box: picture frame left (PC thumbnail route only), name, quiet lines, scores, Watch (filled)
// + Trailer from the results, 4 cast photos; a tap slides the other facts up. Not passed = today's card; no picture =
// the same card without the left part. FAILS before task 175 (no picture card).
test("page: task 175 picture card for a film whose kind passed the picture probe", async () => {
  const res = [
    { url: "https://en.wikipedia.org/wiki/Zorbel_(film)", title: "Zorbel (film) - Wikipedia", snippet: "Zorbel is a 2031 film about a small round counter." },
    { url: "https://www.netflix.com/title/81234567", title: "Watch Zorbel | Netflix Official Site", snippet: "Zorbel, the 2031 film, on Netflix." },
    { url: "https://www.youtube.com/watch?v=abc123", title: "Zorbel - Official Trailer", snippet: "The trailer for the film Zorbel." },
    { url: "https://films.example.com/zorbel", title: "Zorbel review", snippet: "Zorbel the film is a quiet wonder." },
  ];
  const pic = "/api/proxy/image?url=https%3A%2F%2Fimg.example.com%2Fp.jpg&sig=x";
  const cast = ["Ann Lee", "Bo Park", "Cy Moss", "Di Fox"].map((n, i) => ({ n, r: `Role ${i}`, p: i === 3 ? "" : `${pic}${i}` }));
  const kp = { qid: "Q999003", title: "Zorbel (film)", name: "Zorbel", type: "film", desc: "2031 film", extract: "Zorbel is a 2031 film.", photo: pic, p18: true, cast,
    facts: [{ k: "Ratings", v: "8.1 IMDb · 93% RT" }, { k: "Released", v: "Mar 1, 2031" }, { k: "Director", v: "Example Isles" }, { k: "Length", v: "2 hr 46 min" }], more: [{ k: "Starring", v: "Ann Lee" }] };
  const a = await run("zorbel", { res, engines: 40, bridge: { kp: { data: { kp: { ...kp, pk: ["film", "show"] } }, delay: 5 } } });
  expect(a.errors).toEqual([]);
  const c = a.document.querySelector("#at-a-glance > .ct-ans.ct-pc");
  expect(c).not.toBeNull();
  expect(c.dataset.kind).toBe("info");
  expect(c.classList.contains("ct-pc-tall")).toBe(true); // poster 2:3
  expect(c.querySelector(".ct-pc-pic img").getAttribute("src")).toBe(pic);
  expect(c.querySelector(".ct-pc-name").textContent).toBe("Zorbel");
  expect([...c.querySelectorAll(".ct-pc-line")].map((x) => x.textContent)).toEqual(["Film · 2031 · 2 hr 46 min", "Example Isles"]);
  expect([...c.querySelectorAll(".ct-pc-sc")].map((x) => x.textContent)).toEqual(["8.1IMDb", "93%RT"]);
  const bs = [...c.querySelectorAll(".ct-pc-btn")];
  expect(bs.map((x) => [x.textContent, x.getAttribute("href"), x.classList.contains("ct-pc-fill")])).toEqual([["Watch", "https://www.netflix.com/title/81234567", true], ["Trailer", "https://www.youtube.com/watch?v=abc123", false]]);
  expect([...c.querySelectorAll(".ct-pc-cn")].map((x) => x.textContent)).toEqual(["Ann Lee", "Bo Park", "Cy Moss", "Di Fox"]);
  expect(c.querySelectorAll(".ct-pc-face img").length).toBe(3); // no photo = the round frame alone
  c.querySelector(".ct-pc-line").dispatchEvent(new a.win.MouseEvent("click", { bubbles: true }));
  const sh = a.document.querySelector(".ct-pc-sheet");
  expect(sh && sh.textContent).toContain("Starring");
  expect(sh.textContent).not.toContain("Director"); // already on the card
  // the kind has not passed the probe: today's card
  const b = await run("zorbel", { res, engines: 40, bridge: { kp: { data: { kp }, delay: 5 } } });
  expect(b.document.querySelector("#at-a-glance .ct-pc")).toBeNull();
  expect(b.document.querySelector("#at-a-glance > .ct-ans .ct-info-n")?.textContent).toBe("Zorbel");
  // no picture: the same card without the left part
  const n = await run("zorbel", { res, engines: 40, bridge: { kp: { data: { kp: { ...kp, photo: "", pk: ["film"] } }, delay: 5 } } });
  const nc = n.document.querySelector("#at-a-glance > .ct-pc");
  expect(nc && nc.querySelector(".ct-pc-name").textContent).toBe("Zorbel");
  expect(nc.querySelector(".ct-pc-pic")).toBeNull();
});
