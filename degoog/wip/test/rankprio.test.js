import { test, expect } from "bun:test";
import fs from "node:fs";
import { spawnSync } from "node:child_process";

const py = fs.readFileSync(new URL("../files/vision/app.py", import.meta.url), "utf8");
const rank = fs.readFileSync(new URL("../files/server/11-rank.js", import.meta.url), "utf8");

test("Web's /rank goes first in ct-vision's reranker queue", () => {
  const cls = py.slice(py.indexOf("class PrioLock"), py.indexOf("rlock = PrioLock()"));
  const code = `import asyncio\n${cls}
async def main():
    l = PrioLock(); out = []
    await l.acquire()
    async def w(name, p):
        await l.acquire(p); out.append(name); l.release()
    ts = [asyncio.create_task(w("images", 1)), asyncio.create_task(w("news", 1))]
    await asyncio.sleep(0.01)
    ts.append(asyncio.create_task(w("web", 0)))
    await asyncio.sleep(0.01)
    l.release()
    await asyncio.gather(*ts)
    print(",".join(out))
asyncio.run(main())
`;
  let out = "";
  for (const c of ["python3", "python", "py"]) { const r = spawnSync(c, ["-I", "-c", code], { encoding: "utf8" }); if (r.status === 0) { out = r.stdout.trim(); break; } }
  expect(out).toBe("web,images,news");
  expect(py).toContain("rlock.acquire(prio)");
});

test("Web's rank call asks for priority 0, other tabs 1", () => {
  expect(rank).toContain('p: type === "web" ? 0 : 1');
});
