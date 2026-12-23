// ----- server/20-llmp.js: what the model probes share (21b-samples.js, 21c-reads.js) -----
// Task 95's probe (the 4B on llama.cpp vs HF, GATE.md v335) lived here and was retired in v393 (task 162): Alex dropped the
// small model. Its file llm-probe-1.json stays: rec = 20 real box prompts ({q, results, size}: what aiwMsgs builds the
// messages from), hf = the 4B's own measured row on them.
const LLP_V = 1, LLP_N = 20, LLP_POLL = 30000;
// the local candidate models (none since task 185: `run:` tasks test them); samples and reads rows are kept per name
export const LLP_MODELS = [];
const llpOver = () => true;
const LLP = { rec: [], hf: [] };
let LLP_LOADED = "";
const llpBase = () => `${DIR}/llm-probe-${LLP_V}`;
const llpLoad = () => {
  if (LLP_LOADED === DIR) return;
  LLP_LOADED = DIR;
  Object.assign(LLP, { rec: [], hf: [] });
  try { const j = JSON.parse(fs.readFileSync(`${llpBase()}.json`, "utf8")); for (const k of Object.keys(LLP)) if (k in j && typeof j[k] === typeof LLP[k]) LLP[k] = j[k]; } catch {}
};
const llpSave = () => { try { fs.writeFileSync(`${llpBase()}.json.tmp`, JSON.stringify(LLP)); fs.renameSync(`${llpBase()}.json.tmp`, `${llpBase()}.json`); } catch {} };
// a finished real box answer -> its prompt kept (until 20)
export const llpRec = (job) => {
  llpLoad();
  if (LLP.rec.length >= LLP_N || !job || job.f || !job.q || !(job.rs && job.rs.length)) return;
  const k = String(job.q).toLowerCase();
  if (LLP.rec.some((r) => r.q.toLowerCase() === k)) return;
  LLP.rec.push({ q: job.q, rs: job.rs.map((r) => ({ t: r.t, s: r.s, u: r.u })), size: job.size });
  llpSave();
};
const llpJob = (r) => ({ q: r.q, rs: r.rs, size: r.size, f: "", h: [], base: "" });
// sentences of an answer and how many the box's check would drop (the same aiwFeed the box uses)
export const llpCheck = (r, text) => {
  const job = { raw: String(text || ""), pos: 0, shown: "", kept: 0, drop: 0, hay: aiwHay(r.q, r.rs), mine: false, t0: Date.now(), first: 0 };
  aiwFeed(job, true);
  return { s: job.kept + job.drop, d: job.drop, w: job.shown.split(/\s+/).filter(Boolean).length };
};
// one prompt on the llama.cpp server: g = request to last token (prompt + writing, like HF's gen), t = tokens,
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
export const llpLl = async (r, url) => {
  const { msgs, n } = aiwMsgs(llpJob(r)), { a, rc, ...x } = await llpAsk(url, msgs, n);
  return x.why ? x : { ...x, ...llpCheck(r, a) };
};
const llpSleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });
const llpIdle = (ms) => !SEO_BUSY && Date.now() - LAST_SEARCH >= ms;
const llpHealth = async (u, ms = 3000) => { try { const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); return r.ok ? await r.json().catch(() => ({})) : null; } catch { return null; } };
const llpSum = (xs, ll) => {
  const ok = xs.filter((x) => x && x.g > 0 && x.t > 0);
  const tps = ok.map((x) => (x.t * 1000) / x.g), wps = ok.map((x) => (x.w * 1000) / x.g), f = ok.map((x) => x.f).filter((v) => v > 0);
  const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
  const o = { n: ok.length, tps: [r1(quantile(tps, 0.5)), r1(quantile(tps, 0.9))], first: [quantile(f, 0.5), quantile(f, 0.9)], wps: r1(quantile(wps, 0.5)), s: ok.reduce((a, x) => a + x.s, 0), d: ok.reduce((a, x) => a + x.d, 0) };
  if (ll) o.dec = quantile(ok.map((x) => x.dec).filter((v) => v > 0), 0.5);
  return o;
};
