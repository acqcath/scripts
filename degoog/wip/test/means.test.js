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
  expect(now.goodWrong).toBeLessThanOrEqual(0.035); // good results in another meaning's pill: 48.3% -> 6.8% (task 158) -> 3.4% (344.7)
  // task 344.7: unsure results go to Other, not the nearest guess. This file has no meaning-to-meaning cosines (near-twin
  // meanings count as rivals here): 15.0% of good results in Other; with them (means-labels2.json, same names) 9.6%
  expect(now.goodOther).toBeLessThan(0.16);
  expect(now.wrong).toBeLessThan(0.25); // every result, those of no meaning included: 58.7% -> 22.3% (task 158) -> 23.9% (344.7, Other counted wrong)
  const tn = rates(LB.tune, placed); // the half the margins were picked on
  expect(tn.goodOther).toBeLessThanOrEqual(0.07); // 6.3% (task 344.7)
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

// ----- task 344.7 (Alex 2026-12-30: "more extreme in categorization ... but that doesnt mean cut out too many results"):
// a result goes to a meaning only when clearly about it; unsure = the default for a page about the whole name, else Other;
// a meaning Wikidata lists under a longer name is added when several sites' results are clearly about it.
// test/means-labels2.json: 575 hand-labelled results of 24 public names, 12 tuned on, 12 held out (only reported here).
const L2 = JSON.parse(fs.readFileSync(`${import.meta.dir}/means-labels2.json`, "utf8"));
const K2 = S.MEAN_KIND.length;
const lab2 = (t, n) => (t === "n" || t === "w" ? t : new Set(t.split("|").join("/").split("/").map((x) => (x[0] === "c" ? n + +x.slice(1) : +x))));
// before: task 158's rule as it was (nearest listed meaning unless a kind beats it by 0.12, the default within 0.02)
const old2 = (nm) => {
  const { alts, rs } = L2.names[nm], n = alts.length, rows = rs.map((r) => r[2].slice(0, n + K2).map((x) => x / 1000));
  const pl = (row, sh, def = -1) => { const m = row.slice(0, n), k = row.slice(n); if (Math.max(...k) - Math.max(...m) > 0.12) return -1; let b = 0, bs = -1e9; m.forEach((v, j) => { const s = v - 0.04 * Math.log(1 + j) + 0.05 * ((sh && sh[j]) || 0); if (s > bs) { bs = s; b = j; } }); return def >= 0 && b !== def && m[b] - m[def] < 0.02 ? def : b; };
  const c = alts.map(() => 0); for (const r of rows) { const p = pl(r, null); if (p >= 0) c[p]++; }
  const pri = alts.map((a) => (S.prim(a) ? 1 : 0)), tot = c.reduce((a, b) => a + b, 0) + pri.reduce((a, b) => a + b, 0), sh = c.map((v, i) => (v + pri[i]) / tot);
  const def = alts.map((a, i) => i).sort((i, j) => sh[j] - sh[i] || pri[j] - pri[i] || i - j)[0];
  return { def, at: rows.map((r) => pl(r, sh, def)), idx: (p) => p };
};
// after: as the server does it: the pool's meanings and shares (server/08 meanScores), then each result's place with the
// added meanings listed like the others (meanNear)
const new2 = (nm) => {
  const { alts, more, rs, aa } = L2.names[nm], n = alts.length, rows = rs.map((r) => r[2].map((x) => x / 1000)), A = aa.map((x) => x.map((y) => y / 1000));
  const St = S.meanSort(rows, alts, more, A, rs.map((r) => r[1])), ms = S.meanOtherLead(rows, St.al, St.sh, St), al = St.al;
  const def = S.meanDef(al, ms), sh = al.map((a) => ms[a.id]);
  const at = rows.map((r) => S.meanAt([...r.slice(0, n), ...St.add.map((c) => r[n + K2 + c]), ...r.slice(n, n + K2)], al, sh, def, A));
  return { def, at, idx: (p) => (p >= n ? n + St.add[p - n] : p), al };
};
// right per size of the group a result was put in: 1-2, 3-5, 6+, Other; good results (of a listed meaning) sent to Other
const sizes = (names, how) => {
  const B = { small: [0, 0], mid: [0, 0], big: [0, 0], other: [0, 0] };
  let good = 0, gOther = 0;
  for (const nm of names) {
    const { rs, alts } = L2.names[nm], P = how(nm), def = P.idx(P.def), g = {};
    rs.forEach((r, i) => {
      const l = lab2(r[0], alts.length), p = P.at[i] === -1 ? -1 : P.idx(P.at[i]), want = l === "w" ? new Set([def]) : l === "n" ? new Set([-1]) : l;
      (g[p] ||= [0, 0]); g[p][0] += want.has(p); g[p][1]++;
      if (l !== "n") { good++; gOther += p === -1; }
    });
    for (const [p, v] of Object.entries(g)) { const k = p == -1 ? "other" : v[1] >= 6 ? "big" : v[1] >= 3 ? "mid" : "small"; B[k][0] += v[0]; B[k][1] += v[1]; }
  }
  const r = Object.fromEntries(Object.entries(B).map(([k, [a, b]]) => [k, b ? a / b : 1]));
  return { ...r, n: B, gOther: gOther / good };
};
const BEFORE = sizes(L2.test, old2), AFTER = sizes(L2.test, new2);
test("task 344.7: held-out names, groups of 1 or 2: right 8 of 28 before, 10 of 14 now", () => {
  expect(BEFORE.small).toBeLessThan(0.3);
  expect(AFTER.small).toBeGreaterThanOrEqual(0.7);
});
test("task 344.7: held-out names, groups of 3 to 5: right more often than before", () => {
  expect(AFTER.mid).toBeGreaterThan(BEFORE.mid + 0.2); // 22/40 -> 25/25
});
test("task 344.7: held-out names, groups of 6 or more: no worse (142/193 = 73.6% before, 127/170 = 74.7% now)", () => {
  expect(AFTER.big).toBeGreaterThanOrEqual(BEFORE.big);
});
test("task 344.7: held-out names, Other: holds at most 10% of results that belong to a listed meaning, and is mostly right", () => {
  expect(AFTER.gOther).toBeLessThanOrEqual(0.1);
  expect(AFTER.other).toBeGreaterThan(0.7); // 52 of 70 (16 of 18 before, when almost nothing went there)
  const all = (how) => L2.test.reduce((s, nm) => s + L2.names[nm].rs.length, 0);
  expect(all()).toBe(279);
});
test("task 344.7: delta opens on Delta Air Lines (added: not listed under the bare name), titan's 1988 game and phoenix's Firefox lose their wrong pills", () => {
  const d0 = old2("delta"), d1 = new2("delta");
  expect(L2.names.delta.alts[d0.def].desc).toMatch(/British Columbia/);
  expect(d1.al[d1.def].label).toBe("Delta Air Lines");
  const right = (nm, P, p) => L2.names[nm].rs.filter((r, i) => P.at[i] === p && lab2(r[0], L2.names[nm].alts.length) !== "n" && lab2(r[0], L2.names[nm].alts.length) !== "w" && lab2(r[0], L2.names[nm].alts.length).has(P.idx(p))).length;
  const inDef = d1.at.filter((p) => p === d1.def).length;
  expect(right("delta", d1, d1.def) / inDef).toBeGreaterThan(0.9); // 23 of 24
  const t = L2.names.titan.alts.findIndex((a) => /1988/.test(a.desc)), f = L2.names.phoenix.alts.findIndex((a) => /web browser/.test(a.desc));
  expect(old2("titan").at.filter((p) => p === t).length).toBe(7);
  expect(new2("titan").at.filter((p) => p === t).length).toBe(0);
  expect(old2("phoenix").at.filter((p) => p === f).length).toBe(2);
  expect(new2("phoenix").at.filter((p) => p === f).length).toBeLessThanOrEqual(1);
});
test("task 344.7: a meaning with no result clearly about it gets no pill; a pill's own search keeps what isn't clearly another's", async () => {
  const an = await import("../files/answers.js");
  const alts = [{ id: "Q2", label: "Zevrin", desc: "salutation or greeting", wiki: "Zevrin" }, { id: "Q3", label: "Zevrin", desc: "2015 single by Quillan", wiki: "Zevrin (Quillan song)" }, { id: "Q4", label: "Zevrin", desc: "genus of moths", wiki: "Zevrin (moth)" }];
  const ch = an.meaningSwitch("zevrin", alts, [], { Q2: 0.7, Q3: 0.3, Q4: 0 });
  expect(ch.map((c) => c.text)).toEqual(["salutation or greeting", "Quillan song"]);
  const row = (m, k) => [...m, ...Array(K2).fill(k)];
  const unsure = row([0.62, 0.6, 0.3], 0.5);
  expect(S.meanPlace(unsure, 3, null, -1)).toBe(-1); // nearest guess before
  expect(S.meanPlace(unsure, 3, null, -1, null, 1)).toBe(1); // on the song's pill it stays
  expect(S.meanPlace(unsure, 3, null, 0)).toBe(0); // as near the default as anything: the default
  expect(S.meanPlace(row([0.8, 0.6, 0.3], 0.5), 3, null, -1, null, 1)).toBe(0); // clearly the greeting: not on the song's pill
});
