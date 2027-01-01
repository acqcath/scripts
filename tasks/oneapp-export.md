title: run: turn Alex's chat export into private training sets on this PC
area: training
min: 8
---
Alex (2027-01-01): his AI is trained from his Claude export. This reads the export in Downloads and writes four files to %LOCALAPPDATA%\clean-titles\oneapp-train: his asks, his corrections on tone and format, passages that may be his own writing (unchecked), and 12 real write-up asks kept back as the test. Claude's replies are only used to spot pasted text and are never saved or trained on: the answers to learn from are written by the 35B under the write-up rules and picked by code. Only counts are printed (this queue is public); the script ends with 0 even when it stops, so no repair chat ever opens his files. Same text, newer export: change this line to run it again (run 1).
Done when: the counts are in the result and the four files are on the PC, or the result says why not.
```sh
set -u
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
b=$(command -v bun || echo "$USERPROFILE/.bun/bin/bun.exe")
cat > "$d/prep.js" <<'PREPJS'
// Private: reads the export in Downloads, writes only to this PC, prints only counts (this output is public). Never fails with
// an error text: a failure would hand the files to a repair chat.
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { spawnSync } from "node:child_process";
const E = process.env, WIN = process.platform === "win32", DL = E.PREP_IN || path.join(E.USERPROFILE || os.homedir(), "Downloads");
const OUT = E.PREP_OUT || path.join(E.LOCALAPPDATA || os.tmpdir(), "clean-titles", "oneapp-train"), TMP = path.join(OUT, "tmp");
const say = (s) => console.log(s), stop = (s) => { fs.rmSync(TMP, { recursive: true, force: true }); say(s); process.exit(0); };
const TAR = WIN ? path.join(E.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "bsdtar";
const WANT = /(^|[\\/])conversations?[^\\/]*\.jsonl?$|(^|[\\/])conversations[\\/].*\.jsonl?$/i;
let step = "looking in Downloads";
try {
  fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true });
  const ents = fs.readdirSync(DL, { withFileTypes: true }), at = (n) => fs.statSync(path.join(DL, n)).mtimeMs, files = [];
  const partial = ents.some((e) => /\.(part|crdownload|download)$/i.test(e.name));
  const zips = ents.filter((e) => e.isFile() && /\.zip$/i.test(e.name)).map((e) => e.name).sort((a, b) => at(b) - at(a)).slice(0, 60);
  let used = 0;
  for (const z of zips) {
    const l = spawnSync(TAR, ["-tf", path.join(DL, z)], { encoding: "utf8", maxBuffer: 1 << 28, windowsHide: true }), hit = String(l.stdout || "").split(/\r?\n/).filter((n) => WANT.test(n));
    if (l.error) stop("STOPPED: Windows' own unzip tool did not start. Nothing was made.");
    if (!hit.length) continue;
    const d = path.join(TMP, String(used++)); fs.mkdirSync(d); step = "unpacking";
    if (spawnSync(TAR, ["-xf", path.join(DL, z), "-C", d, ...hit], { windowsHide: true }).status !== 0) { say("one export zip would not unpack (cut-off download?)"); continue; }
    for (const h of hit) files.push(path.join(d, h));
  }
  if (!files.length) for (const e of ents) { // already unpacked
    const p = path.join(DL, e.name);
    if (e.isFile() && WANT.test(e.name)) files.push(p);
    else if (e.isDirectory()) for (const s of ["conversations.json", "conversations.jsonl"]) if (fs.existsSync(path.join(p, s))) files.push(path.join(p, s));
  }
  if (!files.length) stop(`NO EXPORT: ${zips.length} zips in Downloads, none holds conversations${partial ? "; a download is still running" : ""}. Nothing was made.`);
  step = "reading the conversations";
  const convs = new Map(); let unread = 0;
  for (const f of files) {
    const raw = fs.readFileSync(f, "utf8"); let a;
    try { const j = JSON.parse(raw); a = Array.isArray(j) ? j : j.conversations || [j]; } catch { a = raw.split("\n").filter((l) => l.trim()).flatMap((l) => { try { return [JSON.parse(l)]; } catch { unread++; return []; } }); }
    for (const c of a) if (c && Array.isArray(c.chat_messages)) { const o = convs.get(c.uuid); if (!o || c.chat_messages.length > o.chat_messages.length) convs.set(c.uuid, c); }
  }
  if (!convs.size) stop("EXPORT FOUND, BUT UNREADABLE: cut off, or its layout is new (no chat list inside). Nothing was made.");
  step = "sorting his messages";
  const textOf = (m) => { const t = Array.isArray(m.content) ? m.content.filter((b) => b?.type === "text").map((b) => b.text || "").join("\n") : ""; return (t || m.text || "").replace(/\r\n/g, "\n").trim(); };
  const words = (s) => s.split(/\s+/).filter(Boolean).length, norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const SECRET = /-----BEGIN [A-Z ]*PRIVATE KEY|\b(?:sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|tskey-[\w-]{10,}|AKIA[A-Z0-9]{16}|eyJ[\w-]{10,}\.[\w-]{10,}\.)|\b(?:pass(?:word|wd|code)|secret|token|api[ _-]?key|recovery (?:key|code))s?["']?\s*(?:is|=|:)\s*["']?\S{6,}|\b\d{3}-\d{2}-\d{4}\b|\b(?:\d[ -]?){13,19}\b/i;
  const mask = (s) => s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]").replace(/(?<![\w.])\+?1?[ .-]?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?!\w)/g, "[phone]");
  const NOUN = "(?:write[- ]?up|essay|report|paper|reflection|paragraph|critique|summary|abstract|discussion post|cover letter|assignment|response|proposal|statement|lab)";
  const WRITE = new RegExp(`\\b(?:write|draft|rewrite|revise|finish|expand|edit|make|do|help)\\b[^.\\n]{0,80}\\b${NOUN}s?\\b|\\b${NOUN}\\b[^.\\n]{0,60}\\b(?:\\d+ (?:words|pages)|rubric|due|prompt)\\b`, "i");
  const CODE = /```|\b(?:script|powershell|bash|css|javascript|python|docker|regex|repo|function|ahk|autohotkey|error:)\b/i, LEARN = /\b(?:explain|how (?:does|do|is|are)|why (?:does|do|is|are)|what(?:'s| is| are)|quiz|flashcards?|study)\b/i, PICK = /\b(?:best|better|worth|recommend|compare|vs\.?|which|should i)\b/i;
  const FIX = /\b(?:too long|shorter|too short|more concise|less formal|more formal|sounds? (?:like )?(?:ai|weird|off|robotic)|don'?t use|no (?:bullets?|bold|em dash(?:es)?|headers?)|tone|format|wording|reword|simpler|plain(?:er)?|rewrite (?:it|this|that))\b/i;
  const asks = [], fixes = [], drafts = [], seen = new Set(), n = { msgs: 0, secret: 0, dup: 0, empty: 0 }; let from = "9", to = "0";
  for (const c of convs.values()) { let last = null, k = 0;
    for (const m of c.chat_messages) { if (m.sender !== "human") continue; n.msgs++;
      let t = textOf(m); if (!t) { n.empty++; continue; } if (SECRET.test(t)) { n.secret++; continue; }
      t = mask(t); const date = String(m.created_at || c.created_at || "").slice(0, 10), w = words(t); if (date) { if (date < from) from = date; if (date > to) to = date; }
      if (last && w <= 120 && FIX.test(t)) { fixes.push({ conv: c.uuid, date, ask: last, said: t }); }
      const key = norm(t); if (seen.has(key)) { n.dup++; continue; } seen.add(key);
      const head = t.slice(0, 1500), kind = WRITE.test(head) ? "writeup" : CODE.test(t) ? "code" : LEARN.test(head) ? "learn" : PICK.test(head) ? "pick" : "other";
      // stands alone = makes sense without the chat before it: the opening message, or a full one
      const row = { conv: c.uuid, date, kind, alone: k++ === 0 || w >= 25, files: !!(m.attachments?.length || m.files?.length), words: w, text: t };
      asks.push(row); last = t.slice(0, 2000);
      for (const p of t.split(/\n{2,}/)) if (words(p) >= 60 && !/```|[{};]\s*$|https?:\/\/\S+.*https?:/m.test(p)) drafts.push({ conv: c.uuid, date, text: p.trim() });
    } }
  // his own writing = long passages he sent that no reply of Claude's had said first (8 words in a row, more than 1 in 10)
  step = "separating his writing from pasted replies";
  const sh = (s) => { const a = norm(s).split(" "), o = []; for (let i = 0; i + 8 <= a.length; i++) o.push(Bun.hash(a.slice(i, i + 8).join(" "))); return o; };
  const mine = new Set(), ai = new Set(); for (const d of drafts) { d.s = sh(d.text); for (const h of d.s) mine.add(h); }
  let replies = 0; for (const c of convs.values()) for (const m of c.chat_messages) if (m.sender !== "human") { replies++; for (const h of sh(textOf(m))) if (mine.has(h)) ai.add(h); }
  const own = drafts.filter((d) => d.s.length && d.s.filter((h) => ai.has(h)).length / d.s.length <= 0.1).map(({ s, ...d }) => d);
  // 12 real write-up asks are kept back as the test, with their whole chats: never trained on
  const good = asks.filter((a) => a.kind === "writeup" && a.alone && !a.files && a.words >= 15), order = (a) => Number(Bun.hash(a.conv + a.text) % 1000003n), test = [], held = new Set();
  const room = Math.min(12, Math.floor(good.length / 4));
  for (const a of [...good].sort((x, y) => order(x) - order(y))) { if (test.length >= room) break; if (!held.has(a.conv)) { held.add(a.conv); test.push(a); } }
  const free = (a) => a.filter((x) => !held.has(x.conv)), sets = { "asks.jsonl": free(asks), "test.jsonl": test, "corrections.jsonl": free(fixes), "own-writing-unchecked.jsonl": free(own) };
  step = "saving"; for (const [f, a] of Object.entries(sets)) { const p = path.join(OUT, f); fs.writeFileSync(`${p}.new`, a.map((x) => JSON.stringify(x)).join("\n") + (a.length ? "\n" : "")); fs.renameSync(`${p}.new`, p); }
  const by = (k) => sets["asks.jsonl"].filter((a) => a.kind === k).length, use = free(good).length;
  say(`export: ${convs.size} chats, ${n.msgs} of his messages, ${replies} replies (counted, not saved), ${from} to ${to}${unread ? `, ${unread} unreadable lines` : ""}`);
  say(`left out: ${n.secret} that looked like they hold a secret, ${n.dup} repeats, ${n.empty} empty`);
  say(`asks by kind: write-ups ${by("writeup")}, code ${by("code")}, explanations ${by("learn")}, picks ${by("pick")}, other ${by("other")}`);
  say(`corrections on tone or format: ${sets["corrections.jsonl"].length}; passages maybe his own: ${sets["own-writing-unchecked.jsonl"].length}`);
  stop(`READY: ${use} usable write-up asks to train on, ${test.length} real ones kept back as the test`);
} catch (e) { stop(`STOPPED while ${step} (${e?.name || "error"}${e?.code ? ` ${e.code}` : ""}). Nothing of his is in this message.`); }
PREPJS
"$b" "$(cygpath -m "$d/prep.js" 2>/dev/null || echo "$d/prep.js")" 2>/dev/null || echo "STOPPED: the script did not start."
exit 0
```
