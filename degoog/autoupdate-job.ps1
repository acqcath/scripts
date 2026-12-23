# The update job, run by the watcher ($watcher below; one hidden process started at logon) whenever something happens:
# a new release, a ⚑ report, or a retry this job asked for (next-run.txt). Fetched at main's exact commit each time, so
# fixes to it apply by themselves. Installs only when degoog/install.ps1 on main changed. Silent when everything
# passes; never a notification (v202): what needs Alex becomes a PC note (control chat). Log: %LOCALAPPDATA%\clean-titles\last-run.txt
$dir = Join-Path $env:LOCALAPPDATA 'clean-titles'
# NEXT task 45: git and the Claude CLI for EVERY part of the job (before, only SendReportsCore added these, and only
# when reports waited, so Start-Lanes ran with the watcher's logon PATH and returned silently when it lacked them)
$env:Path = "$env:Path;$env:USERPROFILE\.local\bin;$env:ProgramFiles\Git\cmd;$(Join-Path $dir 'mingit')\cmd;$env:APPDATA\npm"
$mark =Join-Path $dir 'installed.txt'
$log = Join-Path $dir 'last-run.txt'
# Container engine: Podman once degoog/to-podman.ps1 moved this PC (its marker file), else Docker; every docker call below goes through this
$ctPodman = (Test-Path (Join-Path $env:LOCALAPPDATA 'clean-titles\engine-podman.txt')) -and [bool](Get-Command podman.exe -ErrorAction SilentlyContinue)
if ($ctPodman) { function docker { & podman.exe @args } }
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
# Reports from the flag in degoog go to Claude by themselves, all into ONE standing Claude Code cloud session on
# acqcath/scripts (its id in reports-session.txt), as soon as a ⚑ is saved or the updater hit a problem. Sending is non-interactive
# (`claude -p --cloud <id>`, prompt on stdin, JSON result); only CREATING a cloud session needs a terminal, so that
# happens inside a headless console (no window), and the id is read off that console. The PC is a headless server
# Alex never touches (2026-12-07, NEXT task 9, v204): if that fails (sign-in or a question on screen) nothing opens on
# the PC; the screen's text goes to job.txt and a PC note (control chat) says what's needed (Start-Why).
# Git and the Claude CLI are installed by the job itself.
$sessF = Join-Path $dir 'reports-session.txt'
$sessRe = '(session_[A-Za-z0-9]{16,}|cse_[A-Za-z0-9]{16,})'
# Run inside a console: starts `claude --cloud "<prompt>"`, reads the console text every 2 s until a session id shows,
# saves it, then closes claude (the session keeps running in the cloud)
$newSessPs = @'
param($promptFile, $outFile, $repo, $waitSec, $model, $perm, $hold)
Set-Location -LiteralPath $repo
$q = [IO.File]::ReadAllText($promptFile)
$a = @('--cloud', ('"' + $q + '"')); if ($model) { $a = @('--model', $model) + $a }   # lanes only (NEXT task 22)
if ($perm) { $a = @('--permission-mode', $perm) + $a }   # lanes only (task 45): nobody is there to approve a command
$p = Start-Process claude -ArgumentList $a -NoNewWindow -PassThru
# the console's text (audit M21, task 119: one helper for the id loop and the hold; the hold's copy joined rows differently):
# rows back into lines, a full-width row was wrapped, so it joins the next one without a break
function Screen-Text {
  $r = $Host.UI.RawUI; $w = $r.BufferSize.Width; $h = [Math]::Min($r.BufferSize.Height, $r.CursorPosition.Y + 60)
  $cells = $r.GetBufferContents((New-Object Management.Automation.Host.Rectangle 0, 0, ($w - 1), ($h - 1)))
  $sb = New-Object Text.StringBuilder
  for ($y = 0; $y -lt $h; $y++) { $row = -join (0..($w - 1) | ForEach-Object { $cells[$y, $_].Character }); [void]$sb.Append($row.TrimEnd()); if ($row[$w - 1] -eq ' ') { [void]$sb.Append("`n") } }
  $sb.ToString()
}
$re = '(session_[A-Za-z0-9]{16,}|cse_[A-Za-z0-9]{16,})'
$end = (Get-Date).AddSeconds([int]$waitSec); $id = $null
while (-not $id -and (Get-Date) -lt $end) {
  Start-Sleep -Seconds 2
  try {
    $t = Screen-Text
    if ($t -match $re) { $id = $Matches[1] }
  } catch {}
  if ($p.HasExited -and -not $id) { Start-Sleep -Seconds 1; if ($p.HasExited) { $end = (Get-Date).AddSeconds(3) } }
}
# lanes (task 45, 2026-12-08: PC-started chats never ran their first command): the CLI stays attached $hold s more
# after the id shows (or until it ends by itself), so whatever it still has to hand the new session is delivered before
# it is closed; before, it was killed within 2 s of the id. The screen is kept for job.txt either way.
if ($id -and [int]$hold -gt 0) {
  $end = (Get-Date).AddSeconds([int]$hold)
  while (-not $p.HasExited -and (Get-Date) -lt $end) { Start-Sleep -Seconds 3 }
  try { $t = Screen-Text } catch {}
  $t = ($t -replace '\s+', ' ').Trim(); if ($t.Length -gt 1500) { $t = $t.Substring($t.Length - 1500) }; Set-Content -LiteralPath "$outFile.screen" -Value $t
}
if ($id) { Set-Content -LiteralPath $outFile -Value $id }
elseif ($t) { $t = ($t -replace '\s+', ' ').Trim(); if ($t.Length -gt 1500) { $t = $t.Substring($t.Length - 1500) }; Set-Content -LiteralPath "$outFile.screen" -Value $t }
try { if (-not $p.HasExited) { Stop-Process -Id $p.Id -Force } } catch {}
'@
# Why a headless start found no id, from the console text it left ("<id file>.screen"): logged, and what only Alex can
# fix becomes a Needs Alex note (key 'signin', cleared by the next good start or send). Returns 'signin', 'question' or ''.
# NEXT task 10 (v250): signed out = Alex signs it back in from his phone, never at the PC. The sign-in helper
# ($signinHelper below, hidden, no browser) waits in `claude auth login` with its URL in signin-url.txt; the note carries
# that URL; the code Alex pastes into the control chat comes back as an ntfy 'signin <code>' (watcher -> signin-code.txt).
$signinUrlF = Join-Path $dir 'signin-url.txt'
function Signin-Note {
  $u = Start-Signin
  if ($u) { "the PC's Claude CLI is signed out, so ⚑ reports and new task chats can't reach Claude. Open $u , sign in, then paste the code it shows into the degoog control chat." }
  else { "the PC's Claude CLI is signed out, so ⚑ reports and new task chats can't reach Claude. Say 'sign the PC back in' in the degoog control chat." }
}
# v208 (NEXT task 15): a usage or rate limit is never Alex's business (Alex 2026-12-07: "make sure that i never have to
# pay attention to usage"): 'usage' is checked first, logged only, never a note; $script:limitText keeps the screen for
# Limit-Until. $note = $false: the caller decides when a failure is worth a note (lane starts: only after 6 h).
$usageRe = 'usage limit|hit your limit|limit reached|limit will reset|resets? (?:at )?\d|rate.?limit|too many requests|\b429\b|overloaded|quota'
function Start-Why($of, $what, $note = $true) {
  $sf = "$of.screen"; $t = if (Test-Path $sf) { (Get-Content $sf -Raw).Trim() } else { '' }; Remove-Item $sf -ErrorAction SilentlyContinue
  $script:limitText = $t
  $why = if ($t -match $usageRe) { 'usage' } elseif ($t -match 'auth login|/login|log ?in|sign ?in|Not logged in|API key|subscription') { 'signin' } elseif ($t -match '\?|trust|proceed|Enter to|\(y/n\)|press') { 'question' } else { '' }
  Log "$(Get-Date -Format s) ${what}: hidden start found no session id ($(if ($why) { $why } else { 'reason unknown' })); screen: $(if ($t) { $t.Substring([Math]::Max(0, $t.Length - 400)) } else { '(empty)' })"
  if ($note -and $why -eq 'signin') { Notify (Signin-Note) 'signin' }
  $why
}
# When a usage/rate limit the CLI reported lifts ("...|<unix seconds>" or "resets 5pm"); none given = in an hour (v184's rule)
function Limit-Until($t) {
  $when = $null
  if ($t -match '\|(\d{10})\b') { $when = [DateTimeOffset]::FromUnixTimeSeconds([long]$Matches[1]).LocalDateTime }
  elseif ($t -match 'resets?\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*([ap]m)') { $h = [int]$Matches[1] % 12; if ($Matches[3] -eq 'pm') { $h += 12 }; $when = (Get-Date).Date.AddHours($h).AddMinutes([int]('0' + $Matches[2])); if ($when -le (Get-Date)) { $when = $when.AddDays(1) } }
  if (-not $when -or $when -le (Get-Date) -or $when -gt (Get-Date).AddDays(8)) { $when = (Get-Date).AddHours(1) }
  $when.AddMinutes(1)
}
$newSessPrompt = 'Standing session for degoog clean-titles flag reports. Reports from the user''s update job arrive here as later messages; handle each one as degoog/wip/QUICKSTART.md says under Flags. Nothing to do yet: reply only with the word ready.'
function New-ReportsSession($repo) {
  $ps1 = Join-Path $dir 'new-session.ps1'; $pf = Join-Path $dir 'new-session-prompt.txt'; $of = Join-Path $dir 'new-session-id.txt'
  $take = { if (Test-Path $of) { $i = (Get-Content $of -Raw).Trim(); Remove-Item $of; if ($i -match "^$sessRe$") { Set-Content -Path $sessF -Value $i; $mf = Join-Path $dir 'reports-session-made.txt'; Set-Content -Path $mf -Value (@(if (Test-Path $mf) { Get-Content $mf | Where-Object { $_.Trim() } }) + $i | Select-Object -Last 50); Log "$(Get-Date -Format s) reports session created: $i"; Clear-Note 'session'; Clear-Note 'signin'; return $i } } }
  $got = & $take; if ($got) { return $got }   # e.g. from a start window of an old version (v202 and before)
  # v130: no time guard (it held a long reports chat for up to 20 h); v204: no visible window either, so nothing to
  # wait for: each wake that needs a session tries once, hidden. A hidden start that lost its id may leave one idle
  # extra cloud session: harmless, never a reason to wait.
  $att = Join-Path $dir 'new-session-attempt.txt'
  Set-Content -Path $att -Value (Get-Date -Format s); Remove-Item "$of.screen" -ErrorAction SilentlyContinue
  [IO.File]::WriteAllText($ps1, $newSessPs, (New-Object Text.UTF8Encoding $true)); [IO.File]::WriteAllText($pf, $newSessPrompt)
  $args0 = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$ps1`"", "`"$pf`"", "`"$of`"", "`"$repo`"")
  # headless console: claude sees a real terminal, nothing shows on screen
  try { $p = Start-Process conhost.exe -ArgumentList (@('--headless', 'powershell.exe') + $args0 + '200') -PassThru -WindowStyle Hidden; if (-not $p.WaitForExit(240000)) { try { $p.Kill() } catch {} } } catch {}
  $got = & $take; if ($got) { Set-Content -Path $att -Value "ok $(Get-Date -Format s)"; return $got }
  # didn't work hidden (sign-in or a question on screen): stays headless (v204, NEXT task 9); a sign-in is a note of
  # its own (Start-Why), anything else is this one; the next wake that needs a session tries again
  if ((Start-Why $of 'reports session') -notin 'signin', 'usage') { Notify "the chat for ⚑ reports couldn't start by itself on the PC (job.txt says why). Say 'reports chat won't start' in the degoog control chat." 'session' }
  return $null
}
function Send-ToSession($id, $text, $waitMs = 1200000) {
  $pf = Join-Path $env:TEMP 'ct-report.txt'; $out = Join-Path $env:TEMP 'ct-claude.txt'
  [IO.File]::WriteAllText($pf, $text, (New-Object Text.UTF8Encoding $false))
  $p = Start-Process claude -ArgumentList '-p', '--cloud', $id, '--output-format', 'json' -WorkingDirectory $dir -NoNewWindow -PassThru -RedirectStandardInput $pf -RedirectStandardOutput $out -RedirectStandardError "$out.err"
  if (-not $p.WaitForExit($waitMs)) { try { $p.Kill() } catch {}; $killed = $true }
  $res = ((Get-Content $out -Raw -ErrorAction SilentlyContinue) + '' + (Get-Content "$out.err" -Raw -ErrorAction SilentlyContinue))
  Remove-Item -Force $pf, $out, "$out.err" -ErrorAction SilentlyContinue
  if ($killed) { $res = "claude -p gave no answer in $([int]($waitMs / 60000)) min (stopped). $res" }
  $j = $null; foreach ($l in ($res -split "`n")) { if ($l.Trim().StartsWith('{')) { try { $j = $l | ConvertFrom-Json } catch {} } }
  # claude -p --output-format json ends with {type: result, is_error: false, ...}; ok kept for other outputs
  $cost = $null; if ($j -and $null -ne $j.total_cost_usd) { try { $cost = [double]$j.total_cost_usd } catch {} }
  # task 168: reply = the chat's final words ('blocked: push' = it could not finish), killed = no answer in time
  return @{ ok = [bool]($j -and ($j.ok -or ($j.type -eq 'result' -and $j.is_error -eq $false))); text = $res.Trim(); cost = $cost; reply = $(if ($j -and $null -ne $j.result) { [string]$j.result } else { '' }); killed = [bool]$killed }
}
function Short($t) { $t = ([string]$t).Trim() -replace '\s+', ' '; if ($t.Length -gt 240) { $t.Substring(0, 240) + '...' } elseif ($t) { $t } else { '(empty)' } }
# Fresh chat or carry on (see SendReportsCore): $null = keep the session, else why it goes. $n = sends so far to $id.
$lastCostF = Join-Path $dir 'reports-session-lastcost.txt'; $freshF = Join-Path $dir 'reports-fresh-costs.txt'
function CostRetire($id, $n) {
  $inv = [Globalization.CultureInfo]::InvariantCulture; $fl = [Globalization.NumberStyles]::Float
  $fr = @(if (Test-Path $freshF) { Get-Content $freshF | ForEach-Object { $v = 0.0; if ([double]::TryParse($_.Trim(), $fl, $inv, [ref]$v)) { $v } } })
  $lc = @(if (Test-Path $lastCostF) { (Get-Content $lastCostF -Raw).Trim() -split ' ' })
  $last = 0.0; $have = $lc.Count -eq 2 -and $lc[0] -eq $id -and [double]::TryParse($lc[1], $fl, $inv, [ref]$last)
  if (-not $fr.Count -or -not $have) { if ($n -ge 3) { return "$n sends, no costs to compare yet" } else { return $null } }
  if ($n -lt 2) { return $null }   # its first report IS a from-scratch cost: compare from the second on
  $s = @($fr | Sort-Object); $h = [int][math]::Floor($s.Count / 2)
  $bar = if ($s.Count % 2) { $s[$h] } else { ($s[$h - 1] + $s[$h]) / 2 }
  if ($last -gt $bar) { return "last report cost $([math]::Round($last, 2)) USD, a fresh chat's first report $([math]::Round($bar, 2)) USD" }
  return $null
}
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
# Task 168 (Alex 2026-12-22: a reports chat "better not ask ... it better not just give up either"): a reports chat never
# raises a card (QUICKSTART "Push access") and its work is never dropped. A send whose chat ends 'blocked...', gives no
# answer in time, or leaves no trace of its ids 60 min later (no key in files/fixed.json, no ⚑id in NEXT.md, both read
# at main) = those ids are stuck: marked on the server (?stuck=, feed `st`: id, kind, note only), shown by ctl.sh as
# "Stuck reports: add as tasks now", and the chat is retired so the next report gets a fresh one. Never a permission
# mode change or a way around a card. reports-pending.txt: one line per good send, "<unix s> <session> <ids>".
$pendF = Join-Path $dir 'reports-pending.txt'
# ids (comma list) with no trace in fixed.json's text or NEXT.md's text, as a comma list ('' = all traced);
# $null = a file unreadable (decided on a later wake)
function Untraced-Ids($ids, $fixedTxt, $nextTxt) {
  if ($null -eq $fixedTxt -or $null -eq $nextTxt) { return $null }
  [string]((@(([string]$ids -split ',') | Where-Object { $_ -match '^\d+$' -and $fixedTxt -notmatch "`"$_`"\s*:" -and $nextTxt -notmatch "⚑$_(?!\d)" })) -join ',')
}
function Retire-Reports($sid) {
  if ($sid -notmatch "^$sessRe$") { return }
  $rf0 = Join-Path $dir 'reports-session-retired.txt'
  $r0 = @(if (Test-Path $rf0) { Get-Content $rf0 | ForEach-Object { $_.Trim() } | Where-Object { $_ } })
  if ($r0 -notcontains $sid) { Set-Content -Path $rf0 -Value (@($r0) + $sid | Select-Object -Last 50) }
  if ((Test-Path $sessF) -and (Get-Content $sessF -Raw).Trim() -eq $sid) { Remove-Item $sessF -ErrorAction SilentlyContinue }
}
function Mark-Stuck($c, $ids, $sid, $why) {
  $ids = (@(([string]$ids) -split ',') | Where-Object { $_ -match '^\d+$' -and $_ -ne '0' }) -join ','
  if (-not $ids) { return }
  $null = Bridge $c flags "stuck=$ids"
  Retire-Reports $sid
  Lane-Log "reports $ids stuck ($why) in $sid`: sent to control (feed st), chat retired"
}
function Check-Pending($c) {
  if (-not (Test-Path $pendF)) { return }
  $now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds(); $keep = @(); $fx = $null; $nx = $null; $read = $false
  foreach ($l in @(Get-Content $pendF | Where-Object { $_.Trim() })) {
    $p = $l.Trim() -split ' '
    if ($p.Count -lt 3 -or $now - [long]$p[0] -lt 3600) { if ($p.Count -ge 3) { $keep += $l; Wake-At ([DateTimeOffset]::FromUnixTimeSeconds([long]$p[0] + 3660).LocalDateTime) }; continue }
    if (-not $read) { $fx = Read-Main 'degoog/wip/files/fixed.json'; $nx = Get-NextMd; if ($nx -eq '') { $nx = $null }; $read = $true }
    $u = Untraced-Ids $p[2] $fx $nx
    if ($null -eq $u) { $keep += $l; continue }   # main unreadable now: looked at again on the next wake
    if ($u) { Mark-Stuck $c $u $p[1] 'no trace in fixed.json or NEXT.md 60 min after the send' }
  }
  if ($keep.Count) { Set-Content -Path $pendF -Value $keep } else { Remove-Item $pendF -ErrorAction SilentlyContinue }
}
function SendReportsCore {
  # every failure is logged AND shown on degoog's /status (job.failed), so a check from the phone or Mac sees it (v106);
  # no " or \ in it: Windows PowerShell mangles those in arguments to programs
  $why = { param($t) Log $t; if ($c) { $null = Bridge $c flags ('why=' + [uri]::EscapeDataString(([string]$t -replace '\s+', ' '))) } }
  try {
    $c = Get-Degoog
    if (-not $c) { Log "$(Get-Date -Format s) reports check: no degoog container found (engine $(if ($ctPodman) { 'podman' } else { 'docker' }))"; return }
    try { Check-Pending $c } catch { Log "$(Get-Date -Format s) stuck-reports check: $($_.Exception.Message)" }
    # stdout is the reply; stderr (engine warnings, bun errors) kept apart so it can't spoil the JSON, logged on failure
    $br = Bridge $c flags 'prompt=1'; $raw = $br.out
    $w = $null; try { $w = $raw | ConvertFrom-Json -ErrorAction Stop } catch {}
    # every way out says why in job.txt (a silent return left 6 reports waiting with nothing logged, v104)
    if (-not $w) { & $why "$(Get-Date -Format s) reports check: unreadable reply from the server: $(Short $raw) | $(Short $br.err)"; return }
    if ($w.err) { & $why "$(Get-Date -Format s) reports check: server said $($w.err)"; return }
    if (-not $w.n -or -not $w.send) { return } # nothing waiting: the normal case, no line
    Log "$(Get-Date -Format s) $($w.n) report(s) waiting: sending"
    $stamp = Join-Path $dir 'reports-sent.txt'
    $mg = Join-Path $dir 'mingit'
    $env:Path = "$env:Path;$env:USERPROFILE\.local\bin;$env:ProgramFiles\Git\cmd;$mg\cmd"
    $nag = Join-Path $dir 'signin-nag.txt'
    if (-not ((Get-Command git -ErrorAction SilentlyContinue) -and (Get-Command claude -ErrorAction SilentlyContinue))) {
      # Installs what's missing by itself (the user asked for no manual installs), at most once a day
      if (-not (Test-Path $nag) -or (Get-Item $nag).LastWriteTime -lt (Get-Date).AddHours(-20)) {
        Set-Content -Path $nag -Value (Get-Date -Format s)
        if (-not (Get-Command git -ErrorAction SilentlyContinue)) { winget install -e --id Git.Git --silent --accept-package-agreements --accept-source-agreements 2>&1 | Out-Null }
        # No winget (debloated Windows) or it failed: portable MinGit from Git for Windows' own releases, no installer
        if (-not (Get-Command git -ErrorAction SilentlyContinue) -and -not (Test-Path "$mg\cmd\git.exe")) {
          try {
            $rel = Invoke-RestMethod https://api.github.com/repos/git-for-windows/git/releases/latest
            $a = $rel.assets | Where-Object { $_.name -match '^MinGit-[\d.]+-64-bit\.zip$' } | Select-Object -First 1
            $zip = Join-Path $env:TEMP 'mingit.zip'
            Invoke-WebRequest $a.browser_download_url -OutFile $zip -UseBasicParsing
            Expand-Archive $zip -DestinationPath $mg -Force
            Remove-Item -Force $zip -ErrorAction SilentlyContinue
          } catch { Log "mingit install failed $(Get-Date -Format s): $($_.Exception.Message)" }
        }
        if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { try { Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression 2>&1 | Out-Null } catch {} }
      }
      if (-not ((Get-Command git -ErrorAction SilentlyContinue) -and (Get-Command claude -ErrorAction SilentlyContinue))) { & $why "$(Get-Date -Format s) reports waiting: git or claude not installed yet"; return }
    }
    # audit M19: the one sparse clone (pc-lib.ps1 Repo-Dir), not a third copy of its creation
    $repo = Join-Path $dir 'repo'; try { $repo = Repo-Dir; $null = Git-Out "-C `"$repo`" pull -q --ff-only" } catch { Log "$(Get-Date -Format s) reports: repo update failed: $(Short $_.Exception.Message)" }
    $id = if (Test-Path $sessF) { (Get-Content $sessF -Raw).Trim() } else { '' }
    # the session Claude names in the repo (degoog/reports-session.txt, a session id already public in commit lines; only
    # the signed-in account can send to it) always wins over the PC's own copy, so Claude can move reports to a new chat (v108)
    $deadF = Join-Path $dir 'reports-session-dead.txt'; $dead = if (Test-Path $deadF) { (Get-Content $deadF -Raw).Trim() } else { '' }
    # New chat when carrying on costs more than starting fresh (2026-12-04, the user: "is 3 the best idea? can we do
    # something less arbitrary"; was 30 sends, v124, then 3). Every report's cost comes back with the send
    # (total_cost_usd). A fresh chat's first report = what a report costs from scratch (loading QUICKSTART, reading the
    # code); the median of the last 10 of those is the bar (CostRetire). A long chat re-reads its whole history each
    # report (reports come hours apart, past the prompt cache's hour, so at full price): once its last report cost more
    # than the bar, the next one is cheaper in a fresh chat, so the session is retired. No costs known yet (or claude
    # gives none): 3 sends. 30 sends is a cap either way. Retired (never taken again, not even from the repo) and the next
    # reports start a fresh one, so one chat never grows until each report costs a lot of tokens
    $rf = Join-Path $repo 'degoog\reports-session.txt'
    $oldId = ''; $cntF = Join-Path $dir 'reports-session-sends.txt'; $retF = Join-Path $dir 'reports-session-retired.txt'
    $retired = if (Test-Path $retF) { @(Get-Content $retF | ForEach-Object { $_.Trim() } | Where-Object { $_ }) } else { @() }
    $cnt = if (Test-Path $cntF) { (Get-Content $cntF -Raw).Trim() -split ' ' } else { @('', '0') }
    # Claude can also ask for a fresh chat from the repo: degoog/reports-session.txt saying "rotate <tag>" retires the
    # current one once per tag
    $rot = if (Test-Path $rf) { (Get-Content $rf -Raw).Trim() } else { '' }; $rotF = Join-Path $dir 'reports-session-rotated.txt'
    # task 121: a chat that shipped its one release (release.sh stamps degoog/shipped/<id>) is retired before a send, never sent to
    $shipped = $id -match "^$sessRe$" -and (Test-Path (Join-Path $repo ('degoog\shipped\' + ($id -replace '^(session_|cse_)', ''))))
    $rotNew = $rot -match '^rotate \S+$' -and -not ((Test-Path $rotF) -and ((Get-Content $rotF -Raw).Trim() -eq $rot))
    # task 139 (h): reports went to an old chat (it shipped v351 before shipped/ stamps existed) while reports-session.txt
    # named another. The PC's own copy is sent to only when it IS the repo's session or one this PC started itself
    # (reports-session-made.txt); any other id is retired here, never sent to
    $madeF = Join-Path $dir 'reports-session-made.txt'; $made = if (Test-Path $madeF) { @(Get-Content $madeF | ForEach-Object { $_.Trim() } | Where-Object { $_ }) } else { @() }
    if (-not $shipped -and $id -match "^$sessRe$" -and $id -ne $rot -and $made -notcontains $id) { $shipped = $true; Lane-Log "reports session $id is neither reports-session.txt's nor started by this PC: retired, not sent to" }
    if ($id -match "^$sessRe$" -and ($shipped -or $rotNew -or ($cnt[0] -eq $id -and ([int]$cnt[1] -ge 30 -or ($costWhy = CostRetire $id ([int]$cnt[1])))))) {
      if ($retired -notcontains $id) { Set-Content -Path $retF -Value (@($retired) + $id | Select-Object -Last 50) }; $retired += $id  # capped at 50 ids (task 46)
      Lane-Log "reports session $id retired ($(if ($rotNew) { 'asked from the repo' } elseif ($shipped) { 'it shipped its release' } elseif ($costWhy) { $costWhy } else { "$($cnt[1]) sends" })): starting a new one"
      Remove-Item $sessF -ErrorAction SilentlyContinue; $oldId = $id; $id = ''
    }
    if (Test-Path $rf) { $rid = (Get-Content $rf -Raw).Trim(); if ($rid -match "^$sessRe$" -and $rid -ne $id -and $rid -ne $dead -and $retired -notcontains $rid -and -not (Test-Path (Join-Path $repo ('degoog\shipped\' + ($rid -replace '^(session_|cse_)', ''))))) { $id = $rid; Set-Content -Path $sessF -Value $id; Log "$(Get-Date -Format s) reports session from the repo: $id" } }
    # a new chat that can't be started yet (a sign-in window still open) never holds reports back: they go to the
    # long one meanwhile
    if ($id -notmatch "^$sessRe$") { $id = New-ReportsSession $repo; if ($id -and $rotNew) { Set-Content -Path $rotF -Value $rot }; if (-not $id -and $oldId) { $id = $oldId; Set-Content -Path $sessF -Value $id; Log "$(Get-Date -Format s) new reports session not started yet: still sending to $id"; Clear-Note 'session' }; if (-not $id) { & $why "$(Get-Date -Format s) $($w.n) report(s) waiting: no reports session yet (claude $((Get-Command claude -ErrorAction SilentlyContinue).Source))"; return } }
    $r = Send-ToSession $id $w.prompt
    # archived or deleted session: start a new standing one and send there
    if (-not $r.ok -and $r.text -match 'not found|archived') { Set-Content -Path $deadF -Value $id; Remove-Item $sessF -ErrorAction SilentlyContinue; $id = New-ReportsSession $repo; if ($id) { $r = Send-ToSession $id $w.prompt } }
    # only what this prompt carried is marked sent (a ⚑ saved meanwhile, or one left out to fit, goes next)
    $ids = if ($w.ids) { [string]$w.ids } else { '0' }; $iss = if ($w.issue) { '1' } else { '0' }
    # task 168: no answer in time = the chat may still be stuck on something: its ids go to control, it is retired
    if ($r.killed) { $null = Bridge $c flags "sent=1&ids=$ids&issue=$iss&cost="; Mark-Stuck $c $ids $id 'no answer in 20 min'; return }
    if ($r.ok) {
      if ($r.reply -match '^\W*blocked') { $null = Bridge $c flags "sent=1&ids=$ids&issue=$iss&cost="; Mark-Stuck $c $ids $id "final reply: $(Short $r.reply)"; return }
      if ($ids -ne '0') { Add-Content -Path $pendF -Value "$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) $id $ids"; Wake-At (Get-Date).AddMinutes(61) }
      # the send's cost goes to /status (job.cost; job.chars = its prompt size, known to the server)
      $cArg = if ($null -ne $r.cost) { $r.cost.ToString([Globalization.CultureInfo]::InvariantCulture) } else { '' }
      $mk = (Bridge $c flags "sent=1&ids=$ids&issue=$iss&cost=$cArg").out
      "$(Get-Date -Format s) sent $($w.n) report(s) to $id" | Set-Content -Path $stamp
      $n0 = if ($cnt[0] -eq $id) { [int]$cnt[1] } else { 0 }; Set-Content -Path $cntF -Value "$id $($n0 + 1)"
      if ($null -ne $r.cost) {
        $cs = $r.cost.ToString([Globalization.CultureInfo]::InvariantCulture)
        Set-Content -Path $lastCostF -Value "$id $cs"
        # a chat's first report = the cost of a report from scratch (the bar; last 10 kept)
        if ($n0 -eq 0) { $fc = @(if (Test-Path $freshF) { Get-Content $freshF | Where-Object { $_.Trim() } }) + $cs; Set-Content -Path $freshF -Value ($fc | Select-Object -Last 10) }
      }
      # read back: what was sent must no longer be waiting on the server
      $left = $null; try { $left = (Bridge $c flags 'prompt=1').out | ConvertFrom-Json -ErrorAction Stop } catch {}
      $still = if ($left -and $left.ids) { @(([string]$left.ids -split ',') | Where-Object { $_ -and (",$ids," -like "*,$_,*") }) } else { @() }
      if ($still.Count -or -not $left) { Log "$(Get-Date -Format s) sent $($w.n) report(s) to $id but the server still lists $($still.Count) as waiting; mark reply: $(Short $mk)" }
      else { Log "$(Get-Date -Format s) sent $($w.n) report(s) to $id"; Clear-Note 'send'; Clear-Note 'session'; Clear-Note 'signin' }
      Remove-Item (Join-Path $dir 'send-fail.txt') -ErrorAction SilentlyContinue
    } else {
      & $why "$(Get-Date -Format s) reports not sent to $(if ($id) { $id } else { 'no session (the old one is gone, a new one did not start)' }): $(Tail $r.text)"
      # v184 (the user: guard rails that take the usage limit into account): Claude's usage limit is not a failure to
      # report or retry blindly. The reports wait and go by themselves when the limit resets (the time the CLI gives:
      # "...|<unix seconds>" or "resets 5pm"; none given = try again in an hour); the session is kept (not retired)
      # and the user hears it once per reset time, with when.
      # audit M20 (task 119): the same $usageRe and Limit-Until as a lane start (this copy lacked rate-limit/429/overloaded/
      # quota, so a rate-limited send counted as a failure and after 6 h became a Needs Alex note)
      if ($r.text -match $usageRe) {
        $when = Limit-Until $r.text
        # the earliest wake wins (an install retry due sooner keeps its time; the send happens on that run anyway)
        Wake-At $when
        Log "$(Get-Date -Format s) usage limit: $($w.n) report(s) wait until $($when.ToString('s'))"
        $lf = Join-Path $dir 'limit-notified.txt'; $key = $when.ToString('yyyy-MM-dd HH')
        if (-not ((Test-Path $lf) -and ((Get-Content $lf -Raw).Trim() -eq $key))) { Set-Content -Path $lf -Value $key }  # not pertinent (they send by themselves): log only, no note (v202)
        return
      }
      # v208 (NEXT task 15): a send can fail for a moment (a refused tool, a dropped connection): the reports wait and
      # go on a later wake; only a failure still there 6 h after the first one becomes a note (send-fail.txt = when the
      # failing started, removed by the next good send)
      $sf = Join-Path $dir 'send-fail.txt'
      if (-not (Test-Path $sf)) { Set-Content -Path $sf -Value (Get-Date -Format s) }
      $f0 = $null; try { $f0 = [datetime](Get-Content $sf -Raw).Trim() } catch {}
      if (-not $f0) { Set-Content -Path $sf -Value (Get-Date -Format s); $f0 = Get-Date }
      if (((Get-Date) - $f0).TotalHours -ge 6) {
        # signed out: no `claude auth login` window on the PC (v204, NEXT task 9: it opened one); a note says what's needed
        if ($r.text -match 'auth login|sign-in|/login|Not logged in') { Notify (Signin-Note) 'signin' }
        else { Notify "reports couldn't be sent to Claude (details in the PC's job.txt). Say 'reports aren't sending' in the degoog control chat." 'send' }
      }
    }
  } catch {
    & $why "reports check failed $(Get-Date -Format s): $($_.Exception.Message)"
  }
}
# Log that never grows without end
# The job's own lines (reports sent or not, sign-in, failures) go to job.txt: last-run.txt is rewritten by each install
$jlog = Join-Path $dir 'job.txt'
function Log($line) {
  try {
    Add-Content -Path $jlog -Value $line
    if ((Get-Item $jlog).Length -gt 200KB) { $k = Get-Content $jlog -Tail 200; Set-Content -Path $jlog -Value $k -Encoding UTF8 }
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
# Startup folder. Checks nothing on a timer: it sleeps inside one docker exec (ct-wait.js in the degoog container),
# which returns only when something happens: a release was pushed (ntfy ping from the repo's GitHub Action, then
# confirmed with git), a ⚑ was saved, or the job asked to run again at a set time. Installs wait until degoog has had
# 15 s without a search and no game or other full-screen app is running. Log: watcher.txt next to this file.
$d = Join-Path $env:LOCALAPPDATA 'clean-titles'; $j = Join-Path $d 'job.ps1'; $wjs = Join-Path $d 'ct-wait.js'; $lib = Join-Path $d 'pc-lib.ps1'
# Podman once degoog/to-podman.ps1 moved this PC (its marker file): every docker call below goes to podman.exe
# ($ENG too: First-Line starts the program itself, which a PowerShell function can't redirect)
$ENG = 'docker'
if ((Test-Path (Join-Path $d 'engine-podman.txt')) -and (Get-Command podman.exe -ErrorAction SilentlyContinue)) { $ENG = 'podman.exe'; function docker { & podman.exe @args } }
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
function Git-Exe {
  $g = (Get-Command git -ErrorAction SilentlyContinue).Source
  foreach ($p in @("$env:ProgramFiles\Git\cmd\git.exe", (Join-Path $d 'mingit\cmd\git.exe'))) { if (-not $g -and (Test-Path $p)) { $g = $p } }
  $g
}
# main's commit, straight from GitHub (git ls-remote: not cached), else GitHub's API (NEXT task 45: a failing ls-remote
# used to keep the OLD commit forever, so the job never saw a new main: v229 never installed, lanes ran on old NEXT.md).
# '' when both fail: the job then reads main by name, and $script:mainWhy (CT_MAINERR) puts the reason on the feed.
$script:mainWhy = ''
function Main-Sha {
  $why = @()
  $g = Git-Exe
  if ($g) { try { $env:GIT_TERMINAL_PROMPT = '0'; $l = & $g -c credential.helper= ls-remote https://github.com/acqcath/scripts refs/heads/main 2>&1 | Out-String; if ($l -match '([0-9a-f]{40})') { $script:mainWhy = ''; return $Matches[1] }; $why += "ls-remote: $(($l -replace '\s+', ' ').Trim())" } catch { $why += "ls-remote: $($_.Exception.Message)" } } else { $why += 'git not found' }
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
      $o = & $g -C $repo -c credential.helper= fetch -q --depth 1 origin $ref 2>&1 | Out-String
      if ($LASTEXITCODE -ne 0) { throw "fetch: $(($o -replace '\s+', ' ').Trim())" }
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
function Wait-NotBusy { $n = 0; while (Busy) { if ($n++ -eq 0) { WLog 'a full-screen app is running: the install waits for it to close' }; Start-Sleep -Seconds 60 }; return ($n -gt 0) }
function Container {
  # audit M18: one call (volume filter), the inspect scan only as fallback (same as the job's Get-Degoog; this is a string, so its own copy)
  try { $c = docker ps -q --filter volume=/app/data 2>$null | Select-Object -First 1
    if (-not $c) { $c = docker ps -q 2>$null | Where-Object { (docker inspect $_ --format '{{range .Mounts}}{{.Destination}} {{end}}' 2>$null) -match '/app/data' } | Select-Object -First 1 }
    $c } catch { $null }
}
# Runs a program and returns its first line of output (blocks until it prints one or ends)
function First-Line($exe, $argline) {
  $psi = New-Object Diagnostics.ProcessStartInfo $exe, $argline
  $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.CreateNoWindow = $true
  $p = [Diagnostics.Process]::Start($psi)
  $line = $p.StandardOutput.ReadLine()
  try { if (-not $p.HasExited) { $p.Kill() } } catch {}
  $line
}
# degoog isn't running: sleep until docker reports a container start (if docker itself isn't up yet, it comes up
# with Windows: look again in 30 s)
function Wait-Container { if ($null -eq (First-Line $ENG 'events --filter type=container --filter event=start')) { Start-Sleep -Seconds 30 } }
# What's waiting to be sent right now (pc.json rev; "" = nothing); $null when it can't be read
function Rev($c) { try { $t = docker exec $c cat "$DIRC/pc.json" 2>$null | Out-String; if ($t.Trim()) { return [string](($t | ConvertFrom-Json).rev) }; return '' } catch {}; $null }
function Ms-Until-Timer {
  $f = Join-Path $d 'next-run.txt'
  if (-not (Test-Path $f)) { return 0 }
  try { $ms = [int64](([datetime](Get-Content $f -Raw).Trim()) - (Get-Date)).TotalMilliseconds; return [math]::Max(1, $ms) } catch { return 0 }
}
$sinceF = Join-Path $d 'ntfy-since.txt'
$since = if (Test-Path $sinceF) { (Get-Content $sinceF -Raw).Trim() } else { '' }
$handled = $null
$sha = Main-Sha
$mode = 'idle'   # first: catch up on anything released while the PC was off, once degoog is idle
WLog "watcher started (main $sha)"
while ($true) {
  try {
    $c = Container
    if (-not $c) { Wait-Container; continue }
    if (-not (Test-Path $wjs)) { Get-Files $sha; if (-not (Test-Path $wjs)) { Start-Sleep -Seconds 60; continue } }
    docker cp $wjs "${c}:/tmp/ct-wait.js" 2>$null | Out-Null
    # nothing counts as handled when the watcher starts: reports still waiting from before are sent (one try per start)
    if ($null -eq $handled) { $handled = '' }
    $h = if ($handled) { $handled } else { '-' }; $s = if ($since) { $since } else { '-' }
    $t0 = Get-Date
    $line = First-Line $ENG "exec $c bun /tmp/ct-wait.js $DIRC $TOPIC $s $h $(Ms-Until-Timer) $mode"
    $ev = $null; try { $ev = $line | ConvertFrom-Json } catch {}
    if (-not $ev) {
      # degoog restarted (an install) or the exec failed: look again; a quick failure waits a little first
      if (((Get-Date) - $t0).TotalSeconds -lt 10) { Start-Sleep -Seconds 10 }
      continue
    }
    WLog "woke: $($ev.kind)"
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
    # NEXT task 45: an unreadable main commit is '' (main by name), never the last one seen (that froze installs)
    if ($ev.kind -notin 'reports', 'signin') { $sha = Main-Sha; if (Busy) { $env:CT_BUSY = '1'; Run-Job $sha; $env:CT_BUSY = $null }; if (Wait-NotBusy) { $c3 = Container; if ($c3) { $null = First-Line $ENG "exec $c3 bun /tmp/ct-wait.js $DIRC - - - 0 idle" } } }
    $mode = 'wait'
    $pre = Rev $c
    Run-Job $sha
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
    # run from setup or to-podman (not by the watcher): an older running copy is ended, so the new one starts below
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
# NEXT.md at main's commit, read once per job run (Push-Needs and Start-Lanes share it); '' when it can't be read
$script:nextMd = $null
function Get-NextMd {
  if ($null -ne $script:nextMd) { return $script:nextMd }
  $b = Read-Main 'degoog/wip/NEXT.md'
  $script:nextMd = if ($null -eq $b) { '' } else { [string]$b }
  $script:nextMd
}
# PC notes to degoog (v202, NEXT task 8; task 32: NEXT.md's "## Needs Alex" is no longer read here, the control chat
# restates it): on every wake (no new timer) the PC notes (Notify), the waiting tasks' "when:" and the lane log go to
# degoog as needs.json in the plugin folder. Nothing is toasted and nothing is shown on degoog's page.
function Push-Needs {
  try {
    $md = Get-NextMd
    if ($md) {
      $script:spend = @([regex]::Matches($md, '(?m)^- .*? done (v\d+)\b.*\(cost (~?\$[\d.]+ [\w.-]+)') | Select-Object -Last 5 | ForEach-Object { "$($_.Groups[1].Value) $($_.Groups[2].Value)" })
    }
    # podman-start.ps1 (sign-in start) leaves "...; failed: <what>" when containers didn't come up: a note until it's fine
    $pl = Join-Path $dir 'podman-start.txt'
    if ((Test-Path $pl) -and ((Get-Content $pl -Raw) -match 'failed: (\S.*)')) { Notify "after the PC started, $($Matches[1].Trim()) didn't come up. Say 'podman start failed' in the degoog control chat." 'podman' } else { Clear-Note 'podman' }
    $pc = @(); if (Test-Path $pcNeedsF) { $pc = @(Get-Content $pcNeedsF -Encoding UTF8 | Where-Object { $_ } | ForEach-Object { $p = $_ -split "`t", 3; if ($p.Count -eq 3) { "$($p[1]) $($p[2])" } }) }
    $c = Get-Degoog
    if (-not $c) { return }
    $f = Join-Path $env:TEMP 'ct-needs.json'
    $ll = @(); if (Test-Path $laneLogF) { $ll = @(Get-Content $laneLogF -Encoding UTF8 | Where-Object { $_ } | Select-Object -Last 8 | ForEach-Object { "$_" }) }   # v219: job.lanes on the feed
    if ($script:spend) { $ll = @($ll | Select-Object -Last 7) + "lane cost: $($script:spend -join '; ')" }   # NEXT task 22
    # task 28: the "when:" of each waiting task, checked by the server against its status (met ones wake this job)
    $waits = @(); if ($md) { $o = @($md -split '(?m)^## ' | Where-Object { $_ -like 'Open*' }) | Select-Object -First 1; $waits = @([regex]::Matches([string]$o, '(?m)^(\d+)\.\s.*\[wait:[^\]]*?\bwhen:\s*([^\]]+?)\s*\]') | ForEach-Object { @{ n = "$($_.Groups[1].Value)"; when = "$($_.Groups[2].Value)" } }) }
    [IO.File]::WriteAllText($f, (@{ waits = @($waits); pc = @($pc); lanes = @($ll); at = (Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json -Compress -Depth 3), (New-Object Text.UTF8Encoding $false))
    docker cp $f "${c}:/app/data/plugins/clean-titles/needs.json" | Out-Null; Remove-Item -Force $f -ErrorAction SilentlyContinue
    Log "$(Get-Date -Format s) needs on degoog: $($pc.Count) from the PC"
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
# Lanes start themselves and survive anything (v200 zero-touch hand-off, NEXT task 6; v208 usage-proof, NEXT task 15;
# Alex 2026-12-07: "make sure that i never have to pay attention to usage and theres nothing that can go wrong if all
# my scheduled shit gets blocked at any step of the way"). On every wake the job already has (a release, a ⚑, a retry
# time; never a timer or a poll) read NEXT.md at main's commit and start one new cloud chat per startable task (claude
# --cloud in a headless console, like New-ReportsSession), top of "## Open" first (the list's order is the priority).
#  - Running = a claim stamp < 30 min old, a push to branch lane-tN < 30 min old (lane.sh beat; GitHub's API, no
#    sign-in), or a start from here < 6 min old that has not claimed yet ($claimWait; then it is a failed start, task 45). A lane that died anywhere (usage
#    limit, refused tool, crash, a start that never ran) stops being running and its task is started again; the new
#    chat's `lane.sh claim` takes the dead claim over and refuses a live one, so one task never has two chats.
#  - Startable = under "## Open", no [wait: ...], not running, and not claimed 4 times (or started 8 times) in 24 h
#    (then it waits for the next day: one task that keeps dying can't eat the usage window; job.lanes `paused`).
#  - No lane count cap and no hours rule (Alex, 2026-12-07, task 25: "i will always have room to use claude myself"):
#    every startable task starts, top first, except one whose first-line [area: x] matches a running lane's (or one
#    started this wake): never two lanes in one area; [area: all] runs alone; no tag = no clash. None start until a
#    usage limit the CLI reported lifts.
#  - A start refused for usage/rate limits is silent: job.txt only, no note anywhere; the wake when it lifts is the
#    job's own retry time (NextRun, as reports do since v184). Any other failed start is retried on later wakes (30 min
#    apart); only one still failing 6 h after it first failed becomes a note, worded so Alex fixes it from the phone.
$laneF = Join-Path $dir 'lanes-started.txt'; $laneHoldF = Join-Path $dir 'lanes-hold.txt'
$claimWait = 6   # minutes a started chat has to claim its task (lane.sh claim takes ~1 min) before the start counts as failed
# the whole first message of a PC-started chat: self-contained (a scheduled cloud run gets nothing else from the PC)
function Lane-Prompt($n) { "degoog task ${n} (started by the PC job; nobody reads this chat). First command, from the repo root: git fetch -q --depth=30 origin main && git checkout -q -B work origin/main && cd degoog/wip && sh lane.sh claim ${n} ; then do exactly what it prints (it prints the task and the lane brief). Exit 9 = another chat has it: stop. Do not read NEXT.md, QUICKSTART.md or any spec file whole. Final reply: one word (done, waiting or blocked)." }
# v219 (NEXT task 26: nothing started 19:45-21:08 UTC and job.txt was out of reach): every lane decision of a wake
# (started, failed, held, skipped and why) is logged AND kept in lanes-log.txt (last 8); Push-Needs ships them in
# needs.json and the server puts them on the status feed as job.lanes, so a silent gap is readable from any chat.
$laneLogF = Join-Path $dir 'lanes-log.txt'
function Lane-Log($line) {
  $l = "$(Get-Date -Format s) $line"; Log $l
  try { $k = @(); if (Test-Path $laneLogF) { $k = @(Get-Content $laneLogF -Encoding UTF8 | Where-Object { $_ }) }; $k = @($k) + $l; Set-Content -Path $laneLogF -Value @($k | Select-Object -Last 8) -Encoding UTF8 } catch {}
}
# NEXT task 45: a stop that used to be silent (an early return, an error) writes a job.lanes line, once per reason per
# channel ('lanes', 'install', 'main'), so job.lanes can't go quiet while the job keeps running; the same reason again
# goes to job.txt only (the feed keeps 8 lines). Clear-Stop once that channel worked, so a recurrence shows again.
function Stop-Log($key, $why) {
  $f = Join-Path $dir "stop-$key.txt"; $last = ''; try { if (Test-Path $f) { $last = (Get-Content $f -Raw).Trim() } } catch {}
  if ($last -ne $why) { Lane-Log "${key}: $why"; try { Set-Content -Path $f -Value $why } catch {} } else { Log "$(Get-Date -Format s) ${key}: $why (again)" }
}
function Clear-Stop($key) { Remove-Item (Join-Path $dir "stop-$key.txt") -ErrorAction SilentlyContinue }
function Lane-BeatMin($n, $nowU) {
  try { $b = Invoke-RestMethod "https://api.github.com/repos/acqcath/scripts/branches/lane-t$n" -UserAgent 'degoog-clean-titles-updater' -TimeoutSec 20 -ErrorAction Stop; return ($nowU - ([datetime]$b.commit.commit.committer.date).ToUniversalTime()).TotalMinutes } catch { return $null }
}
# task 28: a one-time wake (next-run.txt, the same one a failed install uses), never moved later; no periodic timer
function Wake-At($when) { $cur = $null; if (Test-Path $nextF) { try { $cur = [datetime](Get-Content $nextF -Raw).Trim() } catch {} }; if (-not $cur -or $cur -le (Get-Date) -or $when -lt $cur) { NextRun $when } }
# the waiting tasks the server says are met (pc.json `met`)
function Met-Waits {
  try { $c = Get-Degoog; if ($c) { $j = (docker exec $c cat /app/data/plugins/clean-titles/pc.json 2>$null | Out-String) | ConvertFrom-Json; return @($j.met | ForEach-Object { "$_" }) } } catch {}
  @()
}
# task 137: a [needs: pc] task (search engines, the feed, the GPU: what no cloud chat reaches) runs HERE, once its own
# [wait:] is met: headless `claude -p` in its own clone (lane-repo, never the reader's sparse clone), the same lane
# prompt, claimed through lane.sh like any lane (the same 'ok' -> claimed/noclaim lines, id pc:<pid>). One at a time,
# stopped after 6 h. Its tools are portable copies in tools\ (no installer, no UAC, nothing on screen): Git's bash,
# gh, python3, bun. GitHub write access: GH_TOKEN, gh-token.txt, gh's own sign-in, or the git credential store
# (never prompted). Only a missing token needs Alex: a PC note; anything else is a job.lanes line and a retry.
$pcLaneF = Join-Path $dir 'lane-pc.txt'   # pid, task, start (o) of the running PC lane
$toolsD = Join-Path $dir 'tools'
function PcLane-Live {
  if (-not (Test-Path $pcLaneF)) { return $null }
  $p = (Get-Content $pcLaneF -Raw).Trim() -split "`t"; $proc = $null
  try { $proc = Get-Process -Id ([int]$p[0]) -ErrorAction Stop } catch {}
  $at = [datetime]::MinValue; try { $at = [datetime]::Parse($p[2], [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::RoundtripKind).ToUniversalTime() } catch {}
  # a reused pid is not our lane: it must have started within 2 min of the recorded start
  if (-not $proc -or $proc.HasExited -or [math]::Abs(($proc.StartTime.ToUniversalTime() - $at).TotalMinutes) -gt 2) { Remove-Item $pcLaneF -ErrorAction SilentlyContinue; return $null }
  if (((Get-Date).ToUniversalTime() - $at).TotalHours -ge 6) { & taskkill.exe /T /F /PID $p[0] 2>&1 | Out-Null; Remove-Item $pcLaneF -ErrorAction SilentlyContinue; Lane-Log "pc lane: task $($p[1]) ran 6 h: stopped"; return $null }
  [pscustomobject]@{ n = $p[1]; pid = $p[0] }
}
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
  } catch { Log "$(Get-Date -Format s) pc lane: $name download failed: $(Short $_.Exception.Message)" }
  $null
}
# what a PC lane needs, or why it can't run: @{ why; env (name -> value); claude }
function PcLane-Env {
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
  $tok = $env:GH_TOKEN; $tf = Join-Path $dir 'gh-token.txt'
  if (-not $tok -and (Test-Path $tf)) { $tok = (Get-Content $tf -Raw).Trim() }
  if (-not $tok) { $o = Run-Quiet $gh 'auth token' $null 20; if ($o) { $tok = $o.Trim() } }
  if (-not $tok -and $g) { $o = Run-Quiet $g 'credential fill' "protocol=https`nhost=github.com`n`n" 20; if ($o -match '(?m)^password=(.+)$') { $tok = $Matches[1].Trim() } }
  if (-not $tok) { return @{ why = 'no GitHub token'; token = $true } }
  $e.GH_TOKEN = $tok; $e.GIT_TERMINAL_PROMPT = '0'; $e.GCM_INTERACTIVE = 'never'; $e.GH_PROMPT_DISABLED = '1'
  $e.CLAUDE_CODE_GIT_BASH_PATH = $bash
  # git asks gh (which reads GH_TOKEN) for github.com, never the credential manager's window
  $e.GIT_CONFIG_COUNT = '2'; $e.GIT_CONFIG_KEY_0 = 'credential.https://github.com.helper'; $e.GIT_CONFIG_VALUE_0 = ''
  $e.GIT_CONFIG_KEY_1 = 'credential.https://github.com.helper'; $e.GIT_CONFIG_VALUE_1 = "!'$($gh -replace '\\', '/')' auth git-credential"
  $e.Path = (@($bin, (Split-Path $gh), (Split-Path $bun), (Split-Path $py), (Split-Path $bash)) -join ';') + ";$env:Path"
  $cl = (Get-Command claude -ErrorAction SilentlyContinue).Source
  @{ why = ''; env = $e; claude = $cl }
}
# starts task $n's lane on this PC; its pc:<pid> id, or '' with $script:pcWhy set
function Start-PcLane($n, $model) {
  $script:pcWhy = ''
  $v = PcLane-Env
  if ($v.why) { $script:pcWhy = $v.why; if ($v.token) { Notify "the PC can't run degoog task $n (it needs the PC): GitHub isn't signed in there. Put a GitHub token with write access to acqcath/scripts in %LOCALAPPDATA%\clean-titles\gh-token.txt on the PC (Remote Desktop, or a dg chat attached to the PC)." 'pclane' }; return '' }
  Clear-Note 'pclane'
  $lr = Join-Path $dir 'lane-repo'
  if (-not (Test-Path (Join-Path $lr '.git'))) { try { $null = Git-Out "clone -q --depth 30 --filter=blob:none https://github.com/acqcath/scripts `"$lr`"" 600 } catch { $script:pcWhy = "clone failed: $(Short $_.Exception.Message)"; return '' } }
  $pf = Join-Path $dir 'lane-pc-prompt.txt'; [IO.File]::WriteAllText($pf, (Lane-Prompt $n))
  $out = Join-Path $dir 'lane-pc-out.txt'
  # a hidden console of its own (cmd /c), so it outlives this job run (stopped after 30 min)
  $cmd = "`"`"$($v.claude)`" -p --permission-mode auto --model $model --output-format json < `"$pf`" > `"$out`" 2>&1`""
  $old = @{}; foreach ($k in $v.env.Keys) { $old[$k] = [Environment]::GetEnvironmentVariable($k, 'Process'); [Environment]::SetEnvironmentVariable($k, $v.env[$k], 'Process') }
  try { $p = Start-Process cmd.exe -ArgumentList '/d', '/c', $cmd -WorkingDirectory $lr -WindowStyle Hidden -PassThru }
  catch { $script:pcWhy = "start failed: $(Short $_.Exception.Message)"; return '' }
  finally { foreach ($k in $old.Keys) { [Environment]::SetEnvironmentVariable($k, $old[$k], 'Process') } }
  Set-Content -Path $pcLaneF -Value "$($p.Id)`t$n`t$($p.StartTime.ToUniversalTime().ToString('o'))"
  "pc:$($p.Id)"
}
function Start-Lanes {
  try {
    if (-not ((Git-Exe) -and (Get-Command claude -ErrorAction SilentlyContinue))) { Stop-Log 'lanes' "none started: $(if (-not (Git-Exe)) { 'git' } else { 'the Claude CLI' }) not found on the PC (PATH $(Short $env:Path))"; return }
    $nowU = (Get-Date).ToUniversalTime()
    if (Test-Path $laneHoldF) { $hu = $null; try { $hu = [datetime](Get-Content $laneHoldF -Raw).Trim() } catch {}; if ($hu -and $hu -gt (Get-Date)) { Wake-At $hu; Lane-Log "lanes held: a usage limit, until $($hu.ToString('s')) (the job wakes itself then)"; return }; Remove-Item $laneHoldF -ErrorAction SilentlyContinue }
    $md = Get-NextMd; if (-not $md) { Wake-At (Get-Date).AddMinutes(10); Stop-Log 'lanes' "none started: NEXT.md unreadable at $(if ($env:CT_MAIN) { $env:CT_MAIN.Substring(0, [Math]::Min(7, $env:CT_MAIN.Length)) } else { 'main' }) ($($script:readWhy)); next try in 10 min"; return }
    $open = @($md -split '(?m)^## ' | Where-Object { $_ -like 'Open*' }) | Select-Object -First 1
    if (-not $open) { Stop-Log 'lanes' "none started: NEXT.md has no '## Open' section ($($md.Length) chars read)"; return }
    $inv = [Globalization.CultureInfo]::InvariantCulture
    $done = @(); if (Test-Path $laneF) { $done = @(Get-Content $laneF | ForEach-Object { $p = $_ -split "`t"; if ($p.Count -ge 3) { try { [pscustomobject]@{ at = [datetime]::Parse($p[0], $inv, [Globalization.DateTimeStyles]::RoundtripKind).ToUniversalTime(); key = $p[1]; how = $p[2]; id = $(if ($p.Count -ge 4) { $p[3] } else { '' }) } } catch {} } }) }
    # task 45: lanes-started.txt had no limit; only its last day is read (the 6 h note's first failure at most a few
    # days back), so lines older than 7 days go
    if ($done.Count -and @($done | Where-Object { ($nowU - $_.at).TotalDays -ge 7 }).Count) { try { Set-Content -Path $laneF -Value @(Get-Content $laneF | Where-Object { $q = ($_ -split "`t")[0]; try { ($nowU - [datetime]::Parse($q, $inv, [Globalization.DateTimeStyles]::RoundtripKind).ToUniversalTime()).TotalDays -lt 7 } catch { $false } }) } catch {} }
    $met = @(Met-Waits); $pcRun = PcLane-Live
    $nc = New-Object System.Collections.Generic.List[datetime]   # task 71: this wake's noclaims
    $tasks = @([regex]::Matches($open, '(?m)^(\d+)\.\s+(.*)$') | ForEach-Object {
      $t = $_.Groups[2].Value; $claimM = $null
      # an unreadable claim time counts as old: a dead lane's odd stamp must never block the task (lane.sh claim re-checks)
      if ($t -match '\[claimed') { $claimM = 1e9; if ($t -match '\[claimed (\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)') { try { $claimM = ($nowU - [datetime]::ParseExact("$($Matches[1]) $($Matches[2])", 'yyyy-MM-dd HH:mm', $inv, [Globalization.DateTimeStyles]'AssumeUniversal,AdjustToUniversal')).TotalMinutes } catch {} } }
      $key = (($t -replace '\[(claimed|wait|small)[^\]]*\]', '') -replace '\s+', ' ').Trim(); if ($key.Length -gt 60) { $key = $key.Substring(0, 60) }
      $mine = @($done | Where-Object { $_.key -eq $key })
      $lastOk = @($mine | Where-Object { $_.how -eq 'ok' } | Sort-Object at | Select-Object -Last 1)
      # left = minutes until this task stops counting as running (task 28: the job wakes then, so a dead lane restarts)
      $left = 0; if ($null -ne $claimM -and $claimM -lt 30) { $left = 30 - $claimM }
      # task 45 (2026-12-08: "lane started" at 12:58 and 13:19 ET, no claim ever landed, then "4 starts in 24 h"): a start
      # counts only once its chat claims. Each start is checked: claimed on main after the start = a 'claimed' line;
      # none within $claimWait min = a 'noclaim' line, logged as a failed start (job.lanes), and the same chat gets
      # the prompt once more through `claude -p --cloud <id>` (queued; the path ⚑ reports use) before the next retry.
      $nm = $_.Groups[1].Value
      # (only starts of the last 3 h: an older unchecked one, from before v232, is left alone)
      if ($lastOk.Count -and ($nowU - $lastOk[0].at).TotalHours -lt 3 -and -not @($mine | Where-Object { $_.how -in 'claimed', 'noclaim' -and $_.at -ge $lastOk[0].at }).Count) {
        $since = ($nowU - $lastOk[0].at).TotalMinutes
        if ($null -ne $claimM -and $claimM -le $since + 1) {
          Add-Content -Path $laneF -Value "$($nowU.ToString('o'))`t$key`tclaimed`t$($lastOk[0].id)"
          Lane-Log "lane claimed: task $nm, $([math]::Max(0, [int]($since - $claimM))) min after its start"; Clear-Note ([WildcardPattern]::Escape("lane:$key"))
        } elseif ($since -ge $claimWait) {
          Add-Content -Path $laneF -Value "$($nowU.ToString('o'))`t$key`tnoclaim`t$($lastOk[0].id)"
          $r = $null; if ($lastOk[0].id -like 'pc:*') { $r = @{ ok = $false; text = "a PC lane: $(Short (Get-Content (Join-Path $dir 'lane-pc-out.txt') -Raw -ErrorAction SilentlyContinue))" } }
          else { try { $r = Send-ToSession $lastOk[0].id (Lane-Prompt $nm) 120000 } catch { $r = @{ ok = $false; text = $_.Exception.Message } } }
          Lane-Log "lane start failed: task $nm, chat $($lastOk[0].id) never claimed in $([int]$since) min; prompt sent to it again (CLI: $(if ($r.ok) { 'ok' } else { Short $r.text })); a new chat in 31 min if it still hasn't"
          $mine = @($mine) + [pscustomobject]@{ at = $nowU; key = $key; how = 'noclaim'; id = $lastOk[0].id }; $nc.Add($nowU)
        } else { $left = [math]::Max($left, $claimWait - $since) }
      }
      $live = $left -gt 0; if ($pcRun -and $pcRun.n -eq $nm) { $live = $true; $left = [math]::Max($left, 30) }
      # only a claim gone quiet asks GitHub for the lane's last beat (one unauthenticated call per such task)
      if (-not $live -and $null -ne $claimM) { $bm = Lane-BeatMin $_.Groups[1].Value $nowU; if ($null -ne $bm -and $bm -lt 30) { $live = $true; $left = 30 - $bm } }
      $area = if ($t -match '\[area:\s*([^\]]+?)\s*\]') { $Matches[1].ToLower() } else { '' }
      [pscustomobject]@{ n = $_.Groups[1].Value; key = $key; wait = (($t -match '\[wait:') -and ($met -notcontains $_.Groups[1].Value)); pc = $t -match '\[needs:\s*pc'; left = $left; claimed = $null -ne $claimM; cm = $claimM; live = $live; mine = $mine; area = $area; small = $t -match '\[small\]' }
    })
    # a failed start's note goes once its task is running, waits or left the list
    if (Test-Path $pcNeedsF) { foreach ($nk in @(Get-Content $pcNeedsF -Encoding UTF8 | ForEach-Object { ($_ -split "`t")[0] } | Where-Object { $_ -like 'lane:*' })) { if (-not @($tasks | Where-Object { "lane:$($_.key)" -eq $nk -and -not $_.wait -and -not $_.live }).Count) { Clear-Note ([WildcardPattern]::Escape($nk)) } } }
    # task 25: areas of running lanes ('all' = nothing else runs beside it; '' = untagged, clashes with nothing but 'all')
    $busy = New-Object System.Collections.Generic.List[string]; foreach ($lv in @($tasks | Where-Object { $_.live })) { $busy.Add($lv.area) }
    # v219: why each task did not start this wake, one line (job.lanes on the feed)
    $skip = New-Object System.Collections.Generic.List[string]; $started = New-Object System.Collections.Generic.List[string]
    # task 71 (2026-12-10 job.lanes): a chat that never claims is not broken, it is queued behind the account's usage
    # limit: every one claimed at the next 5-h reset (claims in bursts at 08:1x, 13:1x, 18:1x UTC, 30 min to 5 h after
    # the start), the re-sent prompt with them. A new chat every 31 min only queued duplicates and used up the 8-a-day
    # start cap. So after a noclaim no new chat starts (any task) until some chat claims after it (the limit lifted) or
    # 5 h pass; the queued chats run by themselves at the reset.
    $lastClaim = @(@($done | Where-Object { $_.how -eq 'claimed' } | ForEach-Object { $_.at }) + @($tasks | Where-Object { $null -ne $_.cm -and $_.cm -lt 1e8 } | ForEach-Object { $nowU.AddMinutes(-$_.cm - 1) }) | Sort-Object | Select-Object -Last 1)
    $stallAt = @(@($done | Where-Object { $_.how -eq 'noclaim' } | ForEach-Object { $_.at }) + @($nc) | Where-Object { ($nowU - $_).TotalHours -lt 5 -and (-not $lastClaim.Count -or $_ -gt $lastClaim[0]) } | Sort-Object | Select-Object -First 1)
    foreach ($k in $tasks) {
      if ($k.live) { Wake-At (Get-Date).AddMinutes($k.left + 1); if (-not $k.wait) { $skip.Add("$($k.n) running") }; continue }
      if ($k.wait) { continue }
      if ($busy -contains 'all' -or ($k.area -eq 'all' -and $busy.Count) -or ($k.area -and $busy -contains $k.area)) { $skip.Add("$($k.n) area $(if ($k.area) { $k.area } else { '-' }) busy"); continue }
      # the cap counts chats that claimed and then died (a start that never claimed is a failed start: 31 min retry)
      $day = @($k.mine | Where-Object { $_.how -eq 'claimed' -and ($nowU - $_.at).TotalHours -lt 24 })
      if ($day.Count -ge 4) { if (-not @($k.mine | Where-Object { $_.how -eq 'paused' -and ($nowU - $_.at).TotalHours -lt 24 }).Count) { Add-Content -Path $laneF -Value "$($nowU.ToString('o'))`t$($k.key)`tpaused`t"; Lane-Log "lane paused: task $($k.n) claimed 4 times in 24 h without finishing" }; Wake-At (Get-Date).AddHours(24 - ($nowU - (@($day | Sort-Object at)[$day.Count - 4]).at).TotalHours).AddMinutes(1); $skip.Add("$($k.n) paused (4 claims in 24 h)"); continue }
      # and every start, claimed or not, at most 8 a day (usage)
      $allDay = @($k.mine | Where-Object { $_.how -eq 'ok' -and ($nowU - $_.at).TotalHours -lt 24 })
      if ($allDay.Count -ge 8) { Wake-At (Get-Date).AddHours(24 - ($nowU - (@($allDay | Sort-Object at)[$allDay.Count - 8]).at).TotalHours).AddMinutes(1); $skip.Add("$($k.n) paused (8 starts in 24 h)"); continue }
      $lastFail = @($k.mine | Where-Object { $_.how -in 'fail', 'noclaim' } | Sort-Object at | Select-Object -Last 1)
      if ($lastFail.Count -and ($nowU - $lastFail[0].at).TotalMinutes -lt 30) { Wake-At (Get-Date).AddMinutes(31 - ($nowU - $lastFail[0].at).TotalMinutes); $skip.Add("$($k.n) failed $([int]($nowU - $lastFail[0].at).TotalMinutes) min ago"); continue }
      if ($stallAt.Count) { Wake-At $stallAt[0].AddHours(5).ToLocalTime().AddMinutes(1); $skip.Add("$($k.n) held (chats queued since $($stallAt[0].ToString('HH:mm')) UTC: usage limit)"); continue }
      # NEXT task 22 (tokens): a task marked [small] gets Sonnet (half Opus's price) the first time; one that did not
      # finish (its tests failed, it died) and every other task gets Opus
      $model = if ($k.small -and -not @($k.mine | Where-Object { $_.how -eq 'claimed' }).Count) { 'sonnet' } else { 'opus' }
      # task 137: a [needs: pc] task never starts in the cloud: this PC runs it (one at a time)
      if ($k.pc) {
        if ($pcRun) { $skip.Add("$($k.n) needs the PC: PC lane busy (task $($pcRun.n))"); continue }
        $id = Start-PcLane $k.n $model
        if (-not $id) { Wake-At (Get-Date).AddMinutes(31); $skip.Add("$($k.n) needs the PC: $script:pcWhy"); continue }
        Add-Content -Path $laneF -Value "$($nowU.ToString('o'))`t$($k.key)`tok`t$id"
        Lane-Log "lane started on the PC: task $($k.n) ($model) as $id; claim check in $claimWait min"; $started.Add($k.n); $busy.Add($k.area); $pcRun = PcLane-Live; Wake-At (Get-Date).AddMinutes($claimWait + 1); continue
      }
      $repo = Join-Path $dir 'repo'
      if (-not (Test-Path (Join-Path $repo '.git'))) { $repo = Repo-Dir }
      $ps1 = Join-Path $dir 'new-session.ps1'; $pf = Join-Path $dir 'lane-prompt.txt'; $of = Join-Path $dir 'lane-id.txt'
      Remove-Item $of, "$of.screen" -ErrorAction SilentlyContinue
      [IO.File]::WriteAllText($ps1, $newSessPs, (New-Object Text.UTF8Encoding $true)); [IO.File]::WriteAllText($pf, (Lane-Prompt $k.n))
      # task 45: --permission-mode auto (a scheduled chat has nobody to approve its first command); a CLI that refuses
      # the flag gets one plain start right after (its screen names the option), logged
      $perm = 'auto'
      foreach ($try in 1, 2) {
        Remove-Item $of, "$of.screen" -ErrorAction SilentlyContinue
        $args0 = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$ps1`"", "`"$pf`"", "`"$of`"", "`"$repo`"", '200', $model, $(if ($perm) { $perm } else { '""' }), '60')
        try { $p = Start-Process conhost.exe -ArgumentList (@('--headless', 'powershell.exe') + $args0) -PassThru -WindowStyle Hidden; if (-not $p.WaitForExit(330000)) { try { $p.Kill() } catch {} } } catch {}
        if ($perm -and -not (Test-Path $of) -and (Test-Path "$of.screen") -and ((Get-Content "$of.screen" -Raw) -match 'permission.?mode|unknown option|invalid')) { Log "$(Get-Date -Format s) lane start: the CLI refused --permission-mode auto: $(Short (Get-Content "$of.screen" -Raw))"; $perm = ''; continue }
        break
      }
      $id = if (Test-Path $of) { (Get-Content $of -Raw).Trim() } else { '' }; Remove-Item $of -ErrorAction SilentlyContinue
      if ($id -match "^$sessRe$") {
        if (Test-Path "$of.screen") { Log "$(Get-Date -Format s) lane start (task $($k.n)) screen after $id`: $((Get-Content "$of.screen" -Raw).Trim())"; Remove-Item "$of.screen" -ErrorAction SilentlyContinue }
        Add-Content -Path $laneF -Value "$($nowU.ToString('o'))`t$($k.key)`tok`t$id"
        Lane-Log "lane started: task $($k.n) ($model$(if (-not $perm) { ', no auto mode' })) in $id$(if ($k.claimed) { ' (its last chat went quiet 30+ min)' }); claim check in $claimWait min"; $started.Add($k.n); Clear-Note 'signin'; $busy.Add($k.area); Wake-At (Get-Date).AddMinutes($claimWait + 1); continue
      }
      $why = Start-Why $of "lane start (task $($k.n))" $false
      if ($why -eq 'usage') {
        # silent (Alex never hears about usage): no starts until the limit lifts, and the job wakes itself then
        $when = Limit-Until $script:limitText; Set-Content -Path $laneHoldF -Value $when.ToString('s')
        Wake-At $when   # audit M20: was a copy of Wake-At's body
        Lane-Log "lane start for task $($k.n) hit a usage limit: lanes wait until $($when.ToString('s'))"; $skip.Add("$($k.n)+ held (usage)"); break
      }
      Add-Content -Path $laneF -Value "$($nowU.ToString('o'))`t$($k.key)`tfail`t"
      Lane-Log "lane start failed: task $($k.n) ($(if ($why) { $why } else { 'reason unknown' })); retried in 31 min"
      # v219: the retry gets its own wake (before, a failed start waited for the next release or ⚑, which can be hours)
      Wake-At (Get-Date).AddMinutes(31)
      # a note only once starts have kept failing for 6 h (the first failure since the last good start)
      $okAt = @($k.mine | Where-Object { $_.how -eq 'claimed' } | ForEach-Object { $_.at } | Sort-Object | Select-Object -Last 1)
      $f0 = @($k.mine | Where-Object { $_.how -in 'fail', 'noclaim' -and (-not $okAt.Count -or $_.at -gt $okAt[0]) } | ForEach-Object { $_.at } | Sort-Object | Select-Object -First 1)
      if ($f0.Count -and ($nowU - $f0[0]).TotalHours -ge 6) {
        if ($why -eq 'signin') { Notify (Signin-Note) 'signin' }
        else { Notify "the PC hasn't been able to start the chat for degoog task $($k.n) for 6 hours (job.txt says why). Reply 'go' in the degoog control chat." "lane`:$($k.key)" }
      }
      # v219: one task failing no longer stops the others (only a signed-out CLI fails them all)
      if ($why -eq 'signin') { $skip.Add("rest: CLI signed out"); break }
    }
    if ($skip.Count -or $started.Count) { Lane-Log "lanes this wake: started $(if ($started.Count) { $started -join ',' } else { 'none' }); not started: $(if ($skip.Count) { $skip -join '; ' } else { '-' })"; Clear-Stop 'lanes' }
    else { Stop-Log 'lanes' "none started: nothing startable ($($tasks.Count) open tasks, all waiting)" }
  } catch { Stop-Log 'lanes' "stopped by an error: $(Short $_.Exception.Message) (line $($_.InvocationInfo.ScriptLineNumber)); retried in 31 min"; Wake-At (Get-Date).AddMinutes(31) }
}
# task 150 (Alex 2026-12-19: 'pause all tasks and report runs until i say run in a dg chat'): degoog/wip/PAUSED.md on
# main = no lane starts and no report goes to the reports chat (they stay queued on the server, none lost); claimed lanes
# finish. The control chat's 'run' deletes it (lane.sh note; the ping workflow wakes the PC), the next wake goes on as
# before. Only a 404 means "not paused"; any other failure keeps the last answer (paused.txt), so a bad read changes nothing.
$pausedF = Join-Path $dir 'paused.txt'
function Get-Paused {
  $ref = if ($env:CT_MAIN) { $env:CT_MAIN } else { 'main' }
  try { $b = Http-Text "https://raw.githubusercontent.com/acqcath/scripts/$ref/degoog/wip/PAUSED.md" '*/*' 20; $since = (([string]$b -split "`n")[0]).Trim(); Set-Content -Path $pausedF -Value $since; return $since }
  catch {
    $st = $null; try { $st = [int]$_.Exception.InnerException.Response.StatusCode } catch {}
    if ($st -eq 404 -or "$($_.Exception.Message)" -match '\(404\)') { Remove-Item $pausedF -ErrorAction SilentlyContinue; return $null }
    if (Test-Path $pausedF) { return (Get-Content $pausedF -Raw).Trim() }; return $null
  }
}
# Plan step 2 (Alex 2026-12-22, NEXT.md task 177): degoog/runner.js runs the task chats from branch `queue` and records every
# outcome; this only keeps it current and starts it. A new version must pass its own self-test on this PC first, else the
# one that works stays and a PC note says so. It holds a local port while it runs, so a second start ends at once; it asks for
# the next look itself (next-run.txt), also in case it dies.
function Start-Runner {
  try {
    $home2 = Join-Path $dir 'runner'; New-Item -ItemType Directory -Force -Path $home2 | Out-Null
    $v = PcLane-Env
    if ($v.why) { Stop-Log 'runner' "not started: $($v.why)"; if ($v.token) { Notify "the PC can't run degoog tasks: GitHub isn't signed in there. Put a GitHub token with write access to acqcath/scripts in %LOCALAPPDATA%\clean-titles\gh-token.txt on the PC (Remote Desktop, or a dg chat attached to the PC)." 'runner' } else { Wake-At (Get-Date).AddMinutes(31) }; return }
    if (-not $v.claude) { Stop-Log 'runner' 'not started: no Claude CLI on the PC'; return }
    # bun from the lane tools, the CLI's real program (a .cmd can't take the result form's quotes)
    $old = @{}; foreach ($k in $v.env.Keys) { $old[$k] = [Environment]::GetEnvironmentVariable($k, 'Process'); [Environment]::SetEnvironmentVariable($k, $v.env[$k], 'Process') }
    try {
      $bun = (Get-Command bun.exe -ErrorAction SilentlyContinue).Source
      $cl = (Get-Command claude.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source; if (-not $cl) { $cl = $v.claude }
      $liveF = Join-Path $home2 'runner.js'; $newF = Join-Path $home2 'new.js'; $why = ''
      $code = Read-Main 'degoog/runner.js'
      if ($code -and (-not (Test-Path $liveF) -or [IO.File]::ReadAllText($liveF) -ne $code)) {
        [IO.File]::WriteAllText($newF, $code)
        $o = Run-Quiet $bun "`"$newF`" selftest" $null 60
        if ($o -match 'selftest ok') { Move-Item $newF $liveF -Force; Clear-Note 'runner'; Lane-Log 'runner: new version in place (its self-test passed)' }
        else { $why = 'the new version failed its self-test'; Lane-Log "runner: $why; the one before stays"; Notify "degoog's new task runner failed its self-test on the PC, so the version before it keeps running." 'runner' }
      }
      if (-not (Test-Path $liveF)) { Stop-Log 'runner' "not started: $(if ($why) { $why } else { "runner.js unreadable ($($script:readWhy))" })"; Wake-At (Get-Date).AddMinutes(31); return }
      $env:CTR_HOME = $home2; $env:CTR_CLAUDE = $cl; $env:CTR_NEXT = $nextF; $env:CTR_ENGINE = $(if ($ctPodman) { 'podman.exe' } else { 'docker.exe' })
      # what stopped it last time, then everything a task needs tried for real: a reason is on the feed at once, never a silent end
      $ef = Join-Path $home2 'error.txt'; if (Test-Path $ef) { Lane-Log "runner: it stopped last time: $(Short (Get-Content $ef -Raw -Encoding UTF8))"; Remove-Item $ef -ErrorAction SilentlyContinue }
      $o = Run-Quiet $bun "`"$liveF`" check" $null 180
      if ($o -notmatch '^ready') { Stop-Log 'runner' "not started: $(if ($o) { Short $o } else { 'its check gave no answer in 3 min' })"; Notify "degoog's task runner can't start on the PC: $(if ($o) { Short ($o -replace '^not ready: ') } else { 'its check gave no answer' }) (the dg chat fixes this; the PC tries again every 10 min)" 'runner-start'; Wake-At (Get-Date).AddMinutes(10); return }
      Clear-Note 'runner-start'   # a note reaches the feed at once; the lane lines only with its hourly post
      $p = Start-Process $bun -ArgumentList "`"$liveF`"", 'run' -WorkingDirectory $home2 -WindowStyle Hidden -PassThru
      Stop-Log 'runner' 'started'
    } finally { foreach ($k in $old.Keys) { [Environment]::SetEnvironmentVariable($k, $old[$k], 'Process') } }
  } catch { Stop-Log 'runner' "not started: $(Short $_.Exception.Message) (line $($_.InvocationInfo.ScriptLineNumber))"; Wake-At (Get-Date).AddMinutes(31) }
}
function SendReports {
  Check-Signin
  $p = Get-Paused
  if ($null -ne $p) { Stop-Log 'lanes' "lane/report skipped: paused (degoog/wip/PAUSED.md since $p)"; Wake-At (Get-Date).AddHours(1) }   # hourly look in case the unpause ping is lost
  else { SendReportsCore; Start-Lanes }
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
# a full-screen app is open (the watcher holds installs and reports back): the task runner and the status post still go on
if ($env:CT_BUSY) { Start-Runner; Push-Needs; PostStatus; return }
try {
  # Version = a hash of the installer itself (raw files carry no commit id); unchanged file = 304, nothing to do
  $inst = Join-Path $dir 'installer.ps1'
  # main unchanged since the last look = nothing to do but the reports (the watcher passes main's commit in CT_MAIN)
  $seen = Join-Path $dir 'main-seen.txt'
  $tPend = (Test-Path $tried) -and ((Get-Content $tried -Raw) -notmatch ' ok ')
  # NEXT task 45: the watcher couldn't read main's commit (git ls-remote and GitHub's API both failed): main is read by name
  if ($env:CT_MAINERR) { Stop-Log 'main' "the watcher couldn't read main's commit ($env:CT_MAINERR): reading main by name" } else { Clear-Stop 'main' }
  if ($env:CT_MAIN -and -not $tPend -and (Test-Path $seen) -and (Get-Content $seen -Raw).Trim() -eq $env:CT_MAIN -and (Test-Path $inst)) { Stop-Log 'install' "nothing new: main $($env:CT_MAIN.Substring(0, [Math]::Min(7, $env:CT_MAIN.Length))) already looked at"; SendReports; return }
  # NEXT task 45: install.ps1 by any route (raw, git, API); main by name keeps the cheap ETag check first
  $code = $null
  if (-not $env:CT_MAIN) { try { $code = (Get-Cond 'https://raw.githubusercontent.com/acqcath/scripts/main/degoog/install.ps1' $inst '*/*').body } catch { Log "$(Get-Date -Format s) install.ps1 raw read failed: $($_.Exception.Message)" } }
  if (-not $code) { $code = Read-Main 'degoog/install.ps1' 60 }
  if (-not $code) { throw "install.ps1 unreadable by every route ($($script:readWhy))" }
  if ($env:CT_MAIN) { [IO.File]::WriteAllText($inst, $code, (New-Object Text.UTF8Encoding $true)); Set-Content -Path $seen -Value $env:CT_MAIN }
  if ($code -notmatch 'clean-titles') { Stop-Log 'install' "main's install.ps1 doesn't look like degoog's ($($code.Length) chars): not installed"; SendReports; return }
  $sha = -join ([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($code)) | Select-Object -First 8 | ForEach-Object { $_.ToString('x2') })
  if ((Test-Path $mark) -and ((Get-Content $mark -Raw).Trim() -eq $sha)) { Stop-Log 'install' "up to date: main's install.ps1 is $(if ($code -match '(?m)^// clean-titles (v\d+)') { $Matches[1] } else { 'unversioned' }), installed (installer $sha)"; SendReports; return }
  $t = if (Test-Path $tried) { (Get-Content $tried -Raw).Trim() -split ' ' } else { @() }
  $age = if ($t.Count -ge 3) { ((Get-Date) - [datetime]$t[2]).TotalMinutes } else { 1e9 }
  if ($t.Count -ge 3 -and $t[0] -eq $sha -and $t[1] -eq 'fail' -and $age -lt 60) { NextRun ([datetime]$t[2]).AddMinutes(60); Stop-Log 'install' "installer $sha failed $([int]$age) min ago: retried after an hour"; SendReports; return }
  if ($t.Count -ge 3 -and $t[0] -eq $sha -and $t[1] -eq 'pending') {
    $wait = [math]::Min(10 * [math]::Pow(2, [math]::Max(0, [int]$(if ($t.Count -ge 4) { $t[3] } else { 1 }) - 1)), 360)
    if ($age -lt $wait) { NextRun ([datetime]$t[2]).AddMinutes($wait); Stop-Log 'install' "installer $sha installed; the AI part isn't up yet: self-check again in $([int]($wait - $age)) min"; SendReports; return }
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
      SendReports; return
    }
  }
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
SendReports
