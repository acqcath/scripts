// ----- server/03-data.js: outside data for cards: AI-image blocklist, ECB rates, endoflife.date, Wikidata, CMU courses, knowledge panel -----
// ===== AI-image sites, Images tab only (laylavish's HUGE AI Blocklist) =====
// Checked once a day; downloaded again only when it changed (ETag). Kept here as ai-images.json; the page keeps a
// copy and hides those sites' pictures on the Images tab before paint. Web results are never touched by it.
const AI_URLS = [
  "https://raw.githubusercontent.com/laylavish/uBlockOrigin-HUGE-AI-Blocklist/main/list_uBlacklist.txt",
  "https://raw.githubusercontent.com/laylavish/uBlockOrigin-HUGE-AI-Blocklist/main/noai_hosts.txt",
  "https://raw.githubusercontent.com/laylavish/uBlockOrigin-HUGE-AI-Blocklist/main/list.txt",
];
// Domains from any of the list's formats: uBlacklist "*://*.x.com/*", hosts "0.0.0.0 x.com", uBlock "||x.com^"
// and href*="x.com" rules, or a bare domain per line. Comments skipped.
export const aiDomains = (text) => {
  const out = new Set();
  const add = (d) => { d = String(d || "").toLowerCase().replace(/^www\./, "").replace(/\.$/, ""); if (plainHost(d) && d.length < 100) out.add(d); };
  for (const raw of String(text || "").split("\n")) {
    const l = raw.trim();
    if (!l || /^[!#\[]/.test(l)) continue;
    let m;
    if ((m = /^\*:\/\/(?:\*\.)?([^/*]+)\/\*?$/.exec(l))) add(m[1]);
    else if ((m = /^(?:0\.0\.0\.0|127\.0\.0\.1)\s+(\S+)/.exec(l))) add(m[1]);
    else if ((m = /^\|\|([^\^/$]+)\^/.exec(l))) add(m[1]);
    else if (/href\*?=/.test(l)) { for (const h of l.matchAll(/href\*?=\s*["']?(?:https?:\/\/)?(?:\*\.)?([a-z0-9.-]+\.[a-z]{2,})/gi)) add(h[1]); }
    else if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(l)) add(l);
  }
  return [...out].sort();
};
const aiFile = () => `${DIR}/ai-images.json`;
let AIIMG = null;
const readAi = () => { if (AIIMG) return AIIMG; try { const j = JSON.parse(fs.readFileSync(aiFile(), "utf8")); AIIMG = j && Array.isArray(j.list) ? j : { list: [] }; } catch { AIIMG = { list: [] }; } return AIIMG; };
const aiVersion = (list) => { let h = 2166136261; for (const c of list.join(",")) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
// One check: kept as is on any failure or on a list that doesn't look like the real one (under 300 domains)
export const aiRefresh = async () => {
  const cur = readAi();
  const urls = cur.url ? [cur.url, ...AI_URLS.filter((u) => u !== cur.url)] : AI_URLS;
  for (const url of urls) {
    const r = await net(url, { etag: url === cur.url ? cur.etag || "" : "", timeout: 20000 });
    if (r.status === 304) { AIIMG = { ...cur, at: Date.now() }; break; }
    if (r.status !== 200) continue;
    const list = aiDomains(r.text);
    if (list.length < 300) continue;
    AIIMG = { url, etag: r.etag, at: Date.now(), v: aiVersion(list), list };
    break;
  }
  if (AIIMG && AIIMG !== cur) try { fs.writeFileSync(aiFile(), JSON.stringify(AIIMG)); } catch {}
  return readAi();
};
let _aiTimer = null;
const aiSchedule = () => {
  if (_aiTimer) return;
  const due = Math.max(60000, (readAi().at || 0) + 86400000 - Date.now());
  _aiTimer = setTimeout(async () => { _aiTimer = null; await aiRefresh(); aiSchedule(); }, Math.min(due, 86400000));
  if (_aiTimer.unref) _aiTimer.unref();
};

// ===== Currency rates: the ECB's euro reference rates (published ~16:00 CET each TARGET working day) =====
// Checked hourly with no request unless a newer publication is due (the last weekday 16:00 Berlin time after the
// stored date), then one conditional GET. Kept in fx.json (rates aren't private); the page gets a copy via /sites.
const ECB_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";
export const parseEcb = (xml) => {
  const t = /<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(String(xml || ""));
  const rates = {};
  for (const m of String(xml || "").matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) { const v = Number(m[2]); if (v > 0 && Number.isFinite(v)) rates[m[1]] = v; }
  return t && Object.keys(rates).length >= 20 && rates.USD ? { date: t[1], rates } : null;
};
// Date (YYYY-MM-DD) of the newest publication that should exist at `now`
export const ecbDue = (now = Date.now()) => {
  const berlin = (ms) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false, weekday: "short" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value])); return p; };
  for (let ms = now, i = 0; i < 8; i++, ms -= 86400000) {
    const p = berlin(ms);
    if (p.weekday === "Sat" || p.weekday === "Sun") continue;
    if (i === 0 && Number(p.hour) < 16) continue;
    return `${p.year}-${p.month}-${p.day}`;
  }
  return "";
};
const fxFile = () => `${DIR}/fx.json`;
let FX = null;
export const readFx = () => { if (FX) return FX; try { const j = JSON.parse(fs.readFileSync(fxFile(), "utf8")); FX = j && j.rates ? j : { rates: null }; } catch { FX = { rates: null }; } return FX; };
export const fxRefresh = async (now = Date.now()) => {
  const cur = readFx();
  if (cur.date && cur.date >= ecbDue(now)) return cur;
  // A holiday leaves the ECB's date behind what's due: an unchanged answer (304) is fine, ask again next hour
  const r = await net(ECB_URL, { etag: cur.etag || "", timeout: 15000, max: 50000 });
  if (r.status === 200) { const p = parseEcb(r.text); if (p) { FX = { ...p, etag: r.etag }; try { fs.writeFileSync(fxFile(), JSON.stringify(FX)); } catch {} } }
  return readFx();
};
// Task 331: currencies the ECB doesn't publish (AED, VND, NGN...): ExchangeRate-API's open daily rates
// (open.er-api.com, no key, USD base, ~166 currencies, one update a day). Asked again only after its own
// time_next_update; kept in fxo.json and sent to the page beside the ECB's. Rates older than 3 days get no answer
// on the page (source down = no box). The ECB stays the source whenever it has both currencies.
const ERA_URL = "https://open.er-api.com/v6/latest/USD";
export const parseEra = (text) => {
  let j; try { j = JSON.parse(String(text || "")); } catch { return null; }
  if (!j || j.result !== "success" || !j.rates || typeof j.rates !== "object") return null;
  const rates = {};
  for (const [c, v] of Object.entries(j.rates)) if (/^[A-Z]{3}$/.test(c) && Number(v) > 0 && Number.isFinite(Number(v))) rates[c] = Number(v);
  const t = Number(j.time_last_update_unix) * 1000;
  return Object.keys(rates).length >= 100 && rates.USD === 1 && t > 0 ? { date: new Date(t).toISOString().slice(0, 10), next: Number(j.time_next_update_unix) * 1000 || t + 86400000, rates } : null;
};
const fxoFile = () => `${DIR}/fxo.json`;
let FXO = null, FXO_DIR = "", _fxoTried = 0;
export const readFxo = () => { if (FXO && FXO_DIR === DIR) return FXO; FXO_DIR = DIR; try { const j = JSON.parse(fs.readFileSync(fxoFile(), "utf8")); FXO = j && j.rates ? j : { rates: null }; } catch { FXO = { rates: null }; } return FXO; };
export const fxoRefresh = async (now = Date.now()) => {
  const cur = readFxo();
  if ((cur.rates && now < (cur.next || 0)) || now - _fxoTried < 600000) return cur;
  _fxoTried = now;
  const r = await net(ERA_URL, { timeout: 15000, max: 100000, accept: "application/json" });
  const p = r.status === 200 ? parseEra(r.text) : null;
  if (p) { FXO = p; try { fs.writeFileSync(fxoFile(), JSON.stringify(FXO)); } catch {} WHY.fxo = `ok · ${Object.keys(p.rates).length} rates of ${p.date}`; }
  else WHY.fxo = `status ${r.status}`;
  return readFxo();
};
// What the page gets: the ECB's rates, plus the other source's as `o` (either may be missing)
export const fxPage = () => {
  const e = readFx(), o = readFxo();
  if (!e.rates && !o.rates) return null;
  return { date: e.date || "", rates: e.rates || null, ...(o.rates ? { o: { date: o.date, rates: o.rates } } : {}) };
};
// History for the currency card's chart (Round 5 5.1.4, task 85): the ECB's own history files, 5 years kept in
// fxh.json. The whole file once (or after a gap past 80 days), then the 90-day one whenever the daily rates are newer
// than what's kept; a failed try waits 10 minutes. The page asks this server for one pair: nothing about a search
// leaves the PC. WHY.fxh says what the last download gave.
const ECB_HIST = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist";
const FXH_DAYS = { "30d": 30, "1y": 365, "5y": 1826 };
export const parseEcbHist = (xml, since = "") => {
  const days = {};
  for (const part of String(xml || "").split(/<Cube\s+time=/).slice(1)) {
    const t = /^['"](\d{4}-\d{2}-\d{2})['"]/.exec(part);
    if (!t || t[1] < since) continue;
    const rates = {};
    for (const m of part.matchAll(/<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) { const v = Number(m[2]); if (v > 0 && Number.isFinite(v)) rates[m[1]] = v; }
    if (rates.USD) days[t[1]] = rates;
  }
  return days;
};
const fxhFile = () => `${DIR}/fxh.json`;
let FXH = null, FXH_DIR = "", _fxhRun = null, _fxhTried = 0;
const readFxh = () => { if (FXH && FXH_DIR === DIR) return FXH; FXH_DIR = DIR; _fxhTried = 0; try { const j = JSON.parse(fs.readFileSync(fxhFile(), "utf8")); FXH = j && j.days ? j : { days: {}, last: "" }; } catch { FXH = { days: {}, last: "" }; } return FXH; };
export const fxHist = async (now = Date.now()) => {
  const cur = readFxh(), want = readFx().date || ecbDue(now);
  if (_fxhRun) return _fxhRun;
  if ((cur.last && cur.last >= want) || now - _fxhTried < 600000) return cur;
  _fxhTried = now;
  const all = !cur.last || now - Date.parse(cur.last) > 80 * 86400000;
  _fxhRun = (async () => {
    const r = await net(`${ECB_HIST}${all ? "" : "-90d"}.xml`, { timeout: 60000, max: 20_000_000 });
    const since = new Date(now - (FXH_DAYS["5y"] + 40) * 86400000).toISOString().slice(0, 10);
    const got = r.status === 200 ? parseEcbHist(r.text, since) : {};
    const n = Object.keys(got).length;
    if (n >= (all ? 200 : 20)) {
      const days = {};
      for (const [d, v] of Object.entries({ ...cur.days, ...got })) if (d >= since) days[d] = v;
      FXH = { days, last: Object.keys(days).sort().pop() };
      try { fs.writeFileSync(fxhFile(), JSON.stringify(FXH)); } catch {}
      WHY.fxh = `ok · ${Object.keys(days).length} days to ${FXH.last}`;
    } else WHY.fxh = `history ${all ? "full" : "90d"}: status ${r.status}, ${n} days`;
    return FXH;
  })().finally(() => { _fxhRun = null; });
  return _fxhRun;
};
// One pair over one range, oldest first: [[ms, rate]], thinned to 260 points (the newest always kept); null under 2
export const fxSeries = (from, to, r) => {
  const h = readFxh(), span = FXH_DAYS[r];
  if (!span || !h.last) return null;
  const since = new Date(Date.parse(h.last) - span * 86400000).toISOString().slice(0, 10);
  const per = (day, c) => (c === "EUR" ? 1 : /^[A-Z]{3}$/.test(c) ? day[c] : 0);
  const pts = [];
  for (const d of Object.keys(h.days).sort()) {
    const a = per(h.days[d], from), b = per(h.days[d], to);
    if (d >= since && a && b) pts.push([Date.parse(`${d}T12:00:00Z`), Number((b / a).toPrecision(6))]);
  }
  const k = Math.ceil(pts.length / 260);
  const out = k > 1 ? pts.filter((_, i) => (pts.length - 1 - i) % k === 0) : pts;
  return out.length > 1 ? out : null;
};
let _fxTimer = null;
const fxSchedule = () => {
  if (_fxTimer) return;
  _fxTimer = setTimeout(async () => { _fxTimer = null; await fxRefresh(); await fxHist(); await fxoRefresh(); fxSchedule(); }, readFx().rates && readFxh().last ? 3600000 : 30000);
  if (_fxTimer.unref) _fxTimer.unref();
};

// ===== Release cycles from endoflife.date, for the answer card ("latest ios", "is windows 10 supported") =====
// Only a product name comes from the page (never the search). Kept in RAM for degoog's result-cache time (TTL_MS),
// so repeat searches have it before the results; gone on restart. Hidden on any failure.
const TTL = (() => { const n = Number.parseInt(process.env.DEGOOG_CACHE_TTL_MS || "", 10); return Number.isFinite(n) && n > 0 ? n : 12 * 3600 * 1000; })();
const EOL_SLUGS = new Set(["ios", "ipados", "macos", "windows", "windows-server", "android", "python", "nodejs", "php", "go", "ruby", "django", "react", "angular", "vue", "ubuntu", "debian", "fedora", "postgresql", "mysql", "mongodb", "redis", "nginx", "kubernetes", "docker-engine", "dotnet", "firefox", "electron", "laravel", "rails", "spring-boot"]);
const _eol = new Lru(200);
const day = (x) => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : undefined);
// Either API shape -> [{cycle, releaseDate, eol, latest, latestReleaseDate}] newest first, or null
export const eolCycles = (j) => {
  const v0 = Array.isArray(j) ? j : null;
  const v1 = !v0 && j && j.result && Array.isArray(j.result.releases) ? j.result.releases : null;
  const out = (v0 || v1 || []).slice(0, 60).map((c) => v0
    ? { cycle: String(c.cycle ?? ""), releaseDate: day(c.releaseDate), eol: typeof c.eol === "boolean" ? c.eol : day(c.eol), latest: c.latest != null ? String(c.latest) : undefined, latestReleaseDate: day(c.latestReleaseDate) }
    : { cycle: String(c.name ?? ""), releaseDate: day(c.releaseDate), eol: day(c.eolFrom) || (typeof c.isEol === "boolean" ? c.isEol : undefined), latest: c.latest && c.latest.name != null ? String(c.latest.name) : undefined, latestReleaseDate: c.latest ? day(c.latest.date) : undefined })
    .filter((c) => c.cycle);
  return out.length ? out : null;
};
export const eolFor = async (slug) => {
  if (!EOL_SLUGS.has(slug)) return null;
  const hit = memoHit(_eol, slug, TTL);
  if (hit) return hit.v;
  let v = null;
  for (const url of [`https://endoflife.date/api/${slug}.json`, `https://endoflife.date/api/v1/products/${slug}/`]) {
    const r = await net(url, { timeout: 4000, max: 500000, accept: "application/json" });
    if (r.status !== 200) continue;
    try { v = eolCycles(JSON.parse(r.text)); } catch { v = null; }
    if (v) break;
  }
  // A failure is remembered for 10 minutes only, so a short outage doesn't hide the answer for half a day
  memoPut(_eol, slug, v, TTL);
  return v;
};

// ===== Wikidata facts for the answer card =====
// The page sends the fact asked (one of WD) and the subject's name, never the whole search. Subject -> top item
// (wbsearchentities), then only that property (wbgetclaims). RAM cache under a hashed key for TTL_MS.
// Why a lookup came back empty (last time per feature), for the installer self-check only: no search words kept
export const WHY = {};
const why = (k, r) => { WHY[k] = r; return null; };
const WD = { height: "P2048", population: "P1082", born: "P569", age: "P569", died: "P570", founded: "P571", ceo: "P169", released: "P577", distance: "P625",
  // task 334: p = the asked property (or the first of these the item has), x = a few more shown on the detail line,
  // cur = the current claim only (an ended one is never shown), n = how many values, hit = the item must be described so,
  // top = the name's first meaning must be the item (not for runtime, length, codes, elements: the fact itself says what kind of thing it is)
  capital: { p: ["P36"], cur: 1, n: 3, top: 1 }, currency: { p: ["P38"], cur: 1, n: 3, top: 1 }, president: { p: ["P35"], cur: 1, top: 1 }, pm: { p: ["P6"], cur: 1, top: 1 },
  area: { p: ["P2046"], n: 4, top: 1 }, languages: { p: ["P37"], cur: 1, n: 6, top: 1 }, director: { p: ["P57"], n: 3, top: 1 }, runtime: { p: ["P2047"], n: 4 },
  length: { p: ["P2043"], n: 4 }, coords: { p: ["P625"], top: 1 }, ccode: { p: ["P297"], x: ["P298", "P474", "P78"] },
  callcode: { p: ["P474"], x: ["P297"] }, iso: { p: ["P218", "P297"], x: ["P220", "P298"] }, symbol: { p: ["P246"], x: ["P1086", "P2067"] },
  amass: { p: ["P2067"], x: ["P246", "P1086"], n: 4 }, anum: { p: ["P1086"], x: ["P246", "P2067"] }, mass: { p: ["P2067"], n: 4, top: 1 },
  fromearth: { p: ["P2583"], n: 4 }, tld: { p: ["P17"], hit: /domain/i, find: 0 },
  // a code or number -> the item that holds it (CirrusSearch haswbstatement; the element number is a quantity: SPARQL)
  dial: { rev: "P474", x: [] }, iata: { rev: "P238" }, elemn: { rev: "P1086", x: ["P246", "P2067"] },
  molar: { src: "PubChem" }, moons: { src: "NASA" } };
const wdSpec = (fact) => { const w = WD[fact]; return !w ? null : typeof w === "string" ? { p: [w], x: w === "P569" ? ["P570"] : [], n: 1 } : { x: [], n: 1, find: 1, ...w }; };
const WD_API = "https://www.wikidata.org/w/api.php";
// Wikimedia's User-Agent policy asks for a project link; requests without one get throttled (429). degoog's public
// project page is used: nothing that identifies this server or its owner.
const WD_UA = { "User-Agent": "degoog-clean-titles/50 (+https://github.com/degoog-org/degoog; self-hosted search plugin)" };
// At most 2 Wikidata requests at a time from this server (their API etiquette: no parallel bursts)
let _wdBusy = 0; const _wdWait = [];
const wdSlot = async () => { if (_wdBusy >= 2) await new Promise((ok) => _wdWait.push(ok)); _wdBusy++; };
const wdFree = () => { _wdBusy--; const n = _wdWait.shift(); if (n) n(); };
const wdGet = async (params) => {
  const { _again, ...pr } = params;
  const u = `${WD_API}?${new URLSearchParams({ ...pr, format: "json" })}`;
  await wdSlot();
  let r;
  try {
    r = await net(u, { timeout: 3000, max: 4_000_000, accept: "application/json", headers: WD_UA });
    if (r.status === 429 || r.status === 0 || r.status >= 500) { await new Promise((ok) => setTimeout(ok, 1000)); r = await net(u, { timeout: 3000, max: 4_000_000, accept: "application/json", headers: WD_UA }); }
  } finally { wdFree(); }
  if (r.status !== 200) { wdGet.last = `wikidata ${params.action} ${r.status ? `http ${r.status}` : "no answer"}`; return null; }
  let j;
  try { j = JSON.parse(r.text); } catch { wdGet.last = `wikidata ${params.action} not JSON`; return null; }
  // the search back end sheds load now and then ("cirrussearch-too-busy-error"): once more after a second
  if (j && j.error && /busy|maxlag/i.test(String(j.error.code || "")) && !params._again) { await new Promise((ok) => setTimeout(ok, 1000)); return wdGet({ ...params, _again: 1 }); }
  if (j && j.error) { wdGet.last = `wikidata ${params.action} error ${String(j.error.code || j.error.info || "").slice(0, 40)}`; return null; }
  return j;
};
const rankOrder = { preferred: 0, normal: 1 };
// Claims -> best ones first: preferred rank, still current (no end time), newest "point in time"
export const wdBest = (claims) => (Array.isArray(claims) ? claims : [])
  .filter((c) => c && c.rank !== "deprecated" && c.mainsnak && c.mainsnak.snaktype === "value" && c.mainsnak.datavalue)
  .map((c) => ({ c, r: rankOrder[c.rank] ?? 1, ended: !!(c.qualifiers && c.qualifiers.P582), at: (c.qualifiers && c.qualifiers.P585 && c.qualifiers.P585[0].datavalue && c.qualifiers.P585[0].datavalue.value.time) || "" }))
  .sort((a, b) => a.r - b.r || a.ended - b.ended || (b.at > a.at ? 1 : b.at < a.at ? -1 : 0))
  .map((x) => x.c);
const wdValue = (c) => {
  const v = c.mainsnak.datavalue.value;
  if (v && typeof v === "object" && "amount" in v) return { amount: v.amount, unit: String(v.unit || "").split("/").pop(), asOf: (c.qualifiers && c.qualifiers.P585 && c.qualifiers.P585[0] && c.qualifiers.P585[0].datavalue && c.qualifiers.P585[0].datavalue.value && c.qualifiers.P585[0].datavalue.value.time) || undefined };
  if (v && typeof v === "object" && "time" in v) return { time: v.time, prec: v.precision };
  if (v && typeof v === "object" && "latitude" in v) return { lat: v.latitude, lon: v.longitude };
  if (v && typeof v === "object" && v["entity-type"] === "item") return { id: v.id };
  if (typeof v === "string") return v;
  return null;
};
// item ids -> English labels (and descriptions)
const wdLabels = async (ids) => {
  if (!ids.length) return {};
  // many people's names are now kept once for every language ("mul"), not under "en"
  const e = await wdGet({ action: "wbgetentities", ids: ids.join("|"), props: "labels|descriptions", languages: "en|mul" });
  const out = {};
  for (const id of ids) { const x = e && e.entities && e.entities[id], l = x && x.labels && (x.labels.en || x.labels.mul); if (l) out[id] = { label: l.value, desc: (x.descriptions && x.descriptions.en && x.descriptions.en.value) || "" }; }
  return out;
};
const wdVals = (claims, sp) => wdBest(claims).filter((c) => !sp.cur || !(c.qualifiers && c.qualifiers.P582)).map(wdValue).filter(Boolean).slice(0, sp.n);
// an item's first value of each extra property (strings and quantities as they are, an item by its label)
const wdExtra = async (id, props) => {
  const x = {};
  for (const p of props) {
    const g = await wdGet({ action: "wbgetclaims", entity: id, property: p });
    const v = g && wdBest(g.claims && g.claims[p]).map(wdValue).filter(Boolean)[0];
    if (v && v.id) { const l = await wdLabels([v.id]); if (l[v.id]) x[p] = l[v.id].label; } else if (v) x[p] = v;
  }
  return x;
};
const wdOne = async (name, sp) => {
  if (typeof sp === "string") sp = { p: [sp], x: sp === "P569" ? ["P570"] : [], n: 1 };
  // task 334's facts: the items named exactly so that hold the property, best-known first (CirrusSearch ranks by links:
  // "jupiter" is the planet, not a ship once called that, "dune" the newest film); else the name search's top three
  let hits = [], held = null;
  if (sp.find) {
    const c = await wdGet({ action: "query", list: "search", srsearch: `inlabel:"${name.replace(/["\\]/g, "")}" haswbstatement:${sp.p.join("|")}`, srlimit: "5", srnamespace: "0", srprop: "" });
    if (!c) return why("wd", wdGet.last); // Wikidata's search is down: no box (a looser guess could name the wrong thing)
    const ids = ((c && c.query && c.query.search) || []).map((x) => x.title).filter((x) => /^Q\d+$/.test(x));
    const l = await wdLabels(ids), low = name.toLowerCase();
    hits = ids.filter((id) => l[id] && l[id].label.toLowerCase() === low).map((id) => ({ id, label: l[id].label, description: l[id].desc }));
    held = new Set(ids);
  }
  const ws = sp.top || !hits.length ? await wdGet({ action: "wbsearchentities", search: name, language: "en", uselang: "en", type: "item", limit: "3" }) : null;
  if (!hits.length && !ws) return why("wd", wdGet.last);
  // what the name means first ("photography" the art, not a film called so): if that doesn't hold the fact, no box
  const w0 = ws && Array.isArray(ws.search) && ws.search[0];
  if (sp.top && held && w0 && String(w0.label || "").toLowerCase() === name.toLowerCase() && !held.has(w0.id)) return why("wd", "the name means something else first");
  const s = hits.length ? { search: hits } : ws;
  // (no exact name: the name search's top three that also hold the property, so "flight to paris" never finds a river)
  hits = (Array.isArray(s.search) ? s.search : []).filter((x) => x && x.id && (!held || held.has(x.id)) && (!sp.hit || sp.hit.test(x.description || "")));
  if (!hits.length) return why("wd", "no Wikidata item");
  // The top item first; the next two only if it has no such value (e.g. a disambiguation page came first)
  let hit = null, vals = [], prop = sp.p[0];
  for (const h of hits) {
    for (const p of sp.p) {
      const got = await wdGet({ action: "wbgetclaims", entity: h.id, property: p });
      if (!got) return why("wd", wdGet.last);
      vals = wdVals(got.claims && got.claims[p], sp);
      if (vals.length) { prop = p; break; }
    }
    if (vals.length) { hit = h; break; }
  }
  if (!vals.length) return why("wd", "item has no value for it");
  const out = { label: hit.label || name, desc: hit.description || "", v: vals };
  if (sp.p.length > 1) out.p = prop;
  const x = sp.x.length ? await wdExtra(hit.id, sp.x) : {};
  if (x.P570 && x.P570.time) out.died = x.P570.time;
  delete x.P570;
  if (Object.keys(x).length) out.x = x;
  // an item value (CEO, capital, language...) is another item: its name
  const ids = vals.filter((v) => v.id).map((v) => v.id);
  if (ids.length) {
    const l = await wdLabels(ids);
    out.v = ids.map((id) => l[id] && { label: l[id].label }).filter(Boolean);
    if (!out.v.length) return null;
  }
  return out;
};
// "dial code 44", "airport code jfk", "element 26": the item holding that value (the best-known first: CirrusSearch ranks
// by links), with its name and description
const wdRev = async (sp, val) => {
  let id = null;
  if (sp.rev === "P1086") {
    const r = await net(`https://query.wikidata.org/sparql?${new URLSearchParams({ query: `SELECT ?e WHERE { ?e wdt:P31 wd:Q11344 ; wdt:P1086 ?n . FILTER(?n = ${Number(val)}) } LIMIT 1`, format: "json" })}`, { timeout: 5000, max: 100_000, accept: "application/sparql-results+json", headers: WD_UA }).catch(() => null);
    try { id = r && r.status === 200 ? String(JSON.parse(r.text).results.bindings[0].e.value).split("/").pop() : null; } catch { id = null; }
    if (!id) return why("wd", `sparql ${r ? r.status : "no answer"}`);
  } else {
    const q = await wdGet({ action: "query", list: "search", srsearch: `haswbstatement:${sp.rev}=${sp.rev === "P474" ? `+${val}` : val}`, srlimit: "1", srnamespace: "0" });
    id = q && q.query && q.query.search && q.query.search[0] && q.query.search[0].title;
    if (!id || !/^Q\d+$/.test(id)) return why("wd", q ? "no item holds it" : wdGet.last);
  }
  const l = (await wdLabels([id]))[id];
  if (!l) return null;
  const out = { label: l.label, desc: l.desc, v: [l] };
  const x = sp.x && sp.x.length ? await wdExtra(id, sp.x) : {};
  if (Object.keys(x).length) out.x = x;
  return out;
};
// Molar mass (task 334): PubChem (NIH) by the compound's name or formula; only the name goes out
export const pubchemFor = async (name) => {
  const r = await net(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/property/MolecularFormula,MolecularWeight,Title/JSON`, { timeout: 5000, max: 200_000, accept: "application/json" }).catch(() => null);
  if (!r || r.status !== 200) return why("wd", `pubchem ${r ? r.status : "no answer"}`);
  let p;
  try { p = JSON.parse(r.text).PropertyTable.Properties[0]; } catch { return why("wd", "pubchem not JSON"); }
  const mw = Number(p && p.MolecularWeight);
  if (!p || !Number.isFinite(mw) || mw <= 0) return why("wd", "pubchem no weight");
  return { label: String(p.Title || name), desc: "", v: [{ amount: String(mw), unit: "g/mol", f: String(p.MolecularFormula || "") }], src: "PubChem" };
};
// Moons (task 334): NASA's own page for the planet ("Saturn has 274 confirmed moons..."), its count sentence only
export const nasaMoons = async (name) => {
  if (!/^[a-z]{3,12}$/.test(name)) return null;
  const r = await net(`https://science.nasa.gov/${name}/moons/`, { timeout: 6000, max: 2_000_000, accept: "text/html" }).catch(() => null);
  if (!r || r.status !== 200) return why("wd", `nasa ${r ? r.status : "no answer"}`);
  return nasaMoonsOf(name, r.text);
};
export const nasaMoonsOf = (name, html) => {
  const m = /<meta name="description" content="([^"]*)"/.exec(String(html || ""));
  const t = m ? m[1].replace(/&#0?39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"') : "";
  const n = /^([A-Z][a-z]+) has (more than \d+|\d+|one|two) (?:confirmed |known |officially recognized |named )?moons?\b/.exec(t);
  if (!n || n[1].toLowerCase() !== name) return why("wd", "nasa no count");
  const sent = (/^[^.]*?(?:\.(?=\s|$)|$)/.exec(t) || [t])[0].trim();
  return { label: n[1], desc: sent, v: [{ n: n[2].charAt(0).toUpperCase() + n[2].slice(1) }], src: "NASA" };
};
const _wd = new Lru(1000);
export const wdFor = async (fact, s, s2) => {
  const sp = Object.hasOwn(WD, fact) ? wdSpec(fact) : null;
  s = String(s || "").trim().slice(0, 80); s2 = String(s2 || "").trim().slice(0, 80);
  if (!sp || s.length < (sp.rev ? 1 : 2) || (fact === "distance" && s2.length < 2)) return null;
  const key = createHash("sha256").update(`${fact}\n${s}\n${s2}`).digest("hex").slice(0, 24);
  const hit = memoHit(_wd, key, TTL);
  if (hit) return hit.v;
  return shareRun(`wd\n${key}`, async () => {
    let v = null;
    try {
      v = fact === "molar" ? await pubchemFor(s) : fact === "moons" ? await nasaMoons(s.toLowerCase()) : sp.rev ? await wdRev(sp, s) : await wdOne(s, sp);
      if (v && fact === "distance") { const b = await wdOne(s2, sp); v = b ? { ...v, b } : null; }
    } catch (e) { v = why("wd", `error: ${String(e && e.message || e).slice(0, 80)}`); }
    return memoPut(_wd, key, v, TTL);
  });
};

// ===== CMU course data (ScottyLabs' public CMU Courses API, no login) =====
// One course at a time, when a course number is searched; kept in this plugin's folder until the next semester's
// course evaluations can exist (boundaries Jan 1 / Jun 1 / Sep 1), so most searches cost nothing.
const CMU_API = "https://course.apis.scottylabs.org";
const semStart = (now) => { const d = new Date(now), y = d.getUTCFullYear(); return [Date.UTC(y, 8, 1), Date.UTC(y, 5, 1), Date.UTC(y, 0, 1), Date.UTC(y - 1, 8, 1)].find((t) => t <= now); };
const _cmu = new Lru(200);
export const cmuFor = async (id, now = Date.now()) => {
  if (!/^\d{2}-\d{3}$/.test(id)) return null;
  const hit = _cmu.get(id);
  if (hit && hit.t >= semStart(now) && (hit.v || now - hit.t < 86400000)) return hit.v;
  const file = `${DIR}/cmu-${id}.json`;
  try { const j = JSON.parse(fs.readFileSync(file, "utf8")); if (j && j.t >= semStart(now) && j.v) { _cmu.set(id, j); return j.v; } } catch {}
  const get = async (path) => { const r = await net(`${CMU_API}${path}`, { timeout: 4000, max: 3_000_000, accept: "application/json" }); if (r.status !== 200) return undefined; try { return JSON.parse(r.text); } catch { return undefined; } };
  const [c, f] = await Promise.all([get(`/course/${id}`), get(`/fces?courseID=${id}`)]);
  const course = c && (c.course || c);
  const fces = Array.isArray(f) ? f : f && Array.isArray(f.fces) ? f.fces : [];
  let v = null;
  if (course && typeof course === "object" && (course.name || course.title)) {
    v = { course: { name: String(course.name || course.title), units: course.units != null ? String(course.units) : "", prereqs: String(course.prereqString || course.prereqs || "") }, fces: fces.slice(0, 400).map((r) => ({ year: r.year, semester: r.semester, instructor: r.instructor, numRespondents: r.numRespondents, responseRate: r.responseRate, hrsPerWeek: r.hrsPerWeek, rating: Array.isArray(r.rating) ? r.rating.slice(0, 10) : [], location: r.location })) };
  }
  const e = { t: now, v };
  _cmu.set(id, e);
  if (v) try { fs.writeFileSync(file, JSON.stringify(e)); } catch {}
  return v;
};

// ===== Knowledge panel data (Wikidata + Wikipedia), server part =====
// Asked at page load for entity-like searches; the page shows it only when the results include the same Wikipedia
// article (spec 3). Facts per type from the item's own "instance of" (P31) values, no subclass walking.
const KP_TYPES = [
  ["person", ["Q5"], [["Born", "P569"], ["Died", "P570"], ["Known for", "P800|P106", 2]]],
  ["place", ["Q515", "Q1093829", "Q5119", "Q486972", "Q1549591", "Q3957", "Q532", "Q6256", "Q35657", "Q15284"], [["Country", "P17"], ["Population", "P1082"], ["Area", "P2046"]]],
  ["company", ["Q4830453", "Q6881511", "Q783794", "Q891723", "Q43229", "Q167037"], [["Founded", "P571"], ["CEO", "P169"], ["Headquarters", "P159"]]],
  ["structure", ["Q41176", "Q811979", "Q12518", "Q12280", "Q570116", "Q2319498", "Q839954"], [["Location", "P131"], ["Height", "P2048"], ["Opened", "P1619|P571"], ["Architect", "P84"]]],
  ["film", ["Q11424"], [["Released", "P577"], ["Director", "P57"], ["Length", "P2047"]]],
  // v220 (NEXT task 21: same fields for every card of a kind): TV series were "films" (Released/Director/Running
  // time, which series rarely have, so each showed a different leftover); a show's own fields
  ["show", ["Q5398426", "Q581714", "Q117467246"], [["First aired", "P580", 1, "year"], ["Network", "P449"], ["Seasons", "P2437"]]],
  // v231 (task 41(c)): apps, programs and programming languages are one kind, software (task 176: + software library,
  // so "JavaScript library" items like Lodash reach it by the subclass walk)
  ["software", ["Q9143", "Q7397", "Q166142", "Q620615", "Q1639024", "Q218616", "Q188860"], [["Made by", "P178|P287|P170"], ["Latest version", "P348"], ["Runs on", "P306", 3]]],
  // v234 (Round 2 rule 10): animal (taxon) and "any other" kinds are cut: no card fields, only the meanings row data
  // Medicines: what it treats, then ONE risk row (v104, the user: medication gets one key-risk row; Wikidata's side
  // effects, best-ranked first, labelled as what they are)
  ["medication", ["Q12140", "Q28885102"], [["Used for", "P2175", 2], ["Side effects", "P1909", 2]]],
  // Works (v140, ⚑: "Something" showed no facts: songs, albums, books, games and shows had no type). Songs and
  // albums: who, on what, when (year: a glance), how long
  ["song", ["Q7366", "Q134556", "Q105543609", "Q2188189", "Q207628", "Q55850593"], [["Artist", "P175", 2], ["Album", "P361"], ["Released", "P577", 1, "year"], ["Length", "P2047"]]],
  ["album", ["Q482994", "Q208569", "Q209939", "Q169930", "Q222910", "Q1242743"], [["Artist", "P175", 2], ["Released", "P577", 1, "year"], ["Label", "P264"]]],
  ["book", ["Q7725634", "Q571", "Q8261", "Q47461344", "Q277759"], [["Author", "P50", 2], ["Published", "P577", 1, "year"], ["Series", "P179"]]],
  ["game", ["Q7889"], [["Made by", "P178"], ["Released", "P577", 1, "year"], ["Platforms", "P400", 3]]],
  ["band", ["Q215380", "Q2088357", "Q5741069"], [["Origin", "P740"], ["Formed", "P571", 1, "year"], ["Genre", "P136", 2]]],
];
// v296 (task 72, SPEC.md The card, spare lines): per kind, the next facts people ask about a thing
// that its card rows don't hold (who wrote it, who is in it, its capital...). Read from the SAME item claims the card
// already fetched, their labels in the same labels ask (no extra request). The page shows one only on a whole line the
// card leaves empty, and only when a shown result says that value (page/09l snipMore); never a card row.
export const KP_SPARE = {
  person: [["Spouse", "P26", 1], ["Born in", "P19"]],
  place: [["Capital", "P36"], ["Language", "P37", 2]],
  company: [["Founded by", "P112", 2], ["Owned by", "P127"]],
  structure: [["Owned by", "P127"], ["Built by", "P193"]],
  film: [["Starring", "P161", 2], ["Written by", "P58", 2], ["Music by", "P86"]],
  show: [["Created by", "P170", 2], ["Starring", "P161", 2]],
  song: [["Written by", "P86|P676", 2], ["Producer", "P162", 2]],
  album: [["Producer", "P162", 2], ["Genre", "P136", 2]],
  book: [["Genre", "P136", 2], ["Publisher", "P123"]],
  game: [["Series", "P179"], ["Genre", "P136", 2]],
  band: [["Members", "P527", 3], ["Label", "P264"]],
  software: [["Written in", "P277", 2], ["License", "P275"]],
};
const kpRows = (cl, defs) => {
  const rows = [];
  for (const [k, props, max = 1, fmt = ""] of defs || []) {
    for (const prop of props.split("|")) {
      const vals = wdBest(cl[prop]).map(wdValue).filter(Boolean).slice(0, max);
      if (vals.length) { rows.push({ k, prop, vals, max, ...(fmt ? { fmt } : {}) }); break; }
    }
  }
  return rows;
};
// Products (phones, laptops, consoles, cars, cameras…): any item with a manufacturer or brand that isn't one of the
// types above. Wikidata gives the dates and a few specs; the Wikipedia infobox fills in the rest (kpInfobox).
const KP_PRODUCT = ["product", [], [["Released", "P577|P571"], ["Price", "P2284"], ["Made by", "P176|P1716"], ["Processor", "P880"], ["Memory", "P2928"], ["OS", "P306", 2]]];
// Task 176 (card exam probe.m165: medication 0/6 and software/repo/package mostly no card): Wikidata types most medicines
// "chemical compound" / "group of stereoisomers" (ibuprofen, metformin...) and most open programs only "free software" /
// "open-source software" (Neovim, Ollama, LibreOffice, Pi-hole...), none of them a card kind, so those got no card at all.
// Asked last, after the subclass walk (a specific type wins: a free game stays a game): an ATC code (P267) is given to medicines only; the
// licence-kind types are software.
const KP_SOFT_LATE = ["Q341", "Q1130645", "Q506883"];
const kpLate = (p31, cl) => (cl.P267 ? KP_TYPES.find(([k]) => k === "medication") : p31.some((x) => KP_SOFT_LATE.includes(x)) ? KP_TYPES.find(([k]) => k === "software") : null) || null;
// ...and such a medicine's own description is that chemistry class ("chemical compound"): it says "medication" instead,
// the word its card is shown as and that drug pages say (kpAgree looks for a description word in the results)
const kpDesc = (type, d) => (type === "medication" && /^(?:chemical compound|group of stereoisomers|type of chemical entity|chemical substance|pharmaceutical compound)$/i.test(String(d).trim()) ? "medication" : d);
const KP_ORDER = ["Price", "Released", "Made by", "Processor", "Graphics", "Memory", "Storage", "Display", "Battery", "Camera", "OS", "Engine", "Weight"];
// entity JSON (wbgetentities) -> {type, rows: [{k, prop, vals: [wdValue...], max}], image, title}
// up: {P31 value: its own "subclass of" (P279) values}, asked only when no P31 value is a known type
// (Golden Gate Bridge is a "suspension bridge", which is a subclass of "bridge")
export const kpPlan = (ent, up0) => {
  const up = up0 || {};
  const cl = (ent && ent.claims) || {};
  const p31 = wdBest(cl.P31).map(wdValue).filter((v) => v && v.id).map((v) => v.id);
  const t = KP_TYPES.find(([, ids]) => p31.some((x) => ids.includes(x))) || ((cl.P176 || cl.P1716) && KP_PRODUCT) || KP_TYPES.find(([, ids]) => p31.some((x) => (up[x] || []).some((y) => ids.includes(y)))) || (up0 ? kpLate(p31, cl) : null); // after the subclass walk (kpCard passes up)
  const rows = kpRows(cl, t ? t[2] : []); // v234: no KP_ANY, the "other" kind is cut (rule 10)
  const spare = t ? kpRows(cl, KP_SPARE[t[0]]) : [];
  const site = wdBest(cl.P856).map(wdValue).find((x) => typeof x === "string") || "";
  const img = wdBest(cl.P18).map((c) => c.mainsnak.datavalue.value).find((x) => typeof x === "string");
  const title = ent && ent.sitelinks && ent.sitelinks.enwiki && ent.sitelinks.enwiki.title;
  // task 175: an album's (or single's) MusicBrainz release group = its Cover Art Archive cover; a film/show's first 4
  // cast members with the role they play (P453 qualifier), for the picture card's cast row
  const mb = wdBest(cl.P436).map(wdValue).find((x) => typeof x === "string" && /^[0-9a-f-]{36}$/.test(x)) || "";
  const cast = t && (t[0] === "film" || t[0] === "show") ? wdBest(cl.P161).slice(0, 4).map((c) => { const v = wdValue(c), r = c.qualifiers && c.qualifiers.P453 && c.qualifiers.P453[0] && c.qualifiers.P453[0].datavalue && c.qualifiers.P453[0].datavalue.value; return v && v.id ? { id: v.id, role: (r && r.id) || "" } : null; }).filter(Boolean) : [];
  return { type: t ? t[0] : "", rows, spare, image: img || "", title: title || "", p31, site, mb, cast };
};
// Units and currencies read by their English label (no guessed item ids)
const CUR_SYM = { "united states dollar": "$", "euro": "€", "pound sterling": "£", "japanese yen": "¥", "canadian dollar": "CA$", "australian dollar": "A$", "indian rupee": "₹", "renminbi": "CN¥" };
const UNIT_ABBR = { "gigabyte": "GB", "megabyte": "MB", "terabyte": "TB", "kilobyte": "KB", "gibibyte": "GiB", "mebibyte": "MiB", "gram": "g", "kilogram": "kg", "millimetre": "mm", "centimetre": "cm", "inch": "in", "milliampere hour": "mAh", "watt": "W", "gigahertz": "GHz", "megahertz": "MHz", "megapixel": "MP" };
// ----- Wikipedia infobox -> [{k, v}] (product specs). Wikitext of the article's lead section; values cleaned of
// references, links and templates; dates from {{Start date|2023|9|22}} etc. written like Wikidata's ("Sep 22, 2023").
const IB_KEYS = [["Released", /^(?:release_?date|released|first_?release|launch_?date|date_?released|introduced|introductory_?date)$/], ["Price", /^(?:price|introductory_?price|launch_?price|msrp|retail_?price|price_?launch|introductory_?price_?us)$/], ["Made by", /^(?:manufacturer|maker)$/], ["Processor", /^(?:cpu|soc|processor|chipset)$/], ["Graphics", /^(?:gpu|graphics)$/], ["Memory", /^(?:memory|ram)$/], ["Storage", /^(?:storage|internal_?storage)$/], ["Display", /^(?:display|screen)$/], ["Battery", /^battery$/], ["Camera", /^(?:camera|rear_?camera|primary_?camera)$/], ["OS", /^(?:os|operating_?system|operatingsystem)$/], ["Engine", /^engine$/], ["Weight", /^(?:weight|mass)$/]];
const MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ibDate = (a) => {
  const n = a.filter((x) => !x.includes("=")).map((x) => x.trim()).filter(Boolean);
  const y = +n[0], m = +n[1], d = +n[2];
  if (!(y > 1000)) return "";
  return m >= 1 && m <= 12 ? (d >= 1 && d <= 31 ? `${MON3[m - 1]} ${d}, ${y}` : `${MON3[m - 1]} ${y}`) : String(y);
};
const ibTpl = (name, a) => {
  const t = name.trim().toLowerCase();
  if (/^(?:start date|end date|release date|film date|start date and age|end date and age|date|birth date|dts)$/.test(t)) return ibDate(a);
  if (/^(?:us\$|usd)$/.test(t)) return `$${(a[0] || "").trim()}`;
  if (/^(?:€|eur|euro)$/.test(t)) return `€${(a[0] || "").trim()}`;
  if (/^(?:£|gbp)$/.test(t)) return `£${(a[0] || "").trim()}`;
  if (/^(?:¥|jpy|yen)$/.test(t)) return `¥${(a[0] || "").trim()}`;
  if (t === "convert" || t === "cvt") return `${(a[0] || "").trim()} ${(a[1] || "").trim()}`;
  if (/^(?:nowrap|nobr|small|abbr|tooltip|nowrap begin|lang-?\w*|resize)$/.test(t)) return (t.startsWith("lang") && a.length > 1 ? a[1] : a[0]) || "";
  if (t === "nbsp" || t === "sp") return " ";
  if (/^(?:ubl|unbulleted list|plainlist|plain list|flatlist|hlist|bulleted list|ubil|br separated entries)$/.test(t)) return a.filter((x) => !/^\s*\w+\s*=/.test(x)).join("\n");
  return "";
};
export const ibClean = (v) => {
  let s = String(v || "").replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/gi, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "");
  s = s.replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, "").replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2").replace(/\[\[([^\]]*)\]\]/g, "$1");
  for (let i = 0; i < 8 && /\{\{[^{}]*\}\}/.test(s); i++) s = s.replace(/\{\{([^{}]*)\}\}/g, (_, x) => { const [n, ...a] = x.split("|"); return ibTpl(n, a); });
  s = s.replace(/\{\{|\}\}/g, "").replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, "$1").replace(/\[https?:\/\/\S+\]/g, "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/'{2,}/g, "").replace(/&nbsp;/g, " ").replace(/&ndash;/g, "–").replace(/&amp;/g, "&");
  s = s.split("\n").map((x) => x.replace(/^[*#:;\s]+/, "").trim()).filter(Boolean).join(", ");
  s = s.replace(/\s+/g, " ").replace(/\s+,/g, ",").replace(/,(\s*,)+/g, ",").replace(/^[,;\s]+|[,;:\s]+$/g, "").replace(/\(\s*\)/g, "").trim();
  if (s.length > 140) s = `${s.slice(0, 140).replace(/[\s,;]+\S*$/, "")}…`;
  return s;
};
export const kpInfobox = (wikitext) => {
  const w = String(wikitext || ""), at = w.search(/\{\{\s*Infobox/i);
  if (at < 0) return [];
  let depth = 0, end = w.length;
  for (let i = at; i < w.length - 1; i++) {
    if (w[i] === "{" && w[i + 1] === "{") { depth++; i++; } else if (w[i] === "}" && w[i + 1] === "}") { depth--; i++; if (!depth) { end = i - 1; break; } }
  }
  const body = w.slice(at + 2, end), parts = [];
  let d = 0, cur = "";
  for (let i = 0; i < body.length; i++) {
    const c = body[i], two = body.slice(i, i + 2);
    if (two === "{{" || two === "[[") { d++; cur += two; i++; continue; }
    if (two === "}}" || two === "]]") { d--; cur += two; i++; continue; }
    if (c === "|" && d === 0) { parts.push(cur); cur = ""; continue; }
    cur += c;
  }
  parts.push(cur);
  const out = [];
  for (const p of parts.slice(1)) {
    const eq = p.indexOf("=");
    if (eq < 0) continue;
    const key = p.slice(0, eq).trim().toLowerCase().replace(/[\s-]+/g, "_");
    const hit = IB_KEYS.find(([, re]) => re.test(key));
    if (!hit || out.some((f) => f.k === hit[0])) continue;
    const v = ibClean(p.slice(eq + 1));
    if (v) out.push({ k: hit[0], v });
  }
  return out;
};
export const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
const UNIT_NAME = { Q11573: ["m", 1], Q712226: ["km²", 1], Q25343: ["m²", 1e-6], Q7727: ["min", 1], Q11574: ["s", 1], Q174728: ["cm", 1] };
// One fact's text (labels: {Qid: name}); dates as written, "as of" for population, imperial next to metric
export const kpText = (row, labels) => row.vals.map((v) => {
  if (v.id) return labels[v.id] || "";
  if (v.time) { const m = /^([+-]\d+)-(\d{2})-(\d{2})/.exec(v.time); if (!m) return ""; const y = Number(m[1]); if (v.prec <= 9 || row.fmt === "year" || m[2] === "00") return String(y); const d = new Date(Date.UTC(2000, +m[2] - 1, +m[3] || 1)); return v.prec === 10 || m[3] === "00" ? `${d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })} ${y}` : `${d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}, ${y}`; }
  if (v.amount != null) {
    const n = Number(v.amount);
    if (!Number.isFinite(n)) return "";
    if (row.prop === "P1082") return `${Math.round(n).toLocaleString("en-US")}${v.asOf ? ` (${String(v.asOf).slice(1, 5)})` : ""}`;
    const u = UNIT_NAME[v.unit];
    if (row.prop === "P2048" && u && u[0] === "m") return `${n.toLocaleString("en-US")} m (${Math.round(n / 0.3048).toLocaleString("en-US")} ft)`;
    if (row.prop === "P2046" && u) { const km2 = u[0] === "km²" ? n : n * u[1]; return `${km2.toLocaleString("en-US", { maximumFractionDigits: 1 })} km² (${(km2 / 2.589988).toLocaleString("en-US", { maximumFractionDigits: 1 })} sq mi)`; }
    if (row.prop === "P2047" && u && u[0] === "min") return `${n} min`;
    if (row.prop === "P2047" && u && u[0] === "s") { const r = Math.round(n); return r >= 3600 ? `${Math.floor(r / 3600)}:${String(Math.floor(r / 60) % 60).padStart(2, "0")}:${String(r % 60).padStart(2, "0")}` : `${Math.floor(r / 60)}:${String(r % 60).padStart(2, "0")}`; }
    if (u) return `${n.toLocaleString("en-US")} ${u[0]}`;
    const ul = String(labels[v.unit] || "").toLowerCase();
    if (row.prop === "P2284" && CUR_SYM[ul]) return `${CUR_SYM[ul]}${n.toLocaleString("en-US")}`;
    return ul ? `${n.toLocaleString("en-US")} ${UNIT_ABBR[ul] || labels[v.unit]}` : n.toLocaleString("en-US");
  }
  if (typeof v === "string") return v;
  return "";
}).filter(Boolean).join(", ");
const _kp = new Lru(1000);
// v220 (NEXT task 21): how often each kind's fields get a value, per source (s = structured: Wikidata/
// Wikipedia/JSON-LD/APIs, a = the PC's model), counted once per card made (cache hits not counted). Feed `fill`:
// kind -> "n<cards> <Field>=<filled>...". The fill-rate rule (SPEC.md The card): a field filled rarely leaves its kind.
export const FILL = { s: {}, a: {} };
export const fillAdd = (src, kind, facts) => {
  if (!kind) return;
  const m = FILL[src] || (FILL[src] = {}), e = m[kind] || (m[kind] = { n: 0, f: {} });
  e.n++;
  for (const f of facts || []) if (f && f.k && f.v) e.f[f.k] = (e.f[f.k] || 0) + 1;
  try { ctrSave(); } catch {}
};
export const fillStatus = () => {
  const out = {};
  for (const src of ["s", "a", "m"]) for (const [k, e] of Object.entries(FILL[src] || {})) out[`${src}.${k}`] = `n${e.n} ${Object.entries(e.f).map(([f, c]) => `${f.replace(/ /g, "_")}=${c}`).join(" ")}`;
  return out;
};
// v291 (task 41, Round 2 rule 13 "drug card": Used for / Common side effects from official labels): the FDA's drug
// label (openFDA, public, no key) for a medication card. Side effects = the label's own "most common adverse
// reactions" list (first 3); Used for = an OTC label's Purpose line ("Pain reliever/fever reducer"). Anything the
// label doesn't state in those words keeps Wikidata's value (prescription "Used for" stays Wikidata's: label
// indications are paragraphs, not a glance value).
export const fdaUrl = (name) => {
  const n = String(name || "").toLowerCase().replace(/[^a-z0-9 -]/g, "").trim().slice(0, 60);
  if (n.length < 3) return "";
  return `https://api.fda.gov/drug/label.json?search=${encodeURIComponent(`openfda.generic_name:"${n}"`)}+${encodeURIComponent(`openfda.brand_name:"${n}"`)}&limit=5`;
};
const fdaStr = (x) => (Array.isArray(x) ? x.join(" ") : String(x || "")).replace(/\s+/g, " ").trim();
export const fdaSide = (text) => {
  const t = fdaStr(text).replace(/≥|>=|&gt;/g, ">");
  const m = /most (?:common|frequent|commonly (?:reported|observed)) (?:adverse (?:reactions?|events?)|side effects)\b(?:\s*\([^)]*\))?(?:[^.:;]{0,160}?)\b(?:are|were|is|was|include|included|includes)\s*:?\s*([^.;]{3,300})/i.exec(t);
  if (!m) return [];
  const out = [];
  for (let x of m[1].replace(/\([^)]*\)/g, "").replace(/\[[^\]]*\]/g, "").split(/,|\band\b|\bor\b/)) {
    x = x.replace(/^\s*(?:and|or)\s+/i, "").replace(/\s*\d+(?:\.\d+)?\s*%.*$/, "").trim().toLowerCase();
    if (x.length < 3 || x.length > 40 || /\b(?:placebo|patients?|incidence|trials?|studies|treated|compared|greater|than)\b/.test(x)) continue;
    if (!out.includes(x)) out.push(x);
    if (out.length === 3) break;
  }
  return out;
};
export const fdaPurpose = (purpose) => {
  const p = fdaStr(purpose).replace(/^purposes?\s*:?\s*/i, "").replace(/\s*\*.*$/, "").trim();
  return p.length >= 3 && p.length <= 60 && !/[.;]/.test(p) ? p.charAt(0).toUpperCase() + p.slice(1) : "";
};
// openFDA answer JSON -> {used, side} (each "" when no label says it plainly)
export const fdaFacts = (j) => {
  const rs = (j && Array.isArray(j.results) ? j.results : []);
  let side = [], used = "";
  for (const r of rs) {
    if (!side.length) side = fdaSide(r.adverse_reactions);
    if (!used) used = fdaPurpose(r.purpose);
  }
  return { used, side: side.join(", ") };
};
// One meaning's card data (glance card) from its Wikidata item: h = {id, label, description}, ent = the item with
// claims + enwiki sitelink. Shared by the search's top item, the other likely meanings and a tap on a meaning (v135).
// Meanings besides the top item whose cards come in the first answer: what a phone's swipe row shows without
// scrolling (the rest load on tap)
const KP_MORE = 3;
const kpCard = async (h, ent) => {
  let v = null;
  let plan = kpPlan(ent);
  if (!plan.type && plan.title && plan.p31.length) {
    const ps = await Promise.all(plan.p31.slice(0, 3).map((id) => wdGet({ action: "wbgetclaims", entity: id, property: "P279" })));
    const up = {};
    plan.p31.slice(0, 3).forEach((id, i) => { up[id] = wdBest(ps[i] && ps[i].claims && ps[i].claims.P279).map(wdValue).filter((x) => x && x.id).map((x) => x.id); });
    plan = kpPlan(ent, up);
  }
  if (!plan.title) why("kp", "no English Wikipedia article");
  if (plan.title) {
    const ids = [...new Set([...plan.rows, ...(plan.spare || [])].flatMap((r) => r.vals.flatMap((x) => x.id ? [x.id] : x.unit && /^Q\d+$/.test(x.unit) && !UNIT_NAME[x.unit] ? [x.unit] : [])))].slice(0, 30);
    const prod = plan.type === "product", maker = prod && (plan.rows.find((r) => r.k === "Made by") || { vals: [] }).vals.find((x) => x.id);
    const page = encodeURIComponent(plan.title.replace(/ /g, "_"));
    const fu = plan.type === "medication" ? fdaUrl(h.label || plan.title) : "";
    const [lab, sum, raw, mk, fda, cast] = await Promise.all([
      ids.length ? wdGet({ action: "wbgetentities", ids: ids.join("|"), props: "labels", languages: "en|mul" }) : null,
      net(`https://en.wikipedia.org/api/rest_v1/page/summary/${page}`, { timeout: 3000, max: 200000, accept: "application/json", headers: WD_UA }),
      prod ? net(`https://en.wikipedia.org/w/index.php?title=${page}&action=raw&section=0`, { timeout: 3000, max: 400000, headers: WD_UA }) : null,
      maker ? wdGet({ action: "wbgetclaims", entity: maker.id, property: "P856" }) : null,
      fu ? net(fu, { timeout: 2500, max: 3_000_000, accept: "application/json" }).catch(() => null) : null,
      plan.cast && plan.cast.length ? pcCast(plan.cast).catch(() => []) : [],
    ]);
    const labels = {};
    for (const id of ids) { const ls = lab && lab.entities && lab.entities[id] && lab.entities[id].labels, l = ls && (ls.en || ls.mul); if (l) labels[id] = l.value; }
    let sj = null;
    try { sj = sum.status === 200 ? JSON.parse(sum.text) : null; } catch {}
    let facts = plan.rows.map((r) => ({ k: r.k, v: kpText(r, labels) })).filter((f) => f.v);
    let more = (plan.spare || []).map((r) => ({ k: r.k, v: kpText(r, labels) })).filter((f) => f.v);
    // Medications: the FDA label's words win where it states them plainly (v291)
    if (fu) {
      let fj = null;
      try { fj = fda && fda.status === 200 ? JSON.parse(fda.text) : null; } catch {}
      const ff = fdaFacts(fj);
      for (const [k, v] of [["Used for", ff.used], ["Side effects", ff.side]]) {
        if (!v) continue;
        const at = facts.findIndex((x) => x.k === k);
        if (at >= 0) facts[at] = { k, v }; else facts.push({ k, v });
      }
      facts.sort((a, b) => (a.k === "Used for" ? 0 : 1) - (b.k === "Used for" ? 0 : 1));
      if (!ff.side) why("kp-fda", fda ? (fda.status === 200 ? "no common-side-effects line" : `http ${fda.status || "no answer"}`) : "not asked");
    }
    // Products: the infobox adds what Wikidata lacks (specs, launch price); its official sites back the panel up
    const hosts = [];
    if (prod) {
      const ib = raw && raw.status === 200 ? kpInfobox(raw.text) : [];
      for (const f of ib) if (!facts.some((x) => x.k === f.k)) facts.push(f);
      facts.sort((a, b) => KP_ORDER.indexOf(a.k) - KP_ORDER.indexOf(b.k));
      const ms = mk && mk.claims ? wdBest(mk.claims.P856).map(wdValue).find((x) => typeof x === "string") : "";
      for (const u of [plan.site, ms]) { const h = u && hostOf(u); if (h && !hosts.includes(h)) hosts.push(h); }
      if (!ib.length) why("kp-specs", raw ? `infobox ${raw.status === 200 ? "not found" : `http ${raw.status || "no answer"}`}` : "not asked");
    }
    const photo = (plan.mb && (plan.type === "album" || plan.type === "song") ? caaUrl(plan.mb) : "") || (plan.image ? commonsUrl(plan.image) : sj && sj.thumbnail && sj.thumbnail.source || "");
    why("kp", [!plan.type && "type not known", !facts.length && "no facts", !(sj && sj.extract) && `Wikipedia summary ${sum.status ? `http ${sum.status}` : "no answer"}`, !photo && "no photo", photo && !_sign && "no image signer"].filter(Boolean).join(", ") || "ok");
    // v234 (Round 2 rule 10): a cut kind (no KP_TYPES / product type: taxa, planets, concepts...) keeps qid, title,
    // name, desc and extract (the meanings row and its shares use them) but has no card fields: the page shows no card
    if (!plan.type) facts = more = [];
    try { if (plan.type && !probeKind(h.label || plan.title)) { fillAdd("s", plan.type, kindFacts(plan.type, facts)); fillAdd("m", plan.type, more); } } catch {}
    v = { qid: h.id, title: plan.title, name: h.label || plan.title, type: plan.type, desc: kpDesc(plan.type, h.description || (sj && sj.description) || ""), extract: sj && typeof sj.extract === "string" ? sj.extract : "", facts, ...(longer.length ? { more: longer } : {}), site: /^https?:\/\//.test(plan.site) ? plan.site : "", photo: photo && _sign ? pcUrl(photo) : "", p18: !!plan.image, ...(photo && plan.mb && photo === caaUrl(plan.mb) ? { cover: true } : {}), ...(cast && cast.length ? { cast } : {}), ...(hosts.length ? { hosts } : {}) };
  }
  return v;
};
// A meaning tapped in the card's row (v135): the same card, by its Wikidata id
export const kpById = async (id) => {
  if (!/^Q\d{1,12}$/.test(String(id || ""))) return null;
  const key = `kpid\n${id}`, hit = _kp.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  let v = null;
  try {
    const e = await wdGet({ action: "wbgetentities", ids: id, props: "labels|descriptions|claims|sitelinks", languages: "en", sitefilter: "enwiki" });
    const ent = e && e.entities && e.entities[id];
    if (ent) v = await kpCard({ id, label: ent.labels && ent.labels.en && ent.labels.en.value || "", description: ent.descriptions && ent.descriptions.en && ent.descriptions.en.value || "" }, ent);
  } catch (err) { v = why("kp", `by id: ${String(err && err.message || err).slice(0, 80)}`); }
  if (v && typeof v === "object" && !v.at) v.at = Date.now(); // task 240: when its facts were read (cardUseful: a CEO or a population is of today)
  _kp.set(key, { t: v ? Date.now() : Date.now() - TTL + 600000, v });
  return v;
};
// v247 (task 56): the card data if this name's lookup is already in hand (never asks), for the engine query's sync hook
export const kpSeed = (q, v) => _kp.set(createHash("sha256").update(`kp2\n${String(q).trim().slice(0, 80).toLowerCase()}`).digest("hex").slice(0, 24), { t: Date.now(), v }); // tests
export const kpPeek = (q) => {
  const name = String(q || "").trim().slice(0, 80);
  if (name.length < 2) return null;
  const hit = _kp.get(createHash("sha256").update(`kp2\n${name.toLowerCase()}`).digest("hex").slice(0, 24));
  return hit && Date.now() - hit.t < TTL ? hit.v : null;
};
// The same name asked twice at once (the results hook and the page's own ask, v140) shares one run
const _kpRun = new Map();
export const kpFor = (q) => {
  const name = String(q || "").trim().slice(0, 80);
  if (name.length < 2) return Promise.resolve(null);
  const key = createHash("sha256").update(`kp2\n${name.toLowerCase()}`).digest("hex").slice(0, 24);
  const hit = _kp.get(key);
  if (hit && Date.now() - hit.t < TTL) return Promise.resolve(hit.v);
  let run = _kpRun.get(key);
  if (!run) { const t0 = Date.now(); run = kpRun(name, key).finally(() => { _kpRun.delete(key); speedAdd(SPEED.kp, Date.now() - t0); }); _kpRun.set(key, run); }
  return run;
};
// v194: the card for an encyclopedia article the results hold (server/11 ctResults, answers.js kpFromResults): its
// Wikidata item by the enwiki title (sitelink), same card as kpById. Replaces v193 kpShorter (leading words of the
// search tried as the name: worked only for "<name> <what>" wordings).
export const kpByTitle = async (title) => {
  const t = String(title || "").trim().slice(0, 200);
  if (!t) return null;
  const key = `kpt\n${t.toLowerCase()}`, hit = _kp.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  let v = null;
  try {
    const e = await wdGet({ action: "wbgetentities", sites: "enwiki", titles: t, props: "labels|descriptions|claims|sitelinks", languages: "en", sitefilter: "enwiki", normalize: "1" });
    const ent = e && e.entities && Object.values(e.entities).find((x) => x && /^Q\d+$/.test(String(x.id || "")));
    if (ent) v = await kpCard({ id: ent.id, label: ent.labels && ent.labels.en && ent.labels.en.value || "", description: ent.descriptions && ent.descriptions.en && ent.descriptions.en.value || "" }, ent);
  } catch (err) { v = why("kp", `by title: ${String(err && err.message || err).slice(0, 80)}`); }
  if (v && typeof v === "object" && !v.at) v.at = Date.now(); // task 240: when its facts were read (cardUseful: a CEO or a population is of today)
  _kp.set(key, { t: v ? Date.now() : Date.now() - TTL + 600000, v });
  return v;
};
// Task 227 ("iceland": the country Q189 and its island Q3740828 split the card vote): a meaning that is an island
// (P31 Q23442) of a country meaning with the same name (the country lists it as its land, P706, or the island is in
// that country, P17) is marked `of` the country's id, and the card vote (answers meanLead) counts the two as one.
// Read from the claims of the items already fetched for the cards; an island in some other country is not marked.
const WD_ISLAND = "Q23442", WD_COUNTRY = new Set(["Q6256", "Q3624078"]);
const wdIds = (ent, p) => ((ent && ent.claims && ent.claims[p]) || []).map((c) => c && c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value && c.mainsnak.datavalue.value.id).filter(Boolean);
export const islandOf = (alts, ents) => alts.map((a) => {
  const me = ents && ents[a.id];
  if (!me || !wdIds(me, "P31").includes(WD_ISLAND)) return a;
  const c = alts.find((b) => b.id !== a.id && ents[b.id] && wdIds(ents[b.id], "P31").some((t) => WD_COUNTRY.has(t)) && (wdIds(ents[b.id], "P706").includes(a.id) || wdIds(me, "P17").includes(b.id)));
  return c ? { ...a, of: c.id } : a;
});
const kpRun = async (name, key) => {
  let v = null;
  try {
    const s = await wdGet({ action: "wbsearchentities", search: name, language: "en", uselang: "en", type: "item", limit: "50" });
    const h = s && Array.isArray(s.search) && s.search[0];
    // Meanings of the same words (meaning switcher, spec 9), from the same answer: items whose label or matched alias
    // IS the search (not just starts with it), that have an English Wikipedia article (one batched sitelinks ask),
    // in Wikidata's order. No count: the request's page (50, the API's max) is the only bound.
    const nf = (t) => txtWords(t).map((w) => w.replace(/(?<=\p{L}{3}[^s])s$/u, "")).join(" ");
    const want = nf(name);
    const okD = (x) => x && x.id && x.label && x.description && !/disambiguation|wikimedia|family name|given name|surname|scholarly article|list of/i.test(x.description);
    const cand = (s && Array.isArray(s.search) ? s.search : []).filter((x) => okD(x) && (nf(x.label) === want || nf(x.match && x.match.text) === want));
    // task 344.7: things whose name starts with the search ("Delta Air Lines" for "delta"), from the same answer and the
    // same sitelinks ask (no added wait): server/08 meanSort adds one as a meaning when several results from different
    // sites are clearly about it
    const pre = (s && Array.isArray(s.search) ? s.search : []).filter((x) => okD(x) && !cand.includes(x) && nf(x.label).startsWith(`${want} `)).slice(0, Math.max(0, 50 - cand.length));
    const [sl, e] = await Promise.all([
      cand.length >= 2 ? wdGet({ action: "wbgetentities", ids: [...cand, ...pre].map((x) => x.id).join("|"), props: "sitelinks", sitefilter: "enwiki" }) : null,
      h && h.id ? wdGet({ action: "wbgetentities", ids: [...new Set([h.id, ...cand.slice(0, KP_MORE + 1).map((x) => x.id)])].join("|"), props: "claims|sitelinks", sitefilter: "enwiki" }) : null,
    ]);
    const wk = (x) => sl && sl.entities && sl.entities[x.id] && sl.entities[x.id].sitelinks && sl.entities[x.id].sitelinks.enwiki;
    const alt = (x) => ({ id: x.id, label: String(x.label).slice(0, 80), desc: String(x.description).slice(0, 120), wiki: String(wk(x).title || "").slice(0, 120) });
    const alts = cand.filter(wk).map(alt), longer = pre.filter(wk).slice(0, 12).map((x) => ({ ...alt(x), add: 1 }));
    const ent = e && e.entities && e.entities[h.id];
    if (!s) why("kp", wdGet.last); else if (!h) why("kp", "no Wikidata item"); else if (!ent) why("kp", wdGet.last || "item not returned");
    if (ent) v = await kpCard(h, ent);
    // The next likely meanings' cards come in the same answer (their items were fetched with the top one), so the
    // page can show the one its results are about before paint, whichever it is (v135)
    const more = alts.filter((a) => a.id !== (h && h.id) && e && e.entities && e.entities[a.id]).slice(0, KP_MORE);
    if (more.length) {
      const got = await Promise.all(more.map((a) => kpCard({ id: a.id, label: a.label, description: a.desc }, e.entities[a.id]).catch(() => null)));
      const cards = {}; more.forEach((a, i) => { if (got[i] && got[i].title) cards[a.id] = got[i]; });
      if (Object.keys(cards).length) v = { ...(v || {}), cards };
    }
    if (alts.length >= 2) v = { ...(v || {}), alts: islandOf(alts, e && e.entities), ...(longer.length ? { more: longer } : {}) };
  } catch (e) { v = why("kp", `error: ${String(e && e.message || e).slice(0, 80)}`); }
  memoPut(_kp, key, v, TTL);
  return v;
};

