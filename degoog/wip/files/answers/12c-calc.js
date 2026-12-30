// ----- answers/12c-calc.js: more calculator words (task 336): bases, roman and number words, number theory, statistics,
// constants, geometry, loans, BMI / pace / due date -----
// Alex 2026-12-29 ("first seven groups"): pure math, conversion and on-page tools are computed locally; a fact is looked up
// live at a named official source and the box names it (source down = no box); no fact tables in the code; the existing
// answer card look. So everything here is computed from the search's own numbers, except the physical constants: their
// values come from NIST's CODATA listing, asked when searched (server/05-cst.js); mcConstQuery only maps the words people
// type to NIST's own name of the quantity. Exact wording only: a topic ("prime video", "mean girls", "mortgage rates",
// "roman empire", "speed of light movie") gets nothing.
const MC_NUM = "(-?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?|-?\\.\\d+)";
const mcN = (s) => Number(String(s).replace(/,/g, ""));
const mcCard = (label, value, detail, copy) => ({ kind: "calc", label, value, detail, copy: copy != null ? String(copy) : String(value) });
const mcInt = (s) => (/^\d{1,16}$/.test(s) && Number.isSafeInteger(+s) ? +s : null);

// ----- Number bases: "255 in hex", "0xff to decimal", "1010 binary to decimal", "255 to base 36" -----
const MC_BASE = { hex: 16, hexadecimal: 16, binary: 2, bin: 2, octal: 8, oct: 8, decimal: 10, dec: 10 };
const MC_BW = "(hex|hexadecimal|binary|bin|octal|oct|decimal|dec|base ?(?:[2-9]|[12]\\d|3[0-6]))";
const mcBaseOf = (w) => (MC_BASE[w] || +String(w).replace(/^base ?/, ""));
const mcParseIn = (t, b) => {
  t = t.toLowerCase().replace(/_/g, "");
  const pre = { "0x": 16, "0b": 2, "0o": 8 }[t.slice(0, 2)];
  if (pre && (!b || b === pre)) { b = pre; t = t.slice(2); }
  b = b || 10;
  if (!t || t.length > 64) return null;
  const dig = "0123456789abcdefghijklmnopqrstuvwxyz".slice(0, b);
  if ([...t].some((c) => !dig.includes(c))) return null;
  let v = 0n;
  for (const c of t) v = v * BigInt(b) + BigInt(dig.indexOf(c));
  return v;
};
const mcShowBase = (v, b) => { const s = v.toString(b).toUpperCase(); return b === 16 ? `0x${s}` : b === 2 ? `0b${s}` : b === 8 ? `0o${s}` : b === 10 ? v.toLocaleString("en-US") : `${s} (base ${b})`; };
const mcBases = (s) => {
  let m, v, to;
  if ((m = new RegExp(`^(?:convert )?(0x[0-9a-f]+|0b[01]+|0o[0-7]+|\\d+) (?:in|to|into|as) ${MC_BW}$`).exec(s))) { v = mcParseIn(m[1]); to = mcBaseOf(m[2]); }
  else if ((m = new RegExp(`^(?:convert )?(?:${MC_BW} )?([0-9a-z]+) ${MC_BW} (?:in|to|into|as) ${MC_BW}$`).exec(s)) && !m[1]) { v = mcParseIn(m[2], mcBaseOf(m[3])); to = mcBaseOf(m[4]); }
  else if ((m = new RegExp(`^(?:convert )?${MC_BW} ([0-9a-z]+) (?:in|to|into|as) ${MC_BW}$`).exec(s))) { v = mcParseIn(m[2], mcBaseOf(m[1])); to = mcBaseOf(m[3]); }
  if (v == null || !to) return null;
  const all = [10, 16, 2, 8].filter((b) => b !== to).map((b) => mcShowBase(v, b));
  const out = mcShowBase(v, to);
  return mcCard("Number bases", out, `${out} = ${all.join(" = ")}`, out.replace(/ \(base \d+\)$/, "").replace(/,/g, ""));
};

// ----- Roman numerals and number words: "1994 in roman numerals", "mcmxciv in numbers", "123 in words" -----
const MC_ROM = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
export const mcToRoman = (n) => { let s = ""; for (const [v, r] of MC_ROM) while (n >= v) { s += r; n -= v; } return s; };
const MC_ROM_OK = /^m{0,3}(?:cm|cd|d?c{0,3})(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})$/;
const mcFromRoman = (r) => { const t = r.toLowerCase(); if (!t || !MC_ROM_OK.test(t)) return null; let n = 0, i = 0; for (const [v, x] of MC_ROM) { const l = x.toLowerCase(); while (t.startsWith(l, i)) { n += v; i += l.length; } } return n; };
const MC_ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const MC_TENS = "  twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const MC_BIG = ["", "thousand", "million", "billion", "trillion", "quadrillion"];
const mcUnder1000 = (n) => { const h = Math.floor(n / 100), r = n % 100, o = []; if (h) o.push(`${MC_ONES[h]} hundred`); if (r) o.push(r < 20 ? MC_ONES[r] : MC_TENS[Math.floor(r / 10)] + (r % 10 ? `-${MC_ONES[r % 10]}` : "")); return o.join(" "); };
export const mcWords = (n) => {
  if (n === 0) return "zero";
  const parts = [];
  for (let i = 0; n > 0; i++, n = Math.floor(n / 1000)) { const c = n % 1000; if (c) parts.unshift(`${mcUnder1000(c)}${MC_BIG[i] ? ` ${MC_BIG[i]}` : ""}`); }
  return parts.join(" ");
};
const mcRoman = (s) => {
  let m;
  if ((m = /^(?:what is |convert )?(\d{1,4}) (?:in|to|into|as) roman(?: numerals?)?$/.exec(s)) || (m = /^roman numerals? (?:for )?(\d{1,4})$/.exec(s)) || (m = /^(\d{1,4}) roman numerals?$/.exec(s))) {
    const n = +m[1];
    if (n < 1 || n > 3999) return null;
    const r = mcToRoman(n);
    return mcCard("Roman numerals", r, `${n} = ${r}`, r);
  }
  if ((m = /^(?:what is )?([mdclxvi]{1,15}) (?:in|to|into|as) (?:arabic )?(?:numbers?|numerals?|digits|decimal)$/.exec(s)) || (m = /^roman numerals? ([mdclxvi]{1,15})$/.exec(s)) || (m = /^([mdclxvi]{1,15}) (?:roman numerals?|in roman numerals?)$/.exec(s))) {
    const n = mcFromRoman(m[1]);
    if (!n || (!/roman/.test(s) && m[1].length < 4)) return null; // "mix in numbers" is a recipe, "xiv roman numerals" asks
    return mcCard("Roman numerals", n.toLocaleString("en-US"), `${m[1].toUpperCase()} = ${n}`, n);
  }
  if ((m = /^(?:spell |write )?(\d{1,3}(?:,\d{3})*|\d{1,16}) (?:in|to|into|as) (?:english )?words$/.exec(s)) || (m = /^how (?:do you|to) (?:spell|write) (\d{1,3}(?:,\d{3})*|\d{1,16}) in words$/.exec(s))) {
    const n = mcN(m[1]);
    if (!Number.isSafeInteger(n)) return null;
    const w = mcWords(n);
    return mcCard("Number in words", w, `${n.toLocaleString("en-US")} = ${w}`, w);
  }
  return null;
};

// ----- Number theory: "is 97 prime", "prime factors of 360", "factors of 36", "gcd of 12 and 18", "lcm of 4 6", "10 choose 3" -----
const mcFactor = (n) => { const f = []; for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) while (n % p === 0) { f.push(p); n /= p; } if (n > 1) f.push(n); return f; };
const mcIsPrime = (n) => n >= 2 && mcFactor(n).length === 1;
const MC_SUP = (k) => String(k).replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]);
const mcPow = (f) => { const c = new Map(); f.forEach((p) => c.set(p, (c.get(p) || 0) + 1)); return [...c].map(([p, k]) => (k > 1 ? `${p.toLocaleString("en-US")}${MC_SUP(k)}` : p.toLocaleString("en-US"))).join(" × "); };
const mcGcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
const MC_LIST = "(\\d{1,12}(?:(?:,? and |, ?| )\\d{1,12})+)";
const mcInts = (t) => t.split(/,? and |, ?| /).map(Number);
const mcTheory = (s) => {
  let m;
  const LIM = 1e12;
  if ((m = /^is (\d{1,13}) (?:a )?prime(?: number)?$/.exec(s))) {
    const n = +m[1];
    if (n > LIM) return null;
    let nx = n + 1; while (!mcIsPrime(nx)) nx++;
    if (mcIsPrime(n)) return mcCard("Prime number", `Yes, ${n.toLocaleString("en-US")} is prime`, `Only divisible by 1 and itself · next prime ${nx.toLocaleString("en-US")}`, "yes");
    const why = n < 2 ? `Primes start at 2` : `${n.toLocaleString("en-US")} = ${mcPow(mcFactor(n))}`;
    return mcCard("Prime number", `No, ${n.toLocaleString("en-US")} is not prime`, `${why} · next prime ${nx.toLocaleString("en-US")}`, "no");
  }
  if ((m = /^(?:prime factors?|prime factori[sz]ation|factori[sz]ation|factori[sz]e) (?:of )?(\d{1,13})$/.exec(s))) {
    const n = +m[1];
    if (n < 2 || n > LIM) return null;
    const f = mcFactor(n), v = mcPow(f);
    return mcCard("Prime factors", v, `${n.toLocaleString("en-US")} = ${f.join(" × ")}`, f.join(" × "));
  }
  if ((m = /^(?:all )?(?:factors|divisors) of (\d{1,10})$/.exec(s))) {
    const n = +m[1];
    if (n < 1 || n > 1e10) return null;
    const lo = [], hi = [];
    for (let d = 1; d * d <= n; d++) if (n % d === 0) { lo.push(d); if (d * d !== n) hi.unshift(n / d); }
    const all = [...lo, ...hi];
    if (all.length > 60) return null;
    return mcCard("Factors", all.join(", "), `${all.length} factors of ${n.toLocaleString("en-US")}`, all.join(", "));
  }
  if ((m = new RegExp(`^(?:the )?(gcd|gcf|hcf|greatest common (?:factor|divisor)|highest common factor|lcm|least common multiple|lowest common multiple)(?: of)? ${MC_LIST}$`).exec(s))) {
    const xs = mcInts(m[2]);
    if (xs.length < 2 || xs.some((x) => x < 1)) return null;
    const lcm = /^l/.test(m[1]);
    const v = xs.reduce((a, b) => (lcm ? (a / mcGcd(a, b)) * b : mcGcd(a, b)));
    if (!Number.isSafeInteger(v)) return null;
    return mcCard(lcm ? "Least common multiple" : "Greatest common factor", v.toLocaleString("en-US"), `${lcm ? "LCM" : "GCF"} of ${xs.map((x) => x.toLocaleString("en-US")).join(", ")}: ${xs.map((x) => `${x.toLocaleString("en-US")} = ${mcFactor(x).length ? mcPow(mcFactor(x)) : "1"}`).join(" · ")}`, v);
  }
  if ((m = /^(\d{1,4}) (?:choose|c) (\d{1,4})$/.exec(s)) || (m = /^(\d{1,4})c(\d{1,4})$/.exec(s)) || (m = /^(?:combinations|ways to choose) (\d{1,4}) (?:from|of) (\d{1,4})$/.exec(s))) {
    let n = +m[1], k = +m[2];
    if (/^(?:combinations|ways)/.test(s)) [n, k] = [k, n];
    if (k > n) return null;
    let v = 1n; for (let i = 1n; i <= BigInt(Math.min(k, n - k)); i++) v = (v * (BigInt(n) - i + 1n)) / i;
    const t = v.toLocaleString("en-US");
    if (t.length > 40) return null;
    return mcCard("Combinations", t, `${n} choose ${k} = ${n}! ÷ (${k}! × ${n - k}!)`, v.toString());
  }
  if ((m = /^is (-?\d{1,15}) (?:an? )?(even|odd)(?: number)?$/.exec(s))) {
    const n = +m[1], ev = n % 2 === 0, yes = (m[2] === "even") === ev;
    return mcCard("Even or odd", `${yes ? "Yes" : "No"}, ${n.toLocaleString("en-US")} is ${ev ? "even" : "odd"}`, ev ? `${n.toLocaleString("en-US")} ÷ 2 = ${(n / 2).toLocaleString("en-US")}` : `${n.toLocaleString("en-US")} ÷ 2 leaves 1`, yes ? "yes" : "no");
  }
  return null;
};

// ----- Statistics: "average of 4 8 15", "median of 3, 9, 4", "standard deviation of 2 4 4 4 5 5 7 9" -----
const MC_STAT = { average: "mean", avg: "mean", mean: "mean", "arithmetic mean": "mean", median: "median", mode: "mode", sum: "sum", total: "sum", range: "range", "standard deviation": "sd", "std dev": "sd", stdev: "sd", "std deviation": "sd", variance: "var", min: "min", minimum: "min", max: "max", maximum: "max" };
const MC_STW = Object.keys(MC_STAT).sort((a, b) => b.length - a.length).join("|");
const mcStats = (s) => {
  const m = new RegExp(`^(?:what is |find |calculate )?(?:the )?(${MC_STW})(?: of)?(?: the numbers)?:? (${MC_NUM}(?:(?:,? and |, ?| ;? ?)${MC_NUM})+)$`).exec(s);
  if (!m) return null;
  const xs = m[2].split(/,? and |, | ;? ?|,(?=-?\d)(?!\d{3}\b)/).filter(Boolean).map(mcN);
  if (xs.length < 2 || xs.length > 200 || xs.some((x) => !Number.isFinite(x))) return null;
  const what = MC_STAT[m[1]], n = xs.length, sum = xs.reduce((a, b) => a + b, 0), mean = sum / n;
  const so = [...xs].sort((a, b) => a - b), med = n % 2 ? so[(n - 1) / 2] : (so[n / 2 - 1] + so[n / 2]) / 2;
  const cnt = new Map(); xs.forEach((x) => cnt.set(x, (cnt.get(x) || 0) + 1));
  const top = Math.max(...cnt.values()), modes = top > 1 ? [...cnt].filter(([, c]) => c === top).map(([x]) => x) : [];
  const ss = xs.reduce((a, x) => a + (x - mean) ** 2, 0), sdS = Math.sqrt(ss / (n - 1)), sdP = Math.sqrt(ss / n);
  const f = (x) => fmtNum(x, 8);
  const val = { mean: f(mean), median: f(med), mode: modes.length ? modes.map(f).join(", ") : "No mode", sum: f(sum), range: f(so[n - 1] - so[0]), sd: f(sdS), var: f(ss / (n - 1)), min: f(so[0]), max: f(so[n - 1]) }[what];
  const label = { mean: "Average (mean)", median: "Median", mode: "Mode", sum: "Sum", range: "Range", sd: "Standard deviation (sample)", var: "Variance (sample)", min: "Minimum", max: "Maximum" }[what];
  const facts = [`${n} numbers`, `mean ${f(mean)}`, `median ${f(med)}`, `sum ${f(sum)}`, `min ${f(so[0])}`, `max ${f(so[n - 1])}`, what === "sd" || what === "var" ? `population SD ${f(sdP)}` : ""].filter((x) => x && !new RegExp(`^${what === "mean" ? "mean" : what} `).test(x));
  return mcCard(label, val, facts.join(" · "), val.replace(/,(?=\d{3})/g, ""));
};

// ----- Math constants (computed, not looked up): "value of pi", "golden ratio", "euler's number" -----
const MC_MATHC = { pi: ["Pi (π)", Math.PI], "π": ["Pi (π)", Math.PI], e: ["Euler's number (e)", Math.E], "euler's number": ["Euler's number (e)", Math.E], "eulers number": ["Euler's number (e)", Math.E], "golden ratio": ["Golden ratio (φ)", (1 + Math.sqrt(5)) / 2], phi: ["Golden ratio (φ)", (1 + Math.sqrt(5)) / 2], "square root of 2": ["Square root of 2", Math.SQRT2], "pythagoras constant": ["Square root of 2", Math.SQRT2] };
const mcMathConst = (s) => {
  const m = /^(?:what is |whats |what's )?(?:the )?(?:value of (?:the )?|number )?(pi|π|e|euler'?s number|golden ratio|phi|square root of 2|pythagoras constant)(?: value| number)?$/.exec(s);
  if (!m) return null;
  const bare = m[0] === m[1];
  if (bare && !/^(?:golden ratio|euler'?s number)$/.test(m[1])) return null; // "pi", "e", "phi" alone are topics too
  const [label, v] = MC_MATHC[m[1]];
  return mcCard(label, v.toFixed(15).replace(/0+$/, ""), label.startsWith("Golden") ? "(1 + √5) ÷ 2" : label.startsWith("Euler") ? "Base of the natural logarithm" : label.startsWith("Pi") ? "Circumference ÷ diameter of any circle" : "√2", v.toFixed(15));
};

// ----- Geometry: "area of a circle radius 5", "volume of a sphere radius 3 cm", "area of a rectangle 3 by 4" -----
const MC_LEN = { mm: "mm", millimeters: "mm", millimetres: "mm", cm: "cm", centimeters: "cm", centimetres: "cm", m: "m", meters: "m", metres: "m", meter: "m", metre: "m", km: "km", in: "in", inch: "in", inches: "in", ft: "ft", feet: "ft", foot: "ft", yd: "yd", yards: "yd", mi: "mi", miles: "mi" };
const MC_LU = `(?: ?(${Object.keys(MC_LEN).sort((a, b) => b.length - a.length).join("|")})\\b)?`;
const mcGeo = (s) => {
  const m = /^(?:what is |find |calculate )?(?:the )?(area|circumference|perimeter|volume|surface area) of (?:a |an |the )?(circle|square|rectangle|triangle|sphere|cube|cylinder|cone)(?: with| of| whose)? (.+)$/.exec(s);
  let hy;
  if (!m) {
    if ((hy = new RegExp(`^hypotenuse(?: of(?: a triangle)?)?(?: with)?(?: sides| legs)? ${MC_NUM}${MC_LU}(?:,? and |, | by | x | )${MC_NUM}${MC_LU}$`).exec(s))) {
      const a = mcN(hy[1]), b = mcN(hy[3]), u = MC_LEN[hy[2] || hy[4]] || "";
      if (!(a > 0 && b > 0)) return null;
      const v = Math.hypot(a, b);
      return mcCard("Hypotenuse", `${fmtNum(v, 8)}${u ? ` ${u}` : ""}`, `√(${fmtNum(a)}² + ${fmtNum(b)}²) = ${fmtNum(v, 12)}`, plain(v));
    }
    return null;
  }
  const [, q, sh, rest] = m;
  // dimensions: "radius 5", "r = 5", "side 4 cm", "3 by 4", "base 3 height 4", "sides 3 4 5"
  const dims = {}, nums = [];
  let unit = "";
  const re = new RegExp(`(?:(radius|r|diameter|d|side|sides|s|length|l|width|w|base|b|height|h)\\s*(?:of|=|is|:)?\\s*)?${MC_NUM}${MC_LU}`, "g");
  let t = rest.replace(/\b(?:and|by|x|×)\b/g, " ").replace(/,/g, " ").replace(/\s+/g, " ").trim(), k, used = 0;
  while ((k = re.exec(t))) {
    used += k[0].length;
    const name = { r: "radius", d: "diameter", s: "side", sides: "side", l: "length", w: "width", b: "base", h: "height" }[k[1]] || k[1];
    const v = mcN(k[2]);
    if (!(v > 0)) return null;
    if (k[3]) { if (unit && MC_LEN[k[3]] !== unit) return null; unit = MC_LEN[k[3]]; }
    if (name && !(name in dims)) dims[name] = v; else if (name === "side" || !name) nums.push(v); else return null;
    if (name === "side" && dims.side !== v) nums.push(v);
  }
  if (t.replace(re, "").replace(/\s+/g, "").length) return null;
  const u = unit ? ` ${unit}` : "", u2 = unit ? ` ${unit}²` : "", u3 = unit ? ` ${unit}³` : "";
  const pick = (...names) => { for (const nm of names) if (nm in dims) return dims[nm]; return nums.length ? nums.shift() : undefined; };
  const out = (label, v, how, uu) => mcCard(label, `${fmtNum(v, 8)}${uu}`, `${how} = ${fmtNum(v, 12)}${uu}`, plain(v));
  const F = (x) => fmtNum(x, 12);
  if (sh === "circle" || sh === "sphere" || sh === "cylinder" || sh === "cone") {
    let r = dims.radius;
    if (r == null && dims.diameter != null) r = dims.diameter / 2;
    if (r == null) r = nums.shift();
    if (r == null) return null;
    if (sh === "circle") {
      if (q === "area") return out("Area of a circle", Math.PI * r * r, `π × ${F(r)}²`, u2);
      if (q === "circumference" || q === "perimeter") return out("Circumference of a circle", 2 * Math.PI * r, `2 × π × ${F(r)}`, u);
      return null;
    }
    if (sh === "sphere") {
      if (q === "volume") return out("Volume of a sphere", (4 / 3) * Math.PI * r ** 3, `4/3 × π × ${F(r)}³`, u3);
      if (q === "surface area" || q === "area") return out("Surface area of a sphere", 4 * Math.PI * r * r, `4 × π × ${F(r)}²`, u2);
      return null;
    }
    const h = dims.height != null ? dims.height : nums.shift();
    if (h == null) return null;
    if (sh === "cylinder") {
      if (q === "volume") return out("Volume of a cylinder", Math.PI * r * r * h, `π × ${F(r)}² × ${F(h)}`, u3);
      if (q === "surface area") return out("Surface area of a cylinder", 2 * Math.PI * r * (r + h), `2 × π × ${F(r)} × (${F(r)} + ${F(h)})`, u2);
      return null;
    }
    if (q === "volume") return out("Volume of a cone", (Math.PI * r * r * h) / 3, `π × ${F(r)}² × ${F(h)} ÷ 3`, u3);
    if (q === "surface area") { const l = Math.hypot(r, h); return out("Surface area of a cone", Math.PI * r * (r + l), `π × ${F(r)} × (${F(r)} + √(${F(r)}² + ${F(h)}²))`, u2); }
    return null;
  }
  if (sh === "square" || sh === "cube") {
    const a = pick("side", "length");
    if (a == null || nums.length) return null;
    if (sh === "square" && q === "area") return out("Area of a square", a * a, `${F(a)}²`, u2);
    if (sh === "square" && q === "perimeter") return out("Perimeter of a square", 4 * a, `4 × ${F(a)}`, u);
    if (sh === "cube" && q === "volume") return out("Volume of a cube", a ** 3, `${F(a)}³`, u3);
    if (sh === "cube" && q === "surface area") return out("Surface area of a cube", 6 * a * a, `6 × ${F(a)}²`, u2);
    return null;
  }
  if (sh === "rectangle") {
    const a = pick("length", "base"), b = pick("width", "height");
    if (a == null || b == null || nums.length) return null;
    if (q === "area") return out("Area of a rectangle", a * b, `${F(a)} × ${F(b)}`, u2);
    if (q === "perimeter") return out("Perimeter of a rectangle", 2 * (a + b), `2 × (${F(a)} + ${F(b)})`, u);
    return null;
  }
  if (sh === "triangle") {
    if (dims.base != null && dims.height != null && q === "area") return out("Area of a triangle", (dims.base * dims.height) / 2, `${F(dims.base)} × ${F(dims.height)} ÷ 2`, u2);
    const sd = [dims.side, ...nums].filter((x) => x != null);
    if (sd.length !== 3 || dims.base != null || dims.height != null) return null;
    const [a, b, c] = sd, p = (a + b + c) / 2, ar = p * (p - a) * (p - b) * (p - c);
    if (!(ar > 0)) return null;
    if (q === "perimeter") return out("Perimeter of a triangle", a + b + c, `${F(a)} + ${F(b)} + ${F(c)}`, u);
    if (q === "area") return out("Area of a triangle", Math.sqrt(ar), `Heron: √(${F(p)} × ${F(p - a)} × ${F(p - b)} × ${F(p - c)})`, u2);
  }
  return null;
};

// ----- Loans: "mortgage 300000 at 6.5% 30 years", "car loan 25k at 7% for 60 months", compound interest -----
const MC_MONEY = "\\$?(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)( ?(?:k|thousand|m|million))?";
const MC_TERM = "(\\d{1,3}(?:\\.\\d+)?) ?(years?|yrs?|y|months?|mos?)";
const mcAmt = (n, k) => mcN(n) * (!k ? 1 : /^ ?(?:k|thousand)$/.test(k) ? 1e3 : 1e6);
const mcMoney = (x, cur) => `${cur}${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const mcLoan = (s) => {
  let m;
  const LOAN = "(mortgage|home loan|house loan|loan|car loan|auto loan|student loan|personal loan)";
  const RATE = "(?:at |@ ?)?(\\d{1,2}(?:\\.\\d+)?) ?%(?: (?:interest|apr|rate|interest rate))?";
  const TERM = `(?:for |over )?${MC_TERM}`;
  if ((m = new RegExp(`^(?:monthly )?${LOAN}(?: (?:payment|payments|monthly payment|calculator))?(?: (?:on|for|of))? ${MC_MONEY},? ${RATE},? ${TERM}$`).exec(s)) || (m = new RegExp(`^()${MC_MONEY} ${LOAN} ${RATE},? ${TERM}$`).exec(s))) {
    let what, amt, k, rate, n, unit;
    if (m[1] !== "") [, what, amt, k, rate, n, unit] = m; else [, , amt, k, what, rate, n, unit] = m;
    const P = mcAmt(amt, k), r = +rate / 1200, months = Math.round(/^m/.test(unit) ? +n : +n * 12);
    if (!(P > 0) || months < 1 || months > 600 || +rate > 50) return null;
    const pay = r ? (P * r) / (1 - (1 + r) ** -months) : P / months, total = pay * months;
    const cur = /\$/.test(s) ? "$" : "";
    const name = { mortgage: "Mortgage", "home loan": "Mortgage", "house loan": "Mortgage" }[what] || `${what.charAt(0).toUpperCase()}${what.slice(1)}`;
    return mcCard(`${name} payment`, `${mcMoney(pay, cur)} a month`, `${months} payments · ${+rate}% a year · total paid ${mcMoney(total, cur)} · interest ${mcMoney(total - P, cur)}`, pay.toFixed(2));
  }
  const FREQ = { annually: 1, yearly: 1, annual: 1, semiannually: 2, quarterly: 4, monthly: 12, weekly: 52, daily: 365, continuously: 0 };
  if ((m = new RegExp(`^compound interest(?: on| for| of)? ${MC_MONEY},? ${RATE},? ${TERM}(?: compounded (annually|yearly|annual|semiannually|quarterly|monthly|weekly|daily|continuously))?$`).exec(s)) || (m = new RegExp(`^${MC_MONEY} ${RATE},? ${TERM} compounded (annually|yearly|annual|semiannually|quarterly|monthly|weekly|daily|continuously)$`).exec(s))) {
    const [, amt, k, rate, n, unit, fq] = m;
    const P = mcAmt(amt, k), y = /^m/.test(unit) ? +n / 12 : +n, f = fq ? FREQ[fq] : 12, r = +rate / 100;
    if (!(P > 0) || y <= 0 || y > 100) return null;
    const A = f ? P * (1 + r / f) ** (f * y) : P * Math.exp(r * y), cur = /\$/.test(s) ? "$" : "";
    return mcCard("Compound interest", mcMoney(A, cur), `${mcMoney(P, cur)} at ${+rate}% for ${+n} ${unit} compounded ${fq || "monthly"} · interest ${mcMoney(A - P, cur)}`, A.toFixed(2));
  }
  return null;
};

// ----- BMI, running pace, due date -----
const mcBmiCat = (b) => (b < 18.5 ? "Underweight (under 18.5)" : b < 25 ? "Healthy weight (18.5 to 24.9)" : b < 30 ? "Overweight (25 to 29.9)" : "Obesity (30 or more)");
const mcBmi = (s) => {
  const m = /^(?:(?:what is )?my )?(?:bmi|body mass index)(?: for| of| calculator| with)? (.+)$/.exec(s) || /^(.+?) bmi$/.exec(s);
  if (!m) return null;
  let t = ` ${m[1].replace(/,|\band\b/g, " ").replace(/\s+/g, " ").trim()} `, kg, cm, x;
  if ((x = / (\d{2,3}(?:\.\d+)?) ?(?:kg|kgs|kilos?|kilograms?) /.exec(t))) { kg = +x[1]; t = t.replace(x[0], " "); }
  else if ((x = / (\d{2,3}(?:\.\d+)?) ?(?:lb|lbs|pounds?) /.exec(t))) { kg = +x[1] * 0.45359237; t = t.replace(x[0], " "); }
  else if ((x = / (\d{1,2}) ?(?:st|stone) ?(?:(\d{1,2}) ?(?:lb|lbs|pounds?))? /.exec(t))) { kg = (+x[1] * 14 + +(x[2] || 0)) * 0.45359237; t = t.replace(x[0], " "); }
  if ((x = / (\d{2,3}(?:\.\d+)?) ?(?:cm|centimeters?|centimetres?) /.exec(t))) { cm = +x[1]; t = t.replace(x[0], " "); }
  else if ((x = / ([12](?:\.\d{1,2})) ?(?:m|meters?|metres?) /.exec(t))) { cm = +x[1] * 100; t = t.replace(x[0], " "); }
  else if ((x = / ([4-7]) ?(?:'|ft|feet|foot) ?(?:(\d{1,2}(?:\.\d)?) ?(?:"|''|in|inch|inches)?)? /.exec(t))) { cm = (+x[1] * 12 + +(x[2] || 0)) * 2.54; t = t.replace(x[0], " "); }
  if (!kg || !cm || t.trim() || kg < 20 || kg > 350 || cm < 100 || cm > 250) return null;
  const b = kg / (cm / 100) ** 2;
  return mcCard("BMI", fmtNum(Math.round(b * 10) / 10), `${mcBmiCat(b)} · ${fmtNum(Math.round(kg * 10) / 10)} kg, ${fmtNum(Math.round(cm))} cm · weight ÷ height²`, (Math.round(b * 10) / 10).toFixed(1));
};
const MC_RACE = { marathon: 42.195, "half marathon": 21.0975, "half-marathon": 21.0975 };
const mcClock = (t) => { // "1:45:00", "25:00"
  const p = t.split(":").map(Number);
  if (p.some((x) => !Number.isFinite(x)) || p.slice(1).some((x) => x >= 60)) return null;
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : null;
};
const mcMS = (sec) => { sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60, p = (v) => String(v).padStart(2, "0"); return h ? `${h}:${p(m)}:${p(x)}` : `${m}:${p(x)}`; };
const mcPace = (s) => {
  const m = /^(?:running )?pace(?: for| of)?(?: an?)? (.+?) (?:in|at) (.+)$/.exec(s) || /^(.+?) in (.+?) pace$/.exec(s) || /^pace (\S+(?: marathon)?) (\d.+)$/.exec(s);
  if (!m) return null;
  let km, x;
  const d = m[1].replace(/^(?:a|an|the) /, "");
  if (MC_RACE[d]) km = MC_RACE[d];
  else if ((x = /^(\d{1,3}(?:\.\d+)?) ?(k|km|kms|kilometers?|kilometres?|mi|miles?|m|meters?|metres?)$/.exec(d))) km = +x[1] * (/^k/.test(x[2]) ? 1 : /^mi/.test(x[2]) ? 1.609344 : 0.001);
  if (!km || km > 500) return null;
  const sec = /^\d{1,2}:\d{2}(?::\d{2})?$/.test(m[2]) ? mcClock(m[2]) : tmDur(m[2].replace(/\bhrs?\b/g, "hours"));
  if (!sec || sec < 60) return null;
  const perKm = sec / km, perMi = perKm * 1.609344;
  return mcCard("Running pace", `${mcMS(perKm)} per km`, `${mcMS(perMi)} per mile · ${fmtNum(km / (sec / 3600), 3)} km/h · ${fmtNum(km, 6)} km in ${mcMS(sec)}`, `${mcMS(perKm)}/km`);
};
const mcDue = (s, nowMs) => {
  const m = /^(?:pregnancy )?due date(?: calculator)?(?: (?:if|from|for|with|by))?(?: (?:my |the )?(?:last (?:menstrual )?period|lmp)(?: (?:was|on|of|started|date))?)? (.+)$/.exec(s);
  if (!m) return null;
  const now = new Date(nowMs), p = parseDay(m[1].replace(/^(?:on|the|was) /, ""), now);
  if (!p || p.name || isNaN(p.d)) return null;
  const lmp = new Date(p.d.getFullYear(), p.d.getMonth(), p.d.getDate()), due = new Date(lmp.getFullYear(), lmp.getMonth(), lmp.getDate() + 280);
  const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - lmp) / 864e5);
  if (days < -60 || days > 300) return null;
  const along = days >= 0 && days <= 294 ? ` · today ${Math.floor(days / 7)} weeks ${days % 7} days` : "";
  return mcCard("Due date", longDate(due), `40 weeks after the last period began (${longDate(lmp)})${along}`, isoDay(due));
};

// The local calculator words (answer() asks this before the plain sum)
export const moreCalc = (q, nowMs = Date.now()) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!]+$|\.$/, "").replace(/\s+/g, " ");
  if (!s || s.length > 160) return null;
  return mcBases(s) || mcRoman(s) || mcTheory(s) || mcStats(s) || mcMathConst(s) || mcGeo(s) || mcLoan(s) || mcBmi(s) || mcPace(s) || mcDue(s, nowMs);
};

// ----- Physical constants: the words people type -> NIST's own name of the quantity (the value is NIST's, live) -----
// server/05-cst.js reads NIST's CODATA listing (physics.nist.gov/cuu/Constants/Table/allascii.txt) and sends back
// { n, v, u, x } for that name: n NIST's name, v its value as NIST writes it ("6.626 070 15 e-34"), u the unit
// ("J Hz^-1"), x true when exact. Nothing else goes out (only the words are matched here).
const MC_CST = [
  ["speed of light in vacuum", "speed of light|speed of light in (?:a )?vacuum|light speed|c in m/s|speed of light constant"],
  ["Planck constant", "planck(?:'?s)? constant|planck constant h"],
  ["reduced Planck constant", "reduced planck(?:'?s)? constant|h ?bar|dirac constant"],
  ["Newtonian constant of gravitation", "gravitational constant|universal gravitational constant|newton(?:'?s)? (?:gravitational )?constant|big g|newtonian constant of gravitation"],
  ["Avogadro constant", "avogadro(?:'?s)? (?:number|constant)"],
  ["Boltzmann constant", "boltzmann(?:'?s)? constant"],
  ["elementary charge", "elementary charge|charge of (?:an |a |the )?(?:electron|proton)|(?:electron|proton) charge"],
  ["electron mass", "(?:electron mass|mass of (?:an |a |the )?electron)"],
  ["proton mass", "(?:proton mass|mass of (?:a |the )?proton)"],
  ["neutron mass", "(?:neutron mass|mass of (?:a |the )?neutron)"],
  ["molar gas constant", "(?:molar |ideal |universal )?gas constant|r constant"],
  ["fine-structure constant", "fine[ -]structure constant"],
  ["Rydberg constant", "rydberg(?:'?s)? constant"],
  ["Stefan-Boltzmann constant", "stefan[ -]boltzmann constant"],
  ["Faraday constant", "faraday(?:'?s)? constant"],
  ["standard acceleration of gravity", "standard gravity|acceleration (?:due to|of) gravity|gravitational acceleration|standard acceleration of gravity"],
  ["vacuum electric permittivity", "(?:vacuum |electric )?permittivity of (?:free space|(?:a )?vacuum)|vacuum (?:electric )?permittivity|epsilon (?:naught|nought|zero|0)"],
  ["vacuum mag. permeability", "(?:vacuum |magnetic )?permeability of (?:free space|(?:a )?vacuum)|vacuum (?:magnetic )?permeability|mu (?:naught|nought|zero|0)"],
  ["Bohr radius", "bohr radius"],
  ["atomic mass constant", "atomic mass (?:unit|constant)|dalton in kg|unified atomic mass unit"],
];
const MC_CST_RE = MC_CST.map(([n, w]) => [n, new RegExp(`^(?:what(?:'s| is) |whats )?(?:the )?(?:value of (?:the )?)?(?:${w})(?: value| in si units)?$`)]);
export const cstQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/\s+/g, " ");
  if (!s || s.length > 80) return null;
  for (const [n, re] of MC_CST_RE) if (re.test(s)) return { n };
  return null;
};
// "6.626 070 15 e-34" -> "6.62607015 × 10^−34"; "299 792 458" -> "299,792,458"; NIST's "..." (an exact value it cut) kept
const mcNist = (v) => {
  const m = /^(-?[\d ]+(?:\.[\d ]+)?)(\.\.\.)?(?: ?e(-?\d+))?$/.exec(String(v).trim());
  if (!m) return null;
  const mant = m[1].replace(/ /g, ""), [ip, fp] = mant.split(".");
  const head = `${Number(ip).toLocaleString("en-US")}${fp ? `.${fp}` : ""}${m[2] ? "…" : ""}`;
  return m[3] ? `${head} × 10^${m[3].replace("-", MINUS)}` : head;
};
// "m^3 kg^-1 s^-2" -> "m³/(kg·s²)", "J Hz^-1" -> "J/Hz", "mol^-1" -> "1/mol"
const mcUnit = (u) => {
  const up = [], dn = [];
  for (const t of String(u || "").trim().split(/\s+/).filter(Boolean)) {
    const m = /^([A-Za-z]+)(?:\^(-?\d+))?$/.exec(t);
    if (!m) return String(u).trim();
    const k = +(m[2] || 1), b = m[1] === "s" || m[1] === "m" || m[1] === "kg" ? m[1] : m[1];
    (k < 0 ? dn : up).push(`${b}${Math.abs(k) > 1 ? MC_SUP(Math.abs(k)) : ""}`);
  }
  if (!dn.length) return up.join("·");
  return `${up.length ? up.join("·") : "1"}/${dn.length > 1 ? `(${dn.join("·")})` : dn[0]}`;
};
// cq: cstQuery; c: the server's { n, v, u, x } (null = NIST didn't answer: no box)
export const cstAnswer = (cq, c) => {
  if (!cq || !c || c.n !== cq.n || typeof c.v !== "string") return null;
  const v = mcNist(c.v);
  if (!v) return null;
  const u = mcUnit(c.u), name = `${c.n.charAt(0).toUpperCase()}${c.n.slice(1)}`.replace("mag.", "magnetic");
  return { kind: "const", label: name, src: "NIST CODATA", value: `${v}${u ? ` ${u}` : ""}`, detail: c.x ? "Exact (defined value of the SI)" : `Uncertainty ± ${mcNist(c.e) || c.e}${u ? ` ${u}` : ""}`, copy: c.v.replace(/ /g, "").replace("...", "") };
};
