// task 111 (audit B2): signed status feed. The server signs (feedSign), feedCheck and runner.js check the same bytes.
import { test, expect } from "bun:test";
import { verifyPost } from "../../runner.js";
process.env.NODE_ENV = "test";
const mod = await import("../files/index.js");

test("feed: a signed post verifies on both sides; forged, moved, stale and wrong-key ones don't", () => {
  const T = "degoog-ct-status-x";
  const body = mod.feedSign(T, '{"ver":"v1","needsPc":["hi"]}');
  const ok = mod.feedCheck(T, body);
  expect(ok && ok.payload).toBe('{"ver":"v1","needsPc":["hi"]}');
  expect(mod.feedCheck(T + "-stats", body)).toBe(null); // another topic
  expect(mod.feedCheck(T, body.replace("hi", "ho"))).toBe(null); // edited payload
  expect(mod.feedCheck(T, '{"ver":"v1"}')).toBe(null); // unsigned
  expect(mod.feedCheck(T, body, "A".repeat(43))).toBe(null); // not the pinned key
  // the dg chat's side (runner.js): the same bytes, the same refusals
  const S = "degoog-ct-status-8ad2948359f5", b = mod.feedSign(S, '{"ver":"v1"}');
  expect(verifyPost(b, ok.pub)?.body).toBe('{"ver":"v1"}');
  expect(verifyPost(b)).toBe(null); // not the key pinned for the real PC
  expect(verifyPost(b.replace("v1\"", "v2\""), ok.pub)).toBe(null); expect(verifyPost(body, ok.pub)).toBe(null); // edited, another topic
  expect(verifyPost(mod.feedSign(S, "{}", Date.now() - 13 * 3600e3), ok.pub)).toBe(null); expect(verifyPost("{}", ok.pub)).toBe(null);
});
