# Runs inside a small docker-cli container (so a long first build never holds up the installer): builds ct-vision
# when its files changed, (re)starts it on the GPU next to degoog (CPU if Docker has no GPU), drops older builds.
set -e
cd /src
TAG="ct-vision:$(cat tag)"
docker image inspect "$TAG" >/dev/null 2>&1 || docker build -q -t "$TAG" . >/dev/null
cur=$(docker inspect -f '{{.Config.Image}}' ct-vision 2>/dev/null || true)
if [ "$cur" != "$TAG" ] || [ "$(docker inspect -f '{{.State.Running}}' ct-vision 2>/dev/null)" != "true" ]; then
  docker rm -f ct-vision >/dev/null 2>&1 || true
  # Caps so it can never crowd the PC: 6 GB RAM, 4 CPU cores; the GPU only works while you search
  if ! docker run -d --name ct-vision --network ct-net --restart unless-stopped --gpus all --memory 6g --cpus 4 -v ct-vision-cache:/cache "$TAG" >/dev/null; then
    docker rm -f ct-vision >/dev/null 2>&1 || true
    docker run -d --name ct-vision --network ct-net --restart unless-stopped --memory 6g --cpus 4 -v ct-vision-cache:/cache "$TAG" >/dev/null
  fi
fi
for i in $(docker images ct-vision --format '{{.Repository}}:{{.Tag}}'); do [ "$i" = "$TAG" ] || docker rmi "$i" >/dev/null 2>&1 || true; done
echo "ct-vision ready: $TAG"
# v335 (task 95, GATE.md v335): the llama.cpp probe, once per probe version. Same chat model as GGUF in llama.cpp's
# own CUDA server image, run only while the plugin (server/20-llmp.js) has ct-vision's chat model parked, so it
# measures the setup a real ct-llm would have. Talks to the plugin through files in its folder (P.*): want (GGUF
# candidates, "repo file" per line) -> ready / err (here) -> go (run id, chat parked) -> up (here: "id ok|fail ...")
# -> end (run id: stop it) ... -> done (never again). Waits at most 2 days; a newer setup.sh takes over (pid file).
set +e
IMG=ghcr.io/ggml-org/llama.cpp:server-cuda-b12855
IMG13=ghcr.io/ggml-org/llama.cpp:server-cuda13-b12855
P=/app/data/plugins/clean-titles/llm-probe-1
dg() { c=$(docker ps -q --filter volume=/app/data | head -n 1); [ -n "$c" ] && docker exec -i "$c" sh -c "$1"; }
get() { dg "cat $P.$1 2>/dev/null" 2>/dev/null; }
put() { printf '%s\n' "$2" | dg "cat > $P.$1"; }
[ -f /tmp/ct-llm-probe.pid ] && kill "$(cat /tmp/ct-llm-probe.pid)" 2>/dev/null
echo $$ > /tmp/ct-llm-probe.pid
[ -n "$(get done)" ] && exit 0
k=0; w=""
while [ $k -lt 2880 ]; do w=$(get want); [ -n "$w" ] && break; [ -n "$(get done)" ] && exit 0; k=$((k + 1)); sleep 60; done
[ -n "$w" ] || exit 0
docker pull -q "$IMG" >/dev/null 2>&1 || { put err "pull $IMG failed"; exit 0; }
F=""
for x in $(printf '%s\n' "$w" | tr ' ' '|'); do
  r=${x%%|*}; f=${x#*|}
  if docker run --rm --entrypoint sh -v ct-llm-cache:/models "$IMG" -c "cd /models && { [ -s '$f' ] || { curl -fsSL --retry 3 -o '$f.part' 'https://huggingface.co/$r/resolve/main/$f' && mv '$f.part' '$f'; }; }" >/dev/null 2>&1; then F=$f; break; fi
done
[ -n "$F" ] || { put err "download failed: $(printf '%s' "$w" | tr '\n' ';')"; exit 0; }
put ready "$F"
last=""; k=0
while [ $k -lt 34560 ]; do
  [ -n "$(get done)" ] && break
  g=$(get go)
  if [ -n "$g" ] && [ "$g" != "$last" ]; then
    last=$g; st="fail"
    for im in "$IMG" "$IMG13"; do
      docker rm -f ct-llm-probe >/dev/null 2>&1
      [ "$im" = "$IMG" ] || docker pull -q "$im" >/dev/null 2>&1 || continue
      docker run -d --name ct-llm-probe --network ct-net --gpus all --memory 6g --cpus 4 -v ct-llm-cache:/models "$im" -m "/models/$F" -ngl 999 -c 8192 -np 1 --host 0.0.0.0 --port 8080 --jinja >/dev/null 2>&1 || { st="fail run $im"; continue; }
      j=0
      while [ $j -lt 90 ]; do
        docker logs ct-llm-probe 2>&1 | grep -q "server is listening" && { st="ok $im"; break; }
        [ "$(docker inspect -f '{{.State.Running}}' ct-llm-probe 2>/dev/null)" = "true" ] || break
        j=$((j + 1)); sleep 2
      done
      [ "${st%% *}" = "ok" ] && break
      st="fail $im: $(docker logs --tail 3 ct-llm-probe 2>&1 | tr '\n' ' ' | cut -c1-300)"
    done
    put up "$g $st"
    j=0
    while [ $j -lt 900 ] && [ "$(get end)" != "$g" ]; do j=$((j + 1)); sleep 2; done
    docker rm -f ct-llm-probe >/dev/null 2>&1
  fi
  k=$((k + 1)); sleep 5
done
