// Task 332: food calories and nutrients above the results, looked up live at USDA FoodData Central (Alex 2026-12-29: no
// fact tables in the code, the box names its source, source down = no box; only exact generic foods). The replies here
// are USDA's own (test/food-usda.json, recorded 2026-12-30, cut to what the box reads).
import { test, expect } from "bun:test";
import fs from "node:fs";
import * as A from "../files/answers.js";
import * as S from "../files/index.js";
const U = JSON.parse(fs.readFileSync(new URL("./food-usda.json", import.meta.url), "utf8"));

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
    const q = url.searchParams.get("query"), id = /\/food\/(\d+)$/.exec(url.pathname);
    const j = q ? U.search[mode === "apple" ? "apple raw" : q] : id ? U.food[id[1]] : null;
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
