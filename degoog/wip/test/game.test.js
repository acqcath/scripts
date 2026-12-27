// Task 257 (Alex 2026-12-26: "i want best ai possible, if the big one not available then just say on degoog it aint
// avialble"): while a game runs the chat model leaves the graphics card and the AI box says so in one plain line; when
// the game closes the same model comes back. Fails before task 257 (no /chat/game, the box said "Couldn't write an answer
// yet" with Load again after waiting 22 s for the model).
import { test, expect } from "bun:test";
import { python } from "./winenv.js";
const S = await import("../files/index.js");

test("game: the chat model leaves the GPU for a game, stays off across a restart and comes back after (vision/app.py)", () => {
  const r = Bun.spawnSync([python(), "test/game_park_check.py", "files/vision/app.py"], { cwd: `${import.meta.dir}/..` });
  expect(r.stderr.toString()).toBe("");
  const o = r.stdout.toString();
  expect(o).toContain("on: the model left the GPU; a box ask hears 'chat game' at once");
  expect(o).toContain("a restart in between keeps the model off the GPU");
  expect(o).toContain("off: the big model is back and answers: big");
  expect(o).toContain("a game that begins mid-load: the model leaves once it is in");
  expect(r.exitCode).toBe(0);
});

test("game: /aiw says the AI is off for a game at once: no waiting, no second ask, no other model", async () => {
  let chats = 0, health = 0, state = "game";
  const srv = Bun.serve({ port: 0, async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/health") { health++; return Response.json({ chat_state: state }); }
    if (u.pathname === "/chat") {
      chats++;
      if (state === "game") return Response.json({ error: "chat game" }, { status: 503 });
      const enc = new TextEncoder();
      return new Response(new ReadableStream({ start(c) { c.enqueue(enc.encode(JSON.stringify({ d: "The Golden Gate Bridge opened in 1937." }) + "\n" + JSON.stringify({ end: 1, model: "big" }) + "\n")); c.close(); } }));
    }
    return Response.json({});
  } });
  S._setVis(`http://127.0.0.1:${srv.port}`);
  const rs = [{ t: "Golden Gate Bridge history", s: "The Golden Gate Bridge opened in 1937.", u: "https://a.example.com/ggb" }];
  const b = { q: "when did the golden gate bridge open game test", r: rs };
  const t0 = Date.now();
  let p = await S.aiwPoll({ ...b, n: 0 });
  while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length });
  expect(Date.now() - t0).toBeLessThan(3000);
  expect(p).toMatchObject({ t: "", d: 1, x: 1, g: 1 });
  expect(chats).toBe(1); // asked once: no retry, no waiting on /health for a model that is away
  expect(health).toBe(0);
  // the game closed: the same search asks again and gets the answer
  state = "ok";
  p = await S.aiwPoll({ ...b, n: 0 });
  while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length });
  expect(p.t).toBe("The Golden Gate Bridge opened in 1937.");
  expect(p.g).toBeUndefined();
  srv.stop(true);
});
