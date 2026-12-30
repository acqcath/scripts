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
# 6. The first project is a folder of its own outside OneDrive/iCloud (never by moving Documents). The app makes
#    "Default Project" in the Documents known folder, which OneDrive syncs. An empty one there is removed; one with files stays.
$Proj = "$HOME\Projects"
New-Item -ItemType Directory -Force $Proj | Out-Null
$docs = [Environment]::GetFolderPath('MyDocuments')
$bad = Join-Path $docs 'Default Project'
if ($docs -match 'OneDrive|iCloud' -and (Test-Path -LiteralPath $bad)) {
  if (Get-ChildItem -LiteralPath $bad -Force | Select-Object -First 1) { "LEFT ALONE (has files): $bad" }
  else { Remove-Item -LiteralPath $bad -Force }
}
# Point the app's saved first project at Projects (only when the app is closed and has already started once).
$db = "$env:APPDATA\rune-opencode.stable\opencode.sqlite"
if ((Test-Path $db) -and -not (Get-Process -Name 'opencode-desktop' -ErrorAction SilentlyContinue) -and -not (Test-Path -LiteralPath $bad)) {
  Add-Type -Namespace W -Name S -MemberDefinition @'
[DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)] public static extern int sqlite3_open([MarshalAs(UnmanagedType.LPStr)] string f, out System.IntPtr h);
[DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)] public static extern int sqlite3_exec(System.IntPtr h, [MarshalAs(UnmanagedType.LPStr)] string q, System.IntPtr cb, System.IntPtr a, out System.IntPtr e);
[DllImport("winsqlite3.dll", CallingConvention = CallingConvention.Cdecl)] public static extern int sqlite3_close(System.IntPtr h);
'@
  # the app stores paths JSON-escaped (each \ doubled)
  $o = $bad.Replace('\', '\\').Replace("'", "''"); $n = $Proj.Replace('\', '\\').Replace("'", "''")
  $h = [IntPtr]::Zero; $e = [IntPtr]::Zero
  if ([W.S]::sqlite3_open($db, [ref]$h) -eq 0) {
    [void][W.S]::sqlite3_exec($h, "UPDATE state SET value = replace(value, '$o', '$n') WHERE value LIKE '%Default Project%'", [IntPtr]::Zero, [IntPtr]::Zero, [ref]$e)
    [void][W.S]::sqlite3_close($h)
  }
}
# 7. Python for OpenCode only (apps started from Start find none, so the agent used WSL's): its own rules file names the
#    Python we already have; the user PATH is not touched.
$py = "$env:LOCALAPPDATA\clean-titles\tools\python\python\python.exe"
if (Test-Path $py) {
  [IO.File]::WriteAllText("$HOME\.config\opencode\AGENTS.md", "# Python on this PC`n`nThe shell has no python on PATH. Use this one, not WSL's python3:`n`n    $py`n")
}
"OpenCode $Version ready: Start > OpenCode"
