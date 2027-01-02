title: run: do the chat app, the model and search answer on the PC now (noon)
area: pccheck
min: 2
---
Read-only. Prints codes and times only.
Done when: the codes are in the result.
```sh
cat > /tmp/w$$.ps1 <<'PS'
"now $(Get-Date -Format s)"
foreach ($u in 'http://127.0.0.1:18095/health','https://libre.tigon-cat.ts.net:8445/health','https://libre.tigon-cat.ts.net:8445/','https://libre.tigon-cat.ts.net/') { "$(([uri]$u).Port)$(([uri]$u).AbsolutePath) $(curl.exe -s -o NUL -m 20 -w '%{http_code} %{time_total}s' $u)" }
$os = Get-CimInstance Win32_OperatingSystem; "free memory GB $([math]::Round($os.FreePhysicalMemory/1MB,1)), free commit GB $([math]::Round($os.FreeVirtualMemory/1MB,1))"
'reconnects possible without admin: ' + $(netsh wlan show profiles 2>&1 | Select-String ':\s\S' | Measure-Object).Count + ' saved networks readable'
"zips in Downloads: $(@(Get-ChildItem $env:USERPROFILE\Downloads -Filter *.zip).Count); newest $((Get-ChildItem $env:USERPROFILE\Downloads -Filter *.zip | Sort-Object LastWriteTime | Select-Object -Last 1).LastWriteTime.ToString('s')); half-done downloads: $(@(Get-ChildItem $env:USERPROFILE\Downloads -Include *.part,*.crdownload -Recurse -Depth 1).Count)"
'watcher:'
Get-Content (Join-Path $env:LOCALAPPDATA 'clean-titles\watcher.txt') -Tail 14 -ErrorAction SilentlyContinue | ForEach-Object { $s = $_.Replace($env:USERPROFILE, '~'); $s.Substring(0, [Math]::Min(130, $s.Length)) }
PS
timeout 100 powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$(cygpath -m /tmp/w$$.ps1)" 2>&1 | tr -d '\000'; rm -f /tmp/w$$.ps1
exit 0
```
