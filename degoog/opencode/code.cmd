@echo off
rem Start OpenCode on the local 35B (Basalt) in the current folder.
set OPENCODE_CONFIG=%LOCALAPPDATA%\clean-titles\opencode\opencode.json
set OPENCODE_DISABLE_AUTOUPDATE=1
"%LOCALAPPDATA%\clean-titles\opencode\v2.7.0\opencode.exe" %*
