// ----- answers/11-live.js: dictionary, food and recipes cards from the server's data -----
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
    if (!w || w.split(" ").length > (mode === "def" ? 2 : 3) || /(?:^| )(?:done|ready|success|life|christmas|easter|love|the|a|an)(?: |$)/.test(w) /* task 240: a question about it, not the word */ || !/^[\p{L}][\p{L}' -]*$/u.test(w) || DICT_NOTW.test(w)) return null;
    return { w, mode };
  }
  return null;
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
// ----- Food calories and nutrients (task 332): the server's USDA FoodData Central entry (server/05-food) -----
// Asked only in the wordings that ask what is in a food: "calories in a banana", "how much protein in chicken breast",
// "banana calories", "nutrition facts banana", "banana vs apple calories". food = 1-3 plain words; nothing else is sent.
// The nutrients by USDA's nutrient number: [number, word, unit]
export const FOOD_NUT = { cal: ["208", "calories", "kcal"], protein: ["203", "protein", "g"], carbs: ["205", "carbs", "g"], fat: ["204", "fat", "g"], fiber: ["291", "fiber", "g"], sugar: ["269", "sugar", "g"], satfat: ["606", "saturated fat", "g"], sodium: ["307", "sodium", "mg"], potassium: ["306", "potassium", "mg"], calcium: ["301", "calcium", "mg"], iron: ["303", "iron", "mg"], vitc: ["401", "vitamin C", "mg"], chol: ["601", "cholesterol", "mg"] };
export const FOOD_NUT_NUMS = Object.values(FOOD_NUT).map((x) => x[0]);
const FOOD_SAY = { calories: "cal", calorie: "cal", kcal: "cal", cals: "cal", protein: "protein", carbs: "carbs", carb: "carbs", carbohydrates: "carbs", carbohydrate: "carbs", fat: "fat", "total fat": "fat", fiber: "fiber", fibre: "fiber", sugar: "sugar", sugars: "sugar", "saturated fat": "satfat", sodium: "sodium", potassium: "potassium", calcium: "calcium", iron: "iron", "vitamin c": "vitc", cholesterol: "chol", nutrition: "all", "nutrition facts": "all", "nutritional value": "all", "nutrition info": "all", nutrients: "all" };
const FOOD_NW = Object.keys(FOOD_SAY).sort((a, b) => b.length - a.length).join("|");
const FOOD_W = "([a-z][a-z'-]*(?: [a-z][a-z'-]*){0,2})";
// "calories in a mile", "calories burned walking", "protein in urine": what's asked about isn't a food
const FOOD_NOT = /\b(?:burn|burns|burned|burnt|burning|lose|loss|need|needs|day|daily|week|diet|deficit|calculator|calc|calculate|counter|chart|app|list|pound|pounds|lb|lbs|kg|kilo|gram|grams|mile|miles|km|step|steps|hour|hours|minute|minutes|walk|walking|run|running|sleep|sleeping|workout|exercise|body|my|your|urine|blood|diet|shake|powder|bar|bars|supplement|supplements|pill|pills|deficiency|foods|food|vegetables|fruits|meals|meal|per|serving|this|that|it|me|you|of|the|and|vs|or|cup|cups|tbsp|tsp|oz|ounce|ounces|slice|slices)\b/;
export const foodQuery = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/\s+/g, " ");
  if (!s || s.length > 80) return null;
  const food = (x) => { const w = String(x || "").replace(/^(?:a|an|one|1|the) /, "").trim(); return w && w.split(" ").length <= 3 && !FOOD_NOT.test(w) && !/^(?:a|an|one)$/.test(w) ? w : ""; };
  const pats = [
    [new RegExp(`^(?:how (?:many|much) )?(${FOOD_NW}) (?:(?:are|is|does) )?(?:there )?(?:in|of) (?:a |an |one |1 )?${FOOD_W}(?: have)?$`), 1, [2]],
    [new RegExp(`^${FOOD_W} (calories|calorie|kcal|nutrition facts|nutrition|nutritional value|nutrition info)$`), 2, [1]],
    [new RegExp(`^(nutrition facts|nutritional value|nutrition info)(?: of| in| for)? (?:a |an )?${FOOD_W}$`), 1, [2]],
    [new RegExp(`^(nutrition|nutrients) (?:of|in|for) (?:a |an )?${FOOD_W}$`), 1, [2]], // not "nutrition degree"
    [new RegExp(`^${FOOD_W} (?:vs\.?|versus) ${FOOD_W} (${FOOD_NW})$`), 3, [1, 2]],
    [new RegExp(`^(${FOOD_NW}) (?:in )?${FOOD_W} (?:vs\.?|versus) ${FOOD_W}$`), 1, [2, 3]],
  ];
  for (const [re, ni, fi] of pats) {
    const m = re.exec(s);
    if (!m) continue;
    const foods = fi.map((i) => food(m[i]));
    if (foods.some((f) => !f) || (foods.length === 2 && foods[0] === foods[1])) continue;
    const one = foods.length === 1 && /^(?:how (?:many|much) )?\S.*? (?:in|of) (?:a|an|one|1) /.test(s);
    return { n: FOOD_SAY[m[ni]], foods, one };
  }
  return null;
};
// "Bananas, raw" -> "Banana"; the number as a label says it (calories whole, grams and milligrams to 0.1 under 100)
const foodShort = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const foodFmt = (v, unit) => { const x = unit === "kcal" || v >= 100 ? Math.round(v) : Math.round(v * 10) / 10; return x.toLocaleString("en-US"); };
const foodSay = (k, v) => { const [, word, unit] = FOOD_NUT[k]; return unit === "kcal" ? `${foodFmt(v, unit)} calories` : `${foodFmt(v, unit)} ${unit} ${word}`; };
// fq: foodQuery; d: the server's reply { f: [entry per food] } (an entry: { d, n, p, w } or { nf }). No exact food, or USDA
// didn't answer = no card. w = the entry's form (task 347: "raw", "cooked" or "" for a survey food like bread; no w = raw).
// task 351: USDA's entry name is left out when it is the box's own name in another number ("Bananas, raw" under "Banana, raw")
const foodSame = (d, label) => [/s\b/g, /es\b/g].some((re) => String(d).toLowerCase().replace(re, "") === String(label).toLowerCase().replace(re, ""));
const foodForm = (f) => (f.w == null ? "raw" : String(f.w));
export const foodAnswer = (fq, d) => {
  const fs = d && Array.isArray(d.f) ? d.f : [];
  if (!fq || fs.length !== fq.foods.length || fs.some((f) => !f || !f.d || !f.n || typeof f.n !== "object")) return null;
  const k = fq.n === "all" ? "cal" : fq.n, num = FOOD_NUT[k][0];
  if (fs.some((f) => typeof f.n[num] !== "number")) return null;
  const src = "USDA FoodData Central";
  if (fs.length === 2) {
    const [a, b] = fs, [na, nb] = fq.foods.map(foodShort);
    const value = `${na} ${foodFmt(a.n[num], FOOD_NUT[k][2])} · ${nb} ${foodFmt(b.n[num], FOOD_NUT[k][2])} ${FOOD_NUT[k][2] === "kcal" ? "calories" : `${FOOD_NUT[k][2]} ${FOOD_NUT[k][1]}`}`;
    const fa = foodForm(a), fb = foodForm(b);
    return { kind: "food", label: `${na} vs ${fq.foods[1]}${fa && fa === fb ? `, ${fa}` : ""}`, src, value, parts: ["per 100 g", a.d, b.d], copy: `${value} per 100 g` };
  }
  const f = fs[0], p = fq.one && f.p && f.p.g > 0 ? f.p : null, per = (v) => (p ? (v * p.g) / 100 : v);
  const others = (fq.n === "all" ? ["protein", "carbs", "fat", "fiber", "sugar"] : k === "cal" ? ["protein", "carbs", "fat"] : ["cal"]).filter((x) => typeof f.n[FOOD_NUT[x][0]] === "number")
    .map((x) => (x === "cal" ? foodSay(x, per(f.n[FOOD_NUT[x][0]])) : `${FOOD_NUT[x][1]} ${foodFmt(per(f.n[FOOD_NUT[x][0]]), FOOD_NUT[x][2])} ${FOOD_NUT[x][2]}`));
  const value = foodSay(k, per(f.n[num]));
  // the head names the food as searched ("Chicken breast, raw"); USDA's own entry name comes last in the line, which drops
  // whole items from its end where it doesn't fit (page/09c ct-fit-drop)
  const label = `${foodShort(fq.foods[0])}${foodForm(f) ? `, ${foodForm(f)}` : ""}`;
  const parts = [p ? `${p.t} (${foodFmt(p.g, "g")} g)` : "per 100 g", p ? `${foodFmt(f.n[num], FOOD_NUT[k][2])} per 100 g` : "", ...others, foodSame(f.d, label) ? "" : f.d].filter(Boolean);
  return { kind: "food", label, src, value, parts, copy: `${f.d}: ${value}${p ? ` (${p.t})` : " per 100 g"}` };
};
