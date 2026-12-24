// Replay a ⚑ report headless (v111): the report's `log` (page/06 recPush: visible area, scroll, focus, taps, the
// last 15 s before Send) is played back at the report's screen size in headless Chrome, with a fake
// window.visualViewport driven from the log (the keyboard and Safari's panning), and the page's own bug checks
// (page/06 snapTake + recBugs) run after every step. Then: which of the bugs the report itself found came back.
//   node test/headless/replay.cjs <report.json>          a report from a local path (never commit one: searches stay private)
//   node test/headless/replay.cjs --demo <out.json>      records a made-up phone report (keyboard up, page scrolled
//                                                        while typing), then replay it: the self-test
// <report.json>: one report as flags.json stores it, one from the report prompt ({flags: [...]} -> the newest), or its flag.
// Env as run.cjs: CT_CHROME=/usr/bin/google-chrome CT_PW=<path to playwright-core>.
// Limits: Chrome, not iOS Safari (Safari's own rendering bugs still need reading the log); the stub page has no
// degoog base CSS, so positions are close, not exact: taps go to the element the log names when it can be found.
const fs = require("fs"), path = require("path");
const { chromium } = require(process.env.CT_PW || "playwright");
const { render, ctx } = require("../render.js");
const W = path.join(__dirname, "..", "..");
const TPL = fs.readFileSync(path.join(W, "test/fixtures/result.html"), "utf8");
const HDR = fs.readFileSync(path.join(W, "test/fixtures/header.html"), "utf8");
const CODE = fs.readFileSync(path.join(W, "files/ct-page.js"), "utf8");
const CSS = fs.readFileSync(path.join(W, "files/custom.css"), "utf8");
const PSL = fs.readFileSync(path.join(W, "psl.enc"), "utf8").trim();
const PAGE = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style id="degoog-custom-css"></style></head><body class="has-results"><div id="results-page">' +
  '<div id="results-header"></div><div id="results-tabs"></div><div id="results-layout"><div id="results-main"><div id="at-a-glance"></div>' +
  '<div id="results-list"></div></div><div id="sidebar-col"><div id="results-sidebar"></div></div></div></div></body></html>';
// fake visualViewport (Chrome's own never moves without a real keyboard): __vvSet(h, top) moves it like the log says
const VV = `(() => { const t = new EventTarget(), st = { height: null, offsetTop: 0, offsetLeft: 0, scale: 1 };
  const vv = new Proxy(t, { get(o, k) { if (k === "width") return innerWidth; if (k === "pageTop") return st.offsetTop + scrollY; if (k === "pageLeft") return scrollX; if (k === "height") return st.height == null ? innerHeight : st.height; if (k in st) return st[k]; const v = o[k]; return typeof v === "function" ? v.bind(o) : v; } });
  Object.defineProperty(window, "visualViewport", { get: () => vv, configurable: true });
  window.__vvSet = (h, top) => { st.height = h; st.offsetTop = top; t.dispatchEvent(new Event("resize")); t.dispatchEvent(new Event("scroll")); }; })();`;
const norm = (b) => String(b).replace(/-?\d+(\.\d+)?/g, "#");
const flagOf = (j) => (j && Array.isArray(j.flags) ? j.flags[j.flags.length - 1] : j);
const results = (f) => {
  const top = (f.top || []).filter((r) => r && r.url);
  return Array.from({ length: 20 }, (_, i) => top[i] ? { title: top[i].title || top[i].url, url: top[i].url, snippet: top[i].snippet || "A result the report listed." }
    : { title: `${f.q}: made-up result ${i + 1} - Site ${i % 9}`, url: `https://www.site${i % 9}.com/r${i}`, snippet: "Filler text for a result the report didn't list, about two lines long on a phone screen." });
};
// one page at the report's size: header + tabs + results drawn, the plugin running, bridge answers stubbed
const open = async (browser, f, onFlag) => {
  const snap = (f.snap || [])[0] || {}, m = /^(\d+)x(\d+)/.exec(snap.view || "");
  const c = f.ctx || {}, vw = c.vw || (m ? +m[1] : 390), vh = c.vh || (m ? +m[2] : 664);
  const phone = c.phone != null ? !!c.phone : vw < 768 || /iPhone|Android/.test(snap.ua || "");
  const bctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: c.dpr || (phone ? 3 : 1), hasTouch: phone });
  const p = await bctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.addInitScript(VV);
  await p.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (r.request().isNavigationRequest() && r.request().frame() === p.mainFrame() && u.pathname !== "/search") return r.abort(); // a replayed tap on a link stays on the page
    if (u.pathname === "/search") return r.fulfill({ status: 200, contentType: "text/html", body: PAGE.replace(/<style id="degoog-custom-css"><\/style>/, () => `<style id="degoog-custom-css">${CSS}</style>`).replace("</body>", () => `<script>window.CT_PSL=${JSON.stringify(PSL)};</script><script type="module">const __PLUGIN_ID__="clean-titles";\n${CODE.replace(/<\/script/gi, "<\\/script")}\n</script></body>`) });
    if (r.request().resourceType() === "image") return r.fulfill({ status: 404, body: "" });
    const body = r.request().postData() || "";
    if (u.pathname === "/api/command" && /bridge flag /.test(body)) {
      try { const q = JSON.parse(body).query; onFlag && onFlag(JSON.parse(new URLSearchParams(q.replace(/^!cleantitles bridge flag /, "")).get("__body"))); } catch {}
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ html: "{&quot;n&quot;:1}" }) });
    }
    return r.fulfill({ status: 404, body: "" });
  });
  const tab = f.type || f.tab || "web";
  await p.goto(`https://degoog.local/search?q=${encodeURIComponent(f.q || "example")}${tab !== "web" ? `&type=${encodeURIComponent(tab)}` : ""}`);
  await p.evaluate(({ hdr, q, html }) => {
    document.getElementById("results-header").innerHTML = hdr;
    const i = document.getElementById("results-search-input"); if (i) i.value = q;
    document.getElementById("results-tabs").innerHTML = ["Web", "Images", "Videos", "Forums", "News"].map((x, k) => `<div class="results-tab degoog-tab${k ? "" : " active"}" data-type="${k ? `tab:engine:${x.toLowerCase()}` : "web"}">${x}</div>`).join("");
    document.getElementById("results-list").innerHTML = html;
  }, { hdr: HDR, q: f.q || "example", html: results(f).map((r, i) => render(TPL, ctx(r, i))).join("") });
  await p.waitForFunction(() => document.getElementById("ct-flag"), null, { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(400);
  return { p, bctx, phone, errors, vw, vh };
};
// a tap where the log says, on the element the log names when the stub page has it elsewhere
const tap = async (P, x, y, name) => {
  const pt = await P.p.evaluate(({ x, y, name }) => {
    const mm = /^([a-z0-9-]+)(?:#([^.]+))?((?:\.[^.]+)*)$/.exec(name || "");
    const sel = mm ? mm[1] + (mm[2] ? "#" + CSS.escape(mm[2]) : "") + (mm[3] ? mm[3].split(".").filter(Boolean).map((c) => "." + CSS.escape(c)).join("") : "") : "";
    let el = null; try { el = sel && [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length); } catch {}
    const at = document.elementFromPoint(x, y);
    // a bare tag name ("button") says too little to pick one: the log's own spot then
    const nm = (n) => n ? n.tagName.toLowerCase() + (n.id ? "#" + n.id : "") + (typeof n.className === "string" && n.className.trim() ? "." + n.className.trim().split(/\s+/).slice(0, 2).join(".") : "") : "nothing";
    if (!el || !(mm[2] || mm[3]) || (at && (el === at || el.contains(at)))) return { x, y, moved: false, at: nm(at) };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, moved: true };
  }, { x, y, name });
  if (P.phone) await P.p.touchscreen.tap(pt.x, pt.y); else await P.p.mouse.click(pt.x, pt.y);
  return pt;
};
const replay = async (browser, f) => {
  const log = f.log || { ev: [], base: {} };
  const P = await open(browser, f);
  const { p } = P;
  const b = log.base || {};
  if (b.vv) await p.evaluate(([h, t]) => window.__vvSet(h, t), b.vv);
  if (b.sc) await p.evaluate((y) => window.scrollTo(0, y), b.sc[0]);
  const seen = new Map(), steps = [];
  let left = "";
  p.on("framenavigated", (fr) => { if (fr === p.mainFrame() && !left) left = fr.url(); });
  const check = async (i, what) => {
    const s = await p.evaluate(() => globalThis.__ctSnap ? globalThis.__ctSnap("replay") : null);
    for (const bug of (s && s.bugs) || []) if (!seen.has(norm(bug))) { seen.set(norm(bug), bug); steps.push({ step: i, after: what, bug }); }
  };
  let t = 0;
  for (let i = 0; i < log.ev.length; i++) {
    const [ms, k, a, bb, c] = log.ev[i];
    await p.waitForTimeout(Math.max(0, Math.min(600, ms - t))); t = ms;
    let what = `${k} ${[a, bb, c].filter((x) => x !== undefined).join(" ")}`;
    if (k === "vv") await p.evaluate(([h, top]) => window.__vvSet(h, top), [a, bb]);
    else if (k === "sc") await p.evaluate((y) => window.scrollTo(0, y), a);
    else if (k === "d") { const pt = await tap(P, a, bb, c); if (pt.moved) what += ` (stub page: tapped it at ${Math.round(pt.x)},${Math.round(pt.y)})`; else what += ` (lands on ${pt.at})`; }
    else if (k === "f") await p.evaluate((n) => { const mm = /^([a-z]+)(?:#([^.]+))?/.exec(n); const e = mm && document.querySelector(mm[1] + (mm[2] ? "#" + CSS.escape(mm[2]) : "") + (mm[1] === "textarea" ? "" : "")); if (e && document.activeElement !== e && e.isConnected) e.focus({ preventScroll: true }); }, a);
    else if (k === "b") await p.evaluate(() => document.activeElement && document.activeElement !== document.body && document.activeElement.blur());
    else continue; // clicks come from the taps; moves, shifts and errors are what happened, read in the log
    await p.waitForTimeout(50);
    if (left) { const bug = `the page left or reloaded after ${what} (a tap went through to the page): ${left}`; seen.set(norm(bug), bug); steps.push({ step: i, after: what, bug }); break; }
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); // scroll/resize events land
    await check(i, what);
  }
  if (!left) { await p.waitForTimeout(300); await check(log.ev.length, "end"); }
  await P.bctx.close();
  const want = [...new Set((f.snap || []).flatMap((s) => s.bugs || []))];
  const got = new Set(seen.keys());
  return { want, again: want.filter((x) => got.has(norm(x))), notAgain: want.filter((x) => !got.has(norm(x))), steps, errors: P.errors };
};
// --demo: a made-up phone report, recorded by the real page: ⚑, tap the note, keyboard up (visible area 664 -> 380),
// the page scrolled 200 px with the note focused (iOS does this on focus), type, Send
const demo = async (browser) => {
  let saved = null;
  const f = { q: "example search", type: "web", ctx: { vw: 390, vh: 664, phone: true, dpr: 3 } };
  const P = await open(browser, f, (b) => { saved = b; });
  const { p } = P;
  const at = async (sel) => { const r = await p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel); if (!r) throw new Error(`demo: ${sel} not on the page`); await p.touchscreen.tap(r[0], r[1]); await p.waitForTimeout(150); };
  await at("#ct-flag");
  await at("#ct-flagbox textarea");
  await p.evaluate(() => window.__vvSet(380, 0)); await p.waitForTimeout(100);
  await p.evaluate(() => window.scrollTo(0, 200)); await p.waitForTimeout(100);
  await p.keyboard.type("sheet jumped");
  await at("#ct-flagbox button[type=submit]");
  await p.waitForTimeout(300);
  await P.bctx.close();
  if (!saved) throw new Error("demo: the report was never sent");
  return saved;
};
(async () => {
  const browser = await chromium.launch(process.env.CT_CHROME ? { executablePath: process.env.CT_CHROME, args: ["--no-sandbox"] } : {});
  try {
    let f;
    if (process.argv[2] === "--demo") { f = await demo(browser); if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(f, null, 1)); console.log(`demo report: ${f.log.ev.length} log entries, bugs it found: ${JSON.stringify((f.snap || []).flatMap((s) => s.bugs))}`); }
    else f = flagOf(JSON.parse(fs.readFileSync(process.argv[2], "utf8")));
    if (!f || !f.log) { console.log("this report has no interaction log (made before v111): nothing to replay"); process.exitCode = 2; return; }
    const r = await replay(browser, f);
    console.log("bugs found while replaying (step: after what):");
    for (const s of r.steps) console.log(`  ${s.step}: ${s.after}\n     -> ${s.bug}`);
    console.log(`report's own bugs found again: ${r.again.length}/${r.want.length}`);
    for (const x of r.notAgain) console.log(`  not reproduced: ${x}`);
    if (r.errors.length) console.log("page errors:", r.errors.slice(0, 3));
    process.exitCode = r.notAgain.length || r.errors.length ? 1 : 0;
    if (process.argv[2] === "--demo" && !r.want.some((x) => /scrolled while typing/.test(x))) { console.log("demo: the recorded report missed the scroll-while-typing bug"); process.exitCode = 1; }
  } finally { await browser.close(); }
})();
