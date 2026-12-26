# Puts the repo's clean layer (nginx config, css, js) on the PC and reloads nginx. A bad config is rolled back.
# pc: irm https://api.github.com/repos/acqcath/scripts/contents/materialious/Update-Layer.ps1 -Headers @{Accept='application/vnd.github.raw'} | iex
& {
    $ProgressPreference = 'SilentlyContinue'
    $dir = if ($env:LAYER_DIR) { $env:LAYER_DIR } else { 'C:\Users\Alex\Materialious\clean-layer' }
    $api = 'https://api.github.com/repos/acqcath/scripts/contents/materialious/clean-layer'
    $files = 'nginx/default.conf', 'assets/clean.css', 'assets/clean.js'
    $old = @{}; $new = @{}
    try {
        # After a restart podman and the app come up by themselves (degoog's sign-in script starts it).
        for ($n = 0; $n -lt 60; $n++) {
            if ("$(podman inspect --format '{{.State.Running}}' materialious-clean-layer 2>$null)".Trim() -eq 'true' -and (curl.exe -s -m 5 http://127.0.0.1:3011/ | Out-String) -match '_app/immutable') { break }
            Write-Host "[0/3] Materialious is still starting, waiting ($($n * 5) s, up to 5 min)..."
            Start-Sleep -Seconds 5
        }
        if ($n -eq 60) { throw 'Materialious did not start in 5 min' }
        Write-Host '[1/3] downloading (~3 s)...'
        foreach ($f in $files) {
            $tmp = [IO.Path]::GetTempFileName()
            try {
                Invoke-WebRequest -UseBasicParsing -Uri "$api/$f" -Headers @{ Accept = 'application/vnd.github.raw' } -OutFile $tmp -ErrorAction Stop
                $new[$f] = [IO.File]::ReadAllBytes($tmp)
            } finally { Remove-Item -LiteralPath $tmp -Force }
            if ($new[$f].Length -lt 200) { throw "$f came back empty" }
            $old[$f] = [IO.File]::ReadAllBytes((Join-Path $dir $f))
        }
        Write-Host '[2/3] installing and reloading nginx (~2 s)...'
        # In place, because the container mounts these files.
        foreach ($f in $files) { [IO.File]::WriteAllBytes((Join-Path $dir $f), $new[$f]) }
        $t = (podman exec materialious-clean-layer nginx -t 2>&1 | Out-String)
        if ($LASTEXITCODE -ne 0) { throw "nginx refused the config: $t" }
        podman exec materialious-clean-layer nginx -s reload 2>&1 | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'nginx did not reload' }
        Write-Host '[3/3] checking (~2 s)...'
        Start-Sleep -Seconds 1
        $base = 'http://127.0.0.1:3011'
        $html = (curl.exe -s "$base/" | Out-String)
        $js = [regex]::Match($html, '_app/immutable/entry/start[^"]*?\.js').Value
        if (-not $js) { throw 'the app page did not load' }
        $h = (curl.exe -s -o NUL -D - -H Accept-Encoding:br,gzip "$base/$js" | Out-String)
        $enc = [regex]::Match($h, '(?i)content-encoding: *(\S+)').Groups[1].Value
        $out = "OK: layer installed, app code compressed: $(if ($enc) { $enc } else { 'NO' }), script tag early: $($html -match '<script src=./__clean-layer')"
    } catch {
        foreach ($f in $old.Keys) { [IO.File]::WriteAllBytes((Join-Path $dir $f), $old[$f]) }
        if ($old.Count) { podman exec materialious-clean-layer nginx -s reload 2>&1 | Out-Null }
        $out = "FAILED, old files are back: $_"
    }
    Write-Host $out
    ($out -replace "`0") | Set-Clipboard
    Write-Host '>>> DONE: output copied, paste it now <<<' -ForegroundColor Black -BackgroundColor Green; [console]::beep()
}
