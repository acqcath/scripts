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
# task 61 (control 2026-12-10: v241, v249, v254, v256 merged with only NEXT.md; the code sat uncommitted, then in
# follow-up PRs): release.sh commits the lane's work itself, then refuses anything left uncommitted
top=$(git rev-parse --show-toplevel)
# task 121: stamp this chat as shipped (one file per chat id, no merge conflicts); the PC job never sends reports to a shipped chat
sid=${CLAUDE_CODE_REMOTE_SESSION_ID:-$CLAUDE_CODE_SESSION_ID}; sid=${sid#session_}; sid=${sid#cse_}
[ -z "$sid" ] || { mkdir -p "$top/degoog/shipped" && : > "$top/degoog/shipped/$sid"; ls -t "$top/degoog/shipped" | tail -n +61 | while read -r o; do rm -f "$top/degoog/shipped/$o"; done; }
git add -A -- "$top/degoog" && { git diff --cached --quiet || git commit -q -m "$v: the lane's work (release.sh commits it)"; }
# task 155: the lane's stage for its done-by time; a release that stops goes back to "work"
stg() { (cd "$top/degoog/wip" && sh lane.sh stage "$1") >/dev/null 2>&1 || true; }
stg release; trap 'rc=$?; [ $rc = 0 ] || stg work' EXIT
dirty() { d=$(git status --porcelain | head -20); [ -z "$d" ] || { echo "release: uncommitted changes outside degoog/ (commit them into this release or drop them, rerun):"; echo "$d"; exit 11; }; }
dirty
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
# task 136 (Alex 2026-12-18: tasks 126 and 134 kept ending "cloud cannot measure/reach" and stayed under Start now): a Lane log line
# that says blocked-no-PC needs its task still open with [wait: ..] or [needs: pc] on its first line (`sh lane.sh needpc <signal>|run`)
ll=$(grep -m1 "^- .* done $v\b" "$(git rev-parse --show-toplevel)/degoog/wip/NEXT.md")
if printf '%s' "$ll" | grep -qiE 'blocked[- ]no[- ]?pc|no[- ]pc'; then
  tn=$(printf '%s' "$ll" | sed -n 's/.* task \([0-9][0-9]*\):.*/\1/p')
  awk -v n="$tn" '/^## /{on=/^## Open/; next} on && index($0, n". ")==1 {f=1; if ($0 ~ /\[wait:|\[needs: *pc/) ok=1} END{exit (f && !ok)}' "$(git rev-parse --show-toplevel)/degoog/wip/NEXT.md" || { echo "release: the Lane log line says blocked-no-PC but task $tn has no [wait: <signal>; when: ..] or [needs: pc] on its first line: run 'sh lane.sh needpc <signal>' (or 'needpc run'), commit, rerun"; exit 9; }
fi
# waits until the lane covered the new text or split it into a new task its Lane log next: names (lane.sh check/ack)
(cd "$(git rev-parse --show-toplevel)/degoog/wip" && sh test/lane_check.sh >/dev/null 2>&1 && sh test/release_check.sh >/dev/null 2>&1 && python3 test/lanecost_check.py >/dev/null 2>&1 && python3 test/ctl_check.py >/dev/null 2>&1) || { echo "release: test/lane_check.sh, test/release_check.sh, test/lanecost_check.py or test/ctl_check.py fails: fix that first"; exit 6; }
# task 130 (Alex 2026-12-11: "prioritize preventing bugs now"): ONE pre-release check on the normal path: rebuild, every test,
# the ctl/release/lane checks, docs-vs-code drift + dead routes, headless renders at 390 and 1280. It fails loud on any skip
# and on a missing browser. About 3-4 min. Generated files it rebuilds are committed (the release ships what was checked).
# task 138 (Dec 11-19: autoupdate-job.ps1 failed to parse on the PC, the job silently dead for 8 days): every .ps1 that
# ships goes through PowerShell's own parser first (pscheck.sh fetches pwsh once if missing); a parse error refuses
(cd "$top/degoog/wip" && sh pscheck.sh) || { echo "release: a .ps1 does not parse (or could not be checked): fix it, rerun (exit 13)"; exit 13; }
(cd "$top/degoog/wip" && sh check.sh "$v") || { echo "release: check.sh failed (output above): fix what it names, rerun. Never release around it (exit 12)"; exit 12; }
git add -A -- "$top/degoog" && { git diff --cached --quiet || git commit -q -m "$v: rebuilt by check.sh"; }
(cd "$(git rev-parse --show-toplevel)/degoog/wip" && sh lane.sh check "$v") || { echo "release: refused (exit 6): task changed on main since the claim; do what lane.sh printed above, commit, rerun"; exit 6; }
# Parallel lanes (NEXT.md, 2026-12-06): another chat may have merged since this branch was cut. Rebase onto main;
# conflicts only in generated files are settled by rebuilding them, any other conflict stops the release (exit 4).
git fetch -q --depth=50 origin main:refs/remotes/origin/main 2>/dev/null || git fetch -q --depth=50 origin main
if ! git merge-base --is-ancestor origin/main HEAD; then
  GEN=" $(tr '\n' ' ' < "$top/degoog/wip/gen.list") "   # audit M1: the one generated-files list (build.py checks it)
  if ! git rebase -q origin/main >/dev/null 2>&1; then
    while :; do
      u=$(git diff --name-only --diff-filter=U)
      [ -n "$u" ] || { echo "release: rebase stuck without conflicts"; git rebase --abort; exit 4; }
      for f in $u; do [ "$f" = degoog/STATUS.md ] && { git rm -q -- ":(top)$f"; continue; }  # task 143: STATUS.md lives on branch degoog-status, never main
        case "$GEN" in *" $f "*) git checkout -q --ours -- ":(top)$f"; git add -- ":(top)$f";; *) echo "release: conflict in $f (not generated): rebase by hand"; git rebase --abort; exit 4;; esac; done
      GIT_EDITOR=true git rebase --continue >/dev/null 2>&1 && break
    done
  fi
  t0=$(date +%s)
  (cd "$top/degoog/wip" && CT_VERSION=$v python3 build.py >/dev/null && bun test >/dev/null 2>&1 && python3 patch_installer.py "$v" >/dev/null) || { echo "release: rebuild or tests failed after rebasing onto main"; exit 4; }
  git add -A -- "$top/degoog" && { git diff --cached --quiet || git commit -q -m "$v: rebuilt on main"; }
  stg "other-release $(( $(date +%s) - t0 ))"   # task 155: kept out of the averages
  echo "release: rebased onto main (another chat merged meanwhile) and rebuilt"
fi
# v208 (NEXT task 15): a lane taken over by another chat (it went 30+ min without a sign of life) must not release
(cd "$(git rev-parse --show-toplevel)/degoog/wip" && sh lane.sh beat) || { echo "release: lane.sh says this chat lost its task: stop, release nothing"; exit 9; }
# NEXT task 22: what this lane cost goes into its Lane log line (feed job.lanes "lane cost:"); never stops a release
(cd "$(git rev-parse --show-toplevel)/degoog/wip" && python3 lanecost.py --stamp "$v" && { git diff --quiet -- NEXT.md || git commit -q -m "$v: lane cost" -- NEXT.md; }) || true
# task 155: this run's row in times.jsonl (its last 60 only); written after the rebase, seconds before the push + merge
(cd "$top/degoog/wip" && python3 est.py finish "$v" && { git diff --quiet -- times.jsonl || git commit -q -m "$v: task time" -- times.jsonl; }) || echo "release: this run's time was not recorded (est.py, above)"
# task 61: the PR must carry code. Files whose diff vs main is more than notes (*.md) or version numbers; none =
# the lane's work isn't on this branch (left on a claude/* branch, stashed, or never written): refuse
codefiles() { for f in $(git diff --name-only "$1" HEAD); do case "$f" in *.md|degoog/wip/times.jsonl) continue;; esac
  if git diff --numstat "$1" HEAD -- ":(top)$f" | grep -q '^-'; then echo "$f"; continue; fi   # binary
  d=$(git diff -U0 "$1" HEAD -- ":(top)$f" | grep '^[-+]' | grep -v '^+++ \|^--- ' | sed -E 's/v[0-9]+/vN/g')
  # code = a changed line that isn't the same line with only its version number changed
  [ "$(printf '%s\n' "$d" | sed -n 's/^-//p' | sort)" = "$(printf '%s\n' "$d" | sed -n 's/^+//p' | sort)" ] || echo "$f"; done; return 0; }
dirty
cf=$(codefiles origin/main); all=$(git diff --name-only origin/main HEAD)
[ -n "$cf" ] || { echo "release: this branch has no code vs main (only: $(echo $all)). Your work is not on HEAD: look in 'git stash list', 'git log --all --oneline -5', your claude/* branch or lane-tN; bring it here, rerun. A notes-only change goes through 'sh lane.sh note \"title\"', not a release."; exit 8; }
# task 69 same-page check: check.sh render-same (above) runs it and fails on a missing browser (audit M4: this second copy
# here silently skipped without playwright, the normal lane case)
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
git -c push.negotiate=true push $force -u origin HEAD:refs/heads/$v
pr=$(gh api repos/acqcath/scripts/pulls -f title="$2" -f head="$v" -f base=main -f body="$3" --jq .number)
echo "PR #$pr"
[ -n "$pr" ] || { echo "release: opening the PR failed"; exit 12; }
# task 61: what GitHub got must hold the code found above (a push of the wrong HEAD is caught here, before the merge)
pf=$(gh api "repos/acqcath/scripts/pulls/$pr/files?per_page=100" --jq '.[].filename')
hit=; for f in $cf; do printf '%s\n' "$pf" | grep -qxF "$f" && hit=1; done
[ -n "$hit" ] || { gh api -X PATCH "repos/acqcath/scripts/pulls/$pr" -f state=closed >/dev/null; echo "release: PR #$pr holds none of this release's code ($(echo $cf)); closed it. Push HEAD as $v again: rerun"; exit 8; }
chk
mr=$(gh api -X PUT repos/acqcath/scripts/pulls/$pr/merge -f merge_method=squash --jq '"\(.merged) \(.sha)"' 2>/dev/null) || { sleep 10; mr=$(gh api -X PUT repos/acqcath/scripts/pulls/$pr/merge -f merge_method=squash --jq '"\(.merged) \(.sha)"' 2>/dev/null); }
echo "merged: $mr"
case "$mr" in "true "?*) ;; *) echo "release: PR #$pr did NOT merge (\"$mr\"): nothing shipped; fix why (conflict? rebase onto main), rerun"; exit 12;; esac
# task 61: main's merge commit must hold every code file of this release as built here
ms=${mr#true }; git fetch -q --depth=1 origin "$ms" 2>/dev/null || git fetch -q --depth=1 origin main
# (a file another merge also changed meanwhile only has to differ from the main this branch was built on)
bs=$(git rev-parse origin/main); miss=
for f in $cf; do m=$(git rev-parse -q --verify "$ms:$f"); [ "$m" = "$(git rev-parse -q --verify "HEAD:$f")" ] || { [ "$m" != "$(git rev-parse -q --verify "$bs:$f")" ] && [ -n "$m$(git rev-parse -q --verify "HEAD:$f")" ]; } || miss="$miss $f"; done
[ -z "$miss" ] || { echo "release: MERGED as $ms but main lacks this release's version of:$miss. Re-land those files with the next release (sh lane.sh add the fix)"; exit 10; }
(cd "$(git rev-parse --show-toplevel)/degoog/wip" && sh lane.sh done "$v") || true
# Rule 000: this session's one release is done; hand off now (the guard blocks a second one). Time read here, never typed.
echo "HANDED OFF: the Lane log line in NEXT.md tells the degoog control chat (CONTROL.md). Do NOT call create_trigger. Startable tasks on that line: the PC job starts them itself on its wake (v200 Start-Lanes), so no notification. Nobody reads this chat: final reply = one word (CLAUDE.md Unread chats)."
