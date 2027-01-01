// Task 292: degoog died ("EPIPE: broken pipe, write", exit 1) ~44 s after each restart: its searx runner bridge
// (compatibility-layer/rpc.ts) wrote a big fetched page into a runner that the engine's timeout had just killed.
// This runs degoog's real rpc.ts (test/fixtures/degoog-rpc.ts) as patched by inline.js, in its own Bun process.
import { fwd } from "./winenv.js";
import { test, expect } from "bun:test";
import fs from "fs";
import os from "os";
import path from "path";
import vm from "vm";

const setup = (patch) => {
  const dir = fwd(fs.mkdtempSync(path.join(os.tmpdir(), "ct-rpc-")));
  fs.mkdirSync(`${dir}/utils`);
  fs.writeFileSync(`${dir}/utils/logger.ts`, "export const logger = { debug() {}, warn() {}, info() {} };\n");
  const rpc = `${dir}/x/rpc.ts`;
  fs.mkdirSync(`${dir}/x`);
  fs.writeFileSync(rpc, fs.readFileSync(`${__dirname}/fixtures/degoog-rpc.ts`, "utf8").replace('"../../utils/logger"', '"../utils/logger"'));
  const logs = [];
  if (patch) {
    const src = fs.readFileSync(`${__dirname}/../files/inline.js`, "utf8");
    const i = src.indexOf("// degoog crashed (uncaught \"EPIPE"), j = src.indexOf("// Images on a phone are 2 columns");
    const part = src.slice(i, j).replace(/\/app\/src\/server\/extensions\/compatibility-layer\/rpc\.ts/g, rpc);
    const run = () => vm.runInNewContext(part, { fs, console: { log: (m) => logs.push(m) } });
    run(); run();
  }
  // the runner asks for a page; the engine's timeout kills it while the big reply is still in the pipe, so Bun's
  // write/flush promises reject with EPIPE (what Linux Bun does, measured in the degoog container; Windows pipes don't,
  // so the killed runner's pipe is played here by a stand-in for Bun.spawn)
  fs.writeFileSync(`${dir}/h.ts`, `const epipe = () => Promise.reject(Object.assign(new Error("broken pipe, write"), { code: "EPIPE", syscall: "write" }));
let done;
const exited = new Promise((r) => (done = r));
const lines = [JSON.stringify({ rpc: "fetch", id: 1 }) + String.fromCharCode(10)];
(Bun as any).spawn = () => {
  const proc = {
    stdin: { n: 0, write() { return this.n++ ? epipe() : 1; }, flush() { return this.n > 1 ? epipe() : undefined; }, end() { return epipe(); } },
    stdout: (async function* () { for (const l of lines) yield new TextEncoder().encode(l); await exited; })(),
    stderr: new ReadableStream({ start(c) { c.close(); } }),
    exited, signalCode: null as string | null,
    kill(sig?: string) { proc.signalCode = sig || "SIGTERM"; done(137); },
  };
  return proc;
};
const { runBridge } = await import("./x/rpc.ts");
const ac = new AbortController();
const p = runBridge({ bin: "python3", args: [], label: "yt" }, "x", {},
  { onFetch: async () => { ac.abort(); return { url: "", status: 200, headers: {}, cookies: {}, text: "x".repeat(200_000) }; } }, ac.signal);
p.catch((e) => console.log("engine failed:", e.message));
await Bun.sleep(300); console.log("still up");
`);
  const r = Bun.spawnSync([process.execPath, `${dir}/h.ts`], { stdout: "pipe", stderr: "pipe" });
  return { logs, code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() };
};

test("task 292: an engine timeout that kills degoog's runner mid-write no longer takes the server down", () => {
  const r = setup(true);
  expect(r.logs).toEqual(["runner pipe: patched", "runner pipe: in place"]);
  expect(r.err).not.toContain("EPIPE");
  expect(r.out).toContain("engine failed: yt runner stopped, the engine timed out"); // the engine still reports its failure
  expect(r.out).toContain("still up");
  expect(r.code).toBe(0);
}, 20000);

test("task 292: unpatched, the same timeout crashes (the bug this guards)", () => {
  const r = setup(false);
  expect(r.err).toContain("EPIPE"); // an unhandled rejection: Bun exits 1 (in the container right away, the server with it)
  expect(r.code).toBe(1);
}, 20000);
