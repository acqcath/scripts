// v409 (task 158): the meanings measurement (server/21d-means.js). Fails on v408 (no mnKick / probe.m158).
import { test, expect } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import { spawnSync } from "node:child_process";
const S = await import("../files/index.js");
const alts = [
  { id: "Q2", label: "Zorbel", desc: "salutation or greeting", wiki: "Zorbel" },
  { id: "Q3", label: "Zorbel", desc: "2015 single by Quillan", wiki: "Zorbel (Quillan song)" },
];
const ms = { Q2: 0.6, Q3: 0.4 };
const RS = () => [
  { title: "Zorbel is a greeting", snippet: "A salutation used", url: "https://www.a.test/1" },
  { title: "Quillan - Zorbel", snippet: "Official single", url: "https://b.test/2" },
];

test("m158: every name on 4 pages, today's filter noted and not applied, texts posted then done, kept over a restart", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/mn-`);
  S._setDegoog({}, dir); S._probeSet({ idle: 0 });
  const qs = S.MN_Q.map((_, i) => `zorbel${"abcdefghijkl"[i]}`); // made-up names: the real ones are other tests'
  for (const q of qs) { S.kpSeed(q, { alts }); S.meanSeed(q, ms); }
  const tabs = new Set(); let down = true;
  const search = async (q, tab) => {
    if (down && q === qs[1]) return { status: 503 };
    tabs.add(tab);
    const result = { results: RS() };
    if (tab === "web") S.meanCut(result, await S.meanDrop(q, result.results, null, null, async () => null));
    return { status: 200, j: result };
  };
  const embed = async (texts, task) => texts.map((t) => { const v = new Float32Array(2); v[0] = /greeting|salutation/.test(t) ? 1 : 0; v[1] = 1 - v[0]; return v; });
  S._mnSet({ q: qs, search, embed, gap: 0 });
  expect(S.mnStatus()).toMatchObject({ st: "wait", n: "0/12" });
  await S.mnKick();
  expect(S.mnStatus()).toMatchObject({ st: "run", n: "11/12", err: "zorbelb: images answered 503" });
  expect(S.mnProg()).toEqual([11, 12]);
  S._mnSet({ q: qs, search, embed, gap: 0 }); down = false; // a restart: only the missing name is asked
  await S.mnKick();
  expect([...tabs]).toEqual(["images", "videos", "web", "web&page=2"]);
  // both Web pages' copy of the song page is what today's filter drops; it was still there to measure
  expect(S.mnStatus()).toMatchObject({ st: "post", n: "12/12", docs: 96, drop: 48 });
  const got = [];
  expect(await S.mnPost(Date.now(), async (p) => { got.push(p); }, () => true)).toBe(got.length);
  expect(got.every((p) => p.length < 3500)).toBe(true);
  expect(S.mnStatus().st).toBe("done");
  expect(S.mnProg()).toEqual([0, 0]);
  expect(await S.mnPost(Date.now() + 3600e3, async () => {}, () => true)).toBe(0);
  expect(await S.mnPost(Date.now() + 5 * 86400e3, async () => {}, () => true)).toBe(0);
  // the lane's reader
  const py = spawnSync("python3", ["-c", "import json,sys,samples as s; d=s.sets([(0,json.loads(x)) for x in json.load(sys.stdin)],'mn'); print(s.means(d,'zorbela'))"], { input: JSON.stringify(got), encoding: "utf8", cwd: `${import.meta.dir}/..` });
  expect(py.stderr).toBe("");
  expect(py.stdout).toContain("- web WOULD DROP a[m1 1000");
  // outside the measurement the same search is filtered as before
  const rs = RS(), gone = await S.meanDrop("zorbela", rs, null, null, async () => null);
  expect([...gone].map((r) => r.url)).toEqual(["https://b.test/2"]);
  S._mnSet({}); fs.rmSync(dir, { recursive: true });
});
