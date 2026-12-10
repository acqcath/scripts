// ----- server/11-aiw.js: the top box's AI answer, streamed (v282) -----
// ===== The AI answer, streamed and checked (v282, NEXT task 42; SNIPPETS.md Round 2 rule 8 + Round 4 4.5/4.6; GATE v282) =====
// Alex 2026-12-10: "3.7 seconds is ufcking atrocious"; "it shoudld feel like gemini, possibly better"; "literally do not
// cite your sources, just have sources". One answer job per search words (+ follow-up), started by the results hook the
// moment the engines answer (it replaced the glance ask there: model-filled cards were 1 in the v278 sample, and the
// glance answer queued ahead of this one on the same GPU), streamed from ct-vision at the box's priority. The page
// long-polls /aiw (degoog's command bridge can't stream) and gets the text shown so far.
// Checked before shown (D3 C, invisible): each sentence's numbers and names must be in the results (or the search); a
// sentence that fails is dropped, never shown then removed. Size (core aiSize, SNIPPETS 4.6): the page reserved it
// from the same words; the model is told the budget in words. Kept with the results at temperature 0 (task 39): a
// reload gets the same text from the cache.
// Never fails visibly (rule 8): no first words in 10 s or an error = ask again at once (greedy: the same words, so only
// the part past what is shown is used), then ai-summary's own model if set; text already shown always stays. All failed
// and nothing shown = x: 1, the page says "Couldn't write an answer yet" with Load again; the job is forgotten, so
// Load again starts a fresh one.
const AIW_HEAD = "You write the AI answer at the top of a search results page, like Google's AI Overview but better: accurate, specific and useful. Use the numbered search results below; state only what they support, and never invent a number or a name. Plain text only: no headings, no bold, no citations or source names, never mention 'the results', 'the search' or 'sources'. Never say you can't answer: give the best answer the results allow. Start with the direct answer.";
const AIW_SIZE = {
  short: { n: 90, say: "Answer in 1 or 2 short sentences, under 35 words: the answer itself first (the number with its unit, the name, the date, or yes/no), then the one detail that matters most." },
  medium: { n: 220, say: "Answer in under 90 words: one sentence that answers directly, then the most useful details (why, how, what it is used for, what to pick) as 2-3 more short sentences, or as 3-4 short lines starting with \"- \" when listing things." },
  steps: { n: 240, say: "Give the steps as numbered lines (\"1. ...\"), at most 8, each one short imperative step under 14 words. Before them at most one short sentence, only if it is needed." },
};
const AIW_FU = "Answer the follow-up question in 1-3 short sentences of plain text, from the results first (say so briefly if they don't settle it).";
export const AIW = new Map();
export const AIWS = { n: 0, fail: 0, kept: 0, drop: 0, sizes: {} }; // feed: spd.ai.aiw + aiwN
const aiwFold = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
// Numbers: every number of 2+ digits (and any decimal) in a sentence must be in the results or the search (digits only,
// "1,280 m" = "1280"); single digits pass (step counts, "2 times"). Names: a capitalized word that doesn't start the
// sentence (or a list line) must appear in the results or the search, at least as a word start ("Romans" ~ "Roman").
const AIW_COMMON = new Set("i it its the a an this that these those you your yes no in on at for to of and or but if when while after before most many some first then also however because there here they he she we".split(" "));
export const aiwCheck = (sent, hay) => {
  const s = String(sent || "").replace(/^\s*(?:\d+[.)]|[-•*])\s+/, "");
  for (const n of (s.match(/\d[\d,.]*\d|\d/g) || []).map((x) => x.replace(/[,]/g, "").replace(/\.$/, ""))) {
    if (n.length < 2 && !n.includes(".")) continue;
    if (!hay.nums.has(n) && !hay.raw.includes(n)) return false;
  }
  const words = s.split(/\s+/).slice(1);
  for (const w0 of words) {
    const w = w0.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
    if (w.length < 3 || !/^\p{Lu}/u.test(w) || AIW_COMMON.has(w.toLowerCase())) continue;
    const f = aiwFold(w), stem = f.slice(0, Math.max(3, f.length - 2));
    if (!hay.text.includes(stem)) return false;
  }
  return true;
};
const aiwHay = (q, rs, extra = "") => {
  const text = aiwFold(`${q} ${extra} ${rs.map((r) => `${r.t} ${r.s} ${r.u}`).join(" ")}`);
  const raw = text.replace(/(\d),(\d)/g, "$1$2");
  return { text, raw, nums: new Set((raw.match(/\d[\d.]*\d|\d/g) || []).map((x) => x.replace(/\.$/, ""))) };
};
// The next whole sentence or line in t from i: ends at . ! ? followed by a space or a line break, or at a line break.
// Not yet complete (the model is still writing it) -> -1, unless last (the answer ended).
const aiwCut = (t, i, last) => {
  const re = /[.!?](?=\s)|\n/g;
  re.lastIndex = i;
  for (let m; (m = re.exec(t));) {
    const e = m.index + 1;
    if (t[m.index] === "." && /^\s*\d{1,2}$/.test(t.slice(i, m.index))) continue; // "1. " a list line's number
    if (e - i >= 2 || t[m.index] === "\n") return e;
  }
  return last ? t.length : -1;
};
const aiwFeed = (job, last = false) => {
  for (;;) {
    const e = aiwCut(job.raw, job.pos, last);
    if (e < 0 || e <= job.pos) return;
    const seg = job.raw.slice(job.pos, e);
    job.pos = e;
    if (!seg.trim()) { if (/\n/.test(seg) && job.shown && !/\n$/.test(job.shown)) job.shown += "\n"; continue; }
    const clean = seg.replace(/\*\*|__/g, "").replace(/^(\s*)#+\s*/, "$1");
    if (aiwCheck(clean.trim(), job.hay)) { job.shown += clean; job.kept++; if (!job.first) job.first = Date.now() - job.t0; }
    else { job.drop++; if (/\n$/.test(seg) && job.shown && !/\n$/.test(job.shown)) job.shown += "\n"; }
  }
};
const aiwWake = (job) => { for (const f of job.wait) f(); job.wait.clear(); };
const aiwRun = async (job) => {
  const sz = AIW_SIZE[job.size] || AIW_SIZE.medium;
  const user = `Search: ${job.q}${job.rs.length ? `\n\nResults:\n${resText(job.rs)}` : ""}`;
  const msgs = enMsgs(job.f ? [{ role: "system", content: `${AIW_HEAD} ${AIW_FU}` }, { role: "user", content: user }, { role: "assistant", content: job.base || "Ready." },
    ...job.h.flatMap(([hq, ha]) => [{ role: "user", content: hq }, { role: "assistant", content: ha }]), { role: "user", content: job.f }]
    : [{ role: "system", content: `${AIW_HEAD} ${sz.say}` }, { role: "user", content: user }]);
  const n = job.f ? 160 : sz.n;
  let meta = null;
  for (let k = 0; k < 2 && !meta; k++) {
    let a = "";
    // greedy (temperature 0): a second ask writes the same words, so only the part past the text already read is new
    const r = await visChatStream(msgs, n, (d) => { a += d; if (a.length > job.raw.length && a.startsWith(job.raw)) { job.raw = a; aiwFeed(job); aiwWake(job); } }, { pri: 0 });
    if (r.ok) meta = r.meta;
    else job.why = r.why;
  }
  if (!meta && !job.raw) {
    // last route: ai-summary's own model, when it has one (not streamed)
    const t = await aiSummaryAsk(msgs, n).catch(() => null);
    if (t) { job.raw = String(t); meta = { model: "ai-summary" }; }
  }
  aiwFeed(job, true);
  job.done = true; job.ms = Date.now() - job.t0;
  if (!job.shown.trim()) { job.fail = true; AIW.delete(job.key); } // nothing passed the check counts as no answer
  if (!job.mine) return aiwWake(job);
  AIWS.n++; if (job.fail) AIWS.fail++; AIWS.kept += job.kept; AIWS.drop += job.drop;
  if (!job.f) { const z = AIWS.sizes[job.size] || (AIWS.sizes[job.size] = { n: 0, w: [] }); z.n++; z.w.push(job.shown.split(/\s+/).filter(Boolean).length); if (z.w.length > 100) z.w.shift(); }
  const o = SPDS.ai.aiw || (SPDS.ai.aiw = { n: 0, look: 0 });
  o.n++; if (meta && meta.lookup) o.look++;
  if (job.first) spdPush(o, "first", job.first);
  spdPush(o, "done", job.ms);
  if (meta && typeof meta.gen === "number") { spdPush(o, "wait", meta.wait); spdPush(o, "gen", meta.gen); spdPush(o, "toks", meta.toks); if (meta.first != null) spdPush(o, "tok1", meta.first); }
  const w = job.shown.split(/\s+/).filter(Boolean).length;
  if (meta && meta.gen > 0 && w) spdPush(o, "wps", (w * 1000) / meta.gen);
  try { ctrSave(); } catch {}
  aiwWake(job);
};
// b = {q, r: results, f?: follow-up question, h?: [[q, a]] earlier follow-ups, base?: the answer shown} -> the job
export const aiwJob = (b) => {
  const q = String((b && b.q) || "").trim().slice(0, 300);
  if (!q) return null;
  const f = String((b && b.f) || "").trim().slice(0, 300);
  const h = (Array.isArray(b.h) ? b.h : []).slice(-4).filter((x) => Array.isArray(x) && x[0] && x[1]).map(([x, y]) => [String(x).slice(0, 300), String(y).slice(0, 800)]);
  const key = `${q.toLowerCase()}|${f.toLowerCase()}|${h.map((x) => x[0].toLowerCase()).join("|")}`;
  const had = AIW.get(key);
  if (had) { AIW.delete(key); AIW.set(key, had); return had; }
  const rs = resIn(b || {});
  const job = { key, q, f, h, base: String((b && b.base) || "").slice(0, 1500), rs, size: aiSize(q).k, hay: aiwHay(q, rs, f ? `${f} ${String((b && b.base) || "")}` : ""), raw: "", pos: 0, shown: "", kept: 0, drop: 0, done: false, fail: false, why: "", t0: Date.now(), first: 0, ms: 0, wait: new Set(), mine: !probeKind(q) };
  AIW.set(key, job);
  while (AIW.size > 300) AIW.delete(AIW.keys().next().value);
  aiwRun(job).catch(() => { job.done = true; if (!job.shown.trim()) { job.fail = true; AIW.delete(key); } aiwWake(job); });
  return job;
};
// The page's long poll: returns as soon as more text than n characters is shown (or the answer ended), at most ms
export const aiwPoll = async (b, ms = 8000) => {
  const job = aiwJob(b);
  if (!job) return { t: "", d: 1, x: 1 };
  const n = Math.max(0, Number((b && b.n) || 0));
  if (!job.done && job.shown.length <= n) await new Promise((res) => { const t = setTimeout(res, ms); job.wait.add(() => { clearTimeout(t); res(); }); });
  return { t: job.shown, d: job.done ? 1 : 0, x: job.fail ? 1 : 0, s: job.size };
};
export const aiwStatus = () => ({ n: AIWS.n, fail: AIWS.fail, kept: AIWS.kept, drop: AIWS.drop, words: Object.fromEntries(Object.entries(AIWS.sizes).map(([k, z]) => [k, { n: z.n, w: [pct(z.w, 0.5), pct(z.w, 0.9)] }])) });
