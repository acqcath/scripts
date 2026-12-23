"""Task 181: reads the PC's recording of the 122 exam searches (RESEARCH.md "The Exam", test/fixtures/exam122.txt), made by
server/21e-examrec.js and kept in the plugin folder: /app/data/plugins/clean-titles/exam-rec.json inside the degoog container.
Run it ON THE PC (a task chat there, e.g. task 174), from degoog/wip; it finds the container by its /app/data mount:
  python3 examrec.py             status line + one line per row: results, the needed things no result holds, the second try
  python3 examrec.py 36          row 36 in full: every result in order (Google's position, engines, title, address, snippet),
                                 then the second try's results; several numbers or a word ("python") for the rows holding it
  python3 examrec.py --json      the raw recording (rows by number: q, rs [{t, u, s, e, g}], need, miss, two {q, why, rs})
  python3 examrec.py --file F    read a copy of exam-rec.json instead of the container (any of the above)
Progress without the PC: the feed's probe.m174 = {st: "run" | "done", n, of}. g = Google's position (1 = first), "-" = not Google's."""
import json, subprocess, sys

PATH = "/app/data/plugins/clean-titles/exam-rec.json"

def load(args):
    if "--file" in args:
        return json.load(open(args[args.index("--file") + 1], encoding="utf-8"))
    ids = subprocess.run(["docker", "ps", "-q"], capture_output=True, text=True).stdout.split()
    for c in ids:
        m = subprocess.run(["docker", "inspect", c, "--format", "{{range .Mounts}}{{.Destination}} {{end}}"], capture_output=True, text=True).stdout
        if "/app/data" in m:
            r = subprocess.run(["docker", "exec", c, "cat", PATH], capture_output=True, text=True, encoding="utf-8")
            if r.returncode: sys.exit(f"no recording yet in the container ({PATH}): {r.stderr.strip()}")
            return json.loads(r.stdout)
    sys.exit("degoog container not found (is it running? this reads the PC's own degoog)")

def res(rs):
    return [f"  {i + 1}. [g {r['g'] or '-'}] [{','.join(r['e'])}] {r['t']} | {r['u']} | {r['s']}" for i, r in enumerate(rs)]

def main(args):
    d = load(args)
    if "--json" in args: return print(json.dumps(d, ensure_ascii=False, indent=1))
    rows = sorted(d.get("rows", {}).items(), key=lambda x: int(x[0]))
    pick = [a for a in args if not a.startswith("--") and (args.index(a) == 0 or args[args.index(a) - 1] != "--file")]
    if pick:
        for k, x in rows:
            if k not in pick and not any(p.lower() in x["q"].lower() for p in pick if not p.isdigit()): continue
            print(f"\n## {k}. {x['q']}\nneed: {', '.join(x['need']) or '-'}; held by no result: {', '.join(x['miss']) or '-'}")
            print("\n".join(res(x["rs"])))
            if x.get("two"):
                print(f"second try ({x['two']['why']}): {x['two']['q']}\n" + "\n".join(res(x["two"]["rs"])))
        return
    print(f"{len(rows)} rows recorded; given up: {', '.join(k for k, n in d.get('tries', {}).items() if n >= 3) or 'none'}{'; last error: ' + d['err'] if d.get('err') else ''}")
    for k, x in rows:
        two = f"; second try ({x['two']['why']}): {x['two']['q']} -> {len(x['two']['rs'])}" if x.get("two") else ""
        print(f"{k}. {x['q']}: {len(x['rs'])} results{'; held by none: ' + ', '.join(x['miss']) if x['miss'] else ''}{two}")

if __name__ == "__main__": main(sys.argv[1:])
