const FLAG_NOTE_MAX = 20000; // only an accident guard: a long note never sends itself at the end
// ----- page/06-flag.js: ⚑ Report box -----
// ⚑ at the right end of the tab row (phone and PC): "What's wrong? (optional)" + Save keeps the search, your note and
// its top 10 results on your server. Nothing else shows (no count, no send link): the PC's watcher sends it to the
// Report session as soon as it's saved. Anything about the box itself goes in the same box.
// The whole results page in order, one short line per block, as it reads on screen (a report about something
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
// the full text of each top box (#at-a-glance child) as drawn, and what the page was handed for this search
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
  // Why the page looks the way it does (a report couldn't say whether the engines got a rewritten search, or
  // why there was no AI spot): the search the engines were given when the typo fixer changed it, the AI spot's
  // decision, how many results the reranker scored, whether a glance card's data came, boxes taken out as empty
  const why = {};
  try {
    const key = searchId(), fx = ready("fix", key);
    if (fx) { if (fx.fix) why.searched = fx.fix; if (fx.dym) why.dym = fx.dym; if (fx.via) why.fixVia = fx.via; } else why.fix = fx === null ? "none" : "not in hand";
    why.ai = { on: !!AI_ON.on, wanted: !!aiVal, gate: ready("aiwg", searchId()) ?? "late" };
    const rows = [...document.querySelectorAll("#results-list > .result-item")];
    why.scored = `${rows.filter((r) => typeof info(r)?.ai === "number").length}/${rows.length}`;
    const kd = ready("kp", key); why.kp = kd === undefined ? "not in hand" : kd && kd.kp ? (kd.kp.title ? "card" : "meanings only") : "none";
    const gh = [...document.querySelectorAll("[data-ct-ghost]")].map((e) => e.className || e.id || e.tagName).slice(0, 5); if (gh.length) why.empty = gh;
  } catch {}
  return { ver: typeof CT_VER === "string" ? CT_VER : "", vw: innerWidth, vh: innerHeight, dpr: devicePixelRatio, phone: PHONE.matches, load, boxes, passes, batches: BATCHES, why };
};
// ===== Layout snapshot: what the screen showed, as text, and anything that looks broken (any device) =====
// As text (the picture, drawn by the page itself, is further down: shotTake): every visible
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
// ===== Interaction log: the last 15 s of what happened, sent with each ⚑ as `log`, so a phone bug can be
// replayed headless (test/headless/replay.cjs) instead of described. Passive listeners that only push a few numbers
// (no layout reads, except on a tap); cleared when a new search starts. Entries: [ms, kind, ...]:
// vv h top (visible area) | sc y (page scroll) | f / b name (focus / blur) | d x y name near (finger down; near = the
// tappable thing within 16 px when the finger missed one) | c name (click) | m name top h (a plugin element moved or
// changed size) | x v name dy dh (layout shift) | e text (page error) | p name (the browser took the finger for a pan or
// swipe: pointercancel) | hs name x (a box scrolled sideways, e.g. the meanings row) | k name (typing in a field). `base` = the visible area and scroll at the window's start.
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
  // a swipe on a sideways-scrolling row (the meanings row) is a pan, not a tap: logged, so it never reads as
  // "tap did nothing" or "tap missed" (element scrolls don't reach the window's scroll listener)
  addEventListener("pointercancel", (e) => recPush("p", snapName(e.target)), P);
  let hsAt = 0;
  document.addEventListener("scroll", (e) => { const t = e.target; if (!t || t === document || t.nodeType !== 1) return; const n = performance.now(); if (n - hsAt < 150) return; hsAt = n; recPush("hs", snapName(t), Math.round(t.scrollLeft || 0)); }, P);
  addEventListener("focusin", (e) => recPush("f", snapName(e.target)), P);
  // k name: typing in a field (what makes a scroll "while typing"); at most one entry per 250 ms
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
// Bugs read off the log: the page scrolled while the note was being typed, a tap that did nothing or landed
// on something else than where the finger went down, a tap just beside a button, the gap under the tabs jumping
const TAPRE = /^(button|a|label|summary)(?=[#.]|$)/;
const recBugs = (ev, base, end) => {
  const out = [];
  let typing = "", keyAt = -1e9, y = base && base.sc ? base.sc[0] : 0;
  for (let i = 0; i < ev.length; i++) {
    const [t, k, a, b, c, d] = ev[i];
    // "while typing" = within 1.5 s of a key/input in the focused field; a wheel or finger scroll with the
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
    // the inside of a closed <details> (People also ask answers waiting in their rows) is not drawn, though it has a box
    const dt = e.closest("details"); if (dt && !dt.open && !e.closest("summary") && e !== dt) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
    if (!seenRect(e, r)) continue; // scrolled out of a sideways row (tiles "at x -72") isn't on screen
    const cs = getComputedStyle(e);
    if (cs.visibility === "hidden" || +cs.opacity === 0) continue;
    // (f): a screen-reader-only label (1x1 box, clipped on purpose) is not drawn, so not "cut off"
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
    // only the drawn part counts (a value clipped with "…" by an overflow-hidden ancestor has a wider box)
    const ra = seenRect(a, ra0), rb = seenRect(b, rb0);
    if (!ra || !rb) continue;
    const ix = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), iy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (!(ix > 4 && iy > 4 && ix * iy > 0.25 * Math.min(ra.width * ra.height, rb.width * rb.height))) continue;
    // two inline runs of one paragraph (a snippet's two sentences) share a line, so their outer boxes cross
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
    ua: navigator.userAgent.slice(0, 160), gap, bugs: [...new Set(bugs)].slice(0, 30), errors: SNAP_ERR.slice(-10), shifts: shifts.slice(-8), items: lines };
};
// ===== Picture of the screen: every ⚑ carries what the screen showed, drawn by the page =====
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
// The click that follows a tap the box handled on pointerdown is eaten wherever it lands (Send closes the box
// on pointerdown, so its click hit the page under the finger, e.g. a result link; found by the headless replay)
let flagEat = -1e9;
document.addEventListener("click", (e) => { if (performance.now() - flagEat < 600) { flagEat = -1e9; e.preventDefault(); e.stopPropagation(); } }, true);
const curType = () => { try { return new URL(location.href).searchParams.get("type") || tabNow || "web"; } catch { return tabNow || "web"; } };
const FLAG_DRAFT = "ct-flagdraft";
const flagBox = (btn) => {
  let box = document.getElementById("ct-flagbox");
  // A floating card (popover under the ⚑ on PC, bottom sheet on phone): never pushes the results down
  // The draft (note + chosen chips) outlives closing the box: kept for this search in this browser tab only
  // (sessionStorage, keyed by the search, so every degoog tab of the same search shares it), gone once sent
  let keep = () => {};
  const close = () => {
    try { keep(); } catch {}
    const cur = document.getElementById("ct-flagbox"); if (cur && cur.parentNode) cur.parentNode.removeChild(cur); document.removeEventListener("click", outside, true); document.removeEventListener("pointerdown", outDown, true);
    btn.setAttribute("aria-expanded", "false"); removeEventListener("keydown", esc); removeEventListener("resize", place); removeEventListener("scroll", place);
    if (vv) { vv.removeEventListener("resize", place); vv.removeEventListener("scroll", place); }
    document.removeEventListener("touchmove", still, { capture: true }); document.removeEventListener("visibilitychange", appBack); removeEventListener("pageshow", appBack); if (rafId) cancelAnimationFrame(rafId); rafId = 0;
    document.documentElement.classList.remove("ct-typing");
  };
  // While the note is being typed (phone): the page doesn't scroll (only the note itself, when it's longer than its
  // box), and the sheet is kept on the keyboard every frame (Safari moves the visible area after the focus event)
  let rafId = 0;
  const typing = () => document.activeElement === t;
  const still = (e) => { if (!typing()) return; if (e.target === t && t.scrollHeight > t.clientHeight) return; e.preventDefault(); };
  const follow = () => { place(); rafId = typing() ? requestAnimationFrame(follow) : 0; };
  const esc = (e) => { if (e.key === "Escape") { close(); btn.focus(); } };
  // Leaving Safari for another app and coming back (the sheet came back half in typing mode, the page hidden or
  // shifted): leaving puts the keyboard away cleanly, and coming back lays the sheet out again from what's on screen.
  // Declared with the other handlers, before anything can call close() (close() read it too early and threw)
  const appBack = () => { if (document.visibilityState === "hidden") { if (typing()) t.blur(); } else { place(); setTimeout(place, 300); } };
  const vv = window.visualViewport;
  // A tap outside while typing only puts the keyboard away (the box stays); otherwise it closes the box
  // A tap outside the box while typing is the keyboard's Done: handled where the finger goes down, so the
  // keyboard goes away at once and nothing under the finger (a link, a result) reacts; the box stays open
  // With a mouse there is no keyboard to put away (the note has focus from the start on a PC). A tap or click outside
  // (not the keyboard's Done) closes the box, and when nothing is typed or picked it also does what it was aimed at (a
  // result, a picture: before, it only closed the box or took the focus off the note; found by the controls check)
  let downType = "";
  const outDown = (e) => { const b = document.getElementById("ct-flagbox"); if (!b || e.target.closest?.("#ct-flagbox")) return; downType = e.pointerType || ""; if (!typing() || downType === "mouse") return; e.preventDefault(); t.blur(); flagEat = performance.now(); };
  const outside = (e) => {
    const b = document.getElementById("ct-flagbox"); if (!b || e.target.closest?.("#ct-flagbox") || btn.contains(e.target)) return;
    const mouse = downType === "mouse"; downType = "";
    if (!mouse && typing()) { e.preventDefault(); e.stopPropagation(); t.blur(); return; }
    if (t.value.trim() || flagPicked(chips)) { e.preventDefault(); e.stopPropagation(); } // a half-written report: the tap only closes it (the draft is kept)
    close();
  };
  const place = () => {
    const b = document.getElementById("ct-flagbox");
    if (!b) return;
    // Phone sheet: pinned to the part of the screen that's actually visible (visualViewport), so an open keyboard,
    // the browser's bars or iOS scrolling the page for the focused box never leave a gap or hide part of it
    if (TOUCH.matches) {
      b.style.left = "";
      // Typing: the sheet becomes the whole visible area (from the top of what you see down to the keyboard), and its
      // colour covers everything around it, so no results show between Send and the keyboard or by Safari's bar
      //. Not typing: plain CSS bottom: 0, so it stays glued to the bottom while Safari's bars move, with no
      // script lagging behind (it trailed while scrolling).
      const kb = !!vv && typing();
      b.classList.toggle("ct-kb", kb);
      // and the page itself is hidden while typing (kept in place, so nothing moves): Safari shows the page through its
      // address bar and the keyboard's bar below the visible area, where no element of ours can paint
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
  // one optional choice, what kind of problem it is (tap the picked one again = none = everything goes)
  const chips = mk("div", "ct-flag-cats", "");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", "What kind of problem? (optional)");
  for (const [id, name] of CT.FLAG_KINDS) {
    const c = mk("button", "ct-flag-cat", name);
    c.type = "button"; c.dataset.kind = id; c.setAttribute("aria-pressed", "false");
    c.addEventListener("click", () => flagPick(chips, c.getAttribute("aria-pressed") === "true" ? "" : id));
    chips.append(c);
  }
  // Fix now = sent to Claude at once; off (the default) = it waits for the control chat, no Claude run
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
  // Typing on the phone: every button in the box works on the first tap (a category or × first only
  // put the keyboard away, then needed a second tap). The tap keeps the note focused, so nothing moves under the
  // finger: Send sends, a kind pill or Fix now is set with the keyboard still up, × closes. A tap on the box's empty space
  // only puts the keyboard away.
  box.addEventListener("pointerdown", (e) => {
    // a tap just outside the note (its edge, the gap around it) goes to the note (a tap 3 px under it was lost)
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
  // no version text in the row: the report carries it (ctx.ver)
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
    // Gone the moment Send is tapped; sent in the background from the outbox below, which holds on to it
    // until degoog answers. The box only comes back if degoog refuses it. The pictures follow once drawn.
    sent = true; t.blur(); close();
    outAdd("flag", body); outFlush();
    if (pics) shotSend(cid, [shot0, shot1]);
  });
  // No overlay: the results stay scrollable behind the box (a report is about them). A tap outside only closes the
  // box; it doesn't also follow a link, so a half-typed note isn't lost by accident.
  document.body.append(box); recBox(box);
  // only while this box is still up: one closed in the same turn (sent at once) left them on for good, acting on later boxes
  setTimeout(() => { if (!box.isConnected) return; document.addEventListener("click", outside, true); document.addEventListener("pointerdown", outDown, true); });
  place();
  addEventListener("keydown", esc); addEventListener("resize", place); addEventListener("scroll", place, { passive: true });
  document.addEventListener("touchmove", still, { capture: true, passive: false });
  document.addEventListener("visibilitychange", appBack);
  addEventListener("pageshow", appBack);
  // Safari scrolls the page under the sheet while typing (60 px per line): it goes back where it was when the
  // keyboard goes away, so the report never moves your results
  let keepY = null;
  t.addEventListener("focus", () => { if (TOUCH.matches) { if (keepY === null) keepY = scrollY; if (!rafId) follow(); } });
  t.addEventListener("blur", () => { if (keepY !== null) { const y = keepY; keepY = null; setTimeout(() => scrollTo(0, y), 60); } });
  t.addEventListener("blur", () => setTimeout(place, 50));
  if (vv) { vv.addEventListener("resize", place); vv.addEventListener("scroll", place); }
  if (!TOUCH.matches) t.focus();
};
// A refused report is never lost: on its own search the box comes back with it, elsewhere it waits as that draft
// ⚑ kind pills: at most one pressed; flagPick presses one ("" = none), flagPicked reads it ("" = none),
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
// ===== Outbox: what you sent never fails because degoog is restarting for an update =====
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
  // and both are centred on the logo's row, like the PC header lines them up with the search bar (they sat at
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
