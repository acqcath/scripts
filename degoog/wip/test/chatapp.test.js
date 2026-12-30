// Task 313 (Alex 2026-12-28): his own chat app (Open WebUI) on the PC's model, with web search through degoog and memory.
// Its search is degoog's /owui route (SearXNG's JSON shape, a probe search with no AI answer of its own); the installer
// (run by the PC job at each release; its block is files/chatapp.ps1) sets the container up (static checks on ../install.ps1: PowerShell can't run here). Searches here are made up.
import { test, expect, afterAll } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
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
  expect(seed).toMatch(/'qwen4-think', 'qwen4', 'Qwen, think harder', \{"reasoning_effort": "low", "temperature": 1\.0, "top_p": 0\.95, "top_k": 20, "max_tokens": 16000\}/);
  expect(seed).toContain('select 1 from model where id=?'); // a row that is there is never touched
  expect(seed).toContain("'model', i, 'user', '*', 'read'");
  const fn2 = (ps.match(/\nfunction Sync-ChatModels \{[\s\S]*?\n\}\n/) || [""])[0];
  expect(fn2).toContain("docker exec -i ct-chat python3 -");
  expect(ps).toMatch(/\nSync-ChatApp\nSync-ChatModels\n/);
  expect(fn).not.toContain("Sync-ChatModels"); // the app's own setup is unchanged
});
