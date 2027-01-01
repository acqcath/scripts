// Task 344.6 (Alex 2026-12-30: "can we make sure absolutely everything is unfieid via tests"; SPEC.md "Meanings, and
// loading"): EVERY control on the page, found by itself, pressed from a fresh page and watched frame by frame.
//   CT_CTRL=1 node test/headless/run.cjs <outdir>     (run.cjs hands over to this file; check.sh's render-controls)
// A stub degoog (its ids, header, the six tabs, its short wait before its own placeholder, back/forward through popstate)
// with the built page script, a slowed network (CT_NET ms per /api/search) and made-up answers: a search with the pill
// row, one without, one of each kind of top box, at 390 (touch phone) and 1280. On each page every visible link, button,
// field and pressable thing (a pointer cursor) is listed; no hand-kept list, so a control added later is pressed too.
// Kind = tag + classes (state classes dropped) + role + where a link goes; one of each kind per tab, case and width.
// What a press DID sorts it (never its name):
//   search  = another search (the address changes, results are asked)   -> rules 1-5
//   leaves  = a page of another site / another of degoog's pages        -> rules 1 (the browser's loading shows it), 2, 5
//   reload  = the same page loaded again                                -> rule 2 fails unless written in EXCUSE below
//   menu    = something new opened (aria-expanded, new boxes)           -> rules 1, 2, 5
//   self    = only the control itself changed (copy, timer, toggle)     -> rules 1, 2, 5
//   field   = a text field took the typing                              -> rules 1, 2, 5
//   nothing = no visible change at all                                  -> rule 1 fails
// Rules: 1 the pressed control (or what it opened) looks different in the next frame. 2 nothing above the area it changes
// (search: the bar, the tabs, the Tools form, the pill row; else: everything above the control) moves, vanishes or is
// drawn again, in any frame. 3 (search) every frame the area below shows the loading shapes or the new results, never
// nothing and never the old search's. 4 (search) browser back shows what was there before, with no new request.
// 5 every kind does the same thing on every tab and at both widths.
// CT_CTRL_PAGE=<file> runs another build of the page script (test/check_control.sh breaks each rule on purpose).
// Exit 1 on any failure; each control is printed with pass or the rules it broke.
const fs = require("fs"), path = require("path");
const W = path.join(__dirname, "..", "..");
const { render, ctx } = require("../render.js");
const CODE = fs.readFileSync(process.env.CT_CTRL_PAGE || path.join(W, "files/ct-page.js"), "utf8");
const CSS = fs.readFileSync(path.join(W, "files/custom.css"), "utf8") + (process.env.CT_CTRL_XCSS || ""); // CT_CTRL_XCSS: rules added after ours (a test makes one control small on purpose)
const PSL = fs.readFileSync(path.join(W, "psl.enc"), "utf8").trim();
const TPL = fs.readFileSync(path.join(W, "test/fixtures/result.html"), "utf8");
const IMG = fs.readFileSync(path.join(W, "test/fixtures/image-card.html"), "utf8");
const HDR = fs.readFileSync(path.join(W, "test/fixtures/header.html"), "utf8");
const PVT = fs.readFileSync(path.join(W, "test/fixtures/media-preview.html"), "utf8"); // degoog's own preview panel template (search-templates/media-preview.html)
const NET = Number(process.env.CT_NET || 400), DG_MS = 150, PAR = Number(process.env.CT_PAR || 6);
// Written exceptions (kind or category -> why). Nothing else may break a rule.
const EXCUSE = {
  // "Search instead" keeps the words as typed: its address carries ct_keep, which degoog's own search start drops, so it
  // is a real page load (SPEC.md "Meanings, and loading": a real page change kept)
  reload: "a real page load by design: an address with a ct_ field (Search instead's ct_keep, Did you mean's ct_from)",
  // a tap that does nothing is tried once more as a long press (a fact's value copies on a long press, page/09l)
  longpress: "a long-press control: a tap does nothing by design",
};
// Task 371: the page wears degoog's own compiled theme CSS (as run.cjs does, task 363). Without it the gear had no size, so the
// report button (⚑, sized and placed from the gear) was 0 px high and off the screen at 320 and 390 px: never listed, never pressed.
// CT_CTRL_BASECSS=0 = the bare page as before (to count what it missed).
const BASECSS = process.env.CT_CTRL_BASECSS === "0" ? "" : require("zlib").gunzipSync(fs.readFileSync(path.join(W, "test/fixtures/degoog-theme.css.gz"))).toString("utf8");
const TABS = ["web", "images", "videos", "forums", "news", "science"];
const ALTS = [{ label: "Python", desc: "general-purpose programming language" }, { label: "Python", desc: "genus of reptiles" }, { label: "Pythonidae", desc: "family of snakes" }];
const DICT = { w: "ephemeral", ipa: "/ɪˈfɛm(ə)ɹəl/", au: "", syn: ["transient", "fleeting"], pos: [{ p: "Adjective", d: [{ t: "Lasting a short time.", ex: "Fame is ephemeral." }, { t: "Existing one day only.", ex: "" }, { t: "(botany) Short-lived.", ex: "" }] }, { p: "Noun", d: [{ t: "A short-lived thing.", ex: "" }] }] };
const GGB = { qid: "Q44440", title: "Golden Gate Bridge", name: "Golden Gate Bridge", type: "structure", desc: "suspension bridge in San Francisco, California, US", extract: "The Golden Gate Bridge is a suspension bridge spanning the Golden Gate strait.", facts: [{ k: "Location", v: "San Francisco" }, { k: "Height", v: "227 m (746 ft)" }, { k: "Opened", v: "May 27, 1937" }], hosts: ["site0-docs.com"], pk: ["place"], p18: true, photo: "/api/proxy/image?url=https%3A%2F%2Fupload.example.org%2Fp.jpg&sig=stub" };
const GLF = {
  python: { format: "software", name: "Python", type: "programming language", facts: [{ k: "Latest", v: "3.14.1" }, { k: "License", v: "PSF" }, { k: "First", v: "1991" }], cmd: "winget install Python.Python.3.14", sum: "A high-level general-purpose programming language." },
  "how to reset airpods": { format: "steps", name: "", type: "", facts: [], steps: ["Put both AirPods in the case, close the lid 30 seconds", "Open the lid; on the iPhone: Settings › Bluetooth › Forget This Device", "Hold the case button about 15 seconds until the light flashes white"], ctx: "About 1 minute" },
  "best mechanical keyboard": { format: "best", name: "Mechanical keyboards", type: "", facts: [], items: [{ t: "Keychron Q1 Max", note: "", n: 5 }, { t: "Logitech MX Mechanical", note: "office", n: 4 }, { t: "Wooting 80HE", note: "gaming", n: 3 }], of: 8 },
};
// [search, tabs]: the pill row (python) and no row (airpods) on every tab; each other kind of top box on Web
const CASES = (process.env.CT_CTRL_CASES ? process.env.CT_CTRL_CASES.split("|") : ["python", "how to reset airpods", "golden gate bridge", "best mechanical keyboard", "why is the sky blue", "ephemeral def", "synonyms for ephemeral", "5 mi in km", "pithon", "reset airpods reddit"])
  .map((q) => [q, /^(python|how to reset airpods)$/.test(q) ? (process.env.CT_CTRL_TABS ? process.env.CT_CTRL_TABS.split("|") : TABS) : ["web"]]);
const WIDTHS = process.env.CT_W ? process.env.CT_W.split("|").map(Number) : [320, 390, 1280];
const STUB_KIND = { "golden gate bridge": "The suspension bridge in San Francisco." };
const rows = (q, ty) => Array.from({ length: 12 }, (_, i) => ({ title: `${q} ${ty === "web" ? "" : ty + " "}result ${i}: ${["a guide", "the docs", "a forum thread", "the news", "a paper", "a video"][i % 6]} - Site ${i % 9}`,
  url: `https://www.site${i % 9}-${["docs", "blog", "wiki"][i % 3]}.com/${q.replace(/\W+/g, "-")}-${ty}-${i}`, snippet: `Answers about ${q}, number ${i}. Written for people who want the long version.${STUB_KIND[q] && i < 5 ? " " + STUB_KIND[q] : ""}`,
  publishedDate: i % 4 ? "" : "2026-10-0" + ((i % 9) + 1), sources: ["bing", "startpage"].slice(0, 1 + (i % 2)), ...(ty === "videos" || ty === "images" ? { thumbnail: `/thumb-${i}.png` } : {}) }));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const listHtml = (q, ty) => {
  const res = rows(q, ty);
  if (ty === "images") return res.map((r, i) => `<div class="image-card" data-idx="${i}">${render(IMG, { title: r.title, url: r.url, thumbnail_url: r.thumbnail, fallback_url: r.thumbnail, hostname: host(r.url) })}</div>`).join("");
  if (ty === "videos") return `<div class="video-grid">${res.map((r, i) => `<div class="video-card" data-idx="${i}"><div class="video-thumb-wrap"><img class="video-thumb" src="${r.thumbnail}"></div><span class="video-title">${r.title}</span><span class="video-source">${host(r.url)}</span></div>`).join("")}</div>`;
  return res.map((r, i) => render(TPL, ctx(r, i))).join("");
};
const bridgeFx = (route, q) => {
  q = q.toLowerCase().replace(/\s+site:\S+/g, "").trim();
  if (route === "kp") return /^python\b/.test(q) ? { kp: { alts: ALTS, at: Date.now() } } : q === "golden gate bridge" ? { kp: GGB } : null;
  if (route === "glance") return GLF[q] ? { a: GLF[q] } : null;
  if (route === "aiw" && /^why /.test(q)) return { t: "The sky looks blue because air scatters short blue light far more than red light.\n- Sunlight holds every colour\n- Blue is scattered about ten times more than red", d: 1, x: 0 };
  if (route === "dict" && /ephemeral/.test(q)) return { d: DICT };
  if (route === "fix" && q === "pithon") return { fix: "python", related: ["python tutorial", "python download"] };
  return null;
};
// degoog, as far as this check needs it: its search start waits a moment (commands, engines in hand), then clears the top
// box and puts its placeholder up, writes the address, asks, and draws the results; back/forward = popstate; tabs and the
// search button start a search the same way; the logo and the gear are links to its other pages
const FAKE = `
const sk = (ty) => ty === "images" ? '<div class="skeleton-image-grid">' + '<div class="skeleton-image"></div>'.repeat(8) + "</div>" : '<div class="skeleton-results">' + '<div class="skeleton-card"><div class="skeleton-line"></div><div class="skeleton-line"></div></div>'.repeat(5) + "</div>";
window.__dg = { n: 0 };
const search = async (q, type, push) => {
  const seq = ++window.__dg.n;
  await new Promise((z) => setTimeout(z, 30));
  if (seq !== window.__dg.n) return;
  document.querySelectorAll(".results-tab").forEach((t) => t.classList.toggle("active", t.dataset.type === type));
  const box = document.getElementById("results-search-input"); if (box) box.value = q;
  document.getElementById("at-a-glance").innerHTML = "";
  document.getElementById("results-list").innerHTML = sk(type);
  const url = "/search?q=" + encodeURIComponent(q) + (type === "web" ? "" : "&type=" + type);
  if (push !== null) history[push ? "pushState" : "replaceState"]({ degoog: true, query: q, type, page: 1 }, "", url);
  const r = await fetch("/api/search?q=" + encodeURIComponent(q) + "&type=" + type);
  const j = await r.json();
  if (seq !== window.__dg.n) return;
  document.getElementById("results-list").innerHTML = j.ctHtml;
};
// degoog's picture and video preview (client/modules/media/media.tsx openMediaPreview / closeMediaPreview, as far as this check
// needs it): a tap on a card fills the panel (title, link, Visit / Watch, Download, the "more" strip), marks the card selected and
// opens the panel; prev/next open the card before/after; close shuts it and clears the mark. The markup is degoog's own.
const PV = { idx: -1, sel: "" };
const pvOpen = (idx, sel) => {
  const panel = document.getElementById("media-preview-panel"), card = document.querySelector(sel + '[data-idx="' + idx + '"]');
  if (!panel || !card) return;
  if (!panel.hasChildNodes()) panel.innerHTML = ${JSON.stringify(PVT)};
  const vid = sel === ".video-card", im = card.querySelector("img"), src = im ? im.getAttribute("src") : "";
  const ti = (card.querySelector(".image-title, .video-title") || {}).textContent || "", host = (card.querySelector(".image-source, .video-source") || {}).textContent || "";
  const href = "https://" + host + "/";
  const pi = document.getElementById("media-preview-img"); pi.src = src; pi.style.display = "";
  document.getElementById("media-preview-domain").textContent = host;
  document.getElementById("media-preview-info").innerHTML = '<h3 class="media-preview-title"></h3><a class="media-preview-link" href="' + href + '">' + host + '</a><div class="media-preview-engines"><span class="result-engine-tag degoog-badge">bing</span></div><div class="media-preview-actions"><a class="degoog-btn degoog-btn--primary media-preview-visit" href="' + href + '">' + (vid ? "Watch" : "Visit") + "</a>" + (vid ? "" : '<a class="degoog-btn degoog-btn--secondary media-preview-download" href="' + src + '" download="image">Download</a>') + "</div>";
  document.querySelector("#media-preview-info .media-preview-title").textContent = ti;
  const more = document.getElementById("media-preview-more"); more.replaceChildren();
  const g = document.createElement("div"); g.className = "media-preview-more-grid";
  [...document.querySelectorAll(sel)].filter((c) => c !== card).slice(0, 15).forEach((c) => { const b = document.createElement("button"); b.type = "button"; b.className = "media-preview-more-item"; const t = document.createElement("img"); t.className = "media-preview-more-img"; t.src = c.querySelector("img").getAttribute("src"); t.alt = ""; b.append(t); b.addEventListener("click", () => pvOpen(Number(c.dataset.idx), sel)); g.append(b); });
  more.append(g);
  document.querySelectorAll(sel).forEach((c) => c.classList.remove("selected")); card.classList.add("selected");
  PV.idx = idx; PV.sel = sel; panel.classList.add("open");
  const near = (d) => document.querySelector(sel + '[data-idx="' + (idx + d) + '"]');
  document.getElementById("media-preview-prev").disabled = !near(-1); document.getElementById("media-preview-next").disabled = !near(1);
};
const pvClose = () => { document.getElementById("media-preview-panel")?.classList.remove("open"); document.querySelectorAll(".image-card, .video-card").forEach((c) => c.classList.remove("selected")); PV.idx = -1; };
document.addEventListener("click", (e) => {
  const card = e.target.closest && e.target.closest("#results-list .image-card, #results-list .video-card");
  if (card) { const sel = card.classList.contains("video-card") ? ".video-card" : ".image-card", i = Number(card.dataset.idx); if (document.getElementById("media-preview-panel").classList.contains("open") && PV.idx === i && PV.sel === sel) pvClose(); else pvOpen(i, sel); return; }
  const pn = e.target.closest && e.target.closest("#media-preview-panel");
  if (!pn) return;
  if (e.target.closest("#media-preview-close")) pvClose();
  else if (e.target.closest("#media-preview-prev")) { if (PV.idx >= 0) pvOpen(PV.idx - 1, PV.sel); }
  else if (e.target.closest("#media-preview-next")) { if (PV.idx >= 0) pvOpen(PV.idx + 1, PV.sel); }
});
addEventListener("popstate", (e) => { const s = e.state; if (s && s.degoog) search(s.query, s.type, null); });
setTimeout(() => {
  document.getElementById("results-header").innerHTML = ${JSON.stringify(HDR)};
  const u = new URL(location.href), q0 = u.searchParams.get("q"), t0 = u.searchParams.get("type") || "web";
  document.getElementById("results-tabs").innerHTML = ${JSON.stringify(TABS)}.map((t) => '<div class="results-tab degoog-tab" data-type="' + t + '">' + t[0].toUpperCase() + t.slice(1) + "</div>").join("") + '<div class="tools-wrap" id="tools-bar" style="display:none"></div>';
  document.querySelectorAll(".results-tab").forEach((t) => t.addEventListener("click", () => search(new URL(location.href).searchParams.get("q"), t.dataset.type, true)));
  const go = () => { const v = document.getElementById("results-search-input").value.trim(); if (v) search(v, new URL(location.href).searchParams.get("type") || "web", true); };
  document.getElementById("results-search-btn").addEventListener("click", go);
  document.getElementById("results-search-input").addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  history.replaceState({ degoog: true, query: q0, type: t0, page: 1 }, "", location.href);
  search(q0, t0, null);
}, ${DG_MS});
`;
const page = () => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">${BASECSS ? `<style id="ct-basecss">${BASECSS}/* its icons are a font the stub lacks: the gear had no size, so the report button set from it had none either */.fa-solid{display:inline-block;width:1em;height:1em}</style>` : ""}<style>/* degoog's own: tabs are pressable, loading shapes have a size */.results-tab{cursor:pointer;display:inline-block;padding:8px 10px}.image-card,.video-card{cursor:pointer}#media-preview-panel{display:none;position:fixed;left:0;right:0;bottom:0;max-height:70vh;overflow:auto;background:#fff;z-index:50}#media-preview-panel.open{display:block}.media-preview-nav,.media-preview-close{min-width:36px;min-height:36px}.media-preview-img{max-width:100%;max-height:200px}.media-preview-more-item{width:60px;height:60px}.media-preview-more-img{width:100%;height:100%}.skeleton-card{padding:8px 0}.skeleton-line{height:14px;margin:6px 0;background:#e4e4e4}.skeleton-image-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.skeleton-image{height:110px;background:#e4e4e4}</style><style id="degoog-custom-css">${CSS}</style>
<script>window.CT_PSL=${JSON.stringify(PSL)};localStorage.setItem("ct-sites-auto", ${JSON.stringify(JSON.stringify({ auto: [], seo: false, ai: { on: true } }))});</script></head>
<body class="has-results"><div id="app"><div id="results-page"><div id="results-header"></div><div id="results-tabs"></div><div id="results-meta"></div><div id="results-layout"><div id="results-main"><div id="at-a-glance"></div><div id="slot-above-results"></div><div id="results-list"></div><div id="pagination"></div></div><div id="sidebar-col"><div id="results-sidebar"></div></div><div id="media-preview-panel"></div></div></div></div>
<script type="module">${FAKE.replace(/<\/script/gi, "<\\/script")}</script><script type="module">const __PLUGIN_ID__="clean-titles";\n${CODE.replace(/<\/script/gi, "<\\/script")}\n</script></body></html>`;

// ---- in the page: find the controls, and record every frame
const PROBE = () => {
  // what our page code made (mk -> createElement), apart from the stub's own degoog markup, which has no degoog CSS here
  const OURS = new WeakSet(), ce = Document.prototype.createElement;
  Document.prototype.createElement = function (...a) { const e = ce.apply(this, a); OURS.add(e); return e; };
  const vis = (e, clear) => { if (!e || !e.getClientRects().length) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && (clear || Number(s.opacity) > 0.05) && !e.closest("[aria-hidden=true],[hidden]"); };
  const STATE = /^(active|ct-mean-cur|ct-copied|ct-on|ct-open|open|is-active|selected|ct-cur)$/;
  const SEL = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=tab],[role=switch],[tabindex]:not([tabindex="-1"]),[onclick],[contenteditable=true]';
  const press = (e) => !e.disabled && (e.matches(SEL) || (getComputedStyle(e).cursor === "pointer" && (!e.parentElement || getComputedStyle(e.parentElement).cursor !== "pointer")));
  const goes = (a) => { if (a.tagName !== "A" || !a.href) return ""; try { const u = new URL(a.href, location.href); return u.origin !== location.origin ? "out" : u.pathname === location.pathname ? (/[?&]ct_/.test(u.search) ? "keep" : "here") : "page"; } catch { return "bad"; } };
  const kind = (e) => {
    const c = String(e.getAttribute("class") || "").trim().split(/\s+/).filter((x) => x && !STATE.test(x)).sort().join(".");
    let k = e.tagName.toLowerCase() + (c ? "." + c : e.id ? "#" + e.id.replace(/\d+/g, "N") : "");
    if (!c && !e.id) { const p = e.parentElement && e.parentElement.closest("[class],[id]"); k = (p ? (p.className && typeof p.className === "string" ? p.className.trim().split(/\s+/).filter((x) => !STATE.test(x)).sort().join(".") : "#" + p.id) : "") + ">" + k; }
    const r = e.getAttribute("role"), g = goes(e), ty = e.tagName === "INPUT" ? e.type : "";
    return k + (r ? `[${r}]` : "") + (g ? `->${g}` : "") + (ty ? `:${ty}` : "");
  };
  const marked = (e) => e.classList.contains("active") || e.classList.contains("ct-mean-cur") || e.getAttribute("aria-current") === "true" || e.getAttribute("aria-selected") === "true";
  window.__ct = {
    vis, kind, SEL,
    // task 371: every pressable thing a finger can land on, found by touching the drawn page (a point every 6 px, the whole
    // page down), not by asking for it: the kinds the list from find() lacks are the ones the check never presses
    hits() {
      const out = new Map(), H = document.documentElement.scrollHeight, VH = innerHeight, VW = innerWidth;
      for (let y0 = 0; y0 < H; y0 += VH) {
        scrollTo(0, y0);
        for (let y = 3; y < VH; y += 6) for (let x = 3; x < VW; x += 6) {
          const h = document.elementFromPoint(x, y), l = h && h.closest("label"), e = h && ((l && l.control) || h.closest(SEL) || (getComputedStyle(h).cursor === "pointer" ? h : null));
          if (e && !e.matches(SEL) && e.parentElement && getComputedStyle(e.parentElement).cursor === "pointer") continue; // a part of a pressable box (a card's picture), not a control of its own
          if (e && e !== document.body && !out.has(e)) out.set(e, kind(e));
        }
      }
      scrollTo(0, 0);
      return [...out.values()];
    },
    find() {
      const root = document.getElementById("results-page"), out = [], seen = new Map();
      // a field drawn clear over the thing that shows it (the converter's unit picker: a select at opacity 0 is what the finger
      // lands on) is a control too, when the point at its middle is it (task 371: it was never listed)
      const touched = (e) => { if (!e.matches("select,input,textarea,button") || !vis(e, true)) return false; const r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e; };
      const all = [...root.querySelectorAll("*")].filter((e) => press(e) && (vis(e) || touched(e)));
      // a link or button inside a pressable box is a control of its own; only a pointer-cursor box inside one is not
      const top = all.filter((e) => e.matches(SEL) || !all.some((o) => o !== e && o.contains(e) && o.matches(SEL)));
      for (const e of top) {
        const k = kind(e);
        if (seen.has(k) && !(marked(out[seen.get(k)].el) && !marked(e))) continue; // the first of a kind, an unmarked one before a marked one (a tab, a pill: the one not in use)
        if (seen.has(k)) out[seen.get(k)] = { k, el: e }; else { seen.set(k, out.length); out.push({ k, el: e }); }
      }
      window.__cands = out.map((x) => x.el);
      // task 357 (small tap targets, the most repeated report kind after blank space): how far a finger can miss and still
      // press it: from its middle, the run of points across and down that land on it (WCAG 2.5.8: 24 px; a link in a line of text: its line)
      // (Tools is as tall as degoog's tab row, which the stub leaves unstyled: not measurable here)
      if (window.__ctSize) return out.filter((x) => OURS.has(x.el) && x.el.id !== "ct-tools").map((x, i) => {
        const e = x.el; e.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }); const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const on = (px, py) => { const h = document.elementFromPoint(px, py), l = h && h.closest("label"); return !!h && (e === h || e.contains(h) || (!!l && l.control === e)); };
        const run = (dx, dy) => { let n = 0; for (let d = 1; d <= 30 && on(cx + dx * d, cy + dy * d); d++) n++; return n; };
        const t = e.parentElement, inText = e.tagName === "A" && t && [...t.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
        // a link in a line of text takes its whole line (it can't be taller without spreading the lines)
        const need = inText ? Math.min(24, Math.floor(parseFloat(getComputedStyle(t).lineHeight) || 24)) : 24;
        return { i, need, k: x.k, text: (e.textContent || e.getAttribute("aria-label") || "").trim().slice(0, 24), w: on(cx, cy) ? run(-1, 0) + run(1, 0) + 1 : 0, h: on(cx, cy) ? run(0, -1) + run(0, 1) + 1 : 0, inText };
      });
      return out.map((x, i) => ({ i, k: x.k, text: (x.el.textContent || x.el.value || x.el.getAttribute("aria-label") || x.el.title || "").trim().replace(/\s+/g, " ").slice(0, 32) }));
    },
  };
};
// before a press: mark what's there, then record every frame until stopped
const ARM = (i) => {
  const ct = window.__ct, el = window.__cands[i];
  el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  const area = [...document.querySelectorAll("#results-list > *, #at-a-glance > *, #slot-above-results > *, #results-sidebar > *")];
  area.forEach((x) => x.setAttribute("data-ct-old", "1"));
  const A = window.__A = { fr: [], tap: 0, el, i, stop: false, removed: 0 };
  const sy = () => scrollY;
  // what's above: for a search the bar, tabs, Tools form, pill row; for any other control every box above it
  const fixed = () => ["#results-header", "#results-tabs", "#ct-adv", "#results-main > .ct-mean:not(.ct-mean-hold)"];
  // the area a control changes is the box it is part of (a card, a result, the header, the tab row): what is above that box stays
  const zone = el.closest("#at-a-glance > *, #results-list > *, #results-main > *, #results-header, #results-tabs, #results-sidebar > *, #media-preview-panel") || el;
  const er = zone.getBoundingClientRect(), y0 = er.top + sy();
  const above = [...document.querySelectorAll("#results-page *")].filter((x) => ct.vis(x) && !x.contains(el) && !el.contains(x) && !zone.contains(x) && x.getBoundingClientRect().bottom + sy() <= y0 + 0.5 && ![...x.children].some((c) => ct.vis(c))).slice(-80);
  A.above = above;
  const rect = (x) => { const r = x.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top + sy())},${Math.round(r.width)},${Math.round(r.height)}`; };
  const sigOf = (x) => { if (!x || !x.isConnected) return "gone"; const s = getComputedStyle(x); return [String(x.getAttribute("class")), x.getAttribute("aria-current"), x.getAttribute("aria-expanded"), x.getAttribute("aria-pressed"), x.getAttribute("aria-selected"), (x.textContent || "").slice(0, 60), x.value, s.color, s.backgroundColor, s.borderBottomColor, s.boxShadow, s.textDecorationLine, s.outlineStyle, s.fontWeight, s.opacity, document.activeElement === x].join("|"); };
  // what the preview panel shows (its picture, title, strip): a control that changes it did something beyond itself
  const pvSig = () => { const p = document.getElementById("media-preview-panel"); return p && p.classList.contains("open") ? [...p.querySelectorAll("img")].map((i) => i.getAttribute("src")).join(",") + "|" + (p.querySelector(".media-preview-title") || {}).textContent : ""; };
  const visCount = () => { let n = 0; for (const x of document.body.querySelectorAll("*")) if (x.getClientRects().length) n++; return n; };
  const fr = () => {
    const f = { t: performance.now(), href: location.href, sig: sigOf(A.el), vc: visCount(), pv: pvSig() };
    f.top = fixed().map((s) => { const x = document.querySelector(s); return x && ct.vis(x) ? `${s} ${rect(x)} ${x.textContent.replace(/\s+/g, " ").slice(0, 200)}` : `${s} -`; });
    f.ab = above.map((x) => (x.isConnected && ct.vis(x) ? rect(x) : "gone"));
    const L = document.getElementById("results-list");
    const v = (s) => [...document.querySelectorAll(s)].some((x) => ct.vis(x));
    f.old = v("[data-ct-old] .result-item, .result-item[data-ct-old], [data-ct-old].image-card, [data-ct-old] .image-card, [data-ct-old] .video-card, #at-a-glance > [data-ct-old]");
    f.sk = v("#results-list .skeleton-results, #results-list .skeleton-image-grid, #results-list .skeleton-card");
    const shown = (x) => { if (!x.getClientRects().length) return false; const r = x.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(x).visibility !== "hidden"; };
    f.nw = [...L.querySelectorAll(".result-item, .image-card, .video-card")].some((x) => !x.closest("[data-ct-old]") && (shown(x) || [...x.querySelectorAll(".image-thumb-wrap, .video-thumb-wrap")].some(shown)));
    if (window.__dbg) f.ls = [...L.children].map((x) => `${x.className}:${Math.round(x.getBoundingClientRect().height)}`).join(" ").slice(0, 200) + " | glance " + [...(document.getElementById("at-a-glance")?.children || [])].map((x) => `${x.className}:${Math.round(x.getBoundingClientRect().height)}`).join(" ").slice(0, 120);
    A.fr.push(f);
    if (!A.stop && A.fr.length < 900) requestAnimationFrame(fr);
  };
  const f0 = { t: performance.now(), href: location.href, sig: sigOf(el), vc: visCount(), pv: pvSig() };
  A.base = f0;
  // one of a row of choices (a tab, a pill): it must mark itself; a lone button (search, Ask) may show the press by what it opens
  A.choice = !!el.parentElement && [...el.parentElement.children].some((c) => c !== el && ct.vis(c) && ct.kind(c) === ct.kind(el));
  A.titles = [...document.querySelectorAll("#results-list .result-title, #results-list .image-title, #results-list .video-title")].filter((x) => ct.vis(x)).map((x) => x.textContent.trim()).join("\n");
  A.row = (document.querySelector("#results-main > .ct-mean .ct-mean-cur") || {}).textContent || "";
  // the press is down at pointerdown (focus lands then) and done at click (its handlers run then); a frame can fall in
  // between on a slow machine (a phone tap: touchstart, touchend, then click), so "before" ends at down, "next" starts at click
  addEventListener("click", () => { A.clk = A.clk || performance.now(); A.tap = A.tap || A.clk; }, { capture: true, once: true });
  addEventListener("pointerdown", () => { A.tap = A.tap || performance.now(); }, { capture: true, once: true });
  // a press that leaves (a link to another site, a new tab) is stopped after every handler had its turn
  addEventListener("click", (e) => { const a = e.target.closest && e.target.closest("a[href]"); if (a && !e.defaultPrevented) { const u = new URL(a.href, location.href); if (u.origin !== location.origin || u.pathname !== location.pathname || a.target === "_blank") { e.preventDefault(); A.leaves = u.href; } } });
  requestAnimationFrame(fr);
  const r = el.getBoundingClientRect();
  // a spot where this control is the nearest one (a box holding a field is pressed on the box, not on its field; a press
  // on a field's label is a press on the field, task 358)
  const near = (h) => { const l = h.closest("label"); return (l && l.control) || h.closest(ct.SEL); };
  const pts = [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.2], [0.5, 0.8], [0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95], [0.3, 0.1], [0.7, 0.9]];
  for (const own of [true, false]) for (const [fx, fy] of pts) { const x = r.left + r.width * fx, y = r.top + r.height * fy, h = document.elementFromPoint(x, y); if (h && el.contains(h) && (!own || near(h) === el || !el.matches(ct.SEL) && !near(h))) return { x, y, hit: true }; }
  return { hit: false };
};

async function main(chromium, outdir) {
  const t00 = Date.now();
  const browser = await chromium.launch(process.env.CT_CHROME ? { executablePath: process.env.CT_CHROME, args: ["--no-sandbox"] } : {});
  const phone = (w) => (w < 768 ? { isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" } : {});
  // one fresh browser context per page: nothing one press saved (kept rows, the skeleton's guesses) reaches another
  const open = async (width, q, tab) => {
    const c = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, ...phone(width) });
    const st = { asks: 0, loads: 0, popups: 0, errors: [] };
    c.on("page", (pg) => { if (st.p && pg !== st.p) { st.popups++; pg.close().catch(() => {}); } });
    await c.route("**/*", async (r) => {
      const rq = r.request(), u = new URL(rq.url());
      if (rq.isNavigationRequest() && rq.frame() === st.p?.mainFrame()) {
        if (u.origin !== "http://ct.test" || u.pathname !== "/search") { st.leftTo = u.href; return r.abort(); }
        st.loads++;
        return r.fulfill({ contentType: "text/html", body: page() });
      }
      if (u.origin !== "http://ct.test") return r.abort();
      if (u.pathname === "/api/search") {
        st.asks++; st.askU = (st.askU || []).concat(u.pathname + u.search);
        await new Promise((z) => setTimeout(z, NET));
        return r.fulfill({ contentType: "application/json", body: JSON.stringify({ ctHtml: listHtml(u.searchParams.get("q") || "", u.searchParams.get("type") || "web") }) });
      }
      if (rq.resourceType() === "image") return r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect width="200" height="120" fill="#777"/></svg>' });
      const m = /!cleantitles bridge (\w+) (\S*)/.exec(rq.postData() || "");
      if (u.pathname === "/api/command" && m) {
        let q = ""; try { q = new URLSearchParams(JSON.parse(`"${m[2]}"`)).get("q") || ""; } catch {}
        const d = bridgeFx(m[1], q || new URL(st.p.url()).searchParams.get("q") || "");
        await new Promise((z) => setTimeout(z, 120));
        if (d) return r.fulfill({ contentType: "application/json", body: JSON.stringify({ html: JSON.stringify(d).replace(/&/g, "&amp;").replace(/</g, "&lt;") }) });
      }
      return r.fulfill({ status: 404, body: "" });
    });
    const p = st.p = await c.newPage();
    // CT_CTRL_CPU=4: a slower machine (GitHub's), as Chrome's own CPU slow-down
    if (Number(process.env.CT_CTRL_CPU) > 1) await (await c.newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.CT_CTRL_CPU) });
    p.on("pageerror", (e) => st.errors.push(String(e).slice(0, 200)));
    await p.addInitScript(PROBE);
    if (process.env.CT_CTRL_DEBUG) await p.addInitScript(() => { window.__dbg = 1; });
    await p.goto(`http://ct.test/search?q=${encodeURIComponent(q)}${tab === "web" ? "" : `&type=${tab}`}`);
    await p.waitForFunction(() => document.querySelector("#results-list .result-item, #results-list .image-card, #results-list .video-card"), null, { timeout: 15000 });
    await p.waitForTimeout(500); // the page's own late asks (card, pills, AI) land
    return { c, p, st };
  };
  const results = [], jobs = [];
  fs.mkdirSync(outdir, { recursive: true });
  for (const width of WIDTHS) for (const [q, tabs] of CASES) for (const tab of tabs) jobs.push({ width, q, tab });
  // list each page's controls (one page per case/tab/width), then a press job per control kind not yet pressed there
  const presses = [], seenK = new Set();
  const runPool = async (items, fn) => { let n = 0; await Promise.all(Array.from({ length: PAR }, async () => { while (n < items.length) { const it = items[n++]; try { await fn(it); } catch (e) { results.push({ ...it, err: String(e).split("\n")[0].slice(0, 160) }); } } })); };
  // CT_CTRL_MISS=1 (task 371): what the check never presses: the kinds a finger can land on that find() doesn't list, per width and tab
  if (process.env.CT_CTRL_MISS) {
    let hit = 0, miss = 0; const lines = [];
    await runPool(jobs, async (j) => {
      const { c, p } = await open(j.width, j.q, j.tab);
      const { list, hits } = await p.evaluate(() => ({ list: window.__ct.find().map((x) => x.k), hits: window.__ct.hits() }));
      await c.close();
      const have = new Set(list), kinds = [...new Set(hits)], lost = kinds.filter((k) => !have.has(k));
      hit += kinds.length; miss += lost.length;
      lines.push(`${j.width} ${j.tab} "${j.q}": ${kinds.length} kinds to touch, ${lost.length} missed${lost.length ? ": " + lost.join(" , ") : ""}`);
    });
    for (const l of lines.sort()) console.log(l);
    console.log(`controls: ${miss} of ${hit} touchable kinds missed on ${jobs.length} pages`);
    process.exit(0);
  }
  // CT_CTRL_SIZE=1: only list every control's tap size on each page, no presses
  if (process.env.CT_CTRL_SIZE) {
    const small = new Map(), all = new Map();
    await runPool(jobs, async (j) => {
      const { c, p } = await open(j.width, j.q, j.tab);
      const list = await p.evaluate(() => { window.__ctSize = 1; return window.__ct.find(); });
      await c.close();
      // CT_CTRL_ALL=1 (task 363): every control's smallest tap size per width and kind, for the per-report check
      if (process.env.CT_CTRL_ALL) for (const x of list) { const k = `${j.width} ${x.k}`, o = all.get(k); if (!o || Math.min(x.w, x.h) < o[0]) all.set(k, [Math.min(x.w, x.h), `${j.width} ${j.tab} ${x.k} "${x.text}" ${x.w}x${x.h}`]); }
      for (const x of list) if (Math.min(x.w, x.h) < x.need) small.set(`${j.width} ${x.k}`, `${j.width} ${j.tab} ${x.k} "${x.text}" ${x.w}x${x.h}`);
    });
    for (const l of [...small.values()].sort()) console.log(`SMALL ${l}`);
    for (const [, l] of [...all.values()].sort()) console.log(`SIZE ${l}`);
    console.log(`controls: ${small.size} kinds too small to tap on ${jobs.length} pages`);
    process.exit(small.size ? 1 : 0);
  }
  // listed side by side, then each kind taken from the first page in the jobs' order (task 358: not from whichever page
  // finished listing first, so the same example of a kind is pressed on every run and machine)
  const lists = new Map();
  await runPool(jobs, async (j) => {
    const { c, p } = await open(j.width, j.q, j.tab);
    lists.set(j, await p.evaluate(() => window.__ct.find()));
    await c.close();
  });
  for (const j of jobs) for (const x of lists.get(j) || []) { const key = `${j.width}|${j.tab}|${x.k}`; if (seenK.has(key)) continue; seenK.add(key); presses.push({ ...j, ...x }); }
  console.log(`controls: ${presses.length} presses (${new Set(presses.map((x) => x.k)).size} kinds) on ${jobs.length} pages, listed in ${Math.round((Date.now() - t00) / 1000)} s`);
  const press = async (x) => {
    const { c, p, st } = await open(x.width, x.q, x.tab);
    let found = await p.evaluate(() => window.__ct.find());
    // a control inside something another press opens (the Tools form, the ⚑ box, a result's menu): open that first
    if (x.pre) {
      const op = found.find((f) => f.k === x.pre);
      if (op) { await p.evaluate((i) => window.__cands[i].click(), op.i); await p.waitForTimeout(400); found = await p.evaluate(() => window.__ct.find()); }
    }
    const me = found.find((f) => f.k === x.k);
    if (!me) { results.push({ ...x, what: "gone", fails: [] }); await c.close(); return; }
    const pt = await p.evaluate(ARM, me.i);
    await p.waitForTimeout(60);
    const asks0 = st.asks, loads0 = st.loads, href0 = await p.evaluate(() => location.href);
    // something else is drawn over it: a finding of its own (rule 1: a press can't reach it)
    if (!pt.hit) { results.push({ ...x, what: "covered", fails: ["1 another box is drawn over it"] }); await c.close(); return; }
    if (x.width < 768) await p.touchscreen.tap(pt.x, pt.y); else await p.mouse.click(pt.x, pt.y);
    // wait for what it did: a search ends when its results are up; anything else after a short look
    const t0 = Date.now();
    await p.waitForTimeout(250);
    let A = null;
    for (;;) {
      try { A = await p.evaluate(() => ({ href: location.href, nw: window.__A ? window.__A.fr.at(-1)?.nw : null, armed: !!window.__A })); } catch { A = null; }
      if (!A || !A.armed) break;
      if (A.href === href0 && st.asks === asks0) break;
      if (A.nw || Date.now() - t0 > NET + 6000) break;
      await p.waitForTimeout(100);
    }
    await p.waitForTimeout(250);
    let R = null;
    try { R = await p.evaluate(() => { const A = window.__A; A.stop = true; return { choice: A.choice, fr: A.fr, tap: A.tap, clk: A.clk || A.tap, base: A.base, titles: A.titles, row: A.row, leaves: A.leaves || "", active: document.activeElement ? document.activeElement.tagName + "." + document.activeElement.className : "", field: !!(document.activeElement && document.activeElement.matches("input:not([type=button]):not([type=submit]),textarea,select,[contenteditable=true]")), href: location.href }; }); } catch {}
    const fails = [];
    let what;
    // a press that sent the page itself to another site (the preview's picture): the browser's loading shows it
    if (!R && st.leftTo && st.loads === loads0) what = "leaves";
    else if (!R || st.loads > loads0) what = "reload";
    else if (R.leaves || st.leftTo || st.popups) what = "leaves";
    else if (R.href !== href0 || st.asks > asks0) what = "search";
    else {
      const last = R.fr.at(-1) || R.base;
      what = last.vc !== R.base.vc || last.pv !== R.base.pv || last.sig.split("|")[2] !== R.base.sig.split("|")[2] ? "menu" : R.field ? "field" : last.sig !== R.base.sig ? "self" : "nothing";
    }
    if (R && what === "nothing") {
      // sorted by what it does: a long press on the same spot (copy a fact); judged on that press
      const t0 = await p.evaluate(() => window.__A.el.textContent);
      await p.mouse.move(pt.x, pt.y); await p.mouse.down();
      // held until it answers (the page's own long-press wait is 550 ms; a slow machine runs its timer later), at most 2 s
      await p.waitForFunction((t0) => !window.__A.el.isConnected || window.__A.el.textContent !== t0, t0, { timeout: 2000 }).catch(() => {});
      const t1 = await p.evaluate(() => (window.__A.el.isConnected ? window.__A.el.textContent : null));
      await p.mouse.up();
      if (t1 !== null && t1 !== t0) what = "longpress"; // it changed in place (Copied): rule 1 on the long press
    }
    if (R && what === "longpress") { /* rules 1 and 2 on the long press: it shows "Copied" in place, nothing else moves */ }
    else if (R && what !== "reload") {
      const after = R.fr.filter((f) => f.t > R.clk);
      if (process.env.CT_CTRL_DEBUG) { const mid = R.fr.filter((f) => f.t > R.tap && f.t <= R.clk).length; if (mid) console.log(`between down and click: ${mid} frames (${Math.round(R.clk - R.tap)} ms) ${x.width} ${x.tab} ${x.k}`); }
      const before = R.fr.filter((f) => f.t <= R.tap).at(-1) || R.fr[0];
      const f1 = after[0];
      // 1: the next frame shows the press (the control looks different, or something opened, or the field has the caret)
      if (what !== "leaves" && (!f1 || (f1.sig === before.sig && (R.choice || (f1.vc === before.vc && f1.pv === before.pv && !R.field))))) fails.push(`1 ${R.choice ? "the tapped choice is not marked" : "not shown"} by the next frame`);
      if (what === "nothing") fails.push("1 nothing visible happens");
      // 2: what's above stays: same place, same text, every frame
      if (what === "search") {
        const end = after.at(-1);
        for (let n = 0; n < before.top.length; n++) {
          const bad = after.filter((f) => f.top[n] !== before.top[n] && !(f.top[n].endsWith(" -") && end.top[n].endsWith(" -")));
          // the pill row may go when the new search has none (at once), or show the tapped pill marked: compare place only
          const place = (s) => s.split(" ").slice(0, 2).join(" ");
          const moved = n === 3 ? bad.filter((f) => !(f.top[n] !== `${before.top[n].split(" ")[0]} -` && place(f.top[n]) === place(before.top[n]))) : bad;
          const name = before.top[n].split(" ")[0];
          // a search with no row of its own: the old row goes in the first frame (never another search's row)
          if (n === 3 && end.top[3].endsWith(" -") && !before.top[3].endsWith(" -")) { if (!after[0].top[3].endsWith(" -")) fails.push("2 the old pill row stays after the tap"); continue; }
          if (n === 0 || n === 1) { if (bad.some((f) => place(f.top[n]) !== place(before.top[n]) || f.top[n].endsWith(" -"))) fails.push(`2 ${name} moved or vanished`); }
          else if (moved.length) fails.push(`2 ${name} moved, vanished or redrawn in ${moved.length} frames (${moved[0].top[n].slice(0, 60)})`);
        }
      } else {
        const bad = after.filter((f) => f.ab.some((r, n) => r !== before.ab[n]));
        if (bad.length) { const n = bad[0].ab.findIndex((r, k) => r !== before.ab[k]); fails.push(`2 a box above moved in ${bad.length} frames (${before.ab[n]} -> ${bad[0].ab[n]})`); }
      }
      if (what === "search") {
        // 3: loading shapes or the new results in every frame, never empty, never the old search's
        const old = after.filter((f) => f.old).length, empty = after.filter((f) => !f.old && !f.sk && !f.nw).length;
        if (old) fails.push(`3 the old search's results show in ${old} frames`);
        if (empty) fails.push(`3 empty in ${empty} frames`);
        if (!after.some((f) => f.nw)) fails.push("3 the new results never came");
        // 4: back = what was there, no new request
        const asks1 = st.asks;
        await p.evaluate(() => document.querySelectorAll("#results-list > *").forEach((x) => x.setAttribute("data-ct-old", "2")));
        await p.goBack();
        await p.waitForFunction((h) => location.href === h && [...document.querySelectorAll("#results-list .result-item, #results-list .image-card, #results-list .video-card")].some((x) => !x.closest('[data-ct-old="2"]')), href0, { timeout: 5000 }).catch(() => {});
        await p.waitForTimeout(300);
        const back = await p.evaluate(() => ({ href: location.href, titles: [...document.querySelectorAll("#results-list .result-title, #results-list .image-title, #results-list .video-title")].filter((x) => window.__ct.vis(x)).map((x) => x.textContent.trim()).join("\n"), row: (document.querySelector("#results-main > .ct-mean .ct-mean-cur") || {}).textContent || "" }));
        if (back.href !== href0) fails.push("4 back did not return to the search");
        else if (back.titles !== R.titles || back.row !== R.row) fails.push("4 back shows something else");
        if (st.asks > asks1) fails.push(`4 back asked the server again (${st.askU.slice(asks1).join(", ")})`);
      }
    } else if (what === "leaves") { /* the page left: nothing left to watch, the browser's own loading shows it */
    } else if (!/->keep$/.test(x.k)) fails.push("2 the whole page loads again");
    if (st.errors.length) fails.push(`error: ${st.errors[0]}`);
    if (process.env.CT_CTRL_DEBUG && R && fails.length) fs.writeFileSync(path.join(outdir, `frames-${x.width}-${x.tab}-${x.k.replace(/\W+/g, "_").slice(0, 60)}.txt`), R.fr.filter((f) => f.t > R.tap - 40).map((f) => `${Math.round(f.t - R.tap)} old=${f.old} sk=${f.sk} nw=${f.nw} ${f.href.slice(15)} ${f.ls || ""}\n   ${f.top.join(" / ").slice(0, 300)}`).join("\n"));
    results.push({ ...x, what, fails });
    // what a menu press opened is pressed too, each from a fresh page with the menu opened first
    if (what === "menu" && !x.pre) {
      try {
        for (const y of await p.evaluate(() => window.__ct.find())) {
          const key = `${x.width}|${x.tab}|${y.k}`;
          if (seenK.has(key)) continue;
          seenK.add(key); presses.push({ width: x.width, q: x.q, tab: x.tab, ...y, pre: x.k });
        }
      } catch {}
    }
    await c.close();
  };
  await runPool(presses, press);
  // Six pages at once beside three other browsers can hold a frame back: what failed is pressed once more, one at a time. A
  // real fault fails again (check_control.sh's five breaks do); a late frame doesn't, and is printed, not hidden.
  const again = results.filter((r) => r.err || (r.fails && r.fails.length));
  if (again.length && again.length <= 12) for (const r of again) {
    results.splice(results.indexOf(r), 1);
    const n = results.length, x = presses.find((y) => y.k === r.k && y.width === r.width && y.tab === r.tab && y.q === r.q && y.pre === r.pre);
    if (!x) { results.push(r); continue; }
    try { await press(x); } catch (e) { results.push({ ...x, err: String(e).split("\n")[0].slice(0, 160) }); }
    const b = results.slice(n), bad = b.some((y) => y.what === "gone" || y.err || (y.fails && y.fails.length));
    if (bad) { if (b.every((y) => y.what === "gone")) results.push(r); } else console.log(`passed alone, failed beside others: ${r.width} ${r.tab} ${r.k} :: ${r.err || r.fails[0]}`);
  }
  // 5: one kind, one behaviour, on every tab and at both widths
  const byK = new Map();
  for (const r of results) if (r.what) { const l = byK.get(r.k) || []; l.push(r); byK.set(r.k, l); }
  for (const [k, l] of byK) {
    const whats = new Set(l.map((r) => r.what).filter((w) => w !== "gone"));
    if (whats.size > 1) for (const r of l) r.fails.push(`5 ${k} does ${[...whats].join(" / ")} on different tabs or widths`);
  }
  await browser.close();
  let bad = 0;
  const lines = results.sort((a, b) => (a.k + a.tab + a.width).localeCompare(b.k + b.tab + b.width)).map((r) => {
    const f = r.err ? [`harness: ${r.err}`] : r.fails;
    if (f.length) bad++;
    return `${f.length ? "FAIL" : "pass"} ${r.width} ${r.tab} "${r.q}" ${r.pre ? `(in ${r.pre}) ` : ""}${r.k} "${r.text || ""}" ${r.what || ""}${EXCUSE[r.what] && !f.length ? ` (excused: ${EXCUSE[r.what]})` : ""}${f.length ? " :: " + f.join("; ") : ""}`;
  });
  fs.mkdirSync(outdir, { recursive: true });
  fs.writeFileSync(path.join(outdir, "controls.txt"), lines.join("\n") + "\n");
  for (const l of lines) if (process.env.CT_CTRL_ALL || l.startsWith("FAIL")) console.log(l);
  console.log(`controls: ${results.length} presses, ${bad} failed, ${Math.round((Date.now() - t00) / 1000)} s (list: ${path.join(outdir, "controls.txt")})`);
  process.exit(bad ? 1 : 0);
}
module.exports = main;
