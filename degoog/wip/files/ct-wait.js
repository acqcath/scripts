// Runs inside the degoog container (docker exec ... bun /tmp/ct-wait.js), started by the PC's watcher, and sleeps
// until there's something to do; then prints one JSON line and exits. Nothing is checked on a timer:
//   {"kind":"reports","rev":"..."} a ⚑ was saved (pc.json rev changed from the one the watcher last handled)
//   {"kind":"update","id":"..."}   a release or new tasks: branch main or wake moved on GitHub (asked once a minute, two lines of text), or
//                                  the release check's ntfy ping (faster, but ntfy refuses messages over its daily limit)
//   {"kind":"timer"}               the job asked to run again at a time (a failed install, the AI still building)
//   {"kind":"idle"}                mode due (an install waits): degoog has been unused for 10 min (pc.json last)
// Every event carries idle: true = unused for 10 min, so an install may restart degoog now. An install makes search unavailable for ~13 s;
// with 15 s of quiet as the rule Alex kept running into it between two searches (2026-12-23). Tasks and ⚑ never wait for it.
//   {"kind":"signin","id","code"}  the control chat sent "signin <code>" (or a bare "signin": a fresh sign-in URL) on
//                                  the topic (NEXT task 10)
// modes: start = report an update at once (the watcher just began), wait, due
// args: plugin dir, ntfy topic, ntfy since (last ping id or ""), handled rev, ms until the job's timer (0 = none), mode
import fs from "node:fs";
import net from "node:net";
// ("-" = empty: Windows drops empty arguments)
const [dir, topic, since0, handled, timerMs, mode] = process.argv.slice(2).map((x) => (x === "-" ? "" : x));
const IDLE = +process.env.CT_IDLE || 10 * 60000;
let pending = null, timerDue = false, since = since0 || "", done = false;
const pc = () => { try { return JSON.parse(fs.readFileSync(`${dir}/pc.json`, "utf8")) || {}; } catch { return {}; } };
const left = () => (pc().last || 0) + IDLE - Date.now();
const out = (o) => { if (done) return; done = true; process.stdout.write(JSON.stringify({ ...o, idle: left() <= 0 }) + "\n"); process.exit(0); };
let idleT = null;
const check = () => {
  const p = pc();
  if (p.rev && p.rev !== handled) return out({ kind: "reports", rev: p.rev });
  if (pending !== null) return out({ kind: "update", id: pending });
  if (timerDue) return out({ kind: "timer" });
  if (mode === "due") {
    if (left() <= 0) return out({ kind: "idle" });
    clearTimeout(idleT); idleT = setTimeout(check, left() + 50); // a newer search moves pc.json's last: check() re-arms
  }
};
try { fs.watch(dir, (e, f) => { if (f === "pc.json") check(); }); } catch {}
// The server also pushes each change down a socket in /tmp (a file change alone may not wake fs.watch on every kind
// of Docker volume); a dropped socket (degoog restarting) is opened again
const sock = () => {
  if (done) return;
  const c = net.createConnection(process.env.CT_SOCK || "/tmp/ct-pc.sock");
  c.on("data", () => check());
  c.on("error", () => {});
  c.on("close", () => { if (!done) setTimeout(sock, 5000); });
};
sock();
if (+timerMs > 0) setTimeout(() => { timerDue = true; check(); }, Math.min(+timerMs, 2147483000));
// What GitHub has now: main (releases) and wake (the dg chat's knock). Two lines through git's own protocol: no sign-in, no daily limit, no
// ping that can get lost. What was last seen is kept in the plugin folder, so a change made while the PC was off counts too.
const refsF = `${dir}/refs.json`;
const refs = async () => {
  const pk = (s) => (s.length + 4).toString(16).padStart(4, "0") + s;
  const r = await fetch(process.env.CT_REFS || "https://github.com/acqcath/scripts.git/git-upload-pack", { method: "POST", signal: AbortSignal.timeout(20000),
    headers: { "content-type": "application/x-git-upload-pack-request", accept: "application/x-git-upload-pack-result", "git-protocol": "version=2" },
    body: `${pk("command=ls-refs\n")}0001${pk("ref-prefix refs/heads/main\n")}${pk("ref-prefix refs/heads/wake\n")}0000` });
  const now = r.ok ? ((await r.text()).match(/[0-9a-f]{40} refs\/heads\/(?:main|wake)(?=\n)/g) || []).sort().join("\n") : "";
  if (!/ refs\/heads\/main$/m.test(now)) return false;
  let old = ""; try { old = fs.readFileSync(refsF, "utf8"); } catch {}
  if (now !== old) fs.writeFileSync(refsF, now);
  return now !== old;
};
const look = async () => {
  try { if (await refs()) { pending = since; check(); } } catch {}
  if (!done) setTimeout(look, +process.env.CT_LOOK || 60000);
};
if (mode === "start") { try { await refs(); } catch {} pending = since; }
check(); if (!done) look();
// The push ping: one long-lived connection to ntfy.sh (it sends a keepalive every ~45 s); a dropped connection is
// opened again with since = the last message seen, so a ping sent meanwhile isn't lost
const listen = async () => {
  for (let wait = 1000; !done; wait = Math.min(wait * 2, 60000)) {
    try {
      // a connection that went silent (the PC slept, the network changed) is dropped after 2 min without even
      // ntfy's keepalive (every ~45 s) and opened again
      const ab = new AbortController();
      let dog = setTimeout(() => ab.abort(), 120000);
      const r = await fetch(`${process.env.CT_NTFY || "https://ntfy.sh"}/${topic}/json${since ? `?since=${encodeURIComponent(since)}` : ""}`, { signal: ab.signal });
      if (!r.ok || !r.body) throw new Error(String(r.status));
      wait = 1000;
      const dec = new TextDecoder(); let buf = "";
      for await (const ch of r.body) {
        clearTimeout(dog); dog = setTimeout(() => ab.abort(), 120000);
        buf += dec.decode(ch, { stream: true });
        let n;
        while ((n = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, n); buf = buf.slice(n + 1);
          let m; try { m = JSON.parse(line); } catch { continue; }
          if (m && m.event === "message" && m.id) {
            since = m.id;
            const sg = /^signin(?:\s+(\S+))?\s*$/.exec(String(m.message || "").trim());
            if (sg) { out({ kind: "signin", id: m.id, code: sg[1] || "" }); continue; }
            try { await refs(); } catch {} // seen now, so the next look doesn't report the same release again
            pending = m.id; check();
          }
        }
      }
    } catch {}
    if (!done) await new Promise((res) => setTimeout(res, wait));
  }
};
if (topic) listen();
