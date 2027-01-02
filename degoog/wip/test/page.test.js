// The built page script (core + script.js) on real recorded results, rendered with degoog 1.2.0's own result
// template (test/fixtures/result.html, degoog-org/degoog e006d50) into a DOM (happy-dom). Checks what the user sees
// once the observer pass ran: copies merged, 2 per site with "N more" folds, dates on the source line.
import { test, expect } from "bun:test";
import fs from "node:fs";
import { Window } from "happy-dom";
// task 141 (audit tests 9: ~10 s of this file was fixed sleeps): wait for the state the test needs, not a set time;
// gives up after `max` (longer than any old sleep), and the expect after it then fails as before. Waits that check
// something does NOT happen stay fixed sleeps.
const until = async (ok, max = 4000) => { const t0 = Date.now(); while (!ok() && Date.now() - t0 < max) await new Promise((r) => setTimeout(r, 10)); };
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
  if (opts.pre) opts.pre(win, document);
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
    // The News search (Top stories): opts.news = {delay}, answered with opts.news.results for this search
    if (/^\/api\/search\?.*type=news/.test(String(url))) {
      const nr = opts.news && opts.news.results && { results: opts.news.results };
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
      const ir = opts.images && opts.images.results && { results: opts.images.results };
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
    const a = (m && opts.bridge && opts.bridge[m[1]]) || (m && m[1] === "aiwg" && !(opts.bridge && "aiwg" in opts.bridge) ? { data: { g: 1 } } : null); // task 368: the gate says yes unless a test answers it
    if (!a) return new win.Response("{}", { status: 404 });
    await new Promise((r) => setTimeout(r, a.delay || 0));
    let bd = {}; try { bd = JSON.parse(new URLSearchParams(query.replace(/^!cleantitles bridge \w+ ?/, "")).get("__body") || "{}"); } catch {}
    // the server's cxSend (task 240): every card's data carries when it was read
    const stamp = (o) => (o && typeof o === "object" && !Array.isArray(o) && !o.at ? { ...o, at: Date.now() } : o);
    let dv = typeof a.data === "function" ? a.data(bd) : a.data;
    dv = m[1] === "kp" && dv && dv.kp ? { ...dv, kp: stamp(dv.kp) } : stamp(dv);
    const html = JSON.stringify(dv).replace(/&/g, "&amp;").replace(/</g, "&lt;");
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
  globalThis.__ctMISSW = win.__ctMISSW = new Map(opts.missw || []); // result -> what it lacks of the search (task 226)
  globalThis.__ctCHW = win.__ctCHW = new Map(opts.chw || []); // video address / thumbnail -> channel from the server (v164)
  globalThis.__ctIMGU = win.__ctIMGU = new Map((opts.res || []).filter((r) => r.thumbnail).map((r) => [r.thumbnail, r.url]));
  new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${CODE}\n}`)(scope);
  for (const k of Object.keys(opts.globals || {})) delete globalThis[k]; // read at load: never leaks into the next test
  const fire = (nodes) => { for (const m of mos) m.cb([{ type: "childList", addedNodes: nodes }], m); };
  const res = opts.res;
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

const aiKeyT = (u) => { try { const x = new URL(u); return (x.host.replace(/^www\./, "") + x.pathname.replace(/\/$/, "") + x.search).toLowerCase(); } catch { return u; } };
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
  expect([...row.querySelectorAll("a.ct-mean-a, span.ct-mean-a")].map((c) => [c.textContent, c.classList.contains("ct-mean-cur")])).toEqual([["general-purpose programming language", true], ["genus of reptiles", false], ["family of snakes", false]]);
  expect(new URL(row.querySelector("a").href, "https://degoog.local").searchParams.get("q")).toBe("python genus of reptiles");
  store["ct-mean"] = a.win.sessionStorage.getItem("ct-mean");
  // News tab, same search: the row is there too (same data, asked on that tab)
  const n = await run("python", { res, engines: 40, type: "news", bridge: { kp: { data: { kp: { alts } }, delay: 5 } } });
  expect(n.document.querySelectorAll("#results-main > .ct-mean").length).toBe(1);
  // after tapping "snakes" (v232 rule 1: the whole search switched): the same row, no "All", snakes marked, the first
  // pill back to the plain search; the Images tab of that search shows the same row
  const s2 = await run("python family of snakes", { res, session: store });
  const r2 = s2.document.querySelector("#results-main > .ct-mean");
  expect([...r2.querySelectorAll("a.ct-mean-a, span.ct-mean-a")].map((c) => [c.textContent, c.classList.contains("ct-mean-cur")])).toEqual([["general-purpose programming language", false], ["genus of reptiles", false], ["family of snakes", true]]);
  expect(new URL(r2.querySelector("a").href, "https://degoog.local").searchParams.get("q")).toBe("python");
  // a search with one meaning (task 370): the row is still there, with only its pill to type in
  const one = await run("python", { res, engines: 40, bridge: { kp: { data: { kp: { alts: alts.slice(0, 1) } }, delay: 5 } } });
  expect([...one.document.querySelectorAll(".ct-mean > *")].map((c) => c.className)).toEqual(["ct-mean-a ct-mean-in"]);
  expect(a.errors.concat(n.errors, s2.errors, one.errors)).toEqual([]);
});

test("page r1798833584466: the pills come in like results (rise + fade); the pill to type in is plain text with no animation", async () => {
  const alts = [{ label: "Python", desc: "general-purpose programming language" }, { label: "Python", desc: "genus of reptiles" }, { label: "Pythonidae", desc: "family of snakes" }];
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Python tutorial ${i}`, url: `https://site${i}.com/python-${i}`, snippet: "Learn the programming language step by step.", sources: ["bing"] }));
  const a = await run("python", { res, engines: 40, bridge: { kp: { data: { kp: { alts } }, delay: 5 } } });
  const row = a.document.querySelector("#results-main > .ct-mean");
  const pills = [...row.querySelectorAll(".ct-mean-a:not(.ct-mean-in)")];
  expect(pills.length).toBe(3);
  expect(pills.every((p) => p.classList.contains("ct-in"))).toBe(true);
  expect(pills.map((p) => p.style.getPropertyValue("--ct-d"))).toEqual(["20ms", "40ms", "60ms"]);
  expect(row.querySelector(".ct-mean-in").classList.contains("ct-in")).toBe(false);
  expect(row.querySelector(".ct-mean-in").placeholder).toBe("Add");
  expect(a.errors).toEqual([]);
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
  // degoog ignores taps for the first ~200 ms (no current search yet), then takes them: its own new history entry
  img.addEventListener("click", () => { taps++; if (Date.now() - t0 > 200 && !taken) { taken = true; win.history.pushState({ degoog: true, query: "kalimba", type: "images", page: 1 }, "", "?q=kalimba&type=images"); } });
  let taken = false;
  img.click();
  // task 344.5: the tapped tab is marked at once, not when degoog gets going
  expect(img.classList.contains("active") && !web.classList.contains("active")).toBe(true);
  await until(() => taken && taps >= 2);
  expect(img.classList.contains("active")).toBe(true);
  expect(taps).toBeGreaterThanOrEqual(2);
  const n = taps;
  await new Promise((r) => setTimeout(r, 600)); // > one 450 ms repeat
  expect(taps).toBe(n); // stopped once taken
});

// Task 344.5 (Alex 2026-12-30, SPEC.md "Meanings, and loading"): a pill, a tab and a filter change only what is under the
// pills; the tapped one is marked at once; never the old search's results or another search's row while waiting
test("page: task 344.5: a tapped pill switches in place: the row stays, the tapped pill is marked at once, only the area below loads", async () => {
  const alts = [{ label: "Python", desc: "general-purpose programming language" }, { label: "Python", desc: "genus of reptiles" }, { label: "Pythonidae", desc: "family of snakes" }];
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Python tutorial ${i}`, url: `https://site${i}.com/python-${i}`, snippet: "Learn the programming language step by step.", sources: ["bing"] }));
  const a = await run("python", { res, engines: 40, bridge: { kp: { data: { kp: { alts } }, delay: 5 } } });
  const { win, document } = a;
  const main = document.getElementById("results-main"), row = main.firstElementChild;
  expect(row.classList.contains("ct-mean")).toBe(true);
  const pops = []; win.addEventListener("popstate", (e) => pops.push(e.state)); // degoog's own search start listens here
  const seen = []; win.addEventListener("click", (e) => { seen.push(e.defaultPrevented); e.preventDefault(); });
  const pill = row.querySelector("a.ct-mean-a");
  expect(pill.textContent).toBe("genus of reptiles");
  pill.dispatchEvent(new win.MouseEvent("click", { bubbles: true, cancelable: true }));
  expect(seen).toEqual([true]); // no page load
  expect(pops).toEqual([{ degoog: true, query: "python genus of reptiles", type: "web", page: 1 }]);
  expect(new URL(win.location.href).searchParams.get("q")).toBe("python genus of reptiles");
  // the same frame: the row in its place, the tapped pill marked; under it the loading shapes, not the old results
  expect(main.firstElementChild).toBe(row);
  expect(pill.classList.contains("ct-mean-cur")).toBe(true);
  expect(row.querySelectorAll(".ct-mean-cur").length).toBe(1);
  expect(document.querySelector("#results-list .result-item")).toBe(null);
  expect(document.querySelector("#results-list .skeleton-results")).toBeTruthy();
  a.fire([...document.getElementById("results-list").children]); // the pass before the paint
  const r2 = main.firstElementChild;
  expect(r2.classList.contains("ct-mean")).toBe(true);
  expect([...r2.querySelectorAll("a.ct-mean-a, span.ct-mean-a")].map((c) => [c.textContent, c.classList.contains("ct-mean-cur")])).toEqual([["general-purpose programming language", false], ["genus of reptiles", true], ["family of snakes", false]]);
  // open in a new tab is still a plain link
  r2.querySelector("a.ct-mean-a").dispatchEvent(new win.MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true }));
  expect(seen).toEqual([true, false]);
  expect(pops.length).toBe(1);
  // a filter to other words (the Only line) goes the same way; the row of a search it doesn't belong to goes at once
  const only = document.createElement("a"); only.className = "ct-only"; only.href = "/search?q=kalimba+site%3Areddit.com";
  document.getElementById("results-list").append(only);
  only.dispatchEvent(new win.MouseEvent("click", { bubbles: true, cancelable: true }));
  expect(seen).toEqual([true, false, true]);
  expect(pops[1].query).toBe("kalimba site:reddit.com");
  a.fire([...document.getElementById("results-list").children]);
  expect(document.querySelectorAll(".ct-mean a, .ct-mean span").length).toBe(0); // task 370: only the pill to type in stays
  expect(a.errors).toEqual([]);
});
// Task 355: the every-control check (test/headless/controls.cjs) holds degoog's picture and video preview to the loading rule
// too: its stand-in panel is built from degoog's own template (test/fixtures/media-preview.html), which has every id this page
// script and the stand-in rely on, and the check opens the panel from a card
test("page: task 355: the controls check has degoog's preview panel to press", () => {
  const tpl = fs.readFileSync(new URL("./fixtures/media-preview.html", import.meta.url), "utf8");
  for (const id of ["media-preview-img", "media-preview-info", "media-preview-more", "media-preview-close", "media-preview-prev", "media-preview-next"]) expect(tpl).toContain(`id="${id}"`);
  const chk = fs.readFileSync(new URL("./headless/controls.cjs", import.meta.url), "utf8");
  expect(chk).toContain("test/fixtures/media-preview.html");
  expect(chk).toContain('<div id="media-preview-panel"></div>');
  expect(chk).toContain("pvOpen(i, sel)");
  expect(chk).toContain(".image-card,.video-card{cursor:pointer}");
});
// Task 344.6 (test/headless/controls.cjs presses every control): a tab, degoog's own search bar and every link of ours to
// another search (here the corrected words) show the same loading in the same task as the press, never the old results
test("page: task 344.6: a tab, the search bar and the corrected words all load the area below at once, in place", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Kalimba guide ${i}`, url: `https://site${i}.com/k-${i}`, snippet: "A thumb piano.", sources: ["bing"] }));
  const a = await run("kalimba", { res, engines: 40 });
  const { win, document } = a, list = document.getElementById("results-list");
  const fresh = () => { list.innerHTML = '<div class="result-item"><a class="result-title" href="https://x.com/">old</a></div>'; };
  const loading = () => [!!list.querySelector(".skeleton-results, .skeleton-image-grid"), !!list.querySelector(".result-item")];
  const bar = document.createElement("div"); bar.id = "results-tabs";
  bar.innerHTML = '<a class="results-tab active" data-type="web">Web</a><a class="results-tab" data-type="images">Images</a><a class="results-tab" data-type="news">News</a>';
  document.body.prepend(bar);
  // degoog takes the tab at once (its own history entry), so the repeat stops
  for (const t of bar.querySelectorAll(".results-tab")) t.addEventListener("click", () => win.history.pushState({ degoog: true, query: "kalimba", type: t.dataset.type, page: 1 }, "", `?q=kalimba&type=${t.dataset.type}`));
  fresh();
  bar.querySelectorAll(".results-tab")[2].click();
  expect(loading()).toEqual([true, false]); // the tab's loading, not the old results
  fresh();
  bar.querySelectorAll(".results-tab")[1].click();
  expect(!!list.querySelector(".skeleton-image-grid")).toBe(true); // the Images tab loads in its own shape
  // degoog's search bar: its button and Enter
  const hdr = document.createElement("div");
  hdr.innerHTML = '<input id="results-search-input" value="kalimba tabs"><button id="results-search-btn">Go</button>';
  document.body.prepend(hdr);
  fresh();
  document.getElementById("results-search-btn").click();
  expect(loading()).toEqual([true, false]);
  fresh();
  document.getElementById("results-search-input").dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  expect(loading()).toEqual([true, false]);
  // "Showing results for <the corrected words>": in place, like a pill; Search instead (ct_keep) stays a page load
  fresh();
  const pops = []; win.addEventListener("popstate", (e) => pops.push(e.state));
  const seen = []; win.addEventListener("click", (e) => { seen.push(e.defaultPrevented); e.preventDefault(); });
  const fix = document.createElement("div"); fix.id = "ct-fix";
  fix.innerHTML = '<a href="/search?q=kalimba+notes">kalimba notes</a> <a class="ct-fix-k" href="/search?q=kalimba&ct_keep=1">kalimba</a>';
  document.getElementById("results-main").prepend(fix);
  fix.firstElementChild.dispatchEvent(new win.MouseEvent("click", { bubbles: true, cancelable: true }));
  expect(seen).toEqual([true]);
  expect(pops.map((x) => x.query)).toEqual(["kalimba notes"]);
  expect(loading()).toEqual([true, false]);
  fix.lastElementChild.dispatchEvent(new win.MouseEvent("click", { bubbles: true, cancelable: true }));
  expect(seen).toEqual([true, false]);
  expect(a.errors).toEqual([]);
});
test("page: task 344.5: a reload of a pill's search draws the kept row before the first results", async () => {
  const alts = [{ label: "Python", desc: "general-purpose programming language" }, { label: "Python", desc: "genus of reptiles" }];
  const res = [{ title: "Python", url: "https://example.com/p", snippet: "A snake.", sources: ["bing"] }];
  const first = await run("python", { res, engines: 40, bridge: { kp: { data: { kp: { alts } }, delay: 5 } } });
  const session = { "ct-mean": first.win.sessionStorage.getItem("ct-mean") };
  // the page as it starts: degoog's loading shapes, no results yet
  const s = await run("python genus of reptiles", { res: [], session });
  const sk = s.document.createElement("div"); sk.className = "skeleton-results";
  s.document.getElementById("results-list").append(sk);
  s.fire([sk]);
  const row = s.document.getElementById("results-main").firstElementChild;
  expect(row.classList.contains("ct-mean")).toBe(true);
  expect(row.querySelector(".ct-mean-cur").textContent).toBe("genus of reptiles");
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
  expect(s.querySelectorAll(".ct-fi").length).toBe(2);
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

// Task 244 (Alex 2026-12-24, found/234.md section 1): the shaped AI answers (steps list, compare table, timeline, bar
// chart) are cut: unchecked cells, a wrong shape picked, the prompt's "Option A" copied. A how-to or X-vs-Y search gets
// the plain checked AI answer (a how-to keeps its numbered steps there), even when the needs call still sends a shape group.
test("task 244: a how-to and an X-vs-Y search get the checked AI answer, never a shaped one", async () => {
  const oldS = { steps: 0.05, compare: 0.05, timeline: 0.05, chart: 0.05, plain: 0.05 };
  const cases = [
    ["how to tie a tie", "How to tie a tie step by step guide", "Drape the tie, cross the wide end over, loop it up and through, pull tight.", { ...oldS, steps: 0.8 },
      "Here is how:\n1. Drape the tie around your neck.\n2. Cross the wide end over.\n3. Pull it tight.", "steps", { k: "steps", steps: ["Drape the tie", "Cross the wide end over", "Pull tight"], src: [0] }],
    ["ollama vs llama.cpp", "Ollama vs llama.cpp compared", "Ollama wraps llama.cpp with a model library; llama.cpp is the engine itself.", { ...oldS, compare: 0.8 },
      "Ollama is a wrapper around llama.cpp that adds a model library. llama.cpp is the engine itself.", null, { k: "compare", cols: ["Option A", "Option B"], rows: [["Speed", "fast", "faster"], ["Setup", "easy", "manual"]], src: [0] }],
  ];
  for (const [q, title, snippet, s, t, size, shaped] of cases) {
    const res = Array.from({ length: 6 }, (_, i) => ({ title: `${title} ${i + 1}`, url: `https://s${i}.example.com/page-${i}`, snippet }));
    const needs = { n: { f: { video: 0.2, image: 0.1, text: 0.7 }, n: { doing: 0.9, knowing: 0.3 }, b: { forums: 0, news: 0, papers: 0, info: 0, answer: 0.1, web: 0.5 }, s, ms: 5, cut: 9 } };
    const calls = [], store = { "ct-sites-auto": JSON.stringify({ auto: [], seo: false, ai: { on: true } }) }; // the AI spot switched on
    const a = await run(q, { res, calls, store, engines: 40, bridge: { needs: { data: needs, delay: 5 }, shape: { data: { a: shaped }, delay: 5 }, aiw: { data: { t, d: 1, x: 0, s: size || "medium" }, delay: 5 } } });
    await new Promise((r) => setTimeout(r, 40));
    expect(a.errors).toEqual([]);
    const g = a.document.querySelector("#at-a-glance");
    expect(calls.some((c) => c.route === "shape")).toBe(false);
    expect(g.querySelector(".ct-shaped, .ct-shape, .ct-sh, table")).toBe(null);
    expect(g.textContent).not.toContain("Option A");
    const box = g.querySelector(".ct-aiw");
    expect(box).not.toBe(null); // the checked answer (/aiw: every sentence checked against the results)
    expect(box.querySelector(".ct-aiw-text").textContent).toContain(q.startsWith("how") ? "Cross the wide end over." : "engine itself");
    if (size) {
      expect(box.dataset.size).toBe(size);
      expect([...box.querySelectorAll(".ct-aiw-ol > li")].map((l) => l.textContent)).toEqual(["Drape the tie around your neck.", "Cross the wide end over.", "Pull it tight."]);
    }
  }
});

// v188's glance formats test was removed in v282 (task 42): a search with no card now gets the streamed AI answer at
// once (SPEC.md When it shows), the page no longer asks /glance for its top box (model-filled cards: 1 in the v278 sample).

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
  expect(css).toMatch(/@media \(max-width: 767px\) and \(pointer: coarse\) \{ html:root \{ --ct-desc-lines: 3;/); // task 359: with the phone type sizes
  const fixed = [...css.matchAll(/(\.result-snippet|\.ct-fs)[^{}]*\{[^{}]*-webkit-line-clamp:\s*(\d+)/g)].filter((m) => m[2] !== "1"); // 1 = folded copies (ct-sub), one line on purpose
  expect(fixed.map((m) => m[0].slice(0, 80))).toEqual([]);
  const phone = [...css.matchAll(/font-size: var\(--ct-b\)[^;]*; line-height: (var\(--ct-desc-lh-phone\))/g)].map((m) => m[1].trim());
  expect(phone.length).toBeGreaterThanOrEqual(1); // task 142/359: dead copies (a later rule of the selector set it) are gone
  expect(css).toMatch(/\n\.ct-fs \{ line-height: var\(--ct-desc-lh-phone\) !important; \}/); // .ct-fs: size from the body role rule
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

// Task 226 (task 159's exam: "LM317T pinout" showed LM337 and LM350 pages in Google's order, scored 0.99): a result
// the server found lacking what the search insists on (ctMiss) folds, and the row says what it lacks. Made-up results.
test("a result lacking the searched part code folds, and the folded row says so", async () => {
  const on = (i) => ({ title: `LM317T pinout ${i}`, url: `https://parts${i}.example/lm317t`, snippet: `LM317T regulator pins ${i}.`, engines: ["a"] });
  const off = (i) => ({ title: `LM337 pinout ${i}`, url: `https://other${i}.example/lm337`, snippet: `Negative regulator pinout ${i}.`, engines: ["a"] });
  const res = [on(0), off(1), on(2), on(3), off(4), on(5)];
  const aiw = res.map((r) => [r.url.replace(/^https:\/\//, ""), { p: 0.99, best: null }]);
  const missw = res.filter((r) => r.url.includes("lm337")).map((r) => [r.url.replace(/^https:\/\//, ""), "without LM317T"]);
  const { visible, document } = await run("LM317T pinout", { globals: { CT_UF_MS: 60 }, res, aiw, missw });
  expect(visible.map((e) => e.querySelector("a.result-title").textContent)).toEqual(["LM317T pinout 0", "LM317T pinout 2", "LM317T pinout 3", "LM317T pinout 5"]);
  await until(() => document.querySelector(".ct-fold-end"));
  expect(document.querySelector(".ct-fold-end").textContent).toContain("2 folded · without LM317T");
  // a mark for what another search insisted on folds nothing here
  const r2 = await run("lm317 regulator", { globals: { CT_UF_MS: 60 }, res, aiw, missw });
  expect(r2.visible.length).toBe(6);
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
// v199 (SPEC.md Results and folding): while endless scroll can still load more (its "more" line is there) the row never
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
  expect(box.querySelectorAll(".ct-fi").length).toBe(2);
  expect([...document.querySelectorAll(".ct-fold")].map((e) => e.textContent).join(" ")).toContain("more from");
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
// Task 360: results that land before the page's own People-also-ask answer still get the box: the questions came WITH
// the results (server/12 qsWith -> inline.js __ctQSW), so the pass that draws the results has them
test("task 360: People also ask carried by the results is drawn although the page's own ask is still out", async () => {
  const qs = { q: ["How long is the Brookvale bridge?", "Who built the Brookvale bridge?", "When did the Brookvale bridge open?"], s: [0.9, 0.85, 0.8] };
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Brookvale bridge facts ${i}`, url: `https://site${i}.com/brookvale-bridge`, snippet: "The Brookvale bridge is long.", engines: ["a"] }));
  const aiw = res.map((r, i) => [r.url.replace(/^https:\/\//, ""), { p: 0.9 - i * 0.1, best: null }]);
  const go = (w) => run("brookvale bridge", { res, aiw, engines: 40, globals: { __ctQSW: w }, bridge: { qs: { data: qs, delay: 3000 }, needs: { data: { n: { f: { video: 0, image: 0, text: 1 }, b: { web: 1, questions: 0.7 } } } } } });
  try {
    expect((await go(new Map([["brookvale bridge", qs]]))).document.querySelectorAll("#ct-qa details").length).toBe(3);
    expect((await go(new Map())).document.getElementById("ct-qa")).toBe(null); // nothing carried: dropped, as before
  } finally { delete globalThis.__ctQSW; }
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
test("page: product card data is cut (task 241): the AI keeps the top spot, a repo card still shows when it names the search", async () => {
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
  // task 241: product cards are cut (useful on 2/8 of the exam's rows): the AI answer keeps the box, never the store's quoted sentence
  expect(document.querySelector("#at-a-glance .ct-ans")?.dataset.kind).toBe("nosnip");
  expect(document.querySelector("#at-a-glance .ct-ans")?.textContent || "").not.toContain("controlled performance");
  expect(document.querySelector(".ct-gl-prod")).toBeNull();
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

// Task 257 (Alex 2026-12-26: "if the big one not available then just say on degoog it aint avialble"): while a game
// runs (/aiw g: 1) the box says so in one plain line in its own place: no Load again, no spinner, no retries
test("page: the AI box says the AI is off while a game runs, with nothing to tap", async () => {
  const res = [1, 2, 3, 4].map((i) => ({ url: `https://s${i}.example.org/q`, title: `Quillmoss guide ${i}`, snippet: "Quillmoss is a garden plant." }));
  const store = { "ct-sites-auto": JSON.stringify({ auto: [], seo: false, ai: { on: true } }) };
  const calls = [];
  const r = await run("quillmoss", { res, store, calls, bridge: { aiw: { data: { t: "", d: 1, x: 1, g: 1 }, delay: 5 } } });
  const g = r.document.getElementById("at-a-glance");
  await until(() => g.querySelector(".ct-aiw-game"));
  const tx = g.querySelector(".ct-aiw-text");
  expect(tx.textContent).toBe("AI is off while a game is running. It comes back when you close it.");
  expect(g.querySelector(".ct-aiw-again")).toBeNull();
  expect(g.querySelector(".ct-ai-line")).toBeNull();
  expect(g.querySelector(".ct-aiw-failed")).toBeNull();
  const n = calls.filter((c) => c.route === "aiw").length;
  await new Promise((x) => setTimeout(x, 300));
  expect(calls.filter((c) => c.route === "aiw").length).toBe(n); // no retries
  r.win.close();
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

// Task 49 (SPEC.md AI answer): the snippet slot never loads forever. v282: the AI answer's long poll hangs =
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

// task 287: the card about the thing never hides the thing's own article: the article keeps the engines' place (fold, never hide)
test("page: a Wikipedia article about the search keeps its place under its own card", async () => {
  const res = [
    { url: "https://games.example.com/quillet", title: "Quillet rules", snippet: "The quillet is a flat wooden token used in old harbour games. Players slide it." },
    { url: "https://en.wikipedia.org/wiki/Quillet", title: "Quillet - Wikipedia", snippet: "A quillet is a flat wooden token used in old harbour games." },
    { url: "https://shop.example.com/quillet", title: "Buy quillet sets", snippet: "Quillet sets in stock." },
  ];
  const kp = { qid: "Q999287", title: "Quillet", name: "Quillet", type: "game", desc: "flat wooden token used in harbour games", extract: "A quillet is a flat wooden token.", facts: [{ k: "Made by", v: "Example Isles" }, { k: "Released", v: "1890" }, { k: "Players", v: "2" }, { k: "Platforms", v: "Board" }] };
  const a = await run("quillet", { res, engines: 40, bridge: { kp: { data: { kp }, delay: 5 } } });
  expect(a.errors).toEqual([]);
  expect(a.document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]')).not.toBeNull(); // the card shows
  const rows = [...a.document.querySelectorAll("#results-list > .result-item")];
  const w = rows.findIndex((r) => (r.querySelector("a.result-title")?.href || "").includes("wikipedia.org"));
  expect(w).toBe(1); // the engines' place
  expect(rows[w].dataset.ctKp).toBeUndefined();
  expect(rows[w].style.display).not.toBe("none");
  expect(fs.readFileSync(`${import.meta.dir}/../files/custom.css`, "utf8")).not.toContain("[data-ct-kp]");
});

// v172 ⚑: one fixed-size box on top. Wikipedia's card for the search is that box (not a snippet on top and a card
// under it), with ✦ AI in it; a song's lyrics search gets the song's card there too
test("page: the Wikipedia card is the top box, not a second box under a snippet; lyrics searches get the AI (task 241: song cut)", async () => {
  const res = [
    { url: "https://en.wikipedia.org/wiki/Zorbel", title: "Zorbel - Wikipedia", snippet: "A zorbel is a small round counter used in old board games." },
    { url: "https://games.example.com/zorbel", title: "Zorbel rules", snippet: "The zorbel is a small round counter used in old board games. Players move it clockwise." },
    { url: "https://shop.example.com/zorbel", title: "Buy zorbel sets", snippet: "Zorbel sets in stock." },
  ];
  const kp = { qid: "Q999001", title: "Zorbel", name: "Zorbel", type: "game", desc: "small round counter used in board games", extract: "A zorbel is a small round counter. It was used in old board games.", facts: [{ k: "Made by", v: "Example Isles" }, { k: "Released", v: "1890" }, { k: "Platforms", v: "Tabletop" }] };
  // v234 (Round 2 rule 10): the same card with a cut kind (animal / "other": no type) is no card at all
  const cut = await run("zorbel", { res, engines: 40, bridge: { kp: { data: { kp: { ...kp, type: "" } }, delay: 5 } } });
  expect(cut.document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]')).toBeNull();
  const a = await run("zorbel", { res, engines: 40, bridge: { kp: { data: { kp }, delay: 5 } } });
  expect(a.errors).toEqual([]);
  const top = a.document.querySelectorAll("#at-a-glance > .ct-ans");
  expect(top.length).toBe(1);
  expect(top[0].dataset.kind).toBe("info");
  expect(top[0].querySelector(".ct-pc-name")?.textContent).toBe("Zorbel"); // task 221: the one facts look
  expect(top[0].querySelector(".ct-ans-l")).toBeNull(); // no source line
  expect(top[0].querySelector(".ct-snip-ai")).toBeNull(); // task 220: no switch, the follow-up field instead
  expect(top[0].querySelector(".ct-fa .ct-aiw-ask")).not.toBeNull();
  expect(a.document.querySelector("#results-list > .ct-kp")).toBeNull();
  // lyrics: no Wikipedia page among lyrics sites, but the song by that name is the card
  const lres = [
    { url: "https://lyrics.example.com/zorbel-waltz", title: "Example Band - Zorbel Waltz Lyrics", snippet: "Zorbel Waltz lyrics: round and round we go." },
    { url: "https://words.example.org/zorbel-waltz", title: "Zorbel Waltz lyrics", snippet: "Full lyrics of Zorbel Waltz by Example Band." },
    { url: "https://forum.example.net/t/zorbel-waltz", title: "What is Zorbel Waltz about?", snippet: "Thread about the song." },
  ];
  const song = { qid: "Q999002", title: "Zorbel Waltz", name: "Zorbel Waltz", type: "song", desc: "2009 single by Example Band", extract: "Zorbel Waltz is a song by Example Band.", facts: [{ k: "Artist", v: "Example Band" }, { k: "Released", v: "2009" }, { k: "Length", v: "3:41" }] };
  const calls = [];
  const b = await run("zorbel waltz lyrics", { res: lres, engines: 40, calls, bridge: { kp: { data: { kp: song }, delay: 5 } } });
  expect(calls.find((x) => x.route === "kp")?.params.get("q")).toBe("zorbel waltz");
  const sb = b.document.querySelector("#at-a-glance > .ct-ans");
  expect(sb?.dataset.kind).toBe("nosnip"); // task 241: song cards are cut: the AI answers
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

// v229 (SPEC.md; Alex twice: "not finding them too helpful"): no Related searches row at all, whatever the worth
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

// v296 (task 72, SPEC.md The card, spare lines): whole lines the card leaves empty show the next
// facts WITH their answers (server KP_SPARE, same item data), only values a shown result says, never a question; the
// field the search or People also ask asks goes first; a tapped fact lights up its result. Fails on v295 (questions).
test("task 72: spare card lines = facts with answers a result says, no question lines", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Golden Gate Bridge visitor guide ${i + 1}`, url: `https://g${i}.example.com/ggb-${i}`, snippet: i === 1 ? "The main span is 1,280 m long and opened in 1937. Engineer Joseph Strauss led the build." : `Visiting the Golden Gate Bridge, a suspension bridge: tip ${i + 1}: ${["parking", "walking", "views", "", "fog", "tolls"][i]} near the bridge, run by the Golden Gate Bridge District.` }));
  res.unshift({ title: "Golden Gate Bridge - Wikipedia", url: "https://en.wikipedia.org/wiki/Golden_Gate_Bridge", snippet: "The Golden Gate Bridge is a suspension bridge spanning the Golden Gate." });
  const kp = { qid: "Q44440", title: "Golden Gate Bridge", name: "Golden Gate Bridge", type: "structure", desc: "suspension bridge", extract: "", facts: [{ k: "Location", v: "San Francisco" }, { k: "Height", v: "1,280 m" }, { k: "Opened", v: "1937" }],
    // Built by: a result says it; Owned by: no result says it (dropped, never asked); Height: already a card row
    more: [{ k: "Built by", v: "Joseph Strauss" }, { k: "Height", v: "227 m" }] };
  const qs = { q: ["who built the golden gate bridge", "when was the golden gate bridge built"], s: [0.9, 0.8] };
  const r = await run("golden gate bridge", { res, engines: 40, bridge: { kp: { data: { kp }, delay: 5 }, qs: { data: qs, delay: 250 } } });
  await new Promise((x) => setTimeout(x, 25));
  const card = r.document.querySelector("#at-a-glance > .ct-ans");
  await new Promise((x) => setTimeout(x, 300)); // People also ask arriving changes nothing
  expect(card.querySelectorAll(".ct-tb-q, .ct-tb-qs").length).toBe(0);
  // task 221: the kind's rows, then its spare facts until 4, in the kind's order whatever People also ask asks
  expect([...card.querySelectorAll(".ct-fc-f")].map((x) => x.title)).toEqual(["Location: San Francisco", "Height: 1,280 m", "Opened: 1937", "Built by: Joseph Strauss"]); // task 240: 3+ facts
  const sp = [...card.querySelectorAll(".ct-fc-f")].slice(3);
  sp[0].click();
  const lit = [...r.document.querySelectorAll("#results-list .result-item.ct-lit")];
  expect(lit.length).toBe(1);
  expect(lit[0].textContent).toContain("Joseph Strauss");
  expect(r.errors).toEqual([]);
});
// task 41 (Round 2 rule 13): a product fact that knows its source pages lights exactly those results, even when
// their text doesn't carry the value (the price is in the shop page's JSON-LD, not its snippet)
test("task 41 / task 241: a product search gets no product facts box (cut, the AI answers)", async () => {
  const res = [
    { url: "https://forum.example.org/t/zx40", title: "Acme ZX40 thoughts", snippet: "Thinking about the Acme ZX40 for small gigs." },
    { url: "https://shop.example.com/acme-zx40", title: "Acme ZX40 Powered Speaker", snippet: "Free delivery on the Acme ZX40." },
    { url: "https://store2.example.net/zx40", title: "ZX40 by Acme", snippet: "In stock now." },
  ];
  const v = { name: "ZX40 Powered Speaker", brand: "Acme", img: "", url: "https://shop.example.com/acme-zx40", price: { lo: 329, hi: 349, cur: "USD" }, rating: null, specs: [["Power", "700 W"], ["Woofer", "10 in"]], rel: "", from: ["shop.example.com", "store2.example.net"],
    u: { Price: ["https://shop.example.com/acme-zx40", "https://store2.example.net/zx40/"], Power: ["https://store2.example.net/zx40"] } };
  const { document, errors } = await run("acme zx40", { res, prw: [["acme zx40", { n: "acme zx40", v, src: null }]] });
  expect(document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]')).toBeNull();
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
  const tabSee = new Function("document", "requestAnimationFrame", `${src}; return tabSee;`)({ getElementById: () => row }, (f) => f()); // task 358: measured in the next frame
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
  expect(css).toMatch(/@container ct-img \(width <= 520px\) \{ :is\(\.image-grid, \.skeleton-image-grid\) \{ --ct-cols: 2; \}/); // task 304: the grid's CSS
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

// task 333: timer, stopwatch, countdown and metronome: the chance card's look, run on the page, no AI, same size throughout
test("timers card: timer counts down and ends, stopwatch runs and resets, countdown ticks, metronome tempo; no AI", async () => {
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Timer page ${i}`, url: `https://timer${i}.com/p`, snippet: "x", engines: ["a"] }));
  const card = (d) => d.querySelector("#at-a-glance > .ct-ans[data-kind=timer]");
  const { document } = await run("timer 2 seconds", { res, engines: 5 });
  await until(() => card(document));
  const t = card(document), val = () => t.querySelector(".ct-ch-v").textContent, line = () => t.querySelector(".ct-wx-src").textContent; // task 349: the state is in the corner
  expect(document.querySelector("#at-a-glance .ct-ai")).toBe(null);
  expect(t.querySelector(".ct-ans-l").textContent).toBe("Timer");
  expect(t.querySelector(".ct-ch-d")).toBe(null); // no line under the clock
  expect([val(), line(), t.querySelector(".ct-tm-go").textContent]).toEqual(["0:02", "", "Start"]);
  const kids = t.children.length;
  t.querySelector(".ct-tm-go").click();
  expect(t.querySelector(".ct-tm-go").textContent).toBe("Pause");
  expect(line()).toMatch(/^Ends at /);
  await until(() => line() === "Time's up", 4000);
  expect([val(), line(), t.querySelector(".ct-tm-go").textContent]).toEqual(["0:00", "Time's up", "Start"]);
  t.querySelector(".ct-tm-re").click();
  expect([val(), line()]).toEqual(["0:02", ""]);
  expect(t.children.length).toBe(kids);
  const w = await run("stopwatch", { res, engines: 5 });
  await until(() => card(w.document));
  const sw = card(w.document), sv = () => sw.querySelector(".ct-ch-v").textContent;
  expect(sv()).toBe("0:00.0");
  sw.querySelector(".ct-tm-go").click();
  await until(() => sv() >= "0:00.3");
  sw.querySelector(".ct-tm-go").click();
  const held = sv();
  expect(held >= "0:00.3").toBe(true);
  await new Promise((r) => setTimeout(r, 150));
  expect(sv()).toBe(held);
  expect(sw.querySelector(".ct-tm-go").textContent).toBe("Resume");
  sw.querySelector(".ct-tm-re").click();
  expect(sv()).toBe("0:00.0");
  const c = await run("countdown to jan 1", { res, engines: 5 });
  await until(() => card(c.document));
  const cd = card(c.document);
  expect(cd.querySelector(".ct-ans-l").textContent).toBe("Countdown to January 1");
  expect(cd.querySelector(".ct-tm-go")).toBe(null);
  const first = cd.querySelector(".ct-ch-v").textContent;
  expect(first).toMatch(/^(?:\d[\d,]* days? )?\d{1,2}:\d{2}:\d{2}$/);
  await until(() => cd.querySelector(".ct-ch-v").textContent !== first, 2500);
  expect(cd.querySelector(".ct-ch-v").textContent).not.toBe(first);
  expect(cd.querySelector(".ct-ch-d").textContent).toMatch(/^[A-Z][a-z]+day · 12:00 AM your time$/); // task 349: the head already says January 1
  const m = await run("metronome 120", { res, engines: 5 });
  await until(() => card(m.document));
  const mt = card(m.document);
  expect(mt.querySelector(".ct-ch-v").textContent).toBe("120 BPM");
  mt.querySelector(".ct-tm-up").click(); mt.querySelector(".ct-tm-up").click(); mt.querySelector(".ct-tm-dn").click();
  expect(mt.querySelector(".ct-ch-v").textContent).toBe("121 BPM");
  mt.querySelector(".ct-tm-go").click();
  expect(mt.querySelector(".ct-tm-go").textContent).toBe("Stop");
  mt.querySelector(".ct-tm-go").click();
  expect(mt.querySelector(".ct-tm-go").textContent).toBe("Start");
  // an ordinary search gets no timer card
  const o = await run("kitchen timer", { res, engines: 5 });
  await new Promise((r) => setTimeout(r, 40));
  expect(card(o.document)).toBe(null);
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
  expect([...c.querySelectorAll(".ct-stk-k")].map((k) => k.textContent)).toEqual(["Open", "High", "Low", "Volume", "52-wk range"]); // task 349: on 1D the chart says Prev close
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
    ["The *Acme* show is a **fun** series. - It has real people. - It airs weekly. - It is free.", (b) => { expect([...b.querySelectorAll(".ct-aiw-ul > li")].map((l) => l.textContent)).toEqual(["It has real people.", "It airs weekly.", "It is free."]); expect(b.textContent).not.toMatch(/\*/); }],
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

test("task 309: a follow-up's checked table draws in the compare rows, a failed cell says not found", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Zorblax Z5 vs Quibble Q2 ${i + 1}`, url: `https://zq${i}.example.com/vs-${i}`, snippet: "The Zorblax Z5 weighs 187 g and costs $649." }));
  const needs = { n: { f: { video: 0, image: 0, text: 1 }, n: {}, b: { forums: 0, news: 0, papers: 0, info: 0, answer: 0.1, web: 0.5 }, ms: 5, cut: 9 } };
  const tb = { c: ["Zorblax Z5", "Quibble Q2"], r: [["price", ["$649", null]], ["weight", ["187 g", "172 g"]]] };
  const aiw = { data: (b) => (b.f ? { t: "price: Zorblax Z5 $649; Quibble Q2 not found.", d: 1, x: 0, s: "medium", tb } : { t: "They are phones.", d: 1, x: 0, s: "medium" }), delay: 5 };
  const a = await run("zorblax z5 vs quibble q2", { res, engines: 40, bridge: { needs: { data: needs, delay: 5 }, aiw } });
  await new Promise((x) => setTimeout(x, 30));
  const w = a.document.querySelector("#at-a-glance .ct-aiw"), inp = w.querySelector(".ct-aiw-in");
  inp.value = "compare the price and weight of the Zorblax Z5 and Quibble Q2";
  w.querySelector(".ct-aiw-ask").dispatchEvent(new a.win.Event("submit", { bubbles: true, cancelable: true }));
  await new Promise((x) => setTimeout(x, 60));
  expect(a.errors).toEqual([]);
  const g = w.querySelector(".ct-aiw-turn .ct-aiw-tb.ct-cmp");
  expect(g).not.toBe(null);
  const rows = [...g.children].map((r) => [...r.children].map((c) => c.textContent));
  expect(rows).toEqual([["Zorblax Z5", "", "Quibble Q2"], ["$649", "price", "not found"], ["187 g", "weight", "172 g"]]);
  expect(g.querySelectorAll(".ct-aiw-nf").length).toBe(1);
  expect(w.querySelector(".ct-aiw-turn").textContent).not.toContain("Quibble Q2 not found."); // the table, not its text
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
  // Task 288 ⚑: a two-word name: a page on someone else who shares only the first name, scored low, folds (fold, never
  // hide); the same page scored as about it stays, and so does a low page naming both words. Made-up names.
  const own = (i, p) => [`Orvin Kestrel essay ${i}`, `Orvin Kestrel writes about sailing, part ${i}.`, p];
  const saint = (p) => ["St. Orvin the Elder - Biography", "Orvin the Elder was an early monk of the valley.", p];
  test("page task 288: a page sharing one word of a two-word name the results write together folds when low", async () => {
    const rows = [own(1, 0.95), saint(0.004), own(2, 0.9), own(3, 0.002), own(4, 0.8), own(5, 0.7)];
    expect(await go("orvin kestrel", rows)).toEqual([1]);
    expect(await go("orvin kestrel", rows.map((r, i) => (i === 1 ? saint(0.5) : r)))).toEqual([]); // the AI says it is about it: stays
    // the two words apart in the search ("orvin and kestrel" pages) or rarely together in the results: no name, all stay
    const apart = [own(1, 0.95), saint(0.004), ...[2, 3, 4, 5].map((i) => [`Kestrel nests ${i}`, `Where kestrel birds nest near orvin hills, ${i}.`, 0.8])];
    expect(await go("orvin kestrel", apart)).toEqual([]);
  });
  // Task 295: a first batch of only 3 results still knows the name (2 of 3 write it together): the low page on someone
  // else folds; the same batch with the AI's yes keeps all; the two right rows never move
  test("page task 295: a first batch of 3 results knows the two-word name and folds the off-topic person", async () => {
    const rows = [own(1, 0.95), saint(0.004), own(2, 0.9)];
    expect(await go("orvin kestrel", rows)).toEqual([1]);
    expect(await go("orvin kestrel", [own(1, 0.95), saint(0.5), own(2, 0.9)])).toEqual([]);
  });
}

// task 175 (SPEC.md The picture card): a kind whose pictures passed the PC's probe (card data pk) gets the
// picture card in the top box: picture frame left (PC thumbnail route only), name, quiet lines, scores, Watch (filled)
// + Trailer from the results, 4 cast photos; a tap slides the other facts up. Not passed = today's card; no picture =
// the same card without the left part. FAILS before task 175 (no picture card).
test("page: task 175 / task 241: the picture card is cut: a film whose kind passed the picture probe gets the facts card", async () => {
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
  expect(a.document.querySelector("#at-a-glance .ct-pc")).toBeNull(); // task 241: picture cut (its one wrong show: "godfather cocktail")
  expect(a.document.querySelector("#at-a-glance > .ct-ans .ct-info-n")?.textContent).toBe("Zorbel");
  // the kind has not passed the probe: today's card
  const b = await run("zorbel", { res, engines: 40, bridge: { kp: { data: { kp }, delay: 5 } } });
  expect(b.document.querySelector("#at-a-glance .ct-pc")).toBeNull();
  expect(b.document.querySelector("#at-a-glance > .ct-ans .ct-info-n")?.textContent).toBe("Zorbel");
});

// Task 220 (Alex 2026-12-23, "yes i love d"; SPEC.md The card, The AI answer): every facts box ends in "Ask a follow-up";
// nothing is asked until you ask, the question and its answer land under the facts (which stay), and a search with no
// card gets the AI box with its "✦ AI answer" heading already there while it loads. FAILS before task 220 (✦ AI switch).
test("page: task 220 facts box asks under the facts; the AI box says it is AI while it loads", async () => {
  const res = [
    { url: "https://en.wikipedia.org/wiki/Zorbel", title: "Zorbel - Wikipedia", snippet: "A zorbel is a small round counter used in old board games." },
    { url: "https://games.example.com/zorbel", title: "Zorbel rules", snippet: "The zorbel is a small round counter used in old board games. Players move it clockwise." },
    { url: "https://shop.example.com/zorbel", title: "Buy zorbel sets", snippet: "Zorbel sets in stock." },
  ];
  const kp = { qid: "Q999001", title: "Zorbel", name: "Zorbel", type: "game", desc: "small round counter used in board games", extract: "A zorbel is a small round counter. It was used in old board games.", facts: [{ k: "Made by", v: "Example Isles" }, { k: "Released", v: "1890" }, { k: "Platforms", v: "Tabletop" }] };
  for (const pk of [undefined, ["game"]]) { // the text card, then the picture card
    const calls = [];
    const a = await run("zorbel", { res, calls, engines: 40, bridge: { kp: { data: { kp: { ...kp, ...(pk ? { pk, p18: true, photo: "/api/proxy/image?url=x&sig=y" } : {}) } }, delay: 5 }, aiw: { data: { t: "It moves clockwise, one space a turn.", d: 1, x: 0 }, delay: 5 } } });
    expect(a.errors).toEqual([]);
    const box = a.document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]');
    expect(box).not.toBeNull();
    expect(!!box.querySelector(".ct-pc-pic")).toBe(false); // task 241: the picture card is cut; the same look either way
    expect(box.querySelector(".ct-snip-ai, .ct-gl-ask")).toBeNull(); // no switch of any kind
    const fa = box.querySelector(".ct-fa");
    expect(fa && fa.querySelector(".ct-aiw-in").placeholder).toBe("Ask a follow-up");
    expect(fa.previousElementSibling).not.toBeNull(); // under the facts
    const facts = [...box.children].filter((x) => x !== fa);
    const before = facts.map((x) => x.outerHTML).join("");
    await new Promise((r) => setTimeout(r, 30));
    const fuAsk = () => calls.find((c) => c.route === "askai" || (c.route === "aiw" && JSON.parse(c.params.get("__body")).f));
    expect(fuAsk()).toBeUndefined(); // no AI text until something is asked
    expect(box.classList.contains("ct-aiw-on")).toBe(false);
    expect(a.document.querySelector("#at-a-glance .ct-aiw")).toBeNull();
    fa.querySelector(".ct-aiw-in").value = "how does it move";
    fa.querySelector(".ct-aiw-ask").dispatchEvent(new a.win.Event("submit", { bubbles: true, cancelable: true }));
    const turn = fa.querySelector(".ct-fa-log > .ct-fa-turn");
    expect(turn && turn.querySelector(".ct-aiw-q").textContent).toBe("how does it move");
    expect(turn.querySelector(".ct-ai-line")).not.toBeNull(); // waiting
    for (let i = 0; i < 20 && turn.querySelector(".ct-ai-line"); i++) await new Promise((r) => setTimeout(r, 10));
    expect(turn.querySelector(".ct-fa-a").textContent).toBe("It moves clockwise, one space a turn.");
    expect(fa.lastElementChild.classList.contains("ct-aiw-ask")).toBe(true); // the field under the answer
    expect(facts.every((x) => x.isConnected && x.parentNode === box)).toBe(true); // the facts stay where they are
    expect(facts.map((x) => x.outerHTML).join("")).toBe(before);
    // task 242: asked through the checked /aiw route (never /askai's unchecked text), the card's facts as its base
    expect(calls.some((c) => c.route === "askai")).toBe(false);
    const asked = fuAsk();
    const body = JSON.parse(asked.params.get("__body"));
    expect(body.f).toBe("how does it move");
    expect(body.c.name).toBe("Zorbel");
    expect(body.c.facts.some((x) => x.v === "1890")).toBe(true);
    expect(body.r.length).toBeGreaterThan(0); // the card's facts plus the top results
    expect(a.document.querySelector(".ct-pc-sheet")).toBeNull();
  }
  // no card: the AI box, its heading there while the answer still loads (nothing moves when the text comes)
  const ai = await run("how do board game counters work", { res, engines: 40, bridge: { aiw: { data: { t: "Counters mark a player's place.", d: 1, x: 0, s: "medium" }, delay: 200 } } });
  const w = ai.document.querySelector("#at-a-glance .ct-aiw");
  expect(w).not.toBeNull();
  expect(w.querySelector(".ct-aiw-text .ct-ai-line")).not.toBeNull(); // still loading
  expect(w.firstElementChild.classList.contains("ct-aiw-h")).toBe(true);
  expect(w.querySelector(".ct-aiw-h").textContent).toBe("✦AI answer");
});

// Task 221 (Alex 2026-12-24 "go", SPEC.md The card): every wiki kind but film/show/album is one look, its facts always
// showing: name + what it is, the kind's buttons, then up to 4 facts in an aligned list (label column = widest label +
// 12 px); nothing opens on a tap of the box; with or without a picture the markup is the same apart from the picture.
// FAILS before task 221 (a place with pictures hid its facts in a sheet; a bridge was the plain text card).
test("page: task 221 one facts look, facts always showing, no sheet, same markup with and without a picture", async () => {
  const pic = "/api/proxy/image?url=https%3A%2F%2Fimg.example.com%2Fq.jpg&sig=z";
  const res = [
    { url: "https://en.wikipedia.org/wiki/Vorrik", title: "Vorrik - Wikipedia", snippet: "Vorrik is a town in Example Land with 4,200 people." },
    { url: "https://travel.example.com/vorrik", title: "Visit Vorrik", snippet: "Things to do in Vorrik, a town in Example Land." },
    { url: "https://en.wikipedia.org/wiki/Qellan_Bridge", title: "Qellan Bridge - Wikipedia", snippet: "The Qellan Bridge is a suspension bridge in Vorrik, opened in 1931." },
  ];
  const place = { qid: "Q999221", title: "Vorrik", name: "Vorrik", type: "place", desc: "town in Example Land", extract: "Vorrik is a town.",
    facts: [{ k: "Country", v: "Example Land" }, { k: "Population", v: "4,200" }, { k: "Area", v: "12 km²" }], more: [{ k: "Mayor", v: "Ann Lee" }] };
  const draw = async (kp, q, rs = res) => {
    const a = await run(q, { res: rs, engines: 40, bridge: { kp: { data: { kp }, delay: 5 } } });
    expect(a.errors).toEqual([]);
    return { a, c: a.document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]') };
  };
  expect((await draw({ ...place, photo: pic, p18: true, pk: ["place"] }, "vorrik")).c).toBeNull(); // task 241: place cards are cut: the AI answers
  // a bridge (no picture kind) has the same look: the name in the same 21 px element, 4 facts at most, kind's order
  const br = await draw({ qid: "Q999222", title: "Qellan Bridge", name: "Qellan Bridge", type: "structure", desc: "suspension bridge in Vorrik",
    facts: [{ k: "Location", v: "Vorrik" }, { k: "Height", v: "227 m" }, { k: "Opened", v: "1931" }, { k: "Architect", v: "Bo Park" }], more: [{ k: "Length", v: "2,737 m" }, { k: "Owned by", v: "Example Land" }] }, "qellan bridge", [res[2],
    { url: "https://bridges.example.com/qellan", title: "Qellan Bridge facts", snippet: "The Qellan Bridge in Vorrik is 227 m tall and opened in 1931." }, res[0]]);
  expect(br.c.classList.contains("ct-fc")).toBe(true);
  expect(br.c.querySelector(".ct-pc-name").textContent).toBe("Qellan Bridge");
  expect([...br.c.querySelectorAll(".ct-fc-f > dt")].map((x) => x.textContent)).toEqual(["Height", "Opened", "Architect", "Length"]); // Location is in the line
  expect(br.c.querySelector(".ct-tb-asked, .ct-info-n")).toBeNull(); // identical whatever the wording
  // the label column is as wide as its widest label plus a 12 px gap ("Population" never touches its value)
  const css = fs.readFileSync(new URL("../files/custom.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.ct-fc-facts \{[^}]*grid-template-columns: max-content minmax\(0, 1fr\);[^}]*column-gap: 12px;/);
  expect(css).toMatch(/\.ct-fc-f \{ display: contents; \}/);
  expect(css).toMatch(/\.ct-fc-f > dt \{[^}]*white-space: nowrap;/);
});

// Task 228: data that lands after the results are drawn gets the same facts card as data that is there at paint, and a
// field question ("qellan bridge height") keeps the card its data holds. FAILS before task 228 (late = the old text card).
test("page: task 228 facts card is the same for early and late data; a field question keeps its card", async () => {
  const res = [
    { url: "https://en.wikipedia.org/wiki/Qellan_Bridge", title: "Qellan Bridge - Wikipedia", snippet: "The Qellan Bridge is a suspension bridge in Vorrik, opened in 1931." },
    { url: "https://bridges.example.com/qellan", title: "Qellan Bridge facts", snippet: "The Qellan Bridge in Vorrik is 227 m tall and opened in 1931." },
    { url: "https://travel.example.com/vorrik", title: "Visit Vorrik", snippet: "The Qellan Bridge is the best known sight in Vorrik." },
  ];
  const kp = { qid: "Q999222", title: "Qellan Bridge", name: "Qellan Bridge", type: "structure", desc: "suspension bridge in Vorrik",
    facts: [{ k: "Location", v: "Vorrik" }, { k: "Height", v: "227 m" }, { k: "Opened", v: "1931" }, { k: "Architect", v: "Bo Park" }] };
  const get = async (q, delay) => {
    const calls = [], a = await run(q, { res, engines: 40, calls, bridge: { kp: { data: { kp }, delay } } });
    await new Promise((x) => setTimeout(x, delay + 80));
    expect(a.errors).toEqual([]);
    return a.document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]');
  };
  const early = await get("qellan bridge", 5), late = await get("qellan bridge", 400);
  expect(early && early.classList.contains("ct-fc")).toBe(true);
  expect(late && late.classList.contains("ct-fc")).toBe(true);
  const bare = (c) => { const x = c.cloneNode(true); x.removeAttribute("data-seen"); x.removeAttribute("data-lines"); x.removeAttribute("style"); return x.outerHTML; };
  expect(bare(late)).toBe(bare(early));
  const field = await get("qellan bridge height", 5);
  expect(field && field.classList.contains("ct-fc")).toBe(true);
});

// Task 229: a late facts card taller than the box it replaced keeps that box's height (nothing moves) but is never cut
// off: every fact and the follow-up field stay reachable inside it. FAILS before task 229 (overflow hidden).
test("page: task 229 a late facts card taller than its box scrolls inside it, nothing cut off", async () => {
  const res = [
    { url: "https://en.wikipedia.org/wiki/Qellan_Bridge", title: "Qellan Bridge - Wikipedia", snippet: "The Qellan Bridge is a suspension bridge in Vorrik, opened in 1931." },
    { url: "https://bridges.example.com/qellan", title: "Qellan Bridge facts", snippet: "The Qellan Bridge in Vorrik is 227 m tall and opened in 1931." },
    { url: "https://travel.example.com/vorrik", title: "Visit Vorrik", snippet: "The Qellan Bridge is the best known sight in Vorrik." },
  ];
  const kp = { qid: "Q999222", title: "Qellan Bridge", name: "Qellan Bridge", type: "structure", desc: "suspension bridge in Vorrik",
    facts: [{ k: "Location", v: "Vorrik" }, { k: "Height", v: "227 m" }, { k: "Opened", v: "1931" }, { k: "Architect", v: "Bo Park" }, { k: "Length", v: "900 m" }, { k: "Spans", v: "3" }] };
  const pre = (win, d) => {
    d.getElementById("at-a-glance").innerHTML = '<div class="ct-ans" data-kind="nosnip" data-seen="1"></div>';
    win.HTMLElement.prototype.getBoundingClientRect = function () { const h = this.classList.contains("ct-fc") ? 400 : this.id === "at-a-glance" || this.classList.contains("ct-ans") ? 60 : 0; return { top: 0, bottom: h, left: 0, right: 0, width: 300, height: h }; };
  };
  const a = await run("qellan bridge", { res, engines: 40, pre, bridge: { kp: { data: { kp }, delay: 400 } } });
  await new Promise((x) => setTimeout(x, 480));
  expect(a.errors).toEqual([]);
  const c = a.document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]');
  expect(c && c.classList.contains("ct-fc")).toBe(true);
  expect(c.style.height).toBe("60px"); // nothing moves
  expect(c.style.overflow).not.toBe("hidden");
  expect(c.style.overflowY).toBe("auto"); // the rest is reachable by scrolling inside
  expect(c.querySelectorAll(".ct-fc-f").length).toBeGreaterThanOrEqual(3);
  expect(c.querySelector("input, textarea, [contenteditable]")).not.toBe(null);
});

// Task 227: "iceland" = the country and its main island (marked `of` the country by server/03 islandOf), 0.4 and 0.35 of
// the results: one meaning in the card vote, so the country card shows (v474: a coin flip, no card). The shop chain at
// the same split still gives none. FAILS on v474.
test("page: task 227 iceland's country card shows when the country and its island split the results", async () => {
  const res = [
    { url: "https://en.wikipedia.org/wiki/Iceland", title: "Iceland - Wikipedia", snippet: "Iceland is a Nordic island country in the North Atlantic Ocean." },
    { url: "https://visiticeland.com/", title: "Visit Iceland", snippet: "The official travel guide to Iceland." },
    { url: "https://www.lonelyplanet.com/iceland", title: "Iceland travel", snippet: "Lonely Planet guide to Iceland." },
    { url: "https://x.example.com/a", title: "Iceland trip planner", snippet: "Plan your trip to Iceland." },
    { url: "https://y.example.com/b", title: "Best hotels in Iceland", snippet: "Where to stay in Iceland." },
  ];
  const alts = [
    { id: "Q189", label: "Iceland", desc: "Nordic island country in the North Atlantic Ocean", wiki: "Iceland" },
    { id: "Q3740828", label: "Iceland", desc: "main island of the Republic of Iceland", wiki: "Iceland (island)", of: "Q189" },
    { id: "Q721810", label: "Iceland", desc: "British supermarket chain", wiki: "Iceland (supermarket)" },
  ];
  const kp = { qid: "Q189", title: "Iceland", name: "Iceland", type: "place", desc: "Nordic island country in the North Atlantic Ocean",
    facts: [{ k: "Country", v: "Iceland" }, { k: "Population", v: "387,758" }, { k: "Area", v: "102,775 km²" }], alts, ms: { Q189: 0.4, Q3740828: 0.35, Q721810: 0.25 } };
  const card = async (k) => {
    const a = await run("iceland", { res, engines: 40, bridge: { kp: { data: { kp: k }, delay: 5 } } });
    await new Promise((x) => setTimeout(x, 100));
    expect(a.errors).toEqual([]);
    return a.document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]');
  };
  expect(await card(kp)).toBe(null); // task 241: place cards are cut (useful on 4/8 of the exam's rows): the AI answers
  // two really different meanings at the same split (the island not part of the country): still no card
  expect(await card({ ...kp, alts: alts.map(({ of, ...a }) => a), ms: { Q189: 0.4, Q721810: 0.35, Q3740828: 0.25 } })).toBe(null);
});

// Task 189: "headphones without bluetooth": the pages the server's reranker found to have Bluetooth (score -1, server/11
// notFold) fold into the bottom row even with no fold line yet and sharing every topic word; nothing is removed
test("page: words that leave something out fold the pages that have it (score -1), never remove them", async () => {
  const mk = (h, t, s) => ({ title: t, url: `https://${h}/x`, snippet: s, sources: ["bing", "startpage"] });
  const res = [mk("a.example", "Best Bluetooth headphones 2026", "Our wireless headphones picks."), mk("b.example", "Wired headphones guide", "Headphones with a cable, no pairing."),
    mk("c.example", "Headphones without Bluetooth", "Bluetooth-free headphones for flights."), mk("d.example", "Bluetooth headphones deals", "Cheap wireless headphones."),
    mk("e.example", "Studio headphones", "Closed-back headphones for mixing."), mk("f.example", "Headphones for kids", "Volume-limited headphones.")];
  const p = (u) => (/a\.example|d\.example/.test(u) ? -1 : 0.6);
  const { items, errors } = await run("headphones without bluetooth", { res, aiw: res.map((r) => [aiKeyT(r.url), { p: p(r.url), best: null }]) });
  expect(errors).toEqual([]);
  expect(items.length).toBe(6);
  expect(items.filter((el) => el.dataset.ctUnrel).map((el) => el.querySelector("a.result-title").textContent)).toEqual(["Best Bluetooth headphones 2026", "Bluetooth headphones deals"]);
});

test("⚑ 1798087867029: a tap within 16 px of the follow-up field, on the box around it, focuses the field", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Router reset guide ${i + 1}`, url: `https://rr${i}.example.com/reset-${i}`, snippet: "Unplug the router, wait, plug it back in." }));
  const needs = { n: { f: { video: 0, image: 0, text: 1 }, n: {}, b: { forums: 0, news: 0, papers: 0, info: 0, answer: 0.1, web: 0.5 }, ms: 5, cut: 9 } };
  const a = await run("how to reset a router", { res, engines: 40, bridge: { needs: { data: needs, delay: 5 }, aiw: { data: { t: "Unplug it and wait.", d: 1, x: 0, s: "steps" }, delay: 5 } } });
  const inp = a.document.querySelector("#at-a-glance .ct-aiw-in"), box = a.document.querySelector("#at-a-glance > .ct-ans, #at-a-glance > .ct-ai") || a.document.querySelector("#at-a-glance");
  inp.getBoundingClientRect = () => ({ left: 100, right: 400, top: 200, bottom: 244, width: 300, height: 44 });
  const tap = (x, y) => box.dispatchEvent(new a.win.MouseEvent("click", { bubbles: true, clientX: x, clientY: y }));
  tap(414, 250); // 14 px right of the field, 6 px below: the box's padding
  expect(a.document.activeElement).toBe(inp);
  inp.blur();
  tap(500, 300); // far away: nothing
  expect(a.document.activeElement).not.toBe(inp);
  tap(410, 230); // 10 px right of it
  expect(a.document.activeElement).toBe(inp);
});

// Task 231 (icons went missing): a video card whose own row has no icon (degoog swapped a failed one for a letter, or it
// had none) shows the site's icon another result of the same site has, not a grey tile
test("page task 231: a card without its own icon takes the site's icon from another result", async () => {
  const res = [
    { title: "Acme Band - Zorbel Song (Official Video)", url: "https://www.youtube.com/watch?v=AAAAAAAAAAA", snippet: "Acme Band Zorbel Song official video." },
    { title: "Acme Band - Zorbel Song (Lyrics)", url: "https://www.youtube.com/watch?v=BBBBBBBBBBB", snippet: "Acme Band Zorbel Song with lyrics.", favicon: "https://degoog.local/proxy/fav-yt.png" },
    { title: "Zorbel Song guitar lesson for beginners", url: "https://www.youtube.com/watch?v=CCCCCCCCCCC", snippet: "Learn Zorbel Song by Acme Band on guitar." },
    { title: "Acme Band - Zorbel Song Lyrics", url: "https://lyricsite.example/acme-band/zorbel-song", snippet: "Zorbel Song lyrics by Acme Band: the full words of the song, verse by verse." },
  ];
  const asked = { needs: { data: { n: { f: { video: 0.3, image: 0, text: 0.7 }, n: {}, b: { forums: 0.6, web: 0.5 } } }, delay: 1 } };
  const { document, errors } = await run("zorbel song lyrics", { res, bridge: asked });
  expect(errors).toEqual([]);
  const cards = [...document.querySelectorAll(".ct-video .ct-vc")];
  expect(cards.length).toBeGreaterThan(1);
  for (const c of cards) expect(c.querySelector("img.ct-fav")?.getAttribute("src")).toBe("https://degoog.local/proxy/fav-yt.png");
});

// ⚑ report 2026-12-11 (Alex: "a lot of things popping up in discussions and forums ... lets keep it to 3"): the Web tab's
// Discussions box holds at most 3 threads (it held 10 with scores, 4 without)
test("page: Discussions and forums box shows at most 2 threads", async () => {
  const subs = ["bartenders", "Mixology", "wine", "cocktails", "brunch", "Cooking", "drinks"];
  const res = [
    { title: "Zorbel Fizz Recipe", url: "https://recipes.example/zorbel-fizz", snippet: "How to make a zorbel fizz at home with sparkling wine and juice." },
    ...subs.map((r, i) => ({ title: [`Best zorbel fizz ratio? : r/${r}`, `Is a zorbel fizz worth ordering at brunch? : r/${r}`, `My zorbel fizz always goes flat : r/${r}`, `Zorbel fizz with prosecco or cava? : r/${r}`, `Cheapest sparkling wine for a zorbel fizz : r/${r}`, `Zorbel fizz pitcher for twelve people : r/${r}`, `Who invented the zorbel fizz? : r/${r}`][i], url: `https://www.reddit.com/r/${r}/comments/x${i}/zorbel_fizz_${i}/`, snippet: [`What ratio of juice do you use? I keep making it too sweet.`, `Our place charges nine dollars for one, is it worth it over a coffee?`, `Every time I pour it the bubbles die within a minute, what am I doing wrong?`, `Planning a party and wondering which sparkling wine people prefer here.`, `Looking for a bottle under ten dollars that still tastes fine mixed.`, `How much of each do I buy to fill a big pitcher for a crowd?`, `I read three different stories about where it came from, which is true?`][i] })),
    { title: "Zorbel fizz history", url: "https://drinks.example/zorbel-fizz-history", snippet: "Where the zorbel fizz came from and how it is served with sparkling wine." },
    { title: "Zorbel fizz variations", url: "https://mix.example/zorbel-fizz-variations", snippet: "Ten zorbel fizz variations with sparkling wine and juice." },
  ];
  const needs = { n: { f: { video: 0, image: 0, text: 1 }, n: {}, b: { forums: 0.6, news: 0.1, papers: 0.1, info: 0.1, answer: 0.1, web: 0.5 }, ms: 5, cut: null } };
  const { document, errors } = await run("zorbel fizz", { res, engines: 60, bridge: { needs: { data: needs, delay: 5 } } });
  expect(errors).toEqual([]);
  const f = document.querySelector(".ct-forum");
  expect(f).not.toBeNull();
  expect(f.querySelectorAll(".ct-fi").length).toBe(2);
});

// task 250 (feed: Forums PC load p90 66.5 s while its first/net p90 were 2.2 s): a page that sat hidden (opened in a
// background tab, restored) counted that idle time as the load; only a page that stayed in view reports it
test("speed: load is reported only for a page that stayed in view", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Zorbel quandry thread ${i}`, url: `https://forum${i}.example/t/${i}`, snippet: "zorbel quandry talk", sources: ["bing"] }));
  const spdOf = async (pre) => {
    const calls = [];
    await run("zorbel quandry", { res, type: "forums", engines: 20, calls, pre });
    await until(() => calls.some((c) => c.route === "spd"));
    const c = calls.find((x) => x.route === "spd");
    return c ? JSON.parse(c.params.get("__body") || "{}") : null;
  };
  const shown = await spdOf();
  expect(typeof shown.load).toBe("number");
  const hidden = await spdOf((win, doc) => Object.defineProperty(doc, "visibilityState", { configurable: true, get: () => "hidden" }));
  expect(hidden.ty).toBe("forums");
  expect(hidden.load).toBe(null);
});

// task 265 (Alex: "it just goes on for so long ... esp where that's not clearly what im looking for"): a made-up product
// search. Forums wanted: the box holds 2 threads (the rest one tap away under "More discussions"), on a phone and a PC
// width; forums not wanted: no box at all and the threads stay ordinary results.
test("page task 265: the Discussions box is 2 rows when wanted and absent when not, phone and PC", async () => {
  const subs = ["glowtips", "gadgets", "shopping", "reviews", "deals", "buyitnow"];
  const res = [
    { title: "Plorbex Gel SPF 50 - Official Store", url: "https://plorbex.example/gel", snippet: "Plorbex Gel SPF 50 sunscreen, 1.7 oz." },
    ...subs.map((r, i) => ({ title: `Plorbex gel thread number ${i + 1} about spf : r/${r}`, url: `https://www.reddit.com/r/${r}/comments/x${i}1/plorbex_gel_${i}/`, snippet: `Plorbex gel spf 50 opinions, thread ${i + 1}, light and no white cast on skin.` })),
    { title: "Plorbex Gel review", url: "https://reviews.example/plorbex", snippet: "Plorbex gel spf 50 reviewed." },
    { title: "Plorbex Gel ingredients", url: "https://ingredients.example/plorbex", snippet: "Plorbex gel spf 50 ingredient list." },
  ];
  const bridge = (forums) => ({ needs: { data: { n: { f: { video: 0, image: 0, text: 1 }, n: {}, b: { forums, news: 0.1, papers: 0.1, info: 0.1, answer: 0.1, web: 0.5 }, ms: 5, cut: null } }, delay: 5 } });
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const pre = (win) => win.happyDOM.setViewport({ width: w, height: h });
    const yes = await run("plorbex gel spf 50 reviews", { res, engines: 60, pre, bridge: bridge(0.7) });
    expect(yes.errors).toEqual([]);
    expect(yes.document.querySelectorAll(".ct-forum .ct-fi").length).toBe(2);
    const no = await run("plorbex gel spf 50", { res, engines: 60, pre, bridge: bridge(0.1) });
    expect(no.errors).toEqual([]);
    expect(no.document.querySelector(".ct-forum")).toBeNull();
  }
});

// Task 324: a search that names a day gets the date card with a small month calendar, that day marked; a search that
// names only a month (or a year) gets no calendar at all
test("date card: a month calendar with the day marked; a month-only search draws none", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Spring fair schedule ${i + 1}`, url: `https://fair${i}.example.com/day-${i}`, snippet: "Everything on at the spring fair this year." }));
  let { document, errors } = await run("march 14 2031", { res });
  expect(errors).toEqual([]);
  const card = document.querySelector('#at-a-glance > .ct-ans[data-kind="date"]');
  expect(card?.querySelector(".ct-ans-value")?.textContent).toBe("Friday, March 14, 2031");
  const cal = card.querySelector(".ct-cal");
  expect(cal.querySelector(".ct-cal-h").textContent).toBe("March 2031");
  expect(cal.querySelectorAll(".ct-cal-d").length).toBe(42); // always 6 weeks: every date card the same height
  expect([...cal.querySelectorAll(".ct-cal-on")].map((x) => x.textContent)).toEqual(["14"]);
  expect(cal.querySelectorAll(".ct-cal-in").length).toBe(0); // years away: only its day, no tinted month
  expect(cal.querySelectorAll(".ct-cal-wd")[5].textContent).toBe("F");
  expect([...cal.querySelector(".ct-cal-g").children].indexOf(cal.querySelector(".ct-cal-on")) % 7).toBe(5); // under F(riday)
  ({ document, errors } = await run("march 2031", { res }));
  expect(errors).toEqual([]);
  expect(document.querySelector(".ct-cal")).toBeNull();
  expect(document.querySelector('#at-a-glance > .ct-ans[data-kind="date"]')).toBeNull();
});

// 2026-12-31 (Alex: "i dont like when things go from point a to b to c. would much prefer ... just go from point a to c"):
// degoog empties the area over the results once more while it draws them. The box that was there goes back as it was: it used
// to be built again in another look, so every facts search showed two boxes. Fails up to v613.
test("one box: emptied by degoog, the same box comes back, never another look of it", async () => {
  const kp = { qid: "Q999223", title: "Qellan Bridge", name: "Qellan Bridge", type: "structure", desc: "suspension bridge in Vorrik",
    facts: [{ k: "Location", v: "Vorrik" }, { k: "Height", v: "227 m" }, { k: "Opened", v: "1931" }, { k: "Architect", v: "Bo Park" }] };
  const res = [{ url: "https://en.wikipedia.org/wiki/Qellan_Bridge", title: "Qellan Bridge - Wikipedia", snippet: "The Qellan Bridge is a suspension bridge in Vorrik." },
    ...Array.from({ length: 5 }, (_, i) => ({ url: `https://bridges${i}.example.com/qellan`, title: `Qellan Bridge facts ${i}`, snippet: "The Qellan Bridge, a suspension bridge in Vorrik, is 227 m tall and opened in 1931." }))];
  const a = await run("qellan bridge", { res, engines: 40, bridge: { kp: { data: { kp }, delay: 5 } } });
  const g = a.document.getElementById("at-a-glance"), box = g.querySelector(".ct-ans");
  expect(box && box.classList.contains("ct-fc")).toBe(true);
  g.innerHTML = "";
  a.fire([]);
  expect(g.querySelectorAll(".ct-ans").length).toBe(1);
  expect(g.querySelector(".ct-ans") === box).toBe(true);
  expect(a.errors).toEqual([]);
});
// "mercury" and "iphone 16 vs pixel 9" kept a blank 32 px row under the tabs for good. Fails up to v613.
test("pills: room kept while loading goes when the results land without any", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Zorbel guide ${i}`, url: `https://site${i}.example.com/z`, snippet: "About zorbel counters.", sources: ["bing"] }));
  // the last search had pills: the first-paint copy is up with their room, and the placeholder keeps it
  const held = (win, d) => { const e = { b: [[0, 0, 9, 9, 0]], h: 52 }; for (const k of ["ct-skel1", "ct-skel4"]) win.localStorage.setItem(k, JSON.stringify(Object.fromEntries(["p", "d"].map((x) => [`web|${x}|${win.innerWidth}`, e])))); const c = d.createElement("div"); c.id = "ct-sk0"; d.body.append(c); const sk = d.createElement("div"); sk.className = "skeleton-results"; d.getElementById("results-list").append(sk); };
  for (const bridge of [{}, { kp: { data: { kp: null }, delay: 5 } }, { kp: { data: { kp: null }, delay: 400 } }]) {
    const a = await run("zorbel", { res, engines: 40, bridge, pre: held });
    expect(a.document.querySelectorAll(".ct-mean-hold").length).toBe(0);
  }
});

// Task 370 (reports 1798734236603, 1798734078823): every search has the pill row, first a pill to type in, then the
// meanings, then the searches people type next that earn a pill. Fails up to v630 (one meaning = no row, no input).
test("pills 370: a one-meaning search has the row, the type-in pill first, then earned next searches", async () => {
  const res = Array.from({ length: 8 }, (_, i) => ({ title: `Zorbel counter guide ${i}`, url: `https://site${i}.example.com/z`, snippet: "How the zorbel counter works, with a price list.", sources: ["bing"] }));
  const nx = ["zorbel counter price", "zorbel counter repair", "zorbel counter repairs", "zorbel counter for", "zorbel counter 2026", "zorbel counter manual pdf", "other search"];
  const a = await run("zorbel counter", { res, engines: 40, bridge: { kp: { data: { kp: { alts: [{ label: "Zorbel counter", desc: "device" }] } }, delay: 5 }, fix: { data: { fix: null, words: [], nx }, delay: 5 } } });
  const rows = a.document.querySelectorAll("#results-main > .ct-mean");
  expect(rows.length).toBe(1);
  const kids = [...rows[0].children];
  expect(kids[0].tagName).toBe("INPUT");
  // "price" is on every result already, "repairs" = "repair", "for" and "2026" add nothing: left out
  expect(kids.slice(1).map((c) => [c.textContent, new URL(c.href, "https://degoog.local").searchParams.get("q")])).toEqual([["repair", "zorbel counter repair"], ["manual pdf", "zorbel counter manual pdf"]]);
  expect(a.errors).toEqual([]);
});
test("pills 370: no candidates at all = the row with only the pill to type in; loading keeps its place", async () => {
  const res = Array.from({ length: 4 }, (_, i) => ({ title: `Qwib ${i}`, url: `https://q${i}.example.com/`, snippet: "Qwib.", sources: ["bing"] }));
  for (const bridge of [{}, { fix: { data: { fix: null, words: [], nx: [] }, delay: 5 } }]) {
    const a = await run("qwib", { res, engines: 40, bridge });
    const row = a.document.querySelector("#results-main > .ct-mean");
    expect(row && row === a.document.getElementById("results-main").firstElementChild).toBe(true);
    expect([...row.children].map((c) => c.className)).toEqual(["ct-mean-a ct-mean-in"]);
    expect(a.errors).toEqual([]);
  }
  // while a new search loads (a tapped pill, goSearch) the row with its input is already up
  const b = await run("qwib", { res, engines: 40 });
  const inp = b.document.querySelector(".ct-mean-in");
  b.document.getElementById("results-list").replaceChildren(Object.assign(b.document.createElement("div"), { className: "skeleton-results" }));
  b.fire([...b.document.getElementById("results-list").children]);
  expect(b.document.querySelector("#results-main > .ct-mean .ct-mean-in")).toBe(inp);
});
test("pills 370: typing in the first pill searches the search with those words added", async () => {
  const res = Array.from({ length: 4 }, (_, i) => ({ title: `Qwib ${i}`, url: `https://q${i}.example.com/`, snippet: "Qwib.", sources: ["bing"] }));
  const a = await run("qwib tower", { res, engines: 40 });
  const { win, document } = a;
  const pops = []; win.addEventListener("popstate", (e) => pops.push(e.state));
  const inp = document.querySelector(".ct-mean .ct-mean-in");
  expect(inp.getAttribute("aria-label")).toBe("Add words to this search");
  inp.value = "  opening   hours ";
  inp.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 30)); // task 373: the PC's model is asked first (no answer here: the words are added)
  expect(pops).toEqual([{ degoog: true, query: "qwib tower opening hours", type: "web", page: 1 }]);
  expect(new URL(win.location.href).searchParams.get("q")).toBe("qwib tower opening hours");
  expect(inp.value).toBe("");
  // nothing typed: nothing happens
  inp.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  expect(pops.length).toBe(1);
  expect(a.errors).toEqual([]);
});

// Task 373 (report 1798734236603: "a first pill where i can type anything and ai will try to decipher which pill i most likely
// want or do a diff search entirely [...] images in general they should also follow the same kinda pill system"): Enter in the
// first pill = that pill turned on, the search meant (the PC's model, /pick) or the words added (clear refinement at once; the
// model busy or slow). Straight to the new search, no screen between. Fails up to v632 (Enter always added the words).
const pick373 = async (q, typed, opts = {}) => {
  const calls = [];
  const a = await run(q, { engines: 40, calls, ...opts });
  const { win, document } = a;
  const pops = []; win.addEventListener("popstate", (e) => pops.push(e.state));
  const inp = document.querySelector(".ct-mean .ct-mean-in");
  inp.value = typed;
  const t0 = Date.now();
  inp.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  const between = [];
  for (let i = 0; i < 150 && !pops.length; i++) { await new Promise((r) => setTimeout(r, 10)); if (!pops.length && document.querySelector("#results-list .skeleton-results, #results-list .skeleton-image-grid")) between.push(i); }
  return { ...a, pops, calls: calls.filter((c) => c.route === "pick"), wait: Date.now() - t0, between, inp };
};
const alts373 = [{ label: "Python", desc: "general-purpose programming language" }, { label: "Python", desc: "genus of reptiles" }, { label: "Pythonidae", desc: "family of snakes" }];
const res373 = Array.from({ length: 8 }, (_, i) => ({ title: `Python tutorial ${i}`, url: `https://site${i}.com/python-${i}`, snippet: "Learn the programming language step by step.", sources: ["bing"] }));
test("task 373: words that mean a pill turn that pill on, as if tapped", async () => {
  let body = null;
  const a = await pick373("python", "the reptile", { res: res373, bridge: { kp: { data: { kp: { alts: alts373 } }, delay: 5 }, pick: { data: (b) => { body = b; return { k: "p", i: 1 }; }, delay: 20 } } });
  expect(body.q).toBe("python");
  expect(body.t).toBe("the reptile");
  expect(body.p.map((x) => x[0])).toEqual(["general-purpose programming language", "genus of reptiles", "family of snakes"]);
  expect(a.pops).toEqual([{ degoog: true, query: "python genus of reptiles", type: "web", page: 1 }]);
  expect(a.between).toEqual([]); // the old results stay until the new search starts: one step, no screen of its own
  const row = a.document.querySelector(".ct-mean");
  expect(row.querySelector(".ct-mean-cur").textContent).toBe("genus of reptiles");
  expect(a.inp.value).toBe("");
  expect(a.errors).toEqual([]);
});
test("task 373: a wholly new search (or a typo) runs the search the model wrote out", async () => {
  const a = await pick373("python", "wheather paris", { res: res373, bridge: { kp: { data: { kp: { alts: alts373 } }, delay: 5 }, pick: { data: { k: "q", q: "weather paris" }, delay: 20 } } });
  expect(a.pops).toEqual([{ degoog: true, query: "weather paris", type: "web", page: 1 }]);
  expect(a.between).toEqual([]);
  expect(a.errors).toEqual([]);
});
test("task 373: a clear refinement goes through at once, without the model", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Sourdough bread for beginners ${i}`, url: `https://b${i}.example.com/`, snippet: "A sourdough bread recipe for beginners.", sources: ["bing"] }));
  const a = await pick373("sourdough bread", "beginners", { res, bridge: { pick: { data: { k: "q", q: "wrong" }, delay: 5 } } });
  expect(a.calls.length).toBe(0);
  expect(a.pops).toEqual([{ degoog: true, query: "sourdough bread beginners", type: "web", page: 1 }]);
  expect(a.wait).toBeLessThan(40);
  // a number too
  const b = await pick373("sourdough bread", "2026", { res, bridge: { pick: { data: { k: "q", q: "wrong" }, delay: 5 } } });
  expect(b.calls.length).toBe(0);
  expect(b.pops[0].query).toBe("sourdough bread 2026");
});
test("task 373: the model busy or slow (over 0.7 s): the words are added to the search", async () => {
  for (const pick of [{ data: { k: "add", ms: 700 }, delay: 5 }, { data: { k: "q", q: "too late" }, delay: 1400 }, undefined]) {
    const a = await pick373("python", "the reptile", { res: res373, bridge: { kp: { data: { kp: { alts: alts373 } }, delay: 5 }, ...(pick ? { pick } : {}) } });
    expect(a.pops).toEqual([{ degoog: true, query: "python the reptile", type: "web", page: 1 }]);
    expect(a.wait).toBeLessThan(1100);
    await new Promise((r) => setTimeout(r, pick && pick.delay > 1000 ? 600 : 0));
    expect(a.pops.length).toBe(1); // the late answer changes nothing
  }
});
test("task 373: Images has the same row, the pill to type in first, with the same rules", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Python snake photo ${i}`, url: `https://img${i}.example.com/p.jpg`, thumbnail: `https://img${i}.example.com/t.jpg` }));
  const a = await pick373("python", "the reptile", { type: "images", res, bridge: { kp: { data: { kp: { alts: alts373 } }, delay: 5 }, pick: { data: (b) => ({ k: "p", i: b.p.findIndex((x) => x[0] === "genus of reptiles") }), delay: 20 } } });
  const row = a.document.querySelector("#results-main > .ct-mean");
  expect(row && row.firstElementChild.classList.contains("ct-mean-in")).toBe(true);
  expect(a.calls.length).toBe(1);
  expect(a.pops).toEqual([{ degoog: true, query: "python genus of reptiles", type: "images", page: 1 }]);
  const b = await pick373("python", "flowers", { type: "images", res, bridge: { kp: { data: { kp: { alts: alts373 } }, delay: 5 }, pick: { data: { k: "q", q: "flowers" }, delay: 20 } } });
  expect(b.pops).toEqual([{ degoog: true, query: "flowers", type: "images", page: 1 }]);
  expect(a.errors).toEqual([]);
});
// Task 372 (⚑ 1798759459613, found/369.md): a later batch of one engine's filler (every result off-topic) stayed under a
// rare-adverb search because "a batch never folds all of its results" was judged per batch. Made-up words only.
test("page 372: a whole later batch of filler folds once the search showed what it is about; -bly keeps -ble", async () => {
  const on = [{ title: "Foldably designed desk for small rooms", url: "https://a.example.com/desk", snippet: "A foldably built desk.", sources: ["bing"] },
    { title: "Foldable chair guide", url: "https://b.example.com/chair", snippet: "Which foldable chair to buy.", sources: ["brave"] }];
  const W = "lisbon ferry harbour opera tram castle garden museum bakery market river bridge tower palace beach canyon forest island glacier volcano".split(" ");
  const junk = W.map((x, i) => ({ title: `Top ${x} trips this year`, url: `https://${x}${i}trips.net/best`, snippet: `Plan a ${x} visit with ${W[(i + 7) % 20]} tips.`, sources: ["bing"] }));
  for (const [type, w] of [[undefined, 390], [undefined, 1280], ["news", 390], ["science", 1280]]) {
    const r = await run("foldably", { res: on, type, pre: (win) => { win.innerWidth = w; } });
    const list = r.document.getElementById("results-list");
    list.insertAdjacentHTML("beforeend", junk.map((x, i) => render(TPL, ctx(x, i + 2))).join(""));
    r.fire([...list.children].slice(2));
    const items = [...list.querySelectorAll(".result-item")];
    expect(items.filter((el) => el.style.display !== "none").map((el) => el.querySelector("a.result-title").textContent)).toEqual(on.map((x) => x.title));
    expect(items.filter((el) => el.dataset.ctUnrel).length).toBe(20);
    expect(r.errors).toEqual([]);
  }
  // an adverb search keeps its adjective's results ("collapsibly": 78 "Collapsible ..." videos folded)
  const col = "bottle bowl crate kettle ladder bucket lantern funnel".split(" ").map((x, i) => ({ title: `Collapsible ${x} review`, url: `https://${x}${i}shop.org/item`, snippet: `A ${x} that packs flat.`, sources: ["bing"] }));
  col.push({ title: "Collapsibly packed tent", url: "https://t.example.org/tent", snippet: "Packs small.", sources: ["bing"] });
  const c = await run("collapsibly", { res: col });
  expect(c.visible.length).toBe(9);
  // the first batch alone still never folds all of itself (nothing shown yet to judge by)
  const f = await run("foldably", { res: junk.slice(0, 6) });
  expect(f.visible.length).toBe(6);
});
// Task 372: on Images and Videos too, "most of a batch below the line: they stay" is for the search's first batch; once
// cards passed, a later batch the answer AI puts below the line folds (filler naming the search in its title)
test("Images/Videos 372: a later batch of cards below the line folds once earlier cards passed", async () => {
  for (const type of ["images", "videos"]) {
    const W = "dawn storm winter keeper stairs lamp night fog beam cliffs boats gulls".split(" ");
    const T = ["Brookvale lighthouse at dawn", "Climbing the Brookvale lighthouse stairs", "Storm waves hit Brookvale lighthouse", "A night with the Brookvale lighthouse keeper", "Brookvale lighthouse lamp restored", "Fog rolls past Brookvale lighthouse",
      "Brookvale lighthouse cliffs drone", "Winter boats near Brookvale lighthouse", "Gulls nesting by Brookvale lighthouse", "Brookvale lighthouse beam timelapse", "Painting Brookvale lighthouse", "Brookvale lighthouse history talk"];
    const mkr = (i, p) => ({ title: T[i], url: `https://${W[i % 12]}${i}pics.org/brookvale-lighthouse-${i}`, thumbnail: `https://i${i}.${W[i % 12]}img.net/${W[(i + 5) % 12]}.jpg`, p });
    const first = Array.from({ length: 6 }, (_, i) => mkr(i, 0.8)), later = Array.from({ length: 6 }, (_, i) => mkr(i + 6, 0.001)).map((x, i) => ({ ...x, url: x.url.replace("pics.org", `x${i}.org`) }));
    const key = (r) => r.url.replace(/^https:\/\//, "");
    const r = await run("brookvale lighthouse", { type, res: first, aiw: first.map((x) => [key(x), { p: x.p, best: null }]), store: { "ct-sites-auto": JSON.stringify({ auto: [], fold: 0.02 }) } });
    await new Promise((x) => setTimeout(x, 10));
    const sel = `.${type === "images" ? "image" : "video"}-card`, was = [...r.document.querySelectorAll(sel)].map((c) => c.style.display === "none");
    expect(was.filter((h) => !h).length).toBeGreaterThanOrEqual(2);
    for (const x of later) { globalThis.__ctAIW.set(key(x), { p: x.p, best: null }); globalThis.__ctIMGU.set(x.thumbnail, x.url); }
    const host = (u) => new URL(u).hostname;
    const html = later.map((x, i) => type === "images"
      ? `<div class="image-card" data-idx="${i + 6}">${render(IMG_TPL, { title: x.title, url: x.url, thumbnail_url: x.thumbnail, fallback_url: x.thumbnail, hostname: host(x.url) })}</div>`
      : `<div class="video-card" data-idx="${i + 6}"><div class="video-thumb-wrap"><img class="video-thumb" src="${x.thumbnail}"></div><span class="video-title">${x.title}</span><span class="video-source">${host(x.url)}</span></div>`).join("");
    const box = type === "images" ? r.document.getElementById("results-list") : r.document.querySelector(".video-grid");
    box.insertAdjacentHTML("beforeend", html);
    r.fire([...box.children].slice(-6));
    await new Promise((x) => setTimeout(x, 10));
    const cards = [...r.document.querySelectorAll(sel)];
    expect(cards.map((c) => c.style.display === "none")).toEqual([...was, ...later.map(() => true)]);
    expect(r.errors).toEqual([]);
  }
});

// Task 368: the AI answer's links (the server's [words](address)) are drawn as links in the text; anything not http(s)
// and a half-written mark show their words only; steps are numbered after the check; the gate decides the box from the
// search words, and only an answer in hand when the results are drawn counts (no, or late = no box, none later)
test("task 368: AI answer links, half marks, javascript:, steps numbered after the check", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Brindle Editor guide ${i + 1}`, url: `https://br${i}.example.com/g-${i}`, snippet: "Brindle Editor is a free video editor." }));
  const needs = { n: { f: { video: 0, image: 0, text: 1 }, n: {}, b: { forums: 0, news: 0, papers: 0, info: 0, answer: 0.1, web: 0.5 }, ms: 5, cut: 9 } };
  const shapes = [
    ["Get it from the [Brindle download page](https://br1.example.com/g-1) for free.", (b) => { const a = b.querySelector("a.ct-aiw-a"); expect(a.getAttribute("href")).toBe("https://br1.example.com/g-1"); expect(a.textContent).toBe("Brindle download page"); expect(b.textContent).toBe("Get it from the Brindle download page for free."); }],
    ["Open [this](javascript:alert(1)) now.", (b) => { expect(b.querySelector("a")).toBe(null); expect(b.textContent).not.toMatch(/javascript|\[|\]/); }],
    ["Get it from the [Brindle download", (b) => { expect(b.querySelector("a")).toBe(null); expect(b.textContent).toBe("Get it from the Brindle download"); }],
    ["Get it from the [Brindle download](", (b) => { expect(b.textContent).toBe("Get it from the Brindle download"); }],
    ["Steps:\n1. Open it.\n2. Pick a clip.\n4. Export.", (b) => { expect([...b.querySelectorAll(".ct-aiw-ol > li")].map((l) => l.value)).toEqual([1, 2, 3]); }],
  ];
  for (const [t, check] of shapes) {
    const a = await run("how to use brindle editor", { res, engines: 40, bridge: { needs: { data: needs, delay: 5 }, aiw: { data: { t, d: 1, x: 0, s: "steps" }, delay: 5 } } });
    await new Promise((x) => setTimeout(x, 30));
    expect(a.errors).toEqual([]);
    check(a.document.querySelector("#at-a-glance .ct-aiw-text"));
    a.win.close();
  }
});
test("task 368: the gate: no = no AI box, late = no AI box and none later, yes = the box with the results", async () => {
  const res = Array.from({ length: 6 }, (_, i) => ({ title: `Quillmoss tube ${i + 1}`, url: `https://qt${i}.example.com/p-${i}`, snippet: "Quillmoss tube videos." }));
  const aiw = { data: { t: "Quillmoss tube is a video site.", d: 1, x: 0, s: "short" }, delay: 5 };
  for (const [gate, want] of [[{ data: { g: 0 }, delay: 1 }, 0], [{ data: { g: 1 }, delay: 400 }, 0], [{ data: { g: 1 }, delay: 1 }, 1]]) {
    const a = await run("quillmoss tube", { res, engines: 40, bridge: { aiwg: gate, aiw } });
    await new Promise((x) => setTimeout(x, 600));
    expect(a.errors).toEqual([]);
    expect([gate.delay, gate.data.g, a.document.querySelectorAll("#at-a-glance .ct-aiw").length]).toEqual([gate.delay, gate.data.g, want]);
    a.win.close();
  }
});

// Task r1798833545840: a site icon that fails to load was a blank outlined square next to the site name (news tab on a phone)
test("page: a site icon that fails to load shows the site's letter on a grey square", async () => {
  const res = [
    { title: "Kalimba tines one", url: "https://tines.example.com/a", snippet: "First story.", sources: ["bing"], favicon: "/api/proxy/favicon?domain=tines.example.com&sig=aa" },
    { title: "Lone story", url: "https://lone.example.org/c", snippet: "Second story.", sources: ["bing"], favicon: "/api/proxy/favicon?domain=lone.example.org&sig=cc" },
  ];
  const { items, win, errors } = await run("kalimba tines", { res, type: "news" });
  expect(errors).toEqual([]);
  const lone = items.find((el) => el.querySelector(".result-cite").textContent.includes("lone.example.org"));
  const ok = items.find((el) => el !== lone);
  const im = lone.querySelector("img.result-favicon");
  expect(im).toBeTruthy();
  for (let i = 0; i < 3; i++) im.dispatchEvent(new win.Event("error")); // the page retries twice before the icon counts as failed
  expect(lone.querySelector("img.result-favicon")).toBeNull();
  expect(lone.querySelector(".result-favicon-fallback")?.textContent).toBe("L");
  expect(ok.querySelector("img.result-favicon")).toBeTruthy(); // an icon that loaded stays
});
