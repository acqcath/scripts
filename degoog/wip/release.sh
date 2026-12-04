#!/bin/sh
# One-command release after build + tests (QUICKSTART "Build, test, release"), with the F7 guard at both ends:
#   sh release.sh vNN "title" "PR body"
# Refuses a number main already used (before the push AND again right before the merge: another chat can merge the
# same number in between), pushes, opens the PR, merges it squash. Exit 3 = number taken: rebranch from origin/main.
set -e
v=$1; n=${v#v}
mainv() { git fetch -q --depth=1 origin main:refs/remotes/origin/main 2>/dev/null || git fetch -q --depth=1 origin main; git show origin/main:degoog/install.ps1 | sed -n 's|^// clean-titles v\([0-9]*\)$|\1|p' | head -1; }
chk() { m=$(mainv); [ "$n" -gt "$m" ] || { echo "release: $v already used (main is v$m): branch from origin/main as v$((m+1))"; exit 3; }; }
chk
git -c push.negotiate=true push -u origin HEAD:$v
pr=$(gh api repos/acqcath/scripts/pulls -f title="$2" -f head="$v" -f base=main -f body="$3" --jq .number)
echo "PR #$pr"
chk
gh api -X PUT repos/acqcath/scripts/pulls/$pr/merge -f merge_method=squash --jq .merged || { sleep 10; gh api -X PUT repos/acqcath/scripts/pulls/$pr/merge -f merge_method=squash --jq .merged; }
