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
$chatEnv = [ordered]@{
  OPENAI_API_BASE_URL = 'http://192.168.127.254:18095/v1'; ENABLE_OLLAMA_API = 'false'; ENABLE_OPENAI_API = 'true'
  ENABLE_WEB_SEARCH = 'true'; WEB_SEARCH_ENGINE = 'searxng'; SEARXNG_QUERY_URL = 'http://degoog:4444/api/plugin/clean-titles/owui'
  WEB_SEARCH_RESULT_COUNT = '6'; BYPASS_WEB_SEARCH_WEB_LOADER = 'true'; BYPASS_WEB_SEARCH_EMBEDDING_AND_RETRIEVAL = 'true'
  ENABLE_MEMORIES = 'true'
  ENABLE_CODE_INTERPRETER = 'true'; CODE_INTERPRETER_ENGINE = 'pyodide'; ENABLE_CODE_EXECUTION = 'true'; CODE_EXECUTION_ENGINE = 'pyodide'
  DEFAULT_MODEL_METADATA = '{"defaultFeatureIds":["web_search","code_interpreter"]}'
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
  $want = [ordered]@{}; foreach ($e in $chatEnv.GetEnumerator()) { $want[$e.Key] = $e.Value }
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
          if (-not $trusted) { $want = [ordered]@{}; foreach ($e in $chatEnv.GetEnumerator()) { $want[$e.Key] = $e.Value }; $cfg = Get-ChatCfg $want; $auth = 'password' }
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
        if "vision" not in cp:
            cp["vision"] = True; m["capabilities"] = cp
            c.execute("update model set meta=?, updated_at=? where id=?", (json.dumps(m), now, i))
        continue
    m = dict(meta); m["description"] = d
    c.execute("insert into model (id,user_id,base_model_id,name,params,meta,updated_at,created_at,is_active,version_id) values (?,?,?,?,?,?,?,?,1,?)",
              (i, u[0], b, name, json.dumps(params), json.dumps(m), now, now, str(uuid.uuid4())))
    c.execute("insert into access_grant (id,resource_type,resource_id,principal_type,principal_id,permission,created_at) values (?,?,?,?,?,?,?)",
              (str(uuid.uuid4()), 'model', i, 'user', '*', 'read', now))
    n += 1
c.commit(); print('added %d' % n)
'@
# Task 346: the seed used to go in through `docker exec -i ct-chat python3 -` (stdin from the pipeline). On this PC the
# podman client never returned from that (its python had long finished; stale `podman.exe exec -i ct-chat python3 -` stayed
# for hours), so every install stopped there with no output until the watcher's 30 min limit ended it (2026-12-29 21:18
# on: v572's installs, 14 of them). Now: no stdin (the script goes in as base64 on the command line), and the call is
# stopped after 60 s whatever happens.
function Sync-ChatModels {
  try {
    $b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($chatSeed))
    $al = 'exec ct-chat python3 -c "import base64;exec(base64.b64decode(''' + $b64 + '''))"'
    $psi = New-Object Diagnostics.ProcessStartInfo $(if ($ctPodman) { 'podman.exe' } else { 'docker.exe' }), $al
    $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.RedirectStandardInput = $true; $psi.CreateNoWindow = $true
    $pr = [Diagnostics.Process]::Start($psi); $pr.StandardInput.Close()
    $oT = $pr.StandardOutput.ReadToEndAsync(); $eT = $pr.StandardError.ReadToEndAsync()
    if (-not $pr.WaitForExit(60000)) { try { $pr.Kill() } catch {}; "chat app: the model list was not checked (no answer in 60 s)"; return }
    $r = ($oT.Result + $eT.Result).Trim()
    if ($r -match 'added [1-9]') { "chat app: the two ways to ask (normal, thinking) added to the model list" }
    if ($r -match 'renamed') { "chat app: 'Qwen, think harder' is now 'Qwen Thinking'" }
  } catch {}
}
Sync-ChatApp
Sync-ChatModels
$ctT['chat'] = $ctSw.Elapsed.TotalSeconds
# ----- end chat app -----
