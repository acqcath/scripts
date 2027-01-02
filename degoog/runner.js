#!/usr/bin/env bun
// degoog's task runner (how the work runs: degoog/wip/DG.md). One plain script, no model: it runs every task chat on the
// PC, records how each one ended, and prints the status for `?`. A chat only changes files; everything around it is done here.
//   PC (started hidden by autoupdate-job.ps1 Start-Runner on each wake; ends when nothing can start):  bun runner.js run
//   dg chat:  bun degoog/runner.js status [--peek] [--all] | add <file> [--replace] | drop <id> | pause [--for <id>] "<why>" | go [--anyway] | wake | init
//   before a new version of this file replaces the running one on the PC:  bun runner.js selftest
// Branch `queue` (never main, never in a task's copy of the code), ONE writer per file:
//   dg chat: tasks/<id>.md, pause, seen        PC: log.jsonl (one line per start and end), found/<id>.md
// A task's state is its last log line for its exact text: changing the text is what allows a new try. Nothing else is stored.
// Task file: "key: value" lines, "---", then the text. Keys: title ("fix: |add: |tidy: |find: |run: |talk: ..."), area, min (minutes, from
//   past tasks), and if needed model (sonnet unless named), after (ids), when (feed signal a.b>=30 or a.b=text), by (YYYY-MM-DD, the
//   end of any wait), files (must exist at the end), turns, cap (USD), system (yes = may change this machinery),
//   from (a branch kept/... : the unfinished work of an earlier try, which a stopped or failed task leaves there; it goes on from it).
//   ask (one question only Alex can answer: under "Alex decides" at every status until the line or the task is gone).
//   talked (what Alex decided: needed with `report:`).
//   fits (an "add: " task whose title matches a FEATURES.md or CUTS.md entry: that entry and what is new, or Alex bringing a cut one back).
//   The text must hold a line "Done when: ...".  title kinds: fix/add/tidy ship code; find returns findings; talk = for Alex, never run.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";

const E = process.env, WIN = process.platform === "win32";
const SLUG = "acqcath/scripts";
const cfg = {
  repo: E.CTR_REPO || `https://github.com/${SLUG}.git`,
  api: E.CTR_API || "https://api.github.com",
  feed: E.CTR_FEED || "https://ntfy.sh/degoog-ct-status-8ad2948359f5/json?poll=1&since=12h",
  home: E.CTR_HOME || path.join(E.LOCALAPPDATA || os.tmpdir(), "clean-titles", "runner"),
  claude: E.CTR_CLAUDE || "claude",
  engine: E.CTR_ENGINE || "", // podman/docker: how degoog's own reports are read ("" = not on the PC)
  next: E.CTR_NEXT || "", // the job's next-run.txt: when the PC should look again
  port: Number(E.CTR_PORT || 47119), // held while running: the one-at-a-time lock, gone with the process
  poll: Number(E.CTR_POLL || 15000), slots: Number(E.CTR_SLOTS || 2),
  retry: Number(E.CTR_RETRY_MS || 60000), // the first wait after a stop over an error; doubles, at most 30 min (task push-retry)
};
// On the PC (the job sets CTR_HOME) git's sign-in comes from files made here. Never through empty variables: PowerShell drops
// those, git then refused every command and the first start on the PC ended with no trace (2026-12-22, v419).
const gitFile = (name, text) => { const f = path.join(cfg.home, name); fs.mkdirSync(cfg.home, { recursive: true }); if (read(f) !== text) fs.writeFileSync(f, text); return f; };
const bare = (e) => Object.fromEntries(Object.entries(e).filter(([k]) => !/^GIT_CONFIG/i.test(k)));
const NOHELP = '[credential]\n\thelper =\n[credential "https://github.com"]\n\thelper =\n[core]\n\tautocrlf = false\n';
const gitEnv = () => ({ ...(E.CTR_HOME ? { ...bare(E), GIT_CONFIG_GLOBAL: gitFile("git-runner", `${NOHELP}[credential "https://github.com"]\n\thelper = "!gh auth git-credential"\n`) } : E), GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" });
const MIN = 60000, TOPIC = "degoog-ct-status-8ad2948359f5", FEED_PUB = "MgxK2keYPkrJ1HSk6tkcWyFiBdBbtZbqxfxA7NsNYEI";
// what a task without "system: yes" may not touch (the same list as degoog-release.yml, plus this file)
const LOCKED = /^(?:\.github\/|\.claude\/|CLAUDE\.md$|degoog\/(?:runner\.js|(?:autoupdate-job|pc-lib|setup-autoupdate)\.ps1)$|degoog\/wip\/(?:check\.sh|build\.py|patch_installer\.py|pscheck\.sh|gen\.list|DG\.md|test\/runner\.test\.js))/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (s, n = 300) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
// the queue is public: a password, token or key never goes in, whatever a script or a chat printed (a container's settings
// password once did, 2026-12-23). Works on plain text and on a JSON line.
export const hide = (s) => String(s ?? "").replace(/\b([\w.-]*(?:passw(?:or)?ds?|passwd|secret|token|api[_-]?key|private[_-]?key|credentials?)[\w.-]*\\?["']?\s*[=:]\s*\\?["']?)(?!\s|\d+\b|null\b|true\b|false\b)[^\s"'\\,;}]{4,}/gi, "$1(hidden)")
  .replace(/\b(?:sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+)/g, "(hidden)").replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, "(hidden)");
const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };

// ---------- tasks and their state (pure: the status, the runner and the self-test share it)
export const parseTask = (id, raw) => {
  const text = raw.replace(/\r\n/g, "\n"), i = text.indexOf("\n---\n"), t = { id, raw: text, h: crypto.createHash("sha256").update(text).digest("hex").slice(0, 10) };
  for (const l of (i < 0 ? text : text.slice(0, i)).split("\n")) { const m = l.match(/^([a-z]+):\s*(.*)$/); if (m) t[m[1]] = m[2].trim(); }
  t.text = i < 0 ? "" : text.slice(i + 5).trim();
  t.kind = (String(t.title || "").match(/^(fix|add|tidy|find|run|talk|drill): \S/) || [])[1] || "";
  t.min = Number(t.min) || 0;
  t.after = String(t.after || "").split(/[ ,]+/).filter(Boolean);
  return t;
};
const TRY_OVER = 15; // a "run: " task with min over this proves itself first (CT_TRY=1, at once, at most 2 min)
const script = (t) => (t.text.match(/```sh\n([\s\S]*?)\n```/) || [])[1] || "";
// why a task may not start, however long it waits ("" = complete)
export const lint = (t) => !t.kind ? 'its title must start with "fix: ", "add: ", "tidy: ", "find: ", "run: " or "talk: "'
  : t.kind === "talk" ? ""
  : t.report && !t.talked ? "it takes up a report of Alex's that isn't marked Fix now: those are talked over with him first (brainstorm is the default), then queued with `talked: <what he decided>`"
  : !t.area ? "it names no area"
  : !(t.min > 0) ? "it has no time estimate (min)"
  : !/^done when: \S/im.test(t.text) ? 'it has no "Done when:" line'
  : t.kind === "run" && !script(t) ? "it has no ```sh block to run"
  : t.kind === "run" && winPaths(script(t)) ? winPaths(script(t))
  : t.kind === "run" && t.min > TRY_OVER && !/CT_TRY/.test(script(t)) ? `it runs over ${TRY_OVER} min and never reads CT_TRY: it needs a quick try (every kind of step for real but tiny: first 1 MB of each download, each program's --version, no stopping, no settings, no graphics card) that exits 0 when CT_TRY=1`
  : t.when && !SIGNAL.test(t.when) ? `its wait "${t.when}" can't be checked`
  : t.when && !/^\d{4}-\d\d-\d\d$/.test(t.by || "") ? "it waits without an end date (by)" : "";
// an "add: " task on what the page shows must say what the box shows and why each piece is there (task 345.5: boxes built by filling a template)
export const pageLint = (t) => t.kind !== "add" || !/\b(answers?|cards?|page)\b/i.test(t.area || "") ? ""
  : /^done when:.*\bshows?\b.*\b(because|why)\b/im.test(t.text) ? ""
  : 'its area shows something on the page, so its "Done when:" line must say what the box shows and why each piece is there ("shows X and Y; X because ..., Y because ...")';
// a script that switches MSYS path conversion off hands curl (a Windows program) its /c/... paths as they are, which it can't
// write to: every download of 259 failed after 23 min of waiting (2026-12-26). Its -o must come from cygpath -m/-w.
export const winPaths = (s) => {
  if (!/\bMSYS_NO_PATHCONV=1|\bMSYS2_ARG_CONV_EXCL=/.test(s)) return "";
  const safe = new Set([...s.matchAll(/\b(\w+)=["']?\$\(cygpath -[mw]\b/g)].map((m) => m[1]));
  for (const l of s.split("\n")) if (/\bcurl\b/.test(l)) for (const m of l.matchAll(/\s(?:-[A-Za-z]*o|--output)(?:\s+|=)/g)) {
    const r = l.slice(m.index + m[0].length), v = r.match(/^"?\$\{?(\w+)/);
    if (/^-(?:\s|$)/.test(r) || /^"?\$\(cygpath -[mw]\b/.test(r) || (v && safe.has(v[1]))) continue;
    const arg = r.match(/^("[^"]*"|\S+)/)[1];
    return `its script switches path conversion off (MSYS_NO_PATHCONV) and gives curl -o ${arg}, a path the Windows curl can't write to: write -o "$(cygpath -m ${arg})" (or a variable set from cygpath -m)`;
  }
  return "";
};
const SIGNAL = /^([\w.-]+)\s*(>=|=)\s*(.+)$/;
export const signal = (st, expr) => {
  const [, p, op, v] = expr.match(SIGNAL) || []; let x = st;
  for (const k of (p || "").split(".")) x = x == null ? undefined : x[k];
  return op === ">=" ? Number(x) >= Number(v) : op === "=" ? String(x) === v.trim() : false;
};
const dayEnd = (d) => Date.parse(`${d}T23:59:00-05:00`);
// one state per task from the log: new | running | held (Claude's side, sign-in or GitHub away: goes on by itself) | done | failed | needs
export const stateOf = (t, log) => {
  const rows = log.filter((r) => r.id === t.id && r.h === t.h), last = rows.at(-1);
  if (!last) return { st: "new" };
  if (last.k === "start") return { st: "running", at: last.t, model: last.m, ...(last.rep ? { rep: 1 } : {}) };
  return { ...last, st: last.out };
};
// a task it comes after is behind it when it is done, or gone from the queue (the dg chat finished it by hand or dropped it)
const doneIds = (tasks, log) => new Set([...log.filter((r) => r.k === "end" && r.out === "done").map((r) => r.id), ...tasks.flatMap((t) => t.after).filter((a) => !tasks.some((x) => x.id === a))]);
// what can start now, and the reason for everything that can't
// the feed leaves numbers out when it is full, so on the PC degoog's server says itself which waits are met (`met`)
const met = (feed, t) => (feed?.met || []).includes(t.id) || signal(feed, t.when);
// `pause --for <id> "<why>"` (the pause file holds "for <id>: <why>"): only that task starts or goes on, no release or install,
// until it ends, however it ends (done, failed, stopped, dropped, or cut off for running too long): then it lifts by itself
export const guardOf = (paused, tasks, log) => {
  const m = String(paused || "").match(/^for (\S+): ([\s\S]*)$/); if (!m) return null;
  const t = tasks.find((x) => x.id === m[1]);
  return { id: m[1], why: m[2], t, over: !t || /^(?:done|failed|needs)$/.test(stateOf(t, log).st) };
};
// ---------- what starts by itself (task 272: on 2026-12-26 a failed and a stopped task and nine follow-ups waited all night for a chat
// to read "Yours"). Both are bounded, so nothing can run away:
// - a repair: a task that ended failed (stopped = cut off, ran too long: also "failed") gets ONE new chat on the same task, with its
//   log, found text and kept branch (rows rep: 1). One per task id, ever: a row with rep for the id ends it; after that it stays under Yours.
//   Not for "needs" (a person's part), "not started:" (the PC lacks something), talk or drill.
// - a follow-up: each `more` of a finished task that names a place (a path, a file, `code`, a function()) is its own task <id>.<n>
//   (fix, sonnet, area follow-up: one at a time), unless it repeats a queued task, a finished one's did or an earlier follow-up. A
//   follow-up's own follow-ups are never queued (they stay listed): depth one, at most two per finished task.
// - the weekly guard: what these spent in 7 days, plus a reserve for each running or new one (its cap, or the most one of them cost in
//   those 7 days if more), must fit in what the other tasks cost in the same 7 days (the log's own costs). So no night of them can
//   cost more than the week's tasks did, and with no week behind them nothing starts by itself.
const DAY = 24 * 60 * MIN;
export const repairable = (t, s, log) => s.st === "failed" && !t.rep && t.kind !== "talk" && t.kind !== "drill" && !/^not started:/.test(s.why || "") && !log.some((r) => r.id === t.id && r.rep);
export const autoGuard = (log, now) => {
  // a held row's cost comes back in its resumed chat's total: only outcomes count
  const wk = log.filter((r) => r.k === "end" && r.out !== "held" && r.t > now - 7 * DAY), cost = (a) => a.reduce((x, r) => x + (r.cost || 0), 0), last = new Map();
  for (const r of log) if (r.k === "start" || r.k === "end") last.set(r.id, r);
  const most = Math.max(0, ...wk.filter((r) => r.auto).map((r) => r.cost || 0)), running = [...last.values()].filter((r) => r.k === "start" && r.auto).length;
  const budget = cost(wk.filter((r) => !r.auto)), spent = cost(wk.filter((r) => r.auto));
  return { budget, spent, most, room: budget - spent - running * Math.max(6, most) };
};
export const reserve = (t, g) => Math.max(Number(t.cap) || 6, g.most);
const WHERE = /[\w.-]+\/[\w./-]+|\b[\w-]+\.(?:js|cjs|mjs|ts|tsx|ps1|py|md|css|json|sh|yml|html)\b|`[^`]+`|\b\w+\(\)/;
const words = (s) => new Set(String(s).toLowerCase().match(/[a-z0-9]{4,}/g) || []);
// most of a's words are in b: the dg chat copies a follow-up's sentence into the task it makes of it
const within = (a, b) => { const A = words(a), B = words(b); if (A.size < 3) return false; let n = 0; for (const w of A) if (B.has(w)) n++; return n / A.size >= 0.7; };
// what finished before this rule existed was already told to the dg chat, which queued or dropped it: 29 of those came back on 2026-12-27
const FU_SINCE = 1798381295114;
export const followUps = (tasks, log, now, dropped = []) => {
  const out = [], have = new Set(tasks.map((t) => t.id)), seen = [...tasks.map((t) => t.raw), ...log.filter((r) => r.k === "end" && r.out === "done").map((r) => r.did || "")];
  for (const r of log) {
    if (r.k !== "end" || r.out !== "done" || r.fu || r.t < FU_SINCE) continue;
    (r.more || []).forEach((x, i) => {
      const id = `${r.id}.${i + 1}`, rows = log.filter((l) => l.id === id);
      if (have.has(id) || dropped.includes(id) || !WHERE.test(x)) return;
      if (!rows.length && (!(r.t > now - 7 * DAY) || seen.some((s) => within(x, s)))) return; // started once = queued for good
      if (rows.length && !(r.t > now - 7 * DAY) && stateOf({ id, h: rows.at(-1).h }, log).st === "done") return;
      have.add(id); seen.push(x);
      out.push(parseTask(id, `title: fix: ${short(x, 70)}\narea: follow-up\nmin: ${r.est || 20}\nfu: ${r.id}\n---\n${x}\n\nThis is a follow-up that task ${r.id} named when it finished (it did: ${short(r.did, 300)}). Check first that the problem is real: if it is not, or nothing needs building, end with done=true and say why in did.\nDone when: the problem above is fixed with a test that shows it, or the chat ended done saying why nothing needs building.`));
    });
  }
  return out;
};
// a report sent with Fix now on (r<number>, made on the PC) goes before everything queued and gets a place of its own beside the usual ones
const urgent = (t) => /^r\d{4,}$/.test(t.id);
const first = (a) => [...a.filter(urgent), ...a.filter((t) => !urgent(t))];
export const plan = ({ tasks, all = tasks, log, feed, now, paused, hold, busy = [], idle = [], slots = cfg.slots }) => {
  const g = guardOf(paused, all, log); if (g?.over) paused = "";
  const start = [], why = {}, expire = [], done = doneIds(all, log), areas = new Set(busy.map((t) => t.area)), ag = autoGuard(log, now);
  let free = slots - busy.filter((t) => !urgent(t) && !idle.includes(t.id)).length; // idle: finished, only waiting for a pause to send its release: no seat
  for (let t of first(tasks)) {
    const s = stateOf(t, log);
    if (t.kind === "talk" || s.st === "done" || busy.some((b) => b.id === t.id)) continue;
    if (s.st === "needs" || (s.st === "failed" && !repairable(t, s, log))) { why[t.id] = s.st; continue; }
    if (s.st === "failed") t = { ...t, rep: 1, ...(s.kept ? { from: s.kept } : {}) };
    const bad = lint(t); if (bad) { expire.push({ t, why: `not started: ${bad}` }); continue; }
    if (t.by && now > dayEnd(t.by)) { expire.push({ t, why: `it waited until ${t.by}${t.when ? ` for ${t.when}` : ""}, which never came` }); continue; }
    const dep = t.after.filter((a) => !done.has(a));
    if (dep.length) { why[t.id] = `after ${dep.join(", ")}`; continue; }
    if (t.when && !met(feed, t)) { why[t.id] = `waits for ${t.when}`; continue; }
    if (paused && t.id !== g?.id) { why[t.id] = g ? `paused for ${g.id}` : "paused"; continue; }
    if ((t.rep || t.fu) && reserve(t, ag) > ag.room) { why[t.id] = `weekly guard: what started by itself cost $${ag.spent.toFixed(2)} in 7 days, the other tasks $${ag.budget.toFixed(2)}`; continue; }
    if (hold > now && t.kind !== "run") { why[t.id] = "on hold"; continue; } // a script uses no Claude: a usage limit never stops it
    if (areas.has(t.area) || areas.has("all") || (t.area === "all" && areas.size)) { why[t.id] = `${t.area} is busy`; continue; }
    if (free <= 0 && !(urgent(t) && !busy.some(urgent) && !start.some(urgent))) { why[t.id] = "next in line"; continue; }
    if (t.rep || t.fu) ag.room -= reserve(t, ag);
    start.push(t); areas.add(t.area); if (!urgent(t)) free--;
  }
  return { start, why, expire };
};
// when each task starts and ends, from the estimates: the same rules as plan(), played forward. Never "unknown" for a task that only waits its turn.
const median = (a) => { a = [...a].sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] : 0; };
// only released changes count: a seconds-long drill or script once made every finish time three times too early (2026-12-23)
export const factor = (log) => { const r = log.filter((x) => x.k === "end" && x.out === "done" && x.v && x.est > 0 && x.min > 0).slice(-12).map((x) => x.min / x.est); return r.length >= 3 ? Math.min(3, Math.max(0.33, median(r))) : 1; };
export const times = ({ tasks, log, now, hold, feed, slots = cfg.slots }) => {
  const f = factor(log), out = {}, run = [], done = doneIds(tasks, log), wait = [];
  for (const t of tasks) {
    if (t.kind === "talk" || !(t.min > 0)) continue;
    const s = stateOf(t, log), len = t.min * f * MIN;
    if (s.st === "running") { const end = s.at + len; out[t.id] = { start: s.at, end: Math.max(end, now + MIN), late: end < now ? end : 0 }; run.push({ t, end: out[t.id].end }); }
    else if (s.st === "new" || s.st === "held") { if (!t.when || met(feed, t)) wait.push({ t, len }); }
  }
  let clock = now;
  for (let guard = 0; wait.length && guard < 500; guard++) {
    for (const r of [...run]) if (r.end <= clock) { run.splice(run.indexOf(r), 1); done.add(r.t.id); }
    for (const w of [...wait]) {
      if (clock < (hold || 0) && w.t.kind !== "run") continue;
      const areas = run.map((r) => r.t.area);
      if ((!urgent(w.t) && run.filter((r) => !urgent(r.t || r)).length >= slots) || areas.includes(w.t.area) || areas.includes("all") || (w.t.area === "all" && areas.length) || w.t.after.some((a) => !done.has(a))) continue;
      out[w.t.id] = { start: clock, end: clock + w.len }; run.push({ t: w.t, end: clock + w.len }); wait.splice(wait.indexOf(w), 1);
    }
    if (!run.length && !(hold > clock)) break;
    clock = Math.min(...run.map((r) => r.end), hold > clock ? hold : Infinity);
  }
  return out;
};
// how a chat ended, from what the CLI returned; its own "done" is only a claim (runTask checks it)
const USAGE = /usage limit|session limit|weekly limit|rate.?limit|limit reached|hit your .{0,20}limit|out of extra usage|resets? (?:at )?\d/i;
// every wording of code.claude.com/docs/en/errors ("this login reached its time limit" was once taken for a usage limit: no note, no end)
const SIGNIN = /not logged in|\/login|log ?in (?:has )?(?:expired|reached|not accepted)|failed to authenticate|sign in again|invalid api key|authentication|oauth|401/i;
export const classify = (r) => {
  const j = r.json, base = { cost: j?.total_cost_usd ?? null, turns: j?.num_turns ?? null, refused: (j?.permission_denials || []).map((d) => short(`${d.tool_name} ${JSON.stringify(d.tool_input)}`, 120)) };
  if (r.late) return { ...base, out: "crash", why: `stopped: it ran past its ${r.late} min` };
  if (!j) return { ...base, out: "crash", why: `the chat ended with no result (exit ${r.code})${r.err ? `: ${short(r.err)}` : ""}` };
  const said = String(j.result || "") + (j.errors ? ` ${JSON.stringify(j.errors)}` : "");
  if (j.is_error) { // subtype still says "success" for these (trial 2026-12-22)
    if (j.subtype === "error_max_turns") return { ...base, answered: true, out: "failed", why: "it hit its turn limit" };
    if (j.subtype === "error_max_budget_usd") return { ...base, answered: true, out: "failed", why: "it hit its spend limit" };
    if (SIGNIN.test(said) && !USAGE.test(said)) return { ...base, out: "signin", why: short(said) };
    return { ...base, out: "usage", why: short(said) || `Claude answered with an error (${j.subtype || "no words"})` }; // Claude's side: claudeSide()
  }
  const s = j.structured_output;
  base.answered = true; // Claude itself worked: what follows is about the task
  if (!s) return { ...base, out: "crash", why: `it ended without its result form: ${short(said)}` };
  const see = String(s.see || "").trim(), none = /^\W*(nothing|none|no visible|not visible|n\/a)/i.test(see); // "nothing" is not something to notice
  const got = { ...base, did: short(s.did, 600), found: String(s.found || ""), more: (s.more || []).map((x) => short(x, 400)), say: (s.say || []).map((x) => short(x, 400)), ...(see && !none ? { see: short(see, 200) } : {}) };
  return s.done ? { ...got, out: "claims" } : { ...got, out: "needs", why: short(s.needs || s.did || "it stopped without saying why"), ...(s.ask?.q ? { ask: { q: short(s.ask.q, 300), options: (s.ask.options || []).map((x) => short(x, 160)) } } : {}) };
};
// when a limit ends, from Claude's own words: "resets 3:10pm (America/New_York)", "resets Dec 26, 9am (America/New_York)", "resets Dec 26 at
// 9am", "|1767000000". The clock is the zone the message names (none named: New York, the PC's), never the machine's own: a date read
// as the machine's zone, or not read at all, once made the PC try every hour and the status name a wrong time (2026-12-23).
// { at, known }: no readable time = a retry in one hour, and known=false so the status says so.
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const zoneOk = (z) => { try { new Intl.DateTimeFormat("en-US", { timeZone: z }); return true; } catch { return false; } };
const wall = (ms, z) => { const o = {}; for (const p of new Intl.DateTimeFormat("en-US", { timeZone: z, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(ms)) o[p.type] = Number(p.value); return o; };
// the moment that is y-mo-d h:mi on the clocks of zone z
const atWall = (y, mo, d, h, mi, z) => {
  const want = Date.UTC(y, mo, d, h, mi); let ms = want;
  for (let i = 0; i < 3; i++) { const w = wall(ms, z); ms += want - Date.UTC(w.year, w.month - 1, w.day, w.hour % 24, w.minute, w.second); }
  return ms;
};
export const limitEnd = (t, now) => {
  t = String(t); let m = t.match(/\|(\d{10})\b/), w = m ? m[1] * 1000 : 0;
  const z = ((t.match(/\(([A-Za-z]+(?:\/[A-Za-z0-9_+-]+)+|UTC|GMT)\)/) || [])[1]) || "America/New_York", zone = zoneOk(z) ? z : "America/New_York";
  // the weekly limit: "resets Mon 12:00am", "It resets Monday at 9:00 AM"
  if (!w && (m = t.match(/resets?\s+(?:on\s+)?(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s+(?:at\s+)?(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b/i))) {
    const h = (m[2] % 12) + (/p/i.test(m[4]) ? 12 : 0), n = wall(now, zone), ahead = (DAYS.indexOf(m[1].toLowerCase()) - new Date(Date.UTC(n.year, n.month - 1, n.day)).getUTCDay() + 7) % 7;
    w = atWall(n.year, n.month - 1, n.day + ahead, h, Number(m[3] || 0), zone);
    if (w <= now && now - w < 60 * MIN) return { at: now + 5 * MIN, known: false };
    if (w <= now) w = atWall(n.year, n.month - 1, n.day + 7, h, Number(m[3] || 0), zone);
  }
  if (!w && (m = t.match(/resets?\s+(?:on\s+)?(?:at\s+)?(?:(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(?:at\s+)?)?(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b/i))) {
    const h = (m[3] % 12) + (/p/i.test(m[5]) ? 12 : 0), mi = Number(m[4] || 0), n = wall(now, zone);
    if (m[1]) { // a date: this year on that zone's calendar, or the next one when that is past (Dec 31 -> "resets Jan 2")
      const mo = MONTHS.indexOf(m[1].toLowerCase()), d = Number(m[2]);
      w = atWall(n.year, mo, d, h, mi, zone); if (w <= now) w = atWall(n.year + 1, mo, d, h, mi, zone);
    } else {
      w = atWall(n.year, n.month - 1, n.day, h, mi, zone);
      // that time was minutes ago and Claude still says no (its clock and ours differ a little): soon again, not the same time tomorrow
      if (w <= now && now - w < 60 * MIN) return { at: now + 5 * MIN, known: false };
      if (w <= now) w = atWall(n.year, n.month - 1, n.day + 1, h, mi, zone);
    }
  }
  const known = w > now && w < now + 8 * 24 * 60 * MIN;
  return { at: (known ? w : now + 60 * MIN) + MIN, known };
};
export const limitUntil = (t, now) => limitEnd(t, now).at;
// An error answer that is not the turn limit, the spend limit or a sign-in problem is Claude's side (a limit in any wording, "API Error: 529
// overloaded_error", ...), never the task's: it holds every chat, keeps the chat for a resume and tries again at the time Claude names, else
// after 10, 20, 40 min, then every hour (the steps count Claude-side stops of any task since a chat last worked). Only when other chats
// work in between while this one keeps failing (3 times) is it the task's own fault (before, every task in the queue failed in turn).
export const claudeSide = (log, t, why, now) => {
  const ends = log.filter((r) => r.k === "end"), mine = (r) => r.id === t.id && r.h === t.h;
  let step = 0; for (let i = ends.length - 1; i >= 0 && !ends[i].worked; i--) if (ends[i].claude) step++;
  const first = log.find((r) => r.k === "start" && mine(r))?.t ?? 0;
  let blame = 0, from = first; const other = (a, b) => ends.some((r) => !mine(r) && r.worked && r.t > a && r.t <= b);
  for (const r of ends.filter((r) => mine(r) && r.claude)) { if (other(from, r.t)) blame++; from = r.t; }
  if (other(from, now)) blame++;
  if (blame >= 3) return { out: "failed", why: `Claude kept failing on this task alone while other chats worked: ${why}` };
  const e = limitEnd(why, now);
  if (e.known) return { out: "held", claude: true, until: e.at, why };
  return { out: "held", claude: true, known: false, until: Math.min(e.at, now + (USAGE.test(why) ? 60 : [10, 20, 40][step] || 60) * MIN), why };
};
const SCHEMA = { type: "object", required: ["done", "did"], additionalProperties: false, properties: {
  done: { type: "boolean" }, did: { type: "string" }, needs: { type: "string" }, found: { type: "string" },
  see: { type: "string" }, ask: { type: "object", required: ["q", "options"], additionalProperties: false, properties: { q: { type: "string" }, options: { type: "array", minItems: 2, maxItems: 4, items: { type: "string" } } } },
  more: { type: "array", maxItems: 2, items: { type: "string" } }, say: { type: "array", maxItems: 2, items: { type: "string" } } } };
export const brief = (t) => `You are one degoog task, run by a script. Nobody reads this chat and nobody can answer you. You are in your own copy of the
repo; the code is in degoog/wip (map: degoog/wip/MAP.md line ranges, how to build, test and find things: degoog/wip/CODE.md). Read only what the task needs.
Your job is the change itself. The script does the rest, so never push, open a pull request, release, schedule, add a repo, or touch
a version number.
Before you finish: build, then run every test (bun test --isolate in degoog/wip), not only your own tests (a new file needs its place in FEATURES.md).
Here, podman commands from Bash need MSYS_NO_PATHCONV=1 in front. Stop only programs you started, by their PID: never by name (taskkill /IM, Stop-Process -Name, pkill), which also stops the task runner and other tasks.
${t.kind === "fix" || t.kind === "add" ? "Bring a new or changed test in degoog/wip/test/*.test.js that fails without your change and passes with it (the release check proves both).\n" : ""}${t.kind === "find" ? "This task only finds things out: change no code; put the full findings (markdown) in `found`.\n" : "Before you finish: python3 build.py, then bun test --isolate for the tests you touched (both in degoog/wip).\n"}If a command is refused, or something is missing that you can't work around honestly, stop there: done=false and in \`needs\` the exact thing, in one
sentence a person can act on. Never say done unless "Done when" is true and you checked it.
Result form: done; did = one plain sentence on what changed; see = what Alex will notice on his screen, at most 20 plain words, with a made-up
search to try (when he would notice nothing, leave see out entirely: never write "nothing", "none" or "n/a"); needs; found; more = at most 2 follow-up tasks, one sentence each: a real
problem you saw, not ideas for more of the same; say = at most 2 things the dg chat has to know to go on, usually none.
ask = only with done=false, and only when it is Alex's own taste, privacy or goal that decides: q = the question in plain words about what he would see,
no code words; options = 2-4, the one you recommend first. A choice that numbers, tests or the text below can settle is yours: settle it.
A bug in how the page looks is yours to fix. Any other change of look (also a control that moves, grows or changes place to fix a bug) is Alex's: unless the text
below says he has seen it, stop before the look changes, done=false, and put it in ask, naming what it is now and what it would be.
${t.kind === "find" || t.kind === "run" || t.kind === "talk" ? "" : "If the change alters what the page shows: copy a look's style, never its empty places; for every piece shown ask would he understand or use this worse without it? No = leave it out. Before done, draw it on phone and PC, look at the picture, and judge each piece by that.\n"}${t.system ? "This is a system task: you may edit the locked files (degoog/runner.js, the autoupdate and setup scripts, build.py, gen.list, check.sh, the runner test, .github, CLAUDE.md). Do not stop to ask for that.\n" : ""}
Task ${t.id}: ${t.title}
${t.text}`;

// the one repair's words: what went wrong, what it found, the end of its log; and the limits of what it may do
export const repairText = (s, found, tail, run) => `

REPAIR: this task already ran once and ended ${s.out}: ${s.why}. This is its one repair, started by itself while nobody is awake: find the
cause and finish the task. If on a closer look nothing needs building, end with done=true and say in did why.${s.kept ? ` Its earlier work is in your copy (from ${s.kept}).` : ""}${run ? `
Its script is ./task.sh in your copy: change it there so it works. The runner runs it again after you finish (try only quick parts yourself).` : ""}
Stay inside what the task text above allows: no new kind of access, no download from a source the task does not name (only official helper
files its own programs name), nothing Alex declined. If finishing needs any of that, end with done=false and the exact thing in needs.${found ? `
What it found:
${found.slice(-6000)}` : ""}${tail ? `
The end of its log:
${tail}` : ""}`;
// a repaired script may download only from where the task already did (or that site's own other hosts: its helper files)
export const newHosts = (before, after) => {
  const hosts = (x) => [...String(x).matchAll(/\bhttps?:\/\/([^\/\s"'`)$]+)/gi)].map((m) => m[1].toLowerCase().replace(/:\d+$/, "")), site = (h) => h.split(".").slice(-2).join(".");
  const old = new Set(hosts(before).map(site)), add = [...new Set(hosts(after))].filter((h) => !old.has(site(h)));
  return add.length ? `its repair would download from ${add.join(", ")}, which the task never named: allow ${add.length > 1 ? "them" : "it"} in the task text, or fix it by hand` : "";
};

// ---------- git, the queue branch, the feed
const git = (dir, args, o = {}) => {
  const r = spawnSync("git", dir ? ["-C", dir, ...args] : args, { encoding: "utf8", windowsHide: true, maxBuffer: 1 << 28, timeout: o.ms || 300000, env: gitEnv() });
  if (r.status !== 0 && !o.ok) throw new Error(`git ${args[0]}: ${short(r.stderr || r.error?.message || `exit ${r.status}`)}`);
  return r.status === 0 ? r.stdout.trimEnd() : o.ok ? null : "";
};
const ID = ["-c", "user.name=degoog-runner", "-c", "user.email=degoog-runner@users.noreply.github.com"];
class Queue {
  constructor(dir, chat = "") { this.dir = dir; this.chat = chat; }
  // other dg chats that wrote in the last `ms`: [{ chat, t, msg }] newest first; the commit message carries "chat: <id>" (task 284)
  writers(ms = 30 * MIN, now = Date.now()) {
    const o = git(this.dir, ["log", `--since=${Math.floor((now - ms) / 1000)}`, "--format=%ct%x1f%B%x1e"], { ok: true }) || "";
    return o.split("\x1e").map((r) => r.trim().split("\x1f")).filter((r) => r.length > 1).map(([t, b]) => ({ t: Number(t) * 1000, chat: (b.match(/^chat: (\S+)$/m) || [])[1], msg: b.split("\n")[0] })).filter((w) => w.chat);
  }
  pull() {
    if (!fs.existsSync(path.join(this.dir, ".git"))) { fs.rmSync(this.dir, { recursive: true, force: true }); fs.mkdirSync(path.dirname(this.dir), { recursive: true }); git("", ["clone", "-q", "--single-branch", "--branch", "queue", "-c", "core.autocrlf=false", cfg.repo, this.dir]); }
    else { git(this.dir, ["fetch", "-q", "origin", "queue"]); git(this.dir, ["reset", "-q", "--hard", "FETCH_HEAD"]); }
    const d = path.join(this.dir, "tasks");
    const order = (a, b) => a.localeCompare(b, "en", { numeric: true });
    return {
      tasks: (fs.existsSync(d) ? fs.readdirSync(d) : []).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3)).sort(order).map((id) => parseTask(id, read(path.join(d, `${id}.md`)))),
      log: read(path.join(this.dir, "log.jsonl")).split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }),
      dropped: read(path.join(this.dir, "dropped")).split("\n").filter(Boolean),
      paused: read(path.join(this.dir, "pause")).trim(), seen: Number(read(path.join(this.dir, "seen"))) || 0,
      moved: Number(git(this.dir, ["log", "-1", "--format=%ct", "--", "tasks", "log.jsonl", "pause"], { ok: true })) * 1000 || 0,
    };
  }
  // edit() changes files in the fresh checkout; pushed at once, tried again on top of whatever the other writer pushed meanwhile
  push(msg, edit) {
    for (let k = 0; ; k++) {
      this.pull(); edit(this.dir);
      git(this.dir, ["add", "-A"]);
      if (git(this.dir, ["diff", "--cached", "--quiet"], { ok: true }) !== null) return;
      git(this.dir, [...ID, "commit", "-q", "-m", this.chat ? `${msg}\n\nchat: ${this.chat}` : msg]);
      try { git(this.dir, ["push", "-q", cfg.repo, "HEAD:refs/heads/queue"]); return; }
      catch (e) { if (k >= 5) throw new Error(`the queue branch refused the push 6 times: ${short(e.message)}`); }
      spawnSync(process.execPath, ["-e", `await Bun.sleep(${500 * (k + 1)})`]);
    }
  }
  log(...rows) { this.push(rows.map((r) => `${r.id} ${r.k}${r.out ? ` ${r.out}` : ""}`).join(", "), (d) => fs.appendFileSync(path.join(d, "log.jsonl"), rows.map((r) => `${JSON.stringify(r)}\n`).join(""))); }
}
// the PC's newest signed post ({} = none): anyone can write to the topic, so an unsigned one is dropped
export const verifyPost = (msg, pub = FEED_PUB, now = Date.now(), topic = TOPIC) => {
  const m = String(msg || "").match(/^([\s\S]*)\n#sig v1 (\d+) ([\w-]{43}) ([\w-]{86})$/);
  if (!m || m[3] !== pub || Math.abs(now - m[2]) > 12 * 60 * MIN) return null;
  const key = crypto.createPublicKey({ key: { kty: "OKP", crv: "Ed25519", x: m[3] }, format: "jwk" });
  return crypto.verify(null, Buffer.from(`degoog-feed-v1\n${topic}\n${m[2]}\n${m[1]}`), key, Buffer.from(m[4], "base64url")) ? { at: Number(m[2]), body: m[1] } : null;
};
const feed = async () => {
  try {
    const t = await (await fetch(cfg.feed, { signal: AbortSignal.timeout(20000) })).text();
    for (const l of t.trim().split("\n").reverse()) { try { const p = verifyPost(JSON.parse(l).message); if (p) { let st = {}; try { st = JSON.parse(p.body); } catch {} return { at: p.at, st, raw: p.body }; } } catch {} }
  } catch {}
  return { at: 0, st: {}, raw: "" };
};

// ---------- one chat
// All tries of a task (the first chat and every resume) share ONE limit of 3 times its min (task 285: each try had its own, so one task ran
// over two hours on an estimate of 25 min). Waits for a usage limit don't count: only the time its chats ran.
export const limitMs = (t) => (Number(E.CTR_LATE_MS) || Math.max(10, Math.round(t.min * 3)) * MIN);
export const budget = (run, t) => limitMs(t) - (run.spent || 0);
// a live task whose file is gone (`drop`) or whose text changed (new h) ends within a minute and frees its slot
export const gone = (live, tasks) => live.filter((t) => !tasks.some((x) => x.id === t.id && x.h === t.h));
// a new runner.js on disk waits for the live tasks to end only while they are short: past this a long task never holds back what comes after it
export const UPDATE_WAIT = 30 * MIN;
export const holdsForUpdate = (newer, running, now) => newer && running.length > 0 && running.every((at) => now - at < UPDATE_WAIT);
const stopping = new Set();
const killTree = (p) => { try { if (WIN) spawnSync("taskkill", ["/T", "/F", "/PID", String(p)], { windowsHide: true }); else process.kill(-p, "SIGKILL"); } catch {} };
export const promptFile = (t, sid, text) => { const d = path.join(cfg.home, "runs"); fs.mkdirSync(d, { recursive: true }); const f = path.join(d, `${t.id}-${String(sid).slice(0, 8)}.in`); fs.writeFileSync(f, text); return f; };
const chat = (t, dir, text, o) => new Promise((done) => {
  const drill = t.kind === "drill", late = Math.max(10, Math.round(t.min * 3));
  const a = ["-p", "--output-format", "json", "--json-schema", JSON.stringify(SCHEMA), "--model", t.model || "sonnet", "--strict-mcp-config", "--setting-sources", "project",
    "--permission-mode", (drill && t.mode) || "auto", "--permission-prompts", "none", "--tools", "Bash,Read,Edit,Write,Grep,Glob",
    ...(t.local || t.report ? ["--add-dir", path.join(repDir(), t.id)] : []),
    "--max-turns", t.turns || "150", "--max-budget-usd", t.cap || "6", o.resume ? "--resume" : "--session-id", o.sid];
  // no GitHub access: no token, no credential helper, an empty gh sign-in (and a dead token, or gh would still look in the PC's keychain). It can change files; only this script can push.
  const env = { ...bare(E), GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", GIT_CONFIG_GLOBAL: gitFile("git-chat", NOHELP), GH_CONFIG_DIR: path.join(cfg.home, "no-gh") };
  for (const k of Object.keys(env)) if (/^(?:GH_|GITHUB_).*TOKEN$|^CTR_|^CT_/.test(k)) delete env[k];
  env.GH_TOKEN = "none";
  env.CT_TASK = "1"; // its tests may leave out what only checks files it didn't change (runner.test.js: 5 of the 6.3 min, task 329); GitHub runs them all
  if (drill && t.signout) env.CLAUDE_CONFIG_DIR = path.join(cfg.home, "no-claude");
  // the words go in from a file, all there at once: a pipe is written only when this process is free, and a task copy made right
  // after (copy() blocks) kept them from Claude for over 3 s, which ends the chat at once ("no stdin data received in 3s", task 329)
  const inF = promptFile(t, o.sid, text), fd = fs.openSync(inF, "r");
  const p = spawn(cfg.claude, a, { cwd: dir, env, windowsHide: true, detached: !WIN, stdio: [fd, "pipe", "pipe"] });
  fs.closeSync(fd);
  let out = "", err = "", over = 0;
  p.stdout.on("data", (b) => (out += b)); p.stderr.on("data", (b) => (err += b));
  const lid = setTimeout(() => { over = late; killTree(p.pid); }, (o.left ?? (Number(E.CTR_LATE_MS) || late * MIN)));
  const cut = drill && t.killat && !o.resume ? setInterval(() => { if (fs.existsSync(path.join(dir, t.killat))) { clearInterval(cut); killTree(p.pid); } }, 50) : 0;
  o.pid?.(p.pid);
  let ended = false;
  const end = (code, e) => {
    if (ended) return; ended = true; clearTimeout(lid); clearInterval(cut); fs.rmSync(inF, { force: true });
    let json = null; try { json = JSON.parse(out.trim().split("\n").filter((l) => l.startsWith("{")).at(-1)); } catch {}
    fs.mkdirSync(path.join(cfg.home, "logs"), { recursive: true }); fs.writeFileSync(path.join(cfg.home, "logs", `${t.id}-${o.sid.slice(0, 8)}${o.n || ""}.txt`), `${out}\n${err}`);
    done(classify({ code, json, err: e || err, late: over }));
  };
  p.on("error", (e) => end(-1, e.message)); p.on("close", (code) => end(code));
});

// ---------- the release: a branch, a pull request, GitHub's check (degoog-release.yml)
const gh = async (method, p, body) => {
  const r = await fetch(`${cfg.api}/repos/${SLUG}${p && `/${p}`}`, { method, signal: AbortSignal.timeout(30000), headers: { accept: "application/vnd.github+json", "user-agent": "degoog-runner", ...(E.GH_TOKEN ? { authorization: `Bearer ${E.GH_TOKEN}` } : {}) }, body: body && JSON.stringify(body) });
  const t = await r.text(); if (!r.ok) throw new Error(`GitHub ${method} ${p.split("?")[0]}: ${r.status} ${short(t, 160)}`);
  return t ? JSON.parse(t) : {};
};
// main as it is now into the copy -> the files that clash (generated ones never do: they are rebuilt)
// a fetch with --depth inside a task's copy cuts the history of the shared clone short; main then has "unrelated histories" (195's $7.10, 2026-12-23)
const whole = (d) => { if (git(d, ["rev-parse", "--is-shallow-repository"]).trim() === "true") git(d, ["fetch", "-q", "--unshallow", "origin", "+main:refs/remotes/origin/main"], { ms: 900000 }); };
const joinMain = (w, gen) => {
  whole(w);
  git(w, ["fetch", "-q", "origin", "+main:refs/remotes/origin/main"]);
  if (git(w, [...ID, "merge", "-q", "--no-edit", "refs/remotes/origin/main"], { ok: true }) !== null) return [];
  const u = git(w, ["diff", "--name-only", "--diff-filter=U"]).split("\n").filter(Boolean), mine = u.filter((f) => !gen.includes(f));
  if (!u.length) { // no clash, so git itself stumbled: once more from a clean start, and then in git's own words (195's $7.10 ended in "could not be joined", nobody knew why)
    git(w, ["merge", "--abort"], { ok: true }); git(w, ["reset", "-q", "--hard", "HEAD"]); git(w, ["clean", "-fdq"]);
    git(w, [...ID, "merge", "-q", "--no-edit", "refs/remotes/origin/main"]); return [];
  }
  for (const f of u.filter((x) => gen.includes(x))) git(w, ["checkout", "-q", "--theirs", "--", f]);
  if (!mine.length) { git(w, ["add", "-A"]); git(w, [...ID, "commit", "-q", "--no-edit"]); }
  return mine;
};
// task 343: a refusal that only says main moved while GitHub checked (its merge job, or a clash with what went out meanwhile) is
// paperwork, not a fault in the work: main is joined again and the same pull request checked again, no chat round used up
export const paperwork = (why) => /main changed meanwhile|main's notes changed in the same place meanwhile|The push to main was refused|Conflicts with main in /.test(String(why));
// a refusal in one line: the tests or checks that failed, not the whole output
export const gist = (t) => { const l = String(t).split("\n").map((x) => x.replace(/^[\s|]+/, "").trim()), f = [...new Set(l.filter((x) => /^\(fail\) /.test(x)).map((x) => x.replace(/^\(fail\) | \[[\d.]+m?s\]$/g, "")))]; return short(f.length ? `GitHub's check failed: ${f.slice(0, 3).join("; ")}${f.length > 3 ? ` and ${f.length - 3} more` : ""}` : l.filter((x) => x && !/^(?:```|\*\*Not released)/.test(x)).join(" "), 400); };
// is it out? main itself says so ("v421: … (#1127)"), also when the check's answer never came (v421)
const out = async (pr) => (await gh("GET", "commits?sha=main&per_page=50")).map((c) => String(c.commit?.message).split("\n")[0].match(/^(v\d+): .*\(#(\d+)\)$/)).find((m) => m && Number(m[2]) === pr)?.[1];
const parked = new Set();
const release = async (t, dir, did) => {
  const b = `${t.system ? "system" : "task"}/${t.id}-${t.h.slice(0, 4)}`;
  const all = await gh("GET", `pulls?state=all&head=acqcath:${encodeURIComponent(b)}`), open = all.filter((p) => p.state === "open");
  // the runner died while GitHub was checking and it went out meanwhile: that release counts, never a second one
  for (const p of all) { const v = await out(p.number); if (v) return { v, pr: p.number }; }
  git(dir, ["push", "-q", "-f", cfg.repo, `HEAD:refs/heads/${b}`]);
  const pr = open[0]?.number || (await gh("POST", "pulls", { title: t.local ? `fix: ${short(did, 90)}` : t.title, head: b, base: "main", body: `Task ${t.id}. ${did}` })).number;
  const old = (await gh("GET", `issues/${pr}/comments?per_page=100`)).length;
  // a pause guards another task: no release under it. Waiting here holds no seat (2026-12-31: two finished tasks kept both, the guarded one never started)
  if (/^[^:]+/.test(read(guardF())) && read(guardF()).split(":")[0] !== t.id) { parked.add(t.id); poked = true; poke?.(); }
  try { while (/^[^:]+/.test(read(guardF())) && read(guardF()).split(":")[0] !== t.id) await sleep(cfg.poll); } finally { parked.delete(t.id); }
  await gh("POST", "actions/workflows/degoog-release.yml/dispatches", { ref: "main", inputs: { pr: String(pr) } });
  for (let n = 1, end = Date.now() + 60 * MIN; Date.now() < end; n++, await sleep(cfg.poll)) {
    if (n % 8 === 0) { let v; try { v = await out(pr); } catch {} if (v) { try { await gh("PATCH", `pulls/${pr}`, { state: "closed" }); await main(["wake"]); } catch {} return { v, pr }; } }
    let c = []; try { c = (await gh("GET", `issues/${pr}/comments?per_page=100`)).slice(old); } catch { continue; } // GitHub away for a moment
    for (const { body } of c) {
      const v = body.match(/^Released (v\d+)/); if (v) return { v: v[1], pr };
      if (body.startsWith("**Not released.**")) return { why: body.slice(0, 6000), pr };
    }
  }
  return { why: "GitHub's check gave no answer in 60 min", pr, gone: true };
};

// ---------- a "run: " task: a script, no chat and no tokens (the PC's measuring jobs). `needs: docker mem>=12 disk>=30` is
// checked before it starts (tools, free GB); the whole output is kept in logs/, a failure carries its last lines
const lacks = (t) => String(t.needs || "").split(/\s+/).filter(Boolean).flatMap((n) => {
  const m = n.match(/^(mem|disk)>=([\d.]+)$/); if (!m) return Bun.which(n) ? [] : [`${n} is not installed`];
  let gb; if (m[1] === "mem") gb = os.freemem() / 2 ** 30; else { const s = fs.statfsSync(cfg.home); gb = (s.bavail * s.bsize) / 2 ** 30; }
  return gb >= Number(m[2]) ? [] : [`${m[1] === "mem" ? "free memory" : "free disk"} is ${gb.toFixed(1)} GB, it needs ${m[2]}`];
});
const runScript = (t, dir, onPid, quick = false) => new Promise((done) => {
  const miss = quick ? [] : lacks(t); if (miss.length) return done({ out: "failed", why: `not started: ${miss.join("; ")}` });
  const f = path.join(cfg.home, "logs", `${t.id}-${quick ? "try-" : ""}${Date.now()}.txt`), sh = path.join(cfg.home, "runs", `${t.id}.sh`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.mkdirSync(path.dirname(sh), { recursive: true });
  fs.writeFileSync(sh, `${script(t)}\n`); const fd = fs.openSync(f, "w"), env = { ...bare(E), GH_TOKEN: "none", GIT_TERMINAL_PROMPT: "0", GIT_CONFIG_GLOBAL: gitFile("git-chat", NOHELP), ...(quick ? { CT_TRY: "1" } : {}) };
  const p = spawn(E.CLAUDE_CODE_GIT_BASH_PATH || "bash", [sh.replace(/\\/g, "/")], { cwd: dir, env, windowsHide: true, detached: !WIN, stdio: ["ignore", fd, fd] });
  onPid(p.pid); let late = false, ended = false; const lid = setTimeout(() => { late = true; killTree(p.pid); }, (quick ? Number(E.CTR_TRY_MS) || 2 * MIN : Number(E.CTR_LATE_MS) || Math.max(10, t.min * 3) * MIN));
  const end = (code, e) => {
    if (ended) return; ended = true; clearTimeout(lid); fs.closeSync(fd);
    const all = read(f).trimEnd(), last = all.split("\n").filter((l) => l.trim());
    if (code === 0) return done({ out: "done", did: short(last.at(-1) || "it ran, with no output"), found: all.slice(-20000) });
    if (quick) return done({ out: "failed", why: short(`the quick try failed: ${late ? "it ran past 2 min" : e || `ended with code ${code}`}. Last lines: ${last.slice(-4).join(" | ").slice(-600)}`, 900), found: all.slice(-20000) });
    done({ out: "failed", why: short(`${late ? `ran past its ${Math.max(10, t.min * 3)} min` : e || `ended with code ${code}`}. Last lines: ${last.slice(-6).join(" | ").slice(-700)}`, 900), found: all.slice(-20000) });
  };
  p.on("error", (x) => end(-1, x.message)); p.on("close", (c) => end(c));
});

// ---------- ⚑ reports: each one waiting on degoog becomes a task by itself. It holds Alex's searches, so its text stays on the PC
// (reports/r<id>.md); the public queue only ever gets its number and how it ended. `report: <id>` in a dg task adds that report's text.
const REPORT = `The report below comes from Alex, through the flag button in degoog. It holds his private searches: never write a search, a
result or any other part of it into code, tests, file names or the result form (they are public); make up an example instead.
- Split his note into its asks and do every one. Fix the cause for every case and place it can happen (all tabs, phone and PC), not the one example.
- He may be carrying on from one of the reports just before it: read those first, and if the same thing was "fixed" there, that fix failed: find why.
- An ask that would make degoog worse: don't build it, say why in say. A question: answer it in say, in plain words.
- Add every report number you handled to degoog/wip/files/fixed.json as "<number>": "next" (the release fills in its version).
- Pictures of his screen, if any, are listed as files: look at them.
Done when: every ask in the note is met, a test made from it fails on the old code and passes now, and the report's number is in fixed.json.`;
// the version degoog runs, from its own files (the status post can be hours old: its service allows only so many a day)
const installed = () => { if (!cfg.engine) return ""; try { return (String(spawnSync(cfg.engine, ["exec", degoogBox(), "sh", "-c", "grep -h -o -m1 'clean-titles v[0-9]*' /app/src/public/ct/ct.*.js"], { encoding: "utf8", windowsHide: true, timeout: 60000 }).stdout).match(/v\d+/) || [""])[0]; } catch { return ""; } };
const degoogBox = () => { const r = (a) => String(spawnSync(cfg.engine, a, { encoding: "utf8", windowsHide: true, timeout: 60000 }).stdout || "").trim(); return r(["ps", "-q", "--filter", "volume=/app/data"]).split("\n")[0].trim(); };
const bridge = (qs) => {
  const c = degoogBox(); if (!c) throw new Error("degoog isn't running");
  const r = spawnSync(cfg.engine, ["exec", c, "bun", "/app/data/plugins/clean-titles/bridge.js", "flags", qs], { encoding: "utf8", windowsHide: true, timeout: 120000, maxBuffer: 1 << 26 });
  let j; try { j = JSON.parse(r.stdout); } catch { throw new Error(`degoog's answer is unreadable: ${short(r.stdout || r.stderr || r.error?.message)}`); }
  if (j.err) throw new Error(`degoog said: ${short(j.err)}`); return j;
};
// the report's text with its pictures fetched and opened (AES-256-GCM: iv 12 | data | tag 16) beside it
const reportText = async (j, dir) => {
  let text = String(j.prompt || ""), n = 0;
  for (const m of [...text.matchAll(/'url':\s*'(https:\/\/ntfy\.sh\/file\/[^']+)'[^}]*?'k':\s*'([\w-]+)'|'k':\s*'([\w-]+)'[^}]*?'url':\s*'(https:\/\/ntfy\.sh\/file\/[^']+)'/g)]) {
    const url = m[1] || m[4], k = m[2] || m[3];
    try {
      const b = Buffer.from(await (await fetch(url, { signal: AbortSignal.timeout(60000) })).arrayBuffer()), d = crypto.createDecipheriv("aes-256-gcm", Buffer.from(k, "base64url"), b.subarray(0, 12));
      d.setAuthTag(b.subarray(b.length - 16)); fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, `screen-${++n}.png`); fs.writeFileSync(f, Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()])); text = text.replace(url, f);
    } catch (e) { text = text.replace(url, `(picture lost: ${short(e.message, 60)})`); }
  }
  return text;
};
const repDir = () => path.join(cfg.home, "reports");
const takeReports = async (say) => {
  if (!cfg.engine) return;
  try {
    const j = bridge("prompt=1"), ids = String(j.ids || "").split(",").filter((x) => /^\d+$/.test(x)); // a failed self-check (issue) is no report: `?` shows it
    if (!ids.length) return;
    const id = `r${ids[0]}`, f = path.join(repDir(), `${id}.md`);
    if (!fs.existsSync(f)) { const text = await reportText(j, path.join(repDir(), id)); fs.mkdirSync(repDir(), { recursive: true }); fs.writeFileSync(f, `title: fix: report ${ids.join(", ")}\narea: report\nmin: 25\n---\n${REPORT}\n\n${text}\n`); }
    bridge(`sent=1&issue=0&ids=${ids.join(",")}`); say(`report ${ids.join(",")} is now task ${id}`);
  } catch (e) { say(`reports: ${short(e.message)}`); }
};
const serverMet = () => { if (!cfg.engine) return []; try { return JSON.parse(spawnSync(cfg.engine, ["exec", degoogBox(), "cat", "/app/data/plugins/clean-titles/pc.json"], { encoding: "utf8", windowsHide: true, timeout: 60000 }).stdout).met || []; } catch { return []; } };
const localTasks = (s) => (fs.existsSync(repDir()) ? fs.readdirSync(repDir()) : []).filter((f) => /^r\d+\.md$/.test(f)).map((f) => ({ ...parseTask(f.slice(0, -3), read(path.join(repDir(), f))), local: true }))
  .filter((t) => { if (!s.dropped.includes(t.id) && stateOf(t, s.log).st !== "done") return true; fs.rmSync(path.join(repDir(), `${t.id}.md`), { force: true }); fs.rmSync(path.join(repDir(), t.id), { recursive: true, force: true }); return false; });

// ---------- one task, start to end: every way out returns an outcome
const work = (id) => path.join(cfg.home, "w", id);
// A Windows shell's "> NUL" in bash makes a real file named NUL: git can't add it and a plain delete can't remove its folder
// (280's 33 minutes of work were lost to one, 2026-12-27). It is left out of every save; the \\\\?\\ form deletes it.
const stage = (w) => git(w, ["add", "-A", "--", ".", ...["nul", "con", "aux", "prn"].map((x) => `:(exclude,icase,glob)**/${x}`)]);
const rmWork = (w) => {
  try { fs.rmSync(w, { recursive: true, force: true }); } catch (e) { if (!WIN) throw e; }
  if (WIN && fs.existsSync(w)) spawnSync("cmd.exe", ["/d", "/s", "/c", `"rd /s /q "\\\\?\\${path.resolve(w)}""`], { windowsHide: true, windowsVerbatimArguments: true, timeout: 60000 });
  if (fs.existsSync(w)) throw new Error(`its old copy could not be removed: ${w}`);
};
const copy = (t) => {
  const base = path.join(cfg.home, "repo"), w = work(t.id);
  if (!fs.existsSync(path.join(base, ".git"))) { fs.rmSync(base, { recursive: true, force: true }); git("", ["clone", "-q", "--filter=blob:none", "--no-checkout", "--single-branch", "--branch", "main", "-c", "core.autocrlf=false", "-c", "core.longpaths=true", cfg.repo, base], { ms: 900000 }); }
  whole(base); git(base, ["fetch", "-q", "origin", "main"]);
  rmWork(w); git(base, ["worktree", "prune"]);
  git(base, ["worktree", "add", "-q", "--detach", "--no-checkout", w, "FETCH_HEAD"]);
  // without the repo's own chat rules (CLAUDE.md, .claude) and the old pause file: they are for the system this replaces
  git(w, ["sparse-checkout", "set", "--no-cone", "/degoog/"]);
  git(w, ["checkout", "-q", "--detach", "HEAD"]);
  let clash = [];
  if (t.from) { // generated files take main's side (the build remakes them); line endings alone never clash; real clashes stay as marks for the chat
    const mine = git(base, ["rev-parse", "-q", "--verify", `refs/heads/${t.from}`], { ok: true }); // a report's kept work lives only in the PC's own clone
    if (mine) git(w, ["fetch", "-q", base, `refs/heads/${t.from}`]); else git(w, ["fetch", "-q", "origin", t.from]);
    if (git(w, [...ID, "merge", "-q", "--no-edit", "-X", "ignore-space-at-eol", "FETCH_HEAD"], { ok: true }) === null) {
      const gen = read(path.join(w, "degoog/wip/gen.list")).split("\n").filter(Boolean), u = git(w, ["diff", "--name-only", "--diff-filter=U"]).split("\n").filter(Boolean);
      if (!u.length) git(w, ["merge", "--abort"], { ok: true }), git(w, [...ID, "merge", "-q", "--no-edit", "FETCH_HEAD"]); // no clash: git's own words
      for (const f of u.filter((x) => gen.includes(x))) git(w, ["checkout", "-q", "--ours", "--", f]);
      clash = u.filter((x) => !gen.includes(x));
      git(w, ["add", "-A"]); if (!clash.length) git(w, [...ID, "commit", "-q", "--no-edit"]);
    }
  }
  if (fs.existsSync(path.join(w, "degoog/wip/package.json"))) spawnSync(process.execPath, ["install"], { cwd: path.join(w, "degoog/wip"), windowsHide: true, timeout: 300000 });
  return clash;
};
const NOCHAT = /No conversation found|No deferred tool marker/;
export const nochat = (why) => NOCHAT.test(why || "");
const runTask = async (t, log) => {
  const rf = path.join(cfg.home, "runs", `${t.id}.json`), save = (x) => { fs.mkdirSync(path.dirname(rf), { recursive: true }); fs.writeFileSync(rf, JSON.stringify(x)); };
  let run = {}; try { run = JSON.parse(read(rf)); } catch {}
  // this exact task was cut off: go on in its own chat and copy. Held before its chat ever began (degoog or GitHub away) = there is
  // no chat to go on in: it starts fresh (r1796974724393 failed with "No conversation found", 2026-12-26)
  const again = run.h === t.h && run.sid && run.began && fs.existsSync(work(t.id));
  if (!again) run = { h: t.h, sid: crypto.randomUUID(), tries: 0, spent: 0, away: run.h === t.h ? run.away : 0 };
  if (t.rep && run.rep !== t.rep) { run.rep = t.rep; run.spent = 0; } // its one repair gets its own 3 times min
  const sum = { cost: 0, turns: 0, known: true, refused: [] };
  const go = async (text, resume) => {
    if (stopping.has(t.id)) return { out: "stopped", why: "dropped, or its text changed, while it ran", refused: [] };
    const left = budget(run, t);
    if (left <= 0) return { out: "failed", why: `stopped: all its tries together ran past its ${Math.round(limitMs(t) / MIN)} min (3 times its min)`, cost: 0, turns: 0, refused: [] };
    run.tries++; run.began = true; save(run);
    const t0 = Date.now();
    const r = await chat(t, work(t.id), text, { sid: run.sid, left, resume, n: run.tries > 1 ? `-${run.tries}` : "", pid: (pid) => { run.pid = pid; save(run); } });
    if (r.out !== "usage" && r.out !== "signin") run.spent = (run.spent || 0) + Date.now() - t0;
    if (stopping.has(t.id)) return { ...r, out: "stopped", why: "dropped, or its text changed, while it ran", refused: r.refused || [] };
    if (r.out === "usage" || r.out === "signin") run.tries--; // not its fault: doesn't count
    if (r.answered) sum.worked = true;
    run.claim = r.out === "claims" ? r : null; save(run);
    if (r.cost == null) sum.known = false; else sum.cost = resume ? Math.max(sum.cost, r.cost) : sum.cost + r.cost; // a resumed chat reports its whole total
    sum.turns += r.turns || 0; sum.refused.push(...r.refused);
    return r;
  };
  const end = ({ answered, ...o }) => ({ ...o, ...(sum.worked && o.out !== "usage" && o.out !== "signin" ? { worked: true } : {}), cost: sum.known ? Math.round(sum.cost * 1e4) / 1e4 : null, turns: sum.turns, ...(sum.refused.length ? { refused: sum.refused.slice(0, 5).map((x) => (t.local || t.report ? `${x.split(" ")[0]} (a report's task: not shown)` : x)) } : {}) });
  try {
    const held = again ? [] : copy(t);
    if (t.report && !t.asked) { const j = bridge(`prompt=1&only=${t.report}`); if (!j.ids) throw new Error(`report ${t.report} is not on degoog any more`); t = { ...t, asked: true, text: `${t.text}\n\n${REPORT.replace(/\nDone when:.*$/s, "")}\n\n${await reportText(j, path.join(repDir(), t.id))}` }; }
    const w = work(t.id);
    const CUT = "You were cut off. Look at what is already done in your copy, finish only what is missing, check it, then fill in the result form.";
    if (again && run.tries >= 3) return end({ out: "failed", why: "it was cut off 3 times" });
    if (t.kind === "run" && t.rep) { // its one repair: a chat may change the script, then it runs again
      const sf = path.join(w, "task.sh"), old = script(t); if (!again || !fs.existsSync(sf)) fs.writeFileSync(sf, `${old}\n`);
      const r = await go(again ? CUT : brief(t), !!again);
      if (r.out !== "claims") return end(r.out === "crash" ? { out: "failed", why: r.why } : r);
      const now = read(sf).replace(/\r\n/g, "\n").trimEnd(), far = newHosts(t.raw, now), wp = winPaths(now);
      if (far) return end({ ...r, out: "needs", why: far });
      if (wp) return end({ ...r, out: "failed", why: `its repaired script: ${wp}` });
      const i = t.text.indexOf(old); t = { ...t, text: t.text.slice(0, i) + now + t.text.slice(i + old.length) };
    }
    if (t.kind === "run") { run.tries++; run.began = true; save(run); 
      if (t.min > TRY_OVER) { const q = await runScript(t, w, (pid) => { run.pid = pid; save(run); }, true); if (q.out !== "done") return end(q); }
      return end(await runScript(t, w, (pid) => { run.pid = pid; save(run); })); }
    // cut off while its finished work was being checked: no new chat turn, only the check again
    let r = again && run.claim ? run.claim : await go(again ? CUT : brief(t) + (held.length ? `

The kept work you go on from clashes with main: ${held.join(", ")} hold${held.length > 1 ? "" : "s"} both versions between <<<<<<< and >>>>>>> marks in your copy. Keep what both sides meant and remove the marks.` : ""), !!again);
    // Claude has no such chat (it died before saving anything, 267 on 2026-12-26), or won't go on in it ("No deferred tool marker":
    // 317, cut by the PC turning off on 2026-12-30, used up its one repair on that): the same task from its start, in a new one
    if (again && !run.claim && NOCHAT.test(r.why || "")) { copy(t); run.sid = crypto.randomUUID(); run.tries = 0; r = await go(brief(t), false); }
    // every later resume (crash retry, join with main, "Not accepted") can meet the same: its work stays, a new chat gets the brief and the words
    const more = async (text) => { const x = await go(text, true); if (!NOCHAT.test(x.why || "")) return x; run.sid = crypto.randomUUID(); return go(`${brief(t)}

A first chat already worked on this; its work is in your copy. ${text}`, false); };
    for (let refusedPr = 0, joined = false, clash = held, fixes = 0, paper = 0; ; ) {
      if (r.out === "crash" && run.tries < 2) { r = await more(CUT); continue; }
      if (r.out === "crash") return end({ out: "failed", why: r.why });
      if (r.out !== "claims") return end(r);
      // its word is a claim: the checks below decide
      const miss = String(t.files || "").split(/\s+/).filter((f) => f && !fs.existsSync(path.join(w, f)));
      let bad = miss.length ? `it said done, but ${miss.join(", ")} does not exist` : "";
      if (!bad && t.kind === "find") { if (r.found.trim().length < 40) bad = "it said done, but returned no findings"; else return end({ ...r, out: "done" }); }
      if (!bad && t.kind === "drill") return end({ ...r, out: "done" });
      if (!bad) {
        const gen = read(path.join(w, "degoog/wip/gen.list")).split("\n").filter(Boolean);
        if (gen.length) git(w, ["checkout", "-q", "HEAD", "--", ...gen], { ok: true }); // the check rebuilds these
        stage(w);
        if (git(w, ["diff", "--cached", "--quiet"], { ok: true }) === null) git(w, [...ID, "commit", "-q", "-m", t.title]);
        clash = clash.filter((f) => /^(?:<{7}|>{7}) /m.test(read(path.join(w, f))));
        if (clash.length) bad = `${clash.join(", ")} still holds <<<<<<< or >>>>>>> marks`;
        else if ((clash = joinMain(w, gen)).length && !joined) {
          joined = true; // main moved on while it worked (175's $6 of work was refused for that, 2026-12-23): its own chat joins the two, no repair used up
          r = await more(`Other work was released meanwhile and touches the same lines. It is now in your copy; ${clash.join(", ")} hold${clash.length > 1 ? "" : "s"} both versions between <<<<<<< and >>>>>>> marks. Keep what both sides meant, remove the marks, run every test again, then fill in the result form (did = your whole change, as before).`);
          continue;
        }
        const files = git(w, ["diff", "--name-only", "refs/remotes/origin/main...HEAD"]).split("\n").filter(Boolean);
        const lock = t.system ? [] : files.filter((f) => LOCKED.test(f));
        if (bad) {} else if (!files.length && t.rep) return end({ ...r, out: "done" }); // its repair found nothing to build, and said why
        else if (!files.length) bad = "it said done, but changed nothing";
        else if (lock.length) bad = `it changed ${lock.join(", ")}, which a task may not`;
        else {
          const rel = await release(t, w, r.did);
          if (rel.v) return end({ ...r, out: "done", v: rel.v, pr: rel.pr });
          if (rel.gone) return end({ ...r, out: "failed", why: rel.why, pr: rel.pr });
          if (paperwork(rel.why) && paper++ < 2) continue; // joinMain above takes main again, release() reuses its pull request
          bad = `GitHub's check refused it:\n${rel.why}`; refusedPr = rel.pr;
        }
      }
      if (fixes++ >= 1) return end({ ...r, out: "failed", why: refusedPr ? `${gist(bad)}; its work is kept on PR #${refusedPr}` : short(bad, 900), ...(refusedPr ? { pr: refusedPr } : {}) }); // one try to repair, at once (later it would re-read the whole chat)
      r = await more(`Not accepted. ${bad}\nFix the cause (not the check), verify it, then fill in the result form.`);
    }
  } catch (e) {
    // GitHub or the network away: the work stays, tried again in 10 min, 6 times
    run.away = (run.away || 0) + 1; if (fs.existsSync(work(t.id))) save(run);
    return end(/^git (?:clone|fetch|push|worktree)|^GitHub|^degoog |fetch|network|timed? ?out|ENOTFOUND|ECONN/i.test(e.message) && run.away < 6 ? { out: "away", why: short(e.message) } : { out: "failed", why: `the runner could not finish it: ${short(e.message)}` });
  }
  finally { try { killTree(run.pid); } catch {} }
};
// work that didn't get out is never thrown away (158 and 195 lost $15 of it, 2026-12-23): branch kept/<id>-<text>, for a next try's
// `from:`. A report's task (its files may hold his searches) keeps it as a branch in the PC's own clone only, never pushed (task 374:
// 368 stopped with 23 min of work and lost it); sweepKept() removes it when the task is done or dropped.
const keep = (t) => {
  if (t.kind === "run" || t.kind === "drill") return "";
  try {
    const w = work(t.id), b = `kept/${t.id}-${t.h.slice(0, 4)}`, gen = read(path.join(w, "degoog/wip/gen.list")).split("\n").filter(Boolean);
    git(w, ["fetch", "-q", "origin", "+main:refs/remotes/origin/main"]); git(w, ["merge", "--abort"], { ok: true }); if (gen.length) git(w, ["checkout", "-q", "HEAD", "--", ...gen], { ok: true }); stage(w);
    if (git(w, ["diff", "--cached", "--quiet"], { ok: true }) === null) git(w, [...ID, "commit", "-q", "-m", `unfinished: ${t.title}`]);
    if (!git(w, ["diff", "--name-only", "refs/remotes/origin/main...HEAD"]).trim()) return "";
    if (t.local || t.report) git(w, ["branch", "-f", b, "HEAD"]); else git(w, ["push", "-q", "-f", cfg.repo, `HEAD:refs/heads/${b}`]);
    return b;
  } catch { return ""; }
};
// the PC-only kept branches whose task is done or gone (dropped), and that no live task goes on from, are deleted
const sweepKept = (tasks, log, busy, say) => {
  const base = path.join(cfg.home, "repo"); if (!fs.existsSync(path.join(base, ".git"))) return;
  for (const b of git(base, ["for-each-ref", "--format=%(refname:short)", "refs/heads/kept/"], { ok: true })?.split("\n").filter(Boolean) || []) {
    const id = b.slice(5).replace(/-\w{4}$/, "");
    if (!tasks.some((t) => (t.id === id || t.from === b) && stateOf(t, log).st !== "done") && !busy.has(id)) { git(base, ["branch", "-D", b], { ok: true }); say(`dropped the PC-only branch ${b}`); }
  }
};
const clean = (t) => { fs.rmSync(path.join(cfg.home, "runs", `${t.id}.json`), { force: true }); if (t.report) fs.rmSync(path.join(repDir(), t.id), { recursive: true, force: true }); try { rmWork(work(t.id)); git(path.join(cfg.home, "repo"), ["worktree", "prune"], { ok: true }); } catch {} };

// ---------- the PC's loop
// the PC looks again at the latest at `ms` (next-run.txt; an earlier time there stays)
const wakeAt = (ms) => { if (!cfg.next) return; const cur = Date.parse(read(cfg.next).trim()); if (!(cur > Date.now()) || cur > ms) fs.writeFileSync(cfg.next, new Date(ms).toISOString()); };
// a game or another full-screen app: running chats go on, new ones wait
const gaming = () => WIN && /^[234]$/.test((spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "Add-Type -Namespace C -Name Q -MemberDefinition '[DllImport(\"shell32.dll\")] public static extern int SHQueryUserNotificationState(out int s);'; $s=0; [void][C.Q]::SHQueryUserNotificationState([ref]$s); $s"], { encoding: "utf8", windowsHide: true, timeout: 30000 }).stdout || "").trim());
const holdF = () => path.join(cfg.home, "hold");
// held while a pause guards a task (`pause --for`): autoupdate-job.ps1 installs nothing and release() sends nothing for another task
const guardF = () => path.join(cfg.home, "guard");
// One runner at a time (it holds a local port). A second start only pokes the first, which then looks at the queue at once; it never
// takes over (a take-over once left nobody running: the old one had gone, the new one never bound the port, 2026-12-23). A new version
// on disk is started by the old one itself, once no chat is running.
// It waits for a known time HERE, awake: the watcher reads next-run.txt only before it falls asleep, so a time written later was
// missed and everything stood still from 3:50 to 11:18 after a usage limit (2026-12-23). next-run.txt stays for when this process dies.
let poke = null, poked = false;
const nap = async (until) => { while (!poked && Date.now() < until) await Promise.race([sleep(Math.min(until - Date.now(), 10 * MIN)), new Promise((r) => (poke = r))]); poked = false; };
const grab = () => { try { return Bun.listen({ hostname: "127.0.0.1", port: cfg.port, socket: { data() {}, open(s) { poked = true; poke?.(); s.write("ok"); s.end(); } } }); } catch { return null; } };
// true = the running one heard it
const pokeIt = () => new Promise((done) => { const t = setTimeout(() => done(false), 3000), end = (v) => { clearTimeout(t); done(v); }; try { Bun.connect({ hostname: "127.0.0.1", port: cfg.port, socket: { data() { end(true); }, close() {}, error() { end(false); }, connectError() { end(false); } } }).catch(() => end(false)); } catch { end(false); } });
const SELF = import.meta.path, BORN = read(SELF);
// Task push-retry: a stop over an error sets its own next try: 1, 2, 4, 8, 16, then every 30 min, until the work goes through
export const retryGap = (n) => Math.min(30 * MIN, cfg.retry * 2 ** n);
// only Alex's pause (with nothing running or unsent) ends it without a next try; a game and the sign-in hold are not errors and never get here
export const comesBack = (paused, running, unsent) => !paused || running > 0 || unsent > 0;
// the runner holds the sign-in the job gave it at its start (GH_TOKEN); a refused push/fetch asks gh for its current one, as the job's Pick-Token does
const authRefused = (m) => /Invalid username or token|Authentication failed|could not read Username|Bad credentials|Permission denied|HTTP 40[13]/i.test(String(m));
const freshToken = () => {
  try {
    const env = { ...E }; delete env.GH_TOKEN; delete env.GITHUB_TOKEN;
    const r = spawnSync("gh", ["auth", "token"], { encoding: "utf8", windowsHide: true, timeout: 20000, env });
    const t = r.status === 0 ? String(r.stdout).trim() : "";
    if (t && t !== E.GH_TOKEN) { E.GH_TOKEN = t; return true; }
  } catch {}
  return false;
};
const auto = (t) => ({ ...(t.rep || t.fu ? { auto: 1 } : {}), ...(t.rep ? { rep: 1 } : {}), ...(t.fu ? { fu: t.fu } : {}) });
const loop = async () => {
  let lock = null;
  for (let i = 0; !lock; i++) { lock = grab(); if (lock) break; if (await pokeIt()) return "already running"; if (i >= 20) return "the port is taken, and nobody answers on it"; await sleep(500); }
  const say = (x) => { fs.mkdirSync(cfg.home, { recursive: true }); fs.appendFileSync(path.join(cfg.home, "runner.log"), `${new Date().toISOString()} ${x}\n`); };
  const q = new Queue(path.join(cfg.home, "queue")), live = new Map();
  let beat = 0, last = null, fails = 0, stopWhy = "";
  const unsent = []; // finished tasks whose end row the queue refused: sent again, never run again
  say("started");
  const flush = () => {
    while (unsent.length) {
      const { row, found, t } = unsent[0];
      q.push(`${row.id} ${row.out}`, (d) => {
        fs.appendFileSync(path.join(d, "log.jsonl"), `${hide(JSON.stringify(row))}
`);
        if (found?.trim()) { fs.mkdirSync(path.join(d, "found"), { recursive: true }); fs.writeFileSync(path.join(d, "found", `${row.id}.md`), hide(found)); }
      });
      unsent.shift();
      say(`end ${row.id} ${row.out} ${short(row.why, 200)}${row.kept ? ` kept ${row.kept}${row.pc ? " (only on the PC, never pushed)" : ""}` : ""}`);
      if (row.out !== "held") clean(t); // a held one keeps its chat and copy
    }
  };
  try {
    for (;;) {
      let threw = false;
      try {
        flush();
      if (Date.now() - beat > 30 * MIN) { beat = Date.now(); wakeAt(beat + 35 * MIN); } // if this process dies, the job starts it again and the cut-off task goes on
      await takeReports(say);
      const s = (last = q.pull()), now = Date.now(); s.tasks.push(...localTasks(s)); s.tasks.push(...followUps(s.tasks, s.log, now, s.dropped));
      sweepKept(s.tasks, s.log, live, say);
      const g = guardOf(s.paused, s.tasks, s.log);
      if (g?.over) { q.push(`pause for ${g.id} lifted: it ended`, (d) => { if (read(path.join(d, "pause")).trim() === s.paused) fs.rmSync(path.join(d, "pause"), { force: true }); }); say(`pause for ${g.id} lifted`); s.paused = ""; }
      if (g && !g.over) fs.writeFileSync(guardF(), `${g.id}: ${g.why}`);
      else if (fs.existsSync(guardF())) { fs.rmSync(guardF(), { force: true }); wakeAt(now + MIN); } // the install it held back comes at the job's next look
      const f = await feed(), hold = Number(read(holdF())) || 0;
      if (s.tasks.some((t) => t.when)) f.st = { ...f.st, met: serverMet() };
      // started by a runner that died: it goes on (runTask resumes its chat); its line in the log stays "running"
      for (const t of gone([...live.values()], s.tasks)) if (!stopping.has(t.id)) { stopping.add(t.id); say(`stop ${t.id}: dropped or changed`); try { killTree(JSON.parse(read(path.join(cfg.home, "runs", `${t.id}.json`))).pid); } catch {} }
      const orphan = s.tasks.filter((t) => !live.has(t.id) && stateOf(t, s.log).st === "running");
      const p = plan({ all: s.tasks, tasks: s.tasks.filter((t) => !orphan.includes(t)), log: s.log, feed: f.st, now, paused: s.paused, hold, busy: [...live.values(), ...orphan], idle: [...parked] });
      if (p.expire.length) q.log(...p.expire.map(({ t, why }) => ({ t: now, k: "end", id: t.id, h: t.h, out: "needs", why })));
      const busy = p.start.length + orphan.length > 0 && gaming();
      const pc = s.log.filter((r) => r.k === "pc").at(-1) || {}, ver = installed() || pc.ver;
      const newer = read(SELF) !== BORN, upd = holdsForUpdate(newer, [...live.values()].map((t) => stateOf(t, s.log).at || now), now);
      const waitFor = upd ? [...live.keys()].join(", ") : "";
      if (busy !== !!pc.busy || ver !== pc.ver || waitFor !== (pc.upd || "")) q.log({ t: now, k: "pc", id: "pc", busy, ver, ...(waitFor ? { upd: waitFor } : {}) }); // so `?` can say why nothing starts, and what is on the PC
      const start = busy || upd || (newer && !live.size) ? [] : [...orphan.filter((t) => (hold <= now || t.kind === "run") && (!s.paused || !g || t.id === g.id)), ...p.start];
      const fresh = start.filter((t) => !orphan.includes(t));
      if (fresh.length) q.log(...fresh.map((t) => ({ t: now, k: "start", id: t.id, h: t.h, m: t.model || "sonnet", ...(t.local ? { title: t.title, min: t.min } : {}), ...auto(t) })));
      for (let t of start) {
        if (orphan.includes(t) && stateOf(t, s.log).rep) t = { ...t, rep: 1 }; // a repair cut off: it goes on as the repair
        if (t.rep) { // its words: the failed end row, what it found, the end of its last log
          const f = s.log.filter((r) => r.id === t.id && r.h === t.h && r.k === "end" && r.out === "failed").at(-1) || { out: "failed", why: "unknown" };
          if (f.kept && !t.from) t = { ...t, from: f.kept };
          const ld = path.join(cfg.home, "logs"), lf = (fs.existsSync(ld) ? fs.readdirSync(ld) : []).filter((x) => x.startsWith(`${t.id}-`)).map((x) => path.join(ld, x)).sort((a, b) => fs.statSync(a).mtimeMs - fs.statSync(b).mtimeMs).at(-1);
          t = { ...t, text: t.text + repairText(f, read(path.join(q.dir, "found", `${t.id}.md`)), lf ? hide(read(lf).trim().slice(-3000)) : "", t.kind === "run") };
        }
        say(`start ${t.id}`);
        const at = stateOf(t, s.log).at || now;
        t.end = runTask(t).then((o) => ({ t, o, at })); live.set(t.id, t);
      }
      if (!live.size) {
        if (busy) { await nap(now + MIN); continue; }
        if (newer) { say("a new version is here: starting it"); lock.stop(true); spawn(process.execPath, [SELF, "run"], { env: process.env, cwd: cfg.home, detached: true, stdio: "ignore", windowsHide: true }).unref(); return "a new version goes on"; }
        if (poked) { poked = false; continue; } // something came in just now
        if (hold <= now) break; // tasks waiting for a number are woken by degoog's own server (waits.json)
        wakeAt(hold); say(`waits until ${new Date(hold).toISOString()}`);
        await nap(hold);
        continue;
      }
      const e = await Promise.race([...[...live.values()].map((t) => t.end), nap(Date.now() + MIN).then(() => null)]); // a new task pokes; 1 min: a pause or a drop shows up too
      if (!e) continue;
      live.delete(e.t.id); stopping.delete(e.t.id);
      const { found, ...o } = e.o, row = { t: Date.now(), k: "end", id: e.t.id, h: e.t.h, ...o, ...auto(e.t), ...(e.t.raw?.match(/\d{10,}/g) ? { reps: [...new Set(e.t.raw.match(/\d{10,}/g))] } : {}), min: Math.round((Date.now() - e.at) / 6000) / 10, est: e.t.min };
      if (o.out === "usage") Object.assign(row, claudeSide(last.log, e.t, o.why, Date.now()));
      if (o.out === "away") { row.out = "held"; row.until = Date.now() + 10 * MIN; row.why = `GitHub can't be reached: ${o.why}`; }
      if (o.out === "signin") { row.out = "held"; row.why = "the PC's Claude is signed out"; row.until = Date.now() + 60 * MIN; fs.writeFileSync(path.join(cfg.home, "signed-out"), row.why); }
      else fs.rmSync(path.join(cfg.home, "signed-out"), { force: true });
      if (e.t.kind === "drill" && o.out === "signin") { row.out = "failed"; delete row.until; fs.rmSync(path.join(cfg.home, "signed-out"), { force: true }); }
      if (/^(?:failed|needs)$/.test(row.out) && !row.pr) { const b = keep(e.t); if (b) { row.kept = b; if (e.t.local || e.t.report) row.pc = 1; } }
      if (row.until) fs.writeFileSync(holdF(), String(row.until));
      unsent.push({ row, found, t: e.t });
      flush();
      } catch (e) {
        threw = true;
        // paused, and nothing running or unsent: the pause is the reason to end; anything else comes back by itself
        if (!comesBack(last?.paused, live.size, unsent.length)) throw e;
        if (authRefused(e.message)) freshToken();
        const gap = retryGap(fails++), at = Date.now() + gap;
        fs.writeFileSync(path.join(cfg.home, "error.txt"), short(e.message)); wakeAt(at);
        if (fails === 1) { stopWhy = short(e.message, 200); say(`stopped: ${short(e.stack || e.message, 400)}; trying again at ${new Date(at).toISOString()}, then 2x longer apart, at most every 30 min, until it goes through`); }
        await nap(at);
      } finally {
        if (!threw && fails) { say(`back after ${fails} tries (it had stopped over: ${stopWhy})`); fails = 0; fs.rmSync(path.join(cfg.home, "error.txt"), { force: true }); }
      }
    }
  } catch (e) { say(`error ${e.stack || e.message}`); fs.writeFileSync(path.join(cfg.home, "error.txt"), short(e.message)); wakeAt(Date.now() + 10 * MIN); throw e; }
  finally { lock.stop(true); say("ended"); }
  return "nothing left to start";
};

// before each start on the PC: everything a task needs, tried for real, so a missing piece is named at once, not found by a task
const preflight = async () => {
  try { // its own copy of the queue: a runner may be at work in the other one
    const q = new Queue(path.join(cfg.home, "queue-check")), s = q.pull();
    // what waits for a number: degoog's server checks these against its status and wakes the PC (the job hands them over)
    fs.writeFileSync(path.join(cfg.home, "waits.json"), JSON.stringify(s.tasks.filter((t) => t.when && stateOf(t, s.log).st === "new").map((t) => ({ n: t.id, when: t.when }))));
    // "fetch first" = the other writer was a moment quicker: the push itself is allowed (once this kept the PC still for 10 min, 2026-12-23)
    try { git(q.dir, ["push", "-q", "--dry-run", cfg.repo, "HEAD:refs/heads/queue"]); } catch (e) { if (!/fetch first|non-fast-forward/.test(e.message)) throw e; }
    const repo = await gh("GET", ""); if (repo.permissions && !repo.permissions.push) throw new Error("the PC's GitHub token can't write to the repo");
    const c = spawnSync(cfg.claude, ["--version"], { encoding: "utf8", windowsHide: true, timeout: 60000 });
    if (c.status !== 0) throw new Error(`the Claude CLI doesn't run: ${short(c.error?.message || c.stderr || `exit ${c.status}`)}`);
    return "ready";
  } catch (e) { return `not ready: ${short(e.message)}`; }
};

// ---------- the status (`?`), sorted by who has to act, so the dg chat's answer can be five lines: what Alex decides, what dg settles
// itself before it answers, what Alex will notice, when the rest is done. --all adds every result in full.
const clock = (ms, now) => { const o = { timeZone: "America/New_York" }, d = (x) => new Date(x).toLocaleDateString("en-US", o); const hm = new Date(ms).toLocaleTimeString("en-US", { ...o, hour: "numeric", minute: "2-digit" }); return d(ms) === d(now) ? hm : `${new Date(ms).toLocaleDateString("en-US", { ...o, weekday: "short" })} ${hm}`; };
export const status = ({ tasks, log, paused, seen, now, feed: f, hold = 0, holdWhy = "", holdKnown = true, moved = 0, dropped = [], all = false }) => {
  // a report's task file stays on the PC: what the log says about it is all the status needs
  const mine = new Set(tasks.map((t) => t.id)), last = new Map(); for (const r of log) if (r.k === "start" && r.title && !mine.has(r.id)) last.set(r.id, r);
  tasks = [...tasks, ...[...last.values()].filter((r) => !dropped.includes(r.id)).map((r) => ({ id: r.id, h: r.h, title: r.title, kind: "fix", min: r.min, area: "report", after: [], raw: r.title, text: "Done when: x" }))].filter((t) => mine.has(t.id) || stateOf(t, log).st !== "done");
  const fus = followUps(tasks, log, now, dropped); tasks.push(...fus);
  const at = (x) => clock(x, now), tm = times({ tasks, log, now, hold, feed: f.st }), p = plan({ tasks, log, feed: f.st, now, paused: "", hold, slots: 0 }), pw = plan({ tasks, log, feed: f.st, now, paused: "", hold, slots: 1e3 }).why;
  const S = { need: [], fail: [], see: [], now: [], next: [], talk: [], pc: [] }, waits = [], name = (t) => `${t.id} ${t.title.replace(/^\w+: /, "")}`;
  const usd = (r) => (r.cost == null ? "cost unknown" : `$${r.cost.toFixed(2)}`);
  const pcRow = log.filter((r) => r.k === "pc").at(-1), busy = pcRow?.busy ? pcRow.t : 0;
  // something could start beside what runs and the queue hasn't moved for 15 min: say so, never "starts ~now" for ever. A running task
  // doesn't excuse it (task 329: 317 "ran" from 9:18 PM, its runner was gone, and 318.1 slid "starts ~now" through two wakes)
  const running = tasks.filter((t) => stateOf(t, log).st === "running");
  const stuck = !paused && !busy && hold <= now && moved && now - moved > 15 * MIN && plan({ tasks: tasks.filter((t) => !running.includes(t)), all: tasks, log, feed: f.st, now, paused: "", hold, busy: running }).start.length;
  // task 341: a task far past its limit while the queue hasn't moved for 15 min (317 on 2026-12-30: the PC was off since 12:18 AM): no
  // times for it or for what waits, they could not come true; "not moving" until the PC says something
  const far = (t) => now - stateOf(t, log).at > Math.max(10, t.min * 3) * 2 * MIN;
  const lost = !paused && !busy && moved && now - moved > 15 * MIN && running.find(far);
  // what it waits for: its own number, or that of the task it comes after (never "undefined")
  const waitsFor = (t, seen = []) => {
    if (t.when) return `waits for ${t.when}, until ${t.by} at the latest`;
    const a = t.after.map((id) => tasks.find((x) => x.id === id)).find((x) => x && !tm[x.id] && !seen.includes(x.id)), st = a && stateOf(a, log).st;
    return !a ? `after ${t.after.join(", ")}, not finished` : `after ${a.id}, which ${st === "failed" || st === "needs" ? "did not finish (above)" : waitsFor(a, [...seen, t.id])}`;
  };
  const g = guardOf(paused, tasks, log), gEnd = g && tm[g.id]?.end;
  const gate = g ? `${g.id} ends` : paused ? "you say go" : busy ? "the full-screen app on the PC closes" : "";
  if (busy) S.pc.push(`a full-screen app is open since ${at(busy)}: tasks start by themselves when it closes`);
  if (stuck) S.fail.push(`STALLED: the PC has started nothing since ${at(moved)}: ${short((f.st.job?.lanes || []).filter((l) => / runner: /.test(l)).at(-1) || "it sent no reason", 220)} (a slot is free: wake; if it stays, the PC's runner or job is stuck)`);
  for (const t of tasks) {
    const s = stateOf(t, log), e = tm[t.id];
    if (t.ask) S.need.push(`not answered yet: ${t.ask} (${t.id})`);
    if (t.kind === "talk") { if (!t.ask) S.talk.push(name(t)); }
    else if (s.st === "needs") s.ask ? S.need.push(`${name(t)}: ${s.ask.q} [${s.ask.options.join(" | ")}]`) : S.fail.push(`${name(t)} stopped: ${s.why}${s.kept ? ` (work kept: from: ${s.kept}${s.pc ? ", only on the PC" : ""})` : ""}`);
    else if (s.st === "failed" && repairable(t, s, log) && !/^weekly guard/.test(pw[t.id] || "")) S.now.push(`${name(t)}: repairing itself, starts ${pw[t.id] ? `when free (${pw[t.id]})` : "next"} (it failed: ${short(s.why, 160)})`);
    else if (s.st === "failed") S.fail.push(`${name(t)} failed: ${s.why} (${at(s.t)}, ${usd(s)}${s.kept ? `, work kept: from: ${s.kept}${s.pc ? ", only on the PC" : ""}` : ""})${repairable(t, s, log) ? ` (no repair yet: ${pw[t.id]})` : s.rep ? " (after its one repair)" : ""}`);
    else if (s.st === "running" && lost && far(t)) S.now.push(`${name(t)}: not moving: ${s.rep ? "repairing itself " : ""}since ${at(s.at)}, far past its limit, no outcome and no word from the PC since ${at(moved)}: is the PC on and its watcher running?`);
    else if (s.st === "running" && stuck) S.now.push(`${name(t)}: ${s.rep ? "repairing itself " : ""}since ${at(s.at)}, no word from the PC since ${at(moved)} (stalled, see above)`);
    else if (s.st === "running") S.now.push(`${name(t)}: ${s.rep ? "repairing itself " : ""}since ${at(s.at)}, done ~${at(e.end)}${e.late ? ` (was due ${at(e.late)})` : ""}${now - s.at > Math.max(10, t.min * 3) * 2 * MIN ? ": NO OUTCOME, far past its limit: is the PC's script running?" : ""}`);
    else if (s.st !== "done") {
      const bad = lint(t); if (bad) { S.fail.push(`${name(t)}: can't start, ${bad}`); continue; }
      if (!e) waits.push(`${t.id} ${waitsFor(t)}`);
      else if (lost) S.next.push(`${name(t)}: not moving (${lost.id} has no outcome, no word from the PC since ${at(moved)})`);
      else if (pcRow?.upd && !gate) S.next.push(`${name(t)}: waits for ${pcRow.upd} to end, then the runner updates`);
      else if ((gate && t.id !== g?.id) || stuck) S.next.push(`${name(t)}: ~${Math.round((e.end - now) / MIN)} min after ${gate || "the PC starts again"}`);
      else S.next.push(`${name(t)}: starts ~${at(e.start)}, done ~${at(e.end)}${/^after|hold/.test(p.why[t.id] || "") ? ` (${p.why[t.id]})` : /^weekly guard/.test(pw[t.id] || "") ? ` (${pw[t.id]})` : ""}${t.fu ? ` (follow-up from ${t.fu}, queued by itself)` : ""}`);
    }
  }
  if (waits.length) S.next.push(`${waits.length} wait for their number and start by themselves${all ? `: ${waits.join("; ")}` : ` (${waits.map((x) => x.split(" ")[0]).join(", ")})`}`);
  // on the PC = what the PC itself last said (its log line), or a newer status post
  const num = (v) => Number(String(v || "").slice(1)) || 0, have = Math.max(num(f.st.ver), num(log.filter((r) => r.k === "pc" && r.ver).at(-1)?.ver));
  const ends = log.filter((r) => r.k === "end" && r.t > seen && r.out === "done"), quiet = [];
  for (const r of ends) {
    const v = r.v ? ` (${r.v}, ${have >= num(r.v) ? "on your PC" : "installs when degoog has been unused for 10 min"})` : "";
    if (r.see) S.see.push(`${r.see}${v}`); else quiet.push(r.id);
    if (all) S.see.push(`  ${r.id}: ${r.did || "done"}${r.see ? "" : v}`);
    if (all) for (const x of r.say || []) S.see.push(`  ${r.id} notes: ${x}`);
    // queued by itself (it shows under Next) or a duplicate (dropped): not his; one with no place, or a follow-up's own, stays listed
    (r.more || []).forEach((x, i) => { if (!r.fu && (fus.some((t) => t.id === `${r.id}.${i + 1}`) || WHERE.test(x))) return; S.fail.push(`follow-up from ${r.id}: ${x}`); });
  }
  if (quiet.length) S.see.push(`+${quiet.length} he won't notice (${quiet.join(", ")})`);
  // a report with Fix now off waits for a talk with Alex (never cut); one a task named, queued or ended (its end row keeps the numbers), is not
  for (const b of f.st.bs || []) if (!tasks.some((t) => t.raw.includes(String(b.id))) && !log.some((r) => r.k === "end" && r.out === "done" && (r.reps || []).includes(String(b.id)))) S.need.push(`⚑ to talk over with him (Fix now was off, so nothing is queued or built before he agrees): ${short(b.note, 200)} (${b.id})`);
  const wk = log.filter((r) => r.k === "end" && r.t > now - 7 * 24 * 60 * MIN), sum = (a) => a.reduce((x, r) => x + (r.cost || 0), 0), good = wk.filter((r) => r.out === "done"), bad = wk.filter((r) => r.out === "failed" || r.out === "needs");
  S.pc.push(f.at ? `last check-in ${at(Math.max(f.at, ...log.filter((r) => r.t <= now).slice(-1).map((r) => r.t)))}${now - f.at > 6 * 60 * MIN ? " (that is long ago: the PC may be off)" : ""}, ${f.st.ver || "version unknown"}`.replace(/v\d+$/, have ? `v${have}` : "$&") : "no signed check-in in 12 h: the PC is off or its job stopped");
  if (hold > now) S.pc.push(holdKnown ? `on hold until ${at(hold)}, then goes on by itself: ${short(holdWhy, 120)}` : `on hold, end not known, tries again at ${at(hold)}: ${short(holdWhy, 120)}`);
  if (hold > now && /signed out/.test(holdWhy)) S.need.push("Claude on the PC is signed out: no task runs until he signs in (the link is in the line below; none there: `wake`, then look again)");
  for (const x of [].concat(f.st.job?.needsPc || f.st.needsPc || [])) {
    // the PC takes a note away itself once the thing works: one that is still here is true now, however old its time is (its first
    // time stays). On 2026-12-27 one was called old and hidden while no task could start for 40 min.
    const l = short(typeof x === "string" ? x : x.text || JSON.stringify(x)); S.need.push(l);
    if (/task runner can't start/.test(l)) S.fail.push("no task starts or gets recorded until that is fixed: the times under Running and Next are not true");
  }
  if (f.st.issue) S.fail.push(`self-check: ${short(f.st.issue)}`);
  for (const [m, w] of Object.entries(f.st.prog?.say || {})) if (/^failed/.test(w)) S.fail.push(`measuring ${m}: ${short(w.replace(/^failed: /, ""), 160)}`);
  if (wk.length) S.pc.push(`last 7 days: ${good.length} finished $${sum(good).toFixed(2)}, ${bad.length} not $${sum(bad).toFixed(2)}${wk.some((r) => r.cost == null && r.out !== "held") ? " (some costs unknown)" : ""}`);
  if (!all && S.talk.length > 1) S.talk.splice(1, S.talk.length, `+${S.talk.length - 1} more (--all)`);
  const H = { need: "Alex decides", fail: "Yours, settle after you answer", see: "He will notice", now: "Running", next: "Next", talk: "To bring up", pc: "PC" };
  const head = !paused ? "" : !g ? `  PAUSED: ${paused}` : g.over ? `  PAUSED for ${g.id}, which has ended: lifts at the PC's next look` : `  PAUSED for ${g.id} (${g.why}): only it runs, no release or install, until it ends${gEnd ? ` ~${at(gEnd)}` : ""}`;
  // the answer's first line is decided here: a chat once said "nothing needs you" over a question it had asked him twice (2026-12-27)
  const first = S.need.length ? `HIS FIRST LINE: ${S.need.length} quick decision${S.need.length > 1 ? "s" : ""}, never "nothing needs you"` : 'HIS FIRST LINE: "nothing needs you" only if this chat has no unanswered question either; it has one = add it as `ask:` now';
  return `${at(now)} ET${head}\n${first}\n${Object.entries(H).map(([k, h]) => `## ${h}\n${S[k].length ? S[k].map((l) => `- ${l}`).join("\n") : "none"}`).join("\n")}`;
};

// ---------- does a new "add: " task repeat what degoog has (FEATURES.md) or has cut (CUTS.md)? (task 310: plain words, no model)
const STOP = new Set("a an and are as at be but by can do does for from has have he his how if in into is it its no not of on or so than that the their them then they this to too up was we what when where which who why will with without would you your all any each every more most less much very also only just own same other there here these those been being get gets got its it's isn't don't doesn't add new now one two our out over under per via vs".split(" "));
const stem = (w) => w.length < 4 ? w : w.replace(/'s$/, "").replace(/ies$/, "y").replace(/(?<=(?:ch|sh|x|ss))es$/, "").replace(/(?<=[a-z][^s])s$/, "").replace(/(?<=\w{3})(?:ing|ed)$/, "").replace(/(?<=\w{3})e$/, "");
export const fitWords = (s) => new Set((String(s).toLowerCase().replace(/[‘’]/g, "'").match(/[a-z0-9]+(?:['-][a-z0-9]+)*/g) || []).filter((w) => /[a-z]/.test(w) && !STOP.has(w)).map(stem).filter((w) => w.length > 1 && !STOP.has(w)));
// the entries, one sentence each: a feature's name and what it does and keeps true (not its files or tests); a cut's "what it did"
export const fitUnits = (features, cuts) => {
  const u = [], put = (id, name, s) => { for (const x of String(s).replace(/`[^`]*`/g, " ").split(/(?<=[.!?])\s+(?=[A-Z"(])|;\s+/)) { const w = fitWords(x); if (w.size) u.push({ id, name, s: x.trim(), w }); } };
  let id = "", name = "";
  for (const l of String(features).split(/\r?\n/)) {
    const h = l.match(/^###\s+(\w+)\.\s+(.*)/); if (h) { id = `feature ${h[1]}`; name = h[2].trim(); put(id, name, name); continue; }
    if (id && /^- /.test(l) && !/^- (?:Where|Guard|Gap):/.test(l)) put(id, name, l.replace(/^- (?:[\w ]+:\s+)?/, ""));
  }
  for (const l of String(cuts).split(/\r?\n/)) { const c = l.split("|").map((x) => x.trim()); if (c.length > 4 && c[1] && !/^(?:-+|Cut in)$/.test(c[1])) put(`cut ${c[1].replace(/\s*\(.*$/, "")}`, "", c[2]); }
  return u;
};
// matched on the title alone: a task's text tells its history and context, and on it every one of the 17 "add: " tasks queued
// before this check matched some entry. On titles those 17 reach at most 0.49 of their word weight; a repeat ("follow-ups get the
// live card's facts", task 242) 0.67, a cut one 0.8-1. Words no entry has weigh the most: they are what is new.
const FIT_COV = 0.6;
export const fitMatches = (t, features, cuts) => {
  if (t.kind !== "add") return [];
  const u = fitUnits(features, cuts), df = new Map(); for (const x of u) for (const w of x.w) df.set(w, (df.get(w) || 0) + 1);
  const idf = (w) => Math.log((u.length + 1) / ((df.get(w) || 0) + 1)), key = fitWords(String(t.title).replace(/^add:\s*/, "")), all = [...key].reduce((n, w) => n + idf(w), 0);
  const best = new Map();
  for (const x of u) { const hit = [...key].filter((w) => x.w.has(w)), cov = hit.reduce((n, w) => n + idf(w), 0) / (all || 1); if (hit.length >= 2 && cov >= FIT_COV && !(best.get(x.id)?.cov >= cov)) best.set(x.id, { ...x, cov, hit }); }
  return [...best.values()].sort((a, b) => b.cov - a.cov).slice(0, 3);
};
const fitRe = (id) => new RegExp(`\\b${id.replace(/\s+/g, "\\s+#?")}\\b`, "i");
// "" = it may go in; else why not, with the entries it matched (one line each) and what would let it in
export const fitRefusal = (t, features, cuts) => {
  const m = fitMatches(t, features, cuts); if (!m.length) return "";
  const fits = String(t.fits || ""), named = m.find((x) => fitRe(x.id).test(fits)), rest = fitWords(named ? fits.replace(fitRe(named.id), " ") : "");
  if (named && rest.size >= 3 && (!/^cut /.test(named.id) || /\balex\b/i.test(fits))) return "";
  const cut = m.find((x) => /^cut /.test(x.id));
  return `degoog may already have this, or cut it (its title against FEATURES.md and CUTS.md):\n${m.map((x) => `  ${x.id}${x.name ? ` (${short(x.name, 40)})` : ""}: ${short(x.s, 130)}`).join("\n")}\n`
    + `Not new: queue nothing and say so in one line. New after all: a line "fits: ${m[0].id}: <what this adds that it doesn't do>"${cut ? `; for a cut one "fits: ${cut.id}: Alex brought it back: <his words, date>"` : ""}.`;
};
// ---------- self-test: a new version must pass on the PC before it replaces the running one
export const selftest = () => {
  const ok = (c, m) => { if (!c) throw new Error(m); };
  const mk = (id, x = {}) => parseTask(id, `title: ${x.title || "fix: a thing"}\narea: ${x.area || id}\nmin: ${x.min ?? 20}\n${x.more || ""}\n---\n${x.text ?? "Do it.\nDone when: it works"}`);
  const now = Date.parse("2026-12-23T05:00:00Z"), P = (tasks, o = {}) => plan({ tasks, log: [], feed: {}, now, paused: "", hold: 0, slots: 2, ...o });
  const a = mk("1"), b = mk("2"), c = mk("3");
  ok(P([a, b, c]).start.length === 2, "two at a time");
  ok(P([a, mk("2", { area: "1" })]).start.length === 1, "one per area");
  ok(P([a], { paused: "x" }).start.length === 0 && P([a], { hold: now + 1 }).start.length === 0, "pause and usage hold");
  ok(P([a, b], { paused: "for 2: x" }).start.map((t) => t.id).join() === "2" && P([a, b], { paused: "for 2: x", log: [{ t: 1, k: "end", id: "2", h: b.h, out: "failed" }] }).start.length === 1, "a pause for one task, lifted when it ends");
  ok(P([mk("4", { text: "no end" })]).expire.length === 1, "an incomplete task never starts");
  ok(P([mk("5", { more: "when: a.b>=3\nby: 2026-12-01" })]).expire.length === 1, "a wait ends");
  ok(P([mk("6", { more: "when: a.b>=3\nby: 2027-01-01" })], { feed: { a: { b: 3 } } }).start.length === 1, "a met wait starts");
  const end = (t, out) => [{ t: 1, k: "start", id: t.id, h: t.h }, { t: 2, k: "end", id: t.id, h: t.h, out }];
  ok(P([a], { log: end(a, "failed") }).start.length === 0, "with no week behind it, a failed task never repeats by itself");
  const paid = [{ t: now - MIN, k: "end", id: "p", h: "p", out: "done", cost: 20 }], fixd = [{ t: 3, k: "start", id: "1", h: a.h, rep: 1, auto: 1 }, { t: 4, k: "end", id: "1", h: a.h, out: "failed", rep: 1, auto: 1 }];
  ok(P([a], { log: [...paid, ...end(a, "failed")] }).start[0]?.rep === 1 && P([a], { log: [...paid, ...end(a, "failed"), ...fixd] }).start.length === 0, "one repair, then never again");
  ok(P([mk("1", { text: "Changed.\nDone when: x" })], { log: end(a, "failed") }).start.length === 1, "a changed task may run again");
  ok(P([a, mk("2", { more: "after: 1" })], { log: end(a, "done") }).start.length === 1 && P([a, mk("2", { more: "after: 1" })]).start.length === 1 && P([mk("2", { more: "after: 1" })]).start.length === 1, "after: waits for one that is still there");
  ok(hide("A_PASSWORDS=hunter22 x") === "A_PASSWORDS=(hidden) x" && hide("token: 5") === "token: 5", "no password leaves the PC");
  const J = (o) => classify({ code: 0, json: o }).out;
  ok(J({ is_error: true, subtype: "success", result: "You've hit your session limit · resets 3am" }) === "usage", "usage");
  ok(J({ is_error: true, subtype: "success", result: "Not logged in · Please run /login" }) === "signin", "signed out");
  ok(J({ is_error: true, subtype: "success", result: "API Error: 529 overloaded_error" }) === "usage" && J({ is_error: true, result: "some new words" }) === "usage", "any other error answer is Claude's side");
  ok(limitEnd("resets Dec 26 at 9am (America/New_York)", now).at === Date.parse("2026-12-26T14:01:00Z") && !limitEnd("no time here", now).known, "a limit's date and zone");
  const x = mk("8"), w = (id, t) => ({ k: "end", id, h: id === "8" ? x.h : "z", t, out: id === "8" ? "held" : "done", ...(id === "8" ? { claude: true } : { worked: true }) });
  ok(claudeSide([], x, "529", now).until === now + 10 * MIN && claudeSide([w("8", 1), w("8", 2)], x, "529", now).until === now + 40 * MIN, "Claude's side waits longer each time");
  ok(claudeSide([{ k: "start", id: "8", h: x.h, t: 0 }, w("9", 1), w("8", 2), w("9", 3), w("8", 4), w("9", 5)], x, "529", now).out === "failed", "alone failing while others work = the task's fault");
  ok(J({ is_error: true, subtype: "error_max_turns" }) === "failed" && J({ is_error: false, subtype: "success", result: "done!" }) === "crash", "limits; no form = no result");
  ok(J({ is_error: false, subtype: "success", structured_output: { done: true, did: "x" } }) === "claims", "a claim is not a result");
  const T = times({ tasks: [a, b, c], log: [], now, feed: {}, slots: 2 });
  ok(T["1"].start === now && T["3"].start === now + 20 * MIN && T["3"].end === now + 40 * MIN, "times");
  ok(LOCKED.test("degoog/runner.js") && LOCKED.test(".github/workflows/x.yml") && !LOCKED.test("degoog/wip/files/core.js"), "locked files");
  return "selftest ok";
};

// ---------- commands
const main = async ([cmd, ...a]) => {
  if (cmd === "selftest") return selftest();
  if (cmd === "run") return loop();
  if (cmd === "check") return preflight();
  // the numbers that don't fit the status post, checked the same way: one JSON per line (samples.py reads them)
  if (cmd === "stats") { const T = `${TOPIC}-stats`, t = await (await fetch(`https://ntfy.sh/${T}/json?poll=1&since=12h`)).text(); return t.trim().split("\n").map((l) => { try { return verifyPost(JSON.parse(l).message, FEED_PUB, Date.now(), T)?.body; } catch {} }).filter(Boolean).join("\n"); }
  const qdir = path.join(E.CTR_QUEUE || path.join(os.tmpdir(), "degoog-queue"));
  // each dg chat keeps a random id in its own temp folder (next to its queue copy) and signs what it writes with it; the PC never does
  const chatId = (() => { const f = `${qdir}-chat`; try { const x = fs.readFileSync(f, "utf8").trim(); if (x) return x; } catch {} const x = crypto.randomBytes(4).toString("hex"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, x); return x; })();
  const q = new Queue(qdir, ["run", "check", "stats", "selftest", "wake", "init"].includes(cmd) ? "" : chatId);
  // branch `wake` gets a commit of its own; the PC asks GitHub for it every minute (files/ct-wait.js). It was a message through ntfy.sh, which
  // refuses a cloud chat once strangers on the same address have used up the day's messages, while this said "PC woken" (2026-12-23)
  if (cmd === "wake") {
    q.pull(); const c = git(q.dir, [...ID, "commit-tree", "HEAD^{tree}", "-m", `wake ${new Date().toISOString()}`]).trim();
    git(q.dir, ["push", "-q", "-f", cfg.repo, `${c}:refs/heads/wake`]); return "the PC looks within a minute";
  }
  if (cmd === "init") {
    if (git("", ["ls-remote", "--heads", cfg.repo, "queue"])) return "the queue branch exists";
    fs.rmSync(q.dir, { recursive: true, force: true }); git("", ["init", "-q", "-b", "queue", q.dir]);
    fs.writeFileSync(path.join(q.dir, "README.md"), "degoog's task queue. How it works: the header of degoog/runner.js on main. Written only by the dg chat (tasks/, pause, seen) and the PC (log.jsonl, found/).\n");
    fs.writeFileSync(path.join(q.dir, ".gitattributes"), "* -text\n");
    git(q.dir, ["add", "-A"]); git(q.dir, [...ID, "commit", "-q", "-m", "the queue"]); git(q.dir, ["push", "-q", cfg.repo, "HEAD:refs/heads/queue"]);
    fs.rmSync(q.dir, { recursive: true, force: true }); return "queue branch made";
  }
  if (cmd === "status") {
    const s = q.pull(), f = await feed(), held = s.log.filter((r) => r.until > Date.now()).at(-1), others = q.writers().filter((w) => w.chat !== chatId), now = Date.now();
    // results the other chat already marked as told in the last 30 min show here too: this chat's own mark is the floor
    const told = others.filter((w) => w.msg === "seen").at(-1);
    if (told) { const mine = q.writers().find((w) => w.chat === chatId && w.msg === "seen" && w.t > told.t - 30 * MIN), cut = mine ? mine.t : told.t - 1; s.seen = Math.min(s.seen, cut); }
    let out = status({ ...s, now, feed: f, hold: held?.until || 0, holdWhy: held?.why, holdKnown: held?.known !== false, all: a.includes("--all") });
    if (others.length) { const w = others[0]; out = out.replace(/\n/, `\nANOTHER DG CHAT IS ACTIVE: chat ${w.chat} last wrote ${clock(w.t, now)} ET (${w.msg}); check before you add, drop or pause${told ? "; results it told Alex in the last 30 min are listed again below" : ""}\n`); }
    if (!a.includes("--peek")) q.push("seen", (d) => fs.writeFileSync(path.join(d, "seen"), String(Date.now())));
    return out;
  }
  if (cmd === "add") { // a file named <id>.md (or several); finished tasks leave the queue here, their lines stay in the log
    const replace = a.includes("--replace"); a = a.filter((x) => x !== "--replace");
    const wip = path.join(import.meta.dir, "wip"), have = [read(path.join(wip, "FEATURES.md")), read(path.join(wip, "CUTS.md"))];
    const bad = a.map((f) => { const t = parseTask(path.basename(f, ".md"), read(f)), l = lint(t) || pageLint(t); return [f, l || (have[0] ? fitRefusal(t, ...have) : "")]; }).filter((x) => x[1]); if (bad.length) throw new Error(bad.map((x) => `${x[0]}: ${x[1]}`).join("\n"));
    const s = q.pull(), known = new Set([...s.tasks.map((t) => t.id), ...s.log.map((r) => r.id), ...a.map((f) => path.basename(f, ".md"))]);
    for (const f of a) for (const x of parseTask("x", read(f)).after) if (!known.has(x)) throw new Error(`${f}: comes after "${x}", which no task ever was`);
    q.push(`tasks: ${a.map((f) => path.basename(f, ".md")).join(" ")}`, (d) => { fs.mkdirSync(path.join(d, "tasks"), { recursive: true }); for (const t of s.tasks) if (stateOf(t, s.log).st === "done") fs.rmSync(path.join(d, "tasks", `${t.id}.md`), { force: true }); for (const f of a) { // inside the push: holds when the other chat pushed in between
      const to = path.join(d, "tasks", path.basename(f)), old = fs.existsSync(to) ? parseTask("x", read(to)).title : null;
      if (!replace && old !== null && old !== parseTask("x", read(f)).title) throw new Error(`${path.basename(f, ".md")} is already queued as "${old}", another chat took that number: pick the next free one (or --replace to overwrite it)`);
      fs.copyFileSync(f, to);
    } });
    return have[0] ? "added" : "added (not checked against FEATURES.md: no degoog/wip next to runner.js)";
  }
  if (cmd === "drop") { q.push(`drop ${a.join(" ")}`, (d) => { for (const x of a) { fs.rmSync(path.join(d, "tasks", `${x}.md`), { force: true }); if (/^r\d+$|\.\d+$/.test(x)) fs.appendFileSync(path.join(d, "dropped"), `${x}\n`); } }); return "dropped"; }
  // a pause that guards a task is lifted only by its end, or by `--anyway` when Alex said yes to exactly that
  const guarded = (s) => { const g = guardOf(s.paused, s.tasks, s.log); if (!g || g.over || a.includes("--anyway")) return; const e = times({ tasks: s.tasks, log: s.log, now: Date.now(), hold: 0, feed: {} })[g.id]?.end; throw new Error(`refused: the pause protects ${g.id} (${g.why}) and ends by itself when ${g.id} ends${e ? `, ~${clock(e, Date.now())} ET` : ""}; lift it only if Alex said yes to exactly that: go --anyway`); };
  if (cmd === "pause" && a[0] === "--for") {
    const s = q.pull(), t = s.tasks.find((x) => x.id === a[1]), st = t && stateOf(t, s.log).st;
    if (!t) throw new Error(`no task ${a[1]} in the queue`); if (/^(?:done|failed|needs)$/.test(st)) throw new Error(`${a[1]} has already ended (${st})`);
    guarded(s); q.push(`pause for ${a[1]}`, (d) => fs.writeFileSync(path.join(d, "pause"), `for ${a[1]}: ${a[2] || "a long run"}`));
    return `paused for ${a[1]}: only it runs, no release or install; lifts by itself when ${a[1]} ends`;
  }
  if (cmd === "pause" || cmd === "go") guarded(q.pull());
  if (cmd === "pause") { q.push("pause", (d) => fs.writeFileSync(path.join(d, "pause"), a[0] || "paused")); return "paused: running tasks finish, nothing new starts"; }
  if (cmd === "go") { q.push("go", (d) => fs.rmSync(path.join(d, "pause"), { force: true })); return main(["wake"]); }
  throw new Error("commands: run | check | status [--peek] [--all] | add <file>... | drop <id> | pause [--for <id>] <why> | go [--anyway] | wake | init | selftest");
};
if (import.meta.main) main(process.argv.slice(2)).then((x) => { console.log(x); process.exit(0); }, (e) => { console.error(e.message); process.exit(1); });
