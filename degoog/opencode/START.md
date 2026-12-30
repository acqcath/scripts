# OpenCode on the local 35B (task 317)

A coding agent that runs only on Basalt (the same 35B as degoog's AI). No hosted model, no sharing, no autoupdate.
It asks before every edit, command and any file outside the project. Thinking is on "high" for OpenCode only; degoog's box,
follow-ups and chat are untouched. Context 65536 = the watcher's Basalt `max-context`.

## On the PC
Pinned: OpenCode v2.7.0 (official release zip, kept in %LOCALAPPDATA%\clean-titles\opencode\v2.7.0).
In a terminal inside your project: `%LOCALAPPDATA%\clean-titles\opencode\code.cmd`
(`code.cmd run "fix the failing test"` for one job). Basalt must be running (the watcher starts it).
The key is read from basalt\key.txt by the config (`{file:...}`), never typed or printed.

## On the Mac
1. Install the same release: https://github.com/sst/opencode/releases (v2.7.0, macOS build), or `brew install sst/tap/opencode`, then check `opencode --version`.
2. Copy `opencode.json` (this folder) to `~/.config/opencode/opencode.json`.
3. In it, change `baseURL` to the PC's tailnet address, port 18095 (`http://<pc-tailnet-name>:18095/v1`).
4. Copy the key yourself: open basalt\key.txt on the PC, paste its content into a new file `~/.config/opencode/basalt.key` (chmod 600).
   Never send it through chat or a command. The config reads it from there.
5. In a project folder: `opencode`.
