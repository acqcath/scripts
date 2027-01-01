// v276 (task 73, Alex 2026-12-10 "i need the best of the best"): autocorrect beyond one keyboard slip. Each check
// fails on v275 (positive control): sound-spelled words, runs of words typed without spaces, real words in the
// wrong place, and words kept with "Search instead" never changed by any opinion.
import { test, expect } from "bun:test";
import { _typoSet, _localFix, realWord, meantFrom } from "../files/index.js";

const W = {
  the: 5e9, news: 3e8, is: 4e9, a: 9e9, of: 8e9, to: 8e9, here: 6e8, there: 1e9, their: 1e9, problem: 2e8,
  golden: 2e6, gate: 1e6, bridge: 2e6, gold: 5e6, en: 2e5, psychology: 2.4e7, biology: 3e7, virology: 5e5, degree: 5e7,
  phonetic: 776290, fanatic: 9e5, genetic: 5e6, kinetic: 2e6, alphabet: 5e6, iphone: 50988, phone: 5e7, ne: 3e5,
  lose: 1e8, loose: 3e7, weight: 1e8, fast: 1e8, from: 3e9, form: 2e8, buy: 2e8, by: 4e9, where: 5e8, shoes: 3e7,
  peace: 5e7, piece: 6e7, mind: 1e8, fields: 4e7, how: 1e9,
};
const P = {
  "golden gate": 3e5, "gate bridge": 2e5, "there is": 7e9, "their is": 1.4e7, "lose weight": 1.2e8, "loose weight": 8.3e6,
  "from here": 1.75e8, "form here": 1.2e7, "here to": 2e8, "to there": 3e7, "to their": 9e8, "to buy": 2e9, "to by": 1.6e8,
  "where to": 3e8, "peace of": 1.17e8, "piece of": 9.4e8, "of mind": 3e8, "form fields": 1.2e7, "is a": 5e9, "a problem": 2e8,
  "weight fast": 1e6, "psychology degree": 1e6, "biology degree": 1e6, "phonetic alphabet": 1e6,
};

test("typo: sound-spelled words get their sound-alike as a candidate and are never fixed to a closer-in-letters word", () => {
  _typoSet(W, P);
  const s = _localFix("sikology degree");
  expect(s.fix).toBe(null); // v275 fixed it to "biology degree" before searching
  expect(s.words.find((x) => x.w === "sikology").c).toContain("psychology");
  expect(_localFix("fonetic alphabet").words.find((x) => x.w === "fonetic").c).toContain("phonetic");
  _typoSet(null);
});

test("typo: words run together split into several words; a split word whose first half is no word is joined", () => {
  _typoSet(W, P);
  expect(_localFix("goldengatebridge").fix).toBe("golden gate bridge");
  expect(_localFix("ipho ne 15").fix).toBe("iphone 15");
  expect(_localFix("gold en gate").fix).toBe("golden gate"); // unchanged behaviour
  _typoSet(null);
});

test("typo: real words in the wrong place are scored over the whole search; right ones stay", () => {
  _typoSet(W, P);
  expect(realWord("their is a problem").to).toBe("there is a problem");
  expect(realWord("loose weight fast").to).toBe("lose weight fast");
  expect(realWord("where to by shoes").to).toBe("where to buy shoes");
  expect(realWord("form here to there").to).toBe("from here to there"); // not "...to their" (can't end a search)
  expect(realWord("peace of mind")).toBe(null); // reads only 8x better as "piece of": not enough
  expect(realWord("form fields")).toBe(null);
  expect(realWord("there is a problem")).toBe(null);
  _typoSet(null);
});

test("typo: a word kept with Search instead is never swapped by the real-word check or the results check", () => {
  _typoSet(W, P, ["loose", "blorpie"]);
  expect(realWord("loose weight fast")).toBe(null);
  const R = (t, s, u) => ({ title: t, snippet: s, url: u });
  const mon = Array.from({ length: 8 }, (_, i) => R(`Blorpey ${i}`, "blorpey facts", `https://m${i}.example`));
  expect(meantFrom("blorpie", mon, () => false)).toBe(null);
  _typoSet(null);
  expect(meantFrom("blorpie", mon, () => false)).toBe("blorpey");
});

test("typo: two-letters-off words are found in a full-size dictionary within the time box (audit P3/SA10)", () => {
  // v369 expanded every edit's edits (~230k strings) and hit the 250 ms box on a 9-letter word: "restraunt" got no candidate
  const big = { restaurant: 1e7, definitely: 1e7 };
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 80000; i++) { let s = ""; for (let j = 3 + Math.floor(rnd() * 9); j > 0; j--) s += "abcdefghijklmnopqrstuvwxyz"[Math.floor(rnd() * 26)]; big[s] = Math.floor(rnd() * 1e6); }
  _typoSet(big, {});
  _localFix("warmup");
  const t = performance.now();
  expect(_localFix("restraunt").words.find((x) => x.w === "restraunt").c).toContain("restaurant");
  expect(_localFix("definatly").fix).toBe("definitely");
  expect(performance.now() - t).toBeLessThan(200);
  _typoSet(null);
});

// Task 149 (Alex 2026-12-19, autocorrect rethink option 1): a typed search is replaced before searching only on a
// strong signal (the suggestion engines agree, or after searching: almost no results); else "Did you mean" only
test("typo task 149: a fix replaces the search only when the engines back it or the typed search found almost nothing", async () => {
  const S = await import("../files/index.js");
  _typoSet(W, P);
  const sug = {};
  S._typoSug((q) => sug[q] || []);
  try {
    // word-list fix the engines know as a search: still fixed before searching ('teh news')
    sug["the news"] = ["the news today", "the news"];
    expect(await S._typoCheck("teh news")).toMatchObject({ fix: "the news", via: "local" });
    // the engines' own suggestion is the fix: fixed
    S._typoSug((q) => sug[q] || []);
    sug["teh news"] = ["the news", "the news today"];
    expect((await S._typoCheck("teh news")).fix).toBe("the news");
    // a word-list fix the engines don't back: searched as typed, offered only
    delete sug["teh news"]; delete sug["the news"];
    S._typoSug((q) => sug[q] || []);
    const r = await S._typoCheck("teh news");
    expect(r.fix).toBe(null);
    expect(r.dym).toBe("the news");
    // a search the engines know as typed (a brand) is never rewritten
    sug["fonetic alphabet"] = ["fonetic alphabet shop"];
    expect(await S._typoCheck("fonetic alphabet")).toMatchObject({ fix: null });
    // after searching: the typed search found (almost) nothing -> searched as meant
    const asked = [];
    const hs = async (p) => { asked.push(p.query); return { results: Array.from({ length: 6 }, (_, i) => ({ title: `News ${i}`, snippet: "", url: `https://n${i}.example` })) }; };
    const few = { results: [] };
    await S.meantSwap(few, "teh news", { type: "web" }, hs);
    expect(asked).toEqual(["the news"]);
    expect(few.ctMeant).toEqual({ q: "teh news", to: "the news" });
    expect(few.results.length).toBe(6);
    // plenty of results for the typed search: it stays as typed ("Did you mean" only)
    S._typoSug((q) => sug[q] || []);
    asked.length = 0;
    const many = { results: Array.from({ length: 8 }, (_, i) => ({ title: `Teh ${i}`, snippet: "teh", url: `https://t${i}.example` })) };
    await S.meantSwap(many, "teh news", { type: "web" }, hs);
    expect(asked).toEqual([]);
    expect(many.ctMeant).toBe(undefined);
  } finally { S._typoSug(null); _typoSet(null); }
});

// Task 319: the interceptor never holds the engines for the typo check; a sure fix is searched once the check is done
test("typo task 319: the engines start without waiting for the typo check, a typo is still corrected", async () => {
  const S = await import("../files/index.js");
  _typoSet(W, P);
  S._typoSug((q) => new Promise((ok) => setTimeout(() => ok(q === "teh news" ? ["the news", "the news today"] : []), 300)));
  try {
    const t = performance.now();
    const r = await S.interceptor.intercept("teh news", {});
    expect(r.query).toBe("teh news"); // searched as typed, at once
    expect(performance.now() - t).toBeLessThan(100);
    const asked = [];
    const res = { results: Array.from({ length: 8 }, (_, i) => ({ title: `teh news ${i}`, snippet: "", url: `https://p${i}.example/` })) };
    await S.meantSwap(res, "teh news", { type: "web" }, async (a) => { asked.push(a.query); return { results: Array.from({ length: 8 }, (_, i) => ({ title: `the news ${i}`, snippet: "", url: `https://q${i}.example/` })) }; });
    expect(asked).toEqual(["the news"]);
    expect(res.ctMeant).toEqual({ q: "teh news", to: "the news" });
    expect(res.results[0].url).toBe("https://q0.example/");
    // the next look has the fix in hand and is corrected before searching
    expect((await S.interceptor.intercept("teh news", {})).query).toBe("the news");
  } finally { S._typoSug(null); _typoSet(null); }
});

// Task 375: a search the typo check rewrote gets the suggestions of the rewritten words (the pills' next searches),
// with one added request, and the results never wait for it. Real lookup path (fetch stubbed), no mock: the list
// must really have been asked for, as the cache is all nextOf reads.
test("task 375: a rewritten search gets pills for the rewritten words, without delaying the results", async () => {
  const S = await import("../files/index.js");
  _typoSet(W, P);
  S._typoSug(null);
  const real = globalThis.fetch, asked = [];
  let lag = 0;
  const sug = { "teh news": ["the news", "the news today"], "the news": ["the news today", "the news live", "the news app"] };
  globalThis.fetch = async (url) => {
    const q = new URL(String(url)).searchParams.get("query") || "";
    asked.push(q);
    if (q === "the news" && lag) await new Promise((ok) => setTimeout(ok, lag));
    return new Response(JSON.stringify([q, sug[q] || []]), { status: 200 });
  };
  try {
    const r = { results: [] };
    await S.fixWith(r, "teh news", { type: "web" });
    expect(r.ctFix.j.fix).toBe("the news");
    expect(r.ctFix.j.nx).toEqual(["the news today", "the news live", "the news app"]);
    expect(asked.filter((x) => x === "the news").length).toBe(1); // the one added request
    // a slow lookup for the rewritten words: the results go out at the wait limit, not after it
    lag = 1500;
    S._typoSug(null);
    const r2 = { results: [] }, t = Date.now();
    await S.fixWith(r2, "teh news", { type: "web" });
    const ms = Date.now() - t;
    console.log("task 375 added wait ms", ms);
    expect(ms).toBeLessThan(600);
    expect(r2.ctFix.j.fix).toBe("the news");
    expect(r2.ctFix.j.nx).toEqual([]);
  } finally { globalThis.fetch = real; S._typoSug(null); _typoSet(null); }
});
