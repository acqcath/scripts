// v207 (NEXT task 14): ranking check (server/15-rk.js); made-up names and sites only
import { test, expect } from "bun:test";
const S = await import("../files/index.js");
const R = (url, pos = {}, ctRel) => ({ url, title: url, snippet: "", ctPos: pos, ...(ctRel != null ? { ctRel } : {}) });

test("rk: intent target picked without any order", () => {
  const rs = [R("https://forum.example/r/x/1"), R("https://www.quillmartblooms.com/shop"), R("https://en.wikipedia.org/wiki/Quillmart")];
  expect(S.rkTarget("quillmart blooms", rs)).toEqual({ k: "nav", key: "quillmartblooms.com/shop" });
  expect(S.rkTarget("quillmart", [rs[0], rs[2]])).toEqual({ k: "item", key: "en.wikipedia.org/wiki/quillmart" });
  expect(S.rkTarget("zorbel", [R("https://en.wikipedia.org/wiki/Zorbel_(song)")]).k).toBe("item");
  expect(S.rkTarget("how do zorbels hum", [R("https://a.example/1", {}, 0.2), R("https://b.example/2", {}, 0.9)])).toEqual({ k: "info", key: "b.example/2" });
  expect(S.rkTarget("how do zorbels hum", [R("https://a.example/1")])).toBe(null); // no reranker, no target
});

test("rk: top-3 per order, real vs probe buckets, page report", () => {
  const sp = (i) => ({ Startpage: i }), bg = (i) => ({ Bing: i });
  // merge order: 3 forum threads first, the brand's own site 4th; Startpage had the site 1st, Bing 3rd
  const rs = [R("https://forum.example/t/1", bg(0)), R("https://forum.example/t/2", bg(1)), R("https://q.example/a", { ...sp(1), ...bg(4) }), R("https://zorbelflora.com/", { ...sp(0), ...bg(2) }), R("https://q.example/b", sp(2))];
  const result = { results: rs.slice() };
  const pre = S.rkPre(result);
  S.googleLead(result); // Google's order leads: the site goes first
  const before = JSON.stringify(S.rkStatus().nav || null);
  S.rkAdd(result, "zorbel flora", {}, pre, "");
  const st = S.rkStatus().nav;
  expect(JSON.stringify(st)).not.toBe(before);
  expect(st.sp.split("/")[0] >= 1 && st.dg.split("/")[0] >= 1).toBe(true);
  expect(st.vote).toBe(`0/${st.n}`); // the merge order alone had it 4th
  expect(st.bing.startsWith("1/")).toBe(true);
  // the page put a box of threads and a box above it: miss, counted as a box above
  expect(S.rkPage("Zorbel  flora", [["box", "https://forum.example/t/1", "https://forum.example/t/2"], ["box"], ["https://q.example/a"], ["https://zorbelflora.com"]])).toBe(true);
  const s2 = S.rkStatus().nav;
  expect(s2.pg).toBe("0/1");
  expect(s2.box).toBe(1);
  expect(S.rkPage("zorbel flora", [])).toBe(false); // once per search
  // probe searches count apart; self-check nowhere; other tabs/pages nowhere
  S.rkAdd({ results: rs.slice() }, "zorbel flora", {}, S.rkPre({ results: rs }), "probe");
  expect(S.rkStatus().pr.nav.n).toBe(1);
  S.rkAdd({ results: rs.slice() }, "zorbel flora", {}, S.rkPre({ results: rs }), "self");
  S.rkAdd({ results: rs.slice() }, "zorbel flora", { type: "news" }, S.rkPre({ results: rs }), "");
  S.rkAdd({ results: rs.slice() }, "zorbel flora", { page: 2 }, S.rkPre({ results: rs }), "");
  expect(S.rkStatus().pr.nav.n).toBe(1);
  expect(S.rkStatus().nav.n).toBe(st.n);
});

test("rk: counters saved and read back under their tag", () => {
  const snap = S.ctrSnap();
  expect(snap.tags.rk).toBe("v207");
  expect(Array.isArray(snap.rk.nav)).toBe(true);
});
