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
