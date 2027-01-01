// Headless Chrome check (M1/M6 only): the user's real search page (rec `page`) with its real CSS (rec `css`) and
// the built page script; recorded results are inserted the way degoog does (one innerHTML), then layout shift is
// summed with a PerformanceObserver for everything AFTER that insert (must be 0). Screenshots go to argv[2].
// Run: node test/headless/run.cjs <outdir>   (CT_CHROME=/usr/bin/google-chrome CT_PW=<path to playwright-core> in the sandbox)
// Without the private rec/ (Claude's sandbox): a stub page with degoog's element ids and 30 made-up results per
// search, header and tabs drawn (no degoog base CSS, so layout shift there is indicative; pass ms are real).
// Each row also lists the 5 slowest page passes on that search (ms, all observer runs added up), the run count and all passes' ms;
// then endless scroll's page 2 goes in: its 3 slowest passes (page2), what above it went away (lost, must be 0) and
// how many px before the end of the list the next page starts loading (ahead).
const fs = require("fs"), zlib = require("zlib"), path = require("path");
// CT_DEPS=<file> (task 343): read every file as for a real run, write the list of the files read (and the modules loaded)
// there and stop before the browser. test/headless/changed.cjs compares those files with main's to decide if the check runs,
// so every file this check draws from must be read at the top here, never later inside the run.
const DEPS = process.env.CT_DEPS ? new Set() : null;
if (DEPS) { const rf = fs.readFileSync; fs.readFileSync = function (f, ...a) { if (typeof f === "string") DEPS.add(path.resolve(f)); return rf.call(this, f, ...a); }; }
const { chromium } = DEPS ? {} : require(process.env.CT_PW || "playwright");
const { render, ctx } = require("../render.js");
// CT_CTRL=1 (task 344.6): every control pressed and watched frame by frame instead (test/headless/controls.cjs)
const CTRL = process.env.CT_CTRL ? require("./controls.cjs") : null;
const W = path.join(__dirname, "..", "..");
const RECF = path.join(W, "rec/ct-recordings.json.gz"), STUB = !fs.existsSync(RECF);
const STUB_T = ["what it is and how it works", "a beginner's tutorial", "common mistakes to avoid", "the official documentation", "examples from real projects", "frequently asked questions", "a deep dive for experts", "how it compares with the alternatives", "tips and tricks", "troubleshooting step by step"];
const STUB_S = ["Start here if you are new.", "Written by the maintainers.", "Benchmarks on three machines.", "Answers from the community forum.", "Video walkthrough with a transcript.", "Updated for the latest release.", "Includes a printable cheat sheet.", "Ten pitfalls and how to spot them.", "A history of the project.", "Copy-paste snippets for every case.", "Opinionated, with sources.", "Compared side by side in a table."];
const stubRec = (qs) => ({
  css: {},
  page: '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style id="degoog-custom-css"></style></head><body><div id="results-page">' +
    '<div id="results-header"></div><div id="results-tabs"></div><div id="results-layout"><div id="results-main"><div id="at-a-glance"></div>' +
    '<div id="results-list"></div></div><div id="sidebar-col"><div id="results-sidebar"></div></div></div></div></body></html>',
  // titles differ enough that they don't fold as copies of each other (the list then looks like a real page)
  searches: qs.map((q) => ({ q, results: Array.from({ length: 30 }, (_, i) => ({ title: `${q}: ${STUB_T[i % STUB_T.length]}${i >= STUB_T.length ? ` (${["guide", "notes", "faq"][Math.floor(i / STUB_T.length) - 1]})` : ""} - Site ${i % 9}`,
    url: `https://www.site${i % 9}-${["docs", "blog", "wiki"][i % 3]}.com/${q.replace(/\W+/g, "-")}-${STUB_T[i % STUB_T.length].replace(/\W+/g, "-")}-p${i}`, snippet: `${STUB_S[i % STUB_S.length]} ${STUB_S[(i * 7 + 3) % STUB_S.length]} (${q}, ${2000 + i}).`,
    publishedDate: i % 4 ? "" : "2026-10-0" + ((i % 9) + 1), sources: ["bing", "startpage"].slice(0, 1 + (i % 2)) }))
    // page 2 repeats page 1's first result (a tracking-tag copy): it folds, so the bottom "N folded" row is drawn and
    // checked on every case (v221)
    .flatMap((r, i, a) => (i === a.length - 1 ? [r, { ...a[0], url: a[0].url + "?utm_source=again" }] : [r]))
    // v288 (task 24): the song case has its lyrics page among the results (the card's Lyrics action targets it)
    .map((r, i) => (q === "bohemian rhapsody" && i === 2 ? { ...r, title: "Queen – Bohemian Rhapsody Lyrics | Genius Lyrics", url: "https://genius.com/Queen-bohemian-rhapsody-lyrics" } : r))
    // task 175: the card cases' results say what the thing is (like real ones do), so the card shows (CT.kpAgree) and
    // the picture card is drawn and checked at both widths
    .map((r, i) => (STUB_KIND[q] && i < 5 ? { ...r, snippet: `${r.snippet} ${STUB_KIND[q]}` } : r)) })),
});
const STUB_KIND = { "taylor swift": "The American singer-songwriter.", "bohemian rhapsody": "The 1975 single by Queen.", "golden gate bridge": "The suspension bridge in San Francisco." };
if (STUB) process.env.CT_HEADER = "1";
const TPL = fs.readFileSync(path.join(W, "test/fixtures/result.html"), "utf8");
const CODE = fs.readFileSync(path.join(W, "files/ct-page.js"), "utf8");
const CSS = fs.readFileSync(path.join(W, "files/custom.css"), "utf8");
const PSL = fs.readFileSync(path.join(W, "psl.enc"), "utf8").trim();
const HDR = fs.readFileSync(path.join(W, "test/fixtures/header.html"), "utf8");
const BASECSS = process.env.CT_BASECSS === "0" ? "" : process.env.CT_BASECSS ? fs.readFileSync(process.env.CT_BASECSS, "utf8") : STUB ? zlib.gunzipSync(fs.readFileSync(path.join(W, "test/fixtures/degoog-theme.css.gz"))).toString("utf8") : "";
const out = process.argv[2] || ".";
// Pictures (thumbnails, favicons) answer with a real 200x120 PNG: this sandbox can't reach the user's image proxy,
// and a failing picture makes degoog's own onerror hide its frame, which is a shift this check isn't about
const PNG = (() => {
  const w = 200, h = 120, raw = Buffer.alloc((w * 3 + 1) * h, 0x70);
  for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
})();
// CT_CASES="a|b" picks other recorded searches (answer card, AI spot...). AI-worded ones get ai-summary "set up" and
// a panel arriving 300 ms after the results (then its text 300 ms later), like degoog's slot stream.
const CASES = process.env.CT_CASES ? process.env.CT_CASES.split("|") : ["react useEffect cleanup", "attention is all you need pdf", "how to reset airpods", "best mechanical keyboard reddit", "apple support", "python"];
// Tabs checked (CT_TABS="web|news" to narrow): every tab whose results use degoog's result markup, so the stub's results
// are what that tab really shows. Forums, News and Science run their own passes (grouping per community, news cards,
// folds) on that markup; Images and Videos draw their own cards from templates the stub doesn't have, so they'd only be
// checking made-up markup and are left out.
const TABS = process.env.CT_TABS ? process.env.CT_TABS.split("|") : ["web", "forums", "news", "science"];
const TEAM_Q = /^(?:the )?(?:(?:arizona|atlanta|baltimore|buffalo|carolina|chicago|cincinnati|cleveland|dallas|denver|detroit|green bay|houston|indianapolis|jacksonville|kansas city|las vegas|los angeles|miami|minnesota|new england|new orleans|new york|philadelphia|pittsburgh|san francisco|seattle|tampa bay|tennessee|washington) )?(?:cardinals|falcons|ravens|bills|panthers|bears|bengals|browns|cowboys|broncos|lions|packers|texans|colts|jaguars|chiefs|raiders|chargers|rams|dolphins|vikings|patriots|saints|giants|jets|eagles|steelers|49ers|seahawks|buccaneers|titans|commanders|bucs)(?: (?:score|schedule|game|roster|standings))?$/i; // the searches that name a team
const REC = STUB ? stubRec(CASES) : JSON.parse(zlib.gunzipSync(fs.readFileSync(RECF)));
const AI_CASE = /^(why|.* vs .*|best laptop)/;
// Knowledge card data for the card cases (bridge answer; for a named thing it also comes with the results, v140)
const KPD0 = (q) => (q === "python" ? { kp: { alts: [{ label: "Python", desc: "general-purpose programming language" }, { label: "Python", desc: "genus of reptiles" }, { label: "Pythonidae", desc: "family of snakes" }, { label: "Python", desc: "Greek mythological serpent" }, { label: "Python", desc: "roller coaster at Efteling" }, { label: "Python", desc: "air-to-air missile family" }, { label: "Python", desc: "Monty Python comedy group" }, { label: "Python", desc: "1950s American sports car" }, { label: "Python", desc: "Colt revolver model" }, { label: "Python", desc: "village in Hungary" }, { label: "Python", desc: "2000 American horror film" }, { label: "Python", desc: "Python (Ford prototype)" }] } } : { kp: q === "bohemian rhapsody" ? { qid: "Q187745", title: "Bohemian Rhapsody", name: "Bohemian Rhapsody", type: "song", desc: "1975 single by Queen", extract: "Bohemian Rhapsody is a song by the British rock band Queen.", facts: [{ k: "Artist", v: "Queen" }, { k: "Album", v: "A Night at the Opera" }, { k: "Released", v: "1975" }, { k: "Length", v: "5:55" }] } : q === "golden gate bridge" ? { qid: "Q44440", title: "Golden Gate Bridge", name: "Golden Gate Bridge", type: "structure", desc: "suspension bridge in San Francisco, California, US", extract: "The Golden Gate Bridge is a suspension bridge spanning the Golden Gate, the one-mile-wide strait connecting San Francisco Bay and the Pacific Ocean.", facts: [{ k: "Location", v: "San Francisco" }, { k: "Height", v: "227 m (746 ft)" }, { k: "Opened", v: "May 27, 1937" }, { k: "Architect", v: "Irving Morrow" }], photo: "/kp-ggb.png", p18: true } : { qid: "Q26876", title: "Taylor Swift", name: "Taylor Swift", type: "person", desc: "American singer-songwriter (born 1989)", extract: "Taylor Alison Swift is an American singer-songwriter. Known for her autobiographical songwriting, artistic versatility and cultural impact, Swift is one of the best-selling music artists of all time.", facts: [{ k: "Born", v: "Dec 13, 1989" }, { k: "Occupation", v: "singer-songwriter, record producer" }], photo: "/kp-ts.png" } });
// stub results: their site0 stands for the thing's own site (backs the card up, like a Wikipedia result would)
// task 175: the card cases are kinds whose pictures passed the picture probe (pk), so the picture card is drawn and
// checked at 390 and 1280 (its picture: the PC's thumbnail route, which the stub doesn't serve = the frame alone)
const KPD = (q) => { const d = KPD0(q); return STUB && d.kp && d.kp.title ? { kp: { ...d.kp, hosts: ["site0-docs.com"], pk: ["person", "song", "place"], p18: true, photo: "/api/proxy/image?url=https%3A%2F%2Fupload.example.org%2Fp.jpg&sig=stub" } } : d; };
// The page as the server sends it, minus every script (degoog's app.js isn't here; results are inserted below),
// with its stylesheets inlined from the recording and this build's custom CSS
const page = (q) => {
  let h = String(REC.page).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
  h = h.replace(/<link[^>]*rel="(?:modulepreload|preload|manifest|icon|search)"[^>]*>/gi, "");
  h = h.replace(/<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/gi, (m, href) => (REC.css[href] ? `<style>${REC.css[href]}</style>` : ""));
  h = h.replace(/<style id="degoog-custom-css">[\s\S]*?<\/style>/, () => `<style id="degoog-custom-css">${CSS}</style>`);
  // CT_BASECSS=<file>: degoog's real compiled CSS (npx sass --load-path=<degoog>/src/styles <degoog>/src/styles/style.scss)
  // under ours, so the stub page lays out like degoog (gaps, the phone column), not as bare HTML
  // Task 363: without CT_BASECSS the stub gets degoog's own compiled theme CSS, as the PC's degoog served it
  // (test/fixtures/degoog-theme.css.gz = /public/themes/degoog-theme/style.css of degoog 1.2.0), so sizes, taps and
  // gaps are the real ones (the gap under the pills passed its test for weeks on bare HTML while 44 px stood on the
  // screen). CT_BASECSS=0 = bare HTML as before. Its fonts aren't kept (350-530 KB each): text falls back to Arial.
  if (BASECSS) h = h.replace("<head>", () => `<head><style id="ct-basecss">${BASECSS}</style>`);
  const ai = AI_CASE.test(q) || process.env.CT_AIW ? `localStorage.setItem("ct-sites-auto", ${JSON.stringify(JSON.stringify({ auto: [], seo: false, ai: { on: true } }))});` : "";
  // A search the user opened the Images tab for (recorded image results exist for it): the images row case
  const qh = (x) => { let h = 2166136261; for (const c of x) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
  const vis = REC.searches.some((x) => x.type === "images" && x.q === q) ? `localStorage.setItem("ct-visual", ${JSON.stringify(JSON.stringify({ [qh(q)]: Date.now() }))});` : "";
  // v160 ⚑: the card's data with the results (inline.js __ctKPW), so the card goes in on top in the pass that draws them
  const kd = KPD(q).kp, kpw = kd && kd.title && /^(golden gate bridge|taylor swift|bohemian rhapsody)$/.test(q) ? `window.__ctKPW=new Map([[${JSON.stringify(q.toLowerCase())},${JSON.stringify(kd)}]]);` : "";
  // Task 371: the server names a team only for a search about one (server/11 ctTeam, from teamNow's lists): the score card's
  // spot is held for those searches only, so every other search is seen as he sees it (it was set for every search)
  const TEAMW = (x) => (TEAM_Q.test(x.trim()) ? `window.__ctTEAMW=new Map([[${JSON.stringify(x.trim().toLowerCase())},"NFL · Steelers"]]);` : "");
  const boot = `<script>window.CT_PSL=${JSON.stringify(PSL)};window.__cls=0;${TEAMW(q)}${ai}${vis}${kpw}</script>`;
  const mod = `<script type="module">const __PLUGIN_ID__="clean-titles";\n${CODE.replace(/<\/script/gi, "<\\/script")}\n</script>`;
  return h.replace("</body>", () => `${boot}${mod}</body>`);
};
// CT_SAME=1 (task 69): the same search must draw the same page. Every visible box and its text inside the results page
// is listed with its place; the list after a reload, after a resize / rotate and back, after a background/return and
// after tapping a control twice must be the list the first load had. Any line that differs is printed (0 = pass).
// Widths 390 (iPhone touch + user agent, in Chromium), 1280, 1920; CT_W, CT_TABS, CT_CASES narrow it. Run by check.sh.
const snap = (p) => p.evaluate(async () => {
  scrollTo(0, 0);
  for (const e of document.querySelectorAll("*")) if (e.scrollLeft) e.scrollLeft = 0;
  document.activeElement && document.activeElement.blur();
  await new Promise((r) => setTimeout(r, 500));
  const out = [], root = document.getElementById("results-page");
  for (const e of root.querySelectorAll("*")) {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (!r.width || !r.height || cs.visibility === "hidden" || e.closest("svg") !== null && e.tagName !== "svg") continue;
    const t = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).join(" ").trim().slice(0, 40);
    out.push(`${e.tagName.toLowerCase()}.${String(e.getAttribute("class") || "").replace(/\bct-copied\b/, "").trim().split(/\s+/).sort().join(".")  /* ct-copied = the tap feedback, gone after 1.5 s: not a layout difference */} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} ${t}`);
  }
  return out;
});
const differ = (a, b) => {
  const count = (l) => l.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
  const A = count(a), B = count(b), out = [];
  for (const [x, n] of A) if ((B.get(x) || 0) < n) out.push(`- ${x}`);
  for (const [x, n] of B) if ((A.get(x) || 0) < n) out.push(`+ ${x}`);
  return out;
};
// long enough for the page's own late asks; degoog's AI slot stream is not part of this mode
const settle = (p) => p.waitForTimeout(1500);
async function sameness(p, load, width, slow, page2, oneWay) {
  const found = [];
  const check = async (what, base) => { const d = differ(base, await snap(p)); if (d.length) found.push(`${what}: ${d.length} lines\n    ${d.slice(0, Number(process.env.CT_SAME_N || 6)).join("\n    ")}`); };
  await settle(p);
  const first = await snap(p);
  await load(); await settle(p);
  await check("reload", first);
  slow(1); await load(); await settle(p); await settle(p); slow(0);
  await check("slow network reload", first);
  await p.evaluate(() => scrollTo(0, 600)); await p.waitForTimeout(200);
  await load(); await settle(p);
  await check("scrolled then reload", first);
  // endless scroll's next page: everything after it is compared on the whole list
  await page2(); await settle(p);
  const base = await snap(p), h = 900;
  for (const [what, w2, h2] of [["narrower and back", Math.max(320, Math.round(width * 0.7)), h], ["wider and back", Math.round(width * 1.4), h], ["rotate and back", h, width], ["keyboard and back", width, 420]]) {
    await p.setViewportSize({ width: w2, height: h2 }); await p.waitForTimeout(400);
    await p.setViewportSize({ width, height: h });
    await check(what, base);
  }
  await p.evaluate(async () => {
    const set = (v) => { Object.defineProperty(document, "visibilityState", { value: v, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); };
    set("hidden"); await new Promise((r) => setTimeout(r, 200)); set("visible");
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  await check("background and return", base);
  // each control: tap, tap again, the page is back. A control = anything of ours that is a button or opens something
  const SEL = '#results-page button[class*="ct-"], #results-page [class*="ct-"][role="button"], #results-page [class*="ct-"][aria-expanded], .ct-fold, .ct-fold-b, .ct-snip-more .ct-snip, .ct-more';
  // one of each kind (its class), the first one shown
  const picks = await p.$$eval(SEL, (l) => { const seen = new Map(); l.forEach((e, i) => { const k = `${e.tagName.toLowerCase()}.${String(e.className).trim().split(/\s+/).join(".")}`; if (!seen.has(k) && e.getClientRects().length && !e.closest("a[href]")) seen.set(k, i); }); return [...seen]; });
  const done = new Set();
  for (const [key, i] of picks) {
    // Forums' "N more from <community>" only unrolls (v123, by design: no folding back)
    if (oneWay && key === "button.ct-fold-b") continue;
    const before = await snap(p);
    const name = await p.evaluate(async ([SEL, i]) => {
      const e = document.querySelectorAll(SEL)[i];
      if (!e || !e.getClientRects().length) return null;
      const name = `"${e.textContent.trim().slice(0, 30)}"`;
      e.click(); await new Promise((r) => setTimeout(r, 250));
      // the same control after the redraw (it may have been rebuilt); one that is gone is not a toggle
      const again = e.isConnected && e.getClientRects().length ? e : document.querySelectorAll(SEL)[i];
      if (!again) return null;
      again.click(); await new Promise((r) => setTimeout(r, 250));
      return name;
    }, [SEL, i]);
    if (!name) continue;
    done.add(key);
    await check(`tap twice ${key} ${name}`, before);
  }
  return found;
}
if (DEPS) {
  for (const f of Object.keys(require.cache)) DEPS.add(path.resolve(f));
  fs.writeFileSync(process.env.CT_DEPS, JSON.stringify([...DEPS]));
  process.exit(0);
}
if (CTRL) CTRL(chromium, out);
else (async () => {
  const browser = await chromium.launch(process.env.CT_CHROME ? { executablePath: process.env.CT_CHROME, args: ["--no-sandbox"] } : {});
  const rows = [];
  const SAME = !!process.env.CT_SAME, diffs = [];
  for (const width of SAME ? (process.env.CT_W ? process.env.CT_W.split("|").map(Number) : [390, 1280, 1920]) : process.env.CT_W ? process.env.CT_W.split("|").map(Number) : [390, 1280]) {
    for (const tab of TABS) for (const q of CASES) {
      const phone = SAME && width < 768 ? { isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" } : {};
      const ctxB = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1, ...phone });
      const p = await ctxB.newPage();
      const errors = [];
      // v221 (Alex: "this page is slowing down"): a redraw loop = DOM changes answering DOM changes without the browser
      // ever getting a turn. 200 such rounds in one go = fail; the page is emptied so the loop ends and the run goes on
      await p.addInitScript(() => {
        let n = 0;
        addEventListener("DOMContentLoaded", () => new MutationObserver((ms, mo) => {
          if (!n) setTimeout(() => { n = 0; });
          if (++n < 200) return;
          mo.disconnect();
          const t = ms[ms.length - 1].target;
          console.error(`clean-titles redraw loop at <${t.nodeName} ${t.className}> "${String(t.textContent).slice(0, 40)}"`);
          document.body.innerHTML = "";
        }).observe(document.body, { childList: true, subtree: true }));
      });
      p.on("pageerror", (e) => errors.push(String(e)));
      p.on("console", (m) => { if (m.type() === "error" && /clean-titles/.test(m.text())) errors.push(m.text()); if (/redraw loop/.test(m.text())) { console.log(`FAIL ${q} ${tab} ${width}: ${m.text()}`); process.exit(1); } });
      // CT_SAME's slow-network reload: pictures and side answers come late and in a scrambled order
      let lag = 0, nth = 0, aiwN = 0;
      await p.route("**/*", async (r) => {
        const u = new URL(r.request().url());
        if (lag && u.pathname !== "/search") await new Promise((res) => setTimeout(res, [900, 50, 600, 0, 300][nth++ % 5]));
        if (u.pathname === "/search") return r.fulfill({ status: 200, contentType: "text/html", body: page(q) });
        if (r.request().resourceType() === "image") return r.fulfill({ status: 200, contentType: "image/png", body: PNG });
        if (u.pathname === "/api/search" && u.searchParams.get("type") === "images") { const ir = REC.searches.find((x) => x.type === "images" && x.q === u.searchParams.get("q")); return r.fulfill({ status: ir ? 200 : 404, contentType: "application/json", body: JSON.stringify(ir ? { results: ir.results } : {}) }); }
        // Bridge answers for network-card cases (CMU), as degoog's /api/command returns them
        const body = r.request().postData() || "";
        const fx = { sports: { g: { state: "in", detail: "Q3 4:12", date: "2026-11-23T18:00Z", league: "NFL", play: "T.Watson pass short left to A.Cooper for 9 yards", away: { abbr: "CLE", score: "17", lines: ["7", "3", "7", "0"], record: "3-7", logo: "/logo-cle.png" }, home: { abbr: "PIT", score: "24", lines: ["10", "7", "7", "0"], winner: false, record: "7-3", logo: "/logo-pit.png" } } }, cmu: { c: { course: { name: "Introduction to Computer Systems", units: "12", prereqs: "15-122 and 21-127" }, fces: [["RAILING, BRIAN", 140, 4.3], ["GIBBONS, PHILLIP", 120, 4.2], ["O'HALLARON, DAVID", 90, 4.5], ["KESDEN, GREGORY", 60, 3.9]].map(([instructor, n, t]) => ({ year: 2026, semester: "spring", instructor, numRespondents: n, responseRate: "55%", hrsPerWeek: 14.3, rating: [0, 0, 0, 0, 0, 0, 0, t, 4.0], location: "Pittsburgh" })) } } };
        fx.kp = KPD(q);
        // v186 at a glance: the model's facts for a snippet case (the longest real shape: 8 facts), arriving after paint
        fx.glance = { a: { name: q.replace(/^(?:how tall is|when was) (?:the )?/, ""), type: "place", facts: [["Height", "330 m (1,083 ft)"], ["Completed", "March 31, 1889"], ["Visitors", "6.1 million a year"], ["Hours", "9:30–23:45 daily"], ["Summit ticket", "€35.30"], ["Architect", "Stephen Sauvestre"], ["Location", "Champ de Mars, Paris"], ["Steps", "1,665"]].map(([k, v]) => ({ k, v })), src: [0] } };
        // v188 formats: each case gets the format the canvas draws for its kind, at its longest real shape
        const GLF = {
          "react useEffect cleanup": { format: "steps", name: "", type: "", facts: [], steps: ["Return a function from the effect", "Clear timers and subscriptions in it", "React runs it before the next effect and on unmount", "Keep the dependency array exact", "Abort fetches with an AbortController", "Never call setState after unmount"], cmd: "npm install react@latest", ctx: "Runs before every re-run of the effect" },
          "how to reset airpods": { format: "steps", name: "", type: "", facts: [], steps: ["Put both AirPods in the case, close the lid 30 seconds", "Open the lid; on the iPhone: Settings › Bluetooth › Forget This Device", "Hold the case button about 15 seconds until the light flashes white", "Hold the open case next to the iPhone and tap Connect"], ctx: "About 1 minute" },
          "best mechanical keyboard": { format: "best", name: "Mechanical keyboards", type: "", facts: [], items: [{ t: "Keychron Q1 Max", note: "", n: 5 }, { t: "Logitech MX Mechanical", note: "office", n: 4 }, { t: "Wooting 80HE", note: "gaming", n: 3 }, { t: "NuPhy Air75", note: "low profile", n: 3 }, { t: "Razer BlackWidow V4", note: "", n: 2 }], of: 8 },
          "apple support": { format: "place", name: "Apple Support", type: "support site", facts: [{ k: "Phone", v: "1-800-275-2273" }, { k: "Hours", v: "24/7" }, { k: "Chat", v: "getsupport.apple.com/contact-us/chat-with-an-apple-advisor" }, { k: "Repairs", v: "Genius Bar" }], ctx: "Open now · 24 hours", sum: "Apple's help for iPhone, Mac, iPad and more, by chat, phone or in store." },
          "python": { format: "software", name: "Python", type: "programming language", facts: [{ k: "Latest", v: "3.14.1" }, { k: "License", v: "PSF" }, { k: "Runs on", v: "Windows, macOS, Linux" }, { k: "First", v: "1991" }], cmd: "winget install Python.Python.3.14", sum: "A high-level general-purpose programming language." },
          "is coffee bad for you": { format: "contested", name: "", type: "", facts: [], lead: "Mostly yes", pro: "Self-attention alone matches recurrent models on translation at a fraction of the training cost", con: "Later work shows quadratic cost limits long inputs", n: 5, of: 7 },
        };
        if (GLF[q]) { fx.glance = { a: GLF[q] }; delete fx.sports; } // the top box is the first thing under the tabs
        // v282 (task 42): the streamed AI answer for a search with no card, at its size's longest real shape
        const AIWT = {
          short: "The Eiffel Tower is 330 m (1,083 ft) tall, antennas included. It was the tallest structure in the world until the Chrysler Building passed it in 1930.",
          medium: "Mechanical keyboards use a separate switch under every key, so each press is consistent, durable and easy to repair or customise.\n- Linear switches feel smooth and suit gaming\n- Tactile switches give a bump that suits typing\n- Hot-swap boards let you change switches without soldering\nMost buyers start with a 75% layout: compact, but it keeps the arrow and function keys.",
          steps: "Resetting clears the pairing so they connect again like new.\n1. Put both AirPods in the case and close the lid for 30 seconds\n2. Open the lid and keep the case near your iPhone\n3. On the iPhone open Settings, then Bluetooth\n4. Tap the info button next to your AirPods\n5. Tap Forget This Device and confirm\n6. Hold the button on the back of the case for about 15 seconds\n7. Wait for the light to flash amber, then white\n8. Open the lid next to the iPhone and follow the setup steps",
        };
        fx.aiw = { t: AIWT[/^(?:how to|react useeffect)/i.test(q) ? "steps" : /^(?:how tall|when was|is )/i.test(q) ? "short" : "medium"], d: 1, x: 0 };
        // task 368: the gate says yes from the search words (the box is drawn with the results); CT_AIW=<file.json>
        // {search: answer text}: that answer instead, streamed 25 characters at a time (half-written link marks included)
        fx.aiwg = { g: 1 };
        const AIWF = process.env.CT_AIW ? JSON.parse(fs.readFileSync(process.env.CT_AIW, "utf8")) : null;
        if (AIWF && AIWF[q] === null) fx.aiwg = { g: 0 }; // null: the gate says no
        if (AIWF && AIWF[q] != null) { fx.aiw = { t: AIWF[q], d: 1, x: 0, s: "medium" }; delete fx.sports; delete fx.glance; } // no card takes its place
        if (/^(golden gate bridge|taylor swift|bohemian rhapsody)$/.test(q)) delete fx.sports; // the card cases: the card is the first thing under the tabs
        // CT_FIX=1: the server corrected the search ("Showing results for"), with related searches
        if (process.env.CT_FIX) fx.fix = { fix: q, related: ["one related search", "another related search", "a third one"] };
        // CT_NX=1 (task 370): the typo answer carries the searches people type next, for the pills after the meanings
        if (process.env.CT_NX) fx.fix = { ...(fx.fix || { fix: null, words: [] }), nx: [`${q} price`, `${q} near me`, `${q} history`, `${q} vs`] };
        const m = /!cleantitles bridge (\w+)/.exec(body);
        if (u.pathname === "/api/command" && m && m[1] === "aiw" && process.env.CT_AIW && fx.aiw) { const t = fx.aiw.t, k = (aiwN = (aiwN || 0) + 1), end = Math.min(t.length, 25 * k); await new Promise((x) => setTimeout(x, 120)); return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ html: JSON.stringify({ ...fx.aiw, t: t.slice(0, end), d: end >= t.length ? 1 : 0 }).replace(/&/g, "&amp;").replace(/</g, "&lt;") }) }); }
        if (u.pathname === "/api/command" && m && fx[m[1]]) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ html: JSON.stringify(fx[m[1]]).replace(/&/g, "&amp;").replace(/</g, "&lt;") }) });
        return r.fulfill({ status: 404, body: "" }); // bridge, commands, fonts: unavailable
      });
      let html2 = "";
      const load = async () => {
      await p.goto(`https://degoog.local/search?q=${encodeURIComponent(q)}${tab === "web" ? "" : `&type=${tab}`}`);
      if (SAME) await p.waitForTimeout(400); // results come after the page's early asks, as on degoog
      const res = REC.searches.find((x) => x.q === q && !x.type).results;
      // The first 20 results come with the search; the rest arrive as endless scroll's page 2 (below)
      const html = res.slice(0, 20).map((r, i) => render(TPL, ctx(r, i))).join("");
      html2 = res.slice(20).map((r, i) => render(TPL, ctx(r, i + 20))).join("");
      // Results view on (app.js would do this), then the one insert degoog makes
      // CT_HEADER=1: degoog's header (logo, search bar, gear) and tab row from its own templates, which app.js
      // would render (the recorded page has them empty), to check the header layout
      if (process.env.CT_HEADER) await p.evaluate(({ hdr, q, tab }) => {
        const h = document.getElementById("results-header"); if (h) h.innerHTML = hdr;
        const i = document.getElementById("results-search-input"); if (i) i.value = q;
        const c = document.getElementById("results-search-clear-btn"); if (c) c.style.display = "";
        const t = document.getElementById("results-tabs");
        if (t) t.innerHTML = ["Web", "Images", "Videos", "Forums", "News", "Science"].map((x, k) => { const type = k ? `tab:engine:${x.toLowerCase()}` : "web"; return `<div class="results-tab degoog-tab${(k ? x.toLowerCase() : "web") === tab ? " active" : ""}" data-type="${type}">${x}</div>`; }).join("") + '<div class="tools-wrap" id="tools-bar" style="display:none"></div>';
      }, { hdr: HDR, q, tab });
      const n = await p.evaluate(async ([html, more, aiw]) => {
        document.querySelectorAll("#results-page, #search-results, .results-page").forEach((e) => { e.style.display = ""; e.hidden = false; });
        document.body.classList.add("has-results");
        // Fonts settle first (they 404 here; the browser would otherwise swap to the fallback mid-check and every
        // line of text would re-flow, which is a font effect, not the plugin's)
        await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})));
        await document.fonts.ready;
        document.getElementById("results-list").innerHTML = html;
        // degoog sets up endless scroll in the same task as the first results (setupInfinite): its "more" line is
        // under the list from the start while another page can come (v199: the folded row waits for it to go)
        if (more) { const s0 = document.createElement("div"); s0.className = "degoog-infinite"; document.getElementById("results-list").after(s0); }
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        window.__shifts = [];
        // CT_AIW (task 368): from the results' insert on, every 25 ms, the first result's top (in the layout: the results'
        // own fade-in slide, ctEnter, is a transform and left out) and the AI box's height
        if (aiw) { window.__aiwS = []; const iv = setInterval(() => { const f = document.querySelector("#results-list .result-item:not([style*=none])"), b = document.querySelector("#at-a-glance .ct-aiw"); const ty = (e) => { let y = 0; for (let x = e; x; x = x.parentElement) { const t = getComputedStyle(x).transform; if (t && t !== "none") y += new DOMMatrix(t).m42; } return y; }; window.__aiwS.push([f ? Math.round(f.getBoundingClientRect().top + scrollY - ty(f)) : -1, b ? Math.round(b.getBoundingClientRect().height) : 0, b ? b.textContent.length : 0]); if (window.__aiwS.length > 400) clearInterval(iv); }, 25); }
        const t0 = performance.now();
        const name = (n) => !n ? "?" : n.nodeType !== 1 ? `#text in ${name(n.parentElement)}` : `${n.tagName.toLowerCase()}${n.id ? "#" + n.id : ""}${n.className && typeof n.className === "string" ? "." + n.className.trim().split(/\s+/).join(".") : ""}`;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__cls += e.value; window.__shifts.push(`${Math.round(e.startTime - t0)}ms ${e.value.toFixed(5)} ${e.sources.map((s) => `${name(s.node)} ${s.previousRect.y}->${s.currentRect.y} h${s.previousRect.height}->${s.currentRect.height}`).join(" | ")}`); } }).observe({ type: "layout-shift" });
        return document.querySelectorAll("#results-list .result-item").length;
      }, [html, !!html2, !!process.env.CT_AIW]);
      return { n, more: !!html2 };
      };
      const { n } = await load();
      if (SAME) { for (const d of await sameness(p, load, width, (v) => { lag = v; }, async () => { if (html2) await p.evaluate((h) => document.getElementById("results-list").insertAdjacentHTML("beforeend", h), html2); }, tab === "forums")) { diffs.push(d); console.log(`SAME ${q} ${tab} ${width}: ${d}`); } if (errors.length) diffs.push(`${q} ${tab} ${width}: ${errors[0]}`); await ctxB.close(); continue; }
      // degoog's own glance placeholder (search-utils _showGlanceSkeleton on the slot stream's "pending"), then its sweep
      // when no panel came (clear): v153 ⚑, it showed 4 grey lines under the tabs and the results jumped ~160 px up
      await p.evaluate(async (ai) => {
        const g = document.getElementById("at-a-glance");
        if (!g) return;
        const sk = document.createElement("div");
        sk.className = "glance-box";
        sk.innerHTML = '<div class="skeleton-glance">' + ["title", "snippet", "snippet", "snippet-short"].map((v) => `<div class="skeleton-line skeleton-line--${v}"></div>`).join("") + "</div>";
        g.append(sk);
        await new Promise((r) => setTimeout(r, 300));
        if (!ai) sk.remove();
      }, AI_CASE.test(q));
      if (AI_CASE.test(q)) await p.evaluate(async () => {
        await new Promise((r) => setTimeout(r, 300));
        const g = document.getElementById("at-a-glance");
        if ([...g.children].every((c) => c.getAttribute("data-slot-order") === null)) [...g.children].forEach((c) => { if (!c.classList.contains("ct-ai")) c.remove(); });
        const w = document.createElement("div");
        w.className = "results-slot-panel degoog-panel degoog-panel--slot degoog-panel--stack-item"; w.setAttribute("data-slot-order", "0");
        w.innerHTML = '<div class="results-slot-panel-body degoog-panel--slot-body degoog-panel--slot-body-padded"><div class="glance-ai degoog-panel degoog-panel--slot"><div class="glance-ai-head"><div class="glance-ai-title"><span>AI Summary</span></div></div><div class="glance-ai-summary-wrap"><div class="glance-ai-body glance-ai-body--clamped"><div class="glance-snippet glance-ai-stream degoog-text degoog-text--md" data-state="pending"><div class="skeleton-glance glance-ai-skeleton"><div class="skeleton-line"></div><div class="skeleton-line"></div></div></div></div><button class="glance-ai-expand" type="button">Read more</button></div><div class="glance-ai-chat" hidden></div></div></div>';
        g.append(w);
        await new Promise((r) => setTimeout(r, 300));
        const t = w.querySelector(".glance-ai-stream");
        t.dataset.state = "done";
        t.innerHTML = "<p>The sky looks blue because air molecules scatter short blue wavelengths of sunlight much more than long red ones (Rayleigh scattering). At sunset light crosses more air, so the blue is scattered away and reds and oranges remain.</p><ul><li>Rayleigh scattering</li><li>Violet is absorbed high up</li></ul>";
      });
      await p.evaluate(async () => {
        await new Promise((r) => setTimeout(r, 200));
        const sb = document.getElementById("results-sidebar");
        if (sb) { const a = document.createElement("div"); a.className = "sidebar-accordion degoog-accordion open"; a.setAttribute("data-slot-order", "0"); a.innerHTML = '<div class="degoog-accordion-body"><div class="wiki-card"><div class="wiki-overview"><a class="wiki-title" href="#">Wiki</a><p class="wiki-desc">desc</p><p class="wiki-extract">Some long extract text that would take room.</p></div></div></div>'; sb.prepend(a); }
      });
      // CT_AIW (task 368): from the results' first paint until the streamed answer is done, the first result's top and
      // the AI box's height, every 50 ms: nothing below the box may move ("AIWMOVE ... moved 0")
      if (process.env.CT_AIW) console.log("AIWMOVE", q, width, JSON.stringify(await p.evaluate(async (open) => {
        await new Promise((r) => setTimeout(r, 6000));
        const S = window.__aiwS.filter((x) => x[0] >= 0), tops = S.map((x) => x[0]), hs = S.map((x) => x[1]);
        const links = [...document.querySelectorAll("#at-a-glance .ct-aiw a")].map((a) => `${a.textContent} -> ${a.getAttribute("href")}`);
        return { n: S.length, moved: Math.max(...tops) - Math.min(...tops), top: [Math.min(...tops), Math.max(...tops)], box: [Math.min(...hs), Math.max(...hs)], chars: [S[0] && S[0][2], S[S.length - 1][2]], steps: S.map((x, i) => (i && (x[0] !== S[i - 1][0] || x[1] !== S[i - 1][1]) ? `${i * 25}ms top ${S[i - 1][0]}->${x[0]} box ${S[i - 1][1]}->${x[1]}` : "")).filter(Boolean).slice(0, 8), links, raw: /\]\(|\[\d/.test(document.querySelector("#at-a-glance")?.textContent || ""), opened: open && !!document.querySelector(".ct-aiw-more:not([hidden])") && (document.querySelector(".ct-aiw-more").click(), true) };
      }, !!process.env.CT_AIW_OPEN)));
      await p.waitForTimeout(1500);
      // Endless scroll, the way degoog does it (infinite-scroll.tsx): its sentinel under the list shows a "more results"
      // placeholder, then the next page goes in with one insertAdjacentHTML. Measured: the page passes for that page
      // (ms), and anything above it that was taken away or hidden ("lost": must stay 0, everything on top stays)
      const more = html2 ? await p.evaluate(async (html2) => {
        const L = document.getElementById("results-list"), main = document.getElementById("results-page") || document.body;
        const seen = (e) => e.getClientRects().length > 0;
        const before = [...main.querySelectorAll("#results-tabs > *, #at-a-glance > *, #results-sidebar > *, #results-list > *")].filter(seen);
        const pm0 = globalThis.__ctPass ? globalThis.__ctPass() : null;
        const sen = document.querySelector(".degoog-infinite") || document.createElement("div");
        sen.className = "degoog-infinite degoog-infinite--loading";
        sen.innerHTML = '<div class="degoog-infinite__skeleton"><div class="skeleton-results skeleton-results--more">' + '<div class="skeleton-card"><div class="skeleton-line"></div><div class="skeleton-line"></div></div>'.repeat(3) + "</div></div>";
        L.after(sen);
        // how far before the end of the list degoog starts loading: its watcher fires 320 px before the line's box
        const ahead = Math.round(sen.firstElementChild.getBoundingClientRect().top - sen.getBoundingClientRect().top + 320);
        await new Promise((r) => setTimeout(r, 300));
        sen.querySelector(".degoog-infinite__skeleton").remove(); sen.classList.remove("degoog-infinite--loading");
        L.insertAdjacentHTML("beforeend", html2);
        await new Promise((r) => setTimeout(r, 300));
        const pm1 = globalThis.__ctPass ? globalThis.__ctPass() : null;
        const ms = pm0 && pm1 ? Object.entries(pm1.ms).map(([k, v]) => [k, v - (pm0.ms[k] || 0)]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(", ") : "";
        const lost = before.filter((e) => !e.isConnected || !seen(e)).length;
        // v199: endless scroll runs out (degoog's teardownInfinite removes its line): the one folded row, if any
        // result was folded, goes at the very bottom ("end": last = there, mid = somewhere else, none)
        sen.remove();
        await new Promise((r) => setTimeout(r, 900));
        const er = document.querySelector(".ct-fold-end"), end = !er ? "none" : L.lastElementChild === er ? "last" : "mid";
        return { lost, ms, ahead, end };
      }, html2) : { lost: 0, ms: "", ahead: 0, end: "" };
      await p.mouse.wheel(0, 2500); await p.waitForTimeout(800);
      await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
      const r = await p.evaluate(() => ({ cls: window.__cls, shown: [...document.querySelectorAll("#results-list .result-item")].filter((e) => e.offsetParent).length, folds: document.querySelectorAll(".ct-fold").length, alts: document.querySelectorAll(".ct-alts").length, kp: (() => { const k = document.querySelector(".ct-kp"); if (!k || !k.offsetParent) return `none sw${document.documentElement.scrollWidth}`; const b = k.getBoundingClientRect(), f = document.querySelector("#results-list .result-item:not([style*=none])").getBoundingClientRect(); return `${Math.round(b.left)}-${Math.round(b.right)} top${Math.round(b.top - f.top)} vw${innerWidth} sw${document.documentElement.scrollWidth}`; })(), dates: document.querySelectorAll(".ct-date").length, shifts: window.__shifts }));
      // The meanings row (and any sideways row) with a real mouse: wheel over it, then click-drag it (v187 ⚑: "can't
      // scroll it on PC"). Prints scrollLeft before/after each, plus what's under the pointer; mw column = wheel/drag moved
      if (process.env.CT_MW !== "0") {
        const row = await p.$(".ct-mean");
        if (row) {
          const b = await row.boundingBox(), sl = () => p.evaluate(() => document.querySelector(".ct-mean").scrollLeft);
          const info = await p.evaluate(() => { const r = document.querySelector(".ct-mean"), bb = r.getBoundingClientRect(); const at = document.elementFromPoint(bb.left + bb.width / 2, bb.top + bb.height / 2); return { sw: r.scrollWidth, cw: r.clientWidth, w: Math.round(bb.width), ox: getComputedStyle(r).overflowX, parent: r.parentElement.id || r.parentElement.className, pw: r.parentElement.clientWidth, at: at && (at.className || at.tagName) }; });
          await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
          const s0 = await sl(); await p.mouse.wheel(0, 240); await p.waitForTimeout(150); const s1 = await sl();
          await p.evaluate(() => { document.querySelector(".ct-mean").scrollLeft = 0; });
          await p.mouse.move(b.x + b.width - 20, b.y + b.height / 2); await p.mouse.down(); await p.mouse.move(b.x + b.width - 120, b.y + b.height / 2, { steps: 8 }); await p.mouse.move(b.x + b.width - 220, b.y + b.height / 2, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(100);
          const s2 = await sl();
          const dbg = process.env.CT_MW === "dbg" ? await p.evaluate(() => { const r = document.querySelector(".ct-mean"); r.scrollLeft = 100; const a = r.scrollLeft; const e = new WheelEvent("wheel", { deltaY: 100, bubbles: true, cancelable: true }); r.firstElementChild.dispatchEvent(e); const cs = getComputedStyle(r); return { set100: a, prevented: e.defaultPrevented, after: r.scrollLeft, sb: cs.scrollBehavior, snap: cs.scrollSnapType, ov: cs.overflow, tr: cs.transform, kids: [...r.children].map((k) => getComputedStyle(k).flexShrink + "/" + k.getBoundingClientRect().width).slice(0, 3) }; }) : null;
          console.log("mw", q, tab, width, JSON.stringify({ ...info, wheel: [s0, s1], drag: s2, dbg }));
          // audit B10: two wheel handlers moved it twice the notch (240 -> 480)
          if (s1 - s0 > 241) errors.push(`meanings row moved ${s1 - s0} px for a 240 px wheel notch (two wheel handlers?)`);
          if (info.sw > info.cw + 1 && (s1 <= s0 || s2 <= 0)) errors.push(`meanings row didn't move with a mouse (wheel ${s0}->${s1}, drag ${s2})`);
        }
      }
      // v191 ⚑ (a fact's value ran under the next fact's key at 393 px): every top-box fact's drawn value and key stay
      // inside their own grid cell, closed and opened, on every case and width
      const tbo = await p.evaluate(async () => {
        const out = [];
        const chk = (st) => document.querySelectorAll(".ct-tb-f").forEach((f) => {
          if (!f.offsetParent) return;
          const c = f.getBoundingClientRect();
          for (const x of f.children) {
            let r = x.getBoundingClientRect(), right = r.right;
            if (getComputedStyle(x).overflow === "visible" && x.scrollWidth > x.clientWidth + 1) right = r.left + x.scrollWidth;
            // drawn part = the element itself unless it clips; text that a non-clipping value lets spill out counts
            if (right > c.right + 1) out.push(`${st} ${x.className || x.tagName} ${Math.round(right - c.right)}px past cell "${f.textContent.slice(0, 30)}"`);
          }
        });
        chk("closed");
        const s = document.querySelector(".ct-ans.ct-snip-more .ct-snip");
        if (s) { s.click(); await new Promise((r) => setTimeout(r, 200)); chk("open"); s.click(); await new Promise((r) => setTimeout(r, 100)); }
        return out;
      });
      // v222 (task 29): the top box holds no empty space: px between its bottom edge and the last thing drawn in it
      const blank = await p.evaluate(() => {
        const g = document.getElementById("at-a-glance");
        if (!g) return null;
        const boxes = [...g.children].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0);
        if (!boxes.length) return null;
        // task 175 / task 220: a box's 16 px padding is its designed frame (SPEC.md The picture card, The card: Ask a
        // follow-up, The AI answer), not blank space: the top box's own and that of the AI box at its end
        const frame = (e) => { let p = 0; for (let x = e; x; x = x.lastElementChild) { p += parseFloat(getComputedStyle(x).paddingBottom) || 0; if (!x.matches(".ct-ai, .ct-ans")) break; } return p; };
        const bottom = Math.max(...[...g.children].filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.getBoundingClientRect().bottom - frame(e)));
        let end = 0;
        const rg = document.createRange();
        for (const e of g.querySelectorAll("*")) {
          if (!e.getClientRects().length || getComputedStyle(e).visibility === "hidden") continue;
          let b = 0;
          if (e.matches("img, svg, button, input, .ct-ai-line, .ct-pc-btn, .ct-pc-pic, .ct-pc-face")) b = e.getBoundingClientRect().bottom + (e.matches(".ct-ai-line") ? 7 : 0);
          else for (const n of e.childNodes) if (n.nodeType === 3 && n.data.trim()) { rg.selectNodeContents(n); for (const r of rg.getClientRects()) b = Math.max(b, r.bottom); }
          if (b <= bottom + 1) end = Math.max(end, b);
        }
        return { px: Math.round(bottom - end), h: Math.round(bottom - Math.min(...boxes.map((r) => r.top))) };
      });
      if (blank && blank.px > 8) errors.push(`top box: ${blank.px}px blank (box ${blank.h}px)`);
      if (tbo.length) { console.log("tb-overlap", q, tab, width, JSON.stringify(tbo.slice(0, 4))); errors.push(`top box fact overlap: ${tbo[0]}`); }
      // Task 363: words glued together on the drawn page. A space at the edge of a flex or grid item is dropped (the item
      // is blockified), so "Only reddit.com results" + " ›" drew "results›". Every flex/grid box in the results page:
      // two neighbours on one line whose text has a space between them in the markup must be drawn apart.
      const glued = await p.evaluate(() => {
        const out = [], root = document.getElementById("results-page") || document.body;
        const edge = (n, end) => { if (n.nodeType === 3) return n.data; const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let t = "", x; while ((x = w.nextNode())) if (x.data.trim()) { if (!end) return x.data; t = x.data; } return t; };
        const box = (n, end) => { const r = document.createRange(); r.selectNodeContents(n); const l = [...r.getClientRects()].filter((b) => b.width > 0.5); return l.length ? l[end ? l.length - 1 : 0] : null; };
        for (const c of root.querySelectorAll("*")) {
          const d = getComputedStyle(c);
          if (!/flex|grid/.test(d.display) || /column/.test(d.flexDirection) && /flex/.test(d.display)) continue;
          const kids = [...c.childNodes].filter((n) => n.nodeType === 3 ? n.data.trim() : n.nodeType === 1 && n.getClientRects().length && getComputedStyle(n).visibility !== "hidden");
          for (let i = 1; i < kids.length; i++) {
            const ta = edge(kids[i - 1], true), tb = edge(kids[i], false);
            if (!ta.trim() || !tb.trim() || !(/\s$/.test(ta) || /^\s/.test(tb))) continue;
            const a = box(kids[i - 1], true), b = box(kids[i], false);
            if (!a || !b || Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) < 2 || b.left < a.left) continue;
            if (b.left - a.right < 1.5) out.push(`"${ta.trim().slice(-20)}|${tb.trim().slice(0, 12)}" in ${c.tagName.toLowerCase()}.${String(c.className).trim().split(/\s+/)[0]} (${(b.left - a.right).toFixed(1)} px apart)`);
          }
        }
        return out;
      });
      if (process.env.CT_TEAMCARD) console.log(`TEAMCARD ${q} ${tab} ${width}: ${await p.evaluate(() => [...document.querySelectorAll(".ct-ans")].some((a) => /NFL/.test(a.textContent)))}`);
      if (glued.length) { console.log("GLUED", q, tab, width, JSON.stringify(glued.slice(0, 4))); errors.push(`words glued: ${glued[0]}`); }
      if (process.env.CT_WIDE) console.log(q, width, await p.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => { const b = e.getBoundingClientRect(); if (!(b.right > innerWidth + 0.5 && b.width > 0)) return false; for (let x = e.parentElement; x; x = x.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(x).overflowX)) return false; return true; }).slice(0, 5).map((e) => `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().right)}`)));
      if (process.env.CT_HEADER) console.log(width, await p.evaluate(() => { const t0 = document.getElementById("ct-tools"); const t = t0; window.__d = t0 && [getComputedStyle(t0.parentElement).display, getComputedStyle(t0).display, t0.parentElement.id, getComputedStyle(t0).marginLeft]; console.log(JSON.stringify(window.__d)), tabs = document.getElementById("results-tabs"), bar = document.getElementById("results-search-bar"), g = document.getElementById("nav-settings-results"); const R = (e) => e ? (({ left, right, top, bottom }) => [left, right, top, bottom].map(Math.round))(e.getBoundingClientRect()) : null; return { tools: R(t), ml: t && getComputedStyle(t).marginLeft, tabs: R(tabs), tw: tabs && tabs.style.getPropertyValue("--ct-tabs-w"), d: window.__d, bar: R(bar), gear: R(g) }; }));
      // CT_AUDIT=1: geometry of every block the page shows (left text edge vs the result titles, vertical gaps
      // between neighbours, text wrapping where it shouldn't, anything past the right edge), for the design check
      if (process.env.CT_AUDIT) console.log(JSON.stringify({ q, width, a: await p.evaluate(() => {
        const vis = (e) => e && e.offsetParent && e.getBoundingClientRect().height > 0;
        const tl = (e) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.textContent.trim() && n.parentElement.offsetParent ? 1 : 3 }); const n = w.nextNode(); if (!n) return null; const r = document.createRange(); r.selectNodeContents(n); const b = r.getClientRects()[0]; return b ? Math.round(b.left) : null; };
        const t0 = [...document.querySelectorAll("#results-list .result-item .result-title")].find(vis);
        const X = t0 ? Math.round(t0.getBoundingClientRect().left) : null;
        const nm = (e) => e.id ? "#" + e.id : (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).filter((c) => !/^(degoog|ct-in)/.test(c)).slice(0, 2).join(".") : e.tagName.toLowerCase());
        const rows = [];
        const seq = [...document.querySelectorAll("#results-main > *, #at-a-glance > *, #results-list > *")].filter(vis).filter((e) => e.id !== "results-list" && e.id !== "at-a-glance");
        seq.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        let prev = null;
        for (const e of seq.slice(0, 16)) {
          const b = e.getBoundingClientRect();
          const t = e.classList.contains("result-item") ? (() => { const x = e.querySelector(".result-title"); return x ? Math.round(x.getBoundingClientRect().left) : tl(e); })() : tl(e);
          rows.push([nm(e), Math.round(b.top), Math.round(b.height), prev ? Math.round(b.top - prev.bottom) : null, t != null && X != null ? t - X : null]);
          prev = b;
        }
        const wrap = [...document.querySelectorAll("#results-main *")].filter((e) => vis(e) && getComputedStyle(e).whiteSpace === "nowrap" && getComputedStyle(e).display !== "inline" && e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) * 1.5).map((e) => nm(e) + "<" + nm(e.parentElement) + " h" + Math.round(e.getBoundingClientRect().height) + " lh" + getComputedStyle(e).lineHeight).slice(0, 5);
        const clipped = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o !== "visible" && p.getBoundingClientRect().right <= innerWidth + 0.5) return true; } return false; };
        const wide = [...document.querySelectorAll("#results-main *")].filter((e) => vis(e) && e.getBoundingClientRect().right > innerWidth + 0.5 && !clipped(e)).map((e) => nm(e) + "<" + nm(e.parentElement)).slice(0, 5);
        return { X, rows, wrap, wide };
      }) }));
      if (r.shifts.length) console.log(width, q, "\n  " + r.shifts.slice(0, 6).join("\n  "));
      delete r.shifts;
      const pm = await p.evaluate(() => (globalThis.__ctPass ? globalThis.__ctPass() : null));
      if (pm) { r.runs = pm.batches; r.ms = Object.values(pm.ms).reduce((a, b) => a + b, 0).toFixed(1); r.slow = Object.entries(pm.ms).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(", "); }
      const file = path.join(out, `${width}-${q.replace(/\W+/g, "_")}.png`);
      await p.screenshot({ path: file, fullPage: false });
      // v142 ⚑ (phone: results ~4000 px under the tabs): a box above the results that doesn't move with them (fixed
      // here; anything out of the results' flow) once made every gap pass push the page down again. Several batches
      // with such a box in the answer area: how far the results moved down (px; must stay ~0)
      const gap = await p.evaluate(async () => {
        const y0 = () => { const f = [...document.querySelectorAll("#results-list .result-item .result-url-row")].find((e) => e.getBoundingClientRect().height > 0); return f ? f.getBoundingClientRect().top + scrollY : 0; };
        const before = y0();
        const g = document.getElementById("at-a-glance"), L = document.getElementById("results-list");
        const x = document.createElement("div"); x.className = "skeleton-card"; x.textContent = "out of flow"; x.style.cssText = "position:fixed;top:0;left:0;height:20px;display:block";
        document.getElementById("results-layout").prepend(x);
        for (let i = 0; i < 6; i++) { const d = document.createElement("div"); d.className = "ct-probe"; (g || L).append(d); await new Promise((r) => setTimeout(r, 120)); }
        const moved = Math.round(y0() - before);
        x.remove(); document.querySelectorAll(".ct-probe").forEach((d) => d.remove());
        await new Promise((r) => setTimeout(r, 200));
        return moved;
      });
      // v146 ⚑ (blank band under the tabs, again, after scrolling, taps and the report box): the gap from the tab row to
      // the first thing with text or a picture under it, after each thing that once left a band: back to the top after
      // scrolling down, every fold opened, the results all hidden for a moment (regrouping) then back, the visible
      // height shrinking and growing (keyboard), an empty box going in and out above the results. Worst value kept.
      const firstGap = () => p.evaluate(() => {
        const t = document.getElementById("results-tabs"), lay = document.getElementById("results-layout");
        if (!t || !lay) return null;
        let top = Infinity;
        for (const e of lay.querySelectorAll("*")) {
          if (!(e.matches("img, svg, video, canvas") || [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()))) continue;
          const r = e.getBoundingClientRect();
          if (r.height > 0 && r.width > 0 && getComputedStyle(e).visibility !== "hidden" && r.top < top) top = r.top;
        }
        return top === Infinity ? null : Math.round(top - t.getBoundingClientRect().bottom);
      });
      const gaps = [];
      gaps.push(await firstGap());
      await p.evaluate(async () => { scrollTo(0, document.documentElement.scrollHeight); await new Promise((r) => setTimeout(r, 300)); scrollTo(0, 0); await new Promise((r) => setTimeout(r, 200)); });
      gaps.push(await firstGap());
      await p.evaluate(async () => { for (const b of document.querySelectorAll(".ct-fold-b, .ct-more")) { b.click(); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); await new Promise((r) => setTimeout(r, 200)); });
      gaps.push(await firstGap());
      await p.evaluate(async () => {
        const items = [...document.querySelectorAll("#results-list > *")].filter((e) => e.style.display !== "none");
        items.forEach((e) => (e.style.display = "none"));
        const d = document.createElement("div"); d.className = "ct-probe"; document.getElementById("results-list").append(d);
        await new Promise((r) => setTimeout(r, 120));
        items.forEach((e) => (e.style.display = "")); d.remove();
        const g = document.getElementById("at-a-glance"); if (g) { const x = document.createElement("div"); g.append(x); await new Promise((r) => setTimeout(r, 120)); x.remove(); }
        await new Promise((r) => setTimeout(r, 200));
      });
      gaps.push(await firstGap());
      // a push left over from a wrong measurement (any cause) is undone by the next measurement, never kept
      await p.evaluate(async () => { const l = document.getElementById("results-layout"); l.style.setProperty("--ct-top", "900px"); const g = document.getElementById("at-a-glance"); if (g) { const x = document.createElement("div"); g.append(x); await new Promise((r) => setTimeout(r, 100)); x.remove(); } await new Promise((r) => setTimeout(r, 200)); });
      gaps.push(await firstGap());
      await p.setViewportSize({ width, height: 392 }); await p.waitForTimeout(200); await p.setViewportSize({ width, height: 900 }); await p.waitForTimeout(300);
      gaps.push(await firstGap());
      const want = width < 768 ? 16 : 20, band = Math.max(...gaps.filter((x) => x != null).map((x) => Math.abs(x - gaps[0])));
      rows.push({ width, tab, q, results: n, box: blank ? `${blank.h}/${blank.px}` : "-", ...r, gap, band, gaps: gaps.join(" "), lost: more.lost, ahead: more.ahead, end: more.end, page2: more.ms, errors: errors.length ? errors.slice(0, 2) : 0 });
      await ctxB.close();
    }
  }
  await browser.close();
  if (SAME) { console.log(`same: ${diffs.length} differences`); process.exitCode = diffs.length ? 1 : 0; return; }
  console.table(rows);
  process.exitCode = rows.every((r) => r.cls === 0 && !r.errors && !r.lost && r.end !== "mid" && !(Math.abs(r.gap) > 8) && !(r.band > 8)) ? 0 : 1;
})();
