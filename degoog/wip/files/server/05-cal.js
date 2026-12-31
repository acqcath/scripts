// ----- server/05-cal.js: task 335: the date answers that need an official source, looked up live when searched -----
// Alex 2026-12-29: no fact tables in the code; the box names its source; source down = no box. Only the words the card
// needs go out: a place (Open-Meteo, as the weather card), a date (U.S. Naval Observatory moon phases and solar
// eclipses), a country and year (Nager.Date), a month and day (Wikipedia's on-this-day feed). answers/12b-cal.js
// calQuery picks the search, calAnswer draws the card from what calFor returns. Replies are kept a while (sun 6 h, the
// rest a day; Nager.Date's country list 30 days). Counted in WHY.cal.
// Task 347: a holiday Nager.Date lists per region but that holds in every region it names anywhere that year is nationwide
// (the UK's New Year's Day: England, Wales, Scotland and Northern Ireland, global false); one that holds in over half of
// them is shown with the few regions it is (not) in, named by Wikidata (ISO 3166-2 code, P300; names down = left out).
// People born or died on a day: most known first, by the number of languages their Wikipedia page is in (Wikidata
// sitelinks, one ask for the day's list); no count = no box.
const calSparql = (q) => `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`;
const calRows = (j) => (j && j.results && Array.isArray(j.results.bindings) ? j.results.bindings : []);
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
    if (!Array.isArray(h)) return null;
    // the same day listed twice for two groups of regions (Switzerland's Easter Monday) is one day
    const days = [];
    for (const x of h) {
      if (!x || !x.date) continue;
      const cs = Array.isArray(x.counties) ? x.counties.filter((c) => /^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(c)) : [], o = days.find((d) => d.date === x.date && d.name === x.name);
      if (o) { o.all = o.all || x.global !== false; o.cs = [...new Set([...o.cs, ...cs])]; } else days.push({ date: x.date, name: x.name, all: x.global !== false, cs });
    }
    const regs = [...new Set(days.flatMap((d) => d.cs))];
    for (const d of days) if (!d.all && regs.length && regs.every((c) => d.cs.includes(c))) d.all = true;
    // a regional day in most regions: the shorter side named, at most 3 regions
    const most = days.filter((d) => !d.all && d.cs.length * 2 > regs.length).map((d) => { const not = regs.filter((c) => !d.cs.includes(c)); return { d, side: not.length <= d.cs.length ? "not in" : "in", cs: not.length <= d.cs.length ? not : d.cs }; }).filter((x) => x.cs.length <= 3);
    let names = {};
    if (most.length) {
      const codes = [...new Set(most.flatMap((x) => x.cs))];
      for (const b of calRows(await calGet(calSparql(`SELECT ?c ?l WHERE { VALUES ?c { ${codes.map((c) => `"${c}"`).join(" ")} } ?i wdt:P300 ?c ; rdfs:label ?l . FILTER(lang(?l) = "en") }`), 30 * 86400e3, now))) {
        const c = b.c && b.c.value, l = b.l && b.l.value;
        if (c && l && !names[c]) names[c] = l;
      }
    }
    const where = new Map(most.filter((x) => x.cs.every((c) => names[c])).map((x) => [x.d, `${x.side} ${x.cs.map((c) => names[c]).join(", ")}`]));
    return { country: hit.name, y, today, h: days.map((d) => ({ date: d.date, name: d.name, global: d.all, ...(where.has(d) ? { where: where.get(d) } : {}) })) };
  }
  if (cq.k === "otd") {
    const md = cq.md || `${String(today.month).padStart(2, "0")}-${String(today.day).padStart(2, "0")}`, [mm, dd] = md.split("-");
    // today's events: Wikipedia's own picks ("selected"); a year asked: every event of the day, the picks first
    const types = cq.t === "events" ? (cq.y ? ["selected", "events"] : ["selected"]) : [cq.t];
    let it = [];
    for (const t of types) {
      const j = await calGet(`https://en.wikipedia.org/api/rest_v1/feed/onthisday/${t}/${mm}/${dd}`, 86400e3, now);
      if (!j || !Array.isArray(j[t])) return null;
      it.push(...j[t].map((x) => ({ text: x.text, year: x.year, q: String((x.pages && x.pages[0] && x.pages[0].wikibase_item) || "") })));
    }
    it = it.filter((x, i) => it.findIndex((y) => y.text === x.text) === i);
    // people: the most known first, by how many languages' Wikipedias have their page (the feed lists every one of the day,
    // mostly young athletes); no count = no box
    if (cq.t !== "events") {
      const ids = [...new Set(it.map((x) => x.q).filter((q) => /^Q\d+$/.test(q)))], n = {};
      if (ids.length) for (const b of calRows(await calGet(calSparql(`SELECT ?i ?n WHERE { VALUES ?i { ${ids.map((q) => `wd:${q}`).join(" ")} } ?i wikibase:sitelinks ?n }`), 86400e3, now))) {
        const q = String((b.i && b.i.value) || "").split("/").pop(), c = +(b.n && b.n.value);
        if (q && c > 0) n[q] = c;
      }
      it = it.filter((x) => n[x.q]).sort((a, b) => n[b.q] - n[a.q]);
      if (!it.length) return why("cal", "no languages count");
    }
    return { md, it: it.slice(0, 40).map(({ text, year }) => ({ text, year })) };
  }
  return null;
};
export const _calReset = () => _cal.clear(); // tests
