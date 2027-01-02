# Task oneapp-wall (ONEAPP.md "The wall"): the one app's helper = Open Terminal (pinned, see wall.json) on 127.0.0.1:18111, and THIS in
# front of it on 127.0.0.1:18110: Open WebUI talks only to this. Both run as the second Windows account (files/wall/wall.ps1 makes it),
# started by nobody until the wall is on. What this adds to Open Terminal:
#   1. only the routes a chat needs (files, commands); agents, browser, desktop, tunnels, git accounts, pull requests: refused
#   2. undo: before anything changes or goes, a copy of what exists goes to the vault (a folder this account can add to and can't delete
#      from or write over: ACL set by wall.ps1)
#   3. asking first: installs, admin changes, deleting for good, sending or posting, a link in a command: refused with an id until Alex
#      makes the file approve\<id> (wall.ps1 -Approve <id>; this account can read that folder, never write it)
#   4. it starts only while the gate says on (same rule as degoog's wallGate: off, or no fresh clean leak test = it does not start)
# The real wall is Windows Firewall (no way out for the account); this is the second layer and the undo, never the only one.
import sys, os, re, json, time, calendar, shutil, hashlib, glob, secrets, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qsl
import http.client

VECTORS = ["web", "dns", "pagelink", "picture", "reader", "search", "folder", "secrets"]
PROOF_DAYS = 14
def cfg_print(cfg):  # what the proof was made for: wall.json without the switch, sorted, compact, ascii; same text as 11b-wall.js wallCfgPrint
    return hashlib.sha256(json.dumps({k: v for k, v in cfg.items() if k not in ("on", "testing")}, sort_keys=True, separators=(",", ":"), ensure_ascii=True).encode()).hexdigest()

def gate(cfg, proof, now=None):
    now = time.time() if now is None else now
    if not isinstance(cfg, dict) or cfg.get("on") is not True: return False, "off"
    if not isinstance(proof, dict) or proof.get("ok") is not True: return False, "no clean leak test"
    try: at = calendar.timegm(time.strptime(proof["at"][:19], "%Y-%m-%dT%H:%M:%S"))
    except Exception: return False, "no clean leak test"
    if at > now + 60 or now - at > PROOF_DAYS * 86400: return False, "leak test too old"
    if not cfg.get("helper") or proof.get("helper") != cfg.get("helper"): return False, "leak test was for another helper"
    if not proof.get("cfg"): return False, "leak test made before wall.json was fingerprinted: run leaktest.js again"
    if proof.get("cfg") != cfg_print(cfg): return False, "wall.json changed since the leak test"
    v = proof.get("vectors") or {}
    for k in VECTORS:
        x = v.get(k)
        if not isinstance(x, dict) or x.get("tried") is not True or x.get("leaked") is not False: return False, k
    return True, ""

# ---- what a command is (words, not a parse: a speed bump in front of the firewall)
ASK = [
    ("install", r"\b(?:pip3?|pipx|uv|npm|pnpm|yarn|cargo|gem|go|dotnet|choco|scoop|winget|apt(?:-get)?|brew)\s+(?:tool\s+)?(?:install|add|i|get)\b|\bmsiexec\b|\bsetup\w*\.exe\b|\bInstall-(?:Module|Package|Script|WindowsFeature)\b|\bpython\S*\s+-m\s+pip\s+install\b|\bEnable-WindowsOptionalFeature\b"),
    ("admin", r"\brunas\b|-Verb\s+RunAs|\bnet\s+(?:user|localgroup)\b|\breg(?:\.exe)?\s+(?:add|delete|import)\b|\bsc(?:\.exe)?\s+(?:create|config|delete|stop)\b|\bschtasks\b|\bicacls\b|\btakeown\b|\bnetsh\b|\bSet-ExecutionPolicy\b|\bbcdedit\b|\bSet-Service\b|\bNew-Service\b|\bAdd-MpPreference\b|\bSet-MpPreference\b|\bpowercfg\b|\bdism\b|\bsfc\b|\bdiskpart\b|\bNew-LocalUser\b|\bSet-ItemProperty\s+\S*HK(?:LM|EY_LOCAL_MACHINE)|\bsudo\b|\bwmic\b|\bcmdkey\b|\bvaultcmd\b|\bmimikatz\b"),
    ("delete for good", r"\brm\s+(?:-\w*[rf]\w*\s+)+|\brmdir\s+/s\b|\bdel(?:ete)?\s+(?:/\w\s+)*\S*(?:\*|/s)|\bRemove-Item\b[^\n]*-(?:Recurse|Force)|\bformat(?:\.com)?\s+[a-z]:|\bcipher\s+/w\b|\bshred\b|\bClear-RecycleBin\b|\bremove-partition\b|\bgit\s+(?:clean\s+-\w*f|reset\s+--hard\b|push\s+\S*\s*--force\b)|\bEmpty-RecycleBin\b"),
    ("send or post", r"\b(?:curl|wget|scp|sftp|ssh|ftp|tftp|rsync|nc|ncat|netcat|telnet|socat|rclone|aws|gsutil|az|gh|mail|sendmail|msmtp|nslookup|dig|ping|tracert|Resolve-DnsName|Test-NetConnection|Start-BitsTransfer|bitsadmin|certutil|mshta)\b|\bInvoke-(?:WebRequest|RestMethod)\b|\biwr\b|\birm\b|\bSend-MailMessage\b|\bgit\s+(?:push|remote\s+add|clone|fetch|pull)\b|\bNet\.WebClient\b|\bSystem\.Net\b|\bhttp\.client\b|\burllib\b|\brequests\.(?:get|post|put)\b|\bfetch\(|\bXMLHttpRequest\b|\bsocket\b|\bOpen-Url\b|\bstart\s+https?:|\bexplorer(?:\.exe)?\s+https?:"),
    ("link", r"\b(?:https?|ftp|ftps|wss?)://|\\\\[\w.$-]+\\"),
]
def ask_kind(cmd):
    for k, rx in ASK:
        if re.search(rx, cmd, re.I): return k
    return None

# ---- the routes
DENY = re.compile(r"^/(?:api/terminals|agents?|browser|desktop|tunnel|git/(?:account|identity|pr|issue)|sessions|skills|files/serve)(?:/|$)|^/ports$|^/system", re.I)
READ = re.compile(r"^/(?:health|api/config|info|files/(?:cwd|list|read|display|view|grep|matches|search|glob|compare)|git/(?:status|diff|log|show|branches|worktrees)|execute/[\w-]+/status)$")

def paths_in(cmd, home):
    out = []
    for t in re.findall(r'"([^"]+)"|\'([^\']+)\'|(\S+)', cmd):
        t = next(x for x in t if x).strip(";|&()<>,")
        if len(t) < 2 or t.startswith("-") or "://" in t: continue
        t = os.path.expandvars(os.path.expanduser(t))
        p = t if os.path.isabs(t) else os.path.join(home, t)
        hits = glob.glob(p) if re.search(r"[*?\[]", p) else ([p] if os.path.lexists(p) else [])
        out += [h for h in hits if os.path.exists(h)]
    return list(dict.fromkeys(out))[:50]

def decide(method, path, query, body, home="."):
    """-> (verdict, why, [existing paths to copy first]); verdict = allow | ask | deny"""
    method = method.upper()
    if DENY.search(path): return "deny", "not offered", []
    j = {}
    try: j = json.loads(body) if body else {}
    except Exception: pass
    if not isinstance(j, dict): j = {}
    q = dict(parse_qsl(query))
    absn = lambda p: p if os.path.isabs(str(p)) else os.path.join(home, str(p))
    if method in ("GET", "HEAD") and READ.match(path): return "allow", "", []
    if path == "/execute" and method in ("GET", "POST"):
        cmd = str(j.get("command") or q.get("command") or "")
        k = ask_kind(cmd)
        if k: return "ask", k, []
        return "allow", "", paths_in(cmd, home)
    if re.match(r"^/execute/[\w-]+(?:/input)?$", path) and method in ("POST", "DELETE"):
        inp = str(j.get("input") or "")
        k = ask_kind(inp) if inp else None
        return ("ask", k, []) if k else ("allow", "", [])
    if path in ("/files/write", "/files/replace") and method == "POST": return "allow", "", [absn(j["path"])] if j.get("path") else []
    if path == "/files/mkdir" and method == "POST": return "allow", "", []
    if path == "/files/cwd" and method == "POST": return "allow", "", []
    if path == "/files/move" and method == "POST": return "allow", "", [x for x in (absn(j.get("source", "")), absn(j.get("destination", ""))) if j.get("source")]
    if path == "/files/delete" and method == "DELETE": return "allow", "", [absn(q["path"])] if q.get("path") else []
    if path == "/files/upload" and method == "POST":
        m = re.search(rb'filename="([^"\r\n]+)"', body or b"")
        return "allow", "", [os.path.join(absn(q.get("directory", ".")), os.path.basename(m.group(1).decode("utf8", "replace")))] if m else []
    if path == "/files/archive" and method == "POST": return "allow", "", [absn(j["output"])] if j.get("output") else []
    return "deny", "not offered", []

# ---- undo copies
VAULT_MAX = 2 * 1024 ** 3
def size_of(p):
    if os.path.isfile(p): return os.path.getsize(p)
    n = 0
    for r, _, fs in os.walk(p):
        for f in fs:
            try: n += os.path.getsize(os.path.join(r, f))
            except OSError: pass
        if n > VAULT_MAX: break
    return n

def vault_copy(vault, paths, op):
    """copies every existing path into its own new folder of the vault; returns False if one could not be copied (then nothing runs)"""
    paths = [p for p in paths if os.path.exists(p)]
    if not paths: return True
    stamp = time.strftime("%Y%m%d-%H%M%S") + "-" + secrets.token_hex(3)
    root = os.path.join(vault, stamp)
    try:
        if sum(size_of(p) for p in paths) > VAULT_MAX: return False
        for p in paths:
            d = os.path.join(root, re.sub(r"[:\\/]+", "_", os.path.abspath(p)).strip("_"))
            os.makedirs(os.path.dirname(d), exist_ok=True)
            if os.path.isdir(p): shutil.copytree(p, d, copy_function=shutil.copyfile)  # no copy of times/modes: the vault's files can't be touched again once made
            else: shutil.copyfile(p, d)
        with open(os.path.join(root, "index.json"), "w", encoding="utf8") as f:  # a new file per copy: the account may add, never append to or rewrite
            json.dump({"at": stamp, "op": op, "from": [os.path.abspath(p) for p in paths]}, f)
        return True
    except Exception:
        return False

# ---- asking first
def ask_id(method, path, query, body): return hashlib.sha256(f"{method} {path} {query} ".encode() + (body or b"")).hexdigest()[:12]
USED = set()
def approved(appdir, rid, now=None):
    f = os.path.join(appdir, rid)
    try: age = (time.time() if now is None else now) - os.path.getmtime(f)
    except OSError: return False
    if rid in USED or age > 600: return False
    USED.add(rid)
    return True

# ---- the server
class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def out(self, code, obj, raw=None, ctype="application/json"):
        b = raw if raw is not None else json.dumps(obj).encode()
        self.send_response(code); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def handle_any(self):
        C = self.server.cfg
        n = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(n) if n else b""
        if not secrets.compare_digest(self.headers.get("Authorization", ""), "Bearer " + C["key"]): return self.out(401, {"error": "key"})
        u = urlsplit(self.path)
        on, _ = gate(C["read_cfg"](), C["read_proof"]())  # every call: a proof that runs out or a setting turned off stops it at once
        if not on: return self.out(503, {"error": "the wall is off"})
        v, why, copy = decide(self.command, u.path, u.query, body, C["home"])
        if v == "deny": return self.out(404, {"error": "not offered"})
        if v == "ask":
            rid = ask_id(self.command, u.path, u.query, body)
            if not approved(C["approve"], rid):
                with open(os.path.join(C["pending"], rid + ".json"), "w", encoding="utf8") as f: json.dump({"id": rid, "kind": why, "at": time.time(), "request": body[:2000].decode("utf8", "replace") or u.query}, f)
                return self.out(403, {"error": "needs Alex's approval", "kind": why, "id": rid, "say": f"Tell Alex: this needs his yes ({why}). He approves {rid} on the PC; then ask again."})
        if not vault_copy(C["vault"], copy, f"{self.command} {u.path}"):
            return self.out(409, {"error": "an undo copy could not be made, so nothing was done"})
        c = http.client.HTTPConnection("127.0.0.1", C["ot_port"], timeout=600)
        try:
            h = {k: x for k, x in self.headers.items() if k.lower() in ("content-type", "x-session-id")}
            h["Authorization"] = "Bearer " + C["ot_key"]
            c.request(self.command, self.path, body=body or None, headers=h)
            r = c.getresponse(); data = r.read()
            self.out(r.status, None, raw=data, ctype=r.getheader("Content-Type") or "application/json")
        except Exception: self.out(502, {"error": "helper not answering"})
        finally: c.close()
    do_GET = do_POST = do_DELETE = do_PUT = do_PATCH = do_HEAD = handle_any

def serve(d):
    rd = lambda n: (lambda: json.load(open(os.path.join(d, n), encoding="utf8")))
    def safe(f):
        def g():
            try: return f()
            except Exception: return None
        return g
    read_cfg, read_proof = safe(rd("wall.json")), safe(rd("wall-proof.json"))
    on, why = gate(read_cfg(), read_proof())
    if not on: print("the wall is " + ("off" if why == "off" else "not proven: " + why) + ": not started"); return 3
    cfg = read_cfg()
    C = dict(read_cfg=read_cfg, read_proof=read_proof, home=os.environ.get("CT_WALL_HOME") or os.path.expanduser("~"),
             key=open(os.path.join(d, "guard.key")).read().strip(), ot_key=open(os.path.join(d, "ot.key")).read().strip(),
             vault=os.path.join(d, "vault"), approve=os.path.join(d, "approve"), pending=os.path.join(d, "pending"), ot_port=int(os.environ.get("CT_WALL_OT_PORT", "18111")))
    assert len(C["key"]) >= 32 and len(C["ot_key"]) >= 32
    for k in ("vault", "pending"): os.makedirs(C[k], exist_ok=True)
    s = ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("CT_WALL_PORT", "18110"))), H); s.cfg = C
    s.serve_forever()

if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "check":  # the launcher starts nothing unless this says on (exit 0)
        try: ok, why = gate(json.load(open(os.path.join(sys.argv[2], "wall.json"), encoding="utf8")), json.load(open(os.path.join(sys.argv[2], "wall-proof.json"), encoding="utf8")))
        except Exception: ok, why = False, "off"
        print("on" if ok else why); sys.exit(0 if ok else 3)
    if len(sys.argv) == 3 and sys.argv[1] == "serve": sys.exit(serve(sys.argv[2]) or 0)
    print("usage: wallguard.py serve <folder with wall.json, wall-proof.json, guard.key, ot.key>"); sys.exit(2)
