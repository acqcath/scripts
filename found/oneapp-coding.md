# oneapp-coding: status (no try has run, no pick)

## Why it stopped
- The `podman build` of the Hermes image ran past 10 minutes and was killed. Right after that the Podman VM stopped answering: `podman ps` and `podman machine list` fail with "ssh handshake failed" or "forcibly closed", and a `wsl -e` into it returns nothing.
- A `wslhost.exe` (PID 20464) was at about 99% CPU.
- I did not check whether the VM actually ran out of memory (it may be the 2 GiB the machine list shows, or the 4 GB `podman info` reported earlier). So the Hermes build is the suspected cause, not a proven one.
- I tried `wsl --terminate podman-machine-default` plus `podman machine start`. The classifier denied it, so I did not retry or work around it. Alex's containers (degoog, ct-chat, ct-vision and the rest) are down until the VM is restarted.

## Done so far
- Newest versions (checked 2027-01-01):
  - Qwen Code 0.36.0 (npm, 2027-01-01 07:03 UTC).
  - OpenCode 2.7.0 (GitHub release `anomalyco/opencode`, 2026-12-29; the npm `opencode-ai` package is stale at 1.19.6). I installed the linux-x64 tarball from the release.
  - Hermes Agent v1.1.2 (GitHub, 2026-12-28). PyPI's `hermes-agent` is stale at 0.19.0, and `uv tool install` from git is refused ("distributed via the shell installer"). So the image uses their `install.sh` with `--channel stable --branch v1.1.2` (the 1516-line script is saved as `hinstall.sh`). This is the step that hung.
- Images built with the internet on: `ctcode-base` (node 22, bun, uv, git, python3, ripgrep, socat), `ctcode-qwen` and `ctcode-oc` both built fine. `ctcode-hermes` did not finish.
- Basalt v0.11.0 docs: `thinking-loop-tokens` is already ON by default (256), so only `--force-call-on-reopen` (off by default, added in 0.7.0) is a new guard for the winner test. `force-call-on-reopen` applies only to block-based thinking dialects.
- The 6 past fixes, each with the test it added. The tree before is the fix's parent plus the test file from the fix; the build is `CT_VERSION=v999 python3 build.py` and the run is `bun test --isolate test/<file>`:
  1. 8e290d0e v460, "file not found error" is not a search that leaves something out (`test/not215.test.js`)
  2. 4b7c1183 v559, a regional home page counts as the same page (`test/core.test.js`)
  3. 9428b94a v537, reply counts on Hacker News and Reddit rows (`test/meta.test.js`)
  4. 23933bc0 v508, the AI answer never names an article that isn't in the results (`test/aiw275.test.js`)
  5. 4a98a52a v520, the AI box never ends on a half sentence (`test/aiw172.test.js`)
  6. 3fec7697 v494, "Did you mean" offers a different word than the one meant (`test/typo251.test.js`)
  These fixes each change 2 to 17 source lines. The trees are extracted in `%TEMP%\s_coding\fx\<hash>\{before,after}`. I have not yet confirmed that each test fails before and passes after.
- The chat app has no coding agent of its own. Open WebUI (files/chatapp.ps1) only has web search, page read, charts and pyodide Python. "The app's own agent" would have to be built first, so it can't be tested as a fourth helper as the task is written.

## Plan once podman answers
1. Build `ctcode-hermes` with a 15-minute limit and a memory cap, or stop it and report Hermes as not installable.
2. Run `verify.sh` on all 6 fixes.
3. Create a network with `--internal` plus a socat forwarder to 192.168.127.254:18095, so the try container reaches only the model. Each try copies its tree in with `podman cp`, so the host is not mounted.
4. Use one prompt, 3 tries x 6 fixes x 2 efforts per helper, one at a time, and measure tokens sent before the first word and the engine's reuse from serve.log.
5. Then try the guards on the winner and put the engine back. Then remove the containers, images, network and `%TEMP%\s_coding`.

## Left on the PC now
- `%LOCALAPPDATA%\Temp\s_coding` (Containerfiles, fixtures, scripts).
- Podman images `ctcode-base`, `ctcode-qwen`, `ctcode-oc` and possibly a half-built Hermes layer (I could not list them).
- Nothing is installed on Windows itself. I did not touch Basalt.

## Result per helper
Not measured yet: no passes, times or failures to report.
