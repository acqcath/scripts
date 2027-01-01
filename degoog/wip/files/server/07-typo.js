// ----- server/07-typo.js: typo fixer and related searches (word list, trends, learned names, Bing) -----
// ===== Typo fixing and related searches, without Google =====
// Typo fixes are worked out on your PC: an English word list (82,765 words with how common each is) plus words
// learned from your own results (names like "Asura Scans" or "RTINGS"), so it keeps getting better the more you
// search. Bing's suggestions (Bing already gets your searches as an engine) add a second opinion and the related
// searches (DuckDuckGo's suggestions when Bing gives none, which sends it the search text too). Words you keep with "Search instead" are never changed again.
const WORDS = new Map();
let TOTAL = 0, PTOTAL = 0; // all word / word-pair counts added up: how common one is = its count / total
// How well two words go together compared with chance (above 0: English puts them side by side, like "open a";
// below 0: it avoids that, like "a sell", an article before a verb); null when there's no data on the pair
const fit = (a, b) => { const c = PAIRS.get(`${a} ${b}`), x = WORDS.get(a), y = WORDS.get(b); return c && x && y ? Math.log2((c / PTOTAL) / ((x / TOTAL) * (y / TOTAL))) : null; };
// Small grammar words ("a", "to", "of", "the"): searches often leave them out on purpose ("does openai sell data"),
// so a word only becomes one when it's that word with two letters swapped or one key off ("ot" -> "to"), never a dropped letter
const isFunc = (w) => TOTAL > 0 && (WORDS.get(w) || 0) / TOTAL >= 0.001;
const funcOk = (w, c) => !isFunc(c) || (w.length === c.length && slip(w, c));
// Names: words your results write with a capital mid-title ("AI", "PuTTY", "Asura") are never treated as typos
// ...and names from Wikipedia's article titles ("openai", "asura", "ai"), so it knows them without learning anything
const NAMES = new Set();
// Trending names: Wikipedia's 1,000 most-read articles of the last day count as known words, refreshed twice a day, so a
// name that is suddenly everywhere (a new person, show, game, product) is never "corrected" into a dictionary word.
// Only words are kept (trend.json: words + the time), no counts and nothing about your searches.
const TREND = new Set();
let trendAt = 0, trendLoaded = false;
const trendLoad = () => { if (trendLoaded) return; trendLoaded = true; try { const j = JSON.parse(fs.readFileSync(`${DIR}/trend.json`, "utf8")); for (const w of j.w || []) TREND.add(w); trendAt = Number(j.at) || 0; } catch {} };
export const trendWords = (titles) => {
  const out = new Set();
  for (const t of titles) {
    if (!t || /^(?:Main_Page|Special:|Wikipedia:|Portal:|Help:|File:|Category:|Template:|Talk:)/.test(t)) continue;
    for (const p of String(t).replace(/_\([^)]*\)$/, "").split(/[^\p{L}\p{N}]+/u)) { if (p.length >= 3 && !/^\d+$/.test(p) || (p.length === 2 && p === p.toUpperCase() && /\p{L}/u.test(p))) out.add(p.toLowerCase()); }
  }
  return [...out].slice(0, 6000);
};
const trendRefresh = async () => {
  trendLoad();
  if (Date.now() - trendAt < 20 * 3600000) return;
  for (const back of [1, 2, 3]) {
    const d = new Date(Date.now() - back * 86400000), pad = (n) => String(n).padStart(2, "0");
    const r = await net(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}`, { timeout: 10000, accept: "application/json", headers: WD_UA });
    let titles = [];
    try { titles = JSON.parse(r.text).items[0].articles.map((a) => a.article); } catch {}
    const w = trendWords(titles);
    if (w.length >= 100) {
      TREND.clear(); for (const x of w) TREND.add(x); trendAt = Date.now();
      try { fs.writeFileSync(`${DIR}/trend.json.tmp`, JSON.stringify({ at: trendAt, w })); fs.renameSync(`${DIR}/trend.json.tmp`, `${DIR}/trend.json`); } catch {}
      return;
    }
  }
};
const trendSchedule = () => { trendLoad(); const run = () => trendRefresh().catch(() => {}); const a = setTimeout(run, 120000), b = setInterval(run, 12 * 3600000); if (a.unref) a.unref(); if (b.unref) b.unref(); };
const isName = (w) => NAMES.has(w) || TREND.has(w) || (learned.cap && learned.cap[w] || 0) >= 2;
// Learning words from your results: part of Settings > Personalized results (M1; off: nothing about your searches is stored or used)
let LEARN = false;
// Settings > Clean Titles: which of Sitelinks / Discussions / Videos / Top stories to show (all on unless turned off)
let SHOW = { pers: false, sl: true, forum: true, video: true, news: true, ans: true, kp: true, img: true, qv: true, arch: true, mean: true, stars: true, plain: true, pw: true };
const EMPTY = () => ({ w: {}, b: {}, keep: {}, fix: {}, cap: {} });
const readLearned = () => { try { learned = Object.assign(EMPTY(), JSON.parse(fs.readFileSync(`${DIR}/learned.json`, "utf8"))); } catch { learned = EMPTY(); } };
const PAIRS = new Map();
let learned = { w: {}, b: {}, keep: {}, fix: {} };
let loaded = false, dirty = false;
const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
const toks = (s) => norm(s).replace(/[^\p{L}\p{N}' ]+/gu, " ").split(" ").filter((w) => w.length > 1 && w.length < 25);
// Exponential forgetting of the learned counts (words, pairs, names) by searches since the last save, half-life = the
// median gap between sightings of the same word in your own searches (fewer than 20 gaps: nothing fades yet); a count
// below half a sighting is dropped. Your own choices (keep, accepted fixes) never fade.
export const typoFade = (L) => {
  const n = L.n || 0, since = n - (L.sn || 0);
  if (!(since > 0) || !Array.isArray(L.g) || L.g.length < 20) return 0;
  const H = median(L.g);
  if (!(H > 0)) return 0;
  const f = Math.pow(2, -since / H);
  let gone = 0;
  for (const k of ["w", "b", "cap"]) for (const [x, c] of Object.entries(L[k] || {})) { const v = c * f; if (v < 0.5) { delete L[k][x]; if (k === "w" && L.t) delete L.t[x]; gone++; } else L[k][x] = v; }
  L.sn = n;
  return gone;
};
const save = () => {
  if (!dirty || !LEARN) return;
  dirty = false;
  try {
    typoFade(learned);
    for (const k of ["w", "b"]) {
      const e = Object.entries(learned[k]);
      if (e.length > 40000) learned[k] = Object.fromEntries(e.sort((x, y) => y[1] - x[1]).slice(0, 30000));
    }
    fs.writeFileSync(`${DIR}/learned.json.tmp`, JSON.stringify(learned));
    fs.renameSync(`${DIR}/learned.json.tmp`, `${DIR}/learned.json`);
  } catch {}
};
// Typo fixer data, fetched by the plugin itself the first time it's missing (spec: no one-time setup in the
// installer): SymSpell's English words and word pairs, then names from Wikipedia's article titles, made by
// names.js (shipped next to this file) in its own bun process so degoog never waits on it. Retried a day later
// if a download fails. Nothing about searches is sent anywhere.
const SYMSPELL = "https://raw.githubusercontent.com/wolfgarbe/SymSpell/master/SymSpell";
const DATA_FILES = [["words.txt", `${SYMSPELL}/frequency_dictionary_en_82_765.txt`, 50000], ["pairs.txt", `${SYMSPELL}/frequency_bigramdictionary_en_243_342.txt`, 200000]];
// Everyday words that list lacks (it holds British spellings only, and nothing newer than its books): American
// spellings and today's things, by how common they are. Without them "jewelrybox" or "gpucooler" can't be read
const MORE = [[3e7, "color colors favorite favorites center centers theater theaters neighbor neighbors neighborhood jewelry airplane airplanes aluminum catalog gray fiber fibers harbor humor labor flavor flavors armor tumor diarrhea pediatric whiskey mustache donut donuts traveling traveler organizer organizers cozy chili pajamas specialty analyze mom moms mens womens tonights todays diy bbq usa"],
  [1e7, "gps usb hdmi dvd dvds lcd led cpu gpu ssd pcb suv suvs atv rgb nfc vpn pdf html css sql api seo url ios xbox iphone ipad macbook imac airpods airtag android wifi bluetooth smartphone smartphones smartwatch ebook ebooks podcast podcasts hashtag emoji emojis selfie blog vlog playstation nintendo minecraft roblox fortnite youtube instagram facebook tiktok reddit netflix spotify airbnb uber bitcoin crypto airfryer burrito burritos tacos taco ramen sushi smoothie avocado gluten vegan paleo keto cbd yoga pilates crossfit sunscreen moisturizer earbuds headphones backsplash countertop dishwasher nightstand xmas"]];
const moreWords = () => { if (TOTAL) for (const [n, l] of MORE) for (const w of l.split(" ")) if (!WORDS.has(w)) WORDS.set(w, n); };
const hasFile = (f) => { try { return fs.statSync(`${DIR}/${f}`).size > 0; } catch { return false; } };
let _dataRun = null;
export const ensureData = (spawn = (cmd) => Bun.spawn(cmd, { stdout: "ignore", stderr: "ignore" })) => (_dataRun ||= (async () => {
  let got = false;
  for (const [f, url, minLines] of DATA_FILES) {
    if (hasFile(f)) continue;
    const r = await net(url, { timeout: 120000, max: 20_000_000, accept: "text/plain" });
    if (r.status === 200 && r.text.split("\n").length >= minLines) { try { fs.writeFileSync(`${DIR}/${f}.tmp`, r.text); fs.renameSync(`${DIR}/${f}.tmp`, `${DIR}/${f}`); got = true; } catch {} }
  }
  if (got) { loaded = false; WORDS.clear(); PAIRS.clear(); TOTAL = 0; PTOTAL = 0; } // read again on next use
  if (hasFile("words.txt") && !hasFile("names.txt") && hasFile("names.js")) { try { await spawn(["bun", `${DIR}/names.js`]).exited; loaded = false; NAMES.clear(); } catch {} }
  const ok = DATA_FILES.every(([f]) => hasFile(f));
  if (!ok) setTimeout(() => { _dataRun = null; }, 86400000).unref?.();
  return ok;
})());
const load = () => {
  if (loaded) return;
  loaded = true;
  try {
    for (const line of fs.readFileSync(`${DIR}/words.txt`, "utf8").split("\n")) {
      const [w, n] = line.replace(/^﻿/, "").trim().split(" ");
      if (w && n) { WORDS.set(w, Number(n)); TOTAL += Number(n); }
    }
  } catch {}
  moreWords();
  try {
    for (const line of fs.readFileSync(`${DIR}/pairs.txt`, "utf8").split("\n")) {
      const p = line.replace(/^﻿/, "").trim().split(" ");
      if (p.length === 3) { PAIRS.set(`${p[0]} ${p[1]}`, Number(p[2])); PTOTAL += Number(p[2]); }
    }
  } catch {}
  if (LEARN) readLearned();
  // Wikipedia also has titles that are common misspellings ("Teh ...", "Tommorow ..."): a name that is a common word
  // with two letters swapped or a letter doubled/undoubled is treated as the typo it looks like, not a name
  try { addNames(fs.readFileSync(`${DIR}/names.txt`, "utf8").split("\n")); } catch {}
  const t = setInterval(save, 60000);
  if (t && t.unref) t.unref();
};
// Wikipedia also has titles that are common misspellings ("Teh ...", "Tommorow ...", "Recieve"): a name that is a common word
// with two letters swapped or a letter doubled/undoubled is treated as the typo it looks like, not a name. The live
// load and the tests' _typoSet both go through here, so the name guards read the same list
const addNames = (list) => {
  const dbl = (w) => w.replace(/(.)\1+/g, "$1"), swaps = new Set(), dbls = new Set();
  for (const [w, n] of WORDS) if (n >= 1000000) { dbls.add(dbl(w)); for (let i = 0; i + 1 < w.length; i++) if (w[i] !== w[i + 1]) swaps.add(w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2)); }
  for (const w of list) if (w && !swaps.has(w) && !dbls.has(dbl(w))) NAMES.add(w);
};
// Tests: a small word list in place of the downloaded one (null puts it back to read from disk); keep = kept words
export const _typoSet = (words, pairs, keep = [], names = []) => {
  WORDS.clear(); PAIRS.clear(); NAMES.clear(); TOTAL = 0; PTOTAL = 0; SOUND = null; learned = EMPTY(); loaded = !!words;
  for (const [w, n] of Object.entries(words || {})) { WORDS.set(w, n); TOTAL += n; }
  for (const [p, n] of Object.entries(pairs || {})) { PAIRS.set(p, n); PTOTAL += n; }
  for (const w of keep) learned.keep[w] = 1;
  addNames(names);
  if (names.length) moreWords();
};
export const _localFix = (q) => localFix(norm(q), new Set());
// Learn from a page of results: each word or word pair counts once per search
const learn = (titles) => {
  if (!LEARN) return;
  load();
  const ws = new Set(), bs = new Set(), caps = new Set();
  for (const t of titles.slice(0, 20)) {
    const k = toks(t);
    k.forEach((w, i) => { ws.add(w); if (i) bs.add(`${k[i - 1]} ${w}`); });
    // Capitalised after the first word (or all capitals, like "AI"): a name
    String(t).split(/[^\p{L}\p{N}'+.#-]+/u).filter(Boolean).forEach((x, i) => { if ((i > 0 && /^\p{Lu}/u.test(x)) || (x.length >= 2 && x === x.toUpperCase() && /\p{L}/u.test(x))) caps.add(x.toLowerCase()); });
  }
  if (!learned.cap) learned.cap = {};
  for (const w of caps) learned.cap[w] = (learned.cap[w] || 0) + 1;
  // M8: words fade when unused. n counts searches learned from; t = the search each word was last seen in; g = the
  // last 500 gaps (in searches) between sightings of the same word, whose median is the fade's half-life (save)
  learned.n = (learned.n || 0) + 1;
  if (!learned.t) learned.t = {};
  if (!Array.isArray(learned.g)) learned.g = [];
  for (const w of ws) { const l = learned.t[w]; if (l) { learned.g.push(learned.n - l); if (learned.g.length > 500) learned.g.shift(); } learned.t[w] = learned.n; }
  for (const w of ws) learned.w[w] = (learned.w[w] || 0) + 1;
  for (const b of bs) learned.b[b] = (learned.b[b] || 0) + 1;
  dirty = true;
};
const keep = (q) => { if (!LEARN) return; load(); for (const w of toks(q)) { learned.keep[w] = 1; delete learned.fix[w]; } dirty = true; };
// You tapped "Did you mean": that fix is used straight away next time (per word, so it carries to other searches)
const accept = (typed, fixed) => {
  if (!LEARN) return;
  load();
  const a = norm(typed).split(" "), b = norm(fixed).split(" ");
  for (let i = 0, j = 0; i < a.length && j < b.length; i++, j++) {
    if (a[i] === b[j]) continue;
    const two = b[j + 1] !== undefined && b.length - j > a.length - i ? `${b[j]} ${b[j + 1]}` : null;
    if (/\d/.test(a[i]) || a[i].length < 2) { if (two) j++; continue; }
    if (two && a[i + 1] === b[j + 2]) { learned.fix[a[i]] = two; j++; } else learned.fix[a[i]] = b[j];
    delete learned.keep[a[i]];
  }
  dirty = true;
};

const dist = (a, b) => {
  if (Math.abs(a.length - b.length) > 6) return 99;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
};

// Bing's suggestions for a search (cached a day; an empty answer for 10 minutes, so a failing engine isn't asked
// again by every search). One run per key at a time: check0 and questions() asking the same key share it
const _sug = new Lru(2000), _sugRun = new Map();
// An engine answering with nothing at all (204, blocked, error) is down for this server: skip it for a while,
// backing off exponentially from 1 minute (1, 2, 4 … capped at 1 hour), reset by its first good answer (spec 15).
// Bing and DuckDuckGo each have their own (audit P3/SA9: DuckDuckGo had none)
const down = { bing: { until: 0, n: 0 }, ddg: { until: 0, n: 0 } };
export const bingBackoff = (n) => Math.min(60000 * 2 ** Math.max(0, n - 1), 3600000);
const SUG_BUDGET = 2000;
let _sugMock = null; // tests: (q) -> the engines' suggestions
const _sugAsked = new Set(); // tests: the keys asked (a mock answers only what was asked, like the cache)
export const _typoSug = (f) => { _sugMock = f; _sug.clear(); _fix.clear(); _sugAsked.clear(); };
const suggestions = (q) => {
  const key = norm(q);
  if (!key) return Promise.resolve([]);
  if (_sugMock) { _sugAsked.add(key); return Promise.resolve(_sugMock(key)); }
  const hit = _sug.get(key);
  if (hit && Date.now() - hit.t < (hit.s.length ? 86400000 : 600000)) return Promise.resolve(hit.s);
  if (_sugRun.has(key)) return _sugRun.get(key);
  const p = suggestions0(key).finally(() => _sugRun.delete(key));
  _sugRun.set(key, p);
  return p;
};
const suggestions0 = async (key) => {
  let s = [];
  const t0 = Date.now();
  // Bing first; DuckDuckGo's suggestions (same answer format) when Bing gives nothing
  const urls = [["bing", `https://api.bing.com/osjson.aspx?query=${encodeURIComponent(key)}`], ["ddg", `https://duckduckgo.com/ac/?q=${encodeURIComponent(key)}&type=list`]];
  // degoog's own outgoing fetch first, then a plain one (the plain one is what reached Bing in testing)
  // Bing answers some browser names with an empty page, so a Chrome one goes first (it worked in testing)
  const UAS = ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0"];
  let answered = true;
  got: for (const [eng, url] of urls) {
    const d = down[eng];
    if (Date.now() < d.until) continue;
    let bad = 0, tries = 0;
    for (const ua of UAS) for (const f of _fetch ? [_fetch, fetch] : [fetch]) {
      // the whole lookup gets 2 s, not 1.5 s per try (up to 8 tries were 12 s before searching)
      const left = SUG_BUDGET - (Date.now() - t0);
      if (left < 100) { answered = false; break got; }
      tries++;
      try {
        const r = await f(url, {
          headers: { "User-Agent": ua, "Accept-Language": "en-US,en;q=0.9", Accept: "application/json, text/javascript, */*" },
          signal: AbortSignal.timeout(Math.min(1500, left)),
        });
        if (!r.ok || r.status === 204) bad++;
        else { const j = JSON.parse(await r.text()); if (Array.isArray(j) && Array.isArray(j[1])) { d.n = 0; s = j[1].filter((x) => typeof x === "string"); if (s.length) break got; continue; } }
      } catch { bad++; }
      if (tries >= 2 && bad === tries && Date.now() >= d.until) { d.until = Date.now() + bingBackoff(++d.n); continue got; }
    }
  }
  // cut short by the budget: not a real "no suggestions", so not cached
  if (s.length || answered) { _sug.set(key, { s, t: Date.now() }); }
  return s;
};

const skip = (qn) => qn.length < 3 || qn.length > 80 || /["!:\/\\@#]|https?|(^| )-\S|^[\d\s.,+\-*x^%()=]+$/.test(qn);

// a fix never brings a plural (or a singular) that wasn't typed: a word the typed one only reaches through its
// ending ("acount" -> "accounts") is that word in the typed number, when English has it ("account")
const numAsTyped = (w, c) => {
  if (!w || !c || w === c || /\d/.test(c)) return c;
  const one = !/s$/.test(w) && /[^s]s$/.test(c) ? [c.replace(/ies$/, "y"), c.replace(/es$/, ""), c.slice(0, -1)].find((x) => x !== c && x.length >= 3 && WORDS.has(x)) : "";
  return one && dist(w, one) < dist(w, c) ? one : c;
};
// Opinion 1: a Bing suggestion that is the same search with a few letters off (never words added or dropped)
const bingFix = (qn, sl) => {
  load();
  const qw = qn.split(" "), qs = qn.replace(/ /g, "");
  const lim = Math.min(3, Math.max(1, Math.round(qs.length / 5)));
  const close = (x, pool) => !/\d/.test(x) && pool.some((y) => dist(x, y) <= Math.max(1, Math.round(x.length / 3)));
  let best = null, bd = 99;
  for (const s of sl.slice(0, 6)) {
    const w = s.split(" ");
    for (const k of [qw.length - 1, qw.length, qw.length + 1]) {
      if (k < 1 || k > w.length) continue;
      // a word keeps the number it was typed in ("bank acount" is not "bank accounts" because people search that)
      const cw = w.slice(0, k).map((x, i) => (k === qw.length ? numAsTyped(qw[i], x) : x)), cand = cw.join(" "), cs = cand.replace(/ /g, "");
      if (cand === qn) continue;
      // (task 73d): a word you kept with "Search instead" (Personalized results on) is never changed, by any opinion
      if (qw.some((x) => learned.keep[x] && !cw.includes(x))) continue;
      const joined = cs === qs;
      // a changed word that is another real word, further from the typed one than a real word one edit away
      // ("recieve" -> "receiver" while "receive" is one swap away), never wins: the closer word is the slip's fix
      if (!joined && cw.length === qw.length && qw.some((x, p) => x !== cw[p] && x.length >= 4 && /^[a-z]+$/.test(x) && !WORDS.has(x) && !isName(x) && dist(x, cw[p]) > 1 && WORDS.has(cw[p]) && [...edits(x)].some((z) => WORDS.has(z) && z !== cw[p] && (WORDS.get(z) || 0) >= 1000))) continue;
      const qOnly = qw.filter((x) => !cw.includes(x)), cOnly = cw.filter((x) => !qw.includes(x));
      // Missing space plus a typo in that word ("asurascxns" -> "asura scans"): all other words must match exactly
      const split = cw.length === qw.length + 1 && qw.some((x, p) => !/\d/.test(x) && x.length >= 5 && cw.slice(0, p).join(" ") === qw.slice(0, p).join(" ") && cw.slice(p + 2).join(" ") === qw.slice(p + 1).join(" ") && dist(x, cw[p] + cw[p + 1]) <= Math.max(1, Math.floor(x.length / 4)));
      if (!joined && !split && (cw.length !== qw.length || !qOnly.every((x) => x.length >= 3 && close(x, cOnly)) || !cOnly.every((x) => close(x, qOnly)))) continue;
      // A suggestion that still has a misspelled word ("the weather tommorow in cairo") loses to a fully correct one
      const d0 = joined ? 0.5 : dist(qs, cs);
      const score = d0 + 2 * cw.filter((x) => !/\d/.test(x) && !WORDS.has(x) && (learned.w[x] || 0) < 2).length;
      if (d0 > 0 && d0 <= lim && score < bd) { bd = score; best = cand; }
    }
  }
  return best;
};

// Opinion 2: word by word on your PC. A word is left alone if it's a real word, one your results use, one in
// Bing's suggestions, or one you kept. Otherwise the most likely word 1-2 letters away wins, judged by how common
// it is, how often your results use it, and whether it fits the words around it ("asura scnas" -> "asura scans")
const ABC = "abcdefghijklmnopqrstuvwxyz'";
const edits = (w) => {
  const out = new Set();
  for (let i = 0; i <= w.length; i++) {
    const a = w.slice(0, i), b = w.slice(i);
    if (b) out.add(a + b.slice(1));
    if (b.length > 1) out.add(a + b[1] + b[0] + b.slice(2));
    for (const c of ABC) { if (b) out.add(a + c + b.slice(1)); out.add(a + c + b); }
  }
  out.delete(w);
  return out;
};
// Words two edits away (the same letters edits() uses: delete, swap, replace, insert, twice), found by a bounded
// optimal-string-alignment distance over the known words within 2 letters of the length (audit P3/SA10)
let _byLen = null, _byLenKey = "";
const byLen = () => {
  const key = `${WORDS.size}/${NAMES.size}/${TREND.size}`;
  if (_byLen && _byLenKey === key) return _byLen;
  _byLen = new Map(); _byLenKey = key;
  for (const src of [WORDS.keys(), NAMES, TREND]) for (const c of src) {
    if (!/^[a-z']+$/.test(c)) continue;
    if (!_byLen.has(c.length)) _byLen.set(c.length, []);
    _byLen.get(c.length).push(c);
  }
  _byMask = new Map([..._byLen].map(([L, ws]) => [L, Int32Array.from(ws, maskOf)]));
  return _byLen;
};
// Which letters a word has, as bits: one edit changes at most two of them, so a word differing in more than four can't
// be two edits away. Checked before the distance (40-90 ms a word -> a few)
let _byMask = new Map();
const maskOf = (w) => { let m = 0; for (let i = 0; i < w.length; i++) { const c = w.charCodeAt(i) - 97; if (c >= 0 && c < 26) m |= 1 << c; } return m; };
const bits = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
const within2 = (a, b) => {
  const n = a.length, m = b.length;
  let pp = null, p = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const r = [i];
    let lo = i;
    for (let j = 1; j <= m; j++) {
      let v = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (pp && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
      r[j] = v; if (v < lo) lo = v;
    }
    if (lo > 2) return false;
    pp = p; p = r;
  }
  return p[m] <= 2;
};
const near2 = (w, t0, learned, extra) => {
  const out = new Set(), idx = byLen();
  const own = [...Object.keys(learned.w), ...Object.keys(learned.keep), ...extra].filter((c) => /^[a-z']+$/.test(c) && Math.abs(c.length - w.length) <= 2);
  for (const c of own) if (c !== w && within2(w, c)) out.add(c);
  let k = 0;
  const mw = maskOf(w);
  for (let L = w.length - 2; L <= w.length + 2; L++) for (let q = 0, ws = idx.get(L) || [], ms = _byMask.get(L); q < ws.length; q++) {
    if (bits(ms[q] ^ mw) > 4) continue;
    const c = ws[q];
    if (++k % 4096 === 0 && Date.now() - t0 > 250) return out;
    if (c !== w && within2(w, c)) out.add(c);
  }
  return out;
};
// Is word b one plausible slip away from a: swapped letters, a missing or extra letter, a vowel mix-up, or a
// neighbouring key. "vitamix" -> "vitamin" (x and n are far apart) is not, so a name like that is never
// changed before searching
const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const keyAt = {};
ROWS.forEach((r, y) => [...r].forEach((ch, x) => { keyAt[ch] = [x + y * 0.5, y]; }));
const slip = (a, b) => {
  if (a.length !== b.length) return Math.abs(a.length - b.length) === 1;
  const d = [...a].map((ch, i) => i).filter((i) => a[i] !== b[i]);
  if (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]) return true;
  if (d.length !== 1) return false;
  const x = a[d[0]], y = b[d[0]];
  if (/[aeiouy]/.test(x) && /[aeiouy]/.test(y)) return true;
  const p = keyAt[x], q = keyAt[y];
  return !!(p && q && Math.abs(p[0] - q[0]) <= 1.5 && Math.abs(p[1] - q[1]) <= 1);
};
// ===== One reading of the whole search (Alex: "lock in for the fixing spaces") =====
// Every word no list knows gets all its likely readings at once: where the missing spaces go (up to 5 words) x how
// each part is spelled (right, an everyday informal form, one or two letters off, by sound) x its form (plural,
// possessive, -ing/-ed of a known word). Each is scored as log10 of how likely it is to be meant and typed that way:
// how common its words are, how well they sit together and beside the words around them, and what each slip costs.
// The best few of every word are then weighed over the whole search, so two broken words help each other.
const INFORMAL = new Map(Object.entries({ night: "nite nyte", light: "lite lyte", lights: "lites", tonight: "tonite", quick: "kwik kwick", through: "thru", right: "rite", bright: "brite", tight: "tite", love: "luv", because: "cuz coz", people: "ppl", picture: "pic", pictures: "pics pix", please: "plz pls", school: "skool", cool: "kool", phone: "fone", photo: "foto", extra: "xtra", easy: "ez eazy", good: "gud", birthday: "bday", tomorrow: "tmrw tmr tomoro", message: "msg", what: "wut wat", you: "u", your: "ur", are: "r", the: "da", that: "dat", with: "wit", though: "tho", enough: "enuf", cheese: "cheez", clean: "kleen", care: "kare", craft: "kraft", kids: "kidz", boys: "boyz", girls: "gurls girlz", toys: "toyz", fresh: "phresh", favorite: "fav fave", vegetables: "veggies", new: "nu", high: "hi", low: "lo", snow: "sno", flow: "flo", donut: "doughnut", dog: "dawg", cat: "kat", car: "kar", kitchen: "kitchin", christmas: "xmas", first: "1st", some: "sum", friend: "frend", said: "sed", was: "wuz", glove: "gluv", gloves: "gluvs", sauce: "sause", house: "hous" }).flatMap(([w, l]) => l.split(" ").map((x) => [x, w])));
// A plural, possessive, -ing, -ed or -er of a known word is known itself ("airfryers"); so is the plural of letters
// ("pcbs", "ssds": 2-4 consonants + s is said letter by letter, never a slip for "pubs")
const formOf = (w, k) => {
  if (w.length < 4 || !/^[a-z']+$/.test(w)) return false;
  if (/^[bcdfghjklmnpqrtvwxz]{2,4}s$/.test(w)) return true;
  // ...but not a plural English spells another way ("babys", "potatos", "knifes")
  if (/s$/.test(w) && [w.replace(/ys$/, "ies"), w.replace(/s$/, "es"), w.replace(/fe?s$/, "ves")].some((x) => x !== w && WORDS.has(x)) && !WORDS.has(w)) return false;
  const m = /^(.{3,}?)('s|s'|es|s)$/.exec(w);
  if (m && ((!/s$/.test(m[1]) && k(m[1])) || (m[2] === "es" && k(m[1])))) return true;
  const g = /^(.{4,})(ing|ed|ers?)$/.exec(w);
  return !!(g && (WORDS.has(g[1]) || WORDS.has(`${g[1]}e`)));
};
// The same word written as it sounds ("phonetic" and "fonetic" are one here), so a spelling by ear costs little
const ear = (w) => w.replace(/^(?:ps|sch)(?=[aeiouy])/, "s").replace(/^kn/, "n").replace(/^wr/, "r").replace(/igh/g, "i").replace(/ph/g, "f").replace(/ch(?=[lrmno])|ck|q/g, "k").replace(/c(?=[eiy])/g, "s").replace(/c(?!h)/g, "k").replace(/z/g, "s").replace(/y/g, "i").replace(/(.)\1+/g, "$1");
// An informal piece inside one word: "headlites" -> "headlights", "tonites" -> "tonights"
const INF_IN = /nite|lite|brite|fone|kwik|luv|skool|tite|foto/;
const CRUDE = /^(?:cum|dicks?|cocks?|tits?|shit\w*|fuck\w*|cunts?|porn\w*|sluts?|whores?|anal|anus|rape\w*|nigg\w*|fag\w*)$/; // never put into a search by a guess
const readings = (words, { known, known0, mine, pair, two }) => {
  const reads = new Map();
  if (!TOTAL) return reads;
  const LT = Math.log10(TOTAL);
  // How common a word is, log10; one only a names list holds is rare, and a short one there (codes, initials) says nothing
  const lp = (w) => {
    const n = WORDS.get(w);
    if (mine(w)) return Math.max(-5, n ? Math.log10(n) - LT : -9);
    if (n) return Math.log10(n) - LT;
    if (known0(w)) return w.length >= 5 ? -9.4 : w.length === 4 ? -10.4 : -12;
    return -99;
  };
  // ...a plural sits where its singular does ("chip cookie" is a known pair, "chip cookies" isn't)
  const one = (w) => (/[^s]s$/.test(w) && WORDS.has(w.slice(0, -1)) ? w.slice(0, -1) : /[^s]s$/.test(w) ? "" : WORDS.has(`${w}s`) ? `${w}s` : "");
  const glue = (a, b) => Math.max(glue0(a, b), one(b) ? glue0(a, one(b)) - 0.4 : 0, one(a) ? glue0(one(a), b) - 0.4 : 0);
  const glue0 = (a, b) => { if (!a || !b) return 0; const c = PAIRS.get(`${a} ${b}`); let v = 0; if (c) { const x = WORDS.get(a), y = WORDS.get(b); if (x && y) v = Math.max(-1, Math.min(4, Math.log10((c / PTOTAL) / ((x / TOTAL) * (y / TOTAL))))) + 0.7; } return pair(a, b) > 0 && !c ? 3 : v; };
  const memo = new Map();
  // One part as typed -> the words it can be: [word, log10 cost of typing it that way, slips]
  const hyps = (x, deep) => {
    const key = `${deep ? 1 : 0}${x}`, was = memo.get(key);
    if (was) return was;
    const m = new Map(), put = (w, c, k) => { if (k && CRUDE.test(w)) return; const s = lp(w) + c, o = m.get(w); if (s > -14 && (!o || o.s < s)) m.set(w, { w, s, k }); };
    const inf = INFORMAL.get(x);
    if (x.length > 1 || x === "a" || x === "i") put(x, x.length < 3 && !isFunc(x) ? -3 : inf ? -1 : 0, 0);
    if (inf && (x.length > 1)) put(inf, -0.6, 1);
    if (!m.size && x.length >= 4 && formOf(x, (b) => WORDS.has(b))) { const b = x.replace(/(?:'s|s'|es|s|ing|ed|ers?)$/, ""); m.set(x, { w: x, s: Math.max(lp(b), lp(`${b}e`), -8) - 1, k: 0 }); }
    const zs = x.length >= 4 && x.endsWith("z") ? `${x.slice(0, -1)}s` : "";
    if (zs && WORDS.has(zs)) put(zs, -1, 1);
    if (x.length >= 5 && INF_IN.test(x)) { const c = x.replace(INF_IN, (y) => INFORMAL.get(y)), b = c.replace(/s$/, ""); if (WORDS.has(c)) put(c, -0.6, 1); else if (WORDS.has(b)) m.set(c, { w: c, s: lp(b) - 1.6, k: 1 }); }
    if (deep && x.length >= 3) {
      // a slip rarely changes one word into its other number ("potatos" is "potatoes", not "potato")
      const num = (c) => (x.endsWith("s") && !c.endsWith("s") ? -1.4 : !x.endsWith("s") && c.endsWith("s") ? -0.6 : 0);
      for (const c of edits(x)) { const n = WORDS.get(c); if (n >= 200000 && c.length > 2) put(c, (slip(x, c) ? -2.6 : -3.6) - (x[0] !== c[0] ? 0.8 : 0) - (x.length < 5 ? 0.8 : 0) + num(c), 1); }
      if (x.length >= 4) { const ex = ear(x); for (const c of soundAlike(x)) { const d = dist(ex, ear(c)); if (d <= 3) put(c, -1.7 - 1.6 * d + num(c), 1); } }
      if (/[^aeiou]ys$/.test(x)) put(x.replace(/ys$/, "ies"), -1.2, 1);
    }
    const out = [...m.values()].sort((a, b) => b.s - a.s).slice(0, deep ? 7 : 3);
    memo.set(key, out);
    return out;
  };
  const SP = -1.1; // a space left out
  // Nothing wrong but the space, all everyday words: the letters are the proof ("friedrice" is not "friedrich"). A
  // thing followed by a small grammar word is a wrong cut ("laptops and" for "laptop stand")
  const whole = (ws, k) => (k === 0 && ws.every((y) => y.length >= 3 && (WORDS.get(y) || 0) >= 1000000) ? 1.5 : 0) - (isFunc(ws[ws.length - 1]) && !isFunc(ws[ws.length - 2]) && !ws.some((y) => /^(?:how|what|where|when|who|why)$/.test(y)) ? 2.5 : 0);
  const splits = (w) => {
    const out = new Map(), n = w.length;
    const add = (ws, s0, k) => { if (ws.length < 2) return; const s = s0 + whole(ws, k), t = ws.join(" "), o = out.get(t); if (!o || o.s < s) out.set(t, { t, s, k }); };
    // two parts: any spelling on either side (both sides off only when one is an informal form)
    for (let i = 2; i <= n - 2; i++) {
      const a = w.slice(0, i), b = w.slice(i);
      for (const x of hyps(a, true)) for (const y of hyps(b, true)) if (x.k + y.k < 2 || INFORMAL.has(a) || INFORMAL.has(b)) add([x.w, y.w], x.s + y.s + SP + glue(x.w, y.w), x.k + y.k);
    }
    // three or more: right or informal parts, at most one of them a slip (a beam over the letters)
    if (n >= 6) {
      const at = Array.from({ length: n + 1 }, () => []);
      at[0] = [{ ws: [], s: 0, k: 0, e: 0 }];
      for (let i = 1; i <= n; i++) {
        const got = [];
        for (let j = Math.max(0, i - 15); j < i; j++) {
          if (!at[j].length) continue;
          const x = w.slice(j, i), pl = hyps(x, false), dp = x.length >= 4 ? hyps(x, true).filter((h) => h.k) : [];
          for (const p of at[j]) if (p.ws.length < 5) for (const h of [...pl, ...(p.e ? [] : dp)]) got.push({ ws: [...p.ws, h.w], s: p.s + h.s + (p.ws.length ? SP + glue(p.ws[p.ws.length - 1], h.w) : 0), k: p.k + h.k, e: p.e + (h.k && !INFORMAL.has(x) ? 1 : 0) });
        }
        at[i] = got.sort((a, b) => b.s - a.s).slice(0, 12);
      }
      for (const p of at[n]) if (p.ws.length > 2) add(p.ws, p.s, p.k);
    }
    return [...out.values()];
  };
  const list = words.map((w, i) => {
    if (/[^a-z']/.test(w) || w.length < 4 || w.length > 40 || learned.keep[w] || learned.fix[w] || (known(w) && !(isName(w) && !WORDS.has(w)))) return [{ t: w, s: 0, own: true }];
    const names = isName(w);
    const single = new Map(hyps(w, true).filter((h) => h.w !== w).map((h) => [h.w, { t: h.w, s: h.s, k: h.k }]));
    if (w.length >= 5) for (const c of two(w)) { const n = WORDS.get(c); if (n >= 500000 && !single.has(c) && !CRUDE.test(c)) single.set(c, { t: c, s: lp(c) - 4.6 - (w[0] !== c[0] ? 0.8 : 0) - (w.endsWith("s") !== c.endsWith("s") ? 1 : 0), k: 2 }); }
    const all = [...single.values(), ...(w.length >= 5 ? splits(w) : [])].filter((x) => !names || x.s > -12).sort((a, b) => b.s - a.s).slice(0, 14);
    return all.length ? all : [{ t: w, s: 0, own: true }];
  });
  // Weighed over the whole search: each reading with its best neighbours on both sides
  const rare = (t) => Math.min(...t.split(" ").map(lp));
  const first = (t) => t.split(" ")[0], last = (t) => t.slice(t.lastIndexOf(" ") + 1);
  list.forEach((l, i) => {
    if (l[0].own) return;
    const near = (j, f) => (list[j] ? Math.max(...list[j].slice(0, 6).map((y) => f(y.t) + (y.own ? 0 : y.s - list[j][0].s))) : 0);
    const r = l.map((x) => ({ ...x, s: x.s + 0.7 * near(i - 1, (t) => glue(last(t), first(x.t))) + 0.7 * near(i + 1, (t) => glue(last(x.t), first(t))) })).sort((a, b) => b.s - a.s);
    // far less likely than the best = not offered; neither is a clipped word beside its whole one ("trave" / "travel")
    const top = r[0].s, keepR = [];
    for (const x of r) if (x.s > top - 3.5 && !(x.t.includes(" ") && keepR.some((y) => dist(x.t, y.t) === 1 && y.s > x.s + 1.5 && rare(x.t) < rare(y.t)))) keepR.push(x);
    reads.set(i, keepR.slice(0, 6));
  });
  return reads;
};
const localFix = (qn, extra) => {
  load();
  const known0 = (w) => WORDS.has(w) || NAMES.has(w) || TREND.has(w) || (learned.w[w] || 0) >= 2 || !!learned.keep[w] || extra.has(w);
  const known = (w) => known0(w) || formOf(w, known0);
  const mine = (w) => (learned.w[w] || 0) >= 2 || extra.has(w);
  const pop = (w) => Math.log10((WORDS.get(w) || 0) + 10) + 4 * Math.log2((learned.w[w] || 0) + 1) + (extra.has(w) ? 4 : 0);
  // How well two words go together: common English pairs ("how to") and pairs from your results ("asura scans")
  const pair = (a, b) => (a && b ? 0.6 * Math.log10((PAIRS.get(`${a} ${b}`) || 0) + 1) + 3 * Math.log2((learned.b[`${a} ${b}`] || 0) + 1) : 0);
  const t0 = Date.now();
  // Space typed inside a word ("best blen der" -> "best blender"), when the halves aren't both real words
  const words = [];
  for (const w of qn.split(" ")) {
    const prev = words[words.length - 1], j = prev + w;
    // (task 73b): or when the first half is no word at all and the joined one is ("ipho ne 15" -> "iphone 15")
    // (never a prefix, "multi stage", nor a small word taken into a name, "chick fil a")
    const apart = /^(?:multi|semi|anti|auto|mini|non|pre|post)$/.test(prev || "") || (isFunc(w) && (WORDS.get(j) || 0) < 1000000);
    const half = prev && !WORDS.has(prev) && !isName(prev) && !learned.keep[prev] && (!WORDS.has(w) || w.length <= 2) && ((WORDS.get(j) || 0) >= 10000 || extra.has(j));
    if (prev && !apart && !/\d/.test(j) && (half || ((WORDS.get(j) || 0) >= 100000 && !(WORDS.has(prev) && WORDS.has(w) && (PAIRS.get(`${prev} ${w}`) || 0) > 0)))) words[words.length - 1] = j;
    else words.push(w);
  }
  const unknown = [];
  const _two = new Map(), two = (w) => { if (!_two.has(w)) _two.set(w, near2(w, t0, learned, extra)); return _two.get(w); };
  const out = [];
  const fixWord = (w, i) => {
    const prev = i ? out[i - 1] : "", next = words[i + 1] || "";
    if (/\d/.test(w) || /^\W+$/.test(w)) return w;
    if (learned.fix[w]) return learned.fix[w];
    // a word only Wikipedia's titles hold (they hold common misspellings and joined words too) stays as typed,
    // but its other readings go along: the results decide
    if (isName(w) && !WORDS.has(w) && !mine(w) && !TREND.has(w) && !learned.keep[w] && !((learned.cap && learned.cap[w]) >= 2) && !formOf(w, known0)) { const c = (reads.get(i) || []).slice(0, 4).map((x) => x.t); if (c.length) unknown.push({ w, c }); return w; }
    if (isName(w)) return w;
    if (w.length < 3 || known(w)) {
      // Real word in the wrong place ("how ot make", "the wether tomorrow"): a word 1 letter away that fits
      // its neighbours 300x better goes to the page check (never changed before searching)
      if ((WORDS.has(w) || w.length < 3) && (prev || next)) {
        const ctx = (x) => (prev ? Math.log10((PAIRS.get(`${prev} ${x}`) || 0) + 1) : 0) + (next ? Math.log10((PAIRS.get(`${x} ${next}`) || 0) + 1) : 0);
        let bc = null, bs = ctx(w) + 2.5;
        // ...and it must read as English on BOTH sides: no neighbour English avoids putting next to it ("open a sell")
        const fits = (c) => [prev && fit(prev, c), next && fit(c, next)].every((f) => f === null || f === "" || f >= 0);
        for (const c of edits(w)) if ((WORDS.get(c) || 0) >= (WORDS.get(w) || 0) && funcOk(w, c) && fits(c)) { const v = ctx(c); if (v > bs) { bs = v; bc = c; } }
        if (bc) unknown.push({ w, c: [bc], k: 1 });
        // Real word that is one slip from a far more common one ("bets blender" -> "best blender"): the page
        // switches only if the results never use the typed word but keep using the common one
        else if (w.length >= 4 && !mine(w) && !learned.keep[w]) {
          const f = WORDS.get(w) || 0;
          const c = [...edits(w)].filter((x) => (WORDS.get(x) || 0) >= 20 * f && slip(w, x)).sort((x, y) => WORDS.get(y) - WORDS.get(x)).slice(0, 3);
          if (c.length) unknown.push({ w, c, k: 1 }); // k: a real word as typed
        }
      }
      // Short unknown word ("pro mx" -> "pro max"): the page picks whichever close word the results use
      if (w.length < 3 && !WORDS.has(w) && !unknown.some((u) => u.w === w)) {
        const c = [...edits(w)].filter((x) => WORDS.has(x) && funcOk(w, x)).sort((x, y) => WORDS.get(y) - WORDS.get(x)).slice(0, 8);
        if (c.length) unknown.push({ w, c });
      }
      return w;
    }
    const scored = new Map();
    const consider = (c, bonus, tier) => {
      const parts = c.split(" ");
      const s = Math.min(...parts.map(pop)) + pair(prev, parts[0]) + pair(parts[parts.length - 1], next) + (parts.length > 1 ? pair(parts[0], parts[1]) : 0) + bonus;
      const old = scored.get(c);
      if (!old || old.s < s) scored.set(c, { s, tier: Math.min(tier, old ? old.tier : 9) });
    };
    const e1 = [...edits(w)];
    for (const c of e1) if (known(c)) consider(c, 0, 1);
    // Two letters off ("definatly" -> "definitely", "restraunt" -> "restaurant"): a bit less likely than one
    // (audit P3/SA10: a bounded-distance scan of the known words of near length, ~10 ms, replaces expanding every
    // edit's edits, ~230k strings, which hit the 250 ms box on a 9-letter word and then never fixed "restraunt")
    if (w.length >= 5) for (const c of two(w)) if (known(c)) consider(c, -1.5, 2);
    // Stuck keys ("bllendderr" -> "blender")
    const once = w.replace(/(.)\1+/g, "$1");
    if (once !== w && once.length >= 3) { if (known(once)) consider(once, -0.5, 1); for (const c of edits(once)) if (known(c)) consider(c, -1, 2); }
    // Words typed as one, in any spelling: the readings of the whole search, best first (readings above).
    // Sure only when nothing but the space is missing and English (or your results) puts the parts side by side
    const rd = reads.get(i) || [];
    for (const x of rd) if (x.t.includes(" ")) { const ps = x.t.split(" "), ok = x.k === 0 && ps.every((y, k) => !k || pair(ps[k - 1], y) > 0); consider(x.t, ok ? 2 : -1.5, x.k === 0 && ok ? 1 : 2); }
    // (task 73a): spelled by sound ("fonetic", "sikology", "fizzics"): sound-alike words always join the
    // candidates, and a closest-in-letters word they don't back is never fixed before searching ("sikology" is not "biology")
    const snd = soundAlike(w);
    if (!scored.size) { if (snd.length) unknown.push({ w, c: snd }); return w; }
    const r = [...scored].sort((x, y) => y[1].s - x[1].s);
    const c = [...new Set([...rd.slice(0, 4).map((x) => x.t), ...r.slice(0, 3).map((x) => x[0]), ...snd])].slice(0, 9);
    // Sure when the closest spelling clearly wins (10x more likely than any other equally close one, and not
    // beaten by a further one) and is a common word or one from your results
    const near1 = Math.min(...r.map((x) => x[1].tier));
    const tierR = r.filter((x) => x[1].tier === near1);
    const top = tierR[0][0].split(" ");
    const beaten = r.some((x) => x[1].tier > near1 && !x[0].includes(" ") && x[1].s > tierR[0][1].s - 1);
    // Long words are only fixed early to a very common word ("restraunt" could be "restaurant", so it waits)
    const common = top.length > 1 || (WORDS.get(top[0]) || 0) >= (w.length >= 8 ? 5000000 : 0);
    const typoLike = top.every(mine) || (common && !(top.length > 1 && near1 > 1) && (w.length > 3 || tierR[0][0].length === w.length) && (near1 > 1 ? w.length >= 8 && (WORDS.get(top[0]) || 0) >= 1000000 : top.length > 1 || slip(w, tierR[0][0])));
    const sure = typoLike && !beaten && r[0][0] === tierR[0][0] && (tierR.length === 1 || tierR[0][1].s - tierR[1][1].s >= 1) && top.every((x) => mine(x) || (WORDS.get(x) || 0) >= 100000) && (w.length >= 4 || tierR.length === 1 || tierR[0][1].s - tierR[1][1].s >= 1.5);
    if (sure && (!snd.length || top.length > 1 || snd.includes(top[0])) && (!rd.length || rd[0].t === r[0][0])) return r[0][0];
    unknown.push({ w, c });
    return w;
  };
  const reads = readings(words, { known, known0, mine, pair, two });
  words.forEach((w, i) => out.push(fixWord(w, i)));
  // Sure words are fixed before searching. Unsure ones go to the page, which checks the results first and
  // only switches if they clearly use one of the candidates
  const fix = out.join(" ");
  // How common each candidate is in everyday English, so the page can tell "the results keep using it" from
  // "every text uses it" ("a", "the" are in any page, so seeing them proves nothing)
  const share = (x) => (TOTAL ? Math.min(...x.split(" ").map((y) => (WORDS.get(y) || 0) / TOTAL)) : 0);
  return { fix: fix !== qn ? fix : null, words: unknown.map((u) => ({ ...u, p: Object.fromEntries(u.c.map((x) => [x, share(x)])) })) };
};

// Sound-alike spellings ("chimminy" -> "chimney"): same consonant sounds, close in letters. Only offered
// through the page check (Did you mean), never changed before searching
const sk = (w) => {
  const s = w.toLowerCase().replace(/[^a-z]/g, "").replace(/^(kn|gn|pn|wr|ps)/, (m) => m[1]).replace(/sch|ych|ch(?=[rlmnt])/g, (m) => m.replace("ch", "k")).replace(/wh/g, "w").replace(/x/g, "ks").replace(/ph/g, "f").replace(/ck|q/g, "k").replace(/c(?=[eiy])/g, "s").replace(/ch|sh/g, "x").replace(/c/g, "k").replace(/dg|j/g, "g").replace(/gh/g, "").replace(/z/g, "s").replace(/th/g, "0").replace(/v/g, "f");
  return s ? s[0] + s.slice(1).replace(/[aeiouyhw]/g, "").replace(/(.)\1+/g, "$1") : "";
};
let SOUND = null;
const soundAlike = (w) => {
  if (w.length < 4) return [];
  if (!SOUND) {
    SOUND = new Map();
    for (const [x, n] of WORDS) if (n >= 20000 && x.length >= 3) { const k = sk(x); if (!SOUND.has(k)) SOUND.set(k, []); SOUND.get(k).push(x); }
  }
  return (SOUND.get(sk(w)) || []).filter((x) => dist(w, x) <= Math.max(3, Math.ceil(w.length / 2))).sort((a, b) => WORDS.get(b) - WORDS.get(a)).slice(0, 6);
};
// (task 73c): real words in the wrong place ("their is a problem", "loose weight", "where to by shoes", "form here
// to there"). Each word is tried against the words it is commonly confused with, and the WHOLE search is scored: how
// well every neighbouring pair reads as English. gain = how many times (log10) better the best one-word swap reads
const CONF = (() => {
  const m = new Map();
  for (const g of ["their there", "by buy", "peace piece", "loose lose", "form from", "then than", "weather whether", "brake break", "principal principle", "accept except", "affect effect", "advice advise", "quite quiet", "desert dessert", "stationary stationery", "wear where", "hear here", "right write", "week weak", "whole hole", "sea see", "plain plane", "waist waste", "flour flower", "meat meet", "threw through", "past passed", "complement compliment", "to too", "know no", "new knew", "aloud allowed", "council counsel", "cite site sight", "fair fare", "pray prey", "role roll", "board bored", "course coarse", "led lead", "lightning lightening", "dyeing dying", "breath breathe", "cloths clothes"]) {
    const ws = g.split(" ");
    for (const w of ws) m.set(w, ws.filter((x) => x !== w));
  }
  return m;
})();
export const realWord = (qn) => {
  load();
  const ws = qn.split(" ");
  if (ws.length < 2 || ws.length > 8) return null;
  const lp = (a, b) => Math.log10((PAIRS.get(`${a} ${b}`) || 0) + 1);
  const around = (x, i) => (i ? lp(ws[i - 1], x) : 0) + (i + 1 < ws.length ? lp(x, ws[i + 1]) : 0);
  let best = null;
  ws.forEach((w, i) => {
    if (!CONF.has(w) || learned.keep[w]) return;
    // ...never a word that can't end a search put last ("from here to there" is not "...to their")
    for (const c of CONF.get(w)) { if (i === ws.length - 1 && /^(their|the|a|than|whether)$/.test(c)) continue; const gain = around(c, i) - around(w, i); if (gain >= 1 && (!best || gain > best.gain)) best = { to: ws.map((x, k) => (k === i ? c : x)).join(" "), gain }; }
  });
  return best;
};
// People also ask: question-style Bing suggestions for the search ("how ...", "what ...", "is ...")
const QW = /^(what|how|why|is|are|can|does|do|did|when|where|who|which|should|will|was)\b/;
// Search-box phrasing that isn't a real question ("what putty is used for", "how putty works"): skipped
const WH2 = /^(what|how|why|when|where|who|which) (?!(is|are|was|were|do|does|did|can|could|should|would|will|to|much|many|long|old|far|often|big|tall|fast|kind|type|types|size|happens|happened|causes|caused|makes|made|time|year|day|age|percent|color|colour|country|state|city|language|team|songs?|movies?|episode|season|i|you|we|they|he|she|it|my|your|a|an)\b)/;
const broken = (s) => WH2.test(s);
const questions = async (q) => {
  const qn = norm(q);
  // ("Why is it called tailgating?" on "why is it called <product>"): only the search's content words
  // count (core relWords drops a question's frame: why, is, it, called), matched as words, not inside other words
  const want = relWords(qn);
  const lists = await Promise.all(["", "what ", "what is ", "what does ", "how ", "how to ", "how do ", "why ", "who is ", "when ", "is ", "can "].map((p) => suggestions(p + qn)));
  const out = [], seen = new Set();
  // Take turns between question forms (what, how, why, who, is...) so the list is varied like Google's
  const mixed = [];
  for (let i = 0; i < 8; i++) for (const l of lists) if (l[i]) mixed.push(l[i]);
  for (const s of mixed.map(norm)) {
    if (!QW.test(s) || seen.has(s) || s.split(" ").length < 3 || s === qn || broken(s)) continue;
    if (want.length && !matchShare(want, s)) continue;
    // Same question in other words ("why are the steelers called that" / "why are they called steelers"): keep one
    const sw = new Set(s.split(" "));
    if (out.some((o) => { const ow = o.toLowerCase().replace(/\?$/, "").split(" "); return ow.filter((w) => sw.has(w)).length >= 0.7 * Math.max(ow.length, sw.size); })) continue;
    seen.add(s);
    out.push(s[0].toUpperCase() + s.slice(1) + (s.endsWith("?") ? "" : "?"));
    if (out.length >= 4) break;
  }
  return out;
};

// The fix for a search, or null. Both opinions agree on what's a real search: if Bing has suggestions that
// start with it, it's left alone
const _fix = new Lru(2000);
// The page now asks /fix at page load, while the search's own interceptor is working out the same fix: both share
// one run (one set of Bing suggestion requests), not two
const _fixRun = new Map();
const check = (q) => {
  const qn = norm(q);
  if (_fixRun.has(qn)) return _fixRun.get(qn);
  const p = check0(q).finally(() => _fixRun.delete(qn));
  _fixRun.set(qn, p);
  return p;
};
// Sure enough to change the search before searching (else offered as "Did you mean", and the results decide)
export const forceFix = (qn, fix) => {
  load();
  const qw = qn.split(" "), bw = fix.split(" ");
  const mash = (x) => x.length >= 4 && !/[aeiouy]/.test(x) && !WORDS.has(x) && !isName(x);
  // v189 ⚑ "grookeie pokemon" -> "froakie pokemon": one suggestion 3 letters off isn't a clear slip; a word changed by
  // more than 2 letters (1 for short words) is only offered, and the results then say what was meant (meantSwap)
  // v192 ⚑ "amperfy" -> "amplify" (2 letters off, forced, though the web is full of Amperfy): the rule is now one rule.
  // Letters alone force only a single slip (swapped/missing/extra letter, vowel, neighbouring key); a bigger change
  // is offered ("Did you mean") and the results decide: meantSwap switches only when they're about the other word
  const far = (x, y) => !y || dist(x, y) > 1 || !slip(x, y);
  const unsure = qw.length === bw.length && qw.some((x, i) => x !== bw[i] && !/\d/.test(x) && (mash(x) || far(x, bw[i]) || (x.length <= 5 && (x.length !== bw[i].length || !slip(x, bw[i])))));
  // (d) ⚑ ("for real we gotta rethink the autocorrect thing": a right search lost a word): fewer words was
  // always forced. Now a join is forced only when a half is no word at all ("blen der" -> "blender"); two real words
  // or names ("sun day", a brand's two words) are only offered, and a word gone with no join to explain it never forces.
  if (bw.length < qw.length) {
    const real = (x) => WORDS.has(x) || isName(x) || (learned.w[x] || 0) >= 2 || !!learned.keep[x];
    let i = 0, j = 0;
    while (i < qw.length) {
      const x = qw[i], y = qw[i + 1], z = bw[j];
      if (z === undefined) return false; // a word dropped with nothing in its place
      if (x === z) { i++; j++; continue; }
      if (y !== undefined && dist(x + y, z) <= 1) { if (real(x) && real(y)) return false; i += 2; j++; continue; }
      if (slip(x, z)) { i++; j++; continue; } // a typo fixed beside the join
      return false;
    }
    return j === bw.length;
  }
  return !unsure;
};
const check0 = async (q) => {
  const qn = norm(q);
  if (skip(qn) || KEPT.has(qn)) return { fix: null, words: [] };
  if (_fix.has(qn)) return _fix.get(qn);
  const sl = (await suggestions(qn)).map(norm).filter(Boolean);
  let r = { fix: null, words: [] };
  if (!sl.some((s) => s.startsWith(qn))) {
    let b = bingFix(qn, sl);
    // Second look: Bing's suggestions for the fixed search often finish the job ("the weather tommorow" -> "the weather tomorrow")
    if (b && b.split(" ").some((x) => !/\d/.test(x) && !WORDS.has(x) && (learned.w[x] || 0) < 2)) { const b2 = bingFix(b, (await suggestions(b)).map(norm).filter(Boolean)); if (b2) b = b2; }
    if (b) r = { fix: b, words: [], via: "bing-suggest" };
    else {
      r = localFix(qn, new Set(sl.flatMap((s) => s.split(" ")))); r.via = "local";
      // (d): a word the web knows as a search of its own (a brand, a product) is never rewritten by the word
      // lists before searching: the change is only offered ("Did you mean"), and the results decide (meantSwap)
      if (r.fix) {
        const fw = new Set(r.fix.split(" ")), gone = qn.split(" ").filter((w) => w.length >= 3 && !/\d/.test(w) && !fw.has(w)).slice(0, 3);
        const known = await Promise.all(gone.map((w) => sugFor(w, suggestions).catch(() => 0)));
        if (known.some((n) => n > 0)) r = { fix: null, words: r.words || [], dym: r.fix, via: "local" };
      }
    }
    try { r = await slipFix(qn, r, sl); } catch {}
  }
  // Sure enough to change the search only for clear slips. A short word changed by an added or missing letter
  // ("mx" -> "max") or a key-mash ("dfsdf") could be meant, so it's searched as typed with "Did you mean" instead
  if (r.fix && r.fix !== qn && !forceFix(qn, r.fix)) r = { fix: null, words: r.words || [], dym: r.fix, via: r.via };
  // (Alex 2026-12-19, autocorrect rethink option 1): the typed search is replaced before searching only on a
  // strong signal: the suggestion engines agree with the fix (their own suggestion is the fix: bing-suggest; they know
  // the slip-free spelling and not the typed one: web-slip; or they know the fixed search as one people type: checked
  // here for a word-list fix). A word-list fix the engines don't back is searched as typed with "Did you mean", and
  // the results decide (meantSwap: almost no results for the typed search, the results' own word, Google's correction)
  if (r.fix && r.fix !== qn && r.via === "local") {
    const f = r.fix, s2 = (await suggestions(f)).map(norm);
    if (!s2.some((s) => s === f || s.startsWith(`${f} `))) { r = { fix: null, words: r.words || [], dym: f, via: r.via }; MEANT.loc++; }
  }
  // Real words in the wrong place are only ever offered ("Did you mean"), and only when the suggestion engines know the
  // swapped search as one people type (the web is the referee), or, with no answer from them, when it reads 300x better
  if (!r.fix && !r.dym) {
    const rw = realWord(qn);
    if (rw) {
      const s2 = (await suggestions(rw.to)).map(norm), backed = s2.some((s) => s === rw.to || s.startsWith(`${rw.to} `));
      if (backed || (!sl.length && !s2.length && rw.gain >= 2.5)) r = { fix: null, words: r.words || [], dym: rw.to, via: "real-word" };
    }
  }
  if (r.fix === qn) r.fix = null;
  // Task 375: a rewritten search's own suggestions (the pills' next searches) are asked now, in the background: the
  // one added request, only here; the results don't wait for it (nextOf waits at most what fixWith allows)
  if (r.fix) suggestions(r.fix).catch(() => {});
  // Only kept when Bing answered, so a slow moment never sticks
  if (sl.length) { _fix.set(qn, r); }
  return r;
};
export const _typoCheck = (q) => check(q); // tests
// Task 370: the searches people type next that start with this one, for the pills after the meanings (page nextPills).
// Only what the typo check already fetched for it (its cache or its run in flight): never a request of its own.
export const nextOf = async (q, ms = 0) => {
  const key = norm(q);
  if (!key) return [];
  if (_sugMock) return _sugAsked.has(key) ? ((await Promise.race([_sugMock(key), new Promise((r) => setTimeout(() => r([]), ms > 0 ? ms : 1e9).unref())])) || []).slice(0, 12) : [];
  const hit = _sug.get(key), run = _sugRun.get(key);
  // ms: the most to wait for a run in flight (0 = as long as it takes, the page's own /fix ask)
  const wait = run && ms > 0 ? Promise.race([run, new Promise((r) => { const t = setTimeout(() => r([]), ms); if (t.unref) t.unref(); })]) : run;
  const s = hit ? hit.s : run ? await wait.catch(() => []) : [];
  return s.map(norm).filter((x) => x.startsWith(`${key} `)).slice(0, 12);
};

// ===== keyboard slips the web knows (an app name with one stray key, and the results were pages about
// something else entirely) =====
// A word no list knows (not English, not a name, not from your results, not in the search's own suggestions) is
// tried against the spellings one keyboard slip away, most likely slip first: a key pressed together with its
// neighbour ("glimopad": o sits next to p) or doubled, two letters swapped, a neighbouring key hit instead. The web
// is the dictionary for names: the suggestion engines (Bing, else DuckDuckGo) must know the slip-free spelling as a
// search of its own AND know nothing for the word as typed. One such spelling = the fix (a single slip, so it is
// changed before searching, with "Search instead" as always); two or more = offered as "Did you mean" only when one
// is clearly the better known. A word the web knows as typed is never touched ("amperfy" stays).
const keyNear = (a, b) => { const p = keyAt[a], q = keyAt[b]; return !!(p && q && Math.abs(p[0] - q[0]) <= 1.5 && Math.abs(p[1] - q[1]) <= 1); };
export const slipCands = (w) => {
  const out = new Map();
  const add = (c, k) => { if (c !== w && c.length >= 3 && !(out.get(c) <= k)) out.set(c, k); };
  for (let i = 0; i < w.length; i++) {
    const x = w[i], l = w[i - 1], r = w[i + 1];
    if ((l && (l === x || keyNear(l, x))) || (r && (r === x || keyNear(r, x)))) add(w.slice(0, i) + w.slice(i + 1), 1);
    if (r && r !== x) add(w.slice(0, i) + r + x + w.slice(i + 2), 1.2);
    for (const c of Object.keys(keyAt)) if (c !== x && keyNear(x, c)) add(w.slice(0, i) + c + w.slice(i + 1), 1.5);
  }
  return [...out].sort((a, b) => a[1] - b[1]).map((x) => x[0]);
};
const SLIP_N = 10, SLIP_MS = 1500;
const _slip = new Lru(2000);
const knownW = (w) => { load(); return WORDS.has(w) || NAMES.has(w) || TREND.has(w) || (learned.w[w] || 0) >= 2 || !!learned.keep[w] || !!learned.fix[w]; };
// How many of the engine's suggestions are that spelling as a search of its own ("glimpad", "glimpad app")
const sugFor = async (w, sug) => (await sug(w)).map(norm).filter((s) => s === w || s.startsWith(`${w} `)).length;
export const webSlip = async (w, sug = suggestions) => {
  const was = _slip.get(w);
  if (was && (!was.late || Date.now() - was.t < 600000)) return was;
  const run = (async () => {
    if (await sugFor(w, sug)) return { c: null };
    const cs = slipCands(w).slice(0, SLIP_N);
    const n = await Promise.all(cs.map((c) => sugFor(c, sug).catch(() => 0)));
    const hit = cs.map((c, i) => ({ c, n: n[i] })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    if (!hit.length) return { c: null, tried: cs.length };
    if (hit.length === 1) return { c: hit[0].c, sure: true };
    return { c: hit[0].n >= 2 * hit[1].n ? hit[0].c : null, sure: false, alt: hit.map((x) => x.c) };
  })();
  const r = await Promise.race([run, new Promise((ok) => setTimeout(() => ok(undefined), SLIP_MS))]);
  // too slow = searched as typed, and that miss is kept 10 min (never a fix landing on the next load of the same search)
  if (r === undefined) { const m = { c: null, late: true, t: Date.now() }; _slip.set(w, m); return m; }
  _slip.set(w, r);
  return r;
};
// ("sikology" -> "skiology", a word no list holds): a word that sounds like an English word (soundAlike) was
// spelled by ear, not slipped on a key, so the web's spellings one key away are never tried for it: the word lists' readings go to the results
const slipFix = async (qn, r, sl) => {
  if (r.fix) return r;
  const have = new Set(sl.flatMap((s) => s.split(" ")));
  const ws = qn.split(" ");
  const odd = ws.map((w, i) => i).filter((i) => ws[i].length >= 5 && /^[a-z]+$/.test(ws[i]) && !have.has(ws[i]) && !knownW(ws[i]) && !soundAlike(ws[i]).length).slice(0, 2);
  if (!odd.length) return r;
  const got = await Promise.all(odd.map((i) => webSlip(ws[i])));
  let sure = true, changed = false;
  odd.forEach((i, k) => { if (got[k].c) { ws[i] = got[k].c; changed = true; if (!got[k].sure) sure = false; } });
  if (!changed) return r;
  const f = ws.join(" ");
  return sure ? { fix: f, words: [], via: "web-slip" } : { fix: null, words: r.words || [], dym: f, via: "web-slip" };
};

// ===== What you meant, read from the results =====
// The user: "can the search just understand what i mean no matter how many misspellings ... and also actual words that
// are just niche". Google already searches what people mean (the engines' results for "grookie" or "grookeie pokemon"
// are about Grookey), so the results are the signal, not a word list: a typed word that isn't everyday English, which
// the top results rarely use while many of them use one word (or word pair) close to it in letters or sound, was
// meant as that word. The search is then run again as meant (Google's order for it), shown as "Showing results for",
// with "Search instead" one tap away. A niche real word stays: when the results use it themselves, nothing changes.
// The page-side Did-you-mean check stays for the rest. Nothing is stored: KEPT (Search instead) lives in memory.
export const KEPT = new Set();
export const MEANT = { n: 0, sw: 0, kept: 0, gn: 0, g: 0, gsw: 0, gk: "", loc: 0, few: 0, rd: 0 }; // g*: (Google's correction); loc/few: task 149; rd: task 163
export const keepOnce = (q) => { const qn = norm(q); if (!qn) return; KEPT.add(qn); _fix.delete(qn); READ.delete(qn); MEANT.kept++; if (KEPT.size > 300) KEPT.delete(KEPT.values().next().value); };
const MW = (s) => String(s || "").toLowerCase().replace(/<[^>]*>/g, " ").split(/[^\p{L}\p{N}']+/u).map((x) => x.replace(/^'+|'+$/g, "").replace(/'s$/, "")).filter(Boolean);
const nearMeant = (w, y) => {
  if (y === w || /\d/.test(y) || y.length < 3 || Math.abs(y.length - w.length) > Math.max(2, Math.ceil(w.length / 2))) return false;
  const d = dist(w, y);
  return d <= Math.max(1, Math.round(w.length / 3)) || (sk(w).length >= 3 && sk(w) === sk(y) && d <= Math.ceil(w.length / 2));
};
// q: the search as run; rs: its first results [{title, snippet, url}]; common(w): an everyday word (never changed)
const meantCommon = (w) => isFunc(w) || (WORDS.get(w) || 0) >= 1000000;
// each of the first 10 results as its set of words and word pairs (title, snippet, host)
const meantDocs = (rs) => (rs || []).slice(0, 10).map((r) => {
  let h = ""; try { h = new URL(r.url).hostname; } catch {}
  const t = [...MW(r.title), ...MW(r.snippet)], set = new Set([...t, ...MW(h.replace(/\./g, " "))]);
  for (let i = 0; i + 1 < t.length; i++) set.add(`${t[i]} ${t[i + 1]}`);
  return set;
});
export const meantFrom = (q, rs, common = meantCommon) => {
  const qw = norm(q).split(" ").filter(Boolean), docs = meantDocs(rs);
  if (docs.length < 5 || qw.length > 8) return null;
  let changed = false;
  const out = qw.map((w) => {
    if (w.length < 4 || /[\d"]/.test(w) || common(w) || learned.keep[w]) return w; // kept words stay
    const typed = docs.filter((d) => d.has(w) || [...d].some((y) => y.replace(/ /g, "") === w)).length;
    const cnt = new Map();
    for (const d of docs) for (const y of d) { const y1 = y.replace(/ /g, ""); if (y1 !== w && nearMeant(w, y1) && !(y.includes(" ") && (y.split(" ").some((z) => z.length < 2) || (w.length - y1.length >= 3 && w.includes(y1))))) cnt.set(y, (cnt.get(y) || 0) + 1); }
    let best = null, bn = 0, bd = 99;
    for (const [y, n] of cnt) { const d = dist(w, y.replace(/ /g, "")); if (n > bn || (n === bn && d < bd)) { best = y; bn = n; bd = d; } }
    if (!best || bn < 4 || bn * 2 < docs.length || bn < 3 * typed) return w;
    changed = true;
    return best.includes(" ") ? best : numAsTyped(w, best); // in the number it was typed in
  });
  return changed ? out.join(" ") : null;
};
// ===== The reading the results agree on =====
// meantFrom sees only words close in letters. Here every reading the typo check found (localFix `words`, its "Did you
// mean") is held against the first results: when none of them holds the typed word but most hold all the words of one
// reading, the engines understood it as that, so that is what was meant. Nothing is searched again (these ARE its
// results); the reading goes to everything that judges by the search's words (server/11, the page's fix line, folds,
// pills, card, AI answer). Spelling alone never decides: no agreement = as typed.
// READ keeps it for this server's life so the other tabs of the same search say the same; "Search instead" ends it.
const READ = new Lru(300);
// `info.share`: the smallest part of the first results that hold a chosen reading
export const readMeant = (q, rs, r, info = {}) => {
  const qn = norm(q), docs = meantDocs(rs), qw = qn.split(" ");
  if (docs.length < 5 || !r || qw.length > 8) return null;
  const has = (d, p) => d.has(p) || d.has(`${p}s`) || (p.length > 3 && p.endsWith("s") && d.has(p.slice(0, -1)));
  // the typed word itself, or a name written with a space ("nite core"); a reading's own spelling isn't that
  const typed = (w, cs) => docs.filter((d) => d.has(w) || d.has(`${w}s`) || [...d].some((y) => y.includes(" ") && y.replace(/ /g, "") === w && !cs.includes(y))).length;
  info.share = 1;
  const agree = (w, cs) => {
    if (learned.keep[w] || typed(w, cs) > 0) return null;
    let best = null, bn = 0;
    for (const c of cs) {
      const ps = c.split(" ");
      if (ps.every((p) => isFunc(p)) && ps.length < 3 && ps.join("") !== w) continue;
      const n = docs.filter((d) => ps.every((p) => p.length < 2 || has(d, p)) || (ps.length > 1 && d.has(ps.join("")))).length;
      // parts side by side (or as one word) somewhere: two words that only happen to be on the same pages are no reading
      const adj = ps.length < 2 ? n : docs.filter((d) => d.has(ps.join("")) || ps.some((p, k) => k && [...d].some((y) => { const [a, b] = y.split(" "); return b && has(new Set([a]), ps[k - 1]) && has(new Set([b]), p); }))).length;
      if (n >= 4 && n * 2 >= docs.length && adj >= 2 && n > bn) { bn = n; best = c; }
    }
    if (best) info.share = Math.min(info.share, bn / docs.length);
    return best;
  };
  const out = [...qw];
  let changed = false;
  for (const { w, c, k } of r.words || []) {
    const i = out.indexOf(w), to = !k && i >= 0 && c && c.length ? agree(w, c) : null;
    if (to) { out[i] = to; changed = true; }
  }
  // a whole-search suggestion (r.fix: a word-list fix that wasn't searched): the words it brings for the ones it drops
  const dym = norm(r.dym || r.fix || "");
  if (!changed && dym) {
    const dw = dym.split(" "), gone = qw.filter((w) => !dw.includes(w)), at = qw.indexOf(gone[0]), came = gone.length === 1 ? dw.slice(at, dw.length - (qw.length - 1 - at)).join(" ") : dw.filter((w) => !qw.includes(w)).join(" ");
    if (gone.length && came && gone.every((w) => w.length >= 3 && !meantCommon(w)) && gone.every((w) => agree(w, [came]))) return dym;
  }
  return changed ? out.join(" ") : null;
};
// What a search was read as (a fix, a swap, or the results' reading): the AI answer's job is the same for both spellings
export const readAs = (q) => { const k = norm(q); return KEPT.has(k) ? "" : READ.get(k) || (_fix.get(k) || {}).fix || ""; };
// ===== Google's own correction (Alex 2026-12-10: "the strongest autocorrect signal", privacy-safe) =====
// Read from the Startpage answer degoog already fetches through WARP (server/18 hands it over): no new request, no new
// party, never a Google suggest endpoint. the live feed (g 5 of gn 100) found it in one place
// only, render.presenter.regions.mainline, the block whose display_type starts "spellsuggest" (the guessing walk over
// every key is gone). Its text fields are read and only a search close to the typed one is kept (same words but 1-3
// changed, each close in letters or sound, or the same letters spaced differently). Status `typo`: gn = Startpage
// page-1 answers read, g = with Google's correction, gk = the block's display_type, gsw = searches switched on it.
// Evidence, never alone (gspBacked): Google corrects AND the results back the corrected words AND they don't use the
// typed word. Never a word the web knows as typed: everyday words, words kept with "Search instead", words the results use.
const GSP = new Lru(300); // norm(the search Startpage got) -> { to, t }
const GSP_MS = 10 * 60000;
const GSP_TXT = /^(?:query|text|q|term|value|title|suggestion|corrected\w*|spelling\w*|display\w*|label|html)$/i;
const gspOk = (qn, s) => {
  const t = norm(String(s).replace(/<[^>]*>/g, " ").replace(/&(?:\w+|#\d+);/g, " ").replace(/[^\p{L}\p{N}' -]+/gu, " "));
  if (!t || t === qn || t.length > 120) return null;
  const a = qn.split(" "), b = t.split(" ");
  if (Math.abs(a.length - b.length) > 1) return null;
  if (a.join("") === b.join("")) return t; // only the spacing changed
  if (a.length !== b.length) return null;
  let ch = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    ch++;
    if (dist(a[i], b[i]) > Math.max(2, Math.ceil(a[i].length / 2)) && sk(a[i]) !== sk(b[i])) return null;
  }
  return ch && ch <= 3 ? t : null;
};
export const gspFrom = (j, q) => {
  const qn = norm(q);
  const main = qn && j && j.render && j.render.presenter && j.render.presenter.regions && j.render.presenter.regions.mainline;
  const blk = Array.isArray(main) && main.find((b) => b && typeof b.display_type === "string" && /^spellsuggest/i.test(b.display_type));
  if (!blk) return null;
  const out = [];
  const strs = (o, d) => {
    if (d > 4 || out.length > 20) return;
    if (typeof o === "string") out.push(o);
    else if (Array.isArray(o)) o.slice(0, 10).forEach((x) => strs(x, d + 1));
    else if (o && typeof o === "object") for (const k of Object.keys(o).slice(0, 30)) if (k !== "display_type" && (typeof o[k] === "object" || GSP_TXT.test(k))) strs(o[k], d + 1);
  };
  strs(blk, 0);
  for (const x of out) { const to = gspOk(qn, x); if (to) return { to, at: blk.display_type.replace(/[^\w-]/g, "").slice(0, 40) }; }
  return null;
};
// server/18's Startpage (web, page 1) wrapper: the search as Startpage got it and its parsed answer
export const gspPut = (q, j) => {
  const qn = norm(q);
  if (!qn) return null;
  const pk = probeKind(q) === "self";
  if (!pk) MEANT.gn++;
  const g = gspFrom(j, qn);
  if (!g) return null;
  if (!pk) { MEANT.g++; MEANT.gk = g.at; }
  GSP.set(qn, { to: g.to, t: Date.now() });
  return g.to;
};
export const gspGet = (q) => { const x = GSP.get(norm(q)); return x && Date.now() - x.t < GSP_MS ? x.to : null; };
export const _gspClear = () => { GSP.clear(); GSPW.clear(); }; // tests
const GSPW = new Lru(300); // norm(search) -> why Google's correction was or wasn't used (probe m75 `gb` only)
export const gspWhy = (q) => GSPW.get(norm(q)) || "";
// Google's correction `to` for the search `q`, kept only when the results back it (null otherwise)
// `out.why` says which check refused it (the probe's `gb`: docsN, spc, common:<w>, short:<w>, t<n>c<n>:<w>)
export const gspBacked = (q, to, rs, common = meantCommon, out = {}) => {
  const qn = norm(q), docs = meantDocs(rs);
  if (!to || docs.length < 5) { out.why = `docs${docs.length}`; return null; }
  const has = (w) => docs.filter((d) => d.has(w) || (!w.includes(" ") && [...d].some((y) => y.includes(" ") && y.replace(/ /g, "") === w))).length;
  const a = qn.split(" "), b = norm(to).split(" ");
  const typedOk = (w) => w.length >= 3 && !/[\d"]/.test(w) && !learned.keep[w] && !KEPT.has(w);
  if (a.length !== b.length) { // spacing: "face book" -> "facebook", "lookup" -> "look up"
    if (a.join("") !== b.join("")) { out.why = "spc"; return null; }
    const gone = a.filter((w) => !b.includes(w)), came = b.filter((w) => !a.includes(w));
    const tp = gone.join(" "), cp = came.join(" ");
    if (!gone.length || !came.length || !gone.every(typedOk) || (gone.length === 1 && common(gone[0]))) { out.why = "spc"; return null; }
    const tn = docs.filter((d) => d.has(tp)).length, cn = has(cp); // the typed spacing itself, exactly
    out.why = `t${tn}c${cn}`;
    return tn <= 1 && cn >= 3 && cn >= 3 * tn ? b.join(" ") : null;
  }
  let changed = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    changed++;
    if (!typedOk(a[i])) { out.why = `short:${a[i].slice(0, 20)}`; return null; }
    if (common(a[i])) { out.why = `common:${a[i].slice(0, 20)}`; return null; } // a word the web knows as typed stays
    const tn = has(a[i]);
    let cn = has(b[i]);
    // (m75 v3): the corrected word on fewer than 3 pages counts the pages with its plural too (restraunt: 1 page
    // "restaurant", more with "restaurants"); a word on 3 or more pages is counted as before
    if (cn < 3 && !b[i].includes(" ")) {
      const w = b[i], pl = /(s|x|z|ch|sh)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`;
      cn = docs.filter((d) => d.has(w) || d.has(pl)).length;
    }
    out.why = `t${tn}c${cn}`;
    // (m75 v2): a common misspelling sits on a few pages too (recieve t3c6): up to 3 of 10 typed, if the
    // corrected word is on at least twice as many. Never with the corrected word on few pages (restraunt t0c1,
    // dyabeetus t8c0 stay refused)
    if (tn > 3 || cn < 3 || cn < 2 * tn) { out.why += `:${a[i].slice(0, 20)}`; return null; }
  }
  return changed ? b.join(" ") : null;
};
// ("recieve pakage tracking" -> "recieve package tracking": half fixed). A reading of the results fixes the words
// it sees clearly; a word it left as typed that no list knows, and that Google's correction or the word lists' own fix
// (sure fix, or best reading of an unsure word) spell otherwise, gets that spelling too when the results back it (gspBacked's word rule: few pages use the typed word,
// at least twice as many the fixed one). Every broken word gets its fix or none do by guess.
const meantAll = (qn, m, rs) => {
  const a = qn.split(" ");
  let out = norm(m).split(" ");
  if (out.length !== a.length) return m;
  const lf = localFix(qn, new Set());
  const best = a.map((w) => { const u = (lf.words || []).find((x) => x.w === w && !x.k && x.c && x.c.length); return u ? u.c[0] : w; }).join(" "); // its best reading of each unsure word
  for (const src of [gspGet(qn), lf.fix, lf.dym, best]) {
    const sw = norm(src || "").split(" ");
    if (sw.length !== a.length) continue;
    for (let i = 0; i < a.length; i++) {
      if (out[i] !== a[i] || sw[i] === a[i] || WORDS.has(a[i])) continue; // names too: Wikipedia titles hold misspellings, the results decide
      const t = out.map((x, k) => (k === i ? sw[i] : x));
      if (gspBacked(out.join(" "), t.join(" "), rs)) out = t;
    }
  }
  return out.join(" ");
};
// ("dyabeetus diet" stayed): a word no list knows that NONE of the first results use, as typed, joined or as a
// plural, wasn't found by the engines at all; the word lists' best reading of it (an everyday word) is then searched,
// and kept only when its own results use it (meantSwap checks). A word the results use ("fizzics", a brand) stays.
const UNSEEN_MIN = 1000000; // the reading: an everyday word (how common, words.txt counts)
const unseenRead = (qn, rs, r) => {
  const docs = meantDocs(rs), out = qn.split(" ");
  if (docs.length < 5 || !r) return null;
  let changed = false;
  for (const { w, c, k } of r.words || []) {
    const i = out.indexOf(w), to = c && c[0];
    if (k || i < 0 || !to || w.length < 4 || meantCommon(w) || learned.keep[w] || KEPT.has(w) || to.split(" ").some((x) => (WORDS.get(x) || 0) < UNSEEN_MIN)) continue;
    if (docs.some((d) => d.has(w) || d.has(`${w}s`) || [...d].some((y) => y.includes(" ") && y.replace(/ /g, "") === w))) continue;
    out[i] = to; changed = true;
  }
  return changed ? out.join(" ") : null;
};
// the words a reading brought are on at least half of its own first results (and on 4)
const usedBy = (qn, m, rs) => {
  const docs = meantDocs(rs), a = qn.split(" "), came = norm(m).split(" ").filter((x) => !a.includes(x));
  const n = docs.filter((d) => came.every((x) => d.has(x) || d.has(`${x}s`))).length;
  return came.length > 0 && n >= 4 && n * 2 >= docs.length;
};
// The results hook's part: the search run again as meant (no longer than MEANT_MS), result.ctMeant for the page's line
const MEANT_MS = 3000, FEW_N = 2; // FEW_N: task 149, "almost no results"
export const meantSwap = async (result, query, params, hs) => {
  const type = mtType(params), qn = norm(query);
  if (!result || !Array.isArray(result.results) || !qn || KEPT.has(qn)) return;
  // the reading the Web results settled holds on every tab and later page
  if (type !== "web" || Number((params && params.page) || 1) > 1) { const to = READ.get(qn); if (to) result.ctMeant = { q: qn, to }; return; }
  if (!hs || skip(qn)) return;
  READ.delete(qn);
  const rs = result.results.map((r) => ({ title: r.title, snippet: r.snippet, url: r.url }));
  let m = meantFrom(qn, rs), via = "results";
  if (!probeKind(query)) MEANT.n++; // probe/self-check searches aren't Alex's typing
  // a reading most of the results already share needs no second search (the engines understood it by
  // themselves); with fewer behind it, the second search meantFrom would do anyway runs with the whole reading
  // (meantFrom sees at most two words: "newyorkpizza" was "york pizza")
  const ri = {}, lr = _fix.get(qn) || localFix(qn, new Set());
  let rd = readMeant(qn, rs, lr, ri);
  if (rd && rd !== qn) rd = meantAll(qn, rd, rs); // every broken word, not only the ones the reading saw
  if (rd && rd !== qn && (!m || ri.share >= 0.75)) { READ.set(qn, rd); GSPW.set(qn, "read"); result.ctMeant = { q: qn, to: rd }; if (!probeKind(query)) MEANT.rd++; return; }
  if (rd && m) m = rd;
  const gw = {};
  if (!m) { const g = gspGet(qn), b = g && gspBacked(qn, g, rs, meantCommon, gw); if (b) { m = b; via = "google"; } else if (!g) gw.why = "nog"; } // "nog" = Google's correction wasn't in hand when the results came
  else gw.why = "res"; // the results alone said it
  if (!m) { const u = unseenRead(qn, rs, lr); if (u) { m = u; via = "unseen"; gw.why = "unseen"; } }
  if (m) m = meantAll(qn, m, rs);
  // a "Did you mean" whose typed search found (almost) nothing is searched as meant (the strong signal after
  // searching). The typo check started before the engines (server/11 __ctPre), so it is normally in hand already
  if (!m && result.results.length <= FEW_N) {
    let c = _fix.get(qn);
    if (!c) { const cap = new Promise((ok) => { const t = setTimeout(() => ok(null), 1000); if (t.unref) t.unref(); }); c = await Promise.race([check(query).catch(() => null), cap]); }
    if (c && !c.fix && c.dym && norm(c.dym) !== qn) { m = norm(c.dym); via = "few"; }
  }
  // the interceptor no longer holds the engines for the typo check, so a sure fix (the one it used to apply
  // before searching) is applied here: the check has run since before the engines, so it is normally in hand
  if (!m) {
    let c = _fix.get(qn);
    if (!c) { const cap = new Promise((ok) => { const t = setTimeout(() => ok(null), 1000); if (t.unref) t.unref(); }); c = await Promise.race([check(query).catch(() => null), cap]); }
    if (c && c.fix && norm(c.fix) !== qn) { m = norm(c.fix); via = "fix"; }
  }
  GSPW.set(qn, gw.why || "");
  if (!m || m === qn) return;
  const cap = new Promise((r) => { const t = setTimeout(() => r(null), MEANT_MS); if (t.unref) t.unref(); });
  const r2 = await Promise.race([Promise.resolve(hs({ query: m, ...(params || {}) })).catch(() => null), cap]);
  if (!r2 || !Array.isArray(r2.results) || r2.results.length < 3 || (via === "few" && r2.results.length <= result.results.length)) return;
  if (via === "unseen" && !usedBy(qn, m, r2.results)) return; // its own results must use the reading
  result.results = r2.results;
  if (r2.engineTimings) result.engineTimings = r2.engineTimings;
  result.ctMeant = { q: qn, to: m };
  MEANT.sw++;
  if (via === "google") MEANT.gsw++;
  if (via === "few") MEANT.few++;
  _fix.set(qn, { fix: m, words: [], via }); // the next look (a reload, another tab) is fixed before searching
};

export const interceptor = {
  name: "Clean Titles typo fixer",
  // it learns only with Personalized results on (LEARN), the default is off, so say so (principle: Honest)
  description: "Fixes typos before searching, like Google's 'Showing results for'. With Personalized results on, it also learns the names you search for.",
  init(ctx) {
    if (ctx && typeof ctx.fetch === "function" && !_fetch) _fetch = ctx.fetch;
    if (ctx && ctx.dir) DIR = ctx.dir;
    load();
  },
  async intercept(query, context) {
    if (!_fetch && context && typeof context.fetch === "function") _fetch = context.fetch;
    // the engines start at once on the typed search; the check runs alongside (it is already running from
    // __ctPre) and meantSwap searches the fix when it finds one. Only a fix already in hand changes the search here.
    try {
      const qn = norm(query), c = _fix.get(qn);
      if (!c) check(query).catch(() => {});
      return { query: (c && c.fix) || query };
    } catch { return { query }; }
  },
};

