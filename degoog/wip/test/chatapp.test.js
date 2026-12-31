// Task 313 (Alex 2026-12-28): his own chat app (Open WebUI) on the PC's model, with web search through degoog and memory.
// Its search is degoog's /owui route (SearXNG's JSON shape, a probe search with no AI answer of its own); the installer
// (run by the PC job at each release; its block is files/chatapp.ps1) sets the container up (static checks on ../install.ps1: PowerShell can't run here). Searches here are made up.
import { test, expect, afterAll } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { python } from "./winenv.js";
const S = await import("../files/index.js");
const route = (p) => S.routes.find((x) => x.path === p);
afterAll(() => S._setAiwSearch(null));

test("task 313: the chat app's search gets degoog's results in SearXNG's shape, degoog's order kept", async () => {
  const asked = [];
  S._setAiwSearch(async (q) => { asked.push(q); return [
    { t: "Quillmoor Bridge opens", s: "The Quillmoor Bridge opened on 3 May.", u: "https://a.example.com/q" },
    { t: "no link", s: "x", u: "javascript:alert(1)" },
    { t: "Quillmoor Bridge, history", s: "Built by the Tarrow works.", u: "https://b.example.com/h" },
  ]; });
  const r = route("/owui");
  expect(r && r.method).toBe("get");
  const j = await (await r.handler(new Request("http://l/owui?q=when+did+quillmoor+bridge+open&format=json&pageno=1"))).json();
  expect(asked).toEqual(["when did quillmoor bridge open"]);
  expect(j.results.map((x) => x.url)).toEqual(["https://a.example.com/q", "https://b.example.com/h"]);
  expect(j.results[0]).toEqual({ url: "https://a.example.com/q", title: "Quillmoor Bridge opens", content: "The Quillmoor Bridge opened on 3 May.", score: 10 });
  expect(j.results[0].score).toBeGreaterThan(j.results[1].score); // Open WebUI sorts by score
  // nothing typed = no search; a failing search = no results, never an error page
  asked.length = 0;
  expect((await (await r.handler(new Request("http://l/owui?q=%20"))).json()).results).toEqual([]);
  expect(asked).toEqual([]);
  S._setAiwSearch(async () => { throw new Error("down"); });
  expect((await (await r.handler(new Request("http://l/owui?q=zorblax"))).json()).results).toEqual([]);
});

const ps = readFileSync(process.env.CT_INSTALLER || join(import.meta.dir, "..", "..", "install.ps1"), "utf8").replace(/\r\n/g, "\n");
const fn = (ps.match(/\nfunction Sync-ChatApp \{[\s\S]*?\n\}\n/) || [""])[0];
const env = (ps.match(/\n\$chatEnv = \[ordered\]@\{([\s\S]*?)\n\}\n/) || ["", ""])[1];
const val = (k) => (env.match(new RegExp("(?:^|[ ;])" + k + " = '([^']*)'", "m")) || [])[1];

test("task 313: the installer sets up Open WebUI pinned, on 127.0.0.1 and the tailnet only, on our model and search", () => {
  expect(fn).toBeTruthy();
  // the block is plain installer PowerShell from files/chatapp.ps1, copied in whole by patch_installer.py (install.ps1 is generated)
  const chat = readFileSync(join(import.meta.dir, "..", "files", "chatapp.ps1"), "utf8").replace(/\r\n/g, "\n").replace(/\n+$/, "");
  expect(ps.split(chat).length).toBe(2);
  expect(chat).toContain(fn.trim());
  const img = (ps.match(/\n\$chatImg = '([^']+)'/) || [])[1];
  expect(img).toMatch(/^ghcr\.io\/open-webui\/open-webui:v\d+\.\d+\.\d+$/); // a pinned release, never latest/main
  expect(fn).toMatch(/-p 127\.0\.0\.1:3020:8080 /);
  expect(fn).not.toMatch(/-p (0\.0\.0\.0:)?\d+:/);
  expect(fn).toMatch(/-v ct-chat-data:\/app\/backend\/data /);
  expect(fn).toMatch(/--network ct-net /);
  expect(fn).toMatch(/tailscale\.exe serve --bg --https=8445 http:\/\/127\.0\.0\.1:3020/);
  expect(ps).not.toMatch(/tailscale(\.exe)? funnel/);
  // run once ct-net exists (Open WebUI finds degoog by name there)
  expect(ps.indexOf("\nSync-ChatApp\n")).toBeGreaterThan(Math.max(0, ps.indexOf("docker network create ct-net")));
  expect(val("OPENAI_API_BASE_URL")).toBe("http://192.168.127.254:18095/v1");
  expect(val("ENABLE_OLLAMA_API")).toBe("false");
  expect(val("ENABLE_WEB_SEARCH")).toBe("true");
  expect(val("WEB_SEARCH_ENGINE")).toBe("searxng");
  expect(val("SEARXNG_QUERY_URL")).toBe("http://degoog:4444/api/plugin/clean-titles/owui");
  expect(val("ENABLE_MEMORIES")).toBe("true");
  expect(val("CODE_INTERPRETER_ENGINE")).toBe("pyodide");
  expect(JSON.parse(val("DEFAULT_MODEL_METADATA")).defaultFeatureIds).toEqual(["web_search", "code_interpreter"]);
});

test("task 313: nothing phones home, sign-in stays his, the key never shows", () => {
  for (const [k, v] of [["OFFLINE_MODE", "true"], ["ENABLE_VERSION_UPDATE_CHECK", "false"], ["ENABLE_COMMUNITY_SHARING", "false"], ["ENABLE_TETHER", "false"], ["ANONYMIZED_TELEMETRY", "false"], ["DO_NOT_TRACK", "true"], ["SCARF_NO_ANALYTICS", "true"], ["ENABLE_OTEL", "false"], ["WEBUI_AUTH", "true"]]) expect([k, val(k)]).toEqual([k, v]);
  // no account or password is made for him: the first visit is his
  expect(ps).not.toMatch(/auths\/signup|WEBUI_ADMIN_|ENABLE_SIGNUP/);
  // the key goes in by a file removed in `finally`, never on a command line or into a log line
  expect(fn).toMatch(/--env-file \$ef /);
  expect(fn).toMatch(/finally \{ Remove-Item \$ef/);
  expect(fn).not.toMatch(/-e OPENAI_API_KEY|Write-Host|\$r = [^\n]*(\$kf|\$lines|OPENAI_API_KEY)/);
  expect(env).not.toMatch(/OPENAI_API_KEY/);
});

test("task 316: the model list gets normal (thinking off) and think harder (low effort, room for the thought), once, only after his account exists", () => {
  const seed = (ps.match(/\n\$chatSeed = @'\n([\s\S]*?)\n'@\n/) || ["", ""])[1];
  expect(seed).toContain("select id from user where role='admin'");
  expect(seed).toContain("print('no account yet'); raise SystemExit");
  expect(seed).toContain('"reasoning_effort": "none"');
  expect(seed).toMatch(/'qwen4-think', 'qwen4', 'Qwen Thinking', \{"reasoning_effort": "low", "temperature": 1\.0, "top_p": 0\.95, "top_k": 20, "max_tokens": 16000\}/);
  expect(seed).toContain('select 1 from model where id=?'); // a row that is there is never touched
  expect(seed).toContain("'model', i, 'user', '*', 'read'");
  const fn2 = (ps.match(/\nfunction Sync-ChatModels \{[\s\S]*?\n\}\n/) || [""])[0];
  expect(fn2).toContain("exec ct-chat python3 -c"); // task 346: no stdin (the piped form hung every install)
  expect(ps).toMatch(/\nSync-ChatApp\nSync-ChatModels\n/);
  expect(fn).not.toContain("Sync-ChatModels"); // the app's own setup is unchanged
});

// Task 338 (Alex 2026-12-30, "does it have to have such a dumb name"): the thinking entry is "Qwen Thinking" with a plain
// description; the id stays (his chats keep working), an entry added under the old name is renamed once, his own name stays.
test("task 338: 'Qwen Thinking' replaces 'Qwen, think harder' once; a name he chose is left alone", () => {
  const seed = (ps.match(/\n\$chatSeed = @'\n([\s\S]*?)\n'@\n/) || ["", ""])[1];
  expect(seed).not.toBe("");
  const fs = require("fs"), os = require("os");
  const d = fs.mkdtempSync(join(os.tmpdir(), "ct338-"));
  const db = join(d, "webui.db").replace(/\\/g, "/");
  const py = (code) => {
    const r = Bun.spawnSync([python(), "-I", "-c", code], { stdout: "pipe", stderr: "pipe" });
    if (r.exitCode !== 0) throw new Error(r.stderr.toString());
    return r.stdout.toString().replace(/\r\n/g, "\n").trim();
  };
  const make = `import sqlite3,json
c=sqlite3.connect(${JSON.stringify(db)})
c.execute("create table user (id,role,created_at)"); c.execute("insert into user values ('u1','admin',1)")
c.execute("create table model (id,user_id,base_model_id,name,params,meta,updated_at,created_at,is_active,version_id)")
c.execute("create table access_grant (id,resource_type,resource_id,principal_type,principal_id,permission,created_at)")
c.commit()`;
  const run = () => py(seed.replace("/app/backend/data/webui.db", db));
  const rows = () => JSON.parse(py(`import sqlite3,json
c=sqlite3.connect(${JSON.stringify(db)})
print(json.dumps({r[0]:[r[1],json.loads(r[2]).get("description")] for r in c.execute("select id,name,meta from model")}))`));
  const vis = () => JSON.parse(py(`import sqlite3,json
c=sqlite3.connect(${JSON.stringify(db)})
print(json.dumps({r[0]:json.loads(r[1]).get("capabilities") for r in c.execute("select id,meta from model")}))`));
  try {
    py(make);
    expect(run()).toBe("added 2"); // a new install gets the new name at once
    expect(rows()["qwen4-think"]).toEqual(["Qwen Thinking", "Thinks first, then answers: for maths, logic and code."]);
    expect(rows()["qwen4"][0]).toBe("Qwen");
    // task 330: both can take a pasted picture (Basalt reads them now)
    expect(vis()).toEqual({ qwen4: { vision: true }, "qwen4-think": { vision: true } });
    // an install that has 316's row: renamed once (description too), then left alone
    py(`import sqlite3
c=sqlite3.connect(${JSON.stringify(db)})
c.execute("update model set name='Qwen, think harder', meta='{\\"description\\": \\"old\\", \\"voice\\": null}' where id='qwen4-think'"); c.commit()`);
    expect(run()).toBe("renamed\nadded 0");
    expect(rows()["qwen4-think"]).toEqual(["Qwen Thinking", "Thinks first, then answers: for maths, logic and code."]);
    expect(run()).toBe("added 0");
    // a name he chose himself is never touched
    py(`import sqlite3
c=sqlite3.connect(${JSON.stringify(db)})
c.execute("update model set name='My thinker' where id='qwen4-think'"); c.commit()`);
    expect(run()).toBe("added 0");
    expect(rows()["qwen4-think"][0]).toBe("My thinker");
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

// Task 352 (Alex 2026-12-30): no account page: Tailscale Serve's header signs him in (measured on a throwaway Open WebUI v0.14.3
// with made-up addresses: header = first visit admin on the chat page; second address = "pending"; no header = refused;
// Serve itself sends Tailscale-User-Login and replaces one a client sends). Static checks on the installer.
test("task 352: the two trusted-header settings are set, sign-in stays on, the port stays local, never Funnel", () => {
  const tr = (ps.match(/\n\$chatTrusted = \[ordered\]@\{([^}]*)\}/) || ["", ""])[1];
  expect(tr).toContain("WEBUI_AUTH_TRUSTED_EMAIL_HEADER = 'Tailscale-User-Login'");
  expect(tr).toContain("WEBUI_AUTH_TRUSTED_NAME_HEADER = 'Tailscale-User-Name'");
  expect(val("WEBUI_AUTH")).toBe("true"); // false would open it to anything that reaches the port
  expect(fn).toMatch(/-p 127\.0\.0\.1:3020:8080 /);
  expect(ps).not.toMatch(/tailscale(\.exe)? funnel/);
  expect(ps).not.toMatch(/auths\/signup|WEBUI_ADMIN_|ENABLE_SIGNUP|WEBUI_AUTH = 'false'/);
});

test("task 352: a container already there is remade when its settings differ (data kept), unless an account exists", () => {
  expect(fn).toContain("{{.Config.Image}}|{{.Config.Labels}}"); // no double quotes in the template (native calls strip them)
  expect(fn).toContain(String.raw`ct\.cfg:([0-9a-f]+)`); // the settings the running container was made with
  expect(fn).toMatch(/\$have -ne \$chatImg -or \(\$haveCfg -ne \$cfg -and \(\$trusted -or \$haveAuth -eq 'password'\)\)/); // a settings change alone reaches the PC, not only a new image pin
  expect(fn).toMatch(/--label ct\.cfg=\$cfg --label ct\.auth=\$auth /);
  expect(fn).toMatch(/-v ct-chat-data:\/app\/backend\/data /); // the same volume: data kept
  expect(fn).not.toMatch(/volume rm/);
  // an account in the database = the header settings are not added (a second account would appear next to it) and a line says so
  expect(fn).toMatch(/\$n -gt 0\) \{ \$trusted = \$false \}/);
  expect(fn).toMatch(/an account already exists/);
  // the hash of the settings never holds the key
  const cfg = (ps.match(/\nfunction Get-ChatCfg\(\$vars\) \{[\s\S]*?\n\}\n/) || [""])[0];
  expect(cfg).not.toBe("");
  expect(cfg).not.toMatch(/OPENAI_API_KEY|\$kf/);
  expect(fn).toMatch(/\$want\.GetEnumerator\(\)[^\n]*\) \+ "OPENAI_API_KEY=/);
});
