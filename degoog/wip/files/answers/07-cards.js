// ----- answers/07-cards.js: CMU course, sports, weather and stock cards from the server's data -----
// ----- CMU course card (CMU Courses' numbers: ScottyLabs course-tool fce.ts aggregateFCEs + user.ts defaults) -----
// Drop 0% response rate, fall + spring only, Pittsburgh only, exact-duplicate rows merged, the 2 most recent counted
// semesters, means weighted by respondents. rating[7] = teaching, rating[8] = course (0-based).
const SEM = { spring: 1, summer: 2, fall: 3 };
const pct = (x) => { const n = parseFloat(String(x ?? "").replace("%", "")); return Number.isFinite(n) ? n : 0; };
const prettyName = (n) => { const m = /^\s*([^,]+),\s*(.+)$/.exec(String(n || "")); const t = (x) => x.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (a, b, c) => b + c.toUpperCase()); return m ? { full: `${t(m[2])} ${t(m[1])}`, last: t(m[1]) } : { full: t(String(n || "").trim()), last: t(String(n || "").trim().split(" ").pop() || "") }; };
export const cmuAgg = (rows) => {
  const seen = new Set();
  const ok = (Array.isArray(rows) ? rows : []).filter((r) => {
    if (!r || !Array.isArray(r.rating) || r.rating.length < 9) return false;
    const sem = String(r.semester || "").toLowerCase();
    if (sem !== "fall" && sem !== "spring") return false;
    if (pct(r.responseRate) <= 0 || !(Number(r.numRespondents) > 0)) return false;
    if (r.location && !/pittsburgh/i.test(String(r.location))) return false;
    const k = JSON.stringify(r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const key = (r) => Number(r.year) * 10 + SEM[String(r.semester).toLowerCase()];
  const sems = [...new Set(ok.map(key))].sort((a, b) => b - a).slice(0, 2);
  const use = ok.filter((r) => sems.includes(key(r)));
  if (!use.length) return null;
  const wmean = (rs, f) => { let a = 0, n = 0; for (const r of rs) { const v = Number(f(r)), w = Number(r.numRespondents); if (Number.isFinite(v) && w > 0) { a += v * w; n += w; } } return n ? a / n : null; };
  const latest = use.filter((r) => key(r) === sems[0]);
  const profs = [];
  for (const r of latest) for (const raw of String(r.instructor || "").split(/;|\band\b/)) {
    const nm = raw.trim();
    if (!nm || profs.some((p) => p.raw === nm)) continue;
    const mine = use.filter((x) => String(x.instructor || "").includes(nm));
    profs.push({ raw: nm, ...prettyName(nm), rating: wmean(mine, (x) => x.rating[7]) });
  }
  profs.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const s0 = latest[0];
  return { hrs: wmean(use, (r) => r.hrsPerWeek), teach: wmean(use, (r) => r.rating[7]), course: wmean(use, (r) => r.rating[8]), n: use.reduce((a, r) => a + Number(r.numRespondents), 0), sem: `${String(s0.semester).replace(/^./, (c) => c.toUpperCase())} ${s0.year}`, profs };
};
const one = (x) => (x == null ? "" : (Math.round(x * 10) / 10).toFixed(1));
// c: cmuCourse(q) result; course: {courseID, name, units, prereqs}; fces: rows
export const cmuAnswer = (c, course, fces) => {
  if (!c || !c.level || !course || !course.name) return null;
  const agg = cmuAgg(fces);
  const ids = String(course.prereqs || "").match(/\b\d{2}-?\d{3}\b/g) || [];
  const pre = [...new Set(ids.map((x) => (x.includes("-") ? x : `${x.slice(0, 2)}-${x.slice(2)}`)))];
  const parts = [];
  if (course.units != null && String(course.units).trim()) parts.push(`${String(course.units).trim()} units`);
  if (agg && agg.hrs != null) parts.push(`${one(agg.hrs)} hrs/wk`);
  if (agg && agg.course != null) parts.push({ stars: Math.round(agg.course * 10) / 10 });
  if (pre.length) parts.push(`prereq ${pre[0]}${pre.length > 1 ? ` +${pre.length - 1}` : ""}`);
  const profs = agg ? agg.profs.map((p) => ({ full: p.full, last: p.last, r: one(p.rating) })) : [];
  return { kind: "cmu", label: "CMU Courses", title: `${c.id} ${course.name}`, href: `https://cmucourses.com/course/${c.id}`, parts, sem: agg ? agg.sem : "", profs, prof: !!c.prof, copy: "" };
};

// ----- Sports card (Round 5 5.1.3, task 85) from the server's ESPN game ({state pre|in|post, detail, date, away, home,
// league, week, tv, play, poss, last, next, rec, stand}) -----
// Two views, one frame (head + meta right, one piece, facts): "game" = a live game, one that started in the last 24 h
// (tonight / last night) or one starting in the next 16 h (today): the two scores in value size, records under the
// names, line score; "team" = no game today: Last and Next rows (opponent, result or date + TV) and the standing.
const spDay = (t, now, time) => {
  const d = new Date(t), dd = dayDiff(d, now);
  const tm = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const day = dd === 0 ? "Today" : dd === -1 ? "Tomorrow" : dd === 1 ? "Yesterday" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return time ? `${day} ${tm}` : day;
};
const spDash = (x) => String(x || "").replace(/-/g, "–");
export const sportsAnswer = (g, now = Date.now()) => {
  if (!g || !g.away || !g.home || !g.away.abbr || !g.home.abbr || !["pre", "in", "post"].includes(g.state)) return null;
  const t = Date.parse(g.date), ok = Number.isFinite(t);
  const side = (x) => ({ abbr: x.abbr, name: x.name || x.abbr, logo: x.logo || "", score: x.score || "", winner: !!x.winner, record: spDash(x.record) });
  const teams = [side(g.away), side(g.home)];
  const game = g.state === "in" || (ok && g.state === "post" && now - t < 24 * 3600000) || (ok && g.state === "pre" && t - now < 16 * 3600000);
  const mine = (e) => (e.home.abbr === g.team ? [e.home, e.away] : e.away.abbr === g.team ? [e.away, e.home] : null);
  const row = (e, last) => {
    const m = e && mine(e), et = e && Date.parse(e.date);
    if (!m || !Number.isFinite(et)) return null;
    const [me, op] = m;
    return { opp: { abbr: op.abbr, name: op.name || op.abbr, logo: op.logo || "" }, at: me === e.home ? "vs" : "at", res: last ? (me.winner ? "W" : op.winner ? "L" : "T") : "", score: last ? `${me.score}–${op.score}` : "", when: last ? spDay(et, now, false) : [spDay(et, now, true), e.tv].filter(Boolean).join(" · ") };
  };
  const last = row(g.last, true), next = row(g.next, false);
  if (!game && (last || next)) {
    return { kind: "sports", mode: "team", label: [g.league, g.teamName || g.team].filter(Boolean).join(" · "), status: "ESPN", live: false, teams, last, next, stand: [spDash(g.rec), g.stand].filter(Boolean).join(" · "), copy: "" };
  }
  // Line score: periods + T, only when both teams have the same number of periods
  const la = Array.isArray(g.away.lines) ? g.away.lines : [], lh = Array.isArray(g.home.lines) ? g.home.lines : [];
  const lines = g.state !== "pre" && la.length && la.length === lh.length ? { heads: [...la.map((_, i) => String(i + 1)), "T"], rows: [[g.away.abbr, ...la, g.away.score], [g.home.abbr, ...lh, g.home.score]] } : null;
  const status = g.state === "in" ? (g.detail || "Live") : g.state === "post" ? (g.detail || "Final") : [ok ? spDay(t, now, true) : "", g.tv].filter(Boolean).join(" · ") || "Next game";
  return { kind: "sports", mode: "game", label: [g.league, g.week].filter(Boolean).join(" · "), live: g.state === "in", status, teams, showScore: g.state !== "pre", lines, play: g.state === "in" ? String(g.play || "") : "", poss: g.state === "in" ? String(g.poss || "") : "", copy: g.state === "pre" ? "" : `${g.away.abbr} ${g.away.score} – ${g.home.score} ${g.home.abbr}` };
};

// ----- Weather card (Round 5 5.1.2, task 85) from the server's /wx ({place, at, now, hours, days}, °C) -----
// Condition words and icon by WMO code (Open-Meteo's weather_code)
export const wxCond = (code, day = 1) => {
  const c = Number(code);
  const n = day ? "" : "n";
  if (c === 0) return ["Clear", day ? "sun" : "moon"];
  if (c === 1) return ["Mostly clear", day ? "sun" : "moon"];
  if (c === 2) return ["Partly cloudy", `part${n}`];
  if (c === 3) return ["Cloudy", "cloud"];
  if (c === 45 || c === 48) return ["Fog", "fog"];
  if (c >= 51 && c <= 57) return ["Drizzle", "rain"];
  if (c === 66 || c === 67) return ["Freezing rain", "rain"];
  if (c >= 61 && c <= 65) return [c === 65 ? "Heavy rain" : "Rain", "rain"];
  if (c >= 71 && c <= 77) return [c === 75 ? "Heavy snow" : "Snow", "snow"];
  if (c >= 80 && c <= 82) return ["Showers", "rain"];
  if (c === 85 || c === 86) return ["Snow showers", "snow"];
  if (c >= 95) return ["Thunderstorms", "storm"];
  return ["", "cloud"];
};
// °F on devices whose region uses it (US and a few others), °C everywhere else
export const wxFahr = (locale) => /-(US|LR|MM|BS|BZ|KY|PW|FM|MH)\b/i.test(String(locale || ""));
const wxHour = (iso) => { const h = Number(String(iso).slice(11, 13)); return Number.isFinite(h) ? `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}` : ""; };
const wxDay = (ymd) => { const t = Date.parse(`${ymd}T12:00:00Z`); return Number.isFinite(t) ? new Date(t).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }) : ""; };
const SNOWY = (code) => (code >= 71 && code <= 77) || code === 85 || code === 86;
export const wxAnswer = (w, { f = true, now = Date.now() } = {}) => {
  if (!w || !w.now || !Array.isArray(w.hours) || !Array.isArray(w.days) || w.days.length < 2 || w.hours.length < 12 || !Number.isFinite(w.now.c)) return null;
  const T = (c) => (Number.isFinite(c) ? Math.round(f ? c * 9 / 5 + 32 : c) : null);
  const deg = (c) => (T(c) == null ? "" : `${T(c)}°`);
  const pct = (p) => (Number.isFinite(p) && p >= 20 ? `${Math.round(p / 10) * 10}%` : "");
  const [cond, icon] = wxCond(w.now.code, w.now.day);
  const today = w.days[0];
  // One plain line only when it matters: precipitation >= 50% in the next 12 hours (when it starts, or until when if
  // it's already falling); else nothing
  let line = "";
  const h12 = w.hours.slice(0, 12), wet = (h) => Number.isFinite(h.p) && h.p >= 50;
  const first = h12.findIndex(wet);
  if (first >= 0) {
    const word = SNOWY(h12[first].code) || SNOWY(w.now.code) ? "Snow" : "Rain", max = Math.max(...h12.slice(first).map((h) => h.p || 0));
    const nowWet = /rain|snow|storm/.test(icon);
    const stop = h12.findIndex((h, i) => i > first && !wet(h));
    if (!nowWet) line = `${word} from ${wxHour(h12[first].t)}, ${Math.round(max / 10) * 10}%`;
    else if (stop > 0) line = `${word} until ${wxHour(h12[stop].t)}`;
  }
  const cell = (h) => { const [, ic] = wxCond(h.code, h.day); return { h: wxHour(h.t), icon: ic, t: deg(h.c), p: pct(h.p) }; };
  const every = (n, k) => w.hours.filter((_, i) => i % n === 0).slice(0, k).map(cell);
  // Week: one shared scale for every row's low-high bar (the week read in one look), today's now dot on it
  const days = w.days.slice(0, 7).filter((d) => Number.isFinite(d.hi) && Number.isFinite(d.lo));
  const lo = Math.min(...days.map((d) => d.lo), w.now.c), hi = Math.max(...days.map((d) => d.hi), w.now.c), span = Math.max(1, hi - lo);
  const frac = (x) => Math.round(((x - lo) / span) * 1000) / 1000;
  const week = days.map((d, i) => ({ name: i === 0 ? "Today" : wxDay(d.d), icon: wxCond(d.code, 1)[1], p: pct(d.p), lo: deg(d.lo), hi: deg(d.hi), a: frac(d.lo), b: frac(d.hi), ...(i === 0 ? { dot: frac(Math.min(Math.max(w.now.c, d.lo), d.hi)) } : {}) }));
  const at = Number.isFinite(w.at) ? new Date(w.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
  const stale = Number.isFinite(w.at) && now - w.at > 3600000;
  return {
    kind: "wx", label: w.place || "", src: `Open-Meteo · ${stale ? "as of " : ""}${at}`, unit: f ? "F" : "C",
    value: deg(w.now.c), icon, cond: [cond, Number.isFinite(w.now.feels) ? `Feels like ${deg(w.now.feels)}` : ""].filter(Boolean).join(" · "),
    hi: deg(today.hi), lo: deg(today.lo), line, h2: every(2, 12), h3: every(3, 8), week,
    copy: `${deg(w.now.c)}${f ? "F" : "C"}${cond ? `, ${cond}` : ""}, ${w.place || ""}`.replace(/, $/, ""),
  };
};

// ----- Stock / index / crypto card (Round 5 5.1.1, task 85) from the server's /stk (Yahoo chart, resolved there) -----
// Which searches: "$AAPL", "<name or ticker> stock [price|quote]", "<name> share price", "stock price <name>", an index
// by name ("dow", "s&p 500", "nasdaq"), a coin with a price word ("bitcoin price", "eth usd"). Only these words go to
// this server (V5); "stocks" (plural) and kinds of stock ("penny stock", "best stock") are lists, not one answer, and
// "stock X" alone is mostly not a company ("stock market", "stock photos"): only "stock price/quote (of) X".
const STK_NOT = /^(?:how|what|whats|why|when|where|which|who|should|is|are|can|do|does|best|top|cheap|cheapest|buy|sell|good|penny|growth|dividend|value|blue chip|meme|ai|tech|oil|energy|common|preferred|free|hot|trending|undervalued|my|a|an|crypto|stock|stocks|share|shares)\b/i;
const STK_COINS = /^(?:bitcoin|btc|ethereum|eth|ether|solana|sol|dogecoin|doge|xrp|ripple|cardano|ada|litecoin|ltc|bnb|tron|polkadot|chainlink|avalanche|shiba inu|shiba|monero|tether|usdc|toncoin|stellar)$/i;
const STK_IDXQ = /^(?:the )?(?:dow(?: jones)?(?: industrial average)?|djia|s ?& ?p(?: 500)?|s and p(?: 500)?|sp ?500|spx|nasdaq(?: composite| 100)?|ndx|russell(?: 2000)?|vix|ftse(?: 100)?|nikkei(?: 225)?|dax)$/i;
export const stkQuery = (q) => {
  const s = String(q || "").trim().replace(/\s+/g, " ").replace(/[?!.]+$/, "");
  if (!s || s.length > 60) return null;
  let m;
  if ((m = /^\$([a-z]{1,5}(?:\.[a-z])?)$/i.exec(s))) return { p: `$${m[1].toUpperCase()}` };
  const idx = s.replace(/\s+(?:index|today|now|price|stock|points|live)$/i, "");
  if (STK_IDXQ.test(idx)) return { p: idx };
  if ((m = /^(.+?)\s+(?:price|price today|price now|live price|usd|to usd|in usd|price in usd|price usd|value|value today)$/i.exec(s)) && STK_COINS.test(m[1])) return { p: m[1] };
  m = /^(.+?)\s+(?:stock|stock price|stock quote|stock price today|stock today|stock now|share price|share price today|shares price|stock value|ticker)$/i.exec(s) || /^(?:stock price|share price|stock quote)\s+(?:of\s+|for\s+)?(.+)$/i.exec(s);
  if (!m) return null;
  const n = m[1].replace(/^the\s+/i, "").trim();
  if (!n || n.split(" ").length > 4 || STK_NOT.test(n) || /^(?:chicken|beef|vegetable|veggie|veg|fish|bone|bones|soup|ham|turkey|pork|dashi|taking|take|took|rolling|laughing|live|out of|in|car|card|paper|blank|film|lumber|feed|rootstock|seed)$/i.test(n) || // task 240: broth and idioms
      !/^[$a-z0-9][a-z0-9 .&'’-]*$/i.test(n)) return null;
  return { p: n };
};
const STK_RW = { "1d": "today", "5d": "past 5 days", "1mo": "past month", "6mo": "past 6 months", "1y": "past year", "5y": "past 5 years" };
// 232.15, 41,234.56, 0.1234, 0.00002345 (prices); 52.3M (volume)
export const stkNum = (x) => {
  if (!Number.isFinite(x)) return "";
  const a = Math.abs(x);
  if (a >= 1) return x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (a === 0) return "0.00";
  return Number(x.toPrecision(4)).toString();
};
export const stkVol = (v) => (!Number.isFinite(v) || v <= 0 ? "" : v >= 1e12 ? `${(v / 1e12).toFixed(2)}T` : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : String(Math.round(v)));
// "▲ 2.31 (1.00%)" / "▼ 0.42 (0.18%)": the arrow carries the direction too, never colour alone (V4)
export const stkChg = (price, base) => {
  if (!Number.isFinite(price) || !Number.isFinite(base) || base === 0) return { t: "", dir: "flat" };
  const d = price - base, pct = (d / base) * 100;
  const dir = Math.abs(d) < 1e-9 ? "flat" : d > 0 ? "up" : "down";
  return { t: `${dir === "down" ? "▼" : dir === "up" ? "▲" : ""} ${stkNum(Math.abs(d))} (${Math.abs(pct).toFixed(2)}%)`.trim(), dir };
};
const stkWhen = (ms, tz, withDay) => { try { return new Date(ms).toLocaleString("en-US", { ...(tz ? { timeZone: tz, timeZoneName: "short" } : {}), ...(withDay ? { month: "short", day: "numeric" } : {}), hour: "numeric", minute: "2-digit" }); } catch { return ""; } };
// The server's 1D answer (+ the chosen range's points) -> the card's data
export const stkAnswer = (s, { r = "1d", rs = null, now = Date.now() } = {}) => {
  if (!s || !Number.isFinite(s.price) || !Number.isFinite(s.prev) || !Array.isArray(s.pts) || s.pts.length < 2) return null;
  const cur = rs && r !== "1d" ? rs : s;
  if (!cur || !Array.isArray(cur.pts) || cur.pts.length < 2) return null;
  const price = r === "1d" ? s.price : Number.isFinite(cur.price) ? cur.price : s.price;
  const base = r === "1d" ? s.prev : cur.base;
  const c = stkChg(price, base);
  const crypto = s.kind === "crypto" || s.type === "crypto", index = s.kind === "index" || s.type === "index";
  const tz = crypto ? "" : s.tz;
  const pt = s.t || (!crypto && !s.open && s.sess && s.sess[1]) || 0; // the price's own time, never the time it was fetched (task 155)
  let meta = !pt ? "Price time unknown" : crypto || s.open ? `As of ${stkWhen(pt, crypto ? "" : tz, false)}` : `At close: ${stkWhen(pt, tz, true)}`;
  if (!crypto && !s.open && s.ext && Number.isFinite(s.ext.price)) { const e = stkChg(s.ext.price, s.price); meta += ` · ${s.ext.label} ${stkNum(s.ext.price)} ${e.t}`; }
  const stale = Number.isFinite(s.at) && now - s.at > 3600000;
  const src = `${s.delay > 0 ? `Delayed ${s.delay} min` : "Yahoo Finance"}${stale ? ` · as of ${stkWhen(s.at, "", false)}` : ""}`;
  const sub = crypto ? (s.tick || "") : index ? "Index" : [s.tick, s.exch].filter(Boolean).join(" · ");
  const facts = [["Open", stkNum(s.openPx)], ["High", stkNum(s.hi)], ["Low", stkNum(s.lo)], ["Prev close", r === "1d" && !crypto ? "" : stkNum(s.prev)], ["Volume", stkVol(s.vol)]].filter((f) => f[1]); // task 349: on 1D the chart's dashed line names it
  const w52 = Array.isArray(s.w52) && s.w52[1] > s.w52[0] ? { lo: stkNum(s.w52[0]), hi: stkNum(s.w52[1]), at: Math.round(Math.min(1, Math.max(0, (s.price - s.w52[0]) / (s.w52[1] - s.w52[0]))) * 1000) / 1000 } : null;
  return {
    kind: "stk", label: s.name || s.tick || "", sub, src, value: stkNum(price), cur: s.cur || "", chg: c.t, dir: c.dir, when: STK_RW[r] || "", meta, r,
    chart: { pts: cur.pts, base, prev: r === "1d" && !crypto, x0: r === "1d" && s.sess ? s.sess[0] : cur.pts[0][0], x1: r === "1d" && s.sess ? s.sess[1] : cur.pts[cur.pts.length - 1][0], tz, day: r === "1d" || r === "5d" },
    facts, w52, copy: `${s.tick || s.name} ${stkNum(price)}${s.cur ? ` ${s.cur}` : ""}`,
  };
};

