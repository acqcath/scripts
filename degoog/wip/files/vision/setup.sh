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
# v367 (task 135, GATE.md v367): task 134 STEP 1's llama.cpp probe (server/21-llm134.js), a background loop of its own beside
# the one below (task 95's), own container ct-llm-probe134 (the plugin runs it only when task 95's run is not running).
# Files P.*: want.<m> ("repo pattern" lines) + args.<m> -> ready.<m> (first .gguf, every part downloaded) | err.<m> -> go
# ("run m", chat parked) -> up ("run ok|fail ...") -> end (run) -> mem ("run vramMiB ramMiB", peaks while it ran)
# -> alldone2 (v393, task 162: the reading test too; an older `alldone` or `done` meant less).
# beat: touched every minute by the loop (the plugin parks the chat model only while it is fresh: task 101).
# Pid of the subshell itself ($! below; $$ inside it was setup.sh's, so an older loop was never stopped: task 101).
[ -f /tmp/ct-llm-probe134.pid ] && kill "$(cat /tmp/ct-llm-probe134.pid)" 2>/dev/null
docker rm -f ct-llm-probe134 >/dev/null 2>&1 || true # one an older loop left running
(
set +e
IMG=ghcr.io/ggml-org/llama.cpp:server-cuda-b12855
IMG13=ghcr.io/ggml-org/llama.cpp:server-cuda13-b12855
P=/app/data/plugins/clean-titles/llm-probe-134
dg() { c=$(docker ps -q --filter volume=/app/data | head -n 1); [ -n "$c" ] && docker exec -i "$c" sh -c "$1"; }
get() { dg "cat $P.$1 2>/dev/null" 2>/dev/null; }
put() { printf '%s\n' "$2" | dg "cat > $P.$1"; }
[ -n "$(get alldone2)" ] && exit 0
dl() {
  docker run --rm -e R="$1" -e PAT="$2" --entrypoint sh -v ct-llm-cache:/models "$IMG" -c '
    cd /models || exit 1
    L=$(curl -fsSL --retry 3 "https://huggingface.co/api/models/$R/tree/main?recursive=1" | grep -o "\"path\":\"[^\"]*\"" | cut -d\" -f4 | grep "\.gguf$" | grep -v -e mmproj -e dspark | grep -F -- "$PAT" | sort)
    [ -n "$L" ] || exit 2
    for f in $L; do mkdir -p "$(dirname "$f")"; [ -s "$f" ] || { curl -fsSL --retry 3 -C - -o "$f.part" "https://huggingface.co/$R/resolve/main/$f" && mv "$f.part" "$f"; } || exit 3; done
    echo "FIRST $(echo "$L" | head -n 1)"' 2>/dev/null | sed -n 's/^FIRST //p'
}
k=0; w=""
while [ $k -lt 2880 ]; do w=$(get want.inkling2mini); [ -n "$w" ] && break; [ -n "$(get alldone2)" ] && exit 0; k=$((k + 1)); sleep 60; done
[ -n "$w" ] || exit 0
docker pull -q "$IMG" >/dev/null 2>&1 || { put err.inkling2mini "pull $IMG failed"; put err.qwen4-35b-a3b "pull $IMG failed"; exit 0; }
for m in inkling2mini qwen4-35b-a3b; do
  F=""; tried=""
  for x in $(get want.$m | tr ' ' '|'); do
    F=$(dl "${x%%|*}" "${x#*|}" | head -n 1)
    [ -n "$F" ] && break
    tried="$tried ${x%%|*}:${x#*|}"
  done
  if [ -n "$F" ]; then put ready.$m "$F"; else put err.$m "no GGUF found/downloaded:$tried"; fi
done
last=""; k=0
while [ $k -lt 34560 ]; do
  [ -n "$(get alldone2)" ] && break
  [ $((k % 12)) -eq 0 ] && put beat "$k"
  g=$(get go)
  if [ -n "$g" ] && [ "$g" != "$last" ] && [ "$(get end)" != "${g%% *}" ]; then # an ended run is never started (v391)
    last=$g; id=${g%% *}; m=${g#* }; st="fail"
    F=$(get ready.$m | head -n 1); A=$(get args.$m)
    for im in "$IMG" "$IMG13"; do
      docker rm -f ct-llm-probe134 >/dev/null 2>&1
      [ "$im" = "$IMG" ] || docker pull -q "$im" >/dev/null 2>&1 || continue
      docker run -d --name ct-llm-probe134 --network ct-net --gpus all --memory 24g --cpus 6 -v ct-llm-cache:/models "$im" -m "/models/$F" $A -c 8192 -np 1 --host 0.0.0.0 --port 8080 --jinja >/dev/null 2>&1 || { st="fail run $im"; continue; }
      j=0
      while [ $j -lt 450 ]; do
        docker logs ct-llm-probe134 2>&1 | grep -q "server is listening" && { st="ok $im"; break; }
        [ "$(get end)" = "$id" ] && { st="fail ended"; break 2; } # a search came while it loaded
        [ "$(docker inspect -f '{{.State.Running}}' ct-llm-probe134 2>/dev/null)" = "true" ] || break
        j=$((j + 1)); sleep 2
      done
      [ "${st%% *}" = "ok" ] && break
      st="fail $im: $(docker logs --tail 3 ct-llm-probe134 2>&1 | tr '\n' ' ' | cut -c1-300)"
    done
    put up "$id $st"
    j=0; vm=0; rm=0
    while [ $j -lt 900 ] && [ "$(get end)" != "$id" ]; do
      j=$((j + 1)); sleep 2
      v=$(nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits 2>/dev/null | head -n 1 | tr -dc 0-9)
      [ -n "$v" ] && [ "$v" -gt "$vm" ] && vm=$v
      r=$(docker stats --no-stream --format '{{.MemUsage}}' ct-llm-probe134 2>/dev/null | cut -d/ -f1 | tr -d ' ')
      case "$r" in *GiB) r=$(echo "${r%GiB}" | awk '{printf "%d", $1*1024}');; *MiB) r=${r%MiB}; r=${r%.*};; *) r=0;; esac
      [ -n "$r" ] && [ "$r" -gt "$rm" ] 2>/dev/null && rm=$r
    done
    put mem "$id $vm $rm"
    docker rm -f ct-llm-probe134 >/dev/null 2>&1
  fi
  k=$((k + 1)); sleep 5
done
) >/tmp/ct-llm-probe134.log 2>&1 &
echo $! > /tmp/ct-llm-probe134.pid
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
