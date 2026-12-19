// ----- server/09-flags.js: ⚑ flags: storage, prompt, the local model's send verdict -----
// The reports a release fixed, {flag id: version}: files/fixed.json, built in by build.py (CT_FIXED)
// ===== ⚑ Flags: "what's wrong with these results?" from the ⚑ in the tab row =====
// Save in the ⚑ box keeps each flag (the search, the tab, your note, its top 10 results) in flags.json on this
// server only. The PC's watcher sends what's waiting as soon as a ⚑ is saved, in one prompt (flagPrompt), plus the
// updater's last problem (update-issue.txt).
const flagsFile = () => `${DIR}/flags.json`, issueFile = () => `${DIR}/update-issue.txt`;
// The installer's last "install timing (s)" line (written by ../install.ps1 after its self-check), shown in status and reports
const installTiming = () => { try { return fs.readFileSync(`${DIR}/install-timing.txt`, "utf8").trim().slice(0, 300); } catch { return ""; } };
// The PC job's part of the status feed (needs.json): its own notes (`pc`, feed `needsPc`), lane starts, waits. Only for
// the control chat: nothing from it is ever shown on degoog's pages (Alex, 2026-12-07, NEXT task 31).
export const needsRead = () => {
  try {
    const j = JSON.parse(fs.readFileSync(`${DIR}/needs.json`, "utf8")), clean = (a) => (Array.isArray(a) ? a : []).map((x) => String((x && x.value !== undefined ? x.value : x) || "").trim().slice(0, 600)).filter(Boolean).slice(0, 20);
    return { pc: clean(j.pc), lanes: clean(j.lanes).map((x) => x.slice(0, 300)).slice(-8), waits: (Array.isArray(j.waits) ? j.waits : []).filter((w) => w && w.n && w.when).map((w) => ({ n: String(w.n), when: String(w.when) })).slice(0, 40) , at: /^\d{4}-\d\d-\d\dT[\d:.]+Z?$/.test(String(j.at || "")) ? String(j.at) : "" }; // at (task 138): when the PC job last wrote this, /status job.at (ctl.sh flags a dead job) // lanes (v219, NEXT task 26): the PC's last lane-start decisions, on /status as job.lanes
  } catch { return { pc: [], lanes: [], waits: [], at: "" }; }
};
// NEXT task 28: a task's "[wait: ...; when: <expr>]" checked against the status, so a wait met with nothing merged still
// starts its task. Clauses joined by " or ": a.b>=30 | a.b=text | a.b~text | a.*>=30 x5 (5+ children pass). A number
// is read from 30, "n30 ...", "7/30" (the 30) or {n: 30}.
const waitNum = (v) => typeof v === "number" ? v : v && typeof v.n === "number" ? v.n : typeof v === "string" ? +((/^n(\d+)\b/.exec(v) || /^\d+\/(\d+)$/.exec(v) || /^(\d+(?:\.\d+)?)$/.exec(v) || [])[1] ?? NaN) : NaN;
export const waitMet = (st, expr) => String(expr || "").split(/\s+or\s+/).some((c) => {
  const m = /^([\w.|*-]+?)\s*(>=|=|~)\s*(.+?)(?:\s+x\s*(\d+))?$/.exec(c.trim());
  if (!m) return false;
  const [, p, op, want, k] = m, star = p.endsWith(".*");
  const v = (star ? p.slice(0, -2) : p).split(".").reduce((o, key) => (o && typeof o === "object" ? o[key] : undefined), st);
  if (v === undefined || v === null) return false;
  const pass = (x) => op === ">=" ? waitNum(x) >= +want : op === "=" ? String(x) === want : (typeof x === "string" ? x : JSON.stringify(x)).includes(want);
  return star ? Object.values(v).filter(pass).length >= +(k || 1) : pass(v);
});
let FLAGS = null;
// One-time re-send (NEXT task 47): reports marked sent but not fixed count as unsent again, once per token, so the PC
// sends them to the current reports session (2026-12-09: sends since the Claude account switch went to the old
// account's reports chat, which nobody reads). A new token = one more re-send; told/fixed reports stay handled.
export const FLAG_RESEND = "2026-12-09-account";
export const flagResend = (F, token, fixed) => {
  if (!F || !token || F.resend === token) return 0;
  let n = 0;
  for (const f of F.list || []) if (f.handed && !f.told && !(fixed && fixed[String(f.id)])) { delete f.handed; n++; }
  F.resend = token;
  return n;
};
const readFlags = () => { if (FLAGS) return FLAGS; try { const j = JSON.parse(fs.readFileSync(flagsFile(), "utf8")); FLAGS = j && Array.isArray(j.list) ? j : { list: [], issueAt: 0 }; } catch { FLAGS = { list: [], issueAt: 0 }; }
  if (FLAGS.resend !== FLAG_RESEND) { flagResend(FLAGS, FLAG_RESEND, typeof CT_FIXED === "object" ? CT_FIXED : null); saveFlags(); }
  return FLAGS; };
const saveFlags = () => { try { fs.writeFileSync(`${flagsFile()}.tmp`, JSON.stringify(FLAGS)); fs.renameSync(`${flagsFile()}.tmp`, flagsFile()); } catch {} };
const flagIssue = () => { try { const st = fs.statSync(issueFile()); const t = st.mtimeMs; const text = fs.readFileSync(issueFile(), "utf8").trim(); return text && t > (readFlags().issueAt || 0) ? { t, text: issueCut(text) } : null; } catch { return null; } };
// ⚑ 2026-12-10 updateIssue "1 FAIL" with no FAIL row: the text was cut to its LAST 3000 characters, and the self-check's
// FAIL row (above the engine rows) was the part cut off. Now: the first lines (time, what failed) and every FAIL line
// always stay; the rest fills up to max in order, and a cut says how many lines it left out.
export const issueCut = (text, max = 3000) => {
  const s = String(text || "").replace(/\r\n?/g, "\n");
  if (s.length <= max) return s;
  const ls = s.split("\n"), keep = new Set([0, 1, ls.length - 1]);
  ls.forEach((l, i) => { if (/\bFAIL\b/.test(l)) keep.add(i); });
  let n = [...keep].reduce((a, i) => a + Math.min(ls[i].length, 400) + 1, 0);
  for (let i = 0; i < ls.length; i++) if (!keep.has(i) && n + ls[i].length + 1 <= max - 40) { keep.add(i); n += ls[i].length + 1; }
  const out = ls.filter((_, i) => keep.has(i)).map((l) => l.slice(0, 400)), cut = ls.length - out.length;
  return (cut ? `${out.join("\n")}\n(${cut} more lines cut)` : out.join("\n")).slice(0, max);
};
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
// Handing a picture to the reports chat: `claude -p --cloud` carries text only (probed v236: an image needs
// stream-json input, which needs stream-json output, which --cloud refuses), so the picture is encrypted here
// (AES-256-GCM, a fresh key per picture: iv 12 bytes | ciphertext | tag 16 bytes) and posted to ntfy.sh as an
// attachment (kept 3 h); the prompt carries its link and key, and `sh degoog/wip/shot.sh <url> <key> <out.png>` in the
// reports chat gets it back. ntfy only ever holds random bytes; the key travels only in the prompt (to Anthropic).
// Task 111 (audit SA17): the topic used to sit in this public repo, so anyone could fill it or read the ciphertext.
// Now it is derived from the PC's private feed key (12-routes feedKey, never leaves the PC): nobody else can name it.
// Links reach the reports chat only inside the server's own signed-off report prompt (url + key), never from the topic.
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
export const NTFY = { log: [], hit: 0 };
export const FEED_DAY = 90;
export const ntfyUsed = (now = Date.now()) => { while (NTFY.log.length && now - NTFY.log[0] > 864e5) NTFY.log.shift(); return NTFY.log.length; };
export const shotPut = async (blob) => {
  NTFY.log.push(Date.now());
  const r = await fetch(`https://ntfy.sh/${shotTopic()}`, { method: "PUT", body: blob, headers: { Filename: `${randomBytes(6).toString("hex")}.bin` }, signal: AbortSignal.timeout(20000) });
  if (r.status === 429) NTFY.hit = Date.now();
  if (!r.ok) throw new Error(`ntfy http ${r.status}`);
  const j = await r.json(), url = j && j.attachment && j.attachment.url;
  if (!/^https:\/\//.test(url || "")) throw new Error("ntfy gave no attachment link");
  return url;
};
// Waiting = not sent yet. A report a release already fixed (in CT_FIXED) was handled whatever the job marked: never
// waiting (v104: 6 fixed reports stayed "waiting" forever because the job's sent mark never landed)
const flagOpen = () => readFlags().list.filter((f) => !f.handed && !(typeof CT_FIXED === "object" && CT_FIXED[String(f.id)]));
// When the PC job last asked for the prompt and last marked a send, so live-test shows where sending stops
const FLAG_JOB = { prompt: 0, sent: 0, why: "", whyAt: 0, pchars: 0, cost: null, chars: 0 }; // cost/chars: the last good send (USD from claude -p, prompt chars; NEXT task 6) // why: the PC job's last reason a send failed (v106)
// The ⚑ chips' ids (same list as core.js FLAG_CATS, which draws them: test/flag.test.js checks they agree)
export const FLAG_CATS = [["brainstorm", "Brainstorm"], ["fix", "Fix now"]]; // task 140: one exclusive choice, Brainstorm the default
// One value, kept as a one-item list so stored reports keep one shape (old reports may hold both: readers print what is there).
// A stale page that still sends both, or none (the old "none = fix now"), counts as Fix now.
export const flagCats = (a) => { const v = (Array.isArray(a) ? a : []).map(String); return [v.includes("fix") || (Array.isArray(a) && !v.includes("brainstorm")) ? "fix" : v.includes("brainstorm") ? "brainstorm" : null].filter(Boolean); };
// Task 100: the page's own why-notes (ctx.why: search rewrite, AI spot decision, scored count, card data) kept as small JSON
const flagWhyClean = (w) => { try { const j = JSON.parse(JSON.stringify(w && typeof w === "object" ? w : {}).slice(0, 1500)); return Object.keys(j).length ? j : undefined; } catch { return undefined; } };
// The server's why-log (WHY: why the last lookup of each kind came back as it did) copied into the report when it is saved
export const flagSrvWhy = (W) => Object.fromEntries(Object.entries(W && typeof W === "object" ? W : {}).slice(0, 40).map(([k, v]) => [String(k).slice(0, 20), String(v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v)).slice(0, 200)]));
// The top boxes as drawn: [{box, text}]; the fields fetched but not shown: {route: [field names]}
export const flagGlanceClean = (a) => (Array.isArray(a) ? a : []).slice(0, 8).map((x) => ({ box: String((x && x.box) || "").slice(0, 60), text: String((x && x.text) || "").slice(0, 1500) })).filter((x) => x.box);
export const flagUnshownClean = (o) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).slice(0, 12).map(([k, v]) => [String(k).slice(0, 20), (Array.isArray(v) ? v : []).slice(0, 12).map((x) => String(x).slice(0, 30))]).filter((e) => e[1].length));
// Context sent with each flag, clipped to sane sizes: {vw, vh, dpr, phone, load: {name: ms}, boxes: [{box, n}],
// passes: {page pass: ms on this search}, batches: observer runs}
export const flagCtxClean = (c) => {
  if (!c || typeof c !== "object") return null;
  const num = (v, max = 1e6) => (Number.isFinite(+v) ? Math.max(0, Math.min(max, Math.round(+v))) : null);
  const load = {};
  for (const [k, v] of Object.entries(c.load && typeof c.load === "object" ? c.load : {}).slice(0, 12)) { const n = num(v, 600000); if (n !== null) load[String(k).slice(0, 40)] = n; }
  const boxes = (Array.isArray(c.boxes) ? c.boxes : []).slice(0, 30).map((b) => ({ box: String((b && b.box) || "").slice(0, 60), n: num(b && b.n, 999) || 1 })).filter((b) => b.box);
  const passes = {};
  for (const [k, v] of Object.entries(c.passes && typeof c.passes === "object" ? c.passes : {}).slice(0, 8)) { const n = num(v, 600000); if (n !== null) passes[String(k).slice(0, 20)] = n; }
  return { ver: String(c.ver || "").slice(0, 20), vw: num(c.vw, 10000), vh: num(c.vh, 10000), dpr: Number.isFinite(+c.dpr) ? Math.round(+c.dpr * 100) / 100 : null, phone: !!c.phone, load, boxes, passes, batches: num(c.batches, 1e6), why: flagWhyClean(c.why) };
};

// Layout snapshots from the page (box closed when ⚑ was tapped, box open at Save), clipped to sane sizes
export const flagSnapClean = (a) => (Array.isArray(a) ? a : []).slice(0, 2).filter((x) => x && typeof x === "object").map((x) => {
  const strs = (v, n, len) => (Array.isArray(v) ? v : []).slice(0, n).map((y) => String(y).slice(0, len));
  return { state: String(x.state || "").slice(0, 10), view: String(x.view || "").slice(0, 120), ua: String(x.ua || "").slice(0, 160), gap: Number.isFinite(+x.gap) && x.gap !== null ? Math.round(+x.gap) : null,
    bugs: strs(x.bugs, 30, 200), errors: strs(x.errors, 10, 200), shifts: strs(x.shifts, 8, 300), items: strs(x.items, 160, 140) };
});
// The interaction log from the page (v111, page/06 recPush): {at, base: {vv, sc}, ev: [[ms, kind, ...]]}, kinds and
// fields checked, numbers rounded, text clipped, repeats dropped (changes only), capped at the last 300 entries
const LOG_K = { vv: "nn", sc: "n", f: "s", b: "s", d: "nnss", c: "s", m: "snn", x: "nsnn", e: "s" };
export const flagLogClean = (g) => {
  if (!g || typeof g !== "object" || !Array.isArray(g.ev)) return null;
  const n = (v) => (Number.isFinite(+v) ? Math.max(-1e6, Math.min(1e6, Math.round(+v * 1000) / 1000)) : 0), out = [];
  for (const e of g.ev.slice(-600)) {
    if (!Array.isArray(e) || !LOG_K[e[1]]) continue;
    const r = [Math.max(0, Math.min(60000, Math.round(+e[0] || 0))), e[1], ...[...LOG_K[e[1]]].map((ty, i) => (ty === "n" ? n(e[i + 2]) : String(e[i + 2] ?? "").slice(0, 80)))];
    if (e[1] === "d" && !r[5]) r.pop();
    const p = [...out].reverse().find((x) => x[1] === r[1] && (r[1] !== "m" || x[2] === r[2]));
    if (p && /^(vv|sc|m)$/.test(r[1]) && p.slice(2).join() === r.slice(2).join()) continue;
    out.push(r);
  }
  const base = {};
  for (const k of ["vv", "sc"]) if (g.base && Array.isArray(g.base[k])) base[k] = g.base[k].slice(0, 2).map(n);
  return { at: Math.max(0, Math.min(60000, Math.round(+g.at || 0))), base, ev: out.slice(-300) };
};
// The prompt the PC job sends into the reports session (on stdin, kept under 30,000 characters (v184): snippets and the
// older reports' snapshot item lists are dropped first, then the oldest waiting flags; the newest flag always stays)
// flagPick also returns the ids of the flags that went in, so only those are marked sent (the rest stay waiting
// and go in the next send)
// v184 (the user: "concise yet extensive and efficient with tokens"): nothing the page sent is dropped from the newest
// report, only repeats: the open-box snapshot carries just the items that differ from the closed one (`itemsNew`; the
// rest = same as closed), addresses lose https://, www. and tracking parameters, a result already in `page` keeps
// only its address and AI score in `top`, empty/zero context fields go, times are to the minute. 30,000-character cap
// (was 60,000): older reports lose items, page and snippets first, the newest always stays whole.
const flagUrl = (u) => String(u || "").replace(/^https?:\/\/(?:www\.)?/, "").replace(/([?&])(?:utm_\w+|fbclid|gclid|msclkid|ref|ref_src|si)=[^&#]*&?/g, "$1").replace(/[?&]$/, "");
export const flagPick = (flags, issue, max = 30000) => {
  // Kept short (v110: the whole prompt is read on every send): what to do is in QUICKSTART, the report data is
  // compacted (no logo letters, device line once, empty lists and page-load timings dropped, snippets only when the
  // report is about which results came, cut to 160 characters)
  const head = "degoog clean-titles ⚑ reports: follow degoog/wip/QUICKSTART.md \"Flags\" in acqcath/scripts (ids -> files/fixed.json; searches stay out of the repo).\n"
    + ((flags || []).some((f) => (f.links || []).some((x) => x.url)) ? "shots = the screen as the page drew it: sh degoog/wip/shot.sh <url> <k> /tmp/<id>-<s>.png, then Read the PNG (never commit it).\n" : "")
    + (typeof STATUS_ERR === "object" && STATUS_ERR.why ? `status feed post failing since ${new Date(STATUS_ERR.at).toISOString()}: ${STATUS_ERR.why}\n` : "");
  
  const ua = (u) => { const m = /(iPhone|iPad|Android|Macintosh|Windows)[^)]*?(?:OS ([\d_]+)|Windows NT [\d.]+|Mac OS X [\d_]+)?/.exec(u || ""); const b = /(Firefox|Zen|Edg|Chrome|Safari)\/[\d.]+/.exec(u || ""); return [m && m[0].slice(0, 40), b && b[0]].filter(Boolean).join(" "); };
  const its = (x) => (x.items || []).filter((t) => !/^span\.logo-\w+\.logo-letter /.test(t));
  const snapC = (x, k, keepItems, prev) => { const o = { state: x.state, view: x.view }; if (x.gap != null) o.gap = x.gap; if (!k) o.ua = ua(x.ua);
    for (const f of ["bugs", "errors", "shifts"]) if (x[f] && x[f].length) o[f] = x[f];
    if (keepItems) { if (prev) { const seen = new Set(its(prev)); o.itemsNew = its(x).filter((t) => !seen.has(t)); } else o.items = its(x); } return o; };
  const ctxC = (c) => { if (!c) return null; const { load, ...o0 } = c; const o = {};
    for (const [k, v] of Object.entries(o0)) if (v !== null && v !== false && v !== 0 && v !== "" && !(typeof v === "object" && !Object.keys(v).length)) o[k] = v;
    if (load && load.page != null) o.page = load.page; return o; };
  const topC = (r, inPage, withSnip) => { const o = { ai: r.ai ?? null, url: flagUrl(r.url) }; if (!inPage(r.title)) o.title = r.title; if (withSnip) o.snippet = String(r.snippet || "").slice(0, 160); return o; };
  const body = (fl, snip) => JSON.stringify({ flags: fl.map((f, i) => { const rel = !(f.snap || []).length;
    const full = snip || i === fl.length - 1, page = full ? (f.page || []).map((l) => String(l).replace(/https?:\/\/(?:www\.)?/g, "")) : [];
    const inPage = (t) => !!t && page.some((l) => l.includes(String(t).slice(0, 60)));
    const o = { id: f.id, at: new Date(f.t).toISOString().slice(0, 16) + "Z", q: f.q, tab: f.type };
    if (f.note) o.note = f.note; if ((f.cats || []).length) o.cats = f.cats;
    if (f.links && f.links.length) o.shots = f.links;
    if (f.glance && f.glance.length) o.glance = f.glance; if (f.unshown && Object.keys(f.unshown).length) o.unshown = f.unshown; if (f.srvWhy && Object.keys(f.srvWhy).length) o.srvWhy = f.srvWhy;
    const cx = ctxC(f.ctx); if (cx) o.ctx = cx;
    o.snap = (f.snap || []).map((x, k, a) => snapC(x, k, full, k ? a[0] : null));
    o.top = (f.top || []).map((r) => topC(r, inPage, snip && rel));
    if (page.length) o.page = page;
    // the interaction log (v111): the newest report's only (replay it with test/headless/replay.cjs)
    if (f.log && f.log.ev && f.log.ev.length && i === fl.length - 1) o.log = f.log; return o; }), ...(issue ? { updateIssue: issue } : {}) });
  // the newest flag stays whole JSON: if even it is over max, drop its optional parts one by one before any cut (audit SA16)
  const trim = (s) => { if (s.length <= max) return s; const i = s.indexOf("{"); if (i < 0) return s.slice(0, max);
    let o; try { o = JSON.parse(s.slice(i)); } catch { return s.slice(0, max); }
    const steps = [(f) => delete f.log, (f) => (f.snap || []).forEach((x) => { delete x.items; delete x.itemsNew; }), (f) => delete f.page, (f) => delete f.top, (f) => delete f.snap];
    for (const st of steps) { for (const f of o.flags || []) st(f); const t = s.slice(0, i) + JSON.stringify(o); if (t.length <= max) return t; }
    return (s.slice(0, i) + JSON.stringify(o)).slice(0, max); };
  const done = (fl, s) => ({ text: trim(s), ids: fl.map((f) => f.id) });
  let fl = (flags || []).slice(-20);
  for (;;) {
    for (const snip of [true, false]) { const s = head + body(fl, snip); if (s.length <= max || fl.length <= 1) { if (s.length <= max || !snip) return done(fl, s); } }
    if (fl.length <= 1) return done(fl, head + body(fl, false));
    fl = fl.slice(1);
  }
};
export const flagPrompt = (flags, issue, max = 30000) => flagPick(flags, issue, max).text;
// The model ai-summary is set to (on this PC, free), called through ai-summary's own provider code, so every
// provider it supports works here with its URL, key and model. null when ai-summary isn't installed or has no model.
// v172 ⚑ ("the ai summary shouldnt be off"): no ai-summary model (or it fails) -> ct-vision's own chat model
// v237 ⚑ ("my ai should always be in english"): every text the AI writes for the page is English, whatever the
// language of the search or of the results it reads (names and quoted titles stay as written)
export const EN_RULE = " Always write in English, whatever the language of the search or the results; names and titles stay as written.";
export const enMsgs = (messages) => { let done = false; const out = messages.map((m) => (!done && m.role === "system" && (done = true) ? { ...m, content: String(m.content) + EN_RULE } : m)); return done ? out : [{ role: "system", content: EN_RULE.trim() }, ...out]; };
const aiAsk = async (messages, maxTokens = 1500, meta = null) => { messages = enMsgs(messages); return (await aiSummaryAsk(messages, maxTokens)) || visChat(messages, Math.min(maxTokens, 800), 60000, meta); };
// Our own small OpenAI-compatible client (task 123): base URL, key, model and timeout are this plugin's Settings fields
// (AICL, set in configure); no read of ai-summary's folder or its provider code, so a degoog update can't break it.
// No model set -> null (aiAsk then falls to ct-vision's chat model). No thinking: a fallback answer must be quick.
export const AICL = { base: "", key: "", model: "", timeout: 60 }; // empty until configure() sets it (schema defaults: Ollama on this PC)
export const aiClSet = (s) => {
  const t = (v, d) => (v === undefined || v === null ? d : String(v).trim());
  AICL.base = t(s && s.aiBase, "http://host.docker.internal:11435/v1").replace(/\/+$/, "");
  AICL.key = t(s && s.aiKey, "");
  AICL.model = t(s && s.aiModel, "qwen3:8b");
  const n = Number(s && s.aiTimeout);
  AICL.timeout = n >= 5 && n <= 300 ? n : 60;
};
export const aiSummaryAsk = async (messages, maxTokens = 1500) => {
  if (!AICL.base || !AICL.model) return null;
  const ab = new AbortController();
  const t = setTimeout(() => ab.abort(), AICL.timeout * 1000);
  try {
    const url = /\/v\d+$/.test(AICL.base) ? `${AICL.base}/chat/completions` : `${AICL.base}/v1/chat/completions`;
    const r = await fetch(url, {
      method: "POST", signal: ab.signal,
      headers: { "content-type": "application/json", ...(AICL.key ? { authorization: `Bearer ${AICL.key}` } : {}) },
      body: JSON.stringify({ model: AICL.model, messages, max_tokens: maxTokens, temperature: 0, stream: false, reasoning_effort: "none" }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const out = String(j?.choices?.[0]?.message?.content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    return out || null;
  } catch { return null; } finally { clearTimeout(t); }
};
const flagCount = () => flagOpen().length + (flagIssue() ? 1 : 0);
// ===== Sending at once, "fixed" once, and what the PC's watcher sleeps on =====
// Sent as soon as anything waits: a ⚑ (the user's explicit ask) or the updater's last problem
export const flagDue = (open, issue) => !!issue || open.length > 0;
// Reports fixed by the installed version that haven't been told yet: told once, on whichever device opens degoog
// first (the server marks them, so the phone seeing it means the PC doesn't). -> [{ver, what}]
export const fixedNews = (list, fixed, now = Date.now()) => {
  const out = [];
  for (const f of list || []) {
    const ver = fixed && fixed[String(f.id)];
    if (!ver || f.told) continue;
    f.told = now; f.fixed = ver; f.handed = f.handed || now;
    if (/^-/.test(ver)) continue; // handled without a fix (nothing to change, a duplicate): cleared, no note
    out.push({ ver, what: (f.note || `"${f.q}"`).replace(/\s+/g, " ").trim().slice(0, 140) });
  }
  return out;
};
// A report is cleared from the server once it was handled and that release is installed (told above), so recorded
// searches don't pile up; still waiting, or sent but not handled yet, stays
export const flagPrune = (list) => (list || []).filter((f) => !f.told);
// pc.json, which the PC's watcher (../autoupdate-job.ps1 $watcher, through ct-wait.js inside this container) sleeps
// on: rev = what's waiting to be sent (changes with each new ⚑ or update problem; "" = nothing), last = when the last
// search ran, so an update never restarts degoog in the middle of a search
let LAST_SEARCH = 0, _pcT = null, _pcAt = 0;
let WAITS_MET = "";
const waitsCheck = (st) => {
  const met = needsRead().waits.filter((w) => waitMet(st, w.when)).map((w) => w.n).join(",");
  if (met !== WAITS_MET) { WAITS_MET = met; pcWrite(); }
};
const pcWrite = () => {
  const open = flagOpen().filter((f) => flagReady(f)), i = flagIssue();
  const rev = flagDue(open, i) ? `${open.length ? Math.max(...open.map((f) => f.id)) : 0}|${i ? i.t : 0}` : "";
  // task 28: waits that are met change rev too, so the PC job wakes and starts them (it reads `met`)
  const j = JSON.stringify({ rev: WAITS_MET ? `${rev || "0|0"}|w:${WAITS_MET}` : rev, last: LAST_SEARCH, met: WAITS_MET ? WAITS_MET.split(",") : [] });
  try { fs.writeFileSync(`${DIR}/pc.json.tmp`, j); fs.renameSync(`${DIR}/pc.json.tmp`, `${DIR}/pc.json`); } catch {}
  for (const c of PC_SOCKS) { try { c.write(j + "\n"); } catch {} }
  _pcAt = Date.now();
};
// ...and the same line pushed at once to ct-wait.js over a socket in the container's /tmp (a file change alone may not
// wake it on every kind of Docker volume)
export const PC_SOCK = "/tmp/ct-pc.sock";
const PC_SOCKS = new Set();
const pcListen = () => {
  try { fs.unlinkSync(PC_SOCK); } catch {}
  try {
    const srv = netServer((c) => { PC_SOCKS.add(c); c.on("close", () => PC_SOCKS.delete(c)); c.on("error", () => PC_SOCKS.delete(c)); });
    srv.on("error", () => {});
    srv.listen(PC_SOCK);
    if (srv.unref) srv.unref();
  } catch {}
};
// Each search or page call (degoog in use): written at most every 5 s, the last one always (a trailing write)
const searchSeen = () => {
  LAST_SEARCH = Date.now();
  if (Date.now() - _pcAt >= 5000) return pcWrite();
  if (!_pcT) { _pcT = setTimeout(() => { _pcT = null; pcWrite(); }, 5000); if (_pcT.unref) _pcT.unref(); }
};
