// ----- server/05-flt.js: flight card data (Round 5 5.1.8, task 85): AeroDataBox through RapidAPI, with Alex's own key -----
// Only the flight number goes out (and the key, in its header), and only when a key is saved in Settings. The free plan
// is 400 units a month, so replies are kept: 3 min while a flight can still change, 6 h once over, 10 min for "no such
// flight". The reply's shape is from a published client's models, unprobed (no key yet): WHY.flt says what came back
// (kill signal: any "no answer" / "odd reply" once a key is in).
let FLTKEY = "";
const _flt = new Map(), FLTST = { n: 0, ok: 0 };
export const fltKeySet = (k) => { const s = String(k || "").trim(), v = /^[\x21-\x7e]{10,200}$/.test(s) ? s : ""; if (v !== FLTKEY) _flt.clear(); FLTKEY = v; return !!v; };
const fltSide = (m) => {
  const a = m.airport || {}, s = (x) => String(x || "").slice(0, 40);
  return { code: s(a.iata || a.icao), city: s(a.municipalityName || a.shortName || a.name), sch: m.scheduledTime, rev: m.revisedTime, pred: m.predictedTime, rwy: m.runwayTime, term: s(m.terminal), gate: s(m.gate), belt: s(m.baggageBelt) };
};
// The provider's list (every leg of the nearest day) -> the one being asked about: in the air, else the next to leave
// (or arrived under 3 h ago), else the latest
export const fltPick = (list, now = Date.now()) => {
  const ms = (t) => Date.parse(String((t && t.utc) || "").replace(" ", "T"));
  const legs = (Array.isArray(list) ? list : []).filter((x) => x && x.departure && x.arrival)
    .map((x) => ({ x, d: ms(x.departure.revisedTime || x.departure.scheduledTime), a: ms(x.arrival.revisedTime || x.arrival.predictedTime || x.arrival.scheduledTime) }))
    .sort((p, q) => (p.d || 0) - (q.d || 0));
  const best = legs.find((l) => /^(EnRoute|Departed|Approaching)$/.test(l.x.status)) || legs.find((l) => (l.a || l.d) > now - 3 * 3600000) || legs[legs.length - 1];
  if (!best) return null;
  const x = best.x;
  return { airline: String((x.airline && x.airline.name) || "").slice(0, 40), status: String(x.status || ""), dep: fltSide(x.departure), arr: fltSide(x.arrival) };
};
// -> the flight, { nf }, { key } (refused), { limit }, or null (no answer: asked again next time)
export const fltFor = async (number, now = Date.now()) => {
  const n = String(number || "").trim().toUpperCase();
  if (!FLTKEY || !/^[A-Z0-9]{2}\d{1,4}$/.test(n)) return null;
  const c = _flt.get(n);
  if (c && now < c.until) return c.v;
  const r = await net(`https://aerodatabox.p.rapidapi.com/flights/number/${n}`, { timeout: 5000, max: 500_000, accept: "application/json", headers: { "X-RapidAPI-Key": FLTKEY, "X-RapidAPI-Host": "aerodatabox.p.rapidapi.com" } }).catch(() => null);
  const status = (r && r.status) || 0;
  let v = null;
  if (status === 200) { try { const j = r.text.trim() ? JSON.parse(r.text) : []; v = fltPick(j, now) || (Array.isArray(j) && !j.length ? { nf: true } : null); } catch {} }
  else if (status === 204 || status === 404) v = { nf: true };
  else if (status === 401 || status === 403) v = { key: true };
  else if (status === 429) v = { limit: true };
  FLTST.n++; if (v && (v.dep || v.nf)) FLTST.ok++;
  why("flt", `ok ${FLTST.ok}/${FLTST.n}${v && v.dep ? (v.dep.sch && v.arr.sch ? "" : " · last: no times") : v && v.nf ? " · last: no such flight" : v && v.key ? ` · last: key refused ${status}` : v && v.limit ? " · last: limit" : status === 200 ? " · last: odd reply" : ` · last: no answer ${status}`}`);
  if (!v) return null;
  if (_flt.size > 100) _flt.clear();
  _flt.set(n, { until: now + (v.dep ? (/^(Arrived|Canceled)$/.test(v.status) ? 6 * 3600000 : 180000) : v.nf ? 600000 : 60000), v });
  return v;
};
