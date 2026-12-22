// ----- server/16-probe.js: probe tagging, saved counters, the m75 measurement set -----
// 1. ctrSave/ctrLoad: counts only (never a search or an address) are kept in counters.json in the plugin folder and read
//    back at start. Each group carries the version its meaning was last changed in (CTR_TAGS); a different tag on disk =
//    that group starts from 0 (a count with a new meaning).
// 2. probeKind: a search that is run by degoog itself (the m75 measurement, below) is tagged "probe" while it runs and its
//    slow parts finish: it never moves the last-search time, is never recorded or personalized, stays out of the typo
//    numbers, and counts in its own buckets (`blk.pr`). The installer's self-check searches (ctcheck.js, CT_SELF) are
//    tagged "self": counted nowhere, never recorded.
// v349 (task 113): the fixed PROBE_Q searches (PROBE_DAY 0 since v220), the m54/m65 sets (tasks 54/65 closed) and the
// ladder/actw counters are gone.
// the installer's self-check searches (files/ctcheck.js; test/probe.test.js checks each is still there)
export const CT_SELF = ["yamaha dbr10", "how to tie a noose", "how to pick a lock", "how many ways are there to skin a cat", "pittsburgh steelers schedule", "how to reset airpods", "python list comprehension", "kalimba", "how tall is the eiffel tower"];
const prNorm = (q) => String(q || "").trim().toLowerCase().replace(/\s+/g, " ");
const SELF_S = new Set(CT_SELF.map(prNorm)), PROBE_LIVE = new Map();
let PROBE_IDLE = 120000, PROBE_GAP = 90000, PROBE_HOLD = 10 * 60000;
export const _probeSet = (o) => { ({ idle: PROBE_IDLE = PROBE_IDLE, gap: PROBE_GAP = PROBE_GAP } = o || {}); }; // tests
// "probe" for a probe search (until PROBE_HOLD after it started: the ladder/product work runs after the hook),
// "self" for the installer's self-check, "" for a real search
export const probeKind = (q, now = Date.now()) => {
  const k = prNorm(q);
  if (!k) return "";
  if (SELF_S.has(k)) return "self";
  const u = PROBE_LIVE.get(k);
  return u && now < u ? "probe" : "";
};
export const probeMark = (q, now = Date.now()) => { PROBE_LIVE.set(prNorm(q), now + PROBE_HOLD); for (const [k, u] of PROBE_LIVE) if (u <= now) PROBE_LIVE.delete(k); };

// ----- saved counters -----
const CTR_TAGS = { pb: "v203", rk: "v211", rel: "v210", spd: "v217", fill: "v220" }; // spd: change the tag to start the speed numbers afresh (a before/after)
const PRB = { at: 0, err: "" };
const ctrFile = () => `${DIR}/counters.json`;
export const ctrSnap = () => ({ tags: CTR_TAGS, pb: PB, pbp: PBP, rk: RK, rkp: RKP, rel: REL, spd: SPDS, fill: FILL, meas: MEAS_R });
const ctrPut = (into, from) => { if (from && typeof from === "object") for (const k in into) if (k in from && typeof from[k] === typeof into[k]) into[k] = Array.isArray(into[k]) ? from[k].slice(-100) : from[k]; };
export const ctrApply = (j) => {
  if (!j || typeof j !== "object") return;
  const t = j.tags || {};
  if (t.pb === CTR_TAGS.pb) { ctrPut(PB, j.pb); ctrPut(PBP, j.pbp); }
  if (t.rk === CTR_TAGS.rk || t.rk === "v207") { ctrPut(RK, j.rk); ctrPut(RKP, j.rkp); rkFix(t.rk); } // v211: v207 kept, nav reset
  if (t.rel === CTR_TAGS.rel) ctrPut(REL, j.rel);
  if (t.spd === CTR_TAGS.spd) ctrPut(SPDS, j.spd);
  if (t.fill === CTR_TAGS.fill) ctrPut(FILL, j.fill); // v220 (task 21): fields filled per kind
  measPut(j.meas); // task 70
};
let _ctrT = null, CTR_LOADED = false;
export const ctrWrite = () => { try { fs.writeFileSync(`${ctrFile()}.tmp`, JSON.stringify(ctrSnap())); fs.renameSync(`${ctrFile()}.tmp`, ctrFile()); } catch {} };
// at most one write per 5 s; nothing is written before the saved counts were read back (a restart would zero them)
export const ctrSave = () => { if (!CTR_LOADED || _ctrT) return; _ctrT = setTimeout(() => { _ctrT = null; ctrWrite(); }, 5000); if (_ctrT.unref) _ctrT.unref(); };
export const ctrLoad = () => { try { ctrApply(JSON.parse(fs.readFileSync(ctrFile(), "utf8"))); } catch {} CTR_LOADED = true; };

// ----- the probe runs -----
const prSleep = (ms) => new Promise((r) => { if (!ms) return r(); const t = setTimeout(r, ms); if (t.unref) t.unref(); });
const prIdle = () => !SEO_BUSY && Date.now() - LAST_SEARCH >= PROBE_IDLE;
// ----- measurement set m75 (NEXT task 70, 75) -----
// A fixed public list run once per version (bump `v` to measure again) through degoog's own /api/search on the eval's
// wakes, idle-gated and tagged like the probes above (never recorded or personalized), progress saved in counters.json.
// Result on the status feed as `probe.m75`; task 84 waits on `.v` and `.n`.
export const MEAS = {};
// m75 (task 75): misspellings and right searches (v277's kinds: slips, sound-spelled, spacing, real-word, niche names;
//   right searches that must stay), each with the search meant. Per search "ok|x g:<Google's correction or -> d:<what
//   degoog searched>" (g = what Startpage's answer carried for the search it got), so the lane sees on the feed whether
//   Startpage's answer has the correction at all (g never set = layout not found: see `typo.gn/g`) and whether using it
//   would win. Public made-up searches, never Alex's.
MEAS.m75 = { v: "v2", type: "web", e: {
  "recieve pakage tracking": "receive package tracking", "accomodation rome": "accommodation rome",
  "definately maybe album": "definitely maybe album", "seperate bank acount": "separate bank account",
  "restraunt near times square": "restaurant near times square", "begginer guitar chords": "beginner guitar chords",
  "neccessary vitamins": "necessary vitamins", "fonetic alphabet": "phonetic alphabet", "sikology degree": "psychology degree",
  "fizzics formulas": "physics formulas", "newmonia symptoms": "pneumonia symptoms", "dyabeetus diet": "diabetes diet",
  "facebok login": "facebook login", "youtbue music": "youtube music", "amazom prime video": "amazon prime video",
  "spotfiy premium": "spotify premium", "wikipeida einstein": "wikipedia einstein", "how tomake pancakes": "how to make pancakes",
  "airpodspro case": "airpods pro case", "play station 5 price": "playstation 5 price", "loose weight fast": "lose weight fast",
  "peace of cake meaning": "piece of cake meaning", "where to by shoes": "where to buy shoes", "grookie pokemon": "grookey pokemon",
  "arnold schwarzeneger movies": "arnold schwarzenegger movies", "tchaikovsky nutcraker": "tchaikovsky nutcracker",
  "rasberry pi projects": "raspberry pi projects",
  "peace of mind": "peace of mind", "weather forecast": "weather forecast", "amperfy app": "amperfy app", "zenodo": "zenodo",
  "kalimba tabs": "kalimba tabs", "grookey": "grookey", "phonetic alphabet chart": "phonetic alphabet chart", "quokka": "quokka",
  "hygge meaning": "hygge meaning", "ottolenghi recipes": "ottolenghi recipes", "lose weight fast": "lose weight fast",
} };
MEAS.m75.q = Object.keys(MEAS.m75.e);
// one m75 search -> its line (see above)
export const measTypo = (q, j, want) => {
  const qn = norm(q), pre = (_fix.get(qn) || {}).fix || (j && j.ctFix && j.ctFix.j && j.ctFix.j.fix) || "";
  const end = norm((j && j.ctMeant && j.ctMeant.to) || pre || qn), g = gspGet(pre || qn) || "";
  const b = g ? gspWhy(pre || qn) : ""; // task 78: why Google's correction was or wasn't used
  return `${end === norm(want) ? "ok" : "x"} g:${g || "-"} d:${end}${b ? ` b:${b}` : ""}`;
};
// m89 (task 89): do the reranker's term (relLead) and answerFirst put answers higher than the order without them? Public
//   made-up searches, never Alex's. The label is fixed here before any result is seen and is neither the reranker's score
//   nor answerFirst's "because" words: /…/ = the answer itself (a result counts when its title or snippet holds it), "@…" =
//   the primary source's site. From one real answer (ctPos, ctE, ctRel) the orders are rebuilt: g Google, e before both
//   terms, r = e + relLead, a = e + answerFirst; each "<labelled results in its top 3>.<place of the first>".
//   Read (task 89's follow-up): a term stays only with more wins than losses vs e; searches where a term changes the
//   result are posted whole (m89r1…) to become rows of test/replay.js.
const M89E = {
  "how long to boil eggs for a soft yolk": /\b(?:[5-7]|five|six|seven)\b[^.]{0,25}\bmin/i,
  "safe internal temperature for chicken thighs": /\b(?:165|74)\s*(?:°|º|degrees|f\b|c\b)/i,
  "boiling point of ethanol": /\b(?:78(?:\.\d+)?|173(?:\.\d+)?)\s*(?:°|º|degrees|c\b|f\b)/i,
  "half life of caffeine in the body": /\b(?:[2-6]|two|three|four|five|six)\b[^.]{0,20}\bhours/i,
  "how many bones does an adult human have": /\b206\b/,
  "how much does a gallon of water weigh": /\b8\.3\d*\b/,
  "speed of sound at sea level": /\b(?:34[0-5]|76[0-9]|1,?1[12]\d|1,?2[23]\d)\b/,
  "distance from earth to the moon in miles": /\b(?:23[89],?\d{3})\b/,
  "year the berlin wall came down": /\b1989\b/,
  "who painted girl with a pearl earring": /\bvermeer\b/i,
  "default port for postgresql": /\b5432\b/,
  "http status code for too many requests": /\b429\b/,
  "undo last git commit but keep changes": /reset\s+--soft/i,
  "bash check if file exists": /\[\s*-[ef]\s/,
  "kill process on port linux": /\b(?:lsof|fuser)\b/i,
  "remove ink stain from cotton shirt": /\b(?:alcohol|hairspray|sanitizer)\b/i,
  "substitute for buttermilk in pancakes": /\b(?:vinegar|lemon)\b/i,
  "cat drinking a lot of water cause": /\b(?:kidney|diabetes|hyperthyroid)/i,
  "car shakes when braking at high speed": /\brotors?\b/i,
  "yellow leaves on tomato plants bottom": /\b(?:nitrogen|blight|overwater)/i,
  "css flexbox guide": "@css-tricks.com|developer.mozilla.org",
  "rust ownership explained": "@doc.rust-lang.org",
  "docker compose healthcheck": "@docs.docker.com",
  "python asyncio gather": "@docs.python.org",
  "generate ssh key for github": "@docs.github.com",
  "renew us passport by mail": "@travel.state.gov",
  "irs extension to file taxes": "@irs.gov",
  "flight cancelled refund rights us": "@transportation.gov",
  "newborn vaccine schedule": "@cdc.gov",
  "sprained ankle treatment at home": "@mayoclinic.org|nhs.uk|clevelandclinic.org|aaos.org",
  "why is the sky blue": /\bscatter/i,
  "why do leaves change color in fall": /\bchlorophyll\b/i,
  "why is the ocean salty": /\b(?:rocks?|rivers?|runoff|erosion|weathering)\b/i,
  "why do onions make you cry": /\b(?:sulfur|sulphur|sulfenic|propanethial|gas|enzymes?)\b/i,
  "why is it called a baker's dozen": /\b(?:short|law|penalt|punish|fined|flogg)/i,
  "why is wall street called wall street": /\bdutch\b|\bwooden\b|\bpalisade/i,
  "why do cats knead": /\b(?:kitten|nursing|milk)/i,
  "why does bread rise": /\bcarbon dioxide\b|\bco2\b/i,
  "why is venus hotter than mercury": /\bgreenhouse\b|\bcarbon dioxide\b/i,
  "why do we have leap years": /\b365\.24\d*\b|\b365 ?(?:1\/4|¼)|quarter of a day|\b(?:5|five|6|six) hours/i,
  "why is bluetooth called bluetooth": /\bharald\b|\bking\b/i,
  "why did the titanic sink": /\bcompartments?\b|\brivets?\b|\biceberg\b/i,
};
const relOrders = (q, all) => {
  const own = all.filter((r) => r && typeof r.ctE === "number" && !r.visual).map((r, i) => ({ r, i })).sort((a, b) => a.r.ctE - b.r.ctE || a.i - b.i).map((x) => x.r);
  const cp = () => ({ results: own.map((r) => ({ ...r })) });
  const was = [RELD.n, RELD.moved, QAN.moved]; // rebuilding is not a search: the live counters stay as they were
  const r = cp(), a = cp();
  relLead(r, ""); answerFirst(a, q);
  [RELD.n, RELD.moved, QAN.moved] = was;
  return { g: engOrder(own, GOOGLE), e: own, r: r.results, a: a.results };
};
// one m89 search -> {s: its line, row: the results for a replay row when a term changed the outcome}; null = no
// reranker scores on this answer (late or off): asked once more
export const measRel = (q, j, want) => {
  const rs = Array.isArray(j.results) ? j.results : [];
  if (rs.filter((r) => r && typeof r.ctRel === "number" && typeof r.ctE === "number").length < 4) return null;
  const site = typeof want === "string" ? want.slice(1).split("|") : null;
  const hit = (r) => { if (!site) return want.test(`${stripT(r.title || "")} ${stripT(r.snippet || "")}`); const h = leadHost(r); return site.some((w) => h === w || h.endsWith(`.${w}`)); };
  const O = relOrders(q, rs), sc = {};
  for (const k in O) sc[k] = [O[k].slice(0, 3).filter(hit).length, O[k].findIndex(hit) + 1];
  // more labelled results in the top 3 wins; the same number: the higher first one
  const vs = (x, y) => (x[0] !== y[0] ? (x[0] > y[0] ? "w" : "l") : x[1] === y[1] ? "t" : x[1] < y[1] ? "w" : "l");
  const rv = vs(sc.r, sc.e), av = vs(sc.a, sc.e);
  const s = `${rv}${av} ${Object.keys(sc).map((k) => k + sc[k].join(".")).join(" ")}`;
  // <site>:<Google's place>:<e>:<ctRel>[*labelled][!states an answer], the first 10 before both terms
  const row = rv === "t" && av === "t" ? "" : O.e.slice(0, 10).map((r) => `${leadHost(r).slice(0, 28)}:${gPos(r) ?? "-"}:${r.ctE}:${typeof r.ctRel === "number" ? +r.ctRel.toFixed(4) : "-"}${hit(r) ? "*" : ""}${answers(q, stripT(r.title || ""), stripT(r.snippet || "")) ? "!" : ""}`).join(" ");
  return { s, row };
};
MEAS.m89 = { v: "v1", type: "web", e: M89E, q: Object.keys(M89E), f: measRel };
const measNew = (id) => ({ v: MEAS[id].v, n: 0, s: {} });
export const MEAS_R = Object.fromEntries(Object.keys(MEAS).map((k) => [k, measNew(k)]));
export const _measReset = () => { for (const k of Object.keys(MEAS)) MEAS_R[k] = measNew(k); };
const measPut = (j) => { if (j && typeof j === "object") for (const k of Object.keys(MEAS)) if (j[k] && j[k].v === MEAS[k].v) MEAS_R[k] = { ...measNew(k), ...j[k] }; };
const measSearch = async (q, type) => {
  const r = await fetch(`${selfUrl("/api/search")}?q=${encodeURIComponent(q)}${type === "web" ? "" : `&type=${type}`}`, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) return { status: r.status };
  return { status: 200, j: await r.json() };
};
export const measRun = async (search = measSearch) => {
  for (const id of Object.keys(MEAS)) {
    const M = MEAS[id], R = MEAS_R[id];
    while (R.n < M.q.length) {
      while (!prIdle()) await prSleep(15000);
      const q = M.q[R.n];
      probeMark(q);
      let got = null;
      try { got = await search(q, M.type); } catch (e) { PRB.err = `meas ${String((e && e.message) || e).slice(0, 70)}`; return; }
      if (!got || got.status !== 200 || !got.j) { PRB.err = `meas ${id}: search answered ${got ? got.status : 0}`; return; }
      if (M.f) {
        let x = M.f(q, got.j, M.e[q]);
        if (!x) { // the reranker's run is kept, so the same search again has its scores
          await prSleep(PROBE_GAP / 9);
          try { const g2 = await search(q, M.type); x = g2 && g2.j ? M.f(q, g2.j, M.e[q]) : null; } catch {}
        }
        R.s[q] = x ? x.s : "-"; if (x && x.row) R.rows = { ...(R.rows || {}), [q]: x.row };
      } else R.s[q] = measTypo(q, got.j, M.e[q]);
      R.n++; PRB.err = ""; PRB.at = Date.now();
      ctrSave();
      await prSleep(PROBE_GAP);
    }
  }
};
export const measStatus = (id) => {
  const R = MEAS_R[id];
  const v = Object.values(R.s); const gb = Object.fromEntries(Object.entries(R.s).filter(([, x]) => / b:/.test(x)).map(([q, x]) => [q.slice(0, 14), x.split(" b:")[1]]));
  return { v: R.v, n: R.n, ok: v.filter((x) => x.startsWith("ok")).length, g: v.filter((x) => !x.includes(" g:- ")).length, gb, ...R.s };
};
// m89 on the feed: the totals, the lines (short names, two halves), and each changed search as its own key (a feed value over ~1.8 KB is cut)
export const m89Status = () => {
  const R = MEAS_R.m89, L = Object.entries(R.s), N = (at, c) => L.filter(([, x]) => x[at] === c && x !== "-").length;
  const rows = Object.entries(R.rows || {}).slice(0, 16);
  return { m89: { v: R.v, st: R.n >= MEAS.m89.q.length ? "done" : "run", n: R.n, norel: L.filter(([, x]) => x === "-").length,
    rel: `${N(0, "w")}/${N(0, "l")}`, ans: `${N(1, "w")}/${N(1, "l")}` },
  ...Object.fromEntries([0, 1].map((k) => [k ? "m89b" : "m89a", Object.fromEntries(L.slice(k * 21, k * 21 + 21).map(([q, x]) => [q.slice(0, 18), x]))])),
  ...Object.fromEntries(rows.map(([q, x], i) => [`m89r${i + 1}`, `${q} | ${x}`])) };
};
let PRB_RUN = null;
export const probeKick = () => {
  if (PRB_RUN) return PRB_RUN;
  PRB_RUN = measRun().catch((e) => { PRB.err = String((e && e.message) || e).slice(0, 80); }).finally(() => { PRB_RUN = null; });
  return PRB_RUN;
};
// task 155: how far each unfinished measuring job is, small enough for the feed's first post: {id: [done, total, since, from]} =
// `from` were done at `since` (ms), when this process first saw it or after a restart of the job; ctl.py makes the done-by time
const PROG = {};
export const progStatus = (now = Date.now(), st = probeStatus()) => {
  const rows = st.m134.rows.filter((r) => r.st !== "failed"), out = {};
  const all = { m75: [MEAS_R.m75.n, MEAS.m75.q.length], m89: [MEAS_R.m89.n, MEAS.m89.q.length], m134: [rows.reduce((a, r) => a + r.n, 0), rows.length * LLP_N] };
  const sm = Object.values(st.m154.rows).map((x) => parseInt(x, 10)); // "a/b" = a of b texts
  all.m154 = ["done", "failed"].includes(st.m154.st) ? [0, 0] : [sm.reduce((a, x) => a + x, 0), Object.values(st.m154.rows).reduce((a, x) => a + Number(String(x).split("/")[1]), 0)];
  all.m162 = rdProg();
  for (const [k, [d, n]] of Object.entries(all)) {
    if (d >= n) { delete PROG[k]; continue; }
    if (!PROG[k] || d < PROG[k].d) PROG[k] = { at: now, from: d };
    PROG[k].d = d;
    out[k] = [d, n, PROG[k].at, PROG[k].from];
  }
  const say = l134Say(); if (Object.keys(say).length) out.say = say; // what each bigger model waits for (v393)
  return out;
};
export const probeStatus = () => ({ ...(PRB.at ? { at: new Date(PRB.at).toISOString() } : {}), ...(PRB.err ? { err: PRB.err } : {}), m75: measStatus("m75"), ...m89Status(), m134: l134Status(), m154: smStatus(), m162: rdStatus() });
