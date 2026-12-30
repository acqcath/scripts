// Task 233: every control and surface takes its colour from the one blue-tinted palette; no neutral gray (the old #45475a /
// #313244 fills on the search bar, pills, chips, buttons) in any rule, on any tab, phone or PC.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../files/custom.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rgb = (c) => {
  let m = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) { let h = m[1]; if (h.length === 3) h = [...h].map((x) => x + x).join(""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  m = c.match(/^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/);
  return m ? [+m[1], +m[2], +m[3]] : null;
};
const sat = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === mn ? 0 : (mx - mn) / (mx + mn > 255 ? 510 - mx - mn : mx + mn); };

test("no control, fill or border keeps an odd gray", () => {
  const bad = [];
  // property: value pairs for fills, borders, outlines and the palette's own surface variables
  for (const m of css.matchAll(/(?:^|[;{\s])((?:background(?:-color)?|border(?:-[a-z]+)*|outline(?:-color)?|--(?:bg|border|search-bar-bg|btn-bg|modal-footer)[a-z-]*))\s*:\s*([^;}]+)/g)) {
    for (const c of m[2].matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi)) {
      const v = rgb(c[0]);
      if (!v) continue;
      const mx = Math.max(...v);
      if (mx <= 20 || Math.min(...v) >= 235) continue; // black shadows/overlays and white ink
      if (sat(v) < 0.2) bad.push(`${m[1]}: ${c[0]}`);
    }
  }
  expect(bad).toEqual([]);
});

test("the search bar and pills use the palette's tokens", () => {
  const root = css;
  for (const k of ["--search-bar-bg", "--search-bar-bg-hover", "--btn-bg", "--bg-light", "--bg-hover", "--border"]) {
    const m = root.match(new RegExp(k + String.raw`\s*:\s*(#[0-9a-f]{6})`, "i"));
    expect(m, k).toBeTruthy();
    expect(sat(rgb(m[1])), k).toBeGreaterThanOrEqual(0.2);
  }
});

// Report 1798654817239: "this depressing gray everywhere": the muted TEXT (labels, tabs, cites) and the weather cloud icons were
// still gray (#9399b2, #a6adc8) because the guard above looked at fills and borders only. Text, icons and fills all stay tinted.
test("muted text and icon colours are tinted too, not gray", () => {
  const bad = [];
  const weather = readFileSync(new URL("../files/page/09g-weather.js", import.meta.url), "utf8");
  const src = css + "\n" + [...weather.matchAll(/(?:fill|stroke)="(#[0-9a-f]{6})"/gi)].map((m) => `fill:${m[1]};`).join("");
  for (const m of src.matchAll(/(?:^|[;{\s])((?:color|fill|stroke|--text[a-z-]*))\s*:\s*([^;}]+)/g)) {
    for (const c of m[2].matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi)) {
      const v = rgb(c[0]);
      if (!v || Math.max(...v) <= 20 || Math.min(...v) >= 235) continue;
      if (sat(v) < 0.3) bad.push(`${m[1]}: ${c[0]}`);
    }
  }
  expect(bad).toEqual([]);
});
