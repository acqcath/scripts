// task runner-killed: a job runner killed from outside leaves a time in next-run.txt written while the watcher sleeps inside
// its container wait (which can't see Windows' files). The watcher now ends the wait when that file is written (no polling).
// Runs the watcher's own First-Line in PowerShell. Fails on main (First-Line takes no file to watch: it waits the full 60 s).
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const WIN = process.platform === "win32";
const ps = WIN ? "powershell.exe" : "pwsh";
const file = process.env.CT_PCJOB || path.join(import.meta.dir, "..", "..", "autoupdate-job.ps1");
const src = fs.readFileSync(file, "utf8");
const watcher = src.slice(src.indexOf("$watcher = @'"), src.indexOf("\n'@", src.indexOf("$watcher = @'")));
const fn = (txt, name) => { const a = txt.indexOf("\nfunction " + name + "("); if (a < 0) return ""; const b = txt.indexOf("\n}\n", a); return txt.slice(a, b + 3); };
const has = spawnSync(ps, ["-NoProfile", "-Command", "1"]).status === 0;

test("a time written to next-run.txt while the watcher waits ends the wait at once", () => {
  if (!has) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rk-"));
  const nf = path.join(dir, "next-run.txt"), sf = path.join(dir, "f.ps1");
  const a = watcher.indexOf("# task runner-killed: ends a program"), fl = a < 0 ? "" : "function WLog($t) {}\n" + watcher.slice(a, watcher.indexOf("\n}\n", watcher.indexOf("function First-Line(")) + 3);
  expect(fl).not.toBe("");
  const exe = WIN ? "powershell.exe" : "pwsh";
  fs.writeFileSync(sf, `${fl}
$nf = '${nf.replace(/'/g, "''")}'
$null = Start-Job { Start-Sleep 3; Set-Content -Path $using:nf -Value (Get-Date -Format o) }
$t = Get-Date
$l = First-Line '${exe}' '-NoProfile -Command Start-Sleep 60' $nf
$s = [int]((Get-Date) - $t).TotalSeconds
"line=[$l] woken=$($script:woken) secs=$s"
`);
  const r = spawnSync(ps, ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", sf], { encoding: "utf8", timeout: 50000 });
  fs.rmSync(dir, { recursive: true, force: true });
  const m = /line=\[\] woken=True secs=(\d+)/.exec(r.stdout);
  expect(m).not.toBeNull();
  expect(+m[1]).toBeLessThan(20);
  expect(watcher).toMatch(/First-Line \$ENG "exec \$c bun \/tmp\/ct-wait\.js[^\n]*\(Join-Path \$d 'next-run\.txt'\)/);
}, 60000);

test("job.txt keeps at least a day of lines (about 800 a night)", () => {
  const m = /function Log\(\$line\) \{[\s\S]*?\n\}/.exec(src);
  expect(m).not.toBeNull();
  const lim = /Length -gt (\d+)(KB|MB)/.exec(m[0]), tail = /-Tail (\d+)/.exec(m[0]);
  expect(+lim[1] * (lim[2] === "MB" ? 1024 : 1)).toBeGreaterThanOrEqual(1024);
  expect(+tail[1]).toBeGreaterThanOrEqual(2000);
}, 60000);
