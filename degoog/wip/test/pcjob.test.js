// NEXT task 45 (2026-12-08): the PC job kept running while job.lanes went silent for hours and v229 never installed.
// The PC job is PowerShell (not runnable here), so these are static checks on ../autoupdate-job.ps1 that FAIL on the
// build before task 45 (CT_PCJOB=<old copy> bun test test/pcjob.test.js) and pass now.
import { fwd } from "./winenv.js";
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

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
  // install.ps1 and the runner go through it (no raw-only read left)
  expect(body(src, "Start-Runner")).toMatch(/Read-Main 'degoog\/runner\.js'/);
  expect(src).toMatch(/Read-Main 'degoog\/install\.ps1'/);
  expect(src).not.toMatch(/Invoke-WebRequest "https:\/\/raw\.githubusercontent\.com[^"]*(runner\.js|install\.ps1)"/);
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


test("install path: every early return and the failure path write a feed line", () => {
  const main = src.slice(src.lastIndexOf("\ntry {"));
  // (Judge, which logs each outcome, may be the line before)
  const ls = main.split("\n");
  const rets = ls.map((l, i) => (/Finish-Wake; return/.test(l) ? ls[i - 1] + "\n" + l : null)).filter(Boolean);
  expect(rets.length).toBeGreaterThan(3);
  for (const l of rets) expect(l, l.trim().slice(-120)).toMatch(/Stop-Log|^\s*Judge /m);
  expect(main.slice(main.indexOf("} catch {"))).toMatch(/Stop-Log 'install'/);
  // each install's outcome too
  expect((body(src, "Judge").match(/Stop-Log 'install'/g) || []).length).toBeGreaterThanOrEqual(3);
});

// NEXT task 10 (v250): a signed-out PC CLI is signed back in from Alex's phone through the control chat, never at the PC
const helper = src.slice(src.indexOf("$signinHelper = @'"), src.indexOf("\n'@", src.indexOf("$signinHelper = @'")));
// task 260: while the runner holds runner\guard (`pause --for <id>`), no install restarts degoog under the guarded task
test("no install while a pause guards a task: the job reads the runner's guard file before anything of the install", () => {
  const i = src.indexOf("if ($env:CT_BUSY) { Finish-Wake; return }"), g = src.indexOf("if (Test-Path $guardF) { Stop-Log 'install'"), inst = src.indexOf("$inst = Join-Path $dir 'installer.ps1'");
  expect(src).toContain("$guardF = Join-Path $dir 'runner\\guard'");
  expect(i).toBeGreaterThan(0); expect(g).toBeGreaterThan(i); expect(inst).toBeGreaterThan(g);
  expect(src.slice(g, src.indexOf("\n", g))).toContain("Finish-Wake; return }");
});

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
  expect(src).toMatch(/function Finish-Wake \{\s*Check-Signin/);
  const c = body(src, "Check-Signin");
  expect(c).toMatch(/claude auth status --json/);
  expect(c).toMatch(/Clear-Note 'signin'/);
});
test("watcher hands a 'signin' wake's code to the helper", () => {
  expect(watcher).toMatch(/\$ev\.kind -eq 'signin'/);
  expect(watcher).toMatch(/signin-code\.txt/);
  expect(watcher).toMatch(/signin-wake\.txt/);
});
// Alex 2026-12-23: "a couple times im confused why i cant search": 22 installs that day, each allowed 15 s after his last search
test("an install waits for 10 quiet minutes; tasks, ⚑ and sign-ins start at once", async () => {
  const { spawn } = await import("node:child_process");
  const os = await import("node:os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctw-")), sha = (c) => c.repeat(40);
  let git = `003d${sha("a")} refs/heads/main\n003d${sha("b")} refs/heads/wake\n0000`, asked = 0;
  const run = ({ msg = "", mode = "wait", ago = 0, rev = "", handled = "-", ms = 2500, idle = "", gitUp = true, look = "300" } = {}) => new Promise((res) => {
    fs.writeFileSync(path.join(dir, "pc.json"), JSON.stringify({ last: Date.now() - ago, rev }));
    const srv = Bun.serve({ port: 0, fetch: (q) => (new URL(q.url).pathname === "/git" ? (asked++, gitUp ? new Response(git) : new Response("x", { status: 503 })) : new Response(msg ? JSON.stringify({ event: "message", id: "m1", message: msg }) + "\n" : "")) });
    const p = spawn("bun", [path.join(import.meta.dir, "..", "files", "ct-wait.js"), dir, "t", "s0", handled, "0", mode], { env: { ...process.env, CT_NTFY: `http://127.0.0.1:${srv.port}`, CT_REFS: `http://127.0.0.1:${srv.port}/git`, CT_LOOK: look, ...(idle ? { CT_IDLE: idle } : {}), CT_SOCK: path.join(dir, "none.sock") } });
    let o = ""; p.stdout.on("data", (d) => (o += d));
    const k = setTimeout(() => p.kill(), ms);
    p.on("exit", () => { clearTimeout(k); srv.stop(true); res(o.trim() && JSON.parse(o)); });
  });
  expect(await run({ mode: "start" })).toEqual({ kind: "update", id: "s0", idle: false }); // the watcher just began: look at everything once
  expect(await run()).toBe(""); // nothing new on GitHub, nothing said
  git = git.replace(sha("b"), sha("c"));
  expect(await run()).toEqual({ kind: "update", id: "s0", idle: false }); // the dg chat's knock, no ntfy; he searched just now, so no install
  expect(await run({ ago: 11 * 60000 })).toBe(""); // told once
  git = git.replace(sha("a"), sha("d"));
  expect(await run({ ago: 11 * 60000 })).toEqual({ kind: "update", id: "s0", idle: true }); // a release after 11 quiet minutes
  expect(await run({ msg: "released v250" })).toEqual({ kind: "update", id: "m1", idle: false }); // the release check's ping
  expect(await run({ msg: "signin abc#def" })).toEqual({ kind: "signin", id: "m1", code: "abc#def", idle: false });
  expect(await run({ msg: "signin" })).toEqual({ kind: "signin", id: "m1", code: "", idle: false });
  expect(await run({ mode: "due", ago: 30000 })).toBe(""); // an install waits: 30 s of quiet is not enough
  expect(await run({ mode: "due", idle: "900" })).toEqual({ kind: "idle", idle: true });
  expect(await run({ mode: "due", rev: "r5" })).toEqual({ kind: "reports", rev: "r5", idle: false }); // and it still hears everything else
  git = git.replace(sha("c"), sha("e"));
  expect(await run({ gitUp: false })).toBe(""); expect((await run()).kind).toBe("update"); // GitHub away: found at the next look
  expect(asked).toBeGreaterThan(5);
  // the watcher: only a quiet, game-free moment runs the whole job; anything else runs it without the install and keeps mode due
  expect(watcher).toContain("$quiet = $ev.idle -and -not $game");
  expect(watcher).toContain("if ($quiet) { $mode = 'wait' } else { $mode = 'due'; $env:CT_BUSY = '1' }");
  expect(src).toContain("if ($env:CT_BUSY) { Finish-Wake; return }");
}, 60000);
test("a sign-in from afar into another account is signed out again (public topics)", () => {
  const c = body(src, "Check-Signin");
  expect(c).toMatch(/oauthAccount/);
  expect(c).toMatch(/signin-account\.txt/);
  expect(c).toMatch(/claude auth logout/);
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




// 2026-12-23: Windows asked Alex to let "bun" through its firewall while a task ran the tests on the PC: a server without an
// address listens on the whole network. test/setup.js makes this computer the default for every test
test("a test's fake server answers this computer only, so Windows never asks", () => {
  const s = Bun.serve({ port: 0, fetch: () => new Response("") });
  try { expect(s.hostname).toBe("127.0.0.1"); } finally { s.stop(true); }
});

test("every wake starts the runner, hands over the waits and posts; a new runner must pass its own test first", () => {
  expect(body(src, "Finish-Wake").replace(/\s+/g, " ")).toMatch(/Check-Signin Start-Runner Setup-Watcher; Push-Needs; PostStatus/);
  const r = body(src, "Start-Runner");
  expect(r.indexOf("selftest ok")).toBeLessThan(r.indexOf("Move-Item $newF $liveF")); expect(r).toMatch(/liveF`" check"/); expect(r).toMatch(/error\.txt/);
  expect(body(src, "Push-Needs")).toMatch(/runner\\waits\.json/);
});

// search was gone ~13 s at every update; 9.3 s of it was the start script's chown over 7000 files (2026-12-23)
test("an update sets the files' owner before the restart, so degoog's start script skips it once", async () => {
  const os = await import("node:os"), { spawnSync } = await import("node:child_process");
  const inst = fs.readFileSync(path.join(import.meta.dir, "../../install.ps1"), "utf8"), line = inst.match(/^docker exec -u 0 \$c sh -c '(grep -q ct-owned .*)'$/m)[1].replaceAll("''", "'");
  expect(line).not.toContain('"'); // Windows PowerShell drops double quotes on the way to a program
  expect(inst.indexOf("ct-owned")).toBeLessThan(inst.indexOf("docker restart -t 2 $c"));
  const d = fwd(fs.mkdtempSync(path.join(os.tmpdir(), "own-"))), at = (x) => x.replaceAll("/entrypoint.sh", `${d}/entry.sh`).replaceAll("/tmp/ct-owned", `${d}/ct-owned`).replaceAll("/app/data", `${d}/data`);
  fs.mkdirSync(`${d}/bin`); for (const n of ["chown", "su-exec"]) fs.writeFileSync(`${d}/bin/${n}`, `#!/bin/sh\necho ${n} >> ${d}/calls\n`, { mode: 0o755 });
  fs.writeFileSync(`${d}/entry.sh`, at("#!/bin/sh\nPUID=${PUID:-1000}\nPGID=${PGID:-1000}\n\nmkdir -p /app/data\nchown -R ${PUID}:${PGID} /app/data\n\nexec su-exec ${PUID}:${PGID} bun run src/server/index.ts\n"));
  const sh = (a) => { const r = spawnSync("sh", a, { encoding: "utf8", env: { ...process.env, PATH: `${d}/bin:${process.env.PATH}` } }); expect([r.status, r.stderr]).toEqual([0, ""]); };
  const calls = () => { const c = fs.readFileSync(`${d}/calls`, "utf8").trim().split("\n"); fs.rmSync(`${d}/calls`); return c; };
  for (let i = 0; i < 2; i++) { // the second update meets a start script that is already changed
    sh(["-c", at(line)]); expect(calls()).toEqual(["chown"]); // while degoog still answers
    sh([`${d}/entry.sh`]); expect(calls()).toEqual(["su-exec"]); // the update's restart
    sh([`${d}/entry.sh`]); expect(calls()).toEqual(["chown", "su-exec"]); // any other restart
  }
});

// task 273: a full-screen video in any installed browser or player (not only the default) is not a game
test("watcher knows every registered browser and video player, not only the default", () => {
  expect(watcher).toMatch(/Clients\+StartMenuInternet|StartMenuInternet/);
  expect(watcher).toMatch(/"Media"/);
  expect(watcher).toMatch(/return Registered\(name\)/);
  expect(watcher).toMatch(/viewer = Viewer\(name\)/);
});

// task 291: ShareX's capture overlay (full screen for a moment, no card use) kept the AI off for hours. The rule is run for real
// game.txt on the PC had 2 "game:" lines, both ShareX = 0 right, 2 wrong before; 0 called after.
// the C# rule has no Windows calls, so its lines run as JavaScript here (same operators), on any machine
const rule = (call) => {
  const cs = watcher.slice(watcher.indexOf("public static class GameRule"), watcher.indexOf("public static class Game {"));
  const js = cs.replace(/public const double/, "const").replace(/public static bool (\w+)\(([^)]*)\)/g, (m, n, a) => `function ${n}(${a.replace(/\b(int|bool|double) /g, "")})`)
    .replace(/^public static class GameRule \{/, "").replace(/\}\s*$/, "").replace(/\/\/.*$/gm, "");
  return new Function(`${js}; return [${call}];`)();
};
test("task 291: a program full screen for a few seconds, or not using the card, is never a game", () => {
  // ShareX: state 2, 2 s full screen, no card; and one full screen long but idle on the card
  expect(rule("Is(2,false,false,2,0), Is(2,false,false,60,0), Is(2,false,false,60,1.5), Is(2,true,false,60,50), Is(2,false,true,60,50)"))
    .toEqual([false, false, false, false, false]);
});
test("task 291: a real game still gets the whole card, also after a moment in another window", () => {
  expect(rule("Is(3,false,false,0,0), Is(2,false,false,12,40), Is(2,false,false,12,-1)"))
    .toEqual([true, true, true]); // exclusive Direct3D at once; borderless after 10 s on the card; card use unknown = still a game
  // behind another window but still drawing, or idle for one check only: kept; idle twice in the background: card back
  expect(rule("Release(false,30,5), Release(false,0,1), Release(true,0,9), Release(false,-1,9), Release(false,0,2)"))
    .toEqual([false, false, false, false, true]);
});

// task 296 (2026-12-27, v530): the AI box said "AI is off while a game is running" for hours with no game. Basalt had been
// paused for ShareX; the watcher restarted for a release and took the paused Basalt over as it was; every wake then came back
// refused (409 = busy loading, or the connection closed: the adopted Basalt's log pipe had died with the old watcher) and was
// never asked again. Now the wanted state is kept until /health shows it. The C# rule runs here as JavaScript.
const wake = (call) => {
  const cs = watcher.slice(watcher.indexOf("public static class WakeRule"), watcher.indexOf("// Task 291 (ShareX"));
  if (!cs.includes("Next(")) return null; // before task 296 there was no rule: one ask, never again
  const js = cs.replace(/public const int/, "const").replace(/public static int (\w+)\(([^)]*)\)/g, (m, n, a) => `function ${n}(${a.replace(/\b(int|bool) /g, "")})`)
    .replace(/^public static class WakeRule \{/, "").replace(/\}\s*$/, "").replace(/\/\/.*$/gm, "");
  return new Function(`${js}; return [${call}];`)();
};
test("task 296: a refused wake is asked again until /health says awake and loaded; still paused after a few = Basalt starts fresh", () => {
  // no game wanted; health after each ask: paused (the wake was refused), not loaded, not loading
  const refused = [0, 1, 2, 3, 4].map((t) => `Next(false,true,false,false,${t})`).join(",");
  expect(wake(refused)).toEqual([1, 1, 1, 1, 3]); // ask, ask again x3, then stop it and start it fresh
  expect(wake("Next(false,true,false,true,2), Next(false,false,false,true,1), Next(false,false,true,false,1)")).toEqual([2, 2, 0]); // a load running: wait for it; awake + loaded = there
  expect(wake("Next(false,false,false,false,0), Next(false,false,false,false,1)")).toEqual([0, 1]); // awake but idle-unloaded stays so; a wake asked for ends loaded
  // a game: paused and off the card; a running ask ("busy") is asked again for a minute before Basalt is restarted
  expect(wake("Next(true,true,false,false,1), Next(true,true,true,false,1), Next(true,false,true,false,0), Next(true,true,true,false,20)")).toEqual([0, 1, 1, 3]);
  const b = watcher.slice(watcher.indexOf("public static class Basalt"));
  expect(watcher).toMatch(/var o = Basalt\.Settle\(on, \(\) => sends\.Count > 0\)/); // only the newest state counts
  expect(b).toMatch(/WakeRule\.Next\(on, Flag\(h, "paused"\), Flag\(h, "loaded"\), Flag\(h, "loading"\), tries\)/);
  expect(b).toMatch(/Post\("\/wake", "\{\}"\); if \(!on\) last = Post\("\/v1\/load"/);
  const launch = b.slice(b.indexOf("static void Launch()"), b.indexOf("static void Ended("));
  expect(launch).not.toMatch(/RedirectStandardOutput|BeginOutputReadLine/); // Basalt's log never goes through the watcher's pipe
  expect(launch).toMatch(/>> \\"" \+ sl \+ "\\" 2>&1/);
  const adopt = b.slice(b.indexOf("static bool Adopt()"), b.indexOf("static void Watch("));
  expect(adopt).toMatch(/Game\.Again\(\)/); // a server taken over hears the wanted state too
  const r = b.slice(b.indexOf("static void Restart("));
  expect(r).toMatch(/ends\.Count >= 3\) \{ off = true/); // the 3-in-10-min stop stays: then the box says the AI isn't available
});

// 2026-12-27: a dead GitHub sign-in came first in the list and was picked every time; no task ran for an hour, and the fix asked
// of Alex was a key copied and saved by hand
test("the PC's GitHub sign-in: every place is tried until one works; none = a one-button window, never a file to make", () => {
  const p = body(src, "Pick-Token"), a = body(src, "Ask-GitHub"), h = src.slice(src.indexOf("$ghHelper = @'"), src.indexOf("\n'@", src.indexOf("$ghHelper = @'")));
  expect(p).toMatch(/\$env:GH_TOKEN = \$null[^]*auth token[^]*credential fill/); expect(p).toMatch(/Token-Ok \$t/);
  expect(body(src, "Token-Ok")).toMatch(/permissions\.push/);
  expect(body(src, "Task-Env")).toMatch(/Pick-Token \$gh \$g/);
  expect(h).toMatch(/github\.com\/login\/device/); expect(h).toMatch(/'auth', 'login'/);
  expect(a).not.toMatch(/\(Busy\)/); // that function only exists in the watcher
  expect(body(src, "Start-Runner")).toMatch(/Ask-GitHub \$v\.gh/); expect(src).not.toMatch(/Put a GitHub token/);
});

test("Materialious' clean layer follows main by itself, before the busy and pause stops, and a refused config rolls back", () => {
  const b = body(src, "Sync-Materialious");
  for (const f of ["nginx/default.conf", "assets/clean.css", "assets/clean.js"]) expect(b).toContain(f);
  expect(b).toMatch(/Read-Main "materialious\/clean-layer\/\$f"/);
  expect(b).toMatch(/nginx -t/);
  expect(b).toMatch(/WriteAllBytes\(\$p, \$old\[\$p\]\)/);
  const call = src.search(/^Sync-Materialious\r?$/m);
  expect(call).toBeGreaterThan(0);
  expect(call).toBeLessThan(src.indexOf("if ($env:CT_BUSY) { Finish-Wake; return }"));
});

// task 329 (2026-12-29): a wake at 21:18 never came back (no "job ran", no 30-min stop) while task 317's chat had stopped every bun.exe,
// the runner with them; nothing started the runner again for 15 h. Every program the watcher waits on now has a time limit, and the
// runner runs as its own copy of bun, which a stop by the name bun.exe doesn't reach.
test("watcher: every outside program it waits on after a wake is stopped after a time limit", () => {
  expect(body(watcher, "Timed")).toMatch(/WaitForExit\(\$sec \* 1000\)/);
  expect(body(watcher, "Timed")).toMatch(/Kill\(\)/);
  expect(body(watcher, "Main-Sha")).toMatch(/Timed \$g '-c credential\.helper= ls-remote /);
  expect(body(watcher, "Main-Sha")).not.toMatch(/& \$g [^\n]*ls-remote/);
  expect(body(watcher, "Rev")).toMatch(/Timed \$ENG "exec \$c cat /);
  expect(body(watcher, "Fetch")).toMatch(/\$r = Timed \$g "-C [^\n]*fetch -q --depth 1 origin \$ref" 120/);
});

test("the runner runs as its own copy of bun (ct-runner.exe), never as bun.exe a chat might stop by name", () => {
  const b = body(src, "Start-Runner");
  expect(b).toMatch(/Copy-Item \$bun \$rb/);
  expect(b).toMatch(/\$rb = Join-Path \$home2 'ct-runner\.exe'/);
  expect(b).toMatch(/Start-Process \$exe -ArgumentList "`"\$liveF`"", 'run'/);
  expect(b).not.toMatch(/Start-Process \$bun /);
});

// task 330.1: the installer takes minutes and restarts things; the watcher's file must already be the new one before it runs
test("the job rewrites watcher.ps1 before the installer runs, not only after it", () => {
  const i = src.indexOf("Setup-Watcher\n", src.indexOf("task 330.1")), j = src.indexOf("& ([scriptblock]::Create($code))");
  expect(src.indexOf("task 330.1")).toBeGreaterThan(0);
  expect(i).toBeGreaterThan(0); expect(i).toBeLessThan(j);
});
