"""Feed trust (task 111, audit B2): checks the PC's signed posts on the public ntfy feeds. Stdlib only (pure-Python
Ed25519 verify, RFC 8032, ~ms per post). The PC signs with a private key that never leaves it (index.js feedSign);
the public key is pinned in FEED-PUB.md. Anything unsigned, signed by another key, older than MAX_AGE or from the future
is dropped, so a stranger posting on the public topic reaches neither the control chat nor STATUS.md."""
import base64, hashlib, os, re, time

MAX_AGE = 12 * 3600
PIN_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "FEED-PUB.md")

_P = 2**255 - 19
_L = 2**252 + 27742317777372353535851937790883648493
_D = -121665 * pow(121666, _P - 2, _P) % _P
_I = pow(2, (_P - 1) // 4, _P)

def _inv(x): return pow(x, _P - 2, _P)

def _xrec(y, sign):
    x2 = (y * y - 1) * _inv(_D * y * y + 1) % _P
    x = pow(x2, (_P + 3) // 8, _P)
    if (x * x - x2) % _P: x = x * _I % _P
    if (x * x - x2) % _P: return None
    if x & 1 != sign: x = _P - x
    return x

_BY = 4 * _inv(5) % _P
_B = (_xrec(_BY, 0), _BY, 1, _xrec(_BY, 0) * _BY % _P)

def _add(a, b):
    A, B = (a[1] - a[0]) * (b[1] - b[0]) % _P, (a[1] + a[0]) * (b[1] + b[0]) % _P
    C, D = 2 * a[3] * b[3] * _D % _P, 2 * a[2] * b[2] % _P
    E, F, G, H = B - A, D - C, D + C, B + A
    return (E * F % _P, G * H % _P, F * G % _P, E * H % _P)

def _mul(s, p):
    q = (0, 1, 1, 0)
    while s:
        if s & 1: q = _add(q, p)
        p = _add(p, p); s >>= 1
    return q

def _dec(b):
    if len(b) != 32: return None
    n = int.from_bytes(b, "little"); y = n & ((1 << 255) - 1)
    if y >= _P: return None
    x = _xrec(y, n >> 255)
    return None if x is None else (x, y, 1, x * y % _P)

def _enc(p):
    zi = _inv(p[2]); x, y = p[0] * zi % _P, p[1] * zi % _P
    return (y | ((x & 1) << 255)).to_bytes(32, "little")

def ed25519_verify(pub, msg, sig):
    if len(pub) != 32 or len(sig) != 64: return False
    A, R = _dec(pub), _dec(sig[:32])
    s = int.from_bytes(sig[32:], "little")
    if A is None or R is None or s >= _L: return False
    h = int.from_bytes(hashlib.sha512(sig[:32] + pub + msg).digest(), "little") % _L
    return _enc(_mul(s, _B)) == _enc(_add(R, _mul(h, A)))

def _b64(s): return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))

SIG = re.compile(r"^(.*)\n#sig v1 (\d+) ([\w-]{43}) ([\w-]{86})$", re.S)

def check(topic, message, pub=None, now=None):
    """-> (payload, pub, ts_seconds) or None. pub = the pinned key (b64url) or None to accept any signer (pin discovery only)."""
    m = SIG.match(message or "")
    if not m: return None
    payload, ms, k, sig = m.group(1), int(m.group(2)), m.group(3), m.group(4)
    if pub is not None and k != pub: return None
    ts, now = ms / 1000, now if now is not None else time.time()
    if ts > now + 300 or now - ts > MAX_AGE: return None
    try: ok = ed25519_verify(_b64(k), f"degoog-feed-v1\n{topic}\n{ms}\n{payload}".encode(), _b64(sig))
    except Exception: return None
    return (payload, k, ts) if ok else None

def pinned():
    """The pinned public key from FEED-PUB.md (line `feed-pub: <b64url>`), or None."""
    try: m = re.search(r"^feed-pub: ([\w-]{43})\s*$", open(PIN_FILE, encoding="utf-8").read(), re.M)
    except OSError: return None
    return m.group(1) if m else None

def signers(topic, messages, now=None):
    """Distinct valid-signature keys among raw messages (for pinning: pin only when exactly one)."""
    return sorted({r[1] for r in (check(topic, x, None, now) for x in messages) if r})
