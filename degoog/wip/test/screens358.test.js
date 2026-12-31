// Task 358 (SPEC.md principle 4, Alex 2026-12-31: "i dont like when things go from point a to b to c ... just go from point
// a to c"): the different screens between a tap and done, counted on the drawn page (test/headless/screens.cjs: a fake
// degoog with this build's page script and CSS, every frame's results area, boxes above it and pill row), at 390 and
// 1280 px: at most 2 (one loading screen, then the results) for the address bar, the search box, each tab, a pill, a reload,
// two fast taps, no results and an error; 1 for back to a search in hand. Fails before task 358: a typed search showed
// loading under the old search's pills, then loading without them, then the results (3).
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

test("task 358: at most 2 screens between a tap and done (1 when in hand), on phone and PC", () => {
  expect(pwDir ? "playwright-core" : "no playwright-core (set CT_PW)").toBe("playwright-core");
  expect(chrome ? "chrome" : "no Chrome (set CT_CHROME)").toBe("chrome");
  const r = Bun.spawnSync([process.execPath, path.join(W, "test/headless/screens.cjs")], { cwd: W, stdout: "pipe", stderr: "pipe", env: { ...process.env, CT_PW: pwDir, CT_CHROME: chrome } });
  const txt = r.stdout.toString() + r.stderr.toString();
  const rows = txt.split("\n").filter((l) => l.startsWith("SCREENS ")).map((l) => JSON.parse(l.slice(8)));
  expect(rows.map((o) => o.width)).toEqual([390, 1280]);
  const steps = ["address bar", "search box", "tab news", "tab web", "tab forums", "pill", "back", "reload", "two fast taps", "no results", "error"];
  for (const o of rows) {
    const want = Object.fromEntries(steps.map((s) => [s, s === "back" ? 1 : Math.min(2, o[s] || 99)]));
    expect({ width: o.width, ...Object.fromEntries(steps.map((s) => [s, o[s]])) }).toEqual({ width: o.width, ...want });
    for (const s of steps) expect(o[s]).toBeGreaterThan(0);
  }
}, 180000);
