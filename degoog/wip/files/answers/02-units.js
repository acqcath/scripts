// ----- answers/02-units.js: units incl. cooking, the converter's names and rule line -----
// ----- Units (incl. cooking). Factor = size of one unit in the base unit of its kind. -----
const U = {};
// Converter card names (Round 5 5.1.5): "inches" / "inch" for the head and the "12 inches =" line, from the word list
const longest = (a) => a.reduce((x, y) => (y.length > x.length ? y : x), "");
const unit = (kind, factor, names, show) => {
  const words = names.filter((n) => /^[a-z][a-z ]{2,}$/.test(n));
  const one = longest(words.filter((n) => !/s$/.test(n))) || show || names[0];
  // a plural is a name whose singular is a name too ("mpg us" ends in s but is no plural: task 349's "Mpg us")
  const many = longest(words.filter((n) => (/s$/.test(n) && names.some((x) => x === n.slice(0, -1) || x === n.slice(0, -2) || `${x}s` === n || n.endsWith(" of arc"))) || n === "feet")) || one;
  const u = { kind, factor, show: show || names[0], one, many, names };
  for (const n of names) U[n] = u;
};
// The word the converter card's pickers and redo use for a unit: its short name when that leads back to it ("kN" is
// also knots' "kn", so kilonewtons use "kilonewton")
const ukey = (u) => (U[u.show.toLowerCase()] === u ? u.show.toLowerCase() : u.names[0]);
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
// Task 331: the other families Google converts. Each factor is a definition (SI, NIST SP 811), not a looked-up fact.
// energy (J)
unit("energy", 1, ["j", "joule", "joules"], "J");
unit("energy", 1e3, ["kj", "kilojoule", "kilojoules"], "kJ");
unit("energy", 1e6, ["mj", "megajoule", "megajoules"], "MJ");
unit("energy", 4.184, ["cal", "calorie", "calories", "small calorie"], "cal");
unit("energy", 4184, ["kcal", "kilocalorie", "kilocalories", "food calorie", "food calories"], "kcal");
unit("energy", 3600, ["wh", "watt hour", "watt hours", "watt-hour", "watt-hours"], "Wh");
unit("energy", 3.6e6, ["kwh", "kilowatt hour", "kilowatt hours", "kilowatt-hour", "kilowatt-hours"], "kWh");
unit("energy", 3.6e9, ["mwh", "megawatt hour", "megawatt hours"], "MWh");
unit("energy", 1055.05585262, ["btu", "btus", "british thermal unit", "british thermal units"], "BTU");
unit("energy", 105505585.262, ["therm", "therms"], "therm");
unit("energy", 1.602176634e-19, ["ev", "electronvolt", "electronvolts", "electron volt", "electron volts"], "eV");
unit("energy", 1.3558179483314004, ["ft-lb", "ft lb", "ft-lbf", "ft·lbf", "foot-pound", "foot-pounds", "foot pound", "foot pounds"], "ft·lbf");
// power (W)
unit("power", 1, ["w", "watt", "watts"], "W");
unit("power", 1e3, ["kw", "kilowatt", "kilowatts"], "kW");
unit("power", 1e6, ["megawatt", "megawatts"], "MW");
unit("power", 745.69987158227022, ["hp", "horsepower", "bhp"], "hp");
unit("power", 735.49875, ["ps", "metric horsepower", "metric hp"], "PS");
unit("power", 1055.05585262 / 3600, ["btu/h", "btu/hr", "btuh", "btu per hour"], "BTU/h");
// pressure (Pa)
unit("press", 1, ["pa", "pascal", "pascals"], "Pa");
unit("press", 1e3, ["kpa", "kilopascal", "kilopascals"], "kPa");
unit("press", 1e6, ["mpa", "megapascal", "megapascals"], "MPa");
unit("press", 100, ["hpa", "hectopascal", "hectopascals"], "hPa");
unit("press", 1e5, ["bar", "bars"], "bar");
unit("press", 100, ["mbar", "millibar", "millibars"], "mbar");
unit("press", 6894.757293168361, ["psi", "pounds per square inch"], "psi");
unit("press", 101325, ["atm", "atmosphere", "atmospheres"], "atm");
unit("press", 133.322387415, ["mmhg", "millimeters of mercury"], "mmHg");
unit("press", 3386.389, ["inhg", "inches of mercury"], "inHg");
unit("press", 101325 / 760, ["torr"], "Torr");
// force (N)
unit("force", 1, ["n", "newton", "newtons"], "N");
unit("force", 1e3, ["kilonewton", "kilonewtons"], "kN");
unit("force", 4.4482216152605, ["lbf", "pound-force", "pounds-force", "pound force", "pounds force"], "lbf");
unit("force", 9.80665, ["kgf", "kilogram-force", "kilograms-force", "kilogram force", "kilopond"], "kgf");
unit("force", 1e-5, ["dyn", "dyne", "dynes"], "dyn");
// frequency (Hz)
unit("freq", 1, ["hz", "hertz"], "Hz");
unit("freq", 1e3, ["khz", "kilohertz"], "kHz");
unit("freq", 1e6, ["mhz", "megahertz"], "MHz");
unit("freq", 1e9, ["ghz", "gigahertz"], "GHz");
unit("freq", 1 / 60, ["rpm", "revolutions per minute"], "rpm");
// angle (degrees); "90 degrees" stays an angle unless c/f/k follows (convert() below)
unit("angle", 1, ["deg", "degree", "degrees", "°"], "°");
unit("angle", 180 / Math.PI, ["rad", "radian", "radians"], "rad");
unit("angle", 0.9, ["grad", "grads", "gradian", "gradians", "gon"], "grad");
unit("angle", 1 / 60, ["arcmin", "arcminute", "arcminutes", "minute of arc", "minutes of arc"], "arcmin");
unit("angle", 1 / 3600, ["arcsec", "arcsecond", "arcseconds", "second of arc", "seconds of arc"], "arcsec");
unit("angle", 360, ["turn", "turns", "revolution", "revolutions"], "turn");
// fuel economy (km per litre); L/100 km is the inverse kind (inv), worked out apart in convert()
unit("fuel", 1, ["km/l", "kmpl", "kilometers per liter", "kilometres per litre"], "km/L");
unit("fuel", 1.609344 / 3.785411784, ["mpg", "us mpg", "mpg us", "miles per gallon"], "mpg");
unit("fuel", 1.609344 / 4.54609, ["uk mpg", "mpg uk", "mpg (uk)", "imperial mpg", "mpg imperial"], "mpg (UK)");
unit("fuel", 100, ["l/100km", "l/100 km", "liters per 100 km", "litres per 100 km", "liters per 100 kilometers", "litres per 100 kilometres"], "L/100 km");
U["l/100km"].inv = true;
// data rate (bits per second; "mbps" = megabits, "mb/s" = megabytes, as Google reads them)
unit("rate", 1, ["bps", "bit/s", "bits per second"], "bps");
unit("rate", 1e3, ["kbps", "kbit/s", "kilobits per second"], "kbps");
unit("rate", 1e6, ["mbps", "mbit/s", "megabits per second"], "Mbps");
unit("rate", 1e9, ["gbps", "gbit/s", "gigabits per second"], "Gbps");
unit("rate", 8, ["b/s", "bytes per second"], "B/s");
unit("rate", 8e3, ["kb/s", "kilobytes per second"], "KB/s");
unit("rate", 8e6, ["mb/s", "megabytes per second"], "MB/s");
unit("rate", 8e9, ["gb/s", "gigabytes per second"], "GB/s");
// electric: potential (V), current (A), charge (C), resistance (Ω)
unit("volt", 1, ["v", "volt", "volts"], "V");
unit("volt", 1e-3, ["mv", "millivolt", "millivolts"], "mV");
unit("volt", 1e3, ["kv", "kilovolt", "kilovolts"], "kV");
unit("amp", 1, ["amp", "amps", "ampere", "amperes"], "A");
unit("amp", 1e-3, ["ma", "milliamp", "milliamps", "milliampere", "milliamperes"], "mA");
unit("charge", 1, ["coulomb", "coulombs"], "C");
unit("charge", 3.6, ["mah", "milliamp hour", "milliamp hours", "milliampere hour", "milliampere hours"], "mAh");
unit("charge", 3600, ["ah", "amp hour", "amp hours", "ampere hour", "ampere hours"], "Ah");
unit("ohm", 1, ["ohm", "ohms", "ω"], "Ω");
unit("ohm", 1e3, ["kohm", "kohms", "kiloohm", "kiloohms", "kω"], "kΩ");
unit("ohm", 1e6, ["megaohm", "megaohms", "megohm", "megohms", "mω"], "MΩ");
// light: illuminance (lux)
unit("lux", 1, ["lx", "lux"], "lx");
unit("lux", 10.763910416709722, ["fc", "foot-candle", "foot-candles", "footcandle", "footcandles", "foot candle", "foot candles"], "fc");
// radiation: dose (Sv), absorbed dose (Gy), activity (Bq)
unit("dose", 1, ["sv", "sievert", "sieverts"], "Sv");
unit("dose", 1e-3, ["msv", "millisievert", "millisieverts"], "mSv");
unit("dose", 1e-6, ["µsv", "μsv", "usv", "microsievert", "microsieverts"], "µSv");
unit("dose", 1e-2, ["rem", "rems"], "rem");
unit("dose", 1e-5, ["mrem", "millirem", "millirems"], "mrem");
unit("gray", 1, ["gy", "gray", "grays"], "Gy");
unit("gray", 1e-3, ["mgy", "milligray", "milligrays"], "mGy");
unit("activ", 1, ["bq", "becquerel", "becquerels"], "Bq");
unit("activ", 3.7e10, ["ci", "curie", "curies"], "Ci");
unit("activ", 3.7e7, ["mci", "millicurie", "millicuries"], "mCi");
// Fun units (Google's): sizes by definition or rulebook. Football field = the 100-yard playing field; Olympic pool =
// FINA's minimum 50 × 25 × 2 m; cricket pitch = 22 yards; smoot = Oliver Smoot's 5 ft 7 in.
unit("len", 42195, ["marathon", "marathons"], "marathon");
unit("len", 21097.5, ["half marathon", "half marathons"], "half marathon");
unit("len", 91.44, ["football field", "football fields", "american football field", "american football fields"], "football field");
unit("len", 20.1168, ["cricket pitch", "cricket pitches"], "cricket pitch");
unit("len", 1.7018, ["smoot", "smoots"], "smoot");
unit("vol", 2.5e6, ["olympic pool", "olympic pools", "olympic swimming pool", "olympic swimming pools", "olympic-size pool", "olympic-size swimming pool"], "Olympic pool");
// counts ("a dozen" = 12)
unit("count", 1, ["units", "unit", "items", "item"], "units");
unit("count", 2, ["pair", "pairs"], "pair");
unit("count", 12, ["dozen", "dozens"], "dozen");
unit("count", 13, ["baker's dozen", "bakers dozen", "baker’s dozen"], "baker's dozen");
unit("count", 20, ["score", "scores"], "score");
unit("count", 144, ["gross"], "gross");
unit("count", 1728, ["great gross"], "great gross");
unit("count", 1e100, ["googol", "googols"], "googol");
// temperature: handled apart (offsets)
const TEMP = { c: "C", "°c": "C", celsius: "C", f: "F", "°f": "F", fahrenheit: "F", k: "K", kelvin: "K", kelvins: "K" };
const toK = (v, u) => (u === "C" ? v + 273.15 : u === "F" ? (v - 32) * 5 / 9 + 273.15 : v);
const fromK = (k, u) => (u === "C" ? k - 273.15 : u === "F" ? (k - 273.15) * 9 / 5 + 32 : k);
// Cooking: grams in one US cup (King Arthur's ingredient weight chart values for the common ones)
const CUP_G = { flour: 120, "all-purpose flour": 120, "all purpose flour": 120, "bread flour": 120, sugar: 198, "granulated sugar": 198, "white sugar": 198, "brown sugar": 213, "powdered sugar": 113, "icing sugar": 113, butter: 227, water: 236.6, milk: 227, rice: 191, oats: 89, "rolled oats": 89, honey: 336, "maple syrup": 312, oil: 198, "vegetable oil": 198, "olive oil": 200, cocoa: 84, "cocoa powder": 84, salt: 288, "chocolate chips": 170, yogurt: 227, cornstarch: 112 };
const unitShow = (u, v) => {
  const one = Math.abs(v) === 1;
  const n = { in: "in", ft: "ft", cup: one ? "cup" : "cups", tsp: "tsp", tbsp: "tbsp", "fl oz": "fl oz", pt: one ? "pint" : "pints", qt: one ? "quart" : "quarts", gal: one ? "gallon" : "gallons", day: one ? "day" : "days", week: one ? "week" : "weeks", year: one ? "year" : "years", acre: one ? "acre" : "acres", knot: one ? "knot" : "knots", stone: "st" }[u.show];
  return u.show === "units" ? "" : n || u.show; // counts: "a dozen" = "12", not "12 units"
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
const cvRule = (a, b) => {
  // Task 331: fuel economy across the inverse kind: "L/100 km = 235.215 ÷ mpg"
  if (!!a.inv !== !!b.inv) return `${b.show} = ${fmtNum(a.inv ? a.factor / b.factor : b.factor / a.factor, 6)} ÷ ${a.show}`;
  return `${withU("1", a, 1)} = ${withU(fmtNum(a.factor / b.factor, 6), b, a.factor / b.factor)}`;
};
// A number with its unit: "12 in", "90°" (no space before a degree sign), "12" (counts)
const withU = (n, u, v) => { const t = unitShow(u, v); return !t ? n : t === "°" ? `${n}°` : `${n} ${t}`; };
const unitVal = (r, u, sig) => withU(fmtNum(r, sig), u, r);
// The units a converter's pickers offer: the same kind (cooking: volume and mass), one entry per unit
export const cvUnits = (kind) => {
  if (kind === "temp") return ["C", "F", "K"].map((k) => ({ k: k.toLowerCase(), n: TEMP_FULL[k][2] }));
  const seen = new Set(), out = [];
  for (const u of Object.values(U)) if ((kind === "cook" ? u.kind === "vol" || u.kind === "mass" : u.kind === kind) && !seen.has(u)) { seen.add(u); out.push({ k: ukey(u), n: cap1(u.many) }); }
  return out;
};
export const convert = (q) => {
  // "degrees" is a temperature only before c/f/k ("350 degrees f"); "90 degrees in radians" is an angle (task 331)
  let s = String(q).trim().toLowerCase().replace(/\s+/g, " ").replace(/’/g, "'").replace(/degrees?\s+(?=(?:c|f|k|celsius|fahrenheit|kelvins?)\b)/g, "°").replace(/^(how many \S+ (?:in|to)) an? (?=[a-z])/, "$1 1 "); // task 240: "how many ml in a cup"
  // Task 331: a unit without an amount is one of it: "marathon in km", "an olympic pool in liters", "a dozen"
  let bare = false;
  if (!/^(?:convert |how many |[\d.-])/.test(s)) { const t = s.replace(/^(?:what is |what's |how much is |how many is )?(?:an? |one )?/, "1 "); if (t !== s) bare = true; s = t; }
  const m = UNIT_RE.exec(s);
  if (!m) return null;
  const v = num(m[2]);
  let from = m[3], to = m[5] || m[1], ing = m[4];
  if (!to && bare && U[from] && U[from].kind === "count" && U[from].factor > 2 && /^(?:what is |what's |how much is |how many is )?(?:an? |one )/.test(String(q).trim().toLowerCase())) to = "units"; // "a dozen" alone = 12
  if (!to) return null; // "5 km" alone: not asked
  if (TEMP[from] && TEMP[to]) {
    const a = TEMP[from], b = TEMP[to];
    if (a === b) return null;
    const r = fromK(toK(v, a), b);
    if (b === "K" && r < 0) return null;
    const value = `${fmtNum(r, 4)}${a === "K" || b === "K" ? NBSP : ""}${b === "K" ? "K" : `°${b}`}`;
    return { kind: "unit", label: "Unit converter", value, detail: `${exact(v)}${a === "K" ? " K" : ` °${a}`} = ${exact(r)}${b === "K" ? " K" : ` °${b}`}`, copy: plain(r),
      cv: { head: "Unit converter", n: plain(v), lead: TEMP_FULL[a][Math.abs(v) === 1 ? 0 : 1], value, rule: TEMP_RULE[a + b], from: a.toLowerCase(), to: b.toLowerCase(), set: "temp", src: "" } };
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
      cv: { head: "Cooking", n: plain(v), lead: `${Math.abs(v) === 1 ? a.one : a.many} of ${ing}`, value, rule: `1 cup ≈ ${g} g`, from: ukey(a), to: ukey(b), ing, set: "cook", src: "" } };
  }
  if (a === b) return null;
  // Fuel economy: L/100 km is the inverse of km/L, so the sum goes through km per litre (task 331)
  const base = a.inv ? (v ? a.factor / v : NaN) : v * a.factor, r = b.inv ? b.factor / base : base / b.factor;
  if (!Number.isFinite(r)) return null;
  const value = unitVal(r, b, 6);
  return { kind: "unit", label: "Unit converter", value, detail: `${withU(exact(v), a, v)} = ${withU(exact(r), b, r)}`, copy: plain(r),
    cv: { head: "Unit converter", n: plain(v), lead: Math.abs(v) === 1 ? a.one : a.many, value, rule: cvRule(a, b), from: ukey(a), to: ukey(b), set: a.kind, src: "" } };
};


// ----- Task 331: oven gas marks, paper sizes, tire sizes: worked out from their definitions, nothing stored -----
// Gas mark n (1-10) = 250 °F + 25 °F × n; ½ = 250 °F, ¼ = 225 °F (the British standard's scale). A temperature
// gets the nearest mark; a mark gets its °F and °C.
const GAS_T = "°c|°f|c|f|celsius|fahrenheit|degrees c|degrees f|degrees celsius|degrees fahrenheit";
const GAS_TO = new RegExp(`^(${NUM}) ?(${GAS_T}) (?:in|to|as|into|=) gas(?: mark)? ?\\??$`);
const GAS_FROM = new RegExp(`^gas(?: mark)? ?(\\d{1,2}|1/4|1/2|¼|½) (?:in|to|as|into|=) (${GAS_T}) ?\\??$`);
const gasMark = (f) => (f < 212 || f > 537.5 ? "" : f < 237.5 ? "¼" : f < 262.5 ? "½" : String(Math.round((f - 250) / 25)));
export const ovenGas = (q) => {
  const s = String(q).trim().toLowerCase().replace(/\s+/g, " ");
  let m = GAS_TO.exec(s);
  if (m) {
    const c = /c/.test(m[2].replace(/^degrees /, "")), v = num(m[1]), f = c ? v * 9 / 5 + 32 : v, g = gasMark(f);
    if (!g) return null;
    return { kind: "unit", label: "Oven temperature", value: `Gas mark ${g}`, detail: `${exact(v)} °${c ? "C" : "F"}${c ? ` = ${fmtNum(f, 4)} °F` : ""} · gas mark n = 250 °F + 25 °F × n`, copy: g };
  }
  m = GAS_FROM.exec(s);
  if (!m) return null;
  const g = { "1/4": 0.25, "¼": 0.25, "1/2": 0.5, "½": 0.5 }[m[1]] ?? Number(m[1]);
  if (!(g > 0 && g <= 10)) return null;
  const f = g < 1 ? 200 + 100 * g : 250 + 25 * g, cel = (f - 32) * 5 / 9, toC = /c/.test(m[2].replace(/^degrees /, ""));
  const value = toC ? `${Math.round(cel)} °C` : `${f} °F`;
  return { kind: "unit", label: "Oven temperature", value, detail: `Gas mark ${m[1].replace("1/4", "¼").replace("1/2", "½")} = ${f} °F = ${fmtNum(cel, 4)} °C`, copy: value.replace(/ °[CF]$/, "") };
};
// Paper: ISO 216 A/B and ISO 269 C sizes from the rule (n = 0 has the given area, each next size halves the long side,
// rounded down to the mm), and the US sizes by their inch definitions
const ISO0 = { a: [841, 1189], b: [1000, 1414], c: [917, 1297] };
const US_PAPER = { letter: [8.5, 11, "US Letter"], "us letter": [8.5, 11, "US Letter"], legal: [8.5, 14, "US Legal"], "us legal": [8.5, 14, "US Legal"], tabloid: [11, 17, "Tabloid"], ledger: [11, 17, "Ledger"], "half letter": [5.5, 8.5, "Half Letter"], executive: [7.25, 10.5, "Executive"] };
const PAPER_RE = /^(?:(?:what is |what's )?(?:the )?)?(?:([abc])(\d{1,2})|(us letter|us legal|letter|legal|tabloid|ledger|half letter|executive))(?: paper)?(?: size| dimensions)?(?: paper)?\s+(?:in|to|into)\s+(mm|millimeters|millimetres|cm|centimeters|centimetres|in|inch|inches)\s*\??$/;
export const paperSize = (q) => {
  const m = PAPER_RE.exec(String(q).trim().toLowerCase().replace(/\s+/g, " "));
  if (!m) return null;
  let wmm, hmm, name, src;
  if (m[1]) {
    const n = Number(m[2]);
    if (n > 10) return null;
    [wmm, hmm] = ISO0[m[1]];
    for (let i = 0; i < n; i++) [wmm, hmm] = [Math.floor(hmm / 2), wmm];
    name = `${m[1].toUpperCase()}${n}`; src = m[1] === "c" ? "ISO 269" : "ISO 216";
  } else {
    const p = US_PAPER[m[3]];
    wmm = p[0] * 25.4; hmm = p[1] * 25.4; name = p[2]; src = `${p[0]} × ${p[1]} in`;
  }
  const to = m[4].startsWith("mm") || m[4].startsWith("milli") ? "mm" : m[4].startsWith("c") ? "cm" : "in";
  const f = (x) => (to === "mm" ? fmtNum(x, 5) : to === "cm" ? fmtNum(x / 10, 4) : fmtNum(Math.round((x / 25.4) * 100) / 100, 5));
  const value = `${f(wmm)} × ${f(hmm)} ${to}`;
  return { kind: "unit", label: `Paper size · ${name}`, value, detail: m[1] ? `${name} = ${wmm} × ${hmm} mm · ${src}` : `${name} = ${src} = ${fmtNum(wmm, 5)} × ${fmtNum(hmm, 5)} mm`, copy: value };
};
// Tire size "225/45R17": width mm / sidewall as % of width / rim inches -> overall diameter = rim + 2 sidewalls
const TIRE_RE = /^(?:p|lt)?(\d{3})\/(\d{2})\s*-?z?r\s*-?(\d{2}(?:\.5)?)(?:\s+\d{2,3}[a-z])?(?:\s+tires?)?(?:\s+(?:tire\s+)?(?:size|diameter|height|dimensions))?\s+(?:in|to|into)\s+(inches|inch|in|mm|millimeters|cm)\s*\??$/;
export const tireSize = (q) => {
  const m = TIRE_RE.exec(String(q).trim().toLowerCase().replace(/\s+/g, " "));
  if (!m) return null;
  const w = Number(m[1]), ar = Number(m[2]), rim = Number(m[3]);
  if (w < 100 || w > 400 || ar < 20 || ar > 95 || rim < 10 || rim > 30) return null;
  const side = (w * ar) / 100, dia = rim * 25.4 + 2 * side;
  const inch = m[4].startsWith("in"), cm = m[4] === "cm";
  const L = (mm) => (inch ? `${(mm / 25.4).toFixed(2)} in` : cm ? `${fmtNum(mm / 10, 4)} cm` : `${fmtNum(mm, 4)} mm`);
  const name = `${w}/${ar}R${m[3]}`;
  return { kind: "unit", label: `Tire size · ${name}`, value: `${L(dia)} tall`, detail: `Diameter ${L(dia)} · width ${L(w)} · sidewall ${L(side)} · rim ${L(rim * 25.4)} · circumference ${L(dia * Math.PI)}`, copy: L(dia).replace(/ \w+$/, "") };
};
