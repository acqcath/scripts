// Task 363 (every past report made to happen again on a page drawn with degoog's own CSS): the stub page now gets
// degoog's compiled theme (test/fixtures/degoog-theme.css.gz, served by the PC's degoog 1.2.0), and run.cjs measures every
// flex/grid box for words drawn glued together. Found that way: "Only reddit.com results ›" drew as "results›" (a
// space inside a flex item is dropped). Case: that line at 320, 390, 768 and 1280.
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

test("task 363: no words drawn glued together ('Only reddit.com results ›'), on degoog's own CSS, 320/390/768/1280", () => {
  expect(pwDir ? "playwright-core" : "no playwright-core (set CT_PW)").toBe("playwright-core");
  expect(chrome ? "chrome" : "no Chrome (set CT_CHROME)").toBe("chrome");
  const out = fs.mkdtempSync(path.join(tmp, "ct-glued-"));
  const r = Bun.spawnSync([process.execPath, path.join(W, "test/headless/run.cjs"), out], {
    cwd: W, stdout: "pipe", stderr: "pipe",
    env: { ...process.env, CT_PW: pwDir, CT_CHROME: chrome, CT_TABS: "web", CT_W: "320|390|768|1280", CT_CASES: "best mechanical keyboard reddit" },
  });
  const txt = r.stdout.toString() + r.stderr.toString();
  fs.rmSync(out, { recursive: true, force: true });
  expect(txt.split("\n").filter((l) => l.startsWith("GLUED"))).toEqual([]);
  expect(txt).toMatch(/best mechanical keyboard reddit/);
  expect(r.exitCode).toBe(0);
}, 180000);
