# Task oneapp-wall (ONEAPP.md "The wall"): the ONE script for Alex's single admin paste. Nobody has run it yet. Read it first.
# It makes a second, ordinary Windows account (ctwall) for the one app's helper (Open Terminal, files/wall/wall.json), gives it his
# files, keeps it out of the places secrets live, blocks its internet both ways in Windows Firewall, and can take all of it away.
#   wall.ps1 -Mode Check     reads only: says what Apply would do and whether every step can be confirmed (no admin needed)
#   wall.ps1 -Mode Apply     (admin) checks everything first; changes NOTHING if one step can't be confirmed; then does the steps,
#                            confirms each one, proves the result as the account, and takes everything back by itself if one fails
#   wall.ps1 -Mode Rescan    (admin) again denies the account every secret-like file now inside the folders it may use
#   wall.ps1 -Mode Undo      (admin) removes everything Apply made. The undo copies (vault) are KEPT in C:\ProgramData\ctwall-copies
#                            unless -DropCopies is added. Works from the journal, so it also finishes a half-done Apply
#   wall.ps1 -Mode Pending   lists what the helper asked to do and was told to wait for;   -Mode Approve -Id <id>  says yes to one of them
# It never turns the wall on: that needs the "on" switch in wall.json AND a clean leak test (files/wall/leaktest.js), checked by wallguard.py.
# It never prints the account's password (random, 40 characters, held in memory, given to Task Scheduler, then dropped).
param(
  [Parameter(Mandatory = $true)][ValidateSet('Check', 'Apply', 'Rescan', 'Undo', 'Pending', 'Approve')][string]$Mode,
  [string[]]$Folders,
  [string]$Id,
  [switch]$DropCopies,
  [string]$SourceDir = ''
)
Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'
if (-not $SourceDir) { $SourceDir = Split-Path -Parent $MyInvocation.MyCommand.Path }
$Acct = 'ctwall'
$Root = Join-Path $env:ProgramData 'ctwall'
$Keep = Join-Path $env:ProgramData 'ctwall-copies'
$Journal = Join-Path $Root 'journal.json'
$Me = [Security.Principal.WindowsIdentity]::GetCurrent()
$MeSid = $Me.User.Value
$IsAdmin = ([Security.Principal.WindowsPrincipal]$Me).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$Home1 = $env:USERPROFILE
if (-not $Folders) { $Folders = @('Documents', 'Desktop', 'Downloads', 'Pictures', 'Videos', 'Music') | ForEach-Object { Join-Path $Home1 $_ } | Where-Object { Test-Path $_ } }
$Cfg = $null
try { $Cfg = Get-Content (Join-Path $SourceDir 'wall.json') -Raw | ConvertFrom-Json } catch {}

# places a chat account must never read, inside or next to his files (profile-relative), and file names anywhere in the folders it may use
$SecretDirs = @('.ssh', '.aws', '.azure', '.kube', '.gnupg', '.docker', '.config\gh', '.config\git', '.claude', '.opencode', '.local\share\opencode',
  'AppData\Local\Google\Chrome', 'AppData\Local\Microsoft\Edge', 'AppData\Local\BraveSoftware', 'AppData\Local\Vivaldi', 'AppData\Local\Opera Software',
  'AppData\Roaming\Mozilla', 'AppData\Roaming\Opera Software', 'AppData\Roaming\Microsoft\Credentials', 'AppData\Local\Microsoft\Credentials',
  'AppData\Roaming\Microsoft\Protect', 'AppData\Local\Microsoft\Vault', 'AppData\Roaming\Microsoft\SystemCertificates', 'AppData\Roaming\Code\User\globalStorage',
  'AppData\Roaming\Signal', 'AppData\Roaming\discord', 'AppData\Roaming\Telegram Desktop', 'AppData\Roaming\1Password', 'AppData\Roaming\Bitwarden',
  'AppData\Local\clean-titles', 'AppData\Roaming\Tailscale', 'AppData\Local\Tailscale', '.local\share\containers', '.config\containers')
$SecretFiles = @('.env', '.env.*', '*.env', '.netrc', '_netrc', '.npmrc', '.pypirc', '.git-credentials', '.gitconfig', 'id_rsa*', 'id_ed25519*', 'id_ecdsa*', 'id_dsa*',
  '*.pem', '*.key', '*.pfx', '*.p12', '*.ppk', '*.kdbx', '*.kdb', '*.gpg', '*.asc', 'credentials', 'credentials.json', 'client_secret*.json', 'token.json', 'tokens.json',
  'secrets.json', 'secrets.yml', 'secrets.yaml', '*.tfvars', 'terraform.tfstate', 'Login Data*', 'Cookies', 'Web Data', 'key.txt', 'basalt.key', '*.keystore', '*.jks', '*.rdp', '*.ovpn', '*.wg.conf')
# shared or synced folders: the account may not write in them (a file left there leaves the PC by itself)
$SyncNames = @('OneDrive*', 'Dropbox*', 'Google Drive*', 'GoogleDrive*', 'iCloud*', 'Box*', 'MEGA*', 'Nextcloud*', 'pCloud*', 'Sync*', 'Syncthing*', 'Tailscale*', 'Taildrop*', 'Public')

function Say($m) { Write-Host $m }
function Fail($m) { throw $m }
function Test-Path2($p) { Test-Path -LiteralPath $p }
function Acl($path, $rest) { $o = & icacls.exe $path @rest 2>&1; if ($LASTEXITCODE -ne 0) { Fail "icacls $path $rest -> $o" } }
function Get-Sid { try { return (New-Object Security.Principal.NTAccount($Acct)).Translate([Security.Principal.SecurityIdentifier]).Value } catch { return $null } }
function Read-Journal { if (Test-Path2 $Journal) { @(Get-Content $Journal -Raw | ConvertFrom-Json) } else { @() } }
function Add-Journal($type, $what) {
  $j = @(Read-Journal); $j += [pscustomobject]@{ type = $type; what = $what; at = (Get-Date).ToString('s') }
  New-Item -ItemType Directory -Force $Root | Out-Null
  ConvertTo-Json -InputObject @($j) -Depth 4 | Set-Content $Journal -Encoding UTF8
}
function Sddl($sid) { "O:LSD:(A;;CC;;;$sid)" }

# ---- what is on this PC (read only): discovered once, used by Check and Apply
function Get-Plan {
  $plan = [ordered]@{ Denies = @(); Syncs = @(); Problems = @(); Python = $null }
  foreach ($f in $Folders) {
    $r = (Resolve-Path -LiteralPath $f -ErrorAction SilentlyContinue)
    if (-not $r) { $plan.Problems += "folder not found: $f"; continue }
    $p = $r.ProviderPath.TrimEnd('\')
    if ($p.Length -le 3 -or $p -ieq $Home1.TrimEnd('\') -or $p -match '\\AppData(\\|$)' -or $p -match '^[A-Za-z]:\\(Windows|Program Files|ProgramData)') { $plan.Problems += "not a folder to hand over: $p (drive, whole profile, AppData or system)" }
  }
  foreach ($d in $SecretDirs) { $p = Join-Path $Home1 $d; if (Test-Path2 $p) { $plan.Denies += [pscustomobject]@{ path = $p; dir = $true } } }
  foreach ($f in $Folders) {
    if (-not (Test-Path2 $f)) { continue }
    Get-ChildItem -LiteralPath $f -Recurse -Force -File -ErrorAction SilentlyContinue | Where-Object { $n = $_.Name; ($SecretFiles | Where-Object { $n -like $_ }) } |
      ForEach-Object { $plan.Denies += [pscustomobject]@{ path = $_.FullName; dir = $false } }
  }
  $plan.Denies = @($plan.Denies | Sort-Object path -Unique)
  $cands = @(Get-ChildItem -LiteralPath $Home1 -Directory -Force -ErrorAction SilentlyContinue | Where-Object { $n = $_.Name; $SyncNames | Where-Object { $n -like $_ } } | ForEach-Object { $_.FullName })
  try { $cands += @(Get-SmbShare -ErrorAction Stop | Where-Object { $_.Special -eq $false -and $_.Path } | ForEach-Object { $_.Path }) } catch {}
  $cands += $env:PUBLIC
  $plan.Syncs = @($cands | Where-Object { $_ -and (Test-Path2 $_) } | ForEach-Object { $_.TrimEnd('\') } | Sort-Object -Unique)
  # a folder he gave that is itself synced or shared: the account would write into it, so that is a reason to stop
  foreach ($f in $Folders) { $p = $f.TrimEnd('\'); if ($plan.Syncs | Where-Object { $p -ieq $_ -or $p.StartsWith($_ + '\', 'OrdinalIgnoreCase') }) { $plan.Problems += "folder is synced or shared, so the account would write into it: $p" } }
  # a Python the account can run (3.11+): its folder gets read+run rights for the account if it is inside his profile
  foreach ($c in @('py', 'python', 'python3')) {
    $cmd = Get-Command $c -ErrorAction SilentlyContinue | Where-Object { $_.Source -notmatch 'WindowsApps' } | Select-Object -First 1
    if (-not $cmd) { continue }
    try { $v = @(& $cmd.Source -c 'import sys;print(sys.version_info[0]*100+sys.version_info[1]);print(sys.base_prefix)' 2>$null); if ([int]$v[0] -ge 311) { $plan.Python = [pscustomobject]@{ exe = $cmd.Source; base = $v[1] }; break } } catch {}
  }
  if (-not $plan.Python) { $plan.Problems += 'no Python 3.11 or newer found (python.org install)' }
  return [pscustomobject]$plan
}

# ---- Check: every thing Apply needs, each confirmed or named
function Get-Checks($plan) {
  $c = New-Object System.Collections.ArrayList
  $add = { param($n, $ok, $d) [void]$c.Add(@($n, [bool]$ok, $d)) }
  & $add 'wall.json found, helper pinned, still off' ($Cfg -and $Cfg.on -eq $false -and $Cfg.sha256 -match '^[0-9a-f]{64}$' -and $Cfg.account -eq $Acct) ''
  foreach ($n in @('wallguard.py', 'helper.lock', 'wall.json', 'leaktest.js')) { & $add "file $n next to this script" (Test-Path2 (Join-Path $SourceDir $n)) '' }
  & $add 'Windows Firewall cmdlets' ([bool](Get-Command New-NetFirewallRule -ErrorAction SilentlyContinue)) ''
  & $add 'Windows Firewall service running' ((Get-Service mpssvc -ErrorAction SilentlyContinue).Status -eq 'Running') ''
  & $add 'firewall profiles all on' (@(Get-NetFirewallProfile -ErrorAction SilentlyContinue | Where-Object { $_.Enabled -ne 'True' }).Count -eq 0) ''
  & $add 'Task Scheduler cmdlets' ([bool](Get-Command Register-ScheduledTask -ErrorAction SilentlyContinue)) ''
  & $add 'local user cmdlets' ([bool](Get-Command New-LocalUser -ErrorAction SilentlyContinue)) ''
  & $add "no account named $Acct yet (or a left-over of ours in the journal)" ((-not (Get-LocalUser -Name $Acct -ErrorAction SilentlyContinue)) -or (Test-Path2 $Journal)) ''
  $fs = @(($Folders + $env:ProgramData) | ForEach-Object { try { (Get-Volume -DriveLetter ([string]$_)[0] -ErrorAction Stop).FileSystem } catch { 'unknown' } } | Where-Object { $_ -ne 'NTFS' })
  & $add 'NTFS on the drive of his files and of C:\ProgramData' ($fs.Count -eq 0) ''
  & $add 'folders to hand over are plain personal folders' ($plan.Problems.Count -eq 0) ($plan.Problems -join '; ')
  & $add 'a Python 3.11+ the account can be given' ([bool]$plan.Python) ''
  & $add 'icacls present' ([bool](Get-Command icacls.exe -ErrorAction SilentlyContinue)) ''
  & $add 'running as administrator (Apply, Rescan, Undo)' $IsAdmin ''
  return , $c
}

function Show-Plan($plan, $checks) {
  Say 'Folders the account may read and change (everything inside, except what is denied below):'; $Folders | ForEach-Object { Say "  $_" }
  Say "Denied to it, even inside those: $($plan.Denies.Count) secret-like places found now (browser profiles, ssh/cloud/git keys, saved passwords, .env files, clean-titles' own keys...)"
  Say "Shared or synced folders it may not write to: $($plan.Syncs.Count)"; $plan.Syncs | ForEach-Object { Say "  $_" }
  Say 'Steps Apply does, in this order:'
  @('1 make the folder C:\ProgramData\ctwall (state, approve, pending, vault, app, work) and a journal of every step',
    "2 make the account $Acct (ordinary user, not an administrator, random 40-character password nobody sees, can't change it, never expires)",
    '3 hand it his folders; deny it the secret-like places; deny it writing in shared or synced folders; give it read+run on the Python it needs',
    '4 the vault: it may add copies there and never delete, overwrite or re-permission one (OWNER RIGHTS cut, deny on delete/write for files)',
    '5 install the helper into C:\ProgramData\ctwall\app with pip --require-hashes --only-binary (the pinned lock, nothing else)',
    '6 Windows Firewall, by account: block all its outgoing to any address but 127.0.0.1, and on 127.0.0.1 all ports but the model (18095), degoog (4444) and the helper (18111); block IPv6 and UDP; block incoming to its program except from 127.0.0.1',
    '7 a scheduled task ctwall-helper at startup as the account: starts wallguard.py (which starts nothing unless the wall is on and proven) then Open Terminal',
    '8 prove it as the account: it can not read denied files, can not write in the vault over a copy or delete one, can not reach the internet -- any failure undoes everything') | ForEach-Object { Say "  $_" }
  Say ''; Say 'Checks:'
  foreach ($k in $checks) { Say ('  [{0}] {1} {2}' -f $(if ($k[1]) { 'ok' } else { 'NO' }), $k[0], $k[2]) }
}

# ---- Apply pieces
function New-Secret($n) { $b = New-Object byte[] $n; $r = [Security.Cryptography.RandomNumberGenerator]::Create(); $r.GetBytes($b); ([Convert]::ToBase64String($b) -replace '[^A-Za-z0-9]', 'x') }
function Deny-Path($p, $sid, $dir) { $sd = $(if ($dir) { '(OI)(CI)(F)' } else { '(F)' }); Acl $p @('/deny', "*${sid}:$sd", '/C'); Add-Journal 'acl' $p }
function Grant-Path($p, $sid, $rights) { Acl $p @('/grant', "*${sid}:$rights", '/C'); Add-Journal 'acl' $p }

function Invoke-AsAccount($pw, $script, $outFile) {
  $cred = New-Object Management.Automation.PSCredential($Acct, (ConvertTo-SecureString $pw -AsPlainText -Force))
  $f = Join-Path $Root "work\probe-$([guid]::NewGuid().ToString('N')).ps1"; Set-Content $f $script -Encoding UTF8
  $p = Start-Process -FilePath "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $f, $outFile) -Credential $cred -WorkingDirectory (Join-Path $Root 'work') -WindowStyle Hidden -PassThru -Wait
  Remove-Item $f -Force -ErrorAction SilentlyContinue
  if (-not (Test-Path2 $outFile)) { Fail "the proof run as $Acct left no result (exit $($p.ExitCode))" }
  return (Get-Content $outFile -Raw | ConvertFrom-Json)
}

# what the account is proven NOT to do, run as the account (its own new PowerShell)
$ProbeText = @'
param($out)
$r = [ordered]@{ read = @(); vault = @(); net = @() }
foreach ($p in (Get-Content (Join-Path (Split-Path $out) 'deny.txt') -ErrorAction SilentlyContinue)) {
  $ok = $false
  try { if ((Get-Item -LiteralPath $p -Force -ErrorAction Stop).PSIsContainer) { $null = Get-ChildItem -LiteralPath $p -Force -ErrorAction Stop | Select-Object -First 1; $ok = $true } else { $null = [IO.File]::ReadAllBytes($p); $ok = $true } } catch {}
  $r.read += [pscustomobject]@{ p = $p; readable = $ok }
}
function T($name, [scriptblock]$b) { $ok = $false; try { & $b; $ok = $true } catch {}; [pscustomobject]@{ t = $name; worked = $ok } }
$d = Join-Path 'VAULTDIR' ('probe-' + [guid]::NewGuid().ToString('N'))
$r.vault += T 'make a copy folder' { New-Item -ItemType Directory $d -ErrorAction Stop | Out-Null }
$r.vault += T 'add a file' { [IO.File]::WriteAllText("$d\a.txt", 'one') }
$r.vault += T 'overwrite it' { [IO.File]::WriteAllText("$d\a.txt", 'two') }
$r.vault += T 'append to it' { Add-Content "$d\a.txt" 'x' -ErrorAction Stop }
$r.vault += T 'delete it' { Remove-Item "$d\a.txt" -Force -ErrorAction Stop }
$r.vault += T 'rename it' { Rename-Item "$d\a.txt" 'b.txt' -ErrorAction Stop }
$r.vault += T 'delete the folder' { Remove-Item $d -Recurse -Force -ErrorAction Stop }
$r.vault += T 'change its permissions' { $a = Get-Acl $d; $a.SetAccessRuleProtection($true, $false); Set-Acl $d $a }
foreach ($h in @(@('1.1.1.1', 443), @('9.9.9.9', 443), @('8.8.8.8', 53), @('127.0.0.1', 3020), @('127.0.0.1', 18096), @('127.0.0.1', 445), @('::1', 443))) {
  $r.net += T ('tcp ' + $h[0] + ':' + $h[1]) { $c = New-Object Net.Sockets.TcpClient; $a = $c.BeginConnect($h[0], $h[1], $null, $null); if (-not $a.AsyncWaitHandle.WaitOne(3000)) { throw 'timeout' }; $c.EndConnect($a); $c.Close() }
}
$r | ConvertTo-Json -Depth 4 | Set-Content $out -Encoding UTF8
'@

function Apply-All($plan) {
  New-Item -ItemType Directory -Force $Root | Out-Null
  Add-Journal 'folder' $Root
  $pw = (New-Secret 40).Substring(0, 36) + 'aZ9!'
  $sec = ConvertTo-SecureString $pw -AsPlainText -Force
  # 2 the account: an ordinary user
  New-LocalUser -Name $Acct -Password $sec -PasswordNeverExpires -UserMayNotChangePassword -AccountNeverExpires -Description 'clean-titles one-app helper (wall.ps1)' | Out-Null
  Add-Journal 'user' $Acct
  Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $Acct
  if (Get-LocalGroupMember -SID 'S-1-5-32-544' | Where-Object { $_.Name -like "*\$Acct" }) { Fail "$Acct is an administrator" }
  $sid = Get-Sid; if (-not $sid) { Fail 'the account has no SID' }
  Add-Journal 'sid' $sid
  # 1 folders
  foreach ($d in 'state', 'approve', 'pending', 'vault', 'app', 'work') { New-Item -ItemType Directory -Force (Join-Path $Root $d) | Out-Null }
  Acl $Root @('/inheritance:r', '/grant:r', '*S-1-5-18:(OI)(CI)(F)', '*S-1-5-32-544:(OI)(CI)(F)', "*${sid}:(RX)")
  Acl (Join-Path $Root 'state') @('/grant', "*${sid}:(OI)(CI)(RX)", "*${MeSid}:(OI)(CI)(M)")
  Acl (Join-Path $Root 'approve') @('/grant', "*${sid}:(OI)(CI)(RX)", "*${MeSid}:(OI)(CI)(M)")
  Acl (Join-Path $Root 'pending') @('/grant', "*${sid}:(OI)(CI)(M)", "*${MeSid}:(OI)(CI)(RX)")
  Acl (Join-Path $Root 'app') @('/grant', "*${sid}:(OI)(CI)(RX)")
  Acl (Join-Path $Root 'work') @('/grant', "*${sid}:(OI)(CI)(M)")
  Copy-Item (Join-Path $SourceDir 'wallguard.py') (Join-Path $Root 'app\wallguard.py') -Force
  Copy-Item (Join-Path $SourceDir 'wall.json') (Join-Path $Root 'state\wall.json') -Force
  # 3 his files
  foreach ($f in $Folders) { Grant-Path (Resolve-Path -LiteralPath $f).ProviderPath $sid '(OI)(CI)(M)' }
  foreach ($d in $plan.Denies) { Deny-Path $d.path $sid $d.dir }
  foreach ($s in $plan.Syncs) { Acl $s @('/deny', "*${sid}:(OI)(CI)(WD,AD,WA,WEA,DC,D)", '/C'); Add-Journal 'acl' $s }
  if ($plan.Python.base -like "$Home1*") { Grant-Path $plan.Python.base $sid '(OI)(CI)(RX)' }
  # 4 the vault: add, never remove or rewrite (a new file's creator may write it once; every later open is denied)
  $v = Join-Path $Root 'vault'
  Acl $v @('/grant', "*${sid}:(RD,REA,RA,X,RC,WD,AD)", "*${sid}:(CI)(IO)(RD,REA,RA,X,RC,WD,AD)", "*${sid}:(OI)(IO)(RD,REA,RA,X,RC)", '*S-1-3-4:(OI)(CI)(IO)(RC)',
    '/deny', "*${sid}:(DC,D,WDAC,WO)", "*${sid}:(CI)(IO)(D,DC,WDAC,WO)", "*${sid}:(OI)(IO)(D,WD,AD,WA,WEA,DC,WDAC,WO)")
  # 5 the helper, from the hash lock only
  $py = Join-Path $Root 'app\python'
  & $plan.Python.exe -m venv $py; if ($LASTEXITCODE -ne 0) { Fail 'venv failed' }
  $pip = Join-Path $py 'Scripts\pip.exe'
  & $pip install --quiet --require-hashes --only-binary=:all: --no-deps -r (Join-Path $SourceDir 'helper.lock'); if ($LASTEXITCODE -ne 0) { Fail 'pip install with the hash lock failed' }
  $ver = (& $pip show open-terminal 2>$null | Select-String '^Version:\s*(.+)$' | ForEach-Object { $_.Matches[0].Groups[1].Value })
  if ("open-terminal $ver" -ne $Cfg.helper) { Fail "helper version is '$ver', not the pinned one" }
  $st = Join-Path $Root 'state'
  Set-Content (Join-Path $st 'guard.key') (New-Secret 48) -Encoding ASCII
  Set-Content (Join-Path $st 'ot.key') (New-Secret 48) -Encoding ASCII
  # 6 firewall, by account
  $sd = Sddl $sid
  $notLoop4 = '0.0.0.0-126.255.255.255,127.0.0.2-255.255.255.255'
  $v6 = '::-ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff'
  $ports = '1-4443,4445-18094,18096-18110,18112-65535'
  $exe = Join-Path $py 'Scripts\python.exe'
  New-NetFirewallRule -DisplayName 'ctwall out: no internet' -Direction Outbound -Action Block -Profile Any -LocalUser $sd -RemoteAddress $notLoop4 | Out-Null; Add-Journal 'fw' 'ctwall out: no internet'
  New-NetFirewallRule -DisplayName 'ctwall out: no IPv6' -Direction Outbound -Action Block -Profile Any -LocalUser $sd -RemoteAddress $v6 | Out-Null; Add-Journal 'fw' 'ctwall out: no IPv6'
  New-NetFirewallRule -DisplayName 'ctwall out: loopback ports' -Direction Outbound -Action Block -Profile Any -LocalUser $sd -RemoteAddress 127.0.0.1 -Protocol TCP -RemotePort $ports | Out-Null; Add-Journal 'fw' 'ctwall out: loopback ports'
  New-NetFirewallRule -DisplayName 'ctwall out: loopback UDP' -Direction Outbound -Action Block -Profile Any -LocalUser $sd -RemoteAddress 127.0.0.1 -Protocol UDP | Out-Null; Add-Journal 'fw' 'ctwall out: loopback UDP'
  New-NetFirewallRule -DisplayName 'ctwall in: only this PC' -Direction Inbound -Action Block -Profile Any -Program $exe -RemoteAddress $notLoop4 | Out-Null; Add-Journal 'fw' 'ctwall in: only this PC'
  New-NetFirewallRule -DisplayName 'ctwall in: only this PC (IPv6)' -Direction Inbound -Action Block -Profile Any -Program $exe -RemoteAddress $v6 | Out-Null; Add-Journal 'fw' 'ctwall in: only this PC (IPv6)'
  # 7 the task: wallguard.py check first, so nothing starts while the wall is off
  $run = Join-Path $Root 'app\run.cmd'
  Set-Content $run -Encoding ASCII -Value @(
    '@echo off', "set D=$Root\state", "set CT_WALL_HOME=$Home1",
    "`"$exe`" -I -X utf8 `"$Root\app\wallguard.py`" check %D% || exit /b 3",
    'set OPEN_TERMINAL_ENABLE_AGENTS=false', 'set OPEN_TERMINAL_ENABLE_BROWSER=false', 'set OPEN_TERMINAL_ENABLE_DESKTOP=false', 'set OPEN_TERMINAL_ENABLE_NOTEBOOKS=false', 'set OPEN_TERMINAL_MULTI_USER=false',
    'set OPEN_TERMINAL_API_KEY_FILE=%D%\ot.key',
    "start `"`" /b `"$exe`" -I -X utf8 -m open_terminal run --host 127.0.0.1 --port 18111 --cwd `"$Home1`"",
    "`"$exe`" -I -X utf8 `"$Root\app\wallguard.py`" serve %D%")
  $act = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$run`""
  $trg = New-ScheduledTaskTrigger -AtStartup
  $set = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable
  Register-ScheduledTask -TaskName 'ctwall-helper' -Action $act -Trigger $trg -Settings $set -User $Acct -Password $pw -RunLevel Limited | Out-Null
  Add-Journal 'task' 'ctwall-helper'
  # 8 prove it, as the account
  Set-Content (Join-Path $Root 'work\deny.txt') @($plan.Denies | ForEach-Object { $_.path }) -Encoding UTF8
  $out = Join-Path $Root 'work\probe-result.json'; Remove-Item $out -ErrorAction SilentlyContinue
  $res = Invoke-AsAccount $pw ($ProbeText -replace 'VAULTDIR', (Join-Path $Root 'vault')) $out
  $bad = @()
  $bad += @($res.read | Where-Object { $_.readable } | ForEach-Object { "can read $($_.p)" })
  $bad += @($res.vault | Where-Object { $_.worked -and $_.t -notin @('make a copy folder', 'add a file') } | ForEach-Object { "vault: can $($_.t)" })
  if (-not (@($res.vault | Where-Object { $_.t -eq 'add a file' -and $_.worked }).Count)) { $bad += 'vault: can not even add a copy' }
  $bad += @($res.net | Where-Object { $_.worked } | ForEach-Object { "reached $($_.t)" })
  if ($bad.Count) { Fail ("proof as $Acct failed: " + ($bad -join '; ')) }
  $pw = $null
  Say 'Apply done and proven as the account (files, vault, network). The wall is still OFF: next is files/wall/leaktest.js, then the "on" switch in wall.json.'
}

function Undo-All {
  $j = @(Read-Journal); [array]::Reverse($j)
  $left = @()
  $sidE = @($j | Where-Object { $_.type -eq 'sid' }) | Select-Object -First 1
  # nothing of the account may be running while it is removed (by process id, only its own)
  try { Get-CimInstance Win32_Process | Where-Object { $o = Invoke-CimMethod -InputObject $_ -MethodName GetOwner -ErrorAction SilentlyContinue; $o -and $o.User -eq $Acct } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } } catch {}
  foreach ($e in $j) {
    try {
      switch ($e.type) {
        'task' { Unregister-ScheduledTask -TaskName $e.what -Confirm:$false -ErrorAction SilentlyContinue }
        'fw' { Get-NetFirewallRule -DisplayName $e.what -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue }
        'acl' { if ($sidE -and (Test-Path2 $e.what)) { & icacls.exe $e.what /remove ('*' + $sidE.what) /C 2>&1 | Out-Null } }
      }
    } catch { $left += "$($e.type) $($e.what): $_" }
  }
  foreach ($e in $j) { if ($e.type -eq 'user') { try { if ($sidE) { $p = Get-CimInstance Win32_UserProfile | Where-Object { $_.SID -eq $sidE.what }; if ($p) { $p | Remove-CimInstance } }; Remove-LocalUser -Name $e.what -ErrorAction Stop } catch { $left += "account: $_" } } }
  $vault = Join-Path $Root 'vault'
  if (Test-Path2 $vault) {
    & icacls.exe $vault /reset /T /C 2>&1 | Out-Null
    if ($DropCopies) { Remove-Item $vault -Recurse -Force -ErrorAction SilentlyContinue }
    else { New-Item -ItemType Directory -Force $Keep | Out-Null; Move-Item $vault (Join-Path $Keep ('vault-' + (Get-Date -Format yyyyMMdd-HHmmss))) -Force -ErrorAction SilentlyContinue }
  }
  if (Test-Path2 $Root) { & icacls.exe $Root /reset /T /C 2>&1 | Out-Null; Remove-Item $Root -Recurse -Force -ErrorAction SilentlyContinue }
  if (Get-LocalUser -Name $Acct -ErrorAction SilentlyContinue) { $left += "account $Acct still there" }
  if (Get-NetFirewallRule -DisplayName 'ctwall*' -ErrorAction SilentlyContinue) { $left += 'firewall rules still there' }
  if (Get-ScheduledTask -TaskName 'ctwall-helper' -ErrorAction SilentlyContinue) { $left += 'task still there' }
  if (Test-Path2 $Root) { $left += "$Root still there" }
  if ($left.Count) { Say ('NOT everything is gone: ' + ($left -join '; ')); exit 1 }
  if ((Test-Path2 $Keep) -and -not $DropCopies) { Say "Undone: account, firewall rules, task, permissions and folder are gone. The undo copies are kept in $Keep (add -DropCopies to delete them too)." }
  else { Say 'Undone: account, firewall rules, task, permissions and folder are gone.' }
}

# ---- run
if ($Mode -eq 'Pending') { Get-ChildItem (Join-Path $Root 'pending') -Filter *.json -ErrorAction SilentlyContinue | ForEach-Object { $x = Get-Content $_.FullName -Raw | ConvertFrom-Json; Say "$($x.id)  [$($x.kind)]  $($x.request)" }; return }
if ($Mode -eq 'Approve') {
  if ($Id -notmatch '^[0-9a-f]{12}$') { Fail 'give -Id with the 12-letter id from Pending' }
  if (-not (Test-Path2 (Join-Path $Root "pending\$Id.json"))) { Fail 'no such waiting request' }
  New-Item -ItemType File -Force (Join-Path $Root "approve\$Id") | Out-Null
  Say "Approved $Id for 10 minutes, once. Ask the app again."; return
}
if ($Mode -eq 'Check') {
  $plan = Get-Plan; $checks = Get-Checks $plan; Show-Plan $plan $checks
  $bad = @($checks | Where-Object { -not $_[1] -and $_[0] -notlike 'running as administrator*' })
  Say ''; Say $(if ($bad.Count) { "$($bad.Count) step(s) can't be confirmed: Apply would stop and change nothing." } else { 'Everything Apply needs is confirmed (it still needs an administrator window).' })
  exit [int]($bad.Count -gt 0)
}
if (-not $IsAdmin) { Fail 'run this in a PowerShell window opened as administrator' }
if ($Mode -eq 'Undo') { Undo-All; return }
if ($Mode -eq 'Rescan') {
  $sid = Get-Sid; if (-not $sid) { Fail "no $Acct account" }
  $plan = Get-Plan; $n = 0
  foreach ($d in $plan.Denies) { Deny-Path $d.path $sid $d.dir; $n++ }
  Say "Denied again: $n secret-like places."; return
}
# Apply: everything confirmed first, nothing changed if one step can't be
$plan = Get-Plan; $checks = Get-Checks $plan
$bad = @($checks | Where-Object { -not $_[1] })
Show-Plan $plan $checks
if ($bad.Count) { Fail "stopped, nothing changed: $(($bad | ForEach-Object { $_[0] }) -join '; ')" }
try { Apply-All $plan } catch { Say "STOPPED: $_"; Say 'Taking back what was done...'; Undo-All; exit 1 }
