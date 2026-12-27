// ----- server/12-feed.js: the status feed (statusNow/statusPush, signed ntfy posts, quota) -----
// ===== Status feed (v106) =====
// ----- Status (v106): the same health /status shows, also posted to a public ntfy feed so Claude can check degoog
// from anywhere with no step for the user (the Claude app's browser pane can't load the tailnet address). Counts,
// times and error text only, never searches. Posted when it changes (a report saved or sent, a send failing) and
// every 6 h (ntfy keeps 12 h); read with https://ntfy.sh/degoog-ct-status-8ad2948359f5/json?poll=1&since=12h (last line = now).
const STATUS_TOPIC = "degoog-ct-status-8ad2948359f5";
// Task 143 (audit shared 35): degoog's own time/weather/math/define cards come from optional official extensions now;
// `nat` = how many of those are installed next to this plugin (folder names only). n 0 -> their custom.css block can go.
export const natCards = (dir = DIR) => { try { const x = fs.readdirSync(`${dir}/..`).filter((d) => /(?:^|-)(?:time|weather|define)-command$|(?:^|-)math-slot$/.test(d)).sort(); return { n: x.length, ext: x.join(",").slice(0, 200) }; } catch { return null; } };
const pluginVerStr = () => {
  let ver = "";
  try { const h = fs.readFileSync(PAGE_FILE, "utf8"); const m = /\/public\/ct\/(ct\.[0-9a-f]+\.js)/.exec(h); ver = (/\/\/ clean-titles (v[\w.-]+)/.exec(m ? fs.readFileSync(`/app/src/public/ct/${m[1]}`, "utf8").slice(0, 80) : h) || [])[1] || ""; } catch {}
  return ver;
};
// the plugin version as a plain number (probe m75 `ver`); 0 when the page file does not say
export const pluginVer = () => Number((/\d+/.exec(pluginVerStr()) || [0])[0]);
const statusNow = async () => {
  const ver = pluginVerStr();
  const t0 = Date.now();
  let ai = false;
  try { const r = await fetch(VIS + "/health", { signal: AbortSignal.timeout(1500) }); ai = r.ok; } catch {}
  const i = flagIssue();
  const st = ({ ver, pageMissing: PAGE_MISSING, pers: persStatus(), seo: seoStatus(), eval: evalStatus(), blk: blkStatus(), probe: probeStatus(), prog: progStatus(), rk: rkStatus(), dict: { ...DICTN }, site: { ...SITEQ }, minus: { ...MINUSQ }, not: { ...NOTQ }, exact: { ...EXACTQ }, mdrop: { ...MDROP }, qa: { ...QAN }, meta: mtStatus(), cc: ccStatus(), fill: fillStatus(), ai, aiMs: Date.now() - t0, flags: flagOpen().length, bs: flagBrainstorm(readFlags().list, typeof CT_FIXED === "object" ? CT_FIXED : null), job: { prompt: FLAG_JOB.prompt ? new Date(FLAG_JOB.prompt).toISOString() : "", sent: FLAG_JOB.sent ? new Date(FLAG_JOB.sent).toISOString() : "", ...(FLAG_JOB.cost !== null ? { cost: FLAG_JOB.cost } : {}), ...(FLAG_JOB.chars ? { chars: FLAG_JOB.chars } : {}), ...(FLAG_JOB.why ? { failed: `${new Date(FLAG_JOB.whyAt).toISOString()} ${FLAG_JOB.why}` } : {}), ...(() => { const n = needsRead(); return { ...(n.lanes.length ? { lanes: n.lanes } : {}), ...(n.at ? { at: n.at } : {}) }; })() }, ...(() => { const n = needsRead(); return { ...(n.pc.length ? { needsPc: n.pc } : {}) }; })(), timing: installTiming(), issue: i ? i.text.split("\n").slice(0, 3).join(" | ").slice(0, 300) : "", up: Math.round(process.uptime()), ...(STATUS_ERR.why ? { post: `${new Date(STATUS_ERR.at).toISOString()} ${STATUS_ERR.why}` } : {}), eng: engStatus(), lead: leadStatus(), ...(hedgeStatus() ? { hedge: hedgeStatus() } : {}), typo: { ...MEANT }, nat: natCards(), speed: { hook: median(SPEED.hook), rank: median(SPEED.rank), gpu: median(SPEED.gpu), queue: median(SPEED.queue), kp: median(SPEED.kp), prod: median(SPEED.prod), n: SPEED.hook.length, model: visChatName() || "" }, spd: spdStatus() });
  // here, not where the post is made: a post ntfy refuses (its daily limit) must not stop the tasks that wait for a number (2026-12-23)
  try { waitsCheck(st); } catch {}
  return st;
};
let statusT = 0, statusLast = "";
// Why the last post didn't go (v111: v108-v110 posted nothing and every error was swallowed, and a refused post,
// e.g. ntfy's 429, still counted as posted). Shown on /status, in the feed's next post and in the report prompt, and
// the PC job posts the status itself from Windows when this is set (autoupdate-job.ps1 `PostStatus`).
const STATUS_ERR = { why: "", at: 0 };
// NEXT task 28: ntfy turns a message over 4096 bytes into an attachment that expires after 3 h. The status topic gets
// one message under that (health first, then whatever still fits); the rest goes to <topic>-stats in parts, each also
// under it (`more` names the keys there), at most every 30 min.
const STATUS_MAX = 3700; // + the "#sig" line (task 111: ~170 bytes) stays under ntfy's 4096
const bytes = (o) => Buffer.byteLength(JSON.stringify(o));
const STATUS_FIRST = ["ver", "pageMissing", "ai", "flags", "bs", "issue", "post", "needsPc", "job", "timing"];
export const statusSplit = (st) => {
  const core = {}, rest = [];
  const keys = [...STATUS_FIRST.filter((k) => k in st), ...Object.keys(st).filter((k) => !STATUS_FIRST.includes(k)).sort((a, b) => bytes(st[a] ?? null) - bytes(st[b] ?? null))];
  for (const k of keys) {
    if (st[k] === undefined) continue;
    if (bytes({ ...core, [k]: st[k] }) <= STATUS_MAX - 300) core[k] = st[k]; else rest.push(k);
  }
  const parts = [];
  let cur = {};
  // task 224: an entry is cut only as a last resort: first it goes whole (up to STATUS_MAX - 400 bytes), then its own entries
  // go one by one (nested, readers merge the parts at every level), only a long string is cut (3000 chars)
  const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
  const deep = (a, b) => (isObj(a) && isObj(b) ? Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((x) => [x, x in b ? deep(a[x], b[x]) : a[x]])) : b);
  const wrap = (path, v) => path.reduceRight((x, key) => ({ [key]: x }), v);
  const put = (path, v) => {
    const k = path[0], w = wrap(path, v)[k];
    const next = { ...cur, [k]: k in cur ? deep(cur[k], w) : w };
    if (bytes(next) <= STATUS_MAX - 100) { cur = next; return; }
    if (Object.keys(cur).length) { parts.push(cur); cur = {}; return put(path, v); }
    if (isObj(v) && Object.keys(v).length) { for (const [kk, vv] of Object.entries(v)) put([...path, kk], vv); }
    else cur = { [k]: wrap(path, typeof v === "string" ? v.slice(0, 3000) : JSON.stringify(v).slice(0, 3000))[k] };
  };
  for (const k of rest) put([k], st[k]);
  if (Object.keys(cur).length) parts.push(cur);
  if (rest.length) core.more = rest;
  return { core: JSON.stringify(core), parts: parts.map((p, i) => JSON.stringify({ part: `${i + 1}/${parts.length}`, ver: st.ver, ...p })) };
};
const statusText = async () => {
  const st = await statusNow(); delete st.aiMs; delete st.up;
  st.job && st.job.failed && (st.job.failed = String(st.job.failed).replace(/session_\w+|[A-Z]:\\\S+/g, "-"));
  return statusSplit(st);
};
// only the PC's real degoog posts: a test server (bun test, a lane's headless copy) has no needs.json from the PC job
const statusReal = () => process.env.NODE_ENV !== "test" && !process.env.CT_NO_TIMERS && fs.existsSync(`${DIR}/needs.json`);
// Feed trust (task 111, audit B2): the ntfy topics are public (anyone can read and post), so every post on them is
// signed. Ed25519, private key only on this machine (DIR/feed-key.pem, made on first use, mode 600); the public key is
// pinned in the repo (degoog/wip/FEED-PUB.md) and runner.js drops any post that is unsigned, signed by another
// key or older than 12 h (a replayed old post). The signed bytes name the topic, so a post can't move to another one.
// Body = payload + "\n#sig v1 <ms> <public key b64url> <signature b64url>" (runner.js checks the same bytes).
const FEED_KEY = () => `${DIR}/feed-key.pem`;
let _feedKey = null;
const feedKey = () => {
  if (_feedKey) return _feedKey;
  let priv;
  try { priv = createPrivateKey(fs.readFileSync(FEED_KEY(), "utf8")); }
  catch {
    priv = generateKeyPairSync("ed25519").privateKey;
    try { fs.writeFileSync(FEED_KEY(), priv.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 }); } catch {}
  }
  const pub = createPublicKey(priv).export({ format: "jwk" }).x;
  return (_feedKey = { priv, pub });
};
export const feedSign = (topic, payload, now = Date.now()) => {
  const k = feedKey();
  const sig = edSign(null, Buffer.from(`degoog-feed-v1\n${topic}\n${now}\n${payload}`), k.priv).toString("base64url");
  return `${payload}\n#sig v1 ${now} ${k.pub} ${sig}`;
};
export const feedCheck = (topic, body, pub) => {
  const m = /^([\s\S]*)\n#sig v1 (\d+) ([\w-]{43}) ([\w-]{86})$/.exec(String(body));
  if (!m || (pub && m[3] !== pub)) return null;
  try {
    const key = createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: m[3] }, format: "jwk" });
    return edVerify(null, Buffer.from(`degoog-feed-v1\n${topic}\n${m[2]}\n${m[1]}`), key, Buffer.from(m[4], "base64url")) ? { payload: m[1], ts: +m[2], pub: m[3] } : null;
  } catch { return null; }
};
const ntfy = async (topic, payload) => {
  NTFY.log.push(Date.now()); ntfySave();
  const body = feedSign(topic, payload);
  const r = await fetch(`https://ntfy.sh/${topic}`, { method: "POST", body, signal: AbortSignal.timeout(10000) });
  if (r.status === 429) { NTFY.hit = Date.now(); ntfySave(); }
  if (!r.ok) throw new Error(`ntfy http ${r.status} ${(await r.text().catch(() => "")).slice(0, 120)}`);
};
// Quota (v237, ⚑ 2026-12-09: "ntfy http 429 daily message quota reached"): ntfy.sh allows ~250 messages a day per
// IP, shared with ⚑ pictures (09b-shots.js) and the PC's own fallback post. Before, every PC job wake forced a post
// (push=1), an engine flapping posted each flip and the -stats parts went every 30 min. Now: the status topic posts
// at once only when a key Alex/Claude act on changes (STATUS_NOW keys), anything else at most every 60 min (a force =
// only "post if changed or > 1 h old"); -stats every 6 h; task 59: gap 1 h, feed capped at FEED_DAY a rolling 24 h, a 429 pauses 3 h (ntfy resets on a rolling window,
// not at 00:00 UTC), the reason stays on /status and the PC is told not to post it from Windows either (same IP, same quota).
const STATUS_NOW = ["ver", "pageMissing", "ai", "flags", "bs", "issue", "needsPc"]; // bs (task 153): a new brainstorm report posts at once
const STATUS_GAP = 60 * 60e3; // task 59: was 20 min (72 a day)
export const statusKey = (txt) => { try { const o = JSON.parse(txt); return JSON.stringify(STATUS_NOW.map((k) => o[k] ?? null)); } catch { return txt; } };
export const statusWhen = (now, s) => {
  // -> {post: bool, at?: ms to try again}; s = {txt, last, lastKey, at, quiet, force}
  if (s.quiet && now < s.quiet) return { post: false, quiet: true };
  if (s.txt === s.last && now - s.at < (s.force ? 3600e3 : 5.5 * 3600e3)) return { post: false, same: true };
  if (statusKey(s.txt) !== s.lastKey || !s.at) return { post: true };
  if (now - s.at >= STATUS_GAP) return { post: true };
  return { post: false, at: s.at + STATUS_GAP - now };
};
const QUIET_429 = 3 * 3600e3; // ntfy's window rolls (task 59), so after a 429 try again in 3 h, not at 00:00 UTC
export const FEED_HARD = 200;
export const statusStatsFit = (used, n) => used + n + 24 <= FEED_DAY; // 24 = a day of check-ins kept free
const statusPush = async (force) => {
  statusT = 0;
  if (!statusReal()) return { ok: false, why: "test" };
  let txt = "";
  const now = Date.now();
  try {
    const s = await statusText(); txt = s.core; // first, also when nothing may be posted: it checks the waits
    if (statusPush.quiet && now < statusPush.quiet) return { ok: true, quiet: true, why: STATUS_ERR.why };
    if (NTFY.hit && now - NTFY.hit < QUIET_429) { statusPush.quiet = NTFY.hit + QUIET_429; return { ok: true, quiet: true, why: STATUS_ERR.why }; } // a picture met the 429
    // task 282: the signed check-in (one message) may go until ntfy's own ~250 a day is nearly used; the -stats parts (up to ~50
    // at once on 2026-12-26 = the whole feed budget, so no check-in could go for a day) only if they fit below FEED_DAY
    if (ntfyUsed(now) >= FEED_HARD) return { ok: true, quiet: true, why: `feed budget ${FEED_HARD}/24 h used` };
    const parts = s.parts.join("\n"), age = now - NTFY.st;
    if (parts && (age > 12 * 3600e3 || (age > 6 * 3600e3 && parts !== statusPush.stats)) && statusStatsFit(ntfyUsed(now), s.parts.length)) {
      for (const p of s.parts) await ntfy(`${STATUS_TOPIC}-stats`, p);
      statusPush.stats = parts; NTFY.st = now; ntfySave();
    }
    const w = statusWhen(now, { txt, last: statusLast, lastKey: statusPush.key, at: statusPush.at, force });
    if (!w.post) {
      if (w.at && !statusT) { statusT = setTimeout(statusPush, w.at + 1000); statusT.unref && statusT.unref(); }
      return { ok: true, txt, same: !!w.same, held: !!w.at };
    }
    await ntfy(STATUS_TOPIC, txt);
    statusLast = txt; statusPush.key = statusKey(txt); statusPush.at = now; STATUS_ERR.why = ""; STATUS_ERR.at = 0;
    return { ok: true, txt };
  } catch (e) {
    STATUS_ERR.why = String((e && (e.cause && e.cause.code ? `${e.message} (${e.cause.code})` : e.message)) || e).slice(0, 200); STATUS_ERR.at = STATUS_ERR.at || Date.now();
    if (/ntfy http 429/.test(STATUS_ERR.why)) { statusPush.quiet = now + QUIET_429; return { ok: true, quiet: true, why: STATUS_ERR.why }; }
    // one more try in a minute (a restart's first seconds can lack a network); later changes post again anyway
    if (!statusPush.retry) { statusPush.retry = setTimeout(() => { statusPush.retry = 0; statusPush(); }, 60000); statusPush.retry.unref && statusPush.retry.unref(); }
    return { ok: false, txt, signed: txt ? feedSign(STATUS_TOPIC, txt) : "", why: STATUS_ERR.why };
  }
};
statusPush.at = 0; statusPush.stats = ""; statusPush.key = ""; statusPush.quiet = 0;
// a burst of changes (several reports saved, a send and its mark) = one post a few seconds later
const statusSoon = () => { if (!statusT) { statusT = setTimeout(statusPush, 5000); statusT.unref && statusT.unref(); } };
globalThis.__ctStatusSoon = statusSoon; // engine health (11-rank.js engAdd) posts when an engine starts or stops answering
{ const t = setTimeout(statusSoon, 20000); t.unref && t.unref(); const iv = setInterval(statusSoon, 6 * 3600e3); iv.unref && iv.unref(); }
