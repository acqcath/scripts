// clean-titles core: pure functions (no DOM), shared by the page script and the tests.
// Everything here runs synchronously before first paint, so it only uses data already in the page.

// ===== Sites: registrable domain via the public suffix list =====
// The list arrives compiled as a tree string (reversed labels): "uk(co,org,...),jp(ac,...)", "!" = also a rule itself
export const pslParse = (enc) => {
  const root = {}, stack = [];
  let cur = root, last = null, s = 0;
  // Small hand parser: one pass over char codes, names cut with slice (no per-character string building, no regex)
  for (let i = 0, n = enc.length; i <= n; i++) {
    const c = i < n ? enc.charCodeAt(i) : 44; // 44 "," 40 "(" 41 ")" 33 "!"
    if (c !== 44 && c !== 40 && c !== 41) continue;
    if (i > s) {
      const also = enc.charCodeAt(i - 1) === 33, k = enc.slice(s, also ? i - 1 : i);
      const node = cur[k] || (cur[k] = {});
      if (c !== 40 || also) node.$ = 1;
      last = node;
    }
    if (c === 40) { stack.push(cur); cur = last; }
    else if (c === 41) cur = stack.pop();
    s = i + 1;
  }
  return root;
};
// Rules: plain, "*" wildcard, "!" exception (stored as key "!x"). Default rule "*": the last label is the suffix.
export const regDomain = (host, psl) => {
  host = String(host || "").toLowerCase().replace(/\.$/, "");
  if (!host || /^[\d.]+$/.test(host) || host.includes(":")) return host;
  // No list (the static file failed to load): the host itself, minus www./m. - never guess a suffix, since the bare
  // default rule would make "co.uk" one site
  if (!psl) return host.replace(/^(?:www\d?|m)\./, "");
  const L = host.split(".");
  let n = psl, sfx = 1; // number of labels in the longest matching suffix
  for (let i = L.length - 1, d = 1; i >= 0 && n; i--, d++) {
    const lab = L[i];
    if (n["!" + lab]) { sfx = d - 1; break; }
    const next = n[lab] || n["*"];
    if (!next) break;
    if (next.$) sfx = d;
    n = next;
  }
  return sfx >= L.length ? host : L.slice(L.length - sfx - 1).join(".");
};

// ===== Dedupe: one key per document =====
// Hosts that are another site's copy or mirror, mapped to the original
const WIKI_MIRROR = /^(?:www\.)?(?:wikiwand\.com|wikipedia\.com|wiki2\.org|wikizero\.com|db0nus869y26v\.cloudfront\.net|everybodywiki\.com|en\.wikibrief\.org|newworldencyclopedia\.org)$/;
const SHORT = { "apple.co": "apple.com", "youtu.be": "youtube.com", "redd.it": "reddit.com", "amzn.to": "amazon.com", "amzn.eu": "amazon.com" };
export const shortTarget = (host) => SHORT[host] || "";
// Locale path segments ("/en-us/", "/de_DE/", "/ja/") on sites that publish one page per locale
const LOCALE_SEG = /^(?:[a-z]{2}(?:[-_][a-z]{2,4})?|[a-z]{2}-[a-z]{4}(?:-[a-z]{2})?)$/i;
const LOCALE_SITES = /(^|\.)(apple\.com|microsoft\.com|mozilla\.org|developer\.mozilla\.org|learn\.microsoft\.com|docs\.github\.com|cloud\.google\.com|developer\.android\.com|docs\.aws\.amazon\.com|nextjs\.org|vuejs\.org|kotlinlang\.org|docs\.python\.org)$/;
// Wikipedia article key, from any mirror or form: "wiki:<lang>:<title>" (simple. counts as en)
const wikiKey = (h, path, sp) => {
  let m = /^(?:([a-z-]{2,12})\.)?(?:m\.)?wikipedia\.(?:org|com)$/.exec(h);
  let lang = m ? m[1] || "en" : "", title = "";
  if (m) {
    if (lang === "www") lang = "en";
    if (lang === "simple") lang = "en";
    const t = /^\/wiki\/(.+)$/.exec(path);
    title = t ? t[1] : sp.get("title") || "";
  } else if (/^(?:www\.)?wikiwand\.com$/.test(h)) {
    const t = /^\/([a-z-]{2,12})\/(?:articles\/)?(.+)$/.exec(path) || [null, "en", path.slice(1)];
    lang = t[1]; title = t[2];
  } else if (WIKI_MIRROR.test(h)) {
    const t = /^\/(?:wiki|entry|en\/wiki)\/(.+)$/.exec(path);
    if (!t) return "";
    lang = "en"; title = t[1];
  } else return "";
  if (!title) return "";
  try { title = decodeURIComponent(title); } catch {}
  title = title.replace(/_/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  return title ? `wiki:${lang}:${title}` : "";
};
// arXiv paper key: abs/pdf/html, any version, ar5iv and export mirrors -> "arxiv:<id>" (version kept separately)
export const arxivId = (h, path) => {
  if (!/(^|\.)(arxiv\.org|ar5iv\.org|ar5iv\.labs\.arxiv\.org|alphaxiv\.org)$/.test(h)) return null;
  const m = /^\/(?:abs|pdf|html|papers?|overview)\/((?:\d{4}\.\d{4,5})|(?:[a-z-]+(?:\.[A-Z]{2})?\/\d{7}))(v\d+)?(?:\.pdf)?\/?$/i.exec(path);
  return m ? { id: m[1].toLowerCase(), v: m[2] ? Number(m[2].slice(1)) : 0, kind: /^\/pdf\//.test(path) ? "PDF" : /^\/html\//.test(path) || /ar5iv/.test(h) ? "HTML" : "abs" } : null;
};
// Pagination and comment pages that belong to the same article
// (a bare "/2" counts only after a word-like segment: "/my-article/2", never "/2" or "/2024/11")
const PAGE_TAIL = /\/(?:page|comment-page|p)-?\d+\/?$|\/(?:page|comments?|amp|all|print)\/?\d*\/?$|(?<=\/[a-z][^/]*[a-z][^/]*)\/\d{1,2}\/?$/i;
const DROP_PARAMS = /^(page|p|pg|start|comments?|cpage|amp|output|view|print|lang|hl|locale|ref|src|from|utm_\w+|fbclid|gclid|share|s|sh|via)$/i;
// One YouTube video under any of its addresses (youtube.com/watch?v=, m./music., youtu.be/, /shorts/, /live/, /embed/,
// extra parameters like &t=) -> its id (v164: the same video showed twice, as two pages)
export const ytVid = (raw) => {
  try {
    const x = new URL(raw), h = x.hostname.toLowerCase().replace(/^(?:www|m|music)\./, "");
    if (h === "youtu.be") return /^\/([\w-]{11})(?:$|[/?#])/.exec(x.pathname)?.[1] || "";
    if (h !== "youtube.com" && h !== "youtube-nocookie.com") return "";
    const v = x.searchParams.get("v");
    if (v && /^[\w-]{11}$/.test(v)) return v;
    return /^\/(?:shorts|live|embed|v)\/([\w-]{11})(?:$|[/?#])/.exec(x.pathname)?.[1] || "";
  } catch { return ""; }
};
export const docKey = (raw) => {
  const yv = ytVid(raw);
  if (yv) return `youtube.com/watch?v=${yv}`;
  let u;
  try { u = new URL(raw); } catch { return String(raw || ""); }
  let h = u.hostname.toLowerCase().replace(/^(?:www\d?|m|mobile|amp|old|new)\./, "");
  if (SHORT[h]) h = SHORT[h];
  const path0 = u.pathname.replace(/\/+$/, "") || "/";
  const w = wikiKey(u.hostname.toLowerCase(), u.pathname, u.searchParams);
  if (w) return w;
  const ax = arxivId(h, u.pathname);
  if (ax) return `arxiv:${ax.id}`;
  // *.react.dev language mirrors (es.react.dev, zh-hans.react.dev) are react.dev
  if (/\.react\.dev$/.test(h)) h = "react.dev";
  // NeurIPS proceedings: the old nips.cc hosts and the PDF of a /paper/<id>-<slug> page are one paper (proceedings copy)
  if (/^(?:papers|proceedings)\.(?:neurips|nips)\.cc$/.test(h)) { const m = /^\/paper\/(\d+)-[^/]*?(?:\.pdf)?$/i.exec(u.pathname); if (m) return `neurips:${m[1]}`; }
  let segs = path0.split("/").filter(Boolean);
  if (LOCALE_SITES.test(h)) {
    segs = segs.filter((s, i) => !(i < 2 && LOCALE_SEG.test(s) && !/^(kb|api|docs|en)$/i.test(s) || (i < 2 && /^(en|kb)$/i.test(s))));
    // Apple support: /kb/HT201295, /en-us/HT201295 and /HT201295 are one article
  }
  let path = "/" + segs.join("/");
  path = path.replace(PAGE_TAIL, "").replace(/\.amp(?:\.html)?$|\/amp$/i, "").replace(/\/index\.(?:html?|php)$/i, "").replace(/\/+$/, "") || "/";
  const keep = [...u.searchParams].filter(([k]) => !DROP_PARAMS.test(k)).sort(([a], [b]) => (a < b ? -1 : 1));
  const qs = keep.length ? "?" + keep.map(([k, v]) => `${k}=${v}`).join("&") : "";
  return `${h}${path.toLowerCase()}${qs}`;
};
// Title for same-title comparisons: lowercase words only, site-name tail and "(page 2)" style bits dropped
export const titleKey = (t) => String(t || "").toLowerCase()
  .replace(/\s*[|–—·:-]\s*(?:page|part)\s*\d+(?:\s*of\s*\d+)?\s*$/, "").replace(/\((?:page|part)\s*\d+\)/g, "")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// Merge results: same document key, then same title within the same site. Input: [{url, title, ...}] in rank
// order. Output: kept items (first = best ranked), each with .alts = [{url, label}] for its other versions.
// Incremental form (endless scroll adds pages to the same search): add(item) -> {rec} for a new document,
// {dup: rec} for another copy of one already kept
export const deduper = (psl) => {
  const byKey = new Map(), byTitle = new Map();
  return (it) => {
    let host = "";
    try { host = new URL(it.url).hostname.toLowerCase(); } catch {}
    const site = regDomain(SHORT[host.replace(/^www\./, "")] || host, psl);
    const k = docKey(it.url);
    const tk = titleKey(it.title);
    // 12+ characters: shorter titles ("Home", "Login") repeat across unrelated pages of one site
    const tkey = tk.length >= 12 ? `${site} ${tk}` : "";
    const hit = byKey.get(k) || (tkey && byTitle.get(tkey));
    if (hit) { addAlt(hit, it); return { dup: hit }; }
    const rec = { ...it, site, key: k, alts: [] };
    byKey.set(k, rec);
    if (tkey) byTitle.set(tkey, rec);
    return { rec };
  };
};
export const dedupe = (items, psl) => {
  const add = deduper(psl), out = [];
  for (const it of items) { const r = add(it); if (r.rec) out.push(r.rec); }
  for (const r of out) r.alts = altLabels(r);
  return out;
};
const addAlt = (rec, it) => { (rec._m || (rec._m = [])).push(it); };
// Extra versions shown as small links: "PDF · HTML · v7 latest" (papers); other merged copies add nothing
const altLabels = (r) => {
  const all = [r, ...(r._m || [])];
  delete r._m;
  if (!r.key.startsWith("arxiv:")) return [];
  let host = "";
  const info = all.map((x) => { try { const u = new URL(x.url); host = u.hostname.replace(/^www\./, ""); return { x, a: arxivId(host, u.pathname) }; } catch { return null; } }).filter((y) => y && y.a);
  const id = r.key.slice(6), labs = [], seen = new Set([info[0] && info[0].a.kind]);
  for (const kind of ["PDF", "HTML"]) if (!seen.has(kind)) { seen.add(kind); labs.push({ label: kind, url: kind === "PDF" ? `https://arxiv.org/pdf/${id}` : `https://arxiv.org/html/${id}` }); }
  const vmax = Math.max(0, ...info.map((y) => y.a.v));
  const shownV = info[0] ? info[0].a.v : 0;
  if (vmax > 1 && shownV && shownV < vmax) labs.push({ label: `v${vmax} latest`, url: `https://arxiv.org/abs/${id}` });
  return labs;
};

// ===== Site cap (planPage): 2 per site, the rest folded; lifted for a site the search names ("site:x", "reddit", "apple support") =====
export const namedSites = (q, psl) => {
  const s = new Set();
  const m = /(?:^|\s)site:(\S+)/i.exec(q);
  if (m) s.add(regDomain(m[1].replace(/^https?:\/\//, "").replace(/\/.*$/, ""), psl));
  return { set: s, words: new Set(String(q).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3)) };
};
// Search words that name a site without being its domain's first label (seen in the recorded searches
// "mdn array map", "npm lodash", "pip requests")
const SITE_WORD = { mdn: "mozilla.org", npm: "npmjs.com", pip: "pypi.org", pypi: "pypi.org" };
const siteNamed = (site, named) => named.set.has(site) || named.words.has(site.split(".")[0]) || [...named.words].some((w) => SITE_WORD[w] === site);

// ===== One page of results, planned before paint =====
// The page script applies the plan; it keeps no logic of its own. ctx lives for one search (endless scroll pages
// reuse it): listCtx(q, psl, prefs) with prefs = {site: "hide"} (missing = shown). Task 88: the page never reorders;
// order is the server's alone (server/11 googleLead), the plan only hides, folds and caps.
export const listCtx = (q, psl, prefs = {}) => ({ add: deduper(psl), copies: [], named: namedSites(q, psl), count: new Map(), prefs, cap: 2, nav: navName(q), navDone: false });
// ===== Site searches ("asura scans", "asurascaxs") =====
// A search of 1-3 words whose letters, joined, are a site's name (its domain's first label), allowing 1-2 typos
// for longer names. The site with that name that has the most results on the page is the one meant: its top result
// goes first with the rest of it folded under it, and other sites with nearly the same name (copies, mirrors:
// asurascanz.com, asurascans.my) are folded under it too as "look-alike sites".
export const navName = (q) => {
  const s = String(q || "").toLowerCase().trim();
  if (!s || /[?:]|^!|\bsite:/.test(s)) return "";
  const w = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (!w.length || w.length > 3) return "";
  const j = w.join("");
  return j.length >= 4 && j.length <= 30 && /\p{L}/u.test(j) ? j : "";
};
const lev = (a, b) => {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let k = 1; k <= b.length; k++) cur[k] = Math.min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
};
export const navDist = (name, site) => {
  const l = String(site || "").toLowerCase().split(".")[0].replace(/-/g, "");
  if (!name || !l) return 9;
  if (l === name) return 0;
  return name.length >= 6 ? lev(name, l) : 9;
};

// ===== Same-shape results (spec 8) =====
// A search that names a type of result gets a plain list of that type: no boxes, rows, panels or AI on top.
const SHAPE_WORDS = [["pdf", /\b(?:pdf|pdfs)\b/], ["paper", /\b(?:paper|papers|arxiv|preprint)\b/], ["forum", /\b(?:reddit|forum|forums|thread|stackoverflow|stack overflow)\b/], ["docs", /\b(?:docs|documentation|api reference|reference manual)\b/], ["recipe", /\b(?:recipe|recipes)\b/], ["code", /\b(?:github|gitlab|repo|repository)\b/], ["lab", /\blab\b/], ["lecture", /\b(?:lecture|lectures|lecture notes)\b/], ["slides", /\b(?:slides|slide deck|ppt|pptx)\b/], ["video", /\b(?:video|videos|youtube)\b/]];
export const shapeOf = (q) => { const s = String(q || "").toLowerCase(); const t = SHAPE_WORDS.find(([, re]) => re.test(s)); return t ? t[0] : ""; };
// A site named to filter by ("… reddit", "mdn …"): only well-known destination words, and only with other words
// beside it (a search that is just "reddit" or "steelers" is a navigation, not a filter). Returns the domain or "".
const FILTER_SITE = { reddit: "reddit.com", stackoverflow: "stackoverflow.com", github: "github.com", youtube: "youtube.com", wikipedia: "wikipedia.org", wiki: "wikipedia.org", quora: "quora.com", mdn: "mozilla.org", npm: "npmjs.com", pypi: "pypi.org", imdb: "imdb.com", amazon: "amazon.com", ebay: "ebay.com", etsy: "etsy.com", twitter: "x.com", hackernews: "ycombinator.com", arxiv: "arxiv.org", goodreads: "goodreads.com", letterboxd: "letterboxd.com", yelp: "yelp.com", tripadvisor: "tripadvisor.com" };
export const filterSite = (q) => {
  const s = String(q || "").toLowerCase();
  if (/(?:^|\s)site:/.test(s)) return "";
  const words = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length < 2) return "";
  const w = words.find((x) => FILTER_SITE[x]);
  return w ? FILTER_SITE[w] : "";
};
// "Only reddit.com results ›" line: the named site has fewer than 3 of the first 10 results
export const onlyLine = (q, sites) => { const d = filterSite(q); return d && sites.slice(0, 10).filter((x) => x === d).length < 3 ? d : ""; };
// The site: search the line runs when tapped: the named word is replaced by the operator
export const onlyQuery = (q, d) => { const w = Object.keys(FILTER_SITE).find((k) => FILTER_SITE[k] === d && new RegExp(`\\b${k}\\b`, "i").test(q)); return `${String(q).replace(w ? new RegExp(`\\s*\\b${w}\\b\\s*`, "i") : /$^/, " ").trim()} site:${d}`; };
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ""; } };
// items: [{url, title, ...}] in page order. Returns {shown, dups, hidden (Hide pref), capped (past the cap with no
// result of that site on this page), folds: Map(site -> {after, items})}.
// Order: as given (the server's). dedupe -> Hide drops -> 2 per site, rest folded
// The first path part of an address when it is the searched-for name (an account or company page on a shared site:
// github.com/tailscale/... -> "tailscale"), else ""
export const acctOf = (u, nav) => {
  let p; try { p = new URL(u).pathname.split("/").filter(Boolean).map((x) => decodeURIComponent(x).toLowerCase()); } catch { return ""; }
  return p[0] && navDist(nav, p[0]) <= 1 ? p[0] : "";
};
export const planPage = (items, ctx) => {
  const recs = [], dups = [], hidden = [], capped = [];
  for (const it of items) { const r = ctx.add(it); if (r.rec) recs.push(r.rec); else dups.push(it); }
  for (const r of recs) r.alts = altLabels(r);
  const kept = recs.filter((r) => (ctx.prefs[r.site] === "hide" ? (hidden.push(r), false) : true));
  // Site search (first page only): one result of the site meant shown, its look-alikes folded under it
  let navSite = "", alike = new Set();
  if (ctx.nav && !ctx.navDone) {
    ctx.navDone = true;
    const m = new Map();
    kept.forEach((r, i) => { const d = navDist(ctx.nav, r.site); if (d <= 2) { const x = m.get(r.site) || { d, n: 0, i }; x.n++; m.set(r.site, x); } });
    // The site meant = the matching site ranked highest (Google's order leads, v156): nothing moves; its look-alikes
    // fold under it and only its first page shows
    const best = [...m].sort((a, b) => a[1].i - b[1].i)[0];
    if (best) {
      navSite = best[0];
      alike = new Set([...m.keys()].filter((s) => s !== navSite));
      ctx.navSite = navSite;
    }
  }
  const shown = [], folds = new Map();
  for (const r of kept) {
    // Copies (M3): same title and snippet after normalizing (one contains the other), any site: hidden, the first one
    // stays (v164, the user: "exact copies ... should be hidden. same for all types of results"; they used to fold
    // under it as "+N similar pages")
    const ck = copyKey(r), orig = ck && (ctx.copies || []).find((x) => sameCopy(x.ck, ck));
    if (orig) {
      ctx.copies.push({ ck, r: orig.r }); // a copy of a copy is the same page too
      dups.push(r);
      continue;
    }
    if (ck && ctx.copies) ctx.copies.push({ ck, r });
    if (navSite && alike.has(r.site)) {
      const head = shown.find((x) => x.site === navSite);
      if (head) { if (!folds.has("~alike")) folds.set("~alike", { after: head, items: [], label: "look-alike sites" }); folds.get("~alike").items.push(r); continue; }
    }
    // The searched-for thing's own account on another site (github.com/tailscale, x.com/Tailscale): it counts as one
    // place like the thing's own site, so its first page shows and the rest fold under it ("1 more from
    // github.com/tailscale") instead of two pages of the same account in a row (v111)
    const own = navSite && r.site !== navSite && acctOf(r.url, ctx.nav);
    if (own) {
      const k = `${r.site}/${own}`, c2 = ctx.count.get(k) || 0;
      ctx.count.set(k, c2 + 1);
      if (c2 < 1) { shown.push(r); continue; }
      const head = [...shown].reverse().find((x) => x.site === r.site && acctOf(x.url, ctx.nav) === own);
      if (!head) { capped.push(r); continue; }
      if (!folds.has(k)) folds.set(k, { after: head, items: [], label: k });
      folds.get(k).items.push(r);
      continue;
    }
    // Related results stack by the most specific place they share (v164, the user: "same website or same channel ...
    // pick the best category"): a video with a known channel (r.ch, server oEmbed) by its channel, everything else by
    // its site. So a video site's results stack per channel ("2 more from <channel>"), not all under the site's name.
    const g = r.ch ? `${r.site}\u0000${r.ch}` : r.site, gOf = (x) => (x.ch ? `${x.site}\u0000${x.ch}` : x.site);
    const c = ctx.count.get(g) || 0;
    ctx.count.set(g, c + 1);
    if ((r.site === navSite ? c < 1 : c < ctx.cap || siteNamed(r.site, ctx.named))) { shown.push(r); continue; }
    // Folds only under a result of the same page: one placed on an earlier page would push down what's on screen
    const lastHere = [...shown].reverse().find((x) => gOf(x) === g);
    if (!lastHere) { capped.push(r); continue; }
    if (!folds.has(g)) folds.set(g, { after: lastHere, items: [], ...(r.ch ? { label: r.ch } : {}) });
    folds.get(g).items.push(r);
  }
  return { shown, dups, hidden, capped, folds };
};

// Copy test (M3): title (titleKey) and snippet as plain lowercase words, a trailing "..." dropped; two results are
// copies when each part of one contains the same part of the other. Parts shorter than the same-title rule's 12
// characters can't tell pages apart, so they never match.
export const txtFold = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, ""); // lowercase, accents off
export const txtWords = (t) => txtFold(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean); // the words of a text, folded
const plainWords = (t) => String(t || "").replace(/(?:\.\.\.|…)\s*$/, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const copyKey = (r) => { const t = titleKey(r && r.title), n = plainWords(r && r.snippet); return t.length >= 12 && n.length >= 12 ? { t, n } : null; };
const within = (a, b) => (a.length <= b.length ? b.includes(a) : a.includes(b));
export const sameCopy = (a, b) => !!a && !!b && within(a.t, b.t) && within(a.n, b.n);
// Similar videos (v163, the user: "stack similar videos too not just copies"): two video titles are about the same
// thing when, after packaging words (official, lyrics, HD, remastered…) and small words are dropped, they share 2+ words
// and at least half of all their words (jaccard >= 0.5): "Band - Song (Lyrics)" ~ "Band - Song Live at Hall",
// "reset AirPods Pro" ~ "reset AirPods Max"; "Song guitar tutorial" !~ "Song reaction first time".
const VID_NOISE = new Set("a an the of to in on at for by and or with from is it this that how what why my your i me we you our official video music audio lyrics lyric hd hq 4k 1080p 720p remastered remaster full version ft feat featuring new clip".split(" "));
const jaccard = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; const u = a.size + b.size - n; return u ? n / u : 0; };
export const vidWords = (t) => new Set(plainWords(t).split(" ").filter((w) => w && !VID_NOISE.has(w)));
// A search that names a kind of content a forum thread doesn't hold (v173): lyrics, chords, a recipe, specs, a
// manual, a price, a download, hours, a menu, a definition... A thread Google ranks first for such a search is talk
// about the thing, not the thing, so the page lets it join the Discussions box instead of leading Web (page/08).
const CONTENT_ASK = /\b(?:lyrics|lyric|chords|tabs|sheet music|recipes?|ingredients|specs|spec sheet|specifications|datasheet|data sheet|manual|user guide|price|prices|msrp|cost|download|pdf|apk|hours|opening times|menu|address|phone number|definition|define|meaning of|synonyms?|translation|translate|transcript|cast|release date|showtimes|tickets|weather|map|directions|wiki|wikipedia|calories|nutrition|dimensions|size chart|schedule|timetable|population)\b/i;
export const contentAsk = (q) => !/\b(?:reddit|forum|forums|discussion|thread|opinions?|experiences?|vs|versus|worth it|anyone|recommend\w*|advice|help|why)\b/i.test(String(q || "")) && CONTENT_ASK.test(String(q || ""));
export const vidSimilar = (a, b) => { const x = a instanceof Set ? a : vidWords(a), y = b instanceof Set ? b : vidWords(b); let n = 0; for (const w of x) if (y.has(w)) n++; return n >= 2 && jaccard(x, y) >= 0.5; };

// ===== Sites: Show / Hide, stored in degoog's own block list (task 88: no Prefer / Lower; old score lines stay) =====
// Block list without this site's own line (other lines, comments and patterns untouched)
export const unblockText = (block, domain) => {
  const d = String(domain).toLowerCase();
  return String(block || "").split("\n").filter((l) => { const t = l.trim().toLowerCase(); return t !== d && t !== `www.${d}`; }).join("\n");
};

// ===== Anti-SEO: signs on one search's web results (the server adds them up per site) =====
// v166 (M3b): the essay-mill list and the keyword-bait phrases are gone: one reranker judgment per result ("mass-produced
// SEO/affiliate content written to rank, not to inform"), made by the server at idle after the search and cached per
// address, arrives as result.ctSeo (inline.js __ctSEOW) -> item.mass. Copies and stale "best 20XX" lists stay.
// "Best ... 2023" when it's no longer 2023 (from March on, last year's list counts as stale too)
const staleBest = (title, now) => {
  if (!/\b(?:best|top \d+)\b/i.test(title)) return false;
  const d = new Date(now), y = d.getFullYear();
  const years = (title.match(/\b20\d\d\b/g) || []).map(Number);
  return years.length > 0 && Math.max(...years) < (d.getMonth() >= 2 ? y : y - 1);
};
const PAPER_HOST = /(?:^|\.)(?:arxiv\.org|openreview\.net|acm\.org|ieee\.org|springer\.com|doi\.org|semanticscholar\.org|researchgate\.net|aclanthology\.org)$|^(?:papers|proceedings)\.|\.edu$|\.ac\.[a-z]{2}$/;
// Snippet as 3-word runs (leading date dropped; the last, cut-off word too); overlap = shared share of the smaller set
const snipWords = (t) => {
  const w = cleanSnippet(t).text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 2).slice(0, 30);
  w.pop();
  const out = new Set();
  for (let i = 0; i + 2 < w.length; i++) out.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
  return out;
};
const overlap = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const x of a) if (b.has(x)) n++; return n / Math.min(a.size, b.size); };
// People's own thread titles ("best keyboard 2023?") aren't SEO lists
const FORUM_SITE = new Set(["reddit.com", "quora.com", "stackexchange.com", "stackoverflow.com", "youtube.com", "news.ycombinator.com", "ycombinator.com"]);
// items: [{url, title, snippet}] in page order -> {seen: [site], hit: {site: [reason]}, urls: {url: [reason]}}
export const seoSigns = (items, psl, now = Date.now()) => {
  const seen = new Set(), hit = {}, urls = {}, firstTitle = new Map();
  let url = "";
  const add = (d, why) => { (hit[d] ||= []).includes(why) || hit[d].push(why); (urls[url] ||= []).push(why); };
  for (const it of items) {
    let h = "";
    try { h = new URL(it.url).hostname.toLowerCase(); } catch { continue; }
    const d = regDomain(h, psl), title = String(it.title || "");
    url = it.url;
    seen.add(d);
    if (it.mass) add(d, "mass");
    if (!FORUM_SITE.has(d) && staleBest(title, now)) add(d, "stale");
    // Same long title and mostly the same snippet as a result already shown from another site: a copy (the first
    // is taken as the original). Paper hosts are left out: the same paper is often on several of them, all genuine.
    const k = titleKey(title), w = snipWords(it.snippet);
    if (k.split(" ").length >= 5 && !PAPER_HOST.test(h)) {
      const o = firstTitle.get(k);
      if (!o) firstTitle.set(k, { d, w });
      else if (o.d !== d && overlap(o.w, w) >= 0.4) add(d, "copy");
    }
  }
  return { seen: [...seen], hit, urls };
};
// A site is lowered once its sign rate is above one half with 95% posterior probability (uniform Beta prior, v156:
// replaces a fixed 5-search minimum). P(rate > 1/2 | h of n) = P(Binomial(n+1, 1/2) <= h): 4 of 4 is enough, 3 of 5 isn't.
export const seoSure = (n, h) => { if (!(n > 0) || h < 0) return 0; let c = 1, sum = 0; for (let k = 0; k <= Math.min(h, n + 1); k++) { sum += c; c = (c * (n + 1 - k)) / (k + 1); } return sum / 2 ** (n + 1); };
export const seoVerdict = (t) => !!t && seoSure(t.seen, t.hits) >= 0.95;
// Same rule for weighted (non-whole) counts: P(rate > 1/2) under Beta(h+1, n-h+1), by midpoint sums in log space
export const betaGrid = (a, b, K = 4000) => { const l = Array.from({ length: K }, (_, i) => { const x = (i + 0.5) / K; return (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x); }), m = Math.max(...l), e = l.map((v) => Math.exp(v - m)), t = e.reduce((p, v) => p + v, 0); return e.map((v) => v / t); }; // Beta(a, b) as K midpoint weights summing to 1
export const betaAbove = (n, h) => { if (!(n > 0)) return 0; const w = betaGrid(h + 1, n - h + 1); return w.slice(w.length / 2).reduce((p, v) => p + v, 0); };
export const betaGreater = (a1, b1, a0, b0) => { const p1 = betaGrid(a1, b1, 2000), p0 = betaGrid(a0, b0, 2000); let c0 = 0, r = 0; for (let i = 0; i < p1.length; i++) { r += p1[i] * (c0 + p0[i] / 2); c0 += p0[i]; } return r; }; // P(X1 > X0)
export const betaDraw = (a, b, rnd = Math.random) => { const u = Array.from({ length: a + b - 1 }, rnd).sort((x, y) => x - y); return u[a - 1]; }; // a-th of a+b-1 uniforms ~ Beta(a, b)
// One median and one percentile for the page and the server (non-numbers dropped; empty = null)
export const median = (a) => { const v = (a || []).filter((x) => typeof x === "number" && isFinite(x)).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
export const quantile = (a, p) => { if (!Array.isArray(a) || !a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };

// ===== Paywall tag =====
// Sites where most articles need a subscription (hard or tight metered paywalls). Hand-kept, well-known names only;
// a "Paywall" word on the source line, nothing hidden or moved.
export const PAYWALL_SITES = new Set(["nytimes.com", "wsj.com", "ft.com", "economist.com", "bloomberg.com", "washingtonpost.com", "theatlantic.com", "newyorker.com", "wired.com", "thetimes.co.uk", "thetimes.com", "telegraph.co.uk", "barrons.com", "hbr.org", "theinformation.com", "latimes.com", "bostonglobe.com", "businessinsider.com", "foreignaffairs.com", "foreignpolicy.com", "nymag.com", "vanityfair.com", "technologyreview.com", "scientificamerican.com", "newscientist.com", "chicagotribune.com", "sfchronicle.com", "seekingalpha.com", "theathletic.com", "thestar.com", "theglobeandmail.com", "afr.com", "spectator.co.uk", "marketwatch.com", "lemonde.fr", "spiegel.de", "nzz.ch", "haaretz.com"]);
// The Athletic lives under nytimes.com/athletic/ but nytimes.com itself is listed anyway
export const paywalled = (host, psl) => PAYWALL_SITES.has(regDomain(String(host || "").toLowerCase(), psl));

// ===== Snippet cleanup =====
const MON = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?";
const DATE_ALT = String.raw`${MON} \d{1,2},? \d{4}|\d{1,2} ${MON},? \d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{2,4}|\d+ (?:sec|second|min|minute|hour|hr|day|week|month|year)s? ago|yesterday|today`;
const DATE_RE = new RegExp(String.raw`^\s*(${DATE_ALT})\s*(?:\.\.\.|…|—|–|-|·|:)\s*`, "i");
// A page's own stamp in the middle of a description: a date set off by "·" "|" or an ellipsis on both sides, or by
// any separator at the very end ("text · Dec 22, 2026"). A date inside a sentence ("on May 3, 1999 he") has no such
// separators and stays. Returns {date, text} (text with the stamp cut out); last = this piece ends the description
const MID_RE = new RegExp(String.raw`(?:^|\s)(?:[·|]|\.\.\.|…)\s*(${DATE_ALT})\s*(?:[·|]|\.\.\.|…)(?=\s|$)`, "i");
const END_RE = new RegExp(String.raw`(?:^|\s)(?:[·|—–-]|\.\.\.|…)\s*(${DATE_ALT})\s*\.?\s*$`, "i");
export const cutStamp = (s, last = true) => {
  const t = String(s || "");
  const m = MID_RE.exec(t) || (last ? END_RE.exec(t) : null);
  if (!m || m.index + m[0].length === 0) return { date: "", text: t };
  const a = t.slice(0, m.index).replace(/\s+$/, ""), b = t.slice(m.index + m[0].length).replace(/^\s+/, "");
  if (a.length + b.length < 8) return { date: "", text: t };
  return { date: m[1], text: a && b ? `${a} … ${b}` : a || b };
};
// Returns {date, text}: leading date moved out, junk ellipses removed, whitespace tidied. A lone word and a ";" at the
// very start ("Comments; text") is a label of the page, not text; a date elsewhere in the description moves out too
export const cleanSnippet = (s) => {
  let t = String(s || "").replace(/\s+/g, " ").trim();
  let date = "";
  t = t.replace(/^\p{L}{3,14};\s+(?=\S)/u, "");
  const m = DATE_RE.exec(t);
  if (m && t.length > m[0].length + 8) { date = m[1]; t = t.slice(m[0].length); }
  else { const c = cutStamp(t); if (c.date) { date = c.date; t = c.text; } }
  t = t.replace(/^(?:\.\.\.|…)\s*/, "").replace(/\s*(?:\.\.\.|…)\s*(?:\.\.\.|…)+/g, " … ").replace(/\s+(?:\.\.\.|…)$/, "…").replace(/\.\.\./g, "…").trim();
  return { date, text: t };
};
// Stray spaces the engines leave where they bolded the search words: "slang ?" "( crazy )" " shit " "Schrödinger 's".
// Spaces go before , . ; : ! ? ) ] % and 's / n't, after ( [, and inside a quote pair ("…" “…” ‘…’). Straight
// double quotes are fixed only when they pair up (even count), so a stray inch mark is never touched.
// One clean-up for every title and description, so no result looks broken next to the others: entities the engine
// left encoded (&amp;), stray spaces around punctuation (below), runs of the same mark ("!!!!", ">>>>>>", five of
// the same emoji) shortened to one, "..." as one ellipsis. Works on one text piece at a time (a description keeps its
// bold words), so it never trims ends; tidyTitle also drops separators left dangling at a title's ends.
// Spaces that engines break into one token ("r/ ProtonMail", "proton. me", "@ discord", "github.com/ owner"), joined
// back whenever the joined form appears in the page's own address or elsewhere in its result: the address is the
// ground truth, so this never glues two real words together (no word lists, any site, any joiner). v125.
export const joinBroken = (t, ctx) => {
  const c = String(ctx || "").toLowerCase();
  if (!t || !c) return t;
  let dec = c; try { dec = decodeURIComponent(c); } catch {}
  const has = (x) => x.length >= 3 && (c.includes(x) || dec.includes(x));
  return String(t).replace(/([\p{L}\p{N}_][\p{L}\p{N}_.\/@#:-]*[\/.@#:-]|[\/@#])\s+(?=[\p{L}\p{N}_])|(?<=[\p{L}\p{N}_])\s+(?=[\/.@#][\p{L}\p{N}_])/gu, (m, left, off, all) => {
    const l = left || all.slice(0, off).match(/[\p{L}\p{N}_.\/@#:-]*$/u)[0];
    const r = all.slice(off + m.length).match(/^[\p{L}\p{N}_.\/@#:-]*/u)[0];
    const j = (l + r).toLowerCase().replace(/[.:]+$/, "");
    return has(j) || has(j.replace(/^[@#]+/, "")) ? left || "" : m;
  });
};
export const tidyText = (s0, ctx) => {
  let t = String(s0 || "")
    .replace(/&(?:amp|#38);/g, "&").replace(/&(?:quot|#34);/g, '"').replace(/&(?:#39|apos);/g, "'").replace(/&(?:nbsp|#160);/g, " ").replace(/&(?:lt|#60);/g, "<").replace(/&(?:gt|#62);/g, ">")
    .replace(/([!?.,:;~*=_>#<-])\1{3,}/g, (m, c) => (c === "." ? "…" : c === "!" || c === "?" ? c : ""))
    .replace(/(\p{Extended_Pictographic}\uFE0F?)(?:\s*\1){2,}/gu, "$1")
    .replace(/\.\.\./g, "…")
    .replace(/[ \t]{2,}/g, " ");
  if (ctx) t = joinBroken(t, ctx);
  if (!/\s[,.;:!?)\]%’”]|[(\[“‘]\s|\s'(?:s|t|re|ve|ll|d|m)\b|\sn't\b|"/.test(t)) return t;
  t = t.replace(/(\S)\s+([,;:!?)\]%]+)(?=\s|$|["”’])/g, (m, a, b) => (/\d/.test(a) && b[0] === ":" ? m : `${a}${b}`))
    .replace(/(\S)\s+(\.)(?=\s|$|["”’])/g, "$1$2")
    .replace(/([(\[])\s+(?=\S)/g, "$1")
    .replace(/(\w)\s+('(?:s|t|re|ve|ll|d|m)|n't)\b/g, "$1$2")
    .replace(/“\s+/g, "“").replace(/\s+”/g, "”").replace(/‘\s+(?=[^’]*’)/g, "‘").replace(/(‘[^’]*?)\s+’/g, "$1’");
  // Straight quotes pair up left to right; an inch mark (2" pipe) is skipped. A quote with no space on either side
  // (a"b) is left alone. An odd last one (cut-off snippet) counts as opening.
  let open = true;
  t = t.replace(/(\s*)"(\s*)/g, (m, a, b, i, all) => {
    if (/\d$/.test(all.slice(0, i)) && !a) return m; // 2" = inches
    if (!a && !b && i > 0 && i + 1 < all.length) { open = !open; return m; }
    const r = open ? `${a}"` : `"${b}`;
    open = !open;
    return r;
  });
  return t;
};
// Label for a published date found in a snippet or given by the engine ("3 hours ago", "Nov 20, 2026", "2026-11-20"),
// in the one row wording (ageShort); text that is no date stays as written
export const dateLabel = (raw, now = Date.now()) => ageShort(pubStamp(raw, now), now) || String(raw || "").trim();
// ===== Round 3 source lines (task 44) =====
// Counts: under 1,000 as is; to 9,999 one decimal without ".0"; from 10,000 whole thousands; then millions
export const shortCount = (n) => {
  n = Math.round(+n) || 0;
  if (n < 1000) return String(n);
  if (n < 10000) return `${Math.round(n / 100) / 10}k`;
  if (Math.round(n / 1000) < 1000) return `${Math.round(n / 1000)}k`;
  return `${Math.round(n / 100000) / 10}M`;
};
// The counters a Reddit / Hacker News description starts with ("r/x · 12 votes · 84 comments · text",
// "5 points • 3 comments • by a"): the comment count and how many characters to cut. forum = the result shows its
// community; without it only the "points then comments" form counts (an article may start "3 comments")
export const commentCut = (text, forum = true) => {
  const m = /^\s*(?:r\/[\w-]+\s*[·•|]\s*)?(\d[\d,.]*[kKmM]?\s+(?:points?|votes?|upvotes?)\s*[·•|,-]\s*)?(\d[\d,]*(?:\.\d+)?[kKmM]?)\+?\s+(?:comments?|replies|reply)\b[\s.·•:|-]*/i.exec(String(text || ""));
  if (!m || (!forum && !m[1])) return null;
  const x = m[2].replace(/,/g, ""), n = Math.round(parseFloat(x) * (/k$/i.test(x) ? 1e3 : /m$/i.test(x) ? 1e6 : 1));
  return { n, len: m[0].length };
};
// task 167: a count set off by separators anywhere else in a forum result's text ("Text ... · 84 comments",
// "84 comments · 3 yr ago" at the end): the count, where it starts and how many characters to cut (one separator
// with it). Running text ("We found 5 comments") is not a count. -> null
export const commentAny = (text) => {
  const s = String(text || "");
  const m = /(^|\s*[·•|]\s*)(\d[\d,]*(?:\.\d+)?[kKmM]?)\+?\s+(?:comments?|replies|reply|answers?)(?=\s*(?:[·•|]|$))/i.exec(s);
  if (!m) return null;
  const x = m[2].replace(/,/g, ""), n = Math.round(parseFloat(x) * (/k$/i.test(x) ? 1e3 : /m$/i.test(x) ? 1e6 : 1));
  return Number.isFinite(n) ? { n, at: m.index, len: m[0].length } : null;
};
// task 167 (Alex 2026-12-22): the source line ends "· 84 replies", one word for every forum
export const commentLabel = (n) => `${shortCount(n)} repl${+n === 1 ? "y" : "ies"}`;
// A paper's year and citations ("2019 · 1.2k cit."), either left off when unknown
export const sciBits = (s) => (s ? [s.y ? String(s.y) : "", s.c != null ? `${shortCount(s.c)} cit.` : ""].filter(Boolean).join(" · ") : "");
// ===== Dates in words: one section for every card and row (audit U6) =====
// Calendar days from t to now on this device's clock (1 = yesterday, -1 = tomorrow)
export const dayDiff = (t, now = Date.now()) => {
  const day = (x) => { const y = new Date(x); return Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()); };
  return Math.round((day(now) - day(t)) / 864e5);
};
// For dates that are the answer (releases, end of support) or still ahead: "yesterday", "3 days ago" within about a
// week, otherwise the exact date. Published dates on rows and cards use ageShort. now injectable for tests
export const relDate = (d, now = Date.now()) => {
  const t = d instanceof Date ? d.getTime() : typeof d === "number" ? d : Date.parse(d);
  if (!Number.isFinite(t)) return "";
  const days = dayDiff(t, now);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days > 1 && days <= 6) return `${days} days ago`;
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};
// When something was published, as ms (0 = not a date). A source that gives only the day gets noon UTC of that day:
// agePart reads a stamp at exactly noon or midnight UTC as "day only", so no hour is ever invented
const AGO_MS = { s: 1e3, mi: 6e4, h: 36e5, d: 864e5, w: 6048e5, mo: 2629800e3, y: 31557600e3 };
const dayOnly = (t) => t % 432e5 === 0;
const localDay = (t) => { const d = new Date(t); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12).getTime(); };
const dayStamp = (d) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12);
export const pubStamp = (raw, now = Date.now()) => {
  const s = String(raw || "").replace(/·/g, " ").trim();
  const m = /(\d+)\s*(s|mi|h|d|w|mo|y)(?:ec(?:ond)?|n(?:ute)?|(?:ou)?r|ay|(?:ee)?k|nth|(?:ea)?r)?s?\.?\s+ago\b/i.exec(s);
  if (m) return now - Number(m[1]) * AGO_MS[m[2].toLowerCase()];
  if (/^today$/i.test(s)) return dayStamp(new Date(now));
  if (/^yesterday$/i.test(s)) { const y = new Date(now); y.setDate(y.getDate() - 1); return dayStamp(y); }
  const iso = /^(\d{4}-\d{2}-\d{2})(?:[T ]00:00(?::00(?:\.0+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i.exec(s);
  const t = Date.parse(iso ? `${iso[1]}T12:00:00Z` : s);
  return !Number.isFinite(t) ? 0 : iso || /\d:\d/.test(s) ? t : dayStamp(new Date(t));
};
// Time since t as [count, unit]: min, hr, day, wk, mo, yr ([0, "day"] = today, day-only stamps); null when unknown or
// ahead of now (up to an hour ahead is a clock that is off: 1 min)
const agePart = (t, now) => {
  if (!t) return null;
  let ms = now - t;
  if (dayOnly(t)) {
    const n = dayDiff(localDay(t), now);
    if (n < 1) return n ? null : [0, "day"];
    ms = n * 864e5;
  }
  if (!(ms > -36e5)) return null;
  const n = (unit) => Math.max(1, Math.floor(ms / unit));
  if (ms < 36e5) return [n(6e4), "min"];
  if (ms < 864e5) return [n(36e5), "hr"];
  if (ms < 7 * 864e5) return [n(864e5), "day"];
  if (ms < 30 * 864e5) return [n(6048e5), "wk"];
  if (ms < 365 * 864e5) return [Math.min(11, n(AGO_MS.mo)), "mo"];
  return [n(AGO_MS.y), "yr"];
};
const AGE_WORD = { min: "minute", hr: "hour", day: "day", wk: "week", mo: "month", yr: "year" };
// The one wording of a published date on every row and card, any tab: "5 hr", "3 days", "3 wk", "8 mo", "2 yr"; "today"
// when only the day is known; a date still ahead stays the exact date. Long ("2 years ago") is for sentences
export const ageShort = (t, now = Date.now()) => { const p = agePart(t, now); return !p ? (t ? relDate(dayOnly(t) ? localDay(t) : t, now) : "") : p[0] ? `${p[0]} ${p[1]}${p[1] === "day" && p[0] !== 1 ? "s" : ""}` : "today"; };
export const ageLong = (t, now = Date.now()) => { const p = agePart(t, now); return !p ? "" : p[0] ? `${p[0]} ${AGE_WORD[p[1]]}${p[0] === 1 ? "" : "s"} ago` : "today"; };

// ===== Patterns ("paste anything") =====
// CMU course numbers: "15-213" always looks like a course; bare "15213" only when that course exists
export const cmuCourse = (q, courses) => {
  const s = String(q).trim();
  let m = /^(\d{2})-?(\d{3})\b(.*)$/.exec(s);
  if (!m) return null;
  const id = `${m[1]}-${m[2]}`, dashed = /^\d{2}-\d{3}/.test(s);
  if (!dashed && !(courses && courses.has(id))) return null;
  const rest = m[3].trim().toLowerCase();
  // Course-level only: nothing after, or a word about the course itself. A topic ("malloc lab") -> no card
  const level = !rest || /^(?:cmu\s*)?(?:course|class|workload|hours?|units?|fces?|reviews?|ratings?|professors?|profs?|instructors?|teachers?|syllabus|prereqs?|prerequisites?|difficulty|hard|easy|worth it)\s*\??$/.test(rest);
  return { id, level, prof: /prof|instructor|teacher/.test(rest) };
};

// ===== News / Science / Forums tabs: each favours its own kind (user, 2026-11-23), from 64 recorded tab searches =====
// Nothing is hidden for being off-kind: it moves to the end of the batch it came in (before paint). Recorded cases:
// Science "best mechanical keyboard" -> 10 shopping posts (computerstationnation.com) ahead of the papers; News
// "something" -> crossword-clue answer pages and X posts; News "best mechanical keyboard" -> 6 rtings.com pages.
export const SCHOLAR = /(?:^|\.)(?:doi\.org|ncbi\.nlm\.nih\.gov|nih\.gov|europepmc\.org|jstor\.org|springer\.com|springeropen\.com|tandfonline\.com|taylorfrancis\.com|oup\.com|cambridge\.org|semanticscholar\.org|ieee\.org|acm\.org|arxiv\.org|sciencedirect\.com|elsevier\.com|wiley\.com|nature\.com|science\.org|plos\.org|frontiersin\.org|mdpi\.com|biorxiv\.org|medrxiv\.org|ssrn\.com|researchgate\.net|degruyter\.com|degruyterbrill\.com|brill\.com|sagepub\.com|bmj\.com|thelancet\.com|nejm\.org|jamanetwork\.com|oed\.com|oxford[a-z]*\.com|britannica\.com|bsigroup\.com|openalex\.org|researchhub\.com|hal\.science|osf\.io|zenodo\.org|theconversation\.com|palgraveconnect\.com|jhu\.edu|annualreviews\.org|apa\.org|pnas\.org|cell\.com|acs\.org|rsc\.org|aps\.org|iop\.org|aip\.org|royalsocietypublishing\.org|biomedcentral\.com|hindawi\.com|karger\.com|thieme-connect\.com|mit\.edu|nii\.ac\.jp|cnrs\.fr|scielo\.[a-z.]+|core\.ac\.uk|dramaonlinelibrary\.com|[a-z0-9-]+\.edu|[a-z0-9-]+\.ac\.[a-z]{2})$/i;
const SHOP = /(?:^|\.)(?:amazon\.[a-z.]+|ebay\.[a-z.]+|walmart\.com|bestbuy\.com|aliexpress\.com|etsy\.com|newegg\.com|target\.com|temu\.com)$/i;
const COMMERCE = /^(?:the )?(?:\d+ )?(?:best|top \d+|cheapest)\b|\b(?:buying guide|deals?|coupons?|price comparison|reviews? \d{4}|for sale|shop now|buy now)\b/i;
const PUZZLE = /\b(?:crossword clue|clue answers?|wordle|quordle|connections (?:hints?|answers?)|strands (?:hints?|answers?)|krillion answers)\b/i;
const SOCIAL = /(?:^|\.)(?:x\.com|twitter\.com|facebook\.com|instagram\.com|tiktok\.com|threads\.net|bsky\.app)$/i;
// tab: "news" | "science" | "forums" | ""; seen: Map host -> count so far in this search (updated here)
export const tabLow = (tab, host, title, seen) => {
  const h = String(host || "").toLowerCase().replace(/^www\./, "");
  const n = (seen.get(h) || 0) + 1;
  seen.set(h, n);
  // Science: only what is clearly shopping or buying advice from a non-scholarly site moves down (libraries,
  // repositories and small journals the list doesn't know stay where the engines put them)
  if (tab === "science") return !SCHOLAR.test(h) && (SHOP.test(h) || COMMERCE.test(String(title || "")));
  if (tab === "news") return PUZZLE.test(String(title || "")) || SOCIAL.test(h) || n > 2;
  return false;
};

// Host lists match the site and its subdomains (server/18: SCHOLAR for the science line)
export const kindHost = (re, h) => re.test(h);

// ===== Relevance (one rule for every topic; no lists, nothing to train or maintain) =====
// A result has to show it's about the search: it contains one of the search's words (title, address or
// description), or 2+ engines returned it (they agree), or the search is an identifier (15213, an ISBN, a tracking
// number: every word has a digit) and the result is in the engines' top 3 (they look identifiers up directly).
const REL_STOP = new Set("the and for with from what whats how who whos why when where which this that these those are was were you your can does did will about into than then there many much".split(" "));
// ===== Dictionary pages: dropped unless the search asks about the word =====
// v216 (NEXT task 17; SPEC.md Dictionary-like things, Alex: "i thought dictionary shouldnt show up ever unless i do [a
// definition] search"): dictionary, thesaurus, spelling, pronunciation and acronym pages are DROPPED (not folded:
// this beats "fold, never hide") from every tab, box, card, the top box's inputs and the folded row, unless the search
// asks about a word. One rule for the server (copied into index.js by build.py: server/11 drops them right after the
// engines answer, so no tab, box or AI input sees them) and the page (page/01 junk, page/04 related, page/05 PAA).
export const DICT_SITE = /(^|\.)(merriam-webster\.com|thefreedictionary\.com|dictionary\.cambridge\.org|dictionary\.com|collinsdictionary\.com|oxfordlearnersdictionaries\.com|vocabulary\.com|wordreference\.com|yourdictionary\.com|wiktionary\.org|urbandictionary\.com|thesaurus\.com|grammartribe\.com|grammarist\.com|grammarly\.com|writingexplained\.org|wordhippo\.com|ludwig\.guru|dictionary\.law\.com|macmillandictionary\.com|englishclub\.com|grammar-monster\.com|grammarbook\.com|differencebetween\.net|thecontentauthority\.com|onelook\.com|lexico\.com|definitions\.net|howtopronounce\.com|youglish\.com|sentencedict\.com|dictionary\.reverso\.net|powerthesaurus\.org|thesaurus\.plus|etymonline\.com|abbreviations\.com|acronymfinder\.com|allacronyms\.com|rhymezone\.com|forvo\.com|learnersdictionary\.com|ahdictionary\.com|dictionary\.apa\.org|spellcheck\.net|wordsmyth\.net|wordnik\.com|lexilogos\.com)$/i;
// Titles that are a dictionary entry whatever the site ("Useing or Using - Which Spelling Is Correct?", "Under meaning in
// Hindi"). Narrow on purpose (a drop can't be undone by a tap): not bare "definition", "spelling" or "meaning of" (High
// Definition TV, Spelling Bee, Definition of Done, a song's meaning are not dictionary pages)
export const DICT_TITLE = /\b(?:which spelling|correct spelling|definition (?:&|and) meaning|definition of \w+ by|meaning in (?:hindi|urdu|tamil|telugu|bengali|marathi|gujarati|kannada|malayalam|punjabi|nepali|english)|synonyms? (?:of|for)|antonyms? (?:of|for)|how to pronounce|pronunciation of|in a sentence|use .{1,20} in a sentence)\b/i;
// Does the search ask about a word (or an equivalent: define x, x meaning, what does x mean, x synonym, how to say x)?
// Not bare "word" (Microsoft Word), "mean" (Mean Girls) or "spells" (game spells). "def" at either end counts (task 49:
// "ephemeral def" missed it, so the server dropped the dictionary pages and the word card the search asked for)
const DICT_ASK = /(?:^|\s)def\s|\sdef\s*$|\b(?:define|defined|definitions?|meanings?|means|synonyms?|antonyms?|thesaurus|pronounc\w*|pronunc\w*|spell|spelling|spelled|spelt|dictionary|etymology|slang|acronym|abbreviation|stands? for|rhymes? with|plural of|past tense|translat\w*|how (?:do you|to) say|word for|another word|in a sentence|origin of the word)\b|\bwhat (?:does|do|did|is) .*\bmean\b|\bmean(?:s|ing)? in \w+/i;
export const dictAsk = (q) => DICT_ASK.test(String(q || ""));
// a result (address, title) that is dictionary-like on a search that doesn't ask about the word
export const dictOff = (q, url, title) => {
  if (dictAsk(q)) return false;
  let h = "";
  try { h = new URL(url).hostname.replace(/^www\./, ""); } catch {}
  return DICT_SITE.test(h) || /^(?:www\.)?britannica\.com\/dictionary\//i.test(String(url || "").replace(/^https?:\/\//, "")) || DICT_TITLE.test(String(title || ""));
};
// "15-213", "10.1038" are one token (digit groups joined; a dotted number stays dotted); words match by shared start (love / loves / lover)
// Task 171 (RESEARCH.md exam rows 'code symbols', 'exact words'): code-like words stay whole: F#, C#, C++, .NET, and a
// part number or model joined by a hyphen (AR05CA-LF, WH-1000XM5: kept whole AND as its parts, so a page naming only
// "AR05CA" or "1000XM5" still shares it), and a version or section number (15.5, 3.11: one token, as before, now
// counted). A hyphenated phrase with no digit ("-webkit-overflow-scrolling") is its words.
const REL_TOK = /(?<![\p{L}\p{N}.])\.net(?![\p{L}\p{N}])|[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)+|(?<![\p{L}\p{N}])[a-z](?:#|\+\+)(?![\p{L}\p{N}#+])|\d+(?:\.\d+)+(?![\p{L}\p{N}])|[\p{L}\p{N}]+/gu;
const relToks = (t) => {
  const out = [];
  for (const [w] of String(t || "").toLowerCase().replace(/(\d)[-\/](?=\d)/g, "$1").matchAll(REL_TOK)) {
    if (!w.includes("-")) { out.push(w); continue; }
    if (/\d/.test(w) && /\p{L}/u.test(w)) out.push(w);
    out.push(...w.split("-"));
  }
  return out;
};
// Task 171 (exam rows 'left out words'): "-word" and -"a phrase" (the start or a space before the hyphen, a letter
// after it, a plain word: "-webkit-overflow-scrolling" and "--onto" are code, not a minus) leave the search's words
// and every result naming one leaves (server/11 minusDrop). A search that is nothing but minus words has none.
const MINUS_RE = /(^|\s)-(?:"([^"]+)"|(\p{L}[\p{L}\p{N}]*))(?=\s|$)/gu;
export const minusOf = (q) => {
  const s = String(q || ""), terms = [...s.matchAll(MINUS_RE)].map((m) => relToks(m[2] || m[3])).filter((t) => t.length);
  return terms.length && relToks(s.replace(MINUS_RE, " ")).length ? terms : [];
};
export const qPlus = (q) => (minusOf(q).length ? String(q).replace(MINUS_RE, "$1") : String(q || ""));
// a text naming an excluded word (or its plural: -car drops "cars") or the excluded phrase, word for word
export const minusHit = (terms, text) => {
  if (!terms || !terms.length) return false;
  const toks = relToks(text), at = (i, w) => toks[i] === w || toks[i] === `${w}s` || toks[i] === `${w}es`;
  return terms.some((t) => toks.some((_, i) => t.every((w, j) => at(i + j, w))));
};
// Task 226 (task 159's exam, fixes 1 and 2; RESEARCH.md row 1): what the search insists on, checked by plain code on
// each result's address, title and snippet, never by a model (models can't be trusted with exactness). A quoted
// phrase (not an excluded -"x"), site:, and a part or model code (letters and digits, 5+ characters: "LM317T",
// "AR05CA-LF"; a pure number of 5+ digits only when the search has 2 or fewer other words). Spaces, dashes and dots
// never count ("ar05ca lf" holds AR05CA-LF); a code's trailing 1-2 letter suffix may be missing (LM317T -> LM317).
// A code is required only when 3+ of the first 10 results hold it (without that, tyre-size and zip-code pages that
// were right folded: 19-28 of them). A phrase or site that no result holds requires nothing: SPEC 3, when nothing
// fits exactly the closest just show. Measured on task 159's 122 exam searches: 9 of 82 wrong results fold, 0 of
// 1,107 right ones (the quoted and site: rows there had no result holding them, so they stay as they are).
// exactMiss -> per result "" (it holds everything) or what it lacks, as the folded row says it ('without "x"').
const exN = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
export const exactOf = (q) => {
  const s = String(q || ""), out = [];
  const site = /(?:^|\s)site:(\S+)/i.exec(s);
  const d = site ? site[1].toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "").replace(/^\*\./, "") : "";
  if (d) out.push({ k: "s", d, lab: `not on ${d}` });
  const rest = s.replace(/(?:^|\s)site:\S+/gi, " ").replace(MINUS_RE, " ");
  for (const m of rest.matchAll(/"([^"]+)"/g)) { const n = exN(m[1]); if (n) out.push({ k: "p", v: [n], lab: `without "${m[1].trim()}"` }); }
  const toks = rest.replace(/"/g, " ").match(/[A-Za-z0-9][A-Za-z0-9.\-]*[A-Za-z0-9]/g) || [];
  const codes = [];
  for (const x of toks) {
    const n = exN(x);
    if (!((/\d/.test(x) && /[a-z]/i.test(x) && n.length >= 5) || (/^\d{5,}$/.test(x)))) continue;
    const v = [n], m = /^(.*\d)[a-z]{1,2}$/.exec(n);
    if (m && m[1].length >= 5) v.push(m[1]);
    codes.push({ k: "c", v, lab: `without ${x}` });
  }
  const other = (rest.match(/[\p{L}\p{N}_]+/gu) || []).length - codes.length;
  return out.concat(codes.filter((c) => /[a-z]/.test(c.v[0]) || other <= 2));
};
export const exactMiss = (q, items) => {
  const xs = Array.isArray(items) ? items : [], need = exactOf(q), no = xs.map(() => "");
  if (!need.length || !xs.length) return no;
  const txt = xs.map((r) => exN(`${(r && r.url) || ""} ${(r && r.title) || ""} ${(r && r.snippet) || ""}`));
  const has = (c, i) => (c.k === "s" ? !!xs[i] && onSiteOf(xs[i].url, c.d) : c.v.some((y) => txt[i].includes(y)));
  for (const c of need.filter((c) => c.k !== "c")) {
    const by = xs.map((_, i) => has(c, i));
    if (by.some(Boolean)) by.forEach((h, i) => { if (!h && !no[i]) no[i] = c.lab; });
  }
  // codes: one held by 3+ of the first 10 is required; a result holding any such code stays
  const sup = need.filter((c) => c.k === "c" && xs.slice(0, 10).filter((_, i) => has(c, i)).length >= 3);
  if (sup.length) xs.forEach((_, i) => { if (!no[i] && !sup.some((c) => has(c, i))) no[i] = sup[0].lab; });
  return no;
};
const onSiteOf = (url, d) => { try { const h = new URL(url).hostname.toLowerCase().replace(/^www\./, ""); return h === d || h.endsWith(`.${d}`); } catch { return false; } };
// v256 (task 58 ⚑ "why is it called <product>": two music videos named "Why" and a PAA about another word ranked among
// the answers): a question's frame ("why is it called", "how does", "what is") says what is asked, not what about.
// For a search that starts with a question word those words (and "called", "named", "known") are not search words:
// the search is judged by its content words alone, so a result or question that shares only the frame leaves.
const Q_HEAD = /^(?:why|how|what|whats|who|whos|where|when|which)$/;
const Q_FRAME = new Set("why how what whats who whos where when which is are was were do does did it its they them this that the a an s called named known".split(" "));
// (a search that is all frame, "why is it called", keeps its words: there is nothing else to judge by)
const qToks = (q) => { const t = relToks(qPlus(q)); if (t.length < 2 || !Q_HEAD.test(t[0])) return t; const c = t.filter((w) => !Q_FRAME.has(w)); return c.length ? c : t; };
// A model name split by a space ("dbr 12", "rtx 4090", "galaxy s 24") also counts written together ("dbr12")
export const relWords = (q) => {
  const t = qToks(q), joined = [];
  for (let i = 0; i + 1 < t.length; i++) if (/^\p{L}+$/u.test(t[i]) && /^\d+$/.test(t[i + 1]) && t[i].length <= 6) joined.push(t[i] + t[i + 1]);
  return [...new Set([...t.filter((w) => (/[#+.]/.test(w) || (/\p{L}/u.test(w) ? w.length >= 3 && !REL_STOP.has(w) : w.length >= 4))), ...joined])];
};
export const relIdent = (q) => { const t = relToks(qPlus(q)); return t.length > 0 && t.every((w) => /\d/.test(w)); };
const relHit = (w, t) => t === w || (w.length >= 4 && t.length >= 4 && (t.startsWith(w) || w.startsWith(t)));
export const matchShare = (words, text) => {
  if (!words.length) return 1;
  const toks = [...new Set(relToks(text))];
  return words.filter((w) => toks.some((t) => relHit(w, t))).length / words.length;
};
// task 58: a result that shares only the question's frame with a question search ("<artist> - Why (Official Music
// Video)" on "why is it called <product>"): none of the search's content words, but a frame word. Leaves every tab.
export const qOnly = (q, text) => {
  const t = relToks(qPlus(q));
  if (t.length < 2 || !Q_HEAD.test(t[0]) || t.every((w) => Q_FRAME.has(w))) return false;
  const words = relWords(q);
  if (!words.length || matchShare(words, text) > 0) return false;
  const frame = new Set(t.filter((w) => Q_FRAME.has(w) && w.length >= 3));
  return relToks(text).some((w) => frame.has(w));
};
// v229 (SPEC.md): does the search name a card's subject? Most of the search's words are in the card ("yamaha dbr10
// specs"), or all of the name's words are in the search ("how did <name> die"), or each holds at least half of the
// other ("dbr10 review" / "Yamaha DBR10"). A word or two in common is not naming it ("wearing sports goggles uncomfy"
// vs a paper on eye pressure under swimming goggles).
export const namesIt = (q, name, more = "") => {
  const qw = relWords(q), nw = relWords(name || "");
  if (!qw.length) return true;
  const sq = matchShare(qw, `${name || ""} ${more}`), sn = nw.length ? matchShare(nw, q) : 0;
  return sq > 0.5 || sn === 1 || (sq >= 0.5 && sn >= 0.5);
};
// A search made mostly of common words (a quote, "who are you who do you work for") can't be judged by its words: no check
export const relJudgeable = (q) => { const t = qToks(q); return t.length > 0 && relWords(q).length * 2 >= t.length; };
// Core words: the search's words that 40%+ of the first results share (at least 3 of them). Empty = no core (every
// result is judged as before). Words found in nearly every result but too common to say anything still qualify:
// they are then simply shared by the related results too.
export const relCore = (words, texts) => {
  const n = (texts || []).length;
  if (n < 5 || !words.length) return [];
  const toks = texts.map((x) => [...new Set(relToks(x))]);
  const need = Math.max(3, Math.ceil(n * 0.4));
  return words.filter((w) => toks.filter((ts) => ts.some((t) => relHit(w, t))).length >= need);
};
export const related = (words, ident, text, engines, pos) => matchShare(words, text) > 0 || engines >= 2 || (ident && pos < 3);
// v237 ⚑ (Images: "tighten up the image search ... but i dont want to be in a situation where i cant find the thing
// im actually looking for"): a picture or video whose words say little: a short or no title with none of the search's
// words (a person's name, "IMG_6022"), or a title naming under half of a 2+ word search. Its words can't decide, so
// the image AI does: such a card folds when its picture scores well under this page's typical score (mediaWeakFold).
// Folding never loses it: every folded card is one tap away in the "N unrelated" row at the grid's end.
export const mediaWeak = (words, text, titleWords) => {
  const s = matchShare(words, text);
  return s === 0 ? titleWords < 3 : words.length >= 2 && s < 0.5;
};
export const MEDIA_WEAK = 0.4;
export const mediaWeakFold = (p, mid) => typeof p === "number" && typeof mid === "number" && p < mid * MEDIA_WEAK;
// Second look before a result is folded: words the related results share (in 15%+ of them, at least 3; one also in
// 2+ of their titles) are the topic of this search ("tracking", "package" for a UPS number; "attention", "encoder"
// for an arXiv id; "football", "pittsburgh" for steelers on Science). A result with 2+ of them stays: it uses other
// words for the same thing. Built from this page's own results each time: nothing stored, nothing to maintain.
const TOPIC_STOP = new Set("that this your with from have more about what when where which their there they them will been were into also just like only some than then these those other such most many much number word words meaning definition best free online official home page site http https html".split(" "));
const topicToks = (t) => relToks(t).filter((w) => w.length >= 4 && /\p{L}/u.test(w) && !TOPIC_STOP.has(w));
export const topicOf = (rel, words) => {
  const df = new Map(), dt = new Map();
  for (const r of rel) {
    for (const t of new Set(topicToks(`${r.title} ${r.snippet || ""}`))) df.set(t, (df.get(t) || 0) + 1);
    for (const t of new Set(topicToks(r.title))) dt.set(t, (dt.get(t) || 0) + 1);
  }
  const need = Math.max(3, Math.ceil(rel.length * 0.15));
  const own = (t) => words.some((w) => relHit(w, t));
  const topic = new Set([...df].filter(([t, n]) => n >= need && !own(t)).map(([t]) => t));
  const titled = new Set([...dt].filter(([t, n]) => n >= 2 && topic.has(t)).map(([t]) => t));
  return (r) => { const hits = [...new Set(topicToks(`${r.title} ${r.snippet || ""}`))].filter((t) => topic.has(t)); return hits.length >= 2 && hits.some((t) => titled.has(t)); };
};
// Task 161: no result holds the search's word (joined or misspelled, understood by the engine alone), so the results
// say what the search is about: a word over half of them share (seat / seats = one word; at least 3 results) is the
// topic, and a result with any such word is on it. null = no shared topic: nothing can be judged, all stay.
// Over half, not topicOf's 15%: a few unrelated pages of one kind among the results would make their own topic.
export const mainTopic = (rs) => {
  const sets = rs.map((r) => [...new Set(topicToks(`${r.title} ${r.snippet || ""}`))]);
  const need = Math.max(3, Math.floor(rs.length / 2) + 1);
  const topic = [...new Set(sets.flat())].filter((t) => { let n = 0; for (const s of sets) if (s.some((x) => relHit(t, x))) n++; return n >= need; });
  return topic.length ? (r) => topicToks(`${r.title} ${r.snippet || ""}`).some((x) => topic.some((t) => relHit(t, x))) : null;
};
// Task 161: a page on one word of a longer search (an encyclopedia page on the material in a shopping search): it names
// under half of the search's 3+ words. A model name counts once ("dbr 12" = "dbr12"), and so do two words the page
// writes together ("air fryer" = "airfryer"). Never a verdict alone: page/02 folds it only when the answer AI scores it low.
export const relThin = (q, text) => {
  const all = relToks(qPlus(q)), words = relWords(q).filter((w) => all.includes(w));
  if (words.length < 3) return false;
  const toks = [...new Set(relToks(text))];
  const pair = (w) => all.some((x, i) => (x === w && ((i + 1 < all.length && toks.includes(x + all[i + 1])) || (i > 0 && toks.includes(all[i - 1] + x)))));
  return words.filter((w) => toks.some((t) => relHit(w, t)) || pair(w)).length * 2 < words.length;
};
// Task 140 (b) ⚑ "make the image titles look better, especially the reddit r/ ones": a Reddit title's wrappers, read
// once for every tab -> {title, sub}. "r/x on Reddit: T", "From the x community on Reddit: T", "T : r/x - Reddit",
// "r/x - T", "T | Reddit", "T (r/x)". Reddit's own page names ("Reddit - Dive into anything") give title "" (the
// caller falls back to the page address's words). sub is "" when the title names none.
const RD_JUNK = /^(?:reddit\s*[-–—:|]\s*(?:dive into anything|the heart of the internet|the front page of the internet)|reddit|r\/[\w-]+)$/i;
export const redditTitle = (raw) => {
  let t = String(raw || "").replace(/\s+/g, " ").trim(), sub = "", m;
  if ((m = /^(?:r\/([\w-]+) on Reddit|From the ([\w-]+) community on Reddit)\s*[:\-–—]\s*(.+)$/i.exec(t))) { sub = m[1] || m[2]; t = m[3]; }
  else if ((m = /^r\/([\w-]+)\s*[-–—:|]\s*(.+)$/i.exec(t)) && !/^reddit$/i.test(m[2].trim())) { sub = m[1]; t = m[2]; }
  t = t.replace(/\s*[-|–—:]\s*Reddit$/i, "").trim();
  if (!sub && (m = /^(.+?)\s*(?:[:|\-–—]\s*|\(\s*)r\/\s*([\w-]+)\s*\)?$/i.exec(t))) { t = m[1]; sub = m[2]; }
  t = t.replace(/\s*[-|–—:]\s*Reddit$/i, "").trim();
  return { title: RD_JUNK.test(t) ? "" : t, sub };
};
// Cut-off quotes (task 140 (b)): an opening quote with no closing one at the very start ("\"How I fixed my bike"), or a
// lone opening quote left dangling at the end ("Best lines from “"); inch marks (27" monitor) stay
export const fixQuotes = (raw) => {
  let t = String(raw || "");
  const n = (t.match(/["“”]/g) || []).length;
  if (n === 1 && /^\s*["“]/.test(t)) t = t.replace(/^\s*["“]\s*/, "");
  t = t.replace(/\s+["“]\s*$/, "");
  return t.trim() || String(raw || "");
};
export const tidyTitle = (t, ctx) => tidyText(t, ctx).replace(/^[\s|·•:,;–—-]+|[\s|·•:,;–—-]+$/g, "");


// ===== ⚑ Report: what can be wrong (multi-select chips in the ⚑ box; the note stays optional). The page draws the
// chips from this list; the server keeps only these ids (index.js FLAG_CATS, same list: test/flag.test.js) =====
// task 153: not drawn any more (the box has a plain "Fix now" checkbox: checked = "fix", unchecked = "brainstorm")
export const FLAG_CATS = [["brainstorm", "Brainstorm"], ["fix", "Fix now"]];
// task 153: the box's one optional pill row, what kind of problem it is; it decides what the report carries (server
// flagKindTrim). None picked = everything, as before.
export const FLAG_KINDS = [["looks", "Looks"], ["results", "Results"], ["loading", "Loading or broken"]];

// ===== One scale for blocks and results (user, 2026-11-26). The needs call (server /needs) gives format shares f
// (video / image / text, sum 1). An item's worth = its format's share x its fit (AI score 0..1). A box is worth its
// format's share x the mean fit of its best 3 items and goes before the first result (never the top one) worth less.
export const fmtShares = (p) => { if (!p) return null; const v = Math.max(0, +p.video || 0), i = Math.max(0, +p.image || 0), t = Math.max(0, +p.text || 0), n = v + i + t; return n ? { video: v / n, image: i / n, text: t / n } : null; };
export const boxWorth = (fmt, rels, kind) => { const r = (rels || []).filter((x) => typeof x === "number").sort((a, b) => b - a).slice(0, 3); return fmt && r.length ? fmt[kind] * (r.reduce((a, b) => a + b, 0) / r.length) : null; };
// index (in the shown results) to insert the box before; resultRels.length = after the last; never 0 (the top result stays first)
// What a box holds (user, 2026-11-28: no more than is worth it): every item costs the reader the result it pushes
// down, so an item stays only while it's worth (share x fit) at least that result's worth (nw); best fit first.
// Fewer than min (2 for a new box: one item is just a result) = none. No fit scores (no AI) = degoog's order up to cap.
// v229 (SPEC.md, Alex: "why are discussions and forums 4. is that justifiable"): with nws (the worths of the results
// the box would push down, in order from its spot) item k must beat the k-th of them, so each extra item has to be
// worth the next result it costs; the count falls out of the scores and no hand-picked cap applies. The cap only
// limits the no-AI fallback.
export const blockPick = (items, share, nw, cap, min = 2, nws) => {
  const xs = items || [];
  if (typeof share !== "number" || typeof nw !== "number" || !xs.some((r) => typeof r.ai === "number")) return xs.slice(0, Math.max(0, cap));
  const sorted = xs.filter((r) => typeof r.ai === "number" && share * r.ai >= nw).sort((a, b) => b.ai - a.ai);
  let k;
  if (Array.isArray(nws) && nws.length) {
    k = [];
    let last = nw;
    for (let i = 0; i < sorted.length; i++) { const w = typeof nws[i] === "number" ? (last = nws[i]) : last; if (share * sorted[i].ai < w) break; k.push(sorted[i]); }
  } else k = sorted.slice(0, cap == null ? undefined : Math.max(0, cap)); // (v172 ⚑: 18 threads when every one fit well)
  return k.length >= min ? k : [];
};
// Two boxes are never stacked: a box whose spot is right under another one goes under the next result instead
// (its worth only beats results further down, so it still belongs there). blockAt(i) -> is the spot before result i taken
export const boxSpot = (i, n, blockBefore) => { while (i < n && blockBefore(i)) i++; return i; };
export const boxAt = (fmt, resultRels, worth, from = 1) => { for (let i = from; i < resultRels.length; i++) if (typeof resultRels[i] === "number" && fmt.text * resultRels[i] < worth) return i; return resultRels.length; };

// ===== M2: every block on the same scale. A block (forums, top stories, papers) is fetched only when its share for
// this search x the best possible fit (1.0) could beat the worth of the last result on the first screen; that cutoff
// is the running median the server keeps from recent searches (median). No samples yet = fetch (that's how the
// first samples are measured). Info panel and answer card use boxAt from 0: they may go first, or further down.
export const blockGo = (share, cut) => typeof share === "number" && (cut == null || share > cut);
// A block's share on the results' scale: the text share x how much better the block fits this search than a plain
// list of web pages (both rated in the same needs pass: needs b.web). null without the AI.
// Task 139 (c) ⚑ crossposts: one Reddit post shared to several subreddits has one title (and body) under different
// subreddit addresses; the Discussions box shows it once. Key = the title without its community wrapper ("r/x on
// Reddit:", ": r/x", "| Reddit", "- r/x"), lowercase words; or, for a short title, the snippet's first words.
export const threadKey = (title, snippet) => {
  const t = titleKey(String(title || "").replace(/^\s*r\/[\w-]+\s+on\s+reddit\s*:\s*/i, "").replace(/\s*[:|\-–—·]\s*(?:r\/[\w-]+|reddit)(?:\s*[:|\-–—·]\s*reddit)?\s*$/i, "").replace(/\s*\(?\br\/[\w-]+\)?\s*$/i, ""));
  if (t.length >= 12) return `t:${t}`;
  const b = titleKey(snippet).split(" ").slice(0, 12).join(" ");
  return b.length >= 24 ? `b:${b}` : "";
};
// Task 139 (b) ⚑ "still too many forums and discussions in the web tab, standardize" / "not sure why these discussion
// results are popping up" (a shop-name search): the web tab's Discussions box needs a real sign that the search asks
// for people's experience, the same for every search, not just thread hits among the results. The needs call's block
// judge must rate forum threads at least as helpful as a plain list of web pages, or the "first-hand experiences and
// opinions" need must lead every other need. No needs call (AI off, failed, not back) = no sign = no box: threads stay
// ordinary results where they ranked.
export const forumsAsked = (n) => {
  const b = n && n.b, nd = n && n.n;
  if (!b || typeof b.forums !== "number") return false;
  if (typeof b.web === "number" && b.forums >= b.web) return true;
  if (nd && typeof nd.people === "number") { const o = Object.entries(nd).filter(([k, v]) => k !== "people" && typeof v === "number"); return o.length > 0 && o.every(([, v]) => nd.people > v); }
  return false;
};
export const blockShare = (fmt, b, kind) => (fmt && b && typeof b[kind] === "number" && b.web > 0 ? fmt.text * b[kind] / b.web : null);
// ===== M4: answer shape and contested check, from the needs call =====
// The shape the AI rated best, when it beats an even split of the shapes and isn't a plain paragraph ("" = plain)
export const shapePick = (n) => {
  const s = n && n.s;
  if (!s || typeof s !== "object") return "";
  const e = Object.entries(s).filter(([, v]) => typeof v === "number").sort((a, b) => b[1] - a[1]);
  return e.length && e[0][0] !== "plain" && e[0][1] > 1 / e.length ? e[0][0] : "";
};


// Product panel (M6): worth drawing only with something a plain result doesn't show (price, rating, release, specs)
export const prodShow = (p) => !!(p && p.name && (p.price || p.rating || p.rel || (p.specs && p.specs.length >= 2)));
// What the results are about (v145 ⚑ "weather pgh" showed Pantnagar, India: "pgh" is also Pantnagar's airport code).
// The capitalised word most of the first result titles share (once per title), leaving out words that describe the
// kind of page (drop: the card's own words, e.g. Weather, Forecast, Hourly) and short ones. null = no clear subject.
const SUBJ_STOP = new Set("the and for with your from news updates official home page site today latest local current conditions maps map".split(" "));
export const resultsSubject = (titles, drop) => {
  const ts = (titles || []).filter(Boolean).slice(0, 10);
  if (ts.length < 4) return null;
  const df = new Map(), shown = new Map();
  for (const t of ts) for (const w of new Set((String(t).match(/\p{Lu}\p{Ll}{2,}/gu) || []))) {
    const k = w.toLowerCase();
    if (SUBJ_STOP.has(k) || (drop && drop.test(w))) continue;
    df.set(k, (df.get(k) || 0) + 1); shown.set(k, w);
  }
  let best = null, n = 0;
  for (const [k, c] of df) if (c > n) { best = k; n = c; }
  return best && n >= Math.max(3, Math.ceil(ts.length * 0.6)) ? shown.get(best) : null;
};
// A card answers something else than the search when its heading names neither what was asked (a word of the card's
// argument, prefixes count: "paris" in "Paris, France") nor what the results are about
export const cardOff = (heading, arg, subject) => {
  const h = String(heading || "").toLowerCase(), words = String(arg || "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  if (!h.trim() || !subject) return false;
  if (h.includes(subject.toLowerCase())) return false;
  return !words.some((w) => w.length >= 3 && h.split(/[^\p{L}\p{N}]+/u).some((t) => t && (t === w || (w.length >= 4 && t.startsWith(w)))));
};
// ===== The AI answer's size (v282, NEXT task 42; SPEC.md AI answer: "really be logical here") =====
// Three sizes named by what the question needs, decided from the search words alone, so the page reserves the box at
// its final height in the first paint and the server tells the model the same budget (one rule: build.py copies this
// into the server). Steps (how to, lists) = 8 numbered lines; Short (facts: how tall, when, who, yes/no, define) = 2
// lines; Medium (why, explain, what is, product overview, best x, and any search that is just a name) = 5 lines.
// Order matters: a how-to first, then the explaining words (a "why" that also says "height" wants the reason), then the
// fact words, then "what is", then Medium (a bare name wants an overview, not one line).
const AI_STEPS = /^(?:how (?:to|do i|do you|can i|should i|would i)|steps? (?:to|for)|ways? to|tips? (?:for|to|on)|guide to|list of|checklist)\b|\b(?:step by step|tutorial|walkthrough)\b/;
const AI_MED = /^(?:why|explain|how (?:does|do|did|is|are|was|were|can|could|come)\b(?! (?:much|many|long|old|tall|big|far|high|deep|fast|heavy|hot|cold|often)\b)|tell me about|describe|difference|what(?:'s| is| are) the (?:difference|best|point|purpose)|should i|which is better)|\b(?:vs\.?|versus|compared? (?:to|with)|comparison|pros and cons|worth it|better than|explained|review|best)\b/;
const AI_SHORT = /^(?:how (?:much|many|long|old|tall|big|far|high|deep|fast|heavy|hot|cold|often)|when|who|where|which|what (?:year|time|day|date|age|size|color|colour)|is|are|was|were|can|could|does|do|did|will|would|has|have|define|meaning of|definition of)\b|\b(?:height|weight|age|birthday|born|died|death|price|cost|population|capital|distance|release date|net worth|def|definition|meaning|synonyms?|antonyms?|pronunciation|calories|time zone|area code|zip code)\b|\bwhat does .+ (?:mean|stand for)\b/;
export const aiSize = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (AI_STEPS.test(s)) return { k: "steps", lines: 8 };
  if (AI_MED.test(s)) return { k: "medium", lines: 5 };
  if (AI_SHORT.test(s)) return { k: "short", lines: 2 };
  return { k: "medium", lines: 5 };
};
