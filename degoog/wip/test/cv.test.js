// Round 5 converter card (task 85): units, cooking, currency and time zones carry cv (head, lead, rule, keys) and redo
// on the device with the same words
import { test, expect } from "bun:test";
import * as A from "../files/answers.js";

const now = Date.UTC(2026, 11, 10, 15, 0); // Dec 10: standard time in the north, summer in Sydney
const fx = { date: "2026-11-20", rates: { USD: 1.05, GBP: 0.84, JPY: 162.5 } };

test("cv: units, temperature and cooking get the converter's head, lead and rule", () => {
  expect(A.answer("12 inches to cm", now).cv).toMatchObject({ head: "Inches to centimeters", n: "12", lead: "inches", rule: "1 in = 2.54 cm", from: "in", to: "cm", set: "len" });
  expect(A.answer("1 mile to feet", now).cv).toMatchObject({ lead: "mile", rule: "1 mi = 5,280 ft" });
  expect(A.answer("100 f to c", now).cv).toMatchObject({ head: "Fahrenheit to Celsius", lead: "degrees Fahrenheit", rule: "°C = (°F − 32) × 5/9", set: "temp" });
  expect(A.answer("2 cups flour to grams", now).cv).toMatchObject({ head: "Cups of flour to grams", lead: "cups of flour", ing: "flour", set: "cook" });
  expect(A.answer("12 inches to cm", now)).toMatchObject({ value: "30.48 cm", detail: "12 in = 30.48 cm" }); // the old fields stay
});

test("cv: currency names, ECB source, pickers", () => {
  expect(A.answer("100 usd to eur", now, { fx }).cv).toMatchObject({ head: "US dollar to euro", lead: "US dollars", rule: "1 USD = 0.95238 EUR", src: "ECB · Nov 20", set: "cur" });
  expect(A.answer("1 gbp to yen", now, { fx }).cv).toMatchObject({ head: "British pound to Japanese yen", lead: "British pound" });
  expect(A.cvCurrencies(fx).map((c) => c.k)).toEqual(["eur", "gbp", "jpy", "usd"]);
  expect(A.cvUnits("len").some((u) => u.k === "in" && u.n === "Inches")).toBe(true);
  expect(A.cvUnits("cook").some((u) => u.k === "g")).toBe(true);
  for (const s of ["len", "mass", "vol", "speed", "area", "data", "time", "temp"]) { const us = A.cvUnits(s); for (const u of us.slice(1)) expect(A.convert(`2 ${u.k} to ${us[0].k}`)).not.toBe(null); } // every picker key redoes
});

test("tz: local time zone conversion with the day and the gap", () => {
  expect(A.answer("3pm est to pst", now)).toMatchObject({ kind: "tz", value: "12:00 PM PST", copy: "12:00 PM PST" });
  expect(A.answer("3pm est to pst", now).cv).toMatchObject({ head: "EST to PST", n: "3:00pm", rule: "PST is 3 hours behind EST · same day", set: "tz" });
  expect(A.answer("15:30 utc to tokyo", now)).toMatchObject({ value: "12:30 AM JST" });
  expect(A.answer("15:30 utc to tokyo", now).cv.rule).toBe("JST is 9 hours ahead of UTC · next day");
  expect(A.answer("9am pst to ist", now).cv.rule).toBe("IST is 13.5 hours ahead of PST · same day");
  expect(A.answer("8pm sydney to london", now).value).toBe("9:00 AM GMT");
  expect(A.answer("8pm sydney to london", now).cv.lead).toBe("AEDT");
  expect(A.tzConvert("3 est to pst", now)).toBe(null); // a bare number isn't clearly a time
  expect(A.tzConvert("3pm est to edt", now)).toBe(null); // same zone
  expect(A.tzConvert("13pm est to pst", now)).toBe(null);
  // the page redoes an edit with the same words
  expect(A.tzConvert("9:30am est to london", now).value).toBe("2:30 PM GMT");
});
