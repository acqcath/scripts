// NEXT task 45 (2026-12-08): the PC job kept running while job.lanes went silent for hours and v229 never installed.
// The PC job is PowerShell (not runnable here), so these are static checks on ../autoupdate-job.ps1 that FAIL on the
// build before task 45 (CT_PCJOB=<old copy> bun test test/pcjob.test.js) and pass now. GATE.md v230 names them.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const file = process.env.CT_PCJOB || path.join(import.meta.dir, "..", "..", "autoupdate-job.ps1");
const src = fs.readFileSync(file, "utf8");
const watcher = src.slice(src.indexOf("$watcher = @'"), src.indexOf("\n'@", src.indexOf("$watcher = @'")));
// a function's body: from its "function X" line to the next top-level "function " or "try {" line
const body = (txt, name) => {
  const m0 = new RegExp(`function ${name}[ (]`).exec(txt);
  if (!m0) return "";
  const a = m0.index;
  const rest = txt.slice(a + 1);
  const m = /\n(function \w|try \{|\$\w+ = )/.exec(rest);
  return txt.slice(a, m ? a + 1 + m.index : undefined);
};

test("watcher never keeps an old main commit when it can't read the new one", () => {
  expect(watcher).not.toMatch(/if \(\$sha2\) \{ \$sha = \$sha2 \}/);
  expect(watcher).toMatch(/\$sha = Main-Sha/);
  // and says why to the job, which puts it on the feed
  expect(watcher).toMatch(/\$env:CT_MAINERR = /);
  expect(src).toMatch(/Stop-Log 'main'/);
});

test("main's commit: git ls-remote, else GitHub's API", () => {
  const b = body(watcher, "Main-Sha");
  expect(b).toMatch(/ls-remote/);
  expect(b).toMatch(/api\.github\.com\/repos\/acqcath\/scripts\/commits\/main/);
});

test("every read of main has three routes: raw, git, GitHub's API", () => {
  for (const [txt, name] of [[watcher, "Fetch"], [src, "Read-Main"]]) {
    const b = body(txt, name);
    expect(b, name).toMatch(/raw\.githubusercontent\.com/);
    expect(b, name).toMatch(/fetch -q --depth 1 origin \$ref/);
    expect(b, name).toMatch(/api\.github\.com\/repos\/acqcath\/scripts\/contents/);
  }
  // NEXT.md and install.ps1 go through it (no raw-only read of either left)
  expect(body(src, "Get-NextMd")).toMatch(/Read-Main 'degoog\/wip\/NEXT\.md'/);
  expect(src).toMatch(/Read-Main 'degoog\/install\.ps1'/);
  expect(src).not.toMatch(/Invoke-WebRequest "https:\/\/raw\.githubusercontent\.com[^"]*(NEXT\.md|install\.ps1)"/);
});

test("Start-Lanes: every early return and its error path write a feed line", () => {
  const b = body(src, "Start-Lanes");
  expect(b.length).toBeGreaterThan(1000);
  const rets = b.split("\n").filter((l) => /\breturn\b/.test(l));
  expect(rets.length).toBeGreaterThan(2);
  for (const l of rets) expect(l, l.trim().slice(0, 120)).toMatch(/Stop-Log|Lane-Log/);
  const c = b.slice(b.lastIndexOf("} catch {"));
  expect(c).toMatch(/Stop-Log|Lane-Log/);
  // a wake that started nothing and skipped nothing still says so
  expect(b).toMatch(/nothing startable/);
  // git/claude found from any PATH the job was started with
  expect(b).not.toMatch(/Get-Command git/);
  expect(src.slice(0, 2000)).toMatch(/\$env:Path = "\$env:Path;\$env:USERPROFILE\\\.local\\bin/);
});

test("install path: every early return and the failure path write a feed line", () => {
  const main = src.slice(src.lastIndexOf("\ntry {"));
  // (Judge, which logs each outcome, may be the line before)
  const ls = main.split("\n");
  const rets = ls.map((l, i) => (/SendReports; return/.test(l) ? ls[i - 1] + "\n" + l : null)).filter(Boolean);
  expect(rets.length).toBeGreaterThan(3);
  for (const l of rets) expect(l, l.trim().slice(-120)).toMatch(/Stop-Log|^\s*Judge /m);
  expect(main.slice(main.indexOf("} catch {"))).toMatch(/Stop-Log 'install'/);
  // each install's outcome too
  expect((body(src, "Judge").match(/Stop-Log 'install'/g) || []).length).toBeGreaterThanOrEqual(3);
});
