// task 275: a page, article or site title the answer names must be a phrase of the results it was given.
import { test, expect } from "bun:test";
const S = await import("../files/index.js");
const R = (t, s, u) => ({ t, s, u });
const rs = [R("Home appliance - Wikipedia", "A home appliance is a machine for household tasks. See Electric Appliance Safety.", "https://en.wikipedia.org/wiki/Home_appliance")];
const h = S.aiwHay("home appliance", rs);
test("task 275: a made-up article title is dropped, real ones kept", () => {
  expect(S.aiwCheck('There is a Wikipedia article called Electrical Appliances.', h)).toBe(false);
  expect(S.aiwCheck('See the article "Electrical Appliances" for more.', h)).toBe(false);
  expect(S.aiwCheck('There is a Wikipedia article called Home Appliance.', h)).toBe(true);
  expect(S.aiwCheck('See the page "Electric Appliance Safety" for more.', h)).toBe(true);
  expect(S.aiwCheck("A home appliance is a machine for household tasks.", h)).toBe(true);
});
