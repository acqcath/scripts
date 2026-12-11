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
// Things that look like sums but aren't: phone numbers, dates, ZIP+4, course numbers, version numbers, ranges
const NOT_MATH = /^24\/7$|^\d{2}-\d{3}$|^\d{3}-\d{3}-\d{4}$|^\d{5}-\d{4}$|^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$|^\d+(?:\.\d+){2,}$|^\d+-\d+$/;
export const calc = (q) => {
  let s = String(q).trim().toLowerCase().replace(/^(?:what(?:'s| is)|calculate|calc|compute|solve)\s+/, "").replace(/\s*=\s*\??$|\?$/, "").trim();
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
    if (k.t === "f") return k.v;
    const o = { "*": " × ", "/": " ÷ ", "-": n === 0 || (toks[n - 1].t === "o" && toks[n - 1].v !== ")" && toks[n - 1].v !== "!") ? MINUS : ` ${MINUS} `, "+": " + " }[k.v];
    return o || k.v;
  }).join("").replace(/([a-z]\d*)(?=[\dπe])/g, "$1 ").replace(/(\d)(?=[π(a-z])/g, "$1").trim();
  return { kind: "calc", label: "Calculator", value: fmtNum(v, 10), detail: `${shown} = ${exact(v)}`, copy: plain(v) };
};

// ----- Units (incl. cooking). Factor = size of one unit in the base unit of its kind. -----
const U = {};
// Converter card names (Round 5 5.1.5): "inches" / "inch" for the head and the "12 inches =" line, from the word list
const longest = (a) => a.reduce((x, y) => (y.length > x.length ? y : x), "");
const unit = (kind, factor, names, show) => {
  const words = names.filter((n) => /^[a-z][a-z ]{2,}$/.test(n));
  const one = longest(words.filter((n) => !/s$/.test(n))) || show || names[0];
  const many = longest(words.filter((n) => /s$/.test(n) || n === "feet")) || one;
  const u = { kind, factor, show: show || names[0], one, many };
  for (const n of names) U[n] = u;
};
// length (m)
unit("len", 1e-3, ["mm", "millimeter", "millimeters", "millimetre", "millimetres"]);
unit("len", 1e-2, ["cm", "centimeter", "centimeters", "centimetre", "centimetres"]);
unit("len", 1, ["m", "meter", "meters", "metre", "metres"]);
unit("len", 1e3, ["km", "kilometer", "kilometers", "kilometre", "kilometres"]);
unit("len", 0.0254, ["in", "inch", "inches", "\""], "in");
unit("len", 0.3048, ["ft", "foot", "feet", "'"], "ft");
unit("len", 0.9144, ["yd", "yard", "yards"]);
unit("len", 1609.344, ["mi", "mile", "miles"]);
unit("len", 1852, ["nmi", "nautical mile", "nautical miles"]);
// mass (kg)
unit("mass", 1e-6, ["mg", "milligram", "milligrams"]);
unit("mass", 1e-3, ["g", "gram", "grams"]);
unit("mass", 1, ["kg", "kilogram", "kilograms", "kilo", "kilos"]);
unit("mass", 0.028349523125, ["oz", "ounce", "ounces"]);
unit("mass", 0.45359237, ["lb", "lbs", "pound", "pounds"]);
unit("mass", 6.35029318, ["st", "stone", "stones"]);
unit("mass", 1000, ["t", "tonne", "tonnes", "metric ton", "metric tons"]);
// volume (L) — US customary for cups/spoons/fl oz/pints/quarts/gallons (searches here are US)
unit("vol", 1e-3, ["ml", "milliliter", "milliliters", "millilitre", "millilitres"]);
unit("vol", 1, ["l", "liter", "liters", "litre", "litres"]);
unit("vol", 0.00492892159375, ["tsp", "teaspoon", "teaspoons"]);
unit("vol", 0.01478676478125, ["tbsp", "tablespoon", "tablespoons"]);
unit("vol", 0.0295735295625, ["fl oz", "fluid ounce", "fluid ounces", "floz"]);
unit("vol", 0.2365882365, ["cup", "cups", "c"]);
unit("vol", 0.473176473, ["pt", "pint", "pints"]);
unit("vol", 0.946352946, ["qt", "quart", "quarts"]);
unit("vol", 3.785411784, ["gal", "gallon", "gallons"]);
// speed (m/s)
unit("speed", 1 / 3.6, ["km/h", "kph", "kmh", "kilometers per hour"]);
unit("speed", 0.44704, ["mph", "miles per hour"]);
unit("speed", 1, ["m/s", "meters per second"]);
unit("speed", 1852 / 3600, ["knot", "knots", "kn"]);
// area (m²)
unit("area", 1, ["m2", "m²", "sq m", "square meter", "square meters"]);
unit("area", 0.09290304, ["ft2", "ft²", "sq ft", "square foot", "square feet"]);
unit("area", 4046.8564224, ["acre", "acres"]);
unit("area", 1e4, ["ha", "hectare", "hectares"]);
unit("area", 1e6, ["km2", "km²", "sq km", "square kilometer", "square kilometers"]);
unit("area", 2589988.110336, ["mi2", "mi²", "sq mi", "square mile", "square miles"]);
// data (bytes; decimal and binary as named)
unit("data", 1, ["b", "byte", "bytes"], "B");
unit("data", 1e3, ["kb", "kilobyte", "kilobytes"], "KB");
unit("data", 1e6, ["mb", "megabyte", "megabytes"], "MB");
unit("data", 1e9, ["gb", "gigabyte", "gigabytes"], "GB");
unit("data", 1e12, ["tb", "terabyte", "terabytes"], "TB");
unit("data", 1024, ["kib", "kibibyte", "kibibytes"], "KiB");
unit("data", 1024 ** 2, ["mib", "mebibyte", "mebibytes"], "MiB");
unit("data", 1024 ** 3, ["gib", "gibibyte", "gibibytes"], "GiB");
unit("data", 1024 ** 4, ["tib", "tebibyte", "tebibytes"], "TiB");
// time (s)
unit("time", 1, ["s", "sec", "secs", "second", "seconds"]);
unit("time", 60, ["min", "mins", "minute", "minutes"]);
unit("time", 3600, ["h", "hr", "hrs", "hour", "hours"]);
unit("time", 86400, ["day", "days"]);
unit("time", 604800, ["week", "weeks", "wk", "wks"]);
unit("time", 31557600, ["year", "years", "yr", "yrs"]); // Julian year (365.25 days)
// temperature: handled apart (offsets)
const TEMP = { c: "C", "°c": "C", celsius: "C", f: "F", "°f": "F", fahrenheit: "F", k: "K", kelvin: "K", kelvins: "K" };
const toK = (v, u) => (u === "C" ? v + 273.15 : u === "F" ? (v - 32) * 5 / 9 + 273.15 : v);
const fromK = (k, u) => (u === "C" ? k - 273.15 : u === "F" ? (k - 273.15) * 9 / 5 + 32 : k);
// Cooking: grams in one US cup (King Arthur's ingredient weight chart values for the common ones)
const CUP_G = { flour: 120, "all-purpose flour": 120, "all purpose flour": 120, "bread flour": 120, sugar: 198, "granulated sugar": 198, "white sugar": 198, "brown sugar": 213, "powdered sugar": 113, "icing sugar": 113, butter: 227, water: 236.6, milk: 227, rice: 191, oats: 89, "rolled oats": 89, honey: 336, "maple syrup": 312, oil: 198, "vegetable oil": 198, "olive oil": 200, cocoa: 84, "cocoa powder": 84, salt: 288, "chocolate chips": 170, yogurt: 227, cornstarch: 112 };
const unitShow = (u, v) => {
  const one = Math.abs(v) === 1;
  const n = { in: "in", ft: "ft", cup: one ? "cup" : "cups", tsp: "tsp", tbsp: "tbsp", "fl oz": "fl oz", pt: one ? "pint" : "pints", qt: one ? "quart" : "quarts", gal: one ? "gallon" : "gallons", day: one ? "day" : "days", week: one ? "week" : "weeks", year: one ? "year" : "years", acre: one ? "acre" : "acres", knot: one ? "knot" : "knots", stone: "st" }[u.show];
  return n || u.show;
};
const UNIT_NAMES = Object.keys(U).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\/"']/g, "\\$&")).join("|");
const TEMP_NAMES = "°c|°f|celsius|fahrenheit|kelvins?|c|f|k";
const ING = Object.keys(CUP_G).sort((a, b) => b.length - a.length).join("|");
const UNIT_RE = new RegExp(`^(?:convert\\s+|how many\\s+(${UNIT_NAMES})\\s+(?:are\\s+)?in\\s+)?(-?${NUM})\\s*(${UNIT_NAMES}|${TEMP_NAMES})(?:\\s+(?:of\\s+)?(${ING}))?(?:\\s+(?:to|in|into|as|=)\\s+(${UNIT_NAMES}|${TEMP_NAMES}))?\\s*\\??$`, "i");
const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const TEMP_FULL = { C: ["degree Celsius", "degrees Celsius", "Celsius"], F: ["degree Fahrenheit", "degrees Fahrenheit", "Fahrenheit"], K: ["kelvin", "kelvins", "Kelvin"] };
const TEMP_RULE = { CF: "°F = °C × 9/5 + 32", FC: "°C = (°F − 32) × 5/9", CK: "K = °C + 273.15", KC: "°C = K − 273.15", FK: "K = (°F − 32) × 5/9 + 273.15", KF: "°F = (K − 273.15) × 9/5 + 32" };
// Converter card (Round 5 5.1.5, task 85): every unit answer also carries cv = what the card draws and edits on the
// device: head "Inches to centimeters", lead "12 inches =", the rule line "1 in = 2.54 cm", and the keys to redo it.
const cvRule = (a, b) => `1 ${unitShow(a, 1)} = ${fmtNum(a.factor / b.factor, 6)} ${unitShow(b, a.factor / b.factor)}`;
// The units a converter's pickers offer: the same kind (cooking: volume and mass), one entry per unit
export const cvUnits = (kind) => {
  if (kind === "temp") return ["C", "F", "K"].map((k) => ({ k: k.toLowerCase(), n: TEMP_FULL[k][2] }));
  const seen = new Set(), out = [];
  for (const u of Object.values(U)) if ((kind === "cook" ? u.kind === "vol" || u.kind === "mass" : u.kind === kind) && !seen.has(u)) { seen.add(u); out.push({ k: u.show.toLowerCase(), n: cap1(u.many) }); }
  return out;
};
export const convert = (q) => {
  const s = String(q).trim().toLowerCase().replace(/\s+/g, " ").replace(/degrees?\s+/g, "°");
  const m = UNIT_RE.exec(s);
  if (!m) return null;
  const v = num(m[2]);
  let from = m[3], to = m[5] || m[1], ing = m[4];
  if (!to) return null; // "5 km" alone: not asked
  if (TEMP[from] && TEMP[to]) {
    const a = TEMP[from], b = TEMP[to];
    if (a === b) return null;
    const r = fromK(toK(v, a), b);
    if (b === "K" && r < 0) return null;
    const value = `${fmtNum(r, 4)}${a === "K" || b === "K" ? NBSP : ""}${b === "K" ? "K" : `°${b}`}`;
    return { kind: "unit", label: "Unit converter", value, detail: `${exact(v)}${a === "K" ? " K" : ` °${a}`} = ${exact(r)}${b === "K" ? " K" : ` °${b}`}`, copy: plain(r),
      cv: { head: `${TEMP_FULL[a][2]} to ${TEMP_FULL[b][2]}`, n: plain(v), lead: TEMP_FULL[a][Math.abs(v) === 1 ? 0 : 1], value, rule: TEMP_RULE[a + b], from: a.toLowerCase(), to: b.toLowerCase(), set: "temp", src: "" } };
  }
  const a = U[from], b = U[to];
  if (!a || !b) return null;
  // Cooking: cups/spoons <-> grams/ounces of a named ingredient
  if (a.kind !== b.kind) {
    const g = ing && CUP_G[ing];
    if (!g || !((a.kind === "vol" && b.kind === "mass") || (a.kind === "mass" && b.kind === "vol"))) return null;
    const perL = g / 1000 / U.cup.factor; // kg per litre
    const r = a.kind === "vol" ? (v * a.factor * perL) / b.factor : (v * a.factor / perL) / b.factor;
    const value = `${fmtNum(r, 3)} ${unitShow(b, r)}`;
    return { kind: "unit", label: `Cooking · ${ing}`, value, detail: `${exact(v)} ${unitShow(a, v)} ${ing} ≈ ${exact(Number(r.toPrecision(4)))} ${unitShow(b, r)} · 1 cup = ${g} g`, copy: plain(Number(r.toPrecision(4))),
      cv: { head: `${cap1(a.many)} of ${ing} to ${b.many}`, n: plain(v), lead: `${Math.abs(v) === 1 ? a.one : a.many} of ${ing}`, value, rule: `1 cup of ${ing} ≈ ${g} g`, from: a.show.toLowerCase(), to: b.show.toLowerCase(), ing, set: "cook", src: "" } };
  }
  if (a === b) return null;
  const r = (v * a.factor) / b.factor;
  const value = `${fmtNum(r, 6)} ${unitShow(b, r)}`;
  return { kind: "unit", label: "Unit converter", value, detail: `${exact(v)} ${unitShow(a, v)} = ${exact(r)} ${unitShow(b, r)}`, copy: plain(r),
    cv: { head: `${cap1(a.many)} to ${b.many}`, n: plain(v), lead: Math.abs(v) === 1 ? a.one : a.many, value, rule: cvRule(a, b), from: a.show.toLowerCase(), to: b.show.toLowerCase(), set: a.kind, src: "" } };
};

// ----- Tip / percent -----
export const percent = (q) => {
  const s = String(q).trim().toLowerCase().replace(/\s+/g, " ").replace(/\?$/, "").replace(/^what(?:'s| is) /, "").replace(/\$/g, "");
  let m;
  const P = `(${NUM})\\s*(?:%|percent)`;
  // "20% tip on 45.50", "tip 18% of 62", "15% tip for 80"
  if ((m = new RegExp(`^(?:tip (?:of )?)?${P}(?: tip)? (?:on|of|for) (${NUM})$`).exec(s)) && /tip/.test(s)) {
    const p = num(m[1]), b = num(m[2]), t = b * p / 100;
    return { kind: "percent", label: "Tip", value: `$${t.toFixed(2)}`, detail: `${exact(p)}% of $${b.toFixed(2)} · total $${(b + t).toFixed(2)}`, copy: t.toFixed(2) };
  }
  // "15% of 200"
  if ((m = new RegExp(`^${P} of (${NUM})$`).exec(s))) {
    const p = num(m[1]), b = num(m[2]), r = b * p / 100;
    return { kind: "percent", label: "Percent", value: fmtNum(r, 8), detail: `${exact(p)}% of ${exact(b)} = ${exact(r)}`, copy: plain(r) };
  }
  // "30 is what percent of 120", "30 out of 120 as a percent"
  if ((m = new RegExp(`^(${NUM}) (?:is what (?:%|percent) of|out of|of) (${NUM})(?: (?:as a |in )?(?:%|percent(?:age)?))?$`).exec(s)) && /percent|%/.test(s)) {
    const a = num(m[1]), b = num(m[2]);
    if (!b) return null;
    const r = a / b * 100;
    return { kind: "percent", label: "Percent", value: `${fmtNum(r, 4)}%`, detail: `${exact(a)} ÷ ${exact(b)} = ${exact(r)}%`, copy: plain(r) };
  }
  // "percent change from 80 to 100", "% increase from 50 to 65"
  if ((m = new RegExp(`^(?:%|percent(?:age)?) (?:change|increase|decrease|difference) from (${NUM}) to (${NUM})$`).exec(s))) {
    const a = num(m[1]), b = num(m[2]);
    if (!a) return null;
    const r = (b - a) / a * 100;
    return { kind: "percent", label: "Percent change", value: `${r > 0 ? "+" : ""}${fmtNum(r, 4)}%`, detail: `${exact(a)} → ${exact(b)} = ${exact(r)}%`, copy: plain(r) };
  }
  return null;
};

// ----- Date math (local calendar days) -----
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MON_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const monIdx = (s) => MONTHS.findIndex((x) => x.startsWith(s.slice(0, 3)));
const day0 = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const nthWeekday = (y, m, wd, n) => { const d = new Date(y, m, 1); d.setDate(1 + ((wd - d.getDay() + 7) % 7) + (n - 1) * 7); return d; };
const easter = (y) => { // Anonymous Gregorian algorithm (Meeus/Jones/Butcher)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
};
// US-centred holidays (the user's searches are US); each -> date in year y
const HOLIDAYS = {
  christmas: [(y) => new Date(y, 11, 25), "Christmas"], "christmas eve": [(y) => new Date(y, 11, 24), "Christmas Eve"],
  "new year": [(y) => new Date(y, 0, 1), "New Year's Day"], "new years": [(y) => new Date(y, 0, 1), "New Year's Day"], "new year's": [(y) => new Date(y, 0, 1), "New Year's Day"],
  "new years eve": [(y) => new Date(y, 11, 31), "New Year's Eve"], "new year's eve": [(y) => new Date(y, 11, 31), "New Year's Eve"],
  halloween: [(y) => new Date(y, 9, 31), "Halloween"], "valentines day": [(y) => new Date(y, 1, 14), "Valentine's Day"], "valentine's day": [(y) => new Date(y, 1, 14), "Valentine's Day"],
  "july 4th": [(y) => new Date(y, 6, 4), "Independence Day"], "4th of july": [(y) => new Date(y, 6, 4), "Independence Day"], "independence day": [(y) => new Date(y, 6, 4), "Independence Day"],
  thanksgiving: [(y) => nthWeekday(y, 10, 4, 4), "Thanksgiving"], easter: [easter, "Easter"],
  "mothers day": [(y) => nthWeekday(y, 4, 0, 2), "Mother's Day"], "mother's day": [(y) => nthWeekday(y, 4, 0, 2), "Mother's Day"],
  "fathers day": [(y) => nthWeekday(y, 5, 0, 3), "Father's Day"], "father's day": [(y) => nthWeekday(y, 5, 0, 3), "Father's Day"],
  "labor day": [(y) => nthWeekday(y, 8, 1, 1), "Labor Day"], "memorial day": [(y) => { const d = new Date(y, 5, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }, "Memorial Day"],
};
const longDate = (d) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const dayDiff = (a, b) => Math.round((day0(b) - day0(a)) / 864e5);
const realDay = (y, mo, d, yy) => { const x = new Date(y, mo, d); return x.getMonth() === mo && x.getDate() === d ? { d: x, y: yy } : null; }; // "feb 31" would roll into March: reject
const parseDay = (s, now) => {
  let m;
  if ((m = new RegExp(`^${MON_RE}\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (\\d{4}))?$`).exec(s))) return realDay(m[3] ? +m[3] : now.getFullYear(), monIdx(m[1]), +m[2], !!m[3]);
  if ((m = new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)? (?:of )?${MON_RE}(?:,? (\\d{4}))?$`).exec(s))) return realDay(m[3] ? +m[3] : now.getFullYear(), monIdx(m[2]), +m[1], !!m[3]);
  if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) return realDay(+m[1], +m[2] - 1, +m[3], true);
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) return realDay(+m[3], +m[1] - 1, +m[2], true);
  const h = HOLIDAYS[s.replace(/^the /, "")];
  if (h) return { d: h[0](now.getFullYear()), y: false, name: h[1], f: h[0] };
  return null;
};
export const dateMath = (q, nowMs = Date.now()) => {
  const now = new Date(nowMs);
  const s = String(q).trim().toLowerCase().replace(/\s+/g, " ").replace(/[?!.]$/, "").replace(/^how many /, "");
  let m;
  // "days until christmas", "days till dec 25", "weeks until 2027-01-01"
  if ((m = /^(days|weeks) (?:until|till|til|to|before) (.+)$/.exec(s))) {
    const p = parseDay(m[2], now);
    if (!p || isNaN(p.d)) return null;
    // A date without a year that already passed this year means next year's
    if (!p.y && dayDiff(now, p.d) < 0) p.d = p.f ? p.f(now.getFullYear() + 1) : new Date(p.d.getFullYear() + 1, p.d.getMonth(), p.d.getDate());
    const n = dayDiff(now, p.d);
    if (n < 0) return null;
    const what = p.name || p.d.toLocaleDateString("en-US", { month: "long", day: "numeric" });
    const v = m[1] === "weeks" ? `${fmtNum(n / 7, 3)} weeks` : n === 0 ? "Today" : `${n.toLocaleString("en-US")} ${n === 1 ? "day" : "days"}`;
    return { kind: "date", label: `Until ${what}`, value: v, detail: `${longDate(p.d)}${m[1] === "weeks" ? ` · ${n} days` : n >= 14 ? ` · ${Math.floor(n / 7)} weeks ${n % 7 ? `${n % 7} ${n % 7 === 1 ? "day" : "days"}` : ""}`.trimEnd() : ""}`, copy: String(m[1] === "weeks" ? Number((n / 7).toFixed(2)) : n) };
  }
  // "days since jan 1", "days since 2020-03-11"
  if ((m = /^days since (.+)$/.exec(s))) {
    const p = parseDay(m[1], now);
    if (!p || isNaN(p.d)) return null;
    if (!p.y && dayDiff(p.d, now) < 0) p.d = p.f ? p.f(now.getFullYear() - 1) : new Date(p.d.getFullYear() - 1, p.d.getMonth(), p.d.getDate());
    const n = dayDiff(p.d, now);
    if (n < 0) return null;
    return { kind: "date", label: `Since ${p.name || p.d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`, value: `${n.toLocaleString("en-US")} ${n === 1 ? "day" : "days"}`, detail: longDate(p.d), copy: String(n) };
  }
  // "30 days from today", "2 weeks from now", "90 days ago", "6 months from today"
  if ((m = /^(?:what (?:is|day is) |what date is )?(\d{1,5}) (days?|weeks?|months?|years?) (from (?:today|now)|ago|from now)$/.exec(s))) {
    const n = +m[1], u = m[2].replace(/s$/, ""), sign = m[3] === "ago" ? -1 : 1;
    const d = day0(now);
    if (u === "day") d.setDate(d.getDate() + sign * n);
    else if (u === "week") d.setDate(d.getDate() + sign * n * 7);
    else if (u === "month") d.setMonth(d.getMonth() + sign * n);
    else d.setFullYear(d.getFullYear() + sign * n);
    if (isNaN(d)) return null;
    return { kind: "date", label: `${n} ${n === 1 ? u : `${u}s`} ${sign < 0 ? "ago" : "from today"}`, value: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }), detail: longDate(d), copy: d.toLocaleDateString("en-CA") };
  }
  return null;
};

// ----- Patterns ("paste anything"): exact shapes only, checksums where the format has one -----
const ups1Z = (s) => {
  const m = /^1Z([0-9A-Z]{15})(\d)$/.exec(s);
  if (!m) return false;
  let sum = 0;
  [...m[1]].forEach((c, i) => { const v = /\d/.test(c) ? +c : (c.charCodeAt(0) - 63) % 10; sum += i % 2 ? v * 2 : v; });
  return (10 - (sum % 10)) % 10 === +m[2];
};
const isbn = (x) => {
  if (/^\d{9}[\dX]$/.test(x)) { let t = 0; for (let i = 0; i < 10; i++) t += (x[i] === "X" ? 10 : +x[i]) * (10 - i); return t % 11 === 0; }
  if (/^97[89]\d{10}$/.test(x)) { let t = 0; for (let i = 0; i < 13; i++) t += +x[i] * (i % 2 ? 3 : 1); return t % 10 === 0; }
  return false;
};
const res = (label, title, href, detail, copy) => ({ kind: "pattern", label, title, href, detail, copy });
const hexColor = (h) => {
  const x = h.length <= 4 ? h.slice(1).split("").map((c) => c + c).join("") : h.slice(1, 7);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16));
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2, d = mx - mn;
  let hh = 0;
  if (d) { const R = r / 255, G = g / 255, B = b / 255; hh = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4; }
  const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return { hex: `#${x.toUpperCase()}`, rgb: `rgb(${r}, ${g}, ${b})`, hsl: `hsl(${Math.round(((hh * 60) + 360) % 360)}, ${Math.round(sat * 100)}%, ${Math.round(l * 100)}%)` };
};
const ipv4 = (s) => { const p = s.split("."); return p.length === 4 && p.every((x) => /^(?:0|[1-9]\d{0,2})$/.test(x) && +x <= 255) ? p.map(Number) : null; };
const ipKind = ([a, b]) => (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ? "Private network address" : a === 127 ? "Loopback (this device)" : a === 169 && b === 254 ? "Link-local address" : a === 100 && b >= 64 && b <= 127 ? "Carrier-grade NAT address" : a >= 224 && a <= 239 ? "Multicast address" : a === 0 || a >= 240 ? "Reserved address" : "Public address");
const NOT_REPO = /^(?:and\/or|he\/him|she\/her|they\/them|km\/h|m\/s|w\/o|n\/a|24\/7|ft\/s|mi\/h|lb\/ft|ac\/dc)$|\.(?:com|org|net|io|edu|gov)\//i;
// IATA codes of large airlines (a bare "UA 123" is a flight; other two-letter codes need the word "flight")
// FlightAware 404s on IATA numbers ("AA100"): its live URL wants the ICAO airline code ("AAL100")
const ICAO = Object.fromEntries("AA:AAL UA:UAL DL:DAL WN:SWA B6:JBU AS:ASA NK:NKS F9:FFT HA:HAL G4:AAY SY:SCX AC:ACA WS:WJA BA:BAW VS:VIR AF:AFR KL:KLM LH:DLH LX:SWR OS:AUA SN:BEL SK:SAS AY:FIN EI:EIN IB:IBE VY:VLG FR:RYR U2:EZY AZ:ITY TP:TAP TK:THY EK:UAE QR:QTR EY:ETD SV:SVA MS:MSR ET:ETH QF:QFA NZ:ANZ VA:VOZ Y4:VOI FI:ICE JQ:JST NH:ANA JL:JAL KE:KAL OZ:AAR CI:CAL BR:EVA CX:CPA SQ:SIA MH:MAS TG:THA GA:GIA VN:HVN AI:AIC 6E:IGO AM:AMX AV:AVA LA:LAN CM:CMP LO:LOT W6:WZZ DY:NOZ CA:CCA MU:CES CZ:CSN".split(" ").map((x) => x.split(":")));
export const fltUrl = (code, n) => `https://www.flightaware.com/live/flight/${ICAO[String(code).toUpperCase()] || String(code).toUpperCase()}${n}`;
const AIRLINES = new Set("AA UA DL WN B6 AS NK F9 HA G4 SY AC WS BA VS AF KL LH LX OS SN SK AY EI IB VY FR U2 AZ TP TK EK QR EY SV MS ET QF NZ VA JQ NH JL KE OZ CI BR CX SQ MH TG GA VN AI 6E AM AV LA CM".split(" "));
export const pattern = (q) => {
  const raw = String(q).trim();
  const s = raw.replace(/\s+/g, " ");
  const tight = s.replace(/[\s-]/g, "").toUpperCase();
  let m;
  // Parcels
  if (ups1Z(tight)) return res("UPS tracking number", `Track UPS ${tight}`, `https://www.ups.com/track?tracknum=${tight}`, "Check digit OK", tight);
  if (/^TBA\d{12}$/.test(tight)) return res("Amazon tracking number", `Track Amazon package ${tight}`, `https://track.amazon.com/tracking/${tight}`, "Amazon Logistics", tight);
  if (/^(?:94|93|92|95)\d{18,20}$/.test(tight)) return res("USPS tracking number", `Track USPS ${tight}`, `https://tools.usps.com/go/TrackConfirmAction?tLabels=${tight}`, "Format matches USPS (no check digit tested)", tight);
  // FedEx numbers have no published check digit that can be confirmed here, so only with the word "fedex"
  if ((m = /^fedex\s+(?:tracking\s+)?(\d{12}|\d{15}|\d{20})$|^(\d{12}|\d{15}|\d{20})\s+fedex$/i.exec(s))) { const n = m[1] || m[2]; return res("FedEx tracking number", `Track FedEx ${n}`, `https://www.fedex.com/fedextrack/?trknbr=${n}`, "FedEx", n); }
  // Books, papers, security advisories
  // 13 digits starting 978/979 on their own; 10 digits only after "isbn" (1 in 11 random numbers pass its check)
  if ((m = /^(isbn(?:-1[03])?:?\s*)?((?:97[89][\s-]?)?(?:\d[\s-]?){9}[\dXx])$/i.exec(s)) && (m[1] || /^97[89]/.test(m[2])) && isbn(m[2].replace(/[\s-]/g, "").toUpperCase())) { const n = m[2].replace(/[\s-]/g, "").toUpperCase(); return res(`ISBN-${n.length}`, `Open Library: ISBN ${n}`, `https://openlibrary.org/isbn/${n}`, "Checksum OK", n); }
  if ((m = /^(?:doi:\s*|https?:\/\/(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/\S+)$/i.exec(s))) return res("DOI", `doi.org/${m[1]}`, `https://doi.org/${m[1]}`, "Digital Object Identifier", m[1]);
  if ((m = /^(?:arxiv:?\s*)?(\d{4}\.\d{4,5})(v\d+)?$/i.exec(s)) && +m[1].slice(2, 4) >= 1 && +m[1].slice(2, 4) <= 12) return res("arXiv paper", `arXiv:${m[1]}${m[2] || ""}`, `https://arxiv.org/abs/${m[1]}${m[2] || ""}`, `PDF: arxiv.org/pdf/${m[1]}${m[2] || ""}`, `arXiv:${m[1]}${m[2] || ""}`);
  if ((m = /^cve-(\d{4})-(\d{4,7})$/i.exec(s))) { const id = `CVE-${m[1]}-${m[2]}`; return res("Vulnerability", `${id} on NVD`, `https://nvd.nist.gov/vuln/detail/${id}`, "National Vulnerability Database", id); }
  // Windows error codes (0x8xxxxxxx and friends)
  if ((m = /^(?:error\s+(?:code\s+)?)?(0x[0-9a-f]{8})$/i.exec(s))) { const c = `0x${m[1].slice(2).toUpperCase()}`; return res("Windows error code", `${c} on Microsoft Learn`, `https://learn.microsoft.com/en-us/search/?terms=${c}`, `Decimal ${(parseInt(c, 16) | 0).toLocaleString("en-US").replace(/^-/, MINUS)}`, c); }
  // Network and color
  const ip = ipv4(s);
  if (ip) return { kind: "pattern", label: "IPv4 address", value: s, detail: ipKind(ip), copy: s };
  if ((m = /^(?:#|(?:hex|colou?r)\s+#?)([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s))) {
    const c = hexColor(`#${m[1]}`);
    return { kind: "pattern", label: "Color", value: c.hex, detail: `${c.rgb} · ${c.hsl}`, copy: c.hex, swatch: c.hex };
  }
  // Packages and repositories
  if ((m = /^(?:pip(?:3)? install|pip|pypi)\s+([a-z0-9][a-z0-9._-]{0,80})$/i.exec(s))) return res("Python package", `${m[1]} on PyPI`, `https://pypi.org/project/${m[1]}/`, `pip install ${m[1]}`, `pip install ${m[1]}`);
  if ((m = /^(?:npm (?:install|i)|npm)\s+((?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]{0,213})$/i.exec(s))) return res("npm package", `${m[1]} on npm`, `https://www.npmjs.com/package/${m[1]}`, `npm install ${m[1]}`, `npm install ${m[1]}`);
  if ((m = /^(?:https?:\/\/github\.com\/)?([a-z\d][a-z\d-]{1,38})\/([\w.-]{2,100})$/i.exec(s)) && !/^\d+\/\d+$/.test(s) && !NOT_REPO.test(s)) return res("GitHub repository", `${m[1]}/${m[2]} on GitHub`, `https://github.com/${m[1]}/${m[2]}`, "github.com", `${m[1]}/${m[2]}`);
  // Flights ("UA 123", "dl1234"): with the word "flight"/"status", or a big airline's code alone ("rx 7800" is a GPU)
  if ((m = /^(?:flight\s+)?([a-z]{2}|[a-z]\d|\d[a-z])\s?(\d{1,4})(?:\s+(?:flight|status|flight status))?$/i.exec(s)) && (/flight|status/i.test(s) || AIRLINES.has(m[1].toUpperCase()))) {
    const code = `${m[1].toUpperCase()}${m[2]}`;
    return res("Flight", `Flight ${m[1].toUpperCase()} ${m[2]} status`, fltUrl(m[1], m[2]), "FlightAware", code);
  }
  // Stock tickers ("$AAPL") are the stock card now (Round 5, task 85: stkQuery, server /stk)
  return null;
};

// ----- Currency, from the ECB's daily reference rates (the server fetches them once after each publication and the
// page keeps a copy, so the answer is local and instant). fx = { date: "2026-11-20", rates: { USD: 1.08, ... } } per EUR.
const CUR = { usd: "USD", "us dollar": "USD", "us dollars": "USD", dollar: "USD", dollars: "USD", "$": "USD", eur: "EUR", euro: "EUR", euros: "EUR", "€": "EUR",
  gbp: "GBP", pound: "GBP", pounds: "GBP", "british pound": "GBP", "british pounds": "GBP", "£": "GBP", jpy: "JPY", yen: "JPY", "¥": "JPY", cny: "CNY", yuan: "CNY", rmb: "CNY",
  cad: "CAD", "canadian dollar": "CAD", "canadian dollars": "CAD", aud: "AUD", "australian dollar": "AUD", "australian dollars": "AUD", chf: "CHF", "swiss franc": "CHF", "swiss francs": "CHF",
  inr: "INR", rupee: "INR", rupees: "INR", "₹": "INR", krw: "KRW", won: "KRW", mxn: "MXN", peso: "MXN", pesos: "MXN", "mexican peso": "MXN", "mexican pesos": "MXN", sek: "SEK", nok: "NOK", dkk: "DKK",
  pln: "PLN", zloty: "PLN", czk: "CZK", huf: "HUF", ron: "RON", bgn: "BGN", isk: "ISK", try: "TRY", lira: "TRY", brl: "BRL", real: "BRL", reais: "BRL", zar: "ZAR", rand: "ZAR", nzd: "NZD",
  sgd: "SGD", hkd: "HKD", thb: "THB", baht: "THB", idr: "IDR", rupiah: "IDR", myr: "MYR", ringgit: "MYR", php: "PHP", ils: "ILS", shekel: "ILS", shekels: "ILS" };
const SYM = { USD: "$", EUR: "€", GBP: "£", JPY: "¥", INR: "₹" };
const CUR_NAMES = Object.keys(CUR).sort((a, b) => b.length - a.length).map((n) => n.replace(/[$€£¥₹]/g, "\\$&")).join("|");
const CUR_RE = new RegExp(`^(?:convert\\s+)?(${CUR_NAMES})?\\s*(${NUM})\\s*(${CUR_NAMES})?\\s+(?:to|in|into|=)\\s+(${CUR_NAMES})\\s*\\??$`, "i");
const money = (v, c) => { const d = c === "JPY" || c === "KRW" || c === "ISK" || c === "HUF" || c === "IDR" ? 0 : 2; const t = v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); return SYM[c] ? `${SYM[c]}${t}` : `${t} ${c}`; };
// Currency names for the converter card's head, lead line and pickers: [one, many]
const CUR_NAME = { AUD: ["Australian dollar"], BGN: ["Bulgarian lev", "Bulgarian leva"], BRL: ["Brazilian real", "Brazilian reais"], CAD: ["Canadian dollar"], CHF: ["Swiss franc"],
  CNY: ["Chinese yuan", "Chinese yuan"], CZK: ["Czech koruna", "Czech korunas"], DKK: ["Danish krone", "Danish kroner"], EUR: ["euro"], GBP: ["British pound"], HKD: ["Hong Kong dollar"],
  HUF: ["Hungarian forint"], IDR: ["Indonesian rupiah", "Indonesian rupiahs"], ILS: ["Israeli shekel"], INR: ["Indian rupee"], ISK: ["Icelandic króna", "Icelandic krónur"], JPY: ["Japanese yen", "Japanese yen"],
  KRW: ["South Korean won", "South Korean won"], MXN: ["Mexican peso"], MYR: ["Malaysian ringgit"], NOK: ["Norwegian krone", "Norwegian kroner"], NZD: ["New Zealand dollar"], PHP: ["Philippine peso"],
  PLN: ["Polish złoty", "Polish złoty"], RON: ["Romanian leu", "Romanian lei"], SEK: ["Swedish krona", "Swedish kronor"], SGD: ["Singapore dollar"], THB: ["Thai baht", "Thai baht"],
  TRY: ["Turkish lira", "Turkish lira"], USD: ["US dollar"], ZAR: ["South African rand", "South African rand"] };
const curName = (c, many) => { const n = CUR_NAME[c] || [c]; return many ? n[1] || `${n[0]}s` : n[0]; };
export const cvCurrencies = (fx) => Object.keys(CUR_NAME).filter((c) => c === "EUR" || (fx && fx.rates && fx.rates[c])).map((c) => ({ k: c.toLowerCase(), n: `${c} · ${cap1(curName(c))}` }));
export const currency = (q, fx) => {
  if (!fx || !fx.rates) return null;
  const m = CUR_RE.exec(String(q).trim().toLowerCase().replace(/\s+/g, " "));
  if (!m || !(m[1] || m[3])) return null;
  const a = CUR[m[3] || m[1]], b = CUR[m[4]], v = num(m[2]);
  const per = (c) => (c === "EUR" ? 1 : fx.rates[c]);
  if (!a || !b || a === b || !per(a) || !per(b)) return null;
  const r = (v / per(a)) * per(b), one = per(b) / per(a);
  const day = fx.date ? new Date(`${fx.date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "";
  const rule = `1 ${a} = ${one.toLocaleString("en-US", { maximumSignificantDigits: 5 })} ${b}`, value = money(r, b);
  return { kind: "currency", label: `Currency · ECB rate${day ? ` of ${day}` : ""}`, value, detail: `${money(v, a)} · ${rule}`, copy: plain(Number(r.toFixed(b === "JPY" || b === "KRW" ? 0 : 2))),
    cv: { head: `${cap1(curName(a))} to ${curName(b)}`, n: plain(v), lead: curName(a, v !== 1), value, rule, from: a.toLowerCase(), to: b.toLowerCase(), set: "cur", src: `ECB${day ? ` · ${day}` : ""}` } };
};

// ----- Time zone conversion ("3pm est to pst", "15:30 utc in tokyo"): local, Intl's zone data, 0 ms -----
const TZ = { est: "America/New_York", edt: "America/New_York", et: "America/New_York", eastern: "America/New_York", "new york": "America/New_York",
  cst: "America/Chicago", cdt: "America/Chicago", ct: "America/Chicago", central: "America/Chicago", chicago: "America/Chicago",
  mst: "America/Denver", mdt: "America/Denver", mt: "America/Denver", mountain: "America/Denver", denver: "America/Denver", arizona: "America/Phoenix", phoenix: "America/Phoenix",
  pst: "America/Los_Angeles", pdt: "America/Los_Angeles", pt: "America/Los_Angeles", pacific: "America/Los_Angeles", "los angeles": "America/Los_Angeles", la: "America/Los_Angeles",
  akst: "America/Anchorage", alaska: "America/Anchorage", hst: "Pacific/Honolulu", hawaii: "Pacific/Honolulu",
  utc: "UTC", gmt: "UTC", z: "UTC", bst: "Europe/London", uk: "Europe/London", london: "Europe/London",
  cet: "Europe/Paris", cest: "Europe/Paris", paris: "Europe/Paris", berlin: "Europe/Berlin", eet: "Europe/Athens", msk: "Europe/Moscow", moscow: "Europe/Moscow",
  ist: "Asia/Kolkata", india: "Asia/Kolkata", dubai: "Asia/Dubai", gst: "Asia/Dubai", sgt: "Asia/Singapore", singapore: "Asia/Singapore", hkt: "Asia/Hong_Kong", "hong kong": "Asia/Hong_Kong",
  "china": "Asia/Shanghai", beijing: "Asia/Shanghai", shanghai: "Asia/Shanghai", jst: "Asia/Tokyo", japan: "Asia/Tokyo", tokyo: "Asia/Tokyo", kst: "Asia/Seoul", korea: "Asia/Seoul", seoul: "Asia/Seoul",
  aest: "Australia/Sydney", aedt: "Australia/Sydney", sydney: "Australia/Sydney", melbourne: "Australia/Melbourne", nzst: "Pacific/Auckland", nzdt: "Pacific/Auckland", auckland: "Pacific/Auckland" };
// The pickers: one entry per zone, named the way people say it
export const TZ_LIST = [["est", "Eastern (New York)"], ["cst", "Central (Chicago)"], ["mst", "Mountain (Denver)"], ["arizona", "Arizona"], ["pst", "Pacific (Los Angeles)"], ["akst", "Alaska"], ["hst", "Hawaii"],
  ["utc", "UTC"], ["london", "London"], ["paris", "Paris"], ["berlin", "Berlin"], ["eet", "Athens"], ["moscow", "Moscow"], ["dubai", "Dubai"], ["india", "India"], ["singapore", "Singapore"],
  ["hong kong", "Hong Kong"], ["china", "China"], ["tokyo", "Tokyo"], ["seoul", "Seoul"], ["sydney", "Sydney"], ["melbourne", "Melbourne"], ["auckland", "Auckland"]].map(([k, n]) => ({ k, n }));
const TZ_NAMES = Object.keys(TZ).sort((a, b) => b.length - a.length).join("|");
const TZ_RE = new RegExp(`^(?:convert\\s+|what(?:'s| is)\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?\\s+(${TZ_NAMES})(?:\\s+time)?\\s+(?:to|in|into|=)\\s+(${TZ_NAMES})(?:\\s+time)?\\s*\\??$`, "i");
const tzParts = (zone, t) => { const o = {}; for (const p of new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(t)) o[p.type] = +p.value; return o; };
const tzOff = (zone, t) => { const p = tzParts(zone, t); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(t / 60000) * 60000; };
// Intl's en-US short names cover the US zones and UTC; elsewhere it says "GMT+9", so the common names are kept here
// as [standard, summer] (summer = this instant's offset is above the year's lowest)
const TZ_ABBR = { "Asia/Tokyo": ["JST"], "Asia/Seoul": ["KST"], "Asia/Kolkata": ["IST"], "Asia/Singapore": ["SGT"], "Asia/Hong_Kong": ["HKT"], "Asia/Dubai": ["GST"], "Europe/Moscow": ["MSK"],
  "Asia/Shanghai": ["China time"], "Europe/London": ["GMT", "BST"], "Europe/Paris": ["CET", "CEST"], "Europe/Berlin": ["CET", "CEST"], "Europe/Athens": ["EET", "EEST"],
  "Australia/Sydney": ["AEST", "AEDT"], "Australia/Melbourne": ["AEST", "AEDT"], "Pacific/Auckland": ["NZST", "NZDT"] };
const tzAbbr = (zone, t) => {
  const k = TZ_ABBR[zone];
  if (k) { const y = new Date(t).getUTCFullYear(), std = Math.min(tzOff(zone, Date.UTC(y, 0, 1)), tzOff(zone, Date.UTC(y, 6, 1))); return k[tzOff(zone, t) > std && k[1] ? 1 : 0]; }
  return (new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "short" }).formatToParts(t).find((p) => p.type === "timeZoneName") || {}).value || zone;
};
const hm = (h, m) => `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
export const tzConvert = (q, now = Date.now()) => {
  const m = TZ_RE.exec(String(q).trim().toLowerCase().replace(/\s+/g, " "));
  if (!m) return null;
  let h = +m[1]; const mi = m[2] ? +m[2] : 0, ap = m[3] ? m[3][0] : "";
  if (mi > 59 || (ap ? h < 1 || h > 12 : h > 23) || (!ap && !m[2])) return null; // "3 est to pst" alone: not clearly a time
  if (ap === "p" && h < 12) h += 12; if (ap === "a" && h === 12) h = 0;
  const za = TZ[m[4]], zb = TZ[m[5]];
  if (za === zb) return null;
  const d = tzParts(za, now), wall = Date.UTC(d.year, d.month - 1, d.day, h, mi);
  let t = wall - tzOff(za, wall); t = wall - tzOff(za, t); // today in the first zone, at that wall time
  const e = tzParts(zb, t), dd = Math.round((Date.UTC(e.year, e.month - 1, e.day) - Date.UTC(d.year, d.month - 1, d.day)) / 864e5);
  const A = tzAbbr(za, t), B = tzAbbr(zb, t);
  const diff = (tzOff(zb, t) - tzOff(za, t)) / 36e5, dh = Math.abs(diff);
  const day = dd === 0 ? "same day" : dd > 0 ? "next day" : "previous day";
  const value = `${hm(e.hour, e.minute)} ${B}`, lead = `${hm(h, mi)} ${A}`;
  const rule = diff === 0 ? `Same time · ${day}` : `${B} is ${dh % 1 ? dh.toFixed(1).replace(/\.0$/, "") : dh} hour${dh === 1 ? "" : "s"} ${diff > 0 ? "ahead of" : "behind"} ${A} · ${day}`;
  return { kind: "tz", label: "Time zones", value, detail: `${lead} = ${value} · ${day}`, copy: value,
    cv: { head: `${A} to ${B}`, n: hm(h, mi).replace(/ (AM|PM)$/, (x) => x.toLowerCase().replace(" ", "")), lead: A, value, rule, from: m[4], to: m[5], set: "tz", src: "" } };
};

// ----- Task 122: the cards degoog's Time, UUID, IP Lookup and Speed Test plugins gave, now ours (they are switched off) -----
// Time in a place: Intl's own zone list (a city = the last part of "Asia/Tokyo": ~400 cities) + the names above; 0 ms, local.
// A place Intl has no zone for (a small town) gets no card and the results answer it, like Google does.
const CITY = (() => {
  const m = new Map();
  try { for (const z of Intl.supportedValuesOf("timeZone")) { const c = z.split("/").pop().replace(/_/g, " "); const k = c.toLowerCase(); if (!m.has(k)) m.set(k, [z, c]); } } catch {}
  const al = { mumbai: "Asia/Kolkata", delhi: "Asia/Kolkata", "new delhi": "Asia/Kolkata", bangalore: "Asia/Kolkata", bengaluru: "Asia/Kolkata", beijing: "Asia/Shanghai", shanghai: "Asia/Shanghai", "san francisco": "America/Los_Angeles", seattle: "America/Los_Angeles", boston: "America/New_York", miami: "America/New_York", washington: "America/New_York", dc: "America/New_York", austin: "America/Chicago", dallas: "America/Chicago", houston: "America/Chicago", "las vegas": "America/Los_Angeles", "mexico city": "America/Mexico_City", "rio de janeiro": "America/Sao_Paulo", "ho chi minh city": "Asia/Ho_Chi_Minh", saigon: "Asia/Ho_Chi_Minh", kyiv: "Europe/Kyiv", rome: "Europe/Rome", madrid: "Europe/Madrid", amsterdam: "Europe/Amsterdam", dublin: "Europe/Dublin", istanbul: "Europe/Istanbul", cairo: "Africa/Cairo", johannesburg: "Africa/Johannesburg", lagos: "Africa/Lagos", nairobi: "Africa/Nairobi" };
  for (const [k, z] of Object.entries(al)) if (!m.has(k)) m.set(k, [z, k.replace(/\b\w/g, (c) => c.toUpperCase())]);
  for (const [k, z] of Object.entries(TZ)) if (!m.has(k)) m.set(k, [z, k.length <= 4 ? k.toUpperCase() : k.replace(/\b\w/g, (c) => c.toUpperCase())]);
  return m;
})();
const CLOCK_RE = /^(?:what(?:'s| is)\s+)?(?:the\s+)?(?:current\s+|local\s+)?time(?:\s+is\s+it)?(?:\s+(?:in|at|for)\s+(.+?))?\s*\??$|^what\s+time\s+is\s+it(?:\s+(?:in|at)\s+(.+?))?\s*\??$|^(.+?)\s+(?:current\s+|local\s+)?time$/i;
export const clockAnswer = (q, now = Date.now()) => {
  const m = CLOCK_RE.exec(String(q).trim().replace(/\s+/g, " "));
  if (!m) return null;
  const place = (m[1] || m[2] || m[3] || "").toLowerCase().replace(/^the\s+/, "").trim();
  let zone, name;
  if (place) { const c = CITY.get(place); if (!c) return null; [zone, name] = c; }
  else if (m[3] === undefined) { try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {} name = "your device"; if (!zone) return null; }
  else return null;
  const p = tzParts(zone, now), here = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return zone; } })();
  const day = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "long", month: "long", day: "numeric" }).format(now);
  const abbr = tzAbbr(zone, now), diff = (tzOff(zone, now) - tzOff(here, now)) / 36e5, dh = Math.abs(diff);
  const rel = place && diff !== 0 ? ` · ${dh % 1 ? dh.toFixed(1).replace(/\.0$/, "") : dh} hour${dh === 1 ? "" : "s"} ${diff > 0 ? "ahead of" : "behind"} you` : "";
  const value = `${hm(p.hour, p.minute)} ${abbr}`;
  return { kind: "pattern", label: place ? `Time in ${name}` : "Time now", value, detail: `${day}${rel}`, copy: value };
};
// UUID: "uuid", "generate uuid", "guid" -> one fresh version-4 UUID (a new search = a new one)
export const uuidAnswer = (q) => {
  if (!/^(?:(?:generate|create|new|random)\s+)?(?:a\s+)?(?:random\s+)?(?:uuid|guid)(?:\s*(?:v|version\s*)?4)?\s*(?:generator)?$/i.test(String(q).trim())) return null;
  const u = globalThis.crypto && globalThis.crypto.randomUUID ? globalThis.crypto.randomUUID() : null;
  return u && { kind: "pattern", label: "UUID (version 4)", value: u, detail: "Random · search again for a new one", copy: u };
};
// "my ip" and "speed test": the page can't know your public address and a speed test needs a far server, so a link to
// one that does (Cloudflare's test and ipify, both without sign-in)
export const toolLink = (q) => {
  const s = String(q).trim().replace(/\s+/g, " ");
  if (/^(?:what(?:'s| is)\s+)?my\s+(?:public\s+|external\s+)?ip(?:\s+address)?\s*\??$|^ip\s+address$|^what(?:'s| is)\s+my\s+ip\s+address\s*\??$/i.test(s)) return res("Your IP address", "Show my public IP address", "https://api.ipify.org/", "Opens a page with only your address (ipify.org)", "https://api.ipify.org/");
  if (/^(?:internet\s+|wi-?fi\s+|network\s+)?speed\s?test$|^(?:run\s+a\s+|do\s+a\s+)?(?:internet\s+)?speed\s?test$|^test\s+my\s+(?:internet\s+)?(?:speed|connection)$|^how\s+fast\s+is\s+my\s+(?:internet|wi-?fi)\s*\??$/i.test(s)) return res("Speed test", "Test your internet speed", "https://speed.cloudflare.com/", "Download, upload and latency (Cloudflare)", "https://speed.cloudflare.com/");
  return null;
};

// ----- Versions and support (endoflife.date): the page asks the server for one product's release cycles at page
// load (only the product name leaves the page), and draws the answer with the results if it's in hand by then.
const EOL = [
  ["ios", "iOS", "ios|iphone os"], ["ipados", "iPadOS", "ipados"], ["macos", "macOS", "macos|mac os|osx|os x"], ["windows", "Windows", "windows"],
  ["windows-server", "Windows Server", "windows server"], ["android", "Android", "android"], ["python", "Python", "python"], ["nodejs", "Node.js", "node|nodejs|node\\.js"],
  ["php", "PHP", "php"], ["go", "Go", "go|golang"], ["ruby", "Ruby", "ruby"], ["django", "Django", "django"], ["react", "React", "react"], ["angular", "Angular", "angular"],
  ["vue", "Vue", "vue|vue\\.js|vuejs"], ["ubuntu", "Ubuntu", "ubuntu"], ["debian", "Debian", "debian"], ["fedora", "Fedora", "fedora"], ["postgresql", "PostgreSQL", "postgres|postgresql"],
  ["mysql", "MySQL", "mysql"], ["mongodb", "MongoDB", "mongodb|mongo"], ["redis", "Redis", "redis"], ["nginx", "nginx", "nginx"], ["kubernetes", "Kubernetes", "kubernetes|k8s"],
  ["docker-engine", "Docker Engine", "docker"], ["dotnet", ".NET", "\\.net|dotnet"], ["firefox", "Firefox", "firefox"], ["electron", "Electron", "electron"], ["laravel", "Laravel", "laravel"],
  ["rails", "Ruby on Rails", "rails|ruby on rails"], ["spring-boot", "Spring Boot", "spring boot"],
];
const EOL_ALT = EOL.map((x) => x[2]).join("|");
const eolOf = (w) => EOL.find((x) => new RegExp(`^(?:${x[2]})$`, "i").test(w));
// "latest ios", "what is the latest version of python", "node latest version", "is windows 10 supported",
// "python 3.8 end of life", "when does ubuntu 20.04 end support" -> {slug, name, cycle, ask}
export const eolQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/\?$/, "");
  let m, ask = "", w = "", cycle = "";
  if ((m = new RegExp(`^(?:what(?:'s| is) the )?(?:latest|newest|current) (?:version of |release of )?(${EOL_ALT})(?: version| release)?$`).exec(s))) { ask = "latest"; w = m[1]; }
  else if ((m = new RegExp(`^(${EOL_ALT}) (?:latest|newest|current)(?: version| release)?$`).exec(s))) { ask = "latest"; w = m[1]; }
  else if ((m = new RegExp(`^is (${EOL_ALT}) ([\\w.]+) (?:still )?supported$`).exec(s))) { ask = "support"; w = m[1]; cycle = m[2]; }
  else if ((m = new RegExp(`^(${EOL_ALT}) ([\\w.]+) (?:end of life|eol|end of support|support end(?:s)?|support)$`).exec(s))) { ask = "support"; w = m[1]; cycle = m[2]; }
  else if ((m = new RegExp(`^when (?:does|will) (${EOL_ALT}) ([\\w.]+) (?:reach end of life|end support|lose support|stop being supported)$`).exec(s))) { ask = "support"; w = m[1]; cycle = m[2]; }
  if (!ask) return null;
  const p = eolOf(w);
  return p ? { slug: p[0], name: p[1], cycle, ask } : null;
};
const dayText = (d, now) => {
  const t = Date.parse(`${d}T12:00:00Z`);
  if (!Number.isFinite(t)) return "";
  const days = Math.round((Date.UTC(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate()) - Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth(), new Date(t).getUTCDate())) / 864e5);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days > 1 && days <= 6) return `${days} days ago`;
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
};
const isDate = (x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
// cycles: [{cycle, releaseDate, eol, latest, latestReleaseDate}] newest first (endoflife.date's order)
export const eolAnswer = (e, cycles, now = Date.now()) => {
  if (!e || !Array.isArray(cycles) || !cycles.length) return null;
  const today = new Date(now).toISOString().slice(0, 10);
  const ended = (c) => (c.eol === true || (isDate(c.eol) && c.eol <= today));
  if (e.ask === "latest") {
    const c = cycles.find((x) => x && x.latest && (!x.releaseDate || x.releaseDate <= today)) || cycles[0];
    if (!c || !c.latest) return null;
    const v = String(c.latest).startsWith(String(c.cycle).split("-")[0]) || /^\d/.test(String(c.latest)) ? c.latest : `${c.cycle} (${c.latest})`;
    const rel = isDate(c.latestReleaseDate) ? dayText(c.latestReleaseDate, now) : "";
    return { kind: "version", label: `Latest ${e.name}`, value: `${e.name} ${v}`, detail: [rel && `Released ${rel}`, ended(c) ? "no longer supported" : isDate(c.eol) ? `supported until ${dayText(c.eol, now)}` : "supported"].filter(Boolean).join(" · "), copy: String(v), src: "endoflife.date" };
  }
  // Support: that cycle ("10", "3.8", "20.04"); Windows' enterprise / IoT / LTSC editions aren't what people mean
  const want = String(e.cycle).toLowerCase();
  const pick = cycles.filter((c) => { const n = String(c.cycle).toLowerCase(); return (n === want || n.startsWith(`${want}-`) || n.startsWith(`${want}.`)) && !(e.slug === "windows" && /(?:^|-)(?:e|iot|lts|ltsc|ltsb)(?:-|$)/.test(n)); });
  if (!pick.length) return null;
  const c = pick[0];
  const end = isDate(c.eol) ? dayText(c.eol, now) : "";
  const ed = String(c.cycle).toLowerCase() === want ? "" : String(c.cycle).slice(want.length + 1).replace(/-w$/i, "").toUpperCase(); // "10-22h2-w" -> "22H2"
  const yes = !ended(c);
  return { kind: "version", label: `${e.name} ${e.cycle} support`, value: yes ? "Yes" : "No", detail: [yes ? (end ? `Supported until ${end}` : "Still supported") : (end ? `Ended ${end}` : "Ended"), ed, c.latest ? `latest ${c.latest}` : ""].filter(Boolean).join(" · "), copy: yes ? "Yes" : "No", src: "endoflife.date" };
};

// ----- Facts from Wikidata ("how tall is the eiffel tower", "pittsburgh population", "when was X born", "ceo of X",
// "distance between A and B"). The page sends only the fact asked and the subject's name; the server looks the
// subject up and sends back that one property. Drawn with the results if in hand, like every network answer.
export const WD_PROP = { height: "P2048", population: "P1082", born: "P569", age: "P569", died: "P570", founded: "P571", ceo: "P169", released: "P577", distance: "P625" };
const WD_RULES = [
  [/^(?:how tall is|how high is|what is the height of|height of) (?:the )?(.+)$/, "height"], [/^(?:the )?(.+?) (?:height|how tall)$/, "height"],
  [/^(?:what is the )?population of (.+)$/, "population"], [/^(.+?) population$/, "population"], [/^how many people live in (.+)$/, "population"],
  [/^when (?:was|is) (.+?) born$/, "born"], [/^(.+?) (?:birthday|date of birth|born)$/, "born"], [/^how old is (.+)$/, "age"],
  [/^when did (.+?) die$/, "died"], [/^(.+?) (?:death date|died)$/, "died"],
  [/^when was (.+?) (?:founded|established|built)$/, "founded"], [/^(.+?) (?:founded|founding date)$/, "founded"],
  [/^(?:who is (?:the )?)?ceo of (.+)$/, "ceo"], [/^(.+?) ceo$/, "ceo"],
  [/^when (?:was|did) (.+?) (?:released|come out)$/, "released"], [/^(.+?) release date$/, "released"],
];
export const wdQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[?!.]+$/, "");
  let m = /^(?:distance|how far is it|how far) (?:between|from) (.+?) (?:and|to) (.+)$/.exec(s) || /^how far is (.+?) from (.+)$/.exec(s);
  if (m) return { fact: "distance", s: m[1].replace(/^the /, ""), s2: m[2].replace(/^the /, "") };
  for (const [re, fact] of WD_RULES) if ((m = re.exec(s))) { const subj = m[1].replace(/^the /, "").trim(); if (subj.length >= 2 && subj.split(" ").length <= 6) return { fact, s: subj }; }
  return null;
};
const UNIT_M = { Q11573: 1, Q174728: 0.01, Q3710: 0.3048, Q828224: 1000, Q11570: null };
const wdDay = (t, prec) => {
  const m = /^([+-]\d+)-(\d{2})-(\d{2})/.exec(String(t || ""));
  if (!m) return "";
  const y = Number(m[1]);
  if (prec <= 9 || m[2] === "00") return y < 0 ? `${-y} BC` : String(y);
  const d = new Date(Date.UTC(2000, Number(m[2]) - 1, Number(m[3] === "00" ? 1 : m[3])));
  return prec === 10 || m[3] === "00" ? `${d.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })} ${y}` : `${d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}, ${y}`;
};
const ageAt = (t, now, end) => {
  const a = /^\+(\d{4})-(\d{2})-(\d{2})/.exec(String(t || "")); if (!a) return null;
  const e = end ? /^\+(\d{4})-(\d{2})-(\d{2})/.exec(String(end)) : null;
  const n = new Date(now), Y = e ? +e[1] : n.getFullYear(), M = e ? +e[2] : n.getMonth() + 1, D = e ? +e[3] : n.getDate();
  if (+a[2] === 0) return null;
  return Y - +a[1] - (M < +a[2] || (M === +a[2] && D < +a[3]) ? 1 : 0);
};
const hav = (a, b) => { const R = 6371.0088, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r; const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
// d: server answer {label, desc, v: [{amount, unit} | {time, prec, asOf} | {label} | {lat, lon}], b?: same for subject 2}
export const wdAnswer = (w, d, now = Date.now()) => {
  if (!w || !d || !d.label || !Array.isArray(d.v) || !d.v.length) return null;
  const v = d.v[0], who = d.label, src = "Wikidata";
  const desc = d.desc ? ` · ${d.desc}` : "";
  if (w.fact === "height") {
    const f = UNIT_M[v.unit];
    const amt = Number(v.amount);
    if (!f || !Number.isFinite(amt)) return null;
    const mtr = amt * f, ft = mtr / 0.3048;
    return { kind: "fact", label: `${who} · height`, value: `${fmtNum(mtr, 4)} m`, detail: `${Math.round(ft).toLocaleString("en-US")} ft${desc}`, copy: `${plain(mtr)} m`, src };
  }
  if (w.fact === "population") {
    const n = Number(v.amount);
    if (!Number.isFinite(n) || n <= 0) return null;
    const asOf = v.asOf ? wdDay(v.asOf, 9) : "";
    return { kind: "fact", label: `${who} · population`, value: Math.round(n).toLocaleString("en-US"), detail: `${asOf ? `as of ${asOf}` : ""}${asOf ? desc : desc.slice(3)}`, copy: String(Math.round(n)), src };
  }
  if (w.fact === "age") {
    const age = v.prec >= 11 ? ageAt(v.time, now, d.died) : null;
    if (age == null || d.died) return null; // "how old was" isn't asked; a person who died gets no "age"
    return { kind: "fact", label: `${who} · age`, value: `${age} years`, detail: `born ${wdDay(v.time, v.prec)}${desc}`, copy: String(age), src };
  }
  if (w.fact === "born" || w.fact === "died" || w.fact === "founded" || w.fact === "released") {
    const day = wdDay(v.time, v.prec);
    if (!day) return null;
    let extra = "";
    if (w.fact === "born" && v.prec >= 11) { const died = d.died; const age = ageAt(v.time, now, died); if (age != null) extra = died ? ` · died at ${age}` : ` · age ${age}`; }
    const what = { born: "born", died: "died", founded: "founded", released: "released" }[w.fact];
    return { kind: "fact", label: `${who} · ${what}`, value: day, detail: `${extra.slice(3)}${extra ? desc : desc.slice(3)}`, copy: day, src };
  }
  if (w.fact === "ceo") {
    if (!v.label) return null;
    return { kind: "fact", label: `${who} · CEO`, value: v.label, detail: desc.slice(3), copy: v.label, src };
  }
  if (w.fact === "distance") {
    const b = d.b;
    if (!b || !b.label || !Array.isArray(b.v) || !b.v.length || !Number.isFinite(v.lat) || !Number.isFinite(b.v[0].lat)) return null;
    const km = hav(v, b.v[0]), mi = km / 1.609344;
    return { kind: "fact", label: `${who} to ${b.label} · straight line`, value: `${fmtNum(km, 3)} km`, detail: `${Math.round(mi).toLocaleString("en-US")} mi as the crow flies`, copy: `${Math.round(km)} km`, src };
  }
  return null;
};

// ----- CMU course card (CMU Courses' numbers: ScottyLabs course-tool fce.ts aggregateFCEs + user.ts defaults) -----
// Drop 0% response rate, fall + spring only, Pittsburgh only, exact-duplicate rows merged, the 2 most recent counted
// semesters, means weighted by respondents. rating[7] = teaching, rating[8] = course (0-based).
const SEM = { spring: 1, summer: 2, fall: 3 };
const pct = (x) => { const n = parseFloat(String(x ?? "").replace("%", "")); return Number.isFinite(n) ? n : 0; };
const prettyName = (n) => { const m = /^\s*([^,]+),\s*(.+)$/.exec(String(n || "")); const t = (x) => x.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (a, b, c) => b + c.toUpperCase()); return m ? { full: `${t(m[2])} ${t(m[1])}`, last: t(m[1]) } : { full: t(String(n || "").trim()), last: t(String(n || "").trim().split(" ").pop() || "") }; };
export const cmuAgg = (rows) => {
  const seen = new Set();
  const ok = (Array.isArray(rows) ? rows : []).filter((r) => {
    if (!r || !Array.isArray(r.rating) || r.rating.length < 9) return false;
    const sem = String(r.semester || "").toLowerCase();
    if (sem !== "fall" && sem !== "spring") return false;
    if (pct(r.responseRate) <= 0 || !(Number(r.numRespondents) > 0)) return false;
    if (r.location && !/pittsburgh/i.test(String(r.location))) return false;
    const k = JSON.stringify(r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const key = (r) => Number(r.year) * 10 + SEM[String(r.semester).toLowerCase()];
  const sems = [...new Set(ok.map(key))].sort((a, b) => b - a).slice(0, 2);
  const use = ok.filter((r) => sems.includes(key(r)));
  if (!use.length) return null;
  const wmean = (rs, f) => { let a = 0, n = 0; for (const r of rs) { const v = Number(f(r)), w = Number(r.numRespondents); if (Number.isFinite(v) && w > 0) { a += v * w; n += w; } } return n ? a / n : null; };
  const latest = use.filter((r) => key(r) === sems[0]);
  const profs = [];
  for (const r of latest) for (const raw of String(r.instructor || "").split(/;|\band\b/)) {
    const nm = raw.trim();
    if (!nm || profs.some((p) => p.raw === nm)) continue;
    const mine = use.filter((x) => String(x.instructor || "").includes(nm));
    profs.push({ raw: nm, ...prettyName(nm), rating: wmean(mine, (x) => x.rating[7]) });
  }
  profs.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const s0 = latest[0];
  return { hrs: wmean(use, (r) => r.hrsPerWeek), teach: wmean(use, (r) => r.rating[7]), course: wmean(use, (r) => r.rating[8]), n: use.reduce((a, r) => a + Number(r.numRespondents), 0), sem: `${String(s0.semester).replace(/^./, (c) => c.toUpperCase())} ${s0.year}`, profs };
};
const one = (x) => (x == null ? "" : (Math.round(x * 10) / 10).toFixed(1));
// c: cmuCourse(q) result; course: {courseID, name, units, prereqs}; fces: rows
export const cmuAnswer = (c, course, fces) => {
  if (!c || !c.level || !course || !course.name) return null;
  const agg = cmuAgg(fces);
  const ids = String(course.prereqs || "").match(/\b\d{2}-?\d{3}\b/g) || [];
  const pre = [...new Set(ids.map((x) => (x.includes("-") ? x : `${x.slice(0, 2)}-${x.slice(2)}`)))];
  const parts = [];
  if (course.units != null && String(course.units).trim()) parts.push(`${String(course.units).trim()} units`);
  if (agg && agg.hrs != null) parts.push(`${one(agg.hrs)} hrs/wk`);
  if (agg && agg.course != null) parts.push({ stars: Math.round(agg.course * 10) / 10 });
  if (pre.length) parts.push(`prereq ${pre[0]}${pre.length > 1 ? ` +${pre.length - 1}` : ""}`);
  const profs = agg ? agg.profs.map((p) => ({ full: p.full, last: p.last, r: one(p.rating) })) : [];
  return { kind: "cmu", label: "CMU Courses", title: `${c.id} ${course.name}`, href: `https://cmucourses.com/course/${c.id}`, parts, sem: agg ? agg.sem : "", profs, prof: !!c.prof, copy: "" };
};

// ----- Sports card (Round 5 5.1.3, task 85) from the server's ESPN game ({state pre|in|post, detail, date, away, home,
// league, week, tv, play, poss, last, next, rec, stand}) -----
// Two views, one frame (head + meta right, one piece, facts): "game" = a live game, one that started in the last 24 h
// (tonight / last night) or one starting in the next 16 h (today): the two scores in value size, records under the
// names, line score; "team" = no game today: Last and Next rows (opponent, result or date + TV) and the standing.
const spDay = (t, now, time) => {
  const d = new Date(t), n = new Date(now);
  const same = (x, y) => x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
  const tm = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const day = same(d, n) ? "Today" : same(d, new Date(now + 86400000)) ? "Tomorrow" : same(d, new Date(now - 86400000)) ? "Yesterday" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return time ? `${day} ${tm}` : day;
};
const spDash = (x) => String(x || "").replace(/-/g, "–");
export const sportsAnswer = (g, now = Date.now()) => {
  if (!g || !g.away || !g.home || !g.away.abbr || !g.home.abbr || !["pre", "in", "post"].includes(g.state)) return null;
  const t = Date.parse(g.date), ok = Number.isFinite(t);
  const side = (x) => ({ abbr: x.abbr, name: x.name || x.abbr, logo: x.logo || "", score: x.score || "", winner: !!x.winner, record: spDash(x.record) });
  const teams = [side(g.away), side(g.home)];
  const game = g.state === "in" || (ok && g.state === "post" && now - t < 24 * 3600000) || (ok && g.state === "pre" && t - now < 16 * 3600000);
  const mine = (e) => (e.home.abbr === g.team ? [e.home, e.away] : e.away.abbr === g.team ? [e.away, e.home] : null);
  const row = (e, last) => {
    const m = e && mine(e), et = e && Date.parse(e.date);
    if (!m || !Number.isFinite(et)) return null;
    const [me, op] = m;
    return { opp: { abbr: op.abbr, name: op.name || op.abbr, logo: op.logo || "" }, at: me === e.home ? "vs" : "at", res: last ? (me.winner ? "W" : op.winner ? "L" : "T") : "", score: last ? `${me.score}–${op.score}` : "", when: last ? spDay(et, now, false) : [spDay(et, now, true), e.tv].filter(Boolean).join(" · ") };
  };
  const last = row(g.last, true), next = row(g.next, false);
  if (!game && (last || next)) {
    return { kind: "sports", mode: "team", label: [g.league, g.teamName || g.team].filter(Boolean).join(" · "), status: "ESPN", live: false, teams, last, next, stand: [spDash(g.rec), g.stand].filter(Boolean).join(" · "), copy: "" };
  }
  // Line score: periods + T, only when both teams have the same number of periods
  const la = Array.isArray(g.away.lines) ? g.away.lines : [], lh = Array.isArray(g.home.lines) ? g.home.lines : [];
  const lines = g.state !== "pre" && la.length && la.length === lh.length ? { heads: [...la.map((_, i) => String(i + 1)), "T"], rows: [[g.away.abbr, ...la, g.away.score], [g.home.abbr, ...lh, g.home.score]] } : null;
  const status = g.state === "in" ? (g.detail || "Live") : g.state === "post" ? (g.detail || "Final") : [ok ? spDay(t, now, true) : "", g.tv].filter(Boolean).join(" · ") || "Next game";
  return { kind: "sports", mode: "game", label: [g.league, g.week].filter(Boolean).join(" · "), live: g.state === "in", status, teams, showScore: g.state !== "pre", lines, play: g.state === "in" ? String(g.play || "") : "", poss: g.state === "in" ? String(g.poss || "") : "", copy: g.state === "pre" ? "" : `${g.away.abbr} ${g.away.score} – ${g.home.score} ${g.home.abbr}` };
};

// ----- Weather card (Round 5 5.1.2, task 85) from the server's /wx ({place, at, now, hours, days}, °C) -----
// Condition words and icon by WMO code (Open-Meteo's weather_code)
export const wxCond = (code, day = 1) => {
  const c = Number(code);
  const n = day ? "" : "n";
  if (c === 0) return ["Clear", day ? "sun" : "moon"];
  if (c === 1) return ["Mostly clear", day ? "sun" : "moon"];
  if (c === 2) return ["Partly cloudy", `part${n}`];
  if (c === 3) return ["Cloudy", "cloud"];
  if (c === 45 || c === 48) return ["Fog", "fog"];
  if (c >= 51 && c <= 57) return ["Drizzle", "rain"];
  if (c === 66 || c === 67) return ["Freezing rain", "rain"];
  if (c >= 61 && c <= 65) return [c === 65 ? "Heavy rain" : "Rain", "rain"];
  if (c >= 71 && c <= 77) return [c === 75 ? "Heavy snow" : "Snow", "snow"];
  if (c >= 80 && c <= 82) return ["Showers", "rain"];
  if (c === 85 || c === 86) return ["Snow showers", "snow"];
  if (c >= 95) return ["Thunderstorms", "storm"];
  return ["", "cloud"];
};
// °F on devices whose region uses it (US and a few others), °C everywhere else
export const wxFahr = (locale) => /-(US|LR|MM|BS|BZ|KY|PW|FM|MH)\b/i.test(String(locale || ""));
const wxHour = (iso) => { const h = Number(String(iso).slice(11, 13)); return Number.isFinite(h) ? `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}` : ""; };
const wxDay = (ymd) => { const t = Date.parse(`${ymd}T12:00:00Z`); return Number.isFinite(t) ? new Date(t).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }) : ""; };
const SNOWY = (code) => (code >= 71 && code <= 77) || code === 85 || code === 86;
export const wxAnswer = (w, { f = true, now = Date.now() } = {}) => {
  if (!w || !w.now || !Array.isArray(w.hours) || !Array.isArray(w.days) || w.days.length < 2 || w.hours.length < 12 || !Number.isFinite(w.now.c)) return null;
  const T = (c) => (Number.isFinite(c) ? Math.round(f ? c * 9 / 5 + 32 : c) : null);
  const deg = (c) => (T(c) == null ? "" : `${T(c)}°`);
  const pct = (p) => (Number.isFinite(p) && p >= 20 ? `${Math.round(p / 10) * 10}%` : "");
  const [cond, icon] = wxCond(w.now.code, w.now.day);
  const today = w.days[0];
  // One plain line only when it matters: precipitation >= 50% in the next 12 hours (when it starts, or until when if
  // it's already falling); else nothing
  let line = "";
  const h12 = w.hours.slice(0, 12), wet = (h) => Number.isFinite(h.p) && h.p >= 50;
  const first = h12.findIndex(wet);
  if (first >= 0) {
    const word = SNOWY(h12[first].code) || SNOWY(w.now.code) ? "Snow" : "Rain", max = Math.max(...h12.slice(first).map((h) => h.p || 0));
    const nowWet = /rain|snow|storm/.test(icon);
    const stop = h12.findIndex((h, i) => i > first && !wet(h));
    if (!nowWet) line = `${word} from ${wxHour(h12[first].t)}, ${Math.round(max / 10) * 10}%`;
    else if (stop > 0) line = `${word} until ${wxHour(h12[stop].t)}`;
  }
  const cell = (h) => { const [, ic] = wxCond(h.code, h.day); return { h: wxHour(h.t), icon: ic, t: deg(h.c), p: pct(h.p) }; };
  const every = (n, k) => w.hours.filter((_, i) => i % n === 0).slice(0, k).map(cell);
  // Week: one shared scale for every row's low-high bar (the week read in one look), today's now dot on it
  const days = w.days.slice(0, 7).filter((d) => Number.isFinite(d.hi) && Number.isFinite(d.lo));
  const lo = Math.min(...days.map((d) => d.lo), w.now.c), hi = Math.max(...days.map((d) => d.hi), w.now.c), span = Math.max(1, hi - lo);
  const frac = (x) => Math.round(((x - lo) / span) * 1000) / 1000;
  const week = days.map((d, i) => ({ name: i === 0 ? "Today" : wxDay(d.d), icon: wxCond(d.code, 1)[1], p: pct(d.p), lo: deg(d.lo), hi: deg(d.hi), a: frac(d.lo), b: frac(d.hi), ...(i === 0 ? { dot: frac(Math.min(Math.max(w.now.c, d.lo), d.hi)) } : {}) }));
  const at = Number.isFinite(w.at) ? new Date(w.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
  const stale = Number.isFinite(w.at) && now - w.at > 3600000;
  return {
    kind: "wx", label: w.place || "", src: `Open-Meteo · ${stale ? "as of " : ""}${at}`, unit: f ? "F" : "C",
    value: deg(w.now.c), icon, cond: [cond, Number.isFinite(w.now.feels) ? `Feels like ${deg(w.now.feels)}` : ""].filter(Boolean).join(" · "),
    hi: deg(today.hi), lo: deg(today.lo), line, h2: every(2, 12), h3: every(3, 8), week,
    copy: `${deg(w.now.c)}${f ? "F" : "C"}${cond ? `, ${cond}` : ""}, ${w.place || ""}`.replace(/, $/, ""),
  };
};

// ----- Stock / index / crypto card (Round 5 5.1.1, task 85) from the server's /stk (Yahoo chart, resolved there) -----
// Which searches: "$AAPL", "<name or ticker> stock [price|quote]", "<name> share price", "stock price <name>", an index
// by name ("dow", "s&p 500", "nasdaq"), a coin with a price word ("bitcoin price", "eth usd"). Only these words go to
// this server (V5); "stocks" (plural) and kinds of stock ("penny stock", "best stock") are lists, not one answer, and
// "stock X" alone is mostly not a company ("stock market", "stock photos"): only "stock price/quote (of) X".
const STK_NOT = /^(?:how|what|whats|why|when|where|which|who|should|is|are|can|do|does|best|top|cheap|cheapest|buy|sell|good|penny|growth|dividend|value|blue chip|meme|ai|tech|oil|energy|common|preferred|free|hot|trending|undervalued|my|a|an|crypto|stock|stocks|share|shares)\b/i;
const STK_COINS = /^(?:bitcoin|btc|ethereum|eth|ether|solana|sol|dogecoin|doge|xrp|ripple|cardano|ada|litecoin|ltc|bnb|tron|polkadot|chainlink|avalanche|shiba inu|shiba|monero|tether|usdc|toncoin|stellar)$/i;
const STK_IDXQ = /^(?:the )?(?:dow(?: jones)?(?: industrial average)?|djia|s ?& ?p(?: 500)?|s and p(?: 500)?|sp ?500|spx|nasdaq(?: composite| 100)?|ndx|russell(?: 2000)?|vix|ftse(?: 100)?|nikkei(?: 225)?|dax)$/i;
export const stkQuery = (q) => {
  const s = String(q || "").trim().replace(/\s+/g, " ").replace(/[?!.]+$/, "");
  if (!s || s.length > 60) return null;
  let m;
  if ((m = /^\$([a-z]{1,5}(?:\.[a-z])?)$/i.exec(s))) return { p: `$${m[1].toUpperCase()}` };
  const idx = s.replace(/\s+(?:index|today|now|price|stock|points|live)$/i, "");
  if (STK_IDXQ.test(idx)) return { p: idx };
  if ((m = /^(.+?)\s+(?:price|price today|price now|live price|usd|to usd|in usd|price in usd|price usd|value|value today)$/i.exec(s)) && STK_COINS.test(m[1])) return { p: m[1] };
  m = /^(.+?)\s+(?:stock|stock price|stock quote|stock price today|stock today|stock now|share price|share price today|shares price|stock value|ticker)$/i.exec(s) || /^(?:stock price|share price|stock quote)\s+(?:of\s+|for\s+)?(.+)$/i.exec(s);
  if (!m) return null;
  const n = m[1].replace(/^the\s+/i, "").trim();
  if (!n || n.split(" ").length > 4 || STK_NOT.test(n) || !/^[$a-z0-9][a-z0-9 .&'’-]*$/i.test(n)) return null;
  return { p: n };
};
const STK_RW = { "1d": "today", "5d": "past 5 days", "1mo": "past month", "6mo": "past 6 months", "1y": "past year", "5y": "past 5 years" };
// 232.15, 41,234.56, 0.1234, 0.00002345 (prices); 52.3M (volume)
export const stkNum = (x) => {
  if (!Number.isFinite(x)) return "";
  const a = Math.abs(x);
  if (a >= 1) return x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (a === 0) return "0.00";
  return Number(x.toPrecision(4)).toString();
};
export const stkVol = (v) => (!Number.isFinite(v) || v <= 0 ? "" : v >= 1e12 ? `${(v / 1e12).toFixed(2)}T` : v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : String(Math.round(v)));
// "▲ 2.31 (1.00%)" / "▼ 0.42 (0.18%)": the arrow carries the direction too, never colour alone (V4)
export const stkChg = (price, base) => {
  if (!Number.isFinite(price) || !Number.isFinite(base) || base === 0) return { t: "", dir: "flat" };
  const d = price - base, pct = (d / base) * 100;
  const dir = Math.abs(d) < 1e-9 ? "flat" : d > 0 ? "up" : "down";
  return { t: `${dir === "down" ? "▼" : dir === "up" ? "▲" : ""} ${stkNum(Math.abs(d))} (${Math.abs(pct).toFixed(2)}%)`.trim(), dir };
};
const stkWhen = (ms, tz, withDay) => { try { return new Date(ms).toLocaleString("en-US", { ...(tz ? { timeZone: tz, timeZoneName: "short" } : {}), ...(withDay ? { month: "short", day: "numeric" } : {}), hour: "numeric", minute: "2-digit" }); } catch { return ""; } };
// The server's 1D answer (+ the chosen range's points) -> the card's data
export const stkAnswer = (s, { r = "1d", rs = null, now = Date.now() } = {}) => {
  if (!s || !Number.isFinite(s.price) || !Number.isFinite(s.prev) || !Array.isArray(s.pts) || s.pts.length < 2) return null;
  const cur = rs && r !== "1d" ? rs : s;
  if (!cur || !Array.isArray(cur.pts) || cur.pts.length < 2) return null;
  const price = r === "1d" ? s.price : Number.isFinite(cur.price) ? cur.price : s.price;
  const base = r === "1d" ? s.prev : cur.base;
  const c = stkChg(price, base);
  const crypto = s.kind === "crypto" || s.type === "crypto", index = s.kind === "index" || s.type === "index";
  const tz = crypto ? "" : s.tz;
  let meta = crypto ? `As of ${stkWhen(s.t || s.at, "", false)}` : s.open ? `As of ${stkWhen(s.t || s.at, tz, false)}` : `At close: ${stkWhen(s.t || (s.sess && s.sess[1]) || s.at, tz, true)}`;
  if (!crypto && !s.open && s.ext && Number.isFinite(s.ext.price)) { const e = stkChg(s.ext.price, s.price); meta += ` · ${s.ext.label} ${stkNum(s.ext.price)} ${e.t}`; }
  const stale = Number.isFinite(s.at) && now - s.at > 3600000;
  const src = `${s.delay > 0 ? `Delayed ${s.delay} min` : "Yahoo Finance"}${stale ? ` · as of ${stkWhen(s.at, "", false)}` : ""}`;
  const sub = crypto ? (s.tick || "") : index ? "Index" : [s.tick, s.exch].filter(Boolean).join(" · ");
  const facts = [["Open", stkNum(s.openPx)], ["High", stkNum(s.hi)], ["Low", stkNum(s.lo)], ["Prev close", stkNum(s.prev)], ["Volume", stkVol(s.vol)]].filter((f) => f[1]);
  const w52 = Array.isArray(s.w52) && s.w52[1] > s.w52[0] ? { lo: stkNum(s.w52[0]), hi: stkNum(s.w52[1]), at: Math.round(Math.min(1, Math.max(0, (s.price - s.w52[0]) / (s.w52[1] - s.w52[0]))) * 1000) / 1000 } : null;
  return {
    kind: "stk", label: s.name || s.tick || "", sub, src, value: stkNum(price), cur: s.cur || "", chg: c.t, dir: c.dir, when: STK_RW[r] || "", meta, r,
    chart: { pts: cur.pts, base, prev: r === "1d" && !crypto, x0: r === "1d" && s.sess ? s.sess[0] : cur.pts[0][0], x1: r === "1d" && s.sess ? s.sess[1] : cur.pts[cur.pts.length - 1][0], tz, day: r === "1d" || r === "5d" },
    facts, w52, copy: `${s.tick || s.name} ${stkNum(price)}${s.cur ? ` ${s.cur}` : ""}`,
  };
};

// ----- Knowledge panel (spec 3): which searches ask for one, and whether the results back it up -----
// Short name-like searches only: no question, task, shopping or command words (those want results or an answer)
const KP_NOT = /^(?:how|what|whats|why|when|where|who|whos|which|is|are|was|do|does|did|can|could|should|will|define|weather|time|best|top|cheap|buy|download|install|watch|play|login|log|sign|free|near|latest|new)\b|\b(?:vs|versus|or|near me|review|reviews|price|prices|deal|deals|stock|tutorial|login|error|errors|support|setup|fix|not working|lyrics|meaning|tickets|hours|menu|coupon|codes?|app|apk|wallpaper|jobs|careers|salary|today|tonight|score|schedule|news|recipe|pdf|reddit)\b/i;
// "X specs", "X price", "X release date"… ask for the panel about X (a product's panel has those facts)
const KP_ASK = / (?:specs|spec sheet|specifications|tech specs|price|msrp|launch price|release date|discontinued|end of production|lyrics|song lyrics|song meaning|chords|guitar chords)$/i;
// A song's words or chords asked for: the song itself has the card (v172 ⚑ "song info" in the top box)
export const kpSongAsk = (q) => / (?:lyrics|song lyrics|song meaning|chords|guitar chords)$/i.test(String(q || "").trim());
// Model numbers (ps5, s24, m1, rtx4090, a7iv) are names; other letter-digit words (tracking numbers, code) aren't
const KP_MODEL = /^\p{L}{1,4}\d{1,5}\p{L}{0,3}$/u;
export const kpQuery = (q) => {
  const s = String(q || "").trim().replace(/\s+/g, " ").replace(KP_ASK, "");
  if (s.length < 2 || s.length > 60 || s.split(" ").length > 5) return null;
  if (!/^[\p{L}\d][\p{L}\d .'&-]*$/u.test(s) || /^[\d .-]+$/.test(s) || KP_NOT.test(s)) return null;
  // Code-like words (useEffect, 1Z999…) aren't names of things
  if (/\p{Ll}\p{Lu}/u.test(s) || s.split(" ").some((w) => /\d\p{L}|\p{L}\d/u.test(w) && !KP_MODEL.test(w))) return null;
  return s;
};
// Titles compared without case, underscores/hyphens or a "(qualifier)"
const kpNorm = (t) => String(t || "").toLowerCase().replace(/[_-]+/g, " ").replace(/[()]/g, " ").replace(/\s+/g, " ").trim();
// The panel shows only when a result is that same article: Wikipedia itself (that result is then hidden: the panel
// replaces it), or the same article on Wikiwand (a Wikipedia mirror) or Britannica (on the user's engines no
// Wikipedia result came back in 50 recorded searches; Britannica's article is the same evidence that this meaning
// is the one the results are about). Returns {ok, wiki: [indices of Wikipedia results]}.
// hosts: a product's own and its maker's official sites (apple.com for an iPhone): a result there backs it up too
// An encyclopedia page names the same thing when its address is the title, or the title plus words the thing's own
// description carries (britannica.com/science/lithium-chemical-element for Lithium, "chemical element with symbol
// Li": v134, the card never showed there), so a page about another meaning of the name never counts
export const kpMatch = (title, urls, hosts = [], desc = "") => {
  const t = kpNorm(title), wiki = [];
  const dw = new Set(kpNorm(desc).split(" ").filter(Boolean));
  const same = (slug) => { const x = kpNorm(slug); if (x === t) return true; if (!t || !x.startsWith(`${t} `)) return false; const rest = x.slice(t.length + 1).split(" ").filter(Boolean); return rest.length > 0 && rest.every((w) => dw.has(w)); };
  let ok = false;
  if (!t) return { ok, wiki };
  (urls || []).forEach((h, i) => {
    let u;
    try { u = new URL(h); } catch { return; }
    let path;
    try { path = decodeURIComponent(u.pathname); } catch { path = u.pathname; }
    const host = u.hostname.replace(/^www\./, "");
    let m;
    if (/^en\.(?:m\.)?wikipedia\.org$/.test(host) && (m = /^\/wiki\/([^/]+)$/.exec(path)) && same(m[1])) { ok = true; wiki.push(i); }
    else if (host === "wikiwand.com" && (m = /^\/en\/(?:articles\/)?([^/]+)$/.exec(path)) && same(m[1])) ok = true;
    else if ((hosts || []).some((x) => host === x || host.endsWith(`.${x}`))) ok = true;
    else if (host === "britannica.com" && (m = /^\/(?:topic|biography|place|science|art|technology|event|animal|plant|money|sports|summary)\/([^/]+)/.exec(path)) && same(m[1])) ok = true;
  });
  return { ok, wiki };
};
// v234 (NEXT task 41(d), Alex 2026-12-08: a perfume search got a card about a plant; "theres always a time and
// place"): a Wikidata card shows only when the page-1 results clearly agree on the thing AND its kind. items: the top
// results in page order, [{url, text}] (text = title + snippet). Most of the top 5 must be about it: the thing's own
// encyclopedia page or official site (kpMatch), or a result whose title, snippet or address names it (the name's
// words in a row). Its kind: when results name it, at least one also says what it is (a word of the thing's own
// description that the name and the search don't already hold: "planet" vs "element" for Mercury); a description with
// no such word passes on the name alone. Pure (no clock, no order dependence beyond the results' own).
export const kpAgree = (kp, items, q = "") => {
  if (!kp || !kp.name || !kp.title) return false;
  const top = (items || []).filter((r) => r && r.url).slice(0, 5);
  if (!top.length) return false;
  const name = kpWords0(String(kp.name).replace(/\s*\([^)]*\)\s*$/, "")).join(" ");
  let sh = ""; try { sh = kp.site ? new URL(kp.site).hostname.replace(/^www\./, "") : ""; } catch {}
  const hosts = [...(kp.hosts || []), ...(sh ? [sh] : [])];
  const skip = new Set([...meanWords(kp.name), ...meanWords(q)]);
  const own = new Set([...meanWords(kp.desc)].filter((w) => !skip.has(w)));
  const path = (h) => { try { const p = new URL(h).pathname; try { return decodeURIComponent(p); } catch { return p; } } catch { return ""; } };
  let about = 0, named = 0, kind = 0;
  for (const r of top) {
    if (kpMatch(kp.title, [r.url], hosts, kp.desc).ok) { about++; continue; }
    const w = ` ${kpWords0(`${r.text || ""} ${path(r.url)}`).join(" ")} `;
    if (!name || !w.includes(` ${name} `)) continue;
    about++; named++;
    if (!own.size || [...meanWords(`${r.text || ""} ${path(r.url).replace(/[-_/]+/g, " ")}`)].some((x) => own.has(x))) kind++;
  }
  return about * 2 > top.length && (named === 0 || kind > 0);
};
// v194: the card's thing comes from the RESULTS, not from trimming the search (v193 kpShorter cut "<name> <what>"
// searches by word count, so "how did <name> die" never got a card). Most of the top results' titles name it:
// (1) an encyclopedia article among the top 10 (English Wikipedia / Wikiwand) whose title most of the top 6 results
// carry in their title or address -> {wiki: its title}; (2) else the longest run of 2-4 words most of the top 6 titles carry -> {name}.
// The page still shows a card only when kpMatch passes. items: [{url, title}] in the engines' order.
const KP_SITE = /\s[-|·–—:]\s/;
const kpWords0 = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const kpEnc = (h) => {
  let u; try { u = new URL(h); } catch { return ""; }
  let p; try { p = decodeURIComponent(u.pathname); } catch { p = u.pathname; }
  const host = u.hostname.replace(/^www\./, ""), m = /^en\.(?:m\.)?wikipedia\.org$/.test(host) ? /^\/wiki\/([^/:]+)$/.exec(p) : host === "wikiwand.com" ? /^\/en\/(?:articles\/)?([^/:]+)$/.exec(p) : null;
  return m ? m[1].replace(/_/g, " ").trim() : "";
};
export const kpFromResults = (items) => {
  const top = (items || []).filter((r) => r && r.url).slice(0, 10);
  // each title without its site name (the last " - " / " | " part), as words
  // ...plus its address's path words (history.com/.../frank-sinatra-dies names it even when the title is cut short)
  const path = (h) => { try { const p = new URL(h).pathname; try { return decodeURIComponent(p); } catch { return p; } } catch { return ""; } };
  const ts = top.slice(0, 6).map((r) => { const ps = String(r.title || "").split(KP_SITE); return kpWords0(ps.length > 1 ? ps.slice(0, -1).join(" ") : ps[0]); });
  const tu = top.slice(0, 6).map((r, i) => [...ts[i], "\u0000", ...kpWords0(path(r.url))]);
  if (ts.length < 2) return null;
  const pad = tu.map((w) => ` ${w.join(" ")} `), most = (k) => k * 2 > ts.length;
  const share = (name) => { const w = kpWords0(name).join(" "); return w ? pad.filter((t) => t.includes(` ${w} `)).length : 0; };
  for (const r of top) { const t = kpEnc(r.url); if (t && most(share(t.replace(/\s*\([^)]*\)\s*$/, "")))) return { wiki: t }; }
  const seen = new Map();
  for (const w of ts) for (let n = 2; n <= 4; n++) for (let i = 0; i + n <= w.length; i++) { const g = w.slice(i, i + n); if (MEAN_STOP.has(g[0]) || MEAN_STOP.has(g[n - 1]) || g.every((x) => /^\d+$/.test(x))) continue; const k = g.join(" "); if (!seen.has(k)) seen.set(k, share(k)); }
  let best = "";
  for (const [g, k] of seen) if (most(k) && (g.split(" ").length > best.split(" ").length || (g.split(" ").length === best.split(" ").length && k > (seen.get(best) || 0)))) best = g;
  return best ? { name: best } : null;
};
// Phone line: up to 3 facts, short ("Born Dec 13, 1989 · Height 330 m (1,083 ft)"); the page drops what doesn't fit
export const kpLine = (facts) => (facts || []).slice(0, 4).map((f) => `${f.k} ${f.v}`);

// ----- Glance card (v104, the mockup the user approved): name, a muted what-it-is line, a few decision facts, one
// action + the source. GLANCE_ROWS is that layout's fact slots (4-5 rows in all), not a cutoff on worth.
export const GLANCE_ROWS = 4; // v140: a song's artist, album, year and length
// v220 (NEXT task 21, Alex 2026-12-07: "i dont want random snippet info every time i want the same info for every
// search"; SNIPPETS.md SUPERSEDED/REPLACED): every card of a kind shows the SAME fields in the SAME order, whatever the
// search's wording and whichever source filled it (Wikidata/Wikipedia, the pages' JSON-LD, GitHub/npm/PyPI, or the
// PC's model for a search no structured source covers). A field with no value is simply not a row (never a gap).
// Keys: the kinds server/03 KP_TYPES (Wikidata), qvFrom (JSON-LD) and the model (GLANCE_SYS) name; the labels are the
// row labels. A fact whose key isn't one of its kind's fields (or an alias of one) never shows.
export const CARD_KINDS = {
  // v231 (task 41, SNIPPETS Round 2 rule 10 + task 41(c)): one label per meaning everywhere (Length for every duration,
  // Made by for every maker, Price for the current price); Founders, Built, List/Launch price, Running time,
  // Developer/Manufacturer, Discontinued/Predecessor/Successor, Occupation, Genre/Label extras gone; app + language
  // folded into software. Product: its 4 fields, then at most 4 specs (PRODUCT_SPECS) in this order.
  person: ["Born", "Died", "Known for"],
  place: ["Country", "Population", "Area"],
  company: ["Founded", "CEO", "Headquarters"],
  structure: ["Location", "Height", "Opened", "Architect"],
  film: ["Ratings", "Released", "Director", "Length"],
  show: ["First aired", "Network", "Seasons"],
  song: ["Artist", "Album", "Released", "Length"],
  album: ["Artist", "Released", "Label"],
  book: ["Author", "Published", "Series"],
  game: ["Made by", "Released", "Platforms"],
  band: ["Origin", "Formed", "Genre"],
  software: ["Made by", "Latest version", "Runs on", "Price"],
  medication: ["Used for", "Side effects"],
  product: ["Price", "Rating", "Released", "Made by", "Processor", "Display", "Memory", "Storage", "Battery", "Graphics", "Camera", "Engine", "Power", "Weight", "OS"],
  recipe: ["Total time", "Serves", "Calories", "Rating"],
  business: ["Address", "Hours", "Rating", "Phone"],
};
export const PRODUCT_SPECS = 4;
// Kinds sources or the model name that are one of the kinds above (v231: app + language are software)
export const KIND_ALIAS = { app: "software", language: "software", "programming language": "software", organization: "company", organisation: "company", landmark: "structure", building: "structure", medicine: "medication", shop: "business", restaurant: "business" };
export const cardKind = (k) => { const t = String(k || "").toLowerCase().trim(); return CARD_KINDS[t] ? t : KIND_ALIAS[t] || ""; };
// Other names sources use for the same field (lowercase -> label); per kind where a word means different fields
const CARD_ALIAS = {
  "": { cpu: "Processor", chip: "Processor", chipset: "Processor", soc: "Processor", screen: "Display", "screen size": "Display", "display size": "Display", ram: "Memory", capacity: "Storage", "battery life": "Battery", "output power": "Power", "power output": "Power", "release date": "Released", "released": "Released", "price": "Price", "list price": "Price", "launch price": "Price", "msrp": "Price", "time": "Total time", "total": "Total time", "servings": "Serves", "yield": "Serves", "opening hours": "Hours", "open": "Hours", "phone number": "Phone", "version": "Latest version", "latest": "Latest version", "platform": "Runs on", "platforms": "Runs on", "operating system": "Runs on", "os": "OS", "running time": "Length", "runtime": "Length", "length": "Length", "duration": "Length", "directed by": "Director", "headquarters": "Headquarters", "hq": "Headquarters", "author": "Author", "writer": "Author", "developer": "Made by", "manufacturer": "Made by", "maker": "Made by", "made by": "Made by", "designed by": "Made by", "publisher": "Made by", "brand": "Made by", "artist": "Artist", "singer": "Artist", "performer": "Artist", "network": "Network", "channel": "Network", "seasons": "Seasons" },
  book: { released: "Published", "publication date": "Published", year: "Published", publisher: "" },
  film: { "release date": "Released", year: "Released" },
  show: { released: "First aired", premiered: "First aired", "first episode": "First aired", "original network": "Network" },
  song: { year: "Released" },
  album: { year: "Released" },
  game: { year: "Released", platform: "Platforms", platforms: "Platforms" },
  band: { "formed in": "Formed", "years active": "Formed", from: "Origin" },
  person: { "date of birth": "Born", birth: "Born", "date of death": "Died", death: "Died", "notable work": "Known for", "notable works": "Known for", "known for": "Known for", occupation: "Known for", profession: "Known for" },
  place: { pop: "Population", "population": "Population" },
  company: { ceo: "CEO", "founded in": "Founded", "chief executive": "CEO" },
  structure: { built: "Opened", completed: "Opened", "opened in": "Opened" },
  product: { platform: "OS", platforms: "OS", "operating system": "OS" },
  recipe: { "cook time": "Total time", "prep time": "Total time", "ready in": "Total time" },
  business: { location: "Address", "hours today": "Hours" },
};
const kindKey = (t) => String(t || "").toLowerCase().replace(/[:_]+/g, " ").replace(/\s+/g, " ").trim();
// facts [{k, v}] -> the kind's fields only, in the kind's order, labelled the kind's way; an unknown kind keeps the
// source's own order (Wikidata's generic list for things of no known kind: fixed per thing, see server/03 KP_ANY)
// v282 (task 42; SNIPPETS 4.5 D1, Alex: "the same exact card no priority in order. simply highlighted clenly"): the
// card row the search asks for, from the search words: the row's own label, one of its other names (CARD_ALIAS), or a
// question that asks for it ("how tall" = Height). The card keeps its rows and their order; only that row is marked.
const ASK_FIELD = [[/ how (?:tall|high) /, ["Height"]], [/ how old | age /, ["Born"]], [/ how much | cost /, ["Price"]], [/ how long /, ["Length", "Total time"]], [/ who (?:wrote|is the author) /, ["Author", "Written by"]], [/ who (?:stars|starred|plays|played|acts|acted|is in|was in) /, ["Starring"]], [/ who (?:founded|started) /, ["Founded by"]], [/ who (?:owns|owned) /, ["Owned by"]], [/ who produced /, ["Producer"]], [/ who built /, ["Built by"]], [/ (?:who are|who is) .*members? | members /, ["Members"]], [/ married | wife | husband /, ["Spouse"]], [/ where was .* born /, ["Born in"]], [/ what language /, ["Language", "Written in"]], [/ who created /, ["Created by"]], [/ who directed /, ["Director"]], [/ when (?:was|did) .*(?:built|open|opened|completed) /, ["Opened"]], [/ where /, ["Location", "Address", "Headquarters"]], [/ who (?:made|makes) /, ["Made by"]], [/ when (?:was|is) .* born | birthday /, ["Born"]], [/ (?:open|opening|closing) (?:time|times|hours) | open now | hours /, ["Hours"]], [/ how many people /, ["Population"]]];
export const askedField = (q, label) => {
  const s = ` ${String(q || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `, l = String(label || "").trim(), ll = l.toLowerCase();
  if (!ll || s.length < 3) return false;
  if (s.includes(` ${ll} `)) return true;
  for (const [w, to] of Object.entries(CARD_ALIAS[""] || {})) if (to.toLowerCase() === ll && w.length >= 3 && s.includes(` ${w} `)) return true;
  return ASK_FIELD.some(([re, ls]) => ls.some((x) => x.toLowerCase() === ll) && re.test(s));
};
export const kindFacts = (kind0, facts) => {
  const fs = (facts || []).filter((f) => f && f.k && f.v);
  const kind = cardKind(kind0) || kind0, want = CARD_KINDS[kind];
  if (!want) return fs;
  const al = { ...CARD_ALIAS[""], ...(CARD_ALIAS[kind] || {}) }, by = new Map();
  for (const f of fs) {
    const k = kindKey(f.k), lab = want.find((w) => w.toLowerCase() === k) || (al[k] && want.includes(al[k]) ? al[k] : "");
    if (lab && !by.has(lab)) by.set(lab, f.u && f.u.length ? { k: lab, v: f.v, u: f.u } : { k: lab, v: f.v });
  }
  const out = want.filter((w) => by.has(w)).map((w) => by.get(w));
  if (kind !== "product") return out;
  const base = want.slice(0, 4);
  return [...out.filter((f) => base.includes(f.k)), ...out.filter((f) => !base.includes(f.k)).slice(0, PRODUCT_SPECS)];
};
// The card's rows: the facts in the order given (the kind's order, kindFacts), the first GLANCE_ROWS. v220: never
// reordered by the search's words (v194 already kept Wikipedia cards in order; product/repo cards still moved a fact
// the search named to the top, so the same product showed its rows in a different order per wording)
// v231: up to 2 x GLANCE_ROWS kept here; glanceClean drops what the name line says, THEN keeps the first GLANCE_ROWS
export const glanceFacts = (facts, q, name) => (facts || []).filter((f) => f && f.k && f.v).slice(0, GLANCE_ROWS * 2);
const capFirst = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : "");
// Wikidata's description as the card's what-it-is line, short and plain (v210, NEXT task 13a: "Original song written
// and composed by George Harrison" read like a raw description): no leading "original"/"official", any "written and
// composed by" / "performed by" / "directed by"... becomes "by", and a long one keeps its first clause
export const shortWhat = (d) => {
  let t = String(d || "").trim().replace(/\s+/g, " ");
  t = t.replace(/^(?:an?\s+)?(?:original|official)\s+/i, "");
  t = t.replace(/\b(?:(?:written|composed|performed|recorded|sung|produced|directed|created|developed|designed|founded|published|manufactured|released|made)(?:,? and (?:written|composed|performed|recorded|sung|produced|directed|created|developed|designed|published|released))?) by\b/gi, "by");
  if (t.length > 48) { const m = /^(.{12,}?)(?:[,;]\s| \(| - | – )/.exec(t); if (m) t = m[1]; }
  return t;
};
// v238 (Round 2 rules 2 + 4, task 41): keeps up to 2 x GLANCE_ROWS rows; the card draws them in 2 columns on PC when
// every value is short (glanceTwo), so the same GLANCE_ROWS lines hold twice the facts; otherwise (phone, long values)
// only the first GLANCE_ROWS show. Same kind = same height either way.
// v231 (Round 2 rule 2: "no Made by Yamaha on a Yamaha card"): a fact whose value the name line already says (the
// name or the what-it-is line, whole words) is not a row; every card passes through here before it is drawn
const glWords = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const GLANCE_SHORT = 22; // a value this long or shorter fits half the PC card next to its label
export const glanceTwo = (facts) => Array.isArray(facts) && facts.length > GLANCE_ROWS && facts.every((f) => String(f.v).length <= GLANCE_SHORT && String(f.k).length <= 16);
export const glanceClean = (g) => {
  if (!g || !Array.isArray(g.facts)) return g;
  const line = ` ${glWords(`${g.name || ""} ${g.what || ""}`)} `;
  const facts = g.facts.filter((f) => { const v = glWords(f && f.v); return !(v.length >= 3 && /\p{L}/u.test(v) && line.includes(` ${v} `)); }).slice(0, GLANCE_ROWS * 2);
  return facts.length === g.facts.length && facts.every((f, i) => f === g.facts[i]) ? g : { ...g, facts };
};
// Round 2 rule 5 (task 41, "the two thing comparison looks trash"): "X vs Y" -> two names, each one a card name
// (CT.kpQuery: no question/task words), or null. The compare card is drawn from the two things' own cards (kpFor),
// never from a model-written table.
export const vsQuery = (q) => {
  const m = /^(.+?)\s+(?:vs\.?|versus|v\.?)\s+(.+)$/i.exec(String(q || "").trim().replace(/\s+/g, " "));
  if (!m) return null;
  const a = kpQuery(m[1]), b = kpQuery(m[2]);
  return a && b && a.toLowerCase() !== b.toLowerCase() ? [a, b] : null;
};
// The fields with a fixed better direction, set once here for every kind (rule 5: lower price, higher rating, longer
// battery, more memory/storage); every other field (weight, released, height...) gets no mark
export const CMP_BETTER = { Price: -1, Rating: 1, Battery: 1, Memory: 1, Storage: 1 };
// A value's number and its unit ("$1,099" -> 1099 "$"; "4.6 ★ (120)" -> 4.6 "★"; "1 TB" -> 1000 "gb"), or null
const cmpNum = (v) => {
  const t = String(v || "").replace(/(\d),(?=\d{3}\b)/g, "$1"), m = /^([^\d]*?)(\d+(?:\.\d+)?)\s*([^\s\d(–-]*)/.exec(t);
  if (!m) return null;
  let n = Number(m[2]), u = `${m[1].trim()}${m[3]}`.toLowerCase();
  if (u === "tb") { n *= 1000; u = "gb"; }
  return Number.isFinite(n) ? { n, u } : null;
};
// Two things' cards (kp objects) -> the compare card's data: both of the same card kind (else null: the AI answer
// has the spot), rows = the kind's fields both cards hold, in the kind's order, each [label, A's value, B's value,
// better] (better: -1 = A, 1 = B, 0 = no mark: no fixed direction, a tie, or values not in the same unit). 2+ rows.
export const kpCompare = (a, b) => {
  if (!a || !b || !a.name || !b.name || (a.qid && a.qid === b.qid)) return null;
  const kind = cardKind(a.type);
  if (!kind || kind !== cardKind(b.type)) return null;
  return cmpRows(kind, a.name, b.name, kindFacts(kind, a.facts), kindFacts(kind, b.facts));
};
const cmpRows = (kind, na, nb, fa0, fb0) => {
  const fa = new Map(fa0.map((f) => [f.k, f.v])), fb = new Map(fb0.map((f) => [f.k, f.v]));
  const rows = CARD_KINDS[kind].filter((k) => fa.has(k) && fb.has(k)).map((k) => {
    const va = fa.get(k), vb = fb.get(k), d = CMP_BETTER[k], x = cmpNum(va), y = cmpNum(vb);
    const better = d && x && y && x.u === y.u && x.n !== y.n ? (x.n - y.n) * d > 0 ? -1 : 1 : 0;
    return [k, va, vb, better];
  }).slice(0, GLANCE_ROWS * 2);
  return rows.length >= 2 ? { kind, cols: [na, nb], rows } : null;
};
// v286 (rule 5, products with no Wikidata item): two product glances (prodGlance, each from its own search's pages)
// -> the same compare card; different products only (same name = null); rows = the product fields both hold
export const prodCompare = (a, b) => {
  if (!a || !b || !a.name || !b.name || a.name.toLowerCase() === b.name.toLowerCase()) return null;
  return cmpRows("product", a.name, b.name, a.facts || [], b.facts || []);
};
// v288 (task 24 step 2, GATE v223 data: after a song's name, autocomplete adds "lyrics" for 22/24 songs; no other kind
// has a next-step word at >= 60% of >= 20 names: recipe's "recipe" is the kind word, show "cast" 12/21, software
// "download" 12/22): the song card's one action is Lyrics. Target, from the results already on the page (no request,
// no wait): the song's own lyrics page only (a lyrics page whose title/URL holds every word of the song's name and of
// its artist when the card knows it; fresh-eyes review: a half match can be another song's or a cover's lyrics);
// none = the card keeps its usual action (no Lyrics).
const LYRIC_HOST = /(?:^|\.)(?:genius\.com|azlyrics\.com|musixmatch\.com|lyrics\.com|songlyrics\.com|lyricsfreak\.com|metrolyrics\.com|lyricstranslate\.com|letras\.com|letras\.mus\.br|lyrics\.az|lyricsondemand\.com|lyricsmode\.com|lyrics\.lyricfind\.com|elyrics\.net|songtexte\.com|paroles\.net)$/;
const lyWords = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/['’]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
export const songAct = (name, res, artist) => {
  const nw = [...new Set(lyWords(String(name || "").replace(/\s*\([^)]*\)\s*$/, "")))], aw = lyWords(artist);
  if (!nw.length) return null;
  for (const r of res || []) {
    let u; try { u = new URL(r.url); } catch { continue; }
    if (!/^https?:$/.test(u.protocol)) continue;
    const host = u.hostname.toLowerCase().replace(/^www\./, ""); let path = u.pathname.toLowerCase(); try { path = decodeURIComponent(path); } catch {}
    if (!LYRIC_HOST.test(host) && !/\blyrics?\b/.test(`${String(r.title || "").toLowerCase()} ${path.replace(/[-_/.]+/g, " ")}`)) continue;
    // a site's front page, search or artist index is not the song's lyrics page
    if (path.length < 2 || /\/(?:search|artists?)(?:\/|$)/.test(path)) continue;
    const have = new Set(lyWords(`${r.title || ""} ${path}`));
    if (nw.every((w) => have.has(w)) && aw.every((w) => have.has(w))) return { t: "Lyrics", u: u.href, fix: 1 };
  }
  return null;
};
// Round 5 (task 85, SNIPPETS rule 5: "where to listen / watch = the services' icons from the results, one tap each"):
// a song card's Listen icons and a film card's Watch icons are results that are on a known service AND name the thing
// (every word of its name, and of the song's artist when the card knows it); one icon per service, at most 4, in the
// results' order. A service with no such result is simply not shown (every optional piece drops alone).
const SVC = {
  song: [[/(?:^|\.)spotify\.com$/, "Spotify"], [/^music\.apple\.com$/, "Apple Music"], [/^music\.youtube\.com$/, "YouTube Music"], [/(?:^|\.)(?:youtube\.com|youtu\.be)$/, "YouTube"], [/(?:^|\.)soundcloud\.com$/, "SoundCloud"], [/(?:^|\.)deezer\.com$/, "Deezer"], [/(?:^|\.)tidal\.com$/, "Tidal"], [/(?:^|\.)bandcamp\.com$/, "Bandcamp"], [/^music\.amazon\./, "Amazon Music"]],
  film: [[/(?:^|\.)netflix\.com$/, "Netflix"], [/(?:^|\.)(?:primevideo\.com)$/, "Prime Video"], [/(?:^|\.)disneyplus\.com$/, "Disney+"], [/(?:^|\.)(?:max\.com|hbomax\.com)$/, "Max"], [/(?:^|\.)hulu\.com$/, "Hulu"], [/^tv\.apple\.com$/, "Apple TV"], [/(?:^|\.)peacocktv\.com$/, "Peacock"], [/(?:^|\.)paramountplus\.com$/, "Paramount+"]],
};
export const svcLinks = (kind, name, res, artist) => {
  const list = SVC[kind];
  if (!list) return [];
  const nw = [...new Set(lyWords(String(name || "").replace(/\s*\([^)]*\)\s*$/, "")))], aw = lyWords(artist);
  if (!nw.length) return [];
  const out = [];
  for (const r of res || []) {
    let u; try { u = new URL(r.url); } catch { continue; }
    if (!/^https?:$/.test(u.protocol)) continue;
    const host = u.hostname.toLowerCase().replace(/^www\./, ""), sv = list.find(([re]) => re.test(host));
    if (!sv || out.some((o) => o.t === sv[1])) continue;
    let path = u.pathname.toLowerCase(); try { path = decodeURIComponent(path); } catch {}
    if (path.length < 2) continue;
    const have = new Set(lyWords(`${r.title || ""} ${path}`));
    if (nw.every((w) => have.has(w)) && aw.every((w) => have.has(w))) out.push({ t: sv[1], u: u.href, h: host, f: r.fav || "" });
    if (out.length >= 4) break;
  }
  return out;
};
// Knowledge (Wikidata/Wikipedia) -> glance: the official site is the action when there is one, the article otherwise
// (a song: Lyrics, songAct above)
// task 86 (f) (⚑ 1796924592223 'desmos': the card's only row was "Runs on Android"): Wikidata's platform list is
// often partial, and ONE mobile OS alone reads as "phone-only" for things that run on the web or desktop too (Desmos).
// A lone Android / iOS / iPadOS value is dropped; two or more values, or a non-mobile one, stay.
const MOBILE_ONLY = /^(?:android(?: operating system)?|ios|ipados)$/i;
export const kpTrust = (facts) => (facts || []).filter((f) => !(f && /^(?:runs on|platforms?)$/i.test(f.k) && MOBILE_ONLY.test(String(f.v || "").trim())));
export const kpGlance = (kp, q, res) => {
  const wiki = `https://en.wikipedia.org/wiki/${encodeURIComponent(String(kp.title).replace(/ /g, "_"))}`;
  // v194 (the user: the same sourced card as for the plain name, whatever the wording; facts are NOT reordered to
  // lead with the asked one): ranked against the thing's own name, i.e. the source's order
  return { kind: cardKind(kp.type), name: kp.name, what: capFirst(shortWhat(kp.desc)), facts: glanceFacts(kpTrust(kindFacts(kp.type, kp.facts)), kp.name, kp.name), act: (cardKind(kp.type) === "song" && songAct(kp.name, res, ((kp.facts || []).find((f) => f.k === "Artist") || {}).v)) || (kp.site ? { t: "Official site", u: kp.site } : { t: "Read more", u: wiki }), src: { t: "Wikipedia", u: wiki }, link: wiki, ...(Array.isArray(kp.more) && kp.more.length ? { more: kp.more.filter((f) => f && f.k && f.v).slice(0, 6) } : {}), x: String(kp.extract || "").slice(0, 1500), pic: kp.p18 && kp.photo ? kp.photo : "" };
};
const glMoney = (n, cur) => { try { return new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: n >= 100 ? 0 : 2 }).format(n); } catch { return `${n} ${cur}`; } };
// Product (pages' JSON-LD) -> glance: the maker's list price only, never stores' prices
export const prodGlance = (p, q) => {
  const facts = [];
  // v231 (Round 2 rules 6 + 10): Price from the maker's page or the shops' offers in the results; shops that disagree
  // = the range, never one at random
  if (p.price && p.price.lo) facts.push({ k: "Price", v: p.price.hi > p.price.lo ? `${glMoney(p.price.lo, p.price.cur)}–${glMoney(p.price.hi, p.price.cur)}` : glMoney(p.price.lo, p.price.cur) });
  if (p.rating && p.rating.v) facts.push({ k: "Rating", v: `${Number(p.rating.v).toFixed(1)} ★${p.rating.n ? ` (${Number(p.rating.n).toLocaleString("en-US")})` : ""}` });
  if (p.rel) facts.push({ k: "Released", v: p.rel });
  if (p.brand) facts.push({ k: "Made by", v: p.brand });
  for (const [k, v] of p.specs || []) facts.push({ k, v });
  // task 41 (Round 2 rule 13): each fact keeps the result pages it came from (server productMerge u), for the tap
  const su = p.u && typeof p.u === "object" ? p.u : {};
  for (const f of facts) { const us = su[f.k]; if (Array.isArray(us) && us.length) f.u = us.filter((x) => typeof x === "string" && /^https?:\/\//.test(x)).slice(0, 6); }
  let host = ""; try { host = new URL(p.url).hostname.replace(/^www\./, ""); } catch {}
  const ok = /^https?:\/\//.test(p.url || "");
  return { name: p.name, what: [p.brand, "product"].filter(Boolean).join(" "), facts: glanceFacts(kindFacts("product", facts), q, `${p.brand || ""} ${p.name}`), pic: p.pic || "", act: ok ? { t: "View product", u: p.url } : null, src: ok ? { t: host, u: p.url } : null, link: ok ? p.url : "" };
};
// Repo/package/paper card from the server (srcCard) -> glance with its facts ranked the same way
export const srcGlance = (g, q) => ({ ...g, facts: glanceFacts(g.facts, q, g.name), link: g.src && g.src.u || "" });
// v220: a top result page whose JSON-LD says what kind of thing it is (a recipe, film, book, app, shop...: server/04
// qvFrom, read from the pages the product card already fetches) -> that kind's card, structured, with the results
const LD_KIND = { recipe: "recipe", movie: "film", book: "book", app: "software", place: "business" };
const LD_WHAT = { recipe: "Recipe", film: "Film", book: "Book", software: "App", business: "Place" };
export const ldGlance = (d, q) => {
  const kind = d && LD_KIND[d.kind];
  if (!kind || !d.title) return null;
  const from = [d.ru, d.url].find((x) => /^https?:\/\//.test(x || "")), facts = glanceFacts(kindFacts(kind, (d.facts || []).map(([k, v]) => (from ? { k, v, u: [from] } : { k, v }))), q, d.title);
  if (facts.length < 2) return null;
  let host = ""; try { host = new URL(d.url).hostname.replace(/^www\./, ""); } catch {}
  const ok = /^https?:\/\//.test(d.url || "");
  return { name: d.title, what: LD_WHAT[kind], kind, facts, act: ok ? { t: "Open", u: d.url } : null, src: ok ? { t: host, u: d.url } : null, link: ok ? d.url : "" };
};

// ----- Meaning switcher (spec 9, v105): the search's words name several things (Wikidata items with exactly that
// name and an English Wikipedia article, server/03 kpFor `alts`) -> one row of chips, each a search for one meaning.
// The meaning the results are about is marked as the one you're on: when the page's results cover it and no other.
// Mixed results: nothing marked. Never filters, reorders or learns: a chip is your tap to a new search, and after a
// switch the row stays (sessionStorage, page/10); v232: no "All" pill, the first pill is the plain search (meaningRow).
// No counts or cutoffs: every meaning Wikidata names goes in, in Wikidata's order (its relevance).
const MEAN_STOP = new Set("a an and are as at be by for from in into is it its of on or the to with about after also american british known like main more most other over part such than that their them then there these they this used uses using very were what when where which while within without world".split(" "));
const meanFold = (w) => w.replace(/(?<=\p{L}{3}[^s])s$/u, ""); // plurals: snakes = snake
const meanWords = (t) => new Set(String(t || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !MEAN_STOP.has(w) && !/^\d+$/.test(w)).map(meanFold));
// Wikipedia's primary topic for the name: its article is titled with the name alone, no "(qualifier)" (editors give
// that title to the meaning most readers want, from page views and links)
const prim = (a) => !!a.wiki && !/\(/.test(a.wiki) && [...meanWords(a.wiki)].join(" ") === [...meanWords(a.label)].join(" ");
// v194 chips (the user: no single-word guessing): Wikipedia's own "(qualifier)" when the article has one, else
// Wikidata's short description shortened to fit: whole words up to CHIP_MAX characters (36 at the chip's 14 px is
// ~250 px, so on a 390 px phone the next chip still shows and the row reads as scrollable), dates in brackets dropped
const CHIP_MAX = 36;
export const chipText = (a) => {
  const par = /\(([^()]{2,80})\)\s*$/.exec(String(a.wiki || ""));
  let t = par ? par[1].trim() : String(a.desc || "").replace(/\s*\([^)]*\)/g, "").split(/\s*[;,]\s*/)[0].trim();
  if (t.length > CHIP_MAX) {
    const ws = t.split(/\s+/), out = [];
    for (const w of ws) { if ([...out, w].join(" ").length > CHIP_MAX - 1) break; out.push(w); }
    while (out.length > 1 && MEAN_STOP.has(out[out.length - 1].toLowerCase())) out.pop();
    t = `${out.length ? out.join(" ") : t.slice(0, CHIP_MAX - 1)}…`;
  }
  return t;
};
// ms (v194): each meaning's share of this search's top results by meaning vectors (server/08 meanScores: every top
// result goes to the meaning its /embed vector is closest to; Wikipedia's primary topic adds one prior count), {id:
// share}. With it the chips are ordered by share and the one holding most of the results is marked; without it
// (ct-vision's /embed down) the old word-coverage rule (cov) decides.
export const meaningSwitch = (q, alts, texts, ms) => {
  const s = String(q || "").trim();
  if (!s || !Array.isArray(alts) || alts.length < 2) return null;
  const qw = meanWords(s);
  // Word coverage (fallback): each meaning's own words, its description's (+ label words the search lacks), minus
  // the search's and minus any word another meaning shares (those tell nothing apart)
  const sets = alts.map((a) => { const w = meanWords(a.desc); for (const x of meanWords(a.label)) w.add(x); for (const x of qw) w.delete(x); return w; });
  const count = new Map();
  for (const w of sets) for (const x of w) count.set(x, (count.get(x) || 0) + 1);
  const own = sets.map((w) => [...w].filter((x) => count.get(x) === 1));
  const docs = (texts || []).map((t) => meanWords(t));
  const cov = own.map((ws) => docs.filter((d) => ws.some((x) => d.has(x))).length);
  const scored = !!ms && alts.every((a) => typeof ms[a.id] === "number");
  const sc = alts.map((a) => (scored ? ms[a.id] : undefined));
  let cur;
  if (scored) { const top = sc.indexOf(Math.max(...sc)); cur = sc[top] > 0.5 ? top : -1; }
  else { const top = cov.indexOf(Math.max(...cov)); cur = cov[top] > 0 && cov.every((c, i) => i === top || c === 0) ? top : -1; }
  const chips = [];
  alts.forEach((a, i) => {
    const t = chipText(a);
    if (!t) return;
    const nq = i === cur ? s : `${s} ${t}`;
    if (chips.some((c) => c.text.toLowerCase() === t.toLowerCase() || c.q.toLowerCase() === nq.toLowerCase())) return;
    chips.push({ text: t, q: nq, cur: i === cur, title: `${a.label}: ${a.desc}`, id: a.id || "", cov: cov[i], prim: prim(a), ...(scored ? { sc: sc[i] } : {}) });
  });
  if (scored) chips.sort((x, y) => y.sc - x.sc);
  return chips.length >= 2 ? chips : null;
};
// The glance card's meaning (v135): the user's own pick for this search first, else (v194) the meaning holding the
// biggest share of the results by meaning vectors (sc), else (no vectors) the old rule: Wikipedia's primary topic when
// any result covers it, then word coverage, ties in Wikidata's order; only among meanings whose card is in hand.
export const meaningPick = (chips, have, mine) => {
  const ok = (chips || []).filter((c) => c.id && have(c.id));
  if (ok.some((c) => typeof c.sc === "number")) {
    const best = ok.find((c) => c.id === mine) || [...ok].sort((a, b) => (b.sc || 0) - (a.sc || 0))[0];
    return best && (best.id === mine || best.sc > 0) ? best : null;
  }
  const best = ok.find((c) => c.id === mine) || ok.find((c) => c.prim && c.cov > 0) || [...ok].sort((a, b) => b.cov - a.cov)[0];
  return best && (best.id === mine || best.cov > 0) ? best : null;
};
// M2b (in-tab context, nothing stored): is `q` a re-search of `prev` in other words? One's content words all inside
// the other's ("python sort list" -> "sort a list in python descending"), and not the same words (the same search
// again is a back/reload/repeat: its snippet stays, v155). Exact and data-free; works with ct-vision down.
export const sameMeaning = (q, prev) => {
  const a = meanWords(q), b = meanWords(prev);
  if (!a.size || !b.size) return false;
  if (a.size === b.size && [...a].every((x) => b.has(x))) return false;
  const [s, l] = a.size <= b.size ? [a, b] : [b, a];
  return [...s].every((x) => l.has(x));
};
export const meaningOrder = (chips, curId) => [...(chips || [])].filter((c) => c.id).sort((a, b) => (b.id === curId) - (a.id === curId) || (typeof a.sc === "number" && typeof b.sc === "number" ? b.sc - a.sc : !!b.prim - !!a.prim || b.cov - a.cov));
// v232 (SNIPPETS Round 2 rule 1): the one meanings row, the same on every tab. No "All" pill: the first meaning (most of
// the top results by share sc, else word coverage; ties = Wikipedia's primary topic, then Wikidata's order) is the plain
// search and is on by default; every other pill is the whole search with its qualifier ("mercury planet"). `q` = the
// search on screen: its pill is marked; a search that is none of the row's pills gets no row (null).
// task 44 ⚑ 1796760979162: what the search box shows after a pill tap: the typed words, "" when q isn't another pill's
export const meaningTyped = (chips, base, q) => {
  const row = meaningRow(chips, base, q), b = String(base || "").trim();
  return row && String(q || "").trim().toLowerCase() !== b.toLowerCase() ? b : "";
};
export const meaningRow = (chips, base, q) => {
  if (!Array.isArray(chips) || chips.length < 2) return null;
  const b = String(base || "").trim(), s = String(q || "").trim().toLowerCase();
  if (!b) return null;
  const share = chips.every((c) => typeof c.sc === "number") ? (c) => c.sc : (c) => c.cov || 0;
  const ord = chips.map((c, i) => [c, i]).sort(([x, i], [y, j]) => share(y) - share(x) || !!y.prim - !!x.prim || i - j).map(([c]) => c);
  const out = ord.map((c, i) => ({ text: c.text, q: i === 0 ? b : `${b} ${c.text}`, title: c.title || "", id: c.id || "", ...(typeof c.sc === "number" ? { sc: c.sc } : {}), prim: !!c.prim, cov: c.cov || 0 }));
  const on = out.findIndex((c) => c.q.toLowerCase() === s);
  return on < 0 ? null : out.map((c, i) => ({ ...c, cur: i === on }));
};

// ----- Images row (spec 12): searches that clearly want pictures, from their words -----
const VISUAL = /\b(?:pictures?|photos?|photographs?|images?|pics?|wallpapers?|logos?|aesthetic|tattoos?|outfits?|hairstyles?|haircuts?|drawings?|paintings?|memes?|gifs?|clipart|inspo|nail designs?|room ideas|decor ideas|cake ideas|what does .+ look like)\b/i;
// …but not tasks about image files ("image processing python", "resize photo", "logo generator")
const NOT_VISUAL = /\b(?:processing|python|javascript|java|css|html|api|upload|resize|crop|compress|convert|converter|format|size|editor|edit|search|generator|ai|dataset|recognition|classification|docker|file|files|link|url|tag|src|alt text|background remover|remove background|to pdf|to text|ocr)\b/i;
export const visualQ = (q) => { const s = String(q || "").trim(); return !!s && !s.startsWith("!") && s.length <= 100 && VISUAL.test(s) && !NOT_VISUAL.test(s); };

// ----- !deepl (spec 14): "!deepl text" or "!deepl de text" -> DeepL's translator with that text (target English
// unless a DeepL target code comes first). URL form from knowledge (#source/target/text), not live-checked.
const DEEPL_TO = new Set(["ar", "bg", "cs", "da", "de", "el", "en", "es", "et", "fi", "fr", "he", "hu", "id", "it", "ja", "ko", "lt", "lv", "nb", "nl", "pl", "pt", "ro", "ru", "sk", "sl", "sv", "th", "tr", "uk", "vi", "zh"]);
export const deeplUrl = (q) => {
  const m = /^\s*!deepl(?:\s+([\s\S]*))?$/i.exec(String(q || ""));
  if (!m) return "";
  let text = (m[1] || "").trim(), to = "en";
  const w = /^([a-z]{2})\s+([\s\S]+)$/i.exec(text);
  if (w && DEEPL_TO.has(w[1].toLowerCase())) { to = w[1].toLowerCase(); text = w[2].trim(); }
  return text ? `https://www.deepl.com/translator#auto/${to}/${encodeURIComponent(text).replace(/%2F/g, "%5C%2F")}` : "https://www.deepl.com/translator";
};

// ----- The one local answer for a search, or null. CMU course numbers are left to the CMU card (network). -----
export const answer = (q, now = Date.now(), data = {}) => {
  const s = String(q || "").trim();
  if (!s || s.length > 200 || s.startsWith("!")) return null;
  if (/^\d{2}-\d{3}\b/.test(s)) return null;
  return pattern(s) || toolLink(s) || uuidAnswer(s) || convert(s) || currency(s, data.fx) || tzConvert(s, now) || clockAnswer(s, now) || percent(s) || dateMath(s, now) || calc(s);
};

// ===== Featured snippet (spec 2): fact and how-to wording only, from a result's own snippet =====
// Picked from the results already on the page, so it's drawn in the same pass as them (never late). A sentence is
// used only if it reads as a whole statement that applies to everyone: starts like a sentence, ends in a full stop
// (not cut off with "..."), no I/you/we wording, no per-model/version steps, and names the subject (or, for a how-to,
// comes from a page whose title names it). How much/many/long/tall/old/far and when need a number or date in it.
// No topic is ever filtered (user's rule): wording and sentence shape are the only tests.
const SNIP_Q = /^(?:what(?:'s| is| are| was| were| does| do)?|who(?:'s| is| was| are| were)?|when(?: is| was| did| does| do| will)?|where(?: is| was| are| did| does)?|which|why|how come|how (?:many|much|long|tall|old|far|big|deep|high|heavy|fast|often|to|does|do|did|is|are|was|were|can)|is|are|was|were|does|do|did|can|could)\b/i;
const SNIP_NEEDS_NUM = /^(?:how (?:many|much|long|tall|old|far|big|deep|high|heavy|fast|often)|when)\b/i;
const SNIP_STOP = new Set("why come a an the of to in on at for by from with and or is are was were be been do does did can could will would how what whats who whos when where which many much long tall old far big deep high heavy fast often there it its this that these those you your i me my we our they them he she his her".split(" "));
const NUM_WORDS = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|billion|dozen|half|infinite)\b/i;
// plurals: "games" = "game", "boxes" = "box" (only -ses/-xes/-zes/-ches/-shes lose "es")
const snipStem = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").replace(/(?<=\w{2}(?:[sxz]|ch|sh))es$|(?<=\w{3})s$/, "");
export const snipQuery = (q) => {
  const s = String(q || "").trim();
  if (!s || s.length > 120 || s.startsWith("!") || !SNIP_Q.test(s)) return null;
  const subj = [...new Set(s.split(/\s+/).map(snipStem).filter((w) => w.length >= 3 && !SNIP_STOP.has(w)))];
  if (!subj.length) return null;
  return { q: s, subj, howto: /^how to\b/i.test(s), num: SNIP_NEEDS_NUM.test(s), when: /^when\b/i.test(s) };
};
// v184 (the user: "better snippet format"): the words a reader scans for are bold, as on Google's snippets: the
// search's own words (same stem test as snipQuery, any wording, not only questions) and, when the search asks how
// much/many/long/... or when, the first number or date in the text (the answer). -> [[text, bold], ...]
export const snipMarks = (q, text) => {
  const t = String(text || ""), s = String(q || "").trim();
  if (!t || !s || s.startsWith("!")) return [[t, false]];
  const subj = new Set(s.split(/\s+/).map(snipStem).filter((w) => w.length >= 3 && !SNIP_STOP.has(w)));
  const spans = [];
  for (const m of t.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)) if (subj.has(snipStem(m[0]))) spans.push([m.index, m.index + m[0].length]);
  if (SNIP_NEEDS_NUM.test(s)) {
    const date = /\b(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2}(?:st|nd|rd|th)?,? \d{3,4}|\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{3,4}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{3,4}|\d{3,4}(?: (?:BC|BCE|AD|CE))?)\b/;
    const money = /^how much\b/i.test(s) && /(?:\$|€|£|¥)\s?\d[\d,.]*(?:\s?(?:million|billion|k)\b)?|\d[\d,.]*\s?(?:USD|EUR|GBP|dollars|euros|pounds)\b/.exec(t);
    const n = /^when\b/i.test(s) ? date.exec(t) : money || new RegExp(String.raw`(?:\b(?:about|around|over|under|nearly|almost|approximately) )?(?:\$|€|£)?(?:\d[\d,.]*\d|\d|${NUM_WORDS.source})(?:[ -](?:\d[\d,.]*|million|billion|thousand|hundred)\b)*(?:\s?(?:%|[a-zA-Z]+\b\.?))?`, "i").exec(t);
    if (n) spans.push([n.index, n.index + n[0].trimEnd().length]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const out = []; let at = 0;
  for (const [a, b] of spans) { if (a < at) { if (b > at && out.length && out[out.length - 1][1]) { out[out.length - 1][0] += t.slice(at, b); at = b; } continue; }
    if (a > at) out.push([t.slice(at, a), false]);
    if (out.length && out[out.length - 1][1] && a === at) out[out.length - 1][0] += t.slice(a, b); else out.push([t.slice(a, b), true]);
    at = b; }
  if (at < t.length) out.push([t.slice(at), false]);
  // two bold words with only a space between read as one phrase
  for (let i = out.length - 2; i > 0; i--) if (!out[i][1] && /^\s+$/.test(out[i][0]) && out[i - 1][1] && out[i + 1][1]) { out[i - 1][0] += out[i][0] + out[i + 1][0]; out.splice(i, 2); }
  return out.length ? out : [[t, false]];
};
// A snippet -> its whole sentences (leading date / "N days ago" / "..." taken off; a first piece that starts
// mid-sentence and the last piece cut off by "..." are dropped)
export const snipSentences = (text) => {
  let t = String(text || "").replace(/\s+/g, " ").replace(/\s*(?:\.\.\.|…)\s*/g, " … ").replace(/\s+([,.;:!?])/g, "$1").trim();
  let cut = false;
  const lead = /^(?:[A-Z][a-z]{2} \d{1,2}, \d{4}|\d+ (?:minutes?|hours?|days?|weeks?|months?|years?) ago)\s*(?:\.\.\.|…|—|-|·)\s*/.exec(t);
  if (lead) { t = t.slice(lead[0].length); cut = true; }
  if (/^(?:\.\.\.|…)/.test(t)) { t = t.replace(/^(?:\.\.\.|…)\s*/, ""); cut = true; }
  t = t.replace(/^(?:TIL|PSA|ELI5)\s*:?\s*(?:that\s+)?/i, "").replace(/"\s+([^"]*?)\s+"/g, '"$1"');
  // " ... " inside a snippet joins separate excerpts: each one after it may start mid-sentence
  const parts = [];
  t.split(/\s+(?:\.\.\.|…)\s+/).forEach((chunk, c) => chunk.split(/(?<=[.!?])\s+(?=["“(]?[A-Z0-9])/).forEach((p, i) => parts.push({ p, start: i === 0 && (c > 0 || cut) })));
  const out = [];
  parts.forEach(({ p, start }) => {
    p = p.trim();
    if (/(?:\.\.\.|…)$/.test(p) || !/[.!]["”')\]]?$/.test(p)) return; // cut off or a question
    if (/^\.+$/.test(p) || p.length < 25 || p.length > 320) return;
    if (!/^["“(]?[A-Z0-9]/.test(p)) return; // starts mid-sentence
    if (start && (/^[^(]*\)/.test(p) || /^\d/.test(p) && !/^\d[\d,.]* [a-z]/.test(p))) return; // "883–859 B.C.) moved…"
    if (!wholeSentence(p)) return;
    out.push(p);
  });
  return out;
};
// A statement, not a heading or a fragment (v150 ⚑: "4 Learning Disjunctions ." from a PDF's section title held the
// spot): 4+ words, 2+ of them lower-case (a heading is all capitalised), no space before the full stop (pulled out of a
// layout, not written as a sentence)
export const wholeSentence = (s) => {
  const t = String(s || "").trim();
  if (/\s[.!]["”')\]]?$/.test(t)) return false;
  const ws = t.match(/[\p{L}][\p{L}\p{N}'’-]*/gu) || [];
  return ws.length >= 4 && ws.filter((w) => /^\p{Ll}/u.test(w)).length >= 2;
};
const PERSONAL = /\b(?:i|i'm|i've|i'd|me|my|mine|we|we're|our|us|you|you're|your|yours)\b/i;
const PER_MODEL = /\b(?:depending on (?:your|the) (?:model|version)|(?:your|this) model|for (?:older|newer) models?|version \d|model number|firmware)\b/i;
const HAS_NUM = (s) => /\d/.test(s) || NUM_WORDS.test(s);
const HAS_DATE = (s) => /\b(?:\d{3,4}|\d{1,2}(?:st|nd|rd|th))\b|\b(?:january|february|march|april|may|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|tonight)\b/i.test(s);
const mentions = (s, subj) => { const ws = new Set(String(s).split(/[^\p{L}\p{N}]+/u).map(snipStem)); return subj.filter((w) => ws.has(w)).length; };
// results: [{title, href, h, snippet}] in page order (first 6 looked at). -> {kind: "snippet", text, href, title, h}
const snipBlocked = (sq, results) => {
  // A how-to whose steps differ per model (AirPods: case button, Max, AirPods 4…) gets no snippet: the page that
  // has the per-model steps is shown first as a normal result instead (spec 2)
  if (sq.howto && (results || []).slice(0, 6).some((r) => r && /\b(?:(?:each|every|your|all|different|older|newer|which) models?|by model|(?:\d(?:st|nd|rd|th)|first|second|third|fourth) gen(?:eration)?|model numbers?)\b/i.test(`${r.title || ""} ${r.snippet || ""}`))) return true;
  // …or whose result titles name 2+ variants of the subject ("AirPods Pro", "AirPods Max", "AirPods Pro 3")
  if (sq.howto) {
    const vars = new Set();
    for (const r of (results || []).slice(0, 8)) {
      const ws = String((r && r.title) || "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
      ws.forEach((w, i) => { if (sq.subj.includes(snipStem(w)) && /^(?:pro|max|mini|plus|ultra|se|lite|air|\d{1,2})$/i.test(ws[i + 1] || "")) vars.add(ws[i + 1].toLowerCase()); });
    }
    if (vars.size >= 2) return true;
  }
  return false;
};
// The sentences that follow the picked one in the same snippet (same rules), so every snippet fills the spot's
// three lines like the AI summary does (v150 ⚑: "snippets should always be same size"); the page shows as many as fit
export const snipMore = (snippet, text) => {
  const ss = snipSentences(snippet), last = String(text || "").trim();
  let at = ss.findIndex((x) => x === last || last.endsWith(x));
  if (at < 0) at = ss.findIndex((x) => x.slice(0, 40) === last.slice(0, 40));
  if (at < 0) return [];
  const out = [];
  for (let k = at + 1; k < ss.length && out.length < 3; k++) { const x = ss[k]; if (PERSONAL.test(x) || PER_MODEL.test(x) || /\?$/.test(x)) break; out.push(x); }
  return out;
};
// The answer AI's pick (server: each top result's best-answering sentence, scored 0..1): the highest-scoring sentence
// of the first 6 results that passes the same rules as below (no per-model how-to, no "you/your", no question, no
// video/social site); weak (< 0.5) -> no snippet. null when the AI didn't score these results.
export const featuredSnippetAI = (q, results) => {
  const sq = typeof q === "string" ? snipQuery(q) : q;
  if (!(results || []).some((r) => r && r.best)) return null;
  if (sq && snipBlocked(sq, results)) return null;
  // Not worded as a question ("adderall loss of appetite length"): only a sentence the AI is sure answers it
  const min = sq ? 0.5 : 0.8;
  let top = null;
  for (const r of (results || []).slice(0, 6)) {
    const b = r && r.best;
    if (!b || /(?:^|\.)(?:youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|x\.com|twitter\.com)$/.test(r.h || "")) continue;
    if (b.p < min || !wholeSentence(b.s) || PERSONAL.test(b.s) || PER_MODEL.test(b.s) || /\?$/.test(b.s)) continue;
    if (!top || b.p > top.b.p) top = { r, b };
  }
  return top ? { kind: "snippet", text: top.b.s, more: snipMore(top.r.snippet, top.b.s), href: top.r.href, title: top.r.title || "", h: top.r.h || "", p: top.b.p } : null;
};
export const featuredSnippet = (q, results) => {
  const sq = typeof q === "string" ? snipQuery(q) : q;
  if (!sq) return null;
  const need = Math.max(1, Math.ceil(sq.subj.length / 2));
  if (snipBlocked(sq, results)) return null;
  for (const r of (results || []).slice(0, 6)) {
    if (!r || !r.snippet || /(?:^|\.)(?:youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|x\.com|twitter\.com)$/.test(r.h || "")) continue;
    const ss = snipSentences(r.snippet);
    const titleHits = mentions(r.title || "", sq.subj);
    const ok = ss.map((s, i) => {
      if (PERSONAL.test(s) || PER_MODEL.test(s) || /\?$/.test(s)) return false;
      const near = mentions(s, sq.subj) + (i > 0 ? mentions(ss[i - 1], sq.subj) : 0);
      if (sq.howto) return near >= need || titleHits >= need;
      if (near < need) return false;
      // a fact must be about everything asked: each subject word somewhere in its snippet or page title ("what are jaguar cars" never gets a sentence about the cat that only says jaguar)
      if (mentions(`${r.snippet} ${r.title || ""}`, sq.subj) < sq.subj.length) return false;
      if (sq.when) return HAS_DATE(s);
      if (sq.num) return HAS_NUM(s);
      return true;
    });
    let at = ok.indexOf(true);
    if (at < 0) continue;
    // A how-to keeps its consecutive steps (up to 3); a fact keeps one sentence (two if the first is short)
    let text = ss[at];
    if (sq.howto) { for (let k = at + 1; k < ss.length && k < at + 3 && ok[k]; k++) text += ` ${ss[k]}`; }
    else if (text.length < 70 && ss[at + 1] && ok[at + 1]) text += ` ${ss[at + 1]}`;
    return { kind: "snippet", text, more: snipMore(r.snippet, text), href: r.href, title: r.title || "", h: r.h || "" };
  }
  return null;
};
// Last resort, for ANY search (v161 ⚑, the user: "there should always be a snippet for any search", the AI summary
// only when there's nothing; a one-word search with the AI summary off showed an empty top). Asked only after the two
// pickers above found nothing: the answer AI's best sentence at a lower bar (≥ 0.3) when it scored these results, else
// the first whole statement in the first results that names the search, from a page about it (AI ≥ 0.02 when scored).
// Same sentence rules as above: no I/you wording, no question, no per-model step, no video/social site; and no store or
// player call to action ("Listen to X on Spotify.", v149: a store's sales line is not an answer).
const SNIP_SOCIAL = /(?:^|\.)(?:youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|x\.com|twitter\.com)$/;
const SNIP_CTA = /^["“(]?(?:listen|watch|buy|shop|order|download|stream|play|sign up|subscribe|get|find|discover|explore|browse|click|see|check out|learn more|visit|shop now|save)\b/i;
const snipOk = (s) => wholeSentence(s) && !PERSONAL.test(s) && !PER_MODEL.test(s) && !/\?$/.test(s) && !SNIP_CTA.test(s);
// A store's own listing or product page (v182 ⚑ "cheap ice dispenser for freezer": "From amazon.com: Browse ice makers
// and freezer trays…": "i find these kinds of reg snippets not very helpful"): its text is sales copy and listing
// counts, never an answer, so no snippet picker quotes it (a review, guide or forum still can). The store hosts, or a
// listing address on any shop (search / category / browse pages), or a title that counts listings.
const SNIP_STORE = /(?:^|\.)(?:amazon\.[a-z.]+|ebay\.[a-z.]+|walmart\.com|bestbuy\.com|target\.com|costco\.com|samsclub\.com|homedepot\.com|lowes\.com|wayfair\.com|overstock\.com|aliexpress\.com|temu\.com|etsy\.com|newegg\.com|ikea\.com|kohls\.com|macys\.com|bjs\.com|menards\.com|acehardware\.com|ajmadison\.com|abt\.com|argos\.co\.uk|currys\.co\.uk|johnlewis\.com|bol\.com|otto\.de|mediamarkt\.[a-z.]+|flipkart\.com|rakuten\.[a-z.]+|mercadolibre\.[a-z.]+|alibaba\.com|shein\.com)$/i;
const STORE_PATH = /\/(?:kp|browse|catalog|category|categories|shop|collections?|dept|department)\/|[?&](?:k|searchterm|st|keyword)=|\/N-[0-9a-z]+(?:$|[/?])|\/bn_\d/i;
export const storePage = (r) => {
  if (!r) return false;
  const h = String(r.h || "").replace(/^www\./, ""); let u = null;
  try { u = new URL(r.href || ""); } catch {}
  const host = h || (u ? u.hostname.replace(/^www\./, "") : "");
  return SNIP_STORE.test(host) || (!!u && STORE_PATH.test(u.pathname + u.search)) || /^\d[\d,+]*\+? (?:results|items|products)\b|\(\d+\+?\)|\bfor sale\b/i.test(String(r.title || ""));
};
export const leadSnippet = (q, results) => {
  const s = String(q || "").trim();
  if (!s || s.length > 200 || s.startsWith("!")) return null;
  const all = [...new Set(s.split(/\s+/).map(snipStem).filter(Boolean))], subj = all.filter((w) => w.length >= 2 && !SNIP_STOP.has(w));
  const words = subj.length ? subj : all;
  if (!words.length) return null;
  const need = Math.max(1, Math.ceil(words.length / 2));
  const rs = (results || []).slice(0, 8).filter((r) => r && !SNIP_SOCIAL.test(r.h || "") && !(typeof r.ai === "number" && r.ai < 0.02));
  const out = (r, text, p) => ({ kind: "snippet", text, more: snipMore(r.snippet, text), href: r.href, title: r.title || "", h: r.h || "", ...(p == null ? {} : { p }) });
  let top = null;
  for (const r of rs.slice(0, 6)) { const b = r.best; if (b && b.p >= 0.3 && snipOk(b.s) && (!top || b.p > top.b.p)) top = { r, b }; }
  if (top) return out(top.r, top.b.s, top.b.p);
  for (const r of rs) for (const x of snipSentences(r.snippet)) if (snipOk(x) && mentions(x, words) >= need) return out(r, x);
  return null;
};

// ----- People also ask: is a page about the question? -----
// A question's own words (not "why", "is", "my"…) must be in the page's title or description: at least one, and two
// once the question has three or more. Word stems compared (nostrils ~ nostril, hurts ~ hurt).
export const QA_LEAD = /^(?:why|what|whats|how|who|whos|when|where|which|is|are|was|were|can|could|do|does|did|should|will|would)$/;
const QA_STOP = new Set("the and for with that this from your you my his her its our their they them about into over than then there what when where which while who why how are was were does did can could should would will have has had been being not too very so it is am be do of in on at to by or an a me i we us get got feel feels".split(" "));
const qaStem = (w) => w.replace(/(?:ies|es|s|ing|ed|ly)$/, "").slice(0, 6);
export const qaAbout = (question, text) => {
  const ws = [...new Set(String(question || "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])].filter((w) => w.length >= 3 && !QA_STOP.has(w)).map(qaStem);
  if (!ws.length) return true;
  const hay = new Set((String(text || "").toLowerCase().replace(/<[^>]+>/g, " ").match(/[\p{L}\p{N}]+/gu) || []).map(qaStem));
  const n = ws.filter((w) => hay.has(w)).length;
  return n >= (ws.length >= 3 ? 2 : 1);
};
// ===== Right expectations before anything loads (task 76) =====
// The skeleton drawn before the engines answer predicts the page from the search's words alone, locally and
// deterministically: predClass puts the search in a word-shape class; this device keeps the last PRED_N finals per
// tab|phone/PC|class (page/07 predLog: meanings row 0/1, the first result's offset in px); predPick says a piece only
// when PRED_RATE of them agree (and PRED_MIN are in), else null = a neutral slot, never a wrong shape.
// Nothing about the search leaves the device for this: the feed gets only the class name and px/0-1 numbers.
export const PRED_N = 20, PRED_MIN = 8, PRED_RATE = 0.9;
const PRED_ASK = /^(?:how|what|whats|what's|why|when|where|who|whos|who's|which|is|are|can|does|do|did|should|will|was|were)\b/i;
export const predClass = (q) => {
  const s = String(q || "").trim().replace(/\s+/g, " ");
  if (!s) return "none";
  if (vsQuery(s) || /\s(?:vs\.?|versus)\s/i.test(s)) return "vs";
  if (PRED_ASK.test(s) || /\?$/.test(s)) return "ask";
  const n = s.split(" ").length;
  if (/\d/.test(s)) return n <= 3 ? "num" : "long";
  return n <= 3 ? "name" : "long";
};
// The value most of the last finals had, when PRED_RATE of them agree (px values: within `tol` px of it), else null
export const predPick = (vals, tol = 0) => {
  const a = Array.isArray(vals) ? vals.slice(-PRED_N).filter((v) => typeof v === "number" && isFinite(v)) : [];
  if (a.length < PRED_MIN) return null;
  let best = null, hits = 0;
  for (const v of a) { const h = a.filter((x) => Math.abs(x - v) <= tol).length; if (h > hits) { hits = h; best = v; } }
  return hits / a.length >= PRED_RATE ? best : null;
};

// ----- Dictionary card (Round 5 5.1.9, task 85) from the server's /dict (Wiktionary, cached forever there) -----
// Only on a search that asks about a word (the 2026-12-07 rule; a test checks each match also passes core dictAsk), and only when the word itself can be
// read off the wording: "define x", "x def/definition/meaning", "meaning/definition of x", "what does x mean",
// "x synonym(s)", "synonym(s) for x", "another word for x", "how to pronounce x", "x pronunciation", "how do you say x",
// "how to spell x", "what does x stand for" (acronyms: Wiktionary has their entries). x = 1-3 words. Etymology isn't
// asked for: the REST definitions carry none (spec 9 Losers: origin charts).
// Not a translation ("x meaning in hindi", "what does x mean in spanish") or a song/dream/name/emoji meaning (no
// dictionary entry answers those). mode: def | syn (synonyms first) | say (pronunciation first).
const DICT_PATS = [
  [/^(?:define|def|definition of|definitions of|meaning of|the meaning of|dictionary)\s+(.+)$/, "def"],
  [/^(?:what is|whats|what's) (?:the )?(?:meaning|definition) of\s+(.+)$/, "def"],
  [/^what (?:does|do|did|is) (?:the word )?(.+?) mean$/, "def"],
  [/^(.+?)\s+(?:def|define|defined|definition|definitions|meaning|meanings|dictionary|dictionary definition)$/, "def"],
  [/^(?:synonyms?|antonyms?|thesaurus|another word|other words?|a word similar|similar words?) (?:for|of|to)\s+(.+)$/, "syn"],
  [/^(.+?)\s+(?:synonyms?|thesaurus|antonyms?)$/, "syn"],
  [/^how (?:to|do you|do i|does one|should i) (?:pronounce|say) (?:the word )?(.+)$/, "say"],
  [/^how (?:is|do you say) (.+?) pronounced$/, "say"],
  [/^how (?:do you|to) say (?:the word )?(.+)$/, "say"],
  [/^how (?:to|do you|do i) spell\s+(.+)$/, "def"],
  [/^(?:spell|spelling of)\s+(.+)$/, "def"],
  [/^what (?:does|do) (.+?) stand for$/, "def"],
  [/^(.+?) stands? for$/, "def"],
  [/^(?:pronunciation of|pronounce)\s+(.+)$/, "say"],
  [/^(.+?)\s+(?:pronunciation|pronounce|pronounciation|how to pronounce)$/, "say"],
];
const DICT_NOTW = /\b(?:in|lyrics?|song|ending|dream|dreams|tattoo|emoji|name|names|symbol|number|flag|colou?r|spiritual|biblical|bible|slang|urban|text|texting|tiktok|movie|book|poem|quote|logo|sign|zodiac|tarot|card)\b/i;
export const dictQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/["“”]/g, "").replace(/\s+/g, " ");
  if (!s || s.length > 80) return null; // (every pattern below is an asking form core dictAsk also counts)
  for (const [re, mode] of DICT_PATS) {
    const m = re.exec(s);
    if (!m) continue;
    const w = m[1].replace(/^(?:the word|word|a|an|the)\s+/, "").replace(/^'(.+)'$/, "$1").trim();
    if (!w || w.split(" ").length > 3 || !/^[\p{L}][\p{L}' -]*$/u.test(w) || DICT_NOTW.test(w)) return null;
    return { w, mode };
  }
  return null;
};
// Round 5 package card (task 85): a search that names the registry or its install command. soft = the registry word
// comes after the name ("express npm"): the card shows only when the registry has it by the time the results draw.
const PKG_NAME = "((?:@[a-z0-9][a-z0-9._-]*\\/)?[a-z0-9][a-z0-9._-]{0,100})";
const PKG_PATS = [
  [`(npm install|npm i|npm package|npm|yarn add|pnpm add) ${PKG_NAME}`, "npm"],
  [`(pip3? install|pip3?|pypi) ${PKG_NAME}`, "pypi"],
  [`(cargo add|cargo install|rust crate|crates\\.io) ${PKG_NAME}`, "crates"],
  [`${PKG_NAME} (npm package|npm)`, "npm", true],
  [`${PKG_NAME} (pypi|python package)`, "pypi", true],
  [`${PKG_NAME} (rust crate|crates\\.io)`, "crates", true],
].map(([re, eco, soft]) => [new RegExp(`^${re}$`, "i"), eco, !!soft]);
const PKG_NOT = new Set(("a access add an and audit best boy build cache calculator check ci command commands config create dev docs download error errors exec find fix for forex freeze from help how i in init install is latest link list login ls mirror my new no not of on or outdated package packages private proxy publish registry remove run scripts search show size start test the to token uninstall update upgrade use value version vs what where why with workspace workspaces yarn pip npm pnpm cargo python rust node my").split(" "));
export const pkgQuery = (q) => {
  const s = String(q || "").trim().replace(/\s+/g, " ");
  if (!s || s.length > 130) return null;
  for (const [re, eco, soft] of PKG_PATS) {
    const m = re.exec(s);
    if (!m) continue;
    const n = soft ? m[1] : m[2], how = (soft ? m[2] : m[1]).toLowerCase();
    if (PKG_NOT.has(n.toLowerCase())) return null;
    const cmd = eco === "npm" ? `${how === "yarn add" ? "yarn add" : how === "pnpm add" ? "pnpm add" : "npm install"} ${n}` : eco === "pypi" ? `pip install ${n}` : `cargo ${how === "cargo install" ? "install" : "add"} ${n}`;
    return { eco, n, cmd, soft };
  }
  return null;
};
const PKG_SITE = { npm: ["npm", (n) => `https://www.npmjs.com/package/${n}`], pypi: ["PyPI", (n) => `https://pypi.org/project/${n}/`], crates: ["crates.io", (n) => `https://crates.io/crates/${n}`] };
const pkgAgo = (t, now) => { const d = (now - Date.parse(t)) / 86400000; const u = (n, w) => `released ${n} ${w}${n === 1 ? "" : "s"} ago`; return !Number.isFinite(d) ? "" : d < 1 ? "released today" : d < 2 ? "released yesterday" : d < 14 ? u(Math.floor(d), "day") : d < 60 ? u(Math.floor(d / 7), "week") : d < 730 ? u(Math.floor(d / 30.4), "month") : u(Math.floor(d / 365), "year"); };
// d: the server's reply { p } ; undefined = still coming (the card at its final size, install command already there)
export const pkgAnswer = (pq, d, now = Date.now()) => {
  if (!pq) return null;
  const [site, url] = PKG_SITE[pq.eco], p = d && d.p, ok = !!(p && p.v);
  const n = ok ? p.n : pq.n;
  return {
    kind: "pkg", label: `${n} · ${site}`, eco: pq.eco, cmd: pq.cmd, url: url(n), site, wait: d === undefined, ok,
    value: ok ? String(p.v) : d === undefined ? "" : p && p.nf ? "Not found" : "No reply",
    when: ok ? pkgAgo(p.t, now) : d === undefined ? "" : p && p.nf ? `no package named ${pq.n} on ${site}` : `couldn't reach ${site}`,
    lic: ok ? String(p.lic || "") : "",
    dl: ok && p.dl > 0 ? Number(p.dl).toLocaleString("en-US") : "", dlK: ok && p.dlDays === 90 ? "Downloads, 90 days" : "Weekly downloads",
    repo: ok && /^https?:\/\//.test(p.repo || "") ? p.repo : "",
  };
};
// Round 5 flight card (task 85): a flight number. soft = the number alone ("UA 123"): the card shows only when the
// provider knows it by the time the results draw. Bare codes are only ones that don't name something else.
const FLT_AIR = { united: "UA", american: "AA", "american airlines": "AA", delta: "DL", southwest: "WN", jetblue: "B6", alaska: "AS", spirit: "NK", frontier: "F9", hawaiian: "HA", allegiant: "G4", "sun country": "SY", "air canada": "AC", westjet: "WS", "british airways": "BA", lufthansa: "LH", "air france": "AF", klm: "KL", iberia: "IB", ryanair: "FR", easyjet: "U2", "aer lingus": "EI", swiss: "LX", "turkish airlines": "TK", emirates: "EK", "qatar airways": "QR", qatar: "QR", etihad: "EY", "singapore airlines": "SQ", "cathay pacific": "CX", ana: "NH", "japan airlines": "JL", "korean air": "KE", qantas: "QF", "air new zealand": "NZ", aeromexico: "AM", volaris: "Y4", "virgin atlantic": "VS", icelandair: "FI" };
const FLT_CODES = new Set([...Object.values(FLT_AIR), "SN", "OS", "SK", "AY", "TP", "AZ", "LO", "VY", "W6", "DY", "OZ", "CA", "MU", "CZ", "LA", "AV", "CM"]);
const FLT_BARE = new Set("UA AA DL WN B6 NK F9 G4 BA LH AF KL LX QR EK EY CX QF VS".split(" "));
export const fltQuery = (q) => {
  const bare = String(q || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!bare || bare.length > 60) return null;
  const s = bare.replace(/\b(flight status|flight tracker|flight|status|tracker|track)\b/g, " ").replace(/\s+/g, " ").trim();
  const said = /\b(flight|track)/.test(bare);
  const m = /^(.*?[a-z0-9]) ?(?<!\d)(\d{1,4})$/.exec(s);
  if (!m) return null;
  const who = m[1], num = String(Number(m[2]));
  if (num === "0") return null;
  const named = Object.hasOwn(FLT_AIR, who);
  const code = named ? FLT_AIR[who] : who.length === 2 && FLT_CODES.has(who.toUpperCase()) ? who.toUpperCase() : "";
  if (!code) return null;
  // without "flight": "united 93", "delta 8", "as 400", "tk 421" are other things
  if (!said && (named ? m[2].length < 3 : !FLT_BARE.has(code) || m[2].length < 2)) return null;
  return { n: `${code}${num}`, label: `${code} ${num}`, soft: !said };
};
const fltMs = (t) => Date.parse(String((t && t.utc) || "").replace(" ", "T"));
// "2026-12-11 06:05-05:00" -> that airport's own clock, never the device's
const fltClock = (t) => { const m = /(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(String((t && t.local) || "")); if (!m) return null; const h = Number(m[4]); return { t: `${h % 12 || 12}:${m[5]}`, ap: h < 12 ? "AM" : "PM", day: `${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[Number(m[2]) - 1]} ${Number(m[3])}` }; };
const fltLate = (min) => (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ""}`.trim() : `${min} min`);
// d: the server's reply { f } (f: the flight, or { nf | key | limit }); undefined = still coming
export const fltAnswer = (fq, d, now = Date.now()) => {
  if (!fq) return null;
  const f = d && d.f, ok = !!(f && f.dep && f.arr);
  const base = { kind: "flt", label: fq.label, wait: d === undefined, ok, url: fltUrl(fq.n.slice(0, 2), fq.n.slice(2)), nf: !!(f && f.nf) };
  if (!ok) {
    const [msg, why] = d === undefined ? ["", ""] : f && f.nf ? ["Not found", `no flight ${fq.label} around today`] : f && f.key ? ["Key not accepted", "check it in Settings"] : f && f.limit ? ["Limit reached", "free requests used up"] : ["No reply", "couldn't reach AeroDataBox"];
    return { ...base, msg, why };
  }
  const side = (m) => {
    const act = m.rwy || m.rev || m.pred, sc = fltClock(m.sch), ac = fltClock(act), late = Math.round((fltMs(act) - fltMs(m.sch)) / 60000);
    const shown = ac || sc;
    return { code: m.code, city: m.city, t: shown ? shown.t : "–", ap: shown ? shown.ap : "", day: (sc || ac || {}).day || "", was: sc && ac && (sc.t !== ac.t || sc.ap !== ac.ap) ? `${sc.t} ${sc.ap}` : "", late: Number.isFinite(late) ? late : null, ms: fltMs(act || m.sch), gate: [m.term ? `Terminal ${m.term}` : "", m.gate ? `Gate ${m.gate}` : "", m.belt ? `Belt ${m.belt}` : ""].filter(Boolean).join(" · ") };
  };
  const dep = side(f.dep), arr = side(f.arr), st = String(f.status || "");
  const air = /^(EnRoute|Departed|Approaching)$/.test(st), done = st === "Arrived";
  const late = air || done ? arr.late : dep.late;
  let chip, tone = "";
  if (/^Cancell?ed/.test(st)) { chip = st === "CanceledUncertain" ? "Likely canceled" : "Canceled"; tone = "bad"; }
  else if (st === "Diverted") { chip = "Diverted"; tone = "bad"; }
  else if (done) { chip = late >= 15 ? `Arrived ${fltLate(late)} late` : "Arrived"; tone = late >= 15 ? "late" : "good"; }
  else if (air) { chip = late >= 15 ? `In the air · ${fltLate(late)} late` : "In the air"; tone = late >= 15 ? "late" : "good"; }
  else if (late >= 15) { chip = `Delayed ${fltLate(late)}`; tone = "late"; }
  else if (st === "Delayed") { chip = "Delayed"; tone = "late"; }
  else if (st === "Boarding") { chip = "Boarding"; tone = "good"; }
  else if (st === "GateClosed") chip = "Gate closed";
  // "On time" only when the provider gave a live time for it, not just the timetable
  else if (late !== null) { chip = "On time"; tone = "good"; }
  else chip = "Scheduled";
  const at = done ? 1 : air && arr.ms > dep.ms ? Math.min(0.95, Math.max(0.05, (now - dep.ms) / (arr.ms - dep.ms))) : 0;
  return { ...base, label: f.airline ? `${fq.label} · ${f.airline}` : fq.label, chip, tone, at, dep, arr, day: dep.day };
};
// Round 5 recipes (task 85): the server's rows -> the "Top recipes" card. "4.8 ★ (1,243)" -> "4.8 ★ (1.2k)"
export const recipesAnswer = (list) => {
  const short = (s) => String(s || "").replace(/\(([\d,]+)\)/, (m, d) => { const n = Number(d.replace(/,/g, "")); return n < 1000 ? m : `(${n < 1e6 ? `${+(n / 1000).toFixed(n < 1e4 ? 1 : 0)}k` : `${+(n / 1e6).toFixed(1)}M`})`; });
  const ok = (Array.isArray(list) ? list : []).filter((x) => x && x.n && /^https?:\/\//.test(x.u || ""));
  const dr = ok.filter((x) => x.drink && Array.isArray(x.i) && x.i.length >= 2).slice(0, 2); // task 99: drinks lead with ingredients + method
  if (dr.length) return { kind: "recipes", label: "Recipe", rows: dr.map((x) => ({ n: String(x.n), u: x.u, facts: "", ing: x.i.map(String).join(" · "), how: String(x.m || "") })) };
  const rows = ok.slice(0, 3)
    .map((x) => ({ n: String(x.n), u: x.u, facts: [short(x.r), x.t, x.c].filter(Boolean).join(" · ") }));
  return rows.length >= 2 ? { kind: "recipes", label: "Top recipes", rows } : null;
};
// The server's entry -> the card's data. 2 meanings a group shown, the rest behind "More meanings" (the page)
export const dictAnswer = (d, mode = "def") => {
  if (!d || !d.w || !Array.isArray(d.pos) || !d.pos.length) return null;
  const groups = d.pos.filter((g) => g && Array.isArray(g.d) && g.d.length).map((g) => ({ p: String(g.p || ""), items: g.d.map((x) => ({ t: String(x.t || ""), ex: String(x.ex || "") })).filter((x) => x.t) })).filter((g) => g.items.length);
  if (!groups.length) return null;
  const syn = Array.isArray(d.syn) ? d.syn.map(String).filter(Boolean).slice(0, 12) : [];
  const m = mode === "syn" && syn.length ? "syn" : mode === "say" && (d.ipa || d.au) ? "say" : "def";
  return {
    kind: "dict", label: d.w, src: "Wiktionary", ipa: String(d.ipa || ""), au: String(d.au || ""), groups, syn, mode: m,
    hidden: groups.reduce((n, g) => n + Math.max(0, g.items.length - 2), 0) + (m !== "syn" && syn.length ? 1 : 0),
    copy: `${d.w}${d.ipa ? ` ${d.ipa}` : ""}: ${groups[0].items[0].t}`,
  };
};
