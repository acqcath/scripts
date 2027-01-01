title: run: the 35B's quick mode: which word-picking settings get more right, and what holds Windows' memory
area: chatapp
min: 14
after: oneapp-pc
---
Part of the one app (branch system/one-app, PR 1430). "Qwen" (thinking off) runs on the server's own defaults, which are the thinking ones; the maker publishes others for thinking off (temperature 0.7, top_p 0.8, top_k 20, presence_penalty 1.5). Made-up questions with known answers, one at a time, nothing stopped or changed. Also: what Windows' memory is promised to (this setup's programs by name, all others as one number), and how long 20,000 letters of tool descriptions delay the first words, the first time and after.
```sh
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
W="$(cygpath -u "$LOCALAPPDATA")/clean-titles"; BUN=$(command -v bun || echo "$(cygpath -u "$USERPROFILE")/.bun/bin/bun.exe"); T=$(mktemp -d)
cat > "$T/m.ps1" <<'PS'
$o = Get-CimInstance Win32_OperatingSystem; 'promised {0:n1} of {1:n1} GB, free RAM {2:n1} of {3:n1} GB' -f (($o.TotalVirtualMemorySize - $o.FreeVirtualMemory) / 1MB), ($o.TotalVirtualMemorySize / 1MB), ($o.FreePhysicalMemory / 1MB), ($o.TotalVisibleMemorySize / 1MB)
$ours = 'basalt', 'vmmem', 'vmmemWSL', 'python', 'pythonw', 'bun', 'podman', 'gvproxy', 'claude', 'OpenWhispr', 'llama-server', 'node', 'opencode', 'dwm', 'explorer', 'MsMpEng', 'powershell', 'svchost', 'tailscaled'
$g = Get-Process | Group-Object { if ($ours -contains $_.ProcessName) { $_.ProcessName } else { 'everything else' } } | ForEach-Object { [pscustomobject]@{ n = $_.Name; c = $_.Count; gb = ($_.Group | Measure-Object PagedMemorySize64 -Sum).Sum / 1GB } } | Sort-Object gb -Descending
foreach ($x in $g) { if ($x.gb -ge 0.1) { '{0}: {1:n1} GB in {2}' -f $x.n, $x.gb, $x.c } }
Get-CimInstance Win32_PageFileUsage | ForEach-Object { 'page file {0:n1} GB now, {1:n1} used, {2:n1} most' -f ($_.AllocatedBaseSize / 1024), ($_.CurrentUsage / 1024), ($_.PeakUsage / 1024) }
'page file set by Windows itself: ' + (Get-CimInstance Win32_ComputerSystem).AutomaticManagedPagefile
PS
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$(cygpath -m "$T/m.ps1")" < /dev/null | tr -d '\r'
cat > "$T/q.js" <<'J'
import fs from "node:fs";
const key = fs.readFileSync(process.argv[2], "utf8").trim(), U = "http://127.0.0.1:18095/v1/chat/completions", H = { "content-type": "application/json", authorization: "Bearer " + key };
let s = 20270101; const r = (a, b) => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return a + Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (b - a + 1)); }, pick = (a) => a[r(0, a.length - 1)];
const N = ["Mira", "Tomas", "Ines", "Kofi", "Dalia", "Ruben"], Q = [];
for (let i = 0; i < 8; i++) { const a = r(12, 60), b = r(3, 9), c = r(5, 30), n = pick(N); Q.push([`${n} has ${a} boxes with ${b} jars in each, gives away ${c} jars and then breaks a quarter of a dozen. How many jars are left?`, a * b - c - 3]); }
for (let i = 0; i < 8; i++) { const v = r(4, 9) * 10, t = r(2, 5), w = r(3, 7) * 10; Q.push([`A van drives ${t} hours at ${v} km/h, rests 45 minutes, then drives 90 minutes at ${w} km/h. How many km did it cover in all?`, v * t + 1.5 * w]); }
for (let i = 0; i < 8; i++) { const p = r(4, 18) * 10, d = pick([10, 20, 25, 30]), x = pick([5, 10]); Q.push([`A coat costs $${p}. It is cut by ${d}%, then the cut price goes up by ${x}%. What is the price now, in dollars, to two decimals?`, Number((p * (1 - d / 100) * (1 + x / 100)).toFixed(2))]); }
for (let i = 0; i < 6; i++) { const d = pick(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]), k = r(25, 140), W = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]; Q.push([`If today is ${d}, which weekday is it ${k} days from now?`, W[(W.indexOf(d) + k) % 7]]); }
for (let i = 0; i < 6; i++) { const a = [...Array(6)].map(() => r(1, 40)), k = r(2, 4); Q.push([`What does this print? const a = [${a}]; console.log(a.filter((x) => x % ${k} === 0).reduce((p, x) => p + x, 0) + a.indexOf(Math.max(...a)));`, a.filter((x) => x % k === 0).reduce((p, x) => p + x, 0) + a.indexOf(Math.max(...a))]); }
for (const w of ["strawberry", "bookkeeper", "mississippi", "parallelogram"]) { const c = pick([...new Set(w)]); Q.push([`How many times does the letter "${c}" appear in "${w}"?`, [...w].filter((x) => x === c).length]); }
const ask = async (o, q) => { const r = await fetch(U, { method: "POST", headers: H, body: JSON.stringify({ model: "qwen4", reasoning_effort: "none", max_tokens: 900, messages: [{ role: "user", content: q }], ...o }), signal: AbortSignal.timeout(90000) }); const j = await r.json(); return [j.choices?.[0]?.message?.content || "", j.usage?.completion_tokens || 0]; };
const ok = (t, a) => { const m = [...t.matchAll(/ANSWER:\**\s*\**\s*\$?([^\n*]+)/gi)].at(-1); if (!m) return false; const g = m[1].trim().replace(/,(?=\d{3})/g, ""); return typeof a === "number" ? Math.abs(parseFloat(g) - a) < 0.006 : g.toLowerCase().startsWith(a.toLowerCase()); };
const S = { "as now": {}, "maker's": { temperature: 0.7, top_p: 0.8, top_k: 20, presence_penalty: 1.5 }, "maker's, no penalty": { temperature: 0.7, top_p: 0.8, top_k: 20 }, "cooler": { temperature: 0.3, top_p: 0.8, top_k: 20 } };
const sc = Object.fromEntries(Object.keys(S).map((k) => [k, [0, 0, 0, 0]])), end = Date.now() + 9 * 60000; let rounds = 0;
for (; rounds < 4 && Date.now() < end - 120000; rounds++) for (const [q, a] of Q) { if (Date.now() > end) break; for (const [k, o] of Object.entries(S)) { const t = performance.now(); let x = ["", 0]; try { x = await ask(o, `${q}\nWork it out in a few lines, then end with one line: ANSWER: <the answer>`); } catch {} const c = sc[k]; c[1]++; c[2] += x[1]; c[3] += performance.now() - t; if (ok(x[0], a)) c[0]++; } }
console.log(`${Q.length} questions, rounds ${rounds}`); for (const [k, [g, n, w, ms]] of Object.entries(sc)) console.log(`${k}: ${g} of ${n} right, ${Math.round(w / n)} tokens and ${(ms / n / 1000).toFixed(2)} s each`);
const first = async (sys) => { const t = performance.now(); const r = await fetch(U, { method: "POST", headers: H, body: JSON.stringify({ model: "qwen4", reasoning_effort: "none", max_tokens: 20, stream: true, messages: [{ role: "system", content: sys }, { role: "user", content: "Say hi." }] }) }); const d = new TextDecoder(); for await (const c of r.body) if (/"content":\s*"[^"]/.test(d.decode(c))) return Math.round(performance.now() - t); };
let big = `Tools ${Date.now()}. `; while (big.length < 20000) big += `${pick(["manage", "search", "draw", "open", "write"])}_${r(100, 999)}: ${pick(["creates", "finds", "changes", "reads"])} a ${pick(["page", "file", "chart", "note", "list"])} with ${r(2, 9)} fields, for when ${pick(N)} asks for it. `;
console.log(`first words with 20,000 letters of tools: ${await first(big)} ms the first time, then ${await first(big)} and ${await first(big)} ms; without: ${await first("Be brief.")} ms`);
J
"$BUN" "$(cygpath -m "$T/q.js")" "$(cygpath -m "$W/basalt/key.txt")"; rc=$?; rm -rf "$T"; exit $rc
```
Done when: the right answers per setting, where Windows' memory goes, and the first-words times are in the result.
