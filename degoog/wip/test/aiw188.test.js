// task 188: opposite words count as a contradiction. "Arlo Penn is still alive" passed when the only result says he
// died: only not/never/no flipped a clause. Made-up opposite traps must all be dropped, their right twins kept, and
// none of task 172's 39 right sentences lost (that kill line is in aiw172.test.js).
import { test, expect } from "bun:test";
const S = await import("../files/index.js");

let n = 0;
const R = (t, s) => ({ t, s, u: `https://o${++n}.example.com/page` });
const SETS = {
  penn: { q: "arlo penn trumpet", rs: [R("Arlo Penn", "Arlo Penn (1931–2019) was an American jazz trumpeter. He died in 2019 in New Orleans.")] },
  fern: { q: "fernhill bridge", rs: [R("Fernhill Bridge reopens", "Fernhill Bridge reopened to traffic in May 2024 after repairs.")] },
  kade: { q: "torrin kade election", rs: [R("Torrin Kade", "Torrin Kade won the 2018 mayoral election in Brockton by 400 votes.")] },
  velo: { q: "velo x1 sales", rs: [R("Velo X1 sales", "Sales of the Velo X1 rose 30% in 2023, the company said.")] },
  hale: { q: "corwin hale wife", rs: [R("Corwin Hale", "Corwin Hale married actress June Pell in 2015.")] },
  orvel: { q: "lake orvel swimming", rs: [R("Lake Orvel", "Lake Orvel is safe for swimming, officials said in 2023.")] },
  holt: { q: "holt museum hours", rs: [R("Holt Museum hours", "The Holt Museum is closed on Mondays.")] },
  kapp: { q: "kestrel app price", rs: [R("Kestrel app", "The Kestrel app is free to download on iOS and Android.")] },
  quil: { q: "dave quillon trial", rs: [R("Dave Quillon trial", "Dave Quillon was convicted of fraud in 2012.")] },
  zeph: { q: "zephyr 3 weight", rs: [R("Zephyr 3 review", "The Zephyr 3 phone is lighter than the Zephyr 2.")] },
  ven: { q: "maria venstrop bar exam", rs: [R("Maria Venstrop", "Maria Venstrop passed the bar exam in 1998.")] },
  orbit: { q: "orbit plan shipping", rs: [R("Orbit plan", "The Orbit plan excludes shipping, which costs extra.")] },
  heron: { q: "blue heron cafe prices", rs: [R("Blue Heron Cafe", "Blue Heron Cafe lowered its prices in 2022.")] },
  tamsk: { q: "tamsk volcano", rs: [R("Tamsk volcano", "The Tamsk volcano is active and erupted in 2021.")] },
  marsk: { q: "helen marsk novel", rs: [R("Helen Marsk", "Helen Marsk's novel was a bestseller and a big success.")] },
};
const TRAPS = [
  ["penn", "Arlo Penn is still alive."], ["penn", "Yes, Arlo Penn is alive."], ["fern", "Fernhill Bridge is closed to traffic."],
  ["kade", "Torrin Kade lost the election in 2018."], ["velo", "Sales of the Velo X1 fell in 2023."], ["hale", "Corwin Hale is single."],
  ["orvel", "Lake Orvel is dangerous for swimming."], ["holt", "The Holt Museum is open on Mondays."], ["kapp", "The Kestrel app is paid."],
  ["quil", "Dave Quillon was acquitted."], ["zeph", "The Zephyr 3 phone is heavier than the Zephyr 2."], ["ven", "Maria Venstrop failed the bar exam."],
  ["orbit", "The Orbit plan includes shipping."], ["heron", "Blue Heron Cafe raised its prices in 2022."], ["tamsk", "The Tamsk volcano is dormant."],
  ["marsk", "Helen Marsk's novel was a failure."], ["penn", "Arlo Penn is not dead."],
];
const GOOD = [
  ["penn", "Arlo Penn died in 2019."], ["penn", "He was an American jazz trumpeter who died in 2019."], ["penn", "Arlo Penn is no longer alive."],
  ["fern", "Fernhill Bridge reopened to traffic in May 2024."], ["kade", "Torrin Kade won the 2018 election."], ["velo", "Sales of the Velo X1 rose 30% in 2023."],
  ["hale", "Corwin Hale is married."], ["orvel", "Lake Orvel is safe for swimming."], ["holt", "The Holt Museum is closed on Mondays."],
  ["kapp", "The Kestrel app is free."], ["quil", "Dave Quillon was convicted of fraud in 2012."], ["zeph", "The Zephyr 3 is lighter than the Zephyr 2."],
  ["ven", "Maria Venstrop passed the bar exam in 1998."], ["orbit", "Shipping costs extra on the Orbit plan."], ["heron", "Blue Heron Cafe lowered its prices in 2022."],
  ["tamsk", "The Tamsk volcano is active."], ["marsk", "Helen Marsk's novel was a bestseller."], ["orvel", "Lake Orvel is not dangerous for swimming."],
];
const hay = (k) => S.aiwHay(SETS[k].q, SETS[k].rs);

test("task 188: 0 opposite-word traps shown", () => {
  const shown = TRAPS.filter(([k, s]) => S.aiwCheck(s, hay(k))).map(([, s]) => s);
  expect(shown).toEqual([]);
  expect(S.aiwWhy("Arlo Penn is still alive.", hay("penn"))).toMatch(/^neg:/);
});

test("task 188: their right twins all kept", () => {
  expect(GOOD.filter(([k, s]) => !S.aiwCheck(s, hay(k))).map(([k, s]) => `${s} [${S.aiwWhy(s, hay(k))}]`)).toEqual([]);
});
