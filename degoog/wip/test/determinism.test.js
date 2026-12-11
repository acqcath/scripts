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
  expect((await S.hedge((f) => (f ? later(5, ok("b")) : later(1500, ok("a"))), 50)).results[0].url).toBe("b");
  expect(Date.now() - t0).toBeLessThan(1000); // task 130: 1500 vs 1000 not 500 vs 200: flaked when the renders ran beside it
  // quick transient failure: retried once at once
  expect((await S.hedge((f) => (f ? later(2, ok("b")) : later(2, bad)), 50)).results[0].url).toBe("b");
  // a block is not retried
  let n = 0;
  await S.hedge((f) => { n++; return later(1, { ...bad, timing: { ...bad.timing, status: "blocked" } }); }, 50);
  expect(n).toBe(1);
  // the first try fails at its timeout while the second is still out: the wait ends with the first try's answer
  t0 = Date.now();
  expect((await S.hedge((f) => (f ? later(1500, ok("b")) : later(50, bad)), 50)).timing.status).toBe("timeout");
  expect(Date.now() - t0).toBeLessThan(1000);
  // audit SB19: a transient failure at 70% while the second try is still out waits for it (first GOOD answer wins)
  t0 = Date.now();
  expect((await S.hedge((f) => (f ? later(15, ok("b")) : later(35, bad)), 50)).results[0].url).toBe("b");
  // ...but never past the engine's timeout: a second try that is still out then leaves the first try's failure
  t0 = Date.now();
  expect((await S.hedge((f) => (f ? later(1500, ok("b")) : later(35, bad)), 50)).timing.status).toBe("timeout");
  expect(Date.now() - t0).toBeLessThan(1000);
  // a fast good answer is returned as is, one ask only
  n = 0;
  expect((await S.hedge((f) => { n++; return later(1, ok("a")); }, 50)).results[0].url).toBe("a");
  expect(n).toBe(1);
});

test("card bundle: whichever part answers first, the page ends with the same card (results copy or its own /kp ask)", async () => {
  const later = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));
  const v = { title: "Zorbel", alts: [{ id: "Q1" }, { id: "Q2" }] }, rc = { title: "Zorbel (band)", alts: [1], cards: [2], ms: 3 }, ms = { Q1: 0.7, Q2: 0.3 };
  const want = JSON.stringify(S.kpMake(v, rc, ms));
  expect(JSON.parse(want).res.title).toBe("Zorbel (band)");
  expect(JSON.parse(want).ms).toEqual(ms);
  const outs = new Set();
  for (let r = 0; r < 5; r++) {
    const name = `zorbel${r}`;
    S.kpbPend(name); // __ctPre: before the engines
    const ask = S.kpBundle(name, () => Promise.resolve({ title: "plain" })); // the page's /kp ask, before the results
    const t = () => Math.random() * 20;
    const p = Promise.all([later(t(), v), later(t(), rc), later(t(), ms)]).then(([a, b, c]) => S.kpMake(a, b, c));
    S.kpbPut([name], p); // ctResults
    outs.add(JSON.stringify(await ask));
    outs.add(JSON.stringify(await S.kpBundle(name, () => Promise.resolve({ title: "plain" })))); // a later ask
  }
  expect([...outs]).toEqual([want]);
  // no search made a bundle: the plain card
  expect(await S.kpBundle("never-searched-name", () => Promise.resolve({ title: "plain" }))).toEqual({ title: "plain" });
});

test("meanings' shares: a function of the meanings + results (no first-answer freeze); other tabs use the Web tab's", async () => {
  const v = { alts: [{ id: "Q1", label: "Vexa", desc: "band" }, { id: "Q2", label: "Vexa", desc: "town" }] };
  const rsA = [{ url: "https://a.example/", title: "Vexa band tour", snippet: "x" }, { url: "https://b.example/", title: "Vexa band", snippet: "y" }];
  const rsB = [{ url: "https://c.example/", title: "Vexa town hall", snippet: "x" }, { url: "https://d.example/", title: "Vexa town", snippet: "y" }];
  // stand-in scorer: share of titles naming each meaning, answering after a random delay
  const score = (kp, rs) => new Promise((r) => setTimeout(() => r(Object.fromEntries(kp.alts.map((a) => [a.id, rs.filter((x) => x.title.includes(a.desc)).length / rs.length]))), Math.random() * 10));
  const outs = new Set();
  for (let r = 0; r < 5; r++) outs.add(JSON.stringify(await S.meanFor("vexa-t69", v, r % 2 ? rsB : rsA, true, score)));
  expect([...outs].sort()).toEqual([JSON.stringify({ Q1: 0, Q2: 1 }), JSON.stringify({ Q1: 1, Q2: 0 })]); // follows the results
  expect(await S.meanFor("vexa-t69", v, rsA, true, score)).toEqual({ Q1: 1, Q2: 0 });
  expect(await S.meanFor("vexa-t69", v, rsB, false, score)).toEqual({ Q1: 1, Q2: 0 }); // Images: the Web tab's shares
  expect(await S.meanFor("vexa-other", v, rsB, false, score)).toEqual({ Q1: 0, Q2: 1 }); // no Web shares yet: its own
});

test("product bundle: the page's own /product ask gets the results hook's run, whichever was quicker", async () => {
  const want = { v: null, src: { name: "zorbel/zorbel" }, ld: null };
  const outs = new Set();
  for (let r = 0; r < 5; r++) {
    const q = `Zorbel Kit ${r}`;
    S.prbPut(q, new Promise((res) => setTimeout(() => res(want), Math.random() * 20))); // prodWith's run
    outs.add(JSON.stringify(await S.prodBundle(q.toLowerCase(), () => Promise.resolve({ v: "own top 6" }))));
  }
  expect([...outs]).toEqual([JSON.stringify(want)]);
  expect(await S.prodBundle("never-searched-prod", () => Promise.resolve({ v: "plain" }))).toEqual({ v: "plain" });
});

// Task 69 slice 5: the WHOLE results hook (__ctResults: meant swap, drops, Google lead, reranker, card bundle, product,
// publisher names, widen, video channels) on the 30 recorded searches x 5 runs. Every side service (reranker, card
// lookups, result pages) answers the same content each run but with its own random latency (inside the waits), so a
// difference can only come from arrival order. Compared: everything the page draws from (results + their marks and the
// side data), never the timings.
test("determinism: the whole results hook gives the same results + side data on every run, whatever answers first", async () => {
  const fs = await import("fs"), os = await import("os"), path = await import("path");
  process.env.CT_NO_TIMERS = "1";
  const real = globalThis.fetch;
  const h = (s) => { let x = 0; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };
  const fake = async (url, o) => {
    const u = String(url);
    await new Promise((r) => setTimeout(r, Math.random() * 25)); // this ask's own timing: different every run
    if (u.includes("/rank")) { const b = JSON.parse(o.body); return Response.json({ s: b.docs.map((d) => (h(b.q + d) % 1000) / 1000), ms: 5 }); }
    if (u.includes("wikidata.org")) return Response.json({ search: [] });
    return new Response("", { status: 404 });
  };
  globalThis.fetch = fake;
  try {
    S._setVis("http://ct-vision:8077");
    S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-det-")), fetch: fake });
    const drop = new Set(["ctT", "engineTimings"]);
    // key order is when a field was set (the hook, or the page's own /fix ask after it), never what the page reads: sorted
    const view = (r) => JSON.stringify(r, (k, v) => (drop.has(k) ? undefined : v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
    const diffs = [];
    for (const s of recorded) {
      const pages = [];
      for (let r = 0; r < 5; r++) {
        const runs = ENGINES.map((e) => ({ results: s.answers[e].map((x) => ({ ...x })), timing: { name: e, time: 5, resultCount: 10, status: "ok" } }));
        const params = { type: "web", page: 1 };
        globalThis.__ctPre(s.q, params); // degoog's search route: before the engines are asked
        const result = { results: merge(runs), engineTimings: runs.map((x) => x.timing) };
        await globalThis.__ctResults(result, s.q, params, async () => ({ results: [] }));
        // the page's own asks for what missed the results (same cached runs): the typo answer (/fix -> check(q))
        if (!result.ctFix && !result.ctMeant) await S.fixWith(result, s.q, params, Date.now() + 60000);
        pages.push(view(result));
      }
      if (new Set(pages).size !== 1) { diffs.push(s.q); if (process.env.DET_DBG) { const ks = (p) => Object.keys(JSON.parse(p)).join(); const a = pages[0]; for (const b of pages.slice(1)) if (a !== b) { let n = 0; while (a[n] === b[n]) n++; process.stderr.write(`DIFF ${s.q} keys ${ks(a) === ks(b)} at ${n}: ${a.slice(Math.max(0, n - 200), n + 300)}\n  VS ${b.slice(Math.max(0, n - 200), n + 300)}\n`); } } }
    }
    expect(diffs).toEqual([]);
  } finally { globalThis.fetch = real; }
}, 60000);

test("hedge: its counters survive a restart (task 93: kept in memory only, every install zeroed them before n 150)", async () => {
  await S.hedge(() => Promise.resolve({ results: [], timing: { name: "E", time: 1, resultCount: 0, status: "ok" } }), 50);
  const j = JSON.parse(JSON.stringify(S.ctrSnap()));
  expect(j.spd.hedge.n).toBeGreaterThan(0);
  j.spd.hedge = { n: 160, hedged: 7, retried: 3, saved: 4 };
  S.ctrApply(j);
  expect(S.hedgeStatus()).toBe("7+3/160 saved 4");
  await S.hedge(() => Promise.resolve({ results: [], timing: { name: "E", time: 1, resultCount: 0, status: "ok" } }), 50);
  expect(S.hedgeStatus()).toBe("7+3/161 saved 4");
});
