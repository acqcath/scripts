// task 299: the self-check called the text models failed in the first minute after a restart; it now waits (<= 2 min).
import { test, expect } from "bun:test";
import fs from "node:fs";
const CK = fs.readFileSync(new URL("../files/ctcheck.js", import.meta.url), "utf8");
const fn = new Function(CK.match(/async function visionReady[\s\S]*?\n}\n/)[0] + "; return visionReady;")();
test("self-check waits for ct-vision to become ready, then checks once", async () => {
  let n = 0, slept = 0;
  const r = await fn(async () => { if (++n < 5) throw new Error("refused"); return { ok: true, embed: "m" }; }, async (t) => { slept += t; }, 120000, 3000);
  expect(r.ok).toBe(true); expect(n).toBe(5); expect(r.waited).toBe(12000); expect(slept).toBe(12000);
});
test("self-check: a service never ready fails after 2 min with the reason", async () => {
  let slept = 0;
  const r = await fn(async () => ({ ok: true, embed: "" }), async (t) => { slept += t; }, 120000, 3000);
  expect(r.ok).toBe(false); expect(slept).toBe(120000); expect(r.why).toContain("embed model not loaded");
  const d = await fn(async () => { throw new Error("refused"); }, async () => {}, 6000, 3000);
  expect(d.ok).toBe(false); expect(d.why).toContain("refused");
});
test("self-check no longer asks ct-vision for routes the 35B layout removed", () => {
  const py = fs.readFileSync(new URL("../files/vision/app.py", import.meta.url), "utf8");
  for (const [, p] of CK.matchAll(/post\("(\/[a-z]+)"/g)) expect(py).toContain(`"${p}"`);
  expect(CK).not.toContain("Image AI alike");
  expect(CK).not.toMatch(/post\("\/(score|near)"/);
});
