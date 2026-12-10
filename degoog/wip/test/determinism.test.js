// Task 69 (Alex 2026-12-10): same input -> same page. 30 synthetic searches x 5 runs on recorded (generated) engine
// answers, each run with its own engine timing and transient first-try failures; every run must give the same page.
// Made-up words and sites only (never real searches). The server's output is the same for phone and PC (the page's
// layout per width is the headless check's job: cls 0, reload + resize).
import { test, expect } from "bun:test";
const S = await import("../files/index.js");

const ENGINES = ["Startpage", "Bing", "DuckDuckGo", "Brave"]; // degoog's config order
const words = ["zorbel", "quillmart", "plinth", "vexa", "morrow", "tandle", "brisk", "oolong", "carrow", "fennick"];
// 30 searches, each engine's recorded answer = 10 results from a shared pool (fixed by the search's own seed)
const recorded = Array.from({ length: 30 }, (_, k) => {
  const rnd = S.seedRnd(`rec|${k}`), q = `${words[k % 10]} ${words[(k * 3 + 1) % 10]}${k >= 10 ? " how" : ""}`;
  const pool = Array.from({ length: 18 }, (_, i) => `https://${words[i % 10]}${k}.example/${i}`);
  const answers = {};
  for (const e of ENGINES) {
    const xs = [...pool].sort(() => rnd() - 0.5).slice(0, 10);
    answers[e] = xs.map((url, i) => ({ url, title: `${q} ${url.slice(8, 20)} ${e[0]}`, snippet: `${e}: ${"x".repeat(i + (e.length % 3))}`, source: e }));
  }
  return { q, answers };
});
// degoog's merge (server/search/scoring.ts) with the clean-titles patch (ctPos, ctBase), engines in config order
const merge = (runs) => {
  const m = new Map();
  for (const { results } of runs) results.forEach((r, i) => {
    const ps = Math.max(10 - i, 1), ex = m.get(r.url);
    if (ex) { ex.score += ps + 5; ex.sources.push(r.source); if (r.snippet.length > ex.snippet.length) ex.snippet = r.snippet; if (!(r.source in ex.ctPos)) ex.ctPos[r.source] = i; }
    else m.set(r.url, { ...r, score: ps, sources: [r.source], ctPos: { [r.source]: i } });
  });
  const xs = [...m.values()];
  for (const x of xs) x.ctBase = x.score;
  return xs.sort((a, b) => Number(!!b.visual) - Number(!!a.visual) || b.score - a.score);
};
const T = 40; // ms, each engine's timeout in this test
// One engine ask with this run's own timing: slow first tries, transient failures, a second try that answers
const engineRun = (ans, name, run) => (fresh) => new Promise((res) => {
  const slow = !fresh && run.rnd() < 0.3, fail = !fresh && !slow && run.rnd() < 0.2;
  const ms = fresh ? 1 + run.rnd() * 8 : slow ? T * 0.9 : run.rnd() * 10;
  setTimeout(() => res(fail ? { results: [], timing: { name, time: ms, resultCount: 0, status: "network" } } : { results: ans, timing: { name, time: ms, resultCount: ans.length, status: "ok" } }), ms);
});
const page = async ({ q, answers }, r) => {
  const run = { rnd: () => Math.random() }; // this run's own timing: different on every run on purpose
  const runs = await Promise.all(ENGINES.map((e) => S.hedge(engineRun(answers[e], e, run), Promise.resolve(T))));
  const result = { results: merge(runs) };
  S.googleLead(result, q);
  return result.results.map((x) => `${x.url}|${x.title}|${x.snippet}`).join("\n");
};

test("determinism: 30 synthetic searches x 5 runs give the same page every run", async () => {
  const diffs = [];
  for (const s of recorded) {
    const pages = [];
    for (let r = 0; r < 5; r++) pages.push(await page(s, r));
    if (new Set(pages).size !== 1) diffs.push(s.q);
  }
  expect(diffs).toEqual([]);
}, 30000);

test("determinism: the seeded coins are a function of their key", () => {
  const a = S.seedRnd("il|zorbel"), b = S.seedRnd("il|zorbel"), c = S.seedRnd("il|quillmart");
  const xa = Array.from({ length: 8 }, a), xb = Array.from({ length: 8 }, b), xc = Array.from({ length: 8 }, c);
  expect(xa).toEqual(xb);
  expect(xa).not.toEqual(xc);
  expect(xa.every((x) => x >= 0 && x < 1)).toBe(true);
  const A = [0, 1, 2, 3, 4, 5], B = [3, 0, 5, 1, 2, 4];
  expect(S.teamDraft(A, B, S.seedRnd("il|vexa")).out).toEqual(S.teamDraft(A, B, S.seedRnd("il|vexa")).out);
});

test("hedge: a slow first try gets a parallel second try; a bad first try ends the wait (no added latency)", async () => {
  const ok = (n) => ({ results: [{ url: n }], timing: { name: "E", time: 1, resultCount: 1, status: "ok" } });
  const bad = { results: [], timing: { name: "E", time: 1, resultCount: 0, status: "timeout" } };
  const later = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));
  // first try hangs past 60%: the second (fresh) answers
  let t0 = Date.now();
  expect((await S.hedge((f) => (f ? later(5, ok("b")) : later(500, ok("a"))), 50)).results[0].url).toBe("b");
  expect(Date.now() - t0).toBeLessThan(200);
  // quick transient failure: retried once at once
  expect((await S.hedge((f) => (f ? later(2, ok("b")) : later(2, bad)), 50)).results[0].url).toBe("b");
  // a block is not retried
  let n = 0;
  await S.hedge((f) => { n++; return later(1, { ...bad, timing: { ...bad.timing, status: "blocked" } }); }, 50);
  expect(n).toBe(1);
  // the first try fails at its timeout while the second is still out: the wait ends with the first try's answer
  t0 = Date.now();
  expect((await S.hedge((f) => (f ? later(400, ok("b")) : later(50, bad)), 50)).timing.status).toBe("timeout");
  expect(Date.now() - t0).toBeLessThan(200);
  // a fast good answer is returned as is, one ask only
  n = 0;
  expect((await S.hedge((f) => { n++; return later(1, ok("a")); }, 50)).results[0].url).toBe("a");
  expect(n).toBe(1);
});
