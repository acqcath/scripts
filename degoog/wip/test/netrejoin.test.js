// Task net-rejoin (2026-01-01): wifi said connected but no name resolved for 11 hours; one reconnect fixed it. The watcher's decision
// (Net-Decide, run in its own PowerShell on made-up states) and where it hooks in.
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ps = process.platform === "win32" ? "powershell.exe" : "pwsh";
const have = spawnSync(ps, ["-NoProfile", "-Command", "1"], { encoding: "utf8" }).status === 0;
const src = fs.readFileSync(process.env.CT_PCJOB || path.join(import.meta.dir, "..", "..", "autoupdate-job.ps1"), "utf8");
const watcher = src.slice(src.indexOf("$watcher = @'"), src.indexOf("\n'@", src.indexOf("$watcher = @'")));
const fn = (watcher.match(/\nfunction Net-Decide[\s\S]*?\n\}\n/) || [""])[0];
const base = { names: false, wifi: "connected", hand: false, cable: false, strikes: 2, fails: 0, minSince: 0 };
const cases = {
  "names resolve: nothing": [{ names: true, strikes: 5 }, "ok"],
  "first wake with no name: wait": [{ strikes: 1 }, "wait"],
  "two wakes in a row: try": [{}, "try"],
  "wifi off or not connected: never": [{ wifi: "down" }, "skip"],
  "disconnected by hand: never": [{ hand: true }, "skip"],
  "a cable carries the internet: never": [{ cable: true }, "skip"],
  "one try failed, 10 min later: wait": [{ fails: 1, minSince: 10 }, "wait"],
  "one try failed, 30 min later: try": [{ fails: 1, minSince: 30 }, "try"],
  "two failed, 40 min later: wait": [{ fails: 2, minSince: 40 }, "wait"],
  "two failed, an hour later: try": [{ fails: 2, minSince: 60 }, "try"],
  "five failed, an hour later: try": [{ fails: 5, minSince: 61 }, "try"],
};
const b = (v) => (v ? "$true" : "$false");
test("task net-rejoin: the decision for each case", () => {
  expect(fn).not.toBe("");
  if (!have) return;
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "ctnr-"));
  const f = path.join(d, "t.ps1");
  const lines = Object.values(cases).map(([o]) => {
    const s = { ...base, ...o };
    return `Net-Decide @{ names = ${b(s.names)}; wifi = '${s.wifi}'; hand = ${b(s.hand)}; cable = ${b(s.cable)}; strikes = ${s.strikes}; fails = ${s.fails}; minSince = ${s.minSince} }`;
  });
  fs.writeFileSync(f, `${fn}\n${lines.join("\n")}\n`);
  const r = spawnSync(ps, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", f], { encoding: "utf8", timeout: 60000 });
  expect(r.stdout.trim().split(/\r?\n/)).toEqual(Object.values(cases).map((c) => c[1]));
});
test("task net-rejoin: hooked into the wake's main read, gentle step first, the network's name never logged, no new timer", () => {
  expect(fn).not.toBe("");
  expect(watcher).toMatch(/\$sha = Main-Sha\n\s*Net-Watch \(\$script:mainWhy -ne ''/);
  const w = (watcher.match(/\nfunction Net-Watch[\s\S]*?\n\}\n/) || [""])[0];
  expect(w.indexOf("/flushdns")).toBeGreaterThan(0);
  expect(w.indexOf("/flushdns")).toBeLessThan(w.indexOf("wlan disconnect"));
  expect(w).toContain("wlan connect name=");
  expect(w.match(/WLog [^\n]*/g).join("\n")).not.toMatch(/\.profile|\$profile|ssid/i);
  expect(w).not.toMatch(/Start-Process|Register-|Unregister-|RunAs/);
});
