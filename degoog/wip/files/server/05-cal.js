// ----- server/05-cal.js: task 335: the date answers that need an official source, looked up live when searched -----
// Alex 2026-12-29: no fact tables in the code; the box names its source; source down = no box. Only the words the card
// needs go out: a place (Open-Meteo, as the weather card), a date (U.S. Naval Observatory moon phases and solar
// eclipses), a country and year (Nager.Date), a month and day (Wikipedia's on-this-day feed). answers/12b-cal.js
// calQuery picks the search, calAnswer draws the card from what calFor returns. Replies are kept a while (sun 6 h, the
// rest a day; Nager.Date's country list 30 days). Counted in WHY.cal.
const _cal = new Lru(300);
const calGet = async (url, ttl, now) => {
  const hit = _cal.get(url);
  if (hit && now - hit.at < ttl) return hit.j;
  const r = await net(url, { timeout: 4000, max: 3_000_000, accept: "application/json", headers: { "user-agent": "degoog-clean-titles/1.0" } });
  let j = null;
  try { j = r.status === 200 ? JSON.parse(r.text) : null; } catch {}
  why("cal", j ? "ok" : `${url.split("/")[2]} ${r.status ? `http ${r.status}` : "no answer"}`);
  if (j) _cal.set(url, { at: now, j });
  return j;
};
// the browser's own day ("2026-12-30"), else the server's
const calToday = (day, now) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ""));
  if (m) return { year: +m[1], month: +m[2], day: +m[3] };
  const d = new Date(now);
  return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
};
const calIsoOf = (t) => `${t.year}-${String(t.month).padStart(2, "0")}-${String(t.day).padStart(2, "0")}`;
const CAL_ALIAS = { uk: "united kingdom", britain: "united kingdom", "great britain": "united kingdom", england: "united kingdom", us: "united states", usa: "united states", america: "united states", "the us": "united states", "the uk": "united kingdom" };
export const calFor = async (cq, o = {}, now = Date.now()) => {
  if (!cq) return null;
  const today = calToday(o.day, now);
  if (cq.k === "sun") {
    const p = String(cq.p || tzCity(o.tz) || "").trim().slice(0, 80);
    if (!p) return why("cal", "no place");
    let at = placeIn(GEO, p);
    if (!at && !GEO) { await Promise.race([geoLoad(), new Promise((r) => setTimeout(r, 1500))]); at = placeIn(GEO, p); }
    if (!at) at = await geocode(p, now);
    if (!at) return why("cal", "place not found");
    const lat = Math.round(at.lat * 100) / 100, lon = Math.round(at.lon * 100) / 100;
    const j = await calGet(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=sunrise,sunset,daylight_duration&timezone=auto&forecast_days=2`, 6 * 3600e3, now);
    const dl = j && j.daily, i = cq.tm ? 1 : 0;
    if (!dl || !Array.isArray(dl.sunrise) || !dl.sunrise[i] || !dl.sunset[i]) return null;
    const [y, mo, d] = String(dl.time[i]).split("-").map(Number);
    return { place: at.label, day: { year: y, month: mo, day: d }, rise: dl.sunrise[i], set: dl.sunset[i], len: Array.isArray(dl.daylight_duration) ? dl.daylight_duration[i] : 0, tz: j.timezone_abbreviation || "" };
  }
  if (cq.k === "moon") {
    const ph = await calGet(`https://aa.usno.navy.mil/api/moon/phases/date?date=${calIsoOf(today)}&nump=8`, 86400e3, now);
    const list = ph && Array.isArray(ph.phasedata) ? ph.phasedata.map((x) => ({ ...x, phase: String(x.phase || "").replace(/\s+/g, "") })) : null;
    if (!list) return null;
    if (cq.n !== "now") return { ph: list };
    const one = await calGet(`https://aa.usno.navy.mil/api/rstt/oneday?date=${calIsoOf(today)}&coords=0,0&tz=0`, 86400e3, now), dd = one && one.properties && one.properties.data;
    // on the day of a main phase, that phase; otherwise USNO's phase for the day
    const main = list.find((x) => x.year === today.year && x.month === today.month && x.day === today.day);
    return dd && dd.curphase ? { cur: main ? main.phase : String(dd.curphase).replace(/\s+/g, ""), ill: dd.fracillum || "", day: today, ph: list.filter((x) => x !== main) } : null;
  }
  if (cq.k === "eclipse") {
    const ys = cq.y ? [cq.y] : [today.year, today.year + 1];
    const out = [];
    for (const y of ys) {
      const j = await calGet(`https://aa.usno.navy.mil/api/eclipses/solar/year?year=${y}`, 86400e3, now);
      if (!j || !Array.isArray(j.eclipses_in_year)) return null;
      out.push(...j.eclipses_in_year);
    }
    const t = calIsoOf(today);
    return { e: cq.y ? out : out.filter((x) => calIsoOf(x) >= t) };
  }
  if (cq.k === "hol") {
    const list = await calGet("https://date.nager.at/api/v3/AvailableCountries", 30 * 86400e3, now);
    if (!Array.isArray(list)) return null;
    const c = CAL_ALIAS[cq.c] || cq.c, hit = list.find((x) => x && String(x.name).toLowerCase() === c);
    if (!hit) return why("cal", "no such country");
    let y = cq.y || today.year, h = await calGet(`https://date.nager.at/api/v3/PublicHolidays/${y}/${hit.countryCode}`, 86400e3, now);
    // no year asked and this year's are all past: next year's
    if (!cq.y && Array.isArray(h) && !h.some((x) => x && String(x.date) >= calIsoOf(today))) { y++; h = await calGet(`https://date.nager.at/api/v3/PublicHolidays/${y}/${hit.countryCode}`, 86400e3, now); }
    return Array.isArray(h) ? { country: hit.name, y, today, h: h.map((x) => ({ date: x.date, name: x.name, global: x.global })) } : null;
  }
  if (cq.k === "otd") {
    const md = cq.md || `${String(today.month).padStart(2, "0")}-${String(today.day).padStart(2, "0")}`, [mm, dd] = md.split("-");
    // today's events: Wikipedia's own picks ("selected"); a year asked: every event of the day, the picks first
    const types = cq.t === "events" ? (cq.y ? ["selected", "events"] : ["selected"]) : [cq.t];
    let it = [];
    for (const t of types) {
      const j = await calGet(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/${t}/${mm}/${dd}`, 86400e3, now);
      if (!j || !Array.isArray(j[t])) return null;
      it.push(...j[t].map((x) => ({ text: x.text, year: x.year, pic: !!(x.pages && x.pages[0] && x.pages[0].thumbnail) })));
    }
    it = it.filter((x, i) => it.findIndex((y) => y.text === x.text) === i);
    // people: ones whose article has a picture, grown up, the newest first (the feed lists every one of the day)
    if (cq.t !== "events") { const p = it.filter((x) => x.pic && +x.year >= 1900 && +x.year <= today.year - 20); it = (p.length >= 3 ? p : it).sort((a, b) => b.year - a.year); }
    return { md, it: it.slice(0, 40).map(({ text, year }) => ({ text, year })) };
  }
  return null;
};
export const _calReset = () => _cal.clear(); // tests
