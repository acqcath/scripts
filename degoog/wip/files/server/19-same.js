
// ===== Sameness (task 69, Alex 2026-12-10): same input -> same page, by function, never a frozen page =====
// What the engines return over time is the only allowed change. Two sources of OUR variation are removed here:
// - per-load randomness: every coin degoog flips (interleaving, layout trials) comes from seedRnd(key), a fixed
//   sequence per key (the search words, plus the stored profile's counts where they matter), never Math.random;
// - which engine answered in time: degoog's search asks each engine through hedge() (install patch in inline.js,
//   "engine hedge"): a slow engine's second try starts IN PARALLEL at 60% of its timeout (never after it, so no
//   added wait), a quick transient failure (timeout / network / parse error) is retried once at once, and the first
//   good answer wins. Transient failures are no longer kept in degoog's engine cache (2 min of pages missing that
//   engine); a block, captcha or rate limit still is (asking again would only hurt).
const fnv = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const seedRnd = (key) => mulberry(fnv(key)); // uniforms in [0, 1) seeded by the key's hash
// task r20261231: parse_error is not transient: the same page comes back at once (Startpage's captcha-block page for the
// home address reads as "a page without parseable results"; its quick retry doubled every refused ask)
const TRANSIENT = /^(timeout|network)$/;
// Task r20261231 (PC 2026-12-31: Startpage 914 refused asks in one hour, 4 per search; Brave/Google/Reddit/Marginalia/Yandex
// refused every ask for days): an engine that refuses (block, captcha, rate limit, interstitial, a page we can't read) rests:
// it is not asked again until its rest has passed (10 min, doubled for each refusal right after a rest, at most 6 h; one
// answer ends it). A resting engine's run is its last refusal again, at 0 ms, never sent. Kept in rest.json (installs restart
// the plugin often), per engine id (Startpage's Images still answer while its Web rests).
const REFUSED = /^(blocked|captcha|rate_limited|interstitial|parse_error|forbidden)$/;
export const REST_MS = 10 * 60000, REST_MAX = 6 * 3600000;
let REST = null;
const restFile = () => `${DIR}/rest.json`;
const restAll = () => { if (!REST) { try { REST = JSON.parse(fs.readFileSync(restFile(), "utf8")) || {}; } catch { REST = {}; } } return REST; };
const restSave = () => { try { fs.writeFileSync(restFile(), JSON.stringify(restAll())); } catch {} };
export const _restReset = (reread = false) => { REST = reread ? null : {}; if (!reread) restSave(); }; // tests (reread = a restart)
// -> the refusal to return instead of asking (null = ask)
const restNow = (id, now = Date.now()) => { const e = id && restAll()[id]; return e && now < e.until ? e : null; };
const restNote = (id, r, now = Date.now()) => {
  if (!id || !r || !r.timing) return;
  const R = restAll(), e = R[id], st = String(r.timing.status || "");
  if (runOk(r)) { if (e) { delete R[id]; restSave(); } return; }
  if (!REFUSED.test(st)) return;
  const n = e ? e.n + 1 : 1, ms = Math.min(REST_MAX, REST_MS * 2 ** (n - 1));
  R[id] = { n, until: now + ms, status: st, why: String(r.timing.errorReason || st).slice(0, 120), at: now, name: String(r.timing.name || ""), skip: 0 };
  restSave();
};
export const restStatus = () => Object.fromEntries(Object.entries(restAll()).filter(([, e]) => Date.now() < e.until).map(([id, e]) => [e.name || id, { until: new Date(e.until).toISOString(), status: e.status, n: e.n, skip: e.skip }]));
// Counters live in SPDS.hedge (saved with the speed counters, task 93): kept in memory only they restarted at 0 on every
// install (a release every ~10 min), so task 93's "re-read at n >= 150" could never be reached. n counts every engine
// ask (installer self-check ones included: they time the same engines).
const hedgeC = () => { const o = SPDS.hedge && typeof SPDS.hedge === "object" ? SPDS.hedge : (SPDS.hedge = {}); for (const k of ["n", "hedged", "retried", "saved"]) if (typeof o[k] !== "number") o[k] = 0; return o; };
const runOk = (r) => !!(r && r.timing && (r.timing.status == null || r.timing.status === "ok"));
const transient = (r) => !!(r && r.timing && TRANSIENT.test(String(r.timing.status || "")));
// run(fresh) -> the engine's run (fresh = skip the cache read); tP -> the engine's timeout in ms (or null).
// Never waits past what the first try alone would: when the first try ends badly the second is only waited for up to
// the engine's own timeout; a second try still running later still fills degoog's cache for the next load.
const sleep = (ms) => new Promise((res) => { const t = setTimeout(() => res(undefined), Math.max(0, ms)); if (t.unref) t.unref(); });
export const hedge = async (run, tP, frac = 0.6, id = "") => {
  const rest = restNow(id);
  if (rest) { rest.skip = (rest.skip || 0) + 1; return { results: [], timing: { name: rest.name, id, time: 0, resultCount: 0, status: rest.status, errorReason: `resting until ${new Date(rest.until).toISOString().slice(11, 16)} UTC after: ${rest.why}` } }; }
  const r = await hedge0(run, tP, frac);
  restNote(id, r);
  return r;
};
const hedge0 = async (run, tP, frac) => {
  const HEDGE = hedgeC();
  HEDGE.n++;
  const t0 = Date.now();
  const a = Promise.resolve().then(() => run(false)).then((r) => r, () => null);
  const ms = Number(await Promise.resolve(tP).catch(() => null)) || 0;
  const first = await Promise.race([a.then((r) => ({ r })), ms > 0 ? sleep(frac * ms) : new Promise(() => {})]);
  if (first) { // answered before the hedge point
    if (runOk(first.r) || (first.r && !transient(first.r)) || !(ms > 0)) return first.r;
    HEDGE.retried++;
    const b = await Promise.race([Promise.resolve().then(() => run(true)).then((r) => r, () => null), sleep(ms - (Date.now() - t0))]);
    if (runOk(b)) { HEDGE.saved++; return b; }
    return first.r;
  }
  HEDGE.hedged++; // still out at 60%: a second try in parallel, the first good answer wins
  const b = Promise.resolve().then(() => run(true)).then((r) => r, () => null);
  return new Promise((res) => {
    // The first good answer wins. The first try's real failure (block, captcha) ends the wait; its transient failure
    // waits for the second try up to the engine's own timeout (audit SB19), then the first try's failure is the answer.
    let done = false, aR, aIn = false, bIn = false;
    const end = (r) => { if (!done) { done = true; res(r); } };
    a.then((r) => { aR = r; aIn = true; if (runOk(r) || !transient(r)) end(r); else if (bIn) end(r); else sleep(ms - (Date.now() - t0)).then(() => end(r)); });
    b.then((r) => { bIn = true; if (runOk(r)) { if (!done) HEDGE.saved++; end(r); } else if (aIn) end(aR); });
  });
};
globalThis.__ctHedge = hedge;
export const hedgeStatus = () => { const h = hedgeC(); return h.n ? `${h.hedged}+${h.retried}/${h.n} saved ${h.saved}` : ""; };
