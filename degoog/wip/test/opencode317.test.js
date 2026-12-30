// Task 317: OpenCode (a coding agent) runs on the local 35B only; this guards its shipped config and steps.
import { test, expect } from "bun:test";
import fs from "node:fs";
const dir = new URL("../../opencode/", import.meta.url);
const cfg = JSON.parse(fs.readFileSync(new URL("opencode.json", dir), "utf8"));
const m = cfg.provider.basalt.models.qwen4;

test("task 317: OpenCode uses only Basalt, shares nothing, never updates itself", () => {
  expect(cfg.enabled_providers).toEqual(["basalt"]);
  expect(Object.keys(cfg.provider)).toEqual(["basalt"]);
  expect(cfg.share).toBe("disabled");
  expect(cfg.autoupdate).toBe(false);
  expect(cfg.provider.basalt.options.baseURL).toBe("http://127.0.0.1:18095/v1");
});
test("task 317: it asks before edits, commands and files outside the project", () => {
  expect(cfg.permission).toEqual({ edit: "ask", bash: "ask", external_directory: "ask" });
});
test("task 317: the key is read from a file, never written in the config", () => {
  expect(cfg.provider.basalt.options.apiKey).toMatch(/^\{file:[^}]+\}$/);
});
test("task 317: context equals the watcher's Basalt, thinking is on high for the agent only", () => {
  const w = fs.readFileSync(new URL("../../autoupdate-job.ps1", import.meta.url), "utf8");
  expect(w).toContain(`\\"max-context\\": ${m.limit.context}`);
  expect(m.options).toMatchObject({ enable_thinking: true, reasoning_effort: "high" });
  expect(m.tool_call).toBe(true);
});
