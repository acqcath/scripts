#!/usr/bin/env python3
"""degoog control start (task 97): one compact print instead of reading NEXT.md, git log, the feed by hand.
"Since last reply" = Lane log lines added after the commit branch `control-seen` points at; a run moves it to main."""
import json, os, re, subprocess, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import status as S

SEEN = "control-seen"
SHOWN = 15
NO_MARK = 8  # first run: just the newest

def git(*a):
    return subprocess.run(("git",) + a, capture_output=True, text=True, cwd=S.ROOT)

def cut(s, n):
    s = re.sub(r"\s+", " ", s).strip()
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0] + "…"

def shipped(log_lines, old_lines):
    """Lane log lines not there at the last run, one short line each (keyed by time + who: cost stamps don't count)."""
    old = {(x[0], x[1]) for x in S.lane_log(old_lines)} if old_lines is not None else None
    new = [x for x in S.lane_log(log_lines) if old is None or (x[0], x[1]) not in old]
    new.sort(key=lambda x: x[0] or 0)
    top = SHOWN if old is not None else NO_MARK
    out = [f"({len(new) - top} older not shown: NEXT.md Lane log)"] if old is not None and len(new) > top else []
    for ts, who, kind, rest, _ in new[-top:]:
        who = re.sub(r"^UTC ", "", who)
        v = re.search(r"\bv\d+", rest)
        note = re.sub(r"\(cost [^)]*\)", "", rest.split(" ; next")[0])
        note = re.sub(r"^\s*:?\s*(v\d+)?\s*", "", note).strip()
        if note.startswith("(") and note.endswith(")"): note = note[1:-1]
        out.append(cut(f"{S.et(ts)} {cut(who, 40)}: {kind} {v.group(0) if v else ''} {cut(note, 220)}", 320))
    return out

def plan(opens, live, med, recent, now):
    """running / start now / queued behind an area / waiting. `live` = {task: claim time}; one live lane per area,
    area `all` runs alone (lane.sh next_task); `recent` = tasks a Lane log line < 15 min old names (PC may start them)."""
    area = lambda t: (re.search(r"\[area: *([^\] ]+)", t) or [0, "-"])[1]
    free_at, busy, running, start, queued, waiting = {}, set(), [], [], [], []
    row = lambda n, a, end, t: f"{n} [{a}] done by {S.et(end)}: {cut(S.plain(t, 90), 90)}"
    for n, t in opens:
        if n in live:
            a = area(t); end = max(live[n] + med, now + 5 * 60)
            busy.add(a); free_at[a] = max(end, free_at.get(a, 0))
            running.append(row(n, a, end, t))
    held = []
    for n, t in opens:
        if n in live: continue
        if "[wait:" in t: waiting.append(str(n)); continue
        a = area(t)
        if "all" in busy or (a == "all" and busy) or (a != "-" and a in busy): held.append((n, a, t)); continue
        end = now + 2 * 60 + med
        busy.add(a); free_at[a] = max(end, free_at.get(a, 0))
        if n in recent: queued.append(row(n, a, end, t) + " (just named startable: the PC may be starting it, leave it)")
        else: start.append(row(n, a, end, t))
    for n, a, t in held:   # starts when its area frees
        block = max(free_at.values(), default=now) if a == "all" else max(free_at.get(a, 0), free_at.get("all", 0), now)
        end = block + 2 * 60 + med
        free_at[a] = end
        queued.append(row(n, a, end, t))
    return running, start, queued, waiting

def pc():
    try:
        raw = urllib.request.urlopen(S.FEED, timeout=20).read().decode().splitlines()
        ev = [e for e in map(json.loads, filter(str.strip, raw)) if e.get("event") == "message"]
        if not ev: return ["no status post in 12 h"]
        b = json.loads(ev[-1]["message"])
    except Exception as e:
        return [f"feed unreadable here ({type(e).__name__}): WebFetch {S.FEED}"]
    out = [f"last post {S.et(ev[-1]['time'])}, ver {b.get('ver')}, flags {b.get('flags')}",
           "needsPc: " + (json.dumps(b["needsPc"])[:1500] if b.get("needsPc") else "none"),   # whole: holds the sign-in URL
           "updateIssue: " + (cut(str(b.get("issue")), 300) if b.get("issue") else "none")]
    if b.get("post"): out.append("post: " + cut(str(b["post"]), 200))
    return out

def main():
    peek = "--peek" in sys.argv
    shallow = git("rev-parse", "--is-shallow-repository").stdout.strip() == "true"
    f = git("fetch", "-q", *(["--depth=300"] if shallow else []), "origin", "+refs/heads/main:refs/remotes/origin/main")
    if f.returncode: print("WARNING: fetch failed, this is the local copy: " + cut(f.stderr, 200))
    # lane.sh note edits start from main: bring a clean checkout up to it
    if not git("status", "--porcelain").stdout.strip(): git("merge", "-q", "--ff-only", "origin/main")
    S.REF = "origin/main"
    head = git("rev-parse", "origin/main").stdout.strip()
    sec = S.sections(git("show", "origin/main:degoog/wip/NEXT.md").stdout)
    old = None
    if not git("fetch", "-q", "--depth=1", "origin", SEEN).returncode:
        o = git("show", "FETCH_HEAD:degoog/wip/NEXT.md")
        if not o.returncode: old = S.sections(o.stdout).get("Lane log", [])
    out = []
    for k, n in (("Needs Alex", 600), ("Answers for Alex", 900), ("Brainstorm for Alex", 1200)):
        rows = [cut(l, n) for l in sec.get(k, []) if l.startswith("- ")]
        out += [f"## {k}"] + (rows or ["none"])
    now, log = time.time(), S.lane_log(sec.get("Lane log", []))
    opens = S.tasks(sec.get("Open", []))
    alive = S.live_claims(opens)
    live = {}
    for n, t in opens:
        if n in alive:
            m = re.match(r"\[claimed ([^\]]+)\]", t)
            live[n] = (m and S.parse_utc(m.group(1))) or alive[n]
    med = S.median_run(log)
    recent = {int(x) for ts, _, _, rest, _ in log if ts and now - ts < 15 * 60 and "next:" in rest
              for x in re.findall(r"\d+", rest.split("next:")[-1].split("(")[0])}
    running, start, queued, waiting = plan(opens, live, med, recent, now)
    out += [f"## Running (median run {round(med / 60)} min)"] + (running or ["none"])
    out += ["## Start now"] + (start or ["none"])
    if queued: out += ["## Queued"] + queued[:8] + ([f"(+{len(queued) - 8} more)"] if len(queued) > 8 else [])
    if waiting: out.append("Waiting on data: " + ", ".join(waiting))
    out += ["## Since last control reply" + (" (no mark yet: newest only)" if old is None else "")]
    out += shipped(sec.get("Lane log", []), old) or ["nothing"]
    out += ["## PC"] + pc()
    print("\n".join(out))
    if not peek and head:
        p = git("push", "-q", "origin", f"{head}:refs/heads/{SEEN}")
        if p.returncode: print("(mark not moved: " + cut(p.stderr, 150) + ")")

if __name__ == "__main__":
    main()
