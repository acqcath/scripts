// Task 373 (report 1798734236603): the pill you type in asks the PC's model (server /pick) which pill, or which search,
// the typed words mean. Every outcome, the model slow (over 0.7 s) or busy = {k: "add"}. Fails on main (no /pick, v632).
import { test, expect, afterAll } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
const S = await import("../files/index.js");
S._setDegoog({}, fs.mkdtempSync(`${os.tmpdir()}/ct-pick-`));

// a fake Basalt: reply(prompt) -> [text, delay ms, status]
let reply = () => ["1", 0, 200];
const asked = [];
const srv = Bun.serve({
  port: 0,
  async fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/health") return Response.json({ loaded: true, loading: false, paused: false });
    const b = await req.json();
    const p = b.messages[b.messages.length - 1].content;
    asked.push({ p, max: b.max_tokens });
    const [t, ms, st] = reply(p);
    await new Promise((r) => setTimeout(r, ms));
    if (st !== 200) return new Response("busy", { status: st });
    return Response.json({ choices: [{ message: { content: t } }] });
  },
});
afterAll(() => { srv.stop(true); S._setBas("http://192.168.127.254:18095"); });
const reset = () => { S._setBas(`http://localhost:${srv.port}`); S._lineReset(); S._pickReset(); asked.length = 0; };
const pills = [["planet", "mercury"], ["chemical element", "mercury chemical element"], ["Roman god", "mercury roman god"]];
const call = async (body) => {
  const r = await S.default.execute(`bridge pick __body=${encodeURIComponent(JSON.stringify(body))}`);
  const t = r.html.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  return JSON.parse(t);
};

test("task 373: the model names a pill -> that pill; the prompt carries the search, the typed words and every pill", async () => {
  reset();
  reply = () => ["2", 20, 200];
  const j = await call({ q: "mercury", t: "the stuff in old thermometers", p: pills });
  expect(j.k).toBe("p");
  expect(j.i).toBe(1);
  expect(asked.length).toBe(1);
  for (const w of ['"mercury"', '"the stuff in old thermometers"', "1. planet", "2. chemical element", "3. Roman god"]) expect(asked[0].p).toContain(w);
  // a pill's own words, its search, or the search with them, written out instead of the number: that pill too
  for (const t of ["chemical element", "Mercury chemical element.", "**B)** mercury roman god"]) {
    reply = () => [t, 0, 200];
    const k = await call({ q: "mercury", t: "x", p: pills });
    expect([k.k, k.i]).toEqual(["p", t.includes("roman") ? 2 : 1]);
  }
});
test("task 373: a wholly new search, a refinement or a typo -> the search written out in full", async () => {
  reset();
  for (const [t, want] of [["weather in paris tomorrow", "weather in paris tomorrow"], ["Search: mercury planet temperature", "mercury planet temperature"], ['"kyoto restaurants"', "kyoto restaurants"]]) {
    reply = () => [t, 10, 200];
    const j = await call({ q: "mercury", t: "typed", p: pills });
    expect(j).toMatchObject({ k: "q", q: want });
  }
  // nothing usable (a button number that isn't there, the word "search" alone, empty): the words are added
  for (const t of ["7", "search", ""]) { reply = () => [t, 0, 200]; expect((await call({ q: "mercury", t: "typed", p: pills })).k).toBe("add"); }
});
test("task 373: the model slow (over 0.7 s), busy (503) or its line full -> the words are added, within 0.7 s", async () => {
  reset();
  reply = () => ["2", 1500, 200];
  let t0 = Date.now(), j = await call({ q: "mercury", t: "element", p: pills });
  expect(j.k).toBe("add");
  expect(Date.now() - t0).toBeLessThan(900);
  reply = () => ["", 0, 503];
  j = await call({ q: "mercury", t: "element", p: pills });
  expect(j.k).toBe("add");
  // two box asks of ours already at Basalt (its max): the pick waits first in line, gets no turn in time, adds the words
  reset();
  reply = (p) => (p.includes("long ask") ? ["x", 1200, 200] : ["2", 0, 200]);
  const bg = [S.visChat([{ role: "user", content: "long ask" }], 5, 3000, null, 0), S.visChat([{ role: "user", content: "long ask" }], 5, 3000, null, 0)];
  await new Promise((r) => setTimeout(r, 30));
  t0 = Date.now(); j = await call({ q: "mercury", t: "element", p: pills });
  expect(j.k).toBe("add");
  expect(Date.now() - t0).toBeLessThan(900);
  await Promise.all(bg);
  // ...and with a free line the same ask is first, before a waiting background ask
  reply = () => ["2", 0, 200];
  expect((await call({ q: "mercury", t: "element", p: pills })).k).toBe("p");
  const st = S.pickStatus();
  expect(st.n).toBe(2);
  expect(st.ms[0]).toBeGreaterThanOrEqual(0);
});
test("task 373: nothing typed or no search: no model ask", async () => {
  reset();
  expect((await call({ q: "mercury", t: "  ", p: pills })).k).toBe("add");
  expect(asked.length).toBe(0);
});
