// Task 171: excluded words and code-like words count as typed (RESEARCH.md exam rows 'exact words', 'code symbols',
// 'left out words'). FAILS before task 171: "-bluetooth" was a wanted word, "F#" left no word, "AR05CA-LF" lost "-LF",
// and no result naming an excluded word ever left.
import { test, expect } from "bun:test";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");
const C = await import("../files/core.js");
const { REPLAY, hits, fresh } = await import("./replay.js");

const R = (url, title, snippet = "") => ({ url, title, snippet, score: 10, ctPos: {} });
// exam rows 23-27: search | must show | must not show, with made-up results naming each
const LEFT = [
  ["headphones -bluetooth", "headphones", "bluetooth"],
  ["python pdf library -pypdf", "pdf", "pypdf"],
  ["hourglass brunette -Kardashian", "hourglass", "kardashian"],
  ["Oracle APEX -salesforce", "apex", "salesforce"],
  ["jaguar -car -cars", "jaguar", "car"],
];
const rowsFor = (show, not) => [
  R(`https://a.example/${show}`, `Best ${not} ${show} 2026`, `Our ${show} picks`),
  R(`https://b.example/${show}`, `${show} guide`, `All about ${show}`),
  R(`https://${not}.example/x`, `${show} review`, "a page"),
  R(`https://c.example/${show}-2`, `${show} deals`, `cheap ${show}, ${not}s too`),
  R(`https://d.example/${show}-3`, `${show} forum`, `talk about ${show}`),
];

test("left out words: never a search word, and every result naming one leaves (exam rows 23-27: shown 0)", () => {
  for (const [q, show, not] of LEFT) {
    expect(C.relWords(q)).not.toContain(not);
    expect(C.relWords(q)).toContain(show);
    const r = { results: rowsFor(show, not) };
    S.minusDrop(r, q);
    expect([q, r.results.filter((x) => C.minusOf(q).length && `${x.url} ${x.title} ${x.snippet}`.toLowerCase().includes(not)).length]).toEqual([q, 0]);
    expect(r.results.length).toBe(2);
  }
  // the proven case: a "Best Bluetooth headphones" page no longer matches "headphones -bluetooth" through bluetooth
  expect(C.relWords("headphones -bluetooth")).toEqual(["headphones"]);
  // a phrase, word for word; -car drops "cars" but not "cartoon"
  expect(C.minusOf('python -"pdf library"')).toEqual([["pdf", "library"]]);
  expect(C.minusHit(C.minusOf('python -"pdf library"'), "best python pdf library")).toBe(true);
  expect(C.minusHit(C.minusOf('python -"pdf library"'), "python library for pdf")).toBe(false);
  expect(C.minusHit(C.minusOf("jaguar -car"), "Jaguar cartoon")).toBe(false);
  // nothing would be left: all stay
  const all = { results: [R("https://x.example/1", "bluetooth headphones"), R("https://x.example/2", "headphones with bluetooth")] };
  expect(S.minusDrop(all, "headphones -bluetooth")).toBe(0);
  expect(all.results.length).toBe(2);
});

test("a hyphen inside code is not a minus; code-like words stay whole", () => {
  expect(C.minusOf("-webkit-overflow-scrolling")).toEqual([]);
  expect(C.minusOf("git rebase --onto example")).toEqual([]);
  expect(C.minusOf("-bluetooth")).toEqual([]); // nothing but a minus: it is the search
  expect(C.relWords("-webkit-overflow-scrolling")).toEqual(["webkit", "overflow", "scrolling"]);
  expect(C.relWords("git rebase --onto example")).toContain("onto");
  expect(C.relWords("F# pattern matching")).toEqual(["f#", "pattern", "matching"]);
  expect(C.relWords("C++ std::span vs string_view")).toContain("c++");
  expect(C.relWords("c# record vs class")).toContain("c#");
  expect(C.relWords(".NET 9 breaking changes")).toContain(".net");
  expect(C.relWords("AR05CA-LF datasheet")).toContain("ar05ca-lf");
  expect(C.relWords("RFC 9110 section 15.5")).toContain("15.5");
  // F# is a word of its own: a page on F (the letter) or on C# shares none of it
  expect(C.matchShare(["f#"], "Pattern matching - F# | Microsoft Learn")).toBe(1);
  expect(C.matchShare(["f#"], "C# pattern matching")).toBe(0);
  // a page naming only the part number's base still shares it
  expect(C.matchShare(["ar05ca-lf"], "AR05CA datasheet pdf")).toBe(1);
  expect(C.matchShare(C.relWords("WH-1000XM5 replacement ear pads"), "Sony 1000XM5 ear pads replacement")).toBeGreaterThan(0.5);
});

test("the results hook drops them on every tab", async () => {
  const v = { results: [R("https://www.youtube.com/watch?v=AAAAAAAAAAA", "wired headphones review"), R("https://www.youtube.com/watch?v=BBBBBBBBBBB", "bluetooth headphones review")], engineTimings: [] };
  await globalThis.__ctResults(v, "headphones -bluetooth", { searchType: "videos", type: "videos", page: 1 }, async () => ({ results: [] }));
  expect(v.results.map((x) => x.url)).toEqual(["https://www.youtube.com/watch?v=AAAAAAAAAAA"]);
}, 20000);

test("replay rows unchanged by the drop (none has a minus)", () => {
  for (const row of REPLAY) { const r = fresh(row); expect(S.minusDrop(r, row.q)).toBe(0); S.googleLead(r, row.q); expect([row.id, hits(row, r.results)]).toEqual([row.id, true]); }
});

test("the server reads a minus the same way as core", () => {
  for (const q of ["headphones -bluetooth", 'python -"pdf library"', "jaguar -car -cars", "-webkit-overflow-scrolling", "git rebase --onto example", "-bluetooth", "F# pattern matching"]) expect([q, S.minusTerms(q)]).toEqual([q, C.minusOf(q)]);
});
