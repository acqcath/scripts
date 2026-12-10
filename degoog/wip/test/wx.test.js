// Round 5 weather card (task 85): server place lookup + Open-Meteo shape, the card's data, the page's card
process.env.CT_NO_TIMERS = "1";
import { test, expect } from "bun:test";
import zlib from "node:zlib";
import * as A from "../files/answers.js";

// A made-up forecast in Open-Meteo's /v1/forecast shape (°C), "now" = 2026-12-10T14:00 local
export const omReply = (rainAt = 6) => {
  const ht = Array.from({ length: 48 }, (_, i) => `2026-12-${String(10 + Math.floor(i / 24)).padStart(2, "0")}T${String(i % 24).padStart(2, "0")}:00`);
  return {
    current: { time: "2026-12-10T14:00", temperature_2m: 5, apparent_temperature: 2, weather_code: 3, is_day: 1 },
    hourly: { time: ht, temperature_2m: ht.map((_, i) => 5 - (i % 24) / 10), weather_code: ht.map((_, i) => (i >= 14 + rainAt && i < 14 + rainAt + 4 ? 63 : 3)), precipitation_probability: ht.map((_, i) => (i >= 14 + rainAt && i < 14 + rainAt + 4 ? 80 : 10)), is_day: ht.map((_, i) => (i % 24 >= 7 && i % 24 < 17 ? 1 : 0)) },
    daily: { time: ["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16"], temperature_2m_max: [7, 9, 4, 2, 6, 8, 10], temperature_2m_min: [-1, 1, -3, -5, 0, 2, 3], weather_code: [3, 63, 71, 0, 2, 61, 95], precipitation_probability_max: [80, 90, 60, 0, 10, 50, 70] },
  };
};

test("wx server: GeoNames file -> place (most populous, state/country qualifiers, other names), zip, Open-Meteo shape", async () => {
  const srv = await import("../files/index.js");
  const row = (id, name, alts, lat, lon, cc, a1, pop) => [id, name, name, alts, lat, lon, "P", "PPL", cc, "", a1, "", "", "", pop, "", "", "", ""].join("\t");
  const txt = [row(1, "Paris", "Lutece,Париж", 48.85, 2.35, "FR", "11", 2100000), row(2, "Paris", "", 33.66, -95.55, "US", "TX", 25000),
    row(3, "Pittsburgh", "Pgh,Pittsburg", 40.44, -79.99, "US", "PA", 300000), row(4, "New York City", "NYC,New York", 40.71, -74.0, "US", "NY", 8800000), row(5, "Saint Louis", "St. Louis", 38.63, -90.2, "US", "MO", 300000)].join("\n");
  const a1 = "FR.11\tÎle-de-France\tIle-de-France\t3012874\nUS.TX\tTexas\tTexas\t1\nUS.PA\tPennsylvania\tPennsylvania\t1\nUS.NY\tNew York\tNew York\t1\nUS.MO\tMissouri\tMissouri\t1";
  const idx = srv.geoIndex(txt, a1);
  expect(srv.placeIn(idx, "paris")).toEqual({ label: "Paris, France", lat: 48.85, lon: 2.35 });
  expect(srv.placeIn(idx, "paris tx").label).toBe("Paris, TX");
  expect(srv.placeIn(idx, "Paris, Texas").label).toBe("Paris, TX");
  expect(srv.placeIn(idx, "paris france").label).toBe("Paris, France");
  expect(srv.placeIn(idx, "pgh").label).toBe("Pittsburgh, PA");
  expect(srv.placeIn(idx, "pittsburgh pa").label).toBe("Pittsburgh, PA");
  expect(srv.placeIn(idx, "nyc").label).toBe("New York City, NY");
  expect(srv.placeIn(idx, "st. louis").label).toBe("Saint Louis, MO");
  expect(srv.placeIn(idx, "atlantis")).toBe(null);
  expect(srv.placeIn(idx, "paris germany")).toBe(null);
  // A zip as GeoNames serves it (deflated, one file) reads back to its text
  const name = Buffer.from("cities15000.txt"), data = Buffer.from(txt), comp = zlib.deflateRawSync(data);
  const loc = Buffer.alloc(30); loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(8, 8); loc.writeUInt32LE(comp.length, 18); loc.writeUInt32LE(data.length, 22); loc.writeUInt16LE(name.length, 26);
  const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(8, 10); cd.writeUInt32LE(comp.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(name.length, 28); cd.writeUInt32LE(0, 42);
  const cdOff = 30 + name.length + comp.length;
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + name.length, 12); end.writeUInt32LE(cdOff, 16);
  expect(srv.unzipOne(Buffer.concat([loc, name, comp, cd, name, end]))).toBe(txt);
  expect(srv.unzipOne(Buffer.from("not a zip"))).toBe("");
  const w = srv.wxShape(omReply());
  expect(w.now).toEqual({ t: "2026-12-10T14:00", c: 5, feels: 2, code: 3, day: 1 });
  expect(w.hours.length).toBe(24);
  expect(w.hours[0].t).toBe("2026-12-10T15:00");
  expect(w.days.length).toBe(7);
  expect(srv.wxShape({})).toBe(null);
});

test("wx card data: °F/°C, rain line, strips, week on one scale", async () => {
  const srv = await import("../files/index.js");
  const w = { place: "Pittsburgh, PA", at: Date.parse("2026-12-10T19:05:00Z"), ...srv.wxShape(omReply()) };
  const now = w.at + 60000;
  const f = A.wxAnswer(w, { f: true, now });
  expect(f).toMatchObject({ kind: "wx", label: "Pittsburgh, PA", value: "41°", unit: "F", cond: "Cloudy · Feels like 36°", hi: "45°", lo: "30°", icon: "cloud" });
  expect(f.line).toBe("Rain from 8 PM, 80%");
  expect(f.h2.length).toBe(12); expect(f.h3.length).toBe(8);
  expect(f.h2[0]).toEqual({ h: "3 PM", icon: "cloud", t: "38°", p: "" });
  expect(f.h3[2]).toMatchObject({ h: "9 PM", icon: "rain", p: "80%" });
  expect(f.week.length).toBe(7);
  expect(f.week[0]).toMatchObject({ name: "Today", lo: "30°", hi: "45°" });
  expect(f.week[1].name).toBe("Fri");
  expect(f.week[3]).toMatchObject({ a: 0, icon: "sun", p: "" }); // the week's coldest low sits at the scale's left
  expect(f.week[6].b).toBe(1);
  expect(f.week[0].dot).toBeGreaterThan(f.week[0].a);
  expect(f.copy).toBe("41°F, Cloudy, Pittsburgh, PA");
  const c = A.wxAnswer(w, { f: false, now });
  expect(c).toMatchObject({ value: "5°", unit: "C", hi: "7°", lo: "-1°" });
  // No rain coming: no line at all (no filler); raining now: until when
  expect(A.wxAnswer({ ...w, hours: w.hours.map((h) => ({ ...h, p: 0 })) }, { now }).line).toBe("");
  expect(A.wxAnswer({ ...w, now: { ...w.now, code: 63 }, hours: w.hours.map((h, i) => ({ ...h, p: i < 3 ? 90 : 0 })) }, { now }).line).toBe("Rain until 6 PM");
  // An old answer (Open-Meteo down, last one kept) says so
  expect(A.wxAnswer(w, { now: w.at + 2 * 3600000 }).src).toMatch(/^Open-Meteo · as of /);
  expect(A.wxFahr("en-US")).toBe(true); expect(A.wxFahr("en-GB")).toBe(false); expect(A.wxFahr("de")).toBe(false);
  expect(A.wxAnswer(null)).toBe(null);
});
