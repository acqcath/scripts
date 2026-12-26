// ----- answers/02-units.js: units incl. cooking, the converter's names and rule line -----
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
  const s = String(q).trim().toLowerCase().replace(/\s+/g, " ").replace(/degrees?\s+/g, "°").replace(/^(how many \S+ (?:in|to)) an? (?=[a-z])/, "$1 1 "); // task 240: "how many ml in a cup"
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

