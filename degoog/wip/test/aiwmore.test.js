// Task 294 (task 288's overlap record): the AI box drew "Show more" on top of the answer's last shown line. In a real
// browser (headless Chrome, the built page script and custom.css, a long answer streamed in two parts), at a phone and a
// PC width, while the answer is being written and after: no line of the answer's text is under Show more, and Show
// more, the answer's text area and the follow-up field never move once painted (their own places from the first paint).
// Chrome and playwright-core are found the way check.sh finds them (CT_CHROME / CT_PW first); a missing one FAILS.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const W = path.join(import.meta.dir, "..");
const tmp = process.env.TMPDIR || os.tmpdir();
const pwDir = [process.env.CT_PW, path.join(W, "node_modules/playwright-core"), path.join(tmp, "ct-pw/node_modules/playwright-core"), "/tmp/ct-pw/node_modules/playwright-core", "/usr/lib/node_modules/playwright-core", "/opt/node22/lib/node_modules/playwright-core", "/opt/node22/lib/node_modules/playwright/node_modules/playwright-core"].find((d) => d && fs.existsSync(d));
const chrome = [process.env.CT_CHROME, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/opt/pw-browsers/chromium"].find((c) => c && fs.existsSync(c));
const CODE = fs.readFileSync(path.join(W, "files/ct-page.js"), "utf8");
const CSS = fs.readFileSync(path.join(W, "files/custom.css"), "utf8");
const TPL = fs.readFileSync(path.join(W, "test/fixtures/result.html"), "utf8");
const { render, ctx } = await import("./render.js");
const Q = "why is the sky blue";
const PART0 = "Sunlight is made of every colour, and as it passes through the air the gas molecules scatter the short blue waves far more than the long red ones. That scattered blue light reaches your eyes from every direction of the sky, so the whole sky looks blue. It is the same light that makes the sea look blue on a clear day, seen from far away, and the reason clouds, made of much bigger drops, stay white instead of blue.";
const FULL = `${PART0}\nViolet light scatters even more, but the sun sends less of it and our eyes are less sensitive to it, so blue wins.\n- At sunrise and sunset the light crosses much more air, so the blue is scattered away and reds and oranges are left\n- On a hazy or polluted day larger particles scatter all colours alike, which makes the sky paler and whiter\n- High in the mountains there is less air above you, so the sky looks a deeper, darker blue\nThe same effect, called Rayleigh scattering, is why distant hills look bluish and why the sky on Mars, with its thin dusty air, looks butterscotch by day and blue around the setting sun.`;
const PART = FULL.split(/\n/).slice(0, 3).join(String.fromCharCode(10)); // the half-written answer: past the box at both widths
const results = Array.from({ length: 10 }, (_, i) => ({ title: `Why the sky is blue ${i + 1} - Site ${i}`, url: `https://www.site${i}.com/sky-${i}`, snippet: "Light scattering explained with pictures and a short video, for school and for curious grown-ups." }));
const PAGE = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style id="degoog-custom-css"></style></head><body class="has-results"><div id="results-page">' +
  '<div id="results-header"></div><div id="results-tabs"></div><div id="results-layout"><div id="results-main"><div id="at-a-glance"></div>' +
  '<div id="results-list"></div></div><div id="sidebar-col"><div id="results-sidebar"></div></div></div></div></body></html>';
// every text line drawn inside the answer's visible area vs Show more's box; places of the parts that must stay put
const measure = () => {
  const w = document.querySelector(".ct-aiw"), tx = w && w.querySelector(".ct-aiw-text"), mo = w && w.querySelector(".ct-aiw-more");
  if (!tx || !mo) return null;
  const box = tx.getBoundingClientRect(), shown = getComputedStyle(mo).display !== "none" && getComputedStyle(mo).visibility !== "hidden";
  const m = mo.getBoundingClientRect(), rg = document.createRange(), over = [];
  const walk = document.createTreeWalker(tx, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    if (!n.data.trim()) continue;
    rg.selectNodeContents(n);
    for (const r of rg.getClientRects()) {
      const top = Math.max(r.top, box.top), bottom = Math.min(r.bottom, box.bottom); // the part the text area shows
      if (bottom - top < 1) continue;
      const h = Math.min(bottom, m.bottom) - Math.max(top, m.top), x = Math.min(r.right, m.right) - Math.max(r.left, m.left);
      if (shown && h > 1 && x > 1) over.push(`${Math.round(h)}px of "${n.data.trim().slice(0, 24)}"`);
    }
  }
  const fu = w.querySelector(".ct-aiw-ask").getBoundingClientRect();
  const o = w.getBoundingClientRect().top; // places inside the box (the page above it is not this test's)
  return { shown, over, more: Math.round(m.top - o), h: Math.round(w.getBoundingClientRect().height), text: [Math.round(box.top - o), Math.round(box.height)], field: Math.round(fu.top - o), wait: tx.classList.contains("ct-aiw-wait") };
};
const one = async (browser, vw, vh, phone, shots) => {
  const bctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone });
  const p = await bctx.newPage(), errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  let asks = 0, release = null;
  const gate = new Promise((r) => (release = r));
  await p.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === "/search") {
      const boot = `<script>localStorage.setItem("ct-sites-auto", ${JSON.stringify(JSON.stringify({ auto: [], seo: false, ai: { on: true } }))});</script>`;
      const mod = `<script type="module">const __PLUGIN_ID__="clean-titles";\n${CODE.replace(/<\/script/gi, "<\\/script")}\n</script>`;
      return r.fulfill({ status: 200, contentType: "text/html", body: PAGE.replace('<style id="degoog-custom-css"></style>', () => `<style id="degoog-custom-css">${CSS}</style>`).replace("</body>", () => `${boot}${mod}</body>`) });
    }
    const body = r.request().postData() || "";
    if (u.pathname === "/api/command" && /!cleantitles bridge aiw /.test(body)) {
      const n = asks++;
      if (n) await gate; // the second part waits until the half-written answer was measured
      const j = n ? { t: FULL, d: 1, x: 0 } : { t: PART, d: 0, x: 0 };
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ html: JSON.stringify(j).replace(/&/g, "&amp;").replace(/</g, "&lt;") }) });
    }
    return r.fulfill({ status: 404, body: "" });
  });
  await p.goto(`https://degoog.local/search?q=${encodeURIComponent(Q)}`);
  const at = {};
  // the box is reserved (loading lines) before the results are in: its first paint
  await p.waitForFunction(() => document.querySelector(".ct-aiw .ct-aiw-text.ct-aiw-wait"), null, { timeout: 8000 });
  await p.waitForTimeout(100);
  at.first = await p.evaluate(measure);
  await p.evaluate((html) => { document.getElementById("results-list").innerHTML = html; }, results.map((r, i) => render(TPL, ctx(r, i))).join(""));
  await p.waitForFunction(() => { const t = document.querySelector(".ct-aiw-text"); return t && !t.classList.contains("ct-aiw-wait"); }, null, { timeout: 8000 });
  await p.waitForTimeout(1500); // the words' fade-in
  at.writing = await p.evaluate(measure);
  if (shots) await p.screenshot({ path: path.join(shots, `${vw}-writing.png`) });
  release();
  await p.waitForFunction(() => document.querySelector(".ct-aiw.ct-aiw-done"), null, { timeout: 8000 });
  await p.mouse.move(vw - 2, vh - 2);
  await p.waitForTimeout(2500);
  at.done = await p.evaluate(measure);
  if (shots) await p.screenshot({ path: path.join(shots, `${vw}-done.png`) });
  await bctx.close();
  return { at, errors };
};
test("AI box: Show more never covers the answer's text and nothing moves, at 390 and 1280, writing and done", async () => {
  expect(pwDir ? "playwright-core" : "no playwright-core (set CT_PW)").toBe("playwright-core");
  expect(chrome ? "chrome" : "no Chrome (set CT_CHROME)").toBe("chrome");
  const { chromium } = await import(pwDir);
  const shots = process.env.CT_SHOTS || "";
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ executablePath: chrome, args: ["--no-sandbox"] });
  try {
    for (const [vw, vh, phone] of [[390, 844, true], [1280, 800, false]]) {
      const { at, errors } = await one(browser, vw, vh, phone, shots);
      if (process.env.CT_SHOTS) console.log(vw, JSON.stringify(at));
      expect(errors).toEqual([]);
      for (const s of ["writing", "done"]) {
        expect(at[s].shown).toBe(true); // the long answer is past the box's size: Show more is there
        expect({ vw, s, over: at[s].over }).toEqual({ vw, s, over: [] });
      }
      // their places from the first paint: the box's height, the text area and the follow-up field never move (so
      // nothing under the box does), and Show more stays where it first showed
      for (const s of ["writing", "done"]) expect({ vw, s, h: at[s].h, text: at[s].text, field: at[s].field }).toEqual({ vw, s, h: at.first.h, text: at.first.text, field: at.first.field });
      expect({ vw, more: at.done.more }).toEqual({ vw, more: at.writing.more });
    }
  } finally { await browser.close(); }
}, 60000);
