title: run: the one app on the PC: it reads whole pages, its settings are in, and it hears and speaks
area: chatapp
min: 12
---
Checks the two releases of the one app where it runs (v627: pages, charts, nothing leaks; v630: talking). Public pages only. Changes nothing.
```sh
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
W="$(cygpath -u "$LOCALAPPDATA")/clean-titles"; bad=0; no() { echo "WRONG: $*"; bad=1; }
podman ps --format '{{.Names}} {{.Status}}' | grep -E 'ct-chat|degoog|ct-vision'
E="$(podman exec ct-chat env | tr -d '\r')"
for k in ENABLE_PERSISTENT_CONFIG=false WEB_LOADER_ENGINE=external ENABLE_MEMORIES=false AUDIO_STT_ENGINE=openai AUDIO_TTS_VOICE=F1; do echo "$E" | grep -qx "$k" && echo "set: $k" || no "$k is not set"; done
podman exec ct-chat python3 -c "
import urllib.request as u, json, time
r = u.urlopen('http://127.0.0.1:8080/health', timeout=10); print('the app answers', r.status, '| blocks outside pictures:', \"img-src 'self' data: blob:\" in (u.urlopen('http://127.0.0.1:8080/', timeout=10).headers.get('content-security-policy') or ''))
P = ['https://docs.python.org/3/library/itertools.html','https://en.wikipedia.org/wiki/Hippocampus','https://react.dev/learn','https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch','https://github.com/jesdga95/basalt','https://www.simplypsychology.org/working-memory.html','https://plato.stanford.edu/entries/embodied-cognition/','https://www.rtings.com/headphones/reviews/best/headphones','https://news.ycombinator.com/','http://192.168.127.254:18095/health']
for p in P:
    t = time.time(); q = u.Request('http://degoog:4444/api/plugin/clean-titles/owui-page', json.dumps({'urls': [p]}).encode(), {'Content-Type': 'application/json'})
    try:
        d = json.load(u.urlopen(q, timeout=40))[0]; x = d['page_content']; print(p[8:60], len(x), 'letters', round(time.time() - t, 1), 's, code blocks', x.count('\`\`\`') // 2, '|', ' '.join(x[:130].split()))
    except Exception as e: print(p, 'FAILED', e)
a = 'http://192.168.127.254:18097/v1/audio/'
try:
    for s in ['Okay, give me one second.', 'The hippocampus helps turn short term memories into long term ones.', 'Mitosis makes two identical cells, while meiosis makes four different ones.']:
        t = time.time(); m = u.urlopen(u.Request(a + 'speech', json.dumps({'input': s, 'voice': 'F1'}).encode(), {'Content-Type': 'application/json'}), timeout=60).read(); t1 = time.time()
        b = b'--q\r\nContent-Disposition: form-data; name=\"file\"; filename=\"a.mp3\"\r\n\r\n' + m + b'\r\n--q--\r\n'
        h = json.load(u.urlopen(u.Request(a + 'transcriptions', b, {'Content-Type': 'multipart/form-data; boundary=q'}), timeout=60))['text']; print('said in', round(t1 - t, 2), 's, heard in', round(time.time() - t1, 2), 's:', h)
except Exception as e: print('WRONG: the voice:', e)
" 2>&1 | tr -d '\r' | tee /tmp/ct-b.out; grep -q '^WRONG\|Traceback' /tmp/ct-b.out && bad=1; rm -f /tmp/ct-b.out
cat "$W/voice/ready"; echo; podman stats --no-stream --format '{{.Name}} {{.MemUsage}}' | grep -E 'ct-chat|degoog|ct-vision'
powershell.exe -NoProfile -Command "Get-Process python,pythonw -ErrorAction SilentlyContinue | ForEach-Object { '{0} {1:n0} MB' -f \$_.ProcessName, (\$_.PagedMemorySize64/1MB) }" < /dev/null | tr -d '\r'
exit $bad
```
Done when: the settings are in, the pages come back with their text, and a sentence said on the PC is heard back.
