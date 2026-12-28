// Task 303 (Alex 2026-12-27: "wiki is good, needs natural lagnauge, also extended to things not just wiki possibly"):
// a source named in plain words, anywhere and however it is said, scopes the search to that site (its on-topic pages
// lead, Google's order among them); never when the source is the thing itself; unsure = Google's order.
import { test, expect } from "bun:test";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");
// g = Google's (Startpage's) own position; null = only another engine had it
const R = (url, g, title, snippet = "") => ({ url, title, snippet, score: 10, ctBase: 10, ctPos: g == null ? { bing: 5 } : { startpage: g } });
const lamp = (extra) => [R("https://zorblexshop.example/lamps", 0, "Zorblex lamps - buy online"), R("https://lampblog.example/zorblex", 1, "Our zorblex lamp story"), R("https://deals.example/zorblex", 2, "Zorblex lamp deals"), ...extra];
const fizzle = (extra) => [R("https://shop.example/fizzle", 0, "Fizzle gadget shop"), R("https://list.example/g", 1, "Fizzle gadgets list"), ...extra];
const wp = R("https://en.wikipedia.org/wiki/Fizzle_gadget", null, "Fizzle gadget - Wikipedia");
const golem = (wg) => [R("https://quarzite.example/news", 0, "Quarzite patch notes: golem changes"), R("https://quarzite.fandom.com/wiki/Golem", 2, "Golem | Quarzite Wiki | Fandom"), R("https://forum.example/golem", 1, "Best golem build quarzite"), R("https://en.wikipedia.org/wiki/Quarzite_golem", wg, "Quarzite golem - Wikipedia")];
const bursitis = [R("https://health.example/knee-bursitis", 0, "Knee bursitis: causes and care"), R("https://clinic.example/bursitis", 1, "Bursitis of the knee"), R("https://www.mayoclinic.org/diseases-conditions/knee-bursitis/symptoms-causes/syc-20355487", 4, "Knee bursitis - Symptoms and causes - Mayo Clinic")];
const named = [
  ["wiki page for fizzle gadgets", fizzle([wp]), "en.wikipedia.org"],
  ["fizzle gadgets on wikipedia", fizzle([wp]), "en.wikipedia.org"],
  ["what does wikipedia say about fizzle gadgets", fizzle([wp]), "en.wikipedia.org"],
  ["fizzle gadgets according to wikipedia", fizzle([wp]), "en.wikipedia.org"],
  ["the reddit thread about zorblex lamps", lamp([R("https://www.reddit.com/r/lamps/comments/x1/zorblex_lamp_worth_it/", 4, "Is the zorblex lamp worth it? : r/lamps")]), "reddit.com"],
  ["zorblex lamp reddit", lamp([R("https://www.reddit.com/r/lamps/comments/x1/zorblex_lamp_worth_it/", 4, "Is the zorblex lamp worth it? : r/lamps")]), "reddit.com"],
  ["zorblex lamp youtube video", lamp([R("https://www.youtube.com/watch?v=zl1", 5, "Zorblex lamp unboxing and first look")]), "youtube.com"],
  ["youtube videos of the zorblex lamp", lamp([R("https://www.youtube.com/watch?v=zl1", 5, "Zorblex lamp unboxing and first look")]), "youtube.com"],
  ["what does mayo clinic say about knee bursitis", bursitis, "mayoclinic.org"],
  ["knee bursitis mayo clinic", bursitis, "mayoclinic.org"],
  ["quarzite golem wiki", golem(5), "quarzite.fandom.com"],
  ["wiki for the quarzite golem", golem(5), "quarzite.fandom.com"],
  ["quarzite golem wikipedia", golem(5), "en.wikipedia.org"],
  ["zorblex parser on github", [R("https://blog.example/zorblex-parser", 0, "Writing a zorblex parser"), R("https://docs.example/zorblex", 1, "Zorblex format parser guide"), R("https://github.com/acme/zorblex-parser", 3, "acme/zorblex-parser: a fast parser for zorblex files")], "github.com"],
  ["zorblex parse error stack overflow", [R("https://blog.example/zorblex-errors", 0, "Common zorblex parse error fixes"), R("https://docs.example/zorblex", 1, "Zorblex parse error codes"), R("https://stackoverflow.com/questions/1/zorblex-parse-error-on-load", 6, "Zorblex parse error on load - Stack Overflow")], "stackoverflow.com"],
];
const itself = [
  ["reddit stock", [R("https://finance.example/rddt", 0, "Reddit stock price today (RDDT)"), R("https://news.example/reddit-ipo", 1, "What Reddit's IPO means"), R("https://www.reddit.com/r/stocks/comments/s1/reddit_stock/", 3, "Reddit stock thoughts? : r/stocks")]],
  ["youtube premium price", [R("https://tech.example/yt-premium", 0, "YouTube Premium price in 2026"), R("https://www.youtube.com/premium", 1, "YouTube Premium price and plans"), R("https://www.youtube.com/watch?v=p1", 2, "Is premium worth the price?")]],
  ["how does wikipedia work", [R("https://explain.example/wikipedia", 0, "How Wikipedia works"), R("https://news.example/wiki-editors", 1, "Who edits Wikipedia?"), R("https://en.wikipedia.org/wiki/Work_(physics)", 3, "Work (physics) - Wikipedia")]],
  ["is reddit down", [R("https://status.example/reddit", 0, "Is Reddit down? Live status"), R("https://www.reddit.com/r/help/comments/d1/reddit_down/", 2, "Reddit down again? : r/help")]],
  ["how to make a wiki", [R("https://howto.example/wiki", 0, "How to Make a Wiki in 5 steps"), R("https://en.wikipedia.org/wiki/Make_(software)", 2, "Make (software) - Wikipedia"), R("https://tools.fandom.com/wiki/Make", 3, "Make | Tools Wiki | Fandom")]],
  ["wikipedia donation ads", [R("https://news.example/wikipedia-ads", 0, "Wikipedia donation ads explained"), R("https://en.wikipedia.org/wiki/Donation_ads", 2, "Donation ads - Wikipedia")]],
  ["youtube video downloader", [R("https://soft.example/ytdl", 0, "YouTube video downloader - free"), R("https://www.youtube.com/watch?v=d1", 2, "Best video downloader 2026")]],
  ["mayo clinic diet plan", [R("https://diet.example/mayo", 0, "The Mayo Clinic Diet plan reviewed"), R("https://www.mayoclinic.org/healthy-lifestyle/mayo-clinic-diet", 3, "Mayo Clinic Diet plan - Mayo Clinic")]],
  ["standing desk ikea", [R("https://www.rtings.com/desk/reviews/best/standing", 0, "The best standing desks"), R("https://www.ikea.com/", null, "IKEA - affordable furniture"), R("https://www.wirecutter.example/standing-desks", 1, "Standing desks we like")]],
  ["apple pie recipe", [R("https://bake.example/apple-pie", 0, "Classic apple pie recipe"), R("https://www.apple.com/", 2, "Apple")]],
  ["video editing tips", [R("https://edit.example/tips", 0, "Video editing tips"), R("https://www.youtube.com/watch?v=e1", 3, "10 video editing tips")]],
  ["wiki software comparison", [R("https://compare.example/wikis", 0, "Wiki software comparison 2026"), R("https://en.wikipedia.org/wiki/Comparison_of_wiki_software", 3, "Comparison of wiki software - Wikipedia")]],
  ["reddit app dark mode", [R("https://help.example/reddit-dark", 0, "Reddit app dark mode not working"), R("https://www.reddit.com/r/help/comments/m1/dark_mode/", 2, "Dark mode in the app? : r/help")]],
  ["github copilot pricing", [R("https://ai.example/copilot", 0, "GitHub Copilot pricing explained"), R("https://github.com/features/copilot/plans", 2, "Copilot pricing plans - GitHub")]],
  ["amazon rainforest facts", [R("https://kids.example/amazon", 0, "Amazon rainforest facts for kids"), R("https://www.amazon.com/rainforest-facts-book/dp/1", 2, "Rainforest facts: a book for kids - Amazon.com")]],
];
const host = (u) => new URL(u).hostname.replace(/^www\./, "");
const lead = (q, rs) => { const r = { results: rs.map((x) => ({ ...x })) }; S.googleLead(r, q, "web"); return r.results; };

test("task 303: 15 searches naming a source in plain words get that source first, 15 look-alikes keep Google's order", () => {
  const wrong = [];
  for (const [q, rs, want] of named) { const out = lead(q, rs); if (host(out[0].url) !== want) wrong.push(`${q}: ${host(out[0].url)}`); }
  for (const [q, rs] of itself) {
    const out = lead(q, rs), g = rs.filter((x) => x.ctPos.startpage != null).sort((a, b) => a.ctPos.startpage - b.ctPos.startpage).map((x) => x.url);
    if (out.filter((x) => x.ctPos.startpage != null).map((x) => x.url).join() !== g.join()) wrong.push(`${q}: moved`);
  }
  // the source is the thing itself: no source at all (the results say so)
  for (const [q, rs] of itself.slice(0, 8)) if (S.sourceOf(rs, q).length) wrong.push(`${q}: a source`);
  expect(named.length + itself.length).toBe(30);
  expect(wrong).toEqual([]);
});

test("task 303: Google's order leads inside the named source; the source words leave the search", () => {
  const rs = lamp([R("https://www.reddit.com/r/lamps/comments/x2/zorblex_lamp_review/", 6, "Zorblex lamp review : r/lamps"), R("https://www.reddit.com/r/lamps/comments/x1/zorblex_lamp_worth_it/", 4, "Is the zorblex lamp worth it? : r/lamps")]);
  expect(lead("the reddit thread about zorblex lamps", rs).slice(0, 2).map((x) => x.url)).toEqual([rs[4].url, rs[3].url]);
  const c = S.sourceOf(bursitis, "what does mayo clinic say about knee bursitis");
  expect(c.map((x) => [x.name, x.words])).toEqual([["mayoclinic", "knee bursitis"]]);
});

test("task 303: Wikipedia is asked for the article in plain words, not when another wiki ranks higher or Wikipedia is the thing", async () => {
  const api = JSON.stringify({ query: { search: [{ title: "Sparkwork device", redirecttitle: "Fizzle gadget", snippet: "x" }] } });
  const asked = [];
  let ask = async (u) => { asked.push(decodeURIComponent(/srsearch=([^&]*)/.exec(u)[1])); return { status: 200, text: api }; };
  for (const q of ["wiki page for fizzle gadgets", "fizzle gadgets on wikipedia", "what does wikipedia say about fizzle gadgets"]) {
    const r = { results: fizzle([]) };
    expect(await S.wikiNamed(r, q, {}, ask)).toBe(true);
    S.googleLead(r, q, "web");
    expect(r.results[0].url).toBe("https://en.wikipedia.org/wiki/Sparkwork_device");
  }
  expect(asked).toEqual(["fizzle gadgets", "fizzle gadgets", "fizzle gadgets"]);
  asked.length = 0;
  const gapi = JSON.stringify({ query: { search: [{ title: "Quarzite golem", snippet: "x" }] } });
  ask = async (u) => { asked.push(u); return { status: 200, text: gapi }; };
  expect(await S.wikiNamed({ results: golem(5) }, "quarzite golem wiki", {}, ask)).toBe(false); // the fan wiki ranks higher
  expect(await S.wikiNamed({ results: golem(1) }, "quarzite golem wiki", {}, ask)).toBe(true); // Wikipedia ranks higher
  expect(await S.wikiNamed({ results: golem(5) }, "quarzite golem wikipedia", {}, ask)).toBe(true); // "wikipedia" = always Wikipedia
  expect(await S.wikiNamed({ results: itself[2][1] }, "how does wikipedia work", {}, ask)).toBe(false);
  expect(asked.length).toBe(2);
});
