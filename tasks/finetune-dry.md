title: find: can the 35B be fine-tuned on this PC at night: a dry run on made-up examples
area: ai
min: 180
after: engine-retest
---
Alex wants to fine-tune his AI (2027-01-01). Unsloth says Qwen4-35B-A3B trains on 8 GB VRAM plus 32 GB RAM (UD-Q4_K_XL, attention only, offload to RAM and SSD; unsloth.ai/docs/models/qwen4/train). This PC: RTX 5070 Ti 16 GB, 32 GB RAM, Windows. Find out if it really works here, before any of his data is touched.
Only between 2 and 8 AM ET, with the PC unused: the 35B has to be unloaded for it, so nothing of his may need it then; it is loaded again whatever happens. Check free disk first and stop if the downloads would leave under 100 GB. Everything goes in one folder, no admin rights, no account, no upload, telemetry off. The examples: 60 answers the 35B wrote itself and code picked for one clear habit (for example: the answer first, at most two sentences), or a public set with an open licence; about 40 steps. Never text written by Claude, in this trial or later, not by the task's own chat either: Anthropic's terms forbid training a model on it (support.claude.com/en/articles/12326764).
Measure: memory and card used, seconds per step, so hours for 500 and 2,000 examples. Then the use: which Basalt release loads such an add-on (docs/configuration/adapters.md, newer than v0.11.0), whether one trained on the normal model fits the uncensored 3-bit pack he runs, what it costs in speed, and, on 24 other questions, whether the habit shows and the 48 questions of found/oneapp-quick.md still score the same. Also weigh it against a short instruction that asks for the same habit.
At the end the downloads and the folder are removed and the PC is as it was.
Done when: works or not with the numbers, what would have to change to use it, and how many real examples it would take are in the result.
