#!/bin/sh
# One-command start for the degoog control chat (CONTROL.md, task 97): everything it needs, capped. See ctl.py.
#   sh degoog/wip/ctl.sh [--peek]   (--peek: don't move the "last control reply" mark)
exec python3 "$(dirname "$0")/ctl.py" "$@"
