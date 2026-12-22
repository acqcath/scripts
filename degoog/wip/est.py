#!/usr/bin/env python3
"""Task time estimates from measured runs (task 155). Never a constant: under MIN real cases a time is None = "unknown".
times.jsonl = the last 60 finished tasks, one row each, written and trimmed by release.sh (`est.py finish`):
  t task, v release, c class (small/normal), m model, s start, e end, rel release.sh length (s),
  waits [[at, kind, s]] (restart, usage limit, stall, other release: kept out of the averages), e0 first estimate (min,
  total), half total estimated at the half-way point (min), says [[said min to release.sh, what it was]], chk check.sh
  runs, why = the measured cause when e0 was off by over 10%. Rows without e0 = history from before v391 (git + PR times).
A running lane keeps {s, c, ev, e0} in .git/lane-est; lane.sh beat carries it as the `Est: ` line of lane-tN's commit.
Lane side (lane.sh, release.sh, check.sh call it):  est.py claim CLASS [old-Est-line last-beat] | say MIN | stage NAME | finish vNNN"""
import glob, json, os, re, subprocess, sys, time
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, "times.jsonl")
KEEP, LAST, MIN = 60, 30, 5   # rows kept, rows a number rests on, fewest real cases for any number
GAP = 600                     # no transcript entry for this long, outside a tool call = a wait

def load(text=None):
    if text is None:
        try: text = open(FILE, encoding="utf-8").read()
        except OSError: return []
    rows = {}
    for l in text.splitlines():
        try: r = json.loads(l); rows[(r["t"], r["v"])] = r
        except (ValueError, KeyError, TypeError): pass   # a union merge can repeat a row: the later one counts
    return sorted(rows.values(), key=lambda r: r["e"])[-KEEP:]

mid = lambda xs: sorted(xs)[len(xs) // 2] if len(xs) >= MIN else None
waited = lambda ws, a=0, b=9e12: sum(w[2] for w in ws or [] if a <= w[0] <= b)
active = lambda r: r["e"] - r["s"] - waited(r.get("waits"))
rels = lambda rows: [r["rel"] for r in rows if r.get("rel")][-LAST:]

def alike(rows, c):
    same = [r for r in rows if r["c"] == c][-LAST:]
    return same if len(same) >= MIN else rows[-LAST:]

def left(xs, gone):
    """(p20, median, p80) still to go after `gone`, from the past cases that ran longer than that; None = too few"""
    x = sorted(v for v in xs if v > gone)
    return tuple(x[min(len(x) - 1, int(len(x) * q))] - gone for q in (.2, .5, .8)) if len(x) >= MIN else None

def estimate(st, now, rows):
    """{end, lo, hi (epoch s, always ahead of now), why} or None = finish time unknown"""
    ev = [x for x in st.get("ev", []) if x[0] <= now]
    waits = [[x[0], x[2], x[3]] for x in ev if x[1] == "wait"]
    stage = next((x for x in reversed(ev) if x[1] in ("release", "work")), None)
    say = next((x for x in reversed(ev) if x[1] == "say"), None)
    r, why = None, ""
    if stage and stage[1] == "release":
        r, why = left(rels(rows), now - stage[0]), f"releasing since {hm(stage[0])}"
    elif say and mid(rels(rows)):
        gone, m, rel = now - say[0] - waited(waits, say[0]), say[2] * 60, mid(rels(rows))
        past = [a / b for row in rows for b, a in row.get("says") or [] if b > 0][-LAST:]
        if len(past) >= MIN:
            r = left(past, gone / m)
            r = r and tuple(x * m + rel for x in r)
        elif gone < m: r = (m - gone + rel,) * 3
        why = f"the lane counted {say[2]:g} min to its release at {hm(say[0])}" + ("" if len(past) >= MIN else " (its counts are not proven yet)")
    if not r and not (stage and stage[1] == "release"):
        gone = now - st["s"] - waited(waits)
        h = [active(x) for x in alike(rows, st["c"])]
        r = left(h, gone)
        n = sum(x <= gone for x in h)
        why = f"already longer than {n} of the last {len(h)} alike" if n else ""
    if waits: why = f"{waits[-1][1]} cost {round(waited(waits) / 60)} min" + (", " + why if why else "")
    return {"lo": now + r[0], "end": now + r[1], "hi": now + r[2], "why": why} if r else None

def hm(ts):
    from datetime import datetime
    from zoneinfo import ZoneInfo
    return datetime.fromtimestamp(ts, ZoneInfo("America/New_York")).strftime("%a %H:%M ET")

def words(st, now, rows):
    """what Alex reads: done-by, range, and why it moved from the first estimate"""
    x = estimate(st, now, rows)
    if not x: return "finish time unknown (too few past runs this long)"
    s = f"done by {hm(x['end'])}"
    if x["hi"] - x["lo"] >= 60: s += f" (range {hm(x['lo'])[4:9]}-{hm(x['hi'])[4:]})"
    if st.get("e0"):
        first = st["s"] + st["e0"] * 60
        if abs(x["end"] - first) > 6 * st["e0"]: s += f", moved from {hm(first)[4:]}: {x['why'] or 'time passed'}"
    return s

def guess(c, rows):
    """seconds a not yet started task of this class takes (median) or None"""
    return mid([active(r) for r in alike(rows, c)])

klass = lambda text: "small" if "[small]" in text else "normal"

def score(rows):
    """how good the half-way estimates were, on tasks that recorded one"""
    m = [(abs(r["half"] * 60 - (r["e"] - r["s"])) / (r["e"] - r["s"]) if r["half"] else 9, r["e"] - r["s"]) for r in rows if "half" in r]
    if not m: return "Estimates: accuracy not measured yet (no finished task has recorded one)"
    f = lambda x: f"{sum(e <= .1 for e, _ in x)} of {len(x)}"
    big = [x for x in m if x[1] > 1800]
    return f"Estimates from half-way within 10%: {f(m)} tasks" + (f", {f(big)} over 30 min" if big else ", none over 30 min yet") + " (goal: most)"

def probes(prog, posted, now):
    """PC measuring jobs in the feed's newest post: [text]. The rate is what the PC itself saw since `since`; none yet, or
    the time it gave has passed with no newer post = unknown."""
    out = []
    for k, x in sorted((prog if isinstance(prog, dict) else {}).items()):
        try: d, n, since, start = x
        except (TypeError, ValueError): continue
        end = posted + (n - d) * (posted - since / 1000) / (d - start) if d > start and posted > since / 1000 else 0
        out.append(f"{k}: {d} of {n} at {hm(posted)}, " + (f"done by {hm(end)}" if end > now else "finish time unknown"))
    say = prog.get("say") if isinstance(prog, dict) else None   # v393: what each bigger model does or waits for
    return out + [f"{m}: {t}" for m, t in (say if isinstance(say, dict) else {}).items()]

def stalls(start, root=None):
    """[[at, kind, s]] from this chat's own transcript: silent gaps that were not a running tool call"""
    fs = glob.glob(os.path.join(root or os.path.expanduser("~/.claude/projects"), "*", "*.jsonl"))
    if not fs: return []
    from datetime import datetime
    out, last, tool, lim = [], None, False, False
    for l in open(max(fs, key=os.path.getmtime), errors="replace"):
        try: d = json.loads(l); t = datetime.fromisoformat(d["timestamp"].replace("Z", "+00:00")).timestamp()
        except (ValueError, KeyError, TypeError, AttributeError): continue
        if d.get("type") not in ("user", "assistant"): continue
        if last and last >= start and t - last > GAP and not tool: out.append([int(t), "usage limit" if lim else "stall", int(t - last)])
        c = (d.get("message") or {}).get("content")
        tool = d["type"] == "assistant" and isinstance(c, list) and any(isinstance(b, dict) and b.get("type") == "tool_use" for b in c)
        lim = bool(d.get("isApiErrorMessage")) and "limit" in json.dumps(c).lower()
        last = t
    return out

def cause(r, st, steps, rows):
    """why the first estimate was off by over 10%, from the numbers; steps = [(epoch, save note)]"""
    d = r["e"] - r["s"]
    if not st.get("e0") or abs(d - st["e0"] * 60) <= .1 * st["e0"] * 60: return ""
    mn = lambda s: f"{s / 60:.0f} min"
    h = alike(rows, r["c"]); up = d > st["e0"] * 60
    urel, uwork = mid(rels(rows)), mid([active(x) - x["rel"] for x in h if x.get("rel")])
    over = [(w[2], f"{w[1]} {mn(w[2])}") for w in r["waits"]] if up else []
    work = active(r) - (r["rel"] or 0)
    if r["rel"] and urel: over.append(((r["rel"] - urel) * (1 if up else -1), f"release took {mn(r['rel'])}, usually {mn(urel)}"))
    if uwork is not None: over.append(((work - uwork) * (1 if up else -1), "work"))
    if not over or max(over)[0] <= 0: return "no stage stands out"
    why = max(over)[1]
    bad = sum(x[1] == "check-failed" for x in st["ev"])
    if why != "work": return why + (f"; check.sh failed {bad}x" if bad and why.startswith("release") else "")
    why = f"work took {mn(work)}, usually {mn(uwork)}"
    tries = sum(x[1] == "release" for x in st["ev"]) - 1
    if up and (tries > 0 or bad): why += f"; {tries} failed release tries, check.sh failed {bad}x"
    elif up and steps:   # the numbers only say "work": the longest step in the lane's own words
        a = [(t - p, w) for p, (t, w) in zip([r["s"]] + [t for t, _ in steps], steps)]
        t, w = max(a); why += f"; longest step {mn(t)}: {w[:100]}"
    return why

# ---- lane side
def gd(): return subprocess.run(["git", "rev-parse", "--absolute-git-dir"], capture_output=True, text=True, cwd=HERE).stdout.strip()

def steps_of(note, start):
    from datetime import datetime, timezone
    out = []
    for l in note.splitlines():
        m = re.match(r"- (\d\d-\d\d \d\d:\d\d) (?!ack)(?:done: )?(.*)", l)
        if m:
            t = datetime.strptime(f"{time.gmtime(start).tm_year}-{m[1]}", "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).timestamp()
            if t >= start - 60: out.append((t, m[2].split("; next:")[0]))
    return out

def finish(st, v, task, now, rows, note, model):
    ev = st["ev"]; rel = next((x[0] for x in reversed(ev) if x[1] == "release"), None)
    r = {"t": task, "v": v, "c": st["c"], "m": model, "s": st["s"], "e": now, "rel": None,
         "waits": [[x[0], x[2], x[3]] for x in ev if x[1] == "wait"], "e0": st.get("e0"), "chk": sum(x[1] == "check" for x in ev)}
    if rel: r["rel"] = now - rel - waited(r["waits"], rel)
    r["says"] = [[x[2], round((rel - x[0] - waited(r["waits"], x[0], rel)) / 60, 1)] for x in ev if x[1] == "say" and rel and rel > x[0]]
    half = estimate({**st, "ev": [x for x in ev if x[1] != "wait" or x[2] == "restart"]}, st["s"] + (now - st["s"]) / 2, rows)
    r["half"] = half and round((half["end"] - st["s"]) / 60, 1)
    r["why"] = cause(r, st, steps_of(note, st["s"]), rows)
    return r

def main(a):
    f, now = os.path.join(gd(), "lane-est"), int(time.time())
    if a[0] == "claim":
        st = {"s": now, "c": a[1], "ev": []}
        try:   # taking over a dead lane: its clock goes on, the dead time is a wait
            old = json.loads(a[2]); st = {**old, "c": a[1]}; b = int(a[3]); st["ev"] += [[now, "work"], [now, "wait", "restart", now - b]]
        except (IndexError, ValueError, KeyError, TypeError): pass
        rows = load()
        if "e0" not in st:
            x = estimate(st, now, rows); st["e0"] = x and round((x["end"] - st["s"]) / 60, 1)
        json.dump(st, open(f, "w"), separators=(",", ":"))
        return print("lane: estimate: " + words(st, now, rows))
    if not os.path.exists(f): return   # a claim from before v391
    st = json.load(open(f))
    if a[0] == "say":
        m = float(a[1])
        if m > 0: st["ev"].append([now, "say", m])
    elif a[0] == "stage":
        w = a[1].split()
        st["ev"].append([now, "wait", "another release", int(w[1])] if w[0] == "other-release" else [now, w[0]])
    elif a[0] == "finish":
        d = gd(); task = int(open(os.path.join(d, "lane-claim")).read().split("|")[0]); rows = [r for r in load() if r["t"] != task or r["v"] != a[1]]
        import lanecost
        c = re.search(r"\S+ (\S+), \d+ req", lanecost.measure() or "")
        try: note = open(os.path.join(d, "lane-note")).read()
        except OSError: note = ""
        cut = [x for x in st["ev"] if x[1] == "wait"]
        st["ev"] += [[t, "wait", k, s] for t, k, s in stalls(st["s"]) if not any(w[0] - w[3] <= t <= w[0] for w in cut)]
        r = finish(st, a[1], task, now, rows, note, c[1] if c else "unknown")
        open(FILE, "w", encoding="utf-8").write("".join(json.dumps(x, separators=(",", ":"), ensure_ascii=False) + "\n" for x in (rows + [r])[-KEEP:]))
        return print(f"est: took {(r['e'] - r['s']) / 60:.0f} min, first estimate {r['e0'] if r['e0'] else 'unknown'}" + (f": {r['why']}" if r["why"] else ""))
    json.dump(st, open(f, "w"), separators=(",", ":"))

if __name__ == "__main__": main(sys.argv[1:])
