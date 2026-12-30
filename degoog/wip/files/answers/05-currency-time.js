// ----- answers/05-currency-time.js: currency (ECB rates), time zones, the Time / UUID / IP / speed cards -----
// ----- Currency, from the ECB's daily reference rates (the server fetches them once after each publication and the
// page keeps a copy, so the answer is local and instant). fx = { date: "2026-11-20", rates: { USD: 1.08, ... } } per EUR.
const CUR = { usd: "USD", "us dollar": "USD", "us dollars": "USD", dollar: "USD", dollars: "USD", "$": "USD", eur: "EUR", euro: "EUR", euros: "EUR", "€": "EUR",
  gbp: "GBP", pound: "GBP", pounds: "GBP", "british pound": "GBP", "british pounds": "GBP", "£": "GBP", jpy: "JPY", yen: "JPY", "¥": "JPY", cny: "CNY", yuan: "CNY", rmb: "CNY",
  cad: "CAD", "canadian dollar": "CAD", "canadian dollars": "CAD", aud: "AUD", "australian dollar": "AUD", "australian dollars": "AUD", chf: "CHF", "swiss franc": "CHF", "swiss francs": "CHF",
  inr: "INR", rupee: "INR", rupees: "INR", "₹": "INR", krw: "KRW", won: "KRW", mxn: "MXN", peso: "MXN", pesos: "MXN", "mexican peso": "MXN", "mexican pesos": "MXN", sek: "SEK", nok: "NOK", dkk: "DKK",
  pln: "PLN", zloty: "PLN", czk: "CZK", huf: "HUF", ron: "RON", bgn: "BGN", isk: "ISK", try: "TRY", lira: "TRY", brl: "BRL", real: "BRL", reais: "BRL", zar: "ZAR", rand: "ZAR", nzd: "NZD",
  sgd: "SGD", hkd: "HKD", thb: "THB", baht: "THB", idr: "IDR", rupiah: "IDR", myr: "MYR", ringgit: "MYR", php: "PHP", ils: "ILS", shekel: "ILS", shekels: "ILS" };
const SYM = { USD: "$", EUR: "€", GBP: "£", JPY: "¥", INR: "₹" };
const CUR_NAMES = Object.keys(CUR).sort((a, b) => b.length - a.length).map((n) => n.replace(/[$€£¥₹]/g, "\\$&")).join("|");
// Task 331: any other ISO code ("aed", "vnd") counts too when a rate source has it (checked in currency())
const CUR_ANY = `${CUR_NAMES}|[a-z]{3}`;
const CUR_RE = new RegExp(`^(?:convert\\s+)?(${CUR_ANY})?\\s*(${NUM})\\s*(${CUR_ANY})?\\s+(?:to|in|into|=)\\s+(${CUR_ANY})\\s*\\??$`, "i");
// Decimals: the currency's own (Intl: 0 for VND, 3 for KWD; 0 for the few the ECB card always rounded); an amount that
// would show as 0.00 keeps 3 significant digits instead
const curDigits = (c) => { if (c === "JPY" || c === "KRW" || c === "ISK" || c === "HUF" || c === "IDR") return 0; try { return new Intl.NumberFormat("en-US", { style: "currency", currency: c }).resolvedOptions().maximumFractionDigits; } catch { return 2; } };
const money = (v, c) => {
  const d = curDigits(c), tiny = v !== 0 && Math.abs(v) < 0.5 * 10 ** -d;
  const t = tiny ? v.toLocaleString("en-US", { maximumSignificantDigits: 3 }) : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  return SYM[c] ? `${SYM[c]}${t}` : `${t} ${c}`;
};
// Currency names for the converter card's head, lead line and pickers: [one, many]
const CUR_NAME = { AUD: ["Australian dollar"], BGN: ["Bulgarian lev", "Bulgarian leva"], BRL: ["Brazilian real", "Brazilian reais"], CAD: ["Canadian dollar"], CHF: ["Swiss franc"],
  CNY: ["Chinese yuan", "Chinese yuan"], CZK: ["Czech koruna", "Czech korunas"], DKK: ["Danish krone", "Danish kroner"], EUR: ["euro"], GBP: ["British pound"], HKD: ["Hong Kong dollar"],
  HUF: ["Hungarian forint"], IDR: ["Indonesian rupiah", "Indonesian rupiahs"], ILS: ["Israeli shekel"], INR: ["Indian rupee"], ISK: ["Icelandic króna", "Icelandic krónur"], JPY: ["Japanese yen", "Japanese yen"],
  KRW: ["South Korean won", "South Korean won"], MXN: ["Mexican peso"], MYR: ["Malaysian ringgit"], NOK: ["Norwegian krone", "Norwegian kroner"], NZD: ["New Zealand dollar"], PHP: ["Philippine peso"],
  PLN: ["Polish złoty", "Polish złoty"], RON: ["Romanian leu", "Romanian lei"], SEK: ["Swedish krona", "Swedish kronor"], SGD: ["Singapore dollar"], THB: ["Thai baht", "Thai baht"],
  TRY: ["Turkish lira", "Turkish lira"], USD: ["US dollar"], ZAR: ["South African rand", "South African rand"] };
// Other codes: Intl's English name, singular or plural ("UAE dirham" / "UAE dirhams"); no list kept here
const intlCur = (c, many) => { try { const p = new Intl.NumberFormat("en-US", { style: "currency", currency: c, currencyDisplay: "name", minimumFractionDigits: 0, maximumFractionDigits: 0 }).formatToParts(many ? 2 : 1).find((x) => x.type === "currency"); return p && p.value !== c ? p.value : ""; } catch { return ""; } };
const curName = (c, many) => { const n = CUR_NAME[c]; if (!n) return intlCur(c, many) || c; return many ? n[1] || `${n[0]}s` : n[0]; };
// Task 331: the rate source for a pair. The ECB's when it has both (euro based), else ExchangeRate-API's (fx.o, USD
// based) while under 3 days old; null = no answer (source down = no box).
const FXO_AGE = 3 * 86400000;
const fxSource = (fx, a, b, now) => {
  const e = fx.rates, ep = (c) => (c === "EUR" ? 1 : e && e[c]);
  if (e && ep(a) && ep(b)) return { per: ep, src: "ECB", label: "ECB rate", date: fx.date };
  const o = fx.o;
  if (!o || !o.rates || !o.rates[a] || !o.rates[b] || !(now - Date.parse(`${o.date}T00:00:00Z`) < FXO_AGE)) return null;
  return { per: (c) => o.rates[c], src: "ExchangeRate-API", label: "ExchangeRate-API rate", date: o.date };
};
export const cvCurrencies = (fx) => {
  const all = new Set(Object.keys(CUR_NAME).filter((c) => c === "EUR" || (fx && fx.rates && fx.rates[c])));
  if (fx && fx.o && fx.o.rates) for (const c of Object.keys(fx.o.rates)) all.add(c);
  return [...all].sort().map((c) => ({ k: c.toLowerCase(), n: `${c} · ${cap1(curName(c))}` }));
};
export const currency = (q, fx, now = Date.now()) => {
  if (!fx || !(fx.rates || fx.o)) return null;
  let t = String(q).trim().toLowerCase().replace(/\s+/g, " ");
  if (/^[a-z]{3} (?:to|in) [a-z]{3}$/.test(t)) t = `1 ${t}`; // task 240: "usd to gbp" = the rate
  const m = CUR_RE.exec(t);
  if (!m || !(m[1] || m[3])) return null;
  const code = (w) => CUR[w] || (/^[a-z]{3}$/.test(w) ? w.toUpperCase() : "");
  const a = code(m[3] || m[1]), b = code(m[4]), v = num(m[2]);
  if (!a || !b || a === b) return null;
  const fs = fxSource(fx, a, b, now);
  if (!fs) return null; // a 3-letter word no source has ("5 kwh in btu"), or the source is down
  const per = fs.per;
  const r = (v / per(a)) * per(b), one = per(b) / per(a);
  const day = fs.date ? new Date(`${fs.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "";
  const rule = `1 ${a} = ${one.toLocaleString("en-US", { maximumSignificantDigits: 5 })} ${b}`, value = money(r, b);
  const cp = Number(r.toFixed(b === "JPY" || b === "KRW" ? 0 : Math.max(2, curDigits(b))));
  return { kind: "currency", label: `Currency · ${fs.label}${day ? ` of ${day}` : ""}`, value, detail: `${money(v, a)} · ${rule}`, copy: plain(cp || r),
    cv: { head: `${cap1(curName(a))} to ${curName(b)}`, n: plain(v), lead: curName(a, v !== 1), value, rule, from: a.toLowerCase(), to: b.toLowerCase(), set: "cur", src: `${fs.src}${day ? ` · ${day}` : ""}` } };
};

// ----- Time zone conversion ("3pm est to pst", "15:30 utc in tokyo"): local, Intl's zone data, 0 ms -----
const TZ = { est: "America/New_York", edt: "America/New_York", et: "America/New_York", eastern: "America/New_York", "new york": "America/New_York",
  cst: "America/Chicago", cdt: "America/Chicago", ct: "America/Chicago", central: "America/Chicago", chicago: "America/Chicago",
  mst: "America/Denver", mdt: "America/Denver", mt: "America/Denver", mountain: "America/Denver", denver: "America/Denver", arizona: "America/Phoenix", phoenix: "America/Phoenix",
  pst: "America/Los_Angeles", pdt: "America/Los_Angeles", pt: "America/Los_Angeles", pacific: "America/Los_Angeles", "los angeles": "America/Los_Angeles", la: "America/Los_Angeles",
  akst: "America/Anchorage", alaska: "America/Anchorage", hst: "Pacific/Honolulu", hawaii: "Pacific/Honolulu",
  utc: "UTC", gmt: "UTC", z: "UTC", bst: "Europe/London", uk: "Europe/London", london: "Europe/London",
  cet: "Europe/Paris", cest: "Europe/Paris", paris: "Europe/Paris", berlin: "Europe/Berlin", eet: "Europe/Athens", msk: "Europe/Moscow", moscow: "Europe/Moscow",
  ist: "Asia/Kolkata", india: "Asia/Kolkata", dubai: "Asia/Dubai", gst: "Asia/Dubai", sgt: "Asia/Singapore", singapore: "Asia/Singapore", hkt: "Asia/Hong_Kong", "hong kong": "Asia/Hong_Kong",
  "china": "Asia/Shanghai", beijing: "Asia/Shanghai", shanghai: "Asia/Shanghai", jst: "Asia/Tokyo", japan: "Asia/Tokyo", tokyo: "Asia/Tokyo", kst: "Asia/Seoul", korea: "Asia/Seoul", seoul: "Asia/Seoul",
  aest: "Australia/Sydney", aedt: "Australia/Sydney", sydney: "Australia/Sydney", melbourne: "Australia/Melbourne", nzst: "Pacific/Auckland", nzdt: "Pacific/Auckland", auckland: "Pacific/Auckland" };
// The pickers: one entry per zone, named the way people say it
export const TZ_LIST = [["est", "Eastern (New York)"], ["cst", "Central (Chicago)"], ["mst", "Mountain (Denver)"], ["arizona", "Arizona"], ["pst", "Pacific (Los Angeles)"], ["akst", "Alaska"], ["hst", "Hawaii"],
  ["utc", "UTC"], ["london", "London"], ["paris", "Paris"], ["berlin", "Berlin"], ["eet", "Athens"], ["moscow", "Moscow"], ["dubai", "Dubai"], ["india", "India"], ["singapore", "Singapore"],
  ["hong kong", "Hong Kong"], ["china", "China"], ["tokyo", "Tokyo"], ["seoul", "Seoul"], ["sydney", "Sydney"], ["melbourne", "Melbourne"], ["auckland", "Auckland"]].map(([k, n]) => ({ k, n }));
const TZ_NAMES = Object.keys(TZ).sort((a, b) => b.length - a.length).join("|");
const TZ_RE = new RegExp(`^(?:convert\\s+|what(?:'s| is)\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?\\s+(${TZ_NAMES})(?:\\s+time)?\\s+(?:to|in|into|=)\\s+(${TZ_NAMES})(?:\\s+time)?\\s*\\??$`, "i");
const tzParts = (zone, t) => { const o = {}; for (const p of new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(t)) o[p.type] = +p.value; return o; };
const tzOff = (zone, t) => { const p = tzParts(zone, t); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(t / 60000) * 60000; };
// Intl's en-US short names cover the US zones and UTC; elsewhere it says "GMT+9", so the common names are kept here
// as [standard, summer] (summer = this instant's offset is above the year's lowest)
const TZ_ABBR = { "Asia/Tokyo": ["JST"], "Asia/Seoul": ["KST"], "Asia/Kolkata": ["IST"], "Asia/Singapore": ["SGT"], "Asia/Hong_Kong": ["HKT"], "Asia/Dubai": ["GST"], "Europe/Moscow": ["MSK"],
  "Asia/Shanghai": ["China time"], "Europe/London": ["GMT", "BST"], "Europe/Paris": ["CET", "CEST"], "Europe/Berlin": ["CET", "CEST"], "Europe/Athens": ["EET", "EEST"],
  "Australia/Sydney": ["AEST", "AEDT"], "Australia/Melbourne": ["AEST", "AEDT"], "Pacific/Auckland": ["NZST", "NZDT"] };
const tzAbbr = (zone, t) => {
  const k = TZ_ABBR[zone];
  if (k) { const y = new Date(t).getUTCFullYear(), std = Math.min(tzOff(zone, Date.UTC(y, 0, 1)), tzOff(zone, Date.UTC(y, 6, 1))); return k[tzOff(zone, t) > std && k[1] ? 1 : 0]; }
  return (new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "short" }).formatToParts(t).find((p) => p.type === "timeZoneName") || {}).value || zone;
};
const hm = (h, m) => `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
export const tzConvert = (q, now = Date.now()) => {
  const m = TZ_RE.exec(String(q).trim().toLowerCase().replace(/\s+/g, " "));
  if (!m) return null;
  let h = +m[1]; const mi = m[2] ? +m[2] : 0, ap = m[3] ? m[3][0] : "";
  if (mi > 59 || (ap ? h < 1 || h > 12 : h > 23) || (!ap && !m[2])) return null; // "3 est to pst" alone: not clearly a time
  if (ap === "p" && h < 12) h += 12; if (ap === "a" && h === 12) h = 0;
  const za = TZ[m[4]], zb = TZ[m[5]];
  if (za === zb) return null;
  const d = tzParts(za, now), wall = Date.UTC(d.year, d.month - 1, d.day, h, mi);
  let t = wall - tzOff(za, wall); t = wall - tzOff(za, t); // today in the first zone, at that wall time
  const e = tzParts(zb, t), dd = Math.round((Date.UTC(e.year, e.month - 1, e.day) - Date.UTC(d.year, d.month - 1, d.day)) / 864e5);
  const A = tzAbbr(za, t), B = tzAbbr(zb, t);
  const diff = (tzOff(zb, t) - tzOff(za, t)) / 36e5, dh = Math.abs(diff);
  const day = dd === 0 ? "same day" : dd > 0 ? "next day" : "previous day";
  const value = `${hm(e.hour, e.minute)} ${B}`, lead = `${hm(h, mi)} ${A}`;
  const rule = diff === 0 ? `Same time · ${day}` : `${B} is ${dh % 1 ? dh.toFixed(1).replace(/\.0$/, "") : dh} hour${dh === 1 ? "" : "s"} ${diff > 0 ? "ahead of" : "behind"} ${A} · ${day}`;
  return { kind: "tz", label: "Time zones", value, detail: `${lead} = ${value} · ${day}`, copy: value,
    cv: { head: `${A} to ${B}`, n: hm(h, mi).replace(/ (AM|PM)$/, (x) => x.toLowerCase().replace(" ", "")), lead: A, value, rule, from: m[4], to: m[5], set: "tz", src: "" } };
};

// ----- Task 122: the cards degoog's Time, UUID, IP Lookup and Speed Test plugins gave, now ours (they are switched off) -----
// Time in a place: Intl's own zone list (a city = the last part of "Asia/Tokyo": ~400 cities) + the names above; 0 ms, local.
// A place Intl has no zone for (a small town) gets no card and the results answer it, like Google does.
const CITY = (() => {
  const m = new Map();
  try { for (const z of Intl.supportedValuesOf("timeZone")) { const c = z.split("/").pop().replace(/_/g, " "); const k = c.toLowerCase(); if (!m.has(k)) m.set(k, [z, c]); } } catch {}
  const al = { mumbai: "Asia/Kolkata", delhi: "Asia/Kolkata", "new delhi": "Asia/Kolkata", bangalore: "Asia/Kolkata", bengaluru: "Asia/Kolkata", beijing: "Asia/Shanghai", shanghai: "Asia/Shanghai", "san francisco": "America/Los_Angeles", seattle: "America/Los_Angeles", boston: "America/New_York", miami: "America/New_York", washington: "America/New_York", dc: "America/New_York", austin: "America/Chicago", dallas: "America/Chicago", houston: "America/Chicago", "las vegas": "America/Los_Angeles", "mexico city": "America/Mexico_City", "rio de janeiro": "America/Sao_Paulo", "ho chi minh city": "Asia/Ho_Chi_Minh", saigon: "Asia/Ho_Chi_Minh", kyiv: "Europe/Kyiv", rome: "Europe/Rome", madrid: "Europe/Madrid", amsterdam: "Europe/Amsterdam", dublin: "Europe/Dublin", istanbul: "Europe/Istanbul", cairo: "Africa/Cairo", johannesburg: "Africa/Johannesburg", lagos: "Africa/Lagos", nairobi: "Africa/Nairobi" };
  for (const [k, z] of Object.entries(al)) if (!m.has(k)) m.set(k, [z, k.replace(/\b\w/g, (c) => c.toUpperCase())]);
  for (const [k, z] of Object.entries(TZ)) if (!m.has(k)) m.set(k, [z, k.length <= 4 ? k.toUpperCase() : k.replace(/\b\w/g, (c) => c.toUpperCase())]);
  return m;
})();
const CLOCK_RE = /^(?:what(?:'s| is)\s+)?(?:the\s+)?(?:current\s+|local\s+)?time(?:\s+is\s+it)?(?:\s+(?:in|at|for)\s+(.+?))?\s*\??$|^what\s+time\s+is\s+it(?:\s+(?:in|at)\s+(.+?))?\s*\??$|^(.+?)\s+(?:current\s+|local\s+)?time$/i;
export const clockAnswer = (q, now = Date.now()) => {
  const m = CLOCK_RE.exec(String(q).trim().replace(/\s+/g, " "));
  if (!m) return null;
  const place = (m[1] || m[2] || m[3] || "").toLowerCase().replace(/^the\s+/, "").trim();
  let zone, name;
  if (place) { const c = CITY.get(place); if (!c) return null; [zone, name] = c; }
  else if (m[3] === undefined) { try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {} name = "your device"; if (!zone) return null; }
  else return null;
  const p = tzParts(zone, now), here = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return zone; } })();
  const day = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "long", month: "long", day: "numeric" }).format(now);
  const abbr = tzAbbr(zone, now), diff = (tzOff(zone, now) - tzOff(here, now)) / 36e5, dh = Math.abs(diff);
  const rel = place && diff !== 0 ? ` · ${dh % 1 ? dh.toFixed(1).replace(/\.0$/, "") : dh} hour${dh === 1 ? "" : "s"} ${diff > 0 ? "ahead of" : "behind"} you` : "";
  const value = `${hm(p.hour, p.minute)} ${abbr}`;
  return { kind: "pattern", label: place ? `Time in ${name}` : "Time now", value, detail: `${day}${rel}`, copy: value };
};
// UUID: "uuid", "generate uuid", "guid" -> one fresh version-4 UUID (a new search = a new one)
export const uuidAnswer = (q) => {
  if (!/^(?:(?:generate|create|new|random)\s+)?(?:a\s+)?(?:random\s+)?(?:uuid|guid)(?:\s*(?:v|version\s*)?4)?\s*(?:generator)?$/i.test(String(q).trim())) return null;
  const u = globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : null;
  return u && { kind: "pattern", label: "UUID (version 4)", value: u, detail: "Random · search again for a new one", copy: u };
};
// "my ip" and "speed test": the page can't know your public address and a speed test needs a far server, so a link to
// one that does (Cloudflare's test and ipify, both without sign-in)
export const toolLink = (q) => {
  const s = String(q).trim().replace(/\s+/g, " ");
  if (/^(?:what(?:'s| is)\s+)?my\s+(?:public\s+|external\s+)?ip(?:\s+address)?\s*\??$|^ip\s+address$|^what(?:'s| is)\s+my\s+ip\s+address\s*\??$/i.test(s)) return res("Your IP address", "Show my public IP address", "https://api.ipify.org/", "Opens a page with only your address (ipify.org)", "https://api.ipify.org/");
  if (/^(?:internet\s+|wi-?fi\s+|network\s+)?speed\s?test$|^(?:run\s+a\s+|do\s+a\s+)?(?:internet\s+)?speed\s?test$|^test\s+my\s+(?:internet\s+)?(?:speed|connection)$|^how\s+fast\s+is\s+my\s+(?:internet|wi-?fi)\s*\??$/i.test(s)) return res("Speed test", "Test your internet speed", "https://speed.cloudflare.com/", "Download, upload and latency (Cloudflare)", "https://speed.cloudflare.com/");
  return null;
};

