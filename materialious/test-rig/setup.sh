#!/bin/bash
# One command: the real Materialious with our layer and test videos, no YouTube, no PC. Then: python3 controls.py, sizes.py (Chrome), firefox.py (his Zen is a Firefox).
# usage: setup.sh [version, e.g. 1.19.21]      app + layer: http://127.0.0.1:3011      everything lands in /tmp/mt
set -e; R=$(cd "$(dirname "$0")" && pwd); V=${1:-1.19.21}; mkdir -p /tmp/mt/dash /tmp/mt/ff; cp "$R"/* /tmp/mt/
cd /tmp/mt; [ "$(node -v | cut -c2-3)" = 24 ] || npm i -g node@24 >/dev/null 2>&1; hash -r
if [ ! -d app/materialious/build ]; then
  git clone -q --depth 1 -b "$V" https://github.com/Materialious/Materialious app; cd app/materialious
  npm ci --engine-strict=false --legacy-peer-deps >/tmp/mt/ci.log 2>&1; PUBLIC_BUILD_WITH_BACKEND=true npm run build >/tmp/mt/build.log 2>&1
fi
cd /tmp/mt/dash
if [ ! -f m.mpd ]; then
  for s in 2560x1440 1920x1080 1280x720 854x480 426x240; do ffmpeg -loglevel error -y -f lavfi -i "color=c=0x585b70:s=$s:r=5:d=90,format=yuv420p" -c:v libvpx-vp9 -deadline realtime -cpu-used 8 -row-mt 1 -b:v 200k -g 10 v_$s.webm </dev/null & done
  ffmpeg -loglevel error -y -f lavfi -i "sine=f=200:d=90" -c:a libopus -b:a 24k a.webm </dev/null; wait
  ffmpeg -loglevel error -y -i v_2560x1440.webm -i v_1920x1080.webm -i v_1280x720.webm -i v_854x480.webm -i v_426x240.webm -i a.webm -map 0 -map 1 -map 2 -map 3 -map 4 -map 5 -c copy -aspect 16:9 -f dash -seg_duration 4 -adaptation_sets "id=0,streams=v id=1,streams=a" m.mpd </dev/null
fi
cd /tmp/mt/ff
if [ ! -x x/bin/FirefoxApp/firefox ]; then # Firefox from conda-forge: the one source this sandbox reaches
  f=$(curl -s https://conda.anaconda.org/conda-forge/linux-64/current_repodata.json | python3 -c "import json,sys;d=json.load(sys.stdin);print([k for k,v in d['packages.conda'].items() if v['name']=='firefox'][-1])")
  curl -s -o f.conda https://conda.anaconda.org/conda-forge/linux-64/$f; python3 -m zipfile -e f.conda .; mkdir -p x; which unzstd >/dev/null || { apt-get update -qq; apt-get install -y -qq zstd; } >/dev/null 2>&1; tar --use-compress-program=unzstd -xf pkg-*.tar.zst -C x
  curl -sL https://github.com/mozilla/geckodriver/releases/download/v0.36.0/geckodriver-v0.36.0-linux64.tar.gz | tar xz; pip install --break-system-packages -q selenium 2>/dev/null
fi
cd /tmp/mt/app/materialious; export PUBLIC_INTERNAL_AUTH=true PUBLIC_REQUIRE_AUTH=false PUBLIC_CAPTCHA_DISABLED=true RATE_LIMIT_DISABLED=true COOKIE_SECRET=$(head -c 48 /dev/urandom | base64 | tr -d '\n') DATABASE_CONNECTION_URI=sqlite:////tmp/mt/m.db ORIGIN=http://127.0.0.1:3011 PORT=3000
nohup node build >/tmp/mt/app.log 2>&1 & ASSETS="$R/../clean-layer/assets/" nohup node /tmp/mt/serve.mjs >/tmp/mt/px.log 2>&1 & nohup python3 /tmp/mt/iv.py >/tmp/mt/iv.log 2>&1 &
sleep 6; curl -s --noproxy '*' -o /dev/null -w "ready: %{http_code}\n" http://127.0.0.1:3011/
