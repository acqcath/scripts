# Updates Materialious, then gets a WARP address that YouTube does not treat as a bot.
# Run on the PC:
#   irm https://api.github.com/repos/acqcath/scripts/contents/materialious/fix-playback.ps1 -Headers @{Accept='application/vnd.github.raw'} | iex
& {
    $ErrorActionPreference = 'Continue'
    $ProgressPreference = 'SilentlyContinue'
    $o = New-Object System.Collections.Generic.List[string]
    function Say($m) { $o.Add("$m"); Write-Host $m }
    function Done {
        ($o -join "`r`n") | Set-Clipboard
        Write-Host '>>> DONE: output copied, paste it now <<<' -ForegroundColor Black -BackgroundColor Green
        [console]::beep()
    }
    $app = 'http://127.0.0.1:3010'
    $dir = Join-Path $env:USERPROFILE 'Materialious'
    $podman = (Get-Command podman -ErrorAction SilentlyContinue).Source
    if (-not $podman) { Say 'FAIL: podman not found'; Done; return }

    function Get-Version { try { (Invoke-RestMethod "$app/api/config" -TimeoutSec 5).version } catch { '' } }
    function Wait-App { for ($n = 0; $n -lt 45; $n++) { if (Get-Version) { return $true }; Start-Sleep 2 }; return $false }
    function Get-ExitIp {
        $line = & $podman exec materialious-warp-gateway wget -qO- https://www.cloudflare.com/cdn-cgi/trace 2>$null | Where-Object { $_ -like 'ip=*' }
        if ($line) { "$line".Substring(3) } else { '' }
    }
    function Test-YouTube {
        $body = '{"videoId":"aqz-KE-bpKQ","context":{"client":{"clientName":"WEB","clientVersion":"2.20260623.01.00","hl":"en","gl":"US"}}}'
        $url = "$app/api/proxy/" + [uri]::EscapeDataString('https://www.youtube.com/youtubei/v1/player?prettyPrint=false')
        try {
            $c = (Invoke-WebRequest -UseBasicParsing -Method Post -Uri $url -ContentType 'application/json' -Headers @{ Origin = 'https://libre.tigon-cat.ts.net:8444' } -Body $body -TimeoutSec 30).Content
        } catch { return "no answer ($($_.Exception.Message))" }
        if ($c -match '"videoDetails"') { return 'OK' }
        if ($c -match '"reason"\s*:\s*"([^"]+)"') { return $Matches[1] }
        return 'unknown answer'
    }

    Say '[1/2] updating Materialious (1-4 min)...'
    $before = Get-Version
    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $dir 'Update-Materialious.ps1') | ForEach-Object { Say $_ }
    if (-not (Wait-App)) { Say 'FAIL: app not answering after the update'; Done; return }
    Say "version: $before -> $(Get-Version)"

    Say '[2/2] asking YouTube through WARP (up to 5 min)...'
    $state = Test-YouTube
    Say "exit $(Get-ExitIp): $state"
    for ($i = 1; $i -le 5 -and $state -ne 'OK'; $i++) {
        Say "new WARP address, try $i/5 (~40 s, degoog search pauses a few seconds)..."
        & $podman stop materialious-full | Out-Null
        & $podman restart ct-warp | Out-Null
        # redsocks looks ct-warp up only when it starts, so the gateway restarts too
        & $podman restart materialious-warp-gateway | Out-Null
        & $podman start materialious-full | Out-Null
        if (-not (Wait-App)) { Say 'app not answering'; continue }
        for ($n = 0; $n -lt 15 -and -not (Get-ExitIp); $n++) { Start-Sleep 2 }
        $state = Test-YouTube
        Say "exit $(Get-ExitIp): $state"
    }
    if ($state -eq 'OK') { Say 'PASS: YouTube accepts the WARP address' } else { Say 'FAIL: YouTube still refuses the WARP address' }
    Done
}
