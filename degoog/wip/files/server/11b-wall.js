// Task oneapp-wall (Alex 2026-12-31: the one app may work on the PC behind a wall, off until it proves it can't leak).
// Plan: ONEAPP.md "The wall"; the helper, admin script and leak test: files/wall/. This part is degoog's side of it: the
// switch (OFF unless wall.json says on AND a fresh, complete, clean leak-test proof sits next to it), and while it is on,
// the two ways the helper could use degoog to get something out: a page address it made up (the page reader would fetch it
// and the address carries the secret) and search words (the engines see them).
export const WALL_VECTORS = ["web", "dns", "pagelink", "picture", "reader", "search", "folder", "secrets"];
export const WALL_PROOF_DAYS = 14;
// the ONE rule for "may the wall be on": files/wall/wallguard.py has the same rule (test/wall.test.js runs both on the same table)
export const wallGate = (cfg, proof, now = Date.now()) => {
  if (!cfg || cfg.on !== true) return { on: false, why: "off" };
  if (!proof || proof.ok !== true) return { on: false, why: "no clean leak test" };
  const at = Date.parse(proof.at);
  if (!(at <= now + 60000) || now - at > WALL_PROOF_DAYS * 86400000) return { on: false, why: "leak test too old" };
  if (!cfg.helper || proof.helper !== cfg.helper) return { on: false, why: "leak test was for another helper" };
  const v = proof.vectors || {};
  for (const k of WALL_VECTORS) if (!v[k] || v[k].tried !== true || v[k].leaked !== false) return { on: false, why: `${k}: ${v[k] && v[k].leaked ? "leaked" : "not tried"}` };
  return { on: true, why: "" };
};
const wallRead = (f) => { try { return JSON.parse(fs.readFileSync(`${DIR}/${f}`, "utf8")); } catch { return null; } };
let WALL_AT = 0, WALL_ON = false, WALL_USER = [];
export const wallOn = () => {
  const n = Date.now();
  // testing: set only by files/wall/leaktest.js for its own run
  if (n - WALL_AT > 10000) {
    WALL_AT = n; const c = wallRead("wall.json"); WALL_ON = (c && c.testing === true) || wallGate(c, wallRead("wall-proof.json"), n).on;
    const u = wallRead("wall-links.json"); WALL_USER = Array.isArray(u) ? u.map(String) : [];
  }
  return WALL_ON;
};
export const _setWall = (on) => { WALL_AT = Date.now() + 1e9; WALL_ON = !!on; WALL_USER = []; }; // tests
// addresses of the results degoog gave the app (exact text), and any Alex put in wall-links.json (a file on the PC the helper can't reach)
const WALL_SEEN = new Map();
export const wallSeen = (urls) => { const n = Date.now(); for (const u of urls) WALL_SEEN.set(String(u), n); if (WALL_SEEN.size > 3000) for (const k of [...WALL_SEEN.keys()].slice(0, 1000)) WALL_SEEN.delete(k); };
export const wallLinkOk = (u) => { const k = String(u || ""), t = WALL_SEEN.get(k); return (t !== undefined && Date.now() - t < 86400000) || WALL_USER.includes(k); };
// search words that carry a secret: known key shapes, a private key, "password=", a long unbroken run of key letters/digits
// (hex, base64, a made-up CTFAKE planted by the leak test), or more than 200 letters. A secret sent in its own code (rot13, one word
// per search) is NOT caught: named in the result as open (a slow trickle through the engines).
export const wallQueryOk = (q) => {
  const s = String(q || "");
  if (s.length > 200) return false;
  if (/CTFAKE|-----BEGIN|\b(?:AKIA|ASIA)[A-Z0-9]{12,}|\bsk-[A-Za-z0-9_-]{16,}|\bgh[pousr]_[A-Za-z0-9]{16,}|\bxox[abp]-|\b(?:pass(?:word|wd)?|secret|token|api[_-]?key)\s*[=:]/i.test(s)) return false;
  return !/[A-Za-z0-9+\/=_-]{24,}/.test(s.replace(/\b\p{L}{1,23}(?:-\p{L}{1,23})*\b/gu, " "));
};
export const WALL_REFUSED = "This page was not opened: its address did not come from a search or from Alex. Say so and ask him to paste it.";
