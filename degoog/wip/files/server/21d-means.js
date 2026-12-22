// ----- server/21d-means.js: task 158's measurement: which meaning is each real result about? (GATE.md v409) -----
// Why: "each pill shows only its own, the rest in an Other pill" needs a margin measured on real results with the PC's
// own embed model; no cloud chat can reach either. Fixed public names, never Alex's. Each is asked through the PC's own
// /api/search, tagged like the m75 probe (never recorded or personalized): Images and Videos first (before Web's shares
// add the default meaning's words, meanQual), then Web pages 1 and 2. While it is asked nothing is dropped
// (mnWatch), what today's filter WOULD drop is noted instead: the proof whether it ever fires.
// Kept in mean-probe.json per name: alts (the meanings), rs (each result: tab, title, snippet, address, x = 1 when today's
// filter drops it), a / b = cosine x 1000 of each result to every meaning, the bare name, and MN_KIND under the name
// ("Mercury: a company": what a result of no listed meaning is closest to), with today's instruction / with MN_TASK.
// Feed: probe.m158 = {v, st, n, docs, drop, ms}; the texts go gzipped in parts on -stats (mnPost), read with
// `python3 samples.py --means [name]` in degoog/wip.
const MN_V = 1, MN_TRIES = 3, MN_KEEP = 3 * 86400e3, MN_PART = 3200;
export const MN_Q = ["mercury", "hello", "something", "python", "jaguar", "phoenix", "saturn", "oasis", "delta", "mustang", "titan", "nirvana"];
const MN_TABS = [["images", 6], ["videos", 6], ["web", 12], ["web&page=2", 8]];
export const MN_KIND = ["a company or product brand", "a website, app or software", "a song, album or band", "a film, show, book or game", "a sports team", "a person", "a shop, restaurant or local business", "a school or organization", "a page listing everything with this name"];
const MN_TASK = "Identify which thing with this name the text is about";
const mnNew = () => ({ v: MN_V, sets: {}, tries: {}, err: "", end: 0, at: 0 });
let MN = mnNew(), MN_DIR = "", MN_OPT = {}, MN_SEE = null, MN_RUN = null, MN_POSTING = false;
export const _mnSet = (o) => { MN_OPT = o || {}; MN_DIR = ""; }; // tests: q, search, embed, gap
const mnFile = () => `${DIR}/mean-probe.json`;
const mnLoad = () => {
  if (MN_DIR === DIR) return;
  MN_DIR = DIR; MN = mnNew();
  try { const j = JSON.parse(fs.readFileSync(mnFile(), "utf8")); if (j.v === MN_V) MN = { ...MN, ...j }; } catch {}
};
const mnSave = () => { try { fs.writeFileSync(`${mnFile()}.tmp`, JSON.stringify(MN)); fs.renameSync(`${mnFile()}.tmp`, mnFile()); } catch {} };
const mnQs = () => MN_OPT.q || MN_Q;
const mnLeft = () => mnQs().filter((q) => !MN.sets[q] && (MN.tries[q] || 0) < MN_TRIES);
// server/11 meanDrop asks: is this the measurement's own search? Then note what would go and let everything through.
export const mnWatch = (q, gone) => {
  if (!MN_SEE || MN_SEE.q !== q) return false;
  for (const r of gone || []) MN_SEE.gone.add(r.url);
  return true;
};
const mnEmbed = async (texts, task) => {
  const out = [];
  for (let i = 0; i < texts.length; i += 64) {
    const j = await vis("/embed", { q: texts.slice(i, i + 64), ...(task ? { task } : {}) }, 30000);
    if (!j || !Array.isArray(j.v) || j.v.some((x) => typeof x !== "string")) throw new Error("no vectors");
    out.push(...j.v.map(f16));
  }
  return out;
};
const mnOne = async (q) => {
  const rs = [];
  MN_SEE = { q, gone: new Set() };
  try {
    for (const [tab, n] of MN_TABS) {
      while (!prIdle()) await prSleep(15000);
      probeMark(q);
      const got = await (MN_OPT.search || measSearch)(q, tab), l = got && got.status === 200 && got.j && got.j.results;
      if (!Array.isArray(l)) throw new Error(`${tab} answered ${got ? got.status : 0}`);
      for (const r of l.slice(0, n)) rs.push({ k: tab.replace("&page=", ""), t: stripT(r.title).slice(0, 110), s: stripT(r.snippet).slice(0, 150), u: String(r.url || "") });
      await prSleep(MN_OPT.gap ?? PROBE_GAP);
    }
    for (const r of rs) if (MN_SEE.gone.has(r.u)) r.x = 1;
  } finally { MN_SEE = null; }
  const kp = await kpFor(q);
  if (!kp || !Array.isArray(kp.alts) || kp.alts.length < 2) throw new Error("no meanings");
  if (!rs.length) throw new Error("no results");
  const name = kp.alts[0].label, ref = [...meanTexts(kp, kp.alts), name, ...MN_KIND.map((k) => `${name}: ${k}`)], docs = rs.map((r) => `${r.t}. ${r.s}`);
  const sims = async (task) => { const v = await (MN_OPT.embed || mnEmbed)([...ref, ...docs], task), m = v.slice(0, ref.length); return v.slice(ref.length).map((d) => m.map((x) => Math.round(dot(d, x) * 1000))); };
  const t0 = Date.now(), a = await sims(""), ms = Date.now() - t0;
  MN.sets[q] = { alts: kp.alts.map((x) => [x.id, x.desc, x.wiki, chipText(x)]), rs: rs.map((r) => ({ ...r, u: r.u.replace(/^https?:\/\/(?:www\.)?/, "").slice(0, 60) })), a, b: await sims(MN_TASK), ms };
};
const mnGo = async () => {
  mnLoad(); MN.err = "";
  for (const q of mnLeft()) {
    try { await mnOne(q); } catch (e) { MN.tries[q] = (MN.tries[q] || 0) + 1; MN.err = `${q}: ${String((e && e.message) || e).slice(0, 80)}`; }
    if (!mnLeft().length) MN.end = Date.now();
    mnSave();
  }
  await mnPost();
};
// rides the eval's wakes after m75 (16-probe probeKick); a name that failed is asked again at the next wake
export const mnKick = () => (MN_RUN ||= mnGo().catch((e) => { MN.err = String((e && e.message) || e).slice(0, 80); }).finally(() => { MN_RUN = null; }));
// done = every name answered or given up on AND the texts are out, so a lane started by it finds them
const mnState = () => { const n = Object.keys(MN.sets).length; return mnLeft().length ? (n ? "run" : "wait") : !n ? "failed" : MN.at ? "done" : "post"; };
export const mnStatus = () => {
  mnLoad();
  const s = Object.values(MN.sets);
  return { v: MN_V, st: mnState(), n: `${s.length}/${mnQs().length}`, docs: s.reduce((a, x) => a + x.rs.length, 0), drop: s.reduce((a, x) => a + x.rs.filter((r) => r.x).length, 0), ...(s.length ? { ms: median(s.map((x) => x.ms)) } : {}), ...(MN.err ? { err: MN.err } : {}) };
};
export const mnProg = () => { mnLoad(); return ["done", "failed"].includes(mnState()) ? [0, 0] : [mnQs().length - mnLeft().length, mnQs().length]; };
export const mnParts = (now = Date.now()) => {
  const z = Buffer.from(Bun.gzipSync(Buffer.from(JSON.stringify({ v: MN_V, at: new Date(now).toISOString(), kinds: MN_KIND, sets: MN.sets })), { level: 9 })).toString("base64"), of = Math.ceil(z.length / MN_PART);
  return Array.from({ length: of }, (_, i) => JSON.stringify({ mn: now, i: i + 1, of, z: z.slice(i * MN_PART, (i + 1) * MN_PART) }));
};
// once complete, then again every 11 h for 3 days (ntfy keeps 12 h), inside the feed's own budget like smPost
export const mnPost = async (now = Date.now(), send = (p) => ntfy(`${STATUS_TOPIC}-stats`, p), real = statusReal) => {
  mnLoad();
  if (MN_POSTING || !real() || !["post", "done"].includes(mnState()) || (MN.at && (now - MN.at < 11 * 3600e3 || now - MN.end > MN_KEEP))) return 0;
  const ps = mnParts(now);
  if ((NTFY.hit && now - NTFY.hit < QUIET_429) || ntfyUsed(now) + ps.length > FEED_DAY) return 0;
  MN_POSTING = true;
  try { for (const p of ps) { await send(p); await prSleep(MN_OPT.gap ?? 1000); } MN.at = now; mnSave(); return ps.length; }
  catch (e) { MN.err = `post: ${String((e && e.message) || e).slice(0, 80)}`; return 0; } finally { MN_POSTING = false; }
};
{ const iv = setInterval(() => { mnPost().catch(() => {}); }, 30 * 60000); if (iv.unref) iv.unref(); }
