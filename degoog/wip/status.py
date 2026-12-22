#!/usr/bin/env python3
"""Zero-token status page (NEXT task 66): writes STATUS.md from NEXT.md, git and the status feed.
Run by .github/workflows/degoog-status.yml on every push to main (no Claude involved), which publishes it on the
`degoog-status` branch (task 143: no longer committed to main). Stdlib only.
  python3 degoog/wip/status.py [--out FILE] [--no-net]   (from the repo root; times: est.py)"""
import json, os, re, subprocess, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import est as E
import feedverify as FV
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo

ROOT = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True).stdout.strip() or "."
NEXT = f"{ROOT}/degoog/wip/NEXT.md"
TOPIC = "degoog-ct-status-8ad2948359f5"
FEED = f"https://ntfy.sh/{TOPIC}/json?poll=1&since=12h"
# task 65: lane chats get 403 on ntfy.sh, so the PC's probe measurements (probe.m75, m134, on the main topic or the
# -stats parts) are copied here (STATUS.md "## Measurements"); lanes can also read the feed directly (ntfy.sh is allowed).
STATS = "https://ntfy.sh/degoog-ct-status-8ad2948359f5-stats/json?poll=1&since=12h"
ET = ZoneInfo("America/New_York")
STALE = 30 * 60

def sh(*a):
    return subprocess.run(a, capture_output=True, text=True, cwd=ROOT).stdout

def sections(text):
    out, cur = {}, None
    for ln in text.splitlines():
        if ln.startswith("## "):
            cur = ln[3:].split(" (")[0].strip(); out[cur] = []
        elif cur is not None:
            out[cur].append(ln)
    return out

def tasks(lines):
    res, cur = [], None
    for ln in lines:
        m = re.match(r"^(\d+)\. (.*)", ln)
        if m: cur = [int(m.group(1)), m.group(2)]; res.append(cur)
        elif cur and ln.startswith("   "): pass
    return res

def plain(s, n=150):
    s = re.sub(r"\[(claimed|wait|area|small)[^\]]*\]\s*", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0] + "…"

def et(ts):
    return datetime.fromtimestamp(ts, ET).strftime("%a %H:%M ET")

def parse_utc(s):
    for f in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M"):
        try: return datetime.strptime(s, f).replace(tzinfo=timezone.utc).timestamp()
        except ValueError: pass

def lane_log(lines):
    res = []
    for ln in lines:
        m = re.match(r"^- (\d{4}-\d\d-\d\d \d\d:\d\d) (?:UTC )?(.*?): (done|blocked|waiting)(.*)$", ln)
        if m: res.append((parse_utc(m.group(1)), m.group(2), m.group(3), m.group(4), ln))
    return res

def live_claims(tlist):
    now, res = time.time(), {}
    for n, t in tlist:
        m = re.match(r"\[claimed (\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)\]", t)
        if m and (c := parse_utc(m.group(1))) and now - c < STALE: res[n] = c
    # one fetch for every lane branch (was one per branch: 88 branches = ~55 s a control check)
    sh("git", "fetch", "-q", "--depth=1", "--prune", "origin", "+refs/heads/lane-t*:refs/remotes/lanes/lane-t*")
    for rec in sh("git", "for-each-ref", "--format=%(refname)%00%(committerdate:unix)%00%(contents)%01", "refs/remotes/lanes").split("\x01"):
        p = rec.strip().split("\0")
        m = len(p) == 3 and re.search(r"lane-t(\d+)$", p[0])
        if m and p[1].isdigit() and "released" not in p[2][:60] and now - int(p[1]) < STALE:
            res.setdefault(int(m.group(1)), int(p[1]))
    return res

def lane_state(n, text, since):
    """what est.py needs of live task n: the `Est: ` line of its last beat (if from this claim), else just its claim time"""
    r = sh("git", "log", "-1", "--format=%ct%x00%B", f"refs/remotes/lanes/lane-t{n}", "--").split("\0")
    if len(r) == 2 and int(r[0]) >= since - 5 and (m := re.search(r"^Est: (\{.*\})$", r[1], re.M)):
        try: st = json.loads(m.group(1)); st["s"] + 0; return st
        except (ValueError, KeyError, TypeError): pass
    return {"s": since, "c": E.klass(text), "ev": []}

JOB_STALE = 12 * 3600

def job_dead(b, post_ts):
    """task 138/144, shared by ctl.py and STATUS.md: the newest PC-job stamp in a signed post (job.at = its last
    needs.json write, UTC; job.lanes lines, PC local time) more than 12 h older than the post = dead job (Dec 11-19:
    job.ps1 failed to parse for 8 days while degoog kept posting). None = alive, else (since_ts or None, why)."""
    j = b.get("job") if isinstance(b, dict) and isinstance(b.get("job"), dict) else {}
    ts = []
    try: ts.append(datetime.fromisoformat(str(j.get("at", ""))[:19] + "+00:00").timestamp())
    except ValueError: pass
    for l in j.get("lanes") or []:
        m = re.match(r"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)", str(l))
        if m: ts.append(datetime.fromisoformat(m.group(1)).replace(tzinfo=ET).timestamp())
    if ts and post_ts - max(ts) <= JOB_STALE: return None
    if not ts: return None, "the post has no PC-job stamp (job.at, job.lanes)"
    return max(ts), f"its newest stamp ({et(max(ts))}) is {round((post_ts - max(ts)) / 3600)} h older than the post"

def raw_msgs(url):
    raw = urllib.request.urlopen(url, timeout=20).read().decode().strip().splitlines()
    return [e for e in (json.loads(x) for x in raw if x.strip()) if e.get("event") == "message"]

def msgs(url, topic):
    """(signed time, body) of the posts the PC signed (task 111, audit B2: the topics are public, anyone can post).
    Unsigned, wrong-key, stale or no pinned key at all = dropped; the body is never read from them."""
    pub = FV.pinned()
    if not pub: return []
    out = []
    for e in raw_msgs(url):
        r = FV.check(topic, e.get("message", ""), pub)
        if not r: continue
        try: out.append((r[2], json.loads(r[0])))
        except Exception: out.append((r[2], {}))
    return sorted(out, key=lambda x: x[0])

def meas(bodies):
    """probe.m* from feed bodies, oldest first; later posts win, a part's entries merge (statusSplit splits big values)."""
    m = {}
    for b in bodies:
        p = b.get("probe") if isinstance(b, dict) else None
        if not isinstance(p, dict): continue
        for k, v in p.items():
            if re.fullmatch(r"m\d+", k): o = m.get(k); m[k] = {**o, **v} if isinstance(v, dict) and isinstance(o, dict) and o.get("v") == v.get("v", o.get("v")) else v
    return m

def feed(no_net):
    if no_net: return None
    try:
        evs = msgs(FEED, TOPIC)
        if not evs: return {}
        t, body = evs[-1]
        f = {"time": t, "ver": body.get("ver"), "needsPc": body.get("needsPc"), "prog": body.get("prog"), "dead": job_dead(body, t)}
        try: st = msgs(STATS, TOPIC + "-stats")
        except Exception: st = []
        f["meas"] = meas([b for _, b in sorted(evs + st, key=lambda x: x[0])])
        return f
    except Exception:
        return {"err": True}

def build(no_net=False):
    text = open(NEXT, encoding="utf-8").read()
    sec = sections(text)
    log = lane_log(sec.get("Lane log", []))
    opens = tasks(sec.get("Open", []))
    area_of = lambda t: (re.search(r"\[area: ([^\]]+)\]", t) or [0, "other"])[1]
    L = ["# degoog status", "", f"Updated {et(time.time())} (made by GitHub on every push to main, no Claude, zero tokens).", ""]
    f = feed(no_net)
    need = [l[2:] for k in ("Needs Alex", "Answers for Alex") for l in sec.get(k, []) if l.startswith("- ")]
    # task 144: the PC's last post under the Updated line, and a dead PC job / silent PC on top of Needs you
    if f is None: pass
    elif f.get("err"): L += ["PC: status feed could not be read just now.", ""]
    elif not f:
        L += ["PC: no signed post in the last 12 hours.", ""]
        need.insert(0, "The PC has stopped posting: no signed status post in the last 12 hours (PC off, asleep, or degoog not running). Check the PC.")
    else:
        L += [f"PC last posted {et(f['time'])}" + (f", version {f['ver']}." if f.get("ver") else "."), ""]
        if f.get("dead"):
            since, why = f["dead"]
            need.insert(0, ("The PC job stopped" + (f" since {et(since)}" if since else "") + f": {why}. degoog still runs, but no "
                            "installs or lanes start. Check the PC job's last run (scheduled task off or erroring)."))
    L += ["## Needs you", ""]
    if need:
        for l in need: L.append(f"- {plain(l, 400)}")
    else: L.append("Nothing.")
    L += ["", "## Running now", ""]
    live = {n: c for n, c in live_claims(opens).items() if any(k == n for k, _ in opens)}
    if live:
        rows = E.load()
        for n, c in sorted(live.items(), key=lambda x: -x[1]):
            t = next((t for k, t in opens if k == n), "")
            L.append(f"- Task {n}: {plain(t, 110)}. Started {et(c)}, {E.words(lane_state(n, t, c), time.time(), rows)} (as of this update).")
    else: L.append("Nothing running.")
    L += ["", "## Queued next", ""]
    q = [(n, t) for n, t in opens if n not in live and "[claimed" not in t]
    by = {}
    for n, t in q: by.setdefault(area_of(t), []).append((n, t))
    if q:
        for a, ts in sorted(by.items()):
            for n, t in ts:
                w = "waiting" if "[wait:" in t else "ready"
                L.append(f"- **{a}** · task {n} ({w}): {plain(t, 110)}")
    else: L.append("Nothing queued.")
    L += ["", "## Shipped (newest first)", ""]
    done = [x for x in log if x[2] == "done" and re.search(r"\bv\d+", x[3])][-8:]
    done.sort(key=lambda x: -(x[0] or 0))
    for ts, who, _, rest, _ in done:
        v = re.search(r"\bv\d+", rest).group(0)
        note = re.sub(r"^[^(]*\(", "", rest.split(" ; next")[0]).rstrip(")") if "(" in rest else ""
        note = re.sub(r"\s*\(cost [^)]*\)?", "", note).rstrip(") ")
        L.append(f"- {et(ts)} · {v} · {plain(who, 60)}: {plain(note, 200)}")
    if not done: L.append("Nothing yet.")
    L += ["", "## PC", ""]
    if f is None: L.append("Not checked.")
    elif f.get("err"): L.append("Status feed could not be read just now.")
    elif not f: L.append("No post on the status feed in the last 12 hours.")
    else:
        L.append(f"Last status post {et(f['time'])}" + (f", version {f['ver']}." if f.get("ver") else "."))
        if f.get("needsPc"): L.append(f"PC note: {plain(json.dumps(f['needsPc']), 300)}")
        for p in E.probes(f.get("prog"), f["time"], time.time()): L.append(f"Measuring job {p}")
        if f.get("meas"):
            L += ["", "## Measurements", "", "The PC's own probe sets (feed `probe.m*`, for lanes that can't read the feed).", ""]
            for k, v in sorted(f["meas"].items()): L.append(f"- probe.{k}: `{json.dumps(v, separators=(',', ':'))[:1500]}`")
    return "\n".join(L) + "\n"

if __name__ == "__main__":
    a = sys.argv[1:]
    out = a[a.index("--out") + 1] if "--out" in a else f"{ROOT}/degoog/STATUS.md"
    s = build("--no-net" in a)
    open(out, "w", encoding="utf-8").write(s)
