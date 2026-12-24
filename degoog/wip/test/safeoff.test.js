// files/safeoff.js switches off the built-in plugins our cards cover (task 122) and At a Glance (task 128),
// and leaves AI Summary on (its panel is still the AI spot's text until task 132)
import { test, expect } from "bun:test";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";

test("safeoff: At a Glance and AI Summary off (task 132), other settings kept", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "so-"));
  fs.mkdirSync(`${d}/engines`); fs.mkdirSync(`${d}/plugins`);
  fs.writeFileSync(`${d}/plugin-settings.json`, JSON.stringify({ "ai-summary-slot": { model: "m" }, "at-a-glance-slot": { snippetLength: "300" } }));
  const r = spawnSync(process.execPath, [path.join(import.meta.dir, "../files/safeoff.js")], { env: { ...process.env, DEGOOG_DATA_DIR: d, DEGOOG_WIKI_UA_SKIP: "1" }, encoding: "utf8" });
  expect(r.status).toBe(0);
  const s = JSON.parse(fs.readFileSync(`${d}/plugin-settings.json`, "utf8"));
  expect(s["at-a-glance-slot"]).toEqual({ snippetLength: "300", disabled: "true" });
  expect(s["wikipedia-slot"].disabled).toBe("true");
  expect(s["ai-summary-slot"].disabled).toBe("true");
  expect(s["ai-summary-slot"].model).toBe("m");
});

test("safeoff --again (task 146): a built-in that came back on is switched off again and exit code 3 says so", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "so-"));
  fs.mkdirSync(`${d}/engines`); fs.mkdirSync(`${d}/plugins/degoog-org-official-extensions-math-slot`, { recursive: true });
  const run = (...a) => spawnSync(process.execPath, [path.join(import.meta.dir, "../files/safeoff.js"), ...a], { env: { ...process.env, DEGOOG_DATA_DIR: d, DEGOOG_WIKI_UA_SKIP: "1" }, encoding: "utf8" });
  expect(run("--again").status).toBe(3);
  const f = `${d}/plugin-settings.json`;
  const s = JSON.parse(fs.readFileSync(f, "utf8"));
  for (const id of ["uuid-command", "ip-command", "speedtest-command", "help-command", "degoog-org-official-extensions-math-slot"]) expect(s[id].disabled).toBe("true");
  expect(run("--again").status).toBe(0);
  s["ip-command"].disabled = ""; fs.writeFileSync(f, JSON.stringify(s));
  const r = run("--again");
  expect(r.status).toBe(3);
  expect(r.stdout).toContain("ip-command");
  expect(JSON.parse(fs.readFileSync(f, "utf8"))["ip-command"].disabled).toBe("true");
});

test("self-check has a row that FAILs when a switched-off built-in is on", () => {
  const ck = fs.readFileSync(path.join(import.meta.dir, "../files/ctcheck.js"), "utf8");
  expect(ck).toContain('row("Built-in plugins switched off');
  expect(ck).toContain('low[k].disabled !== "true"');
});
