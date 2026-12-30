// ----- answers/08-kp-glance.js: knowledge panel (which searches, does it agree), glance card, compare, songs -----
// ----- Knowledge panel (spec 3): which searches ask for one, and whether the results back it up -----
// Short name-like searches only: no question, task, shopping or command words (those want results or an answer)
const KP_NOT = /^(?:how|what|whats|why|when|where|who|whos|which|is|are|was|do|does|did|can|could|should|will|define|weather|time|best|top|cheap|buy|download|install|watch|play|login|log|sign|free|near|latest|new)\b|\b(?:vs|versus|or|near me|review|reviews|price|prices|deal|deals|stock|tutorial|login|error|errors|support|setup|fix|not working|lyrics|meaning|tickets|hours|menu|coupon|codes?|app|apk|wallpaper|jobs|careers|salary|today|tonight|score|schedule|news|recipe|pdf|reddit)\b/i;
// "X specs", "X price", "X release date"… ask for the panel about X (a product's panel has those facts)
const KP_ASK = / (?:specs|spec sheet|specifications|tech specs|price|msrp|launch price|release date|discontinued|end of production|lyrics|song lyrics|song meaning|chords|guitar chords)$/i;
// A song's words or chords asked for: the song itself has the card (v172 ⚑ "song info" in the top box)
export const kpSongAsk = (q) => / (?:lyrics|song lyrics|song meaning|chords|guitar chords)$/i.test(String(q || "").trim());
// Model numbers (ps5, s24, m1, rtx4090, a7iv) are names; other letter-digit words (tracking numbers, code) aren't
const KP_MODEL = /^\p{L}{1,4}\d{1,5}\p{L}{0,3}$/u;
// Task 274: a place asked about by its size ("population of portugal", "whats the population of canada", "how big is
// texas", "portugal population") is the place: the card's name is the place alone. And a site word ("toaster ovens
// wikipedia", "wikipedia toaster ovens") is where to look, not part of the name (task 270).
const KP_PLACE_ASK = [/^(?:what(?:'?s| is| are) )?(?:the )?(?:total )?(?:population|area|land area) (?:of|in) (?:the )?(.+)$/i, /^how (?:big|large) is (?:the )?(.+)$/i, /^how many people (?:live|are) in (?:the )?(.+)$/i, /^(.+?) population$/i];
const KP_WIKI = /^(?:wikipedia|wiki) (?=\S)|(?<=\S) (?:on |in |from )?(?:wikipedia|wiki)$/i;
export const kpQuery = (q) => {
  let s = String(q || "").trim().replace(/\s+/g, " ").replace(/[?!.]+$/, "").replace(KP_WIKI, "").replace(KP_ASK, "");
  for (const re of KP_PLACE_ASK) { const m = re.exec(s); if (m) { s = m[1]; break; } }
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
  // task 213: results about a place (Iceland, Kyoto) say what it is by travel talk, seldom by its description's words
  if (kp.type === "place") for (const w of meanWords("travel visit tourism tourist guide hotels flights attractions population capital")) if (!skip.has(w)) own.add(w);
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
const kpWords0 = txtWords;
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

// ----- Glance card (v104, the mockup the user approved): name, a muted what-it-is line, a few decision facts, one
// action + the source. GLANCE_ROWS is that layout's fact slots (4-5 rows in all), not a cutoff on worth.
export const GLANCE_ROWS = 4; // v140: a song's artist, album, year and length
// v220 (NEXT task 21, Alex 2026-12-07: "i dont want random snippet info every time i want the same info for every
// search"; SPEC.md The card): every card of a kind shows the SAME fields in the SAME order, whatever the
// search's wording and whichever source filled it (Wikidata/Wikipedia, the pages' JSON-LD, GitHub/npm/PyPI, or the
// PC's model for a search no structured source covers). A field with no value is simply not a row (never a gap).
// Keys: the kinds server/03 KP_TYPES (Wikidata), qvFrom (JSON-LD) and the model (GLANCE_SYS) name; the labels are the
// row labels. A fact whose key isn't one of its kind's fields (or an alias of one) never shows.
export const CARD_KINDS = {
  // v231 (task 41, SPEC.md The card + task 41(c)): one label per meaning everywhere (Length for every duration,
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
// v282 (task 42; SPEC.md The card, Alex: "the same exact card no priority in order. simply highlighted clenly"): the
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
const glWords = (t) => txtWords(t).join(" ");
export const GLANCE_SHORT = 22; // a value this long or shorter fits half the PC card next to its label
export const glanceExtra = (i) => i >= GLANCE_ROWS; // the rows past the one-column height: CSS hides them there (.ct-gl-x), shows them in 2 columns
export const glanceTwo = (facts) => Array.isArray(facts) && facts.length > GLANCE_ROWS && facts.every((f) => String(f.v).length <= GLANCE_SHORT && String(f.k).length <= 16);
export const glanceClean = (g) => {
  if (!g || !Array.isArray(g.facts)) return g;
  const line = ` ${glWords(`${g.name || ""} ${g.what || ""}`)} `;
  const facts = g.facts.filter((f) => { const v = glWords(f && f.v); return !(v.length >= 3 && /\p{L}/u.test(v) && line.includes(` ${v} `)); }).slice(0, GLANCE_ROWS * 2);
  return facts.length === g.facts.length && facts.every((f, i) => f === g.facts[i]) ? g : { ...g, facts };
};
// task 165 (SPEC.md When it shows, Alex: "if the snippets are terrible then it should be ai ... proactive stuff to make
// sure the snippet is just good"): a card that is about the right thing (kpAgree / namesIt) is drawn only when it is
// also GOOD; else the AI answer keeps the box. Decided from the card's data and the search alone, in the pass that
// draws (page/10 kpPass / productPass, server smCard), so nothing swaps later. Two checks:
// (2) it holds what the search asks for: a search naming a field (CARD_ASK: "price", "how tall", "hours"...) needs
//     that field on the card (a row, or a spare fact it carries: g.more). The card's own name and what-it-is words are
//     taken out of the search first ("The Price Is Right", "Ice Age", "Thriller album" ask nothing).
// (3) it holds what people look its kind up for (CARD_MUST: every group needs one of its fields), whatever is easy to
//     fill: a product without its price, a business without its hours and address is not worth the box.
// Counted on the card's facts before glanceClean (a value the name line already says is still on the card).
// A kind with no entry (repo / package / paper cards) gets only check (2).
export const CARD_MUST = {
  person: [["Born"]], place: [["Population"]], company: [["Headquarters", "CEO"]], structure: [["Location"]],
  film: [["Released"], ["Director", "Length", "Ratings"]], show: [["First aired"], ["Network", "Seasons"]],
  song: [["Artist"]], album: [["Artist"], ["Released"]], book: [["Author"]], game: [["Released"], ["Platforms", "Made by"]],
  band: [["Origin", "Genre"]], software: [["Runs on", "Latest version", "Price"]], medication: [["Used for"]],
  product: [["Price"]], recipe: [["Total time"]], business: [["Hours"], ["Address"]],
};
// search words -> the fields that answer them (any one). A field no card carries ("Net worth") = always the AI.
const CARD_ASK = [
  [/ (?:price|prices|cost|costs|how much|msrp) /, ["Price"]], [/ (?:weight|weigh|weighs|how heavy) /, ["Weight"]],
  [/ (?:height|how tall|how high) /, ["Height"]], [/ (?:hours|opening times?|closing times?|open now|open today|when does .* (?:open|close)) /, ["Hours"]],
  [/ (?:population|how many people) /, ["Population"]], [/ (?:age|how old|birthday|date of birth|when was .* born) /, ["Born"]],
  [/ (?:runtime|run time|how long|length|duration) /, ["Length", "Total time"]], [/ (?:calories|kcal) /, ["Calories"]],
  [/ (?:ceo|who runs) /, ["CEO"]], [/ (?:address|where is|where are|located|location) /, ["Address", "Location", "Headquarters", "Country", "Origin"]],
  [/ (?:phone number|telephone|contact number) /, ["Phone"]], [/ (?:release date|released|release|come out|came out) /, ["Released", "First aired", "Published", "Opened"]],
  [/ (?:rating|ratings|reviews?|imdb|rotten tomatoes) /, ["Rating", "Ratings"]], [/ (?:who wrote|author|written by) /, ["Author", "Written by"]],
  [/ (?:who directed|director) /, ["Director"]], [/ (?:seasons|episodes) /, ["Seasons"]], [/ (?:headquarters|hq|headquartered) /, ["Headquarters"]],
  [/ (?:founded|when was .* (?:formed|started)) /, ["Founded", "Formed"]], [/ (?:area|how big|square miles|sq mi|km2) /, ["Area"]],
  [/ (?:battery|battery life) /, ["Battery"]], [/ (?:screen size|display) /, ["Display"]], [/ (?:storage|capacity) /, ["Storage"]],
  [/ (?:ram|memory) /, ["Memory"]], [/ (?:processor|cpu|chipset) /, ["Processor"]], [/ (?:latest version|version) /, ["Latest version"]],
  [/ (?:architect|who designed) /, ["Architect"]], [/ (?:who (?:stars|starred|plays|played|is in)|cast) /, ["Starring"]],
  [/ (?:capital) /, ["Capital"]], [/ (?:spouse|wife|husband|married) /, ["Spouse"]], [/ (?:members) /, ["Members"]],
  [/ (?:net worth|salary|dosage|dose) /, ["Net worth"]],
];
export const cardAsks = (q, g) => {
  const own = new Set(txtWords(`${(g && g.name) || ""} ${(g && g.what) || ""}`));
  const s = ` ${txtWords(q).filter((w) => !own.has(w)).join(" ")} `;
  return s.length < 3 ? [] : CARD_ASK.filter(([re]) => re.test(s)).map(([, ls]) => ls);
};
// The kind of a card, repo / package / paper cards (srcGlance, no CARD_KINDS kind) included
const SRC_KIND = { GitHub: "repo", npm: "package", PyPI: "package", OpenAlex: "paper" };
export const glanceKind = (g, kind0) => cardKind(kind0 || (g && g.kind)) || (g && g.src && SRC_KIND[g.src.t]) || (/\bproduct$/.test((g && g.what) || "") ? "product" : "");
// "" = good, else why not (for the feed and the tests): "asks Price" / "no Hours" / "off song"
// off (task 170): the kinds the PC's card exam saw a wrong card of (server/21d cxOff, on the card data): none is drawn
// task 241 (Alex: "weed those out and let the ai do the work instead"): the types the v488 exam (580 rows) found useful
// on under 60% of their must-show rows, or no better than the AI answer for a quick look: never drawn, the AI keeps the box
export const SNIP_CUT = ["place", "company", "show", "song", "album", "book", "software", "medication", "product", "business", "package", "paper", "picture", "compare", "flights"];
export const cardGood = (g, q, kind0, off) => {
  if (!g || !g.name) return "no card";
  if (SNIP_CUT.includes(glanceKind(g, kind0))) return `cut ${glanceKind(g, kind0)}`;
  const has = new Set([...(g.facts || []), ...(Array.isArray(g.more) ? g.more : [])].filter((f) => f && f.k && f.v).map((f) => f.k));
  for (const ls of cardAsks(q, g)) if (!ls.some((l) => has.has(l))) return `asks ${ls[0]}`;
  const kind = glanceKind(g, kind0);
  if (Array.isArray(off) && off.includes(kind)) return `off ${kind}`;
  for (const grp of CARD_MUST[kind] || []) if (!grp.some((l) => has.has(l))) return `no ${grp[0]}`;
  return "";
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
  // task 240 (cardUseful's facts rule for the compare card): 3+ rows both hold (a kind with fewer fields: all of them)
  return rows.length >= Math.min(3, CARD_KINDS[kind].length) ? { kind, cols: [na, nb], rows } : null;
};
// v286 (rule 5, products with no Wikidata item): two product glances (prodGlance, each from its own search's pages)
// -> the same compare card; different products only (same name = null); rows = the product fields both hold
export const prodCompare = (a, b) => {
  if (!a || !b || !a.name || !b.name || a.name.toLowerCase() === b.name.toLowerCase()) return null;
  return cmpRows("product", a.name, b.name, a.facts || [], b.facts || []);
};
// v288 (task 24 step 2, autocomplete data: after a song's name, autocomplete adds "lyrics" for 22/24 songs; no other kind
// has a next-step word at >= 60% of >= 20 names: recipe's "recipe" is the kind word, show "cast" 12/21, software
// "download" 12/22): the song card's one action is Lyrics. Target, from the results already on the page (no request,
// no wait): the song's own lyrics page only (a lyrics page whose title/URL holds every word of the song's name and of
// its artist when the card knows it; fresh-eyes review: a half match can be another song's or a cover's lyrics);
// none = the card keeps its usual action (no Lyrics).
const LYRIC_HOST = /(?:^|\.)(?:genius\.com|azlyrics\.com|musixmatch\.com|lyrics\.com|songlyrics\.com|lyricsfreak\.com|metrolyrics\.com|lyricstranslate\.com|letras\.com|letras\.mus\.br|lyrics\.az|lyricsondemand\.com|lyricsmode\.com|lyrics\.lyricfind\.com|elyrics\.net|songtexte\.com|paroles\.net)$/;
const lyWords = (t) => txtWords(String(t || "").replace(/['’]/g, ""));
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
// Round 5 (task 85, SPEC.md The card: "where to listen / watch = the services' icons from the results, one tap each"):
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
  return { ...(kp.at ? { at: kp.at } : {}), kind: cardKind(kp.type), name: kp.name, what: capFirst(shortWhat(kp.desc)), facts: glanceFacts(kpTrust(kindFacts(kp.type, kp.facts)), kp.name, kp.name), act: (cardKind(kp.type) === "song" && songAct(kp.name, res, ((kp.facts || []).find((f) => f.k === "Artist") || {}).v)) || (kp.site ? { t: "Official site", u: kp.site } : { t: "Read more", u: wiki }), src: { t: "Wikipedia", u: wiki }, ...(Array.isArray(kp.cast) && kp.cast.length ? { cast: kp.cast.slice(0, 4) } : {}), link: wiki, ...(Array.isArray(kp.more) && kp.more.length ? { more: kp.more.filter((f) => f && f.k && f.v).slice(0, 6) } : {}), x: String(kp.extract || "").slice(0, 1500), pic: (kp.p18 || kp.cover) && kp.photo ? kp.photo : "" }; // task 175: cover = the Cover Art Archive's album cover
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
  return { name: d.title, what: LD_WHAT[kind], kind, facts, ...(d.pic ? { pic: d.pic } : {}), act: ok ? { t: "Open", u: d.url } : null, src: ok ? { t: host, u: d.url } : null, link: ok ? d.url : "" };
};


// ----- task 175 (SPEC.md The picture card): the familiar Google/Apple card with a picture on the left -----
// One layout for film, show, album, song, book, game, person, place (and a business with an address), product: the
// picture (poster 2:3; album, place, product, person square), the name, one or two quiet lines, a film's scores, two pill
// buttons (only links the results really hold, or Directions/Call for a place), a film/show's 4 cast photos; tapping it
// slides the other facts up in a sheet. A kind gets it only once the PC's picture probe found a right picture for at
// least 60% of its fixed searches (server/24-pics pcOn -> the card data's `pk`); every other kind keeps today's card.
// No picture = the same card without the left part.
export const PIC_KINDS = ["film", "show", "album", "song", "book", "game", "person", "place", "business", "product"];
export const PIC_GROUP = { business: "place" }; // a business is judged with the places
export const picShape = (k) => (["film", "show", "book", "game"].includes(k) ? "tall" : "sq");
export const picOn = (kind, pk) => !SNIP_CUT.includes("picture") && PIC_KINDS.includes(kind) && Array.isArray(pk) && pk.includes(PIC_GROUP[kind] || kind);
const picYear = (v) => { const m = /\b(1[89]\d\d|2[01]\d\d)\b/.exec(String(v || "")); return m ? m[1] : ""; };
// "8.1 IMDb · 93% RT · 74 Metacritic" -> [{n: "8.1", t: "IMDb"}, ...]
export const picScores = (v) => String(v || "").split(" · ").map((x) => /^(\S+)\s+(.+)$/.exec(x.trim())).filter(Boolean).map((m) => ({ n: m[1], t: m[2] })).slice(0, 3);
// The one or two quiet lines under the name, by kind, and the facts they used (the sheet shows the rest)
const PIC_LINE = {
  film: [(f) => ["Film", picYear(f.Released), f.Length], ["Director"]], show: [(f) => ["TV series", picYear(f["First aired"]), f.Seasons ? `${f.Seasons} seasons` : ""], ["Network"]],
  album: [(f) => ["Album", picYear(f.Released)], ["Artist"]], song: [(f) => ["Song", picYear(f.Released), f.Length], ["Artist"]],
  book: [(f) => ["Book", picYear(f.Published)], ["Author"]], game: [(f) => ["Video game", picYear(f.Released)], ["Made by"]],
  person: [(f, g) => [g.what], [(x) => x.Born && `Born ${x.Born}`]], place: [(f, g) => [g.what], ["Country"]], business: [(f, g) => [g.what], ["Hours"]], product: [(f, g) => [g.what], ["Price"]],
};
const PIC_USED = { film: ["Released", "Length", "Director", "Ratings"], show: ["First aired", "Seasons", "Network"], album: ["Released", "Artist"], song: ["Released", "Length", "Artist"], book: ["Published", "Author"], game: ["Released", "Made by"], person: ["Born"], place: ["Country"], business: ["Hours"], product: ["Price"] };
export const picLines = (g) => {
  const f = Object.fromEntries((g.facts || []).map((x) => [x.k, String(x.v)])), d = PIC_LINE[g.kind];
  if (!d) return { lines: [], rest: [...(g.facts || []), ...(Array.isArray(g.more) ? g.more : [])] };
  const one = d[0](f, g).filter(Boolean).join(" · "), two = d[1].map((k) => (typeof k === "function" ? k(f) : f[k])).find(Boolean) || "";
  const used = new Set(PIC_USED[g.kind]);
  const rest = (g.facts || []).filter((x) => !used.has(x.k));
  for (const m of Array.isArray(g.more) ? g.more : []) if (m && m.k && m.v && !rest.some((x) => x.k === m.k) && !used.has(m.k)) rest.push(m); // the card's spare facts (Starring, Written by...)
  return { lines: [one, two].filter(Boolean), open: g.kind === "business" && !!two, rest };
};
// The two pill buttons. Film/show: Watch (a streaming result naming it) + Trailer (a video result naming it and
// "trailer"); album/song: Spotify + Apple Music results naming it (and its artist); place/business: Directions (Apple
// Maps) + Call (its phone); anything else: its own action. A link the results don't hold is simply not a button.
const PIC_VIDEO = /(?:^|\.)(?:youtube\.com|youtu\.be|vimeo\.com)$/;
export const picButtons = (g, res) => {
  const out = [], f = Object.fromEntries((g.facts || []).map((x) => [x.k, String(x.v)]));
  if (g.kind === "film" || g.kind === "show") {
    const w = svcLinks("film", g.name, res)[0];
    if (w) out.push({ t: "Watch", u: w.u, s: w.t });
    const nw = lyWords(String(g.name || "").replace(/\s*\([^)]*\)\s*$/, ""));
    const tr = (res || []).find((r) => { let h = ""; try { h = new URL(r.url).hostname.replace(/^www\./, ""); } catch { return false; } const have = new Set(lyWords(r.title || "")); return PIC_VIDEO.test(h) && have.has("trailer") && nw.length && nw.every((x) => have.has(x)); });
    if (tr) out.push({ t: "Trailer", u: tr.url });
  } else if (g.kind === "album" || g.kind === "song") {
    for (const s of svcLinks("song", g.name, res, f.Artist)) if (s.t === "Spotify" || s.t === "Apple Music") out.push({ t: s.t, u: s.u });
    if (g.act && g.act.fix && /^https?:\/\//.test(g.act.u)) out.push({ t: g.act.t, u: g.act.u }); // a song's Lyrics page among the results
  } else if (g.kind === "place" || g.kind === "business") {
    out.push({ t: "Directions", u: `https://maps.apple.com/?q=${encodeURIComponent([g.name, f.Address].filter(Boolean).join(", "))}` });
    const tel = String(f.Phone || "").replace(/[^\d+]/g, "");
    if (tel.length >= 6) out.push({ t: "Call", u: `tel:${tel}` });
  } else if (g.act && /^https?:\/\//.test(g.act.u)) out.push({ t: g.act.t, u: g.act.u });
  return out.slice(0, 2);
};
// A Wikidata card with no picture of its own takes the top page's JSON-LD picture of the same thing (same name words)
export const picFill = (g, ld) => {
  if (!g || g.pic || !ld || !ld.pic || !ld.title) return g;
  const a = txtWords(g.name).join(" "), b = txtWords(ld.title).join(" ");
  return a && (a === b || b.startsWith(`${a} `)) ? { ...g, pic: ld.pic } : g;
};
// Task 249 (found/245: Price on 20 of 269 product cards): a Wikidata product card with no Price takes the price the result
// pages' shops gave (server shopPrice, in the page product j.v.price) when it is the SAME product: the card's name equals
// the page product's name (a leading brand word aside); "iPhone 15" never takes "iPhone 15 Pro"'s price.
export const priceFill = (g, v) => {
  if (!g || g.kind !== "product" || !v || !v.price || !(v.price.lo > 0) || !v.name) return g;
  if ((g.facts || []).some((f) => f.k === "Price")) return g;
  const a = txtWords(g.name).join(" "), b = txtWords(v.name).join(" "), br = txtWords(v.brand).join(" ");
  if (!a || !(a === b || (br && (b === `${br} ${a}` || a === `${br} ${b}`)))) return g;
  const pr = prodGlance({ name: v.name, price: v.price, url: "" }, "").facts.find((f) => f.k === "Price");
  return pr ? { ...g, facts: [pr, ...(g.facts || [])] } : g;
};
// ----- task 221 (SPEC.md The card, Alex 2026-12-24 "go"): one look for every facts box, its facts always showing -----
// Every wiki kind (a CARD_KINDS kind) but film, show and album (they keep the picture card and its sheet): the picture
// card's top (picture only by the 60% rule, else the same without the left part), then up to FACT_ROWS facts, always
// showing: the kind's fields in their order, then its spare facts, minus what the name line already says. No sheet.
export const FACT_ROWS = 4;
export const FACT_OWN = ["film", "show", "album"];
export const factKind = (g) => {
  if (!g || !g.name) return "";
  const f = g.gl && g.gl.format;
  if (f && f !== "entity") return "";
  const k = glanceKind(g);
  return CARD_KINDS[k] && !FACT_OWN.includes(k) ? k : "";
};
export const factRows = (g) => {
  const facts = (g.facts || []).filter((f) => f && f.k && f.v), have = new Set(facts.map((f) => f.k));
  for (const m of Array.isArray(g.more) ? g.more : []) if (m && m.k && m.v && !have.has(m.k)) { have.add(m.k); facts.push(m); }
  return glanceClean({ ...g, facts }).facts.slice(0, FACT_ROWS);
};
