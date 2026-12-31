// Task 349 helper: draws an answer box the way the page does (the built ct-page.js's own ansCard) in happy-dom
const fs = require("fs");
const { Window } = require("happy-dom");
const CODE = fs.readFileSync(require("path").join(__dirname, "../files/ct-page.js"), "utf8");
const CSS = fs.readFileSync(require("path").join(__dirname, "../files/custom.css"), "utf8");
// the page's own clock is fixed (a countdown shows 4:12:22 off the real time and shared "12" with "12:00 AM")
const AT = Date.parse("2026-11-23T10:00:00");
class FixedDate extends Date { constructor(...a) { if (a.length) super(...a); else super(AT); } static now() { return AT; } }
const page = (w = 1280) => {
  const win = new Window({ url: "https://degoog.local/settings" });
  win.happyDOM.setViewport({ width: w, height: 900 });
  win.IntersectionObserver = class { observe() {} unobserve() {} };
  class MO { observe() {} disconnect() {} takeRecords() { return []; } }
  win.fetch = async () => new win.Response("{}", { status: 404 });
  const scope = new Proxy(win, {
    has: () => true,
    get: (t, k) => { if (k === "MutationObserver") return MO; if (k === "Date") return FixedDate; if (k === Symbol.unscopables) return undefined; if (!(k in t)) return globalThis[k]; const v = Reflect.get(t, k); return typeof v === "function" && typeof k === "string" && /^[a-z]/.test(k) ? v.bind(t) : v; },
    set: (t, k, v) => { t[k] = v; return true; },
  });
  const out = new Function("scope", `with (scope) {\nconst __PLUGIN_ID__="clean-titles";\n${CODE}\nreturn { ansCard, answer: CT.answer, wx: (w) => CT.wxAnswer(w, { f: false }), CT, live: CT };\n}`)(scope);
  // task 354: the page's own stylesheet, so a line's wrapping and clipping are the page's
  const st = win.document.createElement("style"); st.textContent = CSS; win.document.head.append(st);
  return { win, ...out };
};
module.exports = { page };
// What the box shows, as the pieces a person reads: every leaf text (not buttons, the calendar or "Copied"), cut at " · "
// A strip's cells (the weather's hours and days) are a table: same numbers in two cells are two facts, so a cell is only
// held against the box's other pieces (today's high at the top and in the Today row: a repeat)
// (task 354: a list's rows are cells too: recipes side by side, a word's senses)
const CELL = ".ct-wx-hr, .ct-wx-day, .ct-rcp > *, .ct-dict-ol > li";
// inline text: a plain tag with no class, or one item of a line kept whole (task 351: .ct-nw, ansLine)
const inl = (n) => n.nodeType === 1 && ((/^(B|I|EM|STRONG|SUP|SUB|SPAN)$/.test(n.tagName) && !n.children.length && !n.className) || n.className === "ct-nw");
const pieces = (box, cells) => {
  const out = [];
  const walk = (el) => {
    if (el.matches && el.matches("button, select, option, .ct-cal, .ct-ans-copied, [hidden], .ct-cal-h")) return;
    let own = "";
    for (const n of el.childNodes) if (n.nodeType === 3) own += n.data; else if (inl(n)) own += n.textContent;
    own = own.trim();
    if (own) for (const p of own.split(/ · |\n/)) if (p.trim()) { out.push(p.trim()); if (cells) cells.push(!!el.closest(CELL)); }
    for (const c of el.children) if (!inl(c)) walk(c);
  };
  walk(box);
  return out;
};
// One piece -> the facts it states, in one form: "5:00" = "5 minutes", "Sat" = "Saturday", "1,994" = "1994", "0xFF" = "0xff"
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const UNITS = { s: "second", sec: "second", secs: "second", second: "second", seconds: "second", min: "minute", mins: "minute", minute: "minute", minutes: "minute", h: "hour", hr: "hour", hrs: "hour", hour: "hour", hours: "hour", day: "day", days: "day", week: "week", weeks: "week" };
// words that carry no fact of their own (the glue of a sentence, or a unit counted with its number)
const STOP = new Set("the and for with from your this that than into onto each only next last then over under about more less what when where which there their have has had was were will would been being per not are its it's also until till since before after between days weeks years months hours minutes seconds year month week hour minute second time today".split(" "));
const facts = (piece) => {
  let s = " " + piece.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1") + " ";
  s = s.replace(/\b(\d{1,3}):(\d{2})(?::(\d{2}))?(?!\s*[ap]\.?m)\b/g, (m, a, b, c) => (c ? (+c === 0 && +b === 0 ? `${a} hour` : m) : +b === 0 ? `${a} minute` : m));
  for (const d of DAYS) s = s.replace(new RegExp(`\b${d.slice(0, 3)}[a-z]*\b`, "g"), d);
  for (const m of MONTHS) s = s.replace(new RegExp(`\b${m.slice(0, 3)}[a-z]*\b`, "g"), m);
  const f = new Set();
  // a clock time and a temperature are their own facts ("11 AM" is not "11°")
  s = s.replace(/(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*([ap])\.?m/g, (m, h, mm, ap) => { f.add(`${+h}:${mm || "00"}${ap}m`); return " "; });
  s = s.replace(/(−|-)?(\d+(?:\.\d+)?)\s*°\s*([cfk])?/g, (m, n, d, u) => { f.add(`${n ? "-" : ""}${d}°${u || ""}`); return " "; });
  for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*([a-z]+)?/g)) {
    const u = UNITS[m[2]];
    if (u) f.add(`${+m[1]} ${u}`);
    else if (m[1].replace(".", "").length >= 2) f.add(String(+m[1]));
    // task 351: one number at two roundings is one fact ("78.539816" and "= 78.5398163397")
    if (/\./.test(m[1]) && m[1].replace(/^0*|\./g, "").length >= 6) f.add(`≈${(+m[1]).toPrecision(5)}`);
  }
  // task 351: a name in another number is one fact ("Bananas, raw" under "Banana, raw"), unless it is a count ("360 payments")
  for (const x of s.matchAll(/[a-z][a-z0-9₀-₉'-]{3,}|[a-z]*\d+[a-z]+[a-z0-9]*|0x[0-9a-f]+|[ivxlcdm]{4,}/g)) {
    const w = x[0];
    if (!STOP.has(w) && !/^\d+(st|nd|rd|th)$/.test(w)) f.add(w.length > 4 && /[^s']s$/.test(w) && !/\d\s*$/.test(s.slice(0, x.index)) ? w.slice(0, -1) : w);
  }
  return f;
};
// The facts said in more than one piece of the box: [fact, [pieces]]
const repeats = (box) => {
  const cells = [], ps = pieces(box, cells), seen = new Map();
  ps.forEach((p, i) => { for (const f of facts(p)) { if (!seen.has(f)) seen.set(f, new Set()); seen.get(f).add(i); } });
  return [...seen].filter(([, ix]) => ix.size > 1 && [...ix].some((i) => !cells[i])).map(([f, ix]) => [f, [...ix].map((i) => ps[i])]);
};
module.exports.pieces = pieces; module.exports.facts = facts; module.exports.repeats = repeats;
// Task 354 (Alex: "born 1865" showed as "born 1" on a phone): the texts of a box that run out of it. A text kept on one line
// (white-space nowrap) inside a box that clips is cut where the box ends; a .ct-fit line shortens at an item (page/09c
// fitLine) and is never cut. happy-dom draws no layout, so a text's width is its letters at the font's size (0.5 em each,
// a fair average of the page's sans; capitals and digits are wider) against the results column (phone: the screen less
// 16 px each side; PC: 652 px).
const cuts = (box, win, w) => {
  const room = w < 768 ? w - 32 : 652, out = [];
  for (const el of box.querySelectorAll("*")) {
    if (el.closest("button, select, option, .ct-cal, .ct-ans-copied, [hidden], .ct-fit")) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join("").trim();
    if (!own) continue;
    const cs = win.getComputedStyle(el);
    if (cs.whiteSpace !== "nowrap" && cs.whiteSpace !== "pre") continue;
    let clip = false;
    for (let a = el; a && a !== box.parentNode; a = a.parentElement) { const s = win.getComputedStyle(a); if (/hidden|clip/.test(`${s.overflow} ${s.overflowX}`) || s.textOverflow === "ellipsis") { clip = true; break; } }
    const px = el.textContent.trim().length * 0.5 * (parseFloat(cs.fontSize) || 16);
    if (clip && px > room) out.push(`${el.className || el.tagName}: "${el.textContent.trim()}" (${Math.round(px)} of ${room} px)`);
  }
  return out;
};
module.exports.cuts = cuts;
