param(
    [string]$Image
)

$ErrorActionPreference = 'Stop'
$podman = (Get-Command podman -ErrorAction Stop).Source
$cfg = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'materialious.json') | ConvertFrom-Json
if ([string]::IsNullOrWhiteSpace($Image)) { $Image = [string]$cfg.Image }
$dataPath = (New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot 'data')).FullName

# Replace only Materialious and its private WARP gateway.
& $podman rm --force $cfg.App 2>$null | Out-Null
& $podman rm --force $cfg.Gateway 2>$null | Out-Null

$gatewayArgs = @(
    'run', '--detach', '--replace', '--name', [string]$cfg.Gateway,
    '--network', [string]$cfg.Network,
    '--publish', "127.0.0.1:$($cfg.HostPort):3000",
    '--cap-add', 'NET_ADMIN',
    '--restart', 'unless-stopped',
    'localhost/materialious-warp-gateway:latest'
)
& $podman @gatewayArgs | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'The Materialious WARP gateway did not start.' }

$appArgs = @(
    'run', '--detach', '--replace', '--name', [string]$cfg.App,
    "--network=container:$($cfg.Gateway)",
    '--volume', "${dataPath}:/materialious-data",
    '--restart', 'unless-stopped'
)
foreach ($entry in $cfg.Env.PSObject.Properties) {
    $appArgs += '--env'
    $appArgs += "$($entry.Name)=$([string]$entry.Value)"
}
$appArgs += $Image

& $podman @appArgs | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Materialious Full did not start.' }

$deadline = (Get-Date).AddSeconds(90)
do {
    Start-Sleep -Seconds 2
    try {
        $response = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 -Uri "http://127.0.0.1:$($cfg.HostPort)/"
        if ($response.StatusCode -ge 200 -and $response.StatusCode -lt 400) {
            Write-Host "Materialious is healthy: $($cfg.Origin)" -ForegroundColor Green
            exit 0
        }
    } catch {}
} while ((Get-Date) -lt $deadline)

throw 'Materialious did not become healthy within 90 seconds.'
