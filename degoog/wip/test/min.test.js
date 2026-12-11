import { test, expect } from "bun:test";
import fs from "fs";
// v330 (task 79): the installed page script is files/ct-page.min.js (minified copy of ct-page.js)
const src = fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8");
const min = fs.readFileSync(new URL("../files/ct-page.min.js", import.meta.url), "utf8");
test("min page script: same version header, parses, at most 65% of the source, names kept", () => {
  expect(min.split("\n")[0]).toBe(src.split("\n")[0]);
  expect(min).toContain(`"${/const CT_VER = "(v[\w.-]+)"/.exec(src)[1]}"`);
  expect(() => new Function(`const __PLUGIN_ID__="clean-titles";\n${min}`)).not.toThrow();
  expect(min.length).toBeLessThan(src.length * 0.65);
  for (const n of ["pslParse", "BOX_RANK"]) expect(min).toContain(n);
});
// v332 (task 92): the installed custom CSS is files/custom.min.css, custom.css with only comments and spaces removed
const css = fs.readFileSync(new URL("../files/custom.css", import.meta.url), "utf8");
const cmin = fs.readFileSync(new URL("../files/custom.min.css", import.meta.url), "utf8");
test("min custom css: same rules, at most 75% of the source, strings kept", () => {
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, "").replace(/;}/g, "}");
  expect(strip(cmin)).toBe(strip(css));
  expect(cmin.length).toBeLessThan(css.length * 0.75);
  expect(cmin).toContain('content:"·"');
  expect(cmin).toContain("ctEnter");
});
