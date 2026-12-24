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
