import { test, expect } from "bun:test";
import { makeWaits, waitingTool, timedFollowUp } from "./live-timing.js";
test("task 308.1: each build counts only its own search wait, and only up to its first word", async () => {
  const W = makeWaits(); let clock = 0; const now = () => clock;
  const search = async () => [];
  const idle = async () => { clock += 100; return 100; };
  const tM = waitingTool(W, "M", search, idle), tS = waitingTool(W, "S", search, idle);
  // main: first word at 150 after a 100 wait; its second search (after the word) must not matter
  const M = { aiwPoll: async ({ n }) => { if (n === 0) { await tM("q"); clock += 50; return { t: "a", d: false }; } await tM("q"); return { t: "ab", d: true }; } };
  const m = await timedFollowUp(M, {}, W, "M", now);
  expect(m.first).toBe(50);
  // new build: a late main search finishing now must not shift the new build's count
  await tM("q");
  const S = { aiwPoll: async ({ n }) => { if (n === 0) { await tS("q"); clock += 30; return { t: "a", d: false }; } return { t: "ab", d: true }; } };
  const s = await timedFollowUp(S, {}, W, "S", now);
  expect(s.first).toBe(30);
  expect(W.S).toBe(100);
});
