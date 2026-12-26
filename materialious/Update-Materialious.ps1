$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$log = Join-Path $root 'update.log'
$podman = (Get-Command podman -ErrorAction Stop).Source
$cfg = Get-Content -Raw -LiteralPath (Join-Path $root 'materialious.json') | ConvertFrom-Json
$start = Join-Path $root 'Start-Materialious.ps1'

function Log([string]$message) {
    "[$(Get-Date -Format s)] $message" | Add-Content -LiteralPath $log
}

$currentId = (& $podman inspect $cfg.App --format '{{.Image}}' 2>$null).Trim()
if ([string]::IsNullOrWhiteSpace($currentId)) {
    Log 'App missing; starting configured image.'
    & $start -Image $cfg.Image
    exit $LASTEXITCODE
}

& $podman pull $cfg.Image | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Could not pull the Materialious image.' }
$latestId = (& $podman image inspect $cfg.Image --format '{{.Id}}').Trim()

if ($currentId -eq $latestId) {
    Log 'No Materialious update available.'
    exit 0
}

& $podman tag $currentId 'localhost/materialious-full:known-good'
if ($LASTEXITCODE -ne 0) { throw 'Could not save the current Materialious image for rollback.' }

try {
    & $start -Image $cfg.Image
    Log "Updated successfully to $latestId."
} catch {
    Log "Update failed: $($_.Exception.Message). Restoring known-good image."
    & $start -Image 'localhost/materialious-full:known-good'
    throw
}
