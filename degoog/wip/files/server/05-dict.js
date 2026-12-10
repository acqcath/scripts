// ----- server/05-dict.js: dictionary card data (Round 5 5.1.9, task 85): the word -> Wiktionary, cached forever -----
// SNIPPETS.md Round 5 9 + the 2026-12-07 rule (only on a search that asks about the word: core dictAsk + answers
// dictQuery decide that on the page; only the word comes here). Meanings + examples from Wiktionary's REST
// definitions (no key); IPA, the audio file's name and synonyms from the same page's English wikitext (the REST
// definitions carry none of them). Found words are kept forever in dict.json (a dictionary entry doesn't change for a
// search card's purpose); a word Wiktionary lacks, for a day. The audio is fetched by this server only on a tap
// (/dicta), so the browser never asks Wikimedia anything. Every lookup counted in WHY.dict (kill signal: < 90% ok).
const DICT_MAX = 5000;
// HTML of a definition or example -> plain text (tags out, entities decoded, spaces folded)
export const dictText = (h) => String(h || "")
  .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>/g, "")
  .replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);/g, (_, x) => String.fromCodePoint(Number(x)))
  .replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
  .replace(/\s+/g, " ").trim();
// REST /page/definition reply -> [{ p: part of speech, d: [{ t, ex }] }] (English only; empty senses dropped; up to 8 a group)
export const dictDefs = (j) => {
  const out = [];
  for (const e of (j && Array.isArray(j.en) ? j.en : [])) {
    if (!e || (e.language && e.language !== "English")) continue;
    const d = [];
    for (const s of Array.isArray(e.definitions) ? e.definitions : []) {
      const t = dictText(s && s.definition);
      if (!t || t.length < 2) continue;
      const exs = [...(Array.isArray(s.parsedExamples) ? s.parsedExamples.map((x) => x && x.example) : []), ...(Array.isArray(s.examples) ? s.examples : [])];
      const ex = exs.map(dictText).find((x) => x && x.length <= 200) || "";
      if (!d.some((x) => x.t === t)) d.push({ t: t.slice(0, 300), ex });
      if (d.length >= 8) break;
    }
    if (!d.length) continue;
    const p = String(e.partOfSpeech || "").trim();
    const same = out.find((x) => x.p === p);
    if (same) { for (const x of d) if (same.d.length < 8 && !same.d.some((y) => y.t === x.t)) same.d.push(x); } else out.push({ p, d });
  }
  return out.slice(0, 6);
};
// The page's wikitext -> { ipa, au, syn } from its English section: the first IPA, the first English audio file (US
// first: the device's language is English), synonyms from {{syn|en|...}} lines and the Synonyms subsections
export const dictWiki = (wt) => {
  const s = String(wt || ""), a = s.search(/^==\s*English\s*==\s*$/m);
  if (a < 0) return { ipa: "", au: "", syn: [] };
  const rest = s.slice(a + 4), b = rest.search(/^==[^=]/m), en = b < 0 ? rest : rest.slice(0, b);
  const ipaM = /\{\{IPA\|en\|([^}]*)\}\}/.exec(en);
  const ipa = ipaM ? (ipaM[1].split("|").find((x) => /^[/[]/.test(x.trim())) || "").trim() : "";
  const aus = [...en.matchAll(/\{\{audio\|en\|([^|}]+\.(?:ogg|oga|mp3|wav|flac|opus))[^}]*\}\}/gi)].map((m) => m[0].includes("a=US") || /^en-us-/i.test(m[1].trim()) ? [0, m[1].trim()] : [1, m[1].trim()]);
  aus.sort((x, y) => x[0] - y[0]);
  const syn = [];
  const add = (w) => { w = String(w || "").replace(/\[\[|\]\]/g, "").replace(/<[^>]+>/g, "").trim(); if (w && !/[=:{}]/.test(w) && w.length <= 40 && !syn.includes(w)) syn.push(w); };
  for (const m of en.matchAll(/\{\{(?:syn|synonyms)\|en\|([^}]*)\}\}/g)) for (const x of m[1].split("|")) add(x);
  for (const m of `${en}\n=`.matchAll(/^=+[ \t]*Synonyms[ \t]*=+[ \t]*$([\s\S]*?)(?=^=)/gm)) for (const l of m[1].matchAll(/\{\{l\|en\|([^|}]+)/g)) add(l[1]);
  return { ipa: ipa.slice(0, 60), au: aus.length ? aus[0][1] : "", syn: syn.slice(0, 12) };
};
// Commons file -> its MP3 copy (Safari on iPhone plays no Ogg) and the original as the fallback
export const dictAudioUrls = (file) => {
  const n = String(file || "").trim().replace(/ /g, "_").replace(/^./, (c) => c.toUpperCase());
  if (!n) return [];
  const h = createHash("md5").update(n).digest("hex"), e = encodeURIComponent(n);
  const base = `https://upload.wikimedia.org/wikipedia/commons`;
  return [...(/\.mp3$/i.test(n) ? [] : [`${base}/transcoded/${h[0]}/${h.slice(0, 2)}/${e}/${e}.mp3`]), `${base}/${h[0]}/${h.slice(0, 2)}/${e}`];
};
const dictFile = () => `${DIR}/dict.json`;
let DC = null;
const dcRead = () => { if (DC) return DC; try { DC = JSON.parse(fs.readFileSync(dictFile(), "utf8")) || {}; } catch { DC = {}; } return DC; };
const dcSave = () => {
  const k = Object.keys(DC);
  if (k.length > DICT_MAX) for (const x of k.slice(0, k.length - DICT_MAX)) delete DC[x];
  try { fs.writeFileSync(dictFile(), JSON.stringify(DC)); } catch {}
};
const DST = { n: 0, ok: 0 };
const _dictRun = new Map();
// The word as Wiktionary titles it: as typed in lower case first, then capitalized ("monday" -> "Monday")
const dictLook = async (w) => {
  for (const t of [...new Set([w.toLowerCase(), w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()])]) {
    const e = encodeURIComponent(t.replace(/ /g, "_"));
    const [r, x] = await Promise.all([
      net(`https://en.wiktionary.org/api/rest_v1/page/definition/${e}`, { timeout: 3000, max: 1_500_000, accept: "application/json", headers: WD_UA }),
      net(`https://en.wiktionary.org/w/index.php?title=${e}&action=raw`, { timeout: 3000, max: 3_000_000, accept: "text/plain", headers: WD_UA }),
    ]);
    if (r.status === 404) continue;
    if (r.status !== 200) return { err: r.status ? `Wiktionary http ${r.status}` : "Wiktionary no answer" };
    let defs = [];
    try { defs = dictDefs(JSON.parse(r.text)); } catch { return { err: "reply not understood" }; }
    if (!defs.length) continue;
    return { v: { w: t, pos: defs, ...dictWiki(x.status === 200 ? x.text : "") } };
  }
  return { v: null };
};
export const dictFor = async (word, now = Date.now()) => {
  const w = String(word || "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!w || !/^[\p{L}][\p{L}' -]*$/u.test(w)) return null;
  const k = w.toLowerCase(), dc = dcRead();
  if (dc[k] && (dc[k].v || now - dc[k].t < 86400000)) return dc[k].v;
  if (_dictRun.has(k)) return _dictRun.get(k);
  const p = (async () => {
    const r = await dictLook(w);
    DST.n++; if (!r.err) DST.ok++;
    why("dict", `ok ${DST.ok}/${DST.n}${r.err ? ` · last: ${r.err}` : r.v ? "" : " · last: not in Wiktionary"}`);
    if (r.err) return null; // not kept: asked again next time
    dc[k] = { t: now, v: r.v };
    dcSave();
    return r.v;
  })();
  _dictRun.set(k, p);
  try { return await p; } finally { _dictRun.delete(k); }
};
// The pronunciation, on a tap only: this server fetches it (MP3 copy first), the page gets it as base64 through the
// bridge (iPhone content blockers stop /api/plugin/ addresses); kept for the 50 last words
const _au = new Map();
export const dictAudio = async (file) => {
  const f = String(file || "").trim().slice(0, 200);
  if (!f || !/\.(?:ogg|oga|mp3|wav|flac|opus)$/i.test(f) || /[/\\]/.test(f)) return null;
  if (_au.has(f)) return _au.get(f);
  for (const u of dictAudioUrls(f)) {
    try {
      const r = await (_fetch || fetch)(u, { headers: WD_UA, signal: AbortSignal.timeout(4000) });
      if (!r.ok) continue;
      const b = Buffer.from(await r.arrayBuffer());
      if (!b.length || b.length > 1_500_000) continue;
      const v = { t: /\.mp3$/i.test(u) ? "audio/mpeg" : /\.wav$/i.test(u) ? "audio/wav" : "audio/ogg", a: b.toString("base64") };
      _au.set(f, v); if (_au.size > 50) _au.delete(_au.keys().next().value);
      return v;
    } catch {}
  }
  return null;
};
