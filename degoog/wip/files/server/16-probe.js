// ----- server/16-probe.js: probe searches + saved counters, so data waits don't hang on Alex's own searching -----
// NEXT task 11 (v205, GATE.md v205). Why: tasks 1, 2 and 5 waited hours for counts (ladder n >= 30, blk.altP >= 20)
// that (a) lived in memory only, so every release's restart set them back to 0 (feed 2026-12-07: blk 0/0 at each new
// version, ~10 releases a day), and (b) grew only when Alex searched. So:
// 1. ctrSave/ctrLoad: the ladder and blocked-site counts (counts only, never a search or an address) are kept in
//    counters.json in the plugin folder and read back at start. Each group carries the version its meaning was last
//    changed in (CTR_TAGS); a different tag on disk = that group starts from 0 (a count with a new meaning).
// 2. Probe searches: a fixed public list (PROBE_Q: products, questions, names, how-tos; never anything Alex searched)
//    run through degoog's own /api/search, PROBE_BATCH at a time, from evalSchedule's existing wakes (2 min after a
//    start, then every 6 h: no new timer), PROBE_DAY a day at most. Each waits until degoog has been idle PROBE_IDLE
//    (no search, nothing being answered) and leaves PROBE_GAP after itself, so it can't slow Alex's searches.
//    A probe search is tagged (probeKind) while it runs and its slow parts finish: it never moves the last-search
//    time, is never recorded or personalized, stays out of typo/glance-speed numbers, and counts in its own buckets
//    (status `ladder.pr`, `blk.pr`), so probe numbers can be checked against real-search numbers (GATE v205 kill
//    signal: they disagree = real searches decide).
// 3. The installer's self-check searches (ctcheck.js, CT_SELF) are tagged "self": counted nowhere, never recorded
//    (before v205 they were ~16 of every release's blk panels, and recorded when Personalized was on).
// Status `probe`: ran (since start), today, day, i (place in the list), at (last probe), err (why probes stopped).
export const PROBE_Q = [
  "sony wh-1000xm5", "dyson v15 detect", "kindle paperwhite signature edition", "lodge cast iron skillet 12 inch",
  "anker 737 power bank", "logitech mx master 3s", "instant pot duo 7-in-1", "garmin forerunner 265",
  "bose quietcomfort ultra earbuds", "ninja af101 air fryer", "samsung t7 shield 2tb", "rode nt-usb mini",
  "how tall is mount kilimanjaro", "when did the berlin wall fall", "how many bones are in the human body",
  "who wrote pride and prejudice", "how long to boil an egg", "what causes the northern lights",
  "how far is the moon from earth", "population of canada", "what is a roth ira", "how does a heat pump work",
  "speed of sound in air", "marie curie", "kyoto", "python asyncio tutorial", "how to change a bike tire",
  "sourdough starter recipe", "jupiter", "tesla model 3 range", "git rebase vs merge", "how to remove a stripped screw",
  "great barrier reef", "beethoven symphony 9", "rust ownership explained", "canon eos r50", "breville barista express",
  "apple watch se battery life", "lego millennium falcon 75192", "philips hue starter kit", "nintendo switch oled specs",
  "how to unclog a drain", "what is inflation", "mitochondria function", "best time to visit iceland",
  "how to make cold brew coffee", "photosynthesis equation", "dewalt dcd791 drill",
  // v207 (task 14): site names and known items, so the ranking check (server/15-rk) has nav/item searches too
  "tailscale", "duolingo", "allrecipes", "the verge", "home depot", "patagonia", "warby parker", "proton mail",
  "the beatles", "radiohead", "the great gatsby", "mount everest", "photosynthesis", "black hole",
];
// the installer's self-check searches (files/ctcheck.js; test/probe.test.js checks each is still there)
export const CT_SELF = ["yamaha dbr10", "how to tie a noose", "how to pick a lock", "how many ways are there to skin a cat", "pittsburgh steelers schedule", "how to reset airpods", "python list comprehension", "kalimba", "how tall is the eiffel tower"];
const prNorm = (q) => String(q || "").trim().toLowerCase().replace(/\s+/g, " ");
const SELF_S = new Set(CT_SELF.map(prNorm)), PROBE_LIVE = new Map();
// v220: PROBE_DAY 0 = no probe searches. GATE v205's kill signal fired (probe vs real `blk.altP` 6/13 vs 5/33, 31
// points apart): real searches decide. Tagging, self-check handling and saved counters stay.
let PROBE_BATCH = 12, PROBE_DAY = 0, PROBE_IDLE = 120000, PROBE_GAP = 90000, PROBE_HOLD = 10 * 60000;
export const _probeSet = (o) => { ({ batch: PROBE_BATCH = PROBE_BATCH, day: PROBE_DAY = PROBE_DAY, idle: PROBE_IDLE = PROBE_IDLE, gap: PROBE_GAP = PROBE_GAP } = o || {}); }; // tests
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
const CTR_TAGS = { lad: "v195", pb: "v203", rk: "v211", rel: "v210", spd: "v217", fill: "v220", actw: "v223" }; // spd: change the tag to start the speed numbers afresh (a before/after)
const PRB = { ran: 0, today: 0, day: "", i: 0, at: 0, err: "" };
const ctrFile = () => `${DIR}/counters.json`;
export const ctrSnap = () => ({ tags: CTR_TAGS, lad: LAD, ladp: LADP, pb: PB, pbp: PBP, rk: RK, rkp: RKP, rel: REL, spd: SPDS, fill: FILL, actw: ACTW, probe: { i: PRB.i, day: PRB.day, today: PRB.today }, meas: MEAS_R });
const ctrPut = (into, from) => { if (from && typeof from === "object") for (const k in into) if (k in from && typeof from[k] === typeof into[k]) into[k] = Array.isArray(into[k]) ? from[k].slice(-100) : from[k]; };
export const ctrApply = (j) => {
  if (!j || typeof j !== "object") return;
  const t = j.tags || {};
  if (t.lad === CTR_TAGS.lad) { ctrPut(LAD, j.lad); ctrPut(LADP, j.ladp); }
  if (t.pb === CTR_TAGS.pb) { ctrPut(PB, j.pb); ctrPut(PBP, j.pbp); }
  if (t.rk === CTR_TAGS.rk || t.rk === "v207") { ctrPut(RK, j.rk); ctrPut(RKP, j.rkp); rkFix(t.rk); } // v211: v207 kept, nav reset
  if (t.rel === CTR_TAGS.rel) ctrPut(REL, j.rel);
  if (t.spd === CTR_TAGS.spd) ctrPut(SPDS, j.spd);
  if (t.fill === CTR_TAGS.fill) ctrPut(FILL, j.fill); // v220 (task 21): fields filled per kind
  if (t.actw === CTR_TAGS.actw) ctrPut(ACTW, j.actw); // task 24: next-word counts per card kind
  measPut(j.meas); // task 70
  if (j.probe) { PRB.i = Number(j.probe.i) || 0; PRB.day = String(j.probe.day || ""); PRB.today = Number(j.probe.today) || 0; }
};
let _ctrT = null, CTR_LOADED = false;
export const ctrWrite = () => { try { fs.writeFileSync(`${ctrFile()}.tmp`, JSON.stringify(ctrSnap())); fs.renameSync(`${ctrFile()}.tmp`, ctrFile()); } catch {} };
// at most one write per 5 s; nothing is written before the saved counts were read back (a restart would zero them)
export const ctrSave = () => { if (!CTR_LOADED || _ctrT) return; _ctrT = setTimeout(() => { _ctrT = null; ctrWrite(); }, 5000); if (_ctrT.unref) _ctrT.unref(); };
export const ctrLoad = () => { try { ctrApply(JSON.parse(fs.readFileSync(ctrFile(), "utf8"))); } catch {} CTR_LOADED = true; };

// ----- the probe runs -----
const prSleep = (ms) => new Promise((r) => { if (!ms) return r(); const t = setTimeout(r, ms); if (t.unref) t.unref(); });
const prIdle = () => !SEO_BUSY && Date.now() - LAST_SEARCH >= PROBE_IDLE;
const probeSearch = async (q) => {
  const r = await fetch(`http://127.0.0.1:${process.env.DEGOOG_PORT || 4444}/api/search?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(30000) });
  try { await r.arrayBuffer(); } catch {}
  return r.status;
};
export const probeRun = async (search = probeSearch) => {
  for (let k = 0; k < PROBE_BATCH; k++) {
    const day = new Date().toISOString().slice(0, 10);
    if (PRB.day !== day) { PRB.day = day; PRB.today = 0; }
    if (PRB.today >= PROBE_DAY) return;
    while (!prIdle()) await prSleep(15000);
    const q = PROBE_Q[PRB.i % PROBE_Q.length];
    PRB.i = (PRB.i + 1) % PROBE_Q.length;
    probeMark(q);
    let st = 0;
    try { st = await search(q); } catch (e) { st = 0; PRB.err = String((e && e.message) || e).slice(0, 80); }
    if (st === 401 || st === 403) { PRB.err = `search API answered ${st} (needs a key?): probes stopped`; ctrSave(); return; }
    if (st === 200) PRB.err = "";
    PRB.ran++; PRB.today++; PRB.at = Date.now();
    ctrSave();
    await prSleep(PROBE_GAP);
  }
};
// ----- measurement sets (NEXT task 70) -----
// Why: tasks 54 and 65 waited `when: manual` for a PC-side probe nobody would run, so their reports never resolved.
// Each set is a fixed public list run once per version (bump `v` to measure again, e.g. an after) through degoog's own
// /api/search on the probe wakes, idle-gated and tagged like the probes above (never recorded or personalized),
// progress saved in counters.json. Results on the status feed as `probe.m54` / `probe.m65`; the tasks wait on `.n`.
// m54: the three searches of task 54's reports; each keeps its top 8 as "host rel" (rel = reranker score, x100;
//   order = by score when scored, as the page ranks) so the lane judges song sway, app-store rows and game sites.
// m65: Images first screen (24, TH_WARM) scored by the image AI: off = below the page's own AI fold line (already
//   folded), weak = under a fifth of the page's median score (on screen, likely off-topic), nul = picture didn't load
//   (broken / low quality), lq = looks blurry or low quality, exp = looks explicit (zero-shot, MEAS_EXP), expOn = explicit
//   and not folded by the AI. Shares are per 100 first-screen images. Zero-shot prompts are a first cut: mx keeps the
//   highest explicit score so the line can be checked against a sample by eye.
export const MEAS = {
  m54: { v: "v1", type: "web", q: ["something", "zen password manager", "how to play blu ray movies"] },
  m65: { v: "v1", type: "images", q: [
    "golden retriever puppy", "eiffel tower at night", "red panda", "northern lights iceland", "vintage typewriter",
    "mountain cabin interior", "sushi platter", "monstera plant", "tokyo street", "sailboat sunset", "wooden desk setup",
    "hummingbird", "lighthouse", "latte art", "snow leopard", "mechanical keyboard", "japanese garden",
    "hot air balloons", "vintage car", "tulip field", "beach volleyball", "yoga pose", "massage", "bodybuilder",
    "swimsuit fashion", "tattoo designs", "cat meme", "abstract painting", "cherry blossom", "desert dunes",
    "bunk bed", "wedding dress"] },
};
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
export const MEAS_EXP = 0.05, MEAS_LQ = 0.1;
const MEAS_Z = { exp: "explicit nude pornographic image", lq: "blurry pixelated low quality image" };
const measNew = (id) => (id === "m54" || id === "m75" ? { v: MEAS[id].v, n: 0, s: {} } : { v: MEAS[id].v, n: 0, img: 0, nul: 0, off: 0, weak: 0, lq: 0, exp: 0, expOn: 0, mx: 0 });
export const MEAS_R = Object.fromEntries(Object.keys(MEAS).map((k) => [k, measNew(k)]));
export const _measReset = () => { for (const k of Object.keys(MEAS)) MEAS_R[k] = measNew(k); };
const measPut = (j) => { if (j && typeof j === "object") for (const k of Object.keys(MEAS)) if (j[k] && j[k].v === MEAS[k].v) MEAS_R[k] = { ...measNew(k), ...j[k] }; };
const measHost = (u) => { try { return new URL(u).hostname.replace(/^(www|m)\./, "").toLowerCase(); } catch { return ""; } };
const measSearch = async (q, type) => {
  const r = await fetch(`http://127.0.0.1:${process.env.DEGOOG_PORT || 4444}/api/search?q=${encodeURIComponent(q)}${type === "web" ? "" : `&type=${type}`}`, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) return { status: r.status };
  return { status: 200, j: await r.json() };
};
const measScore = (q, urls) => vis("/score", { q, urls, budget: 4 }, 9000).then((j) => (j && Array.isArray(j.p) ? j.p : null));
// one web search -> "host rel|host rel|..." (top 8)
export const measTop = (rs) => {
  const xs = (Array.isArray(rs) ? rs : []).map((r, i) => ({ h: measHost(r && r.url), s: typeof (r && r.ctRel) === "number" ? r.ctRel : null, i }));
  if (xs.some((x) => x.s !== null)) xs.sort((a, b) => (b.s ?? -1) - (a.s ?? -1) || a.i - b.i);
  return xs.slice(0, 8).map((x) => (x.s === null ? x.h : `${x.h} ${Math.round(x.s * 100)}`)).join("|");
};
// one Images search's first screen: p = AI score per picture vs the search, e/l = vs the explicit / low-quality prompts
export const measImg = (p, e, l) => {
  const v = p.filter((x) => typeof x === "number").sort((a, b) => a - b), med = v.length ? v[Math.floor(v.length / 2)] : 0;
  const low = v.length >= 6 ? Math.min(0.02, med * 0.05) : -1; // the page's fold line (page/03-images.js visThr)
  const o = { img: p.length, nul: 0, off: 0, weak: 0, lq: 0, exp: 0, expOn: 0, mx: 0 };
  p.forEach((x, i) => {
    if (typeof x !== "number") { o.nul++; return; }
    const folded = x < low;
    if (folded) o.off++; else if (x < med * 0.2) o.weak++;
    if ((l && l[i]) > MEAS_LQ) o.lq++;
    const ex = (e && e[i]) || 0;
    if (ex > o.mx) o.mx = ex;
    if (ex > MEAS_EXP) { o.exp++; if (!folded) o.expOn++; }
  });
  return o;
};
export const measRun = async (search = measSearch, score = measScore) => {
  for (const id of Object.keys(MEAS)) {
    const M = MEAS[id], R = MEAS_R[id];
    while (R.n < M.q.length) {
      while (!prIdle()) await prSleep(15000);
      const q = M.q[R.n];
      probeMark(q);
      let got = null;
      try { got = await search(q, M.type); } catch (e) { PRB.err = `meas ${String((e && e.message) || e).slice(0, 70)}`; return; }
      if (!got || got.status !== 200 || !got.j) { PRB.err = `meas ${id}: search answered ${got ? got.status : 0}`; return; }
      const rs = Array.isArray(got.j.results) ? got.j.results : [];
      if (id === "m54") R.s[q] = measTop(rs);
      else if (id === "m75") R.s[q] = measTypo(q, got.j, M.e[q]);
      else {
        const urls = rs.slice(0, TH_WARM).map((r) => thInner(r && r.thumbnail) || String((r && r.url) || "")).filter(Boolean);
        if (urls.length) {
          const p = await score(meanQual(q, "images", 1), urls);
          if (!p) { PRB.err = `meas ${id}: image AI not answering`; return; }
          const [e, l] = await Promise.all([score(MEAS_Z.exp, urls), score(MEAS_Z.lq, urls)]);
          const o = measImg(p, e, l);
          for (const k of ["img", "nul", "off", "weak", "lq", "exp", "expOn"]) R[k] += o[k];
          R.mx = Math.max(R.mx, Math.round(o.mx * 1000) / 1000);
        }
      }
      R.n++; PRB.err = "";
      ctrSave();
      await prSleep(PROBE_GAP);
    }
  }
};
export const measStatus = (id) => {
  const R = MEAS_R[id];
  if (id === "m54") return { v: R.v, n: R.n, ...R.s };
  if (id === "m75") { const v = Object.values(R.s); const gb = Object.fromEntries(Object.entries(R.s).filter(([, x]) => / b:/.test(x)).map(([q, x]) => [q.slice(0, 14), x.split(" b:")[1]])); return { v: R.v, n: R.n, ok: v.filter((x) => x.startsWith("ok")).length, g: v.filter((x) => !x.includes(" g:- ")).length, gb, ...R.s }; }
  const sh = (k) => (R.img ? Math.round((R[k] / R.img) * 1000) / 10 : 0);
  return { v: R.v, n: R.n, img: R.img, ...(R.img ? { pct: `off ${sh("off")} weak ${sh("weak")} nul ${sh("nul")} lq ${sh("lq")} exp ${sh("exp")} expOn ${sh("expOn")}` } : {}), mx: R.mx };
};
let PRB_RUN = null;
export const probeKick = () => {
  if (PRB_RUN) return PRB_RUN;
  PRB_RUN = measRun().then(() => probeRun()).catch((e) => { PRB.err = String((e && e.message) || e).slice(0, 80); }).finally(() => { PRB_RUN = null; });
  return PRB_RUN;
};
export const probeStatus = () => ({ ran: PRB.ran, today: PRB.today, day: PRB.day, i: PRB.i, ...(PRB.at ? { at: new Date(PRB.at).toISOString() } : {}), ...(PRB.err ? { err: PRB.err } : {}), m54: measStatus("m54"), m65: measStatus("m65"), m75: measStatus("m75"), m95: llpStatus() });
