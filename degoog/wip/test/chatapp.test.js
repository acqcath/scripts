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
  const chat = readFileSync(join(import.meta.dir, "..", "files", "chatapp.ps1"), "utf8").replace(/\r\n/g, "\n").replace(/\n+$/, "").replace("@@VOICE@@", () => readFileSync(join(import.meta.dir, "..", "files", "voice.py"), "utf8").replace(/\r\n/g, "\n").replace(/\n+$/, ""));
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
  expect(val("ENABLE_MEMORIES")).toBe("false"); // until the memory shaped for Qwen is in (Alex 2026-12-31)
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
  expect(fn2).toContain("Invoke-ChatPy $chatSeed"); // task 346: no stdin (the piped form hung every install; test/pcsock346.test.js)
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
c.execute("create table function (id,user_id,name,type,content,meta,valves,is_active,is_global,updated_at,created_at,version_id)")
c.commit()`;
  const run = () => py(seed.replace("/app/backend/data/webui.db", db)).replace(/filter (added|updated)\n?/, ""); // task oneapp-turn2: its own line is tested in its own test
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

// The one app (Alex 2026-12-31: "one app on anywhere", set up for him): pages open through degoog, whole, and nothing leaves.
test("the chat app opens a page through degoog: headings, lists, tables and code kept, menus gone; a page it can't read says so", async () => {
  const PAGES = { "https://docs.example.com/zorbel": `<html><head><title>Zorbel &amp; you</title><style>p{}</style></head><body><header>Sign in</header><nav><ul><li>Menu thing</li></ul></nav><main><h1>Zorbel</h1><p>Short line.</p><h2>Install</h2><pre><code class="x">npm i zorbel
if (a &lt; b) {
  <span>run</span>(&quot;x&quot;);
}</code></pre><ul><li>fast</li><li>small, with <b>no</b> parts</li></ul><table><tr><th>Size</th><th>Price</th></tr><tr><td>6 in</td><td>$9</td></tr></table><p>${"The zorbel turns one quibble into two, every time. ".repeat(12)}</p></main><footer>Cookies</footer><script>var leak=1</script></body></html>`, "https://shut.example.com/x": "" };
  const seen = [];
  S.default.init({ id: "clean-titles", dir: require("fs").mkdtempSync(join(require("os").tmpdir(), "ct-owui-")), fetch: async (u) => { seen.push(String(u)); const h = PAGES[String(u)]; return new Response(h || "no", { status: h ? 200 : 403, headers: { "Content-Type": "text/html" } }); } });
  S._setAiwRead((u) => Promise.resolve(/^https:\/\/[a-z]+\.example\.com\//.test(u)));
  try {
    const r = route("/owui-page");
    expect(r && r.method).toBe("post");
    const ask = async (b) => (await r.handler(new Request("http://l/owui-page", { method: "POST", body: b }))).json();
    const [a, b, c] = await ask(JSON.stringify({ urls: ["https://docs.example.com/zorbel", "https://shut.example.com/x", "http://192.168.1.1/admin"] }));
    expect(a.metadata).toEqual({ source: "https://docs.example.com/zorbel", title: "Zorbel & you" });
    expect(a.page_content).toStartWith("# Zorbel\nShort line.\n## Install\n```\nnpm i zorbel\nif (a < b) {\n  run(\"x\");\n}\n```\n- fast\n- small, with no parts\nSize | Price\n6 in | $9\nThe zorbel turns");
    expect(a.page_content).not.toMatch(/Menu thing|Sign in|Cookies|leak/);
    expect(b.page_content).toContain("could not be read");
    expect(c.page_content).toContain("could not be read");
    expect(seen.some((u) => u.includes("192.168"))).toBe(false); // this network is never asked
    expect(await ask("not json")).toEqual([]);
    expect((await ask(JSON.stringify({ urls: Array(9).fill("http://192.168.1.1/") }))).length).toBe(5);
  } finally { S._setAiwRead(); }
});

test("the one app's settings: the installer's list is the only source, pages go through degoog, charts on, unused tools off", () => {
  expect(val("ENABLE_PERSISTENT_CONFIG")).toBe("false"); // else a changed setting never arrives (it counted only on the first start)
  expect(val("WEB_LOADER_ENGINE")).toBe("external");
  expect(val("EXTERNAL_WEB_LOADER_URL")).toBe("http://degoog:4444/api/plugin/clean-titles/owui-page");
  expect(val("DEFAULT_MODELS")).toBe("qwen4");
  for (const k of ["ENABLE_TAGS_GENERATION", "ENABLE_FOLLOW_UP_GENERATION", "ENABLE_AUTOCOMPLETE_GENERATION", "ENABLE_CALENDAR", "ENABLE_NOTES", "ENABLE_TOOLS"]) expect([k, val(k)]).toEqual([k, "false"]);
  expect(val("ENABLE_CONTEXT_COMPACTION")).toBe("true");
  expect(Number(val("CONTEXT_COMPACTION_TOKEN_THRESHOLD"))).toBeLessThan(65536 - 16000); // room for the longest answer
  const t = JSON.parse(val("DEFAULT_MODEL_METADATA")).builtinTools;
  expect(t.visualizations).toBe(true);
  for (const k of ["tools", "models", "users", "channels", "memory", "knowledge", "canvas"]) expect([k, t[k]]).toEqual([k, false]);
});

test("nothing the chat shows can send anything out: pictures, pages and site icons are stopped by the browser", () => {
  const libs = (ps.match(/\n\$chatLibs = '([^']+)'/) || [])[1];
  expect(libs.split(" ")).toEqual(["https://cdn.jsdelivr.net/npm/", "https://cdnjs.cloudflare.com/ajax/libs/", "https://unpkg.com/"]);
  const pol = (k) => Object.fromEntries((env.match(new RegExp(`\\b${k} = "([^"]*)"`)) || ["", ""])[1].split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1).join(" ")]));
  const app = pol("CONTENT_SECURITY_POLICY"), page = pol("IFRAME_CSP");
  expect(app["default-src"]).toBe("'self'");
  expect(app["img-src"]).toBe("'self' data: blob:"); // a picture link in an answer, and Google's icon service (it got every source's address)
  expect(app["connect-src"]).toBe("'self' data: blob:");
  expect(app["form-action"]).toBe("'self'");
  expect(page["default-src"]).toBe("'none'");
  expect(page["connect-src"]).toBe("'none'");
  expect(page["img-src"]).toBe("data: blob:");
  expect(page["form-action"]).toBe("'none'");
  for (const p of [app, page]) for (const [k, v] of Object.entries(p)) expect([k, v]).toEqual([k, v.replace(/https?:\/\/|\*/g, "")]); // no host by hand: only $chatLibs
});

test("task oneapp-pages: the chat app's page read drops menus by one rule (nearly all short links), keeps the page's own lists, tables and code", () => {
  const words = "The quibble engine folds every zorbel into two smaller quibbles, and each of those keeps folding until nothing is left to fold. ".repeat(6);
  const links = (n, cls) => `<ul${cls || ""}>${Array.from({ length: n }, (_, i) => `<li><a href="/x${i}">Lang${i}</a></li>`).join("")}</ul>`;
  const real = `<h1>Hippocampus</h1><p>${words}</p><pre>zorbel --fold 2</pre><table><tr><th>Part</th><th>Size</th></tr><tr><td>Head</td><td>3 cm</td></tr></table><p>${words}</p>`;
  const page = (inner) => `<html><head><title>t</title></head><body><main>${inner}</main></body></html>`;
  const menuPages = [
    page(`${links(12)}${real}`), // a language list inside the main part
    page(`<div role="navigation"><a href="/i">index</a> | <a href="/m">modules</a> <div><a href="/n">next</a></div></div>${real}`),
    page(`<div class="sidebar"><div class="toc"><ul><li><a href="#a">Intro</a><ul><li><a href="#b">Setup</a></li><li><a href="#c">Use</a></li></ul></li><li><a href="#d">Notes</a></li><li><a href="#e">More</a></li></ul></div></div>${real}`),
    page(`<table><tr><td><a href="/1">One</a></td><td><a href="/2">Two</a></td><td><a href="/3">Three</a></td><td><a href="/4">Four</a></td><td><a href="/5">Five</a></td><td><a href="/6">Six</a></td></tr></table>${real}`),
  ];
  for (const h of menuPages) {
    const t = S.pageAll(h);
    expect(t).not.toMatch(/Lang\d|index|modules|Intro|Setup|Notes|One\b|Six/);
    expect(t).toContain("# Hippocampus");
    expect(t).toContain("zorbel --fold 2");
    expect(t).toContain("Head | 3 cm");
  }
  // a page's own link list, each link with its words, stays
  const own = page(`<h1>Reading</h1><p>${words}</p><ul>${Array.from({ length: 5 }, (_, i) => `<li><a href="/r${i}">Guide ${i}</a>: how the folding of zorbel number ${i} works in practice</li>`).join("")}</ul>`);
  const t = S.pageAll(own);
  for (let i = 0; i < 5; i++) expect(t).toContain(`Guide ${i} : how the folding`);
  // a lone card inside a big page does not stand for the page
  const card = `<article><p>${words.slice(0, 700)}</p></article>`;
  expect(S.pageAll(`<html><body>${card}<main><p>${words}</p><p>${words}</p><p>${words}</p><p>${words}</p></main></body></html>`).length).toBeGreaterThan(2500);
});

// Task oneapp-short: the app's AI answers short and plain (bench: 24 everyday questions, words 3988 -> 1753 on Qwen, 7222 -> 1897
// on Qwen Thinking, needed facts kept). One system prompt for both entries, given once, only to a row that has none.
test("task oneapp-short: both entries get the short-answers system prompt once; a row with his own prompt, or one he cleared, is left alone", () => {
  const seed = (ps.match(/\n\$chatSeed = @'\n([\s\S]*?)\n'@\n/) || ["", ""])[1];
  const sp0 = (seed.match(/\nSHORT = '''([\s\S]*?)'''\n/) || ["", ""])[1];
  const wr = (seed.match(/\nWRITE = '''([\s\S]*?)'''\n/) || ["", ""])[1];
  expect(wr).toBe(readFileSync(join(import.meta.dir, "writeup/write.txt"), "utf8").trim()); // the bench tests these very words
  const sp = sp0 + "\n\n" + wr; // task oneapp-writeup: the short-answers prompt + the write-up how-to
  expect(sp0.replace(/[^A-Za-z]/g, "").length).toBeLessThanOrEqual(600);
  expect(sp).toMatch(/safety warning/); // warnings and steps are never what gets cut
  expect(sp).toMatch(/the answer is the first line/);
  const fs = require("fs"), os = require("os");
  const d = fs.mkdtempSync(join(os.tmpdir(), "ctshort-"));
  const db = join(d, "webui.db").replace(/\\/g, "/");
  const py = (code) => {
    const r = Bun.spawnSync([python(), "-I", "-c", code], { stdout: "pipe", stderr: "pipe" });
    if (r.exitCode !== 0) throw new Error(r.stderr.toString());
    return r.stdout.toString().replace(/\r\n/g, "\n").trim();
  };
  const run = () => py(seed.replace("/app/backend/data/webui.db", db)).replace(/filter (added|updated)\n?/, ""); // task oneapp-turn2: its own line is tested in its own test
  const sys = () => JSON.parse(py(`import sqlite3,json
c=sqlite3.connect(${JSON.stringify(db)})
print(json.dumps({r[0]:json.loads(r[1]).get("system") for r in c.execute("select id,params from model")}))`));
  const sql = (q) => py(`import sqlite3
c=sqlite3.connect(${JSON.stringify(db)})
c.execute(${JSON.stringify(q)}); c.commit()`);
  try {
    py(`import sqlite3
c=sqlite3.connect(${JSON.stringify(db)})
c.execute("create table user (id,role,created_at)"); c.execute("insert into user values ('u1','admin',1)")
c.execute("create table model (id,user_id,base_model_id,name,params,meta,updated_at,created_at,is_active,version_id)")
c.execute("create table access_grant (id,resource_type,resource_id,principal_type,principal_id,permission,created_at)")
c.execute("create table function (id,user_id,name,type,content,meta,valves,is_active,is_global,updated_at,created_at,version_id)")
c.commit()`);
    expect(run()).toBe("added 2");
    expect(sys()).toEqual({ qwen4: sp, "qwen4-think": sp }); // a new install: both
    // his own edit, and a prompt he cleared, stay
    sql(`update model set params='{"reasoning_effort": "none", "system": "Be rude."}' where id='qwen4'`);
    sql(`update model set params='{"reasoning_effort": "low", "system": ""}' where id='qwen4-think'`);
    expect(run()).toBe("added 0");
    expect(sys()).toEqual({ qwen4: "Be rude.", "qwen4-think": "" });
    // rows made before this task (no system, no mark): get it once; then left alone
    sql(`update model set params='{"reasoning_effort": "low", "temperature": 1.0}', meta='{"capabilities": {"vision": true}}' where id='qwen4-think'`);
    expect(run()).toBe("added 0");
    expect(sys()["qwen4-think"]).toBe(sp);
    expect(JSON.parse(py(`import sqlite3
c=sqlite3.connect(${JSON.stringify(db)})
print(c.execute("select params from model where id='qwen4-think'").fetchone()[0])`)).temperature).toBe(1.0); // his other settings stay
    sql(`update model set params='{"reasoning_effort": "low"}' where id='qwen4-think'`);
    run();
    expect(sys()["qwen4-think"] == null).toBe(true); // cleared after the once: stays cleared
    // task oneapp-writeup: a row made by oneapp-short (exactly the short prompt, marked short_seeded only) gets the write-up how-to once;
    // one he edited stays; after the once it is left alone
    sql(`update model set params='{"reasoning_effort": "none", "system": ${JSON.stringify(sp0).replace(/'/g, "''")}}', meta='{"short_seeded": true}' where id='qwen4'`);
    sql(`update model set params='{"reasoning_effort": "low", "system": "Be rude."}', meta='{"short_seeded": true}' where id='qwen4-think'`);
    run();
    expect(sys()).toEqual({ qwen4: sp, "qwen4-think": "Be rude." });
    sql(`update model set params='{"reasoning_effort": "none", "system": ${JSON.stringify(sp0).replace(/'/g, "''")}}' where id='qwen4'`);
    run();
    expect(sys().qwen4).toBe(sp0); // already marked: a later change of his (back to the short one) is not undone
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test("the cleaner look: the installer writes it where the app copies from and where it serves, and what gets used stays on screen", () => {
  const ps = readFileSync(join(import.meta.dir, "../../install.ps1"), "utf8");
  const css = (ps.match(/\$chatCss = @'\n([\s\S]*?)\n'@/) || [])[1] || "";
  expect(css.split("{").length).toBeGreaterThan(20);
  expect(css.split("{").length).toBe(css.split("}").length);
  expect(ps).toContain("('/app/build/static','/app/backend/open_webui/static')");
  expect(ps).toMatch(/\nSync-ChatModels\nSync-ChatLook\n/);
  const hidden = css.split("}").filter((r) => /display:none/.test(r)).join("\n");
  for (const gone of ["data-id=greeting", "data-id=activity", 'aria-label="Model controls"', "data-id=workspace"]) expect(hidden).toContain(gone);
  for (const kept of ["#chat-input", "model-selector-model-button", "voice-input-button", "input-menu-button", "sidebar-toggle-button", "sidebar-search-button", "chat-context-menu-button", '"Good Response"', "aria-label=Regenerate"]) expect(hidden).not.toContain(kept);
});

// Task oneapp-turn2 (found/oneapp-trace.md, "The second turn of every chat"): Open WebUI v0.14.3 (the newest release) sends
// web_search and code_interpreter as true on the first message of a new chat and as false on every later one until the page is
// reloaded, so "look it up" on turn 2 had no search, page or code tool and the engine re-read ~5,300 tokens. No setting fixes it;
// the seed adds one global filter that turns both on for every message of both entries.
test("task oneapp-turn2: a global filter turns web search and code back on for every message; the seed keeps it current and leaves his switch-off alone", () => {
  const seed = (ps.match(/\n\$chatSeed = @'\n([\s\S]*?)\n'@\n/) || ["", ""])[1];
  expect(seed).toContain("ct_tools_on");
  expect(ps).toContain("open-webui:v0.14.3");
  const fs = require("fs"), os = require("os");
  const d = fs.mkdtempSync(join(os.tmpdir(), "ct-t2-"));
  const db = join(d, "webui.db").replace(/\\/g, "/");
  const py = (code) => {
    const r = Bun.spawnSync([python(), "-I", "-c", code], { stdout: "pipe", stderr: "pipe" });
    if (r.exitCode !== 0) throw new Error(r.stderr.toString());
    return r.stdout.toString().replace(/\r\n/g, "\n").trim();
  };
  try {
    py(`import sqlite3
c=sqlite3.connect(${JSON.stringify(db)})
c.execute("create table user (id,role,created_at)"); c.execute("insert into user values ('u1','admin',1)")
c.execute("create table model (id,user_id,base_model_id,name,params,meta,updated_at,created_at,is_active,version_id)")
c.execute("create table access_grant (id,resource_type,resource_id,principal_type,principal_id,permission,created_at)")
c.execute("create table function (id,user_id,name,type,content,meta,valves,is_active,is_global,updated_at,created_at,version_id)")
c.commit()`);
    const run = () => py(seed.replace("/app/backend/data/webui.db", db));
    expect(run()).toContain("filter added");
    const row = () => JSON.parse(py(`import sqlite3,json
c=sqlite3.connect(${JSON.stringify(db)})
print(json.dumps(c.execute("select type,is_active,is_global,content from function where id='ct_tools_on'").fetchall()))`))[0];
    const [type, act, glob, code] = row();
    expect([type, act, glob]).toEqual(["filter", 1, 1]); // on, for every chat, so both entries (nothing per model)
    // what the filter does to the app's own bodies: turn 1 (on), turn 2 (both false), no features at all, one off
    const call = (body) => JSON.parse(py(`import json
${code}
print(json.dumps(Filter().inlet(json.loads(${JSON.stringify(JSON.stringify(body))}))))`));
    for (const f of [{ voice: false, code_interpreter: true, web_search: true }, { voice: false, code_interpreter: false, web_search: false }, undefined, { web_search: false }]) {
      const o = call({ model: "qwen4", messages: [{ role: "user", content: "look it up" }], features: f });
      expect(o.features.web_search).toBe(true);
      expect(o.features.code_interpreter).toBe(true);
      expect(o.features.voice ?? false).toBe(f?.voice ?? false); // nothing else changes
      expect(o.messages).toEqual([{ role: "user", content: "look it up" }]);
    }
    // a second run changes nothing; a switch-off in the admin panel stays; old code of ours is replaced
    expect(run()).not.toContain("filter");
    py(`import sqlite3
c=sqlite3.connect(${JSON.stringify(db)})
c.execute("update function set is_active=0, is_global=0 where id='ct_tools_on'"); c.commit()`);
    run(); expect(row().slice(1, 3)).toEqual([0, 0]);
    py(`import sqlite3
c=sqlite3.connect(${JSON.stringify(db)})
c.execute("update function set content='old' where id='ct_tools_on'"); c.commit()`);
    expect(run()).toContain("filter updated"); expect(row()[3]).toBe(code);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test("the chat app on a phone acts like an app: no page bounce, controls don't select as text, answers and their links still do", () => {
  const css = (readFileSync(join(import.meta.dir, "../../install.ps1"), "utf8").match(/\$chatCss = @'\n([\s\S]*?)\n'@/) || [])[1] || "";
  expect(css).toContain("html,body{overscroll-behavior:none}");
  const touch = css.slice(css.indexOf("@media (hover:none) and (pointer:coarse){"));
  const none = touch.split("}").filter((r) => /[^-]user-select:none/.test(r)).join("\n");
  expect(none).toContain("button,a,nav");
  for (const kept of ["messages-container", "chat-input", "markdown-prose", "user-message"]) expect(none).not.toContain(kept);
  expect(touch).toContain(".markdown-prose a{-webkit-user-select:auto");
});

test("the Home Screen app: its script and its offline screen go in, do nothing in a browser tab and never keep or touch a chat", () => {
  const ps = readFileSync(join(import.meta.dir, "../../install.ps1"), "utf8"), take = (n) => (ps.match(new RegExp("\\$" + n + " = @'\\n([\\s\\S]*?)\\n'@")) || [])[1] || "";
  const js = take("chatAppJs"), sw = take("chatSw"), css = take("chatCss");
  for (const t of [js, sw]) expect(() => new Function(t)).not.toThrow();
  // each file is one command line: Windows allows 32,767 letters, and the text is packed twice
  for (const t of [js, sw, css]) expect(Math.ceil((Math.ceil(t.length / 3) * 4 + 700) / 3) * 4).toBeLessThan(30000);
  const run = (o) => { const L = new Map(Object.entries(o.L || {})), S = new Map(), log = { to: null, sw: 0 }, st = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), key: (i) => [...m.keys()][i], get length() { return m.size; } });
    new Function("navigator", "matchMedia", "localStorage", "sessionStorage", "location", "document", "addEventListener", "innerWidth", "innerHeight", js)({ standalone: o.app, serviceWorker: { register: () => { log.sw++; return Promise.resolve(); } } }, () => ({ matches: false }), st(L), st(S), { pathname: o.at || "/", search: "", replace: (p) => (log.to = p) }, { addEventListener() {} }, () => {}, 393, 852); return { ...log, S }; };
  const last = (min, p = "/c/ab-1") => ({ "ct-last": JSON.stringify({ p, t: Date.now() - min * 6e4 }), "ct-drafts": JSON.stringify({ "chat-input-ab-1": "half" }) });
  expect(run({ app: false, L: last(5) })).toMatchObject({ to: null, sw: 0 });
  const r = run({ app: true, L: last(5) }); expect(r).toMatchObject({ to: "/c/ab-1", sw: 1 }); expect(r.S.get("chat-input-ab-1")).toBe("half");
  expect(run({ app: true, L: last(90) }).to).toBe(null); expect(run({ app: true, L: last(5), at: "/c/zz" }).to).toBe(null); expect(run({ app: true, L: last(5, "//evil.example") }).to).toBe(null);
  expect(sw).toContain('e.request.mode !== \'navigate\''); expect(sw).not.toMatch(/caches\.|cache\.put/);
});
