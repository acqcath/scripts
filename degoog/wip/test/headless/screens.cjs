// Task 358 (SPEC.md principle 4: "a tap lights up, one loading screen, then the results land once; in hand = no loading
// screen ... Counted: the different screens between a tap and done, at most 2"): counts them on the drawn page. A fake
// degoog (its skeleton, tabs, history, endless-scroll-free) with this build's page script and custom CSS, a 600 ms
// network; every frame's screen = what the results area shows (loading shapes / the old results / the new ones / no
// results / the error) + the boxes above it (kind and height) + the pill row. Screens = the different ones in a row after
// the tap, until done (the one already up before the tap is not counted). Prints one JSON line per width:
// { width, <step>: screens }. Steps: address bar, search box, each tab (news, web, forums), pill, back (in hand: 1), reload, two fast taps,
// no results, error. Run: bun test/headless/screens.cjs (CT_PW, CT_CHROME). Test: test/screens358.test.js.
const fs = require("fs"), path = require("path");
const { chromium } = require(process.env.CT_PW || "playwright");
const W = path.join(__dirname, "..", "..");
const { render, ctx } = require(path.join(W, "test/render.js"));
const CODE = fs.readFileSync(process.env.CT_CODE || path.join(W, "files/ct-page.js"), "utf8");
const CSS = fs.readFileSync(path.join(W, "files/custom.css"), "utf8");
const PSL = fs.readFileSync(path.join(W, "psl.enc"), "utf8").trim();
const TPL = fs.readFileSync(path.join(W, "test/fixtures/result.html"), "utf8");
const NET = 600, DG_MS = 200;
const alts = [{ label: "Python", desc: "general-purpose programming language" }, { label: "Python", desc: "genus of reptiles" }, { label: "Pythonidae", desc: "family of snakes" }];
const rows = (q, ty) => Array.from({ length: 12 }, (_, i) => ({ title: `${q} ${ty} result ${i}: a guide - Site ${i % 9}`, url: `https://www.site${i % 9}-${ty}.com/${q.replace(/\W+/g, "-")}-${i}`, snippet: `Answers about ${q}, number ${i}. Written for people who want the long version.`, sources: ["bing"] }));
const fake = `
const sk = () => '<div class="skeleton-results">' + '<div class="skeleton-card"><div class="skeleton-line"></div><div class="skeleton-line"></div></div>'.repeat(5) + "</div>";
window.__dg = { n: 0, cache: new Map() };
const search = async (q, type, push) => {
  const seq = ++window.__dg.n, key = q + "|" + type;
  await new Promise((z) => setTimeout(z, 30));
  if (seq !== window.__dg.n) return;
  document.querySelectorAll(".results-tab").forEach((t) => t.classList.toggle("active", t.dataset.type === type));
  const box = document.getElementById("results-search-input"); if (box) box.value = q;
  const url = "/search?q=" + encodeURIComponent(q) + (type === "web" ? "" : "&type=" + type);
  history[push ? "pushState" : "replaceState"]({ degoog: true, query: q, type, page: 1 }, "", url);
  let html = window.__dg.cache.get(key);
  if (html === undefined) {
    document.getElementById("at-a-glance").innerHTML = "";
    document.getElementById("results-list").innerHTML = sk();
    const r = await fetch("/api/search?q=" + encodeURIComponent(q) + "&type=" + type);
    if (seq !== window.__dg.n) return;
    if (!r.ok) html = '<div class="no-results">Something went wrong. Try again.</div>';
    else { const j = await r.json(); html = j.ctHtml || '<div class="no-results">No results found.</div>'; if (r.ok && j.ctHtml) window.__dg.cache.set(key, html); }
    if (seq !== window.__dg.n) return;
  } else document.getElementById("at-a-glance").innerHTML = "";
  document.getElementById("results-list").innerHTML = html;
};
window.__dg.search = search;
addEventListener("popstate", (e) => { const s = e.state; if (s && s.degoog) search(s.query, s.type, false); });
setTimeout(() => {
  document.getElementById("results-header").innerHTML = '<form id="f"><input id="results-search-input" style="height:40px;width:300px"></form>';
  document.getElementById("f").addEventListener("submit", (e) => { e.preventDefault(); search(document.getElementById("results-search-input").value, "web", true); });
  document.getElementById("results-tabs").innerHTML = ["web", "news", "forums"].map((t) => '<button class="results-tab" data-type="' + t + '">' + t + "</button>").join("");
  document.querySelectorAll(".results-tab").forEach((t) => t.addEventListener("click", () => search(new URL(location.href).searchParams.get("q"), t.dataset.type, true)));
  const u = new URL(location.href);
  search(u.searchParams.get("q"), u.searchParams.get("type") || "web", false);
}, ${DG_MS});
`;
const page = () => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style id="degoog-custom-css">${CSS}</style>
<script>window.CT_PSL=${JSON.stringify(PSL)};</script></head>
<body><div id="app"><div id="results-page"><div id="results-header"></div><div id="results-tabs"></div><div id="results-meta"></div><div id="results-layout"><div id="results-main"><div id="at-a-glance"></div><div id="slot-above-results"></div><div id="results-list"></div><div id="pagination"></div></div><div id="sidebar-col"><div id="results-sidebar"></div></div></div></div></div>
<script type="module">${fake}</script><script type="module">const __PLUGIN_ID__="clean-titles";\n${CODE.replace(/<\/script/gi, "<\\/script")}\n</script></body></html>`;
// one frame's screen: the results area, the boxes above it, the pill row (the page's header and tab row are degoog's)
const WATCH = () => {
  window.__fr = [];
  const shot = () => {
    const vis = (e) => e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
    const L = document.getElementById("results-list");
    const items = L ? [...L.querySelectorAll(".result-item")].filter(vis) : [];
    const list = !L ? "" : L.querySelector(".no-results") ? "msg:" + L.querySelector(".no-results").textContent.slice(0, 12)
      : [...L.querySelectorAll(".skeleton-results, .ct-sk, [class*=skeleton]")].some(vis) && !items.length ? "loading"
      : items.length ? (items.some((e) => e.dataset.old) ? "old" : "new") : "blank";
    const g = document.getElementById("at-a-glance");
    const top = g ? [...g.children].filter(vis).map((e) => `${e.className.split(" ")[0]}:${Math.round(e.getBoundingClientRect().height / 8)}`).join(",") : "";
    const pills = [...document.querySelectorAll(".ct-mean")].filter(vis).map((e) => e.classList.contains("ct-mean-hold") ? "room" : "pills").join(",");
    return `${list}|${top}|${pills}`;
  };
  const f = () => { const s = shot(); const l = window.__fr[window.__fr.length - 1]; if (!l || l.s !== s) window.__fr.push({ t: performance.now(), s }); requestAnimationFrame(f); };
  if (document.body) requestAnimationFrame(f); else addEventListener("DOMContentLoaded", () => requestAnimationFrame(f));
};
// the different screens in a row after t0 (the first one equal to the screen before t0 is the old page: not counted);
// on a page load, frames before degoog's own page is up (blank: its shell, not ours) are not counted either
const count = (fr, t0, load) => {
  const before = load ? null : (fr.filter((f) => f.t <= t0).pop() || {}).s;
  let after = fr.filter((f) => f.t > t0).map((f) => f.s);
  if (load) { const i = after.findIndex((s) => s !== "blank||"); after = i < 0 ? [] : after.slice(i); }
  const runs = after.filter((s, i) => s !== after[i - 1]);
  if (runs[0] === before) runs.shift();
  return runs;
};
(async () => {
  const b = await require("../chromeopts.cjs").launch(chromium, process.env.CT_CHROME);
  const out = [];
  for (const width of [390, 1280]) {
    const c = await b.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1 });
    await c.addInitScript(WATCH);
    const p = await c.newPage();
    p.on("pageerror", (e) => console.error("pageerror", e.message));
    await c.route("http://ct.test/**", async (r) => {
      const rq = r.request(), u = new URL(rq.url());
      if (u.pathname === "/search") return r.fulfill({ contentType: "text/html", body: page() });
      if (u.pathname === "/api/search") {
        await new Promise((z) => setTimeout(z, NET));
        const q = u.searchParams.get("q"), ty = u.searchParams.get("type") || "web";
        if (/^zzbroken/.test(q)) return r.fulfill({ status: 500, body: "{}" });
        const res = /^zznothing/.test(q) ? [] : rows(q, ty);
        return r.fulfill({ contentType: "application/json", body: JSON.stringify({ results: res, ctHtml: res.map((x, i) => render(TPL, ctx(x, i))).join("") }) });
      }
      const body = rq.postData() || "";
      if (/!cleantitles bridge kp/.test(body) && /python/.test(body)) { const html = JSON.stringify({ kp: { alts, at: Date.now() } }).replace(/&/g, "&amp;").replace(/</g, "&lt;"); return r.fulfill({ contentType: "application/json", body: JSON.stringify({ html }) }); }
      return r.fulfill({ status: 404, body: "{}" });
    });
    const done = async (q, sel = "#results-list .result-item:not([data-old])") => {
      await p.waitForFunction(([q, sel]) => new URL(location.href).searchParams.get("q") === q && document.querySelector(sel), [q, sel], { timeout: 15000 });
      await p.waitForTimeout(900); // done = nothing left to come (the boxes and pills after the results)
    };
    const o = { width };
    const step = async (name, act, q, sel, load) => {
      await p.evaluate(() => document.querySelectorAll("#results-list .result-item").forEach((e) => { e.dataset.old = 1; }));
      await p.waitForTimeout(60);
      const t0 = load ? 0 : await p.evaluate(() => performance.now());
      await act();
      await done(q, sel);
      const runs = count(await p.evaluate(() => window.__fr), t0, load);
      o[name] = runs.length;
      if (process.env.CT_SCREENS_DBG) o[name + "_"] = runs;
    };
    await step("address bar", () => p.goto("http://ct.test/search?q=python"), "python", undefined, true);
    await step("search box", async () => { await p.fill("#results-search-input", "best tents"); await p.press("#results-search-input", "Enter"); }, "best tents");
    await step("tab news", () => p.click('.results-tab[data-type="news"]'), "best tents");
    await step("back", () => p.goBack(), "best tents"); // web: in hand
    await step("two fast taps", async () => { await p.click('.results-tab[data-type="forums"]'); await p.waitForTimeout(120); await p.click('.results-tab[data-type="news"]'); }, "best tents");
    await step("reload", () => p.reload(), "best tents", undefined, true);
    await p.goto("http://ct.test/search?q=python"); await done("python");
    await p.waitForSelector("#results-main > .ct-mean a.ct-mean-a", { timeout: 8000 }).catch(() => {});
    await step("pill", () => p.click("#results-main > .ct-mean a.ct-mean-a"), "python genus of reptiles");
    await step("no results", async () => { await p.fill("#results-search-input", "zznothing here"); await p.press("#results-search-input", "Enter"); }, "zznothing here", "#results-list .no-results");
    await step("error", async () => { await p.fill("#results-search-input", "zzbroken page"); await p.press("#results-search-input", "Enter"); }, "zzbroken page", "#results-list .no-results");
    // each tab, not asked yet: Web and Forums from a search opened on News
    await p.goto("http://ct.test/search?q=camp%20stoves&type=news"); await done("camp stoves");
    await step("tab web", () => p.click('.results-tab[data-type="web"]'), "camp stoves");
    await step("tab forums", () => p.click('.results-tab[data-type="forums"]'), "camp stoves");
    out.push(o);
    await c.close();
  }
  await b.close();
  for (const o of out) console.log("SCREENS", JSON.stringify(o));
})().catch((e) => { console.error(e); process.exit(1); });
