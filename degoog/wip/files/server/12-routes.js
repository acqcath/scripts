// ----- server/12-routes.js: routes: the one route table (every /bridge call lands here) -----
// ----- Status (v106): the same health /status shows, also posted to a public ntfy feed so Claude can check degoog
// from anywhere with no step for the user (the Claude app's browser pane can't load the tailnet address). Counts,
// times and error text only, never searches. Posted when it changes (a report saved or sent, a send failing) and
// every 6 h (ntfy keeps 12 h); read with https://ntfy.sh/degoog-ct-status-8ad2948359f5/json?poll=1&since=12h (last line = now).
const STATUS_TOPIC = "degoog-ct-status-8ad2948359f5";
const statusNow = async () => {
  let ver = "";
  try { const h = fs.readFileSync(PAGE_FILE, "utf8"); const m = /\/public\/ct\/(ct\.[0-9a-f]+\.js)/.exec(h); ver = (/\/\/ clean-titles (v[\w.-]+)/.exec(m ? fs.readFileSync(`/app/src/public/ct/${m[1]}`, "utf8").slice(0, 80) : h) || [])[1] || ""; } catch {}
  const t0 = Date.now();
  let ai = false;
  try { const r = await fetch(VIS + "/health", { signal: AbortSignal.timeout(1500) }); ai = r.ok; } catch {}
  const i = flagIssue();
  return ({ ver, pageMissing: PAGE_MISSING, pers: persStatus(), seo: seoStatus(), kind: kindStatus(), eval: evalStatus(), etrial: etrialStatus(), ladder: ladderStatus(), blk: blkStatus(), probe: probeStatus(), rk: rkStatus(), rel: { ...REL }, dict: { ...DICTN }, qa: { ...QAN }, meta: mtStatus(), fill: fillStatus(), actw: actwStatus(), ai, aiMs: Date.now() - t0, flags: flagOpen().length, job: { prompt: FLAG_JOB.prompt ? new Date(FLAG_JOB.prompt).toISOString() : "", sent: FLAG_JOB.sent ? new Date(FLAG_JOB.sent).toISOString() : "", ...(FLAG_JOB.cost !== null ? { cost: FLAG_JOB.cost } : {}), ...(FLAG_JOB.chars ? { chars: FLAG_JOB.chars } : {}), ...(FLAG_JOB.why ? { failed: `${new Date(FLAG_JOB.whyAt).toISOString()} ${FLAG_JOB.why}` } : {}), ...(() => { const l = needsRead().lanes; return l.length ? { lanes: l } : {}; })() }, ...(() => { const n = needsRead(); return { ...(n.pc.length ? { needsPc: n.pc } : {}) }; })(), timing: installTiming(), issue: i ? i.text.split("\n").slice(0, 3).join(" | ").slice(0, 300) : "", up: Math.round(process.uptime()), ...(STATUS_ERR.why ? { post: `${new Date(STATUS_ERR.at).toISOString()} ${STATUS_ERR.why}` } : {}), eng: engStatus(), lead: leadStatus(), ...(hedgeStatus() ? { hedge: hedgeStatus() } : {}), typo: { ...MEANT }, speed: { hook: median(SPEED.hook), rank: median(SPEED.rank), gpu: median(SPEED.gpu), queue: median(SPEED.queue), kp: median(SPEED.kp), prod: median(SPEED.prod), n: SPEED.hook.length, glance: median(SPEED.glance), gl: `${GLANCE.ok}/${GLANCE.asked}`, glBy: { chat: median(SPEED.glChat), chatN: SPEED.glChat.length, sum: median(SPEED.glSum), sumN: SPEED.glSum.length, model: visChatName() || "" } }, spd: spdStatus() });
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
const STATUS_FIRST = ["ver", "pageMissing", "ai", "flags", "issue", "post", "needsPc", "job", "timing"];
export const statusSplit = (st) => {
  const core = {}, rest = [];
  const keys = [...STATUS_FIRST.filter((k) => k in st), ...Object.keys(st).filter((k) => !STATUS_FIRST.includes(k)).sort((a, b) => bytes(st[a] ?? null) - bytes(st[b] ?? null))];
  for (const k of keys) {
    if (st[k] === undefined) continue;
    if (bytes({ ...core, [k]: st[k] }) <= STATUS_MAX - 300) core[k] = st[k]; else rest.push(k);
  }
  const parts = [];
  let cur = {};
  const put = (k, v) => {
    const next = { ...cur, [k]: cur[k] && typeof v === "object" ? { ...cur[k], ...v } : v };
    if (bytes(next) <= STATUS_MAX - 100) { cur = next; return; }
    if (Object.keys(cur).length) { parts.push(cur); cur = {}; return put(k, v); }
    // one value too big by itself: its entries go one by one (readers merge the parts), a long string is cut
    if (v && typeof v === "object") { for (const [kk, vv] of Object.entries(v)) put(k, { [kk]: bytes(vv) > STATUS_MAX / 2 ? JSON.stringify(vv).slice(0, 1500) : vv }); }
    else cur = { [k]: String(v).slice(0, 1500) };
  };
  for (const k of rest) put(k, st[k]);
  if (Object.keys(cur).length) parts.push(cur);
  if (rest.length) core.more = rest;
  return { core: JSON.stringify(core), parts: parts.map((p, i) => JSON.stringify({ part: `${i + 1}/${parts.length}`, ver: st.ver, ...p })) };
};
const statusText = async () => {
  const st = await statusNow(); delete st.aiMs; delete st.up;
  st.job && st.job.failed && (st.job.failed = String(st.job.failed).replace(/session_\w+|[A-Z]:\\\S+/g, "-"));
  try { waitsCheck(st); } catch {}
  return statusSplit(st);
};
// only the PC's real degoog posts: a test server (bun test, a lane's headless copy) has no needs.json from the PC job
const statusReal = () => process.env.NODE_ENV !== "test" && !process.env.CT_NO_TIMERS && fs.existsSync(`${DIR}/needs.json`);
// Feed trust (task 111, audit B2): the ntfy topics are public (anyone can read and post), so every post on them is
// signed. Ed25519, private key only on this machine (DIR/feed-key.pem, made on first use, mode 600); the public key is
// pinned in the repo (degoog/wip/FEED-PUB.md) and ctl.py/status.py drop any post that is unsigned, signed by another
// key or older than 12 h (a replayed old post). The signed bytes name the topic, so a post can't move to another one.
// Body = payload + "\n#sig v1 <ms> <public key b64url> <signature b64url>" (feedverify.py checks the same bytes).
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
  NTFY.log.push(Date.now());
  const body = feedSign(topic, payload);
  const r = await fetch(`https://ntfy.sh/${topic}`, { method: "POST", body, signal: AbortSignal.timeout(10000) });
  if (r.status === 429) NTFY.hit = Date.now();
  if (!r.ok) throw new Error(`ntfy http ${r.status} ${(await r.text().catch(() => "")).slice(0, 120)}`);
};
// Quota (v237, ⚑ 2026-12-09: "ntfy http 429 daily message quota reached"): ntfy.sh allows ~250 messages a day per
// IP, shared with ⚑ pictures (09-flags.js) and the PC's own fallback post. Before, every PC job wake forced a post
// (push=1), an engine flapping posted each flip and the -stats parts went every 30 min. Now: the status topic posts
// at once only when a key Alex/Claude act on changes (STATUS_NOW keys), anything else at most every 60 min (a force =
// only "post if changed or > 1 h old"); -stats every 6 h; task 59: gap 1 h, feed capped at FEED_DAY a rolling 24 h, a 429 pauses 3 h (ntfy resets on a rolling window,
// not at 00:00 UTC), the reason stays on /status and the PC is told not to post it from Windows either (same IP, same quota).
const STATUS_NOW = ["ver", "pageMissing", "ai", "flags", "issue", "needsPc"];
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
const statusPush = async (force) => {
  statusT = 0;
  if (!statusReal()) return { ok: false, why: "test" };
  let txt = "";
  const now = Date.now();
  if (statusPush.quiet && now < statusPush.quiet) return { ok: true, quiet: true, why: STATUS_ERR.why };
  if (NTFY.hit && now - NTFY.hit < QUIET_429) { statusPush.quiet = NTFY.hit + QUIET_429; return { ok: true, quiet: true, why: STATUS_ERR.why }; } // a picture met the 429
  if (ntfyUsed(now) >= FEED_DAY) return { ok: true, quiet: true, why: `feed budget ${FEED_DAY}/24 h used (the rest is kept for pictures)` };
  try {
    const s = await statusText(); txt = s.core;
    const parts = s.parts.join("\n"), age = now - statusPush.statsAt;
    if (parts && (age > 12 * 3600e3 || (age > 6 * 3600e3 && parts !== statusPush.stats))) {
      for (const p of s.parts) await ntfy(`${STATUS_TOPIC}-stats`, p);
      statusPush.stats = parts; statusPush.statsAt = now;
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
statusPush.at = 0; statusPush.statsAt = 0; statusPush.stats = ""; statusPush.key = ""; statusPush.quiet = 0;
// a burst of changes (several reports saved, a send and its mark) = one post a few seconds later
const statusSoon = () => { if (!statusT) { statusT = setTimeout(statusPush, 5000); statusT.unref && statusT.unref(); } };
globalThis.__ctStatusSoon = statusSoon; // engine health (11-rank.js engAdd) posts when an engine starts or stops answering
{ const t = setTimeout(statusSoon, 20000); t.unref && t.unref(); const iv = setInterval(statusSoon, 6 * 3600e3); iv.unref && iv.unref(); }
// ⚑ 1796924592223 (a one-word name's card offered "How do desmo valves work?": the engines' "People also ask" can be
// about a near-miss word, and the reranker scores it as on topic). A question is kept, for the card's spare lines and
// the PAA box alike, only when it names what was searched: every word of a short search (1-3 words), at least half of
// a longer one; a word counts with a plural or possessive ending, never as a shorter or different word.
const QS_FRAME = new Set("what whats does do did is are was were the a an of how who why when where which can could mean means meaning definition define to in on for it its this that".split(" "));
const qsWords = (t) => String(t || "").toLowerCase().replace(/['\u2019]s\b/g, "").split(/[^\p{L}\p{N}]+/u).filter((w) => w && !QS_FRAME.has(w));
export const qsNames = (t, q) => {
  const qw = [...new Set(qsWords(q))], tw = new Set(qsWords(t));
  if (!qw.length) return true;
  const n = qw.filter((w) => tw.has(w) || tw.has(`${w}s`) || tw.has(`${w}es`)).length;
  return qw.length <= 3 ? n === qw.length : n * 2 >= qw.length;
};
// /relay only reaches plugin routes: the path is checked as fetch will resolve it, so `..` / `.` segments can't step
// out to Settings or any other degoog route (audit B1/SB12: `/api/plugin/x/../../api/...` passed the old regex)
export const relayPathOk = (path) => {
  const p = String(path || "").split("?")[0];
  if (!/^\/api\/plugin\/[\w.-]+\/[\w./-]*$/.test(p) || p.split("/").some((x) => x === "." || x === "..")) return false;
  try { return new URL(p, "http://127.0.0.1").pathname === p; } catch { return false; }
};
export const routes = [
  {
    // ⚑ Save: {q, type, cats, note, ctx, top: [{title, url, snippet}]} is kept until you send -> {n: how many wait}
    method: "post",
    path: "/flag",
    async handler(req) {
      let b = {};
      try { b = await req.json(); } catch {}
      const q = String(b.q || "").trim().slice(0, 300);
      if (!q) return jsonOut({ n: flagCount() });
      const F = readFlags(), now = Date.now();
      // the page sends again until it hears back (cid = that one report): never saved twice
      const cid = String(b.cid || "").slice(0, 40);
      if (cid) {
        if ((F.cids || []).includes(cid)) return jsonOut({ n: flagCount() });
        F.cids = [...(F.cids || []), cid].slice(-200);
      }
      // a report that waited for degoog keeps the time you sent it
      const at = +b.at > now - 7 * 864e5 && +b.at <= now ? +b.at : now;
      // ids stay unique even for two saves in the same millisecond
      const id = Math.max(now, ...F.list.map((f) => +f.id + 1 || 0));
      // shots: how many pictures of the screen follow (/flagshot); the report waits for them up to SHOT_WAIT
      const shotsWant = Math.max(0, Math.min(2, Math.round(+b.shots || 0)));
      F.list.push({ id, t: at, saved: now, ...(cid ? { cid } : {}), ...(shotsWant && cid ? { shotsWant } : {}), q, type: String(b.type || "web").slice(0, 40), cats: flagCats(b.cats), note: String(b.note || "").trim().slice(0, 1000), ctx: flagCtxClean(b.ctx), snap: flagSnapClean(b.snap), log: flagLogClean(b.log), glance: flagGlanceClean(b.glance), unshown: flagUnshownClean(b.unshown), srvWhy: flagSrvWhy(WHY),
        page: (Array.isArray(b.page) ? b.page : []).slice(0, 60).map((x) => String(x || "").slice(0, 180)).filter(Boolean),
        top: (Array.isArray(b.top) ? b.top : []).slice(0, 10).map((r) => ({ ai: r && r.ai !== null && r.ai !== "" && Number.isFinite(+r.ai) ? Math.max(0, Math.min(1, +r.ai)) : null, title: String((r && r.title) || "").slice(0, 200), url: String((r && r.url) || "").slice(0, 500), snippet: String((r && r.snippet) || "").slice(0, 300) })).filter((r) => /^https?:\/\//.test(r.url)) });
      if (F.list.length > 500) { F.list = F.list.slice(-500); shotPrune(F.list); }
      saveFlags(); pcWrite(); statusSoon();
      // its pictures didn't all come: it goes without them once SHOT_WAIT is over (the PC's watcher wakes on pc.json)
      if (shotsWant && cid) { const w = setTimeout(() => pcWrite(), SHOT_WAIT + 500); if (w.unref) w.unref(); }
      return jsonOut({ n: flagCount() });
    },
  },
  {
    // One part of a ⚑'s picture of the screen (page/06 shotSend): {cid, state, i, n, part, w, h, ms} or {cid, state, err}
    method: "post",
    path: "/flagshot",
    async handler(req) {
      let b = {};
      try { b = await req.json(); } catch {}
      const F = readFlags(), r = shotPart(F, b);
      if (r === "done") { saveFlags(); pcWrite(); }
      // unknown report (already pruned) or a bad part: answered as done, so the page doesn't keep sending it
      return jsonOut({ ok: true, ...(r && r !== "done" ? { why: r } : {}) });
    },
  },
  {
    // ⚑ What's waiting: {flags, issue: the updater's last problem}; ?sent=1 (the Send tap) marks it all as sent
    method: "post",
    path: "/flags",
    async handler(req) {
      // a report still waiting for its pictures (at most SHOT_WAIT) isn't sent yet
      const open = flagOpen().filter((f) => flagReady(f)), i = flagIssue();
      // The PC job's reason a send failed (v106): shown on /status, so a check from any device sees it (no PC log)
      const why = new URL(req.url).searchParams.get("why");
      if (why !== null) { FLAG_JOB.why = String(why).slice(0, 300); FLAG_JOB.whyAt = Date.now(); statusSoon(); return jsonOut({ ok: true }); }
      if (new URL(req.url).searchParams.get("sent") === "1") {
        // only what the prompt carried (ids=..., issue=1): a ⚑ saved while it was being sent, or one left out to fit,
        // stays waiting for the next send; no ids = an old job: everything
        const sp = new URL(req.url).searchParams, F = readFlags(), now = Date.now();
        FLAG_JOB.sent = now; FLAG_JOB.why = "";
        // what that send cost (the PC passes claude -p's total_cost_usd) and how long its prompt was, on /status as
        // job.cost / job.chars, so report-token trims are based on numbers
        const cost = parseFloat(sp.get("cost")); FLAG_JOB.cost = Number.isFinite(cost) && cost >= 0 ? Math.round(cost * 1e4) / 1e4 : null; FLAG_JOB.chars = FLAG_JOB.pchars;
        const ids = sp.has("ids") ? new Set(String(sp.get("ids")).split(",").filter(Boolean).map(Number)) : null;
        for (const f of F.list) if (!f.handed && (!ids || ids.has(+f.id))) f.handed = now;
        if (i && (!ids || sp.get("issue") === "1")) F.issueAt = i.t;
        saveFlags(); pcWrite(); statusSoon();
        return jsonOut({ flags: [], issue: "" });
      }
      // The PC's job (../autoupdate-job.ps1 SendReports): the prompt itself, with no " or \ in it, because
      // Windows PowerShell mangles those in arguments to programs
      const send = flagDue(open, i);
      if (new URL(req.url).searchParams.get("prompt") === "1") { FLAG_JOB.prompt = Date.now();
        // each picture as an encrypted ntfy link + key (uploaded once per 2 h; a failure is named in the prompt instead)
        const withShots = [];
        for (const f of open) withShots.push(f.shots && Object.keys(f.shots).length ? { ...f, links: await shotLinks(f, shotPut) } : f);
        const pk = flagPick(withShots, i ? i.text : ""), prompt = (pk.text + (installTiming() ? "\nLast install " + installTiming() : "")).replace(/["\\]/g, "'"); FLAG_JOB.pchars = prompt.length; return jsonOut({ n: pk.ids.length + (i ? 1 : 0), more: open.length - pk.ids.length, issue: !!i, ids: pk.ids.join(","), send, prompt }); }
      return jsonOut({ flags: open, issue: i ? i.text : "", send });
    },
  },
  {
    // "Fixed" note: reports the installed version fixed, told once (whichever device asks first) -> {items: [{ver, what}]}
    method: "post",
    path: "/fixednews",
    async handler() {
      const F = readFlags(), n0 = F.list.length, items = fixedNews(F.list, CT_FIXED);
      F.list = flagPrune(F.list); shotPrune(F.list);
      if (items.length || F.list.length !== n0) saveFlags();
      return jsonOut({ items });
    },
  },
  {
    // Image AI: {q, u: [image addresses]} -> {p: [0..1 or null]} (how well each picture shows the search)
    method: "post",
    path: "/vis",
    async handler(req) {
      let b = {};
      try { b = await req.json(); } catch {}
      const q = meanQual(String(b.q || "").slice(0, 200), "images", 1), urls = Array.isArray(b.u) ? b.u.slice(0, 300).map(String) : [];
      const j = await vis("/score", { q, urls, budget: 1.6 }, 2500);
      return jsonOut(j && Array.isArray(j.p) ? { p: j.p, ms: j.ms, d: j.device } : { p: null });
    },
  },
  {
    // One-look health for Claude (one JS call in the browser pane, since each pane action needs the user's approval):
    // {ver, pageMissing, ai, aiMs, flags, timing, issue, up}
    method: "get",
    path: "/status",
    async handler(req) {
      // ?push=1 (the PC job after each run, v111): post now and say how it went; a failure -> the job posts `txt` itself
      const sp = new URL(req.url).searchParams;
      if (sp.get("push") === "1") return jsonOut(await statusPush(true));
      return jsonOut(await statusNow());
    },
  },
  {
    // What this search needs: {n: {f, n, b, ms, cut}} (null when the AI is off); one batched GPU pass, cached per search
    method: "get",
    path: "/needs",
    async handler(req) {
      const q = String(new URL(req.url).searchParams.get("q") || "").trim().slice(0, 300), n = await needsFor(q);
      if (!n) return jsonOut({ n: null });
      if (!SHOW_LEARN()) return jsonOut({ n: { ...n, cut: cutNow() } });
      const ar = layoutArms(n, q); // F6: each rule that would act is on or off for this search by its own A/B record
      learnSearch(q, n, Date.now(), aiAsk, ar).catch(() => {}); // never waited on: the search goes on at once
      return jsonOut({ n: { ...(ar.N === 0 ? n : learnNudge(n)), cut: ar.C === 0 ? null : cutNow() } });
    },
  },
  {
    // A link opened from the results (M5): {q, k: block kind} -> {ok}
    method: "get",
    path: "/seen",
    async handler(req) { const p = new URL(req.url).searchParams; return jsonOut({ ok: SHOW_LEARN() && learnOpen(String(p.get("q") || "").trim().slice(0, 300), String(p.get("k") || "")) }); },
  },
  {
    // Answer card in a shape (M4): body {q, k: steps|compare|timeline|chart, r: [{t, s, u}]} -> {a: shaped answer or null}
    method: "post",
    path: "/shape",
    async handler(req) { let b = {}; try { b = await req.json(); } catch {} const q = String(b.q || "").trim().slice(0, 300); return jsonOut({ a: q ? (await shapeFor(q, String(b.k || ""), resIn(b))) || null : null }); },
  },
  {
    // Ask AI from the glance card (v140): body {q, a, c, h, r} -> {a: answer text or null}
    method: "post",
    path: "/askai",
    async handler(req) { let b = {}; try { b = await req.json(); } catch {} return jsonOut({ a: (await askFor(b)) || null }); },
  },
  {
    // At a glance (v186): body {q, r} -> {a: {name, type, facts: [{k, v}], src: [result indexes]} or null}
    method: "post",
    path: "/glance",
    // v217 (NEXT task 19): a miss here means the page shows the AI summary next (09-answers glanceAsk -> snipAI), so
    // the summary starts now, for the same search and results the page's own /sumai sends (that ask then joins this
    // run, cached per search + results) instead of after the page got the miss and asked again
    async handler(req) {
      let b = {}; try { b = await req.json(); } catch {}
      const a = (await glanceFor(b)) || null;
      if (!a) sumFor(b).catch(() => {});
      return jsonOut({ a });
    },
  },
  {
    // The snippet's ✦ AI switch (v161): body {q, r} -> {a: the search answered in up to 3 sentences, or null}
    method: "post",
    path: "/sumai",
    async handler(req) { let b = {}; try { b = await req.json(); } catch {} return jsonOut({ a: (await sumFor(b)) || null }); },
  },
  {
    // v282 (task 42): the AI answer, streamed by long poll (the command bridge can't stream). Body {q, r, n, f?, h?,
    // base?} -> {t: the text shown so far, d: 1 when done, x: 1 = no answer (Load again), s: size}; waits up to 8 s for
    // more than n characters
    method: "post",
    path: "/aiw",
    async handler(req) { let b = {}; try { b = await req.json(); } catch {} return jsonOut(await aiwPoll(b)); },
  },
  {
    // Contested check (M4): body {q, r: [{t, s, u}]} -> {d: {split, a: {claim, src}, b: {claim, src}} or null}
    method: "post",
    path: "/sides",
    async handler(req) { let b = {}; try { b = await req.json(); } catch {} const q = String(b.q || "").trim().slice(0, 300); return jsonOut({ d: q ? (await sidesFor(q, resIn(b))) || null : null }); },
  },
  {
    // Search time (self-check): median ms the hook added per search, the reranker's median run, the wait in use
    method: "get",
    path: "/speed",
    async handler() { return jsonOut({ hook: median(SPEED.hook), rank: median(SPEED.rank), gpu: median(SPEED.gpu), queue: median(SPEED.queue), n: SPEED.hook.length, wait: rankWait(SPEED.rank) }); },
  },
  {
    // First-screen cutoff sample from the page: {w: worth of the last result on its first screen} -> {cut: median}
    method: "get",
    path: "/cut",
    async handler(req) { cutAdd(new URL(req.url).searchParams.get("w")); return jsonOut({ cut: cutNow() }); },
  },
  {
    // Answer AI: {q, d: [passages]} -> {s: [0..1 or null]} (how well each passage answers the question)
    method: "post",
    path: "/rank",
    async handler(req) {
      let b = {};
      try { b = await req.json(); } catch {}
      const j = await vis("/rank", { q: String(b.q || "").slice(0, 300), docs: Array.isArray(b.d) ? b.d.slice(0, 96).map(String) : [] }, 3000);
      return jsonOut(j && Array.isArray(j.s) ? { s: j.s } : { s: null });
    },
  },
  {
    // Image AI: {u: opened image, us: others} -> {sim: [-1..1 or null]} (how alike they look)
    method: "post",
    path: "/near",
    async handler(req) {
      let b = {};
      try { b = await req.json(); } catch {}
      const j = await vis("/near", { url: String(b.u || ""), urls: Array.isArray(b.us) ? b.us.slice(0, 300).map(String) : [], budget: 1 }, 1800);
      return jsonOut(j && Array.isArray(j.sim) ? { sim: j.sim } : { sim: null });
    },
  },
  {
    method: "get",
    path: "/fix",
    async handler(req) {
      const u = new URL(req.url);
      const q = (u.searchParams.get("q") || "").slice(0, 200);
      if (u.searchParams.get("keep")) { keep(q); keepOnce(q); _fix.clear(); _fixRun.clear(); }
      if (u.searchParams.get("acc")) { accept(u.searchParams.get("acc").slice(0, 200), q); _fix.clear(); _fixRun.clear(); }
      const { fix, words, dym, via } = await check(q);
      const seen = new Set([norm(q), norm(fix || q)]);
      // Several suggestions that are the same search plus a different place ("... in hull", "... in surin") are a
      // list of other people's towns, not related searches: that whole group goes ("near me" stays)
      const all = (await suggestions(fix || q)).map(norm).filter((x) => x && !seen.has(x) && seen.add(x));
      const placeKey = (x) => { const m = /^(.+?) (in|at|near|from) (\S+(?: \S+){0,2})$/.exec(x); return m && m[3] !== "me" ? `${m[1]} ${m[2]}` : null; };
      const groups = new Map();
      for (const x of all) { const k = placeKey(x); if (k) groups.set(k, (groups.get(k) || 0) + 1); }
      const related = all.filter((x) => { const k = placeKey(x); return (!k || groups.get(k) < 2) && relKeep(fix || q, x); }).slice(0, 8);
      if (u.searchParams.get("w") && !probeKind(q)) { if (related.length) REL.n++; if (u.searchParams.get("rel")) REL.click++; ctrSave(); }
      return new Response(JSON.stringify({ fix, words, dym, via, related }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    method: "get",
    path: "/qs",
    async handler(req) {
      const q = (new URL(req.url).searchParams.get("q") || "").slice(0, 200);
      let qs = [], sc = null;
      try { if (!skip(norm(q))) qs = (await questions(q)).filter((t) => qsNames(t, q)); } catch {}
      // v199: each question's fit to the search on the results' own scale (the answer AI, same as ctRel), so the page
      // places the box by the same worth rule as every box (page/08 placeAt); no AI in time = no scores (old place)
      if (qs.length) try { const j = await vis("/rank", { q, docs: qs }, 1200); if (j && Array.isArray(j.s) && j.s.length === qs.length) sc = j.s; } catch {}
      return new Response(JSON.stringify(sc ? { q: qs, s: sc } : { q: qs }), { headers: { "Content-Type": "application/json", "Cache-Control": qs.length ? "private, max-age=3600" : "no-store" } });
    },
  },
  {
    // Another plugin's request the iPhone couldn't send (AI Summary...): made here inside degoog, answer sent back whole
    method: "post",
    path: "/relay",
    async handler(req) {
      let j = {};
      try { j = await req.json(); } catch {}
      const path = String(j.path || "");
      if (!relayPathOk(path)) return new Response("bad path", { status: 400 });
      const post = j.method === "POST";
      try {
        const r = await fetch(`http://127.0.0.1:${Number(process.env.DEGOOG_PORT) || 4444}${path}`, { method: post ? "POST" : "GET", headers: j.type ? { "Content-Type": String(j.type) } : {}, body: post ? String(j.body ?? "") : undefined, signal: AbortSignal.timeout(90000) });
        return new Response(JSON.stringify({ status: r.status, type: r.headers.get("content-type") || "", text: await r.text() }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
      } catch (e) {
        return new Response(JSON.stringify({ status: 502, type: "text/plain", text: String(e) }), { headers: { "Content-Type": "application/json" } });
      }
    },
  },
  {
    // Your site choices (Prefer / Lower / Hide), read from degoog's own block and score lists: domains only. The
    // page keeps a copy, so the next page knows before paint which sites skip the 2-per-site limit. Read-only:
    // changes go through degoog's Settings routes with your Settings sign-in, never through here.
    method: "get",
    path: "/sites",
    handler: () => {
      let block = "", score = "";
      const data = process.env.DEGOOG_DATA_DIR || `${process.cwd()}/data`;
      try {
        const j = JSON.parse(fs.readFileSync(process.env.DEGOOG_SEARCH_LISTS_FILE || `${data}/search/search-lists.json`, "utf8"));
        block = typeof j.domainBlockList === "string" ? j.domainBlockList : ""; score = typeof j.domainScoreList === "string" ? j.domainScoreList : "";
      } catch {
        try { const s = JSON.parse(fs.readFileSync(`${data}/server-settings.json`, "utf8")).settings || {}; block = String(s.domainBlockList || ""); score = String(s.domainScoreList || ""); } catch {}
      }
      const sites = sitesFromLists(block, score);
      mirrorTo(sites);
      return new Response(JSON.stringify({ sites, auto: autoList().filter((d) => sites[d] === "lower"), seo: SEO_ON, ai: aiWith(aiStatus(data)), flags: flagCount(), flagDue: flagDue(flagOpen(), flagIssue()), fx: readFx().rates ? { date: FX.date, rates: FX.rates } : null, fold: foldLine() }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // Self-check only: why the last lookup of each kind came back empty (feature reasons, never search words)
    method: "get",
    path: "/why",
    handler: () => new Response(JSON.stringify({ why: WHY }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }),
  },
  {
    method: "get",
    path: "/wd",
    async handler(req) {
      const u = new URL(req.url).searchParams;
      const d = await wdFor(u.get("f") || "", u.get("s") || "", u.get("s2") || "");
      return new Response(JSON.stringify({ d }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    method: "get",
    path: "/product",
    // Product panel (M6): ?q=search&u=top result addresses (| separated, at most 6) -> {v: merged product or null}
    async handler(req) {
      const sp = new URL(req.url).searchParams, q = (sp.get("q") || "").trim().slice(0, 300);
      const us = (sp.get("u") || "").split("|").map((x) => x.trim()).filter((x) => /^https?:\/\//.test(x)).slice(0, 6);
      // + src: the glance card for a repo/package/paper among the top results (srcFor), which takes the card's place
      if (!q || !us.length) return jsonOut({ v: null, src: null });
      // task 69: the results hook's run for this search when there is one (prodBundle), so the card is the same either way
      return jsonOut(await prodBundle(q, async () => {
        const [v, src] = await Promise.all([productFor(q, us), srcFor(us).catch(() => null)]);
        return { v, src, ld: ldFor(q) }; // v220: + a top page's JSON-LD kind card (recipe, film, book, app, shop)
      }));
    },
  },
  {
    method: "get",
    path: "/qv",
    async handler(req) {
      const u = (new URL(req.url).searchParams.get("u") || "").slice(0, 2000);
      return new Response(JSON.stringify({ v: u ? await qvFor(u) : null }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    method: "post",
    path: "/qvs",
    async handler(req) {
      let u = [];
      try { const j = await req.json(); if (Array.isArray(j.u)) u = j.u.filter((x) => typeof x === "string" && x.length < 2000); } catch {}
      return new Response(JSON.stringify({ s: await starsFor(u) }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    method: "get",
    path: "/arch",
    async handler(req) {
      const p = new URL(req.url).searchParams;
      return new Response(JSON.stringify({ a: await archFind((p.get("u") || "").slice(0, 2000), p.get("pw") === "1") }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // task 69 slice 10 (i): the scores of this search's own rank run, for a first load that missed rankWait (page/02 relLate)
    method: "get",
    path: "/rel",
    async handler(req) {
      const g = await relBundle((new URL(req.url).searchParams.get("q") || "").slice(0, 300));
      return jsonOut({ r: g ? g.u.map((u, i) => [u, g.rel[i]]).filter((x) => typeof x[1] === "number") : null });
    },
  },
  {
    // task 69 slice 9: a search's video channels the results didn't carry, waited for (server/11 chFor, page/03 vidLate)
    method: "get",
    path: "/ch",
    async handler(req) {
      return jsonOut({ ch: await chFor((new URL(req.url).searchParams.get("ids") || "").split(",").slice(0, 60)) });
    },
  },
  {
    method: "get",
    path: "/kp",
    async handler(req) {
      const sp = new URL(req.url).searchParams, q = (sp.get("q") || "").slice(0, 100), id = sp.get("id") || "";
      return new Response(JSON.stringify({ kp: id ? await kpById(id) : await kpBundle(q, () => kpFor(q)) }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // Round 2 rule 5 (task 41): "X vs Y" -> both things' cards (the same cached kpFor as each name's own card), asked at
    // once; the page builds the compare card from them (answers.js kpCompare) or leaves the spot to the AI answer
    method: "get",
    path: "/kpvs",
    async handler(req) {
      const sp = new URL(req.url).searchParams, a = (sp.get("a") || "").slice(0, 80), b = (sp.get("b") || "").slice(0, 80);
      const strip = (v) => { if (!v) return null; const { alts, cards, ms, res, ...c } = v; return c.qid && c.title ? c : null; };
      const [x, y] = a && b ? await Promise.all([kpFor(a).catch(() => null), kpFor(b).catch(() => null)]) : [null, null];
      return jsonOut({ a: strip(x), b: strip(y) });
    },
  },
  {
    // M2b: this tab's earlier searches (newest first, sent by the page, kept nowhere) pick the search's meaning
    method: "get",
    path: "/ctx",
    async handler(req) {
      const sp = new URL(req.url).searchParams, q = (sp.get("q") || "").slice(0, 100);
      let p = []; try { p = JSON.parse(sp.get("p") || "[]"); } catch {}
      p = Array.isArray(p) ? p.map((x) => String(x || "").slice(0, 200)).filter(Boolean).slice(0, 16) : [];
      const kp = q && p.length ? await kpFor(q) : null;
      return jsonOut({ pick: kp && kp.alts ? await ctxFor(q, p, kp.alts.slice(0, 64 - 1 - p.length)) : "" });
    },
  },
  {
    method: "get",
    path: "/sports",
    async handler(req) {
      const q = (new URL(req.url).searchParams.get("q") || "").slice(0, 100);
      return new Response(JSON.stringify({ g: await sportsFor(q) }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // Round 5 weather card (task 85): the place words only; resolved and forecast on this server (server/05-wx)
    method: "get",
    path: "/wx",
    async handler(req) {
      const p = (new URL(req.url).searchParams.get("p") || "").slice(0, 80);
      return new Response(JSON.stringify({ w: await wxFor(p) }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // Round 5 package card (task 85): the registry and the package name only (server/05-pkg)
    method: "get",
    path: "/pkg",
    async handler(req) {
      const p = new URL(req.url).searchParams;
      return new Response(JSON.stringify({ p: await pkgFor(p.get("e") || "", p.get("n") || "") }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // Round 5 flight card (task 85): the flight number only, with the key from Settings (server/05-flt)
    method: "get",
    path: "/flt",
    async handler(req) {
      const p = new URL(req.url).searchParams;
      return new Response(JSON.stringify({ f: await fltFor(p.get("n") || "") }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // Round 5 dictionary card (task 85): the word only (a search that asks about it); Wiktionary, cached forever (server/05-dict)
    method: "get",
    path: "/dict",
    async handler(req) {
      const w = (new URL(req.url).searchParams.get("w") || "").slice(0, 60);
      return new Response(JSON.stringify({ d: await dictFor(w) }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // its pronunciation, on a tap only: fetched here, sent as base64 (the page plays it from a blob)
    method: "get",
    path: "/dicta",
    async handler(req) {
      const f = (new URL(req.url).searchParams.get("f") || "").slice(0, 200);
      return new Response(JSON.stringify({ a: await dictAudio(f) }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // The currency card's chart (task 85): one pair and range out of the ECB history kept here (no search words)
    method: "get",
    path: "/fxh",
    async handler(req) {
      const u = new URL(req.url).searchParams;
      let t;
      await Promise.race([fxHist(), new Promise((ok) => { t = setTimeout(ok, 8000); })]);
      clearTimeout(t);
      const pts = fxSeries((u.get("f") || "").toUpperCase(), (u.get("t") || "").toUpperCase(), u.get("r") || "30d");
      return new Response(JSON.stringify({ pts }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // Round 5 stock card (task 85): the name/ticker words + a range chip; resolved here, only the symbol goes to Yahoo
    method: "get",
    path: "/stk",
    async handler(req) {
      const u = new URL(req.url).searchParams, r = u.get("r") || "1d";
      return new Response(JSON.stringify({ s: await stkFor((u.get("p") || "").slice(0, 60), r) }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    method: "get",
    path: "/cmu",
    async handler(req) {
      const id = (new URL(req.url).searchParams.get("id") || "").replace(/^(\d{2})(\d{3})$/, "$1-$2");
      return new Response(JSON.stringify({ c: await cmuFor(id) }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    method: "get",
    path: "/eol",
    async handler(req) {
      const p = (new URL(req.url).searchParams.get("p") || "").toLowerCase();
      const cycles = await eolFor(p);
      return new Response(JSON.stringify({ cycles }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // AI-image sites for the Images tab: the whole list only when the page's copy (v) is out of date
    method: "get",
    path: "/aiimg",
    handler(req) {
      const a = readAi(), v = new URL(req.url).searchParams.get("v") || "";
      const body = !a.list.length ? { v: "" } : v === a.v ? { v } : { v: a.v, list: a.list };
      return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    },
  },
  {
    // Anti-SEO signs from one search (see seoReport); answers at once, the counting happens after
    method: "post",
    path: "/seo",
    async handler(req) {
      let t = "";
      try { t = await req.text(); } catch {}
      if (t.length < 20000) seoReport(t);
      return new Response(null, { status: 204 });
    },
  },
  {
    // M5: Settings > Browser history links here: import a history file, delete everything Personalized results kept
    method: "get",
    path: "/history",
    handler: () => new Response(histPage(), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }),
  },
  {
    method: "get",
    path: "/history.json",
    handler: () => jsonOut({ on: PERSONAL, searches: persCount().s, imported: PERSONAL ? histCount() : 0 }),
  },
  {
    method: "post",
    path: "/import",
    // X-CT required: a custom header needs a CORS preflight, so another website can't post here from your browser
    async handler(req) { if (!req.headers.get("X-CT")) return jsonOut({ ok: false }); let b = null; try { b = new Uint8Array(await req.arrayBuffer()); } catch {} return jsonOut(b && b.length ? await histImport(b) : { ok: false, why: "format" }); },
  },
  {
    method: "post",
    path: "/delete",
    async handler(req) { if (!req.headers.get("X-CT")) return jsonOut({ ok: false }); await persDrop(); return jsonOut({ ok: true }); },
  },
  {
    // M4: a page you kept twice for these words, for the search box's suggestions while you type them (on only)
    method: "get",
    path: "/refind",
    handler: (req) => jsonOut(persRefind(new URL(req.url).searchParams.get("q") || "")),
  },
  {
    // Personalized results (M1): a result opened / back on the results, from the page; kept only when it's on
    method: "post",
    path: "/rec",
    async handler(req) { let t = ""; try { t = await req.text(); } catch {} return jsonOut({ ok: t.length < 4000 && recEvent(t) }); },
  },
  {
    method: "get",
    path: "/prefs",
    handler: () => new Response(JSON.stringify(SHOW), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }),
  },
  {
    // v213 (task 19): one search's timings as the page saw them (page/04 spdMark), numbers only, never the search
    method: "post",
    path: "/spd",
    async handler(req) { let b = {}; try { b = await req.json(); } catch {} return jsonOut({ ok: spdPage(b) }); },
  },
  {
    // v207 (task 14): where the intent's best result landed on the page: ?q, body {s: [[address...] per result/box]}
    method: "post",
    path: "/rkp",
    async handler(req) { let b = {}; try { b = await req.json(); } catch {} const q = String(new URL(req.url).searchParams.get("q") || "").trim().slice(0, 300); return jsonOut({ ok: !!q && rkPage(q, b && b.s, b && b.h) }); },
  },
  {
    // Page-load timings from the page (milliseconds only), last 60 kept in perf.json for the installer's self-check
    method: "post",
    path: "/perf",
    async handler(req) {
      try {
        const j = await req.json();
        const num = (o) => (o && typeof o === "object" ? Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[a-z]{2,10}$/.test(k) && (typeof v === "number" || typeof v === "boolean" || (k === "type" && typeof v === "string" && v.length < 20)))) : null);
        const e = { t: Date.now(), dev: j.dev === "phone" ? "phone" : "pc", nav: num(j.nav), search: num(j.search) };
        let list = [];
        try { list = JSON.parse(fs.readFileSync(`${DIR}/perf.json`, "utf8")); } catch {}
        list = (Array.isArray(list) ? list : []).concat([e]).slice(-60);
        fs.writeFileSync(`${DIR}/perf.json`, JSON.stringify(list));
      } catch {}
      return new Response(null, { status: 204 });
    },
  },
  {
    method: "post",
    path: "/learn",
    async handler(req) {
      try {
        const j = await req.json();
        if (Array.isArray(j.t)) learn(j.t.filter((x) => typeof x === "string").map((x) => x.slice(0, 300)));
      } catch {}
      return new Response(null, { status: 204 });
    },
  },
  {
    // A YouTube video's own still (every video has hqdefault), signed for degoog's image proxy; the page asks only
    // for video cards whose result came without a working picture. Only an 11-character video id is accepted.
    method: "get",
    path: "/yt",
    handler(req) {
      const id = new URL(req.url).searchParams.get("id") || "";
      if (!/^[\w-]{11}$/.test(id)) return new Response("bad id", { status: 400 });
      if (!_sign) return new Response("not ready", { status: 503 });
      return new Response(null, { status: 302, headers: { Location: _sign(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`), "Cache-Control": "public, max-age=86400" } });
    },
  },
  {
    method: "get",
    path: "/hd",
    handler(req) {
      const src = new URL(req.url).searchParams.get("src") || "";
      let inner = src;
      let sig = "";
      if (src.includes("/api/proxy/image")) {
        const p = new URLSearchParams(src.split("?")[1] || "");
        inner = p.get("url") || "";
        sig = p.get("sig") || "";
      }
      if (!_sign) return new Response("not ready: restart degoog after enabling the plugin", { status: 503 });
      // Brave thumbnails can point anywhere, so only follow ones degoog itself signed for a real result
      if (/^https?:\/\/imgs\.search\.brave\.com\//i.test(inner)) {
        const want = new URLSearchParams((_sign(inner).split("?")[1]) || "").get("sig");
        if (!sig || sig !== want) return new Response("unsigned", { status: 403 });
      }
      const w = Math.min(1280, Math.max(160, parseInt(new URL(req.url).searchParams.get("w") || "1280", 10) || 1280));
      const better = upgrade(inner, w); // only as big as the picture is shown, so phones get small files
      if (!better) return new Response("no upgrade", { status: 404 });
      return new Response(null, { status: 302, headers: { Location: _sign(better), "Cache-Control": "public, max-age=86400" } });
    },
  },
];

export default {
  isClientExposed: false,
  name: "Clean Titles & HD Thumbnails",
  description: (PAGE_MISSING ? "Run the installer again: a degoog update removed this plugin's page part, so it is off on the results page until then. " : "") + "Google-style result titles, and sharper news and video thumbnails.",
  trigger: "cleantitles",
  aliases: ["ct"],
  settingsSchema: [
    { key: "showSitelinks", label: "Sitelinks", type: "toggle", default: true, description: "The top result's other pages as links under it." },
    { key: "showDiscussions", label: "Discussions and forums", type: "toggle", default: true, description: "Reddit, Stack Overflow and forum threads from your results in one box." },
    { key: "showVideos", label: "Videos", type: "toggle", default: true, description: "Video results as a row of cards." },
    { key: "showTopStories", label: "Top stories", type: "toggle", default: true, description: "Fresh news cards when your results look like news (one extra News search)." },
    { key: "showAnswers", label: "Instant answers", type: "toggle", default: true, description: "One answer above the results: sums, conversions, currency, tracking numbers, versions, facts, CMU courses, scores." },
    { key: "flightKey", label: "Flight status key", type: "password", secret: true, default: "", description: "Your AeroDataBox key from RapidAPI (free plan). With it, a flight number (\"UA 123\") shows status, times and gates; only the flight number is sent. Empty: no flight card." },
    { key: "showKnowledge", label: "Knowledge panel", type: "toggle", default: true, description: "About a person, place or thing, when your results include its encyclopedia article (replaces degoog's Wikipedia card)." },
    { key: "showMeanings", label: "Other meanings", type: "toggle", default: true, description: "A line offering a word's other meanings when all your results are about one of them." },
    { key: "showImagesRow", label: "Images row", type: "toggle", default: true, description: "A row of pictures for searches that clearly want them (one extra Images search, usually from degoog's cache)." },
    { key: "plainLists", label: "Plain lists for type and site searches", type: "toggle", default: true, description: "Searches naming a type (pdf, reddit, recipe…) or a site get a plain list, official docs first for programming." },
    { key: "showPaywall", label: "Paywall tag", type: "toggle", default: true, description: "The word \"Paywall\" on results from subscription sites." },
    { key: "showQuickView", label: "Quick view", type: "toggle", default: true, description: "In each result's menu: the page's recipe, steps, facts or first paragraphs, read by your server when you tap." },
    { key: "showStars", label: "Ratings on recipe and review results", type: "toggle", default: true, description: "Rating and time on the first results' source line (your server reads those pages after the results are drawn)." },
    { key: "showArchive", label: "Archived copy", type: "toggle", default: true, description: "In each result's menu: open a saved copy (archive.today, Wayback Machine, Ghostarchive), looked up when you tap." },
    { key: "sites", label: "Sites", type: "list", addLabel: "Add a site", description: "Hide: never shown. Same list as Show / Hide in each result's menu, kept in degoog's own block list. Results come in Google's order (task 88): sites you once set to Prefer or Lower stay saved in degoog's score list but no longer move anything.", itemSchema: [{ key: "site", label: "Site", type: "text", placeholder: "example.com" }, { key: "choice", label: "Choice", type: "select", options: ["hide", "normal"], optionLabels: ["Hide", "Show"], default: "hide" }] },
    { key: "autoLower", label: "Lower SEO junk automatically", type: "toggle", default: true, description: "Results that are copies of another result, or stale \"best 20XX\" lists move down, and so do sites on public anti-SEO lists. With Personalized results on, a site that shows these signs on most of its recent appearances is lowered on every search, and goes back by itself when it stops. Never hidden; Hide in a result's menu always wins." },
    { key: "personal", label: "Personalized results", type: "toggle", default: false, description: "Off: nothing about your searches is kept after you close the tab, and every feature works from the page in front of you. On: this server (and only this server) keeps your searches and the results you open, so the typo fixer learns names you use, the layout learns which boxes solve your searches, and SEO junk sites are lowered for good. Turning it off deletes all of it." },
    { key: "personalHistory", label: "Browser history", type: "info", visibleWhen: { key: "personal", equals: "true" }, description: "[Import browser history, or delete everything kept](/api/plugin/clean-titles/history)" },
  ],
  configure(s) {
    sitesFromSettings(s ? s.sites : undefined);
    SEO_ON = !(s && (s.autoLower === false || s.autoLower === "false"));
    const off = (k) => !!s && (s[k] === false || s[k] === "false");
    // Personalized results (M1): one switch for everything that keeps data from your searches, default off
    const on = !!s && (s.personal === true || s.personal === "true");
    SHOW = { sl: !off("showSitelinks"), forum: !off("showDiscussions"), video: !off("showVideos"), news: !off("showTopStories"), ans: !off("showAnswers"), kp: !off("showKnowledge"), img: !off("showImagesRow"), qv: !off("showQuickView"), arch: !off("showArchive"), mean: !off("showMeanings"), stars: !off("showStars"), plain: !off("plainLists"), pw: !off("showPaywall"), pers: on, flt: fltKeySet(s && s.flightKey) };
    // Off deletes what it fed (also once after the upgrade: the old switches' data and the auto-Lowered sites);
    // a moment later, so degoog has finished loading the plugin
    if (process.env.CT_NO_TIMERS) persSet(on).catch(() => {});
    else { PERSONAL = on; const t = setTimeout(() => persSet(on).catch(() => {}), 2000); if (t.unref) t.unref(); }
    if (on === LEARN) return;
    LEARN = on;
    if (on) { if (loaded) readLearned(); } else { dirty = false; learned = EMPTY(); }
    _fix.clear();
  },

  init(ctx) {
    // degoog keeps a command's settings under "<folder>-command"
    if (ctx && ctx.id) SID = /-command$/i.test(ctx.id) ? String(ctx.id).toLowerCase() : `${String(ctx.id).toLowerCase()}-command`;
    if (ctx && ctx.dir) DIR = ctx.dir;
    if (ctx && typeof ctx.signProxyUrl === "function") _sign = ctx.signProxyUrl;
    if (ctx && typeof ctx.fetch === "function") _fetch = ctx.fetch;
    try { if (!process.env.CT_NO_TIMERS) { const m = setTimeout(() => mtHook(), 1500); if (m.unref) m.unref(); } } catch {} // task 44
    try { ctrLoad(); } catch {} // v205: ladder/blocked-site counts survive restarts (server/16-probe.js)
    if (!process.env.CT_NO_TIMERS) { aiSchedule(); fxSchedule(); trendSchedule(); evalSchedule(); seoListSchedule(); const t = setTimeout(() => ensureData(), 90000); if (t.unref) t.unref();
      // First search after a restart: read the typo fixer's word lists now (off the request path) instead of on it
      const p = setTimeout(() => { try { load(); } catch {} }, 500); if (p.unref) p.unref();
      // pc.json at start, so reports waiting from before a restart are sent
      const w = setTimeout(() => { try { pcListen(); pcWrite(); } catch {} }, 1000); if (w.unref) w.unref(); }
  },

  // Bridge: the page reaches the routes above through degoog's command address (/api/command),
  // because iPhone content blockers reject /api/plugin/ addresses. "!cleantitles bridge <route> <query string>"
  async execute(args) {
    const m = /^bridge\s+(\w+)\s*([\s\S]*)$/.exec(String(args || ""));
    if (m && m[1] !== "flags" && m[1] !== "status") try { searchSeen(); } catch {} // a page in use (the PC job's own flags call isn't)
    if (!m) return { title: "Clean Titles & HD Thumbnails", html: INFO_HTML };
    const r = routes.find((x) => x.path === "/" + m[1]);
    if (!r) return { title: "", html: "" };
    const params = new URLSearchParams(m[2].trim());
    const body = params.get("__body");
    params.delete("__body");
    const req = new Request(`http://local/${m[1]}?${params}`, body != null ? { method: "POST", headers: { "Content-Type": "application/json" }, body } : {});
    let out = "";
    try {
      const res = await r.handler(req);
      out = res.status >= 300 && res.status < 400 ? JSON.stringify({ to: res.headers.get("Location") || "" })
        : res.ok && res.status !== 204 ? await res.text() : JSON.stringify({ status: res.status });
    } catch { out = JSON.stringify({ status: 500 }); }
    return { title: "", html: out.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") };
  },
};