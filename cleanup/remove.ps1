# Removes what Alex approved, prints what went and what didn't. $gone (set by the pasted line, never in this public repo):
# [ordered]@{ 'app name (wildcards ok)' = 'leftover path|svc:service|env:variable' }: leftovers go only once the app itself is gone.
& {
  $ProgressPreference = 'SilentlyContinue'; $ErrorActionPreference = 'SilentlyContinue'
  $o = New-Object System.Collections.Generic.List[string]
  # registry text can hold NUL characters (some apps' names do): they end a clipboard paste and break a command line
  function Txt($s) { "$s" -replace "`0", '' }
  function Say($s, $c = 'Gray') { $s = Txt $s; $o.Add($s); Write-Host $s -ForegroundColor $c }
  function Done1($s) { Say "removed: $s" Green }
  function Bad($s) { Say "NOT removed: $s" Yellow }
  $H = $env:USERPROFILE; $L = $env:LOCALAPPDATA; $R = $env:APPDATA; $P86 = ${env:ProgramFiles(x86)}
  # not named Del: that is PowerShell's own alias for Remove-Item and would win over a function
  function Zap($p) {
    $p = "$p".TrimEnd('\'); if (-not $p -or -not (Test-Path -LiteralPath $p)) { return }
    $keep = @($H, $L, $R, $env:ProgramFiles, $P86, $env:ProgramData, $env:SystemRoot, "$H\AppData", "$H\Documents", "$H\Desktop", "$H\Downloads", "$H\OneDrive")
    if ($p -notmatch '^[A-Za-z]:\\[^\\]+\\[^\\]' -or $p -match '[*?]|\\\.\.' -or $keep -contains $p -or $p -like "$env:SystemRoot\*") { Bad "$p (refused, protected place)"; return }
    if (Test-Path -LiteralPath $p -PathType Container) { cmd /c rd /s /q "$p" 2>$null | Out-Null } else { Remove-Item -LiteralPath $p -Force }
    if (Test-Path -LiteralPath $p) { Bad "$p (in use?)" } else { Done1 $p }
  }
  $roots = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
  function Find-App($n) { Get-ItemProperty ($roots | ForEach-Object { "$_\*" }) | Where-Object { $_.DisplayName -and (Txt $_.DisplayName).Trim() -like $n } }
  function Stop-In($d) { if ($d -and $d.Length -gt 6) { Get-Process | Where-Object { $_.Path -and $_.Path -like "$d\*" } | Stop-Process -Force; Start-Sleep -Milliseconds 800 } }
  function Remove-App($a, $left) {
    $n = (Txt $a.DisplayName).Trim(); $k = $a.PSPath; $dir = (Txt $a.InstallLocation).Trim('"', ' ').TrimEnd('\'); $un = (Txt $a.UninstallString).Trim(); $q = (Txt $a.QuietUninstallString).Trim()
    Write-Host "  $n (seconds to 3 min)..."
    Stop-In $dir
    if ($a.PSChildName -match '^Steam App (\d+)$') {
      $id = $Matches[1]
      if (Get-Process steam) { & "$P86\Steam\steam.exe" -shutdown; for ($i = 0; $i -lt 30 -and (Get-Process steam); $i++) { Start-Sleep 1 }; $script:steam = $true }
      if (Get-Process steam) { Bad "$n (Steam did not close)"; return }
      if ($dir -notmatch '\\steamapps\\common\\[^\\]+$') { Bad "$n (odd folder: $dir)"; return }
      Zap $dir; if (Test-Path -LiteralPath $dir) { return }
      $sa = Split-Path (Split-Path $dir); Zap "$sa\appmanifest_$id.acf"; foreach ($x in 'shadercache', 'compatdata', 'downloading') { Zap "$sa\$x\$id" }
      Remove-Item -LiteralPath $k -Recurse -Force
    }
    elseif ($q) { Start-Process cmd.exe -ArgumentList "/c `"$q`"" -WindowStyle Hidden -Wait }
    elseif ($un -match '(?i)msiexec' -and $un -match '(\{[0-9A-Fa-f-]{36}\})') { Start-Process msiexec.exe -ArgumentList "/x $($Matches[1]) /qn /norestart" -Wait }
    elseif ($un -match '://' -and $dir) { Zap $dir; if (-not (Test-Path -LiteralPath $dir)) { Remove-Item -LiteralPath $k -Recurse -Force } }
    elseif ($un) { Write-Host "  its own uninstaller opens: click through it" -ForegroundColor Cyan; Start-Process cmd.exe -ArgumentList "/c `"$un`"" -WindowStyle Hidden }
    for ($i = 0; $i -lt 90 -and (Test-Path -LiteralPath $k); $i++) { Start-Sleep 1 }
    # a per-user app whose own uninstaller failed: drop its entry, its approved leftover folder (which holds the app) goes next
    $own = @("$left" -split '\|' | ForEach-Object { [Environment]::ExpandEnvironmentVariables($_) } | Where-Object { $_ -like "$L\*" -and $un -like "*$_\*" })
    if ((Test-Path -LiteralPath $k) -and $k -match 'HKEY_CURRENT_USER' -and $own) { Stop-In $own[0]; Remove-Item -LiteralPath $k -Recurse -Force }
    if (Test-Path -LiteralPath $k) { Bad "$n | $un" } else { Done1 $n }
  }

  $free0 = (Get-PSDrive C).Free; $script:steam = $false
  Write-Host 'cleanup, ~5 min. nothing outside the list you approved is touched'
  Say '## [1/6] apps (~3 min)' Cyan
  # degoog's own default AI address is port 11435: anything answering there means the local AI app is in use
  $aiUsed = [bool](Get-NetTCPConnection -State Listen -LocalPort 11435) -or ("$([Environment]::GetEnvironmentVariable('OLLAMA_HOST','Machine'))$([Environment]::GetEnvironmentVariable('OLLAMA_HOST','User'))" -match '11435') -or [bool](Get-ChildItem "$H\Degoog\data" -Filter '*settings*.json' -Recurse -Depth 2 | Select-String -Pattern ':11434' -List)
  if (-not $gone) { Say 'no app list given: apps skipped' Yellow; $gone = @{} }
  foreach ($n in @($gone.Keys)) {
    if ($n -like 'Ollama*' -and $aiUsed) { Bad "$n (degoog uses it)"; continue }
    foreach ($a in @(Find-App $n)) { if ($a) { Remove-App $a $gone[$n] } }
    if ($n -like 'appx:*') { $x = Get-AppxPackage $n.Substring(5); if ($x) { $x | Remove-AppxPackage; if (Get-AppxPackage $n.Substring(5)) { Bad $n } else { Done1 $n } }; continue }
    if (Find-App $n) { continue }
    foreach ($e in ("$($gone[$n])" -split '\|')) {
      if ($e -like 'svc:*') { $s = $e.Substring(4); if (Get-Service $s) { Stop-Service $s -Force; sc.exe delete $s | Out-Null; if (Get-Service $s) { Bad "service $s" } else { Done1 "service $s" } } }
      elseif ($e -like 'env:*') { $v = $e.Substring(4); if ([Environment]::GetEnvironmentVariable($v, 'User')) { [Environment]::SetEnvironmentVariable($v, $null, 'User'); Done1 "variable $v" } }
      elseif ($e) { $p = [Environment]::ExpandEnvironmentVariables($e); Stop-In $p; Zap $p }
    }
  }
  if ($script:steam) { Start-Process explorer.exe 'steam://open/minigameslist' }

  Say '## [2/6] old containers (~1 min)' Cyan
  foreach ($c in 'mat-warp-test', 'mat-warp-test-gw') { podman container exists $c; if ($LASTEXITCODE -eq 0) { podman rm -f $c *> $null; if ($LASTEXITCODE) { Bad "container $c" } else { Done1 "container $c" } } }
  # no -f from here on: podman itself refuses anything a container still uses
  foreach ($i in 'localhost/materialious-warp-gateway:latest', 'quay.io/invidious/invidious-companion:latest', 'quay.io/invidious/invidious:latest', 'docker.io/library/postgres:14', 'mcr.microsoft.com/playwright:v1.49.0-noble', 'docker.io/curlimages/curl:latest', 'docker.io/library/alpine:3.21', 'docker.io/library/alpine:latest', 'ghcr.io/ggml-org/llama.cpp:server-cuda13-b12855', 'ghcr.io/ggml-org/llama.cpp:server-cuda-b12855') {
    podman image exists $i; if ($LASTEXITCODE -eq 0) { podman rmi $i *> $null; if ($LASTEXITCODE) { Bad "image $i (still used)" } else { Done1 "image $i" } }
  }
  foreach ($v in @(podman volume ls --format '{{.Name}}')) { if ($v -match '^[0-9a-f]{64}$' -or $v -in 'invidious-db-data', 'invidious-companion-cache') { podman volume rm $v *> $null; if ($LASTEXITCODE) { Say "kept: volume $v (in use)" } else { Done1 "volume $v" } } }

  Say '## [3/6] old copies' Cyan
  $nb = Get-ChildItem 'C:\degoog-backups' -Recurse -File | Sort-Object LastWriteTime | Select-Object -Last 1
  if ($nb -and $nb.LastWriteTime -gt [datetime]'2026-12-21T18:00:00' -and $nb.Length -gt 0) {
    'Degoog-before-rebuild-20261221-164512-196', 'Degoog-before-rebuild-20261221-171425-865', 'Degoog-inventory-20261221-163409-463', 'Degoog-restore-test-20261221-172027-261' | ForEach-Object { Zap "$L\$_" }
  } else { Say "kept: the 4 old degoog copies, the weekly backup is not newer (newest: $($nb.LastWriteTime) $($nb.FullName))" Yellow }
  "$L\docker-secrets-engine", "$R\docker-secrets-engine", "$L\freetube-updater", "$env:ProgramData\ct-vision-src", "$L\CanvasApp\app.old", "$L\CanvasApp\src.old", "$H\Degoog\.env.bak", "$H\Degoog\compose.yaml.bak", "$H\Degoog\compose.override.yaml.bak", "$H\Degoog\compose.override.yaml.bak2", "$H\Degoog\compose.override.yaml.bak3", "$R\AutoHotkey\shortcuts.ahk.before-cmdpal-fix-20261220-223821-979.bak", "$R\AutoHotkey\shortcuts.ahk.before-cmdpal-fix-20261220-225616-644.bak", "$H\.claude.json.tmp.31524.fd4ed27dfd82", "$H\Materialious\clean-layer\nginx-backups", "$H\Materialious\clean-layer\serve-backups" | ForEach-Object { Zap $_ }

  Say '## [4/6] dead startup entries, firewall rules, web addresses' Cyan
  $rk = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; $r = Get-Item $rk
  foreach ($n in $r.Property) { if ("$($r.GetValue($n))" -match '^"([A-Za-z]:\\[^"]+\.exe)"' -and -not (Test-Path -LiteralPath $Matches[1])) { Remove-ItemProperty $rk $n; Done1 "startup entry $n" } }
  $sh = New-Object -ComObject WScript.Shell; $su = "$R\Microsoft\Windows\Start Menu\Programs\Startup"
  foreach ($f in Get-ChildItem $su -Filter *.lnk) { $t = $sh.CreateShortcut($f.FullName).TargetPath; if ($t -match '^C:\\' -and -not (Test-Path -LiteralPath $t)) { Remove-Item -LiteralPath $f.FullName -Force; Done1 "startup shortcut $($f.Name)" } }
  foreach ($w in Get-NetFirewallRule | Where-Object { -not $_.Group }) { $p = [Environment]::ExpandEnvironmentVariables("$(($w | Get-NetFirewallApplicationFilter).Program)"); if ($p -match '^C:\\.+\.exe$' -and -not (Test-Path -LiteralPath $p)) { $w | Remove-NetFirewallRule; Done1 "firewall rule $($w.DisplayName)" } }
  $ek = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true); $raw = "$($ek.GetValue('Path', '', 'DoNotExpandEnvironmentNames'))"
  $new = @($raw -split ';' | Where-Object { $_ -and ($_ -notlike '*\Programs\Ollama*' -or (Test-Path -LiteralPath ([Environment]::ExpandEnvironmentVariables($_)))) }) -join ';'
  if ($new -and $new -ne $raw.TrimEnd(';')) { $ek.SetValue('Path', $new, $ek.GetValueKind('Path')); Done1 'Ollama path entry' }
  $ts = (tailscale serve status) -join "`n"
  if ($ts -match 'degoog\.tigon-cat|alexpc\.' -and $ts -match '127\.0\.0\.1:4444' -and $ts -match '127\.0\.0\.1:3011') {
    tailscale serve reset *> $null; tailscale serve --bg --https=443 http://127.0.0.1:4444 *> $null; tailscale serve --bg --https=8444 http://127.0.0.1:3011 *> $null
    $ts = (tailscale serve status) -join "`n"
    if ($ts -match '127\.0\.0\.1:4444' -and $ts -match '127\.0\.0\.1:3011') { Done1 'old web addresses (degoog and Materialious ones kept)' } else { Say "PROBLEM: web addresses now: $ts" Red }
  }

  Say '## [5/6] temp files older than 2 days' Cyan
  $n0 = @(Get-ChildItem $env:TEMP -Force).Count; $old = (Get-Date).AddDays(-2)
  Get-ChildItem $env:TEMP -Force | Where-Object { $_.LastWriteTime -lt $old -or $_.Name -eq 'pc-look.txt' } | ForEach-Object { if ($_.PSIsContainer) { cmd /c rd /s /q "$($_.FullName)" 2>$null | Out-Null } else { Remove-Item -LiteralPath $_.FullName -Force } }
  Say "temp items: $n0 -> $(@(Get-ChildItem $env:TEMP -Force).Count)"

  Say '## [6/6] a look at what is left (changes nothing)' Cyan
  function Hide($s) { "$s" -replace '(?i)\b((?:push|view|room|password|pass|pw|hash|stream(?:id)?|token|key|director|scene)\s*[=:]\s*)[^&\s"'']+', '$1***' }
  $lnk = $sh.CreateShortcut("$su\OBS Webcam.lnk"); $o.Add("obs shortcut: $(Hide "$($lnk.TargetPath) $($lnk.Arguments)")")
  foreach ($m in [regex]::Matches("$($lnk.TargetPath) $($lnk.Arguments)", '(?i)[A-Z]:\\[^"<>|]+?\.(ps1|vbs|bat|cmd|ahk)')) { $o.Add("-- $($m.Value)"); Get-Content -LiteralPath $m.Value -TotalCount 150 | ForEach-Object { $o.Add((Hide $_)) } }
  $o.Add("obs-virtualcam.txt: $(Hide ((Get-Content "$R\obs-virtualcam.txt" -TotalCount 5) -join ' / '))"); $o.Add("obs running: $([bool](Get-Process obs64))")
  foreach ($d in "$env:ProgramData\Alex", "$R\Godot\app_userdata", "$R\RenPy", "$H\.android", "$L\Backup", "$L\GameAnalytics", 'C:\degoog-backups') { $o.Add("$d`: $((Get-ChildItem -LiteralPath $d -Force | Select-Object -First 15 | ForEach-Object Name) -join ', ')") }
  $o.Add("google updater serves: $((Get-ChildItem 'HKLM:\SOFTWARE\WOW6432Node\Google\Update\Clients', 'HKLM:\SOFTWARE\Google\Update\Clients' | ForEach-Object { "$($_.GetValue('name')) $($_.PSChildName)" }) -join ', ')")
  # names alone hid a 50 GB model store: every container volume and image with its size and users, every folder with size and last change
  Write-Host '  measuring sizes (~1-2 min)...'
  $o.Add('containers, images, volumes (LINKS/CONTAINERS 0 = nothing uses it):'); podman system df -v | ForEach-Object { if ("$_".Trim()) { $o.Add("$_") } }
  $o.Add('folders over 100 MB (GB | last change | path):')
  $big = foreach ($b in $H, $L, $R, $env:ProgramData, $env:ProgramFiles, $P86, 'C:\') { foreach ($d in Get-ChildItem -LiteralPath $b -Directory -Force | Where-Object { -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -and $_.FullName -notmatch '^C:\\(Windows|Users|Program Files( \(x86\))?|ProgramData|\$.*|System Volume Information)$|\\(AppData|OneDrive|iCloudDrive|iCloudPhotos|WindowsApps)$' }) {
    Write-Host "    $($d.FullName)"; $m = Get-ChildItem -LiteralPath $d.FullName -Recurse -Force -File | Measure-Object Length -Sum; if ($m.Sum -gt 100MB) { $w = (Get-ChildItem -LiteralPath $d.FullName -Recurse -Force -File | Measure-Object LastWriteTime -Maximum).Maximum; [pscustomobject]@{ G = $m.Sum / 1GB; T = "$([math]::Round($m.Sum/1GB, 1)) | $($w.ToString('yyyy-MM-dd')) | $($d.FullName)" } } } }
  $big | Sort-Object G -Descending | ForEach-Object { $o.Add($_.T) }
  Say "free space: $([math]::Round($free0/1GB)) GB -> $([math]::Round((Get-PSDrive C).Free/1GB)) GB" Cyan
  Txt ($o -join "`r`n") | Set-Clipboard
  Write-Host ">>> DONE: output copied, paste it now <<<" -ForegroundColor Black -BackgroundColor Green; [console]::beep()
}
