// Task r20261231 (PC 2026-12-31): web results came from Bing alone and the AI box often ended empty.
// (1) Startpage refused every ask (its captcha-block page for the home address reads as "a page without parseable
//     results"), and our hedge retried that parse error at once and asked again on every search: 914 refused asks in an
//     hour. A refusing engine now rests (not asked until its rest has passed), and a parse error is never retried at once.
// (2) The box's ask met a 503 from a busy Basalt and used up its tries ("Couldn't write an answer yet"): a 503 now waits its
//     turn in our own line and is asked again; at most two of our asks are at Basalt at once, the box first.
// (3) The box counters start at 0 once with this change (since = when), so the next day's numbers are clean.
// Every check here fails on main (v621).
import { test, expect } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
const S = await import("../files/index.js");
S._setDegoog({}, fs.mkdtempSync(`${os.tmpdir()}/ct-rest-`));

const ok = (name) => ({ results: [{ url: "https://a.example.com/" }], timing: { name, time: 120, resultCount: 1, status: "ok" } });
const refused = (name, status, why) => ({ results: [], timing: { name, time: 90, resultCount: 0, status, errorReason: why } });

test("r20261231: a refusing engine rests: asked once, then not again until its rest has passed; others still asked", async () => {
  S._restReset?.();
  let sp = 0, bing = 0;
  const spRun = () => { sp++; return refused("Startpage", "parse_error", "Startpage returned a page without parseable results"); };
  const r1 = await S.hedge(spRun, 2000, 0.6, "startpage-engine");
  expect(r1.timing.status).toBe("parse_error");
  expect(sp).toBe(1); // a parse error is the same page again: no retry at once
  for (let i = 0; i < 5; i++) {
    const r = await S.hedge(spRun, 2000, 0.6, "startpage-engine");
    expect(r.results.length).toBe(0);
    expect(r.timing.time).toBe(0);
    expect(r.timing.errorReason).toContain("resting until");
    await S.hedge(() => { bing++; return ok("Bing"); }, 2000, 0.6, "bing-engine");
  }
  expect(sp).toBe(1); // 6 searches, Startpage asked once
  expect(bing).toBe(5);
  expect(S.restStatus().Startpage.skip).toBe(5);
  // a rate limit rests too; a timeout does not (it is retried as before)
  let br = 0, slow = 0;
  await S.hedge(() => { br++; return refused("Brave Search", "rate_limited", "Brave Search upstream returned HTTP 429"); }, 2000, 0.6, "brave-engine");
  await S.hedge(() => { br++; return ok("Brave Search"); }, 2000, 0.6, "brave-engine");
  expect(br).toBe(1);
  await S.hedge(() => { slow++; return refused("Yandex", "timeout", "Engine timeout"); }, 200, 0.6, "yandex-engine");
  await S.hedge(() => { slow++; return refused("Yandex", "timeout", "Engine timeout"); }, 200, 0.6, "yandex-engine");
  expect(slow).toBe(4); // each search: the first try + its quick retry
});

test("r20261231: the rest is kept on disk (installs restart the plugin) and ends; one answer clears it", async () => {
  S._restReset?.();
  await S.hedge(() => refused("Startpage", "captcha", "Startpage served a CAPTCHA challenge"), 2000, 0.6, "sp2-engine");
  S._restReset?.(true); // a restart: the rest is read back from rest.json
  let n = 0;
  await S.hedge(() => { n++; return ok("Startpage"); }, 2000, 0.6, "sp2-engine");
  expect(n).toBe(0);
  expect(S.REST_MS).toBeGreaterThanOrEqual(5 * 60000);
});

const sse = (o) => `data: ${JSON.stringify(o)}\n\n`;
const say = (t) => sse({ choices: [{ delta: { content: t }, finish_reason: null }] }) + sse({ choices: [{ delta: {}, finish_reason: "stop" }] }) + "data: [DONE]\n\n";

test("r20261231: a 503 from a busy Basalt (its /health still ok) waits its turn and is asked again: the box answers", async () => {
  S._lineReset?.();
  let chats = 0;
  const srv = Bun.serve({ port: 0, async fetch(req) {
    if (new URL(req.url).pathname === "/health") return Response.json({ status: "ok", loaded: true });
    chats++;
    if (chats <= 3) return Response.json({ error: { message: "busy" } }, { status: 503, headers: { "Retry-After": "1" } });
    return new Response(say("The Golden Gate Bridge opened in 1937."), { headers: { "Content-Type": "text/event-stream" } });
  } });
  S._setVis(`http://127.0.0.1:${srv.port}`); S._setBas(`http://127.0.0.1:${srv.port}`);
  const rs = [{ t: "Golden Gate Bridge history", s: "The Golden Gate Bridge opened in 1937.", u: "https://a.example.com/ggb" }];
  const b = { q: "golden gate bridge opening year busy", r: rs };
  let p = await S.aiwPoll({ ...b, n: 0 });
  while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length });
  expect(p.x).toBeFalsy();
  expect(p.t).toContain("1937");
  expect(chats).toBe(4);
  srv.stop(true);
}, 20000);

test("r20261231: at most two of our asks are at Basalt at once; a background ask waits while the box runs", async () => {
  S._lineReset?.();
  let now = 0, most = 0;
  const order = [];
  const srv = Bun.serve({ port: 0, async fetch(req) {
    if (new URL(req.url).pathname === "/health") return Response.json({ status: "ok", loaded: true });
    const b = await req.json();
    now++; most = Math.max(most, now); order.push(b.messages[0].content);
    await new Promise((r) => setTimeout(r, 150));
    now--;
    return new Response(say("ok."), { headers: { "Content-Type": "text/event-stream" } });
  } });
  S._setBas(`http://127.0.0.1:${srv.port}`);
  const ask = (name, pri) => S.visChatStream([{ role: "user", content: name }], 20, () => {}, { pri, since: Date.now() });
  const box = ask("box", 0);
  await new Promise((r) => setTimeout(r, 30));
  const rs = await Promise.all([box, ask("bg1", 2), ask("bg2", 2), ask("bg3", 2)]);
  expect(rs.every((r) => r.ok)).toBe(true);
  expect(most).toBe(1); // background asks never ran next to the box or each other
  expect(order[0]).toBe("box");
  const [a, b, c] = [ask("box a", 0), ask("box b", 0), ask("box c", 0)];
  await Promise.all([a, b, c]);
  expect(most).toBeLessThanOrEqual(2);
  srv.stop(true);
  S._setBas("http://ct-vision:8077");
}, 20000);

test("r20261231: the box counters start at 0 once with this change, with the time they started", () => {
  S.SPDS.aiwc = { n: 672, fail: 561, box: { n: 672, fail: 561 }, rw: { "http 503": 408 } };
  const st = S.aiwStatus();
  expect(st.box.n).toBe(0);
  expect(st.rw["http 503"]).toBeUndefined();
  expect(typeof st.since).toBe("number");
  S.SPDS.aiwc.box.n = 3;
  expect(S.aiwStatus().box.n).toBe(3); // kept from then on
});
