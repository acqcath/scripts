#!/usr/bin/env python3
# Repo guard for every Claude session in acqcath/scripts (wired in .claude/settings.json as a PreToolUse hook on Bash).
# Also run by release.sh itself (v184): hooks don't load in claude.ai chats, so the release route carries the check.
# Code, not a reminder: a release or merge that skips these is BLOCKED (exit 2; the reason goes back to Claude).
#  1. Big work gate (the user, 2026-12-04): every degoog version release needs its line in degoog/wip/GATE.md first.
#  2. Hand-off (QUICKSTART rule 000): one merged release per session; the next release is blocked until a new session.
#     Not for the dg chat (Alex 2026-12-22: every permission lives there): ctl.sh marks its clone, a claimed task unmarks it.
#  3. task 61 (control 2026-12-10: four releases merged without their code; task numbers collided three times): code
#     reaches main only through release.sh (which refuses a PR without code), notes only through `lane.sh note`,
#     tasks only through `lane.sh add`; a direct merge or push to main is BLOCKED, and so is a NEXT.md with a
#     duplicate task number (also `python3 guard.py --next FILE`, which lane.sh runs).
import json, os, re, subprocess, sys
def dup_numbers(path):
    if not os.path.exists(path):
        return []
    seen, dup = set(), []
    for l in open(path, encoding="utf-8"):
        m = re.match(r"(\d+)\. ", l)
        if m:
            (dup.append(m.group(1)) if m.group(1) in seen else seen.add(m.group(1)))
    return dup
def dup_msg(path):
    d = dup_numbers(path)
    return f"BLOCKED: {path} has duplicate task number(s) {', '.join(sorted(set(d), key=int))}. Renumber the newer one with the next free number (sh lane.sh add takes one for you), fix every reference to it, rerun." if d else ""
if len(sys.argv) == 3 and sys.argv[1] == "--next":
    m = dup_msg(sys.argv[2])
    if m:
        print(m, file=sys.stderr); sys.exit(2)
    sys.exit(0)
try:
    cmd = (json.load(sys.stdin).get("tool_input") or {}).get("command", "")
except Exception:
    sys.exit(0)
# Only an actual run counts (start of the command or after ; & | ( ), not text that mentions it (echo, a heredoc)
rel = re.search(r"(?:^|[;&|(]\s*)(?:sh|bash)\s+\S*release\.sh\s+(v\d+)", cmd)
merge = re.search(r"(?:^|[;&|(]\s*)gh\s+api\b[^;&|\n]*pulls/\d+/merge", cmd)
push_main = re.search(r"(?:^|[;&|(]\s*)git\b[^;&|\n]*\spush\b[^;&|\n]*\s(?:\S*:)?(?:refs/heads/)?main(?:\s|$)", cmd)
note = re.search(r"(?:^|[;&|(]\s*)(?:sh|bash)\s+\S*lane\.sh\s+note\b", cmd)
def block(msg):
    print(msg, file=sys.stderr); sys.exit(2)
if merge or push_main:
    block("BLOCKED (task 61): no direct merge or push to main. Code ships only with `sh release.sh vNNN ...` (it commits the work and refuses a PR without code); notes and NEXT.md edits with `sh lane.sh note \"title\"` (degoog/wip); a new task with `sh lane.sh add \"text\"`.")
if not (rel or note):
    sys.exit(0)
root = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True).stdout.strip() or "."
dm = dup_msg(os.path.join(root, "degoog/wip/NEXT.md"))
if dm:
    block(dm)
if note:
    sys.exit(0)
sid = os.environ.get("CLAUDE_CODE_SESSION_ID") or os.environ.get("CLAUDE_SESSION_ID") or "unknown"
log = f"/tmp/ct-releases-{sid}"
done = open(log).read().split() if os.path.exists(log) else []
ver = rel.group(1) if rel else None
subj = None
def main_subjects():
    subprocess.run(["git", "fetch", "-q", "--depth=10", "origin", "main"], capture_output=True, timeout=30)
    return subprocess.run(["git", "log", "-10", "--format=%s", "FETCH_HEAD"], capture_output=True, text=True).stdout
if done or ver:
    subj = main_subjects()
# v195 fix: a version already on main BEFORE this session tried it (release.sh refuses it, exit 3) was logged and then
# counted as this session's release, blocking the real one. Log a version only if main doesn't have it yet; count only
# logged versions that have since reached main (a refused number or failed push doesn't use up the session).
done = [v for v in done if f"clean-titles {v}:" in subj] if done else []
pre_existing = bool(ver) and f"clean-titles {ver}:" in subj and ver not in done
if ver:
    gate = os.path.join(root, "degoog/wip/GATE.md")
    txt = open(gate, encoding="utf-8").read() if os.path.exists(gate) else ""
    line = next((l for l in txt.splitlines() if l.startswith(f"| {ver} ")), None)
    if not line:
        block(f"BLOCKED: no gate line for {ver} in degoog/wip/GATE.md. Add it (goal + success number | routes weighed | riskiest assumption + probe result | kill signal), commit, then release. Small fix: write 'small' in the routes column and why.")
    # v370 (audit notes 3): a cell that is only "-" counted as filled; 5 cells minimum (a 6th result cell is fine)
    cells = [c.strip() for c in line.strip().strip("|").split("|")]
    if len(cells) < 5 or any(c in ("", "-", "--") for c in cells):
        block(f"BLOCKED: the GATE.md line for {ver} has an empty or '-' column; fill every column ('none: <why>' where nothing applies).")
if pre_existing:
    sys.exit(0)  # release.sh refuses it itself (number taken); don't record or block
gd = subprocess.run(['git', 'rev-parse', '--absolute-git-dir'], capture_output=True, text=True).stdout.strip()
dg = os.path.exists(os.path.join(gd, 'dg-chat')) and not os.path.exists(os.path.join(gd, 'lane-claim'))
if done and (ver not in done) and not dg:
    block(f"BLOCKED: this session already released {done[-1]}. QUICKSTART rule 000: hand off now: open work + your Lane log line in NEXT.md (the PC job starts the next chats on its wake, the degoog control chat is the fallback; no create_trigger from a lane; see CLAUDE.md), don't release again here.")
if ver and ver not in done:
    open(log, "a").write(ver + "\n")
sys.exit(0)
