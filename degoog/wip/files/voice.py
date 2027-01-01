# Talking with the one app (Alex 2026-12-31: "talking out loud with it"): hears and speaks on this PC, nothing leaves it.
# OpenAI's two speech routes on 127.0.0.1:18097, which Open WebUI asks (its "OpenAI" engine pointed here):
#   POST /v1/audio/transcriptions (a recording -> {text})   Parakeet TDT 0.6B v2, English, int8
#   POST /v1/audio/speech ({input, voice} -> mp3)           Supertonic 3, int8
# Both run on the processor (the 35B has the graphics card). The models live in a second process, started by the first ask and
# ended after 10 quiet minutes, so an unused voice holds no memory (about 1 GB while in use, 23 MB otherwise). Measured on 24
# sentences said and heard back (2 slow cores): Supertonic 3 got every word, a quarter of real time; Supertonic 2 dropped or
# changed 8 words; Kokoro every word but four times slower; Pocket TTS misread numbers.
#   voice.py setup <dir>        downloads and checks the two models into <dir>, then says a sentence and hears it back
#   voice.py serve <dir> <pid>  the server; ends when process <pid> (the PC watcher) ends
import hashlib, io, json, os, re, sys, threading, time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "lib"))  # its packages (the installer puts them there)

PORT, IDLE = 18097, 600
REL = "https://github.com/k2-fsa/sherpa-onnx/releases/download/"
MODELS = {  # folder: (url, sha256)
    "sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8": (REL + "asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2", "32138e576b4f074155bb3c51f3a7c242c741948b5fce2c6e670cfbf43ccd4775"),
    "sherpa-onnx-supertonic-3-tts-int8-2026-05-11": (REL + "tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2", "82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427"),
}
HEAR, SPEAK = MODELS
# the pack's order (pitch measured: the first five 174 to 226 Hz, the last five 99 to 128 Hz)
VOICES = ["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5"]


def setup(d):
    import shutil, tarfile, urllib.request
    os.makedirs(d, exist_ok=True)
    for name, (url, sha) in MODELS.items():
        if os.path.exists(os.path.join(d, name, "ok")):
            continue
        f = os.path.join(d, name + ".tar.bz2")
        h = hashlib.sha256()
        with urllib.request.urlopen(url, timeout=60) as r, open(f, "wb") as o:
            while b := r.read(1 << 20):
                h.update(b)
                o.write(b)
        if h.hexdigest() != sha:
            os.remove(f)
            raise SystemExit("wrong fingerprint: " + name)
        shutil.rmtree(os.path.join(d, name), ignore_errors=True)
        with tarfile.open(f) as t:
            t.extractall(d, filter="data")
        os.remove(f)
        open(os.path.join(d, name, "ok"), "w").close()
    w, said = Worker(d), "The quick brown fox jumps over the lazy dog."
    for i in range(3):  # the third one is the speed once it is loaded
        t = time.time()
        ok, a = w.ask("speak", said, 0)
        t1 = time.time()
        ok2, r = w.ask("hear", a, 0) if ok else (False, a)
    if not ok2 or "brown fox jumps over the lazy dog" not in str(r).lower():
        raise SystemExit(f"the voice did not hear itself: {str(r)[:200]}")
    print(f"voice ready: a sentence is said in {t1 - t:.2f} s and heard in {time.time() - t1:.2f} s")


# ---- the worker: holds the models
def decode(raw):
    """any recording (m4a, webm, mp3, wav) -> 16 kHz mono samples"""
    import av, numpy as np
    out = []
    with av.open(io.BytesIO(raw)) as c:
        rs = av.AudioResampler(format="flt", layout="mono", rate=16000)
        for fr in c.decode(audio=0):
            out += [x.to_ndarray().reshape(-1) for x in rs.resample(fr)]
        out += [x.to_ndarray().reshape(-1) for x in rs.resample(None)]
    return np.concatenate(out) if out else np.zeros(0, np.float32)


def mp3(samples, rate):
    import av, numpy as np
    b = io.BytesIO()
    with av.open(b, "w", format="mp3") as c:
        st = c.add_stream("mp3", rate=rate, layout="mono")
        st.bit_rate = 96000
        fr = av.AudioFrame.from_ndarray((np.clip(samples, -1, 1) * 32767).astype(np.int16).reshape(1, -1), format="s16", layout="mono")
        fr.sample_rate = rate
        rs = av.AudioResampler(format="s16p", layout="mono", rate=rate)
        for x in [*rs.resample(fr), *rs.resample(None)]:
            c.mux(st.encode(x))
        c.mux(st.encode(None))
    return b.getvalue()


def spoken(t):
    """what is said out loud: no links, code marks or symbols a voice would spell out"""
    t = re.sub(r"```[\s\S]*?(?:```|$)", " ", str(t))
    t = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", t)
    t = re.sub(r"https?://\S+", "the link", t)
    t = re.sub(r"(?m)^\s*(?:[#>]+|[-*+])\s+", "", t)
    t = re.sub(r"(?<=\w)_(?=\w)|[#|<>\[\]{}\\]+", " ", re.sub(r"[*`~]+", "", t))
    t = re.sub(r"[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u200D]", "", t)
    return re.sub(r"\s+", " ", t).strip()


def work(pipe, d):
    import numpy as np, sherpa_onnx as so
    n = max(2, min(6, (os.cpu_count() or 4) // 2))
    p = lambda m, f: os.path.join(d, m, f)
    hear = so.OfflineRecognizer.from_transducer(encoder=p(HEAR, "encoder.int8.onnx"), decoder=p(HEAR, "decoder.int8.onnx"), joiner=p(HEAR, "joiner.int8.onnx"), tokens=p(HEAR, "tokens.txt"), num_threads=n, model_type="nemo_transducer")
    s = {k: p(SPEAK, k + ".int8.onnx") for k in ("duration_predictor", "text_encoder", "vector_estimator", "vocoder")}
    speak = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=n, supertonic=so.OfflineTtsSupertonicModelConfig(tts_json=p(SPEAK, "tts.json"), unicode_indexer=p(SPEAK, "unicode_indexer.bin"), voice_style=p(SPEAK, "voice.bin"), **s))))
    while True:
        try:
            kind, x, voice = pipe.recv()
        except (EOFError, OSError):  # the server ended
            return
        try:
            if kind == "hear":
                a = decode(x)
                if not len(a) or np.abs(a).max() < 0.01:  # silence: the model would hear a "Yeah." in it
                    a = a[:0]
                text = []
                for i in range(0, len(a), 16000 * 60):  # a minute at a time: a long recording can't fill the memory
                    st = hear.create_stream()
                    st.accept_waveform(16000, a[i:i + 16000 * 60])
                    hear.decode_stream(st)
                    text.append(st.result.text.strip())
                pipe.send((True, " ".join(t for t in text if t)))
            else:
                t = spoken(x)
                g = so.GenerationConfig()
                g.sid, g.num_steps, g.extra = voice, 8, {"lang": "en"}
                if re.search(r"\w", t):
                    r = speak.generate(t, g)
                    a, rate = np.array(r.samples, dtype=np.float32), r.sample_rate
                else:
                    a, rate = np.zeros(4410, np.float32), 44100
                pipe.send((True, mp3(a, rate)))
        except Exception as e:
            pipe.send((False, f"{type(e).__name__}: {e}"))


# ---- the server: small, always there
class Worker:
    def __init__(self, d):
        self.d, self.lock, self.proc, self.pipe, self.last = d, threading.Lock(), None, None, 0
        threading.Thread(target=self.rest, daemon=True).start()

    def ask(self, *job):
        import multiprocessing as mp
        with self.lock:
            self.last = time.time()
            for again in (True, False):
                if not (self.proc and self.proc.is_alive()):
                    c = mp.get_context("spawn")
                    self.pipe, other = c.Pipe()
                    self.proc = c.Process(target=work, args=(other, self.d), daemon=True)
                    self.proc.start()
                    other.close()
                try:
                    self.pipe.send(job)
                    ok, r = self.pipe.recv()
                    self.last = time.time()
                    return ok, r
                except (EOFError, OSError) as e:
                    self.proc.kill()
                    self.proc = None
                    if not again:
                        return False, f"the speech process ended: {e}"

    def rest(self):
        was = os.path.getmtime(__file__)
        while True:
            time.sleep(30)
            if os.path.getmtime(__file__) != was:  # a release brought a newer voice.py: end, the watcher starts that one
                os._exit(0)
            with self.lock:
                if self.proc and time.time() - self.last > IDLE:
                    self.proc.kill()
                    self.proc = None


def upload(ctype, body):
    """the file part of a multipart form"""
    m = re.search(r'boundary="?([^";]+)', ctype or "")
    for part in body.split(b"--" + m.group(1).encode())[1:] if m else []:
        head, _, data = part.partition(b"\r\n\r\n")
        if b'name="file"' in head:
            return data[:-2] if data.endswith(b"\r\n") else data
    return None


def serve(d, port=PORT):
    from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
    w = Worker(d)

    class H(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *a):
            pass

        def out(self, code, body, kind="application/json"):
            b = body if isinstance(body, bytes) else json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", kind)
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)

        def do_GET(self):
            p = self.path.split("?")[0]
            if p == "/health":
                return self.out(200, {"ok": True, "awake": bool(w.proc and w.proc.is_alive())})
            if p.endswith("/audio/voices"):
                return self.out(200, {"voices": [{"id": v, "name": ("Woman " if v[0] == "F" else "Man ") + v[1]} for v in VOICES]})
            if p.endswith("/models"):
                return self.out(200, {"models": [{"id": "local"}], "data": [{"id": "local"}]})
            self.out(404, {"error": "no such page"})

        def body(self):
            if "chunked" not in (self.headers.get("Transfer-Encoding") or "").lower():
                return self.rfile.read(int(self.headers.get("Content-Length") or 0))
            b = bytearray()  # Open WebUI sends its recordings in chunks, with no length
            while n := int(self.rfile.readline().split(b";")[0] or b"0", 16):
                b += self.rfile.read(n)
                self.rfile.readline()
            while self.rfile.readline().strip():
                pass
            return bytes(b)

        def do_POST(self):
            if self.headers.get("Origin"):  # a web page is never let in, only the chat app's server
                self.close_connection = True
                return self.out(403, {"error": "refused"})
            b = self.body()
            if self.path.endswith("/audio/transcriptions"):
                f = upload(self.headers.get("Content-Type"), b)
                if not f:
                    return self.out(400, {"error": {"message": "no recording"}})
                ok, r = w.ask("hear", f, 0)
                return self.out(200, {"text": r}) if ok else self.out(500, {"error": {"message": r}})
            if self.path.endswith("/audio/speech"):
                try:
                    j = json.loads(b)
                except ValueError:
                    j = {}
                v = j.get("voice")
                ok, r = w.ask("speak", j.get("input") or "", VOICES.index(v) if v in VOICES else 0)
                return self.out(200, r, "audio/mpeg") if ok else self.out(500, {"error": {"message": r}})
            self.out(404, {"error": "no such page"})

    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()


def follow(pid):
    """ends with the watcher, so a new release's watcher always starts this file's newest version"""
    import ctypes
    k = ctypes.windll.kernel32
    k.OpenProcess.restype = ctypes.c_void_p
    h = k.OpenProcess(0x00100000, False, pid)
    if h:
        k.WaitForSingleObject(ctypes.c_void_p(h), 0xFFFFFFFF)
    os._exit(0)


if __name__ == "__main__":
    if sys.argv[1] == "setup":
        setup(sys.argv[2])
    else:
        if os.name == "nt" and len(sys.argv) > 3:
            threading.Thread(target=follow, args=(int(sys.argv[3]),), daemon=True).start()
        serve(sys.argv[2], int(os.environ.get("CT_VOICE_PORT") or PORT))
