# Task 317.9: the OpenCode desktop app on the PC, for this Windows user only (no admin).
# Pinned release, checksum checked; config, off-switches and clean-up below. Safe to run again.
$ErrorActionPreference = 'Stop'
$Version = '2.7.0'
$Url = "https://github.com/anomalyco/opencode/releases/download/v$Version/opencode-desktop-win-x64.exe"
$Sha256 = 'ba880e36b44b92181ad9f9fcc6a0d6e0899c2f28fe4d5dcaad211f692cee22a6'
$App = "$env:LOCALAPPDATA\Programs\ai.opencode.desktop"
$Key = "$env:LOCALAPPDATA\clean-titles\basalt\key.txt" -replace '\\', '/'

# 1. Off-switches, before the app ever starts: no self-update, no model list from opencode.ai, no free hosted models.
foreach ($n in 'OPENCODE_DISABLE_AUTOUPDATE', 'OPENCODE_DISABLE_MODELS_FETCH', 'OPENCODE_DISABLE_FREE_MODELS') {
  [Environment]::SetEnvironmentVariable($n, '1', 'User'); Set-Item "env:$n" '1'
}

# 2. The Basalt config where the app's own server reads it; the key stays in Basalt's file (never copied or printed).
$cfg = Get-Content -Raw "$PSScriptRoot\opencode.json"
$cfg = $cfg.Replace('{file:~/.config/opencode/basalt.key}', "{file:$Key}")
New-Item -ItemType Directory -Force "$HOME\.config\opencode" | Out-Null
[IO.File]::WriteAllText("$HOME\.config\opencode\opencode.json", $cfg)

# 3. Install the pinned app unless that version is already there (Alex clicks Install once).
$have = if (Test-Path "$App\opencode-cli.version") { (Get-Content "$App\opencode-cli.version" -Raw).Trim() } else { '' }
if ($have -ne $Version) {
  $dl = Join-Path $env:TEMP ("oc-desktop-" + [guid]::NewGuid().ToString('n'))
  New-Item -ItemType Directory $dl | Out-Null
  $exe = "$dl\opencode-desktop-win-x64.exe"
  Invoke-WebRequest -UseBasicParsing $Url -OutFile $exe
  if ((Get-FileHash -Algorithm SHA256 $exe).Hash -ne $Sha256) { Remove-Item -Recurse $dl; throw "checksum mismatch: $Url" }
  Start-Process $exe -Wait
  Remove-Item -Recurse $dl
}

# 4. One Start entry named OpenCode; nothing on the desktop, nothing at sign-in.
Remove-Item -ErrorAction SilentlyContinue "$([Environment]::GetFolderPath('Desktop'))\OpenCode.lnk"
foreach ($r in 'OpenCode', 'opencode', 'ai.opencode.desktop') {
  Remove-ItemProperty -ErrorAction SilentlyContinue 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' $r
}

# 5. Only one way to open it: the terminal version from task 317 goes.
$old = "$env:LOCALAPPDATA\clean-titles\opencode"
foreach ($p in 'code.cmd', 'opencode.json', 'v2.7.0', 'dl') { Remove-Item -Recurse -Force -ErrorAction SilentlyContinue "$old\$p" }
"OpenCode $Version ready: Start > OpenCode"
