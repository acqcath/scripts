// task 227: "iceland" = the country (Q189) and its main island (Q3740828), close in the meaning shares, split the card
// vote and dropped the card. A country and its own main island now count as one meaning (server/03 islandOf ->
// answers meanLead). FAILS on v474: no `of` on the island, and 0.4 vs 0.35 is "a coin flip", no card. The card on the
// page itself: test/page.test.js "page: task 227".
import { test, expect } from "bun:test";
const S = await import("../files/index.js");
import * as A from "../files/answers.js";

const item = (id) => ({ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { "entity-type": "item", id } } } });
const ents = {
  Q189: { claims: { P31: [item("Q3624078"), item("Q6256")], P706: [item("Q21195"), item("Q3740828")] } },
  Q3740828: { claims: { P31: [item("Q23442")], P17: [item("Q35"), item("Q189")] } },
  Q721810: { claims: { P31: [item("Q507619")] } },
  Q9: { claims: { P31: [item("Q23442")], P17: [item("Q30")] } }, // an island named the same in another country
};
const alts = [
  { id: "Q189", label: "Iceland", desc: "Nordic island country in the North Atlantic Ocean", wiki: "Iceland" },
  { id: "Q3740828", label: "Iceland", desc: "main island of the Republic of Iceland", wiki: "Iceland (island)" },
  { id: "Q721810", label: "Iceland", desc: "British supermarket chain", wiki: "Iceland (supermarket)" },
  { id: "Q9", label: "Iceland", desc: "island in Alaska", wiki: "Iceland (Alaska)" },
];

test("task 227: a country's own main island is marked as part of it, nothing else is", () => {
  const out = S.islandOf(alts, ents);
  expect(out.map((a) => a.of || "")).toEqual(["", "Q189", "", ""]);
  // no country among the meanings: no mark
  expect(S.islandOf(alts.slice(1), ents).every((a) => !a.of)).toBe(true);
});

test("task 227: in the card vote a country and its own main island are one meaning, a shop is not", () => {
  const ch = [{ text: "country", id: "Q189", sc: 0.4 }, { text: "island", id: "Q3740828", of: "Q189", sc: 0.35 }, { text: "shop", id: "Q721810", sc: 0.25 }];
  expect(A.meanLead(ch, ch[0])).toBe(true);
  expect(A.meanLead(ch.map((c) => ({ ...c, of: undefined })), ch[0])).toBe(false); // two really different meanings: still no card
  // the island's link reaches the chips and the row the page votes with
  const al = S.islandOf(alts, ents), ms = { Q189: 0.4, Q3740828: 0.35, Q721810: 0.2, Q9: 0.05 };
  const chips = A.meaningSwitch("iceland", al, [], ms), row = A.meaningRow(chips, "iceland", "iceland");
  expect(row[0].id).toBe("Q189");
  expect(A.meanLead(chips, row[0])).toBe(true);
});
