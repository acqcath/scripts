// Task 335: more date answers (Alex 2026-12-29, "first seven groups"): week and workdays, leap years, a date + N days,
// the days other calendars set (Ramadan, Diwali, Lunar New Year...), star signs and the Chinese zodiac are computed on
// the page; sunrise/sunset, the moon, eclipses, a country's public holidays and "on this day" are looked up live at a
// named source (no fact tables in the code; source down = no box). The replies here are the sources' own
// (test/cal-src.json, recorded 2026-12-30, cut to what the box reads).
import { test, expect } from "bun:test";
import fs from "node:fs";
import * as A from "../files/answers.js";
import * as S from "../files/index.js";
const R = JSON.parse(fs.readFileSync(new URL("./cal-src.json", import.meta.url), "utf8"));
const R2 = JSON.parse(fs.readFileSync(new URL("./cal-347.json", import.meta.url), "utf8")); // task 347
const now = new Date(2026, 11, 30, 10, 0).getTime();
const v = (q) => { const a = A.answer(q, now, {}); return a && [a.kind, a.value]; };

test("computed date answers: the examples give the right day or number", () => {
  expect(v("week number")).toEqual(["date", "Week 53"]); // Wed Dec 30 2026: ISO week 53 (2026 starts on a Thursday)
  expect(v("what week is it")).toEqual(["date", "Week 53"]);
  expect(v("week number of march 3 2027")).toEqual(["date", "Week 9"]);
  expect(v("workdays between jan 1 and mar 1")).toEqual(["date", "41"]); // Jan 2027 21 + Feb 20
  expect(v("days between jan 1 and mar 1")).toEqual(["date", "59 days"]);
  expect(v("is 2028 a leap year")).toEqual(["date", "Yes"]);
  expect(v("is 2100 a leap year")).toEqual(["date", "No"]);
  expect(v("is 2000 a leap year")).toEqual(["date", "Yes"]);
  expect(v("next leap year")).toEqual(["date", "2028"]);
  expect(v("days in february 2028")).toEqual(["date", "29 days"]);
  expect(v("how many days in february 2027")).toEqual(["date", "28 days"]);
  expect(v("jan 1 + 45 days")).toEqual(["date", "Monday, February 15, 2027"]);
  expect(v("45 days after jan 1 2027")).toEqual(["date", "Monday, February 15, 2027"]);
  expect(v("easter 2028")).toEqual(["date", "Sunday, April 16, 2028"]);
  // Diwali (Lakshmi Puja) as Indian calendars give it, from the sun and moon positions
  expect(["2023", "2024", "2025", "2026", "2027"].map((y) => A.answer(`diwali ${y}`, now, {}).copy)).toEqual(["2023-11-12", "2024-10-31", "2025-10-20", "2026-11-08", "2027-10-29"]);
  expect(A.answer("ramadan 2027", now, {}).copy).toBe("2027-02-08"); // Umm al-Qura
  expect(A.answer("lunar new year 2027", now, {}).copy).toBe("2027-02-06");
  expect(A.answer("chinese new year 2028", now, {}).copy).toBe("2028-01-26");
  expect(A.answer("yom kippur 2027", now, {}).copy).toBe("2027-10-11");
  expect(A.answer("hanukkah 2027", now, {}).copy).toBe("2027-12-25");
  expect(A.answer("when is ramadan", now, {}).copy).toBe("2027-02-08"); // the next one
  expect(v("today in hebrew calendar")).toEqual(["date", "20 Tevet 5787"]);
  expect(v("chinese zodiac 1990")).toEqual(["date", "Metal Horse"]);
  expect(A.answer("chinese zodiac 1990", now, {}).detail).toMatch(/^Jan 27 – Feb 14, 1991/);
  expect(v("zodiac sign march 3")).toEqual(["date", "Pisces"]);
  expect(v("march 21 zodiac sign")).toEqual(["date", "Aries"]);
  expect(v("what sign is july 4")).toEqual(["date", "Cancer"]);
});

test("ordinary searches get no new box", () => {
  const plain = ["week", "weekdays", "weekend weather", "this week in tech", "ramadan", "diwali", "diwali decorations", "lunar new year traditions", "leap year", "leap year movie", "zodiac", "zodiac killer", "zodiac signs compatibility", "chinese zodiac animals meaning", "hebrew calendar", "sunrise", "sunset", "sunset boulevard", "tequila sunrise", "sunrise senior living", "moon", "full moon", "moon knight", "half moon bay", "eclipse", "eclipse ide", "solar eclipse glasses", "holiday inn", "holidays", "public holidays", "history", "history channel", "today show", "born to run", "on this day podcast", "days of our lives", "workday login", "tet 2027", "45 days", "jan 1"];
  for (const q of plain) expect([q, A.calQuery(q), (A.answer(q, now, {}) || {}).label || null].map((x, i) => (i === 2 && x && !/^(?:Date|Today)$/.test(x) ? x : i === 2 ? null : x))).toEqual([q, null, null]);
});

// the sources as the server sees them: the recorded replies by address; down = every ask fails
const src = (mode = "ok") => { // "nowd": Wikidata down
  const asked = [];
  globalThis.fetch = async (u) => {
    const url = new URL(String(u));
    asked.push(url.host + url.pathname);
    if (mode === "down" || (mode === "nowd" && url.host === "query.wikidata.org")) throw new Error("down");
    const p = url.host + url.pathname, sq = url.searchParams.get("query") || "";
    if (url.host === "query.wikidata.org") { const j = /sitelinks/.test(sq) ? R2.sl1230 : /P300/.test(sq) && /"GB-SCT"/.test(sq) ? R2.gbreg : null; return j ? new Response(JSON.stringify(j), { status: 200 }) : new Response("", { status: 404 }); }
    const j = /geocoding-api/.test(p) ? R.geo : /api\.open-meteo\.com/.test(p) ? R.sun : /moon\/phases/.test(p) ? R.phases : /rstt\/oneday/.test(p) ? R.oneday
      : /eclipses\/solar/.test(p) ? R[`ecl${url.searchParams.get("year")}`] : /AvailableCountries/.test(p) ? R.countries : /PublicHolidays\/2027\/DE/.test(p) ? R.de2027 : /PublicHolidays\/2027\/GB/.test(p) ? R2.gb2027
      : /onthisday\/selected\/12\/30/.test(p) ? R.sel1230 : /onthisday\/selected\/07\/20/.test(p) ? R.sel0720 : /onthisday\/events\/07\/20/.test(p) ? R.ev0720 : /onthisday\/births\/12\/30/.test(p) ? R2.bi1230 : null;
    return j ? new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } }) : new Response("", { status: 404 });
  };
  return asked;
};
const box = async (q) => { const c = A.calQuery(q); return c ? A.calAnswer(c, await S.calFor(c, { day: "2026-12-30", tz: "Europe/London" }, now)) : null; };

test("live date answers: the right facts from the named source", async () => {
  const real = globalThis.fetch;
  try {
    S._calReset(); src();
    const sun = await box("sunrise sunset london");
    expect([sun.src, sun.value, sun.label]).toEqual(["Open-Meteo", "Sunrise 8:06 AM · Sunset 3:59 PM", "London, United Kingdom · Wed, Dec 30"]);
    expect(sun.parts).toContain("7 h 53 min of daylight");
    expect((await box("day length")).value).toBe("7 h 53 min"); // no place: the browser's time zone city
    const moon = await box("moon phase today");
    expect([moon.src, moon.value]).toEqual(["U.S. Naval Observatory", "Last quarter"]);
    expect((await box("next full moon")).value).toBe("Friday, January 22, 2027");
    const ecl = await box("next solar eclipse");
    expect([ecl.src, ecl.value]).toEqual(["U.S. Naval Observatory", "Annular · Sat, Feb 6, 2027"]); // task 354: the label says solar eclipse
    const hol = await box("public holidays germany 2027");
    expect([hol.src, hol.label, hol.value]).toEqual(["Nager.Date", "Public holidays · Germany 2027", "9 nationwide public holidays"]);
    expect(hol.parts).toContain("Oct 3 German Unity Day");
    expect(hol.parts.join()).not.toMatch(/Epiphany/); // only some states
    // task 347: the UK lists New Year's Day per nation (global false, all four named): it is nationwide; Easter Monday and
    // the August bank holiday hold in three of four, named by where they don't; Scotland's own days are left out
    const uk = await box("uk bank holidays 2027");
    expect([uk.label, uk.value]).toEqual(["Public holidays · United Kingdom 2027", "6 nationwide public holidays"]);
    expect(uk.parts).toEqual(["Jan 1 New Year's Day", "Mar 26 Good Friday", "Mar 29 Easter Monday (not in Scotland)", "May 3 Early May Bank Holiday", "May 31 Spring Bank Holiday", "Aug 30 Summer Bank Holiday (not in Scotland)", "Dec 27 Christmas Day", "Dec 28 St. Stephen's Day"]);
    const otd = await box("today in history");
    expect([otd.src, otd.label]).toEqual(["Wikipedia", "On this day · December 30"]);
    expect([otd.value, otd.detail]).toEqual([String(R.sel1230.selected[0].year), R.sel1230.selected[0].text]); // the sentence on the small line
    const moon69 = await box("what happened on july 20 1969");
    expect([moon69.label, moon69.value, /Apollo 11/.test(moon69.detail)]).toEqual(["July 20, 1969", "1969", true]);
    const born = await box("who was born today");
    expect([born.src, born.label]).toEqual(["Wikipedia", "Born on December 30"]);
    // task 347: the most known first, by the languages their Wikipedia page is in (Wikidata sitelinks), not the youngest
    // athletes: Rudyard Kipling (190 languages), Empress Dowager Bian (124), LeBron James (115); the name on the value line, what they are under it
    expect([born.value, born.detail]).toEqual(["Rudyard Kipling", "Indian-English author and poet, Nobel Prize laureate, 1865–1936"]); // task 354: the years of the life
    expect(born.parts.slice(0, 3)).toEqual(["Empress Dowager Bian (159)", "LeBron James (1984)", "Tiger Woods (1975)"]);
    expect(born.parts.length).toBe(7);
  } finally { globalThis.fetch = real; }
});

test("live date answers: source down or nothing found = no box", async () => {
  const real = globalThis.fetch;
  try {
    S._calReset(); src("down");
    for (const q of ["sunrise sunset paris", "moon phase today", "next full moon", "next solar eclipse", "public holidays germany 2027", "today in history", "who was born today"]) expect([q, await box(q)]).toEqual([q, null]);
    S._calReset(); src();
    expect(await box("public holidays narnia 2027")).toBe(null); // no such country at Nager.Date
    expect(await box("what happened on july 20 1001")).toBe(null); // nothing that year
    // task 347: no languages count = no birthdays box; the UK's nationwide days still show without the region names
    S._calReset(); src("nowd");
    expect(await box("who was born today")).toBe(null);
    expect((await box("uk bank holidays 2027")).parts).toEqual(["Jan 1 New Year's Day", "Mar 26 Good Friday", "May 3 Early May Bank Holiday", "May 31 Spring Bank Holiday", "Dec 27 Christmas Day", "Dec 28 St. Stephen's Day"]);
  } finally { globalThis.fetch = real; }
});
