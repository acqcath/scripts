# Builds the two files the installer embeds:
#   files/ct-page.js (installed as script.js) = core.js + answers.js (wrapped, exports kept as CT.*) + files/page/NN-*.js
#   files/index.js (the server plugin)       = files/server/NN-*.js
# The modules are concatenated in NN order into one scope (no imports between them): the page script is inlined into
# layout.html as one module, and the server file is one plugin file. Edit the modules, never the two outputs.
import re, os, glob
def cat(d): return ''.join(open(f, encoding='utf-8').read() for f in sorted(glob.glob(f'files/{d}/[0-9][0-9]-*.js')))
VERSION = os.environ.get('CT_VERSION', 'v50-preview')
# answers.js (local answer card) shares core's scope: both become CT.*
core = open('files/core.js', encoding='utf-8').read() + '\n' + re.sub(r'^import .*\n', '', open('files/answers.js', encoding='utf-8').read(), flags=re.M)
names = re.findall(r'^export const (\w+)', core, re.M)
body = re.sub(r'^export const ', 'const ', core, flags=re.M)
page = cat('page')
out = f'// clean-titles {VERSION}\n' + f'const CT_VER = "{VERSION}";\n' + 'const CT = (() => {\n' + body + '\nreturn { ' + ', '.join(names) + ' };\n})();\n' + page
open('files/ct-page.js', 'w', encoding='utf-8').write(out)
print('ct-page.js', len(out), 'chars;', len(names), 'core exports')
# v330 (task 79): the page script degoog serves is a minified copy (whitespace + syntax only, no renaming, so stack traces
# and CT.* names stay readable): degoog doesn't compress, and every release is a new file name, so a phone re-downloads it
# in full after each release. ct-page.js stays the source the tests and lanes read; patch_installer embeds this copy.
import subprocess, tempfile
with tempfile.TemporaryDirectory() as _d:
    subprocess.run(['bun', 'build', 'files/ct-page.js', '--minify-whitespace', '--minify-syntax', '--target=browser', '--outfile', _d + '/m.js'], check=True, capture_output=True)
    _m = open(_d + '/m.js', encoding='utf-8').read()
open('files/ct-page.min.js', 'w', encoding='utf-8', newline='\n').write(f'// clean-titles {VERSION}\n' + _m.rstrip('\n') + '\n')
print('ct-page.min.js', len(_m), 'chars')
# v332 (task 92): the custom CSS degoog serves (settings.customCss, uncompressed) is a minified copy too; custom.css stays the source
import cssmin
_c = cssmin.minify(open('files/custom.css', encoding='utf-8').read())
open('files/custom.min.css', 'w', encoding='utf-8', newline='\n').write(_c + '\n')
print('custom.min.css', len(_c), 'chars')
# files/fixed.json: {report id: version} for the reports releases fixed (written by the Report session), built in as
# CT_FIXED so the installed version can tell you once that your report's fix is in
import json
fixed = json.load(open('files/fixed.json', encoding='utf-8')) if os.path.exists('files/fixed.json') else {}
# The server asks the glance card's data with the results (v140), for the same names the page asks: answers.js's own
# kpQuery and its word lists, copied in (one source of truth)
_a = open('files/answers.js', encoding='utf-8').read()
_m = re.search(r'^const KP_NOT = .*?^export const kpQuery = .*?^};\n', _a, re.M | re.S)
assert _m, 'kpQuery not found in answers.js'
kpq = _m.group(0)
# Anti-SEO verdict (v156): core.js's own seoSure/seoVerdict, copied in so the page tests and the server share one rule
_c = open('files/core.js', encoding='utf-8').read()
_v = re.search(r'^export const seoSure = .*?\n^export const seoVerdict = .*?\n^export const betaGrid = .*?\n^export const betaAbove = .*?\n^export const betaGreater = .*?\n^export const betaDraw = .*?\n^export const median = .*?\n^export const quantile = .*?\n', _c, re.M | re.S)
assert _v, 'seoVerdict not found in core.js'
kpq += _v.group(0)
_tf = re.search(r'^export const txtFold = .*?\n^export const txtWords = .*?\n', _c, re.M | re.S)
assert _tf, 'txtFold not found in core.js'
kpq = _tf.group(0) + kpq
# Personalized order (M3): answers.js's "same meaning" word rule (a re-search in other words), copied in
_w = re.search(r'^const MEAN_STOP = .*?\n^const meanFold = .*?\n^const meanWords = .*?\n', _a, re.M | re.S)
_s = re.search(r'^export const sameMeaning = .*?^};\n', _a, re.M | re.S)
assert _w and _s, 'sameMeaning not found in answers.js'
kpq += _w.group(0) + _s.group(0)
# v194: the card's thing read from the results (kpFromResults) and Wikipedia's primary-topic test (prim), copied in
_r = re.search(r'^const KP_SITE = .*?^export const kpFromResults = .*?^};\n', _a, re.M | re.S)
_p = re.search(r'^const prim = .*?\n', _a, re.M)
assert _r and _p, 'kpFromResults/prim not found in answers.js'
kpq += _r.group(0) + _p.group(0)
# M6: the hand lists and listKinds, copied in for the side-by-side with the model's reading (server/06)
_k = [re.search(r'^(?:export )?const %s = .*?\n' % n, _c, re.M) for n in ('FORUM_SITE', 'PAYWALL_SITES', 'SCHOLAR', 'SHOP', 'COMMERCE', 'PUZZLE', 'SOCIAL')]
_l = re.search(r'^const kindHost = .*?^export const listKinds = .*?^};\n', _c, re.M | re.S)
assert all(_k) and _l, 'listKinds not found in core.js'
kpq += ''.join(x.group(0) for x in _k) + _l.group(0)
# v207 (task 14): the site-search rule (navName/navDist), copied in for the ranking check (server/15-rk)
_n = re.search(r'^export const navName = .*?^};\n^const lev = .*?^};\n^export const navDist = .*?^};\n', _c, re.M | re.S)
assert _n, 'navName not found in core.js'
kpq += _n.group(0)
# task 88: the page's anti-SEO signs (core seoSigns: copies, stale "best 20XX" lists, the model's mass-produced verdict)
# copied in, so the server applies anti-SEO once in its order (server/11 leadScore) and the page never reorders
_g = [re.search(p, _c, re.M | re.S) for p in (r'^export const regDomain = .*?^};\n', r'^const MON = .*?\n', r'^const DATE_RE = .*?\n', r'^export const cleanSnippet = .*?^};\n', r'^export const titleKey = .*?\n\n', r'^const staleBest = .*?^};\n', r'^const PAPER_HOST = .*?\n', r'^const snipWords = .*?^};\n', r'^const overlap = .*?\n', r'^export const seoSigns = .*?^};\n')]
assert all(_g), 'seoSigns parts not found in core.js'
kpq += ''.join(x.group(0) for x in _g)
# v216 (task 17): the dictionary rule (dictAsk/dictOff), copied in: server/11 drops dictionary pages for every tab
_d = re.search(r'^export const DICT_SITE = .*?^export const dictOff = .*?^};\n', _c, re.M | re.S)
assert _d, 'dictOff not found in core.js'
kpq += _d.group(0)
# v218 (task 21): the fixed fields per kind (CARD_KINDS/kindFacts), copied in: the server counts fills and tells the model
# the same fields the page shows
_f = re.search(r'^export const CARD_KINDS = .*?^export const kindFacts = .*?^};\n', _a, re.M | re.S)
assert _f, 'CARD_KINDS/kindFacts not found in answers.js'
kpq += _f.group(0)
# v247 (task 56): chipText (+CHIP_MAX), copied in: the Images/Videos/News search carries the default pill's meaning
_t = re.search(r'^const CHIP_MAX = .*?\n^export const chipText = .*?^};\n', _a, re.M | re.S)
assert _t, 'chipText not found in answers.js'
kpq += _t.group(0)
# v256 (task 58): the question-frame words and the answer-page test (relWords..answers), copied in: server/11
# answerFirst puts a "why is it called X" question's answer pages above the generic pages about X
_q = re.search(r'^const relToks = .*?^export const answers = .*?^};\n', _c, re.M | re.S)
_q0 = re.search(r'^const REL_STOP = .*?\n', _c, re.M)
assert _q and _q0, 'REL_STOP / relToks..answers not found in core.js'
kpq += _q0.group(0) + _q.group(0)
# v282 (task 42): the AI answer's size rule (aiSize), copied in: the server tells the model the size the page reserved
_z = re.search(r'^const AI_STEPS = .*?^export const aiSize = .*?^};\n', _c, re.M | re.S)
assert _z, 'aiSize not found in core.js'
kpq += _z.group(0)
server = ('// clean-titles server plugin: GENERATED by build.py from files/server/NN-*.js (edit those, not this file)\n'
          + f'const CT_FIXED = {json.dumps(fixed, sort_keys=True)};\n' + kpq + cat('server'))
open('files/index.js', 'w', encoding='utf-8').write(server)
print('index.js', len(server), 'chars')

# MAP.md: every feature (the "// =====" sections), function and server route with its file:line, so a chat reads
# only the lines it needs. Rewritten on every build; QUICKSTART links it.
def build_map():
    out = ['# clean-titles map (generated by build.py: do not edit)', '',
           'Every section, function and route in degoog/wip/files with its line. Read the lines you need (`sed -n A,Bp file`), not whole files.',
           'Server = files/server/NN-*.js (built into files/index.js), page = files/page/NN-*.js (built into files/ct-page.js after core.js + answers.js): edit the modules.', '']
    mods = sorted(glob.glob('files/server/[0-9][0-9]-*.js')) + sorted(glob.glob('files/page/[0-9][0-9]-*.js'))
    srcs = [m[len('files/'):] for m in mods] + ['core.js', 'answers.js', 'ctcheck.js', 'names.js', 'inline.js', 'safeoff.js', 'aittl.js', 'setcss.js', 'ct-wait.js']
    fn = re.compile(r'^(?:export )?(?:const|let|function|async function) ([A-Za-z_$][\w$]*)\s*(?:=\s*(?:async\s*)?(?:\(|[A-Za-z_$][\w$]*\s*=>|function)|\()')
    for f in srcs:
        p = f'files/{f}'
        if not os.path.exists(p): continue
        lines = open(p, encoding='utf-8').read().split('\n')
        out.append(f'## {f} ({len(lines)} lines)')
        route_path = None
        for i, l in enumerate(lines, 1):
            m = re.match(r'^// =====\s*(.+?)\s*=====', l)
            if m: out.append(f'- **{m.group(1)}** :{i}'); continue
            m = fn.match(l)
            if m: out.append(f'  - `{m.group(1)}` :{i}'); continue
            m = re.match(r'^\s+path: "(/[\w-]+)"', l)
            if m and f.startswith('server/'): out.append(f'  - route `{m.group(1)}` :{i}')
            m = re.match(r'^globalThis\.(\w+) =', l)
            if m: out.append(f'  - `globalThis.{m.group(1)}` :{i}')
        out.append('')
    css = open('files/custom.css', encoding='utf-8').read().split('\n')
    out.append(f'## custom.css ({len(css)} lines)')
    for i, l in enumerate(css, 1):
        m = re.match(r'^/\*\s*([^*]{3,90}?)(?::|\*/|\.|$)', l)
        if m: out.append(f'- {m.group(1).strip()} :{i}')
    # vision/app.py (ct-vision on the PC's GPU): functions and routes
    vp = 'files/vision/app.py'
    if os.path.exists(vp):
        vl = open(vp, encoding='utf-8').read().split('\n')
        out += ['', f'## vision/app.py ({len(vl)} lines)']
        for i, l in enumerate(vl, 1):
            m = re.match(r'^@app\.(get|post)\("(/[\w-]*)"', l)
            if m: out.append(f'  - route {m.group(1).upper()} `{m.group(2)}` :{i}'); continue
            m = re.match(r'^(?:async )?def (\w+)', l)
            if m: out.append(f'  - `{m.group(1)}` :{i}')
    out += ['', '## other', '- ../autoupdate-job.ps1: the PC\'s update job, run by its $watcher (one hidden process from the Startup folder; no scheduled task): wakes on a release ping, a saved ⚑ or next-run.txt; installs after degoog is unused for 15 s and no game runs; sends reports (Issue() puts update problems on the server)',
            '- ../install.ps1: generated by patch_installer.py; never read whole, grep it', '- test/*.test.js: bun tests (they load the BUILT ct-page.js / index.js); test/render.js: degoog\'s result template for tests',
            '- test/headless/run.cjs: headless Chrome check (layout shift, pass ms, endless-scroll page 2: page2/lost/ahead); stub page without rec/', '']
    open('MAP.md', 'w', encoding='utf-8').write('\n'.join(out))
    print('MAP.md', len(out), 'lines')
build_map()
# Lane heartbeat (v208, NEXT task 15): a claimed lane's every build keeps its claim alive (lane.sh beat pushes the work
# in progress to lane-tN), in the background, silent, never failing or slowing the build
try:
    import subprocess as _sp
    _gd = _sp.run(['git', 'rev-parse', '--absolute-git-dir'], capture_output=True, text=True).stdout.strip()
    # v215 (NEXT task 23): the last beat saw this lane's task edited on main: say so in every build until it's acked
    if _gd and os.path.exists(os.path.join(_gd, 'lane-changed')):
        print(open(os.path.join(_gd, 'lane-changed'), encoding='utf-8').read())
    if _gd and os.path.exists(os.path.join(_gd, 'lane-claim')):
        _sp.Popen(['sh', 'lane.sh', 'beat'], stdout=_sp.DEVNULL, stderr=_sp.DEVNULL, start_new_session=True)
except Exception:
    pass
