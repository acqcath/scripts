// ----- server/20-llmp.js: task 95's llama.cpp probe (GATE.md v335) -----
// ===== llama.cpp vs HF on the same box prompts, measured on the PC (v335, task 95; GATE v335) =====
// Why: the AI answer writes ~18 words/s (v331 feed ai.aiw wps p50 18; ~30 tokens/s on HF transformers fp16 with prompt
// lookup). Route kept as task 95: a llama.cpp server (ct-llm) behind ct-vision's /chat. Before building it, this probe
// measures it once on the PC, on 20 real box prompts: kill = llama.cpp under 1.5x HF's tokens/s, or its answers fail
// the sentence check (aiwWhy) more often than HF's on the same prompts.
// 1. llpRec: the first 20 real box answers (not follow-ups, distinct searches) after install keep their prompt
//    ({q, results, size}: what aiwMsgs builds the messages from) in llm-probe-<v>.json in the plugin folder.
// 2. HF pass: each prompt through ct-vision's /chat, streamed at pri 2 (behind every real ask), only while degoog is idle.
// 3. llama.cpp pass, in the setup a real ct-llm would have (the chat model out of the GPU, llama.cpp in): after 10 min
//    without a search, /chat/park unloads ct-vision's chat model; setup.sh (files/vision, in the background since the
//    install) starts llama.cpp's CUDA server image on the GGUF of the same model (Q8_0, downloaded before) as
//    ct-llm-probe; the 20 prompts go to its OpenAI-style /v1/chat/completions (greedy, streamed); then it is removed and
//    the chat model loaded again (ct-vision also does that by itself after 20 min). A search meanwhile stops the pass
//    (its answer sees "chat parked" for ~30 s: retried, then ai-summary); it runs again at the next idle, 3 tries.
// Files (P = llm-probe-<v>): want (GGUF candidates "repo file", from here) -> ready | err (setup.sh) -> go (run id,
// here, chat parked) -> up ("id ok <image>" | "id fail ...", setup.sh) -> end (run id, here) -> done (here).
// Feed: probe.m95 = {v, st, rec, hf, ll, x, kill}: per side n, tps [p50, p90] (tokens / model ms), first [p50, p90] (ms
// to the first words), wps p50, s/d (sentences / dropped by the check); ll.dec = llama.cpp's own decode tokens/s.
const LLP_V = 1, LLP_N = 20;
let LLP_URL = process.env.CT_LLM_PROBE_URL || "http://ct-llm-probe:8080", LLP_IDLE = 10 * 60000, LLP_POLL = 30000;
export const _llpSet = (o) => { ({ url: LLP_URL = LLP_URL, idle: LLP_IDLE = LLP_IDLE, poll: LLP_POLL = LLP_POLL } = o || {}); }; // tests
// the GGUF of each chat model ct-vision may run (load_chat: 4B when the GPU has room, else 1.7B), first found wins
export const LLP_GGUF = {
  "Qwen/Qwen3-4B-Instruct-2507": ["unsloth/Qwen3-4B-Instruct-2507-GGUF Qwen3-4B-Instruct-2507-Q8_0.gguf", "lmstudio-community/Qwen3-4B-Instruct-2507-GGUF Qwen3-4B-Instruct-2507-Q8_0.gguf"],
  "Qwen/Qwen3-1.7B": ["unsloth/Qwen3-1.7B-GGUF Qwen3-1.7B-Q8_0.gguf", "Qwen/Qwen3-1.7B-GGUF Qwen3-1.7B-Q8_0.gguf"],
};
const LLP = { rec: [], hf: [], ll: [], st: "", err: "", runs: 0, model: "", gpu: "", vram: 0, img: "" };
let LLP_LOADED = "";
const llpBase = () => `${DIR}/llm-probe-${LLP_V}`;
const llpRead = (k) => { try { return fs.readFileSync(`${llpBase()}.${k}`, "utf8").trim(); } catch { return ""; } };
const llpWrite = (k, v) => { try { fs.writeFileSync(`${llpBase()}.${k}`, `${v}\n`); } catch {} };
const llpLoad = () => {
  if (LLP_LOADED === DIR) return;
  LLP_LOADED = DIR;
  Object.assign(LLP, { rec: [], hf: [], ll: [], st: "", err: "", runs: 0, model: "", gpu: "", vram: 0, img: "" });
  try { const j = JSON.parse(fs.readFileSync(`${llpBase()}.json`, "utf8")); for (const k of Object.keys(LLP)) if (k in j && typeof j[k] === typeof LLP[k]) LLP[k] = j[k]; } catch {}
};
const llpSave = () => { try { fs.writeFileSync(`${llpBase()}.json.tmp`, JSON.stringify(LLP)); fs.renameSync(`${llpBase()}.json.tmp`, `${llpBase()}.json`); } catch {} };
// 1. a finished real box answer -> its prompt kept (until 20)
export const llpRec = (job) => {
  llpLoad();
  if (LLP.rec.length >= LLP_N || !job || job.f || !job.q || !(job.rs && job.rs.length)) return;
  const k = String(job.q).toLowerCase();
  if (LLP.rec.some((r) => r.q.toLowerCase() === k)) return;
  LLP.rec.push({ q: job.q, rs: job.rs.map((r) => ({ t: r.t, s: r.s, u: r.u })), size: job.size });
  llpSave();
  if (LLP.rec.length >= LLP_N) llpKick();
};
const llpJob = (r) => ({ q: r.q, rs: r.rs, size: r.size, f: "", h: [], base: "" });
// sentences of an answer and how many the box's check would drop (the same aiwFeed the box uses)
export const llpCheck = (r, text) => {
  const job = { raw: String(text || ""), pos: 0, shown: "", kept: 0, drop: 0, hay: aiwHay(r.q, r.rs), mine: false, t0: Date.now(), first: 0 };
  aiwFeed(job, true);
  return { s: job.kept + job.drop, d: job.drop, w: job.shown.split(/\s+/).filter(Boolean).length };
};
// 2. one prompt on ct-vision (HF): g = model ms, t = tokens, f = ms to the first words
const llpHf = async (r) => {
  const { msgs, n } = aiwMsgs(llpJob(r));
  let a = "";
  const x = await visChatStream(msgs, n, (d) => { a += d; }, { pri: 2, firstMs: 180000, ms: 30000 });
  if (!x.ok) return { why: x.why };
  const m = x.meta || {};
  return { g: m.gen, t: m.toks, f: m.first, ...llpCheck(r, a) };
};
// 3. one prompt on the llama.cpp server: g = request to last token (prompt + writing, like HF's gen), t = tokens,
// f = ms to the first words, dec = its own decode tokens/s, a = the text, rc = characters it spent thinking (task 154)
// o (task 162): signal = cancel it, on = called with the text so far
export const llpAsk = async (url, msgs, n, o = {}) => {
  const t0 = Date.now();
  let first = 0, a = "", tm = null, chunks = 0, rc = 0, buf = "";
  const res = await fetch(`${url}/v1/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: msgs, max_tokens: n, temperature: 0, stream: true, chat_template_kwargs: { enable_thinking: false } }), signal: o.signal ? AbortSignal.any([o.signal, AbortSignal.timeout(180000)]) : AbortSignal.timeout(180000) });
  if (!res.ok || !res.body) return { why: `http ${res.status}` };
  const rd = res.body.getReader(), dec = new TextDecoder();
  for (;;) {
    const { value, done } = await rd.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    for (let i; (i = buf.indexOf("\n")) >= 0;) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const d = line.slice(5).trim();
      if (d === "[DONE]") continue;
      let j = null; try { j = JSON.parse(d); } catch { continue; }
      const dl = (j && j.choices && j.choices[0] && j.choices[0].delta) || {}, c = dl.content;
      if (dl.reasoning_content) rc += dl.reasoning_content.length;
      if (c) { if (!first) first = Date.now() - t0; a += c; chunks++; if (o.on) o.on(a); }
      if (j && j.timings) tm = j.timings;
    }
  }
  const g = Date.now() - t0;
  return { g, t: (tm && tm.predicted_n) || chunks, f: first, dec: tm && tm.predicted_per_second ? Math.round(tm.predicted_per_second) : null, a, rc };
};
export const llpLl = async (r, url = LLP_URL) => {
  const { msgs, n } = aiwMsgs(llpJob(r)), { a, rc, ...x } = await llpAsk(url, msgs, n);
  return x.why ? x : { ...x, ...llpCheck(r, a) };
};
const llpSleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });
const llpIdle = (ms) => !SEO_BUSY && Date.now() - LAST_SEARCH >= ms;
const llpWaitIdle = async (ms) => { while (!llpIdle(ms)) await llpSleep(LLP_POLL); };
const llpHealth = async (u, ms = 3000) => { try { const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); return r.ok ? await r.json().catch(() => ({})) : null; } catch { return null; } };
export const llpRun = async () => {
  llpLoad();
  if (LLP.st === "done") return;
  if (LLP.rec.length < LLP_N) { LLP.st = `rec ${LLP.rec.length}/${LLP_N}`; return; }
  const h = await llpHealth(`${VIS}/health`);
  if (!h || !h.chat) { LLP.st = "wait chat model"; return; }
  LLP.model = String(h.chat); LLP.gpu = String(h.gpu || "");
  const want = LLP_GGUF[LLP.model];
  if (!want) { LLP.st = "no gguf"; LLP.err = `no GGUF known for ${LLP.model}`; llpSave(); return; }
  if (!llpRead("want")) llpWrite("want", want.join("\n"));
  // HF pass (resumes where it stopped; a prompt stopped for a real answer is asked again)
  LLP.st = "hf";
  for (let pre = 0; LLP.hf.length < LLP_N;) {
    await llpWaitIdle(PROBE_IDLE);
    const x = await llpHf(LLP.rec[LLP.hf.length]);
    if (x.why) { LLP.err = `hf ${x.why}`; llpSave(); if (x.why === "Preempted" && pre++ < 20) continue; return; }
    LLP.hf.push(x); LLP.err = ""; llpSave();
  }
  // the GGUF downloaded by setup.sh (at most 2 h)
  LLP.st = "wait gguf";
  for (let k = 0; !llpRead("ready"); k++) {
    const e = llpRead("err");
    if (e) { LLP.st = "setup err"; LLP.err = e.slice(0, 200); llpSave(); return; }
    if (k * LLP_POLL > 2 * 3600000) { LLP.err = "no GGUF from setup.sh in 2 h"; llpSave(); return; }
    await llpSleep(LLP_POLL);
  }
  while (LLP.ll.length < LLP_N && LLP.runs < 3) {
    LLP.st = "wait idle";
    await llpWaitIdle(LLP_IDLE);
    const ls = LAST_SEARCH, id = `${LLP_V}-${Date.now()}`;
    LLP.runs++; LLP.ll = []; LLP.st = "parking"; llpSave();
    const pk = await vis("/chat/park", { on: 1 }, 180000);
    if (!pk || pk.chat_state !== "parked") { LLP.err = "park failed"; llpSave(); await vis("/chat/park", { on: 0 }, 10000); return; }
    LLP.vram = Number(pk.vram) || 0;
    llpWrite("go", id);
    try {
      LLP.st = "wait llama";
      let up = "";
      for (let k = 0; k * 2000 < 15 * 60000; k++) { up = llpRead("up"); if (up.startsWith(`${id} `)) break; up = ""; await llpSleep(Math.min(2000, LLP_POLL)); } // (tests: poll 20 ms)
      if (!up.startsWith(`${id} ok`)) { LLP.err = (up ? up.slice(id.length + 1) : "llama.cpp did not start in 15 min").slice(0, 300); LLP.runs = 3; break; }
      LLP.st = "ll"; LLP.img = up.split(" ")[2] || "";
      for (const r of LLP.rec) {
        if (LAST_SEARCH !== ls) { LLP.err = "stopped by a search"; break; }
        const x = await llpLl(r).catch((e) => ({ why: String((e && e.name) || e).slice(0, 40) }));
        if (x.why) { LLP.err = `ll ${x.why}`; break; }
        LLP.ll.push(x);
      }
    } finally {
      llpWrite("end", id);
      for (let k = 0; k < 60 && (await llpHealth(`${LLP_URL}/health`, 1500)); k++) await llpSleep(Math.min(2000, LLP_POLL)); // llama.cpp gone
      await vis("/chat/park", { on: 0 }, 10000);
      llpSave();
    }
  }
  if (LLP.ll.length >= LLP_N) { LLP.st = "done"; LLP.err = ""; llpWrite("done", new Date().toISOString()); }
  else LLP.st = "failed";
  llpSave();
};
let LLP_RUN = null; // task 135: 21-llm134.js reads it
export const llpKick = () => {
  if (LLP_RUN) return LLP_RUN;
  LLP_RUN = llpRun().catch((e) => { LLP.err = String((e && e.message) || e).slice(0, 80); }).finally(() => { LLP_RUN = null; });
  return LLP_RUN;
};
const llpSum = (xs, ll) => {
  const ok = xs.filter((x) => x && x.g > 0 && x.t > 0);
  const tps = ok.map((x) => (x.t * 1000) / x.g), wps = ok.map((x) => (x.w * 1000) / x.g), f = ok.map((x) => x.f).filter((v) => v > 0);
  const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
  const o = { n: ok.length, tps: [r1(quantile(tps, 0.5)), r1(quantile(tps, 0.9))], first: [quantile(f, 0.5), quantile(f, 0.9)], wps: r1(quantile(wps, 0.5)), s: ok.reduce((a, x) => a + x.s, 0), d: ok.reduce((a, x) => a + x.d, 0) };
  if (ll) o.dec = quantile(ok.map((x) => x.dec).filter((v) => v > 0), 0.5);
  return o;
};
// the kill signal, as GATE v335 wrote it: llama.cpp < 1.5x HF tokens/s, or a larger share of dropped sentences
export const llpVerdict = (hf, ll) => {
  if (!hf.n || !ll.n || !hf.tps[0]) return null;
  const x = Math.round((ll.tps[0] / hf.tps[0]) * 100) / 100;
  const dh = hf.s ? hf.d / hf.s : 0, dl = ll.s ? ll.d / ll.s : 0;
  return { x, kill: x < 1.5 || dl > dh };
};
export const llpStatus = () => {
  llpLoad();
  const hf = llpSum(LLP.hf, false), ll = llpSum(LLP.ll, true), v = llpVerdict(hf, ll);
  return { v: LLP_V, st: LLP.st || `rec ${LLP.rec.length}/${LLP_N}`, rec: LLP.rec.length, ...(LLP.err ? { err: LLP.err } : {}), ...(LLP.model ? { model: LLP.model } : {}), ...(LLP.gpu ? { gpu: LLP.gpu } : {}), ...(LLP.vram ? { vram: LLP.vram } : {}), ...(LLP.img ? { img: LLP.img } : {}), runs: LLP.runs, hf, ll, ...(v || {}) };
};
