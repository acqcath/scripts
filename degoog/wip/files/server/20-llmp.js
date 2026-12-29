// ----- server/20-llmp.js: real box prompts kept, and the box check's count on an answer -----
// Task 95's probe (the 4B on llama.cpp vs HF) lived here and was retired in v393 (task 162): Alex dropped the
// small model. Its file llm-probe-1.json stays: rec = 20 real box prompts ({q, results, size}: what aiwMsgs builds the
// messages from), hf = the 4B's own measured row on them.
const LLP_V = 1, LLP_N = 20;
const LLP = { rec: [], hf: [] };
let LLP_LOADED = "";
const llpBase = () => `${DIR}/llm-probe-${LLP_V}`;
const llpLoad = () => {
  if (LLP_LOADED === DIR) return;
  LLP_LOADED = DIR;
  Object.assign(LLP, { rec: [], hf: [] });
  try { const j = JSON.parse(fs.readFileSync(`${llpBase()}.json`, "utf8")); for (const k of Object.keys(LLP)) if (k in j && typeof j[k] === typeof LLP[k]) LLP[k] = j[k]; } catch {}
};
const llpSave = () => { try { fs.writeFileSync(`${llpBase()}.json.tmp`, JSON.stringify(LLP)); fs.renameSync(`${llpBase()}.json.tmp`, `${llpBase()}.json`); } catch {} };
// a finished real box answer -> its prompt kept (until 20)
export const llpRec = (job) => {
  llpLoad();
  if (LLP.rec.length >= LLP_N || !job || job.f || !job.q || !(job.rs && job.rs.length)) return;
  const k = String(job.q).toLowerCase();
  if (LLP.rec.some((r) => r.q.toLowerCase() === k)) return;
  LLP.rec.push({ q: job.q, rs: job.rs.map((r) => ({ t: r.t, s: r.s, u: r.u })), size: job.size });
  llpSave();
};
// sentences of an answer and how many the box's check would drop (the same aiwFeed the box uses)
export const llpCheck = (r, text) => {
  const job = { raw: String(text || ""), pos: 0, shown: "", kept: 0, drop: 0, hay: aiwHay(r.q, r.rs), mine: false, t0: Date.now(), first: 0 };
  aiwFeed(job, true);
  return { s: job.kept + job.drop, d: job.drop, w: job.shown.split(/\s+/).filter(Boolean).length };
};
