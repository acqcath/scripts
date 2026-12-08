// task 24 step 1: next-word counts per card kind (server/16-actw.js)
import { test, expect } from "bun:test";
const S = await import("../files/index.js");

test("actw: the words added right after the name, filler, numbers and other searches left out", () => {
  expect(S.actWords("Blinding Lights", ["blinding lights", "blinding lights lyrics", "blinding lights 2019", "blinding lights of the city", "blinding lights lyrics meaning", "blinding light show", "Blinding Lights  Chords"])).toEqual(["lyrics", "chords"]);
});
test("actw: 24 different names per card kind", () => {
  for (const v of Object.values(S.ACTW_NAMES)) expect(new Set(v.split(",")).size).toBe(24);
});
test("actw: unreachable suggestions keep the place; then every name is asked once and counted, saved and read back", async () => {
  S._actwSet({ gap: 0 });
  S._probeSet({ idle: 0 });
  await S.actwKick(async () => []);
  expect(S.ACTW.i).toBe(0);
  let asked = 0;
  const ask = async (n) => { asked++; return [n, `${n} lyrics`, `${n} chords`]; };
  await S.actwKick(ask);
  const all = Object.keys(S.ACTW_NAMES).length * 24;
  expect(asked).toBe(all);
  await S.actwKick(ask);
  expect(asked).toBe(all);
  expect(S.actwStatus().song).toBe("n24 lyrics=24/24 chords=0/24");
  const snap = JSON.parse(JSON.stringify(S.ctrSnap()));
  S.ACTW.i = 0; S.ACTW.k = {};
  S.ctrApply(snap);
  expect(S.actwStatus().at).toBe(`${all}/${all}`);
});
