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
// v392 (task 155): each unfinished measuring job posts done/total + what this server saw since when; a number that isn't
// known is left out, never 0 or a default
test("prog: done/total per unfinished job, a restarted job counts from its new start", () => {
  S._measReset();
  const p = S.progStatus(1000);
  expect(p.m75).toEqual([0, S.MEAS.m75.q.length, 1000, 0]);
  expect(p.m158).toBeDefined(); // task 158's measurement is on the feed's progress line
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
// task 193: a saved m75 result made by other code runs again; one made by the same code does not; the status says which version and when
test("meas: m75 runs again when its rule's code changed, not when it is the same; status has ver and at", async () => {
  S._probeSet({ idle: 0, gap: 0 }); S._measReset();
  const search = async () => ({ status: 200, j: { results: [] } });
  await S.measRun(search);
  const st = S.measStatus("m75");
  expect(typeof st.ver).toBe("number");
  expect(Number.isNaN(Date.parse(st.at))).toBe(false);
  const saved = JSON.parse(JSON.stringify(S.ctrSnap().meas));
  expect(saved.m75.h).toBe(S.measHash("m75"));
  S._measReset();
  S.ctrApply({ meas: saved }); // same code: kept, nothing runs
  expect(S.measStatus("m75").n).toBe(S.MEAS.m75.q.length);
  let n = 0; await S.measRun(async () => { n++; return { status: 200, j: { results: [] } }; });
  expect(n).toBe(0);
  S._measReset();
  S.ctrApply({ meas: { m75: { ...saved.m75, h: "other-code" } } }); // result from other code: starts over
  expect(S.measStatus("m75").n).toBe(0);
  await S.measRun(async () => { n++; return { status: 200, j: { results: [] } }; });
  expect(n).toBe(S.MEAS.m75.q.length);
  S._measReset();
});
