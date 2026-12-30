// Task 343: does a picture check (run.cjs) have anything new to draw? Alex, 2026-12-30: "do we need to be so extensive in
// the checks"; v574 (OpenCode, no page change) waited 200 s on pictures that could not have changed.
//   node test/headless/changed.cjs <base>      (with the check's own CT_* settings in the environment)
// It asks run.cjs itself what it reads (CT_DEPS: the built page script, the styles, the fixtures, its own code and every
// module it loads), adds check.sh (the check's searches and settings live there), and compares each of those files with
// <base> (main). No hand-kept list of names: a new file run.cjs starts to read is in the list by itself.
// Exit 0 = it runs (prints which files differ); 3 = nothing it draws from differs (prints why it is skipped);
// anything else = unsure, and check.sh runs it.
// Same = same text after line endings and the version stamp (build.py writes the version into ct-page.js; it is not drawn).
// A file git ignores (Alex's private rec/) is the same machine's on both sides, so it never decides.
const fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("child_process");
const W = path.join(__dirname, "..", ".."), base = process.argv[2];
const git = (...a) => spawnSync("git", a, { cwd: W, encoding: "buffer", maxBuffer: 1 << 28 });
const fail = (why) => { console.log(`unsure (${why}): it runs`); process.exit(2); };
if (!base) fail("no base given");
if (git("rev-parse", "-q", "--verify", `${base}^{commit}`).status) fail(`${base} is not here`);
const top = String(git("rev-parse", "--show-toplevel").stdout).trim();
if (!top) fail("not in a git copy");
const tmp = path.join(os.tmpdir(), `ct-deps-${process.pid}-${Date.now()}.json`);
const r = spawnSync(process.execPath, [path.join(__dirname, "run.cjs")], { cwd: W, env: { ...process.env, CT_DEPS: tmp }, encoding: "utf8", timeout: 60000 });
let deps; try { deps = JSON.parse(fs.readFileSync(tmp, "utf8")); fs.rmSync(tmp, { force: true }); } catch { fail(`run.cjs did not list what it reads: ${String(r.stderr || r.error || "").trim().slice(0, 200)}`); }
deps.push(path.join(W, "check.sh"));
const norm = (b) => String(b).replace(/\r\n/g, "\n").replace(/^\/\/ clean-titles v[\w.-]+$/m, "").replace(/^const CT_VER = "[^"\n]*";$/m, "");
const changed = [], same = [];
for (const f of [...new Set(deps.map((d) => path.resolve(d)))]) {
  const rel = path.relative(path.resolve(top), f).split(path.sep).join("/");
  if (rel.startsWith("..") || path.isAbsolute(rel)) continue; // outside the repo (playwright, node itself)
  if (git("check-ignore", "-q", "--no-index", rel).status === 0) continue;
  const old = git("show", `${base}:${rel}`);
  if (old.status) { changed.push(`${rel} (not on ${base})`); continue; }
  if (!fs.existsSync(f)) { changed.push(`${rel} (gone)`); continue; }
  (norm(fs.readFileSync(f)) === norm(old.stdout) ? same : changed).push(rel);
}
if (!same.length && !changed.length) fail("it reads no file of the repo");
const short = (l) => l.map((x) => x.replace(/^degoog\/wip\//, "")).join(", ");
if (changed.length) { console.log(`runs: ${short(changed)} differ${changed.length > 1 ? "" : "s"} from ${base}`); process.exit(0); }
console.log(`skipped: the ${same.length} files it draws from (${short(same)}) are the same as on ${base}`);
process.exit(3);
