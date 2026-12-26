// ⚑ picture of the screen (v236, NEXT task 36), headless: the stub results page at 390 (phone) and 1280 (PC), ⚑
// tapped, a note typed, Send; checks that the report goes at once (Send -> box gone, ms), carries `shots: 2`, and that
// both pictures follow in /flagshot parts that join into a PNG whose size is the viewport's; layout shift over the
// whole flow (the drawing must not move anything). Writes the two PNGs per width to <outdir> to look at.
//   CT_CHROME=/usr/bin/google-chrome CT_PW=<scratch>/node_modules/playwright-core node test/headless/shot.cjs <outdir>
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
const out = process.argv[2] || "/tmp/ct-shot";
fs.mkdirSync(out, { recursive: true });
const results = Array.from({ length: 20 }, (_, i) => ({ title: `Example result ${i + 1} - Site ${i % 9}`, url: `https://www.site${i % 9}.com/r${i}`, snippet: "Filler text for a result, about two lines long on a phone screen, so the page looks like a page." }));
const one = async (browser, vw, vh, phone) => {
  const bctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: phone ? 3 : 1, hasTouch: phone });
  const p = await bctx.newPage(), errors = [], flags = [], parts = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.addInitScript(() => { window.__cls = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true }); } catch {} });
  await p.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === "/search") return r.fulfill({ status: 200, contentType: "text/html", body: PAGE.replace(/<style id="degoog-custom-css"><\/style>/, () => `<style id="degoog-custom-css">${CSS}</style>`).replace("</body>", () => `<script>window.CT_PSL=${JSON.stringify(PSL)};</script><script type="module">const __PLUGIN_ID__="clean-titles";\n${CODE.replace(/<\/script/gi, "<\\/script")}\n</script></body>`) });
    const body = r.request().postData() || "";
    const m = /^!cleantitles bridge (flag|flagshot) ([\s\S]*)$/.exec((() => { try { return JSON.parse(body).query; } catch { return ""; } })());
    if (u.pathname === "/api/command" && m) {
      const b = JSON.parse(new URLSearchParams(m[2]).get("__body"));
      (m[1] === "flag" ? flags : parts).push({ at: Date.now(), b });
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ html: "{&quot;ok&quot;:true}" }) });
    }
    return r.fulfill({ status: 404, body: "" });
  });
  await p.goto("https://degoog.local/search?q=example%20search");
  await p.evaluate(({ hdr, html }) => {
    document.getElementById("results-header").innerHTML = hdr;
    const i = document.getElementById("results-search-input"); if (i) i.value = "example search";
    document.getElementById("results-tabs").innerHTML = ["Web", "Images", "Videos", "Forums", "News"].map((x, k) => `<div class="results-tab degoog-tab${k ? "" : " active"}" data-type="${k ? `tab:engine:${x.toLowerCase()}` : "web"}">${x}</div>`).join("");
    document.getElementById("results-list").innerHTML = html;
  }, { hdr: HDR, html: results.map((r, i) => render(TPL, ctx(r, i))).join("") });
  await p.waitForFunction(() => document.getElementById("ct-flag"), null, { timeout: 5000 });
  await p.waitForTimeout(500);
  await p.evaluate(() => scrollTo(0, 300));
  await p.waitForTimeout(200);
  const cls0 = await p.evaluate(() => window.__cls);
  await p.screenshot({ path: path.join(out, `${vw}-closed-real.png`) }); // the browser's own, to compare
  await p.$eval("#ct-flag", (b) => b.click()); // scrolled: the header (and ⚑) can be off screen on a phone
  await p.waitForSelector("#ct-flagbox");
  await p.waitForTimeout(400); // the closed picture is drawn now, with the box open
  const clsA = (await p.evaluate(() => window.__cls)) - cls0;
  const chips = await p.$$eval(".ct-flag-cat", (a) => a.map((x) => x.textContent));
  // task 153: every kind pill shows its whole name on one row, and Fix now sits on Send's row
  const fit = await p.evaluate(() => { const a = [...document.querySelectorAll(".ct-flag-cat")], s = document.querySelector(".ct-flag-acts button"), f = document.querySelector(".ct-flag-fix");
    return a.every((x) => x.scrollWidth <= x.clientWidth && Math.abs(x.getBoundingClientRect().top - a[0].getBoundingClientRect().top) < 1) && !!f && f.offsetHeight <= 40 && Math.abs(f.getBoundingClientRect().top + f.offsetHeight / 2 - s.getBoundingClientRect().top - s.offsetHeight / 2) < 3; });
  const row = await p.$eval(".ct-flag-acts", (e) => e.textContent);
  await p.focus("#ct-flagbox textarea");
  await p.keyboard.type("picture test");
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(out, `${vw}-open-real.png`) });
  const t0 = Date.now();
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => !document.getElementById("ct-flagbox"), null, { timeout: 5000 });
  const gone = Date.now() - t0;
  const cls1 = await p.evaluate(() => window.__cls);
  // the report itself goes before the pictures
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) { const st = new Set(parts.map((x) => x.b.state)); const done = [...st].filter((s) => { const ps = parts.filter((x) => x.b.state === s); return ps[0].b.n === 0 || ps.length >= ps[0].b.n; }); if (done.length >= 2) break; await p.waitForTimeout(100); }
  // layout shift while the pictures are taken and drawn: ⚑ tap -> box open, and Send -> pictures sent (the typing
  // between is the phone sheet's own flow, measured by run.cjs/replay.cjs, not here)
  const cls = clsA + (await p.evaluate(() => window.__cls)) - cls1;
  const res = { vw, vh, gone, flagAt: flags[0] ? flags[0].at - t0 : null, shotsWant: flags[0] && flags[0].b.shots, chips, fit, row, cls: Math.round(cls * 1e4) / 1e4, errors, pics: [] };
  for (const s of ["closed", "open"]) {
    const ps = parts.filter((x) => x.b.state === s).sort((a, b) => a.b.i - b.b.i);
    if (!ps.length) { res.pics.push({ s, missing: true }); continue; }
    if (ps[0].b.err) { res.pics.push({ s, err: ps[0].b.err }); continue; }
    const png = Buffer.from(ps.map((x) => x.b.part).join(""), "base64");
    const f = path.join(out, `${vw}-${s}.png`); fs.writeFileSync(f, png);
    res.pics.push({ s, w: png.readUInt32BE(16), h: png.readUInt32BE(20), kb: Math.round(png.length / 1024), parts: ps.length, ms: ps[0].b.ms, at: ps[ps.length - 1].at - t0, cid: ps[0].b.cid === (flags[0] && flags[0].b.cid) });
  }
  await bctx.close();
  return res;
};
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CT_CHROME || undefined, args: ["--no-sandbox"] });
  let bad = 0;
  for (const [vw, vh, phone] of [[390, 844, true], [1280, 800, false]]) {
    const r = await one(browser, vw, vh, phone);
    const ok = r.gone < 1000 && r.shotsWant === 2 && r.cls < 0.001 && !r.errors.length && r.chips.join("|") === "Looks|Results|Loading or broken" && r.fit && !/clean-titles/.test(r.row)
      && r.pics.length === 2 && r.pics.every((x) => x.w === vw && x.h === vh && x.cid);
    if (!ok) bad++;
    console.log(ok ? "ok  " : "FAIL", JSON.stringify(r));
  }
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
