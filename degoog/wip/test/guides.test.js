// 2026-12-27: DG.md still said to queue brainstorm reports by themselves after Alex had made them talk-first, and a chat followed it.
// What a guide may no longer say. Something replaced or a rule changed = its old words go here, in the same release.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
const GONE = [
  [/not queued yet/i, "reports without Fix now are talked over with Alex first (2026-12-27)"],
  [/ct-llm\b/, "the 35B runs in Basalt on Windows (v514)"],
  [/Qwen3-1\.7B/, "the small chat model is gone (v514)"],
  [/gh-token\.txt/, "the PC opens a sign-in window itself (v525)"],
  [/[\r\n]unner`/, "a broken path: clean-titles\\runner"],
];
const top = path.join(import.meta.dir, "..", "..", "..");
test("the guides chats work from say nothing that no longer holds", () => {
  const bad = [];
  for (const f of ["CLAUDE.md", "degoog/wip/DG.md", "degoog/wip/CODE.md", "degoog/wip/FEATURES.md"]) {
    const s = fs.readFileSync(path.join(top, f), "utf8");
    for (const [re, now] of GONE) if (re.test(s)) bad.push(`${f} still says ${re}: ${now}`);
  }
  expect(bad).toEqual([]);
});
