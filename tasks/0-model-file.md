title: run: is the uncensored model's file there, and what did its last loads say
area: modelcheck
min: 3
---
Alex (2027-01-02) said yes to getting the uncensored model back. Reads only. Prints file sizes, times and which of a few known outcomes the model's log names, never the log itself.
Done when: the result says if the file is there and how its last load ended.
```sh
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
cat > "$d/w.ps1" <<'PS'
$b = Join-Path $env:LOCALAPPDATA 'clean-titles\basalt'
Get-ChildItem (Join-Path $b 'models') -File -ErrorAction SilentlyContinue | ForEach-Object { "file $($_.Name) $($_.Length) bytes, $($_.LastWriteTime.ToString('s'))" }
$m = Join-Path $b 'model-failed.txt'; if (Test-Path $m) { "failed mark: $((Get-Item $m).LastWriteTime.ToString('s'))" } else { 'failed mark: none' }
"free disk GB: $([math]::Round((Get-PSDrive C).Free / 1GB))"
$w = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'powershell.exe' -and $_.CommandLine -like '*clean-titles*watcher.ps1*' }); $w | ForEach-Object { "watcher started $($_.CreationDate.ToString('s'))" }
$pat = 'is missing', 'failed to load before', 'failed to load \(', 'trying again', 'model: models', 'config changed', 'not started with this config', 'runs this config', 'already running', 'started \(pid', 'ended \(exit', 'before it loaded', 'out of memory|not enough|insufficient|cannot allocate|paging file', 'timed out|timeout', 'busy'
Get-Content (Join-Path $env:LOCALAPPDATA 'clean-titles\basalt.txt') -Tail 60 -ErrorAction SilentlyContinue | ForEach-Object { $l = $_; $h = @($pat | Where-Object { $l -match $_ }); if ($h.Count -and $l.Length -gt 19) { "$($l.Substring(0, 19)) $($h -join ' + ')" } } | Select-Object -Last 30
PS
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$(cygpath -m "$d/w.ps1")" 2>&1 | tr -d '\000'
exit 0
```
