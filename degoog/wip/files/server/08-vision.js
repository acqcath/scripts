// ----- server/08-vision.js: ct-vision (GPU reranker + image AI) calls, jsonOut, DOI landing sites -----
// Image AI (ct-vision container next to degoog, SigLIP 2 on the GPU): how well each image shows the search, and which
// images look alike. Down or missing -> null, and the page just keeps its word rule.
let VIS = process.env.CT_VISION_URL || "http://ct-vision:8077";
let visDownUntil = 0;
export const _setVis = (u) => { VIS = u; visDownUntil = 0; EMBC.clear(); }; // tests
const vis = async (path, body, ms) => {
  if (Date.now() < visDownUntil) return null;
  try {
    const r = await fetch(VIS + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
    return r.ok ? await r.json() : null;
  } catch (e) { if (!(e && e.name === "TimeoutError")) visDown(); return null; }
};
// ct-vision not answering (e.g. still loading after a restart): skip it, and check its /health every 3 s so the AI is
// back the moment it is up (was a blind 60 s pause, which kept the AI off for up to a minute after every start)
let visPoll = null;
const visDown = () => {
  visDownUntil = Date.now() + 3600000;
  if (visPoll) return;
  visPoll = setInterval(async () => {
    try { const r = await fetch(VIS + "/health", { signal: AbortSignal.timeout(2000) }); if (r.ok) { visDownUntil = 0; clearInterval(visPoll); visPoll = null; } } catch {}
  }, 3000);
  if (visPoll.unref) visPoll.unref();
};
// Chat (v172): ct-vision's own chat model (Qwen3-4B-Instruct, or 1.7B on a smaller GPU), the AI when ai-summary
// has no model set. visChat -> the answer text, or null (down, still loading, no chat model). visChatName = the model
// ct-vision last said it has ("" none or unknown), refreshed from /health at most every 30 s without waiting.
const VCHAT = { name: "", t: 0 };
export const visChatName = () => {
  if (Date.now() - VCHAT.t > 30000) {
    VCHAT.t = Date.now();
    fetch(VIS + "/health", { signal: AbortSignal.timeout(2000) }).then((r) => (r.ok ? r.json() : null)).then((j) => { VCHAT.name = (j && j.chat) || ""; }, () => { VCHAT.name = ""; });
  }
  return VCHAT.name;
};
// meta (optional, v217): filled with ct-vision's own timing of this answer (gen = model ms, wait = queued, toks = tokens)
export const visChat = async (messages, maxTokens = 300, ms = 60000, meta = null) => {
  const j = await vis("/chat", { messages, max_tokens: maxTokens }, ms);
  if (j && j.model) { VCHAT.name = j.model; VCHAT.t = Date.now(); }
  if (j && meta) for (const k of ["gen", "wait", "toks", "lookup"]) if (j[k] != null) meta[k] = j[k];
  return j && typeof j.text === "string" && j.text.trim() ? j.text : null;
};
// v282 (NEXT task 42): the same chat, streamed (ct-vision /chat stream:true, NDJSON). onText(piece) for each piece as
// the model writes it. pri: 0 = someone is looking at it (jumps ahead of facts and background asks on the GPU).
// firstMs = no first words by then (queued behind a long answer, stuck) -> given up; ms = a stall between pieces.
// since (v323) = when the search started (epoch ms): among pri-0 asks the newest search goes first and stops an older one
// already writing (why "Preempted": ask again, it waits behind the newer answer)
// -> {ok: true, meta} at the end, or {ok: false, why, got} (got = some text already came: the caller keeps it)
// v404 (⚑ 1797711609111, "doesnt load most of the time"): /chat answers 503 while its model loads (every ct-vision
// start) or is parked for a llama.cpp probe; both asks of an answer hit it within a second, so the box said "Couldn't
// write an answer yet" (feed spd.aiw.rw "http 503" 138 of 337 answers). visChatReady waits for the model instead
// (a person's answer ends a park at once: the probes stop on that search) -> true once /chat can answer, false at ms.
export const visChatReady = async (ms = 22000) => {
  const end = Date.now() + ms;
  for (let unparked = false; Date.now() < end;) {
    let st = "";
    try { const r = await fetch(VIS + "/health", { signal: AbortSignal.timeout(2000) }); if (r.ok) st = String((await r.json()).chat_state || ""); } catch {}
    if (st === "ok") { visDownUntil = 0; return true; }
    if (st === "game") return false; // task 257: away for a game until it closes
    if (st === "parked" && !unparked) { unparked = true; try { await fetch(VIS + "/chat/park", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on: 0 }), signal: AbortSignal.timeout(5000) }); } catch {} }
    if (st.startsWith("none")) return false; // no chat model at all: waiting won't help
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
};
export const visChatStream = async (messages, maxTokens, onText, { pri = 0, firstMs = 10000, ms = 8000, since = null } = {}) => {
  if (Date.now() < visDownUntil) return { ok: false, why: "down", got: false };
  const ac = new AbortController();
  let t = setTimeout(() => ac.abort(), firstMs), got = false;
  try {
    const r = await fetch(VIS + "/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages, max_tokens: maxTokens, pri, stream: true, ...(since != null ? { t: since } : {}) }), signal: ac.signal });
    // task 257: "chat game" = the model left the GPU for a game: why "game" (no waiting, no retry, no other model)
    if (r.status === 503) { let e = ""; try { e = String((await r.json()).error || ""); } catch {} if (e === "chat game") return { ok: false, why: "game", got }; }
    if (!r.ok || !r.body) return { ok: false, why: `http ${r.status}`, got };
    const rd = r.body.getReader(), dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await rd.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      for (let i; (i = buf.indexOf("\n")) >= 0;) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let j = null; try { j = JSON.parse(line); } catch { continue; }
        if (typeof j.d === "string") { got = true; clearTimeout(t); t = setTimeout(() => ac.abort(), ms); onText(j.d); }
        else if (j.end) { if (j.model) { VCHAT.name = j.model; VCHAT.t = Date.now(); } try { ac.abort(); } catch {} return { ok: true, meta: j }; }
        else if (j.err) return { ok: false, why: String(j.err), got };
      }
    }
    return { ok: false, why: "cut", got };
  } catch (e) {
    if (!(e && (e.name === "AbortError" || e.name === "TimeoutError"))) visDown();
    return { ok: false, why: (e && e.name) || "error", got };
  } finally { clearTimeout(t); }
};
// Meaning vectors (ct-vision /embed, Qwen3-Embedding-0.6B): one batched call for the texts not seen yet, kept in
// memory by text (an LRU of the last 2,000). Returns base64 fp16 unit vectors in the order asked (null where none),
// with .m = the model; null when ct-vision is down or has no embed model (callers fall back to exact words).
const EMBC = new Lru(2000);
let EMB_M = "";
// task 158: `task` = the instruction the vectors are made under (ct-vision's own default when empty); kept apart in memory
export const embFor = async (texts, ms = 1500, task = "") => {
  const key = (t) => `${task}\n${String(t || "").slice(0, 400)}`;
  const want = [...new Set(texts.map((t) => String(t || "").slice(0, 400)).filter(Boolean))].filter((t) => !EMBC.has(key(t)));
  // ct-vision takes 64 texts a call: more go in parallel calls (it runs them one after another on the GPU)
  const parts = []; for (let i = 0; i < want.length; i += 64) parts.push(want.slice(i, i + 64));
  const got = await Promise.all(parts.map((p) => vis("/embed", { q: p, ...(task ? { task } : {}) }, ms)));
  for (let k = 0; k < parts.length; k++) {
    const j = got[k];
    if (!j || !Array.isArray(j.v)) return null;
    EMB_M = String(j.model || "");
    parts[k].forEach((t, i) => { if (typeof j.v[i] === "string") EMBC.set(key(t), j.v[i]); });
  }
  const out = texts.map((t) => EMBC.get(key(t)) || null);
  out.m = EMB_M;
  return out;
};
// fp16 base64 -> Float32Array (vectors are unit length, so the dot product is the cosine)
const f16 = (b64) => {
  const u = new Uint16Array(Uint8Array.from(Buffer.from(b64, "base64")).buffer), o = new Float32Array(u.length);
  for (let i = 0; i < u.length; i++) {
    const h = u[i], s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
    o[i] = e === 0 ? s * m * 2 ** -24 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * 2 ** (e - 15);
  }
  return o;
};
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length && i < b.length; i++) s += a[i] * b[i]; return s; };
// M2b: which meaning this tab's earlier searches point to (nothing stored; works with Personalized results off).
// For each earlier search (newest first), how much reading it together with this one moves the search toward each
// meaning ("label: description"): d_i = cos(prev + q, m_i) - cos(q, m_i). Exactly one meaning pulled toward (d > 0)
// -> that meaning. None -> the earlier search is about something else: the run of related searches ended, stop.
// Several -> related but just as ambiguous: look one search further back. No thresholds: only signs.
export const ctxWalk = (dq, dps) => {
  for (const d of dps) {
    const up = d.map((x, i) => [x - dq[i], i]).filter(([x]) => x > 0);
    if (up.length === 1) return up[0][1];
    if (!up.length) return -1;
  }
  return -1;
};
export const ctxFor = async (q, prev, alts) => {
  if (!q || !Array.isArray(prev) || !prev.length || !Array.isArray(alts) || alts.length < 2) return "";
  const ms = alts.map((a) => `${a.label}: ${a.desc}`), ps = prev.map((p) => `${p}\n${q}`);
  const e = await embFor([q, ...ps, ...ms].slice(0, 64));
  if (!e || e.some((x) => !x)) return "";
  const v = e.map(f16), mv = v.slice(1 + ps.length), cos = (x) => mv.map((m) => dot(x, m));
  const i = ctxWalk(cos(v[0]), v.slice(1, 1 + ps.length).map(cos));
  return i >= 0 ? String(alts[i].id || "") : "";
};
// v194 / task 158 (Alex 2026-12-21: "each pill shows only its own results"): which meaning each
// result is about, by /embed vectors made under MEAN_TASK. Each meaning's text (label: description + the start of its
// Wikipedia extract when its card is in hand) and MEAN_KIND under the name ("Mercury: a company or product brand": what a
// result of no listed meaning is closest to) against each result's title + snippet (cosine). Measured on 376 real
// results of 12 public names, labelled by hand (test/means-labels.json; tuned on 6 names, reported on the other 6):
// - Other (fits none of the meanings): the closest kind beats the closest meaning by more than MEAN_OTHER;
// - else the meaning with the best cosine - MEAN_RANK * ln(1 + its place in Wikidata's order) + MEAN_SHARE * its share
//   (siblings: "City of Phoenix" is as close to "Phoenix, Oregon" as to "Phoenix, Arizona"; Wikidata lists the one
//   most people mean first, and the results' own majority leans the same way);
// - and the default meaning when it is within MEAN_DEF of the chosen one (a page about the name as a whole stays there).
// Held-out names: results in a pill not their own 58.7% -> 22.3% (good results alone 48.3% -> 6.8%), good results
// moved to Other 0.7% (test/means.test.js holds these numbers on the labelled set).
// Tried and not better (task 211): every meaning described by the start of its own Wikipedia article (fetched for all,
// not only the cards in hand): held-out 22.8% with these margins, 26% and up re-tuned.
export const MEAN_TASK = "Identify which thing with this name the text is about";
export const MEAN_KIND = ["a company or product brand", "a website, app or software", "a song, album or band", "a film, show, book or game", "a sports team", "a person", "a shop, restaurant or local business", "a school or organization", "a page listing everything with this name"];
export const MEAN_OTHER = 0.12, MEAN_RANK = 0.04, MEAN_SHARE = 0.05, MEAN_DEF = 0.02;
// what a meaning's vector is made of: "label: description" + the start of its Wikipedia extract when its card is in hand
export const meanTexts = (kp, alts) => alts.map((a) => { const c = (kp.cards && kp.cards[a.id]) || (kp.qid === a.id && kp.title ? kp : null); return `${a.label}: ${a.desc}${c && c.extract ? `. ${String(c.extract).slice(0, 300)}` : ""}`.slice(0, 400); });
// one result's place: `row` = its cosine to each of the n meanings, then to each kind; `sh` = each meaning's share (or
// null); `def` = the default meaning's index (or -1). Returns the meaning's index, or -1 = Other.
export const meanPlace = (row, n, sh, def = -1) => {
  const m = row.slice(0, n), k = row.slice(n);
  if (!m.length) return -1;
  if (k.length && Math.max(...k) - Math.max(...m) > MEAN_OTHER) return -1;
  let b = 0, bs = -Infinity;
  m.forEach((x, j) => { const s = x - MEAN_RANK * Math.log(1 + j) + MEAN_SHARE * ((sh && sh[j]) || 0); if (s > bs) { bs = s; b = j; } });
  return def >= 0 && def < n && b !== def && m[b] - m[def] < MEAN_DEF ? def : b;
};
// each meaning's share of the top results: their places without shares (Other counts for no meaning), plus one prior
// count for Wikipedia's primary topic (answers.js prim), so it wins only ties and thin evidence
export const meanShares = (rows, alts) => {
  const n = alts.length, c = alts.map(() => 0);
  for (const r of rows) { const p = meanPlace(r, n, null); if (p >= 0) c[p]++; }
  const pri = alts.map((a) => (prim(a) ? 1 : 0)), tot = c.reduce((x, y) => x + y, 0) + pri.reduce((x, y) => x + y, 0);
  return alts.map((a, i) => (tot ? (c[i] + pri[i]) / tot : 0));
};
// the default pill: highest share, ties = Wikipedia's primary topic, then Wikidata's order (answers.js meaningRow)
export const meanDef = (alts, ms) => {
  if (!ms || ms.other || !alts.every((a) => typeof ms[a.id] === "number")) return -1;
  return alts.map((a, i) => i).sort((i, j) => ms[alts[j].id] - ms[alts[i].id] || prim(alts[j]) - prim(alts[i]) || i - j)[0];
};
// cosine rows of `texts` against the name's meanings + kinds (one /embed call; meanings and kinds come from memory
// after the first search for the name); null when /embed is down or slower than `ms`
const meanRows = async (kp, alts, texts, ms) => {
  const name = alts[0].label || "", ref = [...meanTexts(kp, alts), ...MEAN_KIND.map((k) => `${name}: ${k}`)];
  const e = await embFor([...ref, ...texts], ms, MEAN_TASK);
  if (!e || e.slice(0, ref.length).some((x) => !x)) return null;
  const rv = e.slice(0, ref.length).map(f16);
  return e.slice(ref.length).map((x) => { if (!x) return null; const d = f16(x); return rv.map((r) => dot(d, r)); });
};
// {id: share} of the results given (server/11 meanFor: the name's Web, Images and Videos results, task 218); null when
// /embed is down or too few results (the page then uses word coverage)
export const meanScores = async (kp, rs) => {
  const alts = kp && Array.isArray(kp.alts) ? kp.alts : null;
  if (!alts || alts.length < 2) return null;
  const docs = (rs || []).slice(0, 60).map((r) => `${stripT(r && r.title)}. ${stripT(r && r.snippet)}`.slice(0, 400)).filter((t) => t.length > 2);
  if (docs.length < 2) return null;
  const al = alts.slice(0, 64 - MEAN_KIND.length);
  const rows = await meanRows(kp, al, docs, 1500);
  if (!rows || rows.some((x) => !x)) return null;
  return meanOtherLead(rows, al, meanShares(rows, al));
};
// ⚑ report 2026-12-11 (a name whose results were nearly all about a thing Wikidata doesn't list: the listed film held 2 of
// 10, the rest fit no meaning, yet as the only counted meaning it got share 1.0, so its card showed, the plain search kept
// only its results and Images asked the engines for "<name> film"). When results of no listed meaning (Other) outnumber
// the top meaning's (prior included), the shares count them too and `other: share` is set: no default meaning (meanDef
// -1: the plain search drops nothing), no qualifier on Images (server/11 meanQual), no card (meanLead stays under 0.3).
// Otherwise the shares are exactly meanShares' (the tuned numbers in test/means.test.js are untouched).
export const meanOtherLead = (rows, alts, sh) => {
  const n = alts.length, c = alts.map(() => 0);
  let o = 0;
  for (const r of rows) { const p = meanPlace(r, n, null); if (p >= 0) c[p]++; else o++; }
  const pri = alts.map((a) => (prim(a) ? 1 : 0)), top = Math.max(0, ...c.map((x, i) => x + pri[i]));
  if (!(o > top)) return Object.fromEntries(alts.map((a, i) => [a.id, sh[i]]));
  const tot = c.reduce((x, y) => x + y, 0) + pri.reduce((x, y) => x + y, 0) + o;
  return { ...Object.fromEntries(alts.map((a, i) => [a.id, (c[i] + pri[i]) / tot])), other: o / tot };
};
// ⚑ 1797665350225 / task 158: each text's place (meaning index, -1 = Other, null = no vector) given the shares `ms`
// ({id: share}); null when /embed is down or slower than `wait`
export const meanNear = async (kp, texts, ms, wait = 1500) => {
  const alts = kp && Array.isArray(kp.alts) ? kp.alts.slice(0, 64 - MEAN_KIND.length) : null;
  if (!alts || alts.length < 2 || !texts.length) return null;
  const sh = alts.map((a) => (ms && typeof ms[a.id] === "number" ? ms[a.id] : 0)), def = meanDef(alts, ms);
  const rows = await meanRows(kp, alts, texts, wait);
  return rows ? rows.map((r) => (r ? meanPlace(r, alts.length, sh, def) : null)) : null;
};
const bodyOf = async (req) => { try { const b = await req.json(); return b && typeof b === "object" ? b : {}; } catch { return {}; } };
// audit U5 (SB30, SB38; task 129): this server's own address, and ONE length rule for a route's search ("q"): trimmed,
// first Q_MAX characters, the same cut the results hook keys its bundles by (11-rank: slice(0, 300)), so /kp and the
// others find the hook's bundle for long searches too (/kp cut at 100 and missed it)
export const selfUrl = (path = "") => `http://127.0.0.1:${Number(process.env.DEGOOG_PORT) || 4444}${path}`;
const Q_MAX = 300;
export const qOf = (sp, k = "q") => String(sp.get(k) || "").trim().slice(0, Q_MAX);
const jsonOut = (o) => new Response(JSON.stringify(o), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Results hook (installed into degoog's search step by inline.js): before a web/Forums/News/Science search is sent,
// the answer AI (reranker on the GPU) scores every result for how well it fits the search (ctRel, 0..1), and for
// question-like searches each top result's best sentence (ctBest {s, p}) for the featured snippet. 1.6 s wait (a slower answer is kept for the next request);
// no AI or too slow -> results go out unchanged and the page uses its word rules. Same search again: from memory.
const AIC = new Lru(500);
const stripT = (t) => String(t || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, " ").trim();
const sentences = (t) => stripT(t).replace(/^[A-Z][a-z]{2,8}\.? \d{1,2}, \d{4}\s*(?:\.\.\.|…|·|-|—)\s*/, "").split(/(?<=[.!?])\s+(?=["“(]?[A-Z0-9])/).map((x) => x.trim()).filter((x) => x.length >= 25 && x.length <= 400 && !/(?:\.\.\.|…)$/.test(x) && !/\s[.!]$/.test(x) && (x.match(/(?:^|\s)\p{Ll}/gu) || []).length >= 2); // v150: no headings / layout fragments ("4 Learning Disjunctions .")
const QLIKE = /\?\s*$|^(?:what|whats|what's|how|who|whom|whose|when|where|why|which|is|are|was|were|can|could|does|do|did|should|will|would)\b/i;
// doi.org results: the DOI prefix (10.xxxx) of a doi.org link
const DOI_MISS = new Map();
export const doiPrefixOf = (url) => { try { const u = new URL(url); if (!/^(?:dx\.)?doi\.org$/.test(u.hostname.replace(/^www\./, ""))) return ""; const m = /^\/(10\.\d{4,9})\//.exec(decodeURIComponent(u.pathname)); return m ? m[1] : ""; } catch { return ""; } };
// v121: the address a DOI leads to (sciencedirect.com, onlinelibrary.wiley.com…) with that site's icon, instead of a
// publisher name with doi.org's icon: each DOI prefix's landing site is found once (doi.org's redirects followed, plus
// a page that redirects by meta refresh or a "redirectURL" field), kept in doi-hosts.json (prefix and site only).
const DOIH = new Map();
let doihLoaded = false;
const doihLoad = () => { if (doihLoaded) return; doihLoaded = true; try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(`${DIR}/doi-hosts.json`, "utf8")))) if (typeof v === "string" && v) DOIH.set(k, v); } catch {} };
const doihSave = () => { try { fs.writeFileSync(`${DIR}/doi-hosts.json.tmp`, JSON.stringify(Object.fromEntries(DOIH))); fs.renameSync(`${DIR}/doi-hosts.json.tmp`, `${DIR}/doi-hosts.json`); } catch {} };
export const doiLanding = (html, base) => {
  const m = /<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*?url=([^"'>]+)/i.exec(html) || /name=["']redirectURL["'][^>]*value=["']([^"']+)/i.exec(html);
  if (!m) return "";
  let u = m[1].trim().replace(/&amp;/g, "&");
  try { if (/^https?%3A/i.test(u)) u = decodeURIComponent(u); return new URL(u, base).href; } catch { return ""; }
};
const doiHostAsk = async (p, url) => {
  if (DOIH.has(p) || (DOI_MISS.get(`h${p}`) || 0) > Date.now()) return;
  let u = url, host = "";
  for (let hop = 0; hop < 7; hop++) {
    const r = await net(u, { timeout: 3000, redirect: "manual", accept: "text/html", headers: WD_UA, max: 300000 });
    let next = r.location ? new URL(r.location, u).href : "";
    if (!next && r.status === 200 && r.text) next = doiLanding(r.text, u);
    try { const h = new URL(u).hostname.replace(/^www\./, ""); if (!/^(?:dx\.)?doi\.org$/.test(h)) host = h; } catch {}
    if (!next || next === u) break;
    u = next;
  }
  if (host) { DOIH.set(p, host); doihSave(); } else DOI_MISS.set(`h${p}`, Date.now() + 3600000);
};
let FAV = null;
const favFor = async (host) => {
  if (FAV === null) { FAV = false; for (const base of [process.env.DEGOOG_SRC, `${process.cwd()}/src`, "/app/src"].filter(Boolean)) { try { const m = await import(`${base}/server/utils/net/proxy-sign.ts`); if (typeof m.buildFaviconUrl === "function") { FAV = m.buildFaviconUrl; break; } } catch {} } }
  try { return FAV ? FAV(host) || "" : ""; } catch { return ""; }
};
const doiNames = async (rs) => {
  doihLoad();
  const need = new Map();
  for (const r of rs) { const p = doiPrefixOf(r.url); if (p && !DOIH.has(p) && !need.has(p)) need.set(p, r.url); }
  if (need.size) await Promise.race([Promise.all([...need].slice(0, 12).map(([p, u]) => doiHostAsk(p, u).catch(() => {}))), new Promise((r) => { const t = setTimeout(r, 900); if (t.unref) t.unref(); })]);
  let n = 0;
  for (const r of rs) { const p = doiPrefixOf(r.url); if (p && DOIH.has(p)) { const h = DOIH.get(p); r.ctPub = h; const f = await favFor(h); if (f) r.ctFav = f; n++; } }
  return n;
};
