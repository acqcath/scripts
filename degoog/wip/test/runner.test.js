// degoog/runner.js (plan step 2): the real script against a real git remote, a fake Claude CLI and a fake GitHub. Every way a
// chat can end that once stayed hidden from Alex is forced here (2026-12-22).
import { fwd, fakeExe } from "./winenv.js";
import { test as bunTest, expect, beforeAll, afterAll } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync, spawn } from "node:child_process";
import * as R from "../../runner.js";

// task 329: these tests are 5 of the 6.3 min every test takes on the PC, and they only try runner.js. In a task chat (CT_TASK, set by the
// runner) whose copy leaves runner.js and these tests as main has them, they skip; GitHub's check (no CT_TASK) always runs them all.
const untouched = (paths, cwd = import.meta.dir) => { const r = spawnSync("git", ["diff", "--quiet", "refs/remotes/origin/main", "--", ...paths], { cwd, encoding: "utf8" }); return r.status === 0; };
const QUICK = !!process.env.CT_TASK && untouched(["degoog/runner.js", "degoog/wip/test/runner.test.js", "degoog/wip/test/winenv.js"].map((f) => path.join(import.meta.dir, "../..", f.replace(/^degoog\//, ""))));
const test = QUICK ? bunTest.skip : bunTest;

const T = fwd(fs.mkdtempSync(path.join(os.tmpdir(), "ct-runner-"))), RUN = path.resolve(import.meta.dir, "../../runner.js");
const sh = (c, cwd = T) => { const r = spawnSync("sh", ["-c", c], { cwd, encoding: "utf8" }); if (r.status) throw new Error(`${c}\n${r.stderr}`); return r.stdout.trim(); };
// the fake chat: acts on the word after "ACT" in its prompt; a resumed one reads "ACT2" from its first prompt
const FAKE = `#!${process.execPath}
const fs = require("fs"), a = process.argv.slice(2), v = (k) => a[a.indexOf(k) + 1];
if (a[0] === "--version") { console.log("2.9"); process.exit(0); }
const text = fs.readFileSync(0, "utf8"), res = a.includes("--resume"), sid = v(res ? "--resume" : "--session-id"), mem = "${T}/mem-" + sid;
if (!res) fs.writeFileSync(mem, text);
if (res && fs.existsSync(mem + "-nomark")) { console.error("Error: No deferred tool marker found in the resumed session. Either the session was not deferred, the marker is stale (tool already ran), or i"); process.exit(1); }
if (res && !fs.existsSync(mem)) { console.error("No conversation found with session ID: " + sid); process.exit(1); }
// a repair's first prompt reads "ACTR"; a follow-up queued by itself acts "chain"
const full = fs.readFileSync(mem, "utf8"), act = (full.match(res ? /ACT2 (\\w+)/ : /REPAIR:/.test(full) ? /ACTR (\\w+)/ : /ACT (\\w+)/) || [])[1] || (/follow-up that task/.test(full) ? "chain" : "work");
fs.appendFileSync("${T}/calls", JSON.stringify({ res, act, text, args: a, inFile: fs.fstatSync(0).isFile(), tok: process.env.GH_TOKEN || "", rules: fs.existsSync("CLAUDE.md") }) + "\\n");
const out = (o) => { console.log(JSON.stringify({ type: "result", subtype: "success", is_error: false, num_turns: 3, total_cost_usd: res ? 0.03 : 0.02, permission_denials: [], result: "ok", ...o })); process.exit(0); };
const form = (o) => out({ structured_output: { done: true, did: "Rows show it.", ...o } });
const put = () => fs.writeFileSync("degoog/wip/files/core.js", "changed " + sid + "\\n");
// Claude's own side is down (529) for every chat while this file is there
if (fs.existsSync("${T}/down")) out({ is_error: true, result: 'API Error: 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}' });
if (act === "e529") out({ is_error: true, result: 'API Error: 529 {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}' });
if (act === "nap") out({ is_error: true, result: "Claude needs a breather on this plan. Come back a little later." });
if (act === "work") { put(); form({ more: ["also do Y"], say: ["look at X"] }); }
if (act === "clash") { require("child_process").execSync("rm -rf ${T}/oth && git clone -q ${T}/remote.git ${T}/oth && cd ${T}/oth && echo theirs > degoog/wip/files/core.js && git -c user.name=o -c user.email=o@o commit -qam other && git push -q origin main"); put(); form({ did: "Mine." }); }
if (act === "join") { const t = fs.readFileSync("degoog/wip/files/core.js", "utf8"); if (!/<<<<<<< [\\s\\S]*theirs/.test(t)) process.exit(3); fs.writeFileSync("degoog/wip/files/core.js", "theirs and mine\\n"); form({ did: "Mine." }); }
if (act === "pausemid") { const cp = require("child_process"); for (const c of [["pause", "--for", "ps3", "x"], ["run"]]) { try { cp.execFileSync("${fwd(process.execPath)}", ["${fwd(RUN)}", ...c], { stdio: "pipe", env: { ...process.env, ...JSON.parse(fs.readFileSync("${T}/chatenv.json", "utf8")) } }); } catch {} } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1500); put(); form({}); }
if (act === "lie") form({});
if (act === "nul") { put(); fs.writeFileSync("degoog/wip/NUL", "x"); form({}); }
if (act === "nulstop") { put(); fs.writeFileSync("degoog/wip/NUL", "x"); form({ done: false, did: "half", needs: "Something." }); }
// main moves on, then the release script's version check fetches it with --depth=1 inside a task: main has no history in common any more
if (act === "cut") { put(); require("child_process").execSync("(rm -rf ${T}/oth2 && git clone -q ${T}/remote.git ${T}/oth2 && cd ${T}/oth2 && echo n > degoog/wip/new.txt && git add -A && git -c user.name=o -c user.email=o@o commit -qm other2 && git push -q origin main) && git fetch -q --depth=1 origin +main:refs/remotes/origin/main"); if (require("child_process").execSync("git rev-parse --is-shallow-repository") + "" !== "true\\n") process.exit(4); form({ did: "Cut." }); }
if (act === "half") { put(); form({ done: false, did: "half", needs: "Something." }); }
if (act === "goon") { const t = fs.readFileSync("degoog/wip/files/core.js", "utf8"); fs.writeFileSync("degoog/wip/files/core.js", t + "second half\\n"); form({ did: "Both halves." }); }
if (act === "needs") form({ done: false, did: "stopped", needs: "Install the thing on the PC." });
if (act === "find") form({ found: "# Findings\\nThe quick measurement says forty two, twice over." });
if (act === "budget") out({ is_error: true, subtype: "error_max_budget_usd" });
// 5 hours ahead, never a fixed hour: "resets 3am" read as just past between 3 and 4 AM ET and failed every release then (2027-01-02)
if (act === "limit") out({ is_error: true, result: "You've hit your session limit · resets " + new Date(Date.now() + 5 * 36e5).toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric" }).replace(/\\s/g, "").toLowerCase() });
if (act === "signedout") out({ is_error: true, result: "Not logged in · Please run /login" });
if (act === "lock") { fs.writeFileSync("degoog/runner.js", "mine now"); form({}); }
if (act === "lost" && !fs.existsSync("${T}/lost-once")) { fs.writeFileSync("${T}/lost-once", ""); fs.unlinkSync(mem); process.exit(1); }
if (act === "lost") { put(); form({}); }
if (act === "liefix" && !fs.existsSync("${T}/liefix-once")) { fs.writeFileSync("${T}/liefix-once", ""); form({}); }
if (act === "liefix") { put(); form({}); }
if (act === "lostnow") { fs.unlinkSync(mem); console.error("No conversation found with session ID: " + sid); process.exit(1); }
if (act === "die") { put(); process.exit(1); }
if (act === "hang") { put(); setInterval(() => {}, 1000); }
if (act === "chatty") out({ result: "All done!" });
if (act === "lead") { put(); form({ more: ["degoog/wip/files/core.js drops the last row on a phone screen", "the \`planPage\` pass folds forum rows twice over"] }); }
if (act === "chain") { put(); form({ more: ["degoog/wip/files/page.js has the same bug in its cards"] }); }
if (act === "fixsh") { fs.writeFileSync("task.sh", "echo fixed it\\n"); form({ did: "The script exits 0 now." }); }
if (act === "farsh") { fs.writeFileSync("task.sh", "curl -sO https://elsewhere.example.net/x.zip\\n"); form({}); }
`;
let CLAUDE, PODMAN, api, prs = [], mainLog = ["notes: x"], verdict = () => "Released v900 (abc).", dispatched = 0;
const env = (o = {}) => ({ ...process.env, GH_TOKEN: "secret", CTR_REPO: `${T}/remote.git`, CTR_API: `http://127.0.0.1:${api.port}`, CTR_FEED: `http://127.0.0.1:${api.port}/feed`, CTR_WAKE: `http://127.0.0.1:${api.port}/wake`,
  CTR_HOME: `${T}/home`, CTR_QUEUE: `${T}/dg`, CTR_CLAUDE: CLAUDE, CTR_NEXT: `${T}/next-run.txt`, CTR_PORT: String(20000 + (process.pid % 20000)), CTR_POLL: "30",
  // as PowerShell hands it over: the empty value is gone, so git refuses to run unless the runner drops these
  GIT_CONFIG_COUNT: "2", GIT_CONFIG_KEY_0: "credential.helper", GIT_CONFIG_VALUE_0: undefined, GIT_CONFIG_KEY_1: "a.b", GIT_CONFIG_VALUE_1: "x", ...o });
const cmd = (a, o) => new Promise((r) => { const p = spawn(process.execPath, [RUN, ...a], { env: env(o) }); let t = ""; p.stdout.on("data", (b) => (t += b)); p.stderr.on("data", (b) => (t += b)); p.on("close", (code) => r({ code, t: t.trim() })); });
const add = async (id, act, x = "", title = "fix: rows show it") => { fs.writeFileSync(`${T}/${id}.md`, `title: ${title}\narea: ${id}\nmin: 20\n${x}\n---\nACT ${act}\nDone when: the row shows it.\n`); const r = await cmd(["add", `${T}/${id}.md`]); if (r.code) throw new Error(r.t); };
const log = () => sh(`git -C ${T}/remote.git show queue:log.jsonl`).split("\n").map((l) => JSON.parse(l));
const ends = (id) => log().filter((r) => r.k === "end" && r.id === id);
const calls = () => fs.readFileSync(`${T}/calls`, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const reset = () => { fs.rmSync(`${T}/down`, { force: true }); fs.rmSync(`${T}/calls`, { force: true }); fs.rmSync(`${T}/home/hold`, { force: true }); };

beforeAll(async () => {
  api = Bun.serve({ port: 0, hostname: "127.0.0.1", async fetch(q) {
    const u = new URL(q.url), p = u.pathname.replace("/repos/acqcath/scripts/", "");
    if (u.pathname === "/feed" || u.pathname === "/wake") return new Response("");
    if (p === "pulls" && q.method === "GET") return Response.json(prs.filter((x) => `acqcath:${x.head}` === u.searchParams.get("head") && (u.searchParams.get("state") === "all" || x.state === "open")));
    if (p === "pulls") { const b = await q.json(); const pr = { number: prs.length + 1, state: "open", c: [], ...b }; prs.push(pr); return Response.json(pr); }
    if (p.endsWith("/dispatches")) { fs.appendFileSync(`${T}/disp`, "x\n"); const pr = prs[Number((await q.json()).inputs.pr) - 1]; dispatched++; const body = verdict(pr); if (body) { pr.c.push({ body }); if (body.startsWith("Released")) pr.state = "closed"; } return new Response(null, { status: 204 }); }
    if (u.pathname === "/repos/acqcath/scripts") return Response.json({ permissions: { push: true } });
    if (p === "commits") return Response.json(mainLog.map((message) => ({ commit: { message } })));
    if (q.method === "PATCH") { prs[Number(p.split("/")[1]) - 1].state = "closed"; return Response.json({}); }
    const m = p.match(/^issues\/(\d+)\/comments/); if (m) return Response.json(prs[m[1] - 1].c);
    return new Response("?", { status: 404 });
  } });
  // degoog's own container, as podman shows it: one report waiting, its picture encrypted the way server/09b seals it
  PODMAN = fakeExe(`${T}/podman`, `#!${process.execPath}
const fs = require("fs"), a = process.argv.slice(2), qs = a.at(-1), st = "${T}/rep.json";
if (a[0] === "ps") { console.log("abc123"); process.exit(0); }
fs.appendFileSync("${T}/podman.log", qs + "\\n");
const j = JSON.parse(fs.readFileSync(st, "utf8"));
if (/^sent=1/.test(qs)) { j.sent = true; fs.writeFileSync(st, JSON.stringify(j)); console.log("{}"); }
else { const only = (qs.match(/only=(\\d+)/) || [])[1]; console.log(JSON.stringify(only ? { ids: only, prompt: "ACT work private zebra " + only } : j.sent ? { ids: "", issue: true } : { ids: j.ids, prompt: j.prompt })); }
`);
  CLAUDE = fakeExe(`${T}/claude`, FAKE);
  sh(`git init -q -b main src && mkdir -p src/degoog/wip/files && cd src && echo one > degoog/wip/files/core.js && echo r > degoog/runner.js && echo old > CLAUDE.md && printf 'degoog/install.ps1\n' > degoog/wip/gen.list && echo gen > degoog/install.ps1
    git add -A && git -c user.name=t -c user.email=t@t commit -qm one && git clone -q --bare . ${T}/remote.git && git -C ${T}/remote.git config uploadpack.allowFilter true`);
  expect((await cmd(["init"])).t).toBe("queue branch made");
}, 60000);
afterAll(() => { api.stop(true); fs.rmSync(T, { recursive: true, force: true }); });

test("runner: the instructions of a system task say it may edit the locked files, a normal task's don't", () => {
  const t = { id: "x1", title: "fix: a", text: "Done when: a.", kind: "fix" };
  expect(R.brief({ ...t, system: true })).toContain("you may edit the locked files");
  expect(R.brief(t)).not.toContain("locked files");
});
test("runner: its own self-test passes", () => { expect(R.selftest()).toBe("selftest ok"); });
test("task 343: a refusal that only says main moved meanwhile is paperwork (checked again), a failed check is not", () => {
  for (const w of ["**Not released.** main changed meanwhile (degoog/wip/files/x.js). Start it again.", "**Not released.** main's notes changed in the same place meanwhile. Start it again.", "**Not released.** The push to main was refused. Start it again.", "**Not released.**\n```\nConflicts with main in degoog/wip/FEATURES.md.\n```"]) expect([w, R.paperwork(w)]).toEqual([w, true]);
  for (const w of ["**Not released.**\n```\nThe release check failed.\n```", "**Not released.** The new test already passes on main, so it proves nothing.", ""]) expect([w, R.paperwork(w)]).toEqual([w, false]);
});

test("runner: a finished task is released, logged with cost and time, and shown by the status; the chat gets no token and no rules file", async () => {
  reset(); await add("a1", "work");
  expect((await cmd(["run"])).t).toBe("nothing left to start");
  const [e] = ends("a1");
  expect(e).toMatchObject({ out: "done", v: "v900", cost: 0.02, turns: 3, est: 20, did: "Rows show it." });
  const [c] = calls();
  expect([c.tok, c.rules]).toEqual(["none", false]);
  expect(c.args).toContain("--max-budget-usd"); expect(c.text).toContain("ACT work"); expect(c.args[c.args.indexOf("--model") + 1]).toBe("sonnet");
  // what was pushed is the change alone: the rules file the chat never saw is not "deleted"
  expect(sh(`git -C ${T}/remote.git diff --name-only main ${prs[0].head}`)).toBe("degoog/wip/files/core.js");
  const s = (await cmd(["status", "--all"])).t;
  for (const x of ["a1: Rows show it. (v900", "a1 notes: look at X", "follow-up from a1: also do Y"]) expect(s).toContain(x);
  expect(fs.existsSync(`${T}/home/w/a1`)).toBe(false);
}, 60000);

// task 329: 317 (17:39) and 318.1 started together; 318.1's copy kept the runner busy, so 317's words reached Claude after its 3 s wait
// for them and the chat ended at once ("no stdin data received in 3s"). The words are a file now: all there when Claude starts.
test("runner: a chat's words are all there when it starts, however busy the runner is right then", async () => {
  reset(); await add("in1", "work"); await add("in2", "work");
  expect((await cmd(["run"])).t).toBe("nothing left to start");
  expect(calls().map((c) => c.inFile)).toEqual([true, true]);
  expect(ends("in1")[0].out).toBe("done"); expect(ends("in2")[0].out).toBe("done");
  expect(fs.readdirSync(`${T}/home/runs`).filter((f) => f.endsWith(".in"))).toEqual([]);
}, 60000);

// 280 lost 33 minutes of finished work to a stray file named NUL, which git on Windows can't add (2026-12-27)
test("runner: a stray file named NUL never reaches a save, and never stops one", async () => {
  reset(); await add("n1", "nul"); await add("n2", "nulstop"); await cmd(["run"]);
  expect(ends("n1")[0]).toMatchObject({ out: "done" }); expect(ends("n2")[0]).toMatchObject({ out: "needs" });
  const pr = prs.at(-1); expect(sh(`git -C ${T}/remote.git ls-tree -r --name-only ${pr.head}`)).not.toContain("NUL");
  const k = ends("n2")[0].kept; expect(k).toStartWith("kept/n2-"); expect(sh(`git -C ${T}/remote.git ls-tree -r --name-only ${k}`)).not.toContain("NUL");
  expect(fs.existsSync(`${T}/home/w/n1`)).toBe(false);
}, 60000);

// 2026-12-27: "nothing needs you" was said while a question about deleting files stood open, hidden in "+7 more"
test("runner: a question for Alex stands under his decisions until it is answered, and sets the first line", async () => {
  reset(); const put = (x) => fs.writeFileSync(`${T}/q1.md`, `title: talk: old files\narea: talk\nmin: 5\n${x}---\nThree files.\nDone when: Alex has decided.\n`);
  put("ask: delete the three old files?\n"); expect((await cmd(["add", `${T}/q1.md`])).code).toBe(0);
  for (let i = 0; i < 2; i++) { // telling him doesn't make it go away
    const s = (await cmd(["status"])).t; expect(s).toMatch(/HIS FIRST LINE: \d+ quick decisions?, never/);
    expect(s.split("## Yours")[0]).toContain("- not answered yet: delete the three old files? (q1)");
  }
  await cmd(["drop", "q1"]); const s = (await cmd(["status"])).t;
  expect(s).not.toContain("delete the three old files"); expect(s).toContain('HIS FIRST LINE: "nothing needs you" only if');
}, 60000);

// 2026-12-27: the PC's GitHub sign-in had failed for 40 min; the note kept its first time, was called old, then hidden by a rule
test("status: a PC note that is still there is shown, however old, and says when no task can run", () => {
  const now = Date.parse("2026-12-27T18:20:00Z"), note = "2026-12-27 17:17 UTC degoog's task runner can't start on the PC: git push: Invalid username or token";
  const s = R.status({ tasks: [], log: [{ t: Date.parse("2026-12-27T17:43:00Z"), k: "start", id: "x", h: "y" }], paused: "", seen: 0, now, feed: { at: now, st: { needsPc: [note] } } });
  expect(s).toContain("HIS FIRST LINE: 1 quick decision"); expect(s.split("## Yours")[0]).toContain("can't start on the PC");
  expect(s).toContain("no task starts or gets recorded until that is fixed");
});

// 2026-12-27: two brainstorm reports were queued without a word to Alex; five before them the same day
test("reports: one without Fix now can't be queued before he was asked; one with Fix now starts at once, full or not", async () => {
  reset(); const put = (x) => fs.writeFileSync(`${T}/brs.md`, `title: fix: weak results\narea: ranking\nmin: 10\nreport: 1802\n${x}---\nLook.\nDone when: better.\n`);
  put(""); const r = await cmd(["add", `${T}/brs.md`]); expect(r.code).not.toBe(0); expect(r.t).toContain("talked over with him first");
  put("talked: he picked the short form\n"); expect((await cmd(["add", `${T}/brs.md`])).code).toBe(0);
  await cmd(["drop", "brs"]);
  const t = (id, area) => R.parseTask(id, `title: fix: ${id}\narea: ${area}\nmin: 5\n---\nDone when: x`), now = Date.now(), base = { log: [], feed: {}, now, paused: "", hold: 0, slots: 2 };
  expect(R.plan({ ...base, tasks: [t("1", "a"), t("2", "b"), t("r1798000000001", "report")] }).start.map((x) => x.id)).toEqual(["r1798000000001", "1", "2"]);
  expect(R.plan({ ...base, tasks: [t("3", "c"), t("r1798000000001", "report")], busy: [t("1", "a"), t("2", "b")] }).start.map((x) => x.id)).toEqual(["r1798000000001"]);
}, 60000);

test("runner: every bad ending has a visible outcome and never repeats by itself", async () => {
  reset(); const np = prs.length;
  await add("b1", "lie\nACT2 lie"); await add("b2", "needs"); await add("b3", "budget"); await add("b4", "lock\nACT2 lock"); await add("b5", "chatty\nACT2 chatty", "", "find: a number");
  await add("b6", "find", "", "find: a number"); await add("b7", "work", "when: never.met>=1\nby: 2026-01-01");
  await cmd(["run"]);
  const o = Object.fromEntries(["b1", "b2", "b3", "b4", "b5", "b6", "b7"].map((id) => [id, ends(id)]));
  expect(Object.values(o).map((x) => x.length)).toEqual([1, 1, 1, 1, 1, 1, 1]);
  expect([o.b1[0].out, o.b1[0].why]).toEqual(["failed", "it said done, but changed nothing"]);
  expect([o.b2[0].out, o.b2[0].why]).toEqual(["needs", "Install the thing on the PC."]);
  expect([o.b3[0].out, o.b3[0].why]).toEqual(["failed", "it hit its spend limit"]);
  expect(o.b4[0].why).toContain("degoog/runner.js, which a task may not");
  expect(o.b5[0]).toMatchObject({ out: "failed" });
  expect(o.b6[0].out).toBe("done"); expect(sh(`git -C ${T}/remote.git show queue:found/b6.md`)).toContain("forty two");
  expect([o.b7[0].out, o.b7[0].why]).toEqual(["needs", "it waited until 2026-01-01 for never.met>=1, which never came"]);
  expect(prs.length).toBe(np); // none of them reached GitHub
  const c = calls().length; await cmd(["run"]); expect(calls().length).toBe(c);
  const s = (await cmd(["status", "--peek"])).t;
  expect(s).toMatch(/## Yours, settle after you answer\n- b1 rows show it failed: it said done, but changed nothing/); expect(s).toContain("b2 rows show it stopped: Install the thing on the PC.");
  expect(s).toMatch(/## Alex decides\nnone/); // nothing of that is his to solve
}, 90000);

test("runner: a chat that dies is resumed once in its own copy; one that hangs is stopped", async () => {
  reset(); await add("c1", "die\nACT2 work"); await add("c2", "die\nACT2 die");
  await cmd(["run"]);
  expect(ends("c1")[0].out).toBe("done"); expect(ends("c2")[0]).toMatchObject({ out: "failed", cost: null });
  expect(calls().filter((x) => x.res).length).toBe(2);
  await add("c3", "hang\nACT2 hang"); await cmd(["run"], { CTR_LATE_MS: "400" });
  expect(ends("c3")[0].why).toContain("ran past its");
}, 90000);

test("runner: a chat Claude no longer knows is started again from the beginning, not failed", async () => {
  reset(); await add("s2", "work"); const h = R.parseTask("s2", fs.readFileSync(`${T}/s2.md`, "utf8")).h;
  fs.mkdirSync(`${T}/home/w/s2`, { recursive: true }); fs.mkdirSync(`${T}/home/runs`, { recursive: true });
  fs.writeFileSync(`${T}/home/runs/s2.json`, JSON.stringify({ h, sid: "00000000-0000-4000-8000-000000000002", tries: 1, began: true, away: 0 }));
  await cmd(["run"]);
  expect(ends("s2")[0].out).toBe("done"); expect(calls().at(-1).res).toBe(false);
}, 60000);

// task 341: 317's chat, cut by the PC turning off, would not go on ("No deferred tool marker") and used up its one repair
test("runner: a cut-off chat Claude won't resume is started again from the beginning, not failed", async () => {
  reset(); await add("s3", "work"); const h = R.parseTask("s3", fs.readFileSync(`${T}/s3.md`, "utf8")).h, sid = "00000000-0000-4000-8000-000000000003";
  fs.mkdirSync(`${T}/home/w/s3`, { recursive: true }); fs.mkdirSync(`${T}/home/runs`, { recursive: true });
  fs.writeFileSync(`${T}/home/runs/s3.json`, JSON.stringify({ h, sid, tries: 1, began: true, away: 0 }));
  fs.writeFileSync(`${T}/mem-${sid}`, "ACT work"); fs.writeFileSync(`${T}/mem-${sid}-nomark`, "");
  await cmd(["run"]);
  expect(ends("s3")[0].out).toBe("done"); expect(calls().map((x) => x.res)).toEqual([false]);
}, 60000);

// task 329.2: the crash retry resumes too; a chat that died before Claude saved it ("No conversation found") failed the task
test("runner: a first chat that crashed and left nothing to resume is started again, not failed", async () => {
  reset(); fs.rmSync(`${T}/lost-once`, { force: true }); await add("s4", "lost");
  await cmd(["run"]);
  expect(ends("s4")[0].out).toBe("done"); expect(calls().map((x) => x.res)).toEqual([false, false]); // the crashed first chat, then the new one (no resume that could fail)
}, 60000);

// task 345: not only the first resume: "Not accepted" (and the join with main) resume too, and meet the same lost chat
test("runner: a later resume (after Not accepted) that finds no chat starts a new one with the brief, not a failed task", async () => {
  reset(); fs.rmSync(`${T}/liefix-once`, { force: true }); await add("s5", "liefix\nACT2 lostnow");
  await cmd(["run"]);
  expect(ends("s5")[0].out).toBe("done");
  const c = calls(); expect(c.map((x) => x.res)).toEqual([false, true, false]); // the lost resume is logged too expect(c[2].text).toContain("Not accepted"); expect(c[2].text).toContain("ACT liefix");
}, 60000);

test("runner: a task held before its chat began starts a new chat, not one that never existed", async () => {
  reset(); await add("s1", "work"); const h = R.parseTask("s1", fs.readFileSync(`${T}/s1.md`, "utf8")).h;
  fs.mkdirSync(`${T}/home/w/s1`, { recursive: true }); fs.mkdirSync(`${T}/home/runs`, { recursive: true });
  fs.writeFileSync(`${T}/home/runs/s1.json`, JSON.stringify({ h, sid: "00000000-0000-4000-8000-000000000001", tries: 0, away: 1 })); // as the hold leaves it
  await cmd(["run"]);
  expect(ends("s1")[0].out).toBe("done"); expect(calls().map((x) => x.res)).toEqual([false]);
}, 60000);

test("runner: GitHub's refusal gets one repair in the same chat, then it stops", async () => {
  reset(); let k = 0; verdict = () => (k++ ? "Released v901 (x)." : "**Not released.** \ntests FAILED: one");
  await add("d1", "work\nACT2 work"); await cmd(["run"]);
  expect(ends("d1")[0]).toMatchObject({ out: "done", v: "v901" }); expect(calls()[1].text).toContain("tests FAILED: one");
  verdict = () => "**Not released.** \n```\n   | (skip) x\n   | (fail) features: every file has a place [0.4ms]\n   | still bad\n```"; await add("d2", "work\nACT2 work"); await cmd(["run"]);
  expect(ends("d2")[0].out).toBe("failed"); expect(ends("d2")[0].why).toBe(`GitHub's check failed: features: every file has a place; its work is kept on PR #${prs.at(-1).number}`); expect(calls().at(-1).text).toContain("still bad"); verdict = () => "Released v902 (x).";
}, 90000);

test("runner: main moved on while it worked: its own chat joins the two before GitHub sees it", async () => {
  reset(); const n = dispatched; await add("i1", "clash\nACT2 join"); await cmd(["run"]);
  expect(ends("i1")[0]).toMatchObject({ out: "done", did: "Mine." }); expect(dispatched).toBe(n + 1); expect(calls().length).toBe(2);
  expect(sh(`git -C ${T}/remote.git show ${prs.at(-1).head}:degoog/wip/files/core.js`)).toBe("theirs and mine");
  expect(sh(`git -C ${T}/remote.git merge-base --is-ancestor main ${prs.at(-1).head} && echo yes`)).toBe("yes");
}, 60000);

test("runner: a usage limit or a signed-out PC holds everything, says until when, and goes on where it stopped", async () => {
  for (const [id, act, why] of [["e1", "limit", "session limit"], ["e2", "signedout", "signed out"]]) {
    reset(); await add(id, `${act}\nACT2 work`);
    const p = spawn(process.execPath, [RUN, "run"], { env: env() }); let gone = false; p.on("close", () => (gone = true));
    while (!fs.existsSync(`${T}/home/hold`)) await Bun.sleep(50); await Bun.sleep(1200);
    const [h] = ends(id); expect(h.out).toBe("held"); expect(h.why).toContain(why); expect(h.until).toBeGreaterThan(Date.now());
    expect(Date.parse(fs.readFileSync(`${T}/next-run.txt`, "utf8"))).toBeLessThanOrEqual(h.until + 1000);
    expect((await cmd(["status", "--peek"])).t).toContain("on hold until");
    // it stays up and waits; a second start only pokes it: it reads the new time, waits that out, then goes on (2026-12-23: nobody came back)
    expect(gone).toBe(false); const c = calls().length, t0 = Date.now() + 4000; fs.writeFileSync(`${T}/home/hold`, String(t0));
    expect((await cmd(["run"])).t).toBe("already running"); while (!gone) await Bun.sleep(50);
    expect(calls().length).toBe(c + 1); expect(ends(id).at(-1).t).toBeGreaterThanOrEqual(t0);
    expect(ends(id).at(-1).out).toBe("done"); expect(calls().at(-1).res).toBe(true);
  }
}, 90000);

// the runner as on the PC, its waits cut short: each time it holds, the hold ends at once and it is poked (as a second start does)
const drive = async (until = () => false, o = {}) => {
  const p = spawn(process.execPath, [RUN, "run"], { env: env(o) }); let gone = false; p.on("close", () => (gone = true));
  for (let k = 0; !gone && k < 1200; k++) {
    if (until()) { p.kill("SIGKILL"); while (!gone) await Bun.sleep(20); await Bun.sleep(200); return false; }
    const h = Number(fs.existsSync(`${T}/home/hold`) ? fs.readFileSync(`${T}/home/hold`, "utf8") : 0);
    if (h > Date.now() + 1000) { await Bun.sleep(300); fs.writeFileSync(`${T}/home/hold`, String(Date.now() + 100)); await Bun.sleep(150); await cmd(["run"]); }
    await Bun.sleep(50);
  }
  return gone;
};
test("runner: any error answer from Claude's side holds everything and the same task finishes later: a new limit wording, a 529 outage", async () => {
  for (const [id, act, why] of [["p1", "nap", "breather"], ["p2", "e529", "overloaded_error"]]) {
    reset(); await add(id, `${act}\nACT2 work`);
    expect(await drive()).toBe(true);
    const e = ends(id); expect(e.map((r) => r.out)).toEqual(["held", "done"]);
    expect(e[0]).toMatchObject({ claude: true, known: false }); expect(e[0].why).toContain(why);
    expect(Math.round((e[0].until - e[0].t) / 60000)).toBe(10); // first try again after 10 min
    expect(calls().at(-1).res).toBe(true); // in its own chat
  }
}, 90000);
test("runner: five waiting tasks during an outage all wait (10, 20, 40, then 60 min) and all finish; none fails in turn", async () => {
  reset(); fs.writeFileSync(`${T}/down`, "");
  for (const id of ["m1", "m2", "m3", "m4", "m5"]) await add(id, "work\nACT2 work");
  const held = () => log().filter((r) => r.k === "end" && /^m\d$/.test(r.id));
  await drive(() => held().length >= 12);
  const h = held(); expect(h.every((r) => r.out === "held" && r.claude)).toBe(true);
  expect(h.slice(0, 5).map((r) => Math.round((r.until - r.t) / 60000))).toEqual([10, 20, 40, 60, 60]);
  const s = (await cmd(["status", "--peek"])).t; expect(s).toContain("on hold, end not known, tries again at"); expect(s).toContain("overloaded_error");
  fs.rmSync(`${T}/down`); expect(await drive()).toBe(true);
  for (const id of ["m1", "m2", "m3", "m4", "m5"]) expect(ends(id).at(-1).out).toBe("done");
  expect(held().some((r) => r.out === "failed")).toBe(false);
}, 120000);
test("runner: a task that alone keeps failing on Claude's side while other chats work ends as failed, with Claude's words", async () => {
  reset(); await add("n1", "e529\nACT2 e529");
  for (const id of ["n2", "n3", "n4", "n5"]) await add(id, "work");
  expect(await drive()).toBe(true);
  const e = ends("n1"); expect(e.at(-1).out).toBe("failed"); expect(e.at(-1).why).toContain("overloaded_error"); expect(e.filter((r) => r.out === "held").length).toBeGreaterThanOrEqual(2);
  for (const id of ["n2", "n3", "n4", "n5"]) expect(ends(id).at(-1).out).toBe("done");
}, 120000);
test("runner: a limit's end is read with its date, in the zone it names, from a machine in UTC and one in New York", () => {
  const code = `const R = await import(${JSON.stringify(RUN)}); const now = Date.parse("2026-12-23T17:00:00Z"), e = (t, n = now) => { const x = R.limitEnd(t, n); return [new Date(x.at).toISOString(), x.known]; };
console.log(JSON.stringify([e("resets 3:10pm (America/New_York)"), e("resets Dec 26, 9am (America/New_York)"), e("resets Dec 26 at 9am"), e("You've hit your session limit · resets 3am"),
  e("resets Dec 26, 9am (Europe/Berlin)"), e("resets Jan 2, 9am (America/New_York)", Date.parse("2026-12-31T20:00:00Z")), e("resets 10:30am (America/New_York)"), e("weekly limit reached, try later"), e("API Error: 529 overloaded_error")]));`;
  const want = [["2026-12-23T20:11:00.000Z", true], ["2026-12-26T14:01:00.000Z", true], ["2026-12-26T14:01:00.000Z", true], ["2026-12-24T08:01:00.000Z", true],
    ["2026-12-26T08:01:00.000Z", true], ["2027-01-02T14:01:00.000Z", true], ["2026-12-24T15:31:00.000Z", true], ["2026-12-23T18:01:00.000Z", false], ["2026-12-23T18:01:00.000Z", false]];
  for (const TZ of ["UTC", "America/New_York"]) {
    const r = spawnSync(process.execPath, ["-e", code], { env: { ...process.env, TZ }, encoding: "utf8" });
    expect(JSON.parse(r.stdout || "null")).toEqual(want);
  }
  const J = (o) => R.classify({ code: 0, json: { is_error: true, subtype: "success", ...o } }).out;
  expect([J({ result: "API Error: 529 overloaded_error" }), J({ result: "Claude needs a breather." }), J({ result: "" }), J({ result: "Not logged in · Please run /login" }), J({ subtype: "error_max_turns" })]).toEqual(["usage", "usage", "usage", "signin", "failed"]);
  // the status names a known end, and says so when the end is not known
  const t = R.parseTask("1", "title: fix: t1\narea: a\nmin: 20\n---\nDone when: x"), now = Date.parse("2026-12-23T17:00:00Z"), q = { tasks: [t], log: [], paused: "", seen: 0, now, feed: { at: now, st: {} }, hold: now + 10 * 60000, holdWhy: "API Error: 529 overloaded_error" };
  expect(R.status({ ...q, holdKnown: false })).toContain("on hold, end not known, tries again at 12:10 PM: API Error: 529 overloaded_error");
  expect(R.status(q)).toContain("on hold until 12:10 PM, then goes on by itself");
});

test("runner: killed itself in the middle, the next one goes on; killed while GitHub checks, it never releases twice", async () => {
  reset(); await add("f1", "hang\nACT2 work");
  const p = spawn(process.execPath, [RUN, "run"], { env: env() }); while (!fs.existsSync(`${T}/calls`)) await Bun.sleep(50); await Bun.sleep(200); p.kill("SIGKILL"); await Bun.sleep(300);
  expect((await cmd(["status", "--peek"])).t).toMatch(/## Running\n- f1/);
  await cmd(["run"]); expect(ends("f1")).toHaveLength(1); expect(ends("f1")[0].out).toBe("done"); expect(calls().at(-1).res).toBe(true);
  reset(); verdict = () => ""; await add("f2", "work"); const n = dispatched;
  const p2 = spawn(process.execPath, [RUN, "run"], { env: env() }); while (dispatched === n) await Bun.sleep(50); p2.kill("SIGKILL"); await Bun.sleep(300);
  mainLog.unshift(`v903: rows show it (#${prs.at(-1).number})\n\nbody`); prs.at(-1).state = "closed"; verdict = () => "Released v902 (x).";
  await cmd(["run"]); expect(ends("f2")[0]).toMatchObject({ out: "done", v: "v903" }); expect(dispatched).toBe(n + 1); expect(calls().length).toBe(1);
}, 90000);

test("runner: out on main but GitHub's answer never came: the release still counts", async () => {
  reset(); verdict = (pr) => { mainLog.unshift(`v904: rows show it (#${pr.number})`); return ""; }; await add("h1", "work"); await cmd(["run"]); verdict = () => "Released v902 (x).";
  expect(ends("h1")[0]).toMatchObject({ out: "done", v: "v904" }); expect(prs.at(-1).state).toBe("closed");
}, 60000);

test("runner: during a usage limit scripts still run and the times say so; chats wait", () => {
  const mk = (id, k, x = "") => R.parseTask(id, `title: ${k}: t${id}\narea: a${id}\nmin: 15\n${x}\n---\n\`\`\`sh\necho 1\n\`\`\`\nDone when: x`), now = Date.parse("2026-12-23T17:30:00Z"), hold = now + 60 * 60000, tasks = [mk("1", "fix"), mk("2", "run")];
  expect(R.plan({ tasks, log: [], feed: {}, now, paused: "", hold }).start.map((t) => t.id)).toEqual(["2"]);
  const T = R.times({ tasks, log: [], now, hold, feed: {} }); expect(T["2"].start).toBe(now); expect(T["1"].start).toBe(hold);
});

test("runner: a new version on disk is started by the old one, which leaves only then; nothing is lost between them", async () => {
  reset(); const live = `${T}/live.js`; fs.copyFileSync(RUN, live); await add("j1", "limit\nACT2 work");
  spawn(process.execPath, [live, "run"], { env: env(), detached: true, stdio: "ignore" }).unref(); while (!fs.existsSync(`${T}/home/hold`)) await Bun.sleep(50); await Bun.sleep(1200);
  fs.appendFileSync(live, "\n// v2\n"); fs.writeFileSync(`${T}/home/hold`, String(Date.now() + 3000)); const n = fs.readFileSync(`${T}/home/runner.log`, "utf8").split(" started").length;
  expect((await cmd(["run"])).t).toBe("already running"); for (let k = 0; k < 400 && ends("j1").at(-1).out !== "done"; k++) await Bun.sleep(50);
  expect(ends("j1").at(-1).out).toBe("done"); expect(fs.readFileSync(`${T}/home/runner.log`, "utf8").split(" started").length).toBe(n + 1); await Bun.sleep(1500);
}, 60000);

test("runner: every limit and sign-in message Anthropic documents is read right (code.claude.com/docs/en/errors, 2026-12-23)", () => {
  const now = Date.parse("2026-12-23T22:30:00Z"), at = (t, n = now) => { const e = R.limitEnd(t, n); return e.known ? new Date(e.at).toISOString().slice(0, 16) : `retry ${(e.at - n) / 60000}`; };
  expect(at("You've hit your weekly limit · resets Mon 12:00am")).toBe("2026-12-28T05:01");
  expect(at("You've reached your weekly limit. It resets Monday at 9:00 AM.")).toBe("2026-12-28T14:01");
  expect(at("You've hit your weekly limit · resets Wed 9am")).toBe("2026-12-30T14:01"); // today's 9 AM is long past: next week's
  expect(at("You've hit your weekly limit · resets Wed 9pm")).toBe("2026-12-24T02:01"); // tonight
  expect(at("You've hit your session limit · resets 8:10pm")).toBe("2026-12-24T01:11");
  // still refused a moment after its own reset time: again in 5 min, never the same time tomorrow
  expect(at("You've hit your session limit · resets 5:29pm")).toBe("retry 5"); expect(at("You've hit your weekly limit · resets Wed 5:29pm")).toBe("retry 5");
  expect(R.claudeSide([], { id: "1", h: "h" }, "You've hit your session limit · resets 5:29pm", now)).toMatchObject({ out: "held", until: now + 5 * 60000 });
  const c = (result) => R.classify({ code: 1, json: { is_error: true, subtype: "success", result } }).out;
  for (const t of ["Not logged in · Please run /login", "Login expired · Sign in again to continue", "Login reached its time limit · Please run /login", "Failed to authenticate: OAuth session expired and could not be refreshed", "Failed to authenticate: this login reached its time limit", "Failed to authenticate: your claude.ai login expired", "API Error: 401 OAuth token has expired", "Claude login not accepted · Run /login, then try again"]) expect(`${t}: ${c(t)}`).toBe(`${t}: signin`);
  for (const t of ["You've hit your session limit · resets 3:45pm", "You've hit your weekly limit · resets Mon 12:00am", "You've hit your Opus limit · resets 3:45pm", "You've hit your monthly spend limit", "API Error: Repeated 529 Overloaded errors", "API Error: 500 Internal server error", "Unable to connect to API"]) expect(`${t}: ${c(t)}`).toBe(`${t}: usage`);
});

test("runner: a script task needs no chat; a missing tool, too little memory or a crash is named, with its last lines", async () => {
  reset(); const run = async (id, x, body) => { fs.writeFileSync(`${T}/${id}.md`, `title: run: measure\narea: ${id}\nmin: 15\n${x}\n---\n\`\`\`sh\n${body}\n\`\`\`\nDone when: a number\n`); const r = await cmd(["add", `${T}/${id}.md`]); if (r.code) throw new Error(r.t); };
  await run("r1", "needs: bash", "echo step; echo speed 42"); await run("r2", "needs: bash nosuchtool mem>=99999", "echo no"); await run("r3", "", "echo loading; echo cannot load the model >&2; exit 3");
  await cmd(["run"]);
  expect(fs.existsSync(`${T}/calls`)).toBe(false);
  expect(ends("r1")[0]).toMatchObject({ out: "done", did: "speed 42" }); expect(sh(`git -C ${T}/remote.git show queue:found/r1.md`)).toContain("step");
  expect(ends("r2")[0].why).toMatch(/not started: nosuchtool is not installed; free memory is [\d.]+ GB, it needs 99999/);
  expect(ends("r3")[0].why).toBe("ended with code 3. Last lines: loading | cannot load the model");
  await run("r4", "", "sleep 30"); await cmd(["run"], { CTR_LATE_MS: "300" }); expect(ends("r4")[0].why).toContain("ran past its");
}, 60000);

// task 261: a long PC test proves itself in a minute (CT_TRY=1, at once) before it waits or downloads
test("runner: a run task over 15 min needs a quick try: lint refuses one without, a failing try stops the real run, a passing one goes on, a slow try is stopped, short ones are as before", async () => {
  reset(); const run = async (id, min, body) => { fs.writeFileSync(`${T}/${id}.md`, `title: run: long
area: ${id}
min: ${min}
---
\`\`\`sh
${body}
\`\`\`
Done when: a number
`); return cmd(["add", `${T}/${id}.md`]); };
  const bad = await run("q0", 30, "echo real"); expect(bad.code).not.toBe(0); expect(bad.t).toContain("never reads CT_TRY");
  expect((await run("q00", 15, "echo real")).code).toBe(0);
  const log = `${T}/tries`; fs.rmSync(log, { force: true });
  const body = (x) => `echo "$CT_TRY" >> ${log}; if [ -n "$CT_TRY" ]; then ${x}; else echo real-ran; fi`;
  await run("q1", 30, body("echo fetching; echo 'curl: (6) bad path' >&2; exit 6")); await run("q2", 30, body("echo tried ok")); await run("q3", 30, body("sleep 60"));
  await cmd(["run"], { CTR_TRY_MS: "5000" });
  expect(ends("q1")[0].out).toBe("failed"); expect(ends("q1")[0].why).toMatch(/^the quick try failed: ended with code 6\. Last lines: .*curl: \(6\) bad path/);
  expect(ends("q2")[0]).toMatchObject({ out: "done", did: "real-ran" });
  expect(ends("q3")[0].out).toBe("failed"); expect(ends("q3")[0].why).toContain("the quick try failed: it ran past");
  expect(fs.readFileSync(log, "utf8").split(String.fromCharCode(10)).filter((x) => x === "1").length).toBe(3); // each long task tried once; only q2 went on to a real run (an empty line)
  expect(ends("q00")[0]).toMatchObject({ out: "done", did: "real" });
}, 60000);

test("runner: a report becomes a task by itself; its text never leaves the PC; a second try and a drop work from the dg chat", async () => {
  reset(); prs.length = prs.length; const E = { CTR_ENGINE: PODMAN };
  const rep = (o) => fs.writeFileSync(`${T}/rep.json`, JSON.stringify(o));
  rep({ ids: "1799,1800", prompt: "ACT work\\nnote: the box jumps when I search private zebra" });
  await cmd(["run"], E);
  expect(ends("r1799")[0]).toMatchObject({ out: "done", v: "v902" });
  expect(fs.readFileSync(`${T}/podman.log`, "utf8")).toContain("sent=1&issue=0&ids=1799,1800");
  expect(calls()[0].text).toContain("private zebra"); expect(calls()[0].text).toContain("fixed.json");
  expect(prs.at(-1).title).toBe("fix: Rows show it.");
  expect(sh(`git -C ${T}/remote.git log -p --all`)).not.toContain("private zebra"); expect(JSON.stringify(prs)).not.toContain("zebra");
  expect(fs.readdirSync(`${T}/home/reports`)).toEqual([]);
  reset(); rep({ ids: "1801", prompt: "ACT lie\\nACT2 lie\\nprivate zebra" }); await cmd(["run"], E);
  expect(ends("r1801")[0].out).toBe("failed"); expect((await cmd(["status", "--peek"])).t).toMatch(/## Yours, settle after you answer\n(?:- .*\n)*- r1801 report 1801 failed: it said done, but changed nothing/);
  await cmd(["drop", "r1801"]); await cmd(["run"], E); expect((await cmd(["status", "--peek"])).t).not.toContain("r1801 report"); expect(fs.readdirSync(`${T}/home/reports`)).toEqual([]);
  reset(); fs.writeFileSync(`${T}/k1.md`, "title: fix: the box stays put\narea: k\nmin: 10\nreport: 1801\ntalked: keep the box still\n---\nTry again.\nDone when: it stays.\n"); await cmd(["add", `${T}/k1.md`]); await cmd(["run"], E);
  expect(ends("k1")[0].out).toBe("done"); expect(calls()[0].text).toContain("private zebra 1801"); expect(calls()[0].text).toContain("Done when: it stays.");
  expect(sh(`git -C ${T}/remote.git log -p --all`)).not.toContain("private zebra");
}, 90000);

test("runner: pause stops new tasks and says how long each needs; go starts them; an incomplete task is refused at the door", async () => {
  reset(); await cmd(["pause", "Alex said so"]); await add("g1", "work"); await cmd(["run"]);
  expect(fs.existsSync(`${T}/calls`)).toBe(false);
  expect((await cmd(["status", "--peek"])).t).toMatch(/PAUSED: Alex said so[\s\S]*g1 rows show it: ~\d+ min after you say go/);
  await cmd(["go"]); await cmd(["run"]); expect(ends("g1")[0].out).toBe("done");
  fs.writeFileSync(`${T}/g2.md`, "title: fix: x\narea: a\nmin: 5\n---\nno end\n");
  expect((await cmd(["add", `${T}/g2.md`])).t).toContain('no "Done when:" line');
}, 60000);

// task 260: a chat paused everything by hand for 259's long test; 259 died, the pause stayed, and nothing stopped another chat's `go`
test("runner: a pause for one task lets only it run, holds installs, can't be lifted by a plain go, and ends with the task however it ends", async () => {
  reset(); const Q = () => sh(`git -C ${T}/remote.git ls-tree --name-only queue`).split("\n");
  const run = async (id, body) => { fs.writeFileSync(`${T}/${id}.md`, `title: run: long test\narea: ${id}\nmin: 15\n---\n\`\`\`sh\n${body}\n\`\`\`\nDone when: a number\n`); const r = await cmd(["add", `${T}/${id}.md`]); if (r.code) throw new Error(r.t); };
  await run("pg1", `sleep 1; cat "$CTR_HOME/guard"; echo; [ -f "${T}/calls" ] && echo other-chat-ran || echo alone`); await add("pg2", "work");
  expect((await cmd(["pause", "--for", "pg1", "long test on the PC"])).t).toContain("lifts by itself when pg1 ends");
  expect((await cmd(["status", "--peek"])).t).toMatch(/PAUSED for pg1 \(long test on the PC\): only it runs, no release or install, until it ends ~/);
  for (const a of [["go"], ["pause", "Alex said so"]]) { const r = await cmd(a); expect(r.code).toBe(1); expect(r.t).toMatch(/^refused: the pause protects pg1 \(long test on the PC\) and ends by itself when pg1 ends, ~.* ET; .*go --anyway$/); }
  expect(Q()).toContain("pause");
  await cmd(["run"]);
  expect(ends("pg1")[0].out).toBe("done");
  const f = sh(`git -C ${T}/remote.git show queue:found/pg1.md`); expect(f).toContain("pg1: long test on the PC"); expect(f).toContain("alone");
  expect(ends("pg2")[0].out).toBe("done"); expect(Q()).not.toContain("pause"); expect(fs.existsSync(`${T}/home/guard`)).toBe(false);
  // failed, cut off for running too long, dropped before it ran: each ends the pause, and the waiting task starts in the same run
  for (const [id, body, why] of [["pg3", "exit 3", "ended with code 3"], ["pg5", "sleep 30", "ran past its"], ["pg7", "", ""]]) {
    reset(); await run(id, body || "echo x"); await add(`${id}b`, "work"); await cmd(["pause", "--for", id, "x"]);
    if (!body) await cmd(["drop", id]);
    await cmd(["run"], { CTR_LATE_MS: "400" });
    if (body) { expect(ends(id)[0].out).toBe("failed"); expect(ends(id)[0].why).toContain(why); } else expect(ends(id)).toEqual([]);
    expect(ends(`${id}b`)[0].out).toBe("done"); expect(Q()).not.toContain("pause");
  }
  expect((await cmd(["status", "--peek"])).t).toMatch(/## Yours, settle after you answer\n(?:- .*\n)*- pg3 long test failed: ended with code 3/);
  // only when Alex said yes to exactly that
  reset(); await run("pg9", "echo x"); await cmd(["pause", "--for", "pg9", "x"]); expect((await cmd(["go", "--anyway"])).code).toBe(0); expect(Q()).not.toContain("pause");
}, 120000);

// 2026-12-31: two finished tasks waited for the pause of a third to end, kept both seats, and the third never started
test("runner: tasks that only wait to release under a pause for another task hold no seat: the guarded one starts, releases come after it", async () => {
  reset(); fs.rmSync(`${T}/disp`, { force: true });
  fs.writeFileSync(`${T}/ps3.md`, `title: run: the guarded one\narea: ps3\nmin: 15\n---\n\`\`\`sh\nsleep 1; echo "released while it ran: $(cat ${T}/disp 2>/dev/null | wc -l)"\n\`\`\`\nDone when: a number\n`);
  fs.writeFileSync(`${T}/chatenv.json`, JSON.stringify(Object.fromEntries(Object.entries(env()).filter(([k, v]) => /^CTR_/.test(k) && v)))); // the chat runs without the runner's own settings
  await add("ps1", "pausemid"); await add("ps2", "pausemid"); expect((await cmd(["add", `${T}/ps3.md`])).code).toBe(0); // the third has no seat: the first two take both
  const p = spawn(process.execPath, [RUN, "run"], { env: env({ CTR_SLOTS: "2" }), stdio: "ignore" }), stop = setTimeout(() => p.kill(), 40000);
  await new Promise((r) => p.on("close", r)); clearTimeout(stop);
  expect(ends("ps3")[0]?.out).toBe("done"); expect(sh(`git -C ${T}/remote.git show queue:found/ps3.md`)).toContain("released while it ran: 0");
  expect(ends("ps1")[0].out).toBe("done"); expect(ends("ps2")[0].out).toBe("done"); expect(fs.readFileSync(`${T}/disp`, "utf8").trim().split("\n").length).toBe(2);
}, 60000);

test("runner: a script that switches path conversion off must give curl -o a Windows path (259's first try saved nothing)", () => {
  const L = (f) => R.lint(R.parseTask("259", fs.readFileSync(path.join(import.meta.dir, "fixtures", f), "utf8")));
  expect(L("task259-first.md")).toBe(`its script switches path conversion off (MSYS_NO_PATHCONV) and gives curl -o "$4", a path the Windows curl can't write to: write -o "$(cygpath -m "$4")" (or a variable set from cygpath -m)`);
  expect(L("task259-fixed.md")).toBe("");
  const S = (body) => R.winPaths(`export MSYS_NO_PATHCONV=1\n${body}`);
  expect(S(`WM=$(cygpath -m "$W"); curl -fsSLo "$WM/a.zip" https://x`)).toBe("");
  expect(S(`curl -s -o - https://x | sh; curl -fsSL -o "$(cygpath -w "$W/a")" https://x`)).toBe("");
  expect(S(`curl -fsSL --output /c/Users/a.zip https://x`)).toContain("gives curl -o /c/Users/a.zip");
  expect(R.winPaths(`curl -o "$4" https://x`)).toBe("");
});

test("runner: its check names what is missing before any task starts; a stop leaves its reason", async () => {
  await add("w1", "work", "when: probe.x>=1\nby: 2099-01-01"); expect((await cmd(["check"])).t).toBe("ready");
  expect(JSON.parse(fs.readFileSync(`${T}/home/waits.json`, "utf8"))).toEqual([{ n: "w1", when: "probe.x>=1" }]); await cmd(["drop", "w1"]);
  expect((await cmd(["check"], { CTR_CLAUDE: `${T}/nope` })).t).toMatch(/^not ready: the Claude CLI doesn't run/);
  expect((await cmd(["check"], { CTR_REPO: `${T}/gone.git` })).t).toMatch(/^not ready: git push/);
  // push-retry: it no longer ends over this: it says one line and tries again later (killed here after its first stop)
  const pg = spawn(process.execPath, [RUN, "run"], { env: env({ CTR_HOME: `${T}/home2`, CTR_REPO: `${T}/gone.git`, CTR_PORT: String(20000 + ((process.pid + 7) % 20000)), CTR_RETRY_MS: "60000" }), stdio: "ignore" });
  for (let i = 0; i < 100 && !fs.existsSync(`${T}/home2/error.txt`); i++) await Bun.sleep(100);
  pg.kill(); await new Promise((r) => pg.on("close", r));
  expect(fs.readFileSync(`${T}/home2/runner.log`, "utf8")).toMatch(/ stopped: .*git clone.*trying again at/);
  expect(fs.readFileSync(`${T}/home2/error.txt`, "utf8")).toContain("git clone");
}, 60000);

test("runner: status says why nothing starts", () => {
  const t = R.parseTask("1", "title: fix: t1\narea: a\nmin: 20\n---\nDone when: x"), now = Date.parse("2026-12-23T04:30:00Z"), feed = { at: now, st: { bs: [{ id: 77, note: "always show the x" }], ver: "v1", issue: "1 FAIL", job: { lanes: ["x runner: not started: no gh"] } } }, q = { tasks: [t], paused: "", seen: 0, now, feed, moved: now - 20 * 60000 };
  const a = R.status({ ...q, log: [] });
  expect(a).toContain("the PC has started nothing since 11:10 PM: x runner: not started: no gh"); expect(a).toContain("1 t1: ~20 min after the PC starts again"); expect(a).toContain("self-check: 1 FAIL"); expect(a).toContain("⚑ to talk over with him (Fix now was off, so nothing is queued or built before he agrees): always show the x (77)");
  const b = R.status({ ...q, log: [{ t: now - 20 * 60000, k: "pc", id: "pc", busy: true }] });
  expect(b).toContain("a full-screen app is open since 11:10 PM"); expect(b).toContain("~20 min after the full-screen app on the PC closes"); expect(b).not.toContain("started nothing");
});

// task 329 (2026-12-29): 317 "ran" from 9:18 PM while its runner was gone; 318.1 had a free slot and slid "starts ~now" until 11:04 PM
test("runner: a free slot nobody fills is a stall, said plainly, also while another task shows as running", () => {
  const mk = (id, area) => R.parseTask(id, `title: fix: t${id}
area: ${area}
min: 20
---
Done when: x`), now = Date.parse("2026-12-30T04:04:00Z");
  const q = { tasks: [mk("317", "a"), mk("318.1", "b")], paused: "", seen: 0, now, feed: { at: now - 46 * 60000, st: { ver: "v1" } }, moved: now - 46 * 60000 };
  const log = [{ t: now - 106 * 60000, k: "start", id: "317", h: q.tasks[0].h }];
  const a = R.status({ ...q, log });
  expect(a).toContain("STALLED: the PC has started nothing since 10:18 PM: it sent no reason (a slot is free");
  expect(a).toContain("317 t317: since 9:18 PM, no word from the PC since 10:18 PM (stalled, see above)");
  expect(a).not.toMatch(/318\.1 t318\.1: starts ~/);
  // the same area: nothing could start beside it, so it is no stall
  expect(R.status({ ...q, tasks: [mk("317", "a"), mk("318.1", "a")], log })).not.toContain("STALLED");
});

// task 341 (2026-12-30): the PC went off at 12:18 AM in the middle of 317 (min 75); at 12:34 PM the status still gave start and
// finish times for what waits behind it, which could not come true
test("runner: a running task far past its limit with a quiet PC makes the queue 'not moving', no times", () => {
  const mk = (id, min) => R.parseTask(id, `title: fix: t${id}
area: a
min: ${min}
---
Done when: x`), now = Date.parse("2026-12-30T17:34:00Z");
  const q = { tasks: [mk("317", 75), mk("318", 20)], paused: "", seen: 0, now, feed: { at: now - 12 * 3600000, st: { ver: "v1" } }, moved: now - 15.3 * 3600000 };
  const log = [{ t: Date.parse("2026-12-30T02:18:33Z"), k: "start", id: "317", h: q.tasks[0].h }];
  const a = R.status({ ...q, log });
  expect(a).toContain("317 t317: not moving: since Tue 9:18 PM, far past its limit");
  expect(a).toContain("318 t318: not moving (317 has no outcome, no word from the PC since");
  expect(a).not.toMatch(/318 t318: starts ~|done ~/);
  // within its limit, or the PC spoke a minute ago: times as before
  const b = R.status({ ...q, log, moved: now - 60000 });
  expect(b).not.toContain("not moving"); expect(b).toMatch(/318 t318: starts ~/);
});

test("runner: a report to talk over is under Alex decides, uncut; a queued or just-ended one is not", () => {
  const now = Date.parse("2026-12-23T04:30:00Z"), mk = (id, x) => R.parseTask(id, `title: fix: t${id}
area: a${id}
min: 20
---
${x}
Done when: x`);
  const bs = [1, 2, 3, 4].map((i) => ({ id: 1798000000000 + i, note: `note ${i}` })), many = Array.from({ length: 9 }, (_, i) => ({ id: 1799000000000 + i, note: `more ${i}` }));
  const q = { tasks: [mk("1", "report 1798000000002")], log: [{ t: now - 1, k: "end", id: "9", h: "z", out: "done", reps: ["1798000000003"] }], paused: "", seen: 0, now, feed: { at: now, st: { ver: "v1", bs: [...bs, ...many] } } };
  const s = R.status(q), yours = s.split("## Yours, settle after you answer")[0].split("## Alex decides")[1];
  expect(yours).toContain("⚑ to talk over with him (Fix now was off, so nothing is queued or built before he agrees): note 1 (1798000000001)"); expect(yours).toContain("note 4 (1798000000004)"); expect(yours).toContain("more 8");
  expect(s).not.toContain("note 2"); expect(s).not.toContain("note 3"); expect(s).not.toContain("--all");
});

test("runner: short drills and scripts never shrink the times; released tasks set them", () => {
  const row = (x) => ({ k: "end", out: "done", est: 5, min: 0.3, ...x });
  expect(R.factor([row(), row(), row()])).toBe(1); expect(R.factor([1, 2, 3].map(() => row({ v: "v1", est: 20, min: 30 })))).toBe(1.5);
});

test("runner: a task finished by hand or dropped no longer holds the ones after it; a wrong number is refused", async () => {
  const mk = (id, x) => R.parseTask(id, `title: fix: t${id}\n${x}\n---\nDone when: x`), one = mk("1", "area: a\nmin: 5"), two = mk("2", "area: b\nmin: 5\nafter: 1"), P = (o) => R.plan({ log: [], feed: {}, now: Date.now(), paused: "", hold: 0, busy: [], ...o }).start.map((t) => t.id);
  expect(P({ tasks: [one, two] })).toEqual(["1"]); expect(P({ tasks: [two] })).toEqual(["2"]); expect(P({ tasks: [two], all: [one, two] })).toEqual([]); // 1 is cut off and goes on: 2 still waits
  fs.writeFileSync(`${T}/z1.md`, "title: fix: z\narea: z\nmin: 5\nafter: 9999\n---\nDone when: x\n"); expect((await cmd(["add", `${T}/z1.md`])).t).toContain('comes after "9999"');
});

test("runner: status gives every waiting task a time", () => {
  const mk = (id, x) => R.parseTask(id, `title: fix: t${id}\n${x}\n---\nDone when: x`), now = Date.parse("2026-12-23T04:30:00Z");
  const s = R.status({ all: true, tasks: [mk("1", "area: a\nmin: 20"), mk("2", "area: a\nmin: 20"), mk("3", "area: b\nmin: 10"), mk("4", "area: c\nmin: 10\nafter: 2"), mk("5", "area: d\nmin: 9\nwhen: x.y>=1\nby: 2026-12-30")], log: [], paused: "", seen: 0, now, feed: { at: now, st: { ver: "v1" } } });
  for (const x of ["1 t1: starts ~11:30 PM, done ~11:50 PM", "2 t2: starts ~11:50 PM, done ~Wed 12:10 AM", "3 t3: starts ~11:30 PM, done ~11:40 PM", "4 t4: starts ~Wed 12:10 AM, done ~Wed 12:20 AM (after 2)", "1 wait for their number and start by themselves: 5 waits for x.y>=1, until 2026-12-30 at the latest"]) expect(s).toContain(x);
  expect(s).not.toMatch(/don't know|undefined|NaN/);
  const b = R.status({ all: true, tasks: [mk("5", "area: d\nmin: 9\nwhen: x.y>=1\nby: 2026-12-30"), mk("6", "area: e\nmin: 9\nafter: 5")], log: [], paused: "", seen: 0, now, feed: { at: now, st: { ver: "v1" } } });
  expect(b).toContain("; 6 after 5, which waits for x.y>=1, until 2026-12-30 at the latest"); expect(b).not.toContain("undefined");
});

// Alex 2026-12-23: "i never want to read too much … only make some decisions": `?` had grown to 100 lines, and three tasks "needed Alex" for things dg had to settle
test("runner: the status puts only his own choices before Alex, and what he will notice in one line each", () => {
  const mk = (id) => R.parseTask(id, `title: fix: t${id}\narea: a${id}\nmin: 5\n---\nDone when: x`), now = Date.parse("2026-12-23T17:00:00Z"), T1 = ["1", "2", "3", "4"].map(mk);
  const row = (t, x) => ({ t: now - 1000, k: "end", id: t.id, h: t.h, ...x }), q = { tasks: T1, paused: "", seen: 0, now, feed: { at: now, st: { ver: "v1" } } };
  const f = { did: "d", needs: "n", ask: { q: "Should the card show prices?", options: ["yes", "no"] } }, c = R.classify({ code: 0, json: { subtype: "success", structured_output: { done: false, ...f } } });
  const log = [row(T1[0], c), row(T1[1], { out: "needs", why: "m75 has to finish" }), row(T1[2], { out: "done", v: "v7", did: "long text", see: "The x is always there: try \"red shoes\"", say: ["inner note"], more: ["also Y"] }), row(T1[3], { out: "done", v: "v8", did: "inner work" }), { t: now, k: "pc", id: "pc", ver: "v7" }];
  const s = R.status({ ...q, log });
  expect(s).toContain("## Alex decides\n- 1 t1: Should the card show prices? [yes | no]\n## Yours, settle after you answer\n- 2 t2 stopped: m75 has to finish\n- follow-up from 3: also Y\n");
  expect(s).toContain('## He will notice\n- The x is always there: try "red shoes" (v7, on your PC)\n- +1 he won\'t notice (4)'); expect(s).not.toMatch(/inner|long text/);
  expect(R.status({ ...q, log, all: true })).toMatch(/3: long text[\s\S]*3 notes: inner note[\s\S]*4: inner work \(v8, installs when/);
  expect(R.status({ ...q, log: [], hold: now + 1e6, holdWhy: "the PC's Claude is signed out" })).toMatch(/## Alex decides\n- Claude on the PC is signed out/);
});

test("runner: no password or token reaches the public queue, from a script's output or a chat's words", async () => {
  reset(); fs.writeFileSync(`${T}/h1.md`, "title: run: h\narea: h\nmin: 1\n---\n```sh\necho DEGOOG_SETTINGS_PASSWORDS=hunter22@x; echo ghp_abcdefghijklmnopqrstuvwx; echo 'token: 5123'; echo api_key=zzzzyyyy\n```\nDone when: read.\n");
  await cmd(["add", `${T}/h1.md`]); await cmd(["run"]);
  const all = sh(`git -C ${T}/remote.git show queue:found/h1.md; git -C ${T}/remote.git show queue:log.jsonl`);
  expect(all).not.toMatch(/hunter22|ghp_abc|zzzzyyyy/); expect(all).toContain("DEGOOG_SETTINGS_PASSWORDS=(hidden)"); expect(all).toContain("token: 5123"); expect(ends("h1")[0].out).toBe("done");
}, 30000);

test("runner: wake moves a branch the PC watches, a new commit each time", async () => {
  const at = () => sh(`git -C ${T}/remote.git rev-parse refs/heads/wake`), q0 = sh(`git -C ${T}/remote.git rev-parse queue`);
  expect((await cmd(["wake"])).t).toContain("within a minute"); const a = at(); await Bun.sleep(1100); await cmd(["wake"]); expect(at()).not.toBe(a);
  expect(sh(`git -C ${T}/remote.git rev-parse queue`)).toBe(q0);
});

test("runner: a stopped task's work is kept on a branch, and the next try goes on from it", async () => {
  reset(); verdict = () => "Released v900 (abc)."; await add("keep1", "half"); await add("keep2", "lie"); await cmd(["run"]);
  const b = ends("keep1")[0].kept; expect(b).toMatch(/^kept\/keep1-\w{4}$/); expect(ends("keep2")[0].kept).toBeUndefined(); // nothing changed, nothing kept
  expect((await cmd(["status", "--peek"])).t).toContain(`work kept: from: ${b}`);
  const half = sh(`git -C ${T}/remote.git show ${b}:degoog/wip/files/core.js`); expect(half).toMatch(/^changed /);
  await add("keep3", "goon", `from: ${b}`); await cmd(["run"]); expect(ends("keep3")[0].out).toBe("done");
  expect(sh(`git -C ${T}/remote.git show ${prs.at(-1).head}:degoog/wip/files/core.js`)).toBe(`${half}\nsecond half`);
}, 60000);

// task 374: 368 stopped for a question with 23 min of work; a report's task saved nothing and the copy was deleted
test("runner: a report task that stops keeps its work as a branch on the PC only, a second try goes on from it, and a drop removes it", async () => {
  reset(); verdict = () => "Released v900 (abc)."; const E = { CTR_ENGINE: PODMAN }, repo = `${T}/home/repo`;
  const rt = (id, act, x = "") => { fs.writeFileSync(`${T}/${id}.md`, `title: fix: the box stays put
area: ${id}
min: 10
report: 1801
talked: keep the box still
${x}
---
ACT ${act}
Done when: it stays.
`); return cmd(["add", `${T}/${id}.md`]); };
  fs.writeFileSync(`${T}/rep.json`, JSON.stringify({ ids: "1801", prompt: "ACT half\nprivate zebra 1801" }));
  await rt("rk1", "half"); await cmd(["run"], E);
  const b = ends("rk1")[0].kept; expect(ends("rk1")[0].out).toBe("needs"); expect(b).toMatch(/^kept\/rk1-\w{4}$/);
  const half = sh(`git -C ${repo} show ${b}:degoog/wip/files/core.js`); expect(half).toMatch(/^changed /);
  expect(sh(`git -C ${T}/remote.git branch --list 'kept/*'`)).not.toContain("rk1"); expect(sh(`git -C ${T}/remote.git log -p --all`)).not.toContain(half.trim());
  expect(fs.readFileSync(`${T}/home/runner.log`, "utf8")).toContain(`kept ${b} (only on the PC, never pushed)`);
  await rt("rk2", "goon", `from: ${b}`); await cmd(["run"], E); expect(ends("rk2")[0].out).toBe("done");
  expect(sh(`git -C ${T}/remote.git show ${prs.at(-1).head}:degoog/wip/files/core.js`)).toBe(`${half}
second half`);
  expect(sh(`git -C ${T}/remote.git branch --list 'kept/rk*'`)).toBe("");
  await cmd(["drop", "rk1"]); await cmd(["run"], E); expect(sh(`git -C ${repo} branch --list 'kept/rk*'`)).toBe(""); // done: rk2 is done, rk1 dropped
  await rt("rk3", "half"); await cmd(["run"], E); expect(sh(`git -C ${repo} branch --list 'kept/rk3*'`)).not.toBe("");
  await cmd(["drop", "rk3"]); await cmd(["run"], E); expect(sh(`git -C ${repo} branch --list 'kept/rk*'`)).toBe("");
}, 120000);

test("runner: a copy whose history was cut short still joins what was released meanwhile", async () => {
  reset(); verdict = () => "Released v900 (abc)."; await add("cut1", "cut"); await cmd(["run"], { CTR_HOME: `${T}/homecut`, CTR_REPO: `file://${T}/remote.git` });
  expect(ends("cut1")[0]).toMatchObject({ out: "done" }); expect(sh(`git -C ${T}/remote.git show ${prs.at(-1).head}:degoog/wip/new.txt`)).toBe("n");
}, 60000);

test("a see that says nothing counts as empty, so the status files the task under he won't notice", () => {
  const mk = (id) => R.parseTask(id, `title: fix: t${id}
area: a${id}
min: 5
---
Done when: x`), now = Date.parse("2026-12-23T17:00:00Z"), t = mk("1");
  const c = R.classify({ code: 0, json: { subtype: "success", structured_output: { done: true, did: "d", see: "Nothing on screen. The status feed gets probe.m179" } } });
  expect(c.see).toBeUndefined();
  for (const x of ["None", "n/a", "No visible change", "not visible"]) expect(R.classify({ code: 0, json: { subtype: "success", structured_output: { done: true, did: "d", see: x } } }).see).toBeUndefined();
  const s = R.status({ tasks: [t], log: [{ t: now - 1000, k: "end", id: "1", h: t.h, ...c, out: "done", v: "v1" }], paused: "", seen: 0, now, feed: { at: now, st: { ver: "v1" } } });
  expect(s).toContain("+1 he won't notice (1)"); expect(s).not.toContain("probe.m179");
});

// r1796974724393 failed with "git -c: exit 1" three days running: the kept branch clashed with main in a generated file
const keptClash = (name, file, mine, theirs) => {
  const d = `${T}/kc-${name}`, g = `git -c user.name=o -c user.email=o@o`;
  sh(`rm -rf ${d} && git clone -q ${T}/remote.git ${d} && cd ${d} && git checkout -q -b kept/${name} && printf '${mine}' > ${file} && git add -A && ${g} commit -qm kept && git push -q origin kept/${name}
    git checkout -q main && printf '${theirs}' > ${file} && git add -A && ${g} commit -qm moved && git push -q origin main`);
  return `kept/${name}`;
};
test("runner: a task that goes on from a kept branch starts its chat when only a generated file, only line endings, or a real file clashes", async () => {
  reset(); verdict = () => "Released v900 (abc).";
  const a = keptClash("kca", "degoog/install.ps1", "mine\\n", "main\\n");
  await add("kca", "work", `from: ${a}`); await cmd(["run"]); expect(ends("kca")[0].out).toBe("done");
  expect(sh(`git -C ${T}/remote.git show ${prs.at(-1).head}:degoog/install.ps1`)).toBe("main");
  const b0 = `${T}/kc-b0`; sh(`rm -rf ${b0} && git clone -q ${T}/remote.git ${b0} && cd ${b0} && printf 'a\\nb\\n' > degoog/wip/eol.txt && git add -A && git -c user.name=o -c user.email=o@o commit -qm eol && git push -q origin main`);
  const b = keptClash("kcb", "degoog/wip/eol.txt", "a\\r\\nb\\r\\n", "a\\nb\\nc\\n"); // the kept side only changed the line ends, main added a line
  await add("kcb", "work", `from: ${b}`); await cmd(["run"]); expect(ends("kcb")[0].out).toBe("done");
  const c = keptClash("kcc", "degoog/wip/real.txt", "mine\\n", "theirs\\n");
  await add("kcc", "work", `from: ${c}`); await cmd(["run"]);
  expect(calls().at(-1).text).toContain("degoog/wip/real.txt");
}, 120000);

// ---------- task 272: what starts by itself. Last in this file: the queue is cleared of every earlier task, and a past week of other
// tasks ($40, the guard's measure) is written to the log, as the PC's own log would hold it.
const week = (cost = 40) => sh(`rm -rf ${T}/qq && git clone -q --branch queue ${T}/remote.git ${T}/qq && cd ${T}/qq && rm -rf tasks && echo '${JSON.stringify({ t: Date.now(), k: "end", id: "week", h: "w", out: "done", cost })}' >> log.jsonl && git add -A && git -c user.name=t -c user.email=t@t commit -qm week && git push -q origin HEAD:queue && rm -f ${T}/home/reports/r*.md`);
const reps = (id) => log().filter((r) => r.id === id && r.rep);

test("runner: a failed task gets one repair by itself with its log and kept work, and is then left under Yours", async () => {
  reset(); week(); await add("x1", "lock\nACT2 lock\nACTR lock");
  await cmd(["run"]);
  expect(ends("x1").map((r) => r.out)).toEqual(["failed", "failed"]);
  expect(reps("x1").map((r) => r.k)).toEqual(["start", "end"]);
  const c = calls().filter((x) => !x.res), fix = c.at(-1).text;
  expect(c.length).toBe(2); expect(fix).toContain("REPAIR: this task already ran once and ended failed: it changed degoog/runner.js");
  expect(fix).toContain("no download from a source the task does not name"); expect(fix).toContain("The end of its log:");
  const n = calls().length; await cmd(["run"]); expect(calls().length).toBe(n); // never a third time
  const s = (await cmd(["status", "--peek"])).t;
  expect(s).toMatch(/## Yours, settle after you answer\n[^#]*- x1 rows show it failed: it changed degoog\/runner\.js[^\n]*\(after its one repair\)/);
}, 90000);

test("runner: a stopped task with its answer in reach finishes in its repair; until then the status says it repairs itself", async () => {
  reset(); await add("x2", "hang\nACTR work"); // one try only: all tries share 3 times its min (400 ms here), so no second hang
  const st = R.parseTask("x2", fs.readFileSync(`${T}/x2.md`, "utf8"));
  const failed = [{ t: Date.now() - 6e4, k: "end", id: "week", h: "w", out: "done", cost: 40 }, { t: Date.now(), k: "end", id: "x2", h: st.h, out: "failed", why: "stopped: it ran past its 60 min" }];
  const S = R.status({ tasks: [st], log: failed, paused: "", seen: 0, now: Date.now(), feed: { at: 0, st: {} } });
  expect(S).toMatch(/## Running\n- x2 rows show it: repairing itself, starts next \(it failed: stopped: it ran past/); expect(S).not.toMatch(/Yours[^#]*x2/);
  await cmd(["run"], { CTR_LATE_MS: "400" });
  expect(ends("x2").map((r) => r.out)).toEqual(["failed", "done"]); expect(ends("x2")[0].why).toContain("ran past its");
  expect(ends("x2")[1]).toMatchObject({ rep: 1, auto: 1 }); expect(ends("x2")[1].v).toMatch(/^v9/);
  expect(calls().at(-1).text).toContain("ended failed: stopped: all its tries together ran past");
}, 90000);

test("runner: a script task's repair changes the script and it runs again; a new download source ends it as needs", async () => {
  reset();
  const mk = async (id, act) => { fs.writeFileSync(`${T}/${id}.md`, `title: run: a script\narea: ${id}\nmin: 5\n---\n\`\`\`sh\necho get https://github.com/a/b.zip; exit 3\n\`\`\`\nACTR ${act}\nDone when: it runs.\n`); const r = await cmd(["add", `${T}/${id}.md`]); if (r.code) throw new Error(r.t); };
  await mk("x5", "fixsh"); await mk("x6", "farsh"); await cmd(["run"]);
  expect(ends("x5").map((r) => r.out)).toEqual(["failed", "done"]); expect(ends("x5")[1].did).toBe("fixed it");
  expect(ends("x6").map((r) => r.out)).toEqual(["failed", "needs"]); expect(ends("x6")[1].why).toContain("elsewhere.example.net, which the task never named");
  expect(R.newHosts("curl https://github.com/a/b", "curl https://objects.github.com/c")).toBe("");
}, 90000);

test("runner: a finished task's follow-ups that say where are queued once, a duplicate is dropped, and a follow-up's own follow-up only stays listed", async () => {
  reset(); fs.writeFileSync(`${T}/x4.md`, "title: fix: forums\narea: x4\nmin: 20\nwhen: never.met>=1\nby: 2099-01-01\n---\nThe planPage pass folds forum rows twice over.\nDone when: once.\n");
  await cmd(["add", `${T}/x4.md`]); await add("x3", "lead");
  await cmd(["run"]);
  expect(ends("x3")[0].out).toBe("done");
  const f = ends("x3.1"); expect(f.map((r) => r.out)).toEqual(["done"]); expect(f[0]).toMatchObject({ fu: "x3", auto: 1 });
  const c = calls().find((x) => x.text.includes("follow-up that task x3")); expect(c.text).toContain("core.js drops the last row");
  expect(c.args[c.args.indexOf("--model") + 1]).toBe("sonnet");
  expect(log().some((r) => r.id === "x3.2" || r.id === "x3.1.1")).toBe(false); // the duplicate of x4, and the chain
  const n = calls().length; await cmd(["run"]); expect(calls().length).toBe(n);
  const s = (await cmd(["status", "--peek"])).t;
  expect(s).toContain("follow-up from x3.1: degoog/wip/files/page.js has the same bug in its cards");
  expect(s).not.toContain("follow-up from x3: ");
  // the pure rule: one per place-naming follow-up, none from a follow-up's end
  const done = (id, more, x = {}) => ({ t: Date.now(), k: "end", id, h: "h", out: "done", did: "d", more, ...x });
  expect(R.followUps([], [done("q", ["fix `a()` in files/a.js twice", "no place named here"])], Date.now()).map((t) => [t.id, t.kind, t.area, R.lint(t)])).toEqual([["q.1", "fix", "follow-up", ""]]);
  expect(R.followUps([], [done("q.1", ["fix `a()` in files/a.js twice"], { fu: "q" })], Date.now())).toEqual([]);
  // finished before follow-ups queued themselves: already handled, never dug up again (even inside the 7 days)
  const old = Date.UTC(2026, 11, 26); expect(R.followUps([], [done("q", ["fix `a()` in files/a.js twice"], { t: old })], old + 3600000)).toEqual([]);
}, 90000);

test("runner: the weekly guard stops new starts by itself; no night of them can cost more than the week's other tasks, and none loops", () => {
  const now = Date.parse("2026-12-27T05:00:00Z"), mk = (id) => R.parseTask(id, `title: fix: t${id}\narea: a${id}\nmin: 20\n---\nDo it.\nDone when: x`);
  const tasks = Array.from({ length: 30 }, (_, i) => mk(String(i))), wk = (c) => [{ t: now - 3 * 24 * 60 * 60000, k: "end", id: "w", h: "w", out: "done", cost: c }];
  const fails = tasks.map((t) => ({ t: now - 60000, k: "end", id: t.id, h: t.h, out: "failed", why: "x" }));
  const P = (log) => R.plan({ tasks, log, feed: {}, now, paused: "", hold: 0, slots: 4 });
  expect(P([...wk(5), ...fails]).start).toEqual([]); expect(P([...wk(5), ...fails]).why["0"]).toMatch(/^weekly guard/);
  // a night played out: every start costs its whole cap ($6) and fails again; it stops on its own, under the week's $40, each repaired at most once
  for (const week of [5, 40, 400]) {
    const log = [...wk(week), ...fails]; let night = 0, rounds = 0;
    for (let p = P(log); p.start.length; p = P(log), rounds++) for (const t of p.start) { log.push({ t: now, k: "start", id: t.id, h: t.h, rep: 1, auto: 1 }, { t: now, k: "end", id: t.id, h: t.h, out: "failed", rep: 1, auto: 1, cost: 6 }); night += 6; }
    expect(night).toBeLessThanOrEqual(week); expect(rounds).toBeLessThan(31);
    expect(Math.max(0, ...tasks.map((t) => log.filter((r) => r.id === t.id && r.k === "start").length))).toBeLessThanOrEqual(1);
  }
  // running ones hold their reserve too
  expect(P([...wk(13), ...fails, { t: now, k: "start", id: "zz", h: "z", auto: 1 }]).start.length).toBe(1);
});

test("runner: a second chat adding under a taken number is refused; a new text under the same title and --replace still work", async () => {
  reset(); const put = (t, x) => { fs.writeFileSync(`${T}/n1.md`, `title: ${t}\narea: n1\nmin: 20\n---\nACT ${x}\nDone when: x.\n`); return cmd(["add", `${T}/n1.md`], { CTR_QUEUE: `${T}/dg-two` }); };
  const queued = () => sh(`git -C ${T}/remote.git show queue:tasks/n1.md`);
  fs.writeFileSync(`${T}/n1.md`, "title: fix: first chat\narea: n1\nmin: 20\n---\nACT hold\nDone when: x.\n");
  expect((await cmd(["add", `${T}/n1.md`])).code).toBe(0);
  const r = await put("fix: second chat", "other"); expect(r.code).toBe(1); expect(r.t).toContain("already queued");
  expect(queued()).toContain("first chat");
  expect((await put("fix: first chat", "retry text")).code).toBe(0); expect(queued()).toContain("retry text");
  const r2 = await cmd(["add", `${T}/n1.md`, "--replace"], { CTR_QUEUE: `${T}/dg-two` }); expect(r2.code).toBe(0);
  fs.writeFileSync(`${T}/n1.md`, "title: fix: third\narea: n1\nmin: 20\n---\nACT z\nDone when: x.\n");
  expect((await cmd(["add", `${T}/n1.md`, "--replace"], { CTR_QUEUE: `${T}/dg-two` })).code).toBe(0); expect(queued()).toContain("third");
  await cmd(["drop", "n1"]);
}, 60000);

test("runner: status tells a chat when another dg chat wrote to the queue in the last 30 min, and a lone chat hears nothing", async () => {
  reset(); sh(`rm -rf ${T}/r284.git ${T}/dgA ${T}/dgB ${T}/dgA-chat ${T}/dgB-chat && git init -q --bare ${T}/r284.git`);
  const one = { CTR_REPO: `${T}/r284.git`, CTR_QUEUE: `${T}/dgA` }, two = { CTR_REPO: `${T}/r284.git`, CTR_QUEUE: `${T}/dgB` }, line = /ANOTHER DG CHAT IS ACTIVE: chat (\w+) last wrote/;
  expect((await cmd(["init"], one)).code).toBe(0);
  fs.writeFileSync(`${T}/w1.md`, "title: fix: from the first chat\narea: w1\nmin: 20\n---\nACT hold\nDone when: x.\n");
  expect((await cmd(["add", `${T}/w1.md`], one)).code).toBe(0);
  const lone = await cmd(["status", "--peek"], one); expect(lone.t).not.toMatch(line); // only its own writes
  const s2 = await cmd(["status", "--peek"], two); expect(s2.t).toMatch(line); expect(s2.t).toContain("w1");
  const id1 = fs.readFileSync(`${T}/dgA-chat`, "utf8").trim(); expect(s2.t.match(line)[1]).toBe(id1);
  await cmd(["drop", "w1"], two); // the second chat writes: now the first hears of it, with another id
  const s1 = await cmd(["status", "--peek"], one); expect(s1.t.match(line)[1]).toBe(fs.readFileSync(`${T}/dgB-chat`, "utf8").trim()); expect(s1.t).toContain("drop w1");
}, 60000);

// task 285: one slow task (276 ran over 2 h on an estimate of 25 min) held 280, 279, 282 and 284 back after a runner update
test("runner: a runner update never waits for a long task, only for short ones", () => {
  const now = Date.parse("2026-12-27T15:00:00Z"), min = 60000;
  expect(R.holdsForUpdate(true, [now - 5 * min], now)).toBe(true);
  expect(R.holdsForUpdate(true, [now - 5 * min, now - 120 * min], now)).toBe(false);
  expect(R.holdsForUpdate(true, [now - 120 * min], now)).toBe(false);
  expect(R.holdsForUpdate(false, [now - 5 * min], now)).toBe(false);
  expect(R.holdsForUpdate(true, [], now)).toBe(false);
});

test("runner: a dropped or changed task is found among the live ones", () => {
  const mk = (id, x) => R.parseTask(id, `title: fix: t${id}\narea: a${id}\nmin: 20\n---\n${x}\nDone when: x`);
  const a = mk("1", "one"), b = mk("2", "two"), c = mk("3", "three");
  expect(R.gone([a, b, c], [a, b, c]).length).toBe(0);
  expect(R.gone([a, b, c], [a, c]).map((t) => t.id)).toEqual(["2"]); // dropped
  expect(R.gone([a, b, c], [a, mk("2", "two, changed"), c]).map((t) => t.id)).toEqual(["2"]); // text changed
});

test("runner: all tries of a task together stop at 3 times its min", () => {
  const t = R.parseTask("1", "title: fix: t\narea: a\nmin: 25\n---\nDone when: x");
  expect(R.limitMs(t)).toBe(75 * 60000);
  expect(R.budget({}, t)).toBe(75 * 60000);
  expect(R.budget({ spent: 50 * 60000 }, t)).toBe(25 * 60000); // a resume gets only what the first try left
  expect(R.budget({ spent: 80 * 60000 }, t)).toBeLessThan(0);
});

test("runner: status says why a task that could start waits for a runner update, never a time", () => {
  const t = R.parseTask("280", "title: fix: t280\narea: a\nmin: 20\n---\nDone when: x"), now = Date.parse("2026-12-27T15:00:00Z"), feed = { at: now, st: { ver: "v1" } };
  const s = R.status({ tasks: [t], paused: "", seen: 0, now, feed, moved: now, log: [{ t: now - 1000, k: "pc", id: "pc", busy: false, upd: "276" }] });
  expect(s).toContain("280 t280: waits for 276 to end, then the runner updates");
  expect(s).not.toContain("starts ~");
});

// task 310: the dg chat offered to give follow-ups the live cards' facts, which task 242 already did (2026-12-27)
// made-up lists, not the live FEATURES.md: a title used here as "new" stopped its own feature's release once it was built (task 307)
const HAVE = `# FEATURES.md
## Top box and answer cards
### 7. The top box (one box, always on top)
- Does: one box above the results: the checked AI answer, a card, or nothing. A facts box (text card, picture card, glance card) ends in "Ask a follow-up": the question and its answer, from the card's facts plus the top results, land under the facts.
### 8. The AI answer
- Does: streams an answer written from the results by the PC's model, checked sentence by sentence.
`;
const KEYS = "| v206 | Keyboard shortcuts (degoog's \"/\" to focus search and every other built-in/plugin binding) and the Settings > Shortcuts tab | Alex 2026-12-07: no keyboard shortcuts in degoog | delete the \"shortcuts off\" try block |\n";
const CUT = `| Cut in | What it did | Why | Restore from |\n|---|---|---|---|\n${KEYS}`;
const task = (title, x = "") => R.parseTask("t", `title: ${title}\narea: a\nmin: 5\n${x}\n---\nDone when: it shows.\n`);
test("runner: task 310: an add task degoog has or has cut is refused with its entries, and goes in with a fits line", () => {
  const rep = R.fitRefusal(task("add: follow-ups get the live card's facts"), HAVE, CUT);
  expect(rep).toContain("feature 7 (The top box (one box, always on top)): A facts box"); expect(rep).toContain('"fits: feature 7: ');
  expect(rep.split("\n").filter((l) => /^  (?:feature|cut) /.test(l)).length).toBeLessThanOrEqual(3);
  expect(R.fitRefusal(task("add: follow-ups get the live card's facts", "fits: feature 7: the card's facts as of now, not as of the search"), HAVE, CUT)).toBe("");
  expect(R.fitRefusal(task("add: follow-ups get the live card's facts", "fits: the card's facts as of now, not as of the search"), HAVE, CUT)).not.toBe(""); // names no entry
  expect(R.fitRefusal(task("add: follow-ups get the live card's facts", "fits: feature 7"), HAVE, CUT)).not.toBe(""); // says nothing new
  const cut = R.fitRefusal(task("add: keyboard shortcuts to focus the search"), HAVE, CUT);
  expect(cut).toContain("cut v206: Keyboard shortcuts"); expect(cut).toContain('"fits: cut v206: Alex brought it back');
  expect(R.fitRefusal(task("add: keyboard shortcuts to focus the search", "fits: cut v206: shortcuts are useful again"), HAVE, CUT)).not.toBe(""); // not his decision
  expect(R.fitRefusal(task("add: keyboard shortcuts to focus the search", "fits: cut v206: Alex brought it back, 2026-12-28: \"I want / again\""), HAVE, CUT)).toBe("");
  for (const t of ["add: a dark mode switch in Settings", "add: AI follow-ups search the web when they need to"]) expect(R.fitRefusal(task(t), HAVE, CUT)).toBe("");
  for (const k of ["fix", "tidy", "find", "run", "talk"]) expect(R.fitRefusal(task(`${k}: follow-ups get the live card's facts`), HAVE, CUT)).toBe("");
});
test("runner: task 310: add reads FEATURES.md from the repo and refuses a repeat", async () => {
  const put = (x) => fs.writeFileSync(`${T}/f310.md`, `title: add: follow-ups get the live card's facts\narea: f310\nmin: 5\n${x}\n---\nACT work\nDone when: it shows.\n`);
  put(""); const r = await cmd(["add", `${T}/f310.md`]); expect(r.code).not.toBe(0); expect(r.t).toContain("feature 7 (The top box (one box, always on top)): A facts box");
  put("fits: feature 7: the card's facts as of the question, not as of the search\n"); expect((await cmd(["add", `${T}/f310.md`])).t).toBe("added");
  fs.writeFileSync(`${T}/n310.md`, "title: add: a kazoo tuner for left-handed plumbers\narea: n310\nmin: 5\n---\nDone when: it shows.\n"); expect((await cmd(["add", `${T}/n310.md`])).t).toBe("added");
  await cmd(["drop", "f310", "n310"]);
});
test("runner: an add task on the page needs a Done when that says what the box shows and why; the brief asks for the cut-down check", () => {
  const mk = (done, area = "answers") => R.parseTask("x1", `title: add: a box\narea: ${area}\nmin: 20\n---\nText.\nDone when: ${done}`);
  expect(R.pageLint(mk("it is right"))).toContain("what the box shows");
  expect(R.pageLint(mk("it shows the time, because that is what he asked for"))).toBe("");
  expect(R.pageLint(mk("it is right", "gpu"))).toBe("");
  expect(R.pageLint(R.parseTask("x2", "title: fix: a\narea: answers\nmin: 5\n---\nDone when: ok"))).toBe("");
  expect(R.brief({ id: "x", title: "add: a", kind: "add", text: "Done when: a" })).toContain("never its empty places");
  expect(R.brief({ id: "x", title: "find: a", kind: "find", text: "Done when: a" })).not.toContain("empty places");
});

// task push-retry: the runner of 2027-01-01 stopped at 2:50 AM over "Invalid username or token" and nothing tried again for 8 hours.
// Every stop over an error now sets its own next try (1, 2, 4... min, at most 30, until it goes through); only his pause ends it.
test("push-retry: the spacing doubles to 30 min; only a pause with nothing running or unsent ends without a next try", () => {
  expect([0, 1, 2, 3, 4, 5, 6, 20].map((n) => R.retryGap(n) / 60000)).toEqual([1, 2, 4, 8, 16, 30, 30, 30]);
  expect([R.comesBack("", 0, 0), R.comesBack("why", 0, 0), R.comesBack("why", 1, 0), R.comesBack("why", 0, 1)]).toEqual([true, false, true, true]);
});
test("push-retry: pushes refused 12 times (two full rounds) and the runner comes back by itself, sends what finished once, starts the next task", async () => {
  reset(); const hook = `${T}/remote.git/hooks/pre-receive`, cnt = `${T}/refuse`;
  fs.writeFileSync(hook, `#!/bin/sh
n=$(cat ${cnt} 2>/dev/null || echo 0)
if [ "$n" -gt 0 ] && grep -q refs/heads/queue; then echo $((n-1)) > ${cnt}; echo "remote: Invalid username or token. Password authentication is not supported for Git operations." >&2; exit 1; fi
`, { mode: 0o755 });
  const one = (id) => { fs.writeFileSync(`${T}/${id}.md`, `title: run: ${id}
area: ${id}
min: 15
---
\`\`\`sh
echo ${id} >> ${T}/pr-ran; echo ${id}-ok
\`\`\`
Done when: a number
`); return cmd(["add", `${T}/${id}.md`]); };
  fs.rmSync(`${T}/pr-ran`, { force: true }); await one("pr1"); await one("pr2");
  const rlen = fs.existsSync(`${T}/home/runner.log`) ? fs.statSync(`${T}/home/runner.log`).size : 0;
  fs.writeFileSync(cnt, "12"); // with no outside wake: nobody runs `wake`, the PC's job is never started again
  const p = spawn(process.execPath, [RUN, "run"], { env: env({ CTR_SLOTS: "1", CTR_RETRY_MS: "50" }), stdio: "ignore" }), stop = setTimeout(() => p.kill(), 90000);
  await new Promise((r) => p.on("close", r)); clearTimeout(stop);
  expect(ends("pr1")[0]?.out).toBe("done"); expect(ends("pr2")[0]?.out).toBe("done");
  expect(ends("pr1").length).toBe(1); expect(fs.readFileSync(`${T}/pr-ran`, "utf8").trim().split("\n").sort()).toEqual(["pr1", "pr2"]); // done once each, never again
  const rl = fs.readFileSync(`${T}/home/runner.log`, "utf8").slice(rlen).split("\n");
  expect(rl.filter((l) => / stopped: /.test(l)).length).toBe(1); // one line per stop, not per try
  expect(rl.some((l) => / back after \d+ tries/.test(l))).toBe(true);
  fs.rmSync(hook);
}, 120000);
test("push-retry: a finished task's end row refused at the end stays and is sent when the queue takes pushes again", async () => {
  reset(); const hook = `${T}/remote.git/hooks/pre-receive`, cnt = `${T}/refuse`;
  fs.writeFileSync(hook, `#!/bin/sh
n=$(cat ${cnt} 2>/dev/null || echo 0)
if [ "$n" -gt 0 ] && grep -q refs/heads/queue; then echo $((n-1)) > ${cnt}; echo "remote: Invalid username or token." >&2; exit 1; fi
`, { mode: 0o755 });
  fs.writeFileSync(`${T}/pr3.md`, `title: run: pr3
area: pr3
min: 15
---
\`\`\`sh
echo 7 > ${cnt}; echo pr3-ok
\`\`\`
Done when: a number
`);
  expect((await cmd(["add", `${T}/pr3.md`])).code).toBe(0); fs.writeFileSync(cnt, "0");
  const p = spawn(process.execPath, [RUN, "run"], { env: env({ CTR_SLOTS: "1", CTR_RETRY_MS: "50" }), stdio: "ignore" }), stop = setTimeout(() => p.kill(), 90000);
  await new Promise((r) => p.on("close", r)); clearTimeout(stop);
  expect(ends("pr3").length).toBe(1); expect(ends("pr3")[0].out).toBe("done");
  fs.rmSync(hook);
}, 120000);
test("push-retry: any other stop (the queue unreachable: no internet, an unknown error) comes back by itself too", async () => {
  reset(); fs.writeFileSync(`${T}/pr4.md`, `title: run: pr4
area: pr4
min: 15
---
\`\`\`sh
sleep 1; echo pr4-ok
\`\`\`
Done when: a number
`);
  expect((await cmd(["add", `${T}/pr4.md`])).code).toBe(0);
  const gone = `${T}/remote-away.git`;
  const p = spawn(process.execPath, [RUN, "run"], { env: env({ CTR_SLOTS: "1", CTR_RETRY_MS: "50" }), stdio: "ignore" }), stop = setTimeout(() => p.kill(), 90000);
  await Bun.sleep(400); fs.renameSync(`${T}/remote.git`, gone); await Bun.sleep(2500); fs.renameSync(gone, `${T}/remote.git`);
  await new Promise((r) => p.on("close", r)); clearTimeout(stop);
  expect(ends("pr4")[0]?.out).toBe("done");
  expect(fs.readFileSync(`${T}/home/runner.log`, "utf8")).toMatch(/ stopped: .*trying again at/);
}, 120000);
