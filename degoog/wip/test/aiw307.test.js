// Task 307 (Alex 2026-12-27: "cant it only do a search whenever theres a reason to ... give it more capabilities rather than
// force it"): an AI follow-up (the AI box's field and the facts box's field, both /aiw) may search the web. The 35B replies
// "SEARCH: <words>" (held, never shown) when the page's results don't hold the answer; the searches run and it answers from
// the page's results and the new ones together, every sentence checked against both. A page-only answer whose every
// sentence the check dropped searches too. A failed, empty or slow search = the page's answer, as before. His names,
// nicknames, minus words and site: limits stay in the search. All searches here are made up.
import { test, expect, afterAll } from "bun:test";
const S = await import("../files/index.js");

const sse = (o) => `data: ${JSON.stringify(o)}\n\n`;
// a fake Basalt: reply(messages) -> the text it streams
const fake = (reply) => {
  const asks = [];
  const srv = Bun.serve({ port: 0, async fetch(req) {
    if (req.method !== "POST") return Response.json({ loaded: true });
    const b = await req.json();
    asks.push(b.messages);
    const t = reply(b.messages);
    return new Response(sse({ choices: [{ delta: { content: t } }] }) + sse({ choices: [], usage: { completion_tokens: 20 } }) + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } });
  } });
  S._setVis(`http://127.0.0.1:${srv.port}`); S._setBas(`http://127.0.0.1:${srv.port}`, "k");
  return { asks, srv };
};
const all = (m) => m.map((x) => x.content).join("\n");
const last = (m) => String(m[m.length - 1].content);
const mayTool = (m) => /SEARCH: <search words>/.test(last(m)) && !/do not back an answer/.test(last(m));
const poll = async (b) => { let p = await S.aiwPoll({ ...b, n: 0 }); while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length }); return p; };
const page = [
  { t: "Zorblax 9 Pro review", s: "The Zorblax 9 Pro has a 6.1-inch screen and a 4500 mAh battery.", u: "https://a.example.com/zx" },
  { t: "Zorblax 9 Pro hands-on", s: "Zorblax made the 9 Pro lighter than the 8.", u: "https://b.example.com/zx" },
];
const priced = [{ t: "Zorblax 9 Pro price", s: "The Zorblax 9 Pro costs $749 in the US.", u: "https://shop.example.com/zx9" }];
let srvs = [];
afterAll(() => { for (const s of srvs) s.stop(true); S._setAiwSearch(null); S._setVis("http://ct-vision:8077"); S._setBas("http://ct-vision:8077"); });

test("a follow-up is answered from a fact only its own search has (the page's results don't hold it)", async () => {
  const sq = [];
  S._setAiwSearch(async (q) => { sq.push(q); return priced; });
  const { asks, srv } = fake((m) => (mayTool(m) ? "SEARCH: zorblax 9 pro price" : /\$749/.test(all(m)) ? "The Zorblax 9 Pro costs $749 in the US." : "The Zorblax 9 Pro costs $650."));
  srvs.push(srv);
  const p = await poll({ q: "zorblax 9 pro", r: page, f: "how much does it cost", base: "The Zorblax 9 Pro has a 6.1-inch screen." });
  expect(p).toMatchObject({ t: "The Zorblax 9 Pro costs $749 in the US.", d: 1, x: 0 });
  expect(sq.length).toBe(1);
  expect(sq[0]).toMatch(/zorblax/i);
  expect(asks.length).toBe(2);
  // the answer is written from the page's results AND the new ones
  expect(all(asks[1])).toContain("4500 mAh");
  expect(all(asks[1])).toContain("$749");
  expect(all(asks[0])).not.toContain("$749");
  expect(mayTool(asks[1])).toBe(false); // the answer's own ask offers no second search
});

test("no search when the page's results hold the answer", async () => {
  let n = 0;
  S._setAiwSearch(async () => { n++; return priced; });
  const { asks, srv } = fake(() => "The Zorblax 9 Pro has a 4500 mAh battery.");
  srvs.push(srv);
  const p = await poll({ q: "zorblax 9 pro", r: page, f: "how big is the battery", base: "" });
  expect(p.t).toBe("The Zorblax 9 Pro has a 4500 mAh battery.");
  expect(n).toBe(0);
  expect(asks.length).toBe(1);
  expect(mayTool(asks[0])).toBe(true); // it was offered the search
});

test("a page-only answer that loses every sentence in the check searches before anything is shown", async () => {
  const sq = [];
  S._setAiwSearch(async (q) => { sq.push(q); return priced; });
  const { asks, srv } = fake((m) => (/do not back an answer/.test(last(m)) ? "SEARCH: zorblax 9 pro price usa" : mayTool(m) ? "It costs $650." : /\$749/.test(all(m)) ? "It costs $749 in the US." : "It costs $650."));
  srvs.push(srv);
  const p = await poll({ q: "zorblax 9 pro", r: page, f: "what does it cost", base: "" });
  expect(p).toMatchObject({ t: "It costs $749 in the US.", d: 1, x: 0 });
  expect(sq).toEqual(["zorblax 9 pro price usa"]);
  expect(asks.length).toBe(3);
});

test("a search that fails, comes back empty or takes over the limit: the answer comes from the page, never an error or a wait", async () => {
  const reply = (m) => (mayTool(m) ? "SEARCH: zorblax 9 pro weight" : /\$749/.test(all(m)) ? "It costs $749." : "Zorblax made the 9 Pro lighter than the 8.");
  for (const [k, fn] of [["d", async () => { throw new Error("down"); }], ["e", async () => []], ["f", () => new Promise((r) => setTimeout(() => r(priced), 3000))]]) {
    S._setAiwSearch(fn, 300);
    const { asks, srv } = fake(reply);
    srvs.push(srv);
    const t0 = Date.now();
    const p = await poll({ q: "zorblax 9 pro", r: page, f: `is it lighter ${k}`, base: "" });
    expect([k, p.t, p.x]).toEqual([k, "Zorblax made the 9 Pro lighter than the 8.", 0]);
    expect(Date.now() - t0).toBeLessThan(2500);
    expect(asks.length).toBe(2);
  }
  S._setAiwSearch(null);
});

test("a searched answer that loses every sentence in the check: the page's answer, as before", async () => {
  S._setAiwSearch(async () => [{ t: "Zorblax news", s: "Zorblax shares rose.", u: "https://n.example.com/z" }]);
  const { asks, srv } = fake((m) => (mayTool(m) ? "SEARCH: zorblax 9 pro weight grams" : /new web search/.test(all(m)) ? "It weighs 187 g." : "Zorblax made the 9 Pro lighter than the 8."));
  srvs.push(srv);
  const p = await poll({ q: "zorblax 9 pro", r: page, f: "how heavy is it", base: "" });
  expect(p).toMatchObject({ t: "Zorblax made the 9 Pro lighter than the 8.", d: 1, x: 0 });
  expect(asks.length).toBe(3);
  expect(all(asks[2])).not.toContain("Zorblax shares rose");
});

test("the facts box's follow-up may search too: the card, the results and the new ones together", async () => {
  S._setAiwSearch(async () => priced);
  const { asks, srv } = fake((m) => (mayTool(m) ? "SEARCH: zorblax 9 pro price" : /\$749/.test(all(m)) ? "The Zorblax 9 Pro costs $749." : "It costs $650."));
  srvs.push(srv);
  const c = { name: "Zorblax 9 Pro", what: "phone", facts: [{ k: "Screen", v: "6.1 inch" }] };
  const p = await poll({ q: "zorblax 9 pro", r: page, c, f: "price?" });
  expect(p.t).toBe("The Zorblax 9 Pro costs $749.");
  expect(all(asks[1])).toContain("Card: Zorblax 9 Pro");
});

test("a nickname he typed stays in the written search as typed", () => {
  const rs = [{ t: "The iPhone 2X explained", s: "iPhone 2X is the nickname for Apple's foldable iPhone.", u: "https://c.example.com/f" }, { t: "2x zoom on iPhone", s: "Use the iPhone 2x lens.", u: "https://d.example.com/z" }];
  const a = S.aiwSq("iphone 2x", "when is it expected to launch", rs, "iPhone 17 Pro foldable launch date");
  expect(a.split(" ").slice(0, 2).join(" ")).toBe("iphone 2x");
  expect(a).toContain("launch date");
  // the written words that stood in for it go with it
  expect(S.aiwSq("iphone 2x", "when is it expected to launch", rs, "iPhone 18 Pro launch date")).toBe("iphone 2x launch date");
  // one with digits stays even when the written search left it out entirely
  expect(S.aiwSq("glimmer ps9 portable", "when does it come out", [], "PlayStation handheld release")).toMatch(/^ps9 /);
  // a name in the question as he wrote it
  expect(S.aiwSq("zorblax 9 pro", "is it better than the Quibble Max", [], "zorblax 9 pro vs quibble")).toContain("Quibble Max");
  // a name the written search doesn't touch (another thing he asked about) is not forced in
  expect(S.aiwSq("Tailscale vs ZeroTier", "what is headscale", [{ t: "Tailscale", s: "Tailscale and ZeroTier compared.", u: "https://e.example.com" }], "headscale")).toBe("headscale");
});

test("the page search's minus words and site: limits stay in force", () => {
  const a = S.aiwSq("python pdf library -pypdf site:example.org", "which one is fastest", [], "pypdf vs pdfplumber speed");
  expect(a.split(" ")).not.toContain("pypdf");
  expect(a).toContain("-pypdf");
  expect(a).toContain("site:example.org");
  expect(a).toContain("pdfplumber speed");
});

test("the searches it runs start no AI answer of their own and are held to 3", async () => {
  expect(S.aiwCalls("SEARCH: a b\nSEARCH: \"c d\"\nsearch: e\nSEARCH: f\nSEARCH: a b")).toEqual(["a b", "c d", "e"]);
  expect(S.aiwCalls("The answer is 4.")).toEqual([]);
  S.AIW_TQ.set("zorblax t307 hook", Date.now() + 60000);
  expect(S.aiwToolQ("Zorblax t307 hook")).toBe(true);
  expect(S.aiwToolQ("zorblax t307 other")).toBe(false);
});
