// ----- server/05-food.js: food calories and nutrients (task 332): USDA FoodData Central, looked up live -----
// Alex 2026-12-29: no fact tables in the code; a fact is looked up live at a named official source when searched and the
// box names it; source down = no box. Only the food's words go out (with the public DEMO_KEY), one SR Legacy search a food
// (+ its portions when one food is asked about). Only an exact generic food is answered: the entry's name starts with the
// searched food (no other food's name before it), holds every searched word, and is the raw food, not a dish, brand,
// baby food or a dried/canned/cooked form. DEMO_KEY allows few asks (USDA: 30 an hour, 50 a day; the reply's header said
// 10 an hour on 2026-12-30), so answers are kept 30 days (USDA's SR Legacy no longer changes), "no such food" 7 days,
// asks are counted under both caps, and a refusal (429) stops asking for an hour. Counted in WHY.food.
const FDC = "https://api.nal.usda.gov/fdc/v1", FDC_KEY = "DEMO_KEY";
const _food = new Lru(400), FDST = { n: 0, ok: 0, nf: 0 }, FDQ = { h: [], d: [], stop: 0 };
const fdcSing = (w) => w.replace(/ies$/, "y").replace(/(ch|sh|ss|x|o)es$/, "$1").replace(/([^s])s$/, "$1");
const fdcWords = (s) => String(s || "").toLowerCase().replace(/\([^)]*\)/g, " ").split(/[^a-z]+/).filter(Boolean).map(fdcSing);
// a form of the food that is not the plain food itself (a word of the search itself never counts against it)
const FDC_FORM = /^(?:babyfood|dried|dehydrated|canned|frozen|juice|juiced|sweetened|breaded|added|fried|stewed|boiled|microwave|microwaved|braised|cooked|roasted|grilled|baked|without|powder|mix|prepared|enriched|salted|pickled|candied|cured|smoked|solution|chip|sauce|spread|drink|beverage|dessert|pie|fast|imitation|substitute)$/;
// a segment naming only a part people don't mean by the food ("Potatoes, raw, skin"), or the plain food itself
const FDC_PART = /^(?:skin|skin only|peel|seeds?|separable fat|giblets|leaves|stems?)$/, FDC_PLAIN = /^(?:raw|whole|fresh|all .*)$/;
// The search's food words + USDA's search rows -> the one exact generic entry, or null
export const foodPick = (name, foods) => {
  const q = fdcWords(name);
  if (!q.length) return null;
  const qs = new Set(q);
  let best = null;
  for (const f of Array.isArray(foods) ? foods : []) {
    if (!f || typeof f.description !== "string" || (f.dataType && f.dataType !== "SR Legacy")) continue;
    const segs = f.description.replace(/\([^)]*\)/g, " ").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (!segs.length || !segs.includes("raw")) continue;
    const head = fdcWords(segs[0]), all = segs.flatMap(fdcWords);
    if (!head.length || head.some((w) => !qs.has(w)) || q.some((w) => !all.includes(w))) continue;
    if (all.some((w) => !qs.has(w) && FDC_FORM.test(w)) || segs.some((x) => FDC_PART.test(x))) continue;
    // one word right after the food's name is its kind ("Pepper, banana", "Peppers, sweet"): another food than the plain one
    if (segs[1] && !/\s/.test(segs[1]) && !FDC_PLAIN.test(segs[1]) && !fdcWords(segs[1]).every((w) => qs.has(w))) continue;
    // fewest extra qualifiers ("raw", "whole" and "all ..." are the plain food); for a cut of meat USDA's plain one is "meat only"
    const extra = segs.slice(1).filter((x) => !FDC_PLAIN.test(x) && !fdcWords(x).every((w) => qs.has(w))).length - (segs.includes("meat only") ? 10 : 0);
    if (!best || extra < best.extra || (extra === best.extra && f.description.length < best.f.description.length)) best = { f, extra };
  }
  return best ? best.f : null;
};
// the entry's name as the box shows it: USDA's words, without its program notes and "broilers or fryers"
export const foodName = (d) => String(d || "").replace(/\s*\([^)]*\)/g, "").split(",").map((x) => x.trim()).filter((x) => x && !/^broilers? or fryers$/i.test(x)).join(", ");
// per 100 g, from a search row (nutrientNumber) or a food's details (nutrient.number)
export const foodNutr = (f) => {
  const n = {};
  for (const x of (f && f.foodNutrients) || []) {
    const num = String(x.nutrientNumber || (x.nutrient && x.nutrient.number) || ""), v = x.value != null ? x.value : x.amount, u = String(x.unitName || (x.nutrient && x.nutrient.unitName) || "").toLowerCase();
    if (FOOD_NUT_NUMS.includes(num) && typeof v === "number" && Number.isFinite(v) && !(num in n) && (num !== "208" || u === "kcal")) n[num] = v;
  }
  return n;
};
// a food's portions -> the one a person means by "a banana": "medium", else one named by the food's own word ("breast")
export const foodPortion = (portions, name) => {
  const q = fdcWords(name), ps = (Array.isArray(portions) ? portions : []).filter((p) => p && p.gramWeight > 0 && p.amount > 0 && typeof p.modifier === "string");
  const t = (p) => p.modifier.replace(/\s*\([^)]*\)/g, "").replace(/\s*\d+(?:-\d+\/\d+)?"[^,]*/g, "").split(",")[0].trim();
  const p = ps.find((x) => /^medium\b/i.test(x.modifier)) || ps.find((x) => fdcWords(t(x)).some((w) => q.includes(w)) && fdcWords(t(x)).length <= 2);
  return p ? { t: `${+p.amount.toFixed(2)} ${t(p)}`, g: +p.gramWeight.toFixed(1) } : null;
};
const fdcOk = (now) => {
  FDQ.h = FDQ.h.filter((t) => now - t < 3600000); FDQ.d = FDQ.d.filter((t) => now - t < 86400000);
  return now >= FDQ.stop && FDQ.h.length < 10 && FDQ.d.length < 50;
};
const fdcGet = async (path, now) => {
  if (!fdcOk(now)) return { status: -1 };
  FDQ.h.push(now); FDQ.d.push(now);
  const r = await net(`${FDC}${path}${path.includes("?") ? "&" : "?"}api_key=${FDC_KEY}`, { timeout: 5000, max: 3_000_000, accept: "application/json", headers: WD_UA }).catch(() => null);
  const status = (r && r.status) || 0;
  if (status === 429) FDQ.stop = now + 3600000;
  try { return { status, j: status === 200 ? JSON.parse(r.text) : null }; } catch { return { status: 0 }; }
};
// -> { d (USDA's name), id, n (per 100 g by nutrient number), p (portion) }, { nf } (no exact generic food), or null
// (USDA didn't answer or the asks are used up: no box, asked again next time)
export const foodFor = async (name, portion = false, now = Date.now()) => {
  const w = String(name || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!/^[a-z][a-z' -]{1,40}$/.test(w)) return null;
  const c = _food.get(w);
  if (c && now < c.until && (!portion || c.v.nf || c.v.p !== undefined)) return c.v;
  let v = c && now < c.until ? c.v : null, status = 0;
  if (!v) {
    const r = await fdcGet(`/foods/search?query=${encodeURIComponent(`${w} raw`)}&dataType=${encodeURIComponent("SR Legacy")}&pageSize=25`, now);
    status = r.status;
    if (r.j) { const f = foodPick(w, r.j.foods); v = f ? { d: foodName(f.description), id: f.fdcId, n: foodNutr(f) } : { nf: true }; if (v.n && !("208" in v.n)) v = { nf: true }; }
  }
  if (v && !v.nf && portion && v.p === undefined) {
    const r = await fdcGet(`/food/${Number(v.id)}?${FOOD_NUT_NUMS.map((x) => `nutrients=${x}`).join("&")}`, now);
    if (r.status && r.status !== -1) v = { ...v, p: r.j ? foodPortion(r.j.foodPortions, w) : null };
  }
  FDST.n++; if (v && !v.nf) FDST.ok++; if (v && v.nf) FDST.nf++;
  why("food", `ok ${FDST.ok}/${FDST.n} · no such food ${FDST.nf}${v ? "" : ` · last: ${status === -1 ? "asks used up" : status || "no answer"}`}`);
  if (!v) return null;
  _food.set(w, { until: now + (v.nf ? 7 : 30) * 86400000, v });
  return v;
};
export const _foodReset = () => { _food.clear(); FDQ.h = []; FDQ.d = []; FDQ.stop = 0; };
