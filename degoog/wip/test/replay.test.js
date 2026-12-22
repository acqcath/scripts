// Task 88 (Alex 2026-12-11, ranking rework): the permanent replay check. Every row of test/replay.js (one per past
// ranking complaint + unlike searches) must have its wanted result where it belongs in the server's order, and the
// page plan must never reorder what the server sent. A push that breaks a row, or a page sort, fails the release.
import { test, expect } from "bun:test";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");
const C = await import("../files/core.js");
const { REPLAY, hits, fresh } = await import("./replay.js");

test("replay: every row's wanted result leads in the server's order", () => {
  const miss = [];
  for (const row of REPLAY) { const r = fresh(row); S.googleLead(r, row.q); S.answerFirst(r, row.q); if (!hits(row, r.results)) miss.push(`${row.id}: ${r.results.map((x) => x.url).join(" ")}`); }
  expect(miss).toEqual([]);
  expect(REPLAY.length).toBeGreaterThanOrEqual(18);
});

test("replay: pushes left = named site + anti-SEO; nothing else moves Google's order", () => {
  expect(Object.keys(S.LEADW)).toEqual(["nav", "seo"]);
  for (const k of ["FORUMW", "relLead", "RELW", "RELD"]) expect(S[k]).toBeUndefined(); // task 152: probe m89 relLead 11 wins / 15 losses
  for (const k of ["seoListed", "seoSigns"]) expect(typeof S[k]).toBe("function");
  // Google's order in, Google's order out, whatever the other engines, stored rules or snippets say
  for (const row of REPLAY.filter((x) => !/site|brand|desmos|tailscale|pictures|silent|anti-SEO/i.test(x.id))) {
    const r = fresh(row); S.googleLead(r, row.q);
    const g = r.results.filter((x) => typeof x.ctPos.startpage === "number").map((x) => x.ctPos.startpage);
    expect(g).toEqual([...g].sort((a, b) => a - b));
  }
});

test("replay: the page plan never reorders (Hide drops, caps fold, order kept)", () => {
  const items = [
    { url: "https://a.example/1", title: "A one", snippet: "x1" }, { url: "https://www.reddit.com/r/x/comments/1/a/", title: "R", snippet: "x2" },
    { url: "https://desmos.com/calculator", title: "Desmos", snippet: "x3" }, { url: "https://b.example/2", title: "B", snippet: "x4" },
    { url: "https://c.example/3", title: "C", snippet: "x5" },
  ];
  // stored Prefer/Lower (from before task 88) on the page's copy: ignored, only Hide counts
  const ctx = C.listCtx("desmos", null, { "reddit.com": "prefer", "a.example": "lower", "c.example": "hide" });
  const p = C.planPage(items.map((x) => ({ ...x })), ctx);
  expect(p.shown.map((r) => r.url)).toEqual(items.filter((x) => !/c\.example/.test(x.url)).map((x) => x.url));
  expect(p.hidden.map((r) => r.url)).toEqual(["https://c.example/3"]);
});

test("replay: answerFirst fires only on its complaint row; the personal order moves nothing without a profile that passed its own replay gate", () => {
  const fired = [];
  for (const row of REPLAY) {
    const r = fresh(row); S.googleLead(r, row.q);
    const before = r.results.map((x) => x.url);
    expect(S.persLive(r, row.q, { type: "web", page: 1 })).toBe(null);
    expect(r.results.map((x) => x.url)).toEqual(before);
    if (S.answerFirst(r, row.q)) fired.push(row.id);
  }
  expect(fired.length).toBe(1); expect(fired[0]).toMatch(/task 58/);
});
