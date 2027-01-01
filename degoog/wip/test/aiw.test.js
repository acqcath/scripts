// v282 (NEXT task 42): the top box's AI answer, streamed from ct-vision, checked sentence by sentence, long-polled by
// the page. Every check here fails on v281 (no /aiw, no streamed chat, no sentence check).
import { test, expect } from "bun:test";
const S = await import("../files/index.js");
S._setAiwReadMs(1); // task 368: first answers read their top pages first; here the addresses are made up, so no wait for them

const rs = [
  { t: "Golden Gate Bridge history", s: "The Golden Gate Bridge opened in 1937. Chief engineer Joseph Strauss led the work.", u: "https://a.example.com/ggb" },
  { t: "Golden Gate Bridge facts", s: "The main span is 1,280 m long; the towers are 227 m tall.", u: "https://b.example.com/ggb" },
];
// A fake Basalt (task 278: the 35B answers the box): /health says loaded; /v1/chat/completions streams the pieces given
// (ms apart) as OpenAI server-sent events; a piece {err} ends the stream with that error
const setAI = (u) => { S._setVis(u); S._setBas(u); };
const sse = (o) => `data: ${JSON.stringify(o)}\n\n`;
const fakeVis = (plan) => {
  const asks = [];
  const srv = Bun.serve({ port: 0, async fetch(req) {
    if (req.method !== "POST") return Response.json({ loaded: true }); // /health
    const b = await req.json();
    asks.push(b);
    const pieces = plan(asks.length, b);
    const enc = new TextEncoder();
    return new Response(new ReadableStream({ async start(c) {
      for (const p of pieces) {
        await new Promise((r) => setTimeout(r, 40));
        if (p && p.err) { c.enqueue(enc.encode(sse({ error: { message: p.err } }))); c.close(); return; }
        c.enqueue(enc.encode(sse({ choices: [{ delta: { content: p } }] })));
      }
      c.enqueue(enc.encode(sse({ choices: [], usage: { completion_tokens: 30 } }) + "data: [DONE]\n\n"));
      c.close();
    } }), { headers: { "Content-Type": "text/event-stream" } });
  } });
  setAI(`http://127.0.0.1:${srv.port}`);
  return { asks, srv };
};

test("aiw: a sentence whose number or name is not in the results is never shown; the rest are", () => {
  const hay = { text: "", raw: "", nums: new Set() };
  const H = (q, r) => { const t = `${q} ${r.map((x) => `${x.t} ${x.s} ${x.u}`).join(" ")}`.toLowerCase(); const raw = t.replace(/(\d),(\d)/g, "$1$2"); return { text: t, raw, nums: new Set(raw.match(/\d[\d.]*\d|\d/g) || []) }; };
  const h = H("golden gate bridge height", rs);
  expect(S.aiwCheck("The towers are 227 m tall.", h)).toBe(true);
  expect(S.aiwCheck("The main span is 1,280 m long.", h)).toBe(true); // "1,280" = "1280"
  expect(S.aiwCheck("The towers are 230 m tall.", h)).toBe(false); // a number the results don't have
  expect(S.aiwCheck("It was designed by Leon Moisseiff.", h)).toBe(false); // a name the results don't have
  expect(S.aiwCheck("Chief engineer Joseph Strauss led the work.", h)).toBe(true);
  expect(S.aiwCheck("2. Walk across in 2 hours.", h)).toBe(true); // a list number and single digits pass
  expect(S.aiwCheck("Anything.", hay)).toBe(true);
});

test("aiw: streamed at the box's priority; the page's long poll gets each checked sentence as it is written", async () => {
  const { asks, srv } = fakeVis(() => ["The Golden Gate Bridge opened in 1937. ", "Its towers are 230 m tall. ", "Joseph Strauss led the work."]);
  const b = { q: "when did the golden gate bridge open", r: rs };
  const p1 = await S.aiwPoll({ ...b, n: 0 });
  expect(p1.t).toBe("The Golden Gate Bridge opened in 1937.");
  expect(p1.d).toBe(0); // the first sentence is out before the answer ends
  expect(p1.s).toBe("short");
  let p = p1;
  while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length });
  expect(p.t).toBe("The Golden Gate Bridge opened in 1937. Joseph Strauss led the work."); // 230 m: dropped, never shown
  expect(p.x).toBe(0);
  expect(asks.length).toBe(1); // the second poll joined the same answer
  expect(asks[0]).toMatchObject({ stream: true, enable_thinking: false }); // task 278: priority is kept on this side (server/08 RUN); Basalt gets thinking off
  expect(asks[0].stream).toBe(true);
  expect(asks[0].messages[0].content).toContain("1 or 2 short sentences"); // the Short size told in words
  const again = await S.aiwPoll({ ...b, n: 0 }); // a reload: the same text from the cache, no model run
  expect(again.t).toBe(p.t); expect(asks.length).toBe(1);
  const st = S.spdStatus();
  expect(st.ai.aiw.n).toBeGreaterThan(0);
  expect(st.aiw.drop).toBeGreaterThan(0);
  expect(st.aiw.dk).toContain("n:230"); // v321 (task 83 b): what failed the check, never the search's words
  expect(Array.isArray(st.ai.aiw.sent) && Array.isArray(st.ai.aiw.piece)).toBe(true); // v321 (task 83 d): first split
  srv.stop(true);
});

test("aiw: the check's counters survive a restart (v321, task 83: spd.aiw read n 0 next to 31 answers)", () => {
  const n = S.spdStatus().aiw.n;
  const j = JSON.parse(JSON.stringify(S.ctrSnap()));
  j.spd.aiwc.n = n + 40; j.spd.aiwc.dk = ["w:Moisseiff"];
  S.ctrApply(j);
  const st = S.spdStatus().aiw;
  expect(st.n).toBe(n + 40);
  expect(st.dk).toEqual(["w:Moisseiff"]);
  expect(S.aiwWhy("It was designed by Leon Moisseiff.", { text: "", raw: "", nums: new Set() })).toBe("w:Leon");
});

test("aiw: a stream cut mid-answer is asked again and continues after the words already shown (never twice)", async () => {
  const full = ["The main span is 1,280 m long. ", "The towers are 227 m tall."];
  const { asks, srv } = fakeVis((n) => (n === 1 ? [full[0], { err: "RuntimeError" }] : full));
  const b = { q: "golden gate bridge span length", r: rs };
  let p = await S.aiwPoll({ ...b, n: 0 });
  while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length });
  expect(p.t).toBe("The main span is 1,280 m long. The towers are 227 m tall.");
  expect(asks.length).toBe(2);
  // v332 (task 87): the failed ask's reason is counted, and sent is the first ask's (a 0 ms send was overwritten before)
  const st = S.spdStatus();
  expect(st.aiw.rw.RuntimeError).toBeGreaterThan(0);
  expect(st.ai.aiw.sent[st.ai.aiw.sent.length - 1]).toBeLessThan(80);
  srv.stop(true);
});

test("aiw: a retry that words the unshown part differently is used, not dropped (audit SB26)", async () => {
  const { srv } = fakeVis((n) => (n === 1 ? ["The main span is 1,280 m long. ", "The tow", { err: "RuntimeError" }] : ["The main span is 1,280 m long. ", "Its towers are 227 m tall."]));
  const b = { q: "golden gate bridge main span", r: rs };
  let p = await S.aiwPoll({ ...b, n: 0 });
  while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length });
  expect(p.t).toBe("The main span is 1,280 m long. Its towers are 227 m tall."); // v369: the half answer (plus "The tow") was final
  srv.stop(true);
});

test("aiw: no model at all = x (the page's Load again), and the job is forgotten so Load again asks afresh", async () => {
  setAI("http://localhost:9"); // nothing listens
  const b = { q: "zorbel quillmoss facts", r: rs };
  let p = await S.aiwPoll({ ...b, n: 0 });
  while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length });
  expect(p.x).toBe(1);
  expect(p.t).toBe("");
  expect(S.AIW.has("zorbel quillmoss facts||")).toBe(false);
  setAI("http://ct-vision:8077");
});

test("aiw: follow-ups are their own answers, with the first answer as context", async () => {
  const { asks, srv } = fakeVis(() => ["Joseph Strauss led the work."]);
  let p = await S.aiwPoll({ q: "golden gate bridge", r: rs, f: "who built it", base: "The Golden Gate Bridge opened in 1937.", n: 0 });
  while (!p.d) p = await S.aiwPoll({ q: "golden gate bridge", r: rs, f: "who built it", n: p.t.length });
  expect(p.t).toBe("Joseph Strauss led the work.");
  const m = asks[0].messages;
  expect(m[m.length - 1].role).toBe("user");
  expect(m[m.length - 1].content.startsWith("who built it\n\nFirst decide:")).toBe(true); // task 307: the question, then the offer to search
  expect(m.some((x) => x.role === "assistant" && x.content.includes("opened in 1937"))).toBe(true);
  srv.stop(true);
});

test("aiw: an answer stopped for a newer search's (Preempted) asks again without using a try, with its search's start time (v323, task 19)", async () => {
  const { asks, srv } = fakeVis((k) => (k === 1 ? ["The Golden Gate Bridge opened in 1937. ", { err: "Preempted" }] : k === 2 ? [{ err: "boom" }] : ["The Golden Gate Bridge opened in 1937. ", "Joseph Strauss led the work."]));
  const pre0 = S.spdStatus().ai.aiw.pre || 0;
  const b = { q: "golden gate bridge opened year v323", r: rs };
  let p = await S.aiwPoll({ ...b, n: 0 });
  while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length });
  expect(p.t).toBe("The Golden Gate Bridge opened in 1937. Joseph Strauss led the work."); // nothing shown twice
  expect(asks.length).toBe(3); // preempted (free) + a real error (the one retry) + the answer
  // task 278: the search start time stays on this side (an older search's box ask is the one stopped: test/basalt.test.js)
  const st = S.spdStatus().ai.aiw;
  expect(st.pre).toBe(pre0 + 1); // counted apart; no timings from a run Alex had left
  expect(S.spdStatus().aiw.rw.boom).toBeGreaterThan(0); // v332: why the retry happened (Preempted is not one)
  expect(S.spdStatus().aiw.rw.Preempted).toBeUndefined();
  srv.stop(true);
});

test("aiwWhy: a number is not grounded by a longer number containing it (U2)", () => {
  const hay = { text: "built in 2030", raw: "built in 2030", nums: new Set(["2030"]) };
  expect(S.aiwWhy("It has 30 rooms.", hay)).toBe("n:30");
  expect(S.aiwWhy("It was built in 2030.", hay)).toBe("");
});

test("aiw v404 / task 278: a 503 while Basalt loads = wait for the model, then answer (never Couldn't write)", async () => {
  let health = 0, chats = 0;
  const srv = Bun.serve({ port: 0, async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/health") { health++; return Response.json(health < 3 ? { loaded: false, loading: true } : { loaded: true }); }
    chats++;
    if (chats <= 1) return Response.json({ error: { message: "loading" } }, { status: 503 });
    return new Response(sse({ choices: [{ delta: { content: "The Golden Gate Bridge opened in 1937." } }] }) + "data: [DONE]\n\n");
  } });
  setAI(`http://127.0.0.1:${srv.port}`);
  const b = { q: "golden gate bridge opening year parked", r: rs };
  let p = await S.aiwPoll({ ...b, n: 0 });
  while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length });
  expect(p.x).toBeFalsy();
  expect(p.t).toContain("1937");
  srv.stop(true);
  setAI("http://ct-vision:8077");
}, 15000);

test("aiw task 242: the facts box's follow-up is checked: a card fact passes, a made-up one is dropped, earlier answers are no base", async () => {
  const { asks, srv } = fakeVis(() => ["The zorbel set was released in 1890. ", "It was designed by Kerrigan Walsh in 1745. ", "Its main span is 1,280 m."]);
  const c = { name: "Zorbel", what: "small round counter used in board games", facts: [{ k: "Released", v: "1890" }, { k: "Made by", v: "Example Isles" }], x: "A zorbel is a small round counter." };
  const b = { q: "golden gate bridge zorbel", r: rs, f: "when was it made", h: [["who made it", "Kerrigan Walsh made it in 1745."]], c };
  let p = await S.aiwPoll({ ...b, n: 0 });
  while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length });
  expect(p.t).toContain("released in 1890"); // from the card's facts
  expect(p.t).toContain("1,280 m"); // from the results
  expect(p.t).not.toContain("Kerrigan"); // made up (an earlier answer said it: still no base)
  expect(p.t).not.toContain("1745");
  const m = asks[0].messages;
  expect(m[1].content).toContain("Released: 1890"); // the card's facts and the top results are the base
  expect(m[1].content).toContain("Results:");
  expect(m.some((x) => x.role === "assistant" && x.content.includes("1745"))).toBe(false); // earlier questions only
  expect(m[m.length - 1].content).toContain("who made it");
  expect(m[0].content).toContain("Use only the card and the results"); // askFor said "answer from what you know"
  srv.stop(true);
  setAI("http://ct-vision:8077");
});

test("aiw task 242: the feed counts box answers apart from background ones (task 234: 220 of 1028 empty, mixed)", async () => {
  const { srv } = fakeVis((n, b) => (/never shown/.test(JSON.stringify(b.messages)) ? [{ err: "Boom" }] : ["The Golden Gate Bridge opened in 1937."]));
  const s0 = S.aiwStatus();
  const bg = S.aiwJob({ q: "golden gate bridge never shown", r: rs }); // started by the hook, no page asks
  for (let i = 0; i < 100 && !bg.done; i++) await new Promise((r) => setTimeout(r, 20));
  let p = await S.aiwPoll({ q: "golden gate bridge seen", r: rs, n: 0 });
  while (!p.d) p = await S.aiwPoll({ q: "golden gate bridge seen", r: rs, n: p.t.length });
  const s1 = S.aiwStatus();
  expect(s1.bg.n - s0.bg.n).toBe(1);
  expect(s1.bg.fail - s0.bg.fail).toBe(1); // the empty one nobody looked at
  expect(s1.box.n - s0.box.n).toBe(1);
  expect(s1.box.fail - s0.box.fail).toBe(0); // the one a page read
  srv.stop(true);
  setAI("http://ct-vision:8077");
});
