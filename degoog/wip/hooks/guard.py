#!/usr/bin/env python3
# Repo guard for every Claude session in acqcath/scripts (wired in .claude/settings.json as a PreToolUse hook on Bash).
# Also run by release.sh itself (v184): hooks don't load in claude.ai chats, so the release route carries the check.
# Code, not a reminder: a release or merge that skips these is BLOCKED (exit 2; the reason goes back to Claude).
#  1. Big work gate (the user, 2026-12-04): every degoog version release needs its line in degoog/wip/GATE.md first.
#  2. Hand-off (QUICKSTART rule 000): one merged release per session; the next release is blocked until a new session.
import json, os, re, subprocess, sys
try:
    cmd = (json.load(sys.stdin).get("tool_input") or {}).get("command", "")
except Exception:
    sys.exit(0)
# Only an actual run counts (start of the command or after ; & | ( ), not text that mentions it (echo, a heredoc)
rel = re.search(r"(?:^|[;&|(]\s*)(?:sh|bash)\s+\S*release\.sh\s+(v\d+)", cmd)
merge = re.search(r"(?:^|[;&|(]\s*)gh\s+api\b[^;&|\n]*pulls/\d+/merge", cmd)
if not (rel or merge):
    sys.exit(0)
root = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True).stdout.strip() or "."
def block(msg):
    print(msg, file=sys.stderr); sys.exit(2)
sid = os.environ.get("CLAUDE_CODE_SESSION_ID") or os.environ.get("CLAUDE_SESSION_ID") or "unknown"
log = f"/tmp/ct-releases-{sid}"
done = open(log).read().split() if os.path.exists(log) else []
if done:  # count only releases that really reached main (a refused number or failed push doesn't use up the session)
    subprocess.run(["git", "fetch", "-q", "--depth=10", "origin", "main"], capture_output=True, timeout=30)
    subj = subprocess.run(["git", "log", "-10", "--format=%s", "FETCH_HEAD"], capture_output=True, text=True).stdout
    done = [v for v in done if f"clean-titles {v}:" in subj]
ver = rel.group(1) if rel else None
if ver:
    gate = os.path.join(root, "degoog/wip/GATE.md")
    txt = open(gate, encoding="utf-8").read() if os.path.exists(gate) else ""
    line = next((l for l in txt.splitlines() if l.startswith(f"| {ver} ")), None)
    if not line:
        block(f"BLOCKED: no gate line for {ver} in degoog/wip/GATE.md. Add it (goal + success number | routes weighed | riskiest assumption + probe result | kill signal), commit, then release. Small fix: write 'small' in the routes column and why.")
    if line.count("|") < 6 or any(not c.strip() for c in line.strip().strip("|").split("|")):
        block(f"BLOCKED: the GATE.md line for {ver} has an empty column; fill every column.")
if done and (ver not in done):
    block(f"BLOCKED: this session already released {done[-1]}. QUICKSTART rule 000: hand off now as a scheduled chat (create_trigger one-shot, now + 1 min, the unfinished work as a self-contained task list; see CLAUDE.md), don't release again here.")
if ver and ver not in done:
    open(log, "a").write(ver + "\n")
sys.exit(0)
