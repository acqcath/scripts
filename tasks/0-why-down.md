title: run: why the PC went silent at 2:59 PM on 2027-01-01
area: pccheck
min: 4
---
Alex (2027-01-01): "why keep happening pls prevent". Reads Windows' own event log, memory and the watcher's log; changes nothing. Prints event times, sources, numbers and program names only.
Done when: the restarts, crashes, sleeps and memory warnings around the gap are in the result.
```sh
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
cat > "$d/w.ps1" <<'PS'
$from = [datetime]'2027-01-01T12:00:00'
$os = Get-CimInstance Win32_OperatingSystem
"last start: $($os.LastBootUpTime.ToString('s')); now: $(Get-Date -Format s)"
"free memory GB: $([math]::Round($os.FreePhysicalMemory/1MB,1)) of $([math]::Round($os.TotalVisibleMemorySize/1MB,1)); free commit GB: $([math]::Round($os.FreeVirtualMemory/1MB,1)) of $([math]::Round($os.TotalVirtualMemorySize/1MB,1))"
'--- system events (41 and 6008 = lost power or froze; 1001 = blue screen; 1074 = a program asked for it; 42, 506, 107, 507 = sleep and wake; 2004 = out of memory; 4101, 153, 14 = graphics card)'
Get-WinEvent -FilterHashtable @{ LogName = 'System'; StartTime = $from; Id = 41,6008,6006,6005,1001,1074,42,107,506,507,2004,4101,153,14,109,13,12 } -ErrorAction SilentlyContinue | Sort-Object TimeCreated | Select-Object -Last 45 | ForEach-Object {
  $x = ''
  if ($_.Id -eq 1074) { $x = [IO.Path]::GetFileName(([string]$_.Properties[0].Value).Split('(')[0].Trim()) }
  if ($_.Id -eq 2004) { $x = ([regex]::Matches($_.Message, '[\w.-]+\.exe') | ForEach-Object { $_.Value }) -join ',' }
  if ($_.Id -in 41,1001) { $x = 'code ' + ([regex]::Match($_.Message, '0x[0-9a-fA-F]+').Value) + ' ' + $_.Properties[0].Value }
  "$($_.TimeCreated.ToString('s')) $($_.ProviderName) $($_.Id) $x" }
'--- programs that crashed or hung'
Get-WinEvent -FilterHashtable @{ LogName = 'Application'; StartTime = $from; Id = 1000,1002 } -ErrorAction SilentlyContinue | Sort-Object TimeCreated | Select-Object -Last 20 | ForEach-Object { "$($_.TimeCreated.ToString('s')) $($_.Id) $($_.Properties[0].Value)" }
'--- wifi (8001 connected, 8002 could not connect, 8003 dropped, 11006 / 12013 sign-in refused), reason only'
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-WLAN-AutoConfig/Operational'; StartTime = $from; Id = 8001,8002,8003,11006,12013 } -ErrorAction SilentlyContinue | Sort-Object TimeCreated | Select-Object -Last 25 | ForEach-Object { "$($_.TimeCreated.ToString('s')) $($_.Id) " + ([regex]::Match($_.Message, '(?m)^\s*(?:Failure )?Reason:\s*([^\r\n]{1,120})').Groups[1].Value) }
"wifi now: $(@(Get-NetAdapter -Physical -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Up' } | ForEach-Object { $_.MediaType }) -join ', ')"
'--- watcher, last lines'
Get-Content (Join-Path $env:LOCALAPPDATA 'clean-titles\watcher.txt') -Tail 20 -ErrorAction SilentlyContinue | ForEach-Object { $_.Replace($env:USERPROFILE, '~').Substring(0, [Math]::Min(180, $_.Replace($env:USERPROFILE, '~').Length)) }
PS
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$(cygpath -m "$d/w.ps1")" 2>&1 | tr -d '\000'
exit 0
```
