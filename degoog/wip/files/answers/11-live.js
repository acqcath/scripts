// ----- answers/11-live.js: dictionary, package, flight and recipes cards from the server's data -----
// ----- Dictionary card (Round 5 5.1.9, task 85) from the server's /dict (Wiktionary, cached forever there) -----
// Only on a search that asks about a word (the 2026-12-07 rule; a test checks each match also passes core dictAsk), and only when the word itself can be
// read off the wording: "define x", "x def/definition/meaning", "meaning/definition of x", "what does x mean",
// "x synonym(s)", "synonym(s) for x", "another word for x", "how to pronounce x", "x pronunciation", "how do you say x",
// "how to spell x", "what does x stand for" (acronyms: Wiktionary has their entries). x = 1-3 words. Etymology isn't
// asked for: the REST definitions carry none (spec 9 Losers: origin charts).
// Not a translation ("x meaning in hindi", "what does x mean in spanish") or a song/dream/name/emoji meaning (no
// dictionary entry answers those). mode: def | syn (synonyms first) | say (pronunciation first).
const DICT_PATS = [
  [/^(?:define|def|definition of|definitions of|meaning of|the meaning of|dictionary)\s+(.+)$/, "def"],
  [/^(?:what is|whats|what's) (?:the )?(?:meaning|definition) of\s+(.+)$/, "def"],
  [/^what (?:does|do|did|is) (?:the word )?(.+?) mean$/, "def"],
  [/^(.+?)\s+(?:def|define|defined|definition|definitions|meaning|meanings|dictionary|dictionary definition)$/, "def"],
  [/^(?:synonyms?|antonyms?|thesaurus|another word|other words?|a word similar|similar words?) (?:for|of|to)\s+(.+)$/, "syn"],
  [/^(.+?)\s+(?:synonyms?|thesaurus|antonyms?)$/, "syn"],
  [/^how (?:to|do you|do i|does one|should i) (?:pronounce|say) (?:the word )?(.+)$/, "say"],
  [/^how (?:is|do you say) (.+?) pronounced$/, "say"],
  [/^how (?:do you|to) say (?:the word )?(.+)$/, "say"],
  [/^how (?:to|do you|do i) spell\s+(.+)$/, "def"],
  [/^(?:spell|spelling of)\s+(.+)$/, "def"],
  [/^what (?:does|do) (.+?) stand for$/, "def"],
  [/^(.+?) stands? for$/, "def"],
  [/^(?:pronunciation of|pronounce)\s+(.+)$/, "say"],
  [/^(.+?)\s+(?:pronunciation|pronounce|pronounciation|how to pronounce)$/, "say"],
];
const DICT_NOTW = /\b(?:in|lyrics?|song|ending|dream|dreams|tattoo|emoji|name|names|symbol|number|flag|colou?r|spiritual|biblical|bible|slang|urban|text|texting|tiktok|movie|book|poem|quote|logo|sign|zodiac|tarot|card)\b/i;
export const dictQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/["“”]/g, "").replace(/\s+/g, " ");
  if (!s || s.length > 80) return null; // (every pattern below is an asking form core dictAsk also counts)
  for (const [re, mode] of DICT_PATS) {
    const m = re.exec(s);
    if (!m) continue;
    const w = m[1].replace(/^(?:the word|word|a|an|the)\s+/, "").replace(/^'(.+)'$/, "$1").trim();
    if (!w || w.split(" ").length > (mode === "def" ? 2 : 3) || /(?:^| )(?:done|ready|success|life|christmas|easter|love|the|a|an)(?: |$)/.test(w) /* task 240: a question about it, not the word */ || !/^[\p{L}][\p{L}' -]*$/u.test(w) || DICT_NOTW.test(w)) return null;
    return { w, mode };
  }
  return null;
};
// Round 5 package card (task 85): a search that names the registry or its install command. soft = the registry word
// comes after the name ("express npm"): the card shows only when the registry has it by the time the results draw.
const PKG_NAME = "((?:@[a-z0-9][a-z0-9._-]*\\/)?[a-z0-9][a-z0-9._-]{0,100})";
const PKG_PATS = [
  [`(npm install|npm i|npm package|npm|yarn add|pnpm add) ${PKG_NAME}`, "npm"],
  [`(pip3? install|pip3?|pypi) ${PKG_NAME}`, "pypi"],
  [`(cargo add|cargo install|rust crate|crates\\.io) ${PKG_NAME}`, "crates"],
  [`${PKG_NAME} (npm package|npm)`, "npm", true],
  [`${PKG_NAME} (pypi|python package)`, "pypi", true],
  [`${PKG_NAME} (rust crate|crates\\.io)`, "crates", true],
].map(([re, eco, soft]) => [new RegExp(`^${re}$`, "i"), eco, !!soft]);
const PKG_NOT = new Set(("a access add an and audit best boy build cache calculator check ci command commands config create dev docs download error errors exec find fix for forex freeze from help how i in init install is latest link list login ls mirror my new no not of on or outdated package packages private proxy publish registry remove run scripts search show size start test the to token uninstall update upgrade use value version vs what where why with workspace workspaces yarn pip npm pnpm cargo python rust node my").split(" "));
export const pkgQuery = (q) => {
  const s = String(q || "").trim().replace(/\s+/g, " ");
  if (!s || s.length > 130) return null;
  for (const [re, eco, soft] of PKG_PATS) {
    const m = re.exec(s);
    if (!m) continue;
    const n = soft ? m[1] : m[2], how = (soft ? m[2] : m[1]).toLowerCase();
    if (PKG_NOT.has(n.toLowerCase())) return null;
    const cmd = eco === "npm" ? `${how === "yarn add" ? "yarn add" : how === "pnpm add" ? "pnpm add" : "npm install"} ${n}` : eco === "pypi" ? `pip install ${n}` : `cargo ${how === "cargo install" ? "install" : "add"} ${n}`;
    return { eco, n, cmd, soft };
  }
  return null;
};
const PKG_SITE = { npm: ["npm", (n) => `https://www.npmjs.com/package/${n}`], pypi: ["PyPI", (n) => `https://pypi.org/project/${n}/`], crates: ["crates.io", (n) => `https://crates.io/crates/${n}`] };
const pkgAgo = (t, now) => { const x = Date.parse(t), d = dayDiff(x, now); return !Number.isFinite(x) ? "" : d <= 0 ? "released today" : d === 1 ? "released yesterday" : `released ${ageLong(x, now)}`; };
// d: the server's reply { p } ; undefined = still coming (the card at its final size, install command already there)
export const pkgAnswer = (pq, d, now = Date.now()) => {
  if (!pq) return null;
  const [site, url] = PKG_SITE[pq.eco], p = d && d.p, ok = !!(p && p.v);
  const n = ok ? p.n : pq.n;
  return {
    kind: "pkg", label: `${n} · ${site}`, eco: pq.eco, cmd: pq.cmd, url: url(n), site, wait: d === undefined, ok,
    value: ok ? String(p.v) : d === undefined ? "" : p && p.nf ? "Not found" : "No reply",
    when: ok ? pkgAgo(p.t, now) : d === undefined ? "" : p && p.nf ? `no package named ${pq.n} on ${site}` : `couldn't reach ${site}`,
    lic: ok ? String(p.lic || "") : "",
    dl: ok && p.dl > 0 ? Number(p.dl).toLocaleString("en-US") : "", dlK: ok && p.dlDays === 90 ? "Downloads, 90 days" : "Weekly downloads",
    repo: ok && /^https?:\/\//.test(p.repo || "") ? p.repo : "",
  };
};
// Round 5 flight card (task 85): a flight number. soft = the number alone ("UA 123"): the card shows only when the
// provider knows it by the time the results draw. Bare codes are only ones that don't name something else.
const FLT_AIR = { united: "UA", american: "AA", "american airlines": "AA", delta: "DL", southwest: "WN", jetblue: "B6", alaska: "AS", spirit: "NK", frontier: "F9", hawaiian: "HA", allegiant: "G4", "sun country": "SY", "air canada": "AC", westjet: "WS", "british airways": "BA", lufthansa: "LH", "air france": "AF", klm: "KL", iberia: "IB", ryanair: "FR", easyjet: "U2", "aer lingus": "EI", swiss: "LX", "turkish airlines": "TK", emirates: "EK", "qatar airways": "QR", qatar: "QR", etihad: "EY", "singapore airlines": "SQ", "cathay pacific": "CX", ana: "NH", "japan airlines": "JL", "korean air": "KE", qantas: "QF", "air new zealand": "NZ", aeromexico: "AM", volaris: "Y4", "virgin atlantic": "VS", icelandair: "FI" };
// One airline table: every code FlightAware knows by its ICAO name (fltUrl) is a flight code (audit U7)
const FLT_CODES = new Set([...Object.keys(ICAO), ...Object.values(FLT_AIR)]);
const FLT_BARE = new Set("UA AA DL WN B6 NK F9 G4 BA LH AF KL LX QR EK EY CX QF VS".split(" "));
export const fltQuery = (q) => {
  const bare = String(q || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!bare || bare.length > 60) return null;
  const s = bare.replace(/\b(flight status|flight tracker|flight|status|tracker|track)\b/g, " ").replace(/\s+/g, " ").trim();
  const said = /\b(flight|track)/.test(bare);
  const m = /^(.*?[a-z0-9]) ?(?<!\d)(\d{1,4})$/.exec(s);
  if (!m) return null;
  const who = m[1], num = String(Number(m[2]));
  if (num === "0") return null;
  const named = Object.hasOwn(FLT_AIR, who);
  const code = named ? FLT_AIR[who] : who.length === 2 && FLT_CODES.has(who.toUpperCase()) ? who.toUpperCase() : "";
  if (!code) return null;
  // without "flight": "united 93", "delta 8", "as 400", "tk 421" are other things
  if (!said && (named ? m[2].length < 3 : !FLT_BARE.has(code) || m[2].length < 2)) return null;
  return { n: `${code}${num}`, label: `${code} ${num}`, soft: !said };
};
const fltMs = (t) => Date.parse(String((t && t.utc) || "").replace(" ", "T"));
// "2026-12-11 06:05-05:00" -> that airport's own clock, never the device's
const fltClock = (t) => { const m = /(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(String((t && t.local) || "")); if (!m) return null; const h = Number(m[4]); return { t: `${h % 12 || 12}:${m[5]}`, ap: h < 12 ? "AM" : "PM", day: `${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[Number(m[2]) - 1]} ${Number(m[3])}` }; };
const fltLate = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ""}`.trim() : `${min} min`);
// d: the server's reply { f } (f: the flight, or { nf | key | limit }); undefined = still coming
export const fltAnswer = (fq, d, now = Date.now()) => {
  if (!fq) return null;
  const f = d && d.f, ok = !!(f && f.dep && f.arr);
  const base = { kind: "flt", label: fq.label, wait: d === undefined, ok, url: fltUrl(fq.n.slice(0, 2), fq.n.slice(2)), nf: !!(f && f.nf) };
  if (!ok) {
    const [msg, why] = d === undefined ? ["", ""] : f && f.nf ? ["Not found", `no flight ${fq.label} around today`] : f && f.key ? ["Key not accepted", "check it in Settings"] : f && f.limit ? ["Limit reached", "free requests used up"] : ["No reply", "couldn't reach AeroDataBox"];
    return { ...base, msg, why };
  }
  const side = (m) => {
    const act = m.rwy || m.rev || m.pred, sc = fltClock(m.sch), ac = fltClock(act), late = Math.round((fltMs(act) - fltMs(m.sch)) / 60000);
    const shown = ac || sc;
    return { code: m.code, city: m.city, t: shown ? shown.t : "–", ap: shown ? shown.ap : "", day: (sc || ac || {}).day || "", was: sc && ac && (sc.t !== ac.t || sc.ap !== ac.ap) ? `${sc.t} ${sc.ap}` : "", late: Number.isFinite(late) ? late : null, ms: fltMs(act || m.sch), gate: [m.term ? `Terminal ${m.term}` : "", m.gate ? `Gate ${m.gate}` : "", m.belt ? `Belt ${m.belt}` : ""].filter(Boolean).join(" · ") };
  };
  const dep = side(f.dep), arr = side(f.arr), st = String(f.status || "");
  const air = /^(EnRoute|Departed|Approaching)$/.test(st), done = st === "Arrived";
  const late = air || done ? arr.late : dep.late;
  let chip, tone = "";
  if (/^Cancell?ed/.test(st)) { chip = st === "CanceledUncertain" ? "Likely canceled" : "Canceled"; tone = "bad"; }
  else if (st === "Diverted") { chip = "Diverted"; tone = "bad"; }
  else if (done) { chip = late >= 15 ? `Arrived ${fltLate(late)} late` : "Arrived"; tone = late >= 15 ? "late" : "good"; }
  else if (air) { chip = late >= 15 ? `In the air · ${fltLate(late)} late` : "In the air"; tone = late >= 15 ? "late" : "good"; }
  else if (late >= 15) { chip = `Delayed ${fltLate(late)}`; tone = "late"; }
  else if (st === "Delayed") { chip = "Delayed"; tone = "late"; }
  else if (st === "Boarding") { chip = "Boarding"; tone = "good"; }
  else if (st === "GateClosed") chip = "Gate closed";
  // "On time" only when the provider gave a live time for it, not just the timetable
  else if (late !== null) { chip = "On time"; tone = "good"; }
  else chip = "Scheduled";
  const at = done ? 1 : air && arr.ms > dep.ms ? Math.min(0.95, Math.max(0.05, (now - dep.ms) / (arr.ms - dep.ms))) : 0;
  return { ...base, label: f.airline ? `${fq.label} · ${f.airline}` : fq.label, chip, tone, at, dep, arr, day: dep.day };
};
// Round 5 recipes (task 85): the server's rows -> the "Top recipes" card. "4.8 ★ (1,243)" -> "4.8 ★ (1.2k)"
export const recipesAnswer = (list) => {
  const short = (s) => String(s || "").replace(/\(([\d,]+)\)/, (m, d) => { const n = Number(d.replace(/,/g, "")); return n < 1000 ? m : `(${n < 1e6 ? `${+(n / 1000).toFixed(n < 1e4 ? 1 : 0)}k` : `${+(n / 1e6).toFixed(1)}M`})`; });
  const ok = (Array.isArray(list) ? list : []).filter((x) => x && x.n && /^https?:\/\//.test(x.u || ""));
  const dr = ok.filter((x) => x.drink && Array.isArray(x.i) && x.i.length >= 2).slice(0, 2); // task 99: drinks lead with ingredients + method
  if (dr.length) return { kind: "recipes", label: "Recipe", rows: dr.map((x) => ({ n: String(x.n), u: x.u, facts: "", ing: x.i.map(String).join(" · "), how: String(x.m || "") })) };
  const rows = ok.slice(0, 3)
    .map((x) => ({ n: String(x.n), u: x.u, facts: [short(x.r), x.t, x.c].filter(Boolean).join(" · ") }));
  return rows.length >= 2 ? { kind: "recipes", label: "Top recipes", rows } : null;
};
// The server's entry -> the card's data. 2 meanings a group shown, the rest behind "More meanings" (the page)
export const dictAnswer = (d, mode = "def") => {
  if (!d || !d.w || !Array.isArray(d.pos) || !d.pos.length) return null;
  const groups = d.pos.filter((g) => g && Array.isArray(g.d) && g.d.length).map((g) => ({ p: String(g.p || ""), items: g.d.map((x) => ({ t: String(x.t || ""), ex: String(x.ex || "") })).filter((x) => x.t) })).filter((g) => g.items.length);
  if (!groups.length) return null;
  const syn = Array.isArray(d.syn) ? d.syn.map(String).filter(Boolean).slice(0, 12) : [];
  const m = mode === "syn" && syn.length ? "syn" : mode === "say" && (d.ipa || d.au) ? "say" : "def";
  return {
    kind: "dict", label: d.w, src: "Wiktionary", ipa: String(d.ipa || ""), au: String(d.au || ""), groups, syn, mode: m,
    hidden: groups.reduce((n, g) => n + Math.max(0, g.items.length - 2), 0) + (m !== "syn" && syn.length ? 1 : 0),
    copy: `${d.w}${d.ipa ? ` ${d.ipa}` : ""}: ${groups[0].items[0].t}`,
  };
};
