# OpenCode on the local 35B (tasks 317, 317.9)

A coding agent that runs only on Basalt (the same 35B as degoog's AI), as a normal desktop app. No hosted model, no sharing,
no self-update. It asks before every edit, command and any file outside the project. Thinking is on "high" (the level shown is the level sent; low is the only other one offered) for OpenCode
only; degoog's box, follow-ups and chat are untouched. Context 65536 = the watcher's Basalt `max-context`.
Pinned: OpenCode desktop v2.7.0 (official release, SHA-256 checked by `setup.ps1`).

## On the PC
1. Start (or the Command Palette): type **OpenCode**, Enter.
2. Your first project is `Projects` in your user folder (outside OneDrive, so nothing the agent writes is uploaded). Setup removes an empty
   "Default Project" the app made in Documents; one with files is left alone. Other folders: Open project.
3. Type what you want. Basalt must be running (the watcher starts it).

Already set up. To set it up again: `powershell -ExecutionPolicy Bypass -File setup.ps1` (this folder): it checks the
installer's checksum, writes the config to `~\.config\opencode\opencode.json` with the key read from basalt\key.txt
(never typed or printed), turns off self-update and opencode.ai's model list, and removes the desktop icon.
Nothing starts at sign-in.

## On the Mac (same app, the PC's Basalt over the tailnet)
1. Download `opencode-desktop-mac-arm64.dmg` from https://github.com/anomalyco/opencode/releases/tag/v2.7.0
   (Intel Mac: `opencode-desktop-mac-x64.dmg`). In Terminal: `shasum -a 256 ~/Downloads/opencode-desktop-mac-arm64.dmg`
   must print `13206f01848cc72b965d19f7ff93077053b34da128ca3336637c99cdcbf37ab1`
   (x64: `9918b1e59f8ecbe65948eeff0ae137476213b443b716a531baa19f88e6008126`). Open it, drag OpenCode to Applications.
2. Copy `opencode.json` (this folder) to `~/.config/opencode/opencode.json` and change `baseURL` to
   `http://<pc-tailnet-name>:18095/v1`.
3. Key: open basalt\key.txt on the PC, paste its content into a new file `~/.config/opencode/basalt.key`, then
   `chmod 600 ~/.config/opencode/basalt.key`. Never send it through chat.
4. Off-switches (once, in Terminal, before the first start):
   `for v in OPENCODE_DISABLE_AUTOUPDATE OPENCODE_DISABLE_MODELS_FETCH OPENCODE_DISABLE_FREE_MODELS; do launchctl setenv $v 1; done`
   and to keep them after a restart:
   `/usr/libexec/PlistBuddy -c 'Add :Label string opencode.env' -c 'Add :RunAtLoad bool true' -c 'Add :ProgramArguments array' -c 'Add :ProgramArguments:0 string /bin/sh' -c 'Add :ProgramArguments:1 string -c' -c 'Add :ProgramArguments:2 string "launchctl setenv OPENCODE_DISABLE_AUTOUPDATE 1; launchctl setenv OPENCODE_DISABLE_MODELS_FETCH 1; launchctl setenv OPENCODE_DISABLE_FREE_MODELS 1"' ~/Library/LaunchAgents/opencode.env.plist`
   (this only sets the three switches at log-in; the app itself does not start).
5. Open OpenCode from Applications or Spotlight, pick a folder, type.
