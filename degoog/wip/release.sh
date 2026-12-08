#!/bin/sh
# One-command release after build + tests (QUICKSTART "Build, test, release"), with the F7 guard at both ends:
#   sh release.sh vNN "title" "PR body"
# Refuses a number main already used (before the push AND again right before the merge: another chat can merge the
# same number in between), pushes, opens the PR, merges it squash. Exit 3 = number taken: rebranch from origin/main.
set -e
v=$1; n=${v#v}
# task 28: the GitHub-triggered scheduled task fires on head branches matching (v|next-t)[0-9].* ; the branch is $v
printf '%s' "$v" | grep -qE '^v[0-9]+$' || { echo "release: the version must be vNNN (it names the branch that starts the next tasks)"; exit 1; }
# task 28: every waiting task says what ends its wait in a form the server checks (or "when: manual"), on its first line
bad=$(awk '/^## /{on=/^## Open/; next} on && /^[0-9]+\. / && /\[wait:/ && !/\[wait:[^]]*when:[^]]*\]/ {print $1}' "$(git rev-parse --show-toplevel)/degoog/wip/NEXT.md" | tr '\n' ' ')
[ -z "$bad" ] || { echo "release: task(s) $bad wait without 'when:' (format: [wait: text; when: a.b>=30 or c.d=text | manual], QUICKSTART \"Task starting\")"; exit 7; }
# v184: the repo guard runs here too, not only as a Claude Code hook: hooks don't load in claude.ai chats (probed
# 2026-12-04: a guarded command ran unblocked), so the gate line and one-release-per-session were never enforced there
printf '{"tool_input":{"command":"sh release.sh %s"}}' "$v" | python3 "$(git rev-parse --show-toplevel)/degoog/wip/hooks/guard.py" || exit 2
mainv() { git fetch -q --depth=1 origin main:refs/remotes/origin/main 2>/dev/null || git fetch -q --depth=1 origin main; git show origin/main:degoog/install.ps1 | sed -n 's|^// clean-titles v\([0-9]*\)$|\1|p' | head -1; }
chk() { m=$(mainv); [ "$n" -gt "$m" ] || { echo "release: $v already used (main is v$m): branch from origin/main as v$((m+1))"; exit 3; }; }
chk
# Lanes -> control chat (CONTROL.md, 2026-12-07): the release PR must carry this lane's Lane log line in NEXT.md
grep -q "^- .* done $v\b" "$(git rev-parse --show-toplevel)/degoog/wip/NEXT.md" || { echo "release: add your Lane log line to degoog/wip/NEXT.md first (\"- <UTC> task N: done $v ; next: <startable tasks or none>\", format in CONTROL.md), commit, rerun"; exit 5; }
# v215 (NEXT task 23, Alex: "i dont want my things to go unsolved"): Alex may edit a task while its lane runs; the release
# waits until the lane covered the new text or split it into a new task its Lane log next: names (lane.sh check/ack)
(cd "$(git rev-parse --show-toplevel)/degoog/wip" && sh test/lane_check.sh >/dev/null 2>&1 && python3 test/lanecost_check.py >/dev/null 2>&1) || { echo "release: test/lane_check.sh or test/lanecost_check.py fails: fix that first"; exit 6; }
(cd "$(git rev-parse --show-toplevel)/degoog/wip" && sh lane.sh check "$v") || { echo "release: refused (exit 6): task changed on main since the claim; do what lane.sh printed above, commit, rerun"; exit 6; }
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
# Design before building (Alex, 2026-12-07): a release that changes how degoog looks needs "- approved task N: ..." in
# DESIGN.md ALREADY ON MAIN (written after Alex approved it, never by this release); "small fix"/"report fix" lines pass (no real choice: "When to design first").
top=$(git rev-parse --show-toplevel)
if ! git diff --quiet origin/main HEAD -- "$top/degoog/wip/files/page" "$top/degoog/wip/files/custom.css" "$top/degoog/wip/files/setcss.js"; then
  ll=$(grep -m1 "^- .* done $v\b" "$top/degoog/wip/NEXT.md"); t=$(printf '%s' "$ll" | sed -n 's/.*task \([0-9][0-9]*\).*/\1/p')
  case "$ll" in *"report fix"*|*"small fix"*) ;; *) git show origin/main:degoog/wip/DESIGN.md 2>/dev/null | grep -q "^- approved task ${t:-none}:" || { echo "release: refused (exit 8): this changes how degoog looks and Alex has not approved a design for task ${t:-?} (DESIGN.md \"Approved\" on main). Release nothing; put the proposal in DESIGN.md."; exit 8; };; esac
fi
# v208 (NEXT task 15): a lane taken over by another chat (it went 30+ min without a sign of life) must not release
(cd "$(git rev-parse --show-toplevel)/degoog/wip" && sh lane.sh beat) || { echo "release: lane.sh says this chat lost its task: stop, release nothing"; exit 9; }
# NEXT task 22: what this lane cost goes into its Lane log line (feed job.lanes "lane cost:"); never stops a release
(cd "$(git rev-parse --show-toplevel)/degoog/wip" && python3 lanecost.py --stamp "$v" && { git diff --quiet -- NEXT.md || git commit -q -m "$v: lane cost" -- NEXT.md; }) || true
# v208: a branch with this number already on GitHub = another chat's release in flight (pushed or PR touched < 30 min
# ago: take the next number) or a dead lane's leftover (its PR closed, the branch replaced): never blocks this release
force=
if git ls-remote --exit-code origin "refs/heads/$v" >/dev/null 2>&1; then
  ago() { t=$(date -u -d "$1" +%s 2>/dev/null) || { echo 999; return; }; echo $(( ($(date -u +%s) - t) / 60 )); }
  bd=$(gh api "repos/acqcath/scripts/branches/$v" --jq .commit.commit.committer.date 2>/dev/null); pd=$(gh api "repos/acqcath/scripts/pulls?state=open&head=acqcath:$v" --jq '.[0].updated_at // empty' 2>/dev/null)
  if [ "$(ago "${bd:-x}")" -lt 30 ] || { [ -n "$pd" ] && [ "$(ago "$pd")" -lt 30 ]; }; then echo "release: $v is another chat's release in flight: rebranch from origin/main as v$((n+1))"; exit 3; fi
  for p in $(gh api "repos/acqcath/scripts/pulls?state=open&head=acqcath:$v" --jq '.[].number' 2>/dev/null); do gh api -X PATCH "repos/acqcath/scripts/pulls/$p" -f state=closed >/dev/null && echo "release: closed dead lane's PR #$p ($v)"; done
  force=-f
fi
git -c push.negotiate=true push $force -u origin HEAD:$v
pr=$(gh api repos/acqcath/scripts/pulls -f title="$2" -f head="$v" -f base=main -f body="$3" --jq .number)
echo "PR #$pr"
chk
gh api -X PUT repos/acqcath/scripts/pulls/$pr/merge -f merge_method=squash --jq .merged || { sleep 10; gh api -X PUT repos/acqcath/scripts/pulls/$pr/merge -f merge_method=squash --jq .merged; }
(cd "$(git rev-parse --show-toplevel)/degoog/wip" && sh lane.sh done "$v") || true
# Rule 000: this session's one release is done; hand off now (the guard blocks a second one). Time read here, never typed.
echo "HANDED OFF: the Lane log line in NEXT.md tells the degoog control chat (CONTROL.md). Do NOT call create_trigger. Startable tasks on that line: the PC job starts them itself on its wake (v200 Start-Lanes), so no notification. Nobody reads this chat: final reply = one word (CLAUDE.md Unread chats)."
