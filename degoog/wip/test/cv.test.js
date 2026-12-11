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

test("fx history: both quote styles, one pair over a range, one download until newer rates are due", async () => {
  const srv = await import("../files/index.js");
  const fs = await import("node:fs"), os = await import("node:os"), path = await import("node:path");
  const iso = (i) => new Date(Date.UTC(2026, 10, 20) - i * 86400000).toISOString().slice(0, 10);
  const xml = Array.from({ length: 800 }, (_, i) => `<Cube time="${iso(i)}"><Cube currency="USD" rate="${(1 + i / 1000).toFixed(4)}"/><Cube currency='GBP' rate='0.8'/></Cube>`).join("");
  expect(Object.keys(srv.parseEcbHist(xml, iso(9))).length).toBe(10);
  expect(srv.parseEcbHist("<html>busy</html>")).toEqual({});
  const urls = [];
  srv.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-fxh-")), fetch: async (u) => { urls.push(u); return new Response(xml); } });
  const now = Date.parse("2026-11-20T16:00:00Z");
  await srv.fxHist(now);
  await srv.fxHist(now + 3600000);
  expect(urls.length).toBe(1);
  expect(urls[0]).toEndWith("eurofxref-hist.xml");
  const m = srv.fxSeries("USD", "EUR", "30d");
  expect(m.length).toBe(31);
  expect(m.at(-1)).toEqual([Date.parse("2026-11-20T12:00:00Z"), 1]);
  expect(m[0][1]).toBeCloseTo(1 / 1.03, 5);
  const y5 = srv.fxSeries("EUR", "GBP", "5y");
  expect(y5.length).toBeLessThanOrEqual(260);
  expect(y5.at(-1)[0]).toBe(Date.parse("2026-11-20T12:00:00Z"));
  expect(srv.fxSeries("USD", "XXX", "30d")).toBe(null);
  expect(srv.fxSeries("USD", "EUR", "10y")).toBe(null);
});
