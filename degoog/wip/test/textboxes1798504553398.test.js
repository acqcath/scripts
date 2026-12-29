// Report r1798504553398: the ⚑ box's text box looked unlike the AI follow-up box. Every text box shares one look.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
const css = readFileSync(new URL("../files/custom.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (sel) => {
  const k = css.indexOf("\n" + sel + " {");
  if (k < 0) return "";
  const o = css.indexOf("{", k);
  return css.slice(o, css.indexOf("}", o));
};
test("flag text box and AI follow-up box share ring, page colour and focus", () => {
  const f = rule("#ct-flagbox textarea"), a = rule(".ct-aiw-ask");
  for (const r of [f, a]) {
    expect(r).toContain("inset 0 0 0 1px var(--border)");
    expect(r).toContain("background: var(--bg)");
  }
  expect(f).not.toContain("--border-light");
  expect(css).toContain("#ct-flagbox textarea:focus, .ct-aiw-ask:focus-within { box-shadow: inset 0 0 0 2px var(--primary); }");
});
