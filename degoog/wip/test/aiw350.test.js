// Task 350 (Alex 2026-12-30, on what was repetitive: "the ai answer"): a sentence of the AI answer that only says an earlier
// one again, reworded too, is dropped before it shows, and the next one takes its place; a follow-up drops what the earlier
// answer already said. A sentence that adds a number, a name or a new point is never dropped.
import { test, expect, afterEach } from "bun:test";
const S = await import("../files/index.js");

const R = (t, s, u) => ({ t, s, u });
const ARDEN = { q: "arden bridge", r: [R("Arden Bridge - history", "The Arden Bridge opened to walkers in 1936 and to cars in 1937. It cost $35 million to build.", "https://a.example.com/arden"), R("Arden Bridge facts", "The bridge is 1,280 m long and was closed for repairs in 2012.", "https://b.example.com/facts")] };

// made-up pairs: [what was said, a sentence after it]
const SAID_AGAIN = [
  ["The Arden Bridge opened to cars in 1937.", "In 1937, the bridge was opened to cars."],
  ["Wired headphones are the simplest choice because they need no pairing.", "The simplest choice is wired headphones, since no pairing is needed."],
  ["Lodge skillets are cheap and widely available.", "Lodge skillets are widely available and cheap, too."],
  ["Records compare by value, not by reference.", "Comparison of records is by value rather than reference."],
  ["Drop D tunes the lowest string down to D.", "- The lowest string is tuned down to D in drop D."],
];
const ADDS = [
  ["The Arden Bridge opened to cars in 1937.", "It cost $35 million to build."],
  ["The Arden Bridge opened to cars in 1937.", "The bridge opened to walkers in 1936."],
  ["The LM317T has three pins: Adjust, Output and Input.", "Pin 3 receives the unregulated DC voltage."],
  ["Pin 1 is Adjust.", "Pin 2 is Adjust."],
  ["The metal tab is connected to Output.", "The metal tab is connected to Ground."],
  ["The Kelso K9 is not waterproof.", "The Kelso K9 is not waterproof, so keep it dry."],
  ["Wired headphones are the simplest choice.", "It is free."],
];

test("task 350: a reworded sentence that says an earlier one again is told apart from one that adds something", () => {
  expect(typeof S.aiwSaid).toBe("function");
  for (const [a, b] of SAID_AGAIN) expect([b, S.aiwSaid(b, a)]).toEqual([b, expect.stringMatching(/^rep:/)]);
  for (const [a, b] of ADDS) expect([b, S.aiwSaid(b, a)]).toEqual([b, ""]);
});

// a fake Basalt that streams the same pieces for every ask (as in aiw320.test.js)
const sse = (o) => `data: ${JSON.stringify(o)}\n\n`;
let srv = null;
const fakeAI = (pieces) => {
  srv = Bun.serve({ port: 0, async fetch(req) {
    if (req.method !== "POST") return Response.json({ loaded: true });
    await req.json();
    const enc = new TextEncoder();
    return new Response(new ReadableStream({ async start(c) {
      for (const p of pieces) { await new Promise((r) => setTimeout(r, 15)); c.enqueue(enc.encode(sse({ choices: [{ delta: { content: p } }] }))); }
      c.enqueue(enc.encode(sse({ choices: [], usage: { completion_tokens: 30 } }) + "data: [DONE]\n\n"));
      c.close();
    } }), { headers: { "Content-Type": "text/event-stream" } });
  } });
  const u = `http://127.0.0.1:${srv.port}`;
  S._setVis(u); S._setBas(u);
};
afterEach(() => { if (srv) srv.stop(true); srv = null; });
const poll = async (b) => { let p = await S.aiwPoll({ ...b, n: 0 }, 5000); while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length }, 5000); return p; };

test("task 350: the answer drops the sentence that says the first again and shows the next new fact; it ends with the text", async () => {
  fakeAI(["The Arden Bridge opened to cars in 1937. ", "In 1937, the bridge was opened to cars. ", "It cost $35 million to build. ", "The bridge was opened to cars in 1937."]);
  const p = await poll({ q: ARDEN.q, r: ARDEN.r });
  expect([p.t.trim(), p.x]).toEqual(["The Arden Bridge opened to cars in 1937. It cost $35 million to build.", 0]);
});

test("task 350: a follow-up gives only what is new: what the earlier answer said is dropped, its first sentence stays", async () => {
  fakeAI(["It cost $35 million to build. ", "The bridge was opened to cars in 1937. ", "It is 1,280 m long."]);
  const p = await poll({ q: ARDEN.q, r: ARDEN.r, f: "what did it cost and how long is it", base: "The Arden Bridge opened to cars in 1937." });
  expect([p.t.trim(), p.x]).toEqual(["It cost $35 million to build. It is 1,280 m long.", 0]);
});
