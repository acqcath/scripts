// task 249 (found/245: Price on 20 of 269 product cards): a Wikidata product card takes the shops' price (shopPrice) when
// the page product is the same product. FAILS before task 249 (no priceFill). Made-up product.
process.env.CT_NO_TIMERS = "1";
import { test, expect } from "bun:test";
import * as A from "../files/answers.js";

const card = (name) => A.kpGlance({ title: name, name, type: "product", desc: "smartwatch", facts: [{ k: "Made by", v: "Zorbco" }, { k: "Released", v: "2031" }], photo: "" }, name);
const v = (name) => ({ name, brand: "Zorbco", price: { lo: 329, hi: 329, cur: "USD", list: true, us: [] }, specs: [] });

test("product card shows the shops' price only for the same product", () => {
  const price = (g) => (g.facts.find((f) => f.k === "Price") || {}).v;
  expect(price(card("Zorb Watch 3"))).toBe(undefined);
  expect(price(A.priceFill(card("Zorb Watch 3"), v("Zorb Watch 3")))).toBe("$329");
  expect(price(A.priceFill(card("Zorb Watch 3"), v("Zorbco Zorb Watch 3")))).toBe("$329"); // brand word aside
  expect(price(A.priceFill(card("Zorb Watch 3"), v("Zorb Watch 3 Pro")))).toBe(undefined); // another model: never its price
  expect(price(A.priceFill(card("Zorb Watch 3"), { ...v("Zorb Watch 3"), price: null }))).toBe(undefined);
});

test("the server's copy gives the same card", async () => {
  const S = await import("../files/index.js");
  const g = S.pcPrice(card("Zorb Watch 3"), v("Zorb Watch 3"));
  expect(g.facts[0]).toEqual({ k: "Price", v: "$329" });
  expect(S.pcPrice(card("Zorb Watch 3"), v("Zorb Watch 3 Pro")).facts.some((f) => f.k === "Price")).toBe(false);
});
