// v367 (task 135, GATE.md v367): task 134 STEP 1's probe. Fails on v365 (no l134Run / probe.m134).
import { test, expect } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
const S = await import("../files/index.js");
const rs = [
  { t: "Golden Gate Bridge facts", s: "The Golden Gate Bridge opened in 1937. The main span is 1,280 m long.", u: "https://a.example.com/ggb" },
  { t: "Bridge towers", s: "The towers are 227 m tall.", u: "https://b.example.com/ggb" },
];
const ANS = "The Golden Gate Bridge opened in 1937. Its main span is 1,280 m long.";
const BAD = "The Golden Gate Bridge opened in 1937. It was designed by Leon Moisseiff.";

test("l134Run: both models on the 20 recorded prompts, one row each, chat parked around each", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/l134-`);
  S._setDegoog({}, dir);
  const parks = [];
  const vis = Bun.serve({ port: 0, async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === "/health") return Response.json({ ok: true, chat: "Qwen/Qwen3-4B-Instruct-2507" });
    const b = await req.json();
    if (p === "/chat/park") { parks.push(b.on ? 1 : 0); return Response.json({ ok: true, chat_state: b.on ? "parked" : "loading", vram: 9000 }); }
    return new Response("");
  } });
  let up = false, bad = false;
  const ll = Bun.serve({ port: 0, async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === "/health") return up ? Response.json({ status: "ok" }) : new Response("no", { status: 503 });
    await req.json();
    await new Promise((r) => setTimeout(r, 5));
    const enc = new TextEncoder(), ev = (o) => enc.encode(`data: ${JSON.stringify(o)}\n\n`), a = bad ? BAD : ANS;
    return new Response(new ReadableStream({ start(c) {
      c.enqueue(ev({ choices: [{ delta: { content: a } }] }));
      c.enqueue(ev({ choices: [{ delta: {}, finish_reason: "stop" }], timings: { predicted_n: 30, predicted_per_second: 80 } }));
      c.enqueue(enc.encode("data: [DONE]\n\n")); c.close();
    } }));
  } });
  S._setVis(`http://localhost:${vis.port}`);
  S._l134Set({ url: `http://localhost:${ll.port}`, idle: 0, poll: 20 });
  S._llpSet({ idle: 0, poll: 20 });
  for (let i = 0; i < 20; i++) S.llpRec({ q: `golden gate bridge ${i}`, rs, size: "short", f: "" });
  const base = `${dir}/llm-probe-134`, seen = [];
  const fake = setInterval(() => {
    fs.writeFileSync(`${base}.beat`, "0\n"); // setup.sh's loop is alive
    for (const m of ["inkling2mini", "qwen4-35b-a3b"]) if (fs.existsSync(`${base}.want.${m}`) && !fs.existsSync(`${base}.ready.${m}`)) fs.writeFileSync(`${base}.ready.${m}`, `${m}/x-00001-of-00002.gguf\n`);
    const go = fs.existsSync(`${base}.go`) ? fs.readFileSync(`${base}.go`, "utf8").trim() : "";
    if (go && !fs.existsSync(`${base}.up`) || (go && !fs.readFileSync(`${base}.up`, "utf8").startsWith(go.split(" ")[0]))) {
      seen.push(go.split(" ")[1]); up = true; bad = go.endsWith("qwen4-35b-a3b");
      fs.writeFileSync(`${base}.up`, `${go.split(" ")[0]} ok ghcr.io/ggml-org/llama.cpp:server-cuda-b12855\n`);
    }
    const id = go.split(" ")[0];
    if (id && up && fs.existsSync(`${base}.end`) && fs.readFileSync(`${base}.end`, "utf8").trim() === id) { fs.writeFileSync(`${base}.mem`, `${id} 15000 9000\n`); up = false; }
  }, 10);
  await S.l134Run();
  clearInterval(fake); vis.stop(true); ll.stop(true);
  const m = S.probeStatus().m134;
  expect(seen).toEqual(["inkling2mini", "qwen4-35b-a3b"]);
  expect(fs.readFileSync(`${base}.args.inkling2mini`, "utf8")).toContain("--n-cpu-moe 6");
  expect(parks).toEqual([1, 0, 1, 0]);
  expect(m.st).toBe("done");
  expect(m.rows.map((r) => r.m)).toEqual(["inkling2mini", "qwen4-35b-a3b"]);
  expect(m.rows[0]).toMatchObject({ st: "done", n: 20, dec: 80, s: 40, d: 0, pass: 100, vram: 15000, ram: 9000 });
  expect(m.rows[1]).toMatchObject({ st: "done", n: 20, d: 20, pass: 50 });
  expect(fs.existsSync(`${base}.done`)).toBe(true);
}, 30000);

test("l134Run: no fresh beat from setup.sh's loop = waits (st wait setup) without parking the chat model (task 101)", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/l134b-`);
  S._setDegoog({}, dir);
  const parks = [];
  const vis = Bun.serve({ port: 0, async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === "/health") return Response.json({ ok: true, chat: "Qwen/Qwen3-4B-Instruct-2507" });
    const b = await req.json();
    if (p === "/chat/park") parks.push(b.on ? 1 : 0);
    return Response.json({ ok: true, chat_state: "parked" });
  } });
  S._setVis(`http://localhost:${vis.port}`);
  S._l134Set({ idle: 0, poll: 20 });
  S._llpSet({ idle: 0, poll: 20 });
  for (let i = 0; i < 20; i++) S.llpRec({ q: `golden gate bridge ${i}`, rs, size: "short", f: "" });
  const base = `${dir}/llm-probe-134`;
  for (const m of ["inkling2mini", "qwen4-35b-a3b"]) fs.writeFileSync(`${base}.ready.${m}`, `${m}/x.gguf\n`);
  fs.writeFileSync(`${base}.beat`, "0\n");
  fs.utimesSync(`${base}.beat`, new Date(Date.now() - 600000), new Date(Date.now() - 600000)); // 10 min old: loop gone
  S.l134Run();
  await new Promise((r) => setTimeout(r, 300));
  vis.stop(true);
  expect(S.probeStatus().m134.rows[0].st).toBe("wait setup");
  expect(parks).toEqual([]);
  expect(fs.existsSync(`${base}.go`)).toBe(false);
});
