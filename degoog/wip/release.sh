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
# Lanes -> control chat (CONTROL.md, 2026-12-07): the release PR must carry this lane's Lane log line in NEXT.md
grep -q "^- .* done $v\b" "$(git rev-parse --show-toplevel)/degoog/wip/NEXT.md" || { echo "release: add your Lane log line to degoog/wip/NEXT.md first (\"- <UTC> task N: done $v ; next: <startable tasks or none>\", format in CONTROL.md), commit, rerun"; exit 5; }
# Parallel lanes (NEXT.md, 2026-12-06): another chat may have merged since this branch was cut. Rebase onto main;
# conflicts only in generated files are settled by rebuilding them, any other conflict stops the release (exit 4).
git fetch -q --depth=50 origin main:refs/remotes/origin/main 2>/dev/null || git fetch -q --depth=50 origin main
if ! git merge-base --is-ancestor origin/main HEAD; then
  top=$(git rev-parse --show-toplevel)
  GEN=" degoog/wip/MAP.md degoog/wip/files/index.js degoog/wip/files/ct-page.js degoog/install.ps1 "
  if ! git rebase -q origin/main >/dev/null 2>&1; then
    while :; do
      u=$(git diff --name-only --diff-filter=U)
      [ -n "$u" ] || { echo "release: rebase stuck without conflicts"; git rebase --abort; exit 4; }
      for f in $u; do case "$GEN" in *" $f "*) git checkout -q --ours -- "$f"; git add -- "$f";; *) echo "release: conflict in $f (not generated): rebase by hand"; git rebase --abort; exit 4;; esac; done
      GIT_EDITOR=true git rebase --continue >/dev/null 2>&1 && break
    done
  fi
  (cd "$top/degoog/wip" && CT_VERSION=$v python3 build.py >/dev/null && bun test >/dev/null 2>&1 && python3 patch_installer.py "$v" >/dev/null) || { echo "release: rebuild or tests failed after rebasing onto main"; exit 4; }
  git add -A -- "$top/degoog" && { git diff --cached --quiet || git commit -q -m "$v: rebuilt on main"; }
  echo "release: rebased onto main (another chat merged meanwhile) and rebuilt"
fi
git -c push.negotiate=true push -u origin HEAD:$v
pr=$(gh api repos/acqcath/scripts/pulls -f title="$2" -f head="$v" -f base=main -f body="$3" --jq .number)
echo "PR #$pr"
chk
gh api -X PUT repos/acqcath/scripts/pulls/$pr/merge -f merge_method=squash --jq .merged || { sleep 10; gh api -X PUT repos/acqcath/scripts/pulls/$pr/merge -f merge_method=squash --jq .merged; }
# Rule 000: this session's one release is done; hand off now (the guard blocks a second one). Time read here, never typed.
echo "HANDED OFF: the Lane log line in NEXT.md tells the degoog control chat (CONTROL.md). Do NOT call create_trigger. Startable tasks on that line: the PC job starts them itself on its wake (v200 Start-Lanes), so no notification. Nobody reads this chat: final reply = one word (CLAUDE.md Unread chats)."
