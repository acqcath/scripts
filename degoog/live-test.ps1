# degoog live edge-case test: read-only checks of the running setup (engine, containers, network, WARP, Tailscale,
# watcher) plus odd searches through degoog's own API. Changes nothing. Prints one PASS/FAIL table and copies it to
# the clipboard. Run: irm https://api.github.com/repos/acqcath/scripts/contents/degoog/live-test.ps1 -Headers @{Accept='application/vnd.github.raw'} | iex
& {
$ProgressPreference = 'SilentlyContinue'
$rows = New-Object Collections.Generic.List[string]
function Row($n, $ok, $note = '') { $s = if ($ok -eq $true) { 'PASS' } elseif ($ok -eq $false) { 'FAIL' } else { [string]$ok }; $rows.Add(('{0,-34} {1,-5} {2}' -f $n, $s, $note)) }
$dir = Join-Path $env:LOCALAPPDATA 'clean-titles'
$pod = Test-Path (Join-Path $dir 'engine-podman.txt')
$E = if ($pod) { 'podman' } else { 'docker' }
Write-Host "[1/4] engine and containers ($E)..."
Row 'Engine' ((& $E version 2>$null | Out-String).Length -gt 0) $E
if ($pod) {
  try { $mi = (podman machine inspect 2>$null | Out-String | ConvertFrom-Json)[0]; Row 'Podman machine running' ($mi.State -eq 'running') $mi.State; Row 'Podman user-mode networking' ([bool]$mi.UserModeNetworking) }
  catch { Row 'Podman machine' $false $_.Exception.Message }
}
$c = & $E ps -q --filter volume=/app/data 2>$null | Select-Object -First 1
Row 'degoog container running' ([bool]$c) $c
$w = & $E ps -q --filter name=ct-warp 2>$null | Select-Object -First 1
Row 'ct-warp container running' ([bool]$w)
foreach ($p in @(@('degoog', $c), @('ct-warp', $w))) {
  if (-not $p[1]) { continue }
  $rp = & $E inspect -f '{{.HostConfig.RestartPolicy.Name}}' $p[1] 2>$null
  Row "$($p[0]) restart policy" ($rp -match 'always|unless-stopped') $rp
  $nets = & $E inspect -f '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' $p[1] 2>$null
  Row "$($p[0]) on ct-net" ([string]$nets -match 'ct-net') (([string]$nets).Trim())
}
Write-Host '[2/4] ports, Tailscale, watcher...'
$ls = Get-NetTCPConnection -LocalPort 4444 -State Listen -ErrorAction SilentlyContinue
$addrs = ($ls | ForEach-Object LocalAddress | Sort-Object -Unique) -join ','
Row 'Port 4444 local only' ([bool]$ls -and -not ($ls | Where-Object { $_.LocalAddress -notin '127.0.0.1', '::1' })) $addrs
try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 10 'http://127.0.0.1:4444/'; Row 'Local page' ($r.StatusCode -eq 200) $r.StatusCode } catch { Row 'Local page' $false $_.Exception.Message }
$ts = Get-Command tailscale.exe -ErrorAction SilentlyContinue
if ($ts) {
  $st = tailscale serve status 2>&1 | Out-String
  Row 'Tailscale serve -> 4444' ($st -match '127\.0\.0\.1:4444')
  foreach ($h in 'libre.tigon-cat.ts.net') {
    $t0 = Get-Date
    try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 15 "https://$h/"; Row "Via Tailscale ($h)" ($r.StatusCode -eq 200) ("{0} in {1:n0} ms" -f $r.StatusCode, ((Get-Date) - $t0).TotalMilliseconds) } catch { Row "Via Tailscale ($h)" $false $_.Exception.Message }
  }
} else { Row 'Tailscale CLI' $false 'tailscale.exe not found' }
$m = $null
Row 'Watcher running' ([Threading.Mutex]::TryOpenExisting('Local\degoog-clean-titles-watcher', [ref]$m)); if ($m) { $m.Dispose() }
$lnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'degoog clean-titles watcher.lnk'
Row 'Watcher starts at sign-in' (Test-Path $lnk)
Row 'Old every-minute task gone' (-not (Get-ScheduledTask -TaskName 'degoog clean-titles update' -ErrorAction SilentlyContinue))
if ($pod) { $rk = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -ErrorAction SilentlyContinue).PSObject.Properties | Where-Object { [string]$_.Value -match 'podman-start' }; Row 'Podman starts at sign-in' ([bool]$rk) }
$wp = Get-CimInstance Win32_Process -Filter "Name like 'powershell%' or Name like 'pwsh%'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'watcher\.ps1' }
Row 'Watcher process alive' ([bool]$wp) ($(if ($wp) { "pid $(@($wp)[0].ProcessId)" }))
$sl = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'ct-wait\.js' }
Row 'Watcher asleep in ct-wait (not polling)' ([bool]$sl)
foreach ($f in 'job.txt', 'watcher.txt') {
  $p = Join-Path $dir $f
  if (Test-Path $p) { $bad = @(Get-Content $p -Tail 30 | Where-Object { $_ -match 'fail|error|could not|exception' } | Select-Object -Last 2); $n = (($bad -join ' | ') -replace '\s+', ' '); if ($n.Length -gt 150) { $n = $n.Substring(0, 150) }; Row "$f recent errors" ($bad.Count -eq 0) $n }
  else { Row "$f exists" $false }
}
if (-not $c) { Write-Host ($rows -join "`n"); try { ($rows -join "`n") | Set-Clipboard -ErrorAction Stop } catch {}; return }
Write-Host '[3/4] status, WARP and odd searches inside degoog (~1-2 min)...'
[IO.File]::WriteAllText("$env:TEMP\ct-live.js", @'
const P = process.env.DEGOOG_PORT || 4444, B = `http://127.0.0.1:${P}`;
const out = [], R = (n, ok, note = "") => out.push(`${n.padEnd(34)} ${ok === true ? "PASS" : ok === false ? "FAIL" : ok} ${note}`.trimEnd());
const get = async (path, ms = 20000) => { const t0 = Date.now(); try { const r = await fetch(B + path, { signal: AbortSignal.timeout(ms) }); const tx = await r.text(); let j = null; try { j = JSON.parse(tx); } catch {} return { s: r.status, j, tx, ms: Date.now() - t0 }; } catch (e) { return { s: 0, err: String(e.name || e), ms: Date.now() - t0 }; } };
const bridge = async (route, qs = "") => { try { const r = await fetch(B + "/api/command", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: `!cleantitles bridge ${route} ${qs}` }), signal: AbortSignal.timeout(15000) }); return { s: r.status, tx: await r.text() }; } catch (e) { return { s: 0, tx: String(e) }; } };
(async () => {
  try { const p = Bun.spawnSync(["curl", "-s", "-m", "10", "--socks5-hostname", "ct-warp:1080", "https://www.cloudflare.com/cdn-cgi/trace"]); const t = p.stdout.toString(); R("WARP through ct-warp", /warp=(on|plus)/.test(t), (t.match(/warp=\w+/) || [p.stderr.toString().slice(0, 60) || "no answer"])[0]); } catch (e) { R("WARP through ct-warp", false, String(e).slice(0, 60)); }
  const st = await bridge("status"); let S = {}; try { const h = JSON.parse(st.tx).html || ""; S = JSON.parse(h.replace(/&quot;|&#34;/g, '"').replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")); } catch {}
  R("Plugin bridge status", st.s === 200 && !!S.ver, `http ${st.s}`); console.log(`VER ${S.ver || ""}`);
  R("Page script installed", !!S.ver && !S.pageMissing, S.ver || "");
  R("AI (GPU) answering", S.ai === true, S.aiMs !== undefined ? `${S.aiMs} ms` : "");
  R("No reports stuck unsent", (S.flags || 0) === 0, `${S.flags || 0} waiting` + (S.flags ? ` (job asked ${S.job && S.job.prompt || "never"}, marked sent ${S.job && S.job.sent || "never"}; see job.txt)` : ""));
  R("No update problem waiting", !S.issue, String(S.issue || "").slice(0, 120));
  const bad = await bridge("no-such-route", "x=%ZZ&<b>=1"); R("Bridge: unknown route survives", bad.s > 0 && bad.s < 500, `http ${bad.s}`);
  const odd = { "normal": "pittsburgh weather", "one letter": "a", "empty": "", "spaces only": "   ", "very long (600 chars)": "why ".repeat(150), "emoji": "🍕 near me", "arabic (RTL)": "مرحبا بالعالم", "japanese": "東京 天気", "html/script": "<script>alert(1)</script> <b>x</b>", "operators": "\"exact phrase\" -minus site:reddit.com", "symbols": "c++ & c# 100% a=b?c#d", "null/escapes": "%00 \\ \u0000 ' \"", "url as query": "https://example.com/a?b=c", "math": "2+2*3", "command-like": "!cleantitles bridge status" };
  for (const [name, q] of Object.entries(odd)) {
    const r = await get(`/api/search?q=${encodeURIComponent(q)}`);
    const n = r.j && Array.isArray(r.j.results) ? r.j.results.length : -1;
    const okShape = r.s > 0 && r.s < 500 && (r.j !== null || r.s >= 400);
    const xss = r.j ? JSON.stringify(r.j.results || []).includes("<script>alert(1)") : false;
    const slow = r.ms > 8000;
    R(`Search: ${name}`, okShape && !xss && !slow, `http ${r.s || r.err}, ${n < 0 ? "no JSON" : n + " results"}, ${r.ms} ms${xss ? ", RAW <script> IN RESULTS" : ""}`);
  }
  for (const type of ["images", "news", "videos"]) {
    const r = await get(`/api/search?q=${encodeURIComponent("solar eclipse")}&type=${type}`);
    const n = r.j && Array.isArray(r.j.results) ? r.j.results.length : -1;
    R(`Tab: ${type}`, r.s === 200 && n > 0 && r.ms < 8000, `http ${r.s || r.err}, ${n} results, ${r.ms} ms`);
  }
  const p1 = await get(`/api/search?q=${encodeURIComponent("rust borrow checker")}`), p2 = await get(`/api/search?q=${encodeURIComponent("rust borrow checker")}&page=2`);
  const u1 = new Set((p1.j?.results || []).map((x) => x.url)), u2 = (p2.j?.results || []).map((x) => x.url);
  const dup = u2.filter((u) => u1.has(u)).length;
  R("Page 2 (endless scroll)", p2.s === 200 && u2.length > 0, `${u2.length} results, ${dup} repeated from page 1`);
  const urls = (p1.j?.results || []).map((x) => x.url); R("No duplicate URLs on page 1", urls.length > 0 && new Set(urls).size === urls.length, `${urls.length} results`);
  const badUrl = (p1.j?.results || []).filter((x) => { try { return !/^https?:$/.test(new URL(x.url).protocol); } catch { return true; } }).length; R("Every result URL valid http(s)", urls.length > 0 && !badUrl, `${badUrl} bad`);
  const t0 = Date.now(); const par = await Promise.all(["bike repair", "best sushi pittsburgh", "linux kernel", "tax brackets", "moon phase"].map((q) => get(`/api/search?q=${encodeURIComponent(q)}`, 30000)));
  R("5 searches at once", par.every((r) => r.s === 200 && (r.j?.results || []).length > 0), `${par.filter((r) => r.s === 200).length}/5 ok, ${Date.now() - t0} ms total`);
  const c1 = await get(`/api/search?q=${encodeURIComponent("pittsburgh weather")}`); R("Repeat search (cache)", c1.s === 200, `${c1.ms} ms`);
  console.log(out.join("\n"));
})();
'@)
$null = & $E cp "$env:TEMP\ct-live.js" "${c}:/tmp/ct-live.js"
$o = & $E exec $c bun /tmp/ct-live.js 2>&1
$null = & $E exec $c rm -f /tmp/ct-live.js; Remove-Item -Force "$env:TEMP\ct-live.js" -ErrorAction SilentlyContinue
foreach ($l in $o) { if ([string]$l -match '^VER (\S*)') { $ver = $Matches[1] } else { $rows.Add([string]$l) } }
try { $cm = Invoke-RestMethod -TimeoutSec 15 'https://api.github.com/repos/acqcath/scripts/commits?path=degoog/wip/files&per_page=1'; $want = [regex]::Match($cm[0].commit.message, 'v\d+').Value; Row 'Installed = newest release' ($ver -eq $want) "installed $ver, newest $want" } catch { Row 'Installed = newest release' 'SKIP' 'GitHub not reachable' }
Write-Host '[4/4] full feature self-check (~1-2 min)...'
try {
  Invoke-RestMethod 'https://api.github.com/repos/acqcath/scripts/contents/degoog/wip/files/ctcheck.js' -Headers @{Accept = 'application/vnd.github.raw'} -OutFile "$env:TEMP\ct-check.js"
  $null = & $E cp "$env:TEMP\ct-check.js" "${c}:/tmp/ct-check.js"
  $k = & $E exec $c bun /tmp/ct-check.js 2>&1
  $null = & $E exec $c rm -f /tmp/ct-check.js
  $rows.Add('--- feature self-check ---'); foreach ($l in $k) { if ([string]$l -match '\S') { $rows.Add([string]$l) } }
} catch { Row 'Feature self-check' $false $_.Exception.Message } finally { Remove-Item -Force "$env:TEMP\ct-check.js" -ErrorAction SilentlyContinue }
$txt = "degoog live test $(Get-Date -Format s)`n" + ($rows -join "`n") + "`n$(@($rows | Where-Object { $_ -match '\sFAIL(\s|$)' }).Count) FAIL"
Write-Host $txt; try { $txt | Set-Clipboard -ErrorAction Stop; Write-Host '(copied to clipboard)' } catch {}
}
