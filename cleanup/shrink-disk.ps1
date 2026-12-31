# Gives Windows back the space podman's Linux disk (ext4.vhdx) no longer uses: the file only ever grows (task 298, 2026-12-27:
# 130.9 GB on disk, 36 GB used inside). Needs an admin terminal (diskpart). degoog and Materialious are down while it runs.
#   irm https://api.github.com/repos/acqcath/scripts/contents/cleanup/shrink-disk.ps1 -Headers @{Accept='application/vnd.github.raw'} | iex
#   dry run (no admin, changes nothing): $env:CT_DRY = 1; irm ... | iex; Remove-Item Env:CT_DRY
# Order: admin, sizes (stop under 20 GB to gain), hold the task runner and wait for running tasks, note the running containers,
# stop the podman machine and WSL, diskpart (attach readonly, compact, detach), start everything the way sign-in does
# (podman-start.ps1 from the Run key, as Alex, not as admin), check containers + degoog + Materialious, release the runner.
# Once anything is stopped, everything is started again whatever fails. Never sparse mode, never deletes, moves or resizes the file.
# Test hooks (test/shrinkdisk.test.js): CT_PODMAN, CT_WSL, CT_DISKPART, CT_START (made-up commands), CT_HOME, CT_VHDX,
# CT_ADMIN, CT_URLS, CT_MIN_GAIN_GB, CT_POLL_S, CT_WAIT_MAX_S, CT_UP_MAX_S, CT_NOCLIP.
& {
  param([switch]$DryRun)
  $ProgressPreference = 'SilentlyContinue'; $ErrorActionPreference = 'Continue'
  $dry = $DryRun -or $env:CT_DRY -eq '1'
  $o = New-Object System.Collections.Generic.List[string]
  $t0 = Get-Date
  function Txt($s) { "$s" -replace "`0", '' }
  function Say($s, $c = 'Gray') { $s = Txt $s; $o.Add($s); Write-Host $s -ForegroundColor $c }
  function Clip { if ($env:CT_NOCLIP -ne '1') { try { Set-Clipboard -Value ($o -join "`r`n") } catch {} } }
  function Head($n, $t) { Say "[$n/9] $t" Cyan; Clip }
  function Bad($s) { Say "ERROR: $s" Yellow; Clip }
  function Would($s) { Say "  dry run, would: $s" DarkYellow }
  function Banner($s, $ok) { $state.bannered = $true; Clip; if ($ok) { Write-Host ">>> $s <<<" -ForegroundColor Black -BackgroundColor Green } else { Write-Host ">>> $s <<<" -ForegroundColor White -BackgroundColor Red }; $o.Add(">>> $s <<<"); Clip; try { [console]::beep() } catch {} }
  # a native command: every output line (also errors) goes to the screen and the clipboard; returns the exit code
  function Native($exe, [string[]]$a) {
    $global:LASTEXITCODE = 0
    try { & $exe @a 2>&1 | ForEach-Object { $l = (Txt $_).TrimEnd(); if ($l.Trim()) { Say "    $l" DarkGray } } } catch { Say "    $_" Yellow; return 1 }
    $LASTEXITCODE
  }
  function Quiet($exe, [string[]]$a) { $global:LASTEXITCODE = 0; try { @(& $exe @a 2>$null | ForEach-Object { (Txt $_).Trim() } | Where-Object { $_ }) } catch { @() } }
  function GB($b) { [math]::Round($b / 1GB, 1) }

  $pm = if ($env:CT_PODMAN) { $env:CT_PODMAN } else { (Get-Command podman.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source }
  $wsl = if ($env:CT_WSL) { $env:CT_WSL } else { 'wsl.exe' }
  $dp = if ($env:CT_DISKPART) { $env:CT_DISKPART } else { 'diskpart.exe' }
  $ct = if ($env:CT_HOME) { $env:CT_HOME } else { Join-Path $env:LOCALAPPDATA 'clean-titles' }
  $rhome = Join-Path $ct 'runner'; $holdF = Join-Path $rhome 'hold'; $runsD = Join-Path $rhome 'runs'
  $minGain = if ($env:CT_MIN_GAIN_GB) { [double]$env:CT_MIN_GAIN_GB } else { 20 }
  $pollS = if ($env:CT_POLL_S) { [int]$env:CT_POLL_S } else { 30 }
  $waitMax = if ($env:CT_WAIT_MAX_S) { [int]$env:CT_WAIT_MAX_S } else { 3 * 3600 }
  $upMax = if ($env:CT_UP_MAX_S) { [int]$env:CT_UP_MAX_S } else { 300 }
  $urls = if ($env:CT_URLS) { $env:CT_URLS } else { 'degoog=http://127.0.0.1:4444/;Materialious=http://127.0.0.1:3011/' }
  $state = @{ held = $false; oldHold = $null; ourHold = ''; stopped = $false; started = $false; downAt = $null; upAt = $null; before = @(); sizeBefore = 0; ok = $true; listed = $false; bannered = $false }

  # the tasks the runner has going now: runs\<id>.json whose pid is alive (a task held by a usage limit keeps its file, not its process)
  function Running-Tasks {
    @(Get-ChildItem -LiteralPath $runsD -Filter *.json -ErrorAction SilentlyContinue | ForEach-Object {
      $j = $null; try { $j = Get-Content -LiteralPath $_.FullName -Raw | ConvertFrom-Json } catch {}
      if ($j -and $j.pid -and (Get-Process -Id ([int]$j.pid) -ErrorAction SilentlyContinue)) { $_.BaseName }
    })
  }
  function Poke-Runner { try { $c = New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1', 47119); $c.Close() } catch {} }
  function Release-Runner {
    if (-not $state.held) { return }
    $cur = ''; try { $cur = (Get-Content -LiteralPath $holdF -Raw).Trim() } catch {}
    if ($cur -eq $state.ourHold) { if ($null -eq $state.oldHold) { Remove-Item -LiteralPath $holdF -Force } else { [IO.File]::WriteAllText($holdF, $state.oldHold) } ; Say '  runner released: tasks start again' Green }
    else { Say "  runner hold was changed meanwhile (now $cur): left as it is" }
    $state.held = $false; Poke-Runner
  }
  function Names-Up { Quiet $pm @('ps', '--format', '{{.Names}}') }
  # how sign-in starts podman: the Run key's command (podman-start.ps1), run as Alex without admin rights through a one-off scheduled
  # task (an admin-started machine makes podman's pipe admin-only for the watcher). Removed again after.
  function Start-All {
    if ($state.started) { return }; $state.started = $true
    if ($env:CT_START) { $c = Native $env:CT_START @(); if ($c) { Bad "start command exit $c" }; return }
    $line = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -ErrorAction SilentlyContinue).'degoog podman'
    $ps1 = Join-Path $ct 'podman-start.ps1'
    if (-not $line) { $line = "powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$ps1`""; Say '  no Run key line: starting podman-start.ps1 directly' Yellow }
    $exe, $arg = if ($line -match '^\s*"([^"]+)"\s*(.*)$') { $Matches[1], $Matches[2] } elseif ($line -match '^\s*(\S+)\s*(.*)$') { $Matches[1], $Matches[2] } else { '', '' }
    $log = Join-Path $ct 'podman-start.txt'; $before = if (Test-Path -LiteralPath $log) { (Get-Item -LiteralPath $log).LastWriteTime } else { [datetime]::MinValue }
    $name = 'clean-titles shrink-disk restart'
    try {
      $who = [Security.Principal.WindowsIdentity]::GetCurrent().Name
      Register-ScheduledTask -TaskName $name -Force -Action (New-ScheduledTaskAction -Execute $exe -Argument $arg) -Principal (New-ScheduledTaskPrincipal -UserId $who -LogonType Interactive -RunLevel Limited) -Settings (New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 20)) -ErrorAction Stop | Out-Null
      Start-ScheduledTask -TaskName $name -ErrorAction Stop
      $end = (Get-Date).AddMinutes(20)
      $s0 = Get-Date
      do {
        Start-Sleep -Seconds 3; $done = (Test-Path -LiteralPath $log) -and (Get-Item -LiteralPath $log).LastWriteTime -gt $before
        $gone = ((Get-Date) - $s0).TotalSeconds -gt 20 -and (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue).State -ne 'Running'
      } until ($done -or $gone -or (Get-Date) -gt $end)
      if (-not $done) { Bad "podman-start.ps1 did not finish ($(if ($gone) { "the task ended, result $((Get-ScheduledTaskInfo -TaskName $name -ErrorAction SilentlyContinue).LastTaskResult)" } else { 'still going after 20 min' }))" }
    } catch {
      Bad "could not start it as a scheduled task ($($_.Exception.Message)): running podman-start.ps1 here instead"
      if (Test-Path -LiteralPath $ps1) { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $ps1 2>&1 | ForEach-Object { Say "    $_" DarkGray } } else { Native $pm @('machine', 'start') | Out-Null }
    } finally { Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue }
    if (Test-Path -LiteralPath $log) { Say "  podman-start.txt: $((Get-Content -LiteralPath $log -Raw).Trim())" }
  }
  function Answers($u) {
    try { Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 10 -MaximumRedirection 0 -ErrorAction Stop | Out-Null; $true }
    catch { [bool]$_.Exception.Response }
  }

  try {
    if ($dry) { Say 'shrink podman disk: DRY RUN, nothing is stopped or changed (~20 s)' } else { Say 'shrink podman disk: degoog and Materialious are down ~10 min in the middle (whole run ~15 min, more if a task runs)' }
    Say "started $($t0.ToString('yyyy-MM-dd HH:mm:ss'))"

    Head 1 'admin check (~1 s)'
    $admin = if ($env:CT_ADMIN) { $env:CT_ADMIN -eq '1' } else { try { ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) } catch { $false } }
    if ($admin) { Say '  admin: yes' } elseif ($dry) { Say '  admin: no (fine for a dry run; the real run needs an admin terminal)' }
    else { Bad 'not an admin terminal: right-click Terminal, Run as administrator, and run it again. Nothing was changed.'; Banner 'STOPPED: needs an admin terminal, nothing changed' $false; return }
    if (-not $pm) { Bad 'podman.exe not found. Nothing was changed.'; Banner 'STOPPED: no podman, nothing changed' $false; return }

    Head 2 'sizes (~5 s)'
    $vhdx = $env:CT_VHDX
    if (-not $vhdx) {
      $mname = (Quiet $pm @('machine', 'inspect', '--format', '{{.Name}}') | Select-Object -First 1); if (-not $mname) { $mname = 'podman-machine-default' }
      $d = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Lxss' -ErrorAction SilentlyContinue | Get-ItemProperty | Where-Object { $_.DistributionName -eq $mname -or $_.DistributionName -eq "podman-$mname" } | Select-Object -First 1
      if ($d) { $vf = if ($d.VhdFileName) { $d.VhdFileName } else { 'ext4.vhdx' }; $vhdx = Join-Path ($d.BasePath -replace '^\\\\\?\\', '') $vf }
    }
    if (-not $vhdx -or -not (Test-Path -LiteralPath $vhdx)) { Bad "podman's disk file not found ($vhdx). Nothing was changed."; Banner 'STOPPED: disk file not found, nothing changed' $false; return }
    $state.sizeBefore = (Get-Item -LiteralPath $vhdx).Length
    # podman's ssh leaves a file named NUL in the current folder: run it in a temp folder, removed after
    $sshDir = Join-Path $env:TEMP "ct-shrink-$PID"; New-Item -ItemType Directory -Force -Path $sshDir | Out-Null; Push-Location -LiteralPath $sshDir
    try { $df = Quiet $pm @('machine', 'ssh', 'df -B1 --output=used /') } finally { Pop-Location; if ($env:OS -eq 'Windows_NT') { cmd.exe /c rd /s /q "\\?\$sshDir" 2>$null | Out-Null } else { Remove-Item -LiteralPath $sshDir -Recurse -Force } }
    $used = $null; foreach ($l in $df) { if ($l -match '^\d+$') { $used = [double]$l } }
    $free = $null; try { $free = (Get-PSDrive -Name ([IO.Path]::GetPathRoot($vhdx).Substring(0, 1)) -ErrorAction Stop).Free } catch {}
    Say "  file: $vhdx"
    Say "  file size $(GB $state.sizeBefore) GB, used inside $(if ($null -ne $used) { "$(GB $used) GB" } else { 'unknown (machine not answering)' }), free on the drive $(if ($null -ne $free) { "$(GB $free) GB" } else { 'unknown' })"
    if ($null -eq $used) { Bad 'could not read the used space inside, so the gain is unknown. Nothing was changed.'; Banner 'STOPPED: gain unknown, nothing changed' $false; return }
    $gain = $state.sizeBefore - $used
    Say "  to gain: about $(GB $gain) GB (the file shrinks to about the used space)" Green
    if ((GB $gain) -lt $minGain) {
      if ($dry) { Would "stop here: under $minGain GB to gain is not worth ~10 min of degoog down" }
      else { Say "  under $minGain GB to gain: not worth ~10 min of degoog down. Nothing was changed."; Banner "DONE: nothing to do, only $(GB $gain) GB to gain" $true; return }
    }

    Head 3 'wait until no task runs, hold the runner (~0 s, up to 3 h while a task runs)'
    $now = Running-Tasks
    if ($dry) {
      Say "  tasks running now: $(if ($now) { $now -join ', ' } else { 'none' })"
      $h = if (Test-Path -LiteralPath $holdF) { (Get-Content -LiteralPath $holdF -Raw).Trim() } else { '' }
      Say "  runner hold now: $(if ($h) { $h } else { 'none' })"
      Would "write runner\hold = now + 12 h (no new task starts), wait every $pollS s until none of those runs"
    } else {
      $state.oldHold = if (Test-Path -LiteralPath $holdF) { (Get-Content -LiteralPath $holdF -Raw).Trim() } else { $null }
      $until = [DateTimeOffset]::UtcNow.AddHours(12).ToUnixTimeMilliseconds()
      if ($state.oldHold -match '^\d+$' -and [int64]$state.oldHold -gt $until) { $until = [int64]$state.oldHold }
      $state.ourHold = "$until"; New-Item -ItemType Directory -Force -Path $rhome | Out-Null; [IO.File]::WriteAllText($holdF, $state.ourHold); $state.held = $true
      Say '  runner held: no new task starts'
      $w0 = Get-Date; $last = ''
      while ($now) {
        if ("$now" -ne $last) { Say "  waiting for task $($now -join ', ') to end (checks every $pollS s)"; Clip; $last = "$now" }
        if (((Get-Date) - $w0).TotalSeconds -gt $waitMax) { Bad "tasks still running after $([math]::Round($waitMax / 60)) min: $($now -join ', '). Nothing was stopped."; Release-Runner; Banner 'STOPPED: a task kept running, nothing changed' $false; return }
        Start-Sleep -Seconds $pollS; $now = Running-Tasks
      }
      Say '  no task runs'
    }

    Head 4 'running containers (~2 s)'
    $state.before = @(Names-Up)
    Say "  $($state.before.Count) running: $($state.before -join ', ')"; $state.listed = $true

    Head 5 'stop the podman machine, then wsl --shutdown (~30 s)'
    if ($dry) { Would "$pm machine stop"; Would "$wsl --shutdown"; Would 'check the disk file is free (opened by nobody)' }
    else {
      $state.stopped = $true; $state.downAt = Get-Date
      $c = Native $pm @('machine', 'stop'); if ($c) { Bad "podman machine stop exit $c (wsl --shutdown follows anyway)" }
      $c = Native $wsl @('--shutdown'); if ($c) { Bad "wsl --shutdown exit $c" }
      $free2 = $false
      for ($i = 0; $i -lt 30 -and -not $free2; $i++) { try { $f = [IO.File]::Open($vhdx, 'Open', 'Read', 'None'); $f.Close(); $free2 = $true } catch { Start-Sleep -Seconds 2 } }
      if (-not $free2) { throw 'the disk file is still in use after 60 s: not compacting' }
      Say '  stopped, disk file free'
    }

    Head 6 'diskpart: attach readonly, compact, detach (~5-10 min for a 130 GB file)'
    $dps = "select vdisk file=`"$vhdx`"`r`nattach vdisk readonly`r`ncompact vdisk`r`ndetach vdisk`r`nexit`r`n"
    if ($dry) { Would "$dp /s <temp file, deleted after>:"; $dps.Trim() -split "`r`n" | ForEach-Object { Say "    $_" DarkYellow } }
    else {
      $tmp = Join-Path $env:TEMP "ct-shrink-$PID.txt"; $tmp2 = Join-Path $env:TEMP "ct-shrink-$PID-detach.txt"
      try {
        [IO.File]::WriteAllText($tmp, $dps)
        $c = Native $dp @('/s', $tmp)
        if ($c) {
          Bad "diskpart exit ${c}: detaching to be safe"
          [IO.File]::WriteAllText($tmp2, "select vdisk file=`"$vhdx`"`r`ndetach vdisk noerr`r`nexit`r`n"); Native $dp @('/s', $tmp2) | Out-Null
          $state.ok = $false
        }
      } finally { Remove-Item -LiteralPath $tmp, $tmp2 -Force -ErrorAction SilentlyContinue }
      $after = (Get-Item -LiteralPath $vhdx).Length
      Say "  file $(GB $state.sizeBefore) GB -> $(GB $after) GB: $(GB ($state.sizeBefore - $after)) GB back to Windows" $(if ($after -lt $state.sizeBefore) { 'Green' } else { 'Yellow' })
    }
  } catch { Bad "$($_.Exception.Message)"; $state.ok = $false }
  finally {
    # whatever failed after the stop: everything starts again
    if ($state.stopped -or ($dry -and $state.listed)) {
      Head 7 'start everything the way sign-in does: podman-start.ps1 (~1-3 min)'
      if ($dry) {
        $line = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -ErrorAction SilentlyContinue).'degoog podman'
        Would "run as you (not admin), through a one-off scheduled task removed after: $(if ($line) { $line } else { 'podman-start.ps1 (no Run key line found!)' })"
      } else { try { Start-All } catch { Bad "start: $($_.Exception.Message)"; $state.ok = $false } }

      Head 8 'check: the containers from before run, degoog and Materialious answer (~10 s, up to 5 min)'
      $pairs = @($urls -split ';' | Where-Object { $_ -match '=' } | ForEach-Object { , ($_ -split '=', 2) })
      if ($dry) {
        foreach ($p in $pairs) { Say "  $($p[0]) $($p[1]) answers now: $(if (Answers $p[1]) { 'yes' } else { 'NO' })" }
        Would "check that these $($state.before.Count) run again: $($state.before -join ', ')"
      } else {
        $end = (Get-Date).AddSeconds($upMax); $tried = $false
        do {
          $up = @(Names-Up); $miss = @($state.before | Where-Object { $up -notcontains $_ })
          $deaf = @($pairs | Where-Object { -not (Answers $_[1]) } | ForEach-Object { $_[0] })
          if (-not $miss -and -not $deaf) { break }
          if ($miss -and -not $tried) {
            # containers without a restart policy (podman-start.ps1 starts only those with one): started once by name
            $tried = $true; foreach ($n in $miss) { Native $pm @('start', $n) | Out-Null }; continue
          }
          Start-Sleep -Seconds 5
        } while ((Get-Date) -lt $end)
        if (-not $deaf -and -not $state.upAt) { $state.upAt = Get-Date }
        Say "  running now: $($up.Count) of $($state.before.Count) from before$(if ($miss) { "; NOT running: $($miss -join ', ')" })" $(if ($miss) { 'Yellow' } else { 'Green' })
        foreach ($p in $pairs) { $a = $deaf -notcontains $p[0]; Say "  $($p[0]) $($p[1]): $(if ($a) { 'answers' } else { 'NOT answering' })" $(if ($a) { 'Green' } else { 'Yellow' }) }
        if ($miss -or $deaf) { $state.ok = $false }
      }
    }
    if ($state.held -or ($dry -and $state.listed)) {
      Head 9 'release the runner (~1 s)'
      if ($dry) { Would 'put runner\hold back as it was and wake the runner' } else { Release-Runner }
    }
    $mins = [math]::Round(((Get-Date) - $t0).TotalMinutes, 1)
    if ($state.downAt) { $down = if ($state.upAt) { $state.upAt } else { Get-Date }; Say "degoog down: $([math]::Round(($down - $state.downAt).TotalMinutes, 1)) min; whole run: $mins min" }
    if ($dry) { Banner "DONE: dry run, nothing changed ($mins min). Paste it now" $true }
    elseif ($state.stopped) {
      $after = (Get-Item -LiteralPath $vhdx -ErrorAction SilentlyContinue).Length
      if ($state.ok) { Banner "DONE: $(GB ($state.sizeBefore - $after)) GB back, everything runs again. Paste it now" $true }
      else { Banner 'DONE WITH ERRORS: see the yellow lines. Paste it now' $false }
    }
    elseif (-not $state.bannered) { Banner 'STOPPED: see the yellow lines, nothing was stopped or changed' $false }
  }
} @args
