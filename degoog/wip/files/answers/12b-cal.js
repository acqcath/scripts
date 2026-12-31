// ----- answers/12b-cal.js: task 335: more date answers (week and workdays, holidays, sun, moon, on this day) -----
// Alex 2026-12-29 ("first seven groups"): pure math, conversion and on-page tools are computed here (calLocal: week
// number, days / weekdays / workdays between, leap year, days in a month, a date + N days, star sign, Chinese zodiac,
// the Hebrew / Islamic / Chinese date, and the yearly days that follow a calendar: Easter (03-dates), Ramadan and the
// Eids, Lunar New Year, Rosh Hashanah, Yom Kippur, Passover, Hanukkah (the browser's own calendars, Intl), Diwali (sun
// and moon positions)). A fact is looked up live at a named official source when searched and the card names it; source
// down = no box (calQuery + calAnswer: sunrise/sunset Open-Meteo, moon phases and eclipses U.S. Naval Observatory,
// public holidays Nager.Date, on this day Wikipedia). No fact tables in the code.
const CAL_MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const CAL_MONS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const calMon = (s) => CAL_MONS.findIndex((x) => x.startsWith(String(s).slice(0, 3)));
const calIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const calLong = (d) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const calShort = (d, y = true) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", ...(y ? { year: "numeric" } : {}) });
const calN = (n, w) => `${n.toLocaleString("en-US")} ${n === 1 ? w : `${w}s`}`;
const calCal = (d, from) => (from && dayDiff(from, d) ? { d: calIso(d), from: calIso(new Date(from.getFullYear(), from.getMonth(), from.getDate())) } : { d: calIso(d) });
// one day as people type it ("jan 1", "march 3 2027", "1st of may", "2027-01-03", "1/3/2027", "today", "tomorrow");
// no year = the nearest one (as task 324's day card)
const calDay = (s, now) => {
  const t = String(s || "").trim().replace(/^the /, "");
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (t === "today" || t === "now") return { d: base, y: true };
  if (t === "tomorrow") return { d: new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1), y: true };
  if (t === "yesterday") return { d: new Date(base.getFullYear(), base.getMonth(), base.getDate() - 1), y: true };
  let m, y = 0, mo = -1, da = 0;
  if ((m = new RegExp(`^${CAL_MON}\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?$`).exec(t))) { mo = calMon(m[1]); da = +m[2]; y = m[3] ? +m[3] : 0; }
  else if ((m = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${CAL_MON}(?:,? (\\d{4}))?$`).exec(t))) { mo = calMon(m[2]); da = +m[1]; y = m[3] ? +m[3] : 0; }
  else if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) { y = +m[1]; mo = +m[2] - 1; da = +m[3]; }
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) { y = +m[3]; mo = +m[1] - 1; da = +m[2]; }
  else return null;
  const mk1 = (yy) => { const x = new Date(yy, mo, da); return x.getMonth() === mo && x.getDate() === da ? x : null; };
  if (y) { const d = mk1(y); return d ? { d, y: true } : null; }
  const c = [-1, 0, 1].map((k) => mk1(now.getFullYear() + k)).filter(Boolean).sort((a, b) => Math.abs(dayDiff(now, a)) - Math.abs(dayDiff(now, b)));
  return c.length ? { d: c[0], y: false } : null;
};
// ISO 8601 week: weeks start Monday, week 1 holds the year's first Thursday
export const isoWeek = (d) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), wd = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - wd);
  const y = t.getUTCFullYear();
  return { w: Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7), y };
};
const c5isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
// Days from a to b, b not counted (as most day counters do); weekdays = Monday to Friday
const calSpan = (a, b) => {
  let days = 0, wk = 0;
  for (const d = new Date(a); d < b; d.setDate(d.getDate() + 1)) { days++; if (d.getDay() % 6) wk++; }
  return { days, wk };
};
// ----- Sun and moon positions (Meeus, Astronomical Algorithms ch. 25 and 47, main terms; ~0.02°): Diwali and star signs -----
const c5RAD = Math.PI / 180, c5sinD = (x) => Math.sin(x * c5RAD), c5n360 = (x) => ((x % 360) + 360) % 360;
const c5jdOf = (ms) => ms / 864e5 + 2440587.5;
export const sunLon = (ms) => {
  const T = (c5jdOf(ms) - 2451545) / 36525, M = 357.52911 + 35999.05029 * T;
  const C = (1.914602 - 0.004817 * T) * c5sinD(M) + (0.019993 - 0.000101 * T) * c5sinD(2 * M) + 0.000289 * c5sinD(3 * M);
  return c5n360(280.46646 + 36000.76983 * T + C - 0.00569 - 0.00478 * c5sinD(125.04 - 1934.136 * T));
};
const c5MOON_T = [[0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618], [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332], [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066], [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720], [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528], [0, 0, 1, -2, 10980], [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034], [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888], [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036]];
export const moonLon = (ms) => {
  const T = (c5jdOf(ms) - 2451545) / 36525;
  const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, Mp = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
  let s = 0;
  for (const [d, m, mp, f, c] of c5MOON_T) s += c * c5sinD(d * D + m * M + mp * Mp + f * F);
  return c5n360(218.3164477 + 481267.88123421 * T + s / 1e6 - 0.00478 * c5sinD(125.04 - 1934.136 * T));
};
const c5elong = (ms) => c5n360(moonLon(ms) - sunLon(ms));
// the moment the moon's lead over the sun reaches `deg`, between a and b (it grows ~12° a day: one crossing there)
const c5elongAt = (deg, a, b) => {
  const f = (t) => c5n360(c5elong(t) - deg + 180) - 180;
  let lo = a, hi = b;
  if (f(lo) > 0 || f(hi) < 0) return null;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (f(mid) < 0) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
};
// new moons from a to b (ms): where the lead wraps from ~359° to ~0°
const c5newMoons = (a, b) => {
  const out = [];
  for (let t = a; t < b; t += 864e5 / 2) { const e1 = c5elong(t), e2 = c5elong(t + 864e5 / 2); if (e2 < e1) { const x = c5elongAt(0, t - 1, t + 864e5 / 2 + 1); if (x) out.push(x); } }
  return out;
};
// Diwali (Lakshmi Puja): the amavasya (the moon's lead 348°-360°) that ends the month before the sun enters sidereal
// Scorpio (Lahiri ayanamsa), on the first evening in India (sunset ~17:40 IST = 12:10 UTC) that falls inside it
export const diwali = (y) => {
  const ayan = 23.853 + (y - 2000) * 0.013969;
  const nms = c5newMoons(Date.UTC(y, 8, 20), Date.UTC(y, 11, 1)).filter((t) => c5n360(sunLon(t) - (210 + ayan) + 180) - 180 < 0);
  const t2 = nms[nms.length - 1];
  if (!t2) return null;
  const t1 = c5elongAt(348, t2 - 2 * 864e5, t2);
  for (let k = -2; k <= 1; k++) {
    const day = new Date(t2 + 5.5 * 3600e3), ev = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + k, 12, 10);
    if (t1 && ev >= t1 && ev <= t2) return new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + k);
  }
  const d = new Date(t2 + 5.5 * 3600e3);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};
// ----- The browser's own calendars (Intl): a day's date in them, and the days of year y that fall on a date of theirs -----
const c5intlParts = (cal, d, o) => { try { return Object.fromEntries(new Intl.DateTimeFormat(`en-US-u-ca-${cal}`, { timeZone: "UTC", ...o }).formatToParts(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12)).map((p) => [p.type, p.value])); } catch { return null; } };
const calFind = (y, cal, test) => {
  const out = [];
  for (const d = new Date(y, 0, 1); d.getFullYear() === y; d.setDate(d.getDate() + 1)) { const p = c5intlParts(cal, d, { month: cal === "hebrew" ? "long" : "numeric", day: "numeric" }); if (p && test(p.month, +p.day)) out.push(new Date(d)); }
  return out;
};
const c5ISL = "islamic-umalqura";
// name -> [label, (y) -> [start, end?] | null, the line under the date]
const c5ISL_NOTE = "Umm al-Qura calendar · may start a day later where the moon is sighted";
const c5HEB_NOTE = "Hebrew calendar · begins at sundown the evening before";
const CAL_DAYS = [
  [/^(?:ramadan|ramadhan|ramzan)(?: start)?$/, "Ramadan", (y) => { const a = calFind(y, c5ISL, (m, d) => m === "9" && d === 1)[0]; if (!a) return null; const b = calFind(y + (a.getMonth() > 9 ? 1 : 0), c5ISL, (m, d) => m === "10" && d === 1).find((x) => x > a); return [a, b && new Date(b.getFullYear(), b.getMonth(), b.getDate() - 1)]; }, c5ISL_NOTE],
  [/^eid(?: al[- ]fitr| ul[- ]fitr)?$/, "Eid al-Fitr", (y) => [calFind(y, c5ISL, (m, d) => m === "10" && d === 1)[0]], c5ISL_NOTE],
  [/^eid (?:al|ul)[- ]adha$|^bakri eid$/, "Eid al-Adha", (y) => [calFind(y, c5ISL, (m, d) => m === "12" && d === 10)[0]], c5ISL_NOTE],
  [/^(?:islamic new year|hijri new year|muharram)$/, "Islamic New Year", (y) => [calFind(y, c5ISL, (m, d) => m === "1" && d === 1)[0]], c5ISL_NOTE],
  [/^(?:lunar new year|chinese new year|spring festival|seollal)$/, "Lunar New Year", (y) => [calFind(y, "chinese", (m, d) => m === "1" && d === 1)[0]], "Chinese calendar"],
  [/^rosh hashanah?$/, "Rosh Hashanah", (y) => [calFind(y, "hebrew", (m, d) => m === "Tishri" && d === 1)[0]], c5HEB_NOTE],
  [/^yom kippur$/, "Yom Kippur", (y) => [calFind(y, "hebrew", (m, d) => m === "Tishri" && d === 10)[0]], c5HEB_NOTE],
  [/^(?:passover|pesach)$/, "Passover", (y) => [calFind(y, "hebrew", (m, d) => m === "Nisan" && d === 15)[0]], c5HEB_NOTE],
  [/^(?:hanukkah|chanukah|hanukah)$/, "Hanukkah", (y) => { const a = calFind(y, "hebrew", (m, d) => m === "Kislev" && d === 25)[0]; return a ? [a, new Date(a.getFullYear(), a.getMonth(), a.getDate() + 7)] : null; }, c5HEB_NOTE],
  [/^(?:diwali|deepavali|divali)$/, "Diwali", (y) => [diwali(y)], "Lakshmi Puja · the new-moon evening in India"],
];
const c5ANIMALS = ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"];
const c5ELEMENTS = ["Metal", "Water", "Wood", "Fire", "Earth"];
const c5SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const c5signOf = (d) => Math.floor(sunLon(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12)) / 30);
const CAL_TODAY = "(?:today|today's date|todays date|the date|date today|date|now)";
const c5ALT_CAL = { hebrew: ["hebrew", "Hebrew date"], jewish: ["hebrew", "Hebrew date"], islamic: [c5ISL, "Islamic (Hijri) date"], hijri: [c5ISL, "Islamic (Hijri) date"], arabic: [c5ISL, "Islamic (Hijri) date"], chinese: ["chinese", "Chinese calendar"], lunar: ["chinese", "Chinese calendar"] };
const c5altDate = (cal, d) => {
  if (cal === "hebrew") { const p = c5intlParts(cal, d, { year: "numeric", month: "long", day: "numeric" }); return p && `${p.day} ${p.month} ${p.year}`; }
  if (cal === c5ISL) { const p = c5intlParts(cal, d, { year: "numeric", month: "long", day: "numeric" }); return p && `${p.day} ${p.month} ${p.year} AH`; }
  const p = c5intlParts(cal, d, { month: "numeric", day: "numeric", year: "numeric" });
  return p && `Month ${p.month.replace("bis", " (leap)")}, day ${p.day} · year of the ${c5ANIMALS[(((d.getFullYear() - (+p.month < 11 || d.getMonth() > 1 ? 0 : 1) - 4) % 12) + 12) % 12]}`;
};

export const calLocal = (q, nowMs = Date.now()) => {
  const now = new Date(nowMs);
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[?!.]+$/, "").replace(/^(?:how many|what is|what's|whats) /, "");
  if (!s || s.length > 80) return null;
  let m;
  // week number: "week number", "what week is it", "week number of march 3 2027", "what week of the year is it"
  if ((m = /^(?:(?:what|which|current|iso|this) )?week (?:number|no|#|of the year)(?: (?:is it|is today|today|now|this week|of the year))?(?: (?:of|for|on) (.+))?$|^(?:what|which) week(?: of the year)? is (?:it|this|today)(?: today| now)?$|^(?:what|which) week(?: number)? is (.+)$|^(.+?) week number$/.exec(s))) {
    const p = m[1] || m[2] || m[3] ? calDay(m[1] || m[2] || m[3], now) : { d: new Date(now.getFullYear(), now.getMonth(), now.getDate()) };
    if (!p) return null;
    const { w, y } = isoWeek(p.d), mon = new Date(p.d.getFullYear(), p.d.getMonth(), p.d.getDate() - ((p.d.getDay() + 6) % 7)), sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    return { kind: "date", label: m[1] || m[2] || m[3] ? `Week number · ${calShort(p.d)}` : "Week number · today", value: `Week ${w}`, detail: `ISO week · ${calShort(mon, false)} – ${calShort(sun)}`, copy: String(w), cal: calCal(p.d) };
  }
  // "days between jan 1 and mar 1", "workdays between jan 1 and mar 1", "business days from may 1 2027 to june 1 2027"
  if ((m = /^(days|weekdays|workdays|work days|working days|business days|weeks)(?: are there)? (?:between|from) (.+?) (?:and|to|until|till) (.+?)(?: are there)?$/.exec(s))) {
    const a = calDay(m[2], now);
    if (!a) return null;
    let b = calDay(m[3], now);
    if (!b) return null;
    // the end without a year: the first such day after the start
    if (!b.y) { const yb = [a.d.getFullYear(), a.d.getFullYear() + 1].map((y) => calDay(`${m[3]} ${y}`, now)).find((x) => x && x.d > a.d); if (yb) b = yb; }
    if (b.d <= a.d) return null;
    const { days, wk } = calSpan(a.d, b.d), work = !/^(?:days|weeks)$/.test(m[1]);
    const span = `${calShort(a.d)} – ${calShort(b.d)}`;
    if (m[1] === "weeks") return { kind: "date", label: "Weeks between", value: `${+(days / 7).toFixed(2)} weeks`, detail: `${span} · ${calN(days, "day")}`, copy: String(+(days / 7).toFixed(2)), cal: { d: calIso(b.d), from: calIso(a.d) } };
    return work
      ? { kind: "date", label: "Workdays", value: wk.toLocaleString("en-US"), detail: `${span} · Monday to Friday, end day not counted, holidays not removed · ${calN(days, "day")} in all`, copy: String(wk), cal: { d: calIso(b.d), from: calIso(a.d) } }
      : { kind: "date", label: "Days between", value: calN(days, "day"), detail: `${span} · end day not counted · ${calN(wk, "weekday")}`, copy: String(days), cal: { d: calIso(b.d), from: calIso(a.d) } };
  }
  // "is 2028 a leap year", "2028 leap year", "next leap year", "when is the next leap year"
  if ((m = /^(?:is (\d{4}) a leap year|(\d{4}) (?:a )?leap year|leap year (\d{4})|(?:when is )?(?:the )?next leap year)$/.exec(s))) {
    const y = +(m[1] || m[2] || m[3]) || 0;
    if (y) {
      const leap = c5isLeap(y), why = y % 400 === 0 ? "divisible by 400" : y % 100 === 0 ? "divisible by 100 but not 400" : y % 4 === 0 ? "divisible by 4" : "not divisible by 4";
      return { kind: "date", label: `Is ${y} a leap year?`, value: leap ? "Yes" : "No", detail: `${leap ? 366 : 365} days · ${why}${leap ? ` · February 29 is a ${new Date(y, 1, 29).toLocaleDateString("en-US", { weekday: "long" })}` : ""}`, copy: leap ? "Yes" : "No" };
    }
    let n = now.getFullYear() + 1; while (!c5isLeap(n)) n++;
    const f = new Date(n, 1, 29);
    return { kind: "date", label: "Next leap year", value: String(n), detail: `February 29, ${n} is a ${f.toLocaleDateString("en-US", { weekday: "long" })}`, copy: String(n), cal: calCal(f, now) };
  }
  // "days in february 2028", "how many days in february", "days in 2028"
  if ((m = new RegExp(`^days (?:are )?(?:there )?in (?:the month of )?${CAL_MON}(?:,? (\\d{4}))?$`).exec(s))) {
    const y = m[2] ? +m[2] : now.getFullYear(), mo = calMon(m[1]), n = new Date(y, mo + 1, 0).getDate();
    const name = new Date(y, mo, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    return { kind: "date", label: `Days in ${name}`, value: `${n} days`, detail: mo === 1 ? `${c5isLeap(y) ? "a" : "not a"} leap year` : `${name} starts on a ${new Date(y, mo, 1).toLocaleDateString("en-US", { weekday: "long" })}`, copy: String(n) };
  }
  if ((m = /^days (?:are )?(?:there )?in (?:the year )?(\d{4})$/.exec(s))) {
    const y = +m[1], n = c5isLeap(y) ? 366 : 365;
    return { kind: "date", label: `Days in ${y}`, value: `${n} days`, detail: c5isLeap(y) ? "a leap year" : "not a leap year", copy: String(n) };
  }
  // "jan 1 + 45 days", "march 3 2027 plus 2 weeks", "45 days after jan 1", "10 days before christmas" stays with 03-dates
  let base = null, n = 0, u = "", sign = 1;
  if ((m = /^(.+?) ?(\+|-|plus|minus) ?(\d{1,5}) (days?|weeks?|months?|years?)$/.exec(s))) { base = m[1]; sign = m[2] === "-" || m[2] === "minus" ? -1 : 1; n = +m[3]; u = m[4]; }
  else if ((m = /^(?:what (?:date|day) is )?(\d{1,5}) (days?|weeks?|months?|years?) (after|before|from) (.+)$/.exec(s)) && !/^(?:today|now)$/.test(m[4])) { base = m[4]; sign = m[3] === "before" ? -1 : 1; n = +m[1]; u = m[2]; }
  if (base) {
    const p = calDay(base, now);
    if (!p) return null;
    const d = new Date(p.d), un = u.replace(/s$/, "");
    if (un === "day") d.setDate(d.getDate() + sign * n); else if (un === "week") d.setDate(d.getDate() + sign * n * 7); else if (un === "month") d.setMonth(d.getMonth() + sign * n); else d.setFullYear(d.getFullYear() + sign * n);
    if (isNaN(d)) return null;
    return { kind: "date", label: `${calShort(p.d, p.d.getFullYear() !== d.getFullYear())} ${sign < 0 ? "−" : "+"} ${calN(n, un)}`, value: calLong(d), detail: un === "day" ? "" : `${calN(Math.abs(dayDiff(p.d, d)), "day")} ${sign < 0 ? "before" : "after"}`, copy: calIso(d), cal: { d: calIso(d), from: calIso(p.d) } };
  }
  // star sign: "zodiac sign march 3", "march 3 zodiac", "what sign is march 3", "star sign for 3rd of march"
  if ((m = /^(?:(?:what )?(?:zodiac|star|astrological|astrology|horoscope) sign(?: is| for| of)?|(?:what )?sign is|zodiac(?: for| of)?) (.+)$|^(.+?) (?:zodiac|zodiac sign|star sign|sign|horoscope sign)$/.exec(s))) {
    const p = calDay(m[1] || m[2], now);
    if (p) {
      const i = c5signOf(p.d), y = p.d.getFullYear();
      let a = new Date(p.d), b = new Date(p.d);
      while (c5signOf(new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1)) === i) a.setDate(a.getDate() - 1);
      while (c5signOf(new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1)) === i) b.setDate(b.getDate() + 1);
      const md = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      return { kind: "date", label: `Star sign · ${p.d.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`, value: c5SIGNS[i], detail: `${md(a)} – ${md(b)} in ${y} (by the sun's position; edges move a day some years)`, copy: c5SIGNS[i] };
    }
  }
  // Chinese zodiac: "chinese zodiac 1990", "1990 chinese zodiac", "what chinese zodiac is 1990", "year of the 2027"
  if ((m = /^(?:what )?(?:chinese|lunar) (?:zodiac|zodiac sign|zodiac animal|year|animal|sign)(?: (?:for|of|is|in))?(?: (\d{4}))?$|^(\d{4}) (?:chinese|lunar) (?:zodiac|zodiac sign|zodiac animal|year|animal|sign)$|^what chinese zodiac (?:animal |sign )?is (\d{4})$/.exec(s))) {
    const y = +(m[1] || m[2] || m[3]) || now.getFullYear();
    if (y < 1900 || y > 2100) return null;
    const a = calFind(y, "chinese", (mo, d) => mo === "1" && d === 1)[0], b = calFind(y + 1, "chinese", (mo, d) => mo === "1" && d === 1)[0];
    if (!a || !b) return null;
    const animal = c5ANIMALS[(((y - 4) % 12) + 12) % 12], el = c5ELEMENTS[Math.floor((((y % 10) + 10) % 10) / 2)];
    const end = new Date(b.getFullYear(), b.getMonth(), b.getDate() - 1);
    return { kind: "date", label: `Chinese zodiac · ${y}`, value: `${el} ${animal}`, detail: `${a.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}; born in January or early February = the year before's animal`, copy: animal };
  }
  // the date in another calendar: "today in hebrew calendar", "hebrew date today", "hijri date", "jan 1 2027 in hebrew"
  if ((m = new RegExp(`^(?:${CAL_TODAY}|(.+?)) (?:in|on) (?:the )?(hebrew|jewish|islamic|hijri|arabic|chinese|lunar) (?:calendar|date)$|^(?:what is )?(?:the )?(?:${CAL_TODAY} )?(?:(hebrew|jewish|islamic|hijri|chinese|lunar) (?:calendar )?date)(?: today| now| of (.+?))?$|^(hebrew|jewish|islamic|hijri) date (?:of|for) (.+)$`).exec(s))) {
    const k = m[2] || m[3] || m[5], when = m[1] || m[4] || m[6];
    const p = when ? calDay(when, now) : { d: new Date(now.getFullYear(), now.getMonth(), now.getDate()) };
    if (!p || !c5ALT_CAL[k]) return null;
    const [cal, label] = c5ALT_CAL[k], v = c5altDate(cal, p.d);
    if (!v) return null;
    return { kind: "date", label: `${label} · ${when ? calShort(p.d) : "today"}`, value: v, detail: `${calLong(p.d)}${cal === "hebrew" ? " · begins at the sundown before" : cal === c5ISL ? " · Umm al-Qura calendar" : ""}`, copy: v, cal: calCal(p.d) };
  }
  // a day of another calendar: "ramadan 2027", "when is diwali", "lunar new year 2027 date", "eid al adha 2027"
  if ((m = /^(?:(when|what day|what date)(?: is| does| will| was)? )?(?:the )?(.+?)(?: (\d{4}))?(?: (date|dates|start|begin|begins|start date|day))?$/.exec(s))) {
    const name = m[2].replace(/ (?:start|begins?|starts)$/, ""), yr = m[3] ? +m[3] : 0, asked = !!(m[1] || m[3] || m[4]);
    const h = CAL_DAYS.find(([re]) => re.test(name));
    if (!h || !asked || (yr && (yr < 1900 || yr > 2100))) return null;
    // no year: the next one (still on today counts)
    let r = null, y = yr || now.getFullYear();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (let k = 0; k < 2; k++, y++) { const x = h[2](y); if (x && x[0] && (yr || (x[1] || x[0]) >= today)) { r = x; break; } if (yr) break; }
    if (!r || !r[0]) return null;
    const [a, b] = r, n = dayDiff(today, a);
    const rel = n === 0 ? "today" : n === 1 ? "tomorrow" : n > 0 ? `in ${calN(n, "day")}` : `${calN(-n, "day")} ago`;
    return { kind: "date", label: `${h[1]} ${a.getFullYear()}`, value: b ? `${calShort(a)} – ${calShort(b)}` : calLong(a), detail: `${b ? `${calN(dayDiff(a, b) + 1, "day")} · ` : ""}${rel} · ${h[3]}`, copy: calIso(a), cal: calCal(a, today) };
  }
  return null;
};

// ----- Live: the searches that need an official source (page/04 asks /cal, server/05-cal looks it up) -----
// calQuery(q) -> { k, ... } or null. k: sun (p = place, or "" = the browser's time zone city), moon (n: "now" | "full"
// | "new"), eclipse (y = a year or 0 = the next), hol (c = country words, y), otd (t: events | births | deaths, md
// = "MM-DD" or "" = today, y = a year to pick). Only these words are sent.
const c5SUN_W = "(sunrise and sunset|sunset and sunrise|sunrise sunset|sunrise|sunset|sun ?rise|sun ?set|day length|length of (?:the )?day|daylight hours|hours of daylight|how long is the day|daylight)";
const c5PLACE_OK = (p) => !p || (/^[\p{L}][\p{L}' .-]*(?:,? [\p{L}][\p{L}' .-]*){0,3}$/u.test(p) && !/\b(?:boulevard|strip|movie|film|song|lyrics|tequila|senior|living|beach|hotel|resort|yoga|painting|photo|photos|picture|pictures|wallpaper|quotes|drawing|color|colors|on mars|meaning|tattoo|cocktail|club|series|show)\b/.test(p));
export const calQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[?!.]+$/, "").replace(/^(?:what is|what's|whats) /, "");
  if (!s || s.length > 80 || s.startsWith("!")) return null;
  let m;
  // sun
  {
    const t = s.replace(/^(?:what time is|what time's|when is|when's|time of|times of) (?:the )?/, "").replace(/ (?:today|tonight|tomorrow|now)$/, "").replace(/ (?:today|tomorrow)(?= (?:in|at|for) )/, "");
    const asked = t !== s || /^(?:sunrise and sunset|sunset and sunrise|sunrise sunset|day length|length of|daylight hours|hours of daylight|how long is the day)/.test(t) || / times?\b/.test(t);
    if ((m = new RegExp(`^${c5SUN_W}(?: times?)?(?: (?:today|tomorrow))?(?:(?: in| at| for)? (.+))?$`).exec(t)) && (asked || (m[2] && / (?:in|at|for) /.test(` ${t.slice(m[1].length)} `)))) {
      const p = (m[2] || "").replace(/^(?:in|at|for) /, "").replace(/ (?:today|tomorrow)$/, "").trim();
      if (m[1] === "daylight" && !p) return null;
      if (c5PLACE_OK(p) && !/^(?:times?|today|tomorrow|here|near me|my area|my location)$/.test(p)) return { k: "sun", p, w: m[1], tm: /\btomorrow\b/.test(s) ? 1 : 0 };
    }
  }
  // moon
  if (/^(?:(?:current |today'?s |tonight'?s )?(?:moon phase|phase of (?:the )?moon|lunar phase)(?: today| tonight| now)?|(?:what|which) (?:phase is the moon|is the moon phase|moon phase is it|moon is it|moon is tonight)(?: today| tonight| now)?|moon (?:tonight|today)|is it a full moon(?: tonight| today)?|is (?:there|tonight) a full moon(?: tonight)?)$/.test(s)) return { k: "moon", n: "now" };
  if ((m = /^(?:when is )?(?:the )?next (full|new) moon$|^(?:when is )?(?:the )?(full|new) moon (?:date|this month|next)$/.exec(s))) return { k: "moon", n: m[1] || m[2] };
  // eclipse
  if ((m = /^(?:when is )?(?:the )?next (?:total )?(?:solar )?eclipse$|^(?:solar eclipses?|eclipses?) (\d{4})$|^(\d{4}) (?:solar )?eclipses?$/.exec(s))) return { k: "eclipse", y: +(m[1] || m[2]) || 0 };
  // public holidays of a country
  if ((m = /^(?:(?:public|bank|national|federal|official|government|statutory) holidays?(?: in| of| for)? (.+?)|(.+?) (?:public|bank|national|federal|official|statutory) holidays?|holidays in (.+?))(?: (\d{4}))?$/.exec(s)) || (m = /^(federal|bank) holidays?(?: (\d{4}))?$/.exec(s))) {
    if (m.length === 3) return { k: "hol", c: m[1] === "federal" ? "united states" : "united kingdom", y: +m[2] || 0 };
    const c = (m[1] || m[2] || m[3] || "").replace(/^the /, "").replace(/ (\d{4})$/, "").trim(), y = +m[4] || +((/ (\d{4})$/.exec(m[1] || m[2] || m[3] || "") || [])[1]) || 0;
    if (c && /^[a-z][a-z .'-]*$/.test(c) && c.split(" ").length <= 4 && !/\b(?:list|calendar|this|next|year|month|week|weekend|days?|deals|sale|movie|movies|songs?|card|cards|cookie|cookies|recipes?|decor|ideas|packages|travel|destinations|vacation|pay|schedule|hours|open|closed|ups|usps|fedex|bank|banks|stock|market|school|schools)\b/.test(c)) return { k: "hol", c, y };
    return null;
  }
  // on this day (Wikipedia's feed)
  if (/^(?:today in history|this day in history|on this day(?: in history)?|(?:what|which events) happened (?:on this day|today)(?: in history)?|history today|events today in history|historical events today)$/.test(s)) return { k: "otd", t: "events", md: "", y: 0 };
  if (/^(?:who was born today|who were born today|famous (?:people|birthdays?) (?:born )?today|celebrity birthdays today|(?:whose|who's) birthday is (?:it )?today|born today|birthdays today)$/.test(s)) return { k: "otd", t: "births", md: "", y: 0 };
  if (/^(?:who died today|famous (?:people who died|deaths) today|died today)$/.test(s)) return { k: "otd", t: "deaths", md: "", y: 0 };
  if ((m = new RegExp(`^(?:what happened|what events happened|events|historical events|this day in history|on this day)(?: on| in history on)? (?:${CAL_MON}\\.? (\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${CAL_MON})(?:,? (\\d{4}))?$`).exec(s))) {
    const mo = calMon(m[1] || m[4]) + 1, d = +(m[2] || m[3]);
    if (d < 1 || d > new Date(2024, mo, 0).getDate()) return null;
    return { k: "otd", t: "events", md: `${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`, y: +m[5] || 0 };
  }
  if ((m = new RegExp(`^(?:who was born|famous (?:people|birthdays?)(?: born)?|celebrities born|born|famous people who died|who died)(?: on)? ${CAL_MON}\\.? (\\d{1,2})(?:st|nd|rd|th)?$`).exec(s))) {
    const mo = calMon(m[1]) + 1, d = +m[2];
    if (d < 1 || d > new Date(2024, mo, 0).getDate()) return null;
    return { k: "otd", t: /died/.test(s) ? "deaths" : "births", md: `${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`, y: 0 };
  }
  return null;
};
// The browser's time zone city for a sun search without a place ("America/New_York" -> "New York")
export const tzCity = (tz) => { const c = String(tz || "").split("/").pop().replace(/_/g, " "); return /^[A-Z][A-Za-z .'-]+$/.test(c) && !/^(?:UTC|GMT|Etc)/.test(c) ? c : ""; };
const c5yr = (x) => (+x.year < 0 ? `${-x.year} BC` : String(x.year));
const c5otdMd = (md) => { const [mo, d] = md.split("-").map(Number); return new Date(2024, mo - 1, d).toLocaleDateString("en-US", { month: "long", day: "numeric" }); };
const c5hm = (iso) => { const m = /T(\d{2}):(\d{2})/.exec(String(iso || "")); if (!m) return ""; const h = +m[1]; return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`; };
const c5MOON_NAMES = { NewMoon: "New moon", FirstQuarter: "First quarter", FullMoon: "Full moon", LastQuarter: "Last quarter", WaxingCrescent: "Waxing crescent", WaxingGibbous: "Waxing gibbous", WaningGibbous: "Waning gibbous", WaningCrescent: "Waning crescent" };
const c5ymd = (o) => (o && o.year ? new Date(o.year, o.month - 1, o.day) : null);
// cq: calQuery; d: the server's reply (server/05-cal calFor). Anything missing = no card.
export const calAnswer = (cq, d) => {
  if (!cq || !d || typeof d !== "object") return null;
  if (cq.k === "sun") {
    if (!d.place || !d.rise || !d.set) return null;
    const len = +d.len > 0 ? `${Math.floor(d.len / 3600)} h ${Math.round((d.len % 3600) / 60)} min of daylight` : "";
    const one = /^(?:sunrise|sun ?rise)$/.test(cq.w || "") ? "rise" : /^(?:sunset|sun ?set)$/.test(cq.w || "") ? "set" : "";
    const value = one === "rise" ? `Sunrise ${c5hm(d.rise)}` : one === "set" ? `Sunset ${c5hm(d.set)}` : /day|daylight/.test(cq.w || "") && len ? len.replace(/ of daylight$/, "") : `Sunrise ${c5hm(d.rise)} · Sunset ${c5hm(d.set)}`;
    const day = c5ymd(d.day);
    return { kind: "cal", label: `${d.place}${day ? ` · ${calShort(day, false)}` : ""}`, src: "Open-Meteo", value, parts: [one === "rise" ? `Sunset ${c5hm(d.set)}` : one === "set" ? `Sunrise ${c5hm(d.rise)}` : /day|daylight/.test(cq.w || "") ? `Sunrise ${c5hm(d.rise)} · Sunset ${c5hm(d.set)}` : "", len, d.tz ? `local time (${d.tz})` : ""].filter(Boolean), copy: `${d.place}: sunrise ${c5hm(d.rise)}, sunset ${c5hm(d.set)}` };
  }
  if (cq.k === "moon") {
    const ph = Array.isArray(d.ph) ? d.ph.filter((x) => x && c5MOON_NAMES[x.phase] && x.year) : [];
    const at = (x) => `${calShort(c5ymd(x))}, ${x.time} UTC`;
    if (cq.n === "now") {
      if (!d.cur || !c5MOON_NAMES[d.cur]) return null;
      const next = ph[0];
      return { kind: "cal", label: `Moon · ${d.day ? calShort(c5ymd(d.day)) : "today"}`, src: "U.S. Naval Observatory", value: c5MOON_NAMES[d.cur], parts: [d.ill ? `${d.ill} lit` : "", next ? `${c5MOON_NAMES[next.phase].toLowerCase().replace(/^./, (c) => c.toUpperCase())} ${at(next)}` : ""].filter(Boolean), copy: `${c5MOON_NAMES[d.cur]}${d.ill ? ` (${d.ill} lit)` : ""}` };
    }
    const want = cq.n === "full" ? "FullMoon" : "NewMoon", hits = ph.filter((x) => x.phase === want);
    if (!hits.length) return null;
    const a = c5ymd(hits[0]);
    return { kind: "cal", label: `Next ${cq.n} moon`, src: "U.S. Naval Observatory", value: calLong(a), parts: [`${hits[0].time} UTC`, ...hits.slice(1, 3).map((x) => `then ${calShort(c5ymd(x), c5ymd(x).getFullYear() !== a.getFullYear())}`)], copy: calIso(a), cal: { d: calIso(a) } };
  }
  if (cq.k === "eclipse") {
    const e = Array.isArray(d.e) ? d.e.filter((x) => x && x.year && /eclipse/i.test(x.event || "")) : [];
    if (!e.length) return null;
    // task 354: the label says "solar eclipse" and the year once: each line names only its kind ("Annular") and day
    const a = c5ymd(e[0]), kindOf = (x) => String(x.event).replace(/ of .*$/, "").replace(/\s*solar eclipse$/i, "") || "Solar eclipse";
    return { kind: "cal", label: cq.y ? `Solar eclipses ${cq.y}` : "Next solar eclipse", src: "U.S. Naval Observatory", value: `${kindOf(e[0])} · ${calShort(a, !cq.y)}`, parts: e.slice(1, 3).map((x) => `${kindOf(x)} · ${calShort(c5ymd(x), c5ymd(x).getFullYear() !== (cq.y || a.getFullYear()))}`), copy: `${e[0].event}`, cal: { d: calIso(a) } };
  }
  if (cq.k === "hol") {
    const h = Array.isArray(d.h) ? d.h.filter((x) => x && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.name) : [];
    if (!h.length || !d.country) return null;
    const day = (x) => { const [y, mo, da] = x.date.split("-").map(Number); return new Date(y, mo - 1, da); };
    // task 347: nationwide days, and days in most regions with the few they are (not) in ("not in Scotland")
    const nat = h.filter((x) => x.global !== false), list = nat.length ? h.filter((x) => x.global !== false || x.where) : h;
    const one = (x, at) => `${at} ${x.name}${x.where ? ` (${x.where})` : ""}`;
    const md = (x) => day(x).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const today = d.today ? c5ymd(d.today) : null, next = today && list.find((x) => day(x) >= today);
    // task 354: the next day is named once (above the list, not in it), its year only when not the label's
    const nx = next && !cq.y ? next : null;
    return { kind: "cal", label: `Public holidays · ${d.country} ${d.y}`, src: "Nager.Date", value: nx ? `Next: ${one(nx, "").trim()} · ${calShort(day(nx), day(nx).getFullYear() !== +d.y)}` : `${(nat.length ? nat : list).length} nationwide public holidays`, parts: list.filter((x) => x !== nx).map((x) => one(x, md(x))), copy: list.map((x) => one(x, x.date)).join("\n") };
  }
  if (cq.k === "otd") {
    const it = Array.isArray(d.it) ? d.it.filter((x) => x && x.text && Number.isFinite(+x.year)) : [];
    if (!it.length || !d.md) return null;
    const date = c5otdMd(d.md);
    // the sentence goes on the smaller detail line (Wikipedia writes whole sentences; the value line stays short)
    if (cq.t === "events") {
      const pick = cq.y ? it.filter((x) => +x.year === cq.y) : it;
      if (!pick.length) return null;
      return { kind: "cal", label: `${cq.y ? `${date}, ${cq.y}` : `On this day · ${date}`}`, src: "Wikipedia", value: c5yr(pick[0]), detail: pick[0].text.replace(/ \([^()]*pictured\)/g, ""), copy: pick.slice(0, 4).map((x) => `${c5yr(x)}: ${x.text}`).join("\n") };
    }
    // task 354: Wikipedia's "(died 1954)" / "(born 1927)" become the years of the life ("1869–1954"); the label already
    // says born or died, so the line doesn't again
    const other = (x) => { const m = /\((?:died|born|d\.|b\.) (?:c\. )?(\d+(?: BC)?)\)/.exec(String(x.text)); return m ? m[1] : ""; };
    const bare = (t) => t.replace(/\s*\((?:died|born|d\.|b\.) [^()]*\)/g, "").trim();
    const who = (x) => bare(String(x.text).split(",")[0]), what = (x) => bare(String(x.text).split(",").slice(1).join(","));
    const life = (x) => (other(x) ? (cq.t === "births" ? `${c5yr(x)}–${other(x)}` : `${other(x)}–${c5yr(x)}`) : c5yr(x));
    return { kind: "cal", label: `${cq.t === "births" ? "Born" : "Died"} on ${date}`, src: "Wikipedia", value: who(it[0]), detail: `${what(it[0]) ? `${what(it[0])}, ` : ""}${life(it[0])}`, parts: it.slice(1, 8).map((x) => `${who(x)} (${c5yr(x)})`), copy: it.slice(0, 8).map((x) => `${c5yr(x)}: ${x.text}`).join("\n") };
  }
  return null;
};
