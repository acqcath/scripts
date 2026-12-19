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
  const r = spawnSync("node", [path.join(import.meta.dir, "../files/safeoff.js")], { env: { ...process.env, DEGOOG_DATA_DIR: d, DEGOOG_WIKI_UA_SKIP: "1" }, encoding: "utf8" });
  expect(r.status).toBe(0);
  const s = JSON.parse(fs.readFileSync(`${d}/plugin-settings.json`, "utf8"));
  expect(s["at-a-glance-slot"]).toEqual({ snippetLength: "300", disabled: "true" });
  expect(s["wikipedia-slot"].disabled).toBe("true");
  expect(s["ai-summary-slot"].disabled).toBe("true");
  expect(s["ai-summary-slot"].model).toBe("m");
});
