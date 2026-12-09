# iCloud Notes + iCloud Calendar for Windows (WebView2 wrappers sharing one iCloud sign-in)
# run: irm https://api.github.com/repos/acqcath/scripts/contents/icloud-app/install.ps1 -Headers @{Accept='application/vnd.github.raw'} | iex
& {
$ProgressPreference = 'SilentlyContinue'
$out = New-Object System.Collections.Generic.List[string]
function Say($s) { Write-Host $s; $out.Add([string]$s) }
function Finish { $out | Out-String | Set-Clipboard; Write-Host 'done: output is on your clipboard, paste it into the claude chat' }
$root = "$env:LOCALAPPDATA\iCloudNotesApp"; $src = "$root\src"
$api = 'https://api.github.com/repos/acqcath/scripts/contents/icloud-app'; $h = @{ Accept = 'application/vnd.github.raw' }
if (-not (Test-Path "$src\iCloudNotes.csproj")) { Say "no app source at $src"; Finish; return }

Say '[1/6] downloading code (~5 s)'
foreach ($f in 'Program.cs', 'Web.cs', 'cal.ico') {
  try { Invoke-WebRequest "$api/$f" -Headers $h -OutFile "$src\$f" -UseBasicParsing } catch { Say "download failed: $f $($_.Exception.Message)"; Finish; return }
}

Say '[2/6] building notes + calendar (~60 s)'
$tn = "$env:TEMP\icn-notes"; $tc = "$env:TEMP\icn-cal"; $cs = "$env:TEMP\icn-calsrc"
Remove-Item $tn, $tc, $cs -Recurse -Force -EA SilentlyContinue
$b1 = dotnet publish $src -c Release -o $tn -nologo 2>&1
New-Item $cs -ItemType Directory -Force | Out-Null
Get-ChildItem $src -File | Copy-Item -Destination $cs
$b2 = dotnet publish $cs -c Release -o $tc -nologo -p:AssemblyName=iCloudCalendar -p:ApplicationIcon=cal.ico 2>&1
if (-not (Test-Path "$tn\iCloudNotes.exe") -or -not (Test-Path "$tc\iCloudCalendar.exe")) {
  Say 'BUILD FAILED, nothing installed:'; @($b1) + @($b2) | Select-String 'error' | Select-Object -First 15 | ForEach-Object { Say $_.Line }
  Remove-Item $tn, $tc, $cs -Recurse -Force -EA SilentlyContinue; Finish; return
}

Say '[3/6] stopping the running app'
Get-Process iCloudNotes, iCloudCalendar -EA SilentlyContinue | Stop-Process -Force
Get-Process iCloudNotes, iCloudCalendar -EA SilentlyContinue | Wait-Process -Timeout 10 -EA SilentlyContinue

Say '[4/6] installing + start menu shortcut'
Copy-Item "$tn\*" "$root\app" -Recurse -Force
New-Item "$root\cal" -ItemType Directory -Force | Out-Null
Copy-Item "$tc\*" "$root\cal" -Recurse -Force
Remove-Item "$root\app\iCloudNotes.dll.bak", "$root\app\iCloudNotes.dll.new", $tn, $tc, $cs -Recurse -Force -EA SilentlyContinue
$ws = New-Object -ComObject WScript.Shell
$l = $ws.CreateShortcut("$env:APPDATA\Microsoft\Windows\Start Menu\Programs\iCloud Calendar.lnk")
$l.TargetPath = "$root\cal\iCloudCalendar.exe"; $l.WorkingDirectory = "$root\cal"; $l.IconLocation = "$root\cal\iCloudCalendar.exe,0"; $l.Save()

Say '[5/6] restarting notes, then opening calendar (~40 s)'
$n0 = @(Get-Content "$root\login.log" -EA SilentlyContinue).Count
Start-Process "$root\app\iCloudNotes.exe" -ArgumentList '--hidden'
$t = 0; do { Start-Sleep 1; $t++; $new = @(Get-Content "$root\login.log" -EA SilentlyContinue | Select-Object -Skip $n0) } until (($new -match 'validate') -or $t -ge 45)
Start-Process "$root\cal\iCloudCalendar.exe"
$t = 0; do { Start-Sleep 1; $t++; $new = @(Get-Content "$root\login.log" -EA SilentlyContinue | Select-Object -Skip $n0) } until (($new -match 'Calendar start') -or $t -ge 20)

Say '[6/6] result'
$new | ForEach-Object { Say $_ }
Say ('notes running: ' + [bool](Get-Process iCloudNotes -EA SilentlyContinue) + ', calendar running: ' + [bool](Get-Process iCloudCalendar -EA SilentlyContinue))
Finish
}
