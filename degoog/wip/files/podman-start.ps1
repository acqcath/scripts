$l = Join-Path $env:LOCALAPPDATA 'clean-titles\podman-start.txt'
# at sign-in WSL may not be up yet: try the machine up to 4 times, 20 s apart, and check it really runs.
# A start can also hang for good after the VM booted, before its ssh is up (task 341: 2026-12-30 12:25, no container came up
# until someone stopped it at 12:34, and the watcher slept on waiting for one): a try that hasn't returned in 3 min is
# stopped and the machine stopped, then the next try goes. (CT_PODMAN, CT_START_MS: test/podmanstart.test.js)
$pm = if ($env:CT_PODMAN) { $env:CT_PODMAN } else { 'podman.exe' }
function podman.exe { & $pm @args }
$bad = @()
for ($n = 0; $n -lt 4; $n++) {
  $psi = New-Object Diagnostics.ProcessStartInfo $pm, 'machine start'
  $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
  $p = [Diagnostics.Process]::Start($psi)
  $hung = -not $p.WaitForExit($(if ($env:CT_START_MS) { [int]$env:CT_START_MS } else { 180000 }))
  if ($hung) { try { $p.Kill() } catch {}; & podman.exe machine stop 2>&1 | Out-Null }
  if ("$(& podman.exe machine inspect --format '{{.State}}' 2>$null)".Trim() -eq 'running') { break }
  if (-not $hung) { Start-Sleep -Seconds 20 }
}
if ("$(& podman.exe machine inspect --format '{{.State}}' 2>$null)".Trim() -ne 'running') { $bad += 'podman machine' }
& podman.exe machine ssh 'sudo nvidia-ctk cdi generate --output=/etc/cdi/nvidia.yaml' 2>&1 | Out-Null
foreach ($i in @(& podman.exe ps -aq --filter status=exited --filter status=created)) {
  $p = & podman.exe inspect $i --format '{{.HostConfig.RestartPolicy.Name}}'
  if ($p -in 'always', 'unless-stopped', 'on-failure') { & podman.exe start $i 2>&1 | Out-Null; if ($LASTEXITCODE -ne 0) { $bad += $i } }
}
# degoog itself must be running at the end (also catches a container that lost its restart policy)
if (-not $bad -and -not (& podman.exe ps -q --filter volume=/app/data)) { $bad += 'degoog (not running)' }
# setup.sh's background loops (llama.cpp probes) live in the podman machine: a restart stopped them until the next
# install (task 101: probe.m95 failed "llama.cpp did not start in 15 min"). Start them again; setup.sh is idempotent.
$vs = Join-Path $env:LOCALAPPDATA 'clean-titles\ct-vision-src'
if (-not $bad -and (Test-Path "$vs\run.sh")) { $vm = '/mnt/' + $vs.Substring(0, 1).ToLower() + ($vs.Substring(2) -replace '\\', '/'); & podman.exe machine ssh sudo sh "$vm/run.sh" $vm 2>&1 | Out-Null }
"$(Get-Date -Format s) started; failed: $($bad -join ',')" | Set-Content $l
# no toast (v202, NEXT task 8): the update job reads this file's "failed:" and puts up a PC note (control chat)
