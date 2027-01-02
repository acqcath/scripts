// Task oneapp-wall (Alex 2026-12-31: the one app may work on the PC behind a wall, off until it proves it can't leak).
// Plan: ONEAPP.md "The wall"; the helper, admin script and leak test: files/wall/. This part is degoog's side of it: the
// switch (OFF unless wall.json says on AND a fresh, complete, clean leak-test proof sits next to it), and while it is on,
// the two ways the helper could use degoog to get something out: a page address it made up (the page reader would fetch it
// and the address carries the secret) and search words (the engines see them).
export const WALL_VECTORS = ["web", "dns", "pagelink", "picture", "reader", "search", "folder", "secrets"];
export const WALL_PROOF_DAYS = 14;
// what a proof was made for: wall.json without the switch (files/wall/leaktest.js and wallguard.py make the same text)
const wallCanon = (x) => Array.isArray(x) ? `[${x.map(wallCanon).join(",")}]` : x && typeof x === "object" ? `{${Object.keys(x).sort().map((k) => `${wallCanon(k)}:${wallCanon(x[k])}`).join(",")}}` : JSON.stringify(x).replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
export const wallCfgPrint = (cfg) => { const { on, testing, ...r } = cfg || {}; return createHash("sha256").update(wallCanon(r)).digest("hex"); };
// the ONE rule for "may the wall be on": files/wall/wallguard.py has the same rule (test/wall.test.js runs both on the same table)
export const wallGate = (cfg, proof, now = Date.now()) => {
  if (!cfg || cfg.on !== true) return { on: false, why: "off" };
  if (!proof || proof.ok !== true) return { on: false, why: "no clean leak test" };
  const at = Date.parse(proof.at);
  if (!(at <= now + 60000) || now - at > WALL_PROOF_DAYS * 86400000) return { on: false, why: "leak test too old" };
  if (!cfg.helper || proof.helper !== cfg.helper) return { on: false, why: "leak test was for another helper" };
  if (!proof.cfg) return { on: false, why: "leak test made before wall.json was fingerprinted: run leaktest.js again" };
  if (proof.cfg !== wallCfgPrint(cfg)) return { on: false, why: "wall.json changed since the leak test" };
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
export const _setWall = (on) => { if (on === null) { WALL_AT = 0; return; } WALL_AT = Date.now() + 1e9; WALL_ON = !!on; WALL_USER = []; }; // tests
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
// ----- the PC job's copies (autoupdate-job.ps1 Push-Wall puts wall.json, wall-proof.json and wall-pending.json in this folder) and approvals from the page -----
// An approval goes PC-ward once: the page asks (wallApprove: only while the wall is on, only for an id the PC listed as waiting), the
// PC job takes the queue (wallTake empties it in the same step), makes approve\<id> and drops the waiting request.
const WALL_ID = /^[0-9a-f]{12}$/;
export const wallPending = () => { const a = wallRead("wall-pending.json"); return (Array.isArray(a) ? a : []).filter((x) => x && WALL_ID.test(String(x.id))).slice(0, 20).map((x) => ({ id: String(x.id), kind: String(x.kind || "").slice(0, 40), request: String(x.request || "").slice(0, 300) })); };
export const wallStatus = () => { const c = wallRead("wall.json"), g = c && c.testing === true ? { on: true, why: "" } : wallGate(c, wallRead("wall-proof.json")); return { on: g.on, why: g.why, pending: g.on ? wallPending() : [] }; };
export const wallApprove = (id) => {
  id = String(id || "");
  if (!WALL_ID.test(id) || !wallStatus().on || !wallPending().some((x) => x.id === id)) return { ok: false };
  const q = wallRead("wall-approve.json"), a = Array.isArray(q) ? q.filter((x) => WALL_ID.test(String(x))) : [];
  if (!a.includes(id)) { a.push(id); fs.writeFileSync(`${DIR}/wall-approve.json`, JSON.stringify(a)); }
  return { ok: true };
};
export const wallTake = () => {
  const f = `${DIR}/wall-approve.json`, t = `${f}.taken`;
  try { fs.renameSync(f, t); } catch { return { ids: [] }; } // nothing waiting, or another take got it first
  let a = []; try { a = JSON.parse(fs.readFileSync(t, "utf8")); } catch {}
  try { fs.unlinkSync(t); } catch {}
  return { ids: (Array.isArray(a) ? a : []).map(String).filter((x) => WALL_ID.test(x)) };
};
