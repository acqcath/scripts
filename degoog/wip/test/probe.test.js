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
test("probe: none are sent any more (v220: probe numbers disagreed with real ones)", async () => {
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
// NEXT task 70: measurement sets (made-up results only)
test("meas: web top 8 by reranker score, host and score x100", () => {
  const rs = [{ url: "https://www.alpha.test/a", ctRel: 0.2 }, { url: "https://m.beta.test/b", ctRel: 0.9 }, { url: "https://gamma.test/c" }];
  expect(S.measTop(rs)).toBe("beta.test 90|alpha.test 20|gamma.test");
  expect(S.measTop([{ url: "https://a.test" }, { url: "https://b.test" }])).toBe("a.test|b.test");
});
test("meas: image counts (page fold line, weak, broken, explicit, low quality)", () => {
  const p = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.05, 0.001, null], e = [0, 0, 0, 0, 0, 0, 0, 0.3, 0], l = [0.2, 0, 0, 0, 0, 0, 0, 0, 0];
  const o = S.measImg(p, e, l);
  expect(o).toEqual({ img: 9, nul: 1, off: 1, weak: 1, lq: 1, exp: 1, expOn: 0, mx: 0.3 });
});
test("meas: runs each set once, saved per search, stops when the image AI is out", async () => {
  S._probeSet({ idle: 0, gap: 0 }); S._measReset();
  const seen = [];
  const search = async (q, type) => { seen.push(type); return { status: 200, j: { results: [{ url: "https://x.test/1", thumbnail: "https://x.test/1.jpg", ctRel: 0.5 }] } }; };
  await S.measRun(search, async () => null);
  expect(S.measStatus("m54").n).toBe(3);
  expect(S.measStatus("m65").n).toBe(0);
  expect(S.probeStatus().err).toContain("image AI");
  await S.measRun(search, async (q, urls) => urls.map(() => 0.5));
  expect(S.measStatus("m65").n).toBe(S.MEAS.m65.q.length);
  expect(S.MEAS.m65.q.length).toBeGreaterThanOrEqual(30);
  const n = seen.length;
  await S.measRun(search, async (q, urls) => urls.map(() => 0.5));
  expect(seen.length).toBe(n);
  expect(S.probeStatus().m65.pct).toContain("off 0");
  S._measReset();
});
