// Task 321 (Alex 2026-12-29: "compare the price and weight of the Pixel 9 and iPhone 16" got only "the results don't give
// price or weight figures", though the result pages had them: "the AI is too reliant on them"). The first answer of a
// person's search now has the follow-ups' tools (tasks 307/308): when the previews don't hold what was asked it may open
// up to 2 of the results, then search, every sentence checked as before. Held tool lines are never shown (the box keeps
// reading); an answer the previews cover is one ask, streamed as before. Probe searches get no tools. All made up.
import { test, expect, afterAll, beforeAll } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");

const sse = (o) => `data: ${JSON.stringify(o)}\n\n`;
let srvs = [];
const fake = (reply) => {
  const asks = [];
  const srv = Bun.serve({ port: 0, async fetch(req) {
    if (req.method !== "POST") return Response.json({ loaded: true });
    const b = await req.json();
    asks.push(b.messages);
    return new Response(sse({ choices: [{ delta: { content: reply(b.messages) } }] }) + sse({ choices: [], usage: { completion_tokens: 20 } }) + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } });
  } });
  S._setVis(`http://127.0.0.1:${srv.port}`); S._setBas(`http://127.0.0.1:${srv.port}`, "k");
  srvs.push(srv);
  return asks;
};
const all = (m) => m.map((x) => x.content).join("\n");
const last = (m) => String(m[m.length - 1].content);
const mayTool = (m) => /SEARCH: <words>" lines.$/.test(last(m));
const polls = [];
const poll = async (b) => { let p = await S.aiwPoll({ ...b, n: 0 }); polls.push(p.t); while (!p.d) { p = await S.aiwPoll({ ...b, n: p.t.length }); polls.push(p.t); } return p; };
const PAGE = `<html><head><title>Zorblet 7 vs Quanta X2 specs</title></head><body><article><p>We put the Zorblet 7 and the Quanta X2 side by side for a month of daily use.</p><p>The Zorblet 7 costs $649 and weighs 187 grams, while the Quanta X2 costs $729 and weighs 171 grams.</p></article></body></html>`;
const seen = [];
let searched = [];
beforeAll(() => {
  S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-321-")), fetch: async (u, init) => {
    const k = String(u);
    if (!/\.example\.com\//.test(k)) return globalThis.fetch(u, init);
    seen.push(k);
    return k.endsWith("/review") ? new Response(PAGE.replace(/<p>The Zorblet.*?<\/p>/,"<p>The Quanta X2 is a solid phone with a great camera, a bright screen and a battery that easily lasts a full day of use.</p>"), { status: 200, headers: { "Content-Type": "text/html" } }) : k.endsWith("/specs") ? new Response(PAGE, { status: 200, headers: { "Content-Type": "text/html" } }) : new Response("", { status: 404 });
  } });
  S._setAiwRead((u) => Promise.resolve(/^https:\/\/[a-z0-9.]+\.example\.com\//.test(u)));
  S._setAiwSearch(async (q) => { searched.push(q); return [{ t: "Quanta X2 weight", s: "The Quanta X2 weighs 171 grams.", u: "https://w.example.com/x2" }]; });
});
afterAll(() => { for (const s of srvs) s.stop(true); S._setAiwSearch(null); S._setAiwRead(null); S._setVis("http://ct-vision:8077"); S._setBas("http://ct-vision:8077"); });
const rs = (h) => [
  { t: "Zorblet 7 vs Quanta X2: full specs compared", s: "We compare the Zorblet 7 and the Quanta X2 on price, weight, screen and battery...", u: `https://${h}.example.com/specs` },
  { t: "Quanta X2 review", s: "The Quanta X2 is a solid phone with a great camera.", u: `https://${h}b.example.com/review` },
];
// the fake 35B: offered the tools and the facts aren't there -> OPEN 1; given the page -> its numbers; else "don't say"
const reply = (m) => (/\$649/.test(all(m)) ? "The Zorblet 7 costs $649 and weighs 187 grams; the Quanta X2 costs $729 and weighs 171 grams." : mayTool(m) ? "OPEN: 1" : "The results don't give price or weight figures for either phone.");

test("a first answer whose previews lack what was asked opens the result and answers from its page", async () => {
  const asks = fake(reply);
  polls.length = 0;
  const p = await poll({ q: "compare the price and weight of the zorblet 7 and quanta x2", r: rs("a1") });
  expect(p).toMatchObject({ t: "The Zorblet 7 costs $649 and weighs 187 grams; the Quanta X2 costs $729 and weighs 171 grams.", d: 1, x: 0 });
  expect(asks.length).toBe(2);
  expect(mayTool(asks[0])).toBe(true);
  expect(last(asks[1])).not.toContain("OPEN: <"); // the answer's own ask opens nothing more
  expect(last(asks[1])).toContain("$649"); // the page's text
  expect(seen).toContain("https://a1.example.com/specs");
  expect(polls.some((t) => /OPEN|don't give/.test(t))).toBe(false); // the box kept reading: no tool line, no "don't" line
});

test("an answer the previews cover is one ask, streamed as before: nothing opened or searched", async () => {
  const asks = fake((m) => (mayTool(m) && /great camera/.test(all(m)) ? "The Quanta X2 is a solid phone with a great camera." : "OPEN: 1"));
  const before = seen.length; searched = [];
  const p = await poll({ q: "is the quanta x2 camera good", r: rs("a2") });
  expect(p).toMatchObject({ t: "The Quanta X2 is a solid phone with a great camera.", d: 1, x: 0 });
  expect(asks.length).toBe(1);
  expect(seen.length).toBe(before);
  expect(searched).toEqual([]);
});

test("with no page to open it searches, keeping his words, and the check reads the new results", async () => {
  const asks = fake((m) => (/weighs 171 grams/.test(all(m)) ? "The Quanta X2 weighs 171 grams." : mayTool(m) ? "SEARCH: quanta x2 weight grams" : "The results don't say."));
  searched = [];
  const p = await poll({ q: "quanta x2 weight", r: [rs("a3")[1]] });
  expect(p).toMatchObject({ t: "The Quanta X2 weighs 171 grams.", d: 1, x: 0 });
  expect(searched.length).toBe(1);
  expect(searched[0]).toContain("x2");
  expect(asks.length).toBe(2);
});

test("an opened page that lacks it too: it then searches (his words only), and answers from the new results", async () => {
  const asks = fake((m) => (/weighs 171 grams/.test(all(m)) ? "The Quanta X2 weighs 171 grams." : /lack it too/.test(last(m)) ? "SEARCH: quanta x2 weight\nSEARCH: cheap casino bonus" : mayTool(m) ? "OPEN: 2" : "The results don't say."));
  searched = [];
  const p = await poll({ q: "quanta x2 weight grams", r: rs("a6") });
  expect(p).toMatchObject({ t: "The Quanta X2 weighs 171 grams.", d: 1, x: 0 });
  expect(seen).toContain("https://a6b.example.com/review");
  expect(searched.length).toBe(1); // the line sharing no word with his search never ran
  expect(searched[0]).toContain("quanta");
  expect(asks.length).toBe(3);
});

test("a number no result or page holds is still dropped after reading further", async () => {
  fake((m) => (/\$649/.test(all(m)) ? "The Zorblet 7 costs $599." : mayTool(m) ? "OPEN: 1" : "No."));
  const p = await poll({ q: "zorblet 7 price", r: rs("a4") });
  expect(p.t).not.toContain("599");
});

test("probe searches (exam, samples) get no tools", async () => {
  const asks = fake(() => "The Zorblet 7 is a phone.");
  S.probeMark("zorblet 7 price probe");
  await poll({ q: "zorblet 7 price probe", r: rs("a5") });
  expect(asks.length).toBe(1);
  expect(mayTool(asks[0])).toBe(false);
});
