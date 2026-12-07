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
test("probe: every self-check search is still in ctcheck.js, probes never overlap it", () => {
  const src = fs.readFileSync(path.join(import.meta.dir, "../files/ctcheck.js"), "utf8");
  for (const q of S.CT_SELF) expect(src.includes(q)).toBe(true);
  for (const q of S.PROBE_Q) expect(S.probeKind(q)).not.toBe("self");
  expect(new Set(S.PROBE_Q).size).toBe(S.PROBE_Q.length);
});
test("probe: none are sent any more (v218: probe numbers disagreed with real ones)", async () => {
  let n = 0;
  await S.probeRun(async () => { n++; return 200; });
  expect(n).toBe(0);
});
test("probe: a batch runs the list in turn, tagged, capped per day, stops on 401", async () => {
  S._probeSet({ batch: 3, day: 4, idle: 0, gap: 0 });
  const seen = [];
  await S.probeRun(async (q) => { seen.push([q, S.probeKind(q)]); return 200; });
  expect(seen.length).toBe(3);
  expect(seen.every(([, k]) => k === "probe")).toBe(true);
  expect(new Set(seen.map(([q]) => q)).size).toBe(3);
  await S.probeRun(async (q) => { seen.push([q, S.probeKind(q)]); return 200; });
  expect(seen.length).toBe(4); // day cap 4
  expect(S.probeStatus().today).toBe(4);
  S._probeSet({ day: 100 });
  const before = seen.length;
  await S.probeRun(async () => 401);
  expect(S.probeStatus().err).toContain("401");
  expect(seen.length).toBe(before);
});
test("probe: counters survive a restart; a changed meaning (tag) starts from 0", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-ctr-"));
  S._setDegoog({}, dir);
  S.ctrLoad();
  const snap = S.ctrSnap();
  snap.lad.n = 7; snap.ladp.n = 3; snap.pb.prodP = 5; snap.pbp.base = 2;
  S.ctrWrite();
  const saved = JSON.parse(fs.readFileSync(path.join(dir, "counters.json"), "utf8"));
  expect(saved.lad.n).toBe(7); expect(saved.pbp.base).toBe(2);
  expect(JSON.stringify(saved)).not.toMatch(/zorblax|http/i); // counts only, never a search or address
  snap.lad.n = 0; snap.ladp.n = 0; snap.pb.prodP = 0; snap.pbp.base = 0;
  S.ctrLoad();
  expect(S.ladderStatus().n).toBe(7);
  expect(S.ladderStatus().pr.n).toBe(3);
  expect(S.blkStatus().pr.base).toBe("0/2");
  S.ctrApply({ tags: { lad: "v001", pb: "v203" }, lad: { n: 99 }, pb: { prodP: 9 } });
  expect(S.ladderStatus().n).toBe(7); // old meaning ignored
  expect(S.blkStatus().altP).toBe(`0/9`);
  S._blkReset();
  fs.rmSync(dir, { recursive: true, force: true });
});
