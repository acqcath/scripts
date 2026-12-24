// task 227: "iceland" = the country (Q189) and its main island (Q3740828), close in the meaning shares, split the card
// vote and dropped the card. A country and its own main island now count as one meaning (server/03 islandOf ->
// answers meanLead). FAILS on v474: no `of` on the island, and 0.4 vs 0.35 is "a coin flip", no card.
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

test("task 227: \"iceland\" shows the country card when the country and its island split the results", () => {
  const ms = { Q189: 0.4, Q3740828: 0.35, Q721810: 0.2, Q9: 0.05 };
  const country = { qid: "Q189", title: "Iceland", name: "Iceland", type: "place", desc: "Nordic island country in the North Atlantic Ocean", facts: [{ k: "Capital", v: "Reykjavík" }, { k: "Population", v: "387,758" }, { k: "Area", v: "102,775 km²" }], site: "" };
  const island = { qid: "Q3740828", title: "Iceland (island)", name: "Iceland", type: "place", desc: "main island of the Republic of Iceland", facts: [{ k: "Country", v: "Iceland" }, { k: "Area", v: "101,826 km²" }], site: "" };
  const kp0 = { ...country, alts: S.islandOf(alts, ents), cards: { Q3740828: island }, ms };
  const rs = [["https://en.wikipedia.org/wiki/Iceland", "Iceland - Wikipedia", "Iceland is a Nordic island country"], ["https://visiticeland.com/", "Visit Iceland", "the official travel guide to Iceland"], ["https://www.lonelyplanet.com/iceland", "Iceland travel", "Lonely Planet"], ["https://x.example.com/a", "Iceland trip planner", "plan your trip to Iceland"], ["https://y.example.com/b", "Best hotels in Iceland", "where to stay"]].map(([url, title, snippet]) => ({ url, title, snippet }));
  expect(S.smCard("iceland", rs, kp0, null, null)).toMatchObject({ from: "kp", kind: "place", name: "Iceland" });
  // two really different meanings at the same split still give no card (the shop is no part of the country)
  const shop = { ...kp0, alts: kp0.alts.map((a) => ({ ...a, of: undefined })), ms: { Q189: 0.4, Q721810: 0.35, Q3740828: 0.2, Q9: 0.05 } };
  const o = {};
  expect(S.smCard("iceland", rs, shop, null, null, o)).toBe(null);
  expect(o.lost).toMatch(/^meaning/);
  // the vote alone
  const ch = [{ text: "country", id: "Q189", sc: 0.4 }, { text: "island", id: "Q3740828", of: "Q189", sc: 0.35 }, { text: "shop", id: "Q721810", sc: 0.25 }];
  expect(A.meanLead(ch, ch[0])).toBe(true);
  expect(A.meanLead(ch.map((c) => ({ ...c, of: undefined })), ch[0])).toBe(false);
});
