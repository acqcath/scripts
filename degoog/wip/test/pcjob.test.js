// NEXT task 45 (2026-12-08): the PC job kept running while job.lanes went silent for hours and v229 never installed.
// The PC job is PowerShell (not runnable here), so these are static checks on ../autoupdate-job.ps1 that FAIL on the
// build before task 45 (CT_PCJOB=<old copy> bun test test/pcjob.test.js) and pass now. GATE.md v230 names them.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const file = process.env.CT_PCJOB || path.join(import.meta.dir, "..", "..", "autoupdate-job.ps1");
const src = fs.readFileSync(file, "utf8");
// task 141 (audit M19): the job's repo reader lives in pc-lib.ps1, dot-sourced by the job
const lib = fs.readFileSync(process.env.CT_PCLIB || path.join(import.meta.dir, "..", "..", "pc-lib.ps1"), "utf8");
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
  for (const [txt, name] of [[watcher, "Fetch"], [lib, "Read-Main"]]) {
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

test("task 141 (audit M19): one reader: the job dot-sources pc-lib.ps1, the watcher fetches it with the job, no copy left in the job", () => {
  expect(src).toMatch(/^try \{ \. \$libF \}/m);
  expect(body(watcher, "Get-Files")).toMatch(/Fetch 'degoog\/pc-lib\.ps1' \$ref \$lib/);
  for (const f of ["Read-Main", "Git-Out", "Repo-Dir", "Http-Text", "Job-Git"]) expect(new RegExp(`^function ${f}[ (]`, "m").test(src), f).toBe(false);
  // the sparse clone is made in one place only (pc-lib Repo-Dir; the watcher's Fetch is its own on purpose)
  expect((src.replace(watcher, "").match(/clone -q --depth 1/g) || []).length).toBe(0);
  expect((lib.match(/clone -q --depth 1/g) || []).length).toBe(1);
});

test("task 141 (audit M22): bridge calls run the plugin folder's bridge.js in place, no script written/copied per call", () => {
  expect(src).not.toMatch(/\/tmp\/ct-(flags|status)\.js|TEMP 'ct-(flags|status)\.js'/);
  expect(body(src, "Bridge")).toMatch(/\/app\/data\/plugins\/clean-titles\/bridge\.js/);
  expect(body(src, "PostStatus")).toMatch(/Bridge \$c status/);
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

// NEXT task 10 (v250): a signed-out PC CLI is signed back in from Alex's phone through the control chat, never at the PC
const helper = src.slice(src.indexOf("$signinHelper = @'"), src.indexOf("\n'@", src.indexOf("$signinHelper = @'")));
test("sign-in helper: claude auth login hidden, no browser, URL out, code in", () => {
  expect(helper).toMatch(/\$psi\.Arguments = 'auth login'/);
  expect(helper).toMatch(/CreateNoWindow = \$true/);
  expect(helper).toMatch(/RedirectStandardInput = \$true/);
  expect(helper).toMatch(/EnvironmentVariables\['BROWSER'\]/);
  expect(helper).toMatch(/signin-url\.txt/);
  expect(helper).toMatch(/signin-code\.txt/);
  expect(helper).toMatch(/StandardInput\.WriteLine\(\$code\)/);
  expect(helper).toMatch(/Mutex\(\$false, 'Local\\degoog-signin'\)/);
});
test("signed out: the note carries the URL and says to paste the code in the control chat", () => {
  expect(src).not.toMatch(/\$signinNote/);
  const n = body(src, "Signin-Note");
  expect(n).toMatch(/Start-Signin/);
  expect(n).toMatch(/Open \$u .*paste the code it shows into the degoog control chat/);
  expect(body(src, "Start-Signin")).toMatch(/-WindowStyle Hidden/);
  expect(src).toMatch(/function SendReports \{\s*Check-Signin/);
  const c = body(src, "Check-Signin");
  expect(c).toMatch(/claude auth status --json/);
  expect(c).toMatch(/Clear-Note 'signin'/);
});
test("watcher hands a 'signin' wake's code to the helper and doesn't wait for idle", () => {
  expect(watcher).toMatch(/\$ev\.kind -eq 'signin'/);
  expect(watcher).toMatch(/signin-code\.txt/);
  expect(watcher).toMatch(/signin-wake\.txt/);
  expect(watcher).toMatch(/-notin 'reports', 'signin'/);
});
test("ct-wait.js: an ntfy 'signin <code>' wakes at once with the code; a release ping still waits for idle", async () => {
  const { spawn } = await import("node:child_process");
  const os = await import("node:os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctw-"));
  fs.writeFileSync(path.join(dir, "pc.json"), JSON.stringify({ last: Date.now() }));
  const run = (msg) => new Promise((res) => {
    const srv = Bun.serve({ port: 0, fetch: () => new Response(JSON.stringify({ event: "message", id: "m1", message: msg }) + "\n" + "") });
    const p = spawn("bun", [path.join(import.meta.dir, "..", "files", "ct-wait.js"), dir, "t", "-", "-", "0", "wait"], { env: { ...process.env, CT_NTFY: `http://127.0.0.1:${srv.port}`, CT_SOCK: path.join(dir, "none.sock") } });
    let o = ""; p.stdout.on("data", (d) => (o += d));
    const k = setTimeout(() => p.kill(), 3000);
    p.on("exit", () => { clearTimeout(k); srv.stop(true); res(o.trim()); });
  });
  expect(JSON.parse(await run("signin abc#def"))).toEqual({ kind: "signin", id: "m1", code: "abc#def" });
  expect(JSON.parse(await run("signin"))).toEqual({ kind: "signin", id: "m1", code: "" });
  expect(await run("released v250")).toBe(""); // a release waits 15 s without a search: nothing within 3 s
});
test("a sign-in from afar into another account is signed out again (public topics)", () => {
  const c = body(src, "Check-Signin");
  expect(c).toMatch(/oauthAccount/);
  expect(c).toMatch(/signin-account\.txt/);
  expect(c).toMatch(/claude auth logout/);
});
// task 45, second finding (feed 2026-12-08 ~18:30 UTC): "lane started: task 45" at 12:58 and 13:19 ET, no claim ever
// landed, then "4 starts in 24 h" paused tasks. A start now counts only once its chat claims.
test("lane starts: auto mode, CLI kept attached, claim checked, no-claim = failed start", () => {
  const ns = src.slice(src.indexOf("$newSessPs = @'"), src.indexOf("\n'@", src.indexOf("$newSessPs = @'")));
  expect(ns).toMatch(/param\(\$promptFile, \$outFile, \$repo, \$waitSec, \$model, \$perm, \$hold\)/);
  expect(ns).toMatch(/'--permission-mode', \$perm/);
  expect(ns).toMatch(/\$id -and \[int\]\$hold -gt 0/);
  const b = body(src, "Start-Lanes");
  expect(b).toMatch(/\$perm = 'auto'/);
  expect(b).toMatch(/'200', \$model, .*'60'\)/);
  expect(b).toMatch(/Lane-Prompt \$k\.n/);
  // the old "a start < 20 min old is running" rule is gone; a start has $claimWait min to claim
  expect(b).not.toMatch(/TotalMinutes -lt 20\)/);
  expect(b).toMatch(/\$since -ge \$claimWait/);
  expect(b).toMatch(/`tnoclaim`t/);
  expect(b).toMatch(/`tclaimed`t/);
  expect(b).toMatch(/Lane-Log "lane start failed: task \$nm, chat/);
  expect(b).toMatch(/Send-ToSession \$lastOk\[0\]\.id \(Lane-Prompt \$nm\) 120000/);
  // the daily cap counts claimed chats; a no-claim retries like a failed start
  expect(b).toMatch(/\$_\.how -eq 'claimed' -and \(\$nowU - \$_\.at\)\.TotalHours -lt 24/);
  expect(b).toMatch(/\$_\.how -in 'fail', 'noclaim' \} \| Sort-Object at/);
  expect(src).toMatch(/\$claimWait = 6\b/);
  // the prompt has no double quote (it is passed as one quoted argument)
  const lp = /function Lane-Prompt\(\$n\) \{ "([^"]*)" \}/.exec(src);
  expect(lp).not.toBeNull();
  expect(lp[1]).toMatch(/sh lane\.sh claim \$\{n\}/);
});

// task 71 (2026-12-10 job.lanes): never-claimed chats all claimed at the next 5-h usage reset, so after a noclaim no new
// chat starts (any task) until some chat claims after it or 5 h pass; a claimed line is never "-1 min after its start".
test("lane starts: a noclaim holds every new start until a claim lands or 5 h pass", () => {
  const b = body(src, "Start-Lanes");
  expect(b).toMatch(/\$nc\.Add\(\$nowU\)/);
  expect(b).toMatch(/\$stallAt = .*'noclaim'.*TotalHours -lt 5 -and \(-not \$lastClaim\.Count -or \$_ -gt \$lastClaim\[0\]\)/);
  const hold = b.indexOf("if ($stallAt.Count)"), start = b.indexOf("$ps1 = Join-Path $dir 'new-session.ps1'");
  expect(hold).toBeGreaterThan(0);
  expect(hold).toBeLessThan(start);
  expect(b).toMatch(/held \(chats queued since/);
  expect(b).toMatch(/\[math\]::Max\(0, \[int\]\(\$since - \$claimM\)\)/);
});

// ⚑ updateIssue 2026-12-10 22:12 UTC: "1 FAIL" arrived with no FAIL row; the PC job's Tail kept only the last 2800
// characters of the installer output, and the FAIL row sits above the engine rows. Tail must keep FAIL rows first.
test("Tail keeps the self-check's FAIL rows when it cuts the installer output", () => {
  const b = body(src, "Tail");
  expect(b).toMatch(/\\bFAIL\\b/);
  expect(b).toMatch(/clean-titles self-check/);
  expect(b).toMatch(/2800/);
  // the old one-liner (last 2800 characters only) is gone
  expect(src).not.toMatch(/function Tail\(\$t\) \{ if \(\$t\.Length -gt 2800\) \{ \$t\.Substring\(\$t\.Length - 2800\) \} else \{ \$t \} \}/);
});

// Audit B9 (M13): `$retired += $id;  # ... Lane-Log "..."` put the retire event's Lane-Log inside the comment, so it
// never ran. No line may hide a Lane-Log call after a `#` comment.
test("no Lane-Log call sits inside a trailing comment (reports retire is logged)", () => {
  const bad = src.split(/\r?\n/).filter((l) => /#[^"'\n]*\bLane-Log "/.test(l));
  expect(bad).toEqual([]);
  expect(src).toMatch(/\n\s*Lane-Log "reports session \$id retired/);
});
test("task 150: PAUSED.md on main skips lanes and reports; only a 404 unpauses", () => {
  const g = body(src, "Get-Paused");
  expect(g).toMatch(/degoog\/wip\/PAUSED\.md/);
  expect(g).toMatch(/404/);
  const r = body(src, "SendReports");
  expect(r).toMatch(/Get-Paused/);
  expect(r).toMatch(/lane\/report skipped: paused/);
  expect(r).toMatch(/else \{ SendReportsCore; Start-Lanes \}/);
});

// task 137: a [needs: pc] task is no longer only skipped: once its own [wait:] is met the PC runs it itself (headless
// `claude -p`, its own clone, the lane prompt, claim checked like any lane), one at a time, never a cloud start.
test("task 137: needs-pc tasks run on the PC, not in the cloud", () => {
  const b = body(src, "Start-Lanes");
  expect(b).not.toMatch(/-or \(\$t -match '\\\[needs:\\s\*pc'\)\)/);
  expect(b).toMatch(/pc = \$t -match '\\\[needs:\\s\*pc'/);
  const pcAt = b.indexOf("if ($k.pc) {"), cloudAt = b.indexOf("$ps1 = Join-Path $dir 'new-session.ps1'");
  expect(pcAt).toBeGreaterThan(0);
  expect(pcAt).toBeLessThan(cloudAt);
  expect(b).toMatch(/Start-PcLane \$k\.n \$model/);
  expect(b).toMatch(/PC lane busy/);
  expect(b).toMatch(/\$lastOk\[0\]\.id -like 'pc:\*'/);
  const s = body(src, "Start-PcLane");
  expect(s).toMatch(/-p --permission-mode auto --model \$model/);
  expect(s).toMatch(/Lane-Prompt \$n/);
  expect(s).toMatch(/lane-repo/);
  expect(s).toMatch(/-WindowStyle Hidden/);
  const e = body(src, "PcLane-Env");
  expect(e).toMatch(/GCM_INTERACTIVE = 'never'/);
  expect(e).toMatch(/GIT_TERMINAL_PROMPT = '0'/);
  expect(body(src, "PcLane-Live")).toMatch(/TotalHours -ge 6/);
});

// task 168: a reports chat never raises a card and its work is never dropped: blocked / no answer / no trace after
// 60 min = its ids go to control (server ?stuck=, feed st) and the chat is retired; nothing changes a permission mode
test("stuck reports go to control and retire the chat, never a card", () => {
  const core = body(src, "SendReportsCore"), send = body(src, "Send-ToSession");
  expect(send).toMatch(/reply = .*\$j\.result/);
  expect(send).toMatch(/killed = \[bool\]\$killed/);
  expect(core).toMatch(/Check-Pending \$c/);
  // checked before the "nothing waiting" return, so a quiet day still finds old sends
  expect(core.indexOf("Check-Pending $c")).toBeLessThan(core.indexOf("if (-not $w.n -or -not $w.send) { return }"));
  expect(core).toMatch(/if \(\$r\.killed\) \{ [^\n]*sent=1[^\n]*Mark-Stuck \$c \$ids \$id/);
  expect(core).toMatch(/\$r\.reply -match '\^\\W\*blocked'\) \{ [^\n]*Mark-Stuck \$c \$ids \$id/);
  expect(core).toMatch(/Add-Content -Path \$pendF -Value "\$\(\[DateTimeOffset\]::UtcNow\.ToUnixTimeSeconds\(\)\) \$id \$ids"; Wake-At \(Get-Date\)\.AddMinutes\(61\)/);
  const cp = body(src, "Check-Pending");
  expect(cp).toMatch(/-lt 3600/);
  expect(cp).toMatch(/Read-Main 'degoog\/wip\/files\/fixed\.json'/);
  expect(cp).toMatch(/Get-NextMd/);
  expect(cp).toMatch(/if \(\$null -eq \$u\) \{ \$keep \+= \$l; continue \}/); // main unreadable: never marked stuck blind
  const ms = body(src, "Mark-Stuck");
  expect(ms).toMatch(/Bridge \$c flags "stuck=\$ids"/);
  expect(ms).toMatch(/Retire-Reports \$sid/);
  expect(body(src, "Retire-Reports")).toMatch(/reports-session-retired\.txt/);
  const ui = body(src, "Untraced-Ids");
  expect(ui).toMatch(/fixed\.json|\$fixedTxt -notmatch/);
  expect(ui).toMatch(/\$nextTxt -notmatch "⚑\$_\(\?!\\d\)"/);
  for (const t of [cp, ms, ui, body(src, "Retire-Reports"), send, body(src, "New-ReportsSession")]) expect(t).not.toMatch(/permission-mode|dangerously|add_repo/i);
});

// 2026-12-23: Windows asked Alex to let "bun" through its firewall while a task ran the tests on the PC: a server without an
// address listens on the whole network. test/setup.js makes this computer the default for every test
test("a test's fake server answers this computer only, so Windows never asks", () => {
  const s = Bun.serve({ port: 0, fetch: () => new Response("") });
  try { expect(s.hostname).toBe("127.0.0.1"); } finally { s.stop(true); }
});
