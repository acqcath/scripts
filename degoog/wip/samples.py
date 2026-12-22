"""Task 154: prints what each AI model wrote for the 16 fixed public searches (server/21b-samples.js), read from the PC's
signed posts on the -stats topic (kept 12 h, posted again every 11 h for a week). From degoog/wip:
  python3 samples.py            status line + every search: its card and each model's two answers
  python3 samples.py mercury    the searches holding that word, with the 6 results the models saw
  python3 samples.py --reads    task 162: how well each bigger model read the ~200 fixed searches, and every miss (server/21c-reads.js)
  python3 samples.py --json     the raw data
a = today's box prompt, b = the glance prompt (with the card's checked facts). "dropped" = what the box's check would hide."""
import base64, gzip, json, sys
import status as S

def sets(posts):
    """newest complete set of parts among [(ts, body)], or None"""
    by = {}
    for _, b in posts:
        if isinstance(b, dict) and b.get("sm") and b.get("z"): by.setdefault((b["sm"], b["of"]), {})[b["i"]] = b["z"]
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

if __name__ == "__main__":
    a = sys.argv[1:]
    d = sets(S.msgs(S.STATS, S.TOPIC + "-stats"))
    if not d: sys.exit("no complete set of samples in the last 12 h (state: probe.m154 on the feed: python3 status.py, or the feed line in QUICKSTART 'Fast paths')")
    print(json.dumps(d) if a[:1] == ["--json"] else reads(d) if a[:1] == ["--reads"] else show(d, " ".join(a)))
