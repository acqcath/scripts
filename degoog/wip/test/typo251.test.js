// Task 251 (found/245 section 9, the typo exam m75): every broken word gets its fix, a fix is always a real word, and
// a word keeps the number it was typed in. Word lists: the typo163 fixture (real SymSpell counts); suggestions and
// results are made up in the shapes the live exam saw ("recieve" on 3 of 10 pages, a web-known "skiology", results
// that never use "dyabeetus", a suggestion in the plural).
import { test, expect } from "bun:test";
import fs from "node:fs";
import zlib from "node:zlib";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");
const D = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL("./fixtures/typo163.json.gz", import.meta.url))).toString());
const on = (sug = {}) => { S._typoSet(D.words, D.pairs, [], D.names); S._typoSug((q) => sug[q] || []); S._gspClear(); S.KEPT.clear(); };
const off = () => { S._typoSug(null); S._typoSet(null); S._gspClear(); };
const R = (title, snippet, i) => ({ title, snippet, url: `https://p${i}.example/` });
const page = (f) => Array.from({ length: 10 }, (_, i) => R(...f(i), i));
// the search as the results hook runs it: the typo check first, then the results decide (hs = the search run again)
const run = async (q, rs, again = () => rs) => {
  const c = await S._typoCheck(q), res = { results: rs }, asked = [];
  await S.meantSwap(res, c.fix || q, { type: "web" }, async ({ query }) => { asked.push(query); return { results: again(query) }; });
  return { to: (res.ctMeant && res.ctMeant.to) || c.fix || q, asked };
};

test("typo 251: a reading of the results fixes every broken word, not only the ones it saw (recieve pakage tracking)", async () => {
  on({ "recieve pakage tracking": ["receiver package tracking"] });
  try {
    // "package" on every page, "receive" on 6, the common misspelling "recieve" on 3 (as the live exam counted: t3c6)
    const rs = page((i) => [`${i < 6 ? "Receive" : i < 9 ? "Recieve" : "Get"} package tracking updates ${i}`, "track your package"]);
    const r = await run("recieve pakage tracking", rs);
    expect(r.to).toBe("receive package tracking");
    // ...but a word the results use as typed as much as the fix stays as typed
    S._typoSug(() => []);
    const rs2 = page((i) => [`${i < 5 ? "Receive" : "Recieve"} package tracking ${i}`, "track your package"]);
    expect((await run("recieve pakage tracking", rs2)).to).toBe("recieve package tracking");
  } finally { off(); }
});

test("typo 251: a word spelled by ear is never forced into a spelling only the web knows (sikology is not skiology)", async () => {
  // the suggestion engines know "skiology" (one swap away) and nothing for "sikology": a web slip, which was forced
  on({ skiology: ["skiology", "skiology app"], "skiology degree": [], "psychology degree": ["psychology degree online"] });
  try {
    const c = await S._typoCheck("sikology degree");
    expect(c.fix).toBe(null);
    expect(String(c.dym || "")).not.toContain("skiology");
    expect(c.words.find((w) => w.w === "sikology").c[0]).toBe("psychology");
    // the results then read it as the real word
    const r = await run("sikology degree", page((i) => [`Psychology degree guide ${i}`, "study psychology online"]));
    expect(r.to).toBe("psychology degree");
    // a key slip in a name with no English sound-alike is still fixed by the web ("glimopad" -> "glimpad")
    expect((await S.webSlip("glimopad", async (q) => (q === "glimpad" ? ["glimpad", "glimpad app"] : []))).c).toBe("glimpad");
  } finally { off(); }
});

test("typo 251: a word none of the results use is searched as the word lists read it, kept only when those results use it", async () => {
  on();
  try {
    // the typed word is on no page: the engines found nothing for it; "diabetes diet" is searched and its results use it
    const junk = page((i) => [`Healthy eating plan ${i}`, "meal ideas for the week"]);
    const good = page((i) => [`Diabetes diet: what to eat ${i}`, "a diabetes meal plan"]);
    const r = await run("dyabeetus diet", junk, (q) => (q === "diabetes diet" ? good : junk));
    expect(r.asked).toEqual(["diabetes diet"]);
    expect(r.to).toBe("diabetes diet");
    // ...whose own results don't use the reading: as typed
    S._typoSug(() => []);
    expect((await run("dyabeetus diet", junk, () => junk)).to).toBe("dyabeetus diet");
    // a word the results do use (a brand, "Fizzics") is never searched again
    const brand = page((i) => [`Fizzics beer system manual ${i}`, "fizzics draft pour"]);
    const b = await run("fizzics formulas", brand, () => page((i) => [`Physics formulas ${i}`, "physics"]));
    expect(b.asked).toEqual([]);
    expect(b.to).toBe("fizzics formulas");
  } finally { off(); }
});

test("typo 251: a fix keeps the number the word was typed in (bank acount is not bank accounts)", async () => {
  on({ "seperate bank acount": ["separate bank accounts for couples", "separate bank accounts"] });
  try {
    const c = await S._typoCheck("seperate bank acount");
    expect(c.fix || c.dym).toBe("separate bank account");
    // read from results that mostly write the plural: still the singular typed
    S._typoSug(() => []);
    const rs = page((i) => [`Separate bank accounts ${i}`, i < 3 ? "one account each" : "joint or separate bank accounts"]);
    expect(S.meantFrom("separate bank acount", rs)).toBe("separate bank account");
    // a plural typed stays a plural
    expect(S.meantFrom("separate bank acounts", rs)).toBe("separate bank accounts");
  } finally { off(); }
});

// Task 255: a suggestion that is another real word, further from what was typed than a closer real word, never wins
test("typo 255: Bing's 'receiver' is not offered for 'recieve' (receive is one swap away); a real further word still loses to the closer one", async () => {
  on({ recieve: ["receiver", "recieve"], "recieve it": ["receiver it"] });
  try {
    for (const q of ["recieve", "recieve it"]) {
      const c = await S._typoCheck(q);
      expect(c.fix || "").not.toContain("receiver");
      expect(c.dym || "").not.toContain("receiver");
    }
    // the closer real word itself is still taken
    S._typoSug((q) => (q === "recieve" ? ["receive", "receiver"] : []));
    S._gspClear();
    expect((await S._typoCheck("recieve")).fix).toBe("receive");
  } finally { off(); }
});
