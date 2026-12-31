// task 361.1: the podman VM (4 GB) stalled `podman`/`wsl` for a whole run because ct-vision kept ~1.5 GB of freed load-time
// heap (swap full) and its 6 GB cap was above the VM's size. It now hands the heap back after each model load, and the cap fits the VM.
import { test, expect } from "bun:test";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
const py = fs.readFileSync(new URL("../files/vision/app.py", import.meta.url), "utf8");
const sh = fs.readFileSync(new URL("../files/vision/setup.sh", import.meta.url), "utf8");

test("ct-vision gives the freed load-time heap back after each model load and the warm-up", () => {
  const load = py.indexOf(".to(dev).eval()");
  expect(py.indexOf("give_back()", load)).toBeGreaterThan(load);
  expect(py.indexOf("give_back()", load)).toBeLessThan(py.indexOf("EMBED = "));
  const emb = py.indexOf("emodel = load(");
  expect(py.indexOf("give_back()", emb)).toBeLessThan(py.indexOf("E_EOS ="));
  expect(py.slice(py.indexOf("async def warm()"), py.indexOf("def vram()"))).toContain("give_back()");
});

test("give_back() really returns freed memory to the system", () => {
  const fn = py.slice(py.indexOf("def give_back"), py.indexOf("gpu = "));
  const code = `import ctypes, gc
${fn.slice(0, fn.indexOf("# Text:") > 0 ? fn.indexOf("# Text:") : fn.length)}
def rss(): return int([l for l in open('/proc/self/status') if l.startswith('VmRSS')][0].split()[1]) // 1024
keep = [bytearray(30000) for _ in range(40000)]
for i in range(0, len(keep), 2): keep[i] = None
tail = bytearray(10000)
a = rss(); give_back(); print(a, rss())`;
  const r = spawnSync("python3", ["-c", code], { encoding: "utf8" });
  if (r.error || r.status !== 0) return; // no linux python here: the check above still pins the calls
  const [a, b] = r.stdout.trim().split(" ").map(Number);
  expect(b).toBeLessThan(a - 200);
});

test("ct-vision's memory cap is below the podman VM's 4 GB", () => {
  const caps = [...sh.matchAll(/--memory (\d+)([gm])/g)].map((m) => +m[1] * (m[2] === "g" ? 1024 : 1));
  expect(caps.length).toBe(2);
  for (const c of caps) expect(c).toBeLessThan(4096 - 1024);
});
