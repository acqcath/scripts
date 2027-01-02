// Task 349 (Alex: "bro shit is so repetitive in this thing. why so much of the same info"): every answer box says each
// thing once. Draws every kind of box the way the page does (the built ct-page.js's ansCard), from the card exam's
// searches, FEATURES.md's examples and test/repeats349.list.txt, at phone and PC width, and fails when a number, date or
// word stands in two places of one box in any form (5:00 = 5 minutes, Sat = Saturday) or a line is left empty.
// A needed repeat is listed in ALLOW with its reason. Kinds come from the code: every kind is drawn.
// Task 354: the live kinds too, from one public reply each (test/live354.json), and no text runs out of its box (R.cuts).
import { test, expect } from "bun:test";
import fs from "node:fs";
const R = require("./repeats349.js");
const W = new URL("..", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1");
const read = (p) => fs.readFileSync(W + p, "utf8");
const now = Date.parse("2026-11-23T10:00:00"); // a Monday
const fx = { date: "2026-11-20", rates: { USD: 1.08, GBP: 0.85, JPY: 160 } };
// [search (regex), fact, why the repeat is needed]
const ALLOW = [
  [/prime$/, "prime", "the head asks the question; the line names the next prime, another fact"],
  [/l\/100 ?km/, "100", "the unit's own name (L/100 km)"],
  [/password/, "*", "a random password can hold any number, also the length it is said to have"],
  [/^random number/, "*", "the range and a number drawn from it can meet by chance"],
  [/^html entities/, "26", "the same code written the ways a page takes it (&#38; hex &#x26; U+0026)"],
  [/^rot13/, "13", "the line says what the 13 of the name means"],
  [/^ascii/, "65", "HTML &#65; is the form typed in a page"],
  [/^lorem/, "*", "the text starts with its own name"],
  [/^unix timestamp/, "*", "the ISO form is the one a program takes, copied as is"],
  [/^chmod/, "*", "read / write / execute said for each group"],
  [/\d+\.\d+\.\d+\.\d+/, "*", "an address's parts (10.0.0.0 – 10.255.255.255)"],
  [/rgb|hsl|#[0-9a-f]{3}|random colou?r/i, "*", "a color's channels in each notation share numbers by chance"],
  // task 354: the live kinds
  [/^random date/, "*", "the range and a date drawn from it can meet by chance"],
  [/ stock$/, "close", "the last session's close (its time) and the day before's closing price are two facts"],
  [/^define serendipity$/, "chance", "a synonym can be a word one of the senses uses"],
  [/^\d{2}-?\d{3}$/, "15", "a course's number starts with its department's, so do its prerequisites'"],
  [/ supported$/, "3.9", "a cycle's newest release is numbered from the cycle (3.9 -> 3.9.25)"],
  [/^moon phase$/, "moon", "the next phase's name says moon (New moon)"],
  [/^public holidays/, "26", "two holidays on the 26th of two months"],
  [/^public holidays/, "monday", "two holidays on Mondays"],
  [/^who died today$/, "pope", "Wikipedia's line says what he was; two popes are two people"],
  [/^eiffel tower height$/, "tower", "Wikidata's line says what kind of thing the name is"],
];
const REC = JSON.parse(read("test/live354.json"));
// a recorded reply -> its box, by the page's own answer function for that kind (as page/09 does with the route's reply)
const liveBox = (p, { kind, q, d }) => {
  const L = p.live, at = REC.at;
  if (kind === "stk") return L.stkAnswer(d, { now: at });
  if (kind === "sports") return L.sportsAnswer(d, at);
  if (kind === "recipes") return p.CT.recipesAnswer(d);
  if (kind === "dict") return L.dictAnswer(d, L.dictQuery(q).mode);
  if (kind === "cmu") return L.cmuAnswer({ id: q, level: true, prof: false }, d.course, d.fces);
  if (kind === "version") return L.eolAnswer(L.eolQuery(q), d, at);
  if (kind === "const") return L.cstAnswer(L.cstQuery(q), d);
  if (kind === "cal") return L.calAnswer(L.calQuery(q), d);
  if (kind === "fact") return L.wdAnswer(L.wdQuery(q), d, at);
  if (kind === "food") return L.foodAnswer(L.foodQuery(q), { f: d });
  throw new Error(`no box for ${kind}`);
};
const searches = () => {
  const qs = new Set(read("test/repeats349.list.txt").split("\n").map((x) => x.trim()).filter(Boolean));
  const ex = /CX_TEXT = `([\s\S]*?)`/.exec(read("files/server/21d-exam.js"))[1];
  for (const l of ex.split("\n")) if (l && l[0] !== "#" && l[0] !== "-") qs.add(l.split("|")[0]);
  for (const x of read("FEATURES.md").matchAll(/["`]([^"`\n]{2,60})["`]/g)) qs.add(x[1]);
  return [...qs];
};
const wxData = () => ({
  place: "Pittsburgh, PA", at: now,
  now: { t: "2026-11-23T10:00", c: 5, feels: -5, code: 3, day: 1 },
  hours: Array.from({ length: 24 }, (_, i) => ({ t: `2026-11-${i < 14 ? 23 : 24}T${String((11 + i) % 24).padStart(2, "0")}:00`, c: 4 + (i % 5), code: 3, p: 0, day: 1 })),
  days: Array.from({ length: 7 }, (_, i) => ({ d: `2026-11-${23 + i}`, hi: 7 + i, lo: -2 + i, code: 3, p: 0 })),
});
const bad = [], drawn = new Set();
const check = (p, q, a, w) => {
  const box = p.ansCard(a); p.win.document.body.append(box);
  for (const c of R.cuts(box, p.win, w)) bad.push(`${a.kind} "${q}" at ${w} px: cut off, ${c}`);
  drawn.add(a.kind);
  for (const [f, where] of R.repeats(box)) if (!ALLOW.some(([re, fa]) => re.test(q) && (fa === "*" || fa === f))) bad.push(`${a.kind} "${q}": "${f}" in ${where.map((x) => `"${x}"`).join(" and ")}`);
  for (const el of box.querySelectorAll(".ct-ans-detail, .ct-ch-d, .ct-cv-rule")) if (!el.textContent.trim()) bad.push(`${a.kind} "${q}": an empty line (${el.className})`);
  box.remove();
};
test("task 349/354: every answer box says each thing once, live ones too, no empty line, nothing cut off (phone and PC)", () => {
  for (const w of [390, 1280]) {
    const p = R.page(w);
    for (const q of searches()) {
      let a; try { a = p.answer(q, now, { fx }); } catch { a = null; }
      if (a && !/github/i.test(a.label || "")) check(p, q, a, w);
    }
    check(p, "weather pittsburgh", p.wx(wxData()), w);
    for (const r of REC.live) { const a = liveBox(p, r); if (!a || a.kind !== r.kind) bad.push(`${r.kind} "${r.q}": the recorded reply drew no box`); else check(p, r.q, a, w); }
  }
  expect(bad).toEqual([]);
  // kinds from the code: each is drawn here (task 354: no kind left unchecked)
  const kinds = new Set([...fs.readdirSync(W + "files/answers").map((f) => read(`files/answers/${f}`)).join("\n").matchAll(/kind: "([a-z]+)"/g)].map((m) => m[1]));
  const missing = [...kinds].filter((k) => !drawn.has(k));
  expect(missing).toEqual([]);
}, 60000);
test("task 373.1: a random password holding its own length (16) is not a repeat, whatever the draw", () => {
  const p = R.page(390), a = p.answer("random password 16", now);
  a.value = "k16Xq!9#mZr2@vTb";
  const box = p.ansCard(a); p.win.document.body.append(box);
  expect(R.repeats(box).map(([f]) => f)).toContain("16"); // the box does repeat it, so the search must be allowed
  expect(ALLOW.some(([re, fa]) => re.test("random password 16") && (fa === "*" || fa === "16"))).toBe(true);
});
test("task 349: the timer's corner says its state, the timer has no line under the clock", () => {
  const p = R.page(390);
  const box = p.ansCard(p.answer("timer 5 minutes", now)); p.win.document.body.append(box);
  expect(R.pieces(box)).toEqual(["Timer", "5:00"]);
  expect(box.querySelector(".ct-ch-d")).toBe(null);
  const c = p.answer("countdown to jan 1", now);
  expect(c.detail).toBe("Friday · 12:00 AM your time");
  expect(p.answer("sqrt 144", now).detail).toBe("sqrt 144");
});
test("stock box: the after-hours price is always there, on its own line on a phone", () => {
  const p = R.page(390), d = structuredClone(REC.boxes ? REC.boxes.find((b) => b.kind === "stk").d : Object.values(REC).flat().find((b) => b && b.kind === "stk").d);
  Object.assign(d, { open: false, ext: { price: d.price * 1.01, label: "After hours" } });
  const box = p.ansCard(p.live.stkAnswer(d, { now: REC.at })), m = box.querySelector(".ct-stk-meta");
  expect(m.textContent).toMatch(/^At close: .+ · After hours [\d.,]+ ▲/);
  expect(m.classList.contains("ct-fit")).toBe(false); // .ct-fit drops the items that don't fit
  expect(read("files/custom.css")).toMatch(/\.ct-stk-m \{ display: block; \}/);
});
test("person box: the line under the name and the rows never say the same thing (taylor swift, 2026-12-31)", () => {
  const { CT } = R.page(390), c = (what, facts) => { const g = CT.glanceClean({ name: "X Y", what, facts: facts.map(([k, v]) => ({ k, v })) }); return [g.what, g.facts.map((f) => `${f.k}: ${f.v}`)]; };
  expect(c("American singer-songwriter (born 1989)", [["Born", "Dec 13, 1989"], ["Known for", "singer-songwriter, singer"]])).toEqual(["American singer-songwriter", ["Born: Dec 13, 1989"]]);
  expect(c("German-born theoretical physicist (1879–1955)", [["Born", "Mar 14, 1879"], ["Died", "Apr 18, 1955"], ["Known for", "special relativity, general relativity"]])).toEqual(["German-born theoretical physicist", ["Born: Mar 14, 1879", "Died: Apr 18, 1955", "Known for: special relativity, general relativity"]]);
  expect(c("English actor (born 1970)", [["Known for", "actor, film director"]])).toEqual(["English actor (born 1970)", ["Known for: film director"]]);
});
// Task 351 (every box drawn at 390 and 1280 px and looked at): a line breaks between its items, never inside one; the line
// under an answer says how it was worked out, not the answer again at more digits; a lone die has no line under it.
test("task 351: answer lines break between items, no answer said twice at two roundings", () => {
  const p = R.page(390), at = Date.parse("2026-12-31T12:00:00");
  const draw = (a) => { const b = p.ansCard(a); p.win.document.body.append(b); return b; };
  const nw = (b, sel) => [...b.querySelectorAll(`${sel} .ct-nw`)].map((x) => x.textContent);
  // a date beside its calendar: "Wednesday, / June 9, 2027", never "June / 9"
  const d = draw(p.answer("2027-06-09", at));
  expect(nw(d, ".ct-ans-value")).toEqual(["June 9,"]);
  expect(d.querySelector(".ct-ans-value").textContent).toBe("Wednesday, June 9, 2027");
  // a detail's items stay whole: "interest 382,633.47", not "interest / 382,633.47"
  const m = draw(p.answer("mortgage 300000 at 6.5% 30 years", at));
  expect(nw(m, ".ct-ans-detail")).toContain("interest 382,633.47");
  expect(m.querySelector(".ct-ans-detail").textContent).toBe(p.answer("mortgage 300000 at 6.5% 30 years", at).detail);
  // a year range in a long line is one word: "(2005–2013)"
  const died = REC.live.find((r) => r.q === "who died today");
  const pope = draw(liveBox(p, died));
  for (const x of pope.querySelector(".ct-ans-detail").textContent.match(/\(?\d{4}–\d{4}\)?,?/g) || []) expect(nw(pope, ".ct-ans-detail")).toContain(x);
  // a power is written as one: 10⁻³⁴, not "10^−34"
  const h = draw(liveBox(p, REC.live.find((r) => r.q === "planck constant")));
  expect(h.querySelector(".ct-ans-value sup").textContent).toBe("−34");
  expect(h.querySelector(".ct-ans-value").textContent).not.toContain("^");
  // the line under an answer is how it was worked out, not the answer at more digits
  expect(p.answer("area of a circle radius 5", at).detail).toBe("π × 5²");
  expect([...R.facts("78.539816")]).toContain("≈78.540");
  expect([...R.facts("π × 5² = 78.5398163397")]).toContain("≈78.540");
  expect(JSON.stringify(p.answer("ppi of 27 inch 4k", at))).not.toContain("pixels per inch");
  // one die: "1d6" in the corner, no "d6" under the number
  const die = draw(p.answer("roll a die", at));
  expect(die.querySelector(".ct-ch-d")).toBe(null);
  // USDA's own name for the food isn't said again in another number ("Bananas, raw" under "Banana, raw")
  const f = liveBox(p, REC.live.find((r) => r.kind === "food"));
  expect(f.parts.some((x) => /banana/i.test(x))).toBe(false);
});
test("task 359.1: the page's clock is fixed, so a countdown at 4:12:22 left does not fail the repeats check",()=>{
  const { setSystemTime } = require("bun:test");
  try {
    setSystemTime(new Date(2026, 11, 31, 19, 47, 38)); // 4:12:22 to midnight
    const p = R.page(390), a = p.answer("countdown to jan 1", now), b = p.ansCard(a); p.win.document.body.append(b);
    expect(b.querySelector(".ct-ch-v").textContent).toBe("38 days 14:00:00"); // from the fixed clock, not the real one
    expect(R.repeats(b)).toEqual([]);
  } finally { setSystemTime(); }
});
