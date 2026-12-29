// Task 309 (Alex 2026-12-27: "this shit should be like gemini just lock in just be better i cut them because they were shit"):
// task 244's shaped answers were cut for quality (a how-to got a compare table, the model copied the prompt's "Option A /
// Option B", no cell was checked). A follow-up may now answer with a table when he asks for one or it compares 2+ named
// things on 2+ facts; every cell is checked against its source like a sentence, a failed cell says "not found", under half
// the cells left = the text answer. Never the first answer. The phones here are made up.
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
const last = (m) => String(m[m.length - 1].content);
const wantsTable = (m) => /Answer it as a table only/.test(last(m));
const poll = async (b) => { let p = await S.aiwPoll({ ...b, n: 0 }); while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length }); return p; };
let searched = 0;
beforeAll(() => {
  S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-309-")) });
  S._setAiwSearch(async () => { searched++; return []; });
});
afterAll(() => { for (const s of srvs) s.stop(true); S._setAiwSearch(null); S._setVis("http://ct-vision:8077"); S._setBas("http://ct-vision:8077"); });
const rs = (k) => [
  { t: "Zorblax Z5 review", s: "The Zorblax Z5 weighs 187 g. The Zorblax Z5 costs $649 at launch.", u: `https://a${k}.example.com/z5` },
  { t: "Quibble Q2 hands-on", s: "The Quibble Q2 weighs 172 g and has a 6.1-inch screen. It sells for $799.", u: `https://b${k}.example.com/q2` },
  { t: "Best phones of the year", s: "Our picks for every budget, from cheap phones to flagships.", u: `https://c${k}.example.com/best` },
];
const base = "The Zorblax Z5 and Quibble Q2 are new phones.";

test("a compare follow-up gets a checked table; a cell no result backs says not found", async () => {
  // the model guesses the Quibble's price ($749: the results say $799)
  const asks = fake((m) => (wantsTable(m) ? "| | Zorblax Z5 | Quibble Q2 |\n|---|---|---|\n| price | $649 | $749 |\n| weight | 187 g | 172 g |" : "They differ."));
  const p = await poll({ q: "zorblax z5 vs quibble q2", r: rs(1), f: "compare the price and weight of the Zorblax Z5 and Quibble Q2", base });
  expect(p.x).toBe(0);
  expect(p.tb).toEqual({ c: ["Zorblax Z5", "Quibble Q2"], r: [["price", ["$649", null]], ["weight", ["187 g", "172 g"]]] });
  expect(p.t).toContain("Quibble Q2 not found"); // the next follow-up's "earlier answer" says the same, never the guess
  expect(p.t).not.toContain("749");
  // his names, never "Option A / Option B" in the ask
  expect(asks.some((m) => /columns, in this order: Zorblax Z5 \| Quibble Q2/.test(last(m)) && /rows, in this order: price \| weight/.test(last(m)))).toBe(true);
  expect(asks.map(last).join("\n")).not.toMatch(/Option [AB]/);
});

test("a table written the other way round is turned to his columns", async () => {
  fake((m) => (wantsTable(m) ? "| | price | weight |\n| Zorblax Z5 | $649 | 187 g |\n| Quibble Q2 | $799 | 172 g |" : "x"));
  const p = await poll({ q: "zorblax z5 vs quibble q2", r: rs(2), f: "how do the Zorblax Z5 and Quibble Q2 compare on price and weight", base });
  expect(p.tb).toEqual({ c: ["Zorblax Z5", "Quibble Q2"], r: [["price", ["$649", "$799"]], ["weight", ["187 g", "172 g"]]] });
});

test("under half the cells backed: the text answer instead", async () => {
  const asks = fake((m) => (wantsTable(m) ? "| | Zorblax Z5 | Quibble Q2 |\n| price | $649 | - |\n| battery | 5000 mAh | 4500 mAh |\n| screen | 6.3-inch | - |" : /SEARCH: <search words>/.test(last(m)) ? "SEARCH: zorblax z5 quibble q2 specs" : "The Zorblax Z5 costs $649 and weighs 187 g."));
  const p = await poll({ q: "zorblax z5 vs quibble q2", r: rs(3), f: "compare the price, battery and screen of the Zorblax Z5 and Quibble Q2", base });
  expect(p.tb).toBeUndefined();
  expect(p.t).toBe("The Zorblax Z5 costs $649 and weighs 187 g.");
  expect(asks.some((m) => !wantsTable(m) && !/SEARCH/.test(last(m)))).toBe(true); // asked again for text
});

test("a how-to follow-up stays text: the model is never asked for a table", async () => {
  const asks = fake((m) => (wantsTable(m) ? "| | Zorblax Z5 | Quibble Q2 |\n| charge | fast | fast |" : "The Zorblax Z5 weighs 187 g."));
  const p = await poll({ q: "zorblax z5 vs quibble q2", r: rs(4), f: "how do I charge the Zorblax Z5 and Quibble Q2 faster", base });
  expect(p.tb).toBeUndefined();
  expect(asks.some(wantsTable)).toBe(false);
  expect(p.t).toBe("The Zorblax Z5 weighs 187 g.");
});

test("the first answer is never a table, even for an X vs Y search with facts", async () => {
  const asks = fake(() => "The Zorblax Z5 weighs 187 g.");
  const p = await poll({ q: "zorblax z5 vs quibble q2 price and weight", r: rs(5) });
  expect(p.tb).toBeUndefined();
  expect(asks.some(wantsTable)).toBe(false);
});

test("the shape is read from his question", () => {
  const sh = (f, q = "phones") => S.aiwShape(f, q, rs(0));
  expect(sh("compare the price and weight of the Zorblax Z5 and Quibble Q2")).toEqual({ c: ["Zorblax Z5", "Quibble Q2"], r: ["price", "weight"], ask: false });
  expect(sh("compare them on price and weight", "zorblax z5 vs quibble q2")?.c).toEqual(["zorblax z5", "quibble q2"]);
  expect(sh("differences between the Lumo 3 and Lumo 4 in price, weight and battery")).toEqual({ c: ["Lumo 3", "Lumo 4"], r: ["price", "weight", "battery"], ask: false });
  expect(sh("put that in a table")?.ask).toBe(true);
  for (const f of ["how do I reset the Zorblax Z5", "how to move photos from the Zorblax Z5 to the Quibble Q2", "which is lighter, the Zorblax Z5 or the Quibble Q2?", "what is the price of the Zorblax Z5", "is the Quibble Q2 waterproof"]) expect(sh(f)).toBe(null);
});

test("a cell's value must sit in a result about its own thing", () => {
  const hay = S.aiwHay("zorblax z5 vs quibble q2", rs(0));
  expect(S.aiwCell("Zorblax Z5", "weight", "187 g", hay)).toBe(true);
  expect(S.aiwCell("Quibble Q2", "weight", "187 g", hay)).toBe(false); // the other phone's number
  expect(S.aiwCell("Quibble Q2", "price", "$799", hay)).toBe(true);
  expect(S.aiwCell("Quibble Q2", "price", "-", hay)).toBe(false);
});
