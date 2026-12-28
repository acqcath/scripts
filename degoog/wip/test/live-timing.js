// task 308.1: the live-run tool (runner/scratch308/run.mjs) times a follow-up's first word per build.
// Each build has its own counter of the search wait; the first word only loses the wait that had
// passed when it appeared (a later wait, or the other build's, never counts).
export const makeWaits = () => ({ S: 0, M: 0 });
export const waitingTool = (W, k, search, idle) => async (q, ms) => { const rs = await search(q, ms); W[k] += await idle(); return rs; };
export const timedFollowUp = async (X, b, W, k, now = Date.now) => {
  const t0 = now(); let first = 0, w0 = 0;
  const mark = (p) => { if (p.t && !first) { first = now() - t0; w0 = W[k]; } };
  let p = await X.aiwPoll({ ...b, n: 0 }); mark(p);
  while (!p.d) { p = await X.aiwPoll({ ...b, n: p.t.length }); mark(p); }
  return { p, first: first ? first - w0 : 0 };
};
