// Task 311 (Alex 2026-12-27: "everything is slow"): measured on the PC, the 35B writing a search's answer at the same moment
// as that search's ranking made the ranking 2.2x slower (116 -> 255 ms p50); the loaded model alone cost nothing. The
// results hook starts the answer, but its ask to the model now waits until the ranking is done (at most AIW_GATE_MS).
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const sse = (o) => `data: ${JSON.stringify(o)}\n\n`;
const run = async (rankMs, word) => {
  const real = globalThis.fetch;
  const t = { rankEnd: 0, chat: 0 };
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("ct-vision") && u.endsWith("/rank")) { await new Promise((r) => setTimeout(r, rankMs)); t.rankEnd = Date.now(); return new Response(JSON.stringify({ s: [0.9, 0.8, 0.7, 0.6], gpu: rankMs, wait: 0 })); }
    if (u.includes("ct-vision")) return new Response("", { status: 404 });
    if (u.startsWith("http://bas311.test/health")) return Response.json({ loaded: true });
    if (u.startsWith("http://bas311.test/v1/chat")) { if (!t.chat) t.chat = Date.now(); return new Response(sse({ choices: [{ delta: { content: `The ${word} lamp is a lamp.` }, finish_reason: "stop" }] }) + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } }); }
    if (u.includes("wikidata.org")) return new Response(JSON.stringify({ search: [] }), { status: 200 });
    return new Response("<title>x</title>", { status: 200 });
  };
  const S = await import("../files/index.js");
  S._setVis("http://ct-vision:8077");
  S._setBas("http://bas311.test", "k");
  S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-311-")), fetch: globalThis.fetch });
  try {
    const r = { results: ["https://a.example/1", "https://b.example/2", "https://c.example/3", "https://d.example/4"].map((url, i) => ({ url, title: `${word} lamp ${i}`, snippet: "A lamp." })), engineTimings: [{ name: "Bing", time: 150, resultCount: 4, status: "ok" }] };
    const t0 = Date.now();
    await globalThis.__ctResults(r, `${word} lamp`, { type: "web" });
    for (let i = 0; i < 100 && !t.chat; i++) await new Promise((res) => setTimeout(res, 20));
    return { ...t, t0, S };
  } finally { globalThis.fetch = real; }
};

test("a search's AI answer is asked only after that search's ranking is done", async () => {
  const t = await run(250, "zorvane");
  expect(t.rankEnd).toBeGreaterThan(0);
  expect(t.chat).toBeGreaterThan(0);
  expect(t.chat).toBeGreaterThanOrEqual(t.rankEnd); // main asked the model at once, ~250 ms before the ranking ended
}, 10000);

test("a hung ranking holds the answer no longer than AIW_GATE_MS", async () => {
  const t = await run(3000, "quellith");
  expect(t.chat).toBeGreaterThan(0);
  expect(t.chat - t.t0).toBeLessThan(t.S.AIW_GATE_MS + 250);
  expect(t.chat - t.t0).toBeGreaterThanOrEqual(t.S.AIW_GATE_MS - 50);
}, 10000);
