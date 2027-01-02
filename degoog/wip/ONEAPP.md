# The one app: what is decided, what is in, what is left

## Handoff (2027-01-01, 12:20 PM ET): read this, then memory /areas/local-ai.md and DG.md
Do next, in this order:
1. `bun degoog/runner.js status --peek`; read how these ended (log.jsonl and found/ on branch `queue`): oneapp-short, oneapp-coding,
   oneapp-trace, oneapp-writeup, engine-retest, push-retry, oneapp-wall.1. Standing still = `bun degoog/runner.js wake`.
2. Tell Alex: which coding helper won, why his speed (about 230) is under the 353.8 someone lists for his card (likely the kind of text:
   code is written faster), and if Basalt v0.12.0 goes in (fine-tuning needs it).
3. The wall is built (v639: files/wall/, server/11b-wall.js), off, its admin script never run. Read wall.ps1 line by line and fix it
   BEFORE he sees any paste. Known hole: Windows' own DNS service does a program's lookups, past any per-account firewall rule. If the leak
   test shows that, the helper moves into a sealed WSL or Hyper-V box without network instead. Not proven = no paste.
4. His Claude export is what the fine-tuning trains from (Alex, 2027-01-01). Task oneapp-export (queue) turns the zip in Downloads into
   four private files in %LOCALAPPDATA%\clean-titles\oneapp-train: asks, corrections, passages maybe his own (unchecked), and 12 real
   write-up asks kept back as the test. Only counts leave the PC. Claude's replies are never trained on: the 35B writes the answers
   under the write-up rules (oneapp-writeup) and code picks them. "NO EXPORT" = he has not downloaded it yet; change "run 1" in the task
   to run it again. Memory (below) starts from the same files.
5. Fine-tuning: first the dry run oneapp-finetune.task.md, added around 2 AM ET (the 35B is off while it runs; a daytime start is
   wrong). It works = the 35B writes answers to the write-up asks, then the real training, judged on the 12 kept back. It doesn't = stop.
He was told: report at 2:45 PM ET; fine-tuning trial 2 to 8 AM. OpenWhispr: he may uninstall it, nothing here needs it.
Traps: `pause --for` while two tasks hold the seats blocks everything (pause-seats fixes it). New app entries (Qwen, Qwen Thinking) are only
added at an install, once an account exists. Open WebUI settings change only in chatapp.ps1's list. He reads only bold text.
Not tested yet: an overnight job (Automations) on the PC, the app's pages on his iPhone by me.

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
   test needs it. Pages without menus: done (v636).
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
writing and on the 35B's answers he liked. Needs Basalt v0.12.0 to load it.

## Measured
- Voices, 24 sentences said and heard back: Supertonic 3 no word wrong at 8 steps, a quarter of real time on 2 slow cores; 2 changed or
  dropped 8 words; Kokoro four times slower; Pocket TTS misread numbers. Kokoro in sherpa-onnx 2.x leaves out words it has no entry for.
- Tool descriptions sent with every ask: 13 tools, about 20,000 letters (25 and more before the unused ones went off).
- Open WebUI v0.14.3: a setting in its database beats the environment unless ENABLE_PERSISTENT_CONFIG is false; recordings arrive
  chunked without a length; source icons come from Google unless the page policy blocks them.
- Open WebUI v0.14.3 (newest, 2026-12-18) turned web search and code off after the first message of each chat; fixed by the global filter ct_tools_on in chatapp.ps1's seed (task oneapp-turn2). Update it: check a newer release still needs it.
- On the PC (found/1app, found/oneapp-quick): a sentence is said in 0.6 s and heard in 0.2 s, 4.9 s for the first after a rest; first words
  1.1 s with the tools' descriptions the first time, then under 0.1 s. Windows had promised 52.4 of 57.1 GB; it grows its page file itself.

## Plan: the chat app on his iPhone feels like an app (researched 2027-01-02; he said yes: 2 to 5 built, the icon waits for his yes to the picture)
He asked for research and a better plan before building. Step 2 (no bounce, no text selection on controls, press
feedback, colours matched to the manifest).
1. Opening: body colour = manifest colour (#121212); own icon and name (shown to him first; iOS reads them when the icon is added, so he adds it once more).
   No black-translucent status bar: open WebKit bugs 301994, 313800.
2. Touch: as on the branch.
3. Keyboard: the page can stay short after the keyboard closes (reported on iOS 17/18): recompute on blur only if it is still short.
4. Coming back: iOS may start the app fresh: reopen the last chat and keep a half-typed message.
5. PC offline: own "PC is offline, trying again" screen instead of Safari's error. Needs a service worker; Open WebUI's page calls
   getRegistrations and unregisters them, so prove this on a copy first.
6. Later, only if he misses it: notifications when a long answer is done (no push code found in 0.14.3, brief scan).
Native apps: sign-in reads only Tailscale's header (routers/auths.py, signin), so they should get in with any password; not tried.


## The chat app's redesign (2027-01-02, nothing released, waits for his pick)
v659 has the behaviour (touch, last chat, offline screen, keyboard). He liked the Q icon ("yeah like ur pick"), then: "could we do even more refined", "make it
really feel like an app rather than a toy project", "look at hella other app designs first". Seen: ChatGPT (new Home screen, Nov 2026), Claude, Gemini (glass,
glow, one-row pill), Grok, Perplexity, Linear's own glass, Things. Three drawings sent (design/chatapp-directions.py draws them): 1 Calm, 2 Home (recent
chats, my pick), 3 Glass. Icon refined: design/chatapp-icon.html. design/chatapp-refine.css: the earlier restyle, tested on the real app, parts reusable.
Build only what he picks; the recent list needs a small script on the home page (the app's /api/v1/chats).
Alex next (2027-01-02), before picking: "make it less like creepy ai tryna be my friend and more like a tool i canuse for coding and questions", "make sure every
button actually has a clear purpose and its intuitive and everything is where it ought to be", "i also dont like how it knows my name". So: no greeting, name or
avatar anywhere (the model was never given the name; the screen got it from Tailscale's header). New drawing: design/chatapp-tool.py. Home = recent list, search,
settings. Question as the page's heading, no bubbles. Fast | Think switch instead of a model menu. One mic; talking out loud sits in +. + = Camera, Photos,
Files. Title opens rename, copy, delete. Gone: log-in notice, share, download, archive, tags, machine, compare, set as default, web and code switches (always on).
"when i swipe right from all the way to the left, it goes back": home must sit behind every chat in the history, also after a fresh start on the last chat,
so the swipe does what the back button does.
