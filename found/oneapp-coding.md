# oneapp-coding: no pick yet (test ended early, VM hung twice)

## Result in one line
Three helpers installed and ran against the 35B, but only 3 tries finished and 2 ended in a VM hang. That is too little to rank them or to pick one.

## Versions tested
The newest release of each on 2027-01-02:
- **Qwen Code 0.36.1**, npm, published 2027-01-02 04:52 UTC. The earlier note said 0.36.0; 0.36.1 came out during the task and is what ran.
- **OpenCode 2.7.0**, GitHub release `anomalyco/opencode`, 2026-12-29. The npm `opencode-ai` package is stale at 1.19.6.
- **Hermes Agent v1.1.3 (2027.1.1)**, published 2027-01-01 19:26 UTC. The earlier note said v1.1.2.
- The chat app has no coding helper of its own, so three helpers are compared, as the task says.

## What was set up and worked
- **The 6 fixes** were verified in memory-capped containers. The test fails on the tree before the fix and passes on the tree after it, for all six:
  1. 8e290d0e, `not215`
  2. 4b7c1183, `core`
  3. 9428b94a, `meta`
  4. 23933bc0, `aiw275`
  5. 4a98a52a, `aiw172`
  6. 3fec7697, `typo251`
- **Isolation.** Each try ran in a container on an `--internal` network, with `--memory 1200m` and swap equal to that, so no swap past the limit, and a 15 min limit. The container saw only its own copy of the tree, copied in with `podman cp`, and reached nothing but a logging pass-through to the model.
  - It had no internet, no host address and no degoog, and it held no key; the pass-through added the model key.
  - The pass-through logged every request's prompt tokens, cached tokens and output tokens.
- **Same prompt for all helpers.** It names the test file and the build and test commands, and says not to edit tests and to keep the change small. The tree was a git repo with the test already in it. After each try I reverted `test/`, rebuilt and re-ran the test.
- **Hermes** installed inside the 1200 MB limit, and only from the official `install.sh` at `--channel stable`. It also needed `hermes pm repair`, run inside the same limit. The image was 3.9 GB. The installer is therefore installable here.
- **Effort.** The effort reached the engine in every helper, as `reasoning_effort` low or high. It is set by an `extra_body` entry in Qwen Code's settings, `reasoningEffort` in OpenCode's provider options, and `--reasoning` in Hermes.
- **Guards.** Basalt v0.11.0 already has `--thinking-loop-tokens`, on by default at 256. `--force-call-on-reopen` is off by default, was added in 0.7.0, and applies only to block-based thinking dialects. The guard test on a winner was not run, because there is no winner.

## Tries that finished (fix 8e290d0e, "file not found error")
| Helper | Effort | Test | Time | Calls | Reuse by engine |
|---|---|---|---|---|---|
| Qwen Code | high | pass | 88 s | 17 | 93% |
| Qwen Code | low | pass | 163 s | 22 | 85% |
| OpenCode | low | pass | 186 s | 17 | 94% |
| OpenCode | high | not finished: VM hung | | | |
| Hermes | low | not finished: VM hung after 35 messages | about 11 min in | | |

All three passes changed 4 to 5 files. Most of those are generated files from the helper's own build: `MAP.md`, `ct-page.js` and `ct-page.min.js`. Only `files/server/11-rank.js` and `files/index.js` are source.
- Qwen high and OpenCode low both reached the same fix: irregular past-participle forms in `notState`.
- Passed tries per helper and effort: Qwen Code 1 of 1 at high, 1 of 1 at low; OpenCode 1 of 1 at low; Hermes 0 (one try started, none finished).
- Every other fix (five of six) and every second and third try was **not run**.
- One try per cell is no basis to rank anything. Qwen high was faster than Qwen low here, but that is one sample.

## Text sent before the first word, and reuse
These are the first tool-carrying request and the share of prompt tokens the engine reused across the whole try. The pass-through adds no tokens of its own.
| Helper | First request | Tools | Reuse over a try |
|---|---|---|---|
| Qwen Code | 9,125 tokens | 10 | 85 to 93% |
| OpenCode | 5,101 tokens | 11 | 94% |
| Hermes | 11,664 tokens | 19 | 94% (partial, 17 calls) |

- OpenCode was the leanest, at about half of Qwen Code.
- All three call the engine with a cached prefix after the first call.
- The first request of a try gets 0 cached tokens. The next call reuses nearly all of it.
- Qwen Code and OpenCode also send a tiny title request with no tools (about 600 and 1,000 tokens).

## Failures in one line each
- Qwen Code: none in its 2 tries.
- OpenCode high: no result, the VM hung mid-try.
- Hermes low: no result. It worked for 35 messages with 19 tools, then the VM hung.

## Why it ended: the live stack went down twice
- **Twice** `podman ps` lost the VM and degoog stopped answering, and each time the VM came back alone about a minute later.
  - The first hang came around the end of the Hermes try, the boot ended at 05:13:43. The second came during the OpenCode high try, about 05:30, with degoog answering 000 at 05:35.
  - I stopped the driver and killed my two processes by PID. degoog and ct-chat answered again at 05:37. The VM reboot at 05:38 was not mine: my processes were already gone, and the containers there (`ct-t2`, `ct-vision`) are not mine.
- **Likely cause: VM memory.** At 05:12 the VM journal shows Free swap = 0 kB, and it had been in memory pressure since about 03:47, before my tries. The VM has 3.9 GiB (`podman machine list` shows 2 GiB), with degoog, ct-vision, ct-chat, ct-t2 and the others using about 2 GiB.
  - A `--memory 1200m` cap limits one container but not the VM, which also holds page cache.
  - The journal has no OOM-kill line, so this is the VM stalling, as on the earlier outage.
  - The Hermes install and `pm repair` ran inside the cap without a hang. The first hang came later, during a try.
- Hermes is not shown to be the cause: the second hang happened with OpenCode and no Hermes container. Hermes is still the heaviest, at about 11.7k tokens of first request and 19 tools.

## Which can run inside Open WebUI
Not tested. The chat app (Open WebUI v0.14.3) has web search, page read, charts and pyodide Python, but no shell or file editing. So none of the three runs inside it without a tool server.
- **OpenCode** and **Qwen Code** can only be wrapped from outside (their `serve` and API modes). **Hermes** has a gateway.
- None of that was tried.

## Left on the PC
Nothing from the test:
- containers `ctcode-fwd`, `thirsty_blackburn`
- network `ctcode-net`
- images `ctcode-base`, `ctcode-qwen`, `ctcode-oc`, `ctcode-hermes`, `node:22-bookworm-slim`, and one dangling layer
- `%TEMP%\s_coding`
- `queue/found/oneapp-coding.md`

Basalt was not changed or restarted. A run of the full test would need the VM memory fixed first.