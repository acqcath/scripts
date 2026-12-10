// v207 (NEXT task 14): ranking check (server/15-rk.js); made-up names and sites only
import { test, expect } from "bun:test";
const S = await import("../files/index.js");
const R = (url, pos = {}, ctRel) => ({ url, title: url, snippet: "", ctPos: pos, ...(ctRel != null ? { ctRel } : {}) });

test("rk: intent target picked without any order", () => {
  const rs = [R("https://forum.example/r/x/1"), R("https://www.quillmartblooms.com/shop"), R("https://en.wikipedia.org/wiki/Quillmart")];
  expect(S.rkTarget("quillmart blooms", rs)).toEqual({ k: "nav", key: "@quillmartblooms.com" });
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
  expect(snap.tags.rk).toBe("v211");
  expect(Array.isArray(snap.rk.nav)).toBe(true);
});

test("rk v211: a site's name puts that site first when an engine has it top 3", () => {
  const sp = (i) => ({ Startpage: i }), bg = (i) => ({ Bing: i });
  // Startpage: 2 threads, then the site 4th; Bing has the site 1st
  const rs = () => [R("https://forum.example/t/1", sp(0)), R("https://forum.example/t/2", sp(1)), R("https://q.example/a", sp(2)), R("https://www.zorbelflora.com/", { ...sp(3), ...bg(0) }), R("https://q.example/b", sp(4))];
  const a = { results: rs() };
  S.googleLead(a, "zorbel flora");
  expect(a.results[0].url).toBe("https://www.zorbelflora.com/");
  // v305: a site-name search is nav intent, so the forum threads sink below the other pages (intent term)
  expect(a.results.slice(1).map((r) => r.url)).toEqual(["https://q.example/a", "https://q.example/b", "https://forum.example/t/1", "https://forum.example/t/2"]);
  // no engine has it top 3: nothing moves
  const b = { results: rs().map((r) => (r.url.includes("zorbel") ? { ...r, ctPos: { Startpage: 3, Bing: 5 } } : r)) };
  S.googleLead(b, "zorbel flora");
  expect(b.results[0].url).toBe("https://q.example/a"); // v305: topic search, threads sink 3 (intent term); no nav jump
  expect(String(b.results.find((r) => r.url.includes("zorbel")).ctWhy || "")).not.toContain("nav"); // no site jump
  // not a site's name (4+ words / a question): nothing moves
  const c = { results: rs() };
  S.googleLead(c, "is zorbel flora any good");
  expect(c.results[0].url).toBe("https://forum.example/t/1");
  // a lowered site (score below its pre-rule score) is never moved up
  const d = { results: rs().map((r) => (r.url.includes("zorbel") ? { ...r, score: 1, ctBase: 5 } : r)) };
  S.googleLead(d, "zorbel flora");
  expect(d.results[0].url).not.toBe("https://www.zorbelflora.com/");
  // the page's report: a hidden target counts as hid; pgDg tracks the server's top 3 on reported searches
  const e = { results: rs() }, pre = S.rkPre(e);
  S.googleLead(e, "zorbel flora");
  S.rkAdd(e, "zorbel flora", {}, pre, "");
  const n0 = S.rkStatus().nav;
  expect(S.rkPage("zorbel flora", [["https://forum.example/t/1"]], ["https://zorbelflora.com/about"])).toBe(true);
  const n1 = S.rkStatus().nav;
  expect(+n1.hid).toBe((+n0.hid || 0) + 1);
  expect(n1.pgDg.split("/")[0]).toBe(String(+((n0.pgDg || "0/0").split("/")[0]) + 1));
  expect(S.rkStatus().navLed >= 2).toBe(true);
});

test("rk: item target ignores a leading 'the' on either side (v239)", () => {
  expect(S.rkTarget("quillmart band", [R("https://en.wikipedia.org/wiki/The_Quillmart_Band")]).k).toBe("item");
  expect(S.rkTarget("the quillmart band", [R("https://en.wikipedia.org/wiki/Quillmart_Band")]).k).toBe("item");
});

test("relLead: per-search relative reranker term moves a result by at most RELW, saturated searches stay", () => {
  const mk = (rels) => ({ results: rels.map((c, i) => ({ url: `https://s${i}.example/`, title: "t", ctRel: c, ctE: i })) });
  const a = mk([0.9990, 0.9985, 0.999, 0.99, 0.5, 0.9995]);
  expect(S.relLead(a, "q")).toBe(true);
  expect(a.results[a.results.length - 1].url).toBe("https://s4.example/"); // the clearly worse one sinks
  const flat = mk([0.998, 0.999, 0.9985, 0.9992, 0.9988]);
  expect(S.relLead(flat, "q")).toBe(false);
});
