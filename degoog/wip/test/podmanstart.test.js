// Task 341: the sign-in start (files/podman-start.ps1, written by install.ps1 and run from the Run key). On 2026-12-30 the PC
// came back on at 12:23, the podman VM booted at 12:25:28 and `podman machine start` never returned (no ssh login in that
// boot, no container started) until it was stopped at 12:34:23. The watcher sleeps until a container starts, so no task ran.
// Task 342: the same morning `podman machine inspect` said running but every command was refused on the ssh port
// (127.0.0.1:54565 "actively refused it"); the script trusted the state word and only wrote "failed: degoog (not running)".
// wsl --shutdown, machine stop, machine start repaired it. A fake podman (and wsl) plays each case.
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const WIN = process.platform === "win32";
const ps = WIN ? "powershell.exe" : "pwsh";
const have = spawnSync(ps, ["-NoProfile", "-Command", "1"], { encoding: "utf8" }).status === 0;

// mode: "hang" = the first machine start never returns; "refuse" = says running, ps refused until wsl --shutdown;
// "healthy" = already running and answering; bare = podman.exe is found on PATH as on the PC, not named by CT_PODMAN
function run(mode, bare) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "ct-pstart-"));
  const fake = path.join(d, "fake.js"), calls = path.join(d, "calls.txt"), st = path.join(d, "state.txt"), broke = path.join(d, "broke.txt");
  if (mode === "refuse") fs.writeFileSync(broke, "1");
  if (mode !== "hang") fs.writeFileSync(st, "running");
  const J = JSON.stringify;
  fs.writeFileSync(fake, `const fs = require("fs"); const a = process.argv.slice(2).join(" ");
fs.appendFileSync(${J(calls)}, a + "\\n");
const n = fs.readFileSync(${J(calls)}, "utf8").split("\\n").filter((l) => l === "machine start").length;
const on = fs.existsSync(${J(st)}) && fs.readFileSync(${J(st)}, "utf8") === "running";
const answers = on && !fs.existsSync(${J(broke)});
if (a === "wsl --shutdown") { try { fs.unlinkSync(${J(broke)}); } catch {} fs.writeFileSync(${J(st)}, "stopped"); }
else if (a === "machine start") {
  if (${J(mode)} === "hang" && n === 1) setTimeout(() => {}, 8000);
  else if (on) { console.error("Error: machine is already running"); process.exitCode = 125; }
  else fs.writeFileSync(${J(st)}, "running");
}
else if (a === "machine stop") fs.writeFileSync(${J(st)}, "stopped");
else if (a.startsWith("machine inspect")) console.log(on ? "running" : "stopped");
else if (!answers) { console.error("Cannot connect to Podman. dial tcp 127.0.0.1:54565: connectex: No connection could be made because the target machine actively refused it."); process.exitCode = 125; }
else if (a.startsWith("ps -aq")) console.log("c1");
else if (a.startsWith("inspect c1")) console.log("always");
else if (a.startsWith("ps -q")) console.log("c1");
`);
  const bun = process.execPath;
  let pm, wsl;
  if (WIN && bare) {
    // a real podman.exe: the fake compiled into an executable (a .cmd is not found as podman.exe)
    pm = path.join(d, "podman.exe");
    const c = spawnSync(process.execPath, ["build", "--compile", fake, "--outfile", pm], { encoding: "utf8", timeout: 120000 });
    if (c.status !== 0) throw new Error("compile failed: " + c.stderr);
    wsl = path.join(d, "wsl.cmd"); fs.writeFileSync(wsl, `@"${bun}" "${fake}" wsl %*
`);
  } else if (WIN) {
    pm = path.join(d, "podman.cmd"); fs.writeFileSync(pm, `@"${bun}" "${fake}" %*\r\n`);
    wsl = path.join(d, "wsl.cmd"); fs.writeFileSync(wsl, `@"${bun}" "${fake}" wsl %*\r\n`);
  } else {
    pm = path.join(d, bare ? "podman.exe" : "podman"); fs.writeFileSync(pm, `#!/bin/sh\nexec "${bun}" "${fake}" "$@"\n`); fs.chmodSync(pm, 0o755);
    wsl = path.join(d, "wsl"); fs.writeFileSync(wsl, `#!/bin/sh\nexec "${bun}" "${fake}" wsl "$@"\n`); fs.chmodSync(wsl, 0o755);
  }
  fs.mkdirSync(path.join(d, "clean-titles"));
  const t0 = Date.now();
  const r = spawnSync(ps, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(import.meta.dir, "..", "files", "podman-start.ps1")], {
    env: { ...process.env, PATH: d + path.delimiter + process.env.PATH, LOCALAPPDATA: d, CT_PODMAN: bare ? "" : pm, CT_WSL: wsl, CT_START_MS: "2000" }, stdio: "ignore", timeout: 60000,
  });
  const log = fs.existsSync(calls) ? fs.readFileSync(calls, "utf8").split("\n").filter(Boolean) : [];
  // Windows: clean-titles\podman-start.txt; Linux's pwsh takes the backslash as part of the file name
  const txt = [path.join(d, "clean-titles", "podman-start.txt"), path.join(d, "clean-titles\podman-start.txt")].filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, "utf8"))[0];
  return { r, log, txt, took: Date.now() - t0 };
}

test.skipIf(!have)("a podman machine start that hangs is stopped and tried again; the containers then start", () => {
  const { r, log, txt, took } = run("hang");
  expect(r.error?.code).toBeUndefined(); // the hanging start must not keep it there until the timeout kills it
  expect(log.filter((l) => l === "machine start").length).toBe(2);
  expect(log.indexOf("machine stop")).toBeGreaterThan(log.indexOf("machine start"));
  expect(log).not.toContain("wsl --shutdown");
  expect(log).toContain("start c1");
  expect(txt).toMatch(/started; start tries stopped: 1; failed: \s*$/); // main: no count at all
  expect(took).toBeLessThan(40000);
}, 90000);

test.skipIf(!have)("podman that says running but refuses every command: wsl --shutdown, machine stop and start, then the containers start", () => {
  const { r, log, txt, took } = run("refuse");
  expect(r.error?.code).toBeUndefined();
  const w = log.indexOf("wsl --shutdown");
  expect(w).toBeGreaterThan(-1); // main: trusts "running", never restarts
  expect(log.indexOf("machine stop", w)).toBeGreaterThan(w);
  expect(log.lastIndexOf("machine start")).toBeGreaterThan(log.indexOf("machine stop", w));
  expect(log).toContain("start c1");
  expect(txt).toMatch(/started; start tries stopped: 0; failed: \s*$/);
  expect(took).toBeLessThan(40000);
}, 90000);

test.skipIf(!have)("healthy podman: nothing is stopped or restarted, the containers start", () => {
  const { r, log, txt } = run("healthy");
  expect(r.error?.code).toBeUndefined();
  expect(log).not.toContain("wsl --shutdown");
  expect(log).not.toContain("machine stop");
  expect(log.filter((l) => l === "machine start").length).toBe(1);
  expect(log).toContain("start c1");
  expect(txt).toMatch(/started; start tries stopped: 0; failed: \s*$/);
}, 90000);

// v586: every test named its podman, so none saw that without CT_PODMAN the script's own podman.exe function called itself without end
// (2026-12-30 20:31: "failed: podman (not answering)" while podman answered, and nothing was started). Windows compiles the fake into a real .exe.
test.skipIf(!have)("podman.exe found on PATH, as on the PC: the containers start", () => {
  const { r, log, txt } = run("healthy", true);
  expect(r.error?.code).toBeUndefined();
  expect(log).not.toContain("wsl --shutdown");
  expect(log).toContain("start c1");
  expect(txt).toMatch(/started; start tries stopped: 0; failed: \s*$/);
}, 90000);

// Task 344.6.1: check.sh lets only the private-rec/ tests skip; a test that skips on Windows by design made every release check on the PC fail.
test("no test file skips a test on Windows by design (check.sh counts skips on the PC)", () => {
  const dir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  const bad = [];
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith(".test.js") && n !== "podmanstart.test.js")) {
    if (/skipIf\([^\n]*\bWIN\b/.test(fs.readFileSync(path.join(dir, f), "utf8"))) bad.push(f);
  }
  const own = fs.readFileSync(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"), "utf8");
  if (/test\.skipIf\([^\n]*\|\| WIN\)/.test(own)) bad.push("podmanstart.test.js");
  expect(bad).toEqual([]);
});
