import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";

// task 290.1: the "DuckDuckGo on, once" block must not leave degoog's IndexedDB open (it blocked degoog's own open 30 s).
const src = readFileSync(new URL("../files/page/11-init.js", import.meta.url), "utf8");
const a = src.indexOf("// ===== DuckDuckGo on, once");
const block = src.slice(a, src.indexOf("})();", a) + 5);

function run(hasStore) {
  const log = { closed: 0, aborted: 0, upgrade: false };
  const db = { objectStoreNames: { contains: () => hasStore }, close() { log.closed++; },
    transaction() { const tx = { objectStore: () => ({ get: () => { const g = {}; setTimeout(() => { g.result = { "x-duckduckgo": false }; g.onsuccess?.(); setTimeout(() => tx.oncomplete?.(), 0); }, 0); return g; }, put() {} }) }; return tx; } };
  const open = { result: db, transaction: { abort() { log.aborted++; } } };
  const indexedDB = { open() { setTimeout(() => { if (!hasStore && open.onupgradeneeded) { log.upgrade = true; open.onupgradeneeded(); } else open.onsuccess?.(); }, 0); return open; } };
  const localStorage = { getItem: () => null, setItem() {} };
  new Function("indexedDB", "localStorage", block)(indexedDB, localStorage);
  return new Promise((r) => setTimeout(() => r(log), 30));
}

test("task 290.1: DuckDuckGo-once closes degoog's database after use", async () => {
  expect((await run(true)).closed).toBe(1);
});
test("task 290.1: DuckDuckGo-once creates no empty database in a fresh browser", async () => {
  const l = await run(false);
  expect(l.aborted).toBe(1);
});
