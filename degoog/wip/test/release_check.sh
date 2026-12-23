#!/bin/sh
# task 61 (control 2026-12-10: v241/v249/v254/v256 merged with only NEXT.md, the code sat uncommitted): release.sh must
# ship a lane's uncommitted edit, refuse a notes-only release, refuse a dirty tree; lane.sh add must take distinct free
# numbers; lane.sh note must refuse code; the guard must refuse a duplicate task number and any direct merge.
# Offline: a throwaway repo, a local bare "origin" and a fake `gh` that merges PRs into it. No GitHub, no build.
#   sh test/release_check.sh   (from degoog/wip) -> "release_check: ok", exit 0; a failure prints why, exit 1
set -u
wip=$(cd "$(dirname "$0")/.." && pwd)
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
fail() { echo "release_check: FAIL: $*"; [ -f "$t/out" ] && sed "s/^/  | /" "$t/out" | tail -15; exit 1; }
export CLAUDE_CODE_SESSION_ID="release-check-$$" GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t
O="$t/origin.git"; export FAKE_ORIGIN="$O" FAKE_DIR="$t/gh"
git init -q --bare "$O"; mkdir -p "$t/bin" "$t/gh"
# fake gh: just the calls release.sh and lane.sh make
cat > "$t/bin/gh" <<'E'
#!/bin/sh
O=$FAKE_ORIGIN; D=$FAKE_DIR; m=; url=; head=
while [ $# -gt 0 ]; do case "$1" in api) ;; -X) m=$2; shift;; -f) [ -n "$m" ] || m=POST; case "$2" in head=*) head=${2#head=};; esac; shift;; --jq) shift;; *) url=$1;; esac; shift; done
case "${m:-GET} $url" in
"POST repos/acqcath/scripts/pulls") n=$(( $(cat "$D/n" 2>/dev/null || echo 0) + 1 )); echo $n > "$D/n"; echo "$head" > "$D/pr$n"; echo $n;;
*"/files?"*) n=$(echo "$url" | sed 's|.*/pulls/\([0-9]*\)/files.*|\1|'); b=$(cat "$D/pr$n")
  git --git-dir="$O" diff --name-only main..."$b";;
"PUT "*/merge) n=$(echo "$url" | sed 's|.*/pulls/\([0-9]*\)/merge|\1|'); b=$(cat "$D/pr$n"); w="$D/m$n"
  git clone -q -b main "$O" "$w" 2>/dev/null && cd "$w" && git merge -q --squash "origin/$b" >/dev/null 2>&1 && git commit -q -m "pr $n" && git push -q origin main 2>/dev/null || { echo "merge conflict" >&2; exit 1; }
  echo "true $(git rev-parse HEAD)";;
"PATCH "*) ;;
"DELETE "*/git/refs/heads/*) git --git-dir="$O" update-ref -d "refs/heads/${url##*/heads/}";;
*) exit 1;;
esac
E
chmod +x "$t/bin/gh"; export PATH="$t/bin:$PATH"
git init -q -b main "$t/w"; cd "$t/w"
mkdir -p degoog/wip/hooks degoog/wip/test degoog/wip/files
cp "$wip/release.sh" "$wip/lane.sh" degoog/wip/; cp "$wip/hooks/guard.py" degoog/wip/hooks/
printf '#!/bin/sh\nexit 0\n' > degoog/wip/test/lane_check.sh; cp degoog/wip/test/lane_check.sh degoog/wip/test/release_check.sh; printf 'import sys\n' > degoog/wip/test/lanecost_check.py; printf 'import sys\n' > degoog/wip/lanecost.py; printf 'import sys\n' > degoog/wip/test/ctl_check.py
printf "#!/bin/sh\nexit 0\n" > degoog/wip/check.sh  # task 130: the real check.sh is too slow for this fake repo
printf "#!/bin/sh\nexit 0\n" > degoog/wip/pscheck.sh  # task 138: the real one runs pwsh (too slow to fetch here)
printf 'x\n// clean-titles v1\nconst CT_VER = "v1";\n"plugin code (should be v1): "\n' > degoog/install.ps1
printf '// clean-titles v1\nconst CT_VER = "v1";\nvar a = 1;\n' > degoog/wip/files/ct-page.js
echo 'var a = 1;' > degoog/wip/files/core.js
printf '# gate\n| v1 | a | b | c | d |\n' > degoog/wip/GATE.md
cat > degoog/wip/NEXT.md <<'E'
## Needs Alex

## Open (x)
7. [area: x] First task. Two lines,
   second line.

8. Other task (see task 12).

## Lane log
- 2026-01-01 00:00 task 1: done v1 ; next: none
E
git add -A && git commit -qm "degoog v1" && git remote add origin "file://$O" && git push -q origin main
cd degoog/wip
rel() { sh release.sh "$1" "title $1" "body" > "$t/out" 2>&1; }
lane() { printf -- '- 2026-01-01 00:0%s task 7: done %s ; next: none\n' "${1#v}" "$1" >> NEXT.md; printf '| %s | small: test | a | b | c |\n' "$1" >> GATE.md; }
stamp() { sed -i "s/v[0-9]*\"/$1\"/; s/clean-titles v[0-9]*/clean-titles $1/; s/should be v[0-9]*/should be $1/" files/ct-page.js ../install.ps1; }
# 1. an UNCOMMITTED code edit (plus its notes) must ship
lane v2; stamp v2; echo 'var a = 2;' > files/core.js
rel v2 || fail "release v2 with an uncommitted edit failed ($?)"
git --git-dir="$O" show main:degoog/wip/files/core.js | grep -q 'a = 2' || fail "v2 merged without the uncommitted code"
git --git-dir="$O" show main:degoog/install.ps1 | grep -q 'clean-titles v2' || fail "v2's built files not on main"
[ -z "$(git status --porcelain)" ] || fail "tree dirty after release"
# 2. notes + version stamps only must be refused, nothing pushed
git fetch -q origin main && git reset -q --hard FETCH_HEAD
lane v3; stamp v3
rel v3; [ $? -eq 8 ] || fail "a notes-only release was not refused with exit 8"
git --git-dir="$O" show main:degoog/install.ps1 | grep -q 'clean-titles v2' || fail "notes-only release changed main"
git --git-dir="$O" rev-parse -q --verify refs/heads/v3 >/dev/null && fail "notes-only release pushed its branch"
# 3. a dirty tree outside degoog/ is refused
git reset -q --hard FETCH_HEAD; echo x > ../../stray.txt; lane v3; echo 'var a = 3;' > files/core.js
rel v3; [ $? -eq 11 ] || fail "a dirty tree outside degoog/ was not refused with exit 11"
rm -f ../../stray.txt; git reset -q --hard FETCH_HEAD
# 4. lane.sh add: next free number above every number NEXT.md names (12), twice -> 13, 14, placed in Open
sh lane.sh add "New task one." > "$t/out" 2>&1 || fail "lane.sh add failed"
tail -1 "$t/out" | grep -qx 13 || fail "add took $(tail -1 "$t/out"), not 13"
sh lane.sh add "14. New task two." > "$t/out" 2>&1 && tail -1 "$t/out" | grep -qx 14 || fail "second add did not take 14"
git --git-dir="$O" show main:degoog/wip/NEXT.md > "$t/next"
awk '/^## Open/{on=1;next} /^## /{on=0} on' "$t/next" | grep -q '^14\. New task two\.$' || fail "added task not under ## Open: $(cat "$t/next")"
grep -B1 '^## Lane log' "$t/next" | head -1 | grep -q '^$' || fail "add lost the blank line before ## Lane log"
# 5. guard: duplicate number refused (file mode and on a release), direct merges refused
printf '## Open\n5. a\n5. b\n' > "$t/dup"; python3 hooks/guard.py --next "$t/dup" 2>/dev/null; [ $? -eq 2 ] || fail "guard let a duplicate task number through"
python3 hooks/guard.py --next "$t/next" || fail "guard refused a NEXT.md without duplicates"
for c in 'gh api -X PUT repos/acqcath/scripts/pulls/5/merge -f merge_method=squash' 'git push -q origin HEAD:main'; do
  printf '{"tool_input":{"command":"%s"}}' "$c" | python3 hooks/guard.py 2>/dev/null; [ $? -eq 2 ] || fail "guard let '$c' through"; done
# 5b. guard: a second release is refused, except in the dg chat (its clone is marked by ctl.sh) while it holds no task
gd=$(git rev-parse --absolute-git-dir); printf '## Open\n5. a\n' > "$t/n5"; cp NEXT.md "$t/keep"; cp GATE.md "$t/keepg"; cp "$t/n5" NEXT.md; echo '| v902 | a | b | c | d |' >> GATE.md
two() { CLAUDE_CODE_SESSION_ID=rc$$ sh -c 'printf "{\"tool_input\":{\"command\":\"sh release.sh v902\"}}" | python3 hooks/guard.py' 2>/dev/null; }
echo v901 > "/tmp/ct-releases-rc$$"
sed "s/^    subj = main_subjects()/    subj = 'clean-titles v901: x'/" hooks/guard.py > "$t/g.py" && cp hooks/guard.py "$t/g0.py" && cp "$t/g.py" hooks/guard.py
two; [ $? -eq 2 ] || fail "guard let a task chat release twice"
: > "$gd/dg-chat"; two || fail "guard refused the dg chat's second release"
echo 5 > "$gd/lane-claim"; echo v901 > "/tmp/ct-releases-rc$$"; two; [ $? -eq 2 ] || fail "guard let a chat with a claimed task release twice"
rm -f "$gd/dg-chat" "$gd/lane-claim" "/tmp/ct-releases-rc$$"; cp "$t/g0.py" hooks/guard.py; cp "$t/keep" NEXT.md; cp "$t/keepg" GATE.md
# 6. lane.sh note: code refused, *.md merged
git fetch -q origin main && git reset -q --hard FETCH_HEAD
echo 'var a = 9;' > files/core.js; echo note >> GATE.md
sh lane.sh note "notes" > "$t/out" 2>&1; [ $? -eq 8 ] || fail "lane.sh note took code"
git reset -q --hard FETCH_HEAD; echo "- a note" >> NEXT.md
sh lane.sh note "a note" > "$t/out" 2>&1 || fail "lane.sh note failed on notes"
git --git-dir="$O" show main:degoog/wip/NEXT.md | grep -q '^- a note$' || fail "the note did not reach main"
echo "release_check: ok"
