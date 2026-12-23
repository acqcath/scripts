#!/bin/sh
# One-command start for the degoog control chat (CONTROL.md, task 97): everything it needs, capped. See ctl.py.
#   sh degoog/wip/ctl.sh [--peek]   (--peek: don't move the "last control reply" mark)
# marks this clone as the dg chat, which may release more than once (hooks/guard.py)
gd=$(git -C "$(dirname "$0")" rev-parse --absolute-git-dir 2>/dev/null) && : > "$gd/dg-chat"
exec python3 "$(dirname "$0")/ctl.py" "$@"
