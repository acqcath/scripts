// Task 344.6.1: check.sh's skip rule counts the tests that skip on Windows by design (podmanstart's podman.exe test), on Windows only.
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const sh = fs.readFileSync(path.join(import.meta.dir, "..", "check.sh"), "utf8");

test("task 344.6.1: the skip rule allows the tests that skip on Windows by design, there only", () => {
  const line = sh.split(/\r?\n/).find((l) => /MINGW\*\|MSYS\*/.test(l)) || "";
  expect(line).toContain("uname -s");
  expect(line).toContain("test.skipIf(.*WIN)");
  expect(line).toMatch(/rec=\$\(\(rec \+/);
  const t = fs.readFileSync(path.join(import.meta.dir, "podmanstart.test.js"), "utf8");
  expect(t).toMatch(/test\.skipIf\(!have \|\| WIN\)/);
});
