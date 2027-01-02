// ----- answers/09-meaning.js: meaning switcher, images row, !deepl, the one local answer, People also ask -----
// ----- Meaning switcher (spec 9): the search's words name several things (Wikidata items with exactly that
// name and an English Wikipedia article, server/03 kpFor `alts`) -> one row of chips, each a search for one meaning.
// The meaning the results are about is marked as the one you're on: when the page's results cover it and no other.
// Mixed results: nothing marked. Never filters, reorders or learns: a chip is your tap to a new search, and after a
// switch the row stays (sessionStorage, page/10); no "All" pill, the first pill is the plain search (meaningRow).
// No counts or cutoffs: every meaning Wikidata names goes in, in Wikidata's order (its relevance).
const MEAN_STOP = new Set("a an and are as at be by for from in into is it its of on or the to with about after also american british known like main more most other over part such than that their them then there these they this used uses using very were what when where which while within without world".split(" "));
const meanFold = (w) => w.replace(/(?<=\p{L}{3}[^s])s$/u, ""); // plurals: snakes = snake
export const meanWords = (t) => new Set(txtWords(t).filter((w) => w.length > 1 && !MEAN_STOP.has(w) && !/^\d+$/.test(w)).map(meanFold));
// Wikipedia's primary topic for the name: its article is titled with the name alone, no "(qualifier)" (editors give
// that title to the meaning most readers want, from page views and links)
export const prim = (a) => !!a.wiki && !/\(/.test(a.wiki) && [...meanWords(a.wiki)].join(" ") === [...meanWords(a.label)].join(" ");
// v194 chips (the user: no single-word guessing): Wikipedia's own "(qualifier)" when the article has one, else
// Wikidata's short description shortened to fit: whole words up to CHIP_MAX characters (36 at the chip's 14 px is
// ~250 px, so on a 390 px phone the next chip still shows and the row reads as scrollable), dates in brackets dropped
const CHIP_MAX = 36;
export const chipText = (a) => {
  const par = /\(([^()]{2,80})\)\s*$/.exec(String(a.wiki || ""));
  let t = par ? par[1].trim() : String(a.desc || "").replace(/\s*\([^)]*\)/g, "").split(/\s*[;,]\s*/)[0].trim();
  if (t.length > CHIP_MAX) {
    const ws = t.split(/\s+/), out = [];
    for (const w of ws) { if ([...out, w].join(" ").length > CHIP_MAX - 1) break; out.push(w); }
    while (out.length > 1 && MEAN_STOP.has(out[out.length - 1].toLowerCase())) out.pop();
    t = `${out.length ? out.join(" ") : t.slice(0, CHIP_MAX - 1)}…`;
  }
  return t;
};
// ms: each meaning's share of this search's top results by meaning vectors (server/08 meanScores: every top
// result goes to the meaning its /embed vector is closest to; Wikipedia's primary topic adds one prior count), {id:
// share}. With it the chips are ordered by share and the one holding most of the results is marked; without it
// (ct-vision's /embed down) the old word-coverage rule (cov) decides.
export const meaningSwitch = (q, alts, texts, ms) => {
  const s = String(q || "").trim();
  if (!s || !Array.isArray(alts) || alts.length < 2) return null;
  const qw = meanWords(s);
  // Word coverage (fallback): each meaning's own words, its description's (+ label words the search lacks), minus
  // the search's and minus any word another meaning shares (those tell nothing apart)
  const sets = alts.map((a) => { const w = meanWords(a.desc); for (const x of meanWords(a.label)) w.add(x); for (const x of qw) w.delete(x); return w; });
  const count = new Map();
  for (const w of sets) for (const x of w) count.set(x, (count.get(x) || 0) + 1);
  const own = sets.map((w) => [...w].filter((x) => count.get(x) === 1));
  const docs = (texts || []).map((t) => meanWords(t));
  const cov = own.map((ws) => docs.filter((d) => ws.some((x) => d.has(x))).length);
  const scored = !!ms && alts.every((a) => typeof ms[a.id] === "number");
  const sc = alts.map((a) => (scored ? ms[a.id] : undefined));
  let cur;
  if (scored) { const top = sc.indexOf(Math.max(...sc)); cur = sc[top] > 0.5 ? top : -1; }
  else { const top = cov.indexOf(Math.max(...cov)); cur = cov[top] > 0 && cov.every((c, i) => i === top || c === 0) ? top : -1; }
  const chips = [];
  alts.forEach((a, i) => {
    const t = chipText(a);
    if (!t) return;
    const nq = i === cur ? s : `${s} ${t}`;
    if (chips.some((c) => c.text.toLowerCase() === t.toLowerCase() || c.q.toLowerCase() === nq.toLowerCase())) return;
    chips.push({ text: t, q: nq, cur: i === cur, title: `${a.label}: ${a.desc}`, id: a.id || "", cov: cov[i], prim: prim(a), ...(a.of ? { of: a.of } : {}), ...(scored ? { sc: sc[i] } : {}) });
  });
  if (scored) chips.sort((x, y) => y.sc - x.sc);
  // a pill only for a meaning with at least one result clearly about it (share > 0, server/08 meanSort); the
  // row keeps two so a name with Other results still has its Other pill
  const held = scored ? chips.filter((c, i) => c.sc > 0 || i < 2) : chips;
  return held.length >= 2 ? held : null;
};
// ⚑ 1797665350225 / which pill each result belongs to is server/08 meanNear (vectors with measured margins);
// server/11 meanDrop filters every pill's search by it. The page's part is the Other pill (meanOther below).
// M2b (in-tab context, nothing stored): is `q` a re-search of `prev` in other words? One's content words all inside
// the other's ("python sort list" -> "sort a list in python descending"), and not the same words (the same search
// again is a back/reload/repeat: its snippet stays). Exact and data-free; works with ct-vision down.
export const sameMeaning = (q, prev) => {
  const a = meanWords(q), b = meanWords(prev);
  if (!a.size || !b.size) return false;
  if (a.size === b.size && [...a].every((x) => b.has(x))) return false;
  const [s, l] = a.size <= b.size ? [a, b] : [b, a];
  return [...s].every((x) => l.has(x));
};
// (SPEC.md Meanings): the one meanings row, the same on every tab. No "All" pill: the first meaning (most of
// the top results by share sc, else word coverage; ties = Wikipedia's primary topic, then Wikidata's order) is the plain
// search and is on by default; every other pill is the whole search with its qualifier ("mercury planet"). `q` = the
// search on screen: its pill is marked; a search that is none of the row's pills gets no row (null).
// what the search box shows after a pill tap: the typed words, "" when q isn't another pill's
export const meaningTyped = (chips, base, q) => {
  const row = meaningRow(chips, base, q), b = String(base || "").trim();
  return row && String(q || "").trim().toLowerCase() !== b.toLowerCase() ? b : "";
};
// the last pill holds what fits none of the meanings ("<name> Other": server/11 meanPillOf); added only when
// the plain search's results held some (kp.oth, server/11 meanDrop). Never first: share -1 sorts it last in meaningRow.
export const MEAN_OTHER_TEXT = "Other";
export const meanOther = (chips, oth) => (!Array.isArray(chips) || !(oth > 0) || chips.some((c) => c.other) ? chips
  : [...chips, { text: MEAN_OTHER_TEXT, q: "", other: true, title: "Results about none of these meanings", id: "", cov: -1, ...(chips.every((c) => typeof c.sc === "number") ? { sc: -1 } : {}) }]);
// (Alex: a card for every search of a kind): the first meaning holds the results when it has most of them
// (sc > 1/2) or leads the rest clearly (a third of them, 1.5x the runner-up: "iceland" splits between the country and
// the shop chain, "kyoto" between the city and the protocol, and the country / city still has most results)
export const meanLead = (chips, best) => {
  if (!best || typeof best.sc !== "number") return false;
  // a country and its own main island (server/03 islandOf: `of`) are one meaning in this vote
  const one = (c) => c.text === best.text || (!!best.id && (c.of === best.id || (!!best.of && (c.id === best.of || c.of === best.of))));
  const cs = (chips || []).filter((c) => typeof c.sc === "number" && !c.other);
  const sc = Math.max(best.sc, cs.filter(one).reduce((x, c) => x + c.sc, 0));
  if (sc > 0.5) return true;
  const rest = cs.filter((c) => !one(c)).map((c) => c.sc);
  return sc >= 0.3 && sc >= 1.5 * Math.max(0, ...rest);
};
export const meaningRow = (chips, base, q) => {
  if (!Array.isArray(chips) || chips.length < 2) return null;
  const b = String(base || "").trim(), s = String(q || "").trim().toLowerCase();
  if (!b) return null;
  const share = chips.every((c) => typeof c.sc === "number") ? (c) => c.sc : (c) => c.cov || 0;
  const ord = chips.map((c, i) => [c, i]).sort(([x, i], [y, j]) => share(y) - share(x) || !!y.prim - !!x.prim || i - j).map(([c]) => c);
  if (ord[0] && ord[0].other) return null; // only the Other pill would be the default: no row
  const out = ord.map((c, i) => ({ text: c.text, q: i === 0 ? b : `${b} ${c.text}`, title: c.title || "", id: c.id || "", ...(typeof c.sc === "number" ? { sc: c.sc } : {}), prim: !!c.prim, cov: c.cov || 0, ...(c.of ? { of: c.of } : {}), ...(c.other ? { other: true } : {}) }));
  const on = out.findIndex((c) => c.q.toLowerCase() === s);
  return on < 0 ? null : out.map((c, i) => ({ ...c, cur: i === on }));
};

// ----- Images row (spec 12): searches that clearly want pictures, from their words -----
const VISUAL = /\b(?:pictures?|photos?|photographs?|images?|pics?|wallpapers?|logos?|aesthetic|tattoos?|outfits?|hairstyles?|haircuts?|drawings?|paintings?|memes?|gifs?|clipart|inspo|nail designs?|room ideas|decor ideas|cake ideas|what does .+ look like)\b/i;
// …but not tasks about image files ("image processing python", "resize photo", "logo generator")
const NOT_VISUAL = /\b(?:processing|python|javascript|java|css|html|api|upload|resize|crop|compress|convert|converter|format|size|editor|edit|search|generator|ai|dataset|recognition|classification|docker|file|files|link|url|tag|src|alt text|background remover|remove background|to pdf|to text|ocr)\b/i;
export const visualQ = (q) => { const s = String(q || "").trim(); return !!s && !s.startsWith("!") && s.length <= 100 && VISUAL.test(s) && !NOT_VISUAL.test(s); };

// ----- !deepl (spec 14): "!deepl text" or "!deepl de text" -> DeepL's translator with that text (target English
// unless a DeepL target code comes first). URL form from knowledge (#source/target/text), not live-checked.
const DEEPL_TO = new Set(["ar", "bg", "cs", "da", "de", "el", "en", "es", "et", "fi", "fr", "he", "hu", "id", "it", "ja", "ko", "lt", "lv", "nb", "nl", "pl", "pt", "ro", "ru", "sk", "sl", "sv", "th", "tr", "uk", "vi", "zh"]);
export const deeplUrl = (q) => {
  const m = /^\s*!deepl(?:\s+([\s\S]*))?$/i.exec(String(q || ""));
  if (!m) return "";
  let text = (m[1] || "").trim(), to = "en";
  const w = /^([a-z]{2})\s+([\s\S]+)$/i.exec(text);
  if (w && DEEPL_TO.has(w[1].toLowerCase())) { to = w[1].toLowerCase(); text = w[2].trim(); }
  return text ? `https://www.deepl.com/translator#auto/${to}/${encodeURIComponent(text).replace(/%2F/g, "%5C%2F")}` : "https://www.deepl.com/translator";
};

// ----- The one local answer for a search, or null. CMU course numbers are left to the CMU card (network). -----
// (Alex: "why so much of the same info"): a box says each thing once. A line under the value that only
// says the answer again ("15% of 80 = 12" under 12, "0xFF = 255" under 0xFF) keeps the part that shows how it was read;
// a year the head already names ("Ramadan 2027") isn't written again in the value. What a tap copies stays whole.
const ansOnce = (r) => {
  if (!r || r.value == null) return r;
  let v = String(r.value), out = r;
  const ym = /(?:^|\s)(\d{4})\??$/.exec(String(r.label || ""));
  if (r.kind === "date" && ym && v.includes(`, ${ym[1]}`)) { v = v.split(`, ${ym[1]}`).join(""); out = { ...out, value: v, copy: out.copy || r.value, say: r.value }; }
  if (typeof r.detail !== "string" || r.cv) return out; // a converter draws its own rule line, not this one
  const vs = [v, v.replace(/^[+]/, "")];
  const segs = r.detail.split(" · ").map((x) => {
    let t = x;
    for (const w of vs) { if (t.endsWith(` = ${w}`)) t = t.slice(0, -(w.length + 3)); if (t.startsWith(`${w} = `)) t = t.slice(w.length + 3); }
    return t;
  }).filter((t) => t && !vs.includes(t));
  return { ...out, detail: segs.join(" · ") };
};
export const answer = (q, now = Date.now(), data = {}) => {
  const s = String(q || "").trim();
  if (!s || s.length > 200 || s.startsWith("!")) return null;
  if (/^\d{2}-\d{3}\b/.test(s)) return null;
  return ansOnce(chance(s) || timers(s, now) || moreCalc(s, now) || pattern(s) || balance(s) || devTools(s, now) || toolLink(s) || uuidAnswer(s) || convert(s) || ovenGas(s) || paperSize(s) || tireSize(s) || currency(s, data.fx, +now) || tzConvert(s, now) || clockAnswer(s, now) || percent(s) || calLocal(s, now) || dateMath(s, now) || calc(s));
};

// ----- People also ask: is a page about the question? -----
// A question's own words (not "why", "is", "my"…) must be in the page's title or description: at least one, and two
// once the question has three or more. Word stems compared (nostrils ~ nostril, hurts ~ hurt).
export const QA_LEAD = /^(?:why|what|whats|how|who|whos|when|where|which|is|are|was|were|can|could|do|does|did|should|will|would)$/;
const QA_STOP = new Set("the and for with that this from your you my his her its our their they them about into over than then there what when where which while who why how are was were does did can could should would will have has had been being not too very so it is am be do of in on at to by or an a me i we us get got feel feels".split(" "));
const qaStem = (w) => w.replace(/(?:ies|es|s|ing|ed|ly)$/, "").slice(0, 6);
export const qaAbout = (question, text) => {
  const ws = [...new Set(String(question || "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])].filter((w) => w.length >= 3 && !QA_STOP.has(w)).map(qaStem);
  if (!ws.length) return true;
  const hay = new Set((String(text || "").toLowerCase().replace(/<[^>]+>/g, " ").match(/[\p{L}\p{N}]+/gu) || []).map(qaStem));
  const n = ws.filter((w) => hay.has(w)).length;
  return n >= (ws.length >= 3 ? 2 : 1);
};

// ----- Task 370 (reports 1798734236603, 1798734078823): pills on every search. After the meanings, what people
// really search next: the suggestion engines' searches that start with this one (server/07 nextOf: the list the typo
// check already fetched, no new request), in their order (best first). A pill runs that search; it is never a meaning.
// Earned, never filler: a suggestion adds a word that says something (not only words like "the", "of", a number, and
// it doesn't end on one: a cut-off search); its words aren't already the page's (in half of the shown results or more:
// its results would mostly be these); and it doesn't mean the same as a pill before it (the same words in any order,
// plurals folded, or a meaning pill's own words). None earned = none: the row keeps only the pill to type in.
// Task 373: what is typed in the row's first pill, settled without the model when the page already says it:
// pills = [{text, q, next, cur}] on screen, texts = the shown results' text. -> {k: "p", i} when it is a pill's own words,
// {k: "add"} when it clearly narrows this search (a number, or words that 2+ shown results hold together and no meaning
// pill is on the row to mean instead), else null: the PC's model decides (server/08b pickAsk).
const pickKey = (t) => [...meanWords(t)].sort().join(" ");
export const pickPlain = (q, t, texts, pills) => {
  const k = pickKey(t);
  if (!String(t || "").trim()) return null;
  const i = k ? (pills || []).findIndex((p) => pickKey(p.text) === k || pickKey(p.q) === pickKey(`${q} ${t}`)) : -1;
  if (i >= 0) return { k: "p", i };
  if (/^[\d\s.,:/-]+$/.test(String(t).trim())) return { k: "add" }; // "2024", "16", "1/2"
  const qw = meanWords(q), add = [...meanWords(t)].filter((w) => !qw.has(w));
  if (!add.length || (pills || []).some((p) => !p.next)) return null;
  const docs = (texts || []).map((x) => meanWords(x));
  return docs.filter((d) => add.every((w) => d.has(w))).length >= 2 ? { k: "add" } : null;
};
export const NEXT_MAX = 6;
export const nextPills = (q, sugs, texts, taken) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!s || !Array.isArray(sugs)) return [];
  const qw = meanWords(s), docs = (texts || []).map((t) => meanWords(t));
  const seen = (taken || []).map((t) => meanWords(t)).filter((w) => w.size);
  const out = [];
  for (const raw of sugs) {
    const full = String(raw || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!full.startsWith(`${s} `) || full.length > 100) continue;
    const rest = full.slice(s.length + 1), last = rest.split(" ").pop();
    const w = new Set([...meanWords(rest)].filter((x) => !qw.has(x)));
    if (!w.size || MEAN_STOP.has(last)) continue;
    if (seen.some((o) => [...w].every((x) => o.has(x)))) continue;
    if (docs.length && docs.filter((d) => [...w].every((x) => d.has(x))).length * 2 >= docs.length) continue;
    seen.push(w);
    out.push({ text: rest, q: full, next: true, title: full });
    if (out.length >= NEXT_MAX) break;
  }
  return out;
};
