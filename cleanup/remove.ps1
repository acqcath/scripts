# Round 3 of the cleanup (rounds 1-2 are in git history). Removes a few approved leftovers, prints what is still open.
# PowerShell names ignore case ($r is $R): round 2 lost its Roaming path that way, so paths have long names here.
& {
  $ProgressPreference = 'SilentlyContinue'; $ErrorActionPreference = 'SilentlyContinue'
  $o = New-Object System.Collections.Generic.List[string]
  # registry text can hold NUL characters (some apps' names do): they end a clipboard paste and break a command line
  function Txt($s) { "$s" -replace "`0", '' }
  function Say($s, $c = 'Gray') { $s = Txt $s; $o.Add($s); Write-Host $s -ForegroundColor $c }
  function Done1($s) { Say "removed: $s" Green }
  function Bad($s) { Say "NOT removed: $s" Yellow }
  $homeDir = $env:USERPROFILE; $localDir = $env:LOCALAPPDATA; $roamDir = $env:APPDATA; $x86Dir = ${env:ProgramFiles(x86)}
  function Hide($s) { "$s" -replace '(?i)\b((?:push|view|room|password|pass|pw|hash|stream(?:id)?|token|key|director|scene)\s*[=:]\s*)[^&\s"'']+', '$1***' }
  # not named Del: that is PowerShell's own alias for Remove-Item and would win over a function
  function Zap($p) {
    $p = "$p".TrimEnd('\'); if (-not $p -or -not (Test-Path -LiteralPath $p)) { return }
    $keep = @($homeDir, $localDir, $roamDir, $env:ProgramFiles, $x86Dir, $env:ProgramData, $env:SystemRoot, "$homeDir\AppData", "$homeDir\Documents", "$homeDir\Desktop", "$homeDir\Downloads", "$homeDir\OneDrive")
    if ($p -notmatch '^[A-Za-z]:\\[^\\]+\\[^\\]' -or $p -match '[*?]|\\\.\.' -or $keep -contains $p -or $p -like "$env:SystemRoot\*") { Bad "$p (refused, protected place)"; return }
    if (Test-Path -LiteralPath $p -PathType Container) { cmd /c rd /s /q "$p" 2>$null | Out-Null } else { Remove-Item -LiteralPath $p -Force }
    if (Test-Path -LiteralPath $p) { Bad "$p (in use?)" } else { Done1 $p }
  }

  function Size-Of($dir) { $m = Get-ChildItem -LiteralPath $dir -Recurse -Force -File | Measure-Object Length -Sum; [math]::Round($m.Sum / 1GB, 1) }
  Write-Host 'round 3, ~2 min, degoog keeps running'

  Say '## [1/5] degoog backup (~20 s)' Cyan
  $taskInfo = Get-ScheduledTaskInfo -TaskName 'degoog weekly backup'; $o.Add("weekly task: last run $($taskInfo.LastRunTime), result $($taskInfo.LastTaskResult), next $($taskInfo.NextRunTime)")
  $o.Add('-- backup.ps1'); Get-Content 'C:\degoog-backups\backup.ps1' -TotalCount 120 | ForEach-Object { $o.Add((Hide $_)) }
  $zip = "C:\degoog-backups\degoog-data-$(Get-Date -Format yyyy-MM-dd).zip"; $src = "$homeDir\Degoog"
  if (Test-Path -LiteralPath $zip) { Say "a backup from today exists already: $zip" }
  else { & "$env:SystemRoot\System32\tar.exe" -a -c -f $zip -C $homeDir Degoog 2>&1 | ForEach-Object { $o.Add("tar: $_") }; $tarCode = $LASTEXITCODE; if ($tarCode) { Bad "nothing: the new backup failed (tar $tarCode)"; Remove-Item -LiteralPath $zip -Force } }
  $inZip = @(& "$env:SystemRoot\System32\tar.exe" -t -f $zip 2>$null); $files = @(Get-ChildItem -LiteralPath $src -Recurse -Force -File).Count
  $inFiles = @($inZip | Where-Object { $_ -notmatch '/$' }).Count
  if ($files -gt 10 -and $inFiles -ge $files * 0.98 -and ($inZip -match 'plugin-settings\.json$')) {
    Say "new backup is good: $inFiles of $files files, $([math]::Round((Get-Item -LiteralPath $zip).Length/1MB)) MB"
    'Degoog-before-rebuild-20261221-164512-196', 'Degoog-before-rebuild-20261221-171425-865', 'Degoog-inventory-20261221-163409-463', 'Degoog-restore-test-20261221-172027-261' | ForEach-Object { Zap "$localDir\$_" }
  } else { Say "kept the 4 old degoog copies: new backup not proven ($inFiles of $files files)" Yellow }

  Say '## [2/5] small leftovers' Cyan
  Zap "$homeDir\.android"; Zap "$localDir\GameAnalytics"
  $chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "$x86Dir\Google\Chrome\Application\chrome.exe", "$localDir\Google\Chrome\Application\chrome.exe" | Where-Object { Test-Path -LiteralPath $_ })
  $upd = Get-ChildItem "$x86Dir\Google\GoogleUpdater" -Filter updater.exe -Recurse -Depth 1 | Select-Object -Last 1
  if ($chrome) { Say 'kept: google updater, chrome is installed' }
  elseif ($upd) { Start-Process $upd.FullName -ArgumentList '--uninstall --system'; for ($n = 0; $n -lt 60 -and (Get-Service 'GoogleUpdater*'); $n++) { Start-Sleep 1 }; if (Get-Service 'GoogleUpdater*') { Bad 'google updater' } else { Done1 'google updater' } }
  $shell = New-Object -ComObject WScript.Shell; $startDir = "$roamDir\Microsoft\Windows\Start Menu\Programs\Startup"
  foreach ($lnkFile in Get-ChildItem $startDir -Filter *.lnk) { $target = $shell.CreateShortcut($lnkFile.FullName).TargetPath; if ($target -match '^C:\\' -and -not (Test-Path -LiteralPath $target)) { Remove-Item -LiteralPath $lnkFile.FullName -Force; Done1 "startup shortcut $($lnkFile.Name)" } }

  Say '## [3/5] which AI degoog really uses' Cyan
  foreach ($port in 11434, 11435) { $who = @(Get-NetTCPConnection -State Listen -LocalPort $port | ForEach-Object { (Get-Process -Id $_.OwningProcess).ProcessName } | Sort-Object -Unique) -join ', '; $o.Add("port $port`: $(if ($who) { $who } else { 'nobody' })") }
  foreach ($scope in 'User', 'Machine') { $o.Add("OLLAMA_HOST ($scope): $([Environment]::GetEnvironmentVariable('OLLAMA_HOST', $scope))") }
  $ollamaLnk = $shell.CreateShortcut("$startDir\Ollama.lnk"); $o.Add("ollama shortcut: $($ollamaLnk.TargetPath) $($ollamaLnk.Arguments)")
  Get-ChildItem "$src\data" -Filter '*settings*.json' -Recurse -Depth 2 | Select-String -Pattern '"ai(Base|Model)"\s*:\s*"[^"]*"|https?://[^"\s]*:1143[45][^"\s]*' -AllMatches | ForEach-Object { $fileName = $_.Filename; $_.Matches | ForEach-Object { $o.Add("setting in $fileName`: $($_.Value)") } }
  $ollama = "$localDir\Programs\Ollama\ollama.exe"; if (Get-Process ollama) { $o.Add('ollama models:'); & $ollama list 2>&1 | ForEach-Object { $o.Add("$_") }; $o.Add('ollama loaded now:'); & $ollama ps 2>&1 | ForEach-Object { $o.Add("$_") } }
  $o.Add('last requests ollama got:'); Get-ChildItem "$localDir\Ollama" -Filter 'server*.log' | Sort-Object LastWriteTime | Select-String -Pattern '\[GIN\].*(chat|generate|completions)' | Select-Object -Last 6 | ForEach-Object { $o.Add($_.Line) }
  $o.Add("degoog's own AI: $(podman exec ct-vision python -c "import urllib.request as u;print(u.urlopen('http://127.0.0.1:8077/health').read().decode())" 2>&1)")

  Say '## [4/5] how OBS starts' Cyan
  $obsLnk = $shell.CreateShortcut("$startDir\OBS Webcam.lnk"); $obsCall = "$($obsLnk.TargetPath) $($obsLnk.Arguments)"; $o.Add("obs shortcut: $(Hide $obsCall)")
  foreach ($hit in [regex]::Matches($obsCall, '(?i)[A-Z]:\\[^"<>|]+?\.(ps1|vbs|bat|cmd|ahk)')) { $o.Add("-- $($hit.Value)"); Get-Content -LiteralPath $hit.Value -TotalCount 150 | ForEach-Object { $o.Add((Hide $_)) } }
  $o.Add("obs started by: $((Get-CimInstance Win32_Process -Filter "Name='obs64.exe'" | ForEach-Object { Hide $_.CommandLine }) -join ' / ')")
  $o.Add("roaming obs files: $((Get-ChildItem "$roamDir\obs-*" | ForEach-Object Name) -join ', ')")

  Say '## [5/5] what the big unknown folders hold (~1 min)' Cyan
  $o.Add("discord runs from: $((Get-Process Discord | ForEach-Object Path | Sort-Object -Unique) -join ', ')")
  $o.Add("discord installed at: $((Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object { $_.DisplayName -eq 'Discord' } | ForEach-Object InstallLocation) -join ', ')")
  foreach ($top in "$env:ProgramData\Alex", "$env:ProgramData\NVIDIA Corporation", "$localDir\Claude-Data", $roamDir, "$roamDir\Godot\app_userdata", "$roamDir\RenPy") {
    $o.Add("in $top`:"); foreach ($sub in Get-ChildItem -LiteralPath $top -Force -Directory) { Write-Host "    $($sub.FullName)"; $gb = Size-Of $sub.FullName; if ($gb -ge 0.1 -or $top -match 'Godot|RenPy|Alex$') { $o.Add("  $gb GB | $($sub.LastWriteTime.ToString('yyyy-MM-dd')) | $($sub.Name)") } }
  }
  Say "free space: $([math]::Round((Get-PSDrive C).Free/1GB)) GB" Cyan
  Txt ($o -join "`r`n") | Set-Clipboard
  Write-Host '>>> DONE: output copied, paste it now <<<' -ForegroundColor Black -BackgroundColor Green; [console]::beep()
}
