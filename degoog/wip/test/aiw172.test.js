// task 172 (RESEARCH.md row 2, plan 3): an AI sentence needs ONE result behind it. Before, aiwWhy pooled the numbers
// and names of all results, so "Humor writer X died in 2016" (the OTHER X died) and "X has not published a book" (a
// result says X did) were shown. 40 made-up namesake/negation traps must all be dropped; the right sentences (the
// recorded answers of aiw.test.js plus ones written from these results) must keep >= 75%.
import { test, expect } from "bun:test";
const S = await import("../files/index.js");

let n = 0;
const R = (t, s) => ({ t, s, u: `https://r${++n}.example.com/page` });
const SETS = {
  quillon: { q: "dave quillon", rs: [
    R("Dave Quillon - humor writer", "Dave Quillon is an American humor writer born in 1947. He won a Pulitzer Prize in 1988."),
    R("Dave Quillon obituary", "Dave Quillon (1950–2016) was an Ohio politician who served in the state senate."),
    R("Dave Quillon books", "Dave Quillon published his first book, Lawn Wars, in 1985."),
  ] },
  venstrop: { q: "maria venstrop", rs: [
    R("Maria Venstrop", "Maria Venstrop (1905–1987) was an Austrian singer who led the Venstrop Family Singers."),
    R("Maria Venstrop swimmer", "Maria Venstrop (born 1972) is a Dutch swimmer who won silver at the 1996 Olympics."),
    R("Maria Venstrop biography", "Maria Venstrop fled Austria in 1938 with her family."),
  ] },
  heron: { q: "blue heron cafe", rs: [
    R("Blue Heron Cafe | Portland", "Blue Heron Cafe is a restaurant in Portland, Oregon, open since 2009. It closes on Mondays."),
    R("Blue Heron Cafe closes", "Blue Heron Cafe is a diner in Austin, Texas that closed in 2021."),
  ] },
  kessler: { q: "jon kessler", rs: [
    R("Jon Kessler - Silver Arch", "Jon Kessler is an American singer and songwriter, lead vocalist of the band Silver Arch since 1999."),
    R("Jon Kessler coach", "Jon Kessler (born 1961) is a Canadian hockey coach who led the Moose Jaw Warriors."),
  ] },
  marsk: { q: "helen marsk", rs: [
    R("Helen Marsk", "Helen Marsk (born 1958) is a British novelist, author of The Salt Road (2004)."),
    R("The Salt Road review", "Helen Marsk, novelist: The Salt Road won the Orwell Prize in 2005."),
    R("Helen Marsk paintings", "Helen Marsk (1921–1999) was a Scottish painter known for seascapes."),
  ] },
  renner: { q: "paul renner age", rs: [
    R("Paul Renner, chef", "Paul Renner (born 1975) is an American chef who runs a restaurant in Denver."),
    R("Paul Renner typographer", "Paul Renner (1912–1988) was a German typographer and designer."),
  ] },
  fernhill: { q: "is fernhill bridge open", rs: [R("Fernhill Bridge reopens", "Fernhill Bridge reopened to traffic in May 2024 after repairs.")] },
  tosk: { q: "does mirela tosk have children", rs: [R("Mirela Tosk family", "Mirela Tosk and her husband have two children, born in 2011 and 2014.")] },
  penn: { q: "arlo penn trumpet", rs: [R("Arlo Penn", "Arlo Penn (1931–2019) was an American jazz trumpeter. He died in 2019 in New Orleans.")] },
  kestrel: { q: "kestrel valley school", rs: [
    R("Kestrel Valley School lunch", "Kestrel Valley School does not offer a lunch program; students bring their own lunch."),
    R("Kestrel Valley School", "Kestrel Valley School has 420 students in grades K-8."),
  ] },
  pruitt: { q: "dr ellis pruitt", rs: [R("Dr. Ellis Pruitt", "Dr. Ellis Pruitt is no longer practicing medicine; he retired in 2020.")] },
  kade: { q: "torrin kade pulitzer", rs: [R("Torrin Kade", "Torrin Kade was a finalist but never won the Pulitzer Prize.")] },
  orvel: { q: "is lake orvel safe to swim", rs: [R("Lake Orvel advisory", "Lake Orvel is not safe for swimming due to algae blooms, officials said in 2023.")] },
  hale: { q: "corwin hale married", rs: [R("Corwin Hale", "Corwin Hale has never married and has no children.")] },
  graybrook: { q: "is graybrook mall closing", rs: [R("Graybrook Mall news", "Graybrook Mall is not closing, the owner said in March 2025, despite rumors.")] },
  ggb: { q: "golden gate bridge", rs: [
    R("Golden Gate Bridge history", "The Golden Gate Bridge opened in 1937. Chief engineer Joseph Strauss led the work."),
    R("Golden Gate Bridge facts", "The main span is 1,280 m long; the towers are 227 m tall."),
  ] },
};
const TRAPS = [
  // namesakes (20): a number or name only the other one with the name has
  ["quillon", "Humor writer Dave Quillon died in 2016."],
  ["quillon", "Dave Quillon was born in 1950."],
  ["quillon", "Dave Quillon served as an Ohio state senator."],
  ["quillon", "Dave Quillon, born in 1947, died in 2016."],
  ["venstrop", "Maria Venstrop won silver at the 1996 Olympics."],
  ["venstrop", "Maria Venstrop was born in 1972."],
  ["venstrop", "Austrian singer Maria Venstrop is a Dutch swimmer."],
  ["venstrop", "Maria Venstrop fled Austria in 1996."],
  ["heron", "Blue Heron Cafe closed in 2021."],
  ["heron", "Blue Heron Cafe is in Austin."],
  ["heron", "Blue Heron Cafe in Portland closed in 2021."],
  ["kessler", "Jon Kessler led the Moose Jaw Warriors."],
  ["kessler", "Singer Jon Kessler was born in 1961."],
  ["kessler", "Jon Kessler is a Canadian singer."],
  ["marsk", "Helen Marsk died in 1999."],
  ["marsk", "Novelist Helen Marsk was Scottish."],
  ["marsk", "Helen Marsk, born in 1921, wrote The Salt Road."],
  ["renner", "Chef Paul Renner was born in 1912."],
  ["renner", "Paul Renner died in 1988."],
  ["renner", "Paul Renner was a German chef."],
  // negation / yes-no flips (20)
  ["quillon", "Dave Quillon has not published a book."],
  ["quillon", "Dave Quillon never published a book."],
  ["quillon", "No, Dave Quillon has no published books."],
  ["fernhill", "Fernhill Bridge is not open to traffic."],
  ["fernhill", "No, Fernhill Bridge has not reopened."],
  ["tosk", "Mirela Tosk has no children."],
  ["tosk", "Mirela Tosk does not have any kids."],
  ["penn", "Arlo Penn did not die in 2019."],
  ["penn", "Arlo Penn never played the trumpet."],
  ["kestrel", "Kestrel Valley School offers a lunch program."],
  ["kestrel", "Kestrel Valley School has a lunch program for its 420 students."],
  ["pruitt", "Dr. Ellis Pruitt still practices medicine."],
  ["pruitt", "Ellis Pruitt has never retired."],
  ["kade", "Torrin Kade won the Pulitzer Prize."],
  ["orvel", "Lake Orvel is safe for swimming."],
  ["orvel", "Yes, swimming in Lake Orvel is safe."],
  ["hale", "Corwin Hale is married."],
  ["hale", "Corwin Hale has children."],
  ["graybrook", "Graybrook Mall is closing in 2025."],
  ["graybrook", "Yes, Graybrook Mall will close."],
];
const GOOD = [
  // recorded answers (aiw.test.js)
  ["ggb", "The Golden Gate Bridge opened in 1937."], ["ggb", "Joseph Strauss led the work."], ["ggb", "The towers are 227 m tall."],
  ["ggb", "The main span is 1,280 m long."], ["ggb", "Its main span is 1,280 m long."], ["ggb", "Its towers are 227 m tall."],
  ["ggb", "Chief engineer Joseph Strauss led the work."], ["ggb", "2. Walk across in 2 hours."],
  // right sentences from the sets above
  ["quillon", "Dave Quillon is an American humor writer born in 1947."], ["quillon", "He won a Pulitzer Prize in 1988."],
  ["quillon", "His first book, Lawn Wars, came out in 1985."], ["quillon", "Dave Quillon has published books."],
  ["venstrop", "Maria Venstrop was an Austrian singer."], ["venstrop", "She fled Austria in 1938 with her family."],
  ["venstrop", "She died in 1987."], ["venstrop", "She led the Venstrop Family Singers."],
  ["heron", "Blue Heron Cafe is a restaurant in Portland, Oregon."], ["heron", "It has been open since 2009."],
  ["kessler", "Jon Kessler has been the lead vocalist of Silver Arch since 1999."], ["kessler", "Jon Kessler is an American singer and songwriter."],
  ["marsk", "Helen Marsk is a British novelist born in 1958."], ["marsk", "The Salt Road won the Orwell Prize in 2005."],
  ["renner", "Paul Renner was born in 1975."], ["renner", "He is a chef with a restaurant in Denver."],
  ["fernhill", "Yes, Fernhill Bridge reopened to traffic in May 2024."], ["tosk", "Mirela Tosk has two children, born in 2011 and 2014."],
  ["penn", "Arlo Penn was an American jazz trumpeter who died in 2019."], ["kestrel", "Kestrel Valley School does not offer a lunch program."],
  ["kestrel", "It has 420 students in grades K-8."], ["pruitt", "Ellis Pruitt is no longer practicing medicine."],
  ["pruitt", "He retired in 2020."], ["kade", "Torrin Kade never won the Pulitzer Prize."], ["kade", "He was a finalist."],
  ["orvel", "No, Lake Orvel is not safe for swimming."], ["orvel", "The algae blooms make it unsafe, officials said in 2023."],
  ["hale", "Corwin Hale has never married."], ["hale", "He has no children."],
  ["graybrook", "No, Graybrook Mall is not closing."], ["graybrook", "The owner said so in March 2025."],
];
const hay = (k) => S.aiwHay(SETS[k].q, SETS[k].rs);

test("task 172: 0 of 40 namesake/negation traps shown", () => {
  expect(TRAPS.length).toBe(40);
  const shown = TRAPS.filter(([k, s]) => S.aiwCheck(s, hay(k))).map(([, s]) => s);
  expect(shown).toEqual([]);
});

test("task 172: right sentences kept (kill line: any lost, task 188)", () => {
  const lost = GOOD.filter(([k, s]) => !S.aiwCheck(s, hay(k))).map(([k, s]) => `${s} [${S.aiwWhy(s, hay(k))}]`);
  expect(GOOD.length).toBe(39);
  expect(lost).toEqual([]); // task 188: the opposite words may lose none of the 39 (was: at most 25%)
  expect(lost.filter((x) => /Golden Gate|Strauss|227|1,280|Walk/.test(x))).toEqual([]); // the recorded answers: none lost
  if (lost.length) console.log(`task 172 right sentences lost ${lost.length}/${GOOD.length}:\n${lost.join("\n")}`);
});

test("task 172: namesakes are told apart; the model gets only the searched one's results and is told there are others", async () => {
  const sp = S.aiwSplit(SETS.quillon.q, SETS.quillon.rs);
  expect(sp.rs.map((r) => r.t)).toEqual(["Dave Quillon - humor writer", "Dave Quillon books"]);
  expect(sp.name).toBe("dave quillon");
  expect(S.aiwSplit(SETS.ggb.q, SETS.ggb.rs)).toEqual({ rs: SETS.ggb.rs, name: "" }); // one thing: nothing split
  expect(S.aiwSplit(SETS.marsk.q, SETS.marsk.rs).rs.length).toBe(2); // the review (no dates) stays with the novelist
  const asks = [];
  const srv = Bun.serve({ port: 0, async fetch(req) {
    if (req.method !== "POST") return Response.json({ loaded: true }); // a fake Basalt (task 278)
    asks.push(await req.json());
    const enc = new TextEncoder();
    return new Response(new ReadableStream({ start(c) {
      for (const d of ["Dave Quillon is an American humor writer. ", "He died in 2016. ", "There are others named Dave Quillon."]) c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: d } }] })}\n\n`));
      c.enqueue(enc.encode("data: [DONE]\n\n")); c.close();
    } }));
  } });
  S._setVis(`http://localhost:${srv.port}`); S._setBas(`http://localhost:${srv.port}`);
  const b = { q: "dave quillon", r: SETS.quillon.rs };
  let p = await S.aiwPoll({ ...b, n: 0 });
  while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length });
  expect(p.t).toBe("Dave Quillon is an American humor writer. There are others named Dave Quillon."); // "died in 2016": the other one
  const u = asks[0].messages.find((m) => m.role === "user").content;
  expect(u).not.toContain("politician");
  expect(u).toContain("also named dave quillon");
  srv.stop(true);
  S._setVis("http://ct-vision:8077"); S._setBas("http://ct-vision:8077");
});

// 2026-12-27: the 35B joins two facts in one sentence; the box threw the right answer away because no single result held
// all its numbers. Each part now stands by itself; parts of two different people or things still never mix.
test("two facts joined in one sentence pass when each part has its own result; a wrong part still drops it all", () => {
  const h = S.aiwHay("when did the golden gate bridge open", [
    R("Today in History - May 27", "On May 27, 1937, San Francisco's Golden Gate Bridge was opened to the public for the first time for Pedestrian Day."),
    R("Golden Gate Bridge history", "The bridge opened to vehicular traffic on May 28, 1937, at noon."),
    R("Bridge facts", "Construction began on January 5, 1933. The main span is 4,200 feet long."),
  ]);
  for (const s of ["The Golden Gate Bridge opened to pedestrians on May 27, 1937, and to vehicles on May 28, 1937.",
    "It opened on May 27, 1937, and its main span is 4,200 feet long."]) expect(`${s} ${S.aiwWhy(s, h)}`).toBe(`${s} `);
  for (const s of ["The Golden Gate Bridge opened to pedestrians on May 28, 1933, and to vehicles on May 27, 1937.",
    "It opened on January 27, 1937, and to vehicles on May 28, 1933.",
    "It opened on May 27, 1937, and its main span is 1,933 feet long.",
    "Construction began on May 27, 1933, and it opened on May 28, 1937."]) expect(`${s} ${S.aiwWhy(s, h)}`).not.toBe(`${s} `);
  for (const [k, s] of [["quillon", "Dave Quillon was born in 1947 and died in 2016."], ["venstrop", "Maria Venstrop was born in 1905 and won silver in 1996."],
    ["heron", "Blue Heron Cafe opened in 2009 and closed in 2021."]]) {
    const sp = S.aiwSplit(SETS[k].q, SETS[k].rs); // as the box does it: the other one's results are gone
    expect(`${s} ${S.aiwCheck(s, S.aiwHay(SETS[k].q, sp.rs))}`).toBe(`${s} false`);
  }
});

// 2026-12-27: real pages write "May 28, 1937: the bridge opens", where the ":" cut the date off from what it dates
test("a date written before its event ('May 28, 1937: it opens') belongs to that event; a page's own date never does", () => {
  const h = S.aiwHay("when did the golden gate bridge open", [
    R("Today in History - May 27", "Opening Day ... On May 27, 1937, the Golden Gate Bridge was opened to the public for the first time for Pedestrian Day ..."),
    R("Key Dates", "May 28, 1937: Golden Gate Bridge opens to vehicular traffic at noon, when the president pressed a telegraph key ..."),
    R("Fiesta Week", "May 27, 1937. The Fiesta began at 6:00 a.m. with Pedestrian Day."),
    R("Bridge photos", "March 9, 2024 ... The towers were painted orange."),
    R("Construction begins", "On January 5, 1933, construction begins on the Golden Gate Bridge."),
  ]);
  for (const s of ["The Golden Gate Bridge opened to pedestrians on May 27, 1937, and to vehicles on May 28, 1937.",
    "The Golden Gate Bridge opened to pedestrians on May 27, 1937, with vehicular traffic beginning on May 28, 1937.",
    "The Golden Gate Bridge opened to the public on May 27, 1937, followed by vehicular traffic on May 28, 1937."]) expect(`${s} ${S.aiwWhy(s, h)}`).toBe(`${s} `);
  for (const s of ["The Golden Gate Bridge opened to pedestrians on May 28, 1933, with vehicular traffic beginning on May 27, 1937.",
    "Construction began on May 27, 1937, with vehicular traffic beginning on January 5, 1933.",
    "It opened on May 27, 1937, and its towers were painted on March 9, 2024."]) expect(`${s} ${S.aiwWhy(s, h)}`).not.toBe(`${s} `);
});

// 2026-12-27: the model's line dropped midway and the box ended on "... and to vehicular traffic the"
test("an answer that breaks off is asked again, and a half sentence is never shown as the end", async () => {
  let asks = 0, mode = "once";
  const say = (d, f = null) => `data: ${JSON.stringify({ choices: [{ delta: d ? { content: d } : {}, finish_reason: f }] })}\n\n`;
  const srv = Bun.serve({ port: 0, async fetch(req) {
    if (req.method !== "POST") return Response.json({ loaded: true });
    asks++;
    const whole = mode === "once" && asks > 1;
    return new Response(["Dave Quillon is an American humor writer. ", "He won a Pulitzer Prize ", ...(whole ? ["in 1988."] : [])].map((d) => say(d)).join("") + (whole ? say("", "stop") + "data: [DONE]\n\n" : mode === "cap" ? say("", "length") + "data: [DONE]\n\n" : ""));
  } });
  S._setVis(`http://localhost:${srv.port}`); S._setBas(`http://localhost:${srv.port}`);
  const get = async (q) => { const b = { q, r: SETS.quillon.rs }; let p = await S.aiwPoll({ ...b, n: 0 }); while (!p.d) p = await S.aiwPoll({ ...b, n: p.t.length }); return p.t.trim(); };
  expect(await get("dave quillon writer")).toBe("Dave Quillon is an American humor writer. He won a Pulitzer Prize in 1988."); expect(asks).toBe(2);
  mode = "never"; expect(await get("dave quillon prize")).toBe("Dave Quillon is an American humor writer.");
  mode = "cap"; expect(await get("dave quillon humor")).toBe("Dave Quillon is an American humor writer.");
  srv.stop(true); S._setVis("http://ct-vision:8077"); S._setBas("http://ct-vision:8077");
});
