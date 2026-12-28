// Task 315 (found by task 311): a new search typed while the previous search's answer is still being written ranked 2.2x
// slower (255/382 ms against 117/187), the two sharing the card. Now the new search's ranking stops the older answer's ask
// first; it asks again after that ranking (same words, nothing shown is cut). A follow-up, or an answer a page is polling,
// is never stopped.
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const sse = (o) => `data: ${JSON.stringify(o)}\n\n`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const setup = async (tag) => {
  const real = globalThis.fetch;
  const L = { rankEnd: {}, chats: [] };
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("ct-vision") && u.endsWith("/rank")) { const q = String(init && init.body); const ms = q.includes("bravo") ? 300 : 10; await sleep(ms); if (q.includes("bravo")) L.rankEnd.b = Date.now(); return new Response(JSON.stringify({ s: [0.9, 0.8, 0.7, 0.6], gpu: ms, wait: 0 })); }
    if (u.includes("ct-vision")) return new Response("", { status: 404 });
    if (u.startsWith("http://bas315.test/health")) return Response.json({ loaded: true });
    if (u.startsWith("http://bas315.test/v1/chat")) {
      const body = String(init.body), c = { t: Date.now(), who: body.includes("alpha") ? "a" : "b", aborted: 0, n: L.chats.filter((x) => x.who === (body.includes("alpha") ? "a" : "b")).length };
      L.chats.push(c);
      const sig = init.signal;
      if (c.who === "a" && c.n === 0) { // the first ask of the older answer: one sentence, then the model keeps writing
        const enc = new TextEncoder();
        return new Response(new ReadableStream({ start(ctl) { ctl.enqueue(enc.encode(sse({ choices: [{ delta: { content: `The ${tag} lamp is a lamp. ` } }] }))); sig.addEventListener("abort", () => { c.aborted = Date.now(); try { ctl.error(new DOMException("a", "AbortError")); } catch {} }); } }), { headers: { "Content-Type": "text/event-stream" } });
      }
      return new Response(sse({ choices: [{ delta: { content: `The ${tag} lamp is a lamp.` }, finish_reason: "stop" }] }) + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } });
    }
    if (u.includes("wikidata.org")) return new Response(JSON.stringify({ search: [] }), { status: 200 });
    return new Response("<title>x</title>", { status: 200 });
  };
  const S = await import("../files/index.js");
  S._setVis("http://ct-vision:8077");
  S._setBas("http://bas315.test", "k");
  S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-315-")), fetch: globalThis.fetch });
  const res = (w) => ({ results: ["https://a.example/1", "https://b.example/2", "https://c.example/3", "https://d.example/4"].map((url, i) => ({ url, title: `${w} lamp ${i}`, snippet: "A lamp." })), engineTimings: [{ name: "Bing", time: 150, resultCount: 4, status: "ok" }] });
  return { L, S, res, done: () => { globalThis.fetch = real; } };
};

test("a new search's ranking stops the older unwatched answer's ask, which asks again after the ranking", async () => {
  const { L, S, res, done } = await setup("alpha");
  try {
    await globalThis.__ctResults(res("alpha"), "alpha lamp", { type: "web" });
    for (let i = 0; i < 100 && !L.chats.length; i++) await sleep(20);
    await sleep(100);
    expect(L.chats.filter((c) => c.who === "a").length).toBe(1);
    const p = globalThis.__ctResults(res("bravo"), "bravo lamp", { type: "web" });
    await p;
    for (let i = 0; i < 100 && L.chats.filter((c) => c.who === "a").length < 2; i++) await sleep(20);
    const a0 = L.chats.find((c) => c.who === "a" && c.n === 0), a1 = L.chats.find((c) => c.who === "a" && c.n === 1);
    expect(a0.aborted).toBeGreaterThan(0);
    expect(a0.aborted).toBeLessThan(L.rankEnd.b - 150); // main: never stopped before the ranking
    expect(a1).toBeTruthy();
    expect(a1.t).toBeGreaterThanOrEqual(L.rankEnd.b);
  } finally { done(); }
}, 15000);

test("an answer a page is polling is not stopped by another search's ranking", async () => {
  const { L, res, S, done } = await setup("charlie");
  try {
    await globalThis.__ctResults(res("alpha charlie"), "alpha lamp charlie", { type: "web" });
    for (let i = 0; i < 100 && !L.chats.length; i++) await sleep(20);
    const poll = S.aiwPoll({ q: "alpha lamp charlie", r: [] }, 3000); // another tab is looking
    await sleep(100);
    await globalThis.__ctResults(res("bravo"), "bravo lamp", { type: "web" });
    await sleep(100);
    expect(L.chats.find((c) => c.who === "a").aborted).toBe(0);
    await Promise.race([poll, sleep(200)]);
  } finally { done(); }
}, 15000);
