# degoog PC library (task 141, audit M19): the ONE three-route reader of the repo, dot-sourced by autoupdate-job.ps1.
# The watcher downloads it with the job at the same commit (its own Fetch stays separate on purpose: it is what brings a
# broken file's fix, so it must not depend on one), and the job fetches it itself when started by hand or by an older
# watcher. Needs from the caller: $dir (the clean-titles folder), Log and Short. Keep it ASCII (read by Windows
# PowerShell 5.1 with whatever code page). Was: the job's Read-Main/Http-Text/Job-Git/Git-Out/Repo-Dir and a third
# sparse-clone copy inline in SendReportsCore.
# NEXT task 45: one file of main (at CT_MAIN's commit, else main by name) by three routes, so one failing route can't
# stop installs or lanes again (2026-12-08: v229 never installed and lanes went silent for hours while the job ran):
# raw.githubusercontent (rate-limited per internet address, and the campus address is shared), then git (the sparse
# clone in repo\, which Start-Lanes also uses), then GitHub's API. $null when all three fail; $script:readWhy says why.
function Http-Text($url, $accept, $timeout) {
  $req = [Net.HttpWebRequest]::Create($url); $req.UserAgent = 'degoog-clean-titles-updater'; $req.Timeout = $timeout * 1000; $req.ReadWriteTimeout = $timeout * 1000
  if ($accept) { $req.Accept = $accept }
  $res = $req.GetResponse(); try { $sr = New-Object IO.StreamReader($res.GetResponseStream(), [Text.Encoding]::UTF8); $b = $sr.ReadToEnd(); $sr.Close() } finally { $res.Close() }
  if (-not $b) { throw 'empty answer' }
  $b
}
function Git-Exe {
  $g = (Get-Command git -ErrorAction SilentlyContinue).Source
  foreach ($p in @("$env:ProgramFiles\Git\cmd\git.exe", (Join-Path $dir 'mingit\cmd\git.exe'))) { if (-not $g -and (Test-Path $p)) { $g = $p } }
  $g
}
# git with its output read as UTF-8 bytes (PowerShell's own pipe decodes with the console's code page and would mangle
# the flag sign and the like in install.ps1); throws with git's own error text
function Git-Out($argline, $sec = 120) {
  $g = Git-Exe; if (-not $g) { throw 'git not found' }
  $psi = New-Object Diagnostics.ProcessStartInfo $g, $argline
  $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.CreateNoWindow = $true
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8; $psi.EnvironmentVariables['GIT_TERMINAL_PROMPT'] = '0'
  $p = [Diagnostics.Process]::Start($psi); $eT = $p.StandardError.ReadToEndAsync(); $o = $p.StandardOutput.ReadToEnd()
  if (-not $p.WaitForExit($sec * 1000)) { try { $p.Kill() } catch {}; throw 'git timed out' }
  if ($p.ExitCode -ne 0) { throw "git exit $($p.ExitCode): $(Short $eT.Result)" }
  $o
}
function Repo-Dir {
  $repo = Join-Path $dir 'repo'
  if (-not (Test-Path (Join-Path $repo '.git'))) { $null = Git-Out "clone -q --depth 1 --filter=blob:none --sparse https://github.com/acqcath/scripts `"$repo`"" 300; $null = Git-Out "-C `"$repo`" sparse-checkout set degoog" }
  $repo
}
$script:readWhy = ''
function Read-Main($path, $timeout = 30) {
  $ref = if ($env:CT_MAIN) { $env:CT_MAIN } else { 'main' }
  $errs = @()
  try { return (Http-Text "https://raw.githubusercontent.com/acqcath/scripts/$ref/$path" '*/*' $timeout) } catch { $errs += "raw: $(Short $_.Exception.Message)" }
  try {
    $repo = Repo-Dir
    $null = Git-Out "-C `"$repo`" -c credential.helper= fetch -q --depth 1 origin $ref"
    $b = Git-Out "-C `"$repo`" show FETCH_HEAD:$path"
    if ($b) { Log "$(Get-Date -Format s) read $path through git ($($errs -join '; '))"; return $b.TrimStart([char]0xFEFF) }
    $errs += 'git: empty'
  } catch { $errs += "git: $(Short $_.Exception.Message)" }
  try { $b = Http-Text "https://api.github.com/repos/acqcath/scripts/contents/$($path)?ref=$ref" 'application/vnd.github.raw' $timeout; Log "$(Get-Date -Format s) read $path through GitHub's API ($($errs -join '; '))"; return $b } catch { $errs += "api: $(Short $_.Exception.Message)" }
  $script:readWhy = $errs -join '; '
  Log "$(Get-Date -Format s) $path unreadable by every route: $($script:readWhy)"
  $null
}
