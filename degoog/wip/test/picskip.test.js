// Task 343: the release check skips a picture check (headless render) only when nothing it draws from changed against main.
// Proved on a throwaway git copy of degoog: "main" is built and committed, then one made-up change at a time is built the way
// check.sh builds (another version number) and test/headless/changed.cjs is asked. A card's style, the page code and the
// server-shared answer code a card is drawn from must run it; a change to the PC job alone (or to nothing) must skip it.
import { test, expect, beforeAll, afterAll } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { python } from "./winenv.js";

const W = path.join(import.meta.dir, ".."), D = path.join(W, "..");
let T, base;
const run = (cmd, args, cwd, env = {}) => {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", env: { ...process.env, ...env } });
  if (r.error) throw r.error;
  return r;
};
const git = (...a) => { const r = run("git", ["-c", "user.name=t", "-c", "user.email=t@t.invalid", "-c", "core.autocrlf=false", ...a], T); if (r.status) throw new Error(`git ${a.join(" ")}: ${r.stderr}`); return r.stdout.trim(); };
const tw = () => path.join(T, "degoog", "wip");
const build = (v) => { const r = run(python(), ["build.py"], tw(), { CT_VERSION: v }); if (r.status) throw new Error(`build: ${r.stdout}${r.stderr}`); };
// one made-up change on top of main, built, then the check's own question for the cards run
const ask = (edit) => {
  git("checkout", "-q", "-f", base); git("clean", "-fdq");
  edit();
  build("v9999");
  const r = run(process.execPath, ["test/headless/changed.cjs", base], tw(), { CT_CASES: "python|golden gate bridge", CT_TABS: "web" });
  return { code: r.status, out: (r.stdout + r.stderr).trim() };
};
const edit = (rel, f) => { const p = path.join(T, "degoog", rel); fs.writeFileSync(p, f(fs.readFileSync(p, "utf8"))); };

beforeAll(() => {
  T = fs.mkdtempSync(path.join(os.tmpdir(), "ct-picskip-"));
  // this copy's own files (tracked and new, not ignored: no node_modules, no private rec/) and the PC job next to it
  const files = run("git", ["ls-files", "-co", "--exclude-standard"], W).stdout.split("\n").filter(Boolean);
  for (const f of files) { const s = path.join(W, f); if (!fs.existsSync(s) || fs.statSync(s).isDirectory()) continue; const d = path.join(tw(), f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(s, d); }
  fs.copyFileSync(path.join(D, "autoupdate-job.ps1"), path.join(T, "degoog", "autoupdate-job.ps1"));
  fs.writeFileSync(path.join(T, ".gitignore"), "node_modules/\n");
  git("init", "-q");
  build("v9998"); // main as GitHub leaves it: built with its own number
  git("add", "-A"); git("commit", "-q", "-m", "main");
  base = git("rev-parse", "HEAD");
}, 120000);
afterAll(() => { if (T) fs.rmSync(T, { recursive: true, force: true }); });

test("task 343: a change to a card's style runs the picture check", () => {
  const r = ask(() => edit("wip/files/custom.css", (s) => s.replace(".ct-kp { margin: 8px 0 20px;", ".ct-kp { margin: 8px 0 24px;")));
  expect(r.out).toContain("files/custom.css");
  expect(r.code).toBe(0);
}, 60000);

test("task 343: a change to the page code runs the picture check (through the built page script)", () => {
  const r = ask(() => edit("wip/files/page/02-list.js", (s) => `${s}\nconst ctTask343 = 1;\n`));
  expect(r.out).toContain("files/ct-page.js");
  expect(r.code).toBe(0);
}, 60000);

test("task 343: a change to server-shared answer code a card is drawn from runs the picture check", () => {
  // kpMatch is built into the server (files/index.js) and the page; the knowledge card is drawn from it
  const r = ask(() => edit("wip/files/answers/08-kp-glance.js", (s) => { expect(s).toContain("kpMatch"); return `${s}\nconst ctTask343b = 2;\n`; }));
  expect(r.out).toContain("files/ct-page.js");
  expect(r.code).toBe(0);
}, 60000);

test("task 343: a change to the PC job only (or to nothing) skips every picture check, saying why", () => {
  const r = ask(() => edit("autoupdate-job.ps1", (s) => `${s}\n# task 343\n`));
  expect(r.out).toMatch(/^skipped: the \d+ files it draws from \(.*files\/ct-page\.js.*files\/custom\.css.*\) are the same/);
  expect(r.code).toBe(3);
  // the version number build.py writes into the page script alone is no change
  expect(ask(() => {}).code).toBe(3);
}, 60000);

test("task 343: check.sh asks before each picture check and still runs tests, build and consist", () => {
  const s = fs.readFileSync(path.join(W, "check.sh"), "utf8");
  for (const n of ["render-cards", "render-cards2", "render-tabs", "render-same", "render-same2"]) expect(s).toMatch(new RegExp(`\\( pic ${n} `));
  expect(s).toContain("test/headless/changed.cjs");
  expect(s).toMatch(/\( stage tests /); expect(s).toMatch(/^stage build b$/m); expect(s).toMatch(/^stage consist /m);
});

test("task 343: two releases that add to FEATURES.md at the same place join without a clash", () => {
  git("checkout", "-q", "-f", base); git("clean", "-fdq");
  const add = (b, line) => { git("checkout", "-q", "-B", b, base); edit("wip/FEATURES.md", (s) => s.replace("\n## Results page\n", `\n${line}\n## Results page\n`)); git("commit", "-q", "-am", b); };
  add("one", "- one: a line a first task added"); add("two", "- two: a line a second task added");
  git("checkout", "-q", "one");
  git("merge", "-q", "--squash", "two"); // as GitHub's check joins a branch onto main
  const s = fs.readFileSync(path.join(tw(), "FEATURES.md"), "utf8");
  expect(s).toContain("- one: a line a first task added\n- two: a line a second task added\n");
  expect(s).not.toMatch(/^<{7}|^>{7}/m);
}, 60000);
