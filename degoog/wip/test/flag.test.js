// ⚑ Report: the text the Claude session opens with
import { test, expect } from "bun:test";
import * as C from "../files/core.js";
import { flagPrompt, FLAG_CATS as SC, flagCats as sCats, flagCtxClean as sCtx } from "../files/index.js";
const mkF = (i) => ({ t: 0, q: `q${i}`, type: "web", note: "n", top: Array.from({ length: 10 }, () => ({ title: "t".repeat(150), url: "https://a.com/" + "p".repeat(100), snippet: "s".repeat(300) })) });

test("flag: prompt fits Claude's link, dropping snippets then older reports, never the current one", () => {
  const s = flagPrompt(Array.from({ length: 30 }, (_, i) => mkF(i)), "2 FAIL", 12000);
  expect(s.length).toBeLessThanOrEqual(12000);
  expect(s).not.toContain("degoog-flags");
  expect(s).toContain("2 FAIL");
  expect(s).toContain('"q":"q29"');
  expect(JSON.parse(s.slice(s.indexOf("{")))).toBeTruthy();
  const one = flagPrompt([mkF(0)], "");
  expect(one).toContain('"snippet"'); 
  const lay = flagPrompt([{ ...mkF(0), cats: ["layout"], snap: [{ state: "closed", ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1", items: ["span.logo-d.logo-letter 1,1 2x2 'd'", "div#x 1,1 2x2"], bugs: [] }] }], "");
  expect(lay).not.toContain("logo-letter"); expect(lay).not.toContain('"bugs"'); expect(lay).toContain("div#x");
  expect(lay).toContain("iPhone"); expect(lay.length).toBeLessThan(one.length);
});

// The ⚑ in the tab row: Save stores; the count shows on the ⚑; Send is a claude.ai/code link with everything waiting
import fs from "node:fs";
import * as srv from "../files/index.js";
import { Window } from "happy-dom";
test("flag: ⚑ box saves; no count, no send link", async () => {
  const win = new Window({ url: "https://degoog.local/search?q=nike%20shoes" });
  const { document } = win;
  document.body.innerHTML = '<div id="results-header"><div id="results-search-bar"></div><a id="nav-settings-results" href="/settings"></a></div><div id="results-tabs"><div class="results-tab active" data-type="web">All</div></div><div id="results-list"><div class="result-item" data-result-url="https://www.nike.com/"><a class="result-title" href="https://www.nike.com/">Nike</a><p class="result-snippet">Just do it</p></div></div>';
  const calls = [], saved = [];
  win.fetch = async (url, init) => {
    const q = init && init.body ? JSON.parse(init.body).query || "" : "";
    calls.push(q);
    let out = { ok: 1 };
    if (/bridge flag __body/.test(q)) { saved.push(JSON.parse(new URLSearchParams(q.replace(/^!cleantitles bridge flag /, "")).get("__body"))); out = { n: saved.length }; }
    if (/bridge flags /.test(q)) out = /sent=1/.test(q) ? { flags: [], issue: "" } : { flags: saved.map((x) => ({ ...x, t: 0 })), issue: "2 FAIL", send: false, why: "one minor report" };
    if (/bridge sites /.test(q)) out = { sites: {}, flags: 3, flagDue: false };
    return new win.Response(JSON.stringify({ html: JSON.stringify(out).replace(/&/g, "&amp;").replace(/</g, "&lt;") }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  class MO { constructor() {} observe() {} disconnect() {} takeRecords() { return []; } }
  const scope = new Proxy(win, { has: () => true, get: (t, k) => { if (k === "MutationObserver") return MO; if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = Reflect.get(t, k); return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v; }, set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.__ctAIW = win.__ctAIW = new Map(); globalThis.__ctPUBW = win.__ctPUBW = new Map();
  new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8")}\n}`)(scope);
  await new Promise((r) => setTimeout(r, 30));
  const flag = document.getElementById("ct-flag");
  expect(document.getElementById("nav-settings-results").previousElementSibling.id).toBe("ct-flag"); // just before the gear, every screen size
  expect(flag.textContent).toBe("⚑"); // no waiting count (user asked)
  flag.click();
  const box = document.getElementById("ct-flagbox");
  expect(box.querySelectorAll(".ct-flag-cat").length).toBe(C.FLAG_KINDS.length); // task 153: the kind pills, none pressed
  expect(box.querySelectorAll('.ct-flag-cat[aria-pressed="true"]').length).toBe(0);
  expect(box.textContent.toLowerCase().includes("brainstorm")).toBe(false); // nothing on screen mentions brainstorm
  const fixBox = box.querySelector(".ct-flag-acts .ct-flag-fix input[type=checkbox]");
  expect(fixBox.checked).toBe(false); expect(box.querySelector(".ct-flag-fix").textContent).toBe("Fix now"); // beside Send, off
  expect(box.querySelector(".ct-flag-ver")).toBe(null); // v236: no version text in the row
  expect(box.querySelector(".ct-flag-acts").textContent.includes("clean-titles")).toBe(false);
  box.querySelector('[data-kind="looks"]').click(); box.querySelector('[data-kind="results"]').click(); // one choice: the last
  expect([...box.querySelectorAll('.ct-flag-cat[aria-pressed="true"]')].map((x) => x.dataset.kind)).toEqual(["results"]);
  box.querySelector("textarea").value = "nike.com should be first";
  box.dispatchEvent(new win.Event("submit", { cancelable: true }));
  await new Promise((r) => setTimeout(r, 30));
  expect(saved[0].q).toBe("nike shoes"); expect(saved[0].note).toBe("nike.com should be first"); expect(saved[0].cats).toEqual(["brainstorm"]); expect(saved[0].kind).toBe("results"); expect(saved[0].shots).toBe(0); // unchecked = waits; results: no pictures expect(Array.isArray(saved[0].glance)).toBe(true); expect(typeof saved[0].unshown).toBe("object");
  expect(saved[0].ctx && typeof saved[0].ctx.vw).toBe("number"); expect(Array.isArray(saved[0].ctx.boxes)).toBe(true); expect(saved[0].ctx.load).toBeTruthy(); expect(typeof saved[0].ctx.passes).toBe("object");
  expect(document.getElementById("ct-flagbox")).toBe(null); // closed the moment Send is tapped expect(saved[0].top[0].url).toBe("https://www.nike.com/");
  expect(box.querySelector("a")).toBe(null); // no manual send link: the PC job sends by itself
  expect(flag.textContent).toBe("⚑");
  expect(flag.classList.contains("ct-due")).toBe(false);
  // Enter in the note sends (no new line), the button says Send
  flag.click();
  const box2 = document.getElementById("ct-flagbox");
  expect(box2.querySelector(".ct-flag-acts button").textContent).toBe("Send");
  const ta = box2.querySelector("textarea");
  expect(ta.getAttribute("enterkeyhint")).toBe("send");
  box2.querySelector(".ct-flag-fix input").checked = true; // Fix now
  ta.value = "second one";
  const ev = new win.KeyboardEvent("keydown", { key: "Enter", cancelable: true, bubbles: true });
  ta.dispatchEvent(ev);
  await new Promise((r) => setTimeout(r, 30));
  expect(ev.defaultPrevented).toBe(true);
  expect(saved.length).toBe(2); expect(saved[1].note).toBe("second one"); expect(saved[1].cats).toEqual(["fix"]); expect("kind" in saved[1]).toBe(false); expect(saved[1].shots).toBe(2); // no kind = everything
  expect(document.getElementById("ct-flagbox")).toBe(null);
  // ⚑ 1797708068601: typing on the phone, every button works on the first tap (a category used to only put the
  // keyboard away); the note keeps focus while a category is picked, × closes in one tap
  flag.click();
  const box3 = document.getElementById("ct-flagbox"), ta3 = box3.querySelector("textarea");
  ta3.focus();
  expect(document.activeElement).toBe(ta3);
  const pick = box3.querySelector('[data-kind="looks"]');
  expect(pick.getAttribute("aria-pressed")).toBe("false");
  const pd = new win.PointerEvent("pointerdown", { bubbles: true, cancelable: true });
  pick.dispatchEvent(pd);
  expect(pd.defaultPrevented).toBe(true);
  expect(pick.getAttribute("aria-pressed")).toBe("true");
  expect(document.activeElement && document.activeElement.tagName).toBe("TEXTAREA");
  pick.click(); // the tap's own click afterwards is eaten, never a second toggle
  expect(pick.getAttribute("aria-pressed")).toBe("true");
  // Fix now (a checkbox in a label): one tap sets it, keyboard stays
  const fx = box3.querySelector(".ct-flag-fix input");
  expect(fx.checked).toBe(false);
  fx.dispatchEvent(new win.PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
  expect(fx.checked).toBe(true);
  expect(document.activeElement && document.activeElement.tagName).toBe("TEXTAREA");
  ta3.focus();
  box3.querySelector(".ct-flag-x").dispatchEvent(new win.PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
  expect(document.getElementById("ct-flagbox")).toBe(null);
  // task 368 (controls check on GitHub): a click outside with a mouse closes the box and, nothing typed or picked,
  // also does what it was aimed at (it only took the focus off the note before); a half-written report only closes
  const pic = document.createElement("div"); pic.className = "ct-test-pic"; document.body.append(pic);
  const outClick = async (type) => {
    await new Promise((r) => setTimeout(r, 40)); // the box listens from the next turn
    const pd = new win.PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerType: type });
    if (pd.pointerType !== type) Object.defineProperty(pd, "pointerType", { value: type }); // happy-dom drops it
    pic.dispatchEvent(pd);
    const ck = new win.MouseEvent("click", { bubbles: true, cancelable: true }); let got = false;
    pic.addEventListener("click", () => { got = true; }, { once: true });
    pic.dispatchEvent(ck);
    return { prevented: ck.defaultPrevented, got, open: !!document.getElementById("ct-flagbox") };
  };
  await new Promise((r) => setTimeout(r, 650)); // the × tap's own click is eaten for 600 ms (and no draft from above)
  win.sessionStorage.clear();
  flag.click(); document.querySelector("#ct-flagbox textarea").focus();
  expect(await outClick("mouse")).toEqual({ prevented: false, got: true, open: false });
  flag.click(); const ta4 = document.querySelector("#ct-flagbox textarea"); ta4.focus(); ta4.value = "half a note";
  expect(await outClick("mouse")).toEqual({ prevented: true, got: false, open: false });
  // a finger while typing: the keyboard's Done, nothing under it reacts, as before
  flag.click(); document.querySelector("#ct-flagbox textarea").focus();
  expect((await outClick("touch")).got).toBe(false);
  await win.happyDOM.close();
});

import { flagDue, fixedNews } from "../files/index.js";
test("flag: sent as soon as a ⚑ or an update problem waits", () => {
  expect(flagDue([], null)).toBe(false);
  expect(flagDue([], { t: 1, text: "x" })).toBe(true);
  expect(flagDue([{ t: 5 }], null)).toBe(true);
});
test("flag: a fixed report is told once, wherever degoog is opened first", () => {
  const list = [{ id: 11, t: 11, q: "kalimba tabs", note: "porn in the results" }, { id: 12, t: 12, q: "rust book", note: "" }, { id: 13, t: 13, q: "x", note: "" }];
  const fixed = { 11: "v93", 12: "v94" };
  expect(fixedNews(list, fixed, 5)).toEqual([{ ver: "v93", what: "porn in the results" }, { ver: "v94", what: '"rust book"' }]);
  expect(list[0].told).toBe(5);
  expect(list[0].handed).toBe(5); // fixed = no longer waiting to be sent
  expect(fixedNews(list, fixed, 6)).toEqual([]); // the second device gets nothing
  expect(list[2].told).toBe(undefined);
});

test("⚑ categories and context: server and page agree, junk dropped", () => {
  expect(SC).toEqual(C.FLAG_CATS);
  expect(sCats(["fix", "x", "fix", "brainstorm", "order"])).toEqual(["fix"]); // task 140: one value; a stale page's two picks count as Fix now
  expect(sCats(["brainstorm", "order"])).toEqual(["brainstorm"]); expect(sCats([])).toEqual(["fix"]); // old "none = fix now"
  expect(C.FLAG_CATS.map((c) => c[0])).toEqual(["brainstorm", "fix"]); // ids kept for stored reports and stale pages
  expect(C.FLAG_KINDS.map((c) => c[1])).toEqual(["Looks", "Results", "Loading or broken"]);
  expect(sCats(null)).toEqual([]);
  const raw = { vw: 390.4, vh: 844, dpr: 3, phone: 1, load: { page: 812.6, results: "1500", bad: "x" }, boxes: [{ box: "results-list > result-item", n: 10 }, { box: "" }] };
  const want = { ver: "", vw: 390, vh: 844, dpr: 3, phone: true, load: { page: 813, results: 1500 }, boxes: [{ box: "results-list > result-item", n: 10 }], passes: { list: 12 }, batches: 4 };
  raw.passes = { list: 12.4, bad: "x" }; raw.batches = 4;
  const s = flagPrompt([{ t: 0, q: "a", type: "web", cats: ["fix"], note: "", ctx: want, glance: [{ box: "ct-ans", text: "Card text" }], unshown: { kp: ["photo"] }, srvWhy: { kp: "no facts" }, top: [] }], "");
  expect(s).toContain('"cats":["fix"]'); expect(s).toContain("Card text"); expect(s).toContain('"unshown":{"kp":["photo"]}'); expect(s).toContain("no facts");
  expect(s).toContain('"vw":390');
});

// CJK: a title/snippet starting with 「 is pulled back by the bracket's blank half (screenshot 2026-11-28, zhihu)
test("page: CJK opening bracket at the start of a title and snippet hangs", async () => {
  const win = new Window({ url: "https://degoog.local/search?q=kmfgvfxv" });
  const { document } = win;
  document.body.innerHTML = '<div id="results-tabs"><div class="results-tab active" data-type="web">All</div></div><div id="results-list"><div class="result-item" data-result-url="https://www.zhihu.com/question/1"><a class="result-title" href="https://www.zhihu.com/question/1">「ji、qi、xi」跟「gi、ki、hi」是否为尖团对立？ - 知乎</a><p class="result-snippet">「ji、qi、xi」跟「gi、ki、hi」</p></div><div class="result-item" data-result-url="https://a.com/"><a class="result-title" href="https://a.com/">KEEMO Fashion</a><p class="result-snippet">Find the latest</p></div></div>';
  win.fetch = async () => new win.Response(JSON.stringify({ html: "{}" }), { status: 200, headers: { "Content-Type": "application/json" } });
  class MO { constructor() {} observe() {} disconnect() {} takeRecords() { return []; } }
  const scope = new Proxy(win, { has: () => true, get: (t, k) => { if (k === "MutationObserver") return MO; if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = Reflect.get(t, k); return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v; }, set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.__ctAIW = win.__ctAIW = new Map(); globalThis.__ctPUBW = win.__ctPUBW = new Map();
  new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8")}\n}`)(scope);
  await new Promise((r) => setTimeout(r, 30));
  const [z, k] = document.querySelectorAll(".result-item");
  const zt = z.querySelector("a.result-title");
  expect(zt.firstElementChild && zt.firstElementChild.className).toBe("ct-hang");
  expect(zt.textContent.startsWith("「ji")).toBe(true);
  expect(z.querySelector(".result-snippet .ct-hang")).toBeTruthy();
  expect(k.querySelector(".ct-hang")).toBeNull();
});

// M6: product panel asked after the results when the needs call rates it over the cutoff; wide screens: right column
test("page: a product search gets no product card (task 241: cut, the AI answers)", async () => {
  const win = new Window({ url: "https://degoog.local/search?q=yamaha%20dbr10%20release", width: 1400, height: 900 });
  const { document } = win;
  document.body.innerHTML = '<div id="results-tabs"><div class="results-tab active" data-type="web">All</div></div><div id="results-list"><div class="result-item" data-result-url="https://usa.yamaha.com/dbr10"><a class="result-title" href="https://usa.yamaha.com/dbr10">DBR10</a><p class="result-snippet">Powered speaker</p></div><div class="result-item" data-result-url="https://shop.example.com/dbr10"><a class="result-title" href="https://shop.example.com/dbr10">DBR10 deal</a><p class="result-snippet">Speaker</p></div></div>';
  const asked = [];
  win.fetch = async (url, init) => {
    const q = init && init.body ? JSON.parse(init.body).query || "" : "";
    asked.push(q);
    let out = {};
    if (/bridge needs /.test(q)) out = { n: { f: { video: 0.1, image: 0.1, text: 0.8 }, n: {}, b: { web: 0.5, product: 0.9, info: 0.2 }, s: {}, cut: 0.2 } };
    if (/bridge product /.test(q)) out = { v: { name: "DBR10", brand: "Yamaha", img: "", url: "https://usa.yamaha.com/dbr10", price: { lo: 299, hi: 299, cur: "USD", list: true }, rating: null, specs: [], rel: "Jan 21, 2016", from: ["usa.yamaha.com"] } };
    return new win.Response(JSON.stringify({ html: JSON.stringify(out).replace(/&/g, "&amp;").replace(/</g, "&lt;") }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  win.matchMedia = (m) => ({ matches: /min-width: 1180px/.test(m), addEventListener() {}, removeEventListener() {} });
  // results after the first are below the screen (happy-dom lays nothing out)
  const gbcr0 = win.HTMLElement.prototype.getBoundingClientRect;
  win.HTMLElement.prototype.getBoundingClientRect = function () { const i = this.parentNode ? [...this.parentNode.children].indexOf(this) : 0; const top = this.classList.contains("result-item") && i > 0 ? 1000 : 0; return { top, bottom: top + 100, left: 0, right: 600, width: 600, height: 100, x: 0, y: top }; };
  const mos = [];
  class MO { constructor(cb) { mos.push(cb); } observe() {} disconnect() {} takeRecords() { return []; } }
  const scope = new Proxy(win, { has: () => true, get: (t, k) => { if (k === "MutationObserver") return MO; if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = Reflect.get(t, k); return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v; }, set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.__ctAIW = win.__ctAIW = new Map(); globalThis.__ctPUBW = win.__ctPUBW = new Map();
  new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8")}\n}`)(scope);
  for (let i = 0; i < 10 && !document.querySelector(".ct-glance"); i++) {
    await new Promise((r) => setTimeout(r, 30));
    mos.forEach((cb) => cb([])); // stands in for degoog's redraws
  }
  const card = document.querySelector("#results-list > .ct-glance");
  win.HTMLElement.prototype.getBoundingClientRect = gbcr0;
  expect(asked.some((q) => /bridge product /.test(q))).toBe(true); // the same ask brings repo and JSON-LD cards
  expect(card).toBeNull(); // task 241: product cards are cut (useful on 2/8 of the exam's rows): the AI answers
});

// Task 220 (replaces Round 2 rule 13's ✦ swap): the glance card ends in "Ask a follow-up"; the answer lands under the
// facts (which stay), retried once when empty; no ✦ button, no back arrow
test("page: glance card asks a follow-up under its facts (checked /aiw, task 242), never swaps", async () => {
  const win = new Window({ url: "https://degoog.local/search?q=obs%20studio", width: 1400, height: 900 });
  const { document } = win;
  win.localStorage.setItem("ct-sites-auto", JSON.stringify({ auto: [], ai: { on: true } }));
  document.body.innerHTML = '<div id="results-tabs"><div class="results-tab active" data-type="web">All</div></div><div id="results-list"><div class="result-item" data-result-url="https://usa.yamaha.com/dbr10"><a class="result-title" href="https://usa.yamaha.com/dbr10">DBR10</a><p class="result-snippet">Powered speaker</p></div><div class="result-item" data-result-url="https://shop.example.com/dbr10"><a class="result-title" href="https://shop.example.com/dbr10">DBR10 deal</a><p class="result-snippet">Speaker</p></div></div>';
  let asks = 0;
  win.fetch = async (url, init) => {
    const q = init && init.body ? JSON.parse(init.body).query || "" : "";
    let out = {};
    if (/bridge needs /.test(q)) out = { n: { f: { video: 0.1, image: 0.1, text: 0.8 }, n: {}, b: { web: 0.5, product: 0.9, info: 0.2 }, s: {}, cut: 0.2 } };
    // task 241: product cards are cut; a repo card (same ask) carries the follow-up
    if (/bridge product /.test(q)) out = { src: { name: "OBS Studio", what: "live streaming and recording software", facts: [{ k: "Stars", v: "62k" }, { k: "Language", v: "C" }, { k: "Latest version", v: "31.0.2" }], src: { t: "GitHub", u: "https://github.com/obsproject/obs-studio" } } };
    if (/bridge aiw /.test(q)) out = asks++ ? { t: "A 10-inch powered PA speaker.", d: 1, x: 0 } : { t: "", d: 0, x: 0 }; // task 242: long-polled /aiw
    return new win.Response(JSON.stringify({ html: JSON.stringify(out).replace(/&/g, "&amp;").replace(/</g, "&lt;") }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  win.matchMedia = (m) => ({ matches: /min-width: 1180px/.test(m), addEventListener() {}, removeEventListener() {} });
  const gbcr0 = win.HTMLElement.prototype.getBoundingClientRect;
  win.HTMLElement.prototype.getBoundingClientRect = function () { const i = this.parentNode ? [...this.parentNode.children].indexOf(this) : 0; const top = this.classList.contains("result-item") && i > 0 ? 1000 : 0; return { top, bottom: top + 100, left: 0, right: 600, width: 600, height: 100, x: 0, y: top }; };
  const mos = [];
  class MO { constructor(cb) { mos.push(cb); } observe() {} disconnect() {} takeRecords() { return []; } }
  const scope = new Proxy(win, { has: () => true, get: (t, k) => { if (k === "MutationObserver") return MO; if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = Reflect.get(t, k); return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v; }, set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.__ctAIW = win.__ctAIW = new Map(); globalThis.__ctPUBW = win.__ctPUBW = new Map();
  new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8")}\n}`)(scope);
  for (let i = 0; i < 10 && !document.querySelector(".ct-glance"); i++) { await new Promise((r) => setTimeout(r, 30)); mos.forEach((cb) => cb([])); }
  win.HTMLElement.prototype.getBoundingClientRect = gbcr0;
  const card = document.querySelector(".ct-glance");
  expect(card).toBeTruthy();
  expect(card.querySelector(".ct-gl-ask, .ct-gl-back")).toBeNull();
  const fa = card.querySelector(".ct-fa");
  expect(fa && fa.querySelector(".ct-aiw-in").placeholder).toBe("Ask a follow-up");
  expect(asks).toBe(0); // nothing asked until you ask
  const facts = card.querySelector(".ct-gl-facts, .ct-kp-head");
  fa.querySelector(".ct-aiw-in").value = "how loud is it";
  fa.querySelector(".ct-aiw-ask").dispatchEvent(new win.Event("submit", { bubbles: true, cancelable: true }));
  expect(fa.querySelector(".ct-fa-turn .ct-ai-line")).toBeTruthy(); // waits
  for (let i = 0; i < 10 && fa.querySelector(".ct-fa-turn .ct-ai-line"); i++) await new Promise((r) => setTimeout(r, 20));
  expect(asks).toBe(2); // asked again until the answer ended
  expect(fa.querySelector(".ct-fa-a").textContent).toBe("A 10-inch powered PA speaker.");
  expect(facts.isConnected && facts.parentNode === card).toBe(true);
  expect(card.classList.contains("ct-gl-ai")).toBe(false);
});

test("flag: a fixed report shows one small note at the bottom (told once by the server)", async () => {
  const win = new Window({ url: "https://degoog.local/search?q=kalimba" });
  const { document } = win;
  document.body.innerHTML = '<div id="results-tabs"></div><div id="results-list"></div>';
  let asked = 0;
  win.fetch = async (url, init) => {
    const q = init && init.body ? JSON.parse(init.body).query || "" : "";
    let out = { ok: 1 };
    if (/bridge fixednews /.test(q)) out = asked++ ? { items: [] } : { items: [{ ver: "v93", what: "porn under kalimba" }] };
    return new win.Response(JSON.stringify({ html: JSON.stringify(out).replace(/&/g, "&amp;").replace(/</g, "&lt;") }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  class MO { constructor() {} observe() {} disconnect() {} takeRecords() { return []; } }
  const scope = new Proxy(win, { has: () => true, get: (t, k) => { if (k === "MutationObserver") return MO; if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = Reflect.get(t, k); return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v; }, set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.__ctAIW = win.__ctAIW = new Map(); globalThis.__ctPUBW = win.__ctPUBW = new Map();
  new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8")}\n}`)(scope);
  await new Promise((r) => setTimeout(r, 30));
  const n = document.getElementById("ct-fixed");
  expect(n && n.getAttribute("role")).toBe("status");
  expect(n.textContent).toContain("Fixed in v93");
  expect(n.textContent).toContain("porn under kalimba");
  expect(asked).toBe(1);
  await win.happyDOM.close();
});

import { flagSnapClean } from "../files/index.js";
test("flag: layout snapshots ride along, clipped; the newest report keeps its full item list", () => {
  const snap = flagSnapClean([{ state: "closed", view: "390x844", gap: 15.6, bugs: ["past the right edge by 8px: div.ct-row"], items: Array.from({ length: 300 }, (_, i) => `div ${i}`) }, { state: "open", bugs: [] }, { x: 1 }]);
  expect(snap.length).toBe(2);
  expect(snap[0].items.length).toBe(160);
  expect(snap[0].gap).toBe(16);
  const f = (i) => ({ id: i, t: i, q: `q${i}`, type: "web", note: "", top: [], snap });
  const p = flagPrompt([f(1), f(2)], "");
  const j = JSON.parse(p.slice(p.indexOf("{")));
  expect(j.flags[1].snap[0].items.length).toBe(160);
  expect(j.flags[1].snap[0].bugs[0]).toContain("past the right edge");
});

test("flag: only the reports a send carried are marked sent; ids stay unique", async () => {
  process.env.CT_NO_TIMERS = "1";
  const fs = await import("node:fs"), os = await import("node:os"), path = await import("node:path");
  const srv = await import("../files/index.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-flags-"));
  srv._setDegoog({}, dir);
  const rt = (p) => srv.routes.find((x) => x.path === p);
  const save = (q, top) => rt("/flag").handler(new Request("http://l/flag", { method: "POST", body: JSON.stringify({ q, top }) }));
  const flags = async (qs) => (await (await rt("/flags").handler(new Request("http://l/flags?" + qs, { method: "POST" }))).json());
  await Promise.all([1, 2, 3, 4, 5].map((i) => save("q" + i)));
  for (let i = 6; i <= 25; i++) await save("q" + i, [{ ai: "", title: "t", url: "https://a.com/" }]);
  const all = (await flags("")).flags;
  expect(new Set(all.map((f) => f.id)).size).toBe(25);
  expect(all[24].top[0].ai).toBe(null);
  const p = await flags("prompt=1");
  const ids = p.ids.split(",");
  expect(ids.length).toBe(20); expect(p.more).toBe(5);
  await save("late"); // saved while the send runs
  await flags("sent=1&issue=0&ids=" + p.ids);
  const left = (await flags("")).flags.map((f) => f.q);
  expect(left).toEqual(["q1", "q2", "q3", "q4", "q5", "late"].filter((q) => !ids.includes(String(all.find((f) => f.q === q)?.id))));
  expect(left).toContain("late");
});

test("flag: the PC job's reason a send failed shows on /status until the next send succeeds (v106)", async () => {
  const srv = await import("../files/index.js");
  const rt = (p) => srv.routes.find((x) => x.path === p);
  const flags = async (qs) => (await (await rt("/flags").handler(new Request("http://l/flags?" + qs, { method: "POST" }))).json());
  const status = async () => (await (await rt("/status").handler(new Request("http://l/status"))).json());
  expect((await flags("why=" + encodeURIComponent("reports not sent: claude -p gave no answer in 20 min"))).ok).toBe(true);
  expect((await status()).job.failed).toMatch(/Z reports not sent: claude -p gave no answer in 20 min$/);
  await flags("sent=1&issue=0&ids=0");
  expect((await status()).job.failed).toBeUndefined();
});

test("flag: the last send's cost and prompt size show on /status (job.cost, job.chars; NEXT task 6)", async () => {
  const srv = await import("../files/index.js");
  const rt = (p) => srv.routes.find((x) => x.path === p);
  const flags = async (qs) => (await (await rt("/flags").handler(new Request("http://l/flags?" + qs, { method: "POST" }))).json());
  const status = async () => (await (await rt("/status").handler(new Request("http://l/status"))).json());
  const p = await flags("prompt=1");
  await flags("sent=1&issue=0&ids=0&cost=0.123456");
  const j = (await status()).job;
  expect(j.cost).toBe(0.1235); expect(j.chars).toBe(p.prompt.length);
  await flags("sent=1&issue=0&ids=0&cost="); // claude gave no cost: none shown, not a stale one
  expect((await status()).job.cost).toBeUndefined();
});

test("flag: handled reports are cleared from the server once their release is installed and told", async () => {
  const srv = await import("../files/index.js");
  const list = [{ id: 1, q: "a" }, { id: 2, q: "b" }, { id: 3, q: "c", handed: 5 }, { id: 4, q: "d" }];
  const items = srv.fixedNews(list, { 1: "v101", 2: "-" });
  expect(items.map((x) => x.ver)).toEqual(["v101"]); // "-" = handled, nothing to tell
  expect(srv.flagPrune(list).map((f) => f.id)).toEqual([3, 4]);
});

test("flag: the interaction log (v111) is cleaned, changes only, and rides only on the newest report", async () => {
  const { flagLogClean, flagPick } = await import("../files/index.js");
  const g = flagLogClean({ at: 900.4, base: { vv: [664, 0], sc: [12.4, 9] }, ev: [[0, "vv", 664, 0], [5, "vv", 664, 0], [10, "f", "textarea"], [20.6, "sc", 240.4], [30, "d", 10, 20, "button.ct-flag-cat"], [40, "zz", 1], "bad", [50, "m", "#ct-flagbox", 300, 200], [60, "m", "#ct-flagbox", 300, 200], [70, "e", "x".repeat(300)]] });
  expect(g.ev.map((e) => e[1])).toEqual(["vv", "f", "sc", "d", "m", "e"]); // repeat vv / m dropped, unknown kinds dropped
  expect(g.ev[2]).toEqual([21, "sc", 240.4]);
  expect(g.ev[3]).toEqual([30, "d", 10, 20, "button.ct-flag-cat"]); // no empty "near"
  expect(g.ev[5][2].length).toBe(80);
  expect(g.base).toEqual({ vv: [664, 0], sc: [12.4, 9] });
  expect(flagLogClean({ ev: "x" })).toBe(null);
  const f = (i) => ({ id: i, t: i, q: `q${i}`, type: "web", note: "", top: [], log: g });
  const j = JSON.parse((({ text }) => text.slice(text.indexOf("{")))(flagPick([f(1), f(2)], "")));
  expect(j.flags[0].log).toBeUndefined();
  expect(j.flags[1].log.ev.length).toBe(6);
});

test("report prompt (v184): open snapshot = only what changed, short addresses, no repeated titles, newest whole", async () => {
  const { flagPick } = await import("../files/index.js");
  const items = Array.from({ length: 150 }, (_, i) => `div.r${i} 0,${i * 20} 300x20 "result text number ${i}"`);
  const f = (id) => ({ id, t: 0, q: "q", type: "web", cats: ["layout"], note: "n", ctx: { vw: 390, phone: false, boxes: [], batches: 0 },
    snap: [{ state: "closed", view: "v", ua: "", gap: 4, bugs: ["text cut off: x"], items }, { state: "open", view: "v", gap: null, bugs: [], items: [...items, 'div#ct-flagbox 0,0 390x300 "Report"'] }],
    top: [{ ai: 0.4, title: "Title A", url: "https://www.a.com/p?utm_source=x&id=1" }], page: ["result a.com | Title A | snip"], log: { ev: [[1, "f", "x"]] } });
  const j = JSON.parse((({ text }) => text.slice(text.indexOf("{")))(flagPick([f(1), f(2)], "")));
  const n = j.flags.at(-1);
  expect(n.snap[0].items.length).toBe(150);
  expect(n.snap[1].itemsNew).toEqual(['div#ct-flagbox 0,0 390x300 "Report"']);
  expect(n.snap[0].bugs).toEqual(["text cut off: x"]);
  expect(n.top[0]).toEqual({ ai: 0.4, url: "a.com/p?id=1" });
  expect(n.ctx).toEqual({ vw: 390 });
  expect(n.note).toBe("n"); expect(n.log.ev.length).toBe(1);
});

// NEXT task 31 (Alex: "get rid of that things need shit. completely"): even with notes on the PC and a server that would
// answer, no page draws them or asks for them, and the server has no route or style for them
test("needs: nothing about Needs Alex or PC notes ever reaches a degoog page (task 31)", async () => {
  const msg = "the AI part is down. Say 'AI is down' in the degoog control chat.";
  for (const url of ["https://degoog.local/search?q=kalimba", "https://degoog.local/search?q=kalimba&type=images", "https://degoog.local/"]) {
    const win = new Window({ url });
    const { document } = win;
    document.body.innerHTML = '<div id="results-tabs"></div><div id="results-layout"><div id="results-main"><div id="at-a-glance"></div><div id="results-list"></div></div></div>';
    let asked = 0;
    win.fetch = async (u, init) => {
      const q = init && init.body ? JSON.parse(init.body).query || "" : "";
      let out = { ok: 1 };
      if (/bridge needsnews /.test(q)) { asked++; out = { items: [msg] }; }
      return new win.Response(JSON.stringify({ html: JSON.stringify(out).replace(/&/g, "&amp;").replace(/</g, "&lt;") }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    class MO { constructor() {} observe() {} disconnect() {} takeRecords() { return []; } }
    const scope = new Proxy(win, { has: () => true, get: (t, k) => { if (k === "MutationObserver") return MO; if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = Reflect.get(t, k); return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v; }, set: (t, k, v) => { t[k] = v; return true; } });
    globalThis.__ctAIW = win.__ctAIW = new Map(); globalThis.__ctPUBW = win.__ctPUBW = new Map();
    new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8")}\n}`)(scope);
    await new Promise((r) => setTimeout(r, 30));
    expect(asked).toBe(0);
    expect(document.body.textContent).not.toContain("AI is down");
    await win.happyDOM.close();
  }
  const srv = await import("../files/index.js");
  expect(srv.routes.some((x) => x.path === "/needsnews")).toBe(false);
  expect(fs.readFileSync(new URL("../files/custom.css", import.meta.url), "utf8")).not.toMatch(/ct-needs/);
});

test("needs: the PC job's notes and lane starts reach only the status feed (needsPc, job.lanes)", async () => {
  const fs2 = await import("node:fs"), os = await import("node:os"), path = await import("node:path");
  const srv = await import("../files/index.js");
  const dir = fs2.mkdtempSync(path.join(os.tmpdir(), "ct-needs-"));
  srv._setDegoog({}, dir);
  const ll = Array.from({ length: 10 }, (_, i) => `2026-12-07T21:0${i}:00 lanes this wake: started none; not started: 22 area pcjob busy ${i}`);
  fs2.writeFileSync(`${dir}/needs.json`, JSON.stringify({ pc: ["2026-12-07 03:31 UTC the AI part is down."], lanes: ll }));
  expect(srv.needsRead().pc).toEqual(["2026-12-07 03:31 UTC the AI part is down."]);
  expect(srv.needsRead().lanes).toEqual(ll.slice(-8));
  fs2.writeFileSync(`${dir}/needs.json`, JSON.stringify({ pc: [] }));
  expect(srv.needsRead().lanes).toEqual([]);
  expect(srv.needsRead().at).toBe("");   // task 138: job.at = the PC job's last write (a dead job shows)
  fs2.writeFileSync(`${dir}/needs.json`, JSON.stringify({ at: "2026-12-19T06:00:00.1234567Z" }));
  expect(srv.needsRead().at).toBe("2026-12-19T06:00:00.1234567Z");
  fs2.writeFileSync(`${dir}/needs.json`, JSON.stringify({ at: "<b>x</b>" }));
  expect(srv.needsRead().at).toBe("");
});

test("status feed (task 224): probe rows, every m75 reason and the phone rows reach the feed whole, never cut at 1500 characters", async () => {
  const srv = await import("../files/index.js");
  const m75 = Object.fromEntries(Array.from({ length: 36 }, (_, i) => [`search number ${i}`, `ok g:- d:search number ${i} b:t0c3:word${i}`]));
  m75.gb = Object.fromEntries(Array.from({ length: 36 }, (_, i) => [`s${i}`, `t${i}c${i}:wordnumber${i}`]));
  const m165 = { fail: Array.from({ length: 30 }, (_, i) => `place: iceland ${i} = m:step ${i}`), ms: { place: 4321 } };
  const spd = { pg: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`web|phone${i}`, { n: 9, load: [100, 200], first: [50, 90], box: [40, 80], note: "z".repeat(150) }])), mean: { mn: 5, mmiss: 1, mw: [10, 20] } };
  const st = { ver: "v1", probe: { m75, m165 }, spd, flags: 0 };
  const s = srv.statusSplit(st), all = [s.core, ...s.parts];
  for (const m of all) expect(Buffer.byteLength(m)).toBeLessThanOrEqual(3900);
  const deep = (a, b) => (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b) ? Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, k in b ? deep(a[k], b[k]) : a[k]])) : b);
  let merged = {};
  for (const m of all) { const j = JSON.parse(m); delete j.part; delete j.more; merged = deep(merged, j); }
  expect(merged.probe).toEqual(st.probe);
  expect(merged.spd).toEqual(st.spd);
});

test("status feed (NEXT task 28): every message fits ntfy's 4096 bytes, waits are read, PS string objects are plain", async () => {
  const fs2 = await import("node:fs"), os = await import("node:os"), path = await import("node:path");
  const srv = await import("../files/index.js");
  const big = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`k${i}`, { p10: 9.14, new10: 62.8, ms: 165 }]));
  const st = { ver: "v1", job: { lanes: Array(8).fill("x".repeat(200)) }, issue: "", etrial: big, actw: { at: "456/456", a: "y".repeat(2000) }, flags: 0 };
  const s = srv.statusSplit(st), all = [s.core, ...s.parts];
  for (const m of all) expect(Buffer.byteLength(m)).toBeLessThanOrEqual(3900);
  const merged = {};
  for (const m of all) for (const [k, v] of Object.entries(JSON.parse(m))) merged[k] = v && typeof v === "object" && !Array.isArray(v) ? { ...merged[k], ...v } : v;
  expect(JSON.parse(s.core).job.lanes.length).toBe(8);
  expect(Object.keys(merged.etrial).length).toBe(150);
  expect(merged.actw.at).toBe("456/456");
  const w = { actw: { at: "456/456" }, fill: { a: "n31 x", b: "n40", c: "n2" }, rk: { nav: { n: 16 }, info: { pg: "7/65" } }, needsPc: ["the PC is signed out"], job: { lanes: ["lane started: task 3 (opus)"] } };
  for (const e of ["actw.at=456/456", "fill.*>=30 x2", "rk.nav.n>=30 or rk.info.pg>=30", "needsPc~signed", "job.lanes~lane started: task"]) expect(srv.waitMet(w, e)).toBe(true);
  for (const e of ["fill.*>=30 x3", "rk.nav.n>=30", "no.such>=1", "manual", ""]) expect(srv.waitMet(w, e)).toBe(false);
  const dir = fs2.mkdtempSync(path.join(os.tmpdir(), "ct-needs-"));
  srv._setDegoog({}, dir);
  fs2.writeFileSync(`${dir}/needs.json`, JSON.stringify({ pc: [{ value: "a b", PSPath: "x" }], lanes: [{ value: "lane started: task 3", PSPath: "x" }], waits: [{ n: "24", when: "actw.at=456/456" }] }));
  expect(srv.needsRead().pc).toEqual(["a b"]);
  expect(srv.needsRead().lanes).toEqual(["lane started: task 3"]);
  expect(srv.needsRead().waits).toEqual([{ n: "24", when: "actw.at=456/456" }]);
  // a wait is checked whenever the status is read, not only when a post goes out: with ntfy over its daily limit six tasks stood still (2026-12-23)
  fs2.writeFileSync(`${dir}/needs.json`, JSON.stringify({ lanes: ["runner: started"], waits: [{ n: "151", when: "job.lanes~runner: started" }, { n: "9", when: "job.lanes~nope" }] }));
  srv.NTFY.hit = Date.now();
  await (await import("../files/index.js")).routes.find((x) => x.path === "/status").handler(new Request("http://x/status")); srv.NTFY.hit = 0;
  expect(JSON.parse(fs2.readFileSync(`${dir}/pc.json`, "utf8")).met).toEqual(["151"]);
  const push = fs2.readFileSync(path.join(import.meta.dir, "../files/server/12-feed.js"), "utf8").split("const statusPush =")[1];
  expect(push.indexOf("await statusText()")).toBeLessThan(push.indexOf("QUIET_429")); // the PC job's own call (push=1) checks them too
});

// NEXT task 33 (Alex: "i just got a couldnt send error in reports"): degoog restarting for an update never fails a report
const outPage = async (win, answer, other) => {
  const { document } = win;
  document.body.innerHTML = '<div id="results-header"><div id="results-search-bar"></div><a id="nav-settings-results" href="/settings"></a></div><div id="results-tabs"><div class="results-tab active" data-type="web">All</div></div><div id="results-list"><div class="result-item" data-result-url="https://www.nike.com/"><a class="result-title" href="https://www.nike.com/">Nike</a></div></div>';
  win.fetch = async (url, init) => {
    const q = init && init.body ? JSON.parse(init.body).query || "" : "";
    if (other && String(url).startsWith("/api/settings/")) return other(String(url), init);
    const a = /bridge flag __body/.test(q) ? answer(JSON.parse(new URLSearchParams(q.replace(/^!cleantitles bridge flag /, "")).get("__body"))) : { out: {} };
    return new win.Response(JSON.stringify({ html: JSON.stringify(a.out || {}) }), { status: a.status || 200 });
  };
  class MO { observe() {} disconnect() {} takeRecords() { return []; } }
  const scope = new Proxy(win, { has: () => true, get: (t, k) => { if (k === "MutationObserver") return MO; if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = Reflect.get(t, k); return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v; }, set: (t, k, v) => { t[k] = v; return true; } });
  globalThis.__ctAIW = win.__ctAIW = new Map(); globalThis.__ctPUBW = win.__ctPUBW = new Map();
  new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8")}\n}`)(scope);
  await new Promise((r) => setTimeout(r, 30));
  return async (note) => {
    document.getElementById("ct-flag").click();
    const box = document.getElementById("ct-flagbox");
    box.querySelector("textarea").value = note;
    box.dispatchEvent(new win.Event("submit", { cancelable: true }));
    await new Promise((r) => setTimeout(r, 30));
  };
};
test("flag: unsent while degoog is down, sent by itself after a reload, once; the error only for a real refusal", async () => {
  const url = "https://degoog.local/search?q=nike%20shoes", got = [];
  // restarting: no connection, then 502 from in front of it, then up but the plugin not loaded yet
  for (const down of [() => { throw new TypeError("Load failed"); }, () => ({ status: 502 }), () => ({ status: 404 })]) {
    const a = new Window({ url });
    await (await outPage(a, down))("broken");
    expect(a.document.getElementById("ct-flagbox")).toBe(null); // no "Couldn't send"
    const kept = a.localStorage.getItem("ct-outbox");
    expect(JSON.parse(kept).length).toBe(1);
    await a.happyDOM.close();
    const b = new Window({ url }); // the reload
    b.localStorage.setItem("ct-outbox", kept);
    const n = got.length;
    await outPage(b, (d) => { got.push(d); return { out: { n: 1 } }; });
    expect(got.length).toBe(n + 1); expect(got[n].note).toBe("broken"); expect(got[n].cid).toBeTruthy();
    expect(b.localStorage.getItem("ct-outbox")).toBe(null);
    b.dispatchEvent(new b.Event("online")); b.dispatchEvent(new b.Event("pageshow"));
    await new Promise((r) => setTimeout(r, 30));
    expect(got.length).toBe(n + 1);
    await b.happyDOM.close();
  }
  const w = new Window({ url });
  await (await outPage(w, () => ({ status: 413 })))("too big");
  expect(w.document.querySelector("#ct-flagbox .ct-flag-st").textContent).toBe("Couldn't send. Try again.");
  expect(w.document.querySelector("#ct-flagbox textarea").value).toBe("too big");
  expect(w.localStorage.getItem("ct-outbox")).toBe(null);
  await w.happyDOM.close();
});
test("flag: the server saves a report sent twice only once, with the time it was sent", async () => {
  const dir = fs.mkdtempSync(require("node:path").join(require("node:os").tmpdir(), "ctflag-"));
  srv._setDegoog(null, dir);
  const at = Date.now() - 60000;
  const send = () => srv.default.execute(`bridge flag ${new URLSearchParams({ __body: JSON.stringify({ cid: "c-1", at, q: "once only", note: "x" }) })}`);
  await send(); await send();
  const list = JSON.parse(fs.readFileSync(`${dir}/flags.json`, "utf8")).list.filter((f) => f.q === "once only");
  expect(list.length).toBe(1); expect(list[0].t).toBe(at);
});
test("flag: a Hide tap while degoog is down is kept and saved by itself", async () => {
  const url = "https://degoog.local/search?q=nike%20shoes", sent = [];
  const tap = async (win) => {
    win.document.getElementById("results-list").insertAdjacentHTML("beforeend", '<div class="result-actions" data-host="nike.com"><div class="result-actions-menu"><div class="ct-seg"><button class="ct-seg-b" data-ct-site="hide">Hide</button></div></div></div>');
    win.document.querySelector(".ct-seg-b").click();
    await new Promise((r) => setTimeout(r, 30));
  };
  const a = new Window({ url });
  await outPage(a, () => ({ out: {} }), () => { throw new TypeError("Load failed"); });
  await tap(a);
  expect(a.document.querySelector(".ct-seg-note")).toBe(null);
  const kept = a.localStorage.getItem("ct-outbox");
  expect(JSON.parse(kept)[0].d).toEqual({ site: "nike.com", pref: "hide", was: false });
  await a.happyDOM.close();
  const b = new Window({ url });
  b.localStorage.setItem("ct-outbox", kept);
  await outPage(b, () => ({ out: {} }), (u, init) => { sent.push(JSON.parse(init.body)); return new b.Response("{}"); });
  expect(sent.map((x) => x.source)).toEqual(["nike.com"]);
  expect(b.localStorage.getItem("ct-outbox")).toBe(null);
  await b.happyDOM.close();
});

test("flag: one-time re-send (task 47): sent-but-unfixed reports wait again, once per token; fixed/told stay handled", async () => {
  const { flagResend, FLAG_RESEND } = await import("../files/index.js");
  const F = { list: [{ id: 1, handed: 5 }, { id: 2, handed: 5, told: 6 }, { id: 3, handed: 5 }, { id: 4 }] };
  expect(flagResend(F, FLAG_RESEND, { 3: "v200" })).toBe(1);
  expect(F.list.map((f) => !!f.handed)).toEqual([false, true, true, false]);
  F.list[0].handed = 9;
  expect(flagResend(F, FLAG_RESEND, {})).toBe(0); // same token: never again
  expect(F.list[0].handed).toBe(9);
});

// ===== v236 (NEXT task 36): pictures of the screen =====
import { shotPart, shotSeal, shotOpen, shotLinks, flagReady, SHOT_WAIT } from "../files/index.js";
const pngOf = (w, h) => { const b = Buffer.alloc(64); b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(0x0d0a1a0a, 4); b.writeUInt32BE(13, 8); b.write("IHDR", 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
test("v236 ⚑ picture: parts -> PNG on the server, its size from the PNG, report waits for it at most SHOT_WAIT", () => {
  const F = { list: [{ id: 111, t: 1000, saved: 1000, cid: "c1", shotsWant: 2, q: "q" }] };
  expect(flagReady(F.list[0], 2000)).toBe(false);
  expect(flagReady(F.list[0], 1000 + SHOT_WAIT)).toBe(true); // goes without them after the wait
  const b64 = pngOf(390, 844).toString("base64"), half = Math.ceil(b64.length / 2);
  expect(shotPart(F, { cid: "nope", state: "closed", i: 0, n: 1, part: b64 })).toBe("no report");
  expect(shotPart(F, { cid: "c1", state: "closed", i: 1, n: 2, part: b64.slice(half), w: 1, h: 1 })).toBe("");
  expect(shotPart(F, { cid: "c1", state: "closed", i: 0, n: 2, part: b64.slice(0, half) })).toBe("done");
  expect(F.list[0].shots.closed).toMatchObject({ w: 390, h: 844, bytes: 64 });
  expect(flagReady(F.list[0], 2000)).toBe(false);
  expect(shotPart(F, { cid: "c1", state: "open", err: "svg would not load", ms: 30 })).toBe("done");
  expect(F.list[0].shots.open).toEqual({ err: "svg would not load", ms: 30 });
  expect(flagReady(F.list[0], 2000)).toBe(true);
  expect(shotPart(F, { cid: "c1", state: "open", i: 0, n: 1, part: "<script>" })).toBe("done"); // already there: ignored
  expect(shotPart({ list: [{ id: 2, cid: "c2" }] }, { cid: "c2", state: "open", i: 0, n: 1, part: "@@" })).toBe("bad part");
  // a report without pictures (old page) is ready at once
  expect(flagReady({ id: 3, t: 5 }, 6)).toBe(true);
});
test("v236 ⚑ picture: encrypted hand-off round trip, link + key in the prompt, upload failure named", async () => {
  const png = pngOf(1280, 800), { blob, key } = shotSeal(png);
  expect(blob.includes(png.subarray(12, 24))).toBe(false); // ntfy sees no PNG
  expect(shotOpen(blob, key).equals(png)).toBe(true);
  expect(() => shotOpen(blob, shotSeal(png).key)).toThrow(); // another key fails, never garbage
  const f = { id: 222, t: 0, q: "q", type: "web", cats: [], note: "n", shots: { open: { err: "timeout", ms: 4000 } } };
  const links = await shotLinks(f, async () => "https://ntfy.sh/file/abc.bin");
  expect(links).toEqual([{ s: "open", err: "timeout", ms: 4000 }]);
  const p = flagPrompt([{ ...f, links: [{ s: "closed", w: 390, h: 844, ms: 300, url: "https://ntfy.sh/file/abc.bin", k: key }] }], "");
  expect(p).toContain("https://ntfy.sh/file/abc.bin"); expect(p).toContain(key);
  expect(flagPrompt([{ ...f }], "")).not.toContain("shots =");
});

test("status feed quota (v237): only key changes post at once, the rest every 20 min, force = changed or 1 h old", async () => {
  const srv = await import("../files/index.js");
  const a = JSON.stringify({ ver: "v1", flags: 0, eng: { x: 1 } }), b = JSON.stringify({ ver: "v1", flags: 0, eng: { x: 2 } }), c = JSON.stringify({ ver: "v1", flags: 1, eng: { x: 2 } });
  const t = 1e12, st = { last: a, lastKey: srv.statusKey(a), at: t };
  expect(srv.statusWhen(t + 60e3, { ...st, txt: a, force: true }).post).toBe(false); // a PC wake with nothing new
  expect(srv.statusWhen(t + 3601e3, { ...st, txt: a, force: true }).post).toBe(true);
  const h = srv.statusWhen(t + 60e3, { ...st, txt: b }); // an engine flip: held, retried once the gap is over
  expect(h.post).toBe(false); expect(h.at).toBe(59 * 60e3);
  expect(srv.statusWhen(t + 60 * 60e3, { ...st, txt: b }).post).toBe(true);
  expect(srv.statusWhen(t + 1000, { ...st, txt: c }).post).toBe(true); // a report waiting: at once
  expect(srv.statusWhen(t + 1000, { ...st, txt: c, quiet: t + 5000 }).post).toBe(false); // after a 429
  srv.NTFY.log.length = 0; for (let i = 0; i < srv.FEED_DAY; i++) srv.NTFY.log.push(t); // task 59: the feed's share of the day is counted
  expect(srv.ntfyUsed(t + 1000)).toBe(srv.FEED_DAY); expect(srv.ntfyUsed(t + 864e5 + 1)).toBe(0); srv.NTFY.log.length = 0;
  // it survives a restart: in memory it began at 0 after each of 22 installs in a day, ntfy refused the rest (2026-12-23)
  srv.NTFY.log.push(Date.now()); srv.NTFY.st = 5; srv.ntfySave(); srv.NTFY.log = []; srv.NTFY.st = 0; srv.ntfyLoad(); expect([srv.NTFY.log.length, srv.NTFY.st]).toEqual([1, 5]); srv.NTFY.log.length = 0; srv.NTFY.st = 0; srv.ntfySave();
});

test("v257 (Round 2 rule 3): fact labels carry meaning icons (clock/people/flame; pin/phone replace Address/Phone)", async () => {
  const src = await Bun.file(new URL("../files/ct-page.js", import.meta.url)).text();
  for (const k of ["Total time", "Serves", "Calories", "Address", "Phone", "Hours", "Length"]) expect(src).toMatch(new RegExp(`FL_ICON = \\{[^\\n]*${k}:|FL_ICON = \\{[^\\n]*"${k}":`));
  expect(src).toContain("FL_ONLY");
});

// task 60: a scroll counts as "while typing" only right after typing in the focused field (a wheel scroll with the ⚑
// box merely focused made 30 false reports)
test("flag: recBugs ignores a scroll with the box only focused", () => {
  const src = fs.readFileSync(new URL("../files/page/06-flag.js", import.meta.url), "utf8");
  const body = src.slice(src.indexOf("const recBugs ="), src.indexOf("const snapTake ="));
  const recBugs = new Function("TAPRE", body + "; return recBugs;")(/./);
  const F = "textarea#ct-flagtext";
  const wheel = [[0, "f", F], [100, "sc", 300], [200, "sc", 792], [900, "sc", 0]];
  expect(recBugs(wheel, {}, 1000)).toEqual([]);
  const typed = [[0, "f", F], [100, "k", F], [400, "sc", 120]];
  expect(recBugs(typed, {}, 1000)).toEqual([`page scrolled while typing in ${F}: 0 -> 120`]);
  expect(recBugs([[0, "f", F], [100, "k", F], [3000, "sc", 120]], {}, 4000)).toEqual([]);
});

// Round 2 rule 5 (task 41): "X vs Y" of one kind = the compare card in the top box, mirrored rows from both cards
test("page: X vs Y gets no compare card (task 241: cut, the AI answers)", async () => {
  const win = new Window({ url: "https://degoog.local/search?q=inception%20vs%20interstellar", width: 1400, height: 900 });
  const { document } = win;
  const r = (u, t) => `<div class="result-item" data-result-url="${u}"><a class="result-title" href="${u}">${t}</a><p class="result-snippet">${t}, two Christopher Nolan films compared.</p></div>`;
  document.body.innerHTML = '<div id="results-tabs"><div class="results-tab active" data-type="web">All</div></div><div id="at-a-glance"></div><div id="results-list">' + [r("https://a.com/1", "Inception vs Interstellar film"), r("https://b.com/2", "Inception or Interstellar: which film"), r("https://c.com/3", "Interstellar vs Inception film ranking"), r("https://d.com/4", "Inception vs Interstellar film debate")].join("") + "</div>";
  const asks = [];
  const film = (qid, name, rel, len) => ({ qid, title: name, name, type: "film", desc: "2010 film", facts: [{ k: "Released", v: rel }, { k: "Director", v: "Christopher Nolan" }, { k: "Length", v: len }] });
  win.fetch = async (url, init) => {
    const q = init && init.body ? JSON.parse(init.body).query || "" : "";
    let out = {};
    asks.push(q);
    if (/bridge kpvs /.test(q)) out = { a: film("Q25188", "Inception", "2010", "148 min"), b: { ...film("Q13417189", "Interstellar", "2014", "169 min"), desc: "2014 film" } };
    if (/bridge aiw /.test(q)) out = { t: "Interstellar runs longer; both are Christopher Nolan films.", d: 1, x: 0 }; // the AI answer takes the box
    return new win.Response(JSON.stringify({ html: JSON.stringify(out).replace(/&/g, "&amp;").replace(/</g, "&lt;") }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  win.matchMedia = (m) => ({ matches: /min-width: 1180px/.test(m), addEventListener() {}, removeEventListener() {} });
  const mos = [];
  class MO { constructor(cb) { mos.push(cb); } observe() {} disconnect() {} takeRecords() { return []; } }
  const scope = new Proxy(win, { has: () => true, get: (t, k) => { if (k === "MutationObserver") return MO; if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = Reflect.get(t, k); return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v; } });
  globalThis.__ctAIW = win.__ctAIW = new Map(); globalThis.__ctPUBW = win.__ctPUBW = new Map();
  new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${fs.readFileSync(new URL("../files/ct-page.js", import.meta.url), "utf8")}\n}`)(scope);
  for (let i = 0; i < 10 && !document.querySelector(".ct-cmp"); i++) { await new Promise((r) => setTimeout(r, 30)); mos.forEach((cb) => cb([])); }
  const cmp = document.querySelector("#at-a-glance .ct-cmp");
  await win.happyDOM.close();
  expect(asks.filter((q) => /bridge kpvs /.test(q))).toEqual([]); // task 241: compare is cut: nothing asked, no card, the AI answers
  expect(cmp).toBeNull();
});

// ⚑ 2026-12-10: the update problem's FAIL row was cut off (the text kept only its last 3000 characters)
import { issueCut, qsNames } from "../files/index.js";
test("update issue: a long self-check keeps its head and every FAIL row", () => {
  const rows = ["2026-12-10T13:23:07", "self-check after updating to abc: 1 FAIL", "Page code   PASS", "Some patch   FAIL  the reason"];
  for (let i = 0; i < 80; i++) rows.push(`Engine: E${i}   GOOD  ${i} results, 500 ms per search`);
  rows.push("1 FAIL (clean-titles self-check)");
  const t = rows.join("\r\n"), c = issueCut(t);
  expect(t.length).toBeGreaterThan(3000);
  expect(c.length).toBeLessThanOrEqual(3000);
  expect(c).toContain("Some patch   FAIL  the reason");
  expect(c.startsWith("2026-12-10T13:23:07\nself-check after updating")).toBe(true);
  expect(c).toContain("1 FAIL (clean-titles self-check)");
  expect(c).toMatch(/\(\d+ more lines cut\)$/);
  expect(issueCut("short\nFAIL x")).toBe("short\nFAIL x");
});
test("questions: kept only when they name what was searched (⚑ 1796924592223)", () => {
  expect(qsNames("How do acmeo valves work?", "acmeos")).toBe(false);
  expect(qsNames("How to acmeos art?", "acmeos")).toBe(true);
  expect(qsNames("What is Acmeos's best feature?", "acmeos")).toBe(true);
  expect(qsNames("Are graph tools free?", "graph tool")).toBe(true);
  expect(qsNames("Is the tool free?", "graph tool")).toBe(false);
  expect(qsNames("why do cats purr loudly at night", "why do cats purr loudly at night sometimes")).toBe(true);
  expect(qsNames("why do cats purr", "why do cats purr loudly at night sometimes")).toBe(false);
});

// Task 153: the kind decides what a report carries; Fix now unchecked = never sent to Claude, listed for the control chat
import { flagKindTrim, flagParked, flagBrainstorm, flagPrune, flagKind } from "../files/index.js";
const full = () => ({ id: 5, t: 1000, q: "secret search", type: "web", cats: ["brainstorm"], note: "logo  too big", shotsWant: 2,
  ctx: { vw: 390, load: { page: 800 }, passes: { list: 3 }, batches: 2, boxes: [{ box: "a", n: 1 }], why: { kp: "x" } },
  snap: [{ state: "closed", items: ["div 1,1"], errors: ["boom"] }], log: { ev: [[0, "f", "x"]] }, glance: [{ box: "g", text: "t" }],
  unshown: { kp: ["photo"] }, srvWhy: { kp: "none" }, page: ["1. Nike https://nike.com"], top: [{ url: "https://nike.com", title: "Nike" }] });
test("⚑ kind: each kind's payload; none = everything", () => {
  expect(flagKind("bogus")).toBe(""); expect(flagKindTrim(full(), undefined)).toEqual(full()); // stale page: all, as now
  const l = flagKindTrim(full(), "looks");
  expect(l.kind).toBe("looks"); expect(l.snap[0].items).toEqual(["div 1,1"]); expect(l.shotsWant).toBe(2); expect(l.glance.length).toBe(1);
  for (const k of ["top", "page", "log", "unshown", "srvWhy"]) expect(k in l).toBe(false);
  expect(l.ctx.load).toBe(undefined); expect(l.ctx.why).toBe(undefined); expect(l.ctx.vw).toBe(390);
  const r = flagKindTrim(full(), "results");
  expect(r.top.length).toBe(1); expect(r.page.length).toBe(1); expect(r.ctx.why).toEqual({ kp: "x" }); expect(r.srvWhy).toEqual({ kp: "none" });
  for (const k of ["snap", "log", "shotsWant"]) expect(k in r).toBe(false); expect(r.ctx.load).toBe(undefined);
  const g = flagKindTrim(full(), "loading");
  expect(g.log.ev.length).toBe(1); expect(g.ctx.load).toEqual({ page: 800 }); expect(g.ctx.passes).toEqual({ list: 3 }); expect(g.snap[0].errors).toEqual(["boom"]);
  expect(g.snap[0].items).toBe(undefined); for (const k of ["top", "page", "glance", "unshown", "shotsWant"]) expect(k in g).toBe(false);
  expect(flagPrompt([r], "")).toContain('"kind":"results"');
});
test("⚑ Fix now unchecked: never sent to Claude; the feed lists note + id only; old reports keep their way", async () => {
  expect(flagParked(full())).toBe(true); expect(flagParked({ cats: ["fix"] })).toBe(false); expect(flagParked({})).toBe(false); // pre-cats reports: sent
  expect(sCats(["brainstorm"])).toEqual(["brainstorm"]); expect(sCats(undefined)).toEqual([]);
  const list = [full(), { ...full(), id: 6, cats: ["fix"] }, { ...full(), id: 7, kind: "looks", note: "" }, { ...full(), id: 8, t: 0 }];
  const bs = flagBrainstorm(list, { 9: "v1" }, 1000 + 864e5);
  expect(bs).toEqual([{ id: 8, note: "logo too big" }, { id: 7, kind: "looks", note: "" }, { id: 5, note: "logo too big" }]); // newest first, 6 (Fix now) not
  expect(flagBrainstorm(list, null, 31 * 864e5).map((x) => x.id)).toEqual([]); // 30 days: gone
  const txt = JSON.stringify(bs); expect(txt).not.toContain("secret"); expect(txt).not.toContain("nike"); expect(txt).not.toContain("photo");
  expect(flagBrainstorm(list, { 5: "-" }, 1000).map((x) => x.id)).toEqual([8, 7]); // handled (fixed.json) = gone
  expect(flagPrune(list, 31 * 864e5).map((x) => x.id)).toEqual([6]); // 30 days unclaimed: dropped; a fix report stays until told
  // the route: a brainstorm report is saved but the PC job's /flags (and its prompt) never carries it; Fix now is sent
  process.env.CT_NO_TIMERS = "1";
  const rt = (p) => srv.routes.find((x) => x.path === p);
  const req = (body) => new Request("http://l/flag", { method: "POST", body: JSON.stringify(body) });
  await rt("/flag").handler(req({ q: "zz brainstorm q", cats: ["brainstorm"], kind: "looks", note: "just an idea", cid: "bs153a", shots: 2 }));
  await rt("/flag").handler(req({ q: "zz fix q", cats: ["fix"], kind: "results", note: "fix it", cid: "bs153b", shots: 2, snap: [{ state: "open" }] }));
  const flags = async (qs) => (await (await rt("/flags").handler(new Request("http://l/flags?" + qs, { method: "POST" }))).json());
  const open = (await flags("")).flags;
  expect(open.some((f) => f.q === "zz fix q")).toBe(true); expect(open.some((f) => f.q === "zz brainstorm q")).toBe(false);
  const fx = open.find((f) => f.q === "zz fix q"); expect(fx.kind).toBe("results"); expect(fx.shotsWant).toBe(undefined); expect(fx.snap).toBe(undefined);
  const pr = await flags("prompt=1"); expect(pr.prompt).not.toContain("just an idea");
  const st = await (await rt("/status").handler(new Request("http://l/status"))).json();
  expect(st.bs.some((x) => x.note === "just an idea" && x.kind === "looks")).toBe(true); expect(JSON.stringify(st.bs)).not.toContain("zz brainstorm q");
});


test("⚑ one report by its number, sent or not, with the ones just before it (2026-12-23: 'it didnt work' carried on from another)", async () => {
  process.env.CT_NO_TIMERS = "1"; const rt = (p) => srv.routes.find((x) => x.path === p);
  const flags = async (qs) => (await (await rt("/flags").handler(new Request("http://l/flags?" + qs, { method: "POST" }))).json());
  const post = async (q, note) => { await rt("/flag").handler(new Request("http://l/flag", { method: "POST", body: JSON.stringify({ q, type: "web", cats: ["fix"], note }) })); return (await flags("")).flags.find((x) => x.q === q); };
  const a = await post("zz first", "dates are too long"), b = await post("zz second", "see it didnt work");
  await flags(`sent=1&issue=0&ids=${a.id},${b.id}`);
  const p = await flags(`prompt=1&only=${b.id}`);
  expect(p.ids).toBe(String(b.id)); expect(p.prompt).toContain("it didnt work"); expect(p.prompt).toContain("dates are too long"); expect(p.prompt).toContain("may carry on from one");
  expect((await flags("prompt=1&only=5")).ids).toBe("");
});

test("⚑ note limit: generous, and Enter never sends a note sitting at the limit (2026-12-24)", () => {
  const src = fs.readFileSync(new URL("../files/page/06-flag.js", import.meta.url), "utf8");
  const max = +/const FLAG_NOTE_MAX = (\d+)/.exec(src)[1];
  expect(max).toBeGreaterThanOrEqual(10000);
  expect(src).toContain("t.maxLength = FLAG_NOTE_MAX");
  expect(src).toContain("t.value.length < FLAG_NOTE_MAX) box.requestSubmit()");
  expect(fs.readFileSync(new URL("../files/index.js", import.meta.url), "utf8")).toContain(`trim().slice(0, ${max}), ctx: flagCtxClean`);
});

test("status feed (task 282): a burst of -stats parts never leaves the signed check-in without a post", async () => {
  const srv = await import("../files/index.js");
  expect(srv.statusStatsFit(0, 50)).toBe(true);
  expect(srv.statusStatsFit(50, 50)).toBe(false); // 104 posts a day (50 parts at once) held the check-in back for a day
  expect(srv.FEED_HARD).toBeGreaterThan(srv.FEED_DAY);
  const src = await Bun.file(new URL("../files/server/12-feed.js", import.meta.url)).text();
  expect(src).toContain("ntfyUsed(now) >= FEED_HARD");
  expect(src).not.toContain("ntfyUsed(now) >= FEED_DAY");
});

test("task 324.2: fixed.json is written the same way every time (2 spaces, one entry a line, final newline)", () => {
  const raw = require("fs").readFileSync(new URL("../files/fixed.json", import.meta.url), "utf8");
  expect(raw).toBe(JSON.stringify(JSON.parse(raw), null, 2) + "\n");
});
