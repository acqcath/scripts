// Task 341: the sign-in start (files/podman-start.ps1, written by install.ps1 and run from the Run key). On 2026-12-30 the PC
// came back on at 12:23, the podman VM booted at 12:25:28 and `podman machine start` never returned (no ssh login in that
// boot, no container started) until it was stopped at 12:34:23. The watcher sleeps until a container starts, so no task ran.
// Here a fake podman hangs on its first `machine start`: the script must stop that try, stop the machine, start it again and
// start the containers, instead of waiting for ever.
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const WIN = process.platform === "win32";
const ps = WIN ? "powershell.exe" : "pwsh";
const have = spawnSync(ps, ["-NoProfile", "-Command", "1"], { encoding: "utf8" }).status === 0;

test.skipIf(!have)("a podman machine start that hangs is stopped and tried again; the containers then start", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "ct-pstart-"));
  const fake = path.join(d, "fake.js"), calls = path.join(d, "calls.txt"), st = path.join(d, "state.txt");
  fs.writeFileSync(fake, `const fs = require("fs"); const a = process.argv.slice(2).join(" ");
fs.appendFileSync(${JSON.stringify(calls)}, a + "\\n");
const n = fs.readFileSync(${JSON.stringify(calls)}, "utf8").split("\\n").filter((l) => l === "machine start").length;
if (a === "machine start") { if (n === 1) setTimeout(() => {}, 8000); else fs.writeFileSync(${JSON.stringify(st)}, "running"); }
else if (a === "machine stop") fs.writeFileSync(${JSON.stringify(st)}, "stopped");
else if (a.startsWith("machine inspect")) console.log(fs.existsSync(${JSON.stringify(st)}) ? fs.readFileSync(${JSON.stringify(st)}, "utf8") : "stopped");
else if (a.startsWith("ps -aq")) console.log("c1");
else if (a.startsWith("inspect c1")) console.log("always");
else if (a.startsWith("ps -q")) console.log("c1");
`);
  const bun = process.execPath;
  let pm;
  if (WIN) { pm = path.join(d, "podman.cmd"); fs.writeFileSync(pm, `@"${bun}" "${fake}" %*\r\n`); }
  else { pm = path.join(d, "podman"); fs.writeFileSync(pm, `#!/bin/sh\nexec "${bun}" "${fake}" "$@"\n`); fs.chmodSync(pm, 0o755); }
  fs.mkdirSync(path.join(d, "clean-titles"));
  const t0 = Date.now();
  const r = spawnSync(ps, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(import.meta.dir, "..", "files", "podman-start.ps1")], {
    env: { ...process.env, LOCALAPPDATA: d, CT_PODMAN: pm, CT_START_MS: "2000" }, stdio: "ignore", timeout: 60000,
  });
  const took = Date.now() - t0;
  expect(r.error?.code).toBeUndefined(); // main: the hanging start keeps it there until the timeout kills it
  const log = fs.readFileSync(calls, "utf8").split("\n").filter(Boolean);
  expect(log.filter((l) => l === "machine start").length).toBe(2);
  expect(log.indexOf("machine stop")).toBeGreaterThan(log.indexOf("machine start"));
  expect(log).toContain("start c1");
  // Windows: clean-titles\podman-start.txt; Linux's pwsh takes the backslash as part of the file name
  const txt = [path.join(d, "clean-titles", "podman-start.txt"), path.join(d, "clean-titles\\podman-start.txt")].filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, "utf8"))[0];
  expect(txt).toMatch(/started; failed: \s*$/);
  expect(took).toBeLessThan(40000);
}, 90000);
