// ----- server/11-rank.js: answer shape + contested check (aiAsk), the results hook __ctResults (reranker scores, featured snippet) -----
// ===== M4: the answer card's shape and the contested check, both written by ai-summary's model (aiAsk) =====
// The needs call picks the shape (s: steps / compare / timeline / chart / plain); /shape asks the model to answer
// in that shape from the top results only (JSON, checked here); /sides asks whether credible results disagree.
const SHAPE_SYS = {
  steps: 'Answer with the steps to do it, in order, each one short imperative sentence, at most 8. JSON only: {"steps": ["...", "..."], "src": [result numbers used]}',
  compare: 'Answer with a comparison table of the options the search names (2 to 4 columns), at most 6 rows of aspects, each cell a few words. JSON only: {"cols": ["Option A", "Option B"], "rows": [["aspect", "A value", "B value"]], "src": [result numbers used]}',
  timeline: 'Answer with the key dates and events in time order, at most 8, each event a few words. JSON only: {"events": [["date", "event"]], "src": [result numbers used]}',
  chart: 'Answer with the numbers asked about as a bar chart, at most 8 bars, all in one unit. JSON only: {"unit": "unit", "bars": [["label", number]], "src": [result numbers used]}',
};
const SHAPE_HEAD = "You answer a web search using ONLY the numbered search results given. Never add facts they don't state. If they don't contain what the shape needs, reply {}. ";
const cell = (x, n = 80) => String(x == null ? "" : x).replace(/\s+/g, " ").trim().slice(0, n);
export const shapeParse = (k, txt, nres) => {
  const m = /\{[\s\S]*\}/.exec(String(txt || ""));
  if (!m) return null;
  let j; try { j = JSON.parse(m[0]); } catch { return null; }
  const src = (Array.isArray(j.src) ? j.src : []).map((i) => Math.round(+i) - 1).filter((i) => i >= 0 && i < nres).slice(0, 4);
  if (k === "steps") { const a = (Array.isArray(j.steps) ? j.steps : []).map((x) => cell(x, 160)).filter(Boolean).slice(0, 8); return a.length >= 2 ? { k, steps: a, src } : null; }
  if (k === "compare") {
    const cols = (Array.isArray(j.cols) ? j.cols : []).map((x) => cell(x, 40)).filter(Boolean).slice(0, 4);
    const rows = (Array.isArray(j.rows) ? j.rows : []).filter((r) => Array.isArray(r) && r.length === cols.length + 1).map((r) => r.map((x) => cell(x))).slice(0, 6);
    return cols.length >= 2 && rows.length >= 2 ? { k, cols, rows, src } : null;
  }
  if (k === "timeline") { const e = (Array.isArray(j.events) ? j.events : []).filter((r) => Array.isArray(r) && r.length >= 2).map((r) => [cell(r[0], 30), cell(r[1], 120)]).filter((r) => r[0] && r[1]).slice(0, 8); return e.length >= 2 ? { k, events: e, src } : null; }
  if (k === "chart") { const b = (Array.isArray(j.bars) ? j.bars : []).filter((r) => Array.isArray(r) && r.length >= 2 && Number.isFinite(+r[1]) && +r[1] >= 0).map((r) => [cell(r[0], 40), +r[1]]).filter((r) => r[0]).slice(0, 8); return b.length >= 2 && b.some((r) => r[1] > 0) ? { k, unit: cell(j.unit, 20), bars: b, src } : null; }
  return null;
};
const SIDES_SYS = "You check whether credible sources disagree about the answer to a search question. Use ONLY the numbered search results given. " +
  "Say split only when at least one credible result (an expert, official, scientific or established news source) on EACH side clearly states a conflicting answer; " +
  "different emphasis, extra detail or one fringe page is not a split. JSON only: {\"split\": false} or " +
  '{"split": true, "a": {"claim": "one short sentence", "src": [result numbers]}, "b": {"claim": "one short sentence", "src": [result numbers]}}';
export const sidesParse = (txt, nres) => {
  const m = /\{[\s\S]*\}/.exec(String(txt || ""));
  if (!m) return null;
  let j; try { j = JSON.parse(m[0]); } catch { return null; }
  if (j.split !== true) return { split: false };
  const side = (x) => { const src = [...new Set((x && Array.isArray(x.src) ? x.src : []).map((i) => Math.round(+i) - 1).filter((i) => i >= 0 && i < nres))].slice(0, 3); const claim = cell(x && x.claim, 200); return claim && src.length ? { claim, src } : null; };
  const a = side(j.a), b = side(j.b);
  return a && b && !a.src.some((i) => b.src.includes(i)) ? { split: true, a, b } : { split: false };
};
const resText = (rs) => rs.map((r, i) => `${i + 1}. ${cell(r.t, 200)} (${(() => { try { return new URL(r.u).hostname.replace(/^www\./, ""); } catch { return ""; } })()}): ${cell(r.s, 400)}`).join("\n");
const resIn = (b) => (Array.isArray(b.r) ? b.r : []).slice(0, 8).map((r) => ({ t: String((r && r.t) || ""), s: String((r && r.s) || ""), u: /^https?:\/\//.test(String((r && r.u) || "")) ? String(r.u) : "" })).filter((r) => r.t && r.u);
const SHC = new Map();
const cached = (k, run) => { if (SHC.has(k)) return SHC.get(k); const p = run().then((v) => { if (v === undefined) SHC.delete(k); return v; }); SHC.set(k, p); if (SHC.size > 500) SHC.delete(SHC.keys().next().value); return p; };
export const shapeFor = (q, k, rs) => (!SHAPE_SYS[k] || rs.length < 2 ? Promise.resolve(null) : cached(`s|${k}|${q.toLowerCase()}|${rs.map((r) => r.u).join("|")}`, async () => {
  const t = await aiAsk([{ role: "system", content: SHAPE_HEAD + SHAPE_SYS[k] }, { role: "user", content: `Search: ${q}\n\nResults:\n${resText(rs)}` }], 700);
  return t == null ? undefined : shapeParse(k, t, rs.length); // no model answer: not cached
}));
// Ask AI from the glance card (v140): a follow-up about the thing the card shows, answered by ai-summary's model
// from the card's own facts and summary plus the top results. b = {q: search, a: question, c: {name, what, facts,
// x: summary}, h: [[question, answer]...] earlier turns, r: results} -> text or null (no model)
const ASK_SYS = "You answer a follow-up question asked from a search engine's info card. Use the card and the search results below first; if they don't settle it, answer from what you know and say you're not sure. Reply in at most 3 short sentences of plain text: no markdown, no lists, no preamble.";
export const askFor = async (b) => {
  const a = String(b.a || "").trim().slice(0, 300), c = b.c || {};
  if (!a) return null;
  const facts = (Array.isArray(c.facts) ? c.facts : []).slice(0, 8).map((f) => `${String(f && f.k || "").slice(0, 40)}: ${String(f && f.v || "").slice(0, 160)}`).join("\n");
  const card = `Card: ${String(c.name || "").slice(0, 120)}${c.what ? ` (${String(c.what).slice(0, 160)})` : ""}\n${facts}${c.x ? `\n${String(c.x).slice(0, 1500)}` : ""}`;
  const rs = resIn(b);
  const msgs = [{ role: "system", content: ASK_SYS }, { role: "user", content: `Search: ${String(b.q || "").slice(0, 300)}\n\n${card}${rs.length ? `\n\nResults:\n${resText(rs)}` : ""}` }, { role: "assistant", content: "Ready." }];
  for (const [hq, ha] of (Array.isArray(b.h) ? b.h : []).slice(-4)) if (hq && ha) msgs.push({ role: "user", content: String(hq).slice(0, 300) }, { role: "assistant", content: String(ha).slice(0, 800) });
  msgs.push({ role: "user", content: a });
  const t = await aiAsk(msgs, 300);
  return t == null ? null : t.replace(/\*\*|__|^#+\s*/gm, "").trim().slice(0, 1200) || null;
};
// The snippet's ✦ AI switch (v161 ⚑: "there should always be an option to switch snippet to ai"): the search answered
// by ai-summary's model from the top results, in the snippet's own three lines. No gibberish check (v180 ⚑: "can the
// card just show real results no gibberish check ... its just ruining results"): the model always answers from the
// results. b = {q, r: results} -> text or null (no model); cached per search words (task 49).
const SUM_SYS = "You write the answer box at the top of a search results page. Using the search results below first (and what you know when they don't settle it), answer or explain the search in at most 3 short sentences of plain text: no markdown, no lists, no preamble, no mention of 'the results'.";
export const sumFor = (b) => {
  const q = String((b && b.q) || "").trim().slice(0, 300), rs = resIn(b || {});
  if (!q) return Promise.resolve(null);
  // Task 49 (speed): one summary per search words, like glanceFor: the page's /sumai always joins the run its /glance
  // miss started, even when its top results moved in between (by URLs it started a second model run, queued behind
  // the first: ~2x the wait on exactly the searches that already waited for a glance miss)
  return cached(`sum|${q.toLowerCase()}`, async () => {
    const t0 = Date.now(), meta = {};
    const t = await aiAsk([{ role: "system", content: SUM_SYS }, { role: "user", content: `Search: ${q}${rs.length ? `\n\nResults:\n${resText(rs)}` : ""}` }], 220, meta);
    if (t != null && !probeKind(q)) { speedAdd(SPEED.sum, Date.now() - t0); spdAi("sum", meta); } // v213: the top box's AI summary time (after a glance miss)
    return t == null ? undefined : t.replace(/\*\*|__|^#+\s*/gm, "").trim().slice(0, 900) || undefined;
  }).then((v) => v || null);
};
// ===== At a glance (v186; formats v188): the model reads the top results and fills the top box in the format that fits
// the search (the design canvas "degoog snippet formats": direct answer, entity, steps/fix, X vs Y, recipe, place,
// word, software, best-X, news, contested, other), each with its own fields. Grounded: only what the results state;
// every number in every field must be in the results' text (glanceParse drops the field otherwise), a command must
// appear in the results word for word, and "N of M results" counts are computed here from the results, never taken
// from the model.
// v220 (NEXT task 21, Alex: "i want the same info for every search"): the model never picks its own keys: it names
// the kind and fills that kind's fixed fields (answers.js CARD_KINDS, the same rows every card of the kind shows); glanceParse
// keeps only those keys, in the kind's order. Product: the first 9 fields (the rest are Wikipedia-only).
const GL_KINDS = Object.entries(CARD_KINDS).map(([k, f]) => `  ${k}: ${(k === "product" ? f.slice(0, 8) : f).join(", ")}\n`).join("");
const GLANCE_SYS = "You fill the at-a-glance box at the top of a search results page, using ONLY the numbered search results (never add a fact they don't state). Pick the ONE format that fits the search and give only its fields. JSON only, no prose.\n" +
  'Every format: "format", "name" (the thing searched, as the results name it), "type" (1-3 words: what it is), "sum": one plain sentence under 25 words in your own words.\n' +
  'answer (a number, date, price or yes/no question): "lead": the answer with its unit, "ctx": a few words of context.\n' +
  'entity (a thing of one of the kinds below: person, place, company, building, film, show, song, album, book, game, band, product, recipe, shop or restaurant = business, software (apps, programs and programming languages), medication): "kind": its kind, "facts": [["key", "value"]] with ONLY that kind\'s keys, written exactly as listed, in that order, each only if the results state it (values a few words or a number with its unit):\n' +
  GL_KINDS + 
  'steps (how-to, fix, error): "steps": ["short imperative step", ...] at most 6, "cmd": the exact command to run if the results give one (copied exactly), "ctx": time needed or a caveat.\n' +
  'vs (X vs Y): "cols": ["X", "Y"], "rows": [["aspect", "X value", "Y value"]] at most 5, "ctx": which is better for what.\n' +
  'word (only when the search asks what a word means): "type": part of speech, "lead": the meaning in one line, "ctx": an example or the pronunciation; "facts": [["Origin", "..."]] if stated.\n' +
  'For software also "cmd": the install command if the results give one (copied exactly); for a recipe "ctx": key ingredients in one line.\n' +
  'best ("best X", recommendations): "items": [["pick name", "what it is best for"]] at most 5, the picks the results recommend most.\n' +
  'news (recent events): "items": [["what happened, a few words", "date as the results give it"]] at most 3, newest first.\n' +
  'contested (a question the results answer differently): "lead": the verdict in 1-3 words (e.g. "Mostly no"), "for": ["the claim backing the verdict", [result numbers]], "against": ["the opposite claim", [result numbers]].\n' +
  'other: "lead": the direct answer in one line.\n' +
  "Nothing useful in the results: {}";
// The digits of a value ("1,083 ft" -> ["1083"]) must each appear in the results (commas and spaces in numbers ignored)
const glNums = (t) => (String(t).match(/\d[\d,. ]*\d|\d/g) || []).map((x) => x.replace(/[, ]/g, "").replace(/\.$/, ""));
export const GL_FORMATS = ["answer", "entity", "steps", "vs", "recipe", "place", "word", "software", "best", "news", "contested", "other"];
const glFold = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const glanceParse = (txt, rs, q) => {
  const m = /\{[\s\S]*\}/.exec(String(txt || ""));
  if (!m) return null;
  let j; try { j = JSON.parse(m[0]); } catch { return null; }
  if (!j || typeof j !== "object") return null;
  const hay = rs.map((r) => `${r.t} ${r.s}`).join(" ").replace(/(\d)[, ](?=\d{3}\b)/g, "$1");
  const ok = (s) => !!s && glNums(s).every((n) => hay.includes(n));
  const txt1 = (x, n) => { const s = cell(x, n); return ok(s) && !/^(?:n\/a|unknown|none|not (?:stated|mentioned|given)|-)$/i.test(s) ? s : ""; };
  // v220: a text value must be the results' own words too (at least half its words of 4+ letters), not only its numbers
  const hayW = new Set(glFold(hay).split(" "));
  const said = (v) => { const ws = glFold(v).split(" ").filter((w) => w.length >= 4 && !/^\d+$/.test(w)); return ws.filter((w) => hayW.has(w)).length * 2 >= ws.length; };
  const seen = new Set(), raw = [];
  for (const f of Array.isArray(j.facts) ? j.facts : []) {
    if (!Array.isArray(f) || f.length < 2) continue;
    const k = cell(f[0], 24).replace(/:$/, ""), v = txt1(f[1], 80);
    if (!k || !v || !said(v) || seen.has(k.toLowerCase())) continue;
    seen.add(k.toLowerCase()); raw.push({ k, v });
    if (raw.length >= 12) break;
  }
  let format = GL_FORMATS.includes(String(j.format || "").toLowerCase()) ? String(j.format).toLowerCase() : "other";
  // v220: the kind decides the rows (CARD_KINDS): named by the model, or implied by the old recipe/place/software formats;
  // no kind = no fact rows (a word keeps its one Origin row)
  const kn = cardKind(j.kind), kind = kn || { recipe: "recipe", place: "business", software: "software" }[format] || "";
  const facts = kind ? kindFacts(kind, raw) : format === "word" ? raw.filter((f) => /^origin$/i.test(f.k)).map((f) => ({ k: "Origin", v: f.v })).slice(0, 1) : [];
  if (kind && !["entity", "recipe", "place", "software"].includes(format)) format = "entity";
  const out = { format, name: cell(j.name, 60), type: cell(j.type, 24).toLowerCase(), facts, lead: txt1(j.lead, 90), ctx: txt1(j.ctx, 160), sum: txt1(j.sum, 240), ...(kind ? { kind } : {}) };
  const src = [...new Set((Array.isArray(j.src) ? j.src : []).map((i) => Math.round(+i) - 1).filter((i) => i >= 0 && i < rs.length))].slice(0, 3);
  if (src.length) out.src = src;
  // a command is shown to copy and run: it must be in the results exactly (spacing aside), never written by the model
  const cmd = cell(j.cmd, 120).replace(/^\$\s*/, "");
  if (cmd && glFold(hay).includes(glFold(cmd)) && hay.replace(/\s+/g, " ").includes(cmd)) out.cmd = cmd;
  const steps = (Array.isArray(j.steps) ? j.steps : []).map((s) => txt1(s, 140)).filter(Boolean).slice(0, 6);
  if (steps.length >= 2) out.steps = steps;
  const cols = Array.isArray(j.cols) ? j.cols.map((c) => cell(c, 28)).filter(Boolean).slice(0, 2) : [];
  const rows = (Array.isArray(j.rows) ? j.rows : []).filter((r) => Array.isArray(r) && r.length >= 3).map((r) => [cell(r[0], 20), txt1(r[1], 40), txt1(r[2], 40)]).filter((r) => r[0] && (r[1] || r[2])).slice(0, 5);
  if (cols.length === 2 && rows.length) { out.cols = cols; out.rows = rows; }
  // best: each pick's "N of M results" = how many of the results name it (counted here); news: dated lines
  const docs = rs.map((r) => ` ${glFold(`${r.t} ${r.s}`)} `);
  const items = (Array.isArray(j.items) ? j.items : []).map((x) => (Array.isArray(x) ? x : [x, ""])).map((x) => [txt1(x[0], 70), txt1(x[1], 50)]).filter((x) => x[0]);
  if (format === "best") {
    const picks = items.map(([t, note], i) => ({ t, note, i, n: docs.filter((d) => d.includes(` ${glFold(t)} `)).length })).filter((x) => x.n >= 1);
    picks.sort((a, b) => b.n - a.n || a.i - b.i);
    if (picks.length >= 2) out.items = picks.slice(0, 5).map((x) => ({ t: x.t, note: x.note, n: x.n })), out.of = rs.length;
  } else if (format === "news") {
    const dated = items.filter((x) => x[1]).slice(0, 3);
    if (dated.length >= 2) out.items = dated.map(([t, d]) => ({ t, note: d }));
  } else if (format === "contested") {
    const side = (x) => { if (!Array.isArray(x)) return null; const c = txt1(x[0], 160), s = [...new Set((Array.isArray(x[1]) ? x[1] : []).map((i) => Math.round(+i) - 1).filter((i) => i >= 0 && i < rs.length))]; return c && s.length ? { c, s } : null; };
    const a = side(j.for), b = side(j.against);
    if (out.lead && a && b && !a.s.some((i) => b.s.includes(i)) && a.s.length >= b.s.length) Object.assign(out, { pro: a.c, con: b.c, n: a.s.length, of: a.s.length + b.s.length });
  }
  // each format needs its own core; without it, the facts (2+) still make an "other" card, else nothing
  const core = { answer: !!out.lead, steps: !!(out.steps || out.cmd), vs: !!out.cols, word: !!out.lead, best: !!out.items, news: !!out.items, contested: out.of != null };
  // v229 (DESIGN.md: a "Concept" card titled with the search itself, "Origin: Reddit"): the word format is the
  // dictionary-like card, so it shows only when the search asks what a word means (the same rule as dictionary pages)
  if (format === "word" && q !== undefined && !dictAsk(q)) return null;
  // v272 (⚑ 1796889660859/1796890730049: a one-word song title got "· Question / Mostly yes", and that split put
  // Personalized order off on the next load, so a forum thread jumped to the top): a verdict ("contested", or a lead that is
  // just yes/no) answers a question, so it needs a search that asks one
  if (q !== undefined && !glAsks(q) && (format === "contested" || /^(?:mostly |partly |probably )?(?:yes|no)\b/i.test(out.lead))) return null;
  if (format in core && !core[format]) return null; // v220: a format without its core is nothing (no picked facts to fall back on)
  if (["entity", "recipe", "place", "software"].includes(format) && facts.length < 2 && !(format === "software" && out.cmd && facts.length >= 1)) {
    if (!out.lead) return null;
    format = out.format = "other"; out.facts = []; delete out.kind;
  }
  if (format === "other" && !out.lead) return null; // v220: "other" is a one-line answer, never a list of picked facts
  return out;
};
// v272: the search asks something a yes/no or either/or verdict can answer: a question word first, a "?", or a choice
export const glAsks = (q) => { const s = String(q || "").trim(); return /\?$/.test(s) || /^(?:is|are|was|were|can|could|does|do|did|should|will|would|has|have|am|why|how|what|which|who)\s/i.test(s) || /\s(?:vs\.?|versus|or)\s/i.test(s) || /\b(?:worth it|safe|true|real|legit|good idea|bad for|good for)\b/i.test(s); };
// Counted for the status feed: asked, answered with a grounded card, and the model's time (ms, last 50) per backend
export const GLANCE = { asked: 0, ok: 0, by: "" };
// v188 (GATE.md: feed median 15.1 s on v187, after moving the ask to the moment the engines answer, when ai-summary's
// own summary of the same search starts on the same model: they queue): /glance asks ct-vision's own chat model first
// (its own lock on the GPU, nothing else queued on it), ai-summary's model only when that one is down or loading
const glAsk = async (msgs, n, mine = true) => {
  msgs = enMsgs(msgs); // v237: always English
  const t0 = Date.now(), meta = {};
  const v = await visChat(msgs, n, 20000, meta);
  if (v != null) { speedAdd(SPEED.glChat, Date.now() - t0); GLANCE.by = "chat"; if (mine) spdAi("gl", meta); return v; }
  const t1 = Date.now();
  const s = await aiSummaryAsk(msgs, n);
  if (s != null) { speedAdd(SPEED.glSum, Date.now() - t1); GLANCE.by = "sum"; }
  return s;
};
export const glanceFor = (b) => {
  const q = String((b && b.q) || "").trim().slice(0, 300), rs = resIn(b || {});
  if (!q || rs.length < 2) return Promise.resolve(null);
  // v187: cached per search words (not per exact result list), so the results hook's early ask (below) is the one the
  // page gets: the facts start when the results are ready, not after the page paints
  return cached(`g|${q.toLowerCase()}`, async () => {
    const mine = !probeKind(q); // v205: probe/self-check searches stay out of the speed/ok numbers (no queueing on them)
    if (mine) GLANCE.asked++;
    const t0 = Date.now();
    const t = await glAsk([{ role: "system", content: GLANCE_SYS }, { role: "user", content: `Search: ${q}\n\nResults:\n${resText(rs)}` }], 300, mine);
    if (t == null) return undefined; // no model answer: not cached
    if (mine) speedAdd(SPEED.glance, Date.now() - t0);
    const v = glanceParse(t, rs, q);
    if (v && mine) GLANCE.ok++;
    if (v && mine && v.kind) try { fillAdd("a", v.kind, v.facts); } catch {}
    try { ladderQueue(q, rs, v); } catch {} // v195 shadow probe (server/15-ladder.js)
    // the contested format replaced the Both sides panel (Alex, 2026-12-04): its split still informs Personalized order
    try { splitSeen(q, { split: !!(v && v.format === "contested") }); } catch {}
    return v;
  }).then((v) => v || null);
};
export const sidesFor = (q, rs) => (rs.length < 2 ? Promise.resolve(null) : cached(`b|${q.toLowerCase()}|${rs.map((r) => r.u).join("|")}`, async () => {
  const t = await aiAsk([{ role: "system", content: SIDES_SYS }, { role: "user", content: `Search: ${q}\n\nResults:\n${resText(rs)}` }], 400);
  const v = t == null ? undefined : sidesParse(t, rs.length);
  if (v !== undefined) splitSeen(q, v);
  return v;
}));

// A slow answer is never thrown away: the rank call keeps running past the wait below and fills AIC when it lands, so
// the very next request for the same results (a tab switch, a reload) already has it. Same request twice at once
// shares one run (INFL).
const INFL = new Map();
const RANK_WAIT_MS = 1600, RANK_RUN_MS = 6000;
// M7: the glance card (Wikidata) and product card asks wait as long as the reranker's own wait (they run alongside it,
// so that adds nothing), or the median of their own measured network runs (last 50, cache hits not counted) when that
// is longer; fewer than 5 runs measured: the reranker's wait. Replaced the guesses KP 2200 ms and PROD 1600 ms.
// A late answer still lands in the cache (the page's own ask, a tab switch or a reload has it).
export const sideWait = (runs) => { const m = median(runs); return runs.length >= 5 && m != null ? Math.max(RANK_WAIT_MS, m) : RANK_WAIT_MS; };
// Search time (measured): the last 50 reranker run times and the time this hook added to each search. When the
// reranker's median run is over the wait, waiting is wasted (it'd time out anyway): the search goes on at once and
// the scores are kept for the next request.
const SPEED = { rank: [], hook: [], gpu: [], queue: [], kp: [], prod: [], glance: [], glChat: [], glSum: [], sum: [] };
const speedAdd = (a, ms) => { a.push(ms); if (a.length > 50) a.shift(); };
export const median = (a) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
// ===== Speed where Alex waits (v213, NEXT task 19; GATE.md v213) =====
// Real searches only (never probe or self-check ones). srv: per tab, the engines' wait (slowest engine's time, from
// degoog's engineTimings) and the results hook's time and its parts (meant = typo re-search, rank = reranker + side
// asks, widen = extra searches when few results are on topic). pg: per tab and phone/PC, what the page saw (page/04
// spdMark -> /spd): first results drawn, top box filled, request time, answer size, page load. Last 100 each, saved
// across restarts (server/16 ctrSave, tag spd); status `spd` = [p50, p90] and n. late = page-1 Web searches whose
// card/product data came after the results (v213: they no longer wait for it).
// ai (v217): the top box's model answers on ct-vision's chat model, per kind (gl = at-a-glance facts, sum = the AI
// summary after a glance miss): gen = the model's own ms, wait = queued behind another chat answer, toks = tokens
// written, mpt = ms per token with prompt lookup decoding, mptOff = without (every 5th answer, 20 per ct-vision start:
// the A/B that judges it), look = answers that used it.
export const SPDS = { late: 0, srv: {}, pg: {}, ai: {}, pred: {}, hedge: { n: 0, hedged: 0, retried: 0, saved: 0 }, th: { hit: 0, miss: 0, wait: 0, fail: 0 }, aiwc: { n: 0, fail: 0, kept: 0, drop: 0, d1: 0, retry: 0, sizes: {}, dk: [] } }; // aiwc: server/11-aiw check counters (v321) // th: server/17 thumbnails kept on the PC
const spdAi = (kind, m) => {
  if (!m || typeof m.gen !== "number") return;
  const o = SPDS.ai[kind] || (SPDS.ai[kind] = { n: 0, look: 0 });
  o.n++; if (m.lookup) o.look++;
  spdPush(o, "gen", m.gen); spdPush(o, "wait", m.wait); spdPush(o, "toks", m.toks);
  if (m.toks > 0) spdPush(o, m.lookup ? "mpt" : "mptOff", m.gen / m.toks); // mptOff: ct-vision's plain-decoded samples (A/B)
  try { ctrSave(); } catch {}
};
const spdPush = (o, k, v) => { if (typeof v !== "number" || !isFinite(v)) return; const a = o[k] || (o[k] = []); a.push(Math.round(v)); if (a.length > 100) a.shift(); };
export const pct = (a, p) => { if (!Array.isArray(a) || !a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
export const spdHook = (result, params, pk, h, ph) => {
  const e = Math.max(0, ...((result && result.engineTimings) || []).map((t) => (t && +t.time) || 0));
  if (result) result.ctT = { e, h };
  if (pk) return;
  const ty = mtType(params).slice(0, 12) + (Number((params && params.page) || 1) > 1 ? "+" : "");
  const o = SPDS.srv[ty] || (SPDS.srv[ty] = { n: 0 });
  o.n++; spdPush(o, "e", e); spdPush(o, "h", h); spdPush(o, "meant", ph.meant); spdPush(o, "rank", ph.rank); spdPush(o, "widen", ph.widen);
  try { ctrSave(); } catch {}
};
export const spdPage = (b) => {
  if (!b || typeof b !== "object") return false;
  const ty = String(b.ty || "web").replace(/[^a-z]/g, "").slice(0, 12) || "web", dev = b.dev === "phone" ? "phone" : "pc", k = `${ty}|${dev}`;
  const o = SPDS.pg[k] || (SPDS.pg[k] = { n: 0, hit: 0, kpLate: 0, noBox: 0 });
  o.n++;
  if (b.kpLate) o.kpLate++;
  if (b.noBox) o.noBox++;
  if (b.load != null) spdPush(o, "load", +b.load);
  if (b.hit) { o.hit++; } else { for (const f of ["first", "box", "net", "e", "h", "kb"]) if (b[f] != null) spdPush(o, f, +b[f]); }
  spdPred(k, b);
  if (b.th != null) spdPush(o, "th", +b.th); // v243 (task 40): first screen's thumbnails, this search's p50 (cached searches too)
  try { ctrSave(); } catch {}
  return true;
};
// task 76 (GATE.md v284): the skeleton's prediction vs the final page, per tab|phone/PC: n searches with a skeleton,
// skt = ms from the request to the skeleton on screen, sh = the first result's shift from where the skeleton put it (px),
// per word class (page CT.predClass): m = meanings row predicted and right / predicted / n, t = searches whose offset
// was predicted; cols = picture grid columns right / n. Status: rates and the shift's p50/p90 + mean.
const PRED_CLS = new Set(["none", "vs", "ask", "num", "name", "long"]);
const spdPred = (k, b) => {
  if (!b.pcl || !PRED_CLS.has(b.pcl)) return;
  const o = SPDS.pred[k] || (SPDS.pred[k] = { n: 0, cls: {} });
  o.n++;
  if (b.skt != null) spdPush(o, "skt", +b.skt);
  if (b.pcol != null) { const c = o.cols || (o.cols = [0, 0]); c[1]++; if (+b.pcol === +b.fcol) c[0]++; return; }
  if (b.sh == null) return;
  spdPush(o, "sh", +b.sh);
  const c = o.cls[b.pcl] || (o.cls[b.pcl] = { n: 0, m: 0, mOk: 0, t: 0, sh: 0, b: 0, bOk: 0, bh: 0, bhN: 0 });
  c.n++; c.sh += Math.min(2000, Math.max(0, +b.sh) || 0);
  if (b.pt) c.t++;
  if (b.pm === 0 || b.pm === 1) { c.m++; if (b.pm === b.fm) c.mOk++; }
  if (b.pb === 0 || b.pb === 1 || b.pb === 2) { c.b = (c.b || 0) + 1; if (b.pb === b.fb) c.bOk = (c.bOk || 0) + 1; }
  if (b.bsh != null && isFinite(+b.bsh)) { c.bhN = (c.bhN || 0) + 1; c.bh = (c.bh || 0) + Math.min(2000, Math.max(0, +b.bsh)); }
};
const predSum = (o) => ({
  n: o.n, skt: [pct(o.skt, 0.5), pct(o.skt, 0.9)], sh: [pct(o.sh, 0.5), pct(o.sh, 0.9)],
  shMean: Array.isArray(o.sh) && o.sh.length ? Math.round(o.sh.reduce((a, x) => a + x, 0) / o.sh.length) : null,
  cols: o.cols ? `${o.cols[0]}/${o.cols[1]}` : undefined,
  cls: Object.fromEntries(Object.entries(o.cls || {}).map(([c, v]) => [c, { n: v.n, mRate: v.m ? Math.round((v.mOk / v.m) * 100) / 100 : null, mPred: v.m, tPred: v.t, shMean: v.n ? Math.round(v.sh / v.n) : null, bRate: v.b ? Math.round((v.bOk / v.b) * 100) / 100 : null, bPred: v.b || 0, bhMean: v.bhN ? Math.round(v.bh / v.bhN) : null }])),
});
const spdSum = (o) => { const r = {}; for (const [k, v] of Object.entries(o)) r[k] = Array.isArray(v) ? [pct(v, 0.5), pct(v, 0.9)] : v; return r; };
export const spdStatus = () => {
  const m = (x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, spdSum(v)]));
  return { srv: m(SPDS.srv), pg: m(SPDS.pg), ai: m(SPDS.ai || {}), pred: Object.fromEntries(Object.entries(SPDS.pred || {}).map(([k, v]) => [k, predSum(v)])), th: spdSum(SPDS.th || {}), aiw: aiwStatus(), late: SPDS.late, sum: median(SPEED.sum), sumN: SPEED.sum.length };
};
// One rank-speed sample: an answer's time, or a hang that ran out RANK_RUN_MS (so rankWait learns a hung model and stops
// waiting 1.6 s on every search, audit SB16). A quick failure (model down, refused) says nothing about speed: none.
export const rankSample = (ok, ms) => (ok || ms >= RANK_RUN_MS - 100 ? ms : null);
export const rankWait = (runs) => { const m = median(runs); return m != null && runs.length >= 5 && m > RANK_WAIT_MS ? 0 : RANK_WAIT_MS; };
// v216 (NEXT task 17; SNIPPETS.md 2026-12-07): dictionary pages (core dictOff) are dropped from the results on every tab
// unless the search asks about the word; never folded. Status `dict`: searches that lost one, pages dropped
export const DICTN = { s: 0, n: 0 };
const dictDrop = (result, query) => {
  if (!result || !Array.isArray(result.results) || dictAsk(query)) return;
  const keep = result.results.filter((r) => !r || !dictOff(query, r.url || "", stripT(r.title || "")));
  const d = result.results.length - keep.length;
  if (!d) return;
  result.results = keep; DICTN.s++; DICTN.n += d;
};
// v256 (task 58 ⚑ "why is it called <product>": "<artist> - Why (Official Music Video)" 7th, "Why - YouTube" 9th, and
// most rows below the 4 answers were generic "what is <product>" pages). One rule for every tab (core qOnly/answers):
// (a) a result that shares only the question's frame ("why", "called") and none of its content words is dropped, like
// a dictionary page: it matched the wording, not the thing. (b) a "why ..." question (or "what is X named after"): the
// pages whose snippet states the answer ("named after", "because", "the name came from") and name the thing move
// above the others, keeping Google's order among themselves and among the rest. Pictures stay first. Status `qa`.
export const QAN = { drop: 0, moved: 0 };
export const qOnlyDrop = (result, query) => {
  if (!result || !Array.isArray(result.results)) return;
  const keep = result.results.filter((r) => !r || !qOnly(query, `${r.url || ""} ${stripT(r.title || "")} ${stripT(r.snippet || "")}`));
  QAN.drop += result.results.length - keep.length;
  result.results = keep;
};
export const answerFirst = (result, query) => {
  const rs = result && result.results;
  if (!Array.isArray(rs) || rs.length < 2 || !answerAsk(query)) return false;
  const ks = rs.map((r, i) => ({ r, i, a: !!r && !r.visual && answers(query, stripT(r.title || ""), stripT(r.snippet || "")) }));
  if (!ks.some((x) => x.a)) return false;
  ks.sort((a, b) => Number(!!(b.r && b.r.visual)) - Number(!!(a.r && a.r.visual)) || Number(b.a) - Number(a.a) || a.i - b.i);
  const before = rs.map((r) => r && r.url).join("\n");
  result.results = ks.map((x) => x.r);
  const moved = result.results.map((r) => r && r.url).join("\n") !== before;
  if (moved) QAN.moved++;
  return moved;
};
globalThis.__ctResults = async (result, query, params, hs) => {
  const t0 = Date.now();
  seoBusy(1); // idle work (page kinds, the eval) waits while any search is being answered
  // v205 (NEXT task 11): a probe or self-check search (server/16-probe.js) is not degoog in use: it never moves the
  // last-search time (installs and idle work don't wait on it) and is never recorded or personalized
  const pk = (() => { try { return probeKind(query); } catch { return ""; } })();
  try { if (!pk) searchSeen(); } catch {}
  // Never "No results found" just because engines were slow (v127; v137: every tab reaches this, see inline.js early): an empty result where an engine timed out or
  // errored is asked again once (engines that answered are cached, so only the slow ones run again)
  try {
    const bad = (result.engineTimings || []).some((t) => t && ((t.status && t.status !== "ok") || t.errorReason)); // v137: an error reason with an "ok" status counts too
    // task 44: "asks again for longer": a second ask when the first retry still got nothing (not past 6 s)
    for (let i = 0; i < 2 && hs && Array.isArray(result.results) && !result.results.length && bad && Date.now() - t0 < 6000; i++) {
      const r2 = await hs({ query: meanQual(query, mtType(params), params && params.page), ...(params || {}) }); // v247: as the engines were first asked
      if (r2 && Array.isArray(r2.results) && r2.results.length) { result.results = r2.results; if (r2.engineTimings) result.engineTimings = r2.engineTimings; }
    }
  } catch {}
  try { thWarm(result, params); } catch {} // v243 (task 40): Images thumbnails start downloading to the PC now (server/17)
  if (mtType(params) === "web" && Number((params && params.page) || 1) <= 1) { const tm = teamNow(query); if (tm) result.ctTeam = tm; }
  const fxP = fixWith(result, query, params, t0).catch(() => {}); // v262: alongside everything below, awaited before the end
  const tm = Date.now();
  try { await meantSwap(result, query, params, hs); } catch {} // v189: the search as meant, read from its results
  try { dictDrop(result, query); } catch {} // v216 (task 17): dictionary pages never reach any tab, box or AI input
  try { qOnlyDrop(result, query); } catch {} // v256 (task 58): results sharing only the question's frame leave
  const tab = mtType(params); // task 44 (server/18): Videos holds only videos; an empty tab gets the next best thing
  try { mtVideosOnly(result, tab); } catch {}
  try { if (!pk && !result.results.length) { await mtFill(result, query, params, hs); dictDrop(result, query); } } catch {}
  const ph = { meant: Date.now() - tm, rank: 0, widen: 0 }; // v213 (task 19): where the hook's time goes
  try { engAdd(result.engineTimings); } catch {}
  let rkp = null; try { rkp = rkPre(result); } catch {} // v207 (task 14): degoog's merge order, for server/15-rk
  try { if (googleLead(result, query, tab)) LEAD.led++; LEAD.n++; } catch {}
  try { answerFirst(result, query); } catch {} // v256 (task 58): a "why ..." question's answer pages first
  // M4: the search's meaning vector is asked alongside the reranker (cached; also what the recorder stores).
  // Task 69 (rule 4: personal order from the stored profile + the words only, never timing): the personalized order
  // waits for that ask to settle (embFor's own timeout, no race), so a first load and a reload use the same vector.
  // It runs beside the reranker + widen, so it adds no wait unless the embed model is slower than both.
  const pv = {};
  let pvP = null;
  try { if (!pk && persLiveReady()) pvP = embFor([normQ(query)]).then((e) => { if (e && e[0]) pv.v = f16(e[0]); }, () => {}); } catch {}
  try {
    // v187: the top box's model work starts as soon as the engines answered (Web page 1), in parallel with the reranker's
    // wait (hook median 0.8 s), so the page's ask finds it running or done (cached per search words). v282 (task 42):
    // the streamed AI answer (server/11-aiw), no longer the glance facts (model-filled cards: 1 in the v278 sample; the
    // glance ask held the GPU ahead of the answer)
    try {
      const gq = String(query || "").trim();
      if (gq && !gq.startsWith("!") && mtType(params) === "web" && Number((params && params.page) || 1) <= 1 && Array.isArray(result.results) && result.results.length >= 2)
        aiwJob({ q: gq, r: result.results.slice(0, 6).map((r) => ({ t: stripT(r.title || ""), s: stripT(r.snippet || ""), u: r.url })) });
    } catch {}
    try { mtApply(result, tab); } catch {} // channels the video engines already sent: oEmbed only fills the rest
    const main = (async () => { const a = Date.now(); await ctResults(result, query, params); try { relLead(result, query); } catch {} const b = Date.now(); ph.rank = b - a; await widen(result, query, params, hs); ph.widen = Date.now() - b; })();
    await Promise.all([main, chWith(result, net, CH_WAIT_MS, main)]);
    if (!result.ctFall) try { mtVideosOnly(result, tab); } catch {} // widen can bring more
    try { mtApply(result, tab); } catch {}
    try { dictDrop(result, query); } catch {} // widen can bring more
    try { rkAdd(result, query, params, rkp, pk); } catch {} // v207: is the best result for the intent in the top 3, per order
    let live = null;
    if (pvP) await pvP;
    if (!pk) try { live = persLive(result, query, params, pv.v || null); } catch {}
    if (!pk) try { recSearch(result, query, params, Date.now(), live); } catch {} // Personalized results on only (Settings); nothing otherwise
  } finally {
    await fxP;
    // v189 meantSwap searched what was meant: that is the line, whatever the typo check said
    if (result.ctMeant && result.ctFix) delete result.ctFix;
    try { thWarm(result, params); } catch {} // a typo re-search or widen brought other pictures
    speedAdd(SPEED.hook, Date.now() - t0);
    try { spdHook(result, params, pk, Date.now() - t0, ph); } catch {}
    seoBusy(-1);
    try { if (seoQueue(result) && !process.env.CT_NO_TIMERS) { const t = setTimeout(() => seoDrain(), 0); if (t.unref) t.unref(); } } catch {}
  }
};

// ===== Video channels (v164) =====
// The user: related results stack "thru very specific category like same website or same channel ... pick the best
// category". Engines don't say whose channel a video is, so each YouTube result's channel comes from YouTube's public
// oEmbed answer (only the video's own address is sent, never the search), cached per video for the server's life;
// asked side by side with the reranker and waited for no longer than CH_WAIT_MS (a late answer fills the cache for
// the next look). result.results[i].ctCh = channel name -> inline.js keeps it (__ctCHW) for the page's stacking.
// task 44: 1200 -> 250 ms (the Videos hook's p50 was this wait); most channels now come with the engines' answers (18)
const CH_WAIT_MS = 250, CHC = new Map();
export const ytId = (u) => {
  try {
    const x = new URL(u), h = x.hostname.replace(/^(?:www|m|music)\./, "");
    if (h === "youtu.be") return /^\/([\w-]{11})/.exec(x.pathname)?.[1] || "";
    if (h !== "youtube.com") return "";
    const v = x.searchParams.get("v");
    if (v && /^[\w-]{11}/.test(v)) return v.slice(0, 11);
    return /^\/(?:shorts|live|embed)\/([\w-]{11})/.exec(x.pathname)?.[1] || "";
  } catch { return ""; }
};
const chOf = (id, get) => {
  if (CHC.has(id)) return Promise.resolve(CHC.get(id));
  const p = get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`, { timeout: 4000, max: 50000, accept: "application/json" }).then((r) => {
    let n = "";
    try { n = r.status === 200 ? String(JSON.parse(r.text).author_name || "").trim().slice(0, 80) : ""; } catch {}
    if (r.status === 200 || r.status === 401 || r.status === 404) CHC.set(id, n); else CHC.delete(id); // gone or private: no channel, known
    return n;
  });
  CHC.set(id, p);
  if (CHC.size > 5000) CHC.delete(CHC.keys().next().value);
  return p;
};
// Task 69: `also` = the rest of the results hook (rank + widen). While it still runs, waiting costs nothing, so channels
// are waited for until it ends (never less than `wait`): the Web list's per-channel stacks match a reload's far more often.
export const chWith = async (result, get = net, wait = CH_WAIT_MS, also = null) => {
  const rs = (result && Array.isArray(result.results) ? result.results.slice(0, 60) : []).filter((r) => r && !r.ctCh && ytId(r.url));
  if (!rs.length) return;
  const run = Promise.all(rs.map((r) => chOf(ytId(r.url), get).then((n) => { if (n) r.ctCh = n; }, () => {})));
  const cap = new Promise((r) => { const t = setTimeout(r, wait); if (t.unref) t.unref(); });
  await Promise.race([run, Promise.all([cap, Promise.resolve(also).catch(() => {})])]);
};

// Task 69 slice 9: the page's own ask for the channels its Videos lacked (chWith's wait ran out; page/03 vidLate):
// waited for fully (chOf's own 4 s, one more try after a failed answer), so the page restacks the way a reload
// draws it. Only video ids come in (never the search); answers fill the same cache chWith reads.
export const chFor = async (ids, get = net) => {
  const ok = [...new Set(Array.isArray(ids) ? ids : [])].filter((x) => /^[\w-]{11}$/.test(x)).slice(0, 60), out = {};
  await Promise.all(ok.map((id) => chOf(id, get).catch(() => { CHC.delete(id); return ""; }).then((n) => (n || CHC.has(id) ? n : chOf(id, get).catch(() => { CHC.delete(id); return ""; }))).then((n) => { if (n) out[id] = n; })));
  return out;
};

// ===== Thin Web results look wider (v160) =====
// A niche subtopic (a game feature asked as a question) got two off-topic Web results while the same search's Top
// stories had the right pages: the engines' web index matched the question words, not the topic. When the reranker
// finds fewer than WIDE_MIN results about the search on Web page 1, the same search is asked again in plain words
// (question words and "?" dropped) and on the news engines, side by side and no longer than WIDE_MS; their results
// the reranker scores as about the search (≥ WIDE_REL) join the list after the on-topic ones, before the off-topic
// ones (which the page folds as before). Nothing changes when Web already has enough, or nothing can be scored.
const WIDE_MIN = 3, WIDE_REL = 0.1, WIDE_MS = 2500, WIDE_MAX = 8;
const QWORD = /^(?:what|whats|what's|how|who|whom|whose|when|where|why|which|is|are|was|were|can|could|does|do|did|should|will|would|has|have)\s+/i;
export const relaxQ = (q) => {
  let s = String(q || "").trim().replace(/[?!.]+$/, "").trim();
  for (let i = 0; i < 2 && QWORD.test(s); i++) s = s.replace(QWORD, "");
  s = s.replace(/\s+/g, " ").trim();
  return s.split(" ").length >= 2 && s.toLowerCase() !== String(q || "").trim().toLowerCase() ? s : "";
};
// v185: on topic = above the eval's fold line (server/13 foldLine, the page's FOLD: at or below it a result is folded);
// no eval yet = every scored result counts as on topic, as the page folds none by the AI then
const aiOnTopic = (s) => { const f = foldLine(); return f == null || s > f; };
export const widen = async (result, query, params, hs, rank = rankPart) => {
  const type = mtType(params);
  if (!hs || !result || !result.ctAi || type !== "web" || Number((params && params.page) || 1) > 1 || !Array.isArray(result.results)) return;
  const q = String(query || "").trim().slice(0, 300);
  if (!q || q.startsWith("!")) return;
  const on = result.results.filter((r) => r && typeof r.ctRel === "number" && aiOnTopic(r.ctRel));
  if (on.length >= WIDE_MIN) return;
  const rq = relaxQ(q);
  const asks = [hs({ query: q, ...(params || {}), type: "news", searchType: "news", page: 1 })];
  if (rq) asks.push(hs({ query: rq, ...(params || {}), type: "web", searchType: "web", page: 1 }));
  const cap = new Promise((r) => { const t = setTimeout(() => r(null), WIDE_MS); if (t.unref) t.unref(); });
  const got = await Promise.all(asks.map((p) => Promise.race([Promise.resolve(p).catch(() => null), cap])));
  const seen = new Set(result.results.map((r) => r && r.url)), extra = [];
  for (const g of got) for (const x of (g && Array.isArray(g.results) ? g.results : [])) {
    if (!x || !/^https?:\/\//.test(x.url || "") || seen.has(x.url) || extra.length >= WIDE_MAX * 2) continue;
    seen.add(x.url);
    const { ctRel, ctBest, ...rest } = x; // its own search's scores were for other words
    extra.push(rest);
  }
  if (!extra.length) return;
  const tmp = { results: extra };
  await rank(tmp, q, extra, "web");
  if (!tmp.ctAi) return; // not scored: no way to know they're about the search
  const keep = extra.filter((r) => typeof r.ctRel === "number" && r.ctRel >= WIDE_REL).sort((a, b) => b.ctRel - a.ctRel).slice(0, WIDE_MAX);
  if (!keep.length) return;
  for (const r of keep) r.ctWide = 1;
  const off = result.results.filter((r) => !on.includes(r));
  result.results = [...on, ...keep, ...off];
};

// ===== Google's order leads (v153) =====
// The user wants Google's big-data ranking, not degoog's vote count: Google (Startpage) found the right explainer
// first while degoog's merge (+5 for each extra engine that has a result) let pages two engines agreed on outrank it.
// With the merge's own per-engine positions (ctPos, patched in by inline.js) every result Google ranked comes first in
// Google's order; the other engines' results only fill in after them, in degoog's order. Pictures stay first as degoog
// has them, and a search Google didn't answer keeps degoog's order (both without site rules since task 88). The answer AI only folds off-topic results (page relPass),
// it never reorders.
const GOOGLE = /startpage|google/i;
const LEAD = { n: 0, led: 0 };
// v211 (NEXT task 14, GATE v211): a search that is a site's name gets that site first (navLead): Alex's screenshot
// "something borrowed blooms" had 2 reddit threads above the brand's own site, and the ranking check (rk.nav, 2026-12-07)
// had the named site in Startpage's top 3 on 5 of 13 such searches, Bing's on 12 of 13. Only when some engine (any)
// has that site in its own top 3, so a look-alike name deep in the list never jumps up; pictures stay first. Its first result moves; the rest of the order is unchanged.
// v300-v305 added more terms (agreement, anti-SEO list, social, stale text, Prefer/Lower, forum-by-intent, reranker);
// task 88 (Alex 2026-12-11 "rework this thing entirely", GATE v329) replayed each alone on test/replay.js (14 searches
// incl. every ranking complaint) and read feed rk (v327: info dgSp 652/1590 vs Google 665/1590 = no gain; nav dgSp
// 62/84 vs 56/84 = gain). The named-site lift clearly helped (12/14 vs Google's 8/14); agreement (4/14), forum (9/14,
// wrong on opinion searches), social and stale text (rows where they fire: no gain) and Prefer/Lower (Alex's plan) are
// deleted. Kept although the replay can't judge them (Alex 06:55 UTC: anti-SEO "never be dropped"; a push the replay
// never exercises is no proof): anti-SEO (public lists, sites auto-Lowered from your searches, this page's own signs:
// copies, stale "best 20XX" lists, the model's mass-produced verdict), applied ONCE here, and the reranker term (relLead).
// Order = Google's own positions; results Google didn't rank follow in degoog's merge order WITHOUT site rules
// (ctBase, the score before your stored Prefer/Lower: those are kept in degoog's list but no longer applied).
// Hide is degoog's own filter. Pictures stay first. ONE place decides order: here; the page never reorders.
export const LEADW = { nav: 12, seo: 8 };
// Search intent from the words alone (rk per intent reads result.ctIntent; it moves nothing)
const I_OPIN = /\b(best|top \d+|worst|better|review|reviews|vs|versus|alternatives?|recommend(ed|ations?)?|compare|comparison|reddit|forums?|discussion|opinions?|worth it|any good|should i|anyone|experiences?|thoughts on|tips|ideas|advice)\b/;
const I_HOW = /^(how (to|do|can|should|does)|ways to|steps to)\b|\b(fix|error|install|set ?up|tutorial|not working|troubleshoot|configure|command|crash(es|ing)?)\b/;
const I_BUY = /\b(buy|price|prices|cheap|cheapest|deals?|discount|coupon|for sale|shop|order online)\b/;
const I_FACT = /^(what|who|whom|when|where|which|why|is|are|was|were|does|did|do|can|define|meaning of|definition of|how (many|much|old|tall|long|far|big))\b|\b(meaning|definition|population|capital of|born|age of|height of|net worth)\b/;
export const queryIntent = (q, nav = false) => {
  const s = String(q || "").toLowerCase().trim();
  if (nav) return "nav";
  if (I_OPIN.test(s)) return "opinion";
  if (I_HOW.test(s)) return "howto";
  if (I_BUY.test(s)) return "product";
  if (I_FACT.test(s)) return "fact";
  return "other";
};
const leadHost = (r) => { try { return new URL(r.url).hostname.toLowerCase().replace(/^(www|m)\./, ""); } catch { return ""; } };
const engPos = (r) => (r.ctPos ? Object.entries(r.ctPos).filter(([k, v]) => typeof v === "number" && !/image|news|video/i.test(k)).map(([, v]) => v) : []);
// "www.easeus.com" -> "easeus", "bbc.co.uk" -> "bbc"
const siteName = (h) => { const L = h.split("."); return String(L[L.length > 2 && L[L.length - 2].length <= 3 ? L.length - 3 : L.length - 2] || "").replace(/-/g, ""); };
export const leadScore = (rs, q = "", tab = "web") => {
  const nav = q ? navName(q) : "";
  const named = (h) => !!nav && h.split(".").slice(0, -1).filter((l) => l !== "www").some((l) => navDist(nav, l) <= 1);
  const gs = rs.map(gPos), maxG = Math.max(-1, ...gs.filter((g) => g != null));
  // The named site: some engine (any) has it in its own top 3, so a look-alike deep in the list never jumps (v211)
  let navSite = "", navP = 3;
  if (nav) rs.forEach((r) => { const h = leadHost(r); if (h && !r.visual && named(h)) for (const p of engPos(r)) if (p < navP) { navP = p; navSite = h; } });
  // Not ranked by Google: degoog's merge order without your stored site rules (ctBase), then the merge order itself
  const base = (r) => (typeof r.ctBase === "number" ? r.ctBase : typeof r.score === "number" ? r.score : 0);
  const rest = rs.map((r, i) => i).filter((i) => gs[i] == null);
  if (rest.some((i) => typeof rs[i].ctBase === "number" && typeof rs[i].score === "number" && rs[i].ctBase !== rs[i].score)) rest.sort((a, b) => base(rs[b]) - base(rs[a]) || a - b);
  const fill = new Map(rest.map((i, k) => [i, maxG + 1 + k]));
  const intent = queryIntent(q, !!navSite);
  // Anti-SEO, once, here (the page no longer moves anything): a listed site always; with "Lower SEO junk automatically"
  // on, a site auto-Lowered from your searches and this page's own signs (core seoSigns, as the page used to judge them)
  let sig = {}, auto = new Set();
  if (SEO_ON) {
    try { sig = seoSigns(rs.filter((r) => !r.visual).map((r) => ({ url: r.url, title: r.title || "", snippet: r.snippet || r.description || "", mass: !!r.ctSeo })), null).urls; } catch {}
    try { auto = new Set(autoList()); } catch {}
  }
  // Task 91: a sign lowers that result only, never its site's other results; a list never lowers the site the search
  // names ("easeus", "wondershare filmora"); a year the search asks for is not a stale list
  const words = new Set([...String(q || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4), nav]);
  const years = String(q || "").match(/\b20\d\d\b/g) || [];
  const seoOf = (r) => {
    if (r.visual) return false;
    const h = leadHost(r), d = regDomain(h, null);
    const listed = !words.has(siteName(h)) && seoListed(r.url, tab === "images");
    const signs = (sig[r.url] || []).filter((w) => !(w === "stale" && years.some((y) => String(r.title).includes(y))));
    return listed || auto.has(d) || auto.has(h) || signs.length > 0;
  };
  const ks = rs.map((r, i) => ({ r, i, e: gs[i] != null ? gs[i] : fill.get(i), g: gs[i], why: [], nav: false, intent, listed: false }));
  for (const x of ks) if (seoOf(x.r)) { x.e += LEADW.seo; x.listed = true; x.why.push("seo"); }
  // Only the named site's best-placed result moves up; the rest of the order is unchanged
  const nx = navSite ? ks.filter((x) => !x.r.visual && !x.listed && leadHost(x.r) === navSite).sort((a, b) => a.e - b.e || a.i - b.i)[0] : null;
  if (nx) { nx.e -= LEADW.nav; nx.nav = true; nx.why.push("nav"); }
  return ks;
};
export const googleLead = (result, q = "", tab = "web") => {
  const rs = result && result.results;
  if (!Array.isArray(rs) || rs.length < 2) return false;
  const ks = leadScore(rs, q, tab);
  result.ctIntent = ks[0].intent; // per-search intent (rk per intent reads it; never the words)
  ks.sort((a, b) => Number(!!b.r.visual) - Number(!!a.r.visual) || a.e - b.e || a.i - b.i);
  const before = rs.map((r) => r.url).join("\n");
  result.results = ks.map((x) => { x.r.ctWhy = x.why.length ? x.why.join(",") : undefined; x.r.ctE = x.e; return x.r; });
  const after = result.results.map((r) => r.url).join("\n");
  if (ks.some((x) => x.nav) && after !== before) NAVL.n++;
  if (after !== before) SEOL.moved += ks.filter((x) => x.listed).length;
  return ks.some((x) => x.g != null);
};
// v301 (NEXT task 86 slice 2c, GATE v301): the reranker enters the one score as a per-search RELATIVE term. Raw ctRel sat at
// 0.97-1.0 on 30/30 'desmos' results, so the odds scale (logit) is used and each result is judged against the median of
// its own search: +-RELW positions at most (full at 2 logits from the median); a search whose scores span < 1 logit
// (saturated, nothing to tell apart) or with < 4 scored results is left alone. Runs after ctResults, on leadScore's e.
export const RELW = 5;
export const RELD = { n: 0, moved: 0 };
const logit = (p) => { const c = Math.min(0.9999, Math.max(0.0001, p)); return Math.log(c / (1 - c)); };
export const relLead = (result, query = "") => {
  const rs = result && result.results;
  if (!Array.isArray(rs) || rs.length < 4) return false;
  const sc = rs.filter((r) => r && !r.visual && typeof r.ctRel === "number" && typeof r.ctE === "number");
  if (sc.length < 4) return false;
  const ls = sc.map((r) => logit(r.ctRel)).sort((a, b) => a - b);
  if (ls[ls.length - 1] - ls[0] < 1) return false;
  const med = ls[Math.floor(ls.length / 2)];
  RELD.n++;
  const d = (r) => Math.max(-1, Math.min(1, (logit(r.ctRel) - med) / 2));
  const ix = new Map(rs.map((r, i) => [r, i]));
  const set = new Set(sc);
  const e = (r) => (set.has(r) ? r.ctE - RELW * d(r) : typeof r.ctE === "number" ? r.ctE : ix.get(r));
  const before = rs.map((r) => r.url).join("\n");
  const out = rs.slice().sort((a, b) => Number(!!b.visual) - Number(!!a.visual) || e(a) - e(b) || ix.get(a) - ix.get(b));
  for (const r of sc) if (Math.abs(d(r)) >= 0.5) r.ctWhy = `${r.ctWhy ? r.ctWhy + "," : ""}${d(r) > 0 ? "rel+" : "rel-"}`;
  result.results = out;
  const moved = out.map((r) => r.url).join("\n") !== before;
  if (moved) { RELD.moved++; try { answerFirst(result, query); } catch {} }
  return moved;
};
export const NAVL = { n: 0 };
export const leadStatus = () => (LEAD.n ? `${LEAD.led}/${LEAD.n}` : "");

// ===== Engine health from your own searches (v152) =====
// Which engines actually answered each search, from degoog's own engineTimings ({name, time, resultCount, status,
// errorReason}): no extra requests and nothing about the searches themselves. Kept per engine over its last 50 answers,
// shown on /status as eng: {name: {n, empty, ms, why}} so a dropped engine (Startpage blocked through WARP, a
// captcha, a timeout) is visible from the status feed instead of silently leaving one engine's results.
const ENG = new Map(); // name -> [{ok, ms, why}], newest last
const engFailing = () => [...ENG].filter(([, a]) => a.length && !a[a.length - 1].ok).map(([n]) => n).sort().join(",");
const engAdd = (timings) => {
  if (!Array.isArray(timings) || !timings.length) return;
  const before = engFailing();
  for (const t of timings) {
    if (!t || !t.name) continue;
    const why = t.errorReason || (t.status && t.status !== "ok" ? String(t.status) : "");
    const a = ENG.get(t.name) || [];
    a.push({ ok: !why && +t.resultCount > 0, ms: +t.time || 0, why: String(why).slice(0, 80) });
    if (a.length > 50) a.shift();
    ENG.set(t.name, a);
  }
  // An engine starting or stopping to answer is news: the status feed gets it now, not at the next 6-hourly post
  if (engFailing() !== before) globalThis.__ctStatusSoon?.();
};
export const engStatus = () => Object.fromEntries([...ENG].sort().map(([n, a]) => [n, {
  n: a.length,
  empty: a.filter((x) => !x.ok).length,
  ms: median(a.filter((x) => x.ok).map((x) => x.ms)),
  ...(a.findLast((x) => x.why) ? { why: a.findLast((x) => x.why).why } : {}),
}]));
const ctResults = async (result, query, params) => {
  try { return await ctResults0(result, query, params); } finally {
    try { const q = String(query || "").trim().slice(0, 300), kn = kpQuery(q); kpbOpen([kn && kn.toLowerCase(), q.toLowerCase()]); } catch {}
  }
};
const ctResults0 = async (result, query, params) => {
  const type = mtType(params);
  if (!result || !Array.isArray(result.results) || !query) return; // v199: Videos ranked too (relevance on every tab)
  const q = String(query).trim().slice(0, 300);
  const rs = result.results.slice(0, 60);
  if (!rs.length || q.startsWith("!")) return;
  // Publisher names and the reranker run side by side (they used to add up)
  const doi = doiNames(result.results).then((n) => { if (n) result.ctPub = 1; }, () => {});
  // The glance card's data comes with the results (v140): the page has it in the pass that draws them, on a reload and
  // after a tab switch too, so the top spot is decided before paint (it used to arrive late and the card was skipped).
  // Asked in parallel with the reranker; a slow Wikidata answer only waits sideWait (M7), then lands in the cache.
  // v194: the name's own card (kpFor, with its meanings) and the card for what the RESULTS are about (kpFromResults:
  // an encyclopedia article most top titles name, else the name most top titles share) are asked side by side; the
  // second rides along as kp.res and the page uses it when the first doesn't pass kpMatch (any wording: "how did
  // <name> die" gets the same card as "<name>"). Meanings get their /embed shares (kp.ms, meanScores) when in time.
  // v232 (SNIPPETS Round 2 rule 1): the meanings row comes with the results on EVERY tab (page 1) and they wait for it
  // (up to sideWait; kpFor already started before the engines, __ctPre), so it is drawn with them, never later.
  // The meanings' shares are a function of the meanings + the Web results (meanFor, task 69): every tab and device
  // orders the pills, and picks the default, the same way.
  const pg1 = Number((params && params.page) || 1) <= 1, p1 = type === "web" && pg1, kn = pg1 ? kpQuery(q) : null;
  const ent = p1 ? kpFromResults(rs.map((r) => ({ url: r && r.url, title: stripT(r && r.title) }))) : null;
  const n = (kn || q).toLowerCase();
  const vP = kn ? kpFor(kn).catch(() => null) : Promise.resolve(null);
  const msP = vP.then((v) => (v && v.alts && v.alts.length > 1 ? meanFor(n, v, rs, type === "web") : null)).catch(() => null);
  // Task 69 (sameness): the card's three parts (the name's card, the results' own card, the meanings' shares) make ONE
  // bundle, put on the results only once all three are settled, never a part that beat a timer. A bundle not done by
  // sideWait is kept in flight by name (KPB) and the page's own /kp ask waits for it (kpBundle), so the page ends with
  // the same card and pill order whichever part was quicker (the /kp route alone has no kp.res nor kp.ms).
  const entP = ent ? (ent.wiki ? kpByTitle(ent.wiki) : kpFor(ent.name)).catch(() => null) : Promise.resolve(null);
  const bundle = kn || ent ? Promise.all([vP, entP, msP]).then(([v, rc, ms]) => kpMake(v, rc, ms), () => null) : null;
  if (bundle) kpbPut([n, kn && kn.toLowerCase(), q.toLowerCase()], bundle);
  const wait = () => new Promise((r) => { const t = setTimeout(r, sideWait(SPEED.kp)); if (t.unref) t.unref(); });
  const kpw = bundle ? Promise.race([bundle.then((kp) => { if (kp) result.ctKp = { n, kp }; }), wait()]) : null;
  const meanW = kn ? Promise.race([Promise.all([vP, msP]), wait()]) : null;
  // The product / repo / package / paper card's data rides with the results too (v149 ⚑ "yamaha dbr10": asked only
  // after paint, the card came late, went below the screen and a store's sales sentence held the top spot instead of
  // the card's specs, rating and list price). Same top pages the card is made from; waits no longer than the
  // reranker already does (they run side by side), a late answer lands in productFor's cache for the page's own ask.
  const pw = type === "web" && Number((params && params.page) || 1) <= 1 ? prodWith(result, q, rs) : null;
  // v213 (NEXT task 19, Alex: "optimize everything for speed"): the top box's data never holds the results. Whatever
  // the card / product asks have by the time the reranker's part is done rides along (they ran side by side); a later
  // answer lands in their caches, the page's own ask gets it and fills the top box in place (page/10 kpPass late,
  // productPass: same size, nothing moves). They used to hold every fresh page-1 Web search up to 1.6 s (sideWait):
  // productFor reads up to 6 result pages (feed median 756 ms) while the reranker needs ~190 ms.
  try { await rankPart(result, meanQual(q, type, params && params.page), rs, type, type === "web" && p1 ? String(q || "").trim().toLowerCase() : ""); } finally {
    await doi;
    if (meanW) await meanW; // v232: the meanings row's data before the results leave (rule 1)
    const side = [kpw, pw].filter(Boolean);
    if (side.length) {
      const held = await Promise.race([Promise.all(side).then(() => false), new Promise((r) => setTimeout(() => r(true), 0))]);
      if (held && p1) SPDS.late++;
    }
  }
};
// Task 69: the card bundle as ctResults makes it, by name (kpMake: pure, from the three parts). KPB keeps the latest
// bundle per name (in flight or done; a newer search for the name replaces it), at most 500 names.
export const kpMake = (v, rc, ms) => {
  let res = null;
  if (rc) { const { alts, cards, ms: _m, res: _r, ...c } = rc; res = c; }
  if (res && !(res.title && !(v && v.title === res.title))) res = null;
  if (!v && !res) return null;
  return { ...(v || {}), ...(res ? { res } : {}), ...(ms ? { ms } : {}) };
};
// __ctPre (before the engines) marks the name pending (KPD) so a /kp ask that comes before the results waits for this
// search's bundle too; ctResults always settles it (its bundle, or "none": the plain card).
const KPB = new Map(), KPD = new Map();
export const kpbPut = (names, p) => {
  for (const k of new Set(names.filter(Boolean))) { const r = KPD.get(k); if (r) { KPD.delete(k); r(p); } KPB.delete(k); KPB.set(k, p); }
  while (KPB.size > 500) KPB.delete(KPB.keys().next().value);
};
export const kpbPend = (k) => { if (!k || KPD.has(k)) return; let r; const p = new Promise((x) => { r = x; }); kpbPut([k], p); KPD.set(k, r); };
const kpbOpen = (names) => { for (const k of names) { const r = k && KPD.get(k); if (r) { KPD.delete(k); KPB.delete(k); r(undefined); } } };
// The /kp route: the bundle for this name when a search made one (waited for, it settles when Wikidata and the
// embedder answer or fail), else the name's plain card. Bounded by RANK_RUN_MS so a hung part can't hold the page.
export const kpBundle = async (q, plain) => {
  const p = KPB.get(String(q || "").trim().toLowerCase());
  if (p) { const kp = await Promise.race([p, new Promise((r) => { const t = setTimeout(() => r(undefined), RANK_RUN_MS); if (t.unref) t.unref(); })]); if (kp !== undefined) return kp; }
  return plain();
};
// Task 69 (Alex 2026-12-10: sameness by function, never a freeze; replaces v232's "first answer kept 12 h"): the
// meanings' shares are a function of meanScores' own input (the name's meanings + the top 10 results' titles and
// snippets), memoised by that input (MEANC). Every tab orders the pills and picks the default the same way: the Web
// tab's shares for the name (MEANW, from its latest Web results) are used on the other tabs and by meanQual; a tab
// with no Web shares for the name yet uses its own results.
const MEANC = new Map(), MEANW = new Map();
const capM = (m, n) => { while (m.size > n) m.delete(m.keys().next().value); };
export const meanSeed = (n, ms) => { MEANW.delete(n); MEANW.set(n, ms); }; // tests
const meanKey = (v, rs) => JSON.stringify([(v.alts || []).map((a) => [a.id, a.label, a.desc]), (rs || []).slice(0, 10).map((r) => [stripT(r && r.title), stripT(r && r.snippet)])]);
export const meanFor = async (n, v, rs, web = true, score = meanScores) => {
  if (!web && MEANW.has(n)) return MEANW.get(n);
  const k = meanKey(v, rs);
  let p = MEANC.get(k);
  if (!p) { p = Promise.resolve().then(() => score(v, rs)).catch(() => null); MEANC.set(k, p); capM(MEANC, 2000); p.then((x) => { if (!x && MEANC.get(k) === p) MEANC.delete(k); }); }
  const ms = await p;
  if (ms && web) { MEANW.delete(n); MEANW.set(n, ms); capM(MEANW, 2000); }
  return ms;
};
// v247 (task 56, Alex 2026-12-09 "something" + "Beatles song" pill showed Something Corporate merch): the meanings row's
// first pill is the plain search and is on by default; on Images, Videos and News (page 1) the search then carries
// that meaning ("something Beatles song") to the engines and to the rankers/image AI, so off-meaning pictures are
// dropped by the same AI rule as Web. Needs the row's data already in hand (the name's card lookup + the shares kept
// per name by any earlier tab): else, and for a search with one meaning or one already switched to a pill, unchanged.
const MEAN_QT = new Set(["images", "videos", "news"]);
export const meanQual = (q, type, page) => {
  try {
    if (!MEAN_QT.has(String(type || "")) || Number(page || 1) > 1) return q;
    const s = String(q || "").trim(), kn = kpQuery(s);
    if (!kn || kn.toLowerCase() !== s.toLowerCase()) return q;
    const ms = MEANW.get(kn.toLowerCase()), v = kpPeek(kn);
    if (!ms || !v || !Array.isArray(v.alts) || v.alts.length < 2) return q;
    if (!v.alts.every((a) => typeof ms[a.id] === "number")) return q;
    const best = v.alts.reduce((b, a) => (ms[a.id] > ms[b.id] ? a : b), v.alts[0]);
    const t = chipText(best), sw = meanWords(s);
    if (!t || [...meanWords(t)].every((w) => sw.has(w))) return q;
    return `${s} ${t}`;
  } catch { return q; }
};
globalThis.__ctQ = (query, params) => meanQual(query, mtType(params), params && params.page);
// v232: called by degoog's search route BEFORE the engines are asked (install.ps1 patch): the name's Wikidata lookup
// (meanings row + card) runs during the engine wait, so the results rarely wait for it
globalThis.__ctPre = (query, params) => {
  try {
    mtHook(); // task 44: the video and science engines keep their answers' channel / journal fields (server/18)
    const q = String(query || "").trim().slice(0, 300);
    if (!q || q.startsWith("!") || Number((params && params.page) || 1) > 1) return;
    const kn = kpQuery(q);
    if (kn) { kpFor(kn).catch(() => {}); if (mtType(params) === "web") kpbPend(kn.toLowerCase()); }
    check(q).catch(() => {}); // v262: the typo check too, so it's in hand for the results (fixWith below)
  } catch {}
};
// v262 ⚑ (1796874798385, phone Images: no "Did you mean" where Web had one): the typo answer comes WITH the results on
// every tab (page 1), like the card data (ctKp), as result.ctFix {q, j} -> inline.js __ctFIXW -> page/04 ready("fix").
// The page's own /fix ask stays; this only makes sure a fast tab (Images) has it in the same pass that draws the
// results. Started before the engines (__ctPre) and cached, so it is normally done already; it never holds the results
// past FIX_WAIT_MS from the hook's start (a slow suggestion lookup = the page's own ask, as before).
const FIX_WAIT_MS = 300;
export const fixWith = async (result, query, params, t0 = Date.now()) => {
  const q = String(query || "").trim().slice(0, 300);
  if (!result || !q || q.startsWith("!") || Number((params && params.page) || 1) > 1) return;
  const cap = new Promise((r) => { const t = setTimeout(() => r(null), Math.max(0, t0 + FIX_WAIT_MS - Date.now())); if (t.unref) t.unref(); });
  const j = await Promise.race([check(q).catch(() => null), cap]);
  if (j) result.ctFix = { q: norm(q), j: { fix: j.fix || null, words: j.words || [], dym: j.dym || null, via: j.via || "" } };
};
// Task 69 (sameness): the product / repo / JSON-LD card's data per search (PRDB: the latest per search, at most 500).
// prodWith keeps its run here; the page's own /product ask (when the run missed the results) gets that same run
// (top 10 with titles, srcFor over the same 6) instead of a second one over its own top 6, so the card no longer
// depends on which one was quicker. Bounded by RANK_RUN_MS; no run for the search -> the route's own (plain).
const PRDB = new Map();
export const prbPut = (q, p) => { const k = String(q || "").trim().toLowerCase(); PRDB.delete(k); PRDB.set(k, p); capM(PRDB, 500); };
export const prodBundle = async (q, plain) => {
  const p = PRDB.get(String(q || "").trim().toLowerCase());
  if (p) { const j = await Promise.race([p, new Promise((r) => { const t = setTimeout(() => r(undefined), RANK_RUN_MS); if (t.unref) t.unref(); })]); if (j) return j; }
  return plain();
};
export const prodWith = (result, q, rs, check = publicUrl) => {
  // up to 10 pages: a host skipped for blocking gives its place to the next result (v196, productFor reads 6)
  const xs = rs.filter((r) => r && /^https?:\/\//.test(r.url || "")).slice(0, 10), us = xs.map((r) => r.url);
  if (!us.length) return null;
  const data = Promise.all([productFor(q, us, check, xs.map((r) => stripT(r.title))), srcFor(us.slice(0, 6)).catch(() => null)]).then(([v, src]) => ({ v: v || null, src: src || null, ld: ldFor(q) }), () => null);
  prbPut(q, data);
  // a recipe search says "nothing" too, so the page never opens its slot for a list that isn't coming (task 85)
  const run = data.then((j) => { if (j && (j.v || j.src || j.ld || /\brecipes?\b/i.test(q))) result.ctProd = { n: q.toLowerCase(), v: j.v, src: j.src, ...(j.ld ? { ld: j.ld } : {}) }; });
  return Promise.race([run, new Promise((r) => { const t = setTimeout(r, sideWait(SPEED.prod)); if (t.unref) t.unref(); })]);
};
// Task 69 slice 10 (i): the web page 1 search's own rank run, kept per search (RELB, at most 300). A first load whose
// reranker missed rankWait has no ctRel/ctAi on the results; the page's /rel ask gets the same run's scores (waited for
// fully, RANK_RUN_MS) and folds like a reload (which reads AIC) would. Only the hook's call records one (pub).
const RELB = new Map();
export const relBundle = async (q) => {
  const p = RELB.get(String(q || "").trim().toLowerCase());
  if (!p) return null;
  const g = await Promise.race([p, new Promise((r) => { const t = setTimeout(() => r(null), RANK_RUN_MS); if (t.unref) t.unref(); })]);
  return g || null;
};
const rankPart = async (result, q, rs, type, pub = "") => {
  const key = `${type}|${q}|${rs.map((r) => r.url).join("|")}`;
  let got = AIC.get(key);
  if (!got) {
    let run = INFL.get(key);
    if (!run) {
      const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
      const docs = rs.map((r) => (type === "images" ? `${stripT(r.title)}. Picture from ${host(r.url)}` : type === "videos" ? `${stripT(r.title)}. Video from ${host(r.url)}` : `${stripT(r.title)}. ${stripT(r.snippet)}`).slice(0, 1200));
      const sents = [];
      if (type === "web" && (QLIKE.test(q) || q.split(/\s+/).length >= 2)) rs.slice(0, 6).forEach((r, i) => sentences(r.snippet).slice(0, 4).forEach((x) => sents.push([i, x])));
      run = (async () => {
        const r0 = Date.now();
        const j = await vis("/rank", { q, docs: docs.concat(sents.map(([, x]) => x)) }, RANK_RUN_MS);
        const ms = rankSample(!!j, Date.now() - r0);
        if (ms != null) speedAdd(SPEED.rank, ms);
        if (j) { if (typeof j.gpu === "number") { speedAdd(SPEED.gpu, j.gpu); speedAdd(SPEED.queue, j.wait); } }
        if (!j || !Array.isArray(j.s)) return null;
        const g = { rel: j.s.slice(0, docs.length), best: {} };
        sents.forEach(([i, x], k) => { const v = j.s[docs.length + k]; if (typeof v === "number" && (!g.best[i] || v > g.best[i].p)) g.best[i] = { s: x, p: v }; });
        AIC.set(key, g);
        if (AIC.size > 500) AIC.delete(AIC.keys().next().value);
        return g;
      })().finally(() => INFL.delete(key));
      INFL.set(key, run);
    }
    if (pub) { RELB.delete(pub); RELB.set(pub, run.then((g) => (g ? { u: rs.map((r) => r.url), rel: g.rel } : null))); capM(RELB, 300); }
    const wait = rankWait(SPEED.rank);
    got = !wait ? null : await Promise.race([run, new Promise((r) => { const t = setTimeout(() => r(null), wait); if (t.unref) t.unref(); })]);
    if (!got) return;
  }
  rs.forEach((r, i) => { if (typeof got.rel[i] === "number") r.ctRel = got.rel[i]; if (got.best[i]) r.ctBest = got.best[i]; });
  result.ctAi = 1;
};

