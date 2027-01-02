# The update job, run by the watcher ($watcher below; one hidden process started at logon) whenever something happens:
# a new release, a ⚑ report, or a retry this job asked for (next-run.txt). Fetched at main's exact commit each time, so
# fixes to it apply by themselves. Installs only when degoog/install.ps1 on main changed. Silent when everything
# passes; never a notification (v202): what needs Alex becomes a PC note (control chat). Log: %LOCALAPPDATA%\clean-titles\last-run.txt
$dir = Join-Path $env:LOCALAPPDATA 'clean-titles'
# git and the Claude CLI for EVERY part of the job: the watcher's logon PATH lacks them (NEXT task 45)
$env:Path = "$env:Path;$env:USERPROFILE\.local\bin;$env:ProgramFiles\Git\cmd;$(Join-Path $dir 'mingit')\cmd;$env:APPDATA\npm"
$mark =Join-Path $dir 'installed.txt'
$log = Join-Path $dir 'last-run.txt'
# Container engine: Podman; every docker call below goes to podman.exe
function docker { & podman.exe @args }
# audit M18 (task 119): the degoog container in ONE engine call (the volume filter install.ps1 uses: name or mount point),
# the old per-container inspect scan (N+1 calls) only when the filter finds nothing. Not cached: an install recreates it.
function Get-Degoog {
  $c = docker ps -q --filter volume=/app/data 2>$null | Select-Object -First 1
  if (-not $c) { $c = docker ps -q 2>$null | Where-Object { (docker inspect $_ --format '{{range .Mounts}}{{.Destination}} {{end}}' 2>$null) -match '/app/data' } | Select-Object -First 1 }
  $c
}
# No toasts, no notifications (Alex 2026-12-07, NEXT task 8, v202). Something only Alex can do becomes a PC note
# (needs-pc.txt: key<TAB>UTC<TAB>text, one per key); Push-Needs hands it to degoog (the server counts it on the status
# feed as `needsPc`) until Clear-Note drops it (its cause is gone).
$pcNeedsF = Join-Path $dir 'needs-pc.txt'
function Notify($text, $key = 'misc') {
  try {
    $t = ([string]$text -replace '^degoog:\s*', '') -replace '\s+', ' '
    $all = @(); if (Test-Path $pcNeedsF) { $all = @(Get-Content $pcNeedsF -Encoding UTF8 | Where-Object { $_ }) }
    if (@($all | Where-Object { $p = $_ -split "`t", 3; $p[0] -eq $key -and $p[2] -eq $t }).Count) { return } # same note: keeps its date
    $l = @($all | Where-Object { ($_ -split "`t")[0] -ne $key })
    $l += "$key`t$((Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm')) UTC`t$t"
    Set-Content -Path $pcNeedsF -Value $l -Encoding UTF8
  } catch {}
}
function Clear-Note($pat) {
  try {
    if (-not (Test-Path $pcNeedsF)) { return }
    $l = @(Get-Content $pcNeedsF -Encoding UTF8); $k = @($l | Where-Object { $_ -and -not (($_ -split "`t")[0] -like $pat) })
    if ($k.Count -ne $l.Count) { if ($k.Count) { Set-Content -Path $pcNeedsF -Value $k -Encoding UTF8 } else { Remove-Item $pcNeedsF -ErrorAction SilentlyContinue } }
  } catch {}
}
# A problem goes onto the degoog server (update-issue.txt in the plugin folder), where the flag box in degoog offers
# "Fix in Claude" with it filled in; an all-PASS update clears it
function Issue($text) {
  try {
    $c = Get-Degoog
    if (-not $c) { return }
    # the same problem again (an hourly retry) keeps the old file, so it isn't sent again
    if ($text) { $old = (docker exec $c cat /app/data/plugins/clean-titles/update-issue.txt 2>$null | Select-Object -Skip 1 -First 1); if ($old -and ([string]$old).Trim() -eq ($text -split "`n")[0].Trim()) { return } }
    if ($text) { $f = Join-Path $env:TEMP 'ct-issue.txt'; [IO.File]::WriteAllText($f, "$(Get-Date -Format s)`n$text"); docker cp $f "${c}:/app/data/plugins/clean-titles/update-issue.txt" | Out-Null; Remove-Item -Force $f }
    else { docker exec $c rm -f /app/data/plugins/clean-titles/update-issue.txt | Out-Null }
  } catch {}
}
# ⚑ updateIssue 2026-12-10 22:12 UTC ("1 FAIL", no FAIL row): the self-check's FAIL row sits above the engine rows, so
# the last 2800 characters lost it HERE, before the server's issueCut (v298) could keep it. Every FAIL row not already
# in the kept tail now goes first (each up to 300 chars), then the tail fills the rest of the 2800.
function Tail($t) {
  if ($t.Length -le 2800) { return $t }
  $rows = @($t -split "`r?`n" | Where-Object { $_ -match '\bFAIL\b' -and $_ -notmatch '\d+ FAIL \(clean-titles self-check\)' } | ForEach-Object { if ($_.Length -gt 300) { $_.Substring(0, 300) } else { $_ } } | Select-Object -First 4)
  $head = ($rows -join "`n"); $n = 2800 - $head.Length - 5; $tail = $t.Substring($t.Length - $n)
  $rows = @($rows | Where-Object { -not $tail.Contains($_) })
  if ($rows.Count) { "$($rows -join "`n")`n...`n$tail" } else { $t.Substring($t.Length - 2800) }
}
# NEXT task 10 (v250): signed out = Alex signs it back in from his phone, never at the PC. The sign-in helper
# ($signinHelper below, hidden, no browser) waits in `claude auth login` with its URL in signin-url.txt; the note carries
# that URL; the code Alex pastes into the control chat comes back as an ntfy 'signin <code>' (watcher -> signin-code.txt).
$signinUrlF = Join-Path $dir 'signin-url.txt'
function Signin-Note {
  $u = Start-Signin
  if ($u) { "the PC's Claude CLI is signed out, so tasks and ⚑ reports wait. Open $u , sign in, then paste the code it shows into the degoog control chat." }
  else { "the PC's Claude CLI is signed out, so tasks and ⚑ reports wait. Say 'sign the PC back in' in the degoog control chat." }
}
function Short($t) { $t = ([string]$t).Trim() -replace '\s+', ' '; if ($t.Length -gt 240) { $t.Substring(0, 240) + '...' } elseif ($t) { $t } else { '(empty)' } }
# task 141 (audit M22): every bridge call goes through bridge.js in the plugin folder (the installer puts it there), run
# in place: one docker exec per call (was write a script, docker cp, exec, rm: ct-flags.js / ct-status.js, each with its
# own entity decode). $qs is URL-encoded by the caller (no " or \: Windows PowerShell mangles those in arguments).
# Missing (the install that puts it there hasn't run yet): copied once from main through Read-Main, then asked again.
# Returns stdout (the answer's JSON) as text; .err holds stderr lines for the log.
function Bridge($c, $route, $qs = '') {
  $bj = '/app/data/plugins/clean-titles/bridge.js'
  try { [Console]::OutputEncoding = New-Object Text.UTF8Encoding $false } catch {} # no console in a hidden job: fine
  for ($try = 0; $try -lt 2; $try++) {
    $all = @(if ($qs) { docker exec $c bun $bj $route $qs 2>&1 } else { docker exec $c bun $bj $route 2>&1 })
    $out = ($all | Where-Object { $_ -isnot [Management.Automation.ErrorRecord] } | Out-String)
    $err = ($all | Where-Object { $_ -is [Management.Automation.ErrorRecord] } | Out-String)
    if ($try -eq 0 -and ($err + $out) -match 'Module not found|Cannot find module|ENOENT') {
      $b = Read-Main 'degoog/wip/files/bridge.js'
      if (-not $b) { break }
      $tf = Join-Path $env:TEMP 'ct-bridge.js'; [IO.File]::WriteAllText($tf, $b, (New-Object Text.UTF8Encoding $false))
      docker cp $tf "${c}:$bj" 2>&1 | Out-Null; Remove-Item -Force $tf -ErrorAction SilentlyContinue
      Log "$(Get-Date -Format s) bridge.js was not in the plugin folder yet: copied from main"
      continue
    }
    break
  }
  [pscustomobject]@{ out = $out; err = $err }
}
# Log that never grows without end
# The job's own lines (reports sent or not, sign-in, failures) go to job.txt: last-run.txt is rewritten by each install
$jlog = Join-Path $dir 'job.txt'
function Log($line) {
  try {
    Add-Content -Path $jlog -Value $line
    # task runner-killed: a night is ~800 lines (200 held only ~6 hours): keep at least a day
    if ((Get-Item $jlog).Length -gt 2MB) { $k = Get-Content $jlog -Tail 3000; Set-Content -Path $jlog -Value $k -Encoding UTF8 }
  } catch {}
}
# The sign-in helper (NEXT task 10): one hidden process (mutex), started by Start-Signin while the CLI is signed out.
# Runs `claude auth login` with no window and BROWSER set to a harmless program, so no browser opens on the PC (probe
# 2026-12-10: with no terminal the CLI prints the URL, waits at "Paste code here" and reads the code from stdin). The
# URL goes to signin-url.txt for the note; it then sleeps until signin-code.txt appears (the watcher writes it from
# the ntfy 'signin <code>' the control chat sends), types the code in and logs the outcome in job.txt. A code that
# isn't accepted gets a fresh URL (the old one is spent). Gives up after 24 h; the next job run starts it again.
$signinHelper = @'
$d = Join-Path $env:LOCALAPPDATA 'clean-titles'
$env:Path = "$env:Path;$env:USERPROFILE\.local\bin;$env:APPDATA\npm"
$mx = New-Object Threading.Mutex($false, 'Local\degoog-signin')
try { if (-not $mx.WaitOne(0)) { exit } } catch [Threading.AbandonedMutexException] {}
$urlF = Join-Path $d 'signin-url.txt'; $codeF = Join-Path $d 'signin-code.txt'
function SLog($t) { try { Add-Content -Path (Join-Path $d 'job.txt') -Value "$(Get-Date -Format s) sign-in: $t" } catch {} }
function Flat($t) { $t = ([string]$t -replace '\s+', ' ').Trim(); if ($t.Length -gt 300) { $t.Substring($t.Length - 300) } else { $t } }
$cl = (Get-Command claude -ErrorAction SilentlyContinue).Source
if (-not $cl) { SLog 'no Claude CLI on the PC'; exit }
Remove-Item $urlF, $codeF -ErrorAction SilentlyContinue
$end = (Get-Date).AddHours(24)
for ($try = 1; $try -le 6 -and (Get-Date) -lt $end; $try++) {
  $psi = New-Object Diagnostics.ProcessStartInfo
  $psi.FileName = $cl; $psi.Arguments = 'auth login'
  $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
  $psi.RedirectStandardInput = $true; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true
  $psi.EnvironmentVariables['BROWSER'] = Join-Path $env:SystemRoot 'System32\where.exe'
  $p = [Diagnostics.Process]::Start($psi)
  $err = $p.StandardError.ReadToEndAsync()
  $seen = New-Object Text.StringBuilder; $url = $null; $rl = $p.StandardOutput.ReadLineAsync(); $lim = (Get-Date).AddSeconds(60)
  while (-not $url -and (Get-Date) -lt $lim) {
    if (-not $rl.Wait(1000)) { if ($p.HasExited) { break }; continue }
    $l = $rl.Result; if ($null -eq $l) { break }
    [void]$seen.AppendLine($l); if ($l -match '(https://\S+/oauth/authorize\S*)') { $url = $Matches[1] }
    $rl = $p.StandardOutput.ReadLineAsync()
  }
  if (-not $url) {
    try { if (-not $p.HasExited) { $p.Kill() } } catch {}
    SLog "no sign-in URL from claude auth login (try $try); screen: $(Flat "$seen $(if ($err.Wait(2000)) { $err.Result })")"
    Start-Sleep -Seconds 300; continue
  }
  Set-Content -Path $urlF -Value $url
  SLog "waiting for the code from the control chat (URL in the note)"
  $code = $null; $fsw = New-Object IO.FileSystemWatcher $d, 'signin-code.txt'
  while (-not $p.HasExited -and (Get-Date) -lt $end) {
    if (Test-Path $codeF) { Start-Sleep -Milliseconds 300; $code = (Get-Content $codeF -Raw).Trim(); Remove-Item $codeF -ErrorAction SilentlyContinue; if ($code) { break } }
    [void]$fsw.WaitForChanged([IO.WatcherChangeTypes]::Created, 600000)
  }
  $fsw.Dispose(); Remove-Item $urlF -ErrorAction SilentlyContinue
  if (-not $code) {
    if ($p.HasExited) { SLog "claude auth login stopped waiting (exit $($p.ExitCode)): a new URL"; continue }
    try { $p.Kill() } catch {}; SLog 'no code in 24 h: stopped (the next job run starts it again)'; break
  }
  $p.StandardInput.WriteLine($code); $p.StandardInput.Close()
  if (-not $p.WaitForExit(120000)) { try { $p.Kill() } catch {} }
  $rest = ''; try { $rest = $p.StandardOutput.ReadToEnd() } catch {}
  if ($p.HasExited -and $p.ExitCode -eq 0) { SLog 'signed in'; Set-Content -Path (Join-Path $d 'signin-ok.txt') -Value (Get-Date -Format o); break }
  SLog "the code wasn't accepted: $(Flat $rest); a new URL"
}
'@
# The helper running (it only starts while signed out) and its URL, '' if none came within 20 s
function Start-Signin {
  try {
    $hf = Join-Path $dir 'signin.ps1'
    if (-not (Test-Path $hf) -or [IO.File]::ReadAllText($hf) -ne $signinHelper) { [IO.File]::WriteAllText($hf, $signinHelper) }
    $m = $null
    if ([Threading.Mutex]::TryOpenExisting('Local\degoog-signin', [ref]$m)) { $m.Dispose() }
    else { Remove-Item $signinUrlF -ErrorAction SilentlyContinue; Start-Process powershell.exe -ArgumentList '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', "`"$hf`"" -WindowStyle Hidden }
    for ($i = 0; $i -lt 20 -and -not (Test-Path $signinUrlF); $i++) { Start-Sleep -Seconds 1 }
    if (Test-Path $signinUrlF) { return (Get-Content $signinUrlF -Raw).Trim() }
  } catch { Log "$(Get-Date -Format s) sign-in helper didn't start: $($_.Exception.Message)" }
  ''
}
# Each job run: the CLI's own answer (`claude auth status`, local, no network) decides the sign-in note: signed in
# clears it (and a finished helper's mark), signed out starts the helper and puts its URL in the note. A watcher woken
# by 'signin' (signin-wake.txt) waits here up to 2 min for the helper to finish with the code first.
function Check-Signin {
  try {
    if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { return }
    $wk = Join-Path $dir 'signin-wake.txt'
    if (Test-Path $wk) {
      Remove-Item $wk -ErrorAction SilentlyContinue
      # a code was sent: wait until the helper took it (code file gone) and finished (signin-ok.txt, or a new URL)
      $cf = Join-Path $dir 'signin-code.txt'; $okF = Join-Path $dir 'signin-ok.txt'
      if (Test-Path $cf) { for ($i = 0; $i -lt 150 -and ((Test-Path $cf) -or -not ((Test-Path $okF) -or (Test-Path $signinUrlF))); $i++) { Start-Sleep -Seconds 1 } }
    }
    $st = $null; try { $st = (& claude auth status --json 2>$null | Out-String) | ConvertFrom-Json } catch {}
    if ($null -eq $st) { return }
    if ($st.loggedIn) {
      # The account guard (fresh-eyes review): the ntfy topics are public, so a stranger could sign the PC into THEIR
      # account with a code of their own. The account the CLI was last signed in to (signin-account.txt) must match
      # after a sign-in from afar; another one is signed out again at once, with a note naming it.
      $okF = Join-Path $dir 'signin-ok.txt'; $accF = Join-Path $dir 'signin-account.txt'; $acc = $null
      $cj = if ($env:CLAUDE_CONFIG_DIR) { Join-Path $env:CLAUDE_CONFIG_DIR '.claude.json' } else { Join-Path $env:USERPROFILE '.claude.json' }
      try { $acc = (Get-Content $cj -Raw -Encoding UTF8 | ConvertFrom-Json).oauthAccount } catch {}
      $was = if (Test-Path $accF) { (Get-Content $accF -Raw).Trim() } else { '' }
      if ((Test-Path $okF) -and $was -and $acc -and $acc.accountUuid -and $acc.accountUuid -ne $was) {
        & claude auth logout 2>&1 | Out-Null
        Log "$(Get-Date -Format s) sign-in: a different account ($($acc.emailAddress)) was signed in from afar: signed out again"
        Remove-Item $okF -ErrorAction SilentlyContinue
        Notify "the PC's Claude CLI was signed in to a different Claude account ($($acc.emailAddress)), not yours, so it was signed out again. $(Signin-Note)" 'signin'
        return
      }
      if ($acc -and $acc.accountUuid) { Set-Content -Path $accF -Value $acc.accountUuid }
      Clear-Note 'signin'; Remove-Item $okF -ErrorAction SilentlyContinue
    }
    else { Notify (Signin-Note) 'signin' }
  } catch {}
}
# Files come from raw.githubusercontent.com, not GitHub's API: the API allows 60 requests an hour per internet
# address without sign-in, shared by everyone behind the same campus address. Each fetch is conditional (ETag), so an
# unchanged file is a tiny 304 answer and the body is reused from the cache next to it.
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072
function Get-Cond($url, $cache, $accept) {
  $req = [Net.HttpWebRequest]::Create($url)
  $req.UserAgent = 'degoog-clean-titles-updater'
  $req.Accept = $accept
  $req.Timeout = 30000
  if ((Test-Path $cache) -and (Test-Path "$cache.etag")) { $req.Headers.Add('If-None-Match', (Get-Content "$cache.etag" -Raw).Trim()) }
  try {
    $res = $req.GetResponse()
    $sr = New-Object IO.StreamReader($res.GetResponseStream(), [Text.Encoding]::UTF8)
    $body = $sr.ReadToEnd(); $sr.Close()
    $et = $res.Headers['ETag']; $res.Close()
    [IO.File]::WriteAllText($cache, $body, (New-Object Text.UTF8Encoding $true))
    if ($et) { Set-Content -Path "$cache.etag" -Value $et } else { Remove-Item "$cache.etag" -ErrorAction SilentlyContinue }
    return @{ changed = $true; body = $body }
  } catch {
    $e = $_.Exception; while ($e.InnerException -and -not ($e -is [Net.WebException])) { $e = $e.InnerException }
    if ($e -is [Net.WebException] -and $e.Response -and [int]$e.Response.StatusCode -eq 304) { $e.Response.Close(); return @{ changed = $false; body = [IO.File]::ReadAllText($cache) } }
    throw
  }
}
# The watcher (degoog's only background process on this PC): written from here, so a new version of this job brings
# its new copy, which it then restarts into. Started hidden at logon from the Startup folder (Setup-Watcher).
$watcher = @'
# degoog clean-titles watcher: written by autoupdate-job.ps1 (this is its $watcher), started hidden at logon from the
# Startup folder. It sleeps inside one docker exec (ct-wait.js in the degoog container), which returns only when something
# happens: a release or new tasks on GitHub, a ⚑ was saved, or the job asked to run again at a set time. The task runner starts at
# once; an install waits until degoog has been unused for 10 min and no game or other full-screen app is running, while the
# watcher keeps listening. Log: watcher.txt next to this file.
$d = Join-Path $env:LOCALAPPDATA 'clean-titles'; $j = Join-Path $d 'job.ps1'; $wjs = Join-Path $d 'ct-wait.js'; $lib = Join-Path $d 'pc-lib.ps1'
# Podman: every docker call below goes to podman.exe ($ENG too: First-Line starts the program itself, which a
# PowerShell function can't redirect)
$ENG = 'podman.exe'
function docker { & podman.exe @args }
try { (Get-Process -Id $PID).PriorityClass = 'BelowNormal' } catch {}
$mx = New-Object Threading.Mutex($false, 'Local\degoog-clean-titles-watcher')
try { if (-not $mx.WaitOne(20000)) { exit } } catch [Threading.AbandonedMutexException] {}
$self = $PSCommandPath; $selfHash = (Get-FileHash -LiteralPath $self).Hash
$TOPIC = 'degoog-ct-acqcath-9f4k2x7q'
$DIRC = '/app/data/plugins/clean-titles'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072
function WLog($t) {
  try {
    $f = Join-Path $d 'watcher.txt'; Add-Content -Path $f -Value "$(Get-Date -Format s) $t"
    if ((Get-Item $f).Length -gt 100KB) { $k = Get-Content $f -Tail 100; Set-Content -Path $f -Value $k -Encoding UTF8 }
  } catch {}
}
# Task 346: Windows logged "all ports in use" 13 times in a month (Tcpip 4231/4266, mostly UDP) and the culprit could not be found
# afterwards. On a wake the watcher already has (no timer, no poll of its own) it counts sockets per process from one `netstat -ano`
# and, only when the total is above $limit (normal on this PC: ~450), returns one log line with the top 3 processes ('' = normal).
function Sock-Top($lines, $limit) {
  $by = @{}; $tcp = 0; $udp = 0
  foreach ($l in @($lines)) {
    if ("$l" -match '^\s*(TCP|UDP)\s+\S+\s+\S+\s+(?:\S+\s+)?(\d+)\s*$') {
      if ($Matches[1] -eq 'TCP') { $tcp++ } else { $udp++ }
      $by[$Matches[2]] = 1 + [int]$by[$Matches[2]]
    }
  }
  if ($tcp + $udp -le $limit) { return '' }
  $top = @($by.GetEnumerator() | Sort-Object @{ Expression = { $_.Value }; Descending = $true } | Select-Object -First 3 | ForEach-Object {
    $n = '?'; try { $n = (Get-Process -Id ([int]$_.Key) -ErrorAction Stop).ProcessName } catch {}
    "$n (pid $($_.Key)) $($_.Value)" })
  "many sockets: $($tcp + $udp) in use (TCP $tcp, UDP $udp; over $limit); top: $($top -join ', ')"
}
function Git-Exe {
  $g = (Get-Command git -ErrorAction SilentlyContinue).Source
  foreach ($p in @("$env:ProgramFiles\Git\cmd\git.exe", (Join-Path $d 'mingit\cmd\git.exe'))) { if (-not $g -and (Test-Path $p)) { $g = $p } }
  $g
}
# Every outside program the watcher waits on is stopped after $sec (task 329: on 2026-12-29 a wake at 21:18 never came back,
# no "job ran" line, no 30-min stop, so nothing started the runner again until the PC restarted 15 h later; git and podman
# calls here had no time limit). { code (-1 = stopped or not started), out, err }
function Timed($exe, $argline, $sec) {
  try {
    $psi = New-Object Diagnostics.ProcessStartInfo $exe, $argline
    $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.CreateNoWindow = $true
    $p = [Diagnostics.Process]::Start($psi); $o = $p.StandardOutput.ReadToEndAsync(); $e = $p.StandardError.ReadToEndAsync()
    if (-not $p.WaitForExit($sec * 1000)) { try { $p.Kill() } catch {}; WLog "stopped after $sec s: $([IO.Path]::GetFileName($exe)) $($argline.Split(' ')[0..2] -join ' ')"; return @{ code = -1; out = ''; err = "no answer in $sec s" } }
    $p.WaitForExit(); @{ code = $p.ExitCode; out = $o.Result; err = $e.Result }
  } catch { @{ code = -1; out = ''; err = $_.Exception.Message } }
}
# main's commit, straight from GitHub (git ls-remote: not cached), else GitHub's API (NEXT task 45: a failing ls-remote
# used to keep the OLD commit forever, so the job never saw a new main: v229 never installed).
# '' when both fail: the job then reads main by name, and $script:mainWhy (CT_MAINERR) puts the reason on the feed.
$script:mainWhy = ''
function Main-Sha {
  $why = @()
  $g = Git-Exe
  if ($g) { try { $env:GIT_TERMINAL_PROMPT = '0'; $r = Timed $g '-c credential.helper= ls-remote https://github.com/acqcath/scripts refs/heads/main' 60; $l = $r.out + $r.err; if ($l -match '([0-9a-f]{40})') { $script:mainWhy = ''; return $Matches[1] }; $why += "ls-remote: $(($l -replace '\s+', ' ').Trim())" } catch { $why += "ls-remote: $($_.Exception.Message)" } } else { $why += 'git not found' }
  try {
    $req = [Net.HttpWebRequest]::Create('https://api.github.com/repos/acqcath/scripts/commits/main'); $req.UserAgent = 'degoog-clean-titles-watcher'; $req.Accept = 'application/vnd.github.sha'; $req.Timeout = 30000
    $res = $req.GetResponse(); $sr = New-Object IO.StreamReader($res.GetResponseStream()); $b = $sr.ReadToEnd(); $sr.Close(); $res.Close()
    if ($b -match '^\s*([0-9a-f]{40})\s*$') { $script:mainWhy = ''; WLog "main's commit from GitHub's API ($($why -join '; '))"; return $Matches[1] }
    $why += 'api: unexpected answer'
  } catch { $why += "api: $($_.Exception.Message)" }
  $script:mainWhy = ($why -join '; '); if ($script:mainWhy.Length -gt 300) { $script:mainWhy = $script:mainWhy.Substring(0, 300) }
  WLog "main's commit unreadable: $($script:mainWhy)"
  ''
}
# Task net-rejoin (2026-01-01: wifi said connected from 2:59 PM to 2:19 AM but no name could be looked up; one reconnect at 2:19 brought
# everything back). Hooked into the wake that already reads main's commit: no timer, no second program. When no name resolves on
# two wakes in a row (two unrelated names, so GitHub being down is not it) while wifi is up, a fresh address + emptied name cache
# first, then one reconnect to the same saved network (no admin needed). Still nothing: again after 30 min, then every hour.
# Never when wifi is off or was disconnected by hand, when a cable carries the internet, or when names resolve. The log has
# times and outcomes only, never the network's name.
# The decision, from a state: names (any resolves), wifi ('connected' or else), hand (wifi is off or was disconnected by hand),
# cable (a cable has the internet), strikes (wakes in a row with no name, this one included), fails (attempts that did not help),
# minSince (minutes since the last attempt). -> ok | skip | wait | try
function Net-Decide($n) {
  if ($n.names) { return 'ok' }
  if ($n.wifi -ne 'connected' -or $n.hand -or $n.cable) { return 'skip' }
  if ($n.strikes -lt 2) { return 'wait' }
  if ($n.fails -lt 1) { return 'try' }
  $need = if ($n.fails -eq 1) { 30 } else { 60 }
  if ($n.minSince -ge ($need - 2)) { return 'try' } else { return 'wait' }   # wakes are ~10 min apart: 2 min of slack
}
$script:netStrikes = 0; $script:netFails = 0; $script:netLast = $null; $script:netOurs = $false
function Names-Resolve {
  foreach ($h in @('www.microsoft.com', 'www.google.com')) {
    try { $t = [Net.Dns]::GetHostAddressesAsync($h); if ($t.Wait(8000) -and $t.Result.Count -gt 0) { return $true } } catch {}
  }
  $false
}
function Wifi-Info {
  $r = Timed 'netsh.exe' 'wlan show interfaces' 20; $st = ''; $pr = ''; $off = $false
  foreach ($l in ($r.out -split "`r?`n")) {
    if (-not $st -and $l -match '^\s*State\s*:\s*(.+?)\s*$') { $st = $Matches[1].ToLower() }
    elseif (-not $pr -and $l -match '^\s*Profile\s*:\s*(.+?)\s*$') { $pr = $Matches[1] }
    elseif ($l -match '(Software|Hardware)\s+Off') { $off = $true }
  }
  @{ state = $st; profile = $pr; off = $off }
}
function Cable-Up {
  try { @(Get-NetAdapter -Physical -ErrorAction Stop | Where-Object { $_.Status -eq 'Up' -and $_.MediaType -eq '802.3' -and (Get-NetIPConfiguration -InterfaceIndex $_.ifIndex -ErrorAction SilentlyContinue).IPv4DefaultGateway }).Count -gt 0 } catch { $false }
}
# $failed: this wake's Main-Sha could not read main (CT_NET_FORCE=1 acts as if it could not, for a test on the real PC)
function Net-Watch($failed) {
  try {
    if (-not $failed) { $script:netStrikes = 0; $script:netFails = 0; $script:netOurs = $false; return }
    $w = Wifi-Info; $names = Names-Resolve
    $wifi = if ($w.state -eq 'connected') { 'connected' } else { 'down' }
    $hand = $w.off -or ($w.state -eq 'disconnected' -and -not $script:netOurs) -or -not $w.state
    $cable = Cable-Up
    if (-not $names -and -not ($hand -or $cable -or $wifi -ne 'connected')) { $script:netStrikes++ }
    $mins = if ($script:netLast) { ((Get-Date) - $script:netLast).TotalMinutes } else { 0 }
    $dec = Net-Decide @{ names = $names; wifi = $wifi; hand = $hand; cable = $cable; strikes = $script:netStrikes; fails = $script:netFails; minSince = $mins }
    if ($dec -eq 'ok' -or $dec -eq 'skip') { $script:netStrikes = 0; $script:netFails = 0; $script:netOurs = $false; return }
    if ($dec -ne 'try') { return }
    $script:netLast = Get-Date
    WLog "no name resolves for $($script:netStrikes) wakes while wifi is connected: fresh address and empty name cache"
    Timed 'ipconfig.exe' '/flushdns' 30 | Out-Null; Timed 'ipconfig.exe' '/renew' 60 | Out-Null; Start-Sleep -Seconds 5
    if (Names-Resolve) { WLog 'names resolve again after the fresh address'; $script:netStrikes = 0; $script:netFails = 0; return }
    if (-not $w.profile) { WLog 'wifi reconnect skipped: no saved network name read'; $script:netFails++; return }
    WLog 'still no name: reconnecting wifi to the same saved network'
    $script:netOurs = $true
    Timed 'netsh.exe' 'wlan disconnect' 30 | Out-Null; Start-Sleep -Seconds 3
    Timed 'netsh.exe' "wlan connect name=`"$($w.profile)`"" 30 | Out-Null
    $up = $false; for ($i = 0; $i -lt 15 -and -not $up; $i++) { Start-Sleep -Seconds 2; $up = ((Wifi-Info).state -eq 'connected') }
    if ($up) { $script:netOurs = $false }
    Start-Sleep -Seconds 5
    if (Names-Resolve) { WLog 'names resolve again after the wifi reconnect'; $script:netStrikes = 0; $script:netFails = 0 }
    else { $script:netFails++; WLog "still no name after the wifi reconnect (wifi $(if ($up) { 'back' } else { 'not back' }); next try in $(if ($script:netFails -eq 1) { 30 } else { 60 }) min)" }
  } catch { WLog "net check error: $($_.Exception.Message)" }
}
# one file of main at $ref by raw.githubusercontent, else git (the job's sparse clone in repo\), else GitHub's API
# (NEXT task 45: raw alone is rate-limited per internet address, and a failed download kept the old job running)
function Fetch($path, $ref, $file) {
  $errs = @()
  try {
    $req = [Net.HttpWebRequest]::Create("https://raw.githubusercontent.com/acqcath/scripts/$ref/$path"); $req.UserAgent = 'degoog-clean-titles-watcher'; $req.Timeout = 30000
    $res = $req.GetResponse(); $sr = New-Object IO.StreamReader($res.GetResponseStream(), [Text.Encoding]::UTF8)
    $b = $sr.ReadToEnd(); $sr.Close(); $res.Close()
    if ($b.Length -gt 100) { [IO.File]::WriteAllText($file, $b, (New-Object Text.UTF8Encoding $true)); return $true }
    $errs += 'raw: short answer'
  } catch { $errs += "raw: $($_.Exception.Message)" }
  $g = Git-Exe
  if ($g) {
    try {
      $env:GIT_TERMINAL_PROMPT = '0'; $repo = Join-Path $d 'repo'
      if (-not (Test-Path (Join-Path $repo '.git'))) { & $g clone -q --depth 1 --filter=blob:none --sparse https://github.com/acqcath/scripts $repo 2>&1 | Out-Null; & $g -C $repo sparse-checkout set degoog 2>&1 | Out-Null }
      $r = Timed $g "-C `"$repo`" -c credential.helper= fetch -q --depth 1 origin $ref" 120; $o = $r.out + $r.err
      if ($r.code -ne 0) { throw "fetch: $(($o -replace '\s+', ' ').Trim())" }
      # git writes the file itself (byte for byte: no console code page in between); the index entry is put back
      $tmp = Join-Path $d 'fetch-tmp'; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Path $tmp -Force | Out-Null
      $o =& $g -C $repo --work-tree=$tmp checkout FETCH_HEAD -- $path 2>&1 | Out-String; $rc = $LASTEXITCODE
      & $g -C $repo reset -q -- $path 2>&1 | Out-Null
      $src = Join-Path $tmp ($path -replace '/', '\')
      if ($rc -eq 0 -and (Test-Path $src) -and (Get-Item $src).Length -gt 100) { Copy-Item $src $file -Force; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue; WLog "got $path through git ($($errs -join '; '))"; return $true }
      $errs += "git: $(($o -replace '\s+', ' ').Trim())"
    } catch { $errs += "git: $($_.Exception.Message)" }
  }
  try {
    $req = [Net.HttpWebRequest]::Create("https://api.github.com/repos/acqcath/scripts/contents/$($path)?ref=$ref"); $req.UserAgent = 'degoog-clean-titles-watcher'; $req.Accept = 'application/vnd.github.raw'; $req.Timeout = 30000
    $res = $req.GetResponse(); $sr = New-Object IO.StreamReader($res.GetResponseStream(), [Text.Encoding]::UTF8)
    $b = $sr.ReadToEnd(); $sr.Close(); $res.Close()
    if ($b.Length -gt 100) { [IO.File]::WriteAllText($file, $b, (New-Object Text.UTF8Encoding $true)); WLog "got $path through GitHub's API ($($errs -join '; '))"; return $true }
    $errs += 'api: short answer'
  } catch { $errs += "api: $($_.Exception.Message)" }
  WLog "download failed ${path} at ${ref}: $($errs -join '; ')"
  $false
}
# The job at that exact commit (no cache can serve it stale), run as its own process, so nothing it does can stop
# the watcher; ct-wait.js from the same commit
function Get-Files($sha) {
  # no git yet (the job installs it): main itself
  $ref = if ($sha) { $sha } else { 'main' }
  $have = if (Test-Path "$j.sha") { (Get-Content "$j.sha" -Raw).Trim() } else { '' }
  if (-not $sha -or $have -ne $sha -or -not (Test-Path $j) -or -not (Test-Path $wjs) -or -not (Test-Path $lib)) {
    $a = Fetch 'degoog/autoupdate-job.ps1' $ref $j
    $b = Fetch 'degoog/wip/files/ct-wait.js' $ref $wjs
    # task 141: the job's repo reader (it dot-sources pc-lib.ps1), same commit; its .sha tells the job it is current
    if (Fetch 'degoog/pc-lib.ps1' $ref $lib) { Set-Content -Path "$lib.sha" -Value $ref }
    if ($a -and $b) { Set-Content -Path "$j.sha" -Value $ref }
  }
}
function Run-Job($sha) {
  Get-Files $sha
  if (-not (Test-Path $j)) { WLog 'no job to run yet'; return }
  $env:CT_MAIN = $sha; $env:CT_WATCHER = '1'; $env:CT_MAINERR = $script:mainWhy
  $p = Start-Process powershell.exe -ArgumentList '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', "`"$j`"" -WindowStyle Hidden -PassThru
  # a run that hangs (a stuck download or docker call) is stopped after 30 min, so the watcher always goes back to sleep
  if (-not $p.WaitForExit(1800000)) { try { $p.Kill() } catch {}; WLog "job for $sha ran over 30 min: stopped" } else { WLog "job ran for $sha (exit $($p.ExitCode))" }
}
# A game or other full-screen app (Windows' own signal, the one that holds back notifications): heavy work waits
try { Add-Type -Namespace Ct -Name Quns -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int s);' -ErrorAction Stop } catch {}
function Busy { try { $qs = 0; return ([Ct.Quns]::SHQueryUserNotificationState([ref]$qs) -eq 0 -and $qs -in 2, 3, 4) } catch { return $false } }
# Task 257 (Alex 2026-12-26: "i want best ai possible, if the big one not available then just say on degoog it aint
# avialble"): while a game runs, degoog's AI (the 35B in Basalt, task 278) leaves the graphics card and comes back when
# the game closes. No timer: Windows wakes this thread (SetWinEventHook: another window came to the front, or a
# minimized one was restored; it sleeps in GetMessage between events), then it asks SHQueryUserNotificationState once,
# again at 5 and 15 s (a game may go full screen a moment later), then sleeps. 3 = a full-screen Direct3D game; 2 = a
# full-screen window, a game unless the front program is the one Windows opens web pages or videos with. Measured on the
# PC (2026-12-26): a borderless full-screen window says 2. Only the game's own end (its process exits) brings the model
# back: alt-tabbing out of a running game doesn't. In this watcher (it runs in Alex's signed-in session, so it gets the
# events); its loop calls Again() on every wake, so a restarted Basalt hears the state again. Log: game.txt
$gameCs = @"
using System; using System.Collections.Concurrent; using System.Diagnostics; using System.IO; using System.Net; using System.Runtime.InteropServices; using System.Text; using System.Threading; using Microsoft.Win32;
namespace Ct {
// Task 296: the wanted state (game = paused and off the card; no game = awake and loaded) is kept until /health shows it.
// The whole rule, no Windows calls: 0 = there, 1 = ask (pause, or wake + load), 2 = a change is running (a load): wait for
// it and ask again, 3 = still not there after the tries = stop Basalt and start it fresh (a new one starts unpaused)
public static class WakeRule {
  public const int WakeTries = 4, PauseTries = 20;
  public static int Next(bool game, bool paused, bool loaded, bool loading, int tries) {
    if (game && paused && !loaded && !loading) return 0;
    if (!game && !paused && (loaded || tries == 0)) return 0; // awake already: an idle unload (12 h) stays; a wake asked for ends loaded
    if (loading) return 2;
    return tries >= (game ? PauseTries : WakeTries) ? 3 : 1;
  }
}
// Task 291 (ShareX's capture overlay, full screen for a moment, kept the AI off for hours): the whole rule, no Windows calls
public static class GameRule {
  public const double MinSecs = 10, MinGpu = 3;
  // state 3 = a full-screen Direct3D game, at once. state 2 (a full-screen window): a game only when it is no viewer and no
  // explorer, has been full screen for MinSecs, and uses the card (gpu = percent over half a second; below 0 = could not measure)
  public static bool Is(int state, bool viewer, bool explorer, double fullSecs, double gpu) {
    if (state == 3) return true;
    return state == 2 && !viewer && !explorer && fullSecs >= MinSecs && (gpu < 0 || gpu >= MinGpu);
  }
  // a running game gives the card back only when it is not in front and has not used the card for two checks in a row
  public static bool Release(bool inFront, double gpu, int idleChecks) { return !inFront && gpu >= 0 && gpu < MinGpu && idleChecks >= 2; }
}
public static class Game {
  delegate void WinEventProc(IntPtr hook, uint ev, IntPtr hwnd, int obj, int child, uint thread, uint time);
  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr hwnd; public uint message; public UIntPtr wParam; public IntPtr lParam; public uint time; public int x, y; }
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr mod, WinEventProc proc, uint pid, uint tid, uint flags);
  [DllImport("user32.dll")] static extern int GetMessage(out MSG m, IntPtr h, uint a, uint b);
  [DllImport("user32.dll")] static extern bool PostThreadMessage(uint tid, uint msg, UIntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern UIntPtr SetTimer(IntPtr h, UIntPtr id, uint ms, IntPtr fn);
  [DllImport("user32.dll")] static extern bool KillTimer(IntPtr h, UIntPtr id);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int s);
  [DllImport("shlwapi.dll", CharSet = CharSet.Unicode)] static extern int AssocQueryString(int flags, int str, string assoc, string extra, StringBuilder o, ref uint n);
  const uint FOREGROUND = 3, MINIMIZEEND = 0x17, WM_TIMER = 0x113, WM_CHECK = 0x8001;
  static WinEventProc proc; static uint tid; static UIntPtr t1, t2;
  static int gamePid; static string gameName = ""; static Process gameProc; static int fullPid, idle; static DateTime fullSince; static UIntPtr t3;
  static string exe = "podman.exe", log = null; public static bool DryRun;
  static readonly BlockingCollection<bool> sends = new BlockingCollection<bool>();
  public static string Last = "";
  static void Log(string t) { Last = t; if (log == null) return; try { File.AppendAllText(log, DateTime.Now.ToString("s") + " " + t + Environment.NewLine); } catch {} }
  // Start(engine, log file): one thread that sleeps in GetMessage and wakes only on Windows' window events
  public static void Start(string engine, string logFile) {
    exe = engine; log = logFile;
    new Thread(Sender) { IsBackground = true, Name = "ct-game-send" }.Start();
    var th = new Thread(Loop) { IsBackground = true, Name = "ct-game" }; th.Start();
  }
  // the watcher's loop calls this when degoog's containers may have restarted: the vision service hears the state again
  public static void Again() { if (tid != 0) PostThreadMessage(tid, WM_CHECK, UIntPtr.Zero, IntPtr.Zero); }
  static void Loop() {
    tid = GetCurrentThreadId();
    proc = OnEvent;
    SetWinEventHook(FOREGROUND, FOREGROUND, IntPtr.Zero, proc, 0, 0, 0);
    SetWinEventHook(MINIMIZEEND, MINIMIZEEND, IntPtr.Zero, proc, 0, 0, 0);
    Check(true);
    MSG m;
    while (GetMessage(out m, IntPtr.Zero, 0, 0) > 0) {
      if (m.message == WM_TIMER) { bool held = m.wParam == t3 && t3 != UIntPtr.Zero; if (!held) KillTimer(IntPtr.Zero, m.wParam); Check(false, held); }
      else if (m.message == WM_CHECK) Check(true);
    }
  }
  static void OnEvent(IntPtr hook, uint ev, IntPtr hwnd, int obj, int child, uint thread, uint time) {
    Check(false);
    // a game may go full screen a moment after it comes to the front: look again at 5 and 15 s, then sleep
    if (gamePid == 0) {
      if (t1 != UIntPtr.Zero) KillTimer(IntPtr.Zero, t1); if (t2 != UIntPtr.Zero) KillTimer(IntPtr.Zero, t2);
      t1 = SetTimer(IntPtr.Zero, UIntPtr.Zero, 5000, IntPtr.Zero); t2 = SetTimer(IntPtr.Zero, UIntPtr.Zero, 15000, IntPtr.Zero);
    }
  }
  static string Exe(string a) { var sb = new StringBuilder(1024); uint n = 1024; return AssocQueryString(0, 2, a, "open", sb, ref n) == 0 ? Path.GetFileNameWithoutExtension(sb.ToString()).ToLowerInvariant() : ""; }
  // the programs Windows opens web pages and videos with: full screen there is a video, not a game
  public static bool Viewer(string name) {
    name = (name ?? "").ToLowerInvariant();
    foreach (var a in new[] { "http", "https", ".html", ".mp4", ".mkv", ".webm", ".avi", ".mov" }) if (Exe(a) == name) return true;
    return Registered(name);
  }
  // every browser and video player installed, as Windows lists them (Clients\StartMenuInternet, Clients\Media), read once
  static System.Collections.Generic.HashSet<string> reg;
  static bool Registered(string name) {
    if (reg == null) {
      var h = new System.Collections.Generic.HashSet<string>();
      foreach (var kind in new[] { "StartMenuInternet", "Media" })
        foreach (var root in new[] { Registry.LocalMachine, Registry.CurrentUser }) {
          try {
            using (var k = root.OpenSubKey(@"SOFTWARE\Clients\" + kind))
              if (k != null) foreach (var n in k.GetSubKeyNames()) {
                try {
                  using (var c = k.OpenSubKey(n + @"\shell\open\command")) {
                    var v = c == null ? null : c.GetValue("") as string;
                    if (string.IsNullOrEmpty(v)) continue;
                    v = v.Trim(); v = v.StartsWith("\"") ? v.Substring(1).Split('"')[0] : v.Split(' ')[0];
                    h.Add(Path.GetFileNameWithoutExtension(v).ToLowerInvariant());
                  }
                } catch {}
              }
          } catch {}
        }
      reg = h;
    }
    return reg.Contains(name);
  }
  static string NameOf(int pid) { try { return Process.GetProcessById(pid).ProcessName; } catch { return ""; } }
  // the card's use by one program, percent over half a second (all its engines); -1 = Windows would not say
  static double Gpu(int pid) {
    try {
      var cs = new System.Collections.Generic.List<PerformanceCounter>();
      foreach (var n in new PerformanceCounterCategory("GPU Engine").GetInstanceNames())
        if (n.StartsWith("pid_" + pid + "_")) cs.Add(new PerformanceCounter("GPU Engine", "Utilization Percentage", n, true));
      foreach (var c in cs) c.NextValue();
      Thread.Sleep(500);
      double sum = 0; foreach (var c in cs) { sum += c.NextValue(); c.Dispose(); }
      return sum;
    } catch { return -1; }
  }
  static void Check(bool tell, bool tick = false) {
    int st = 0; try { SHQueryUserNotificationState(out st); } catch {}
    uint pid; GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    string name = NameOf((int)pid);
    bool closed = false;
    if (gamePid != 0) {
      // only the game's own end brings the model back (alt-tabbing out of a running game doesn't)
      if (NameOf(gamePid) == gameName) {
        if (tick) {
          // minimized or behind another window and not using the card for two checks in a row: the card goes back
          double g = Gpu(gamePid); idle = (g >= 0 && g < GameRule.MinGpu) ? idle + 1 : 0;
          if (GameRule.Release((int)pid == gamePid, g, idle)) { Log("game gave the card back: " + gameName + " (gpu " + g.ToString("0.0") + ")"); KillTimer(IntPtr.Zero, t3); t3 = UIntPtr.Zero; gamePid = 0; gameName = ""; gameProc = null; sends.Add(false); return; }
        }
        if (tell) sends.Add(true); return;
      }
      Log("game closed: " + gameName); gamePid = 0; gameName = ""; gameProc = null; closed = true;
      if (t3 != UIntPtr.Zero) { KillTimer(IntPtr.Zero, t3); t3 = UIntPtr.Zero; }
    }
    if (tick) return;
    // how long this program has been full screen (state 2) in a row
    if (st == 2 && pid != 0) { if (fullPid != (int)pid) { fullPid = (int)pid; fullSince = DateTime.UtcNow; } } else fullPid = 0;
    double secs = fullPid != 0 ? (DateTime.UtcNow - fullSince).TotalSeconds : 0, gpu = -1;
    bool viewer = false, expl = name.Equals("explorer", StringComparison.OrdinalIgnoreCase);
    if (st == 2 && name != "") { viewer = Viewer(name); if (!viewer && !expl && secs >= GameRule.MinSecs) gpu = Gpu((int)pid); }
    if ((st == 3 || name != "") && GameRule.Is(st, viewer, expl, secs, gpu)) {
      gamePid = (int)pid; gameName = name; idle = 0; Log("game: " + name + " (state " + st + ", " + secs.ToString("0") + " s full screen, gpu " + gpu.ToString("0.0") + ")"); sends.Add(true);
      t3 = SetTimer(IntPtr.Zero, UIntPtr.Zero, 60000, IntPtr.Zero);
      try { gameProc = Process.GetProcessById(gamePid); gameProc.EnableRaisingEvents = true; gameProc.Exited += (s, e) => Again(); } catch {}
    } else if (tell || closed) sends.Add(false);
  }
  static void Sender() {
    bool? said = null;
    foreach (var on in sends.GetConsumingEnumerable()) {
      if (sends.Count > 0) continue; // only the newest state matters
      if (DryRun) { Log("send " + (on ? "on" : "off")); said = on; continue; }
      try {
        // task 278: the 35B in Basalt gives the card back (pause + unload) and takes it again (wake); task 296: until
        // /health shows it, and a newer state (a game starting meanwhile) takes over at once
        var o = Basalt.Settle(on, () => sends.Count > 0);
        if (said != on || !o.StartsWith("ok")) Log("sent " + (on ? "on" : "off") + ": " + o);
        said = on;
      } catch (Exception e) { Log("send failed: " + e.Message); }
    }
  }
}
// Task 338 (Alex 2026-12-30, after task 314's numbers: refused 0 of 30 touchy questions against 2-3, right on 39 of 40 normal
// ones against 40, same speed): the 35B is the uncensored pack, svpak/Qwen4-35B-A3B-Uncensored-STQ-12GB-16GB-Basalt @ d224cd61
// (sha256 62982666..., benthecarman's v2 edit of 100 attention tensors; no newer 3-bit STQ Basalt pack on 2026-12-30). The API's
// name stays qwen4. stq3.basalt stays on disk: a missing new file, or one that failed to load (failed = the mark it left: the
// same file, by size, is not tried again; a new download is), starts the old one, and the log says so.
public static class ModelRule {
  public const string Want = @"models\Qwen4-35B-A3B-Uncensored-STQ-3.000bpw-16GB.basalt", Old = @"models\stq3.basalt";
  public static string Mark(long size) { return Want + " " + size; }
  public static bool Retry(bool marked, double minutesOld) { return marked && minutesOld > 60; }
  public static string Pick(bool wantThere, long wantSize, string failed) { return wantThere && failed != Mark(wantSize) ? Want : Old; }
  // Task 318.1 found a watcher that adopts a running Basalt never applied a changed config. running = the config the running
  // one was started with (null = unknown: started before this rule): a different one restarts it once, when no answer is
  // being written (in flight 0) and no game holds the card (paused)
  // Task 344: running.json alone was trusted, but a Basalt can be started by code that never writes it (an older watcher
  // relaunching it during a release: 2026-12-30 16:35 ran stq3.basalt while running.json named the new pack). So running.json
  // counts only for the Basalt it was written for: ranAt = the "started" Basalt's /v1/status gave the watcher that launched
  // it (running-at.txt), now = what the running one says. Unknown or another start = stale.
  public static bool Stale(string running, string cfg, string ranAt, string now) { return running != cfg || string.IsNullOrEmpty(ranAt) || ranAt != now; }
  public static string StartedOf(string status) { var m = System.Text.RegularExpressions.Regex.Match(status ?? "", "\"started\":\\s*(\\d+)"); return m.Success ? m.Groups[1].Value : ""; }
  public static bool RestartNow(bool stale, int inFlight, bool paused) { return stale && inFlight == 0 && !paused; }
}
// Task 278: the 35B (Qwen4, STQ 3-bit, Basalt v0.11.0, found/271.md) as degoog's AI and Alex's own chat. ONE Basalt
// process, started here (this watcher starts at logon, so a PC restart brings it back) and started again when it ends
// (its Exited event: no timer; 3 quick ends in 10 min = left off, logged). API on 127.0.0.1:18095, its chat page on
// 127.0.0.1:18096, both behind a key (basalt\key.txt, made once); Tailscale serves both ports on the tailnet only
// (https://<this PC's name>:18096 is the page, never the open internet). Two asks at once, so a long chat never holds up
// a degoog answer. Idle 12 h = it unloads (the card back); the next ask loads it again (~16 s), so not sooner: Alex wants the AI box instant. A game: pause + unload
// (Game.Sender -> Pause), wake when it closes. It starts after ct-vision answers (the text models must be on the card first:
// Basalt takes whatever is free). Log: basalt.txt; Basalt's own log: basalt\serve.log (nothing leaves the PC).
public static class Basalt {
  // Task 318.1: Ver is the engine this file wants; Base is the one that ran without a package install. A newer Ver gets
  // `uv sync --frozen` first (v0.12.0 refuses to start without it); if that fails, the older one that is installed stays.
  public const string Ver = "v0.11.0", Base = "v0.11.0", Api = "http://127.0.0.1:18095", Web = "http://127.0.0.1:18096";
  static string dir, eng = "podman.exe", log, key = "", lastC = "";
  static Process proc; static DateTime started; static string model = "", cfg = ""; static bool stale, loadedOnce, adopted, fresh; static readonly System.Collections.Generic.List<DateTime> ends = new System.Collections.Generic.List<DateTime>();
  static readonly object gate = new object(); static bool off;
  public static string Last = "";
  static void Log(string t) { Last = t; if (log == null) return; try { File.AppendAllText(log, DateTime.Now.ToString("s") + " " + t + Environment.NewLine); } catch {} }
  static string B(string rel) { return Path.Combine(dir, "basalt", rel); }
  static string use = Ver;
  static string Root(string v) { return B(v + @"\basalt-" + v + @"-windows-x64"); }
  static string BinOf(string v) { return Path.Combine(Root(v), @"bin\basalt.exe"); }
  static string Bin { get { return BinOf(use); } }
  // the version to run: Ver once its packages are in (marker synced.txt in its folder); else the older installed one
  public static string Choose() {
    if (string.Equals(Ver, Base)) return Ver; // not Ver == Base: equal constants make the rest unreachable, a warning Add-Type treats as an error (the whole watch then failed, 2026-12-30)
    var marker = Path.Combine(Root(Ver), "synced.txt");
    if (File.Exists(BinOf(Ver))) {
      if (File.Exists(marker)) return Ver;
      var uv = B(@"uv\Scripts\uv.exe");
      var o = File.Exists(uv) ? Run(uv, "sync --frozen --project \"" + Root(Ver) + "\"", null, 900000) : "error: no uv.exe";
      if (LastExit == 0) { File.WriteAllText(marker, DateTime.Now.ToString("s")); return Ver; }
      Log(Ver + ": uv sync --frozen failed, keeping " + Base + ": " + o.Trim());
    }
    return Base;
  }
  static int LastExit = -1;
  // the config Basalt reads (task 271's winner: dflash2, int8 cache; 277: 2 GB RAM kept free); written each start.
  // Task 318 (queue/found/318.md, 3 runs each against the start): 65536 tokens of context cost nothing measurable (speed, first
  // words, SSD, commit, ranking); 131072 was slower. nvfp4 cache, mtp, a 4 GB checkpoint pool, expert-profile-save and v0.12.0
  // won nothing (mtp and v0.12.0 lost: slower, under 1.5 GB commit left), so they stay out. Task 330: "vision": "dynamic" (a key of the
  // model entry in v0.11.0, not of server) lets the 35B read pictures: the chat app and OpenWhispr's screen context send them.
  public static string Config(string model) {
    return "{ \"version\": 2, \"models\": [{ \"model\": \"" + model.Replace("\\", "/") + "\", \"alias\": \"qwen4\", \"gpu\": 0, \"kv\": \"int8\", \"max-context\": 65536, \"drafter\": \"dflash2\", \"max-running\": 2, \"vision\": \"dynamic\", \"ram-reserve-mib\": 2048, \"checkpoint-pool-mib\": 1024, \"idle-unload\": 43200 }], \"server\": { \"host\": \"127.0.0.1\", \"port\": 18095 } }";
  }
  public static void Start(string d, string engine) {
    dir = d; eng = engine; log = Path.Combine(d, "basalt.txt");
    new Thread(() => { try { Boot(); } catch (Exception e) { Log("start failed: " + e.Message); } }) { IsBackground = true, Name = "ct-basalt" }.Start();
  }
  static bool Up() { try { var r = (HttpWebRequest)WebRequest.Create(Api + "/health"); r.Timeout = 2000; using (r.GetResponse()) return true; } catch { return false; } }
  static string Run(string exe, string args, string stdin = null, int wait = 60000) {
    try {
      var psi = new ProcessStartInfo(exe, args) { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true, RedirectStandardInput = stdin != null };
      var p = Process.Start(psi); if (stdin != null) { p.StandardInput.Write(stdin); p.StandardInput.Close(); }
      var o = p.StandardOutput.ReadToEnd() + p.StandardError.ReadToEnd(); p.WaitForExit(wait); LastExit = p.HasExited ? p.ExitCode : -1; return o;
    } catch (Exception e) { LastExit = -1; return "error: " + e.Message; }
  }
  static void Boot() {
    var w = B(ModelRule.Want); var fm = B("model-failed.txt");
    // Alex 2027-01-02 ("why is my uncensored model censoring itself"): one failed load kept the normal model for good, also when
    // the cause had passed (a PC short of memory). A mark over an hour old is dropped: each start of this watcher tries again
    try { if (ModelRule.Retry(File.Exists(fm), (DateTime.Now - File.GetLastWriteTime(fm)).TotalMinutes)) { Log("the last failed load is over an hour old, trying again: " + File.ReadAllText(fm).Trim()); File.Delete(fm); } } catch {}
    long ws = File.Exists(w) ? new FileInfo(w).Length : 0; var failed = File.Exists(fm) ? File.ReadAllText(fm).Trim() : "";
    model = B(ModelRule.Pick(File.Exists(w), ws, failed));
    if (model != w) Log((File.Exists(w) ? ModelRule.Want + " failed to load before (" + failed + ")" : ModelRule.Want + " is missing") + ": starting " + ModelRule.Old);
    else Log("model: " + ModelRule.Want);
    use = Choose();
    if (!File.Exists(Bin) || !File.Exists(model)) { Log("not on this PC: " + Bin); return; }
    var kf = B("key.txt");
    if (!File.Exists(kf)) { var b = new byte[24]; using (var g = System.Security.Cryptography.RandomNumberGenerator.Create()) g.GetBytes(b); File.WriteAllText(kf, BitConverter.ToString(b).Replace("-", "").ToLowerInvariant()); }
    key = File.ReadAllText(kf).Trim();
    cfg = Config(model); File.WriteAllText(B("degoog.json"), cfg);
    // the text models first (at most 5 min: a ct-vision that never comes doesn't keep the AI off)
    for (int i = 0; i < 60; i++) { if (Run(eng, "exec ct-vision python3 -c \"import urllib.request as u;u.urlopen('http://127.0.0.1:8077/health',timeout=3)\"").Trim() == "") break; Thread.Sleep(5000); }
    if (!Adopt()) Launch();
    else adopted = true; // Mind's first status read decides whether it runs this config (task 344)
    Serve();
    new Thread(Mind) { IsBackground = true, Name = "ct-basalt-mind" }.Start();
  }
  // task 338: every 10 s: a changed config restarts an adopted Basalt once it is idle; the new pack failing to load (its load
  // asked for gives an error, or Basalt ends before it ever loaded it: Ended) falls back to the old one
  static void Mind() {
    while (true) {
      Thread.Sleep(10000);
      try {
        if (off || key == "") continue;
        var st = Get("/v1/status"); if (st == null) continue;
        var now = ModelRule.StartedOf(st); var af = B("running-at.txt");
        if (fresh && now != "") { fresh = false; try { File.WriteAllText(af, now); } catch {} } // the one this watcher launched
        if (adopted && now != "") {
          adopted = false; var rf = B("running.json");
          stale = ModelRule.Stale(File.Exists(rf) ? File.ReadAllText(rf) : null, cfg, File.Exists(af) ? File.ReadAllText(af).Trim() : null, now);
          if (stale) Log("the running Basalt was not started with this config (" + B("degoog.json") + "): restarting it once no answer is being written");
          else Log("the running Basalt runs this config");
        }
        bool paused = Flag(st, "asleep") || Flag(st, "external_sleep"); var h = Health(); if (h != null) paused = paused || Flag(h, "paused");
        if (Flag(st, "loaded")) loadedOnce = true;
        else if (!loadedOnce && !paused && !Flag(st, "loading") && model == B(ModelRule.Want)) {
          try { Post("/v1/load", "{}"); }
          catch (WebException e) { if (e.Response != null && !Body(e).Contains("busy")) { Fail("load: " + e.Message + " " + Body(e)); continue; } }
        }
        if (stale) {
          var m = System.Text.RegularExpressions.Regex.Match(st, "\"in_flight\":\\s*(\\d+)");
          int inFlight = m.Success ? int.Parse(m.Groups[1].Value) : 1;
          if (ModelRule.RestartNow(stale, inFlight, paused)) { stale = false; Restart("config changed"); }
        }
      } catch (Exception e) { Log("mind: " + e.Message); }
    }
  }
  static string Body(WebException e) { try { using (var rd = new StreamReader(e.Response.GetResponseStream())) return rd.ReadToEnd(); } catch { return ""; } }
  static string Get(string path) {
    try { var r = (HttpWebRequest)WebRequest.Create(Api + path); r.Timeout = 5000; r.Headers["Authorization"] = "Bearer " + key; using (var x = r.GetResponse()) using (var rd = new StreamReader(x.GetResponseStream())) return rd.ReadToEnd(); } catch { return null; }
  }
  // the new pack failed: mark it (by size), write the old one's config and start Basalt fresh on it
  static void Fail(string why) {
    var w = B(ModelRule.Want);
    try { File.WriteAllText(B("model-failed.txt"), ModelRule.Mark(File.Exists(w) ? new FileInfo(w).Length : 0)); } catch {}
    model = B(ModelRule.Old); cfg = Config(model); File.WriteAllText(B("degoog.json"), cfg); stale = false;
    Restart(ModelRule.Want + " failed to load (" + why.Trim() + "): starting " + ModelRule.Old);
  }
  // already serving (this watcher restarted for a release): watch the one started first, the launcher (basalt.exe ->
  // its Python server -> the engine, also basalt.exe, which ends and comes back on a wake)
  static bool Adopt() {
    if (!Up()) return false;
    Process first = null;
    foreach (var p in Process.GetProcessesByName("basalt")) try { if (first == null || p.StartTime < first.StartTime) first = p; } catch {}
    if (first != null) { Watch(first); Log("already running (pid " + first.Id + ")"); }
    Game.Again(); // task 296: a server taken over as it is (maybe paused for a game that has ended) hears the state too
    return true;
  }
  static void Watch(Process p) { lock (gate) { proc = p; started = DateTime.Now; } try { p.EnableRaisingEvents = true; p.Exited += (s, e) => Ended(p); } catch {} }
  static void Launch() {
    lock (gate) {
      if (off) return;
      try { File.Copy(B("degoog.json"), B("running.json"), true); File.Delete(B("running-at.txt")); } catch {} // task 338: the config this Basalt starts with
      loadedOnce = false; fresh = true; adopted = false; // task 344: Mind records this Basalt's start (running-at.txt)
      var sl = B("serve.log"); try { if (File.Exists(sl) && new FileInfo(sl).Length > 5000000) File.Delete(sl); } catch {}
      // task 296: Basalt writes its log to the file itself (cmd's >>), never through a pipe of this watcher: a watcher
      // restarted for a release left the adopted Basalt with a dead pipe, and every wake then died on its first print
      // (game.txt "connection was closed unexpectedly", the AI kept paused for hours)
      var cmd = "\"\"" + Bin + "\" serve --config \"" + B("degoog.json") + "\" --web-port 18096 --api-key " + key + " >> \"" + sl + "\" 2>&1 <nul\"";
      var psi = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "cmd.exe"), "/d /s /c " + cmd) { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Path.GetDirectoryName(Bin) };
      psi.EnvironmentVariables["PATH"] = B("dll") + ";" + Environment.GetEnvironmentVariable("PATH");
      // not this watcher's BelowNormal (it answers a person): a child of a BelowNormal process starts BelowNormal, so the
      // watcher is Normal for the moment cmd and Basalt start
      var me = Process.GetCurrentProcess(); var was = me.PriorityClass;
      try { me.PriorityClass = ProcessPriorityClass.Normal; } catch {}
      Process p;
      try { p = Process.Start(psi); try { p.PriorityClass = ProcessPriorityClass.Normal; } catch {} Thread.Sleep(2000); }
      finally { try { me.PriorityClass = was; } catch {} }
      Watch(p); Log("started (pid " + p.Id + ")");
    }
    Game.Again(); // a game running now: it pauses at once
  }
  static void Ended(Process p) {
    lock (gate) {
      if (p != proc) return;
      int code = -1; try { code = p.ExitCode; } catch {}
      if (!loadedOnce && model == B(ModelRule.Want) && (DateTime.Now - started).TotalMinutes < 15) {
        new Thread(() => Fail("Basalt ended (exit " + code + ") before it loaded the model")) { IsBackground = true }.Start(); return;
      }
      var now = DateTime.Now; ends.Add(now); ends.RemoveAll(t => (now - t).TotalMinutes > 10);
      if (ends.Count >= 3) { off = true; Log("ended " + ends.Count + " times in 10 min (exit " + code + "): left off until the watcher starts again; see basalt\\serve.log"); return; }
      Log("ended (exit " + code + "): starting again");
    }
    if (!Adopt()) Launch();
  }
  // this watcher's loop, each wake: degoog's container gets the key (once per container start; it lives in the data folder)
  public static void Container(string c) {
    if (string.IsNullOrEmpty(c) || key == "" || c == lastC) return;
    var o = Run(eng, "exec -i " + c + " sh -c \"cat > /app/data/plugins/clean-titles/basalt.key\"", key);
    if (o.Trim() == "") lastC = c; else Log("key to " + c + ": " + o.Trim());
  }
  // the chat page on the tailnet: Basalt's page calls its API on the same name at :18095, so both are served
  static void Serve() {
    var ts = Run("tailscale.exe", "serve status");
    foreach (var port in new[] { "18096", "18095" })
      if (!ts.Contains(":" + port)) Log("tailscale " + port + ": " + Run("tailscale.exe", "serve --bg --https=" + port + " http://127.0.0.1:" + port).Trim().Split('\n')[0]);
  }
  static string Post(string path, string body) {
    var r = (HttpWebRequest)WebRequest.Create(Web + path); r.Method = "POST"; r.ContentType = "application/json"; r.Timeout = 120000;
    r.Headers["Authorization"] = "Bearer " + key;
    var b = Encoding.UTF8.GetBytes(body); using (var s = r.GetRequestStream()) s.Write(b, 0, b.Length);
    using (var x = r.GetResponse()) using (var rd = new StreamReader(x.GetResponseStream())) return rd.ReadToEnd();
  }
  // /health: null = not answering
  static string Health() { try { var r = (HttpWebRequest)WebRequest.Create(Api + "/health"); r.Timeout = 5000; using (var x = r.GetResponse()) using (var rd = new StreamReader(x.GetResponseStream())) return rd.ReadToEnd(); } catch { return null; } }
  static bool Flag(string h, string k) { return System.Text.RegularExpressions.Regex.IsMatch(h, "\"" + k + "\":\\s*true"); }
  // task 296: on = a game (refuse new asks and unload; asks already running finish first: "busy"), off = wake + load.
  // Kept until /health shows it (WakeRule); newer() = a newer state is waiting: it takes over
  public static string Settle(bool on, Func<bool> newer) {
    if (key == "") return "ok (not started)";
    var t0 = DateTime.Now; string last = ""; int tries = 0, waits = 0;
    while (true) {
      if (newer()) return "ok (a newer state came)";
      var h = Health();
      if (h == null) return "ok (not running)"; // a start or a restart hears the state again (Launch, Adopt: Game.Again)
      int n = WakeRule.Next(on, Flag(h, "paused"), Flag(h, "loaded"), Flag(h, "loading"), tries);
      if (n == 2 && ++waits > 100) { waits = 0; tries++; n = WakeRule.Next(on, Flag(h, "paused"), Flag(h, "loaded"), false, tries); }
      if (n == 0) return "ok " + (on ? "paused" : "awake") + " in " + (DateTime.Now - t0).TotalSeconds.ToString("0") + " s" + (tries > 1 ? " (" + tries + " asks; last: " + last + ")" : "");
      if (n == 2) { Thread.Sleep(3000); continue; }
      if (n == 3) { Restart("still " + (on ? "not paused" : "paused") + " after " + tries + " asks (" + last + ")"); return "restarted: " + last; }
      tries++;
      try { last = on ? Post("/pause", "{\"unload\": true}") : Post("/wake", "{}"); if (!on) last = Post("/v1/load", "{}"); }
      catch (WebException e) { last = e.Message; try { if (e.Response != null) using (var rd = new StreamReader(e.Response.GetResponseStream())) last += " " + rd.ReadToEnd(); } catch {} }
      catch (Exception e) { last = e.Message; }
      if (tries > 1 || last.Contains("busy")) Thread.Sleep(3000);
    }
  }
  // task 296: stop Basalt (its whole tree, and whatever still listens on its port) and start it fresh; counts as an end
  // (3 in 10 min = left off: the box then says the AI isn't available)
  static void Restart(string why) {
    Process p; lock (gate) { p = proc; proc = null; } // its Exited (Ended) sees it is no longer the one watched
    Log(why + ": starting it fresh");
    if (p != null) Run("taskkill.exe", "/T /F /PID " + p.Id);
    for (int i = 0; i < 20 && Up(); i++) Thread.Sleep(1000);
    foreach (var l in Run("netstat.exe", "-ano -p tcp").Split('\n')) {
      var f = l.Trim().Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
      if (f.Length == 5 && (f[1] == "127.0.0.1:18095" || f[1] == "127.0.0.1:18096") && f[3] == "LISTENING") Run("taskkill.exe", "/T /F /PID " + f[4]);
    }
    for (int i = 0; i < 20 && Up(); i++) Thread.Sleep(1000);
    lock (gate) {
      var now = DateTime.Now; ends.Add(now); ends.RemoveAll(t => (now - t).TotalMinutes > 10);
      if (ends.Count >= 3) { off = true; Log("ended " + ends.Count + " times in 10 min: left off until the watcher starts again; see basalt\\serve.log"); return; }
    }
    Launch();
  }
}
// The one app's speech (wip/files/voice.py: hears and speaks on 127.0.0.1:18097, 23 MB until asked). Set up by the installer
// (voice\ready is written once it has heard itself); started here, started again when it ends (a newer voice.py ends it by
// itself), and it ends with this watcher. Three ends within 2 min of a start = left off until the next start of the watcher.
public static class Voice {
  public static void Start(string d) {
    new Thread(() => {
      string v = Path.Combine(d, "voice"), f = Path.Combine(v, "voice.py"), py = Path.Combine(d, @"tools\python\python\pythonw.exe"); int bad = 0;
      while (bad < 3) {
        if (!File.Exists(Path.Combine(v, "ready")) || !File.Exists(py)) { Thread.Sleep(60000); continue; }
        var t0 = DateTime.Now;
        try {
          var p = Process.Start(new ProcessStartInfo(py, "\"" + f + "\" serve \"" + v + "\" " + Process.GetCurrentProcess().Id) { UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = v });
          try { p.PriorityClass = ProcessPriorityClass.Normal; } catch {} // not this watcher's BelowNormal: it answers a person
          p.WaitForExit();
        } catch {}
        bad = (DateTime.Now - t0).TotalMinutes < 2 ? bad + 1 : 0;
        Thread.Sleep(3000);
      }
      try { File.AppendAllText(Path.Combine(d, "basalt.txt"), DateTime.Now.ToString("s") + " voice: ended 3 times at once, left off until the next start" + Environment.NewLine); } catch {}
    }) { IsBackground = true, Name = "ct-voice" }.Start();
  }
}
}
"@
try { Add-Type -TypeDefinition $gameCs -ErrorAction Stop; [Ct.Game]::Start($ENG, (Join-Path $d 'game.txt')) } catch { WLog "game watch: $($_.Exception.Message)" }
try { [Ct.Basalt]::Start($d, $ENG) } catch { WLog "basalt: $($_.Exception.Message)" }
try { [Ct.Voice]::Start($d) } catch { WLog "voice: $($_.Exception.Message)" }
# task 277/278: Linux gets 4 GB (the text models and degoog use 2.9 GB), so Windows keeps 2 GB more for the 35B; from WSL's next start
try { $wc = Join-Path $env:USERPROFILE '.wslconfig'; if (Test-Path $wc) { $t = [IO.File]::ReadAllText($wc); if ($t -match '(?m)^memory=6GB\s*$') { [IO.File]::WriteAllText($wc, ($t -replace '(?m)^memory=6GB', 'memory=4GB')); WLog 'wslconfig: memory=4GB from the next start' } } } catch {}
function Container {
  # audit M18: one call (volume filter), the inspect scan only as fallback (same as the job's Get-Degoog; this is a string, so its own copy)
  try { $c = docker ps -q --filter volume=/app/data 2>$null | Select-Object -First 1
    if (-not $c) { $c = docker ps -q 2>$null | Where-Object { (docker inspect $_ --format '{{range .Mounts}}{{.Destination}} {{end}}' 2>$null) -match '/app/data' } | Select-Object -First 1 }
    $c } catch { $null }
}
# task runner-killed: ends a program when a file is written (a .NET handler: a PowerShell one can't run while ReadLine blocks)
try { Add-Type -ErrorAction Stop -TypeDefinition @"
using System; using System.IO; using System.Diagnostics;
namespace Ct {
public class FileWake : IDisposable {
  FileSystemWatcher w; Process p; public bool Woken;
  public FileWake(string path, Process proc) {
    p = proc;
    w = new FileSystemWatcher(Path.GetDirectoryName(path), Path.GetFileName(path));
    w.NotifyFilter = NotifyFilters.LastWrite | NotifyFilters.FileName | NotifyFilters.Size;
    FileSystemEventHandler h = (o, e) => { Woken = true; try { if (!p.HasExited) p.Kill(); } catch {} };
    w.Changed += h; w.Created += h;
    w.EnableRaisingEvents = true;
  }
  public void Dispose() { w.EnableRaisingEvents = false; w.Dispose(); }
}
}
"@ } catch { WLog "file wake: $($_.Exception.Message)" }
# Runs a program and returns its first line of output (blocks until it prints one or ends)
# $watch (task runner-killed): a file whose write ends the wait (null line, $script:woken = true). The program in the container can't
# see Windows' files, so a time written to next-run.txt during the sleep (a runner killed from outside) would wait for the next wake;
# the OS tells us of the write, nothing is polled
function First-Line($exe, $argline, $watch) {
  $script:woken = $false
  $psi = New-Object Diagnostics.ProcessStartInfo $exe, $argline
  $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.CreateNoWindow = $true
  $p = [Diagnostics.Process]::Start($psi)
  $w = $null
  if ($watch) { try { $w = New-Object Ct.FileWake $watch, $p } catch {} }
  $line = $p.StandardOutput.ReadLine()
  try { if (-not $p.HasExited) { $p.Kill() } } catch {}
  if ($w) { if ($w.Woken) { $script:woken = $true }; try { $w.Dispose() } catch {} }
  $line
}
# degoog isn't running: sleep until docker reports a container start (if docker itself isn't up yet, it comes up
# with Windows: look again in 30 s)
function Wait-Container { if ($null -eq (First-Line $ENG 'events --filter type=container --filter event=start')) { Start-Sleep -Seconds 30 } }
# What's waiting to be sent right now (pc.json rev; "" = nothing); $null when it can't be read
function Rev($c) { try { $r = Timed $ENG "exec $c cat $DIRC/pc.json" 60; if ($r.code -eq -1) { return $null }; $t = [string]$r.out; if ($t.Trim()) { return [string](($t | ConvertFrom-Json).rev) }; return '' } catch {}; $null }
function Ms-Until-Timer {
  $f = Join-Path $d 'next-run.txt'
  if (-not (Test-Path $f)) { return 0 }
  try { $ms = [int64](([datetime](Get-Content $f -Raw).Trim()) - (Get-Date)).TotalMilliseconds; return [math]::Max(1, $ms) } catch { return 0 }
}
$sinceF = Join-Path $d 'ntfy-since.txt'
$since = if (Test-Path $sinceF) { (Get-Content $sinceF -Raw).Trim() } else { '' }
$handled = $null
$sha = Main-Sha
$mode = 'start'   # first: catch up on anything that came while the PC was off
WLog "watcher started (main $sha)"
while ($true) {
  try {
    $c = Container
    if (-not $c) { Wait-Container; continue }
    try { [Ct.Game]::Again() } catch {}
    try { [Ct.Basalt]::Container($c) } catch {}
    if (-not (Test-Path $wjs)) { Get-Files $sha; if (-not (Test-Path $wjs)) { Start-Sleep -Seconds 60; continue } }
    docker cp $wjs "${c}:/tmp/ct-wait.js" 2>$null | Out-Null
    # nothing counts as handled when the watcher starts: reports still waiting from before are sent (one try per start)
    if ($null -eq $handled) { $handled = '' }
    $h = if ($handled) { $handled } else { '-' }; $s = if ($since) { $since } else { '-' }
    $t0 = Get-Date
    $line = First-Line $ENG "exec $c bun /tmp/ct-wait.js $DIRC $TOPIC $s $h $(Ms-Until-Timer) $mode" (Join-Path $d 'next-run.txt')
    $ev = $null; try { $ev = $line | ConvertFrom-Json } catch {}
    if (-not $ev) {
      # degoog restarted (an install) or the exec failed: look again; a quick failure waits a little first
      if ($script:woken) { WLog 'next-run.txt written: looking again'; continue }
      if (((Get-Date) - $t0).TotalSeconds -lt 10) { Start-Sleep -Seconds 10 }
      continue
    }
    WLog "woke: $($ev.kind)"
    # task 346: one netstat per wake; a line only when the socket count is unusually high (CT_SOCK_MAX lowers the limit for a test)
    try { $lim = if ($env:CT_SOCK_MAX) { [int]$env:CT_SOCK_MAX } else { 3000 }; $ns = Timed 'netstat.exe' '-ano' 20; if ($ns.code -eq 0) { $sl = Sock-Top ($ns.out -split "`r?`n") $lim; if ($sl) { WLog $sl } } } catch {}
    if ($ev.kind -eq 'update') { $since = [string]$ev.id; Set-Content -Path $sinceF -Value $since }
    # NEXT task 10: the control chat sent 'signin [<code>]' on the ntfy topic: the code goes to the sign-in helper; the
    # job then checks the sign-in (Check-Signin) and refreshes the note (a fresh URL) or clears it
    if ($ev.kind -eq 'signin') {
      $since = [string]$ev.id; Set-Content -Path $sinceF -Value $since
      # task 111 (audit B2): the topic is public and the control chat holds no secret to sign with, so a 'signin' is
      # only believed while it makes sense: a code only in the shape the sign-in page shows (xxxx#yyyy), only while the
      # helper's URL (signin-url.txt) exists (it waits up to 24 h), one code per URL (the helper deletes the URL file when it
      # takes the code); a bare 'signin' (fresh URL) at most once in 5 min. What's left (a stranger who read the URL from
      # the feed and signs in as themselves) meets the account guard in Check-Signin: another account is signed out again.
      $swF = Join-Path $d 'signin-wake.txt'; $suF = Join-Path $d 'signin-url.txt'
      $codeOk = $ev.code -and ([string]$ev.code -match '^[\w-]{6,200}#[\w-]{6,200}$') -and (Test-Path $suF)
      $bareOk = -not $ev.code -and (-not (Test-Path $swF) -or (((Get-Date) - (Get-Item $swF).LastWriteTime).TotalMinutes -gt 5))
      if ($codeOk) { Set-Content -Path (Join-Path $d 'signin-code.txt') -Value ([string]$ev.code) }
      if ($codeOk -or $bareOk) { Set-Content -Path $swF -Value (Get-Date -Format o) } else { WLog 'signin message ignored (no waiting sign-in URL, a malformed code or too soon)' }
    }
    # an install may restart degoog now, or this run leaves it out and the next quiet 10 min bring it (mode due)
    $game = Busy; $quiet = $ev.idle -and -not $game
    if ($ev.kind -eq 'idle' -and $game) { Start-Sleep -Seconds 60; continue }
    # NEXT task 45: an unreadable main commit is '' (main by name), never the last one seen (that froze installs)
    $sha = Main-Sha
    Net-Watch ($script:mainWhy -ne '' -or $env:CT_NET_FORCE -eq '1')
    $pre = Rev $c
    if ($quiet) { $mode = 'wait' } else { $mode = 'due'; $env:CT_BUSY = '1' }
    Run-Job $sha
    $env:CT_BUSY = $null
    # handled = what was waiting after this run (a send that failed doesn't wake it again until a new ⚑); a timer
    # the job didn't move forward is dropped, so neither can repeat in a loop
    # (taken from BEFORE the run: a ⚑ saved during the run, or one left out to fit, has a new rev and wakes it at once)
    if ($null -ne $pre) { $handled = $pre } elseif ($ev.kind -eq 'reports') { $handled = [string]$ev.rev }
    if ($ev.kind -eq 'timer' -and (Ms-Until-Timer) -le 1) { Remove-Item (Join-Path $d 'next-run.txt') -ErrorAction SilentlyContinue }
    # this watcher changed with that version: hand over to the new copy
    if ((Get-FileHash -LiteralPath $self).Hash -ne $selfHash) {
      WLog 'watcher updated: restarting it'
      $mx.ReleaseMutex()
      $exe = if (Test-Path (Join-Path $d 'headless-ok.txt')) { 'conhost.exe' } else { 'powershell.exe' }
      $al = "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$self`""
      if ($exe -eq 'conhost.exe') { $al = "--headless powershell.exe $al" }
      Start-Process $exe -ArgumentList $al -WindowStyle Hidden
      exit
    }
  } catch { WLog "error: $($_.Exception.Message)"; Start-Sleep -Seconds 30 }
}
'@

$tried = Join-Path $dir 'tried.txt'
# When this job wants to run again by itself (a failed install: in an hour; the AI still building: 10, 20, 40... min):
# the watcher sleeps until then (ct-wait.js timer), no checking in between
$nextF = Join-Path $dir 'next-run.txt'
function NextRun($when) { Set-Content -Path $nextF -Value ([datetime]$when).AddSeconds(5).ToString('o') }
# The watcher in place: its file (this version's copy), a Startup-folder shortcut (your user, no admin), running now,
# and the old every-minute task gone. If that task was made from an admin terminal this user can't remove it: it then
# starts a launcher that does nothing, and one notification asks to run the setup line once in an admin PowerShell.
function Setup-Watcher {
  try {
    $wf = Join-Path $dir 'watcher.ps1'
    $changed = -not (Test-Path $wf) -or ([IO.File]::ReadAllText($wf)) -ne $watcher
    if ($changed) { [IO.File]::WriteAllText($wf, $watcher, (New-Object Text.UTF8Encoding $true)) }
    # run from setup (not by the watcher): an older running copy is ended, so the new one starts below
    if ($changed -and -not $env:CT_WATCHER) { Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'clean-titles\\watcher\.ps1' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep -Seconds 1 }
    $old = Get-ScheduledTask -TaskName 'degoog clean-titles update' -ErrorAction SilentlyContinue
    $hk = Join-Path $dir 'headless-ok.txt'
    if ($old -and ($old.Actions | Select-Object -First 1).Execute -match 'conhost') { Set-Content -Path $hk -Value ok }
    $al = "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$wf`""
    $exe = 'powershell.exe'; if (Test-Path $hk) { $exe = 'conhost.exe'; $al = "--headless powershell.exe $al" }
    $lnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'degoog clean-titles watcher.lnk'
    $sh = New-Object -ComObject WScript.Shell
    $cur = if (Test-Path $lnk) { $sh.CreateShortcut($lnk) } else { $null }
    if (-not $cur -or $cur.Arguments -ne $al) { $k = $sh.CreateShortcut($lnk); $k.TargetPath = (Join-Path $env:WINDIR "System32\$exe"); $k.Arguments = $al; $k.WindowStyle = 7; $k.Save() }
    if (-not $env:CT_WATCHER) {
      $m = $null
      if ([Threading.Mutex]::TryOpenExisting('Local\degoog-clean-titles-watcher', [ref]$m)) { $m.Dispose() } else { Start-Process $exe -ArgumentList $al -WindowStyle Hidden }
    }
    if ($old) {
      # the task's own run only empties its launcher; the watcher's first job run removes the task, from outside it
      [IO.File]::WriteAllText((Join-Path $dir 'update.ps1'), "# replaced by the watcher (watcher.ps1); this does nothing`r`n", (New-Object Text.UTF8Encoding $true))
      if ($env:CT_WATCHER) { try { Unregister-ScheduledTask -TaskName 'degoog clean-titles update' -Confirm:$false -ErrorAction Stop; Log "$(Get-Date -Format s) old every-minute task removed: the watcher does it all now" }
      catch {
        $nf = Join-Path $dir 'task-nag.txt'
        if (-not (Test-Path $nf) -or (Get-Item $nf).LastWriteTime -lt (Get-Date).AddHours(-20)) {
          Set-Content -Path $nf -Value (Get-Date -Format s)
          Log "$(Get-Date -Format s) the old every-minute task can't be removed by this user: $($_.Exception.Message)"
          Notify "an old every-minute task on the PC needs admin rights to remove (the new watcher already runs). Say 'remove the old task' in the degoog control chat." 'oldtask'
        }
      } }
    } else { Clear-Note 'oldtask' }
    Clear-Note 'watcher'
  } catch { Log "watcher setup failed $(Get-Date -Format s): $($_.Exception.Message)"; Notify "the PC's update watcher couldn't be set up, so releases won't install. Say 'fix the watcher' in the degoog control chat." 'watcher' }
}
# task 141 (audit M19): the repo reader (Read-Main, Git-Out, Repo-Dir, Git-Exe, Http-Text) lives in pc-lib.ps1, which the
# watcher fetches with this job at the same commit. Started by hand or by an older watcher: fetched here (raw, else API).
$libF = Join-Path $dir 'pc-lib.ps1'; $libRef = if ($env:CT_MAIN) { $env:CT_MAIN } else { 'main' }
$libHave = if (Test-Path "$libF.sha") { (Get-Content "$libF.sha" -Raw).Trim() } else { '' }
if (-not (Test-Path $libF) -or -not $env:CT_MAIN -or $libHave -ne $libRef) {
  foreach ($u in "https://raw.githubusercontent.com/acqcath/scripts/$libRef/degoog/pc-lib.ps1", "https://api.github.com/repos/acqcath/scripts/contents/degoog/pc-lib.ps1?ref=$libRef") {
    try {
      $lb = [string](Invoke-RestMethod $u -Headers @{ Accept = 'application/vnd.github.raw'; 'User-Agent' = 'degoog-clean-titles-updater' } -UseBasicParsing -TimeoutSec 30)
      if ($lb -match 'function Read-Main') { [IO.File]::WriteAllText($libF, $lb, (New-Object Text.UTF8Encoding $true)); Set-Content -Path "$libF.sha" -Value $libRef; break }
    } catch { Log "$(Get-Date -Format s) pc-lib.ps1 from $(([uri]$u).Host) failed: $($_.Exception.Message)" }
  }
}
try { . $libF } catch { Log "$(Get-Date -Format s) pc-lib.ps1 could not be loaded: $($_.Exception.Message)" }
# To degoog on every wake (no timer), as needs.json in the plugin folder: the PC's notes (Notify), this job's last lines, and what
# waiting tasks wait for (the runner's waits.json), which degoog's server checks against its status and wakes the PC when met.
# Task oneapp-wall-on: degoog's side of the wall (server/11b-wall.js) reads wall.json and wall-proof.json from its plugin folder; they live
# in C:\ProgramData\ctwall\state on the PC. Copied in like needs.json; a file missing on the PC is removed there (no proof = off). The waiting
# requests go in as wall-pending.json; a yes from the page (walltake: handed over once, the queue is emptied as it is read) becomes the
# approve\<id> file wall.ps1 -Mode Approve makes. Never runs wall.ps1 and never makes the account or the folder.
function Push-Wall($c) {
  try {
    $root = Join-Path $env:ProgramData 'ctwall'; $st = Join-Path $root 'state'; $pd = '/app/data/plugins/clean-titles'
    # leaktest.js puts {"testing":true} there for its own run: leave it alone
    if ((docker exec $c sh -c "cat $pd/wall.json 2>/dev/null" 2>$null | Out-String) -match '"testing"') { return }
    foreach ($n in 'wall.json', 'wall-proof.json') {
      $src = Join-Path $st $n
      if (Test-Path $src) { docker cp $src "${c}:$pd/$n" | Out-Null } else { docker exec $c rm -f "$pd/$n" | Out-Null }
    }
    $pend = Join-Path $root 'pending'; $appr = Join-Path $root 'approve'
    if (Test-Path $appr) {
      $ids = @(); try { $ids = @(((Bridge $c walltake).out | ConvertFrom-Json).ids) } catch {}
      foreach ($id in $ids) {
        if ("$id" -notmatch '^[0-9a-f]{12}$') { continue }
        $pf = Join-Path $pend "$id.json"
        if (Test-Path $pf) { New-Item -ItemType File -Force (Join-Path $appr "$id") | Out-Null; Remove-Item -Force $pf -ErrorAction SilentlyContinue; Log "$(Get-Date -Format s) wall: approved $id from the page" }
      }
    }
    $list = @(); if (Test-Path $pend) { $list = @(Get-ChildItem $pend -Filter *.json -ErrorAction SilentlyContinue | Select-Object -First 20 | ForEach-Object { try { $x = Get-Content $_.FullName -Raw -Encoding UTF8 | ConvertFrom-Json; @{ id = "$($x.id)"; kind = "$($x.kind)"; request = "$($x.request)" } } catch {} }) }
    $f = Join-Path $env:TEMP 'ct-wall-pending.json'
    [IO.File]::WriteAllText($f, (ConvertTo-Json -InputObject @($list) -Compress -Depth 3), (New-Object Text.UTF8Encoding $false))
    docker cp $f "${c}:$pd/wall-pending.json" | Out-Null; Remove-Item -Force $f -ErrorAction SilentlyContinue
  } catch { Log "$(Get-Date -Format s) wall push: $($_.Exception.Message)" }
}
function Push-Needs {
  try {
    # podman-start.ps1 (sign-in start) leaves "...; failed: <what>" when containers didn't come up: a note until it's fine
    $pl = Join-Path $dir 'podman-start.txt'
    if ((Test-Path $pl) -and ((Get-Content $pl -Raw) -match 'failed: (\S.*)')) { Notify "after the PC started, $($Matches[1].Trim()) didn't come up. Say 'podman start failed' in the degoog control chat." 'podman' } else { Clear-Note 'podman' }
    $pc = @(); if (Test-Path $pcNeedsF) { $pc = @(Get-Content $pcNeedsF -Encoding UTF8 | Where-Object { $_ } | ForEach-Object { $p = $_ -split "`t", 3; if ($p.Count -eq 3) { "$($p[1]) $($p[2])" } }) }
    $c = Get-Degoog
    if (-not $c) { return }
    $f = Join-Path $env:TEMP 'ct-needs.json'
    $ll = @(); if (Test-Path $jobLineF) { $ll = @(Get-Content $jobLineF -Encoding UTF8 | Where-Object { $_ } | Select-Object -Last 8 | ForEach-Object { "$_" }) }   # v219: job.lanes on the feed
    $waits = @(); $wf = Join-Path $dir 'runner\waits.json'; if (Test-Path $wf) { try { $waits = @(Get-Content $wf -Raw -Encoding UTF8 | ConvertFrom-Json | ForEach-Object { $_ } | Where-Object { $_.n } | ForEach-Object { @{ n = "$($_.n)"; when = "$($_.when)" } }) } catch {} }
    [IO.File]::WriteAllText($f, (@{ waits = @($waits); pc = @($pc); lanes = @($ll); at = (Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json -Compress -Depth 3), (New-Object Text.UTF8Encoding $false))
    docker cp $f "${c}:/app/data/plugins/clean-titles/needs.json" | Out-Null; Remove-Item -Force $f -ErrorAction SilentlyContinue
    Log "$(Get-Date -Format s) needs on degoog: $($pc.Count) from the PC"
    Push-Wall $c
  } catch { Log "$(Get-Date -Format s) needs push: $($_.Exception.Message)" }
}
# After every job run (each install, each report saved or sent): the server posts its status to the ntfy feed Claude
# reads; if that post fails from inside the container, the job posts the same text from Windows and logs both
# reasons (v111: v108-v110 installed and the feed stayed silent, with nothing logged anywhere)
function PostStatus {
  try {
    $c = Get-Degoog
    if (-not $c) { return }
    $raw = (Bridge $c status 'push=1').out
    $s = $null; try { $s = $raw | ConvertFrom-Json -ErrorAction Stop } catch {}
    if (-not $s) { Log "$(Get-Date -Format s) status post: unreadable reply: $(Short $raw)"; return }
    if ($s.ok -or -not $s.txt) { return }
    Log "$(Get-Date -Format s) status post from degoog failed: $($s.why); posting it from Windows"
    # task 111: the server signs the text (its private key never leaves the container); the PC only carries it
    $body = [string]$s.signed
    if (-not $body) { Log "$(Get-Date -Format s) status post: the server sent no signed text, nothing posted (an unsigned post would be dropped)"; return }
    try { Invoke-RestMethod -Method Post -Uri 'https://ntfy.sh/degoog-ct-status-8ad2948359f5' -Body ([Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 15 | Out-Null }
    catch { Log "$(Get-Date -Format s) status post from Windows failed too: $($_.Exception.Message)" }
  } catch { Log "$(Get-Date -Format s) status post: $($_.Exception.Message)" }
}
# What a wake did or why not: in job.txt and, the last 8, on the status feed as job.lanes (Push-Needs), so a gap is readable from the dg chat
$jobLineF = Join-Path $dir 'lanes-log.txt'
function Job-Line($line) {
  $l = "$(Get-Date -Format s) $line"; Log $l
  try { $k = @(); if (Test-Path $jobLineF) { $k = @(Get-Content $jobLineF -Encoding UTF8 | Where-Object { $_ }) }; $k = @($k) + $l; Set-Content -Path $jobLineF -Value @($k | Select-Object -Last 8) -Encoding UTF8 } catch {}
}
# NEXT task 45: a stop that used to be silent (an early return, an error) writes a job.lanes line, once per reason per
# channel ('runner', 'install', 'main'), so job.lanes can't go quiet while the job keeps running; the same reason again
# goes to job.txt only (the feed keeps 8 lines). Clear-Stop once that channel worked, so a recurrence shows again.
function Stop-Log($key, $why) {
  $f = Join-Path $dir "stop-$key.txt"; $last = ''; try { if (Test-Path $f) { $last = (Get-Content $f -Raw).Trim() } } catch {}
  if ($last -ne $why) { Job-Line "${key}: $why"; try { Set-Content -Path $f -Value $why } catch {} } else { Log "$(Get-Date -Format s) ${key}: $why (again)" }
}
function Clear-Stop($key) { Remove-Item (Join-Path $dir "stop-$key.txt") -ErrorAction SilentlyContinue }
# Materialious (Alex 2026-12-27: "im not running ts every time"): its clean layer (materialious/ in the repo) follows
# main like degoog does. Only files that differ are written, in place because the container mounts them; nginx reloads
# only for its config, and a refused one puts the old files back. No folder = not set up on this PC.
function Sync-Materialious {
  $md = Join-Path $env:USERPROFILE 'Materialious\clean-layer'
  if (-not $env:CT_MAIN -or -not (Test-Path $md)) { return }
  $seenF = Join-Path $dir 'materialious-seen.txt'
  if ((Test-Path $seenF) -and (Get-Content $seenF -Raw).Trim() -eq $env:CT_MAIN) { return }
  $old = @{}
  try {
    $new = @{}
    foreach ($f in 'nginx/default.conf', 'assets/clean.css', 'assets/clean.js') {
      $t = Read-Main "materialious/clean-layer/$f"
      if (-not $t -or $t.Length -lt 200) { throw "$f unreadable" }
      $p = Join-Path $md $f
      if ([IO.File]::ReadAllText($p) -cne $t) { $new[$p] = $t }
    }
    foreach ($p in @($new.Keys)) { $old[$p] = [IO.File]::ReadAllBytes($p); [IO.File]::WriteAllText($p, $new[$p], (New-Object Text.UTF8Encoding $false)) }
    if (@($new.Keys | Where-Object { $_ -like '*default.conf' }).Count) {
      $o = docker exec materialious-clean-layer nginx -t 2>&1 | Out-String
      if ($LASTEXITCODE -ne 0) { throw "nginx refused the config: $o" }
      $o = docker exec materialious-clean-layer nginx -s reload 2>&1 | Out-String
      if ($LASTEXITCODE -ne 0) { throw "nginx did not reload: $o" }
    }
    Set-Content -Path $seenF -Value $env:CT_MAIN
    if ($new.Count) { Job-Line "materialious: installed $($new.Count) file(s) from main $($env:CT_MAIN.Substring(0, [Math]::Min(7, $env:CT_MAIN.Length)))" }
    Clear-Stop 'materialious'
  } catch {
    foreach ($p in @($old.Keys)) { [IO.File]::WriteAllBytes($p, $old[$p]) }
    Stop-Log 'materialious' "not installed, old files kept: $(Short $_.Exception.Message)"
  }
}
# task 28: a one-time wake (next-run.txt, the same one a failed install uses), never moved later; no periodic timer
function Wake-At($when) { $cur = $null; if (Test-Path $nextF) { try { $cur = [datetime](Get-Content $nextF -Raw).Trim() } catch {} }; if (-not $cur -or $cur -le (Get-Date) -or $when -lt $cur) { NextRun $when } }
# The task chats' tools are portable copies in tools\ (no installer, no UAC, nothing on screen): Git's bash, gh, python3, bun. GitHub
# write access for the runner: GH_TOKEN, gh-token.txt, gh's own sign-in, or the git credential store (never prompted).
$toolsD = Join-Path $dir 'tools'
# a program's output, no window, at most $sec s ($null when it failed or timed out)
function Run-Quiet($exe, $argline, $stdin = $null, $sec = 30) {
  try {
    $psi = New-Object Diagnostics.ProcessStartInfo $exe, $argline
    $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.RedirectStandardInput = $true; $psi.CreateNoWindow = $true
    foreach ($kv in @{ GIT_TERMINAL_PROMPT = '0'; GCM_INTERACTIVE = 'never'; GH_PROMPT_DISABLED = '1' }.GetEnumerator()) { $psi.EnvironmentVariables[$kv.Key] = $kv.Value }
    $p = [Diagnostics.Process]::Start($psi); if ($stdin) { $p.StandardInput.Write($stdin) }; $p.StandardInput.Close()
    $eT = $p.StandardError.ReadToEndAsync(); $oT = $p.StandardOutput.ReadToEndAsync()
    if (-not $p.WaitForExit($sec * 1000)) { try { $p.Kill() } catch {}; return $null }
    if ($p.ExitCode -ne 0) { return $null }; return $oT.Result
  } catch { return $null }
}
# a portable tool from its GitHub release into tools\<name> (tried at most every 6 h); the exe's path or $null
function Get-Tool($name, $exeRel, $repo, $assetRe) {
  $d = Join-Path $toolsD $name; $exe = Join-Path $d $exeRel
  if (Test-Path $exe) { return $exe }
  $mk = Join-Path $toolsD "$name.try"
  if ((Test-Path $mk) -and ((Get-Date) - (Get-Item $mk).LastWriteTime).TotalHours -lt 6) { return $null }
  try {
    New-Item -ItemType Directory -Force -Path $toolsD | Out-Null; Set-Content -Path $mk -Value (Get-Date -Format s)
    $rel = Invoke-RestMethod "https://api.github.com/repos/$repo/releases/latest" -UserAgent 'degoog-clean-titles-updater' -TimeoutSec 30
    $a = @($rel.assets | Where-Object { $_.name -match $assetRe }) | Select-Object -First 1
    if (-not $a) { throw "no asset like $assetRe in $repo's latest release" }
    $f = Join-Path $toolsD $a.name; Invoke-WebRequest $a.browser_download_url -OutFile $f -UseBasicParsing -TimeoutSec 600
    Remove-Item $d -Recurse -Force -ErrorAction SilentlyContinue
    if ($a.name -like '*.7z.exe') { $x = Start-Process $f -ArgumentList '-y', "-o`"$d`"" -WindowStyle Hidden -PassThru; if (-not $x.WaitForExit(600000)) { try { $x.Kill() } catch {} } }
    elseif ($a.name -like '*.tar.gz') { New-Item -ItemType Directory -Force -Path $d | Out-Null; & tar.exe -xzf $f -C $d 2>&1 | Out-Null }
    else { Expand-Archive -LiteralPath $f -DestinationPath $d -Force }
    Remove-Item $f -ErrorAction SilentlyContinue
    if (-not (Test-Path $exe)) { $hit = Get-ChildItem $d -Recurse -Filter (Split-Path $exeRel -Leaf) -ErrorAction SilentlyContinue | Select-Object -First 1; if ($hit) { return $hit.FullName } }
    if (Test-Path $exe) { Remove-Item $mk -ErrorAction SilentlyContinue; return $exe }
  } catch { Log "$(Get-Date -Format s) tools: $name download failed: $(Short $_.Exception.Message)" }
  $null
}
# Does this GitHub token still work, for writing to the repo? $true / $false, $null = GitHub didn't answer (2026-12-27: a dead one was
# picked every time because it came first, and no task ran for hours)
function Token-Ok($t) {
  try {
    $q = [Net.HttpWebRequest]::Create('https://api.github.com/repos/acqcath/scripts'); $q.UserAgent = 'degoog-clean-titles-updater'; $q.Accept = 'application/vnd.github+json'; $q.Timeout = 20000
    $q.Headers.Add('Authorization', "Bearer $t")
    $a = $q.GetResponse(); $sr = New-Object IO.StreamReader($a.GetResponseStream()); $j = $sr.ReadToEnd() | ConvertFrom-Json; $sc = $a.Headers['X-OAuth-Scopes']; $a.Close()
    if ($null -ne $sc -and $sc -notmatch '\b(repo|public_repo)\b') { return $false }
    return [bool]($j.permissions -and $j.permissions.push)
  } catch {
    $x = $_.Exception; while ($x.InnerException -and -not ($x -is [Net.WebException])) { $x = $x.InnerException }
    if ($x -is [Net.WebException] -and $x.Response -and [int]$x.Response.StatusCode -in 401, 404) { return $false }
    return $null
  }
}
# every place a sign-in can be; the first that works wins; GitHub not answering = the first there is
function Pick-Token($gh, $g) {
  $all = @(); $was = $env:GH_TOKEN, $env:GITHUB_TOKEN
  try {
    if ($was[0]) { $all += $was[0].Trim() }
    $tf = Join-Path $dir 'gh-token.txt'; if (Test-Path $tf) { $x = Get-Content $tf -Raw; if ($x) { $all += $x.Trim() } }
    $env:GH_TOKEN = $null; $env:GITHUB_TOKEN = $null   # else gh hands back the variable, not its own sign-in
    if ($gh) { $o = Run-Quiet $gh 'auth token' $null 20; if ($o) { $all += $o.Trim() } }
    if ($g) { $o = Run-Quiet $g 'credential fill' "protocol=https`nhost=github.com`n`n" 20; if ($o -match '(?m)^password=(.+)$') { $all += $Matches[1].Trim() } }
  } finally { $env:GH_TOKEN = $was[0]; $env:GITHUB_TOKEN = $was[1] }
  $maybe = $null
  foreach ($t in @($all | Where-Object { $_ } | Select-Object -Unique)) { $k = Token-Ok $t; if ($k) { return $t }; if ($null -eq $k -and -not $maybe) { $maybe = $t } }
  $maybe
}
# No sign-in works: one small window on the PC (Alex 2026-12-27: "make this hella easier"): a button, GitHub's own page, its code
# shown in the window. gh keeps the sign-in itself; no key is copied or saved by hand. It waits as long as it takes (the code is asked for
# only at the click, so it can't run out first); closed with the X = not shown again for 12 h. Its state: gh-signin.txt.
$ghHelper = @'
param($gh)
$d = Join-Path $env:LOCALAPPDATA 'clean-titles'; $st = Join-Path $d 'gh-signin.txt'
$mx = New-Object Threading.Mutex($false, 'Local\degoog-gh-signin')
try { if (-not $mx.WaitOne(0)) { exit } } catch [Threading.AbandonedMutexException] {}
function Say($t) { try { Set-Content -Path $st -Value $t } catch {} }
try {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $env:GH_TOKEN = $null; $env:GITHUB_TOKEN = $null; $env:GH_PROMPT_DISABLED = '1'
  $script:p = $null; $script:code = ''; $script:ok = $false; $eF = Join-Path $d 'gh-login-err.txt'; $oF = Join-Path $d 'gh-login-out.txt'
  $f = New-Object Windows.Forms.Form; $f.Text = 'degoog'; $f.ClientSize = New-Object Drawing.Size(420, 190); $f.StartPosition = 'CenterScreen'; $f.TopMost = $true
  $f.FormBorderStyle = 'FixedDialog'; $f.MaximizeBox = $false; $f.MinimizeBox = $false; $f.Font = New-Object Drawing.Font('Segoe UI', 11)
  $l = New-Object Windows.Forms.Label; $l.SetBounds(20, 15, 380, 50); $l.TextAlign = 'MiddleCenter'; $l.Text = 'degoog needs you to sign in to GitHub again.'
  $c = New-Object Windows.Forms.Label; $c.SetBounds(20, 65, 380, 50); $c.TextAlign = 'MiddleCenter'; $c.Font = New-Object Drawing.Font('Consolas', 24, [Drawing.FontStyle]::Bold)
  $b = New-Object Windows.Forms.Button; $b.SetBounds(120, 130, 180, 40); $b.Text = 'Sign in'
  $f.Controls.AddRange(@($l, $c, $b)); $f.AcceptButton = $b
  $b.Add_Click({
    $b.Enabled = $false; $b.Text = 'Waiting...'; $c.Text = ''; $script:code = ''; $l.Text = 'Getting a code...'
    Remove-Item $eF, $oF -ErrorAction SilentlyContinue
    $script:p = Start-Process $gh -ArgumentList 'auth', 'login', '-h', 'github.com', '-p', 'https', '-w', '--skip-ssh-key' -WindowStyle Hidden -PassThru -RedirectStandardError $eF -RedirectStandardOutput $oF
    [void]$script:p.Handle; $t.Start()
  })
  $t = New-Object Windows.Forms.Timer; $t.Interval = 500
  $t.Add_Tick({
    if (-not $script:code) {
      $x = ''; try { $x = "$(Get-Content $eF -Raw -ErrorAction Stop) $(Get-Content $oF -Raw -ErrorAction SilentlyContinue)" } catch {}
      if ($x -cmatch '\b([A-Z0-9]{4}-[A-Z0-9]{4})\b') {
        $script:code = $Matches[1]; $c.Text = $script:code; $l.Text = "Type this code on the GitHub page, then press Authorize."
        try { [Windows.Forms.Clipboard]::SetText($script:code) } catch {}
        Start-Process 'https://github.com/login/device'
      }
    }
    if ($script:p.HasExited) {
      $t.Stop()
      if ($script:p.ExitCode -eq 0) { $script:ok = $true; $f.Close() }
      else { $c.Text = ''; $l.Text = "That didn't go through. Try once more."; $b.Text = 'Sign in'; $b.Enabled = $true; Say "waiting (last try failed: exit $($script:p.ExitCode))" }
    }
  })
  $f.Add_Shown({ $f.Activate(); Say 'waiting' })
  [void]$f.ShowDialog()
  if ($script:p -and -not $script:p.HasExited) { try { $script:p.Kill() } catch {} }
  Remove-Item $eF, $oF -ErrorAction SilentlyContinue
  if ($script:ok) { Say 'signed in'; Set-Content -Path (Join-Path $d 'next-run.txt') -Value (Get-Date -Format o) } else { Say 'closed' }
} catch { Say "failed: $($_.Exception.Message)" }
'@
function Ask-GitHub($gh) {
  try {
    if (-not $gh) { return 'gh is missing on the PC' }
    try { Add-Type -Namespace Ct -Name Quns2 -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int s);' -ErrorAction Stop } catch {}
    $qs = 0; try { if ([Ct.Quns2]::SHQueryUserNotificationState([ref]$qs) -eq 0 -and $qs -in 2, 3, 4) { return 'a full-screen program is open: the sign-in window comes after it' } } catch {}
    $sf = Join-Path $dir 'gh-signin.txt'; $m = $null
    if ([Threading.Mutex]::TryOpenExisting('Local\degoog-gh-signin', [ref]$m)) { $m.Dispose(); return "a sign-in window is on the PC: $(Get-Content $sf -Raw -ErrorAction SilentlyContinue)" }
    if ((Test-Path $sf) -and (Get-Content $sf -Raw) -match '^closed' -and ((Get-Date) - (Get-Item $sf).LastWriteTime).TotalHours -lt 12) { return 'the sign-in window was closed on the PC: it comes back 12 h after that' }
    $hf = Join-Path $dir 'gh-signin.ps1'; [IO.File]::WriteAllText($hf, $ghHelper); Remove-Item $sf -ErrorAction SilentlyContinue
    Start-Process powershell.exe -ArgumentList '-STA', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', "`"$hf`"", '-gh', "`"$gh`"" -WindowStyle Hidden
    for ($i = 0; $i -lt 20 -and -not (Test-Path $sf); $i++) { Start-Sleep -Seconds 1 }
    if (Test-Path $sf) { return "a sign-in window is on the PC: $((Get-Content $sf -Raw).Trim())" }
    return 'the sign-in window did not open in 20 s'
  } catch { return "the sign-in window did not open: $($_.Exception.Message)" }
}
# what the task runner needs, or why it can't run: @{ why; env (name -> value); claude }
function Task-Env {
  $e = @{}
  $g = Git-Exe; $bash = $null
  if ($g) { $gr = Split-Path (Split-Path $g); foreach ($c in 'bin\bash.exe', 'usr\bin\bash.exe') { if (-not $bash -and (Test-Path (Join-Path $gr $c))) { $bash = Join-Path $gr $c } } }
  if (-not $bash) { $bash = Get-Tool 'git' 'bin\bash.exe' 'git-for-windows/git' '^PortableGit-.*-64-bit\.7z\.exe$' }
  if (-not $bash) { return @{ why = "no bash (Git for Windows): downloading it" } }
  $gh = (Get-Command gh -ErrorAction SilentlyContinue).Source; if (-not $gh -and (Test-Path "$env:ProgramFiles\GitHub CLI\gh.exe")) { $gh = "$env:ProgramFiles\GitHub CLI\gh.exe" }
  if (-not $gh) { $gh = Get-Tool 'gh' 'bin\gh.exe' 'cli/cli' '_windows_amd64\.zip$' }
  $bun = (Get-Command bun -ErrorAction SilentlyContinue).Source; if (-not $bun -and (Test-Path "$env:USERPROFILE\.bun\bin\bun.exe")) { $bun = "$env:USERPROFILE\.bun\bin\bun.exe" }
  if (-not $bun) { $bun = Get-Tool 'bun' 'bun-windows-x64\bun.exe' 'oven-sh/bun' '^bun-windows-x64\.zip$' }
  # python3: one that really runs (Windows' Store alias only prints a hint), else python/py through a python3 shim
  $py = $null; foreach ($c in 'python3', 'python', 'py') { $s = (Get-Command $c -ErrorAction SilentlyContinue).Source; if (-not $py -and $s -and $null -ne (Run-Quiet $s '-c "import sys; print(sys.version_info[0])"' $null 20)) { $py = $s } }
  if (-not $py) { $py = Get-Tool 'python' 'python\python.exe' 'astral-sh/python-build-standalone' '^cpython-3\.12\.\d+\+\d+-x86_64-pc-windows-msvc-install_only\.tar\.gz$' }
  $miss = @(@{ gh = $gh; bun = $bun; python3 = $py }.GetEnumerator() | Where-Object { -not $_.Value } | ForEach-Object { $_.Key })
  if ($miss.Count) { return @{ why = "no $($miss -join ', ') yet: downloading (retried every 6 h)" } }
  $bin = Join-Path $toolsD 'bin'; New-Item -ItemType Directory -Force -Path $bin | Out-Null
  [IO.File]::WriteAllText((Join-Path $bin 'python3'), "#!/bin/sh`nexec `"$($py -replace '\\', '/')`" `"`$@`"`n")
  # GitHub write access, never a prompt
  $tok = Pick-Token $gh $g
  if (-not $tok) { return @{ why = 'no GitHub sign-in on the PC works'; token = $true; gh = $gh } }
  $e.GH_TOKEN = $tok; $e.GIT_TERMINAL_PROMPT = '0'; $e.GCM_INTERACTIVE = 'never'; $e.GH_PROMPT_DISABLED = '1'
  $e.CLAUDE_CODE_GIT_BASH_PATH = $bash
  # git asks gh (which reads GH_TOKEN) for github.com, never the credential manager's window
  $e.GIT_CONFIG_COUNT = '2'; $e.GIT_CONFIG_KEY_0 = 'credential.https://github.com.helper'; $e.GIT_CONFIG_VALUE_0 = ''
  $e.GIT_CONFIG_KEY_1 = 'credential.https://github.com.helper'; $e.GIT_CONFIG_VALUE_1 = "!'$($gh -replace '\\', '/')' auth git-credential"
  $e.Path = (@($bin, (Split-Path $gh), (Split-Path $bun), (Split-Path $py), (Split-Path $bash)) -join ';') + ";$env:Path"
  $cl = (Get-Command claude -ErrorAction SilentlyContinue).Source
  @{ why = ''; env = $e; claude = $cl }
}
# Plan step 2 (Alex 2026-12-22): degoog/runner.js runs the task chats from branch `queue` and records every
# outcome; this only keeps it current and starts it. A new version must pass its own self-test on this PC first, else the
# one that works stays and a PC note says so. It holds a local port while it runs, so a second start ends at once; it asks for
# the next look itself (next-run.txt), also in case it dies.
function Start-Runner {
  try {
    $home2 = Join-Path $dir 'runner'; New-Item -ItemType Directory -Force -Path $home2 | Out-Null
    $v = Task-Env
    if ($v.why) { Stop-Log 'runner' "not started: $($v.why)"; if ($v.token) { $w = Ask-GitHub $v.gh; Job-Line "github: $w"; Notify "degoog's task runner can't start on the PC: no GitHub sign-in there works any more; $w" 'runner-start'; Wake-At (Get-Date).AddMinutes(10) } else { Wake-At (Get-Date).AddMinutes(31) }; return }
    if (-not $v.claude) { try { Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression 2>&1 | Out-Null } catch {}; $v = Task-Env }
    if (-not $v.claude) { Stop-Log 'runner' 'not started: no Claude CLI on the PC'; return }
    # bun from the portable tools, the CLI's real program (a .cmd can't take the result form's quotes)
    $old = @{}; foreach ($k in $v.env.Keys) { $old[$k] = [Environment]::GetEnvironmentVariable($k, 'Process'); [Environment]::SetEnvironmentVariable($k, $v.env[$k], 'Process') }
    try {
      $bun = (Get-Command bun.exe -ErrorAction SilentlyContinue).Source
      $cl = (Get-Command claude.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source; if (-not $cl) { $cl = $v.claude }
      $liveF = Join-Path $home2 'runner.js'; $newF = Join-Path $home2 'new.js'; $why = ''
      $code = Read-Main 'degoog/runner.js'
      if ($code -and (-not (Test-Path $liveF) -or [IO.File]::ReadAllText($liveF) -ne $code)) {
        [IO.File]::WriteAllText($newF, $code)
        $o = Run-Quiet $bun "`"$newF`" selftest" $null 60
        if ($o -match 'selftest ok') { Move-Item $newF $liveF -Force; Clear-Note 'runner'; Job-Line 'runner: new version in place (its self-test passed)' }
        else { $why = 'the new version failed its self-test'; Job-Line "runner: $why; the one before stays"; Notify "degoog's new task runner failed its self-test on the PC, so the version before it keeps running." 'runner' }
      }
      if (-not (Test-Path $liveF)) { Stop-Log 'runner' "not started: $(if ($why) { $why } else { "runner.js unreadable ($($script:readWhy))" })"; Wake-At (Get-Date).AddMinutes(31); return }
      $env:CTR_HOME = $home2; $env:CTR_CLAUDE = $cl; $env:CTR_NEXT = $nextF; $env:CTR_ENGINE = 'podman.exe'
      # what stopped it last time, then everything a task needs tried for real: a reason is on the feed at once, never a silent end
      $ef = Join-Path $home2 'error.txt'; if (Test-Path $ef) { Job-Line "runner: it stopped last time: $(Short (Get-Content $ef -Raw -Encoding UTF8))"; Remove-Item $ef -ErrorAction SilentlyContinue }
      $o = Run-Quiet $bun "`"$liveF`" check" $null 180
      if ($o -notmatch '^ready') { Stop-Log 'runner' "not started: $(if ($o) { Short $o } else { 'its check gave no answer in 3 min' })"; Notify "degoog's task runner can't start on the PC: $(if ($o) { Short ($o -replace '^not ready: ') } else { 'its check gave no answer' }) (the dg chat fixes this; the PC tries again every 10 min)" 'runner-start'; Wake-At (Get-Date).AddMinutes(10); return }
      Clear-Note 'runner-start'   # a note reaches the feed at once; the job's lines only with its hourly post
      # its own copy of bun, ct-runner.exe: a chat that stops every bun.exe by name (317 ran "taskkill //F //IM bun.exe", 2026-12-29
      # 21:24) also stopped the runner, and nothing started it again (task 329). A copy in use stays; the next start refreshes it.
      $rb = Join-Path $home2 'ct-runner.exe'
      try { if (-not (Test-Path $rb) -or (Get-Item $rb).Length -ne (Get-Item $bun).Length -or (Get-Item $rb).LastWriteTimeUtc -ne (Get-Item $bun).LastWriteTimeUtc) { Copy-Item $bun $rb -Force } } catch {}
      $exe = if (Test-Path $rb) { $rb } else { $bun }
      $p = Start-Process $exe -ArgumentList "`"$liveF`"", 'run' -WorkingDirectory $home2 -WindowStyle Hidden -PassThru
      Stop-Log 'runner' 'started'
    } finally { foreach ($k in $old.Keys) { [Environment]::SetEnvironmentVariable($k, $old[$k], 'Process') } }
  } catch { Stop-Log 'runner' "not started: $(Short $_.Exception.Message) (line $($_.InvocationInfo.ScriptLineNumber))"; Wake-At (Get-Date).AddMinutes(31) }
}
# Task 344: the model file the running 35B really has loaded (its engine's --model; no engine = unloaded, nothing to say)
# against the one its config names: a difference is a job.lanes line on the status feed, once, until they match again
function Basalt-Mismatch($cmdLines, $cfgText) {
  $want = $null; try { $want = (($cfgText | ConvertFrom-Json).models | Select-Object -First 1).model } catch {}
  if (-not $want) { return '' }
  foreach ($l in @($cmdLines)) {
    if ([string]$l -match '--model\s+("([^"]+)"|(\S+))') {
      $got = if ($Matches[2]) { $Matches[2] } else { $Matches[3] }
      if ((($got -replace '\\', '/').ToLower()) -ne (($want -replace '\\', '/').ToLower())) { return "the 35B has $(Split-Path $got -Leaf) loaded but its config names $(Split-Path $want -Leaf) (the watcher restarts it when idle)" }
    }
  }
  return ''
}
function Check-Basalt {
  try {
    $cf = Join-Path $dir 'basalt\degoog.json'; if (-not (Test-Path $cf)) { return }
    $cl = @(Get-CimInstance Win32_Process -Filter "Name='basalt.exe'" -ErrorAction Stop | ForEach-Object { $_.CommandLine })
    $why = Basalt-Mismatch $cl ([IO.File]::ReadAllText($cf))
    if ($why) { Stop-Log 'basalt' $why } else { Clear-Stop 'basalt' }
  } catch {}
}
function Finish-Wake {
  Check-Signin
  Check-Basalt
  Start-Runner
  Setup-Watcher; Push-Needs; PostStatus
}
# Reads the installer's self-check output and records the outcome. The AI builds in the background on a first
# install: while the check says it isn't up yet, the version is "pending" and only the self-check is re-run (every
# 10 min, no reinstall, so degoog isn't restarted again). A failed install is retried after an hour (next-run.txt).
function Judge($sha, $out) {
  $aiPending = $out -match 'not answering yet|not active yet'
  if ($out -match 'Podman user-mode networking \(needed for WARP\): NO') { $ok = $true; Issue "podman user-mode networking is off, so WARP passes no traffic (switching it on failed)`n$(Tail $out)" }
  elseif ($out -match 'All PASS \(clean-titles self-check\)') { $ok = $true; Issue '' }
  elseif ($out -match '(\d+) FAIL \(clean-titles self-check\)') { $ok = $true; Issue "self-check after updating to ${sha}: $($Matches[1]) FAIL`n$(Tail $out)" }
  else { $ok = $false; Issue "the update to $sha didn't finish`n$(Tail $out)" }
  # NEXT task 45: every install's outcome on the feed (job.lanes), not only in last-run.txt on the PC
  if (-not $ok) { Set-Content -Path $tried -Value "$sha fail $(Get-Date -Format o)"; NextRun (Get-Date).AddMinutes(60); Stop-Log 'install' "installer $sha didn't finish: retried in 1 h (last-run.txt)" }
  elseif ($aiPending) {
    Stop-Log 'install' "installer $sha installed; the AI part isn't up yet: self-check again later"
    # n-th check in a row that found the AI not up yet: the next one waits twice as long (10 min, 20, 40... up to 6 h)
    $n = 1; if (Test-Path $tried) { $p = (Get-Content $tried -Raw).Trim() -split ' '; if ($p.Count -ge 4 -and $p[0] -eq $sha -and $p[1] -eq 'pending') { $n = [int]$p[3] + 1 } }
    Set-Content -Path $tried -Value "$sha pending $(Get-Date -Format o) $n"
    NextRun (Get-Date).AddMinutes([math]::Min(10 * [math]::Pow(2, $n - 1), 360))
    if ($n -eq 6) { Notify "the AI part (ct-vision) is still not up after 5 checks. Say 'AI is down' in the degoog control chat." 'ai'; Issue "the AI part (ct-vision) is still not up after 5 self-checks for ${sha}`n$(Tail $out)" }
  }
  else { Set-Content -Path $mark -Value $sha; if (-not $aiPending) { Clear-Note 'ai' }; Remove-Item $tried, (Join-Path $dir 'watch-until.txt'), $nextF -ErrorAction SilentlyContinue; Stop-Log 'install' "installer $sha installed ($(if ($out -match '(\d+) FAIL \(clean-titles self-check\)') { "$($Matches[1]) self-check FAIL" } else { 'self-check passed' }))" }
}
Sync-Materialious
# degoog is in use or a full-screen app is open: everything but the install, which the watcher brings later
if ($env:CT_BUSY) { Finish-Wake; return }
# task 260: a pause guards a long task on this PC (`pause --for`): the runner holds runner\guard until that task ends; no install restarts degoog under it
$guardF = Join-Path $dir 'runner\guard'
if (Test-Path $guardF) { Stop-Log 'install' "waits: a pause guards task $(Short (Get-Content $guardF -Raw)) until it ends"; Finish-Wake; return }
try {
  # Version = a hash of the installer itself (raw files carry no commit id); unchanged file = 304, nothing to do
  $inst = Join-Path $dir 'installer.ps1'
  # main unchanged since the last look = nothing to do but the reports (the watcher passes main's commit in CT_MAIN)
  $seen = Join-Path $dir 'main-seen.txt'
  $tPend = (Test-Path $tried) -and ((Get-Content $tried -Raw) -notmatch ' ok ')
  # NEXT task 45: the watcher couldn't read main's commit (git ls-remote and GitHub's API both failed): main is read by name
  if ($env:CT_MAINERR) { Stop-Log 'main' "the watcher couldn't read main's commit ($env:CT_MAINERR): reading main by name" } else { Clear-Stop 'main' }
  if ($env:CT_MAIN -and -not $tPend -and (Test-Path $seen) -and (Get-Content $seen -Raw).Trim() -eq $env:CT_MAIN -and (Test-Path $inst)) { Stop-Log 'install' "nothing new: main $($env:CT_MAIN.Substring(0, [Math]::Min(7, $env:CT_MAIN.Length))) already looked at"; Finish-Wake; return }
  # NEXT task 45: install.ps1 by any route (raw, git, API); main by name keeps the cheap ETag check first
  $code = $null
  if (-not $env:CT_MAIN) { try { $code = (Get-Cond 'https://raw.githubusercontent.com/acqcath/scripts/main/degoog/install.ps1' $inst '*/*').body } catch { Log "$(Get-Date -Format s) install.ps1 raw read failed: $($_.Exception.Message)" } }
  if (-not $code) { $code = Read-Main 'degoog/install.ps1' 60 }
  if (-not $code) { throw "install.ps1 unreadable by every route ($($script:readWhy))" }
  if ($env:CT_MAIN) { [IO.File]::WriteAllText($inst, $code, (New-Object Text.UTF8Encoding $true)); Set-Content -Path $seen -Value $env:CT_MAIN }
  if ($code -notmatch 'clean-titles') { Stop-Log 'install' "main's install.ps1 doesn't look like degoog's ($($code.Length) chars): not installed"; Finish-Wake; return }
  $sha = -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($code)) | Select-Object -First 8 | ForEach-Object { $_.ToString('x2') })
  if ((Test-Path $mark) -and ((Get-Content $mark -Raw).Trim() -eq $sha)) { Stop-Log 'install' "up to date: main's install.ps1 is $(if ($code -match '(?m)^// clean-titles (v\d+)') { $Matches[1] } else { 'unversioned' }), installed (installer $sha)"; Finish-Wake; return }
  $t = if (Test-Path $tried) { (Get-Content $tried -Raw).Trim() -split ' ' } else { @() }
  $age = if ($t.Count -ge 3) { ((Get-Date) - [datetime]$t[2]).TotalMinutes } else { 1e9 }
  if ($t.Count -ge 3 -and $t[0] -eq $sha -and $t[1] -eq 'fail' -and $age -lt 60) { NextRun ([datetime]$t[2]).AddMinutes(60); Stop-Log 'install' "installer $sha failed $([int]$age) min ago: retried after an hour"; Finish-Wake; return }
  if ($t.Count -ge 3 -and $t[0] -eq $sha -and $t[1] -eq 'pending') {
    $wait = [math]::Min(10 * [math]::Pow(2, [math]::Max(0, [int]$(if ($t.Count -ge 4) { $t[3] } else { 1 }) - 1)), 360)
    if ($age -lt $wait) { NextRun ([datetime]$t[2]).AddMinutes($wait); Stop-Log 'install' "installer $sha installed; the AI part isn't up yet: self-check again in $([int]($wait - $age)) min"; Finish-Wake; return }
    # self-check only, from the installer already downloaded (no reinstall, no degoog restart)
    $m = [regex]::Match($code, "WriteAllText\(`"\`$env:TEMP\\ct-check\.js`", @'\r?\n([\s\S]*?)\r?\n'@\)")
    $c = Get-Degoog
    if ($m.Success -and $c) {
      $f = Join-Path $env:TEMP 'ct-check.js'; [IO.File]::WriteAllText($f, $m.Groups[1].Value)
      docker cp $f "${c}:/tmp/ct-check.js" | Out-Null
      $out = docker exec $c bun /tmp/ct-check.js 2>&1 | Out-String -Width 200
      docker exec $c rm -f /tmp/ct-check.js | Out-Null; Remove-Item -Force $f
      "$(Get-Date -Format s) self-check again for $sha`n$out" | Set-Content -Path $log -Encoding UTF8
      Judge $sha $out
      Finish-Wake; return
    }
  }
  # task 344 (330.1's leftover): this version's watcher.ps1 is on disk before the installer runs, so the watcher restarts into
  # it even when the install never returns (2026-12-30 17:17 and 17:47: stopped after 30 min, Finish-Wake never ran, the
  # PC kept the 16:35 watcher without task 330's vision config)
  Setup-Watcher
  $clip = $null; try { $clip = Get-Clipboard -Raw -ErrorAction Stop } catch {}
  $out = ''
  try { $out = & ([scriptblock]::Create($code)) *>&1 | Out-String -Width 200 } catch { $out = "installer error: $($_.Exception.Message)" }
  "$(Get-Date -Format s) version $sha`n$out" | Set-Content -Path $log -Encoding UTF8
  if ($null -ne $clip) { try { Set-Clipboard -Value $clip -ErrorAction Stop } catch {} }   # the installer copies its table; keep yours
  Judge $sha $out
} catch {
  Log "update check failed $(Get-Date -Format s): $($_.Exception.Message)"
  Stop-Log 'install' "update check failed: $(Short $_.Exception.Message); retried in 10 min"
  NextRun (Get-Date).AddMinutes(10) # GitHub down or a download timed out: the watcher tries again then
}
Finish-Wake
