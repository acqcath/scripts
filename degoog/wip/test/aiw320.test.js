// Task 320 (found by task 309's live run on the 35B): (1) "why is the Lumo 4 more expensive than the Lumo 3" showed
// "(1.2 kg vs. 12 hours)": the answer was cut into sentences at every "vs. ", a middle piece was dropped and the two kept
// around it joined into a wrong pair. (2) "is the Kelso K9 waterproof" ended with no answer though a result says "It is not
// waterproof but splash resistant": the result's title "Kelso K9 review" (no "not") read as the opposite of the negated
// sentence. (3) a comparison's difference ("$300 more", "15 g lighter") is in no result and was dropped as made up.
import { test, expect, afterEach } from "bun:test";
const S = await import("../files/index.js");

const R = (t, s, u) => ({ t, s, u });
const LUMO = { q: "lumo 3 vs lumo 4", r: [R("Lumo 3 laptop", "The Lumo 3 costs $999, weighs 1.3 kg and lasts 12 hours on battery.", "https://a.example.com/l3"), R("Lumo 4 laptop review", "The Lumo 4 costs $1,299 and weighs 1.2 kg; battery life is 15 hours. The higher price comes from its OLED screen.", "https://b.example.com/l4")] };
const K9 = { q: "vantor e3 vs kelso k9 e-bike", r: [R("Vantor E3 e-bike test", "The Vantor E3 has a range of up to 80 km and a top speed of 25 km/h. It costs €2,499.", "https://a.example.com/e3"), R("Kelso K9 review", "Kelso's K9 commuter e-bike gets 110 km of range from its 720 Wh battery and is priced at €3,199. It is not waterproof but splash resistant.", "https://b.example.com/k9")] };
const ZQ = { q: "zorblax z5 vs quibble q2", r: [R("Zorblax Z5 review: light and cheap", "The Zorblax Z5 weighs 187 g and has a 6.3-inch display. Prices start at $649.", "https://a.example.com/z5"), R("Quibble Q2 hands-on", "Quibble's Q2 is a compact phone. The Quibble Q2 weighs 172 g; it sells for $799 unlocked.", "https://b.example.com/q2")] };
const hayOf = (x, f = "") => S.aiwHay(x.q, x.r, f);

// a fake Basalt that streams the same pieces for every ask (as in aiw.test.js)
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

test("task 320: a sentence is never cut at 'vs.' or before a small letter or digit", () => {
  const t = "It weighs less (1.2 kg vs. 1.3 kg) and lasts longer (15 vs. 12 hours). Next one, e.g. this. No. It is not.";
  const cuts = [];
  for (let i = 0, e; (e = S.aiwCut(t, i, true)) > i; i = e) cuts.push(t.slice(i, e).trim());
  expect(cuts).toEqual(["It weighs less (1.2 kg vs. 1.3 kg) and lasts longer (15 vs. 12 hours).", "Next one, e.g. this.", "No.", "It is not."]);
});

test("task 320: a dropped middle never joins the pieces around it into a wrong pair of numbers", async () => {
  // "Zento" is in no result: the whole sentence goes. Before, "(1.2 kg vs." and "12 hours." were kept around the dropped
  // middle and the box read "The Lumo 4 weighs less (1.2 kg vs. 12 hours."
  fakeAI(["The Lumo 4 costs $1,299 vs. $999 for the Lumo 3. ", "The Lumo 4 weighs less (1.2 kg vs. 1.3 kg for the Zento 9) and lasts ", "15 hours vs. 12 hours."]);
  const p = await poll({ q: LUMO.q, r: LUMO.r });
  expect(p.t.trim()).toBe("The Lumo 4 costs $1,299 vs. $999 for the Lumo 3.");
  expect(p.t).not.toContain("1.2 kg vs. 12");
});

test("task 320: 'not waterproof' that a result says is shown, not an empty box; the opposite stays dropped", async () => {
  const h = hayOf(K9, "is the Kelso K9 waterproof");
  expect(S.aiwWhy("The Kelso K9 is not waterproof but is splash resistant.", h)).toBe("");
  expect(S.aiwWhy("The Kelso K9 is not waterproof.", h)).toBe("");
  expect(S.aiwWhy("The Kelso K9 is waterproof.", h)).toMatch(/^neg:/);
  expect(S.aiwWhy("The Kelso K9 is not splash resistant.", h)).toMatch(/^neg:/);
  fakeAI(["The Kelso K9 is not waterproof ", "but is splash resistant."]);
  const p = await poll({ q: K9.q, r: K9.r, f: "is the Kelso K9 waterproof", base: "Here is what the results say." });
  expect([p.t, p.x]).toEqual(["The Kelso K9 is not waterproof but is splash resistant.", 0]);
});

test("task 320: a comparison's difference of two results' numbers (same unit) passes; any other number does not", () => {
  const h = hayOf(LUMO, "why is the Lumo 4 more expensive than the Lumo 3");
  expect(S.aiwWhy("The Lumo 4 costs $300 more than the Lumo 3, and the higher price comes from its OLED screen.", h)).toBe("");
  expect(S.aiwWhy("The Lumo 4 costs $200 more than the Lumo 3.", h)).toBe("n:200");
  expect(S.aiwWhy("The Lumo 4 costs 300 more than the Lumo 3.", h)).toBe("n:300"); // no unit: no difference
  expect(S.aiwWhy("The Lumo 4 costs $300.", h)).toBe("n:300"); // no comparison
  expect(S.aiwWhy("The Lumo 4 lasts 300 hours longer than the Lumo 3.", h)).toBe("n:300"); // $ numbers, not hours
  const z = hayOf(ZQ, "which is lighter, the Zorblax Z5 or the Quibble Q2?");
  expect(S.aiwWhy("It weighs 172 g, while the Zorblax Z5 weighs 187 g, making the Q2 about 15 g lighter.", z)).toBe("");
  expect(S.aiwWhy("The Q2 is about 25 g lighter than the Zorblax Z5.", z)).toBe("n:25");
});

// task 323: a right comparison ("lighter at 1.2 kg compared to 1.3 kg, and ... 15 hours versus 12 hours") and a difference in
// another unit word ("15 grams lighter" from "172 g") were dropped; a wrong pairing still is.
test("task 323: a right comparison across two results is kept, a wrong pairing is not", () => {
  const h = hayOf(LUMO, "lumo 4 or lumo 3");
  expect(S.aiwWhy("The Lumo 4 is lighter at 1.2 kg compared to 1.3 kg, and lasts longer at 15 hours versus 12 hours.", h)).toBe("");
  expect(S.aiwWhy("The Lumo 4 is lighter at 1.2 kg compared to 1.3 kg.", h)).toBe("");
  expect(S.aiwWhy("The Lumo 4 is lighter at 1.2 kg compared to 12 hours.", h)).not.toBe("");
  expect(S.aiwWhy("The Lumo 4 is lighter at 1.2 kg vs. 12 hours.", h)).not.toBe("");
  expect(S.aiwWhy("The Lumo 4 is lighter at 1.2 kg compared to 1.5 kg.", h)).not.toBe("");
});

test("task 323: a difference written with a long unit word ('15 grams') matches the results' 'g'", () => {
  const z = hayOf(ZQ, "which is lighter, the Zorblax Z5 or the Quibble Q2?");
  expect(S.aiwWhy("The Quibble Q2 is 15 grams lighter than the Zorblax Z5.", z)).toBe("");
  expect(S.aiwWhy("The Quibble Q2 is 25 grams lighter than the Zorblax Z5.", z)).toBe("n:25");
  expect(S.aiwWhy("The Quibble Q2 is 15 hours lighter than the Zorblax Z5.", z)).toBe("n:15");
});
