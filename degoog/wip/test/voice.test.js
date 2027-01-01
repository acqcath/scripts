// The one app's speech helper (Alex 2026-12-31: "talking out loud with it"): files/voice.py, run here with stand-in models (the real
// ones were measured by hand: 24 sentences said and heard back, every word right; the PC's own self-test runs in `setup`).
import { test, expect, afterAll, beforeAll } from "bun:test";
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { connect } from "node:net";
import os from "node:os";
import { join } from "node:path";
import { python } from "./winenv.js";
const PY = join(import.meta.dir, "..", "files", "voice.py");
const d = mkdtempSync(join(os.tmpdir(), "ct-voice-")), port = 20000 + Math.floor(Math.random() * 20000), base = `http://127.0.0.1:${port}/v1`;
let p;
beforeAll(async () => {
  // stand-ins for the two packages the worker loads: "hearing" returns the recording's own bytes as text, "speaking" the text as bytes
  const src = readFileSync(PY, "utf8").replace(/def work\(pipe, d\):[\s\S]*?\n# ---- the server/, `def work(pipe, d):
    while True:
        try: kind, x, voice = pipe.recv()
        except (EOFError, OSError): return
        if x == b"die": os._exit(3)
        pipe.send((True, x.decode() if kind == "hear" else (spoken(x) + "|" + VOICES[voice]).encode()))

# ---- the server`);
  expect(src).toContain('x == b"die"');
  mkdirSync(join(d, "s")); writeFileSync(join(d, "s", "voice.py"), src);
  p = Bun.spawn([python(), join(d, "s", "voice.py"), "serve", d], { env: { ...process.env, CT_VOICE_PORT: String(port) }, stdout: "ignore", stderr: "inherit" });
  for (let i = 0; i < 100; i++) { try { await fetch(`${base.slice(0, -3)}/health`); return; } catch { await Bun.sleep(100); } }
});
afterAll(() => { p?.kill(); rmSync(d, { recursive: true, force: true }); });
const say = async (o, h = {}) => { const r = await fetch(`${base}/audio/speech`, { method: "POST", headers: { "Content-Type": "application/json", ...h }, body: JSON.stringify(o) }); return [r.status, r.headers.get("content-type"), await r.text()]; };

test("voice: links, code and symbols are not read out; an unknown voice is the first one", async () => {
  expect(await say({ input: "## Done\n- **Okay**, see [this page](https://x.example.com/a?b=1) or https://y.example.com/z 🎉\n```js\nlet a = 1;\n```\nIt's 1.7 miles, $9.", voice: "M2" })).toEqual([200, "audio/mpeg", "Done Okay, see this page or the link It's 1.7 miles, $9.|M2"]);
  expect((await say({ input: "Hi.", voice: "alloy" }))[2]).toBe("Hi.|F1");
});

test("voice: a recording sent in chunks (as Open WebUI sends it) and one with a length are both heard", async () => {
  const f = new FormData(); f.append("model", "local"); f.append("file", new Blob(["hello there"]), "a.webm");
  expect(await (await fetch(`${base}/audio/transcriptions`, { method: "POST", body: f })).json()).toEqual({ text: "hello there" });
  const body = '--bb\r\nContent-Disposition: form-data; name="model"\r\n\r\nlocal\r\n--bb\r\nContent-Disposition: form-data; name="file"; filename="a.mp3"\r\n\r\nin two pieces\r\n--bb--\r\n', cut = 90;
  const out = await new Promise((ok, no) => {
    let t = ""; const s = connect(port, "127.0.0.1", () => {
      s.write(`POST /v1/audio/transcriptions HTTP/1.1\r\nHost: x\r\nConnection: close\r\nContent-Type: multipart/form-data; boundary=bb\r\nTransfer-Encoding: chunked\r\n\r\n`);
      for (const c of [body.slice(0, cut), body.slice(cut)]) s.write(`${c.length.toString(16)}\r\n${c}\r\n`);
      s.write("0\r\n\r\n");
    });
    s.on("data", (x) => { t += x; if (t.includes("}")) s.end(); }); s.on("close", () => ok(t)); s.on("error", no);
  });
  expect(out).toContain('{"text": "in two pieces"}');
});

test("voice: a web page is refused, and a speech process that dies is started again", async () => {
  expect((await say({ input: "Hi." }, { Origin: "https://evil.example" }))[0]).toBe(403);
  const f = new FormData(); f.append("file", new Blob(["die"]), "a.webm");
  expect((await fetch(`${base}/audio/transcriptions`, { method: "POST", body: f })).status).toBe(500);
  expect((await say({ input: "Still here." }))[2]).toBe("Still here.|F1");
});

test("voice: pinned and checked downloads, local only, and the app uses it only after it has heard itself", () => {
  const py = readFileSync(PY, "utf8"), ps = readFileSync(process.env.CT_INSTALLER || join(import.meta.dir, "..", "..", "install.ps1"), "utf8").replace(/\r\n/g, "\n"), job = readFileSync(join(import.meta.dir, "..", "..", "autoupdate-job.ps1"), "utf8");
  expect([...py.matchAll(/\.tar\.bz2", "([0-9a-f]{64})"/g)].length).toBe(2);
  expect(py).toContain('ThreadingHTTPServer(("127.0.0.1", port), H)');
  expect(ps).toContain(`$chatVoicePy = @'\n${py.replace(/\r\n/g, "\n").trimEnd()}\n'@\n`);
  const v = (ps.match(/\n\$chatVoice = \[ordered\]@\{([\s\S]*?)\n\}\n/) || [])[1];
  for (const k of ["STT", "TTS"]) expect(v).toContain(`AUDIO_${k}_OPENAI_API_BASE_URL = 'http://192.168.127.254:18097/v1'`); // never OpenAI's own address
  const fn = (ps.match(/\nfunction Sync-ChatVoice \{[\s\S]*?\n\}\n/) || [""])[0];
  expect(fn).toMatch(/if \(\$LASTEXITCODE -ne 0 -or -not \$said\) \{ throw \$o \}\n\s+\[IO\.File\]::WriteAllText\(\$ready, \$mark\); \$script:chatTalk = \$true/);
  expect(fn).toContain("--only-binary :all:");
  expect(ps.split("if ($script:chatTalk) { foreach ($e in $chatVoice.GetEnumerator())").length).toBe(3); // both places the settings are put together
  expect(ps).toMatch(/\n\$script:chatTalk = \$false; Sync-ChatVoice\nSync-ChatApp\n/);
  expect(job).toContain("[Ct.Voice]::Start($d)");
});
