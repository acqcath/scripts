// Task 157 check: loading placeholders on a stub of degoog's search page with the real early listener (inline.js),
// this build's page script and custom CSS. A fake degoog module starts the search DG_MS after the page (as degoog's
// app.js does, ~0.5 s on the PC), draws its own placeholder, asks /api/search/stream (answered by the early listener
// from /api/search, AFTER_MS later) and draws the results. Prints per width:
//   sk0 = page start -> the first-paint placeholder on screen (ms; null = none), dg = page start -> degoog's own,
//   off = the first-paint copy vs the page's own placeholder (px, largest box difference),
//   cold = placeholders drawn on a switch to a tab not in hand (1), held = on a switch back to one in hand (0),
//   old = the old tab's results seen during the cold switch (0), cls0 = layout shift while only the first-paint copy is
//   up (0), cls = over the whole run (the stub has no degoog base CSS: its header, tab row and results move it the same
//   without this change, 0.67 at 390 / 0.53 at 1280 on 2026-12-22, so it is printed, not judged).
// Run: node test/headless/placeholder.cjs  (CT_PW=<playwright-core> CT_CHROME=<chrome> where needed). Exit 1 = a target missed.
const fs = require("fs");
const path = require("path");
const { chromium } = require(process.env.CT_PW || "playwright");
const { render, ctx } = require("../render.js");
const W = path.join(__dirname, "..", "..");
const CODE = fs.readFileSync(path.join(W, "files/ct-page.js"), "utf8");
const CSS = fs.readFileSync(path.join(W, "files/custom.css"), "utf8");
const PSL = fs.readFileSync(path.join(W, "psl.enc"), "utf8").trim();
const TPL = fs.readFileSync(path.join(W, "test/fixtures/result.html"), "utf8");
const DG_MS = Number(process.env.DG_MS || 500), AFTER_MS = Number(process.env.AFTER_MS || 300);
const src = fs.readFileSync(path.join(W, "files/inline.js"), "utf8");
const i0 = src.indexOf("const early = `"), i1 = src.indexOf("`;\n", i0);
const EARLY = eval(src.slice(i0 + 14, i1 + 1)); // the template literal as inline.js writes it to the page
const Q = "python";
// every load brings results of another shape (two loading screens, report 1798691289416: the copy followed the search before
// the last, the placeholder the last one)
let LOAD = 0;
const rows = (ty) => Array.from({ length: 20 }, (_, i) => ({ title: `${Q} ${ty} result ${i}: a guide to what it is - Site ${i % 9}`, url: `https://www.site${i % 9}-${ty}.com/${Q}-${ty}-${i}`, snippet: `Answers about ${Q} from the ${ty} side, number ${i}. ${"Written by people who use it every day. ".repeat(1 + ((LOAD * 2 + i) % 4))}`, sources: ["bing"] }));
const fake = `
const Q = ${JSON.stringify(Q)}, AFTER = ${AFTER_MS};
const sk = () => '<div class="skeleton-results">' + '<div class="skeleton-card"><div class="skeleton-line"></div><div class="skeleton-line"></div></div>'.repeat(5) + "</div>";
window.__dg = { cold: 0, held: 0, old: 0 };
new MutationObserver(() => { const g = document.querySelector("#results-list > .skeleton-results"); if (g && g.dataset.ctSkel && !g.__seen) { g.__seen = 1; window.__dg.drawn = (window.__dg.drawn || 0) + 1; } }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-ct-skel"] });
window.__dg.run = async (type, push) => {
  const L = document.getElementById("results-list");
  if (push) history.pushState({}, "", "/search?q=" + Q + (type === "web" ? "" : "&type=" + type));
  document.querySelectorAll(".results-tab").forEach((t) => t.classList.toggle("active", t.dataset.type === "tab:" + type));
  L.innerHTML = sk();
  if (window.__dg.sk == null) window.__dg.sk = performance.now();
  const r = await fetch("/api/search/stream?q=" + Q + "&type=" + type + "&page=1");
  const t = await r.text();
  const j = JSON.parse(t.split("data: ")[1].split("\\n")[0]);
  L.innerHTML = window.__html[type];
};
setTimeout(() => {
  document.getElementById("results-header").innerHTML = '<div class="results-logo" style="height:44px">degoog</div><input id="results-search-input" value="' + Q + '" style="height:40px">';
  document.getElementById("results-tabs").innerHTML = ["web", "forums", "news"].map((t) => '<button class="results-tab' + (t === "web" ? " active" : "") + '" data-type="tab:' + t + '">' + t + "</button>").join("");
  window.__dg.run("web", false);
}, ${DG_MS});
`;
const page = () => {
  const html = Object.fromEntries(["web", "forums", "news"].map((t) => [t, rows(t).map((r, i) => render(TPL, ctx(r, i))).join("")]));
  return `<!doctype html><html><head><meta charset="utf-8"><script>${EARLY}</script><meta name="viewport" content="width=device-width"><style id="degoog-custom-css">${CSS}</style>
<script>window.CT_PSL=${JSON.stringify(PSL)};window.__html=${JSON.stringify(html)};window.__cls=0;new PerformanceObserver((l)=>{for(const e of l.getEntries())if(!e.hadRecentInput){window.__cls+=e.value;(window.__ls=window.__ls||[]).push([Math.round(e.startTime),Math.round(e.value*1000)/1000,(e.sources||[]).map((x)=>x.node&&x.node.nodeType===1?(x.node.id||x.node.className||x.node.tagName):"?").join(",").slice(0,120)])}}).observe({type:"layout-shift",buffered:true});</script></head>
<body><div id="app"><div id="results-page"><div id="results-header"></div><div id="results-tabs"></div><div id="results-meta"></div><div id="results-layout"><div id="results-main"><div id="at-a-glance"></div><div id="slot-above-results"></div><div id="results-list"></div><div id="pagination"></div></div><div id="sidebar-col"><div id="results-sidebar"></div></div></div></div></div>
<script type="module">${fake}</script><script type="module">const __PLUGIN_ID__="clean-titles";\n${CODE.replace(/<\/script/gi, "<\\/script")}\n</script></body></html>`;
};
(async () => {
  const b = await chromium.launch(process.env.CT_CHROME ? { executablePath: process.env.CT_CHROME } : {});
  let bad = 0;
  for (const width of [390, 1280]) {
    const c = await b.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1 });
    const p = await c.newPage();
    await c.route("http://ct.test/**", async (r) => {
      const u = new URL(r.request().url());
      if (u.pathname === "/search") LOAD++;
      if (u.pathname === "/search") return r.fulfill({ contentType: "text/html", body: page() });
      if (u.pathname === "/api/search") { await new Promise((z) => setTimeout(z, AFTER_MS)); return r.fulfill({ contentType: "application/json", body: JSON.stringify({ results: rows(u.searchParams.get("type") || "web"), engineTimings: [{ name: "bing", time: 200 }] }) }); }
      return r.fulfill({ status: 404, body: "" });
    });
    // 1st load: nothing kept yet (degoog's start draws the placeholder the page keeps); 4th: the address-bar search measured
    // 2nd and 3rd: the page has measured real rows and the first result's offset (page/07 predTop) by now, so its
    // placeholder takes their shape, kept again each time (the copy follows the last one drawn)
    for (let n = 0; n < 3; n++) { await p.goto(`http://ct.test/search?q=${Q}`); await p.waitForTimeout(DG_MS + AFTER_MS + 1500); }
    await p.goto(`http://ct.test/search?q=${Q}`);
    await p.waitForTimeout(DG_MS - 150);
    const ov = await p.evaluate(() => [...document.querySelectorAll("#ct-sk0 > .ct-skb")].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }));
    await p.waitForFunction(() => document.querySelector("#results-list > .skeleton-results[data-ct-skel]"), null, { timeout: 5000 }).catch(() => {});
    const real = await p.evaluate(() => [...document.querySelectorAll("#results-list .ct-skb")].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }));
    if (process.env.DBG) console.log(JSON.stringify(ov.slice(0, 4)), JSON.stringify(real.slice(0, 4)), await p.evaluate(() => localStorage.getItem("ct-skel4").slice(0, 300)));
    let off = ov.length ? 0 : null;
    for (let i = 0; i < Math.min(ov.length, real.length, 20); i++) off = Math.max(off, ...ov[i].map((v, k) => Math.abs(v - real[i][k])));
    await p.waitForTimeout(AFTER_MS + 1200);
    const load = await p.evaluate(() => ({ sk0: globalThis.__ctSK0 != null ? Math.round(globalThis.__ctSK0) : null, dg: Math.round(window.__dg.sk), left: !!document.getElementById("ct-sk0") }));
    // cold switch (forums not in hand), then back to Web (in hand)
    const d0 = await p.evaluate(() => window.__dg.drawn || 0);
    const oldSeen = await p.evaluate(async () => {
      let old = 0;
      const mo = new MutationObserver(() => { if (document.querySelector('#results-list a[href*="-web.com"]') && location.search.includes("type=forums")) old++; });
      mo.observe(document.getElementById("results-list"), { childList: true, subtree: true });
      await window.__dg.run("forums", true); await new Promise((z) => setTimeout(z, 300)); mo.disconnect(); return old;
    });
    const d1 = await p.evaluate(() => window.__dg.drawn || 0);
    const t0 = Date.now();
    await p.evaluate(() => window.__dg.run("web", true));
    const sw = Date.now() - t0;
    await p.waitForTimeout(600);
    const d2 = await p.evaluate(() => window.__dg.drawn || 0);
    const cls = await p.evaluate(() => Math.round(window.__cls * 1000) / 1000);
    // what moved while only the first-paint copy was up (before degoog's start), in the load measured
    const cls0 = await p.evaluate((dg) => Math.round((window.__ls || []).filter((x) => x[0] < dg - 5).reduce((a, x) => a + x[1], 0) * 1000) / 1000, load.dg);
    if (process.env.DBG) console.log(JSON.stringify(await p.evaluate(() => window.__ls)));
    const o = { width, sk0: load.sk0, dg: load.dg, off: off == null ? null : Math.round(off * 10) / 10, boxes: ov.length, overlayLeft: load.left, cold: d1 - d0, held: d2 - d1, heldSwitchMs: sw, old: oldSeen, cls0, cls };
    console.log(JSON.stringify(o));
    if (o.sk0 == null || o.sk0 >= o.dg || o.off > 1 || o.overlayLeft || o.cold !== 1 || o.held !== 0 || o.old || o.cls0 > 0) bad++;
    await c.close();
  }
  await b.close();
  process.exit(bad ? 1 : 0);
})();
