#!/bin/sh
# task 138 (Dec 11-19: autoupdate-job.ps1 failed to parse on the PC for 8 days, line 264 missing ')', and nothing showed
# it): every .ps1 that ships is parsed by PowerShell's own parser before release (check.sh, the workflow). No pwsh here = fetch the
# official tarball once into the cache (github.com release, ~70 MB, ~5 s). Fails loud: a check that can't run refuses.
#   sh pscheck.sh [file.ps1 ...]   (default: every tracked .ps1 under degoog/)
top=$(git rev-parse --show-toplevel) || exit 2
PSV=7.4.6
c=${XDG_CACHE_HOME:-$HOME/.cache}/degoog-pwsh-$PSV
ps=$(command -v pwsh 2>/dev/null)
if [ -z "$ps" ]; then
  ps=$c/pwsh
  if [ ! -x "$ps" ]; then
    a=x64; [ "$(uname -m)" = aarch64 ] && a=arm64
    mkdir -p "$c" && curl -fsSL --retry 3 "https://github.com/PowerShell/PowerShell/releases/download/v$PSV/powershell-$PSV-linux-$a.tar.gz" | tar xz -C "$c" && chmod +x "$ps" \
      || { echo "pscheck: no pwsh and the download failed: the .ps1 files can't be parse-checked"; rm -rf "$c"; exit 2; }
  fi
fi
[ $# -gt 0 ] || set -- $(git -C "$top" ls-files 'degoog/*.ps1' 'degoog/**/*.ps1' | sort -u | sed "s|^|$top/|")
[ $# -gt 0 ] || { echo "pscheck: no .ps1 files found"; exit 2; }
CT_PS_FILES=$(printf '%s\n' "$@") "$ps" -NoProfile -NonInteractive -Command '
  $bad = 0
  foreach ($f in ($env:CT_PS_FILES -split "`n" | Where-Object { $_ })) {
    $t = $null; $e = $null
    [void][System.Management.Automation.Language.Parser]::ParseFile($f, [ref]$t, [ref]$e)
    foreach ($x in @($e)) { $bad++; Write-Output ("pscheck: {0}:{1}: {2}" -f $f, $x.Extent.StartLineNumber, $x.Message) }
  }
  if ($bad) { exit 1 }' || { echo "pscheck: PowerShell parse errors above: fix them (the PC job dies silently on these)"; exit 1; }
echo "pscheck: $# .ps1 file(s) parse"
