// Task 358.1: on Windows check.sh counted the planned `skipIf(... || WIN)` skip of podmanstart.test.js as an unplanned one, so a clean run
// on the PC could never pass. check.sh must add those to the allowed skips there.
import { test, expect } from "bun:test";
import fs from "node:fs";

test("check.sh allows the tests that skip on Windows by plan", () => {
  const sh = fs.readFileSync(new URL("../check.sh", import.meta.url), "utf8");
  expect(sh).toMatch(/MINGW\*\|MSYS\*[^\n]*skipIf\(\.\*\|\| WIN\)/);
  const planned = fs.readdirSync(new URL("./", import.meta.url)).filter(f => f.endsWith(".test.js"))
    .filter(f => /test\.skipIf\(.*\|\| WIN\)/.test(fs.readFileSync(new URL(f, import.meta.url), "utf8")));
  expect(planned).toContain("podmanstart.test.js");
});
