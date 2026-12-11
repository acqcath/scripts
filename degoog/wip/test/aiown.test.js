// Task 123: the fallback AI is our own OpenAI-compatible client (Settings fields), not ai-summary's provider code.
// Fails on v361: no AIC/aiClSet, aiSummaryAsk read ai-summary's folder and returned null here.
import { test, expect } from "bun:test";
const S = await import("../files/index.js");

test("own AI client: posts to base/chat/completions with model, key, no thinking; strips <think>", async () => {
  const got = [];
  const srv = Bun.serve({ port: 0, async fetch(req) {
    got.push({ url: new URL(req.url).pathname, auth: req.headers.get("authorization"), body: await req.json() });
    return Response.json({ choices: [{ message: { content: "<think>hm</think>Answer." } }] });
  } });
  S.aiClSet({ aiBase: `http://127.0.0.1:${srv.port}/v1/`, aiModel: "m1", aiKey: "k", aiTimeout: "30" });
  expect(await S.aiSummaryAsk([{ role: "user", content: "hi" }], 50)).toBe("Answer.");
  expect(got[0].url).toBe("/v1/chat/completions");
  expect(got[0].auth).toBe("Bearer k");
  expect(got[0].body.model).toBe("m1");
  expect(got[0].body.reasoning_effort).toBe("none");
  expect(got[0].body.max_tokens).toBe(50);
  S.aiClSet({ aiBase: `http://127.0.0.1:${srv.port}`, aiModel: "" });
  expect(await S.aiSummaryAsk([{ role: "user", content: "hi" }])).toBe(null); // no model: null, caller falls to ct-vision
  srv.stop(true);
  S.aiClSet({ aiBase: "http://127.0.0.1:1/v1", aiModel: "m" });
  expect(await S.aiSummaryAsk([{ role: "user", content: "hi" }])).toBe(null); // down: null
  S.aiClSet({});
});
