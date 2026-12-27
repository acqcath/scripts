title: run: the 35B on Basalt, the fastest way found for this card (no release or merge while it runs)
area: all
min: 120
needs: podman nvidia-smi powershell curl disk>=80
---
Alex, 2026-12-26: "use the optimized and best version of the 35b ... research it and try to figure out the fastest for the 35b, no thinking for the degoog", to use on his iPhone and PC. Task 254 used llama.cpp without its expert cache (41 to 57 tokens a second). Reports for the same card with 32 GB of memory: llama.cpp about 80, Basalt 240 to 300. Basalt (github.com/jesdga95/basalt, MIT) runs on Windows itself, so the Linux memory limit is not touched. Newer versions have open Windows reports on 16 GB cards (its issues 4175, 2477), so v0.11.0 and v0.7.3 are both timed, with both of its word-ahead helpers (dflash2, mtp), and the smaller STQ 3-bit pack its docs list for 16 GB cards (all of it on the card, far less normal memory, slightly less accurate). Alex approved the downloads (about 63 GB) and this run in the dg chat, 2026-12-26. First try (5:39 PM): every download failed, the Windows curl was given a /c/... path; it gets C:/... now. It listens on this PC only and is stopped at the end; every download is checked against its published sha256. The files stay in clean-titles\basalt for the next step.
```sh
TRY=${CT_TRY:-0}
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
W="$(cygpath -u "$LOCALAPPDATA")/clean-titles/basalt"; mkdir -p "$W/models"; WM=$(cygpath -m "$W"); PORT=18095
BUN=$(command -v bun || echo "$(cygpath -u "$USERPROFILE")/.bun/bin/bun.exe")
cat > "$W/pc.ps1" <<'PS'
param([string]$do)
if ($do -eq 'mem') { $o = Get-CimInstance Win32_OperatingSystem; 'Windows memory: {0:n1} GB in all, {1:n1} free; commit left {2:n1} GB' -f ($o.TotalVisibleMemorySize / 1MB), ($o.FreePhysicalMemory / 1MB), ($o.FreeVirtualMemory / 1MB); exit }
Add-Type -Namespace C -Name Q -MemberDefinition '[StructLayout(LayoutKind.Sequential)] public struct L { public uint s; public uint t; } [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref L l); [DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int s); [DllImport("kernel32.dll")] public static extern uint GetTickCount();'
$l = New-Object C.Q+L; $l.s = 8; [void][C.Q]::GetLastInputInfo([ref]$l); $s = 0; [void][C.Q]::SHQueryUserNotificationState([ref]$s)
if ($s -in 2, 3, 4) { exit 2 }; if (([int64][C.Q]::GetTickCount() - [int64]$l.t) -lt 600000) { exit 1 }; exit 0
PS
ps1() { powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$WM/pc.ps1" "$1" < /dev/null; }
mem() { ps1 mem | tr -d '\r'; }
gpu() { nvidia-smi --query-gpu=memory.used,memory.free,utilization.gpu --format=csv,noheader | tr -d '\r'; }
cat > "$W/get.js" <<'J'
const [what, tag] = process.argv.slice(2);
const [repo, file] = what === 'pack' ? tag.split(':') : [];
const j = await (await fetch(what === 'pack' ? `https://huggingface.co/api/models/${repo}/tree/main` : `https://api.github.com/repos/jesdga95/basalt/releases/tags/${tag}`, { headers: { 'user-agent': 'degoog model test' } })).json();
if (what === 'pack') { const f = j.find((x) => x.path === file); console.log(`https://huggingface.co/${repo}/resolve/main/${f.path} ${f.lfs.oid} ${f.size}`); }
else { const f = j.assets.find((x) => /windows-x64\.zip$/.test(x.name)); console.log(`${f.browser_download_url} ${String(f.digest || '').replace('sha256:', '')} ${f.size}`); }
J
cat > "$W/ask.js" <<'J'
const [port, mode, max, q] = process.argv.slice(2);
let text = q;
if (q.startsWith('READ ')) {
  const [, page, ask] = q.match(/^READ (\S+) (.*)$/);
  const w = await (await fetch('https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&format=json&titles=' + page, { headers: { 'user-agent': 'degoog model test' }, signal: AbortSignal.timeout(30000) })).json();
  text = 'Answer from these notes only.\n\n' + Object.values(w.query.pages)[0].extract.slice(0, 7000) + '\n\nQuestion: ' + ask;
}
const think = mode === 'think', t0 = performance.now();
const r = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'qwen4', messages: [{ role: 'user', content: text }], max_tokens: Number(max) + (think ? 4000 : 0), stream: true, stream_options: { include_usage: true }, enable_thinking: think, ...(think ? { temperature: 1, top_p: 0.95 } : { temperature: 0.7, top_p: 0.8 }), top_k: 20 }), signal: AbortSignal.timeout(180000) });
if (!r.ok) { console.log('http', r.status, (await r.text()).slice(0, 300)); process.exit(1); }
let buf = '', out = '', thought = '', any = 0, first = 0, use = null; const dec = new TextDecoder();
for await (const c of r.body) {
  buf += dec.decode(c, { stream: true }); let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const l = buf.slice(0, i).replace(/^data: /, '').trim(); buf = buf.slice(i + 1); if (!l.startsWith('{')) continue;
    const j = JSON.parse(l), d = j.choices?.[0]?.delta || {}, th = d.reasoning_content || d.reasoning || '';
    if (th || d.content) any ||= performance.now() - t0; thought += th;
    if (d.content) { first ||= performance.now() - t0; out += d.content; }
    if (j.usage) use = j.usage;
  }
}
const all = performance.now() - t0, n = use?.completion_tokens;
console.log(`first words ${(first / 1000).toFixed(2)} s, whole answer ${(all / 1000).toFixed(1)} s, ${n ? Math.round(n / ((all - any) / 1000)) + ' tokens a second (' + n + ')' : 'tokens not reported'}, read ${use?.prompt_tokens ?? '?'}${thought ? ', thought ' + thought.length + ' letters' : ''} | ${out.replace(/\s+/g, ' ').slice(0, 900)}`);
process.exit(out ? 0 : 1);
J
fetch_ok() { # url sha256 size file: resumes, then checks the fingerprint
  [ -n "$2" ] || { echo "no published fingerprint for $4: not used"; return 1; }
  if [ ! -e "$4.ok" ]; then
    curl -fsSL -C - --retry 8 --retry-all-errors -o "$(cygpath -m "$4")" "$1" || { [ "$(wc -c < "$4" 2>/dev/null | tr -d ' ')" = "$3" ] || { echo "download failed: $1"; return 1; }; }
    h=$(sha256sum "$4" | cut -c1-64); [ "$h" = "$2" ] || { echo "WRONG fingerprint, deleted: $4"; rm -f "$4"; return 1; }
    touch "$4.ok"
  fi; echo "ok: $(basename "$4") $(( $3 / 1000000 )) MB, fingerprint right"; }
k=0; until ps1 quiet > /dev/null; do k=$((k+1)); [ $k -gt 170 ] && { echo "the PC was in use for 3 hours: nothing downloaded or started"; exit 5; }; sleep 60; done
echo "== downloads"; s=$(date +%s)
for v in v0.11.0 v0.7.3; do
  set -- $("$BUN" "$WM/get.js" zip $v | tr -d '\r'); fetch_ok "$1" "$2" "$3" "$W/$v.zip" || continue
  [ -d "$W/$v" ] || { mkdir -p "$W/$v"; powershell.exe -NoProfile -Command "Expand-Archive -Force '$WM/$v.zip' '$WM/$v'" < /dev/null; }
done
set -- $("$BUN" "$WM/get.js" pack jesdga/Qwen4-35B-A3B-Basalt:Qwen4-35B-A3B-NVFP4.basalt | tr -d '\r'); fetch_ok "$1" "$2" "$3" "$W/models/nvfp4.basalt" || exit 6
set -- $("$BUN" "$WM/get.js" pack florian862-art/Qwen4-35B-A3B-STQ-Basalt:Qwen4-35B-A3B-STQ-3.000bpw-16GB.basalt | tr -d '\r'); fetch_ok "$1" "$2" "$3" "$W/models/stq3.basalt" || echo "the small pack is left out"
echo "downloads took $(( $(date +%s) - s )) s"
k=0; until ps1 quiet > /dev/null; do k=$((k+1)); [ $k -gt 60 ] && { echo "the PC came into use after the downloads: not timed, the downloads stay"; exit 5; }; sleep 60; done
B=; stop() { [ -n "$B" ] && { kill $B 2>/dev/null; sleep 2; w=$(cat "$W/pid" 2>/dev/null); [ -n "$w" ] && taskkill.exe /PID $w /T /F > /dev/null 2>&1; }; B=; rm -f "$W/pid"; sleep 5; }
finish() { trap - EXIT; stop; podman start ct-vision > /dev/null; j=0; until podman exec degoog bun -e "const r = await fetch('http://ct-vision:8077/health', {signal: AbortSignal.timeout(5000)}); process.exit(r.ok ? 0 : 1)" 2>/dev/null; do j=$((j+1)); [ $j -gt 60 ] && break; sleep 5; done
  echo "== put back"; [ $j -le 60 ] && echo "degoog's AI answers again" || echo "NOT CONFIRMED: degoog's AI did not answer within 5 min"; mem; gpu; }
trap 'c=$?; finish; exit $c' EXIT
echo "== before"; mem; gpu; podman stop ct-vision > /dev/null; sleep 5; echo "degoog's AI stopped:"; mem; gpu
serve() { # version pack helper context
  [ -e "$W/models/$2.basalt.ok" ] || { echo "$2 is not here"; return 1; }
  exe=$(find "$W/$1" -name basalt.exe | head -1); [ -n "$exe" ] || { echo "$1: no basalt.exe"; return 1; }
  cat > "$W/config.json" <<C
{ "version": 2, "models": [{ "model": "$WM/models/$2.basalt", "alias": "qwen4", "gpu": 0, "kv": "int8", "max-context": $4, "drafter": "$3", "max-running": 1, "ram-reserve-mib": 6144, "checkpoint-pool-mib": 1024 }], "server": { "host": "127.0.0.1", "port": $PORT } }
C
  s=$(date +%s); ( cd "$(dirname "$(dirname "$exe")")" && exec "$exe" serve --config "$WM/config.json" ) > "$W/$1.log" 2>&1 < /dev/null & B=$!
  sleep 2; cat /proc/$B/winpid > "$W/pid" 2>/dev/null; j=0
  while [ $j -lt 150 ]; do
    curl -s -m 5 http://127.0.0.1:$PORT/health | grep -qE '"loaded" *: *true' && { echo "$1 $2 $3, context $4: ready after $(( $(date +%s) - s )) s"; return 0; }
    kill -0 $B 2>/dev/null || break; j=$((j+1)); sleep 2; done
  echo "$1 did not start:"; curl -s -m 5 http://127.0.0.1:$PORT/health | cut -c1-300; tail -15 "$W/$1.log" | cut -c1-300; stop; return 1; }
good=0
asks() { # mode; stops early after two dead answers in a row (a hang)
  bad=0
  while IFS='|' read -r max q; do
    [ "$1" = think ] && [ "$max" -lt 400 ] && continue
    ps1 quiet > /dev/null; [ $? = 2 ] && { echo "a game or full-screen app started: stopped"; exit 7; }
    echo "- $q"; if "$BUN" "$WM/ask.js" $PORT "$1" "$max" "$q" < /dev/null 2>&1 | cut -c1-1200 | grep -v '^$' | tee "$W/last" | head -8; grep -q '^first words' "$W/last"; then good=$((good+1)); bad=0; else echo "  no answer"; bad=$((bad+1)); [ $bad -ge 2 ] && { echo "two in a row: this version stops here"; tail -8 "$W/$V.log" | cut -c1-300; return 1; }; fi
  done <<'Q'
200|In two sentences: why does bread rise?
200|In two sentences: why does bread rise?
80|Reply with only JSON {kind, name}: what is this search about? jaguar top speed
80|Fix the clear spelling mistakes in this search, reply with only the search: seperate bank acount
300|READ Golden_Gate_Bridge How high is the bridge, how long is its main span and when did it open?
300|READ Sourdough Why does sourdough bread keep longer than bread made with baker's yeast?
700|Three switches outside a closed room control three bulbs inside. You may enter once. How do you find which switch controls which bulb? Then: what changes if there are four switches and four bulbs?
700|Write a JavaScript function that merges overlapping [start, end] intervals, then list two inputs that would break a careless version.
400|A 60-year-old paper claims a drug helped 8 of 10 patients with no control group. In four sentences, say what can and cannot be concluded.
400|Which weighs more after both are burned completely in open air, 1 kg of iron wool or 1 kg of wood, and why?
Q
}
while read -r V P H; do
  echo "== $V, $P pack, $H, thinking off"; serve $V $P $H 32768 < /dev/null || continue
  echo "loaded: $(mem); card used, free, busy: $(gpu)"; asks off
  "$BUN" "$WM/ask.js" $PORT off 900 "Write a detailed guide to checking a used bike before buying it." < /dev/null 2>&1 | cut -c1-90 > "$W/bike" & p=$!; sleep 2; echo "while writing: $(mem); card: $(gpu)"; wait $p; echo "long answer: $(cat "$W/bike")"
  [ "$V $P $H" = "v0.11.0 nvfp4 dflash2" ] && { echo "== the same, thinking on, the harder questions"; asks think; }
  grep -iE 'warn|resident|expert.*(GiB|card)|refus' "$W/$V.log" | head -12 | cut -c1-260
  stop
done <<'R'
v0.11.0 nvfp4 dflash2
v0.11.0 nvfp4 mtp
v0.7.3 nvfp4 dflash2
v0.11.0 stq3 dflash2
v0.11.0 stq3 mtp
R
echo "answers that came: $good"; [ $good -gt 0 ]
```
Done when: tokens a second, time to first words and the answers of the 35B for every round with thinking off, what it takes from Windows and the card, and degoog's AI is back.
