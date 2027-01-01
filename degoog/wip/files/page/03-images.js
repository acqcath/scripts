// ----- page/03-images.js: image AI, media folds, image preview + related strip, result cards -----
// Relevance on the Images and Videos tabs too (same one rule as Web, on the title and site): an image or video with
// none of the search's words and not on the topic the related ones share goes behind "N unrelated images ⌄" /
// "N unrelated videos ⌄" at the end ("graphic" in a search doesn't bring porn in). Decided before paint, a batch at a time.
// ===== Image AI (ct-vision on the PC's GPU, through this plugin's server) =====
// Each picture gets a 0..1 "shows the search" score from SigLIP 2. Pictures far below this page's typical score fold
// (a dick under "kalimba" folds even when its title says kalimba); pictures the words rule folded but the AI sees as
// on-topic come back. Cards wait for their score (at most 0.9 s: only the picture's placeholder shows, no title) before they show; the
// score decides only for cards still waiting, never moves one already shown.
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
// Web's Images row: a picture the AI already judged off-topic is never drawn (page/08). (1796781129661:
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
      // only a card still waiting decides: one already on screen never leaves or comes back (shown pictures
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
  // words say little: the image AI decides this one (visApply, CT.mediaWeakFold); no AI = it stays
  if (!qIdent && CT.mediaWeak(qWords, text, tw)) el.dataset.ctWeak = "1";
  if (CT.related(qWords, qIdent, text, 0, 99)) {
    // names the search but the answer AI puts its page at or below the fold line: decided per batch, or per search once cards passed (mediaFold)
    if (ai && !aiAbout(ai.p)) { (R.qa || (R.qa = [])).push([el, r]); el.style.display = "none"; el.dataset.ctUnrel = "1"; return; }
    R.rel.push(r); return;
  }
  // a title sharing only the question's frame ("Why - YouTube" on "why is it called <product>") leaves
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
  // more than half of this batch's scored cards below the line: the line doesn't fit here, they stay; unless earlier
  // cards of this search passed (task 372: the rule is per search, not per batch): then the batch is filler and folds
  // (R.seen: the cards that had passed when the last batch was judged; this batch's own don't count)
  if (qa.length && (qa.length * 2 <= bn || (R.seen || 0) >= 2)) out.push(...qa.map(([el]) => el));
  else for (const [el, r] of qa) { el.style.display = ""; delete el.dataset.ctUnrel; R.rel.push(r); }
  const same = CT.topicOf(R.rel, qWords);
  for (const [el, r] of R.q.splice(0)) { if (same(r)) { el.style.display = ""; delete el.dataset.ctUnrel; } else out.push(el); }
  R.seen = R.rel.length;
  if (out.length) mediaFoldAdd(kind, out);
};
// the folded pictures/videos (off-topic, duplicates) wait hidden in place; ONE row after the grid offers them,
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
// Videos (asked to stack similar videos, v118 changed nothing and dropped it; the user:
// "exact copies of the same video should be hidden ... related results should be stacked ... same website or same
// channel ... pick the best category"):
// - a copy of an earlier video is hidden for good: the same YouTube video under any address (its id, from the page
// address the results carried, else the thumbnail's), or the same title on the same site;
// - otherwise it stacks under the first earlier video of the most specific group it shares: the same channel (server
// oEmbed, __ctCHW), else a similar title (CT.vidSimilar). That first video gets "+N" on its picture; a tap shows the
// others right after it, in their order.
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
// Exact copies of an image ("same for all types of results"): the same picture (its original address) or the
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
  if (isImage && globalThis.__ctFALL === "web") imgToWeb(); // no picture anywhere: plain Web results
  if (!isImage) { const vs = vidStack(el, t ? t.textContent : text, host); if (!el.dataset.ctDup) vidLate(el); if (vs) { if (el.dataset.ctDup) mediaFoldAdd("video", [el], "d"); return; } mediaRel(el, "video", `https://${host}/ ${text}`, text); visQueue(el, "video"); return; }
  if (aiImg(host)) { el.style.display = "none"; el.dataset.ctAi = "1"; return; }
  if (imgDup(el, text)) { mediaFoldAdd("image", [el], "d"); return; }
  mediaRel(el, "image", `https://${host}/ ${text}`, text);
  visQueue(el);
  if (src && host !== raw && !src.querySelector(".ct-rsub")) src.textContent = host;
  if (t && host) {
    let out = cleanTitle(text, `https://${host}/`);
    // A Reddit card ((b)): the post's own words as the title, its community on the source line ("reddit.com ·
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
  // Never a card without a title when the picture has one (some cards showed only their site while the preview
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
  if (im instanceof HTMLImageElement && im.hasAttribute("onerror") && !im.closest(".image-card, .video-card") && /closest\(/.test(im.getAttribute("onerror"))) { im.removeAttribute("onerror"); im.onerror = null; } // degoog's inline handler hides this.closest('.image-card'): on a picture taken out of its card that is null and throws
  if (!(im instanceof HTMLImageElement) || !im.closest("#results-list, #at-a-glance, #media-preview-panel, .image-grid, .video-grid")) return;
  const src = im.getAttribute("src") || "";
  if (!/\/proxy\//.test(src)) return;
  const n = +(im.dataset.ctTry || 0);
  if (n >= 2) return; // out of tries: degoog's own step (fallback picture, else hide)
  const base = src.replace(/#ct\d+$/, "");
  // only "busy" is worth another try. degoog's "not found" (a site with no icon: it remembers the miss for
  // an hour) or a refused address is final, so asking again only repeats it (facebook.com's icon went 3-4 times a
  // search). Status from the browser's own request record; none there (Safari) = tried again as before.
  const st = (() => { try { const a = new URL(base, location.href).href; const x = performance.getEntriesByType("resource").filter((r) => r.name.split("#")[0] === a).pop(); return x && typeof x.responseStatus === "number" ? x.responseStatus : 0; } catch { return 0; } })();
  if (st >= 400 && st < 500 && st !== 408 && st !== 429) return;
  e.stopPropagation();
  im.dataset.ctTry = String(n + 1);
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
