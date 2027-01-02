import { test, expect } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";
import { createRequire } from "module";
const req = createRequire(import.meta.url);
const { TASKS, ORDINARY } = req("./writeup/tasks.cjs"), { count, RULES, ordinaryOk } = req("./writeup/count.cjs");
const base = JSON.parse(readFileSync(join(import.meta.dir, "writeup/baseline.json"), "utf8"));
const write = readFileSync(join(import.meta.dir, "writeup/write.txt"), "utf8");

// Task oneapp-writeup: 12 made-up write-up asks + the counters are the bar the fine-tuning trial and later versions have to beat.
test("task oneapp-writeup: 12 asks of four kinds, the counters tell a good write-up from the chat's old habits", () => {
  expect(TASKS.length).toBe(12);
  for (const k of ["lab", "reflection", "critique", "summary"]) expect(TASKS.filter((t) => t.kind === k).length).toBe(3);
  expect(TASKS.filter((t) => t.miss).length).toBe(4);
  expect(ORDINARY.length).toBeGreaterThanOrEqual(16);
  const good = write.slice(write.indexOf("## Aim"));
  const lab = { ...TASKS[0], q: "Lab write-up, first person: does the mass of a pendulum bob change its period? 50 g and 100 g bobs on a 1.0 m string, ten swings timed: 20.1 s and 20.2 s.", words: 120, pts: ["aim|wanted", "method|hung", "result", "conclu"], miss: null };
  const c = count(lab, good);
  for (const k of RULES) expect([k, c[k]]).toEqual([k, k === "missing_named" ? null : k === "no_made_numbers" ? false : true]); // the example in the how-to passes its own rules (its 0.1 s is worked out, so counted as a new number)
  const bad = "**Introduction**\n\nThis is a crucial experiment — not just a test, but a journey; we measured bob, string, and timer.\n\n- one\n- two";
  const b = count(lab, bad);
  for (const k of ["headings", "no_bold", "no_bullets", "no_em_dash", "no_semicolon", "no_not_but", "no_three_list", "no_stock", "length", "points"]) expect([k, b[k]]).toEqual([k, false]);
  expect(count({ ...TASKS[3] }, "## A\nI learned a lot.\n## B\nA table:\n|a|b|\n|---|---|\n|1|2|").table_only_results).toBe(false); // a table outside a lab's results
  expect(count({ ...TASKS[9], words: 10, pts: [] }, "## A\nOne.\n## B\nTwo (Smith et al., 2020).").no_made_source).toBe(false);
  expect(ordinaryOk("Boil it for six minutes.")).toBe(true);
  expect(ordinaryOk("## Eggs\nSix minutes.")).toBe(false);
});

test("task oneapp-writeup: the baseline the next version has to beat (write-up how-to on, both entries)", () => {
  for (const e of ["normal", "think"]) {
    const w = base[e + "_with"], wo = base[e + "_without"];
    expect(Object.keys(w.rules).sort()).toEqual([...RULES].sort());
    for (const k of ["headings", "no_bold", "no_em_dash"]) expect(w.rules[k][0]).toBeGreaterThan(wo.rules[k][0] + 10); // clearly helps
    expect(w.ordinary[0]).toBeGreaterThanOrEqual(wo.ordinary[0] - 3); // an ordinary question is not turned into a write-up (noise +-3)
    expect(base.judge[e + "_with"].acrossKinds).toBeGreaterThan(base.judge[e + "_without"].acrossKinds + 0.5);
  }
  // the how-to is short, says it is for write-ups only, and keeps the rules Alex named
  expect(write.length).toBeLessThan(3200);
  expect(write).toMatch(/only when the user asks you to write a document/);
  for (const w of [/em dashes/, /semicolons/, /not X but Y/, /lists of three/, /Never make up a source/, /missing/, /table only for results/]) expect(write).toMatch(w);
});
