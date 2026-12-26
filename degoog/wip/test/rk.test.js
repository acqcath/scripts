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
  expect(typeof snap.tags.rk).toBe("string");
  expect(Array.isArray(snap.rk.nav)).toBe(true);
});

test("rk v211: a site's name puts that site first when an engine has it top 3", () => {
  const sp = (i) => ({ Startpage: i }), bg = (i) => ({ Bing: i });
  // Startpage: 2 threads, then the site 4th; Bing has the site 1st
  const rs = () => [R("https://forum.example/t/1", sp(0)), R("https://forum.example/t/2", sp(1)), R("https://q.example/a", sp(2)), R("https://www.zorbelflora.com/", { ...sp(3), ...bg(0) }), R("https://q.example/b", sp(4))];
  const a = { results: rs() };
  S.googleLead(a, "zorbel flora");
  expect(a.results[0].url).toBe("https://www.zorbelflora.com/");
  // task 88: the rest stays in Google's order (the v305 forum term is gone)
  expect(a.results.slice(1).map((r) => r.url)).toEqual(["https://forum.example/t/1", "https://forum.example/t/2", "https://q.example/a", "https://q.example/b"]);
  // no engine has it top 3: nothing moves
  const b = { results: rs().map((r) => (r.url.includes("zorbel") ? { ...r, ctPos: { Startpage: 3, Bing: 5 } } : r)) };
  S.googleLead(b, "zorbel flora");
  expect(b.results[0].url).toBe("https://forum.example/t/1"); // Google's order; no nav jump
  expect(String(b.results.find((r) => r.url.includes("zorbel")).ctWhy || "")).not.toContain("nav"); // no site jump
  // not a site's name (4+ words / a question): nothing moves
  const c = { results: rs() };
  S.googleLead(c, "is zorbel flora any good");
  expect(c.results[0].url).toBe("https://forum.example/t/1");
  // task 88: a stored Lower (score below its pre-rule score) is no longer applied: the named site still leads
  const d = { results: rs().map((r) => (r.url.includes("zorbel") ? { ...r, score: 1, ctBase: 5 } : r)) };
  S.googleLead(d, "zorbel flora");
  expect(d.results[0].url).toBe("https://www.zorbelflora.com/");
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

test("rk task 248: which box hid a lost target, and the site-lift counter", () => {
  const sp = (i) => ({ Startpage: i });
  const rs = () => [R("https://q.example/a", sp(1), 0.1), R("https://zq.example/x", sp(0), 0.9), R("https://zq.example/y", sp(2), 0.2), R("https://other.example/z", sp(3), 0.1)];
  const a = { results: rs() }, pre = S.rkPre(a);
  a.results[0].ctWhy = "scope"; a.results[1].ctWhy = "scope"; a.results[2].ctWhy = "scope";
  a.results = [a.results[0], a.results[1], a.results[2], a.results[3]];
  const s0 = S.rkStatus();
  S.rkAdd(a, "how do zqs hum", {}, pre, "");
  const sc = S.rkStatus().sc;
  expect(sc.n).toBe((s0.sc?.n || 0) + 1);
  expect(sc.info).toBe((s0.sc?.info || 0) + 1);
  expect(sc.dg).toBe((s0.sc?.dg || 0) + 1); // the pick is 2nd in the server's order
  expect(sc.sp).toBe((s0.sc?.sp || 0) + 1);
  expect(sc.multi).toBe((s0.sc?.multi || 0) + 1); // q.example and zq.example
  expect(sc.led).toBe((s0.sc?.led || 0) + 1); // Startpage had zq.example/x first, the lift led with q.example
  expect(sc.all).toBeGreaterThan(sc.n - 1);
  const n0 = S.rkStatus().info || {};
  expect(S.rkPage("how do zqs hum", [["box:video", "https://v.example/1"], ["box:forum", "https://f.example/1"], ["https://q.example/a"], ["https://zq.example/x"]])).toBe(true);
  const n1 = S.rkStatus().info;
  expect(n1.by.video).toBe((n0.by?.video || 0) + 1);
  expect(n1.by.forum).toBeUndefined();
  // a lost target with no box above and not hidden is counted as unexplained
  S.rkAdd({ results: rs().map((r) => ({ ...r })) }, "how do zqs hum", {}, pre, "");
  S.rkPage("how do zqs hum", [["https://q.example/a"], ["https://o.example/1"], ["https://o.example/2"], ["https://zq.example/x"]]);
  expect(S.rkStatus().info.unk).toBe((n1.unk || 0) + 1);
});
