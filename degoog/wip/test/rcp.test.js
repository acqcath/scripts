// Round 5 "Top recipes" (task 85): rows off the pages' Recipe data, and the card's data
process.env.CT_NO_TIMERS = "1";
import { test, expect } from "bun:test";
import * as A from "../files/answers.js";
import * as S from "../files/index.js";

const page = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const rec = (name, extra) => S.qvFrom(page({ "@type": "Recipe", name, ...extra }), "https://r.ex/p");

test("recipe rows: rating, time, calories off the page; a list needs 2, shows 3", () => {
  const a = S.recipeRow(rec("Banana Bread", { totalTime: "PT1H10M", aggregateRating: { ratingValue: 4.8, ratingCount: 12431 }, nutrition: { calories: "229.5 kcal" } }), "https://a.ex/b");
  expect(a).toEqual({ n: "Banana Bread", u: "https://a.ex/b", r: "4.8 ★ (12,431)", t: "1 hr 10 min", c: "229 cal" });
  expect(S.recipeRow(rec("Bare", { recipeYield: "4" }), "https://a.ex/c")).toBe(null); // nothing to compare by
  expect(S.recipeRow(S.qvFrom(page({ "@type": "Product", name: "Pan", brand: "x" }), "https://a.ex/d"), "https://a.ex/d")).toBe(null);
  expect(rec("Kj", { recipeYield: "4", nutrition: { calories: "1200 kJ" } }).facts).toEqual([["Serves", "4"]]); // another unit is not calories
  expect(S.recipeList([a, undefined, null])).toBe(null);
  expect(S.recipeList([a, null, a, a, a]).list.length).toBe(3);
  const card = A.recipesAnswer([a, { n: "B", u: "https://b.ex/", r: "4.0 ★ (87)", t: "", c: "" }, { n: "x", u: "javascript:1" }]);
  expect(card.rows.map((x) => x.facts)).toEqual(["4.8 ★ (12k) · 1 hr 10 min · 229 cal", "4.0 ★ (87)"]);
  expect(A.recipesAnswer([a])).toBe(null);
});

test("drink recipes (task 99): ingredients with amounts + one line of method; no time/serves/rating; food unchanged", () => {
  const d = rec("Classic Margarita", { recipeCategory: "Cocktail", totalTime: "PT5M", recipeYield: "1", aggregateRating: { ratingValue: 4.9, ratingCount: 900 }, recipeIngredient: ["2 oz tequila", "1 oz lime juice", "0.5 oz triple sec"], recipeInstructions: [{ "@type": "HowToStep", text: "Shake with ice. Strain into a glass." }] });
  const r = S.recipeRow(d, "https://a.ex/m");
  expect(r).toEqual({ n: "Classic Margarita", u: "https://a.ex/m", drink: 1, i: ["2 oz tequila", "1 oz lime juice", "0.5 oz triple sec"], m: "Shake with ice." });
  expect(S.recipeList([r]).list.length).toBe(1);
  expect(S.recipeRow(rec("Mystery Cocktail", { recipeCategory: "Drink" }), "https://a.ex/n")).toBe(null); // no ingredients: no row
  const card = A.recipesAnswer([r]);
  expect(card.rows[0].ing).toBe("2 oz tequila · 1 oz lime juice · 0.5 oz triple sec");
  expect(card.rows[0].how).toBe("Shake with ice.");
  expect(S.recipeRow(rec("Banana Bread", { totalTime: "PT1H", recipeIngredient: ["2 eggs", "flour"] }), "https://a.ex/b").drink).toBe(undefined);
});
