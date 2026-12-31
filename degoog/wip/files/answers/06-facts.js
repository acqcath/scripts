// ----- answers/06-facts.js: versions and support (endoflife.date), facts from Wikidata -----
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
const dayText = (d, now) => relDate(`${d}T12:00:00`, now); // core's one day formatter (U6)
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
    return { kind: "version", label: `Latest ${e.name}`, value: String(v), say: `${e.name} ${v}`, detail: [rel && `Released ${rel}`, ended(c) ? "no longer supported" : isDate(c.eol) ? `supported until ${dayText(c.eol, now)}` : "supported"].filter(Boolean).join(" · "), copy: String(v), src: "endoflife.date" };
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
// Task 334 (Alex 2026-12-29, "first seven groups"): more facts, each looked up live at a named source when searched
// (Wikidata's current claim; PubChem for molar mass; NASA for moon counts), no fact tables here; source down = no box.
// Look-ups by a code or number ("dial code 44", "airport code jfk", "element 26"): the server finds the item holding it.
const WD_MORE = [
  [/^(?:what is the )?capital (?:city )?of (.+)$/, "capital"], [/^(?:what is the )?currency (?:of|in|used in) (.+)$/, "currency"],
  [/^(?:who is (?:the )?)?(?:current )?president of (.+)$/, "president"], [/^(?:who is (?:the )?)?(?:current )?prime minister of (.+)$/, "pm"],
  [/^(?:what is the )?(?:total )?area of (.+)$/, "area"], [/^(?:what )?(?:are the |is the )?(?:official )?languages? (?:of|spoken in) (.+)$/, "languages"],
  [/^(?:who (?:is the )?)?director of (.+)$/, "director"], [/^who directed (.+)$/, "director"],
  [/^(?:what is the )?(?:runtime|run time|running time) of (.+)$/, "runtime"],
  [/^how long is (?:the )?(?!a |an |it |my |your )([a-z]+(?: [a-z]+){0,2})$/, "length"], [/^(?:what is the )?length of (?:the )?(.+)$/, "length"],
  [/^(?:what is the )?(latitude|longitude|coordinates|gps coordinates) of (.+)$/, "coords"],
  [/^(?:what is the )?(?:iso )?country code (?:of |for )?(.+)$/, "ccode"], [/^(?:what is the )?iso (?:language )?code (?:of |for )(.+)$/, "iso"],
  [/^(?:what is the )?(?:dial(?:ing)?|calling|phone) code (?:of |for )?(.+)$/, "callcode"],
  [/^(?:what is the )?(?:chemical )?symbol (?:of|for) (.+)$/, "symbol"], [/^(?:what is the )?atomic (?:mass|weight) of (.+)$/, "amass"],
  [/^(?:what is the )?atomic number of (.+)$/, "anum"], [/^(?:what is the )?mass of (.+)$/, "mass"],
  [/^(?:what is the )?(?:molar mass|molecular weight|molecular mass|molar weight) of (.+)$/, "molar"],
  [/^(?:how many )?moons (?:of|does) (.+?)(?: have)?$/, "moons"], [/^how many moons does (.+?) have$/, "moons"],
];
const WD_NOT = /(?:^|\s)(?:my|i|me|your|you|our|we|this|that|it|a|an)(?:\s|$)/;
export const wdQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[?!.]+$/, "");
  let m = /^(?:what is the )?(?:distance|how far is it|how far) (?:between |from )?(?:the )?earth (?:and|to|from) (?:the )?([a-z]+)$/.exec(s) || /^how far (?:away )?is (?:the )?([a-z]+) from (?:the )?earth$/.exec(s);
  if (m && m[1] !== "earth") return { fact: "fromearth", s: m[1] };
  if ((m = /^(?:what (?:country|place) (?:is|has) )?(?:(?:international )?(?:dial(?:ing)?|calling|phone|country) code )?\+(\d{1,4})$/.exec(s) || /^(?:(?:international )?(?:dial(?:ing)?|calling|phone|country) code) \+?(\d{1,4})$/.exec(s))) return { fact: "dial", s: m[1] };
  if ((m = /^(?:airport|iata|iata airport) code (?:for )?([a-z]{3})$/.exec(s) || /^([a-z]{3}) (?:airport code|iata code)$/.exec(s))) return { fact: "iata", s: m[1].toUpperCase() };
  if ((m = /^(?:element|element number|atomic number) (\d{1,3})$/.exec(s)) && +m[1] >= 1 && +m[1] <= 140) return { fact: "elemn", s: String(+m[1]) };
  if ((m = /^(?:what is (?:the )?)?(\.[a-z]{2,3})(?: (?:domain|tld|top level domain|top-level domain))?$/.exec(s) || /^(?:domain|tld) (\.[a-z]{2,3})$/.exec(s))) return { fact: "tld", s: m[1] };
  for (const [re, fact] of WD_MORE) {
    if (!(m = re.exec(s))) continue;
    const subj = m[m.length - 1].replace(/^the /, "").trim(), sub = fact === "coords" ? m[1].replace("gps ", "") : undefined;
    if (WD_NOT.test(subj) || subj.length < 2 || subj.split(" ").length > (fact === "molar" ? 3 : 5) || /\d/.test(subj) && fact !== "molar") return null;
    if (fact === "molar" && !/^[a-z0-9() -]+$/.test(subj)) return null;
    return sub ? { fact, s: subj, sub } : { fact, s: subj };
  }
  m = /^(?:distance|how far is it|how far) (?:between|from) (.+?) (?:and|to) (.+)$/.exec(s) || /^how far is (.+?) from (.+)$/.exec(s);
  if (m) return { fact: "distance", s: m[1].replace(/^the /, ""), s2: m[2].replace(/^the /, "") };
  for (const [re, fact] of WD_RULES) if ((m = re.exec(s))) { const subj = m[1].replace(/^the /, "").trim(); if (/(?:^|\s)(?:my|i|me|your|you|our|we)(?:\s|$)|^(?:too|this|that|it)(?:\s|$)/.test(subj)) return null; /* task 240: "how old is my house" */ if (subj.length >= 2 && subj.split(" ").length <= 6) return { fact, s: subj }; }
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
    return { kind: "fact", label: `${who} · age`, value: `${age} years`, detail: `born ${wdDay(v.time, v.prec)}${desc.replace(/\s*\((?:born|b\.) [^()]*\)/, "")}`, copy: String(age), src }; // task 354: Wikidata's "(born 1989)" once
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
    return { kind: "fact", label: `${who} to ${b.label} · straight line`, value: `${fmtNum(km, 3)} km`, detail: `${Math.round(mi).toLocaleString("en-US")} mi`, copy: `${Math.round(km)} km`, src };
  }
  return wdMore(w, d, who, desc, d.src || src);
};
// ----- Task 334: the newer facts (server/03-data wdFor: d.v = the asked property's current values, d.x = a few more) -----
// Units by Wikidata item: [kind, factor to the base unit] (km², km, kg, minutes, u = dalton)
const WD_U = { Q712226: ["area", 1], Q232291: ["area", 2.589988110336], Q35852: ["area", 0.01], Q25343: ["area", 1e-6], Q828224: ["len", 1], Q11573: ["len", 0.001], Q253276: ["len", 1.609344], Q11570: ["kg", 1], Q41803: ["kg", 0.001], Q613726: ["kg", 1e21], Q11574: ["min", 1 / 60], Q7727: ["min", 1], Q25235: ["min", 60], Q483261: ["u", 1], Q4859: ["u", 1], "g/mol": ["gmol", 1] };
const wdQty = (vs, kind) => { for (const v of vs || []) { const u = v && WD_U[v.unit], a = v ? Number(v.amount) : NaN; if (u && u[0] === kind && Number.isFinite(a) && a > 0) return a * u[1]; } return null; };
const big = (x) => (x >= 1e15 ? fmtNum(x, 4).replace(/\^(−?\d+)/, (_, e) => [...e].map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"["0123456789".indexOf(c)] || "⁻").join("")) : x >= 1e6 && x < 1e15 ? `${fmtNum(x / 10 ** (3 * Math.floor(Math.log10(x) / 3)), 4)} ${["million", "billion", "trillion"][Math.floor(Math.log10(x) / 3) - 2]}` : fmtNum(x, 6));
const deg = (x, pos, neg) => `${fmtNum(Math.abs(x), 6)}° ${x >= 0 ? pos : neg}`;
const names = (vs, n) => (vs || []).map((v) => v && v.label).filter(Boolean).slice(0, n);
const wdMore = (w, d, who0, desc, src) => {
  const who = who0.charAt(0).toUpperCase() + who0.slice(1);
  const v = d.v[0], x = d.x || {}, one = (k, label, value, detail, copy) => ({ kind: "fact", label: `${who} · ${label}`, value, detail: detail || desc.slice(3), copy: copy || value, src });
  switch (w.fact) {
    case "capital": case "currency": case "president": case "pm": {
      if (!v.label) return null;
      return one(0, { capital: "capital", currency: "currency", president: "head of state", pm: "head of government" }[w.fact], v.label, d.v.length > 1 ? `also ${names(d.v.slice(1), 3).join(", ")}` : "");
    }
    case "languages": case "director": {
      const ns = names(d.v, w.fact === "director" ? 3 : 6);
      if (!ns.length) return null;
      return one(0, w.fact === "director" ? (ns.length > 1 ? "directors" : "director") : (ns.length > 1 ? "official languages" : "official language"), ns.join(", "));
    }
    case "area": { const a = wdQty(d.v, "area"); return a ? one(0, "area", `${fmtNum(a, 6)} km²`, `${fmtNum(a / 2.589988110336, 6)} sq mi${desc}`, `${plain(a)} km²`) : null; }
    case "length": { const a = wdQty(d.v, "len"); return a ? one(0, "length", `${fmtNum(a, 6)} km`, `${fmtNum(a / 1.609344, 6)} mi${desc}`, `${plain(a)} km`) : null; }
    case "runtime": { const a = wdQty(d.v, "min"); if (!a) return null; const h = Math.floor(Math.round(a) / 60), mn = Math.round(a) % 60; return one(0, "runtime", h ? `${h} h ${mn} min` : `${mn} min`, `${Math.round(a)} minutes${desc}`, `${Math.round(a)} min`); }
    case "coords": {
      if (!Number.isFinite(v.lat) || !Number.isFinite(v.lon)) return null;
      const la = deg(v.lat, "N", "S"), lo = deg(v.lon, "E", "W");
      if (w.sub === "latitude") return one(0, "latitude", la, `longitude ${lo}${desc}`);
      if (w.sub === "longitude") return one(0, "longitude", lo, `latitude ${la}${desc}`);
      return one(0, "coordinates", `${la}, ${lo}`, desc.slice(3), `${v.lat}, ${v.lon}`);
    }
    case "ccode": case "callcode": case "iso": {
      if (typeof v !== "string") return null;
      const more = [x.P298 && `ISO alpha-3 ${x.P298}`, x.P220 && `ISO 639-3 ${x.P220}`, x.P297 && `ISO ${x.P297}`, w.fact !== "callcode" && x.P474 && `calling code ${x.P474}`, x.P78 && `domain ${x.P78}`].filter(Boolean);
      return one(0, w.fact === "callcode" ? "calling code" : d.p === "P218" ? "ISO 639-1 code" : "ISO country code", v, more.join(" · ") || desc.slice(3));
    }
    case "dial": case "iata": case "elemn": case "tld": {
      if (!v.label) return null;
      const what = { dial: `Calling code +${w.s}`, iata: `Airport code ${w.s}`, elemn: `Element ${w.s}`, tld: `Domain ${w.s}` }[w.fact];
      const more = [x.P246 && `symbol ${x.P246}`, x.P2067 && wdQty([x.P2067], "u") && `atomic mass ${fmtNum(wdQty([x.P2067], "u"), 8)} u`, w.fact !== "elemn" && (v.desc || d.desc)].filter(Boolean);
      const val = w.fact === "elemn" ? v.label.charAt(0).toUpperCase() + v.label.slice(1) : v.label;
      return { kind: "fact", label: what, value: val, detail: more.join(" · "), copy: val, src };
    }
    case "symbol": case "amass": case "anum": {
      const sym = w.fact === "symbol" ? v : x.P246, am = wdQty(w.fact === "amass" ? d.v : [x.P2067], "u"), an = w.fact === "anum" ? Number(v.amount) : x.P1086 ? Number(x.P1086.amount) : NaN;
      const head = w.fact === "symbol" ? sym : w.fact === "amass" ? (am ? `${fmtNum(am, 8)} u` : "") : Number.isFinite(an) ? String(an) : "";
      if (!head || typeof head !== "string") return null;
      const more = [w.fact !== "symbol" && typeof sym === "string" && `symbol ${sym}`, w.fact !== "anum" && Number.isFinite(an) && `atomic number ${an}`, w.fact !== "amass" && am && `atomic mass ${fmtNum(am, 8)} u`].filter(Boolean);
      return one(0, { symbol: "symbol", amass: "atomic mass", anum: "atomic number" }[w.fact], head, more.join(" · "));
    }
    case "mass": {
      const kg = wdQty(d.v, "kg"), u = wdQty(d.v, "u");
      if (u && !kg) return one(0, "atomic mass", `${fmtNum(u, 8)} u`);
      return kg ? one(0, "mass", `${big(kg)} kg`, desc.slice(3), `${kg} kg`) : null;
    }
    case "fromearth": {
      const ks = d.v.map((q) => wdQty([q], "len")).filter(Boolean).sort((a, b) => a - b);
      if (!ks.length) return null;
      const lo = ks[0], hi = ks[ks.length - 1], mi = (k) => big(k / 1.609344);
      return { kind: "fact", label: `${who} · distance from Earth`, value: lo === hi ? `${big(lo)} km` : `${big(lo)} to ${big(hi)} km`, detail: lo === hi ? `${mi(lo)} mi` : `closest to farthest · ${mi(lo)} to ${mi(hi)} mi`, copy: `${lo === hi ? plain(lo) : `${plain(lo)}-${plain(hi)}`} km`, src };
    }
    case "molar": {
      const g = wdQty(d.v, "gmol");
      return g ? one(0, "molar mass", `${fmtNum(g, 8)} g/mol`, [v.f && `formula ${v.f}`, desc.slice(3)].filter(Boolean).join(" · ")) : null;
    }
    case "moons": return v.n ? one(0, "moons", v.n, d.desc || "") : null;
  }
  return null;
};

