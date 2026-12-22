// server/20-llmp.js: what the model probes share. Task 95's own probe (m95) was retired in v393 (task 162).
import { test, expect } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
const S = await import("../files/index.js");

const rs = [
  { t: "Golden Gate Bridge facts", s: "The Golden Gate Bridge opened in 1937. The main span is 1,280 m long.", u: "https://a.example.com/ggb" },
  { t: "Bridge towers", s: "The towers are 227 m tall.", u: "https://b.example.com/ggb" },
];
const ANS = "The Golden Gate Bridge opened in 1937. Its main span is 1,280 m long.";
const BAD = "The Golden Gate Bridge opened in 1937. It was designed by Leon Moisseiff.";

test("llpCheck counts the sentences the box's check would drop", () => {
  const r = { q: "golden gate bridge", rs };
  expect(S.llpCheck(r, ANS)).toMatchObject({ s: 2, d: 0 });
  expect(S.llpCheck(r, BAD)).toMatchObject({ s: 2, d: 1 });
});

test("llpRec keeps 20 distinct box searches, no more", () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/llp-`);
  S._setDegoog({}, dir); S._setVis("http://localhost:1"); S._l134Set({ idle: 0, poll: 20 });
  for (let i = 0; i < 25; i++) S.llpRec({ q: `golden gate bridge ${i % 22}`, rs, size: "short", f: "" });
  expect(JSON.parse(fs.readFileSync(`${dir}/llm-probe-1.json`, "utf8")).rec.length).toBe(20);
});
