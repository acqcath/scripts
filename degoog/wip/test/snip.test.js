// task 240 (Alex 2026-12-24: "screen all the snippet types to make sure they only show up at useful times and also that
// the snippets themselves actually display useful info at all times"): the full list of top-box types, every row of the
// types the words decide, and cardUseful's rules (the one gate the page and the PC's exam share)
import { test, expect } from "bun:test";
import fs from "node:fs";
import * as A from "../files/answers.js";
import * as S from "../files/index.js";
const now = Date.parse("2026-11-23T10:00:00"), fx = { rates: { USD: 1.08, GBP: 0.85, JPY: 160, CAD: 1.47, INR: 90 } };
const parse = (t) => { const out = {}; let k = ""; for (const l of t.split("\n").map((x) => x.trim()).filter((x) => x && !x.startsWith("# task"))) { if (l.startsWith("# ")) { k = l.slice(2); out[k] = []; } else out[k].push({ q: l.replace(/^-/, "").split("|")[0], must: !l.startsWith("-") }); } return out; };
const WORDS = parse(fs.readFileSync(new URL("./snip-rows.txt", import.meta.url), "utf8"));
const LIVE = Object.fromEntries(Object.entries(S.CX_SET).map(([k, r]) => [k, r.map((x) => ({ q: x.q, must: !!x.want }))]));

test("snip list: every card kind the code can draw has a type, every type its rows (8 must show, 12 look-alikes)", () => {
  const src = [...fs.readdirSync("files/answers").map((f) => `files/answers/${f}`), ...fs.readdirSync("files/page").filter((f) => /^09/.test(f)).map((f) => `files/page/${f}`)];
  const kinds = new Set([...Object.keys(A.CARD_KINDS), "repo", "package", "paper"]);
  for (const f of src) for (const m of fs.readFileSync(f, "utf8").matchAll(/kind: ?"([a-z0-9_-]+)"/g)) kinds.add(m[1]);
  kinds.delete("info"); // a fact card in the answer spot: its own kind's type (snipTypeOf(info) = a.from's)
  const typed = new Set(A.SNIP_TYPES.flatMap((t) => t.k));
  expect([...kinds].filter((k) => !typed.has(k))).toEqual([]);
  for (const t of A.SNIP_TYPES) {
    const rows = t.how === "words" ? WORDS[t.t] : LIVE[t.t];
    expect([t.t, !!rows, rows && rows.filter((r) => r.must).length >= 8, rows && rows.filter((r) => !r.must).length >= 12]).toEqual([t.t, true, true, true]);
  }
  expect(Object.keys(LIVE).filter((k) => !A.SNIP_TYPES.some((t) => t.t === k && t.how === "live"))).toEqual([]);
  const qs = Object.values(LIVE).flat().map((r) => r.q);
  expect(qs.filter((q, i) => qs.indexOf(q) !== i)).toEqual([]);
});
test("snip rows: every type the words decide shows on all its rows and on none of its look-alikes", () => {
  const bad = [];
  for (const [t, rows] of Object.entries(WORDS)) for (const r of rows) {
    const got = A.snipWord(r.q, now, fx), ok = t === "ai" ? (r.must ? got === "" : got !== "") : r.must ? got === t : got !== t;
    if (!ok) bad.push(`${t} ${r.must ? "must" : "look"}: ${r.q} = ${got || "-"}`);
  }
  expect(bad).toEqual([]);
});
test("snip rows: the live types' word gate (the PC's exam rows) asks only on its own rows", () => {
  const bad = [];
  for (const t of A.SNIP_TYPES.filter((x) => x.gate)) for (const r of LIVE[t.t]) { const got = A.snipWord(r.q, now, fx); if (r.must ? got !== t.t : got === t.t) bad.push(`${t.t} ${r.must ? "must" : "look"}: ${r.q} = ${got || "-"}`); }
  expect(bad).toEqual([]);
});
// cardUseful: one test per rule
const at = now - 3600e3, o = { now, at };
const film = (facts, name = "Heat") => ({ kind: "film", name, what: "1995 film by Michael Mann", facts: facts.map(([k, v]) => ({ k, v })) });
const ok3 = [["Released", "Dec 15, 1995"], ["Director", "Michael Mann"], ["Length", "2 hr 50 min"]];
test("cardUseful about: a card about another thing than the search does not show", () => {
  expect(A.cardUseful(film(ok3), "heat movie", o)).toBe("");
  expect(A.cardUseful(film(ok3), "heat index", o)).toBe("");
  expect(A.cardUseful(film(ok3, "Collateral"), "heat index", o)).toBe("not about it");
  expect(A.cardUseful(film(ok3, "Heat"), "heaat movie", o)).toBe(""); // a typo away
});
test("cardUseful facts: 3+ facts (fewer fields: all of them); a fact said under the name counts once, the name itself never", () => {
  expect(A.cardUseful(film(ok3.slice(0, 2)), "heat", o)).toBe("2 facts");
  expect(A.cardUseful({ kind: "medication", name: "Ibuprofen", what: "drug", facts: [{ k: "Used for", v: "pain" }] }, "ibuprofen", o)).toBe("1 facts");
  expect(A.cardUseful({ kind: "medication", name: "Ibuprofen", what: "drug", facts: [{ k: "Used for", v: "pain" }, { k: "Side effects", v: "nausea" }] }, "ibuprofen", o)).toBe("");
  const place = (f) => ({ kind: "place", name: "Iceland", what: "island country", facts: f.map(([k, v]) => ({ k, v })) });
  expect(A.cardUseful(place([["Country", "Iceland"], ["Population", "387,758 (2024)"], ["Area", "102,775 km²"]]), "iceland", o)).toBe("");
  expect(A.cardUseful(place([["Country", "Iceland"], ["Population", "387,758 (2024)"]]), "iceland", o)).toBe("1 facts");
  expect(A.cardUseful({ kind: "person", name: "Dolly Parton", what: "singer", facts: [{ k: "Born", v: "Jan 19, 1946 (age 80)" }, { k: "Known for", v: "Jolene" }] }, "dolly parton", o)).toBe("");
});
test("cardUseful empty / unknown / cut off / repeated: none on a card", () => {
  expect(A.cardUseful(film([...ok3, ["Ratings", ""]]), "heat", o)).toBe("empty Ratings");
  expect(A.cardUseful(film([["Released", "Unknown"], ...ok3.slice(1)]), "heat", o)).toBe("empty Released");
  expect(A.cardUseful(film([...ok3.slice(0, 2), ["Length", "2 hr 50…"]]), "heat", o)).toBe("cut off Length");
  expect(A.cardUseful(film([...ok3, ["Ratings", "Michael Mann"]]), "heat", o)).toBe("repeated Ratings");
});
test("cardUseful units: a bare number with no unit or meaning is not a fact", () => {
  expect(A.cardUseful(film([...ok3.slice(0, 2), ["Length", "170"]]), "heat", o)).toBe("no unit Length");
  expect(A.cardUseful({ kind: "show", name: "Seinfeld", what: "sitcom", facts: [{ k: "First aired", v: "1989" }, { k: "Network", v: "NBC" }, { k: "Seasons", v: "9" }] }, "seinfeld", o)).toBe("");
});
test("cardUseful fresh: price, CEO, population... carry their year or come from today's data; live cards with old data never show", () => {
  const co = { kind: "company", name: "Costco", what: "retailer", facts: [{ k: "Founded", v: "1983" }, { k: "CEO", v: "Ron Vachris" }, { k: "Headquarters", v: "Issaquah" }] };
  expect(A.cardUseful(co, "costco", { now })).toBe("stale CEO");
  expect(A.cardUseful(co, "costco", o)).toBe("");
  expect(A.cardUseful(co, "costco", { now, at: now - 3 * 86400e3 })).toBe("stale CEO");
  const wx = { kind: "wx", label: "Paris, France", value: "48°", cond: "Cloudy", hi: "50°", lo: "41°", src: "Open-Meteo · 9:00 AM" };
  expect(A.cardUseful(wx, "weather in paris", o)).toBe("");
  expect(A.cardUseful({ ...wx, src: "Open-Meteo · as of 2:00 AM" }, "weather in paris", o)).toBe("old data");
  expect(A.cardUseful({ ...wx, lo: "" }, "weather in paris", o)).toBe("no weather");
  const stk = { kind: "stk", label: "Apple Inc.", sub: "AAPL · NASDAQ", value: "189.50", chg: "▲ 1.20 (0.64%)", meta: "At close: Nov 21", src: "Yahoo Finance", facts: [["Open", "188"], ["High", "190"], ["Low", "187"]] };
  expect(A.cardUseful(stk, "apple stock", o)).toBe("");
  expect(A.cardUseful({ ...stk, meta: "Price time unknown" }, "apple stock", o)).toBe("no price time");
  expect(A.cardUseful({ ...stk, facts: stk.facts.slice(0, 1) }, "apple stock", o)).toBe("1 facts");
});
test("cardUseful agree: a year most of the shown results that name it say otherwise does not show", () => {
  const res = [1, 2, 3].map((i) => ({ title: `Heat (film) ${i}`, snippet: "Heat was released in 1995 to acclaim." }));
  expect(A.cardUseful(film(ok3), "heat", { ...o, res })).toBe("");
  expect(A.cardUseful(film([["Released", "Dec 15, 1999"], ...ok3.slice(1)]), "heat", { ...o, res })).toBe("results disagree Released");
});
test("cardUseful off: every type the exam saw a wrong card of is off, not only the fact cards", () => {
  expect(A.cardUseful({ kind: "calc", label: "Calculator", value: "4,200" }, "12 x 350", { off: ["calculator"] })).toBe("off calculator");
  expect(A.cardUseful({ kind: "calc", label: "Calculator", value: "NaN" }, "x", {})).toBe("empty");
  expect(A.cardUseful(film(ok3), "heat", { ...o, off: ["film"] })).toBe("off film");
});
test("exam: a live type's row = its words, its data, then cardUseful; a useless card is held (a:), never a wrong show", async () => {
  const wx = (lo) => async () => ({ kind: "wx", label: "Paris, France", value: "48°", cond: "Cloudy", hi: "50°", lo, src: "Open-Meteo · 9:00 AM" });
  expect(await S.cxLive("weather", { q: "weather in paris", want: [] }, wx("41°"))).toBe("s");
  expect(await S.cxLive("weather", { q: "weather in paris", want: [] }, wx(""))).toBe("a:no weather");
  expect(await S.cxLive("weather", { q: "curie temperature" }, wx("41°"))).toBe("-");
  expect(await S.cxLive("weather", { q: "heat index", want: [] }, wx("41°"))).toBe("m:words");
  expect(await S.cxLive("sports", { q: "heat index" }, async () => ({ kind: "sports", mode: "team", label: "NBA · Miami Heat", teams: [{ name: "Miami Heat", abbr: "MIA" }, { name: "Boston Celtics", abbr: "BOS" }], last: { score: "1–2" } }))).toBe("w:sports");
});
