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
  const fix = document.getElementById("ct-fix") || document.querySelector("#results-list .no-results"), tabs = document.getElementById("results-tabs");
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
  loadingNow(st.type, undefined, 0, q);
  return true;
};
// Task 344.6 (test/headless/controls.cjs presses every control): ONE "loading" for every press that starts a search
// (goSearch above, a tab, degoog's own search bar). degoog draws its placeholder after its own short waits: until then
// the old search's results and box would show under the new address. The same placeholder now, in the shape the tab
// draws (page/07 skel shapes it before the paint); degoog's replaces it. sg = SG at the press: a start degoog never takes
// (SG still the same after ms) puts back what was there, so a press degoog ignores never leaves only grey shapes.
const loadingNow = (type, sg, ms = 2500, q) => {
  const list = document.getElementById("results-list");
  if (!list || list.querySelector(".skeleton-results, .skeleton-image-grid")) return;
  const g = document.getElementById("at-a-glance"), was = [...list.childNodes], gw = g ? [...g.childNodes] : [], mw = document.querySelector(".ct-mean");
  if (g) g.replaceChildren();
  if (q != null) meanAt(q, type);
  const sk = document.createElement("div");
  sk.className = /images/.test(type || "") ? "skeleton-image-grid" : "skeleton-results";
  list.replaceChildren(sk);
  if (sg !== undefined) setTimeout(() => { if (SG === sg && list.firstChild === sk && sk.isConnected) { list.replaceChildren(...was); if (g) g.replaceChildren(...gw); if (mw && !mw.isConnected) meanDraw(mw); } }, ms);
};
// degoog's own search bar (its button, Enter): the same loading in the next frame
const barGo = () => { const i = document.getElementById("results-search-input"); if (i && i.value.trim()) loadingNow(curType(), SG, 2500, i.value.trim()); };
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

