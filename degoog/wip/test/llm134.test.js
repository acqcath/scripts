// v393 (task 162): the reading test (21c-reads.js). Fails on v392 (no RD_SET / probe.m162).
// v391 (task 154): the samples (21b-samples.js), runs that a search or a restart ended. Fails on v390 (no smStatus, runs counted).
// v367 (task 135, GATE.md v367): task 134 STEP 1's probe. Fails on v365 (no l134Run / probe.m134).
import { test, expect } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import { spawnSync } from "node:child_process";
const S = await import("../files/index.js");
const rs = [
  { t: "Golden Gate Bridge facts", s: "The Golden Gate Bridge opened in 1937. The main span is 1,280 m long.", u: "https://a.example.com/ggb" },
  { t: "Bridge towers", s: "The towers are 227 m tall.", u: "https://b.example.com/ggb" },
];
const ANS = "The Golden Gate Bridge opened in 1937. Its main span is 1,280 m long.";
S._rdSet([]); // the reading test (task 162) has its own tests below
const BAD = "The Golden Gate Bridge opened in 1937. It was designed by Leon Moisseiff.";

test("l134Run: both models on the 20 recorded prompts, one row each, chat parked around each", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/l134-`);
  S._setDegoog({}, dir);
  S._smSet({ search: async () => ({ status: 503 }), gap: 0 }); S._probeSet({ idle: 0 });
  const parks = [];
  const vis = Bun.serve({ port: 0, async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === "/health") return Response.json({ ok: true, chat: "Qwen/Qwen3-4B-Instruct-2507" });
    const b = await req.json();
    if (p === "/chat/park") { parks.push(b.on ? 1 : 0); return Response.json({ ok: true, chat_state: b.on ? "parked" : "loading", vram: 9000 }); }
    return new Response("");
  } });
  let up = false, bad = false;
  const ll = Bun.serve({ port: 0, async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === "/health") return up ? Response.json({ status: "ok" }) : new Response("no", { status: 503 });
    await req.json();
    await new Promise((r) => setTimeout(r, 5));
    const enc = new TextEncoder(), ev = (o) => enc.encode(`data: ${JSON.stringify(o)}\n\n`), a = bad ? BAD : ANS;
    return new Response(new ReadableStream({ start(c) {
      c.enqueue(ev({ choices: [{ delta: { content: a } }] }));
      c.enqueue(ev({ choices: [{ delta: {}, finish_reason: "stop" }], timings: { predicted_n: 30, predicted_per_second: 80 } }));
      c.enqueue(enc.encode("data: [DONE]\n\n")); c.close();
    } }));
  } });
  S._setVis(`http://localhost:${vis.port}`);
  S._l134Set({ url: `http://localhost:${ll.port}`, idle: 0, poll: 20 });
 
  for (let i = 0; i < 20; i++) S.llpRec({ q: `golden gate bridge ${i}`, rs, size: "short", f: "" });
  const base = `${dir}/llm-probe-134`, seen = [];
  const fake = setInterval(() => {
    fs.writeFileSync(`${base}.beat`, "0\n"); // setup.sh's loop is alive
    for (const m of ["inkling2mini", "qwen4-35b-a3b"]) if (fs.existsSync(`${base}.want.${m}`) && !fs.existsSync(`${base}.ready.${m}`)) fs.writeFileSync(`${base}.ready.${m}`, `${m}/x-00001-of-00002.gguf\n`);
    const go = fs.existsSync(`${base}.go`) ? fs.readFileSync(`${base}.go`, "utf8").trim() : "";
    if (go && !fs.existsSync(`${base}.up`) || (go && !fs.readFileSync(`${base}.up`, "utf8").startsWith(go.split(" ")[0]))) {
      seen.push(go.split(" ")[1]); up = true; bad = go.endsWith("qwen4-35b-a3b");
      fs.writeFileSync(`${base}.up`, `${go.split(" ")[0]} ok ghcr.io/ggml-org/llama.cpp:server-cuda-b12855\n`);
    }
    const id = go.split(" ")[0];
    if (id && up && fs.existsSync(`${base}.end`) && fs.readFileSync(`${base}.end`, "utf8").trim() === id) { fs.writeFileSync(`${base}.mem`, `${id} 15000 9000\n`); up = false; }
  }, 10);
  await S.l134Kick(); // the 20th prompt started it
  clearInterval(fake); vis.stop(true); ll.stop(true);
  const m = S.probeStatus().m134;
  expect(seen).toEqual(["inkling2mini", "qwen4-35b-a3b"]);
  expect(fs.readFileSync(`${base}.args.inkling2mini`, "utf8")).toContain("--n-cpu-moe 6");
  expect(parks).toEqual([1, 0, 1, 0]);
  expect(m.st).toBe("done");
  expect(m.rows.map((r) => r.m)).toEqual(["inkling2mini", "qwen4-35b-a3b"]);
  expect(m.rows[0]).toMatchObject({ st: "done", n: 20, dec: 80, s: 40, d: 0, pass: 100, vram: 15000, ram: 9000 });
  expect(m.rows[1]).toMatchObject({ st: "done", n: 20, d: 20, pass: 50 });
  expect(fs.existsSync(`${base}.alldone2`)).toBe(false); // the search was down: the samples are still to come
  expect(m.m154).toBeUndefined(); expect(S.probeStatus().m154).toMatchObject({ st: "search failed", q: "0/16" });
}, 30000);

// ----- task 154 -----
const SRCH = async (q) => ({ status: 200, j: { results: [1, 2, 3].map((i) => ({ title: `${q} page ${i}`, snippet: "The Golden Gate Bridge opened in 1937. The main span is 1,280 m long.", url: `https://s${i}.example.com/x` })) } });
const ROME = { qid: "Q2277", title: "Roman Empire", name: "Roman Empire", type: "place", desc: "bridge of ancient Rome", hosts: ["s1.example.com"], facts: [{ k: "Population", v: "56,800,000" }, { k: "Area", v: "5,000,000 km²" }], site: "" };
// a fake PC: ct-vision (park + the current chat model), llama.cpp and setup.sh's loop
const pc = (dir, { onAsk = () => {}, loop = true } = {}) => {
  const enc = new TextEncoder(), o = { asks: [], now: [], parks: [], seen: [], up: false };
  o.vis = Bun.serve({ port: 0, async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === "/health") return Response.json({ ok: true, chat: "Qwen/Qwen3-1.7B", chat_state: "ready" });
    const b = await req.json();
    if (p === "/chat/park") { o.parks.push(b.on ? 1 : 0); return Response.json({ ok: true, chat_state: b.on ? "parked" : "loading" }); }
    o.now.push(b.messages);
    return new Response(`${JSON.stringify({ d: BAD })}\n${JSON.stringify({ end: 1, model: "Qwen/Qwen3-1.7B", gen: 500, toks: 30, first: 40 })}\n`);
  } });
  o.ll = Bun.serve({ port: 0, async fetch(req) {
    if (new URL(req.url).pathname === "/health") return o.up ? Response.json({}) : new Response("no", { status: 503 });
    o.asks.push((await req.json()).messages); onAsk(o);
    await new Promise((r) => setTimeout(r, 2));
    return new Response(new ReadableStream({ start(c) { for (const x of [{ choices: [{ delta: { content: ANS } }] }, { choices: [{ delta: {} }], timings: { predicted_n: 30, predicted_per_second: 80 } }]) c.enqueue(enc.encode(`data: ${JSON.stringify(x)}\n\n`)); c.close(); } }));
  } });
  const f = (k) => `${dir}/llm-probe-134.${k}`, rd = (k) => { try { return fs.readFileSync(f(k), "utf8").trim(); } catch { return ""; } };
  if (loop) o.iv = setInterval(() => {
    fs.writeFileSync(f("beat"), "0\n");
    for (const m of ["inkling2mini", "qwen4-35b-a3b"]) fs.writeFileSync(f(`ready.${m}`), `${m}/x.gguf\n`);
    const [id, m] = rd("go").split(" ");
    if (id && !rd("up").startsWith(id) && rd("end") !== id) { o.seen.push(m); o.up = true; fs.writeFileSync(f("up"), `${id} ok img\n`); }
    if (id && rd("end") === id && o.up) { fs.writeFileSync(f("mem"), `${id} 15000 9000\n`); o.up = false; }
  }, 5);
  S._setVis(`http://localhost:${o.vis.port}`);
  S._l134Set({ url: `http://localhost:${o.ll.port}`, idle: 0, poll: 20 }); S._probeSet({ idle: 0 }); S._smSet({ search: SRCH, gap: 0 });
  for (const q of [...S.SM_Q, "airpods pro", "sony wf-1000xm5", "lcd", "oled"]) S.kpSeed(q, q === "roman empire" ? ROME : null); // no network
  o.stop = () => { clearInterval(o.iv); o.vis.stop(true); o.ll.stop(true); };
  return o;
};
const rec20 = (dir) => fs.writeFileSync(`${dir}/llm-probe-1.json`, JSON.stringify({ rec: Array.from({ length: 20 }, (_, i) => ({ q: `golden gate bridge ${i}`, rs, size: "short" })), st: "failed", runs: 3 }));
const LL = Array.from({ length: 20 }, () => ({ g: 1000, t: 40, f: 90, dec: 50, s: 2, d: 0, w: 14 }));

test("samples: a measured model (its runs used up by the old count) is loaded for the samples alone; both ways, current model too; the posts read back in python", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/l154-`);
  rec20(dir);
  fs.writeFileSync(`${dir}/llm-probe-134.json`, JSON.stringify({ rows: { inkling2mini: { m: "inkling2mini", st: "done", err: "", ll: LL, vram: 14000, ram: 1 }, "qwen4-35b-a3b": { m: "qwen4-35b-a3b", st: "failed", err: "stopped by a search", ll: LL.slice(0, 5) } }, st: "failed", runs: { inkling2mini: 3, "qwen4-35b-a3b": 3 } }));
  fs.writeFileSync(`${dir}/llm-probe-134.done`, "x\n");
  S._setDegoog({}, dir);
  const o = pc(dir);
  await S.l134Run();
  o.stop();
  const p = S.probeStatus();
  expect(p.m154).toMatchObject({ st: "done", q: "16/16", now: "Qwen/Qwen3-1.7B", rows: { now: "32/32", inkling2mini: "32/32", "qwen4-35b-a3b": "32/32" } });
  expect(o.asks.length).toBe(32 + 15 + 32); // inkling's 20 prompts and qwen's first 5 are not asked again
  expect(o.now.length).toBe(32);
  expect(p.m154.card).toBe(1);
  const rome = o.asks.filter((m) => m[1].content.startsWith("Search: roman empire\n")).map((m) => m[1].content.includes("- Population: 56,800,000"));
  expect(rome).toEqual([false, true, false, true]); // a = today's prompt without the card, b with it
  expect(o.seen).toEqual(["inkling2mini", "qwen4-35b-a3b"]);
  expect(p.m134.rows.map((r) => [r.st, r.n])).toEqual([["done", 20], ["done", 20]]);
  expect(fs.existsSync(`${dir}/llm-probe-134.alldone2`)).toBe(true);
  // posted once per finished set, not again before 11 h
  const got = [], now = Date.now(), send = async (x) => { got.push(x); };
  expect(await S.smPost(now, send, () => true)).toBe(got.length);
  expect(got.length).toBeGreaterThan(0);
  expect(got.every((x) => x.length < 3700)).toBe(true);
  expect(await S.smPost(now + 3600e3, send, () => true)).toBe(0);
  expect(await S.smPost(now + 11.1 * 3600e3, send, () => true)).toBeGreaterThan(0);
  expect(await S.smPost(now + 9 * 86400e3, send, () => true)).toBe(0);
  fs.writeFileSync(`${dir}/posts.json`, JSON.stringify(got.map((x) => [1, JSON.parse(x)])));
  const r = spawnSync("python3", ["-c", `import sys,json; sys.path.insert(0, ${JSON.stringify(`${import.meta.dir}/..`)}); import samples as M; print(M.show(M.sets(json.load(open(${JSON.stringify(`${dir}/posts.json`)}))), "mercury"))`], { encoding: "utf8" });
  expect(r.stderr).toBe("");
  expect(r.stdout).toContain("## mercury");
  expect(r.stdout).toContain("- inkling2mini b (first");
  expect(r.stdout).toContain("dropped: It was designed by Leon Moisseiff. [w:Leon]");
}, 30000);

test("a run Alex's search ends is not one of the 3: the next one goes on where it stopped; a restart mid-run neither", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/l154b-`);
  rec20(dir);
  // the process died in a run: its go has no end, setup.sh would wait on it for an hour
  fs.writeFileSync(`${dir}/llm-probe-134.json`, JSON.stringify({ cv: 2, rows: { inkling2mini: { m: "inkling2mini", st: "ll", run: "1-5", err: "", ll: LL.slice(0, 7) } }, st: "inkling2mini", runs: { inkling2mini: 1 } }));
  fs.writeFileSync(`${dir}/llm-probe-134.go`, "1-5 inkling2mini\n");
  S._setDegoog({}, dir);
  let hits = 0;
  const o = pc(dir, { onAsk: (x) => { if (x.asks.length % 9 === 0 && hits < 5) { hits++; S.searchSeen(); } } });
  S.probeStatus();
  expect(fs.readFileSync(`${dir}/llm-probe-134.end`, "utf8").trim()).toBe("1-5");
  await S.l134Run();
  o.stop();
  expect(hits).toBe(5); // five searches, each ended a run
  expect(o.parks.filter((x) => x).length).toBeGreaterThan(5);
  const j = JSON.parse(fs.readFileSync(`${dir}/llm-probe-134.json`, "utf8"));
  expect(j.runs).toEqual({ inkling2mini: 1 });
  expect(j.rows.inkling2mini).toMatchObject({ st: "done", cut: 1, run: "" });
  expect(o.asks.length).toBe(13 + 32 + 20 + 32);
  expect(S.probeStatus().m154.st).toBe("done");
}, 30000);

test("smCard: the page's card rules on data: agreed kind = its facts; other meaning, unnamed thing or no facts = none; vs = both", () => {
  const kili = { qid: "Q7296", title: "Mount Kilimanjaro", name: "Mount Kilimanjaro", type: "structure", desc: "highest mountain in Africa", facts: [{ k: "Height", v: "5,895 m" }, { k: "Location", v: "Tanzania" }], site: "" };
  const at = (t) => [1, 2, 3, 4, 5].map((i) => ({ title: `${t} ${i}`, snippet: `${t} is the highest mountain in Africa`, url: i === 1 ? `https://en.wikipedia.org/wiki/${t.replace(/ /g, "_")}` : `https://s${i}.example.com/` }));
  const c = S.smCard("mount kilimanjaro", at("Mount Kilimanjaro"), kili, null, null);
  expect(c).toMatchObject({ from: "kp", name: "Mount Kilimanjaro", facts: [["Location", "Tanzania"], ["Height", "5,895 m"]] });
  expect(S.smCard("mount kilimanjaro", at("Safari lodge"), kili, null, null)).toBe(null);
  const prod = { v: { name: "Sony WH-1000XM5", brand: "Sony", url: "https://sony.com/x", price: { lo: 399, hi: 399, cur: "USD" }, rating: { v: 4.6, n: 120 } } };
  expect(S.smCard("sony wh-1000xm5", at("Sony WH-1000XM5"), null, prod, null)).toMatchObject({ from: "product", facts: [["Price", "$399"], ["Rating", "4.6 ★ (120)"]] });
  expect(S.smCard("swimming goggles", at("Sony WH-1000XM5"), null, prod, null)).toBe(null);
});

// ----- task 162: the reading test (21c-reads.js) -----
test("reading test set: ~200 public searches, 80+ right as typed, no doubles, known kinds, every key passes its own check", () => {
  expect(S.RD_SET.length).toBeGreaterThanOrEqual(190);
  expect(S.RD_SET.filter((r) => r.ok).length).toBeGreaterThanOrEqual(80);
  expect(new Set(S.RD_SET.map((r) => r.q)).size).toBe(S.RD_SET.length);
  for (const r of S.RD_SET) {
    expect([r.q, r.kind.every((k) => S.RD_KINDS.includes(k)), r.mean.every((w) => w && w === w.toLowerCase())]).toEqual([r.q, true, true]);
    for (const x of r.right) expect([r.q, S.rdScore(r, `${x} | ${r.kind[0]} | ${r.mean[0]}`)]).toMatchObject([r.q, { s: true, broke: false, k: true, m: true }]);
    if (!r.ok) expect([r.q, S.rdScore(r, "same | topic | x").s]).toEqual([r.q, false]); // "same" is wrong for a mistyped one
    expect(S.RD_SYS).not.toContain(`Typed: ${r.q}\n`);
  }
});

test("rdScore: a changed right search is BROKE; case, accents and punctuation are not a change; no line in the shape = bad, not broke", () => {
  const r = (q) => S.RD_SET.find((x) => x.q === q);
  expect(S.rdScore(r("lyft promo code"), "lift promo code | buy | a ride discount")).toMatchObject({ s: false, broke: true, k: true, m: true });
  expect(S.rdScore(r("chick fil a"), "**Chick-fil-A** | site | the chicken restaurant")).toMatchObject({ s: true, broke: false });
  expect(S.rdScore(r("asai bowl"), "SEARCH: a\u00e7a\u00ed bowl | How-to | an acai bowl")).toMatchObject({ s: true, k: true });
  expect(S.rdScore(r("mercury"), "It means the planet.")).toMatchObject({ bad: true, s: false, broke: false });
});

test("reading test: measured models are loaded for it alone; a search mid-way keeps what is read; paused answers timed; score, feed and samples.py --reads", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/l162-`), f = `${dir}/llm-probe-134`;
  rec20(dir);
  const done = (m) => ({ m, st: "done", err: "", ll: LL, vram: 1, ram: 1 });
  fs.writeFileSync(`${f}.json`, JSON.stringify({ cv: 2, rows: { inkling2mini: done("inkling2mini"), "qwen4-35b-a3b": done("qwen4-35b-a3b") }, st: "done", runs: {} }));
  // the samples are all in, as v391 leaves them (its alldone must not stop this one)
  const e = { t: "x", f: 1, g: 1, n: 1, d: [] }, all = Object.fromEntries(S.SM_Q.map((q) => [q, { a: e, b: e }]));
  fs.writeFileSync(`${f}.samples.json`, JSON.stringify({ v: 1, sets: Object.fromEntries(S.SM_Q.map((q) => [q, { rs, size: "short", card: null }])), out: { now: all, inkling2mini: all, "qwen4-35b-a3b": all }, name: "x" }));
  fs.writeFileSync(`${f}.alldone`, "x\n");
  S._setDegoog({}, dir);
  const o = pc(dir), enc = new TextEncoder(), got = [], pick = ["lyft promo code", "how 2 boil eggs", "mercury"].map((q) => S.RD_SET.find((r) => r.q === q));
  let hit = 0, cut = 0;
  // llama.cpp with one slot: a box answer streams slowly until it is cancelled, a reading is one line
  const ll = Bun.serve({ port: 0, async fetch(req) {
    if (new URL(req.url).pathname === "/health") return o.up ? Response.json({}) : new Response("no", { status: 503 });
    const m = (await req.json()).messages, q = m[1].content.replace(/^Typed: /, "");
    const send = (c, x) => c.enqueue(enc.encode(`data: ${JSON.stringify(x)}\n\n`));
    if (!m[0].content.startsWith("You read what")) {
      let stop = false;
      return new Response(new ReadableStream({ async start(c) { try { for (let i = 0; i < 400 && !stop; i++) { send(c, { choices: [{ delta: { content: "word word " } }] }); await new Promise((r) => setTimeout(r, 5)); } if (!stop) c.close(); } catch {} }, cancel() { stop = true; cut++; } }));
    }
    got.push(q);
    if (q === "how 2 boil eggs" && !hit++) S.searchSeen(); // Alex searches: this run ends after this reading
    const a = { "lyft promo code": "lift promo code | buy | a ride discount", "how 2 boil eggs": "how to boil eggs | howto | boiling eggs", mercury: "same | topic | the planet or the element" }[q];
    await new Promise((r) => setTimeout(r, 3));
    return new Response(new ReadableStream({ start(c) { send(c, { choices: [{ delta: { content: a } }] }); send(c, { choices: [{ delta: {} }], timings: { predicted_n: 12, predicted_per_second: 80 } }); c.close(); } }));
  } });
  S._l134Set({ url: `http://localhost:${ll.port}` });
  S._rdSet(pick);
  try {
    expect(S.probeStatus().m162.st).toBe("wait inkling2mini");
    await S.l134Run();
    const p = S.probeStatus(), row = p.m162.rows[0];
    expect(o.seen).toEqual(["inkling2mini", "inkling2mini", "qwen4-35b-a3b"]); // the stopped run went on, nothing read twice
    expect(got).toEqual([...pick.map((r) => r.q), "lyft promo code", ...pick.map((r) => r.q), "lyft promo code"]); // + the paused one
    expect(p.m162).toMatchObject({ st: "done", n: 3, right: 2 });
    expect(row).toMatchObject({ n: "3/3", meant: "2/3", search: "2/3", broke: "1/2", fixed: "1/1", kind: "3/3", shape: "3/3", tok: [12, 12], fn: 1 });
    expect(row.front[0]).toBeGreaterThan(0); expect(row.back[0]).toBeGreaterThan(row.front[0]);
    expect(row.err).toBeUndefined(); expect(cut).toBe(4);
    expect(o.now.length).toBe(0); // no old measurement again
    expect(JSON.stringify(p.m162).length).toBeLessThan(1700);
    expect(S.progStatus().m162).toBeUndefined();
    expect(fs.existsSync(`${f}.alldone2`)).toBe(true);
    // a restart: everything is there, nothing is asked again
    const n = got.length, d2 = fs.mkdtempSync(`${os.tmpdir()}/l162b-`);
    S._setDegoog({}, d2); S.probeStatus(); expect(S.rdLeft("inkling2mini")).toBe(4);
    S._setDegoog({}, dir); await S.l134Run();
    expect(got.length).toBe(n); expect(S.probeStatus().m162.st).toBe("done");
    const posts = [];
    expect(await S.smPost(Date.now() + 12 * 3600e3, async (x) => { posts.push(x); }, () => true)).toBeGreaterThan(0);
    fs.writeFileSync(`${dir}/posts.json`, JSON.stringify(posts.map((x) => [1, JSON.parse(x)])));
    const r = spawnSync("python3", ["-c", `import sys,json; sys.path.insert(0, ${JSON.stringify(`${import.meta.dir}/..`)}); import samples as M; print(M.reads(M.sets(json.load(open(${JSON.stringify(`${dir}/posts.json`)})))))`], { encoding: "utf8" });
    expect(r.stderr).toBe("");
    expect(r.stdout).toContain("## inkling2mini: right searches broken 1/2, wrong ones fixed 1/1, meant right 2/3");
    expect(r.stdout).toContain("- [BROKE] lyft promo code -> key: same (buy/site); said: lift promo code | buy | a ride discount");
  } finally { o.stop(); ll.stop(true); S._rdSet([]); }
}, 30000);

test("m95 is retired: its half-done run (20/40) no longer holds the bigger models back, its prompts and 4B row stay; prog says what each waits for", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/l162c-`), f = `${dir}/llm-probe-134`;
  fs.writeFileSync(`${dir}/llm-probe-1.json`, JSON.stringify({ rec: Array.from({ length: 20 }, (_, i) => ({ q: `golden gate bridge ${i}`, rs, size: "short" })), hf: LL, ll: [], st: "wait idle", runs: 0 }));
  S._setDegoog({}, dir);
  expect(S.probeStatus().m95).toBeUndefined();
  expect(S.probeStatus().m134.ref.hf).toMatchObject({ n: 20, tps: [40, 40] });
  const say = () => S.progStatus().say, at = (k, v) => fs.writeFileSync(`${f}.${k}`, `${v}\n`);
  expect(S.progStatus().m95).toBeUndefined();
  expect(say().inkling2mini).toBe("waiting for its download to start");
  at("dl.inkling2mini", "4100000000 13300000000"); expect(say().inkling2mini).toBe("downloading 4.1 of 13.3 GB");
  at("dl.inkling2mini", "4100000000 0"); expect(say().inkling2mini).toBe("downloading 4.1 GB, total not known");
  at("ready.inkling2mini", "a.gguf"); expect(say().inkling2mini).toBe("waiting for qwen4-35b-a3b: waiting for its download to start");
  at("err.qwen4-35b-a3b", "no GGUF found/downloaded: x"); expect(say()["qwen4-35b-a3b"]).toBe("failed: no GGUF found/downloaded: x");
  expect(say().inkling2mini).toContain("starts at the next wake");
  fs.rmSync(`${f}.err.qwen4-35b-a3b`);
  let mid = null;
  const o = pc(dir, { onAsk: (x) => { if (x.asks.length === 3) mid = say(); } });
  await S.l134Kick();
  o.stop();
  expect(mid).toEqual({ inkling2mini: "running", "qwen4-35b-a3b": "after inkling2mini" });
  expect(o.seen).toEqual(["inkling2mini", "qwen4-35b-a3b"]);
  expect(S.probeStatus().m134.rows.map((r) => r.n)).toEqual([20, 20]);
  expect(say()).toBeUndefined(); // all done: nothing to say
}, 30000);

// last: its run waits for ever and would go on in the next test's folder
test("l134Run: no fresh beat from setup.sh's loop = waits (st wait setup) without parking the chat model (task 101)", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/l134b-`);
  S._setDegoog({}, dir);
  S._smSet({ search: async () => ({ status: 503 }), gap: 0 }); S._probeSet({ idle: 0 });
  const parks = [];
  const vis = Bun.serve({ port: 0, async fetch(req) {
    const p = new URL(req.url).pathname;
    if (p === "/health") return Response.json({ ok: true, chat: "Qwen/Qwen3-4B-Instruct-2507" });
    const b = await req.json();
    if (p === "/chat/park") parks.push(b.on ? 1 : 0);
    return Response.json({ ok: true, chat_state: "parked" });
  } });
  S._setVis(`http://localhost:${vis.port}`);
  S._l134Set({ idle: 0, poll: 20 });
 
  for (let i = 0; i < 20; i++) S.llpRec({ q: `golden gate bridge ${i}`, rs, size: "short", f: "" });
  const base = `${dir}/llm-probe-134`;
  for (const m of ["inkling2mini", "qwen4-35b-a3b"]) fs.writeFileSync(`${base}.ready.${m}`, `${m}/x.gguf\n`);
  fs.writeFileSync(`${base}.beat`, "0\n");
  fs.utimesSync(`${base}.beat`, new Date(Date.now() - 600000), new Date(Date.now() - 600000)); // 10 min old: loop gone
  S.l134Kick();
  await new Promise((r) => setTimeout(r, 300));
  vis.stop(true);
  expect(S.probeStatus().m134.rows[0].st).toBe("wait setup");
  expect(S.progStatus().say.inkling2mini).toContain("setup.sh) is not running");
  expect(parks).toEqual([]);
  expect(fs.existsSync(`${base}.go`)).toBe(false);
});
