import { test, expect } from "bun:test";
import * as A from "../files/answers.js";
const now = Date.parse("2026-12-11T12:00:00Z");
test("flight searches: a number with an airline; other things with letters and digits don't", () => {
  expect(A.fltQuery("UA 123")).toEqual({ n: "UA123", label: "UA 123", soft: true });
  expect(A.fltQuery("ua123 flight status")).toEqual({ n: "UA123", label: "UA 123", soft: false });
  expect(A.fltQuery("delta flight 45")).toMatchObject({ n: "DL45", soft: false });
  expect(A.fltQuery("southwest 1432")).toMatchObject({ n: "WN1432", soft: true });
  expect(A.fltQuery("flight status B6 616").n).toBe("B6616");
  for (const q of ["united 93", "delta 8", "as 400", "tk 421", "la 2028", "fr 24", "a380", "m1 max", "united states 2026", "area 51", "flight 93", "flights to boston", "american 17", "constructor 123"]) expect([q, A.fltQuery(q)]).toEqual([q, null]);
});
const T = (u, l) => ({ utc: u, local: l });
const leg = (status, rev) => ({ number: "UA 123", status, airline: { name: "United" },
  departure: { airport: { iata: "PIT", municipalityName: "Pittsburgh" }, scheduledTime: T("2026-12-11 11:05Z", "2026-12-11 06:05-05:00"), ...(rev ? { revisedTime: T("2026-12-11 11:30Z", "2026-12-11 06:30-05:00") } : {}), terminal: "B", gate: "12" },
  arrival: { airport: { iata: "ORD", municipalityName: "Chicago" }, scheduledTime: T("2026-12-11 13:10Z", "2026-12-11 07:10-06:00") } });
test("flight reply -> card: delayed, scheduled, in the air, problems", async () => {
  const S = await import("../files/index.js");
  const q = A.fltQuery("UA 123");
  const a = A.fltAnswer(q, { f: S.fltPick([leg("Expected", true)], now) }, now);
  expect(a).toMatchObject({ ok: true, label: "UA 123 · United", chip: "Delayed 25 min", tone: "late", at: 0, day: "Dec 11" });
  expect(a.dep).toMatchObject({ code: "PIT", t: "6:30", ap: "AM", was: "6:05 AM", gate: "Terminal B · Gate 12" });
  expect(A.fltAnswer(q, { f: S.fltPick([leg("Expected")], now) }, now).chip).toBe("Scheduled");
  const e = A.fltAnswer(q, { f: S.fltPick([leg("EnRoute")], now) }, now);
  expect(e.chip).toBe("In the air");
  expect(e.at).toBeGreaterThan(0.3);
  expect(A.fltAnswer(q, { f: { nf: true } }).msg).toBe("Not found");
  expect(A.fltAnswer(q, { f: { key: true } }).msg).toBe("Key not accepted");
  expect(A.fltAnswer(q, null).msg).toBe("No reply");
  expect(A.fltAnswer(q, undefined).wait).toBe(true);
});
test("no key: nothing is asked of the provider; the key field is a secret", async () => {
  const S = await import("../files/index.js");
  expect(S.fltKeySet("")).toBe(false);
  expect(await S.fltFor("UA123")).toBe(null);
  expect(S.default.settingsSchema.find((x) => x.key === "flightKey")).toMatchObject({ type: "password", secret: true });
});
