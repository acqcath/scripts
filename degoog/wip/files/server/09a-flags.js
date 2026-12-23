// ----- server/09a-flags.js: ⚑ flags: storage, prompt, sending, fixed once -----
// The reports a release fixed, {flag id: version}: files/fixed.json, built in by build.py (CT_FIXED)
// ===== ⚑ Flags: "what's wrong with these results?" from the ⚑ in the tab row =====
// Save in the ⚑ box keeps each flag (the search, the tab, your note, its top 10 results) in flags.json on this
// server only. The PC's watcher sends what's waiting as soon as a ⚑ is saved, in one prompt (flagPrompt), plus the
// updater's last problem (update-issue.txt).
const flagsFile = () => `${DIR}/flags.json`, issueFile = () => `${DIR}/update-issue.txt`;
// The installer's last "install timing (s)" line (written by ../install.ps1 after its self-check), shown in status and reports
const installTiming = () => { try { return fs.readFileSync(`${DIR}/install-timing.txt`, "utf8").trim().slice(0, 300); } catch { return ""; } };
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
// Waiting = not sent yet. A report a release already fixed (in CT_FIXED) was handled whatever the job marked: never
// waiting (v104: 6 fixed reports stayed "waiting" forever because the job's sent mark never landed)
// Task 153: only Fix now reports are sent to Claude. One saved with Fix now unchecked (cats ["brainstorm"]) waits for
// the control chat instead (flagBrainstorm -> the status feed's `bs` -> ctl.sh "Brainstorm for Alex"), no Claude run.
export const flagParked = (f) => { const c = (f && f.cats) || []; return c.includes("brainstorm") && !c.includes("fix"); };
const flagOpen = () => readFlags().list.filter((f) => !f.handed && !flagParked(f) && !(typeof CT_FIXED === "object" && CT_FIXED[String(f.id)]));
// When the PC job last asked for the prompt and last marked a send, so live-test shows where sending stops
const FLAG_JOB = { prompt: 0, sent: 0, why: "", whyAt: 0, pchars: 0, cost: null, chars: 0 }; // cost/chars: the last good send (USD from claude -p, prompt chars; NEXT task 6) // why: the PC job's last reason a send failed (v106)
// The ⚑ chips' ids (same list as core.js FLAG_CATS, which draws them: test/flag.test.js checks they agree)
// task 153: no longer drawn as chips: the box's "Fix now" checkbox sends ["fix"] when checked, ["brainstorm"] (= waits for
// the control chat) when not; the ids stay so stored reports and stale pages keep working
export const FLAG_CATS = [["brainstorm", "Brainstorm"], ["fix", "Fix now"]];
// One value, kept as a one-item list so stored reports keep one shape (old reports may hold both: readers print what is there).
// A stale page that still sends both, or none (the old "none = fix now"), counts as Fix now.
export const flagCats = (a) => { const v = (Array.isArray(a) ? a : []).map(String); return [v.includes("fix") || (Array.isArray(a) && !v.includes("brainstorm")) ? "fix" : v.includes("brainstorm") ? "brainstorm" : null].filter(Boolean); };
// Task 153: what kind of problem (the box's optional pill, core.js FLAG_KINDS) decides what the report carries:
// looks = pictures + layout snapshots, results = the result list + why-notes (no pictures), loading = timings, event log,
// errors; none (or a stale page that sends none) = everything, as before. Applied to the stored report (rec) in place.
export const flagKind = (k) => (FLAG_KINDS.some((x) => x[0] === k) ? k : "");
export const flagKindTrim = (rec, kind) => {
  const k = flagKind(kind), c = rec.ctx;
  if (!k) return rec;
  rec.kind = k;
  const drop = (...ks) => ks.forEach((x) => delete rec[x]), cdrop = (...ks) => c && ks.forEach((x) => delete c[x]);
  if (k === "looks") { drop("top", "page", "unshown", "srvWhy", "log"); cdrop("why", "load", "passes", "batches"); }
  if (k === "results") { drop("snap", "log", "shotsWant"); cdrop("load", "passes", "batches", "boxes"); }
  if (k === "loading") { drop("top", "page", "glance", "unshown", "shotsWant"); cdrop("why", "boxes"); for (const x of rec.snap || []) delete x.items; }
  return rec;
};
// Waiting brainstorm reports for the control chat, newest first: note text + id + kind only (the feed is public:
// never the search, the results or anything else from the report). Gone once handled (CT_FIXED) or 30 days old.
export const flagBrainstorm = (list, fixed, now = Date.now(), n = 6) => (list || [])
  .filter((f) => flagParked(f) && !f.handed && !f.told && !(fixed && fixed[String(f.id)]) && now - (+f.t || 0) < 30 * 864e5)
  .slice(-n).reverse().map((f) => ({ id: f.id, ...(f.kind ? { kind: f.kind } : {}), note: String(f.note || "").replace(/\s+/g, " ").trim().slice(0, 300) }));
// Task 168: reports a chat could not finish (final reply "blocked", no answer in time, or no trace in fixed.json/NEXT.md
// 60 min after the send: the PC job decides, ?stuck=ids marks them) go to the control chat as the feed's `st`: id, kind,
// note only (public feed), until a release lists the id in CT_FIXED. Never dropped by age: control queues each as a task.
export const flagStuck = (list, fixed, n = 10) => (list || [])
  .filter((f) => f.stuck && !f.told && !(fixed && fixed[String(f.id)]))
  .slice(-n).map((f) => ({ id: f.id, ...(f.kind ? { kind: f.kind } : {}), note: String(f.note || "").replace(/\s+/g, " ").trim().slice(0, 300) }));
// marks them sent too (handed), so a stuck report is never sent to another chat: control queues it instead
export const flagMarkStuck = (list, ids, now = Date.now()) => { let n = 0; for (const f of list || []) if (ids.has(+f.id) && !f.stuck) { f.stuck = now; f.handed = f.handed || now; n++; } return n; };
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
    if (f.note) o.note = f.note; if ((f.cats || []).length) o.cats = f.cats; if (f.kind) o.kind = f.kind;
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
// a report often carries on from one just before it ("it still doesn't work"): the 3 before it within 2 days go with it, note and fix only
export const flagBefore = (list, ids, fixed) => {
  const at = Math.min(...ids.map(Number)); if (!Number.isFinite(at)) return [];
  return (list || []).filter((f) => +f.id < at && !ids.map(String).includes(String(f.id)) && at - f.id < 2 * 864e5).slice(-3)
    .map((f) => ({ id: f.id, at: new Date(f.t || +f.id).toISOString().slice(0, 16) + "Z", tab: f.type, note: String(f.note || "").slice(0, 400), ...(fixed && fixed[String(f.id)] ? { fixed: fixed[String(f.id)] } : {}) }));
};
export const flagPrompt = (flags, issue, max = 30000) => flagPick(flags, issue, max).text;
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
// (task 153: a brainstorm report nobody took up goes after 30 days, the same time it leaves the feed)
export const flagPrune = (list, now = Date.now()) => (list || []).filter((f) => !f.told && !(flagParked(f) && now - (+f.t || 0) >= 30 * 864e5));
