// Task 226 (task 159's exam, fixes 1 and 2): a quoted phrase, site: and an exact part number are honoured. Startpage
// sends nothing for a quoted phrase or site:, so loose Bing results filled the page, and Google's own order put a
// neighbouring part number from the same brand among the right ones (reranker 0.99). FAILS before task 226: no rule
// read them, every result below stayed. Made-up results shaped like the exam's rows 3, 5, 8, 13 and 113.
import { test, expect } from "bun:test";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");
const C = await import("../files/core.js");

const R = (url, title, snippet = "") => ({ url, title, snippet, score: 10, ctPos: {} });
const miss = (q, rs) => C.exactMiss(q, rs);

test("a part code 3+ of the first 10 hold is required; the rest fold, saying what they lack", () => {
  const rs = [R("https://ti.example/lm317", "LM317T datasheet"), R("https://a.example/x", "LM317 T pinout", "3-terminal regulator"),
    R("https://b.example/lm317t", "Voltage regulator pinout"), R("https://c.example/lm337", "LM337 pinout", "negative regulator"),
    R("https://d.example/lm350", "LM350T pinout")];
  expect(miss("LM317T pinout", rs)).toEqual(["", "", "", "without LM317T", "without LM317T"]);
  // spaces, dashes and dots never count; a trailing 1-2 letter suffix may be missing (LM317T -> LM317)
  expect(miss("AR05CA-LF datasheet", [R("https://a.example/1", "AR05CA LF"), R("https://b.example/ar05calf", "x"), R("https://c.example/2", "AR05CA-LF part"), R("https://d.example/3", "AR05CB-LF")]))
    .toEqual(["", "", "", "without AR05CA-LF"]);
  // held by fewer than 3 of the first 10: nothing is required (tyre-size and zip-code pages that were right stay)
  const two = [R("https://a.example/1", "LM317T"), R("https://b.example/2", "LM317T"), R("https://c.example/3", "adjustable regulator"), R("https://d.example/4", "regulator pins")];
  expect(miss("LM317T pinout", two)).toEqual(["", "", "", ""]);
  // a pure number only when the search has 2 or fewer other words
  const num = [R("https://a.example/22242", "Cardone 22242"), R("https://b.example/2", "22242 axle"), R("https://c.example/3", "22-242 shaft"), R("https://d.example/4", "Cardone 22243")];
  expect(miss("Cardone 22242", num)).toEqual(["", "", "", "without 22242"]);
  expect(miss("cardone axle shaft front left 22242", num)).toEqual(["", "", "", ""]);
  // an excluded code is not a required one
  expect(C.exactOf("regulator -LM317T").filter((c) => c.k === "c")).toEqual([]);
});

test("a quoted phrase and site: are required when any result holds them; held by none, all stay (SPEC 3)", () => {
  const rs = [R("https://a.example/1", "Raspberry Pi 5 undervoltage detected!"), R("https://b.example/2", "Pi 5 power issues", "Undervoltage-detected warning"),
    R("https://c.example/3", "NVMe boot on the Pi 5", "voltage too low")];
  expect(miss('raspberry pi 5 "undervoltage detected" nvme', rs)).toEqual(["", "", 'without "undervoltage detected"']);
  // exam row 3: no result holds the phrase -> nothing folds (the closest just show)
  expect(miss('"i luv argu"', [R("https://www.instagram.com/", "Instagram"), R("https://www.icloud.com", "iCloud")])).toEqual(["", ""]);
  // an excluded phrase is not a required one
  expect(C.exactOf('python -"pdf library"')).toEqual([]);
  const st = [R("https://www.tbray.org/ongoing/stifado", "Stifado"), R("https://realgreekrecipes.com/stifado", "Stifado"), R("https://blog.tbray.org/x", "stew")];
  expect(miss("stifado site:tbray.org", st)).toEqual(["", "not on tbray.org", ""]);
  // exam row 113: nothing on the site -> nothing folds
  expect(miss("stifado site:tbray.org", st.slice(1, 2))).toEqual([""]);
  // a search insisting on nothing: nothing changes
  expect(miss("lm317 regulator", rs)).toEqual(["", "", ""]);
});

test("server: the marks ride on the results; after the scores they carry -1 (out of every box and the AI answer)", () => {
  const rs = [R("https://ti.example/lm317", "LM317T datasheet"), R("https://a.example/x", "LM317T pinout"), R("https://b.example/lm317t", "pins"), R("https://c.example/lm337", "LM337 pinout")];
  rs.forEach((r) => { r.ctRel = 0.99; });
  const r = { results: rs };
  expect(S.exactFold(r, "LM317T pinout")).toBe(1);
  expect(rs[3].ctMiss).toBe("without LM317T");
  expect(rs[3].ctRel).toBe(0.99); // before the scores: marked only
  expect(S.exactFold(r, "LM317T pinout", true)).toBe(1);
  expect(rs.map((x) => x.ctRel)).toEqual([0.99, 0.99, 0.99, -1]);
  expect(rs.filter((x) => x.ctMiss).length).toBe(1);
  expect(r.ctAi).toBe(1);
  expect(r.results.length).toBe(4); // folded, never removed
});
