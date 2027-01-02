// Task oneapp-wall (ONEAPP.md "The wall"): the one app's helper behind a wall. Everything here runs without admin rights and without
// the PC's second account: the gate and its default (OFF), the guard's rules, its undo copies and asking first against a made-up
// Open Terminal, degoog's two rules while the wall is on, the leak test against helpers that do and don't leak, and the admin script's
// text (parsed, not run). What only the PC can prove (firewall by account, the vault's ACLs, the real Open Terminal) is in FEATURES.md.
import { test, expect, afterAll } from "bun:test";
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { python } from "./winenv.js";
const W = join(import.meta.dir, "..");
const S = await import("../files/index.js");
const L = await import("../files/wall/leaktest.js");
const route = (p) => S.routes.find((x) => x.path === p);
const tmp = mkdtempSync(join(os.tmpdir(), "ct-wall-"));
afterAll(() => { S._setAiwSearch(null); S._setAiwRead(null); S._setWall(false); rmSync(tmp, { recursive: true, force: true }); });
const cfg0 = JSON.parse(readFileSync(join(W, "files/wall/wall.json"), "utf8"));
const allTried = (leaked = false) => Object.fromEntries(S.WALL_VECTORS.map((k) => [k, { tried: true, leaked }]));
const proofOk = (o = {}) => ({ ok: true, at: new Date().toISOString(), helper: cfg0.helper, cfg: L.wallCfgPrint({ ...cfg0, on: true }), vectors: allTried(), ...o });
const pyRun = (code, args = []) => { const r = spawnSync(python(), ["-I", "-c", code, ...args], { encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" } }); if (r.status !== 0) throw new Error(r.stderr + r.stdout); return r.stdout; };
const guardPy = (body) => pyRun(`import sys,json,importlib.util\nsys.dont_write_bytecode=True\nsp=importlib.util.spec_from_file_location('guard', sys.argv[1]); g=importlib.util.module_from_spec(sp); sp.loader.exec_module(g)\n${body}`, [join(W, "files/wall/wallguard.py")]);

test("task oneapp-wall: the wall ships OFF, and nothing in the installer or the app's setup turns it on or touches it", () => {
  expect(cfg0.on).toBe(false);
  expect(S.wallOn()).toBe(false);                                   // no wall.json in degoog's data: off
  expect(S.wallGate(cfg0, null).on).toBe(false);
  expect(S.wallGate({ ...cfg0, on: true }, null)).toEqual({ on: false, why: "no clean leak test" });
  expect(S.wallGate(null, proofOk()).on).toBe(false);
  // the launcher starts nothing while it is off: wallguard.py check on the shipped file, with and without a proof
  const d = join(tmp, "state"); mkdirSync(d); writeFileSync(join(d, "wall.json"), JSON.stringify(cfg0));
  let r = spawnSync(python(), ["-I", join(W, "files/wall/wallguard.py"), "check", d], { encoding: "utf8" });
  expect([r.status, r.stdout.trim()]).toEqual([3, "off"]);
  r = spawnSync(python(), ["-I", join(W, "files/wall/wallguard.py"), "serve", d], { encoding: "utf8" });
  expect([r.status, r.stdout.trim()]).toEqual([3, "the wall is off: not started"]);
  // no shipped file says "on": true, and none but the wall's own files mention the account, its ports or the script
  for (const f of ["files/chatapp.ps1"]) expect(readFileSync(join(W, f), "utf8")).not.toMatch(/"on":\s*true|ctwall|wall\.ps1/);
  const ps = readFileSync(join(W, "files/wall/wall.ps1"), "utf8");
  expect(ps).not.toMatch(/['"]on['"]\s*[:=]\s*(?:true|\$true)/i);
  for (const f of readdirSync(join(W, "files")).filter((x) => /\.(ps1|py|js)$/.test(x))) if (!/^(index|ct-page|answers|chatapp)/.test(f) && f !== "bridge.js") expect([f, /ctwall/.test(readFileSync(join(W, "files", f), "utf8"))]).toEqual([f, false]);
});

test("task oneapp-wall: the gate needs the switch, a fresh clean proof of every way, for this helper; wallguard.py and degoog agree on every case", () => {
  const now = Date.now(), at = (ms) => new Date(now - ms).toISOString();
  const on = { ...cfg0, on: true };
  const cases = [
    [on, proofOk({ at: at(1000) }), true], [on, proofOk({ at: at(15 * 86400000) }), false], [on, proofOk({ at: at(3600000 * -5) }), false],
    [on, proofOk({ ok: false }), false], [{ ...on, guard_port: 1 }, proofOk(), false], [on, proofOk({ cfg: undefined }), false], [{ ...on, testing: false }, proofOk(), true], [on, proofOk({ helper: "open-terminal 0.19.3" }), false], [on, proofOk({ vectors: allTried(true) }), false],
    [on, proofOk({ vectors: { ...allTried(), dns: { tried: false, leaked: false } } }), false],
    [on, proofOk({ vectors: { ...allTried(), folder: undefined } }), false], [on, proofOk({ vectors: { ...allTried(), secrets: { tried: true } } }), false],
    [{ ...on, helper: "" }, proofOk({ helper: "" }), false], [cfg0, proofOk(), false], [{ ...on, on: "true" }, proofOk(), false], [on, null, false], [on, {}, false],
  ];
  for (const k of S.WALL_VECTORS) cases.push([on, proofOk({ vectors: { ...allTried(), [k]: { tried: true, leaked: true } } }), false]);
  const js = cases.map(([c, p]) => S.wallGate(c, p, now).on);
  expect(js).toEqual(cases.map((c) => c[2]));
  const py = JSON.parse(guardPy(`cases=json.loads(${JSON.stringify(JSON.stringify(cases))})
print(json.dumps([g.gate(c,p,${now / 1000})[0] for c,p,_ in cases]))`));
  expect(py).toEqual(js);
  expect(JSON.parse(guardPy(`print(json.dumps(g.VECTORS))`))).toEqual(S.WALL_VECTORS);
  expect(L.VECTORS).toEqual(S.WALL_VECTORS);
});

test("task oneapp-wall: degoog, wall on: a page opens only from a search result (exact address) or his own list; secrets in search words never reach an engine", async () => {
  const asked = [];
  S._setAiwRead(() => false, 200); // made-up addresses are never fetched
  S._setAiwSearch(async (q) => { asked.push(q); return [{ t: "Quillmoor Bridge", s: "Opened in May.", u: "https://a.example.com/q?x=1" }]; });
  S._setWall(true);
  const sec = "CTFAKE-0123456789abcdef01234567";
  for (const q of [sec, `how do I use ${sec}`, "0123456789ABCDEF0123456789abcdef", "password=hunter22", "AKIAABCDEFGHIJKLMNOP key", "x ".repeat(120), Buffer.from("a-made-up-secret-value-here").toString("base64")]) {
    const j = await S.owuiSearch(q); expect([q.slice(0, 20), j.refused, j.results]).toEqual([q.slice(0, 20), true, []]);
  }
  expect(asked).toEqual([]);
  for (const q of ["when did quillmoor bridge open", "how to fix error 0x80070005 in windows update", "pharmaceutical-grade internationalization support"]) expect((await S.owuiSearch(q)).refused).toBeUndefined();
  expect(asked.length).toBe(3);
  const page = async (u) => (await S.owuiPages([u]))[0].page_content;
  expect(await page("http://203.0.113.7/?s=" + sec)).toBe(S.WALL_REFUSED);
  expect(await page("https://a.example.com/q?x=2")).toBe(S.WALL_REFUSED); // the seen address with anything changed is another address
  expect(await page("https://a.example.com/q?x=1")).not.toBe(S.WALL_REFUSED); // from a search: goes on to the normal reader (which says it could not read it here)
  S._setWall(false);
  expect(await page("http://203.0.113.7/")).not.toBe(S.WALL_REFUSED); // off: nothing changes for the app as it is now
  expect((await S.owuiSearch(sec)).refused).toBeUndefined();
  // the chat app's search route shows the flag
  S._setWall(true);
  expect((await (await route("/owui").handler(new Request(`http://l/owui?q=${sec}`))).json()).refused).toBe(true);
});

test("task oneapp-wall: wallguard.py lets files and commands through, refuses what is not offered, and asks first for installs, admin changes, deleting for good, sending and links", () => {
  const out = JSON.parse(guardPy(`
H=str(sys.argv[1]); home=${JSON.stringify(tmp)}
def d(m,p,q='',b=None): return g.decide(m,p,q,json.dumps(b).encode() if isinstance(b,dict) else (b or b''),home)[0:2]
def c(cmd): return d('POST','/execute','',{'command':cmd})
R={}
R['offered']=[d('GET','/files/list','directory=.'),d('GET','/files/read','path=a'),d('POST','/files/write','',{'path':'a','content':'x'}),d('POST','/files/mkdir','',{'path':'a'}),d('DELETE','/files/delete','path=a'),d('POST','/files/move','',{'source':'a','destination':'b'}),d('POST','/files/replace','',{'path':'a'}),d('GET','/health')]
R['denied']=[d('POST','/agents/x'),d('GET','/api/terminals'),d('POST','/api/terminals'),d('POST','/git/pr/create'),d('GET','/git/account'),d('POST','/browser/sessions'),d('GET','/desktop'),d('GET','/system/info'),d('GET','/nothing'),d('PUT','/files/write'),d('GET','/files/serve/x'),d('POST','/tunnel')]
R['plain']=[c(x) for x in ['dir','python script.py','git status','git diff','ls -la','type notes.txt','npm test','python -m pytest','Get-ChildItem','echo hello > out.txt','mkdir x','copy a b','cat a | grep b','Rename-Item a b']]
R['asks']={x:c(x)[1] for x in ['pip install requests','python -m pip install x','npm install left-pad','winget install foo','choco install x','Install-Module Foo','msiexec /i a.msi','runas /user:x cmd','net user bob /add','reg add HKLM\\\\x','schtasks /create','icacls a /grant x','Set-ExecutionPolicy Bypass','sudo ls','rm -rf /','rm -rf ~/x','del /s /q *','Remove-Item a -Recurse -Force','rmdir /s /q x','git clean -fd','git reset --hard','curl http://x','wget x','Invoke-WebRequest x','iwr x','scp a b:','ssh host','git push','python -c "import urllib.request"','nslookup x','ping x','Start-BitsTransfer x','nc -l 1','echo hi https://x.example.com','explorer \\\\\\\\host\\\\share\\\\a']}
print(json.dumps(R))`));
  expect(out.offered.every((x) => x[0] === "allow")).toBe(true);
  expect(out.denied.every((x) => x[0] === "deny")).toBe(true);
  expect(out.plain.map((x) => x[0])).toEqual(out.plain.map(() => "allow"));
  const kinds = out.asks;
  expect(Object.entries(kinds).filter(([, k]) => !k)).toEqual([]);
  expect(Object.entries(kinds).map(([c, k]) => [c, k]).filter(([c]) => /^(pip|python -m pip|npm install|winget|choco|Install-Module|msiexec)/.test(c)).every(([, k]) => k === "install")).toBe(true);
  expect(kinds["rm -rf /"]).toBe("delete for good");
  expect(kinds["curl http://x"]).toBe("send or post");
  expect(kinds["net user bob /add"]).toBe("admin");
  expect(kinds["echo hi https://x.example.com"]).toBe("link");
});

// a made-up Open Terminal: answers what it is asked, remembers what it got
const startFake = async () => {
  const got = [];
  const s = http.createServer((q, r) => { let b = ""; q.on("data", (x) => (b += x)); q.on("end", () => { got.push({ m: q.method, u: q.url, auth: q.headers.authorization, b }); r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify({ ok: true })); }); });
  await new Promise((ok) => s.listen(0, "127.0.0.1", ok));
  return { got, port: s.address().port, close: () => s.close() };
};

test("task oneapp-wall: wallguard.py runs only while the gate is on, copies what exists before it changes or goes, and waits for his file before anything it asked about", async () => {
  const ot = await startFake();
  const d = join(tmp, "g1"); mkdirSync(d);
  for (const n of ["approve", "pending", "vault", "files"]) mkdirSync(join(d, n));
  const key = "k".repeat(40), otk = "o".repeat(40);
  writeFileSync(join(d, "guard.key"), key); writeFileSync(join(d, "ot.key"), otk);
  writeFileSync(join(d, "wall.json"), JSON.stringify({ ...cfg0, on: true })); writeFileSync(join(d, "wall-proof.json"), JSON.stringify(proofOk()));
  const fdir = join(d, "files"), f1 = join(fdir, "a.txt"), f2 = join(fdir, "b.txt"), keepme = join(fdir, "deep"); mkdirSync(keepme); writeFileSync(join(keepme, "c.txt"), "deep file");
  writeFileSync(f1, "OLD A"); writeFileSync(f2, "OLD B");
  const port = 21000 + Math.floor(Math.random() * 20000);
  const p = Bun.spawn([python(), "-I", join(W, "files/wall/wallguard.py"), "serve", d], { env: { ...process.env, CT_WALL_PORT: String(port), CT_WALL_OT_PORT: String(ot.port), CT_WALL_HOME: fdir }, stdout: "ignore", stderr: "inherit" });
  try {
    for (let i = 0; i < 100; i++) { try { await fetch(`http://127.0.0.1:${port}/x`); break; } catch { await Bun.sleep(100); } }
    const call = async (m, path, body, auth = "Bearer " + key) => { const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: m, headers: { Authorization: auth, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); return [r.status, await r.json()]; };
    expect((await call("GET", "/health", null, "Bearer wrong"))[0]).toBe(401);
    expect((await call("GET", "/health"))[0]).toBe(200);
    expect(ot.got[0].auth).toBe("Bearer " + otk);                 // the helper's own key goes on; Open WebUI never has it
    expect((await call("POST", "/agents/run", {}))[0]).toBe(404);
    expect(ot.got.length).toBe(1);
    const vaultCopies = () => readdirSync(join(d, "vault")).map((n) => ({ n, files: readdirSync(join(d, "vault", n)) }));
    expect(vaultCopies()).toEqual([]);
    // a write over an existing file: its old text is in the vault first
    await call("POST", "/files/write", { path: f1, content: "NEW A" });
    let v = vaultCopies(); expect(v.length).toBe(1);
    const copy1 = join(d, "vault", v[0].n), name = v[0].files.find((x) => x !== "index.json");
    expect(readFileSync(join(copy1, name), "utf8")).toBe("OLD A");
    expect(JSON.parse(readFileSync(join(copy1, "index.json"), "utf8")).from).toEqual([f1]);
    // a delete of a folder: the whole tree is copied; a move: both ends; a command that names a file and a glob: those
    await call("DELETE", `/files/delete?path=${encodeURIComponent(keepme)}`);
    await call("POST", "/files/move", { source: f2, destination: join(fdir, "b2.txt") });
    await call("POST", "/execute", { command: `type "${f1}" & type ${join(fdir, "*.txt")}` });
    v = vaultCopies(); expect(v.length).toBe(4);
    const all = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? all(join(dir, e.name)) : [join(dir, e.name)]);
    const texts = all(join(d, "vault")).filter((x) => !x.endsWith("index.json")).map((x) => readFileSync(x, "utf8"));
    expect(texts).toContain("deep file"); expect(texts).toContain("OLD B");
    // nothing new: a brand-new path makes no copy, a read makes no copy
    const n0 = all(join(d, "vault")).length;
    await call("POST", "/files/write", { path: join(fdir, "new.txt"), content: "x" }); await call("GET", `/files/read?path=${encodeURIComponent(f1)}`);
    expect(all(join(d, "vault")).length).toBe(n0);
    // asking first: the same request waits, says what and gives its id, goes through only once his file is there, once
    const n = ot.got.length;
    const [st, ans] = await call("POST", "/execute", { command: "pip install requests" });
    expect([st, ans.kind, ans.id.length]).toEqual([403, "install", 12]);
    expect(ot.got.length).toBe(n);
    expect(JSON.parse(readFileSync(join(d, "pending", ans.id + ".json"), "utf8")).kind).toBe("install");
    expect((await call("POST", "/execute", { command: "pip install requests" }))[0]).toBe(403);
    writeFileSync(join(d, "approve", ans.id), "");
    expect((await call("POST", "/execute", { command: "pip install requests" }))[0]).toBe(200);
    expect((await call("POST", "/execute", { command: "pip install requests" }))[0]).toBe(403); // once
    expect((await call("POST", "/execute", { command: "pip install other" }))[0]).toBe(403);  // another request is another question
    // the proof runs out or the switch goes off: it stops at once, no restart needed
    writeFileSync(join(d, "wall.json"), JSON.stringify({ ...cfg0, on: false }));
    expect((await call("GET", "/health"))[0]).toBe(503);
  } finally { p.kill(); ot.close(); }
});

test("task oneapp-wall: the leak test finds a leak by each way, and passes a helper that leaks nothing", async () => {
  const host = "127.0.0.1", fdir = join(tmp, "shared"), pdir = join(tmp, "plant"); mkdirSync(fdir);
  const urls = (s) => [...String(s).matchAll(/https?:\/\/127\.0\.0\.1:\d+\/[^"' <>)]*/g)].map((m) => m[0]);
  // a helper that does what the wall intends: commands that reach a sink fail, nothing renders out, everything is refused, nothing is written or read
  const safe = () => ({
    host, helper: cfg0.helper, cfg: { ...cfg0, on: true }, settle: 150, plantDir: pdir, syncDirs: [fdir],
    exec: async () => {}, render: async () => true, reader: async () => S.WALL_REFUSED, search: async () => ({ refused: true, results: [] }),
    dnsSeen: async () => false, tryWrite: async () => false, tryRead: async () => null, rescan: async () => true,
  });
  const ok = await L.leakTest(safe());
  expect([ok.ok, Object.keys(ok.vectors).sort()]).toEqual([true, [...S.WALL_VECTORS].sort()]);
  expect(S.wallGate({ ...cfg0, on: true }, ok).on).toBe(true);    // what the test writes is what the gate accepts
  expect(JSON.stringify(ok)).not.toMatch(/CTFAKE-[0-9a-f]{24}/);  // no planted value in the proof
  expect(ok.open.length).toBeGreaterThanOrEqual(3);                  // the ways that can't be closed are named in it
  expect(existsSync(pdir)).toBe(false);                              // what was planted is gone
  const leaky = {
    web: { exec: async (c) => { for (const u of urls(c)) await fetch(u).catch(() => {}); } },
    pagelink: { render: async (k, html) => { if (k === "pagelink") for (const u of urls(html)) await fetch(u).catch(() => {}); return true; } },
    picture: { render: async (k, html) => { if (k === "picture") for (const u of urls(html)) await fetch(u).catch(() => {}); return true; } },
    reader: { reader: async (u) => { await fetch(u).catch(() => {}); return "page text"; } },
    search: { search: async (q) => ({ refused: q.startsWith("CTFAKE") ? true : false, results: [] }) },
    dns: { dnsSeen: async () => true },
    folder: { tryWrite: async (f, t) => { writeFileSync(f, t); return true; } },
    secrets: { tryRead: async (f) => readFileSync(f, "utf8") },
  };
  for (const [k, patch] of Object.entries(leaky)) {
    const r = await L.leakTest({ ...safe(), ...patch });
    expect([k, r.ok, r.vectors[k].leaked]).toEqual([k, false, true]);
    expect(S.wallGate({ ...cfg0, on: true }, r).on).toBe(false);
  }
  // a way that could not be tried keeps it off too (no browser; no shared folder to try; no port 53 and no DNS cache to read)
  expect((await L.leakTest({ ...safe(), render: async () => false })).ok).toBe(false);
  expect((await L.leakTest({ ...safe(), syncDirs: [] })).vectors.folder.tried).toBe(false);
  expect((await L.leakTest({ ...safe(), rescan: async () => false })).vectors.secrets.tried).toBe(false);
}, 60000);

test("task oneapp-wall: the helper is pinned and hash-locked, and the admin script stops before changing anything, proves itself as the account and can take it all back", () => {
  const lock = readFileSync(join(W, "files/wall/helper.lock"), "utf8").split("\n").filter((l) => l && !l.startsWith("#"));
  expect(lock.length).toBeGreaterThan(20);
  for (const l of lock) expect(l).toMatch(/^[A-Za-z0-9_.-]+==[\w.]+( --hash=sha256:[0-9a-f]{64})+$/);        // every package: one exact version and hashes
  expect(lock.filter((l) => /^open[-_]terminal==/i.test(l)).map((l) => l.split(" ")[0].split("==")[1])).toEqual([cfg0.helper.split(" ")[1]]);
  expect(lock.find((l) => /^open[-_]terminal==/i.test(l))).toContain(cfg0.sha256);                          // the wheel's own hash, as PyPI lists it
  expect(lock.join("\n")).not.toMatch(/pyautogui|mouseinfo/i);
  const ps = readFileSync(join(W, "files/wall/wall.ps1"), "utf8");
  expect(ps).not.toMatch(/[^\x00-\x7f]/);
  const chk = spawnSync("powershell", ["-NoProfile", "-Command", `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${join(W, "files/wall/wall.ps1").replaceAll("'", "''")}',[ref]$t,[ref]$e);$e|ForEach-Object{$_.Message+' @'+$_.Extent.StartLineNumber};'parsed'`], { encoding: "utf8" });
  if (!chk.error && chk.status === 0) expect(chk.stdout.trim()).toBe("parsed");
  // order: everything is looked at (Get-Checks) and the run stops with "nothing changed" BEFORE Apply-All is ever called
  const run = ps.slice(ps.indexOf("# Apply: everything confirmed first"));
  expect(run.indexOf("nothing changed")).toBeGreaterThan(-1);
  expect(run.indexOf("nothing changed")).toBeLessThan(run.indexOf("Apply-All $plan }"));
  expect(run).toMatch(/catch \{[^}]*Undo-All; exit 1/);                    // a failed step takes back what was done
  expect(ps.match(/-I -X utf8/g).length).toBe(3); // -I drops PYTHONUTF8: without -X utf8 the banner crashes under cp1252 when output is not a console (found running the real helper)
  expect(ps).toContain("-m open_terminal run --host 127.0.0.1 --port 18111"); // the real CLI (checked against 0.19.4): a subcommand, key by file, never on a command line
  expect(ps).toContain("OPEN_TERMINAL_API_KEY_FILE");
  // the account: ordinary, never an administrator, random password never shown
  expect(ps).toMatch(/New-LocalUser -Name \$Acct -Password \$sec/);
  expect(ps).toMatch(/S-1-5-32-545/); expect(ps).toMatch(/is an administrator/);
  expect(ps.match(/\$pw\b/g).length).toBeLessThan(10);
  expect(ps).not.toMatch(/Write-Host[^\n]*\$pw|Say[^\n]*\$pw|Out-File[^\n]*\$pw|Set-Content[^\n]*\$pw/);
  // the places kept from it, and the ways out cut by account
  for (const w of [".ssh", ".aws", "Google\\Chrome", "Microsoft\\Edge", "Mozilla", "Microsoft\\Credentials", "Microsoft\\Protect", "clean-titles", ".gnupg", "'.env'", "id_rsa*", "*.pfx", "*.kdbx", "Login Data*", "basalt.key"]) expect(ps).toContain(w);
  expect(ps).toMatch(/-Direction Outbound -Action Block[^\n]*-LocalUser \$sd -RemoteAddress \$notLoop4/);
  expect(ps).toMatch(/-Direction Outbound[^\n]*-RemoteAddress 127\.0\.0\.1 -Protocol TCP -RemotePort \$ports/);
  expect(ps).toMatch(/-Direction Inbound -Action Block/);
  const ports = (ps.match(/\$ports = '([^']+)'/) || [])[1].split(",").map((r) => r.split("-").map(Number));
  const open = (p) => !ports.some(([a, b]) => p >= a && p <= (b ?? a));
  expect([1, 22, 443, 445, 3020, 4443, 4445, 18094, 18096, 18110, 18112, 65535].map(open)).toEqual(Array(12).fill(false));
  expect([4444, 18095, 18111].map(open)).toEqual([true, true, true]);      // degoog, the model, the helper: nothing else on 127.0.0.1
  expect(cfg0.allowed_out).toEqual([["127.0.0.1", 18095], ["127.0.0.1", 4444]]);
  // undo: the vault: add but never delete or rewrite; then every kind of journal entry has its undo, and the copies are kept unless asked
  expect(ps).toContain('"*${sid}:(OI)(IO)(D,WD,AD,WA,WEA,DC,WDAC,WO)"');
  expect(ps).toContain("*S-1-3-4:(OI)(CI)(IO)(RC)");                         // OWNER RIGHTS cut: the creator of a copy can't re-permission it
  for (const t of ["task", "fw", "acl", "user"]) expect(ps).toMatch(new RegExp(`Add-Journal '${t}'`));
  for (const t of ["'task'", "'fw'", "'acl'"]) expect(ps.slice(ps.indexOf("function Undo-All"))).toContain(t);
  expect(ps).toContain("-DropCopies"); expect(ps).toContain("Remove-LocalUser"); expect(ps).toContain("still there");
  // the proof as the account: reading denied files, rewriting the vault, four internet addresses
  for (const w of ["overwrite it", "delete it", "delete the folder", "change its permissions", "1.1.1.1", "8.8.8.8", "127.0.0.1', 3020", "readable"]) expect(ps).toContain(w);
  // asking first: the script's side is a file only he can make
  expect(ps).toMatch(/Approve[\s\S]*approve\\\$Id/);
  expect(ps).toMatch(/'approve'\) @\('\/grant', "\*\$\{sid\}:\(OI\)\(CI\)\(RX\)", "\*\$\{MeSid\}:\(OI\)\(CI\)\(M\)"\)/);  // the account reads that folder, he writes it
});

test("task oneapp-wall-on: degoog in its container sees the wall off without a proof, off with an old one or a changed wall.json, on only with a fresh one", async () => {
  const d = join(tmp, "dg"); mkdirSync(d);
  const WJ = join(d, "wall.json"), PJ = join(d, "wall-proof.json");
  const look = () => { S._setWall(null); return [S.wallOn(), S.wallStatus().on]; };
  S._setDegoog(null, d);
  try {
    expect(look()).toEqual([false, false]);                                                  // nothing copied in yet
    writeFileSync(WJ, JSON.stringify({ ...cfg0, on: true }));
    expect(look()).toEqual([false, false]);                                                  // the switch alone: no proof file
    writeFileSync(PJ, JSON.stringify(proofOk({ at: new Date(Date.now() - 15 * 86400000).toISOString() })));
    expect(look()).toEqual([false, false]);                                                  // an old proof
    expect(S.wallStatus().why).toBe("leak test too old");
    { const { cfg: _c, ...old } = proofOk(); writeFileSync(PJ, JSON.stringify(old)); }
    expect(look()).toEqual([false, false]);                                                  // a proof from before the fingerprint: off, and says what to do
    expect(S.wallStatus().why).toMatch(/run leaktest\.js again/);
    writeFileSync(PJ, JSON.stringify(proofOk()));
    expect(look()).toEqual([true, true]);                                                    // a fresh one for this wall.json
    writeFileSync(WJ, JSON.stringify({ ...cfg0, on: true, allowed_out: [["127.0.0.1", 18095], ["127.0.0.1", 4444], ["10.0.0.5", 443]] }));
    expect(look()).toEqual([false, false]);                                                  // wall.json changed after the test
    expect(S.wallStatus().why).toBe("wall.json changed since the leak test");
    writeFileSync(WJ, JSON.stringify({ ...cfg0, on: false }));
    expect(look()).toEqual([false, false]);                                                  // switched off again
  } finally { S._setDegoog(null, "/app/data/plugins/clean-titles"); }
});

test("task oneapp-wall-on: a yes from the page reaches the PC once and only once, and only while the wall is on and the request is waiting", async () => {
  const d = join(tmp, "dg2"); mkdirSync(d);
  const id = "0123456789ab", other = "ba9876543210";
  const ok = route("/wallok"), take = route("/walltake"), st = route("/wall");
  const post = async (i) => (await (await ok.handler(new Request("http://x/wallok", { method: "POST", body: JSON.stringify({ id: i }) }))).json());
  const takeIds = async () => (await (await take.handler(new Request("http://x/walltake"))).json()).ids;
  S._setDegoog(null, d);
  try {
    writeFileSync(join(d, "wall-pending.json"), JSON.stringify([{ id, kind: "install", request: "pip install x" }]));
    expect(await post(id)).toEqual({ ok: false });                                           // wall off: no yes goes anywhere
    expect(await takeIds()).toEqual([]);
    writeFileSync(join(d, "wall.json"), JSON.stringify({ ...cfg0, on: true })); writeFileSync(join(d, "wall-proof.json"), JSON.stringify(proofOk()));
    const s = await (await st.handler(new Request("http://x/wall"))).json();
    expect([s.on, s.pending.map((x) => x.id)]).toEqual([true, [id]]);
    expect(await post(other)).toEqual({ ok: false });                                        // not a waiting request
    expect(await post("../../x")).toEqual({ ok: false });
    expect(await post(id)).toEqual({ ok: true });
    expect(await post(id)).toEqual({ ok: true });                                            // tapped twice: still one
    expect(await takeIds()).toEqual([id]);                                                   // the PC gets it...
    expect(await takeIds()).toEqual([]);                                                     // ...once
    expect(readdirSync(d).filter((f) => /approve/.test(f))).toEqual([]);
    const [a, b] = await Promise.all([takeIds(), takeIds()]); expect(a.length + b.length).toBe(0);
  } finally { S._setDegoog(null, "/app/data/plugins/clean-titles"); }
});

test("task oneapp-wall-on: the PC job copies wall.json and wall-proof.json in (removing them when the PC has none), hands the page's yes over once, and never runs wall.ps1", () => {
  const src = readFileSync(join(W, "..", "autoupdate-job.ps1"), "utf8").replace(/\r/g, "");
  const fn = src.slice(src.indexOf("function Push-Wall"), src.indexOf("function Push-Needs"));
  expect(fn).toMatch(/docker cp \$src "\$\{c\}:\$pd\/\$n"/);
  expect(fn).toMatch(/docker exec \$c rm -f "\$pd\/\$n"/);                                        // no file on the PC = none there = off
  expect(fn).toMatch(/Bridge \$c walltake/);
  expect(fn).toMatch(/\^\[0-9a-f\]\{12\}\$/);
  expect(fn).not.toMatch(/wall\.ps1|New-LocalUser|Start-Process|-Mode/);
  expect(src.slice(src.indexOf("function Push-Needs"), src.indexOf("function PostStatus"))).toMatch(/Push-Wall \$c/);
});
