# What goes between the chat app and the 35B

Setup: throwaway Open WebUI (same image and settings as his, fresh volume, made-up account) on port 3030. A relay in front of Basalt logged only sizes, token counts and times, never text. A headless Chromium drove the asks. The app, volume, relay and test folder are removed. No code changed.

Every figure below comes from one run per ask. Repeats of the same ask varied a lot (see the last section).

## Table per ask (baseline, Qwen unless marked)
Letters are the sum over the model calls of that ask. "Model first word" is the time inside the 35B chain, not the browser time. Title = one extra small call per new chat.

| ask | calls (+title) | rules | tool text | chat+question | search/page results | prompt tok (all calls) | engine reused | think / answer tok | model first word s | tools called |
|---|---|---|---|---|---|---|---|---|---|---|
| a1 plain question | 1+1 | 1323 | 19527 | 46 | 0 | 5899 | 0 | 0 / 14 | 1.8 | none |
| a2 plain, Thinking | 1+1 | 1323 | 19527 | 53 | 0 | 5911 | 0 | 36 / 50 | 2.0 | none |
| a3.1 long chat, turn 1 | 1+1 | 1323 | 19527 | 64 | 0 | 5904 | 0 | 0 / 240 | 1.8 | none |
| a3.2 turn 2 | 1 | 575 | 18403 | 140 (+1134 history) | 0 | 5279 | 0 | 0 / 221 | 1.5 | none |
| a3.3 to a3.6, turns 3 to 6 | 1 each | 575 | 18403 | up to 376 (+5052 history) | 0 | 5528 to 6040 | 5499 to 6021 (about 99%) | 0 / 47 to 169 | 0.14 to 0.27 | none |
| a4 web search | 3+1 | 3969 | 58581 | 165 | 8889 | 19797 | 11600 | 0 / 131 | 3.4 | search_web, fetch_url |
| a5 web search, Thinking | 4+1 | 5292 | 78108 | 252 | 71680 | 45606 | 25467 | 289 / 567 | 6.9 | search_web, fetch_url x2 |
| a6 read a page | 2+1 | 2646 | 39054 | 188 | 25242 | 18534 | 5514 | 0 / 208 | 3.4 | fetch_url |
| a7 chart | 2+1 | 2646 | 39054 | 150 | 21 | 11781 | 11276 | 0 / 377 | 3.2 | render_visualization |
| a8 code | 1+1 | 1323 | 19527 | 122 | 0 | 5919 | 5446 | 0 / 106 | 0.7 | none (the first run called execute_code; later runs varied) |
| a9 code, Thinking | 2+1 | 2646 | 39054 | 252 | 577 | 11885 | 5486 | 106 / 492 | 4.5 | execute_code |
| a10 picture | 1+1 | 1323 | 19527 | 228 | 0 | 6053 | 0 | 0 / 20 | 2.1 | none |

The 2 + 1 rows list "rules" and "tool text" once per call, so they add up to the totals shown.
Seconds in all, browser side, in the same order: 3.5, 3.5, 4.5, 3.5, 1.4 to 2.5, 7.5, 12.6, 6.6, 4.5, 2.6, 8.7, 6.0. Browser times have 1 s steps, so read them as rough.

Extra asks: the follow-up "look it up" (a11) and six page questions with known answers (p1 to p6).
- a11.2 ("look up the current Python release") got no search tool and used render_visualization or get_current_timestamp, so it could not look anything up.
- p2 and p6 (answer only on the page) were answered without opening the page in the first run. Both were right, but from memory.
- All six page answers were right in the baseline.

## The three biggest wastes

### 1. The rules and tool descriptions are the prompt (92% of the tokens)
- The first call of a plain ask is 5,469 tokens. The question is 46 letters. 19,527 letters of tool descriptions (about 5,000 tokens) plus 1,323 letters of rules go out with every call, including "how long do I boil an egg".
- The biggest parts are manage_artifact 5,759 letters, manage_automation 4,915, render_visualization 2,971 and get_current_timestamp 853. The rest are ask_user 923, search_chats/view_chat 1,173, write_todos 892 and search_artifacts 433.
- Simplest fix: turn off tools he does not use with the builtinTools flags (user_input, chats, todos, artifacts; automations stays his choice).
- Measured (22 asks, same order): prompt tokens 243,686 → 153,605 (-37%). A plain ask's prompt drops from 5,493 to 3,202 tokens (-42%). With all five off it drops to 1,657 (-70%).
- Cold first word: 1.82 → 1.49 s on a1, 1.51 → 1.27 s on a3.2.
- The extra engine seconds were hidden by three unrelated 15 to 20 s stalls in that run, so the time win outside cold starts is not shown.
- Not shipped:
  - The win is only on cold first calls and is under 10% of a whole ask. Warm calls reuse 99%.
  - It removes things he might want (artifact editing, automations). That is his call.
  - Plain-ask brevity was unclear: the first ask after each trimmed restart came out long in 4 of 4 trials. A separate 5-question plain set was the same in both (about 222 vs 260 answer tokens).

### 2. Whole pages are handed to the model on every read
- fetch_url returns about 25,000 letters (about 7,000 tokens) for a question that needs one paragraph. a6 was 18.5k prompt tokens for a 208-token answer.
- The Thinking search ask (a5) sent 71,680 letters of results across 4 calls (45k prompt tokens, 6.9 s to the first word, 12.6 s in all).
- Simplest fix: cap the page length (OWUI_MAX 24000 → 12000 or 8000). I simulated it in the relay with an added "[the page goes on]" line.
- Result, fix fails:
  - At 12000 the first call was smaller (a6: 13.5k → 10.1k), but the model re-opened pages. a5 went to 9 calls and 48.9k tokens, and p2/p3 to 5 to 7 calls.
  - At 8000 it got worse: a6 made 30 calls and 109k tokens, and p5 made 17 calls.
  - The answers stayed right (6 of 6 in every cap), but tokens and time went up. So it loses, not only "under 10%".
- A better idea, not tried: give the model only the part of the page that matches the question (as the AI box reader does), not a shorter start.

### 3. The second turn of every chat loses its tools and its cache
- Measured in the UI: turn 1 sends features web_search:true and code_interpreter:true. Turn 2 of the same chat, in the same open page, sends both false. Reloading the chat page brings them back.
- Effects seen:
  - The tool list drops from 13 to 10 (no search_web, fetch_url or execute_code), and the rules shrink 1,323 → 575 letters.
  - The prefix changes, so the engine re-reads about 5,300 tokens: (hidden) word 1.5 s on turn 2 against 0.14 to 0.27 s on turns 3 to 6.
  - A follow-up that says "look it up" cannot search.
- The cause is in the chat app's page code (new chat → saved chat), not in our settings. I found no setting that fixes it (default feature ids in the model rows made no difference). Only named. It needs a browser check on his phone, since I tested headless Chromium.

## Smaller findings (each under 10%, only named)
- Title call on Thinking chats uses Thinking too: 61 of 71 title tokens were thought (2.3 s vs 1.8 s). It runs beside the main call, so the user barely sees it. TASK_MODEL_EXTERNAL=qwen4 would fix it.
- Switching between Qwen and Qwen Thinking chats made the engine re-read the whole 5,400-token start (cached 0 on a2, a5, a9, a10 and a3.1). Cost about 1.5 s on the first call after a switch.
- The title call starts about 40 ms before the chat call, and the first call of a new chat was cold in 8 of the 12 first calls.
- a8 (plain code): the model sometimes runs execute_code to check a palindrome it was only asked to write. That is needless but small.
- Thinking at effort "low" is small: 36 to 147 thought tokens against 50 to 567 answer tokens.

## Noise
Repeats of the same ask differed a lot: the egg answer was 10 to 47 letters in the baseline but 146 to 1,106 in trimmed runs; the same 6 plain questions ran 12 to 733 tokens. Four runs had 15 to 20 s stalls. The order of asks changes what the engine reuses. Treat gains under about 15% as unproven.

## Left on the PC
Nothing from this test: the throwaway app, its volume, the relay and the scratch folder are removed. The podman machine restarted once during the test (about 25 min, not caused by anything I could tell). It came back with all his containers running.
