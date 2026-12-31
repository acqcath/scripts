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
// real width, thumbnail, row heights and gaps). Images: the real grid's own CSS and columns with ONE fixed pattern of
// mixed heights (IMPAT) and the title/site lines under each: the same at the first paint, while loading and as the
// frames of pictures still on their way, so nothing changes until a picture itself arrives (⚑ 1798691289416, Alex:
// "whys there two loading screens now. goes from tall to short to variable"; the shapes used to follow the last search's).
const IMPAT = [1, 1.68, 1.05, 0.75, 1.3, 1, 0.8, 1.45]; // height / width
const imPat = (c, r) => IMPAT[(c + 2 * r) % IMPAT.length]; // column, row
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
  if (list.querySelector(".image-card")) { sk0Learn(); skelFor = key; return; }
  const rows = [...list.children].filter((e) => e.classList.contains("result-item") && e.style.display !== "none" && !e.classList.contains("ct-grouped"));
  if (rows.length < 3) return;
  skelFor = key;
  idle(() => {
    if (searchId() !== key) return;
    const w = list.clientWidth;
    if (!w) return;
    const lt = list.getBoundingClientRect().top, picks = rows.slice(0, 6), shapes = [];
    for (let i = 0; i < picks.length; i++) {
      const s = skelShape(picks[i]), nx = picks[i + 1];
      s.gap = nx ? Math.max(0, Math.round(restRect(nx).top - restRect(picks[i]).bottom)) : 0;
      if (i === 0) s.top = Math.round(restRect(picks[0]).top - lt);
      shapes.push(s);
    }
    skelPut(skelKey(w), { rows: shapes });
    sk0Learn(shapes);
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
// The copy and the placeholder that replaces it are the same picture (⚑ 1798691289416): b = the boxes with no pill row
// above, h = the pill row's height; both follow the last finished search (sk0Learn, the moment its rows are kept), and
// the placeholder that takes over from a copy keeps the copy's room instead of guessing anew (SKC).
const SK0 = "ct-skel1";
try { localStorage.removeItem("ct-skel0"); } catch {} // up to v601: boxes of an older search
const sk0All = () => { try { return JSON.parse(localStorage.getItem(SK0) || "{}") || {}; } catch { return {}; } };
const pillH = () => { const r = document.querySelector("#results-main > .ct-mean, #results-list > .ct-mean"); return r && r.getClientRects().length ? r.getBoundingClientRect().height + (parseFloat(getComputedStyle(r).marginBottom) || 0) : 0; };
let SKC = null; // { key, h }: this search's loading screen took over from a copy
const sk0Learn = (rows) => {
  const all = sk0All(), e = all[sk0Key()];
  if (!e) return;
  e.h = pillH();
  if (rows && e.x != null) {
    e.b = [];
    let y = e.y + (rows[0].top || 0);
    for (let i = 0; y < innerHeight * 1.2 && i < 30 && e.b.length < 160; i++) {
      const s = rows[i % rows.length];
      for (const b of s.b) e.b.push([Math.round((e.x + b[0]) * 10) / 10, Math.round((y + b[1]) * 10) / 10, b[2], b[3], b[4]]);
      y += s.h + s.gap;
    }
  }
  try { localStorage.setItem(SK0, JSON.stringify(all)); } catch {}
};
const sk0Key = () => `${curType()}|${PHONE.matches ? "p" : "d"}|${innerWidth}`; // the exact window width: boxes are where they sat
const sk0Drop = () => document.getElementById("ct-sk0")?.remove();
// Read where it settled (what's above the list, e.g. the tab row's Tools fields or the top box's lines, comes in the
// same moments): in the frame it's drawn and again 250 ms on, the later read winning
const sk0Rec = (g) => { requestAnimationFrame(() => sk0Put(g)); setTimeout(() => sk0Put(g), 250); };
const sk0Put = (g) => {
  if (!g.isConnected || !g.dataset.ctSkel) return;
  const out = [], H = innerHeight * 1.2, h = pillH(), gr = g.getBoundingClientRect();
  for (const e of g.querySelectorAll(".ct-skb, .ct-skb-in, .ct-skt")) {
    const r = e.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.top > H) continue;
    out.push([r.left + scrollX, r.top + scrollY - h, r.width, r.height, Math.min(r.height / 2, parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0)].map((v) => Math.round(v * 10) / 10));
    if (out.length >= 160) break;
  }
  if (out.length < 3) return;
  const all = sk0All(), k = sk0Key();
  delete all[k];
  all[k] = { b: out, h, x: gr.left + scrollX, y: gr.top + scrollY - h };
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
    if (document.getElementById("ct-sk0")) SKC = { key: searchId(), h: (sk0All()[sk0Key()] || {}).h || 0 };
    sk0Drop();
    const w = g.clientWidth || document.getElementById("results-list")?.clientWidth || innerWidth;
    if (g.classList.contains("skeleton-image-grid")) {
      // Task 304 (Alex 2026-12-27: "sometimes images load in as four column rather than 2 on phone initially"; before:
      // v237, ⚑ 1797708068601): the count of columns is never picked here. The tiles carry degoog's most (6) and the
      // grid's own CSS (custom.css, ct-img) shows as many as the pictures will have at the width the list has right
      // now; degoog's grid reads the same rules (inline.js). A width read here could be an early ~980 px iPhone layout,
      // a hidden tab or a page that narrows later, and nothing would put it right afterwards.
      const cols = 6;
      const per = Math.max(3, Math.ceil(((innerHeight * 1.2) / (Math.min(w, innerWidth || w) / cols)) / (IMPAT.reduce((a, b) => a + b, 0) / IMPAT.length)));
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
          th.style.aspectRatio = `1 / ${imPat(c, r)}`;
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
    const t = skelGet()[skelKey(w)], rowsOf = t && t.rows && t.rows.length ? t.rows : skelDefRows(w);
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
    const top = more ? 0 : predTop(rowsOf[0].top || 0, SKC && SKC.key === searchId());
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
const predTop = (last, keep) => {
  const q = curQ(), cls = CT.predClass(q), h = predGet()[predK(cls)] || {};
  const t = CT.predPick(h.top, 4), m = CT.predPick(h.m), b = CT.predPick(h.b), bh = CT.predPick(h.bh, 8);
  const tops = Array.isArray(h.top) ? h.top.filter((x) => typeof x === "number") : [];
  const top = keep ? last : t != null ? t : tops.length >= CT.PRED_MIN ? Math.min(...tops) : last;
  predNote({ top, pt: t != null && !keep ? 1 : 0, pm: m, pb: b, pbh: bh });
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
// loading tile's shape (IMPAT), shimmering. When the picture arrives
// the tile takes its true shape (v269: on screen too; the frame lasts only until the picture loads).
const frameAR = (el) => { // the loading tile's own shape at the same place in the grid
  const col = el.closest(".image-column");
  if (!col) return `1 / ${imPat(0, +el.dataset.idx || 0)}`;
  let r = 0;
  for (let x = el.previousElementSibling; x; x = x.previousElementSibling) if (x.style.display !== "none") r++;
  return `1 / ${imPat([...col.parentElement.children].indexOf(col), r)}`;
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
  if (wrap) { wrap.classList.add("ct-frame"); wrap.style.setProperty("--ct-ar", frameAR(el)); }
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

