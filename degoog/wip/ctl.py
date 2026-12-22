#!/usr/bin/env python3
"""degoog control start (task 97): one compact print instead of reading NEXT.md, git log, the feed by hand.
"Since last reply" = Lane log lines added after the commit branch `control-seen` points at; a run moves it to main."""
import json, os, re, subprocess, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import est as E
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
        v = re.search(r"\bv\d+", rest)
        note = re.sub(r"\(cost [^)]*\)", "", rest.split(" ; next")[0])
        note = re.sub(r"^\s*:?\s*(v\d+)?\s*", "", note).strip()
        if note.startswith("(") and note.endswith(")"): note = note[1:-1]
        out.append(cut(f"{S.et(ts)} {cut(who, 40)}: {kind} {v.group(0) if v else ''} {cut(note, 220)}", 320))
    return out

def plan(opens, live, states, rows, recent, now, paused=False):
    """running / start now / queued behind an area / waiting. `live` = {task: claim time}; one live lane per area,
    area `all` runs alone (lane.sh next_task); `recent` = tasks a Lane log line < 15 min old names (PC may start them).
    Times: est.py on measured runs; None = unknown, and so is everything queued behind it."""
    area = lambda t: (re.search(r"\[area: *([^\] ]+)", t) or [0, "-"])[1]
    free_at, busy, running, start, queued, waiting = {}, set(), [], [], [], []
    row = lambda n, a, when, t: f"{n} [{a}] {when}: {cut(S.plain(t, 50), 50)}"
    by = lambda end, tail="": f"done by about {S.et(end)}{tail}" if end else "finish time unknown"
    late = lambda xs: None if None in xs else max(xs, default=now)
    takes = lambda t: f"takes about {max(1, round(g / 60))} min once started" if (g := E.guess(E.klass(t), rows)) else "takes unknown time"   # task 156: no clock time
    after = lambda start, t: start + g if start and (g := E.guess(E.klass(t), rows)) else None
    for n, t in opens:
        if n in live:
            a = area(t); st = states[n]; x = E.estimate(st, now, rows)
            busy.add(a); free_at.setdefault(a, []).append(x and x["end"])
            running.append(row(n, a, E.words(st, now, rows), t))
    held, planned = [], set()   # planned: areas busy only because a not yet running task is queued there
    for n, t in opens:
        if n in live: continue
        if "[wait:" in t: waiting.append(str(n)); continue
        if re.search(r"\[needs: *pc", t): waiting.append(f"{n} (needs: pc, the PC job runs it)"); continue
        a = area(t)
        if "all" in busy or (a == "all" and busy) or (a != "-" and a in busy): held.append((n, a, t)); continue
        end = after(now, t)
        busy.add(a); planned.add(a); free_at.setdefault(a, []).append(end)
        if paused:
            if n in recent: queued.append(row(n, a, takes(t), t) + " (just named startable: the PC may be starting it, leave it)")
            else: start.append(row(n, a, takes(t), t))
            continue
        if n in recent: queued.append(row(n, a, by(end), t) + " (just named startable: the PC may be starting it, leave it)")
        else: start.append(row(n, a, by(end, " if started now"), t))
    for n, a, t in held:   # starts when its area frees
        block = late(sum(free_at.values(), []) if a == "all" else free_at.get(a, []) + free_at.get("all", []))
        end = after(block, t)
        free_at.setdefault(a, []).append(end)
        # behind a task that is not running yet (or paused): how long only, never a clock time
        behind = paused or bool(planned) if a == "all" else paused or a in planned or "all" in planned
        queued.append(row(n, a, takes(t) if behind else by(end), t))
        if behind: planned.add(a)
    return running, start, queued, waiting

def job_stale(b, post_ts):
    """task 138: the dead-PC-job line for Needs Alex; the check itself is status.job_dead (task 144: one copy)."""
    d = S.job_dead(b, post_ts)
    if not d: return None
    return (f"!! PC JOB LOOKS DEAD: {d[1]}; degoog runs but no installs, lanes or needs reach it. Check the job's last-run on the PC "
            "(parse error? scheduled task off?); if no lane can fix it now, add a Needs Alex line in NEXT.md")

# Task 153: reports Alex saved with Fix now unchecked wait on the degoog server (no Claude run); the signed status feed
# carries their id, kind and note only (`bs`), shown under "Brainstorm for Alex" to talk through. One is cleared by
# putting its id in files/fixed.json ("-" value when nothing gets built) in the PR that handles it, or after 30 days.
def bs_rows(bs):
    return [cut(f"?? ⚑{x.get('id')}" + (f" [{x['kind']}]" if x.get("kind") else "") + ": " + (str(x.get("note") or "").strip() or "(no note)"), 340)
            for x in (bs if isinstance(bs, list) else []) if isinstance(x, dict)]

# Task 168: reports a reports chat could not finish (blocked, no answer, no trace 60 min after the send) come in the feed's
# `st` (id, kind, note only). Each not yet queued (no ⚑id in NEXT.md) or handled (no key in fixed.json, both at main)
# prints with the lane.sh add line control runs; the task is [needs: pc] so the lane reads the full report through the
# PC (degoog's flags store there), never through a public post.
def st_rows(st, next_txt="", fixed_txt=""):
    out = []
    for x in (st if isinstance(st, list) else []):
        if not isinstance(x, dict) or not str(x.get("id", "")).isdigit(): continue
        i = str(x["id"])
        if re.search(rf"⚑{i}(?!\d)", next_txt or "") or re.search(rf'"{i}"\s*:', fixed_txt or ""): continue
        note = re.sub(r"[\"`$\\]", "'", " ".join(str(x.get("note") or "").split()))[:200] or "(no note)"
        kind = f" [{x['kind']}]" if re.fullmatch(r"[a-z]{1,12}", str(x.get("kind") or "")) else ""
        out.append(f"!? ⚑{i}{kind}: {note} -> sh degoog/wip/lane.sh add \"[needs: pc] ⚑{i}{kind} stuck report: {note}. "
                   f"Full report: on the PC (degoog's flags store), never a public post; handled = {i} in files/fixed.json\"")
    return out

def pc():
    # task 111 (audit B2): the feed is public, so only posts signed by the PC's pinned key (FEED-PUB.md) are believed
    try:
        evs = S.raw_msgs(S.FEED)
    except Exception as e:
        return [f"feed unreadable here ({type(e).__name__}): WebFetch {S.FEED}"]
    pub = S.FV.pinned()
    if not pub:
        keys = S.FV.signers(S.TOPIC, [e.get("message", "") for e in evs])
        if len(keys) == 1:
            return [f"feed key not pinned yet: run `sh lane.sh note \"pin the feed key\"` after writing the line `feed-pub: {keys[0]}` "
                    "into degoog/wip/FEED-PUB.md (one PR); until then the PC's feed is NOT trusted and not shown"]
        return [f"feed key not pinned and {len(keys)} different signers seen: not trusted, nothing shown. Needs Alex line in NEXT.md ('feed has several keys')"
                if keys else "no signed status post in 12 h (the PC has not posted since the signing update, or the feed is down)"]
    posts = sorted(((r[2], r[0]) for r in (S.FV.check(S.TOPIC, e.get("message", ""), pub) for e in evs) if r))
    junk = len(evs) - len(posts)
    if not posts:
        return [f"no signed status post in 12 h ({junk} unsigned/forged/stale post(s) ignored)" if junk else "no status post in 12 h"]
    try: b = json.loads(posts[-1][1])
    except Exception: return ["last signed post unreadable"]
    out = [f"last post {S.et(posts[-1][0])}, ver {b.get('ver') or 'unknown'}, flags {b.get('flags', 'unknown')}" + (f" ({junk} unsigned/forged post(s) ignored)" if junk else ""),
           "needsPc: " + (json.dumps(b["needsPc"])[:1500] if b.get("needsPc") else "none"),   # whole: holds the sign-in URL
           "updateIssue: " + (cut(str(b.get("issue")), 300) if b.get("issue") else "none")]
    if b.get("post"): out.append("post: " + cut(str(b["post"]), 200))
    out += bs_rows(b.get("bs"))
    out += st_rows(b.get("st"), git("show", "origin/main:degoog/wip/NEXT.md").stdout, git("show", "origin/main:degoog/wip/files/fixed.json").stdout)
    out += ["measuring job " + p for p in E.probes(b.get("prog"), posts[-1][0], time.time())]
    d = job_stale(b, posts[-1][0])
    return ([d] if d else []) + out

def main():
    peek = "--peek" in sys.argv
    shallow = git("rev-parse", "--is-shallow-repository").stdout.strip() == "true"
    f = git("fetch", "-q", *(["--depth=300"] if shallow else []), "origin", "+refs/heads/main:refs/remotes/origin/main")
    if f.returncode: print("WARNING: fetch failed, this is the local copy: " + cut(f.stderr, 200))
    # lane.sh note edits start from main: bring a clean checkout up to it
    if not git("status", "--porcelain").stdout.strip(): git("merge", "-q", "--ff-only", "origin/main")
    head = git("rev-parse", "origin/main").stdout.strip()
    sec = S.sections(git("show", "origin/main:degoog/wip/NEXT.md").stdout)
    old = None
    if not git("fetch", "-q", "--depth=1", "origin", SEEN).returncode:
        o = git("show", "FETCH_HEAD:degoog/wip/NEXT.md")
        if not o.returncode: old = S.sections(o.stdout).get("Lane log", [])
    out, pcl = [], pc()
    for k, n in (("Needs Alex", 600), ("Answers for Alex", 900), ("Brainstorm for Alex", 1200)):
        rows = [cut(l, n) for l in sec.get(k, []) if l.startswith("- ")]
        if k == "Needs Alex": rows = [l for l in pcl if l.startswith("!! ")] + rows   # task 138: a dead PC job shows on top
        if k == "Brainstorm for Alex": rows = [l[3:] for l in pcl if l.startswith("?? ")] + rows   # task 153: from the feed
        out += [f"## {k}"] + (rows or ["none"])
        if k == "Needs Alex":
            st = [l[3:] for l in pcl if l.startswith("!? ")]
            if st: out += ["## Stuck reports: add as tasks now"] + st
    now, log = time.time(), S.lane_log(sec.get("Lane log", []))
    opens = S.tasks(sec.get("Open", []))
    alive = S.live_claims(opens)
    live = {}
    for n, t in opens:
        if n in alive:
            m = re.match(r"\[claimed ([^\]]+)\]", t)
            live[n] = (m and S.parse_utc(m.group(1))) or alive[n]
    rows = E.load(git("show", "origin/main:degoog/wip/times.jsonl").stdout)
    texts = dict(opens); states = {n: S.lane_state(n, texts[n], c) for n, c in live.items()}
    recent = {int(x) for ts, _, _, rest, _ in log if ts and now - ts < 15 * 60 and "next:" in rest
              for x in re.findall(r"\d+", rest.split("next:")[-1].split("(")[0])}
    pz = git("show", "origin/main:degoog/wip/PAUSED.md")
    running, start, queued, waiting = plan(opens, live, states, rows, recent, now, paused=not pz.returncode)
    out += [f"## Running ({E.score(rows)})"] + (running or ["none"])
    # task 150: degoog/wip/PAUSED.md on main = nothing starts (the PC job and this chat); 'run' deletes it
    if not pz.returncode:
        out.insert(0, f"PAUSED since {cut(pz.stdout.strip().splitlines()[0] if pz.stdout.strip() else '?', 80)}: no lane starts, reports wait. Alex's 'run' resumes")
        queued, start = start + queued, []
    out += ["## Start now"] + (start or ["none"])
    if queued: out += ["## Queued"] + queued[:8] + ([f"(+{len(queued) - 8} more)"] if len(queued) > 8 else [])
    if waiting: out.append("Waiting on data: " + ", ".join(waiting))
    out += ["## Since last control reply" + (" (no mark yet: newest only)" if old is None else "")]
    out += shipped(sec.get("Lane log", []), old) or ["nothing"]
    out += ["## PC"] + [l for l in pcl if not l.startswith(("?? ", "!? "))]
    print("\n".join(out))
    if not peek and head:
        p = git("push", "-q", "origin", f"{head}:refs/heads/{SEEN}")
        if p.returncode: print("(mark not moved: " + cut(p.stderr, 150) + ")")

if __name__ == "__main__":
    main()
