// ----- answers/01-math.js: number formatting and the safe math parser (the import below is for files/answers.js, which build.py writes) -----
import { txtWords, relDate, dayDiff, ageLong, shapeOf, filterSite } from "./core.js"; // build.py drops this line: core and answers share one scope in ct-page.js
// ===== Answer card, local part (no network): math, units incl. cooking, tip / percent, date math, patterns =====
// answer(q, now) -> null, or { kind, label, value | title + href, detail, copy, swatch? }. Pure: the page draws it in
// the same pass that starts the search, so it never arrives late and needs no reserved space.
// Priority inside: exact pattern > calculation (spec: pattern > calculation > live > fact > snippet > AI).

// ----- Number formatting: headline rounded, exact value on the detail line -----
const NBSP = " ";
const MINUS = "−";
// Up to 6 significant digits on the headline ("about" values), thousands separators, "−" for negatives
export const fmtNum = (x, sig = 6) => {
  if (!Number.isFinite(x)) return "";
  if (x === 0) return "0";
  const a = Math.abs(x);
  let s;
  if (a >= 1e15 || a < 1e-6) s = x.toExponential(Math.max(0, sig - 1)).replace(/\.?0+e/, "e").replace("e+", " × 10^").replace("e-", ` × 10^${MINUS}`);
  else {
    const digits = Math.max(0, sig - 1 - Math.floor(Math.log10(a)));
    s = Number(x.toFixed(Math.min(digits, 10))).toLocaleString("en-US", { maximumFractionDigits: Math.min(digits, 10) });
  }
  return s.replace(/^-/, MINUS);
};
// Exact-ish (15 significant digits, floating noise removed) for the detail line and for copying
const exact = (x) => { const r = Number(x.toPrecision(15)); return Math.abs(r) >= 1e15 || (r !== 0 && Math.abs(r) < 1e-6) ? String(r) : r.toLocaleString("en-US", { maximumFractionDigits: 12 }); };
const plain = (x) => String(Number(x.toPrecision(15)));
const num = (s) => Number(String(s).replace(/,(?=\d{3}\b)/g, ""));
const NUM = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?|\\.\\d+";

// ----- Math: a small safe parser (no eval). Radians, like a calculator. -----
const FUNCS = { sqrt: Math.sqrt, cbrt: Math.cbrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, ln: Math.log, log: Math.log10, log2: Math.log2, abs: Math.abs, exp: Math.exp, floor: Math.floor, ceil: Math.ceil, round: Math.round };
const CONSTS = { pi: Math.PI, "π": Math.PI, e: Math.E };
const tokenize = (src) => {
  const out = [];
  const re = new RegExp(`\\s*(?:(${NUM})|(\\*\\*|[-+*/^()!×÷−]|\\bx\\b)|([a-zπ][a-z0-9]*))`, "giy");
  let m, at = 0;
  const s = src.replace(/(\d)\s*x\s*(?=[\d(.])/gi, "$1*"); // "12 x 350"
  while (at < s.length) {
    re.lastIndex = at;
    m = re.exec(s);
    if (!m) { if (/^\s*$/.test(s.slice(at))) break; return null; }
    at = re.lastIndex;
    if (m[1]) out.push({ t: "n", v: num(m[1]) });
    else if (m[2]) out.push({ t: "o", v: { "×": "*", "÷": "/", "−": "-", "**": "^", x: "*", X: "*" }[m[2]] || m[2] });
    else { const w = m[3].toLowerCase(); if (w in FUNCS) out.push({ t: "f", v: w }); else if (w in CONSTS) out.push({ t: "n", v: CONSTS[w], c: w }); else return null; }
  }
  return out;
};
// expr := term (('+'|'-') term)* ; term := unary (('*'|'/') unary | implicit unary)* ; unary := '-' unary | power
// power := post ('^' unary)? ; post := atom '!'* ; atom := n | f atom | '(' expr ')'
const parse = (toks) => {
  let i = 0;
  const peek = () => toks[i], eat = (v) => (toks[i] && toks[i].t === "o" && toks[i].v === v ? (i++, true) : false);
  const atom = () => {
    const k = toks[i++];
    if (!k) throw 0;
    if (k.t === "n") return k.v;
    if (k.t === "f") { const a = eat("(") ? (() => { const v = expr(); if (!eat(")")) throw 0; return v; })() : unary(); return FUNCS[k.v](a); }
    if (k.t === "o" && k.v === "(") { const v = expr(); if (!eat(")")) throw 0; return v; }
    throw 0;
  };
  const fact = (n) => { if (!Number.isInteger(n) || n < 0 || n > 170) throw 0; let r = 1; for (let j = 2; j <= n; j++) r *= j; return r; };
  const post = () => { let v = atom(); while (eat("!")) v = fact(v); return v; };
  const power = () => { const b = post(); return eat("^") ? b ** unary() : b; };
  const unary = () => (eat("-") ? -unary() : eat("+") ? unary() : power());
  const term = () => {
    let v = unary();
    for (;;) {
      if (eat("*")) v *= unary();
      else if (eat("/")) { const d = unary(); if (d === 0) throw 0; v /= d; }
      else if (peek() && (peek().t === "n" || peek().t === "f" || (peek().t === "o" && peek().v === "("))) v *= unary(); // 2pi, 3(4+5)
      else return v;
    }
  };
  const expr = () => { let v = term(); for (;;) { if (eat("+")) v += term(); else if (eat("-")) v -= term(); else return v; } };
  const v = expr();
  if (i !== toks.length) throw 0;
  return v;
};
// Things that look like sums but aren't: phone numbers, dates, ZIP+4, course numbers, version numbers, ranges; a number
// with two dots anywhere is an address or a version, never a number ("10.0.0.0/8" read as 1000 ÷ 8, task 337)
const NOT_MATH = /^24\/7$|^\d{2}-\d{3}$|^\d{3}-\d{3}-\d{4}$|^\d{5}-\d{4}$|^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$|^\d+(?:\.\d+){2,}$|^\d+-\d+$|\d\.\d+\.\d/;
export const calc = (q) => {
  const low = String(q).trim().toLowerCase(), asked = /^(?:what(?:'s| is)|whats|calculate|calc|compute|solve)\s/.test(low);
  let s = low.replace(/^(?:what(?:'s| is)|whats|calculate|calc|compute|solve)\s+/, "").replace(/\s*=\s*\??$|\?$/, "").trim();
  // task 240: number words between numbers ("45 times 12"); a bare "9/11" or "24/7" reads as a date or a ratio, not a sum
  s = s.replace(/(\d)\s+(?:times|multiplied by)\s+(?=[\d(])/g, "$1 * ").replace(/(\d)\s+plus\s+(?=[\d(])/g, "$1 + ").replace(/(\d)\s+minus\s+(?=[\d(])/g, "$1 - ").replace(/(\d)\s+divided by\s+(?=[\d(])/g, "$1 / ");
  if (!asked && /^\d{1,2}\s*\/\s*\d{1,2}$/.test(s)) return null;
  if (!s || s.length > 120 || NOT_MATH.test(s)) return null;
  const toks = tokenize(s);
  // Needs an operation: a bare number or word isn't a sum
  if (!toks || toks.length < 2 || !toks.some((k) => k.t === "f" || (k.t === "o" && k.v !== "(" && k.v !== ")") || k.c)) return null;
  if (toks.filter((k) => k.t === "n").length < 1) return null;
  let v;
  try { v = parse(toks); } catch { return null; }
  if (!Number.isFinite(v)) return null;
  // The sum as read: "12 × 350", "√" kept as the function name, π for pi, spaced operators
  const shown = toks.map((k, n) => {
    if (k.t === "n") return k.c ? (k.c === "e" ? "e" : "π") : exact(k.v);
    if (k.t === "f") return toks[n + 1] && toks[n + 1].t === "n" ? `${k.v} ` : k.v; // task 349: "sqrt 144", never "sqrt14 4"
    const o = { "*": " × ", "/": " ÷ ", "-": n === 0 || (toks[n - 1].t === "o" && toks[n - 1].v !== ")" && toks[n - 1].v !== "!") ? MINUS : ` ${MINUS} `, "+": " + " }[k.v];
    return o || k.v;
  }).join("").replace(/(\d)(?=[π(a-z])/g, "$1").trim();
  return { kind: "calc", label: "Calculator", value: fmtNum(v, 10), detail: `${shown} = ${exact(v)}`, copy: plain(v) };
};

// ----- Balance a chemical equation (task 334): "balance h2+o2=h2o" -> 2H₂ + O₂ → 2H₂O. Pure math, nothing looked up:
// atoms counted per element (per letter when typed all lowercase, which keeps every real balance), the one integer
// solution of the counts' null space; none or more than one = no box.
const ONE_LETTER = /^[hbcnofpskvyiwu]+$/; // the elements written with one letter: lowercase input made of only these reads as capitals
const chemAtoms = (f, upper) => {
  const st = [{}];
  const re = upper ? /([A-Z][a-z]?)(\d*)|(\()|(\))(\d*)/g : /([a-z])(\d*)|(\()|(\))(\d*)/g;
  let m, last = 0;
  while ((m = re.exec(f))) {
    if (m.index !== last) return null;
    last = re.lastIndex;
    if (m[1]) { const t = st[st.length - 1]; t[m[1]] = (t[m[1]] || 0) + Number(m[2] || 1); }
    else if (m[3]) st.push({});
    else { if (st.length < 2) return null; const t = st.pop(), k = Number(m[5] || 1), u = st[st.length - 1]; for (const e in t) u[e] = (u[e] || 0) + t[e] * k; }
  }
  return last === f.length && st.length === 1 && Object.keys(st[0]).length ? st[0] : null;
};
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
export const balance = (q) => {
  const s0 = String(q || "").trim().replace(/[?!.]+$/, "");
  const lead = /^(?:balance|balancing|balanced)(?: the)?(?: (?:chemical )?equation)?:? /i.exec(s0);
  const s = lead ? s0.slice(lead[0].length) : s0;
  if (s.length > 80 || !/^[A-Za-z0-9()+ ]+(?:=|->|→|=>)[A-Za-z0-9()+ ]+$/.test(s)) return null;
  const [l, r] = s.split(/=>|->|→|=/).map((x) => x.split("+").map((y) => y.trim().replace(/^\d+\s*/, "")));
  const all = [...l, ...r];
  if (all.some((x) => !x || !/[A-Za-z]/.test(x)) || all.length < 3 || all.length > 8) return null;
  if (!lead && !all.some((x) => /\d/.test(x))) return null; // "a+b=c" is algebra
  const upper = all.some((x) => /[A-Z]/.test(x));
  const atoms = all.map((x) => chemAtoms(x, upper));
  if (atoms.some((a) => !a) || new Set(all.map((x) => x.toLowerCase())).size < all.length) return null;
  const els = [...new Set(atoms.flatMap((a) => Object.keys(a)))];
  if (!els.every((e) => atoms.slice(0, l.length).some((a) => a[e]) && atoms.slice(l.length).some((a) => a[e]))) return null;
  // rows = elements, columns = species (products negative); reduced row echelon form in fractions [num, den]
  const n = all.length, M = els.map((e) => atoms.map((a, i) => (a[e] || 0) * (i < l.length ? 1 : -1)));
  const piv = [];
  let row = 0;
  for (let c = 0; c < n && row < M.length; c++) {
    const p = M.findIndex((x, i) => i >= row && Math.abs(x[c]) > 1e-9);
    if (p < 0) continue;
    [M[row], M[p]] = [M[p], M[row]];
    const d = M[row][c];
    M[row] = M[row].map((x) => x / d);
    for (let i = 0; i < M.length; i++) if (i !== row && Math.abs(M[i][c]) > 1e-9) { const f = M[i][c]; M[i] = M[i].map((x, j) => x - f * M[row][j]); }
    piv.push(c); row++;
  }
  const free = [...Array(n).keys()].filter((c) => !piv.includes(c));
  if (free.length !== 1) return null;
  const x = Array(n).fill(0);
  x[free[0]] = 1;
  piv.forEach((c, i) => { x[c] = -M[i][free[0]]; });
  if (x.some((v) => !(v > 1e-9))) return null;
  // smallest whole numbers
  let k = 0;
  for (let t = 1; t <= 1000 && !k; t++) if (x.every((v) => Math.abs(v * t - Math.round(v * t)) < 1e-6)) k = t;
  if (!k) return null;
  let co = x.map((v) => Math.round(v * k));
  const g = co.reduce(gcd);
  co = co.map((v) => v / g);
  const shown = (f) => (!upper && ONE_LETTER.test(f.replace(/[\d()]/g, "")) ? f.toUpperCase() : f);
  const sub = (f) => shown(f).replace(/(?<=[A-Za-z)])\d+/g, (d) => [...d].map((c) => "₀₁₂₃₄₅₆₇₈₉"[c]).join(""));
  const side = (xs, o) => xs.map((f, i) => `${co[o + i] > 1 ? co[o + i] : ""}${sub(f)}`).join(" + ");
  const value = `${side(l, 0)} → ${side(r, l.length)}`;
  return { kind: "calc", label: "Balanced equation", value, copy: value };
};
