// v409 (task 158): the meanings measurement (server/21d-means.js). Fails on v408 (no mnKick / probe.m158).
import { python, fromUrl } from "./winenv.js";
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
  const near = async (v, texts) => texts.map((t) => (/Quillan/.test(t) ? 1 : 0)); // task 158: places, not words
  const search = async (q, tab) => {
    if (down && q === qs[1]) return { status: 503 };
    tabs.add(tab);
    const result = { results: RS() };
    if (tab === "web") S.meanCut(result, await S.meanDrop(q, result.results, null, null, near));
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
  const py = spawnSync(python(), ["-c", "import json,sys,samples as s; d=s.sets([(0,json.loads(x)) for x in json.load(sys.stdin)],'mn'); print(s.means(d,'zorbela'))"], { input: JSON.stringify(got), encoding: "utf8", cwd: `${import.meta.dir}/..` });
  expect(py.stderr).toBe("");
  expect(py.stdout).toContain("- web WOULD DROP a[m1 1000");
  // outside the measurement the same search is filtered as before
  const rs = RS(), gone = await S.meanDrop("zorbela", rs, null, null, near);
  expect([...gone].map((r) => r.url)).toEqual(["https://b.test/2"]);
  S._mnSet({}); fs.rmSync(dir, { recursive: true });
});

// ----- task 158 (Alex 2026-12-21): each pill shows only its own results; an Other pill -----
const LB = JSON.parse(fs.readFileSync(`${import.meta.dir}/means-labels.json`, "utf8"));
const lab = (t) => (t === "n" || t === "w" ? t : new Set(t.split("|").join("/").split("/").map(Number)));
// one name's pills as built: shares from its Web, Images and Videos results (task 218: server/11 meanFor's pool), the
// default, each result's place (-1 = Other)
const placed = (nm) => {
  const { alts, rs } = LB.names[nm], n = alts.length;
  const sh = S.meanShares(rs.map((r) => r[3].map((x) => x / 1000)), alts);
  const ms = Object.fromEntries(alts.map((a, i) => [a.id, sh[i]])), def = S.meanDef(alts, ms);
  return { def, at: rs.map((r) => S.meanPlace(r[3].map((x) => x / 1000), n, sh, def)) };
};
// wrong pill: a result shown in a pill that is not its own (its meaning; the default for a page about the whole name;
// Other for one that fits none). Before: everything not dropped sat in the default pill.
const rates = (names, how) => {
  let all = 0, bad = 0, good = 0, goodBad = 0, goodOther = 0;
  for (const nm of names) {
    const { rs } = LB.names[nm], P = how(nm);
    rs.forEach((r, i) => {
      const l = lab(r[2]), p = P.at[i], want = l === "w" ? new Set([P.def]) : l === "n" ? new Set([-1]) : l;
      const ok = p === null ? !(l === "w" || (l !== "n" && l.has(P.def))) : want.has(p);
      all++; bad += !ok;
      if (l !== "n") { good++; goodBad += !ok && p !== -1 && p !== null; goodOther += p === -1; }
    });
  }
  return { wrong: bad / all, goodWrong: goodBad / good, goodOther: goodOther / good };
};
const before = (nm) => ({ def: LB.names[nm].today, at: LB.names[nm].rs.map((r) => (r[1] ? null : LB.names[nm].today)) });

test("task 158: on the 6 labelled names not tuned on, far fewer results sit in a pill not their own, and under 3% of good ones go to Other", () => {
  const was = rates(LB.test, before), now = rates(LB.test, placed);
  expect(was.wrong).toBeGreaterThan(0.58); // 108 of 184 before
  expect(was.goodWrong).toBeGreaterThan(0.48);
  expect(now.goodWrong).toBeLessThanOrEqual(was.goodWrong / 3); // good results in another meaning's pill: 48.3% -> 6.8%
  expect(now.goodOther).toBeLessThan(0.03); // 1 of 147
  expect(now.wrong).toBeLessThan(0.23); // every result, those of no meaning included: 58.7% -> 22.3% (a third would be 19.6%)
  const tn = rates(LB.tune, placed); // the half the margins were picked on
  expect(tn.goodOther).toBeLessThanOrEqual(0.01);
  expect(tn.wrong).toBeLessThan(0.37);
  // the default pill is the meaning most results are about: Phoenix the Arizona city, not Phoenix, Oregon
  expect(LB.names.phoenix.alts[placed("phoenix").def].wiki).toBe("Phoenix, Arizona");
  expect(LB.names.phoenix.alts[before("phoenix").def].wiki).not.toBe("Phoenix, Arizona");
});

// task 218 (v458's "mercury" opened on the car brand while most of its results are the planet): the shares count the
// name's results on every tab the pills filter; Web's own and the other tabs asked from degoog's engine search
// (meanSide), so the first pill is the meaning with the most labelled results
const most = (nm) => {
  const { alts, rs } = LB.names[nm], c = alts.map(() => 0);
  for (const r of rs) if (r[2] !== "n" && r[2] !== "w") { const s = r[2].split("|").join("/").split("/").map(Number); for (const i of s) c[i] += 1 / s.length; }
  return c.map((x, i) => i).filter((i) => c[i] === Math.max(...c));
};
const TAB = { w: "web", i: "images", v: "videos" };
const viaServer = async (nm) => {
  const { alts, rs } = LB.names[nm], v = { alts };
  const res = (t) => rs.map((r, i) => [r, i]).filter(([r]) => TAB[r[0]] === t).map(([, i]) => ({ title: `${nm} ${i}`, snippet: "", url: `https://r${i}.test/` }));
  const asked = [];
  S._meanHs(async (p) => { asked.push(`${p.query} ${p.type}`); return { results: res(p.type) }; });
  // the stand-in /embed: each result's labelled cosines (title = its index)
  const score = async (kp, pool) => { const sh = S.meanShares(pool.map((r) => rs[+r.title.split(" ")[1]][3].map((x) => x / 1000)), alts); return Object.fromEntries(alts.map((a, i) => [a.id, sh[i]])); };
  const ms = await S.meanFor(nm, v, res("web"), true, score, "web", { page: 1 });
  S._meanHs(null);
  return { def: S.meanDef(alts, ms), asked };
};
test("task 218: the default pill is the meaning with the most labelled results (11 of 12 names, 10 before), mercury on the planet", async () => {
  let ok = 0;
  for (const nm of Object.keys(LB.names)) { const { def, asked } = await viaServer(nm); ok += most(nm).includes(def); expect(asked.sort()).toEqual([`${nm} images`, `${nm} videos`]); }
  expect(ok).toBeGreaterThanOrEqual(11);
  const m = await viaServer("mercury");
  expect(LB.names.mercury.alts[m.def].wiki).toBe("Mercury (planet)");
  // the other tabs are asked once per name: the same Web results give the same order
  const hs = []; S._meanHs(async (p) => { hs.push(p.type); return { results: [] }; });
  await S.meanFor("zorbelq", { alts: LB.names.mercury.alts }, [{ title: "a", snippet: "b" }], true, async () => ({}), "web");
  await S.meanFor("zorbelq", { alts: LB.names.mercury.alts }, [{ title: "a", snippet: "b" }], true, async () => ({}), "web");
  expect(hs.sort()).toEqual(["images", "images", "videos", "videos"]); // empty answers are asked again
  S._meanHs(null);
});

// a stand-in ct-vision: /embed gives unit vectors along one axis per subject (greeting, song, anything else)
const axis = (t) => (/greeting|salutation/i.test(t) ? 0 : /quillan|single|song/i.test(t) && !/: a /.test(t) ? 1 : 2);
const f16 = (v) => Buffer.from(new Uint16Array(v.map((x) => (x ? 0x3c00 : 0))).buffer).toString("base64");
const fakeVis = () => Bun.serve({ port: 0, async fetch(req) {
  if (new URL(req.url).pathname !== "/embed") return new Response("no", { status: 404 });
  const b = await req.json();
  return Response.json({ v: b.q.map((t) => { const v = [0, 0, 0]; v[axis(t)] = 1; return f16(v); }), model: "fake" });
} });

test("task 158: which pill a search is, and the Other pill's search asks the engines for the plain name", () => {
  const alts = [
    { id: "Q2", label: "Quorvex", desc: "salutation or greeting", wiki: "Quorvex" },
    { id: "Q3", label: "Quorvex", desc: "2015 single by Quillan", wiki: "Quorvex (Quillan song)" },
  ];
  S.kpSeed("quorvex", { alts });
  expect(S.meanPillOf("quorvex Quillan song")).toMatchObject({ base: "quorvex", pill: 1 });
  expect(S.meanPillOf("Quorvex  other")).toMatchObject({ base: "Quorvex", pill: -1 });
  expect(S.meanPillOf("quorvex")).toMatchObject({ base: "quorvex", pill: "def" });
  expect(S.meanPillOf("quorvex lyrics")).toBe(null);
  expect(S.meanQual("quorvex Other", "web", 2)).toBe("quorvex");
  expect(S.meanQual("quorvex Quillan song", "images", 1)).toBe("quorvex Quillan song");
});

test("task 158: a tapped pill filters on every tab and endless-scroll page; the plain search keeps the default and counts Other", async () => {
  const srv = fakeVis();
  S._setVis(`http://127.0.0.1:${srv.port}`);
  try {
    const alts = [
      { id: "Q2", label: "Zevrin", desc: "salutation or greeting", wiki: "Zevrin" },
      { id: "Q3", label: "Zevrin", desc: "2015 single by Quillan", wiki: "Zevrin (Quillan song)" },
    ];
    S.kpSeed("zevrin", { alts }); S.meanSeed("zevrin", { Q2: 0.6, Q3: 0.4 });
    const items = (tab) => [["Zevrin is a greeting", "A salutation used every day"], ["Quillan - Zevrin", "Official single by Quillan"], ["ZEVRIN magazine", "Latest celebrity news and photos"], ["Zevrin greeting card ideas", "How to write a salutation"], ["Zevrin lyrics - Quillan", "The 2015 single"]]
      .map(([t, s], i) => ({ title: t, snippet: s, url: tab === "videos" ? `https://www.youtube.com/watch?v=zv${i}abcdefg` : `https://site${i}.example/zevrin/${tab}`, ...(tab === "images" ? { thumbnail: `https://img${i}.example/a.jpg` } : {}) }));
    const run = async (q, tab, page) => {
      const result = { results: items(tab) };
      await globalThis.__ctResults(result, q, { searchType: tab, type: tab, page }, async () => ({ results: [] }));
      return result;
    };
    for (const tab of ["web", "images", "videos", "news"]) {
      for (const page of [1, 2]) {
        const song = await run("zevrin Quillan song", tab, page);
        expect([tab, page, song.results.map((r) => r.title).sort()]).toEqual([tab, page, ["Quillan - Zevrin", "Zevrin lyrics - Quillan"]]);
        const other = await run("zevrin Other", tab, page);
        expect([tab, page, other.results.map((r) => r.title)]).toEqual([tab, page, ["ZEVRIN magazine"]]);
      }
    }
    const plain = await run("zevrin", "web", 1);
    expect(plain.results.map((r) => r.title).sort()).toEqual(["Zevrin greeting card ideas", "Zevrin is a greeting"]);
    expect(plain.ctKp.kp.oth).toBe(1); // the page adds the Other pill from this
  } finally { srv.stop(true); S._setVis("http://ct-vision:8077"); }
});

test("task 158: the Other pill is last, never the default, and only there when the plain search's results held some", async () => {
  const an = await import("../files/answers.js");
  const alts = [{ id: "Q2", label: "Zevrin", desc: "salutation or greeting", wiki: "Zevrin" }, { id: "Q3", label: "Zevrin", desc: "2015 single by Quillan", wiki: "Zevrin (Quillan song)" }];
  const ch = an.meaningSwitch("zevrin", alts, [], { Q2: 0.7, Q3: 0.3 });
  expect(an.meanOther(ch, 0)).toBe(ch);
  const row = an.meaningRow(an.meanOther(ch, 2), "zevrin", "zevrin Other");
  expect(row.map((c) => [c.text, c.q, !!c.cur])).toEqual([["salutation or greeting", "zevrin", false], ["Quillan song", "zevrin Quillan song", false], ["Other", "zevrin Other", true]]);
});
