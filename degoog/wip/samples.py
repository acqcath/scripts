"""Task 158: which meaning each real result of 12 multi-meaning names is about, read from the PC's -stats feed
(server/21d-means.js). Task 154's samples and task 162's reads (the small models' probes) were removed in task 280.
  python3 samples.py --means    12 multi-meaning names, each real result with its closest meaning (add a name for one, --json for every cosine)"""
import base64, gzip, json, os, sys

def posts():
    """the PC's signed numbers of the last 12 h, oldest first: [(n, body)] (checked by ../runner.js)"""
    import subprocess
    r = subprocess.run(["bun", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "runner.js"), "stats"], capture_output=True, text=True, encoding="utf-8")
    return [(n, json.loads(l)) for n, l in enumerate(r.stdout.splitlines()) if l.startswith("{")]

def sets(posts, key="sm"):
    """newest complete set of parts among [(ts, body)], or None"""
    by = {}
    for _, b in posts:
        if isinstance(b, dict) and b.get(key) and b.get("z"): by.setdefault((b[key], b["of"]), {})[b["i"]] = b["z"]
    for (sm, of), p in sorted(by.items(), reverse=True):
        if len(p) == of: return json.loads(gzip.decompress(base64.b64decode("".join(p[i] for i in range(1, of + 1)))))
    return None

def means(d, only=""):
    L = [f"meanings {d['at'][:16]} UTC; per result: tab, WOULD DROP = today's filter; then, for today's instruction (a) and the task one (b): closest meaning (or name / kind), its cosine x 1000, the gap to the next meaning"]
    for q, s in d["sets"].items():
        if only and only != q: continue
        n, m = len(s["alts"]), [f"m{i}" for i in range(len(s["alts"]))] + ["name"] + ["kind: " + k for k in d["kinds"]]
        L += ["", f"## {q}  (vectors {s['ms']} ms)"] + [f"  m{i} {c} = {w} ({t})" for i, (_, t, w, c) in enumerate(s["alts"])]
        def top(v):
            o = sorted(range(len(v)), key=lambda i: -v[i]); b = sorted(v[:n], reverse=True)
            return f"{m[o[0]]} {v[o[0]]}, best m{v.index(b[0])} {b[0]} gap {b[0] - b[1]}"
        L += [f"- {r['k']}{' WOULD DROP' if r.get('x') else ''} a[{top(s['a'][i])}] b[{top(s['b'][i])}] {r['t']} | {r['s']} | {r['u']}" for i, r in enumerate(s["rs"])]
    return "\n".join(L)

if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] != ["--means"]: sys.exit(__doc__)
    d = sets(posts(), "mn")
    sys.exit(print(json.dumps(d) if a[1:] == ["--json"] else means(d, " ".join(a[1:]))) if d else "no complete set in the last 12 h (state: probe.m158 on the feed)")
