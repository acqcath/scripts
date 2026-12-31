// v351 (updateIssue 2026-12-11 04:43): the self-check asked /sides after v350 removed it, so every install FAILed.
// Every route the self-check asks through the bridge must be a server route.
import { test, expect } from "bun:test";
import fs from "fs";
import { fromUrl } from "./winenv.js";
const dir = fromUrl("../files/", import.meta.url);
test("self-check: every bridge route it asks exists on the server", () => {
  const ck = fs.readFileSync(dir + "ctcheck.js", "utf8");
  const srv = fs.readdirSync(dir + "server").map((f) => fs.readFileSync(dir + "server/" + f, "utf8")).join("\n");
  const asked = [...new Set([...ck.matchAll(/bridge\("([a-z0-9]+)"/g)].map((m) => m[1]))];
  expect(asked.length).toBeGreaterThan(10);
  expect(asked.filter((r) => !srv.includes(`path: "/${r}"`))).toEqual([]);
});
// task 354: the self-check failed since v601 on the knowledge panel's photo, which task 348 cut: it asks only for what the
// card still has (a person's and a band's type, facts and Wikipedia text), and nothing for the cut photo
test("self-check: the knowledge panel check asks for a kept kind's facts, not the cut photo", () => {
  const ck = fs.readFileSync(dir + "ctcheck.js", "utf8"), kp = ck.split("\n").filter((l) => /\["Knowledge panel/.test(l));
  expect(kp.length).toBe(2);
  expect(kp.join("\n")).not.toMatch(/photo/);
  for (const t of ["person", "band"]) expect(kp.some((l) => l.includes(`j.kp.type === "${t}"`) && /facts\.length > 0/.test(l))).toBe(true);
});
