// report 1798134615025: a product search whose first result is its own site got an answer repeating the site's pitch.
import { test, expect } from "bun:test";
const S = await import("../files/index.js");
const R = (t, u) => ({ t, s: "text about it", u });
const own = [R("Lumo Notes: smart notes", "https://www.lumonotes.com/"), R("Lumo Notes review", "https://blog.example.org/lumo"), R("x", "https://forum.example.net/t")];
test("own site first: the model is told not to repeat its pitch", () => {
  expect(S.aiwOwn("lumo notes ai", own)).toBe(true);
  const m = S.aiwMsgs({ q: "lumo notes ai", rs: own, size: "medium", f: "", h: [] }).msgs;
  expect(JSON.stringify(m)).toContain("own website");
});
test("other searches and follow-ups are unchanged", () => {
  expect(S.aiwOwn("lumo notes", [R("a", "https://blog.example.org/x")])).toBe(false);
  expect(S.aiwOwn("tallest bridge", [R("Bridge", "https://en.wikipedia.org/wiki/Bridge")])).toBe(false);
  expect(JSON.stringify(S.aiwMsgs({ q: "lumo notes", rs: own, size: "medium", f: "is it free", h: [], base: "" }).msgs)).not.toContain("own website");
});
