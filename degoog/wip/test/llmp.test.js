// v335 (task 95, GATE.md v335): the llama.cpp probe. Fails on v334 (no llpRec/llpRun/m95, no /chat/park use).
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

test("llpCheck counts the sentences the box's check would drop", () => {
  const r = { q: "golden gate bridge", rs };
  expect(S.llpCheck(r, ANS)).toMatchObject({ s: 2, d: 0 });
  expect(S.llpCheck(r, BAD)).toMatchObject({ s: 2, d: 1 });
});

test("llpVerdict: kill under 1.5x tokens/s or when more sentences are dropped", () => {
  const hf = { n: 20, tps: [30, 40], s: 40, d: 2 };
  expect(S.llpVerdict(hf, { n: 20, tps: [90, 100], s: 40, d: 2 })).toEqual({ x: 3, kill: false });
  expect(S.llpVerdict(hf, { n: 20, tps: [40, 50], s: 40, d: 2 })).toEqual({ x: 1.33, kill: true });
  expect(S.llpVerdict(hf, { n: 20, tps: [90, 100], s: 40, d: 5 })).toEqual({ x: 3, kill: true });
  expect(S.llpVerdict(hf, { n: 0, tps: [null, null], s: 0, d: 0 })).toBe(null);
});

test("llpRun: 20 recorded prompts -> HF pass, park, setup.sh's llama.cpp, unpark -> probe.m95 with both sides", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/llp-`);
  S._setDegoog({}, dir);
  const parks = [];
  const vis = Bun.serve({ port: 0, async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === "/health") return Response.json({ ok: true, chat: "Qwen/Qwen3-4B-Instruct-2507", gpu: "Fake GPU" });
    const b = await req.json();
    if (p === "/chat/park") { parks.push(b.on ? 1 : 0); return Response.json({ ok: true, chat_state: b.on ? "parked" : "loading", vram: 9000 }); }
    expect(b.pri).toBe(2); // behind every real ask
    const enc = new TextEncoder();
    return new Response(new ReadableStream({ start(c) {
      c.enqueue(enc.encode(JSON.stringify({ d: ANS }) + "\n"));
      c.enqueue(enc.encode(JSON.stringify({ end: 1, model: "fake", wait: 0, gen: 1000, first: 300, toks: 30 }) + "\n"));
      c.close();
    } }));
  } });
  const ll = Bun.serve({ port: 0, async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === "/health") return Response.json({ status: "ok" });
    const b = await req.json();
    expect(b.temperature).toBe(0);
    expect(b.messages[0].role).toBe("system");
    const enc = new TextEncoder(), ev = (o) => enc.encode(`data: ${JSON.stringify(o)}\n\n`);
    return new Response(new ReadableStream({ async start(c) {
      await new Promise((r) => setTimeout(r, 5));
      c.enqueue(ev({ choices: [{ delta: { content: ANS.slice(0, 20) } }] }));
      c.enqueue(ev({ choices: [{ delta: { content: ANS.slice(20) } }] }));
      c.enqueue(ev({ choices: [{ delta: {} , finish_reason: "stop" }], timings: { predicted_n: 30, predicted_per_second: 140.2 } }));
      c.enqueue(enc.encode("data: [DONE]\n\n"));
      c.close();
    } }));
  } });
  S._setVis(`http://localhost:${vis.port}`);
  S._llpSet({ url: `http://localhost:${ll.port}`, idle: 0, poll: 20 });
  for (let i = 0; i < 25; i++) S.llpRec({ q: `golden gate bridge ${i % 22}`, rs, size: "short", f: "" });
  expect(S.llpStatus().rec).toBe(20); // 20 distinct searches, then no more
  // setup.sh's side: GGUF ready, then answers each go with "up", and stops llama.cpp at "end"
  const base = `${dir}/llm-probe-1`;
  let stopped = false;
  const fake = setInterval(() => {
    if (fs.existsSync(`${base}.want`) && !fs.existsSync(`${base}.ready`)) fs.writeFileSync(`${base}.ready`, "Qwen3-4B-Instruct-2507-Q8_0.gguf\n");
    const go = fs.existsSync(`${base}.go`) ? fs.readFileSync(`${base}.go`, "utf8").trim() : "";
    if (go && !fs.existsSync(`${base}.up`)) fs.writeFileSync(`${base}.up`, `${go} ok ghcr.io/ggml-org/llama.cpp:server-cuda-b12855\n`);
    if (go && !stopped && fs.existsSync(`${base}.end`)) { stopped = true; ll.stop(true); }
  }, 10);
  await S.llpKick();
  clearInterval(fake);
  vis.stop(true);
  const m = S.probeStatus().m95;
  expect(fs.readFileSync(`${base}.want`, "utf8")).toContain("unsloth/Qwen3-4B-Instruct-2507-GGUF Qwen3-4B-Instruct-2507-Q8_0.gguf");
  expect(m.st).toBe("done");
  expect(fs.existsSync(`${base}.done`)).toBe(true);
  expect(parks).toEqual([1, 0]); // parked once, loaded again
  expect(m.hf).toMatchObject({ n: 20, tps: [30, 30], first: [300, 300], s: 40, d: 0 });
  expect(m.ll.n).toBe(20);
  expect(m.ll.dec).toBe(140);
  expect(m.ll.s).toBe(40);
  expect(m.model).toBe("Qwen/Qwen3-4B-Instruct-2507");
  expect(m.vram).toBe(9000);
  expect(typeof m.x).toBe("number");
  // saved: a restart reads it back and never runs again
  const j = JSON.parse(fs.readFileSync(`${base}.json`, "utf8"));
  expect(j.st).toBe("done");
  expect(j.ll.length).toBe(20);
}, 30000);
