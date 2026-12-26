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
const CTR_TAGS = { pb: "v203", rk: "v211", spd: "v217", fill: "v220" }; // spd: change the tag to start the speed numbers afresh (a before/after)
const PRB = { at: 0, err: "" };
const ctrFile = () => `${DIR}/counters.json`;
export const ctrSnap = () => ({ tags: CTR_TAGS, pb: PB, pbp: PBP, rk: RK, rkp: RKP, sc: RKSC, spd: SPDS, fill: FILL, meas: MEAS_R, cx: cxSnap(), pc: pcSnap(), eng: engSnap() });
const ctrPut = (into, from) => { if (from && typeof from === "object") for (const k in into) if (k in from && typeof from[k] === typeof into[k]) into[k] = Array.isArray(into[k]) ? from[k].slice(-100) : from[k]; };
export const ctrApply = (j) => {
  if (!j || typeof j !== "object") return;
  const t = j.tags || {};
  if (t.pb === CTR_TAGS.pb) { ctrPut(PB, j.pb); ctrPut(PBP, j.pbp); }
  if (t.rk === CTR_TAGS.rk || t.rk === "v207") { ctrPut(RK, j.rk); ctrPut(RKP, j.rkp); rkFix(t.rk); } // v211: v207 kept, nav reset
  ctrPut(RKSC, j.sc); // task 248
  if (t.spd === CTR_TAGS.spd) ctrPut(SPDS, j.spd);
  if (t.fill === CTR_TAGS.fill) ctrPut(FILL, j.fill); // v220 (task 21): fields filled per kind
  measPut(j.meas); // task 70
  cxPut(j.cx); // task 170: the card exam
  pcPut(j.pc); // task 175: the picture probe
  engPut(j.eng); // task 250: engine health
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
MEAS.m75 = { v: "v3", type: "web", e: {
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
// task 193: the code a measurement's rule is made of; a saved result made by other code (hash `h` differs) is measured again.
// The plugin version it ran on (`ver`, a number) and when (`at`) go on its status line.
MEAS.m75.rule = () => [gspBacked, meantDocs, meantCommon, MW, norm, isFunc, meantSwap, meantFrom, readMeant, meantAll, unseenRead, usedBy, numAsTyped, bingFix, slipFix]; // task 251: the whole path a search takes
export const measHash = (id) => createHash("sha256").update((MEAS[id].rule ? MEAS[id].rule() : []).map((f) => String(f)).join(String.fromCharCode(0))).digest("hex").slice(0, 16);
const measNew = (id) => ({ v: MEAS[id].v, h: measHash(id), n: 0, s: {} });
export const MEAS_R = Object.fromEntries(Object.keys(MEAS).map((k) => [k, measNew(k)]));
export const _measReset = () => { for (const k of Object.keys(MEAS)) MEAS_R[k] = measNew(k); };
const measPut = (j) => { if (j && typeof j === "object") for (const k of Object.keys(MEAS)) if (j[k] && j[k].v === MEAS[k].v && j[k].h === measHash(k)) MEAS_R[k] = { ...measNew(k), ...j[k] }; };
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
      R.s[q] = measTypo(q, got.j, M.e[q]);
      R.n++; R.ver = pluginVer(); R.at = new Date().toISOString(); PRB.err = ""; PRB.at = Date.now();
      ctrSave();
      await prSleep(PROBE_GAP);
    }
  }
};
export const measStatus = (id) => {
  const R = MEAS_R[id];
  const v = Object.values(R.s); const gb = Object.fromEntries(Object.entries(R.s).filter(([, x]) => / b:/.test(x)).map(([q, x]) => [q.slice(0, 14), x.split(" b:")[1]]));
  return { v: R.v, gb, ...(R.ver !== undefined ? { ver: R.ver, at: R.at } : {}), n: R.n, ok: v.filter((x) => x.startsWith("ok")).length, g: v.filter((x) => !x.includes(" g:- ")).length, ...R.s };
};
let PRB_RUN = null;
export const probeKick = () => {
  if (PRB_RUN) return PRB_RUN;
  PRB_RUN = measRun().then(() => mnKick()).then(() => cxRun()).then(() => exKick()).then(() => pcRun()).then(() => esKick()).catch((e) => { PRB.err = String((e && e.message) || e).slice(0, 80); }).finally(() => { PRB_RUN = null; });
  return PRB_RUN;
};
// task 155: how far each unfinished measuring job is, small enough for the feed's first post: {id: [done, total, since, from]} =
// `from` were done at `since` (ms), when this process first saw it or after a restart of the job; the dg chat's status makes the done-by time
const PROG = {};
export const progStatus = (now = Date.now(), st = probeStatus()) => {
  const out = {};
  const all = { m75: [MEAS_R.m75.n, MEAS.m75.q.length] };
  const sm = Object.values(st.m154.rows).map((x) => parseInt(x, 10)); // "a/b" = a of b texts
  all.m154 = ["done", "failed"].includes(st.m154.st) ? [0, 0] : [sm.reduce((a, x) => a + x, 0), Object.values(st.m154.rows).reduce((a, x) => a + Number(String(x).split("/")[1]), 0)];
  all.m162 = rdProg();
  all.m158 = mnProg();
  all.m165 = cxProg();
  all.m174 = exProg();
  all.m175 = pcProg();
  all.m179 = esProg();
  for (const [k, [d, n]] of Object.entries(all)) {
    if (d >= n) { delete PROG[k]; continue; }
    if (!PROG[k] || d < PROG[k].d) PROG[k] = { at: now, from: d };
    PROG[k].d = d;
    out[k] = [d, n, PROG[k].at, PROG[k].from];
  }
  return out;
};
export const probeStatus = () => ({ ...(PRB.at ? { at: new Date(PRB.at).toISOString() } : {}), ...(PRB.err ? { err: PRB.err } : {}), m75: measStatus("m75"), m154: smStatus(), m162: rdStatus(), m158: mnStatus(), m165: cxStatus(), m174: exStatus(), m175: pcStatus(), m178: egStatus(), m179: esStatus() });
