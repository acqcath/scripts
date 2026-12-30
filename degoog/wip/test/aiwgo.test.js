// Task 306 (phone report 2026-12-27: the finger landed on the ask form just beside the send arrow and nothing was sent):
// the arrow (button.ct-aiw-go, 32 px) takes taps over a 44 x 44 px area out to the field's edges, in the AI box and in the
// facts box's follow-up field, at 320, 393 and 430 px; the text field keeps every tap left of that area.
// Chrome and playwright-core are found the way check.sh finds them (CT_CHROME / CT_PW first); a missing one FAILS.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const W = path.join(import.meta.dir, "..");
const tmp = process.env.TMPDIR || os.tmpdir();
const pwDir = [process.env.CT_PW, path.join(W, "node_modules/playwright-core"), path.join(tmp, "ct-pw/node_modules/playwright-core"), "/tmp/ct-pw/node_modules/playwright-core", "/usr/lib/node_modules/playwright-core", "/opt/node22/lib/node_modules/playwright-core"].find((d) => d && fs.existsSync(d));
const chrome = [process.env.CT_CHROME, "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/opt/pw-browsers/chromium", ...((root) => { try { return fs.readdirSync(root).filter((d) => d.startsWith("chromium_headless_shell-")).map((d) => path.join(root, d, process.platform === "win32" ? "chrome-headless-shell-win64/chrome-headless-shell.exe" : "chrome-linux/headless_shell")); } catch { return []; } })(process.env.PLAYWRIGHT_BROWSERS_PATH || (process.platform === "win32" ? path.join(process.env.LOCALAPPDATA || "", "ms-playwright") : path.join(os.homedir(), ".cache/ms-playwright")))].find((c) => c && fs.existsSync(c));
const CSS = fs.readFileSync(path.join(W, "files/custom.css"), "utf8");
const FORM = '<form class="ct-aiw-ask"><input class="ct-aiw-in" type="text"><button class="ct-aiw-go" type="submit">↑</button></form>';
const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><style id="ct">${CSS.replace(/<\/style/gi, "")}</style></head><body style="margin:0">` +
  `<div class="ct-aiw" id="ai" style="padding:16px">${FORM}</div><div class="ct-fa" id="fa" style="padding:16px">${FORM}</div></body></html>`;
const probe = () => {
  const out = {};
  for (const id of ["ai", "fa"]) {
    const f = document.querySelector(`#${id} form`), fr = f.getBoundingClientRect(), b = f.querySelector("button"), br = b.getBoundingClientRect();
    const bad = [];
    // every tap in the form's right 44 px, top to bottom (the 44 x 44 around the arrow), lands on the arrow
    for (let x = fr.right - 43.5; x < fr.right; x += 2) for (let y = fr.top + 0.5; y < fr.bottom; y += 2) { const e = document.elementFromPoint(x, y); if (e !== b) bad.push([Math.round(x - fr.left), Math.round(y - fr.top), e && e.className]); }
    // taps over the text field's writing area (left of the arrow's area) stay on the field
    const inp = f.querySelector("input"), ir = inp.getBoundingClientRect(), stolen = [];
    for (let x = ir.left + 1; x < ir.right - 1; x += 4) { const e = document.elementFromPoint(x, ir.top + ir.height / 2); if (e !== inp) stolen.push(Math.round(x - fr.left)); }
    out[id] = { bad: bad.length, first: bad[0] || null, stolen, w: Math.round(br.width), h: Math.round(br.height), formH: Math.round(fr.height), right: Math.round(fr.right - br.right) };
  }
  return out;
};
test("the send arrow takes taps over 44 x 44 px, never from the text field (AI box and facts box, 320/393/430)", async () => {
  expect(pwDir ? "playwright-core" : "no playwright-core (set CT_PW)").toBe("playwright-core");
  expect(chrome ? "chrome" : "no Chrome (set CT_CHROME)").toBe("chrome");
  const { chromium } = await import(pwDir);
  const browser = await chromium.launch({ executablePath: chrome, args: ["--no-sandbox"] });
  try {
    for (const w of [320, 393, 430]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, hasTouch: true, isMobile: true });
      const p = await ctx.newPage();
      await p.setContent(PAGE);
      const r = await p.evaluate(probe);
      for (const id of ["ai", "fa"]) {
        expect({ w, id, bad: r[id].bad, first: r[id].first }).toEqual({ w, id, bad: 0, first: null });
        expect({ w, id, stolen: r[id].stolen }).toEqual({ w, id, stolen: [] });
        expect({ w, id, look: [r[id].w, r[id].h] }).toEqual({ w, id, look: [32, 32] }); // looks unchanged
      }
      await ctx.close();
    }
  } finally { await browser.close(); }
}, 60000);
