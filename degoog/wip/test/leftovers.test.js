// The system before runner.js was deleted whole (2026-12-23). Nothing may still name its pieces: a doc or comment that does sends the
// next chat back to scripts that are gone.
import { test, expect } from "bun:test";
import { execSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

test("nothing in the repo names the deleted system", () => {
  const root = path.resolve(import.meta.dir, "../../.."), me = "degoog/wip/test/leftovers.test.js";
  const OLD = /\b(?:lane|release|ctl|shot)\.sh\b|\b(?:ctl|status|est|lanecost|guard|feedverify)\.py\b|times\.jsonl|reports-session|\bSTATUS\.md|\bNEXT\.md|\bPAUSED\.md|\bCONTROL(?:-MORE)?\.md|\bQUICKSTART\b|degoog-(?:ping|status)\.yml|degoog\/shipped|Start-Lanes|SendReports|lane-tN|--cloud\b|\bSNIPPETS(?:-1204)?\b|\bDESIGN\.md|\bPRINCIPLES\b|\bGATE(?:-ARCHIVE)?\b|\baudit\/|\bshared\.md\b/;
  // the design files, gate and audit records went into SPEC.md (2026-12-23): their names count as deleted too
  const SKIP = /^(?:icloud-app\/|limit breaker|memory cleanup|degoog\/wip\/(?:CUTS\.md|RESEARCH\.md|samples\.py))/;
  const files = execSync("git ls-files -co --exclude-standard", { cwd: root, encoding: "utf8" }).trim().split("\n").filter((f) => f !== me && !SKIP.test(f) && fs.existsSync(path.join(root, f)));
  expect(files.length).toBeGreaterThan(100); // it really looks
  const bad = files.flatMap((f) => {
    let t = fs.readFileSync(path.join(root, f), "utf8");
    // install.ps1 embeds the released copies of files/ in @'...'@ blocks; patch_installer.py rewrites them from files/ at each release, so only its own lines count
    if (f === "degoog/install.ps1") t = t.replace(/@'\r?\n[\s\S]*?\r?\n'@/g, (b) => b.replace(/[^\n]/g, ""));
    return t.includes("\0") ? [] : t.split("\n").flatMap((l, i) => (OLD.test(l) ? [`${f}:${i + 1}: ${l.match(OLD)[0]}`] : [])); });
  expect(bad).toEqual([]);
});
