// ----- server/05-wx.js: weather card data (Round 5, task 85): place -> position on this server, Open-Meteo forecast -----
// SNIPPETS.md Round 5 5.1.2 + V5: the place word is resolved HERE from GeoNames' cities file (cities over 15,000 people,
// downloaded once, kept in the data dir, refreshed monthly); Open-Meteo's geocoder only for a place not in it (then
// kept forever in wx-geo.json). Only a position rounded to 0.1° (~10 km) goes to Open-Meteo; replies are cached per
// position 15 min, and the last one stays as the answer (its own "as of" time) when Open-Meteo doesn't answer.
import zlib from "node:zlib";
const GEO_ZIP = "https://download.geonames.org/export/dump/cities15000.zip";
const GEO_A1 = "https://download.geonames.org/export/dump/admin1CodesASCII.txt";
const wxNorm = (s) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.'’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// The one file of a GeoNames zip (stored or deflated), or "" -> text
export const unzipOne = (buf) => {
  try {
    const b = Buffer.from(buf);
    let e = b.length - 22;
    while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
    if (e < 0) return "";
    const cd = b.readUInt32LE(e + 16);
    if (b.readUInt32LE(cd) !== 0x02014b50) return "";
    const meth = b.readUInt16LE(cd + 10), size = b.readUInt32LE(cd + 20), loc = b.readUInt32LE(cd + 42);
    if (b.readUInt32LE(loc) !== 0x04034b50) return "";
    const start = loc + 30 + b.readUInt16LE(loc + 26) + b.readUInt16LE(loc + 28);
    const data = b.subarray(start, start + size);
    return (meth === 8 ? zlib.inflateRawSync(data) : data).toString("utf8");
  } catch { return ""; }
};
// cities15000.txt (+ admin1CodesASCII.txt) -> { cities: [[name, cc, a1code, a1name, lat, lon, pop]], by: Map(norm -> [i]) }
export const geoIndex = (txt, a1txt = "") => {
  const a1 = new Map();
  for (const l of String(a1txt).split("\n")) { const c = l.split("\t"); if (c.length >= 3) a1.set(c[0], c[2] || c[1]); }
  const cities = [], by = new Map();
  const add = (k, i) => { if (!k || k.length < 2 || k.length > 40) return; const a = by.get(k); if (!a) by.set(k, [i]); else if (a[a.length - 1] !== i) a.push(i); };
  for (const l of String(txt).split("\n")) {
    const c = l.split("\t");
    if (c.length < 15 || c[6] !== "P") continue;
    const lat = Number(c[4]), lon = Number(c[5]), pop = Number(c[14]) || 0;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const i = cities.length;
    cities.push([c[1], c[8], c[10], a1.get(`${c[8]}.${c[10]}`) || "", lat, lon, pop]);
    add(wxNorm(c[1]), i); add(wxNorm(c[2]), i);
    // other names in Latin letters only ("NYC", "St. Louis", "Philly"); other scripts never come from an English search
    for (const n of String(c[3] || "").split(",")) if (/^[A-Za-z .'’-]+$/.test(n)) add(wxNorm(n), i);
  }
  return { cities, by };
};
const REGION = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch { return null; } })();
const ccName = (cc) => { try { return (REGION && REGION.of(cc)) || cc; } catch { return cc; } };
const CC_ALIAS = { usa: "US", us: "US", america: "US", uk: "GB", england: "GB", scotland: "GB", wales: "GB", britain: "GB" };
// Does a qualifier ("pa", "pennsylvania", "france", "uk") name this city's state or country?
const qualOk = (c, ql) => {
  if (!ql) return true;
  if (CC_ALIAS[ql]) return c[1] === CC_ALIAS[ql];
  if (ql.length === 2 && c[1] === "US" && c[2].toLowerCase() === ql) return true;
  if (ql.length === 2 && c[1].toLowerCase() === ql) return true;
  return wxNorm(c[3]) === ql || wxNorm(ccName(c[1])) === ql;
};
export const placeLabel = (name, cc, a1code, a1name) => (cc === "US" ? `${name}, ${a1code || a1name}` : `${name}, ${ccName(cc)}`).replace(/, $/, "");
// "pittsburgh", "pittsburgh pa", "paris france", "st louis missouri", "nyc" -> the most populous city that matches
export const placeIn = (idx, place) => {
  if (!idx || !idx.by) return null;
  const w = wxNorm(place).split(" ").filter(Boolean);
  if (!w.length || w.length > 6) return null;
  for (let k = 0; k <= Math.min(3, w.length - 1); k++) {
    const name = w.slice(0, w.length - k).join(" "), ql = w.slice(w.length - k).join(" ");
    const hits = (idx.by.get(name) || []).map((i) => idx.cities[i]).filter((c) => qualOk(c, ql));
    if (!hits.length) continue;
    const c = hits.sort((a, b) => b[6] - a[6])[0];
    return { label: placeLabel(c[0], c[1], c[2], c[3]), lat: c[4], lon: c[5] };
  }
  return null;
};
let GEO = null, _geoLoad = null;
const geoFile = () => `${DIR}/geo-cities.txt`, a1File = () => `${DIR}/geo-admin1.txt`;
const geoLoad = () => _geoLoad || (_geoLoad = (async () => {
  let txt = "", a1 = "", fresh = false;
  try { const st = fs.statSync(geoFile()); fresh = Date.now() - st.mtimeMs < 30 * 86400000; txt = fs.readFileSync(geoFile(), "utf8"); a1 = fs.readFileSync(a1File(), "utf8"); } catch {}
  if (!fresh || !txt) {
    try {
      const r = await (_fetch || fetch)(GEO_ZIP, { signal: AbortSignal.timeout(60000) });
      const t = r && r.ok ? unzipOne(await r.arrayBuffer()) : "";
      const ra = await net(GEO_A1, { timeout: 30000, max: 2_000_000 });
      if (t.length > 1_000_000 && ra.status === 200) { txt = t; a1 = ra.text; fs.writeFileSync(geoFile(), txt); fs.writeFileSync(a1File(), a1); why("wxgeo", "downloaded"); }
      else why("wxgeo", `download failed (${r ? r.status : "no answer"})`);
    } catch (e) { why("wxgeo", `download error: ${String(e && e.message || e).slice(0, 60)}`); }
  }
  if (txt) GEO = geoIndex(txt, a1);
  _geoLoad = null;
  return GEO;
})());
if (!process.env.CT_NO_TIMERS) setTimeout(() => geoLoad().catch(() => {}), 20000);
// Places not in the cities file: Open-Meteo's geocoder, asked once per place, kept forever (a null too, for a day)
const gcFile = () => `${DIR}/wx-geo.json`;
let GC = null;
const gcRead = () => { if (GC) return GC; try { GC = JSON.parse(fs.readFileSync(gcFile(), "utf8")) || {}; } catch { GC = {}; } return GC; };
const geocode = async (place, now = Date.now()) => {
  const k = wxNorm(place), gc = gcRead();
  if (gc[k] && (gc[k].v || now - gc[k].t < 86400000)) return gc[k].v;
  const w = k.split(" ");
  let v = null, failed = false;
  for (let n = 0; n <= Math.min(2, w.length - 1) && !v; n++) {
    const name = w.slice(0, w.length - n).join(" "), ql = w.slice(w.length - n).join(" ");
    const r = await net(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=10&language=en&format=json`, { timeout: 3000, max: 200000, accept: "application/json" });
    let res = [];
    try { res = r.status === 200 ? JSON.parse(r.text).results || [] : []; } catch {}
    const hits = res.filter((x) => x && Number.isFinite(x.latitude) && /^PPL/.test(String(x.feature_code || "PPL")) && qualOk([x.name, String(x.country_code || ""), "", String(x.admin1 || ""), 0, 0, 0], ql));
    const c = hits.sort((a, b) => (b.population || 0) - (a.population || 0))[0];
    if (c) v = { label: placeLabel(String(c.name), String(c.country_code || ""), "", String(c.admin1 || "")), lat: c.latitude, lon: c.longitude };
    if (r.status !== 200) { failed = true; break; }
  }
  if (v || !failed) gc[k] = { t: now, v };
  try { fs.writeFileSync(gcFile(), JSON.stringify(gc)); } catch {}
  return v;
};
// Open-Meteo's reply -> the card's data (°C; the page converts): now, the next 24 hours, 7 days
export const wxShape = (j) => {
  const c = j && j.current, h = j && j.hourly, d = j && j.daily;
  if (!c || !h || !d || !Array.isArray(h.time) || !Array.isArray(d.time) || !Number.isFinite(c.temperature_2m)) return null;
  const i0 = Math.max(0, h.time.findIndex((t) => t > c.time));
  const hours = h.time.slice(i0, i0 + 24).map((t, k) => ({ t, c: h.temperature_2m[i0 + k], code: h.weather_code[i0 + k], p: (h.precipitation_probability || [])[i0 + k] ?? null, day: (h.is_day || [])[i0 + k] ?? 1 }));
  const days = d.time.slice(0, 7).map((t, k) => ({ d: t, hi: d.temperature_2m_max[k], lo: d.temperature_2m_min[k], code: d.weather_code[k], p: (d.precipitation_probability_max || [])[k] ?? null }));
  return { now: { t: c.time, c: c.temperature_2m, feels: c.apparent_temperature, code: c.weather_code, day: c.is_day ?? 1 }, hours, days };
};
const _wx = new Map();
export const wxFor = async (place, now = Date.now()) => {
  const p = String(place || "").trim().slice(0, 80);
  if (!p) return null;
  let at = placeIn(GEO, p);
  if (!at && !GEO) { await Promise.race([geoLoad(), new Promise((r) => setTimeout(r, 1500))]); at = placeIn(GEO, p); }
  if (!at) at = await geocode(p, now);
  if (!at) return why("wx", "place not found");
  const lat = Math.round(at.lat * 10) / 10, lon = Math.round(at.lon * 10) / 10, key = `${lat},${lon}`;
  const hit = _wx.get(key);
  if (hit && now - hit.at < 900000) return { place: at.label, ...hit };
  const r = await net(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code,is_day&hourly=temperature_2m,weather_code,precipitation_probability,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`, { timeout: 2500, max: 300000, accept: "application/json" });
  let w = null;
  try { w = r.status === 200 ? wxShape(JSON.parse(r.text)) : null; } catch {}
  why("wx", r.status !== 200 ? `Open-Meteo ${r.status ? `http ${r.status}` : "no answer"}` : w ? "ok" : "reply not understood");
  if (w) { const v = { at: now, ...w }; _wx.set(key, v); if (_wx.size > 200) _wx.delete(_wx.keys().next().value); return { place: at.label, ...v }; }
  return hit ? { place: at.label, ...hit } : null; // Open-Meteo down: the last answer, with its own time
};
