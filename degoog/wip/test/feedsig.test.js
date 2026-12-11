// task 111 (audit B2): signed status feed. The server signs (feedSign), feedverify.py / feedCheck check the same bytes.
import { test, expect } from "bun:test";
import { spawnSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
process.env.NODE_ENV = "test";
const mod = await import("../files/index.js");
const wip = path.join(import.meta.dir, "..");
const py = (code) => spawnSync("python3", ["-I", "-c", `import sys; sys.path.insert(0, ${JSON.stringify(wip)}); import feedverify as FV; ${code}`], { encoding: "utf8" });

test("feed: a signed post verifies in JS and in python; forged, moved, stale and wrong-key ones don't", () => {
  const T = "degoog-ct-status-x";
  const body = mod.feedSign(T, '{"ver":"v1","needsPc":["hi"]}');
  const ok = mod.feedCheck(T, body);
  expect(ok && ok.payload).toBe('{"ver":"v1","needsPc":["hi"]}');
  expect(mod.feedCheck(T + "-stats", body)).toBe(null); // another topic
  expect(mod.feedCheck(T, body.replace("hi", "ho"))).toBe(null); // edited payload
  expect(mod.feedCheck(T, '{"ver":"v1"}')).toBe(null); // unsigned
  expect(mod.feedCheck(T, body, "A".repeat(43))).toBe(null); // not the pinned key
  const f = os.tmpdir() + "/feedsig-" + process.pid + ".json";
  fs.writeFileSync(f, JSON.stringify({ T, body, old: mod.feedSign(T, "{}", Date.now() - 13 * 3600e3), pub: ok.pub }));
  const r = py(`import json; d=json.load(open(${JSON.stringify(f)})); T=d['T']
a=FV.check(T,d['body'],d['pub']); assert a and a[0]=='{"ver":"v1","needsPc":["hi"]}', a
assert FV.check(T+'-stats',d['body'],d['pub']) is None
assert FV.check(T,d['body'].replace('hi','ho'),d['pub']) is None
assert FV.check(T,d['body'],'A'*43) is None
assert FV.check(T,d['old'],d['pub']) is None
assert FV.check(T,'{"ver":"v1"}',d['pub']) is None
assert FV.signers(T,[d['body'],'junk'])==[d['pub']]
print('ok')`);
  fs.unlinkSync(f);
  expect(r.stderr).toBe("");
  expect(r.stdout.trim()).toBe("ok");
});
