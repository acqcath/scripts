# Releases a new version on top of the installer that is already on main: replaces the body of every embedded file with its source in files/, sets the
# version, writes ../install.ps1, then checks that every embedded file equals its source.
#   CT_VERSION=v51 python3 build.py && python3 patch_installer.py v51
import time, re, sys, hashlib
ver = sys.argv[1]
# Release guard (F7: v162 went out twice, #171 and #172): refuse a version number main already used. Main's newest
# installer is read from GitHub right now (other chats release in parallel); CT_NO_GUARD=1 only for offline tests.
import os, subprocess
def main_ver():
    # v272: "+" = a shallow clone takes main as it is now (main can move while this runs; without it the fetch was refused as non-fast-forward and every release stopped)
    cut = subprocess.run(['git', 'rev-parse', '--is-shallow-repository'], capture_output=True, text=True).stdout.strip() == 'true'  # a whole clone stays whole
    for _try in range(4):  # task 130: one transient fetch failure stopped a whole check run
        if not subprocess.run(['git', 'fetch', '-q', *(['--depth=1'] if cut else []), 'origin', '+main:refs/remotes/origin/main']).returncode: break
        time.sleep(3)
    else: raise SystemExit('patch_installer: git fetch failed 4 times')
    s = subprocess.run(['git', 'show', 'origin/main:degoog/install.ps1'], check=True, capture_output=True, text=True, encoding='utf-8').stdout
    return int(re.search(r'^// clean-titles v(\d+)', s, re.M).group(1))
if os.environ.get('CT_NO_GUARD') != '1' and re.fullmatch(r'v\d+', ver):
    mv = main_ver()
    if int(ver[1:]) <= mv:
        sys.exit(f'{ver} is already used: main is v{mv}. Branch again from origin/main and release v{mv + 1}.')
path = '../install.ps1'
out = open(path, encoding='utf-8').read()
old_ver = re.search(r'^// clean-titles (v\d+\S*)', out, re.M).group(1)
page = open('files/ct-page.js', encoding='utf-8').read()
assert page.startswith(f'// clean-titles {ver}\n'), 'run build.py with CT_VERSION first'
assert open('files/ct-page.min.js', encoding='utf-8').read().startswith(f'// clean-titles {ver}\n'), 'ct-page.min.js is stale: run build.py with CT_VERSION first'
embeds = {  # target in installer -> source file
    '$t\\index.js': 'files/index.js', '$t\\script.js': 'files/ct-page.min.js', '$t\\names.js': 'files/names.js', '$t\\bridge.js': 'files/bridge.js', '$t\\inline.js': 'files/inline.js',
    '$t\\custom.css': 'files/custom.min.css', '$t\\setcss.js': 'files/setcss.js', '$t\\aittl.js': 'files/aittl.js', '$t\\safeoff.js': 'files/safeoff.js', '$t\\demo.js': 'files/demo.js',
    '$env:TEMP\\ct-check.js': 'files/ctcheck.js',
}
vision = {'$vd\\Dockerfile': 'files/vision/Dockerfile', '$vd\\app.py': 'files/vision/app.py', '$vd\\setup.sh': 'files/vision/setup.sh'}
def src(p): return open(p, encoding='utf-8').read()
for tgt, f in embeds.items():
    body = src(f)
    assert "\n'@" not in body and not body.startswith("'@"), f
    pat = re.compile(r'(\[IO\.File\]::WriteAllText\("' + re.escape(tgt) + r'", @\'\n).*?(\n\'@\))', re.S)
    assert len(pat.findall(out)) == 1, tgt
    out = pat.sub(lambda m: m.group(1) + body + m.group(2), out, count=1)
for tgt, f in vision.items():
    body = src(f)
    assert "\n'@" not in body and '\r' not in body, f
    pat = re.compile(r'(\[IO\.File\]::WriteAllText\("' + re.escape(tgt) + r'", \(@\'\n).*?(\n\'@\)\.Replace)', re.S)
    assert len(pat.findall(out)) == 1, tgt
    out = pat.sub(lambda m: m.group(1) + body + m.group(2), out, count=1)
vtag = hashlib.sha256(''.join(src(f'files/vision/{n}') for n in sorted(['Dockerfile', 'app.py', 'setup.sh'])).encode()).hexdigest()[:12]
out, n = re.subn(r'(\[IO\.File\]::WriteAllText\("\$vd\\tag", ")[0-9a-f]+("\))', lambda m: m.group(1) + vtag + m.group(2), out)
assert n == 1
# Task 341: the sign-in start of podman (podman-start.ps1) from files/podman-start.ps1
pstart = src('files/podman-start.ps1').rstrip('\n')
assert "\n'@" not in pstart and '\r' not in pstart
ppat = re.compile(r"(\[IO\.File\]::WriteAllText\(\$ps1, @'\n).*?(\n'@\))", re.S)
assert len(ppat.findall(out)) == 1, 'podman-start'
out = ppat.sub(lambda m: m.group(1) + pstart + m.group(2), out, count=1)
# Task 313: plain installer PowerShell from a source file (files/chatapp.ps1, between its own first and last marker lines):
# replaced where it already is, else put in once right after the self-check's timing line (degoog is up and checked by then)
chat = src('files/chatapp.ps1').rstrip('\n')
voice = src('files/voice.py').rstrip('\n')
assert "\n'@" not in voice and '\r' not in voice and chat.count('@@VOICE@@') == 1
chat = chat.replace('@@VOICE@@', voice)  # the speech helper, written out by Sync-ChatVoice
assert '\r' not in chat
c0, c1 = chat.split('\n')[0], chat.split('\n')[-1]
cpat = re.compile(re.escape(c0) + r'\n.*?\n' + re.escape(c1), re.S)
if cpat.search(out): out = cpat.sub(lambda m: chat, out, count=1)
else:
    anchor = "\n$ctT['check'] = $ctSw.Elapsed.TotalSeconds; $p0 = 0\n"
    assert out.count(anchor) == 1, 'chat app anchor'
    out = out.replace(anchor, anchor + chat + '\n', 1)
out = out.replace(f'should be {old_ver})', f'should be {ver})')
open(path, 'w', encoding='utf-8', newline='\n').write(out)
# Round trip: every embedded file in the written installer equals its source
chk = open(path, encoding='utf-8').read()
for tgt, f in embeds.items():
    m = re.search(r'\[IO\.File\]::WriteAllText\("' + re.escape(tgt) + r'", @\'\n(.*?)\n\'@\)', chk, re.S)
    assert m and m.group(1) == src(f), 'round trip: ' + tgt
for tgt, f in vision.items():
    m = re.search(r'\[IO\.File\]::WriteAllText\("' + re.escape(tgt) + r'", \(@\'\n(.*?)\n\'@\)\.Replace', chk, re.S)
    assert m and m.group(1) == src(f), 'round trip: ' + tgt
m = ppat.search(chk); assert m and chk[m.end(1):m.start(2)] == pstart, 'round trip: files/podman-start.ps1'
assert chk.count(chat) == 1 and len(cpat.findall(chk)) == 1, 'round trip: files/chatapp.ps1'
print(f'{path}: {old_ver} -> {ver}, ct-vision tag {vtag}, {len(chk)} chars')
