// ----- server/05-food.js: food calories and nutrients (task 332): USDA FoodData Central, looked up live -----
// Alex 2026-12-29: no fact tables in the code; a fact is looked up live at a named official source when searched and the
// box names it; source down = no box. Only the food's words go out (with the public DEMO_KEY), one SR Legacy search a food
// (+ its portions when one food is asked about). Only an exact generic food is answered: the entry's name starts with the
// searched food (no other food's name before it), holds every searched word, and is the raw food, not a dish, brand,
// baby food or a dried/canned/cooked form. DEMO_KEY allows few asks (USDA: 30 an hour, 50 a day; the reply's header said
// 10 an hour on 2026-12-30), so answers are kept 30 days (USDA's SR Legacy no longer changes), "no such food" 7 days,
// asks are counted under both caps, and a refusal (429) stops asking for an hour. Counted in WHY.food.
// Task 347: everyday foods USDA keeps only by kind or as eaten (rice, bread, milk, tomato, bell pepper) have no plain raw
// SR Legacy entry; then the food is looked up in USDA's survey foods (FNDDS, what people eat), whose entry named only by the
// food with "raw" or USDA's own "not further specified" mark (NFS, "NS as to ...") is the food as people mean it; the card
// names what it is made of ("Rice, white, cooked"). The weekly answer-box check (server/21d-exam) may use 3 asks a day.
const FDC = "https://api.nal.usda.gov/fdc/v1", FDC_KEY = "DEMO_KEY";
const _food = new Lru(400), FDST = { n: 0, ok: 0, nf: 0 }, FDQ = { h: [], d: [], x: [], stop: 0 }, FDC_EXAM = 3;
const fdcSing = (w) => w.replace(/ies$/, "y").replace(/(ch|sh|ss|x|o)es$/, "$1").replace(/([^s])s$/, "$1");
const fdcWords = (s) => String(s || "").toLowerCase().replace(/\([^)]*\)/g, " ").split(/[^a-z]+/).filter(Boolean).map(fdcSing);
// a form of the food that is not the plain food itself (a word of the search itself never counts against it)
const FDC_FORM = /^(?:babyfood|dried|dehydrated|canned|frozen|juice|juiced|sweetened|breaded|added|fried|stewed|boiled|microwave|microwaved|braised|cooked|roasted|grilled|baked|without|powder|mix|prepared|enriched|salted|pickled|candied|cured|smoked|solution|chip|sauce|spread|drink|beverage|dessert|pie|fast|imitation|substitute)$/;
// a segment naming only a part people don't mean by the food ("Potatoes, raw, skin"), or the plain food itself
const FDC_PART = /^(?:skin|skin only|peel|seeds?|separable fat|giblets|leaves|stems?)$/, FDC_PLAIN = /^(?:raw|whole|fresh|all .*)$/;
// right after the food's name, not a kind of it (task 354): the whole food as eaten ("Potatoes, flesh and skin", "Cucumber,
// with peel") and USDA's own default class of a meat ("Chicken, broilers or fryers", which the box's name drops too)
const FDC_WHOLE = /^(?:with (?:skin|peel)|flesh and skin)$/, FDC_DEFAULT = /^broilers? or fryers$/i;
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
    // anything right after the food's name but its plain form is a kind of it ("Pepper, banana", "Lettuce, red leaf",
    // "Lettuce, iceberg (includes ...)"): one kind is not the food people mean (task 354: "lettuce" showed red leaf), so
    // no SR entry; the survey foods' plain one ("Lettuce, raw") is asked next, else no box. The whole food as eaten and USDA's
    // default class of a meat are not kinds (FDC_WHOLE, FDC_DEFAULT).
    if (segs[1] && !FDC_PLAIN.test(segs[1]) && !FDC_WHOLE.test(segs[1]) && !FDC_DEFAULT.test(segs[1]) && !fdcWords(segs[1]).every((w) => qs.has(w))) continue;
    // fewest extra qualifiers ("raw", "whole" and "all ..." are the plain food); for a cut of meat USDA's plain one is "meat only"
    const extra = segs.slice(1).filter((x) => !FDC_PLAIN.test(x) && !fdcWords(x).every((w) => qs.has(w))).length - (segs.includes("meat only") ? 10 : 0);
    if (!best || extra < best.extra || (extra === best.extra && f.description.length < best.f.description.length)) best = { f, extra };
  }
  return best ? best.f : null;
};
// USDA's "not further specified" marks, and words that only say the food wasn't cooked with fat or named further
const FDC_UNSPEC = /^(?:nfs|ns as to .*|no added fat)$/;
const fdcSegs = (d) => String(d || "").replace(/\([^)]*\)/g, " ").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
// a survey entry's name as the box shows it: the one food it is made of ("Rice, cooked, NFS" = "Rice, white, cooked, no added
// fat"), else its own name; several kinds of the food averaged = "average of kinds"
const fdcClean = (d) => String(d || "").replace(/\s*\([^)]*\)/g, "").split(",").map((x) => x.trim()).filter((x) => x && !FDC_UNSPEC.test(x.toLowerCase()) && !/^with added vitamin/i.test(x)).join(", ");
export const foodSurveyName = (f) => {
  const head = fdcWords(fdcSegs(f.description)[0]), ins = (f.finalFoodInputFoods || f.inputFoods || []).map((x) => String((x && x.foodDescription) || "")).filter((x) => head.every((w) => fdcWords(x).includes(w)));
  return ins.length === 1 ? fdcClean(ins[0]) : `${fdcClean(f.description)}${ins.length > 1 ? ", average of kinds" : ""}`;
};
// The search's food words + USDA's survey rows -> the entry that is the food itself: named by the food (a search word it
// lacks, "bell", is in every food it is made of), with nothing after it but "raw", "cooked" or USDA's NFS mark; raw first,
// then USDA's NFS one, then the shortest
export const foodPickSurvey = (name, foods) => {
  const q = fdcWords(name);
  if (!q.length) return null;
  let best = null;
  for (const f of Array.isArray(foods) ? foods : []) {
    if (!f || typeof f.description !== "string" || (f.dataType && f.dataType !== "Survey (FNDDS)")) continue;
    const segs = fdcSegs(f.description), head = fdcWords(segs[0]);
    if (!head.length || head.some((w) => !q.includes(w)) || segs.slice(1).some((x) => x !== "raw" && x !== "cooked" && !FDC_UNSPEC.test(x))) continue;
    const miss = q.filter((w) => !head.includes(w)), ins = (f.finalFoodInputFoods || f.inputFoods || []).map((x) => fdcWords(x && x.foodDescription));
    if (miss.length && (!ins.length || ins.some((ws) => miss.some((w) => !ws.includes(w))))) continue;
    const key = [segs.includes("raw") ? 0 : 1, segs.some((x) => FDC_UNSPEC.test(x)) ? 0 : 1, segs.length, f.description.length];
    const i = best ? key.findIndex((v, j) => v !== best.key[j]) : 0;
    if (!best || (i >= 0 && key[i] < best.key[i])) best = { f, key };
  }
  return best ? best.f : null;
};
// a survey row's portions ("1 medium", "1 cup, cooked") in the shape of a food's portions
const fdcMeasures = (f) => ((f && (f.foodMeasures || f.foodPortions)) || []).map((m) => /^1 (.+)$/.exec(String(m.disseminationText || m.portionDescription || ""))).map((m, i) => m && { amount: 1, modifier: m[1], gramWeight: ((f.foodMeasures || f.foodPortions)[i] || {}).gramWeight }).filter(Boolean);
// the entry's name as the box shows it: USDA's words, without its program notes and "broilers or fryers"
export const foodName = (d) => String(d || "").replace(/\s*\([^)]*\)/g, "").split(",").map((x) => x.trim()).filter((x) => x && !FDC_DEFAULT.test(x)).join(", ");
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
// (task 347: a survey food's "1 whole" / "1 regular" is that too: "1 plum tomato" is one kind's)
export const foodPortion = (portions, name, survey = false) => {
  const q = fdcWords(name), ps = (Array.isArray(portions) ? portions : []).filter((p) => p && p.gramWeight > 0 && p.amount > 0 && typeof p.modifier === "string");
  const t = (p) => p.modifier.replace(/\s*\([^)]*\)/g, "").replace(/\s*\d+(?:-\d+\/\d+)?"[^,]*/g, "").split(",")[0].trim();
  const p = ps.find((x) => /^medium\b/i.test(x.modifier)) || (survey && ps.find((x) => /^(?:whole|regular)$/i.test(x.modifier))) || ps.find((x) => fdcWords(t(x)).some((w) => q.includes(w)) && fdcWords(t(x)).length <= 2);
  return p ? { t: `${+p.amount.toFixed(2)} ${t(p)}`, g: +p.gramWeight.toFixed(1) } : null;
};
const fdcOk = (now, exam) => {
  FDQ.h = FDQ.h.filter((t) => now - t < 3600000); FDQ.d = FDQ.d.filter((t) => now - t < 86400000); FDQ.x = FDQ.x.filter((t) => now - t < 86400000);
  return now >= FDQ.stop && FDQ.h.length < 10 && FDQ.d.length < 50 && (!exam || FDQ.x.length < FDC_EXAM);
};
// status -1: the asks are used up; -2: the weekly check's share is
const fdcGet = async (path, now, exam = false) => {
  if (!fdcOk(now, exam)) return { status: exam && fdcOk(now) ? -2 : -1 };
  FDQ.h.push(now); FDQ.d.push(now); if (exam) FDQ.x.push(now);
  const r = await net(`${FDC}${path}${path.includes("?") ? "&" : "?"}api_key=${FDC_KEY}`, { timeout: 5000, max: 3_000_000, accept: "application/json", headers: WD_UA }).catch(() => null);
  const status = (r && r.status) || 0;
  if (status === 429) FDQ.stop = now + 3600000;
  try { return { status, j: status === 200 ? JSON.parse(r.text) : null }; } catch { return { status: 0 }; }
};
// -> { d (USDA's name), id, n (per 100 g by nutrient number), p (portion), w (its form: "raw", "cooked" or "") }, { nf } (no
// exact generic food), { skip } (the weekly check's asks are used up: not looked at, server/21d-exam), or null (USDA didn't
// answer or the asks are used up: no box, asked again next time)
export const foodFor = async (name, portion = false, now = Date.now(), o = {}) => {
  const w = String(name || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!/^[a-z][a-z' -]{1,40}$/.test(w)) return null;
  const c = _food.get(w);
  if (c && now < c.until && (!portion || c.v.nf || c.v.p !== undefined)) return c.v;
  let v = c && now < c.until ? c.v : null, status = 0;
  const ask = async (path) => { const r = await fdcGet(path, now, !!o.exam); status = r.status; return r; };
  if (!v) {
    const r = await ask(`/foods/search?query=${encodeURIComponent(`${w} raw`)}&dataType=${encodeURIComponent("SR Legacy")}&pageSize=25`);
    if (r.j) { const f = foodPick(w, r.j.foods); v = f ? { d: foodName(f.description), id: f.fdcId, n: foodNutr(f), w: "raw" } : { nf: true }; if (v.n && !("208" in v.n)) v = { nf: true }; }
    if (v && v.nf) {
      // 50 rows (rice's own is the 24th); USDA refuses some foods' 50 (bread: 400 on 2026-12-31): 25 then
      const fn = (n) => ask(`/foods/search?query=${encodeURIComponent(w)}&dataType=${encodeURIComponent("Survey (FNDDS)")}&pageSize=${n}`);
      let s = await fn(50);
      if (s.status === 400) s = await fn(25);
      const f = s.j && foodPickSurvey(w, s.j.foods);
      if (!s.j) v = null;
      else if (f) { const segs = fdcSegs(f.description), n = foodNutr(f); if ("208" in n) v = { d: foodSurveyName(f), id: f.fdcId, n, w: segs.includes("raw") ? "raw" : segs.includes("cooked") ? "cooked" : "", p: foodPortion(fdcMeasures(f), w, true) }; }
    }
  }
  if (v && !v.nf && portion && v.p === undefined) {
    const r = await ask(`/food/${Number(v.id)}?${FOOD_NUT_NUMS.map((x) => `nutrients=${x}`).join("&")}`);
    if (r.status > 0) v = { ...v, p: r.j ? foodPortion(r.j.foodPortions, w) : null };
  }
  if (status === -2 && (!v || v.p === undefined && portion)) return { skip: true };
  FDST.n++; if (v && !v.nf) FDST.ok++; if (v && v.nf) FDST.nf++;
  why("food", `ok ${FDST.ok}/${FDST.n} · no such food ${FDST.nf}${v ? "" : ` · last: ${status === -1 ? "asks used up" : status || "no answer"}`}`);
  if (!v) return null;
  _food.set(w, { until: now + (v.nf ? 7 : 30) * 86400000, v });
  return v;
};
export const _foodReset = () => { _food.clear(); FDQ.h = []; FDQ.d = []; FDQ.x = []; FDQ.stop = 0; };
