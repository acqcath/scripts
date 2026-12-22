// v205 (NEXT task 11): probe searches + saved counters (server/16-probe.js); made-up data only
import { test, expect } from "bun:test";
import fs from "fs";
import os from "os";
import path from "path";
const S = await import("../files/index.js");

test("probe: kinds (self-check, probe while held, real)", () => {
  expect(S.probeKind("  Yamaha  DBR10 ")).toBe("self");
  expect(S.probeKind("quillmart gizmo 9")).toBe("");
  const t = Date.now();
  S.probeMark("Quillmart Gizmo 9", t);
  expect(S.probeKind("quillmart gizmo 9", t + 1000)).toBe("probe");
  expect(S.probeKind("quillmart gizmo 9", t + 11 * 60000)).toBe("");
});
test("probe: every self-check search is still in ctcheck.js", () => {
  const src = fs.readFileSync(path.join(import.meta.dir, "../files/ctcheck.js"), "utf8");
  for (const q of S.CT_SELF) expect(src.includes(q)).toBe(true);
});
test("probe: counters survive a restart; a changed meaning (tag) starts from 0", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-ctr-"));
  S._setDegoog({}, dir);
  S.ctrLoad();
  const snap = S.ctrSnap();
  snap.pb.prodP = 5; snap.pbp.base = 2;
  S.ctrWrite();
  const saved = JSON.parse(fs.readFileSync(path.join(dir, "counters.json"), "utf8"));
  expect(saved.pb.prodP).toBe(5); expect(saved.pbp.base).toBe(2);
  expect(JSON.stringify(saved)).not.toMatch(/zorblax|http/i); // counts only, never a search or address
  snap.pb.prodP = 0; snap.pbp.base = 0;
  S.ctrLoad();
  expect(S.blkStatus().pr.base).toBe("0/2");
  S.ctrApply({ tags: { pb: "v001" }, pb: { prodP: 9 } });
  expect(S.blkStatus().altP).toBe(`0/5`); // old meaning ignored
  S._blkReset();
  fs.rmSync(dir, { recursive: true, force: true });
});
// v349 (task 113): the glance/ladder/actw counters and the m54/m65 sets are gone; saved files that still carry them load fine
test("probe: an old counters.json with removed groups still loads", () => {
  S.ctrApply({ tags: { lad: "v195", actw: "v223" }, lad: { n: 7 }, actw: { i: 3 }, probe: { i: 4 }, meas: { m54: { v: "v1", n: 3, s: {} }, m65: { v: "v1", n: 1 } } });
  expect(Object.keys(S.ctrSnap())).not.toContain("lad");
  expect(Object.keys(S.probeStatus())).not.toContain("m54");
});
// NEXT task 70/75: the m75 measurement (made-up results only)
test("meas: m75 runs once, saved per search; a down search stops it and says why", async () => {
  S._probeSet({ idle: 0, gap: 0 }); S._measReset();
  let n = 0;
  const bad = async () => { n++; return { status: 500 }; };
  await S.measRun(bad);
  expect(n).toBe(1);
  expect(S.probeStatus().err).toContain("500");
  const search = async () => { n++; return { status: 200, j: { results: [] } }; };
  await S.measRun(search);
  expect(S.measStatus("m75").n).toBe(S.MEAS.m75.q.length);
  expect(S.probeStatus().err).toBeUndefined();
  const m = n;
  await S.measRun(search);
  expect(n).toBe(m);
  S._measReset();
});
// task 89: m89 rebuilds the orders with and without relLead / answerFirst from one real answer (made-up results here)
const m89R = (host, sp, rel, snippet = "", e = sp) => ({ url: `https://${host}/p`, title: host, snippet, ctPos: { startpage: sp }, ctE: e, ctRel: rel });
test("m89: the reranker's term is judged by the fixed label, not by its own score", () => {
  const up = { results: [m89R("a.example", 0, 0.1), m89R("b.example", 1, 0.1), m89R("c.example", 2, 0.1), m89R("d.example", 3, 0.99, "the default is 5432"), m89R("e.example", 4, 0.1)].reverse() };
  const w = S.measRel("default port for postgresql", up, /\b5432\b/);
  expect(w.s).toBe("wt g0.4 e0.4 r1.1 a0.4");
  expect(w.row).toContain("d.example:3:3:0.99*");
  const down = { results: [m89R("docs.x.example", 0, 0.1), m89R("b.example", 1, 0.99), m89R("c.example", 2, 0.99), m89R("d.example", 3, 0.99), m89R("e.example", 4, 0.99)] };
  expect(S.measRel("x docs", down, "@x.example").s.slice(0, 2)).toBe("lt");
  expect(S.measRel("x docs", { results: down.results.map(({ ctRel, ...r }) => r) }, "@x.example")).toBe(null);
  // a "why" search: answerFirst on its own
  const why = { results: [m89R("a.example", 0, 0.5, "sky pictures"), m89R("b.example", 1, 0.5, "blue sky quotes"), m89R("c.example", 2, 0.5, "sky news"), m89R("d.example", 3, 0.5, "the sky is blue because air scatters light")] };
  expect(S.measRel("why is the sky blue", why, /\bscatter/i).s.slice(0, 2)).toBe("tw");
});
test("m89: runs after m75, asks once more when the scores were late, posts done + changed searches under the feed's cut", async () => {
  S._probeSet({ idle: 0, gap: 0 }); S._measReset();
  const asked = {};
  await S.measRun(async (q) => {
    asked[q] = (asked[q] || 0) + 1;
    const rs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => m89R(`averagelongsitename${i}.example`, i, i === 5 ? 0.99 : 0.1, i === 5 ? "5432 206 429" : ""));
    return { status: 200, j: { results: asked[q] === 1 && q === "default port for postgresql" ? rs.map(({ ctRel, ...r }) => r) : rs } };
  });
  expect(asked["default port for postgresql"]).toBe(2);
  const st = S.probeStatus();
  expect(st.m89.st).toBe("done"); expect(st.m89.n).toBe(S.MEAS.m89.q.length); expect(st.m89.norel).toBe(0);
  expect(st.m89.rel).toBe("3/0");
  expect(st.m89r1).toContain("|");
  for (const k in st) if (/^m89/.test(k)) expect(JSON.stringify(st[k]).length).toBeLessThan(1850);
  expect(new Set(S.MEAS.m89.q.map((q) => q.slice(0, 18))).size).toBe(S.MEAS.m89.q.length);
  S._measReset();
});
// v392 (task 155): each unfinished measuring job posts done/total + what this server saw since when; a number that isn't
// known is left out, never 0 or a default
test("prog: done/total per unfinished job, a restarted job counts from its new start", () => {
  S._measReset();
  const p = S.progStatus(1000);
  expect(p.m75).toEqual([0, S.MEAS.m75.q.length, 1000, 0]);
  S.MEAS_R.m75.n = 3; expect(S.progStatus(5000).m75).toEqual([3, S.MEAS.m75.q.length, 1000, 0]);
  S.MEAS_R.m75.n = 1; expect(S.progStatus(9000).m75).toEqual([1, S.MEAS.m75.q.length, 9000, 1]);
  S.MEAS_R.m75.n = S.MEAS.m75.q.length; expect(S.progStatus(9500).m75).toBeUndefined();
  S._measReset();
});
test("no made-up number: GitHub stars, citations, the anti-SEO rate, a price's time", async () => {
  const keys = (c) => c.facts.map((f) => f.k);
  expect(keys(S.srcCard("github", "", { full_name: "a/b" }))).not.toContain("Stars");
  expect(S.srcCard("github", "", { full_name: "a/b", stargazers_count: 0 }).facts[0]).toEqual({ k: "Stars", v: "0" });
  expect(keys(S.srcCard("paper", "10.1/x", { title: "T" }))).not.toContain("Cited by");
  const src = fs.readFileSync(path.join(import.meta.dir, "../files/server/04-pages.js"), "utf8");
  const { ld1, ldRating } = new Function(`const ld1 = (x) => (Array.isArray(x) ? x[0] : x); ${src.match(/const ldRating = .*/)[0]}; return { ld1, ldRating };`)();
  expect(ldRating({ aggregateRating: { ratingValue: 4.5 } }).v).toBe(4.5);
  expect(ldRating({ aggregateRating: { ratingValue: 8.7 } })).toBe(null);
  expect(ldRating({ aggregateRating: { ratingValue: 8, bestRating: 10 } }).v).toBe(4);
});
