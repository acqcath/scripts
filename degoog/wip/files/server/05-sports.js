// ----- server/05-sports.js: sports card (ESPN) and whether ai-summary will answer -----
// ===== Sports (ESPN's public site API): a team's live, last or next game =====
// Team names come from ESPN's team lists (fetched once a day, only when a short search could be a team), so the
// search itself never leaves this server; a match costs one schedule request (RAM 60 s while live, else 10 min).
const ESPN = "https://site.api.espn.com/apis/site/v2/sports";
const LEAGUES = [["football/nfl", "NFL"], ["basketball/nba", "NBA"], ["baseball/mlb", "MLB"], ["hockey/nhl", "NHL"]];
let _teams = { t: 0, list: [] };
const normT = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9 ]+/g, "").replace(/\s+/g, " ").trim();
export const espnTeams = (j, league, tag) => {
  const ts = j && j.sports && j.sports[0] && j.sports[0].leagues && j.sports[0].leagues[0] && j.sports[0].leagues[0].teams;
  return (Array.isArray(ts) ? ts : []).map((x) => x && x.team).filter((t) => t && t.id && t.displayName)
    .map((t) => ({ id: String(t.id), league, tag, abbr: String(t.abbreviation || ""), name: String(t.displayName), nick: String(t.name || t.shortDisplayName || ""), place: String(t.location || "") }));
};
const teamsList = async () => {
  if (_teams.list.length && Date.now() - _teams.t < 86400000) return _teams.list;
  const all = await Promise.all(LEAGUES.map(async ([l, tag]) => { const r = await net(`${ESPN}/${l}/teams`, { timeout: 4000, max: 3_000_000, accept: "application/json", headers: QV_UA, imp: true }); if (r.status !== 200) teamsList.last = r.status ? `http ${r.status}` : "no answer"; try { return r.status === 200 ? espnTeams(JSON.parse(r.text), l, tag) : []; } catch { teamsList.last = "not JSON"; return []; } }));
  const list = all.flat();
  _teams = { t: list.length ? Date.now() : Date.now() - 86400000 + 600000, list: list.length ? list : _teams.list };
  return _teams.list;
};
// "steelers", "pittsburgh steelers score", "steelers game", "lakers last night", "penguins nhl" -> one team, or null
export const teamFor = (q, list) => {
  let s = normT(q).replace(/\b(score|scores|game|games|schedule|result|results|today|tonight|last night|yesterday|next game|live)\b/g, " ").replace(/\s+/g, " ").trim();
  const lg = /\b(nfl|nba|mlb|nhl)\b/.exec(s);
  if (lg) s = s.replace(lg[0], "").trim();
  if (!s || s.split(" ").length > 4) return null;
  const hits = list.filter((t) => (!lg || t.tag.toLowerCase() === lg[1]) && [t.name, t.nick, `${t.place} ${t.nick}`].map(normT).includes(s));
  return hits.length === 1 ? hits[0] : null;
};
// Task 69 iv: which team a search names, from the lists already in RAM (no wait, no request): it goes on the results
// (server/11 ctTeam), so the page holds the sports card's spot when ESPN's answer is slower than the engines
export const teamNow = (q, list = _teams.list) => {
  const w = normT(q), t = w && w.split(" ").length <= 6 && list.length ? teamFor(w, list) : null;
  return t ? { q: String(q).trim().toLowerCase(), label: `${t.tag} · ${t.nick || t.name}` } : null;
};
const scoreOf = (c) => (c && c.score != null ? (typeof c.score === "object" ? String(c.score.displayValue ?? c.score.value ?? "") : String(c.score)) : "");
// One schedule event -> the card's data
export const espnGame = (ev, sign) => {
  const comp = ev && Array.isArray(ev.competitions) && ev.competitions[0];
  if (!comp || !Array.isArray(comp.competitors) || comp.competitors.length !== 2) return null;
  const st = (comp.status || ev.status || {}).type || {};
  const side = (c) => ({ id: String((c.team && c.team.id) || c.id || ""), lines: lineOf(c), abbr: String((c.team && c.team.abbreviation) || ""), name: String((c.team && (c.team.shortDisplayName || c.team.displayName)) || ""), logo: (() => { const t = c.team || {}; const l = t.logo || (Array.isArray(t.logos) && t.logos[0] && t.logos[0].href) || ""; return l && sign ? sign(l) : ""; })(), score: scoreOf(c), winner: c.winner === true, record: Array.isArray(c.record) ? String((c.record[0] && (c.record[0].displayValue || c.record[0].summary)) || "") : Array.isArray(c.records) ? String((c.records[0] && c.records[0].summary) || "") : "", home: c.homeAway === "home" });
  const [a, b] = comp.competitors.map(side);
  const bc = [...(Array.isArray(comp.broadcasts) ? comp.broadcasts : []), ...(Array.isArray(comp.geoBroadcasts) ? comp.geoBroadcasts : [])].map((x) => x && ((x.media && x.media.shortName) || (Array.isArray(x.names) && x.names[0]) || "")).find(Boolean) || "";
  return { id: String(ev.id || comp.id || ""), week: String((ev.week && ev.week.text) || ""), tv: String(bc), state: String(st.state || ""), detail: String(st.shortDetail || st.detail || ""), date: String(ev.date || comp.date || ""), away: a.home ? b : a, home: a.home ? a : b };
};
// Period scores ("linescores") as strings; the team schedule usually has none, the day's scoreboard has them
const lineOf = (c) => (Array.isArray(c && c.linescores) ? c.linescores.map((x) => String(x && (x.displayValue ?? x.value) != null ? (x.displayValue ?? x.value) : "")).slice(0, 20) : []);
// The day's scoreboard (ESPN's date is US Eastern), only for a live or just-finished game: period scores, the last
// play and who has the ball, merged into the game. Missing pieces stay missing (the card draws without them).
export const etDay = (t) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t)).replace(/-/g, ""); } catch { return new Date(t - 5 * 3600000).toISOString().slice(0, 10).replace(/-/g, ""); } };
export const boardMerge = (g, j) => {
  const ev = j && Array.isArray(j.events) && j.events.find((e) => e && String(e.id) === g.id);
  const comp = ev && Array.isArray(ev.competitions) && ev.competitions[0];
  if (!comp || !Array.isArray(comp.competitors)) return { g, got: false };
  const out = { ...g, away: { ...g.away }, home: { ...g.home } };
  for (const c of comp.competitors) {
    const s = out[c.homeAway === "home" ? "home" : "away"];
    const ls = lineOf(c);
    if (ls.length) s.lines = ls;
    const sc = scoreOf(c);
    if (sc) s.score = sc;
    if (c.winner === true) s.winner = true;
  }
  const st = (comp.status || ev.status || {}).type || {};
  if (st.state === "in" || st.state === "post") { out.state = st.state; out.detail = String(st.shortDetail || st.detail || out.detail); }
  const si = comp.situation || {};
  out.play = out.state === "in" ? String((si.lastPlay && si.lastPlay.text) || "").replace(/\s+/g, " ").trim().slice(0, 160) : "";
  const pid = si.possession != null ? String(si.possession) : "";
  out.poss = out.state === "in" && pid ? (pid === out.home.id ? "home" : pid === out.away.id ? "away" : "") : "";
  return { g: out, got: !!(out.away.lines.length && out.home.lines.length) };
};
// Live game first; else the last game if it ended within 2 days; else the next one; else the last one
export const pickGame = (events, now = Date.now()) => {
  const evs = (Array.isArray(events) ? events : []).map((e) => ({ e, st: ((((e.competitions || [])[0] || {}).status || e.status || {}).type || {}).state, t: Date.parse(e.date) })).filter((x) => Number.isFinite(x.t));
  const live = evs.find((x) => x.st === "in");
  if (live) return live.e;
  const past = evs.filter((x) => x.st === "post").sort((a, b) => b.t - a.t)[0];
  const next = evs.filter((x) => x.st === "pre" && x.t >= now - 6 * 3600000).sort((a, b) => a.t - b.t)[0];
  if (past && now - past.t < 2 * 86400000) return past.e;
  return (next || past || {}).e || null;
};
const _games = new Map();
export const sportsFor = async (q, now = Date.now()) => {
  const words = normT(q);
  if (!words || words.split(" ").length > 6) return null;
  const list = await teamsList();
  if (!list.length) return why("sports", `ESPN team lists ${teamsList.last || "empty"}`);
  const t = teamFor(words, list);
  if (!t) return why("sports", "no single team matched");
  const hit = _games.get(t.id + t.league);
  if (hit && now - hit.t < (hit.v && hit.v.state === "in" ? 60000 : 600000)) return hit.v;
  const r = await net(`${ESPN}/${t.league}/teams/${t.id}/schedule`, { timeout: 4000, max: 5_000_000, accept: "application/json", headers: QV_UA, imp: true });
  let v = null;
  try {
    const evs = r.status === 200 ? JSON.parse(r.text).events : null;
    const ev = evs ? pickGame(evs, now) : null;
    let g = ev && espnGame(ev, _sign);
    // Round 5 sports (task 85): the day's scoreboard for a live or just-finished game (line score, last play)
    let board = "";
    if (g && g.id && (g.state === "in" || (g.state === "post" && now - Date.parse(g.date) < 30 * 3600000))) {
      const b = await net(`${ESPN}/${t.league}/scoreboard?dates=${etDay(Date.parse(g.date))}`, { timeout: 2500, max: 8_000_000, accept: "application/json", headers: QV_UA, imp: true });
      try { const m = b.status === 200 ? boardMerge(g, JSON.parse(b.text)) : null; if (m) g = m.g; board = !m ? ` · scoreboard ${b.status ? `http ${b.status}` : "no answer"}` : m.got ? " · line score" : " · scoreboard has no line score"; } catch { board = " · scoreboard not JSON"; }
    }
    if (g) {
      // Last and next game (the card's team view when there's no game today) and the team's standing
      const tm = (JSON.parse(r.text).team) || {};
      const xs = evs.map((e) => ({ e, st: ((((e.competitions || [])[0] || {}).status || e.status || {}).type || {}).state, t: Date.parse(e.date) })).filter((x) => Number.isFinite(x.t));
      const lastE = xs.filter((x) => x.st === "post").sort((a, b) => b.t - a.t)[0], nextE = xs.filter((x) => x.st === "pre" && x.t >= now - 6 * 3600000).sort((a, b) => a.t - b.t)[0];
      v = { ...g, league: t.tag, team: t.abbr, teamName: t.nick || t.name, last: (lastE && espnGame(lastE.e, _sign)) || null, next: (nextE && espnGame(nextE.e, _sign)) || null, rec: String(tm.recordSummary || ""), stand: String(tm.standingSummary || "") };
    }
    why("sports", r.status !== 200 ? `ESPN schedule ${r.status ? `http ${r.status}` : "no answer"}` : !Array.isArray(evs) ? "schedule has no events list" : !ev ? `no game among ${evs.length} events` : !g ? "game has no two teams" : !(g.away.logo || g.home.logo) ? (_sign ? "no team logos" : "no image signer") : `ok${board}${v && v.stand ? "" : " · no standing"}`);
  } catch (e) { why("sports", `error: ${String(e && e.message || e).slice(0, 80)}`); }
  _games.set(t.id + t.league, { t: now, v });
  return v;
};

// ===== Will ai-summary answer? (so the page reserves its spot only when the summary is sure to come) =====
// Mirrors its slot trigger(): a model is set, it isn't switched off, and "only for questions" (a search ending in
// "?") if that's on. Read from degoog's plugin-settings.json; only these two yes/no values leave the server.
export const aiStatus = (data) => {
  try {
    const all = JSON.parse(fs.readFileSync(process.env.DEGOOG_PLUGIN_SETTINGS_FILE || `${data}/plugin-settings.json`, "utf8"));
    const k = all && (Object.keys(all).find((x) => x.toLowerCase() === "ai-summary-slot") || Object.keys(all).find((x) => /ai-summary/i.test(x))); // same key choice as aiSummaryAsk (audit SA8)
    const a = k && all[k];
    const yes = (v) => v === true || v === "true";
    // model: a model is set, so this plugin's own AI answers (/sumai: the snippet's ✦ AI, a search with no snippet)
    // even with ai-summary's panel switched off (v165 ⚑)
    const model = !!(AICL.base && AICL.model) || !!(a && String(a.model || "").trim());
    if (!a || !String(a.model || "").trim() || yes(a.disabled)) return { on: false, model };
    return { on: true, qmark: yes(a.questionMarkOnly), model };
  } catch { return { on: false, model: false }; }
};
// v172: ct-vision's own chat model answers too when ai-summary has none (server/09 aiAsk), so the AI isn't "off"
export const aiWith = (st, chat = visChatName) => (st.model ? st : { ...st, model: !!chat() });

