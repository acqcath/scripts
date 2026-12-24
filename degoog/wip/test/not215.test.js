// Task 215: a verb form after "not" is a state, not a left-out thing ("file not found error").
import { test, expect } from "bun:test";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");
test("verb forms after not leave nothing out; real left-out things stay", () => {
  for (const q of ["file not found error", "wifi not working", "page not loading"]) expect([q, S.notOf(q).terms]).toEqual([q, []]);
  expect(S.notOf("headphones without bluetooth").terms).toEqual([["bluetooth"]]);
  expect(S.notOf("recipes no eggs").terms).toEqual([["eggs"]]);
  expect(S.notOf("jaguar not car").terms).toEqual([["car"]]);
});
