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
    try { const u = new URL(location.href); u.searchParams.set("q", q); u.searchParams.delete("page"); location.href = u.pathname + u.search; } catch { location.href = `?q=${encodeURIComponent(q)}`; }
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

