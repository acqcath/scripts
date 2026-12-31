// clean-titles v600
const CT_VER = "v600";
const CT = (() => {
// clean-titles core: pure functions (no DOM), shared by the page script and the tests.
// Everything here runs synchronously before first paint, so it only uses data already in the page.

// ===== Sites: registrable domain via the public suffix list =====
// The list arrives compiled as a tree string (reversed labels): "uk(co,org,...),jp(ac,...)", "!" = also a rule itself
const pslParse = (enc) => {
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
const regDomain = (host, psl) => {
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
const shortTarget = (host) => SHORT[host] || "";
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
const arxivId = (h, path) => {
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
const ytVid = (raw) => {
  try {
    const x = new URL(raw), h = x.hostname.toLowerCase().replace(/^(?:www|m|music)\./, "");
    if (h === "youtu.be") return /^\/([\w-]{11})(?:$|[/?#])/.exec(x.pathname)?.[1] || "";
    if (h !== "youtube.com" && h !== "youtube-nocookie.com") return "";
    const v = x.searchParams.get("v");
    if (v && /^[\w-]{11}$/.test(v)) return v;
    return /^\/(?:shorts|live|embed|v)\/([\w-]{11})(?:$|[/?#])/.exec(x.pathname)?.[1] || "";
  } catch { return ""; }
};
const docKey = (raw) => {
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
  // A site's home page in a region ("/en_us", "/en-gb", "/en") is its home page: the same document as "/"
  if (segs.length === 1 && /^(?:en|[a-z]{2}[-_][a-z]{2,4})$/i.test(segs[0])) segs = [];
  let path = "/" + segs.join("/");
  path = path.replace(PAGE_TAIL, "").replace(/\.amp(?:\.html)?$|\/amp$/i, "").replace(/\/index\.(?:html?|php)$/i, "").replace(/\/+$/, "") || "/";
  const keep = [...u.searchParams].filter(([k]) => !DROP_PARAMS.test(k)).sort(([a], [b]) => (a < b ? -1 : 1));
  const qs = keep.length ? "?" + keep.map(([k, v]) => `${k}=${v}`).join("&") : "";
  return `${h}${path.toLowerCase()}${qs}`;
};
// Title for same-title comparisons: lowercase words only, site-name tail and "(page 2)" style bits dropped
const titleKey = (t) => String(t || "").toLowerCase()
  .replace(/\s*[|–—·:-]\s*(?:page|part)\s*\d+(?:\s*of\s*\d+)?\s*$/, "").replace(/\((?:page|part)\s*\d+\)/g, "")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// Merge results: same document key, then same title within the same site. Input: [{url, title, ...}] in rank
// order. Output: kept items (first = best ranked), each with .alts = [{url, label}] for its other versions.
// Incremental form (endless scroll adds pages to the same search): add(item) -> {rec} for a new document,
// {dup: rec} for another copy of one already kept
const deduper = (psl) => {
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
const dedupe = (items, psl) => {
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
const namedSites = (q, psl) => {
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
const listCtx = (q, psl, prefs = {}) => ({ add: deduper(psl), copies: [], named: namedSites(q, psl), count: new Map(), prefs, cap: 2, nav: navName(q), navDone: false });
// ===== Site searches ("asura scans", "asurascaxs") =====
// A search of 1-3 words whose letters, joined, are a site's name (its domain's first label), allowing 1-2 typos
// for longer names. The site with that name that has the most results on the page is the one meant: its top result
// goes first with the rest of it folded under it, and other sites with nearly the same name (copies, mirrors:
// asurascanz.com, asurascans.my) are folded under it too as "look-alike sites".
const navName = (q) => {
  const s = String(q || "").toLowerCase().trim();
  if (!s || /[?:]|^!|\bsite:/.test(s)) return "";
  // "quill & fern" / "quill + fern" name quillandfern.com: the sign is the word "and"
  const w = s.replace(/\s*[&+]\s*/g, " and ").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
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
const navDist = (name, site) => {
  const l = String(site || "").toLowerCase().split(".")[0].replace(/-/g, "");
  if (!name || !l) return 9;
  if (l === name) return 0;
  return name.length >= 6 ? lev(name, l) : 9;
};

// ===== Same-shape results (spec 8) =====
// A search that names a type of result gets a plain list of that type: no boxes, rows, panels or AI on top.
const SHAPE_WORDS = [["pdf", /\b(?:pdf|pdfs)\b/], ["paper", /\b(?:paper|papers|arxiv|preprint)\b/], ["forum", /\b(?:reddit|forum|forums|thread|stackoverflow|stack overflow)\b/], ["docs", /\b(?:docs|documentation|api reference|reference manual)\b/], ["recipe", /\b(?:recipe|recipes)\b/], ["code", /\b(?:github|gitlab|repo|repository)\b/], ["lab", /\blab\b/], ["lecture", /\b(?:lecture|lectures|lecture notes)\b/], ["slides", /\b(?:slides|slide deck|ppt|pptx)\b/], ["video", /\b(?:video|videos|youtube)\b/]];
const shapeOf = (q) => { const s = String(q || "").toLowerCase(); const t = SHAPE_WORDS.find(([, re]) => re.test(s)); return t ? t[0] : ""; };
// A site named to filter by ("… reddit", "mdn …"): only well-known destination words, and only with other words
// beside it (a search that is just "reddit" or "steelers" is a navigation, not a filter). Returns the domain or "".
const FILTER_SITE = { reddit: "reddit.com", stackoverflow: "stackoverflow.com", github: "github.com", youtube: "youtube.com", wikipedia: "wikipedia.org", wiki: "wikipedia.org", quora: "quora.com", mdn: "mozilla.org", npm: "npmjs.com", pypi: "pypi.org", imdb: "imdb.com", amazon: "amazon.com", ebay: "ebay.com", etsy: "etsy.com", twitter: "x.com", hackernews: "ycombinator.com", arxiv: "arxiv.org", goodreads: "goodreads.com", letterboxd: "letterboxd.com", yelp: "yelp.com", tripadvisor: "tripadvisor.com" };
const filterSite = (q) => {
  const s = String(q || "").toLowerCase();
  if (/(?:^|\s)site:/.test(s)) return "";
  const words = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (words.length < 2) return "";
  const w = words.find((x) => FILTER_SITE[x]);
  return w ? FILTER_SITE[w] : "";
};
// "Only reddit.com results ›" line: the named site has fewer than 3 of the first 10 results
const onlyLine = (q, sites) => { const d = filterSite(q); return d && sites.slice(0, 10).filter((x) => x === d).length < 3 ? d : ""; };
// The site: search the line runs when tapped: the named word is replaced by the operator
const onlyQuery = (q, d) => { const w = Object.keys(FILTER_SITE).find((k) => FILTER_SITE[k] === d && new RegExp(`\\b${k}\\b`, "i").test(q)); return `${String(q).replace(w ? new RegExp(`\\s*\\b${w}\\b\\s*`, "i") : /$^/, " ").trim()} site:${d}`; };
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ""; } };
// items: [{url, title, ...}] in page order. Returns {shown, dups, hidden (Hide pref), capped (past the cap with no
// result of that site on this page), folds: Map(site -> {after, items})}.
// Order: as given (the server's). dedupe -> Hide drops -> 2 per site, rest folded
// The first path part of an address when it is the searched-for name (an account or company page on a shared site:
// github.com/tailscale/... -> "tailscale"), else ""
const acctOf = (u, nav) => {
  let p; try { p = new URL(u).pathname.split("/").filter(Boolean).map((x) => decodeURIComponent(x).toLowerCase()); } catch { return ""; }
  return p[0] && navDist(nav, p[0]) <= 1 ? p[0] : "";
};
const planPage = (items, ctx) => {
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
const txtFold = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, ""); // lowercase, accents off
const txtWords = (t) => txtFold(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean); // the words of a text, folded
const plainWords = (t) => String(t || "").replace(/(?:\.\.\.|…)\s*$/, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const copyKey = (r) => { const t = titleKey(r && r.title), n = plainWords(r && r.snippet); return t.length >= 12 && n.length >= 12 ? { t, n } : null; };
const within = (a, b) => (a.length <= b.length ? b.includes(a) : a.includes(b));
const sameCopy = (a, b) => !!a && !!b && within(a.t, b.t) && within(a.n, b.n);
// Similar videos (v163, the user: "stack similar videos too not just copies"): two video titles are about the same
// thing when, after packaging words (official, lyrics, HD, remastered…) and small words are dropped, they share 2+ words
// and at least half of all their words (jaccard >= 0.5): "Band - Song (Lyrics)" ~ "Band - Song Live at Hall",
// "reset AirPods Pro" ~ "reset AirPods Max"; "Song guitar tutorial" !~ "Song reaction first time".
const VID_NOISE = new Set("a an the of to in on at for by and or with from is it this that how what why my your i me we you our official video music audio lyrics lyric hd hq 4k 1080p 720p remastered remaster full version ft feat featuring new clip".split(" "));
const jaccard = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; const u = a.size + b.size - n; return u ? n / u : 0; };
const vidWords = (t) => new Set(plainWords(t).split(" ").filter((w) => w && !VID_NOISE.has(w)));
// A search that names a kind of content a forum thread doesn't hold (v173): lyrics, chords, a recipe, specs, a
// manual, a price, a download, hours, a menu, a definition... A thread Google ranks first for such a search is talk
// about the thing, not the thing, so the page lets it join the Discussions box instead of leading Web (page/08).
const CONTENT_ASK = /\b(?:lyrics|lyric|chords|tabs|sheet music|recipes?|ingredients|specs|spec sheet|specifications|datasheet|data sheet|manual|user guide|price|prices|msrp|cost|download|pdf|apk|hours|opening times|menu|address|phone number|definition|define|meaning of|synonyms?|translation|translate|transcript|cast|release date|showtimes|tickets|weather|map|directions|wiki|wikipedia|calories|nutrition|dimensions|size chart|schedule|timetable|population)\b/i;
const contentAsk = (q) => !/\b(?:reddit|forum|forums|discussion|thread|opinions?|experiences?|vs|versus|worth it|anyone|recommend\w*|advice|help|why)\b/i.test(String(q || "")) && CONTENT_ASK.test(String(q || ""));
const vidSimilar = (a, b) => { const x = a instanceof Set ? a : vidWords(a), y = b instanceof Set ? b : vidWords(b); let n = 0; for (const w of x) if (y.has(w)) n++; return n >= 2 && jaccard(x, y) >= 0.5; };

// ===== Sites: Show / Hide, stored in degoog's own block list (task 88: no Prefer / Lower; old score lines stay) =====
// Block list without this site's own line (other lines, comments and patterns untouched)
const unblockText = (block, domain) => {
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
const seoSigns = (items, psl, now = Date.now()) => {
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
const seoSure = (n, h) => { if (!(n > 0) || h < 0) return 0; let c = 1, sum = 0; for (let k = 0; k <= Math.min(h, n + 1); k++) { sum += c; c = (c * (n + 1 - k)) / (k + 1); } return sum / 2 ** (n + 1); };
const seoVerdict = (t) => !!t && seoSure(t.seen, t.hits) >= 0.95;
// Same rule for weighted (non-whole) counts: P(rate > 1/2) under Beta(h+1, n-h+1), by midpoint sums in log space
const betaGrid = (a, b, K = 4000) => { const l = Array.from({ length: K }, (_, i) => { const x = (i + 0.5) / K; return (a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x); }), m = Math.max(...l), e = l.map((v) => Math.exp(v - m)), t = e.reduce((p, v) => p + v, 0); return e.map((v) => v / t); }; // Beta(a, b) as K midpoint weights summing to 1
const betaAbove = (n, h) => { if (!(n > 0)) return 0; const w = betaGrid(h + 1, n - h + 1); return w.slice(w.length / 2).reduce((p, v) => p + v, 0); };
const betaGreater = (a1, b1, a0, b0) => { const p1 = betaGrid(a1, b1, 2000), p0 = betaGrid(a0, b0, 2000); let c0 = 0, r = 0; for (let i = 0; i < p1.length; i++) { r += p1[i] * (c0 + p0[i] / 2); c0 += p0[i]; } return r; }; // P(X1 > X0)
const betaDraw = (a, b, rnd = Math.random) => { const u = Array.from({ length: a + b - 1 }, rnd).sort((x, y) => x - y); return u[a - 1]; }; // a-th of a+b-1 uniforms ~ Beta(a, b)
// One median and one percentile for the page and the server (non-numbers dropped; empty = null)
const median = (a) => { const v = (a || []).filter((x) => typeof x === "number" && isFinite(x)).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const quantile = (a, p) => { if (!Array.isArray(a) || !a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };

// ===== Paywall tag =====
// Sites where most articles need a subscription (hard or tight metered paywalls). Hand-kept, well-known names only;
// a "Paywall" word on the source line, nothing hidden or moved.
const PAYWALL_SITES = new Set(["nytimes.com", "wsj.com", "ft.com", "economist.com", "bloomberg.com", "washingtonpost.com", "theatlantic.com", "newyorker.com", "wired.com", "thetimes.co.uk", "thetimes.com", "telegraph.co.uk", "barrons.com", "hbr.org", "theinformation.com", "latimes.com", "bostonglobe.com", "businessinsider.com", "foreignaffairs.com", "foreignpolicy.com", "nymag.com", "vanityfair.com", "technologyreview.com", "scientificamerican.com", "newscientist.com", "chicagotribune.com", "sfchronicle.com", "seekingalpha.com", "theathletic.com", "thestar.com", "theglobeandmail.com", "afr.com", "spectator.co.uk", "marketwatch.com", "lemonde.fr", "spiegel.de", "nzz.ch", "haaretz.com"]);
// The Athletic lives under nytimes.com/athletic/ but nytimes.com itself is listed anyway
const paywalled = (host, psl) => PAYWALL_SITES.has(regDomain(String(host || "").toLowerCase(), psl));

// ===== Snippet cleanup =====
const MON = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?";
const DATE_ALT = String.raw`${MON} \d{1,2},? \d{4}|\d{1,2} ${MON},? \d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{2,4}|\d+ (?:sec|second|min|minute|hour|hr|day|week|month|year)s? ago|yesterday|today`;
const DATE_RE = new RegExp(String.raw`^\s*(${DATE_ALT})\s*(?:\.\.\.|…|—|–|-|·|:)\s*`, "i");
// A page's own stamp in the middle of a description: a date set off by "·" "|" or an ellipsis on both sides, or by
// any separator at the very end ("text · Dec 22, 2026"). A date inside a sentence ("on May 3, 1999 he") has no such
// separators and stays. Returns {date, text} (text with the stamp cut out); last = this piece ends the description
const MID_RE = new RegExp(String.raw`(?:^|\s)(?:[·|]|\.\.\.|…)\s*(${DATE_ALT})\s*(?:[·|]|\.\.\.|…)(?=\s|$)`, "i");
const END_RE = new RegExp(String.raw`(?:^|\s)(?:[·|—–-]|\.\.\.|…)\s*(${DATE_ALT})\s*\.?\s*$`, "i");
const cutStamp = (s, last = true) => {
  const t = String(s || "");
  const m = MID_RE.exec(t) || (last ? END_RE.exec(t) : null);
  if (!m || m.index + m[0].length === 0) return { date: "", text: t };
  const a = t.slice(0, m.index).replace(/\s+$/, ""), b = t.slice(m.index + m[0].length).replace(/^\s+/, "");
  if (a.length + b.length < 8) return { date: "", text: t };
  return { date: m[1], text: a && b ? `${a} … ${b}` : a || b };
};
// Returns {date, text}: leading date moved out, junk ellipses removed, whitespace tidied. A lone word and a ";" at the
// very start ("Comments; text") is a label of the page, not text; a date elsewhere in the description moves out too
const cleanSnippet = (s) => {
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
const joinBroken = (t, ctx) => {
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
const tidyText = (s0, ctx) => {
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
const dateLabel = (raw, now = Date.now()) => ageShort(pubStamp(raw, now), now) || String(raw || "").trim();
// ===== Round 3 source lines (task 44) =====
// Counts: under 1,000 as is; to 9,999 one decimal without ".0"; from 10,000 whole thousands; then millions
const shortCount = (n) => {
  n = Math.round(+n) || 0;
  if (n < 1000) return String(n);
  if (n < 10000) return `${Math.round(n / 100) / 10}k`;
  if (Math.round(n / 1000) < 1000) return `${Math.round(n / 1000)}k`;
  return `${Math.round(n / 100000) / 10}M`;
};
// The counters a Reddit / Hacker News description starts with ("r/x · 12 votes · 84 comments · text",
// "5 points • 3 comments • by a"): the comment count and how many characters to cut. forum = the result shows its
// community; without it only the "points then comments" form counts (an article may start "3 comments")
const commentCut = (text, forum = true) => {
  const m = /^\s*(?:r\/[\w-]+\s*[·•|]\s*)?(\d[\d,.]*[kKmM]?\s+(?:points?|votes?|upvotes?)\s*[·•|,-]\s*)?(\d[\d,]*(?:\.\d+)?[kKmM]?)\+?\s+(?:comments?|replies|reply)\b[\s.·•:|-]*/i.exec(String(text || ""));
  if (!m || (!forum && !m[1])) return null;
  const x = m[2].replace(/,/g, ""), n = Math.round(parseFloat(x) * (/k$/i.test(x) ? 1e3 : /m$/i.test(x) ? 1e6 : 1));
  return { n, len: m[0].length };
};
// task 167: a count set off by separators anywhere else in a forum result's text ("Text ... · 84 comments",
// "84 comments · 3 yr ago" at the end): the count, where it starts and how many characters to cut (one separator
// with it; a full stop or comma right after it, as Reddit's snippets end it, task 281). Running text ("We found 5 comments") is not a count. -> null
const commentAny = (text) => {
  const s = String(text || "");
  const m = /(^|\s*[·•|]\s*)(\d[\d,]*(?:\.\d+)?[kKmM]?)\+?\s+(?:comments?|replies|reply|answers?)(?=\s*(?:[·•|]|$)|[.,;:](?:\s|$))/i.exec(s);
  if (!m) return null;
  const x = m[2].replace(/,/g, ""), n = Math.round(parseFloat(x) * (/k$/i.test(x) ? 1e3 : /m$/i.test(x) ? 1e6 : 1));
  return Number.isFinite(n) ? { n, at: m.index, len: m[0].length } : null;
};
// task 167 (Alex 2026-12-22): the source line ends "· 84 replies", one word for every forum
const commentLabel = (n) => `${shortCount(n)} repl${+n === 1 ? "y" : "ies"}`;
// A paper's year and citations ("2019 · 1.2k cit."), either left off when unknown
const sciBits = (s) => (s ? [s.y ? String(s.y) : "", s.c != null ? `${shortCount(s.c)} cit.` : ""].filter(Boolean).join(" · ") : "");
// ===== Dates in words: one section for every card and row (audit U6) =====
// Calendar days from t to now on this device's clock (1 = yesterday, -1 = tomorrow)
const dayDiff = (t, now = Date.now()) => {
  const day = (x) => { const y = new Date(x); return Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()); };
  return Math.round((day(now) - day(t)) / 864e5);
};
// For dates that are the answer (releases, end of support) or still ahead: "yesterday", "3 days ago" within about a
// week, otherwise the exact date. Published dates on rows and cards use ageShort. now injectable for tests
const relDate = (d, now = Date.now()) => {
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
const pubStamp = (raw, now = Date.now()) => {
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
const ageShort = (t, now = Date.now()) => { const p = agePart(t, now); return !p ? (t ? relDate(dayOnly(t) ? localDay(t) : t, now) : "") : p[0] ? `${p[0]} ${p[1]}${p[1] === "day" && p[0] !== 1 ? "s" : ""}` : "today"; };
const ageLong = (t, now = Date.now()) => { const p = agePart(t, now); return !p ? "" : p[0] ? `${p[0]} ${AGE_WORD[p[1]]}${p[0] === 1 ? "" : "s"} ago` : "today"; };

// ===== Patterns ("paste anything") =====
// CMU course numbers: "15-213" always looks like a course; bare "15213" only when that course exists
const cmuCourse = (q, courses) => {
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
const SCHOLAR = /(?:^|\.)(?:doi\.org|ncbi\.nlm\.nih\.gov|nih\.gov|europepmc\.org|jstor\.org|springer\.com|springeropen\.com|tandfonline\.com|taylorfrancis\.com|oup\.com|cambridge\.org|semanticscholar\.org|ieee\.org|acm\.org|arxiv\.org|sciencedirect\.com|elsevier\.com|wiley\.com|nature\.com|science\.org|plos\.org|frontiersin\.org|mdpi\.com|biorxiv\.org|medrxiv\.org|ssrn\.com|researchgate\.net|degruyter\.com|degruyterbrill\.com|brill\.com|sagepub\.com|bmj\.com|thelancet\.com|nejm\.org|jamanetwork\.com|oed\.com|oxford[a-z]*\.com|britannica\.com|bsigroup\.com|openalex\.org|researchhub\.com|hal\.science|osf\.io|zenodo\.org|theconversation\.com|palgraveconnect\.com|jhu\.edu|annualreviews\.org|apa\.org|pnas\.org|cell\.com|acs\.org|rsc\.org|aps\.org|iop\.org|aip\.org|royalsocietypublishing\.org|biomedcentral\.com|hindawi\.com|karger\.com|thieme-connect\.com|mit\.edu|nii\.ac\.jp|cnrs\.fr|scielo\.[a-z.]+|core\.ac\.uk|dramaonlinelibrary\.com|[a-z0-9-]+\.edu|[a-z0-9-]+\.ac\.[a-z]{2})$/i;
const SHOP = /(?:^|\.)(?:amazon\.[a-z.]+|ebay\.[a-z.]+|walmart\.com|bestbuy\.com|aliexpress\.com|etsy\.com|newegg\.com|target\.com|temu\.com)$/i;
const COMMERCE = /^(?:the )?(?:\d+ )?(?:best|top \d+|cheapest)\b|\b(?:buying guide|deals?|coupons?|price comparison|reviews? \d{4}|for sale|shop now|buy now)\b/i;
const PUZZLE = /\b(?:crossword clue|clue answers?|wordle|quordle|connections (?:hints?|answers?)|strands (?:hints?|answers?)|krillion answers)\b/i;
const SOCIAL = /(?:^|\.)(?:x\.com|twitter\.com|facebook\.com|instagram\.com|tiktok\.com|threads\.net|bsky\.app)$/i;
// tab: "news" | "science" | "forums" | ""; seen: Map host -> count so far in this search (updated here)
const tabLow = (tab, host, title, seen) => {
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
const kindHost = (re, h) => re.test(h);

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
const DICT_SITE = /(^|\.)(merriam-webster\.com|thefreedictionary\.com|dictionary\.cambridge\.org|dictionary\.com|collinsdictionary\.com|oxfordlearnersdictionaries\.com|vocabulary\.com|wordreference\.com|yourdictionary\.com|wiktionary\.org|urbandictionary\.com|thesaurus\.com|grammartribe\.com|grammarist\.com|grammarly\.com|writingexplained\.org|wordhippo\.com|ludwig\.guru|dictionary\.law\.com|macmillandictionary\.com|englishclub\.com|grammar-monster\.com|grammarbook\.com|differencebetween\.net|thecontentauthority\.com|onelook\.com|lexico\.com|definitions\.net|howtopronounce\.com|youglish\.com|sentencedict\.com|dictionary\.reverso\.net|powerthesaurus\.org|thesaurus\.plus|etymonline\.com|abbreviations\.com|acronymfinder\.com|allacronyms\.com|rhymezone\.com|forvo\.com|learnersdictionary\.com|ahdictionary\.com|dictionary\.apa\.org|spellcheck\.net|wordsmyth\.net|wordnik\.com|lexilogos\.com)$/i;
// Titles that are a dictionary entry whatever the site ("Useing or Using - Which Spelling Is Correct?", "Under meaning in
// Hindi"). Narrow on purpose (a drop can't be undone by a tap): not bare "definition", "spelling" or "meaning of" (High
// Definition TV, Spelling Bee, Definition of Done, a song's meaning are not dictionary pages)
const DICT_TITLE = /\b(?:which spelling|correct spelling|definition (?:&|and) meaning|definition of \w+ by|meaning in (?:hindi|urdu|tamil|telugu|bengali|marathi|gujarati|kannada|malayalam|punjabi|nepali|english)|synonyms? (?:of|for)|antonyms? (?:of|for)|how to pronounce|pronunciation of|in a sentence|use .{1,20} in a sentence)\b/i;
// Does the search ask about a word (or an equivalent: define x, x meaning, what does x mean, x synonym, how to say x)?
// Not bare "word" (Microsoft Word), "mean" (Mean Girls) or "spells" (game spells). "def" at either end counts (task 49:
// "ephemeral def" missed it, so the server dropped the dictionary pages and the word card the search asked for)
const DICT_ASK = /(?:^|\s)def\s|\sdef\s*$|\b(?:define|defined|definitions?|meanings?|means|synonyms?|antonyms?|thesaurus|pronounc\w*|pronunc\w*|spell|spelling|spelled|spelt|dictionary|etymology|slang|acronym|abbreviation|stands? for|rhymes? with|plural of|past tense|translat\w*|how (?:do you|to) say|word for|another word|in a sentence|origin of the word)\b|\bwhat (?:does|do|did|is) .*\bmean\b|\bmean(?:s|ing)? in \w+/i;
const dictAsk = (q) => DICT_ASK.test(String(q || ""));
// a result (address, title) that is dictionary-like on a search that doesn't ask about the word
const dictOff = (q, url, title) => {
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
  for (const [w] of txtFold(t).replace(/(\d)[-\/](?=\d)/g, "$1").matchAll(REL_TOK)) {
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
const minusOf = (q) => {
  const s = String(q || ""), terms = [...s.matchAll(MINUS_RE)].map((m) => relToks(m[2] || m[3])).filter((t) => t.length);
  return terms.length && relToks(s.replace(MINUS_RE, " ")).length ? terms : [];
};
const qPlus = (q) => (minusOf(q).length ? String(q).replace(MINUS_RE, "$1") : String(q || ""));
// a text naming an excluded word (or its plural: -car drops "cars") or the excluded phrase, word for word
const minusHit = (terms, text) => {
  if (!terms || !terms.length) return false;
  const toks = relToks(text), at = (i, w) => toks[i] === w || toks[i] === `${w}s` || toks[i] === `${w}es`;
  return terms.some((t) => toks.some((_, i) => t.every((w, j) => at(i + j, w))));
};
// v256 (task 58 ⚑ "why is it called <product>": two music videos named "Why" and a PAA about another word ranked among
// the answers): a question's frame ("why is it called", "how does", "what is") says what is asked, not what about.
// For a search that starts with a question word those words (and "called", "named", "known") are not search words:
// the search is judged by its content words alone, so a result or question that shares only the frame leaves.
const Q_HEAD = /^(?:why|how|what|whats|who|whos|where|when|which)$/;
const Q_FRAME = new Set("why how what whats who whos where when which is are was were do does did it its they them this that the a an s called named known".split(" "));
// (a search that is all frame, "why is it called", keeps its words: there is nothing else to judge by)
const qToks = (q) => { const t = relToks(qPlus(q)); if (t.length < 2 || !Q_HEAD.test(t[0])) return t; const c = t.filter((w) => !Q_FRAME.has(w)); return c.length ? c : t; };
// A model name split by a space ("dbr 12", "rtx 4090", "galaxy s 24") also counts written together ("dbr12")
const relWords = (q) => {
  const t = qToks(q), joined = [];
  for (let i = 0; i + 1 < t.length; i++) if (/^\p{L}+$/u.test(t[i]) && /^\d+$/.test(t[i + 1]) && t[i].length <= 6) joined.push(t[i] + t[i + 1]);
  return [...new Set([...t.filter((w) => (/[#+.]/.test(w) || (/\p{L}/u.test(w) ? w.length >= 3 && !REL_STOP.has(w) : w.length >= 4))), ...joined])];
};
const relIdent = (q) => { const t = relToks(qPlus(q)); return t.length > 0 && t.every((w) => /\d/.test(w)); };
const relHit = (w, t) => t === w || (w.length >= 4 && t.length >= 4 && (t.startsWith(w) || w.startsWith(t)));
const matchShare = (words, text) => {
  if (!words.length) return 1;
  const toks = [...new Set(relToks(text))];
  return words.filter((w) => toks.some((t) => relHit(w, t))).length / words.length;
};
// task 58: a result that shares only the question's frame with a question search ("<artist> - Why (Official Music
// Video)" on "why is it called <product>"): none of the search's content words, but a frame word. Leaves every tab.
const qOnly = (q, text) => {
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
const namesIt = (q, name, more = "") => {
  const qw = relWords(q), nw = relWords(name || "");
  if (!qw.length) return true;
  const sq = matchShare(qw, `${name || ""} ${more}`), sn = nw.length ? matchShare(nw, q) : 0;
  return sq > 0.5 || sn === 1 || (sq >= 0.5 && sn >= 0.5);
};
// A search made mostly of common words (a quote, "who are you who do you work for") can't be judged by its words: no check
const relJudgeable = (q) => { const t = qToks(q); return t.length > 0 && relWords(q).length * 2 >= t.length; };
// Core words: the search's words that 40%+ of the first results share (at least 3 of them). Empty = no core (every
// result is judged as before). Words found in nearly every result but too common to say anything still qualify:
// they are then simply shared by the related results too.
// Task 295: a first batch of 3-4 results works with what there is: a word every one of them holds; the page asks again
// as results come in until it has 5 (page/02 relPass). Not "most of them": a missing core word folds whatever the AI
// says, and 2 of 3 or 3 of 4 made a word core that a right page puts otherwise (FlyTAP for "tap air portugal", the
// Bradbury thread for "short story house runs itself...": 2 of 119 recorded searches).
const relCore = (words, texts) => {
  const n = (texts || []).length;
  if (n < 3 || !words.length) return [];
  const toks = texts.map((x) => [...new Set(relToks(x))]);
  const need = n < 5 ? n : Math.max(3, Math.ceil(n * 0.4));
  return words.filter((w) => toks.filter((ts) => ts.some((t) => relHit(w, t))).length >= need);
};
const related = (words, ident, text, engines, pos) => matchShare(words, text) > 0 || engines >= 2 || (ident && pos < 3);
// v237 ⚑ (Images: "tighten up the image search ... but i dont want to be in a situation where i cant find the thing
// im actually looking for"): a picture or video whose words say little: a short or no title with none of the search's
// words (a person's name, "IMG_6022"), or a title naming under half of a 2+ word search. Its words can't decide, so
// the image AI does: such a card folds when its picture scores well under this page's typical score (mediaWeakFold).
// Folding never loses it: every folded card is one tap away in the "N unrelated" row at the grid's end.
const mediaWeak = (words, text, titleWords) => {
  const s = matchShare(words, text);
  return s === 0 ? titleWords < 3 : words.length >= 2 && s < 0.5;
};
const MEDIA_WEAK = 0.4;
const mediaWeakFold = (p, mid) => typeof p === "number" && typeof mid === "number" && p < mid * MEDIA_WEAK;
// Second look before a result is folded: words the related results share (in 15%+ of them, at least 3; one also in
// 2+ of their titles) are the topic of this search ("tracking", "package" for a UPS number; "attention", "encoder"
// for an arXiv id; "football", "pittsburgh" for steelers on Science). A result with 2+ of them stays: it uses other
// words for the same thing. Built from this page's own results each time: nothing stored, nothing to maintain.
const TOPIC_STOP = new Set("that this your with from have more about what when where which their there they them will been were into also just like only some than then these those other such most many much number word words meaning definition best free online official home page site http https html".split(" "));
const topicToks = (t) => relToks(t).filter((w) => w.length >= 4 && /\p{L}/u.test(w) && !TOPIC_STOP.has(w));
const topicOf = (rel, words) => {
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
const mainTopic = (rs) => {
  const sets = rs.map((r) => [...new Set(topicToks(`${r.title} ${r.snippet || ""}`))]);
  const need = Math.max(3, Math.floor(rs.length / 2) + 1);
  const topic = [...new Set(sets.flat())].filter((t) => { let n = 0; for (const s of sets) if (s.some((x) => relHit(t, x))) n++; return n >= need; });
  return topic.length ? (r) => topicToks(`${r.title} ${r.snippet || ""}`).some((x) => topic.some((t) => relHit(t, x))) : null;
};
// Task 161: a page on one word of a longer search (an encyclopedia page on the material in a shopping search): it names
// under half of the search's 3+ words. A model name counts once ("dbr 12" = "dbr12"), and so do two words the page
// writes together ("air fryer" = "airfryer"). Never a verdict alone: page/02 folds it only when the answer AI scores it low.
// Task 288 ⚑ (a two-word name search showed pages on someone else who shares only the first name): the same for a
// two-word search whose words stand together (relPair): a page naming one of the two is on another thing.
const relThin = (q, text, two = null) => {
  const all = relToks(qPlus(q)), words = relWords(q).filter((w) => all.includes(w));
  const toks = [...new Set(relToks(text))];
  if (two && words.length === 2) return !pairIn(two, relToks(text)) && !two.every((w) => toks.some((t) => relHit(w, t)));
  if (words.length < 3) return false;
  const pair = (w) => all.some((x, i) => (x === w && ((i + 1 < all.length && toks.includes(x + all[i + 1])) || (i > 0 && toks.includes(all[i - 1] + x)))));
  return words.filter((w) => toks.some((t) => relHit(w, t)) || pair(w)).length * 2 < words.length;
};
// Task 288: a two-word search whose words stand side by side ("ada lovelace", "actor model") and that this page's own
// results mostly write side by side or joined (40%+ of them, at least 3, like relCore; most of a first batch under 5) is one name or term: -> its two
// words, else null. Read from the results each time ("population of pittsburgh", "swift closures": no pair).
const pairIn = (p, toks) => toks.includes(p[0] + p[1]) || toks.some((t, i) => t === p[0] && toks[i + 1] === p[1]);
const relPair = (q, texts) => {
  const all = relToks(qPlus(q)), words = relWords(q).filter((w) => all.includes(w)), n = (texts || []).length;
  if (words.length !== 2 || n < 2 || all[all.indexOf(words[0]) + 1] !== words[1]) return null;
  const k = texts.filter((x) => pairIn(words, relToks(x))).length;
  // Task 295: a first batch of 2-4 results: most of them (2 of 3, 3 of 4, both of 2); a pair only folds with a weak AI score
  return k >= (n >= 5 ? Math.max(3, Math.ceil(n * 0.4)) : Math.floor(n / 2) + 1) ? words : null;
};
// Task 140 (b) ⚑ "make the image titles look better, especially the reddit r/ ones": a Reddit title's wrappers, read
// once for every tab -> {title, sub}. "r/x on Reddit: T", "From the x community on Reddit: T", "T : r/x - Reddit",
// "r/x - T", "T | Reddit", "T (r/x)". Reddit's own page names ("Reddit - Dive into anything") give title "" (the
// caller falls back to the page address's words). sub is "" when the title names none.
const RD_JUNK = /^(?:reddit\s*[-–—:|]\s*(?:dive into anything|the heart of the internet|the front page of the internet)|reddit|r\/[\w-]+)$/i;
const redditTitle = (raw) => {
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
const fixQuotes = (raw) => {
  let t = String(raw || "");
  const n = (t.match(/["“”]/g) || []).length;
  if (n === 1 && /^\s*["“]/.test(t)) t = t.replace(/^\s*["“]\s*/, "");
  t = t.replace(/\s+["“]\s*$/, "");
  return t.trim() || String(raw || "");
};
const tidyTitle = (t, ctx) => tidyText(t, ctx).replace(/^[\s|·•:,;–—-]+|[\s|·•:,;–—-]+$/g, "");


// ===== ⚑ Report: what can be wrong (multi-select chips in the ⚑ box; the note stays optional). The page draws the
// chips from this list; the server keeps only these ids (index.js FLAG_CATS, same list: test/flag.test.js) =====
// task 153: not drawn any more (the box has a plain "Fix now" checkbox: checked = "fix", unchecked = "brainstorm")
const FLAG_CATS = [["brainstorm", "Brainstorm"], ["fix", "Fix now"]];
// task 153: the box's one optional pill row, what kind of problem it is; it decides what the report carries (server
// flagKindTrim). None picked = everything, as before.
const FLAG_KINDS = [["looks", "Looks"], ["results", "Results"], ["loading", "Loading or broken"]];

// ===== One scale for blocks and results (user, 2026-11-26). The needs call (server /needs) gives format shares f
// (video / image / text, sum 1). An item's worth = its format's share x its fit (AI score 0..1). A box is worth its
// format's share x the mean fit of its best 3 items and goes before the first result (never the top one) worth less.
const fmtShares = (p) => { if (!p) return null; const v = Math.max(0, +p.video || 0), i = Math.max(0, +p.image || 0), t = Math.max(0, +p.text || 0), n = v + i + t; return n ? { video: v / n, image: i / n, text: t / n } : null; };
const boxWorth = (fmt, rels, kind) => { const r = (rels || []).filter((x) => typeof x === "number").sort((a, b) => b - a).slice(0, 3); return fmt && r.length ? fmt[kind] * (r.reduce((a, b) => a + b, 0) / r.length) : null; };
// index (in the shown results) to insert the box before; resultRels.length = after the last; never 0 (the top result stays first)
// What a box holds (user, 2026-11-28: no more than is worth it): every item costs the reader the result it pushes
// down, so an item stays only while it's worth (share x fit) at least that result's worth (nw); best fit first.
// Fewer than min (2 for a new box: one item is just a result) = none. No fit scores (no AI) = degoog's order up to cap.
// v229 (SPEC.md, Alex: "why are discussions and forums 4. is that justifiable"): with nws (the worths of the results
// the box would push down, in order from its spot) item k must beat the k-th of them, so each extra item has to be
// worth the next result it costs; the count falls out of the scores and no hand-picked cap applies. The cap only
// limits the no-AI fallback.
const blockPick = (items, share, nw, cap, min = 2, nws) => {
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
const boxSpot = (i, n, blockBefore) => { while (i < n && blockBefore(i)) i++; return i; };
const boxAt = (fmt, resultRels, worth, from = 1) => { for (let i = from; i < resultRels.length; i++) if (typeof resultRels[i] === "number" && fmt.text * resultRels[i] < worth) return i; return resultRels.length; };

// ===== M2: every block on the same scale. A block (forums, top stories, papers) is fetched only when its share for
// this search x the best possible fit (1.0) could beat the worth of the last result on the first screen; that cutoff
// is the running median the server keeps from recent searches (median). No samples yet = fetch (that's how the
// first samples are measured). Info panel and answer card use boxAt from 0: they may go first, or further down.
const blockGo = (share, cut) => typeof share === "number" && (cut == null || share > cut);
// A block's share on the results' scale: the text share x how much better the block fits this search than a plain
// list of web pages (both rated in the same needs pass: needs b.web). null without the AI.
// Task 139 (c) ⚑ crossposts: one Reddit post shared to several subreddits has one title (and body) under different
// subreddit addresses; the Discussions box shows it once. Key = the title without its community wrapper ("r/x on
// Reddit:", ": r/x", "| Reddit", "- r/x"), lowercase words; or, for a short title, the snippet's first words.
const threadKey = (title, snippet) => {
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
const forumsAsked = (n) => {
  const b = n && n.b, nd = n && n.n;
  if (!b || typeof b.forums !== "number") return false;
  if (typeof b.web === "number" && b.forums >= b.web) return true;
  if (nd && typeof nd.people === "number") { const o = Object.entries(nd).filter(([k, v]) => k !== "people" && typeof v === "number"); return o.length > 0 && o.every(([, v]) => nd.people > v); }
  return false;
};
const blockShare = (fmt, b, kind) => (fmt && b && typeof b[kind] === "number" && b.web > 0 ? fmt.text * b[kind] / b.web : null);
// Product panel (M6): worth drawing only with something a plain result doesn't show (price, rating, release, specs)
const prodShow = (p) => !!(p && p.name && (p.price || p.rating || p.rel || (p.specs && p.specs.length >= 2)));
// What the results are about (v145 ⚑ "weather pgh" showed Pantnagar, India: "pgh" is also Pantnagar's airport code).
// The capitalised word most of the first result titles share (once per title), leaving out words that describe the
// kind of page (drop: the card's own words, e.g. Weather, Forecast, Hourly) and short ones. null = no clear subject.
const SUBJ_STOP = new Set("the and for with your from news updates official home page site today latest local current conditions maps map".split(" "));
const resultsSubject = (titles, drop) => {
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
const cardOff = (heading, arg, subject) => {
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
const aiSize = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (AI_STEPS.test(s)) return { k: "steps", lines: 8 };
  if (AI_MED.test(s)) return { k: "medium", lines: 5 };
  if (AI_SHORT.test(s)) return { k: "short", lines: 2 };
  return { k: "medium", lines: 5 };
};

// GENERATED by build.py from files/answers/NN-*.js (edit those, not this file) sha1:a2005310a047
// ----- answers/01-math.js: number formatting and the safe math parser (the import below is for files/answers.js, which build.py writes) -----
// ===== Answer card, local part (no network): math, units incl. cooking, tip / percent, date math, patterns =====
// answer(q, now) -> null, or { kind, label, value | title + href, detail, copy, swatch? }. Pure: the page draws it in
// the same pass that starts the search, so it never arrives late and needs no reserved space.
// Priority inside: exact pattern > calculation (spec: pattern > calculation > live > fact > snippet > AI).

// ----- Number formatting: headline rounded, exact value on the detail line -----
const NBSP = " ";
const MINUS = "−";
// Up to 6 significant digits on the headline ("about" values), thousands separators, "−" for negatives
const fmtNum = (x, sig = 6) => {
  if (!Number.isFinite(x)) return "";
  if (x === 0) return "0";
  const a = Math.abs(x);
  let s;
  if (a >= 1e15 || a < 1e-6) s = x.toExponential(Math.max(0, sig - 1)).replace(/\.?0+e/, "e").replace("e+", " × 10^").replace("e-", ` × 10^${MINUS}`);
  else {
    const digits = Math.max(0, sig - 1 - Math.floor(Math.log10(a)));
    s = Number(x.toFixed(Math.min(digits, 10))).toLocaleString("en-US", { maximumFractionDigits: Math.min(digits, 10) });
  }
  return s.replace(/^-/, MINUS);
};
// Exact-ish (15 significant digits, floating noise removed) for the detail line and for copying
const exact = (x) => { const r = Number(x.toPrecision(15)); return Math.abs(r) >= 1e15 || (r !== 0 && Math.abs(r) < 1e-6) ? String(r) : r.toLocaleString("en-US", { maximumFractionDigits: 12 }); };
const plain = (x) => String(Number(x.toPrecision(15)));
const num = (s) => Number(String(s).replace(/,(?=\d{3}\b)/g, ""));
const NUM = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?|\\.\\d+";

// ----- Math: a small safe parser (no eval). Radians, like a calculator. -----
const FUNCS = { sqrt: Math.sqrt, cbrt: Math.cbrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, ln: Math.log, log: Math.log10, log2: Math.log2, abs: Math.abs, exp: Math.exp, floor: Math.floor, ceil: Math.ceil, round: Math.round };
const CONSTS = { pi: Math.PI, "π": Math.PI, e: Math.E };
const tokenize = (src) => {
  const out = [];
  const re = new RegExp(`\\s*(?:(${NUM})|(\\*\\*|[-+*/^()!×÷−]|\\bx\\b)|([a-zπ][a-z0-9]*))`, "giy");
  let m, at = 0;
  const s = src.replace(/(\d)\s*x\s*(?=[\d(.])/gi, "$1*"); // "12 x 350"
  while (at < s.length) {
    re.lastIndex = at;
    m = re.exec(s);
    if (!m) { if (/^\s*$/.test(s.slice(at))) break; return null; }
    at = re.lastIndex;
    if (m[1]) out.push({ t: "n", v: num(m[1]) });
    else if (m[2]) out.push({ t: "o", v: { "×": "*", "÷": "/", "−": "-", "**": "^", x: "*", X: "*" }[m[2]] || m[2] });
    else { const w = m[3].toLowerCase(); if (w in FUNCS) out.push({ t: "f", v: w }); else if (w in CONSTS) out.push({ t: "n", v: CONSTS[w], c: w }); else return null; }
  }
  return out;
};
// expr := term (('+'|'-') term)* ; term := unary (('*'|'/') unary | implicit unary)* ; unary := '-' unary | power
// power := post ('^' unary)? ; post := atom '!'* ; atom := n | f atom | '(' expr ')'
const parse = (toks) => {
  let i = 0;
  const peek = () => toks[i], eat = (v) => (toks[i] && toks[i].t === "o" && toks[i].v === v ? (i++, true) : false);
  const atom = () => {
    const k = toks[i++];
    if (!k) throw 0;
    if (k.t === "n") return k.v;
    if (k.t === "f") { const a = eat("(") ? (() => { const v = expr(); if (!eat(")")) throw 0; return v; })() : unary(); return FUNCS[k.v](a); }
    if (k.t === "o" && k.v === "(") { const v = expr(); if (!eat(")")) throw 0; return v; }
    throw 0;
  };
  const fact = (n) => { if (!Number.isInteger(n) || n < 0 || n > 170) throw 0; let r = 1; for (let j = 2; j <= n; j++) r *= j; return r; };
  const post = () => { let v = atom(); while (eat("!")) v = fact(v); return v; };
  const power = () => { const b = post(); return eat("^") ? b ** unary() : b; };
  const unary = () => (eat("-") ? -unary() : eat("+") ? unary() : power());
  const term = () => {
    let v = unary();
    for (;;) {
      if (eat("*")) v *= unary();
      else if (eat("/")) { const d = unary(); if (d === 0) throw 0; v /= d; }
      else if (peek() && (peek().t === "n" || peek().t === "f" || (peek().t === "o" && peek().v === "("))) v *= unary(); // 2pi, 3(4+5)
      else return v;
    }
  };
  const expr = () => { let v = term(); for (;;) { if (eat("+")) v += term(); else if (eat("-")) v -= term(); else return v; } };
  const v = expr();
  if (i !== toks.length) throw 0;
  return v;
};
// Things that look like sums but aren't: phone numbers, dates, ZIP+4, course numbers, version numbers, ranges; a number
// with two dots anywhere is an address or a version, never a number ("10.0.0.0/8" read as 1000 ÷ 8, task 337)
const NOT_MATH = /^24\/7$|^\d{2}-\d{3}$|^\d{3}-\d{3}-\d{4}$|^\d{5}-\d{4}$|^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$|^\d+(?:\.\d+){2,}$|^\d+-\d+$|\d\.\d+\.\d/;
const calc = (q) => {
  const low = String(q).trim().toLowerCase(), asked = /^(?:what(?:'s| is)|whats|calculate|calc|compute|solve)\s/.test(low);
  let s = low.replace(/^(?:what(?:'s| is)|whats|calculate|calc|compute|solve)\s+/, "").replace(/\s*=\s*\??$|\?$/, "").trim();
  // task 240: number words between numbers ("45 times 12"); a bare "9/11" or "24/7" reads as a date or a ratio, not a sum
  s = s.replace(/(\d)\s+(?:times|multiplied by)\s+(?=[\d(])/g, "$1 * ").replace(/(\d)\s+plus\s+(?=[\d(])/g, "$1 + ").replace(/(\d)\s+minus\s+(?=[\d(])/g, "$1 - ").replace(/(\d)\s+divided by\s+(?=[\d(])/g, "$1 / ");
  if (!asked && /^\d{1,2}\s*\/\s*\d{1,2}$/.test(s)) return null;
  if (!s || s.length > 120 || NOT_MATH.test(s)) return null;
  const toks = tokenize(s);
  // Needs an operation: a bare number or word isn't a sum
  if (!toks || toks.length < 2 || !toks.some((k) => k.t === "f" || (k.t === "o" && k.v !== "(" && k.v !== ")") || k.c)) return null;
  if (toks.filter((k) => k.t === "n").length < 1) return null;
  let v;
  try { v = parse(toks); } catch { return null; }
  if (!Number.isFinite(v)) return null;
  // The sum as read: "12 × 350", "√" kept as the function name, π for pi, spaced operators
  const shown = toks.map((k, n) => {
    if (k.t === "n") return k.c ? (k.c === "e" ? "e" : "π") : exact(k.v);
    if (k.t === "f") return k.v;
    const o = { "*": " × ", "/": " ÷ ", "-": n === 0 || (toks[n - 1].t === "o" && toks[n - 1].v !== ")" && toks[n - 1].v !== "!") ? MINUS : ` ${MINUS} `, "+": " + " }[k.v];
    return o || k.v;
  }).join("").replace(/([a-z]\d*)(?=[\dπe])/g, "$1 ").replace(/(\d)(?=[π(a-z])/g, "$1").trim();
  return { kind: "calc", label: "Calculator", value: fmtNum(v, 10), detail: `${shown} = ${exact(v)}`, copy: plain(v) };
};

// ----- Balance a chemical equation (task 334): "balance h2+o2=h2o" -> 2H₂ + O₂ → 2H₂O. Pure math, nothing looked up:
// atoms counted per element (per letter when typed all lowercase, which keeps every real balance), the one integer
// solution of the counts' null space; none or more than one = no box.
const ONE_LETTER = /^[hbcnofpskvyiwu]+$/; // the elements written with one letter: lowercase input made of only these reads as capitals
const chemAtoms = (f, upper) => {
  const st = [{}];
  const re = upper ? /([A-Z][a-z]?)(\d*)|(\()|(\))(\d*)/g : /([a-z])(\d*)|(\()|(\))(\d*)/g;
  let m, last = 0;
  while ((m = re.exec(f))) {
    if (m.index !== last) return null;
    last = re.lastIndex;
    if (m[1]) { const t = st[st.length - 1]; t[m[1]] = (t[m[1]] || 0) + Number(m[2] || 1); }
    else if (m[3]) st.push({});
    else { if (st.length < 2) return null; const t = st.pop(), k = Number(m[5] || 1), u = st[st.length - 1]; for (const e in t) u[e] = (u[e] || 0) + t[e] * k; }
  }
  return last === f.length && st.length === 1 && Object.keys(st[0]).length ? st[0] : null;
};
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const balance = (q) => {
  const s0 = String(q || "").trim().replace(/[?!.]+$/, "");
  const lead = /^(?:balance|balancing|balanced)(?: the)?(?: (?:chemical )?equation)?:? /i.exec(s0);
  const s = lead ? s0.slice(lead[0].length) : s0;
  if (s.length > 80 || !/^[A-Za-z0-9()+ ]+(?:=|->|→|=>)[A-Za-z0-9()+ ]+$/.test(s)) return null;
  const [l, r] = s.split(/=>|->|→|=/).map((x) => x.split("+").map((y) => y.trim().replace(/^\d+\s*/, "")));
  const all = [...l, ...r];
  if (all.some((x) => !x || !/[A-Za-z]/.test(x)) || all.length < 3 || all.length > 8) return null;
  if (!lead && !all.some((x) => /\d/.test(x))) return null; // "a+b=c" is algebra
  const upper = all.some((x) => /[A-Z]/.test(x));
  const atoms = all.map((x) => chemAtoms(x, upper));
  if (atoms.some((a) => !a) || new Set(all.map((x) => x.toLowerCase())).size < all.length) return null;
  const els = [...new Set(atoms.flatMap((a) => Object.keys(a)))];
  if (!els.every((e) => atoms.slice(0, l.length).some((a) => a[e]) && atoms.slice(l.length).some((a) => a[e]))) return null;
  // rows = elements, columns = species (products negative); reduced row echelon form in fractions [num, den]
  const n = all.length, M = els.map((e) => atoms.map((a, i) => (a[e] || 0) * (i < l.length ? 1 : -1)));
  const piv = [];
  let row = 0;
  for (let c = 0; c < n && row < M.length; c++) {
    const p = M.findIndex((x, i) => i >= row && Math.abs(x[c]) > 1e-9);
    if (p < 0) continue;
    [M[row], M[p]] = [M[p], M[row]];
    const d = M[row][c];
    M[row] = M[row].map((x) => x / d);
    for (let i = 0; i < M.length; i++) if (i !== row && Math.abs(M[i][c]) > 1e-9) { const f = M[i][c]; M[i] = M[i].map((x, j) => x - f * M[row][j]); }
    piv.push(c); row++;
  }
  const free = [...Array(n).keys()].filter((c) => !piv.includes(c));
  if (free.length !== 1) return null;
  const x = Array(n).fill(0);
  x[free[0]] = 1;
  piv.forEach((c, i) => { x[c] = -M[i][free[0]]; });
  if (x.some((v) => !(v > 1e-9))) return null;
  // smallest whole numbers
  let k = 0;
  for (let t = 1; t <= 1000 && !k; t++) if (x.every((v) => Math.abs(v * t - Math.round(v * t)) < 1e-6)) k = t;
  if (!k) return null;
  let co = x.map((v) => Math.round(v * k));
  const g = co.reduce(gcd);
  co = co.map((v) => v / g);
  const shown = (f) => (!upper && ONE_LETTER.test(f.replace(/[\d()]/g, "")) ? f.toUpperCase() : f);
  const sub = (f) => shown(f).replace(/(?<=[A-Za-z)])\d+/g, (d) => [...d].map((c) => "₀₁₂₃₄₅₆₇₈₉"[c]).join(""));
  const side = (xs, o) => xs.map((f, i) => `${co[o + i] > 1 ? co[o + i] : ""}${sub(f)}`).join(" + ");
  const value = `${side(l, 0)} → ${side(r, l.length)}`;
  return { kind: "calc", label: "Balanced equation", value, detail: `coefficients ${co.join(", ")}`, copy: value };
};
// ----- answers/02-units.js: units incl. cooking, the converter's names and rule line -----
// ----- Units (incl. cooking). Factor = size of one unit in the base unit of its kind. -----
const U = {};
// Converter card names (Round 5 5.1.5): "inches" / "inch" for the head and the "12 inches =" line, from the word list
const longest = (a) => a.reduce((x, y) => (y.length > x.length ? y : x), "");
const unit = (kind, factor, names, show) => {
  const words = names.filter((n) => /^[a-z][a-z ]{2,}$/.test(n));
  const one = longest(words.filter((n) => !/s$/.test(n))) || show || names[0];
  const many = longest(words.filter((n) => /s$/.test(n) || n === "feet")) || one;
  const u = { kind, factor, show: show || names[0], one, many, names };
  for (const n of names) U[n] = u;
};
// The word the converter card's pickers and redo use for a unit: its short name when that leads back to it ("kN" is
// also knots' "kn", so kilonewtons use "kilonewton")
const ukey = (u) => (U[u.show.toLowerCase()] === u ? u.show.toLowerCase() : u.names[0]);
// length (m)
unit("len", 1e-3, ["mm", "millimeter", "millimeters", "millimetre", "millimetres"]);
unit("len", 1e-2, ["cm", "centimeter", "centimeters", "centimetre", "centimetres"]);
unit("len", 1, ["m", "meter", "meters", "metre", "metres"]);
unit("len", 1e3, ["km", "kilometer", "kilometers", "kilometre", "kilometres"]);
unit("len", 0.0254, ["in", "inch", "inches", "\""], "in");
unit("len", 0.3048, ["ft", "foot", "feet", "'"], "ft");
unit("len", 0.9144, ["yd", "yard", "yards"]);
unit("len", 1609.344, ["mi", "mile", "miles"]);
unit("len", 1852, ["nmi", "nautical mile", "nautical miles"]);
// mass (kg)
unit("mass", 1e-6, ["mg", "milligram", "milligrams"]);
unit("mass", 1e-3, ["g", "gram", "grams"]);
unit("mass", 1, ["kg", "kilogram", "kilograms", "kilo", "kilos"]);
unit("mass", 0.028349523125, ["oz", "ounce", "ounces"]);
unit("mass", 0.45359237, ["lb", "lbs", "pound", "pounds"]);
unit("mass", 6.35029318, ["st", "stone", "stones"]);
unit("mass", 1000, ["t", "tonne", "tonnes", "metric ton", "metric tons"]);
// volume (L) — US customary for cups/spoons/fl oz/pints/quarts/gallons (searches here are US)
unit("vol", 1e-3, ["ml", "milliliter", "milliliters", "millilitre", "millilitres"]);
unit("vol", 1, ["l", "liter", "liters", "litre", "litres"]);
unit("vol", 0.00492892159375, ["tsp", "teaspoon", "teaspoons"]);
unit("vol", 0.01478676478125, ["tbsp", "tablespoon", "tablespoons"]);
unit("vol", 0.0295735295625, ["fl oz", "fluid ounce", "fluid ounces", "floz"]);
unit("vol", 0.2365882365, ["cup", "cups", "c"]);
unit("vol", 0.473176473, ["pt", "pint", "pints"]);
unit("vol", 0.946352946, ["qt", "quart", "quarts"]);
unit("vol", 3.785411784, ["gal", "gallon", "gallons"]);
// speed (m/s)
unit("speed", 1 / 3.6, ["km/h", "kph", "kmh", "kilometers per hour"]);
unit("speed", 0.44704, ["mph", "miles per hour"]);
unit("speed", 1, ["m/s", "meters per second"]);
unit("speed", 1852 / 3600, ["knot", "knots", "kn"]);
// area (m²)
unit("area", 1, ["m2", "m²", "sq m", "square meter", "square meters"]);
unit("area", 0.09290304, ["ft2", "ft²", "sq ft", "square foot", "square feet"]);
unit("area", 4046.8564224, ["acre", "acres"]);
unit("area", 1e4, ["ha", "hectare", "hectares"]);
unit("area", 1e6, ["km2", "km²", "sq km", "square kilometer", "square kilometers"]);
unit("area", 2589988.110336, ["mi2", "mi²", "sq mi", "square mile", "square miles"]);
// data (bytes; decimal and binary as named)
unit("data", 1, ["b", "byte", "bytes"], "B");
unit("data", 1e3, ["kb", "kilobyte", "kilobytes"], "KB");
unit("data", 1e6, ["mb", "megabyte", "megabytes"], "MB");
unit("data", 1e9, ["gb", "gigabyte", "gigabytes"], "GB");
unit("data", 1e12, ["tb", "terabyte", "terabytes"], "TB");
unit("data", 1024, ["kib", "kibibyte", "kibibytes"], "KiB");
unit("data", 1024 ** 2, ["mib", "mebibyte", "mebibytes"], "MiB");
unit("data", 1024 ** 3, ["gib", "gibibyte", "gibibytes"], "GiB");
unit("data", 1024 ** 4, ["tib", "tebibyte", "tebibytes"], "TiB");
// time (s)
unit("time", 1, ["s", "sec", "secs", "second", "seconds"]);
unit("time", 60, ["min", "mins", "minute", "minutes"]);
unit("time", 3600, ["h", "hr", "hrs", "hour", "hours"]);
unit("time", 86400, ["day", "days"]);
unit("time", 604800, ["week", "weeks", "wk", "wks"]);
unit("time", 31557600, ["year", "years", "yr", "yrs"]); // Julian year (365.25 days)
// Task 331: the other families Google converts. Each factor is a definition (SI, NIST SP 811), not a looked-up fact.
// energy (J)
unit("energy", 1, ["j", "joule", "joules"], "J");
unit("energy", 1e3, ["kj", "kilojoule", "kilojoules"], "kJ");
unit("energy", 1e6, ["mj", "megajoule", "megajoules"], "MJ");
unit("energy", 4.184, ["cal", "calorie", "calories", "small calorie"], "cal");
unit("energy", 4184, ["kcal", "kilocalorie", "kilocalories", "food calorie", "food calories"], "kcal");
unit("energy", 3600, ["wh", "watt hour", "watt hours", "watt-hour", "watt-hours"], "Wh");
unit("energy", 3.6e6, ["kwh", "kilowatt hour", "kilowatt hours", "kilowatt-hour", "kilowatt-hours"], "kWh");
unit("energy", 3.6e9, ["mwh", "megawatt hour", "megawatt hours"], "MWh");
unit("energy", 1055.05585262, ["btu", "btus", "british thermal unit", "british thermal units"], "BTU");
unit("energy", 105505585.262, ["therm", "therms"], "therm");
unit("energy", 1.602176634e-19, ["ev", "electronvolt", "electronvolts", "electron volt", "electron volts"], "eV");
unit("energy", 1.3558179483314004, ["ft-lb", "ft lb", "ft-lbf", "ft·lbf", "foot-pound", "foot-pounds", "foot pound", "foot pounds"], "ft·lbf");
// power (W)
unit("power", 1, ["w", "watt", "watts"], "W");
unit("power", 1e3, ["kw", "kilowatt", "kilowatts"], "kW");
unit("power", 1e6, ["megawatt", "megawatts"], "MW");
unit("power", 745.69987158227022, ["hp", "horsepower", "bhp"], "hp");
unit("power", 735.49875, ["ps", "metric horsepower", "metric hp"], "PS");
unit("power", 1055.05585262 / 3600, ["btu/h", "btu/hr", "btuh", "btu per hour"], "BTU/h");
// pressure (Pa)
unit("press", 1, ["pa", "pascal", "pascals"], "Pa");
unit("press", 1e3, ["kpa", "kilopascal", "kilopascals"], "kPa");
unit("press", 1e6, ["mpa", "megapascal", "megapascals"], "MPa");
unit("press", 100, ["hpa", "hectopascal", "hectopascals"], "hPa");
unit("press", 1e5, ["bar", "bars"], "bar");
unit("press", 100, ["mbar", "millibar", "millibars"], "mbar");
unit("press", 6894.757293168361, ["psi", "pounds per square inch"], "psi");
unit("press", 101325, ["atm", "atmosphere", "atmospheres"], "atm");
unit("press", 133.322387415, ["mmhg", "millimeters of mercury"], "mmHg");
unit("press", 3386.389, ["inhg", "inches of mercury"], "inHg");
unit("press", 101325 / 760, ["torr"], "Torr");
// force (N)
unit("force", 1, ["n", "newton", "newtons"], "N");
unit("force", 1e3, ["kilonewton", "kilonewtons"], "kN");
unit("force", 4.4482216152605, ["lbf", "pound-force", "pounds-force", "pound force", "pounds force"], "lbf");
unit("force", 9.80665, ["kgf", "kilogram-force", "kilograms-force", "kilogram force", "kilopond"], "kgf");
unit("force", 1e-5, ["dyn", "dyne", "dynes"], "dyn");
// frequency (Hz)
unit("freq", 1, ["hz", "hertz"], "Hz");
unit("freq", 1e3, ["khz", "kilohertz"], "kHz");
unit("freq", 1e6, ["mhz", "megahertz"], "MHz");
unit("freq", 1e9, ["ghz", "gigahertz"], "GHz");
unit("freq", 1 / 60, ["rpm", "revolutions per minute"], "rpm");
// angle (degrees); "90 degrees" stays an angle unless c/f/k follows (convert() below)
unit("angle", 1, ["deg", "degree", "degrees", "°"], "°");
unit("angle", 180 / Math.PI, ["rad", "radian", "radians"], "rad");
unit("angle", 0.9, ["grad", "grads", "gradian", "gradians", "gon"], "grad");
unit("angle", 1 / 60, ["arcmin", "arcminute", "arcminutes", "minute of arc", "minutes of arc"], "arcmin");
unit("angle", 1 / 3600, ["arcsec", "arcsecond", "arcseconds", "second of arc", "seconds of arc"], "arcsec");
unit("angle", 360, ["turn", "turns", "revolution", "revolutions"], "turn");
// fuel economy (km per litre); L/100 km is the inverse kind (inv), worked out apart in convert()
unit("fuel", 1, ["km/l", "kmpl", "kilometers per liter", "kilometres per litre"], "km/L");
unit("fuel", 1.609344 / 3.785411784, ["mpg", "us mpg", "mpg us", "miles per gallon"], "mpg");
unit("fuel", 1.609344 / 4.54609, ["uk mpg", "mpg uk", "mpg (uk)", "imperial mpg", "mpg imperial"], "mpg (UK)");
unit("fuel", 100, ["l/100km", "l/100 km", "liters per 100 km", "litres per 100 km", "liters per 100 kilometers", "litres per 100 kilometres"], "L/100 km");
U["l/100km"].inv = true;
// data rate (bits per second; "mbps" = megabits, "mb/s" = megabytes, as Google reads them)
unit("rate", 1, ["bps", "bit/s", "bits per second"], "bps");
unit("rate", 1e3, ["kbps", "kbit/s", "kilobits per second"], "kbps");
unit("rate", 1e6, ["mbps", "mbit/s", "megabits per second"], "Mbps");
unit("rate", 1e9, ["gbps", "gbit/s", "gigabits per second"], "Gbps");
unit("rate", 8, ["b/s", "bytes per second"], "B/s");
unit("rate", 8e3, ["kb/s", "kilobytes per second"], "KB/s");
unit("rate", 8e6, ["mb/s", "megabytes per second"], "MB/s");
unit("rate", 8e9, ["gb/s", "gigabytes per second"], "GB/s");
// electric: potential (V), current (A), charge (C), resistance (Ω)
unit("volt", 1, ["v", "volt", "volts"], "V");
unit("volt", 1e-3, ["mv", "millivolt", "millivolts"], "mV");
unit("volt", 1e3, ["kv", "kilovolt", "kilovolts"], "kV");
unit("amp", 1, ["amp", "amps", "ampere", "amperes"], "A");
unit("amp", 1e-3, ["ma", "milliamp", "milliamps", "milliampere", "milliamperes"], "mA");
unit("charge", 1, ["coulomb", "coulombs"], "C");
unit("charge", 3.6, ["mah", "milliamp hour", "milliamp hours", "milliampere hour", "milliampere hours"], "mAh");
unit("charge", 3600, ["ah", "amp hour", "amp hours", "ampere hour", "ampere hours"], "Ah");
unit("ohm", 1, ["ohm", "ohms", "ω"], "Ω");
unit("ohm", 1e3, ["kohm", "kohms", "kiloohm", "kiloohms", "kω"], "kΩ");
unit("ohm", 1e6, ["megaohm", "megaohms", "megohm", "megohms", "mω"], "MΩ");
// light: illuminance (lux)
unit("lux", 1, ["lx", "lux"], "lx");
unit("lux", 10.763910416709722, ["fc", "foot-candle", "foot-candles", "footcandle", "footcandles", "foot candle", "foot candles"], "fc");
// radiation: dose (Sv), absorbed dose (Gy), activity (Bq)
unit("dose", 1, ["sv", "sievert", "sieverts"], "Sv");
unit("dose", 1e-3, ["msv", "millisievert", "millisieverts"], "mSv");
unit("dose", 1e-6, ["µsv", "μsv", "usv", "microsievert", "microsieverts"], "µSv");
unit("dose", 1e-2, ["rem", "rems"], "rem");
unit("dose", 1e-5, ["mrem", "millirem", "millirems"], "mrem");
unit("gray", 1, ["gy", "gray", "grays"], "Gy");
unit("gray", 1e-3, ["mgy", "milligray", "milligrays"], "mGy");
unit("activ", 1, ["bq", "becquerel", "becquerels"], "Bq");
unit("activ", 3.7e10, ["ci", "curie", "curies"], "Ci");
unit("activ", 3.7e7, ["mci", "millicurie", "millicuries"], "mCi");
// Fun units (Google's): sizes by definition or rulebook. Football field = the 100-yard playing field; Olympic pool =
// FINA's minimum 50 × 25 × 2 m; cricket pitch = 22 yards; smoot = Oliver Smoot's 5 ft 7 in.
unit("len", 42195, ["marathon", "marathons"], "marathon");
unit("len", 21097.5, ["half marathon", "half marathons"], "half marathon");
unit("len", 91.44, ["football field", "football fields", "american football field", "american football fields"], "football field");
unit("len", 20.1168, ["cricket pitch", "cricket pitches"], "cricket pitch");
unit("len", 1.7018, ["smoot", "smoots"], "smoot");
unit("vol", 2.5e6, ["olympic pool", "olympic pools", "olympic swimming pool", "olympic swimming pools", "olympic-size pool", "olympic-size swimming pool"], "Olympic pool");
// counts ("a dozen" = 12)
unit("count", 1, ["units", "unit", "items", "item"], "units");
unit("count", 2, ["pair", "pairs"], "pair");
unit("count", 12, ["dozen", "dozens"], "dozen");
unit("count", 13, ["baker's dozen", "bakers dozen", "baker’s dozen"], "baker's dozen");
unit("count", 20, ["score", "scores"], "score");
unit("count", 144, ["gross"], "gross");
unit("count", 1728, ["great gross"], "great gross");
unit("count", 1e100, ["googol", "googols"], "googol");
// temperature: handled apart (offsets)
const TEMP = { c: "C", "°c": "C", celsius: "C", f: "F", "°f": "F", fahrenheit: "F", k: "K", kelvin: "K", kelvins: "K" };
const toK = (v, u) => (u === "C" ? v + 273.15 : u === "F" ? (v - 32) * 5 / 9 + 273.15 : v);
const fromK = (k, u) => (u === "C" ? k - 273.15 : u === "F" ? (k - 273.15) * 9 / 5 + 32 : k);
// Cooking: grams in one US cup (King Arthur's ingredient weight chart values for the common ones)
const CUP_G = { flour: 120, "all-purpose flour": 120, "all purpose flour": 120, "bread flour": 120, sugar: 198, "granulated sugar": 198, "white sugar": 198, "brown sugar": 213, "powdered sugar": 113, "icing sugar": 113, butter: 227, water: 236.6, milk: 227, rice: 191, oats: 89, "rolled oats": 89, honey: 336, "maple syrup": 312, oil: 198, "vegetable oil": 198, "olive oil": 200, cocoa: 84, "cocoa powder": 84, salt: 288, "chocolate chips": 170, yogurt: 227, cornstarch: 112 };
const unitShow = (u, v) => {
  const one = Math.abs(v) === 1;
  const n = { in: "in", ft: "ft", cup: one ? "cup" : "cups", tsp: "tsp", tbsp: "tbsp", "fl oz": "fl oz", pt: one ? "pint" : "pints", qt: one ? "quart" : "quarts", gal: one ? "gallon" : "gallons", day: one ? "day" : "days", week: one ? "week" : "weeks", year: one ? "year" : "years", acre: one ? "acre" : "acres", knot: one ? "knot" : "knots", stone: "st" }[u.show];
  return u.show === "units" ? "" : n || u.show; // counts: "a dozen" = "12", not "12 units"
};
const UNIT_NAMES = Object.keys(U).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\/"']/g, "\\$&")).join("|");
const TEMP_NAMES = "°c|°f|celsius|fahrenheit|kelvins?|c|f|k";
const ING = Object.keys(CUP_G).sort((a, b) => b.length - a.length).join("|");
const UNIT_RE = new RegExp(`^(?:convert\\s+|how many\\s+(${UNIT_NAMES})\\s+(?:are\\s+)?in\\s+)?(-?${NUM})\\s*(${UNIT_NAMES}|${TEMP_NAMES})(?:\\s+(?:of\\s+)?(${ING}))?(?:\\s+(?:to|in|into|as|=)\\s+(${UNIT_NAMES}|${TEMP_NAMES}))?\\s*\\??$`, "i");
const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const TEMP_FULL = { C: ["degree Celsius", "degrees Celsius", "Celsius"], F: ["degree Fahrenheit", "degrees Fahrenheit", "Fahrenheit"], K: ["kelvin", "kelvins", "Kelvin"] };
const TEMP_RULE = { CF: "°F = °C × 9/5 + 32", FC: "°C = (°F − 32) × 5/9", CK: "K = °C + 273.15", KC: "°C = K − 273.15", FK: "K = (°F − 32) × 5/9 + 273.15", KF: "°F = (K − 273.15) × 9/5 + 32" };
// Converter card (Round 5 5.1.5, task 85): every unit answer also carries cv = what the card draws and edits on the
// device: head "Inches to centimeters", lead "12 inches =", the rule line "1 in = 2.54 cm", and the keys to redo it.
const cvRule = (a, b) => {
  // Task 331: fuel economy across the inverse kind: "L/100 km = 235.215 ÷ mpg"
  if (!!a.inv !== !!b.inv) return `${b.show} = ${fmtNum(a.inv ? a.factor / b.factor : b.factor / a.factor, 6)} ÷ ${a.show}`;
  return `${withU("1", a, 1)} = ${withU(fmtNum(a.factor / b.factor, 6), b, a.factor / b.factor)}`;
};
// A number with its unit: "12 in", "90°" (no space before a degree sign), "12" (counts)
const withU = (n, u, v) => { const t = unitShow(u, v); return !t ? n : t === "°" ? `${n}°` : `${n} ${t}`; };
const unitVal = (r, u, sig) => withU(fmtNum(r, sig), u, r);
// The units a converter's pickers offer: the same kind (cooking: volume and mass), one entry per unit
const cvUnits = (kind) => {
  if (kind === "temp") return ["C", "F", "K"].map((k) => ({ k: k.toLowerCase(), n: TEMP_FULL[k][2] }));
  const seen = new Set(), out = [];
  for (const u of Object.values(U)) if ((kind === "cook" ? u.kind === "vol" || u.kind === "mass" : u.kind === kind) && !seen.has(u)) { seen.add(u); out.push({ k: ukey(u), n: cap1(u.many) }); }
  return out;
};
const convert = (q) => {
  // "degrees" is a temperature only before c/f/k ("350 degrees f"); "90 degrees in radians" is an angle (task 331)
  let s = String(q).trim().toLowerCase().replace(/\s+/g, " ").replace(/’/g, "'").replace(/degrees?\s+(?=(?:c|f|k|celsius|fahrenheit|kelvins?)\b)/g, "°").replace(/^(how many \S+ (?:in|to)) an? (?=[a-z])/, "$1 1 "); // task 240: "how many ml in a cup"
  // Task 331: a unit without an amount is one of it: "marathon in km", "an olympic pool in liters", "a dozen"
  let bare = false;
  if (!/^(?:convert |how many |[\d.-])/.test(s)) { const t = s.replace(/^(?:what is |what's |how much is |how many is )?(?:an? |one )?/, "1 "); if (t !== s) bare = true; s = t; }
  const m = UNIT_RE.exec(s);
  if (!m) return null;
  const v = num(m[2]);
  let from = m[3], to = m[5] || m[1], ing = m[4];
  if (!to && bare && U[from] && U[from].kind === "count" && U[from].factor > 2 && /^(?:what is |what's |how much is |how many is )?(?:an? |one )/.test(String(q).trim().toLowerCase())) to = "units"; // "a dozen" alone = 12
  if (!to) return null; // "5 km" alone: not asked
  if (TEMP[from] && TEMP[to]) {
    const a = TEMP[from], b = TEMP[to];
    if (a === b) return null;
    const r = fromK(toK(v, a), b);
    if (b === "K" && r < 0) return null;
    const value = `${fmtNum(r, 4)}${a === "K" || b === "K" ? NBSP : ""}${b === "K" ? "K" : `°${b}`}`;
    return { kind: "unit", label: "Unit converter", value, detail: `${exact(v)}${a === "K" ? " K" : ` °${a}`} = ${exact(r)}${b === "K" ? " K" : ` °${b}`}`, copy: plain(r),
      cv: { head: `${TEMP_FULL[a][2]} to ${TEMP_FULL[b][2]}`, n: plain(v), lead: TEMP_FULL[a][Math.abs(v) === 1 ? 0 : 1], value, rule: TEMP_RULE[a + b], from: a.toLowerCase(), to: b.toLowerCase(), set: "temp", src: "" } };
  }
  const a = U[from], b = U[to];
  if (!a || !b) return null;
  // Cooking: cups/spoons <-> grams/ounces of a named ingredient
  if (a.kind !== b.kind) {
    const g = ing && CUP_G[ing];
    if (!g || !((a.kind === "vol" && b.kind === "mass") || (a.kind === "mass" && b.kind === "vol"))) return null;
    const perL = g / 1000 / U.cup.factor; // kg per litre
    const r = a.kind === "vol" ? (v * a.factor * perL) / b.factor : (v * a.factor / perL) / b.factor;
    const value = `${fmtNum(r, 3)} ${unitShow(b, r)}`;
    return { kind: "unit", label: `Cooking · ${ing}`, value, detail: `${exact(v)} ${unitShow(a, v)} ${ing} ≈ ${exact(Number(r.toPrecision(4)))} ${unitShow(b, r)} · 1 cup = ${g} g`, copy: plain(Number(r.toPrecision(4))),
      cv: { head: `${cap1(a.many)} of ${ing} to ${b.many}`, n: plain(v), lead: `${Math.abs(v) === 1 ? a.one : a.many} of ${ing}`, value, rule: `1 cup of ${ing} ≈ ${g} g`, from: ukey(a), to: ukey(b), ing, set: "cook", src: "" } };
  }
  if (a === b) return null;
  // Fuel economy: L/100 km is the inverse of km/L, so the sum goes through km per litre (task 331)
  const base = a.inv ? (v ? a.factor / v : NaN) : v * a.factor, r = b.inv ? b.factor / base : base / b.factor;
  if (!Number.isFinite(r)) return null;
  const value = unitVal(r, b, 6);
  return { kind: "unit", label: "Unit converter", value, detail: `${withU(exact(v), a, v)} = ${withU(exact(r), b, r)}`, copy: plain(r),
    cv: { head: `${cap1(a.many)} to ${b.many}`, n: plain(v), lead: Math.abs(v) === 1 ? a.one : a.many, value, rule: cvRule(a, b), from: ukey(a), to: ukey(b), set: a.kind, src: "" } };
};


// ----- Task 331: oven gas marks, paper sizes, tire sizes: worked out from their definitions, nothing stored -----
// Gas mark n (1-10) = 250 °F + 25 °F × n; ½ = 250 °F, ¼ = 225 °F (the British standard's scale). A temperature
// gets the nearest mark; a mark gets its °F and °C.
const GAS_T = "°c|°f|c|f|celsius|fahrenheit|degrees c|degrees f|degrees celsius|degrees fahrenheit";
const GAS_TO = new RegExp(`^(${NUM}) ?(${GAS_T}) (?:in|to|as|into|=) gas(?: mark)? ?\\??$`);
const GAS_FROM = new RegExp(`^gas(?: mark)? ?(\\d{1,2}|1/4|1/2|¼|½) (?:in|to|as|into|=) (${GAS_T}) ?\\??$`);
const gasMark = (f) => (f < 212 || f > 537.5 ? "" : f < 237.5 ? "¼" : f < 262.5 ? "½" : String(Math.round((f - 250) / 25)));
const ovenGas = (q) => {
  const s = String(q).trim().toLowerCase().replace(/\s+/g, " ");
  let m = GAS_TO.exec(s);
  if (m) {
    const c = /c/.test(m[2].replace(/^degrees /, "")), v = num(m[1]), f = c ? v * 9 / 5 + 32 : v, g = gasMark(f);
    if (!g) return null;
    return { kind: "unit", label: "Oven temperature", value: `Gas mark ${g}`, detail: `${exact(v)} °${c ? "C" : "F"}${c ? ` = ${fmtNum(f, 4)} °F` : ""} · gas mark n = 250 °F + 25 °F × n`, copy: g };
  }
  m = GAS_FROM.exec(s);
  if (!m) return null;
  const g = { "1/4": 0.25, "¼": 0.25, "1/2": 0.5, "½": 0.5 }[m[1]] ?? Number(m[1]);
  if (!(g > 0 && g <= 10)) return null;
  const f = g < 1 ? 200 + 100 * g : 250 + 25 * g, cel = (f - 32) * 5 / 9, toC = /c/.test(m[2].replace(/^degrees /, ""));
  const value = toC ? `${Math.round(cel)} °C` : `${f} °F`;
  return { kind: "unit", label: "Oven temperature", value, detail: `Gas mark ${m[1].replace("1/4", "¼").replace("1/2", "½")} = ${f} °F = ${fmtNum(cel, 4)} °C`, copy: value.replace(/ °[CF]$/, "") };
};
// Paper: ISO 216 A/B and ISO 269 C sizes from the rule (n = 0 has the given area, each next size halves the long side,
// rounded down to the mm), and the US sizes by their inch definitions
const ISO0 = { a: [841, 1189], b: [1000, 1414], c: [917, 1297] };
const US_PAPER = { letter: [8.5, 11, "US Letter"], "us letter": [8.5, 11, "US Letter"], legal: [8.5, 14, "US Legal"], "us legal": [8.5, 14, "US Legal"], tabloid: [11, 17, "Tabloid"], ledger: [11, 17, "Ledger"], "half letter": [5.5, 8.5, "Half Letter"], executive: [7.25, 10.5, "Executive"] };
const PAPER_RE = /^(?:(?:what is |what's )?(?:the )?)?(?:([abc])(\d{1,2})|(us letter|us legal|letter|legal|tabloid|ledger|half letter|executive))(?: paper)?(?: size| dimensions)?(?: paper)?\s+(?:in|to|into)\s+(mm|millimeters|millimetres|cm|centimeters|centimetres|in|inch|inches)\s*\??$/;
const paperSize = (q) => {
  const m = PAPER_RE.exec(String(q).trim().toLowerCase().replace(/\s+/g, " "));
  if (!m) return null;
  let wmm, hmm, name, src;
  if (m[1]) {
    const n = Number(m[2]);
    if (n > 10) return null;
    [wmm, hmm] = ISO0[m[1]];
    for (let i = 0; i < n; i++) [wmm, hmm] = [Math.floor(hmm / 2), wmm];
    name = `${m[1].toUpperCase()}${n}`; src = m[1] === "c" ? "ISO 269" : "ISO 216";
  } else {
    const p = US_PAPER[m[3]];
    wmm = p[0] * 25.4; hmm = p[1] * 25.4; name = p[2]; src = `${p[0]} × ${p[1]} in`;
  }
  const to = m[4].startsWith("mm") || m[4].startsWith("milli") ? "mm" : m[4].startsWith("c") ? "cm" : "in";
  const f = (x) => (to === "mm" ? fmtNum(x, 5) : to === "cm" ? fmtNum(x / 10, 4) : fmtNum(Math.round((x / 25.4) * 100) / 100, 5));
  const value = `${f(wmm)} × ${f(hmm)} ${to}`;
  return { kind: "unit", label: `Paper size · ${name}`, value, detail: m[1] ? `${name} = ${wmm} × ${hmm} mm · ${src}` : `${name} = ${src} = ${fmtNum(wmm, 5)} × ${fmtNum(hmm, 5)} mm`, copy: value };
};
// Tire size "225/45R17": width mm / sidewall as % of width / rim inches -> overall diameter = rim + 2 sidewalls
const TIRE_RE = /^(?:p|lt)?(\d{3})\/(\d{2})\s*-?z?r\s*-?(\d{2}(?:\.5)?)(?:\s+\d{2,3}[a-z])?(?:\s+tires?)?(?:\s+(?:tire\s+)?(?:size|diameter|height|dimensions))?\s+(?:in|to|into)\s+(inches|inch|in|mm|millimeters|cm)\s*\??$/;
const tireSize = (q) => {
  const m = TIRE_RE.exec(String(q).trim().toLowerCase().replace(/\s+/g, " "));
  if (!m) return null;
  const w = Number(m[1]), ar = Number(m[2]), rim = Number(m[3]);
  if (w < 100 || w > 400 || ar < 20 || ar > 95 || rim < 10 || rim > 30) return null;
  const side = (w * ar) / 100, dia = rim * 25.4 + 2 * side;
  const inch = m[4].startsWith("in"), cm = m[4] === "cm";
  const L = (mm) => (inch ? `${(mm / 25.4).toFixed(2)} in` : cm ? `${fmtNum(mm / 10, 4)} cm` : `${fmtNum(mm, 4)} mm`);
  const name = `${w}/${ar}R${m[3]}`;
  return { kind: "unit", label: `Tire size · ${name}`, value: `${L(dia)} tall`, detail: `Diameter ${L(dia)} · width ${L(w)} · sidewall ${L(side)} · rim ${L(rim * 25.4)} · circumference ${L(dia * Math.PI)}`, copy: L(dia).replace(/ \w+$/, "") };
};
// ----- answers/03-dates.js: tip / percent and date math -----
// ----- Tip / percent -----
const percent = (q) => {
  const s = String(q).trim().toLowerCase().replace(/\s+/g, " ").replace(/\?$/, "").replace(/^what(?:'s| is) /, "").replace(/\$/g, "");
  let m;
  const P = `(${NUM})\\s*(?:%|percent)`;
  // "20% tip on 45.50", "tip 18% of 62", "15% tip for 80"
  if ((m = new RegExp(`^(?:tip (?:of )?)?${P}(?: tip)? (?:on|of|for) (${NUM})$`).exec(s)) && /tip/.test(s)) {
    const p = num(m[1]), b = num(m[2]), t = b * p / 100;
    return { kind: "percent", label: "Tip", value: `$${t.toFixed(2)}`, detail: `${exact(p)}% of $${b.toFixed(2)} · total $${(b + t).toFixed(2)}`, copy: t.toFixed(2) };
  }
  // "15% of 200"
  if ((m = new RegExp(`^${P} of (${NUM})$`).exec(s))) {
    const p = num(m[1]), b = num(m[2]), r = b * p / 100;
    return { kind: "percent", label: "Percent", value: fmtNum(r, 8), detail: `${exact(p)}% of ${exact(b)} = ${exact(r)}`, copy: plain(r) };
  }
  // "30 is what percent of 120", "30 out of 120 as a percent"
  if ((m = new RegExp(`^(${NUM}) (?:is what (?:%|percent) of|out of|of) (${NUM})(?: (?:as a |in )?(?:%|percent(?:age)?))?$`).exec(s)) && /percent|%/.test(s)) {
    const a = num(m[1]), b = num(m[2]);
    if (!b) return null;
    const r = a / b * 100;
    return { kind: "percent", label: "Percent", value: `${fmtNum(r, 4)}%`, detail: `${exact(a)} ÷ ${exact(b)} = ${exact(r)}%`, copy: plain(r) };
  }
  // "percent change from 80 to 100", "% increase from 50 to 65"
  if ((m = new RegExp(`^(?:%|percent(?:age)?) (?:change|increase|decrease|difference) from (${NUM}) to (${NUM})$`).exec(s))) {
    const a = num(m[1]), b = num(m[2]);
    if (!a) return null;
    const r = (b - a) / a * 100;
    return { kind: "percent", label: "Percent change", value: `${r > 0 ? "+" : ""}${fmtNum(r, 4)}%`, detail: `${exact(a)} → ${exact(b)} = ${exact(r)}%`, copy: plain(r) };
  }
  return null;
};

// ----- Date math (local calendar days) -----
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MON_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const monIdx = (s) => MONTHS.findIndex((x) => x.startsWith(s.slice(0, 3)));
const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const nthWeekday = (y, m, wd, n) => { const d = new Date(y, m, 1); d.setDate(1 + ((wd - d.getDay() + 7) % 7) + (n - 1) * 7); return d; };
const easter = (y) => { // Anonymous Gregorian algorithm (Meeus/Jones/Butcher)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
};
// US-centred holidays (the user's searches are US); each -> date in year y
const HOLIDAYS = {
  christmas: [(y) => new Date(y, 11, 25), "Christmas"], "christmas eve": [(y) => new Date(y, 11, 24), "Christmas Eve"],
  "new year": [(y) => new Date(y, 0, 1), "New Year's Day"], "new years": [(y) => new Date(y, 0, 1), "New Year's Day"], "new year's": [(y) => new Date(y, 0, 1), "New Year's Day"],
  "new years eve": [(y) => new Date(y, 11, 31), "New Year's Eve"], "new year's eve": [(y) => new Date(y, 11, 31), "New Year's Eve"],
  halloween: [(y) => new Date(y, 9, 31), "Halloween"], "valentines day": [(y) => new Date(y, 1, 14), "Valentine's Day"], "valentine's day": [(y) => new Date(y, 1, 14), "Valentine's Day"],
  "july 4th": [(y) => new Date(y, 6, 4), "Independence Day"], "4th of july": [(y) => new Date(y, 6, 4), "Independence Day"], "independence day": [(y) => new Date(y, 6, 4), "Independence Day"],
  thanksgiving: [(y) => nthWeekday(y, 10, 4, 4), "Thanksgiving"], easter: [easter, "Easter"],
  "mothers day": [(y) => nthWeekday(y, 4, 0, 2), "Mother's Day"], "mother's day": [(y) => nthWeekday(y, 4, 0, 2), "Mother's Day"],
  "fathers day": [(y) => nthWeekday(y, 5, 0, 3), "Father's Day"], "father's day": [(y) => nthWeekday(y, 5, 0, 3), "Father's Day"],
  "labor day": [(y) => nthWeekday(y, 8, 1, 1), "Labor Day"], "memorial day": [(y) => { const d = new Date(y, 5, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }, "Memorial Day"],
};
// Task 324: the small month calendar under a date answer (page/09c calBody): the day the answer lands on, and the span
// from today when the answer counts days. Local ISO days, never UTC (toISOString would shift a day west of Greenwich).
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const calOf = (d, from) => (from && dayDiff(from, d) ? { d: isoDay(d), from: isoDay(day0(from)) } : { d: isoDay(d) });
const longDate = (d) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const realDay = (y, mo, d, yy) => { const x = new Date(y, mo, d); return x.getMonth() === mo && x.getDate() === d ? { d: x, y: yy } : null; }; // "feb 31" would roll into March: reject
const parseDay = (s, now) => {
  let m;
  if ((m = new RegExp(`^${MON_RE}\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?$`).exec(s))) return realDay(m[3] ? +m[3] : now.getFullYear(), monIdx(m[1]), +m[2], !!m[3]);
  if ((m = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${MON_RE}(?:,? (\\d{4}))?$`).exec(s))) return realDay(m[3] ? +m[3] : now.getFullYear(), monIdx(m[2]), +m[1], !!m[3]);
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) return realDay(+m[1], +m[2] - 1, +m[3], true);
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) return realDay(+m[3], +m[1] - 1, +m[2], true);
  const h = HOLIDAYS[s.replace(/^the /, "")];
  if (h) return { d: h[0](now.getFullYear()), y: false, name: h[1], f: h[0] };
  return null;
};
const dateMath = (q, nowMs = Date.now()) => {
  const now = new Date(nowMs);
  const s = String(q).trim().toLowerCase().replace(/\s+/g, " ").replace(/[?!.]$/, "").replace(/^how many /, "");
  let m;
  // task 240: today's date
  if (/^(?:what(?:'s| is) (?:the |todays |today's )?date(?: today| now)?|whats (?:the )?date(?: today)?|what day is (?:it|today)(?: today)?|todays date|today's date|date today)$/.test(s))
    return { kind: "date", label: "Today", value: now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }), detail: "", copy: now.toLocaleDateString("en-CA"), cal: calOf(now) };
  // "days until christmas", "days till dec 25", "weeks until 2027-01-01"
  if ((m = /^(days|weeks) (?:until|till|til|to|before) (.+)$/.exec(s))) {
    const p = parseDay(m[2], now);
    if (!p || isNaN(p.d)) return null;
    // A date without a year that already passed this year means next year's
    if (!p.y && dayDiff(now, p.d) < 0) p.d = p.f ? p.f(now.getFullYear() + 1) : new Date(p.d.getFullYear() + 1, p.d.getMonth(), p.d.getDate());
    const n = dayDiff(now, p.d);
    if (n < 0) return null;
    const what = p.name || p.d.toLocaleDateString("en-US", { month: "long", day: "numeric" });
    const v = m[1] === "weeks" ? `${fmtNum(n / 7, 3)} weeks` : n === 0 ? "Today" : `${n.toLocaleString("en-US")} ${n === 1 ? "day" : "days"}`;
    return { kind: "date", label: `Until ${what}`, value: v, detail: `${longDate(p.d)}${m[1] === "weeks" ? ` · ${n} days` : n >= 14 ? ` · ${Math.floor(n / 7)} weeks ${n % 7 ? `${n % 7} ${n % 7 === 1 ? "day" : "days"}` : ""}`.trimEnd() : ""}`, copy: String(m[1] === "weeks" ? Number((n / 7).toFixed(2)) : n), cal: calOf(p.d, now) };
  }
  // "days since jan 1", "days since 2020-03-11"
  if ((m = /^days since (.+)$/.exec(s))) {
    const p = parseDay(m[1], now);
    if (!p || isNaN(p.d)) return null;
    if (!p.y && dayDiff(p.d, now) < 0) p.d = p.f ? p.f(now.getFullYear() - 1) : new Date(p.d.getFullYear() - 1, p.d.getMonth(), p.d.getDate());
    const n = dayDiff(p.d, now);
    if (n < 0) return null;
    return { kind: "date", label: `Since ${p.name || p.d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`, value: `${n.toLocaleString("en-US")} ${n === 1 ? "day" : "days"}`, detail: longDate(p.d), copy: String(n), cal: calOf(p.d, now) };
  }
  // "30 days from today", "2 weeks from now", "90 days ago", "6 months from today"
  if ((m = /^(?:what (?:is|day is) |what date is )?(\d{1,5}) (days?|weeks?|months?|years?) (from (?:today|now)|ago|from now)$/.exec(s))) {
    const n = +m[1], u = m[2].replace(/s$/, ""), sign = m[3] === "ago" ? -1 : 1;
    const d = day0(now);
    if (u === "day") d.setDate(d.getDate() + sign * n);
    else if (u === "week") d.setDate(d.getDate() + sign * n * 7);
    else if (u === "month") d.setMonth(d.getMonth() + sign * n);
    else d.setFullYear(d.getFullYear() + sign * n);
    if (isNaN(d)) return null;
    return { kind: "date", label: `${n} ${n === 1 ? u : `${u}s`} ${sign < 0 ? "ago" : "from today"}`, value: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }), detail: longDate(d), copy: d.toLocaleDateString("en-CA"), cal: calOf(d, now) };
  }
  // Task 324: a search that IS one day ("jan 3", "3rd of march 2027", "2027-01-03", "what day is may 5", "when is
  // easter", "thanksgiving 2027 date"): the day itself, its weekday and how far it is. A holiday's bare name stays with
  // its wiki card or the AI (it needs "when is", "date" or a year); a month or a year alone names no day.
  if ((m = /^(?:(when|what day|what date|which day)(?: of the week)? (?:is|was|will be|does|did) )?(?:the )?(.+?)(?: (\d{4}))?( date| fall| land| fall on| land on| day of (?:the )?week)?$/.exec(s))) {
    const yr = m[3] ? +m[3] : 0, asked = !!(m[1] || m[4] || yr);
    let p = parseDay(yr && !HOLIDAYS[m[2].replace(/^the /, "")] ? `${m[2]} ${yr}` : m[2], now);
    if (!p || isNaN(p.d) || (p.name && !asked)) return null;
    if (p.f && yr) p = { ...p, d: p.f(yr), y: true };
    // no year: the nearest one ("jan 3" on Dec 29 is the coming one, not 360 days ago)
    if (!p.y) for (const k of [-1, 1]) { const y = p.d.getFullYear() + k, o = p.f ? p.f(y) : realDay(y, p.d.getMonth(), p.d.getDate()); const d = o && (o.d || o); if (d && Math.abs(dayDiff(now, d)) < Math.abs(dayDiff(now, p.d))) p = { ...p, d }; }
    const n = dayDiff(now, p.d), y0 = new Date(p.d.getFullYear(), 0, 1), yd = dayDiff(y0, p.d) + 1, yl = dayDiff(y0, new Date(p.d.getFullYear() + 1, 0, 1));
    const rel = n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n > 0 ? `in ${n.toLocaleString("en-US")} days` : `${(-n).toLocaleString("en-US")} days ago`;
    return { kind: "date", label: p.name || "Date", value: longDate(p.d), detail: `Day ${yd} of ${yl} · ${rel}`, copy: isoDay(p.d), cal: calOf(p.d, now) };
  }
  return null;
};

// ----- answers/04-patterns.js: pasted shapes (tracking numbers, ISBN, colours, IPs, flight links) -----
// ----- Patterns ("paste anything"): exact shapes only, checksums where the format has one -----
const ups1Z = (s) => {
  const m = /^1Z([0-9A-Z]{15})(\d)$/.exec(s);
  if (!m) return false;
  let sum = 0;
  [...m[1]].forEach((c, i) => { const v = /\d/.test(c) ? +c : (c.charCodeAt(0) - 63) % 10; sum += i % 2 ? v * 2 : v; });
  return (10 - (sum % 10)) % 10 === +m[2];
};
const isbn = (x) => {
  if (/^\d{9}[\dX]$/.test(x)) { let t = 0; for (let i = 0; i < 10; i++) t += (x[i] === "X" ? 10 : +x[i]) * (10 - i); return t % 11 === 0; }
  if (/^97[89]\d{10}$/.test(x)) { let t = 0; for (let i = 0; i < 13; i++) t += +x[i] * (i % 2 ? 3 : 1); return t % 10 === 0; }
  return false;
};
const res = (label, title, href, detail, copy) => ({ kind: "pattern", label, title, href, detail, copy });
const hexColor = (h) => {
  const x = h.length <= 4 ? h.slice(1).split("").map((c) => c + c).join("") : h.slice(1, 7);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16));
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2, d = mx - mn;
  let hh = 0;
  if (d) { const R = r / 255, G = g / 255, B = b / 255; hh = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; }
  const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return { hex: `#${x.toUpperCase()}`, rgb: `rgb(${r}, ${g}, ${b})`, hsl: `hsl(${Math.round(((hh * 60) + 360) % 360)}, ${Math.round(sat * 100)}%, ${Math.round(l * 100)}%)` };
};
const ipv4 = (s) => { const p = s.split("."); return p.length === 4 && p.every((x) => /^(?:0|[1-9]\d{0,2})$/.test(x) && +x <= 255) ? p.map(Number) : null; };
const ipKind = ([a, b]) => (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ? "Private network address" : a === 127 ? "Loopback (this device)" : a === 169 && b === 254 ? "Link-local address" : a === 100 && b >= 64 && b <= 127 ? "Carrier-grade NAT address" : a >= 224 && a <= 239 ? "Multicast address" : a === 0 || a >= 240 ? "Reserved address" : "Public address");
const NOT_REPO = /^(?:and\/or|he\/him|she\/her|they\/them|km\/h|m\/s|w\/o|n\/a|24\/7|ft\/s|mi\/h|lb\/ft|ac\/dc)$|\.(?:com|org|net|io|edu|gov)\//i;
// IATA codes of large airlines (a bare "UA 123" is a flight; other two-letter codes need the word "flight")
// FlightAware 404s on IATA numbers ("AA100"): its live URL wants the ICAO airline code ("AAL100")
const ICAO = Object.fromEntries("AA:AAL UA:UAL DL:DAL WN:SWA B6:JBU AS:ASA NK:NKS F9:FFT HA:HAL G4:AAY SY:SCX AC:ACA WS:WJA BA:BAW VS:VIR AF:AFR KL:KLM LH:DLH LX:SWR OS:AUA SN:BEL SK:SAS AY:FIN EI:EIN IB:IBE VY:VLG FR:RYR U2:EZY AZ:ITY TP:TAP TK:THY EK:UAE QR:QTR EY:ETD SV:SVA MS:MSR ET:ETH QF:QFA NZ:ANZ VA:VOZ Y4:VOI FI:ICE JQ:JST NH:ANA JL:JAL KE:KAL OZ:AAR CI:CAL BR:EVA CX:CPA SQ:SIA MH:MAS TG:THA GA:GIA VN:HVN AI:AIC 6E:IGO AM:AMX AV:AVA LA:LAN CM:CMP LO:LOT W6:WZZ DY:NOZ CA:CCA MU:CES CZ:CSN".split(" ").map((x) => x.split(":")));
const fltUrl = (code, n) => `https://www.flightaware.com/live/flight/${ICAO[String(code).toUpperCase()] || String(code).toUpperCase()}${n}`;
const pattern = (q) => {
  const raw = String(q).trim();
  const s = raw.replace(/\s+/g, " ");
  const tight = s.replace(/[\s-]/g, "").toUpperCase();
  let m;
  // Parcels
  if (ups1Z(tight)) return res("UPS tracking number", `Track UPS ${tight}`, `https://www.ups.com/track?tracknum=${tight}`, "Check digit OK", tight);
  if (/^TBA\d{12}$/.test(tight)) return res("Amazon tracking number", `Track Amazon package ${tight}`, `https://track.amazon.com/tracking/${tight}`, "Amazon Logistics", tight);
  if (/^(?:94|93|92|95)\d{18,20}$/.test(tight)) return res("USPS tracking number", `Track USPS ${tight}`, `https://tools.usps.com/go/TrackConfirmAction?tLabels=${tight}`, "Format matches USPS (no check digit tested)", tight);
  // FedEx numbers have no published check digit that can be confirmed here, so only with the word "fedex"
  if ((m = /^fedex\s+(?:tracking\s+)?(\d{12}|\d{15}|\d{20})$|^(\d{12}|\d{15}|\d{20})\s+fedex$/i.exec(s))) { const n = m[1] || m[2]; return res("FedEx tracking number", `Track FedEx ${n}`, `https://www.fedex.com/fedextrack/?trknbr=${n}`, "FedEx", n); }
  // Books, papers, security advisories
  // 13 digits starting 978/979 on their own; 10 digits only after "isbn" (1 in 11 random numbers pass its check)
  if ((m = /^(isbn(?:-1[03])?:?\s*)?((?:97[89][\s-]?)?(?:\d[\s-]?){9}[\dXx])$/i.exec(s)) && (m[1] || /^97[89]/.test(m[2])) && isbn(m[2].replace(/[\s-]/g, "").toUpperCase())) { const n = m[2].replace(/[\s-]/g, "").toUpperCase(); return res(`ISBN-${n.length}`, `Open Library: ISBN ${n}`, `https://openlibrary.org/isbn/${n}`, "Checksum OK", n); }
  if ((m = /^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/\S+)$/i.exec(s))) return res("DOI", `doi.org/${m[1]}`, `https://doi.org/${m[1]}`, "Digital Object Identifier", m[1]);
  if ((m = /^(?:arxiv:?\s*)?(\d{4}\.\d{4,5})(v\d+)?$/i.exec(s)) && +m[1].slice(2, 4) >= 1 && +m[1].slice(2, 4) <= 12) return res("arXiv paper", `arXiv:${m[1]}${m[2] || ""}`, `https://arxiv.org/abs/${m[1]}${m[2] || ""}`, `PDF: arxiv.org/pdf/${m[1]}${m[2] || ""}`, `arXiv:${m[1]}${m[2] || ""}`);
  if ((m = /^cve-(\d{4})-(\d{4,7})$/i.exec(s))) { const id = `CVE-${m[1]}-${m[2]}`; return res("Vulnerability", `${id} on NVD`, `https://nvd.nist.gov/vuln/detail/${id}`, "National Vulnerability Database", id); }
  // Windows error codes (0x8xxxxxxx and friends)
  if ((m = /^(?:error\s+(?:code\s+)?)?(0x[0-9a-f]{8})$/i.exec(s))) { const c = `0x${m[1].slice(2).toUpperCase()}`; return res("Windows error code", `${c} on Microsoft Learn`, `https://learn.microsoft.com/en-us/search/?terms=${c}`, `Decimal ${(parseInt(c, 16) | 0).toLocaleString("en-US").replace(/^-/, MINUS)}`, c); }
  // Network and color
  const ip = ipv4(s);
  if (ip) return { kind: "pattern", label: "IPv4 address", value: s, detail: ipKind(ip), copy: s };
  if ((m = /^(?:#|(?:hex|colou?r)\s+#?)([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s))) {
    const c = hexColor(`#${m[1]}`);
    return { kind: "pattern", label: "Color", value: c.hex, detail: `${c.rgb} · ${c.hsl}`, copy: c.hex, swatch: c.hex };
  }
  // Repositories (packages are the package card: pkgQuery; audit U7)
  if ((m = /^(?:https?:\/\/github\.com\/)?([a-z\d][a-z\d-]{1,38})\/([\w.-]{2,100})$/i.exec(s)) && !/^\d+\/\d+$/.test(s) && !/^[a-z]{1,3}\/[a-z]{1,3}$/i.test(s) && !NOT_REPO.test(s)) return res("GitHub repository", `${m[1]}/${m[2]} on GitHub`, `https://github.com/${m[1]}/${m[2]}`, "github.com", `${m[1]}/${m[2]}`);
  // Flights are the flight card (fltQuery; audit U7)
  // Stock tickers ("$AAPL") are the stock card now (Round 5, task 85: stkQuery, server /stk)
  return null;
};

// ----- answers/05-currency-time.js: currency (ECB rates), time zones, the Time / UUID / IP / speed cards -----
// ----- Currency, from the ECB's daily reference rates (the server fetches them once after each publication and the
// page keeps a copy, so the answer is local and instant). fx = { date: "2026-11-20", rates: { USD: 1.08, ... } } per EUR.
const CUR = { usd: "USD", "us dollar": "USD", "us dollars": "USD", dollar: "USD", dollars: "USD", "$": "USD", eur: "EUR", euro: "EUR", euros: "EUR", "€": "EUR",
  gbp: "GBP", pound: "GBP", pounds: "GBP", "british pound": "GBP", "british pounds": "GBP", "£": "GBP", jpy: "JPY", yen: "JPY", "¥": "JPY", cny: "CNY", yuan: "CNY", rmb: "CNY",
  cad: "CAD", "canadian dollar": "CAD", "canadian dollars": "CAD", aud: "AUD", "australian dollar": "AUD", "australian dollars": "AUD", chf: "CHF", "swiss franc": "CHF", "swiss francs": "CHF",
  inr: "INR", rupee: "INR", rupees: "INR", "₹": "INR", krw: "KRW", won: "KRW", mxn: "MXN", peso: "MXN", pesos: "MXN", "mexican peso": "MXN", "mexican pesos": "MXN", sek: "SEK", nok: "NOK", dkk: "DKK",
  pln: "PLN", zloty: "PLN", czk: "CZK", huf: "HUF", ron: "RON", bgn: "BGN", isk: "ISK", try: "TRY", lira: "TRY", brl: "BRL", real: "BRL", reais: "BRL", zar: "ZAR", rand: "ZAR", nzd: "NZD",
  sgd: "SGD", hkd: "HKD", thb: "THB", baht: "THB", idr: "IDR", rupiah: "IDR", myr: "MYR", ringgit: "MYR", php: "PHP", ils: "ILS", shekel: "ILS", shekels: "ILS" };
const SYM = { USD: "$", EUR: "€", GBP: "£", JPY: "¥", INR: "₹" };
const CUR_NAMES = Object.keys(CUR).sort((a, b) => b.length - a.length).map((n) => n.replace(/[$€£¥₹]/g, "\\$&")).join("|");
// Task 331: any other ISO code ("aed", "vnd") counts too when a rate source has it (checked in currency())
const CUR_ANY = `${CUR_NAMES}|[a-z]{3}`;
const CUR_RE = new RegExp(`^(?:convert\\s+)?(${CUR_ANY})?\\s*(${NUM})\\s*(${CUR_ANY})?\\s+(?:to|in|into|=)\\s+(${CUR_ANY})\\s*\\??$`, "i");
// Decimals: the currency's own (Intl: 0 for VND, 3 for KWD; 0 for the few the ECB card always rounded); an amount that
// would show as 0.00 keeps 3 significant digits instead
const curDigits = (c) => { if (c === "JPY" || c === "KRW" || c === "ISK" || c === "HUF" || c === "IDR") return 0; try { return new Intl.NumberFormat("en-US", { style: "currency", currency: c }).resolvedOptions().maximumFractionDigits; } catch { return 2; } };
const money = (v, c) => {
  const d = curDigits(c), tiny = v !== 0 && Math.abs(v) < 0.5 * 10 ** -d;
  const t = tiny ? v.toLocaleString("en-US", { maximumSignificantDigits: 3 }) : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  return SYM[c] ? `${SYM[c]}${t}` : `${t} ${c}`;
};
// Currency names for the converter card's head, lead line and pickers: [one, many]
const CUR_NAME = { AUD: ["Australian dollar"], BGN: ["Bulgarian lev", "Bulgarian leva"], BRL: ["Brazilian real", "Brazilian reais"], CAD: ["Canadian dollar"], CHF: ["Swiss franc"],
  CNY: ["Chinese yuan", "Chinese yuan"], CZK: ["Czech koruna", "Czech korunas"], DKK: ["Danish krone", "Danish kroner"], EUR: ["euro"], GBP: ["British pound"], HKD: ["Hong Kong dollar"],
  HUF: ["Hungarian forint"], IDR: ["Indonesian rupiah", "Indonesian rupiahs"], ILS: ["Israeli shekel"], INR: ["Indian rupee"], ISK: ["Icelandic króna", "Icelandic krónur"], JPY: ["Japanese yen", "Japanese yen"],
  KRW: ["South Korean won", "South Korean won"], MXN: ["Mexican peso"], MYR: ["Malaysian ringgit"], NOK: ["Norwegian krone", "Norwegian kroner"], NZD: ["New Zealand dollar"], PHP: ["Philippine peso"],
  PLN: ["Polish złoty", "Polish złoty"], RON: ["Romanian leu", "Romanian lei"], SEK: ["Swedish krona", "Swedish kronor"], SGD: ["Singapore dollar"], THB: ["Thai baht", "Thai baht"],
  TRY: ["Turkish lira", "Turkish lira"], USD: ["US dollar"], ZAR: ["South African rand", "South African rand"] };
// Other codes: Intl's English name, singular or plural ("UAE dirham" / "UAE dirhams"); no list kept here
const intlCur = (c, many) => { try { const p = new Intl.NumberFormat("en-US", { style: "currency", currency: c, currencyDisplay: "name", minimumFractionDigits: 0, maximumFractionDigits: 0 }).formatToParts(many ? 2 : 1).find((x) => x.type === "currency"); return p && p.value !== c ? p.value : ""; } catch { return ""; } };
const curName = (c, many) => { const n = CUR_NAME[c]; if (!n) return intlCur(c, many) || c; return many ? n[1] || `${n[0]}s` : n[0]; };
// Task 331: the rate source for a pair. The ECB's when it has both (euro based), else ExchangeRate-API's (fx.o, USD
// based) while under 3 days old; null = no answer (source down = no box).
const FXO_AGE = 3 * 86400000;
const fxSource = (fx, a, b, now) => {
  const e = fx.rates, ep = (c) => (c === "EUR" ? 1 : e && e[c]);
  if (e && ep(a) && ep(b)) return { per: ep, src: "ECB", label: "ECB rate", date: fx.date };
  const o = fx.o;
  if (!o || !o.rates || !o.rates[a] || !o.rates[b] || !(now - Date.parse(`${o.date}T00:00:00Z`) < FXO_AGE)) return null;
  return { per: (c) => o.rates[c], src: "ExchangeRate-API", label: "ExchangeRate-API rate", date: o.date };
};
const cvCurrencies = (fx) => {
  const all = new Set(Object.keys(CUR_NAME).filter((c) => c === "EUR" || (fx && fx.rates && fx.rates[c])));
  if (fx && fx.o && fx.o.rates) for (const c of Object.keys(fx.o.rates)) all.add(c);
  return [...all].sort().map((c) => ({ k: c.toLowerCase(), n: `${c} · ${cap1(curName(c))}` }));
};
const currency = (q, fx, now = Date.now()) => {
  if (!fx || !(fx.rates || fx.o)) return null;
  let t = String(q).trim().toLowerCase().replace(/\s+/g, " ");
  if (/^[a-z]{3} (?:to|in) [a-z]{3}$/.test(t)) t = `1 ${t}`; // task 240: "usd to gbp" = the rate
  const m = CUR_RE.exec(t);
  if (!m || !(m[1] || m[3])) return null;
  const code = (w) => CUR[w] || (/^[a-z]{3}$/.test(w) ? w.toUpperCase() : "");
  const a = code(m[3] || m[1]), b = code(m[4]), v = num(m[2]);
  if (!a || !b || a === b) return null;
  const fs = fxSource(fx, a, b, now);
  if (!fs) return null; // a 3-letter word no source has ("5 kwh in btu"), or the source is down
  const per = fs.per;
  const r = (v / per(a)) * per(b), one = per(b) / per(a);
  const day = fs.date ? new Date(`${fs.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "";
  const rule = `1 ${a} = ${one.toLocaleString("en-US", { maximumSignificantDigits: 5 })} ${b}`, value = money(r, b);
  const cp = Number(r.toFixed(b === "JPY" || b === "KRW" ? 0 : Math.max(2, curDigits(b))));
  return { kind: "currency", label: `Currency · ${fs.label}${day ? ` of ${day}` : ""}`, value, detail: `${money(v, a)} · ${rule}`, copy: plain(cp || r),
    cv: { head: `${cap1(curName(a))} to ${curName(b)}`, n: plain(v), lead: curName(a, v !== 1), value, rule, from: a.toLowerCase(), to: b.toLowerCase(), set: "cur", src: `${fs.src}${day ? ` · ${day}` : ""}` } };
};

// ----- Time zone conversion ("3pm est to pst", "15:30 utc in tokyo"): local, Intl's zone data, 0 ms -----
const TZ = { est: "America/New_York", edt: "America/New_York", et: "America/New_York", eastern: "America/New_York", "new york": "America/New_York",
  cst: "America/Chicago", cdt: "America/Chicago", ct: "America/Chicago", central: "America/Chicago", chicago: "America/Chicago",
  mst: "America/Denver", mdt: "America/Denver", mt: "America/Denver", mountain: "America/Denver", denver: "America/Denver", arizona: "America/Phoenix", phoenix: "America/Phoenix",
  pst: "America/Los_Angeles", pdt: "America/Los_Angeles", pt: "America/Los_Angeles", pacific: "America/Los_Angeles", "los angeles": "America/Los_Angeles", la: "America/Los_Angeles",
  akst: "America/Anchorage", alaska: "America/Anchorage", hst: "Pacific/Honolulu", hawaii: "Pacific/Honolulu",
  utc: "UTC", gmt: "UTC", z: "UTC", bst: "Europe/London", uk: "Europe/London", london: "Europe/London",
  cet: "Europe/Paris", cest: "Europe/Paris", paris: "Europe/Paris", berlin: "Europe/Berlin", eet: "Europe/Athens", msk: "Europe/Moscow", moscow: "Europe/Moscow",
  ist: "Asia/Kolkata", india: "Asia/Kolkata", dubai: "Asia/Dubai", gst: "Asia/Dubai", sgt: "Asia/Singapore", singapore: "Asia/Singapore", hkt: "Asia/Hong_Kong", "hong kong": "Asia/Hong_Kong",
  "china": "Asia/Shanghai", beijing: "Asia/Shanghai", shanghai: "Asia/Shanghai", jst: "Asia/Tokyo", japan: "Asia/Tokyo", tokyo: "Asia/Tokyo", kst: "Asia/Seoul", korea: "Asia/Seoul", seoul: "Asia/Seoul",
  aest: "Australia/Sydney", aedt: "Australia/Sydney", sydney: "Australia/Sydney", melbourne: "Australia/Melbourne", nzst: "Pacific/Auckland", nzdt: "Pacific/Auckland", auckland: "Pacific/Auckland" };
// The pickers: one entry per zone, named the way people say it
const TZ_LIST = [["est", "Eastern (New York)"], ["cst", "Central (Chicago)"], ["mst", "Mountain (Denver)"], ["arizona", "Arizona"], ["pst", "Pacific (Los Angeles)"], ["akst", "Alaska"], ["hst", "Hawaii"],
  ["utc", "UTC"], ["london", "London"], ["paris", "Paris"], ["berlin", "Berlin"], ["eet", "Athens"], ["moscow", "Moscow"], ["dubai", "Dubai"], ["india", "India"], ["singapore", "Singapore"],
  ["hong kong", "Hong Kong"], ["china", "China"], ["tokyo", "Tokyo"], ["seoul", "Seoul"], ["sydney", "Sydney"], ["melbourne", "Melbourne"], ["auckland", "Auckland"]].map(([k, n]) => ({ k, n }));
const TZ_NAMES = Object.keys(TZ).sort((a, b) => b.length - a.length).join("|");
const TZ_RE = new RegExp(`^(?:convert\\s+|what(?:'s| is)\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?\\s+(${TZ_NAMES})(?:\\s+time)?\\s+(?:to|in|into|=)\\s+(${TZ_NAMES})(?:\\s+time)?\\s*\\??$`, "i");
const tzParts = (zone, t) => { const o = {}; for (const p of new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(t)) o[p.type] = +p.value; return o; };
const tzOff = (zone, t) => { const p = tzParts(zone, t); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(t / 60000) * 60000; };
// Intl's en-US short names cover the US zones and UTC; elsewhere it says "GMT+9", so the common names are kept here
// as [standard, summer] (summer = this instant's offset is above the year's lowest)
const TZ_ABBR = { "Asia/Tokyo": ["JST"], "Asia/Seoul": ["KST"], "Asia/Kolkata": ["IST"], "Asia/Singapore": ["SGT"], "Asia/Hong_Kong": ["HKT"], "Asia/Dubai": ["GST"], "Europe/Moscow": ["MSK"],
  "Asia/Shanghai": ["China time"], "Europe/London": ["GMT", "BST"], "Europe/Paris": ["CET", "CEST"], "Europe/Berlin": ["CET", "CEST"], "Europe/Athens": ["EET", "EEST"],
  "Australia/Sydney": ["AEST", "AEDT"], "Australia/Melbourne": ["AEST", "AEDT"], "Pacific/Auckland": ["NZST", "NZDT"] };
const tzAbbr = (zone, t) => {
  const k = TZ_ABBR[zone];
  if (k) { const y = new Date(t).getUTCFullYear(), std = Math.min(tzOff(zone, Date.UTC(y, 0, 1)), tzOff(zone, Date.UTC(y, 6, 1))); return k[tzOff(zone, t) > std && k[1] ? 1 : 0]; }
  return (new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "short" }).formatToParts(t).find((p) => p.type === "timeZoneName") || {}).value || zone;
};
const hm = (h, m) => `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
const tzConvert = (q, now = Date.now()) => {
  const m = TZ_RE.exec(String(q).trim().toLowerCase().replace(/\s+/g, " "));
  if (!m) return null;
  let h = +m[1]; const mi = m[2] ? +m[2] : 0, ap = m[3] ? m[3][0] : "";
  if (mi > 59 || (ap ? h < 1 || h > 12 : h > 23) || (!ap && !m[2])) return null; // "3 est to pst" alone: not clearly a time
  if (ap === "p" && h < 12) h += 12; if (ap === "a" && h === 12) h = 0;
  const za = TZ[m[4]], zb = TZ[m[5]];
  if (za === zb) return null;
  const d = tzParts(za, now), wall = Date.UTC(d.year, d.month - 1, d.day, h, mi);
  let t = wall - tzOff(za, wall); t = wall - tzOff(za, t); // today in the first zone, at that wall time
  const e = tzParts(zb, t), dd = Math.round((Date.UTC(e.year, e.month - 1, e.day) - Date.UTC(d.year, d.month - 1, d.day)) / 864e5);
  const A = tzAbbr(za, t), B = tzAbbr(zb, t);
  const diff = (tzOff(zb, t) - tzOff(za, t)) / 36e5, dh = Math.abs(diff);
  const day = dd === 0 ? "same day" : dd > 0 ? "next day" : "previous day";
  const value = `${hm(e.hour, e.minute)} ${B}`, lead = `${hm(h, mi)} ${A}`;
  const rule = diff === 0 ? `Same time · ${day}` : `${B} is ${dh % 1 ? dh.toFixed(1).replace(/\.0$/, "") : dh} hour${dh === 1 ? "" : "s"} ${diff > 0 ? "ahead of" : "behind"} ${A} · ${day}`;
  return { kind: "tz", label: "Time zones", value, detail: `${lead} = ${value} · ${day}`, copy: value,
    cv: { head: `${A} to ${B}`, n: hm(h, mi).replace(/ (AM|PM)$/, (x) => x.toLowerCase().replace(" ", "")), lead: A, value, rule, from: m[4], to: m[5], set: "tz", src: "" } };
};

// ----- Task 122: the cards degoog's Time, UUID, IP Lookup and Speed Test plugins gave, now ours (they are switched off) -----
// Time in a place: Intl's own zone list (a city = the last part of "Asia/Tokyo": ~400 cities) + the names above; 0 ms, local.
// A place Intl has no zone for (a small town) gets no card and the results answer it, like Google does.
const CITY = (() => {
  const m = new Map();
  try { for (const z of Intl.supportedValuesOf("timeZone")) { const c = z.split("/").pop().replace(/_/g, " "); const k = c.toLowerCase(); if (!m.has(k)) m.set(k, [z, c]); } } catch {}
  const al = { mumbai: "Asia/Kolkata", delhi: "Asia/Kolkata", "new delhi": "Asia/Kolkata", bangalore: "Asia/Kolkata", bengaluru: "Asia/Kolkata", beijing: "Asia/Shanghai", shanghai: "Asia/Shanghai", "san francisco": "America/Los_Angeles", seattle: "America/Los_Angeles", boston: "America/New_York", miami: "America/New_York", washington: "America/New_York", dc: "America/New_York", austin: "America/Chicago", dallas: "America/Chicago", houston: "America/Chicago", "las vegas": "America/Los_Angeles", "mexico city": "America/Mexico_City", "rio de janeiro": "America/Sao_Paulo", "ho chi minh city": "Asia/Ho_Chi_Minh", saigon: "Asia/Ho_Chi_Minh", kyiv: "Europe/Kyiv", rome: "Europe/Rome", madrid: "Europe/Madrid", amsterdam: "Europe/Amsterdam", dublin: "Europe/Dublin", istanbul: "Europe/Istanbul", cairo: "Africa/Cairo", johannesburg: "Africa/Johannesburg", lagos: "Africa/Lagos", nairobi: "Africa/Nairobi" };
  for (const [k, z] of Object.entries(al)) if (!m.has(k)) m.set(k, [z, k.replace(/\b\w/g, (c) => c.toUpperCase())]);
  for (const [k, z] of Object.entries(TZ)) if (!m.has(k)) m.set(k, [z, k.length <= 4 ? k.toUpperCase() : k.replace(/\b\w/g, (c) => c.toUpperCase())]);
  return m;
})();
const CLOCK_RE = /^(?:what(?:'s| is)\s+)?(?:the\s+)?(?:current\s+|local\s+)?time(?:\s+is\s+it)?(?:\s+(?:in|at|for)\s+(.+?))?\s*\??$|^what\s+time\s+is\s+it(?:\s+(?:in|at)\s+(.+?))?\s*\??$|^(.+?)\s+(?:current\s+|local\s+)?time$/i;
const clockAnswer = (q, now = Date.now()) => {
  const m = CLOCK_RE.exec(String(q).trim().replace(/\s+/g, " "));
  if (!m) return null;
  const place = (m[1] || m[2] || m[3] || "").toLowerCase().replace(/^the\s+/, "").trim();
  let zone, name;
  if (place) { const c = CITY.get(place); if (!c) return null; [zone, name] = c; }
  else if (m[3] === undefined) { try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {} name = "your device"; if (!zone) return null; }
  else return null;
  const p = tzParts(zone, now), here = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return zone; } })();
  const day = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "long", month: "long", day: "numeric" }).format(now);
  const abbr = tzAbbr(zone, now), diff = (tzOff(zone, now) - tzOff(here, now)) / 36e5, dh = Math.abs(diff);
  const rel = place && diff !== 0 ? ` · ${dh % 1 ? dh.toFixed(1).replace(/\.0$/, "") : dh} hour${dh === 1 ? "" : "s"} ${diff > 0 ? "ahead of" : "behind"} you` : "";
  const value = `${hm(p.hour, p.minute)} ${abbr}`;
  return { kind: "pattern", label: place ? `Time in ${name}` : "Time now", value, detail: `${day}${rel}`, copy: value };
};
// UUID: "uuid", "generate uuid", "guid" -> one fresh version-4 UUID (a new search = a new one)
const uuidAnswer = (q) => {
  if (!/^(?:(?:generate|create|new|random)\s+)?(?:a\s+)?(?:random\s+)?(?:uuid|guid)(?:\s*(?:v|version\s*)?4)?\s*(?:generator)?$/i.test(String(q).trim())) return null;
  const u = globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : null;
  return u && { kind: "pattern", label: "UUID (version 4)", value: u, detail: "Random · search again for a new one", copy: u };
};
// "my ip" and "speed test": the page can't know your public address and a speed test needs a far server, so a link to
// one that does (Cloudflare's test and ipify, both without sign-in)
const toolLink = (q) => {
  const s = String(q).trim().replace(/\s+/g, " ");
  if (/^(?:what(?:'s| is)\s+)?my\s+(?:public\s+|external\s+)?ip(?:\s+address)?\s*\??$|^ip\s+address$|^what(?:'s| is)\s+my\s+ip\s+address\s*\??$/i.test(s)) return res("Your IP address", "Show my public IP address", "https://api.ipify.org/", "Opens a page with only your address (ipify.org)", "https://api.ipify.org/");
  if (/^(?:internet\s+|wi-?fi\s+|network\s+)?speed\s?test$|^(?:run\s+a\s+|do\s+a\s+)?(?:internet\s+)?speed\s?test$|^test\s+my\s+(?:internet\s+)?(?:speed|connection)$|^how\s+fast\s+is\s+my\s+(?:internet|wi-?fi)\s*\??$/i.test(s)) return res("Speed test", "Test your internet speed", "https://speed.cloudflare.com/", "Download, upload and latency (Cloudflare)", "https://speed.cloudflare.com/");
  return null;
};

// ----- answers/06-facts.js: versions and support (endoflife.date), facts from Wikidata -----
// ----- Versions and support (endoflife.date): the page asks the server for one product's release cycles at page
// load (only the product name leaves the page), and draws the answer with the results if it's in hand by then.
const EOL = [
  ["ios", "iOS", "ios|iphone os"], ["ipados", "iPadOS", "ipados"], ["macos", "macOS", "macos|mac os|osx|os x"], ["windows", "Windows", "windows"],
  ["windows-server", "Windows Server", "windows server"], ["android", "Android", "android"], ["python", "Python", "python"], ["nodejs", "Node.js", "node|nodejs|node\\.js"],
  ["php", "PHP", "php"], ["go", "Go", "go|golang"], ["ruby", "Ruby", "ruby"], ["django", "Django", "django"], ["react", "React", "react"], ["angular", "Angular", "angular"],
  ["vue", "Vue", "vue|vue\\.js|vuejs"], ["ubuntu", "Ubuntu", "ubuntu"], ["debian", "Debian", "debian"], ["fedora", "Fedora", "fedora"], ["postgresql", "PostgreSQL", "postgres|postgresql"],
  ["mysql", "MySQL", "mysql"], ["mongodb", "MongoDB", "mongodb|mongo"], ["redis", "Redis", "redis"], ["nginx", "nginx", "nginx"], ["kubernetes", "Kubernetes", "kubernetes|k8s"],
  ["docker-engine", "Docker Engine", "docker"], ["dotnet", ".NET", "\\.net|dotnet"], ["firefox", "Firefox", "firefox"], ["electron", "Electron", "electron"], ["laravel", "Laravel", "laravel"],
  ["rails", "Ruby on Rails", "rails|ruby on rails"], ["spring-boot", "Spring Boot", "spring boot"],
];
const EOL_ALT = EOL.map((x) => x[2]).join("|");
const eolOf = (w) => EOL.find((x) => new RegExp(`^(?:${x[2]})$`, "i").test(w));
// "latest ios", "what is the latest version of python", "node latest version", "is windows 10 supported",
// "python 3.8 end of life", "when does ubuntu 20.04 end support" -> {slug, name, cycle, ask}
const eolQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/\?$/, "");
  let m, ask = "", w = "", cycle = "";
  if ((m = new RegExp(`^(?:what(?:'s| is) the )?(?:latest|newest|current) (?:version of |release of )?(${EOL_ALT})(?: version| release)?$`).exec(s))) { ask = "latest"; w = m[1]; }
  else if ((m = new RegExp(`^(${EOL_ALT}) (?:latest|newest|current)(?: version| release)?$`).exec(s))) { ask = "latest"; w = m[1]; }
  else if ((m = new RegExp(`^is (${EOL_ALT}) ([\\w.]+) (?:still )?supported$`).exec(s))) { ask = "support"; w = m[1]; cycle = m[2]; }
  else if ((m = new RegExp(`^(${EOL_ALT}) ([\\w.]+) (?:end of life|eol|end of support|support end(?:s)?|support)$`).exec(s))) { ask = "support"; w = m[1]; cycle = m[2]; }
  else if ((m = new RegExp(`^when (?:does|will) (${EOL_ALT}) ([\\w.]+) (?:reach end of life|end support|lose support|stop being supported)$`).exec(s))) { ask = "support"; w = m[1]; cycle = m[2]; }
  if (!ask) return null;
  const p = eolOf(w);
  return p ? { slug: p[0], name: p[1], cycle, ask } : null;
};
const dayText = (d, now) => relDate(`${d}T12:00:00`, now); // core's one day formatter (U6)
const isDate = (x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
// cycles: [{cycle, releaseDate, eol, latest, latestReleaseDate}] newest first (endoflife.date's order)
const eolAnswer = (e, cycles, now = Date.now()) => {
  if (!e || !Array.isArray(cycles) || !cycles.length) return null;
  const today = new Date(now).toISOString().slice(0, 10);
  const ended = (c) => (c.eol === true || (isDate(c.eol) && c.eol <= today));
  if (e.ask === "latest") {
    const c = cycles.find((x) => x && x.latest && (!x.releaseDate || x.releaseDate <= today)) || cycles[0];
    if (!c || !c.latest) return null;
    const v = String(c.latest).startsWith(String(c.cycle).split("-")[0]) || /^\d/.test(String(c.latest)) ? c.latest : `${c.cycle} (${c.latest})`;
    const rel = isDate(c.latestReleaseDate) ? dayText(c.latestReleaseDate, now) : "";
    return { kind: "version", label: `Latest ${e.name}`, value: `${e.name} ${v}`, detail: [rel && `Released ${rel}`, ended(c) ? "no longer supported" : isDate(c.eol) ? `supported until ${dayText(c.eol, now)}` : "supported"].filter(Boolean).join(" · "), copy: String(v), src: "endoflife.date" };
  }
  // Support: that cycle ("10", "3.8", "20.04"); Windows' enterprise / IoT / LTSC editions aren't what people mean
  const want = String(e.cycle).toLowerCase();
  const pick = cycles.filter((c) => { const n = String(c.cycle).toLowerCase(); return (n === want || n.startsWith(`${want}-`) || n.startsWith(`${want}.`)) && !(e.slug === "windows" && /(?:^|-)(?:e|iot|lts|ltsc|ltsb)(?:-|$)/.test(n)); });
  if (!pick.length) return null;
  const c = pick[0];
  const end = isDate(c.eol) ? dayText(c.eol, now) : "";
  const ed = String(c.cycle).toLowerCase() === want ? "" : String(c.cycle).slice(want.length + 1).replace(/-w$/i, "").toUpperCase(); // "10-22h2-w" -> "22H2"
  const yes = !ended(c);
  return { kind: "version", label: `${e.name} ${e.cycle} support`, value: yes ? "Yes" : "No", detail: [yes ? (end ? `Supported until ${end}` : "Still supported") : (end ? `Ended ${end}` : "Ended"), ed, c.latest ? `latest ${c.latest}` : ""].filter(Boolean).join(" · "), copy: yes ? "Yes" : "No", src: "endoflife.date" };
};

// ----- Facts from Wikidata ("how tall is the eiffel tower", "pittsburgh population", "when was X born", "ceo of X",
// "distance between A and B"). The page sends only the fact asked and the subject's name; the server looks the
// subject up and sends back that one property. Drawn with the results if in hand, like every network answer.
const WD_PROP = { height: "P2048", population: "P1082", born: "P569", age: "P569", died: "P570", founded: "P571", ceo: "P169", released: "P577", distance: "P625" };
const WD_RULES = [
  [/^(?:how tall is|how high is|what is the height of|height of) (?:the )?(.+)$/, "height"], [/^(?:the )?(.+?) (?:height|how tall)$/, "height"],
  [/^(?:what is the )?population of (.+)$/, "population"], [/^(.+?) population$/, "population"], [/^how many people live in (.+)$/, "population"],
  [/^when (?:was|is) (.+?) born$/, "born"], [/^(.+?) (?:birthday|date of birth|born)$/, "born"], [/^how old is (.+)$/, "age"],
  [/^when did (.+?) die$/, "died"], [/^(.+?) (?:death date|died)$/, "died"],
  [/^when was (.+?) (?:founded|established|built)$/, "founded"], [/^(.+?) (?:founded|founding date)$/, "founded"],
  [/^(?:who is (?:the )?)?ceo of (.+)$/, "ceo"], [/^(.+?) ceo$/, "ceo"],
  [/^when (?:was|did) (.+?) (?:released|come out)$/, "released"], [/^(.+?) release date$/, "released"],
];
// Task 334 (Alex 2026-12-29, "first seven groups"): more facts, each looked up live at a named source when searched
// (Wikidata's current claim; PubChem for molar mass; NASA for moon counts), no fact tables here; source down = no box.
// Look-ups by a code or number ("dial code 44", "airport code jfk", "element 26"): the server finds the item holding it.
const WD_MORE = [
  [/^(?:what is the )?capital (?:city )?of (.+)$/, "capital"], [/^(?:what is the )?currency (?:of|in|used in) (.+)$/, "currency"],
  [/^(?:who is (?:the )?)?(?:current )?president of (.+)$/, "president"], [/^(?:who is (?:the )?)?(?:current )?prime minister of (.+)$/, "pm"],
  [/^(?:what is the )?(?:total )?area of (.+)$/, "area"], [/^(?:what )?(?:are the |is the )?(?:official )?languages? (?:of|spoken in) (.+)$/, "languages"],
  [/^(?:who (?:is the )?)?director of (.+)$/, "director"], [/^who directed (.+)$/, "director"],
  [/^(?:what is the )?(?:runtime|run time|running time) of (.+)$/, "runtime"],
  [/^how long is (?:the )?(?!a |an |it |my |your )([a-z]+(?: [a-z]+){0,2})$/, "length"], [/^(?:what is the )?length of (?:the )?(.+)$/, "length"],
  [/^(?:what is the )?(latitude|longitude|coordinates|gps coordinates) of (.+)$/, "coords"],
  [/^(?:what is the )?(?:iso )?country code (?:of |for )?(.+)$/, "ccode"], [/^(?:what is the )?iso (?:language )?code (?:of |for )(.+)$/, "iso"],
  [/^(?:what is the )?(?:dial(?:ing)?|calling|phone) code (?:of |for )?(.+)$/, "callcode"],
  [/^(?:what is the )?(?:chemical )?symbol (?:of|for) (.+)$/, "symbol"], [/^(?:what is the )?atomic (?:mass|weight) of (.+)$/, "amass"],
  [/^(?:what is the )?atomic number of (.+)$/, "anum"], [/^(?:what is the )?mass of (.+)$/, "mass"],
  [/^(?:what is the )?(?:molar mass|molecular weight|molecular mass|molar weight) of (.+)$/, "molar"],
  [/^(?:how many )?moons (?:of|does) (.+?)(?: have)?$/, "moons"], [/^how many moons does (.+?) have$/, "moons"],
];
const WD_NOT = /(?:^|\s)(?:my|i|me|your|you|our|we|this|that|it|a|an)(?:\s|$)/;
const wdQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[?!.]+$/, "");
  let m = /^(?:what is the )?(?:distance|how far is it|how far) (?:between |from )?(?:the )?earth (?:and|to|from) (?:the )?([a-z]+)$/.exec(s) || /^how far (?:away )?is (?:the )?([a-z]+) from (?:the )?earth$/.exec(s);
  if (m && m[1] !== "earth") return { fact: "fromearth", s: m[1] };
  if ((m = /^(?:what (?:country|place) (?:is|has) )?(?:(?:international )?(?:dial(?:ing)?|calling|phone|country) code )?\+(\d{1,4})$/.exec(s) || /^(?:(?:international )?(?:dial(?:ing)?|calling|phone|country) code) \+?(\d{1,4})$/.exec(s))) return { fact: "dial", s: m[1] };
  if ((m = /^(?:airport|iata|iata airport) code (?:for )?([a-z]{3})$/.exec(s) || /^([a-z]{3}) (?:airport code|iata code)$/.exec(s))) return { fact: "iata", s: m[1].toUpperCase() };
  if ((m = /^(?:element|element number|atomic number) (\d{1,3})$/.exec(s)) && +m[1] >= 1 && +m[1] <= 140) return { fact: "elemn", s: String(+m[1]) };
  if ((m = /^(?:what is (?:the )?)?(\.[a-z]{2,3})(?: (?:domain|tld|top level domain|top-level domain))?$/.exec(s) || /^(?:domain|tld) (\.[a-z]{2,3})$/.exec(s))) return { fact: "tld", s: m[1] };
  for (const [re, fact] of WD_MORE) {
    if (!(m = re.exec(s))) continue;
    const subj = m[m.length - 1].replace(/^the /, "").trim(), sub = fact === "coords" ? m[1].replace("gps ", "") : undefined;
    if (WD_NOT.test(subj) || subj.length < 2 || subj.split(" ").length > (fact === "molar" ? 3 : 5) || /\d/.test(subj) && fact !== "molar") return null;
    if (fact === "molar" && !/^[a-z0-9() -]+$/.test(subj)) return null;
    return sub ? { fact, s: subj, sub } : { fact, s: subj };
  }
  m = /^(?:distance|how far is it|how far) (?:between|from) (.+?) (?:and|to) (.+)$/.exec(s) || /^how far is (.+?) from (.+)$/.exec(s);
  if (m) return { fact: "distance", s: m[1].replace(/^the /, ""), s2: m[2].replace(/^the /, "") };
  for (const [re, fact] of WD_RULES) if ((m = re.exec(s))) { const subj = m[1].replace(/^the /, "").trim(); if (/(?:^|\s)(?:my|i|me|your|you|our|we)(?:\s|$)|^(?:too|this|that|it)(?:\s|$)/.test(subj)) return null; /* task 240: "how old is my house" */ if (subj.length >= 2 && subj.split(" ").length <= 6) return { fact, s: subj }; }
  return null;
};
const UNIT_M = { Q11573: 1, Q174728: 0.01, Q3710: 0.3048, Q828224: 1000, Q11570: null };
const wdDay = (t, prec) => {
  const m = /^([+-]\d+)-(\d{2})-(\d{2})/.exec(String(t || ""));
  if (!m) return "";
  const y = Number(m[1]);
  if (prec <= 9 || m[2] === "00") return y < 0 ? `${-y} BC` : String(y);
  const d = new Date(Date.UTC(2000, Number(m[2]) - 1, Number(m[3] === "00" ? 1 : m[3])));
  return prec === 10 || m[3] === "00" ? `${d.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })} ${y}` : `${d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}, ${y}`;
};
const ageAt = (t, now, end) => {
  const a = /^\+(\d{4})-(\d{2})-(\d{2})/.exec(String(t || "")); if (!a) return null;
  const e = end ? /^\+(\d{4})-(\d{2})-(\d{2})/.exec(String(end)) : null;
  const n = new Date(now), Y = e ? +e[1] : n.getFullYear(), M = e ? +e[2] : n.getMonth() + 1, D = e ? +e[3] : n.getDate();
  if (+a[2] === 0) return null;
  return Y - +a[1] - (M < +a[2] || (M === +a[2] && D < +a[3]) ? 1 : 0);
};
const hav = (a, b) => { const R = 6371.0088, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r; const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
// d: server answer {label, desc, v: [{amount, unit} | {time, prec, asOf} | {label} | {lat, lon}], b?: same for subject 2}
const wdAnswer = (w, d, now = Date.now()) => {
  if (!w || !d || !d.label || !Array.isArray(d.v) || !d.v.length) return null;
  const v = d.v[0], who = d.label, src = "Wikidata";
  const desc = d.desc ? ` · ${d.desc}` : "";
  if (w.fact === "height") {
    const f = UNIT_M[v.unit];
    const amt = Number(v.amount);
    if (!f || !Number.isFinite(amt)) return null;
    const mtr = amt * f, ft = mtr / 0.3048;
    return { kind: "fact", label: `${who} · height`, value: `${fmtNum(mtr, 4)} m`, detail: `${Math.round(ft).toLocaleString("en-US")} ft${desc}`, copy: `${plain(mtr)} m`, src };
  }
  if (w.fact === "population") {
    const n = Number(v.amount);
    if (!Number.isFinite(n) || n <= 0) return null;
    const asOf = v.asOf ? wdDay(v.asOf, 9) : "";
    return { kind: "fact", label: `${who} · population`, value: Math.round(n).toLocaleString("en-US"), detail: `${asOf ? `as of ${asOf}` : ""}${asOf ? desc : desc.slice(3)}`, copy: String(Math.round(n)), src };
  }
  if (w.fact === "age") {
    const age = v.prec >= 11 ? ageAt(v.time, now, d.died) : null;
    if (age == null || d.died) return null; // "how old was" isn't asked; a person who died gets no "age"
    return { kind: "fact", label: `${who} · age`, value: `${age} years`, detail: `born ${wdDay(v.time, v.prec)}${desc}`, copy: String(age), src };
  }
  if (w.fact === "born" || w.fact === "died" || w.fact === "founded" || w.fact === "released") {
    const day = wdDay(v.time, v.prec);
    if (!day) return null;
    let extra = "";
    if (w.fact === "born" && v.prec >= 11) { const died = d.died; const age = ageAt(v.time, now, died); if (age != null) extra = died ? ` · died at ${age}` : ` · age ${age}`; }
    const what = { born: "born", died: "died", founded: "founded", released: "released" }[w.fact];
    return { kind: "fact", label: `${who} · ${what}`, value: day, detail: `${extra.slice(3)}${extra ? desc : desc.slice(3)}`, copy: day, src };
  }
  if (w.fact === "ceo") {
    if (!v.label) return null;
    return { kind: "fact", label: `${who} · CEO`, value: v.label, detail: desc.slice(3), copy: v.label, src };
  }
  if (w.fact === "distance") {
    const b = d.b;
    if (!b || !b.label || !Array.isArray(b.v) || !b.v.length || !Number.isFinite(v.lat) || !Number.isFinite(b.v[0].lat)) return null;
    const km = hav(v, b.v[0]), mi = km / 1.609344;
    return { kind: "fact", label: `${who} to ${b.label} · straight line`, value: `${fmtNum(km, 3)} km`, detail: `${Math.round(mi).toLocaleString("en-US")} mi as the crow flies`, copy: `${Math.round(km)} km`, src };
  }
  return wdMore(w, d, who, desc, d.src || src);
};
// ----- Task 334: the newer facts (server/03-data wdFor: d.v = the asked property's current values, d.x = a few more) -----
// Units by Wikidata item: [kind, factor to the base unit] (km², km, kg, minutes, u = dalton)
const WD_U = { Q712226: ["area", 1], Q232291: ["area", 2.589988110336], Q35852: ["area", 0.01], Q25343: ["area", 1e-6], Q828224: ["len", 1], Q11573: ["len", 0.001], Q253276: ["len", 1.609344], Q11570: ["kg", 1], Q41803: ["kg", 0.001], Q613726: ["kg", 1e21], Q11574: ["min", 1 / 60], Q7727: ["min", 1], Q25235: ["min", 60], Q483261: ["u", 1], Q4859: ["u", 1], "g/mol": ["gmol", 1] };
const wdQty = (vs, kind) => { for (const v of vs || []) { const u = v && WD_U[v.unit], a = v ? Number(v.amount) : NaN; if (u && u[0] === kind && Number.isFinite(a) && a > 0) return a * u[1]; } return null; };
const big = (x) => (x >= 1e15 ? fmtNum(x, 4).replace(/\^(−?\d+)/, (_, e) => [...e].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"["0123456789".indexOf(c)] || "⁻").join("")) : x >= 1e6 && x < 1e15 ? `${fmtNum(x / 10 ** (3 * Math.floor(Math.log10(x) / 3)), 4)} ${["million", "billion", "trillion"][Math.floor(Math.log10(x) / 3) - 2]}` : fmtNum(x, 6));
const deg = (x, pos, neg) => `${fmtNum(Math.abs(x), 6)}° ${x >= 0 ? pos : neg}`;
const names = (vs, n) => (vs || []).map((v) => v && v.label).filter(Boolean).slice(0, n);
const wdMore = (w, d, who0, desc, src) => {
  const who = who0.charAt(0).toUpperCase() + who0.slice(1);
  const v = d.v[0], x = d.x || {}, one = (k, label, value, detail, copy) => ({ kind: "fact", label: `${who} · ${label}`, value, detail: detail || desc.slice(3), copy: copy || value, src });
  switch (w.fact) {
    case "capital": case "currency": case "president": case "pm": {
      if (!v.label) return null;
      return one(0, { capital: "capital", currency: "currency", president: "head of state", pm: "head of government" }[w.fact], v.label, d.v.length > 1 ? `also ${names(d.v.slice(1), 3).join(", ")}` : "");
    }
    case "languages": case "director": {
      const ns = names(d.v, w.fact === "director" ? 3 : 6);
      if (!ns.length) return null;
      return one(0, w.fact === "director" ? (ns.length > 1 ? "directors" : "director") : (ns.length > 1 ? "official languages" : "official language"), ns.join(", "));
    }
    case "area": { const a = wdQty(d.v, "area"); return a ? one(0, "area", `${fmtNum(a, 6)} km²`, `${fmtNum(a / 2.589988110336, 6)} sq mi${desc}`, `${plain(a)} km²`) : null; }
    case "length": { const a = wdQty(d.v, "len"); return a ? one(0, "length", `${fmtNum(a, 6)} km`, `${fmtNum(a / 1.609344, 6)} mi${desc}`, `${plain(a)} km`) : null; }
    case "runtime": { const a = wdQty(d.v, "min"); if (!a) return null; const h = Math.floor(Math.round(a) / 60), mn = Math.round(a) % 60; return one(0, "runtime", h ? `${h} h ${mn} min` : `${mn} min`, `${Math.round(a)} minutes${desc}`, `${Math.round(a)} min`); }
    case "coords": {
      if (!Number.isFinite(v.lat) || !Number.isFinite(v.lon)) return null;
      const la = deg(v.lat, "N", "S"), lo = deg(v.lon, "E", "W");
      if (w.sub === "latitude") return one(0, "latitude", la, `longitude ${lo}${desc}`);
      if (w.sub === "longitude") return one(0, "longitude", lo, `latitude ${la}${desc}`);
      return one(0, "coordinates", `${la}, ${lo}`, desc.slice(3), `${v.lat}, ${v.lon}`);
    }
    case "ccode": case "callcode": case "iso": {
      if (typeof v !== "string") return null;
      const more = [x.P298 && `ISO alpha-3 ${x.P298}`, x.P220 && `ISO 639-3 ${x.P220}`, x.P297 && `ISO ${x.P297}`, w.fact !== "callcode" && x.P474 && `calling code ${x.P474}`, x.P78 && `domain ${x.P78}`].filter(Boolean);
      return one(0, w.fact === "callcode" ? "calling code" : d.p === "P218" ? "ISO 639-1 code" : "ISO country code", v, more.join(" · ") || desc.slice(3));
    }
    case "dial": case "iata": case "elemn": case "tld": {
      if (!v.label) return null;
      const what = { dial: `Calling code +${w.s}`, iata: `Airport code ${w.s}`, elemn: `Element ${w.s}`, tld: `Domain ${w.s}` }[w.fact];
      const more = [x.P246 && `symbol ${x.P246}`, x.P2067 && wdQty([x.P2067], "u") && `atomic mass ${fmtNum(wdQty([x.P2067], "u"), 8)} u`, w.fact !== "elemn" && (v.desc || d.desc)].filter(Boolean);
      const val = w.fact === "elemn" ? v.label.charAt(0).toUpperCase() + v.label.slice(1) : v.label;
      return { kind: "fact", label: what, value: val, detail: more.join(" · "), copy: val, src };
    }
    case "symbol": case "amass": case "anum": {
      const sym = w.fact === "symbol" ? v : x.P246, am = wdQty(w.fact === "amass" ? d.v : [x.P2067], "u"), an = w.fact === "anum" ? Number(v.amount) : x.P1086 ? Number(x.P1086.amount) : NaN;
      const head = w.fact === "symbol" ? sym : w.fact === "amass" ? (am ? `${fmtNum(am, 8)} u` : "") : Number.isFinite(an) ? String(an) : "";
      if (!head || typeof head !== "string") return null;
      const more = [w.fact !== "symbol" && typeof sym === "string" && `symbol ${sym}`, w.fact !== "anum" && Number.isFinite(an) && `atomic number ${an}`, w.fact !== "amass" && am && `atomic mass ${fmtNum(am, 8)} u`].filter(Boolean);
      return one(0, { symbol: "symbol", amass: "atomic mass", anum: "atomic number" }[w.fact], head, more.join(" · "));
    }
    case "mass": {
      const kg = wdQty(d.v, "kg"), u = wdQty(d.v, "u");
      if (u && !kg) return one(0, "atomic mass", `${fmtNum(u, 8)} u`);
      return kg ? one(0, "mass", `${big(kg)} kg`, desc.slice(3), `${kg} kg`) : null;
    }
    case "fromearth": {
      const ks = d.v.map((q) => wdQty([q], "len")).filter(Boolean).sort((a, b) => a - b);
      if (!ks.length) return null;
      const lo = ks[0], hi = ks[ks.length - 1], mi = (k) => big(k / 1.609344);
      return { kind: "fact", label: `${who} · distance from Earth`, value: lo === hi ? `${big(lo)} km` : `${big(lo)} to ${big(hi)} km`, detail: lo === hi ? `${mi(lo)} mi` : `closest to farthest · ${mi(lo)} to ${mi(hi)} mi`, copy: `${lo === hi ? plain(lo) : `${plain(lo)}-${plain(hi)}`} km`, src };
    }
    case "molar": {
      const g = wdQty(d.v, "gmol");
      return g ? one(0, "molar mass", `${fmtNum(g, 8)} g/mol`, [v.f && `formula ${v.f}`, desc.slice(3)].filter(Boolean).join(" · ")) : null;
    }
    case "moons": return v.n ? one(0, "moons", v.n, d.desc || "") : null;
  }
  return null;
};

// ----- answers/07-cards.js: CMU course, sports, weather and stock cards from the server's data -----
// ----- CMU course card (CMU Courses' numbers: ScottyLabs course-tool fce.ts aggregateFCEs + user.ts defaults) -----
// Drop 0% response rate, fall + spring only, Pittsburgh only, exact-duplicate rows merged, the 2 most recent counted
// semesters, means weighted by respondents. rating[7] = teaching, rating[8] = course (0-based).
const SEM = { spring: 1, summer: 2, fall: 3 };
const pct = (x) => { const n = parseFloat(String(x ?? "").replace("%", "")); return Number.isFinite(n) ? n : 0; };
const prettyName = (n) => { const m = /^\s*([^,]+),\s*(.+)$/.exec(String(n || "")); const t = (x) => x.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (a, b, c) => b + c.toUpperCase()); return m ? { full: `${t(m[2])} ${t(m[1])}`, last: t(m[1]) } : { full: t(String(n || "").trim()), last: t(String(n || "").trim().split(" ").pop() || "") }; };
const cmuAgg = (rows) => {
  const seen = new Set();
  const ok = (Array.isArray(rows) ? rows : []).filter((r) => {
    if (!r || !Array.isArray(r.rating) || r.rating.length < 9) return false;
    const sem = String(r.semester || "").toLowerCase();
    if (sem !== "fall" && sem !== "spring") return false;
    if (pct(r.responseRate) <= 0 || !(Number(r.numRespondents) > 0)) return false;
    if (r.location && !/pittsburgh/i.test(String(r.location))) return false;
    const k = JSON.stringify(r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const key = (r) => Number(r.year) * 10 + SEM[String(r.semester).toLowerCase()];
  const sems = [...new Set(ok.map(key))].sort((a, b) => b - a).slice(0, 2);
  const use = ok.filter((r) => sems.includes(key(r)));
  if (!use.length) return null;
  const wmean = (rs, f) => { let a = 0, n = 0; for (const r of rs) { const v = Number(f(r)), w = Number(r.numRespondents); if (Number.isFinite(v) && w > 0) { a += v * w; n += w; } } return n ? a / n : null; };
  const latest = use.filter((r) => key(r) === sems[0]);
  const profs = [];
  for (const r of latest) for (const raw of String(r.instructor || "").split(/;|\band\b/)) {
    const nm = raw.trim();
    if (!nm || profs.some((p) => p.raw === nm)) continue;
    const mine = use.filter((x) => String(x.instructor || "").includes(nm));
    profs.push({ raw: nm, ...prettyName(nm), rating: wmean(mine, (x) => x.rating[7]) });
  }
  profs.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const s0 = latest[0];
  return { hrs: wmean(use, (r) => r.hrsPerWeek), teach: wmean(use, (r) => r.rating[7]), course: wmean(use, (r) => r.rating[8]), n: use.reduce((a, r) => a + Number(r.numRespondents), 0), sem: `${String(s0.semester).replace(/^./, (c) => c.toUpperCase())} ${s0.year}`, profs };
};
const one = (x) => (x == null ? "" : (Math.round(x * 10) / 10).toFixed(1));
// c: cmuCourse(q) result; course: {courseID, name, units, prereqs}; fces: rows
const cmuAnswer = (c, course, fces) => {
  if (!c || !c.level || !course || !course.name) return null;
  const agg = cmuAgg(fces);
  const ids = String(course.prereqs || "").match(/\b\d{2}-?\d{3}\b/g) || [];
  const pre = [...new Set(ids.map((x) => (x.includes("-") ? x : `${x.slice(0, 2)}-${x.slice(2)}`)))];
  const parts = [];
  if (course.units != null && String(course.units).trim()) parts.push(`${String(course.units).trim()} units`);
  if (agg && agg.hrs != null) parts.push(`${one(agg.hrs)} hrs/wk`);
  if (agg && agg.course != null) parts.push({ stars: Math.round(agg.course * 10) / 10 });
  if (pre.length) parts.push(`prereq ${pre[0]}${pre.length > 1 ? ` +${pre.length - 1}` : ""}`);
  const profs = agg ? agg.profs.map((p) => ({ full: p.full, last: p.last, r: one(p.rating) })) : [];
  return { kind: "cmu", label: "CMU Courses", title: `${c.id} ${course.name}`, href: `https://cmucourses.com/course/${c.id}`, parts, sem: agg ? agg.sem : "", profs, prof: !!c.prof, copy: "" };
};

// ----- Sports card (Round 5 5.1.3, task 85) from the server's ESPN game ({state pre|in|post, detail, date, away, home,
// league, week, tv, play, poss, last, next, rec, stand}) -----
// Two views, one frame (head + meta right, one piece, facts): "game" = a live game, one that started in the last 24 h
// (tonight / last night) or one starting in the next 16 h (today): the two scores in value size, records under the
// names, line score; "team" = no game today: Last and Next rows (opponent, result or date + TV) and the standing.
const spDay = (t, now, time) => {
  const d = new Date(t), dd = dayDiff(d, now);
  const tm = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const day = dd === 0 ? "Today" : dd === -1 ? "Tomorrow" : dd === 1 ? "Yesterday" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return time ? `${day} ${tm}` : day;
};
const spDash = (x) => String(x || "").replace(/-/g, "–");
const sportsAnswer = (g, now = Date.now()) => {
  if (!g || !g.away || !g.home || !g.away.abbr || !g.home.abbr || !["pre", "in", "post"].includes(g.state)) return null;
  const t = Date.parse(g.date), ok = Number.isFinite(t);
  const side = (x) => ({ abbr: x.abbr, name: x.name || x.abbr, logo: x.logo || "", score: x.score || "", winner: !!x.winner, record: spDash(x.record) });
  const teams = [side(g.away), side(g.home)];
  const game = g.state === "in" || (ok && g.state === "post" && now - t < 24 * 3600000) || (ok && g.state === "pre" && t - now < 16 * 3600000);
  const mine = (e) => (e.home.abbr === g.team ? [e.home, e.away] : e.away.abbr === g.team ? [e.away, e.home] : null);
  const row = (e, last) => {
    const m = e && mine(e), et = e && Date.parse(e.date);
    if (!m || !Number.isFinite(et)) return null;
    const [me, op] = m;
    return { opp: { abbr: op.abbr, name: op.name || op.abbr, logo: op.logo || "" }, at: me === e.home ? "vs" : "at", res: last ? (me.winner ? "W" : op.winner ? "L" : "T") : "", score: last ? `${me.score}–${op.score}` : "", when: last ? spDay(et, now, false) : [spDay(et, now, true), e.tv].filter(Boolean).join(" · ") };
  };
  const last = row(g.last, true), next = row(g.next, false);
  if (!game && (last || next)) {
    return { kind: "sports", mode: "team", label: [g.league, g.teamName || g.team].filter(Boolean).join(" · "), status: "ESPN", live: false, teams, last, next, stand: [spDash(g.rec), g.stand].filter(Boolean).join(" · "), copy: "" };
  }
  // Line score: periods + T, only when both teams have the same number of periods
  const la = Array.isArray(g.away.lines) ? g.away.lines : [], lh = Array.isArray(g.home.lines) ? g.home.lines : [];
  const lines = g.state !== "pre" && la.length && la.length === lh.length ? { heads: [...la.map((_, i) => String(i + 1)), "T"], rows: [[g.away.abbr, ...la, g.away.score], [g.home.abbr, ...lh, g.home.score]] } : null;
  const status = g.state === "in" ? (g.detail || "Live") : g.state === "post" ? (g.detail || "Final") : [ok ? spDay(t, now, true) : "", g.tv].filter(Boolean).join(" · ") || "Next game";
  return { kind: "sports", mode: "game", label: [g.league, g.week].filter(Boolean).join(" · "), live: g.state === "in", status, teams, showScore: g.state !== "pre", lines, play: g.state === "in" ? String(g.play || "") : "", poss: g.state === "in" ? String(g.poss || "") : "", copy: g.state === "pre" ? "" : `${g.away.abbr} ${g.away.score} – ${g.home.score} ${g.home.abbr}` };
};

// ----- Weather card (Round 5 5.1.2, task 85) from the server's /wx ({place, at, now, hours, days}, °C) -----
// Condition words and icon by WMO code (Open-Meteo's weather_code)
const wxCond = (code, day = 1) => {
  const c = Number(code);
  const n = day ? "" : "n";
  if (c === 0) return ["Clear", day ? "sun" : "moon"];
  if (c === 1) return ["Mostly clear", day ? "sun" : "moon"];
  if (c === 2) return ["Partly cloudy", `part${n}`];
  if (c === 3) return ["Cloudy", "cloud"];
  if (c === 45 || c === 48) return ["Fog", "fog"];
  if (c >= 51 && c <= 57) return ["Drizzle", "rain"];
  if (c === 66 || c === 67) return ["Freezing rain", "rain"];
  if (c >= 61 && c <= 65) return [c === 65 ? "Heavy rain" : "Rain", "rain"];
  if (c >= 71 && c <= 77) return [c === 75 ? "Heavy snow" : "Snow", "snow"];
  if (c >= 80 && c <= 82) return ["Showers", "rain"];
  if (c === 85 || c === 86) return ["Snow showers", "snow"];
  if (c >= 95) return ["Thunderstorms", "storm"];
  return ["", "cloud"];
};
// °F on devices whose region uses it (US and a few others), °C everywhere else
const wxFahr = (locale) => /-(US|LR|MM|BS|BZ|KY|PW|FM|MH)\b/i.test(String(locale || ""));
const wxHour = (iso) => { const h = Number(String(iso).slice(11, 13)); return Number.isFinite(h) ? `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}` : ""; };
const wxDay = (ymd) => { const t = Date.parse(`${ymd}T12:00:00Z`); return Number.isFinite(t) ? new Date(t).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }) : ""; };
const SNOWY = (code) => (code >= 71 && code <= 77) || code === 85 || code === 86;
const wxAnswer = (w, { f = true, now = Date.now() } = {}) => {
  if (!w || !w.now || !Array.isArray(w.hours) || !Array.isArray(w.days) || w.days.length < 2 || w.hours.length < 12 || !Number.isFinite(w.now.c)) return null;
  const T = (c) => (Number.isFinite(c) ? Math.round(f ? c * 9 / 5 + 32 : c) : null);
  const deg = (c) => (T(c) == null ? "" : `${T(c)}°`);
  const pct = (p) => (Number.isFinite(p) && p >= 20 ? `${Math.round(p / 10) * 10}%` : "");
  const [cond, icon] = wxCond(w.now.code, w.now.day);
  const today = w.days[0];
  // One plain line only when it matters: precipitation >= 50% in the next 12 hours (when it starts, or until when if
  // it's already falling); else nothing
  let line = "";
  const h12 = w.hours.slice(0, 12), wet = (h) => Number.isFinite(h.p) && h.p >= 50;
  const first = h12.findIndex(wet);
  if (first >= 0) {
    const word = SNOWY(h12[first].code) || SNOWY(w.now.code) ? "Snow" : "Rain", max = Math.max(...h12.slice(first).map((h) => h.p || 0));
    const nowWet = /rain|snow|storm/.test(icon);
    const stop = h12.findIndex((h, i) => i > first && !wet(h));
    if (!nowWet) line = `${word} from ${wxHour(h12[first].t)}, ${Math.round(max / 10) * 10}%`;
    else if (stop > 0) line = `${word} until ${wxHour(h12[stop].t)}`;
  }
  const cell = (h) => { const [, ic] = wxCond(h.code, h.day); return { h: wxHour(h.t), icon: ic, t: deg(h.c), p: pct(h.p) }; };
  const every = (n, k) => w.hours.filter((_, i) => i % n === 0).slice(0, k).map(cell);
  // Week: one shared scale for every row's low-high bar (the week read in one look), today's now dot on it
  const days = w.days.slice(0, 7).filter((d) => Number.isFinite(d.hi) && Number.isFinite(d.lo));
  const lo = Math.min(...days.map((d) => d.lo), w.now.c), hi = Math.max(...days.map((d) => d.hi), w.now.c), span = Math.max(1, hi - lo);
  const frac = (x) => Math.round(((x - lo) / span) * 1000) / 1000;
  const week = days.map((d, i) => ({ name: i === 0 ? "Today" : wxDay(d.d), icon: wxCond(d.code, 1)[1], p: pct(d.p), lo: deg(d.lo), hi: deg(d.hi), a: frac(d.lo), b: frac(d.hi), ...(i === 0 ? { dot: frac(Math.min(Math.max(w.now.c, d.lo), d.hi)) } : {}) }));
  const at = Number.isFinite(w.at) ? new Date(w.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
  const stale = Number.isFinite(w.at) && now - w.at > 3600000;
  return {
    kind: "wx", label: w.place || "", src: `Open-Meteo · ${stale ? "as of " : ""}${at}`, unit: f ? "F" : "C",
    value: deg(w.now.c), icon, cond: [cond, Number.isFinite(w.now.feels) ? `Feels like ${deg(w.now.feels)}` : ""].filter(Boolean).join(" · "),
    hi: deg(today.hi), lo: deg(today.lo), line, h2: every(2, 12), h3: every(3, 8), week,
    copy: `${deg(w.now.c)}${f ? "F" : "C"}${cond ? `, ${cond}` : ""}, ${w.place || ""}`.replace(/, $/, ""),
  };
};

// ----- Stock / index / crypto card (Round 5 5.1.1, task 85) from the server's /stk (Yahoo chart, resolved there) -----
// Which searches: "$AAPL", "<name or ticker> stock [price|quote]", "<name> share price", "stock price <name>", an index
// by name ("dow", "s&p 500", "nasdaq"), a coin with a price word ("bitcoin price", "eth usd"). Only these words go to
// this server (V5); "stocks" (plural) and kinds of stock ("penny stock", "best stock") are lists, not one answer, and
// "stock X" alone is mostly not a company ("stock market", "stock photos"): only "stock price/quote (of) X".
const STK_NOT = /^(?:how|what|whats|why|when|where|which|who|should|is|are|can|do|does|best|top|cheap|cheapest|buy|sell|good|penny|growth|dividend|value|blue chip|meme|ai|tech|oil|energy|common|preferred|free|hot|trending|undervalued|my|a|an|crypto|stock|stocks|share|shares)\b/i;
const STK_COINS = /^(?:bitcoin|btc|ethereum|eth|ether|solana|sol|dogecoin|doge|xrp|ripple|cardano|ada|litecoin|ltc|bnb|tron|polkadot|chainlink|avalanche|shiba inu|shiba|monero|tether|usdc|toncoin|stellar)$/i;
const STK_IDXQ = /^(?:the )?(?:dow(?: jones)?(?: industrial average)?|djia|s ?& ?p(?: 500)?|s and p(?: 500)?|sp ?500|spx|nasdaq(?: composite| 100)?|ndx|russell(?: 2000)?|vix|ftse(?: 100)?|nikkei(?: 225)?|dax)$/i;
const stkQuery = (q) => {
  const s = String(q || "").trim().replace(/\s+/g, " ").replace(/[?!.]+$/, "");
  if (!s || s.length > 60) return null;
  let m;
  if ((m = /^\$([a-z]{1,5}(?:\.[a-z])?)$/i.exec(s))) return { p: `$${m[1].toUpperCase()}` };
  const idx = s.replace(/\s+(?:index|today|now|price|stock|points|live)$/i, "");
  if (STK_IDXQ.test(idx)) return { p: idx };
  if ((m = /^(.+?)\s+(?:price|price today|price now|live price|usd|to usd|in usd|price in usd|price usd|value|value today)$/i.exec(s)) && STK_COINS.test(m[1])) return { p: m[1] };
  m = /^(.+?)\s+(?:stock|stock price|stock quote|stock price today|stock today|stock now|share price|share price today|shares price|stock value|ticker)$/i.exec(s) || /^(?:stock price|share price|stock quote)\s+(?:of\s+|for\s+)?(.+)$/i.exec(s);
  if (!m) return null;
  const n = m[1].replace(/^the\s+/i, "").trim();
  if (!n || n.split(" ").length > 4 || STK_NOT.test(n) || /^(?:chicken|beef|vegetable|veggie|veg|fish|bone|bones|soup|ham|turkey|pork|dashi|taking|take|took|rolling|laughing|live|out of|in|car|card|paper|blank|film|lumber|feed|rootstock|seed)$/i.test(n) || // task 240: broth and idioms
      !/^[$a-z0-9][a-z0-9 .&'’-]*$/i.test(n)) return null;
  return { p: n };
};
const STK_RW = { "1d": "today", "5d": "past 5 days", "1mo": "past month", "6mo": "past 6 months", "1y": "past year", "5y": "past 5 years" };
// 232.15, 41,234.56, 0.1234, 0.00002345 (prices); 52.3M (volume)
const stkNum = (x) => {
  if (!Number.isFinite(x)) return "";
  const a = Math.abs(x);
  if (a >= 1) return x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (a === 0) return "0.00";
  return Number(x.toPrecision(4)).toString();
};
const stkVol = (v) => (!Number.isFinite(v) || v <= 0 ? "" : v >= 1e12 ? `${(v / 1e12).toFixed(2)}T` : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : String(Math.round(v)));
// "▲ 2.31 (1.00%)" / "▼ 0.42 (0.18%)": the arrow carries the direction too, never colour alone (V4)
const stkChg = (price, base) => {
  if (!Number.isFinite(price) || !Number.isFinite(base) || base === 0) return { t: "", dir: "flat" };
  const d = price - base, pct = (d / base) * 100;
  const dir = Math.abs(d) < 1e-9 ? "flat" : d > 0 ? "up" : "down";
  return { t: `${dir === "down" ? "▼" : dir === "up" ? "▲" : ""} ${stkNum(Math.abs(d))} (${Math.abs(pct).toFixed(2)}%)`.trim(), dir };
};
const stkWhen = (ms, tz, withDay) => { try { return new Date(ms).toLocaleString("en-US", { ...(tz ? { timeZone: tz, timeZoneName: "short" } : {}), ...(withDay ? { month: "short", day: "numeric" } : {}), hour: "numeric", minute: "2-digit" }); } catch { return ""; } };
// The server's 1D answer (+ the chosen range's points) -> the card's data
const stkAnswer = (s, { r = "1d", rs = null, now = Date.now() } = {}) => {
  if (!s || !Number.isFinite(s.price) || !Number.isFinite(s.prev) || !Array.isArray(s.pts) || s.pts.length < 2) return null;
  const cur = rs && r !== "1d" ? rs : s;
  if (!cur || !Array.isArray(cur.pts) || cur.pts.length < 2) return null;
  const price = r === "1d" ? s.price : Number.isFinite(cur.price) ? cur.price : s.price;
  const base = r === "1d" ? s.prev : cur.base;
  const c = stkChg(price, base);
  const crypto = s.kind === "crypto" || s.type === "crypto", index = s.kind === "index" || s.type === "index";
  const tz = crypto ? "" : s.tz;
  const pt = s.t || (!crypto && !s.open && s.sess && s.sess[1]) || 0; // the price's own time, never the time it was fetched (task 155)
  let meta = !pt ? "Price time unknown" : crypto || s.open ? `As of ${stkWhen(pt, crypto ? "" : tz, false)}` : `At close: ${stkWhen(pt, tz, true)}`;
  if (!crypto && !s.open && s.ext && Number.isFinite(s.ext.price)) { const e = stkChg(s.ext.price, s.price); meta += ` · ${s.ext.label} ${stkNum(s.ext.price)} ${e.t}`; }
  const stale = Number.isFinite(s.at) && now - s.at > 3600000;
  const src = `${s.delay > 0 ? `Delayed ${s.delay} min` : "Yahoo Finance"}${stale ? ` · as of ${stkWhen(s.at, "", false)}` : ""}`;
  const sub = crypto ? (s.tick || "") : index ? "Index" : [s.tick, s.exch].filter(Boolean).join(" · ");
  const facts = [["Open", stkNum(s.openPx)], ["High", stkNum(s.hi)], ["Low", stkNum(s.lo)], ["Prev close", stkNum(s.prev)], ["Volume", stkVol(s.vol)]].filter((f) => f[1]);
  const w52 = Array.isArray(s.w52) && s.w52[1] > s.w52[0] ? { lo: stkNum(s.w52[0]), hi: stkNum(s.w52[1]), at: Math.round(Math.min(1, Math.max(0, (s.price - s.w52[0]) / (s.w52[1] - s.w52[0]))) * 1000) / 1000 } : null;
  return {
    kind: "stk", label: s.name || s.tick || "", sub, src, value: stkNum(price), cur: s.cur || "", chg: c.t, dir: c.dir, when: STK_RW[r] || "", meta, r,
    chart: { pts: cur.pts, base, prev: r === "1d" && !crypto, x0: r === "1d" && s.sess ? s.sess[0] : cur.pts[0][0], x1: r === "1d" && s.sess ? s.sess[1] : cur.pts[cur.pts.length - 1][0], tz, day: r === "1d" || r === "5d" },
    facts, w52, copy: `${s.tick || s.name} ${stkNum(price)}${s.cur ? ` ${s.cur}` : ""}`,
  };
};

// ----- answers/08-kp-glance.js: knowledge panel (which searches, does it agree), glance card, compare, songs -----
// ----- Knowledge panel (spec 3): which searches ask for one, and whether the results back it up -----
// Short name-like searches only: no question, task, shopping or command words (those want results or an answer)
const KP_NOT = /^(?:how|what|whats|why|when|where|who|whos|which|is|are|was|do|does|did|can|could|should|will|define|weather|time|best|top|cheap|buy|download|install|watch|play|login|log|sign|free|near|latest|new)\b|\b(?:vs|versus|or|near me|review|reviews|price|prices|deal|deals|stock|tutorial|login|error|errors|support|setup|fix|not working|lyrics|meaning|tickets|hours|menu|coupon|codes?|app|apk|wallpaper|jobs|careers|salary|today|tonight|score|schedule|news|recipe|pdf|reddit)\b/i;
// "X specs", "X price", "X release date"… ask for the panel about X (a product's panel has those facts)
const KP_ASK = / (?:specs|spec sheet|specifications|tech specs|price|msrp|launch price|release date|discontinued|end of production|lyrics|song lyrics|song meaning|chords|guitar chords)$/i;
// A song's words or chords asked for: the song itself has the card (v172 ⚑ "song info" in the top box)
const kpSongAsk = (q) => / (?:lyrics|song lyrics|song meaning|chords|guitar chords)$/i.test(String(q || "").trim());
// Model numbers (ps5, s24, m1, rtx4090, a7iv) are names; other letter-digit words (tracking numbers, code) aren't
const KP_MODEL = /^\p{L}{1,4}\d{1,5}\p{L}{0,3}$/u;
// Task 274: a place asked about by its size ("population of portugal", "whats the population of canada", "how big is
// texas", "portugal population") is the place: the card's name is the place alone. And a site word ("toaster ovens
// wikipedia", "wikipedia toaster ovens") is where to look, not part of the name (task 270).
const KP_PLACE_ASK = [/^(?:what(?:'?s| is| are) )?(?:the )?(?:total )?(?:population|area|land area) (?:of|in) (?:the )?(.+)$/i, /^how (?:big|large) is (?:the )?(.+)$/i, /^how many people (?:live|are) in (?:the )?(.+)$/i, /^(.+?) population$/i];
const KP_WIKI = /^(?:wikipedia|wiki) (?=\S)|(?<=\S) (?:on |in |from )?(?:wikipedia|wiki)$/i;
const kpQuery = (q) => {
  let s = String(q || "").trim().replace(/\s+/g, " ").replace(/[?!.]+$/, "").replace(KP_WIKI, "").replace(KP_ASK, "");
  for (const re of KP_PLACE_ASK) { const m = re.exec(s); if (m) { s = m[1]; break; } }
  if (s.length < 2 || s.length > 60 || s.split(" ").length > 5) return null;
  if (!/^[\p{L}\d][\p{L}\d .'&-]*$/u.test(s) || /^[\d .-]+$/.test(s) || KP_NOT.test(s)) return null;
  // Code-like words (useEffect, 1Z999…) aren't names of things
  if (/\p{Ll}\p{Lu}/u.test(s) || s.split(" ").some((w) => /\d\p{L}|\p{L}\d/u.test(w) && !KP_MODEL.test(w))) return null;
  return s;
};
// Titles compared without case, underscores/hyphens or a "(qualifier)"
const kpNorm = (t) => String(t || "").toLowerCase().replace(/[_-]+/g, " ").replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
// The panel shows only when a result is that same article: Wikipedia itself (that result is then hidden: the panel
// replaces it), or the same article on Wikiwand (a Wikipedia mirror) or Britannica (on the user's engines no
// Wikipedia result came back in 50 recorded searches; Britannica's article is the same evidence that this meaning
// is the one the results are about). Returns {ok, wiki: [indices of Wikipedia results]}.
// hosts: a product's own and its maker's official sites (apple.com for an iPhone): a result there backs it up too
// An encyclopedia page names the same thing when its address is the title, or the title plus words the thing's own
// description carries (britannica.com/science/lithium-chemical-element for Lithium, "chemical element with symbol
// Li": v134, the card never showed there), so a page about another meaning of the name never counts
const kpMatch = (title, urls, hosts = [], desc = "") => {
  const t = kpNorm(title), wiki = [];
  const dw = new Set(kpNorm(desc).split(" ").filter(Boolean));
  const same = (slug) => { const x = kpNorm(slug); if (x === t) return true; if (!t || !x.startsWith(`${t} `)) return false; const rest = x.slice(t.length + 1).split(" ").filter(Boolean); return rest.length > 0 && rest.every((w) => dw.has(w)); };
  let ok = false;
  if (!t) return { ok, wiki };
  (urls || []).forEach((h, i) => {
    let u;
    try { u = new URL(h); } catch { return; }
    let path;
    try { path = decodeURIComponent(u.pathname); } catch { path = u.pathname; }
    const host = u.hostname.replace(/^www\./, "");
    let m;
    if (/^en\.(?:m\.)?wikipedia\.org$/.test(host) && (m = /^\/wiki\/([^/]+)$/.exec(path)) && same(m[1])) { ok = true; wiki.push(i); }
    else if (host === "wikiwand.com" && (m = /^\/en\/(?:articles\/)?([^/]+)$/.exec(path)) && same(m[1])) ok = true;
    else if ((hosts || []).some((x) => host === x || host.endsWith(`.${x}`))) ok = true;
    else if (host === "britannica.com" && (m = /^\/(?:topic|biography|place|science|art|technology|event|animal|plant|money|sports|summary)\/([^/]+)/.exec(path)) && same(m[1])) ok = true;
  });
  return { ok, wiki };
};
// v234 (NEXT task 41(d), Alex 2026-12-08: a perfume search got a card about a plant; "theres always a time and
// place"): a Wikidata card shows only when the page-1 results clearly agree on the thing AND its kind. items: the top
// results in page order, [{url, text}] (text = title + snippet). Most of the top 5 must be about it: the thing's own
// encyclopedia page or official site (kpMatch), or a result whose title, snippet or address names it (the name's
// words in a row). Its kind: when results name it, at least one also says what it is (a word of the thing's own
// description that the name and the search don't already hold: "planet" vs "element" for Mercury); a description with
// no such word passes on the name alone. Pure (no clock, no order dependence beyond the results' own).
const kpAgree = (kp, items, q = "") => {
  if (!kp || !kp.name || !kp.title) return false;
  const top = (items || []).filter((r) => r && r.url).slice(0, 5);
  if (!top.length) return false;
  const name = kpWords0(String(kp.name).replace(/\s*\([^)]*\)\s*$/, "")).join(" ");
  let sh = ""; try { sh = kp.site ? new URL(kp.site).hostname.replace(/^www\./, "") : ""; } catch {}
  const hosts = [...(kp.hosts || []), ...(sh ? [sh] : [])];
  const skip = new Set([...meanWords(kp.name), ...meanWords(q)]);
  const own = new Set([...meanWords(kp.desc)].filter((w) => !skip.has(w)));
  // task 213: results about a place (Iceland, Kyoto) say what it is by travel talk, seldom by its description's words
  if (kp.type === "place") for (const w of meanWords("travel visit tourism tourist guide hotels flights attractions population capital")) if (!skip.has(w)) own.add(w);
  const path = (h) => { try { const p = new URL(h).pathname; try { return decodeURIComponent(p); } catch { return p; } } catch { return ""; } };
  let about = 0, named = 0, kind = 0;
  for (const r of top) {
    if (kpMatch(kp.title, [r.url], hosts, kp.desc).ok) { about++; continue; }
    const w = ` ${kpWords0(`${r.text || ""} ${path(r.url)}`).join(" ")} `;
    if (!name || !w.includes(` ${name} `)) continue;
    about++; named++;
    if (!own.size || [...meanWords(`${r.text || ""} ${path(r.url).replace(/[-_/]+/g, " ")}`)].some((x) => own.has(x))) kind++;
  }
  return about * 2 > top.length && (named === 0 || kind > 0);
};
// v194: the card's thing comes from the RESULTS, not from trimming the search (v193 kpShorter cut "<name> <what>"
// searches by word count, so "how did <name> die" never got a card). Most of the top results' titles name it:
// (1) an encyclopedia article among the top 10 (English Wikipedia / Wikiwand) whose title most of the top 6 results
// carry in their title or address -> {wiki: its title}; (2) else the longest run of 2-4 words most of the top 6 titles carry -> {name}.
// The page still shows a card only when kpMatch passes. items: [{url, title}] in the engines' order.
const KP_SITE = /\s[-|·–—:]\s/;
const kpWords0 = txtWords;
const kpEnc = (h) => {
  let u; try { u = new URL(h); } catch { return ""; }
  let p; try { p = decodeURIComponent(u.pathname); } catch { p = u.pathname; }
  const host = u.hostname.replace(/^www\./, ""), m = /^en\.(?:m\.)?wikipedia\.org$/.test(host) ? /^\/wiki\/([^/:]+)$/.exec(p) : host === "wikiwand.com" ? /^\/en\/(?:articles\/)?([^/:]+)$/.exec(p) : null;
  return m ? m[1].replace(/_/g, " ").trim() : "";
};
const kpFromResults = (items) => {
  const top = (items || []).filter((r) => r && r.url).slice(0, 10);
  // each title without its site name (the last " - " / " | " part), as words
  // ...plus its address's path words (history.com/.../frank-sinatra-dies names it even when the title is cut short)
  const path = (h) => { try { const p = new URL(h).pathname; try { return decodeURIComponent(p); } catch { return p; } } catch { return ""; } };
  const ts = top.slice(0, 6).map((r) => { const ps = String(r.title || "").split(KP_SITE); return kpWords0(ps.length > 1 ? ps.slice(0, -1).join(" ") : ps[0]); });
  const tu = top.slice(0, 6).map((r, i) => [...ts[i], "\u0000", ...kpWords0(path(r.url))]);
  if (ts.length < 2) return null;
  const pad = tu.map((w) => ` ${w.join(" ")} `), most = (k) => k * 2 > ts.length;
  const share = (name) => { const w = kpWords0(name).join(" "); return w ? pad.filter((t) => t.includes(` ${w} `)).length : 0; };
  for (const r of top) { const t = kpEnc(r.url); if (t && most(share(t.replace(/\s*\([^)]*\)\s*$/, "")))) return { wiki: t }; }
  const seen = new Map();
  for (const w of ts) for (let n = 2; n <= 4; n++) for (let i = 0; i + n <= w.length; i++) { const g = w.slice(i, i + n); if (MEAN_STOP.has(g[0]) || MEAN_STOP.has(g[n - 1]) || g.every((x) => /^\d+$/.test(x))) continue; const k = g.join(" "); if (!seen.has(k)) seen.set(k, share(k)); }
  let best = "";
  for (const [g, k] of seen) if (most(k) && (g.split(" ").length > best.split(" ").length || (g.split(" ").length === best.split(" ").length && k > (seen.get(best) || 0)))) best = g;
  return best ? { name: best } : null;
};

// ----- Glance card (v104, the mockup the user approved): name, a muted what-it-is line, a few decision facts, one
// action + the source. GLANCE_ROWS is that layout's fact slots (4-5 rows in all), not a cutoff on worth.
const GLANCE_ROWS = 4; // v140: a song's artist, album, year and length
// v220 (NEXT task 21, Alex 2026-12-07: "i dont want random snippet info every time i want the same info for every
// search"; SPEC.md The card): every card of a kind shows the SAME fields in the SAME order, whatever the
// search's wording and whichever source filled it (Wikidata/Wikipedia, the pages' JSON-LD, GitHub/npm/PyPI, or the
// PC's model for a search no structured source covers). A field with no value is simply not a row (never a gap).
// Keys: the kinds server/03 KP_TYPES (Wikidata), qvFrom (JSON-LD) and the model (GLANCE_SYS) name; the labels are the
// row labels. A fact whose key isn't one of its kind's fields (or an alias of one) never shows.
const CARD_KINDS = {
  // v231 (task 41, SPEC.md The card + task 41(c)): one label per meaning everywhere (Length for every duration,
  // Made by for every maker, Price for the current price); Founders, Built, List/Launch price, Running time,
  // Developer/Manufacturer, Discontinued/Predecessor/Successor, Occupation, Genre/Label extras gone; app + language
  // folded into software. Product: its 4 fields, then at most 4 specs (PRODUCT_SPECS) in this order.
  person: ["Born", "Died", "Known for"],
  place: ["Country", "Population", "Area"],
  company: ["Founded", "CEO", "Headquarters"],
  structure: ["Location", "Height", "Opened", "Architect"],
  film: ["Ratings", "Released", "Director", "Length"],
  show: ["First aired", "Network", "Seasons"],
  song: ["Artist", "Album", "Released", "Length"],
  album: ["Artist", "Released", "Label"],
  book: ["Author", "Published", "Series"],
  game: ["Made by", "Released", "Platforms"],
  band: ["Origin", "Formed", "Genre"],
  software: ["Made by", "Latest version", "Runs on", "Price"],
  medication: ["Used for", "Side effects"],
  product: ["Price", "Rating", "Released", "Made by", "Processor", "Display", "Memory", "Storage", "Battery", "Graphics", "Camera", "Engine", "Power", "Weight", "OS"],
  recipe: ["Total time", "Serves", "Calories", "Rating"],
  business: ["Address", "Hours", "Rating", "Phone"],
};
const PRODUCT_SPECS = 4;
// Kinds sources or the model name that are one of the kinds above (v231: app + language are software)
const KIND_ALIAS = { app: "software", language: "software", "programming language": "software", organization: "company", organisation: "company", landmark: "structure", building: "structure", medicine: "medication", shop: "business", restaurant: "business" };
const cardKind = (k) => { const t = String(k || "").toLowerCase().trim(); return CARD_KINDS[t] ? t : KIND_ALIAS[t] || ""; };
// Other names sources use for the same field (lowercase -> label); per kind where a word means different fields
const CARD_ALIAS = {
  "": { cpu: "Processor", chip: "Processor", chipset: "Processor", soc: "Processor", screen: "Display", "screen size": "Display", "display size": "Display", ram: "Memory", capacity: "Storage", "battery life": "Battery", "output power": "Power", "power output": "Power", "release date": "Released", "released": "Released", "price": "Price", "list price": "Price", "launch price": "Price", "msrp": "Price", "time": "Total time", "total": "Total time", "servings": "Serves", "yield": "Serves", "opening hours": "Hours", "open": "Hours", "phone number": "Phone", "version": "Latest version", "latest": "Latest version", "platform": "Runs on", "platforms": "Runs on", "operating system": "Runs on", "os": "OS", "running time": "Length", "runtime": "Length", "length": "Length", "duration": "Length", "directed by": "Director", "headquarters": "Headquarters", "hq": "Headquarters", "author": "Author", "writer": "Author", "developer": "Made by", "manufacturer": "Made by", "maker": "Made by", "made by": "Made by", "designed by": "Made by", "publisher": "Made by", "brand": "Made by", "artist": "Artist", "singer": "Artist", "performer": "Artist", "network": "Network", "channel": "Network", "seasons": "Seasons" },
  book: { released: "Published", "publication date": "Published", year: "Published", publisher: "" },
  film: { "release date": "Released", year: "Released" },
  show: { released: "First aired", premiered: "First aired", "first episode": "First aired", "original network": "Network" },
  song: { year: "Released" },
  album: { year: "Released" },
  game: { year: "Released", platform: "Platforms", platforms: "Platforms" },
  band: { "formed in": "Formed", "years active": "Formed", from: "Origin" },
  person: { "date of birth": "Born", birth: "Born", "date of death": "Died", death: "Died", "notable work": "Known for", "notable works": "Known for", "known for": "Known for", occupation: "Known for", profession: "Known for" },
  place: { pop: "Population", "population": "Population" },
  company: { ceo: "CEO", "founded in": "Founded", "chief executive": "CEO" },
  structure: { built: "Opened", completed: "Opened", "opened in": "Opened" },
  product: { platform: "OS", platforms: "OS", "operating system": "OS" },
  recipe: { "cook time": "Total time", "prep time": "Total time", "ready in": "Total time" },
  business: { location: "Address", "hours today": "Hours" },
};
const kindKey = (t) => String(t || "").toLowerCase().replace(/[:_]+/g, " ").replace(/\s+/g, " ").trim();
// facts [{k, v}] -> the kind's fields only, in the kind's order, labelled the kind's way; an unknown kind keeps the
// source's own order (Wikidata's generic list for things of no known kind: fixed per thing, see server/03 KP_ANY)
// v282 (task 42; SPEC.md The card, Alex: "the same exact card no priority in order. simply highlighted clenly"): the
// card row the search asks for, from the search words: the row's own label, one of its other names (CARD_ALIAS), or a
// question that asks for it ("how tall" = Height). The card keeps its rows and their order; only that row is marked.
const ASK_FIELD = [[/ how (?:tall|high) /, ["Height"]], [/ how old | age /, ["Born"]], [/ how much | cost /, ["Price"]], [/ how long /, ["Length", "Total time"]], [/ who (?:wrote|is the author) /, ["Author", "Written by"]], [/ who (?:stars|starred|plays|played|acts|acted|is in|was in) /, ["Starring"]], [/ who (?:founded|started) /, ["Founded by"]], [/ who (?:owns|owned) /, ["Owned by"]], [/ who produced /, ["Producer"]], [/ who built /, ["Built by"]], [/ (?:who are|who is) .*members? | members /, ["Members"]], [/ married | wife | husband /, ["Spouse"]], [/ where was .* born /, ["Born in"]], [/ what language /, ["Language", "Written in"]], [/ who created /, ["Created by"]], [/ who directed /, ["Director"]], [/ when (?:was|did) .*(?:built|open|opened|completed) /, ["Opened"]], [/ where /, ["Location", "Address", "Headquarters"]], [/ who (?:made|makes) /, ["Made by"]], [/ when (?:was|is) .* born | birthday /, ["Born"]], [/ (?:open|opening|closing) (?:time|times|hours) | open now | hours /, ["Hours"]], [/ how many people /, ["Population"]]];
const askedField = (q, label) => {
  const s = ` ${String(q || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `, l = String(label || "").trim(), ll = l.toLowerCase();
  if (!ll || s.length < 3) return false;
  if (s.includes(` ${ll} `)) return true;
  for (const [w, to] of Object.entries(CARD_ALIAS[""] || {})) if (to.toLowerCase() === ll && w.length >= 3 && s.includes(` ${w} `)) return true;
  return ASK_FIELD.some(([re, ls]) => ls.some((x) => x.toLowerCase() === ll) && re.test(s));
};
const kindFacts = (kind0, facts) => {
  const fs = (facts || []).filter((f) => f && f.k && f.v);
  const kind = cardKind(kind0) || kind0, want = CARD_KINDS[kind];
  if (!want) return fs;
  const al = { ...CARD_ALIAS[""], ...(CARD_ALIAS[kind] || {}) }, by = new Map();
  for (const f of fs) {
    const k = kindKey(f.k), lab = want.find((w) => w.toLowerCase() === k) || (al[k] && want.includes(al[k]) ? al[k] : "");
    if (lab && !by.has(lab)) by.set(lab, f.u && f.u.length ? { k: lab, v: f.v, u: f.u } : { k: lab, v: f.v });
  }
  const out = want.filter((w) => by.has(w)).map((w) => by.get(w));
  if (kind !== "product") return out;
  const base = want.slice(0, 4);
  return [...out.filter((f) => base.includes(f.k)), ...out.filter((f) => !base.includes(f.k)).slice(0, PRODUCT_SPECS)];
};
// The card's rows: the facts in the order given (the kind's order, kindFacts), the first GLANCE_ROWS. v220: never
// reordered by the search's words (v194 already kept Wikipedia cards in order; product/repo cards still moved a fact
// the search named to the top, so the same product showed its rows in a different order per wording)
// v231: up to 2 x GLANCE_ROWS kept here; glanceClean drops what the name line says, THEN keeps the first GLANCE_ROWS
const glanceFacts = (facts, q, name) => (facts || []).filter((f) => f && f.k && f.v).slice(0, GLANCE_ROWS * 2);
const capFirst = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : "");
// Wikidata's description as the card's what-it-is line, short and plain (v210, NEXT task 13a: "Original song written
// and composed by George Harrison" read like a raw description): no leading "original"/"official", any "written and
// composed by" / "performed by" / "directed by"... becomes "by", and a long one keeps its first clause
const shortWhat = (d) => {
  let t = String(d || "").trim().replace(/\s+/g, " ");
  t = t.replace(/^(?:an?\s+)?(?:original|official)\s+/i, "");
  t = t.replace(/\b(?:(?:written|composed|performed|recorded|sung|produced|directed|created|developed|designed|founded|published|manufactured|released|made)(?:,? and (?:written|composed|performed|recorded|sung|produced|directed|created|developed|designed|published|released))?) by\b/gi, "by");
  if (t.length > 48) { const m = /^(.{12,}?)(?:[,;]\s| \(| - | – )/.exec(t); if (m) t = m[1]; }
  return t;
};
// v238 (Round 2 rules 2 + 4, task 41): keeps up to 2 x GLANCE_ROWS rows; the card draws them in 2 columns on PC when
// every value is short (glanceTwo), so the same GLANCE_ROWS lines hold twice the facts; otherwise (phone, long values)
// only the first GLANCE_ROWS show. Same kind = same height either way.
// v231 (Round 2 rule 2: "no Made by Yamaha on a Yamaha card"): a fact whose value the name line already says (the
// name or the what-it-is line, whole words) is not a row; every card passes through here before it is drawn
const glWords = (t) => txtWords(t).join(" ");
const GLANCE_SHORT = 22; // a value this long or shorter fits half the PC card next to its label
const glanceExtra = (i) => i >= GLANCE_ROWS; // the rows past the one-column height: CSS hides them there (.ct-gl-x), shows them in 2 columns
const glanceTwo = (facts) => Array.isArray(facts) && facts.length > GLANCE_ROWS && facts.every((f) => String(f.v).length <= GLANCE_SHORT && String(f.k).length <= 16);
const glanceClean = (g) => {
  if (!g || !Array.isArray(g.facts)) return g;
  const line = ` ${glWords(`${g.name || ""} ${g.what || ""}`)} `;
  const facts = g.facts.filter((f) => { const v = glWords(f && f.v); return !(v.length >= 3 && /\p{L}/u.test(v) && line.includes(` ${v} `)); }).slice(0, GLANCE_ROWS * 2);
  return facts.length === g.facts.length && facts.every((f, i) => f === g.facts[i]) ? g : { ...g, facts };
};
// task 165 (SPEC.md When it shows, Alex: "if the snippets are terrible then it should be ai ... proactive stuff to make
// sure the snippet is just good"): a card that is about the right thing (kpAgree / namesIt) is drawn only when it is
// also GOOD; else the AI answer keeps the box. Decided from the card's data and the search alone, in the pass that
// draws (page/10 kpPass / productPass, server smCard), so nothing swaps later. Two checks:
// (2) it holds what the search asks for: a search naming a field (CARD_ASK: "price", "how tall", "hours"...) needs
//     that field on the card (a row, or a spare fact it carries: g.more). The card's own name and what-it-is words are
//     taken out of the search first ("The Price Is Right", "Ice Age", "Thriller album" ask nothing).
// (3) it holds what people look its kind up for (CARD_MUST: every group needs one of its fields), whatever is easy to
//     fill: a product without its price, a business without its hours and address is not worth the box.
// Counted on the card's facts before glanceClean (a value the name line already says is still on the card).
// A kind with no entry (repo / package / paper cards) gets only check (2).
const CARD_MUST = {
  person: [["Born"]], place: [["Population"]], company: [["Headquarters", "CEO"]], structure: [["Location"]],
  film: [["Released"], ["Director", "Length", "Ratings"]], show: [["First aired"], ["Network", "Seasons"]],
  song: [["Artist"]], album: [["Artist"], ["Released"]], book: [["Author"]], game: [["Released"], ["Platforms", "Made by"]],
  band: [["Origin", "Genre"]], software: [["Runs on", "Latest version", "Price"]], medication: [["Used for"]],
  product: [["Price"]], recipe: [["Total time"]], business: [["Hours"], ["Address"]],
};
// search words -> the fields that answer them (any one). A field no card carries ("Net worth") = always the AI.
const CARD_ASK = [
  [/ (?:price|prices|cost|costs|how much|msrp) /, ["Price"]], [/ (?:weight|weigh|weighs|how heavy) /, ["Weight"]],
  [/ (?:height|how tall|how high) /, ["Height"]], [/ (?:hours|opening times?|closing times?|open now|open today|when does .* (?:open|close)) /, ["Hours"]],
  [/ (?:population|how many people) /, ["Population"]], [/ (?:age|how old|birthday|date of birth|when was .* born) /, ["Born"]],
  [/ (?:runtime|run time|how long|length|duration) /, ["Length", "Total time"]], [/ (?:calories|kcal) /, ["Calories"]],
  [/ (?:ceo|who runs) /, ["CEO"]], [/ (?:address|where is|where are|located|location) /, ["Address", "Location", "Headquarters", "Country", "Origin"]],
  [/ (?:phone number|telephone|contact number) /, ["Phone"]], [/ (?:release date|released|release|come out|came out) /, ["Released", "First aired", "Published", "Opened"]],
  [/ (?:rating|ratings|reviews?|imdb|rotten tomatoes) /, ["Rating", "Ratings"]], [/ (?:who wrote|author|written by) /, ["Author", "Written by"]],
  [/ (?:who directed|director) /, ["Director"]], [/ (?:seasons|episodes) /, ["Seasons"]], [/ (?:headquarters|hq|headquartered) /, ["Headquarters"]],
  [/ (?:founded|when was .* (?:formed|started)) /, ["Founded", "Formed"]], [/ (?:area|how big|square miles|sq mi|km2) /, ["Area"]],
  [/ (?:battery|battery life) /, ["Battery"]], [/ (?:screen size|display) /, ["Display"]], [/ (?:storage|capacity) /, ["Storage"]],
  [/ (?:ram|memory) /, ["Memory"]], [/ (?:processor|cpu|chipset) /, ["Processor"]], [/ (?:latest version|version) /, ["Latest version"]],
  [/ (?:architect|who designed) /, ["Architect"]], [/ (?:who (?:stars|starred|plays|played|is in)|cast) /, ["Starring"]],
  [/ (?:capital) /, ["Capital"]], [/ (?:spouse|wife|husband|married) /, ["Spouse"]], [/ (?:members) /, ["Members"]],
  [/ (?:net worth|salary|dosage|dose) /, ["Net worth"]],
];
const cardAsks = (q, g) => {
  const own = new Set(txtWords(`${(g && g.name) || ""} ${(g && g.what) || ""}`));
  const s = ` ${txtWords(q).filter((w) => !own.has(w)).join(" ")} `;
  return s.length < 3 ? [] : CARD_ASK.filter(([re]) => re.test(s)).map(([, ls]) => ls);
};
// The kind of a card, repo / package / paper cards (srcGlance, no CARD_KINDS kind) included
const SRC_KIND = { GitHub: "repo", npm: "package", PyPI: "package", OpenAlex: "paper" };
const glanceKind = (g, kind0) => cardKind(kind0 || (g && g.kind)) || (g && g.src && SRC_KIND[g.src.t]) || (/\bproduct$/.test((g && g.what) || "") ? "product" : "");
// "" = good, else why not (for the feed and the tests): "asks Price" / "no Hours" / "off song"
// off (task 170): the kinds the PC's card exam saw a wrong card of (server/21d cxOff, on the card data): none is drawn
// task 241 (Alex: "weed those out and let the ai do the work instead"): the types the v488 exam (580 rows) found useful
// on under 60% of their must-show rows, or no better than the AI answer for a quick look: never drawn, the AI keeps the box
const SNIP_CUT = ["place", "company", "show", "song", "album", "book", "software", "medication", "product", "business", "package", "paper", "picture", "compare", "flights"];
const cardGood = (g, q, kind0, off) => {
  if (!g || !g.name) return "no card";
  if (SNIP_CUT.includes(glanceKind(g, kind0))) return `cut ${glanceKind(g, kind0)}`;
  const has = new Set([...(g.facts || []), ...(Array.isArray(g.more) ? g.more : [])].filter((f) => f && f.k && f.v).map((f) => f.k));
  for (const ls of cardAsks(q, g)) if (!ls.some((l) => has.has(l))) return `asks ${ls[0]}`;
  const kind = glanceKind(g, kind0);
  if (Array.isArray(off) && off.includes(kind)) return `off ${kind}`;
  for (const grp of CARD_MUST[kind] || []) if (!grp.some((l) => has.has(l))) return `no ${grp[0]}`;
  return "";
};
// Round 2 rule 5 (task 41, "the two thing comparison looks trash"): "X vs Y" -> two names, each one a card name
// (CT.kpQuery: no question/task words), or null. The compare card is drawn from the two things' own cards (kpFor),
// never from a model-written table.
const vsQuery = (q) => {
  const m = /^(.+?)\s+(?:vs\.?|versus|v\.?)\s+(.+)$/i.exec(String(q || "").trim().replace(/\s+/g, " "));
  if (!m) return null;
  const a = kpQuery(m[1]), b = kpQuery(m[2]);
  return a && b && a.toLowerCase() !== b.toLowerCase() ? [a, b] : null;
};
// The fields with a fixed better direction, set once here for every kind (rule 5: lower price, higher rating, longer
// battery, more memory/storage); every other field (weight, released, height...) gets no mark
const CMP_BETTER = { Price: -1, Rating: 1, Battery: 1, Memory: 1, Storage: 1 };
// A value's number and its unit ("$1,099" -> 1099 "$"; "4.6 ★ (120)" -> 4.6 "★"; "1 TB" -> 1000 "gb"), or null
const cmpNum = (v) => {
  const t = String(v || "").replace(/(\d),(?=\d{3}\b)/g, "$1"), m = /^([^\d]*?)(\d+(?:\.\d+)?)\s*([^\s\d(–-]*)/.exec(t);
  if (!m) return null;
  let n = Number(m[2]), u = `${m[1].trim()}${m[3]}`.toLowerCase();
  if (u === "tb") { n *= 1000; u = "gb"; }
  return Number.isFinite(n) ? { n, u } : null;
};
// Two things' cards (kp objects) -> the compare card's data: both of the same card kind (else null: the AI answer
// has the spot), rows = the kind's fields both cards hold, in the kind's order, each [label, A's value, B's value,
// better] (better: -1 = A, 1 = B, 0 = no mark: no fixed direction, a tie, or values not in the same unit). 2+ rows.
const kpCompare = (a, b) => {
  if (!a || !b || !a.name || !b.name || (a.qid && a.qid === b.qid)) return null;
  const kind = cardKind(a.type);
  if (!kind || kind !== cardKind(b.type)) return null;
  return cmpRows(kind, a.name, b.name, kindFacts(kind, a.facts), kindFacts(kind, b.facts));
};
const cmpRows = (kind, na, nb, fa0, fb0) => {
  const fa = new Map(fa0.map((f) => [f.k, f.v])), fb = new Map(fb0.map((f) => [f.k, f.v]));
  const rows = CARD_KINDS[kind].filter((k) => fa.has(k) && fb.has(k)).map((k) => {
    const va = fa.get(k), vb = fb.get(k), d = CMP_BETTER[k], x = cmpNum(va), y = cmpNum(vb);
    const better = d && x && y && x.u === y.u && x.n !== y.n ? (x.n - y.n) * d > 0 ? -1 : 1 : 0;
    return [k, va, vb, better];
  }).slice(0, GLANCE_ROWS * 2);
  // task 240 (cardUseful's facts rule for the compare card): 3+ rows both hold (a kind with fewer fields: all of them)
  return rows.length >= Math.min(3, CARD_KINDS[kind].length) ? { kind, cols: [na, nb], rows } : null;
};
// v286 (rule 5, products with no Wikidata item): two product glances (prodGlance, each from its own search's pages)
// -> the same compare card; different products only (same name = null); rows = the product fields both hold
const prodCompare = (a, b) => {
  if (!a || !b || !a.name || !b.name || a.name.toLowerCase() === b.name.toLowerCase()) return null;
  return cmpRows("product", a.name, b.name, a.facts || [], b.facts || []);
};
// v288 (task 24 step 2, autocomplete data: after a song's name, autocomplete adds "lyrics" for 22/24 songs; no other kind
// has a next-step word at >= 60% of >= 20 names: recipe's "recipe" is the kind word, show "cast" 12/21, software
// "download" 12/22): the song card's one action is Lyrics. Target, from the results already on the page (no request,
// no wait): the song's own lyrics page only (a lyrics page whose title/URL holds every word of the song's name and of
// its artist when the card knows it; fresh-eyes review: a half match can be another song's or a cover's lyrics);
// none = the card keeps its usual action (no Lyrics).
const LYRIC_HOST = /(?:^|\.)(?:genius\.com|azlyrics\.com|musixmatch\.com|lyrics\.com|songlyrics\.com|lyricsfreak\.com|metrolyrics\.com|lyricstranslate\.com|letras\.com|letras\.mus\.br|lyrics\.az|lyricsondemand\.com|lyricsmode\.com|lyrics\.lyricfind\.com|elyrics\.net|songtexte\.com|paroles\.net)$/;
const lyWords = (t) => txtWords(String(t || "").replace(/['’]/g, ""));
const songAct = (name, res, artist) => {
  const nw = [...new Set(lyWords(String(name || "").replace(/\s*\([^)]*\)\s*$/, "")))], aw = lyWords(artist);
  if (!nw.length) return null;
  for (const r of res || []) {
    let u; try { u = new URL(r.url); } catch { continue; }
    if (!/^https?:$/.test(u.protocol)) continue;
    const host = u.hostname.toLowerCase().replace(/^www\./, ""); let path = u.pathname.toLowerCase(); try { path = decodeURIComponent(path); } catch {}
    if (!LYRIC_HOST.test(host) && !/\blyrics?\b/.test(`${String(r.title || "").toLowerCase()} ${path.replace(/[-_/.]+/g, " ")}`)) continue;
    // a site's front page, search or artist index is not the song's lyrics page
    if (path.length < 2 || /\/(?:search|artists?)(?:\/|$)/.test(path)) continue;
    const have = new Set(lyWords(`${r.title || ""} ${path}`));
    if (nw.every((w) => have.has(w)) && aw.every((w) => have.has(w))) return { t: "Lyrics", u: u.href, fix: 1 };
  }
  return null;
};
// Round 5 (task 85, SPEC.md The card: "where to listen / watch = the services' icons from the results, one tap each"):
// a song card's Listen icons and a film card's Watch icons are results that are on a known service AND name the thing
// (every word of its name, and of the song's artist when the card knows it); one icon per service, at most 4, in the
// results' order. A service with no such result is simply not shown (every optional piece drops alone).
const SVC = {
  song: [[/(?:^|\.)spotify\.com$/, "Spotify"], [/^music\.apple\.com$/, "Apple Music"], [/^music\.youtube\.com$/, "YouTube Music"], [/(?:^|\.)(?:youtube\.com|youtu\.be)$/, "YouTube"], [/(?:^|\.)soundcloud\.com$/, "SoundCloud"], [/(?:^|\.)deezer\.com$/, "Deezer"], [/(?:^|\.)tidal\.com$/, "Tidal"], [/(?:^|\.)bandcamp\.com$/, "Bandcamp"], [/^music\.amazon\./, "Amazon Music"]],
  film: [[/(?:^|\.)netflix\.com$/, "Netflix"], [/(?:^|\.)(?:primevideo\.com)$/, "Prime Video"], [/(?:^|\.)disneyplus\.com$/, "Disney+"], [/(?:^|\.)(?:max\.com|hbomax\.com)$/, "Max"], [/(?:^|\.)hulu\.com$/, "Hulu"], [/^tv\.apple\.com$/, "Apple TV"], [/(?:^|\.)peacocktv\.com$/, "Peacock"], [/(?:^|\.)paramountplus\.com$/, "Paramount+"]],
};
const svcLinks = (kind, name, res, artist) => {
  const list = SVC[kind];
  if (!list) return [];
  const nw = [...new Set(lyWords(String(name || "").replace(/\s*\([^)]*\)\s*$/, "")))], aw = lyWords(artist);
  if (!nw.length) return [];
  const out = [];
  for (const r of res || []) {
    let u; try { u = new URL(r.url); } catch { continue; }
    if (!/^https?:$/.test(u.protocol)) continue;
    const host = u.hostname.toLowerCase().replace(/^www\./, ""), sv = list.find(([re]) => re.test(host));
    if (!sv || out.some((o) => o.t === sv[1])) continue;
    let path = u.pathname.toLowerCase(); try { path = decodeURIComponent(path); } catch {}
    if (path.length < 2) continue;
    const have = new Set(lyWords(`${r.title || ""} ${path}`));
    if (nw.every((w) => have.has(w)) && aw.every((w) => have.has(w))) out.push({ t: sv[1], u: u.href, h: host, f: r.fav || "" });
    if (out.length >= 4) break;
  }
  return out;
};
// Knowledge (Wikidata/Wikipedia) -> glance: the official site is the action when there is one, the article otherwise
// (a song: Lyrics, songAct above)
// task 86 (f) (⚑ 1796924592223 'desmos': the card's only row was "Runs on Android"): Wikidata's platform list is
// often partial, and ONE mobile OS alone reads as "phone-only" for things that run on the web or desktop too (Desmos).
// A lone Android / iOS / iPadOS value is dropped; two or more values, or a non-mobile one, stay.
const MOBILE_ONLY = /^(?:android(?: operating system)?|ios|ipados)$/i;
const kpTrust = (facts) => (facts || []).filter((f) => !(f && /^(?:runs on|platforms?)$/i.test(f.k) && MOBILE_ONLY.test(String(f.v || "").trim())));
const kpGlance = (kp, q, res) => {
  const wiki = `https://en.wikipedia.org/wiki/${encodeURIComponent(String(kp.title).replace(/ /g, "_"))}`;
  // v194 (the user: the same sourced card as for the plain name, whatever the wording; facts are NOT reordered to
  // lead with the asked one): ranked against the thing's own name, i.e. the source's order
  return { ...(kp.at ? { at: kp.at } : {}), kind: cardKind(kp.type), name: kp.name, what: capFirst(shortWhat(kp.desc)), facts: glanceFacts(kpTrust(kindFacts(kp.type, kp.facts)), kp.name, kp.name), act: (cardKind(kp.type) === "song" && songAct(kp.name, res, ((kp.facts || []).find((f) => f.k === "Artist") || {}).v)) || (kp.site ? { t: "Official site", u: kp.site } : { t: "Read more", u: wiki }), src: { t: "Wikipedia", u: wiki }, ...(Array.isArray(kp.cast) && kp.cast.length ? { cast: kp.cast.slice(0, 4) } : {}), link: wiki, ...(Array.isArray(kp.more) && kp.more.length ? { more: kp.more.filter((f) => f && f.k && f.v).slice(0, 6) } : {}), x: String(kp.extract || "").slice(0, 1500), pic: (kp.p18 || kp.cover) && kp.photo ? kp.photo : "" }; // task 175: cover = the Cover Art Archive's album cover
};
const glMoney = (n, cur) => { try { return new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: n >= 100 ? 0 : 2 }).format(n); } catch { return `${n} ${cur}`; } };
// Product (pages' JSON-LD) -> glance: the maker's list price only, never stores' prices
const prodGlance = (p, q) => {
  const facts = [];
  // v231 (Round 2 rules 6 + 10): Price from the maker's page or the shops' offers in the results; shops that disagree
  // = the range, never one at random
  if (p.price && p.price.lo) facts.push({ k: "Price", v: p.price.hi > p.price.lo ? `${glMoney(p.price.lo, p.price.cur)}–${glMoney(p.price.hi, p.price.cur)}` : glMoney(p.price.lo, p.price.cur) });
  if (p.rating && p.rating.v) facts.push({ k: "Rating", v: `${Number(p.rating.v).toFixed(1)} ★${p.rating.n ? ` (${Number(p.rating.n).toLocaleString("en-US")})` : ""}` });
  if (p.rel) facts.push({ k: "Released", v: p.rel });
  if (p.brand) facts.push({ k: "Made by", v: p.brand });
  for (const [k, v] of p.specs || []) facts.push({ k, v });
  // task 41 (Round 2 rule 13): each fact keeps the result pages it came from (server productMerge u), for the tap
  const su = p.u && typeof p.u === "object" ? p.u : {};
  for (const f of facts) { const us = su[f.k]; if (Array.isArray(us) && us.length) f.u = us.filter((x) => typeof x === "string" && /^https?:\/\//.test(x)).slice(0, 6); }
  let host = ""; try { host = new URL(p.url).hostname.replace(/^www\./, ""); } catch {}
  const ok = /^https?:\/\//.test(p.url || "");
  return { name: p.name, what: [p.brand, "product"].filter(Boolean).join(" "), facts: glanceFacts(kindFacts("product", facts), q, `${p.brand || ""} ${p.name}`), pic: p.pic || "", act: ok ? { t: "View product", u: p.url } : null, src: ok ? { t: host, u: p.url } : null, link: ok ? p.url : "" };
};
// Repo/package/paper card from the server (srcCard) -> glance with its facts ranked the same way
const srcGlance = (g, q) => ({ ...g, facts: glanceFacts(g.facts, q, g.name), link: g.src && g.src.u || "" });
// v220: a top result page whose JSON-LD says what kind of thing it is (a recipe, film, book, app, shop...: server/04
// qvFrom, read from the pages the product card already fetches) -> that kind's card, structured, with the results
const LD_KIND = { recipe: "recipe", movie: "film", book: "book", app: "software", place: "business" };
const LD_WHAT = { recipe: "Recipe", film: "Film", book: "Book", software: "App", business: "Place" };
const ldGlance = (d, q) => {
  const kind = d && LD_KIND[d.kind];
  if (!kind || !d.title) return null;
  const from = [d.ru, d.url].find((x) => /^https?:\/\//.test(x || "")), facts = glanceFacts(kindFacts(kind, (d.facts || []).map(([k, v]) => (from ? { k, v, u: [from] } : { k, v }))), q, d.title);
  if (facts.length < 2) return null;
  let host = ""; try { host = new URL(d.url).hostname.replace(/^www\./, ""); } catch {}
  const ok = /^https?:\/\//.test(d.url || "");
  return { name: d.title, what: LD_WHAT[kind], kind, facts, ...(d.pic ? { pic: d.pic } : {}), act: ok ? { t: "Open", u: d.url } : null, src: ok ? { t: host, u: d.url } : null, link: ok ? d.url : "" };
};


// ----- task 175 (SPEC.md The picture card): the familiar Google/Apple card with a picture on the left -----
// One layout for film, show, album, song, book, game, person, place (and a business with an address), product: the
// picture (poster 2:3; album, place, product, person square), the name, one or two quiet lines, a film's scores, two pill
// buttons (only links the results really hold, or Directions/Call for a place), a film/show's 4 cast photos; tapping it
// slides the other facts up in a sheet. A kind gets it only once the PC's picture probe found a right picture for at
// least 60% of its fixed searches (server/24-pics pcOn -> the card data's `pk`); every other kind keeps today's card.
// No picture = the same card without the left part.
const PIC_KINDS = ["film", "show", "album", "song", "book", "game", "person", "place", "business", "product"];
const PIC_GROUP = { business: "place" }; // a business is judged with the places
const picShape = (k) => (["film", "show", "book", "game"].includes(k) ? "tall" : "sq");
const picOn = (kind, pk) => !SNIP_CUT.includes("picture") && PIC_KINDS.includes(kind) && Array.isArray(pk) && pk.includes(PIC_GROUP[kind] || kind);
const picYear = (v) => { const m = /\b(1[89]\d\d|2[01]\d\d)\b/.exec(String(v || "")); return m ? m[1] : ""; };
// "8.1 IMDb · 93% RT · 74 Metacritic" -> [{n: "8.1", t: "IMDb"}, ...]
const picScores = (v) => String(v || "").split(" · ").map((x) => /^(\S+)\s+(.+)$/.exec(x.trim())).filter(Boolean).map((m) => ({ n: m[1], t: m[2] })).slice(0, 3);
// The one or two quiet lines under the name, by kind, and the facts they used (the sheet shows the rest)
const PIC_LINE = {
  film: [(f) => ["Film", picYear(f.Released), f.Length], ["Director"]], show: [(f) => ["TV series", picYear(f["First aired"]), f.Seasons ? `${f.Seasons} seasons` : ""], ["Network"]],
  album: [(f) => ["Album", picYear(f.Released)], ["Artist"]], song: [(f) => ["Song", picYear(f.Released), f.Length], ["Artist"]],
  book: [(f) => ["Book", picYear(f.Published)], ["Author"]], game: [(f) => ["Video game", picYear(f.Released)], ["Made by"]],
  person: [(f, g) => [g.what], [(x) => x.Born && `Born ${x.Born}`]], place: [(f, g) => [g.what], ["Country"]], business: [(f, g) => [g.what], ["Hours"]], product: [(f, g) => [g.what], ["Price"]],
};
const PIC_USED = { film: ["Released", "Length", "Director", "Ratings"], show: ["First aired", "Seasons", "Network"], album: ["Released", "Artist"], song: ["Released", "Length", "Artist"], book: ["Published", "Author"], game: ["Released", "Made by"], person: ["Born"], place: ["Country"], business: ["Hours"], product: ["Price"] };
const picLines = (g) => {
  const f = Object.fromEntries((g.facts || []).map((x) => [x.k, String(x.v)])), d = PIC_LINE[g.kind];
  if (!d) return { lines: [], rest: [...(g.facts || []), ...(Array.isArray(g.more) ? g.more : [])] };
  const one = d[0](f, g).filter(Boolean).join(" · "), two = d[1].map((k) => (typeof k === "function" ? k(f) : f[k])).find(Boolean) || "";
  const used = new Set(PIC_USED[g.kind]);
  const rest = (g.facts || []).filter((x) => !used.has(x.k));
  for (const m of Array.isArray(g.more) ? g.more : []) if (m && m.k && m.v && !rest.some((x) => x.k === m.k) && !used.has(m.k)) rest.push(m); // the card's spare facts (Starring, Written by...)
  return { lines: [one, two].filter(Boolean), open: g.kind === "business" && !!two, rest };
};
// The two pill buttons. Film/show: Watch (a streaming result naming it) + Trailer (a video result naming it and
// "trailer"); album/song: Spotify + Apple Music results naming it (and its artist); place/business: Directions (Apple
// Maps) + Call (its phone); anything else: its own action. A link the results don't hold is simply not a button.
const PIC_VIDEO = /(?:^|\.)(?:youtube\.com|youtu\.be|vimeo\.com)$/;
const picButtons = (g, res) => {
  const out = [], f = Object.fromEntries((g.facts || []).map((x) => [x.k, String(x.v)]));
  if (g.kind === "film" || g.kind === "show") {
    const w = svcLinks("film", g.name, res)[0];
    if (w) out.push({ t: "Watch", u: w.u, s: w.t });
    const nw = lyWords(String(g.name || "").replace(/\s*\([^)]*\)\s*$/, ""));
    const tr = (res || []).find((r) => { let h = ""; try { h = new URL(r.url).hostname.replace(/^www\./, ""); } catch { return false; } const have = new Set(lyWords(r.title || "")); return PIC_VIDEO.test(h) && have.has("trailer") && nw.length && nw.every((x) => have.has(x)); });
    if (tr) out.push({ t: "Trailer", u: tr.url });
  } else if (g.kind === "album" || g.kind === "song") {
    for (const s of svcLinks("song", g.name, res, f.Artist)) if (s.t === "Spotify" || s.t === "Apple Music") out.push({ t: s.t, u: s.u });
    if (g.act && g.act.fix && /^https?:\/\//.test(g.act.u)) out.push({ t: g.act.t, u: g.act.u }); // a song's Lyrics page among the results
  } else if (g.kind === "place" || g.kind === "business") {
    out.push({ t: "Directions", u: `https://maps.apple.com/?q=${encodeURIComponent([g.name, f.Address].filter(Boolean).join(", "))}` });
    const tel = String(f.Phone || "").replace(/[^\d+]/g, "");
    if (tel.length >= 6) out.push({ t: "Call", u: `tel:${tel}` });
  } else if (g.act && /^https?:\/\//.test(g.act.u)) out.push({ t: g.act.t, u: g.act.u });
  return out.slice(0, 2);
};
// A Wikidata card with no picture of its own takes the top page's JSON-LD picture of the same thing (same name words)
const picFill = (g, ld) => {
  if (!g || g.pic || !ld || !ld.pic || !ld.title) return g;
  const a = txtWords(g.name).join(" "), b = txtWords(ld.title).join(" ");
  return a && (a === b || b.startsWith(`${a} `)) ? { ...g, pic: ld.pic } : g;
};
// Task 249 (found/245: Price on 20 of 269 product cards): a Wikidata product card with no Price takes the price the result
// pages' shops gave (server shopPrice, in the page product j.v.price) when it is the SAME product: the card's name equals
// the page product's name (a leading brand word aside); "iPhone 15" never takes "iPhone 15 Pro"'s price.
const priceFill = (g, v) => {
  if (!g || g.kind !== "product" || !v || !v.price || !(v.price.lo > 0) || !v.name) return g;
  if ((g.facts || []).some((f) => f.k === "Price")) return g;
  const a = txtWords(g.name).join(" "), b = txtWords(v.name).join(" "), br = txtWords(v.brand).join(" ");
  if (!a || !(a === b || (br && (b === `${br} ${a}` || a === `${br} ${b}`)))) return g;
  const pr = prodGlance({ name: v.name, price: v.price, url: "" }, "").facts.find((f) => f.k === "Price");
  return pr ? { ...g, facts: [pr, ...(g.facts || [])] } : g;
};
// ----- task 221 (SPEC.md The card, Alex 2026-12-24 "go"): one look for every facts box, its facts always showing -----
// Every wiki kind (a CARD_KINDS kind) but film, show and album (they keep the picture card and its sheet): the picture
// card's top (picture only by the 60% rule, else the same without the left part), then up to FACT_ROWS facts, always
// showing: the kind's fields in their order, then its spare facts, minus what the name line already says. No sheet.
const FACT_ROWS = 4;
const FACT_OWN = ["film", "show", "album"];
const factKind = (g) => {
  if (!g || !g.name) return "";
  const f = g.gl && g.gl.format;
  if (f && f !== "entity") return "";
  const k = glanceKind(g);
  return CARD_KINDS[k] && !FACT_OWN.includes(k) ? k : "";
};
const factRows = (g) => {
  const facts = (g.facts || []).filter((f) => f && f.k && f.v), have = new Set(facts.map((f) => f.k));
  for (const m of Array.isArray(g.more) ? g.more : []) if (m && m.k && m.v && !have.has(m.k)) { have.add(m.k); facts.push(m); }
  return glanceClean({ ...g, facts }).facts.slice(0, FACT_ROWS);
};
// ----- answers/09-meaning.js: meaning switcher, images row, !deepl, the one local answer, People also ask -----
// ----- Meaning switcher (spec 9, v105): the search's words name several things (Wikidata items with exactly that
// name and an English Wikipedia article, server/03 kpFor `alts`) -> one row of chips, each a search for one meaning.
// The meaning the results are about is marked as the one you're on: when the page's results cover it and no other.
// Mixed results: nothing marked. Never filters, reorders or learns: a chip is your tap to a new search, and after a
// switch the row stays (sessionStorage, page/10); v232: no "All" pill, the first pill is the plain search (meaningRow).
// No counts or cutoffs: every meaning Wikidata names goes in, in Wikidata's order (its relevance).
const MEAN_STOP = new Set("a an and are as at be by for from in into is it its of on or the to with about after also american british known like main more most other over part such than that their them then there these they this used uses using very were what when where which while within without world".split(" "));
const meanFold = (w) => w.replace(/(?<=\p{L}{3}[^s])s$/u, ""); // plurals: snakes = snake
const meanWords = (t) => new Set(txtWords(t).filter((w) => w.length > 1 && !MEAN_STOP.has(w) && !/^\d+$/.test(w)).map(meanFold));
// Wikipedia's primary topic for the name: its article is titled with the name alone, no "(qualifier)" (editors give
// that title to the meaning most readers want, from page views and links)
const prim = (a) => !!a.wiki && !/\(/.test(a.wiki) && [...meanWords(a.wiki)].join(" ") === [...meanWords(a.label)].join(" ");
// v194 chips (the user: no single-word guessing): Wikipedia's own "(qualifier)" when the article has one, else
// Wikidata's short description shortened to fit: whole words up to CHIP_MAX characters (36 at the chip's 14 px is
// ~250 px, so on a 390 px phone the next chip still shows and the row reads as scrollable), dates in brackets dropped
const CHIP_MAX = 36;
const chipText = (a) => {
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
// ms (v194): each meaning's share of this search's top results by meaning vectors (server/08 meanScores: every top
// result goes to the meaning its /embed vector is closest to; Wikipedia's primary topic adds one prior count), {id:
// share}. With it the chips are ordered by share and the one holding most of the results is marked; without it
// (ct-vision's /embed down) the old word-coverage rule (cov) decides.
const meaningSwitch = (q, alts, texts, ms) => {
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
  return chips.length >= 2 ? chips : null;
};
// ⚑ 1797665350225 / task 158: which pill each result belongs to is server/08 meanNear (vectors with measured margins);
// server/11 meanDrop filters every pill's search by it. The page's part is the Other pill (meanOther below).
// M2b (in-tab context, nothing stored): is `q` a re-search of `prev` in other words? One's content words all inside
// the other's ("python sort list" -> "sort a list in python descending"), and not the same words (the same search
// again is a back/reload/repeat: its snippet stays, v155). Exact and data-free; works with ct-vision down.
const sameMeaning = (q, prev) => {
  const a = meanWords(q), b = meanWords(prev);
  if (!a.size || !b.size) return false;
  if (a.size === b.size && [...a].every((x) => b.has(x))) return false;
  const [s, l] = a.size <= b.size ? [a, b] : [b, a];
  return [...s].every((x) => l.has(x));
};
// v232 (SPEC.md Meanings): the one meanings row, the same on every tab. No "All" pill: the first meaning (most of
// the top results by share sc, else word coverage; ties = Wikipedia's primary topic, then Wikidata's order) is the plain
// search and is on by default; every other pill is the whole search with its qualifier ("mercury planet"). `q` = the
// search on screen: its pill is marked; a search that is none of the row's pills gets no row (null).
// task 44 ⚑ 1796760979162: what the search box shows after a pill tap: the typed words, "" when q isn't another pill's
const meaningTyped = (chips, base, q) => {
  const row = meaningRow(chips, base, q), b = String(base || "").trim();
  return row && String(q || "").trim().toLowerCase() !== b.toLowerCase() ? b : "";
};
// task 158: the last pill holds what fits none of the meanings ("<name> Other": server/11 meanPillOf); added only when
// the plain search's results held some (kp.oth, server/11 meanDrop). Never first: share -1 sorts it last in meaningRow.
const MEAN_OTHER_TEXT = "Other";
const meanOther = (chips, oth) => (!Array.isArray(chips) || !(oth > 0) || chips.some((c) => c.other) ? chips
  : [...chips, { text: MEAN_OTHER_TEXT, q: "", other: true, title: "Results about none of these meanings", id: "", cov: -1, ...(chips.every((c) => typeof c.sc === "number") ? { sc: -1 } : {}) }]);
// task 213 (Alex: a card for every search of a kind): the first meaning holds the results when it has most of them
// (sc > 1/2) or leads the rest clearly (a third of them, 1.5x the runner-up: "iceland" splits between the country and
// the shop chain, "kyoto" between the city and the protocol, and the country / city still has most results)
const meanLead = (chips, best) => {
  if (!best || typeof best.sc !== "number") return false;
  // task 227: a country and its own main island (server/03 islandOf: `of`) are one meaning in this vote
  const one = (c) => c.text === best.text || (!!best.id && (c.of === best.id || (!!best.of && (c.id === best.of || c.of === best.of))));
  const cs = (chips || []).filter((c) => typeof c.sc === "number" && !c.other);
  const sc = Math.max(best.sc, cs.filter(one).reduce((x, c) => x + c.sc, 0));
  if (sc > 0.5) return true;
  const rest = cs.filter((c) => !one(c)).map((c) => c.sc);
  return sc >= 0.3 && sc >= 1.5 * Math.max(0, ...rest);
};
const meaningRow = (chips, base, q) => {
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
const visualQ = (q) => { const s = String(q || "").trim(); return !!s && !s.startsWith("!") && s.length <= 100 && VISUAL.test(s) && !NOT_VISUAL.test(s); };

// ----- !deepl (spec 14): "!deepl text" or "!deepl de text" -> DeepL's translator with that text (target English
// unless a DeepL target code comes first). URL form from knowledge (#source/target/text), not live-checked.
const DEEPL_TO = new Set(["ar", "bg", "cs", "da", "de", "el", "en", "es", "et", "fi", "fr", "he", "hu", "id", "it", "ja", "ko", "lt", "lv", "nb", "nl", "pl", "pt", "ro", "ru", "sk", "sl", "sv", "th", "tr", "uk", "vi", "zh"]);
const deeplUrl = (q) => {
  const m = /^\s*!deepl(?:\s+([\s\S]*))?$/i.exec(String(q || ""));
  if (!m) return "";
  let text = (m[1] || "").trim(), to = "en";
  const w = /^([a-z]{2})\s+([\s\S]+)$/i.exec(text);
  if (w && DEEPL_TO.has(w[1].toLowerCase())) { to = w[1].toLowerCase(); text = w[2].trim(); }
  return text ? `https://www.deepl.com/translator#auto/${to}/${encodeURIComponent(text).replace(/%2F/g, "%5C%2F")}` : "https://www.deepl.com/translator";
};

// ----- The one local answer for a search, or null. CMU course numbers are left to the CMU card (network). -----
const answer = (q, now = Date.now(), data = {}) => {
  const s = String(q || "").trim();
  if (!s || s.length > 200 || s.startsWith("!")) return null;
  if (/^\d{2}-\d{3}\b/.test(s)) return null;
  return chance(s) || timers(s, now) || moreCalc(s, now) || pattern(s) || balance(s) || devTools(s, now) || toolLink(s) || uuidAnswer(s) || convert(s) || ovenGas(s) || paperSize(s) || tireSize(s) || currency(s, data.fx) || tzConvert(s, now) || clockAnswer(s, now) || percent(s) || calLocal(s, now) || dateMath(s, now) || calc(s);
};

// ----- People also ask: is a page about the question? -----
// A question's own words (not "why", "is", "my"…) must be in the page's title or description: at least one, and two
// once the question has three or more. Word stems compared (nostrils ~ nostril, hurts ~ hurt).
const QA_LEAD = /^(?:why|what|whats|how|who|whos|when|where|which|is|are|was|were|can|could|do|does|did|should|will|would)$/;
const QA_STOP = new Set("the and for with that this from your you my his her its our their they them about into over than then there what when where which while who why how are was were does did can could should would will have has had been being not too very so it is am be do of in on at to by or an a me i we us get got feel feels".split(" "));
const qaStem = (w) => w.replace(/(?:ies|es|s|ing|ed|ly)$/, "").slice(0, 6);
const qaAbout = (question, text) => {
  const ws = [...new Set(String(question || "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])].filter((w) => w.length >= 3 && !QA_STOP.has(w)).map(qaStem);
  if (!ws.length) return true;
  const hay = new Set((String(text || "").toLowerCase().replace(/<[^>]+>/g, " ").match(/[\p{L}\p{N}]+/gu) || []).map(qaStem));
  const n = ws.filter((w) => hay.has(w)).length;
  return n >= (ws.length >= 3 ? 2 : 1);
};
// ----- answers/10-expect.js: right expectations before anything loads (task 76) -----
// ===== Right expectations before anything loads (task 76) =====
// The skeleton drawn before the engines answer predicts the page from the search's words alone, locally and
// deterministically: predClass puts the search in a word-shape class; this device keeps the last PRED_N finals per
// tab|phone/PC|class (page/07 predLog: meanings row 0/1, the first result's offset in px); predPick says a piece only
// when PRED_RATE of them agree (and PRED_MIN are in), else null = a neutral slot, never a wrong shape.
// Nothing about the search leaves the device for this: the feed gets only the class name and px/0-1 numbers.
const PRED_N = 20, PRED_MIN = 8, PRED_RATE = 0.9;
const PRED_ASK = /^(?:how|what|whats|what's|why|when|where|who|whos|who's|which|is|are|can|does|do|did|should|will|was|were)\b/i;
const predClass = (q) => {
  const s = String(q || "").trim().replace(/\s+/g, " ");
  if (!s) return "none";
  if (vsQuery(s) || /\s(?:vs\.?|versus)\s/i.test(s)) return "vs";
  if (PRED_ASK.test(s) || /\?$/.test(s)) return "ask";
  const n = s.split(" ").length;
  if (/\d/.test(s)) return n <= 3 ? "num" : "long";
  return n <= 3 ? "name" : "long";
};
// The value most of the last finals had, when PRED_RATE of them agree (px values: within `tol` px of it), else null
const predPick = (vals, tol = 0) => {
  const a = Array.isArray(vals) ? vals.slice(-PRED_N).filter((v) => typeof v === "number" && isFinite(v)) : [];
  if (a.length < PRED_MIN) return null;
  let best = null, hits = 0;
  for (const v of a) { const h = a.filter((x) => Math.abs(x - v) <= tol).length; if (h > hits) { hits = h; best = v; } }
  return hits / a.length >= PRED_RATE ? best : null;
};

// ----- answers/11-live.js: dictionary, package, flight and recipes cards from the server's data -----
// ----- Dictionary card (Round 5 5.1.9, task 85) from the server's /dict (Wiktionary, cached forever there) -----
// Only on a search that asks about a word (the 2026-12-07 rule; a test checks each match also passes core dictAsk), and only when the word itself can be
// read off the wording: "define x", "x def/definition/meaning", "meaning/definition of x", "what does x mean",
// "x synonym(s)", "synonym(s) for x", "another word for x", "how to pronounce x", "x pronunciation", "how do you say x",
// "how to spell x", "what does x stand for" (acronyms: Wiktionary has their entries). x = 1-3 words. Etymology isn't
// asked for: the REST definitions carry none (spec 9 Losers: origin charts).
// Not a translation ("x meaning in hindi", "what does x mean in spanish") or a song/dream/name/emoji meaning (no
// dictionary entry answers those). mode: def | syn (synonyms first) | say (pronunciation first).
const DICT_PATS = [
  [/^(?:define|def|definition of|definitions of|meaning of|the meaning of|dictionary)\s+(.+)$/, "def"],
  [/^(?:what is|whats|what's) (?:the )?(?:meaning|definition) of\s+(.+)$/, "def"],
  [/^what (?:does|do|did|is) (?:the word )?(.+?) mean$/, "def"],
  [/^(.+?)\s+(?:def|define|defined|definition|definitions|meaning|meanings|dictionary|dictionary definition)$/, "def"],
  [/^(?:synonyms?|antonyms?|thesaurus|another word|other words?|a word similar|similar words?) (?:for|of|to)\s+(.+)$/, "syn"],
  [/^(.+?)\s+(?:synonyms?|thesaurus|antonyms?)$/, "syn"],
  [/^how (?:to|do you|do i|does one|should i) (?:pronounce|say) (?:the word )?(.+)$/, "say"],
  [/^how (?:is|do you say) (.+?) pronounced$/, "say"],
  [/^how (?:do you|to) say (?:the word )?(.+)$/, "say"],
  [/^how (?:to|do you|do i) spell\s+(.+)$/, "def"],
  [/^(?:spell|spelling of)\s+(.+)$/, "def"],
  [/^what (?:does|do) (.+?) stand for$/, "def"],
  [/^(.+?) stands? for$/, "def"],
  [/^(?:pronunciation of|pronounce)\s+(.+)$/, "say"],
  [/^(.+?)\s+(?:pronunciation|pronounce|pronounciation|how to pronounce)$/, "say"],
];
const DICT_NOTW = /\b(?:in|lyrics?|song|ending|dream|dreams|tattoo|emoji|name|names|symbol|number|flag|colou?r|spiritual|biblical|bible|slang|urban|text|texting|tiktok|movie|book|poem|quote|logo|sign|zodiac|tarot|card)\b/i;
const dictQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/["“”]/g, "").replace(/\s+/g, " ");
  if (!s || s.length > 80) return null; // (every pattern below is an asking form core dictAsk also counts)
  for (const [re, mode] of DICT_PATS) {
    const m = re.exec(s);
    if (!m) continue;
    const w = m[1].replace(/^(?:the word|word|a|an|the)\s+/, "").replace(/^'(.+)'$/, "$1").trim();
    if (!w || w.split(" ").length > (mode === "def" ? 2 : 3) || /(?:^| )(?:done|ready|success|life|christmas|easter|love|the|a|an)(?: |$)/.test(w) /* task 240: a question about it, not the word */ || !/^[\p{L}][\p{L}' -]*$/u.test(w) || DICT_NOTW.test(w)) return null;
    return { w, mode };
  }
  return null;
};
// Round 5 package card (task 85): a search that names the registry or its install command. soft = the registry word
// comes after the name ("express npm"): the card shows only when the registry has it by the time the results draw.
const PKG_NAME = "((?:@[a-z0-9][a-z0-9._-]*\\/)?[a-z0-9][a-z0-9._-]{0,100})";
const PKG_PATS = [
  [`(npm install|npm i|npm package|npm|yarn add|pnpm add) ${PKG_NAME}`, "npm"],
  [`(pip3? install|pip3?|pypi) ${PKG_NAME}`, "pypi"],
  [`(cargo add|cargo install|rust crate|crates\\.io) ${PKG_NAME}`, "crates"],
  [`${PKG_NAME} (npm package|npm)`, "npm", true],
  [`${PKG_NAME} (pypi|python package)`, "pypi", true],
  [`${PKG_NAME} (rust crate|crates\\.io)`, "crates", true],
].map(([re, eco, soft]) => [new RegExp(`^${re}$`, "i"), eco, !!soft]);
const PKG_NOT = new Set(("a access add an and audit best boy build cache calculator check ci command commands config create dev docs download error errors exec find fix for forex freeze from help how i in init install is latest link list login ls mirror my new no not of on or outdated package packages private proxy publish registry remove run scripts search show size start test the to token uninstall update upgrade use value version vs what where why with workspace workspaces yarn pip npm pnpm cargo python rust node my").split(" "));
const pkgQuery = (q) => {
  const s = String(q || "").trim().replace(/\s+/g, " ");
  if (!s || s.length > 130) return null;
  for (const [re, eco, soft] of PKG_PATS) {
    const m = re.exec(s);
    if (!m) continue;
    const n = soft ? m[1] : m[2], how = (soft ? m[2] : m[1]).toLowerCase();
    if (PKG_NOT.has(n.toLowerCase())) return null;
    const cmd = eco === "npm" ? `${how === "yarn add" ? "yarn add" : how === "pnpm add" ? "pnpm add" : "npm install"} ${n}` : eco === "pypi" ? `pip install ${n}` : `cargo ${how === "cargo install" ? "install" : "add"} ${n}`;
    return { eco, n, cmd, soft };
  }
  return null;
};
const PKG_SITE = { npm: ["npm", (n) => `https://www.npmjs.com/package/${n}`], pypi: ["PyPI", (n) => `https://pypi.org/project/${n}/`], crates: ["crates.io", (n) => `https://crates.io/crates/${n}`] };
const pkgAgo = (t, now) => { const x = Date.parse(t), d = dayDiff(x, now); return !Number.isFinite(x) ? "" : d <= 0 ? "released today" : d === 1 ? "released yesterday" : `released ${ageLong(x, now)}`; };
// d: the server's reply { p } ; undefined = still coming (the card at its final size, install command already there)
const pkgAnswer = (pq, d, now = Date.now()) => {
  if (!pq) return null;
  const [site, url] = PKG_SITE[pq.eco], p = d && d.p, ok = !!(p && p.v);
  const n = ok ? p.n : pq.n;
  return {
    kind: "pkg", label: `${n} · ${site}`, eco: pq.eco, cmd: pq.cmd, url: url(n), site, wait: d === undefined, ok,
    value: ok ? String(p.v) : d === undefined ? "" : p && p.nf ? "Not found" : "No reply",
    when: ok ? pkgAgo(p.t, now) : d === undefined ? "" : p && p.nf ? `no package named ${pq.n} on ${site}` : `couldn't reach ${site}`,
    lic: ok ? String(p.lic || "") : "",
    dl: ok && p.dl > 0 ? Number(p.dl).toLocaleString("en-US") : "", dlK: ok && p.dlDays === 90 ? "Downloads, 90 days" : "Weekly downloads",
    repo: ok && /^https?:\/\//.test(p.repo || "") ? p.repo : "",
  };
};
// Round 5 flight card (task 85): a flight number. soft = the number alone ("UA 123"): the card shows only when the
// provider knows it by the time the results draw. Bare codes are only ones that don't name something else.
const FLT_AIR = { united: "UA", american: "AA", "american airlines": "AA", delta: "DL", southwest: "WN", jetblue: "B6", alaska: "AS", spirit: "NK", frontier: "F9", hawaiian: "HA", allegiant: "G4", "sun country": "SY", "air canada": "AC", westjet: "WS", "british airways": "BA", lufthansa: "LH", "air france": "AF", klm: "KL", iberia: "IB", ryanair: "FR", easyjet: "U2", "aer lingus": "EI", swiss: "LX", "turkish airlines": "TK", emirates: "EK", "qatar airways": "QR", qatar: "QR", etihad: "EY", "singapore airlines": "SQ", "cathay pacific": "CX", ana: "NH", "japan airlines": "JL", "korean air": "KE", qantas: "QF", "air new zealand": "NZ", aeromexico: "AM", volaris: "Y4", "virgin atlantic": "VS", icelandair: "FI" };
// One airline table: every code FlightAware knows by its ICAO name (fltUrl) is a flight code (audit U7)
const FLT_CODES = new Set([...Object.keys(ICAO), ...Object.values(FLT_AIR)]);
const FLT_BARE = new Set("UA AA DL WN B6 NK F9 G4 BA LH AF KL LX QR EK EY CX QF VS".split(" "));
const fltQuery = (q) => {
  const bare = String(q || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!bare || bare.length > 60) return null;
  const s = bare.replace(/\b(flight status|flight tracker|flight|status|tracker|track)\b/g, " ").replace(/\s+/g, " ").trim();
  const said = /\b(flight|track)/.test(bare);
  const m = /^(.*?[a-z0-9]) ?(?<!\d)(\d{1,4})$/.exec(s);
  if (!m) return null;
  const who = m[1], num = String(Number(m[2]));
  if (num === "0") return null;
  const named = Object.hasOwn(FLT_AIR, who);
  const code = named ? FLT_AIR[who] : who.length === 2 && FLT_CODES.has(who.toUpperCase()) ? who.toUpperCase() : "";
  if (!code) return null;
  // without "flight": "united 93", "delta 8", "as 400", "tk 421" are other things
  if (!said && (named ? m[2].length < 3 : !FLT_BARE.has(code) || m[2].length < 2)) return null;
  return { n: `${code}${num}`, label: `${code} ${num}`, soft: !said };
};
const fltMs = (t) => Date.parse(String((t && t.utc) || "").replace(" ", "T"));
// "2026-12-11 06:05-05:00" -> that airport's own clock, never the device's
const fltClock = (t) => { const m = /(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(String((t && t.local) || "")); if (!m) return null; const h = Number(m[4]); return { t: `${h % 12 || 12}:${m[5]}`, ap: h < 12 ? "AM" : "PM", day: `${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[Number(m[2]) - 1]} ${Number(m[3])}` }; };
const fltLate = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ""}`.trim() : `${min} min`);
// d: the server's reply { f } (f: the flight, or { nf | key | limit }); undefined = still coming
const fltAnswer = (fq, d, now = Date.now()) => {
  if (!fq) return null;
  const f = d && d.f, ok = !!(f && f.dep && f.arr);
  const base = { kind: "flt", label: fq.label, wait: d === undefined, ok, url: fltUrl(fq.n.slice(0, 2), fq.n.slice(2)), nf: !!(f && f.nf) };
  if (!ok) {
    const [msg, why] = d === undefined ? ["", ""] : f && f.nf ? ["Not found", `no flight ${fq.label} around today`] : f && f.key ? ["Key not accepted", "check it in Settings"] : f && f.limit ? ["Limit reached", "free requests used up"] : ["No reply", "couldn't reach AeroDataBox"];
    return { ...base, msg, why };
  }
  const side = (m) => {
    const act = m.rwy || m.rev || m.pred, sc = fltClock(m.sch), ac = fltClock(act), late = Math.round((fltMs(act) - fltMs(m.sch)) / 60000);
    const shown = ac || sc;
    return { code: m.code, city: m.city, t: shown ? shown.t : "–", ap: shown ? shown.ap : "", day: (sc || ac || {}).day || "", was: sc && ac && (sc.t !== ac.t || sc.ap !== ac.ap) ? `${sc.t} ${sc.ap}` : "", late: Number.isFinite(late) ? late : null, ms: fltMs(act || m.sch), gate: [m.term ? `Terminal ${m.term}` : "", m.gate ? `Gate ${m.gate}` : "", m.belt ? `Belt ${m.belt}` : ""].filter(Boolean).join(" · ") };
  };
  const dep = side(f.dep), arr = side(f.arr), st = String(f.status || "");
  const air = /^(EnRoute|Departed|Approaching)$/.test(st), done = st === "Arrived";
  const late = air || done ? arr.late : dep.late;
  let chip, tone = "";
  if (/^Cancell?ed/.test(st)) { chip = st === "CanceledUncertain" ? "Likely canceled" : "Canceled"; tone = "bad"; }
  else if (st === "Diverted") { chip = "Diverted"; tone = "bad"; }
  else if (done) { chip = late >= 15 ? `Arrived ${fltLate(late)} late` : "Arrived"; tone = late >= 15 ? "late" : "good"; }
  else if (air) { chip = late >= 15 ? `In the air · ${fltLate(late)} late` : "In the air"; tone = late >= 15 ? "late" : "good"; }
  else if (late >= 15) { chip = `Delayed ${fltLate(late)}`; tone = "late"; }
  else if (st === "Delayed") { chip = "Delayed"; tone = "late"; }
  else if (st === "Boarding") { chip = "Boarding"; tone = "good"; }
  else if (st === "GateClosed") chip = "Gate closed";
  // "On time" only when the provider gave a live time for it, not just the timetable
  else if (late !== null) { chip = "On time"; tone = "good"; }
  else chip = "Scheduled";
  const at = done ? 1 : air && arr.ms > dep.ms ? Math.min(0.95, Math.max(0.05, (now - dep.ms) / (arr.ms - dep.ms))) : 0;
  return { ...base, label: f.airline ? `${fq.label} · ${f.airline}` : fq.label, chip, tone, at, dep, arr, day: dep.day };
};
// Round 5 recipes (task 85): the server's rows -> the "Top recipes" card. "4.8 ★ (1,243)" -> "4.8 ★ (1.2k)"
const recipesAnswer = (list) => {
  const short = (s) => String(s || "").replace(/\(([\d,]+)\)/, (m, d) => { const n = Number(d.replace(/,/g, "")); return n < 1000 ? m : `(${n < 1e6 ? `${+(n / 1000).toFixed(n < 1e4 ? 1 : 0)}k` : `${+(n / 1e6).toFixed(1)}M`})`; });
  const ok = (Array.isArray(list) ? list : []).filter((x) => x && x.n && /^https?:\/\//.test(x.u || ""));
  const dr = ok.filter((x) => x.drink && Array.isArray(x.i) && x.i.length >= 2).slice(0, 2); // task 99: drinks lead with ingredients + method
  if (dr.length) return { kind: "recipes", label: "Recipe", rows: dr.map((x) => ({ n: String(x.n), u: x.u, facts: "", ing: x.i.map(String).join(" · "), how: String(x.m || "") })) };
  const rows = ok.slice(0, 3)
    .map((x) => ({ n: String(x.n), u: x.u, facts: [short(x.r), x.t, x.c].filter(Boolean).join(" · ") }));
  return rows.length >= 2 ? { kind: "recipes", label: "Top recipes", rows } : null;
};
// The server's entry -> the card's data. 2 meanings a group shown, the rest behind "More meanings" (the page)
const dictAnswer = (d, mode = "def") => {
  if (!d || !d.w || !Array.isArray(d.pos) || !d.pos.length) return null;
  const groups = d.pos.filter((g) => g && Array.isArray(g.d) && g.d.length).map((g) => ({ p: String(g.p || ""), items: g.d.map((x) => ({ t: String(x.t || ""), ex: String(x.ex || "") })).filter((x) => x.t) })).filter((g) => g.items.length);
  if (!groups.length) return null;
  const syn = Array.isArray(d.syn) ? d.syn.map(String).filter(Boolean).slice(0, 12) : [];
  const m = mode === "syn" && syn.length ? "syn" : mode === "say" && (d.ipa || d.au) ? "say" : "def";
  return {
    kind: "dict", label: d.w, src: "Wiktionary", ipa: String(d.ipa || ""), au: String(d.au || ""), groups, syn, mode: m,
    hidden: groups.reduce((n, g) => n + Math.max(0, g.items.length - 2), 0) + (m !== "syn" && syn.length ? 1 : 0),
    copy: `${d.w}${d.ipa ? ` ${d.ipa}` : ""}: ${groups[0].items[0].t}`,
  };
};
// ----- Food calories and nutrients (task 332): the server's USDA FoodData Central entry (server/05-food) -----
// Asked only in the wordings that ask what is in a food: "calories in a banana", "how much protein in chicken breast",
// "banana calories", "nutrition facts banana", "banana vs apple calories". food = 1-3 plain words; nothing else is sent.
// The nutrients by USDA's nutrient number: [number, word, unit]
const FOOD_NUT = { cal: ["208", "calories", "kcal"], protein: ["203", "protein", "g"], carbs: ["205", "carbs", "g"], fat: ["204", "fat", "g"], fiber: ["291", "fiber", "g"], sugar: ["269", "sugar", "g"], satfat: ["606", "saturated fat", "g"], sodium: ["307", "sodium", "mg"], potassium: ["306", "potassium", "mg"], calcium: ["301", "calcium", "mg"], iron: ["303", "iron", "mg"], vitc: ["401", "vitamin C", "mg"], chol: ["601", "cholesterol", "mg"] };
const FOOD_NUT_NUMS = Object.values(FOOD_NUT).map((x) => x[0]);
const FOOD_SAY = { calories: "cal", calorie: "cal", kcal: "cal", cals: "cal", protein: "protein", carbs: "carbs", carb: "carbs", carbohydrates: "carbs", carbohydrate: "carbs", fat: "fat", "total fat": "fat", fiber: "fiber", fibre: "fiber", sugar: "sugar", sugars: "sugar", "saturated fat": "satfat", sodium: "sodium", potassium: "potassium", calcium: "calcium", iron: "iron", "vitamin c": "vitc", cholesterol: "chol", nutrition: "all", "nutrition facts": "all", "nutritional value": "all", "nutrition info": "all", nutrients: "all" };
const FOOD_NW = Object.keys(FOOD_SAY).sort((a, b) => b.length - a.length).join("|");
const FOOD_W = "([a-z][a-z'-]*(?: [a-z][a-z'-]*){0,2})";
// "calories in a mile", "calories burned walking", "protein in urine": what's asked about isn't a food
const FOOD_NOT = /\b(?:burn|burns|burned|burnt|burning|lose|loss|need|needs|day|daily|week|diet|deficit|calculator|calc|calculate|counter|chart|app|list|pound|pounds|lb|lbs|kg|kilo|gram|grams|mile|miles|km|step|steps|hour|hours|minute|minutes|walk|walking|run|running|sleep|sleeping|workout|exercise|body|my|your|urine|blood|diet|shake|powder|bar|bars|supplement|supplements|pill|pills|deficiency|foods|food|vegetables|fruits|meals|meal|per|serving|this|that|it|me|you|of|the|and|vs|or|cup|cups|tbsp|tsp|oz|ounce|ounces|slice|slices)\b/;
const foodQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/\s+/g, " ");
  if (!s || s.length > 80) return null;
  const food = (x) => { const w = String(x || "").replace(/^(?:a|an|one|1|the) /, "").trim(); return w && w.split(" ").length <= 3 && !FOOD_NOT.test(w) && !/^(?:a|an|one)$/.test(w) ? w : ""; };
  const pats = [
    [new RegExp(`^(?:how (?:many|much) )?(${FOOD_NW}) (?:(?:are|is|does) )?(?:there )?(?:in|of) (?:a |an |one |1 )?${FOOD_W}(?: have)?$`), 1, [2]],
    [new RegExp(`^${FOOD_W} (calories|calorie|kcal|nutrition facts|nutrition|nutritional value|nutrition info)$`), 2, [1]],
    [new RegExp(`^(nutrition facts|nutritional value|nutrition info)(?: of| in| for)? (?:a |an )?${FOOD_W}$`), 1, [2]],
    [new RegExp(`^(nutrition|nutrients) (?:of|in|for) (?:a |an )?${FOOD_W}$`), 1, [2]], // not "nutrition degree"
    [new RegExp(`^${FOOD_W} (?:vs\.?|versus) ${FOOD_W} (${FOOD_NW})$`), 3, [1, 2]],
    [new RegExp(`^(${FOOD_NW}) (?:in )?${FOOD_W} (?:vs\.?|versus) ${FOOD_W}$`), 1, [2, 3]],
  ];
  for (const [re, ni, fi] of pats) {
    const m = re.exec(s);
    if (!m) continue;
    const foods = fi.map((i) => food(m[i]));
    if (foods.some((f) => !f) || (foods.length === 2 && foods[0] === foods[1])) continue;
    const one = foods.length === 1 && /^(?:how (?:many|much) )?\S.*? (?:in|of) (?:a|an|one|1) /.test(s);
    return { n: FOOD_SAY[m[ni]], foods, one };
  }
  return null;
};
// "Bananas, raw" -> "Banana"; the number as a label says it (calories whole, grams and milligrams to 0.1 under 100)
const foodShort = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const foodFmt = (v, unit) => { const x = unit === "kcal" || v >= 100 ? Math.round(v) : Math.round(v * 10) / 10; return x.toLocaleString("en-US"); };
const foodSay = (k, v) => { const [, word, unit] = FOOD_NUT[k]; return unit === "kcal" ? `${foodFmt(v, unit)} calories` : `${foodFmt(v, unit)} ${unit} ${word}`; };
// fq: foodQuery; d: the server's reply { f: [entry per food] } (an entry: { d, n, p, w } or { nf }). No exact food, or USDA
// didn't answer = no card. w = the entry's form (task 347: "raw", "cooked" or "" for a survey food like bread; no w = raw).
const foodForm = (f) => (f.w == null ? "raw" : String(f.w));
const foodAnswer = (fq, d) => {
  const fs = d && Array.isArray(d.f) ? d.f : [];
  if (!fq || fs.length !== fq.foods.length || fs.some((f) => !f || !f.d || !f.n || typeof f.n !== "object")) return null;
  const k = fq.n === "all" ? "cal" : fq.n, num = FOOD_NUT[k][0];
  if (fs.some((f) => typeof f.n[num] !== "number")) return null;
  const src = "USDA FoodData Central";
  if (fs.length === 2) {
    const [a, b] = fs, [na, nb] = fq.foods.map(foodShort);
    const value = `${na} ${foodFmt(a.n[num], FOOD_NUT[k][2])} · ${nb} ${foodFmt(b.n[num], FOOD_NUT[k][2])} ${FOOD_NUT[k][2] === "kcal" ? "calories" : `${FOOD_NUT[k][2]} ${FOOD_NUT[k][1]}`}`;
    const fa = foodForm(a), fb = foodForm(b);
    return { kind: "food", label: `${na} vs ${fq.foods[1]}${fa && fa === fb ? `, ${fa}` : ""}`, src, value, parts: ["per 100 g", a.d, b.d], copy: `${value} per 100 g` };
  }
  const f = fs[0], p = fq.one && f.p && f.p.g > 0 ? f.p : null, per = (v) => (p ? (v * p.g) / 100 : v);
  const others = (fq.n === "all" ? ["protein", "carbs", "fat", "fiber", "sugar"] : k === "cal" ? ["protein", "carbs", "fat"] : ["cal"]).filter((x) => typeof f.n[FOOD_NUT[x][0]] === "number")
    .map((x) => (x === "cal" ? foodSay(x, per(f.n[FOOD_NUT[x][0]])) : `${FOOD_NUT[x][1]} ${foodFmt(per(f.n[FOOD_NUT[x][0]]), FOOD_NUT[x][2])} ${FOOD_NUT[x][2]}`));
  const value = foodSay(k, per(f.n[num]));
  // the head names the food as searched ("Chicken breast, raw"); USDA's own entry name comes last in the line, which drops
  // whole items from its end where it doesn't fit (page/09c ct-fit-drop)
  const label = `${foodShort(fq.foods[0])}${foodForm(f) ? `, ${foodForm(f)}` : ""}`;
  const parts = [p ? `${p.t} (${foodFmt(p.g, "g")} g)` : "per 100 g", p ? `${foodFmt(f.n[num], FOOD_NUT[k][2])} per 100 g` : "", ...others, String(f.d).toLowerCase() === label.toLowerCase() ? "" : f.d].filter(Boolean);
  return { kind: "food", label, src, value, parts, copy: `${f.d}: ${value}${p ? ` (${p.t})` : " per 100 g"}` };
};
// ----- answers/12-chance.js: coin flip, dice, random number (task 148): the intent only; the page draws the result -----
// Same intent pass as the weather card: exact wording only ("flip a coin", "roll 2d6", "random number between 1 and 50"),
// never a topic ("dice" the company, "random" the band). answer() stays pure: the roll is drawn once by the card
// (page/09p-chance.js, crypto random) and kept on it, so the same search never shows two results.
const chance = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/\s+/g, " ");
  let m;
  if (/^(?:(?:flip|toss) (?:a |the )?coin(?: online)?|coin (?:flip|toss)|heads or tails)$/.test(s)) return { kind: "chance", t: "coin", label: "Coin flip", src: "" };
  if ((m = /^(?:(?:roll|throw) )?(?:(\d{1,2}) ?)?d(\d{1,3})$/.exec(s)) || (m = /^(?:(?:roll|throw) (?:(?:a|an|the) |(\d{1,2}) )?(?:die|dice)|dice roll(?:er)?|die roll)$/.exec(s))) {
    const n = m[1] ? +m[1] : 1, sides = m[2] ? +m[2] : 6;
    if (n < 1 || n > 20 || sides < 2) return null;
    return { kind: "chance", t: "dice", n, sides, label: "Dice", src: `${n}d${sides}` };
  }
  if ((m = /^(?:random (?:number|integer)(?: generator)?|rng|pick a (?:random )?number)(?:(?: (?:between|from))? (-?\d{1,9}) ?(?:and|to|-|–) ?(-?\d{1,9}))?$/.exec(s))) {
    let lo = m[1] === undefined ? 1 : +m[1], hi = m[2] === undefined ? 100 : +m[2];
    if (lo > hi) [lo, hi] = [hi, lo];
    return { kind: "chance", t: "num", lo, hi, label: "Random number", src: `${lo} to ${hi}` };
  }
  return null;
};
// ----- answers/12b-cal.js: task 335: more date answers (week and workdays, holidays, sun, moon, on this day) -----
// Alex 2026-12-29 ("first seven groups"): pure math, conversion and on-page tools are computed here (calLocal: week
// number, days / weekdays / workdays between, leap year, days in a month, a date + N days, star sign, Chinese zodiac,
// the Hebrew / Islamic / Chinese date, and the yearly days that follow a calendar: Easter (03-dates), Ramadan and the
// Eids, Lunar New Year, Rosh Hashanah, Yom Kippur, Passover, Hanukkah (the browser's own calendars, Intl), Diwali (sun
// and moon positions)). A fact is looked up live at a named official source when searched and the card names it; source
// down = no box (calQuery + calAnswer: sunrise/sunset Open-Meteo, moon phases and eclipses U.S. Naval Observatory,
// public holidays Nager.Date, on this day Wikipedia). No fact tables in the code.
const CAL_MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const CAL_MONS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const calMon = (s) => CAL_MONS.findIndex((x) => x.startsWith(String(s).slice(0, 3)));
const calIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const calLong = (d) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const calShort = (d, y = true) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", ...(y ? { year: "numeric" } : {}) });
const calN = (n, w) => `${n.toLocaleString("en-US")} ${n === 1 ? w : `${w}s`}`;
const calCal = (d, from) => (from && dayDiff(from, d) ? { d: calIso(d), from: calIso(new Date(from.getFullYear(), from.getMonth(), from.getDate())) } : { d: calIso(d) });
// one day as people type it ("jan 1", "march 3 2027", "1st of may", "2027-01-03", "1/3/2027", "today", "tomorrow");
// no year = the nearest one (as task 324's day card)
const calDay = (s, now) => {
  const t = String(s || "").trim().replace(/^the /, "");
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (t === "today" || t === "now") return { d: base, y: true };
  if (t === "tomorrow") return { d: new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1), y: true };
  if (t === "yesterday") return { d: new Date(base.getFullYear(), base.getMonth(), base.getDate() - 1), y: true };
  let m, y = 0, mo = -1, da = 0;
  if ((m = new RegExp(`^${CAL_MON}\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?$`).exec(t))) { mo = calMon(m[1]); da = +m[2]; y = m[3] ? +m[3] : 0; }
  else if ((m = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${CAL_MON}(?:,? (\\d{4}))?$`).exec(t))) { mo = calMon(m[2]); da = +m[1]; y = m[3] ? +m[3] : 0; }
  else if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) { y = +m[1]; mo = +m[2] - 1; da = +m[3]; }
  else if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t))) { y = +m[3]; mo = +m[1] - 1; da = +m[2]; }
  else return null;
  const mk1 = (yy) => { const x = new Date(yy, mo, da); return x.getMonth() === mo && x.getDate() === da ? x : null; };
  if (y) { const d = mk1(y); return d ? { d, y: true } : null; }
  const c = [-1, 0, 1].map((k) => mk1(now.getFullYear() + k)).filter(Boolean).sort((a, b) => Math.abs(dayDiff(now, a)) - Math.abs(dayDiff(now, b)));
  return c.length ? { d: c[0], y: false } : null;
};
// ISO 8601 week: weeks start Monday, week 1 holds the year's first Thursday
const isoWeek = (d) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), wd = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - wd);
  const y = t.getUTCFullYear();
  return { w: Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7), y };
};
const c5isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
// Days from a to b, b not counted (as most day counters do); weekdays = Monday to Friday
const calSpan = (a, b) => {
  let days = 0, wk = 0;
  for (const d = new Date(a); d < b; d.setDate(d.getDate() + 1)) { days++; if (d.getDay() % 6) wk++; }
  return { days, wk };
};
// ----- Sun and moon positions (Meeus, Astronomical Algorithms ch. 25 and 47, main terms; ~0.02°): Diwali and star signs -----
const c5RAD = Math.PI / 180, c5sinD = (x) => Math.sin(x * c5RAD), c5n360 = (x) => ((x % 360) + 360) % 360;
const c5jdOf = (ms) => ms / 864e5 + 2440587.5;
const sunLon = (ms) => {
  const T = (c5jdOf(ms) - 2451545) / 36525, M = 357.52911 + 35999.05029 * T;
  const C = (1.914602 - 0.004817 * T) * c5sinD(M) + (0.019993 - 0.000101 * T) * c5sinD(2 * M) + 0.000289 * c5sinD(3 * M);
  return c5n360(280.46646 + 36000.76983 * T + C - 0.00569 - 0.00478 * c5sinD(125.04 - 1934.136 * T));
};
const c5MOON_T = [[0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618], [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332], [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066], [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720], [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528], [0, 0, 1, -2, 10980], [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034], [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888], [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036]];
const moonLon = (ms) => {
  const T = (c5jdOf(ms) - 2451545) / 36525;
  const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, Mp = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
  let s = 0;
  for (const [d, m, mp, f, c] of c5MOON_T) s += c * c5sinD(d * D + m * M + mp * Mp + f * F);
  return c5n360(218.3164477 + 481267.88123421 * T + s / 1e6 - 0.00478 * c5sinD(125.04 - 1934.136 * T));
};
const c5elong = (ms) => c5n360(moonLon(ms) - sunLon(ms));
// the moment the moon's lead over the sun reaches `deg`, between a and b (it grows ~12° a day: one crossing there)
const c5elongAt = (deg, a, b) => {
  const f = (t) => c5n360(c5elong(t) - deg + 180) - 180;
  let lo = a, hi = b;
  if (f(lo) > 0 || f(hi) < 0) return null;
  for (let i = 0; i < 50; i++) { const mid = (lo + hi) / 2; if (f(mid) < 0) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
};
// new moons from a to b (ms): where the lead wraps from ~359° to ~0°
const c5newMoons = (a, b) => {
  const out = [];
  for (let t = a; t < b; t += 864e5 / 2) { const e1 = c5elong(t), e2 = c5elong(t + 864e5 / 2); if (e2 < e1) { const x = c5elongAt(0, t - 1, t + 864e5 / 2 + 1); if (x) out.push(x); } }
  return out;
};
// Diwali (Lakshmi Puja): the amavasya (the moon's lead 348°-360°) that ends the month before the sun enters sidereal
// Scorpio (Lahiri ayanamsa), on the first evening in India (sunset ~17:40 IST = 12:10 UTC) that falls inside it
const diwali = (y) => {
  const ayan = 23.853 + (y - 2000) * 0.013969;
  const nms = c5newMoons(Date.UTC(y, 8, 20), Date.UTC(y, 11, 1)).filter((t) => c5n360(sunLon(t) - (210 + ayan) + 180) - 180 < 0);
  const t2 = nms[nms.length - 1];
  if (!t2) return null;
  const t1 = c5elongAt(348, t2 - 2 * 864e5, t2);
  for (let k = -2; k <= 1; k++) {
    const day = new Date(t2 + 5.5 * 3600e3), ev = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + k, 12, 10);
    if (t1 && ev >= t1 && ev <= t2) return new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + k);
  }
  const d = new Date(t2 + 5.5 * 3600e3);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};
// ----- The browser's own calendars (Intl): a day's date in them, and the days of year y that fall on a date of theirs -----
const c5intlParts = (cal, d, o) => { try { return Object.fromEntries(new Intl.DateTimeFormat(`en-US-u-ca-${cal}`, { timeZone: "UTC", ...o }).formatToParts(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12)).map((p) => [p.type, p.value])); } catch { return null; } };
const calFind = (y, cal, test) => {
  const out = [];
  for (const d = new Date(y, 0, 1); d.getFullYear() === y; d.setDate(d.getDate() + 1)) { const p = c5intlParts(cal, d, { month: cal === "hebrew" ? "long" : "numeric", day: "numeric" }); if (p && test(p.month, +p.day)) out.push(new Date(d)); }
  return out;
};
const c5ISL = "islamic-umalqura";
// name -> [label, (y) -> [start, end?] | null, the line under the date]
const c5ISL_NOTE = "Umm al-Qura calendar · may start a day later where the moon is sighted";
const c5HEB_NOTE = "Hebrew calendar · begins at sundown the evening before";
const CAL_DAYS = [
  [/^(?:ramadan|ramadhan|ramzan)(?: start)?$/, "Ramadan", (y) => { const a = calFind(y, c5ISL, (m, d) => m === "9" && d === 1)[0]; if (!a) return null; const b = calFind(y + (a.getMonth() > 9 ? 1 : 0), c5ISL, (m, d) => m === "10" && d === 1).find((x) => x > a); return [a, b && new Date(b.getFullYear(), b.getMonth(), b.getDate() - 1)]; }, c5ISL_NOTE],
  [/^eid(?: al[- ]fitr| ul[- ]fitr)?$/, "Eid al-Fitr", (y) => [calFind(y, c5ISL, (m, d) => m === "10" && d === 1)[0]], c5ISL_NOTE],
  [/^eid (?:al|ul)[- ]adha$|^bakri eid$/, "Eid al-Adha", (y) => [calFind(y, c5ISL, (m, d) => m === "12" && d === 10)[0]], c5ISL_NOTE],
  [/^(?:islamic new year|hijri new year|muharram)$/, "Islamic New Year", (y) => [calFind(y, c5ISL, (m, d) => m === "1" && d === 1)[0]], c5ISL_NOTE],
  [/^(?:lunar new year|chinese new year|spring festival|seollal)$/, "Lunar New Year", (y) => [calFind(y, "chinese", (m, d) => m === "1" && d === 1)[0]], "Chinese calendar"],
  [/^rosh hashanah?$/, "Rosh Hashanah", (y) => [calFind(y, "hebrew", (m, d) => m === "Tishri" && d === 1)[0]], c5HEB_NOTE],
  [/^yom kippur$/, "Yom Kippur", (y) => [calFind(y, "hebrew", (m, d) => m === "Tishri" && d === 10)[0]], c5HEB_NOTE],
  [/^(?:passover|pesach)$/, "Passover", (y) => [calFind(y, "hebrew", (m, d) => m === "Nisan" && d === 15)[0]], c5HEB_NOTE],
  [/^(?:hanukkah|chanukah|hanukah)$/, "Hanukkah", (y) => { const a = calFind(y, "hebrew", (m, d) => m === "Kislev" && d === 25)[0]; return a ? [a, new Date(a.getFullYear(), a.getMonth(), a.getDate() + 7)] : null; }, c5HEB_NOTE],
  [/^(?:diwali|deepavali|divali)$/, "Diwali", (y) => [diwali(y)], "Lakshmi Puja · the new-moon evening in India"],
];
const c5ANIMALS = ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"];
const c5ELEMENTS = ["Metal", "Water", "Wood", "Fire", "Earth"];
const c5SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const c5signOf = (d) => Math.floor(sunLon(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12)) / 30);
const CAL_TODAY = "(?:today|today's date|todays date|the date|date today|date|now)";
const c5ALT_CAL = { hebrew: ["hebrew", "Hebrew date"], jewish: ["hebrew", "Hebrew date"], islamic: [c5ISL, "Islamic (Hijri) date"], hijri: [c5ISL, "Islamic (Hijri) date"], arabic: [c5ISL, "Islamic (Hijri) date"], chinese: ["chinese", "Chinese calendar"], lunar: ["chinese", "Chinese calendar"] };
const c5altDate = (cal, d) => {
  if (cal === "hebrew") { const p = c5intlParts(cal, d, { year: "numeric", month: "long", day: "numeric" }); return p && `${p.day} ${p.month} ${p.year}`; }
  if (cal === c5ISL) { const p = c5intlParts(cal, d, { year: "numeric", month: "long", day: "numeric" }); return p && `${p.day} ${p.month} ${p.year} AH`; }
  const p = c5intlParts(cal, d, { month: "numeric", day: "numeric", year: "numeric" });
  return p && `Month ${p.month.replace("bis", " (leap)")}, day ${p.day} · year of the ${c5ANIMALS[(((d.getFullYear() - (+p.month < 11 || d.getMonth() > 1 ? 0 : 1) - 4) % 12) + 12) % 12]}`;
};

const calLocal = (q, nowMs = Date.now()) => {
  const now = new Date(nowMs);
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[?!.]+$/, "").replace(/^(?:how many|what is|what's|whats) /, "");
  if (!s || s.length > 80) return null;
  let m;
  // week number: "week number", "what week is it", "week number of march 3 2027", "what week of the year is it"
  if ((m = /^(?:(?:what|which|current|iso|this) )?week (?:number|no|#|of the year)(?: (?:is it|is today|today|now|this week|of the year))?(?: (?:of|for|on) (.+))?$|^(?:what|which) week(?: of the year)? is (?:it|this|today)(?: today| now)?$|^(?:what|which) week(?: number)? is (.+)$|^(.+?) week number$/.exec(s))) {
    const p = m[1] || m[2] || m[3] ? calDay(m[1] || m[2] || m[3], now) : { d: new Date(now.getFullYear(), now.getMonth(), now.getDate()) };
    if (!p) return null;
    const { w, y } = isoWeek(p.d), mon = new Date(p.d.getFullYear(), p.d.getMonth(), p.d.getDate() - ((p.d.getDay() + 6) % 7)), sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    return { kind: "date", label: m[1] || m[2] || m[3] ? `Week number · ${calShort(p.d)}` : "Week number · today", value: `Week ${w}`, detail: `ISO week ${w} of ${y} · ${calShort(mon, false)} – ${calShort(sun)}`, copy: String(w), cal: calCal(p.d) };
  }
  // "days between jan 1 and mar 1", "workdays between jan 1 and mar 1", "business days from may 1 2027 to june 1 2027"
  if ((m = /^(days|weekdays|workdays|work days|working days|business days|weeks)(?: are there)? (?:between|from) (.+?) (?:and|to|until|till) (.+?)(?: are there)?$/.exec(s))) {
    const a = calDay(m[2], now);
    if (!a) return null;
    let b = calDay(m[3], now);
    if (!b) return null;
    // the end without a year: the first such day after the start
    if (!b.y) { const yb = [a.d.getFullYear(), a.d.getFullYear() + 1].map((y) => calDay(`${m[3]} ${y}`, now)).find((x) => x && x.d > a.d); if (yb) b = yb; }
    if (b.d <= a.d) return null;
    const { days, wk } = calSpan(a.d, b.d), work = !/^(?:days|weeks)$/.test(m[1]);
    const span = `${calShort(a.d)} – ${calShort(b.d)}`;
    if (m[1] === "weeks") return { kind: "date", label: "Weeks between", value: `${+(days / 7).toFixed(2)} weeks`, detail: `${span} · ${calN(days, "day")}`, copy: String(+(days / 7).toFixed(2)), cal: { d: calIso(b.d), from: calIso(a.d) } };
    return work
      ? { kind: "date", label: "Workdays between", value: calN(wk, "workday"), detail: `${span} · Monday to Friday, end day not counted, holidays not removed · ${calN(days, "day")} in all`, copy: String(wk), cal: { d: calIso(b.d), from: calIso(a.d) } }
      : { kind: "date", label: "Days between", value: calN(days, "day"), detail: `${span} · end day not counted · ${calN(wk, "weekday")}`, copy: String(days), cal: { d: calIso(b.d), from: calIso(a.d) } };
  }
  // "is 2028 a leap year", "2028 leap year", "next leap year", "when is the next leap year"
  if ((m = /^(?:is (\d{4}) a leap year|(\d{4}) (?:a )?leap year|leap year (\d{4})|(?:when is )?(?:the )?next leap year)$/.exec(s))) {
    const y = +(m[1] || m[2] || m[3]) || 0;
    if (y) {
      const leap = c5isLeap(y), why = y % 400 === 0 ? "divisible by 400" : y % 100 === 0 ? "divisible by 100 but not 400" : y % 4 === 0 ? "divisible by 4" : "not divisible by 4";
      return { kind: "date", label: `Is ${y} a leap year?`, value: leap ? "Yes" : "No", detail: `${y} has ${leap ? 366 : 365} days · ${why}${leap ? ` · February 29 is a ${new Date(y, 1, 29).toLocaleDateString("en-US", { weekday: "long" })}` : ""}`, copy: leap ? "Yes" : "No" };
    }
    let n = now.getFullYear() + 1; while (!c5isLeap(n)) n++;
    const f = new Date(n, 1, 29);
    return { kind: "date", label: "Next leap year", value: String(n), detail: `February 29, ${n} is a ${f.toLocaleDateString("en-US", { weekday: "long" })}`, copy: String(n), cal: calCal(f, now) };
  }
  // "days in february 2028", "how many days in february", "days in 2028"
  if ((m = new RegExp(`^days (?:are )?(?:there )?in (?:the month of )?${CAL_MON}(?:,? (\\d{4}))?$`).exec(s))) {
    const y = m[2] ? +m[2] : now.getFullYear(), mo = calMon(m[1]), n = new Date(y, mo + 1, 0).getDate();
    const name = new Date(y, mo, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
    return { kind: "date", label: `Days in ${name}`, value: `${n} days`, detail: mo === 1 ? `${y} is ${c5isLeap(y) ? "" : "not "}a leap year` : `${name} starts on a ${new Date(y, mo, 1).toLocaleDateString("en-US", { weekday: "long" })}`, copy: String(n) };
  }
  if ((m = /^days (?:are )?(?:there )?in (?:the year )?(\d{4})$/.exec(s))) {
    const y = +m[1], n = c5isLeap(y) ? 366 : 365;
    return { kind: "date", label: `Days in ${y}`, value: `${n} days`, detail: c5isLeap(y) ? `${y} is a leap year` : `${y} is not a leap year`, copy: String(n) };
  }
  // "jan 1 + 45 days", "march 3 2027 plus 2 weeks", "45 days after jan 1", "10 days before christmas" stays with 03-dates
  let base = null, n = 0, u = "", sign = 1;
  if ((m = /^(.+?) ?(\+|-|plus|minus) ?(\d{1,5}) (days?|weeks?|months?|years?)$/.exec(s))) { base = m[1]; sign = m[2] === "-" || m[2] === "minus" ? -1 : 1; n = +m[3]; u = m[4]; }
  else if ((m = /^(?:what (?:date|day) is )?(\d{1,5}) (days?|weeks?|months?|years?) (after|before|from) (.+)$/.exec(s)) && !/^(?:today|now)$/.test(m[4])) { base = m[4]; sign = m[3] === "before" ? -1 : 1; n = +m[1]; u = m[2]; }
  if (base) {
    const p = calDay(base, now);
    if (!p) return null;
    const d = new Date(p.d), un = u.replace(/s$/, "");
    if (un === "day") d.setDate(d.getDate() + sign * n); else if (un === "week") d.setDate(d.getDate() + sign * n * 7); else if (un === "month") d.setMonth(d.getMonth() + sign * n); else d.setFullYear(d.getFullYear() + sign * n);
    if (isNaN(d)) return null;
    return { kind: "date", label: `${calShort(p.d)} ${sign < 0 ? "−" : "+"} ${calN(n, un)}`, value: calLong(d), detail: `${calN(Math.abs(dayDiff(p.d, d)), "day")} ${sign < 0 ? "before" : "after"} ${calLong(p.d)}`, copy: calIso(d), cal: { d: calIso(d), from: calIso(p.d) } };
  }
  // star sign: "zodiac sign march 3", "march 3 zodiac", "what sign is march 3", "star sign for 3rd of march"
  if ((m = /^(?:(?:what )?(?:zodiac|star|astrological|astrology|horoscope) sign(?: is| for| of)?|(?:what )?sign is|zodiac(?: for| of)?) (.+)$|^(.+?) (?:zodiac|zodiac sign|star sign|sign|horoscope sign)$/.exec(s))) {
    const p = calDay(m[1] || m[2], now);
    if (p) {
      const i = c5signOf(p.d), y = p.d.getFullYear();
      let a = new Date(p.d), b = new Date(p.d);
      while (c5signOf(new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1)) === i) a.setDate(a.getDate() - 1);
      while (c5signOf(new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1)) === i) b.setDate(b.getDate() + 1);
      const md = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      return { kind: "date", label: `Star sign · ${p.d.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`, value: c5SIGNS[i], detail: `${c5SIGNS[i]}: ${md(a)} – ${md(b)} in ${y} (by the sun's position; edges move a day some years)`, copy: c5SIGNS[i] };
    }
  }
  // Chinese zodiac: "chinese zodiac 1990", "1990 chinese zodiac", "what chinese zodiac is 1990", "year of the 2027"
  if ((m = /^(?:what )?(?:chinese|lunar) (?:zodiac|zodiac sign|zodiac animal|year|animal|sign)(?: (?:for|of|is|in))?(?: (\d{4}))?$|^(\d{4}) (?:chinese|lunar) (?:zodiac|zodiac sign|zodiac animal|year|animal|sign)$|^what chinese zodiac (?:animal |sign )?is (\d{4})$/.exec(s))) {
    const y = +(m[1] || m[2] || m[3]) || now.getFullYear();
    if (y < 1900 || y > 2100) return null;
    const a = calFind(y, "chinese", (mo, d) => mo === "1" && d === 1)[0], b = calFind(y + 1, "chinese", (mo, d) => mo === "1" && d === 1)[0];
    if (!a || !b) return null;
    const animal = c5ANIMALS[(((y - 4) % 12) + 12) % 12], el = c5ELEMENTS[Math.floor((((y % 10) + 10) % 10) / 2)];
    const end = new Date(b.getFullYear(), b.getMonth(), b.getDate() - 1);
    return { kind: "date", label: `Chinese zodiac · ${y}`, value: animal, detail: `${el} ${animal} · ${a.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} – ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} (Chinese calendar); born in January or early February = the year before's animal`, copy: animal };
  }
  // the date in another calendar: "today in hebrew calendar", "hebrew date today", "hijri date", "jan 1 2027 in hebrew"
  if ((m = new RegExp(`^(?:${CAL_TODAY}|(.+?)) (?:in|on) (?:the )?(hebrew|jewish|islamic|hijri|arabic|chinese|lunar) (?:calendar|date)$|^(?:what is )?(?:the )?(?:${CAL_TODAY} )?(?:(hebrew|jewish|islamic|hijri|chinese|lunar) (?:calendar )?date)(?: today| now| of (.+?))?$|^(hebrew|jewish|islamic|hijri) date (?:of|for) (.+)$`).exec(s))) {
    const k = m[2] || m[3] || m[5], when = m[1] || m[4] || m[6];
    const p = when ? calDay(when, now) : { d: new Date(now.getFullYear(), now.getMonth(), now.getDate()) };
    if (!p || !c5ALT_CAL[k]) return null;
    const [cal, label] = c5ALT_CAL[k], v = c5altDate(cal, p.d);
    if (!v) return null;
    return { kind: "date", label: `${label} · ${when ? calShort(p.d) : "today"}`, value: v, detail: `${calLong(p.d)}${cal === "hebrew" ? " · Hebrew dates begin at the sundown before" : cal === c5ISL ? " · Umm al-Qura calendar" : ""}`, copy: v, cal: calCal(p.d) };
  }
  // a day of another calendar: "ramadan 2027", "when is diwali", "lunar new year 2027 date", "eid al adha 2027"
  if ((m = /^(?:(when|what day|what date)(?: is| does| will| was)? )?(?:the )?(.+?)(?: (\d{4}))?(?: (date|dates|start|begin|begins|start date|day))?$/.exec(s))) {
    const name = m[2].replace(/ (?:start|begins?|starts)$/, ""), yr = m[3] ? +m[3] : 0, asked = !!(m[1] || m[3] || m[4]);
    const h = CAL_DAYS.find(([re]) => re.test(name));
    if (!h || !asked || (yr && (yr < 1900 || yr > 2100))) return null;
    // no year: the next one (still on today counts)
    let r = null, y = yr || now.getFullYear();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (let k = 0; k < 2; k++, y++) { const x = h[2](y); if (x && x[0] && (yr || (x[1] || x[0]) >= today)) { r = x; break; } if (yr) break; }
    if (!r || !r[0]) return null;
    const [a, b] = r, n = dayDiff(today, a);
    const rel = n === 0 ? "today" : n === 1 ? "tomorrow" : n > 0 ? `in ${calN(n, "day")}` : `${calN(-n, "day")} ago`;
    return { kind: "date", label: `${h[1]} ${a.getFullYear()}`, value: b ? `${calShort(a)} – ${calShort(b)}` : calLong(a), detail: `${b ? `${calN(dayDiff(a, b) + 1, "day")} · ` : ""}${rel} · ${h[3]}`, copy: calIso(a), cal: calCal(a, today) };
  }
  return null;
};

// ----- Live: the searches that need an official source (page/04 asks /cal, server/05-cal looks it up) -----
// calQuery(q) -> { k, ... } or null. k: sun (p = place, or "" = the browser's time zone city), moon (n: "now" | "full"
// | "new"), eclipse (y = a year or 0 = the next), hol (c = country words, y), otd (t: events | births | deaths, md
// = "MM-DD" or "" = today, y = a year to pick). Only these words are sent.
const c5SUN_W = "(sunrise and sunset|sunset and sunrise|sunrise sunset|sunrise|sunset|sun ?rise|sun ?set|day length|length of (?:the )?day|daylight hours|hours of daylight|how long is the day|daylight)";
const c5PLACE_OK = (p) => !p || (/^[\p{L}][\p{L}' .-]*(?:,? [\p{L}][\p{L}' .-]*){0,3}$/u.test(p) && !/\b(?:boulevard|strip|movie|film|song|lyrics|tequila|senior|living|beach|hotel|resort|yoga|painting|photo|photos|picture|pictures|wallpaper|quotes|drawing|color|colors|on mars|meaning|tattoo|cocktail|club|series|show)\b/.test(p));
const calQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[?!.]+$/, "").replace(/^(?:what is|what's|whats) /, "");
  if (!s || s.length > 80 || s.startsWith("!")) return null;
  let m;
  // sun
  {
    const t = s.replace(/^(?:what time is|what time's|when is|when's|time of|times of) (?:the )?/, "").replace(/ (?:today|tonight|tomorrow|now)$/, "").replace(/ (?:today|tomorrow)(?= (?:in|at|for) )/, "");
    const asked = t !== s || /^(?:sunrise and sunset|sunset and sunrise|sunrise sunset|day length|length of|daylight hours|hours of daylight|how long is the day)/.test(t) || / times?\b/.test(t);
    if ((m = new RegExp(`^${c5SUN_W}(?: times?)?(?: (?:today|tomorrow))?(?:(?: in| at| for)? (.+))?$`).exec(t)) && (asked || (m[2] && / (?:in|at|for) /.test(` ${t.slice(m[1].length)} `)))) {
      const p = (m[2] || "").replace(/^(?:in|at|for) /, "").replace(/ (?:today|tomorrow)$/, "").trim();
      if (m[1] === "daylight" && !p) return null;
      if (c5PLACE_OK(p) && !/^(?:times?|today|tomorrow|here|near me|my area|my location)$/.test(p)) return { k: "sun", p, w: m[1], tm: /\btomorrow\b/.test(s) ? 1 : 0 };
    }
  }
  // moon
  if (/^(?:(?:current |today'?s |tonight'?s )?(?:moon phase|phase of (?:the )?moon|lunar phase)(?: today| tonight| now)?|(?:what|which) (?:phase is the moon|is the moon phase|moon phase is it|moon is it|moon is tonight)(?: today| tonight| now)?|moon (?:tonight|today)|is it a full moon(?: tonight| today)?|is (?:there|tonight) a full moon(?: tonight)?)$/.test(s)) return { k: "moon", n: "now" };
  if ((m = /^(?:when is )?(?:the )?next (full|new) moon$|^(?:when is )?(?:the )?(full|new) moon (?:date|this month|next)$/.exec(s))) return { k: "moon", n: m[1] || m[2] };
  // eclipse
  if ((m = /^(?:when is )?(?:the )?next (?:total )?(?:solar )?eclipse$|^(?:solar eclipses?|eclipses?) (\d{4})$|^(\d{4}) (?:solar )?eclipses?$/.exec(s))) return { k: "eclipse", y: +(m[1] || m[2]) || 0 };
  // public holidays of a country
  if ((m = /^(?:(?:public|bank|national|federal|official|government|statutory) holidays?(?: in| of| for)? (.+?)|(.+?) (?:public|bank|national|federal|official|statutory) holidays?|holidays in (.+?))(?: (\d{4}))?$/.exec(s)) || (m = /^(federal|bank) holidays?(?: (\d{4}))?$/.exec(s))) {
    if (m.length === 3) return { k: "hol", c: m[1] === "federal" ? "united states" : "united kingdom", y: +m[2] || 0 };
    const c = (m[1] || m[2] || m[3] || "").replace(/^the /, "").replace(/ (\d{4})$/, "").trim(), y = +m[4] || +((/ (\d{4})$/.exec(m[1] || m[2] || m[3] || "") || [])[1]) || 0;
    if (c && /^[a-z][a-z .'-]*$/.test(c) && c.split(" ").length <= 4 && !/\b(?:list|calendar|this|next|year|month|week|weekend|days?|deals|sale|movie|movies|songs?|card|cards|cookie|cookies|recipes?|decor|ideas|packages|travel|destinations|vacation|pay|schedule|hours|open|closed|ups|usps|fedex|bank|banks|stock|market|school|schools)\b/.test(c)) return { k: "hol", c, y };
    return null;
  }
  // on this day (Wikipedia's feed)
  if (/^(?:today in history|this day in history|on this day(?: in history)?|(?:what|which events) happened (?:on this day|today)(?: in history)?|history today|events today in history|historical events today)$/.test(s)) return { k: "otd", t: "events", md: "", y: 0 };
  if (/^(?:who was born today|who were born today|famous (?:people|birthdays?) (?:born )?today|celebrity birthdays today|(?:whose|who's) birthday is (?:it )?today|born today|birthdays today)$/.test(s)) return { k: "otd", t: "births", md: "", y: 0 };
  if (/^(?:who died today|famous (?:people who died|deaths) today|died today)$/.test(s)) return { k: "otd", t: "deaths", md: "", y: 0 };
  if ((m = new RegExp(`^(?:what happened|what events happened|events|historical events|this day in history|on this day)(?: on| in history on)? (?:${CAL_MON}\\.? (\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${CAL_MON})(?:,? (\\d{4}))?$`).exec(s))) {
    const mo = calMon(m[1] || m[4]) + 1, d = +(m[2] || m[3]);
    if (d < 1 || d > new Date(2024, mo, 0).getDate()) return null;
    return { k: "otd", t: "events", md: `${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`, y: +m[5] || 0 };
  }
  if ((m = new RegExp(`^(?:who was born|famous (?:people|birthdays?)(?: born)?|celebrities born|born|famous people who died|who died)(?: on)? ${CAL_MON}\\.? (\\d{1,2})(?:st|nd|rd|th)?$`).exec(s))) {
    const mo = calMon(m[1]) + 1, d = +m[2];
    if (d < 1 || d > new Date(2024, mo, 0).getDate()) return null;
    return { k: "otd", t: /died/.test(s) ? "deaths" : "births", md: `${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`, y: 0 };
  }
  return null;
};
// The browser's time zone city for a sun search without a place ("America/New_York" -> "New York")
const tzCity = (tz) => { const c = String(tz || "").split("/").pop().replace(/_/g, " "); return /^[A-Z][A-Za-z .'-]+$/.test(c) && !/^(?:UTC|GMT|Etc)/.test(c) ? c : ""; };
const c5yr = (x) => (+x.year < 0 ? `${-x.year} BC` : String(x.year));
const c5otdMd = (md) => { const [mo, d] = md.split("-").map(Number); return new Date(2024, mo - 1, d).toLocaleDateString("en-US", { month: "long", day: "numeric" }); };
const c5hm = (iso) => { const m = /T(\d{2}):(\d{2})/.exec(String(iso || "")); if (!m) return ""; const h = +m[1]; return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`; };
const c5MOON_NAMES = { NewMoon: "New moon", FirstQuarter: "First quarter", FullMoon: "Full moon", LastQuarter: "Last quarter", WaxingCrescent: "Waxing crescent", WaxingGibbous: "Waxing gibbous", WaningGibbous: "Waning gibbous", WaningCrescent: "Waning crescent" };
const c5ymd = (o) => (o && o.year ? new Date(o.year, o.month - 1, o.day) : null);
// cq: calQuery; d: the server's reply (server/05-cal calFor). Anything missing = no card.
const calAnswer = (cq, d) => {
  if (!cq || !d || typeof d !== "object") return null;
  if (cq.k === "sun") {
    if (!d.place || !d.rise || !d.set) return null;
    const len = +d.len > 0 ? `${Math.floor(d.len / 3600)} h ${Math.round((d.len % 3600) / 60)} min of daylight` : "";
    const one = /^(?:sunrise|sun ?rise)$/.test(cq.w || "") ? "rise" : /^(?:sunset|sun ?set)$/.test(cq.w || "") ? "set" : "";
    const value = one === "rise" ? `Sunrise ${c5hm(d.rise)}` : one === "set" ? `Sunset ${c5hm(d.set)}` : /day|daylight/.test(cq.w || "") && len ? len.replace(/ of daylight$/, "") : `Sunrise ${c5hm(d.rise)} · Sunset ${c5hm(d.set)}`;
    const day = c5ymd(d.day);
    return { kind: "cal", label: `${d.place}${day ? ` · ${calShort(day, false)}` : ""}`, src: "Open-Meteo", value, parts: [one === "rise" ? `Sunset ${c5hm(d.set)}` : one === "set" ? `Sunrise ${c5hm(d.rise)}` : /day|daylight/.test(cq.w || "") ? `Sunrise ${c5hm(d.rise)} · Sunset ${c5hm(d.set)}` : "", len, d.tz ? `local time (${d.tz})` : ""].filter(Boolean), copy: `${d.place}: sunrise ${c5hm(d.rise)}, sunset ${c5hm(d.set)}` };
  }
  if (cq.k === "moon") {
    const ph = Array.isArray(d.ph) ? d.ph.filter((x) => x && c5MOON_NAMES[x.phase] && x.year) : [];
    const at = (x) => `${calShort(c5ymd(x))}, ${x.time} UTC`;
    if (cq.n === "now") {
      if (!d.cur || !c5MOON_NAMES[d.cur]) return null;
      const next = ph[0];
      return { kind: "cal", label: `Moon · ${d.day ? calShort(c5ymd(d.day)) : "today"}`, src: "U.S. Naval Observatory", value: c5MOON_NAMES[d.cur], parts: [d.ill ? `${d.ill} lit` : "", next ? `${c5MOON_NAMES[next.phase].toLowerCase().replace(/^./, (c) => c.toUpperCase())} ${at(next)}` : ""].filter(Boolean), copy: `${c5MOON_NAMES[d.cur]}${d.ill ? ` (${d.ill} lit)` : ""}` };
    }
    const want = cq.n === "full" ? "FullMoon" : "NewMoon", hits = ph.filter((x) => x.phase === want);
    if (!hits.length) return null;
    const a = c5ymd(hits[0]);
    return { kind: "cal", label: `Next ${cq.n} moon`, src: "U.S. Naval Observatory", value: calLong(a), parts: [`${hits[0].time} UTC`, ...hits.slice(1, 3).map((x) => `then ${calShort(c5ymd(x))}`)], copy: calIso(a), cal: { d: calIso(a) } };
  }
  if (cq.k === "eclipse") {
    const e = Array.isArray(d.e) ? d.e.filter((x) => x && x.year && /eclipse/i.test(x.event || "")) : [];
    if (!e.length) return null;
    const a = c5ymd(e[0]), kind = String(e[0].event).replace(/ of .*$/, "");
    return { kind: "cal", label: cq.y ? `Solar eclipses ${cq.y}` : "Next solar eclipse", src: "U.S. Naval Observatory", value: `${kind} · ${calShort(a)}`, parts: e.slice(1, 3).map((x) => `${String(x.event).replace(/ of .*$/, "")} · ${calShort(c5ymd(x))}`), copy: `${e[0].event}`, cal: { d: calIso(a) } };
  }
  if (cq.k === "hol") {
    const h = Array.isArray(d.h) ? d.h.filter((x) => x && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.name) : [];
    if (!h.length || !d.country) return null;
    const day = (x) => { const [y, mo, da] = x.date.split("-").map(Number); return new Date(y, mo - 1, da); };
    // task 347: nationwide days, and days in most regions with the few they are (not) in ("not in Scotland")
    const nat = h.filter((x) => x.global !== false), list = nat.length ? h.filter((x) => x.global !== false || x.where) : h;
    const one = (x, at) => `${at} ${x.name}${x.where ? ` (${x.where})` : ""}`;
    const md = (x) => day(x).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const today = d.today ? c5ymd(d.today) : null, next = today && list.find((x) => day(x) >= today);
    return { kind: "cal", label: `Public holidays · ${d.country} ${d.y}`, src: "Nager.Date", value: next && !cq.y ? `Next: ${one(next, "").trim()} · ${calShort(day(next))}` : `${(nat.length ? nat : list).length} nationwide public holidays`, parts: list.map((x) => one(x, md(x))), copy: list.map((x) => one(x, x.date)).join("\n") };
  }
  if (cq.k === "otd") {
    const it = Array.isArray(d.it) ? d.it.filter((x) => x && x.text && Number.isFinite(+x.year)) : [];
    if (!it.length || !d.md) return null;
    const date = c5otdMd(d.md);
    // the sentence goes on the smaller detail line (Wikipedia writes whole sentences; the value line stays short)
    if (cq.t === "events") {
      const pick = cq.y ? it.filter((x) => +x.year === cq.y) : it;
      if (!pick.length) return null;
      return { kind: "cal", label: `${cq.y ? `${date}, ${cq.y}` : `On this day · ${date}`}`, src: "Wikipedia", value: c5yr(pick[0]), detail: pick[0].text.replace(/ \([^()]*pictured\)/g, ""), copy: pick.slice(0, 4).map((x) => `${c5yr(x)}: ${x.text}`).join("\n") };
    }
    const who = (x) => String(x.text).split(",")[0], what = (x) => String(x.text).split(",").slice(1).join(",").trim();
    return { kind: "cal", label: `${cq.t === "births" ? "Born" : "Died"} on ${date}`, src: "Wikipedia", value: who(it[0]), detail: `${what(it[0]) ? `${what(it[0])}, ` : ""}${cq.t === "births" ? "born" : "died"} ${c5yr(it[0])}`, parts: it.slice(1, 8).map((x) => `${who(x)} (${c5yr(x)})`), copy: it.slice(0, 8).map((x) => `${c5yr(x)}: ${x.text}`).join("\n") };
  }
  return null;
};
// ----- answers/12c-calc.js: more calculator words (task 336): bases, roman and number words, number theory, statistics,
// constants, geometry, loans, BMI / pace / due date -----
// Alex 2026-12-29 ("first seven groups"): pure math, conversion and on-page tools are computed locally; a fact is looked up
// live at a named official source and the box names it (source down = no box); no fact tables in the code; the existing
// answer card look. So everything here is computed from the search's own numbers, except the physical constants: their
// values come from NIST's CODATA listing, asked when searched (server/05-cst.js); mcConstQuery only maps the words people
// type to NIST's own name of the quantity. Exact wording only: a topic ("prime video", "mean girls", "mortgage rates",
// "roman empire", "speed of light movie") gets nothing.
const MC_NUM = "(-?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?|-?\\.\\d+)";
const mcN = (s) => Number(String(s).replace(/,/g, ""));
const mcCard = (label, value, detail, copy) => ({ kind: "calc", label, value, detail, copy: copy != null ? String(copy) : String(value) });
const mcInt = (s) => (/^\d{1,16}$/.test(s) && Number.isSafeInteger(+s) ? +s : null);

// ----- Number bases: "255 in hex", "0xff to decimal", "1010 binary to decimal", "255 to base 36" -----
const MC_BASE = { hex: 16, hexadecimal: 16, binary: 2, bin: 2, octal: 8, oct: 8, decimal: 10, dec: 10 };
const MC_BW = "(hex|hexadecimal|binary|bin|octal|oct|decimal|dec|base ?(?:[2-9]|[12]\\d|3[0-6]))";
const mcBaseOf = (w) => (MC_BASE[w] || +String(w).replace(/^base ?/, ""));
const mcParseIn = (t, b) => {
  t = t.toLowerCase().replace(/_/g, "");
  const pre = { "0x": 16, "0b": 2, "0o": 8 }[t.slice(0, 2)];
  if (pre && (!b || b === pre)) { b = pre; t = t.slice(2); }
  b = b || 10;
  if (!t || t.length > 64) return null;
  const dig = "0123456789abcdefghijklmnopqrstuvwxyz".slice(0, b);
  if ([...t].some((c) => !dig.includes(c))) return null;
  let v = 0n;
  for (const c of t) v = v * BigInt(b) + BigInt(dig.indexOf(c));
  return v;
};
const mcShowBase = (v, b) => { const s = v.toString(b).toUpperCase(); return b === 16 ? `0x${s}` : b === 2 ? `0b${s}` : b === 8 ? `0o${s}` : b === 10 ? v.toLocaleString("en-US") : `${s} (base ${b})`; };
const mcBases = (s) => {
  let m, v, to;
  if ((m = new RegExp(`^(?:convert )?(0x[0-9a-f]+|0b[01]+|0o[0-7]+|\\d+) (?:in|to|into|as) ${MC_BW}$`).exec(s))) { v = mcParseIn(m[1]); to = mcBaseOf(m[2]); }
  else if ((m = new RegExp(`^(?:convert )?(?:${MC_BW} )?([0-9a-z]+) ${MC_BW} (?:in|to|into|as) ${MC_BW}$`).exec(s)) && !m[1]) { v = mcParseIn(m[2], mcBaseOf(m[3])); to = mcBaseOf(m[4]); }
  else if ((m = new RegExp(`^(?:convert )?${MC_BW} ([0-9a-z]+) (?:in|to|into|as) ${MC_BW}$`).exec(s))) { v = mcParseIn(m[2], mcBaseOf(m[1])); to = mcBaseOf(m[3]); }
  if (v == null || !to) return null;
  const all = [10, 16, 2, 8].filter((b) => b !== to).map((b) => mcShowBase(v, b));
  const out = mcShowBase(v, to);
  return mcCard("Number bases", out, `${out} = ${all.join(" = ")}`, out.replace(/ \(base \d+\)$/, "").replace(/,/g, ""));
};

// ----- Roman numerals and number words: "1994 in roman numerals", "mcmxciv in numbers", "123 in words" -----
const MC_ROM = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
const mcToRoman = (n) => { let s = ""; for (const [v, r] of MC_ROM) while (n >= v) { s += r; n -= v; } return s; };
const MC_ROM_OK = /^m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/;
const mcFromRoman = (r) => { const t = r.toLowerCase(); if (!t || !MC_ROM_OK.test(t)) return null; let n = 0, i = 0; for (const [v, x] of MC_ROM) { const l = x.toLowerCase(); while (t.startsWith(l, i)) { n += v; i += l.length; } } return n; };
const MC_ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const MC_TENS = "  twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const MC_BIG = ["", "thousand", "million", "billion", "trillion", "quadrillion"];
const mcUnder1000 = (n) => { const h = Math.floor(n / 100), r = n % 100, o = []; if (h) o.push(`${MC_ONES[h]} hundred`); if (r) o.push(r < 20 ? MC_ONES[r] : MC_TENS[Math.floor(r / 10)] + (r % 10 ? `-${MC_ONES[r % 10]}` : "")); return o.join(" "); };
const mcWords = (n) => {
  if (n === 0) return "zero";
  const parts = [];
  for (let i = 0; n > 0; i++, n = Math.floor(n / 1000)) { const c = n % 1000; if (c) parts.unshift(`${mcUnder1000(c)}${MC_BIG[i] ? ` ${MC_BIG[i]}` : ""}`); }
  return parts.join(" ");
};
const mcRoman = (s) => {
  let m;
  if ((m = /^(?:what is |convert )?(\d{1,4}) (?:in|to|into|as) roman(?: numerals?)?$/.exec(s)) || (m = /^roman numerals? (?:for )?(\d{1,4})$/.exec(s)) || (m = /^(\d{1,4}) roman numerals?$/.exec(s))) {
    const n = +m[1];
    if (n < 1 || n > 3999) return null;
    const r = mcToRoman(n);
    return mcCard("Roman numerals", r, `${n} = ${r}`, r);
  }
  if ((m = /^(?:what is )?([mdclxvi]{1,15}) (?:in|to|into|as) (?:arabic )?(?:numbers?|numerals?|digits|decimal)$/.exec(s)) || (m = /^roman numerals? ([mdclxvi]{1,15})$/.exec(s)) || (m = /^([mdclxvi]{1,15}) (?:roman numerals?|in roman numerals?)$/.exec(s))) {
    const n = mcFromRoman(m[1]);
    if (!n || (!/roman/.test(s) && m[1].length < 4)) return null; // "mix in numbers" is a recipe, "xiv roman numerals" asks
    return mcCard("Roman numerals", n.toLocaleString("en-US"), `${m[1].toUpperCase()} = ${n}`, n);
  }
  if ((m = /^(?:spell |write )?(\d{1,3}(?:,\d{3})*|\d{1,16}) (?:in|to|into|as) (?:english )?words$/.exec(s)) || (m = /^how (?:do you|to) (?:spell|write) (\d{1,3}(?:,\d{3})*|\d{1,16}) in words$/.exec(s))) {
    const n = mcN(m[1]);
    if (!Number.isSafeInteger(n)) return null;
    const w = mcWords(n);
    return mcCard("Number in words", w, `${n.toLocaleString("en-US")} = ${w}`, w);
  }
  return null;
};

// ----- Number theory: "is 97 prime", "prime factors of 360", "factors of 36", "gcd of 12 and 18", "lcm of 4 6", "10 choose 3" -----
const mcFactor = (n) => { const f = []; for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) while (n % p === 0) { f.push(p); n /= p; } if (n > 1) f.push(n); return f; };
const mcIsPrime = (n) => n >= 2 && mcFactor(n).length === 1;
const MC_SUP = (k) => String(k).replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
const mcPow = (f) => { const c = new Map(); f.forEach((p) => c.set(p, (c.get(p) || 0) + 1)); return [...c].map(([p, k]) => (k > 1 ? `${p.toLocaleString("en-US")}${MC_SUP(k)}` : p.toLocaleString("en-US"))).join(" × "); };
const mcGcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
const MC_LIST = "(\\d{1,12}(?:(?:,? and |, ?| )\\d{1,12})+)";
const mcInts = (t) => t.split(/,? and |, ?| /).map(Number);
const mcTheory = (s) => {
  let m;
  const LIM = 1e12;
  if ((m = /^is (\d{1,13}) (?:a )?prime(?: number)?$/.exec(s))) {
    const n = +m[1];
    if (n > LIM) return null;
    let nx = n + 1; while (!mcIsPrime(nx)) nx++;
    if (mcIsPrime(n)) return mcCard("Prime number", `Yes, ${n.toLocaleString("en-US")} is prime`, `Only divisible by 1 and itself · next prime ${nx.toLocaleString("en-US")}`, "yes");
    const why = n < 2 ? `Primes start at 2` : `${n.toLocaleString("en-US")} = ${mcPow(mcFactor(n))}`;
    return mcCard("Prime number", `No, ${n.toLocaleString("en-US")} is not prime`, `${why} · next prime ${nx.toLocaleString("en-US")}`, "no");
  }
  if ((m = /^(?:prime factors?|prime factori[sz]ation|factori[sz]ation|factori[sz]e) (?:of )?(\d{1,13})$/.exec(s))) {
    const n = +m[1];
    if (n < 2 || n > LIM) return null;
    const f = mcFactor(n), v = mcPow(f);
    return mcCard("Prime factors", v, `${n.toLocaleString("en-US")} = ${f.join(" × ")}`, f.join(" × "));
  }
  if ((m = /^(?:all )?(?:factors|divisors) of (\d{1,10})$/.exec(s))) {
    const n = +m[1];
    if (n < 1 || n > 1e10) return null;
    const lo = [], hi = [];
    for (let d = 1; d * d <= n; d++) if (n % d === 0) { lo.push(d); if (d * d !== n) hi.unshift(n / d); }
    const all = [...lo, ...hi];
    if (all.length > 60) return null;
    return mcCard("Factors", all.join(", "), `${all.length} factors of ${n.toLocaleString("en-US")}`, all.join(", "));
  }
  if ((m = new RegExp(`^(?:the )?(gcd|gcf|hcf|greatest common (?:factor|divisor)|highest common factor|lcm|least common multiple|lowest common multiple)(?: of)? ${MC_LIST}$`).exec(s))) {
    const xs = mcInts(m[2]);
    if (xs.length < 2 || xs.some((x) => x < 1)) return null;
    const lcm = /^l/.test(m[1]);
    const v = xs.reduce((a, b) => (lcm ? (a / mcGcd(a, b)) * b : mcGcd(a, b)));
    if (!Number.isSafeInteger(v)) return null;
    return mcCard(lcm ? "Least common multiple" : "Greatest common factor", v.toLocaleString("en-US"), `${lcm ? "LCM" : "GCF"} of ${xs.map((x) => x.toLocaleString("en-US")).join(", ")}: ${xs.map((x) => `${x.toLocaleString("en-US")} = ${mcFactor(x).length ? mcPow(mcFactor(x)) : "1"}`).join(" · ")}`, v);
  }
  if ((m = /^(\d{1,4}) (?:choose|c) (\d{1,4})$/.exec(s)) || (m = /^(\d{1,4})c(\d{1,4})$/.exec(s)) || (m = /^(?:combinations|ways to choose) (\d{1,4}) (?:from|of) (\d{1,4})$/.exec(s))) {
    let n = +m[1], k = +m[2];
    if (/^(?:combinations|ways)/.test(s)) [n, k] = [k, n];
    if (k > n) return null;
    let v = 1n; for (let i = 1n; i <= BigInt(Math.min(k, n - k)); i++) v = (v * (BigInt(n) - i + 1n)) / i;
    const t = v.toLocaleString("en-US");
    if (t.length > 40) return null;
    return mcCard("Combinations", t, `${n} choose ${k} = ${n}! ÷ (${k}! × ${n - k}!)`, v.toString());
  }
  if ((m = /^is (-?\d{1,15}) (?:an? )?(even|odd)(?: number)?$/.exec(s))) {
    const n = +m[1], ev = n % 2 === 0, yes = (m[2] === "even") === ev;
    return mcCard("Even or odd", `${yes ? "Yes" : "No"}, ${n.toLocaleString("en-US")} is ${ev ? "even" : "odd"}`, ev ? `${n.toLocaleString("en-US")} ÷ 2 = ${(n / 2).toLocaleString("en-US")}` : `${n.toLocaleString("en-US")} ÷ 2 leaves 1`, yes ? "yes" : "no");
  }
  return null;
};

// ----- Statistics: "average of 4 8 15", "median of 3, 9, 4", "standard deviation of 2 4 4 4 5 5 7 9" -----
const MC_STAT = { average: "mean", avg: "mean", mean: "mean", "arithmetic mean": "mean", median: "median", mode: "mode", sum: "sum", total: "sum", range: "range", "standard deviation": "sd", "std dev": "sd", stdev: "sd", "std deviation": "sd", variance: "var", min: "min", minimum: "min", max: "max", maximum: "max" };
const MC_STW = Object.keys(MC_STAT).sort((a, b) => b.length - a.length).join("|");
const mcStats = (s) => {
  const m = new RegExp(`^(?:what is |find |calculate )?(?:the )?(${MC_STW})(?: of)?(?: the numbers)?:? (${MC_NUM}(?:(?:,? and |, ?| ;? ?)${MC_NUM})+)$`).exec(s);
  if (!m) return null;
  const xs = m[2].split(/,? and |, | ;? ?|,(?=-?\d)(?!\d{3}\b)/).filter(Boolean).map(mcN);
  if (xs.length < 2 || xs.length > 200 || xs.some((x) => !Number.isFinite(x))) return null;
  const what = MC_STAT[m[1]], n = xs.length, sum = xs.reduce((a, b) => a + b, 0), mean = sum / n;
  const so = [...xs].sort((a, b) => a - b), med = n % 2 ? so[(n - 1) / 2] : (so[n / 2 - 1] + so[n / 2]) / 2;
  const cnt = new Map(); xs.forEach((x) => cnt.set(x, (cnt.get(x) || 0) + 1));
  const top = Math.max(...cnt.values()), modes = top > 1 ? [...cnt].filter(([, c]) => c === top).map(([x]) => x) : [];
  const ss = xs.reduce((a, x) => a + (x - mean) ** 2, 0), sdS = Math.sqrt(ss / (n - 1)), sdP = Math.sqrt(ss / n);
  const f = (x) => fmtNum(x, 8);
  const val = { mean: f(mean), median: f(med), mode: modes.length ? modes.map(f).join(", ") : "No mode", sum: f(sum), range: f(so[n - 1] - so[0]), sd: f(sdS), var: f(ss / (n - 1)), min: f(so[0]), max: f(so[n - 1]) }[what];
  const label = { mean: "Average (mean)", median: "Median", mode: "Mode", sum: "Sum", range: "Range", sd: "Standard deviation (sample)", var: "Variance (sample)", min: "Minimum", max: "Maximum" }[what];
  const facts = [`${n} numbers`, `mean ${f(mean)}`, `median ${f(med)}`, `sum ${f(sum)}`, `min ${f(so[0])}`, `max ${f(so[n - 1])}`, what === "sd" || what === "var" ? `population SD ${f(sdP)}` : ""].filter((x) => x && !new RegExp(`^${what === "mean" ? "mean" : what} `).test(x));
  return mcCard(label, val, facts.join(" · "), val.replace(/,(?=\d{3})/g, ""));
};

// ----- Math constants (computed, not looked up): "value of pi", "golden ratio", "euler's number" -----
const MC_MATHC = { pi: ["Pi (π)", Math.PI], "π": ["Pi (π)", Math.PI], e: ["Euler's number (e)", Math.E], "euler's number": ["Euler's number (e)", Math.E], "eulers number": ["Euler's number (e)", Math.E], "golden ratio": ["Golden ratio (φ)", (1 + Math.sqrt(5)) / 2], phi: ["Golden ratio (φ)", (1 + Math.sqrt(5)) / 2], "square root of 2": ["Square root of 2", Math.SQRT2], "pythagoras constant": ["Square root of 2", Math.SQRT2] };
const mcMathConst = (s) => {
  const m = /^(?:what is |whats |what's )?(?:the )?(?:value of (?:the )?|number )?(pi|π|e|euler'?s number|golden ratio|phi|square root of 2|pythagoras constant)(?: value| number)?$/.exec(s);
  if (!m) return null;
  const bare = m[0] === m[1];
  if (bare && !/^(?:golden ratio|euler'?s number)$/.test(m[1])) return null; // "pi", "e", "phi" alone are topics too
  const [label, v] = MC_MATHC[m[1]];
  return mcCard(label, v.toFixed(15).replace(/0+$/, ""), label.startsWith("Golden") ? "(1 + √5) ÷ 2" : label.startsWith("Euler") ? "Base of the natural logarithm" : label.startsWith("Pi") ? "Circumference ÷ diameter of any circle" : "√2", v.toFixed(15));
};

// ----- Geometry: "area of a circle radius 5", "volume of a sphere radius 3 cm", "area of a rectangle 3 by 4" -----
const MC_LEN = { mm: "mm", millimeters: "mm", millimetres: "mm", cm: "cm", centimeters: "cm", centimetres: "cm", m: "m", meters: "m", metres: "m", meter: "m", metre: "m", km: "km", in: "in", inch: "in", inches: "in", ft: "ft", feet: "ft", foot: "ft", yd: "yd", yards: "yd", mi: "mi", miles: "mi" };
const MC_LU = `(?: ?(${Object.keys(MC_LEN).sort((a, b) => b.length - a.length).join("|")})\\b)?`;
const mcGeo = (s) => {
  const m = /^(?:what is |find |calculate )?(?:the )?(area|circumference|perimeter|volume|surface area) of (?:a |an |the )?(circle|square|rectangle|triangle|sphere|cube|cylinder|cone)(?: with| of| whose)? (.+)$/.exec(s);
  let hy;
  if (!m) {
    if ((hy = new RegExp(`^hypotenuse(?: of(?: a triangle)?)?(?: with)?(?: sides| legs)? ${MC_NUM}${MC_LU}(?:,? and |, | by | x | )${MC_NUM}${MC_LU}$`).exec(s))) {
      const a = mcN(hy[1]), b = mcN(hy[3]), u = MC_LEN[hy[2] || hy[4]] || "";
      if (!(a > 0 && b > 0)) return null;
      const v = Math.hypot(a, b);
      return mcCard("Hypotenuse", `${fmtNum(v, 8)}${u ? ` ${u}` : ""}`, `√(${fmtNum(a)}² + ${fmtNum(b)}²) = ${fmtNum(v, 12)}`, plain(v));
    }
    return null;
  }
  const [, q, sh, rest] = m;
  // dimensions: "radius 5", "r = 5", "side 4 cm", "3 by 4", "base 3 height 4", "sides 3 4 5"
  const dims = {}, nums = [];
  let unit = "";
  const re = new RegExp(`(?:(radius|r|diameter|d|side|sides|s|length|l|width|w|base|b|height|h)\\s*(?:of|=|is|:)?\\s*)?${MC_NUM}${MC_LU}`, "g");
  let t = rest.replace(/\b(?:and|by|x|×)\b/g, " ").replace(/,/g, " ").replace(/\s+/g, " ").trim(), k, used = 0;
  while ((k = re.exec(t))) {
    used += k[0].length;
    const name = { r: "radius", d: "diameter", s: "side", sides: "side", l: "length", w: "width", b: "base", h: "height" }[k[1]] || k[1];
    const v = mcN(k[2]);
    if (!(v > 0)) return null;
    if (k[3]) { if (unit && MC_LEN[k[3]] !== unit) return null; unit = MC_LEN[k[3]]; }
    if (name && !(name in dims)) dims[name] = v; else if (name === "side" || !name) nums.push(v); else return null;
    if (name === "side" && dims.side !== v) nums.push(v);
  }
  if (t.replace(re, "").replace(/\s+/g, "").length) return null;
  const u = unit ? ` ${unit}` : "", u2 = unit ? ` ${unit}²` : "", u3 = unit ? ` ${unit}³` : "";
  const pick = (...names) => { for (const nm of names) if (nm in dims) return dims[nm]; return nums.length ? nums.shift() : undefined; };
  const out = (label, v, how, uu) => mcCard(label, `${fmtNum(v, 8)}${uu}`, `${how} = ${fmtNum(v, 12)}${uu}`, plain(v));
  const F = (x) => fmtNum(x, 12);
  if (sh === "circle" || sh === "sphere" || sh === "cylinder" || sh === "cone") {
    let r = dims.radius;
    if (r == null && dims.diameter != null) r = dims.diameter / 2;
    if (r == null) r = nums.shift();
    if (r == null) return null;
    if (sh === "circle") {
      if (q === "area") return out("Area of a circle", Math.PI * r * r, `π × ${F(r)}²`, u2);
      if (q === "circumference" || q === "perimeter") return out("Circumference of a circle", 2 * Math.PI * r, `2 × π × ${F(r)}`, u);
      return null;
    }
    if (sh === "sphere") {
      if (q === "volume") return out("Volume of a sphere", (4 / 3) * Math.PI * r ** 3, `4/3 × π × ${F(r)}³`, u3);
      if (q === "surface area" || q === "area") return out("Surface area of a sphere", 4 * Math.PI * r * r, `4 × π × ${F(r)}²`, u2);
      return null;
    }
    const h = dims.height != null ? dims.height : nums.shift();
    if (h == null) return null;
    if (sh === "cylinder") {
      if (q === "volume") return out("Volume of a cylinder", Math.PI * r * r * h, `π × ${F(r)}² × ${F(h)}`, u3);
      if (q === "surface area") return out("Surface area of a cylinder", 2 * Math.PI * r * (r + h), `2 × π × ${F(r)} × (${F(r)} + ${F(h)})`, u2);
      return null;
    }
    if (q === "volume") return out("Volume of a cone", (Math.PI * r * r * h) / 3, `π × ${F(r)}² × ${F(h)} ÷ 3`, u3);
    if (q === "surface area") { const l = Math.hypot(r, h); return out("Surface area of a cone", Math.PI * r * (r + l), `π × ${F(r)} × (${F(r)} + √(${F(r)}² + ${F(h)}²))`, u2); }
    return null;
  }
  if (sh === "square" || sh === "cube") {
    const a = pick("side", "length");
    if (a == null || nums.length) return null;
    if (sh === "square" && q === "area") return out("Area of a square", a * a, `${F(a)}²`, u2);
    if (sh === "square" && q === "perimeter") return out("Perimeter of a square", 4 * a, `4 × ${F(a)}`, u);
    if (sh === "cube" && q === "volume") return out("Volume of a cube", a ** 3, `${F(a)}³`, u3);
    if (sh === "cube" && q === "surface area") return out("Surface area of a cube", 6 * a * a, `6 × ${F(a)}²`, u2);
    return null;
  }
  if (sh === "rectangle") {
    const a = pick("length", "base"), b = pick("width", "height");
    if (a == null || b == null || nums.length) return null;
    if (q === "area") return out("Area of a rectangle", a * b, `${F(a)} × ${F(b)}`, u2);
    if (q === "perimeter") return out("Perimeter of a rectangle", 2 * (a + b), `2 × (${F(a)} + ${F(b)})`, u);
    return null;
  }
  if (sh === "triangle") {
    if (dims.base != null && dims.height != null && q === "area") return out("Area of a triangle", (dims.base * dims.height) / 2, `${F(dims.base)} × ${F(dims.height)} ÷ 2`, u2);
    const sd = [dims.side, ...nums].filter((x) => x != null);
    if (sd.length !== 3 || dims.base != null || dims.height != null) return null;
    const [a, b, c] = sd, p = (a + b + c) / 2, ar = p * (p - a) * (p - b) * (p - c);
    if (!(ar > 0)) return null;
    if (q === "perimeter") return out("Perimeter of a triangle", a + b + c, `${F(a)} + ${F(b)} + ${F(c)}`, u);
    if (q === "area") return out("Area of a triangle", Math.sqrt(ar), `Heron: √(${F(p)} × ${F(p - a)} × ${F(p - b)} × ${F(p - c)})`, u2);
  }
  return null;
};

// ----- Loans: "mortgage 300000 at 6.5% 30 years", "car loan 25k at 7% for 60 months", compound interest -----
const MC_MONEY = "\\$?(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)( ?(?:k|thousand|m|million))?";
const MC_TERM = "(\\d{1,3}(?:\\.\\d+)?) ?(years?|yrs?|y|months?|mos?)";
const mcAmt = (n, k) => mcN(n) * (!k ? 1 : /^ ?(?:k|thousand)$/.test(k) ? 1e3 : 1e6);
const mcMoney = (x, cur) => `${cur}${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const mcLoan = (s) => {
  let m;
  const LOAN = "(mortgage|home loan|house loan|loan|car loan|auto loan|student loan|personal loan)";
  const RATE = "(?:at |@ ?)?(\\d{1,2}(?:\\.\\d+)?) ?%(?: (?:interest|apr|rate|interest rate))?";
  const TERM = `(?:for |over )?${MC_TERM}`;
  if ((m = new RegExp(`^(?:monthly )?${LOAN}(?: (?:payment|payments|monthly payment|calculator))?(?: (?:on|for|of))? ${MC_MONEY},? ${RATE},? ${TERM}$`).exec(s)) || (m = new RegExp(`^()${MC_MONEY} ${LOAN} ${RATE},? ${TERM}$`).exec(s))) {
    let what, amt, k, rate, n, unit;
    if (m[1] !== "") [, what, amt, k, rate, n, unit] = m; else [, , amt, k, what, rate, n, unit] = m;
    const P = mcAmt(amt, k), r = +rate / 1200, months = Math.round(/^m/.test(unit) ? +n : +n * 12);
    if (!(P > 0) || months < 1 || months > 600 || +rate > 50) return null;
    const pay = r ? (P * r) / (1 - (1 + r) ** -months) : P / months, total = pay * months;
    const cur = /\$/.test(s) ? "$" : "";
    const name = { mortgage: "Mortgage", "home loan": "Mortgage", "house loan": "Mortgage" }[what] || `${what.charAt(0).toUpperCase()}${what.slice(1)}`;
    return mcCard(`${name} payment`, `${mcMoney(pay, cur)} a month`, `${months} payments · ${+rate}% a year · total paid ${mcMoney(total, cur)} · interest ${mcMoney(total - P, cur)}`, pay.toFixed(2));
  }
  const FREQ = { annually: 1, yearly: 1, annual: 1, semiannually: 2, quarterly: 4, monthly: 12, weekly: 52, daily: 365, continuously: 0 };
  if ((m = new RegExp(`^compound interest(?: on| for| of)? ${MC_MONEY},? ${RATE},? ${TERM}(?: compounded (annually|yearly|annual|semiannually|quarterly|monthly|weekly|daily|continuously))?$`).exec(s)) || (m = new RegExp(`^${MC_MONEY} ${RATE},? ${TERM} compounded (annually|yearly|annual|semiannually|quarterly|monthly|weekly|daily|continuously)$`).exec(s))) {
    const [, amt, k, rate, n, unit, fq] = m;
    const P = mcAmt(amt, k), y = /^m/.test(unit) ? +n / 12 : +n, f = fq ? FREQ[fq] : 12, r = +rate / 100;
    if (!(P > 0) || y <= 0 || y > 100) return null;
    const A = f ? P * (1 + r / f) ** (f * y) : P * Math.exp(r * y), cur = /\$/.test(s) ? "$" : "";
    return mcCard("Compound interest", mcMoney(A, cur), `${mcMoney(P, cur)} at ${+rate}% for ${+n} ${unit} compounded ${fq || "monthly"} · interest ${mcMoney(A - P, cur)}`, A.toFixed(2));
  }
  return null;
};

// ----- BMI, running pace, due date -----
const mcBmiCat = (b) => (b < 18.5 ? "Underweight (under 18.5)" : b < 25 ? "Healthy weight (18.5 to 24.9)" : b < 30 ? "Overweight (25 to 29.9)" : "Obesity (30 or more)");
const mcBmi = (s) => {
  const m = /^(?:(?:what is )?my )?(?:bmi|body mass index)(?: for| of| calculator| with)? (.+)$/.exec(s) || /^(.+?) bmi$/.exec(s);
  if (!m) return null;
  let t = ` ${m[1].replace(/,|\band\b/g, " ").replace(/\s+/g, " ").trim()} `, kg, cm, x;
  if ((x = / (\d{2,3}(?:\.\d+)?) ?(?:kg|kgs|kilos?|kilograms?) /.exec(t))) { kg = +x[1]; t = t.replace(x[0], " "); }
  else if ((x = / (\d{2,3}(?:\.\d+)?) ?(?:lb|lbs|pounds?) /.exec(t))) { kg = +x[1] * 0.45359237; t = t.replace(x[0], " "); }
  else if ((x = / (\d{1,2}) ?(?:st|stone) ?(?:(\d{1,2}) ?(?:lb|lbs|pounds?))? /.exec(t))) { kg = (+x[1] * 14 + +(x[2] || 0)) * 0.45359237; t = t.replace(x[0], " "); }
  if ((x = / (\d{2,3}(?:\.\d+)?) ?(?:cm|centimeters?|centimetres?) /.exec(t))) { cm = +x[1]; t = t.replace(x[0], " "); }
  else if ((x = / ([12](?:\.\d{1,2})) ?(?:m|meters?|metres?) /.exec(t))) { cm = +x[1] * 100; t = t.replace(x[0], " "); }
  else if ((x = / ([4-7]) ?(?:'|ft|feet|foot) ?(?:(\d{1,2}(?:\.\d)?) ?(?:"|''|in|inch|inches)?)? /.exec(t))) { cm = (+x[1] * 12 + +(x[2] || 0)) * 2.54; t = t.replace(x[0], " "); }
  if (!kg || !cm || t.trim() || kg < 20 || kg > 350 || cm < 100 || cm > 250) return null;
  const b = kg / (cm / 100) ** 2;
  return mcCard("BMI", fmtNum(Math.round(b * 10) / 10), `${mcBmiCat(b)} · ${fmtNum(Math.round(kg * 10) / 10)} kg, ${fmtNum(Math.round(cm))} cm · weight ÷ height²`, (Math.round(b * 10) / 10).toFixed(1));
};
const MC_RACE = { marathon: 42.195, "half marathon": 21.0975, "half-marathon": 21.0975 };
const mcClock = (t) => { // "1:45:00", "25:00"
  const p = t.split(":").map(Number);
  if (p.some((x) => !Number.isFinite(x)) || p.slice(1).some((x) => x >= 60)) return null;
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : null;
};
const mcMS = (sec) => { sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60, p = (v) => String(v).padStart(2, "0"); return h ? `${h}:${p(m)}:${p(x)}` : `${m}:${p(x)}`; };
const mcPace = (s) => {
  const m = /^(?:running )?pace(?: for| of)?(?: an?)? (.+?) (?:in|at) (.+)$/.exec(s) || /^(.+?) in (.+?) pace$/.exec(s) || /^pace (\S+(?: marathon)?) (\d.+)$/.exec(s);
  if (!m) return null;
  let km, x;
  const d = m[1].replace(/^(?:a|an|the) /, "");
  if (MC_RACE[d]) km = MC_RACE[d];
  else if ((x = /^(\d{1,3}(?:\.\d+)?) ?(k|km|kms|kilometers?|kilometres?|mi|miles?|m|meters?|metres?)$/.exec(d))) km = +x[1] * (/^k/.test(x[2]) ? 1 : /^mi/.test(x[2]) ? 1.609344 : 0.001);
  if (!km || km > 500) return null;
  const sec = /^\d{1,2}:\d{2}(?::\d{2})?$/.test(m[2]) ? mcClock(m[2]) : tmDur(m[2].replace(/\bhrs?\b/g, "hours"));
  if (!sec || sec < 60) return null;
  const perKm = sec / km, perMi = perKm * 1.609344;
  return mcCard("Running pace", `${mcMS(perKm)} per km`, `${mcMS(perMi)} per mile · ${fmtNum(km / (sec / 3600), 3)} km/h · ${fmtNum(km, 6)} km in ${mcMS(sec)}`, `${mcMS(perKm)}/km`);
};
const mcDue = (s, nowMs) => {
  const m = /^(?:pregnancy )?due date(?: calculator)?(?: (?:if|from|for|with|by))?(?: (?:my |the )?(?:last (?:menstrual )?period|lmp)(?: (?:was|on|of|started|date))?)? (.+)$/.exec(s);
  if (!m) return null;
  const now = new Date(nowMs), p = parseDay(m[1].replace(/^(?:on|the|was) /, ""), now);
  if (!p || p.name || isNaN(p.d)) return null;
  const lmp = new Date(p.d.getFullYear(), p.d.getMonth(), p.d.getDate()), due = new Date(lmp.getFullYear(), lmp.getMonth(), lmp.getDate() + 280);
  const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - lmp) / 864e5);
  if (days < -60 || days > 300) return null;
  const along = days >= 0 && days <= 294 ? ` · today ${Math.floor(days / 7)} weeks ${days % 7} days` : "";
  return mcCard("Due date", longDate(due), `40 weeks after the last period began (${longDate(lmp)})${along}`, isoDay(due));
};

// The local calculator words (answer() asks this before the plain sum)
const moreCalc = (q, nowMs = Date.now()) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!]+$|\.$/, "").replace(/\s+/g, " ");
  if (!s || s.length > 160) return null;
  return mcBases(s) || mcRoman(s) || mcTheory(s) || mcStats(s) || mcMathConst(s) || mcGeo(s) || mcLoan(s) || mcBmi(s) || mcPace(s) || mcDue(s, nowMs);
};

// ----- Physical constants: the words people type -> NIST's own name of the quantity (the value is NIST's, live) -----
// server/05-cst.js reads NIST's CODATA listing (physics.nist.gov/cuu/Constants/Table/allascii.txt) and sends back
// { n, v, u, x } for that name: n NIST's name, v its value as NIST writes it ("6.626 070 15 e-34"), u the unit
// ("J Hz^-1"), x true when exact. Nothing else goes out (only the words are matched here).
const MC_CST = [
  ["speed of light in vacuum", "speed of light|speed of light in (?:a )?vacuum|light speed|c in m/s|speed of light constant"],
  ["Planck constant", "planck(?:'?s)? constant|planck constant h"],
  ["reduced Planck constant", "reduced planck(?:'?s)? constant|h ?bar|dirac constant"],
  ["Newtonian constant of gravitation", "gravitational constant|universal gravitational constant|newton(?:'?s)? (?:gravitational )?constant|big g|newtonian constant of gravitation"],
  ["Avogadro constant", "avogadro(?:'?s)? (?:number|constant)"],
  ["Boltzmann constant", "boltzmann(?:'?s)? constant"],
  ["elementary charge", "elementary charge|charge of (?:an |a |the )?(?:electron|proton)|(?:electron|proton) charge"],
  ["electron mass", "(?:electron mass|mass of (?:an |a |the )?electron)"],
  ["proton mass", "(?:proton mass|mass of (?:a |the )?proton)"],
  ["neutron mass", "(?:neutron mass|mass of (?:a |the )?neutron)"],
  ["molar gas constant", "(?:molar |ideal |universal )?gas constant|r constant"],
  ["fine-structure constant", "fine[ -]structure constant"],
  ["Rydberg constant", "rydberg(?:'?s)? constant"],
  ["Stefan-Boltzmann constant", "stefan[ -]boltzmann constant"],
  ["Faraday constant", "faraday(?:'?s)? constant"],
  ["standard acceleration of gravity", "standard gravity|acceleration (?:due to|of) gravity|gravitational acceleration|standard acceleration of gravity"],
  ["vacuum electric permittivity", "(?:vacuum |electric )?permittivity of (?:free space|(?:a )?vacuum)|vacuum (?:electric )?permittivity|epsilon (?:naught|nought|zero|0)"],
  ["vacuum mag. permeability", "(?:vacuum |magnetic )?permeability of (?:free space|(?:a )?vacuum)|vacuum (?:magnetic )?permeability|mu (?:naught|nought|zero|0)"],
  ["Bohr radius", "bohr radius"],
  ["atomic mass constant", "atomic mass (?:unit|constant)|dalton in kg|unified atomic mass unit"],
];
const MC_CST_RE = MC_CST.map(([n, w]) => [n, new RegExp(`^(?:what(?:'s| is) |whats )?(?:the )?(?:value of (?:the )?)?(?:${w})(?: value| in si units)?$`)]);
const cstQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/\s+/g, " ");
  if (!s || s.length > 80) return null;
  for (const [n, re] of MC_CST_RE) if (re.test(s)) return { n };
  return null;
};
// "6.626 070 15 e-34" -> "6.62607015 × 10^−34"; "299 792 458" -> "299,792,458"; NIST's "..." (an exact value it cut) kept
const mcNist = (v) => {
  const m = /^(-?[\d ]+(?:\.[\d ]+)?)(\.\.\.)?(?: ?e(-?\d+))?$/.exec(String(v).trim());
  if (!m) return null;
  const mant = m[1].replace(/ /g, ""), [ip, fp] = mant.split(".");
  const head = `${Number(ip).toLocaleString("en-US")}${fp ? `.${fp}` : ""}${m[2] ? "…" : ""}`;
  return m[3] ? `${head} × 10^${m[3].replace("-", MINUS)}` : head;
};
// "m^3 kg^-1 s^-2" -> "m³/(kg·s²)", "J Hz^-1" -> "J/Hz", "mol^-1" -> "1/mol"
const mcUnit = (u) => {
  const up = [], dn = [];
  for (const t of String(u || "").trim().split(/\s+/).filter(Boolean)) {
    const m = /^([A-Za-z]+)(?:\^(-?\d+))?$/.exec(t);
    if (!m) return String(u).trim();
    const k = +(m[2] || 1), b = m[1] === "s" || m[1] === "m" || m[1] === "kg" ? m[1] : m[1];
    (k < 0 ? dn : up).push(`${b}${Math.abs(k) > 1 ? MC_SUP(Math.abs(k)) : ""}`);
  }
  if (!dn.length) return up.join("·");
  return `${up.length ? up.join("·") : "1"}/${dn.length > 1 ? `(${dn.join("·")})` : dn[0]}`;
};
// cq: cstQuery; c: the server's { n, v, u, x } (null = NIST didn't answer: no box)
const cstAnswer = (cq, c) => {
  if (!cq || !c || c.n !== cq.n || typeof c.v !== "string") return null;
  const v = mcNist(c.v);
  if (!v) return null;
  const u = mcUnit(c.u), name = `${c.n.charAt(0).toUpperCase()}${c.n.slice(1)}`.replace("mag.", "magnetic");
  return { kind: "const", label: name, src: "NIST CODATA", value: `${v}${u ? ` ${u}` : ""}`, detail: c.x ? "Exact (defined value of the SI)" : `Uncertainty ± ${mcNist(c.e) || c.e}${u ? ` ${u}` : ""}`, copy: c.v.replace(/ /g, "").replace("...", "") };
};
// ----- answers/12d-dev.js: developer tools (task 337): random values, hashes, encodings, lorem ipsum, unix time, chmod and
// cron, subnets, CSS sizes and screens, colors, resistor bands -----
// Alex 2026-12-29 ("first seven groups"): pure math, conversion and on-page tools are computed locally (nothing is asked
// of any server, nothing of the search leaves the page); the existing answer card look (label, value, detail, tap to
// copy). The code tables here are encodings (Morse, the NATO spelling alphabet, resistor color digits, screen names),
// not facts that change. A CSS color name is resolved by the browser itself (canvas), never a list in the code.
// Exact wording only: a topic ("md5 vs sha256", "binary options", "ascii art", "lorem ipsum", "chmod", "nato") gets nothing.
const dvCard = (label, value, detail, copy, extra) => ({ kind: "pattern", label, value: String(value), detail, copy: copy != null ? String(copy) : String(value), ...(extra || {}) });
const dvRest = (raw, re) => { const m = re.exec(raw); return m ? m : null; };
const dvUnq = (t) => { const m = /^(["'“‘])([\s\S]*)(["'”’])$/.exec(t); return m ? m[2] : t; };
const dvFmt = (n, d = 4) => Number(n.toFixed(d)).toLocaleString("en-US", { maximumFractionDigits: d });

// ----- Random: password, string, color, date (crypto random; a new search = a new one, like the UUID) -----
const dvRnd = (n) => { const x = new Uint32Array(1), lim = 4294967296 - (4294967296 % n); do globalThis.crypto.getRandomValues(x); while (x[0] >= lim); return x[0] % n; };
const DV_LOW = "abcdefghijklmnopqrstuvwxyz", DV_UP = DV_LOW.toUpperCase(), DV_DIG = "0123456789", DV_SYM = "!@#$%^&*-_=+?";
const dvPick = (set, n) => Array.from({ length: n }, () => set[dvRnd(set.length)]).join("");
const dvPassword = (n) => { // at least one of each kind, then shuffled
  for (;;) { const p = dvPick(DV_LOW + DV_UP + DV_DIG + DV_SYM, n); if (n < 4 || [DV_LOW, DV_UP, DV_DIG, DV_SYM].every((k) => [...p].some((c) => k.includes(c)))) return p; }
};
const dvRandom = (s) => {
  if (!globalThis.crypto || !globalThis.crypto.getRandomValues) return null;
  let m;
  if ((m = /^(?:(?:generate|create|make) (?:a |an )?(?:random |strong |secure )?password|random (?:strong |secure )?password(?: generator)?|(?:strong|secure) password generator)(?: (?:of |with )?(\d{1,3})(?: (?:characters?|chars?|letters?|long))?)?$/.exec(s)) || (m = /^(?:random |strong |secure )?(\d{1,3})[ -](?:characters?|chars?|letters?|digit) (?:random |strong |secure )?password$/.exec(s))) {
    const n = m[1] ? +m[1] : 16;
    if (n < 4 || n > 128) return null;
    const p = dvPassword(n);
    return dvCard("Random password", p, `${n} characters: letters, digits and symbols · search again for a new one`, p);
  }
  if ((m = /^(?:generate (?:a )?)?random (?:alphanumeric )?string(?: (?:of )?(\d{1,3})(?: (?:characters?|chars?|long))?)?$/.exec(s))) {
    const n = m[1] ? +m[1] : 16;
    if (n < 1 || n > 256) return null;
    const p = dvPick(DV_LOW + DV_UP + DV_DIG, n);
    return dvCard("Random string", p, `${n} letters and digits · search again for a new one`, p);
  }
  if (/^(?:generate (?:a )?)?random (?:colou?r|hex colou?r|colou?r code)(?: generator)?$/.test(s)) {
    const h = `#${dvPick("0123456789abcdef", 6)}`, c = hexColor(h);
    return { kind: "pattern", label: "Random color", value: c.hex, detail: `${c.rgb} · ${c.hsl}`, copy: c.hex, swatch: c.hex };
  }
  if ((m = /^(?:generate (?:a )?)?random date(?: generator)?(?: (?:between|from) (\d{4}) (?:and|to|-) (\d{4}))?$/.exec(s))) {
    let a = m[1] ? +m[1] : 1970, b = m[2] ? +m[2] : new Date().getFullYear();
    if (a > b) [a, b] = [b, a];
    if (a < 1 || b > 9999) return null;
    const t0 = Date.UTC(a, 0, 1), days = Math.round((Date.UTC(b, 11, 31) - t0) / 864e5) + 1;
    const d = new Date(t0 + dvRnd(days) * 864e5);
    const v = d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
    return dvCard("Random date", v, `Between ${a} and ${b} · search again for a new one`, d.toISOString().slice(0, 10));
  }
  return null;
};

// ----- Hashes: "md5 hello", "sha256 text", "sha1 of abc" (computed here: MD5, SHA-1, SHA-256, SHA-512 on UTF-8) -----
const dvUtf8 = (t) => new TextEncoder().encode(t);
const dvHex = (a) => [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
const dvPad = (b, big) => { // Merkle–Damgård padding; big = big-endian length (SHA), else little-endian (MD5)
  const bl = big === 128 ? 128 : 64, ll = big === 128 ? 16 : 8, n = Math.ceil((b.length + 1 + ll) / bl) * bl, o = new Uint8Array(n);
  o.set(b); o[b.length] = 0x80;
  const bits = BigInt(b.length) * 8n;
  for (let i = 0; i < 8; i++) { const v = Number((bits >> BigInt(8 * i)) & 255n); if (big) o[n - 1 - i] = v; else o[n - 8 + i] = v; }
  return o;
};
const dvMd5 = (b) => {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0);
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const p = dvPad(b, false), h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let o = 0; o < p.length; o += 64) {
    const w = Array.from({ length: 16 }, (_, i) => p[o + 4 * i] | (p[o + 4 * i + 1] << 8) | (p[o + 4 * i + 2] << 16) | (p[o + 4 * i + 3] << 24));
    let [a, bb, c, d] = h;
    for (let i = 0; i < 64; i++) {
      const r = i >> 4;
      let f, g;
      if (r === 0) { f = (bb & c) | (~bb & d); g = i; } else if (r === 1) { f = (d & bb) | (~d & c); g = (5 * i + 1) % 16; } else if (r === 2) { f = bb ^ c ^ d; g = (3 * i + 5) % 16; } else { f = c ^ (bb | ~d); g = (7 * i) % 16; }
      const t = d; d = c; c = bb;
      const x = (a + f + K[i] + w[g]) | 0, sh = S[r * 4 + (i % 4)];
      bb = (bb + ((x << sh) | (x >>> (32 - sh)))) | 0; a = t;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + bb) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
  }
  return h.map((v) => dvHex([v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255])).join("");
};
const dvBE = (v) => (v >>> 0).toString(16).padStart(8, "0");
const dvRotr = (x, n) => (x >>> n) | (x << (32 - n));
const dvSha1 = (b) => {
  const p = dvPad(b, true), h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  for (let o = 0; o < p.length; o += 64) {
    const w = new Array(80);
    for (let i = 0; i < 16; i++) w[i] = (p[o + 4 * i] << 24) | (p[o + 4 * i + 1] << 16) | (p[o + 4 * i + 2] << 8) | p[o + 4 * i + 3];
    for (let i = 16; i < 80; i++) { const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]; w[i] = (x << 1) | (x >>> 31); }
    let [a, bb, c, d, e] = h;
    for (let i = 0; i < 80; i++) {
      const f = i < 20 ? (bb & c) | (~bb & d) : i < 40 ? bb ^ c ^ d : i < 60 ? (bb & c) | (bb & d) | (c & d) : bb ^ c ^ d;
      const k = i < 20 ? 0x5a827999 : i < 40 ? 0x6ed9eba1 : i < 60 ? 0x8f1bbcdc : 0xca62c1d6;
      const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
      e = d; d = c; c = (bb << 30) | (bb >>> 2); bb = a; a = t;
    }
    [a, bb, c, d, e].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
  }
  return h.map(dvBE).join("");
};
const dvPrimes = (n) => { const o = []; for (let x = 2; o.length < n; x++) if (o.every((q) => x % q)) o.push(x); return o; };
const dvSha256 = (b) => {
  const P = dvPrimes(64), frac = (x) => Math.floor((x - Math.floor(x)) * 4294967296) >>> 0;
  const K = P.map((q) => frac(Math.cbrt(q))), h = P.slice(0, 8).map((q) => frac(Math.sqrt(q)) | 0);
  const p = dvPad(b, true);
  for (let o = 0; o < p.length; o += 64) {
    const w = new Array(64);
    for (let i = 0; i < 16; i++) w[i] = (p[o + 4 * i] << 24) | (p[o + 4 * i + 1] << 16) | (p[o + 4 * i + 2] << 8) | p[o + 4 * i + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = dvRotr(w[i - 15], 7) ^ dvRotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = dvRotr(w[i - 2], 17) ^ dvRotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, bb, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (dvRotr(e, 6) ^ dvRotr(e, 11) ^ dvRotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((dvRotr(a, 2) ^ dvRotr(a, 13) ^ dvRotr(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    [a, bb, c, d, e, f, g, hh].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
  }
  return h.map(dvBE).join("");
};
const dvSha512 = (b) => { // BigInt words; the constants are the first 64 bits of the fractional parts of prime roots
  const M = (1n << 64n) - 1n, P = dvPrimes(80);
  const isqrt = (n) => { let x = BigInt(Math.floor(Math.sqrt(Number(n)))); for (;;) { const y = (x + n / x) >> 1n; if (y >= x) { while (x * x > n) x--; while ((x + 1n) * (x + 1n) <= n) x++; return x; } x = y; } };
  const icbrt = (n) => { let x = BigInt(Math.floor(Math.cbrt(Number(n)))); while (x * x * x > n) x--; while ((x + 1n) ** 3n <= n) x++; for (let k = 0; k < 4; k++) { const y = (2n * x + n / (x * x)) / 3n; if (y === x) break; x = y; } while (x * x * x > n) x--; while ((x + 1n) ** 3n <= n) x++; return x; };
  const K = P.map((q) => icbrt(BigInt(q) << 192n) & M), h = P.slice(0, 8).map((q) => isqrt(BigInt(q) << 128n) & M);
  const r = (x, n) => ((x >> BigInt(n)) | (x << BigInt(64 - n))) & M;
  const p = dvPad(b, 128);
  for (let o = 0; o < p.length; o += 128) {
    const w = new Array(80);
    for (let i = 0; i < 16; i++) { let v = 0n; for (let j = 0; j < 8; j++) v = (v << 8n) | BigInt(p[o + 8 * i + j]); w[i] = v; }
    for (let i = 16; i < 80; i++) w[i] = (w[i - 16] + (r(w[i - 15], 1) ^ r(w[i - 15], 8) ^ (w[i - 15] >> 7n)) + w[i - 7] + (r(w[i - 2], 19) ^ r(w[i - 2], 61) ^ (w[i - 2] >> 6n))) & M;
    let [a, bb, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 80; i++) {
      const t1 = (hh + (r(e, 14) ^ r(e, 18) ^ r(e, 41)) + ((e & f) ^ (~e & M & g)) + K[i] + w[i]) & M;
      const t2 = ((r(a, 28) ^ r(a, 34) ^ r(a, 39)) + ((a & bb) ^ (a & c) ^ (bb & c))) & M;
      hh = g; g = f; f = e; e = (d + t1) & M; d = c; c = bb; bb = a; a = (t1 + t2) & M;
    }
    [a, bb, c, d, e, f, g, hh].forEach((v, i) => { h[i] = (h[i] + v) & M; });
  }
  return h.map((v) => v.toString(16).padStart(16, "0")).join("");
};
const DV_HASH = { md5: ["MD5", dvMd5], sha1: ["SHA-1", dvSha1], sha256: ["SHA-256", dvSha256], sha512: ["SHA-512", dvSha512] };
// "md5 hello" takes one word (or quoted text, or "of ..."); a word about hashing itself is a topic ("md5 decrypt", "sha256 python")
const DV_TOPIC = /^(?:vs|versus|or|hash(?:es|ing)?|checksums?|sum|collisions?|algorithm|decrypt(?:er|ion)?|decod(?:e|er|ing)|encrypt(?:ion)?|generator|online|tool|calculator|python|java|javascript|js|php|node|linux|windows|mac|macos|powershell|bash|cmd|terminal|command|file|files|example|meaning|function|salt|salted|crack(?:er)?|lookup|reverse|verify|check(?:er)?|length|size|bits|rainbow|table|security|secure|broken|speed|format|regex|string|text?s?)$/i;
const dvHash = (raw) => {
  let m = /^(md5|sha-?1|sha-?256|sha-?512)(?: hash| checksum| digest)?(?: (?:of|for))? ([\s\S]+)$/i.exec(raw), t;
  if (m) {
    const explicit = /^(?:md5|sha-?\d+)(?: hash| checksum| digest)?(?: of| for) /i.test(raw);
    t = m[2];
    if (/^["'“‘]/.test(t)) t = dvUnq(t);
    else if (explicit ? t.split(/\s+/).some((w) => DV_TOPIC.test(w) && !/^text$/i.test(w)) : /\s/.test(t) || (DV_TOPIC.test(t) && !/^text$/i.test(t))) return null;
  } else if ((m = /^(["'“‘][\s\S]+["'”’]|\S+) (?:to |in )?(md5|sha-?1|sha-?256|sha-?512)(?: hash)?$/i.exec(raw)) && !DV_TOPIC.test(m[1]) && !/^(?:md5|sha-?\d+)$/i.test(m[1])) t = dvUnq(m[1]), m = [m[0], m[2]];
  else return null;
  const [name, fn] = DV_HASH[m[1].toLowerCase().replace("-", "")];
  if (!t || t.length > 500) return null;
  const h = fn(dvUtf8(t));
  return dvCard(`${name} hash`, h, `${name} of “${t.length > 40 ? `${t.slice(0, 40)}…` : t}” (UTF-8)`, h);
};

// ----- Encodings: base64, URL, HTML entities, ROT13, Morse, binary / hex text, NATO alphabet, character codes -----
const dvB64e = (t) => { const b = dvUtf8(t); let s = ""; b.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };
const dvTxt = (bytes) => { try { const t = new TextDecoder("utf-8", { fatal: true }).decode(bytes); return /[\u0000-\u0008\u000e-\u001f\u007f]/.test(t) ? null : t; } catch { return null; } };
const dvB64d = (t) => { const c = t.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/"); if (!/^[A-Za-z0-9+/]+={0,2}$/.test(c) || c.replace(/=+$/, "").length % 4 === 1) return null; try { return dvTxt(Uint8Array.from(atob(c.padEnd(Math.ceil(c.length / 4) * 4, "=")), (x) => x.charCodeAt(0))); } catch { return null; } };
const DV_ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const dvHtmlE = (t) => t.replace(/[&<>"']/g, (c) => DV_ENT[c]).replace(/[^\x00-\x7f]/gu, (c) => `&#${c.codePointAt(0)};`);
const dvHtmlD = (t) => {
  const d = globalThis.document;
  if (d && d.createElement) { try { const x = d.createElement("textarea"); x.innerHTML = t; if (typeof x.value === "string") return x.value; } catch {} }
  const out = t.replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d{1,7});/g, (_, n) => String.fromCodePoint(+n)).replace(/&(amp|lt|gt|quot|apos);/g, (_, n) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[n]);
  return /&[a-z]+\d*;/i.test(out) ? null : out;
};
const dvRot = (t) => t.replace(/[a-z]/gi, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + 13) % 26) + b); });
// Morse (ITU-R M.1677-1)
const DV_MORSE = Object.fromEntries("A.- B-... C-.-. D-.. E. F..-. G--. H.... I.. J.--- K-.- L.-.. M-- N-. O--- P.--. Q--.- R.-. S... T- U..- V...- W.-- X-..- Y-.-- Z--.. 0----- 1.---- 2..--- 3...-- 4....- 5..... 6-.... 7--... 8---.. 9----. ..-.-.- ,--..-- ?..--.. '.----. !-.-.-- /-..-. (-.--. )-.--.- &.-... :---... ;-.-.-. =-...- +.-.-. --....- _..--.- \".-..-. $...-..- @.--.-.".split(" ").map((x) => [x[0], x.slice(1)]));
const DV_UNMORSE = Object.fromEntries(Object.entries(DV_MORSE).map(([k, v]) => [v, k]));
const dvMorseE = (t) => { const w = t.toUpperCase().trim().split(/\s+/).map((x) => [...x].map((c) => DV_MORSE[c]).join(" ")); return w.some((x) => x.split(" ").some((c) => !c)) ? null : w.join(" / "); };
const dvMorseD = (t) => { const w = t.trim().replace(/[·•]/g, ".").replace(/[−–—_]/g, "-").split(/\s*[/|]\s*|\s{3,}/).map((x) => x.split(/\s+/).map((c) => DV_UNMORSE[c]).join("")); return w.some((x) => /undefined/.test(x) || !x) ? null : w.join(" "); };
// The NATO / ICAO spelling alphabet
const DV_NATO = "Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu".split(" ");
const DV_NATO_D = "Zero One Two Three Four Five Six Seven Eight Nine".split(" ");
const dvNato = (t) => { const o = []; for (const c of t.toUpperCase()) { if (/[A-Z]/.test(c)) o.push(DV_NATO[c.charCodeAt(0) - 65]); else if (/\d/.test(c)) o.push(DV_NATO_D[+c]); else if (/\s/.test(c)) o.push("/"); else return null; } return o.join(" ").replace(/(?: \/)+ /g, " / "); };
const dvBits = (t) => [...dvUtf8(t)].map((b) => b.toString(2).padStart(8, "0")).join(" ");
const dvHexT = (t) => [...dvUtf8(t)].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ");
const dvFromBits = (t) => { const c = t.replace(/\s+/g, ""); return /^[01]+$/.test(c) && c.length % 8 === 0 ? dvTxt(Uint8Array.from(c.match(/.{8}/g), (x) => parseInt(x, 2))) : null; };
const dvFromHex = (t) => { const c = t.replace(/^0x/i, "").replace(/[\s:]+|0x/gi, ""); return /^[0-9a-f]+$/i.test(c) && c.length % 2 === 0 ? dvTxt(Uint8Array.from(c.match(/.{2}/g), (x) => parseInt(x, 16))) : null; };
const dvU = (c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`;
// one word for "X in binary" ("count in binary", "numbers in binary" ask how binary works)
const DV_HOWTO = /^(?:count(?:ing)?|numbers?|letters?|text|words?|fractions?|decimals?|negative|negatives|alphabet|code|data|love|life|think(?:ing)?|write|writing|music|art|it|this|that|me|you)$/i;
const DV_TEXT = "(?:text|ascii|english|string|plain text|letters|words)";
const dvEncode = (raw) => {
  const s = raw.toLowerCase();
  let m, t;
  // base64
  if ((m = /^base ?64 (encode|decode|encoding|decoding|encoder|decoder) ([\s\S]+)$/i.exec(raw)) || (m = /^(encode|decode) ([\s\S]+?) (?:to|in|from|with|as) base ?64$/i.exec(raw))) {
    t = dvUnq(m[2]);
    if (/^de/i.test(m[1])) { const d = dvB64d(t); return d == null ? null : dvCard("Base64 decoded", d, `Base64 “${t.length > 30 ? `${t.slice(0, 30)}…` : t}” as UTF-8 text`, d); }
    const e = dvB64e(t); return dvCard("Base64", e, `“${t.length > 40 ? `${t.slice(0, 40)}…` : t}” in Base64 (UTF-8)`, e);
  }
  if ((m = /^(["'“‘]?\S[\s\S]*?) (?:to|in) base ?64$/i.exec(raw)) && !/\s/.test(dvUnq(m[1]).trim()) && !/^\d+$/.test(m[1])) { t = dvUnq(m[1]); const e = dvB64e(t); return dvCard("Base64", e, `“${t}” in Base64 (UTF-8)`, e); }
  // URL (percent) encoding
  if ((m = /^(?:url|uri|percent)[ -]?(encode|decode|escape|unescape) ([\s\S]+)$/i.exec(raw)) || (m = /^(?:url|uri)(encode|decode) ([\s\S]+)$/i.exec(raw))) {
    t = m[2];
    if (/^(?:de|un)/i.test(m[1])) { let d; try { d = decodeURIComponent(t.replace(/\+/g, " ")); } catch { return null; } return d === t ? null : dvCard("URL decoded", d, "Percent-decoding (+ as a space)", d); }
    const e = encodeURIComponent(t); return dvCard("URL encoded", e, "Percent-encoding for a URL part (encodeURIComponent)", e);
  }
  // HTML entities
  if ((m = /^html (?:entit(?:y|ies)|code|escape|char(?:acter)? code)s? (?:for|of) ([\s\S]+)$/i.exec(raw)) || (m = /^(?:html[ -]?(?:encode|escape)) ([\s\S]+)$/i.exec(raw)) || (m = /^([\s\S]) html (?:entity|code)$/i.exec(raw))) {
    t = dvUnq(m[1]);
    const one = [...t].length === 1, e = one ? (DV_ENT[t] || `&#${t.codePointAt(0)};`) : dvHtmlE(t);
    if (one && /[a-z0-9 ]/i.test(t)) return null;
    return dvCard("HTML entities", e, one ? `&#${t.codePointAt(0)}; · &#x${t.codePointAt(0).toString(16).toUpperCase()}; · ${dvU(t)}` : "Escaped for HTML", e);
  }
  // a pasted Morse message on its own: two or more letters of dots and dashes ("... --- ...")
  if (/^[.-]{1,7}(?: (?:\/ )?[.-]{1,7})+$/.test(raw) && /\./.test(raw) && /-/.test(raw)) { const d = dvMorseD(raw); if (d) return dvCard("Morse code", d, `${raw} in letters`, d); }
  if ((m = /^html[ -]?(?:decode|unescape) ([\s\S]+)$/i.exec(raw))) { const d = dvHtmlD(m[1]); return d == null || d === m[1] ? null : dvCard("HTML decoded", d, "HTML entities as text", d); }
  // ROT13
  if ((m = /^rot ?13(?: (?:encode|decode|cipher|of))? ([\s\S]+)$/i.exec(raw)) || (m = /^([\s\S]+?) (?:in|to) rot ?13$/i.exec(raw))) {
    t = dvUnq(m[1]);
    if (!/[a-z]/i.test(t) || /^(?:cipher|decoder|encoder|translator|generator|online|python)$/i.test(t)) return null;
    const r = dvRot(t); return dvCard("ROT13", r, `“${t.length > 40 ? `${t.slice(0, 40)}…` : t}” with each letter moved 13 places`, r);
  }
  // Morse
  if ((m = /^(?:morse(?: code)?|translate) ([\s\S]+?)(?: (?:to|in|into) morse(?: code)?)?$/i.exec(raw)) && (/^morse/i.test(raw) || /morse(?: code)?$/i.test(raw)) || (m = /^([\s\S]+?) (?:in|to|into) morse(?: code)?$/i.exec(raw))) {
    t = dvUnq(m[1]).trim();
    if (/^(?:code|alphabet|translator|decoder|chart|table|generator|key|audio|sound|for)\b/i.test(t) || /^(?:how|what)\b/i.test(t)) return null;
    if (/^[.\-·•−–—_/| ]+$/.test(t) && /[.\-·•−–—_]/.test(t)) { const d = dvMorseD(t); return d ? dvCard("Morse code", d, `${t} in letters`, d) : null; }
    if (t.length > 60) return null;
    const e = dvMorseE(t); return e ? dvCard("Morse code", e, `“${t.toUpperCase()}” in Morse code`, e) : null;
  }
  // NATO spelling alphabet
  if (/^(?:the )?(?:nato|icao|military|police|international radiotelephony|radio)(?: phonetic)? (?:spelling )?alphabet$|^(?:the )?phonetic alphabet(?: nato)?$/i.test(s)) {
    const v = DV_NATO.join(", ");
    return dvCard("NATO phonetic alphabet", v, "A to Z in order (ICAO spelling alphabet)", v);
  }
  if ((m = /^(?:spell )?([\s\S]+?) (?:in|to) (?:the )?(?:(?:nato|phonetic)(?: phonetic)? alphabet|phonetics?)$/i.exec(raw)) || (m = /^spell ([\s\S]+?) phonetically$/i.exec(raw)) || (m = /^(?:nato|phonetic) (?:alphabet|spelling) (?:for|of) ([\s\S]+)$/i.exec(raw))) {
    t = dvUnq(m[1]).trim();
    if (t.length > 40 || /^(?:alphabet|chart|letters|code|members?|countries|summit|meaning)$/i.test(t)) return null;
    const v = dvNato(t); return v ? dvCard("NATO spelling", v, `“${t.toUpperCase()}” letter by letter`, v) : null;
  }
  // binary / hex <-> text
  if ((m = new RegExp(`^(?:binary|bin) (?:to|in) ${DV_TEXT} ([01\\s]+)$`, "i").exec(raw)) || (m = new RegExp(`^([01\\s]{8,}) (?:binary )?(?:to|in) ${DV_TEXT}$`, "i").exec(raw))) {
    const d = dvFromBits(m[1]); return d ? dvCard("Binary to text", d, `${m[1].replace(/\s+/g, "").length / 8} bytes as UTF-8 text`, d) : null;
  }
  if ((m = new RegExp(`^hex(?:adecimal)? (?:to|in) ${DV_TEXT} ((?:0x)?[0-9a-f\\s:]+)$`, "i").exec(raw)) || (m = new RegExp(`^((?:0x)?[0-9a-f\\s:]{4,}) (?:hex(?:adecimal)? )?(?:to|in) ${DV_TEXT}$`, "i").exec(raw))) {
    const d = dvFromHex(m[1]); return d && /[a-z]/i.test(d) ? dvCard("Hex to text", d, "Hex bytes as UTF-8 text", d) : null;
  }
  if ((m = new RegExp(`^${DV_TEXT} (?:to|in) (binary|hex(?:adecimal)?) ([\\s\\S]+)$`, "i").exec(raw)) || (m = /^(["'“‘][\s\S]+["'”’]|[^\s\d][^\s]*) (?:in|to|into) (binary|hex(?:adecimal)?)$/i.exec(raw))) {
    const two = /^(?:text|ascii|english|string|plain text|letters|words) /i.test(raw);
    t = dvUnq(two ? m[2] : m[1]); const base = (two ? m[1] : m[2]).toLowerCase();
    if (!two && (DV_HOWTO.test(t) || /^\d+$/.test(t) || /^0[xbo]/i.test(t))) return null;
    if (t.length > 60) return null;
    const bin = base === "binary", v = bin ? dvBits(t) : dvHexT(t);
    return dvCard(bin ? "Text in binary" : "Text in hex", v, `“${t}” as UTF-8 bytes`, v);
  }
  // character codes: "ascii for A", "ascii code of a", "A ascii", "ascii 65", "unicode for é", "char code 97"
  if ((m = /^(?:ascii|unicode|char(?:acter)?|utf-?8)(?: (?:code|value|number|code ?point|decimal))? (?:for|of) ([\s\S])$/i.exec(raw)) || (m = /^([\s\S]) (?:ascii|unicode)(?: (?:code|value))?$/i.exec(raw)) || (m = /^(?:ascii|unicode) (?:code |value )?([^\s\d])$/i.exec(raw))) {
    const c = m[1], cp = c.codePointAt(0);
    if (/\s/.test(c)) return null;
    const u = cp < 128 ? `ASCII ${cp}` : `${dvU(c)}`;
    return dvCard(`Character code of “${c}”`, String(cp), `${u} · hex 0x${cp.toString(16).toUpperCase()} · binary ${cp.toString(2).padStart(8, "0")} · HTML &#${cp};`, cp);
  }
  if ((m = /^(?:ascii|char(?:acter)?|unicode|chr) (?:code |value |character )?(?:for |of )?(\d{1,3})$/i.exec(raw)) || (m = /^(?:ascii|unicode|chr) ?\((\d{1,3})\)$/i.exec(raw))) {
    const n = +m[1];
    if (n < 33 || n > 126) return null; // printable ASCII only ("ascii 0" is a control code)
    const c = String.fromCharCode(n);
    return dvCard(`ASCII ${n}`, c, `Decimal ${n} · hex 0x${n.toString(16).toUpperCase()} · binary ${n.toString(2).padStart(8, "0")}`, c);
  }
  return null;
};

// ----- Lorem ipsum: "lorem ipsum 3 paragraphs", "lorem ipsum 50 words" (a fixed word list, the same text every time) -----
const DV_LOREM = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum".split(" ");
const DV_LOREM0 = "Lorem ipsum dolor sit amet, consectetur adipiscing elit.";
const dvLoremText = (kind, n) => {
  let seed = 1337;
  const rnd = (k) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % k; };
  const sentence = (len) => { const w = Array.from({ length: len }, () => DV_LOREM[rnd(DV_LOREM.length)]); if (len > 7) w[3 + rnd(len - 6)] += ","; const x = w.join(" "); return `${x[0].toUpperCase()}${x.slice(1)}.`; };
  if (kind === "word") { const w = DV_LOREM0.replace(/[.,]/g, "").split(" "); while (w.length < n) w.push(DV_LOREM[rnd(DV_LOREM.length)]); const x = w.slice(0, n).join(" "); return `${x}.`; }
  if (kind === "sentence") { const o = [DV_LOREM0]; while (o.length < n) o.push(sentence(6 + rnd(10))); return o.slice(0, n).join(" "); }
  const ps = [];
  for (let i = 0; i < n; i++) { const o = i ? [] : [DV_LOREM0]; const k = 4 + rnd(4); while (o.length < k) o.push(sentence(6 + rnd(10))); ps.push(o.join(" ")); }
  return ps.join("\n\n");
};
const dvLorem = (s) => {
  let m;
  if (!(m = /^(?:generate )?lorem ipsum(?: text)?(?: generator)?(?: (\d{1,3}) (paragraphs?|words?|sentences?))?$/.exec(s)) && !(m = /^(?:generate )?(\d{1,3}) (paragraphs?|words?|sentences?) (?:of )?lorem ipsum(?: text)?$/.exec(s))) return null;
  if (!m[1] && !/generat/.test(s)) return null; // a bare "lorem ipsum" asks what it is
  const n = m[1] ? +m[1] : 1, kind = m[2] ? m[2].replace(/s$/, "") : "paragraph";
  if (n < 1 || n > (kind === "word" ? 1000 : kind === "sentence" ? 100 : 20)) return null;
  const t = dvLoremText(kind, n), words = t.split(/\s+/).length;
  const first = kind === "word" && n < 8 ? t : DV_LOREM0;
  return dvCard("Lorem ipsum", first, `${n} ${kind}${n === 1 ? "" : "s"} · ${words.toLocaleString("en-US")} words · tap to copy all`, t);
};

// ----- Unix time: "unix timestamp 1700000000", "epoch now", "1700000000000 epoch" (ms), "unix time of 2024-01-01" -----
const DV_UTC = { weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "UTC" };
const dvUnix = (s, now) => {
  let m;
  if (/^(?:(?:current|now) )?(?:unix|epoch|posix)(?: time(?:stamp)?)?(?: now| today| right now)?$/.test(s) && /now|current|today/.test(s) || /^(?:what is the )?current (?:unix|epoch) time(?:stamp)?$/.test(s) || /^(?:unix|epoch) (?:time(?:stamp)? )?(?:now|today)$/.test(s)) {
    const sec = Math.floor(now / 1000);
    return dvCard("Unix time now", String(sec), `${new Date(sec * 1000).toLocaleString("en-US", DV_UTC)} UTC · search again to update`, sec);
  }
  if ((m = /^(?:(?:unix|epoch|posix)(?: time(?:stamp)?)?|timestamp) (?:to date )?(-?\d{9,13})$/.exec(s)) || (m = /^(-?\d{9,13}) (?:(?:unix|epoch|posix)(?: time(?:stamp)?)?|timestamp)(?: to date)?$/.exec(s))) {
    const ms = m[1].replace("-", "").length >= 12, t = ms ? +m[1] : +m[1] * 1000, d = new Date(t);
    if (!Number.isFinite(d.getTime())) return null;
    const v = `${d.toLocaleString("en-US", DV_UTC)} UTC`;
    return dvCard(ms ? "Unix time (milliseconds)" : "Unix time", v, `${d.toISOString().replace(".000Z", "Z")} · your time ${d.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "medium" })}`, d.toISOString());
  }
  if ((m = /^(?:unix|epoch)(?: time(?:stamp)?)? (?:of|for) (\d{4})-(\d{2})-(\d{2})(?:[ t](\d{2}):(\d{2})(?::(\d{2}))?)?(?: utc)?$/.exec(s))) {
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    const d = new Date(t);
    if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return dvCard("Unix time", String(t / 1000), `${d.toLocaleString("en-US", DV_UTC)} UTC`, t / 1000);
  }
  return null;
};

// ----- chmod: "chmod 755", "chmod rwxr-xr-x" -----
const dvRwx = (d) => `${d & 4 ? "r" : "-"}${d & 2 ? "w" : "-"}${d & 1 ? "x" : "-"}`;
const dvSay = (d) => { const o = [d & 4 && "read", d & 2 && "write", d & 1 && "execute"].filter(Boolean); return o.length ? o.join(", ") : "nothing"; };
const dvChmod = (s) => {
  let m;
  if ((m = /^(?:chmod|permissions?|file permissions?|unix permissions?) ([0-7]?[0-7]{3})$/.exec(s)) || (m = /^([0-7]?[0-7]{3}) (?:chmod|permissions?|file permissions?)$/.exec(s))) {
    const o = m[1].padStart(4, "0"), sp = +o[0], [u, g, x] = [1, 2, 3].map((i) => +o[i]);
    let r = dvRwx(u) + dvRwx(g) + dvRwx(x);
    const fl = [];
    if (sp & 4) { r = r.slice(0, 2) + (u & 1 ? "s" : "S") + r.slice(3); fl.push("setuid"); }
    if (sp & 2) { r = r.slice(0, 5) + (g & 1 ? "s" : "S") + r.slice(6); fl.push("setgid"); }
    if (sp & 1) { r = r.slice(0, 8) + (x & 1 ? "t" : "T"); fl.push("sticky"); }
    return dvCard(`chmod ${m[1]}`, r, `Owner ${dvSay(u)} · group ${dvSay(g)} · others ${dvSay(x)}${fl.length ? ` · ${fl.join(", ")}` : ""}`, r);
  }
  if ((m = /^(?:chmod |permissions? )?(-?)([r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-])$/.exec(s)) && /[rwx]/.test(m[2]) && (/^chmod|^perm/.test(s) || m[1])) {
    const p = m[2], d = (i) => (p[i] === "r" ? 4 : 0) + (p[i + 1] === "w" ? 2 : 0) + (/[xst]/.test(p[i + 2]) ? 1 : 0);
    const sp = (/[sS]/.test(p[2]) ? 4 : 0) + (/[sS]/.test(p[5]) ? 2 : 0) + (/[tT]/.test(p[8]) ? 1 : 0);
    const v = `${sp || ""}${d(0)}${d(3)}${d(6)}`;
    return dvCard(`chmod ${p}`, v, `Owner ${dvSay(d(0))} · group ${dvSay(d(3))} · others ${dvSay(d(6))}`, v);
  }
  return null;
};

// ----- cron: "cron 0 5 * * 1", "*/15 * * * *" (5 fields; what it means and the next run in your time) -----
const DV_MON = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const DV_DOW = "sun mon tue wed thu fri sat".split(" ");
const DV_DAYN = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
const DV_MONN = "January February March April May June July August September October November December".split(" ");
const dvField = (f, lo, hi, names) => { // the set of values, or null when it isn't a cron field
  const out = new Set(), val = (x) => { const i = names ? names.indexOf(x) : -1; const v = i >= 0 ? i + (names === DV_MON ? 1 : 0) : /^\d+$/.test(x) ? +x : NaN; return names === DV_DOW && v === 7 ? 0 : v; };
  for (const part of f.split(",")) {
    const m = /^(\*|[a-z0-9]+(?:-[a-z0-9]+)?)(?:\/(\d+))?$/.exec(part);
    if (!m) return null;
    const step = m[2] ? +m[2] : 1;
    let a, b;
    if (m[1] === "*") { a = lo; b = hi; } else if (m[1].includes("-")) { [a, b] = m[1].split("-").map(val); } else { a = val(m[1]); b = m[2] ? hi : a; }
    if (names === DV_DOW && m[1].endsWith("-7")) b = 6;
    if (!step || [a, b].some((v) => !Number.isInteger(v) || v < lo || v > (names === DV_DOW ? 7 : hi)) || a > b) return null;
    for (let v = a; v <= b; v += step) out.add(v);
  }
  return out;
};
const dvList = (a) => (a.length <= 2 ? a.join(" and ") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
const dvCronSay = (f, F) => {
  const p2 = (n) => String(n).padStart(2, "0"), [mi, hr, dom, mon, dow] = F;
  const st = (x, unit) => { const m = /^\*\/(\d+)$/.exec(x); return m ? `every ${m[1]} ${unit}s` : null; };
  let time;
  if (mi.size === 1 && hr.size <= 4 && f[1] !== "*") time = `At ${[...hr].map((h) => `${p2(h)}:${p2([...mi][0])}`).join(", ")}`;
  else if (f[0] === "*" && f[1] === "*") time = "Every minute";
  else {
    const m = st(f[0], "minute") || (f[0] === "*" ? "every minute" : `at minute ${dvList([...mi])}`);
    const h = f[1] === "*" ? "" : st(f[1], "hour") ? ` past ${st(f[1], "hour")}` : ` past hour ${dvList([...hr])}`;
    time = `${m[0].toUpperCase()}${m.slice(1)}${h}`;
  }
  const parts = [];
  if (f[2] !== "*") parts.push(`on day ${dvList([...dom])} of the month`);
  if (f[4] !== "*") parts.push(`${f[2] !== "*" ? "or " : ""}on ${dvList([...dow].map((d) => DV_DAYN[d]))}`);
  if (f[3] !== "*") parts.push(`in ${dvList([...mon].map((x) => DV_MONN[x - 1]))}`);
  return `${time}${parts.length ? ` ${parts.join(" ")}` : ""}`;
};
const dvCron = (s, now) => {
  const m = /^(?:cron(?:tab)?(?: expression| schedule)?:? )?((?:\S+ ){4}\S+)(?: cron(?:tab)?(?: expression)?)?$/.exec(s);
  if (!m || !/^cron|cron(?:tab)?(?: expression)?$/.test(s) && !/[*/]/.test(m[1])) return null;
  const f = m[1].split(" ");
  const F = [dvField(f[0], 0, 59), dvField(f[1], 0, 23), dvField(f[2], 1, 31), dvField(f[3], 1, 12, DV_MON), dvField(f[4], 0, 6, DV_DOW)];
  if (F.some((x) => !x)) return null;
  // next run (cron: when both day fields are set, either one matches)
  const both = f[2] !== "*" && f[4] !== "*";
  let next = null;
  const d = new Date(now); d.setSeconds(0, 0); d.setMinutes(d.getMinutes() + 1);
  for (let i = 0; i < 366 * 5 && !next; i++) {
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
    const dm = F[2].has(day.getDate()), dw = F[4].has(day.getDay());
    if (!F[3].has(day.getMonth() + 1) || !(both ? dm || dw : dm && dw)) continue;
    for (const h of [...F[1]].sort((a, b) => a - b)) { for (const mi of [...F[0]].sort((a, b) => a - b)) { const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, mi); if (t >= d) { next = t; break; } } if (next) break; }
  }
  const v = dvCronSay(f, F);
  return dvCard("Cron schedule", v, next ? `Next: ${next.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })} (your time) · ${m[1]}` : m[1], m[1]);
};

// ----- Subnets: "10.0.0.0/8", "cidr 192.168.1.0/24", "subnet mask 255.255.255.0", "/24 subnet mask" -----
const dvIp = (n) => [24, 16, 8, 0].map((k) => (n >>> k) & 255).join(".");
const dvMaskOf = (p) => (p ? (0xffffffff << (32 - p)) >>> 0 : 0);
const dvSubnetBody = (p) => { const all = 2 ** (32 - p), hosts = p >= 31 ? all : all - 2; return `${all.toLocaleString("en-US")} address${all === 1 ? "" : "es"}${p < 31 ? ` (${hosts.toLocaleString("en-US")} hosts)` : ""}`; };
const dvSubnet = (s) => {
  let m;
  if ((m = /^(?:(?:cidr|subnet|ip range|network)(?: calculator)? )?(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})(?: (?:cidr|subnet|range|network))?$/.exec(s))) {
    const ip = ipv4(m[1]), p = +m[2];
    if (!ip || p > 32) return null;
    const a = ip.reduce((x, y) => x * 256 + y, 0) >>> 0, mask = dvMaskOf(p), net = (a & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
    const kind = ipKind(dvIp(net).split(".").map(Number));
    return dvCard(`Subnet ${dvIp(net)}/${p}`, `${dvIp(net)} – ${dvIp(bc)}`, `Mask ${dvIp(mask)} · ${dvSubnetBody(p)}${kind !== "Public address" ? ` · ${kind}` : ""}${net !== a ? ` · ${m[1]} is in it` : ""}`, `${dvIp(net)}/${p}`);
  }
  if ((m = /^(?:subnet|net)?mask (?:for |of )?(?:\/(\d{1,2})|(\d{1,3}(?:\.\d{1,3}){3}))$|^(?:\/(\d{1,2})|(\d{1,3}(?:\.\d{1,3}){3})) (?:subnet|net)mask$|^(?:subnet mask|netmask) (?:for |of )?(?:\/(\d{1,2})|(\d{1,3}(?:\.\d{1,3}){3}))$|^(?:\/(\d{1,2})|(\d{1,3}(?:\.\d{1,3}){3})) subnet(?: mask)?$|^cidr (?:for |of )?(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s))) {
    const pre = m[1] || m[3] || m[5] || m[7], dot = m[2] || m[4] || m[6] || m[8] || m[9];
    let p;
    if (pre != null) { p = +pre; if (p > 32) return null; }
    else {
      const ip = ipv4(dot); if (!ip) return null;
      const n = ip.reduce((x, y) => x * 256 + y, 0) >>> 0, inv = (~n) >>> 0;
      if ((inv & (inv + 1)) !== 0) return null; // not a mask: ones then zeros
      p = 32 - Math.log2(inv + 1);
    }
    const mask = dvMaskOf(p);
    return dvCard("Subnet mask", `/${p} = ${dvIp(mask)}`, `${dvSubnetBody(p)} · wildcard ${dvIp((~mask) >>> 0)}`, pre != null ? dvIp(mask) : `/${p}`);
  }
  return null;
};

// ----- CSS sizes and screens: "16px in em", "1920x1080 aspect ratio", "ppi of 27 inch 4k" -----
const DV_CSS = { px: 1, pt: 4 / 3, pc: 16, in: 96, em: 16, rem: 16, cm: 96 / 2.54, mm: 96 / 25.4 }; // CSS units in px (CSS Values: 1in = 96px = 72pt; em at a 16 px base)
const dvCssUnit = (s) => {
  const m = /^(\d+(?:\.\d+)?|\.\d+) ?(px|pt|em|rem)(?: (?:to|in|into|as) (px|pt|em|rem))(?: (?:at|with|base|for) (?:a )?(\d+(?:\.\d+)?) ?px(?: base)?(?: font(?:[- ]size)?)?)?$/.exec(s);
  if (!m || m[2] === m[3]) return null;
  const base = m[4] ? +m[4] : 16, u = { ...DV_CSS, em: base, rem: base };
  const v = (+m[1] * u[m[2]]) / u[m[3]];
  const val = `${dvFmt(v)}${m[3]}`;
  const why = [m[2], m[3]].some((x) => x === "em" || x === "rem") ? `at a ${base} px base font size` : "1 pt = 4/3 px (CSS: 96 px = 72 pt = 1 inch)";
  return dvCard("CSS units", val, `${m[1]}${m[2]} = ${val} · ${why}`, val);
};
const DV_RES = { "4k": [3840, 2160], uhd: [3840, 2160], "2160p": [3840, 2160], "1080p": [1920, 1080], fhd: [1920, 1080], "full hd": [1920, 1080], "1440p": [2560, 1440], qhd: [2560, 1440], "2k": [2560, 1440], "720p": [1280, 720], hd: [1280, 720], "5k": [5120, 2880], "8k": [7680, 4320] };
const DV_RW = `(\\d{3,5}) ?(?:x|×|by|\\*) ?(\\d{3,5})|(${Object.keys(DV_RES).join("|")})`;
const dvRes = (m, i) => (m[i] ? [+m[i], +m[i + 1]] : DV_RES[m[i + 2]]);
const dvScreen = (s) => {
  let m;
  if ((m = new RegExp(`^(?:aspect ratio|ratio) (?:of |for )?(?:(\\d{2,5}) ?(?:x|×|by|:) ?(\\d{2,5}))$|^(\\d{2,5}) ?(?:x|×|by) ?(\\d{2,5}) (?:aspect )?ratio$`).exec(s))) {
    const w = +(m[1] || m[3]), h = +(m[2] || m[4]);
    if (!w || !h) return null;
    const g = mcGcd(w, h), a = w / g, b = h / g, r = w / h;
    const v = a > 64 || b > 64 ? `${dvFmt(r, 2)}:1` : `${a}:${b}`;
    return dvCard("Aspect ratio", v, `${w.toLocaleString("en-US")} × ${h.toLocaleString("en-US")}${v.endsWith(":1") && b !== 1 ? ` = ${a}:${b}` : ` = ${dvFmt(r, 3)}:1`} · ${(w * h).toLocaleString("en-US")} pixels`, v);
  }
  if ((m = new RegExp(`^(?:ppi|dpi|pixel density|pixels per inch) (?:of |for )?(?:an? )?(\\d{1,3}(?:\\.\\d)?) ?(?:inch(?:es)?|in|"|”|″)(?: monitor| screen| display| tv)? (?:${DV_RW})(?: monitor| screen| display| tv)?$`).exec(s)) || (m = new RegExp(`^(\\d{1,3}(?:\\.\\d)?) ?(?:inch(?:es)?|in|"|”|″) (?:${DV_RW})(?: monitor| screen| display| tv)? (?:ppi|dpi|pixel density)$`).exec(s))) {
    const d = +m[1], r = dvRes(m, 2);
    if (!d || !r) return null;
    const ppi = Math.hypot(r[0], r[1]) / d;
    return dvCard("Pixel density", `${dvFmt(ppi, 0)} PPI`, `${r[0]} × ${r[1]} on a ${d}″ diagonal · ${dvFmt(ppi, 2)} pixels per inch · dot pitch ${dvFmt(25.4 / ppi, 3)} mm`, Math.round(ppi));
  }
  return null;
};

// ----- Colors: "rgb(255,0,0)", "hsl(100 10% 10%)", "color red", "#f00 to cmyk" -----
const dvHexOf = (r, g, b) => `#${[r, g, b].map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
const dvHsl2rgb = (h, s, l) => { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return [f(0), f(8), f(4)].map((x) => x * 255); };
const dvHsv2rgb = (h, s, v) => { s /= 100; v /= 100; const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)].map((x) => x * 255); };
const dvAll = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  let h = 0;
  if (d) h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h = Math.round((h * 60 + 360) % 360);
  const l = (mx + mn) / 2, sl = d ? d / (1 - Math.abs(2 * l - 1)) : 0, sv = mx ? d / mx : 0, k = 1 - mx;
  const cm = (x) => (k === 1 ? 0 : Math.round(((1 - x - k) / (1 - k)) * 100));
  return { hex, rgb: `rgb(${r}, ${g}, ${b})`, hsl: `hsl(${h}, ${Math.round(sl * 100)}%, ${Math.round(l * 100)}%)`, hsv: `hsv(${h}, ${Math.round(sv * 100)}%, ${Math.round(mx * 100)}%)`, cmyk: `cmyk(${cm(R)}%, ${cm(G)}%, ${cm(B)}%, ${Math.round(k * 100)}%)` };
};
// a CSS color name, as the browser itself reads it (no list in the code; nothing outside a browser)
const dvNamed = (name) => {
  if (!/^[a-z]{3,20}$/.test(name)) return null;
  try {
    const c = globalThis.document.createElement("canvas").getContext("2d");
    c.fillStyle = "#010203"; c.fillStyle = name;
    const v = String(c.fillStyle);
    return /^#[0-9a-f]{6}$/i.test(v) && v !== "#010203" ? v.toUpperCase() : null;
  } catch { return null; }
};
const DV_NUM = "(-?\\d+(?:\\.\\d+)?)";
const dvColorIn = (t, loose) => { // -> "#RRGGBB" or null (a hex without "#" only after "color"/"hex": "100 to rgb" is a number)
  let m;
  const sep = "\\s*[, ]\\s*";
  if ((m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t)) && (/^#/.test(t) || loose)) return hexColor(`#${m[1]}`).hex;
  if ((m = new RegExp(`^rgba?\\(\\s*${DV_NUM}${sep}${DV_NUM}${sep}${DV_NUM}(?:\\s*[,/]\\s*[\\d.]+%?)?\\s*\\)$`, "i").exec(t))) { const v = [m[1], m[2], m[3]].map(Number); return v.every((x) => x >= 0 && x <= 255) ? dvHexOf(...v) : null; }
  if ((m = new RegExp(`^(hsla?|hsv|hsb)\\(\\s*${DV_NUM}(?:deg)?${sep}${DV_NUM}%?${sep}${DV_NUM}%?(?:\\s*[,/]\\s*[\\d.]+%?)?\\s*\\)$`, "i").exec(t))) {
    const h = ((+m[2] % 360) + 360) % 360, a = +m[3], b = +m[4];
    if (a > 100 || b > 100 || a < 0 || b < 0) return null;
    return dvHexOf(...(/^hsl/i.test(m[1]) ? dvHsl2rgb(h, a, b) : dvHsv2rgb(h, a, b)));
  }
  if ((m = new RegExp(`^cmyk\\(\\s*${DV_NUM}%?${sep}${DV_NUM}%?${sep}${DV_NUM}%?${sep}${DV_NUM}%?\\s*\\)$`, "i").exec(t))) { const [c, mm, y, k] = [m[1], m[2], m[3], m[4]].map((x) => +x / 100); if ([c, mm, y, k].some((x) => x < 0 || x > 1)) return null; return dvHexOf(...[c, mm, y].map((x) => 255 * (1 - x) * (1 - k))); }
  return null;
};
const dvColor = (raw) => {
  const s = raw.toLowerCase().replace(/\s+/g, " ");
  let m, hex = null, to = null, named = "";
  if ((m = /^(?:convert )?(.+?) (?:to|in|into|as) (hex|rgb|hsl|hsv|hsb|cmyk)(?: code| value)?$/.exec(s))) { to = m[2] === "hsb" ? "hsv" : m[2]; hex = dvColorIn(m[1].replace(/^(?:colou?r|hex) /, ""), /^(?:colou?r|hex) /.test(m[1])); if (!hex && /^(?:colou?r )?[a-z]{3,20}$/.test(m[1])) { named = m[1].replace(/^colou?r /, ""); hex = dvNamed(named); } }
  else if ((m = /^(?:colou?r )?((?:rgba?|hsla?|hsv|hsb|cmyk)\(.+\))$/.exec(s))) hex = dvColorIn(m[1]);
  else if ((m = /^(?:colou?r|css colou?r) ([a-z]{3,20})$|^([a-z]{3,20}) (?:hex(?: code| colou?r| value)?|colou?r code|rgb(?: code| value)?)$|^(?:hex|rgb|colou?r) (?:code|value) (?:for|of) ([a-z]{3,20})$/.exec(s))) { named = m[1] || m[2] || m[3]; hex = dvNamed(named); if (/rgb/.test(s)) to = "rgb"; }
  if (!hex) return null;
  const c = dvAll(hex), v = c[to || "hex"];
  const rest = ["hex", "rgb", "hsl", "hsv", "cmyk"].filter((k) => k !== (to || "hex")).map((k) => c[k]);
  return { kind: "pattern", label: named ? `Color · ${named}` : "Color", value: v, detail: rest.join(" · "), copy: v, swatch: hex };
};

// ----- Resistor color bands: "resistor color code brown black red" (IEC 60062 band code) -----
const DV_BAND = { black: 0, brown: 1, red: 2, orange: 3, yellow: 4, green: 5, blue: 6, violet: 7, purple: 7, grey: 8, gray: 8, white: 9 };
const DV_MULT = { ...Object.fromEntries(Object.entries(DV_BAND).map(([k, v]) => [k, 10 ** v])), gold: 0.1, silver: 0.01 };
const DV_TOL = { brown: "±1%", red: "±2%", green: "±0.5%", blue: "±0.25%", violet: "±0.1%", purple: "±0.1%", grey: "±0.05%", gray: "±0.05%", gold: "±5%", silver: "±10%" };
const dvOhm = (r) => { const [d, u] = r >= 1e9 ? [1e9, "GΩ"] : r >= 1e6 ? [1e6, "MΩ"] : r >= 1e3 ? [1e3, "kΩ"] : [1, "Ω"]; return `${dvFmt(r / d, 3)} ${u}`; };
const dvResistor = (s) => {
  const m = /^(?:resistor )?(?:colou?r )?(?:code |bands? )?((?:[a-z]+ ){2,4}[a-z]+)(?: resistor(?: colou?r code| value)?)?$/.exec(s);
  if (!m || !/resistor/.test(s)) return null;
  const b = m[1].split(" ").filter((x) => !/^(?:resistor|colou?r|code|bands?)$/.test(x));
  if (b.length < 3 || b.length > 5 || b.some((x) => !(x in DV_MULT) && !(x in DV_TOL))) return null;
  const nd = b.length === 5 ? 3 : 2, digs = b.slice(0, nd);
  if (digs.some((x) => !(x in DV_BAND)) || !(b[nd] in DV_MULT) || (b.length > 3 && !(b[b.length - 1] in DV_TOL))) return null;
  const r = +digs.map((x) => DV_BAND[x]).join("") * DV_MULT[b[nd]], tol = b.length > 3 ? DV_TOL[b[b.length - 1]] : "±20%";
  const v = `${dvOhm(r)} ${tol}`;
  const show = (x) => `${x[0].toUpperCase()}${x.slice(1)}`;
  return dvCard("Resistor", v, `${digs.map((x) => `${show(x)} ${DV_BAND[x]}`).join(" · ")} · ${show(b[nd])} ×${DV_MULT[b[nd]].toLocaleString("en-US")}${b.length > 3 ? ` · ${show(b[b.length - 1])} ${tol}` : " · no tolerance band"}`, `${r} ohm ${tol}`);
};

const devTools = (q, now = Date.now()) => {
  const raw = String(q || "").trim().replace(/[ \t]+/g, " ");
  if (!raw || raw.length > 600) return null;
  const s = raw.toLowerCase().replace(/[?!]+$/, "").replace(/\s+/g, " ");
  const c = dvRandom(s) || dvHash(raw) || dvColor(raw) || dvEncode(raw) || dvLorem(s) || dvUnix(s, now) || dvChmod(s) || dvCron(s, now) || dvSubnet(s) || dvCssUnit(s) || dvScreen(s) || dvResistor(s);
  // a detail of several facts is the card's facts line (page/09c: items that don't fit are dropped whole, never cut)
  if (c && c.detail && c.detail.includes(" · ")) { c.parts = c.detail.split(" · "); delete c.detail; }
  return c;
};
// ----- answers/13-snip.js: task 240: every type of top-box card, when it shows and whether it is worth the box -----
// Alex 2026-12-24: "screen all the snippet types to make sure they only show up at useful times and also that the
// snippets themselves actually display useful info at all times"; "not too in depth, just stuff I actually want to know
// from a surface level scan".
// SNIP_TYPES = the full list (test/snip.test.js compares it with every card kind the code can draw: a new kind
// without a type, or a type without its rows, fails). how: "words" = the search's words alone decide it (every row
// runs in bun: test/snip-rows.txt); "live" = it needs results or live data (rows in the PC's exam, server/21d CX_TEXT;
// its word gate, when it has one (snipWord), runs those same rows in bun too).
const SNIP_TYPES = [
  { t: "calculator", k: ["calc", "percent"], how: "words" },
  { t: "units", k: ["unit"], how: "words" },
  { t: "currency", k: ["currency"], how: "words" },
  { t: "dates", k: ["date"], how: "words" },
  { t: "time", k: ["tz", "clock"], how: "words" },
  { t: "chance", k: ["chance"], how: "words" },
  { t: "timers", k: ["timer"], how: "words" }, // task 333: timer, stopwatch, countdown, metronome (on the page)
  { t: "tracking", k: ["tracking"], how: "words" },
  { t: "patterns", k: ["pattern"], how: "words" },
  { t: "weather", k: ["wx"], how: "live", gate: 1 },
  { t: "stocks", k: ["stk"], how: "live", gate: 1 },
  { t: "dictionary", k: ["dict"], how: "live", gate: 1 },
  { t: "flights", k: ["flt"], how: "live", gate: 1 },
  { t: "versions", k: ["version"], how: "live", gate: 1 },
  { t: "facts", k: ["fact"], how: "live", gate: 1 },
  { t: "course", k: ["cmu"], how: "live", gate: 1 },
  { t: "food", k: ["food"], how: "live", gate: 1 }, // task 332: USDA FoodData Central
  { t: "almanac", k: ["cal"], how: "live", gate: 1 }, // task 335: sun, moon, eclipses, public holidays, on this day
  { t: "constants", k: ["const"], how: "live", gate: 1 }, // task 336: physical constants (NIST CODATA)
  { t: "compare", k: ["compare"], how: "live" }, // "alien vs predator" is a film: only its results can tell
  { t: "sports", k: ["sports"], how: "live" },
  { t: "picture", k: ["pic"], how: "live" },
  // the AI answer (and its shapes, and the "no quick answer" line when there is no AI): the box when no card is called for
  { t: "ai", k: ["ai", "nosnip", "steps", "timeline", "chart"], how: "words" },
  // the fact cards, one type per kind (CARD_KINDS + the source cards); recipe also draws the recipes list card,
  // package the install-command card
  ...["person", "place", "company", "structure", "film", "show", "song", "album", "book", "game", "band", "software", "medication", "product", "business", "repo", "paper"].map((t) => ({ t, k: [t], how: "live" })),
  { t: "recipe", k: ["recipe", "recipes"], how: "live" },
  { t: "package", k: ["package", "pkg"], how: "live" },
];
// task 241: a cut type keeps its entry (its kinds are still named, never drawn: cardUseful "cut <type>"), no exam rows
for (const t of SNIP_TYPES) if (SNIP_CUT.includes(t.t)) t.cut = 1;
// a card's kind (answer kind or fact-card kind) -> its type
const snipTypeOf = (kind, a) => {
  if (kind === "pattern" && a) return /tracking number/i.test(a.label || "") ? "tracking" : /^time\b/i.test(a.label || "") ? "time" : "patterns";
  if (kind === "info" && a && a.from) return snipTypeOf(a.from);
  const t = SNIP_TYPES.find((x) => x.k.includes(kind));
  return t ? t.t : "";
};

// Weather words (was page/04 bangFor's WX test: "curie temperature" and "temp agency" asked the weather of "curie" and
// "agency"). A search asks the weather of a place: a weather word and a place left once the weather/time words go;
// never a weather word that is part of another thing ("under the weather", "body temperature", "sales forecast").
const WXQ_W = /\b(?:weather|wether|forecast|temperature|temp|temps)\b/i;
const WXQ_NOT = /\b(?:under the weather|weather the storm|weather(?:ed|ing|proof|proofing|man|men|vane|girl|boy)|weather (?:station|stations|balloon|balloons|channel|app|apps|api|stripping|strip|seal|vane|report song|resistant|radio)|forecast(?:ing|er|ers)|temps? (?:agency|agencies|job|jobs|work|worker|workers|staff|staffing|mail|email|file|files|folder|tattoo|tattoos|number)|temperatures? (?:sensor|sensors|gauge|controller|scale|scales|conversion|converter|chart|probe|of (?:the )?(?:sun|moon|mars|venus|earth|space|lava|water|a|an|human|body))|(?:body|room|core|oven|internal|water|cooking|fever|normal|curie|baking|serving|cpu|gpu|color|colour|boiling|melting|freezing|absolute|basal|surface|global|safe|chicken|pork|steak|salmon|turkey|brew|brewing|fridge|freezer) temp(?:erature)?s?|(?:sales|demand|budget|revenue|cash flow|financial|economic|excel|stock|market|earnings) forecasts?|weather vs|vs weather|climate|define|definition|meaning|synonym|synonyms|antonym|spell|spelling|whether|song|songs|lyrics|movie|film|band|album|book|novel|game|tattoo|meme|emoji|icon|icons|drawing|clipart|worksheet|worksheets|lesson|kids|vocabulary)\b/i;
const WXQ_DROP = /\b(?:weather|wether|forecast|temperature|temp|temps|today|todays|tonight|tomorrow|tommorow|tmrw|now|right now|current|currently|this|next|week|weekend|hourly|daily|10|7|14|day|days|radar|what'?s|whats|what|is|the|teh|how'?s|hows|in|for|at|of|like|will|it|be|outside|report|update|live|degrees|celsius|fahrenheit)\b/gi;
const wxQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!s || s.length > 80 || s.startsWith("!") || !WXQ_W.test(s) || WXQ_NOT.test(s) || /\d{2,}/.test(s.replace(/\b(?:10|14) day\b/g, ""))) return null;
  const p = s.replace(WXQ_DROP, " ").replace(/[?,.!]/g, " ").replace(/\s+/g, " ").trim();
  if (!p || !/^[\p{L}][\p{L}' -]*$/u.test(p) || p.split(" ").length > 4 || /^(?:near me|here|my area|local|my location|me|you|a|an|and|or|to|vs)$/.test(p)) return null;
  return { p };
};

// The type a search's words call for, in the page's own order (page/09n ansPass + page/04 early asks): a named
// registry or flight number, the local answers, then the asks that need data. "" = none of them: a fact card from
// the results or the AI answer.
const snipWord = (q, now = Date.now(), fx = null) => {
  const s = String(q || "").trim();
  if (!s || s.length > 200 || s.startsWith("!")) return "";
  const pq = pkgQuery(s), fq = fltQuery(s);
  if (pq && !pq.soft) return "package";
  if (fq && !fq.soft) return "flights";
  const a = answer(s, now, { fx });
  if (a) return snipTypeOf(a.kind, a);
  if (/^\d{2}-?\d{3}$/.test(s)) return "course";
  if (eolQuery(s)) return "versions";
  if (foodQuery(s)) return "food";
  if (calQuery(s)) return "almanac";
  if (cstQuery(s)) return "constants";
  if (wxQuery(s)) return "weather";
  if (stkQuery(s)) return "stocks";
  if (dictQuery(s)) return "dictionary";
  if (wdQuery(s)) return "facts";
  if (pq) return "package";
  if (fq) return "flights";
  if (vsQuery(s)) return "compare";
  if (shapeOf(s) === "recipe" && !filterSite(s)) return "recipe";
  return "";
};

// ----- cardUseful (task 240): the one gate every top-box card passes, on the page before paint (page/09n ansPass,
// page/10 kpPass/productPass) and in the PC's exam (server/21b smCard, server/21d live rows). "" = show it, else why
// not; a card that fails is not drawn and the AI answer keeps the box (nothing swaps later). It takes over cardGood's
// rules (what the search asks for, the kind's must-haves, kinds that are off) and adds:
//  about   the card is about the searched thing (its name's words, a typo away at most, are in the search)
//  facts   at least 3 facts a person wants (a kind with fewer fields: all of them; a dead person's Died and a book's
//          Series count only when they exist), none empty, "unknown", cut off or repeated; a value the line under the
//          name already says doesn't count (glanceClean drops it)
//  unit    every number has its unit or meaning (a bare "330" Height, "4.5" Rating, "136" Length is not a fact)
//  fresh   a value that goes stale (price, version, CEO, population, hours, rating) carries its year or comes from a
//          source of today (card.at / o.at within UF_DAY); a live card (weather, stocks) with old data does not show
//  agree   a year on the card that the shown results naming it say otherwise (most of them) does not show
// o: {off: types/kinds off (cxOff), res: the shown results [{title, snippet|content|desc}], at: when the card's data
// was fetched, now, kind0}
const UF_BAD = /^(?:unknown|n\/?a|none|null|undefined|nan|tbd|tba|tbc|not available|no data|\?+|-+|—|–)$/i;
const UF_CUT = /(?:…|\.\.\.)$|\s(?:and|or|of|the|a|an|to|in|with|by|for|from|&)$/i;
const UF_STALE = new Set(["Price", "Latest version", "CEO", "Population", "Hours", "Rating", "Ratings"]);
const UF_BARE = new Set(["Population", "Seasons", "Serves", "Calories", "Members", "Platforms"]);
const UF_YEARS = { Born: "born", Released: "released|release date|premiered", Published: "published|first published", Founded: "founded|established", Formed: "formed", "First aired": "premiered|first aired|aired", Opened: "opened" };
const UF_OPT = { person: ["Died"], book: ["Series"] };
const UF_DAY = 36 * 3600e3;
const UF_STOP = new Set(["the", "a", "an", "of", "and", "in", "on", "at", "to", "for", "by", "is", "inc", "ltd", "co", "corp", "llc", "plc", "company", "film", "movie", "song", "album", "book", "novel", "series", "game", "band", "app", "software"]);
const ufWords = (t) => txtWords(String(t || "").replace(/['’]/g, "")).filter((w) => (w.length > 1 || /\d/.test(w)) && !UF_STOP.has(w));
const ufLev1 = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++d > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return d + (a.length - i) + (b.length - j) <= 1;
};
const ufNear = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (ufLev1(a, b) || (a.length >= 5 && b.length >= 5 && (a.startsWith(b) || b.startsWith(a)))));
const ufAbout = (name, q) => {
  const nw = ufWords(name), qw = ufWords(q);
  if (!nw.length || !qw.length) return !qw.length;
  if (nw.some((w) => qw.some((x) => ufNear(w, x)))) return true;
  const flat = (t) => String(t || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const a = flat(name), b = flat(q);
  return a.length >= 3 && b.length >= 3 && (b.includes(a) || a.includes(b));
};
const ufText = (r) => `${(r && r.title) || ""} ${(r && (r.snippet || r.content || r.desc || r.s)) || ""}`.replace(/<[^>]*>/g, " ");
// the year most of the shown results that name the card give for a field, when it isn't the card's
const ufDisagree = (g, f, res) => {
  const w = UF_YEARS[f.k], y = (/\b(1[0-9]\d{2}|20\d{2})\b/.exec(String(f.v)) || [])[1];
  if (!w || !y || !Array.isArray(res)) return false;
  const re = new RegExp(`\\b(?:${w})\\b[^.;:]{0,40}?\\b(1[0-9]\\d{2}|20\\d{2})\\b`, "i"), tally = {};
  let n = 0;
  for (const r of res) {
    const t = ufText(r);
    if (!ufAbout(g.name, t) || !ufWords(g.name).every((x) => ufWords(t).includes(x))) continue;
    const m = re.exec(t);
    if (m) { tally[m[1]] = (tally[m[1]] || 0) + 1; n++; }
  }
  const top = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
  return n >= 2 && top && top[0] !== y && top[1] * 2 > n && top[1] > (tally[y] || 0);
};
const ufVal = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const ufGlance = (g, q, o, now) => {
  if (!g || !g.name) return "no card";
  if (q && !ufAbout(`${g.name} ${g.alias || ""}`, q)) return "not about it";
  const why0 = cardGood(g, q, o.kind0 || "", o.off);
  if (why0) return why0;
  const kind = glanceKind(g, o.kind0), at = g.at || o.at, seen = new Set();
  const facts = (g.facts || []).filter((f) => f && f.k);
  for (const f of facts) {
    const v = ufVal(f.v);
    if (!v || UF_BAD.test(v)) return `empty ${f.k}`;
    if (UF_CUT.test(v)) return `cut off ${f.k}`;
    const key = txtWords(v).join(" ");
    if (key && seen.has(key)) return `repeated ${f.k}`;
    seen.add(key);
    // task 241: a dotted version ("3.0.21", "v2.4") is a name, not a count missing its unit
    if (/^[\d.,\s]+$/.test(v) && !(f.k === "Latest version" && /^v?\d+(?:\.\d+)+$/.test(v)) && !UF_BARE.has(f.k) && !(UF_YEARS[f.k] && /^\d{4}$/.test(v))) return `no unit ${f.k}`;
    if (UF_STALE.has(f.k) && !/\b(?:19|20)\d{2}\b/.test(v) && !(at && now - at < UF_DAY)) return `stale ${f.k}`;
    if (ufDisagree(g, f, o.res)) return `results disagree ${f.k}`;
  }
  // a fact the line under the name already says is not a row (glanceClean) but is on the card: it counts once; a
  // field whose value is the card's own name ("Country: Iceland" on Iceland) is no fact and its field does not apply
  const self = (f) => txtWords(ufVal(f.v)).join(" ") === txtWords(g.name).join(" ");
  const shown = facts.filter((f) => !self(f)).length;
  const fields = CARD_KINDS[kind] || [], have = new Set(facts.map((f) => f.k)), own = new Set(facts.filter(self).map((f) => f.k));
  const apply = fields.filter((k) => !own.has(k) && (have.has(k) || !(UF_OPT[kind] || []).includes(k)));
  const need = fields.length ? Math.min(3, apply.length) : 3;
  return shown < need ? `${shown} facts` : "";
};
// the answer cards (local answers and live cards): every field it draws is there and makes sense; live data is fresh
const ufAnswer = (a, q, o, now) => {
  if (a.wait) return ""; // its reserved slot: checked again when the data fills it
  if (a.kind === "info") return ufGlance({ ...a, kind: a.from }, q, o, now);
  if (a.kind === "nosnip") return "";
  const bad = (v) => { const t = ufVal(v); return !t || UF_BAD.test(t) || /\b(?:NaN|undefined|null|Infinity)\b/.test(t); };
  if (a.kind === "wx") {
    if (bad(a.value) || bad(a.hi) || bad(a.lo) || bad(a.cond) || bad(a.label)) return "no weather";
    if (/\bas of\b/i.test(a.src || "")) return "old data";
    const wq = wxQuery(q);
    if (q && wq && wq.p && !ufAbout(a.label, wq.p)) return "not about it";
    return "";
  }
  if (a.kind === "stk") {
    if (bad(a.value) || bad(a.chg) || bad(a.label)) return "no price";
    if (/unknown/i.test(a.meta || "")) return "no price time";
    if (/\bas of\b/i.test(a.src || "")) return "old data";
    if (!Array.isArray(a.facts) || a.facts.filter((f) => !bad(f[1])).length < 3) return `${(a.facts || []).length} facts`;
    if (q && !ufAbout(`${a.label} ${a.sub || ""} ${a.ask || ""} ${a.copy || ""}`, q.replace(/\b(?:stock|stocks|share|shares|price|prices|quote|today|now|live|value|usd|to|in|of)\b/gi, " "))) return "not about it";
    return "";
  }
  if (a.kind === "sports") {
    if (!Array.isArray(a.teams) || a.teams.length < 2 || a.teams.some((t) => !t || bad(t.name))) return "no teams";
    if (a.mode === "team" ? !a.last && !a.next : bad(a.status)) return "no game";
    if (a.mode !== "team" && a.showScore && a.teams.some((t) => bad(t.score))) return "no score";
    if (q && a.mode === "team" && !ufAbout(`${a.label} ${a.teams.map((t) => `${t.name} ${t.abbr}`).join(" ")}`, q)) return "not about it";
    return "";
  }
  const main = a.value != null ? a.value : a.title != null ? a.title : a.label;
  if (main == null && !a.rows && !a.t) return "empty";
  if (main != null && bad(main)) return "empty";
  for (const f of Array.isArray(a.facts) ? a.facts : []) { const v = Array.isArray(f) ? f[1] : f && f.v; if (bad(v)) return "empty fact"; }
  return "";
};
const cardUseful = (c, q = "", o = {}) => {
  if (!c) return "no card";
  const now = o.now || Date.now(), off = Array.isArray(o.off) ? o.off : [];
  const glance = !!(c.name && Array.isArray(c.facts) && c.kind !== "info" && !["stk", "wx", "sports"].includes(c.kind));
  const type = glance ? "" : snipTypeOf(c.kind, c);
  if (type && SNIP_CUT.includes(type)) return `cut ${type}`; // task 241
  if (type && off.includes(type)) return `off ${type}`;
  const W = glance ? ufGlance(c, String(q || ""), o, now) : ufAnswer(c, String(q || ""), o, now); return W;
};
// The server's copy of these rules (task 240): build.py shares only the names on its list, and cardGood is one of them,
// so the one gate and the live types' word and answer rules ride along on it (server/01-base.js unpacks them).
cardGood.live = { SNIP_CUT, cardUseful, snipWord, snipTypeOf, SNIP_TYPES, wxQuery, wdQuery, wdAnswer, cmuAnswer, stkQuery, stkAnswer, wxAnswer, sportsAnswer, dictQuery, dictAnswer, pkgQuery, pkgAnswer, fltQuery, fltAnswer, eolQuery, eolAnswer, foodQuery, foodAnswer, FOOD_NUT_NUMS, calQuery, calAnswer, tzCity, cstQuery, cstAnswer };
// ----- answers/14-timers.js: timer, stopwatch, countdown and metronome (task 333): the intent only; the page runs them -----
// Alex 2026-12-29 ("first seven groups"; on-page tools are computed locally, the existing answer card look). Exact
// wording only, like the chance card: "timer 5 minutes", "stopwatch", "countdown to jan 1", "metronome 120"; a topic
// ("timer switch", "countdown tv show", "metronome app") gets nothing. answer() stays pure: the page (page/09r-timers.js)
// keeps the running state on the card, nothing goes to the server.
const TM_UNIT = { h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600, m: 60, min: 60, mins: 60, minute: 60, minutes: 60, s: 1, sec: 1, secs: 1, second: 1, seconds: 1 };
const TM_PART = /(\d{1,3}(?:\.\d+)?|an?|half an?) ?(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)(?![a-z])/g;
// "5 minutes", "1 hour 30 minutes", "1h30m", "90 sec", "an hour", "half an hour" -> seconds (null when anything else is there)
const tmDur = (s) => {
  const t = String(s || "").trim().replace(/\band\b|,/g, " ").replace(/\s+/g, " ");
  if (!t) return null;
  let sec = 0, rest = t.replace(TM_PART, (_, n, u) => { sec += (/^half/.test(n) ? 0.5 : /^an?$/.test(n) ? 1 : +n) * TM_UNIT[u]; return " "; });
  if (rest.trim() || !sec) return null;
  sec = Math.round(sec);
  return sec >= 1 && sec <= 100 * 3600 ? sec : null;
};
const tmClock = (sec) => { // 300 -> "5:00", 5400 -> "1:30:00"
  sec = Math.max(0, Math.ceil(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60, p = (x) => String(x).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
};
const tmSay = (sec) => [[3600, "hour"], [60, "minute"], [1, "second"]].reduce((o, [u, w]) => { const n = Math.floor(sec / u); sec -= n * u; if (n) o.push(`${n} ${w}${n === 1 ? "" : "s"}`); return o; }, []).join(" ");
// a countdown's value: "17 days 06:12:09", under a day "6:12:09"
const cdLeft = (ms) => {
  const sec = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(sec / 86400), r = sec % 86400;
  const h = Math.floor(r / 3600), m = Math.floor((r % 3600) / 60), s = r % 60, p = (x) => String(x).padStart(2, "0");
  return d ? `${d.toLocaleString("en-US")} ${d === 1 ? "day" : "days"} ${p(h)}:${p(m)}:${p(s)}` : `${h}:${p(m)}:${p(s)}`;
};
const timers = (q, nowMs = Date.now()) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/\s+/g, " ");
  let m, sec;
  if (/^(?:(?:online|start|start a|open)(?: an?)? )?stop ?watch(?: online)?$/.test(s)) return { kind: "timer", t: "watch", label: "Stopwatch", src: "", value: "0:00.0" };
  // timer: "timer", "timer 5 minutes", "set a timer for 10 min", "5 minute timer", "countdown 90 seconds"
  if (/^(?:(?:online|set an?|start an?|set|start) )?(?:countdown )?timer(?: online)?$/.test(s)) sec = 300;
  else if ((m = /^(?:(?:set|start)(?: an?)? )?(?:countdown )?(?:timer|countdown)(?: for)? (.+)$/.exec(s)) || (m = /^(?:set (?:an? )?)?(.+?) (?:countdown )?timer$/.exec(s))) sec = tmDur(m[1].replace(/^(\d+)-/, "$1 "));
  if (sec) return { kind: "timer", t: "timer", sec, label: "Timer", src: tmSay(sec), value: tmClock(sec) };
  // countdown to a day: "countdown to jan 1", "countdown to christmas", "new year countdown" (local midnight of that day)
  if ((m = /^(?:countdown|count down|time left|how long) (?:to|until|till|til) (.+)$/.exec(s)) || (m = /^(.+?) count ?down$/.exec(s))) {
    const now = new Date(nowMs), p = parseDay(m[1].replace(/^the /, ""), now);
    if (!p || isNaN(p.d)) return null;
    if (!p.y && p.d.getTime() <= nowMs) p.d = p.f ? p.f(now.getFullYear() + 1) : new Date(p.d.getFullYear() + 1, p.d.getMonth(), p.d.getDate());
    const at = new Date(p.d.getFullYear(), p.d.getMonth(), p.d.getDate()).getTime();
    if (at <= nowMs) return null;
    return { kind: "timer", t: "count", at, label: `Countdown to ${p.name || p.d.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`, src: "", value: cdLeft(at - nowMs), detail: `${longDate(p.d)} · 12:00 AM your time` };
  }
  // metronome: "metronome", "metronome 120", "metronome 90 bpm", "120 bpm metronome" (20 to 300 beats a minute)
  if ((m = /^(?:online )?metronome(?: online)?(?:(?: at)? (\d{2,3})(?: ?bpm)?)?$/.exec(s)) || (m = /^(\d{2,3}) ?bpm metronome$/.exec(s))) {
    const bpm = m[1] ? +m[1] : 100;
    if (bpm < 20 || bpm > 300) return null;
    return { kind: "timer", t: "metro", bpm, label: "Metronome", src: "4/4", value: `${bpm} BPM` };
  }
  return null;
};

return { pslParse, regDomain, shortTarget, arxivId, ytVid, docKey, titleKey, deduper, dedupe, namedSites, listCtx, navName, navDist, shapeOf, filterSite, onlyLine, onlyQuery, acctOf, planPage, txtFold, txtWords, copyKey, sameCopy, vidWords, contentAsk, vidSimilar, unblockText, seoSigns, seoSure, seoVerdict, betaGrid, betaAbove, betaGreater, betaDraw, median, quantile, PAYWALL_SITES, paywalled, cutStamp, cleanSnippet, joinBroken, tidyText, dateLabel, shortCount, commentCut, commentAny, commentLabel, sciBits, dayDiff, relDate, pubStamp, ageShort, ageLong, cmuCourse, SCHOLAR, tabLow, kindHost, DICT_SITE, DICT_TITLE, dictAsk, dictOff, minusOf, qPlus, minusHit, relWords, relIdent, matchShare, qOnly, namesIt, relJudgeable, relCore, related, mediaWeak, MEDIA_WEAK, mediaWeakFold, topicOf, mainTopic, relThin, relPair, redditTitle, fixQuotes, tidyTitle, FLAG_CATS, FLAG_KINDS, fmtShares, boxWorth, blockPick, boxSpot, boxAt, blockGo, threadKey, forumsAsked, blockShare, prodShow, resultsSubject, cardOff, aiSize, fmtNum, calc, balance, cvUnits, convert, ovenGas, paperSize, tireSize, percent, dateMath, fltUrl, pattern, cvCurrencies, currency, TZ_LIST, tzConvert, clockAnswer, uuidAnswer, toolLink, eolQuery, eolAnswer, WD_PROP, wdQuery, wdAnswer, cmuAgg, cmuAnswer, sportsAnswer, wxCond, wxFahr, wxAnswer, stkQuery, stkNum, stkVol, stkChg, stkAnswer, kpSongAsk, kpQuery, kpMatch, kpAgree, kpFromResults, GLANCE_ROWS, CARD_KINDS, PRODUCT_SPECS, KIND_ALIAS, cardKind, askedField, kindFacts, glanceFacts, shortWhat, GLANCE_SHORT, glanceExtra, glanceTwo, glanceClean, CARD_MUST, cardAsks, glanceKind, SNIP_CUT, cardGood, vsQuery, CMP_BETTER, kpCompare, prodCompare, songAct, svcLinks, kpTrust, kpGlance, prodGlance, srcGlance, ldGlance, PIC_KINDS, PIC_GROUP, picShape, picOn, picScores, picLines, picButtons, picFill, priceFill, FACT_ROWS, FACT_OWN, factKind, factRows, meanWords, prim, chipText, meaningSwitch, sameMeaning, meaningTyped, MEAN_OTHER_TEXT, meanOther, meanLead, meaningRow, visualQ, deeplUrl, answer, QA_LEAD, qaAbout, PRED_N, predClass, predPick, dictQuery, pkgQuery, pkgAnswer, fltQuery, fltAnswer, recipesAnswer, dictAnswer, FOOD_NUT, FOOD_NUT_NUMS, foodQuery, foodAnswer, chance, isoWeek, sunLon, moonLon, diwali, calLocal, calQuery, tzCity, calAnswer, mcToRoman, mcWords, moreCalc, cstQuery, cstAnswer, devTools, SNIP_TYPES, snipTypeOf, wxQuery, snipWord, UF_DAY, ufAbout, cardUseful, tmDur, tmClock, tmSay, cdLeft, timers };
})();
// ----- page/01-base.js: bridge to the server, search identity, title cleaning helpers -----
// Every plugin request goes through degoog's command address: iPhone content blockers reject /api/plugin/ addresses
const bridgeReq = (route, params, body) => {
  const qs = new URLSearchParams(params);
  if (body !== undefined) qs.set("__body", body);
  const payload = JSON.stringify({ query: `!cleantitles bridge ${route} ${qs}` });
  // Always POST: on iPhone the GET form failed ("Load failed") while POST got through.
  // keepalive has a 64 KB limit on what is actually sent (encoded, often 2-3x the body): over it the browser refuses
  return fetch("/api/command", { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, cache: "no-store", ...(body !== undefined && payload.length < 60000 ? { keepalive: true } : {}) });
};
const bridgeOut = (j) => {
  if (!j || typeof j.html !== "string") return null;
  const t = document.createElement("textarea");
  t.innerHTML = j.html;
  try { return JSON.parse(t.value); } catch { return null; }
};
const bridge = (route, params = {}, body) => bridgeReq(route, params, body).then((r) => (r.ok ? r.json() : null)).then(bridgeOut);
// Personalized results (M1, Settings; default off), as the server last said (ct-show, page/08). Off: nothing about
// your searches is kept in this browser past the open tab (KEEP = sessionStorage), and what earlier versions kept
// is deleted; on: localStorage, and the recorder (page/03) sends the results you open to your server.
const PERS = (() => { try { return !!(JSON.parse(localStorage.getItem("ct-show") || "null") || {}).pers; } catch { return false; } })();
const KEEP = (() => { try { return PERS ? localStorage : sessionStorage; } catch { return null; } })() || { getItem: () => null, setItem() {}, removeItem() {} };
if (!PERS) try { for (const k of ["ct-newsy", "ct-visual", "ct-qvs"]) localStorage.removeItem(k); } catch {}
// M2b: this tab's searches, oldest first (sessionStorage: dies with the tab, nothing sent anywhere but the meaning
// ask below, kept by the server nowhere). tabPrev() = the ones before the current search, newest first.
const TABQ = "ct-tabq";
const tabQs = () => { try { const a = JSON.parse(sessionStorage.getItem(TABQ) || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };
const tabAdd = (q) => {
  const s = String(q || "").trim();
  if (!s || s.startsWith("!")) return;
  const a = tabQs().filter((x) => x.toLowerCase() !== s.toLowerCase());
  a.push(s.slice(0, 200));
  try { sessionStorage.setItem(TABQ, JSON.stringify(a.slice(-16))); } catch {}
};
const tabPrev = (q) => { const s = String(q || "").trim().toLowerCase(), a = tabQs(); if (a.length && a[a.length - 1].toLowerCase() === s) a.pop(); return a.reverse(); };
// Other plugins' requests (AI Summary...) that the iPhone's content blocker stops are sent again through the bridge
const _fetch0 = window.fetch.bind(window);
// Searches the page makes in the background (People also ask answers, the Forums/News/Images blocks): marked, so the
// early listener (inline.js) never takes one for a new search of yours. v155 ⚑: each People also ask answer cleared
// this search's AI verdicts, and the snippet picked again later fell back to the word rule's (worse) sentence.
const BG = { headers: { "X-CT-BG": "1" } };
// The answer AI's verdicts ride along in degoog's own search answers (ctRel per result, ctBest = its best sentence):
// read here, before degoog draws the results, so relevance and the featured snippet use them in the same pass
const AIW = globalThis.__ctAIW || (globalThis.__ctAIW = new Map());
const PUBW = globalThis.__ctPUBW || (globalThis.__ctPUBW = new Map()); // doi.org result -> publisher site (server: doi.org's redirect)
const aiKey = (u) => { try { const x = new URL(u, location.href); return (x.host.replace(/^www\./, "") + x.pathname.replace(/\/$/, "") + x.search).toLowerCase(); } catch { return String(u || ""); } };
// v238 ⚑ (1796796725414 "pictures take long to load", the image half of task 40): the Images tab's answer is read as it
// arrives, before degoog draws the grid. The first screen's thumbnails start downloading now at high priority (the
// grid's own <img> then finds them in the browser's cache) and the image AI is asked for every picture's score now, so
// the cards' wait for their score (page/03 visFlush, up to 0.9 s) is mostly over by the time they're drawn.
const mediaEarly = (j) => {
  if (!j || !Array.isArray(j.results)) return;
  const rs = j.results.filter((x) => x && x.thumbnail);
  for (const x of rs.slice(0, 18)) { const im = new Image(); im.fetchPriority = "high"; im.decoding = "async"; im.src = x.thumbnail; }
  if (typeof VISON !== "undefined" && VISON) { visKey(); const u = [...new Set(rs.slice(0, 40).map((x) => origOf(x.thumbnail)).filter((x) => x && !VS.p.has(x) && !VS.w.has(x)))]; if (u.length) visAsk(curQ(), u); }
};
window.fetch = async (input, init) => {
  let path = "", search = false, media = false;
  try {
    const u = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    if (u.origin === location.origin && u.pathname.startsWith("/api/plugin/")) path = u.pathname + u.search;
    if (u.origin === location.origin && u.pathname === "/api/search" && u.searchParams.get("type") === "images") media = true;
    if (u.origin === location.origin && u.pathname === "/api/search" && !/^(images|videos)$/.test(u.searchParams.get("type") || "")) search = true;
  } catch {}
  // a background search for another question (People also ask): its verdicts are not about your results (v155)
  if (search && init === BG) { try { if ((new URL(typeof input === "string" ? input : input.url, location.href).searchParams.get("q") || "").trim().toLowerCase() !== curQ().trim().toLowerCase()) return _fetch0(input, init); } catch {} }
  if (search && !globalThis.__ctEarly) { // (the early listener in <head> already reads these: v108)
    const r = await fetchB(input, init);
    try {
      if (r.ok) {
        const j = await r.clone().json();
        if (j && (j.ctAi || j.ctPub) && Array.isArray(j.results)) for (const x of j.results) if (x && x.url) {
          if (typeof x.ctRel === "number") AIW.set(aiKey(x.url), { p: x.ctRel, best: x.ctBest || null });
          if (x.ctMiss) (globalThis.__ctMISSW ||= new Map()).set(aiKey(x.url), String(x.ctMiss)); // task 226 (inline.js reads it first)
          if (x.ctPub) PUBW.set(aiKey(x.url), String(x.ctPub) + (x.ctFav ? `\n${x.ctFav}` : ""));
        }
        if (AIW.size > 3000) for (const k of [...AIW.keys()].slice(0, 1000)) AIW.delete(k);
      }
    } catch {}
    return r;
  }
  if (!path && media && init !== BG) return fetchB(input, init).then((r) => { if (r.ok) r.clone().json().then(mediaEarly, () => {}); return r; });
  if (!path) return fetchB(input, init); // a background ask for this search too: back/forward reuses it (task 344.6)
  try { return await _fetch0(input, init); }
  catch (e) {
    const o = init || {}, method = String(o.method || (input && input.method) || "GET").toUpperCase();
    if (o.body != null && typeof o.body !== "string") throw e;
    const h = o.headers || {}, type = (typeof h.get === "function" ? h.get("Content-Type") : h["Content-Type"] || h["content-type"]) || "";
    const j = await bridge("relay", {}, JSON.stringify({ path, method, body: o.body, type })).catch(() => null);
    if (!j || typeof j.text !== "string") throw e;
    return new Response(j.text, { status: j.status || 200, headers: { "Content-Type": j.type || "text/plain" } });
  }
};
// One look for everything the plugin adds: it enters with degoog's own result fade (once, not again when
// re-attached after a redraw), and lines that sit above results start exactly where the results' text starts
// Browser history: degoog's endless scroll rewrites the address with &loaded=2, 3, … as pages load, and Firefox-
// based browsers (Zen) record each rewrite as another history entry for the same search. Same search -> the address
// stays as it is; history.state still carries the page count, which back/forward restore from.
try {
  const rs = history.replaceState.bind(history);
  history.replaceState = function (st, t, url) {
    try {
      if (url != null) {
        const n = new URL(url, location.href), c = new URL(location.href);
        const strip = (u) => { const p = new URLSearchParams(u.search); p.delete("loaded"); return `${u.pathname}?${p}`; };
        if (n.origin === c.origin && strip(n) === strip(c)) return rs(st, t);
      }
    } catch {}
    return rs(st, t, url);
  };
} catch {}
// n: its place among what arrives together (custom.css ctEnter: 20 ms apart, the 9th and later together)
const fadeIn = (e, n = 0) => { if (n) e.style.setProperty("--ct-d", `${Math.min(n, 8) * 20}ms`); e.classList.add("ct-in"); e.addEventListener("animationend", () => { e.classList.remove("ct-in"); e.style.removeProperty("--ct-d"); }, { once: true }); return e; };
// A sideways row of chips (meanings, related searches; v210 NEXT task 13b: chips ran off the right edge cut mid-word with
// no sign of more): the side that has more fades out (classes ct-edge-l / ct-edge-r, a CSS mask). The mouse wheel is
// 10-panels' sideRow handler (audit B10: a second wheel handler here moved the row twice as far, reproduced headless).
const edgeRow = (row) => {
  if (!row || row._edge) return row;
  row._edge = true;
  const upd = () => { const max = row.scrollWidth - row.clientWidth; row.classList.toggle("ct-edge-l", row.scrollLeft > 2); row.classList.toggle("ct-edge-r", max > 2 && row.scrollLeft < max - 2); };
  row.addEventListener("scroll", upd, { passive: true });
  try { new ResizeObserver(upd).observe(row); } catch {}
  requestAnimationFrame(upd);
  return row;
};
// One icon per site across the page: the first favicon seen for a host is used for every later result from it
const FAVS = new Map();
const favOf = (h, f) => { if (!f) return FAVS.get(h) || ""; if (!FAVS.has(h)) FAVS.set(h, f); return FAVS.get(h); };
// v238 ⚑ (1796807093096, 1796807147982: on phone Images the line sat at the screen edge while pictures loaded, then
// moved): ONE fixed place on every tab, taken from the tab row, which is there before any result, so the line never
// waits for (or follows) what loads under it. v262 ⚑ (1796874833856: "wouldnt aligned be better?"): the place is the
// first tab's BOX edge, not its label text (on phones the label sits 16 px inside its box, so the line stood 16 px in
// from the results); on PC that box is pulled 1rem left of the column (custom.css), so it clamps to the line's own
// column edge, where the results start. A sideways-scrolled tab row doesn't move it (its scroll is added back).
const lineUp = () => {
  const fix = document.getElementById("ct-fix"), tabs = document.getElementById("results-tabs");
  if (!fix || !tabs) return;
  const lab = [...tabs.querySelectorAll(".results-tab")].find((t) => t.getClientRects().length);
  if (!lab) return;
  // Measured from the box's own left edge, so whatever wraps it (main's padding, theme margins) can't add to it
  const x = Math.max(0, Math.round(lab.getBoundingClientRect().left + (tabs.scrollLeft || 0) - fix.getBoundingClientRect().left));
  if (Number.isFinite(x) && x < 80 && fix.style.getPropertyValue("--ct-x") !== `${x}px`) fix.style.setProperty("--ct-x", `${x}px`);
};
addEventListener("resize", () => requestAnimationFrame(lineUp), { passive: true });
// Same search even if degoog tidied the address (e.g. dropped a #) meanwhile
// Which search a page address is, ignoring what endless scroll adds while you scroll (&loaded=2) and any #
const urlId = (h) => { try { const u = new URL(h); u.hash = ""; u.searchParams.delete("loaded"); return u.toString(); } catch { return String(h).split("#")[0]; } };
// Each time degoog starts drawing a list (a search, a tab, a page; also back/forward, and the same search again) is its
// own search here, even at an address seen before: Web -> News -> Web -> News used to find News's results already
// "seen" from its first visit and hid them all as copies (no results after switching tabs). degoog marks its own
// history entries {degoog: true, query, type, page}: every new entry it pushes is a new search; a rewrite of the
// entry is one only when the query or page changed (endless scroll and a command's settled type keep both; the first
// load's rewrite only records it, so work started for that first search stays its own). Overlays (picture preview)
// push entries without the mark, so they never start a new search.
let SG = 0, SGk = "";
const sgKey = (st) => (st && st.degoog ? `${st.query}\u0001${st.page || 1}` : null);
for (const m of ["pushState", "replaceState"]) {
  const o = history[m];
  if (typeof o !== "function") continue;
  history[m] = function (st, ...rest) {
    const r = o.call(this, st, ...rest), k = sgKey(st);
    // endless scroll's rewrite (it carries loaded: N) is the same search even if it names it differently: a new search
    // there cleared every box, card and fold the page had drawn above the new page (v90)
    if (k !== null) { if (m === "pushState" || (SGk && k !== SGk && !(st.loaded > 0))) SG++; SGk = k; }
    return r;
  };
}
addEventListener("popstate", (e) => { SG++; SGk = sgKey(e.state) || ""; }, true);
// Task 140 (c) ⚑ (settings, then back, landed on the home page): degoog's Settings back arrow returns to the search
// stored under degoog-settings-return, which degoog writes only when its gear LINK is clicked; any other way into
// Settings (a keyboard shortcut, a typed address, a menu) stored nothing, so back went home. The results page now
// keeps that entry current itself (each address change); any other page but Settings drops it, so back from Settings
// still goes home when you came from home.
const SET_RET = "degoog-settings-return";
const settingsRet = () => {
  try {
    const p = location.pathname;
    if (/\/settings(?:\/|$)/.test(p)) return;
    if (/\/search$/.test(p) && (new URLSearchParams(location.search).get("q") || (history.state && history.state.degoog))) {
      const sp = new URLSearchParams(location.search); sp.delete("loaded");
      sessionStorage.setItem(SET_RET, `${p}${sp.toString() ? `?${sp}` : ""}`);
    } else sessionStorage.removeItem(SET_RET);
  } catch {}
};
for (const m of ["pushState", "replaceState"]) { const o = history[m]; if (typeof o === "function") history[m] = function (...a) { const r = o.apply(this, a); settingsRet(); return r; }; }
addEventListener("popstate", settingsRet); addEventListener("pageshow", settingsRet); settingsRet();
const searchId = () => `${urlId(location.href)}|${SG}`;
// A search id as an address (without its "|counter"): parsing the id itself read q as "python|0" (v105 fix)
const keyURL = (k) => new URL(String(k).replace(/\|\d+$/, ""));
const sameSearch = (k) => searchId() === k;
// Same-shape results (spec 8): the search names a type of result (pdf, reddit, docs, recipe, video…) or a site to
// filter by: a plain list of that type, with no boxes, rows, panels, People also ask or AI on top.
const qRaw = () => { try { return new URL(location.href).searchParams.get("q") || ""; } catch { return ""; } };
const curQ = () => qRaw().trim();
// ONE result-URL read (data attr set by the server, else the title link)
// Page number of a results key or address (default: this page's); 1 when absent or unreadable (audit U8)
// A result address's site, one strip rule everywhere: www., m. (mobile) and old. are the same site (audit U14/U8)
const hostOf = (u) => { try { return (u instanceof URL ? u : new URL(u)).hostname.toLowerCase().replace(/^(?:www|m|old)\./, ""); } catch { return ""; } };
// This search with other words (and extra address fields), from this page or a results key: the page number and
// the spelling-fix markers go (audit U4/U8)
const goTo = (text, extra, base = location.href) => {
  const u = keyURL(base);
  u.searchParams.set("q", text);
  for (const k of ["page", "ct_from", "ct_keep", "ct_acc", "ct_rel"]) u.searchParams.delete(k);
  for (const [k, v] of Object.entries(extra || {})) u.searchParams.set(k, v);
  return u.toString();
};
// Task 344.5 (Alex 2026-12-30: "the pills shouldnt disappear while loading"; SPEC.md "Meanings, and loading"): ONE
// way every button of ours that means "this search with other words" switches: in place, through degoog's own search
// start, as a tab does. A new history entry marked as degoog marks its own, then the event degoog's back button listens
// to, so degoog runs the search exactly as for back/forward (its address, search id, early asks; the bar, tabs and pills
// are never redrawn, only the area below them). A click with a modifier key (new tab, new window) or an address degoog
// would rewrite (ct_ fields such as Search instead's ct_keep) is a real page change: false, the caller goes on.
const goSearch = (to, e) => {
  if (e && (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return false;
  let u; try { u = new URL(to, location.href); } catch { return false; }
  const q = u.searchParams.get("q") || "";
  if (u.origin !== location.origin || u.pathname !== location.pathname || !q.trim() || [...u.searchParams.keys()].some((k) => /^ct_/.test(k))) return false;
  const st = { degoog: true, query: q, type: u.searchParams.get("type") || "web", page: 1 };
  if (e) e.preventDefault();
  try { history.pushState(st, "", u.pathname + u.search); const pe = new PopStateEvent("popstate", { state: st }); if (pe.state !== st) Object.defineProperty(pe, "state", { value: st }); dispatchEvent(pe); } catch { return false; }
  loadingNow(st.type);
  return true;
};
// Task 344.6 (test/headless/controls.cjs presses every control): ONE "loading" for every press that starts a search
// (goSearch above, a tab, degoog's own search bar). degoog draws its placeholder after its own short waits: until then
// the old search's results and box would show under the new address. The same placeholder now, in the shape the tab
// draws (page/07 skel shapes it before the paint); degoog's replaces it. sg = SG at the press: a start degoog never takes
// (SG still the same after ms) puts back what was there, so a press degoog ignores never leaves only grey shapes.
const loadingNow = (type, sg, ms = 2500) => {
  const list = document.getElementById("results-list");
  if (!list || list.querySelector(".skeleton-results, .skeleton-image-grid")) return;
  const g = document.getElementById("at-a-glance"), was = [...list.childNodes], gw = g ? [...g.childNodes] : [];
  if (g) g.replaceChildren();
  const sk = document.createElement("div");
  sk.className = /images/.test(type || "") ? "skeleton-image-grid" : "skeleton-results";
  list.replaceChildren(sk);
  if (sg !== undefined) setTimeout(() => { if (SG === sg && list.firstChild === sk && sk.isConnected) { list.replaceChildren(...was); if (g) g.replaceChildren(...gw); } }, ms);
};
// degoog's own search bar (its button, Enter): the same loading in the next frame
const barGo = () => { const i = document.getElementById("results-search-input"); if (i && i.value.trim()) loadingNow(curType(), SG); };
document.addEventListener("click", (e) => { if (e.target && e.target.closest && e.target.closest("#results-search-btn")) barGo(); }, true);
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing && e.target && e.target.id === "results-search-input") barGo(); }, true);
// Back/forward to a search this page has just shown: its results come from memory, not another request (task 344.5:
// "going back to something just opened is instant"). Only a real (browser) back/forward, never our own switch above.
const BACKC = new Map();
let backAt = -1e9;
addEventListener("popstate", (e) => { if (e.isTrusted) backAt = performance.now(); }, true);
const backKey = (input, init) => {
  try {
    if (String((init && init.method) || (input && input.method) || "GET").toUpperCase() !== "GET") return "";
    const u = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    return u.origin === location.origin && /^\/api\/(?:search|tab-search)(?:\/stream)?$/.test(u.pathname) ? u.pathname + u.search : "";
  } catch { return ""; }
};
const fetchB = (input, init) => {
  const k = backKey(input, init);
  if (!k) return _fetch0(input, init);
  const c = BACKC.get(k);
  if (c && performance.now() - backAt < 3000) return Promise.resolve(new Response(c.t, { status: 200, headers: { "Content-Type": c.ty } }));
  return _fetch0(input, init).then((r) => {
    if (r.ok) r.clone().text().then((t) => { BACKC.delete(k); BACKC.set(k, { t, ty: r.headers.get("Content-Type") || "application/json" }); if (BACKC.size > 12) BACKC.delete(BACKC.keys().next().value); }, () => {});
    return r;
  });
};
// f in idle time, at the latest after ms; late = the wait where the browser has no idle callback (audit U8)
const idle = (f, ms = 1500, late = 50) => (typeof requestIdleCallback === "function" ? requestIdleCallback(f, { timeout: ms }) : setTimeout(f, late));
const pageOf = (k = location.href) => { try { return Number(keyURL(k).searchParams.get("page") || 1) || 1; } catch { return 1; } };
// One click listener for the page's own buttons (audit U26): onClick(selector, fn) calls fn(e, el) with the
// clicked element's closest match, in the order the handlers were added
const CLICKS = [];
const onClick = (sel, fn) => { CLICKS.push([sel, fn]); };
document.addEventListener("click", (e) => {
  const t = e.target && e.target.closest ? e.target : null;
  if (t) for (const [sel, fn] of CLICKS) { const el = t.closest(sel); if (el) fn(e, el); }
});
const resultUrl = (el) => (el && (el.dataset.resultUrl || el.querySelector?.("a.result-title")?.href)) || "";
const shaped = (q = curQ()) => SHOW.plain !== false && !!(CT.shapeOf(q) || CT.filterSite(q) || /(?:^|\s)site:\S/i.test(q));


// clean-titles: ONE pass per new result, run before the browser draws it (no timers, no re-scans).
// Network work (HD thumbnails, missing video descriptions) only starts for results near the screen.

// Leftover endings like " | Section | The Guardian" or " - Seoul Economic Daily", even when the site name
// doesn't match the address. " - " endings only go when they look like a name (short, capitalised, no numbers)
const SMALL = /^(of|the|and|for|on|in|at|de|la|le|du|&)$/i;
const nameLike = (s) => s.length <= 32 && !/\d/.test(s) && s.split(/\s+/).length <= 4 && s.split(/\s+/).every((w) => /^[A-Z&]/.test(w) || SMALL.test(w));
const stripTail = (t) => {
  for (let i = 0; i < 3; i++) {
    const m = /^(.+)\s+([|–—·-])\s+([^|–—·]+)$/.exec(t);
    if (!m) break;
    const head = m[1].trim(), tail = m[3].trim();
    if (m[2] === "|" ? tail.length <= 40 && head.length >= 12 : nameLike(tail) && head.length >= 20) t = head;
    else break;
  }
  return t;
};

const cleanTitle0 = (raw, href) => {
  try {
    const title = String(raw ?? "").replace(/\s+/g, " ").trim();
    if (!title) return raw;
    let host = "";
    host = hostOf(href);
    let t = title.replace(/\s*[|–—·-]\s*(\.\.\.|…)$/, "").trim() || title;
    if (/(^|\.)(reddit\.com|redd\.it)$/.test(host)) {
      // one Reddit rule for every tab (CT.redditTitle, task 140 (b)): "T : r/x" on result rows
      const r = CT.redditTitle(t);
      if (!r.title) return title;
      const out = r.sub ? `${r.title} : r/${r.sub}` : r.title;
      return out.length >= 6 ? out : title;
    }
    const seps = /\s+[|–—·]\s+|\s+-\s+/;
    let parts = t.split(seps);
    const SE = /(^|\.)(stackexchange\.com|stackoverflow\.com|superuser\.com|serverfault\.com|askubuntu\.com|mathoverflow\.net)$/;
    if (SE.test(host) && parts.length >= 2) {
      const siteLike = /stack ?exchange|stack ?overflow|super ?user|server ?fault|ask ?ubuntu|mathoverflow/i;
      if (siteLike.test(parts[parts.length - 1])) parts = parts.slice(0, -1);
      if (parts.length >= 2 && parts[0].length <= 40) parts = parts.slice(1);
      const out = parts.join(" - ").trim();
      return out.length >= 8 ? out : title;
    }
    if (parts.length >= 2 && host) {
      const labels = host.split(".");
      let core = labels.length >= 2 ? labels[labels.length - 2] : labels[0];
      if (labels.length >= 3 && core.length <= 3) core = labels[labels.length - 3];
      const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
      const last = norm(parts[parts.length - 1]);
      const brandish = last.length >= 3 && (last.includes(core) || (core.includes(last) && last.length >= 4));
      if (brandish) {
        const out = parts.slice(0, -1).join(" - ").trim();
        if (out.length >= 12) return stripTail(out);
      }
    }
    return stripTail(t);
  } catch {
    return raw;
  }
};
// Every title anywhere (results, rows, boxes, cards) also gets spaces an engine broke into a token joined back, judged
// against the page's own address (CT.joinBroken: "r/ ProtonMail" -> "r/ProtonMail"), v125
const cleanTitle = (raw, href) => { const o = cleanTitle0(raw, href); return typeof o === "string" ? CT.fixQuotes(CT.joinBroken(o, href)) : o; };

let href = "", qMeant = "", webTab = true, wantsDict = true, qWords = [], qIdent = false;
const readQuery = () => {
  // task 163: judged by the search as meant, once the results say what that is
  const mq = meantQ(qRaw());
  if (location.href === href && mq === qMeant) return;
  href = location.href; qMeant = mq;
  try { qIdent = CT.relIdent(new URL(href).searchParams.get("q") || ""); } catch { qIdent = false; }
  try { webTab = !new URL(href).searchParams.get("type"); } catch { webTab = true; }
  try { qWords = CT.relWords(mq); } catch { qWords = []; }
  // v216 (task 17): one rule with the server (core dictAsk); a one-word search doesn't count as asking (v210)
  try { wantsDict = CT.dictAsk(new URL(href).searchParams.get("q") || ""); } catch { wantsDict = true; }
};
// Dictionary pages on a search that doesn't ask about the word: DROPPED, never folded (v216, task 17; SPEC.md
// Dictionary-like things). The server drops them already (server/11); this catches anything that reached the page another way
const junk = (el) => {
  const a = el.querySelector("a.result-title");
  if (!a || wantsDict) return false;
  let q = "";
  try { q = new URL(href).searchParams.get("q") || ""; } catch {}
  return CT.dictOff(q, resultUrl(el), a.textContent || "");
};

// ----- page/02-list.js: list pass (Web): dedupe, site prefs, folds; tab/relevance passes; HD images; row() cleans one result -----
// ===== List pass (Web tab): dedupe -> site prefs -> 2 per site with folds, planned by core.js before paint =====
// Public suffix list: /public/ct/psl.<hash>.js, loaded with defer before this module, sets window.CT_PSL.
// If it failed to load, sites are whole host names (never a guessed suffix).
let PSL0;
const PSL = () => (PSL0 !== undefined ? PSL0 : (PSL0 = typeof window.CT_PSL === "string" && window.CT_PSL ? CT.pslParse(window.CT_PSL) : null));
// Parsed while the page waits for degoog's first results (idle time), not in the first results pass (~5-13 ms there)
idle(() => { try { PSL(); } catch {} });
// Hide per site: this browser's copy of your choices in degoog's lists ({domain: choice}), refreshed from the server on
// each page load. degoog already applied them on the server; the page hides those sites on later endless-scroll pages
// too. Task 88: stored Prefer/Lower entries are ignored (order is the server's alone).
const SITES_KEY = "ct-sites";
let SITES = {};
try { const c = JSON.parse(localStorage.getItem(SITES_KEY) || "null"); if (c && typeof c === "object") SITES = c; } catch {}
const saveSites = () => { try { localStorage.setItem(SITES_KEY, JSON.stringify(SITES)); } catch {} };
// Sites lowered by the anti-SEO checks ("auto" in the menu), and whether those checks are on (Settings)
// Also: will ai-summary answer (a model set, not off, "only for questions"?), so its spot is kept only when it will come
// and the currency rates for the answer card (fx: the ECB's, plus ExchangeRate-API's as fx.o for the rest, task 331)
let SITES_AUTO = [], SEO_ON = false, AI_ON = { on: false }, FX = null, FOLD = null, WEAK = null;
try { const c = JSON.parse(localStorage.getItem("ct-sites-auto") || "null"); if (c && Array.isArray(c.auto)) { SITES_AUTO = c.auto; SEO_ON = !!c.seo; if (c.ai) AI_ON = c.ai; if (c.fx && (c.fx.rates || c.fx.o)) FX = c.fx; if (typeof c.fold === "number") FOLD = c.fold; if (typeof c.weak === "number") WEAK = c.weak; } } catch {}
const takeSites = (j) => {
  if (!j || !j.sites || typeof j.sites !== "object") return;
  SITES = j.sites; saveSites();
  SITES_AUTO = Array.isArray(j.auto) ? j.auto : []; SEO_ON = !!j.seo; AI_ON = j.ai && typeof j.ai === "object" ? j.ai : { on: false };
  if (j.fx && (j.fx.rates || j.fx.o)) FX = j.fx;
  FOLD = typeof j.fold === "number" ? j.fold : null; // v185: the fold line from the eval
  WEAK = typeof j.weak === "number" ? j.weak : null; // task 161: under it = a weak score, a sign only
  try { localStorage.setItem("ct-sites-auto", JSON.stringify({ auto: SITES_AUTO, seo: SEO_ON, ai: AI_ON, fx: FX, fold: FOLD, weak: WEAK })); } catch {}
};
bridge("sites", {}).then(takeSites).catch(() => {});
// Only whole-site entries count here (a line for one subdomain is left to degoog's own filter)
const sitePrefs = () => { const o = {}; for (const [d, v] of Object.entries(SITES)) if (v === "hide" && siteOf(d) === d) o[d] = v; return o; };
const planned = new WeakSet();
let LP = null;
// News / Science / Forums: off-kind results (core tabLow) move to the end of the batch degoog just inserted, before
// paint; the same title twice from one site shows once. Web keeps everything (listPass does its own ordering).
const tabPlanned = new WeakSet();
let TP = { key: "", seen: new Map(), titles: new Map() };
const tabPass = () => {
  if (webTab) return;
  let tab = "";
  try { const t = new URL(location.href).searchParams.get("type") || ""; tab = /news/.test(t) ? "news" : /science/.test(t) ? "science" : /forum/.test(t) ? "forums" : ""; } catch {}
  if (!tab) return;
  const list = document.getElementById("results-list");
  if (!list) return;
  const fresh = [...list.children].filter((el) => el.classList.contains("result-item") && !tabPlanned.has(el));
  if (!fresh.length) return;
  const key = searchId();
  // titles: host|title -> the element showing it. v258 (task 50, ⚑ 1796781129661: "everything disappeared for a sec ...
  // absolutely blank results"): degoog drawing the same search's results again (new elements) found every title
  // "already shown" by the elements it had just removed and hid them all. A copy is only a copy of one still on the page.
  if (TP.key !== key) TP = { key, seen: new Map(), titles: new Map() };
  const low = [];
  for (const el of fresh) {
    tabPlanned.add(el);
    if (el.style.display === "none") continue;
    const a = el.querySelector("a.result-title");
    if (!a) continue;
    let h = "";
    h = hostOf(resultUrl(el));
    const t = (a.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    const was = TP.titles.get(`${h}|${t}`);
    if (was && was !== el && was.isConnected) { el.style.display = "none"; el.dataset.ctDup = "1"; continue; }
    TP.titles.set(`${h}|${t}`, el);
    // Off-kind for this tab, or about something else entirely (no word of the search anywhere in it): moves down
    if (CT.tabLow(tab, h, a.textContent, TP.seen)) low.push(el);
  }
  const last = fresh[fresh.length - 1];
  if (low.length && low.length < fresh.length) { let at = last; for (const el of low) { if (el !== at) at.after(el); at = el; } }
};
// One folded row, at the very bottom (v199; SPEC.md Results and folding, the user: "it would be at the bottom of the page
// and would only show if there were too few results"). Folded results (off-topic: ctUnrel; duplicates: ctDup) stay
// hidden where they ranked; no row mid-list or per batch. The row "N folded · off-topic, duplicates" goes at the very
// end once endless scroll truly ran out: on list tabs degoog removes its "more" line (.degoog-infinite,
// infinite-scroll.tsx teardownInfinite: no next page, or the next page came back empty) and it stays gone 600 ms; on
// Images/Videos (mediaEnd) its sentinel sits in reach with no load running and no card has come for 1.5 s. One tap
// restores them in place; the row stays where it was on screen (the page is scrolled by what opened above it).
// st: { key, out: [elements], why: Map(el -> "u" | "d"), row, open, since }
// task 226: why "x" = it lacks what the search insists on; st.miss = what (the row says it: 'without "i luv argu"')
const ufNew = (key) => ({ key, out: [], why: new Map(), row: null, open: false, since: 0, lab: null, miss: new Set() });
const UF = ufNew("");
const ufFlag = (w) => (w === "d" ? "ctDup" : "ctUnrel");
const ufAdd = (st, els, why) => { const k = searchId(); if (st.key !== k) { st.row?.remove(); Object.assign(st, ufNew(k)); } for (const el of els) if (!st.why.has(el) && !el.dataset.ctHide) { st.why.set(el, why); st.out.push(el); } };
const ufRow = (st, cls) => {
  const row = mk("div", `ct-fold ct-fold-unrel ct-fold-end${cls ? " " + cls : ""}`);
  const b = mk("button", "ct-fold-b", "");
  b.type = "button"; b.setAttribute("aria-expanded", "false");
  row.append(b);
  st.lab = () => {
    const n = st.out.length, ks = ["x", "u", "d"].filter((w) => st.out.some((el) => st.why.get(el) === w)).map((w) => (w === "d" ? (n > 1 ? "duplicates" : "duplicate") : w === "x" ? [...st.miss].join(", ") : "off-topic"));
    const text = st.open ? `Hide ${n} folded` : `${n} folded · ${ks.join(", ")}`;
    // v221 (⚠ the page froze): lab runs in every DOM-change pass, so it writes ONLY when what it says changed. Writing
    // the same words again is itself a DOM change, which ran the pass again, forever (the browser's "page is slowing
    // down"). The rule for anything a pass redraws.
    if (b.firstChild && b.firstChild.textContent === text) return;
    b.replaceChildren(text, mk("span", st.open ? "ct-chev ct-chev-up" : "ct-chev", "⌄"));
    b.setAttribute("aria-expanded", String(st.open));
  };
  b.addEventListener("click", () => {
    const y0 = row.getBoundingClientRect().top;
    st.open = !st.open;
    st.out.forEach((el, n) => { const f = ufFlag(st.why.get(el)); if (st.open) { el.style.display = ""; delete el.dataset[f]; fadeIn(el, n); } else { el.style.display = "none"; el.dataset[f] = "1"; } });
    const dy = row.getBoundingClientRect().top - y0;
    if (dy) scrollBy(0, dy);
    st.lab();
  });
  st.lab();
  return row;
};
// List tabs (Web, Forums, News, Science): run in every pass and once more after the 600 ms wait
// how long the results must stay still before the folded row shows (a test sets CT_UF_MS, like CT_SLOT_MS)
const UF_MS = globalThis.CT_UF_MS || 600;
const ufCheck = () => {
  const key = searchId();
  if (UF.key !== key) { UF.row?.remove(); Object.assign(UF, ufNew(key)); }
  const list = document.getElementById("results-list");
  if (!list) return;
  if (!UF.open) UF.out = UF.out.filter((el) => el.isConnected && el.style.display === "none");
  if (!UF.out.length) { UF.row?.remove(); UF.row = null; return; }
  if (document.querySelector(".degoog-infinite")) { UF.since = 0; if (UF.row && !UF.open) { UF.row.remove(); UF.row = null; } return; }
  const now = performance.now();
  if (!UF.since) { UF.since = now; setTimeout(() => { try { ufCheck(); } catch {} }, UF_MS + 50); return; }
  if (now - UF.since < UF_MS) return;
  if (!UF.row) UF.row = ufRow(UF); else UF.lab();
  if (list.lastElementChild !== UF.row) list.append(UF.row);
};
// Relevance, one rule for every topic and tab (core related): a result that shows no sign of being about the
// search (none of its words, one engine only, not an identifier lookup's top 3) goes to the end of the batch it came
// in, hidden where it ranked and offered in the one row at the very bottom (ufCheck). Decided before paint; nothing is
// filtered by topic.
const relPlanned = new WeakSet();
// v185: the fold line comes from the eval (server/13 foldLine via /sites: the highest answer-AI score whose calibrated
// P(on topic) on TREC DL 2019 is <= 0.05, else the lowest calibrated block's top; status eval.rel.fold/lowOff). At or
// below it a result isn't about the search (the first result too, since v146); no line yet = the AI folds nothing.
// Task 189: -1 = the server found the page has what the search leaves out in words ("headphones without bluetooth":
// a Bluetooth pair; server/11 notFold): never about the search, whatever the line
const aiAbout = (p) => !(p < 0) && (FOLD == null || p > FOLD);
// v199 (relevance on every tab and box: off-topic pictures showed on searches they had nothing to do with, their
// titles sharing a word with the search): the same line for every box's items and every Images/Videos card. A set
// where it would drop more than half of the scored items isn't judged by it (the line was drawn on web pages; a
// picture's short title may score lower overall): those keep the word rule only.
const aiKeep = (xs, get) => { const sc = xs.filter((x) => typeof get(x) === "number"), low = sc.filter((x) => !aiAbout(get(x))); return low.length && low.length * 2 <= sc.length ? xs.filter((x) => !low.includes(x)) : xs; };
// Task 161: a weak score (under server/13 weakLine) folds nothing by itself: a right shop page can score that low
const aiWeak = (ai) => WEAK != null && !!ai && typeof ai.p === "number" && ai.p < WEAK;
// ok = results that passed so far; all = every result judged so far (mainTopic reads them)
const rpNew = (key) => ({ key, n: 0, ok: 0, rel: [], all: [], core: null, txt: [] });
let RP = rpNew("");
// Task 69 slice 10 (i; Alex 2026-12-10: same input -> same page): a first load whose reranker missed rankWait has no
// verdicts on the results (a reload reads them from the server's cache and folds). The page asks /rel once per search
// (the same run's scores, waited for fully); when they arrive the results are judged again with them, so the first
// load ends the way a reload draws it. Folds only more, never shows a folded result again.
const RL = { key: "" };
const relLate = (fresh) => {
  const key = searchId();
  if (RL.key === key || curType() !== "web" || fresh.some((el) => AIW.has(aiKey(resultUrl(el))))) return;
  RL.key = key;
  let q = ""; q = qRaw();
  if (!q || pageOf() > 1) return;
  bridge("rel", { q }).then((j) => {
    if (searchId() !== key || !j || !Array.isArray(j.r)) return;
    for (const [u, p] of j.r) if (typeof p === "number") AIW.set(aiKey(u), { p, best: null });
    RP = rpNew("");
    for (const el of document.querySelectorAll("#results-list > .result-item")) relPlanned.delete(el);
    safe("rel", relPass);
  }, () => {});
};
const relPass = () => {
  const list = document.getElementById("results-list");
  if (!list) return;
  const fresh = [...list.children].filter((el) => el.classList.contains("result-item") && !relPlanned.has(el));
  if (!fresh.length) return;
  const key = searchId();
  if (RP.key !== key) relLate(fresh);
  if (RP.key !== key) RP = rpNew(key);
  // Forums: every thread stays (the user, v142); its own fold is per community (forumPass)
  if (curType() === "forums") { fresh.forEach((el) => relPlanned.add(el)); return; }
  // Task 226 (task 159's exam): a result lacking what the search insists on (a quoted phrase, site:, a part code 3+
  // of the first 10 hold; server/11 exactFold, read by code, inline.js __ctMISSW) folds, and the row says what it
  // lacks. Only what THIS search insists on (the mark names a phrase, code or site: typed in it), and a batch never
  // folds all of its results.
  const MW = globalThis.__ctMISSW, tq = qRaw().toLowerCase();
  const mine = (m) => { const x = /^without (.+)$/.exec(m || ""), d = /^not on (.+)$/.exec(m || ""); return x ? tq.includes(x[1].toLowerCase()) : !!d && tq.includes(`site:${d[1]}`); };
  if (MW && MW.size) {
    const vis = fresh.filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped"));
    const xs = vis.filter((el) => mine(MW.get(aiKey(resultUrl(el)))));
    if (xs.length && xs.length < vis.length) {
      for (const el of xs) { relPlanned.add(el); el.style.display = "none"; el.dataset.ctUnrel = "1"; }
      ufAdd(UF, xs, "x");
      for (const el of xs) UF.miss.add(MW.get(aiKey(resultUrl(el))));
    }
  }
  // Words of the corrected search too, when degoog searched a typo fix ("Showing results for …")
  const fixQ = document.querySelector("#ct-fix a")?.textContent || "";
  const words = [...new Set([...qWords, ...CT.relWords(fixQ)])];
  let q0 = "";
  q0 = meantQ(qRaw());
  if (!CT.relJudgeable(q0)) { fresh.forEach((el) => relPlanned.add(el)); return; }
  // The search's core words: those most of the results share ("dbr12" for "using dbr 12 on a pole"). A result needs
  // one of them, even when it shares a common word ("using") or the answer AI gave it a weak yes
  // Built from every result of this search so far, not one batch, and again while it is still empty: a first batch
  // that was small or mostly off-topic left the core empty for the whole search, so later off-topic results were
  // judged by the answer AI alone, which says yes to nearly anything for a made-up word (v142 ⚑: ten "commercial
  // property insurance" results in the middle of a one-word search, none folded)
  // Task 295: a first batch under 5 is judged by what it has (core relCore: words all 3-4 hold; relPair: most of 2-4),
  // and both are asked again with each batch until 5 results are in. Only rows arriving now use them: a row already
  // shown never moves or goes.
  const grow = RP.txt.length < 5;
  if (grow || !RP.core || !RP.core.length) {
    for (const el of fresh) RP.txt.push(`${resultUrl(el)} ${el.querySelector("a.result-title")?.textContent || ""} ${el.querySelector(".result-snippet")?.textContent || ""}`);
    RP.core = CT.relCore(words, RP.txt);
  }
  // Task 288: a two-word name or term the results write together (core relPair): a page naming one of its words is thin
  if (grow || RP.pair === undefined) RP.pair = [CT.relPair(q0, RP.txt), fixQ ? CT.relPair(fixQ, RP.txt) : null];
  const [pair, pairFix] = RP.pair || [];
  const core = RP.core || [];
  let out = [];
  for (const el of fresh) {
    relPlanned.add(el);
    if (el.style.display === "none" || el.classList.contains("ct-grouped")) continue;
    const pos = RP.n++;
    const a = el.querySelector("a.result-title");
    if (!a) continue;
    const r = { title: a.textContent || "", snippet: el.querySelector(".result-snippet")?.textContent || "" };
    const anchor = el.nextElementSibling?.classList.contains("ct-fold"); // a fold's anchor stays put
    // A result must name the search (one of its words, or a corrected search's) to stay: the answer AI can only
    // fold more (at or below FOLD), never keep one that names nothing of the search, and neither can several engines
    // returning it (v142 ⚑, the user: "fold regardless": ten insurance results in a one-word search went through on
    // the AI's yes and on two engines each). Results that use other words for the same topic come back in the
    // second look below (topicOf), so synonyms stay.
    const ai = AIW.get(aiKey(resultUrl(el)));
    if (ai) r.ai = true;
    const txt = `${resultUrl(el)} ${r.title} ${r.snippet}`;
    const coreOk = CT.matchShare(core, txt) > 0;
    if (!coreOk) r.core = false;
    const named = CT.matchShare(words, txt) > 0 || (qIdent && pos < 3);
    // The first result is judged like every other (v146 ⚑: a "DID" medical page and a store's home page sat at the top
    // of a politics question and a made-up word, both scored ~0 by the answer AI); a batch never folds all its results
    // Task 161: a page on one word of a 3+ word search that the AI also scores low goes too, and shared topic words
    // don't bring it back (r.thin); task 288: also on one word of a two-word name the results write together
    r.weak = aiWeak(ai);
    r.not = !!ai && ai.p < 0; // task 189: shared topic words never bring it back
    r.thin = r.weak && !qIdent && CT.relThin(q0, txt, pair) && (!fixQ || CT.relThin(fixQ, txt, pairFix));
    RP.all.push(r);
    const ok = coreOk && named && (!ai || aiAbout(ai.p)) && !r.thin;
    if (ok) RP.ok++;
    if (anchor || ok) RP.rel.push(r);
    else out.push([el, r]);
  }
  // Second look: results that use other words for the same topic as the related ones stay (core topicOf)
  const failed = out;
  if (out.length) { const same = CT.topicOf(RP.rel, words); out = out.filter(([, r]) => r.thin || r.not || !same(r)); }
  const left = () => { const o = new Set(out.map(([el]) => el)); return fresh.filter((el) => !o.has(el) && el.style.display !== "none" && !el.classList.contains("ct-grouped")); };
  let shown = left();
  // Task 161: nothing passed (no result holds a joined or misspelled word the engine understood by itself), or this whole
  // batch failed: the words can't judge, so the results do. Off the topic most of them share AND scored low = folded;
  // no shared topic or no score = all stay
  if (out.length && (!RP.ok || !shown.length)) {
    const on = CT.mainTopic(RP.all);
    out = failed.filter(([, r]) => r.not || (on && r.weak && !on(r)));
    shown = left();
  }
  out = out.map(([el]) => el);
  if (!out.length || !shown.length) return;
  for (const el of out) { el.style.display = "none"; el.dataset.ctUnrel = "1"; }
  ufAdd(UF, out, "u");
};
// Forums tab (v126): each community shows its first thread; every other thread from it, from this page or any page
// loaded later, folds under that one line ("5+ more from r/ProtonMail"), hidden in the same pass it arrives in, so
// it never shows or moves anything. Each tap brings the next 5 in under the community, one level down; no folding
// back. One line per community for the whole search.
const forumStep = 5;
let FP = null;
const forumPass = () => {
  const list = document.getElementById("results-list");
  if (!list || curType() !== "forums") return;
  const key = searchId();
  if (!FP || FP.key !== key) FP = { key, seen: new WeakSet(), groups: new Map() };
  for (const el of list.querySelectorAll(":scope > .result-item")) {
    if (FP.seen.has(el)) continue;
    FP.seen.add(el);
    let u = null; try { u = new URL(resultUrl(el)); } catch { continue; }
    const h = hostOf(u), c = forumName(u, h) || h;
    const g = FP.groups.get(c);
    if (!g || !g.first.isConnected) { FP.groups.set(c, { first: el, last: el, els: [], shown: 0, row: null, b: null }); continue; }
    el.style.display = "none"; el.dataset.ctCap = "1";
    g.els.push(el);
    if (!g.row) {
      g.row = mk("div", "ct-fold"); g.b = mk("button", "ct-fold-b", ""); g.b.type = "button";
      g.b.append(mk("span", "ct-chev", "⌄")); g.row.append(g.b);
      g.b.addEventListener("click", () => {
        const next = g.els.slice(g.shown, g.shown + forumStep);
        for (const x of next) { g.row.before(x); x.style.display = ""; delete x.dataset.ctCap; x.classList.add("ct-sub"); fadeIn(x); }
        g.shown += next.length;
        if (next.length) g.last = next[next.length - 1];
        forumLab(g);
      });
    }
    if (!g.row.isConnected) g.last.after(g.row);
    forumLab(g);
  }
};
const forumLab = (g) => {
  const left = g.els.length - g.shown;
  g.row.style.display = left ? "" : "none";
  g.b.firstChild.textContent = left > forumStep ? `${forumStep}+ more from ` : `${left} more from `;
  g.b.firstChild.textContent += [...FP.groups].find(([, x]) => x === g)[0];
};
const listPass = () => {
  if (!webTab) return;
  const list = document.getElementById("results-list");
  if (!list) return;
  const fresh = [...list.querySelectorAll(".result-item")].filter((el) => !planned.has(el));
  if (!fresh.length) return;
  fresh.forEach((el) => planned.add(el));
  const key = searchId();
  // New search, or degoog redrew the whole list: start over
  if (!LP || LP.key !== key || !LP.first.isConnected) {
    list.querySelectorAll(".ct-fold").forEach((x) => x.remove());
    let q = "";
    q = qRaw();
    LP = { key, first: fresh[0], ctx: CT.listCtx(q, PSL(), sitePrefs()), pend: [] };
  }
  const items = [];
  for (const el of fresh) {
    if (junk(el)) continue;
    const a = el.querySelector("a.result-title");
    if (a) items.push({ el, url: resultUrl(el), ch: globalThis.__ctCHW?.get(aiKey(resultUrl(el))) || "", mass: !!globalThis.__ctSEOW?.has(aiKey(resultUrl(el))), title: a.textContent || "", snippet: (() => { const sn = el.querySelector(".result-snippet"), d = sn && sn.querySelector(".result-date"); return sn ? (sn.textContent || "").replace(d ? d.textContent : "", "").replace(/^\s*·\s*/, "") : ""; })() });
  }
  // Anti-SEO. Personalized results on: the first page's results go to the server, which adds the signs up per site
  // (worked out after this pass, so it never holds up drawing). Task 88: the order itself is the server's (server/11
  // leadScore applies the lists, auto-Lowered sites and these same signs once); the page never moves a result.
  if (SEO_ON && PERS && !LP.seo && fresh[0] === LP.first && !/[?&]page=[2-9]/.test(key)) {
    LP.seo = true;
    const q = (() => { try { return keyURL(key).searchParams.get("q") || ""; } catch { return ""; } })();
    const seoItems = items.map((x) => ({ url: x.url, title: x.title, mass: x.mass, snippet: x.el.querySelector(".result-snippet")?.textContent || "" }));
    if (q && !q.startsWith("!") && seoItems.length >= 5) setTimeout(() => { try { const r = CT.seoSigns(seoItems, PSL()); bridge("seo", {}, JSON.stringify({ seen: r.seen, hit: r.hit })).catch(() => {}); } catch {} }, 0);
  }
  const p = CT.planPage(items, LP.ctx);
  const hide = (r, flag) => { r.el.style.display = "none"; r.el.dataset[flag] = "1"; };
  p.dups.forEach((r) => hide(r, "ctDup"));
  ufAdd(UF, p.dups.map((r) => r.el), "d"); // offered in the bottom row (fold, never hide)
  p.hidden.forEach((r) => hide(r, "ctHide"));
  p.capped.forEach((r) => hide(r, "ctCap")); // still usable as sitelinks, like v49
  for (const f of p.folds.values()) f.items.forEach((r) => hide(r, f.sim ? "ctSim" : "ctCap")); // copies never become sitelinks
  // Other versions of the one shown copy (papers): "PDF · HTML · v7 latest", drawn with the result
  for (const r of p.shown) if (r.alts.length) {
    const box = mk("div", "ct-alts");
    r.alts.forEach((x, i) => { if (i) box.append(" · "); const l = mk("a", "", x.label); l.href = x.url; box.append(l); });
    (r.el.querySelector(".result-snippet") || r.el.querySelector("a.result-title"))?.after(box);
  }
  for (const [site, f] of p.folds) { LP.pend.push({ site, label: f.label, sim: f.sim, after: f.after.el, els: f.items.map((r) => r.el) }); }
};
// A site's extra results (past the 2 per site) as its own box instead of "N more from <site>" (v199): when at least 2
// of them fit the search well enough to be worth the result the box pushes down (the answer AI's score x the text
// share vs that result's worth: CT.blockPick, the rule every box uses; how many = how many pass, up to 4) and they
// are different things, not one thread / one product told again (every title like the site's first: CT.vidSimilar).
// No AI scores, or nothing below to compare with: the fold line, as before. Returns the boxed elements + the box.
const siteBox = (f, els) => {
  if (!webTab || els.length < 2) return null;
  const fmt = fmtNow();
  if (!fmt) return null;
  const sc = (el) => AIW.get(aiKey(resultUrl(el)))?.p;
  let below = f.after.nextElementSibling;
  while (below && !(below.classList.contains("result-item") && below.style.display !== "none" && !below.classList.contains("ct-grouped"))) below = below.nextElementSibling;
  const bs = below ? sc(below) : undefined;
  if (typeof bs !== "number") return null;
  const pick = CT.blockPick(els.map((el) => ({ el, ai: sc(el) })), fmt.text, fmt.text * bs, LIST_MAX, 2);
  if (pick.length < 2) return null;
  const t0 = f.after.querySelector("a.result-title")?.textContent || "";
  if (pick.every((p) => CT.vidSimilar(t0, p.el.querySelector("a.result-title")?.textContent || ""))) return null;
  const label = f.label || f.site;
  const s = section("ct-site", `More from ${label}`);
  const row = mk("div", "ct-list");
  for (const p of pick) { const r = info(p.el); if (!r) continue; row.append(forumRow({ ...r, forum: label })); p.el.classList.add("ct-grouped"); }
  if (!row.children.length) { s.remove(); return null; }
  s.append(row);
  endOf(f.after).after(s);
  return Object.assign(pick.map((p) => p.el).filter((el) => el.classList.contains("ct-grouped")), { box: s });
};
// Folds go in after the boxes (sitelinks, Discussions) took what they use, in the same pass, so counts are final
const foldPass = () => {
  if (!LP || !LP.pend.length) return;
  const pend = LP.pend;
  LP.pend = [];
  for (const f of pend) {
    let els = f.els.filter((el) => el.isConnected && !el.classList.contains("ct-grouped"));
    if (!els.length || !f.after.isConnected || f.after.classList.contains("ct-grouped") || f.after.dataset.ctUnrel) continue;
    // v199: a fold line or the site's own box ("More from <site>", Discussions-style), decided from the results'
    // signals, not a fixed rule (siteBox)
    // Task 139 (a) ⚑ "why are there 2 appearances" (a shop-name search): a result that already shows its site's other
    // pages as sitelinks is that site's entry; a "More from <shop>" box or a "N more from <shop>" pill with the shop's
    // icon under it read as the shop a second time. Its leftovers become a plain "N more pages" line inside that entry.
    const own = !f.sim && !!f.after.querySelector(".ct-sl");
    // ⚑ 1797707770454: an entry with a "Search <site>" box reaches the rest of its own site from there, so that site's
    // leftovers stay out (no "N more pages" under it); other sites folded under it (look-alikes) still fold
    if (own && f.site !== "~alike" && f.after.querySelector(".ct-slq")) continue;
    const boxed = f.sim || own ? null : siteBox(f, els);
    if (boxed) { els = els.filter((el) => !boxed.includes(el)); if (!els.length) continue; f.after = boxed.box; }
    const row = mk("div", "ct-fold");
    const label = f.sim ? `+${els.length} similar page${els.length > 1 ? "s" : ""}` : own ? (f.site === "~alike" ? `${els.length} similar site${els.length > 1 ? "s" : ""}` : `${els.length} more page${els.length > 1 ? "s" : ""}`) : `${els.length} more from ${f.label || f.site}`;
    const b = mk("button", "ct-fold-b", label);
    b.type = "button";
    b.setAttribute("aria-expanded", "false");
    b.append(mk("span", "ct-chev", "⌄"));
    // the site's own icon leads the pill (the one its first result already loaded; put first by CSS order, so the
    // label stays the button's first child, which the toggles rewrite)
    const fav = !f.sim && !own && f.after.querySelector("img.result-favicon")?.getAttribute("src");
    if (fav) { const ic = mk("img", "ct-fold-ic"); ic.alt = ""; ic.src = fav; ic.onerror = () => ic.remove(); b.append(ic); }
    row.append(b);
    f.after.after(row);
    row.after(...els);
    // Tap: the folded results open in place under the line, smaller and set in under their site's first result (a
    // level below it, like sitelinks), folded away again from the top line (v120: once open they could only be scrolled
    // past), or from "Show less" after the last one when the top line would be off screen there
    const keep = els.map((el) => ({ cap: el.dataset.ctCap, sim: el.dataset.ctSim }));
    const less = mk("div", "ct-fold ct-fold-less");
    const lb = mk("button", "ct-fold-b", "Show less");
    lb.type = "button"; lb.append(mk("span", "ct-chev ct-chev-up", "⌄"));
    less.append(lb);
    let open = false;
    const toggle = (fromBottom) => {
      open = !open;
      b.setAttribute("aria-expanded", String(open));
      if (open) {
        els.forEach((el) => { el.style.display = ""; delete el.dataset.ctCap; delete el.dataset.ctSim; el.classList.add("ct-sub"); fadeIn(el); });
        els[els.length - 1].after(less);
        b.firstChild.textContent = own ? `Hide ${els.length} page${els.length > 1 ? "s" : ""}` : `Hide ${els.length} from ${f.label || f.site}`;
        b.querySelector(".ct-chev").classList.add("ct-chev-up");
        // one button is enough while the top one can stay on screen: "Show less" only for a list taller than the screen
        if (less.getBoundingClientRect().bottom - row.getBoundingClientRect().top <= innerHeight) less.remove();
        return;
      }
      els.forEach((el, i) => { el.style.display = "none"; el.classList.remove("ct-sub"); if (keep[i].cap) el.dataset.ctCap = keep[i].cap; if (keep[i].sim) el.dataset.ctSim = keep[i].sim; });
      less.remove();
      b.firstChild.textContent = label;
      b.querySelector(".ct-chev").classList.remove("ct-chev-up");
      // folded from the bottom: the line you return to is put back on screen, so you carry on from there
      if (fromBottom) { const r = row.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) scrollBy(0, r.top - innerHeight / 3); }
    };
    b.addEventListener("click", () => toggle(false));
    lb.addEventListener("click", () => toggle(true));
  }
};

// HD thumbnails: only for hosts the plugin can upgrade, swapped in only once the sharp copy has loaded
const HD_HOST = /(^|\.)(ytimg\.com|bing\.com|mm\.bing\.net|imgs\.search\.brave\.com)$/i;
const canHD = (src) => {
  try {
    const u = new URL(src, location.href);
    const inner = u.pathname.includes("/api/proxy/image") ? u.searchParams.get("url") || "" : u.href;
    return HD_HOST.test(new URL(inner).hostname);
  } catch { return false; }
};
// News-tab layout (banner vs small thumbnail beside the text, class ct-lowres) is decided once, before paint, from
// what the address says: a host the plugin can upgrade (hdImg crossfades the sharp copy into the same box) or a
// size hint of 480px+ keeps the banner; anything else gets the thumbnail. v49 added ct-lowres after the picture
// loaded, which re-laid the card after paint. All recorded News pictures (steelers, nvidia) are bing.com th?w=234
// or Brave rs:fit:200, both upgradable, so they keep the banner.
const sizeHint = (src) => {
  try {
    const u = new URL(src, location.href);
    const inner = new URL(u.pathname.includes("/api/proxy/image") ? u.searchParams.get("url") || "" : u.href);
    const w = Number(inner.searchParams.get("w")) || Number((/\/rs:fit:(\d+)/.exec(inner.pathname) || [])[1]) || 0;
    return w;
  } catch { return 0; }
};
const lowres = (el, img) => { const src = img.getAttribute("src") || ""; if (!canHD(src) && sizeHint(src) < 480) el.classList.add("ct-lowres"); };
const hdImg = (img) => {
  // Wait for the small picture so its real size is known
  if (!img.complete) { img.addEventListener("load", () => hdImg(img), { once: true }); img.addEventListener("error", () => hdImg(img), { once: true }); return; }
  const nw = img.naturalWidth, nh = img.naturalHeight;
  // Size the picture actually fills on this screen (object-fit: cover), in real pixels
  const need = nw ? Math.ceil(Math.max(img.clientWidth, nh ? img.clientHeight * nw / nh : 0) * (window.devicePixelRatio || 1)) : 640;
  if (nw && need <= nw * 1.15) return; // already sharp at this size: no request at all
  const orig = img.getAttribute("src") || "";
  if (!canHD(orig)) return; // no bigger copy exists anywhere
  const probe = new Image();
  probe.onload = () => {
    const wrap = img.parentElement;
    // A frame degoog hid (small picture failed) stays hidden: showing it now would push the text over
    if (!(probe.naturalWidth > nw) || img.getAttribute("src") !== orig || !wrap || wrap.style.display === "none" || !img.isConnected) return;
    // Same-size crossfade: the sharp copy, decoded first, lies exactly over the small one (same box, same
    // object-fit) and fades in with opacity only, so nothing moves or blinks
    (probe.decode ? probe.decode() : Promise.resolve()).catch(() => {}).then(() => {
      if (!img.isConnected) return;
      probe.alt = "";
      probe.className = `${img.className} ct-hd`;
      wrap.append(probe);
    });
  };
  bridge("hd", { w: Math.min(1280, Math.max(160, need)), src: orig })
    .then((j) => { if (j && j.to) probe.src = j.to; })
    .catch(() => {});
};

const PHONE = matchMedia("(max-width: 767px)");
// Phone-style presentation (bottom sheet, sizes for reading at arm's length, tap targets) is for touch phones only; a
// desktop window squeezed narrow keeps the desktop look and only reflows what no longer fits (same query as custom.css)
const TOUCH = matchMedia("(max-width: 767px) and (pointer: coarse)");
// v50 cut: v49 fetched missing YouTube descriptions and appended them after the result was on screen. That
// grows the result (text changes, everything below moves) and it isn't sure to arrive, so no space can be kept for it.

// One shared watcher: runs a result's network work once it comes within ~1.5 screens
const work = new WeakMap();
const near = new IntersectionObserver((list) => {
  for (const e of list) {
    if (!e.isIntersecting) continue;
    near.unobserve(e.target);
    const f = work.get(e.target);
    work.delete(e.target);
    if (f) f();
  }
}, { rootMargin: "800px 0px" });

// A picture's identity: the real address inside degoog's image proxy, without size/quality settings
const newsPic = (el) => {
  if (el.dataset.ctNp) return;
  el.dataset.ctNp = "1";
  const inner = el.querySelector(".result-item-inner") || el;
  let w = el.querySelector(".result-thumbnail-wrap");
  const fav = el.querySelector(".result-favicon")?.getAttribute("src") || "";
  const tile = () => {
    if (!w) { w = mk("div", "result-thumbnail-wrap"); inner.prepend(w); }
    w.removeAttribute("style"); w.classList.add("ct-nopic"); w.replaceChildren();
    // icon size set on the picture itself: the tab's own picture rules (fill the frame) are more specific than any class
    if (fav) { const i = mk("img"); i.alt = ""; i.src = fav; i.onerror = () => i.remove(); for (const [k, v] of [["width", "32px"], ["height", "32px"], ["object-fit", "contain"], ["position", "static"], ["border-radius", "6px"]]) i.style.setProperty(k, v, "important"); w.append(i); } else w.append(mk("span", "ct-nopic-dot"));
  };
  const im = w && w.querySelector("img");
  if (!w || !im || w.style.display === "none") { tile(); return; }
  if (im.complete && im.getAttribute("src") && !im.naturalWidth) { tile(); return; }
  // failed later (after degoog's own retries and ours): the tile instead, in the same box, so nothing moves
  new MutationObserver((_, mo) => { if (w.style.display === "none") { mo.disconnect(); tile(); } }).observe(w, { attributes: true, attributeFilter: ["style"] });
};
const newsPics = new Map();
const picKey = (src) => {
  try {
    const u = new URL(src, location.href);
    const inner = new URL(u.pathname.includes("/api/proxy/image") ? u.searchParams.get("url") || "" : u.href);
    for (const p of ["w", "h", "qlt", "q", "quality", "width", "height", "pid", "c", "rs", "dpr", "o"]) inner.searchParams.delete(p);
    return inner.hostname + inner.pathname.replace(/\/rs:[^/]*\//, "/") + inner.search;
  } catch { return ""; }
};
// CJK opening brackets (「『（【《…) carry half a character of blank space before the mark, so a title or snippet
// that starts with one looks indented next to the others: pull that first mark back by its blank half (every browser;
// CSS text-spacing-trim isn't in Firefox/Zen)
const HANG = /^[\u3008\u300A\u300C\u300E\u3010\u3014\u3016\u3018\u301A\u301D\uFF08\uFF3B\uFF5B\uFF5F]/;
const hang = (box) => {
  if (!box || [...box.children].some((c) => c.classList.contains("ct-hang"))) return;
  let n = box.firstChild;
  while (n && n.nodeType === 3 && !n.data.trim()) n = n.nextSibling;
  if (!n || n.nodeType !== 3) return;
  n.data = n.data.replace(/^\s+/, "");
  if (!HANG.test(n.data)) return;
  const sp = mk("span", "ct-hang", n.data[0]);
  n.data = n.data.slice(1);
  box.insertBefore(sp, n);
};
const row = (el) => {
  const a = el.querySelector("a.result-title");
  if (!a) return;
  if (junk(el)) { el.style.display = "none"; el.dataset.ctHide = "1"; return; } // v216: dropped, not folded (page/01 junk)
  if (el.dataset.ctDup || el.dataset.ctHide) return; // never shown: no cleanup, no network work
  const text = a.textContent || "";
  let u = null;
  try { u = new URL(a.href); } catch {}
  // Engines leave spaces where they bolded the search words ("slang ?", "\" shit \""): core tidyText, every tab
  const out = CT.tidyTitle(cleanTitle(text, a.href) || text.replace(/\s+/g, " ").trim(), a.href);
  if (out && out !== text.replace(/\s+/g, " ").trim()) { a.title = text.trim(); a.textContent = out; }
  // Link line: just the site name, like Google on phones (the full address shows on hover)
  const cite = el.querySelector(".result-cite");
  let site = "";
  site = hostOf(resultUrl(el));
  // Forum threads (any tab): the community is the source ("r/Jersey", "Stack Overflow"), not repeated in the title,
  // and Reddit's "Archived post. New comments cannot be posted..." filler is dropped from the description
  // doi.org links: the site the DOI leads to and that site's icon (server, v121), like any other result; the address
  // still shows on hover
  const [pub, pubFav] = (PUBW.get(aiKey(resultUrl(el))) || "").split("\n");
  if (pub) {
    site = pub;
    const fi = el.querySelector(".result-favicon");
    if (pubFav && fi) {
      if (fi.tagName === "IMG") fi.src = pubFav;
      else { const im = mk("img", "result-favicon favicon-hires"); im.alt = ""; im.src = pubFav; fi.replaceWith(im); }
    }
  }
  const fn = u ? forumName(u, site) : "";
  if (fn) {
    site = fn;
    const t2 = a.textContent.replace(/\s*[:|\-–—]\s*r\/[\w-]+\s*$/i, "").trim();
    if (t2 && t2 !== a.textContent.trim()) { a.title = a.title || a.textContent.trim(); a.textContent = t2; }
    const sp = el.querySelector(".result-snippet");
    if (sp) for (const n of sp.childNodes) if (n.nodeType === 3) n.data = n.data.replace(/\s*Archived post\.\s*New comments (cannot be posted|\.\.\.)[^.]*\.?(\s*and votes cannot be cast\.?)?/gi, " ").replace(/\s{2,}/g, " ");
  }
  // Science (task 44): the journal in place of the site, then year and citations (server/18, drawn with the result)
  const sci = globalThis.__ctMETAW?.get(aiKey(resultUrl(el)))?.s;
  if (sci && sci.j) site = sci.j;
  // Videos tab (task 44): the channel in place of the site (unknown: the site), then the upload age (unknown: left off)
  const onVideos = curType() === "videos";
  const ch = onVideos ? globalThis.__ctCHW?.get(aiKey(resultUrl(el))) : "";
  const up = globalThis.__ctMETAW?.get(aiKey(resultUrl(el)))?.u || 0; // a video row on Web shows its age too
  if (ch) site = ch;
  if (cite && up) { const d = mk("span", "ct-date", CT.ageShort(up)); d.dataset.raw = new Date(up).toISOString().slice(0, 10); cite.after(d); }
  if (cite && site && cite.textContent.trim() !== site) { cite.title = cite.textContent.trim(); cite.textContent = site; }
  const sb = CT.sciBits(sci);
  if (cite && sb) cite.after(mk("span", "ct-sci", sb));
  hang(a);
  // Snippet: a leading date ("Feb 1, 2022 ... text", "3 days ago —") and junk ellipses go (core cleanSnippet);
  // the date (degoog's own first, else the one from the text) moves to the source line, after the site name
  const p0 = el.querySelector(".result-snippet");
  if (p0) {
    let dRaw = "", hrs = "";
    const rd = p0.querySelector(".result-date");
    if (rd) { dRaw = (rd.textContent || "").trim(); rd.remove(); }
    // Forums (task 44): the comment count moves from the description to the end of the source line ("r/x · 3 yr ·
    // 84 replies"); task 167: on a forum row also a count set off by separators later in the text
    const cc = CT.commentCut(p0.textContent, !!fn) || (fn ? CT.commentAny(p0.textContent) : null);
    if (cc && cite) {
      let skip = cc.at || 0, left = cc.len;
      const tw = document.createTreeWalker(p0, NodeFilter.SHOW_TEXT);
      for (let n; left > 0 && (n = tw.nextNode());) {
        if (skip >= n.data.length) { skip -= n.data.length; continue; }
        const k = Math.min(left, n.data.length - skip); n.data = n.data.slice(0, skip) + n.data.slice(skip + k); left -= k; skip = 0;
      }
      p0.querySelectorAll("b, strong, em").forEach((x) => { if (!x.textContent) x.remove(); });
      el.dataset.ctCom = String(cc.n);
    }
    let n0 = p0.firstChild;
    while (n0 && n0.nodeType === 3 && !n0.data.trim()) n0 = n0.nextSibling;
    if (n0 && n0.nodeType === 3) { const c = CT.cleanSnippet(n0.data); if (!dRaw) dRaw = c.date; else if (/^\d+ (?:s|mi|h)\w* ago$/i.test(c.date)) hrs = c.date; n0.data = c.text; }
    // the page's own date further down the description (after bold words too) moves out the same way
    if (!dRaw) { const tn = []; for (const n of p0.childNodes) if (n.nodeType === 3) tn.push(n); tn.forEach((n, i) => { const c = CT.cutStamp(n.data, i === tn.length - 1 && n === p0.lastChild); if (c.date && !dRaw) { dRaw = c.date; n.data = c.text; } }); }
    // Same stray-space fix in every text piece of the description (bold words stay bold)
    const ctxU = resultUrl(el);
    for (const n of p0.childNodes) if (n.nodeType === 3) n.data = CT.tidyText(n.data, ctxU);
    p0.querySelectorAll("b, strong, em").forEach((b) => { const x = b.firstChild; if (x && x.nodeType === 3) x.data = CT.tidyText(x.data); });
    const label = dRaw ? CT.dateLabel(hrs || dRaw) : ""; // degoog gives only the day: the text's own "3 hours ago" says more
    // never two dates: a paper's year is already there
    if (label && cite && !(sci && sci.y) && !up) { const d = mk("span", "ct-date", label); d.dataset.raw = dRaw; cite.after(d); }
    hang(p0);
  }
  // "Paywall": a word on the source line, drawn with the result (core PAYWALL_SITES)
  if (cite && u && SHOW.pw !== false && CT.paywalled(u.hostname, PSL())) { const t = mk("span", "ct-paywall", "Paywall"); (el.querySelector(".result-url-row .ct-date") || el.querySelector(".result-url-row .ct-sci") || cite).after(t); }
  // "PDF" on the source line for PDF files (any search), like the Paywall word
  if (cite && u && (/\.pdf$/i.test(u.pathname) || /(^|\.)arxiv\.org$/.test(u.hostname) && /^\/pdf\//.test(u.pathname))) { const t = mk("span", "ct-paywall ct-pdf", "PDF"); (el.querySelector(".result-url-row .ct-paywall, .result-url-row .ct-date") || el.querySelector(".result-url-row .ct-sci") || cite).after(t); }
  // task 167: the reply count last on the source line, in the date's grey; a forum row without one asks the server
  if (cite && el.dataset.ctCom) comPut(el, +el.dataset.ctCom);
  if (cite && fn) ccWant(el);
  // News: every story is the same card. One with no picture, or whose picture fails, gets its source's icon in the
  // picture's place (v119: those became a different, plain-list format among the cards)
  if (/[?&]type=news\b/.test(location.search)) newsPic(el);
  const img = el.querySelector(".result-thumbnail-wrap:not(.ct-nopic) img");
  // News: the same picture twice is the same story told twice (one site's two write-ups, or a syndicated copy):
  // only the first is shown. Decided here, before paint, from the picture's address (sizes ignored).
  if (img && /[?&]type=news\b/.test(location.search)) {
    const k = picKey(img.getAttribute("src") || "");
    if (k) { const seen = newsPics.get(k); if (seen && seen !== el && seen.isConnected) { el.style.display = "none"; el.dataset.ctDup = "1"; return; } newsPics.set(k, el); }
  }
  if (img) { if (/[?&]type=news\b/.test(location.search)) lowres(el, img); work.set(el, () => hdImg(img)); near.observe(el); }
};

// ===== Reply counts on forum rows (task 167, server/23-cc) =====
// Rows are drawn first; the forum rows of the page are then asked about in one /cc call (Stack Exchange, Hacker News,
// Discourse, Lemmy; Reddit only from the engine's own text). The count goes last on the source line, whose height is
// fixed (custom.css .result-url-row), so nothing moves. No count = nothing shown.
const comPut = (el, n) => {
  const row = el.querySelector(".result-url-row");
  if (!row || !Number.isFinite(n) || n < 0 || row.querySelector(":scope > .ct-com")) return;
  const all = row.querySelectorAll(":scope > .result-cite, :scope > .ct-date, :scope > .ct-sci, :scope > .ct-paywall");
  const last = all[all.length - 1];
  if (last) last.after(mk("span", "ct-com", CT.commentLabel(n)));
  // the Discussions box's copy of this row (page/08 forumRow), if it was built before the count came
  const href = resultUrl(el);
  for (const a of document.querySelectorAll("a.ct-fi")) {
    if (a.href !== href || a.querySelector(".ct-com")) continue;
    const meta = a.querySelector(".ct-meta");
    if (meta) meta.append(mk("span", "ct-when ct-com", CT.commentLabel(n)));
  }
};
const CC = { want: [], t: 0, asked: new WeakSet() };
const ccWant = (el) => {
  if (CC.asked.has(el)) return;
  CC.asked.add(el); CC.want.push(el);
  if (!CC.t) CC.t = setTimeout(ccAsk, 300);
};
const ccAsk = () => {
  CC.t = 0;
  const els = CC.want.splice(0).filter((e) => e.isConnected);
  if (!els.length) return;
  const have = [], ask = [];
  for (const e of els) (e.dataset.ctCom ? have : ask).push(resultUrl(e));
  bridge("cc", { u: ask.join(" "), h: have.join(" ") }).then((j) => {
    const c = (j && j.c) || {};
    for (const e of els) { const n = c[resultUrl(e)]; if (!e.dataset.ctCom && typeof n === "number") { e.dataset.ctCom = String(n); comPut(e, n); } }
  }).catch(() => {});
};

// AI-image sites (laylavish's list, from the server; Images tab only): this browser's copy, checked each page load
let AIIMG = null, AIV = "";
try { const c = JSON.parse(localStorage.getItem("ct-aiimg") || "null"); if (c && Array.isArray(c.list)) { AIIMG = new Set(c.list); AIV = c.v || ""; } } catch {}
if (/[?&]type=images\b/.test(location.search)) bridge("aiimg", { v: AIV }).then((j) => {
  if (!j || typeof j.v !== "string") return;
  if (!j.v) { AIIMG = null; try { localStorage.removeItem("ct-aiimg"); } catch {} return; }
  if (Array.isArray(j.list)) { AIIMG = new Set(j.list); try { localStorage.setItem("ct-aiimg", JSON.stringify({ v: j.v, list: j.list })); } catch {} }
}).catch(() => {});
const aiImg = (host) => { if (!AIIMG || !host) return false; for (let h = host; h.includes("."); h = h.slice(h.indexOf(".") + 1)) if (AIIMG.has(h)) return true; return false; };
// ----- page/03-images.js: image AI, media folds, image preview + related strip, result cards -----
// Relevance on the Images and Videos tabs too (same one rule as Web, on the title and site): an image or video with
// none of the search's words and not on the topic the related ones share goes behind "N unrelated images ⌄" /
// "N unrelated videos ⌄" at the end ("graphic" in a search doesn't bring porn in). Decided before paint, a batch at a time.
// ===== Image AI (ct-vision on the PC's GPU, through this plugin's server) =====
// Each picture gets a 0..1 "shows the search" score from SigLIP 2. Pictures far below this page's typical score fold
// (a dick under "kalimba" folds even when its title says kalimba); pictures the words rule folded but the AI sees as
// on-topic come back. Cards wait for their score (at most 0.9 s: only the picture's placeholder shows, no title) before they show; the
// score decides only for cards still waiting, never moves one already shown (v132).
const origOf = (src) => { try { const u = new URL(src, location.href); return /\/proxy\/image$/.test(u.pathname) ? u.searchParams.get("url") || "" : u.href; } catch { return ""; } };
// The page a picture came from: by its address as drawn, as the engine gave it, or its fallback (audit U5/U8)
const imgPage = (im) => { const raw = im?.getAttribute("src") || ""; return IMGU.get(raw) || IMGU.get(origOf(raw)) || IMGU.get(im?.dataset.fallback || "") || ""; };
// Off for this page when the AI doesn't answer, and for 10 min in this browser (no waiting on a missing AI)
let VISON = (() => { try { return Date.now() - Number(localStorage.getItem("ct-visoff") || 0) > 600000; } catch { return true; } })();
const VS = { key: "", p: new Map(), w: new Map(), q: [] }; // w: scores asked for and not back yet (url -> promise)
const visThr = () => {
  const v = [...VS.p.values()].filter((x) => typeof x === "number").sort((a, b) => a - b);
  if (v.length < 6) return null;
  const med = v[Math.floor(v.length / 2)];
  return { low: Math.min(0.02, med * 0.05), mid: med };
};
const visAsk = (q, urls) => {
  const key = VS.key;
  const pr = bridge("vis", {}, JSON.stringify({ q, u: urls })).then((j) => {
    if (VS.key === key) urls.forEach((u) => VS.w.delete(u));
    if (!j || !Array.isArray(j.p)) { VISON = false; try { localStorage.setItem("ct-visoff", String(Date.now())); } catch {} return null; }
    if (VS.key === key) urls.forEach((u, i) => VS.p.set(u, j.p[i]));
    return j;
  }).catch(() => { if (VS.key === key) urls.forEach((u) => VS.w.delete(u)); VISON = false; return null; });
  urls.forEach((u) => VS.w.set(u, pr));
  return pr;
};
const visQueue = (el) => {
  if (!VISON) return;
  visKey();
  const u = origOf(el.querySelector("img")?.getAttribute("src") || "");
  if (!u) return;
  el.dataset.ctV = u;
  el.classList.add("ct-vpend");
  VS.q.push([el]);
  if (VS.q.length === 1) queueMicrotask(visFlush);
};
const visFlush = () => {
  const batch = VS.q.splice(0);
  if (!batch.length) return;
  let q0 = "";
  q0 = qRaw();
  // shown cards enter like everything else (page/11 enterPass skips them while they wait)
  const show = () => { let n = 0; batch.forEach(([el]) => { if (!el.classList.contains("ct-vpend")) return; el.classList.remove("ct-vpend"); if (el.isConnected && el.style.display !== "none" && !ENTERED.has(el)) { ENTERED.add(el); fadeIn(el, n++); } }); };
  // scores already in (asked when the tab's answer arrived, page/01 mediaEarly) don't wait; ones on their way are awaited,
  // only the rest are asked now
  const urls = [...new Set(batch.map(([el]) => el.dataset.ctV))], need = urls.filter((u) => !VS.p.has(u) && !VS.w.has(u));
  const fin = () => { clearTimeout(timer); visApply(); show(); };
  if (!need.length && urls.every((u) => VS.p.has(u))) { fin(); return; }
  const timer = setTimeout(show, 900);
  Promise.all([need.length ? visAsk(q0, need) : null, ...new Set(urls.map((u) => VS.w.get(u)).filter(Boolean))]).then(fin);
};
const visKey = () => { const key = searchId(); if (VS.key !== key) { VS.key = key; VS.p.clear(); VS.w.clear(); VS.q = []; } };
// Web's Images row: a picture the AI already judged off-topic is never drawn (page/08). v258 (task 50, ⚑ 1796781129661:
// "i dont want it to ever even appear, i dont want it hidden every time"): one scored later is no longer pulled out of
// the drawn row: its tile had already shown as an empty box, then vanished. What the row shows stays.
const visApply = () => {
  const th = visThr();
  if (!th) return;
  for (const kind of ["image", "video"]) {
    const R = MR[kind];
    const fold = [], back = [];
    for (const el of document.querySelectorAll(`.${kind}-card[data-ct-v]`)) {
      const p = VS.p.get(el.dataset.ctV);
      // only a card still waiting decides: one already on screen never leaves or comes back (v132: shown pictures
      // folded away a moment later when a later batch moved the page's median, so the grid jumped)
      if (typeof p !== "number" || el.dataset.ctAi || !el.classList.contains("ct-vpend")) continue;
      if (!el.dataset.ctUnrel && (p < th.low || (el.dataset.ctWeak && CT.mediaWeakFold(p, th.mid)))) fold.push(el);
      else if (p >= th.mid && el.dataset.ctUnrel && R && R.out.includes(el)) back.push(el);
    }
    for (const el of back) { R.out.splice(R.out.indexOf(el), 1); el.style.display = ""; delete el.dataset.ctUnrel; }
    if (back.length && R && R.uf) { R.uf.out = R.uf.out.filter((x) => !back.includes(x)); back.forEach((x) => R.uf.why.delete(x)); }
    if (fold.length) { for (const el of fold) { el.style.display = "none"; el.dataset.ctUnrel = "1"; } mediaFoldAdd(kind, fold); }
    else if (back.length && R) mediaFoldAdd(kind, []);
  }
};
const MR = {};
const mediaRel = (el, kind, text, title) => {
  readQuery();
  const key = searchId();
  let R = MR[kind];
  if (!R || R.key !== key) { R?.uf?.row?.remove(); R = MR[kind] = { key, q: [], rel: [], out: [] }; }
  let q0 = "";
  q0 = qRaw();
  if (!CT.relJudgeable(q0)) return;
  const r = { title: text, snippet: "" };
  // the answer AI's score for this card's page (server ranks Images and Videos too since v199; inline.js keeps it)
  const im = el.querySelector("img");
  const pg = imgPage(im);
  const ai = pg ? AIW.get(aiKey(pg)) : null;
  if (ai) { R.bn = (R.bn || 0) + 1; if (!R.mq) { R.mq = 1; queueMicrotask(() => { R.mq = 0; mediaFold(kind); }); } }
  const tw = (String(title || "").match(/[\p{L}\p{N}]+/gu) || []).length;
  // words say little (v237): the image AI decides this one (visApply, CT.mediaWeakFold); no AI = it stays
  if (!qIdent && CT.mediaWeak(qWords, text, tw)) el.dataset.ctWeak = "1";
  if (CT.related(qWords, qIdent, text, 0, 99)) {
    // names the search but the answer AI puts its page at or below the fold line: decided per batch (aiKeep's rule)
    if (ai && !aiAbout(ai.p)) { (R.qa || (R.qa = [])).push([el, r]); el.style.display = "none"; el.dataset.ctUnrel = "1"; return; }
    R.rel.push(r); return;
  }
  // v256 (task 58): a title sharing only the question's frame ("Why - YouTube" on "why is it called <product>") leaves
  // even when short (the server drops these first; this catches a card the engines' answer brought in late)
  if (tw < 3 && !CT.qOnly(q0, text)) return; // no real title ("Pin", none): the words can't judge it; the image AI does (ctWeak above)
  el.style.display = "none"; el.dataset.ctUnrel = "1";
  if (!R.mq) { R.mq = 1; queueMicrotask(() => { R.mq = 0; mediaFold(kind); }); }
  R.q.push([el, r]);
};
const mediaFold = (kind) => {
  const R = MR[kind];
  const qa = (R.qa || []).splice(0), bn = R.bn || 0;
  R.bn = 0;
  const out = [];
  // more than half of this batch's scored cards below the line: the line doesn't fit here, they stay
  if (qa.length && qa.length * 2 <= bn) out.push(...qa.map(([el]) => el));
  else for (const [el, r] of qa) { el.style.display = ""; delete el.dataset.ctUnrel; R.rel.push(r); }
  const same = CT.topicOf(R.rel, qWords);
  for (const [el, r] of R.q.splice(0)) { if (same(r)) { el.style.display = ""; delete el.dataset.ctUnrel; } else out.push(el); }
  if (out.length) mediaFoldAdd(kind, out);
};
// v199: the folded pictures/videos (off-topic, duplicates) wait hidden in place; ONE row after the grid offers them,
// only once endless scroll ran out (page/02 ufRow, mediaEnd). R.out: off-topic ones (the image AI may still bring
// one back, see visApply); R.uf: the row's state.
const mediaFoldAdd = (kind, out, why = "u") => {
  const key = searchId();
  let R = MR[kind];
  if (!R || R.key !== key) { R?.uf?.row?.remove(); R = MR[kind] = { key, q: [], rel: [], out: [] }; }
  if (!R.uf || R.uf.key !== key) R.uf = ufNew(key);
  if (why === "u") R.out.push(...out);
  ufAdd(R.uf, out, why);
  R.uf.out = R.uf.out.filter((el) => R.uf.open || (el.isConnected && el.style.display === "none"));
  mediaEnd(kind);
};
const ME = { t: 0, last: 0 };
const mediaEnd = (kind) => {
  const R = MR[kind], st = R && R.uf;
  if (!st || st.key !== searchId()) return;
  if (!st.out.length) { st.row?.remove(); st.row = null; return; }
  const grid = st.out[0].closest(".image-grid, .video-grid") || st.out[0].parentElement;
  if (!grid) return;
  const sen = document.querySelector(".media-scroll-sentinel");
  const idle = !sen || (!sen.childElementCount && sen.getBoundingClientRect().top < innerHeight + 400);
  const quiet = performance.now() - ME.last >= 1500;
  if (!st.row && !(idle && quiet)) { clearTimeout(ME.t); ME.t = setTimeout(() => { try { mediaEnd(kind); } catch {} }, 1600); return; }
  if (!st.row) st.row = ufRow(st, "ct-fold-img"); else st.lab();
  if (grid.nextElementSibling !== st.row) grid.after(st.row);
};
// a new card resets the 1.5 s quiet time; scrolling to the end re-checks (degoog loads the next page there)
const mediaSeen = () => { ME.last = performance.now(); };
addEventListener("scroll", () => { for (const k of ["image", "video"]) if (MR[k]?.uf?.out.length && !MR[k].uf.row) { clearTimeout(ME.t); ME.t = setTimeout(() => { try { mediaEnd(k); } catch {} }, 1600); } }, { passive: true });
// Image/video preview panel: the picture and the title open the page in one tap (like Google; degoog's picture opened
// a zoom view and only the button visited), and its "more images" strip leaves out what the grid folded or hid
// Unsolved-search learning (M5): which kind of block a link you open sat in goes to the server (its own private
// log; no address is sent). Layout only: it nudges block shares for searches with the same needs profile.
const SEEN_KIND = [[".ct-forum", "forums"], [".ct-paper", "papers"], [".ct-news", "news"], [".ct-video", "video"], [".ct-site", "web"], [".ct-imgs", "image"], [".ct-kp", "info"], [".ct-ans, .ct-ai, #at-a-glance", "answer"], [".result-item", "web"]];
onClick("a[href]", (e, a) => {
  if (!/^https?:/.test(a.href) || !a.closest("#results-list, #at-a-glance") || !webTab) return;
  const hit = SEEN_KIND.find(([sel]) => a.closest(sel));
  if (hit && PERS) bridge("seen", { q: curQ(), k: hit[1] }, "").catch(() => {});
}, true);
// Personalized results recorder (M1; on only): a result you open (its address and place among the shown results)
// and, if you come back to this tab, how long you were away. One request each; the server keeps them (never the
// repo or the status feed). A link opened in a background tab gets no "back" (this tab never left).
const REC_KEY = "ct-rec";
const recBack = () => {
  let p = null;
  try { p = JSON.parse(sessionStorage.getItem(REC_KEY) || "null"); sessionStorage.removeItem(REC_KEY); } catch {}
  if (p && p.h && p.q && p.u) bridge("rec", {}, JSON.stringify({ k: "b", q: p.q, u: p.u, away: Math.max(0, Date.now() - p.h) })).catch(() => {});
};
const recLeft = () => { try { const p = JSON.parse(sessionStorage.getItem(REC_KEY) || "null"); if (p && !p.h) { p.h = Date.now(); sessionStorage.setItem(REC_KEY, JSON.stringify(p)); } } catch {} };
if (PERS) {
  document.addEventListener("click", (e) => {
    const a = e.target?.closest?.("a[href]"), it = a && a.closest(".result-item");
    if (!it || !/^https?:/.test(a.href) || !it.closest("#results-list")) return;
    const q = curQ(), u = it.dataset.resultUrl || a.href;
    if (!q || q.startsWith("!")) return;
    const shownR = [...document.querySelectorAll("#results-list .result-item")].filter((x) => x.style.display !== "none" && !x.classList.contains("ct-grouped"));
    let tab = "web";
    try { tab = new URL(location.href).searchParams.get("type") || "web"; } catch {}
    // M8: sub = opened from inside an expanded fold or stack (the fold rule's loss)
    bridge("rec", {}, JSON.stringify({ k: "o", q, u, i: Math.max(0, shownR.indexOf(it)), tab, ...(it.classList.contains("ct-sub") ? { sub: 1 } : {}) })).catch(() => {});
    try { sessionStorage.setItem(REC_KEY, JSON.stringify({ q, u, t: Date.now() })); } catch {}
  }, true);
  document.addEventListener("visibilitychange", () => (document.visibilityState === "hidden" ? recLeft() : recBack()));
  addEventListener("pagehide", recLeft);
  addEventListener("pageshow", recBack);
  recBack(); // back in this tab after the page had gone (a new load of the results)
  // M4 re-found page: while you type words you searched before and kept the same page for twice (Teevan et al. WSDM
  // 2011), that page is the first suggestion. Its text is the address, so picking it opens the page (inline.js `go`).
  // Asked alongside degoog's own suggestions (no extra wait); nothing when there's none.
  const fx = window.fetch;
  window.fetch = function (i, o) {
    let u = null;
    try { u = new URL(typeof i === "string" ? i : i instanceof URL ? i.href : i.url, location.href); } catch {}
    if (!u || u.origin !== location.origin || u.pathname !== "/api/suggest") return fx.apply(this, arguments);
    let q = u.searchParams.get("q");
    if (q == null && o && typeof o.body === "string") try { q = JSON.parse(o.body).query; } catch {}
    const mine = q ? bridge("refind", { q: String(q).slice(0, 200) }).catch(() => null) : Promise.resolve(null);
    return fx.apply(this, arguments).then(async (res) => {
      const r = await mine;
      if (!r || !r.u || !res.ok) return res;
      let a = null;
      try { a = await res.clone().json(); } catch { return res; }
      if (!Array.isArray(a)) return res;
      const item = { text: r.u, source: "", rich: { description: `You opened it for “${r.q}”`, type: "Opened before" } };
      return new Response(JSON.stringify([item, ...a.filter((x) => x && x.text !== r.u)]), { status: 200, headers: { "Content-Type": "application/json" } });
    });
  };
}
onClick("#media-preview-img", (e) => {
  const a = document.querySelector("#media-preview-info .media-preview-link");
  if (!a || !a.href) return;
  e.preventDefault(); e.stopPropagation();
  if (a.target === "_blank") window.open(a.href, "_blank", "noopener"); else location.href = a.href;
}, true);
const previewPass = () => {
  const info = document.getElementById("media-preview-info");
  const h = info?.querySelector("h3.media-preview-title");
  const src = info?.querySelector(".media-preview-link");
  if (h && src && !h.querySelector("a")) {
    const a = mk("a", "ct-pv-t", h.textContent);
    a.href = src.href; if (src.target) { a.target = src.target; a.rel = "noopener"; }
    h.replaceChildren(a);
  }
  relatedStrip();
};
// "More images" under the preview = images like the one you opened (degoog drew a random 15 of all results, folded
// ones included): the grid's shown images ranked by the words they share with the opened image's title beyond the
// search's own words (17-key, mahogany, cartoon…), then by matching the search; ties keep the engines' order
const relatedStrip = () => {
  const more = document.getElementById("media-preview-more");
  const g = more?.querySelector(".media-preview-more-grid");
  if (!g || g.dataset.ct) return;
  const sel = document.querySelector(".image-card.selected, .video-card.selected");
  if (!sel) return;
  const kind = sel.classList.contains("video-card") ? "video" : "image";
  const title = (c) => { const t = c.querySelector(`.${kind}-title`); return (t && (t.title || t.textContent)) || c.querySelector("img")?.alt || ""; };
  const own = new Set(qWords);
  const mine = CT.relWords(title(sel)).filter((w) => !own.has(w));
  const pool = [...document.querySelectorAll(`.${kind}-card`)].filter((c) => c !== sel && c.style.display !== "none" && !c.dataset.ctUnrel && !c.dataset.ctAi && c.querySelector("img")?.getAttribute("src"));
  const n = Math.max(g.children.length, Math.min(15, pool.length));
  const scored = pool.map((c, i) => {
    const t = `${title(c)} ${c.querySelector(`.${kind}-source`)?.textContent || ""}`;
    return { c, i, s: 2 * CT.matchShare(mine, t) * mine.length + (CT.matchShare(qWords, t) > 0 ? 1 : 0) };
  }).sort((a, b) => b.s - a.s || a.i - b.i);
  const grid = mk("div", "media-preview-more-grid");
  grid.dataset.ct = "1";
  const draw = (list) => {
    grid.replaceChildren();
    for (const c of list.slice(0, n)) {
      const b = mk("button", "media-preview-more-item"); b.type = "button";
      const im = mk("img", "media-preview-more-img"); im.loading = "lazy"; im.src = c.querySelector("img").getAttribute("src"); im.alt = title(c);
      im.onerror = () => { b.style.display = "none"; };
      b.append(im);
      b.addEventListener("click", () => { c.click(); c.scrollIntoView({ block: "nearest", behavior: "smooth" }); });
      grid.append(b);
    }
  };
  const words = () => draw(scored.map((x) => x.c));
  // Image AI: the ones that look most like the opened picture (waits at most 0.6 s, hidden meanwhile, so the strip
  // never reshuffles in front of you); no AI answer -> the words order
  const me = origOf(sel.querySelector("img")?.getAttribute("src") || "");
  if (VISON && me && pool.length) {
    grid.style.visibility = "hidden";
    let done = false;
    const fin = (list) => { if (done) return; done = true; if (list) draw(list); else words(); grid.style.visibility = ""; };
    setTimeout(() => fin(null), 600);
    const us = pool.map((c) => origOf(c.querySelector("img").getAttribute("src")));
    bridge("near", {}, JSON.stringify({ u: me, us })).then((j) => {
      if (!j || !Array.isArray(j.sim)) return fin(null);
      fin(pool.map((c, i) => ({ c, v: typeof j.sim[i] === "number" ? j.sim[i] : -2, i })).sort((x, y) => y.v - x.v || x.i - y.i).map((x) => x.c));
    }).catch(() => fin(null));
  } else words();
  g.replaceWith(grid);
};
// Web's own rows (Images row, Videos box) use the same rule
const relOk = (title, url) => { readQuery(); let q0 = ""; q0 = qRaw(); return !CT.relJudgeable(q0) || CT.related(qWords, qIdent, `${url || ""} ${title || ""}`, 0, 99) || (String(title || "").match(/[\p{L}\p{N}]+/gu) || []).length < 3; };
// Videos (v162-v164; ⚑ 1795929859657 asked to stack similar videos, v118 changed nothing and dropped it; the user:
// "exact copies of the same video should be hidden ... related results should be stacked ... same website or same
// channel ... pick the best category"):
// - a copy of an earlier video is hidden for good: the same YouTube video under any address (its id, from the page
//   address the results carried, else the thumbnail's), or the same title on the same site;
// - otherwise it stacks under the first earlier video of the most specific group it shares: the same channel (server
//   oEmbed, __ctCHW), else a similar title (CT.vidSimilar). That first video gets "+N" on its picture; a tap shows the
//   others right after it, in their order.
const VST = { key: "", seen: new Map(), heads: [], ch: new Map() };
const vidInfo = (el) => {
  const im = el.querySelector("img"), raw = im?.getAttribute("src") || "", o = origOf(raw), fb = im?.dataset.fallback || "";
  const page = imgPage(im);
  const W = globalThis.__ctCHW, ch = (W && (W.get(raw) || W.get(o) || W.get(fb) || (page && W.get(aiKey(page))))) || "";
  const id = (page && CT.ytVid(page)) || /(?:ytimg\.com|youtube\.com)\/(?:vi|vi_webp)\/([\w-]{11})\//.exec(o)?.[1] || "";
  return { id, ch };
};
const vidStack = (el, text, host) => {
  const key = searchId();
  if (VST.key !== key) Object.assign(VST, { key, seen: new Map(), heads: [], ch: new Map() });
  el.dataset.ctVs = "1";
  const { id, ch } = vidInfo(el), t = CT.titleKey(text), w = CT.vidWords(text);
  const ck = [id && `id:${id}`, t.split(" ").length >= 3 && `t:${host}|${t}`].filter(Boolean);
  if (ck.some((k) => VST.seen.has(k))) { el.style.display = "none"; el.dataset.ctDup = "1"; return true; }
  ck.forEach((k) => VST.seen.set(k, el));
  const live = (h) => h && h.first.isConnected && h.first.style.display !== "none";
  const byCh = ch && VST.ch.get(ch);
  const st = (live(byCh) && byCh) || VST.heads.find((h) => live(h) && CT.vidSimilar(h.w, w));
  if (!st) { const h = { first: el, w, ch, copies: [], badge: null }; VST.heads.push(h); if (ch && !VST.ch.has(ch)) VST.ch.set(ch, h); return false; }
  el.style.display = "none"; el.dataset.ctCopy = "1"; st.copies.push(el);
  if (!st.badge) {
    st.badge = mk("button", "ct-vstack"); st.badge.type = "button";
    st.badge.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); let n = 0, at = st.first; for (const x of st.copies.splice(0)) { x.style.display = ""; delete x.dataset.ctCopy; at.after(x); at = x; fadeIn(x, ++n); } st.badge.remove(); st.badge = null; }, true);
    (st.first.querySelector(".video-thumb-wrap") || st.first).append(st.badge);
  }
  const n = st.copies.length, from = byCh === st ? ` from ${ch}` : " like this";
  st.badge.textContent = `+${n}`;
  st.badge.title = `${n} more${from}`;
  st.badge.setAttribute("aria-label", `${n} more video${n > 1 ? "s" : ""}${from}`);
  return true;
};
// Task 69 slice 9 ((iii) late channels; Alex 2026-12-10: same input -> same page, never on which answer was quicker):
// a YouTube video whose channel the results didn't carry (server/11 chWith waits only 250 ms) is asked once more
// (/ch, waited for fully, server/11 chFor); when a channel comes back the grid's stacks are rebuilt in page order, so
// the first load ends the way a reload (whose server cache has the channel) draws it. Copies (same video) never change.
const VCH = { key: "", asked: new Set(), q: [] };
const vidArgs = (el) => ({ text: el.querySelector(".video-title")?.textContent || "", host: (el.querySelector(".video-source")?.textContent || "").trim().toLowerCase().replace(/^www\./, "") });
const vidLate = (el) => {
  const key = searchId();
  if (VCH.key !== key) Object.assign(VCH, { key, asked: new Set(), q: [] });
  const { id, ch } = vidInfo(el);
  if (!id || ch || VCH.asked.has(id)) return;
  VCH.asked.add(id); VCH.q.push(id);
  if (VCH.q.length > 1) return;
  setTimeout(() => {
    if (VCH.key !== key) return;
    const ids = VCH.q.splice(0);
    bridge("ch", { ids: ids.join(",") }).then((j) => {
      if (searchId() !== key || !j || !j.ch) return;
      const W = globalThis.__ctCHW || (globalThis.__ctCHW = new Map());
      let n = 0;
      for (const c of document.querySelectorAll(".video-card[data-ct-vs]")) {
        const v = vidInfo(c), raw = c.querySelector("img")?.getAttribute("src") || "", name = !v.ch && v.id && j.ch[v.id];
        if (name && raw) { W.set(raw, String(name).slice(0, 80)); n++; }
      }
      if (n) safe("vidlate", vidRestack);
    }, () => {});
  }, 0);
};
const vidRestack = () => {
  const cards = [...document.querySelectorAll(".video-card[data-ct-vs]")];
  const was = new Map(cards.map((c) => [c, !!c.dataset.ctCopy]));
  for (const c of cards) { c.querySelector(".ct-vstack")?.remove(); if (c.dataset.ctCopy) { delete c.dataset.ctCopy; c.style.display = ""; } }
  VST.key = "";
  for (const c of cards) { const a = vidArgs(c); vidStack(c, a.text, a.host); }
  const R = MR.video;
  for (const c of cards) {
    if (c.dataset.ctDup) continue;
    const a = vidArgs(c);
    if (was.get(c) && !c.dataset.ctCopy) { mediaRel(c, "video", `https://${a.host}/ ${a.text}`, a.text); visQueue(c); }
    else if (!was.get(c) && c.dataset.ctCopy) {
      // a head that now stacks: out of the off-topic row and the picture check, it waits under its stack's "+N"
      c.classList.remove("ct-vpend"); delete c.dataset.ctV;
      if (c.dataset.ctUnrel) { delete c.dataset.ctUnrel; if (R) { R.out = R.out.filter((x) => x !== c); if (R.uf) R.uf.out = R.uf.out.filter((x) => x !== c); } }
    }
  }
  if (R && R.uf) mediaEnd("video");
};
// Exact copies of an image (v164: "same for all types of results"): the same picture (its original address) or the
// same page with the same title is hidden for good; the first stays
const IST = { key: "", seen: new Set() };
const imgDup = (el, text) => {
  const key = searchId();
  if (IST.key !== key) Object.assign(IST, { key, seen: new Set() });
  const im = el.querySelector("img"), raw = im?.getAttribute("src") || "", o = origOf(raw), page = imgPage(im);
  const t = CT.titleKey(text);
  const ks = [o && `i:${o}`, page && t && `p:${aiKey(page)}|${t}`].filter(Boolean);
  if (ks.some((k) => IST.seen.has(k))) { el.style.display = "none"; el.dataset.ctDup = "1"; return true; }
  ks.forEach((k) => IST.seen.add(k));
  return false;
};
let imgWeb = "";
const imgToWeb = () => {
  if (imgWeb === searchId()) return;
  imgWeb = searchId();
  setTimeout(() => document.querySelector('.results-tab[data-type="web"]')?.click(), 0);
};
const card = (el, isImage) => {
  const src = el.querySelector(isImage ? ".image-source" : ".video-source");
  const t = el.querySelector(isImage ? ".image-title" : ".video-title");
  const raw = (src && src.textContent || "").trim();
  const host = raw.toLowerCase().replace(/^www\./, "");
  let text = t && t.textContent || "";
  const raw0 = text.replace(/\s+/g, " ").trim();
  if (t && !text.trim()) {
    const im = el.querySelector("img"), pg = imgPage(im);
    const alt = (im?.getAttribute("alt") || "").replace(/\s+/g, " ").trim(), pk = pg && aiKey(pg);
    const st = (alt && /[\p{L}\p{N}]/u.test(alt) && alt.toLowerCase() !== host && alt) || (pk && PGT.get(pk)) || (pg && slugTitle(pg)) || bareTitle(host);
    if (st) { t.textContent = text = st; if (im && !im.alt) im.alt = st; }
  }
  if (t && raw0) { const im = el.querySelector("img"), pg = imgPage(im); if (pg) PGT.set(aiKey(pg), raw0); }
  if (t && !t.dataset.ctTidy) { t.dataset.ctTidy = "1"; const x = CT.tidyTitle(text.replace(/\s+/g, " ").trim()); if (x !== text.trim()) t.textContent = x; }
  picLoad(el);
  mediaSeen();
  if (isImage && globalThis.__ctFALL === "web") imgToWeb(); // task 44: no picture anywhere: plain Web results
  if (!isImage) { const vs = vidStack(el, t ? t.textContent : text, host); if (!el.dataset.ctDup) vidLate(el); if (vs) { if (el.dataset.ctDup) mediaFoldAdd("video", [el], "d"); return; } mediaRel(el, "video", `https://${host}/ ${text}`, text); visQueue(el, "video"); return; }
  if (aiImg(host)) { el.style.display = "none"; el.dataset.ctAi = "1"; return; }
  if (imgDup(el, text)) { mediaFoldAdd("image", [el], "d"); return; }
  mediaRel(el, "image", `https://${host}/ ${text}`, text);
  visQueue(el);
  if (src && host !== raw && !src.querySelector(".ct-rsub")) src.textContent = host;
  if (t && host) {
    let out = cleanTitle(text, `https://${host}/`);
    // A Reddit card (task 140 (b)): the post's own words as the title, its community on the source line ("reddit.com ·
    // r/pics"), as a tile has no room for "Title : r/pics"; Reddit's own page name ("Reddit - Dive into anything")
    // gives way to the post address's words
    if (/(^|\.)(reddit\.com|redd\.it)$/.test(host)) {
      const r = CT.redditTitle(text), pg = imgPage(el.querySelector("img"));
      const own = r.title || (pg && slugTitle(pg)) || "";
      if (own) out = CT.fixQuotes(CT.joinBroken(CT.tidyTitle(own), `https://${host}/`));
      if (r.sub && src && !src.querySelector(".ct-rsub")) { const b = document.createElement("span"); b.className = "ct-rsub"; b.textContent = ` · r/${r.sub}`; src.append(b); }
    }
    if (out && out !== text) { t.title = text.trim(); t.textContent = out; }
  }
  // Never a card without a title when the picture has one (v118: some cards showed only their site while the preview
  // showed a title: tidying the title, e.g. one that was only the site's name, left no letters): the page's address
  // words first, else the title as it came
  if (t && raw0 && !/[\p{L}\p{N}]/u.test(t.textContent)) {
    const im = el.querySelector("img"), pg = imgPage(im);
    t.textContent = (pg && slugTitle(pg)) || raw0;
  }
};

// A picture that fails through degoog's image proxy (often "busy" when many load at once, e.g. endless scroll's next
// page loading early) is tried again twice, 1.5 s then 4 s later, before degoog's own error step hides it (v108:
// image cards vanished one by one until only the "unrelated images" fold was left; the gaps showed as dark holes).
// Runs in the capture phase, before the picture's own onerror, on every tab (results' thumbnails and icons too).
document.addEventListener("error", (e) => {
  const im = e.target;
  if (im instanceof HTMLImageElement && im.hasAttribute("onerror") && !im.closest(".image-card, .video-card") && /closest\(/.test(im.getAttribute("onerror"))) { im.removeAttribute("onerror"); im.onerror = null; } // v336: degoog's inline handler hides this.closest('.image-card'): on a picture taken out of its card that is null and throws
  if (!(im instanceof HTMLImageElement) || !im.closest("#results-list, #at-a-glance, #media-preview-panel, .image-grid, .video-grid")) return;
  const src = im.getAttribute("src") || "";
  if (!/\/proxy\//.test(src)) return;
  const n = +(im.dataset.ctTry || 0);
  if (n >= 2) return; // out of tries: degoog's own step (fallback picture, else hide)
  e.stopPropagation();
  im.dataset.ctTry = String(n + 1);
  const base = src.replace(/#ct\d+$/, "");
  setTimeout(() => { if (im.isConnected) im.setAttribute("src", `${base}#ct${n + 1}`); }, n ? 4000 : 1500);
}, true);
// A picture with no title (the engine gave none) gets one from its page's address ("/red-kalimba-17-key" -> "Red
// kalimba 17 key"), so every card has a title line like the rest; nothing when the address has no words
const IMGU = globalThis.__ctIMGU || (globalThis.__ctIMGU = new Map());
const slugTitle = (u) => {
  let p = "";
  try { p = decodeURIComponent(new URL(u).pathname); } catch { return ""; }
  const segs = p.split("/").map((x) => x.replace(/\.[a-z0-9]{2,5}$/i, "")).filter((x) => /[a-z]{3,}/i.test(x));
  for (const seg of segs.reverse()) {
    const ws = seg.split(/[-_+.\s]+/).filter((w) => w && !(/\d/.test(w) && /[a-z]/i.test(w) && w.length > 8) && !/^[0-9a-f]{8,}$/i.test(w) && !/^\d{5,}$/.test(w));
    if (ws.filter((w) => /^[\p{L}]{2,}$/u.test(w)).length >= 2) { const t = ws.join(" ").toLowerCase(); return t[0].toUpperCase() + t.slice(1); }
  }
  return "";
};
// No title and no words in the address (open.spotify.com/album/<id>): the site's name, nothing guessed from the path
const bareTitle = (host) => {
  const w = String(host || "").split(".").slice(-2)[0] || "";
  return w && w[0].toUpperCase() + w.slice(1).toLowerCase();
};
// Titles already received, by page: a card the engine gave no title takes the one the same page has in another result
const PGT = globalThis.__ctPGT || (globalThis.__ctPGT = new Map());
const SEL = ".result-item, .image-card, .video-card";
const done = new WeakSet();
const handle = (el) => {
  if (done.has(el)) return;
  done.add(el);
  try {
    const c = el.classList;
    if (c.contains("result-item")) { row(el); siteItems(el); }
    else card(el, c.contains("image-card"));
  } catch (e) { console.warn("[clean-titles]", e); }
};
const scan = (n) => {
  if (n.matches(SEL)) handle(n);
  if (n.firstElementChild) n.querySelectorAll(SEL).forEach(handle);
};

// Command word at the END works like at the start ("ephemeral def", "boston weather", "tokyo time"), for every
// command with natural language on; the search stays as typed, the command's card goes on top, results below (like Google)
const CODE_TAIL = /\b(python|py|ruby|scala|elixir|groovy|kotlin|swift|lisp|clojure|julia|crystal|nim|js|javascript|ts|typescript|java|go|golang|rust|php|bash|sql|c\+\+|c#|csharp)$/i;
let tails = [["def", "define"], ["define", "define"], ["definition", "define"], ["meaning", "define"]];
fetch("/api/commands", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .then((j) => {
    const add = [];
    for (const c of (j && j.commands) || []) {
      if (!c.naturalLanguage || !c.trigger) continue;
      for (const w of [c.trigger, ...(c.aliases || []), ...(c.naturalLanguagePhrases || [])]) if (w) add.push([String(w).toLowerCase(), c.trigger]);
    }
    tails = [...tails, ...add].sort((x, y) => y[0].length - x[0].length);
    glance();
  })
  .catch(() => {});
// ----- page/04-early.js: weather/bang glance, early answers fetched before results, typo line -----
// Weather words anywhere ("weather in nyc tomorrow"): the leftover words are the place; no place = no card
const WX = /\b(weather|wether|forecast|temperature|temp)\b/i;
const WX_DROP = /\b(weather|wether|forecast|temperature|temp|today|tonight|tomorrow|tommorow|tmrw|now|current|currently|this|next|week|weekend|hourly|daily|10|day|radar|what'?s|whats|what|is|the|teh|how'?s|in|for|at|of|like|will|it|be)\b/gi;
// task 240: the types the PC's exam saw a wrong card of (server cxSend on every card route): none is drawn
let liveOff = [];
const bangFor = (q) => {
  const t = String(q || "").trim();
  if (!t || /(^|\s)!\S+/.test(t)) return null;
  const low = t.toLowerCase();
  for (const [w, trig] of tails) {
    if (!low.endsWith(" " + w)) continue;
    const rest = t.slice(0, t.length - w.length).trim();
    if (!rest || CODE_TAIL.test(rest)) return null;
    if (trig === "weather" && !CT.wxQuery(t)) return null; // task 240
    if (/^((what'?s|whats|what|is|the|my|current|local|right|now)\s*)+$/i.test(rest)) return `!${trig}`;
    return `!${trig} ${rest}`;
  }
  // task 240: the weather words are CT.wxQuery's ("curie temperature", "temp agency" are not the weather)
  const wq = CT.wxQuery(t);
  if (wq) return `!weather ${wq.p}`;
  return null;
};
const cardCache = new Map();
// Search whose results are already on screen (set at the end of each pass). From then on nothing goes in above them:
// a card that comes after that is kept for next time but not shown on this page
let drawnFor = "";
const markDrawn = () => {
  // task 157: the first-paint copy goes once anything but a placeholder is in the list (results, an error, "no results")
  const L = document.getElementById("results-list");
  if (L && L.firstElementChild && !L.querySelector(".skeleton-results:not(.skeleton-results--more), .skeleton-image-grid")) sk0Drop();
  if (!document.querySelector("#results-list .result-item, #results-list .image-card, #results-list .video-card")) return;
  const k = searchId();
  if (drawnFor !== k) { drawnFor = k; spdMark("first"); }
};
// ===== Speed, measured where Alex waits (v213, NEXT task 19) =====
// Per search, on this device: `first` = ms from the search's request (inline.js early: __ctT) to its results drawn,
// `box` = to the top box showing its content (no loading lines left; = first when nothing is loading), `net` = the
// request's own time (server + network), `srv` = the server's part of it (engines `e` + results hook `h`, from the
// answer's ctT), `load` = the page load's own time to first results (first search after opening degoog only). Sent
// once per search (the box filled or 30 s) to /spd; the status feed's `spd` gives p50/p90 per tab and phone/PC.
// Nothing here waits or changes what's shown.
let SPDN = 0; // searches drawn in this page's life (the first includes loading the page)
// Task 250 (feed: Forums PC load p90 66.5 s while its first/net p90 were 2.2 s): `load` is ms since the page opened, so a
// tab opened or restored in the background, or a page whose first drawn search isn't the one it opened with (a later
// tab switch or search), counted that idle time as waiting. `load` now only counts a page that stayed in view and drew
// the search it was opened with; the rest still send first/net/e/h.
const SPD_AT = (() => { try { return urlId(location.href); } catch { return ""; } })();
let SPD_HID = (() => { try { return document.visibilityState === "hidden" || !!document.prerendering; } catch { return false; } })();
try { addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") SPD_HID = true; }); } catch {}
const spdNavOk = () => { try { return !SPD_HID && urlId(location.href) === SPD_AT; } catch { return false; } };
const SPD = { key: "" };
const spdSend = () => {
  if (SPD.sent || !SPD.first) return;
  SPD.sent = true; clearTimeout(SPD.to);
  const t = SPD.t, r = (x) => (typeof x === "number" && isFinite(x) ? Math.max(0, Math.round(x)) : null);
  const th = spdTh();
  const b = { ...(th != null ? { th } : {}), ty: SPD.ty, dev: innerWidth < 700 ? "phone" : "pc", first: t ? r(SPD.first - t.t0) : null, box: t && SPD.box ? r(SPD.box - t.t0) : null, net: t && t.t1 ? r(t.t1 - t.t0) : null, e: t && t.srv ? r(t.srv.e) : null, h: t && t.srv ? r(t.srv.h) : null, kb: t && t.b ? Math.round(t.b / 1024) : null, hit: t && t.hit ? 1 : 0, hph: t && t.hit && skShown === SPD.key ? 1 : 0, ph: SPD.nav && globalThis.__ctSK0 ? r(globalThis.__ctSK0) : null, nph: SPD.nav && !globalThis.__ctSK0 ? 1 : 0, load: SPD.nav ? r(SPD.first) : null, kpLate: SPD.kpLate ? 1 : 0, noBox: SPD.box ? 0 : 1 };
  try { Object.assign(b, predFinal(SPD.q)); } catch {} // task 76: the skeleton's prediction vs the final page
  bridge("spd", {}, JSON.stringify(b)).catch(() => {});
};
// v243 (task 40): Images tab: how long the first screen's thumbnails took, request to last byte, as the browser timed
// them (Resource Timing; the grid's own <img> mostly finds the early download, page/01 mediaEarly): this search's p50
try { performance.setResourceTimingBufferSize?.(2000); } catch {}
const spdTh = () => {
  try {
    if (SPD.ty !== "images") return null;
    const from = SPD.t ? SPD.t.t0 - 50 : SPD.first - 15000;
    const d = performance.getEntriesByType("resource").filter((e) => e.startTime >= from && e.responseEnd > 0 && /\/api\/proxy\/image\?/.test(e.name))
      .sort((a, b) => a.startTime - b.startTime).slice(0, 18).map((e) => e.responseEnd - e.startTime).sort((a, b) => a - b);
    return d.length >= 3 ? Math.round(d[d.length >> 1]) : null;
  } catch { return null; }
};
// v282: the AI answer box is busy until its first text (or its Load again) is on screen
const spdBoxBusy = () => !!document.querySelector("#at-a-glance > .ct-ans.ct-snip-load, #at-a-glance > .ct-ans.ct-wx-wait, #at-a-glance > .ct-ans.ct-stk-wait, #at-a-glance > .ct-ans.ct-rcp-wait, #at-a-glance > .ct-ans > .ct-aiw > .ct-aiw-text.ct-aiw-wait, #at-a-glance > .ct-ai > .ct-aiw > .ct-aiw-text.ct-aiw-wait");
const spdMark = (what) => {
  try {
    const key = searchId(), now = performance.now();
    if (SPD.key !== key) {
      if (what !== "first") return;
      if (SPD.key && !SPD.sent) spdSend(); // the last search's report, box or not (a new search came first)
      let ty = "web"; try { ty = new URL(location.href).searchParams.get("type") || "web"; } catch {}
      const t = globalThis.__ctT, q = curQ().toLowerCase();
      clearTimeout(SPD.to);
      Object.assign(SPD, { key, ty, q, t: t && t.q === q && now - t.t0 < 120000 ? t : null, first: 0, box: 0, sent: false, kpLate: 0, nav: SPDN++ === 0 && spdNavOk(), to: 0 });
    }
    if (what === "first" && !SPD.first) {
      SPD.first = now;
      // the box's state is read after this pass (the answer pass may draw its loading lines in it)
      requestAnimationFrame(() => { if (SPD.key !== key) return; if (SPD.ty === "images") { SPD.box = SPD.box || SPD.first; SPD.to = setTimeout(spdSend, 6000); } // its thumbnails' time too
      else if (!SPD.ty || SPD.ty !== "web" || !spdBoxBusy()) { SPD.box = SPD.box || SPD.first; spdSend(); } else SPD.to = setTimeout(spdSend, 30000); });
    } else if (what === "kpLate") SPD.kpLate = 1;
    else if (what === "box" && SPD.first && !SPD.box && !spdBoxBusy()) { SPD.box = now; spdSend(); }
  } catch {}
};
// A command card on screen in the top box (degoog's own, or ours from a command word at the end: "ephemeral def").
// Task 49 (⚑ 1796784931577): once shown it IS the top box: no snippet slot is added over it (custom.css hides every
// other child of #at-a-glance under a .ct-ans, so the card vanished and the slot loaded with nothing to read)
const cmdShown = (g) => !!g && [...g.children].filter((c) => c.classList.contains("command-result")).some((c) => c.style.display !== "none" && !/^\s*Usage:/.test(c.textContent) && c.textContent.trim());
const glance = () => {
  const g = document.getElementById("at-a-glance");
  if (!g || !webTab) return;
  let q = "";
  q = curQ();
  const bang = bangFor(q);
  if (!bang) return;
  // Round 5 (task 85): weather is our own card (server /wx, page/09g wxVal); degoog's weather plugin only if ours has
  // nothing for this place
  { const e = early.get("wx"); if (/^!weather /.test(bang) && e && e.key === searchId() && e.data !== null && !(e.data && !e.data.w)) return; }
  // ...and the dictionary (task 85): our card while it's coming or in hand; degoog's define card only if ours has none
  { const e = early.get("dict"); if (/^!define /.test(bang) && e && e.key === searchId() && e.data !== null && !(e.data && !e.data.d)) return; }
  const good = [...g.querySelectorAll(".command-result")].some((c) => c.style.display !== "none" && c.parentElement?.style.display !== "none" && !/^\s*Usage:/.test(c.textContent));
  if (good) return;
  const put = (html) => {
    if (!html || g.querySelector(".ct-card")) return;
    g.style.display = "";
    g.innerHTML = `<div class="command-result ct-card">${html}</div>`;
    g.querySelectorAll("script").forEach((o) => { const n = document.createElement("script"); n.textContent = o.textContent; g.appendChild(n); });
  };
  const key = searchId();
  if (cardCache.has(bang)) { if (drawnFor !== key) put(cardCache.get(bang)); return; }
  cardCache.set(bang, "");
  fetch("/api/command", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: bang }), cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      const html = d && d.html && !/Usage:|not found|could not|no results|error/i.test(d.html.replace(/<[^>]+>/g, " ")) ? d.html : "";
      cardCache.set(bang, html);
      if (drawnFor !== key && sameSearch(key)) put(html); // results not drawn yet: nothing below it moves
    })
    .catch(() => cardCache.delete(bang));
};

// The card must be about what the search is about (v145 ⚑: "weather pgh" showed Pantnagar, India, the airport code's
// city, above ten Pittsburgh results). Once the results are in, a card with a place/subject heading that names
// neither what was asked nor what the results agree on (core resultsSubject) is asked again for that subject and
// filled in place (same card, same size: nothing under it moves); if that answer is wrong too or fails, the card
// goes (wrong data is worse than none). Every ! card with an argument goes through this, not only weather.
let cardChecked = "";
const cardCheck = () => {
  const g = document.getElementById("at-a-glance"), key = searchId();
  if (!g || !webTab || cardChecked === key) return;
  let q = "";
  q = curQ();
  const bang = bangFor(q), m = bang && /^!(\S+)\s+(.+)$/.exec(bang);
  if (!m) { cardChecked = key; return; }
  // folded copies and "more from" results count (they say what the search found); unrelated ones don't
  const titles = [...document.querySelectorAll("#results-list > .result-item")].filter((e) => !e.dataset.ctUnrel && !e.dataset.ctHide).slice(0, 10).map((e) => e.querySelector("a.result-title")?.textContent || "");
  if (titles.length < 4) return; // results still coming
  cardChecked = key;
  // Our weather card (task 85) gets the same check: a place the results don't agree on is asked again for their
  // subject and redrawn at the same size; wrong again or none -> the card goes
  const wb = m[1] === "weather" && g.querySelector(":scope > .ct-ans[data-kind=wx]:not(.ct-wx-wait)");
  if (wb && wb._wx) {
    const subj = CT.resultsSubject(titles, new RegExp(`^(${m[1]}|${WX.source.replace(/\\b/g, "")}|hourly|daily|radar|day|days|week)$`, "i"));
    if (!CT.cardOff(wb._wx.label, m[2], subj)) return;
    bridge("wx", { p: subj.slice(0, 80) }).then((j) => {
      if (!sameSearch(key) || !wb.isConnected) return;
      const a = j && j.w ? wxVal(j.w) : null;
      if (!a || CT.cardOff(a.label, m[2], subj)) { wb.remove(); return; }
      ansVal = a; wb.replaceWith(ansCard(a));
    }, () => {});
    return;
  }
  const c = [...g.querySelectorAll(".command-result")].find((x) => x.style.display !== "none" && x.querySelector("h3, h4"));
  if (!c) return;
  const head = c.querySelector(".weather-location, h3, h4")?.textContent || "";
  const subj = CT.resultsSubject(titles, new RegExp(`^(${m[1]}|${WX.source.replace(/\\b/g, "")}|hourly|daily|radar|day|days|week)$`, "i"));
  if (!CT.cardOff(head, m[2], subj)) return;
  const again = `!${m[1]} ${subj}`;
  c.dataset.ctFixing = "1"; c.style.visibility = "hidden";
  const done = (html) => {
    if (!sameSearch(key) || !c.isConnected) return;
    const t = document.createElement("div"); t.innerHTML = html || "";
    const h2 = t.querySelector(".weather-location, h3, h4")?.textContent || "";
    if (!html || CT.cardOff(h2, m[2], subj)) { c.remove(); return; }
    const inner = c.classList.contains("ct-card") || !c.querySelector(".command-result") ? c : c.querySelector(".command-result");
    inner.innerHTML = html;
    inner.querySelectorAll("script").forEach((o) => { const n = document.createElement("script"); n.textContent = o.textContent; o.replaceWith(n); });
    delete c.dataset.ctFixing; c.style.visibility = "";
    cardCache.set(bang, html);
  };
  fetch("/api/command", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: again }), cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => done(d && d.html && !/Usage:|not found|could not|no results|error/i.test(d.html.replace(/<[^>]+>/g, " ")) ? d.html : ""))
    .catch(() => done(""));
};

// Server answers a page needs for a search (typo fix + related searches, People also ask): asked as soon as the
// search's address is known (page load or a new search), in parallel with the engines. Used only if the answer is
// in hand when the results arrive, so it's drawn in the same pass; a later answer is dropped, never inserted after
// the results are on screen. data: undefined = still waiting, null = none.
const early = new Map();
// The typo fix is the same for a search on every tab: kept by what was asked, so switching tabs (whose results can
// come before the new answer) still shows the same line, in the same pass (v108: it went missing after a tab switch)
const FIXMEM = new Map();
const ask = (route, key, params) => {
  const e = { key, data: undefined, sig: JSON.stringify(params || {}) };
  early.set(route, e);
  bridge(route, params).then((j) => { e.data = j || null; if (j && Array.isArray(j.off)) liveOff = j.off; if (route === "fix") { FIXMEM.set(e.sig, e.data); if (FIXMEM.size > 50) FIXMEM.delete(FIXMEM.keys().next().value); } if (route === "kp") { safe("kp", kpPass); safe("mean", meanPass); } if (route === "wd" && !(e.data && e.data.d)) safe("kp", kpPass); if (route === "kpvs") safe("vs", vsPass); if (route === "wx") safe("wx", () => wxFill(e.key)); if (route === "dict" && !(e.data && e.data.d)) safe("glance", glance); if (route === "stk") safe("stk", () => stkFill(e.key)); if (route === "sports") safe("sports", () => spLate(e.key)); if (route === "pkg") safe("pkg", () => pkgFill(e.key)); if (route === "flt") safe("flt", () => fltFill(e.key)); if (route === "qs" && e.key === searchId()) safe("cardqs", () => document.querySelectorAll("#at-a-glance > .ct-ans .ct-snip").forEach(snipFit)); }, () => { e.data = null; if (route === "dict") safe("glance", glance); if (route === "sports") safe("sports", () => spLate(e.key)); if (route === "pkg") safe("pkg", () => pkgFill(e.key)); if (route === "flt") safe("flt", () => fltFill(e.key)); });
};
// The glance card's data also comes with the results themselves (v140, inline.js early: __ctKPW by name), so it's in
// hand in the pass that draws them even when this page's own ask is still out (a reload, a tab switch)
const kpWith = (e) => { try { const w = globalThis.__ctKPW, n = String(JSON.parse(e.sig).q || "").trim().toLowerCase(); return w && w.has(n) ? { kp: w.get(n) } : undefined; } catch { return undefined; } };
// v194: for kp the copy that came with the results wins (it carries kp.res, the results' own card, and the meanings'
// /embed shares kp.ms, which the page's own ask doesn't)
// v262: the typo answer likewise (server/11 fixWith, inline.js __ctFIXW), so a fast tab (Images) has it in the same pass
const fixWith = (e) => { try { const w = globalThis.__ctFIXW, n = String(JSON.parse(e.sig).q || "").toLowerCase().replace(/\s+/g, " ").trim(); return w && w.has(n) ? w.get(n) : undefined; } catch { return undefined; } };
// Images row (task 60): each thumbnail's width / height once loaded (by its address), so the Web tab's row draws its
// tiles in their true shapes from the start; the browser's cache then serves the row's own <img> at once
const IMRAT = new Map();
const imPre = (u) => {
  if (!u || IMRAT.has(u)) return;
  IMRAT.set(u, 0); if (IMRAT.size > 200) IMRAT.delete(IMRAT.keys().next().value);
  const i = new Image(); i.decoding = "async";
  i.onload = () => { if (i.naturalWidth && i.naturalHeight) IMRAT.set(u, Math.min(2, Math.max(0.5, i.naturalWidth / i.naturalHeight))); };
  i.src = u;
};
const ready = (route, key) => { const e = early.get(route); return e && e.key === key ? (e.data === undefined && route === "fix" ? (FIXMEM.get(e.sig) ?? fixWith(e)) : route === "kp" ? (kpWith(e) || e.data) : e.data) : undefined; };
let earlyFor = "";
const earlyStart = () => {
  const key = searchId();
  if (earlyFor === key) return;
  earlyFor = key;
  early.clear();
  newsPics.clear();
  let u;
  try { u = keyURL(key); } catch { return; }
  const q = (u.searchParams.get("q") || "").trim();
  if (!q) return;
  // !deepl: straight to DeepL with the text (your search box, your action), before anything else is asked
  const dl = CT.deeplUrl(q);
  if (dl) { location.replace(dl); return; }
  const from = (u.searchParams.get("ct_from") || "").trim();
  if (u.searchParams.get("type") === "images" && !q.startsWith("!")) visualSeen.add(qHash(q));
  tabAdd(q); // (v232: the meaning shown is the meanings row's, not guessed from this tab's earlier searches: M2b's ctx ask is gone)
  // v210: w = a page-1 Web search (its related searches count as shown), rel = this search came from a related-search tap
  const fixW = webTab && pageOf(key) <= 1 && !q.startsWith("!");
  ask("fix", key, { q, ...(u.searchParams.has("ct_keep") ? { keep: 1 } : {}), ...(u.searchParams.has("ct_acc") && from ? { acc: from } : {}), ...(fixW ? { w: 1 } : {}) });
  if (fixW) {
    ask("qs", key, { q });
    // Versions / support (endoflife.date): only the product name is sent; drawn with the results if in hand by then
    const eq = SHOW.ans !== false && CT.eolQuery(q);
    if (eq) ask("eol", key, { p: eq.slug });
    // Facts (Wikidata): only the fact asked and the subject's name are sent
    // Food calories and nutrients (task 332): a search that asks what is in a food; the server sends USDA only the food words
    const fdq = SHOW.ans !== false && !eq && CT.foodQuery(q);
    if (fdq) ask("food", key, { q });
    // More date answers (task 335): sun, moon, eclipses, a country's public holidays, on this day; only those words, the
    // browser's day and its time zone (a sun search without a place is for the time zone's city) go to the server
    const caq = SHOW.ans !== false && !eq && !fdq && CT.calQuery(q);
    if (caq) { const n = new Date(); ask("cal", key, { q, d: `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`, tz: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { return ""; } })() }); }
    // Physical constants (task 336): only the search's words go to the server, which reads NIST's CODATA listing
    const csq = SHOW.ans !== false && !eq && !fdq && !caq && CT.cstQuery(q);
    if (csq) ask("cst", key, { q });
    const wq = SHOW.ans !== false && !eq && !fdq && !caq && !csq && !CT.answer(q, Date.now(), { fx: FX }) && CT.wdQuery(q);
    if (wq) ask("wd", key, { f: wq.fact, s: wq.s, ...(wq.s2 ? { s2: wq.s2 } : {}) });
    // CMU course card: "15-213" (and "15213", which the server answers only if that course exists: it's also a ZIP)
    const cq = SHOW.ans !== false && cmuQ(q);
    if (cq && cq.level) ask("cmu", key, { id: cq.id });
    // A team's game (ESPN): short searches made of words only go to this server, which knows the team names
    // Round 5 weather card (task 85): only the place words are sent; this server finds the place and asks Open-Meteo
    // with a rounded position. Asked now, in parallel with the engines (~0.2 s vs ~1 s), so it's in hand for the results.
    const wb = SHOW.ans !== false && bangFor(q), wm = wb && /^!weather\s+(.+)$/.exec(wb);
    // Round 5 stock card (task 85): the name/ticker words only; this server finds the symbol and asks Yahoo
    const sq = SHOW.ans !== false && !wm && !eq && !cq && CT.stkQuery(q);
    // Round 5 dictionary card (task 85): only on a search that asks about the word, and only the word is sent
    const dq = SHOW.ans !== false && !wm && !eq && !cq && CT.dictQuery(q);
    if (dq) ask("dict", key, { w: dq.w });
    // Round 5 package card (task 85): the registry and the package name only
    const pq = SHOW.ans !== false && CT.pkgQuery(q);
    if (pq) ask("pkg", key, { e: pq.eco, n: pq.n });
    // Round 5 flight card (task 85): the flight number only, and only once a key is saved in Settings
    const fq = SHOW.ans !== false && SHOW.flt && CT.fltQuery(q);
    if (fq) ask("flt", key, { n: fq.n });
    if (wm) ask("wx", key, { p: wm[1].slice(0, 80) });
    else if (sq) ask("stk", key, { p: sq.p });
    else if (SHOW.ans !== false && !pq && !fq && !dq && !eq && !wq && !cq && /^[a-z][a-z .'&-]*$/i.test(q) && q.split(/\s+/).length <= 6 && !CT.answer(q, Date.now(), { fx: FX })) ask("sports", key, { q });
    // Knowledge panel: only the name is sent (this server asks Wikidata/Wikipedia); shown only if the results agree
    // (a search another card answers still gets the meaning switcher: same answer, the panel just isn't drawn)
    // Round 2 rule 5 (task 41): "X vs Y": both things' cards (only the two names are sent), for the compare card
    const vq = SHOW.kp !== false && !fdq && !CT.SNIP_CUT.includes("compare") && CT.vsQuery(q); // task 241: compare cut = nothing asked // task 332: "banana vs apple calories" is the food box's
    if (vq) ask("kpvs", key, { a: vq[0], b: vq[1] });
    if ((SHOW.kp !== false || SHOW.mean !== false) && kpWanted(q)) { ask("kp", key, { q: CT.kpQuery(q) }); if (eq || cq || fdq || caq) early.get("kp").meanOnly = true; else if (wq) early.get("kp").wdOwn = true; }
    // v194: any other wording still gets the card of what its results are about (server ctResults kp.res, by the
    // whole search's words; nothing extra is asked from here). Not for searches another answer or a site owns.
    else if (SHOW.kp !== false && !fdq && !caq && kpAny(q)) early.set("kp", { key, data: undefined, sig: JSON.stringify({ q: q.toLowerCase() }) });
    // Images row (spec 12): the image search starts now, in parallel, for clearly visual searches: picture words, or
    // a search you opened the Images tab for in the last 12 h (degoog still has that image search cached)
    // ...or when the needs call (one GPU pass, asked now) says pictures serve this search better than an even split
    // of the formats (1 / number of formats). No AI answer: picture searches only, as before.
    // (imPre / IMRAT: top of this file)
    const imgGo = () => {
      if (early.get("img")?.key === key) return;
      const e = { key, data: undefined };
      early.set("img", e);
      fetch(`/api/search?q=${encodeURIComponent(q)}&type=images`, BG).then((x) => (x.ok ? x.json() : null))
        .then((j) => {
          e.data = j && Array.isArray(j.results) && !j.ctFall ? j : null; // task 44: a stand-in (empty tab) is no box
          // Image AI scores the row's pictures now, in parallel with the web results
          if (e.data && VISON) { visKey(); visAsk(q, [...new Set(e.data.results.slice(0, 40).map((x) => origOf(x.thumbnail || "")).filter(Boolean))]); }
          // task 60: the row's first pictures load now too, so their tiles are drawn in their true shapes (IMRAT)
          if (e.data) for (const x of e.data.results.slice(0, 16)) imPre(x && x.thumbnail);
        }, () => { e.data = null; });
    };
    // One search of another degoog type (news, forums, science), kept for this page as early[name]
    const typeGo = (name, type) => {
      if (early.get(name)?.key === key) return;
      const e = { key, data: undefined };
      early.set(name, e);
      const t0 = performance.now(); // task 276: one time per fetch kind (request -> answer read), never the search text
      const timed = () => { try { bridge("spd", {}, JSON.stringify({ bg: type, ms: Math.round(performance.now() - t0) })).catch(() => {}); } catch {} };
      fetch(`/api/search?q=${encodeURIComponent(q)}&type=${type}`, BG).then((x) => (x.ok ? x.json() : null))
        .then((j) => { e.data = j && Array.isArray(j.results) && !j.ctFall ? j : null; timed(); }, () => { e.data = null; });
    };
    const pic = SHOW.img !== false && !shaped(q) && (CT.visualQ(q) || visualSeen.has(qHash(q)));
    if (pic) imgGo();
    if (!shaped(q)) {
      const e = { key, data: undefined };
      early.set("needs", e);
      bridge("needs", { q }).then((j) => {
        e.data = j && j.n ? j.n : null;
        const f = e.data && CT.fmtShares(e.data.f);
        if (f && SHOW.img !== false && f.image > 1 / Object.keys(f).length) imgGo();
        // Forums, Top stories, papers (M2): fetched only when the block could beat the last result on the first
        // screen (share x a perfect fit > the server's measured cutoff, core blockGo)
        const go = (k) => CT.blockGo(CT.blockShare(f, e.data && e.data.b, k), e.data && e.data.cut);
        if (SHOW.forum !== false && go("forums") && CT.forumsAsked(e.data)) typeGo("forums", "forums"); // task 139 (b): no box, no fetch
        if (SHOW.news !== false && go("news")) typeGo("news", "news");
        if (SHOW.papers !== false && go("papers")) typeGo("papers", "science");
      }, () => { e.data = null; });
    }
    // Top stories: the News search starts now, in parallel, only for a search that looked like news last time
    if (SHOW.news && !shaped(q) && newsy.has(qHash(q))) typeGo("news", "news");
  }
  // Other tabs: the same Wikidata answer, for the meaning switcher only (cached on the server for 12 h, so a search
  // already made on Web costs nothing more)
  else if (pageOf(key) <= 1 && SHOW.mean !== false && kpWanted(q, true)) { ask("kp", key, { q: CT.kpQuery(q) }); early.get("kp").meanOnly = true; }
};

// Typo fix line above the results (Web tab), and learning from your results
const nearWord = (a, b) => {
  const lim = Math.max(1, Math.round(a.length / 3));
  if (Math.abs(a.length - b.length) > lim || a === b) return false;
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const r = [i];
    for (let j = 1; j <= b.length; j++) r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = r;
  }
  return p[b.length] <= lim;
};
const lower = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
const wordsOf = (s) => lower(s).replace(/[^\p{L}\p{N}']+/gu, " ").trim().split(" ").filter(Boolean);
let extrasFor = "";
const extras = () => {
  if (extrasFor === searchId()) return;
  const list = document.getElementById("results-list");
  if (!list || !list.querySelector(".result-item, .image-card, .video-card")) return;
  const key = (extrasFor = searchId());
  document.querySelectorAll("#ct-fix").forEach((e) => e.remove());
  let q = "", from = "";
  try {
    const u = keyURL(key);
    q = (u.searchParams.get("q") || "").trim();
    from = (u.searchParams.get("ct_from") || "").trim();
  } catch {}
  if (!q) return;
  const go = (text, extra) => goTo(text, extra, key);
  // What this page's results say: titles, descriptions and site addresses of the first 10 shown
  // (every tab: result rows, image and video cards; v133)
  const rows = [...list.querySelectorAll(".result-item, .image-card, .video-card")].filter((r) => r.style.display !== "none").slice(0, 10);
  const text = ` ${rows.map((r) => `${r.textContent} ${(r.querySelector("a.result-title, a[href]") || {}).href || ""}`).join(" ").toLowerCase().replace(/[^\p{L}\p{N}']+/gu, " ")} `;
  const count = (w) => text.split(` ${w} `).length - 1;
  if (webTab && rows.length && PERS) { // the typo fixer learns words only with Personalized results on (M1)
    const t = rows.filter((r) => r.classList.contains("result-item")).map((r) => (r.querySelector("a.result-title") || {}).textContent || "");
    bridge("learn", {}, JSON.stringify({ t })).catch(() => {});
  }
  ((j) => {
      // v189: the server read what was meant from the results and searched that (server/07 meantSwap): shown like a fix
      const mt = globalThis.__ctMEANT;
      let kept = false; try { kept = keyURL(key).searchParams.has("ct_keep"); } catch {}
      if (mt && !kept && mt.q === lower(q) && mt.to) j = { ...(j || {}), fix: mt.to, dym: null, words: [] };
      if (!j || !sameSearch(key) || !list.isConnected) return; // not in hand when the results came: dropped
      // Fixes that weren't sure before searching, like Google's "Did you mean": offered (never forced) only when
      // the results never use the typed word but clearly use one of its candidates (so names your results
      // know, like "Vitamix", stay as typed). Tap it once and that fix happens by itself from then on
      // One answer per search on every tab (v133: it showed on Web only): the first tab that decides it (Web's
      // results are the widest signal) is remembered for this search, so the other tabs say the same
      const dkey = wordsOf(q).join(" ");
      let dym = null, known = false;
      try { const v = JSON.parse(sessionStorage.getItem("ct-dym") || "{}")[dkey]; if (typeof v === "string") { dym = v || null; known = true; } } catch {}
      if (!known && !from && j.words && j.words.length) {
        const out = lower(j.fix || q).split(" ");
        let changed = false;
        const tokens = text.trim().split(" ").length;
        for (const { w, c, p } of j.words) {
          if (count(w)) continue;
          let best = null, bn = 1;
          // A candidate only counts when the results use it well beyond chance: 4x more than everyday English would
          for (const x of c) { const n = count(x); if (n > bn && n > 4 * tokens * ((p && p[x]) || 0)) { bn = n; best = x; } }
          // ...or the word or word pair the results use most that is a couple of letters away (new names:
          // "asurascxns" -> "asura scans" when the results keep saying "Asura Scans")
          if (w.length >= 4) {
            const tk = text.trim().split(" "), seen = new Map();
            tk.forEach((x, k) => { for (const y of [x, k + 1 < tk.length ? `${x} ${tk[k + 1]}` : ""]) if (y) seen.set(y, (seen.get(y) || 0) + 1); });
            for (const [y, n] of seen) if (n > bn && !/\d/.test(y) && nearWord(w, y.replace(/ /g, ""))) { bn = n; best = y; }
          }
          if (best) { for (let k = 0; k < out.length; k++) if (out[k] === w) out[k] = best; changed = true; }
        }
        if (changed) dym = out.join(" ");
      }
      if (!known && !dym && !from && j.dym) dym = lower(j.dym);
      // Keep words the results do use, written joined to a neighbour ("open ai" when they say "OpenAI")
      if (dym) {
        const qw = lower(j.fix || q).split(" "), dw = dym.split(" ");
        if (qw.length === dw.length) {
          for (let k = 0; k < qw.length; k++) if (dw[k] !== qw[k] && ((k > 0 && count(qw[k - 1] + qw[k])) || (k + 1 < qw.length && count(qw[k] + qw[k + 1])))) dw[k] = qw[k];
          dym = dw.join(" ") === qw.join(" ") ? null : dw.join(" ");
        }
      }
      // spelling the same words with other punctuation ("sign-in" / "sign in") is no fix (v133)
      if (dym && wordsOf(dym).join(" ") === dkey) dym = null;
      if (!known && !from) { try { const m = JSON.parse(sessionStorage.getItem("ct-dym") || "{}"); m[dkey] = dym || ""; const ks = Object.keys(m); for (const k of ks.slice(0, Math.max(0, ks.length - 50))) delete m[k]; sessionStorage.setItem("ct-dym", JSON.stringify(m)); } catch {} }
      const link = (s, href) => { const a = document.createElement("a"); a.href = href; a.textContent = s; return a; };
      // Like Google: the fixed words in bold italics, the rest plain
      const marked = (s, href) => {
        const a = document.createElement("a");
        a.href = href;
        // a word counts as typed when it matches one of the typed words letter for letter (punctuation aside)
        const was = new Set(wordsOf(q));
        s.split(" ").forEach((w, k) => {
          if (k) a.append(" ");
          if (wordsOf(w).every((x) => was.has(x))) a.append(w);
          else { const b = document.createElement("b"), i = document.createElement("i"); i.textContent = w; b.append(i); a.append(b); }
        });
        return a;
      };
      if (j.fix || dym) {
        const box = document.createElement("div");
        box.id = "ct-fix";
        const l1 = document.createElement("div");
        if (j.fix) {
          l1.append("Showing results for ", marked(j.fix, go(j.fix)));
          const l2 = document.createElement("div");
          l2.className = "ct-fix-alt";
          // v189 ⚑: the typed words as they are, not an exact-phrase search (quotes left a misspelling with almost no
          // results); the server is told first, so this search isn't fixed again (server/07 KEPT)
          const alt = link(q, go(q, { ct_keep: "1" }));
          alt.addEventListener("click", (e) => { e.preventDefault(); const h = alt.href; Promise.race([bridge("fix", { q, keep: 1 }).catch(() => {}), new Promise((r) => setTimeout(r, 1500))]).then(() => { location.href = h; }); });
          l2.append("Search instead for ", alt);
          box.append(l1, l2);
        } else {
          l1.append("Did you mean: ", marked(dym, go(dym, { ct_from: q, ct_acc: "1" })));
          box.append(l1);
        }
        // its own steady line on every tab: no fade, drawn with the results
        (document.getElementById("results-main") || list.parentElement).prepend(box);
        lineUp();
      }
      // v229 (SPEC.md; Alex twice: "not sure if i really need this", "im honestly not finding them too helpful"): no
      // Related searches row. Cut, not a setting: it didn't earn its place (SPEC.md "Earns its place"), and the
      // address bar's own suggestions already do this job where Alex starts searches
    })(ready("fix", key));
};

// ----- page/05-sites-tools.js: site choices menu, People also ask, Tools (advanced search) -----
// ===== Site choices, People also ask, and search Tools =====
const rowHost = (x) => { const w = x.querySelector(".result-actions"); return w ? w.dataset.host || "" : ""; };
// ===== Sites: Show / Hide, one rounded group in each result's menu =====
// Stored in degoog's own block list, through degoog's Settings routes with your Settings sign-in, so
// degoog applies it on the server on every tab. Task 88 (Alex 2026-12-11, ranking rework): your side is Hide only.
// Prefer and Lower left the menu and the order; entries saved before stay in degoog's score list, unapplied
// (reversible), and show here as Show.
const SITE_CHOICES = [["normal", "Show"], ["hide", "Hide"]];
const siteOf = (host) => { const h = String(host || "").toLowerCase().replace(/^www\./, ""); return (h && CT.regDomain(h, PSL())) || h; };
const siteItems = (el) => {
  const menu = el.querySelector(".result-actions-menu");
  const host = rowHost(el);
  if (!menu || !host || menu.querySelector(".ct-seg")) return;
  const cur = SITES[siteOf(host)] === "hide" ? "hide" : "normal";
  const seg = mk("div", "ct-seg");
  seg.setAttribute("role", "group");
  seg.setAttribute("aria-label", `Results from ${siteOf(host)}`);
  for (const [v, label] of SITE_CHOICES) {
    const b = mk("button", "ct-seg-b", label);
    b.type = "button";
    b.dataset.ctSite = v;
    b.setAttribute("aria-pressed", String(v === cur));
    seg.append(b);
  }
  menu.prepend(seg);
  // Quick view (spec 11) and archived copy (spec 10): nothing is asked until you tap them
  if (SHOW.qv !== false) {
    const qv = mk("button", "degoog-menu-item ct-arch ct-qv-b", "Quick view");
    qv.type = "button";
    qv.setAttribute("role", "menuitem");
    menu.append(qv);
  }
  if (SHOW.arch !== false) {
    const ar = mk("button", "degoog-menu-item ct-arch", "Open archived copy");
    ar.type = "button";
    ar.setAttribute("role", "menuitem");
    menu.append(ar);
  }
};
// Tap: a new tab opens at once (so the browser allows it) and goes to the copy the server found: archive.today first
// for paywalled sites, else the Wayback Machine, else Ghostarchive; none -> archive.today's save page
onClick(".ct-arch:not(.ct-qv-b)", async (e, b) => {
  e.preventDefault();
  e.stopPropagation();
  const el = b.closest(".result-item");
  const a = el && el.querySelector("a.result-title");
  const u = (el ? resultUrl(el) : "");
  if (!u) return;
  let pw = false;
  try { pw = CT.paywalled(new URL(u).hostname, PSL()); } catch {}
  const menu = b.closest(".result-actions-menu");
  if (menu) menu.hidden = true;
  const w = window.open("", "_blank");
  if (w) { try { w.opener = null; w.document.title = "Archived copy"; w.document.body.textContent = "Finding an archived copy…"; } catch {} }
  const j = await bridge("arch", { u, ...(pw ? { pw: 1 } : {}) }).catch(() => null);
  const to = (j && j.a && /^https:\/\//.test(j.a.url) && j.a.url) || `https://archive.ph/?url=${encodeURIComponent(u)}`;
  if (w && !w.closed) w.location.replace(to); else location.assign(to);
}, true);
const settingsFetch = (path, body) => {
  let tok = null;
  try { tok = sessionStorage.getItem("degoog-settings-token"); } catch {}
  const h = body ? { "Content-Type": "application/json" } : {};
  if (tok) h["x-settings-token"] = tok;
  return fetch(path, body ? { method: "POST", headers: h, credentials: "same-origin", body: JSON.stringify(body) } : { headers: h, credentials: "same-origin" });
};
// Returns "" when saved, null when degoog didn't answer (the outbox keeps it), else what to tell the user
const saveSite = async (site, pref, wasHidden) => {
  const bad = (r) => (r.status === 401 ? "Sign in to Settings first" : r.status === 404 || r.status === 429 || r.status >= 500 ? null : "Couldn't save");
  try {
    if (wasHidden && pref !== "hide") {
      const g = await settingsFetch("/api/settings/general");
      if (!g.ok) return bad(g);
      const j = await g.json();
      // degoog leaves a very long list out of this answer: writing it back would erase it
      if (j.degoogOversizedFields && j.degoogOversizedFields.domainBlockList) return "Block list too long: change it in Settings";
      const w = await settingsFetch("/api/settings/field", { key: "domainBlockList", value: CT.unblockText(j.domainBlockList || "", site) });
      if (!w.ok) return bad(w);
    }
    if (pref !== "hide") return ""; // Show = the block line goes; a score line saved before task 88 stays as it was
    const r = await settingsFetch("/api/settings/domain-action", { kind: "block", source: site });
    return r.ok ? "" : bad(r);
  } catch { return null; }
};
onClick(".ct-seg-b", async (e, b) => {
  e.preventDefault();
  e.stopPropagation();
  const wrap = b.closest(".result-actions"), menu = b.closest(".result-actions-menu"), seg = b.closest(".ct-seg");
  const site = siteOf(wrap ? wrap.dataset.host : ""), pref = b.dataset.ctSite;
  if (!site || !seg || seg.dataset.busy) return;
  seg.dataset.busy = "1";
  // a newer choice for this site replaces one still waiting to be sent
  const mine = (x) => x.k === "site" && x.d.site === site;
  const was = SITES[site] === "hide" || outAll().some((x) => mine(x) && x.d.was);
  outDrop(mine);
  let msg = await saveSite(site, pref, was);
  delete seg.dataset.busy;
  // no answer: kept and sent later, and the page follows your tap now
  if (msg === null) { outAdd("site", { site, pref, was }); outFlush(); msg = ""; }
  // Problem: said inside the menu, which stays open (fixed-height line, so the menu doesn't change size twice)
  let note = menu && menu.querySelector(".ct-seg-note");
  if (msg) { if (!note && menu) { note = mk("div", "ct-seg-note"); seg.after(note); } if (note) note.textContent = msg; return; }
  if (note) note.remove();
  if (pref === "normal") delete SITES[site]; else SITES[site] = pref;
  saveSites();
  // The server reads the lists again, so the Settings list shows this choice too
  if (!outAll().some(mine)) bridge("sites", {}).then(takeSites).catch(() => {});
  if (menu) menu.hidden = true;
  const tg = wrap && wrap.querySelector(".result-actions-toggle");
  if (tg) tg.setAttribute("aria-expanded", "false");
  document.querySelectorAll(".ct-seg").forEach((g) => { const h = g.closest(".result-actions"); if (h && siteOf(h.dataset.host) === site) g.querySelectorAll(".ct-seg-b").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.ctSite === pref))); });
  // Your tap, so this page follows at once: Hide takes that site's results away (nothing else moves)
  const list = document.getElementById("results-list");
  if (!list || pref !== "hide") return;
  [...list.querySelectorAll(".result-item")].filter((x) => siteOf(rowHost(x)) === site).forEach((x) => { x.style.display = "none"; x.dataset.ctHide = "1"; });
}, true);

// People also ask: tap a question to see the best answer degoog finds for it. Placed like every box (v199, page/08
// placeAt): its worth = the needs call's "questions" block share x the mean fit of its best 3 questions (the answer
// AI scores them against the search in /qs, the results' own scale); before the first result worth less, not drawn
// when it beats none of them; only questions worth the result they push down stay (CT.blockPick). No AI: after the
// 3rd result, as before.
const QA_ANS = new Map();
// The answer: of the question's top 8 results, the passage the answer AI (a reranker on the PC's GPU) says answers it
// best; too weak an answer = no answer. Without the AI: the first result with a description.
const qaGet = (text) => QA_ANS.get(text) || QA_ANS.set(text, fetch(`/api/search?q=${encodeURIComponent(text)}`, BG).then((r) => (r.ok ? r.json() : null))
  .then(async (sj) => {
    // Only results about the question's own words ("nose", "dry"), not just its question word ("why")
    const c = (sj && Array.isArray(sj.results) ? sj.results : []).filter((x) => x && x.url && x.snippet).slice(0, 8).filter((x) => CT.qaAbout(text, `${x.title || ""} ${x.snippet}`));
    if (!c.length) return null;
    const strip = (t) => String(t || "").replace(/<[^>]+>/g, "").trim();
    const j = await bridge("rank", {}, JSON.stringify({ q: text, d: c.map((x) => `${strip(x.title)}. ${strip(x.snippet)}`) })).catch(() => null);
    if (!j || !Array.isArray(j.s)) return c[0];
    let bi = -1;
    j.s.forEach((v, i) => { if (typeof v === "number" && (bi < 0 || v > j.s[bi])) bi = i; });
    return bi >= 0 && j.s[bi] >= 0.02 ? c[bi] : null; // the best of them unless none is about the question at all
  }).catch(() => null)).get(text);
let paaFor = "";
// 3rd visible result right now (degoog can redraw the list after People also ask was requested)
const paaAnchor = () => [...(document.getElementById("results-list")?.querySelectorAll(".result-item, .ct-grp") || [])].filter((x) => x.style.display !== "none" && !x.classList.contains("ct-grouped"))[2];
let paaBox = null, paaAt = null;
const paaPut = (box) => { const at = paaAt ? placeAt(paaAt.worth, paaAt.share) : null; if (at && at.before) at.before.before(box); else if (!at) paaAnchor()?.after(box); };

const paa = () => {
  if (!webTab) return;
  if (paaFor === searchId()) {
    // list was redrawn and took the box with it: put it back
    if (paaBox && !paaBox.isConnected) paaPut(paaBox);
    return;
  }
  const list = document.getElementById("results-list");
  if (!list) return;
  const rows = [...list.querySelectorAll(".result-item")].filter((x) => x.style.display !== "none");
  if (rows.length < 4) return;
  const key = (paaFor = searchId());
  let q = "";
  try { q = (keyURL(key).searchParams.get("q") || "").trim(); } catch {}
  const page = pageOf(key);
  const old = document.getElementById("ct-qa");
  if (old) old.remove();
  paaBox = null;
  if (!q || page > 1 || q.startsWith("!") || shaped(q)) return;
  ((j) => {
      // Not in hand when the results came (or none): dropped for this search
      if (!j || !Array.isArray(j.q)) return;
      if (j.q.length < 2) return;
      paaAt = null;
      let qs = j.q;
      const fmt = fmtNow(), share = CT.blockShare(fmt, ready("needs", key)?.b, "questions");
      if (fmt && share != null && Array.isArray(j.s) && j.s.length === j.q.length) {
        const worth = CT.boxWorth({ v: share }, j.s, "v");
        const at = placeAt(worth, share, fmt);
        if (at) {
          if (!at.before) return; // worth more than none of the results: not drawn
          qs = CT.blockPick(j.q.map((t, i) => ({ t, ai: j.s[i] })), share, at.nw, 4, 2, at.nws).map((x) => x.t); // v229: count by worth, no cap
          if (qs.length < 2) return;
          paaAt = { worth, share };
        }
      }
      if (!CT.dictAsk(q)) qs = qs.filter((t) => !CT.dictAsk(t)); // v216 (task 17): no "what does x mean?" unless asked
      { const w = CT.relWords(q); if (w.length) qs = qs.filter((t) => CT.matchShare(w, t) > 0); } // v256 (task 58): a question naming none of the search's content words ("Why is it called tailgating?") never shows
      if (qs.length < 2) return;
      const box = document.createElement("div");
      box.id = "ct-qa";
      const h = document.createElement("h3");
      h.textContent = "People also ask";
      box.append(h);
      // Words written the way your results write them ("putty" -> "PuTTY", "paris" -> "Paris"): a form with capitals
      // inside it (PuTTY, iPhone, NASA) from titles or text, or a capitalised word the result text writes that way
      // mid-sentence most of the time (names); title case ("Day Old Tea") never counts
      const cased = new Map(), mid = new Map();
      const add = (m, k, w) => { const x = m.get(k) || new Map(); x.set(w, (x.get(w) || 0) + 1); m.set(k, x); };
      // ALL-CAPS in a title is shouting ("WHY - English meaning"), not how the word is spelled: titles teach only
      // mixed forms (PuTTY, iPhone); acronyms (NASA) are learned from the descriptions
      for (const r of document.querySelectorAll("#results-list .result-item :is(.result-title, .result-snippet)")) { const ttl = r.classList.contains("result-title"); for (const w of r.textContent.match(/[\p{L}\p{N}][\p{L}\p{N}'+.#-]*/gu) || []) if (/\p{Lu}/u.test(w.slice(1)) && !(ttl && w === w.toUpperCase())) add(cased, w.toLowerCase(), w); }
      for (const r of document.querySelectorAll("#results-list .result-item .result-snippet")) {
        const toks = r.textContent.split(/\s+/);
        for (let i = 1; i < toks.length; i++) { const w = toks[i].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""); if (w && !/[.!?:…]$/.test(toks[i - 1])) add(mid, w.toLowerCase(), w); }
      }
      const pick = (k) => {
        const c = cased.get(k);
        if (c) return [...c].sort((a, b) => b[1] - a[1])[0][0];
        const m = mid.get(k);
        if (!m) return null;
        const up = [...m].filter(([w]) => /^\p{Lu}/u.test(w)).reduce((n, [, v]) => n + v, 0), all = [...m].reduce((n, [, v]) => n + v, 0);
        return up >= 2 && up * 3 >= all * 2 ? k[0].toUpperCase() + k.slice(1) : null;
      };
      const fixCase = (t) => t.replace(/[\p{L}\p{N}][\p{L}\p{N}'+.#-]*/gu, (w, i) => {
        const k = w.toLowerCase(), m = mid.get(k);
        const lowMostly = m && [...m].filter(([x]) => x === k).reduce((n, [, v]) => n + v, 0) * 2 > [...m].reduce((n, [, v]) => n + v, 0);
        const best = pick(k) || (lowMostly ? k : w); // no evidence either way: as the suggestion wrote it
        if (i === 0 && CT.QA_LEAD.test(k)) return k[0].toUpperCase() + k.slice(1); // "Why", never "WHY"
        return i === 0 ? best[0].toUpperCase() + best.slice(1) : best;
      });
      // Answers are fetched as the box comes near the screen, so a tap shows one at once; a question no page answers
      // is taken out before you get to it (no "Search for" stand-ins); fewer than 2 left: no box
      const get = qaGet;
      // One page answers one question: a page already answering another question isn't repeated under this one
      const used = new Map();
      const own = (text) => (top) => { if (!top) return null; const u = used.get(top.url); if (u && u !== text) return null; used.set(top.url, text); return top; };
      const drop = (d) => { d.remove(); if (box.querySelectorAll("details").length < 2) { box.remove(); if (paaBox === box) paaBox = null; } }; // gone for good (not put back after a redraw)
      const items = [];
      for (const raw of qs) {
        const text = fixCase(raw);
        const d = document.createElement("details");
        const s = document.createElement("summary");
        s.textContent = text;
        const body = document.createElement("div");
        body.className = "ct-qa-a";
        d.append(s, body);
        // The answer is drawn into the closed row as soon as it arrives (v147 ⚑: "load them before I tap, in the
        // background"): opening shows it at once. Only a tap before it arrived shows the wait.
        const fill = (top) => {
            if (body.dataset.done) return;
            body.dataset.done = "1";
            body.textContent = "";
            // No page answers it: the row goes, but never while it's on screen (nothing you see moves): then it goes
            // once scrolled away; opened before that, it says so
            if (!top) {
              const r = d.getBoundingClientRect();
              if (r.bottom < 0 || r.top > innerHeight || !("IntersectionObserver" in window)) { drop(d); return; }
              body.dataset.none = "1";
              const o = new IntersectionObserver((es) => { if (es.some((e) => !e.isIntersecting) && !d.open) { o.disconnect(); drop(d); } });
              o.observe(d);
              d.addEventListener("toggle", () => { if (d.open && body.dataset.none) body.textContent = "No page answers this one directly."; });
              return;
            }
            // Same order and look as a result: answer, then site icon + name, then the page title
            const p = document.createElement("p");
            p.className = "ct-qa-text";
            let t = String(top.snippet).replace(/<[^>]+>/g, "").trim();
            const dm = /^([A-Z][a-z]{2,8}\.? \d{1,2}, \d{4})\s*(?:\.\.\.|…|·|-|—)\s*/.exec(t);
            if (dm) { t = t.slice(dm[0].length); const ds = document.createElement("span"); ds.className = "result-date"; ds.textContent = `${dm[1]} · `; p.append(ds); }
            p.append(t);
            // The source: one tappable row (v147 ⚑ "the answers' UI"): icon, then the page title over the site name,
            // sized like a sitelink, not a second full-size result under the answer
            const src = document.createElement("a");
            src.className = "ct-qa-src";
            src.href = top.url;
            let host = "";
            host = hostOf(top.url);
            const ic = document.createElement("span");
            ic.className = "ct-qa-ic";
            if (top.favicon) { const im = document.createElement("img"); im.src = top.favicon; im.alt = ""; im.onerror = () => { im.remove(); ic.textContent = (host[0] || "").toUpperCase(); }; ic.append(im); } else ic.textContent = (host[0] || "").toUpperCase();
            const tx = document.createElement("span");
            tx.className = "ct-qa-st";
            const tt = document.createElement("span");
            tt.className = "ct-qa-tt";
            tt.textContent = cleanTitle(top.title || top.url, top.url);
            const cite = document.createElement("cite");
            cite.textContent = host;
            tx.append(tt, cite);
            src.append(ic, tx);
            body.append(p, src);
        };
        d.addEventListener("toggle", () => { if (d.open && !body.dataset.done && !body.textContent) body.textContent = "Loading…"; });
        items.push([d, text, fill]);
        box.append(d);
      }
      // Every answer is asked for as soon as the box is drawn, in the background (after the page's own work, one
      // after another so the questions' searches don't all hit the engines at once)
      idle(() => items.reduce((pr, [d, text, fill]) => pr.then(() => get(text).then(own(text)).then((top) => { if (sameSearch(key)) fill(top); })), Promise.resolve()), 400);
      paaBox = fadeIn(box);
      paaPut(box);
    })(ready("qs", key));
};

// Tools, like Google's advanced search: a small link beside the tabs opens the fields, filled from your search
const advParse = (q) => {
  const o = { all: "", exact: "", none: "", site: "", ft: "" };
  let s = ` ${q} `;
  s = s.replace(/\s"([^"]+)"/, (m, x) => { o.exact = x; return " "; });
  s = s.replace(/\ssite:(\S+)/i, (m, x) => { o.site = x; return " "; });
  s = s.replace(/\sfiletype:(\S+)/i, (m, x) => { o.ft = x; return " "; });
  const none = [];
  s = s.replace(/\s-(\S+)/g, (m, x) => { none.push(x); return " "; });
  o.none = none.join(" ");
  o.all = s.replace(/\s+/g, " ").trim();
  return o;
};
// v226 (task 18): the tab strip swipes on a phone, so the tab in use (Videos, last) could sit off screen with no tab
// looking selected. Brought into view once per drawn tab, so it never fights a swipe; only the strip moves.
const tabSee = () => {
  const row = document.getElementById("results-tabs"), a = row && row.querySelector(".results-tab.active");
  if (!a || a.__ctSeen || !row.clientWidth) return;
  a.__ctSeen = true;
  const r = row.getBoundingClientRect(), t = a.getBoundingClientRect();
  if (t.left < r.left || t.right > r.right) row.scrollLeft += t.left - r.left - (r.width - t.width) / 2;
};
const tools = () => {
  const tabs = document.getElementById("results-tabs");
  if (!tabs || !tabs.firstElementChild || document.getElementById("ct-tools")) return;
  const t = document.createElement("button");
  t.type = "button";
  t.id = "ct-tools";
  t.textContent = "Tools";
  t.setAttribute("aria-expanded", "false");
  tabs.append(t);
  t.addEventListener("click", () => {
    let f = document.getElementById("ct-adv");
    if (f) { f.remove(); t.setAttribute("aria-expanded", "false"); topGap(); return; }
    t.setAttribute("aria-expanded", "true");
    let q = "";
    q = qRaw();
    const o = advParse(q);
    f = document.createElement("form");
    f.id = "ct-adv";
    for (const [k, label, ph] of [["all", "All these words"], ["exact", "This exact phrase"], ["none", "None of these words"], ["site", "Site or domain", "reddit.com"], ["ft", "File type", "pdf"]]) {
      const l = document.createElement("label");
      const sp = document.createElement("span");
      sp.textContent = label;
      const i = document.createElement("input");
      i.name = k;
      i.value = o[k];
      i.autocomplete = "off";
      i.setAttribute("autocapitalize", "off");
      if (ph) i.placeholder = ph;
      l.append(sp, i);
      f.append(l);
    }
    const btn = document.createElement("button");
    btn.type = "submit";
    btn.textContent = "Search";
    f.append(btn);
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const v = (k) => (f.elements[k].value || "").trim();
      const parts = [v("all")];
      if (v("exact")) parts.push(`"${v("exact").replace(/"/g, "")}"`);
      for (const w of v("none").split(/\s+/)) if (w) parts.push(`-${w.replace(/^-+/, "")}`);
      if (v("site")) parts.push(`site:${v("site").replace(/^https?:\/\//, "").replace(/\/.*$/, "")}`);
      if (v("ft")) parts.push(`filetype:${v("ft").replace(/^\./, "")}`);
      const nq = parts.filter(Boolean).join(" ");
      if (nq) { const to = goTo(nq); if (!goSearch(to)) location.href = to; } // task 344.5: in place, as a tab
    });
    tabs.after(f);
    topGap();
    if (!TOUCH.matches) f.elements.all.focus();
  });
};


const FLAG_NOTE_MAX = 20000; // only an accident guard: a long note never sends itself at the end
// ----- page/06-flag.js: ⚑ Report box -----
// ⚑ at the right end of the tab row (phone and PC): "What's wrong? (optional)" + Save keeps the search, your note and
// its top 10 results on your server. Nothing else shows (no count, no send link): the PC's watcher sends it to the
// Report session as soon as it's saved. Anything about the box itself goes in the same box.
// The whole results page in order, one short line per block, as it reads on screen (v116: a report about something
// below the visible part had nothing to show what it looked like): results with site, title and snippet start,
// folds, rows and boxes with their heading and size
const flagPage = () => {
  const out = [], T = (e, n) => ((e && e.textContent) || "").replace(/\s+/g, " ").trim().slice(0, n);
  const list = document.getElementById("results-list");
  for (const el of list ? list.children : []) {
    if (out.length >= 60) break;
    if (el.style.display === "none" || !el.getClientRects().length) continue;
    if (el.classList.contains("result-item")) {
      const cite = T(el.querySelector("cite"), 40), t = T(el.querySelector("a.result-title"), 70), sn = T(el.querySelector(".result-snippet"), 50);
      const sl = el.querySelectorAll(".ct-sl-t").length, th = el.querySelector(".result-thumbnail, .result-thumbnail-wrap img") ? " +pic" : "";
      out.push(`result ${cite} | ${t} | ${sn}${sl ? ` +${sl} sitelinks` : ""}${th}`);
    } else {
      const h = T(el.querySelector("h3, .ct-gh, .ct-fold-b, summary, .ct-kp-name, .ct-ans-l, b"), 60) || T(el, 60);
      const n = el.querySelectorAll("a[href]").length;
      out.push(`${(el.className || el.tagName).toString().split(" ").filter((c) => c.startsWith("ct-") || c === "result-item").join(".") || el.tagName.toLowerCase()} | ${h}${n > 1 ? ` (${n} links)` : ""}`);
    }
  }
  return out;
};
const flagTop = () => {
  const out = [];
  for (const el of document.querySelectorAll("#results-list .result-item, #results-list .image-card, #results-list .video-card")) {
    if (el.style.display === "none") continue;
    const a = el.querySelector("a.result-title") || el.querySelector("a[href]");
    const url = resultUrl(el);
    if (!/^https?:/.test(url)) continue;
    const ai = AIW.get(aiKey(url));
    out.push({ ai: ai && typeof ai.p === "number" ? Math.round(ai.p * 1000) / 1000 : null, url, title: (((el.querySelector("a.result-title, .image-title, .video-title") || a || {}).textContent) || "").trim().slice(0, 200), snippet: (el.querySelector(".result-snippet")?.textContent || "").trim().slice(0, 300) });
    if (out.length >= 10) break;
  }
  return out;
};
// Task 100: the full text of each top box (#at-a-glance child) as drawn, and what the page was handed for this search
// but didn't show: per fetched route, the data fields whose text appears nowhere on the page
const flagGlance = () => {
  const g = document.getElementById("at-a-glance"), out = [];
  if (!g) return out;
  for (const el of g.children) {
    if (el.style.display === "none" || el.hidden || !el.getClientRects().length) continue;
    out.push({ box: `${el.dataset.kind ? el.dataset.kind + " " : ""}${el.classList[0] || el.id || el.tagName.toLowerCase()}`.slice(0, 60), text: (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 1500) });
    if (out.length >= 8) break;
  }
  return out;
};
const flagUnshown = () => {
  const out = {};
  try {
    const key = searchId(), page = (document.body.innerText || "").replace(/\s+/g, " ").toLowerCase();
    const leaves = (v, d = 0) => (typeof v === "string" ? [v] : typeof v === "number" ? [String(v)] : d < 4 && v && typeof v === "object" ? Object.values(v).flatMap((x) => leaves(x, d + 1)) : []);
    for (const [route, e] of early) {
      const d = e && e.key === key ? e.data : null;
      if (!d || typeof d !== "object" || route === "needs") continue;
      const miss = [];
      for (const [k, v] of Object.entries(d)) {
        const ls = leaves(v).map((x) => x.replace(/\s+/g, " ").trim().toLowerCase()).filter((x) => x.length >= 3);
        if (ls.length && !ls.some((x) => page.includes(x.slice(0, 40)))) miss.push(k.slice(0, 30));
      }
      if (miss.length) out[route] = miss.slice(0, 12);
    }
  } catch {}
  return out;
};
// Attached to every ⚑: viewport, load timings (page + each /api call, ms) and which blocks were showing (each visible
// child of the glance area and the results list, by its first class, with a count). Read from the page, no fixed list.
const flagCtx = () => {
  const load = {};
  try {
    const nav = performance.getEntriesByType("navigation")[0];
    if (nav) { load.page = nav.domContentLoadedEventEnd; load.pageLoad = nav.loadEventEnd; }
    for (const r of performance.getEntriesByType("resource")) {
      let u; try { u = new URL(r.name); } catch { continue; }
      if (u.origin !== location.origin || !/\/api\//.test(u.pathname)) continue;
      const k = u.pathname.replace(/^.*\/api\//, "").slice(0, 40);
      load[k] = Math.max(load[k] || 0, r.duration);
    }
  } catch {}
  const boxes = [];
  for (const id of ["at-a-glance", "results-list"]) {
    const root = document.getElementById(id);
    if (!root) continue;
    for (const el of root.children) {
      if (el.style.display === "none" || el.hidden || !el.getClientRects().length) continue;
      const k = `${id} > ${el.classList[0] || el.id || el.tagName.toLowerCase()}`;
      const last = boxes[boxes.length - 1];
      if (last && last.box === k) last.n++; else boxes.push({ box: k, n: 1 });
    }
  }
  // the 8 passes that took longest on this search (ms, all runs added up) and how many observer runs it took
  const passes = Object.fromEntries([...PASS_MS].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => [k, Math.round(v * 10) / 10]));
  // Why the page looks the way it does (v135: a report couldn't say whether the engines got a rewritten search, or
  // why there was no AI spot): the search the engines were given when the typo fixer changed it, the AI spot's
  // decision, how many results the reranker scored, whether a glance card's data came, boxes taken out as empty
  const why = {};
  try {
    const key = searchId(), fx = ready("fix", key);
    if (fx) { if (fx.fix) why.searched = fx.fix; if (fx.dym) why.dym = fx.dym; if (fx.via) why.fixVia = fx.via; } else why.fix = fx === null ? "none" : "not in hand";
    why.ai = { on: !!AI_ON.on, wanted: !!aiVal };
    const rows = [...document.querySelectorAll("#results-list > .result-item")];
    why.scored = `${rows.filter((r) => typeof info(r)?.ai === "number").length}/${rows.length}`;
    const kd = ready("kp", key); why.kp = kd === undefined ? "not in hand" : kd && kd.kp ? (kd.kp.title ? "card" : "meanings only") : "none";
    const gh = [...document.querySelectorAll("[data-ct-ghost]")].map((e) => e.className || e.id || e.tagName).slice(0, 5); if (gh.length) why.empty = gh;
  } catch {}
  return { ver: typeof CT_VER === "string" ? CT_VER : "", vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio, phone: PHONE.matches, load, boxes, passes, batches: BATCHES, why };
};
// ===== Layout snapshot: what the screen showed, as text, and anything that looks broken (any device) =====
// As text (the picture, drawn by the page itself, is further down: shotTake, v236): every visible
// thing on screen with its place, size and text, and checks that name a problem outright: something sticking out
// past the screen edge, text cut off, things overlapping, pictures that failed, placeholders still showing, recent
// jumps (layout shift), page errors, and the focused box hidden by the keyboard. Taken when ⚑ is tapped (box closed)
// and at Save (box open, keyboard as it is).
const SNAP_ERR = [];
addEventListener("error", (e) => { if (SNAP_ERR.length < 20) SNAP_ERR.push(`error: ${String(e.message || e.error || "").slice(0, 160)} @${String(e.filename || "").split("/").pop()}:${e.lineno || ""}`); });
addEventListener("unhandledrejection", (e) => { if (SNAP_ERR.length < 20) SNAP_ERR.push(`rejection: ${String((e.reason && e.reason.message) || e.reason || "").slice(0, 160)}`); });
const SNAP_SHIFT = [];
try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (e.hadRecentInput || e.value < 0.001) continue; SNAP_SHIFT.push({ t: e.startTime, v: e.value, src: (e.sources || []).slice(0, 3).map((x) => `${snapName(x.node)} y${Math.round(x.previousRect.y)}->${Math.round(x.currentRect.y)} h${Math.round(x.previousRect.height)}->${Math.round(x.currentRect.height)}`) }); if (SNAP_SHIFT.length > 30) SNAP_SHIFT.shift(); } }).observe({ type: "layout-shift", buffered: true }); } catch {}
const snapName = (n) => {
  if (!n || n.nodeType !== 1) return n && n.parentElement ? snapName(n.parentElement) : "?";
  const c = typeof n.className === "string" ? n.className.trim().split(/\s+/).filter((x) => x && !/^(degoog|ct-in$)/.test(x)).slice(0, 2).join(".") : "";
  return `${n.tagName.toLowerCase()}${n.id ? "#" + n.id : ""}${c ? "." + c : ""}`;
};
// ===== Interaction log (v111): the last 15 s of what happened, sent with each ⚑ as `log`, so a phone bug can be
// replayed headless (test/headless/replay.cjs) instead of described. Passive listeners that only push a few numbers
// (no layout reads, except on a tap); cleared when a new search starts. Entries: [ms, kind, ...]:
// vv h top (visible area) | sc y (page scroll) | f / b name (focus / blur) | d x y name near (finger down; near = the
// tappable thing within 16 px when the finger missed one) | c name (click) | m name top h (a plugin element moved or
// changed size) | x v name dy dh (layout shift) | e text (page error) | p name (the browser took the finger for a pan or
// swipe: pointercancel) | hs name x (a box scrolled sideways, e.g. the meanings row) | k name (typing in a field, task 60). `base` = the visible area and scroll at the window's start.
const REC = { ev: [], base: {}, sid: "" };
const recPush = (...a) => {
  const now = performance.now();
  // a new search (searchId: address + degoog's search counter) starts a new log; re-read only when either changed
  if (REC.href !== location.href || REC.sg !== SG) { REC.href = location.href; REC.sg = SG; const sid = searchId(); if (sid !== REC.sid) { REC.sid = sid; REC.ev.length = 0; REC.base = {}; } }
  const L = REC.ev, last = (k) => { for (let i = L.length - 1; i >= 0; i--) if (L[i][1] === k) return L[i]; return null; };
  // changes only: the same visible area / scroll / element box twice in a row is one entry
  if (a[0] === "vv" || a[0] === "sc") { const p = last(a[0]); if (p && p.slice(2).join() === a.slice(1).join()) return; }
  if (a[0] === "m") { for (let i = L.length - 1; i >= 0; i--) if (L[i][1] === "m" && L[i][2] === a[1]) { if (L[i].slice(3).join() === a.slice(2).join()) return; break; } }
  L.push([Math.round(now), ...a]);
  while (L.length && (now - L[0][0] > 15000 || L.length > 600)) { const o = L.shift(); if (o[1] === "vv" || o[1] === "sc") REC.base[o[1]] = o.slice(2); }
};
const recDump = () => {
  const now = Math.round(performance.now()), vv = window.visualViewport;
  recPush("vv", vv ? Math.round(vv.height) : innerHeight, vv ? Math.round(vv.offsetTop) : 0); recPush("sc", Math.round(scrollY));
  const t0 = REC.ev.length ? REC.ev[0][0] : now;
  return { at: now - t0, base: REC.base, ev: REC.ev.map(([t, ...r]) => [t - t0, ...r]) };
};
{
  const vv = window.visualViewport, P = { passive: true, capture: true };
  const vvRec = () => recPush("vv", Math.round(vv.height), Math.round(vv.offsetTop));
  if (vv) { vv.addEventListener("resize", vvRec, { passive: true }); vv.addEventListener("scroll", vvRec, { passive: true }); }
  addEventListener("scroll", () => recPush("sc", Math.round(scrollY)), { passive: true });
  // v161 ⚑: a swipe on a sideways-scrolling row (the meanings row) is a pan, not a tap: logged, so it never reads as
  // "tap did nothing" or "tap missed" (element scrolls don't reach the window's scroll listener)
  addEventListener("pointercancel", (e) => recPush("p", snapName(e.target)), P);
  let hsAt = 0;
  document.addEventListener("scroll", (e) => { const t = e.target; if (!t || t === document || t.nodeType !== 1) return; const n = performance.now(); if (n - hsAt < 150) return; hsAt = n; recPush("hs", snapName(t), Math.round(t.scrollLeft || 0)); }, P);
  addEventListener("focusin", (e) => recPush("f", snapName(e.target)), P);
  // k name: typing in a field (task 60: what makes a scroll "while typing"); at most one entry per 250 ms
  let kAt = 0;
  addEventListener("input", (e) => { const n = performance.now(); if (n - kAt < 250) return; kAt = n; recPush("k", snapName(e.target)); }, P);
  addEventListener("focusout", (e) => recPush("b", snapName(e.target)), P);
  const TAPPABLE = "button, a[href], input, textarea, select, label, summary, [role=button], [tabindex]:not([tabindex='-1'])";
  addEventListener("pointerdown", (e) => {
    const t = e.target && e.target.closest ? e.target : null, hit = t && t.closest(TAPPABLE);
    let near = "";
    if (t && !hit) for (const [dx, dy] of [[0, -16], [0, 16], [-16, 0], [16, 0]]) { const n = document.elementFromPoint(e.clientX + dx, e.clientY + dy); const h = n && n.closest(TAPPABLE); if (h) { near = snapName(h); break; } }
    recPush("d", Math.round(e.clientX), Math.round(e.clientY), snapName(hit || t), near);
  }, P);
  // a click the ⚑ box eats (it handled the tap on pointerdown) is logged as eaten, not as a click on what's under it
  addEventListener("click", (e) => recPush("c", performance.now() - flagEat < 600 ? "eaten" : snapName(e.target && e.target.closest ? e.target.closest(TAPPABLE) || e.target : e.target)), P);
  addEventListener("error", (e) => { if (e instanceof ErrorEvent) recPush("e", String(e.message || "").slice(0, 80)); }, P); // not pictures failing to load
  // Plugin elements moving or resizing: layout shifts (any cause, the user's own taps included) name them, and the
  // ⚑ sheet and the fixed note report their own box (they're fixed, so layout shift doesn't see them move)
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) for (const s of (e.sources || []).slice(0, 2)) { const n = snapName(s.node); recPush("x", Math.round(e.value * 1000) / 1000, n, Math.round(s.currentRect.y - s.previousRect.y), Math.round(s.currentRect.height - s.previousRect.height)); } }).observe({ type: "layout-shift" }); } catch {}
}
const recBox = (el) => { try { const ro = new ResizeObserver(() => { if (!el.isConnected) { ro.disconnect(); return; } recPush("m", "#" + el.id, Math.round(el.getBoundingClientRect().top), Math.round(el.offsetHeight)); }); ro.observe(el); } catch {} };
// Bugs read off the log (v111): the page scrolled while the note was being typed, a tap that did nothing or landed
// on something else than where the finger went down, a tap just beside a button, the gap under the tabs jumping
const TAPRE = /^(button|a|label|summary)(?=[#.]|$)/;
const recBugs = (ev, base, end) => {
  const out = [];
  let typing = "", keyAt = -1e9, y = base && base.sc ? base.sc[0] : 0;
  for (let i = 0; i < ev.length; i++) {
    const [t, k, a, b, c, d] = ev[i];
    // task 60: "while typing" = within 1.5 s of a key/input in the focused field; a wheel or finger scroll with the
    // box merely focused (30 false reports from one smooth wheel scroll) is the user scrolling, not a bug
    if (k === "f") { typing = /^textarea|^input/.test(a) ? a : ""; keyAt = -1e9; }
    else if (k === "b") typing = "";
    else if (k === "k") { if (a === typing) keyAt = t; }
    else if (k === "sc") { if (typing && t - keyAt <= 1500 && Math.abs(y - a) > 2) out.push(`page scrolled while typing in ${typing}: ${y} -> ${a}`); y = a; }
    else if (k === "d") {
      const nx = ev.slice(i + 1).find((x) => x[1] === "c" || x[1] === "d");
      // anything recorded within 1 s (a click, focus, a box moving, a scroll) = the tap did something
      const effect = ev.slice(i + 1).some((x) => x[0] - t <= 1000 && x[1] !== "d");
      const pan = ev.slice(i + 1).some((x) => x[0] - t <= 1000 && (x[1] === "p" || x[1] === "hs" || x[1] === "sc"));
      if (pan) continue; // the finger went down to scroll or swipe, not to tap
      if (d) out.push(`tap missed ${d} (finger at ${a},${b} on ${c})`);
      else if (TAPRE.test(c) && !effect && end - t >= 1000) out.push(`tap on ${c} at ${a},${b} did nothing (no click)`);
      else if (nx && nx[1] === "c" && nx[2] !== "eaten" && nx[0] - t < 1000 && nx[2] !== c && (TAPRE.test(nx[2]) || TAPRE.test(c))) out.push(`tap went down on ${c} but clicked ${nx[2]} (something moved under the finger)`);
    }
    // (the ⚑ sheet moves with the keyboard on purpose: its own check is "not on the visible bottom")
    else if (k === "x" && Math.abs(c) >= 8 && /results-list|at-a-glance|result-item|ct-/.test(b) && !/ct-flagbox|ct-fixed|^::/.test(b)) out.push(`jump: ${b} moved ${c > 0 ? "+" : ""}${c}px`);
  }
  return [...new Set(out)];
};
const snapTake = (state) => {
  const out = [], bugs = [], W = innerWidth, H = innerHeight, vv = window.visualViewport;
  const R = (r) => `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`;
  const own = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(" ").replace(/\s+/g, " ").trim();
  // the part of a box its overflow-clipping ancestors let show (null = none of it)
  const seenRect = (e, r) => {
    let l = r.left, t = r.top, rt = r.right, bt = r.bottom;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (c.overflowX === "visible" && c.overflowY === "visible") continue;
      const q = p.getBoundingClientRect();
      if (c.overflowX !== "visible") { l = Math.max(l, q.left); rt = Math.min(rt, q.right); }
      if (c.overflowY !== "visible") { t = Math.max(t, q.top); bt = Math.min(bt, q.bottom); }
    }
    return rt - l > 0 && bt - t > 0 ? { left: l, top: t, right: rt, bottom: bt, width: rt - l, height: bt - t } : null;
  };
  const shown = [];
  const all = document.body.querySelectorAll("*");
  for (const e of all) {
    if (e.closest("script, style, svg, template")) continue;
    // v155: the inside of a closed <details> (People also ask answers waiting in their rows) is not drawn, though it has a box
    const dt = e.closest("details"); if (dt && !dt.open && !e.closest("summary") && e !== dt) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
    if (!seenRect(e, r)) continue; // task 60: scrolled out of a sideways row (tiles "at x -72") isn't on screen
    const cs = getComputedStyle(e);
    if (cs.visibility === "hidden" || +cs.opacity === 0) continue;
    // task 139 (f): a screen-reader-only label (1x1 box, clipped on purpose: .ct-ai-label) is not drawn, so not "cut off"
    if ((r.width <= 1 && r.height <= 1) || /inset\(50%\)/.test(cs.clipPath) || /rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(cs.clip)) continue;
    const txt = own(e), media = /^(IMG|VIDEO|CANVAS|INPUT|TEXTAREA|BUTTON|SELECT)$/.test(e.tagName);
    const boxy = cs.backgroundColor !== "rgba(0, 0, 0, 0)" || parseFloat(cs.borderTopWidth) > 0 || cs.position === "fixed" || cs.position === "sticky";
    if (!txt && !media && !boxy) continue;
    shown.push([e, r, cs, txt]);
    // sticks out past the screen's right edge (and nothing above it scrolls or clips sideways)
    if (r.right > W + 1) { let clip = false; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o !== "visible") { clip = true; break; } } if (!clip) bugs.push(`past the right edge by ${Math.round(r.right - W)}px: ${snapName(e)}`); }
    // text cut off without an ellipsis meant for it
    if (txt && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) && /hidden|clip/.test(cs.overflow) && cs.textOverflow !== "ellipsis" && !/-webkit-box/.test(cs.display) && !(parseInt(cs.webkitLineClamp || cs.getPropertyValue("-webkit-line-clamp")) > 0)) bugs.push(`text cut off: ${snapName(e)} "${txt.slice(0, 40)}"`);
    if (e.tagName === "IMG" && e.complete && !e.naturalWidth && e.getAttribute("src")) bugs.push(`picture failed: ${snapName(e)} ${String(e.getAttribute("src")).slice(0, 80)}`);
  }
  // text on top of other text (not one inside the other, not the report box or a note floating over the page)
  const texty = shown.filter(([e, , cs, t]) => t && cs.position !== "fixed" && !e.closest("#ct-flagbox, #ct-fixed"));
  for (let i = 0; i < texty.length && bugs.length < 40; i++) for (let j = i + 1; j < texty.length; j++) {
    const [a, ra0] = texty[i], [b, rb0] = texty[j];
    if (a.contains(b) || b.contains(a)) continue;
    // v191: only the drawn part counts (a value clipped with "…" by an overflow-hidden ancestor has a wider box)
    const ra = seenRect(a, ra0), rb = seenRect(b, rb0);
    if (!ra || !rb) continue;
    const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (!(ix > 4 && iy > 4 && ix * iy > 0.25 * Math.min(ra.width * ra.height, rb.width * rb.height))) continue;
    // two inline runs of one paragraph (v182 ⚑: a snippet's two sentences) share a line, so their outer boxes cross
    // though no letters do: compare their line boxes instead
    const lines = (e, r) => (getComputedStyle(e).display === "inline" ? [...e.getClientRects()].map((x) => seenRect(e, x)).filter(Boolean) : [r]);
    if (!lines(a, ra).some((x) => lines(b, rb).some((y) => Math.min(x.right, y.right) - Math.max(x.left, y.left) > 4 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 4))) continue;
    bugs.push(`overlap: ${snapName(a)} "${texty[i][3].slice(0, 24)}" and ${snapName(b)} "${texty[j][3].slice(0, 24)}"`);
  }
  if (document.querySelector(".skeleton-card, .ct-skc, .ct-skimg, .skeleton-results") && performance.now() > 8000) bugs.push("loading placeholders still showing");
  const f = document.activeElement;
  if (f && f !== document.body && vv) { const r = f.getBoundingClientRect(); const out = (t0) => r.bottom > t0 + vv.height + 1 || r.top < t0 - 1; if (out(vv.offsetTop) && out(0)) bugs.push(`focused ${snapName(f)} is outside the visible area (keyboard or bars): ${R(r)}, visible ${Math.round(vv.offsetTop)}..${Math.round(vv.offsetTop + vv.height)}`); }
  // the phone sheet's bottom must sit on the visible area's bottom (the keyboard's top when it's open)
  const sh = document.getElementById("ct-flagbox");
  if (sh && vv && TOUCH.matches) { const r = sh.getBoundingClientRect(), vb = vv.offsetTop + vv.height; if (Math.abs(r.bottom - vb) > 2 && Math.abs(r.bottom - vv.height) > 2) bugs.push(`report sheet not on the visible bottom: its bottom ${Math.round(r.bottom)}, visible bottom ${Math.round(vb)} (${r.bottom < vb ? "page showing under it" : "cut off"})`); }
  // a blank band across the visible area: nothing with text or a picture in >=30% of its height (not at the page's end)
  if (vv && document.querySelector("#results-list > *") && scrollY + innerHeight < document.documentElement.scrollHeight - 50) {
    const top = vv.offsetTop, bot = top + vv.height, iv = shown.filter(([e, , , t]) => t || /^(IMG|VIDEO|CANVAS|INPUT|TEXTAREA|BUTTON|SELECT)$/.test(e.tagName)).map(([, r]) => [Math.max(top, r.top), Math.min(bot, r.bottom)]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
    let y = top, worst = [0, 0];
    for (const [a, b] of [...iv, [bot, bot]]) { if (a - y > worst[1] - worst[0]) worst = [y, a]; y = Math.max(y, b); }
    if (worst[1] - worst[0] >= Math.max(120, 0.3 * vv.height)) bugs.push(`blank area ${Math.round(worst[0])}..${Math.round(worst[1])} of the visible ${Math.round(top)}..${Math.round(bot)}`);
  }
  try { for (const b of recBugs(REC.ev, REC.base, performance.now())) bugs.push(b); } catch {}
  const tabs = document.getElementById("results-tabs"), first = document.querySelector("#results-list .result-item .result-url-row, #results-list .image-card, .no-results");
  const gap = tabs && first ? Math.round(restRect(first).top - tabs.getBoundingClientRect().bottom) : null;
  const shifts = SNAP_SHIFT.filter((x) => performance.now() - x.t < 15000).map((x) => `${x.v.toFixed(3)} ${x.src.join(" | ")}`);
  const lines = shown.slice(0, 160).map(([e, r, cs, t]) => `${snapName(e)} ${R(r)}${cs.position === "fixed" || cs.position === "sticky" ? " " + cs.position : ""}${t ? ` "${t.slice(0, 50)}"` : ""}`);
  return { state, at: Math.round(performance.now()), view: `${W}x${H}${vv ? ` visible ${Math.round(vv.width)}x${Math.round(vv.height)}+${Math.round(vv.offsetTop)}` : ""} scroll ${Math.round(scrollY)} dpr ${devicePixelRatio}`,
    ua: navigator.userAgent.slice(0, 160), gap, push: (() => { const l = document.getElementById("results-layout"); return l ? parseFloat(l.style.getPropertyValue("--ct-top")) || 0 : null; })(), bugs: [...new Set(bugs)].slice(0, 30), errors: SNAP_ERR.slice(-10), shifts: shifts.slice(-8), items: lines };
};
// ===== Picture of the screen (NEXT task 36, v236): every ⚑ carries what the screen showed, drawn by the page =====
// A page can't take a real screenshot without a prompt each time (none at all on iPhone), so it draws itself: a copy
// of the live page (shotTake, synchronous, so it's exactly the moment) with the page's own stylesheets as text, laid
// out at the viewport's size inside an SVG foreignObject and painted to a canvas -> PNG (shotDraw, later, off the tap).
// Pictures are inlined when the browser lets the page read them, else drawn as a grey box of their size; blocks
// fully off screen are emptied to their own height (same layout, a much smaller copy); sticky things are pinned where
// they showed; sideways-scrolled rows keep their scroll. The PNG is the viewport in CSS pixels (390 wide on a phone).
const SHOT_URLS = new Map(); // url() in the CSS (fonts, backgrounds) -> data: URL, kept for the next report
const SHOT_BOX = "background:rgba(128,128,128,.28)";
const shotTake = (state) => {
  const t0 = performance.now(), W = innerWidth, H = innerHeight, sx = scrollX, sy = scrollY;
  const src = document.documentElement, root = src.cloneNode(true);
  const a = [src, ...src.querySelectorAll("*")], b = [root, ...root.querySelectorAll("*")];
  const drop = [], R = 60;
  let emptied = 0, boxed = 0;
  for (let i = 0; i < a.length; i++) {
    const e = a[i], c = b[i];
    if (!c || c.ctShotGone) continue;
    const tag = e.tagName;
    if (tag === "SCRIPT" || tag === "NOSCRIPT" || tag === "TEMPLATE" || tag === "STYLE" || tag === "LINK" || tag === "META" || tag === "IFRAME" || tag === "SOURCE") { drop.push(c); continue; }
    if (e.parentElement && e.parentElement.tagName === "HEAD") continue;
    if (e === src || e === document.body || e === document.head) continue;
    const r = e.getBoundingClientRect();
    // off screen (and nothing of it pinned on screen): emptied to its height, its own margins kept by the CSS
    if ((r.bottom < -R || r.top > H + R) && r.height > 0 && !e.querySelector("#ct-flagbox, #ct-fixed, #ct-flag, [style*='fixed']")) {
      const cs = getComputedStyle(e);
      if (cs.position !== "fixed" && cs.position !== "sticky" && cs.display !== "inline" && cs.display !== "contents") {
        for (const d of c.querySelectorAll("*")) d.ctShotGone = 1;
        c.replaceChildren();
        c.setAttribute("style", `${c.getAttribute("style") || ""};box-sizing:border-box;height:${r.height}px;min-height:0;max-height:none;padding:0;overflow:hidden`);
        emptied++;
        continue;
      }
    }
    if (tag === "INPUT") { if (e.type === "checkbox" || e.type === "radio") { if (e.checked) c.setAttribute("checked", ""); else c.removeAttribute("checked"); } else c.setAttribute("value", e.value); }
    else if (tag === "TEXTAREA") c.textContent = e.value;
    else if (tag === "SELECT") { const o = c.querySelectorAll("option"); [...e.options].forEach((x, k) => { if (o[k]) { if (x.selected) o[k].setAttribute("selected", ""); else o[k].removeAttribute("selected"); } }); }
    else if (tag === "IMG" || tag === "CANVAS" || tag === "VIDEO") {
      let url = "";
      const on = r.bottom > 0 && r.top < H && r.right > 0 && r.left < W && r.width > 0;
      if (on) try {
        const cv = document.createElement("canvas"), k = Math.min(1, 800 / Math.max(r.width, r.height));
        cv.width = Math.max(1, Math.round(r.width * k)); cv.height = Math.max(1, Math.round(r.height * k));
        if (tag === "IMG" && !(e.complete && e.naturalWidth)) throw 0;
        cv.getContext("2d").drawImage(e, 0, 0, cv.width, cv.height);
        url = cv.toDataURL("image/jpeg", 0.8); // throws when the picture is from another site that didn't allow it
      } catch {}
      const img = c.ownerDocument.createElement("img");
      for (const at of ["class", "style", "width", "height", "alt", "id"]) if (c.getAttribute(at) != null) img.setAttribute(at, c.getAttribute(at));
      img.setAttribute("src", url || "data:image/gif;base64,R0lGODlhAQABAAAAACw=");
      if (!url) { img.setAttribute("style", `${img.getAttribute("style") || ""};${SHOT_BOX};width:${r.width}px;height:${r.height}px`); if (on) boxed++; }
      c.replaceWith(img); b[i] = img;
      continue;
    }
    const cs = getComputedStyle(e);
    // sticky: pinned where it showed, its place in the flow kept by an empty box of its size
    if (cs.position === "sticky") {
      const ph = c.ownerDocument.createElement("div");
      ph.setAttribute("style", `width:${r.width}px;height:${r.height}px;margin:${cs.margin};flex:none`);
      c.before(ph);
      c.setAttribute("style", `${c.getAttribute("style") || ""};position:fixed;top:${r.top}px;left:${r.left}px;width:${r.width}px;height:${r.height}px;margin:0;box-sizing:border-box`);
    }
    if ((e.scrollLeft || e.scrollTop) && e.children.length) for (const k of c.children) k.setAttribute("style", `${k.getAttribute("style") || ""};translate:${-e.scrollLeft}px ${-e.scrollTop}px`);
  }
  for (const c of drop) c.remove();
  // the page scrolled: the whole copy moves up by it (relative, so fixed things stay on the viewport)
  // text colour and the dark/light scheme the browser itself gives the page (a picture gets neither on its own)
  root.classList.add("ct-shotroot");
  const rcs = getComputedStyle(src), bcs = getComputedStyle(document.body), bodyC = root.querySelector("body");
  root.setAttribute("style", `${root.getAttribute("style") || ""};position:relative;top:${-sy}px;left:${-sx}px;overflow:visible;color:${rcs.color};color-scheme:${rcs.colorScheme || "normal"}`);
  if (bodyC) bodyC.setAttribute("style", `${bodyC.getAttribute("style") || ""};color:${bcs.color}`);
  // The page's own CSS as text. @media is decided here, against the real screen (inside the SVG, pointer, hover and
  // colour-scheme queries answer for a picture, not the phone): matching blocks are unwrapped, the rest dropped.
  let css = "";
  const fix = (t, base) => t.replace(/:root\b/g, ":is(html, .ct-shotroot)").replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, u) => /^(data:|#)/.test(u) ? m : `url("${(() => { try { return new URL(u, base).href; } catch { return u; } })()}")`);
  const add = (rules, base) => {
    for (const r of rules) {
      if (r.type === 4) { let ok = false; try { ok = matchMedia(r.media.mediaText).matches; } catch {} if (ok) add(r.cssRules, base); }
      else if (r.type === 3) { try { if (r.styleSheet) add(r.styleSheet.cssRules, r.styleSheet.href || base); } catch {} } // @import
      else css += fix(r.cssText, base) + "\n"; // :root inside the SVG is the <svg>: its rules (theme colours) go to the copy's html (same specificity)
    }
  };
  for (const sh of [...document.styleSheets, ...(document.adoptedStyleSheets || [])]) {
    if (sh.disabled) continue;
    try { if (sh.media && sh.media.mediaText && !matchMedia(sh.media.mediaText).matches) continue; } catch {}
    let rules; try { rules = sh.cssRules; } catch { continue; } // another site's sheet the page can't read
    add(rules, sh.href || location.href);
  }
  const bg = getComputedStyle(document.body).backgroundColor, bg0 = getComputedStyle(src).backgroundColor;
  return { state, W, H, root, css, bg: bg0 !== "rgba(0, 0, 0, 0)" ? bg0 : bg !== "rgba(0, 0, 0, 0)" ? bg : "#fff", emptied, boxed, takeMs: Math.round(performance.now() - t0) };
};
// url()s in the CSS (fonts, backgrounds) fetched once and inlined (an SVG drawn as a picture loads nothing itself)
const shotUrls = async (css, until) => {
  const want = [...new Set([...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]).filter((u) => /^https?:/.test(u) && !SHOT_URLS.has(u)))].slice(0, 40);
  await Promise.all(want.map(async (u) => {
    try {
      const ms = until - performance.now(); if (ms < 50) return;
      const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw 0;
      const bl = await r.blob(); if (bl.size > 1.5e6) throw 0;
      SHOT_URLS.set(u, await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(bl); }));
    } catch { SHOT_URLS.set(u, ""); }
  }));
  return css.replace(/url\("([^"]+)"\)/g, (m, u) => (SHOT_URLS.get(u) ? `url("${SHOT_URLS.get(u)}")` : /^https?:/.test(u) ? "none" : m));
};
// -> {state, w, h, png: base64, ms} or {state, err, ms}; never throws, gives up after 4 s
const shotDraw = async (cap) => {
  const t0 = performance.now(), until = t0 + 4000;
  try {
    const css = await shotUrls(cap.css, t0 + 2000);
    const st = cap.root.ownerDocument.createElement("style");
    st.textContent = css;
    const head = cap.root.querySelector("head") || cap.root;
    head.append(st);
    const xml = new XMLSerializer().serializeToString(cap.root);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cap.W}" height="${cap.H}"><foreignObject x="0" y="0" width="100%" height="100%">${xml}</foreignObject></svg>`;
    const img = new Image();
    img.width = cap.W; img.height = cap.H;
    const loaded = new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error("svg would not load")); });
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await Promise.race([loaded, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), Math.max(100, until - performance.now())))]);
    const cv = document.createElement("canvas");
    cv.width = cap.W; cv.height = cap.H;
    const g = cv.getContext("2d");
    const paint = () => { g.fillStyle = cap.bg; g.fillRect(0, 0, cap.W, cap.H); g.drawImage(img, 0, 0, cap.W, cap.H); };
    paint();
    // Safari paints pictures inside an SVG late: a second paint once they've been decoded
    if (/AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent)) { await new Promise((ok) => setTimeout(ok, 120)); paint(); }
    const png = await new Promise((ok, no) => cv.toBlob((bl) => (bl ? ok(bl) : no(new Error("no png"))), "image/png"));
    const b64 = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result).replace(/^data:[^,]*,/, "")); f.onerror = no; f.readAsDataURL(png); });
    return { state: cap.state, w: cap.W, h: cap.H, png: b64, ms: Math.round(performance.now() - t0) + cap.takeMs, emptied: cap.emptied, boxed: cap.boxed };
  } catch (e) { return { state: cap.state, err: String((e && e.message) || e).slice(0, 120), ms: Math.round(performance.now() - t0) + cap.takeMs }; }
};
// One picture: taken now, drawn in the background (null when even the copy failed)
const shotStart = (state) => { let cap; try { cap = shotTake(state); } catch (e) { return Promise.resolve({ state, err: `take: ${String((e && e.message) || e).slice(0, 100)}` }); } return new Promise((ok) => setTimeout(() => shotDraw(cap).then(ok), 0)); };
// The pictures go after the report, each in parts small enough for a background send (the report never waits on them)
const SHOT_PART = 45000;
const shotSend = (cid, shots) => Promise.all(shots).then((all) => {
  for (const s of all) {
    if (!s.png) { outAdd("shot", JSON.stringify({ cid, state: s.state, err: s.err || "?", ms: s.ms, i: 0, n: 0 }), 1); continue; }
    const n = Math.ceil(s.png.length / SHOT_PART);
    for (let i = 0; i < n; i++) outAdd("shot", JSON.stringify({ cid, state: s.state, w: s.w, h: s.h, ms: s.ms, i, n, part: s.png.slice(i * SHOT_PART, (i + 1) * SHOT_PART) }), 1);
  }
  outFlush();
}).catch(() => {});
// The click that follows a tap the box handled on pointerdown is eaten wherever it lands (v111: Send closes the box
// on pointerdown, so its click hit the page under the finger, e.g. a result link; found by the headless replay)
let flagEat = -1e9;
document.addEventListener("click", (e) => { if (performance.now() - flagEat < 600) { flagEat = -1e9; e.preventDefault(); e.stopPropagation(); } }, true);
const curType = () => { try { return new URL(location.href).searchParams.get("type") || tabNow || "web"; } catch { return tabNow || "web"; } };
const FLAG_DRAFT = "ct-flagdraft";
const flagBox = (btn) => {
  let box = document.getElementById("ct-flagbox");
  // A floating card (popover under the ⚑ on PC, bottom sheet on phone): never pushes the results down
  // The draft (note + chosen chips) outlives closing the box (v135): kept for this search in this browser tab only
  // (sessionStorage, keyed by the search, so every degoog tab of the same search shares it), gone once sent
  let keep = () => {};
  const close = () => {
    try { keep(); } catch {}
    const cur = document.getElementById("ct-flagbox"); if (cur && cur.parentNode) cur.parentNode.removeChild(cur); document.removeEventListener("click", outside, true); document.removeEventListener("pointerdown", outDown, true);
    btn.setAttribute("aria-expanded", "false"); removeEventListener("keydown", esc); removeEventListener("resize", place); removeEventListener("scroll", place);
    if (vv) { vv.removeEventListener("resize", place); vv.removeEventListener("scroll", place); }
    document.removeEventListener("touchmove", still, { capture: true }); document.removeEventListener("visibilitychange", appBack); removeEventListener("pageshow", appBack); if (rafId) cancelAnimationFrame(rafId); rafId = 0;
    document.documentElement.classList.remove("ct-typing");
    safe("gap", topGap); // measured again now the keyboard and the box are gone (never while they're up: v110)
  };
  // While the note is being typed (phone): the page doesn't scroll (only the note itself, when it's longer than its
  // box), and the sheet is kept on the keyboard every frame (Safari moves the visible area after the focus event)
  let rafId = 0;
  const typing = () => document.activeElement === t;
  const still = (e) => { if (!typing()) return; if (e.target === t && t.scrollHeight > t.clientHeight) return; e.preventDefault(); };
  const follow = () => { place(); rafId = typing() ? requestAnimationFrame(follow) : 0; };
  const esc = (e) => { if (e.key === "Escape") { close(); btn.focus(); } };
  // Leaving Safari for another app and coming back (v122: the sheet came back half in typing mode, the page hidden or
  // shifted): leaving puts the keyboard away cleanly, and coming back lays the sheet out again from what's on screen.
  // Declared with the other handlers, before anything can call close() (v131: close() read it too early and threw)
  const appBack = () => { if (document.visibilityState === "hidden") { if (typing()) t.blur(); } else { place(); setTimeout(place, 300); } };
  const vv = window.visualViewport;
  // A tap outside while typing only puts the keyboard away (the box stays); otherwise it closes the box
  // A tap outside the box while typing is the keyboard's Done (v146 ⚑): handled where the finger goes down, so the
  // keyboard goes away at once and nothing under the finger (a link, a result) reacts; the box stays open
  const outDown = (e) => { const b = document.getElementById("ct-flagbox"); if (!b || e.target.closest?.("#ct-flagbox") || !typing()) return; e.preventDefault(); t.blur(); flagEat = performance.now(); };
  const outside = (e) => { const b = document.getElementById("ct-flagbox"); if (!b || e.target.closest?.("#ct-flagbox") || btn.contains(e.target)) return; e.preventDefault(); e.stopPropagation(); if (typing()) { t.blur(); return; } close(); };
  const place = () => {
    const b = document.getElementById("ct-flagbox");
    if (!b) return;
    // Phone sheet: pinned to the part of the screen that's actually visible (visualViewport), so an open keyboard,
    // the browser's bars or iOS scrolling the page for the focused box never leave a gap or hide part of it
    if (TOUCH.matches) {
      b.style.left = "";
      // Typing: the sheet becomes the whole visible area (from the top of what you see down to the keyboard), and its
      // colour covers everything around it, so no results show between Send and the keyboard or by Safari's bar
      // (v114). Not typing: plain CSS bottom: 0, so it stays glued to the bottom while Safari's bars move, with no
      // script lagging behind (it trailed while scrolling).
      const kb = !!vv && typing();
      b.classList.toggle("ct-kb", kb);
      // and the page itself is hidden while typing (kept in place, so nothing moves): Safari shows the page through its
      // address bar and the keyboard's bar below the visible area, where no element of ours can paint (v115)
      document.documentElement.classList.toggle("ct-typing", kb);
      if (kb) {
        b.style.top = `${Math.round(vv.offsetTop)}px`; b.style.height = `${Math.round(vv.height)}px`; b.style.bottom = "auto";
      } else b.style.top = b.style.height = b.style.bottom = "";
      return;
    }
    const r = btn.getBoundingClientRect(), w = b.offsetWidth || 440;
    b.style.top = `${Math.round(r.bottom + scrollY + 6)}px`;
    b.style.left = `${Math.round(Math.max(12, Math.min(r.right - w, innerWidth - w - 12)) + scrollX)}px`;
  };
  // ⚑ again: the open box closes with its own close() (its own listeners and measurement), never this call's (v131:
  // this call's close() threw, so the old box's listeners stayed and the top gap was never measured again)
  if (box) { if (box.ctClose) box.ctClose(); else box.remove(); return; }
  let snap0 = null; try { snap0 = snapTake("closed"); } catch {}
  // the picture of the screen as it was when ⚑ was tapped (taken now, drawn in the background)
  const shot0 = shotStart("closed");
  btn.setAttribute("aria-expanded", "true");
  box = document.createElement("form");
  box.id = "ct-flagbox"; box.ctClose = close;
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Report a problem");
  // task 153: one optional choice, what kind of problem it is (tap the picked one again = none = everything goes)
  const chips = mk("div", "ct-flag-cats", "");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "What kind of problem? (optional)");
  for (const [id, name] of CT.FLAG_KINDS) {
    const c = mk("button", "ct-flag-cat", name);
    c.type = "button"; c.dataset.kind = id; c.setAttribute("aria-pressed", "false");
    c.addEventListener("click", () => flagPick(chips, c.getAttribute("aria-pressed") === "true" ? "" : id));
    chips.append(c);
  }
  // task 153: Fix now = sent to Claude at once; off (the default) = it waits for the control chat, no Claude run
  const fixL = mk("label", "ct-flag-fix", ""), fix = document.createElement("input");
  fix.type = "checkbox"; fixL.append(fix, document.createTextNode("Fix now"));
  const l = mk("label", "", "");
  const t = document.createElement("textarea");
  t.rows = 2; t.maxLength = FLAG_NOTE_MAX; t.setAttribute("autocapitalize", "sentences");
  t.placeholder = "Anything else? (optional)"; t.setAttribute("aria-label", "Anything else? (optional)");
  // Enter sends (a report note is one thought, no new lines); the phone keyboard's key says "send"
  t.setAttribute("enterkeyhint", "send");
  t.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (!save.disabled && t.value.length < FLAG_NOTE_MAX) box.requestSubmit(); } });
  l.append(t);
  const dk = String(curQ() || "").trim().toLowerCase();
  const drafts = () => { try { return JSON.parse(sessionStorage.getItem(FLAG_DRAFT) || "{}") || {}; } catch { return {}; } };
  const was = drafts()[dk];
  if (was) { t.value = String(was.note || ""); flagPick(chips, was.kind); fix.checked = flagCatOf(was.cats) === "fix"; }
  let sent = false;
  keep = () => {
    const m = drafts(), cats = [fix.checked ? "fix" : "brainstorm"], kind = flagPicked(chips), note = t.value;
    if (sent || (!note.trim() && !fix.checked && !kind)) delete m[dk]; else m[dk] = { note, cats, kind };
    const ks = Object.keys(m); for (const k of ks.slice(0, Math.max(0, ks.length - 20))) delete m[k];
    try { sessionStorage.setItem(FLAG_DRAFT, JSON.stringify(m)); } catch {}
  };
  const save = mk("button", "", "Send");
  save.type = "submit";
  // Typing on the phone: every button in the box works on the first tap (⚑ 1797708068601: a category or × first only
  // put the keyboard away, then needed a second tap). The tap keeps the note focused, so nothing moves under the
  // finger: Send sends, a kind pill or Fix now is set with the keyboard still up, × closes. A tap on the box's empty space
  // only puts the keyboard away.
  box.addEventListener("pointerdown", (e) => {
    // a tap just outside the note (its edge, the gap around it) goes to the note (v135: a tap 3 px under it was lost)
    if (!typing() && e.target !== t && !e.target.closest?.("button, a, input, textarea")) {
      const r = t.getBoundingClientRect();
      if (e.clientX > r.left - 16 && e.clientX < r.right + 16 && e.clientY > r.top - 16 && e.clientY < r.bottom + 16) { e.preventDefault(); t.focus(); }
      return;
    }
    if (!typing() || e.target === t) return;
    e.preventDefault();
    const b = e.target.closest?.("button, .ct-flag-fix");
    if (b === save) { if (!save.disabled) box.requestSubmit(); }
    else if (b) { const x = b.classList.contains("ct-flag-x"); if (x) t.blur(); flagEat = -1e9; b.click(); if (!x && t.isConnected && document.activeElement !== t) t.focus(); }
    else t.blur();
    flagEat = performance.now();
  });
  const st = mk("span", "ct-flag-st", "");
  const acts = mk("div", "ct-flag-acts", "");
  // no version text in the row (task 36): the report carries it (ctx.ver)
  acts.append(save, fixL, st);
  const head = mk("div", "ct-flag-top", "");
  const x = mk("button", "ct-flag-x", "×");
  x.type = "button"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", close);
  head.append(mk("span", "ct-flag-h", "What's wrong?"), x);
  box.append(head, chips, l, acts);
  box.addEventListener("submit", (e) => {
    e.preventDefault(); e.stopPropagation();
    if (save.disabled) return;
    save.disabled = true;
    const cats = [fix.checked ? "fix" : "brainstorm"], kind = flagPicked(chips), note = t.value.trim(), pics = !kind || kind === "looks";
    let snap1 = null; try { snap1 = snapTake("open"); } catch {}
    let log = null; try { log = recDump(); } catch {}
    // the picture with the box open, as the screen shows it at Send (the copy is taken now, before the box goes)
    const shot1 = shotStart("open");
    const cid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const body = JSON.stringify({ cid, at: Date.now(), q: curQ(), type: curType(), cats, ...(kind ? { kind } : {}), note, ctx: flagCtx(), top: flagTop(), glance: flagGlance(), unshown: flagUnshown(), page: flagPage(), snap: [snap0, snap1].filter(Boolean), log, shots: pics ? 2 : 0 });
    // Gone the moment Send is tapped (v110); sent in the background from the outbox below, which holds on to it
    // until degoog answers. The box only comes back if degoog refuses it. The pictures follow once drawn.
    sent = true; t.blur(); close();
    outAdd("flag", body); outFlush();
    if (pics) shotSend(cid, [shot0, shot1]);
  });
  // No overlay: the results stay scrollable behind the box (a report is about them). A tap outside only closes the
  // box; it doesn't also follow a link, so a half-typed note isn't lost by accident.
  document.body.append(box); recBox(box);
  setTimeout(() => { document.addEventListener("click", outside, true); document.addEventListener("pointerdown", outDown, true); });
  place();
  addEventListener("keydown", esc); addEventListener("resize", place); addEventListener("scroll", place, { passive: true });
  document.addEventListener("touchmove", still, { capture: true, passive: false });
  document.addEventListener("visibilitychange", appBack);
  addEventListener("pageshow", appBack);
  // Safari scrolls the page under the sheet while typing (60 px per line): it goes back where it was when the
  // keyboard goes away, so the report never moves your results (v117)
  let keepY = null;
  t.addEventListener("focus", () => { if (TOUCH.matches) { if (keepY === null) keepY = scrollY; if (!rafId) follow(); } });
  t.addEventListener("blur", () => { if (keepY !== null) { const y = keepY; keepY = null; setTimeout(() => scrollTo(0, y), 60); } });
  t.addEventListener("blur", () => setTimeout(place, 50));
  if (vv) { vv.addEventListener("resize", place); vv.addEventListener("scroll", place); }
  if (!TOUCH.matches) t.focus();
};
// A refused report is never lost: on its own search the box comes back with it, elsewhere it waits as that draft
// ⚑ kind pills (task 153): at most one pressed; flagPick presses one ("" = none), flagPicked reads it ("" = none),
// flagCatOf reads a draft's or refused report's cats (old two-value drafts: Fix now wins, as the server does)
const flagPick = (chips, id) => { if (!chips) return; for (const c of chips.children) c.setAttribute("aria-pressed", id && c.dataset.kind === id ? "true" : "false"); };
const flagPicked = (chips) => { const c = chips.querySelector('[aria-pressed="true"]'); return c ? c.dataset.kind : ""; };
const flagCatOf = (cats) => { const a = Array.isArray(cats) ? cats.map(String) : []; return a.includes("fix") ? "fix" : "brainstorm"; };
const flagRefused = (body) => {
  let d; try { d = JSON.parse(body); } catch { return; }
  const dk = String(d.q || "").trim().toLowerCase(), btn = document.getElementById("ct-flag");
  if (!btn || String(curQ() || "").trim().toLowerCase() !== dk) {
    try { const m = JSON.parse(sessionStorage.getItem(FLAG_DRAFT) || "{}") || {}; m[dk] = { note: d.note, cats: d.cats, kind: d.kind }; sessionStorage.setItem(FLAG_DRAFT, JSON.stringify(m)); } catch {}
    return;
  }
  if (document.getElementById("ct-flagbox")) return;
  flagBox(btn);
  const b = document.getElementById("ct-flagbox");
  if (!b) return;
  b.querySelector("textarea").value = d.note || "";
  flagPick(b.querySelector(".ct-flag-cats"), d.kind); b.querySelector(".ct-flag-fix input").checked = flagCatOf(d.cats) === "fix";
  const s2 = b.querySelector(".ct-flag-st"); if (s2) s2.textContent = "Couldn't send. Try again.";
};
// ===== Outbox: what you sent never fails because degoog is restarting for an update (NEXT task 33) =====
// A report, a Prefer/Lower/Hide choice or "Not for this topic" that degoog didn't answer stays on this device and is
// sent by itself once it answers (retried while this page is open, and by the next degoog page), then forgotten.
// A sender answers "" = done, null = no answer yet, anything else = degoog said no (never retried).
const OUTBOX = "ct-outbox";
let outMem = []; // only what the browser's storage wouldn't take
const outStored = () => { try { const a = JSON.parse(localStorage.getItem(OUTBOX) || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };
const outAll = () => [...outStored(), ...outMem];
const outSave = (a) => { if (a.length) localStorage.setItem(OUTBOX, JSON.stringify(a)); else localStorage.removeItem(OUTBOX); };
// mem: kept in this page only (the pictures: big, and the report never depends on them)
const outAdd = (k, d, mem) => {
  const it = { id: `${Date.now()}-${Math.random()}`, t: Date.now(), k, d };
  if (mem) { outMem.push(it); return; }
  try { outSave([...outStored(), it]); } catch { outMem.push(it); }
};
const outDrop = (gone) => {
  outMem = outMem.filter((x) => !gone(x));
  try { outSave(outStored().filter((x) => !gone(x))); } catch {}
};
// Refused = the route's own error, or the server turning the request itself down; anything else (no connection, 404
// before the plugin is loaded, 502 from in front of it) is degoog not being there yet
const post = (route, body) => bridgeReq(route, {}, body).then(async (r) => {
  if (!r.ok) return [400, 403, 413, 414, 422].includes(r.status) ? "refused" : null;
  const j = bridgeOut(await r.json());
  return !j ? null : j.status >= 400 ? "refused" : "";
});
const OUT_SEND = { flag: (d) => post("flag", d), shot: (d) => post("flagshot", d), site: (d) => saveSite(d.site, d.pref, d.was) };
let outRun = null, outTimer = 0, outWait = 2000;
const outFlush = () => outRun || (outRun = (async () => {
  clearTimeout(outTimer);
  const tried = new Set();
  for (let it; (it = outAll().find((x) => !tried.has(x.id))); ) {
    tried.add(it.id);
    const id = it.id, fresh = Date.now() - it.t < 7 * 864e5 && OUT_SEND[it.k];
    let res = "";
    if (fresh) try { res = await Promise.race([OUT_SEND[it.k](it.d), new Promise((r) => setTimeout(() => r(null), 20000))]); } catch { res = null; }
    if (res === null) continue;
    outDrop((x) => x.id === id);
    if (res && it.k === "flag") safe("flagRefused", () => flagRefused(it.d));
    if (fresh && it.k === "site") bridge("sites", {}).then(takeSites).catch(() => {});
  }
})().catch(() => {}).then(() => {
  outRun = null;
  if (!outAll().length) { outWait = 2000; return; }
  outTimer = setTimeout(outFlush, outWait);
  outWait = Math.min(outWait * 2, 30000);
}));
const outNow = () => { if (document.visibilityState !== "hidden" && outAll().length) { outWait = 2000; outFlush(); } };
addEventListener("online", outNow); addEventListener("pageshow", outNow); document.addEventListener("visibilitychange", outNow);
setTimeout(outNow);
// ⚑ sits in the header right after the settings gear (same round button); its box still opens over the results
const flagPlace = () => {
  const f = document.getElementById("ct-flag"), g = document.getElementById("nav-settings-results");
  if (!f || !g) return;
  // phone: the gear is pinned to the header's top right, so ⚑ is pinned just left of it at the same height (same order as PC)
  // and both are centred on the logo's row, like the PC header lines them up with the search bar (v119: they sat at
  // the row's top edge, above the logo's middle)
  const lg = document.querySelector("#results-header .results-logo");
  if (PHONE.matches) {
    g.style.transform = "";
    const lr = lg && lg.getBoundingClientRect(), gr = g.getBoundingClientRect();
    const dy = lr && lr.height ? Math.round(lr.top + lr.height / 2 - (gr.top + gr.height / 2)) : 0;
    if (dy) g.style.transform = `translateY(${dy}px)`;
    f.style.top = `${g.offsetTop + dy}px`; f.style.right = `${g.offsetParent ? g.offsetParent.clientWidth - g.offsetLeft : 0}px`; f.style.height = `${g.offsetHeight}px`;
  } else { f.style.top = f.style.right = f.style.height = ""; g.style.transform = ""; }
};
const flagBtn = () => {
  const g = document.getElementById("nav-settings-results");
  if (!g || document.getElementById("ct-flag") || !curQ()) return;
  const f = document.createElement("button");
  f.type = "button";
  f.id = "ct-flag";
  f.title = "Report a problem with these results";
  f.setAttribute("aria-label", "Report a problem with these results");
  f.setAttribute("aria-expanded", "false");
  f.addEventListener("click", () => flagBox(f));
  f.textContent = "⚑";
  g.before(f); // ⚑ then gear on every screen size (the gear keeps degoog's own outer-edge spot)
  // Phone: placed in the next frame, when the browser lays the page out anyway (reading the gear's spot here forced
  // an extra layout in the middle of the results pass); hidden until then so it never shows in the wrong spot
  if (PHONE.matches) { f.style.visibility = "hidden"; requestAnimationFrame(() => { flagPlace(); f.style.visibility = ""; }); }
  if (!flagPlace.on) { flagPlace.on = 1; PHONE.addEventListener("change", flagPlace); addEventListener("resize", flagPlace); }
};
// ===== "Fixed" note: the first time degoog is opened anywhere after a release fixed your report =====
// The server tells each fix once (whichever device asks first), so seeing it on the phone means the PC won't show it.
// A small note at the bottom (fixed position: nothing on the page moves) with its own × to close it; a tap anywhere on
// it closes it too, and it goes by itself after 12 s.
const fixedNote = () => bridge("fixednews", {}, "").then((j) => {
  const items = j && Array.isArray(j.items) ? j.items.filter((x) => x && x.what) : [];
  if (!items.length || document.getElementById("ct-fixed")) return;
  const n = mk("div", "ct-fixed");
  n.id = "ct-fixed";
  n.setAttribute("role", "status");
  const vers = [...new Set(items.map((x) => x.ver))].join(", ");
  const x = mk("button", "ct-fixed-x", "×");
  x.type = "button"; x.setAttribute("aria-label", "Dismiss");
  const hd = mk("div", "ct-fixed-top");
  hd.append(mk("b", "", items.length === 1 ? `Fixed in ${vers}` : `${items.length} of your reports fixed (${vers})`), x);
  n.append(hd);
  for (const x of items.slice(0, 3)) n.append(mk("span", "ct-fixed-i", x.what));
  if (items.length > 3) n.append(mk("span", "ct-fixed-i", `+${items.length - 3} more`));
  const close = () => { n.classList.add("ct-out"); setTimeout(() => n.remove(), 300); };
  n.addEventListener("click", close);
  setTimeout(close, 12000);
  document.body.append(n); recBox(n);
}).catch(() => {});
// the headless replay (test/headless/replay.cjs) runs the same checks after each replayed step
globalThis.__ctSnap = (st) => snapTake(st || "replay");
globalThis.__ctLog = () => recDump();
globalThis.__ctRecBugs = recBugs; // tests
// ----- page/07-layout.js: top gap, loading skeletons in the real shape, picture loading -----
// Gap from the tab row to the first thing under it (answer card, info panel or the first result's source line):
// measured, so empty or hidden blocks above the results can't add to it; the same on every tab and screen size
let gapEl = null; // what topGap last found highest (the first result's source line, the answer card...)
const topGap = () => {
  gapEl = null;
  // Never while the report box is open: the phone keyboard moves and shrinks the visible area mid-measure (v110:
  // results ended up far below the tabs after a report); measured again when the box closes
  if (document.getElementById("ct-flagbox")) return;
  lineUp(); // the typo line's place (page/01): settled in the same pass, before paint
  const tabs = document.getElementById("results-tabs"), lay = document.getElementById("results-layout");
  if (!tabs || !lay) return;
  // The answer area counts as empty when nothing in it is showing (hidden leftovers otherwise kept degoog's
  // "not empty" margin, an extra 24 px gap above the results)
  const g = document.getElementById("at-a-glance");
  // A box above the results that takes room but shows nothing (an empty or failed panel, one hidden by visibility)
  // is taken out of the flow, so it never leaves a blank gap under the tabs; it comes back once it has something to
  // show (v135: a 154 px empty gap above the first result). Placeholders that mean "coming" (skeletons, the AI spot,
  // the glance card) are never touched.
  // All reads first, then all writes: a style read after a display change forced the browser to restyle once per box
  const boxes = [...(g ? g.children : []), ...(document.getElementById("sidebar-col")?.children || [])]
    .filter((e) => !(/skeleton|ct-sk|ct-ai|ct-glance/.test(e.className) || e.dataset.ctFixing || e.querySelector('[class*="skeleton"], .ct-skc')))
    .map((e) => [e, getComputedStyle(e).visibility === "hidden" || (!e.textContent.trim() && !e.querySelector("img, svg, video, canvas, iframe, input"))]);
  for (const [e, empty] of boxes) {
    if (empty && !e.dataset.ctGhost && e.style.display !== "none") { e.dataset.ctGhost = "1"; e.style.display = "none"; }
    else if (!empty && e.dataset.ctGhost) { delete e.dataset.ctGhost; e.style.display = ""; }
  }
  if (g) g.classList.toggle("ct-blank", ![...g.children].some((e) => e.getClientRects().length));
  // the side column keeps its own 16 px top margin even when nothing in it shows: that sat between the pills and the answer card as a doubled gap
  const sc = document.getElementById("sidebar-col");
  if (sc) sc.classList.toggle("ct-blank", ![...sc.children].some((e) => e.getClientRects().length));
  let top = Infinity;
  // Results, pictures and videos: only the first showing one of each list (or picture column) can be the highest, so
  // the rest (hundreds after a few endless-scroll pages) aren't measured
  const firsts = [];
  const first = (els) => { for (const e of els) if (e.getBoundingClientRect().height > 0) { firsts.push(e); return; } };
  first(lay.querySelectorAll(".result-item .result-url-row"));
  for (const c of lay.querySelectorAll(".image-column")) first(c.querySelectorAll(".image-card"));
  first(lay.querySelectorAll(".image-grid > .image-card"));
  first(lay.querySelectorAll(".video-card"));
  // "No results" is the same on every tab: its text starts where the tab labels' text starts, at the same gap under
  // the tabs (on Images it sat flush with the screen edge on phones and wasn't measured for the gap)
  const nr = lay.querySelector(".no-results");
  if (nr) {
    const lab = [...tabs.querySelectorAll(".results-tab")].find((t) => t.getClientRects().length);
    const tn = lab && [...lab.childNodes].find((n) => n.nodeType === 3 && n.data.trim());
    const tx = (() => { const n = [...nr.childNodes].find((x) => x.nodeType === 3 && x.data.trim()) || nr.firstChild; if (!n) return null; const r = document.createRange(); r.selectNodeContents(n); return r.getClientRects()[0] || null; })();
    if (tn && tx) {
      const r = document.createRange(); r.selectNodeContents(tn);
      const want = r.getClientRects()[0], pad = parseFloat(nr.style.paddingLeft) || 0;
      if (want) { const next = Math.max(0, Math.round(pad + want.left - tx.left)); if (Math.abs(next - pad) >= 1) nr.style.paddingLeft = `${next}px`; }
    }
  }
  let boxTop = Infinity;
  // The results' own top: everything the push moves starts at or under it. A box above it is out of the results' flow
  // (fixed, absolute, pulled up): pushing the page never moves it, so lining it up pushed the page again on every pass
  // (v142 ⚑: results ~4000 px under the tabs on a phone after ~20 passes). Such boxes don't count.
  const cur = parseFloat(lay.style.getPropertyValue("--ct-top")) || 0, layTop = lay.getBoundingClientRect().top;
  // v160 ⚑: every box at the top of the results list counts, not only the meaning row: a glance card (knowledge,
  // product) above the first result wasn't measured, so lining up the first result's source line pulled the card up
  // under the header and the tabs. Only the first showing one can be the highest.
  first(lay.querySelectorAll("#results-list > :not(.result-item)"));
  for (const e of [...lay.querySelectorAll("#ct-fix, #results-main > .ct-mean, #at-a-glance > *, #sidebar-col > *, .skeleton-card, .ct-skc, .ct-skimg, .command-result, .no-results"), ...firsts]) {
    const r = restRect(e);
    if (!(r.height > 0) || r.top >= top || r.top < layTop - 1) continue; // a box's text never starts above its top: no style read needed
    // a line of text starts where its letters start, not where its line spacing starts; a measured placeholder row
    // where its result's link line will start
    const t = e.dataset.ut != null ? r.top + +e.dataset.ut : textTop(e, r);
    if (t < top) { top = t; gapEl = e; boxTop = r.top; }
  }
  if (top === Infinity) { gapEl = null; return; }
  const want = TOUCH.matches ? 16 : 20; // v98: the user found 12/16 too tight ("bump it ever so slightly")
  // measured from whatever sits right above the results: the tab row, or the open Tools fields under it (measuring from
  // the tabs alone pulled the results up under the open fields)
  const adv = document.getElementById("ct-adv"), above = Math.max(tabs.getBoundingClientRect().bottom, adv ? adv.getBoundingClientRect().bottom : 0);
  // Never more than the gap itself: with nothing above the results the page's own spacing is already ≥ 0, so a bigger
  // push down only comes from a moment when the first results weren't showing (regrouping, the keyboard, endless
  // scroll), which left the whole top blank after scrolling back up or after a report (v115)
  // and never so far up that the box it lined up (not just its text) reaches under the tabs: lining up a padded box by
  // its text ("No results found.") pulled its padding over the tab row, which took every tap meant for the tabs (v127).
  // Only that one box counts: v127 took the highest of every box measured, and one far above (not in the results'
  // flow) pushed the whole page down by ~1000 px (v129)
  // Hard limit, whatever was measured (v146, the crux of every blank band under the tabs: v115, v129, v142 and four
  // reports since): the push down is never more than the gap itself. degoog's own spacing under the tabs is never
  // below zero, so the most any measurement can legitimately ask for is `want`; everything above that came from a
  // moment the measurement was wrong (results regrouping or hidden, the keyboard, iOS's bounce at the top, a box out
  // of the flow, a layout box with no box of its own) and then stayed. Pulling up stays free.
  const next = Math.min(want, Math.max(Math.round(cur + above - boxTop), Math.round(cur + want - (top - above))));
  if (Math.abs(next - cur) >= 1) {
    lay.style.setProperty("--ct-top", `${next}px`);
    // The push must move the page by what was set; when it didn't (a margin collapsing through, a min-height...) the
    // gap is measured again now, in this pass, so it settles before paint instead of jumping a frame later (v196)
    if (!gapAgain && Math.abs(lay.getBoundingClientRect().top - layTop - (next - cur)) >= 1) { gapAgain = true; try { topGap(); } finally { gapAgain = false; } }
  }
};
let gapAgain = false;
// v353 (task 93, jank trace): from the page's DOM-change pass the gap is measured once per frame, in the frame's own
// requestAnimationFrame (still before paint, so a changed gap never shows). Run in every pass it forced 2 whole-page
// style recalcs per pass, and endless scroll's page going in runs ~3 passes (degoog redraws the sidebar's engine
// panel each time): 5-6 forced recalcs = ~150-250 ms of a 330-550 ms frame on a phone-speed CPU.
let gapRaf = 0;
const gapSoon = () => {
  if (gapRaf) return;
  if (typeof requestAnimationFrame !== "function") { safe("gap", topGap); return; }
  gapRaf = requestAnimationFrame(() => { gapRaf = 0; safe("gap", topGap); });
};

// topGap is needed again unless everything that changed sits after the thing it found highest, in the results list or
// endless scroll's line under it (a page going in under the results, its placeholder, a fold or sitelink row): then nothing above
// moved and measuring would only force the browser to lay out the new page in the middle of the pass (~6 ms a page)
const gapSkip = (muts) => {
  const e = gapEl, list = document.getElementById("results-list");
  if (!e || !list || !e.isConnected || e.closest(".result-item")?.style.display === "none") return false;
  const after = (n) => { const p = e.compareDocumentPosition(n); return n === e || (p & 4 && !(p & 8)); }; // 4 following, 8 contains e
  for (const m of muts) {
    // inside the list, endless scroll's "more" line under it, or the list's own box (that line going in)
    const t = m.target;
    if (m.type !== "childList" || !(list.contains(t) || t === list.parentElement || t.closest?.(".degoog-infinite"))) return false;
    if (t !== e && after(t)) continue; // the whole box that changed comes after it
    for (const n of m.addedNodes) if (!after(n)) return false;
    if (m.removedNodes.length && !(m.previousSibling && (after(m.previousSibling) || e.compareDocumentPosition(m.previousSibling) & 8))) return false;
  }
  return true;
};

// ===== Loading skeletons in the shape of what comes =====
// degoog's placeholders are generic (4 even columns of grey tiles; 4 text lines per result), so the page changed
// shape when the results came. Here each placeholder is drawn from what that tab really showed last time on this
// device and width: list tabs replay the measured boxes of the last real results (favicon, each text line at its
// real width, thumbnail, row heights and gaps); Images uses the real grid's own CSS and columns, with the measured
// picture shapes and the title/site lines under each. Nothing measured yet = degoog's own placeholder.
const SKEL = "ct-skel";
const skelGet = () => { try { return JSON.parse(localStorage.getItem(SKEL) || "{}") || {}; } catch { return {}; } };
const skelPut = (k, v) => { const all = skelGet(); all[k] = v; try { localStorage.setItem(SKEL, JSON.stringify(all)); } catch {} };
const skelKey = (w) => `${curType()}|${PHONE.matches ? "p" : "d"}|${Math.round(w / 50)}`;
// Where a box's text starts, as topGap measures it (letters, not line spacing), so a placeholder sits exactly where
// the results will
// Where a box sits at rest: its rectangle without the entrance animation's rise (v133: everything enters with a 6 px
// rise, and a gap or a placeholder measured mid-rise came out 6 px off, then moved the page when measured again).
// Only boxes inside an entering one (.ct-in) pay the style read.
const restRect = (e) => {
  const r = e.getBoundingClientRect();
  let dy = 0;
  for (let x = e.closest(".ct-in"); x; x = x.parentElement && x.parentElement.closest(".ct-in")) { const t = getComputedStyle(x).transform; if (t && t !== "none") dy += new DOMMatrixReadOnly(t).f; }
  return dy ? new DOMRect(r.x, r.y - dy, r.width, r.height) : r;
};
const textTop = (e, r = restRect(e)) => {
  const cs = getComputedStyle(e), lh = parseFloat(cs.lineHeight), fs = parseFloat(cs.fontSize);
  return r.top + parseFloat(cs.paddingTop || 0) + (lh > fs && e.childElementCount === 0 || e.id === "ct-fix" ? (lh - fs) / 2 : 0);
};
const skelBlock = (x, y, w, h, r) => { const b = document.createElement("span"); b.className = "ct-skb"; b.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${r}px`; return b; };
// One result's boxes, relative to the result: pictures/favicons as they are, text as one bar per line at its width
const skelShape = (el) => {
  const R = el.getBoundingClientRect(), out = [], pics = [];
  for (const m of el.querySelectorAll("img, .result-thumbnail-wrap, .result-favicon-missing")) {
    if (pics.some((p) => p.contains(m))) continue;
    const r = m.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom > R.bottom + 1 || r.top < R.top - 1) continue;
    pics.push(m);
    out.push([r.left - R.left, r.top - R.top, r.width, r.height, Math.min(r.height / 2, parseFloat(getComputedStyle(m).borderTopLeftRadius) || 4)]);
  }
  const lines = new Map();
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode()) && lines.size < 12;) {
    const p = n.parentElement;
    if (!n.data.trim() || !p || pics.some((x) => x.contains(p)) || !p.getClientRects().length) continue;
    const fs = parseFloat(getComputedStyle(p).fontSize) || 14, rg = document.createRange();
    rg.selectNodeContents(n);
    for (const r of rg.getClientRects()) {
      if (r.width < 2 || r.bottom > R.bottom + 1) continue;
      const k = Math.round((r.top + r.bottom) / 2 - R.top), l = lines.get(k);
      if (l) { l[0] = Math.min(l[0], r.left - R.left); l[1] = Math.max(l[1], r.right - R.left); l[2] = Math.max(l[2], fs); }
      else lines.set(k, [r.left - R.left, r.right - R.left, fs, k]);
    }
  }
  for (const [x0, x1, fs, mid] of lines.values()) { const h = Math.round(fs * 0.72); out.push([x0, mid - h / 2, x1 - x0, h, Math.min(4, h / 2)]); }
  const u = el.querySelector(".result-url-row");
  return { h: R.height, ut: u ? textTop(u) - R.top : null, b: out.map((a) => a.map((v) => Math.round(v * 10) / 10)) };
};
// After the results settle (idle time, once per search): keep the shapes of the first rows
let skelFor = "";
const skelLearn = () => {
  const key = searchId();
  if (skelFor === key) return;
  const list = document.getElementById("results-list");
  if (!list || list.querySelector(".skeleton-results, .skeleton-image-grid")) return;
  const imgs = [...list.querySelectorAll(".image-card")].filter((e) => e.style.display !== "none");
  const rows = [...list.children].filter((e) => e.classList.contains("result-item") && e.style.display !== "none" && !e.classList.contains("ct-grouped"));
  if (imgs.length < 6 && rows.length < 3) return;
  skelFor = key;
  idle(() => {
    if (searchId() !== key) return;
    const w = list.clientWidth;
    if (!w) return;
    if (imgs.length >= 6) {
      // Picture shapes (height per width of the picture box) of the first 24 pictures, in order
      // (the pictures' own shapes, not their tiles: an on-screen tile keeps its frame's shape, v148)
      const ar = imgs.slice(0, 24).map((e) => { const im = e.querySelector("img"); if (im && im.naturalWidth > 0) return Math.round((im.naturalHeight / im.naturalWidth) * 100) / 100; const t = e.querySelector(".image-thumb-wrap") || e, r = t.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? Math.round((r.height / r.width) * 100) / 100 : 0; }).filter((x) => x > 0.2 && x < 4);
      if (ar.length >= 6) skelPut(skelKey(w), { ar });
      return;
    }
    const lt = list.getBoundingClientRect().top, picks = rows.slice(0, 6), shapes = [];
    for (let i = 0; i < picks.length; i++) {
      const s = skelShape(picks[i]), nx = picks[i + 1];
      s.gap = nx ? Math.max(0, Math.round(restRect(nx).top - restRect(picks[i]).bottom)) : 0;
      if (i === 0) s.top = Math.round(restRect(picks[0]).top - lt);
      shapes.push(s);
    }
    skelPut(skelKey(w), { rows: shapes });
  }, 2000, 600);
};
// A standard result row for a width with nothing measured yet (the list's text column is at most 44rem, custom.css)
const skelDefRows = (w) => {
  const c = Math.min(w, 704);
  return [{ h: 106, gap: 24, ut: 2, top: 0, b: [[0, 3, 16, 16, 8], [24, 6, Math.round(c * 0.2), 10, 4], [0, 32, Math.round(c * 0.68), 15, 4], [0, 64, Math.round(c * 0.96), 10, 4], [0, 86, Math.round(c * 0.74), 10, 4]] }];
};
// Task 157 (⚑ 1797713370864, Alex 2026-12-21): placeholders at the address bar's first paint, none on a switch whose
// results are in hand. (1) Each drawn placeholder's boxes, where they sit on the page (first 1.2 screens), are kept per
// tab|phone/PC|window width: the early listener (inline.js, top of <head>) replays them over the page at its first
// paint, ~0.5 s before degoog's own script starts the search; absolutely placed, so nothing moves, and dropped as soon as
// the real placeholder (or a result) is drawn here. Its paint time goes to the speed report (spd ph).
const SK0 = "ct-skel0";
const sk0Key = () => `${curType()}|${PHONE.matches ? "p" : "d"}|${innerWidth}`; // the exact window width: boxes are where they sat
const sk0Drop = () => document.getElementById("ct-sk0")?.remove();
// Read where it settled (what's above the list, e.g. the tab row's Tools fields or the top box's lines, comes in the
// same moments): in the frame it's drawn and again 250 ms on, the later read winning
const sk0Rec = (g) => { requestAnimationFrame(() => sk0Put(g)); setTimeout(() => sk0Put(g), 250); };
const sk0Put = (g) => {
  if (!g.isConnected || !g.dataset.ctSkel) return;
  const out = [], H = innerHeight * 1.2;
  for (const e of g.querySelectorAll(".ct-skb, .ct-skb-in, .ct-skt")) {
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.top > H) continue;
    out.push([r.left + scrollX, r.top + scrollY, r.width, r.height, Math.min(r.height / 2, parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0)].map((v) => Math.round(v * 10) / 10));
    if (out.length >= 160) break;
  }
  if (out.length < 3) return;
  let all = {};
  try { all = JSON.parse(localStorage.getItem(SK0) || "{}") || {}; } catch {}
  const k = sk0Key();
  delete all[k];
  all[k] = { b: out };
  const ks = Object.keys(all);
  for (const x of ks.slice(0, Math.max(0, ks.length - 12))) delete all[x];
  try { localStorage.setItem(SK0, JSON.stringify(all)); } catch {}
};
// (2) A tab switch whose results are already in hand (the early listener's answer for this search and tab,
// __ctHas): no placeholder at all; degoog's own stays invisible for the few ms until the results replace it (never
// another tab's results, Alex 2026-12-21). Safety: not replaced within 400 ms = drawn after all.
// (3) Not in hand: this tab's own placeholder at once (below), in the same frame degoog clears the old results.
let skShown = "";
const skelHeld = (g) => {
  if (g.ctOut) return false;
  const has = globalThis.__ctHas;
  if (typeof has !== "function" || !has(curQ(), curType(), pageOf())) return false;
  if (!g.ctHeld) { g.ctHeld = 1; setTimeout(() => { if (g.isConnected && !g.dataset.ctSkel) { g.ctOut = 1; skel(g); } }, 400); }
  return true;
};
// degoog just drew a placeholder: redraw it in the shape of what comes, before the screen updates
const skel = (root) => {
  for (const g of root.matches?.(".skeleton-results, .skeleton-image-grid") ? [root] : root.querySelectorAll?.(".skeleton-results, .skeleton-image-grid") || []) {
    if (g.dataset.ctSkel) continue;
    if (!g.classList.contains("skeleton-results--more") && skelHeld(g)) continue;
    g.dataset.ctSkel = "1";
    if (!g.classList.contains("skeleton-results--more")) { skShown = searchId(); g.style.setProperty("--ct-skd", `${-(performance.now() % 1600)}ms`); sk0Rec(g); }
    sk0Drop();
    const w = g.clientWidth || document.getElementById("results-list")?.clientWidth || innerWidth;
    const t = skelGet()[skelKey(w)];
    if (g.classList.contains("skeleton-image-grid")) {
      // Task 304 (Alex 2026-12-27: "sometimes images load in as four column rather than 2 on phone initially"; before:
      // v237, ⚑ 1797708068601): the count of columns is never picked here. The tiles carry degoog's most (6) and the
      // grid's own CSS (custom.css, ct-img) shows as many as the pictures will have at the width the list has right
      // now; degoog's grid reads the same rules (inline.js). A width read here could be an early ~980 px iPhone layout,
      // a hidden tab or a page that narrows later, and nothing would put it right afterwards.
      const cols = 6;
      const ar = (t && t.ar) || [140, 100, 175, 115, 155, 90, 135, 105].map((h) => h / 200); // degoog's tiles at a 200px column
      const per = Math.max(3, Math.ceil(((innerHeight * 1.2) / (Math.min(w, innerWidth || w) / cols)) / (ar.reduce((a, b) => a + b, 0) / ar.length)));
      const line = (cls, pct) => { const s = document.createElement("span"); s.className = cls; const i = document.createElement("i"); i.className = "ct-skt"; i.style.width = `${pct}%`; s.append(i); return s; };
      const colsEl = [];
      for (let c = 0; c < cols; c++) {
        const col = document.createElement("div");
        col.className = "image-column";
        for (let r = 0; r < per; r++) {
          const k = c + r * cols, card = document.createElement("div");
          card.className = "ct-skimg";
          const th = document.createElement("div");
          th.className = "image-thumb-wrap ct-skb-in";
          th.style.aspectRatio = `1 / ${ar[k % ar.length]}`;
          const info = document.createElement("div");
          info.className = "image-info";
          info.append(line("image-title", 55 + ((k * 37) % 40)), line("image-source", 30 + ((k * 23) % 30)));
          card.append(th, info);
          col.append(card);
        }
        colsEl.push(col);
      }
      g.replaceChildren(...colsEl);
      // the count the screen shows (for the report's predicted vs final columns), read after the frame is drawn
      predNote({ cols: 0 });
      const sk = SKP;
      requestAnimationFrame(() => { if (sk && g.isConnected) sk.cols = colsEl.filter((c) => getComputedStyle(c).display !== "none").length; });
      continue;
    }
    // List tabs: the measured rows, repeated until the screen is full (the "more results" placeholder keeps its count).
    // Nothing measured yet on this device/width (v237 ⚑ "loading screens not unified across all tabs"): a standard
    // result row (icon + site, title, two snippet lines) in the same look as everywhere else, not degoog's own grey cards
    const rowsOf = t && t.rows && t.rows.length ? t.rows : skelDefRows(w);
    const more = g.classList.contains("skeleton-results--more"), n = more ? g.children.length || 3 : 0, cards = [];
    let y = 0;
    for (let i = 0; (more ? i < n : y < innerHeight * 1.2) && i < 30; i++) {
      const s = rowsOf[i % rowsOf.length], c = document.createElement("div");
      c.className = "ct-skc";
      c.style.height = `${s.h}px`;
      c.style.marginBottom = `${s.gap}px`;
      if (s.ut != null) c.dataset.ut = s.ut;
      for (const b of s.b) c.append(skelBlock(...b));
      cards.push(c);
      y += s.h + s.gap;
    }
    g.classList.add("ct-skel-m");
    // task 76: the first result's offset (what sits above it: meanings row, a list card) as this search's word class
    // predicts it (predTop); no agreement yet = the measured last offset (no data) or the smallest one (a neutral slot)
    const top = more ? 0 : predTop(rowsOf[0].top || 0);
    if (top) g.style.paddingTop = `${top}px`;
    g.replaceChildren(...cards);
  }
};
// ===== Right expectations before anything loads (task 76) =====
// Per tab|phone/PC|word class (CT.predClass, from the search words only), this device keeps the last finals: m = a
// meanings row came (0/1), top = the first result's offset in the list (px). The skeleton uses a value only when
// CT.predPick finds PRED_RATE agreement; the search's report (page/04 spdSend -> /spd) carries predicted vs final, so
// the feed's spd.pred gives the match rate per class and the mean shift in px. Only the class and numbers are sent.
const PRED = "ct-pred2"; // v402: the meanings row left the list (above the box), so older tops counted it
const predGet = () => { try { return JSON.parse(localStorage.getItem(PRED) || "{}") || {}; } catch { return {}; } };
const predK = (cls) => `${curType()}|${PHONE.matches ? "p" : "d"}|${cls}`;
let SKP = null; // this search's skeleton: what it predicted
const predNote = (o) => { const q = curQ(), cls = CT.predClass(q); if (SKP && SKP.q === q.toLowerCase() && SKP.ty === curType()) return; SKP = { q: q.toLowerCase(), ty: curType(), cls, t: performance.now(), top: null, pt: 0, pm: null, ...o }; };
const predTop = (last) => {
  const q = curQ(), cls = CT.predClass(q), h = predGet()[predK(cls)] || {};
  const t = CT.predPick(h.top, 4), m = CT.predPick(h.m), b = CT.predPick(h.b), bh = CT.predPick(h.bh, 8);
  const tops = Array.isArray(h.top) ? h.top.filter((x) => typeof x === "number") : [];
  const top = t != null ? t : tops.length >= CT.PRED_MIN ? Math.min(...tops) : last;
  predNote({ top, pt: t != null ? 1 : 0, pm: m, pb: b, pbh: bh });
  return top;
};
// At the search's report: the final layout vs what the skeleton drew; kept for the next prediction. {} = nothing drawn
const predFinal = (q) => {
  const s = SKP, list = document.getElementById("results-list");
  if (!s || s.q !== String(q || "").toLowerCase() || !list) return {};
  SKP = null;
  const T = (globalThis.__ctT && globalThis.__ctT.q === s.q) ? globalThis.__ctT.t0 : null;
  const out = { pcl: s.cls, skt: T != null ? Math.max(0, Math.round(s.t - T)) : null };
  if (s.cols != null) { out.pcol = s.cols || null; out.fcol = list.querySelectorAll(".image-column").length || null; return out; }
  const r = [...list.children].find((e) => e.classList.contains("result-item") && e.style.display !== "none");
  if (!r) return out;
  const top = Math.round(restRect(r).top - list.getBoundingClientRect().top), fm = document.querySelector(".ct-mean") ? 1 : 0;
  // task 82 (b): the top box measured the same way, predicted only, not drawn yet: 0 none / 1 card / 2 AI answer + its height
  const g = document.getElementById("at-a-glance"), gr = g && g.getClientRects().length ? g.getBoundingClientRect() : null;
  const fbh = gr && gr.height >= 8 ? Math.round(gr.height) : 0, fb = !fbh ? 0 : g.querySelector(".ct-aiw, .ct-ans") ? 2 : 1;
  Object.assign(out, { pm: s.pm, fm, pt: s.pt, sh: Math.abs(top - (s.top || 0)), pb: s.pb, fb, bsh: s.pbh != null ? Math.abs(fbh - s.pbh) : null });
  const all = predGet(), k = predK(s.cls), h = all[k] || (all[k] = { m: [], top: [] });
  h.m = [...(h.m || []), fm].slice(-CT.PRED_N); h.top = [...(h.top || []), top].slice(-CT.PRED_N);
  h.b = [...(h.b || []), fb].slice(-CT.PRED_N); h.bh = [...(h.bh || []), fbh].slice(-CT.PRED_N);
  try { localStorage.setItem(PRED, JSON.stringify(all)); } catch {}
  return out;
};
// Pictures shimmer in place (same tile as the placeholder) until they've loaded and the image AI has answered,
// then fade in; the first screen's pictures load first instead of waiting for the browser's lazy start
// v148 ⚑ (Images, Videos: "the item frames when they load, so I know something is coming there"): a picture that
// hasn't loaded has no height, so its tile was only a title line. Every tile now gets its frame at once: the
// shape this tab's pictures had last time on this device (skel store), shimmering. When the picture arrives
// the tile takes its true shape (v269: on screen too; the frame lasts only until the picture loads).
const frameAR = () => {
  const w = document.getElementById("results-list")?.clientWidth || innerWidth, t = skelGet()[skelKey(w)];
  const ar = t && Array.isArray(t.ar) && t.ar.length ? t.ar.reduce((a, b) => a + b, 0) / t.ar.length : 0.7; // v249: never a square when nothing is learned yet
  return `1 / ${Math.min(1.6, Math.max(0.5, ar)).toFixed(3)}`;
};
const picLoad = (el) => {
  const im = el.querySelector("img");
  if (!im) return;
  const idx = +el.dataset.idx;
  if (idx < 18) { im.loading = "eager"; im.fetchPriority = "high"; }
  im.decoding = "async";
  if (im.complete && im.naturalWidth) return;
  im.classList.add("ct-ld");
  const wrap = im.closest(".image-thumb-wrap");
  if (wrap) { wrap.classList.add("ct-frame"); wrap.style.setProperty("--ct-ar", frameAR()); }
  const done = () => {
    im.classList.remove("ct-ld");
    if (!wrap) return;
    // v269 (task 64, Alex: "completely get rid of that square bullshit"): every tile takes its picture's true shape
    // the moment it loads, on screen too; the frame only lasts until then
    wrap.classList.remove("ct-frame"); wrap.style.removeProperty("--ct-ar");
  };
  im.addEventListener("load", done, { once: true });
  im.addEventListener("error", done, { once: true });
};
// Result thumbnails (Videos, News, Web pictures): their frame has a fixed size already; it shimmers until the
// picture is in, instead of sitting empty (same tile as everywhere else)
const thumbLoad = (root) => {
  for (const im of root.querySelectorAll?.(".result-thumbnail-wrap img:not([data-ct-tl])") || []) {
    im.dataset.ctTl = "1";
    if (im.complete && im.naturalWidth) continue;
    im.classList.add("ct-ld");
    const done = () => im.classList.remove("ct-ld");
    im.addEventListener("load", done, { once: true });
    im.addEventListener("error", done, { once: true });
  }
};

// Weather card with no city ("Usage: !weather <city>") is noise: hide it (no default city on purpose)
const noUsage = (root) => {
  const list = root.matches?.(".command-result") ? [root] : [...(root.querySelectorAll?.(".command-result") || [])];
  for (const c of list) if (/^\s*Usage: !weather\b/.test(c.textContent)) {
    const box = c.parentElement?.children.length === 1 ? c.parentElement : c;
    box.style.display = "none";
  }
};

// ----- page/08-blocks.js: sitelinks, forums, videos, top stories -----
// Each step runs on its own: one error can't stop the others (errors go to the browser console)
// ===== Sitelinks, Discussions and forums, Videos, Top stories =====
// "Search <site>" under a site search's sitelinks: the typed words (or the search itself) + site:<host>, a normal search
const slSearch = (host) => {
  const f = mk("form", "ct-slq"); f.setAttribute("role", "search");
  const i = mk("input", "ct-slq-in"); i.type = "search"; i.name = "ct-slq"; i.placeholder = `Search ${host}`; i.setAttribute("aria-label", `Search ${host}`); i.enterKeyHint = "search";
  const b = mk("button", "ct-slq-go"); b.type = "submit"; b.setAttribute("aria-label", "Search"); b.append(mk("span", "ct-slq-ic"));
  f.append(i, b);
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = `${i.value.trim() || curQ()} site:${host}`;
    const to = goTo(q); if (!goSearch(to)) location.href = to; // task 344.5: in place, as a tab
  });
  return f;
};
// Built from the results already on the page (endless-scroll pages too), so they cost nothing: nothing is shown twice,
// nothing is lost (the per-site limit hides extra pages; these put them back to use), and each box sits where its
// best result ranked. Only Top stories asks for more, and only when the results themselves look like news.
// A YouTube link's video id (watch?v=, youtu.be/, shorts/, live/, embed/), else ""
const ytId = (u) => {
  try {
    const h = u.hostname.replace(/^(www|m|music)\./, "");
    const id = h === "youtu.be" ? u.pathname.slice(1) : h === "youtube.com" ? (u.searchParams.get("v") || (/^\/(?:shorts|live|embed)\/([^/?#]+)/.exec(u.pathname) || [])[1] || "") : "";
    return /^[\w-]{11}$/.test(id) ? id : "";
  } catch { return ""; }
};
const VIDEO_URL = (u, h) => (/(^|\.)youtube\.com$/.test(h) && /^\/(watch|shorts\/|live\/)/.test(u.pathname)) || h === "youtu.be" ||
  (/(^|\.)vimeo\.com$/.test(h) && /^\/\d+/.test(u.pathname)) || (/(^|\.)dailymotion\.com$/.test(h) && u.pathname.startsWith("/video/")) ||
  (/(^|\.)twitch\.tv$/.test(h) && /\/(videos|clip)\//.test(u.pathname)) || (/(^|\.)tiktok\.com$/.test(h) && /\/video\//.test(u.pathname));
const SE = { "stackoverflow.com": "Stack Overflow", "superuser.com": "Super User", "serverfault.com": "Server Fault", "askubuntu.com": "Ask Ubuntu", "mathoverflow.net": "MathOverflow" };
const forumName = (u, h) => {
  const p = u.pathname;
  if (/(^|\.)reddit\.com$/.test(h) && /^\/r\/[^/]+\/comments\//.test(p)) return `r/${p.split("/")[2]}`;
  if (h === "news.ycombinator.com" && p === "/item") return "Hacker News";
  if (SE[h] && /^\/questions\/\d+/.test(p)) return SE[h];
  if (/\.stackexchange\.com$/.test(h) && /^\/questions\/\d+/.test(p)) return h.replace(/\.stackexchange\.com$/, "").replace(/^./, (c) => c.toUpperCase()) + " Stack Exchange";
  if (/(^|\.)quora\.com$/.test(h) && p.length > 1 && !/^\/(profile|topic|search)\b/.test(p)) return "Quora";
  if (/(^|\.)github\.com$/.test(h) && /^\/[^/]+\/[^/]+\/discussions\/\d+/.test(p)) return `GitHub · ${p.split("/")[2]}`;
  if (/^\/post\/\d+\/?$/.test(p) && /(^|\.)lemmy\.|^(?:sh\.itjust\.works|programming\.dev|lemm\.ee|beehaw\.org|feddit\.[a-z.]+|sopuli\.xyz|slrpnk\.net|infosec\.pub|discuss\.tchncs\.de)$/.test(h)) return h; // task 167: Lemmy
  if ((h === "lobste.rs" && p.startsWith("/s/")) || (h === "tildes.net" && p.length > 1)) return h;
  if (/^(forums?|community|communities|discuss|discussions?|discourse|boards)\./.test(h) || /\/(forums?|threads?)\/[^/]|showthread\.php|viewtopic\.php|\/community\/[^/]+\/(td-p|m-p)\/|\/t\/[^/]+\/\d+/.test(p)) return h;
  return "";
};
// Dates: "3 hours ago" is exact; "Nov 20, 2026" only gives the day (core pubStamp)
const when = (t) => { const p = CT.pubStamp(t); return p ? { t: p, exact: /\d\s*(?:s|mi|h)[a-z]*\.?\s+ago\b/i.test(t) } : null; };
const ago = (w) => (w ? CT.ageShort(w.t) : "");
const fresh = (w) => !!w && Date.now() - w.t < (w.exact ? 2 : 3) * 864e5;
// "Looks like news": 3+ different sites with an exact "N minutes/hours ago" stamp from the last 24 h. Measured on the
// 50 recorded web searches: only steelers and taylor swift pass. v49's rule (2+ sites dated within 2-3 days) also
// fired on time in tokyo, days until christmas and 100 usd to eur (pages stamped with today's date).
const hot = (rows) => new Set(rows.filter((r) => r.w && r.w.exact && Date.now() - r.w.t < 864e5).map((r) => r.h)).size >= 3;
// Searches that looked like news, kept as a short hash of the search (not the words) for 12 h (in this tab only
// unless Personalized results is on: KEEP, page/01),
// the same time degoog keeps engine answers. Only these start a News search early on the next visit.
const NEWSY_KEY = "ct-newsy";
const qHash = (q) => { let h = 2166136261; for (const c of String(q).trim().toLowerCase()) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
const hashStore = (KEY) => {
  let m = {};
  try { const c = JSON.parse(KEEP.getItem(KEY) || "{}"); if (c && typeof c === "object") m = c; } catch {}
  const now = Date.now();
  for (const k of Object.keys(m)) if (!(now - m[k] < 432e5)) delete m[k];
  return {
    has: (h) => h in m,
    add: (h) => {
      m[h] = Date.now();
      const ks = Object.keys(m); if (ks.length > 300) ks.sort((a, b) => m[a] - m[b]).slice(0, ks.length - 300).forEach((k) => delete m[k]);
      try { KEEP.setItem(KEY, JSON.stringify(m)); } catch {}
    },
  };
};
const newsy = hashStore(NEWSY_KEY);
// Searches you opened the Images tab for (same hash, 12 h = degoog's cache, so their image search is still cached)
const visualSeen = hashStore("ct-visual");
const _info = new WeakMap();
const info = (el) => {
  if (_info.has(el)) return _info.get(el);
  let r = null;
  const a = el.querySelector("a.result-title");
  try {
    const u = new URL(a.href), h = hostOf(u);
    // The date: degoog's own (if row cleanup hasn't run), else the one cleanup moved to the source line (raw text kept)
    const p = el.querySelector(".result-snippet"), dEl = (p && p.querySelector(".result-date")) || el.querySelector(".result-url-row .ct-date");
    const raw = (a.textContent || "").replace(/\s+/g, " ").trim();
    r = {
      el, u, h, href: a.href, title: (el.dataset.ctCap ? cleanTitle(raw, a.href) : "") || raw,
      snippet: p ? (p.textContent || "").replace(dEl && p.contains(dEl) ? dEl.textContent : "", "").replace(/^\s*·\s*/, "").trim() : "",
      w: when(dEl ? dEl.dataset.raw || dEl.textContent : ""), thumb: el.querySelector(".result-thumbnail-wrap:not([style*='none']) img")?.src || "",
      dur: el.querySelector(".degoog-result--video-duration")?.textContent.trim() || "",
    };
    // The icon is read when a card is drawn, not when the row was first seen: a row whose own icon is not there (degoog
    // swapped a failed one for a letter, or it came in late) takes the one another result of the same site has
    Object.defineProperty(r, "fav", { get: () => { const im = el.querySelector("img.result-favicon"); return favOf(h, im && im.getAttribute("src") ? im.src : ""); }, enumerable: true });
    r.video = VIDEO_URL(u, h) || !!el.querySelector(".degoog-result--thumb--video");
    const ai = AIW.get(aiKey(resultUrl(el)));
    if (ai) { r.ai = ai.p; r.best = ai.best; }
    r.forum = r.video ? "" : forumName(u, h);
  } catch {}
  _info.set(el, r);
  return r;
};
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const favImg = (src) => {
  if (!src) return mk("span", "ct-fav ct-fav-x");
  const i = mk("img", "ct-fav"); i.alt = ""; i.loading = "lazy"; i.src = src;
  i.onerror = () => i.replaceWith(mk("span", "ct-fav ct-fav-x"));
  return i;
};
// "More" opens the matching tab exactly as tapping it would
const moreBtn = (label, type) => {
  const tab = document.querySelector(`.results-tab[data-type="tab:engine:${type}"], .results-tab[data-type="${type}"]`);
  if (!tab) return null;
  const b = mk("button", "ct-more", label);
  b.type = "button";
  b.onclick = () => { tab.click(); scrollTo({ top: 0 }); };
  return b;
};
// Sideways row (Videos, Top stories): swipe on phones, arrows on PC that only show when there's more to see
const scroller = () => {
  const wrap = mk("div", "ct-rowwrap"), row = mk("div", "ct-row");
  const prev = mk("button", "ct-arr ct-prev"), next = mk("button", "ct-arr ct-next");
  prev.type = next.type = "button"; prev.setAttribute("aria-label", "Back"); next.setAttribute("aria-label", "More");
  const upd = () => { wrap.classList.toggle("ct-can-prev", row.scrollLeft > 4); wrap.classList.toggle("ct-can-next", row.scrollLeft + row.clientWidth < row.scrollWidth - 4); };
  prev.onclick = () => row.scrollBy({ left: -row.clientWidth * 0.9, behavior: "smooth" });
  next.onclick = () => row.scrollBy({ left: row.clientWidth * 0.9, behavior: "smooth" });
  row.addEventListener("scroll", upd, { passive: true });
  wrap.append(prev, row, next);
  wrap.upd = () => requestAnimationFrame(upd);
  return [wrap, row];
};
// Images row tile's width before its picture arrives (task 60): the shape pictures had on this device's Images tab
// (frameAR, page/07: "1 / h:w"), as width / height
const imFrame = () => { const hw = parseFloat(String(frameAR()).split("/")[1]); return (hw > 0 ? Math.min(2, Math.max(0.5, 1 / hw)) : 1.4).toFixed(3); };
// ⚑ report (Alex, 2026-12-11: "a lot of things popping up in discussions and forums ... lets keep it to 3"): a list box
// (threads, papers) on Web holds at most 3; worth still decides how many up to it; "More …" opens the full tab.
// task 265 (Alex: "it just goes on for so long", the same box again): 2, shared by every list box (threads, papers, a
// site's "More from"). Why 2: a row is ~150 px on a phone (source line, 2-line title, 3-line snippet, padding), so 3 rows +
// heading + "More" fill two thirds of an 846 px screen (the report's), 2 under half; a box never grows after it is shown,
// what is cut is one tap away ("More ..." opens the tab, a site's rest stays in its fold line). Row taps are kept on the
// server only per kind (page/03 SEEN_KIND), not per row: the number rests on the screen, not on taps.
const LIST_MAX = 2;
const section = (cls, title) => { const s = fadeIn(mk("section", `ct-grp ${cls}`)); s.append(mk("h3", "ct-gh", title)); return s; };

const COUNT = /(\d[\d,.]*\s*[kK]?)\+?\s+(comments?|answers?|replies|reply|posts?|votes?)\b/i;
const forumRow = (r) => {
  const a = mk("a", "ct-fi"); a.href = r.href;
  // task 44: the same source line as the result rows: comment count shortened; a paper's journal, year, citations
  const sci = globalThis.__ctMETAW?.get(aiKey(r.href))?.s;
  const meta = mk("span", "ct-meta"); meta.append(favImg(r.fav), mk("span", "ct-src", (sci && sci.j) || r.forum));
  const cc = CT.commentCut(r.snippet), com = r.el && r.el.dataset.ctCom;
  const n = cc || com ? null : COUNT.exec(r.snippet);
  // task 167: the reply count last ("· 3 yr · 84 replies"); one that comes later is added by page/02 comPut
  const cnt = com ? CT.commentLabel(+com) : cc ? CT.commentLabel(cc.n) : n ? `${n[1].trim()} ${n[2].toLowerCase()}` : "";
  const bits = [CT.sciBits(sci), sci && sci.y ? "" : ago(r.w)].filter(Boolean);
  if (bits.length) meta.append(mk("span", "ct-when", bits.join(" · ")));
  if (cnt) meta.append(mk("span", "ct-when ct-com", cnt));
  const snip = cc ? r.snippet.slice(cc.len) : r.snippet.replace(new RegExp(`^\\s*${COUNT.source}[\\s.·:-]*`, "i"), "");
  // The community is already on the line above: drop it from the title (" : r/SteamDeck", " - Stack Overflow")
  const t = r.title.replace(/\s*[:|\-–—]\s*r\/[\w-]+\s*$/i, "").replace(new RegExp(`\\s*[-|–—:]\\s*${r.forum.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i"), "") || r.title;
  a.append(meta, mk("span", "ct-ft", t));
  if (snip) a.append(mk("span", "ct-fs", snip));
  return a;
};
const siteName = (h) => (/youtu/.test(h) ? "YouTube" : h.replace(/\.(com|tv|net|org)$/, "").replace(/^./, (c) => c.toUpperCase()));
const videoCard = (r) => {
  const a = mk("a", "ct-card ct-vc"); a.href = r.href;
  const pic = mk("span", "ct-pic");
  // YouTube results often come without a picture (or one that fails): your server signs the video's own still
  // (i.ytimg.com hqdefault, which every video has) so it loads through degoog's image proxy. It fades into the
  // box that is already there, so nothing moves.
  const yid = ytId(r.u);
  if (r.thumb || yid) {
    const i = mk("img"); i.alt = ""; i.loading = "lazy";
    let late = !r.thumb;
    const fill = () => { i.classList.add("ct-late"); i.onload = () => i.classList.add("ct-in"); bridge("yt", { id: yid }).then((j) => { if (j && j.to && i.isConnected) i.src = j.to; else i.remove(); }).catch(() => i.remove()); };
    i.onerror = () => { if (!late && yid) { late = true; fill(); } else i.remove(); };
    if (r.thumb) i.src = r.thumb; else fill();
    pic.append(i);
  }
  pic.append(mk("span", "ct-play"));
  if (r.dur) pic.append(mk("span", "ct-dur", r.dur));
  // task 44: the channel in place of the site, then the upload age
  const ch = globalThis.__ctCHW?.get(aiKey(r.href)), up = globalThis.__ctMETAW?.get(aiKey(r.href))?.u;
  const meta = mk("span", "ct-meta"); meta.append(favImg(r.fav), mk("span", "ct-src", ch || siteName(r.h)));
  const age = up ? CT.ageShort(up) : r.w ? ago(r.w) : "";
  if (age) meta.append(mk("span", "ct-when", age));
  a.append(pic, mk("span", "ct-ct", r.title), meta);
  return a;
};
const storyCard = (r) => {
  const a = mk("a", "ct-card ct-sc"); a.href = r.href;
  if (r.thumb) { const pic = mk("span", "ct-pic"); const i = mk("img"); i.src = r.thumb; i.alt = ""; i.loading = "lazy"; i.onerror = () => { i.style.visibility = "hidden"; /* keeps its box: no shape change after paint */ }; pic.append(i); a.append(pic); }
  else a.classList.add("ct-nopic");
  const meta = mk("span", "ct-meta"); meta.append(favImg(r.fav), mk("span", "ct-src", r.h));
  a.append(meta, mk("span", "ct-ct", r.title), mk("span", "ct-when", ago(r.w)));
  return a;
};

// Web's Videos box stacks like the Videos tab (v173, the offer left open since v162): a video from the same channel
// (server oEmbed, __ctCHW) or with a similar title (CT.vidSimilar) as an earlier card in the box goes under that card
// as "+N" on its picture; a tap puts them right after it. Copies never get here (core planPage hides them).
const vidBoxStack = (s, r) => {
  const ch = globalThis.__ctCHW?.get(aiKey(r.href)) || "", w = CT.vidWords(r.title);
  s.heads = s.heads || [];
  const h = s.heads.find((x) => (ch && x.ch === ch) || CT.vidSimilar(x.w, w));
  if (!h) { s.heads.push({ ch, w, r, card: null, copies: [], badge: null }); return false; }
  if (!h.card) h.card = [...s.row.children].find((x) => x.getAttribute("href") === h.r.href) || null;
  if (!h.card) return false;
  h.copies.push(videoCard(r));
  if (!h.badge) {
    h.badge = mk("button", "ct-vstack"); h.badge.type = "button";
    h.badge.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); let at = h.card, n = 0; for (const x of h.copies.splice(0)) { at.after(fadeIn(x, ++n)); at = x; } h.badge.remove(); h.badge = null; s.wrap?.upd(); }, true);
    h.card.querySelector(".ct-pic")?.append(h.badge);
  }
  const k = h.copies.length, from = ch && h.ch === ch ? ` from ${ch}` : " like this";
  h.badge.textContent = `+${k}`; h.badge.title = `${k} more${from}`;
  h.badge.setAttribute("aria-label", `${k} more video${k > 1 ? "s" : ""}${from}`);
  return true;
};

let G = { key: "" };
// Your Settings switches for these boxes. Known before results arrive, so the boxes are built in the same pass as
// the results (v49 waited for the server, which could rebuild the list after it was on screen): the last answer is
// kept in this browser (switch values only), and a change applies from the next page load. Missing = on.
const SHOW_KEY = "ct-show";
let SHOW = { pers: false, sl: true, forum: true, video: true, news: true, papers: true, ans: true, kp: true, img: true, qv: true, arch: true, mean: true, stars: true, plain: true, pw: true };
try { const c = JSON.parse(localStorage.getItem(SHOW_KEY) || "null"); if (c && typeof c === "object") SHOW = { ...SHOW, ...c }; } catch {}
bridge("prefs", {}).then((j) => { if (j && typeof j === "object") try { localStorage.setItem(SHOW_KEY, JSON.stringify(j)); } catch {} }).catch(() => {});
const used = (el) => el.classList.contains("ct-grouped");
const shown = (el) => el.style.display !== "none" && !used(el);
// Where a box goes (one rule for every box: page/08 groups, People also ask, a site's own box): before the first
// shown result worth less than the box (CT.boxAt / boxSpot), with the worth of the result it pushes down (nw) and its
// share, for CT.blockPick. null = no AI scores (caller keeps its old place). fmt defaults to this search's needs.
const fmtNow = () => CT.fmtShares(ready("needs", searchId())?.f);
const isBox = (el) => !!el && (el.classList.contains("ct-grp") || el.id === "ct-qa" || el.classList.contains("ct-kp"));
const placeAt = (worth, share, fmt = fmtNow()) => {
  const list = document.getElementById("results-list");
  if (!list) return null;
  const v = [...list.querySelectorAll(".result-item")].filter((el) => shown(el) && !info(el)?.video && !used(el));
  if (!fmt || worth == null || !v.length) return null;
  const rels = v.map((el) => info(el)?.ai);
  const i = CT.boxSpot(CT.boxAt(fmt, rels, worth), v.length, (k) => { let p = v[k].previousElementSibling; while (p && p.style && p.style.display === "none") p = p.previousElementSibling; return isBox(p); });
  // at the end it pushes down the next page's results, which rank below the last one here
  const ri = rels[Math.min(i, v.length - 1)], nw = typeof ri === "number" ? fmt.text * ri : null;
  // v229: every result it would push down, in order (CT.blockPick: each item must beat the next one it costs)
  const nws = rels.slice(Math.min(i, v.length - 1)).map((r) => (typeof r === "number" ? fmt.text * r : null));
  return i >= v.length ? { after: v[v.length - 1], nw, share, nws } : { before: v[i], nw, share, nws };
};

// v207 (NEXT task 14): where the search's best result really landed (server/15-rk: counts only, kept on this server).
// Once per Web search, 5 s after its first pass (boxes placed, folds done): the first 10 things in the list top to
// bottom, a result as [its address], a box as ["box", its addresses...]. Page 1 only (endless scroll adds below).
let RKS = "";
// task 248: which kind of box (server RKB names)
const rkBox = (el) => { const c = el.classList; return c.contains("ct-forum") ? "forum" : c.contains("ct-video") ? "video" : c.contains("ct-news") ? "news" : c.contains("ct-paper") ? "paper" : c.contains("ct-site") ? "site" : c.contains("ct-sl") ? "sl" : el.id === "ct-qa" ? "paa" : c.contains("ct-kp") ? "kp" : c.contains("ct-grp") ? "fold" : "other"; };
const rkSlots = (list) => {
  const out = [];
  for (const el of list.children) {
    if (out.length >= 10) break;
    if (el.style && el.style.display === "none") continue;
    if (el.classList.contains("result-item")) { if (shown(el)) { const a = el.querySelector("a.result-title"); if (a) out.push([a.href]); } continue; }
    if (isBox(el) || el.classList.contains("ct-grp") || el.classList.contains("ct-sl")) out.push(["box:" + rkBox(el), ...[...el.querySelectorAll("a[href^='http']")].slice(0, 11).map((a) => a.href)]);
  }
  return out;
};
const rkReport = (key) => {
  if (RKS === key) return;
  RKS = key;
  setTimeout(() => {
    try {
      if (searchId() !== key || !webTab) return;
      const q = qRaw(), list = document.getElementById("results-list");
      if (!q || !list || pageOf() > 1) return;
      const h = [...list.querySelectorAll(".result-item")].filter((el) => el.style.display === "none").slice(0, 30).map((el) => { const x = el.querySelector("a.result-title"); return x ? x.href : ""; }).filter(Boolean); // v211: results the page hid (cap, copies)
      bridge("rkp", { q }, JSON.stringify({ s: rkSlots(list), h })).catch(() => {});
    } catch {}
  }, 5000);
};
const groups = () => {
  if (!webTab || !SHOW) return;
  const list = document.getElementById("results-list");
  if (!list) return;
  const key = searchId();
  rkReport(key);
  if (G.key !== key) {
    list.querySelectorAll(".ct-grp, .ct-sl").forEach((x) => x.remove());
    list.querySelectorAll(".ct-grouped").forEach((x) => x.classList.remove("ct-grouped"));
    G = { key, sl: null, slTop: null, forum: null, video: null, paper: null, news: false, img: false, cut: false, old: new WeakSet(), mark: false };
  }
  for (const k of ["forum", "video", "paper", "sl"]) if (G[k] && !G[k].isConnected) G[k] = null; // degoog redrew the list
  const rows = [...list.querySelectorAll(".result-item")].filter((x) => x.style.display !== "none" || x.dataset.ctCap).map(info).filter(Boolean);
  let top = rows.find((r) => shown(r.el));
  if (!top) return;
  // A thread leading a search for content it doesn't hold (lyrics, recipe, specs: CT.contentAsk) isn't exempt from
  // the Discussions box (v173): the first result that isn't a thread or a video leads, the thread joins the box or,
  // alone, goes right under that result. First paint only; Google's order otherwise stays as it is.
  let lead = null;
  if (top.forum && SHOW.forum && !shaped() && !(G.old.has(top.el)) && CT.contentAsk(qRaw())) {
    const alt = rows.find((r) => shown(r.el) && !r.forum && !r.video);
    if (alt) { lead = top; top = alt; }
  }
  // Endless scroll: what's already on screen never changes when the next page goes in (v90: the top result grew by
  // a sitelink row and the boxes above took results from the new page, so everything under them jumped while you
  // read further down). Painted = drawn in an earlier frame: those results stay as they are and painted boxes don't
  // grow; a box that only the new page has enough for goes among the new page's results.
  const painted = (x) => !!x && G.old.has(x);
  if (!G.mark) {
    G.mark = true;
    requestAnimationFrame(() => { G.mark = false; if (G.key === key) for (const el of list.querySelectorAll(".result-item, .ct-grp, .ct-sl")) G.old.add(el); });
  }
  const late = rows.some((r) => painted(r.el));

  // Sitelinks: the top result's other pages from your results, under it (they leave the list, so no repeats)
  // Task 86 slice b (⚑ 'desmos'): on a site search (planPage's ctx.navSite, page 1) they go under the site
  // meant's own first row, wherever it ranks, and are its other pages in the engines' order, up to 6, with no worth
  // check against the result below: the AI scored all 30 'desmos' results 0.97-1.0, so "fits better than what it
  // pushes down" dropped them and the site's pages became one "N more from desmos.com" line. They are what a site
  // search asks for. Pages the answer AI folded as off-topic stay out.
  const SL_MAX = 3;
  const navS = LP && LP.key === key && LP.ctx && LP.ctx.navSite;
  const onNav = (r) => !!navS && !!r && (r.h === navS || r.h.endsWith(`.${navS}`));
  const navRow = navS ? rows.find((r) => shown(r.el) && onNav(r) && !r.video && !r.forum && !r.el.dataset.ctUnrel) : null;
  const slH = navRow || top;
  if (G.slTop !== slH.el) { G.sl?.remove(); G.sl = null; G.slTop = slH.el; }
  if (SHOW.sl && !slH.video && !slH.forum && !painted(G.sl || slH.el)) {
    const base = slH.href.split("#")[0];
    const same = rows.filter((r) => r !== slH && (navRow ? onNav(r) && !r.el.dataset.ctUnrel : r.h === slH.h) && !used(r.el) && !r.video && !r.forum && r.href.split("#")[0] !== base);
    const have = G.sl ? G.sl.querySelectorAll(".ct-sl-i").length : 0;
    // each sitelink is worth its place only if it fits better than the result it pushes down (no AI: up to SL_MAX)
    // ⚑ 1797707770454 ('dkms': 6 sitelinks + 2 more under one result, "keep three and then have a thing where it
    // searches just based on that website alone"): at most 3 everywhere; a site search also gets a "Search <site>" box
    // under them (Bing's and Google's sitelinks search box), which reaches the rest of the site's pages
    const below = rows.find((r) => r !== slH && shown(r.el) && !same.includes(r));
    const keep = !same.length ? [] : navRow ? same.slice(0, Math.max(0, SL_MAX - have)) : CT.blockPick(same, 1, below && typeof below.ai === "number" ? below.ai : null, SL_MAX - have, 0);
    if (keep.length && (G.sl || keep.length >= 2)) {
      if (!G.sl) { G.sl = fadeIn(mk("div", "ct-sl")); slH.el.querySelector(".result-body")?.append(G.sl); }
      const brand = slH.title.split(/\s[-|·:–—]\s/).pop();
      for (const r of keep) {
        const a = mk("a", "ct-sl-i"); a.href = r.href;
        const t = r.title.split(/\s[-|·:–—]\s/).filter((x) => x !== brand).join(" - ") || r.title;
        a.append(mk("span", "ct-sl-t", t));
        if (r.snippet) a.append(mk("span", "ct-sl-d", r.snippet));
        (G.sl.querySelector(".ct-slq") ? G.sl.querySelector(".ct-slq").before(a) : G.sl.append(a));
        r.el.classList.add("ct-grouped");
      }
      if (navRow && !G.sl.querySelector(".ct-slq") && !/(^|\s)site:/i.test(curQ())) G.sl.append(slSearch(navS));
    }
  }
  // 2+ of a kind become one box, placed where the first of them ranked (the top result stays a normal result, but a
  // thread leading a content search joins, see lead above); up to 3 threads or papers (LIST_MAX) / 8 videos, all from the page it was drawn with (later pages keep theirs, see painted)
  // extra: items from a search of that kind fetched for this page (no element; only when the box is first drawn,
  // so a box never grows after paint because of them)
  const box = (kind, test, max, build, title, tab, label, isRow, at, extra, stack) => {
    let s = G[kind];
    if (painted(s)) return; // on screen already: never grows
    let c = rows.filter((r) => r !== top && test(r) && !used(r.el) && !r.el.dataset.ctUnrel && !painted(r.el));
    // v229: items fetched from another search join only when their worth is known (no scores = only what the engines
    // ranked here gets grouped; nothing fetched is shown on a guess)
    if (!s && extra && extra.length && at && typeof at.nw === "number") {
      const have = new Set(rows.map((r) => r.href.split("#")[0]));
      c = c.concat(extra.filter((r) => !have.has(r.href.split("#")[0]) && have.add(r.href.split("#")[0])));
    }
    // task 139 (c): a crosspost (same post, other subreddit) once: the best-ranked copy is the candidate; the other
    // copies leave the list only once their twin is in the box (below)
    const twins = new Map();
    if (kind === "forum") {
      const seenK = new Set(s && s.tk ? s.tk : []);
      c = c.filter((r) => { const k = CT.threadKey(r.title, r.snippet); if (!k) return true; if (s && s.tk && s.tk.has(k)) { r.el?.classList.add("ct-grouped"); return false; } if (seenK.has(k)) { if (r.el) (twins.get(k) || twins.set(k, []).get(k)).push(r.el); return false; } seenK.add(k); return true; });
    }
    if (!s && c.length < 2) return;
    // only what's worth the results it pushes down (CT.blockPick); a box already drawn may take more, never fewer
    c = CT.blockPick(c, at && at.share, at && at.nw, max - (s ? s.row.children.length : 0), s ? 0 : 2, at && !s && !isRow ? at.nws : null); // a sideways row costs one slot whatever it holds
    if (!s && c.length < 2) return;
    if (!s) {
      const first = c.find((r) => r.el && r.el.style.display !== "none") || c.find((r) => r.el);
      if (late && !first) return; // nowhere to go below what's on screen
      s = G[kind] = section(`ct-${kind}`, title);
      if (isRow) { const [wrap, row] = scroller(); s.append(wrap); s.row = row; s.wrap = wrap; } else { s.row = mk("div", "ct-list"); s.append(s.row); }
      if (late) first.el.before(s); else if (at && at.before) at.before.before(s); else if (at && at.after) endOf(at.after).after(s); else if (first) first.el.before(s); else top.el.after(s);
      const m = moreBtn(label, tab); if (m) s.append(m);
    }
    const n = s.row.children.length;
    // list boxes never pass their max, scores or not; sideways rows (videos) cost one slot whatever they hold
    for (const r of c.slice(0, at && typeof at.nw === "number" && isRow ? c.length : Math.max(0, max - n))) {
      if (!(stack && stack(s, r))) s.row.append(build(r)); r.el?.classList.add("ct-grouped");
      if (kind === "forum") { const k = CT.threadKey(r.title, r.snippet); if (k) { (s.tk ||= new Set()).add(k); for (const el of twins.get(k) || []) el.classList.add("ct-grouped"); } }
    }
    s.wrap?.upd();
  };
  if (shaped()) return; // a plain list of the type asked for: no boxes or rows
  // Every box goes where it's worth more than the results (CT.boxAt): videos and images by the needs call's format
  // shares, forums / top stories / papers by their block share (CT.blockShare), each x how well its items fit.
  // Without the AI: degoog's own order, as before.
  const needs = ready("needs", key), fmt = CT.fmtShares(needs?.f);
  const bShare = (k) => CT.blockShare(fmt, needs?.b, k);
  const place = (worth, share) => placeAt(worth, share, fmt);
  const worthOf = (share, rels) => (share == null ? null : CT.boxWorth({ v: share }, rels, "v"));
  // A fetched search's results as box items (same shape as info()), the AI score riding along as ctRel
  const fetched = (name, forumOf) => {
    const j = ready(name, key);
    return (j && j.results || []).map((x) => {
      let u; try { u = new URL(x.url); } catch { return null; }
      const h = hostOf(u);
      return { u, h, href: x.url, title: cleanTitle(String(x.title || ""), x.url) || String(x.title || ""), snippet: String(x.snippet || ""), fav: favOf(h, x.favicon || ""),
        w: x.publishedAt ? { t: Date.parse(`${x.publishedAt}T12:00:00Z`), exact: false } : null, ai: typeof x.ctRel === "number" ? x.ctRel : undefined, forum: forumOf(u, h) };
    }).filter((r) => r && r.title && relOk(r.title, r.href));
  };
  if (SHOW.forum && (G.forum || CT.forumsAsked(needs))) { // task 139 (b): one rule for every web search (core forumsAsked)
    const ex = G.forum ? [] : fetched("forums", (u, h) => forumName(u, h) || siteName(h));
    const fs = bShare("forums");
    let at = fs == null || G.forum ? null : place(worthOf(fs, rows.filter((r) => r.forum && r !== top).map((r) => r.ai).concat(ex.map((r) => r.ai))), fs);
    if (lead && !G.forum) at = { after: top.el, nw: at ? at.nw : null, share: at ? at.share : null };
    box("forum", (r) => !!r.forum, LIST_MAX, forumRow, "Discussions and forums", "forums", "More discussions", false, at, ex);
    if (lead && !used(lead.el)) endOf(top.el).after(lead.el); // too few for a box: the thread goes under the leader
  } else if (lead && SHOW.forum) endOf(top.el).after(lead.el); // no box asked for: the thread still goes under the leader
  if (SHOW.papers !== false && !G.paper) {
    const ex = fetched("papers", (u, h) => siteName(h));
    const ps = bShare("papers");
    if (ps != null && ex.length >= 2) box("paper", () => false, LIST_MAX, forumRow, "Research papers", "science", "More papers", false, place(worthOf(ps, ex.map((r) => r.ai)), ps), ex);
  }
  // First-screen cutoff sample for the server (M2): the worth of the last result on screen, once per search,
  // measured after this pass is laid out, only while the page is still at the top
  if (fmt && !G.cut && PERS) { // kept only with Personalized results on (M1)
    G.cut = true;
    requestAnimationFrame(() => {
      if (scrollY > 40 || searchId() !== key) return;
      const v = [...list.querySelectorAll(".result-item")].filter((el) => shown(el) && el.getBoundingClientRect().top < innerHeight);
      const r = v.length && info(v[v.length - 1]);
      if (r && typeof r.ai === "number") bridge("cut", { w: (fmt.text * r.ai).toFixed(4) }).catch(() => {});
    });
  }
  if (SHOW.video) box("video", (r) => r.video, 8, videoCard, "Videos", "videos", "More videos", true, place(CT.boxWorth(fmt, rows.filter((r) => r.video).map((r) => r.ai), "video"), fmt && fmt.video), undefined, vidBoxStack);

  // Images row: drawn after the first result in this same pass, only if the image search is already in hand
  if (!G.img) {
    G.img = true;
    const j = ready("img", key);
    const at = j && place(CT.boxWorth(fmt, (j.results || []).map((x) => x && x.ctRel), "image"), fmt && fmt.image);
    const t = j && [...list.querySelectorAll(".result-item")].find(shown);
    const th = visThr();
    const pics = j ? (j.results || []).filter((x) => x && x.thumbnail && x.url && relOk(x.title, x.url) && !(th && VS.p.get(origOf(x.thumbnail)) < th.low) && !aiImg(hostOf(x.url))).slice(0, 12) : [];
    // pictures: the same rule as every box (worth the result pushed down); without the AI, a full row as before
    // v229 (SPEC.md, Alex: "same with images cant this be better somehow", stock photos on a discomfort question):
    // the row shows only when the search's needs say pictures help and they're worth the results they push down; no
    // worth data = no row (it used to show a full row on a guess). The Images tab is one tap away either way.
    const keep = at && typeof at.nw === "number" ? new Set(CT.blockPick(pics.map((x) => ({ x, ai: x.ctRel })), at.share, at.nw, pics.length).map((p) => p.x)) : null;
    if (keep) pics.splice(0, pics.length, ...pics.filter((x) => keep.has(x)));
    if (t && keep && pics.length >= 2) {
      const s = section("ct-imgs", "Images");
      const [wrap, row] = scroller();
      const fw = imFrame(), wait = new Set();
      // task 60: a tile takes its picture's true width only where that moves nothing in view: right of what the row
      // shows, or the whole row off screen; the rest keep the frame (picture whole inside) until scrolled past
      const fit = () => {
        const rr = row.getBoundingClientRect(), off = rr.bottom < 0 || rr.top > innerHeight;
        for (const a of wait) if (off || a.getBoundingClientRect().left >= rr.right) { a.style.setProperty("--ct-w", a.dataset.ctW); wait.delete(a); }
      };
      row.addEventListener("scroll", () => { if (wait.size) fit(); }, { passive: true });
      for (const x of pics) {
        const a = mk("a", "ct-im"); a.href = x.url; a.rel = "noopener"; a.dataset.ctV = origOf(x.thumbnail);
        a.title = String(x.title || ""); const kr = IMRAT.get(x.thumbnail); a.style.setProperty("--ct-w", kr ? kr.toFixed(3) : fw);
        const i = mk("img"); i.alt = String(x.title || ""); i.decoding = "async"; i.loading = "lazy";
        i.onload = () => {
          i.classList.add("ct-on");
          if (kr || !i.naturalWidth || !i.naturalHeight) return; // drawn in its true shape already
          a.dataset.ctW = Math.min(2, Math.max(0.5, i.naturalWidth / i.naturalHeight)).toFixed(3);
          if (!a.isConnected) { a.style.setProperty("--ct-w", a.dataset.ctW); return; }
          wait.add(a); fit();
        };
        i.onerror = () => { i.style.visibility = "hidden"; };
        i.src = x.thumbnail;
        a.append(i); row.append(a);
      }
      s.append(wrap);
      const m = moreBtn("More images", "images"); if (m) s.append(m);
      if (at && at.before) at.before.before(s); else if (at) endOf(at.after).after(s); else t.after(s);
      wrap.upd();
    }
  }
  // Top stories: only when the results look like news (hot). Drawn in this same pass, before paint, and only if the
  // News answer started at page load is already in hand; otherwise nothing is added and the search is remembered,
  // so the next visit starts the News search early. Fresh stories only, one per outlet, none already shown.
  if (SHOW.news && !G.news) {
    const ns = bShare("news");
    if (ns == null && !hot(rows)) return;
    G.news = true;
    const q = qRaw();
    if (!q) return;
    newsy.add(qHash(q));
    const j = ready("news", key);
    if (!j) return;
    const onPage = new Set(rows.map((r) => r.href.split("#")[0]));
    const seen = new Set();
    const items = (j.results || []).map((x) => {
      let u; try { u = new URL(x.url); } catch { return null; }
      const h = hostOf(u);
      const rel = /(\d+)\s+(minute|hour|day)s?\s+ago/i.exec(x.snippet || "");
      const w = rel ? when(rel[0]) : x.publishedAt ? { t: Date.parse(`${x.publishedAt}T12:00:00Z`), exact: false } : null;
      return { h, href: x.url, title: cleanTitle(String(x.title || ""), x.url) || String(x.title || ""), w, thumb: x.thumbnail || "", fav: favOf(h, x.favicon || ""), ai: x.ctRel };
    // Real News answers carry no date at all (recorded steelers/nvidia: 0 of 55 dated), so undated stories count as
    // current (a News search returns current news) and keep degoog's order; one dated older than fresh() is left out
    }).filter((r) => r && r.title && (!r.w || fresh(r.w)) && !onPage.has(r.href.split("#")[0]) && !seen.has(r.h) && seen.add(r.h));
    const t = [...list.querySelectorAll(".result-item")].find(shown);
    if (!t) return;
    const at = place(worthOf(ns, items.map((r) => r.ai)), ns);
    const got = CT.blockPick(items, at && at.share, at && at.nw, 8);
    if (got.length < (at && typeof at.nw === "number" ? 2 : 3)) return;
    items.splice(0, items.length, ...got);
    const s = section("ct-news", "Top stories");
    const [wrap, row] = scroller();
    items.forEach((r) => row.append(storyCard(r)));
    s.append(wrap);
    const m = moreBtn("More news", "news"); if (m) s.append(m);
    if (at && at.before) at.before.before(s); else if (at) endOf(at.after).after(s); else t.after(s);
    wrap.upd();
  }
};

// ----- page/09a-ai-spot.js: the top spot's AI summary box (aiWanted, aiBox, aiPass) and shared answer state -----
// ===== Answer card, local answers (core answers.js: math, units, cooking, tip/percent, dates, patterns) =====
// Worked out from the search words alone, so it's drawn in the same pass that clears the panel area for a new
// search: in place before the results, nothing reserved, nothing late. While it's there, every other panel in the
// area (AI summary, math-slot...) is hidden by CSS (one answer per search; patterns and sums come first).
let ansFor = null, ansVal = null, aiVal = false;
// A course number, bare digits allowed here (the server knows whether that course exists)
const cmuQ = (q) => { const m = /^(\d{2})-?(\d{3})\b/.exec(String(q || "").trim()); return m ? CT.cmuCourse(q, new Set([`${m[1]}-${m[2]}`])) : null; };
const TYPE_WORDS = /\b(?:pdf|paper|reddit|docs|documentation|recipe|github|lab|lecture|slides|video|videos|youtube|wiki|wikipedia)\b/i;
const aiWanted = (q) => {
  if (!AI_ON.on || !q || q.startsWith("!")) return false;
  // Every Web search gets the spot at the top (v140, the user: something is always there, the AI answer when nothing
  // else fills it: the glance card, an answer or a featured snippet take its place, in the same pass)
  return !bangFor(q);
};
// The AI spot (task 132): our own streamed AI answer box (.ct-aiw, the same one a search with no card gets: /aiw
// long poll, sentences checked against the results, no citations or source marks, Show more, follow-up field),
// reserved at its final size (core aiSize) in the pass that clears the area, before the results; it starts asking
// once the results are on the page (the model answers from them). ai-summary's own panel (switched off by safeoff.js;
// if switched on again) is never shown: no 12 s wait for it, no hiding when it errs, no 1.5 s hug of its text.
// (M4's shaped answers, steps / table / timeline / chart in the older fixed spot, were cut in task 244.)
// v222 (task 29, Alex: "why does the snippet format allow blank space"; SPEC.md Size and loading): the top box is as
// tall as what it holds and no taller. Only while an answer is still coming does it keep a slot.
const SLOT_LINES = 4;
const setLines = (box, n) => { if (n) { box.dataset.lines = String(n); box.style.setProperty("--ct-lines", String(n)); } else { delete box.dataset.lines; box.style.removeProperty("--ct-lines"); } };
const waitLines = (n) => Array.from({ length: n }, () => mk("span", "ct-ai-line"));
// "painted" = on the screen at least one frame: from then on nothing but your tap may make it taller
const seen = (el) => requestAnimationFrame(() => requestAnimationFrame(() => { el.dataset.seen = "1"; }));
// The top results as the model sees them (title, snippet, address): the AI answer, its follow-ups, recipe and product asks
const topRes = (n) => [...document.querySelectorAll("#results-list .result-item")].filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped")).slice(0, n).map(info).filter(Boolean)
  .map((r) => ({ t: r.title, s: r.snippet, u: r.href, h: r.h }));
const aiBox = () => {
  const box = mk("div", "ct-ai");
  box.dataset.mode = "aiw";
  box.setAttribute("role", "region"); box.setAttribute("aria-label", "AI answer"); seen(box); // its heading is the answer box's own (aiwHead, task 220)
  return box;
};
const aiPass = (g, key) => {
  // ai-summary's panel, if it is still switched on: never drawn (our box has the spot)
  for (const p of g.querySelectorAll(".glance-ai")) { const w = [...g.children].find((c) => c.contains(p)) || p; w.style.display = "none"; w.dataset.ctHid = "1"; }
  if (!aiVal) return;
  const res = drawnFor === key || !!document.querySelector("#results-list .result-item");
  let box = [...g.children].find((c) => c.classList.contains("ct-ai"));
  if (!box) { g.style.display = ""; box = aiBox(); g.prepend(box); }
  aiwOn(box, res && !!document.querySelector("#results-list .result-item"));
};
// ----- page/09c-card.js: the answer card's frame (ansCard) and its one-line facts (fitLine) -----
const ansCard = (a) => {
  const box = mk("div", "ct-ans");
  box.dataset.kind = a.kind; box.dataset.from = a.from || "";
  if (a.copy) { box.tabIndex = 0; box.setAttribute("role", "button"); box.dataset.copy = a.copy; box.setAttribute("aria-label", `${a.value || a.title || a.copy}. Copy`); }
  const label = mk("div", "ct-ans-label");
  label.append(mk("span", "ct-ans-l", a.src ? `${a.label} · ${a.src}` : a.label), mk("span", "ct-ans-copied", "Copied"));
  box.append(label);
  if (a.kind === "nosnip" || a.kind === "info") {
    // The sentence as the page wrote it, then the page itself (title link, like a result)
    // Same size as the AI summary's spot (v150 ⚑): three lines, filled with the sentences that follow on the same page;
    // snipFit hides the ones that don't fit whole (never cut mid-sentence by them). v161 ⚑: the whole card is one fixed
    // size in every case (label, three lines, one footer line: exactly the AI spot's 122 px), so the snippet, the
    // "random letters" note and its loading lines never move anything.
    const tx = mk("div", "ct-ans-text ct-snip");
    snipBody(tx, a);
    box.append(tx);
    // v187 ⚑ (the user: "i dont think we need a source at all ... like a wiki card"): no source footer.
    // Task 220 (Alex 2026-12-23, "yes i love d"): no switch to the AI any more; the facts box ends in "Ask a follow-up"
    // (factsAsk, page/09m) and the AI writes nothing for it until something is asked. A search with no card (nosnip)
    // is the AI answer box itself (aiwOn, its "✦ AI answer" heading).
    // v288 (task 24): a kind's fixed action (song: Lyrics, CT.songAct) sits at the top right as a pill; the first
    // line's float makes room for it (ct-ans-act), so no line moves and the card keeps its rows and height
    if (a.kind === "info" && a.g && a.g.act && a.g.act.fix && /^https?:\/\//.test(a.g.act.u)) { const l = mk("a", "ct-ans-act", `${a.g.act.t} ↗`); l.href = a.g.act.u; l.rel = "noopener"; label.append(l); box.classList.add("ct-has-act"); }
    // task 85 (Round 5): Listen (song) / Watch (film) service icons from the results sit at the top right too;
    // --ct-xw adds their width to the first line's float, so no line moves
    if (a.kind === "info" && a.g && a.g.svc && a.g.svc.length) {
      const verb = a.g.kind === "film" ? "Watch" : "Listen";
      for (const v of a.g.svc) { const l = mk("a", "ct-ans-svc"); l.href = v.u; l.rel = "noopener"; l.title = `${verb} on ${v.t}`; l.setAttribute("aria-label", `${verb} on ${v.t}`); const im = mk("img"); im.alt = ""; im.src = v.f; im.onerror = () => { im.remove(); l.textContent = v.t[0]; }; if (v.f) l.append(im); else l.textContent = v.t[0]; label.append(l); }
      box.style.setProperty("--ct-xw", `${a.g.svc.length * 30}px`);
    }
    if (a.kind === "info") box.append(factsAsk(a));
    box._ans = a;
  } else if (a.href) { const t = mk("a", "ct-ans-title", a.title); t.href = a.href; t.rel = "noopener"; box.append(t); }
  else if (a.kind === "wx") wxBody(box, label, a);
  else if (a.kind === "chance") chBody(box, label, a);
  else if (a.kind === "timer") tmBody(box, label, a);
  else if (a.kind === "stk") stkBody(box, label, a);
  else if (a.kind === "dict") dictBody(box, label, a);
  else if (a.kind === "recipes") rcpBody(box, a);
  else if (a.kind === "pkg") pkgBody(box, label, a);
  else if (a.kind === "flt") fltBody(box, label, a);
  else if (a.cv) cvBody(box, label, a);
  else if (a.kind !== "sports") {
    const v = mk("div", "ct-ans-value");
    if (a.swatch) { const sw = mk("span", "ct-ans-sw"); sw.style.background = a.swatch; v.append(sw); }
    v.append(a.value);
    box.append(v);
  }
  if (a.detail && !a.cv && a.kind !== "sports" && a.kind !== "nosnip" && a.kind !== "timer") box.append(mk("div", "ct-ans-detail", a.detail));
  if (a.cal && a.kind === "date") calBody(box, a.cal);
  // task 332: the food card's facts line (portion, per 100 g, the other nutrients, USDA's entry), whole items only;
  // task 337: the developer tools' facts the same way (a subnet's mask, hosts and kind never cut mid-word on a phone)
  if ((a.kind === "food" || a.kind === "cal" || a.kind === "pattern") && Array.isArray(a.parts) && a.parts.length) { const l = mk("div", "ct-ans-detail ct-fit ct-fit-drop"); a.parts.forEach((x) => l.append(mk("span", "ct-it", x))); box.append(l); }
  if (a.kind === "sports") spBody(box, a);
  if (a.kind === "cmu") {
    // Facts line: "12 units · 14.3 hrs/wk · 4.0 ★★★★☆ · prereq 15-122"; people line: "Spring 2026 · Railing 4.3 · +N"
    const facts = mk("div", "ct-ans-detail ct-fit ct-fit-drop");
    a.parts.forEach((p) => {
      if (typeof p === "string") { facts.append(mk("span", "ct-it", p)); return; }
      const r = mk("span", "ct-it ct-rating", `${p.stars.toFixed(1)} `);
      const st = mk("span", "ct-stars", "★★★★★");
      st.style.setProperty("--r", String(p.stars));
      st.setAttribute("aria-label", `${p.stars.toFixed(1)} out of 5`);
      r.append(st);
      facts.append(r);
    });
    const people = mk("div", "ct-ans-detail ct-fit");
    if (a.sem) people.append(mk("span", "", a.sem));
    for (const p of a.profs) { const it = mk("span", "ct-it"); it.append(mk("span", "ct-fn", `${p.full.slice(0, p.full.length - p.last.length)}`), `${p.last} ${p.r}`); people.append(it); }
    people.append(mk("span", "ct-plus"));
    if (a.prof) box.append(people, facts); else box.append(facts, people);
  }
  return box;
};
// One line, items never cut (re-measured when the width changes): people that don't fit fold into "+N"; mixed
// facts (units, hours, rating, prereq) that don't fit are dropped whole from the end, never a bare "+N"
const fitLine = (line) => {
  const its = [...line.querySelectorAll(".ct-it")], more = line.querySelector(".ct-plus");
  if (!its.length) return;
  its.forEach((x) => { x.hidden = false; });
  if (more) more.hidden = true;
  let hid = 0;
  while (line.scrollWidth > line.clientWidth + 1 && hid < its.length - 1) { its[its.length - 1 - hid].hidden = true; hid++; if (more) { more.hidden = false; more.textContent = `+${hid}`; } }
};
// Task 324 (Alex approved: a small month calendar in the top box for date searches): the month of the answer's day,
// that day marked, the days from today to it tinted (when today is in those weeks), today ringed. Always 6 weeks (8 rows of 18 px = 6 lines of 24),
// so every date card is the same height whatever the month; drawn with the card, never redrawn. Floats right of
// the card's text (CSS .ct-has-cal), which wraps beside it on a phone.
const calBody = (box, c) => {
  const day = (t) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t || "")); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const d = day(c.d);
  if (!d) return;
  const f = day(c.from), lo = f && f < d ? f : d, hi = f && f > d ? f : d, today = new Date(), t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const cal = mk("div", "ct-cal");
  cal.setAttribute("role", "img");
  cal.setAttribute("aria-label", `Calendar, ${d.toLocaleDateString("en-US", { month: "long", year: "numeric" })}`);
  cal.append(mk("div", "ct-cal-h", d.toLocaleDateString("en-US", { month: "long", year: "numeric" })));
  const g = mk("div", "ct-cal-g");
  for (const w of ["S", "M", "T", "W", "T", "F", "S"]) g.append(mk("span", "ct-cal-wd", w));
  const x = new Date(d.getFullYear(), d.getMonth(), 1 - new Date(d.getFullYear(), d.getMonth(), 1).getDay());
  // the span is tinted only when it starts in these 6 weeks: a day months away is just its day (no month-wide wash)
  const span = f && f >= x && f < new Date(x.getFullYear(), x.getMonth(), x.getDate() + 42);
  for (let i = 0; i < 42; i++, x.setDate(x.getDate() + 1)) {
    const el = mk("span", "ct-cal-d", String(x.getDate())), v = x.getTime();
    if (x.getMonth() !== d.getMonth()) el.classList.add("ct-cal-o");
    if (span && v >= lo.getTime() && v <= hi.getTime()) el.classList.add("ct-cal-in");
    if (v === d.getTime()) el.classList.add("ct-cal-on");
    if (v === t0.getTime()) el.classList.add("ct-cal-now");
    g.append(el);
  }
  cal.append(g);
  box.classList.add("ct-has-cal");
  box.prepend(cal);
};
// ----- page/09d-convert.js: converter card (units, cooking, currency, time zones) + FX chart -----
// ===== Converter card (Round 5 5.1.4/5/7, task 85; SPEC.md Category cards: value size, flat card, one piece = the converter) =====
// Units, cooking, currency and time zones are one card: head "Inches to centimeters" in title size (source at the
// right: "ECB · Dec 10"), the lead line "[12] [inches] =" whose amount and unit are edited in place, the answer in
// value size (tap it to pick the other unit; ⇅ swaps), then the rule line ("1 in = 2.54 cm"). Everything is worked out
// on the device (CT.convert / CT.currency / CT.tzConvert with the same words a search would use), nothing leaves the
// PC, and every row has a fixed height, so editing never moves the page.
const cvOpts = (a) => { const c = a.cv; return c.set === "cur" ? CT.cvCurrencies(FX) : c.set === "tz" ? CT.TZ_LIST : CT.cvUnits(c.set); };
const cvPick = (cls, opts, cur, label, text) => {
  const w = mk("span", `ct-cv-pick ${cls}`), t = mk("span", "ct-cv-pt", text), sel = mk("select", "ct-cv-sel");
  sel.setAttribute("aria-label", label);
  const list = opts.some((o) => o.k === cur) ? opts : [{ k: cur, n: text }].concat(opts);
  for (const o of list) { const op = mk("option", "", o.n); op.value = o.k; if (o.k === cur) op.selected = true; sel.append(op); }
  w.append(t, sel);
  return w;
};
const cvBody = (box, label, a) => {
  const c = a.cv;
  box._cv = a;
  label.classList.add("ct-wx-head", "ct-cv-head");
  label.querySelector(".ct-ans-l").textContent = c.head;
  label.append(mk("span", "ct-wx-src", c.src || ""));
  const lead = mk("div", "ct-cv-lead"), n = mk("input", "ct-cv-n");
  n.type = "text"; n.value = c.n; n.inputMode = c.set === "tz" ? "text" : "decimal"; n.autocomplete = "off"; n.spellcheck = false;
  n.setAttribute("aria-label", c.set === "tz" ? "Time" : "Amount"); n.size = Math.max(2, c.n.length);
  lead.append(n, cvPick("ct-cv-from", cvOpts(a), c.from, "Convert from", c.lead), mk("span", "ct-cv-eq", "="));
  const val = mk("div", "ct-cv-val");
  const sw = mk("button", "ct-cv-swap", "⇅"); sw.type = "button"; sw.setAttribute("aria-label", "Swap");
  val.append(cvPick("ct-cv-to", cvOpts(a), c.to, "Convert to", a.value), sw);
  box.append(lead, val, mk("div", "ct-cv-rule", c.rule));
  if (c.set === "cur") fxBody(box);
};
// The currency card's one chart (5.1.4): the pair's ECB rate over 30D / 1Y / 5Y, from this server's copy of the ECB
// history. The chart and chips have their room from the first paint; holding the chart shows that day's rate in the
// rule line. The change over the range sits beside the chips (colour never alone).
const FXMEM = new Map();
const FX_CHIPS = [["30d", "30D"], ["1y", "1Y"], ["5y", "5Y"]];
const fxBody = (box) => {
  box._fxR = "30d";
  const chips = mk("div", "ct-stk-chips ct-fx-chips");
  chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Chart range");
  for (const [r, t] of FX_CHIPS) { const b = mk("button", "ct-stk-chip", t); b.type = "button"; b.dataset.r = r; b.setAttribute("aria-pressed", String(r === box._fxR)); chips.append(b); }
  chips.append(mk("span", "ct-fx-chg"));
  box.append(mk("div", "ct-stk-chart ct-fx-chart"), chips);
  fxLoad(box);
};
const fxDraw = (box, pts) => {
  const ch = box.querySelector(".ct-fx-chart"), chg = box.querySelector(".ct-fx-chg");
  box.classList.remove("ct-stk-up", "ct-stk-down", "ct-stk-flat");
  ch.classList.remove("ct-stk-on");
  if (!pts) { box._fx = null; ch._xy = null; chg.textContent = ""; ch.textContent = pts === null ? "No rate history yet" : ""; return; }
  const a = { chart: { pts, x0: pts[0][0], x1: pts[pts.length - 1][0], base: pts[0][1] } };
  box._fx = a.chart;
  stkChart(ch, a);
  const first = pts[0][1], last = pts[pts.length - 1][1], dir = last > first ? "up" : last < first ? "down" : "flat";
  box.classList.add(`ct-stk-${dir}`);
  chg.textContent = `${dir === "up" ? "▲ " : dir === "down" ? "▼ " : ""}${Math.abs(((last - first) / first) * 100).toFixed(2)}%`;
};
const fxLoad = (box) => {
  const c = box._cv.cv, r = box._fxR, k = `${c.from}|${c.to}|${r}`;
  if (box._fxKey === k) return;
  box._fxKey = k;
  if (FXMEM.has(k)) { fxDraw(box, FXMEM.get(k)); return; }
  fxDraw(box, undefined);
  const done = (pts) => {
    if (pts) FXMEM.set(k, pts);
    if (box._fxKey !== k) return;
    fxDraw(box, pts);
    if (!pts) box._fxKey = ""; // ask again on the next pick
  };
  bridge("fxh", { f: c.from, t: c.to, r }).then((j) => done(j && Array.isArray(j.pts) && j.pts.length > 1 ? j.pts : null), () => done(null));
};
onClick(".ct-fx-chips .ct-stk-chip", (e, b) => {
  const box = b.closest(".ct-ans");
  if (!box || !box._cv) return;
  e.preventDefault(); e.stopPropagation();
  box._fxR = b.dataset.r;
  box.querySelectorAll(".ct-fx-chips .ct-stk-chip").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  fxLoad(box);
}, true);
const fxHold = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-fx-chart"), box = ch && ch.closest(".ct-ans");
  if (!box || !box._fx || !ch._xy) return;
  const rc = ch.getBoundingClientRect();
  if (!rc.width) return;
  const { pts, x0, x1 } = box._fx, t = x0 + ((e.clientX - rc.left) / rc.width) * (x1 - x0);
  let k = 0;
  for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[k][0] - t)) k = i;
  const p = pts[k], x = ch._xy.X(p[0]) / 10, c = box._cv.cv;
  ch.classList.add("ct-stk-on");
  ch.querySelector(".ct-stk-x").style.left = `${x}%`;
  const dot = ch.querySelector(".ct-stk-pt"); dot.style.left = `${x}%`; dot.style.top = `${ch._xy.Y(p[1])}%`;
  const day = new Date(p[0]).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  box.querySelector(".ct-cv-rule").textContent = `${day} · 1 ${c.from.toUpperCase()} = ${p[1].toLocaleString("en-US", { maximumSignificantDigits: 5 })} ${c.to.toUpperCase()}`;
};
const fxLet = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-fx-chart"), box = ch && ch.closest(".ct-ans");
  if (!box || !box._cv) return;
  ch.classList.remove("ct-stk-on");
  box.querySelector(".ct-cv-rule").textContent = box._cv.cv.rule;
};
document.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) fxHold(e); }, { passive: true });
document.addEventListener("pointerdown", fxHold, { passive: true });
document.addEventListener("pointerleave", (e) => { if (e.target.classList && e.target.classList.contains("ct-fx-chart")) fxLet(e); }, true);
document.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") fxLet(e); }, { passive: true });
document.addEventListener("pointercancel", fxLet, { passive: true });
// The same words a search would use, redone on the device: "12 in to cm", "2 cup of flour to g", "3:00pm est to pst"
const cvRedo = (c, n, from, to) => {
  const q = `${n} ${from}${c.ing ? ` of ${c.ing}` : ""} to ${to}`;
  return c.set === "cur" ? CT.currency(q, FX) : c.set === "tz" ? CT.tzConvert(q) : CT.convert(q);
};
// Fill the card in place from a new answer (the amount box keeps focus and what's being typed)
const cvSet = (box, a) => {
  const c = a.cv;
  box._cv = a; ansVal = a; box.dataset.copy = a.copy; box.setAttribute("aria-label", `${a.value}. Copy`);
  box.querySelector(".ct-ans-l").textContent = c.head;
  box.querySelector(".ct-wx-src").textContent = c.src || "";
  box.querySelector(".ct-cv-from .ct-cv-pt").textContent = c.lead;
  box.querySelector(".ct-cv-to .ct-cv-pt").textContent = a.value;
  box.querySelector(".ct-cv-from .ct-cv-sel").value = c.from;
  box.querySelector(".ct-cv-to .ct-cv-sel").value = c.to;
  box.querySelector(".ct-cv-rule").textContent = c.rule;
  if (c.set === "cur") fxLoad(box);
};
const cvEdit = (box, swap) => {
  const old = box._cv, c = old.cv, n = box.querySelector(".ct-cv-n");
  let from = box.querySelector(".ct-cv-from .ct-cv-sel").value, to = box.querySelector(".ct-cv-to .ct-cv-sel").value;
  if (swap) [from, to] = [to, from];
  const v = n.value.trim().replace(/,/g, "");
  const a = v && from !== to ? cvRedo(c, v, from, to) : null;
  if (a && c.ing && !a.cv.ing) Object.assign(a.cv, { ing: c.ing, set: "cook" }); // cups to tbsp of flour: keep the ingredient for the way back to grams
  n.classList.toggle("ct-cv-bad", !a && !!v && from !== to);
  if (!a) { if (from === to) cvSet(box, old); return; } // same unit both sides: nothing to work out
  n.size = Math.max(2, n.value.length);
  cvSet(box, a);
};
document.addEventListener("input", (e) => { const box = e.target.closest && e.target.closest(".ct-ans .ct-cv-n") && e.target.closest(".ct-ans"); if (box && box._cv) cvEdit(box); });
document.addEventListener("change", (e) => { const box = e.target.closest && e.target.closest(".ct-ans .ct-cv-sel") && e.target.closest(".ct-ans"); if (box && box._cv) cvEdit(box); });
onClick(".ct-cv-swap", (e, b) => {
  const box = b.closest(".ct-ans");
  if (!box || !box._cv) return;
  e.preventDefault(); e.stopPropagation();
  cvEdit(box, true);
}, true);
// ----- page/09e-dict.js: dictionary card + its sound button -----
// ===== Dictionary card (Round 5 5.1.9, task 85; SPEC.md Category cards 9: only when the search asks about the word) =====
// Head: the word in title size, its IPA in meta grey, a play button (the sound is fetched only on that tap, through
// this server), "Wiktionary" at the right. Meanings grouped by part of speech, grey numbers, the example in grey
// under each; 2 a group, "More meanings" opens the rest in place (your tap: the card may grow then, never by itself).
// "synonym for x": the synonyms first, each one a search for its meaning (no dead end); "how to pronounce x": the
// head's play button is the answer, the meanings stay closed to 1 a group. In hand with the results or not at all
// (degoog's define card then, as before): no reserved slot, so nothing moves.
const dictLink = (w) => { const a = mk("a", "ct-dict-sl", w); try { const u = new URL(location.href); u.searchParams.set("q", `${w} meaning`); u.searchParams.delete("page"); a.href = u.pathname + u.search; } catch { a.href = `?q=${encodeURIComponent(`${w} meaning`)}`; } return a; };
const dictBody = (box, label, a) => {
  box._dict = a;
  label.classList.add("ct-dict-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  if (a.ipa) label.append(mk("span", "ct-dict-ipa", a.ipa));
  if (a.au) { const p = mk("button", "ct-dict-play"); p.type = "button"; p.dataset.f = a.au; p.setAttribute("aria-label", `Play how ${a.label} sounds`); p.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>'; label.append(p); }
  label.append(mk("span", "ct-dict-src", a.src));
  const synRow = () => { const r = mk("div", "ct-dict-syn"); r.append(mk("span", "ct-dict-sk", "Similar")); a.syn.forEach((w, i) => { if (i) r.append(", "); r.append(dictLink(w)); }); return r; };
  if (a.mode === "syn") box.append(synRow());
  const keep = a.mode === "say" ? 1 : 2;
  let more = 0;
  for (const g of a.groups) {
    const gr = mk("div", "ct-dict-g");
    if (g.p) gr.append(mk("div", "ct-dict-pos", g.p.toLowerCase()));
    const ol = mk("ol", "ct-dict-ol");
    g.items.forEach((x, i) => {
      const li = mk("li", i >= keep ? "ct-dict-more" : "");
      li.append(mk("span", "ct-dict-t", x.t));
      if (x.ex) li.append(mk("div", "ct-dict-ex", x.ex));
      ol.append(li);
      if (i >= keep) more++;
    });
    gr.append(ol);
    box.append(gr);
  }
  if (a.mode !== "syn" && a.syn.length) { const r = synRow(); r.classList.add("ct-dict-more"); box.append(r); more++; }
  if (more) { const b = mk("button", "ct-more ct-dict-mo", "More meanings"); b.type = "button"; b.setAttribute("aria-expanded", "false"); box.append(b); }
};
const DICTAU = new Map();
onClick(".ct-dict-mo, .ct-dict-play", (e, b) => {
  const box = b.closest(".ct-ans[data-kind=dict]");
  if (!box) return;
  e.preventDefault(); e.stopPropagation();
  if (b.classList.contains("ct-dict-mo")) {
    const open = box.classList.toggle("ct-dict-open");
    b.textContent = open ? "Fewer meanings" : "More meanings"; b.setAttribute("aria-expanded", String(open));
    return;
  }
  const f = b.dataset.f, play = (u) => { try { new Audio(u).play().catch(() => b.classList.add("ct-dict-off")); } catch { b.classList.add("ct-dict-off"); } };
  if (DICTAU.has(f)) { play(DICTAU.get(f)); return; }
  b.classList.add("ct-dict-load");
  bridge("dicta", { f }).then((j) => {
    b.classList.remove("ct-dict-load");
    const x = j && j.a;
    if (!x || !x.a) { b.classList.add("ct-dict-off"); return; }
    const bin = atob(x.a), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const u = URL.createObjectURL(new Blob([u8], { type: x.t || "audio/mpeg" }));
    DICTAU.set(f, u); play(u);
  }, () => { b.classList.remove("ct-dict-load"); b.classList.add("ct-dict-off"); });
}, true);
// ----- page/09f-recipe.js: Top recipes card -----
// Round 5 "Top recipes" (task 85, SPEC.md Category cards 11): one row a recipe (site icon, name, rating · time · calories),
// compared before opening one; a tap opens the page and lights its result (Round 2 tap rule). Data with the results:
// drawn with them. Still being read: its 3 rows open at their final size and fill in place; fewer than 2 recipes
// closes it. A search naming another type or a site ("… recipe reddit") stays a plain list.
const recipeSearch = (q) => CT.shapeOf(q) === "recipe" && !CT.filterSite(q) && !/(?:^|\s)site:/i.test(q);
const rcpBody = (box, a) => {
  const list = mk("div", "ct-rcp");
  const res = a.wait ? [] : [...document.querySelectorAll("#results-list .result-item")];
  for (const x of a.wait ? [null, null, null] : a.rows) {
    const row = mk(x ? "a" : "div", `ct-rcp-r${x ? "" : " ct-rcp-ph"}`), ic = mk("span", "ct-rcp-i");
    if (x) {
      row.href = x.u; row.rel = "noopener"; row.dataset.u = x.u; row.title = x.n;
      const h = hostOf(x.u);
      const el = res.find((r) => litKey(resultUrl(r)) === litKey(x.u));
      const to = el && el.querySelector("a.result-title"); if (to && to.target) row.target = to.target;
      const src = favOf(h, (el && el.querySelector("img.result-favicon")?.src) || "");
      if (src) { const im = mk("img"); im.src = src; im.alt = ""; ic.append(im); }
      ic.setAttribute("aria-label", h);
    }
    if (x && x.ing) { row.classList.add("ct-rcp-d"); row.append(ic, mk("span", "ct-rcp-n", x.n), mk("span", "ct-rcp-g", x.ing), mk("span", "ct-rcp-h", x.how)); list.append(row); continue; }
    row.append(ic, mk("span", "ct-rcp-n", x ? x.n : ""), mk("span", "ct-rcp-f", x ? x.facts : ""));
    list.append(row);
  }
  box.classList.toggle("ct-rcp-wait", !!a.wait);
  box.append(list);
};
onClick("a.ct-rcp-r", (e, r) => {
  litUrls(r.dataset.u).forEach((x) => { x.classList.remove("ct-lit"); void x.offsetWidth; x.classList.add("ct-lit"); setTimeout(() => x.classList.remove("ct-lit"), 2200); });
});
// The card for the results being drawn: the list when it came with them, its waiting rows while the server is still
// reading the pages, null when there is none
const rcpFirst = (key, q) => {
  const w = globalThis.__ctPRW && globalThis.__ctPRW.get(q.trim().toLowerCase());
  if (w) return w.ld && w.ld.kind === "recipes" ? CT.recipesAnswer(w.ld.list) : null;
  const rs = topRes(6);
  if (rs.length < 2) return null;
  const wait = { kind: "recipes", wait: true, label: "Top recipes" };
  within(bridge("product", { q: q.trim(), u: rs.map((r) => r.u).join("|") }).catch(() => null), SLOT_MS).then((j) => {
    if (searchId() !== key || ansVal !== wait) return;
    const a = j && j.ld && j.ld.kind === "recipes" ? CT.recipesAnswer(j.ld.list) : null;
    const box = document.querySelector("#at-a-glance > .ct-ans.ct-rcp-wait");
    ansVal = a;
    if (!box) return;
    if (!a) { box.remove(); return; }
    const h = box.offsetHeight, card = ansCard(a);
    if (h) card.style.minHeight = `${h}px`; // 2 rows keep the 3 rows' room: nothing under it moves
    box.replaceWith(card);
    seen(card);
  });
  return wait;
};
// ----- page/09g-weather.js: weather card -----
// ===== Weather card (Round 5 5.1.2, task 85; SPEC.md Category cards, Alex 2026-12-10: flat card, value size, hourly strip) =====
// Head: the place in title size, source + time at the right. Value row: condition icon, the temperature in value size
// (its unit is a button: °F/°C, kept per device), condition + feels like, today's high/low at the right. One line only
// when rain or snow matters in the next 12 h. Hourly strip (PC 12 x 2 h, phone 8 x 3 h: both drawn, CSS picks), then
// the week on one shared scale. Every part has a fixed height, so the card is one size whatever the data.
const WXI = {
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5" fill="#f9e2af"/><g stroke="#f9e2af" stroke-width="1.8" stroke-linecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5z" fill="#f9e2af"/></svg>',
  part: '<svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="3.6" fill="#f9e2af"/><g stroke="#f9e2af" stroke-width="1.6" stroke-linecap="round"><path d="M9 2.4v1.5M2.4 9h1.5M4.3 4.3l1.1 1.1M13.7 4.3l-1.1 1.1"/></g><path d="M8 20h9.5a3.5 3.5 0 0 0 .2-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 8 20z" fill="#9ea6d8"/></svg>',
  partn: '<svg viewBox="0 0 24 24"><path d="M10.5 3a6 6 0 1 0 3.6 9.6A5 5 0 0 1 10.5 3z" fill="#f9e2af"/><path d="M8 20h9.5a3.5 3.5 0 0 0 .2-7 5 5 0 0 0-9.6 1.2A2.9 2.9 0 0 0 8 20z" fill="#9ea6d8"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M6.5 19h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 19z" fill="#9ea6d8"/></svg>',
  fog: '<svg viewBox="0 0 24 24"><path d="M6.5 13h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 13z" fill="#9ea6d8"/><g stroke="#9ea6d8" stroke-width="1.8" stroke-linecap="round"><path d="M4 16.5h16M6 20h12"/></g></svg>',
  rain: '<svg viewBox="0 0 24 24"><path d="M6.5 14h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 14z" fill="#9ea6d8"/><g stroke="#89b4fa" stroke-width="1.8" stroke-linecap="round"><path d="M8 17l-1 3M12.5 17l-1 3M17 17l-1 3"/></g></svg>',
  snow: '<svg viewBox="0 0 24 24"><path d="M6.5 14h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 14z" fill="#9ea6d8"/><g fill="#cdd6f4"><circle cx="8" cy="18" r="1.3"/><circle cx="12.5" cy="20" r="1.3"/><circle cx="17" cy="18" r="1.3"/></g></svg>',
  storm: '<svg viewBox="0 0 24 24"><path d="M6.5 14h11a4 4 0 0 0 .3-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 6.5 14z" fill="#9ea6d8"/><path d="M12.5 13.5l-3 5h2.6l-1.3 4 4.2-5.6h-2.7l1.4-3.4z" fill="#f9e2af"/></svg>',
};
const wxIco = (k, cls) => { const s = mk("span", `ct-wx-i ${cls}`); s.innerHTML = WXI[k] || WXI.cloud; s.setAttribute("aria-hidden", "true"); return s; };
const wxF = () => { try { const v = localStorage.getItem("ct-wx-unit"); if (v === "F" || v === "C") return v === "F"; } catch {} return CT.wxFahr(navigator.language); };
const wxVal = (w) => { const a = CT.wxAnswer(w, { f: wxF() }); if (a) a.raw = w; return a && !CT.cardUseful(a, curQ(), { off: liveOff }) ? a : null; }; // task 240: old or missing data = no card
const wxBody = (box, label, a) => {
  box._wx = a;
  label.classList.add("ct-wx-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  label.append(mk("span", "ct-wx-src", a.src || ""));
  if (a.wait) { box.classList.add("ct-wx-wait"); box.append(mk("div", "ct-wx-ph")); return; }
  const now = mk("div", "ct-wx-now");
  const t = mk("span", "ct-wx-t", a.value.replace(/°$/, "")); // "41" + the "°F" button
  const u = mk("button", "ct-wx-unit", `°${a.unit}`); u.type = "button"; u.setAttribute("aria-label", `Show in °${a.unit === "F" ? "C" : "F"}`);
  const left = mk("div", "ct-wx-l"); left.append(t, u);
  const mid = mk("div", "ct-wx-m"); mid.append(mk("div", "ct-wx-cond", a.cond), mk("div", "ct-wx-hl", `H ${a.hi}  L ${a.lo}`));
  now.append(wxIco(a.icon, "ct-wx-big"), left, mid);
  box.append(now);
  if (a.line) box.append(mk("div", "ct-wx-line", a.line));
  for (const [cls, cells] of [["ct-wx-h2", a.h2], ["ct-wx-h3", a.h3]]) {
    const row = mk("div", `ct-wx-hours ${cls}`);
    for (const c of cells) { const it = mk("div", "ct-wx-hr"); it.append(mk("span", "ct-wx-hh", c.h), wxIco(c.icon, "ct-wx-sm"), mk("span", "ct-wx-ht", c.t), mk("span", "ct-wx-hp", c.p)); row.append(it); }
    box.append(row);
  }
  const wk = mk("div", "ct-wx-week");
  for (const d of a.week) {
    const r = mk("div", "ct-wx-day");
    const bar = mk("span", "ct-wx-bar"), fill = mk("span", "ct-wx-fill");
    fill.style.left = `${d.a * 100}%`; fill.style.right = `${(1 - d.b) * 100}%`; bar.append(fill);
    if (d.dot != null) { const dot = mk("span", "ct-wx-dot"); dot.style.left = `${d.dot * 100}%`; bar.append(dot); }
    r.append(mk("span", "ct-wx-dn", d.name), wxIco(d.icon, "ct-wx-sm"), mk("span", "ct-wx-hp", d.p), mk("span", "ct-wx-lo", d.lo), bar, mk("span", "ct-wx-hi", d.hi));
    wk.append(r);
  }
  box.append(wk);
};
// The unit button: °F <-> °C, kept on this device; the card is redrawn in place at the same size
onClick(".ct-wx-unit", (e, b) => {
  const box = b.closest(".ct-ans[data-kind=wx]");
  if (!box || !box._wx || !box._wx.raw) return;
  e.preventDefault(); e.stopPropagation();
  try { localStorage.setItem("ct-wx-unit", box._wx.unit === "F" ? "C" : "F"); } catch {}
  const a = wxVal(box._wx.raw);
  if (!a) return;
  ansVal = a; const n = ansCard(a); box.replaceWith(n); n.querySelector(".ct-wx-unit")?.focus();
}, true);
// The forecast came after the results were drawn: the reserved card is filled in place (same size), or goes if none
const wxFill = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=wx].ct-wx-wait");
  const e = early.get("wx"), a = e && e.key === key && e.data && e.data.w ? wxVal(e.data.w) : null;
  if (!box) { if (!a) safe("glance", glance); return; } // none for this place: degoog's weather card, if before the results
  if (!a) { box.remove(); if (ansVal && ansVal.kind === "wx") ansVal = null; return; }
  ansVal = a; box.replaceWith(ansCard(a));
  spdMark("box");
};
// ----- page/09h-stock.js: stock card (chart, range chips, crosshair) -----
// ===== Stock card (Round 5 5.1.1, task 85; SPEC.md Category cards: value size, flat card, one piece = the chart) =====
// Head: the name in title size + "AAPL · NASDAQ" after it, the source at the right ("Delayed 15 min" / "Yahoo Finance").
// Value row: the price in value size + currency; the change (▲/▼ + colour) for the chosen range; one meta line (as of /
// at close, after hours when the market is closed and it differs). Chart: line + faint fill in the range's colour,
// dashed previous close on 1D, crosshair on hover/drag (the value row shows that point while held, nothing moves);
// range chips 1D 5D 1M 6M 1Y 5Y; facts as label/value cells (3 per row PC, 2 phone) with the 52-week range bar. Every
// part has a fixed height, so the card is one size whatever the data or range.
const STK_CHIPS = [["1d", "1D"], ["5d", "5D"], ["1mo", "1M"], ["6mo", "6M"], ["1y", "1Y"], ["5y", "5Y"]];
const stkVal = (s, e) => { const a = CT.stkAnswer(s); if (a) { a.raw = s; a.ask = (() => { try { return JSON.parse(e.sig).p; } catch { return ""; } })(); a.rs = {}; } return a && !CT.cardUseful(a, curQ(), { off: liveOff }) ? a : null; }; // task 240
const SVGNS = "http://www.w3.org/2000/svg";
const stkSvg = (tag, at) => { const n = document.createElementNS(SVGNS, tag); for (const k in at) n.setAttribute(k, at[k]); return n; };
// The chart: x by time (1D = the whole session, so a day in progress fills part of the width), y over the points and
// (1D) the previous close, 8% headroom. Drawn in a 1000 x 100 box stretched to the card (strokes don't stretch).
const stkChart = (wrap, a) => {
  wrap.textContent = "";
  const c = a.chart, pts = c.pts;
  const ys = pts.map((p) => p[1]).concat(c.prev ? [c.base] : []);
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = (y1 - y0) * 0.08 || Math.abs(y1) * 0.01 || 1; y0 -= pad; y1 += pad;
  const span = Math.max(1, c.x1 - c.x0);
  const X = (t) => Math.round(((t - c.x0) / span) * 10000) / 10;
  const Y = (v) => Math.round((1 - (v - y0) / (y1 - y0)) * 1000) / 10;
  const line = pts.map((p, i) => `${i ? "L" : "M"}${X(p[0])},${Y(p[1])}`).join("");
  const svg = stkSvg("svg", { viewBox: "0 0 1000 100", preserveAspectRatio: "none", "aria-hidden": "true" });
  svg.append(stkSvg("path", { d: `${line}L${X(pts[pts.length - 1][0])},100L${X(pts[0][0])},100Z`, class: "ct-stk-area" }));
  if (c.prev) svg.append(stkSvg("line", { x1: 0, x2: 1000, y1: Y(c.base), y2: Y(c.base), class: "ct-stk-prev", "vector-effect": "non-scaling-stroke" }));
  svg.append(stkSvg("path", { d: line, class: "ct-stk-line", "vector-effect": "non-scaling-stroke" }));
  wrap.append(svg);
  if (c.prev) { const l = mk("span", "ct-stk-pl", `Prev close ${CT.stkNum(c.base)}`); const yp = Y(c.base); l.style.top = yp > 80 ? `calc(${yp}% - 18px)` : `calc(${yp}% + 2px)`; wrap.append(l); }
  wrap.append(mk("span", "ct-stk-x"), mk("span", "ct-stk-pt"));
  wrap._xy = { X, Y };
};
const stkBody = (box, label, a) => {
  box._stk = a;
  label.classList.add("ct-wx-head");
  const l = label.querySelector(".ct-ans-l");
  l.textContent = a.label;
  if (a.sub) l.append(mk("span", "ct-stk-sub", ` · ${a.sub}`));
  label.append(mk("span", "ct-wx-src", a.src || ""));
  if (a.wait) { box.classList.add("ct-stk-wait"); box.append(mk("div", "ct-stk-ph")); return; }
  box.classList.add(`ct-stk-${a.dir}`);
  const v = mk("div", "ct-stk-now");
  v.append(mk("span", "ct-stk-v", a.value), mk("span", "ct-stk-cur", a.cur));
  const ch = mk("div", "ct-stk-chg");
  ch.append(mk("span", "ct-stk-d", a.chg), mk("span", "ct-stk-w", a.when ? ` ${a.when}` : ""));
  box.append(v, ch, mk("div", "ct-stk-meta", a.meta));
  const chart = mk("div", "ct-stk-chart");
  stkChart(chart, a);
  box.append(chart);
  const chips = mk("div", "ct-stk-chips");
  chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Chart range");
  for (const [r, t] of STK_CHIPS) { const b = mk("button", "ct-stk-chip", t); b.type = "button"; b.dataset.r = r; b.setAttribute("aria-pressed", String(r === a.r)); chips.append(b); }
  box.append(chips);
  const facts = mk("div", "ct-stk-facts");
  for (const [k, val] of a.facts) { const f = mk("div", "ct-stk-f"); f.append(mk("span", "ct-stk-k", k), mk("span", "ct-stk-fv", val)); facts.append(f); }
  if (a.w52) {
    const f = mk("div", "ct-stk-f"), row = mk("span", "ct-stk-fv ct-stk-52");
    const bar = mk("span", "ct-wx-bar"), dot = mk("span", "ct-wx-dot"); dot.style.left = `${a.w52.at * 100}%`; bar.append(dot);
    row.append(mk("span", "", a.w52.lo), bar, mk("span", "", a.w52.hi));
    f.append(mk("span", "ct-stk-k", "52-wk range"), row); facts.append(f);
  }
  box.append(facts);
};
// A range chip: that range's points from the server (once per card), redrawn in place; the price row shows the
// change over that range
onClick(".ct-stk-chip", (e, b) => {
  const box = b.closest(".ct-ans[data-kind=stk]");
  if (!box || !box._stk || !box._stk.raw) return;
  e.preventDefault(); e.stopPropagation();
  const a0 = box._stk, r = b.dataset.r, key = searchId();
  const draw = (rs) => {
    if (!box.isConnected || searchId() !== key) return;
    const a = CT.stkAnswer(a0.raw, { r, rs });
    if (!a) return;
    Object.assign(a, { raw: a0.raw, ask: a0.ask, rs: a0.rs });
    box._stk = a; ansVal = a;
    box.classList.remove("ct-stk-up", "ct-stk-down", "ct-stk-flat"); box.classList.add(`ct-stk-${a.dir}`);
    box.querySelector(".ct-stk-v").textContent = a.value;
    box.querySelector(".ct-stk-d").textContent = a.chg;
    box.querySelector(".ct-stk-w").textContent = a.when ? ` ${a.when}` : "";
    stkChart(box.querySelector(".ct-stk-chart"), a);
    box.querySelectorAll(".ct-stk-chip").forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.r === r)));
  };
  if (r === "1d") { draw(null); return; }
  if (a0.rs[r]) { draw(a0.rs[r]); return; }
  box.querySelectorAll(".ct-stk-chip").forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
  bridge("stk", { p: a0.ask, r }).then((j) => { if (j && j.s && Array.isArray(j.s.pts)) { a0.rs[r] = j.s; draw(j.s); } else draw(a0.r === "1d" ? null : a0.rs[a0.r]); }, () => {});
}, true);
// Crosshair: hover (mouse) or drag (touch/pen) over the chart shows the nearest point; the price row shows that point
// (its value, its change from the range's start, its time) while held, and goes back when let go. Nothing moves.
const stkHold = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-stk-chart");
  const box = ch && ch.closest(".ct-ans[data-kind=stk]");
  if (!box || !box._stk || !ch._xy) return;
  const a = box._stk, pts = a.chart.pts, rc = ch.getBoundingClientRect();
  if (!rc.width) return;
  const t = a.chart.x0 + ((e.clientX - rc.left) / rc.width) * (a.chart.x1 - a.chart.x0);
  let k = 0;
  for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i][0] - t) < Math.abs(pts[k][0] - t)) k = i;
  const p = pts[k], x = ch._xy.X(p[0]) / 10, y = ch._xy.Y(p[1]);
  ch.classList.add("ct-stk-on");
  ch.querySelector(".ct-stk-x").style.left = `${x}%`;
  const dot = ch.querySelector(".ct-stk-pt"); dot.style.left = `${x}%`; dot.style.top = `${y}%`;
  const c = CT.stkChg(p[1], a.chart.base);
  let when = "";
  try { when = new Date(p[0]).toLocaleString("en-US", { ...(a.chart.tz ? { timeZone: a.chart.tz } : {}), ...(a.chart.day ? { hour: "numeric", minute: "2-digit" } : {}), ...(a.r !== "1d" ? { month: "short", day: "numeric" } : {}), ...(a.r === "5y" ? { year: "numeric" } : {}) }); } catch {}
  box.querySelector(".ct-stk-v").textContent = CT.stkNum(p[1]);
  box.querySelector(".ct-stk-d").textContent = c.t;
  box.querySelector(".ct-stk-w").textContent = when ? ` ${when}` : "";
};
const stkLet = (e) => {
  const ch = e.target.closest && e.target.closest(".ct-stk-chart");
  const box = ch && ch.closest(".ct-ans[data-kind=stk]");
  if (!box || !box._stk) return;
  const a = box._stk;
  ch.classList.remove("ct-stk-on");
  box.querySelector(".ct-stk-v").textContent = a.value;
  box.querySelector(".ct-stk-d").textContent = a.chg;
  box.querySelector(".ct-stk-w").textContent = a.when ? ` ${a.when}` : "";
};
document.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) stkHold(e); }, { passive: true });
document.addEventListener("pointerdown", stkHold, { passive: true });
document.addEventListener("pointerleave", (e) => { if (e.target.classList && e.target.classList.contains("ct-stk-chart")) stkLet(e); }, true);
document.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") stkLet(e); }, { passive: true });
document.addEventListener("pointercancel", stkLet, { passive: true });
// The quote came after the results were drawn: the reserved card is filled in place (same size), or goes if none
const stkFill = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=stk].ct-stk-wait");
  const e = early.get("stk"), a = e && e.key === key && e.data && e.data.s ? stkVal(e.data.s, e) : null;
  if (!box) return;
  if (!a) { box.remove(); if (ansVal && ansVal.kind === "stk") ansVal = null; return; }
  ansVal = a; box.replaceWith(ansCard(a));
  spdMark("box");
};
// ----- page/09i-sports.js: sports card + live score refresh -----
// ===== Sports card (Round 5 5.1.3, task 85): head "NFL · Week 15" + status at the right (red dot "Q3 4:12" live,
// "Final", "Today 1:00 PM · CBS"); game view = logos 32 px, names (abbreviations on phones) with records under them and
// the two scores in value size, then the line score and, live, the last play; team view = Last / Next rows + standing.
// spFill redraws everything under the head in place (the live refresh), so the head and the box never move.
const spLogo = (u, cls) => {
  const logo = mk("span", cls);
  if (u) { const im = new Image(); im.alt = ""; im.decoding = "async"; im.onload = () => im.classList.add("ct-on"); im.src = u; logo.append(im); }
  return logo;
};
const spFill = (box, a) => {
  box.querySelectorAll(":scope > .ct-sp-body").forEach((x) => x.remove());
  const body = mk("div", "ct-sp-body");
  if (a.mode === "team") {
    for (const [k, r] of [["Last", a.last], ["Next", a.next]]) {
      if (!r) continue;
      const row = mk("div", "ct-sp-row");
      const opp = mk("span", "ct-sp-opp");
      opp.append(`${r.at} `, spLogo(r.opp.logo, "ct-sp-logo ct-sp-sm"), mk("span", "ct-sp-nm", r.opp.name), mk("span", "ct-sp-abbr", r.opp.abbr));
      const res = mk("span", "ct-sp-res");
      if (r.res) res.append(mk("span", `ct-sp-wl ct-sp-${r.res.toLowerCase()}`, r.res), ` ${r.score}`);
      row.append(mk("span", "ct-sp-k", k), opp, res, mk("span", "ct-sp-when", r.when));
      body.append(row);
    }
    if (a.stand) body.append(mk("div", "ct-sp-stand", a.stand));
    box.append(body);
    return;
  }
  const row = mk("div", "ct-sp");
  a.teams.forEach((t, i) => {
    const side = mk("span", `ct-sp-team${t.winner ? " ct-win" : ""}${i === 0 ? " ct-sp-away" : " ct-sp-home"}`);
    const nm = mk("span", "ct-sp-who");
    const top = mk("span", "ct-sp-n");
    top.append(mk("span", "ct-sp-nm", t.name), mk("span", "ct-sp-abbr", t.abbr));
    if (a.poss === (i === 0 ? "away" : "home")) { const p = mk("span", "ct-sp-poss", "●"); p.title = "Has the ball"; top.append(p); }
    nm.append(top, mk("span", "ct-sp-rec", t.record));
    side.append(spLogo(t.logo, "ct-sp-logo"), nm);
    row.append(side);
  });
  const mid = mk("span", "ct-sp-mid");
  if (a.showScore) mid.append(mk("span", `ct-sp-score${a.teams[0].winner ? " ct-win" : ""}`, a.teams[0].score), mk("span", "ct-sp-dash", "–"), mk("span", `ct-sp-score${a.teams[1].winner ? " ct-win" : ""}`, a.teams[1].score));
  else mid.append(mk("span", "ct-sp-dash", "at"));
  row.insertBefore(mid, row.lastChild);
  body.append(row);
  if (a.lines) {
    const tb = mk("table", "ct-sp-ls"), hd = mk("tr", "");
    hd.append(mk("th", "", ""), ...a.lines.heads.map((h) => mk("th", "", h)));
    tb.append(hd);
    for (const r of a.lines.rows) { const tr = mk("tr", ""); tr.append(mk("th", "", r[0]), ...r.slice(1).map((v) => mk("td", "", v))); tb.append(tr); }
    body.append(tb);
  }
  if (a.play) body.append(mk("div", "ct-sp-play", a.play));
  box.append(body);
};
// The score came after the results were drawn: the held card is filled in place; none = the box a reload would draw
const spLate = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=sports].ct-sp-wait");
  if (!box) return;
  const e = early.get("sports"), a = e && e.key === key && e.data && e.data.g ? CT.sportsAnswer(e.data.g) : null;
  if (!a) { box.remove(); ansVal = null; drawnFor = ""; try { ansPass(); } finally { drawnFor = key; } return; }
  ansVal = a; box.replaceWith(ansCard(a));
  if (a.live) livePoll(key, JSON.parse(e.sig).q);
  spdMark("box");
};
const spBody = (box, a) => {
  box._sp = a;
  const label = box.querySelector(".ct-ans-label");
  label.classList.add("ct-wx-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  const st = mk("span", "ct-wx-src ct-sp-st");
  if (a.live) st.append(mk("span", "ct-live-dot"));
  st.append(mk("span", "ct-sp-status", a.wait ? "ESPN" : a.status));
  label.append(st);
  if (a.wait) { box.classList.add("ct-sp-wait"); box.append(mk("div", "ct-sp-body")); return; }
  spFill(box, a);
};
// Live game: score and status refreshed in place (same size: tabular digits, fixed logo boxes) while the game is on
// and this tab is visible, every 60 s: the server keeps a live game for 60 s, so asking more often gets the same.
let liveT = 0;
const livePoll = (key, q) => {
  clearTimeout(liveT);
  liveT = setTimeout(async () => {
    if (searchId() !== key) return;
    if (document.visibilityState !== "visible") { document.addEventListener("visibilitychange", () => livePoll(key, q), { once: true }); return; }
    const j = await bridge("sports", { q }).catch(() => null);
    const a = j && j.g && CT.sportsAnswer(j.g);
    const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=sports]");
    if (!a || !box || searchId() !== key) return;
    ansVal = a;
    box._sp = a;
    spFill(box, a);
    const st = box.querySelector(".ct-sp-status");
    if (st) st.textContent = a.status;
    if (!a.live) box.querySelector(".ct-live-dot")?.remove(); else livePoll(key, q);
  }, 60000);
};
// ----- page/09j-package.js: package card -----
// Round 5 package card (task 85): name · registry + license, the latest version big, the install command, downloads and
// repo. One size in every state (waiting, found, not found), so nothing below ever moves.
const pkgBody = (box, label, a) => {
  label.classList.add("ct-pkg-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  if (a.lic) label.append(mk("span", "ct-pkg-lic", a.lic));
  const v = mk("div", "ct-pkg-main");
  v.append(mk("span", a.ok || a.wait ? "ct-pkg-v" : "ct-pkg-v ct-pkg-no", a.value), mk("span", "ct-pkg-w", a.when));
  const f = mk("div", "ct-pkg-facts");
  if (a.dl) { const s = mk("span", "", `${a.dlK} `); s.append(mk("b", "", a.dl)); f.append(s); }
  const link = (t, u) => { const l = mk("a", "ct-pkg-link", `${t} ↗`); l.href = u; l.rel = "noopener"; f.append(l); };
  if (a.repo) link(a.repo.replace(/^https?:\/\/(?:www\.)?(?:github\.com\/)?/, ""), a.repo); // owner/repo fits a phone
  if (!a.wait) link(a.site, a.url);
  box.append(v, glCmd(a.cmd), f);
};
const pkgVal = (key, q) => { const e = early.get("pkg"); return e && e.key === key ? CT.pkgAnswer(CT.pkgQuery(q), e.data === null ? null : e.data) : null; };
// The registry answered after the results were drawn: the card is filled in place (same size)
const pkgFill = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=pkg]"), a = box && pkgVal(key, curQ());
  if (!a || a.wait) return;
  if (a.nf && (CT.pkgQuery(curQ()) || {}).soft) { box.remove(); return; }
  ansVal = a; box.replaceWith(ansCard(a));
  spdMark("box");
};
// ----- page/09k-flight.js: flight card -----
// Round 5 flight card (task 85): number · airline + status, then departure —✈— arrival with each airport's own times,
// terminal and gate. One size in every state.
const fltBody = (box, label, a) => {
  label.classList.add("ct-flt-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  if (a.chip) label.append(mk("span", `ct-flt-chip${a.tone ? ` ct-flt-${a.tone}` : ""}`, a.chip));
  const main = mk("div", "ct-flt-main");
  if (a.ok) {
    const end = (s, cls) => {
      const c = mk("div", `ct-flt-end ${cls}`), t = mk("div", "ct-flt-t", s.t);
      t.append(mk("small", "", s.ap));
      c.append(mk("div", "ct-flt-ap", [s.code, s.city].filter(Boolean).join(" · ")), t, mk("div", "ct-flt-was", s.was ? `was ${s.was}` : ""), mk("div", "ct-flt-gate", s.gate));
      return c;
    };
    const line = mk("div", "ct-flt-line");
    line.style.setProperty("--at", String(a.at));
    line.append(mk("span", "ct-flt-plane", "✈\uFE0E"));
    main.append(end(a.dep, "ct-flt-dep"), line, end(a.arr, "ct-flt-arr"));
  } else if (a.msg) main.append(mk("div", "ct-flt-msg", a.msg), mk("div", "ct-flt-why", a.why));
  if (!a.ok) main.classList.add("ct-flt-none");
  const f = mk("div", "ct-flt-foot");
  f.append(mk("span", "", a.day || ""));
  if (!a.wait) { const l = mk("a", "ct-pkg-link", "FlightAware ↗"); l.href = a.url; l.rel = "noopener"; f.append(l); }
  box.append(main, f);
};
const fltVal = (key, q) => { const e = early.get("flt"); return e && e.key === key ? CT.fltAnswer(CT.fltQuery(q), e.data) : null; };
// The provider answered after the results were drawn: the card is filled in place (same size)
const fltFill = (key) => {
  if (searchId() !== key) return;
  const box = document.querySelector("#at-a-glance > .ct-ans[data-kind=flt]"), a = box && fltVal(key, curQ());
  if (!a || a.wait) return;
  if (a.nf && CT.fltQuery(curQ()).soft) { box.remove(); return; }
  ansVal = a; box.replaceWith(ansCard(a));
  spdMark("box");
};
// ----- page/09l-snippet.js: snippet formats (facts, info card, fit, more, fact taps, swipe) + the ✦ AI switch -----
// The card's own text: the plain line (nosnip), or the facts about the thing searched (info: Wikipedia / song /
// product / repo facts, or the AI's at-a-glance card) drawn in the format that fits the search (v188, the design
// canvas "degoog snippet formats"). Every piece is a .ct-snip-s, in priority order: snipFit hides whole pieces from the
// end (the picture before any of them), never one cut in half; a tap opens the rest in place.
const glHead = (a) => {
  const head = mk("div", "ct-snip-s ct-tb-h");
  const n = mk(a.link ? "a" : "b", "ct-info-n", a.name);
  if (a.link) { n.href = a.link; n.rel = "noopener"; }
  head.append(n);
  if (a.what) head.append(mk("span", "ct-tb-mut", ` · ${a.what}`));
  return head;
};
// v210 (NEXT task 13a2, Alex: "all of the snippets look ugly as hell"): facts are one aligned list (labels in one
// column, values in the next; every device), labels start with a capital, and a filler word the model left at the
// start of a value goes ("price currently $129" -> "Price $129")
const glVal = (v) => String(v || "").replace(/^(?:currently|presently|right now|now|as of now|today)[:,]?\s+(?=\S)/i, "");
const glKV = (facts) => {
  const g = mk("div", "ct-tb-kv");
  // v282 (task 42, D1): the row the search asks for is highlighted, in its own place (the first such row only)
  const q = curQ();
  let lit = false;
  facts.forEach((f) => { const k = String(f.k).trim(), v = glVal(f.v), c = mk("div", "ct-snip-s ct-tb-f"); c.append(mk("span", "ct-info-k", `${k.charAt(0).toUpperCase()}${k.slice(1)} `), mk("b", "", v)); c.title = `${k}: ${v}`; if (Array.isArray(f.u) && f.u.length) c.dataset.u = f.u.join(" "); if (!lit && CT.askedField(q, k)) { lit = true; c.classList.add("ct-tb-asked"); } g.append(c); });
  return g;
};
const glCmd = (cmd) => {
  const r = mk("div", "ct-snip-s ct-tb-cmd");
  r.append(mk("code", "", cmd));
  const b = mk("button", "ct-tb-copy", "Copy"); b.type = "button"; b.dataset.cmd = cmd; b.setAttribute("aria-label", `Copy ${cmd}`);
  r.append(b);
  return r;
};
// The closing summary only when it says something the facts don't (v210, Alex: "the summary sentence just repeats the
// three facts"): most of its words already in the name/facts = left out. Never the Wikipedia article's own paragraph
// (SPEC.md: no quote, the card's facts are the answer; snipBody passes no text for kind "kp").
const SUM_STOP = new Set("the and for with from that this are was were has have its it's into than then their there also which who what when where about over more most very can will been being such other".split(" "));
const glSumNew = (t, facts, name) => {
  const ws = CT.txtWords;
  const have = new Set(ws(`${name || ""} ${(facts || []).map((f) => `${f.k} ${f.v}`).join(" ")}`));
  const own = ws(t).filter((w) => w.length >= 3 && !SUM_STOP.has(w));
  if (!own.length) return false;
  const hit = own.filter((w) => have.has(w) || [...have].some((h) => h.length >= 4 && w.length >= 4 && (h.startsWith(w) || w.startsWith(h)))).length;
  return (facts || []).length < 2 || hit / own.length < 0.6;
};
const glSum = (t, facts, name) => (t && (!facts || glSumNew(t, facts, name)) ? mk("div", "ct-snip-s ct-tb-sum", t.split(/(?<=[.!?])\s+/).slice(0, 3).join(" ")) : null);
const snipBody = (tx, a) => {
  tx.replaceChildren();
  if (a.kind !== "info") { tx.append(mk("span", "ct-snip-s", `${a.value}${a.detail ? `. ${a.detail}` : ""}`)); return; } // no facts and no AI: the plain line (v187: never a quoted sentence)
  const g = a.gl || {}, f = g.format || "entity", facts = (a.facts || []).slice(0, 8), put = (...xs) => xs.forEach((x) => x && tx.append(x));
  // v231 (Round 2 rule 3, "the images are largely unnecessary"): infoTop passes no picture, the space goes to facts
  if (a.pic) { const im = mk("img", "ct-tb-pic"); im.src = a.pic; im.alt = ""; im.loading = "lazy"; im.decoding = "async"; im.onerror = () => { im.remove(); snipFit(tx); }; tx.append(im); }
  const muted = (t) => mk("div", "ct-snip-s ct-tb-mut", t);
  // Only the data compare card sets a format now (page/10: "cmp"); the AI's glance formats (answer, steps, vs, word,
  // best, news, contested) went with glanceParse (v220) and /sides (v350), their drawing with task 244.
  if (f === "cmp") {
    // Round 2 rule 5 (task 41): X vs Y of one kind, mirrored: A's value | the field | B's value, rows = the fields both
    // things' cards hold; a check + the bright value only on a field with a fixed better direction (CT.CMP_BETTER)
    tx.append(glHead(a));
    const grid = mk("div", "ct-cmp"), cell = (v, win, side) => { const d = mk("div", `ct-cmp-${side}${win ? " ct-cmp-win" : ""}`); if (win) d.append(glIcon("", "M5 12l5 5L20 7")); d.append(document.createTextNode(v)); d.title = v; return d; };
    for (const [k, va, vb, w] of g.rows || []) { const r = mk("div", "ct-snip-s ct-cmp-r"); r.append(cell(va, w < 0, "a"), mk("div", "ct-info-k ct-cmp-k", k), cell(vb, w > 0, "b")); r.title = `${k}: ${va} · ${vb}`; grid.append(r); }
    tx.append(grid);
  } else {
    // entity, recipe, place, software, other (and Wikipedia / product / repo cards): name · type, the direct answer or
    // today's hours, the 2-column facts, an install command, the one-line summary
    tx.append(glHead(a));
    if (g.lead) tx.append(mk("div", "ct-snip-s", g.lead));
    if (g.ctx && f !== "software") tx.append(f === "place" ? mk("div", "ct-snip-s", g.ctx) : muted(g.ctx));
    if (facts.length) tx.append(glKV(facts));
    if (g.cmd) tx.append(glCmd(g.cmd));
    put(glSum(g.sum || (a.from === "kp" ? "" : a.x), facts, `${a.name} ${a.what || ""} ${g.lead || ""}`));
  }
};
// A glance card's data as the top box (page/10 kpPass / productPass): it takes the snippet's place, or the AI spot's,
// in place (same size, so nothing moves even when product data lands after paint). An answer that isn't a snippet
// (math, units, a score...) keeps the spot: false, and the caller draws the card in the list as before.
// Task 39 (Alex: "couldnt u just make it so the behavior is consistent that way it doesnt even need to cache"): the top
// box is a pure function of what has arrived, never of the order it arrived in. Sources have a fixed rank (a checked
// Wikipedia card over product / repo facts over the AI's facts); a card only ever gives way to a higher rank, never to
// a later arrival of the same or a lower one. The v229 browser memo (it froze a wrong first answer for 12 h) is gone.
const BOX_RANK = { kp: 3, prod: 2, ai: 1 };
const infoTop = (g, kind, tapped) => {
  const top = document.getElementById("at-a-glance");
  if (!top || !g || !g.name) return false;
  const g0 = g; // task 175: the picture card's quiet lines replace the what-it-is line, so it keeps every fact
  g = CT.glanceClean(g); // v231 (Round 2 rule 2): no fact the name line already says
  // task 85 (Round 5): song Listen / film Watch icons from the page's results (CT.svcLinks)
  if (g.kind === "song" || g.kind === "film") {
    const res = [...document.querySelectorAll("#results-list .result-item")].filter((el) => el.style.display !== "none").slice(0, 20).map((el) => { const t = el.querySelector("a.result-title"); return { url: (t && t.href) || "", title: (t && t.textContent) || "", fav: (el.querySelector("img.result-favicon") || {}).src || "" }; });
    const svc = CT.svcLinks(g.kind, g.name, res, ((g.facts || []).find((f) => f.k === "Artist") || {}).v);
    if (svc.length) g = { ...g, svc };
  }
  if (!tapped && cmdShown(top)) return false; // task 49: a command card on screen keeps the box
  const kids = [...top.children], cur = kids.find((x) => x.classList.contains("ct-ans"));
  if (cur && !["nosnip", "info"].includes(cur.dataset.kind)) return false;
  // the AI's at-a-glance facts never replace Wikipedia / product / repo facts (those are checked data)
  if (!tapped && cur && cur.dataset.kind === "info" && (BOX_RANK[cur.dataset.from] || 0) > (BOX_RANK[kind] || 0)) return false;
  // Late data keeps the room that is already on screen, never more; no room left (the box had nothing and closed) = it
  // doesn't push the results, the caller puts the card where nothing seen moves
  const spot = cur || kids.find((x) => x.classList.contains("ct-ai"));
  if (!spot && !tapped && drawnFor === searchId()) return false;
  let lines = 0;
  if (!tapped && spot && spot.dataset.seen) { const t = spot.querySelector(".ct-snip"); lines = Number(spot.dataset.lines) || (t && Math.round(t.clientHeight / 24)) || SLOT_LINES; }
  const a = { kind: "info", from: kind, label: g.label || (g.src && g.src.t ? `From ${g.src.t}` : "About"), name: g.name, what: g.what || "", facts: g.facts || [], x: g.x || "", link: g.link || "", gl: g.gl || null, pic: "", href: (g.src && g.src.u) || (g.act && g.act.u) || "", title: g.act && g.act.t ? `${g.act.t} ↗` : "", g };
  // task 175: the picture card for a kind whose pictures passed the probe, only in the pass that draws the results
  // (its room is there before paint; late data or a tap keeps today's card in the room already on screen)
  // task 221: every other wiki kind gets one look, facts always showing (factCard), drawn in the same pass or on a tap
  const fresh = !tapped && drawnFor !== searchId(), fc = !!CT.factKind(g); // task 228: late data too (same card, in the room already on screen)
  const pic = !fc && fresh && CT.picOn(g.kind, g.pk);
  const card = fc ? factCard(g, a) : pic ? picCard({ ...g0, ...(g.svc ? { svc: g.svc } : {}) }, a) : ansCard(a);
  kids.forEach((x) => { if (x.classList.contains("ct-ans") || x.classList.contains("ct-ai")) x.remove(); });
  ansVal = a; aiVal = false;
  if (!pic && !fc) setLines(card, lines);
  // task 228: late data takes the height of the box it replaces, so nothing seen moves (what doesn't fit scrolls inside it: task 229, every fact and the follow-up field stay reachable)
  const room = fc && !fresh && !tapped && spot && spot.dataset.seen ? Math.round(spot.getBoundingClientRect().height) : 0;
  top.style.display = ""; top.prepend(card);
  if (room > 0) { card.style.height = `${room}px`; card.style.overflowX = "hidden"; card.style.overflowY = "auto"; }
  seen(card);
  card.querySelectorAll(".ct-snip").forEach(snipFit);
  if (fitRO) fitRO.observe(card);
  spdMark("box");
  return true;
};
const snipFit = (tx) => {
  tx.querySelectorAll(".ct-tb-more, .ct-tb-spare").forEach((x) => x.remove()); // v296: spare lines are re-laid each fit
  const ss = [...tx.querySelectorAll(".ct-snip-s")], pic = tx.querySelector(".ct-tb-pic"), box = tx.closest(".ct-ans");
  const over = () => tx.scrollHeight > tx.clientHeight + 1;
  tx.classList.remove("ct-clamp");
  // v212 (SPEC.md The card, long names): the name wraps to 2 lines; still too long = "· kind" goes first
  const hd = tx.querySelector(".ct-tb-h"), kd = hd && hd.querySelector(".ct-tb-mut");
  if (kd) { kd.hidden = false; if (hd.scrollHeight > hd.clientHeight + 1) kd.hidden = true; }
  ss.forEach((x) => { x.hidden = false; if (x.style.webkitLineClamp) { x.classList.remove("ct-tb-clamp"); x.style.webkitLineClamp = ""; } });
  if (pic) { pic.hidden = false; pic.style.width = pic.style.height = ""; }
  // v188: the picture never costs a fact: it goes first when anything doesn't fit beside it
  if (pic && over()) pic.hidden = true;
  let cut = 0;
  for (let k = ss.length - 1; k > 0 && over(); k--) { ss[k].hidden = true; cut++; }
  // only the closing summary didn't fit: it keeps the lines that are left ("…"), rather than leaving them empty
  const last = ss[ss.length - 1];
  if (cut === 1 && last && last.classList.contains("ct-tb-sum")) {
    last.hidden = false; last.classList.add("ct-tb-clamp");
    for (let n = 3; n >= 1; n--) { last.style.webkitLineClamp = String(n); if (!over()) break; if (n === 1) { last.hidden = true; last.classList.remove("ct-tb-clamp"); last.style.webkitLineClamp = ""; } }
  }
  if (over()) tx.classList.add("ct-clamp"); // one long sentence: "…" at the end of the last line
  // v222: beside a short card the picture shrinks to the text's height (under 48 px it goes): no blank under the text
  if (pic && !pic.hidden) {
    const end = Math.max(0, ...ss.filter((x) => !x.hidden && x.getClientRects().length).map((x) => x.getBoundingClientRect().bottom));
    const p = pic.getBoundingClientRect(), room = Math.floor(end - p.top);
    if (end && p.height && room < p.height) { if (room >= 48) pic.style.width = pic.style.height = `${room}px`; else pic.hidden = true; }
  }
  // v191: a fact value cut with "…" inside its cell is something hidden too (a tap opens it, wrapped in its cell)
  const trunc = [...tx.querySelectorAll(".ct-tb-f > b, .ct-tb-f > .ct-info-k")].some((x) => !x.closest("[hidden]") && x.scrollWidth > x.clientWidth + 1);
  if (box) box.classList.toggle("ct-snip-more", !!(cut || trunc || tx.classList.contains("ct-clamp") || (pic && pic.hidden)));
  if (!cut && !trunc && !over()) snipMore(tx, box);
};
// v296 (task 72, SPEC.md The card, spare lines; Alex ⚑ 1796889660859 ideas (1)+(2)): whole lines
// the card leaves empty hold the next facts people ask about the thing, each WITH its answer ("Written by Paul
// McCartney"), no tap needed. From the card's own data (server KP_SPARE: same item, same fetch), never a new request.
// A line shows only when it adds something the card doesn't say (new label, value not in the name line, rows or the
// search) and a shown result says that value (the same match a tapped fact lights up, rule 13); a value no result
// says is dropped, never asked as a question. Order: the field the search asks, then what People also ask asks
// (already fetched), then the kind's order. Never on the AI answer or an opened card. Re-laid each fit.
const MORE_MAX = 3;
const moreLines = (box) => {
  const a = box._ans, g = (a && a.g) || {}, more = Array.isArray(g.more) ? g.more : [];
  if (!more.length) return [];
  const shown = new Set((a.facts || []).map((f) => String(f.k).toLowerCase()));
  const said = ` ${moreWords(`${a.name || ""} ${a.what || ""} ${(a.facts || []).map((f) => f.v).join(" ")} ${curQ()}`)} `;
  const q = curQ(), j = ready("qs", searchId()), qs = j && Array.isArray(j.q) ? j.q.map(String) : [];
  const out = [];
  for (const f of more) {
    const k = String((f && f.k) || "").trim();
    if (!k || shown.has(k.toLowerCase())) continue;
    const vs = String(f.v || "").split(/,\s+/).map((v) => v.trim()).filter((v) => { const w = moreWords(v); return w.length >= 2 && !said.includes(` ${w} `) && litFind(v).length; });
    if (!vs.length) continue;
    out.push({ k, v: vs.join(", "), asked: CT.askedField(q, k), paa: qs.some((t) => CT.askedField(t, k)) });
  }
  const rank = (x) => (x.asked ? 0 : x.paa ? 1 : 2);
  return out.map((x, i) => [x, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map((x) => x[0]);
};
const moreWords = (t) => CT.txtWords(t).join(" ");
const snipMore = (tx, box) => {
  if (!box || box.classList.contains("ct-aiw-on") || box.classList.contains("ct-snip-open") || box.dataset.kind !== "info") return;
  const rows = moreLines(box);
  if (!rows.length) return;
  const lh = parseFloat(getComputedStyle(tx).lineHeight) || 24, top = tx.getBoundingClientRect().top;
  const used = Math.max(0, ...[...tx.children].filter((x) => !x.hidden && x.getClientRects().length).map((x) => x.getBoundingClientRect().bottom - top));
  const n = Math.min(MORE_MAX, Math.floor(((parseFloat(getComputedStyle(tx).maxHeight) || tx.clientHeight) - used) / lh));
  if (n < 1) return;
  // under the card's own rows, in the same aligned list (same label column), after its last row
  const kv = [...tx.querySelectorAll(":scope > .ct-tb-kv")].pop(), wrap = kv || mk("div", "ct-tb-kv ct-tb-more"), put = [];
  for (const f of rows.slice(0, n)) {
    const c = mk("div", "ct-snip-s ct-tb-f ct-tb-spare");
    c.append(mk("span", "ct-info-k", `${f.k} `), mk("b", "", f.v)); c.title = `${f.k}: ${f.v}`;
    if (f.asked) c.classList.add("ct-tb-asked");
    wrap.append(c); put.push(c);
  }
  if (!kv) tx.append(wrap);
  while (put.length && tx.scrollHeight > tx.clientHeight + 1) put.pop().remove();
  if (!kv && !put.length) wrap.remove();
};
// v212 (SPEC.md The card: taps): tap a fact = the result it came from (the first shown result whose title or text
// carries the value, else all its words) scrolls into view and lights up.
// Nothing found = the tap does what it did (opens the card).
const litNorm = (t) => CT.txtFold(t).replace(/[^\p{L}\p{N}.%$€£]+/gu, " ").trim();
const litFind = (v) => {
  const n = litNorm(v), ws = n.split(" ").filter((w) => w.length > 1 || /\d/.test(w));
  if (!n) return [];
  const rows = [...document.querySelectorAll("#results-list .result-item")].filter((x) => x.style.display !== "none" && !x.hidden && !x.closest("[hidden]"));
  const txt = rows.map((r) => ` ${litNorm([...r.querySelectorAll(".result-title, .result-snippet")].map((x) => x.textContent).join(" ") || r.textContent)} `);
  let hit = rows.filter((r, i) => txt[i].includes(` ${n} `) || txt[i].includes(n));
  if (!hit.length && ws.length) hit = rows.filter((r, i) => ws.every((w) => txt[i].includes(w)));
  return hit.slice(0, 1);
};
// task 41 (Round 2 rule 13): a fact that knows its source pages (data-u, product cards) lights exactly those results
const litKey = (u) => { try { const x = new URL(u); return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}${x.search}`.toLowerCase(); } catch { return ""; } };
const litUrls = (us) => {
  const want = new Set(String(us || "").split(" ").map(litKey).filter(Boolean));
  if (!want.size) return [];
  return [...document.querySelectorAll("#results-list .result-item")].filter((r) => r.style.display !== "none" && !r.hidden && !r.closest("[hidden]") && want.has(litKey(resultUrl(r))));
};
const litUp = (rows) => {
  if (!rows.length) return false;
  rows[0].scrollIntoView({ block: "center", behavior: "smooth" });
  rows.forEach((r) => { r.classList.remove("ct-lit"); void r.offsetWidth; r.classList.add("ct-lit"); setTimeout(() => r.classList.remove("ct-lit"), 2200); });
  return true;
};
// Long-press a fact = copy its value ("Copied" in its place for a moment); the click that follows is eaten
let lpT = 0, lpDone = false;
document.addEventListener("pointerdown", (e) => {
  const v = e.target && e.target.closest ? e.target.closest("#at-a-glance .ct-tb-f > b, #at-a-glance .ct-fc-f > dd") : null;
  clearTimeout(lpT); lpDone = false;
  if (!v) return;
  lpT = setTimeout(() => {
    lpDone = true;
    const val = v.textContent;
    try { navigator.clipboard.writeText(val); } catch {}
    v.textContent = "Copied"; setTimeout(() => { if (v.textContent === "Copied") v.textContent = val; }, 1200);
  }, 550);
});
for (const ev of ["pointerup", "pointercancel", "pointermove"]) document.addEventListener(ev, (e) => { if (ev !== "pointermove" || Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) > 6) clearTimeout(lpT); }, true);
document.addEventListener("contextmenu", (e) => { if (lpDone && e.target && e.target.closest && e.target.closest("#at-a-glance .ct-tb-f > b, #at-a-glance .ct-fc-f > dd")) e.preventDefault(); });
// Sideways swipe on the card = the next (left) / previous (right) meaning in the meanings row; not from the screen's
// edges (the browser's own back/forward swipe lives there)
let swX = null, swY = 0, swDone = false;
document.addEventListener("touchstart", (e) => {
  const c = e.touches.length === 1 && e.target.closest && e.target.closest('#at-a-glance > .ct-ans[data-kind="info"]'), x = c ? e.touches[0].clientX : 0;
  swX = c && x > 24 && x < innerWidth - 24 ? x : null; swY = c ? e.touches[0].clientY : 0; swDone = false;
}, { passive: true });
document.addEventListener("touchend", (e) => {
  if (swX == null || !e.changedTouches.length) return;
  const dx = e.changedTouches[0].clientX - swX, dy = e.changedTouches[0].clientY - swY; swX = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
  const row = document.querySelector(".ct-mean");
  if (!row) return;
  const cs = [...row.children], at = cs.findIndex((x) => x.classList.contains("ct-mean-cur")), nx = cs[at + (dx < 0 ? 1 : -1)];
  if (at < 0 || !nx || nx.tagName !== "A") return;
  swDone = true; nx.scrollIntoView({ block: "nearest", inline: "center" }); nx.click();
}, { passive: true });
// A search with no card: the box is the AI answer itself (v282, task 42: the same streamed box as the AI spot, with
// its "✦ AI answer" heading from the first paint, task 220). There is no way back to facts or a snippet (task 220).
const aiOpen = (box) => {
  box.classList.remove("ct-snip-open", "ct-snip-load", "ct-gl-wait");
  setLines(box, 0);
  aiwOn(box);
};
// ----- page/09m-ai-answer.js: the streamed AI answer box, follow-up, the answer boxes' taps -----
// ===== The AI answer box (v282, NEXT task 42; SPEC.md AI answer) =====
// Like Gemini's overview, or better (Alex 2026-12-10): roomy (16 px text on 26 px lines, paragraph space, padding), a
// few short paragraphs, "- " bullets or numbered steps, the heading "✦ AI answer" (task 220, Alex 2026-12-23: "like
// gemini and shows instnatly its ai"; there from the loading lines on, so nothing moves), no "Hide AI", no sources shown ("just have sources":
// the server checks every sentence against the results before it is sent). Its size comes from the search words
// (core aiSize: Short 2 / Medium 5 / Steps 8 lines), reserved at first paint with loading lines, so text arriving never
// moves the results; text past it = "Show more" (your tap); a shorter answer closes the rest once it is complete (no
// blank space, v222). Text streams in: the server sends each checked sentence as the model writes it (long poll
// /aiw) and the page lays the new words in one by one (22 ms apart: ~45 words/s, Gemini's pace). Under it the
// follow-up field: the question answers in place, from the same results. Never fails visibly: no text in the slot's
// 30 s or no model = "Couldn't write an answer yet." with Load again, and it tries again by itself every 15 s (4 times).
const AIW_LH = 26;
const AWC = new Map(); // per search words: the finished answer text (a switch back and forth draws it at once)
// Task 164 (⚑ 1797825282236 lists broken on phone): the model's lists come in many shapes; each is read as the list
// it is. A marker alone on its line ("1." / "-") takes the next line as its text, and a last one (cut mid-stream) waits
// for it; a run-on list in one line ("Do this: 1. Unplug. 2. Wait." / "You need: - flour - sugar - eggs") is split
// into its items; a lowercase line right under an item is that item's wrapped rest; a numbered item keeps its own
// number (a sentence between steps 2 and 3 doesn't restart the count at 1).
const AIW_MARK = /^(?:\d{1,2}[.)]|[-•*+])$/;
const aiwRun = (l) => {
  // numbered: markers at the line start or after . : ; ! ? ), each one more than the last, at least two
  const re = /(^|[.:;!?)]\s+)(\d{1,2})[.)]\s+(?=\S)/g, at = [];
  for (let m; (m = re.exec(l));) { const n = +m[2]; if (!at.length || n === at[at.length - 1].n + 1) at.push({ i: m.index + m[1].length, n }); }
  if (at.length >= 2) {
    const head = l.slice(0, at[0].i).trim();
    return [...(head ? [head] : []), ...at.map((a, j) => l.slice(a.i, j + 1 < at.length ? at[j + 1].i : l.length).trim())];
  }
  // bulleted: a line that starts with "- " (2+ more inside: "Name - what it is" stays one item) or "...: - " (1+ more)
  let head = "", rest = "";
  const lead = /^[-•*+]\s+(.*)$/.exec(l), colon = lead ? null : /^(.*?[:.!?])\s+[-•]\s+(?=\S)(.*)$/.exec(l);
  if (lead) rest = lead[1]; else if (colon) { head = colon[1]; rest = colon[2]; } else return [l];
  const parts = rest.split(/\s+[-•]\s+(?=\S)/);
  if (parts.length < (lead ? 3 : 2)) return [l];
  return [...(head ? [head] : []), ...parts.map((x) => `- ${x.trim()}`)];
};
const aiwBlocks = (t) => {
  const out = [], lines = [];
  for (const raw of String(t || "").split(/\n+/)) { const l = raw.replace(/(\*{1,2})(?=\S)([^*\n]*?\S)\1/g, "$2").trim(); if (l) lines.push(...aiwRun(l)); }
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (AIW_MARK.test(l)) { if (i + 1 < lines.length) lines[i + 1] = `${l} ${lines[i + 1]}`; continue; }
    const m = /^(\d{1,2})[.)]\s+(.*)$/.exec(l), u = /^[-•*+]\s+(.*)$/.exec(l);
    const k = m ? "ol" : u ? "ul" : "p", x = m ? m[2] : u ? u[1] : l;
    const last = out[out.length - 1];
    if (k === "p" && last && last.k !== "p" && /^\p{Ll}/u.test(x)) { last.items[last.items.length - 1] += ` ${x}`; continue; }
    if (k !== "p" && last && last.k === k) { last.items.push(x); if (m) last.n.push(+m[1]); } else out.push(m ? { k, items: [x], n: [+m[1]] } : { k, items: [x] });
  }
  return out;
};
// Draws t; words past the first `old` fade in one after another
const aiwDraw = (el, t, old = 0) => {
  let c = 0;
  const words = (s, into) => {
    for (const part of s.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { into.append(" "); continue; }
      if (c++ < old) { into.append(part); continue; }
      const w = mk("span", "ct-aiw-new", part);
      w.style.animationDelay = `${Math.min(c - old - 1, 120) * 22}ms`;
      into.append(w);
    }
  };
  const nodes = aiwBlocks(t).map((b) => {
    if (b.k === "p") { const p = mk("p", "ct-aiw-p"); words(b.items[0], p); return p; }
    const l = mk(b.k, `ct-aiw-${b.k}`);
    b.items.forEach((it, i) => { const li = mk("li", ""); if (b.n) li.value = b.n[i]; words(it, li); l.append(li); });
    return l;
  });
  el.replaceChildren(...nodes);
  return c;
};
// Task 309: a follow-up's checked table (/aiw tb = {c: column names, r: [[row name, [cell or null]]]}), in the compare
// rows' look (SPEC.md The AI answer): 2 things = "a | fact | b" like the compare card, 3-4 = the fact first, then one
// column each. Columns share the width (never wider than the box: no sideways scroll on a phone), words wrap; a cell the
// check didn't back says "not found"
const aiwTable = (tb) => {
  const c = (tb && tb.c) || [], two = c.length === 2, g = mk("div", `ct-aiw-tb ct-cmp${two ? " ct-aiw-tb2" : ""}`);
  g.setAttribute("role", "table");
  g.style.setProperty("--ct-tb-n", String(c.length));
  const row = (k, vs, head) => {
    const r = mk("div", `ct-cmp-r${head ? " ct-aiw-tbh" : ""}`); r.setAttribute("role", "row");
    const cell = (x, cls) => { const d = mk("div", `${cls}${x == null ? " ct-aiw-nf" : ""}`, x == null ? "not found" : String(x)); d.setAttribute("role", head ? "columnheader" : cls === "ct-cmp-k" ? "rowheader" : "cell"); return d; };
    if (two) r.append(cell(vs[0], "ct-cmp-a"), cell(k, "ct-cmp-k"), cell(vs[1], "ct-cmp-b"));
    else r.append(cell(k, "ct-cmp-k"), ...vs.map((v) => cell(v, "ct-cmp-b")));
    return r;
  };
  g.append(row("", c, true), ...((tb && tb.r) || []).map(([k, vs]) => row(k, vs, false)));
  return g;
};
const aiwWords = (t) => (String(t || "").match(/\S+/g) || []).length;
const aiwFit = (w) => {
  const tx = w.querySelector(".ct-aiw-text"), more = w.querySelector(".ct-aiw-more");
  if (!tx || !more) return;
  const max = Number(w.dataset.lines || 5) * AIW_LH, open = w.classList.contains("ct-aiw-open");
  const over = tx.scrollHeight > max + 2, clip = over && !open;
  if (more.hidden !== (!over && !open)) more.hidden = !over && !open;
  tx.classList.toggle("ct-aiw-clip", clip); // the last line fades out under Show more
  if (!clip) return;
  // Task 164 (⚑ 1797749022893): paragraph and list spacing puts lines off the 26 px grid, so a fixed fade left part of a
  // line under Show more: the fade ends at the top of the first line that reaches its row (no text under the control)
  let cut = max - 24;
  try {
    const top = tx.getBoundingClientRect().top, rg = document.createRange();
    for (const n of tx.querySelectorAll(".ct-aiw-p, li")) { rg.selectNodeContents(n); for (const r of rg.getClientRects()) if (r.height && r.bottom - top > max - 24 && r.top - top < cut) cut = r.top - top; }
  } catch {}
  const v = `${Math.max(0, Math.round(cut))}px`;
  if (tx.style.getPropertyValue("--ct-aiw-cut") !== v) tx.style.setProperty("--ct-aiw-cut", v);
};
// task 220: the AI box says it is AI at once: "✦ AI answer" (15 px, 600, link blue, the ✦ 20 px), never a small ✦
// before the first word
const aiwHead = () => { const h = mk("div", "ct-aiw-h"); h.append(mk("span", "ct-aiw-star", "✦"), "AI answer"); return h; };
const askForm = (label) => {
  const ask = mk("form", "ct-aiw-ask");
  const inp = mk("input", "ct-aiw-in");
  inp.type = "text"; inp.placeholder = "Ask a follow-up"; inp.setAttribute("aria-label", label); inp.autocomplete = "off"; inp.maxLength = 300; inp.enterKeyHint = "send";
  const go = mk("button", "ct-aiw-go", "↑");
  go.type = "submit"; go.setAttribute("aria-label", "Ask");
  ask.append(inp, go);
  return ask;
};
const aiwBox = (lines) => {
  const w = mk("div", "ct-aiw");
  w.dataset.lines = String(lines);
  w.style.setProperty("--ct-aiw-lines", String(lines));
  const tx = mk("div", "ct-aiw-text");
  tx.setAttribute("aria-live", "polite");
  tx.append(...waitLines(lines));
  const more = mk("button", "ct-aiw-more", "Show more");
  more.append(mk("span", "ct-chev", "⌄"));
  more.type = "button"; more.hidden = true;
  const fu = mk("div", "ct-aiw-fu");
  const ask = askForm("Ask a follow-up");
  // Show more lies over the faded last line (it takes no room: text arriving never moves the results), then sits under
  // the text once opened
  const body = mk("div", "ct-aiw-body");
  body.append(tx, more);
  w.append(aiwHead(), body, fu, ask);
  // a new width (phone turned, page reflowed) or a late font changes what fits: Show more and the fade follow
  if (typeof ResizeObserver === "function") { let lw = 0; new ResizeObserver(() => { if (tx.clientWidth !== lw) { lw = tx.clientWidth; aiwFit(w); } }).observe(tx); }
  return w;
};
// Long poll of /aiw for body b, drawing into el; then(text) when done, fail() when there is no answer
const aiwAsk = (w, el, b, then, fail) => {
  const key = searchId(), t0 = Date.now();
  let n = 0, words = 0;
  const live = () => w.isConnected && searchId() === key;
  const step = () => bridge("aiw", {}, JSON.stringify({ ...b, n })).then((j) => {
    if (!live()) return;
    if (!j) return Date.now() - t0 < SLOT_MS ? setTimeout(step, 700) : fail();
    if (j.tb && j.d) { el.classList.remove("ct-aiw-wait"); el.replaceChildren(aiwTable(j.tb)); aiwFit(w); return then(j.t || ""); }
    if (typeof j.t === "string" && j.t.length > n) {
      if (!n) { el.classList.remove("ct-aiw-wait"); if (el.classList.contains("ct-aiw-text")) spdMark("box"); }
      const was = words; words = aiwDraw(el, j.t, was); n = j.t.length; aiwFit(w);
    }
    if (j.x && !n) return fail(j.g || 0);
    if (j.d) return then(j.t || "");
    if (!n && Date.now() - t0 > SLOT_MS) return fail();
    step();
  }, () => (live() && Date.now() - t0 < SLOT_MS ? setTimeout(step, 1000) : live() && fail()));
  step();
};
// task 257 (Alex 2026-12-26: "if the big one not available then just say on degoog it aint avialble"): while a game
// runs the model is off the GPU (/aiw g: 1). One plain line in the box's own place and size: no Load again, no retries,
// no smaller model; the next search after the game closes asks again
const AIW_GAME = "AI is off while a game is running. It comes back when you close it.";
// task 278: the 35B not running at all (/aiw g: 2): one plain line too, no smaller model in its place
const AIW_OFF = "The AI isn't available right now.";
// task 280: the model wrote an answer but the check dropped every sentence (/aiw g: 3): one plain line, no Load again (the
// same words would get the same dropped text)
const AIW_NB = "The results don't back an answer.";
const aiwOffT = (g) => (g === 3 ? AIW_NB : g === 2 ? AIW_OFF : AIW_GAME);
const aiwFail = (w, tx, retry) => {
  const why = AI_ON.model === false ? "Couldn't write an answer yet: the AI model is still loading." : "Couldn't write an answer yet.";
  const again = mk("button", "ct-aiw-again", "Load again");
  again.type = "button";
  again.onclick = retry;
  const p = mk("p", "ct-aiw-p ct-aiw-err", `${why} `);
  p.append(again);
  tx.replaceChildren(p);
  w.classList.add("ct-aiw-failed");
  spdMark("box");
};
// go = false: only reserve the box at its final size (the AI spot before the results are in); a later call starts it
const aiwOn = (box, go = true) => {
  const q = curQ(), k = q.trim().toLowerCase(), sz = CT.aiSize(q);
  let w = [...box.children].find((c) => c.classList.contains("ct-aiw")); // (not :scope: happy-dom misses it)
  box.classList.add("ct-aiw-on");
  if (w && w._k === k) { if (go && w._go) w._go(); return; } // already showing (or writing) this search's answer
  if (w) w.remove();
  w = aiwBox(sz.lines); w._k = k; w.dataset.size = sz.k;
  box.append(w);
  seen(w);
  const tx = w.querySelector(".ct-aiw-text");
  const done = (t) => {
    w.classList.add("ct-aiw-done");
    if (t) AWC.set(k, t);
    // the answer is whole: the slot closes to what it holds (never taller than its size without your tap)
    const max = Number(w.dataset.lines) * AIW_LH;
    // Task 164 (⚑ 1797732867138: PC taps meant for the follow-up field landed on the box): closing the rest moves the
    // field up, so it waits while the mouse is on the box or the field has focus, and closes once both are gone
    const close = () => {
      if (!w.isConnected || w.classList.contains("ct-aiw-fit")) return;
      const inp = w.querySelector(".ct-aiw-in");
      if ((matchMedia("(hover: hover)").matches && w.matches(":hover")) || (inp && document.activeElement === inp)) return;
      w.removeEventListener("mouseleave", close); w.removeEventListener("focusout", later);
      tx.style.minHeight = `${Math.min(max, Math.max(AIW_LH, tx.scrollHeight))}px`;
      w.classList.add("ct-aiw-fit");
      aiwFit(w);
    };
    const later = () => setTimeout(close, 0);
    w.addEventListener("mouseleave", close); w.addEventListener("focusout", later);
    close();
  };
  if (AWC.has(k)) { aiwDraw(tx, AWC.get(k), 1e9); spdMark("box"); done(AWC.get(k)); return; }
  let tries = 0;
  w._go = () => { w._go = null; run(); };
  const run = () => {
    w._go = null;
    w.classList.remove("ct-aiw-failed");
    tx.replaceChildren(...waitLines(sz.lines)); tx.classList.add("ct-aiw-wait");
    aiwAsk(w, tx, { q, r: topRes(6) }, done, (g) => {
      if (g) { tx.replaceChildren(mk("p", "ct-aiw-p ct-aiw-err ct-aiw-game", aiwOffT(g))); spdMark("box"); w._go = () => { w._go = null; run(); }; return; }
      aiwFail(w, tx, () => { tries = 0; run(); });
      // v404 (⚑ 1797711609111): switching to the AI again after a failure asks again (it used to show the old failure)
      w._go = () => { w._go = null; tries = 0; run(); };
      if (tries++ < 4) setTimeout(() => { if (w.isConnected && w.classList.contains("ct-aiw-failed") && searchId() === w._key && box.classList.contains("ct-aiw-on")) run(); }, 15000);
    });
  };
  w._key = searchId();
  if (go) w._go(); else tx.classList.add("ct-aiw-wait");
};
// Follow-up: your question and its answer under the main one (the box grows: your action), same results as context
const aiwFollow = (w, f) => {
  const box = w.closest(".ct-ans, .ct-ai"), q = curQ(), tx = w.querySelector(".ct-aiw-text"), fu = w.querySelector(".ct-aiw-fu");
  if (!box || !f || !fu) return;
  const h = [...fu.querySelectorAll(".ct-aiw-turn")].map((x) => [x._q, x._a]).filter((x) => x[1]);
  const turn = mk("div", "ct-aiw-turn");
  turn._q = f;
  const a = mk("div", "ct-aiw-a ct-aiw-wait");
  a.append(...waitLines(2));
  turn.append(mk("div", "ct-aiw-q", f), a);
  fu.append(turn);
  w.classList.add("ct-aiw-open"); aiwFit(w);
  aiwAsk(w, a, { q, r: topRes(6), f, h, base: AWC.get(w._k) || (tx ? tx.textContent : "") }, (t) => { turn._a = t; }, (g) => { a.replaceChildren(mk("p", "ct-aiw-p ct-aiw-err", g ? aiwOffT(g) : "Couldn't answer that yet. Ask again in a moment.")); });
};
// ===== Task 220: the facts box's "Ask a follow-up" (SPEC.md The card, The AI answer) =====
// Alex 2026-12-23 ("yes i love d"): every facts box (text card, picture card, glance card) ends in the same field as the
// AI box, 12 px under the facts. Nothing opens on a tap and no AI text is written until something is asked; a question
// puts itself and its answer (a blue ✦ before it) under the facts over a thin line, the field under that. The facts
// never move or swap. The answer comes from the card's facts plus the top results, checked like the AI answer (server
// aiwJob with c, /aiw; task 242).
const factsAsk = (g) => {
  const w = mk("div", "ct-fa");
  const log = mk("div", "ct-fa-log");
  log.setAttribute("aria-live", "polite");
  w.append(log, askForm(g && g.name ? `Ask a follow-up about ${g.name}` : "Ask a follow-up"));
  w._c = { name: (g && g.name) || "", what: (g && g.what) || "", facts: (g && Array.isArray(g.facts) ? g.facts : []).map((f) => ({ k: f.k, v: String(f.v) })), x: (g && g.x) || "" };
  w._h = [];
  return w;
};
// task 242: asked through /aiw like the AI box's own follow-ups, so every sentence is checked against the card's facts
// and the top results before it shows (askFor used to show unchecked text the model could write "from what you know")
const factsFollow = (w, f) => {
  const log = w.querySelector(".ct-fa-log");
  if (!log) return;
  const turn = mk("div", "ct-aiw-turn ct-fa-turn");
  const a = mk("div", "ct-aiw-a ct-fa-a ct-aiw-wait");
  a.append(...waitLines(2));
  turn.append(mk("div", "ct-aiw-q", f), a);
  log.append(turn);
  const fail = (g) => { a.classList.remove("ct-aiw-wait"); a.replaceChildren(mk("p", "ct-aiw-p ct-aiw-err", g ? aiwOffT(g) : "Couldn't answer that yet. Ask again in a moment.")); };
  aiwAsk(w, a, { q: curQ(), r: topRes(6), f, h: w._h.slice(-4), c: w._c }, (t) => { if (t.trim()) w._h.push([f, t.trim()]); else fail(); }, fail);
};
document.addEventListener("submit", (e) => {
  const f = e.target && e.target.closest && e.target.closest(".ct-aiw-ask");
  if (!f) return;
  e.preventDefault();
  const inp = f.querySelector(".ct-aiw-in"), v = inp ? inp.value.trim() : "";
  if (!v) return;
  inp.value = "";
  const fa = f.closest(".ct-fa");
  if (fa) factsFollow(fa, v); else aiwFollow(f.closest(".ct-aiw"), v);
});
onClick("*", (e, t) => { // every tap: the answer boxes' own controls, else ends a long-press / swipe
  const mo = t.closest(".ct-aiw-more");
  if (mo) { const w = mo.closest(".ct-aiw"); if (w) { w.classList.toggle("ct-aiw-open"); { const op = w.classList.contains("ct-aiw-open"); mo.replaceChildren(op ? "Show less" : "Show more", mk("span", op ? "ct-chev ct-chev-up" : "ct-chev", "⌄")); } aiwFit(w); } return; }
  // ⚑ 1798087867029: a finger that lands within 16 px of ANY follow-up field (on the box's own padding, the answer, the
  // facts) is meant for it: it focuses, in the AI box, the facts box and both card shells, phone and PC
  if (t && !t.closest(".ct-aiw-in, button, a, input, .ct-aiw-more") && typeof e.clientX === "number") {
    for (const f of document.querySelectorAll(".ct-aiw-in")) {
      const r = f.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (e.clientX >= r.left - 16 && e.clientX <= r.right + 16 && e.clientY >= r.top - 16 && e.clientY <= r.bottom + 16) { f.focus(); return; }
    }
  }
  const aw = t && t.closest(".ct-aiw");
  if (aw) { // the answer box's own taps (follow-up field, Load again) do nothing else
    // task 164: a tap on the field's rim (its padding, around the ↑) or just above or below it focuses the field
    const f = aw.querySelector(".ct-aiw-in"), ask = f && f.closest(".ct-aiw-ask");
    if (f && !t.closest(".ct-aiw-in, button, a, input") && (t.closest(".ct-aiw-ask") || (t === aw && e.clientY >= ask.getBoundingClientRect().top - 12))) f.focus();
    return;
  }
  const fa = t && t.closest(".ct-fa");
  if (fa) { // the facts box's field and what was asked: no fact lights up, nothing opens (task 220)
    const f = fa.querySelector(".ct-aiw-in");
    if (f && t.closest(".ct-aiw-ask") && !t.closest("input, button")) f.focus();
    return;
  }
  const cp = t && t.closest(".ct-tb-copy");
  if (cp) { e.preventDefault(); try { navigator.clipboard.writeText(cp.dataset.cmd || ""); } catch {} cp.textContent = "Copied"; setTimeout(() => { cp.textContent = "Copy"; }, 1500); return; }
  if (t && t.closest("a")) return;
  if (lpDone || swDone) { lpDone = swDone = false; return; }
  const fv = t && t.closest('#at-a-glance > .ct-ans:not(.ct-aiw-on) .ct-tb-f, #at-a-glance > .ct-ans:not(.ct-aiw-on) .ct-fc-f');
  if (fv && fv.dataset.u && litUp(litUrls(fv.dataset.u))) return;
  if (fv && litUp(litFind((fv.querySelector("b, dd") || {}).textContent))) return;
  // v188: a tap anywhere on the card's text opens what didn't fit, in place (AI answer, facts, steps...); again closes
  const tx = t && t.closest(".ct-ans:not(.ct-snip-load) .ct-snip");
  if (tx && tx.closest(".ct-snip-more, .ct-snip-open")) { const box = tx.closest(".ct-ans"); box.classList.toggle("ct-snip-open"); snipFit(tx); }
});
// ----- page/09n-place.js: where the card goes (ansPass), the slot deadline, tap to copy -----
const fitRO = typeof ResizeObserver === "function" ? new ResizeObserver((es) => es.forEach((e) => { e.target.querySelectorAll(".ct-fit").forEach(fitLine); e.target.querySelectorAll(".ct-snip").forEach(snipFit); })) : null;
// Where a card goes on the one scale (answer card, info panel): before the first shown result worth less, or null =
// on top (also without the AI, or before the results are on the page)
// A result's whole group: the result plus what hangs under it (its "N more from…" fold rows and the folded or hidden
// results behind them). Boxes placed "after a result" go after the group, never inside it.
const endOf = (el) => {
  let n = el;
  for (let x = n.nextElementSibling; x && (x.classList.contains("ct-fold") || x.classList.contains("ct-grouped") || x.classList.contains("result-item") && (x.hidden || x.style.display === "none")); x = x.nextElementSibling) n = x;
  return n;
};
const ansPass = () => {
  const g = document.getElementById("at-a-glance");
  if (!g) return;
  const key = searchId(), page = pageOf(key);
  if (ansFor !== key) {
    ansFor = key;
    let q = "";
    try { q = (keyURL(key).searchParams.get("q") || "").trim(); } catch {}
    ansVal = webTab && page <= 1 && SHOW.ans !== false ? CT.answer(q, Date.now(), { fx: FX }) : null;
    // a package named by its registry or install command: our card, not the plain link one ("express npm": only once
    // the registry has it, below)
    { const pq = webTab && page <= 1 && SHOW.ans !== false && CT.pkgQuery(q); if (pq && !pq.soft) ansVal = pkgVal(key, q) || ansVal; }
    { const fq = webTab && page <= 1 && SHOW.ans !== false && SHOW.flt && CT.fltQuery(q); if (fq && !fq.soft) ansVal = fltVal(key, q) || ansVal; }
    // task 240: a card that is not worth the box (CT.cardUseful) is never drawn: the AI answer has it, before paint
    if (ansVal && CT.cardUseful(ansVal, q, { off: liveOff })) ansVal = null;
    aiVal = webTab && page <= 1 && !ansVal && aiWanted(q);
    g.querySelectorAll(".ct-ans, .ct-ai").forEach((x) => x.remove());
    document.querySelectorAll("#results-list > .ct-ans").forEach((x) => x.remove());
  }
  // Network answers (endoflife.date...): only in the pass that draws the results, and only if already in hand;
  // later than that they're dropped for this page (the server keeps them for the next search)
  if (!ansVal && drawnFor !== key && document.querySelector("#results-list .result-item")) {
    let q = "";
    try { q = keyURL(key).searchParams.get("q") || ""; } catch {}
    const j = ready("eol", key), w = ready("wd", key), cm = ready("cmu", key), fd = ready("food", key);
    // task 332: food calories and nutrients, only when USDA had the exact food by the time the results draw (none = no box)
    const fa = fd && fd.f && webTab && page <= 1 && SHOW.ans !== false ? CT.foodAnswer(CT.foodQuery(q), fd) : null;
    // task 335: sun, moon, eclipses, public holidays, on this day: the same way (source down or nothing found = no box)
    const cd = !fa && webTab && page <= 1 && SHOW.ans !== false ? ready("cal", key) : null, ca = cd && cd.c ? CT.calAnswer(CT.calQuery(q), cd.c) : null;
    // task 336: a physical constant, the same way (NIST down = no box)
    const cs = !fa && !ca && webTab && page <= 1 && SHOW.ans !== false ? ready("cst", key) : null, csa = cs && cs.c ? CT.cstAnswer(CT.cstQuery(q), cs.c) : null;
    if (fa) ansVal = fa;
    else if (ca) ansVal = ca;
    else if (csa) ansVal = csa;
    else if (j && j.cycles) ansVal = CT.eolAnswer(CT.eolQuery(q), j.cycles);
    else if (w && w.d) ansVal = CT.wdAnswer(CT.wdQuery(q), w.d);
    else if (cm && cm.c) ansVal = CT.cmuAnswer(cmuQ(q), cm.c.course, cm.c.fces);
    else if (ready("dict", key)?.d) { const dq = CT.dictQuery(q); ansVal = CT.dictAnswer(ready("dict", key).d, dq ? dq.mode : "def"); }
    if (!ansVal && CT.pkgQuery(q)) { const a = pkgVal(key, q); if (a && a.ok) ansVal = a; }
    if (!ansVal && SHOW.flt && CT.fltQuery(q)) { const a = fltVal(key, q); if (a && (a.ok || !a.nf)) ansVal = a; }
    if (!ansVal && webTab && page <= 1 && SHOW.ans !== false && SHOW.kp !== false && recipeSearch(q)) ansVal = rcpFirst(key, q);
    if (!ansVal && !(j && j.cycles) && !(w && w.d) && !(cm && cm.c)) {
      // Round 5 weather (task 85): in hand -> the card; still coming -> its slot reserved now at its final size
      const wx = early.get("wx");
      if (wx && wx.key === key && wx.data === undefined) ansVal = { kind: "wx", wait: true, label: (() => { try { return JSON.parse(wx.sig).p; } catch { return ""; } })(), src: "Open-Meteo" };
      else if (wx && wx.key === key && wx.data && wx.data.w) ansVal = wxVal(wx.data.w);
      // Round 5 stock card (task 85): the same way (in hand -> the card; still coming -> its slot at its final size)
      const sk = early.get("stk");
      if (!ansVal && sk && sk.key === key && sk.data === undefined) ansVal = { kind: "stk", wait: true, label: (() => { try { return JSON.parse(sk.sig).p.replace(/^\$/, ""); } catch { return ""; } })(), src: "" };
      else if (!ansVal && sk && sk.key === key && sk.data && sk.data.s) ansVal = stkVal(sk.data.s, sk);
      // Task 69 iv: in hand -> the card; still coming and the results name a team (ctTeam) -> its spot, filled by spLate
      if (!ansVal) {
        const sp = ready("sports", key), e = early.get("sports"), tm = globalThis.__ctTEAMW?.get(q.trim().toLowerCase());
        if (sp && sp.g) { ansVal = CT.sportsAnswer(sp.g); if (ansVal && ansVal.live) livePoll(key, q); }
        else if (tm && e && e.key === key && e.data === undefined) ansVal = { kind: "sports", wait: true, label: tm };
      }
    }
    // Featured snippet (fact / how-to wording): a whole sentence from one of the first results now on the page,
    // drawn in this same pass. Not on page 2+, plain-list searches, or when an answer above came first.
    if (ansVal && CT.cardUseful(ansVal, q, { off: liveOff })) ansVal = null; // task 240: same gate for the cards with data
    // v187 ⚑ (the user: the quote "sucks", no quote fallback): no quoted sentence anywhere. Every Web search the
    // answers above don't cover gets the top box (one fixed size), opened on loading lines, then the at-a-glance facts
    // for the format that fits the search (gone v349); no facts -> the AI's answer; no AI -> this line.
    if (!ansVal && SHOW.ans !== false && webTab && !TYPE_WORDS.test(q) && !shaped(q) && page <= 1
      && !(aiVal && SHOW.kp !== false && prodEarly(key)) && !cmdShown(g))
      ansVal = { kind: "nosnip", label: "At a glance", value: "No quick answer in these results", detail: "" };
  }
  // An answer or snippet found in the results pass takes the AI spot (same pass, before paint: nothing moves)
  if (ansVal && aiVal) { aiVal = false; g.querySelectorAll(".ct-ai").forEach((x) => x.remove()); }
  aiPass(g, key);
  if (!ansVal || g.querySelector(".ct-ans") || document.querySelector("#results-list > .ct-ans")) return;
  const card = ansCard(ansVal);
  // Always the first thing under the tabs (v146 ⚑, the user: "snippet should be top result always, and if no
  // snippet then the AI summary"): it is the answer, so it never goes below a result by worth any more. It takes the
  // AI summary's spot (above), so the AI summary is on top only when there is no answer or snippet.
  g.style.display = ""; g.prepend(card);
  seen(card);
  card.querySelectorAll(".ct-fit").forEach(fitLine);
  card.querySelectorAll(".ct-snip").forEach(snipFit);
  if (fitRO) fitRO.observe(card);
  // v282 (task 42): no card = the AI answer at once, streamed (no glance facts first: model-filled cards were 1 in the
  // v278 sample, and waiting for them was most of the box's 3.7 s)
  // task 220: a facts box never turns into the AI answer (its follow-up field asks under the facts)
  if (ansVal.kind === "nosnip") { card._auto = true; aiOpen(card); }
};
// Task 49 (SPEC.md AI answer: a slot never loads forever): the box's loading lines end by a deadline, whatever
// the server does (its model calls can each wait up to 20-90 s). Past it: the same as no answer (the AI answer next,
// or no box at all; your tap says "unavailable"). A late answer still lands in the server's cache for the next load.
const SLOT_MS = globalThis.CT_SLOT_MS || 30000; // (a test sets CT_SLOT_MS)
const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), Math.max(0, ms)))]);
// Tap (or Enter) on an instant answer copies it; "Copied" shows in its label line for a moment (same line, no shift)
const ansCopy = (e) => {
  const box = e.target.closest && e.target.closest(".ct-ans[data-copy]");
  if (!box || e.target.closest("a, button, input, select, .ct-stk-chart")) return; // (a chip, the chart's crosshair or a converter's editors isn't a copy tap)
  if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
  e.preventDefault();
  const done = () => { box.classList.add("ct-copied"); clearTimeout(box._t); box._t = setTimeout(() => box.classList.remove("ct-copied"), 1500); };
  try { navigator.clipboard.writeText(box.dataset.copy).then(done, () => {}); } catch {}
};
document.addEventListener("click", ansCopy);
document.addEventListener("keydown", ansCopy);
// ----- page/09o-only.js: the 'Only site.com results' line -----

// "Only reddit.com results ›": a search naming a site to filter by, where that site has few of the first results.
// Drawn above the results in the pass that draws them (never later); runs the site: search only when tapped.
let onlyKey = "";
const onlyPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (!webTab || !list || onlyKey === key || drawnFor === key) return;
  const rows = [...list.querySelectorAll(".result-item")].filter((x) => x.style.display !== "none");
  if (!rows.length) return;
  onlyKey = key;
  document.querySelectorAll(".ct-only").forEach((x) => x.remove());
  const page = pageOf(key);
  const q = curQ();
  if (page > 1) return;
  const d = CT.onlyLine(q, rows.map((x) => siteOf(rowHost(x))));
  if (!d) return;
  const a = mk("a", "ct-only", `Only ${d} results`);
  a.append(mk("span", "ct-chev", " ›"));
  const u = new URL(location.href);
  u.searchParams.set("q", CT.onlyQuery(q, d));
  u.searchParams.delete("page");
  a.href = u.pathname + u.search;
  const kpEl = [...list.children].find((x) => x.classList.contains("ct-kp"));
  if (kpEl) kpEl.after(a); else list.prepend(a);
};

// ----- page/09p-chance.js: coin flip, dice and random number card (task 148) -----
// ===== Chance card (task 148; Alex 2026-12-19: build): head like the weather card (kind left, "2d6" / "1 to 50" right),
// one value row (the result in value size, the again button at its right), dice add one detail line. The card is the
// same size before and after "again": only the text inside changes. No AI, nothing else shown. =====
const chRnd = (n) => { // uniform 0..n-1 (rejection sampling: no modulo bias)
  const x = new Uint32Array(1), lim = 4294967296 - (4294967296 % n);
  do crypto.getRandomValues(x); while (x[0] >= lim);
  return x[0] % n;
};
const chRoll = (a) => {
  if (a.t === "coin") a.r = { v: chRnd(2) ? "Tails" : "Heads", d: "" };
  else if (a.t === "dice") { const f = Array.from({ length: a.n }, () => 1 + chRnd(a.sides)); a.r = { v: String(f.reduce((x, y) => x + y, 0)), d: a.n > 1 ? f.join(" + ") : `d${a.sides}` }; }
  else a.r = { v: String(a.lo + chRnd(a.hi - a.lo + 1)), d: "" };
};
const chBody = (box, label, a) => {
  if (!a.r) chRoll(a);
  box._ch = a;
  label.classList.add("ct-wx-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  label.append(mk("span", "ct-wx-src", a.src));
  const row = mk("div", "ct-ch-row");
  const v = mk("span", "ct-ch-v", a.r.v); v.setAttribute("aria-live", "polite");
  const b = mk("button", "ct-ch-again", a.t === "coin" ? "Flip again" : a.t === "dice" ? "Roll again" : "Again"); b.type = "button";
  row.append(v, b);
  box.append(row);
  if (a.t === "dice") box.append(mk("div", "ct-ch-d", a.r.d));
};
onClick(".ct-ch-again", (e, b) => {
  const box = b.closest(".ct-ans[data-kind=chance]");
  if (!box || !box._ch) return;
  e.preventDefault(); e.stopPropagation();
  chRoll(box._ch);
  box.querySelector(".ct-ch-v").textContent = box._ch.r.v;
  const d = box.querySelector(".ct-ch-d"); if (d) d.textContent = box._ch.r.d;
}, true);
// ===== task 175: the picture card (SPEC.md The picture card) =====
// Task 221: drawn for film, show and album only; every other wiki kind is factCard (below), its facts always showing.
// The familiar Google/Apple card in the top box: picture on the left (104 px wide, its frame reserved before paint, so
// the text never waits for it and nothing moves when it lands), name, one or two quiet lines, a film's scores, two pill
// buttons (first filled), a film/show's 4 cast photos. Tapping it slides a sheet up over the dimmed page with the other
// facts. No picture = the same card without the left part. Drawn only in the pass that draws the results (infoTop:
// never late, never for a tap) for a kind whose pictures passed the PC's probe (CT.picOn, card data `pk`); every
// picture is the PC's signed thumbnail-route URL from the server (never an outside host from the phone).
const picRes = () => [...document.querySelectorAll("#results-list .result-item")].filter((el) => el.style.display !== "none").slice(0, 20).map((el) => { const t = el.querySelector("a.result-title"); return { url: (t && t.href) || "", title: (t && t.textContent) || "" }; });
const picSrcOk = (u) => typeof u === "string" && /^\/api\/proxy\/image\?/.test(u);
const picImg = (u, cls) => {
  const im = mk("img", cls); im.alt = ""; im.decoding = "async"; im.loading = "eager";
  im.onerror = () => { im.style.visibility = "hidden"; };
  im.src = u;
  return im;
};
const picSheetClose = () => document.querySelectorAll(".ct-pc-dim, .ct-pc-sheet").forEach((x) => x.remove());
const picSheet = (g, rest) => {
  picSheetClose();
  const dim = mk("div", "ct-pc-dim"), sh = mk("div", "ct-pc-sheet");
  sh.setAttribute("role", "dialog"); sh.setAttribute("aria-modal", "true"); sh.setAttribute("aria-label", g.name);
  const x = mk("button", "ct-pc-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Close");
  sh.append(mk("div", "ct-pc-grab"), x, mk("div", "ct-pc-sname", g.name));
  if (g.what) sh.append(mk("div", "ct-pc-line", g.what));
  if (rest.length) { const dl = mk("dl", "ct-pc-facts"); for (const f of rest) { const r = mk("div", "ct-pc-f"); r.append(mk("dt", "", f.k), mk("dd", "", String(f.v))); dl.append(r); } sh.append(dl); }
  if (g.src && /^https?:\/\//.test(g.src.u)) { const s = mk("a", "ct-pc-src", `${g.src.t} ↗`); s.href = g.src.u; s.rel = "noopener"; sh.append(s); }
  const close = () => { dim.classList.remove("ct-pc-up"); sh.classList.remove("ct-pc-up"); setTimeout(picSheetClose, 220); };
  dim.addEventListener("click", close); x.addEventListener("click", close);
  sh.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  document.body.append(dim, sh);
  requestAnimationFrame(() => { dim.classList.add("ct-pc-up"); sh.classList.add("ct-pc-up"); x.focus({ preventScroll: true }); });
  return sh;
};
const picCard = (g, a, res = picRes()) => {
  const box = mk("div", `ct-ans ct-pc ct-pc-${CT.picShape(g.kind)}`);
  box.dataset.kind = "info"; box.dataset.from = a.from || ""; box.dataset.pic = g.kind;
  const main = mk("div", "ct-pc-main");
  if (picSrcOk(g.pic)) { const f = mk("div", "ct-pc-pic"); f.append(picImg(g.pic, "")); main.append(f); }
  const body = mk("div", "ct-pc-body");
  const name = mk(g.link ? "a" : "div", "ct-pc-name", g.name);
  if (g.link) { name.href = g.link; name.rel = "noopener"; }
  body.append(name);
  const { lines, open, rest } = CT.picLines(g);
  lines.forEach((t, i) => body.append(mk("div", i === 1 && open ? "ct-pc-line ct-pc-open" : "ct-pc-line", t)));
  if (g.kind === "film" || g.kind === "show") {
    const sc = CT.picScores(((g.facts || []).find((f) => f.k === "Ratings") || {}).v);
    if (sc.length) { const row = mk("div", "ct-pc-scores"); for (const s of sc) { const c = mk("div", "ct-pc-sc"); c.append(mk("b", "", s.n), mk("span", "", s.t)); row.append(c); } body.append(row); }
  }
  const bs = CT.picButtons(g, res);
  if (bs.length) { const row = mk("div", "ct-pc-btns"); bs.forEach((b, i) => { const l = mk("a", i ? "ct-pc-btn" : "ct-pc-btn ct-pc-fill"); l.append(glIcon(b.t), b.t); l.href = b.u; l.rel = "noopener"; if (b.s) l.title = `${b.t} on ${b.s}`; row.append(l); }); body.append(row); }
  main.append(body);
  box.append(main);
  const cast = (g.cast || []).filter((c) => c && c.n).slice(0, 4);
  if ((g.kind === "film" || g.kind === "show") && cast.length) {
    const row = mk("div", "ct-pc-cast");
    for (const c of cast) { const m = mk("div", "ct-pc-cm"), f = mk("div", "ct-pc-face"); if (picSrcOk(c.p)) f.append(picImg(c.p, "")); m.append(f, mk("div", "ct-pc-cn", c.n)); if (c.r) m.append(mk("div", "ct-pc-cr", c.r)); row.append(m); }
    box.append(row);
  }
  box.append(factsAsk(g)); // task 220: "Ask a follow-up" under the facts (it never opens the sheet)
  box.tabIndex = 0; box.setAttribute("role", "button"); box.setAttribute("aria-label", `${g.name}: more about it`);
  const go = (e) => { if (e.target.closest("a, button, .ct-fa")) return; picSheet(g, rest); };
  box.addEventListener("click", go);
  box.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === box) { e.preventDefault(); picSheet(g, rest); } });
  box._ans = a;
  return box;
};
// ===== task 221 (SPEC.md The card, Alex 2026-12-24 "go"): one look for every facts box, its facts always showing =====
// Every wiki kind but film/show/album (CT.factKind): the picture card's top (the picture only when the kind passed the
// probe and the card has one; otherwise the same markup without it), then up to 4 facts in one aligned list whose label
// column is as wide as its widest label. Nothing opens on a tap of the box: no sheet, no second quiet line.
// A fact keeps the text card's taps (its result lights up, long-press = copy: page/09l, page/09m).
const factCard = (g, a, res = picRes()) => {
  const box = mk("div", "ct-ans ct-pc ct-fc ct-pc-sq");
  box.dataset.kind = "info"; box.dataset.from = a.from || ""; box.dataset.fc = CT.factKind(g);
  const main = mk("div", "ct-pc-main");
  if (CT.picOn(g.kind, g.pk) && picSrcOk(g.pic)) { const f = mk("div", "ct-pc-pic"); f.append(picImg(g.pic, "")); main.append(f); }
  const body = mk("div", "ct-pc-body");
  const name = mk(g.link ? "a" : "div", "ct-pc-name", g.name);
  if (g.link) { name.href = g.link; name.rel = "noopener"; }
  body.append(name);
  if (g.what) body.append(mk("div", "ct-pc-line", g.what));
  // the kind's buttons: Directions + Call (place, business), Spotify + Apple Music (song), a kind's one fixed action
  // (Lyrics); never a generic "Read more" / "Official site" (SPEC.md: no action where no next step dominates)
  const bs = CT.picButtons(g.act && !g.act.fix ? { ...g, act: null } : g, res);
  if (bs.length) { const row = mk("div", "ct-pc-btns"); bs.forEach((b, i) => { const l = mk("a", i ? "ct-pc-btn" : "ct-pc-btn ct-pc-fill"); l.append(glIcon(b.t), b.t); l.href = b.u; l.rel = "noopener"; if (b.s) l.title = `${b.t} on ${b.s}`; row.append(l); }); body.append(row); }
  main.append(body);
  box.append(main);
  const rows = CT.factRows(g);
  if (rows.length) {
    const dl = mk("dl", "ct-fc-facts");
    for (const f of rows) { const k = String(f.k).trim(), v = glVal(f.v), r = mk("div", "ct-fc-f"); r.append(mk("dt", "", `${k.charAt(0).toUpperCase()}${k.slice(1)}`), mk("dd", "", v)); r.title = `${k}: ${v}`; if (Array.isArray(f.u) && f.u.length) r.dataset.u = f.u.join(" "); dl.append(r); }
    box.append(dl);
  }
  box.append(factsAsk(g));
  box._ans = a;
  return box;
};
// ----- page/09r-timers.js: timer, stopwatch, countdown and metronome card (task 333) -----
// ===== Alex 2026-12-29: build, in the existing answer card look: the chance card's frame (head like the weather card,
// one value row with its pill buttons at the right, one line under it). Everything runs on this page: no server, no
// AI. The timer beeps at the end (Web Audio, started by the Start tap so the browser allows the sound), the metronome
// clicks on each beat (beat 1 higher). The card never changes size: only the text inside changes. A card that left the
// page stops its clock and its sound. =====
let tmAudio = null;
const tmCtx = () => { // one AudioContext, made on a tap; none in a browser without Web Audio
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { tmAudio = tmAudio || new AC(); if (tmAudio.state === "suspended") tmAudio.resume(); } catch { tmAudio = null; }
  return tmAudio;
};
const tmBeep = (ac, at, hz, len, vol = 0.3) => {
  try {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = hz; o.connect(g); g.connect(ac.destination);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.start(at); o.stop(at + len + 0.02);
  } catch {}
};
const tmHm = (ms) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const tmWatch = (ms) => { const t = Math.floor(ms / 100), d = t % 10, s = Math.floor(t / 10); return `${CT.tmClock(s)}.${d}`; };
const tmBtn = (cls, text, label) => { const b = mk("button", `ct-ch-again ${cls}`, text); b.type = "button"; if (label) b.setAttribute("aria-label", label); return b; };
// A tick writes only what changed, into the text node itself (a characterData change: the page's DOM-change passes,
// which watch added/removed nodes, don't run again for every tick)
const tmSet = (el, t) => { if (!el) return; const n = el.firstChild; if (n && n.nodeType === 3 && !n.nextSibling) { if (n.data !== t) n.data = t; } else if (el.textContent !== t) el.textContent = t; };
// What the card shows now (value, line under it, button text) from its state
const tmDraw = (box) => {
  const a = box._tm, now = Date.now(), v = box.querySelector(".ct-ch-v"), d = box.querySelector(".ct-ch-d"), go = box.querySelector(".ct-tm-go");
  if (a.t === "timer") {
    const left = a.run ? a.end - now : a.left;
    tmSet(v, CT.tmClock(Math.max(0, left) / 1000));
    tmSet(d, a.done ? "Time's up" : a.run ? `Ends at ${tmHm(a.end)}` : a.left < a.sec * 1000 ? "Paused" : CT.tmSay(a.sec));
    tmSet(go, a.run ? "Pause" : a.done || a.left === a.sec * 1000 ? "Start" : "Resume");
  } else if (a.t === "watch") {
    tmSet(v, tmWatch(a.run ? a.acc + now - a.t0 : a.acc));
    tmSet(go, a.run ? "Stop" : a.acc ? "Resume" : "Start");
  } else if (a.t === "count") {
    const left = a.at - now;
    tmSet(v, left > 0 ? CT.cdLeft(left) : "0:00:00");
    if (left <= 0) tmSet(d, `${a.detail.split(" · ")[0]} · it's here`);
  } else if (a.t === "metro") {
    tmSet(v, `${a.bpm} BPM`);
    tmSet(d, [0, 1, 2, 3].map((i) => (a.run && i === a.beat ? "●" : "○")).join(" "));
    tmSet(go, a.run ? "Stop" : "Start");
  }
};
// One clock per card while something runs; it ends itself once the card left the page
const tmTick = (box) => {
  if (box._tmI) return;
  box._tmI = setInterval(() => {
    const a = box._tm;
    if (!box.isConnected) { clearInterval(box._tmI); box._tmI = 0; a.run = false; return; }
    if (a.t === "timer" && a.run && a.end <= Date.now()) {
      a.run = false; a.done = true; a.left = 0;
      const ac = tmAudio;
      if (ac) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) tmBeep(ac, ac.currentTime + i * 0.6 + j * 0.18, 880, 0.12);
    }
    if (a.t === "metro" && a.run && tmAudio) { // schedule the clicks ~0.1 s ahead (Web Audio time: steady at any tab load)
      const ac = tmAudio, gap = 60 / a.bpm;
      while (a.next < ac.currentTime + 0.1) { const b = a.n++ % 4; tmBeep(ac, a.next, b ? 1000 : 1500, 0.05, b ? 0.25 : 0.4); const at = a.next; setTimeout(() => { if (a.run) { a.beat = b; tmDraw(box); } }, Math.max(0, (at - ac.currentTime) * 1000)); a.next += gap; }
    }
    tmDraw(box);
    if (!a.run && a.t !== "count") { clearInterval(box._tmI); box._tmI = 0; }
  }, tmEvery(box));
};
const tmEvery = (box) => (box._tm.t === "metro" ? 25 : box._tm.t === "count" ? 250 : 50);
const tmBody = (box, label, a) => {
  const st = { ...a, run: false, done: false, left: (a.sec || 0) * 1000, acc: 0, beat: 0, n: 0 };
  box._tm = st;
  label.classList.add("ct-wx-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  label.append(mk("span", "ct-wx-src", a.src || ""));
  const row = mk("div", "ct-ch-row"), v = mk("span", "ct-ch-v", a.value);
  v.setAttribute("aria-live", a.t === "count" || a.t === "watch" ? "off" : "polite");
  v.setAttribute("role", "timer");
  row.append(v);
  if (a.t !== "count") {
    const bs = mk("span", "ct-tm-bs");
    if (a.t === "metro") bs.append(tmBtn("ct-tm-dn", "−", "Slower"), tmBtn("ct-tm-up", "+", "Faster"));
    bs.append(tmBtn("ct-tm-go", "Start"));
    if (a.t !== "metro") bs.append(tmBtn("ct-tm-re", "Reset"));
    row.append(bs);
  }
  box.append(row);
  if (a.t !== "watch") box.append(mk("div", "ct-ch-d", a.detail || "")); // the stopwatch has no line under it (like the coin)
  tmDraw(box);
  if (a.t === "count") tmTick(box);
};
const tmOf = (e, b) => { const box = b.closest(".ct-ans[data-kind=timer]"); if (!box || !box._tm) return null; e.preventDefault(); e.stopPropagation(); return box; };
onClick(".ct-tm-go", (e, b) => {
  const box = tmOf(e, b); if (!box) return;
  const a = box._tm, now = Date.now();
  if (a.t === "timer") {
    if (a.run) { a.run = false; a.left = Math.max(0, a.end - now); }
    else { tmCtx(); if (a.done) { a.done = false; a.left = a.sec * 1000; } a.run = true; a.end = now + a.left; tmTick(box); }
  } else if (a.t === "watch") {
    if (a.run) { a.run = false; a.acc += now - a.t0; } else { a.run = true; a.t0 = now; tmTick(box); }
  } else if (a.t === "metro") {
    if (a.run) { a.run = false; a.beat = 0; }
    else { const ac = tmCtx(); a.run = true; a.n = 0; a.beat = 0; a.next = ac ? ac.currentTime + 0.05 : 0; tmTick(box); }
  }
  tmDraw(box);
}, true);
onClick(".ct-tm-re", (e, b) => {
  const box = tmOf(e, b); if (!box) return;
  const a = box._tm;
  a.run = false; a.done = false; a.left = (a.sec || 0) * 1000; a.acc = 0;
  tmDraw(box);
}, true);
onClick(".ct-tm-up, .ct-tm-dn", (e, b) => {
  const box = tmOf(e, b); if (!box) return;
  const a = box._tm;
  a.bpm = Math.min(300, Math.max(20, a.bpm + (b.classList.contains("ct-tm-up") ? 1 : -1)));
  tmDraw(box);
}, true);
// ----- page/10-panels.js: quick view, inline stars, meaning line, knowledge panel, product panel -----
// ===== Quick view (spec 11): your tap opens it under the result (it grows: your action), tap again to close =====
const QV_SHOW = { ingredients: 8, steps: 3, questions: 3 };
const qvBox = (v) => {
  const box = mk("div", "ct-qv");
  if (!v) { box.append(mk("div", "ct-qv-none", "No quick view for this page")); return box; }
  // Headline rating: number then 5 amber stars filled to the exact value (design system), count after
  const fl = mk("div", "ct-qv-facts ct-fit ct-fit-drop");
  for (const [k, x] of v.facts) {
    if (k === "Access") continue;
    const m = k === "Rating" && /^(\d+(?:\.\d)?) ★(.*)$/.exec(x);
    if (m) { const it = mk("span", "ct-it ct-rating", `${m[1]} `); const st = mk("span", "ct-stars", "★★★★★"); st.style.setProperty("--r", m[1]); st.setAttribute("aria-label", `${m[1]} out of 5`); it.append(st); if (m[2].trim()) it.append(m[2]); fl.append(it); continue; }
    fl.append(mk("span", "ct-it", k === "Total time" || k === "Time" ? x : `${k} ${x}`));
  }
  if (fl.children.length) box.append(fl);
  for (const l of v.lists) {
    if (l.para) { box.append(mk("p", "ct-qv-p", l.items[0])); continue; }
    const n = QV_SHOW[l.label] || 3;
    const ul = mk(l.ordered ? "ol" : "ul", `ct-qv-list${l.qa ? " ct-qv-qa" : ""}`);
    l.items.forEach((t, i) => {
      const li = mk("li");
      if (l.qa) { const [q, ...a] = t.split("\n"); li.append(mk("div", "ct-qv-q", q), mk("div", "ct-qv-a", a.join(" "))); } else li.textContent = t;
      if (i >= n) li.hidden = true;
      ul.append(li);
    });
    box.append(ul);
    if (l.items.length > n) {
      const more = mk("button", "ct-qv-more", `${l.items.length - n} more ${l.label} ⌄`);
      more.type = "button";
      more.onclick = () => { ul.querySelectorAll("li[hidden]").forEach((x) => { x.hidden = false; }); more.remove(); };
      box.append(more);
    }
  }
  v.text.slice(0, 3).forEach((t) => box.append(mk("p", "ct-qv-p", t)));
  return box;
};
onClick(".ct-qv-b", async (e, b) => {
  e.preventDefault();
  e.stopPropagation();
  const el = b.closest(".result-item");
  const a = el && el.querySelector("a.result-title");
  const body = el && el.querySelector(".result-body");
  const u = (el ? resultUrl(el) : "");
  const menu = b.closest(".result-actions-menu");
  if (menu) menu.hidden = true;
  if (!u || !body) return;
  const open = [...body.children].find((x) => x.classList.contains("ct-qv"));
  if (open) { open.remove(); b.textContent = "Quick view"; return; }
  const box = mk("div", "ct-qv"); box.append(mk("div", "ct-qv-none", "Loading quick view…"));
  body.append(box);
  b.textContent = "Close quick view";
  const j = await bridge("qv", { u }).catch(() => null);
  if (!box.isConnected) return;
  const v = j && j.v && Array.isArray(j.v.facts) && Array.isArray(j.v.lists) && Array.isArray(j.v.text) ? j.v : null;
  const nb = qvBox(v);
  box.replaceWith(nb);
  nb.querySelectorAll(".ct-fit").forEach(fitLine);
  if (fitRO) fitRO.observe(nb);
  // The page says it's for subscribers (isAccessibleForFree: false): the Paywall word joins the source line
  const cite = el.querySelector(".result-cite");
  if (v && v.facts.some(([k, x]) => k === "Access" && x === "Paywall") && cite && !el.querySelector(".result-url-row .ct-paywall:not(.ct-pdf)")) cite.after(mk("span", "ct-paywall", "Paywall"));
}, true);

// Inline "4.8 ★ · 45 min" on the source line of first-screen results for recipe and review searches (spec 11).
// Drawn before paint from this browser's copy (ct-qvs, 12 h; this tab only unless Personalized results is on); results not in it are asked for after the results are
// drawn (server reads their pages, skipping sites that block it) and kept for the next visit: never inserted late.
const QVS_KEY = "ct-qvs";
const qvs = (() => { let m = {}; try { const c = JSON.parse(KEEP.getItem(QVS_KEY) || "{}"); if (c && typeof c === "object") m = c; } catch {} const now = Date.now(); for (const k of Object.keys(m)) if (!(now - m[k][1] < 432e5)) delete m[k]; return m; })();
const starsWanted = (q) => CT.shapeOf(q) === "recipe" || /\b(?:reviews?|rating|ratings|rated)\b/i.test(q);
let starsKey = "";
const starsPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (!webTab || !list || SHOW.stars === false || starsKey === key || drawnFor === key) return;
  const rows = [...list.querySelectorAll(".result-item")].filter((x) => x.style.display !== "none" && !x.classList.contains("ct-grouped")).slice(0, 6);
  if (!rows.length) return;
  starsKey = key;
  const page = pageOf(key);
  if (page > 1 || !starsWanted(curQ())) return;
  const ask = [];
  for (const el of rows) {
    const a = el.querySelector("a.result-title"), u = (resultUrl(el));
    const c = u && qvs[qHash(u)], cite = el.querySelector(".result-cite");
    if (c && cite) {
      const t = mk("span", "ct-paywall ct-stars-l");
      const m = /^(\d+(?:\.\d)?) ★(.*)$/.exec(c[0]);
      if (m) { t.append(`${m[1]} `); const st = mk("span", "ct-stars", "★★★★★"); st.style.setProperty("--r", m[1]); st.setAttribute("aria-label", `${m[1]} out of 5`); t.append(st, m[2]); } else t.textContent = c[0];
      (el.querySelector(".result-url-row .ct-pdf, .result-url-row .ct-paywall, .result-url-row .ct-date") || cite).after(t);
    }
    else if (u && !c) ask.push(u);
  }
  if (ask.length) setTimeout(() => bridge("qvs", {}, JSON.stringify({ u: ask })).then((j) => {
    if (!j || !j.s || typeof j.s !== "object") return;
    for (const [u, t] of Object.entries(j.s)) if (typeof t === "string" && t.length < 60) qvs[qHash(u)] = [t, Date.now()];
    const ks = Object.keys(qvs); if (ks.length > 500) ks.sort((a, b) => qvs[a][1] - qvs[b][1]).slice(0, ks.length - 500).forEach((k) => delete qvs[k]);
    try { KEEP.setItem(QVS_KEY, JSON.stringify(qvs)); } catch {}
  }).catch(() => {}), 0);
};

// Meanings row (spec 9, v105; v232 SPEC.md Meanings): when the search's words name several things, ONE row of
// pills right under the tabs, on every tab, phone and PC, never inside the box or anywhere else. No "All" pill: the
// first meaning (most of the top results) is the plain search and is marked by default; every other pill switches the
// WHOLE search to it ("mercury planet": engines, results, box, every tab). The row is kept for this browser tab
// (sessionStorage ct-mean: {base, chips}), so a switched search and every tab show the same row with that pill
// marked. A new row is drawn in the pass that draws the results only (its data comes with them: server ctResults waits
// for it), never later: it never moves what's on screen; a kept row is drawn at once (task 344.5). One meaning: no row.
// Task 163: this search as meant (server/07 meantSwap / readMeant): pills and cards are judged by it, not by a typed
// word nobody writes. "Search instead" = as typed.
const meantQ = (q = curQ()) => { try { const m = globalThis.__ctMEANT; return m && m.to && m.q === lower(q) && !new URL(location.href).searchParams.has("ct_keep") ? m.to : q; } catch { return q; } };
let meanKey = "";
const MEAN_KEY = "ct-mean";
const meanRow = (chips) => {
  const row = mk("nav", "ct-mean");
  row.setAttribute("aria-label", "Meanings");
  for (const c of chips) {
    const a = mk(c.cur ? "span" : "a", `ct-mean-a${c.cur ? " ct-mean-cur" : ""}`, c.text);
    if (c.cur) a.setAttribute("aria-current", "true"); else a.href = goTo(c.q);
    if (c.title) a.title = c.title;
    row.append(a);
  }
  return edgeRow(row);
};
const meanTop = (list, el) => { const m = list.firstElementChild; if (m && m.classList.contains("ct-mean")) m.after(el); else list.prepend(el); };
const meanKept = (q) => { try { const st = JSON.parse(sessionStorage.getItem(MEAN_KEY) || "null"); return (st && st.base && CT.meaningRow(st.chips, st.base, q)) || null; } catch { return null; } };
// This search's own row from its meanings (kp.alts + the /embed shares kp.ms); kept for the pills' searches and tabs
const meanOwn = (q, kp, rows) => {
  const ch = kp && kp.alts ? CT.meanOther(CT.meaningSwitch(q, kp.alts, rows.map((x) => x.textContent || ""), kp.ms), kp.oth) : null; // task 158: + the Other pill
  const row = ch && CT.meaningRow(ch, q, q);
  if (row) try { sessionStorage.setItem(MEAN_KEY, JSON.stringify({ base: q.trim(), chips: ch })); } catch {}
  return row;
};
// task 44: a tapped meaning pill searches its words, but the box keeps what you typed ("mercury", not "mercury planet")
const meanBox = () => {
  const box = document.getElementById("results-search-input");
  if (!box || box === document.activeElement) return;
  let st = null; try { st = JSON.parse(sessionStorage.getItem(MEAN_KEY) || "null"); } catch {}
  const typed = st && CT.meaningTyped(st.chips, st.base, curQ());
  if (typed && box.value !== typed) box.value = typed;
};
// ⚑ 1797708227452 ("the pill row should always be on top of everything"): the row goes above the answer box and
// the typo line too (#results-main's first box), not into the results list under them
const meanDraw = (row) => {
  document.querySelectorAll(".ct-mean").forEach((x) => x.remove());
  if (!row) return;
  const main = document.getElementById("results-main"), list = document.getElementById("results-list"), r = row.nodeType ? row : meanRow(row);
  if (main && list && main.contains(list)) main.prepend(r); else if (list) list.prepend(r);
};
// Task 344.5: while a search is loading, room for a row only when this device's last searches of the kind had one (the
// skeleton's own guess, page/07 predTop: a read of what is saved here, no request, no wait): the row's height, empty
let meanHoldKey = "";
const meanHold = (key, list) => {
  // no results and nothing loading (an error, "no results"): no room kept
  if (!list.querySelector(".skeleton-results, .skeleton-image-grid")) { if (document.querySelector(".ct-mean-hold")) meanDraw(null); return; }
  const q = curQ().toLowerCase();
  const likely = SKP && SKP.q === q && SKP.ty === curType() && SKP.pm === 1;
  if (meanHoldKey === key) return;
  meanHoldKey = key;
  if (!likely) { meanDraw(null); return; }
  const h = mk("nav", "ct-mean ct-mean-hold");
  h.setAttribute("aria-hidden", "true");
  h.style.visibility = "hidden";
  h.append(mk("span", "ct-mean-a", " "));
  meanDraw(h);
};
const meanPass = () => {
  if (SHOW.mean !== false) meanBox();
  const key = searchId(), list = document.getElementById("results-list");
  if (!list || SHOW.mean === false || meanKey === key || drawnFor === key) return;
  const rows = [...list.querySelectorAll(".result-item, .image-card, .video-card")].filter((x) => x.style.display !== "none");
  const q = meantQ();
  let row = meanKept(q);
  // Task 344.5 (Alex: "the pills shouldnt disappear while loading"): a search the kept row belongs to (a tapped pill, a
  // tab, a reload) shows it at once, before the first paint, the tapped pill marked; never another search's row
  if (!rows.length) {
    if (row) { meanKey = key; meanDraw(row); } else meanHold(key, list);
    return;
  }
  if (!row) {
    const d = ready("kp", key);
    if (d === undefined) return; // still waiting: the next pass before paint tries again
    row = meanOwn(q, d && d.kp, rows);
  }
  meanKey = key;
  meanDraw(row);
};
// A pill switches in place (page/01 goSearch, the one path for pills, tabs' neighbours, filters and Tools): marked in
// the same frame as the tap; the row itself stays where it is
onClick("a.ct-mean-a", (e, a) => {
  if (!goSearch(a.href, e)) return;
  for (const x of a.parentElement.querySelectorAll(".ct-mean-cur")) { x.classList.remove("ct-mean-cur"); x.removeAttribute("aria-current"); }
  a.classList.add("ct-mean-cur");
  a.setAttribute("aria-current", "true");
});

// ===== Glance card (v104; replaces the knowledge and product panels) =====
// One card, the same on phone and PC and on every tab it shows on: name, a muted what-it-is line, a few decision facts
// ranked against the search (CT.glanceFacts), one action button + the source on the right. At the top of the results
// (no side column). Data: Wikidata/Wikipedia (kp, asked at page load), the top pages' JSON-LD (product) and, for a
// repo/package/paper among the top results, GitHub/npm/PyPI/OpenAlex (product route's src). People: only those with
// an English Wikipedia article (public figures). Glance-level only: deeper reading is the source's job.
// No knowledge card for judgement or explanation questions (the AI spot answers those)
const KP_SKIP = /^(?:why|how (?:does|do|did|is|are|can|come)|explain|what(?:'s| is| are) the (?:difference|best|point)|difference between|should i|is it worth)\b|\b(?:vs\.?|versus|compared? to|comparison|best|pros and cons|worth it|better than|or)\b/i;
const kpWanted = (q, anyTab) => {
  if ((!webTab && !anyTab) || !CT.kpQuery(q) || shaped(q) || bangFor(q) || TYPE_WORDS.test(q) || CT.answer(q, Date.now(), { fx: FX }) || KP_SKIP.test(q)) return false;
  try { if (CT.namedSites(q, PSL()).size) return false; } catch {}
  return true;
};
// v194: a search worded any other way gets the card of what its results are about (kp.res): only searches that no
// other answer, site or plain-list mode owns
const kpAny = (q) => webTab && !!q && !shaped(q) && !bangFor(q) && !q.startsWith("!") && !CT.answer(q, Date.now(), { fx: FX }) && (() => { try { return !CT.namedSites(q, PSL()).size; } catch { return true; } })();
let kpKey = "";
// v253 (Round 2 rule 3): action buttons carry a stroke icon (inline SVG, no request): doc = Manual, play = Listen/Trailer,
// pin = Directions, download, else the link arrow
const GL_ICON = [[/manual|docs|guide/i, "M6 3h9l3 3v15H6zM9 11h6M9 15h6"], [/listen|trailer|watch|play/i, "M7 4l13 8-13 8z"], [/direction|map/i, "M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zM12 10h.01"], [/download/i, "M12 4v11M7 11l5 5 5-5M5 20h14"]];
// v254 (rule 3): fact labels carry meaning icons too: clock = Total time/Length/Hours, people = Serves, flame = Calories,
// pin/phone replace the Address/Phone label (the label stays as the icon's name)
const FL_ICON = { "Total time": "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", Length: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", Hours: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", Serves: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 6a3 3 0 0 1 0 5M18 15c2 .6 3 2.2 3 5", Calories: "M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z", Address: "M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11zM12 10h.01", Phone: "M5 4h4l2 5-2.5 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" };
const FL_ONLY = { Address: 1, Phone: 1 };
const glIcon = (t, d0) => {
  const d = d0 || (GL_ICON.find((x) => x[0].test(t)) || [0, "M7 17L17 7M9 7h8v8"])[1];
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "ct-gl-ic"); s.setAttribute("aria-hidden", "true");
  p.setAttribute("d", d); s.append(p);
  return s;
};
const glanceCard = (g, kind) => {
  g = CT.glanceClean(g);
  const box = mk("aside", `ct-kp ct-glance ct-gl-${kind}`);
  box.setAttribute("aria-label", `About ${g.name}`);
  const head = mk("div", "ct-kp-head");
  const name = mk(g.link ? "a" : "div", "ct-kp-name", g.name);
  if (g.link) { name.href = g.link; name.rel = "noopener"; }
  head.append(name);
  if (g.what) head.append(mk("div", "ct-kp-type", g.what));
  box.append(head);
  if (g.facts && g.facts.length) {
    // v238 (Round 2 rule 4): 2 columns on PC when every value is short (more facts in the same height); else the first
    // GLANCE_ROWS only (CSS hides the .ct-gl-x rows; phone always 1 column of GLANCE_ROWS)
    const facts = mk("dl", CT.glanceTwo(g.facts) ? "ct-gl-facts ct-gl-2c" : "ct-gl-facts");
    g.facts.forEach((f, i) => { const r = mk("div", CT.glanceExtra(i) ? "ct-gl-f ct-gl-x" : "ct-gl-f"); const dt = mk("dt", "", FL_ICON[f.k] && FL_ONLY[f.k] ? "" : f.k); if (FL_ICON[f.k]) { dt.prepend(glIcon(f.k, FL_ICON[f.k])); if (FL_ONLY[f.k]) { dt.title = f.k; dt.setAttribute("aria-label", f.k); } } r.append(dt, mk("dd", "", f.v)); facts.append(r); });
    box.append(facts);
  }
  const foot = mk("div", "ct-gl-foot");
  if (g.act && /^https?:\/\//.test(g.act.u)) { const b = mk("a", "ct-gl-act"); b.append(glIcon(g.act.t), g.act.t); b.href = g.act.u; b.rel = "noopener"; foot.append(b); }
  if (g.src && /^https?:\/\//.test(g.src.u)) { const s = mk("a", "ct-gl-src", `${g.src.t} ↗`); s.href = g.src.u; s.rel = "noopener"; foot.append(s); }
  if (foot.childElementCount) box.append(foot);
  box.append(factsAsk(g)); // task 220: the same "Ask a follow-up" as every facts box (no ✦ swap any more)
  return box;
};
const glanceOn = (list) => [...list.children].find((x) => x.classList.contains("ct-glance")) || document.querySelector('#at-a-glance > .ct-ans[data-kind="info"]');
// The top spot of Web (v140): the card when there is one, else the AI answer (page/09a: its spot is drawn from the
// first paint at its final size). The card goes in only in the pass that draws the results, never after (zero
// layout shift): its data comes with the results (server ctResults, inline.js early), so a reload or a tab switch
// decides the same way.
let kpLateKey = "";
// task 165: the last card turned down for not being good, per search (headless checks, the report box): {key, from, name, why}
const cardWhy = (key, from, g, why) => { globalThis.__ctCardWhy = { key, from, name: (g && g.name) || "", kind: (g && g.kind) || "", why }; };
const kpPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (kpKey !== key) { kpKey = key; document.querySelectorAll(".ct-glance").forEach((x) => x.remove()); }
  // v213 (NEXT task 19, speed): the results no longer wait for the card's data; when it lands after they're drawn it
  // still fills the top box, in place (same size: nothing moves), once per search; no list card, meaning row or hidden
  // result then (those would move what's already on screen)
  const late = drawnFor === key;
  if (!list || !webTab || SHOW.kp === false || glanceOn(list) || (late && kpLateKey === key)) return;
  const d = ready("kp", key), kp0 = d && d.kp;
  // task 228: a field question ("qellan bridge height") is the fact answer's while it holds an answer (or is on its way);
  // when it has none, the card of the thing keeps its good data (it used to be dropped)
  const wdE = early.get("wd"), wdOwns = !!((early.get("kp") || {}).wdOwn && wdE && wdE.key === key && (wdE.data === undefined || (wdE.data && wdE.data.d)));
  if (!kp0 || (early.get("kp") || {}).meanOnly || wdOwns || CT.vsQuery(curQ())) return; // "X vs Y": the compare card's spot (vsPass)
  kpLateKey = key; // data in hand: decided once (in the pass that draws, or the first after it)
  const rows = [...list.querySelectorAll(".result-item")];
  if (!rows.length) return;
  // Which meaning (v232, rule 1): the meanings row's first pill (the one most of the results are about), the same one
  // the row marks; a switched search ("mercury planet") is its own search with its own card
  const q = meantQ();
  const cards = { ...(kp0.cards || {}) };
  if (kp0.qid && kp0.title) cards[kp0.qid] = kp0;
  const chips = kp0.alts ? CT.meaningSwitch(q, kp0.alts, rows.map((r) => r.textContent || ""), kp0.ms) : null;
  const mrow = chips && CT.meaningRow(chips, q, q), best = mrow ? mrow[0] : null;
  const urls = rows.map((r) => r.querySelector("a.result-title")?.href || "");
  let kp = best ? cards[best.id] || null : kp0;
  let m = kp && kp.title && kp.name ? CT.kpMatch(kp.title, urls, kp.hosts, kp.desc) : { ok: false, wiki: [] };
  // v194: the name's own card isn't what the results hold (or the search isn't a bare name): the card of what the
  // results are about (server kp.res), when its article is among them, in the same top box and layout
  // v229: only a thing the search names (CT.namesIt), the same rule as every other card
  const r0 = kp0.res, mr = !m.ok && r0 && r0.title && r0.name && CT.namesIt(q, r0.name, "") ? CT.kpMatch(r0.title, urls, r0.hosts, r0.desc) : null;
  if (mr && mr.ok) { kp = r0; m = mr; }
  // v234 (Round 2 rule 10): a cut kind (animal, "other": no CARD_KINDS kind) has no card; its row data stays (meanPass)
  if (!kp || !kp.title || !kp.name || !CT.cardKind(kp.type)) return;
  // v234 (task 41(d), the perfume search that got a plant card): only when the search names the thing AND the page-1
  // results clearly agree on it and its kind (CT.kpAgree: most of the top 5), or the meaning holds most of the top
  // results by meaning vectors (sc > 1/2); a song's lyrics/chords search (v172) by that song's name. Else no card.
  const song = CT.kpSongAsk(q) && /\b(?:song|single)\b/i.test(kp.desc || "");
  const top5 = rows.slice(0, 5).map((r, i) => ({ url: urls[i], text: r.textContent || "" }));
  // A name with 2+ meanings: every meaning's name is in every result, so only the meaning vectors can say which one
  // the results agree on (fresh-eyes review v234: "dune", "mercury")
  const shared = !!(chips && chips.some((c) => typeof c.sc === "number"));
  const agree = song || (shared ? !!(best && kp === cards[best.id] && CT.meanLead(chips, best)) : CT.kpAgree(kp, top5, q));
  // names it: most of the search's words are the thing's name or description ("apple watch band" is not Apple Inc.)
  if (!CT.namesIt(q, `${kp.name} ${kp.desc || ""}`, "") || !agree) return;
  // v288 (task 24): a song card's Lyrics action targets a lyrics page among these results (CT.songAct)
  const res = rows.filter((r) => r.style.display !== "none").map((r) => { const t = r.querySelector("a.result-title"); return { url: (t && t.href) || "", title: (t && t.textContent) || "" }; });
  // task 165: right AND good (CT.cardGood: holds the field the search asks for and its kind's must-haves), else the AI
  // answer keeps the box (decided here, in the pass that draws: nothing swaps later)
  // task 175: the kinds whose pictures passed (pk); a Wikidata card with no picture takes the top page's one of the same thing
  const pj = globalThis.__ctPRW && globalThis.__ctPRW.get(curQ().trim().toLowerCase());
  const gl = { ...CT.priceFill(CT.picFill(CT.kpGlance(kp, q, res), pj && pj.ld), pj && pj.v), ...(kp0.pk ? { pk: kp0.pk } : {}) }, bad = CT.cardUseful(gl, q, { off: kp0.off, res, at: kp0.at }); // task 240: the one gate (about it, 3+ useful facts, units, fresh, results agree)
  if (bad) { cardWhy(key, "kp", gl, bad); return; }
  if (late) { if (infoTop(gl, "kp")) spdMark("kpLate"); return; }
  // task 287: the article's row keeps the place the engines gave it (the card no longer hides it: fold, never hide)
  // v172 ⚑ (one box on top, never a snippet and a card: "that snippet could be product info, song info, or ai
  // summary"): the card's data goes in the top box; the list card only when an answer holds the top
  const put = infoTop(gl, "kp");
  if (!put) list.prepend(glanceCard(gl, "kp"));
  // the meanings row goes above it in the same pass (meanPass runs after this one)
  // v160 ⚑: the snippet / AI spot above stays: the card goes under it, never in its place ("there should always be a
  // reserved space for snippet")
};

// Round 2 rule 5 (task 41): "X vs Y" -> the compare card in the top box, from the two things' own cards (server /kpvs):
// both of one card kind (CT.kpCompare), each one what the results are about (CT.kpAgree, the single card's rule); else
// nothing here and the AI answer keeps the spot. Decided once per search, from the data alone (not arrival order:
// kpPass leaves a vs search to this pass).
const VS_WHAT = { structure: "landmark", company: "company" };
let vsKey = "";
// v286 (rule 5, products with no Wikidata item: "dbr10 vs dbr12"): each side searched on its own (degoog's own search,
// background), its top pages read like the single product card (server /product), then CT.prodCompare on the two glances.
// A side with no product card of its own = no compare card (the AI answer keeps the spot).
const vsSide = (side) => fetch(`/api/search?q=${encodeURIComponent(side)}`, BG).then((r) => (r.ok ? r.json() : null)).then((sj) => {
  const us = (sj && Array.isArray(sj.results) ? sj.results : []).map((x) => x && x.url).filter((u) => /^https?:\/\//.test(u || "")).slice(0, 6);
  return us.length ? bridge("product", { q: side, u: us.join("|") }) : null;
}).then((j) => { const g = j && CT.prodShow(j.v) ? CT.prodGlance(j.v, "") : null; return g && CT.namesIt(side, g.name, "") ? g : null; }).catch(() => null);
const vsProd = (key, a, b) => Promise.all([vsSide(a), vsSide(b)]).then(([x, y]) => {
  if (searchId() !== key) return;
  const c = CT.prodCompare(x, y);
  if (c) infoTop({ name: `${c.cols[0]} vs ${c.cols[1]}`, what: "product", facts: [], gl: { format: "cmp", ...c }, label: "Compared" }, "kp");
});
const vsPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (!list || !webTab || SHOW.kp === false || vsKey === key) return;
  const d = ready("kpvs", key);
  if (d === undefined) return;
  const rows = [...list.querySelectorAll(".result-item")];
  if (!rows.length) return;
  vsKey = key;
  if (CT.SNIP_CUT.includes("compare") || (d && Array.isArray(d.off) && d.off.includes("compare"))) return; // task 240: off until its exam rows pass
  const c = d && d.a && d.b ? CT.kpCompare(d.a, d.b) : null;
  if (!c) { const vq = CT.vsQuery(curQ()); if (vq) vsProd(key, vq[0], vq[1]); return; }
  const top5 = rows.slice(0, 5).map((r) => ({ url: r.querySelector("a.result-title")?.href || "", text: r.textContent || "" }));
  if (![d.a, d.b].every((k) => CT.kpAgree(k, top5, ""))) return;
  infoTop({ name: `${c.cols[0]} vs ${c.cols[1]}`, what: VS_WHAT[c.kind] || c.kind, facts: [], gl: { format: "cmp", ...c }, label: "Compared" }, "kp");
};

// Product / repo / package / paper card: asked once the results are on the page (every first page: whether there is
// one is decided by the real signal, product data or an API answer for the top pages). It arrives after the results
// are drawn, so it goes in before paint only when it can (never pushing seen results): otherwise at the first result
// below the screen. One card per search: a knowledge card already shown wins.
const PD = { key: "", asked: false, d: null, done: false };
// v165 ⚑ (a made-up word got a GitHub repo card): a card shows only when the search names its subject (CT.namesIt)
const prodAbout = (d, q0, off) => {
  if (!d) return null;
  const q = meantQ(q0);
  // v229 (SPEC.md: a swimming-goggles paper topped "wearing sports goggles uncomfy" on the one word "goggles"; its
  // page was about the search, so the old "page is about it" fallback let it in): the search must name the card's thing
  if (!CT.namesIt(q, d.name, `${d.link || ""} ${d.what || ""}`)) return null;
  // task 165: about it AND good (CT.cardGood), else no card: the AI answer keeps the box
  const bad = CT.cardUseful(d, q, { off, at: d.at || Date.now() }); // task 240 (the pages' own data, read for this search)
  if (bad) { cardWhy(searchId(), "prod", d, bad); return null; }
  return d;
};
// v220 (task 21): no product/repo: a top page's JSON-LD kind card (recipe, film, book, app, shop: CT.ldGlance)
const prodCard = (j, q) => picPk(prodAbout(j && j.src && j.src.name ? CT.srcGlance(j.src, q) : CT.prodShow(j && j.v) ? CT.prodGlance(j.v, q) : j && j.ld ? CT.ldGlance(j.ld, q) : null, q, j && j.off), j);
const picPk = (d, j) => (d && j && j.pk ? { ...d, pk: j.pk } : d); // task 175
// v149: the card's data when it came with the results (server prodWith -> inline.js __ctPRW), else undefined
const prodEarly = (key) => {
  try {
    const u = keyURL(key), w = globalThis.__ctPRW;
    if (!w || pageOf(key) > 1) return undefined;
    const q = (u.searchParams.get("q") || "").trim(), j = w.get(q.toLowerCase());
    return j && !shaped(q) ? prodCard(j, q) || undefined : undefined;
  } catch { return undefined; }
};
const productPass = () => {
  const key = searchId(), list = document.getElementById("results-list");
  if (PD.key !== key) { Object.assign(PD, { key, asked: false, d: null, done: false }); document.querySelectorAll(".ct-gl-prod").forEach((x) => x.remove()); }
  if (!webTab || SHOW.kp === false || PD.done || !list) return;
  if (recipeSearch(curQ())) { PD.done = true; return; } // the "Top recipes" card replaces one recipe's facts (task 85)
  if (!PD.asked) {
    const pe = list.querySelector(".result-item") ? prodEarly(key) : undefined;
    if (pe) { PD.asked = true; PD.d = pe; }
    else {
      const nd = ready("needs", key);
      if (nd === undefined || !list.querySelector(".result-item")) return;
      PD.asked = true;
      const pg = pageOf(key);
      if (pg > 1 || shaped()) { PD.done = true; return; }
      const rs = topRes(6), q = curQ();
      bridge("product", { q, u: rs.map((r) => r.u).join("|") }).then((j) => {
        if (PD.key !== key) return;
        PD.d = prodCard(j, q);
        if (!PD.d) PD.done = true; else safe("prod", productPass);
      }, () => { PD.done = true; });
      return;
    }
  }
  if (!PD.d) return;
  if (glanceOn(list)) { PD.done = true; return; }
  // v172 ⚑: product / repo / package facts are the top box (in place, same size: fine even after paint)
  const put = infoTop(PD.d, "prod");
  if (put) { PD.done = true; return; }
  const card = glanceCard(PD.d, "prod");
  if (drawnFor !== key) {
    // In the pass that draws the results it goes on top of the results (v149), under the snippet / AI spot (v160)
    PD.done = true; meanTop(list, card);
    return;
  }
  const v = [...list.querySelectorAll(".result-item")].filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped"));
  if (v[0] && v[0].getBoundingClientRect().top >= innerHeight) { PD.done = true; meanTop(list, card); return; }
  const below = v.find((el) => el.getBoundingClientRect().top >= innerHeight);
  if (!below) return; // wait for endless scroll to put a result below the screen
  PD.done = true;
  below.before(card);
};
addEventListener("scroll", () => { if (PD.d && !PD.done) safe("prod", productPass); }, { passive: true });


// Sideways rows on a mouse (v139): the meanings row and every other row that scrolls sideways (overflow-x auto, no
// vertical scroll) scrolls with a plain wheel and with a click-drag, like a trackpad swipe does on the Mac. Found by
// computed style, not by class, so any such row works. The wheel only takes over while the row can still move that
// way (at either end the page scrolls as usual); a drag of more than a few pixels never counts as a tap on a chip.
const sideRow = (t) => {
  for (let e = t instanceof Element ? t : null; e && e !== document.body; e = e.parentElement) {
    if (e.scrollWidth <= e.clientWidth + 1) continue;
    // v187 ⚑ ("can't scroll it on PC", reproduced in headless: wheel and drag moved it 0 px): overflow-x auto makes the
    // computed overflow-y auto too (CSS), so the old overflowY test rejected every row. "No vertical scroll" = its
    // content doesn't overflow it vertically.
    if (e.scrollHeight > e.clientHeight + 1) continue;
    if (/auto|scroll/.test(getComputedStyle(e).overflowX)) return e;
  }
  return null;
};
addEventListener("wheel", (ev) => {
  if (ev.ctrlKey || ev.shiftKey || Math.abs(ev.deltaX) >= Math.abs(ev.deltaY)) return; // trackpad sideways / zoom: the browser's own
  const row = sideRow(ev.target);
  if (!row) return;
  const d = ev.deltaY * (ev.deltaMode === 1 ? 40 : ev.deltaMode === 2 ? row.clientWidth : 1);
  const max = row.scrollWidth - row.clientWidth;
  if ((d > 0 && row.scrollLeft >= max - 1) || (d < 0 && row.scrollLeft <= 0)) return;
  ev.preventDefault();
  row.scrollLeft = Math.max(0, Math.min(max, row.scrollLeft + d));
}, { passive: false });
let sideDrag = null;
addEventListener("pointerdown", (ev) => {
  if (ev.pointerType !== "mouse" || ev.button) return;
  const row = sideRow(ev.target);
  sideDrag = row ? { row, x: ev.clientX, left: row.scrollLeft, moved: false } : null;
});
addEventListener("pointermove", (ev) => {
  const g = sideDrag;
  if (!g || !(ev.buttons & 1)) return;
  const dx = ev.clientX - g.x;
  if (!g.moved && Math.abs(dx) < 6) return;
  g.moved = true; g.row.scrollLeft = g.left - dx; ev.preventDefault();
});
addEventListener("click", (ev) => { if (sideDrag && sideDrag.moved) { ev.preventDefault(); ev.stopPropagation(); } sideDrag = null; }, true);
addEventListener("dragstart", (ev) => { if (sideDrag && sideRow(ev.target)) ev.preventDefault(); }, true); // links would start a native drag
// ----- page/11-init.js: tab row repair, init (the one observer pass), load timing, DuckDuckGo once -----
const tabKind = (t) => { const d = t.dataset.type || ""; return d.startsWith("tab:engine:") ? d.slice(11) : d.startsWith("tab:") ? d.slice(4) : d; };
// Task 344.6: every link of ours to another search (the Only line, a dictionary word, the corrected words, any added
// later) switches in place through goSearch; added last, so a control's own handler (a pill marks itself) goes first.
// Its address decides, never its class: another page, another site or a ct_ field (Search instead) stays a real link.
onClick("a[href]", (e, a) => { if (a.closest('[id^="ct-"], [class^="ct-"], [class*=" ct-"]')) goSearch(a.href, e); });
// Tab row: degoog redraws its tabs when the page comes back into view (and when extensions are saved) and can leave a
// copy of a tab, no active tab or the wrong one. One tab per kind, exactly one underlined (the one you're on), and
// Tools then ⚑ last, after every redraw.
let tabNow = "";
const tabKeep = () => {
  const row = document.getElementById("results-tabs");
  if (!row) return;
  const tabs = [...row.children].filter((t) => t.classList.contains("results-tab"));
  if (!tabs.length) return;
  const seen = new Map();
  for (const t of tabs) {
    const k = tabKind(t), had = seen.get(k);
    if (!had) { seen.set(k, t); continue; }
    if (t.classList.contains("active") && !had.classList.contains("active")) { had.remove(); seen.set(k, t); } else t.remove();
  }
  const act = [...seen.values()].filter((t) => t.classList.contains("active"));
  if (act.length === 1 && act[0].style.display !== "none") tabNow = tabKind(act[0]);
  else {
    let want = tabNow;
    try { want = want || new URL(location.href).searchParams.get("type") || ""; } catch {}
    if (!want && document.getElementById("results-layout")?.classList.contains("media-mode")) want = "images";
    want = want || "web";
    if (seen.has(want)) for (const [k, t] of seen) t.classList.toggle("active", k === want);
  }
  const tl = document.getElementById("ct-tools"), fl = document.getElementById("ct-flag");
  if (tl && tl.parentElement === row && tl.nextElementSibling && tl.nextElementSibling !== fl) row.append(tl);
  if (fl && fl.parentElement === row && fl.nextElementSibling) row.append(fl);
};
// Every pass runs through safe(): an error in one never stops the others, and its time is added up per search
// (PASS_MS: name -> ms, BATCHES: observer runs), so each ⚑ says which passes cost the most on that device
const PASS_MS = new Map();
let passFor = "", BATCHES = 0;
const passReset = () => { const id = searchId(); if (id !== passFor) { passFor = id; PASS_MS.clear(); BATCHES = 0; } BATCHES++; };
globalThis.__ctPass = () => ({ batches: BATCHES, ms: Object.fromEntries(PASS_MS) }); // read by test/headless/run.cjs
// One entrance for everything, on every tab (v133; v128 covered only our blocks, so Web's results slid in, other tabs'
// results and every picture card just appeared): each result, card and block of ours rises 6 px and fades in once,
// the first time it appears (custom.css ctEnter, one duration and curve for the whole page). What arrives together
// settles top to bottom, 20 ms apart, the 9th and later together, so a page is in place within ~0.4 s and nothing
// waits on its neighbours. degoog's own stream class is swapped for ours so a result re-sorted while streaming never
// replays it. A picture card still waiting for the image AI enters when it's shown (page/03). The spelling line
// stays steady by request; skeletons and grids (containers) never animate.
const ENTERED = new WeakSet();
const ENTER_SEL = "#results-list > *, #results-list :is(.image-card, .video-card), #at-a-glance > *, #sidebar-col > *";
// v258 (task 50, ⚑ 1796781129661: "everything disappeared for a sec and only web showed ... then it resolved"): degoog
// redraws a search's results as NEW elements (a retry or a page's results drawn again, a result whose data changed,
// glance/sidebar panels drawn again), and each new element faded in from nothing, so the whole page went blank under
// the tab row for ~0.4 s although nothing had changed. What this search already showed is never faded in again: it's
// known by what it is (result address, block kind), not by which element holds it.
const ENTERK = { key: "", seen: new Set() };
const enterKey = (el) => {
  const u = el.dataset.resultUrl || el.querySelector?.("a[href^='http']")?.getAttribute("href") || "";
  const box = el.closest("#results-list, #at-a-glance, #sidebar-col")?.id || "";
  const cls = [...el.classList].filter((c) => !/^(ct-in|result-stream-in|selected|active)$/.test(c)).sort().join(".");
  return `${box}|${cls}|${u}`;
};
const enterSeen = (el) => {
  const id = searchId();
  if (ENTERK.key !== id) { ENTERK.key = id; ENTERK.seen.clear(); }
  const k = enterKey(el);
  if (ENTERK.seen.has(k)) return true;
  ENTERK.seen.add(k);
  return false;
};
const enterPass = () => {
  let n = 0;
  for (const el of document.querySelectorAll(ENTER_SEL)) {
    if (ENTERED.has(el)) continue;
    if (el.classList.contains("ct-vpend")) continue; // enters when shown
    ENTERED.add(el);
    el.classList.remove("result-stream-in");
    if (el.id === "ct-fix" || el.style.display === "none" || el.classList.contains("ct-in") || el.classList.contains("no-results") || /skeleton|ct-sk|^(image|video)-grid$|media-scroll-sentinel/.test(el.className)) continue;
    if (enterSeen(el)) continue; // shown before in this search: drawn again in place, no second entrance
    fadeIn(el, n++);
  }
};
const safe = (name, fn) => { const t = performance.now(); try { fn(); } catch (e) { console.error(`clean-titles ${name}:`, e); } PASS_MS.set(name, (PASS_MS.get(name) || 0) + performance.now() - t); };
// A tab tapped while degoog's first search is still starting is ignored by degoog (it has no current search yet), so the
// page seemed stuck until it finished loading. The tap is kept and repeated until degoog takes it (its tab turns
// task 179: degoog shows the x (#results-search-clear-btn, hidden in its template) only after you type or delete, so a
// results page whose box already holds the search had no x. It is shown whenever the box holds text, from the first
// paint, and re-checked on every input; an empty box is left to degoog. A tap empties the box and puts the cursor in it.
const clearX = () => {
  const b = document.getElementById("results-search-clear-btn"), box = document.getElementById("results-search-input");
  if (!b || !box) return;
  if (box.value && b.style.display === "none") b.style.display = "";
  if (!b.dataset.ctX) {
    b.dataset.ctX = "1";
    b.addEventListener("click", () => {
      box.value = "";
      box.dispatchEvent(new Event("input", { bubbles: true }));
      box.focus();
    }, true);
  }
};
// active); degoog then drops the search that was loading and opens the tab. A later tap on another tab cancels it.
let rescueId = 0, repeating = false;
const tabRescue = () => {
  document.addEventListener("click", (e) => {
    const tab = e.target && e.target.closest ? e.target.closest("#results-tabs .results-tab") : null;
    if (!tab || repeating) return; // our own repeated taps never start another rescue
    // task 344.5: the tapped tab is marked in the next frame, not when degoog's search gets going; so "taken" is
    // degoog's own new history entry for it (SG moves), not the underline
    const was = tab.classList.contains("active"), sg0 = SG;
    if (!was && tab.style.display !== "none") for (const t of tab.parentElement.querySelectorAll(".results-tab")) t.classList.toggle("active", t === tab);
    if (was) return;
    loadingNow(tab.dataset.type, sg0, 12500); // task 344.6: the tab's loading in the next frame, as every search start
    const id = ++rescueId;
    const t0 = Date.now();
    const tick = () => {
      if (id !== rescueId || !tab.isConnected || SG !== sg0 || Date.now() - t0 > 12000) return;
      repeating = true; try { tab.click(); } finally { repeating = false; }
      setTimeout(tick, 450);
    };
    setTimeout(tick, 450);
  }, true);
};

// One pass list for the first run (muts = null) and every DOM change (audit U30). Order matters: cards are drawn "in
// the same pass" as the results. when: "init" = first run only, "obs" = DOM changes only, "node" = fn(el) on the
// whole page at first, then on each added element; none = both.
const PASSES = [
  ["tabrescue", tabRescue, "init"], ["fixed", fixedNote, "init"],
  ["query", readQuery], ["early", earlyStart], ["answer", ansPass], ["list", listPass], ["tabs", tabPass], ["rel", relPass], ["cardcheck", cardCheck],
  ["scan", scan, "node"], ["thumbs", thumbLoad, "node"], ["skeleton", skel, "node"], ["usage", noUsage, "node"],
  ["extras", extras], ["groups", groups], ["forums", forumPass], ["folds", foldPass], ["foldend", ufCheck], ["ask", paa], ["tools", tools], ["tabsee", tabSee], ["flag", flagBtn],
  ["gap", topGap, "init"], ["gap", (muts) => { if (!gapSkip(muts)) gapSoon(); }, "obs"],
  ["clearx", clearX], ["tabkeep", tabKeep], ["enter", enterPass], ["card", glance],
  ["kp", kpPass], ["vs", vsPass], ["only", onlyPass], ["mean", meanPass], ["stars", starsPass], ["preview", previewPass, "obs"], ["prod", productPass],
  ["drawn", markDrawn], ["skellearn", skelLearn, "obs"],
  ["ai", () => { const g = document.getElementById("at-a-glance"); if (g) aiPass(g, searchId()); }, "obs"],
];
const runPasses = (muts) => {
  for (const [name, f, when] of PASSES) {
    if (when === (muts ? "init" : "obs")) continue;
    if (when === "node") {
      if (!muts) safe(name, () => f(document.body));
      else for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) safe(name, () => f(n));
    } else safe(name, () => (when === "obs" ? f(muts) : f()));
  }
};

const init = () => {
  // iOS zooms the page into any text box under 16px on focus; maximum-scale=1 stops that (iOS still allows
  // pinch zoom), so boxes can use the page's text size. iOS only: elsewhere it would block pinch zoom.
  if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp && !/maximum-scale/.test(vp.content)) vp.content += ", maximum-scale=1";
  }
  runPasses(null);
  document.addEventListener("input", (e) => { if (e.target && e.target.id === "results-search-input") safe("clearx", clearX); }, true);
  document.addEventListener("focusin", (e) => { if (e.target && e.target.id === "results-search-input") safe("clearx", clearX); }, true);
  // Runs right after degoog inserts results and before the screen updates; node passes only look inside what was added
  new MutationObserver((muts) => {
    passReset();
    runPasses(muts);
  }).observe(document.body, { childList: true, subtree: true });
  // The gap is measured again whenever something above the results changes size without a DOM change (a box
  // hidden by a style, a picture or font arriving, a card filling in place) and when scrolling ends at the top (iOS
  // bounces past it): a gap measured once and never again is what stayed on screen after the report box closed
  // (v146 ⚑: "disappears when I open and close the report"). Before paint, so a changed gap never shows.
  try {
    const ro = new ResizeObserver(() => { if (!document.getElementById("ct-flagbox")) safe("gap", topGap); });
    const watch = () => { for (const id of ["results-tabs", "at-a-glance", "sidebar-col", "ct-fix", "ct-adv"]) { const e = document.getElementById(id); if (e && !e.dataset.ctRo) { e.dataset.ctRo = "1"; ro.observe(e); } } };
    watch(); new MutationObserver(watch).observe(document.body, { childList: true, subtree: true });
    const atTop = () => { if (scrollY <= 0 && !document.getElementById("ct-flagbox")) safe("gap", topGap); };
    addEventListener("scrollend", atTop, { passive: true });
    let st = 0; addEventListener("scroll", () => { clearTimeout(st); st = setTimeout(atTop, 150); }, { passive: true });
  } catch {}
};
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
// ===== Load timing (for the self-check; no searches, no addresses, only milliseconds) =====
// Where the wait goes when degoog opens slowly: name lookup, connection, encryption, server, download, page work,
// and the first search request after the page opened. Kept on this server (last 60), printed by the installer.
(() => {
  const r = (x) => (Number.isFinite(x) && x >= 0 ? Math.round(x) : -1);
  const send = () => {
    try {
      const n = performance.getEntriesByType("navigation")[0];
      if (!n) return;
      const first = performance.getEntriesByType("resource").find((e) => /\/api\/(?:search|command)\b/.test(e.name) && !/cleantitles/.test(e.name));
      const ph = (x) => (x ? { wait: r(x.startTime), dns: r(x.domainLookupEnd - x.domainLookupStart), connect: r(x.connectEnd - x.connectStart), tls: r(x.secureConnectionStart > 0 ? x.connectEnd - x.secureConnectionStart : 0), server: r(x.responseStart - x.requestStart), download: r(x.responseEnd - x.responseStart), total: r(x.duration) } : null);
      const nav = ph(n);
      nav.ready = r(n.domContentLoadedEventEnd);
      nav.loaded = r(n.loadEventEnd);
      nav.type = n.type;
      nav.cached = n.transferSize === 0;
      bridge("perf", {}, JSON.stringify({ dev: PHONE.matches ? "phone" : "pc", nav, search: ph(first) })).catch(() => {});
    } catch {}
  };
  const go = () => setTimeout(send, 4000); // after the first search usually finished
  if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true });
})();

// ===== DuckDuckGo on, once (measured on this server: 9-10 results in ~600 ms, while every search already waits
// for Startpage, so it adds results without adding time). degoog keeps engine switches in this browser's IndexedDB
// ("degoog" / "settings" / "engines"); this flips DuckDuckGo's web engine on one time per browser and never again,
// so switching it off later sticks.
(() => {
  try { if (localStorage.getItem("ct-ddg-on")) return; } catch { return; }
  try {
    const open = indexedDB.open("degoog");
    // A browser with no "degoog" database yet: opening without a version would create an empty one at version 1
    // and, kept open, block degoog's own open (which upgrades it) for 30 s. Abort so nothing is created.
    open.onupgradeneeded = () => { try { open.transaction.abort(); } catch {} };
    open.onsuccess = () => {
      const db = open.result;
      const done = () => { try { db.close(); } catch {} };
      try {
        if (!db.objectStoreNames.contains("settings")) return done();
        const tx = db.transaction("settings", "readwrite"), st = tx.objectStore("settings"), get = st.get("engines");
        tx.oncomplete = tx.onabort = tx.onerror = done;
        get.onsuccess = () => {
          const m = get.result && typeof get.result === "object" ? { ...get.result } : null;
          const id = m && Object.keys(m).find((k) => /(?:^|-)duckduckgo(?:-engine)?$/i.test(k));
          if (id && m[id] !== true) { m[id] = true; st.put(m, "engines"); }
          try { localStorage.setItem("ct-ddg-on", "1"); } catch {}
        };
      } catch { done(); }
    };
  } catch {}
})();
