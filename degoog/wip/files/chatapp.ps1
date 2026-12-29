# ----- chat app (files/chatapp.ps1, copied in by patch_installer.py: edit that file, not this block) -----
# Task 313 (Alex 2026-12-28): his own chat app, Open WebUI, on the PC's model (Basalt's OpenAI API) with web search through
# degoog (/owui: a probe search, no AI answer of its own), memory across chats and Python in his browser (pyodide, its
# default engine; the model saves and reads memories with Open WebUI's own tools, tested 2026-12-28). One container, a
# pinned release, data in its own volume ct-chat-data, on 127.0.0.1:3020 only; tailscale serve puts it on the tailnet only
# (https :8445). Nothing goes to a hosted AI or phones home: Ollama, update checks, community sharing, model downloads
# (OFFLINE_MODE: the image's own CPU embedding model serves memory) and telemetry are off. Sign-in stays on and no account
# is made here: the first visit makes his. The key goes in by a file deleted at once, never on a command line or in this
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
function Sync-ChatApp {
  $kf = Join-Path $env:LOCALAPPDATA 'clean-titles\basalt\key.txt'
  if (-not (Test-Path $kf)) { return }
  $have = (docker inspect -f '{{.Config.Image}}' ct-chat 2>$null | Out-String).Trim()
  if ($have -ne $chatImg) {
    $ef = Join-Path $env:TEMP "ct-chat-$PID.env"
    try {
      $o = docker pull $chatImg 2>&1 | Out-String
      if ($LASTEXITCODE -ne 0) { throw "pull failed: $o" }
      docker rm -f ct-chat 2>&1 | Out-Null
      $lines = @($chatEnv.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) + "OPENAI_API_KEY=$((Get-Content $kf -Raw).Trim())"
      [IO.File]::WriteAllText($ef, ($lines -join "`n") + "`n", (New-Object Text.UTF8Encoding $false))
      $o = docker run -d --name ct-chat --network ct-net --restart unless-stopped -p 127.0.0.1:3020:8080 --memory 2g --cpus 2 -v ct-chat-data:/app/backend/data --env-file $ef $chatImg 2>&1 | Out-String
      if ($LASTEXITCODE -ne 0) { throw "run failed: $o" }
      "chat app: Open WebUI $($chatImg.Split(':')[-1]) set up (first visit makes his account)"
    } catch { $m = "$($_.Exception.Message)".Trim(); "chat app: not set up: $($m.Substring(0, [Math]::Min(200, $m.Length)))" }
    finally { Remove-Item $ef -ErrorAction SilentlyContinue }
  }
  try { if (-not ((& tailscale.exe serve status 2>&1 | Out-String) -match ':8445\b')) { & tailscale.exe serve --bg --https=8445 http://127.0.0.1:3020 2>&1 | Out-Null } } catch {}
}
Sync-ChatApp
$ctT['chat'] = $ctSw.Elapsed.TotalSeconds
# ----- end chat app -----
