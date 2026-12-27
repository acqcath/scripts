// Task 264 (Alex 2026-12-26, "why are the results just hella old shit" on a search for a phone not out yet): the
// engines were asked directly. Google's own first page (Startpage) was the same years-old pages, because a nickname
// in the search read as a camera word; only Bing led with a newer page about the coming phone. The cause lies outside
// degoog, and Alex's decisions say Google's order leads and other engines only fill gaps, with no date boost. This
// test pins that: a newer page only another engine ranked first neither jumps Google's order nor disappears.
// Made-up names and sites only.
import { test, expect } from "bun:test";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");
const C = await import("../files/core.js");

const R = (url, title, snippet, ctPos) => ({ url, title, snippet, ctPos });
const rows = () => [
  // degoog's merge order: the newer page from the other engine is merged first
  R("https://rumors.example/guide/zentaphone-anniversary", "Zentaphone 20th anniversary model: what we know", "Oct 5, 2026 · The anniversary Zentaphone is due next year", { Bing: 0 }),
  R("https://lensshop.example/3x-lens", "3x tele lens for Zentaphone", "Sep 22, 2019 ... a 3x lens for older Zentaphones", { Startpage: 0, Bing: 5 }),
  R("https://forum.example/r/zenta/1", "Do Zentaphones have a true 3x zoom?", "Mar 3, 2020 ... no, only the Pro has it", { Startpage: 1 }),
  R("https://zenta.example/compare", "Compare Zentaphone models", "3x optical zoom on Pro models", { Startpage: 2, Bing: 3 }),
  R("https://video.example/watch?v=1", "Zentaphone 14 3x zoom explained", "Jul 31, 2021 ... how 3x works", { Startpage: 3 }),
];

test("task 264: a newer page only another engine led with fills in after Google's order, never above it", () => {
  const r = { results: rows() };
  S.googleLead(r, "zentaphone 3x");
  const urls = r.results.map((x) => x.url);
  // Google's four come first in Google's order, untouched by their dates
  expect(urls.slice(0, 4)).toEqual(["https://lensshop.example/3x-lens", "https://forum.example/r/zenta/1", "https://zenta.example/compare", "https://video.example/watch?v=1"]);
  // the newer page stays on the page (it fills the gap after them), it is not dropped
  expect(urls).toContain("https://rumors.example/guide/zentaphone-anniversary");
  for (const k of ["dateBoost", "freshLead", "FRESHW"]) expect(S[k]).toBeUndefined();
});

test("task 264: the page plan shows the newer page too (nothing hidden for being off the zoom topic)", () => {
  const r = { results: rows() };
  S.googleLead(r, "zentaphone 3x");
  const p = C.planPage(r.results.map((x) => ({ ...x })), C.listCtx("zentaphone 3x", null, {}));
  expect(p.shown.map((x) => x.url)).toContain("https://rumors.example/guide/zentaphone-anniversary");
  expect(p.shown.length).toBe(5);
});
