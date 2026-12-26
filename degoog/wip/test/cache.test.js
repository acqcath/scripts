// task 129 (audit U1/U5): the one bounded cache and the one route q rule
process.env.CT_NO_TIMERS = "1";
import { test, expect } from "bun:test";
import { Lru, memoHit, memoPut, shareRun, qOf, selfUrl } from "../files/index.js";

test("Lru keeps the n most recently used: a hit refreshes, one entry goes at a time (no clear-all)", () => {
  const m = new Lru(3);
  m.set("a", 1); m.set("b", 2); m.set("c", 3);
  expect(m.get("a")).toBe(1); // a is now newest
  m.set("d", 4);
  expect([...m.keys()]).toEqual(["c", "a", "d"]);
  m.set("c", 5); m.set("e", 6);
  expect(m.size).toBe(3);
  expect(m.has("a")).toBe(false);
  expect(m.get("c")).toBe(5);
  expect(m.get("zz")).toBe(undefined);
  expect(m instanceof Map).toBe(true);
});

test("memoPut keeps a value for ttl and a failure for 10 min only", () => {
  const m = new Lru(10), ttl = 3600000, t0 = 1e12;
  memoPut(m, "ok", { x: 1 }, ttl, t0);
  memoPut(m, "bad", null, ttl, t0);
  expect(memoHit(m, "ok", ttl, t0 + ttl - 1).v).toEqual({ x: 1 });
  expect(memoHit(m, "ok", ttl, t0 + ttl)).toBe(null);
  expect(memoHit(m, "bad", ttl, t0 + 599999)).not.toBe(null);
  expect(memoHit(m, "bad", ttl, t0 + 600000)).toBe(null);
  // a ttl shorter than 10 min keeps a failure no longer than a value
  memoPut(m, "s", null, 1000, t0);
  expect(memoHit(m, "s", 1000, t0 + 1000)).toBe(null);
});

test("shareRun: the same key asked during its run gets that run; a new run after it ends", async () => {
  let n = 0;
  const fn = async () => { n++; await new Promise((r) => setTimeout(r, 5)); return n; };
  const [a, b] = await Promise.all([shareRun("k", fn), shareRun("k", fn)]);
  expect([a, b, n]).toEqual([1, 1, 1]);
  expect(await shareRun("k", fn)).toBe(2);
  await expect(shareRun("e", async () => { throw new Error("x"); })).rejects.toThrow("x");
  expect(await shareRun("e", async () => 3)).toBe(3);
});

test("qOf: one q rule for every route (trimmed, 300 chars, the hook's bundle key); selfUrl", () => {
  const long = `  ${"a".repeat(400)}  `;
  expect(qOf(new URLSearchParams({ q: long }))).toBe("a".repeat(300));
  expect(qOf(new URLSearchParams({}))).toBe("");
  expect(qOf(new URLSearchParams({ x: " hi " }), "x")).toBe("hi");
  expect(selfUrl("/x")).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/x$/);
});
