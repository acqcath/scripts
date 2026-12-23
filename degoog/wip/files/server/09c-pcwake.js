// ----- server/09c-pcwake.js: what the PC job sleeps on (pc.json + socket), its needs.json notes and waits -----
// ===== The PC job's wake: needs.json notes and waits, pc.json, the socket =====
// The PC job's part of the status feed (needs.json): its own notes (`pc`, feed `needsPc`), lane starts, waits. Only for
// the control chat: nothing from it is ever shown on degoog's pages (Alex, 2026-12-07, NEXT task 31).
export const needsRead = () => {
  try {
    const j = JSON.parse(fs.readFileSync(`${DIR}/needs.json`, "utf8")), clean = (a) => (Array.isArray(a) ? a : []).map((x) => String((x && x.value !== undefined ? x.value : x) || "").trim().slice(0, 600)).filter(Boolean).slice(0, 20);
    return { pc: clean(j.pc), lanes: clean(j.lanes).map((x) => x.slice(0, 300)).slice(-8), waits: (Array.isArray(j.waits) ? j.waits : []).filter((w) => w && w.n && w.when).map((w) => ({ n: String(w.n), when: String(w.when) })).slice(0, 40) , at: /^\d{4}-\d\d-\d\dT[\d:.]+Z?$/.test(String(j.at || "")) ? String(j.at) : "" }; // at (task 138): when the PC job last wrote this, /status job.at (the dg chat flags a dead job) // lanes (v219, NEXT task 26): the PC's last lane-start decisions, on /status as job.lanes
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
export const searchSeen = () => {
  LAST_SEARCH = Date.now();
  if (Date.now() - _pcAt >= 5000) return pcWrite();
  if (!_pcT) { _pcT = setTimeout(() => { _pcT = null; pcWrite(); }, 5000); if (_pcT.unref) _pcT.unref(); }
};
