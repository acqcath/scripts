# Runs inside a small docker-cli container (so a long first build never holds up the installer): builds ct-vision
# when its files changed, (re)starts it on the GPU next to degoog (CPU if Docker has no GPU), drops older builds.
set -e
cd /src
TAG="ct-vision:$(cat tag)"
docker image inspect "$TAG" >/dev/null 2>&1 || docker build -q -t "$TAG" . >/dev/null
cur=$(docker inspect -f '{{.Config.Image}}' ct-vision 2>/dev/null || true)
if [ "$cur" != "$TAG" ] || [ "$(docker inspect -f '{{.State.Running}}' ct-vision 2>/dev/null)" != "true" ]; then
  docker rm -f ct-vision >/dev/null 2>&1 || true
  # Caps so it can never crowd the PC: 2.5 GB RAM (the podman VM has 4 GB in all: a cap above that protects nothing, and its full swap stalled podman, task 361.1), 4 CPU cores; the GPU only works while you search
  if ! docker run -d --name ct-vision --network ct-net --restart unless-stopped --gpus all --memory 2500m --cpus 4 -v ct-vision-cache:/cache "$TAG" >/dev/null; then
    docker rm -f ct-vision >/dev/null 2>&1 || true
    docker run -d --name ct-vision --network ct-net --restart unless-stopped --memory 2500m --cpus 4 -v ct-vision-cache:/cache "$TAG" >/dev/null
  fi
fi
for i in $(docker images ct-vision --format '{{.Repository}}:{{.Tag}}'); do [ "$i" = "$TAG" ] || docker rmi "$i" >/dev/null 2>&1 || true; done
echo "ct-vision ready: $TAG"
# The old local-model probe loops are gone (task 185: `run:` tasks test local models): stop one an older setup.sh left.
[ -f /tmp/ct-llm-probe134.pid ] && kill "$(cat /tmp/ct-llm-probe134.pid)" 2>/dev/null || true
rm -f /tmp/ct-llm-probe134.pid
docker rm -f ct-llm-probe134 >/dev/null 2>&1 || true
# Task 95's probe of the small model is gone (v393, task 162: Alex dropped that model): stop a loop an older setup.sh left.
[ -f /tmp/ct-llm-probe.pid ] && kill "$(cat /tmp/ct-llm-probe.pid)" 2>/dev/null || true
rm -f /tmp/ct-llm-probe.pid
docker rm -f ct-llm-probe >/dev/null 2>&1 || true
wait || true # with Docker this script is its container's main process: its end would take the loop above with it
