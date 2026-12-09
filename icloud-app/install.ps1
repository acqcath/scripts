# iCloud Notes for Windows (WebView2 wrapper that keeps the iCloud sign-in)
# run: irm https://api.github.com/repos/acqcath/scripts/contents/icloud-app/install.ps1 -Headers @{Accept='application/vnd.github.raw'} | iex
& {
$ProgressPreference = 'SilentlyContinue'
$out = New-Object System.Collections.Generic.List[string]
function Say($s) { Write-Host $s; $out.Add([string]$s) }
function Finish { $out | Out-String | Set-Clipboard; Write-Host 'done: output is on your clipboard, paste it into the claude chat' }
$root = "$env:LOCALAPPDATA\iCloudNotesApp"; $src = "$root\src"
$api = 'https://api.github.com/repos/acqcath/scripts/contents/icloud-app'; $h = @{ Accept = 'application/vnd.github.raw' }
if (-not (Test-Path "$src\iCloudNotes.csproj")) { Say "no app source at $src"; Finish; return }

Say '[1/5] downloading code (~5 s)'
foreach ($f in 'Program.cs', 'Web.cs') {
  try { Invoke-WebRequest "$api/$f" -Headers $h -OutFile "$src\$f" -UseBasicParsing } catch { Say "download failed: $f $($_.Exception.Message)"; Finish; return }
}
Remove-Item "$src\cal.ico" -EA SilentlyContinue

Say '[2/5] building (~30 s)'
$tn = "$env:TEMP\icn-notes"
Remove-Item $tn -Recurse -Force -EA SilentlyContinue
$b1 = dotnet publish $src -c Release -o $tn -nologo 2>&1
if (-not (Test-Path "$tn\iCloudNotes.exe")) {
  Say 'BUILD FAILED, nothing installed:'; @($b1) | Select-String 'error' | Select-Object -First 15 | ForEach-Object { Say $_.Line }
  Remove-Item $tn -Recurse -Force -EA SilentlyContinue; Finish; return
}

Say '[3/5] stopping the running app'
Get-Process iCloudNotes, iCloudCalendar -EA SilentlyContinue | Stop-Process -Force
Get-Process iCloudNotes, iCloudCalendar -EA SilentlyContinue | Wait-Process -Timeout 10 -EA SilentlyContinue

Say '[4/5] installing'
Copy-Item "$tn\*" "$root\app" -Recurse -Force
Remove-Item "$root\app\iCloudNotes.dll.bak", "$root\app\iCloudNotes.dll.new", $tn, "$root\cal", "$root\calwindow.json", "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\iCloud Calendar.lnk" -Recurse -Force -EA SilentlyContinue
$n0 = @(Get-Content "$root\login.log" -EA SilentlyContinue).Count
Start-Process "$root\app\iCloudNotes.exe" -ArgumentList '--hidden'
$t = 0; do { Start-Sleep 1; $t++; $new = @(Get-Content "$root\login.log" -EA SilentlyContinue | Select-Object -Skip $n0) } until (($new -match 'validate') -or $t -ge 45)

Say '[5/5] result'
$new | ForEach-Object { Say $_ }
Say ('notes running: ' + [bool](Get-Process iCloudNotes -EA SilentlyContinue))
Finish
}
