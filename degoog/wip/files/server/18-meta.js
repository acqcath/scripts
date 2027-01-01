// ----- server/18-meta.js: Round 3: channel / upload age / journal / citations read from what the video and
// science engines ALREADY download (no request of our own), the Videos tab's non-videos, and a tab that would be empty -----
// Each of those engines' executeSearch gets the same context with a `fetch` that also keeps a copy of the answer; after
// the engine returns, the copy is read here. Any error: the engine behaves exactly as unwrapped.

const MT_ENGINE = /video|youtube|image|crossref|openalex|pubmed|semantic|arxiv|europe.?pmc|(?:^|[-_ ])core(?:[-_ ]|$)/i;
const MT_MAX = 4000, MT_BIG = 3_000_000;
const MTV = new Lru(MT_MAX); // video address key -> { ch, t }
const MTS = new Lru(MT_MAX); // paper title key -> { j, y, c }
const MTI = new Lru(MT_MAX); // picture address (full or thumbnail) -> height / width
const MTN = {}; // status: engine -> { n: results seen, d: with data, shape? }

const mtEnt = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const mtText = (s) => String(s == null ? "" : s).replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
  if (e[0] !== "#") return mtEnt[e.toLowerCase()];
  const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
}).replace(/<\/?[a-z][^>]*>/gi, "").replace(/[]/g, "").replace(/\s+/g, " ").trim();
export const mtVidKey = (u) => {
  const id = ytId(u);
  if (id) return `yt:${id}`;
  try { const x = new URL(u); return (x.host.replace(/^(?:www|m)\./, "") + x.pathname.replace(/\/+$/, "") + x.search).toLowerCase(); } catch { return ""; }
};
export const mtTitleKey = (t) => mtText(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// "2 years ago", "Streamed 3 weeks ago", "May 3, 2022", "2021-05-03T..", seconds or milliseconds -> ms, else 0
// (core pubStamp: a source that gives only the day gets that day's noon UTC, which the page never words as hours)
export const mtWhen = (v, now = Date.now()) => {
  const s = String(v || "").trim();
  if (typeof v !== "number" && (s.length > 60 || !/\d\s*[a-z]+\.?\s+ago\b|\b(?:19|20)\d\d\b/i.test(s))) return 0; // no year: not a date we can trust
  const t = typeof v === "number" ? (v < 1e11 ? v * 1000 : v) : pubStamp(s, now);
  return (t > 6e11 || /\bago\b/i.test(s)) && t <= now + 864e5 ? t : 0;
};

const mtVid = (url, ch, when) => {
  const k = mtVidKey(url);
  if (!k) return;
  const c = mtText(ch).slice(0, 80), t = mtWhen(when);
  if (!c && !t) return;
  const o = MTV.get(k) || { ch: "", t: 0 };
  if (c) o.ch = c;
  if (t) o.t = t;
  MTV.set(k, o);
};
const mtPaper = (title, journal, year, cites) => {
  const k = mtTitleKey(Array.isArray(title) ? title[0] : title);
  if (!k) return;
  const j = mtText(Array.isArray(journal) ? journal[0] : journal).slice(0, 120);
  const y = Number(String(year || "").slice(0, 4)), yy = y >= 1500 && y <= new Date().getFullYear() + 1 ? y : 0;
  const c = cites == null || cites === "" ? null : Number(cites);
  const o = MTS.get(k) || { j: "", y: 0, c: null };
  if (j && !o.j) o.j = j;
  if (yy && !o.y) o.y = yy;
  if (Number.isFinite(c) && c >= 0 && (o.c == null || c > o.c)) o.c = c;
  if (!o.j && !o.y && o.c == null) return;
  MTS.set(k, o);
};
const mtJson = (t) => { try { return JSON.parse(t); } catch { return null; } };
const mtArr = (x) => (Array.isArray(x) ? x : []);
const mtJsStr = (s) => { try { return JSON.parse(`"${s}"`); } catch { return s; } };

// each picture's size from the Images engines' own answers (degoog's result has none): its tile's shape (page/07 picLoad)
const mtPic = (urls, w, h) => { if (w > 0 && h > 0) for (const u of urls) if (u) MTI.set(u, Math.round((h / w) * 1000) / 1000); };
const mtBingI = (html) => { for (const [a] of html.matchAll(/<a\b[^>]*\bclass="iusc"[^>]*>/g)) { // m="{murl, turl..}" href="..&expw=1920&exph=1440"
  const d = mtJson((/\sm="([^"]*)"/.exec(a) || [])[1]?.replace(/&quot;/g, '"').replace(/&amp;/g, "&")), n = (k) => +(new RegExp(`[?&;]${k}=(\\d+)`).exec(a) || [])[1];
  if (d) mtPic([d.murl, d.turl], n("expw"), n("exph")); } };
const mtBraveI = (html) => { for (const m of html.matchAll(/thumbnail:\{src:"([^"]+)"([^{}]*)\}(?:,properties:\{[^{}]*?\bheight:(\d+),width:(\d+))?/g)) { // the thumbnail's own size is null for a few: the original's (same shape) is next to it
  const t = /\bheight:(\d+),width:(\d+)/.exec(m[2]); mtPic([mtJsStr(m[1])], +(t ? t[2] : m[4]), +(t ? t[1] : m[3])); } };
// Parsers, by the address that was asked
const mtBing = (html) => {
  const parts = html.split(/\smmeta=/);
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i].slice(0, 6000), q = p[0], end = p.indexOf(q, 1);
    if ((q !== '"' && q !== "'") || end < 0) continue;
    const d = mtJson(p.slice(1, end).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&"));
    const u = d && (d.murl || d.pgurl);
    if (!u) continue;
    const at = p.indexOf("_meta", end);
    const spans = [...p.slice(at < 0 ? end : at).matchAll(/<span\b[^>]*>([^<]{1,100})<\/span>/g)].map((m) => mtText(m[1])).filter(Boolean);
    let age = "", ch = "";
    for (const s of spans) {
      if (!age && mtWhen(s)) { age = s; continue; }
      if (/\bviews?\b|^[\d.,]+\s*[KMB]?$|^\d{1,3}(?::\d\d)+$|^[·•|-]+$/i.test(s) || /^(?:YouTube|Vimeo|Dailymotion|TikTok|Facebook|MSN|Bing)$/i.test(s)) continue;
      ch = s;
    }
    mtVid(u, ch, age);
  }
};
const mtBrave = (html) => {
  const re = /\burl:"((?:https?:|https?\\u003A)[^"]{6,600})"/g, hits = [];
  for (let m; (m = re.exec(html)) && hits.length < 400;) { const u = mtJsStr(m[1]); if (mtVideoSite(u)) hits.push([u, m.index]); }
  hits.forEach(([u, at], i) => {
    const seg = html.slice(at, Math.min(at + 4000, i + 1 < hits.length && hits[i + 1][0] !== u ? hits[i + 1][1] : at + 4000));
    const age = /\b(?:page_age|age):"((?:[^"\\]|\\.){1,40})"/.exec(seg), ch = /\bcreator:"((?:[^"\\]|\\.){1,80})"/.exec(seg);
    mtVid(u, ch ? mtJsStr(ch[1]) : "", age ? mtJsStr(age[1]) : "");
  });
};
const mtDdg = (text) => { for (const x of mtArr(mtJson(text)?.results)) if (x) { if (x.content) mtVid(x.content, x.uploader, x.published); mtPic([x.image, x.thumbnail], +x.width, +x.height); } }; // v.js, i.js
const mtStartpage = (html) => {
  const m = /React\.createElement\(UIStartpage\.AppSerp\w*, ?(.+)\),?$/m.exec(html);
  const j = mtJson(m ? m[1] : html);
  for (const b of mtArr(j?.render?.presenter?.regions?.mainline)) for (const x of mtArr(b && b.results)) {
    if (!x || !x.clickUrl) continue;
    if (x.thumbnailUrl) mtPic([x.rawImageUrl, ...[x.thumbnailUrl, x.clickUrl].map((u) => { try { return new URL(u, "https://www.startpage.com").href; } catch { return ""; } })], +x.width, +x.height);
    mtVid(x.clickUrl, x.channelTitle || x.channel || x.uploader || x.author || "", x.publishDate || x.publishedDate || x.publishedAt || x.date || x.age);
  }
};
const mtYoutube = (text) => {
  const parts = text.split(/"videoRenderer":\s*\{\s*"videoId":\s*"/);
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i].slice(0, 20000), id = /^[\w-]{11}/.exec(p);
    if (!id) continue;
    const age = /"publishedTimeText":\s*\{\s*"simpleText":\s*"([^"]{1,60})"/.exec(p), ch = /"ownerText":\s*\{\s*"runs":\s*\[\s*\{\s*"text":\s*"((?:[^"\\]|\\.){1,100})"/.exec(p);
    mtVid(`https://www.youtube.com/watch?v=${id[0]}`, ch ? mtJsStr(ch[1]) : "", age ? age[1] : "");
  }
};
const mtEuropepmc = (t) => { for (const x of mtArr(mtJson(t)?.resultList?.result)) mtPaper(x.title, x.journalInfo?.journal?.title || x.journalTitle, x.pubYear || x.journalInfo?.yearOfPublication, x.citedByCount); };
const mtOpenalex = (t) => { for (const x of mtArr(mtJson(t)?.results)) mtPaper(x.title || x.display_name, x.primary_location?.source?.display_name || x.host_venue?.display_name, x.publication_year, x.cited_by_count); };
const mtSemantic = (t) => {
  const j = mtJson(t);
  for (const x of mtArr(j?.results || j?.data)) mtPaper(x.title?.text || x.title, x.journal?.name || x.venue?.text || (typeof x.venue === "string" ? x.venue : ""), x.year?.text || x.year || x.pubDate, x.citationStats?.numCitations ?? x.citationCount);
};
const mtCrossref = (t) => { for (const x of mtArr(mtJson(t)?.message?.items)) mtPaper(x.title, x["container-title"], (x.issued || x.published)?.["date-parts"]?.[0]?.[0], x["is-referenced-by-count"]); };
const mtCore = (t) => { for (const x of mtArr(mtJson(t)?.results)) mtPaper(x.title, mtArr(x.journals).map((j) => j && j.title).find(Boolean), x.yearPublished, x.citationCount); };
const mtTag = (x, tag) => { const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`).exec(x); return m ? m[1] : ""; };
const mtArxiv = (t) => { for (const e of t.split(/<entry\b[^>]*>/).slice(1)) mtPaper(mtTag(e, "title"), mtTag(e, "arxiv:journal_ref"), mtTag(e, "published"), null); };
const mtPubmed = (t) => {
  for (const a of t.split(/<PubmedArticle\b[^>]*>/).slice(1)) {
    const j = mtTag(a, "Journal"), d = mtTag(j, "PubDate");
    mtPaper(mtTag(a, "ArticleTitle"), mtTag(j, "Title"), mtTag(d, "Year") || /\b(?:19|20)\d\d\b/.exec(mtTag(d, "MedlineDate"))?.[0], null);
  }
};
const MT_PARSERS = [
  [/(^|\.)bing\.com$/, /\/videos?\//, mtBing], [/(^|\.)brave\.com$/, /videos/, mtBrave], [/(^|\.)duckduckgo\.com$/, /\/[vi]\.js/, mtDdg],
  [/(^|\.)bing\.com$/, /\/images\//, mtBingI], [/(^|\.)brave\.com$/, /images/, mtBraveI],
  [/(^|\.)startpage\.com$/, null, mtStartpage], [/(^|\.)youtube\.com$/, /\/results|\/youtubei\//, mtYoutube],
  [/(^|\.)ebi\.ac\.uk$|(^|\.)europepmc\.org$/, null, mtEuropepmc], [/(^|\.)openalex\.org$/, null, mtOpenalex],
  [/(^|\.)semanticscholar\.org$/, /\/search/, mtSemantic], [/(^|\.)crossref\.org$/, /\/works/, mtCrossref],
  [/(^|\.)core\.ac\.uk$/, null, mtCore], [/(^|\.)arxiv\.org$/, null, mtArxiv], [/(^|\.)ncbi\.nlm\.nih\.gov$/, /efetch/, mtPubmed],
];
export const mtParse = (url, text) => {
  try {
    const u = new URL(url);
    const p = MT_PARSERS.find(([h, path]) => h.test(u.hostname) && (!path || path.test(u.pathname)));
    if (!p || !text || text.length > MT_BIG) return false;
    p[2](String(text));
    return true;
  } catch { return false; }
};
// A parse that found nothing keeps the answer's SHAPE (field and class names only: the status feed is public, and an
// answer's text could hold the search)
const mtShape = (url, text) => {
  let host = ""; try { host = new URL(url).hostname; } catch {}
  const j = mtJson(text);
  let names;
  if (j && typeof j === "object") {
    const first = (o, d) => { if (d > 4 || !o || typeof o !== "object") return []; if (Array.isArray(o)) return first(o[0], d + 1); return Object.keys(o).slice(0, 12).flatMap((k) => [k, ...first(o[k], d + 1).map((x) => `.${x}`)]); };
    names = first(j, 0);
  } else names = [...String(text).matchAll(/\bclass=["']([\w -]*(?:meta|video|channel|date|age|journal)[\w -]*)["']|"(\w*(?:Renderer|Text|Date|age))"\s*:/gi)].map((m) => m[1] || m[2]);
  return `${host} ${String(text).length}b ${[...new Set(names)].join(",")}`.slice(0, 220);
};

const mtAR = (r) => MTI.get(r.imageUrl) || MTI.get(thInner(r.thumbnail)) || 0;
const mtMeta = (r, type) => {
  if (!r || !r.url) return null;
  if (type === "images") return mtAR(r) || null;
  if (type === "science") return MTS.get(mtTitleKey(r.title || "")) || null;
  return MTV.get(mtVidKey(r.url)) || null;
};
const mtCount = (name, results, sent) => {
  const type = /image/i.test(name) ? "images" : /video|youtube/i.test(name) ? "videos" : "science";
  const o = MTN[name] || (MTN[name] = { n: 0, d: 0 });
  const d = results.filter((r) => mtMeta(r, type)).length;
  o.n += results.length; o.d += d;
  if (d) delete o.shape; else if (results.length && sent.length) o.shape = mtShape(...sent[sent.length - 1]);
};

// Wrap one engine instance (once)
// Startpage's Web engine is wrapped the same way, only to read Google's spelling correction (server/07 gspPut)
const MT_SPWEB = (s) => /startpage/i.test(s) && !/image|news|video/i.test(s);
const mtGsp = (query, texts) => {
  for (const [u, t] of texts) {
    let h = ""; try { h = new URL(u).hostname; } catch {}
    if (!/(^|\.)startpage\.com$/.test(h) || !t || t.length > MT_BIG) continue;
    const m = /React\.createElement\(UIStartpage\.AppSerp\w*, ?(.+)\),?$/m.exec(t), j = m && mtJson(m[1]);
    if (j) { gspPut(query, j); return; }
  }
};
export const SP_BLOCK = /Startpage Blocked|\/sp\/captcha-block/i;
const spBlocked = async (seen, context, err) => {
  try {
    if (!/parse_error|parseable/i.test(`${err && err.status} ${err && err.message}`)) return null;
    for (const [u, p] of seen) {
      let h = ""; try { h = new URL(u).hostname; } catch {}
      if (!/(^|\.)startpage\.com$/.test(h)) continue;
      const t = await Promise.race([p, new Promise((r) => { const x = setTimeout(() => r(""), 150); if (x.unref) x.unref(); })]);
      if (t && SP_BLOCK.test(String(t).slice(0, 20000))) {
        const msg = "Startpage blocked this instance (its block page)";
        return context && typeof context.engineError === "function" ? context.engineError("blocked", msg, { engine: "Startpage" }) : Object.assign(new Error(msg), { status: "blocked" });
      }
    }
  } catch {}
  return null;
};
export const mtWrap = (inst, name = "") => {
  if (!inst || inst.__ctMeta || typeof inst.executeSearch !== "function") return false;
  const run = inst.executeSearch, sp = MT_SPWEB(`${name} ${inst.name || ""}`) && !MT_ENGINE.test(`${name} ${inst.name || ""}`);
  inst.executeSearch = async function (query, page, timeFilter, context) {
    let seen = [], ctx = context;
    try {
      const f = (context && context.fetch) || fetch;
      const fetchKeep = (url, opts) => Promise.resolve(f(url, opts)).then((res) => {
        try { seen.push([String((url && url.url) || url), res.clone().text().catch(() => "")]); } catch {}
        return res;
      });
      ctx = Object.create(context || null, { fetch: { value: fetchKeep, enumerable: true, configurable: true, writable: true } });
    } catch { ctx = context; }
    let out;
    try { out = await run.call(this, query, page, timeFilter, ctx); } catch (e) {
      // task r20261231.2: the engine's own block markers miss Startpage's block page ("Startpage Blocked", /sp/captcha-block):
      // it reports it as a parse error. Read the page it got and say blocked, so status eng and the rest say what it is.
      if (sp) { const br = await spBlocked(seen, context, e); if (br) throw br; }
      throw e;
    }
    try {
      let timer;
      const texts = await Promise.race([Promise.all(seen.map(async ([u, p]) => [u, await p])), new Promise((r) => { timer = setTimeout(() => r(null), 150); if (timer.unref) timer.unref(); })]);
      clearTimeout(timer);
      if (sp) { if (Number(page || 1) === 1) mtGsp(query, texts || []); return out; } // Google's correction only
      const used = (texts || []).filter(([u, t]) => mtParse(u, t));
      const list = Array.isArray(out) ? out : out && Array.isArray(out.results) ? out.results : [];
      mtCount(String(this.name || name).slice(0, 30), list, used.length ? used : texts || []);
    } catch {}
    return out;
  };
  inst.__ctMeta = 1;
  return true;
};
// degoog's engine list (server/14 etrDegoog); engines are reloaded now and then, so every search looks again (cheap)
let mtDg = null;
export const mtHook = () => {
  const go = (dg) => { try { for (const e of dg.instances()) if (e.instance && (MT_ENGINE.test(`${e.id} ${e.instance.name || ""}`) || MT_SPWEB(`${e.id} ${e.instance.name || ""}`))) mtWrap(e.instance, e.id); } catch {} };
  if (mtDg) return go(mtDg);
  return etrDegoog().then((dg) => { if (dg && dg.instances) { mtDg = dg; go(dg); } }, () => {});
};

// The meta onto the results (before ranking and again after, for what widening brought): videos by address, papers by
// title (Science tab, or a Web result on a scholarly site)
export const mtApply = (result, type) => {
  for (const r of (result && Array.isArray(result.results) ? result.results : [])) {
    if (!r || !r.url) continue;
    if (type === "images") { const ar = mtAR(r); if (ar) r.ctAR = ar; continue; }
    const v = MTV.get(mtVidKey(r.url));
    if (v) { if (v.ch) r.ctCh = v.ch; if (v.t) r.ctUp = v.t; }
    if (!r.ctUp && type === "videos" && r.publishedAt) { const t = mtWhen(r.publishedAt); if (t) r.ctUp = t; }
    let h = ""; try { h = new URL(r.url).hostname.toLowerCase().replace(/^www\./, ""); } catch {}
    if (!v && (type === "science" || kindHost(SCHOLAR, h))) { const s = MTS.get(mtTitleKey(r.title || "")); if (s) r.ctSci = { j: s.j, y: s.y, c: s.c }; }
  }
};
export const mtStatus = () => MTN;

// The tab asked for. degoog's routes hand the hook `searchType`; `type` kept for older ones
export const mtType = (params) => String((params && (params.searchType || params.type)) || "web").replace(/^tab:engine:/, "");

// Videos tab: only videos (on a video site, or with a length). The rest stay on Web
const MT_VSITE = /(^|\.)(?:youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com|dailymotion\.com|dai\.ly|twitch\.tv|tiktok\.com|rumble\.com|bilibili\.com|odysee\.com|bitchute\.com|streamable\.com|nicovideo\.jp|ted\.com)$/;
function mtVideoSite(u) {
  try {
    const x = new URL(u), h = x.hostname.toLowerCase();
    return MT_VSITE.test(h) || /(^|\.)peertube\./.test(h) || (/(^|\.)(?:facebook|instagram)\.com$/.test(h) && /\/(?:watch|videos|reels?|tv)(?:\/|$)/.test(x.pathname));
  } catch { return false; }
}
export const mtIsVideo = (r) => !!r && (!!r.duration || mtVideoSite(r.url || ""));
export const mtVideosOnly = (result, type) => {
  if (type === "videos" && result && Array.isArray(result.results)) result.results = result.results.filter(mtIsVideo);
};

// A tab that would be empty (after the retries): that kind of result from other asks and Web, else plain Web results.
// Costs time only then. result.ctFall = "kind" | "web" (the page's background boxes ignore such an answer)
const MT_FILL_MS = 6000;
const MT_KIND = {
  videos: mtIsVideo,
  images: (r) => !!r.thumbnail,
  science: (r) => { try { return kindHost(SCHOLAR, new URL(r.url).hostname.toLowerCase().replace(/^www\./, "")); } catch { return false; } },
  forums: (r) => {
    try {
      const x = new URL(r.url), h = x.hostname.toLowerCase();
      return /(^|\.)(?:reddit\.com|stackexchange\.com|stackoverflow\.com|superuser\.com|serverfault\.com|askubuntu\.com|news\.ycombinator\.com|quora\.com)$/.test(h) || /^(?:forums?|community|communities|discuss|discourse|boards)\./.test(h) || /\/(?:forums?|threads?)\/[^/]|showthread\.php|viewtopic\.php|\/t\/[^/]+\/\d+/.test(x.pathname);
    } catch { return false; }
  },
};
export const mtFill = async (result, query, params, hs, cap = MT_FILL_MS) => {
  const q = String(query || "").trim();
  if (!hs || !result || !Array.isArray(result.results) || result.results.length || !q || q.startsWith("!") || Number((params && params.page) || 1) > 1) return;
  const type = mtType(params);
  const ask = (query2, t) => {
    let timer;
    const late = new Promise((r) => { timer = setTimeout(() => r([]), cap); if (timer.unref) timer.unref(); });
    return Promise.race([Promise.resolve().then(() => hs({ query: query2, ...(params || {}), searchType: t, type: t, page: 1 })).then((x) => (x && Array.isArray(x.results) ? x.results.filter((r) => r && r.url) : []), () => []), late]).finally(() => clearTimeout(timer));
  };
  // the same tab in plainer words (no question words) as one more source of its own kind, beside Web
  const rq = relaxQ(q);
  const [same, web] = await Promise.all([rq && type !== "web" ? ask(rq, type) : type === "web" ? ask(rq || q, "news") : [], type === "web" ? (rq ? ask(rq, "web") : []) : ask(q, "web")]);
  const seen = new Set(), uniq = (a) => a.filter((r) => !seen.has(r.url) && seen.add(r.url));
  const is = MT_KIND[type];
  let rs, how = "kind";
  if (type === "web") rs = uniq([...web, ...same]);
  else {
    rs = uniq([...(type === "videos" ? same.filter(mtIsVideo) : same), ...(is ? web.filter(is) : [])]);
    if (!rs.length) { rs = uniq(web); how = "web"; }
  }
  if (!rs.length) return;
  result.results = rs.map(({ ctRel, ctBest, ...r }) => r); // another search's scores were for other words
  result.ctFall = how;
};
