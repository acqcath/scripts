// Task 278 (Alex 2026-12-26: "use its actual capability on my iphone like gpt replacement or on my pc like sonnet
// replacement"; no thinking for degoog): degoog's AI is the 35B in one Basalt process on Windows. These fail before
// task 278: the box asked ct-vision's small chat model (/chat NDJSON), fell back to ai-summary's model, and the watcher
// told ct-vision (not Basalt) about games.
import { test, expect } from "bun:test";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const S = await import("../files/index.js");

const rs = [{ t: "Golden Gate Bridge history", s: "The Golden Gate Bridge opened in 1937.", u: "https://a.example.com/ggb" }];
const sse = (o) => `data: ${JSON.stringify(o)}\n\n`;
// a fake Basalt: state "ok" | "game" (paused) ; records every ask with its headers
const fakeBasalt = (st) => {
  const asks = [], s = { state: st };
  const srv = Bun.serve({ port: 0, async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/health") return Response.json(s.state === "game" ? { loaded: false, paused: true } : { loaded: true });
    if (u.pathname !== "/v1/chat/completions") return new Response("no", { status: 404 });
    const b = await req.json();
    asks.push({ b, auth: req.headers.get("authorization") });
    if (s.state === "game") return Response.json({ error: { message: "the server is paused" } }, { status: 503 });
    if (b.messages[0].content === "slow") return new Response(new ReadableStream({ async start(c) { c.enqueue(new TextEncoder().encode(sse({ choices: [{ delta: { content: "Slow. " } }] }))); await new Promise((r) => setTimeout(r, 3000)); c.close(); } }));
    return new Response(sse({ choices: [{ delta: { content: "The Golden Gate Bridge " } }] }) + sse({ choices: [{ delta: { content: "opened in 1937." } }] }) + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } });
  } });
  S._setBas(`http://127.0.0.1:${srv.port}`, "k3y");
  return { asks, srv, s };
};
const poll = async (b) => { let p = await S.aiwPoll({ ...b, n: 0 }); while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length }); return p; };

test("basalt: the box's answer is the 35B's, thinking off, with the key", async () => {
  const { asks, srv } = fakeBasalt("ok");
  const p = await poll({ q: "when did the golden gate bridge open basalt", r: rs });
  expect(p.t).toBe("The Golden Gate Bridge opened in 1937.");
  expect(asks.length).toBe(1);
  expect(asks[0].b).toMatchObject({ model: "qwen4", stream: true, enable_thinking: false, reasoning_effort: "none", temperature: 0 });
  expect(asks[0].auth).toBe("Bearer k3y");
  srv.stop(true);
});

test("basalt: paused for a game = the box says so at once (g 1); after the game the same search answers", async () => {
  const { asks, srv, s } = fakeBasalt("game");
  const b = { q: "when did the golden gate bridge open basalt game", r: rs }, t0 = Date.now();
  let p = await poll(b);
  expect(Date.now() - t0).toBeLessThan(3000);
  expect(p).toMatchObject({ t: "", d: 1, x: 1, g: 1 });
  expect(asks.length).toBe(0);
  s.state = "ok";
  await new Promise((r) => setTimeout(r, 1100)); // the health read is kept a second
  p = await poll(b);
  expect(p.t).toBe("The Golden Gate Bridge opened in 1937.");
  expect(p.g).toBeUndefined();
  srv.stop(true);
});

test("basalt: not running = 'isn't available' at once (g 2); no other model is asked", async () => {
  let other = 0;
  const ai = Bun.serve({ port: 0, fetch() { other++; return Response.json({ choices: [{ message: { content: "A smaller model's answer." } }] }); } });
  S.aiClSet({ aiBase: `http://127.0.0.1:${ai.port}/v1`, aiModel: "small" });
  S._setBas("http://127.0.0.1:9", "");
  const t0 = Date.now();
  const p = await poll({ q: "when did the golden gate bridge open basalt down", r: rs });
  expect(Date.now() - t0).toBeLessThan(3000);
  expect(p).toMatchObject({ t: "", d: 1, x: 1, g: 2 });
  expect(other).toBe(0);
  ai.stop(true);
});

test("basalt: a box ask stops a running background ask (why Preempted), two run at once otherwise", async () => {
  const { srv } = fakeBasalt("ok");
  const bg = S.visChatStream([{ role: "user", content: "slow" }], 50, () => {}, { pri: 2 });
  await new Promise((r) => setTimeout(r, 50));
  const boxP = S.visChatStream([{ role: "user", content: "y" }], 50, () => {}, { pri: 0 });
  expect((await bg).why).toBe("Preempted");
  expect((await boxP).ok).toBe(true);
  srv.stop(true);
});

test("basalt: the PC watcher runs one Basalt on 127.0.0.1, pauses it for games, serves the page on the tailnet only", () => {
  const job = fs.readFileSync(new URL("../../autoupdate-job.ps1", import.meta.url), "utf8");
  expect(job).toContain("public static class Basalt");
  expect(job).toContain("var o = Basalt.Settle(on, () => sends.Count > 0);"); // task 296: kept until /health shows it
  expect(job).not.toContain("8077/chat/game");
  expect(job).toContain("\\\"host\\\": \\\"127.0.0.1\\\"");
  expect(job).toContain("\\\"max-running\\\": 2");
  expect(job).toContain("\"serve --bg --https=\" + port + \" http://127.0.0.1:\" + port");
  expect(job).not.toMatch(/funnel/);
  expect(job).toContain("p.Exited += (s, e) => Ended(p)");
  const app = fs.readFileSync(new URL("../files/vision/app.py", import.meta.url), "utf8");
  for (const gone of ['"/chat"', '"/chat/game"', '"/score"', '"/near"', "CHAT_SMALL"]) expect(app).not.toContain(gone);
});

// Task 318 (2026-12-29): the 35B's serve settings, each tried alone against the start three times (queue/found/318.md).
// Only a longer context won (65536 tokens for long chats and the coding agent, no cost measured); the rest stayed as they were.
test("task 318: the watcher's Basalt config has 65536 tokens of context and keeps the settings that won", () => {
  const job = fs.readFileSync(new URL("../../autoupdate-job.ps1", import.meta.url), "utf8");
  const m = job.match(/public static string Config\(string model\) \{\s*return (.*);\s*\}/);
  expect(m).not.toBeNull();
  const cfg = JSON.parse((0, eval)(m[1].replace('model.Replace("\\\\", "/")', '"C:/m/stq3.basalt"')));
  expect(cfg.models[0]).toMatchObject({ model: "C:/m/stq3.basalt", kv: "int8", "max-context": 65536, drafter: "dflash2", "max-running": 2, "ram-reserve-mib": 2048, "checkpoint-pool-mib": 1024 });
  expect(cfg.models[0]["expert-profile-save"]).toBeUndefined();
  // task 330: pictures (a pasted screenshot, OpenWhispr's screen context) need vision on; dynamic = no card memory at rest
  expect(cfg.models[0].vision).toBe("dynamic");
  expect(cfg.server.vision).toBeUndefined();
  expect(job).toContain('public const string Ver = "v0.11.0"');
});

// Task 318.1: a newer engine gets its Python packages (`uv sync --frozen`) before the watcher switches to it; a failed sync keeps the old one.
test("task 318.1: a version bump installs packages before switching, and keeps the old version if that fails", () => {
  const job = fs.readFileSync(new URL("../../autoupdate-job.ps1", import.meta.url), "utf8");
  const f = job.slice(job.indexOf("public static string Choose()"));
  const body = f.slice(0, f.indexOf("static int LastExit"));
  const iSync = body.indexOf('"sync --frozen --project');
  const iMark = body.indexOf("File.WriteAllText(marker");
  expect(iSync).toBeGreaterThan(-1);
  expect(iMark).toBeGreaterThan(iSync); // the marker (and the switch to Ver) only after the sync
  expect(body).toContain("if (LastExit == 0)"); // only a clean exit switches
  expect(body.slice(body.indexOf("LastExit == 0"))).toMatch(/keeping " \+ Base[\s\S]*return Base;/); // failure: the old one, logged
  // Boot picks the version before it looks for basalt.exe / writes the config / launches
  const boot = job.slice(job.indexOf("static void Boot()"));
  expect(boot.indexOf("use = Choose();")).toBeGreaterThan(-1);
  expect(boot.indexOf("use = Choose();")).toBeLessThan(boot.indexOf("File.Exists(Bin)"));
  expect(job).toContain("static string Bin { get { return BinOf(use); } }");
});

// Task 338 (Alex 2026-12-30): the 35B is the uncensored pack (task 314's numbers); stq3.basalt stays as the fallback when the new
// file is missing or failed to load, and a watcher that adopts a running Basalt restarts it once, idle, when its config changed
// (task 318.1: the old settings stayed until Basalt itself restarted).
test("task 338: the watcher runs the uncensored pack, falls back to stq3, and applies a changed config to an adopted Basalt", () => {
  const job = fs.readFileSync(new URL("../../autoupdate-job.ps1", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  expect(job).toContain('public const string Want = @"models\\Qwen4-35B-A3B-Uncensored-STQ-3.000bpw-16GB.basalt", Old = @"models\\stq3.basalt";');
  expect(job).toContain("public static string Pick(bool wantThere, long wantSize, string failed) { return wantThere && failed != Mark(wantSize) ? Want : Old; }");
  expect(job).toContain('"alias\\": \\"qwen4\\"'); // the API's name stays: degoog, the chat app, OpenCode, OpenWhispr unchanged
  const boot = job.slice(job.indexOf("static void Boot()"), job.indexOf("static void Mind()"));
  expect(boot).not.toContain('B(@"models\\stq3.basalt")'); // no hard-coded old pack
  expect(boot).toMatch(/model = B\(ModelRule\.Pick\(File\.Exists\(w\), ws, failed\)\);/);
  expect(boot).toContain('": starting " + ModelRule.Old);'); // the fallback is logged
  expect(boot).toMatch(/if \(!Adopt\(\)\) Launch\(\);\n\s*else adopted = true;/); // task 344: Mind decides, from Basalt's own start
  // a failed load marks the file and starts the old one; Basalt ending before it ever loaded the new one is a failed load
  expect(job).toMatch(/static void Fail\(string why\) \{[\s\S]*model-failed\.txt[\s\S]*model = B\(ModelRule\.Old\); cfg = Config\(model\); File\.WriteAllText\(B\("degoog\.json"\), cfg\);[\s\S]*Restart\(/);
  expect(job).toMatch(/if \(!loadedOnce && model == B\(ModelRule\.Want\) && \(DateTime\.Now - started\)\.TotalMinutes < 15\) \{\n\s*new Thread\(\(\) => Fail\(/);
  // the config a launched Basalt reads is kept, so the next watcher can tell; the restart waits for no answer in flight and no game
  expect(job).toMatch(/File\.Copy\(B\("degoog\.json"\), B\("running\.json"\), true\)/);
  expect(job).toMatch(/if \(ModelRule\.RestartNow\(stale, inFlight, paused\)\) \{ stale = false; Restart\("config changed"\); \}/);
  if (process.platform !== "win32") return;
  // the watcher compiles this with PowerShell's Add-Type, where a warning is an error (2026-12-30: "Unreachable code" from
  // Ver == Base on two equal constants made the whole game + Basalt watch fail): compile it the same way and run the rules
  const ps1 = `$s = [IO.File]::ReadAllText($env:CT_JOB); $a = $s.IndexOf('$gameCs = @"'); $b = $s.IndexOf("\`n" + '"@', $a)
Invoke-Expression ($s.Substring($a, $b - $a + 3)); Add-Type -TypeDefinition $gameCs -ErrorAction Stop
$w = [Ct.ModelRule]::Want
@(([Ct.ModelRule]::Pick($true, 7, '') -eq $w), ([Ct.ModelRule]::Pick($false, 0, '') -eq [Ct.ModelRule]::Old), ([Ct.ModelRule]::Pick($true, 7, [Ct.ModelRule]::Mark(7)) -eq [Ct.ModelRule]::Old), ([Ct.ModelRule]::Pick($true, 8, [Ct.ModelRule]::Mark(7)) -eq $w), ([Ct.ModelRule]::Stale($null, 'x', '5', '5')), (-not [Ct.ModelRule]::Stale('x', 'x', '5', '5')), ([Ct.ModelRule]::RestartNow($true, 0, $false)), (-not [Ct.ModelRule]::RestartNow($true, 1, $false)), (-not [Ct.ModelRule]::RestartNow($true, 0, $true)), (-not [Ct.ModelRule]::RestartNow($false, 0, $false))) -join ','`;
  const r = Bun.spawnSync(["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ps1], { env: { ...process.env, CT_JOB: fileURLToPath(new URL("../../autoupdate-job.ps1", import.meta.url)) }, stdout: "pipe", stderr: "pipe" });
  expect(r.stderr.toString() + r.stdout.toString().trim()).toBe(Array(10).fill("True").join(","));
}, 120000);

test("a failed load of the uncensored pack is not for good: a mark over an hour old is dropped before the model is picked", () => {
  const job = fs.readFileSync(new URL("../../autoupdate-job.ps1", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const rule = (job.match(/public static bool Retry\(bool marked, double minutesOld\) \{ return ([^;]+); \}/) || [])[1];
  const retry = new Function("marked", "minutesOld", `return ${rule}`);
  expect([retry(true, 5), retry(true, 61), retry(false, 9999)]).toEqual([false, true, false]);
  const boot = job.slice(job.indexOf("static void Boot()"), job.indexOf("static void Mind()"));
  const drop = boot.search(/ModelRule\.Retry\(File\.Exists\(fm\)[\s\S]*?File\.Delete\(fm\)/);
  expect(drop).toBeGreaterThan(0);
  expect(drop).toBeLessThan(boot.indexOf("var failed = File.Exists(fm)"));
});

// Task 344 (2026-12-30 16:35): a Basalt relaunched by an older watcher ran stq3.basalt while running.json (written at 15:37 for
// another Basalt) named the new pack, so the next watcher saw "same config" and never restarted it. running.json now counts only
// for the Basalt whose start (/v1/status "started") the launching watcher recorded; the feed names a loaded file that differs
// from the config; and an install writes the new watcher.ps1 before the installer runs.
test("task 344: an adopted Basalt another watcher started is restarted, and the feed names a wrong loaded file", () => {
  const jobF = fileURLToPath(new URL("../../autoupdate-job.ps1", import.meta.url));
  const job = fs.readFileSync(jobF, "utf8").replace(/\r\n/g, "\n");
  const mind = job.slice(job.indexOf("static void Mind()"), job.indexOf("static string Body("));
  expect(mind).toContain('if (fresh && now != "") { fresh = false; try { File.WriteAllText(af, now); }');
  expect(mind).toContain("stale = ModelRule.Stale(File.Exists(rf) ? File.ReadAllText(rf) : null, cfg, File.Exists(af) ? File.ReadAllText(af).Trim() : null, now);");
  expect(job).toMatch(/File\.Copy\(B\("degoog\.json"\), B\("running\.json"\), true\); File\.Delete\(B\("running-at\.txt"\)\);[^\n]*\n\s*loadedOnce = false; fresh = true;/);
  const inst = job.lastIndexOf("$clip = $null");
  expect(job.slice(inst - 400, inst)).toMatch(/\n {2}Setup-Watcher\n\s*$/);
  expect(job).toMatch(/function Finish-Wake \{\n {2}Check-Signin\n {2}Check-Basalt\n/);
  if (process.platform !== "win32") return;
  const ps1 = String.raw`$s = [IO.File]::ReadAllText($env:CT_JOB); $a = $s.IndexOf('$gameCs = @"'); $b = $s.IndexOf([string][char]10 + '"@', $a)
Invoke-Expression ($s.Substring($a, $b - $a + 3)); Add-Type -TypeDefinition $gameCs -ErrorAction Stop
$a = $s.IndexOf('function Basalt-Mismatch'); $b = $s.IndexOf('function Check-Basalt', $a); Invoke-Expression $s.Substring($a, $b - $a)
$cfg = '{ "version": 2, "models": [{ "model": "C:/x/basalt/models/Qwen4-35B-A3B-Uncensored-STQ-3.000bpw-16GB.basalt", "alias": "qwen4" }] }'
$st = '{"service": "basalt", "loaded": true, "started": 1798666510, "uptime_s": 6093}'
@(
  ([Ct.ModelRule]::StartedOf($st) -eq '1798666510'),
  ([Ct.ModelRule]::Stale('c', 'c', '1798631820', [Ct.ModelRule]::StartedOf($st))),
  ([Ct.ModelRule]::Stale('c', 'c', $null, '1798666510')),
  (-not [Ct.ModelRule]::Stale('c', 'c', '1798666510', '1798666510')),
  ([Ct.ModelRule]::Stale('c', 'd', '1798666510', '1798666510')),
  ((Basalt-Mismatch @('basalt.exe serve --config "C:\x\degoog.json"', 'C:\x\bin\basalt.exe --serve --model C:\x\basalt\models\stq3.basalt --kv int8') $cfg) -match 'stq3\.basalt loaded but its config names Qwen4-35B'),
  ((Basalt-Mismatch @('C:\x\bin\basalt.exe --serve --model C:\x\basalt\models\Qwen4-35B-A3B-Uncensored-STQ-3.000bpw-16GB.basalt --vision') $cfg) -eq ''),
  ((Basalt-Mismatch @('basalt.exe serve --config "C:\x\degoog.json"') $cfg) -eq '')
) -join ','`;
  const r = Bun.spawnSync(["powershell.exe", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", ps1], { env: { ...process.env, CT_JOB: jobF }, stdout: "pipe", stderr: "pipe" });
  expect(r.stderr.toString() + r.stdout.toString().trim()).toBe(Array(8).fill("True").join(","));
}, 120000);
