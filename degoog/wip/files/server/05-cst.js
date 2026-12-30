// ----- server/05-cst.js: physical constants (task 336): NIST's CODATA listing, looked up live when searched -----
// Alex 2026-12-29: no fact tables in the code; the box names its source; source down = no box. answers/12c-calc.js
// cstQuery maps the search's words to NIST's own name of the quantity; this reads that one line of NIST's complete
// listing (a plain text table, the same file for every constant: nothing of the search goes out) and cstAnswer draws
// it. CODATA changes every four years, so the listing is kept a week (a failed ask is tried again next search).
// Counted in WHY.cst.
export const NIST_CST = "https://physics.nist.gov/cuu/Constants/Table/allascii.txt";
let _cst = null;
// The listing's rows after its header (Quantity, Value, Uncertainty, Unit): fields apart by 2+ spaces (a value's own
// digit groups and a unit's parts by one) -> { name: { n, v, e, u, x } }
export const cstParse = (t) => {
  const ls = String(t || "").split(/\r?\n/), h = ls.findIndex((l) => /^\s*Quantity\s+Value\s+Uncertainty\s+Unit/.test(l));
  if (h < 0) return null;
  const out = {};
  for (const l of ls.slice(h + 1)) {
    const [n, v, e, u = ""] = l.trim().split(/\s{2,}/);
    if (n && v && e && !/^-+$/.test(n)) out[n] = { n, v, e, u, x: e === "(exact)" };
  }
  return Object.keys(out).length >= 10 ? out : null;
};
export const cstFor = async (cq, now = Date.now()) => {
  if (!cq || !cq.n) return null;
  if (!_cst || now - _cst.at > 7 * 86400e3) {
    const r = await net(NIST_CST, { timeout: 5000, max: 500_000, accept: "text/plain", headers: { "user-agent": "degoog-clean-titles/1.0" } }).catch(() => null);
    const tb = r && r.status === 200 ? cstParse(r.text) : null;
    why("cst", tb ? "ok" : `nist ${r && r.status ? `http ${r.status}` : "no answer"}`);
    if (!tb) return null;
    _cst = { at: now, tb };
  }
  return _cst.tb[cq.n] || why("cst", `not in the listing: ${cq.n}`);
};
export const _cstReset = () => { _cst = null; }; // tests
