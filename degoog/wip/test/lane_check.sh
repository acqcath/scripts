#!/bin/sh
# v215 (NEXT task 23, Alex: "i dont want my things to go unsolved"): an edit to a running task must stop its release
# until the lane covers it or splits it off. Offline: a throwaway repo + local bare "origin", no GitHub.
#   sh test/lane_check.sh   (from degoog/wip) -> "lane_check: ok", exit 0; any failure prints why, exit 1
set -u
src=$(cd "$(dirname "$0")/.." && pwd)/lane.sh
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
fail() { echo "lane_check: FAIL: $*"; exit 1; }
# task 28: both branch names the GitHub-triggered task fires on must match its filter (v|next-t)[0-9].*
f='^(v|next-t)[0-9].*'
br=$(sed -n 's/.*\(br="$pre-t$n-[^;]*\)$/\1/p' "$src"); [ -n "$br" ] || fail "lane.sh no longer names its claim branch as expected"
( pre=next; n=7; eval "$br"; printf '%s\n' "$br" | grep -qE "$f" ) || fail "the claim-next branch no longer matches $f"
grep -q 'n=$(next_task); pre=next' "$src" || fail "claim next no longer uses the next- prefix"
grep -q 'push $force -u origin HEAD:refs/heads/$v$' "$(dirname "$src")/release.sh" || fail "release.sh no longer pushes its branch as vNNN"
git init -q --bare "$t/origin.git"
git init -q -b main "$t/w" && cd "$t/w" && git config user.email t@t && git config user.name t
mkdir -p degoog/wip && cp "$src" degoog/wip/lane.sh
cat > degoog/wip/NEXT.md <<'E'
## Open
7. [claimed 2026-01-01 00:00:00] First task. Two lines,
   second line.
8. [area: x] Other task.

## Lane log
- 2026-01-01 00:00 task 1: done v1 ; next: none
E
git add -A && git commit -qm init && git remote add origin "$t/origin.git" && git push -q origin main
gd=$(git rev-parse --absolute-git-dir); cd degoog/wip
# what `claim 7` leaves (its GitHub part skipped)
printf '7\n8\n' > "$gd/lane-nums"; echo "7|2026-01-01 00:00:00" > "$gd/lane-claim"; printf 'Task: 7. First\nBase: x\n' > "$gd/lane-note"
git fetch -q origin main; ms=$(git rev-parse FETCH_HEAD)
eval "$(sed -n '/^task_text()/,/on {print}/p' lane.sh)"
task_text 7 > "$gd/lane-task"
grep -q 'second line' "$gd/lane-task" && ! grep -q 'Other task\|claimed' "$gd/lane-task" || fail "task_text took the wrong lines: $(cat "$gd/lane-task")"
sh lane.sh check >/dev/null || fail "unchanged task refused"
# Alex edits the running task on main (and someone re-stamps it: a stamp alone is no edit)
edit() { cd "$t/w" && git pull -q origin main && sed -i "$1" degoog/wip/NEXT.md && git commit -qam edit && git push -q origin main && cd degoog/wip; }
edit 's/^7\. \[claimed [^]]*\]/7. [claimed 2026-01-01 00:10:00]/'
sh lane.sh check >/dev/null || fail "a new claim stamp alone counted as an edit"
echo "7|2026-01-01 00:10:00" > "$gd/lane-claim"   # that stamp is this lane's (beat refuses a lane taken over)
edit '/second line\./a\   UPDATED: also do the new thing.'
sh lane.sh check >"$t/out"; [ $? = 6 ] || fail "edited task not refused"
grep -q '^+.*new thing' "$t/out" || fail "the new text was not printed: $(cat "$t/out")"
sh lane.sh save "done: x; next: y" 2>/dev/null | grep -q 'new thing' || fail "save did not show the edit"
# covered -> passes
sh lane.sh ack covered "did the new thing" >/dev/null 2>&1
sh lane.sh check >/dev/null || fail "still refused after ack covered"
grep -q 'ack: task 7 edit covered' "$gd/lane-note" || fail "ack not in the resume note"
# second edit, split route: refused until task 9 exists on main and the Lane log names it
edit 's/also do the new thing\./also do the new thing. And a third thing./'
sh lane.sh check >/dev/null; [ $? = 6 ] || fail "second edit not refused"
sh lane.sh ack split 8 >/dev/null 2>&1 && fail "split into an existing task accepted"
sh lane.sh ack split 9 >/dev/null 2>&1 && fail "split accepted before task 9 was written"
edit 's/^8\. /9. The third thing (split from 7).\n8. /'   # task 61: `lane.sh add` puts it on main at once
sh lane.sh ack split 9 >/dev/null 2>&1 || fail "split into new task 9 refused"
echo "- 2026-01-01 01:00 task 7: done v2 ; next: none" >> NEXT.md
sh lane.sh check v2 >/dev/null; [ $? = 6 ] || fail "release passed without naming split task 9 in next:"
sed -i 's/done v2 ; next: none/done v2 ; next: 9/' NEXT.md
sh lane.sh check v2 >/dev/null || fail "release refused with task 9 named"
# task 27: what `claim next` takes (offline: no gh, so a claim's age is its stamp's)
nt() { cd "$t/w" && git pull -q origin main && printf '## Open\n%b\n## Lane log\n' "$1" > degoog/wip/NEXT.md && git commit -qam next --allow-empty && git push -q origin main && cd degoog/wip && PATH="$t/nogh:$PATH" sh lane.sh next-task; }
mkdir -p "$t/nogh"; printf '#!/bin/sh\nexit 1\n' > "$t/nogh/gh"; chmod +x "$t/nogh/gh"
git checkout -q -- . 2>/dev/null; git clean -qfd 2>/dev/null
now=$(date -u '+%Y-%m-%d %H:%M:%S'); old='2026-01-01 00:00:00'
r=$(nt "1. [wait: x] a\n2. [area: p] b\n"); [ "$r" = 2 ] || fail "next: waiting task not skipped ($r)"
r=$(nt "1. [claimed $now] [area: p] a\n2. [area: p] b\n3. [area: q] c\n"); [ "$r" = 3 ] || fail "next: live task or its area not skipped ($r)"
r=$(nt "1. [claimed $old] [area: p] a\n2. b\n"); [ "$r" = 1 ] || fail "next: dead claim not taken over ($r)"
r=$(nt "1. [claimed $now] [area: all] a\n2. b\n"); [ -z "$r" ] || fail "next: started beside a live area-all task ($r)"
r=$(nt "1. [claimed $now] a\n2. [area: all] b\n3. c\n"); [ "$r" = 3 ] || fail "next: area-all started beside a live task ($r)"
r=$(nt "1. [wait: x] a\n"); [ -z "$r" ] || fail "next: offered a waiting task ($r)"
echo "lane_check: ok"
