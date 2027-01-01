title: run: bring the containers back after the hung image build
area: pcfix
min: 12
---
Alex said yes in chat (2027-01-01) to exactly this: shut WSL down and run the PC's own startup repair (podman-start.ps1). The containers went down when oneapp-coding's Hermes image build hung. Ends with 0 whatever happens: no repair chat, the dg chat reads the output.
Done when: the output lists degoog's container as up, or says what did not start.
```sh
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
cat > "$d/fix.ps1" <<'PS'
$dir = Join-Path $env:LOCALAPPDATA 'clean-titles'
$f = Join-Path $dir 'podman-start.ps1'; $l = Join-Path $dir 'podman-start.txt'
if (-not (Test-Path $f)) { 'NOT RUN: the startup repair is not on this PC'; exit 0 }
& podman.exe ps -q 2>&1 | Out-Null
if ($LASTEXITCODE -eq 0 -and (& podman.exe ps -q --filter volume=/app/data)) { 'already up before anything was done: nothing restarted'; & podman.exe ps --format '{{.Names}} {{.Status}}'; exit 0 }
"$(Get-Date -Format T) shutting WSL down"
& wsl.exe --shutdown 2>&1 | Out-Null; Start-Sleep 5
& podman.exe machine stop 2>&1 | Out-Null
"$(Get-Date -Format T) startup repair"
& powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $f 2>&1 | Out-Null
"$(Get-Date -Format T) " + (Get-Content $l -Raw)
& podman.exe ps -a --format '{{.Names}} {{.Status}}' 2>&1 | Out-String
if (& podman.exe ps -q --filter volume=/app/data 2>$null) { 'RESULT: degoog is up' } else { 'RESULT: degoog is NOT up' }
PS
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$(cygpath -m "$d/fix.ps1")" 2>&1 | tr -d '\000'
exit 0
```
