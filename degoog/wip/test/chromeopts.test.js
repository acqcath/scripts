// Task no-firewall-ask: the tests' browser made Windows Firewall ask about chrome-headless-shell.exe (WebRTC opens mDNS 5353 and ICE UDP on 0.0.0.0).
import { test, expect } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const { ARGS, launch, launchOptions } = createRequire(import.meta.url)("./chromeopts.cjs");
const wip = path.join(import.meta.dir, "..");
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.name === "node_modules" || e.name === ".git" ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
test("every place that starts the browser uses the shared options", () => {
  const bad = [];
  for (const f of walk(wip).filter((f) => /\.(cjs|js|mjs)$/.test(f) && !f.endsWith("chromeopts.test.js") && !f.endsWith("chromeopts.cjs"))) {
    const s = fs.readFileSync(f, "utf8");
    if (/chromium\.launch\(/.test(s)) bad.push(f + ": chromium.launch( directly");
    if (/--headless/.test(s) && !/force-webrtc-ip-handling-policy/.test(s)) bad.push(f + ": --headless without the webrtc flag");
  }
  expect(bad).toEqual([]);
  expect(ARGS.join(" ")).toContain("WebRtcHideLocalIpsWithMdns");
  expect(ARGS.join(" ")).toContain("disable_non_proxied_udp");
});
test("launch passes the shared args and strips RTCPeerConnection from every new context", async () => {
  let got, scripts = [];
  const chromium = { launch: async (o) => { got = o; return { newContext: async () => ({ addInitScript: async (s) => scripts.push(s) }) }; } };
  const b = await launch(chromium, "/x/chrome");
  await b.newContext();
  expect(got).toEqual(launchOptions("/x/chrome"));
  expect(got.args).toEqual(ARGS);
  expect(scripts.length).toBe(1);
  expect(scripts[0]).toContain("RTCPeerConnection");
});
