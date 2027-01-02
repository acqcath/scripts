title: run: what broke the PC's internet from 2:59 PM on 2027-01-01 to 2:19 AM
area: pccheck
min: 4
---
0-why-down found the PC was on the whole time: names could not be resolved until wifi was reconnected at 2:19:58 AM. Read-only. Prints times, event numbers and fixed labels only, never a name, address or network.
Done when: the result shows what happened around both ends of the gap, and whether wifi, the router or Tailscale's name lookup stopped first.
```sh
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
cat > "$d/w.ps1" <<'PS'
$a = [datetime]'2027-01-01T14:30:00'; $b = [datetime]'2027-01-02T02:25:00'
'--- watcher: first lines after 2:50 PM'
Get-Content (Join-Path $env:LOCALAPPDATA 'clean-titles\watcher.txt') -ErrorAction SilentlyContinue | Where-Object { $_ -ge '2027-01-01T14:50' -and $_ -lt '2027-01-01T16:10' } | Select-Object -First 25 | ForEach-Object { $s = $_.Replace($env:USERPROFILE, '~'); $s.Substring(0, [Math]::Min(190, $s.Length)) }
'--- names that could not be looked up (1014), per hour'
Get-WinEvent -FilterHashtable @{ LogName = 'System'; StartTime = $a; EndTime = $b; Id = 1014 } -ErrorAction SilentlyContinue | Group-Object { $_.TimeCreated.ToString('MM-dd HH') } | Sort-Object Name | ForEach-Object { "$($_.Name)h $($_.Count)" }
'--- network connected 10000 / lost 10001'
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-NetworkProfile/Operational'; StartTime = $a; EndTime = $b; Id = 10000,10001 } -ErrorAction SilentlyContinue | Sort-Object TimeCreated | Select-Object -Last 30 | ForEach-Object { "$($_.TimeCreated.ToString('s')) $($_.Id)" }
'--- wifi log, every event number in the gap'
Get-WinEvent -FilterHashtable @{ LogName = 'Microsoft-Windows-WLAN-AutoConfig/Operational'; StartTime = $a; EndTime = $b } -ErrorAction SilentlyContinue | Sort-Object TimeCreated | Select-Object -Last 40 | ForEach-Object { "$($_.TimeCreated.ToString('s')) $($_.Id)" }
'--- system log, network sources'
Get-WinEvent -FilterHashtable @{ LogName = 'System'; StartTime = $a; EndTime = $b } -ErrorAction SilentlyContinue | Where-Object { $_.ProviderName -match 'Dhcp|Tcpip|NDIS|Netwtw|wlan|mtk|rtw|Hyper-V-VmSwitch|Service Control' } | Sort-Object TimeCreated | Group-Object { "$($_.TimeCreated.ToString('MM-dd HH:mm')) $($_.ProviderName) $($_.Id)" } | Select-Object -Last 50 | ForEach-Object { "$($_.Name) x$($_.Count)" }
'--- now'
Get-DnsClientServerAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.ServerAddresses } | ForEach-Object { $k = if ($_.InterfaceAlias -match 'Tailscale') { 'tailscale' } elseif ($_.InterfaceAlias -match 'Wi-?Fi|Wireless') { 'wifi' } else { 'other' }; "$k asks: $(@($_.ServerAddresses | ForEach-Object { if ($_ -eq '100.100.100.100') { 'tailscale itself' } elseif ($_ -match '^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\.') { 'the router or campus' } else { 'a public one' } }) -join ', ')" }
$st = try { tailscale status --json | ConvertFrom-Json } catch { $null }
if ($st) { "tailscale: $($st.BackendState); warnings: $(@($st.Health).Count)" } else { 'tailscale: no answer' }
"tailscale service started: $(try { (Get-Process tailscaled -ErrorAction Stop).StartTime.ToString('s') } catch { 'not readable' })"
'--- tailscale log (labels only)'
$lf = Get-ChildItem "$env:ProgramData\Tailscale\Logs" -Filter *.txt -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -gt $a }
if (-not $lf) { 'not readable or none' } else { $p = 'dns','LinkChange','link change','no upstream','major','rebind','control: .*(fail|error)','derp.*(fail|error|closed)'
  foreach ($q in $p) { $n = @($lf | Select-String -Pattern $q -ErrorAction SilentlyContinue).Count; "$q : $n" } }
'--- ports in use, sockets by program (top 6)'
Get-NetTCPConnection -ErrorAction SilentlyContinue | Group-Object OwningProcess | Sort-Object Count -Descending | Select-Object -First 6 | ForEach-Object { "$($_.Count) $((Get-Process -Id $_.Name -ErrorAction SilentlyContinue).Name)" }
"udp: $(@(Get-NetUDPEndpoint -ErrorAction SilentlyContinue).Count)"
'--- 15 programs holding the most memory promise (GB)'
Get-Process | Group-Object Name | ForEach-Object { [pscustomobject]@{ n = $_.Name; g = [math]::Round(($_.Group | Measure-Object PagedMemorySize64 -Sum).Sum / 1GB, 1) } } | Sort-Object g -Descending | Select-Object -First 15 | ForEach-Object { "$($_.g) $($_.n)" }
'--- chat app and search from this PC'
foreach ($u in 'http://127.0.0.1:18095/health','https://libre.tigon-cat.ts.net:8445/health','https://libre.tigon-cat.ts.net/') { $c = curl.exe -s -o NUL -m 15 -w '%{http_code} %{time_total}s' $u; "$(([uri]$u).Port) $c" }
podman ps --format '{{.Names}} {{.Status}}' 2>&1 | Select-Object -First 15
PS
timeout 200 powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$(cygpath -m "$d/w.ps1")" 2>&1 | tr -d '\000'
exit 0
```
