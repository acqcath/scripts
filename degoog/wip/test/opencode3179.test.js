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

// Task 317.91: first project outside OneDrive, and the thinking level shown is the one sent.
test("task 317.91: the thinking level shown (high) is the one sent; only Basalt-proven levels are offered", () => {
  const m = cfg.provider.basalt.models.qwen4;
  expect(m.variants.high.reasoning_effort).toBe("high");
  expect(m.variants.low.reasoning_effort).toBe("low");
  expect(m.variants.medium).toEqual({ disabled: true });
  expect(cfg.agent.build.variant).toBe("high");
  expect(cfg.agent.plan.variant).toBe("high");
  expect(m.options.reasoning_effort).toBe("high");
});
test("task 317.91: setup makes Projects, removes only an empty Default Project in OneDrive/iCloud Documents, names a non-empty one", () => {
  expect(setup).toContain(String.raw`$Proj = "$HOME\Projects"`);
  expect(setup).toContain("$docs -match 'OneDrive|iCloud'");
  expect(setup).toContain("LEFT ALONE (has files)");
  expect(setup).toMatch(/Select-Object -First 1\) \{[^}]*LEFT ALONE[^}]*\}\s*else \{ Remove-Item -LiteralPath \$bad/);
  expect(setup).toContain("UPDATE state SET value = replace(value");
  expect(setup).not.toMatch(/User Shell Folders|Move-Item|SHSetKnownFolderPath/);
});
test("task 317.91: the saved first project is rewritten with the app's doubled backslashes, and OpenCode gets Python by its own rules file", () => {
  const bs = String.fromCharCode(92);
  expect(setup).toContain(`$bad.Replace('${bs}', '${bs}${bs}')`);
  expect(setup).toContain(`$Proj.Replace('${bs}', '${bs}${bs}')`);
  expect(setup).toContain(String.raw`.config\opencode\AGENTS.md`);
  expect(setup).toContain(String.raw`clean-titles\tools\python\python\python.exe`);
  expect(setup).not.toMatch(/SetEnvironmentVariable\('Path'|SetEnvironmentVariable\("Path"/);
});
