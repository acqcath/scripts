// task 165 card exam (offline part; the PC's exam runs the same check on live public searches): per kind, a public
// search where the card must show and look-alikes where it must not (the AI answer keeps the box). FAILS on v403
// (no CT.cardGood: every card that was about the right thing showed, however weak).
import { test, expect } from "bun:test";
import * as A from "../files/answers.js";
const kp = (type, name, desc, facts, more) => A.kpGlance({ title: name, name, desc, type, facts: facts.map(([k, v]) => ({ k, v })), ...(more ? { more: more.map(([k, v]) => ({ k, v })) } : {}) }, name);
const shows = (g, q) => expect([q, A.cardGood(g, q)]).toEqual([q, ""]);
const ai = (g, q, why) => expect([q, A.cardGood(g, q)]).toEqual([q, why]);

test("card exam: structure (landmark), asked field + must-have", () => {
  const g = kp("structure", "Eiffel Tower", "tower in Paris, France", [["Location", "Paris"], ["Height", "330 m"], ["Opened", "1889"]]);
  shows(g, "eiffel tower"); shows(g, "how tall is the eiffel tower"); shows(g, "eiffel tower height"); shows(g, "where is the eiffel tower");
  ai(g, "eiffel tower opening hours", "asks Hours"); ai(g, "eiffel tower ticket price", "asks Price");
  ai(kp("structure", "Big Ben", "clock tower", [["Height", "96 m"]]), "big ben", "no Location");
});
test("card exam: people, works; the cut kinds (task 348) have no kind at all", () => {
  for (const k of ["place", "company", "show", "song", "album", "book", "software", "medication", "product", "business"]) expect([k, A.cardKind(k)]).toEqual([k, ""]);
  const per = kp("person", "Ada Quillborn", "novelist", [["Born", "1950"], ["Known for", "Glass Rivers"]], [["Spouse", "J. Doe"]]);
  shows(per, "ada quillborn"); shows(per, "how old is ada quillborn"); shows(per, "ada quillborn husband");
  ai(per, "ada quillborn net worth", "asks Net worth"); ai(per, "ada quillborn height", "asks Height");
  ai(kp("person", "Ada Quillborn", "novelist", [["Known for", "Glass Rivers"]]), "ada quillborn", "no Born");
  const film = kp("film", "Ice Age", "2002 animated film", [["Released", "2002"], ["Director", "Chris Wedge"], ["Length", "81 min"]]);
  shows(film, "ice age"); shows(film, "ice age runtime"); ai(film, "ice age cast", "asks Starring");
  ai(kp("film", "Ice Age", "2002 film", [["Released", "2002"]]), "ice age", "no Director");
  const rec = A.ldGlance({ kind: "recipe", title: "Pancakes", url: "https://r.ex/p", facts: [["Total time", "20 min"], ["Serves", "4"], ["Calories", "220"]] }, "pancakes");
  shows(rec, "pancakes"); shows(rec, "pancakes calories"); ai(A.ldGlance({ kind: "recipe", title: "Pancakes", url: "https://r.ex/p", facts: [["Serves", "4"], ["Rating", "4.5"]] }, "pancakes"), "pancakes", "no Total time");
});
test("card exam: a repo / package / paper card (no kind) is held only to the asked field", () => {
  const g = A.srcGlance({ name: "lodash", what: "JavaScript utility library", facts: [{ k: "Latest version", v: "4.17.21" }], src: { t: "GitHub", u: "https://github.com/lodash/lodash" } }, "lodash");
  shows(g, "lodash"); shows(g, "lodash version"); ai(g, "lodash price", "asks Price");
});
