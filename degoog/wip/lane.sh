#!/bin/sh
# Lane claim + heartbeat (v208, NEXT task 15; Alex 2026-12-07: "theres nothing that can go wrong if all my scheduled
# shit gets blocked at any step of the way"). A lane can die anywhere (usage limit, refused tool, crash); its claim must
# never block the next lane, and two live chats must never work one task. One command each, run from degoog/wip:
#   sh lane.sh claim N   the lane's FIRST push. Exit 9 = task N is live in another chat (or gone): stop, change nothing.
#   sh lane.sh claim next  (task 27) claims the top startable task and prints its number; exit 9 = nothing startable.
#                        Startable = under "## Open", no [wait: ...] on its first line, not live, no live task in its
#                        [area: x] (all = runs alone). For the GitHub-triggered scheduled task (QUICKSTART "Starting
#                        tasks without the PC"); its claim branch is next-tN-*, which fires that task again for the rest.
#   sh lane.sh beat      keeps this chat's claim alive: pushes its work in progress to branch lane-tN (build.py runs it
#                        by itself; release.sh checks it). Exit 9 = another chat took the task over: stop, change nothing.
#   sh lane.sh save "done: X; next: Y"   after each meaningful step (v209, NEXT task 16): adds the line to this lane's
#                        resume note and beats now, so a cut-off lane's restart resumes instead of redoing. Put gate
#                        decisions in it too ("gate: picked route 2, probe ok").
#   sh lane.sh check [vNNN]  (v215, NEXT task 23) exit 6 = task N's text on main changed since the claim (Alex edited a
#                        running task): prints the change. release.sh runs it and refuses; save prints it; beat records it
#                        for build.py to print. Clear it with ONE of:
#   sh lane.sh ack covered "<how>"   this lane now does the new part too
#   sh lane.sh ack split M           the new part is task M, added to NEXT.md "## Open" in this branch; the release's Lane
#                        log line must name M in its next: (check vNNN enforces both)
#   sh lane.sh done vNNN after the release merged (release.sh calls it): retires lane-tN (deletes are refused from cloud
#                        chats, so it gets a 'released' marker commit that claim ignores).
# Resume (v209): each beat's commit message on lane-tN carries the note (Task / Base / one line per save). A claim that
# takes over a dead lane applies that lane's work (diff Base..lane-tN, generated files left out: rebuild) onto this
# checkout and prints the note: carry on from its last 'next', don't redo its 'done' lines.
# Live claim = its `[claimed <UTC>]` stamp in NEXT.md on main OR the last push to lane-tN, either < 30 min old. Past that
# the lane is dead: the PC job (autoupdate-job.ps1 Start-Lanes) or the control chat starts the task again, and the new
# chat's `claim` takes it over. The dead lane's work stays on lane-tN until the new chat's first beat (reuse or drop it).
# main only changes on a merge (claims: their own PR; releases: release.sh), so a lane cut off between any two steps
# leaves main, and so degoog (the PC installs main only), as it was.
set -u
R=acqcath/scripts; STALE=30
gd=$(git rev-parse --absolute-git-dir) || exit 1; cf="$gd/lane-claim"; nf="$gd/lane-note"
tf="$gd/lane-task"; sf="$gd/lane-split"; chf="$gd/lane-changed"   # v215: task text at claim/ack, split tasks, last seen change
top=$(git rev-parse --show-toplevel)
GEN="degoog/wip/MAP.md degoog/wip/files/index.js degoog/wip/files/ct-page.js degoog/install.ps1"
now=$(date -u +%s)
mins() { t=$(date -u -d "$1" +%s 2>/dev/null) || { echo 999; return; }; echo $(( (now - t) / 60 )); }
fetch_main() { git fetch -q --depth=1 origin main 2>/dev/null || git fetch -q origin main || exit 1; ms=$(git rev-parse FETCH_HEAD); }
task_line() { git show "$ms:degoog/wip/NEXT.md" | grep -m1 "^$1\. "; }
tkey() { printf '%s\n' "$1" | sed 's/^\([0-9]*\. \)\[claimed [^]]*\] /\1/' | cut -c1-100; }
# resume: apply a dead lane's work (its note's Base..lane-tN, generated files out) to this checkout and print its note
resume() {
  n=$1; git fetch -q origin "lane-t$n" 2>/dev/null || return 0; lc=$(git rev-parse FETCH_HEAD); msg=$(git log -1 --format=%B "$lc")
  case "$msg" in "lane t$n: released"*) echo "lane: lane-t$n is an old released lane: start fresh"; return 0;; esac
  base=$(printf '%s\n' "$msg" | sed -n 's/^Base: \([0-9a-f]\{40\}\)$/\1/p' | head -1)
  tk=$(printf '%s\n' "$msg" | sed -n 's/^Task: //p' | head -1)
  if [ -z "$base" ]; then echo "lane: a dead lane left work on lane-t$n (no resume note): see it with 'git diff --stat HEAD $lc'; reuse what helps"; return 0; fi
  if [ "$tk" != "$(tkey "$line")" ]; then echo "lane: lane-t$n was for another task numbered $n: start fresh"; return 0; fi
  git cat-file -e "$base^{commit}" 2>/dev/null || git fetch -q --depth=1 origin "$base" 2>/dev/null
  ex=""; for g in $GEN; do ex="$ex :(exclude)$g"; done
  pf=$(mktemp); (cd "$top" && git diff --binary "$base" "$lc" -- degoog $ex) > "$pf" 2>/dev/null || { echo "lane: could not read the dead lane's diff ($base..$lc): see 'git diff --stat HEAD $lc'"; rm -f "$pf"; return 0; }
  if [ ! -s "$pf" ]; then echo "lane: the dead lane changed no files yet"
  elif [ -n "$(cd "$top" && git status --porcelain -- degoog)" ]; then echo "lane: this checkout has edits, so the dead lane's work was NOT applied: apply it with 'git diff --binary $base $lc -- degoog | git apply -3'"
  elif (cd "$top" && git apply -3 --whitespace=nowarn "$pf" >/dev/null 2>&1); then echo "lane: applied the dead lane's work ($(grep -c '^diff --git' "$pf") files) to this checkout: rebuild (generated files were left out)"
  else echo "lane: the dead lane's work applied with conflicts: fix the <<<<<<< marks ('git diff --name-only --diff-filter=U')"; fi
  rm -f "$pf"
  printf '%s\n' "$msg" | sed -n '/^- /p' > "$nf.lines"
  echo "lane: resume note (continue from the last 'next', don't redo what's done):"; sed 's/^/  /' "$nf.lines"
}
# the note as the beat commit carries it; Base moves to main once this branch contains it (release.sh's rebase)
note_msg() {
  b=$(sed -n 's/^Base: //p' "$nf" 2>/dev/null | head -1)
  if git merge-base --is-ancestor "$ms" HEAD 2>/dev/null; then b=$ms; fi
  [ -n "$b" ] || b=$(git rev-parse HEAD)
  t=$(sed -n 's/^Task: //p' "$nf" 2>/dev/null | head -1); [ -n "$t" ] || t=$(tkey "$line")
  { echo "Task: $t"; echo "Base: $b"; sed -n '/^- /p' "$nf" 2>/dev/null; } > "$nf.new" && mv "$nf.new" "$nf"
}
# task N's whole entry on main (its "N. " line up to the next task, heading or blank line), claim stamp dropped (v215)
task_text() { git show "$ms:degoog/wip/NEXT.md" 2>/dev/null | awk -v n="$1" '
  on && ($0 ~ /^[0-9]+\. / || $0 ~ /^## / || $0 ~ /^[ \t]*$/) {exit}
  $0 ~ ("^" n "\\. ") {on=1; sub(/\[claimed [^]]*\] /, "")}
  on {print}'; }
# 0 = task N on main is what this lane claimed (or last acked); 6 = it changed: prints the change (v215, NEXT task 23:
# "i dont want my things to go unsolved"). A pre-v215 claim has no record: the text now becomes it.
check_text() {
  cur=$(task_text "$n")
  [ -n "$cur" ] || { rm -f "$chf"; return 0; }   # task gone from main (released or deleted): nothing new to cover
  [ -f "$tf" ] || { printf '%s\n' "$cur" > "$tf"; return 0; }
  if [ "$cur" = "$(cat "$tf")" ]; then rm -f "$chf"; return 0; fi
  { echo "lane: task $n CHANGED on main since this lane claimed it (- what you read, + now):"
    printf '%s\n' "$cur" > "$tf.now"; diff "$tf" "$tf.now" | sed -n 's/^[<>]/&/p' | sed 's/^</-/; s/^>/+/'; rm -f "$tf.now"
    echo "lane: the release is refused until you either cover the new part here, then 'sh lane.sh ack covered \"<how>\"',"
    echo "      or add it to NEXT.md \"## Open\" as a new task M, name M in your Lane log line's next:, then 'sh lane.sh ack split M'"; } > "$chf"
  cat "$chf"; return 6
}
stamp_of() { printf '%s\n' "$1" | sed -n 's/^[0-9]*\. .*\[claimed \([^]]*\)\].*/\1/p'; }
beat_mins() { d=$(gh api "repos/$R/branches/lane-t$1" --jq .commit.commit.committer.date 2>/dev/null) && [ -n "$d" ] && mins "$d" || echo 999; }
# task 27: the top startable task's number (same rules as the PC's Start-Lanes: first-line tags only), or nothing
next_task() {
  open=$(git show "$ms:degoog/wip/NEXT.md" | awk '/^## /{on=/^## Open/; next} on && /^[0-9]+\. /')
  busy=" "; free=""
  for m in $(printf '%s\n' "$open" | sed -n 's/^\([0-9]*\)\. .*/\1/p'); do
    l=$(printf '%s\n' "$open" | grep -m1 "^$m\. "); st=$(stamp_of "$l")
    ar=$(printf '%s\n' "$l" | sed -n 's/.*\[area: *\([^] ]*\) *\].*/\1/p'); ar=${ar:--}
    if [ -n "$st" ] && { [ "$(mins "$st")" -lt $STALE ] || [ "$(beat_mins "$m")" -lt $STALE ]; }; then busy="$busy$ar "; continue; fi
    case "$l" in *"[wait:"*) continue;; esac
    free="$free$m:$ar "
  done
  case "$busy" in *" all "*) return 0;; esac
  for f in $free; do
    ar=${f#*:}
    if [ "$ar" = all ]; then [ "$busy" = " " ] || continue
    elif [ "$ar" != - ]; then case "$busy" in *" $ar "*) continue;; esac; fi
    echo "${f%%:*}"; return 0
  done
}
case "${1:-}" in
next-task) fetch_main; next_task ;;   # what `claim next` would take (test/lane_check.sh)
claim)
  n=${2:?task number or next}; fetch_main; pre=claim
  if [ "$n" = next ]; then
    n=$(next_task); pre=next
    [ -n "$n" ] || { echo "lane: no startable task: stop, change nothing"; exit 9; }
  fi
  line=$(task_line "$n") || { echo "lane: task $n is not in NEXT.md on main (done or renumbered): stop, change nothing"; exit 9; }
  st=$(stamp_of "$line")
  if [ -n "$st" ]; then
    a=$(mins "$st"); b=$(beat_mins "$n")
    if [ "$a" -lt $STALE ] || [ "$b" -lt $STALE ]; then echo "lane: task $n is live in another chat (claimed $a min ago, last beat $b min ago): stop, change nothing"; exit 9; fi
    echo "lane: task $n's claim ($st) is dead (no sign of life for 30+ min): taking it over"
  fi
  stamp=$(date -u '+%Y-%m-%d %H:%M:%S'); br="$pre-t$n-$(date -u +%H%M%S)"
  tmp=$(mktemp -d); git show "$ms:degoog/wip/NEXT.md" > "$tmp/next"
  # the stamp goes right after "N. ", replacing an old one
  sed -i "s/^$n\. \(\[claimed [^]]*\] \)\{0,1\}/$n. [claimed $stamp] /" "$tmp/next"
  blob=$(git hash-object -w "$tmp/next")
  GIT_INDEX_FILE="$tmp/idx" git read-tree "$ms" && GIT_INDEX_FILE="$tmp/idx" git update-index --cacheinfo "100644,$blob,degoog/wip/NEXT.md" \
    && tree=$(GIT_INDEX_FILE="$tmp/idx" git write-tree) && c=$(git commit-tree "$tree" -p "$ms" -m "degoog NEXT: claim task $n") || { rm -rf "$tmp"; echo "lane: could not build the claim commit"; exit 1; }
  rm -rf "$tmp"
  git -c push.negotiate=true push -q origin "$c:refs/heads/$br" 2>/dev/null || { echo "lane: claim push failed (push access? add_repo first)"; exit 1; }
  pr=$(gh api "repos/$R/pulls" -f title="degoog NEXT: claim task $n" -f head="$br" -f base=main -f body="Claim (lane.sh)." --jq .number) || exit 1
  ok=$(gh api -X PUT "repos/$R/pulls/$pr/merge" -f merge_method=squash --jq .merged 2>/dev/null) || { sleep 8; ok=$(gh api -X PUT "repos/$R/pulls/$pr/merge" -f merge_method=squash --jq .merged 2>/dev/null); }
  if [ "$ok" != true ]; then
    # another chat's claim merged first (same line changed): theirs wins
    gh api -X PATCH "repos/$R/pulls/$pr" -f state=closed >/dev/null 2>&1; gh api -X DELETE "repos/$R/git/refs/heads/$br" >/dev/null 2>&1
    echo "lane: another chat claimed task $n at the same time: stop, change nothing"; exit 9
  fi
  gh api -X DELETE "repos/$R/git/refs/heads/$br" >/dev/null 2>&1
  printf '%s|%s\n' "$n" "$stamp" > "$cf"; rm -f "$nf.lines" "$sf" "$chf"
  task_text "$n" > "$tf"   # v215: what this lane works on; check/save/release compare main's text with it
  resume "$n"
  { echo "Task: $(tkey "$line")"; echo "Base: $(git rev-parse HEAD)"; cat "$nf.lines" 2>/dev/null; } > "$nf"; rm -f "$nf.lines"
  echo "lane: task $n as recorded (if it differs from what you read, this is the one to do):"; sed 's/^/  /' "$tf"
  echo "lane: claimed task $n at $stamp UTC (PR #$pr). After each meaningful step: sh lane.sh save \"done: ..; next: ..\" (builds also beat by themselves)."
  # NEXT task 22 (tokens): this is a lane's reading; whole docs are not (every later request pays for them again)
  awk '/^## /{on=/^## Lane brief/} on' "$top/degoog/wip/QUICKSTART.md"
  ;;
save)
  [ -f "$cf" ] || { echo "lane: no claim in this checkout (run 'sh lane.sh claim N' first)"; exit 1; }
  echo "- $(date -u '+%m-%d %H:%M') ${2:?note text}" >> "$nf"
  sh "$0" beat || exit $?
  sh "$0" check >/dev/null 2>&1 || cat "$chf"   # v215: an edit to the task made while this lane works shows up here
  exit 0
  ;;
beat)
  [ -f "$cf" ] || exit 0
  n=${n:-$(cut -d'|' -f1 "$cf")}; stamp=$(cut -d'|' -f2 "$cf"); fetch_main
  line=$(task_line "$n") || exit 0   # task gone from main: released or deleted, nothing left to keep alive
  st=$(stamp_of "$line")
  if [ "$st" != "$stamp" ]; then echo "lane: task $n was taken over by another chat (its claim $st, yours $stamp): stop, change nothing more"; exit 9; fi
  check_text >/dev/null || true   # v215: builds beat silently; build.py prints $chf
  note_msg; tmp=$(mktemp)
  cp "$gd/index" "$tmp" 2>/dev/null; GIT_INDEX_FILE="$tmp" git add -A -- "$top/degoog" 2>/dev/null
  tree=$(GIT_INDEX_FILE="$tmp" git write-tree); rm -f "$tmp"
  c=$(git commit-tree "$tree" -p HEAD -m "lane t$n: work in progress (lane.sh beat)" -m "$(cat "$nf")") && git push -q -f origin "$c:refs/heads/lane-t$n" 2>/dev/null || echo "lane: beat push failed (the claim stamp still counts for 30 min)"
  ;;
check)
  [ -f "$cf" ] || exit 0
  n=$(cut -d'|' -f1 "$cf"); fetch_main
  check_text || exit 6
  [ -n "${2:-}" ] && [ -s "$sf" ] || exit 0
  # split tasks: each must be an open task in this branch's NEXT.md and named in the release's Lane log next:
  nx="$top/degoog/wip/NEXT.md"; ll=$(grep "^- .* done $2\b" "$nx" | tail -1 | sed -n 's/.*next:\(.*\)/\1/p')
  for m in $(cat "$sf"); do
    grep -q "^$m\. " "$nx" || { echo "lane: split task $m is not in NEXT.md: add it under \"## Open\""; exit 6; }
    printf '%s\n' "$ll" | grep -q "\b$m\b" || { echo "lane: the Lane log line for $2 must name split task $m in its next:"; exit 6; }
  done
  ;;
ack)
  [ -f "$cf" ] || { echo "lane: no claim in this checkout"; exit 1; }
  n=$(cut -d'|' -f1 "$cf"); fetch_main; cur=$(task_text "$n")
  case "${2:-}" in
  covered) how=${3:?how the new part is covered}; echo "- $(date -u '+%m-%d %H:%M') ack: task $n edit covered: $how" >> "$nf";;
  split) m=${3:?new task number}; case "$m" in *[!0-9]*) echo "lane: split takes a task number"; exit 1;; esac
    [ "$m" != "$n" ] || { echo "lane: split needs a NEW task number"; exit 1; }
    if git show "$ms:degoog/wip/NEXT.md" | grep -q "^$m\. "; then echo "lane: task $m already exists on main: pick a free number"; exit 1; fi
    grep -q "^$m\. " "$top/degoog/wip/NEXT.md" || { echo "lane: add task $m to NEXT.md \"## Open\" first (self-contained: the new part of task $n)"; exit 1; }
    echo "$m" >> "$sf"; echo "- $(date -u '+%m-%d %H:%M') ack: task $n edit split into task $m" >> "$nf";;
  *) echo "usage: sh lane.sh ack covered \"<how>\" | ack split M"; exit 1;;
  esac
  [ -n "$cur" ] && printf '%s\n' "$cur" > "$tf"; rm -f "$chf"
  sh "$0" beat
  ;;
done)
  [ -f "$cf" ] || exit 0
  n=$(cut -d'|' -f1 "$cf")
  if ! gh api -X DELETE "repos/$R/git/refs/heads/lane-t$n" >/dev/null 2>&1; then
    # deletes are refused from cloud chats: mark it released (claim ignores it), dated in the past so nothing reads it as a live lane
    c=$(GIT_COMMITTER_DATE='2000-01-01T00:00:00Z' git commit-tree "$(git rev-parse 'HEAD^{tree}')" -p HEAD -m "lane t$n: released ${2:-} (lane.sh done)") \
      && git push -q -f origin "$c:refs/heads/lane-t$n" 2>/dev/null
  fi
  rm -f "$cf" "$nf" "$tf" "$sf" "$chf"
  ;;
*) echo "usage: sh lane.sh claim N|next | save \"note\" | beat | check [vNNN] | ack covered \"how\" | ack split M | done vNNN"; exit 1 ;;
esac
