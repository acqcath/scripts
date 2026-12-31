// Task 357 (small tap targets, a cause seen again and again in past reports): every control our page draws takes a tap
// over at least 24 x 24 px (WCAG 2.5.8), and a link in a line of text over its whole line, at 320, 390, 768 and 1280 px,
// measured on the drawn page (test/headless/controls.cjs CT_CTRL_SIZE: from each control's middle, the run of points
// across and down that land on it). Cases: the unit converter (its amount field was 20 px wide), the dictionary's
// similar words and the typo line (their links took only the letters' 16 px of a 21-22 px line).
// Chrome and playwright-core are found the way check.sh finds them (CT_CHROME / CT_PW first); a missing one FAILS.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { findChrome } from "./findchrome.js";
const W = path.join(import.meta.dir, "..");
const tmp = process.env.TMPDIR || os.tmpdir();
const pwDir = [process.env.CT_PW, path.join(W, "node_modules/playwright-core"), path.join(tmp, "ct-pw/node_modules/playwright-core"), "/tmp/ct-pw/node_modules/playwright-core", "/usr/lib/node_modules/playwright-core", "/opt/node22/lib/node_modules/playwright-core"].find((d) => d && fs.existsSync(d));
const chrome = findChrome();

test("task 357: every control we draw takes a tap over 24 x 24 px, a link in text over its line (320/390/768/1280)", () => {
  expect(pwDir ? "playwright-core" : "no playwright-core (set CT_PW)").toBe("playwright-core");
  expect(chrome ? "chrome" : "no Chrome (set CT_CHROME)").toBe("chrome");
  const out = fs.mkdtempSync(path.join(tmp, "ct-taps-"));
  const r = Bun.spawnSync([process.execPath, path.join(W, "test/headless/run.cjs"), out], {
    cwd: W, stdout: "pipe", stderr: "pipe",
    env: { ...process.env, CT_PW: pwDir, CT_CHROME: chrome, CT_CTRL: "1", CT_CTRL_SIZE: "1", CT_W: "320|390|768|1280", CT_CTRL_CASES: "5 mi in km|synonyms for ephemeral|pithon" },
  });
  const txt = r.stdout.toString() + r.stderr.toString();
  fs.rmSync(out, { recursive: true, force: true });
  const small = txt.split("\n").filter((l) => l.startsWith("SMALL"));
  expect(small).toEqual([]);
  expect(txt).toMatch(/controls: 0 kinds too small to tap on \d+ pages/);
}, 180000);
