// Task 353: cleanup/shrink-disk.ps1, the one admin command that gives Windows back the space podman's Linux disk no longer uses
// (task 298, 2026-12-27: ext4.vhdx 130.9 GB with 36 GB used inside; it never shrinks by itself). This chat has no admin rights,
// so the real stop/compact/start can't run here: made-up podman, wsl, diskpart and start commands (CT_* hooks) play each path.
// What must hold: the order (hold the runner, wait for tasks, stop podman, wsl --shutdown, diskpart attach readonly/compact/detach,
// start again, check, release), everything starts again whatever fails after the stop, the file is never deleted/moved/resized
// by us and never put in sparse mode, and no file is left behind.
import { test, expect, afterAll } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { absentAboveWip } from "./sparse.js";

const SCRIPT = path.join(import.meta.dir, "..", "..", "..", "cleanup", "shrink-disk.ps1");
const WIN = process.platform === "win32";
const ps = WIN ? "powershell.exe" : "pwsh";
// a task worktree checks out only /degoog/, so cleanup/ is absent there: these tests then skip instead of failing
const present = !absentAboveWip(path.join(import.meta.dir, ".."), "../../cleanup/x") && fs.existsSync(SCRIPT);
const have = present && spawnSync(ps, ["-NoProfile", "-Command", "1"], { encoding: "utf8" }).status === 0;
const J = JSON.stringify;

// degoog and Materialious stand-ins: answer only while the fake machine runs
let on = () => true;
const srv = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => (on() ? new Response("ok") : new Response("down", { status: 502 })) });
afterAll(() => srv.stop(true));

// opts: dpFail = diskpart exits 1; task = a runner task process alive for ~3 s; gain = CT_MIN_GAIN_GB; admin; dry
async function run(opts = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "ct-shrink-t-"));
  const calls = path.join(d, "calls.txt"), st = path.join(d, "state.txt"), vhdx = path.join(d, "ext4.vhdx"), tmp = path.join(d, "tmp");
  const home = path.join(d, "ct"), runner = path.join(home, "runner"), hold = path.join(runner, "hold");
  fs.mkdirSync(path.join(runner, "runs"), { recursive: true }); fs.mkdirSync(tmp);
  fs.writeFileSync(hold, "123"); fs.writeFileSync(vhdx, Buffer.alloc(4096)); fs.writeFileSync(st, "degoog,mat");
  on = () => fs.readFileSync(st, "utf8").includes("degoog");
  const fake = path.join(d, "fake.js");
  fs.writeFileSync(fake, `const fs = require("fs"); const [who, ...a] = process.argv.slice(2); const s = a.join(" ");
const st = ${J(st)}, up = () => fs.readFileSync(st, "utf8").split(",").filter(Boolean);
fs.appendFileSync(${J(calls)}, who + " " + s + " | hold=" + fs.readFileSync(${J(hold)}, "utf8") + "\\n");
if (who === "podman") {
  if (s === "machine stop") fs.writeFileSync(st, "");
  else if (s.startsWith("machine ssh")) { console.log("Used"); console.log("1000"); }
  else if (s.startsWith("ps")) { if (!up().length) { console.error("Cannot connect to Podman"); process.exitCode = 125; } else console.log(up().join("\\n")); }
  else if (s.startsWith("start ")) fs.writeFileSync(st, [...up(), a[1]].join(","));
}
if (who === "diskpart") {
  fs.appendFileSync(${J(calls)}, "script: " + fs.readFileSync(a[1], "utf8").replace(/\\r?\\n/g, " / ") + "\\n");
  if (${J(!!opts.dpFail)}) { console.log("DiskPart has encountered an error"); process.exitCode = 1; }
  else fs.writeFileSync(${J(vhdx)}, Buffer.alloc(1024));
}
if (who === "start") fs.writeFileSync(st, "degoog"); // podman-start.ps1 brings back restart-policy containers only
`);
  const bun = process.execPath, cmd = (n) => {
    const f = path.join(d, n + (WIN ? ".cmd" : ""));
    fs.writeFileSync(f, WIN ? `@"${bun}" "${fake}" ${n} %*\r\n` : `#!/bin/sh\nexec "${bun}" "${fake}" ${n} "$@"\n`);
    if (!WIN) fs.chmodSync(f, 0o755);
    return f;
  };
  let task;
  if (opts.task) {
    task = Bun.spawn([bun, "-e", "setTimeout(() => {}, 3000)"]);
    fs.writeFileSync(path.join(runner, "runs", "9.json"), J({ h: "x", pid: task.pid }));
  }
  const url = `http://127.0.0.1:${srv.port}/`;
  const env = {
    ...process.env, TEMP: tmp, CT_NOCLIP: "1", CT_HOME: home, CT_VHDX: vhdx, CT_PODMAN: cmd("podman"), CT_WSL: cmd("wsl"), CT_DISKPART: cmd("diskpart"),
    CT_START: cmd("start"), CT_ADMIN: opts.admin === false ? "0" : "1", CT_MIN_GAIN_GB: String(opts.gain ?? 0), CT_POLL_S: "1", CT_UP_MAX_S: "20",
    CT_URLS: `degoog=${url};Materialious=${url}`, CT_DRY: opts.dry ? "1" : "",
  };
  const p = Bun.spawn([ps, "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", SCRIPT], { env, stdout: "pipe", stderr: "pipe" });
  const out = await new Response(p.stdout).text();
  await p.exited;
  const log = fs.existsSync(calls) ? fs.readFileSync(calls, "utf8").split("\n").filter(Boolean) : [];
  const r = { out, log, idx: (re) => log.findIndex((l) => re.test(l)), hold: fs.readFileSync(hold, "utf8"), vhdx: fs.existsSync(vhdx), left: fs.readdirSync(tmp), state: fs.readFileSync(st, "utf8") };
  fs.rmSync(d, { recursive: true, force: true });
  return r;
}

test.skipIf(!present)("task 353: cleanup/shrink-disk.ps1 exists and PowerShell parses it", () => {
  expect(fs.existsSync(SCRIPT)).toBe(true);
  if (!have) return;
  const r = spawnSync(ps, ["-NoProfile", "-NonInteractive", "-Command", `$t=$null;$e=$null;[void][Management.Automation.Language.Parser]::ParseFile(${J(SCRIPT)},[ref]$t,[ref]$e);$e.Count`], { encoding: "utf8" });
  expect(r.stdout.trim()).toBe("0");
  const s = fs.readFileSync(SCRIPT, "utf8");
  expect(s.split("\n").find((l) => l.trim() && !l.startsWith("#")).startsWith("& {")).toBe(true);
  // never sparse mode, never delete, move or resize the disk file
  expect(/sparse\s*=|--set-sparse|expand vdisk|Remove-Item[^\n]*\$vhdx|\bMove-Item|Resize-VHD/i.test(s.replace(/^#.*$/gm, ""))).toBe(false);
});

test.skipIf(!have)("task 353: stops, compacts read-only, starts everything again in that order, releases the runner", async () => {
  const r = await run();
  const order = [/^podman ps/, /^podman machine stop/, /^wsl --shutdown/, /^diskpart \/s/, /^start/, /^podman start mat/].map((re) => r.idx(re));
  expect(order.every((i) => i >= 0)).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  expect(r.log.find((l) => l.startsWith("script:"))).toMatch(/select vdisk file=".*ext4\.vhdx" \/ attach vdisk readonly \/ compact vdisk \/ detach vdisk/);
  expect(r.log.find((l) => l.startsWith("podman machine stop"))).not.toMatch(/hold=123$/); // held while stopped
  expect(r.hold).toBe("123"); // released: back as it was
  expect(r.vhdx).toBe(true);
  expect(r.left).toEqual([]); // the diskpart script is gone
  expect(r.state).toBe("degoog,mat"); // the container without a restart policy runs again too
  expect(r.out).toMatch(/DONE: [\d.]+ GB back, everything runs again/);
  expect(r.out).toMatch(/degoog down: [\d.]+ min/);
}, 60000);

test.skipIf(!have)("task 353: diskpart fails: detaches, still starts everything and releases the runner", async () => {
  const r = await run({ dpFail: true });
  expect(r.log.filter((l) => l.startsWith("script:")).at(-1)).toMatch(/detach vdisk noerr/);
  expect(r.idx(/^start/)).toBeGreaterThan(r.idx(/^diskpart/));
  expect(r.hold).toBe("123");
  expect(r.state).toBe("degoog,mat");
  expect(r.left).toEqual([]);
  expect(r.out).toMatch(/ERROR: diskpart exit 1/);
  expect(r.out).toMatch(/DONE WITH ERRORS/);
}, 60000);

test.skipIf(!have)("task 353: waits while a task runs, holding the runner, then goes on", async () => {
  const r = await run({ task: true });
  expect(r.out).toMatch(/waiting for task 9 to end/);
  expect(r.idx(/^podman machine stop/)).toBeGreaterThan(-1);
  expect(r.hold).toBe("123");
}, 60000);

test.skipIf(!have)("task 353: nothing is stopped when too little to gain, without admin, or in a dry run", async () => {
  const small = await run({ gain: 1e6 }), user = await run({ admin: false }), dry = await run({ dry: true });
  for (const r of [small, user, dry]) {
    expect(r.idx(/^podman machine stop|^wsl|^diskpart|^start/)).toBe(-1);
    expect(r.hold).toBe("123");
    expect(r.left).toEqual([]);
  }
  expect(small.out).toMatch(/DONE: nothing to do/);
  expect(user.out).toMatch(/needs an admin terminal/);
  expect(dry.out).toMatch(/would: .*diskpart/);
  expect(dry.out).toMatch(/compact vdisk/);
  expect(dry.out).toMatch(/DONE: dry run, nothing changed/);
}, 90000);

test("task 362.1: files above wip count as absent when the sparse checkout lacks their folder", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "ct-sparse-"));
  const wip = path.join(d, "degoog", "wip");
  fs.mkdirSync(wip, { recursive: true });
  expect(absentAboveWip(wip, "../../cleanup/shrink-disk.ps1")).toBe(true);
  expect(absentAboveWip(wip, "test/x.js")).toBe(false);
  fs.mkdirSync(path.join(d, "cleanup"));
  expect(absentAboveWip(wip, "../../cleanup/shrink-disk.ps1")).toBe(false);
  fs.rmSync(d, { recursive: true, force: true });
});
