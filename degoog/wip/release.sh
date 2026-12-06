#!/bin/sh
# One-command release after build + tests (QUICKSTART "Build, test, release"), with the F7 guard at both ends:
#   sh release.sh vNN "title" "PR body"
# Refuses a number main already used (before the push AND again right before the merge: another chat can merge the
# same number in between), pushes, opens the PR, merges it squash. Exit 3 = number taken: rebranch from origin/main.
set -e
v=$1; n=${v#v}
# v184: the repo guard runs here too, not only as a Claude Code hook: hooks don't load in claude.ai chats (probed
# 2026-12-04: a guarded command ran unblocked), so the gate line and one-release-per-session were never enforced there
printf '{"tool_input":{"command":"sh release.sh %s"}}' "$v" | python3 "$(git rev-parse --show-toplevel)/degoog/wip/hooks/guard.py" || exit 2
mainv() { git fetch -q --depth=1 origin main:refs/remotes/origin/main 2>/dev/null || git fetch -q --depth=1 origin main; git show origin/main:degoog/install.ps1 | sed -n 's|^// clean-titles v\([0-9]*\)$|\1|p' | head -1; }
chk() { m=$(mainv); [ "$n" -gt "$m" ] || { echo "release: $v already used (main is v$m): branch from origin/main as v$((m+1))"; exit 3; }; }
chk
git -c push.negotiate=true push -u origin HEAD:$v
pr=$(gh api repos/acqcath/scripts/pulls -f title="$2" -f head="$v" -f base=main -f body="$3" --jq .number)
echo "PR #$pr"
chk
gh api -X PUT repos/acqcath/scripts/pulls/$pr/merge -f merge_method=squash --jq .merged || { sleep 10; gh api -X PUT repos/acqcath/scripts/pulls/$pr/merge -f merge_method=squash --jq .merged; }
# Rule 000: this session's one release is done; hand off now (the guard blocks a second one). Time read here, never typed.
echo "HAND OFF NOW: open work into degoog/wip/NEXT.md, then create_trigger one-shot run_once_at=$(date -u -d '+2 min' +%Y-%m-%dT%H:%M:%SZ) initiation=human_request notifications={push:true}, prompt = the self-contained task list (CLAUDE.md). Refused or needs approval: one notification, last line \"**You:** reply go in this chat to start the next degoog chat\" (CLAUDE.md)."
