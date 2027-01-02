# ----- chat app (files/chatapp.ps1, copied in by patch_installer.py: edit that file, not this block) -----
# Task 313 (Alex 2026-12-28): his own chat app, Open WebUI, on the PC's model (Basalt's OpenAI API) with web search through
# degoog (/owui: a probe search, no AI answer of its own), memory across chats and Python in his browser (pyodide, its
# default engine; the model saves and reads memories with Open WebUI's own tools, tested 2026-12-28). One container, a
# pinned release, data in its own volume ct-chat-data, on 127.0.0.1:3020 only; tailscale serve puts it on the tailnet only
# (https :8445). Nothing goes to a hosted AI or phones home: Ollama, update checks, community sharing, model downloads
# (OFFLINE_MODE: the image's own CPU embedding model serves memory) and telemetry are off. Sign-in stays on and no account
# is made here: the first visit makes his (task 352: no password page, Tailscale's header signs him in). The key goes in by a file deleted at once, never on a command line or in this
# installer's output. A new pin = a new container, his data kept. No Basalt key on this PC (no model) = nothing to set up.
$chatImg = 'ghcr.io/open-webui/open-webui:v0.14.3'
# One app for everything (Alex 2026-12-31: "one app on anywhere", set up for him). This list is its ONE source: with
# ENABLE_PERSISTENT_CONFIG false the app never takes a setting from its database, so a change here always arrives (before, a
# setting counted only on the very first start) and nothing set twice can drift. His own look and chats are his account's, not
# these. Pages open through degoog (/owui-page). Titles are the one extra ask per chat (tags and follow-ups asked the 35B
# twice more after every answer). Long chats: older messages are summed up at 48000 tokens (the 35B holds 65536). Memory is off
# until the one shaped for Qwen is in (his words: a plan for how it starts first), so nothing has to be cleaned out of it.
# Calendar and notes are off (he uses Apple's). IFRAME_CSP: a page the 35B draws (graphs, models, animations) may load code,
# styles and fonts from three public libraries' hosts and nothing else, and can send nothing out.
$chatLibs = 'https://cdn.jsdelivr.net/npm/ https://cdnjs.cloudflare.com/ajax/libs/ https://unpkg.com/'
$chatEnv = [ordered]@{
  ENABLE_PERSISTENT_CONFIG = 'false'
  OPENAI_API_BASE_URL = 'http://192.168.127.254:18095/v1'; ENABLE_OLLAMA_API = 'false'; ENABLE_OPENAI_API = 'true'
  ENABLE_WEB_SEARCH = 'true'; WEB_SEARCH_ENGINE = 'searxng'; SEARXNG_QUERY_URL = 'http://degoog:4444/api/plugin/clean-titles/owui'
  WEB_SEARCH_RESULT_COUNT = '6'; BYPASS_WEB_SEARCH_WEB_LOADER = 'true'; BYPASS_WEB_SEARCH_EMBEDDING_AND_RETRIEVAL = 'true'
  WEB_LOADER_ENGINE = 'external'; EXTERNAL_WEB_LOADER_URL = 'http://degoog:4444/api/plugin/clean-titles/owui-page'; EXTERNAL_WEB_LOADER_API_KEY = 'none'
  ENABLE_MEMORIES = 'false'; ENABLE_CALENDAR = 'false'; ENABLE_NOTES = 'false'; ENABLE_AUTOMATIONS = 'true'; AUTOMATION_MAX_CONCURRENT = '1'
  ENABLE_CODE_INTERPRETER = 'true'; CODE_INTERPRETER_ENGINE = 'pyodide'; ENABLE_CODE_EXECUTION = 'true'; CODE_EXECUTION_ENGINE = 'pyodide'
  DEFAULT_MODELS = 'qwen4'; DEFAULT_MODEL_METADATA = '{"defaultFeatureIds":["web_search","code_interpreter"],"builtinTools":{"visualizations":true,"canvas":false,"knowledge":false,"users":false,"memory":false,"notes":false,"channels":false,"calendar":false,"tasks":false,"tools":false,"models":false,"skills":false,"subagents":false,"notifications":false,"image_generation":false,"video_generation":false}}'; DEFAULT_PROMPT_SUGGESTIONS = '[]'
  ENABLE_TITLE_GENERATION = 'true'; ENABLE_TAGS_GENERATION = 'false'; ENABLE_FOLLOW_UP_GENERATION = 'false'; ENABLE_AUTOCOMPLETE_GENERATION = 'false'
  ENABLE_CONTEXT_COMPACTION = 'true'; CONTEXT_COMPACTION_TOKEN_THRESHOLD = '48000'
  ENABLE_ARTIFACTS = 'true'; WHISPER_LANGUAGE = 'en'
  IFRAME_CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: $chatLibs; style-src 'unsafe-inline' $chatLibs; font-src data: $chatLibs; img-src data: blob:; media-src data: blob:; worker-src blob:; connect-src 'none'; form-action 'none'"
  CONTENT_SECURITY_POLICY = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: $chatLibs; style-src 'self' 'unsafe-inline' $chatLibs; font-src 'self' data: $chatLibs; img-src 'self' data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' data: blob:; frame-src 'self' data: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"
  REFERRER_POLICY = 'no-referrer'; ENABLE_TOOLS = 'false'
  WEBUI_AUTH = 'true'; OFFLINE_MODE = 'true'; HF_HUB_OFFLINE = '1'; ENABLE_VERSION_UPDATE_CHECK = 'false'; ENABLE_COMMUNITY_SHARING = 'false'; ENABLE_TETHER = 'false'
  ANONYMIZED_TELEMETRY = 'false'; DO_NOT_TRACK = 'true'; SCARF_NO_ANALYTICS = 'true'; ENABLE_OTEL = 'false'
}
# Task 352 (Alex 2026-12-30): no account page. Tailscale Serve adds the header Tailscale-User-Login (his tailnet address) and
# Tailscale-User-Name to each request, replacing any a client sends itself; Open WebUI signs that address in and, the first
# visit on an empty database, makes it the owner (admin). Anyone else on the tailnet comes in as "pending", never admin.
# WEBUI_AUTH stays true (false would open it to anything that reaches the port); the port stays on 127.0.0.1, never Funnel.
# If an account is already there when this runs, nothing about it changes (the header would make a second account next to
# it): the container is kept without the header settings and a line says so. The container is remade (his data kept)
# whenever its image or these settings (the label ct.cfg: a hash of them, never the key) differ from what is running.
# Talking with it: the PC's own speech helper (files/voice.py, started by the watcher: Ct.Voice). Only once it has said a sentence
# and heard it back on this PC; until then the app keeps its built-in listening and the phone's own voice.
$chatVoice = [ordered]@{
  AUDIO_STT_ENGINE = 'openai'; AUDIO_STT_OPENAI_API_BASE_URL = 'http://192.168.127.254:18097/v1'; AUDIO_STT_OPENAI_API_KEY = 'none'; AUDIO_STT_MODEL = 'local'
  AUDIO_TTS_ENGINE = 'openai'; AUDIO_TTS_OPENAI_API_BASE_URL = 'http://192.168.127.254:18097/v1'; AUDIO_TTS_OPENAI_API_KEY = 'none'; AUDIO_TTS_MODEL = 'local'; AUDIO_TTS_VOICE = 'F1'
}
$chatVoicePkgs = 'sherpa-onnx==2.0.4 sherpa-onnx-core==2.0.4 av==19.2.0 numpy==2.6.0'
$chatVoicePy = @'
@@VOICE@@
'@
function Sync-ChatVoice {
  $v = Join-Path $env:LOCALAPPDATA 'clean-titles\voice'; $py = Join-Path $env:LOCALAPPDATA 'clean-titles\tools\python\python\python.exe'
  if (-not (Test-Path $py)) { 'voice: not set up (no Python in clean-titles\tools yet)'; return }
  New-Item -ItemType Directory -Force $v | Out-Null
  $f = Join-Path $v 'voice.py'; $ready = Join-Path $v 'ready'
  $was = if (Test-Path $f) { [IO.File]::ReadAllText($f) } else { '' }
  $mark = $chatVoicePkgs + ' ' + ([BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($chatVoicePy))) -replace '-', '').Substring(0, 16)
  if ((Test-Path $ready) -and [IO.File]::ReadAllText($ready).Trim() -eq $mark -and $was -ceq $chatVoicePy) { $script:chatTalk = $true; return }
  Remove-Item $ready -ErrorAction SilentlyContinue
  try {
    $libs = Join-Path $v 'lib'; $lm = Join-Path $v 'lib.txt'
    if (-not ((Test-Path $lm) -and [IO.File]::ReadAllText($lm) -eq $chatVoicePkgs)) {
      Get-CimInstance Win32_Process -Filter "Name='python.exe' or Name='pythonw.exe'" | Where-Object { $_.CommandLine -like "*$f*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }  # its loaded files can't be replaced
      Start-Sleep -Milliseconds 500; Remove-Item $libs -Recurse -Force -ErrorAction SilentlyContinue
      $o = & $py -m pip install --quiet --disable-pip-version-check --no-deps --only-binary :all: --target $libs $chatVoicePkgs.Split(' ') 2>&1 | Out-String
      if ($LASTEXITCODE -ne 0) { throw "packages: $o" }
      [IO.File]::WriteAllText($lm, $chatVoicePkgs)
    }
    [IO.File]::WriteAllText($f, $chatVoicePy, (New-Object Text.UTF8Encoding $false))
    $o = (& $py $f setup $v 2>&1 | Out-String)
    $said = [regex]::Match($o, 'voice ready: [^\r\n]+').Value
    if ($LASTEXITCODE -ne 0 -or -not $said) { throw $o }
    [IO.File]::WriteAllText($ready, $mark); $script:chatTalk = $true
    $said
  } catch { $m = ("$($_.Exception.Message)" -replace '\s+', ' ').Trim(); "voice: not set up, the app keeps its own: $($m.Substring([Math]::Max(0, $m.Length - 240)))" }
}
$chatTrusted = [ordered]@{ WEBUI_AUTH_TRUSTED_EMAIL_HEADER = 'Tailscale-User-Login'; WEBUI_AUTH_TRUSTED_NAME_HEADER = 'Tailscale-User-Name' }
$chatCount = @'
import sqlite3, os
f = '/app/backend/data/webui.db'
print('users', sqlite3.connect(f).execute('select count(*) from user').fetchone()[0] if os.path.exists(f) else 0)
'@
function Get-ChatUsers($viaRun) {
  # how many accounts the chat app's database holds ($null = could not tell: then nothing is changed)
  try {
    $b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($chatCount))
    $py = "import base64;exec(base64.b64decode('$b64'))"
    $o = if ($viaRun) { docker run --rm --entrypoint python3 -v ct-chat-data:/app/backend/data $chatImg -c $py 2>&1 | Out-String } else { docker exec ct-chat python3 -c $py 2>&1 | Out-String }
    if ($o -match 'users (\d+)') { return [int]$Matches[1] }
  } catch {}
  return $null
}
function Get-ChatCfg($vars) {
  $t = (@($vars.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join "`n") + "`n$chatImg"
  $h = [Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($t))
  return ([BitConverter]::ToString($h) -replace '-', '').Substring(0, 24).ToLower()
}
function Sync-ChatApp {
  $kf = Join-Path $env:LOCALAPPDATA 'clean-titles\basalt\key.txt'
  if (-not (Test-Path $kf)) { return }
  # no double quotes inside the template: the native-command call strips them (labels print as map[ct.auth:trusted ct.cfg:abc...])
  $info = (docker inspect -f '{{.Config.Image}}|{{.Config.Labels}}' ct-chat 2>$null | Out-String).Trim()
  $have = $info.Split('|')[0]
  $haveCfg = if ($info -match 'ct\.cfg:([0-9a-f]+)') { $Matches[1] } else { '' }
  $haveAuth = if ($info -match 'ct\.auth:(trusted|password)') { $Matches[1] } else { '' }
  $trusted = $true
  if ($haveAuth -eq 'password') { $trusted = $false }  # an account was there: it stays as it is
  elseif ($haveAuth -ne 'trusted') {
    $n = if ($have -eq '') { 0 } else { Get-ChatUsers $false }  # no container: the volume is looked at below, once the image is pulled
    if ($null -eq $n -or $n -gt 0) { $trusted = $false }
  }
  $want = [ordered]@{}; foreach ($e in $chatEnv.GetEnumerator()) { $want[$e.Key] = $e.Value }; if ($script:chatTalk) { foreach ($e in $chatVoice.GetEnumerator()) { $want[$e.Key] = $e.Value } }
  if ($trusted) { foreach ($e in $chatTrusted.GetEnumerator()) { $want[$e.Key] = $e.Value } }
  $cfg = Get-ChatCfg $want; $auth = if ($trusted) { 'trusted' } else { 'password' }
  if ($have -ne $chatImg -or ($haveCfg -ne $cfg -and ($trusted -or $haveAuth -eq 'password'))) {
    $ef = Join-Path $env:TEMP "ct-chat-$PID.env"
    try {
      if ($have -ne $chatImg) {
        $o = docker pull $chatImg 2>&1 | Out-String
        if ($LASTEXITCODE -ne 0) { throw "pull failed: $o" }
        if ($have -eq '' -and $haveAuth -eq '') {  # no container: look at the volume with the image just pulled
          $n = Get-ChatUsers $true
          if ($null -ne $n -and $n -gt 0) { $trusted = $false } elseif ($null -eq $n) { $trusted = $false }
          if (-not $trusted) { $want = [ordered]@{}; foreach ($e in $chatEnv.GetEnumerator()) { $want[$e.Key] = $e.Value }; if ($script:chatTalk) { foreach ($e in $chatVoice.GetEnumerator()) { $want[$e.Key] = $e.Value } }; $cfg = Get-ChatCfg $want; $auth = 'password' }
        }
      }
      docker rm -f ct-chat 2>&1 | Out-Null
      $lines = @($want.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) + "OPENAI_API_KEY=$((Get-Content $kf -Raw).Trim())"
      [IO.File]::WriteAllText($ef, ($lines -join "`n") + "`n", (New-Object Text.UTF8Encoding $false))
      $o = docker run -d --name ct-chat --network ct-net --restart unless-stopped -p 127.0.0.1:3020:8080 --memory 2g --cpus 2 --label ct.cfg=$cfg --label ct.auth=$auth -v ct-chat-data:/app/backend/data --env-file $ef $chatImg 2>&1 | Out-String
      if ($LASTEXITCODE -ne 0) { throw "run failed: $o" }
      "chat app: Open WebUI $($chatImg.Split(':')[-1]) set up (" + $(if ($trusted) { 'the first visit from your Tailscale devices makes your account, no password' } else { 'an account already exists: it still asks for its password, nothing about it changed' }) + ')'
    } catch { $m = "$($_.Exception.Message)".Trim(); "chat app: not set up: $($m.Substring(0, [Math]::Min(200, $m.Length)))" }
    finally { Remove-Item $ef -ErrorAction SilentlyContinue }
  } elseif (-not $trusted) { "chat app: an account already exists, so it still asks for its password (the no-password sign-in was not turned on, nothing about the account changed)" }
  try { if (-not ((& tailscale.exe serve status 2>&1 | Out-String) -match ':8445\b')) { & tailscale.exe serve --bg --https=8445 http://127.0.0.1:3020 2>&1 | Out-Null } } catch {}
}
# Task 316 (Alex 2026-12-28): the one loaded model offered two ways, picked in the model list: "Qwen" (thinking off, as the AI box
# uses it) and "Qwen Thinking" (task 338's name; 316 called it "Qwen, think harder") (thinking on at Basalt's reasoning_effort "low": on 64 made-up questions with known answers
# low got 64 right in 107 s, high 64 in 156 s, off 55 in 160 s; room for the thought: 16000 answer tokens, the model's own
# temperature 1.0 / top_p 0.95 / top_k 20). Same model, nothing more loaded. Open WebUI keeps these as model settings in its own
# database (no env var for them), so this adds the two rows once his account exists (the first visit makes it; until then it
# does nothing and a later run does it). A row already there is never touched: his own edits of them stay.
$chatSeed = @'
import sqlite3, json, time, uuid
c = sqlite3.connect('/app/backend/data/webui.db', timeout=20)
u = c.execute("select id from user where role='admin' order by created_at limit 1").fetchone()
if not u:
    print('no account yet'); raise SystemExit
bid = c.execute("select id from model where id='qwen4'").fetchone()
now = int(time.time())
meta = {"profile_image_url": None, "background_image_url": None, "i18n": None, "knowledge": None, "subagents": None, "voice": None, "voice_avatar": None, "capabilities": {"vision": True}}
rows = [
  ('qwen4', None, 'Qwen', {"reasoning_effort": "none"}, 'Answers at once, no thinking (as the AI box does).'),
  ('qwen4-think', 'qwen4', 'Qwen Thinking', {"reasoning_effort": "low", "temperature": 1.0, "top_p": 0.95, "top_k": 20, "max_tokens": 16000}, 'Thinks first, then answers: for maths, logic and code.'),
]
# task oneapp-short: short, plain answers (35B wrote 2.8x the words of the model people picked); bench 24 made-up everyday questions
# with and without it: Qwen 3988 -> 1753 words, Qwen Thinking 7222 -> 1897, every needed fact kept; the 40 sums/code/letter questions
# (normal 607 vs 608 right of 640, thinking 80 vs 61-68 of 80). Given once to a row with no system prompt; his own edit stays.
SHORT = '''Be brief: as few words as you can, only what is needed. For facts, choices and how-to, the answer is the first line. For sums, puzzles, counting and what code prints, first go through the items one at a time (each list item, each letter, each step) in short lines, never skipping one, then end with the last line "Answer: ...". Use plain everyday words and short sentences. No greeting, no praise, no repeating the question, no closing summary, no offer of more help. Never cut a safety warning or a step the task needs. For code, give the code and at most one line about it.'''
# task oneapp-writeup: the write-up how-to (test/writeup/write.txt, the same words) follows SHORT in the same system prompt; it says
# itself it is for write-ups only. Bench 12 made-up write-up asks x3 x both entries, with and without: test/writeup/README.md.
WRITE = '''Write-ups: only when the user asks you to write a document of a named kind (write up my lab, a reflection, a design critique, a research summary, a report, an essay, a letter), usually with the material to write it from. Any other ask (a question, an explanation, a comparison, a list of tips, a plot summary, a sum) is not one: answer it exactly as above, with no headings, table or bold. Only inside a write-up is the length the one asked for instead of as short as possible. Tone: plain, clear, polished; first person where the task asks for it (my own lab, my own reflection), otherwise no "I". Form: always at least two simple "## Heading" lines, even in a short piece, each followed by connected sentences. Each point is one claim and one concrete example taken from the task. No bold, no bullets, and a table only for results. Cover every point the task asks for, in its order, and nothing extra: no introduction about what you will do, no closing summary, no advice nobody asked for. Keep to the length asked, within a tenth, so a short ask gets short paragraphs. Never use em dashes, semicolons, "not X but Y", lists of three for effect, or words like crucial, delve, robust, landscape, pivotal, foster, leverage, testament, highlight. Never make up a source, quote, name or number: use only what the task gives. When a fact the task asks for is missing, still write the whole piece and say in one plain sentence where it belongs that the fact is missing; never ask a question back.
Example of a write-up only, for "Lab write-up, first person: does the mass of a pendulum bob change its period? 50 g and 100 g bobs on a 1.0 m string, ten swings timed: 20.1 s and 20.2 s.":
## Aim
I wanted to find out whether the mass of a pendulum bob changes how long one swing takes.
## Method
I hung a 50 g bob and then a 100 g bob from the same 1.0 m string and timed ten swings of each with a phone stopwatch.
## Results
| Bob | Time for ten swings |
|---|---|
| 50 g | 20.1 s |
| 100 g | 20.2 s |
## Conclusion
The two times differ by 0.1 s, which is about the error of starting and stopping a stopwatch by hand, so I found no effect of mass. The task gives no number of repeats, so I cannot say how steady these times are.'''
FULL = SHORT + "\n\n" + WRITE
n = 0
# task 338: the entry added by task 316 under its old name gets the new name and description once; a name he chose stays
for r in c.execute("select meta from model where id='qwen4-think' and name='Qwen, think harder'").fetchall():
    m = json.loads(r[0] or '{}'); m["description"] = rows[1][4]
    c.execute("update model set name=?, meta=?, updated_at=? where id='qwen4-think' and name='Qwen, think harder'", (rows[1][2], json.dumps(m), now))
    print('renamed')
for i, b, name, params, d in rows:
    if c.execute("select 1 from model where id=?", (i,)).fetchone():
        ex = c.execute("select meta from model where id=?", (i,)).fetchone()
        # task 330: Basalt reads pictures now; a row made before that gets the picture button once (his other edits stay)
        m = json.loads(ex[0] or '{}'); cp = m.get("capabilities") or {}
        ch = False
        if "vision" not in cp:
            cp["vision"] = True; m["capabilities"] = cp; ch = True
        # task oneapp-short: a row that has no system prompt gets the short-answers one, once; his own edit (or clearing it) stays
        pj = json.loads(c.execute("select params from model where id=?", (i,)).fetchone()[0] or '{}')
        if not m.get("short_seeded"):
            m["short_seeded"] = True; ch = True
            if not (pj.get("system") or '').strip():
                pj["system"] = SHORT
                c.execute("update model set params=? where id=?", (json.dumps(pj), i))
        # task oneapp-writeup: a row still on exactly the short-answers prompt gets the write-up how-to added, once; his own edit stays
        if not m.get("writeup_seeded"):
            m["writeup_seeded"] = True; ch = True
            if (pj.get("system") or '').strip() == SHORT:
                pj["system"] = FULL
                c.execute("update model set params=? where id=?", (json.dumps(pj), i))
        if ch:
            c.execute("update model set meta=?, updated_at=? where id=?", (json.dumps(m), now, i))
        continue
    m = dict(meta); m["description"] = d; m["short_seeded"] = True; m["writeup_seeded"] = True; params = dict(params); params["system"] = FULL
    c.execute("insert into model (id,user_id,base_model_id,name,params,meta,updated_at,created_at,is_active,version_id) values (?,?,?,?,?,?,?,?,1,?)",
              (i, u[0], b, name, json.dumps(params), json.dumps(m), now, now, str(uuid.uuid4())))
    c.execute("insert into access_grant (id,resource_type,resource_id,principal_type,principal_id,permission,created_at) values (?,?,?,?,?,?,?)",
              (str(uuid.uuid4()), 'model', i, 'user', '*', 'read', now))
    n += 1
# task oneapp-turn2: Open WebUI v0.14.3 (the newest release, 2026-12-18) sends web_search and code_interpreter as true on the first
# message of a new chat and as false on every later one until the page is reloaded, so the second ask loses search, page reading and
# code and the engine re-reads the ~5,300-token start. No setting fixes it (the model rows' defaults change nothing). One global
# filter, run on the server for every chat message of both entries, turns both on again. Side effect: the search and code buttons
# under the message box no longer switch them off (off = on again on the next message). Our code: kept current on every run;
# switched off or made non-global in the admin panel, it stays that way.
TURN2 = """class Filter:
    def inlet(self, body: dict) -> dict:
        f = body.get("features")
        if not isinstance(f, dict):
            f = {}
        f["web_search"] = True
        f["code_interpreter"] = True
        body["features"] = f
        return body
"""
fx = c.execute("select content from function where id='ct_tools_on'").fetchone()
if not fx:
    c.execute("insert into function (id,user_id,name,type,content,meta,valves,is_active,is_global,updated_at,created_at,version_id) values (?,?,?,?,?,?,?,1,1,?,?,?)",
              ('ct_tools_on', u[0], 'Tools always on', 'filter', TURN2, json.dumps({"description": "Keeps web search and code on for every message (the app turns them off after the first message of a chat).", "manifest": {}}), '{}', now, now, str(uuid.uuid4())))
    print('filter added')
elif fx[0] != TURN2:
    c.execute("update function set content=?, updated_at=? where id='ct_tools_on'", (TURN2, now))
    print('filter updated')
c.commit(); print('added %d' % n)
'@
# Task 346: the seed used to go in through `docker exec -i ct-chat python3 -` (stdin from the pipeline). On this PC the
# podman client never returned from that (its python had long finished; stale `podman.exe exec -i ct-chat python3 -` stayed
# for hours), so every install stopped there with no output until the watcher's 30 min limit ended it (2026-12-29 21:18
# on: v572's installs, 14 of them). Now: no stdin (the script goes in as base64 on the command line), and the call is
# stopped after 60 s whatever happens.
function Invoke-ChatPy($code) { # python inside the chat app's container; what it printed, or $null after 60 s
  $b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($code))
  $al = 'exec ct-chat python3 -c "import base64;exec(base64.b64decode(''' + $b64 + '''))"'
  $psi = New-Object Diagnostics.ProcessStartInfo $(if ($ctPodman) { 'podman.exe' } else { 'docker.exe' }), $al
  $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.RedirectStandardInput = $true; $psi.CreateNoWindow = $true
  $pr = [Diagnostics.Process]::Start($psi); $pr.StandardInput.Close()
  $oT = $pr.StandardOutput.ReadToEndAsync(); $eT = $pr.StandardError.ReadToEndAsync()
  if (-not $pr.WaitForExit(60000)) { try { $pr.Kill() } catch {}; return $null }
  return ($oT.Result + $eT.Result).Trim()
}
function Sync-ChatModels {
  try {
    $r = Invoke-ChatPy $chatSeed
    if ($null -eq $r) { "chat app: the model list was not checked (no answer in 60 s)"; return }
    if ($r -match 'added [1-9]') { "chat app: the two ways to ask (normal, thinking) added to the model list" }
    if ($r -match 'filter (added|updated)') { "chat app: search and code stay on for every message of a chat" }
    if ($r -match 'renamed') { "chat app: 'Qwen, think harder' is now 'Qwen Thinking'" }
  } catch {}
}
# The look (Alex 2027-01-01: "it looks like some toy"): Open WebUI loads static/custom.css on every page, empty as shipped. It is
# written into the folder the app copies from at each start and the one it serves now, so no restart is needed. Hidden, not
# removed: everything still works by its address. His own instance, one person (LICENSE: branding may change up to 50 users).
$chatCss = @'
/* one quiet look for the chat app: system font, one grey scale, only the controls that get used */
:root{--ct-bg:#121212;--ct-side:#0d0d0e;--ct-field:#1b1b1d;--ct-line:#2a2a2d;--ct-text:#ececee;--ct-dim:#98989f}
html.dark,html.dark body{--color-base-900:var(--ct-bg);--color-base-950:var(--ct-side);background:var(--ct-bg)}
body,button,input,textarea,.markdown-prose,.input-prose{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI Variable Text","Segoe UI",Inter,system-ui,sans-serif!important;-webkit-font-smoothing:antialiased}
/* home: nothing but the box */
[aria-label=Widgets]>[data-id=greeting],[aria-label=Widgets]>[data-id=activity]{display:none!important}
button[aria-label="Edit Home"],#temporary-chat-button[aria-pressed=false],nav button[aria-label=Tabs],nav button[aria-label=Status]{display:none!important}
[aria-label=Widgets]{display:block!important}
[aria-label=Widgets]>[data-id=composer]{margin:0!important}
/* the box */
#message-input-container{background:var(--ct-field)!important;border:1px solid var(--ct-line)!important;border-radius:24px!important;box-shadow:none!important;backdrop-filter:none!important}
#message-input-container:focus-within{border-color:#434348!important}
#chat-input,#chat-input p{font-size:16px!important;line-height:24px!important;color:var(--ct-text)}
#chat-input p.is-editor-empty::before{color:var(--ct-dim)!important}
#chat-input-container{padding:12px 10px 4px!important}
#message-input-container button[aria-label="Model controls"],#message-input-container div[aria-hidden=true].h-4{display:none!important}
#message-input-container button[aria-label="Voice mode"]{background:transparent!important;color:var(--ct-dim)!important}
#input-menu-button,#voice-input-button{color:var(--ct-dim)!important}
#model-selector-model-button>div{color:var(--ct-dim)!important;font-size:14px!important}
/* a chat */
nav h1{font-size:15px!important;font-weight:600!important;color:var(--ct-text)!important}
nav button{color:var(--ct-dim)!important}
#response-message-model-name,.assistant-message-profile-image,#messages-container [role=listitem]>div:has(>time),#messages-container time{display:none!important}
.markdown-prose{font-size:16px!important;line-height:1.6!important;color:var(--ct-text)!important}
.markdown-prose strong{font-weight:600}
.user-message .rounded-3xl,.user-message [class*=rounded-3xl]{background:#242427!important;border-radius:20px!important}
#messages-container button:is([aria-label="Fork chat"],[aria-label="Continue Response"]),[id^=message-]:not(.user-message) .buttons>*>button[aria-label=Edit],[id^=message-]:not(.user-message) button.visible[aria-label=Edit]{display:none!important}
#messages-container button:is([aria-label=Copy],[aria-label="Read Aloud"],[aria-label="Good Response"],[aria-label="Bad Response"],[aria-label=Regenerate]){color:#77777e!important}
/* code: one flat panel */
.markdown-prose div:has(>.sticky .copy-code-button),.markdown-prose .rounded-2xl:has(.copy-code-button){background:#161618!important;border:1px solid var(--ct-line)!important;border-radius:12px!important}
.markdown-prose [class*=language-],.markdown-prose [class*=language-] *:not(span){background:transparent!important}
.markdown-prose .cm-gutters{display:none!important}
.markdown-prose .cm-content{padding:6px 14px 12px!important}
.markdown-prose .cm-scroller{overflow-x:auto!important}
div:has(>.buttons .copy-code-button),.sticky:has(.copy-code-button),.sticky:has(~* .copy-code-button){background:transparent!important}
.markdown-prose .buttons button:not(.copy-code-button):has(>div:first-child){display:none!important}
button[aria-label=Tabs],button[aria-label=Status]{display:none!important}
/* the menu: new chat, search, your chats, you */
#sidebar{background:var(--ct-side)!important;border-color:var(--ct-line)!important}
#sidebar [data-id=library],#sidebar [data-id=workspace],#sidebar button[aria-label=Notifications],#sidebar .sidebar>a,#sidebar span.bg-green-500,#sidebar span:has(>.bg-green-500){display:none!important}
#sidebar .sidebar{justify-content:flex-end!important}
#sidebar .w-full:has(>*>*>#sidebar-folders-button),#sidebar div:has(>div>#sidebar-chats-button),#sidebar div:has(>#sidebar-chats-button){display:none!important}
#sidebar [data-id] .leading-5,#sidebar-chat-item div{font-size:15px!important}
#sidebar [data-id]>a,#sidebar [data-id]>button{height:40px!important}
#sidebar-chat-item{padding-top:9px!important;padding-bottom:9px!important;border-radius:10px!important}
#sidebar-chats-content h3{font-size:13px!important;padding-bottom:6px}
/* feels like an app (Alex 2027-01-02): the page never bounces or zooms, controls don't select like text, a press shows at once */
html,body{overscroll-behavior:none}
@media (hover:none) and (pointer:coarse){
 button,a,nav,label,summary,[role=button],[role=menuitem],#sidebar{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation}
 .markdown-prose a{-webkit-user-select:auto;user-select:auto;-webkit-touch-callout:default}
 #sidebar{touch-action:pan-y}
 #sidebar .overflow-y-auto,#messages-container{overscroll-behavior:contain}
 button:active,[role=button]:active,[role=menuitem]:active,#sidebar a:active{opacity:.55}
}
/* phone: box at the thumb, 44 px targets */
@media (max-width:767px){
 #chat-pane:has([aria-label=Widgets])>.flex.h-full{align-items:flex-end!important}
 #chat-pane:has([aria-label=Widgets]) .m-auto{margin:0!important;padding-bottom:calc(12px + env(safe-area-inset-bottom))!important}
 nav button{min-width:44px!important;min-height:44px!important}
 #input-menu-button,#voice-input-button,#message-input-container button[aria-label="Voice mode"]{min-width:40px;min-height:40px;display:flex;align-items:center;justify-content:center}
 #messages-container button.visible{width:40px!important;height:40px!important}
}

#sidebar-library-button,#sidebar-workspace-button,a[href="/library"],a[href="/workspace"]{display:none!important}
#sidebar .justify-between.h-6:has(#sidebar-folders-button),#sidebar .justify-between.h-6:has(#sidebar-chats-button){display:none!important}
'@
# The Home Screen app's behaviour (loaded by every page as static/loader.js, empty as shipped) and its "PC isn't answering" screen
$chatAppJs = @'
// on his Home Screen only: behaves like an app (Alex 2027-01-02). In a browser tab this does nothing
(() => {
  if (!(navigator.standalone === true || matchMedia('(display-mode: standalone)').matches)) return;
  const L = localStorage, S = sessionStorage, get = (k) => { try { return JSON.parse(L.getItem(k)); } catch { return null; } };
  // PC not answering: our own screen instead of Safari's error
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/ct-sw.js').catch(() => {});
  // iOS may start it afresh instead of waking it: back to the chat he left (within the hour) and what he had typed
  try {
    const fresh = !S.getItem('ct-open'); S.setItem('ct-open', '1');
    if (fresh) {
      for (const [k, v] of Object.entries(get('ct-drafts') || {})) if (S.getItem(k) === null) S.setItem(k, v);
      const last = get('ct-last');
      if (location.pathname === '/' && !location.search && last && Date.now() - last.t < 36e5 && /^\/c\/[\w-]+$/.test(last.p)) location.replace(last.p);
    }
  } catch {}
  const save = () => { try {
    L.setItem('ct-last', JSON.stringify({ p: location.pathname, t: Date.now() }));
    const d = {}; for (let i = 0; i < S.length; i++) { const k = S.key(i), v = S.getItem(k); if (k.startsWith('chat-input') && v.length < 1e5) d[k] = v; }
    L.setItem('ct-drafts', JSON.stringify(d));
  } catch {} };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
  addEventListener('pagehide', save);
  // iOS can leave the page short after the keyboard closes: measured again only when it did
  const tall = {}, side = () => (innerWidth > innerHeight && !document.activeElement?.isContentEditable ? 'wide' : 'tall') + innerWidth;
  const note = () => { tall[side()] = Math.max(tall[side()] || 0, innerHeight); };
  note(); addEventListener('resize', note);
  document.addEventListener('focusout', () => setTimeout(() => {
    const a = document.activeElement; if (a && (a.isContentEditable || /^(INPUT|TEXTAREA)$/.test(a.tagName))) return;
    if (innerHeight >= (tall[side()] || 0) - 4) return;
    const root = document.querySelector('.app') || document.body.firstElementChild, m = document.getElementById('messages-container'), y = m?.scrollTop;
    if (!root) return; const was = root.style.display; root.style.display = 'none'; void root.offsetHeight; root.style.display = was; if (m) m.scrollTop = y;
  }, 300));
})();
'@
$chatSw = @'
// the Home Screen app's own screen for when the PC does not answer. It keeps nothing of the chats and touches only page openings
const PAGE = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name=theme-color content=#121212><title>Qwen</title>
<style>html,body{height:100%;margin:0;background:#121212;color:#ececee;font:16px/1.5 -apple-system,system-ui,sans-serif;overscroll-behavior:none}body{display:grid;place-content:center;text-align:center;padding:0 32px;-webkit-user-select:none;user-select:none}h1{font-size:20px;font-weight:600;margin:0 0 6px}p{margin:0;color:#98989f}i{width:22px;height:22px;margin:0 auto 20px;border:2px solid #2a2a2d;border-top-color:#98989f;border-radius:50%;animation:t 1s linear infinite}@keyframes t{to{transform:rotate(1turn)}}</style>
<i></i><h1>Your PC isn't answering</h1><p>Trying again by itself. If it stays like this, check that Tailscale is on and the PC is online.</p>
<script>let b=0;const t=async()=>{if(b||document.hidden)return;b=1;try{const c=new AbortController,x=setTimeout(()=>c.abort(),5000),r=await fetch('/health',{cache:'no-store',signal:c.signal});clearTimeout(x);if(r.ok)return location.reload()}catch{}b=0};setInterval(t,3000);document.addEventListener('visibilitychange',t)</script>`;
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith((async () => {
    try {
      const r = await Promise.race([fetch(e.request), new Promise((_, no) => setTimeout(no, 8000))]);
      if (r.status < 502 || r.status > 504) return r;
    } catch {}
    return new Response(PAGE, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  })());
});
'@
function Sync-ChatLook {
  $said = @()
  foreach ($x in @(@('custom.css', $chatCss, 'static'), @('loader.js', $chatAppJs, 'static'), @('ct-sw.js', $chatSw, 'root'))) {
    try {
      $c = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($x[1].Replace("`r", '')))
      $to = if ($x[2] -eq 'root') { "('/app/build',)" } else { "('/app/build/static','/app/backend/open_webui/static')" }
      $r = Invoke-ChatPy ("import os,base64`nc=base64.b64decode('$c')`nn=0`nt=$to`nfor d in t:`n  f=d+'/$($x[0])'`n  if os.path.isdir(d):`n    n+=1`n    if not os.path.exists(f) or open(f,'rb').read()!=c: open(f,'wb').write(c); print('look set')`nif n<len(t): print('look folder missing')")
      if ($null -eq $r) { $said += "$($x[0]) not checked (no answer in 60 s)" }
      elseif ($r -match 'look folder missing|Error') { $said += "$($x[0]) did not go in: its folder moved" }
      elseif ($r -match 'look set') { $said += "$($x[0]) is in" }
    } catch {}
  }
  if ($said.Count) { 'chat app look: ' + ($said -join '; ') }
}
$script:chatTalk = $false; Sync-ChatVoice
Sync-ChatApp
Sync-ChatModels
Sync-ChatLook
$ctT['chat'] = $ctSw.Elapsed.TotalSeconds
# ----- end chat app -----
