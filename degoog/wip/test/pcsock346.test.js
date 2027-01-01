// Task 346 (2026-12-30): Windows logged "all ports in use" 13 times in a month and nothing said who held them; and every
// install since v572 hung in the chat app's model seed (`docker exec -i ct-chat python3 -` fed from the pipeline: inside the job the
// function did not forward the pipeline, podman read the job's own never-closing stdin, 14 installs ended only at the
// watcher's 30 min stop, 2026-12-29 21:18 to 23:45). The sockets line runs the watcher's own PowerShell on made-up netstat text.
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ps = process.platform === "win32" ? "powershell.exe" : "pwsh";
const have = spawnSync(ps, ["-NoProfile", "-Command", "1"], { encoding: "utf8" }).status === 0;
const src = fs.readFileSync(process.env.CT_PCJOB || path.join(import.meta.dir, "..", "..", "autoupdate-job.ps1"), "utf8");
const watcher = src.slice(src.indexOf("$watcher = @'"), src.indexOf("\n'@", src.indexOf("$watcher = @'")));
const fn = (watcher.match(/\nfunction Sock-Top[\s\S]*?\n\}\n/) || [""])[0];

// netstat -ano shaped text: `n` UDP endpoints of one process, a few TCP ones of others
const netstat = (n, pid) => {
  const L = ["", "Active Connections", "", "  Proto  Local Address          Foreign Address        State           PID"];
  for (let i = 0; i < n; i++) L.push(`  UDP    127.0.0.1:${50000 + i}       *:*                                    ${pid}`);
  L.push("  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       7000001", "  TCP    127.0.0.1:3020         0.0.0.0:0              LISTENING       7000002", "  TCP    127.0.0.1:4444         127.0.0.1:50999        ESTABLISHED     7000002");
  return L.join("\r\n");
};
const run = (text, limit) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "ct346-"));
  const f = path.join(d, "t.ps1"), n = path.join(d, "netstat.txt");
  fs.writeFileSync(n, text);
  fs.writeFileSync(f, `${fn}\n$l = ((Get-Content -Raw '${n.replace(/'/g, "''")}') -replace 'PIDHERE', "$PID") -split "\`r?\`n"\n"[" + (Sock-Top $l ${limit}) + "]"\n`);
  const r = spawnSync(ps, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", f], { encoding: "utf8", timeout: 60000 });
  return r.stdout.trim();
};

test("task 346: the watcher writes one sockets line, with the top 3, only when the count is high (made-up 3500 UDP)", () => {
  expect(fn).not.toBe("");
  if (!have) return;
  // the real wake loop calls it right after the wake line, from a single netstat, with no timer of its own
  const call = watcher.slice(watcher.indexOf('WLog "woke:'));
  expect(call.indexOf("Sock-Top")).toBeGreaterThan(0);
  expect(call.indexOf("Sock-Top")).toBeLessThan(call.indexOf("if ($ev.kind -eq 'update')"));
  expect(watcher).not.toMatch(/Start-Sleep[^\n]*Sock-Top|Register-ObjectEvent[^\n]*Sock-Top/);
  // a high count: our own PowerShell's PID holds 3500 sockets, so its name resolves; the other two come after it
  const high = run(netstat(3500, "PIDHERE"), 3000);
  expect(high).toMatch(/^\[many sockets: 3503 in use \(TCP 3, UDP 3500; over 3000\); top: (?:powershell|pwsh) \(pid \d+\) 3500, \? \(pid 7000002\) 2, \? \(pid 7000001\) 1\]$/);
  expect(high.split("\n").length).toBe(1); // one line
  // a normal count (about 450 on this PC): nothing is written
  expect(run(netstat(450, "4242"), 3000)).toBe("[]");
  expect(run(netstat(3000 - 3, "4242"), 3000)).toBe("[]"); // exactly at the limit is still normal
});

test("task 346: the chat app's model seed has no stdin and no way to hang an install", () => {
  const chat = fs.readFileSync(path.join(import.meta.dir, "..", "files", "chatapp.ps1"), "utf8");
  // the one way into the container (the model list and the look both use it)
  const f = (chat.match(/\nfunction Invoke-ChatPy\(\$code\) \{[\s\S]*?\n\}\n/) || [""])[0];
  expect(f).not.toBe("");
  expect(chat).toContain("$r = Invoke-ChatPy $chatSeed");
  expect(f).not.toMatch(/exec -i|\| docker/); // the pipeline form that hung
  expect(f).toContain("ct-chat python3 -c");
  expect(f).toContain("StandardInput.Close()");
  expect(f).toMatch(/WaitForExit\(60000\)[\s\S]*Kill\(\)/); // stopped after 60 s whatever happens
});
