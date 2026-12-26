param(
    [string]$Image
)

$ErrorActionPreference = 'Stop'
$podman = (Get-Command podman -ErrorAction Stop).Source
$cfg = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'materialious.json') | ConvertFrom-Json
if ([string]::IsNullOrWhiteSpace($Image)) { $Image = [string]$cfg.Image }
$dataPath = (New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot 'data')).FullName

# Runs on the home connection, not WARP: YouTube refuses WARP (repo acqcath/scripts, materialious/NOTES.md).
# nginx still finds the app by the old gateway name, so the app carries that name as a network alias.
& $podman rm --force --ignore $cfg.App 2>$null | Out-Null
& $podman rm --force --ignore $cfg.Gateway 2>$null | Out-Null

$appArgs = @(
    'run', '--detach', '--replace', '--name', [string]$cfg.App,
    '--network', [string]$cfg.Network,
    '--network-alias', [string]$cfg.Gateway,
    '--publish', "127.0.0.1:$($cfg.HostPort):3000",
    '--volume', "${dataPath}:/materialious-data",
    '--restart', 'unless-stopped'
)
foreach ($entry in $cfg.Env.PSObject.Properties) {
    $value = [string]$entry.Value
    # Windows PowerShell drops bare quotes in arguments, which broke the JSON in PUBLIC_DEFAULT_SETTINGS.
    if ($PSVersionTable.PSVersion.Major -lt 7) { $value = $value.Replace('"', '\"') }
    $appArgs += '--env'
    $appArgs += "$($entry.Name)=$value"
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
