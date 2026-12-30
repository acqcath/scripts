// Task 317.9: OpenCode opens as a normal desktop app (Start > OpenCode), pinned and checksum-checked, on Basalt only.
import { test, expect } from "bun:test";
import fs from "node:fs";
const dir = new URL("../../opencode/", import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, dir), "utf8");
const setup = read("setup.ps1");
const cfg = JSON.parse(read("opencode.json"));

test("task 317.9: the desktop app is pinned to v2.7.0 with its SHA-256 checked", () => {
  expect(setup).toContain("$Version = '2.7.0'");
  expect(setup).toContain("releases/download/v$Version/opencode-desktop-win-x64.exe");
  expect(setup).toContain("$Sha256 = 'ba880e36b44b92181ad9f9fcc6a0d6e0899c2f28fe4d5dcaad211f692cee22a6'");
  expect(setup).toMatch(/Get-FileHash -Algorithm SHA256 \$exe\)\.Hash -ne \$Sha256\) \{[^}]*throw/);
});
test("task 317.9: the app gets the Basalt config with the key read from Basalt's file", () => {
  expect(setup).toContain(String.raw`$HOME\.config\opencode\opencode.json`);
  expect(setup).toContain(String.raw`clean-titles\basalt\key.txt`);
  expect(setup).toContain(".Replace('" + cfg.provider.basalt.options.apiKey + "'");
  expect(cfg.enabled_providers).toEqual(["basalt"]);
  expect(cfg.model).toBe("basalt/qwen4");
  expect(cfg.permission).toEqual({ edit: "ask", bash: "ask", external_directory: "ask" });
  expect(cfg.provider.basalt.models.qwen4.limit.context).toBe(65536);
  expect(cfg.provider.basalt.models.qwen4.options.reasoning_effort).toBe("high");
});
test("task 317.9: no self-update, no opencode.ai model list, no free hosted models", () => {
  for (const v of ["OPENCODE_DISABLE_AUTOUPDATE", "OPENCODE_DISABLE_MODELS_FETCH", "OPENCODE_DISABLE_FREE_MODELS"]) {
    expect(setup).toContain(`'${v}'`);
    expect(read("START.md")).toContain(v);
  }
  expect(setup).toContain("SetEnvironmentVariable($n, '1', 'User')");
});
test("task 317.9: one way in: Start > OpenCode, no desktop icon, nothing at sign-in, no terminal launcher", () => {
  expect(setup).toContain(String.raw`GetFolderPath('Desktop'))\OpenCode.lnk"`);
  expect(setup).toContain(String.raw`CurrentVersion\Run`);
  expect(fs.existsSync(new URL("code.cmd", dir))).toBe(false);
  expect(read("START.md")).toContain("type **OpenCode**");
  expect(read("START.md")).not.toContain("code.cmd");
});
