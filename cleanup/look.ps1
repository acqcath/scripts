& {
  $ProgressPreference = 'SilentlyContinue'; $ErrorActionPreference = 'SilentlyContinue'
  $o = New-Object System.Collections.Generic.List[string]
  function H($t) { $o.Add("## $t"); Write-Host $t }
  function Add2($x) { foreach ($l in @($x)) { $s = ("$l" -replace "`0", '').Trim(); if ($s) { if ($s.Length -gt 170) { $s = $s.Substring(0, 170) }; $o.Add($s) } } }
  function Dirs($p, $skip) { Get-ChildItem -LiteralPath $p -Force | Where-Object { $_.Name -notmatch $skip } | ForEach-Object { "$($_.LastWriteTime.ToString('yyyy-MM-dd')) $(if ($_.PSIsContainer) { '[d]' } else { [math]::Round($_.Length/1KB).ToString() + 'k' }) $($_.Name)" } }
  Write-Host 'read-only look at your PC, nothing is changed (~1 min)'
  H '[1/9] installed apps'
  Add2 (Get-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object { $_.DisplayName -and -not $_.SystemComponent } | ForEach-Object { "$($_.DisplayName) | $($_.DisplayVersion) | $($_.InstallDate) | $([math]::Round($_.EstimatedSize/1KB))MB" } | Sort-Object -Unique)
  H '[2/9] store apps'
  Add2 (Get-AppxPackage | Where-Object { -not $_.IsFramework -and $_.SignatureKind -ne 'System' } | ForEach-Object { "$($_.Name) $($_.Version)" } | Sort-Object)
  H '[3/9] starts with Windows'
  foreach ($k in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run') { $r = Get-Item $k; if ($r) { Add2 ($r.Property | ForEach-Object { "$_ = $($r.GetValue($_))" }) } }
  Add2 (Get-ChildItem "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup", "$env:ProgramData\Microsoft\Windows\Start Menu\Programs\Startup" | ForEach-Object { "startup: $($_.Name)" })
  H '[4/9] scheduled tasks'
  Add2 (Get-ScheduledTask | Where-Object { $_.TaskPath -notlike '\Microsoft\*' } | ForEach-Object { "$($_.State) $($_.TaskPath)$($_.TaskName) -> $($_.Actions[0].Execute)" })
  H '[5/9] non-Windows services'
  Add2 (Get-CimInstance Win32_Service | Where-Object { $_.PathName -and $_.PathName -notmatch '\\Windows\\' } | ForEach-Object { "$($_.State)/$($_.StartMode) $($_.Name)" })
  H '[6/9] containers'
  Add2 (podman ps -a --format '{{.Names}} | {{.Image}} | {{.Status}}'); $o.Add('images:'); Add2 (podman images --format '{{.Repository}}:{{.Tag}} | {{.Size}} | {{.Created}}'); $o.Add('volumes:'); Add2 (podman volume ls --format '{{.Name}}'); $o.Add('networks:'); Add2 (podman network ls --format '{{.Name}}')
  H '[7/9] folders'
  $o.Add('home:'); Add2 (Dirs $env:USERPROFILE '^(NTUSER|ntuser)')
  $o.Add('local:'); Add2 (Dirs $env:LOCALAPPDATA '^(Microsoft|Temp|Packages|D3DSCache|ConnectedDevicesPlatform|History|Application Data|Temporary Internet Files)$')
  $o.Add('roaming:'); Add2 (Dirs $env:APPDATA '^Microsoft$')
  $o.Add('programdata:'); Add2 (Dirs $env:ProgramData '^(Microsoft|Application Data|Desktop|Documents|Start Menu|Templates|Package Cache|Packages|ntuser.pol|regid.*|SoftwareDistribution|USO.*|ssh)$')
  $o.Add('c:'); Add2 (Dirs 'C:\' '^(Windows|\$.*|pagefile.sys|swapfile.sys|hiberfil.sys|DumpStack.*|System Volume Information|Recovery|PerfLogs|Documents and Settings)$')
  foreach ($d in 'Degoog', 'AppData\Local\clean-titles', 'AppData\Local\CanvasApp', 'AppData\Local\iCloudNotesApp', 'AppData\Roaming\AutoHotkey') { $o.Add("$d`:"); Add2 (Dirs (Join-Path $env:USERPROFILE $d) '^$') }
  H '[8/9] leftover scripts, temp'
  Add2 (Get-ChildItem "$env:USERPROFILE\Downloads", "$env:USERPROFILE\Desktop" -File | Where-Object { $_.Extension -in '.ps1', '.bat', '.cmd', '.zip', '.exe', '.msi', '.ahk', '.skill', '.reg' } | ForEach-Object { "$($_.Directory.Name)\$($_.Name) $([math]::Round($_.Length/1MB))MB" })
  $t = Get-ChildItem $env:TEMP -Force; $o.Add("temp: $($t.Count) items, loose files $([math]::Round(($t | Measure-Object Length -Sum).Sum/1MB))MB")
  H '[9/9] settings'
  $o.Add('user path:'); Add2 ([Environment]::GetEnvironmentVariable('Path', 'User') -split ';'); $o.Add('user variable names:'); Add2 (([Environment]::GetEnvironmentVariables('User')).Keys)
  $o.Add('hosts:'); Add2 (Get-Content "$env:SystemRoot\System32\drivers\etc\hosts" | Where-Object { $_ -match '^\s*[^#\s]' })
  $o.Add('own firewall rules:'); Add2 (Get-NetFirewallRule | Where-Object { -not $_.Group -and $_.Enabled -eq 'True' } | ForEach-Object { "$($_.Direction) $($_.Action) $($_.DisplayName)" } | Sort-Object -Unique)
  $o.Add('tailscale serve:'); Add2 (tailscale serve status)
  $f = Join-Path $env:TEMP 'pc-look.txt'
  [IO.File]::WriteAllLines($f, $o)
  # a file, not text: a NUL in an app name cut the text paste (2026-12-26; now stripped)
  if ($PSVersionTable.PSVersion.Major -le 5) { Set-Clipboard -Path $f }
  explorer.exe "/select,$f"
  Write-Host ">>> DONE: $($o.Count) lines in pc-look.txt: paste it now (or drag it from the window) <<<" -ForegroundColor Black -BackgroundColor Green; [console]::beep()
}
