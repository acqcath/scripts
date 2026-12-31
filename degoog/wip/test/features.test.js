// FEATURES.md is the plain-language feature list (task 131). This keeps it true: every named place exists,
// every guard test still exists, and every code module belongs to a feature (a new module needs an entry).
import { test, expect } from "bun:test";
import { readFileSync, readdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const W = join(dirname(fileURLToPath(import.meta.url)), "..");
const doc = readFileSync(join(W, "FEATURES.md"), "utf8");
// a sparse checkout may lack a top-level folder outside wip (cleanup/): its places cannot be checked there
const outside = (f) => f.startsWith("../../") && !existsSync(join(W, "..", "..", f.split("/")[2]));
const refs = (kind) => {
  const out = [];
  for (const line of doc.split("\n")) {
    if (!line.startsWith(`- ${kind}:`)) continue;
    for (const m of line.matchAll(/`([^`]+?) :: ([^`]*)`/g)) out.push({ file: m[1], text: m[2].trim() });
  }
  return out;
};
const features = doc.split(/^### /m).slice(1);

test("features: every Where file exists and holds its name", () => {
  const bad = [];
  for (const r of refs("Where")) {
    if (outside(r.file)) continue;
    const p = join(W, r.file);
    if (!existsSync(p)) { bad.push(`${r.file}: missing`); continue; }
    if (r.text && !readFileSync(p, "utf8").includes(r.text)) bad.push(`${r.file}: no "${r.text}"`);
  }
  expect(bad).toEqual([]);
});

test("features: every Guard test file exists and still holds its test name", () => {
  const bad = [];
  for (const r of refs("Guard")) {
    if (outside(r.file)) continue;
    const p = join(W, r.file);
    if (!existsSync(p)) { bad.push(`${r.file}: missing`); continue; }
    if (r.text && !readFileSync(p, "utf8").includes(r.text)) bad.push(`${r.file}: no "${r.text}"`);
  }
  expect(bad).toEqual([]);
});

test("features: every feature names Where, Guard, Does, Always true and a Gap line", () => {
  const bad = [];
  for (const f of features) {
    const name = f.split("\n")[0];
    for (const k of ["Does", "Always true", "Where", "Guard", "Gap"]) if (!f.includes(`- ${k}:`)) bad.push(`${name}: no ${k}`);
    if (/- Gap: (?!none)/.test(f) === false && !/- Gap: none/.test(f)) bad.push(`${name}: Gap unclear`);
  }
  expect(bad).toEqual([]);
});

test("features: every server module, page module, core.js and answers.js belongs to a feature", () => {
  const named = new Set(refs("Where").map((r) => r.file));
  const need = [
    ...readdirSync(join(W, "files/server")).filter((f) => f.endsWith(".js")).map((f) => `files/server/${f}`),
    ...readdirSync(join(W, "files/page")).filter((f) => f.endsWith(".js")).map((f) => `files/page/${f}`),
    ...readdirSync(join(W, "files/answers")).filter((f) => f.endsWith(".js")).map((f) => `files/answers/${f}`),
    "files/core.js",
  ];
  expect(need.filter((f) => !named.has(f))).toEqual([]);
});
