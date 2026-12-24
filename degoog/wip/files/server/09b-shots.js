// ----- server/09b-shots.js: ⚑ pictures of the screen (parts, ntfy links) -----
// ===== Pictures of the screen (NEXT task 36, v236) =====
// Each ⚑ says how many pictures follow (`shots`, page/06 shotSend); they come as base64 parts through /flagshot and are
// kept as <DIR>/shots/<flag id>-<closed|open>.png, never in flags.json (nor the repo, nor the status feed). A report
// waits for its pictures at most SHOT_WAIT after it was saved, then goes without the missing ones.
export const SHOT_WAIT = 30000;
const shotDir = () => `${DIR}/shots`;
export const shotFile = (id, state) => `${shotDir()}/${+id}-${state === "open" ? "open" : "closed"}.png`;
// true = this report can go now (its pictures came, or failed, or it waited long enough)
export const flagReady = (f, now = Date.now()) => !f.shotsWant || Object.keys(f.shots || {}).length >= f.shotsWant || now - (f.saved || f.t || 0) >= SHOT_WAIT;
// One part of one picture ({cid, state, i, n, part, w, h, ms} or {cid, state, err}) -> "" (kept) | "done" | a reason it's
// refused. Parts sit in memory until the picture is whole (a restart loses a half picture: the report goes without it).
const SHOT_PARTS = new Map();
export const shotPart = (F, b, now = Date.now()) => {
  const cid = String((b && b.cid) || "").slice(0, 40), state = b && b.state === "open" ? "open" : "closed";
  const f = cid && F.list.find((x) => x.cid === cid);
  if (!f) return "no report";
  if (f.kind === "results" || f.kind === "loading") return "done"; // task 153: these kinds carry no pictures
  f.shots = f.shots || {};
  if (f.shots[state]) return "done";
  const ms = Number.isFinite(+b.ms) ? Math.max(0, Math.min(60000, Math.round(+b.ms))) : null;
  if (b.err !== undefined || !(+b.n > 0)) { f.shots[state] = { err: String(b.err || "no picture").slice(0, 120), ms }; return "done"; }
  const n = Math.min(400, Math.round(+b.n)), i = Math.round(+b.i), part = String(b.part || "");
  if (!(i >= 0 && i < n) || !/^[A-Za-z0-9+/=]*$/.test(part) || part.length > 60000) return "bad part";
  const k = `${cid}|${state}`, have = SHOT_PARTS.get(k) || { n, parts: [], at: now };
  have.parts[i] = part; SHOT_PARTS.set(k, have);
  for (const [kk, v] of SHOT_PARTS) if (now - v.at > 10 * 60000) SHOT_PARTS.delete(kk);
  if (have.parts.filter((x) => x !== undefined).length < have.n) return "";
  SHOT_PARTS.delete(k);
  const png = Buffer.from(have.parts.join(""), "base64");
  // a PNG, and its size from its own header (IHDR), not from what the page claimed
  if (png.length < 33 || png.readUInt32BE(0) !== 0x89504e47) { f.shots[state] = { err: "not a png", ms }; return "done"; }
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20);
  try { fs.mkdirSync(shotDir(), { recursive: true }); fs.writeFileSync(shotFile(f.id, state), png); f.shots[state] = { w, h, bytes: png.length, ms }; }
  catch (e) { f.shots[state] = { err: `save: ${String(e && e.message).slice(0, 80)}`, ms }; }
  return "done";
};
// Pictures of reports that are gone from the list are deleted with them (and any older than 8 days)
export const shotPrune = (list, now = Date.now()) => {
  const keep = new Set((list || []).map((f) => String(+f.id)));
  try { for (const n of fs.readdirSync(shotDir())) { const p = `${shotDir()}/${n}`; const id = n.split("-")[0]; if (!keep.has(id) || now - fs.statSync(p).mtimeMs > 8 * 864e5) fs.unlinkSync(p); } } catch {}
};
// Handing a picture to a task: encrypted here (AES-256-GCM, a fresh key per picture: iv 12 bytes | ciphertext | tag 16 bytes) and posted
// to ntfy.sh as an attachment (kept 3 h); the prompt carries its link and key, ../runner.js `reportText` opens it on the PC. ntfy only
// ever holds random bytes.
// Task 111 (audit SA17): the topic used to sit in this public repo, so anyone could fill it or read the ciphertext.
// Now it is derived from the PC's private feed key (12-routes feedKey, never leaves the PC): nobody else can name it.
// Links reach the task chat only inside the server's own signed-off report prompt (url + key), never from the topic.
export const shotTopic = () => `degoog-ct-shots-${createHash("sha256").update("shots\n").update(feedKey().priv.export({ type: "pkcs8", format: "der" })).digest("hex").slice(0, 32)}`;
export const shotSeal = (buf, key = randomBytes(32)) => {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv);
  return { blob: Buffer.concat([iv, c.update(buf), c.final(), c.getAuthTag()]), key: key.toString("base64url") };
};
export const shotOpen = (blob, key) => {
  const d = createDecipheriv("aes-256-gcm", Buffer.from(key, "base64url"), blob.subarray(0, 12));
  d.setAuthTag(blob.subarray(blob.length - 16));
  return Buffer.concat([d.update(blob.subarray(12, blob.length - 16)), d.final()]);
};
const SHOT_LINKS = new Map(); // "<id>-<state>" -> {at, url, k} | {at, err}: one upload per picture per 2 h (ntfy keeps 3 h)
export const shotLinks = async (f, put, now = Date.now()) => {
  const out = [];
  for (const [state, s] of Object.entries(f.shots || {})) {
    if (!s || s.err) { out.push({ s: state, err: (s && s.err) || "none", ...(s && s.ms != null ? { ms: s.ms } : {}) }); continue; }
    const key = `${f.id}-${state}`, c = SHOT_LINKS.get(key);
    if (c && now - c.at < 2 * 3600e3 && c.url) { out.push({ s: state, w: s.w, h: s.h, ms: s.ms, url: c.url, k: c.k }); continue; }
    try {
      const { blob, key: k } = shotSeal(fs.readFileSync(shotFile(f.id, state)));
      const url = await put(blob);
      SHOT_LINKS.set(key, { at: now, url, k });
      out.push({ s: state, w: s.w, h: s.h, ms: s.ms, url, k });
    } catch (e) { out.push({ s: state, w: s.w, h: s.h, err: `upload: ${String((e && e.message) || e).slice(0, 100)}` }); }
  }
  return out;
};
// Quota (task 59): ntfy.sh counts every message (a picture too) against ~250 per IP in a ROLLING 24 h (not reset at
// 00:00 UTC: v240 resumed at 00:00 and hit 429 again 31 min later). Every send is logged here; the status feed
// (12-routes.js) may use FEED_DAY of them, so the rest stays for pictures; a 429 from either stops the feed for 3 h.
// Kept in a file (2026-12-23): in memory it began at 0 after every install, so on a day with 22 releases the limit never held,
// ntfy refused the rest and the status stood still for hours. st = when the -stats parts last went out.
export const NTFY = { log: [], hit: 0, st: 0 };
const ntfyF = () => `${DIR}/ntfy.json`;
export const ntfyLoad = () => { try { const j = JSON.parse(fs.readFileSync(ntfyF(), "utf8")); NTFY.log = (j.log || []).filter(Number.isFinite); NTFY.hit = +j.hit || 0; NTFY.st = +j.st || 0; } catch {} };
export const ntfySave = () => { try { ntfyUsed(); fs.writeFileSync(ntfyF(), JSON.stringify(NTFY)); } catch {} };
export const FEED_DAY = 90;
export const ntfyUsed = (now = Date.now()) => { while (NTFY.log.length && now - NTFY.log[0] > 864e5) NTFY.log.shift(); return NTFY.log.length; };
export const shotPut = async (blob) => {
  NTFY.log.push(Date.now()); ntfySave();
  const r = await fetch(`https://ntfy.sh/${shotTopic()}`, { method: "PUT", body: blob, headers: { Filename: `${randomBytes(6).toString("hex")}.bin` }, signal: AbortSignal.timeout(20000) });
  if (r.status === 429) { NTFY.hit = Date.now(); ntfySave(); }
  if (!r.ok) throw new Error(`ntfy http ${r.status}`);
  const j = await r.json(), url = j && j.attachment && j.attachment.url;
  if (!/^https:\/\//.test(url || "")) throw new Error("ntfy gave no attachment link");
  return url;
};
