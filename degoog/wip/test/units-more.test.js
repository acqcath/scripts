// Task 331: more unit families, fun units, gas marks, paper and tire sizes (worked out locally from definitions), and
// currencies the ECB doesn't publish (ExchangeRate-API's daily rates, fetched by the server; stale or missing = no box)
import { test, expect } from "bun:test";
import fs from "fs";
import os from "os";
import path from "path";
import * as A from "../files/answers.js";

const now = Date.parse("2026-12-30T10:00:00Z");
const v = (q, data) => { const r = A.answer(q, now, data); return r && r.value; };

test("units: energy, fuel, pressure, power, angle and data-rate families", () => {
  expect(v("5 kwh in btu")).toBe("17,060.7 BTU");
  expect(v("30 mpg in l/100km")).toBe("7.84049 L/100 km");
  expect(v("8 l/100km to mpg")).toBe("29.4018 mpg");
  expect(A.answer("30 mpg in l/100km", now).cv.rule).toBe("L/100 km = 235.215 ÷ mpg");
  expect(v("2 bar in psi")).toBe("29.0075 psi");
  expect(v("100 hp in kw")).toBe("74.57 kW");
  expect(v("90 degrees in radians")).toBe("1.5708 rad");
  expect(v("1 rad to degrees")).toBe("57.2958°");
  expect(v("1 mbps in mb/s")).toBe("0.125 MB/s");
  expect(v("100 n in lbf")).toBe("22.4809 lbf");
  expect(v("3000 mah to ah")).toBe("3 Ah");
  expect(v("1 ghz in mhz")).toBe("1,000 MHz");
  expect(v("100 mrem in msv")).toBe("1 mSv");
  // temperatures keep working with "degrees", knots keep "kn"
  expect(v("350 degrees f to c")).toBe("176.7°C");
  expect(v("4 kn in mph")).toBe("4.60312 mph");
});

test("units: fun units and counts, with no amount meaning one", () => {
  expect(v("marathon in km")).toBe("42.195 km");
  expect(v("football field in meters")).toBe("91.44 m");
  expect(v("olympic pool in liters")).toBe("2,500,000 l");
  expect(v("cricket pitch in meters")).toBe("20.1168 m");
  expect(v("a dozen")).toBe("12");
  expect(v("a gross")).toBe("144");
  expect(v("a score")).toBe("20");
  expect(v("a baker's dozen")).toBe("13");
  expect(v("how many feet in a mile")).toBe("5,280 ft");
});

test("units: gas marks, paper sizes and tire sizes", () => {
  expect(v("180c in gas mark")).toBe("Gas mark 4");
  expect(v("350 f to gas mark")).toBe("Gas mark 4");
  expect(v("120c in gas mark")).toBe("Gas mark ½");
  expect(v("gas mark 6 in c")).toBe("204 °C"); // 400 °F
  expect(v("a4 size in inches")).toBe("8.27 × 11.69 in");
  expect(A.answer("a4 size in inches", now).detail).toBe("A4 = 210 × 297 mm · ISO 216");
  expect(v("a3 in mm")).toBe("297 × 420 mm");
  expect(v("b5 paper size in mm")).toBe("176 × 250 mm");
  expect(v("c5 in mm")).toBe("162 × 229 mm");
  expect(v("us letter in mm")).toBe("215.9 × 279.4 mm");
  expect(v("225/45r17 in inches")).toBe("24.97 in tall");
  expect(A.answer("225/45r17 in inches", now).detail).toContain("width 8.86 in · sidewall 3.99 in");
});

test("units: every converter key leads back to its own unit (the card redoes the sum with it)", () => {
  for (const kind of ["energy", "power", "press", "force", "freq", "angle", "fuel", "rate", "volt", "amp", "charge", "ohm", "lux", "dose", "gray", "activ", "count", "len", "vol", "speed"]) {
    const list = A.cvUnits(kind);
    expect([kind, list.length > 1]).toEqual([kind, true]);
    for (const a of list) for (const b of list) if (a !== b) { const r = A.convert(`2 ${a.k} to ${b.k}`); expect([a.k, b.k, !!r && r.cv.from === a.k && r.cv.to === b.k]).toEqual([a.k, b.k, true]); }
  }
});

test("units: ordinary searches get no new box", () => {
  for (const q of ["score", "dozen roses", "a4 paper", "pizza in rome", "top 10 movies", "gas mark", "225/45r17 tires", "marathon training", "football field", "letter in a bottle", "turn to stone", "rem to px", "gross to net", "5 km", "a day in the life", "olympic pool", "pair of shoes", "units", "a pair"])
    expect([q, A.answer(q, now)]).toEqual([q, null]);
});

const fx = { date: "2026-12-30", rates: { USD: 1.06, GBP: 0.84 }, o: { date: "2026-12-30", rates: { USD: 1, AED: 3.6725, VND: 26000, SAR: 3.75, NGN: 1500, GBP: 0.8, EUR: 0.9 } } };
test("currency: codes the ECB lacks come from ExchangeRate-API's rates, the ECB stays first", () => {
  expect(A.answer("500 aed to usd", now, { fx })).toMatchObject({ label: "Currency · ExchangeRate-API rate of Dec 30", value: "$136.15", detail: "500.00 AED · 1 AED = 0.27229 USD" });
  expect(A.answer("500 aed to usd", now, { fx }).cv).toMatchObject({ head: "UAE dirham to US dollar", lead: "UAE dirhams", src: "ExchangeRate-API · Dec 30", from: "aed", to: "usd" });
  expect(v("1000 vnd in sar", { fx })).toBe("0.14 SAR");
  expect(v("100 ngn to gbp", { fx })).toBe("£0.05");
  expect(v("1 vnd to usd", { fx })).toBe("$0.0000385");
  expect(A.answer("100 usd to eur", now, { fx }).label).toBe("Currency · ECB rate of Dec 30");
  expect(A.cvCurrencies(fx).map((c) => c.k)).toContain("aed");
  // the other source down or old (over 3 days): no box; a 3-letter word no source has: no box
  expect(A.answer("500 aed to usd", now, { fx: { ...fx, o: { ...fx.o, date: "2026-12-26" } } })).toBe(null);
  expect(A.answer("500 aed to usd", now, { fx: { date: fx.date, rates: fx.rates } })).toBe(null);
  expect(A.answer("100 abc to usd", now, { fx })).toBe(null);
});

test("server: ExchangeRate-API rates: shape check, asked again only after its next update, kept on failure", async () => {
  const srv = await import("../files/index.js");
  const rates = { USD: 1, AED: 3.6725 };
  for (let i = 0; i < 120; i++) rates[`Q${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`] = i + 1;
  const body = JSON.stringify({ result: "success", time_last_update_unix: Date.parse("2026-12-30T00:02:32Z") / 1000, time_next_update_unix: Date.parse("2026-12-31T00:29:02Z") / 1000, base_code: "USD", rates });
  expect(srv.parseEra(body)).toMatchObject({ date: "2026-12-30", rates: { AED: 3.6725 } });
  expect(srv.parseEra('{"result":"error","error-type":"unknown"}')).toBe(null);
  expect(srv.parseEra("<html>busy</html>")).toBe(null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-fxo-"));
  let calls = 0, mode = "ok";
  srv._setDegoog(null, dir);
  srv.default.init({ id: "clean-titles", dir, fetch: async () => { calls++; if (mode === "down") throw new Error("x"); return new Response(body); } });
  const a = await srv.fxoRefresh(Date.parse("2026-12-30T10:00:00Z"));
  expect([a.date, calls]).toEqual(["2026-12-30", 1]);
  await srv.fxoRefresh(Date.parse("2026-12-30T20:00:00Z")); // before its next update: no request
  expect(calls).toBe(1);
  mode = "down";
  const b = await srv.fxoRefresh(Date.parse("2026-12-31T01:00:00Z"));
  expect([b.date, calls]).toEqual(["2026-12-30", 2]);
  expect(srv.fxPage().o.rates.AED).toBe(3.6725);
});
