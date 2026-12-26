"""Task 154: prints what each AI model wrote for the 16 fixed public searches (server/21b-samples.js), read from the PC's
signed posts on the -stats topic (kept 12 h, posted again every 11 h for a week). From degoog/wip:
  python3 samples.py            status line + every search: its card and each model's two answers
  python3 samples.py mercury    the searches holding that word, with the 6 results the models saw
  python3 samples.py --reads    task 162: how well each bigger model read the ~200 fixed searches, and every miss (server/21c-reads.js)
  python3 samples.py --means    task 158: 12 multi-meaning names, each real result with its closest meaning (server/21d-means.js; add a name for one, --json for every cosine)
  python3 samples.py --json     the raw data
a = today's box prompt, b = the glance prompt (with the card's checked facts). "dropped" = what the box's check would hide."""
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

def ms(v): return f"{v} ms" if v else "unknown"

def show(d, word=""):
    L = [f"samples {d['at'][:16]} UTC, {d['st']}; now = {d['now']}"]
    for q in d["qs"]:
        if word and word.lower() not in q: continue
        s = d["sets"][q]; c = s.get("card")
        L += ["", f"## {q}  [{s['size']}]", "card: " + (f"{c['name']} ({c['what']}, {c['from']}): " + "; ".join(f"{k}: {v}" for k, v in c["facts"]) if c else "none")]
        if word: L += [f"  {i + 1}. {r['t']} | {r['s']} | {r['u']}" for i, r in enumerate(s["rs"])]
        for m, o in d["out"].items():
            for w in "ab":
                x = (o.get(q) or {}).get(w)
                if not x: continue
                if x.get("err"): L.append(f"- {m} {w}: ERROR {x['err']}"); continue
                L.append(f"- {m} {w} (first {ms(x.get('f'))}, total {ms(x.get('g'))}{', thought ' + str(x['rc']) + ' chars' if x.get('rc') else ''}):")
                L += ["    " + t for t in (x["t"].strip() or "(empty)").splitlines()] + ["    dropped: " + t for t in x.get("d") or []]
    return "\n".join(L)

def reads(d):
    L = [f"reading test {d['at'][:16]} UTC"] + ([] if d.get("reads") else ["no model has read every search yet (progress: feed probe.m162)"])
    for r in d.get("reads") or []:
        t = lambda k: "unknown" if not r.get(k) else f"{r[k][0]} / {r[k][1]}"
        L += ["", f"## {r['m']}: right searches broken {r['broke']}, wrong ones fixed {r['fixed']}, meant right {r['meant']}, kind right {r['kind']}, asked shape {r['shape']}, errors {r.get('err', 0)}",
              f"p50 / p90: full reading {t('ms')} ms; pausing an answer {t('front')} ms ({r['fn']} tries), that answer back after {t('back')} ms; tokens {t('tok')}",
              "search right by group: " + ", ".join(f"{k} {v}" for k, v in r["by"].items())]
        L += [f"- [{w}] {q} -> key: {s} ({k}); said: {x}" for q, s, k, x, w in sorted(r["miss"], key=lambda m: "BROKE" not in m[4])]
    return "\n".join(L)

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
    if a[:1] == ["--means"]:
        d = sets(posts(), "mn")
        sys.exit(print(json.dumps(d) if a[1:] == ["--json"] else means(d, " ".join(a[1:]))) if d else "no complete set in the last 12 h (state: probe.m158 on the feed)")
    d = sets(posts())
    if not d: sys.exit("no complete set of samples in the last 12 h (state: probe.m154 on the feed: bun ../runner.js status, or CODE.md 'Health')")
    print(json.dumps(d) if a[:1] == ["--json"] else reads(d) if a[:1] == ["--reads"] else show(d, " ".join(a)))
