# The one app: what is decided, what is in, what is left

Alex, 2026-12-31: one app like ChatGPT, open anywhere (iPhone first), on the PC's own 35B, replacing Claude; private, as much power
on the PC as possible, never a leak, never anything both irreversible and harmful; set up for him; the rest (OpenCode, Basalt's own
chat page) goes once it is not needed. The app = Open WebUI (`files/chatapp.ps1`, FEATURES.md 29). Nothing personal in this file.

## In
- Settings from the installer's list only; pages read whole through degoog; charts inside answers; the browser blocks every way out.
- Talking: `files/voice.py` (hears, speaks, on the processor; started by the watcher).
- Overnight jobs: the app's own automations, one at a time.

## Left, in order
1. Done 2027-01-01, nothing changed: quick mode's settings were a tie on the PC (160 asks each: as now 155 right, the maker's 158, without
   its penalty 156, cooler 157). Context 131072 instead of 65536: 5% slower when measured (found/318), worth it only if the coding
   test needs it. A long page's text starts with its menus (Wikipedia's languages, python.org's navigation) and is cut at 24,000
   letters: drop those in `pageAll`.
2. The wall, before the app may touch the PC (one admin paste from him, with a restart): a second Windows account without admin
   rights for the helper; no direct internet for it, only the model and degoog; it opens only links that came from a search or that
   he pasted; undo copies its account can't delete; it asks before installs, admin changes, sending or posting. It stays off until
   planted fake secrets fail to get out. Same paste: a bigger page file, only if the memory numbers say it helps.
3. Coding: the app's own agent, Qwen Code and Hermes on past real jobs from this repo, OpenCode as the baseline, three tries each,
   judged by the repo's tests. The winner stays inside the app; the others, OpenCode and Basalt's chat page are deleted.
4. Memory (off until then). Waits for his export of old chats. Shaped for Qwen, not copied: an untouched log of everything said; Qwen
   proposes a change only with an exact quote; code checks the quote and swaps old for new; temporary things get an end date;
   corrections become tests; size caps in code; a nightly retest keeps yesterday's version when the score drops; a new model is a
   rebuild from the log. Always-on rules under 2 KB, each kept only if answers are better with it than without. It must beat a
   straight copy on his real asks or it is not used.
5. The task runner's chats (`runner.js chat()`) move from Claude to the winner of 3.
Not wanted (Alex, 2027-01-01): a second model for photo edits (he only asked what the 35B can do: it sees pictures, it can't make or
retouch them), 3D models.

Fine-tuning (Alex wants it, 2027-01-01; for one steady tone and format in write-ups, not his own voice): a small add-on trained on the PC,
switchable, each version kept beside the last and used only if it beats the written rules on the same 12 write-ups. Trained on his own
writing and on the 35B's answers he liked, never on Claude's (its terms forbid it). Needs Basalt v0.12.0 to load it.

## Measured
- Voices, 24 sentences said and heard back: Supertonic 3 no word wrong at 8 steps, a quarter of real time on 2 slow cores; 2 changed or
  dropped 8 words; Kokoro four times slower; Pocket TTS misread numbers. Kokoro in sherpa-onnx 2.x leaves out words it has no entry for.
- Tool descriptions sent with every ask: 13 tools, about 20,000 letters (25 and more before the unused ones went off).
- Open WebUI v0.14.3: a setting in its database beats the environment unless ENABLE_PERSISTENT_CONFIG is false; recordings arrive
  chunked without a length; source icons come from Google unless the page policy blocks them.
- On the PC (found/1app, found/oneapp-quick): a sentence is said in 0.6 s and heard in 0.2 s, 4.9 s for the first after a rest; first words
  1.1 s with the tools' descriptions the first time, then under 0.1 s. Windows had promised 52.4 of 57.1 GB; it grows its page file itself.
