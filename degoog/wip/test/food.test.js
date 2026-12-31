// Task 332: food calories and nutrients above the results, looked up live at USDA FoodData Central (Alex 2026-12-29: no
// fact tables in the code, the box names its source, source down = no box; only exact generic foods). The replies here
// are USDA's own (test/food-usda.json, recorded 2026-12-30, cut to what the box reads).
import { test, expect } from "bun:test";
import fs from "node:fs";
import * as A from "../files/answers.js";
import * as S from "../files/index.js";
const U = JSON.parse(fs.readFileSync(new URL("./food-usda.json", import.meta.url), "utf8"));
const U2 = JSON.parse(fs.readFileSync(new URL("./food-347.json", import.meta.url), "utf8")); // task 347: survey foods

test("food searches: what is in a food; ordinary searches ask nothing", () => {
  expect(A.foodQuery("calories in a banana")).toEqual({ n: "cal", foods: ["banana"], one: true });
  expect(A.foodQuery("protein in chicken breast")).toEqual({ n: "protein", foods: ["chicken breast"], one: false });
  expect(A.foodQuery("banana vs apple calories")).toEqual({ n: "cal", foods: ["banana", "apple"], one: false });
  expect(A.foodQuery("How many carbs are in an apple?")).toEqual({ n: "carbs", foods: ["apple"], one: true });
  expect(A.foodQuery("avocado nutrition facts")).toMatchObject({ n: "all", foods: ["avocado"] });
  expect(A.foodQuery("calories in banana vs apple")).toMatchObject({ n: "cal", foods: ["banana", "apple"] });
  for (const q of ["calories burned walking", "calories in a pound", "protein powder", "calorie calculator", "banana republic", "apple stock", "how many calories should i eat a day", "chicken breast recipes", "protein in urine", "low calorie foods", "nutrition degree", "iron man", "banana", "apple vs samsung", "calories", "banana vs banana calories", "nutrition jobs"])
    expect([q, A.foodQuery(q)]).toEqual([q, null]);
  for (const q of ["calories in a banana", "protein in chicken breast", "banana vs apple calories"]) expect(A.snipWord(q)).toBe("food");
});

test("USDA rows -> the exact generic food only", () => {
  const pick = (w) => (S.foodPick(w, U.search[`${w} raw`].foods) || {}).description;
  expect(pick("banana")).toBe("Bananas, raw");
  expect(pick("apple")).toBe("Apples, raw, with skin (Includes foods for USDA's Food Distribution Program)");
  expect(pick("chicken breast")).toBe("Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw");
  // another food named after it ("Rose-apples", "Pepper, banana"), a dish or a baby food is never the answer
  expect(S.foodPick("banana pepper", U.search["banana raw"].foods).description).toBe("Pepper, banana, raw");
  expect(S.foodPick("pepper", U.search["banana raw"].foods)).toBe(null);
  expect(S.foodPick("banana chips", U.search["banana raw"].foods)).toBe(null);
  expect(S.foodPick("rose", U.search["apple raw"].foods)).toBe(null);
  expect(S.foodName("Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw")).toBe("Chicken, breast, skinless, boneless, meat only, raw");
  expect(S.foodPortion(U.food["173944"].foodPortions, "banana")).toEqual({ t: "1 medium", g: 118 });
});

// USDA as the server sees it: the recorded replies by query, counting asks; down = every ask fails
const usda = (mode = "ok") => {
  const asked = [];
  globalThis.fetch = async (u) => {
    const url = new URL(String(u));
    asked.push(url.pathname + url.search.replace(/api_key=[^&]+/, ""));
    if (mode === "down") throw new Error("down");
    if (mode === "429") return new Response("", { status: 429 });
    const q = url.searchParams.get("query"), id = /\/food\/(\d+)$/.exec(url.pathname), fn = url.searchParams.get("dataType") === "Survey (FNDDS)";
    // USDA refused bread's 50 survey rows (HTTP 400, 2026-12-31); its 25 are recorded
    if (fn && q === "bread" && url.searchParams.get("pageSize") === "50") return new Response("<html>400 Bad Request</html>", { status: 400 });
    const j = fn ? U2.search[`fndds:${q}`] : q ? U.search[mode === "apple" ? "apple raw" : q] || U2.search[`sr:${q}`] : id ? U.food[id[1]] : null;
    return j ? new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } }) : new Response("", { status: 404 });
  };
  return asked;
};
const box = async (q) => {
  const fq = A.foodQuery(q), f = await Promise.all(fq.foods.map((w) => S.foodFor(w, fq.one && fq.foods.length === 1)));
  return A.foodAnswer(fq, { f: f.every((x) => x && !x.nf) ? f : null });
};

test("the three searches: the right numbers from USDA, with USDA named", async () => {
  const real = globalThis.fetch;
  try {
    S._foodReset();
    const asked = usda();
    expect(await box("calories in a banana")).toMatchObject({ kind: "food", label: "Banana, raw", src: "USDA FoodData Central", value: "105 calories", parts: ["1 medium (118 g)", "89 per 100 g", "protein 1.3 g", "carbs 26.9 g", "fat 0.4 g", "Bananas, raw"] });
    expect(await box("protein in chicken breast")).toMatchObject({ label: "Chicken breast, raw", value: "22.5 g protein", parts: ["per 100 g", "120 calories", "Chicken, breast, skinless, boneless, meat only, raw"] });
    expect(await box("banana vs apple calories")).toMatchObject({ label: "Banana vs apple, raw", value: "Banana 89 · Apple 52 calories", parts: ["per 100 g", "Bananas, raw", "Apples, raw, with skin"] });
    // the food words only go out; a food asked again is not asked of USDA again
    expect(asked.every((x) => /^\/fdc\/v1\/(?:foods\/search\?query=(?:banana|apple|chicken\+breast|chicken%20breast)(?:\+|%20)raw&|food\/173944\?)/.test(x))).toBe(true);
    const n = asked.length;
    expect(await box("banana calories")).toMatchObject({ value: "89 calories" });
    expect(asked.length).toBe(n);
    expect(S.cardUseful(await box("calories in a banana"), "calories in a banana", {})).toBe("");
  } finally { globalThis.fetch = real; }
});

test("source down, refused or no exact food = no box", async () => {
  const real = globalThis.fetch;
  try {
    S._foodReset(); usda("down");
    expect(await box("calories in a banana")).toBe(null);
    S._foodReset(); const asked = usda("429");
    expect(await box("calories in a banana")).toBe(null);
    expect(await box("calories in an apple")).toBe(null);
    expect(asked.length).toBe(1); // refused: no more asks for an hour
    S._foodReset(); usda("apple"); // USDA answers, but has no exact "rose": the "Rose-apples" row is another food
    expect(await box("calories in a rose")).toBe(null);
    expect(A.foodAnswer(A.foodQuery("calories in a banana"), { f: null })).toBe(null);
  } finally { globalThis.fetch = real; }
});

// Task 347: everyday foods USDA keeps only by kind or as eaten get the survey food that is the food itself, named
test("everyday foods: USDA's survey entry for the food itself, named in the card", async () => {
  const real = globalThis.fetch;
  try {
    S._foodReset();
    const asked = usda();
    expect(await box("calories in rice")).toMatchObject({ label: "Rice, cooked", value: "129 calories", parts: ["per 100 g", "protein 2.7 g", "carbs 28 g", "fat 0.3 g", "Rice, white, cooked"] });
    expect(await box("calories in milk")).toMatchObject({ label: "Milk", parts: expect.arrayContaining(["Milk, average of kinds"]) });
    expect(await box("calories in a tomato")).toMatchObject({ label: "Tomato, raw", parts: ["1 whole (125 g)", "20 per 100 g", "protein 1 g", "carbs 5.1 g", "fat 0.4 g", "Tomatoes, raw, average of kinds"], value: "25 calories" });
    expect(await box("calories in bell pepper")).toMatchObject({ label: "Bell pepper, raw", parts: expect.arrayContaining(["Peppers, raw, average of kinds"]) });
    // SR Legacy first, then the survey foods; the food words only
    expect(asked.filter((x) => /query=rice&/.test(x)).length).toBe(1);
    expect(asked.every((x) => /query=(?:rice|milk|tomato|bell(?:\+|%20)pepper)(?:(?:\+|%20)raw)?&/.test(x))).toBe(true);
    // no plain entry in USDA's 25 rows (its own "Bread, NS as to major flour" is further down) = no card, never "Bread, white"
    expect(await box("calories in bread")).toBe(null);
    // a kind, a dish or a cooked form named after the food is never the food itself
    const rows = U2.search["fndds:rice"].foods;
    expect(S.foodPickSurvey("rice", rows).description).toBe("Rice, cooked, NFS");
    expect(S.foodPickSurvey("fried rice", rows)).toBe(null);
    expect(S.foodPickSurvey("pepper", U2.search["fndds:bell pepper"].foods).description).toBe("Peppers, raw, NFS");
    expect(S.foodPickSurvey("banana pepper", U2.search["fndds:bell pepper"].foods)).toBe(null);
  } finally { globalThis.fetch = real; }
});

test("the weekly answer-box check uses at most 3 of USDA's asks a day", async () => {
  const real = globalThis.fetch;
  try {
    S._foodReset();
    const asked = usda();
    // banana: its search + its portion; apple: its search = 3 asks; then the check may not ask: not judged ("x")
    expect(await S.cxLive("food", { q: "calories in a banana", want: true })).toBe("s");
    expect(await S.cxLive("food", { q: "apple calories", want: true })).toBe("s");
    expect(await S.cxLive("food", { q: "protein in chicken breast", want: true })).toBe("x");
    expect(asked.length).toBe(3);
    // a food it saw before costs nothing; a person's search still asks
    expect(await S.cxLive("food", { q: "banana calories", want: true })).toBe("s");
    expect(await box("protein in chicken breast")).toMatchObject({ value: "22.5 g protein" });
    expect(asked.length).toBe(4);
  } finally { globalThis.fetch = real; }
});

// Task 354 (Alex: "lettuce" showed "Lettuce, red leaf, raw"): a kind named right after the food, in any number of words, is
// one kind of it, not the food people mean; the plain everyday entry is USDA's survey food "Lettuce, raw" (every Lettuce
// entry of USDA's bulk downloads: test/food-354.json)
test("task 354: one kind of a food is never the food: the plain survey entry, else no box", async () => {
  const L = JSON.parse(fs.readFileSync(new URL("./food-354.json", import.meta.url), "utf8"));
  expect(S.foodPick("lettuce", L.sr)).toBe(null);
  expect(S.foodPick("iceberg lettuce", L.sr).description).toBe("Lettuce, iceberg (includes crisphead types), raw");
  expect(S.foodPick("red leaf lettuce", L.sr).description).toBe("Lettuce, red leaf, raw");
  const real = globalThis.fetch;
  try {
    S._foodReset();
    globalThis.fetch = async (u) => {
      const url = new URL(String(u)), fn = url.searchParams.get("dataType") === "Survey (FNDDS)";
      return new Response(JSON.stringify({ foods: url.pathname.endsWith("/search") ? (fn ? L.fndds : L.sr) : [] }), { status: 200, headers: { "content-type": "application/json" } });
    };
    const fq = A.foodQuery("calories in lettuce"), f = await S.foodFor("lettuce", false);
    const a = A.foodAnswer(fq, { f: [f] });
    expect(a.label).toMatch(/^Lettuce, raw\b/);
    expect(a.value).toBe("20 calories");
    globalThis.fetch = async (u) => new Response(JSON.stringify({ foods: new URL(String(u)).searchParams.get("dataType") === "Survey (FNDDS)" ? [] : L.sr }), { status: 200 });
    S._foodReset();
    expect(await S.foodFor("lettuce", false)).toEqual({ nf: true });
  } finally { globalThis.fetch = real; S._foodReset(); }
});
