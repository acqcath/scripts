// Task 189: "without x", "no x", "not x" leave x out, read from the search's shape (RESEARCH.md exam rows 28-33).
// FAILS before task 189: no search in words left anything out, and a Bluetooth pair stayed on "headphones without bluetooth".
import { test, expect } from "bun:test";
import fs from "node:fs";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");
const C = await import("../files/core.js");
const { REPLAY } = await import("./replay.js");

// exam rows 28-33: search | must show | the thing left out
const ROWS = [
  ["headphones without bluetooth", "wired", ["bluetooth"]],
  ["chocolate cake no eggs no dairy", "egg-free", ["eggs", "dairy"]],
  ["laptop without touchscreen", "non-touch", ["touchscreen"]],
  ["phone without camera", "no camera", ["camera"]],
  ["pasta sauce no tomato", "no tomato", ["tomato"]],
  ["running shoes not nike", "running", ["nike"]],
];
const COUNTER = ["how to live without sugar", "no country for old men", "why does it not start", "printer not working", "sugar-free cake", "headphones -bluetooth", "no", "not nike"];

test("the shape of the search: rows 28-33 leave their thing out, the counter-examples nothing", () => {
  for (const [q, , not] of ROWS) expect([q, S.notOf(q).terms]).toEqual([q, not.map((w) => [w])]);
  expect(S.notOf("headphones without bluetooth").rest).toBe("headphones");
  for (const q of COUNTER) expect([q, S.notOf(q).terms]).toEqual([q, []]);
  // a page that says it is free of the thing still names it: the word alone proves nothing
  expect(S.notHit([["eggs"]], "Egg-free chocolate cake")).toBe(true);
  expect(S.notHit([["tomato"]], "Tomatoes pasta sauce")).toBe(true);
  expect(S.notHit([["camera"]], "Phone accessories")).toBe(false);
});

test("no other exam search or replay row reads as leaving something out", () => {
  const exam = fs.readFileSync(new URL("./fixtures/exam122.txt", import.meta.url), "utf8").split("\n").map((l) => /^(\d+)\. ([^|]+)\|/.exec(l)).filter(Boolean);
  expect(exam.length).toBeGreaterThan(100);
  for (const [, n, q] of exam) if (Number(n) < 28 || Number(n) > 33) expect([q, S.notOf(q.trim()).terms]).toEqual([q, []]);
  for (const r of REPLAY) expect([r.q, S.notOf(r.q).terms]).toEqual([r.q, []]);
});

// a made-up reranker that reads what a page says about the thing: "free of / without / no / non-" it = has none
const says = (doc, w) => { const d = doc.toLowerCase(), s = w.replace(/e?s$/, ""); if (!d.includes(s)) return 0; return new RegExp(`(?:without|no|non|free of)[- ]+(?:\w+ )?${s}|${s}\w*[- ]free`).test(d) ? -1 : 1; };
const fakeRank = (calls) => async (url, o) => {
  const b = JSON.parse(o.body);
  calls.push(b.q);
  const marks = S.notOf(b.q).terms.flat(), want = marks.length ? -1 : 1;
  const words = marks.length ? marks : S.notOf(ROWS.find(([q]) => b.q.startsWith(S.notOf(q).rest))[0]).terms.flat();
  return Response.json({ s: b.docs.map((d) => { const v = words.map((w) => says(d, w)).filter(Boolean); return v.length && v.every((x) => x === want) ? 0.9 : v.length ? 0.2 : 0.5; }) });
};
const R = (h, title, snippet = "") => ({ url: `https://${h}/p`, title, snippet, score: 10, ctPos: {} });

test("rows 28-33 on made-up results: pages that have the thing fold (score -1), free-of pages and the rest stay, none removed", async () => {
  const f0 = globalThis.fetch, calls = [];
  globalThis.fetch = fakeRank(calls);
  try {
    S._setVis("http://ct-vision:8077");
    for (const [q, show, not] of ROWS) {
      const t = not[0];
      const rs = [R("a.example", `Best ${t} ${S.notOf(q).rest}`, `Our ${t} picks`), R("b.example", `${show} ${S.notOf(q).rest}`, "the right kind"),
        R("c.example", `${S.notOf(q).rest} without ${t}`, `${t}-free and good`), R("d.example", `${S.notOf(q).rest} guide`, "all about it"), R("e.example", `${S.notOf(q).rest} with ${t}`, `${t} included`)];
      const r = { results: rs };
      const n = await S.notFold(r, q);
      expect([q, r.results.length]).toEqual([q, 5]);
      expect([q, r.results.filter((x) => x.ctRel === -1).map((x) => x.url)]).toEqual([q, ["https://a.example/p", "https://e.example/p"]]);
      expect(n).toBe(2);
      expect(r.ctAi).toBe(1);
    }
    // the counter-examples: nothing asked, nothing changed
    calls.length = 0;
    for (const q of COUNTER) {
      const r = { results: [R("a.example", "sugar nike start bluetooth country", "x")] };
      expect(await S.notFold(r, q)).toBe(0);
      expect(r.results[0].ctRel).toBeUndefined();
    }
    expect(calls).toEqual([]);
    // no reranker: nothing changes
    globalThis.fetch = async () => new Response("", { status: 500 });
    const r = { results: [R("a.example", "Best bluetooth headphones")] };
    expect(await S.notFold(r, "headphones without bluetooth")).toBe(0);
    expect(r.results[0].ctRel).toBeUndefined();
  } finally { globalThis.fetch = f0; }
});
