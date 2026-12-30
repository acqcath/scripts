// Task 336: more calculator words (Alex 2026-12-29, "first seven groups"): bases, roman numerals and number words, number
// theory, statistics, geometry, loans, BMI / pace / due date are computed on the page from the search's own numbers; the
// physical constants are looked up live at NIST (no fact tables in the code; source down = no box). The NIST reply here
// is NIST's own listing (test/fixtures/nist-codata.txt, recorded 2026-12-30, cut to the header and the quantities asked).
import { test, expect } from "bun:test";
import fs from "node:fs";
import * as A from "../files/answers.js";
import * as S from "../files/index.js";
const now = new Date(2026, 11, 30, 10, 0).getTime();
const v = (q) => { const a = A.answer(q, now, {}); return a && [a.label, a.value]; };

test("calculator words: the examples give the right answer", () => {
  expect(v("area of a circle radius 5")).toEqual(["Area of a circle", "78.539816"]);
  expect(v("255 in hex")).toEqual(["Number bases", "0xFF"]);
  expect(v("is 97 prime")).toEqual(["Prime number", "Yes, 97 is prime"]);
  expect(v("average of 4 8 15")).toEqual(["Average (mean)", "9"]);
  expect(v("mortgage 300000 at 6.5% 30 years")).toEqual(["Mortgage payment", "1,896.20 a month"]);
  expect(v("bmi 70kg 175cm")).toEqual(["BMI", "22.9"]);
  // the rest of the group
  expect(v("0xff to decimal")).toEqual(["Number bases", "255"]);
  expect(v("1010 binary to decimal")).toEqual(["Number bases", "10"]);
  expect(v("1994 in roman numerals")).toEqual(["Roman numerals", "MCMXCIV"]);
  expect(v("mcmxciv in numbers")).toEqual(["Roman numerals", "1,994"]);
  expect(v("123 in words")).toEqual(["Number in words", "one hundred twenty-three"]);
  expect(v("is 91 prime")).toEqual(["Prime number", "No, 91 is not prime"]);
  expect(A.answer("is 91 prime", now).detail).toMatch(/^91 = 7 × 13/);
  expect(v("prime factors of 360")).toEqual(["Prime factors", "2³ × 3² × 5"]);
  expect(v("factors of 36")).toEqual(["Factors", "1, 2, 3, 4, 6, 9, 12, 18, 36"]);
  expect(v("gcd of 12 and 18")).toEqual(["Greatest common factor", "6"]);
  expect(v("lcm of 4 and 6")).toEqual(["Least common multiple", "12"]);
  expect(v("10 choose 3")).toEqual(["Combinations", "120"]);
  expect(v("median of 3, 9, 4, 1")).toEqual(["Median", "3.5"]);
  expect(v("standard deviation of 2 4 4 4 5 5 7 9")).toEqual(["Standard deviation (sample)", "2.1380899"]);
  expect(v("value of pi")).toEqual(["Pi (π)", "3.141592653589793"]);
  expect(v("volume of a sphere radius 3 cm")).toEqual(["Volume of a sphere", "113.09734 cm³"]);
  expect(v("area of a rectangle 3 by 4")).toEqual(["Area of a rectangle", "12"]);
  expect(v("area of a triangle with sides 3 4 5")).toEqual(["Area of a triangle", "6"]);
  expect(v("hypotenuse 3 4")).toEqual(["Hypotenuse", "5"]);
  expect(v("car loan 25k at 7% for 60 months")).toEqual(["Car loan payment", "495.03 a month"]);
  expect(v("compound interest 10000 at 5% for 10 years")).toEqual(["Compound interest", "16,470.09"]);
  expect(v("bmi 154 lbs 5'9")).toEqual(["BMI", "22.7"]);
  expect(v("5k in 25 minutes pace")).toEqual(["Running pace", "5:00 per km"]);
  expect(v("due date lmp oct 1 2026")).toEqual(["Due date", "Thursday, July 8, 2027"]);
  // every one is a calculator card (the existing card look) that passes the one gate
  for (const q of ["255 in hex", "is 97 prime", "average of 4 8 15", "bmi 70kg 175cm"]) expect([q, A.answer(q, now).kind, A.cardUseful(A.answer(q, now), q, { now })]).toEqual([q, "calc", ""]);
});

test("calculator words: ordinary searches get no new box", () => {
  const plain = ["prime video", "prime day", "mean girls", "average joe", "median income", "mode of transport", "roman empire", "roman reigns", "hex key", "binary options", "mortgage rates", "mortgage calculator", "loan", "bmi calculator", "bmi chart", "pace university", "due date", "due date movie", "pi", "e", "life of pi", "circle k", "area 51", "geometry dash", "volume of the sun", "mix in numbers", "factors of production", "standard deviation", "speed of light movie", "gravity falls"];
  for (const q of plain) expect([q, A.answer(q, now, {}), A.cstQuery(q)]).toEqual([q, null, null]);
});

const NIST = fs.readFileSync(new URL("./fixtures/nist-codata.txt", import.meta.url), "utf8");
const nist = (down) => {
  const asked = [];
  globalThis.fetch = async (u) => { asked.push(String(u)); return down ? new Response("", { status: 503 }) : new Response(NIST, { status: 200, headers: { "content-type": "text/plain" } }); };
  return asked;
};
const box = async (q) => { const c = A.cstQuery(q); return c ? A.cstAnswer(c, await S.cstFor(c, now)) : null; };

test("constants: NIST's value, named, and nothing of the search goes out", async () => {
  const real = globalThis.fetch;
  try {
    S._cstReset(); const asked = nist();
    const c = await box("speed of light");
    expect([c.kind, c.label, c.src, c.value, c.detail]).toEqual(["const", "Speed of light in vacuum", "NIST CODATA", "299,792,458 m/s", "Exact (defined value of the SI)"]);
    expect((await box("planck constant")).value).toBe("6.62607015 × 10^−34 J/Hz");
    expect((await box("gravitational constant")).value).toBe("6.67430 × 10^−11 m³/(kg·s²)");
    expect((await box("gravitational constant")).detail).toBe("Uncertainty ± 0.00015 × 10^−11 m³/(kg·s²)");
    expect((await box("avogadro's number")).value).toBe("6.02214076 × 10^23 1/mol");
    expect((await box("mass of an electron")).value).toBe("9.1093837139 × 10^−31 kg");
    expect((await box("what is the boltzmann constant")).value).toBe("1.380649 × 10^−23 J/K");
    expect(asked).toEqual(["https://physics.nist.gov/cuu/Constants/Table/allascii.txt"]); // one ask, the same file for every constant
    expect(A.snipWord("speed of light", now)).toBe("constants");
    S._cstReset(); nist("down");
    expect(await box("speed of light")).toBe(null); // NIST down = no box
  } finally { globalThis.fetch = real; }
});
