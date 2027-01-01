// Task 371: the checks must look at the page as he sees it.
// (1) The controls check never listed the report button (⚑) at 320 and 390 px: its stub page had no icon font, so the gear had
//     no size and ⚑, sized and placed from the gear, was 0 px high and off the screen. Now it is listed, pressed, measured; a
//     field drawn clear over its label (the converter's unit picker) is listed too; every touchable kind is listed (MISS count).
// (2) The test page held the NFL score card's spot for EVERY search; now only for a search that names a team.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { findChrome } from "./findchrome.js";
const W = path.join(import.meta.dir, "..");
const tmp = process.env.TMPDIR || os.tmpdir();
const pwDir = [process.env.CT_PW, path.join(W, "node_modules/playwright-core"), path.join(tmp, "ct-pw/node_modules/playwright-core"), "/tmp/ct-pw/node_modules/playwright-core", "/usr/lib/node_modules/playwright-core"].find((d) => d && fs.existsSync(d));
const chrome = findChrome();
const run = (env) => {
  expect(pwDir ? "playwright-core" : "no playwright-core (set CT_PW)").toBe("playwright-core");
  expect(chrome ? "chrome" : "no Chrome (set CT_CHROME)").toBe("chrome");
  const out = fs.mkdtempSync(path.join(tmp, "ct-371-"));
  const r = Bun.spawnSync([process.execPath, path.join(W, "test/headless/run.cjs"), out], { cwd: W, stdout: "pipe", stderr: "pipe", env: { ...process.env, CT_PW: pwDir, CT_CHROME: chrome, ...env } });
  let list = ""; try { list = fs.readFileSync(path.join(out, "controls.txt"), "utf8"); } catch {}
  fs.rmSync(out, { recursive: true, force: true });
  return { txt: r.stdout.toString() + r.stderr.toString(), list };
};

test("task 371: the report button is listed, measured and pressed at 320 and 390 px, and fails when 20 px small", () => {
  const ok = run({ CT_CTRL: "1", CT_CTRL_SIZE: "1", CT_CTRL_ALL: "1", CT_W: "320|390", CT_CTRL_CASES: "python" });
  for (const w of [320, 390]) expect(ok.txt).toMatch(new RegExp(`SIZE ${w} [a-z]+ button#ct-flag "⚑" [0-9]+x[0-9]+`));
  expect(ok.txt).toMatch(/controls: 0 kinds too small/);
  const pressed = run({ CT_CTRL: "1", CT_W: "320|390", CT_CTRL_CASES: "python", CT_CTRL_TABS: "web" });
  for (const w of [320, 390]) expect(pressed.list).toMatch(new RegExp(`pass ${w} web "python" button#ct-flag "⚑"`));
  const small = run({ CT_CTRL: "1", CT_CTRL_SIZE: "1", CT_W: "320|390", CT_CTRL_CASES: "python", CT_CTRL_XCSS: "#ct-flag{width:20px!important;height:20px!important}#ct-flag::after{display:none!important}" });
  for (const w of [320, 390]) expect(small.txt).toMatch(new RegExp(`SMALL ${w} [a-z]+ button#ct-flag "⚑" 20x2[01]`));
}, 240000);

test("task 371: every kind a finger can land on is listed by the controls check (the converter's clear unit picker too)", () => {
  const r = run({ CT_CTRL: "1", CT_CTRL_MISS: "1", CT_W: "320|390", CT_CTRL_CASES: "5 mi in km|python" });
  expect(r.txt).toMatch(/controls: 0 of \d+ touchable kinds missed on \d+ pages/);
}, 240000);

test("task 371: the test page shows the score card only on a search about a team", () => {
  const r = run({ CT_TEAMCARD: "1", CT_CASES: "python|steelers score", CT_TABS: "web", CT_W: "390" });
  expect(r.txt).toMatch(/TEAMCARD python web 390: false/);
  expect(r.txt).toMatch(/TEAMCARD steelers score web 390: true/);
}, 240000);
