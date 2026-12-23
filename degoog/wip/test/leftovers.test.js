// The system before runner.js was deleted whole (2026-12-23). Nothing may still name its pieces: a doc or comment that does sends the
// next chat back to scripts that are gone.
import { test, expect } from "bun:test";
import { execSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

test("nothing in the repo names the deleted system", () => {
  const root = path.resolve(import.meta.dir, "../../.."), me = "degoog/wip/test/leftovers.test.js";
  const OLD = /\b(?:lane|release|ctl|shot)\.sh\b|\b(?:ctl|status|est|lanecost|guard|feedverify)\.py\b|times\.jsonl|reports-session|\bSTATUS\.md|\bNEXT\.md|\bPAUSED\.md|\bCONTROL(?:-MORE)?\.md|\bQUICKSTART\b|degoog-(?:ping|status)\.yml|degoog\/shipped|Start-Lanes|SendReports|lane-tN|--cloud\b/;
  // history kept word for word: Alex's own design talks and the old gate and audit records (they go with the documents' merge)
  const SKIP = /^(?:\.github\/workflows\/degoog-(?:ping|status)\.yml|icloud-app\/|limit breaker|memory cleanup|degoog\/wip\/(?:audit\/|GATE|SNIPPETS|CUTS\.md|PRINCIPLES\.md|RESEARCH\.md|samples\.py))/;
  const files = execSync("git ls-files -co --exclude-standard", { cwd: root, encoding: "utf8" }).trim().split("\n").filter((f) => f !== me && !SKIP.test(f) && fs.existsSync(path.join(root, f)));
  expect(files.length).toBeGreaterThan(100); // it really looks
  const bad = files.flatMap((f) => { const t = fs.readFileSync(path.join(root, f), "utf8"); return t.includes("\0") ? [] : t.split("\n").flatMap((l, i) => (OLD.test(l) ? [`${f}:${i + 1}: ${l.match(OLD)[0]}`] : [])); });
  expect(bad).toEqual([]);
});
