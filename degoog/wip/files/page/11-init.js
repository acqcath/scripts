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
