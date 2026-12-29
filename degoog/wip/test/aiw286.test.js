// Tasks 280/286: the box's sentence check (aiwWhy) was written for a small model. Asked the 122 recorded exam searches,
// the 35B ended 8 boxes empty on v525's check and lost 163 of 484 sentences; of 40 dropped ones about 36 were right. Now
// 2 end empty (a guess at "i luv argu", an unbacked "no evidence" claim) and 111 drop, 34 of 40 of them right. The
// fixture holds the 35B's own sentences with the results it was given (aiw286.json): `right` were dropped by v525's
// check and are right (a negation no result contradicts, quotes paired wrongly, a hyphenated name, a list of picks from
// several results, a rounded number); `wrong` are wrong or unbacked and must stay dropped. A box whose every sentence is
// dropped says so in one line (g 3) and is kept: the same words never ask again for the same dropped text.
import { test, expect } from "bun:test";
import fs from "node:fs";
const S = await import("../files/index.js");
const F = JSON.parse(fs.readFileSync(new URL("./aiw286.json", import.meta.url), "utf8"));
const hayOf = (x) => S.aiwHay(x.q, S.aiwSplit(x.q, x.rs).rs);

test("the 35B's right sentences that v525 dropped now pass", () => {
  expect(F.right.length).toBeGreaterThanOrEqual(6);
  for (const x of F.right) expect([x.why, x.s, S.aiwWhy(x.s, hayOf(x))]).toEqual([x.why, x.s, ""]);
});

test("its wrong or unbacked sentences are still dropped", () => {
  expect(F.wrong.length).toBeGreaterThanOrEqual(3);
  for (const x of F.wrong) expect(S.aiwWhy(x.s, hayOf(x))).not.toBe("");
});

test("quotes are paired in order: the text between two quoted words is no title", () => {
  const hay = S.aiwHay("definately vs definitely", [{ t: "Definitely or definately", s: "Definitely comes from finite. The word definite has no letter a.", u: "https://a.example.com/x" }]);
  expect(S.aiwWhy('The word has no "a" at all; it shares the root "finite" with "definite."', hay)).toBe("");
  expect(S.aiwWhy('It is spelled like the article "Ten Spelling Tricks You Need".', hay)).toMatch(/^t:/);
});

test("a hedged round number stands for the result's exact one; unhedged, off by a step, or a year it does not", () => {
  const hay = S.aiwHay("population of pittsburgh", [
    { t: "Pittsburgh population", s: "308,597 people live in Pittsburgh. The Pittsburgh MSA had a total population of 2,421,992. It was founded in 1758.", u: "https://a.example.com/p" },
  ]);
  expect(S.aiwWhy("Pittsburgh has around 308,000 residents.", hay)).toBe("");
  expect(S.aiwWhy("The Pittsburgh MSA has about 2.42 million residents.", hay)).toBe("");
  expect(S.aiwWhy("Pittsburgh has 308,000 residents.", hay)).toMatch(/^n:/);
  expect(S.aiwWhy("Pittsburgh has around 312,000 residents.", hay)).toMatch(/^n:/);
  expect(S.aiwWhy("The Pittsburgh MSA has about 2.5 million residents.", hay)).toMatch(/^n:/);
  expect(S.aiwWhy("Pittsburgh was founded around 1700.", hay)).toMatch(/^n:/);
});

const sse = (o) => `data: ${JSON.stringify(o)}\n\n`;
test("every sentence dropped = one line that the results don't back an answer (g 3), no new ask for the same words", async () => {
  let asks = 0;
  const srv = Bun.serve({ port: 0, fetch(req) {
    if (new URL(req.url).pathname === "/health") return Response.json({ loaded: true });
    asks++;
    return new Response(sse({ choices: [{ delta: { content: "It was designed by Leon Moisseiff in 1931." } }] }) + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } });
  } });
  S._setBas(`http://127.0.0.1:${srv.port}`, "k");
  const b = { q: "who designed the golden gate bridge t286", r: [{ t: "Golden Gate Bridge", s: "The bridge opened in 1937.", u: "https://a.example.com/g" }] };
  const poll = async () => { let p = await S.aiwPoll({ ...b, n: 0 }); while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length }); return p; };
  S._setAiwSearch(async () => []); // task 321: the first answer may search once before the line (here: nothing found)
  expect(await poll()).toMatchObject({ t: "", d: 1, x: 1, g: 3 });
  const n = asks;
  expect(await poll()).toMatchObject({ t: "", d: 1, x: 1, g: 3 });
  expect(asks).toBe(n);
  expect(n).toBeLessThanOrEqual(2);
  S._setAiwSearch(null);
  srv.stop(true);
  const page = fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8");
  expect(page).toContain("The results don't back an answer.");
});
