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
test("card exam: product needs its price; a field the search names must be on it", () => {
  const p = (price, specs) => A.prodGlance({ name: "Galaxy S24", brand: "Samsung", url: "https://www.samsung.com/s24", price, rating: null, specs, rel: "" }, "galaxy s24");
  const full = p({ lo: 799, hi: 799, cur: "USD" }, [["Weight", "167 g"], ["Battery life", "4000 mAh"]]);
  shows(full, "galaxy s24"); shows(full, "galaxy s24 price"); shows(full, "galaxy s24 weight"); shows(full, "how much is the galaxy s24");
  ai(full, "galaxy s24 height", "asks Height"); ai(full, "galaxy s24 review", "asks Rating");
  ai(p(null, [["Weight", "167 g"], ["Battery life", "4000 mAh"]]), "galaxy s24", "no Price");
  ai(p(null, [["Battery life", "4000 mAh"]]), "galaxy s24 weight", "asks Weight");
});
test("card exam: business needs hours and address", () => {
  const b = (facts) => A.ldGlance({ kind: "place", title: "Powell's Books", url: "https://www.powells.com", facts }, "powell's books");
  const full = b([["Address", "1005 W Burnside St"], ["Hours", "10 AM–9 PM"], ["Phone", "503-228-4651"]]);
  shows(full, "powell's books"); shows(full, "powell's books portland hours"); shows(full, "powell's books phone number");
  ai(b([["Address", "1005 W Burnside St"], ["Phone", "503-228-4651"]]), "powell's books", "no Hours");
  ai(b([["Address", "1005 W Burnside St"], ["Phone", "503-228-4651"]]), "powell's books hours", "asks Hours");
});
test("card exam: people, places, works, software", () => {
  const per = kp("person", "Ada Quillborn", "novelist", [["Born", "1950"], ["Known for", "Glass Rivers"]], [["Spouse", "J. Doe"]]);
  shows(per, "ada quillborn"); shows(per, "how old is ada quillborn"); shows(per, "ada quillborn husband");
  ai(per, "ada quillborn net worth", "asks Net worth"); ai(per, "ada quillborn height", "asks Height");
  ai(kp("person", "Ada Quillborn", "novelist", [["Known for", "Glass Rivers"]]), "ada quillborn", "no Born");
  const pl = kp("place", "Iceland", "island country in the North Atlantic", [["Population", "387,758"], ["Area", "103,000 km²"]]);
  shows(pl, "population of iceland"); shows(pl, "iceland"); ai(kp("place", "Iceland", "country", [["Area", "103,000 km²"]]), "iceland", "no Population");
  const song = kp("song", "Something", "song by George Harrison", [["Artist", "The Beatles"], ["Album", "Abbey Road"], ["Released", "1969"]]);
  shows(song, "something"); shows(song, "something beatles release date"); ai(kp("song", "Something", "song", [["Released", "1969"]]), "something", "no Artist");
  const alb = kp("album", "Thriller", "album by Michael Jackson", [["Artist", "Michael Jackson"], ["Released", "1982"]]);
  shows(alb, "thriller album"); // the kind word is the card's own word, not a field asked
  const film = kp("film", "Ice Age", "2002 animated film", [["Released", "2002"], ["Director", "Chris Wedge"], ["Length", "81 min"]]);
  shows(film, "ice age"); shows(film, "ice age runtime"); ai(film, "ice age cast", "asks Starring");
  ai(kp("film", "Ice Age", "2002 film", [["Released", "2002"]]), "ice age", "no Director");
  const show = kp("show", "The Price Is Right", "American game show", [["First aired", "1956"], ["Network", "CBS"]]);
  shows(show, "the price is right"); // a field word inside the name asks nothing
  const sw = kp("software", "Blender", "3D computer graphics software", [["Made by", "Blender Foundation"], ["Latest version", "4.3"], ["Runs on", "Windows, macOS, Linux"]]);
  shows(sw, "blender"); shows(sw, "blender latest version"); ai(kp("software", "Blender", "software", [["Made by", "Blender Foundation"]]), "blender", "no Runs on");
  const rec = A.ldGlance({ kind: "recipe", title: "Pancakes", url: "https://r.ex/p", facts: [["Total time", "20 min"], ["Serves", "4"], ["Calories", "220"]] }, "pancakes");
  shows(rec, "pancakes"); shows(rec, "pancakes calories"); ai(A.ldGlance({ kind: "recipe", title: "Pancakes", url: "https://r.ex/p", facts: [["Serves", "4"], ["Rating", "4.5"]] }, "pancakes"), "pancakes", "no Total time");
});
test("card exam: a repo / package / paper card (no kind) is held only to the asked field", () => {
  const g = A.srcGlance({ name: "lodash", what: "npm package", facts: [{ k: "Latest version", v: "4.17.21" }], src: { t: "npm", u: "https://www.npmjs.com/package/lodash" } }, "lodash");
  shows(g, "lodash"); shows(g, "lodash version"); ai(g, "lodash price", "asks Price");
});
