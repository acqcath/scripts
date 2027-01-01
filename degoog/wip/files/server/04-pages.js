// ----- server/04-pages.js: pages fetched on your tap: archived copy, quick view, product panel, stars -----
// ===== Archived copy (spec 10): asked only when you tap "Open archived copy" in a result's menu =====
// archive.today, the Wayback Machine and Ghostarchive are asked in parallel; the first that has the page in this
// order wins: archive.today first for paywalled sites (it keeps the full text), else Wayback first (dead pages).
// None has it -> archive.today's save page for that address. An archive that gave no proper answer (timeout, block, error)
// is named in `why`, and that result isn't kept: "couldn't ask" is never remembered as "not archived".
const ARCH_UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36" };
export const archSave = (u) => `https://archive.ph/?url=${encodeURIComponent(u)}`;
const _arch = new Lru(500);
export const archFind = async (u, paywall) => {
  let url;
  try { url = new URL(u); } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || u.length > 2000) return null;
  const key = createHash("sha256").update(`arch\n${u}`).digest("hex").slice(0, 24);
  const hit = _arch.get(key);
  if (hit && Date.now() - hit.t < (hit.v.src === "save" ? 600000 : TTL)) return hit.v;
  const bad = [];
  const said = (name, r) => { if (!(r.status >= 200 && r.status < 400) && r.status !== 404) bad.push(`${name} ${r.status || "no answer"}`); return r; };
  const today = async () => {
    const r = said("archive.today", await net(`https://archive.ph/newest/${u}`, { timeout: 4000, redirect: "manual", headers: ARCH_UA, max: 400000 }));
    const loc = r.location || "";
    return r.status >= 300 && r.status < 400 && /^https:\/\/archive\.(?:ph|today|is|li|vn|fo|md)\/(?:[A-Za-z0-9]{4,6}$|\d{14}\/|\d{4}\.\d{2}\.\d{2}-\d{6}\/)/.test(loc) ? loc : "";
  };
  const wayback = async () => {
    const r = said("Wayback Machine", await net(`https://archive.org/wayback/available?url=${encodeURIComponent(u)}`, { timeout: 4000, accept: "application/json", max: 100000 }));
    try { const c = JSON.parse(r.text).archived_snapshots.closest; return c && c.available && /^https?:\/\/web\.archive\.org\/web\/\d+/.test(c.url) ? c.url.replace(/^http:/, "https:") : ""; } catch { return ""; }
  };
  const ghost = async () => {
    const r = said("Ghostarchive", await net(`https://ghostarchive.org/search?term=${encodeURIComponent(u)}`, { timeout: 4000, headers: ARCH_UA, max: 600000 }));
    const m = /href="(\/archive\/[A-Za-z0-9]+)"/.exec(r.text || "");
    return m ? `https://ghostarchive.org${m[1]}` : "";
  };
  const [a, w, g] = await Promise.all([today(), wayback(), ghost()]);
  const order = paywall ? [[a, "archive.today"], [w, "Wayback Machine"], [g, "Ghostarchive"]] : [[w, "Wayback Machine"], [a, "archive.today"], [g, "Ghostarchive"]];
  const f = order.find(([x]) => x);
  const v = f ? { url: f[0], src: f[1] } : { url: archSave(u), src: "save", ...(bad.length ? { why: bad.sort().join(", ") } : {}) };
  if (!v.why) _arch.set(key, { t: Date.now(), v });
  return v;
};

// ===== Quick view (spec 11): asked only when you tap "Quick view" in a result's menu =====
// The server fetches the page once and reads its schema.org JSON-LD (recipe, how-to, product, FAQ, event, app,
// movie/book, local business, article); else the page's main text (a small Readability-like pass); JS-only pages
// give nothing and stay links. Only text goes back to the page (drawn with textContent), never the page's HTML.
const ldStrip = (h) => String(h == null ? "" : h).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (m, n) => { const c = Number(n); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : " "; })
  .replace(/[ \t\r\f\v]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
const ld1 = (x) => (Array.isArray(x) ? x[0] : x);
const ldTxt = (x, n = 300) => { const v = ld1(x); const t = ldStrip(typeof v === "object" && v ? v.name || v["@value"] || v.text || "" : v); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
const ldTypes = (o) => [].concat(o && o["@type"] || []).map(String);
// "2026-11-20T10:00:00Z" -> "Nov 20, 2026" (a bare year stays a year)
const ldDay = (x) => { const t = ldTxt(x, 40); const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); if (!m) return /^\d{4}$/.test(t) ? t : ""; return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); };
// ISO 8601 duration -> "1 hr 30 min"
export const isoDur = (d) => {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:\d+(?:\.\d+)?S)?)?$/i.exec(String(d || "").trim());
  if (!m) return "";
  const mins = Math.round((+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0));
  if (!mins) return "";
  const h = Math.floor(mins / 60), r = mins % 60;
  return h ? `${h} hr${r ? ` ${r} min` : ""}` : `${r} min`;
};
const ldRating = (o) => { const a = o && ld1(o.aggregateRating); const v = a && Number(a.ratingValue), best = a && Number(a.bestRating || (v <= 5 ? 5 : NaN)); /* schema.org: no bestRating = out of 5; a higher value then has no known scale */ const n = a && Number(a.ratingCount || a.reviewCount || 0); return v > 0 && best > 0 ? { v: Math.round((v / best) * 50) / 10, n: Number.isFinite(n) ? n : 0 } : null; };
const ldSteps = (ins) => {
  const out = [];
  const walk = (x) => {
    if (out.length >= 60 || x == null) return;
    if (Array.isArray(x)) { x.forEach(walk); return; }
    if (typeof x === "string") { ldStrip(x).split(/\n+/).map((t) => t.trim()).filter(Boolean).forEach((t) => out.push(t.slice(0, 600))); return; }
    if (typeof x === "object") {
      if (x.itemListElement) { walk(x.itemListElement); return; }
      const t = ldStrip(x.text || x.name || "");
      if (t) out.push(t.slice(0, 600));
    }
  };
  walk(ins);
  return out;
};
const DRINK_RE = /\b(cocktails?|drinks?|beverages?|mocktails?|smoothies?|spritz|margarita|mojito|martini|negroni|daiquiri|old fashioned|highball|punch|toddy|sangria)\b/i;
const ORDER = ["Recipe", "HowTo", "Product", "FAQPage", "Event", "SoftwareApplication", "MobileApplication", "WebApplication", "Movie", "TVSeries", "Book", "LocalBusiness", "Restaurant", "Store", "Article", "NewsArticle", "BlogPosting", "Report", "TechArticle"];
const LOCAL = /(?:LocalBusiness|Restaurant|Store|Cafe|CafeOrCoffeeShop|Bakery|BarOrPub|Hotel|Dentist|Physician|AutoRepair|Museum|TouristAttraction)$/;
// All JSON-LD objects of a page (arrays and @graph flattened), parse failures skipped
export const ldObjects = (html) => {
  const out = [];
  const re = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) && out.length < 200) {
    let j;
    try { j = JSON.parse(m[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, "").trim()); } catch { continue; }
    const add = (x) => { if (Array.isArray(x)) x.forEach(add); else if (x && typeof x === "object") { out.push(x); if (x["@graph"]) add(x["@graph"]); } };
    add(j);
  }
  return out;
};
// The quick view for one page's HTML: {kind, title, facts: [[label, value]], lists: [{label, items}], text: [...]}
export const qvFrom = (html, base = "", n = 4) => {
  const objs = ldObjects(html);
  const pick = ORDER.map((t) => objs.find((o) => ldTypes(o).some((x) => x === t || (t === "LocalBusiness" && LOCAL.test(x))))).find(Boolean);
  const facts = [], lists = []; let drink = false;
  const fact = (k, v) => { if (v) facts.push([k, String(v)]); };
  const star = (r) => (r ? `${r.v.toFixed(1)} ★${r.n ? ` (${r.n.toLocaleString("en-US")})` : ""}` : "");
  if (pick) {
    const t = ldTypes(pick).find((x) => ORDER.includes(x) || LOCAL.test(x)) || "";
    const title = ldTxt(pick.name || pick.headline, 200);
    let kind = "page";
    if (t === "Recipe") {
      kind = "recipe";
      drink = DRINK_RE.test([ldTxt(pick.name, 200), ldTxt(pick.recipeCategory, 120), ldTxt(pick.keywords, 300)].join(" "));
      fact("Rating", star(ldRating(pick))); fact("Total time", isoDur(pick.totalTime) || isoDur(pick.cookTime)); fact("Serves", ldTxt(pick.recipeYield, 40));
      const cal = /^[^\d]*(\d{1,2},?\d{3}|\d{1,3})(?:\.\d+)?\s*(?:k?cals?\b|calories|$)/i.exec(ldTxt(ld1(pick.nutrition)?.calories, 30));
      if (cal) fact("Calories", `${cal[1]} cal`);
      const ing = [].concat(pick.recipeIngredient || pick.ingredients || []).map((x) => ldStrip(x)).filter(Boolean).slice(0, 80);
      if (ing.length) lists.push({ label: "ingredients", items: ing });
      const st = ldSteps(pick.recipeInstructions);
      if (st.length) lists.push({ label: "steps", items: st, ordered: true });
    } else if (t === "HowTo") {
      kind = "howto";
      fact("Time", isoDur(pick.totalTime));
      const st = ldSteps(pick.step);
      if (st.length) lists.push({ label: "steps", items: st, ordered: true });
    } else if (t === "Product") {
      kind = "product"; // no store prices (spec)
      fact("Rating", star(ldRating(pick))); fact("Brand", ldTxt(pick.brand, 80));
      const d = ldTxt(pick.description, 400); if (d) lists.push({ label: "", items: [d], para: true });
    } else if (t === "FAQPage") {
      kind = "faq";
      const qa = [].concat(pick.mainEntity || []).map((x) => x && `${ldTxt(x.name, 200)}\n${ldTxt(x.acceptedAnswer && (ld1(x.acceptedAnswer).text || ld1(x.acceptedAnswer)), 600)}`.trim()).filter((x) => x && x.includes("\n"));
      if (qa.length) lists.push({ label: "questions", items: qa, qa: true });
    } else if (t === "Event") {
      kind = "event";
      const loc = ld1(pick.location);
      fact("When", ldDay(pick.startDate)); fact("Where", loc && (ldTxt(loc.name, 120) || ldTxt(loc.address, 160)));
    } else if (/Application$/.test(t)) {
      kind = "app";
      fact("Rating", star(ldRating(pick))); fact("Runs on", ldTxt(pick.operatingSystem, 80)); fact("Category", ldTxt(pick.applicationCategory, 60));
    } else if (t === "Movie" || t === "TVSeries" || t === "Book") {
      kind = t === "Book" ? "book" : "movie";
      fact("Rating", star(ldRating(pick))); fact(t === "Book" ? "Author" : "Director", ldTxt(pick.author || pick.director, 120)); fact("Released", ldDay(pick.datePublished || pick.dateCreated)); fact(t === "Book" ? "Pages" : "Length", t === "Book" ? ldTxt(pick.numberOfPages, 10) : isoDur(pick.duration));
    } else if (LOCAL.test(t)) {
      kind = "place";
      const a = ld1(pick.address);
      fact("Rating", star(ldRating(pick))); fact("Address", a && typeof a === "object" ? [a.streetAddress, a.addressLocality, a.addressRegion].map((x) => ldTxt(x, 80)).filter(Boolean).join(", ") : ldTxt(a, 200)); fact("Phone", ldTxt(pick.telephone, 40));
      const oh = [].concat(pick.openingHours || []).map((x) => ldTxt(x, 60)).filter(Boolean);
      if (oh.length) fact("Hours", oh.slice(0, 3).join("; "));
    } else {
      kind = "article";
      const words = Number(pick.wordCount);
      fact("By", ldTxt(pick.author, 80)); fact("Published", ldDay(pick.datePublished)); fact("Reading time", words > 0 ? `${Math.max(1, Math.round(words / 230))} min` : "");
      if (pick.isAccessibleForFree === false || String(pick.isAccessibleForFree).toLowerCase() === "false") fact("Access", "Paywall");
    }
    if (facts.length || lists.length) return { kind, title, facts, lists, drink, ...(ldImg(pick.image) ? { img: ldImg(pick.image) } : {}), text: kind === "article" || n > 4 ? mainText(html, n) : [] }; // n > 4: the AI's read gets the page text too (a Product/FAQ block alone held none of a comparison's figures)
  }
  const text = mainText(html, n);
  return text.length ? { kind: "page", title: "", facts, lists, text } : null;
};
// Readability-like: paragraphs of real sentences from <article>/<main> (else the whole body), the first few (n: 4 for
// Quick view; task 308's AI follow-up reads more of the same page)
// (spec comparison pages gave the AI nothing): a paragraph ends at its </p> or where HTML itself ends it,
// the next block tag (pcmag writes <p> without </p>: the old <p>...</p> match ran on through figures and tables and
// was dropped), and the AI's deeper read (n > 4) also gets the page's tables in page order, one row per line
// ("Display | 6.3 in | 6.1 in"): spec sheets keep their figures in table cells, not sentences. Quick view (n 4)
// shows paragraphs only, as before.
const P_END = /<\/p\s*>|<\/?(?:p|div|h[1-6]|table|tr|td|th|ul|ol|li|dl|dt|dd|figure|hr|section|article|aside|header|footer|nav|form|blockquote|pre|main)\b/gi;
const CELL_RE = /<t[dh]\b[^>]*>([\s\S]*?)(?=<\/?t[dh]\b|<\/?tr\b|<\/?table\b|$)/gi;
const qvClip = (t, k) => (t.length > k ? `${t.slice(0, k - 1).trimEnd()}…` : t);
const pText = (s) => ldStrip(s).replace(/\s+/g, " ").replace(/^[\s�]+|[\s�]+$/g, "");
// The first <article>, else <main>, else the whole page; a part that gives under 500 characters and fewer than n
// pieces (a related-posts card can be the first <article>) gives way to the next, and the fullest read wins
export const mainText = (html, n = 4) => {
  let best = [], most = -1;
  for (const re of [/<article\b[\s\S]*?<\/article>/i, /<main\b[\s\S]*?<\/main>/i, null]) {
    const part = re ? (re.exec(html) || [""])[0] : String(html || "");
    if (!part) continue;
    const got = readPart(part, n), c = got.join("").length;
    if (c >= 500 || got.length >= n) return got;
    if (c > most) { best = got; most = c; }
  }
  if (n <= 4 || most >= 500) return best;
  const seen = new Set(best);
  return best.concat(scriptText(html, n - best.length).filter((t) => !seen.has(t))).slice(0, n);
};
// Script-built pages (rtings' comparisons are Vue data-props, Next.js pages __NEXT_DATA__): the AI's read of
// a page whose HTML gives under 500 characters takes the sentences in its embedded JSON (<script type=
// "application/json"> and JSON attribute values), the same paragraph rule (80+ characters ending a sentence)
const attrDec = (s) => s.replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
export const scriptText = (html, n) => {
  const out = [], seen = new Set(), src = String(html || "");
  const walk = (x, d) => {
    if (out.length >= n || d > 40 || x == null) return;
    if (typeof x === "string") {
      if (x.length < 80) return;
      const t = pText(x);
      if (t.length >= 80 && / /.test(t) && /[.!?]["')\]]?$/.test(t) && !/cookie|subscribe|sign up|javascript/i.test(t) && !seen.has(t)) { seen.add(t); out.push(qvClip(t, 700)); }
    } else if (Array.isArray(x)) { for (const y of x) walk(y, d + 1); } else if (typeof x === "object") { for (const y of Object.values(x)) walk(y, d + 1); }
  };
  const re = /<script\b[^>]*type=["']?application\/json["']?[^>]*>([\s\S]*?)<\/script>|\sdata-[\w-]+=(?:"(\s*[{[][^"]*)"|'(\s*[{[][^']*)')/gi;
  let m;
  while ((m = re.exec(src)) && out.length < n) {
    let j;
    try { j = JSON.parse(m[1] != null ? m[1] : attrDec(m[2] != null ? m[2] : m[3])); } catch { continue; }
    walk(j, 0);
  }
  return out;
};
const readPart = (part, n) => {
  const body = part.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, " ");
  const tables = n > 4, out = [], seen = new Set();
  const re = tables ? /<p\b[^>]*>|<table\b[^>]*>|<\/table\s*>|<tr\b[^>]*>/gi : /<p\b[^>]*>/gi;
  let m, tbl = null, depth = 0;
  const flush = () => { if (tbl && tbl.length >= 2) { const t = qvClip(tbl.join("\n"), 1500); if (!seen.has(t) && out.length < n) { seen.add(t); out.push(t); } } tbl = null; };
  while ((m = re.exec(body)) && out.length < n) {
    const tag = m[0].slice(0, 3).toLowerCase();
    if (tag === "<ta") { if (!depth++) { flush(); tbl = []; } continue; }
    if (tag === "</t") { if (depth && !--depth) flush(); continue; }
    if (tag === "<tr") {
      const end = body.slice(re.lastIndex).search(/<\/?tr\b|<\/?table\b/i);
      const row = body.slice(re.lastIndex, end < 0 ? body.length : re.lastIndex + end);
      const cells = [...row.matchAll(CELL_RE)].map((c) => pText(c[1])).filter(Boolean);
      const line = cells.map((c) => qvClip(c, 80)).join(" | "); // a spec value is short: a long cell (band lists) would eat the AI's 3000 characters
      if (tbl && cells.length >= 2 && line.length <= 400 && !tbl.includes(line)) tbl.push(line);
      continue;
    }
    if (depth) continue; // a paragraph inside a table cell is read with its row
    P_END.lastIndex = re.lastIndex;
    const e = P_END.exec(body), t = pText(body.slice(re.lastIndex, e ? e.index : body.length));
    if (t.length >= 80 && /[.!?]["')\]]?$/.test(t) && !/cookie|subscribe|sign up|javascript/i.test(t) && !seen.has(t)) { seen.add(t); out.push(qvClip(t, 700)); }
  }
  flush();
  return out;
};
// The whole readable page for the chat app (he asks it about docs, code and articles): Quick view's rule keeps only long
// sentences, so headings, lists and code were lost. Menus, headers, footers, side columns and forms go; headings, list
// items, table rows and code blocks keep their shape. The fullest of the page's <article>s, else <main>, else the body.
// A menu is a block that is nearly all short links with nothing else said: the site's role="navigation" blocks, language
// lists, a sidebar table of contents. One rule for all: a list (or table) of 4+ items of which 80% are a short link alone
// goes; a link with its own words beside it (a reading list with notes) stays.
const ROLE_RE = /<([a-z][a-z0-9]*)\b[^>]*\srole=["']?(?:navigation|banner|contentinfo|complementary|search|menu|menubar)\b[^>]*>/i;
const cutRoles = (h) => {
  for (let m; (m = ROLE_RE.exec(h));) {
    const re = new RegExp(`<(/?)${m[1].toLowerCase()}\\b[^>]*>`, "gi");
    re.lastIndex = m.index + m[0].length;
    let depth = 1, end = h.length, x;
    while ((x = re.exec(h))) { if (x[1]) { if (!--depth) { end = re.lastIndex; break; } } else if (!/\/>$/.test(x[0])) depth++; }
    h = h.slice(0, m.index) + " " + h.slice(end);
  }
  return h;
};
const LISTTAG = /<\/?(?:ul|ol)k?\b[^>]*>/gi;
const linkOnly = (t) => {
  const text = pText(t.replace(LISTTAG, " ")), links = [...t.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a\s*>/gi)].map((a) => pText(a[1])).join("");
  return text.length <= 60 && links.length >= text.replace(/[\s|·•»›>\/–-]/g, "").length * 0.8;
};
const isMenu = (parts) => { const p = parts.filter((x) => pText(x.replace(LISTTAG, " ")).length); return p.length >= 4 && p.filter(linkOnly).length >= p.length * 0.8; };
const cutMenus = (h) => {
  const LIST = /<(ul|ol)\b([^>]*)>((?:(?!<\/?(?:ul|ol)\b)[\s\S])*)<\/\1\s*>/i;
  for (let i = 0; i < 2000 && LIST.test(h); i++) h = h.replace(LIST, (m, t, a, b) => isMenu(b.split(/<li\b/i).slice(1)) ? " " : `<${t}k${a}>${b}</${t}k>`);
  h = h.replace(/<(ul|ol)k\b/gi, "<$1").replace(/<\/(ul|ol)k>/gi, "</$1>");
  return h.replace(/<table\b[\s\S]*?<\/table\s*>/gi, (m) => { const c = [...m.matchAll(CELL_RE)].map((x) => x[1]); return c.length >= 6 && isMenu(c) ? " " : m; });
};
export const pageAll = (html) => {
  const src = cutRoles(String(html || "")).replace(/<!--[\s\S]*?-->|<(script|style|svg|noscript|template|iframe|select|button)\b[\s\S]*?<\/\1\s*>/gi, " ");
  const read = (h) => {
    const code = [];
    return ldStrip(cutMenus(h).replace(/<(nav|footer|aside|form)\b[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre\s*>/gi, (m, c) => { code.push(attrDec(c.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).replace(/&nbsp;/g, " ").replace(/^\n+|\s+$/g, "")); return `<br>\u0001${code.length - 1}\u0001<br>`; })
      .replace(/\s*\n\s*/g, " ")
      .replace(/<h([1-6])\b[^>]*>/gi, (m, d) => `<br>${"#".repeat(+d)} `).replace(/<li\b[^>]*>/gi, "<br>- ").replace(/<\/t[dh]\s*>\s*(?=<t[dh]\b)/gi, " | ").replace(/<\/(?:p|div|h[1-6]|li|tr|table|ul|ol|dl|dt|dd|section|article|blockquote|figure)\s*>|<(?:p|div|tr|table|section|blockquote)\b[^>]*>/gi, "<br>"))
      .replace(/^(?:#+|-)?\s*$\n?/gm, "").replace(/\u0001(\d+)\u0001/g, (m, i) => `\`\`\`\n${code[+i]}\n\`\`\``).trim();
  };
  const arts = [...src.matchAll(/<article\b[\s\S]*?<\/article\s*>/gi)].map((m) => read(m[0])).sort((x, y) => y.length - x.length);
  const body = (/<body\b[^>]*>([\s\S]*)/i.exec(src) || [, src])[1];
  const cand = [arts[0], read((/<main\b[\s\S]*?<\/main\s*>/i.exec(src) || [""])[0]), read(body.replace(/<header\b[\s\S]*?<\/header\s*>/gi, " "))];
  for (let i = 0; i < 3; i++) if (cand[i] && cand[i].length >= 500) return cand.slice(i + 1).reduce((a, t) => t && t.length > a.length * 3 ? t : a, cand[i]); // a lone card inside a big page (rtings: 1,232 letters) gives way to the page
  const sc = scriptText(html, 120).join("\n"), all = read(body);
  return sc.length > all.length ? sc : all;
};
// Never fetch this server's own network: the bridge has no sign-in, so a quick view could otherwise be pointed at
// the LAN. Every hop of a redirect is checked.
const privateIp = (ip) => /^(?:127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|::$|f[cd]|fe80|::ffff:(?:127|10|192\.168|169\.254)\.)/i.test(ip);
export const publicUrl = async (u) => {
  let url;
  try { url = new URL(u); } catch { return false; }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || (url.port && !["80", "443"].includes(url.port))) return false;
  const h = url.hostname.replace(/^\[|\]$/g, "");
  if (/^(?:localhost|.*\.local|.*\.internal|.*\.lan|.*\.home)$/i.test(h)) return false;
  const hit = _pub.get(h);
  if (hit && Date.now() - hit.t < 600000) return hit.ok;
  let ok = false;
  try { const a = await _lookup(h, { all: true }); ok = a.length > 0 && a.every((x) => !privateIp(x.address)); } catch {}
  _pub.set(h, { ok, t: Date.now() });
  return ok;
};
// a host's answer is kept 10 minutes (thumbnails ask it per picture, audit SB24); tests swap the resolver
const _pub = new Lru(2000);
let _lookup = lookup;
export const _setLookup = (f) => { _lookup = f || lookup; _pub.clear(); };
const _qv = new Lru(300);
const pageOf = (html) => { const t = pageAll(html); return t ? { kind: "page", title: ldStrip((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [, ""])[1]), facts: [], lists: [], text: [t] } : null; }; // n "all": the chat app's read
const QV_UA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Accept-Language": "en-US,en;q=0.9" };
// ===== Blocked sites: never fight a block, skip it and read the other results instead =====
// A page fetch is blocked when the site refuses (401/403/429/503, after net()'s curl-impersonate retry) or answers 200
// with a robot check: an anti-bot challenge (Cloudflare, Akamai, PerimeterX, DataDome, Imperva: their page title or
// challenge script) or, when the result's title is known, a page title sharing no word with it.
// Blocked hosts are remembered in memory only and not fetched again until the median gap between their blocks has
// passed (one block so far: 30 min); any real answer from the host forgets it. Their results still show as usual,
// cards keep using the engines' snippets, and the product panel reads the next result pages in their place.
// Status `blk`: hosts skipped right now, blocked/fetched pages, skipped fetches, alt = product panels that lost a
// page to a block and still had >= 2 facts / all such panels (the task 4 probe: is "other results" enough?).
// `alt` counts every Web search that lost a page, product or not (productFor runs on every page-1
// Web search), so 0/23 can't tell "other results aren't enough" from "no product to show". `altP` = the same, only
// for product searches (the other pages gave a product, or a lost host has given a product page before: PROD_H),
// `base` = product panels that lost nothing and had >= 2 facts / all of them (what 60% is measured against).
const ROBOT_T = /just a moment|attention required|access denied|access to this page has been denied|are you (?:a )?(?:robot|human)|captcha|verify(?:ing)? (?:that )?you are (?:a )?human|security check|bot (?:check|verification)|pardon our interruption|request (?:unsuccessful|blocked)|robot check/i;
const ROBOT_B = /cf-chl-|challenges\.cloudflare\.com|captcha-delivery\.com|px-captcha|_Incapsula_Resource|perimeterx\.net/i;
const pgWords = (t) => new Set(String(t || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
export const pageBlocked = (status, html, resTitle = "") => {
  if ([401, 403, 429, 503].includes(status)) return true;
  if (status !== 200 || !html) return false;
  const title = ldStrip((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [, ""])[1]);
  if ((ROBOT_T.test(title) && !ROBOT_T.test(resTitle)) || (html.length < 60000 && ROBOT_B.test(html))) return true;
  const want = pgWords(resTitle), got = pgWords(title);
  return want.size > 0 && got.size > 0 && ![...want].some((w) => got.has(w));
};
// PB persists across restarts (server/16-probe.js); the probe searches' panels count in PBP
// (status `blk.pr`), the installer's self-check searches' panels nowhere (page fetch counts stay shared: a site's
// blocking doesn't depend on who searched)
const pbNew = () => ({ fetched: 0, blocked: 0, skipped: 0, prod: 0, prod2: 0, prodP: 0, prodP2: 0, base: 0, base2: 0 });
const BLK = new Lru(2000), BLK_FIRST = 30 * 60000, PB = pbNew(), PBP = pbNew(), PROD_H = new Set();
export const hostBlocked = (h, now = Date.now()) => { const b = h && BLK.get(h); return !!b && now < b.until; };
const hostSkip = (h) => { if (!hostBlocked(h)) return false; PB.skipped++; return true; };
export const hostMark = (h, blocked, now = Date.now()) => {
  if (!h) return;
  PB.fetched++;
  if (!blocked) { BLK.delete(h); return; }
  PB.blocked++;
  const b = BLK.get(h) || { at: [], until: 0 };
  b.at.push(now); if (b.at.length > 6) b.at.shift();
  const gaps = b.at.slice(1).map((t, i) => t - b.at[i]);
  b.until = now + (gaps.length ? median(gaps) : BLK_FIRST);
  BLK.delete(h); BLK.set(h, b);
};
export const blkStatus = (now = Date.now()) => ({ pr: { alt: `${PBP.prod2}/${PBP.prod}`, altP: `${PBP.prodP2}/${PBP.prodP}`, base: `${PBP.base2}/${PBP.base}` }, hosts: [...BLK.values()].filter((b) => now < b.until).length, blocked: `${PB.blocked}/${PB.fetched}`, skipped: PB.skipped, alt: `${PB.prod2}/${PB.prod}`, altP: `${PB.prodP2}/${PB.prodP}`, base: `${PB.base2}/${PB.base}` });
export const _blkReset = () => { BLK.clear(); PROD_H.clear(); for (const k in PB) PB[k] = 0; for (const k in PBP) PBP[k] = 0; };
// task 368: addresses a read found gone (http 404 or 410): the AI answer never links them (11-aiw aiwLinkTo)
const _qvGone = new Map();
export const qvGone = (u) => _qvGone.has(String(u || ""));
export const qvGoneAdd = (u) => { _qvGone.delete(u); _qvGone.set(u, 1); if (_qvGone.size > 5000) _qvGone.delete(_qvGone.keys().next().value); };
export const qvFor = async (u, check = publicUrl, n = 4) => {
  const key = createHash("sha256").update(`qv\n${n === 4 ? "" : `${n}\n`}${u}`).digest("hex").slice(0, 24);
  const hit = _qv.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  let v = null, at = u;
  for (let hop = 0; hop < 4; hop++) {
    if (!(await check(at))) { why("qv", "address not public (DNS)"); at = ""; break; }
    const h = hostOf(at);
    if (hostSkip(h)) { why("qv", "site blocks servers (skipped)"); break; }
    const r = await net(at, { timeout: 6000, max: 3_000_000, accept: "text/html,application/xhtml+xml", headers: QV_UA, redirect: "manual", imp: true });
    if (r.status >= 300 && r.status < 400 && r.location) { try { at = new URL(r.location, at).toString(); } catch { at = ""; break; } continue; }
    const bl = pageBlocked(r.status, r.text);
    hostMark(h, bl);
    if (bl) why("qv", `site blocks servers (http ${r.status})`);
    else if (r.status === 200 && r.text) { v = n === "all" ? pageOf(r.text) : qvFrom(r.text, at, n); why("qv", v ? `ok (${v.kind})` : "page has nothing to show"); }
    if (r.status === 404 || r.status === 410) qvGoneAdd(u);
    else why("qv", r.status >= 300 && r.status < 400 ? "redirect without address" : r.status ? `page http ${r.status}` : "no answer");
    break;
  }
  memoPut(_qv, key, v, TTL);
  return v;
};

// ===== M6: product panel (2026-11-28 "yamaha dbr10 release"): when the needs call rates a product panel, the
// top results' pages are read for schema.org Product data (+ og:/product: meta tags) and merged into one panel:
// name, picture, brand, price range across sellers, rating, key specs, release date. The maker's page leads.
const ldNum = (x) => { const n = Number(String(x == null ? "" : x).replace(/[^\d.]/g, "")); return Number.isFinite(n) && n > 0 ? n : null; };
const metaTag = (html, k) => { const m = new RegExp(`<meta[^>]+(?:property|name)=["']${k.replace(/[.:]/g, "\\$&")}["'][^>]*>`, "i").exec(html); const c = m && /content=["']([^"']*)["']/i.exec(m[0]); return c ? ldStrip(c[1]) : ""; };
const ldImg = (x) => { const v = ld1(x); const u = typeof v === "string" ? v : v && (v.url || v.contentUrl || v["@id"]); return /^https?:\/\//.test(String(u || "")) ? String(u) : ""; };
// Offers of any shape (Offer, AggregateOffer with lowPrice/highPrice, nested offers, priceSpecification)
const ldOffers = (x, out = []) => {
  if (!x || out.length >= 40) return out;
  if (Array.isArray(x)) { x.forEach((o) => ldOffers(o, out)); return out; }
  if (typeof x !== "object") return out;
  const spec = ld1(x.priceSpecification) || {};
  const cur = String(x.priceCurrency || spec.priceCurrency || "").toUpperCase().slice(0, 3);
  const seller = ldTxt(x.seller, 60);
  for (const v of [x.price, spec.price, x.lowPrice, x.highPrice]) { const n = ldNum(v); if (n && cur) out.push({ p: n, cur, seller }); }
  if (x.offers) ldOffers(x.offers, out);
  return out;
};
// One page -> its product, or null: {name, brand, img, offers: [{p, cur, seller}], rating: {v, n}, specs: [[k, v]], rel, id}
export const productFrom = (html, url = "") => {
  const objs = ldObjects(html);
  const o = objs.find((x) => ldTypes(x).some((t) => /^(?:Product|ProductGroup|IndividualProduct|ProductModel|Vehicle|Car)$/.test(t)));
  const og = { name: metaTag(html, "og:title"), img: metaTag(html, "og:image"), price: metaTag(html, "product:price:amount") || metaTag(html, "og:price:amount"), cur: (metaTag(html, "product:price:currency") || metaTag(html, "og:price:currency")).toUpperCase().slice(0, 3), brand: metaTag(html, "product:brand") };
  const isProd = o || /product/i.test(metaTag(html, "og:type")) || (og.price && og.cur);
  if (!isProd) return null;
  const v = o || {};
  const offers = ldOffers(v.offers);
  if (!offers.length && og.price && og.cur && ldNum(og.price)) offers.push({ p: ldNum(og.price), cur: og.cur, seller: "" });
  const specs = [];
  for (const a of [].concat(v.additionalProperty || [])) { const k = ldTxt(a && a.name, 40), val = ldTxt(a && (a.value ?? a.description), 80); if (k && val && specs.length < 16) specs.push([k, a.unitText ? `${val} ${ldTxt(a.unitText, 12)}` : val]); }
  for (const [k, f] of [["Color", "color"], ["Model", "model"], ["Weight", "weight"], ["Material", "material"]]) { const val = ldTxt(v[f] && (ld1(v[f]).value ?? v[f]), 60); if (val && !specs.some(([a]) => a.toLowerCase() === k.toLowerCase())) specs.push([k, val]); }
  const name = ldTxt(v.name, 160) || og.name;
  if (!name) return null;
  let host = ""; try { host = new URL(url).hostname.replace(/^www\./, ""); } catch {}
  return { name, brand: ldTxt(v.brand || v.manufacturer, 60) || og.brand, img: ldImg(v.image) || (/^https?:\/\//.test(og.img) ? og.img : ""), offers, pic: (() => { const u = ldImg(v.image); return u && /^https?:\/\//.test(u) && typeof _sign === "function" ? _sign(u) : ""; })(), rating: ldRating(v), specs,
    rel: ldDay(v.releaseDate || v.productionDate), id: ldTxt(v.gtin13 || v.gtin12 || v.gtin || v.mpn || v.sku, 40), url, host };
};
const nameKey = (t) => txtWords(t).join(" ");
// Merge the pages' products into one panel. score[i] = the AI's fit of page i's product name to the search (or null):
// the best-fitting product is the panel; another page joins it when it is the same product (same gtin/mpn, or every
// word of one name is in the other). The maker's own page (host carries the brand) leads name, picture, specs.
// The maker's own list price (the user: no store prices): its page's lowest offer in its main currency; no maker
// page = no price
// a product page's result URL (the one shown in the list), else its own
const pgUrl = (m) => (m && (m.ru || m.url)) || "";
const listPrice = (m) => { const o = m && m.offers && m.offers.length ? [...m.offers].sort((a, b) => a.p - b.p)[0] : null; return o ? { lo: o.p, hi: o.p, cur: o.cur, list: true, us: [pgUrl(m)].filter(Boolean) } : null; };
// (SPEC.md The card: product Price was filled 2/16 times): no maker page = the shops' JSON-LD offers
// among the results, one price per page (its lowest) in the most common currency; a clear majority (more than half the
// pages) = that price, otherwise the range lo–hi, never one shop at random
export const shopPrice = (ps) => {
  const one = (ps || []).map((m) => { const o = m && m.offers && m.offers.length ? [...m.offers].filter((x) => x.p > 0).sort((a, b) => a.p - b.p)[0] : null; if (m) Object.defineProperty(m, "_lo", { value: o, configurable: true }); return o; }).filter(Boolean);
  if (!one.length) return null;
  const cn = {}; for (const o of one) cn[o.cur] = (cn[o.cur] || 0) + 1;
  const cur = Object.keys(cn).sort((a, b) => cn[b] - cn[a])[0], all = one.filter((o) => o.cur === cur).map((o) => o.p).sort((a, b) => a - b);
  // a used/accessory/other-size listing far from the rest isn't this product's price: outside half to twice the median = left out
  const med = all[Math.floor(all.length / 2)], xs = all.filter((x) => x >= med / 2 && x <= med * 2);
  const vn = {}; for (const x of xs) vn[x] = (vn[x] || 0) + 1;
  const top = Object.keys(vn).sort((a, b) => vn[b] - vn[a])[0];
  // (Round 2 rule 13, tap a fact = the result it came from): us = the pages whose price made the value
  const at = (ok) => (ps || []).filter((m, i) => one.includes(m && m._lo) && ok(m._lo)).map(pgUrl).filter(Boolean);
  if (vn[top] * 2 > xs.length) return { lo: Number(top), hi: Number(top), cur, list: true, us: at((o) => o.cur === cur && o.p === Number(top)) };
  return { lo: Math.min(...xs), hi: Math.max(...xs), cur, list: true, us: at((o) => o.cur === cur && xs.includes(o.p)) };
};
export const productMerge = (items, score = []) => {
  const xs = items.map((p, i) => p && { ...p, s: typeof score[i] === "number" ? score[i] : null }).filter(Boolean);
  if (!xs.length) return null;
  const best = xs.reduce((a, b) => ((b.s ?? -1) > (a.s ?? -1) ? b : a));
  // Same product: same gtin/mpn, or every word of the shorter name is in the longer one ("DBR10 Powered Speaker" in
  // "Yamaha DBR10 10\" Powered Speaker")
  const words = (t) => new Set(nameKey(t).split(" ").filter(Boolean)), w0 = words(best.name);
  const sub = (a, b) => a.size > 0 && [...a].every((w) => b.has(w));
  const same = xs.filter((p) => (best.id && p.id && p.id === best.id) || (() => { const w = words(p.name); return sub(w, w0) || sub(w0, w); })());
  const bk = nameKey(best.brand).split(" ")[0];
  const maker = bk && same.find((p) => p.host.replace(/[^a-z0-9]/g, "").includes(bk));
  const lead = maker || best;
  const rated = same.filter((p) => p.rating).sort((a, b) => (b.rating.n || 0) - (a.rating.n || 0))[0];
  const specs = [], su = {};
  for (const p of [lead, ...same.filter((x) => x !== lead)]) for (const [k, v] of p.specs) if (specs.length < 10 && !specs.some(([a]) => a.toLowerCase() === k.toLowerCase())) { specs.push([k, v]); su[k] = [pgUrl(p)]; }
  const relP = same.filter((p) => p.rel).sort((a, b) => Date.parse(a.rel) - Date.parse(b.rel))[0];
  const brandP = lead.brand ? lead : best;
  // (Round 2 rule 13): u = each fact's source pages (result URLs), so a tap on the fact lights that result
  const price = maker ? listPrice(maker) : shopPrice(same);
  const u = { Price: price && price.us, Rating: rated && [pgUrl(rated)], Released: relP && [pgUrl(relP)], "Made by": brandP.brand && [pgUrl(brandP)], ...su };
  for (const k of Object.keys(u)) if (!u[k] || !u[k].length) delete u[k];
  return { name: lead.name, brand: lead.brand || best.brand, img: lead.img || (same.find((p) => p.img) || {}).img || "", url: lead.url, pic: lead.pic || "",
    price, rating: rated ? rated.rating : null, specs, rel: relP ? relP.rel : "", from: same.map((p) => p.host), u };
};
const PROD_HOPS = 4;
// -> {html, url}, {blocked: true} (refused, robot check, or a host skipped for blocking), or null
const pageHtml = async (u, check = publicUrl, t = "") => {
  let at = u;
  for (let hop = 0; hop < PROD_HOPS; hop++) {
    if (!(await check(at))) return null;
    const h = hostOf(at);
    if (hostSkip(h)) return { blocked: true };
    const r = await net(at, { timeout: 4000, max: 3_000_000, accept: "text/html,application/xhtml+xml", headers: QV_UA, redirect: "manual", imp: true });
    if (r.status >= 300 && r.status < 400 && r.location) { try { at = new URL(r.location, at).toString(); } catch { return null; } continue; }
    const bl = pageBlocked(r.status, r.text, t);
    hostMark(h, bl);
    if (bl) return { blocked: true };
    return r.status === 200 && r.text ? { html: r.text, url: at } : null;
  }
  return null;
};
const _prod = new Lru(300);
// urls: the top result pages in order (up to 10; titles[i] = result i's title, for the robot-check rule): the first 6
// whose hosts aren't being skipped for blocking are read, so a blocked store's place goes to the next result
// the results no longer wait for this (server/11 ctResults), so the page's own ask (its top 6, a
// different list) comes while the results hook's run for the same search is still reading pages: it gets that run
// (same search within 2 min, its pages among that run's) instead of reading the same pages a second time
const _prodQ = new Lru(200);
export const productFor = async (q, urls, check = publicUrl, titles = []) => {
  const key = `${q.toLowerCase()}\n${urls.join("\n")}`;
  const hit = memoHit(_prod, key, TTL);
  if (hit) return hit.v;
  const qk = q.toLowerCase(), run = _prodQ.get(qk);
  if (run && Date.now() - run.t < 120000 && urls.every((u) => run.u.has(u))) return run.p;
  const t0 = Date.now();
  const p = (async () => { try { return await productRun(q, urls, check, key, titles); } finally { speedAdd(SPEED.prod, Date.now() - t0); } })();
  _prodQ.set(qk, { t: t0, p, u: new Set(urls) });
  return p;
};
const LD_KINDS = { recipe: "recipe", movie: "film" };
const LDQ = new Lru(300);
export const ldFor = (q) => LDQ.get(String(q || "").toLowerCase()) || null;
// Round 5 recipes (SPEC.md Category cards 11): an "x recipe" search compares recipes, not one recipe's facts: up to 3
// of the top pages' own Recipe data, in the results' order, each with at least a rating, time or calories. Under 2
// there is nothing to compare: no card. Every such search counted in WHY.rcp (kill signal: < 70% give a list).
export const recipeRow = (d, u, drinkQ) => {
  if (!d || d.kind !== "recipe" || !d.title) return null;
  if (d.drink || drinkQ) { // a drink leads with what goes in (amounts kept) and one line of method; no time, serves or rating
    const ing = ((d.lists || []).find((l) => l.label === "ingredients") || { items: [] }).items.slice(0, 8).map((x) => String(x).slice(0, 80));
    const st = ((d.lists || []).find((l) => l.label === "steps") || { items: [] }).items[0] || "";
    const m = (/^.*?[.!?](?=\s|$)/.exec(st) || [st])[0].slice(0, 160);
    return ing.length >= 2 ? { n: d.title.slice(0, 120), u, drink: 1, i: ing, m } : null;
  }
  const f = Object.fromEntries(d.facts);
  return f.Rating || f["Total time"] || f.Calories ? { n: d.title.slice(0, 120), u, r: f.Rating || "", t: f["Total time"] || "", c: f.Calories || "" } : null;
};
export const recipeList = (rows) => { const list = rows.filter(Boolean).slice(0, 3); return list.length >= (list.some((x) => x.drink) ? 1 : 2) ? { kind: "recipes", list } : null; };
const RST = { n: 0, ok: 0 };
// Round 5 films (SPEC.md Category cards 13): the film card's "Ratings" fact "8.1 IMDb · 93% RT · 74 Metacritic", each
// number off that site's own result page (its Movie/TVSeries aggregateRating, shown as the site shows it: IMDb /10, RT %,
// Metacritic /100). A site not in the results, blocked or without the data drops out of the line; none = no fact.
const FILM_SITES = [["imdb.com", "IMDb", ""], ["rottentomatoes.com", "RT", "%"], ["metacritic.com", "Metacritic", ""]];
export const filmRating = (html, host) => {
  const site = FILM_SITES.find(([d]) => host === d || host.endsWith(`.${d}`));
  if (!site) return null;
  for (const o of ldObjects(html)) {
    if (!ldTypes(o).some((t) => t === "Movie" || t === "TVSeries")) continue;
    const a = ld1(o.aggregateRating), v = a && Number(a.ratingValue);
    if (v > 0 && v <= 100) return { s: site[1], t: `${+v.toFixed(1)}${site[2]} ${site[1]}` };
  }
  return null;
};
export const filmRatings = (rows) => { const seen = new Set(), out = []; for (const r of rows) if (r && !seen.has(r.s)) { seen.add(r.s); out.push(r.t); } return out.join(" · "); };
const FST = { n: 0, ok: 0 };
const productRun = async (q, urls, check, key, titles = []) => {
  const lds = [], rcs = [], frs = [], rcp = /\brecipes?\b/i.test(q);
  const all = urls.map((u, i) => ({ u, t: titles[i] || "", h: hostOf(u) })).filter((x) => x.h);
  const us = all.filter((x) => !hostSkip(x.h)).slice(0, 6);
  let lost = us.length < Math.min(6, all.length);
  // hosts skipped before the last page read (their slot went to a later result), plus pages blocked below
  const lostH = all.slice(0, us.length ? all.indexOf(us[us.length - 1]) : all.length).filter((x) => !us.includes(x)).map((x) => x.h);
  const items = await Promise.all(us.map(async (x) => {
    const pg = await pageHtml(x.u, check, x.t).catch(() => null);
    if (pg && pg.blocked) { lost = true; lostH.push(x.h); return null; }
    const p = pg ? productFrom(pg.html, pg.url) : null;
    if (p) p.ru = x.u; // the result it came from (pg.url may be a redirect's end)
    if (p) { PROD_H.add(x.h); if (PROD_H.size > 2000) PROD_H.delete(PROD_H.values().next().value); }
    if (pg && pg.html) try { frs[us.indexOf(x)] = filmRating(pg.html, x.h); } catch {}
    if (pg && pg.html && (!p || rcp)) try { const d = qvFrom(pg.html, pg.url); if (rcp) rcs[us.indexOf(x)] = recipeRow(d, x.u, DRINK_RE.test(q)); if (!p && d && LD_KINDS[d.kind] && d.title && d.facts.length >= 2) lds[us.indexOf(x)] = { kind: d.kind, title: d.title, facts: d.facts.slice(0, 8), url: pg.url, ru: x.u }; } catch {}
    return p;
  }));
  // the first top page (in the results' order) whose JSON-LD names its kind (a recipe, film, book,
  // app, shop...) gives that kind's card, structured, with the results (no model): page/10 prodCard -> CT.ldGlance
  const ld = lds.find(Boolean) || null, many = rcp ? recipeList(rcs) : null;
  if (ld && ld.kind === "movie") {
    const rt = filmRatings(frs);
    if (rt) ld.facts.unshift(["Ratings", rt]);
    if (!probeKind(q)) { FST.n++; if (rt) FST.ok++; why("flm", `ratings ${FST.ok}/${FST.n} film cards${rt ? "" : ` · last: ${frs.filter(Boolean).length} of ${us.length} pages gave a rating`}`); }
  }
  LDQ.set(q.toLowerCase(), rcp ? many : ld);
  if (rcp && !probeKind(q)) { RST.n++; if (many) RST.ok++; why("rcp", `ok ${RST.ok}/${RST.n}${many ? "" : ` · last: ${rcs.filter(Boolean).length} of ${us.length} pages had recipe data`}`); }
  if (ld && !probeKind(q)) try { fillAdd("s", LD_KINDS[ld.kind], kindFacts(LD_KINDS[ld.kind], ld.facts.map(([k, v]) => ({ k, v })))); } catch {}
  const got = items.filter(Boolean);
  let v = null;
  if (got.length) {
    // The AI rates each product's name against the search (same reranker pass as everything else); without it, the
    // first page's product leads
    const j = await vis("/rank", { q, docs: got.map((p) => [p.brand, p.name].filter(Boolean).join(" ")) }, 2000);
    v = productMerge(got, j && Array.isArray(j.s) ? j.s : got.map((_, i) => -i));
  }
  // the page product cards count in the feed's fill too (kind "product page": which fields the pages gave)
  if (v && !probeKind(q)) try { fillAdd("s", "product page", [v.price && { k: "Price", v: 1 }, v.rating && { k: "Rating", v: 1 }, v.rel && { k: "Released", v: 1 }, v.brand && { k: "Made by", v: 1 }, ...v.specs.map((x) => ({ k: x[0], v: 1 }))].filter(Boolean)); } catch {}
  const two = !!v && (v.price ? 1 : 0) + (v.rating ? 1 : 0) + v.specs.length + (v.rel ? 1 : 0) >= 2;
  const pk = probeKind(q), C = pk === "probe" ? PBP : PB;
  if (pk === "self") {} else if (lost) {
    C.prod++; if (two) C.prod2++;
    if (v || lostH.some((h) => PROD_H.has(h))) { C.prodP++; if (two) C.prodP2++; }
  } else if (v) { C.base++; if (two) C.base2++; }
  ctrSave();
  memoPut(_prod, key, v, TTL);
  return v;
};

// Inline stars + time for first-screen recipe/review results (spec 11): "4.8 ★ · 45 min" from the same quick view.
// Asked by the page after the results are drawn, kept by the page for the next visit (never inserted late).
// Sites that block servers are skipped (hostBlocked above: memory only since v196, was qv-domains.json on disk).
export const starLine = (v) => {
  if (!v) return "";
  const f = Object.fromEntries(v.facts);
  const r = f.Rating ? f.Rating.replace(/\s*\(.*\)$/, "") : "";
  return [r, v.kind === "recipe" ? f["Total time"] || "" : ""].filter(Boolean).join(" · ");
};
export const starsFor = async (urls, check = publicUrl) => {
  const out = {};
  await Promise.all([...new Set(urls)].slice(0, 6).map(async (u) => {
    if (hostSkip(hostOf(u))) return; // qvFor marks blocks itself
    const v = await qvFor(u, check);
    const line = starLine(v);
    if (line) out[u] = line;
  }));
  return out;
};


// ===== Glance card source for software: a top result that IS a repo (packages and papers were cut) =====
// The top results decide (the search is about that thing when its own page ranks there); one API call each, cached
// like every card. -> {name, what, facts: [{k, v}], act: {t, u}, src: {t, u}} or null
export const srcKind = (u) => {
  let x; try { x = new URL(u); } catch { return null; }
  const h = x.hostname.replace(/^www\./, "").toLowerCase(), p = x.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  if (h === "github.com" && p.length >= 2 && !/^(?:orgs|topics|search|features|marketplace|sponsors|settings|about|collections|trending|login|enterprise)$/.test(p[0])) return { kind: "github", id: `${p[0]}/${p[1].replace(/\.git$/, "")}` };
  return null;
};
const ago = (t, now = Date.now()) => { const d = Math.max(0, (now - Date.parse(t)) / 86400000); return !Number.isFinite(d) ? "" : d < 1 ? "today" : d < 2 ? "yesterday" : d < 60 ? `${Math.round(d)} days ago` : d < 730 ? `${Math.round(d / 30.4)} months ago` : `${Math.round(d / 365)} years ago`; };
const num = (n) => Number(n).toLocaleString("en-US");
export const srcCard = (kind, id, j, extra = {}, now = Date.now()) => {
  if (!j) return null;
  const F = (k, v) => (v || v === 0 ? [{ k, v: String(v) }] : []);
  if (kind === "github" && j.full_name) return { name: j.full_name, what: j.description || "GitHub repository", facts: [...F("Stars", Number.isFinite(j.stargazers_count) && num(j.stargazers_count)), ...F("Last update", j.pushed_at && ago(j.pushed_at, now)), ...F("Language", j.language), ...F("License", j.license && j.license.spdx_id !== "NOASSERTION" && j.license.spdx_id)].concat(j.archived ? [{ k: "Status", v: "Archived" }] : []), act: { t: "Open repo", u: j.html_url }, src: { t: "GitHub", u: j.html_url } };
  return null;
};
const _src = new Lru(300);
export const srcFor = async (urls) => {
  // Only when the top result itself is a repo/package/paper: then that is what the search is about. When another page
  // ranks first (the product's own site for "tailscale"), the search is about that, not its code (the
  // tailscale/tailscale repo card showed for a plain "tailscale")
  const hit = srcKind(urls[0] || "");
  if (!hit) return null;
  const key = `${hit.kind}\n${hit.id.toLowerCase()}`, c = memoHit(_src, key, TTL);
  if (c) return c.v;
  const get = async (u, h = {}) => { const r = await net(u, { timeout: 3000, max: 1_000_000, accept: "application/json", headers: { ...WD_UA, ...h } }).catch(() => null); try { return r && r.status === 200 ? JSON.parse(r.text) : null; } catch { return null; } };
  let v = null;
  if (hit.kind === "github") v = srcCard("github", hit.id, await get(`https://api.github.com/repos/${hit.id}`, { Accept: "application/vnd.github+json" }));
  else return null;
  memoPut(_src, key, v, TTL);
  return v;
};
