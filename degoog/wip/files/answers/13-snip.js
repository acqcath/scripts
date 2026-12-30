// ----- answers/13-snip.js: task 240: every type of top-box card, when it shows and whether it is worth the box -----
// Alex 2026-12-24: "screen all the snippet types to make sure they only show up at useful times and also that the
// snippets themselves actually display useful info at all times"; "not too in depth, just stuff I actually want to know
// from a surface level scan".
// SNIP_TYPES = the full list (test/snip.test.js compares it with every card kind the code can draw: a new kind
// without a type, or a type without its rows, fails). how: "words" = the search's words alone decide it (every row
// runs in bun: test/snip-rows.txt); "live" = it needs results or live data (rows in the PC's exam, server/21d CX_TEXT;
// its word gate, when it has one (snipWord), runs those same rows in bun too).
export const SNIP_TYPES = [
  { t: "calculator", k: ["calc", "percent"], how: "words" },
  { t: "units", k: ["unit"], how: "words" },
  { t: "currency", k: ["currency"], how: "words" },
  { t: "dates", k: ["date"], how: "words" },
  { t: "time", k: ["tz", "clock"], how: "words" },
  { t: "chance", k: ["chance"], how: "words" },
  { t: "timers", k: ["timer"], how: "words" }, // task 333: timer, stopwatch, countdown, metronome (on the page)
  { t: "tracking", k: ["tracking"], how: "words" },
  { t: "patterns", k: ["pattern"], how: "words" },
  { t: "weather", k: ["wx"], how: "live", gate: 1 },
  { t: "stocks", k: ["stk"], how: "live", gate: 1 },
  { t: "dictionary", k: ["dict"], how: "live", gate: 1 },
  { t: "flights", k: ["flt"], how: "live", gate: 1 },
  { t: "versions", k: ["version"], how: "live", gate: 1 },
  { t: "facts", k: ["fact"], how: "live", gate: 1 },
  { t: "course", k: ["cmu"], how: "live", gate: 1 },
  { t: "food", k: ["food"], how: "live", gate: 1 }, // task 332: USDA FoodData Central
  { t: "almanac", k: ["cal"], how: "live", gate: 1 }, // task 335: sun, moon, eclipses, public holidays, on this day
  { t: "constants", k: ["const"], how: "live", gate: 1 }, // task 336: physical constants (NIST CODATA)
  { t: "compare", k: ["compare"], how: "live" }, // "alien vs predator" is a film: only its results can tell
  { t: "sports", k: ["sports"], how: "live" },
  { t: "picture", k: ["pic"], how: "live" },
  // the AI answer (and its shapes, and the "no quick answer" line when there is no AI): the box when no card is called for
  { t: "ai", k: ["ai", "nosnip", "steps", "timeline", "chart"], how: "words" },
  // the fact cards, one type per kind (CARD_KINDS + the source cards); recipe also draws the recipes list card,
  // package the install-command card
  ...["person", "place", "company", "structure", "film", "show", "song", "album", "book", "game", "band", "software", "medication", "product", "business", "repo", "paper"].map((t) => ({ t, k: [t], how: "live" })),
  { t: "recipe", k: ["recipe", "recipes"], how: "live" },
  { t: "package", k: ["package", "pkg"], how: "live" },
];
// task 241: a cut type keeps its entry (its kinds are still named, never drawn: cardUseful "cut <type>"), no exam rows
for (const t of SNIP_TYPES) if (SNIP_CUT.includes(t.t)) t.cut = 1;
// a card's kind (answer kind or fact-card kind) -> its type
export const snipTypeOf = (kind, a) => {
  if (kind === "pattern" && a) return /tracking number/i.test(a.label || "") ? "tracking" : /^time\b/i.test(a.label || "") ? "time" : "patterns";
  if (kind === "info" && a && a.from) return snipTypeOf(a.from);
  const t = SNIP_TYPES.find((x) => x.k.includes(kind));
  return t ? t.t : "";
};

// Weather words (was page/04 bangFor's WX test: "curie temperature" and "temp agency" asked the weather of "curie" and
// "agency"). A search asks the weather of a place: a weather word and a place left once the weather/time words go;
// never a weather word that is part of another thing ("under the weather", "body temperature", "sales forecast").
const WXQ_W = /\b(?:weather|wether|forecast|temperature|temp|temps)\b/i;
const WXQ_NOT = /\b(?:under the weather|weather the storm|weather(?:ed|ing|proof|proofing|man|men|vane|girl|boy)|weather (?:station|stations|balloon|balloons|channel|app|apps|api|stripping|strip|seal|vane|report song|resistant|radio)|forecast(?:ing|er|ers)|temps? (?:agency|agencies|job|jobs|work|worker|workers|staff|staffing|mail|email|file|files|folder|tattoo|tattoos|number)|temperatures? (?:sensor|sensors|gauge|controller|scale|scales|conversion|converter|chart|probe|of (?:the )?(?:sun|moon|mars|venus|earth|space|lava|water|a|an|human|body))|(?:body|room|core|oven|internal|water|cooking|fever|normal|curie|baking|serving|cpu|gpu|color|colour|boiling|melting|freezing|absolute|basal|surface|global|safe|chicken|pork|steak|salmon|turkey|brew|brewing|fridge|freezer) temp(?:erature)?s?|(?:sales|demand|budget|revenue|cash flow|financial|economic|excel|stock|market|earnings) forecasts?|weather vs|vs weather|climate|define|definition|meaning|synonym|synonyms|antonym|spell|spelling|whether|song|songs|lyrics|movie|film|band|album|book|novel|game|tattoo|meme|emoji|icon|icons|drawing|clipart|worksheet|worksheets|lesson|kids|vocabulary)\b/i;
const WXQ_DROP = /\b(?:weather|wether|forecast|temperature|temp|temps|today|todays|tonight|tomorrow|tommorow|tmrw|now|right now|current|currently|this|next|week|weekend|hourly|daily|10|7|14|day|days|radar|what'?s|whats|what|is|the|teh|how'?s|hows|in|for|at|of|like|will|it|be|outside|report|update|live|degrees|celsius|fahrenheit)\b/gi;
export const wxQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!s || s.length > 80 || s.startsWith("!") || !WXQ_W.test(s) || WXQ_NOT.test(s) || /\d{2,}/.test(s.replace(/\b(?:10|14) day\b/g, ""))) return null;
  const p = s.replace(WXQ_DROP, " ").replace(/[?,.!]/g, " ").replace(/\s+/g, " ").trim();
  if (!p || !/^[\p{L}][\p{L}' -]*$/u.test(p) || p.split(" ").length > 4 || /^(?:near me|here|my area|local|my location|me|you|a|an|and|or|to|vs)$/.test(p)) return null;
  return { p };
};

// The type a search's words call for, in the page's own order (page/09n ansPass + page/04 early asks): a named
// registry or flight number, the local answers, then the asks that need data. "" = none of them: a fact card from
// the results or the AI answer.
export const snipWord = (q, now = Date.now(), fx = null) => {
  const s = String(q || "").trim();
  if (!s || s.length > 200 || s.startsWith("!")) return "";
  const pq = pkgQuery(s), fq = fltQuery(s);
  if (pq && !pq.soft) return "package";
  if (fq && !fq.soft) return "flights";
  const a = answer(s, now, { fx });
  if (a) return snipTypeOf(a.kind, a);
  if (/^\d{2}-?\d{3}$/.test(s)) return "course";
  if (eolQuery(s)) return "versions";
  if (foodQuery(s)) return "food";
  if (calQuery(s)) return "almanac";
  if (cstQuery(s)) return "constants";
  if (wxQuery(s)) return "weather";
  if (stkQuery(s)) return "stocks";
  if (dictQuery(s)) return "dictionary";
  if (wdQuery(s)) return "facts";
  if (pq) return "package";
  if (fq) return "flights";
  if (vsQuery(s)) return "compare";
  if (shapeOf(s) === "recipe" && !filterSite(s)) return "recipe";
  return "";
};

// ----- cardUseful (task 240): the one gate every top-box card passes, on the page before paint (page/09n ansPass,
// page/10 kpPass/productPass) and in the PC's exam (server/21b smCard, server/21d live rows). "" = show it, else why
// not; a card that fails is not drawn and the AI answer keeps the box (nothing swaps later). It takes over cardGood's
// rules (what the search asks for, the kind's must-haves, kinds that are off) and adds:
//  about   the card is about the searched thing (its name's words, a typo away at most, are in the search)
//  facts   at least 3 facts a person wants (a kind with fewer fields: all of them; a dead person's Died and a book's
//          Series count only when they exist), none empty, "unknown", cut off or repeated; a value the line under the
//          name already says doesn't count (glanceClean drops it)
//  unit    every number has its unit or meaning (a bare "330" Height, "4.5" Rating, "136" Length is not a fact)
//  fresh   a value that goes stale (price, version, CEO, population, hours, rating) carries its year or comes from a
//          source of today (card.at / o.at within UF_DAY); a live card (weather, stocks) with old data does not show
//  agree   a year on the card that the shown results naming it say otherwise (most of them) does not show
// o: {off: types/kinds off (cxOff), res: the shown results [{title, snippet|content|desc}], at: when the card's data
// was fetched, now, kind0}
const UF_BAD = /^(?:unknown|n\/?a|none|null|undefined|nan|tbd|tba|tbc|not available|no data|\?+|-+|—|–)$/i;
const UF_CUT = /(?:…|\.\.\.)$|\s(?:and|or|of|the|a|an|to|in|with|by|for|from|&)$/i;
const UF_STALE = new Set(["Price", "Latest version", "CEO", "Population", "Hours", "Rating", "Ratings"]);
const UF_BARE = new Set(["Population", "Seasons", "Serves", "Calories", "Members", "Platforms"]);
const UF_YEARS = { Born: "born", Released: "released|release date|premiered", Published: "published|first published", Founded: "founded|established", Formed: "formed", "First aired": "premiered|first aired|aired", Opened: "opened" };
const UF_OPT = { person: ["Died"], book: ["Series"] };
export const UF_DAY = 36 * 3600e3;
const UF_STOP = new Set(["the", "a", "an", "of", "and", "in", "on", "at", "to", "for", "by", "is", "inc", "ltd", "co", "corp", "llc", "plc", "company", "film", "movie", "song", "album", "book", "novel", "series", "game", "band", "app", "software"]);
const ufWords = (t) => txtWords(String(t || "").replace(/['’]/g, "")).filter((w) => (w.length > 1 || /\d/.test(w)) && !UF_STOP.has(w));
const ufLev1 = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++d > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return d + (a.length - i) + (b.length - j) <= 1;
};
const ufNear = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (ufLev1(a, b) || (a.length >= 5 && b.length >= 5 && (a.startsWith(b) || b.startsWith(a)))));
export const ufAbout = (name, q) => {
  const nw = ufWords(name), qw = ufWords(q);
  if (!nw.length || !qw.length) return !qw.length;
  if (nw.some((w) => qw.some((x) => ufNear(w, x)))) return true;
  const flat = (t) => String(t || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const a = flat(name), b = flat(q);
  return a.length >= 3 && b.length >= 3 && (b.includes(a) || a.includes(b));
};
const ufText = (r) => `${(r && r.title) || ""} ${(r && (r.snippet || r.content || r.desc || r.s)) || ""}`.replace(/<[^>]*>/g, " ");
// the year most of the shown results that name the card give for a field, when it isn't the card's
const ufDisagree = (g, f, res) => {
  const w = UF_YEARS[f.k], y = (/\b(1[0-9]\d{2}|20\d{2})\b/.exec(String(f.v)) || [])[1];
  if (!w || !y || !Array.isArray(res)) return false;
  const re = new RegExp(`\\b(?:${w})\\b[^.;:]{0,40}?\\b(1[0-9]\\d{2}|20\\d{2})\\b`, "i"), tally = {};
  let n = 0;
  for (const r of res) {
    const t = ufText(r);
    if (!ufAbout(g.name, t) || !ufWords(g.name).every((x) => ufWords(t).includes(x))) continue;
    const m = re.exec(t);
    if (m) { tally[m[1]] = (tally[m[1]] || 0) + 1; n++; }
  }
  const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
  return n >= 2 && top && top[0] !== y && top[1] * 2 > n && top[1] > (tally[y] || 0);
};
const ufVal = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const ufGlance = (g, q, o, now) => {
  if (!g || !g.name) return "no card";
  if (q && !ufAbout(`${g.name} ${g.alias || ""}`, q)) return "not about it";
  const why0 = cardGood(g, q, o.kind0 || "", o.off);
  if (why0) return why0;
  const kind = glanceKind(g, o.kind0), at = g.at || o.at, seen = new Set();
  const facts = (g.facts || []).filter((f) => f && f.k);
  for (const f of facts) {
    const v = ufVal(f.v);
    if (!v || UF_BAD.test(v)) return `empty ${f.k}`;
    if (UF_CUT.test(v)) return `cut off ${f.k}`;
    const key = txtWords(v).join(" ");
    if (key && seen.has(key)) return `repeated ${f.k}`;
    seen.add(key);
    // task 241: a dotted version ("3.0.21", "v2.4") is a name, not a count missing its unit
    if (/^[\d.,\s]+$/.test(v) && !(f.k === "Latest version" && /^v?\d+(?:\.\d+)+$/.test(v)) && !UF_BARE.has(f.k) && !(UF_YEARS[f.k] && /^\d{4}$/.test(v))) return `no unit ${f.k}`;
    if (UF_STALE.has(f.k) && !/\b(?:19|20)\d{2}\b/.test(v) && !(at && now - at < UF_DAY)) return `stale ${f.k}`;
    if (ufDisagree(g, f, o.res)) return `results disagree ${f.k}`;
  }
  // a fact the line under the name already says is not a row (glanceClean) but is on the card: it counts once; a
  // field whose value is the card's own name ("Country: Iceland" on Iceland) is no fact and its field does not apply
  const self = (f) => txtWords(ufVal(f.v)).join(" ") === txtWords(g.name).join(" ");
  const shown = facts.filter((f) => !self(f)).length;
  const fields = CARD_KINDS[kind] || [], have = new Set(facts.map((f) => f.k)), own = new Set(facts.filter(self).map((f) => f.k));
  const apply = fields.filter((k) => !own.has(k) && (have.has(k) || !(UF_OPT[kind] || []).includes(k)));
  const need = fields.length ? Math.min(3, apply.length) : 3;
  return shown < need ? `${shown} facts` : "";
};
// the answer cards (local answers and live cards): every field it draws is there and makes sense; live data is fresh
const ufAnswer = (a, q, o, now) => {
  if (a.wait) return ""; // its reserved slot: checked again when the data fills it
  if (a.kind === "info") return ufGlance({ ...a, kind: a.from }, q, o, now);
  if (a.kind === "nosnip") return "";
  const bad = (v) => { const t = ufVal(v); return !t || UF_BAD.test(t) || /\b(?:NaN|undefined|null|Infinity)\b/.test(t); };
  if (a.kind === "wx") {
    if (bad(a.value) || bad(a.hi) || bad(a.lo) || bad(a.cond) || bad(a.label)) return "no weather";
    if (/\bas of\b/i.test(a.src || "")) return "old data";
    const wq = wxQuery(q);
    if (q && wq && wq.p && !ufAbout(a.label, wq.p)) return "not about it";
    return "";
  }
  if (a.kind === "stk") {
    if (bad(a.value) || bad(a.chg) || bad(a.label)) return "no price";
    if (/unknown/i.test(a.meta || "")) return "no price time";
    if (/\bas of\b/i.test(a.src || "")) return "old data";
    if (!Array.isArray(a.facts) || a.facts.filter((f) => !bad(f[1])).length < 3) return `${(a.facts || []).length} facts`;
    if (q && !ufAbout(`${a.label} ${a.sub || ""} ${a.ask || ""} ${a.copy || ""}`, q.replace(/\b(?:stock|stocks|share|shares|price|prices|quote|today|now|live|value|usd|to|in|of)\b/gi, " "))) return "not about it";
    return "";
  }
  if (a.kind === "sports") {
    if (!Array.isArray(a.teams) || a.teams.length < 2 || a.teams.some((t) => !t || bad(t.name))) return "no teams";
    if (a.mode === "team" ? !a.last && !a.next : bad(a.status)) return "no game";
    if (a.mode !== "team" && a.showScore && a.teams.some((t) => bad(t.score))) return "no score";
    if (q && a.mode === "team" && !ufAbout(`${a.label} ${a.teams.map((t) => `${t.name} ${t.abbr}`).join(" ")}`, q)) return "not about it";
    return "";
  }
  const main = a.value != null ? a.value : a.title != null ? a.title : a.label;
  if (main == null && !a.rows && !a.t) return "empty";
  if (main != null && bad(main)) return "empty";
  for (const f of Array.isArray(a.facts) ? a.facts : []) { const v = Array.isArray(f) ? f[1] : f && f.v; if (bad(v)) return "empty fact"; }
  return "";
};
export const cardUseful = (c, q = "", o = {}) => {
  if (!c) return "no card";
  const now = o.now || Date.now(), off = Array.isArray(o.off) ? o.off : [];
  const glance = !!(c.name && Array.isArray(c.facts) && c.kind !== "info" && !["stk", "wx", "sports"].includes(c.kind));
  const type = glance ? "" : snipTypeOf(c.kind, c);
  if (type && SNIP_CUT.includes(type)) return `cut ${type}`; // task 241
  if (type && off.includes(type)) return `off ${type}`;
  const W = glance ? ufGlance(c, String(q || ""), o, now) : ufAnswer(c, String(q || ""), o, now); return W;
};
// The server's copy of these rules (task 240): build.py shares only the names on its list, and cardGood is one of them,
// so the one gate and the live types' word and answer rules ride along on it (server/01-base.js unpacks them).
cardGood.live = { SNIP_CUT, cardUseful, snipWord, snipTypeOf, SNIP_TYPES, wxQuery, wdQuery, wdAnswer, cmuAnswer, stkQuery, stkAnswer, wxAnswer, sportsAnswer, dictQuery, dictAnswer, pkgQuery, pkgAnswer, fltQuery, fltAnswer, eolQuery, eolAnswer, foodQuery, foodAnswer, FOOD_NUT_NUMS, calQuery, calAnswer, tzCity, cstQuery, cstAnswer };
