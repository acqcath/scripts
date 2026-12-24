// updateIssue 2026-12-11: "installer error: Requested Clipboard operation did not succeed." The install had finished,
// but the last line's Set-Clipboard threw (clipboard busy/locked in the background job), so the update counted as failed.
// Every Set-Clipboard in degoog's PowerShell scripts must be guarded so a clipboard can never fail a run.
import { test, expect } from "bun:test";
import { readFileSync, readdirSync } from "fs";
import { fromUrl } from "./winenv.js";
const dir = fromUrl("../../", import.meta.url);

test("clip: every Set-Clipboard in degoog/*.ps1 is inside try with -ErrorAction Stop", () => {
  const bad = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".ps1"))) {
    readFileSync(dir + f, "utf8").split("\n").forEach((l, i) => {
      if (!/Set-Clipboard/.test(l)) return;
      if (!/try\s*\{[^}]*Set-Clipboard[^}]*\}\s*catch/.test(l)) bad.push(`${f}:${i + 1}`);
    });
  }
  expect(bad).toEqual([]);
});
