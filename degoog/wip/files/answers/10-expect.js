// ----- answers/10-expect.js: right expectations before anything loads (task 76) -----
// ===== Right expectations before anything loads (task 76) =====
// The skeleton drawn before the engines answer predicts the page from the search's words alone, locally and
// deterministically: predClass puts the search in a word-shape class; this device keeps the last PRED_N finals per
// tab|phone/PC|class (page/07 predLog: meanings row 0/1, the first result's offset in px); predPick says a piece only
// when PRED_RATE of them agree (and PRED_MIN are in), else null = a neutral slot, never a wrong shape.
// Nothing about the search leaves the device for this: the feed gets only the class name and px/0-1 numbers.
export const PRED_N = 20, PRED_MIN = 8, PRED_RATE = 0.9;
const PRED_ASK = /^(?:how|what|whats|what's|why|when|where|who|whos|who's|which|is|are|can|does|do|did|should|will|was|were)\b/i;
export const predClass = (q) => {
  const s = String(q || "").trim().replace(/\s+/g, " ");
  if (!s) return "none";
  if (vsQuery(s) || /\s(?:vs\.?|versus)\s/i.test(s)) return "vs";
  if (PRED_ASK.test(s) || /\?$/.test(s)) return "ask";
  const n = s.split(" ").length;
  if (/\d/.test(s)) return n <= 3 ? "num" : "long";
  return n <= 3 ? "name" : "long";
};
// The value most of the last finals had, when PRED_RATE of them agree (px values: within `tol` px of it), else null
export const predPick = (vals, tol = 0) => {
  const a = Array.isArray(vals) ? vals.slice(-PRED_N).filter((v) => typeof v === "number" && isFinite(v)) : [];
  if (a.length < PRED_MIN) return null;
  let best = null, hits = 0;
  for (const v of a) { const h = a.filter((x) => Math.abs(x - v) <= tol).length; if (h > hits) { hits = h; best = v; } }
  return hits / a.length >= PRED_RATE ? best : null;
};

