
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
export const seedRnd = (key) => { // mulberry32 on the key's hash: uniforms in [0, 1)
  let a = fnv(key);
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
const TRANSIENT = /^(timeout|network|parse_error)$/;
export const HEDGE = { n: 0, hedged: 0, retried: 0, saved: 0 };
const runOk = (r) => !!(r && r.timing && (r.timing.status == null || r.timing.status === "ok"));
const transient = (r) => !!(r && r.timing && TRANSIENT.test(String(r.timing.status || "")));
// run(fresh) -> the engine's run (fresh = skip the cache read); tP -> the engine's timeout in ms (or null).
// Never waits past what the first try alone would: when the first try ends badly the second is only waited for up to
// the engine's own timeout; a second try still running later still fills degoog's cache for the next load.
const sleep = (ms) => new Promise((res) => { const t = setTimeout(() => res(undefined), Math.max(0, ms)); if (t.unref) t.unref(); });
export const hedge = async (run, tP, frac = 0.6) => {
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
    let done = false;
    a.then((r) => { if (!done) { done = true; res(r); } }); // the first try's answer, good or bad, ends the wait
    b.then((r) => { if (!done && runOk(r)) { done = true; HEDGE.saved++; res(r); } });
  });
};
globalThis.__ctHedge = hedge;
export const hedgeStatus = () => (HEDGE.n ? `${HEDGE.hedged}+${HEDGE.retried}/${HEDGE.n} saved ${HEDGE.saved}` : "");
// Late side parts (task 69 slice 9 probe, PRINCIPLES 12): the reranker (rankWait), widen's asks (WIDE_MS) and video
// channels (CH_WAIT_MS) are each waited for a bounded time; one that finishes after its wait is in the next load
// (cached), so that first load and its reload differ. Counted per kind: [late, asked]: the feed's `late` says how
// often each happens on real searches, which decides whether its page-ask route (late part fills reserved space) is
// worth building. Counts only, never a search's words.
export const LATE = { rank: [0, 0], widen: [0, 0], ch: [0, 0] };
export const lateAsk = (k) => { LATE[k][1]++; };
export const lateHit = (k) => { LATE[k][0]++; };
export const lateStatus = () => Object.entries(LATE).filter(([, v]) => v[1]).map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(" ");
