#!/usr/bin/env python3
"""Task 130: two cheap whole-repo checks run by check.sh.
 dead route : a route in files/server/12-routes.js (`path: "/x"`) that no caller names (page `bridge("x"`, a .ps1/.py/.sh
              that says /x or `bridge x`, a test) = dead code: delete it or add its caller.
 drift      : a comment in code, or a living doc (QUICKSTART, DESIGN, PRINCIPLES, CONTROL*), that names `fn()` or a
              /route that no longer exists in code. Lines saying it was removed/old/dropped are history, not drift.
Known leftovers: test/consistency_allow.txt (one `drift:<name>` or `route:<name>` per line); the list may only shrink.
Exit 1 + one line per problem."""
import re, sys, os, glob
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(p):
    try: return open(p, encoding="utf8", errors="replace").read()
    except OSError: return ""
GEN = {"files/index.js", "files/ct-page.js", "files/ct-page.min.js", "files/custom.min.css", "MAP.md"}
code_files = [p for p in glob.glob(W + "/files/**/*", recursive=True) if os.path.isfile(p) and p[len(W)+1:] not in GEN
              and p.endswith((".js", ".cjs", ".json", ".css"))]
code_files += [W + "/" + f for f in ("build.py", "ctl.py", "status.py", "patch_installer.py", "lanecost.py", "feedverify.py", "enc.py", "cssmin.py")]
code_files += glob.glob(W + "/*.sh") + glob.glob(W + "/../*.ps1") + glob.glob(W + "/test/*.js") + glob.glob(W + "/test/*.cjs") + glob.glob(W + "/test/headless/*.cjs") + glob.glob(W + "/test/*.py") + glob.glob(W + "/test/*.sh") + glob.glob(W + "/hooks/*.py")
code_files = [p for p in code_files if not p.endswith(("consistency_check.py", "check_control.sh"))]
allow = {l.strip() for l in rd(W + "/test/consistency_allow.txt").splitlines() if l.strip() and not l.startswith("#")}
def strip_comments(t, p):
    out = []
    for l in t.splitlines():
        s = l.lstrip()
        if s.startswith(("//", "#", "*", "<#")) and not s.startswith("#!"): continue
        l = re.sub(r"\s//\s.*$", "", l) if p.endswith((".js", ".cjs")) else l
        out.append(l)
    return "\n".join(out)
texts = {p: rd(p) for p in code_files}
body = "\n".join(strip_comments(t, p) for p, t in texts.items())
alltext = "\n".join(texts.values())
tokens = set(re.findall(r"[A-Za-z_$][\w$]*", body))
bad = []
# ---- dead routes
routes = rd(W + "/files/server/12-routes.js")
names = re.findall(r'^\s*path:\s*"/([\w-]+)"', routes, re.M)
callers = "\n".join(t for p, t in texts.items() if not p.endswith("12-routes.js"))
for n in sorted(set(names)):
    if f"route:{n}" in allow: continue
    pat = r'''(bridge\w*\(\s*["'`]%s["'`]|["'`]/%s["'`?/ ]|bridge[ /]%s\b|/bridge/%s\b|\broute\w*\(\s*["']%s["'])''' % ((re.escape(n),) * 5)
    if not re.search(pat, callers): bad.append(f"dead route: /{n} has no caller (delete it, or `route:{n}` in test/consistency_allow.txt with the caller's name)")
# ---- drift
HIST = re.compile(r"\b(removed|dropped|was|were|old|replaced|gone|deleted|no longer|instead of|before|used to|formerly|retired|renamed|never)\b", re.I)
def named(line):
    for m in re.finditer(r"`?\b([A-Za-z_$][\w$]{3,})\(\)", line):
        n = m.group(1)
        if re.search(r"[A-Z_]", n[1:]) or True: yield n
def comments(t, p):
    for i, l in enumerate(t.splitlines(), 1):
        s = l.lstrip()
        if s.startswith(("//", "#", "*")) and not s.startswith("#!"): yield i, l
        elif p.endswith((".js", ".cjs")) and re.search(r"\s//\s", l): yield i, l[l.index("//"):]
seen = set()
JSBUILT = {"parse", "stringify", "now", "push", "map", "filter", "join", "slice", "test", "exec", "get", "set", "has", "then", "catch", "fetch", "split", "trim", "replace", "match", "sort", "keys", "values", "entries", "from", "floor", "round", "ceil", "abs", "min", "max", "random", "close", "write", "read", "open", "print", "main", "len", "dict", "list", "sorted", "range", "type", "node", "bun", "git", "gh"}
def chk(src, n, line, where):
    if n in tokens or n in JSBUILT or f"drift:{n}" in allow or (src, n) in seen: return
    if HIST.search(line): return
    seen.add((src, n)); bad.append(f"drift: {where} names {n}() but no code defines or calls it (fix the text, or `drift:{n}` in test/consistency_allow.txt)")
for p, t in texts.items():
    if p.endswith((".json", ".css")): continue
    rel = p[len(W)+1:] if p.startswith(W) else os.path.basename(p)
    for i, l in comments(t, p):
        for n in named(l): chk(rel, n, l, f"{rel}:{i}")
for d in ("QUICKSTART.md", "DESIGN.md", "PRINCIPLES.md", "CONTROL.md", "CONTROL-MORE.md"):
    for i, l in enumerate(rd(W + "/" + d).splitlines(), 1):
        for n in named(l): chk(d, n, l, f"{d}:{i}")
        for m in re.finditer(r"`/(?:bridge/)?([a-z][\w-]{2,})`", l):
            r = m.group(1)
            if r in names or r in tokens or f"drift:{r}" in allow or HIST.search(l): continue
            if "/" + r in alltext or ("/" + r + " ") in alltext: continue
            bad.append(f"drift: {d}:{i} names route /{r} which no code has")
if bad:
    print("\n".join(bad[:60])); print(f"consistency: {len(bad)} problem(s)"); sys.exit(1)
print(f"consistency: ok ({len(set(names))} routes all have callers; comments and living docs name nothing removed)")
