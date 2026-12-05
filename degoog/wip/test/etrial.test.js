import { test, expect } from "bun:test";
const S = await import("../files/index.js");
test("etrial keep rule + metrics", () => {
  const runs = { a: [{ ok: true, n: 10, ms: 300, keys: ["x", "y"] }, { ok: true, n: 10, ms: 500, keys: ["z"] }], b: [{ ok: true, n: 10, ms: 900, keys: ["x", "w"] }, { ok: false, n: 0, ms: 2000, keys: [] }] };
  const m = S.etrMetrics(runs, ["a"], 2);
  expect(m.b.new10).toBe(5); expect(m.b.err).toBe(0.5); expect(m.a.new10).toBe(15);
  expect(S.etrKeep(m.b, "forum")).toBe(false);
  expect(S.etrKeep({ new10: 1, err: 0, empty: 0.5, ms: 800 }, "forum")).toBe(true);
  expect(S.etrKeep({ new10: 1, err: 0, empty: 0.5, ms: 800 }, "web")).toBe(false);
  expect(S.etrKey("https://www.Example.com/a/?utm_source=x")).toBe("example.com/a");
});
