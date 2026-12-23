import { test, expect } from "bun:test";
import fs from "node:fs";
import * as C from "../files/core.js";
const REC_FILE = new URL("../rec/ct-recordings.json.gz", import.meta.url);
const HAS_RECS = fs.existsSync(REC_FILE); // recordings are private: kept with the user, not in the repo
const psl = C.pslParse(fs.readFileSync(new URL("../psl.enc", import.meta.url), "utf8"));
const R = (u, t = "x") => ({ url: u, title: t });

test("public suffix grouping", () => {
  const cases = { "www.bbc.co.uk": "bbc.co.uk", "news.bbc.co.uk": "bbc.co.uk", "foo.github.io": "foo.github.io", "a.b.example.com": "example.com",
    "example.com": "example.com", "city.kawasaki.jp": "city.kawasaki.jp", "x.y.kawasaki.jp": "x.y.kawasaki.jp", "blog.blogspot.com": "blog.blogspot.com",
    "docs.python.org": "python.org", "en.wikipedia.org": "wikipedia.org", "s3.amazonaws.com": "s3.amazonaws.com", "localhost": "localhost", "1.2.3.4": "1.2.3.4", "x.unknowntld": "x.unknowntld" };
  for (const [h, want] of Object.entries(cases)) expect([h, C.regDomain(h, psl)]).toEqual([h, want]);
});
test("dedupe: comment and pagination pages", () => {
  const out = C.dedupe([R("https://site.com/post/how-to-x", "How to X"), R("https://site.com/post/how-to-x/comment-page-2", "How to X - Comments"), R("https://site.com/post/how-to-x/page/3", "How to X"), R("http://m.site.com/post/how-to-x?amp=1", "How to X"), R("https://site.com/post/how-to-x/amp", "How to X")], psl);
  expect(out.length).toBe(1);
});
test("dedupe: arXiv versions with version links", () => {
  const out = C.dedupe([R("https://arxiv.org/abs/1706.03762v5", "Attention Is All You Need"), R("https://arxiv.org/pdf/1706.03762", "[1706.03762] Attention"), R("https://arxiv.org/abs/1706.03762v7"), R("https://ar5iv.labs.arxiv.org/html/1706.03762", "ar5iv")], psl);
  expect(out.length).toBe(1);
  expect(out[0].alts.map((a) => a.label)).toEqual(["PDF", "HTML", "v7 latest"]);
});
test("dedupe: Apple locales and legacy IDs", () => {
  const out = C.dedupe([R("https://support.apple.com/en-us/HT201295", "Reset AirPods"), R("https://support.apple.com/kb/HT201295", "Reset"), R("https://support.apple.com/HT201295", "r"), R("https://support.apple.com/de-de/HT201295", "AirPods zurücksetzen"), R("https://support.apple.com/en-gb/HT201295", "Reset AirPods"), R("https://support.apple.com/en-us/HT204087", "Other")], psl);
  expect(out.map((x) => x.url)).toEqual(["https://support.apple.com/en-us/HT201295", "https://support.apple.com/en-us/HT204087"]);
});
test("dedupe: react.dev mirrors", () => {
  const out = C.dedupe([R("https://react.dev/reference/react/useEffect", "useEffect – React"), R("https://zh-hans.react.dev/reference/react/useEffect", "useEffect – React 中文文档"), R("https://ja.react.dev/reference/react/useEffect/", "useEffect – React")], psl);
  expect(out.length).toBe(1);
});
test("dedupe: Wikipedia mirrors", () => {
  const out = C.dedupe([R("https://en.wikipedia.org/wiki/Eiffel_Tower", "Eiffel Tower - Wikipedia"), R("https://en.m.wikipedia.org/wiki/Eiffel_Tower"), R("https://www.wikiwand.com/en/articles/Eiffel_Tower"), R("https://www.wikiwand.com/en/Eiffel_Tower"), R("https://wikipedia.com/wiki/Eiffel_Tower"), R("https://www.wikipedia.org/wiki/Eiffel_Tower"), R("https://simple.wikipedia.org/wiki/Eiffel_Tower"), R("https://www.newworldencyclopedia.org/entry/Eiffel_Tower"), R("https://en.wikipedia.org/wiki/Paris", "Paris - Wikipedia")], psl);
  expect(out.length).toBe(2);
});
test("dedupe: short links and same title within site; different pages stay", () => {
  const out = C.dedupe([R("https://www.apple.com/airpods/", "AirPods - Apple"), R("https://apple.co/airpods", "AirPods - Apple"), R("https://site.com/a", "Best Mechanical Keyboards 2026"), R("https://site.com/b?x=1", "Best mechanical keyboards (2026)"), R("https://other.com/a", "Best Mechanical Keyboards 2026"), R("https://site.com/c", "Something else entirely here")], psl);
  expect(out.map((x) => x.url)).toEqual(["https://www.apple.com/airpods/", "https://site.com/a", "https://other.com/a", "https://site.com/c"]);
});
test("pagination tail is not a real page", () => {
  expect(C.docKey("https://site.com/my-article/2")).toBe(C.docKey("https://site.com/my-article"));
  expect(C.docKey("https://site.com/2")).not.toBe(C.docKey("https://site.com/"));
  expect(C.docKey("https://site.com/2024/11")).not.toBe(C.docKey("https://site.com/2024"));
});
test("site cap folds 3rd+, lifts when named", () => {
  const items = C.dedupe([R("https://www.reddit.com/r/a/comments/1/one", "one thread title"), R("https://www.reddit.com/r/b/comments/2/two", "two thread title"), R("https://old.reddit.com/r/c/comments/3/three", "three thread title"), R("https://x.com/1", "x post here")], psl);
  const c = C.planPage(items, C.listCtx("keyboards", psl));
  expect(c.shown.length).toBe(3); expect(c.folds.get("reddit.com").items.length).toBe(1);
  expect(C.planPage(items, C.listCtx("keyboards reddit", psl)).shown.length).toBe(4);
  expect(C.planPage(items, C.listCtx("keyboards site:reddit.com", psl)).folds.size).toBe(0);
});
test("CMU patterns incl. 15213 zip collision", () => {
  const courses = new Set(["15-213", "15-122"]);
  expect(C.cmuCourse("15-213", courses)).toEqual({ id: "15-213", level: true, prof: false });
  expect(C.cmuCourse("15213", courses).id).toBe("15-213");
  expect(C.cmuCourse("15213", new Set())).toBe(null);
  expect(C.cmuCourse("15-213 workload", courses).level).toBe(true);
  expect(C.cmuCourse("15-213 professor", courses).prof).toBe(true);
  expect(C.cmuCourse("15-213 malloc lab", courses).level).toBe(false);
  expect(C.cmuCourse("152134", courses)).toBe(null);
});
(HAS_RECS ? test : test.skip)("snippet date cleanup", () => {
  expect(C.cleanSnippet("Mar 5, 2024 — The keyboard is great for typing.")).toEqual({ date: "Mar 5, 2024", text: "The keyboard is great for typing." });
  expect(C.cleanSnippet("3 days ago · New firmware fixes the bug for everyone.")).toEqual({ date: "3 days ago", text: "New firmware fixes the bug for everyone." });
  expect(C.cleanSnippet("... and then the result ... ...").text).toBe("and then the result …");
  expect(C.cleanSnippet("2024 was a big year for keyboards").date).toBe("");
  const now = Date.parse("2026-11-22T12:00:00");
  expect(C.relDate("2026-11-21T08:00:00", now)).toBe("yesterday");
  expect(C.relDate("2026-11-18T08:00:00", now)).toBe("4 days ago");
  expect(C.relDate("2026-11-01T08:00:00", now)).toBe("Nov 1, 2026");
});

// ===== Page plan, on real recorded searches from the user's server =====
import zlib from "node:zlib";
const REC = HAS_RECS ? JSON.parse(zlib.gunzipSync(fs.readFileSync(REC_FILE))) : { searches: [], page: "", css: {} };
const rec = (q) => REC.searches.find((x) => x.q === q && (!x.type || x.type === "web")).results;
(HAS_RECS ? test : test.skip)("page plan: real 'how to reset airpods' merges copies and folds the 3rd+ per site", () => {
  const items = rec("how to reset airpods"), ctx = C.listCtx("how to reset airpods", psl);
  const p = C.planPage(items, ctx);
  // Locale copy, m. copy, and a same-title re-upload of the same video on one site
  expect(p.dups.map((x) => x.url).sort()).toEqual(["https://m.youtube.com/watch?v=D0LZz3Zxk00", "https://support.apple.com/en-gb/118531", "https://www.youtube.com/watch?v=8lnlUrHBqOE"]);
  expect(p.shown.length + p.dups.length + p.hidden.length + p.capped.length + [...p.folds.values()].reduce((n, f) => n + f.items.length, 0)).toBe(items.length);
  for (const [site, f] of p.folds) if (!site.startsWith("~")) { expect(p.shown.filter((r) => r.site === site).length).toBe(2); expect(f.after.site).toBe(site); }
  expect(p.folds.get("youtube.com").items.length).toBe(3);
});
(HAS_RECS ? test : test.skip)("page plan: the search naming a site lifts its cap (mdn, npm, pip, site:)", () => {
  for (const q of ["mdn array map", "npm lodash"]) {
    const p = C.planPage(rec(q), C.listCtx(q, psl));
    const site = q.startsWith("mdn") ? "mozilla.org" : "npmjs.com";
    expect([q, p.folds.has(site)]).toEqual([q, false]);
    expect(p.shown.filter((r) => r.site === site).length).toBeGreaterThan(2);
  }
  const p = C.planPage(rec("mdn array map"), C.listCtx("array map site:developer.mozilla.org", psl));
  expect(p.folds.has("mozilla.org")).toBe(false);
});
(HAS_RECS ? test : test.skip)("page plan: site prefs hide, prefer (no cap, moved up), lower (moved down)", () => {
  const q = "how to reset airpods";
  const p = C.planPage(rec(q), C.listCtx(q, psl, { "youtube.com": "hide", "wikihow.com": "prefer", "apple.com": "lower" }));
  expect(p.shown.some((r) => r.site === "youtube.com")).toBe(false);
  expect(p.shown[0].site).toBe("wikihow.com");
  const sites = p.shown.map((r) => r.site);
  expect(sites.slice(-2)).toEqual(["apple.com", "apple.com"]);
});
(HAS_RECS ? test : test.skip)("page plan: endless-scroll pages share one search (copies on page 2 drop, no folds above)", () => {
  const items = rec("how to reset airpods"), ctx = C.listCtx("how to reset airpods", psl);
  C.planPage(items.slice(0, 10), ctx);
  const p2 = C.planPage(items.slice(10), ctx);
  expect(p2.dups.map((x) => x.url)).toContain("https://m.youtube.com/watch?v=D0LZz3Zxk00");
  for (const f of p2.folds.values()) expect(p2.shown).toContain(f.after);
});
test("page plan: task 88: the server's order is kept whatever Prefer/Lower is stored (⚑ desmos 2026-12-10)", () => {
  const items = [R("https://acmegraph.com/", "Acmegraph home"), R("https://www.example-forum.com/t/1", "thread one"), R("https://www.example-forum.com/t/2", "thread two"),
    R("https://acmegraph.com/calc", "Acmegraph calc"), R("https://other.org/x", "other")];
  expect(C.planPage(items, C.listCtx("acmegraph", psl, { "example-forum.com": "prefer" })).shown[0].url).toBe("https://acmegraph.com/");
  expect(C.planPage(items, C.listCtx("acmegraph", psl, { "example-forum.com": "prefer", "acmegraph.com": "lower" })).shown[0].url).toBe("https://acmegraph.com/");
  expect(C.planPage(items, C.listCtx("graph tools online today", psl, { "example-forum.com": "prefer" })).shown.map((r) => r.site)).toEqual(["acmegraph.com", "example-forum.com", "example-forum.com", "acmegraph.com", "other.org"]);
});
test("no public suffix list: host minus www, never a bare suffix", () => {
  expect(C.regDomain("www.bbc.co.uk", null)).toBe("bbc.co.uk");
  expect(C.regDomain("news.bbc.co.uk", null)).toBe("news.bbc.co.uk");
});
test("date labels: relative kept, absolute within a week relative, else exact", () => {
  const now = Date.parse("2026-11-23T12:00:00");
  expect(C.dateLabel("3 days ago", now)).toBe("3 days");
  expect(C.dateLabel("Nov 22, 2026", now)).toBe("1 day");
  expect(C.dateLabel("2026-11-20", now)).toBe("3 days");
  expect(C.dateLabel("Feb 1, 2022", now)).toBe("4 yr");
  expect(C.dateLabel("", now)).toBe("");
});

test("sites: degoog's block/score lists -> one choice per site; Hide wins; patterns left to degoog", async () => {
  const { unblockText } = await import("../files/core.js");
  process.env.CT_NO_TIMERS = "1";
  const { sitesFromLists } = await import("../files/index.js"); // the server reads the lists; the page only edits them
  const block = "pinterest.com\n/.*\\.spam\\..*/\n||quora.com^\n\nWWW.Example.org";
  const score = "wikipedia.org|40\nw3schools.com|-15\npinterest.com|10\nzero.com|0\nbad line\nreddit.com|x";
  expect(sitesFromLists(block, score)).toEqual({ "wikipedia.org": "prefer", "w3schools.com": "lower", "pinterest.com": "hide", "www.example.org": "hide" });
  expect(sitesFromLists("", "")).toEqual({});
  expect(unblockText(block, "example.org")).toBe("pinterest.com\n/.*\\.spam\\..*/\n||quora.com^\n");
  expect(unblockText(block, "pinterest.com").split("\n")[0]).toBe("/.*\\.spam\\..*/");
});

test("anti-SEO signs: copies, stale lists, the model's mass-produced judgment; phrases and site names alone are no sign (v166)", () => {
  const now = Date.parse("2026-11-23T05:00:00Z");
  const r = C.seoSigns([
    { url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/map", title: "Array.prototype.map() - JavaScript | MDN", snippet: "The map() method of Array instances creates a new array populated with the results of calling a provided function on every element" },
    { url: "https://mdn2.netlify.app/en-us/docs/web/javascript/reference/global_objects/array/map", title: "Array.prototype.map() - JavaScript | MDN", snippet: "Mar 28, 2022 ... The map() method creates a new array populated with the results of calling a provided function on every element in the calling array." },
    { url: "https://time.savvycal.com/worldclock/Japan/Tokyo", title: "Current Local Time in Tokyo, Japan", snippet: "Tokyo, Japan is in the Japan Time time zone (JST), currently UTC+09:00. Tokyo stays at UTC" },
    { url: "https://www.thetimenow.com/japan/tokyo", title: "Current Local Time in Tokyo, Japan", snippet: "Tokyo uses the Asia/Tokyo time zone, currently JST (UTC+9). Does Tokyo observe daylight saving" },
    { url: "https://papers.nips.cc/paper/7181-attention-is-all-you-need", title: "Attention is All you Need - NIPS", snippet: "Abstract. The dominant sequence transduction models are based on complex recurrent" },
    { url: "https://proceedings.neurips.cc/paper/2017/file/x-Paper.pdf", title: "Attention is All you Need - NIPS", snippet: "The dominant sequence transduction models are based on complex recurrent or convolutional" },
    { url: "https://www.reddit.com/r/keyboards/comments/x/best_keyboard_2023/", title: "Best mechanical keyboard 2023?", snippet: "Looking for one" },
    { url: "https://bestlists.example.com/kb", title: "10 Best Mechanical Keyboards of 2024", snippet: "Our picks" },
    { url: "https://kw.example.net/x", title: "react hooks", snippet: "react hooks has a search volume of 12k and keyword difficulty 40" },
    { url: "https://ai.example.org/y", title: "React hooks guide", snippet: "In today's fast-paced digital world, we delve into hooks" }, // wording alone is no sign (v156)
    { url: "https://www.ukessays.com/essays/x", title: "Essay", snippet: "x" },
    { url: "https://farm.example.io/z", title: "Top picks", snippet: "x", mass: true },
  ], psl, now);
  expect(r.hit).toEqual({ "mdn2.netlify.app": ["copy"], "example.com": ["stale"], "example.io": ["mass"] });
  // Weighted counts: same answers as the whole-count rule, and in between
  expect(C.betaAbove(4, 4)).toBeCloseTo(C.seoSure(4, 4), 3);
  expect(C.betaAbove(5, 3)).toBeCloseTo(C.seoSure(5, 3), 3);
  expect(C.betaAbove(3.5, 3.5)).toBeGreaterThan(C.seoSure(3, 3));
  expect(C.betaAbove(3.5, 3.5)).toBeLessThan(C.seoSure(4, 4));
  expect(r.seen).toContain("thetimenow.com");
  expect(C.seoVerdict({ seen: 4, hits: 4 })).toBe(true); // 1 - 1/32 = 0.969
  expect(C.seoVerdict({ seen: 3, hits: 3 })).toBe(false); // 0.9375
  expect(C.seoVerdict({ seen: 5, hits: 3 })).toBe(false); // 0.656
  expect(C.seoVerdict({ seen: 9, hits: 8 })).toBe(true);
  expect(C.seoVerdict({ seen: 6, hits: 3 })).toBe(false);
});

test("paywall sites: whole site by registrable domain, no look-alikes", () => {
  expect(C.paywalled("www.wsj.com", psl)).toBe(true);
  expect(C.paywalled("cooking.nytimes.com", psl)).toBe(true);
  expect(C.paywalled("www.ft.com", psl)).toBe(true);
  expect(C.paywalled("nytimes.com.example.io", psl)).toBe(false);
  expect(C.paywalled("en.wikipedia.org", psl)).toBe(false);
});

test("same-shape results: type words, filter sites, the Only line, docs first", () => {
  expect(["attention is all you need pdf", "best mechanical keyboard reddit", "pasta carbonara recipe", "react docs", "lofi video", "15-213 malloc lab", "how to reset airpods"].map(C.shapeOf)).toEqual(["pdf", "forum", "recipe", "docs", "video", "lab", ""]);
  expect(C.filterSite("best mechanical keyboard reddit")).toBe("reddit.com");
  expect(C.filterSite("reddit")).toBe(""); // navigation, not a filter
  expect(C.filterSite("site:reddit.com keyboards")).toBe("");
  expect(C.onlyLine("best mechanical keyboard reddit", ["reddit.com", "reddit.com", "reddit.com", "rtings.com"])).toBe("");
  expect(C.onlyLine("best mechanical keyboard reddit", ["rtings.com", "reddit.com", "nytimes.com", "pcmag.com"])).toBe("reddit.com");
  expect(C.onlyQuery("best mechanical keyboard reddit", "reddit.com")).toBe("best mechanical keyboard site:reddit.com");
  expect(C.onlyQuery("mdn array map", "mozilla.org")).toBe("array map site:mozilla.org");
  // v156: no hand-made "official docs first" move: Google's order stands
  const items = ["https://www.reddit.com/r/reactjs/a", "https://stackoverflow.com/q/1", "https://react.dev/reference/react/useEffect"].map((url) => ({ url, title: url }));
  expect(C.planPage(items, C.listCtx("react useEffect cleanup", null, {})).shown.map((r) => r.url)).toEqual(items.map((r) => r.url));
});

test("dedupe: NeurIPS proceedings copies (old nips.cc host, page and its PDF) are one paper", () => {
  expect(C.docKey("https://papers.nips.cc/paper/7181-attention-is-all-you-need")).toBe(C.docKey("https://papers.neurips.cc/paper/7181-attention-is-all-you-need.pdf"));
  expect(C.docKey("https://papers.neurips.cc/paper/7181-a")).not.toBe(C.docKey("https://papers.neurips.cc/paper/7182-a"));
});

test("tidyText: the engines' stray spaces around bolded words go; inch marks, times and real quotes stay", async () => {
  const { tidyText } = await import("../files/core.js");
  expect(tidyText('Is "No Shit " our slang?')).toBe('Is "No Shit" our slang?');
  expect(tidyText('Why is it called: " taking" a shit ?')).toBe('Why is it called: "taking" a shit?');
  expect(tidyText("Shit , and its plural Shits, can be a physical Shit , or")).toBe("Shit, and its plural Shits, can be a physical Shit, or");
  expect(tidyText("It 's here ( really ) .")).toBe("It's here (really).");
  expect(tidyText('a 2" pipe')).toBe('a 2" pipe');
  expect(tidyText("time 3 : 00 pm")).toBe("time 3 : 00 pm");
  expect(tidyText('she said,"yes" and left')).toBe('she said,"yes" and left');
});

(HAS_RECS ? test : test.skip)("tab skew on the user's recorded News / Science / Forums searches", async () => {
  const { tabLow } = await import("../files/core.js");
  const fs = await import("fs");
  const d = JSON.parse(fs.readFileSync(new URL("../rec/tab-searches.json", import.meta.url), "utf8"));
  const lowOf = (type, q) => { const s = d.searches.find((x) => x.type === type && x.q === q); const seen = new Map(); return s.results.filter((r) => tabLow(type, new URL(r.url).hostname, r.title, seen)).map((r) => new URL(r.url).hostname.replace(/^www\./, "")); };
  const sci = lowOf("science", "best mechanical keyboard");
  expect(sci.filter((h) => h === "computerstationnation.com").length).toBe(10);
  expect(lowOf("science", "sleep deprivation").length).toBeLessThan(5);
  const news = lowOf("news", "something");
  expect(news).toEqual(expect.arrayContaining(["word.tips", "tryhardguides.com", "minutecryptic.today", "x.com"]));
  expect(lowOf("news", "best mechanical keyboard").filter((h) => h === "rtings.com").length).toBe(4);
  for (const q of ["shit", "python", "steelers"]) expect(lowOf("forums", q)).toEqual([]);
});

test("relevance: matchShare on the search's words; identifier searches use their digits", async () => {
  const { relWords, matchShare } = await import("../files/core.js");
  expect(relWords("how to tie a noose")).toEqual(["tie", "noose"]);
  expect(relWords("15213")).toEqual(["15213"]);
  expect(relWords("sodfsdfsd")).toEqual(["sodfsdfsd"]);
  expect(matchShare(relWords("sodfsdfsd"), "reddit.com rule34 Adventure Time")).toBe(0);
  expect(matchShare(relWords("15213"), "xvideos.com 'mature couple missionary' Search")).toBe(0);
  expect(matchShare(relWords("adventure time princess bubblegum"), "scrollx.org adventure_time princess_bubblegum seldom")).toBeGreaterThanOrEqual(0.5);
  expect(matchShare(relWords("how many ways are there to skin a cat"), "So there are only two ways to skin a cat")).toBe(1);
});

test("relevance rule on the user's recordings: junk folds, identifier lookups and quotes are left alone", async () => {
  const { relWords, relIdent, related, relJudgeable } = await import("../files/core.js");
  const r = (q, text, engines = 1, pos = 9) => related(relWords(q), relIdent(q), text, engines, pos);
  expect(r("15213", "xvideos.com 'mature couple missionary' Search")).toBe(false);
  expect(r("15-213 professor", "Number 15 facts")).toBe(false);
  expect(r("15-213 professor", "15-213/15-513 Introduction to Computer Systems")).toBe(true);
  expect(r("9780140328721", "Fantastic Mr. Fox: Dahl, Roald", 1, 0)).toBe(true);
  expect(r("1Z999AA10123456784", "Tracking Your Shipment | FedEx", 2)).toBe(true);
  expect(r("why is it called", "anything at all")).toBe(false);
  expect(relJudgeable("who are you who do you work for")).toBe(false);
  expect(relJudgeable("how to reset airpods")).toBe(true);
  expect(r("nobody loves me", "Feel like nobody love you")).toBe(true);
});

test("relevance second look: synonyms of the page's own topic stay (UPS tracking), generic junk still folds", async () => {
  const { topicOf, relWords } = await import("../files/core.js");
  const rel = Array.from({ length: 6 }, (_, i) => ({ title: `Track package ${i} | tracking status`, snippet: "Enter a tracking number to track your package delivery status." }));
  const same = topicOf(rel, relWords("1Z999AA10123456784"));
  expect(same({ title: "Tracking | UPS - Germany", snippet: "Track your package status" })).toBe(true);
  expect(same({ title: "Wendy's 2 for $3 Biggie Bundles", snippet: "Get a burger and fries" })).toBe(false);
});

test("polish: one clean-up for every title and description", async () => {
  const { tidyText, tidyTitle } = await import("../files/core.js");
  expect(tidyText("Tom &amp; Jerry &quot;live&quot;")).toBe('Tom & Jerry "live"');
  expect(tidyText("Travis Scott in GTA >>>>>> 🔥🔥🔥🔥🔥")).toBe("Travis Scott in GTA 🔥");
  expect(tidyText("WOW!!!!! really????")).toBe("WOW! really?");
  expect(tidyText("and so on.... more")).toBe("and so on… more");
  expect(tidyText("bold word ")).toBe("bold word "); // text pieces keep their edge spaces
  expect(tidyTitle(" | Something - ")).toBe("Something");
});

test("relevance: core words most results share; a common shared word isn't enough", () => {
  const words = C.relWords("using dbr 12 on a pole");
  expect(words).toContain("dbr12");
  const texts = ["Yamaha DBR12 monitor duty?", "Setting up a Yamaha DBR12 powered speaker", "How To Use DBR12 Powered", "Yamaha DBR12 on a speaker pole", "DBR12 review", "Useing or Using – Which Spelling Is Correct?", "Best speaker stands"];
  const core = C.relCore(words, texts);
  expect(core).toEqual(["dbr12"]);
  expect(C.matchShare(core, texts[5])).toBe(0);
  expect(C.matchShare(core, texts[3])).toBeGreaterThan(0);
  expect(C.relCore(words, texts.slice(0, 3))).toEqual([]);
});

test("site search: the highest-ranked matching site is the one meant (nothing moves), one result shown, its other results and look-alikes folded under it", () => {
  const psl = (h) => h.split(".").slice(-2).join(".");
  const it = (u, t) => ({ url: u, title: t });
  const items = [it("https://www.reddit.com/r/mangapiracy/x", "[Asura Scans]"), it("https://asurascans.com/", "Asura Novels"), it("https://asurascans.com/browse", "Browse | Asura Scans"), it("https://asurascans.com/series/a", "A"), it("https://asurascanz.com/", "Asura Scans – Read Comics"), it("https://asurascans.my/", "Asura Scans manhua"), it("https://en.wikipedia.org/wiki/Asura", "Asura")];
  for (const q of ["asura scans", "asurascaxs"]) {
    const p = C.planPage(items, C.listCtx(q, psl));
    expect([q, p.shown.map((r) => r.url)]).toEqual([q, ["https://www.reddit.com/r/mangapiracy/x", "https://asurascans.com/", "https://en.wikipedia.org/wiki/Asura"]]);
    expect(p.folds.get("asurascans.com").items.length).toBe(2);
    expect(p.folds.get("~alike").items.map((r) => r.site)).toEqual(["asurascanz.com", "asurascans.my"]);
  }
  expect(C.navName("how do i reset my airpods")).toBe("");
  expect(C.navName("what is asura?")).toBe("");
});

test("one scale: format shares, box worth, box position", () => {
  const f = C.fmtShares({ video: 0.8, image: 0.1, text: 0.1 });
  expect(f.video).toBeCloseTo(0.8);
  expect(C.fmtShares(null)).toBe(null);
  const w = C.boxWorth(f, [0.9, 0.7, 0.8, null, 0.1], "video"); // best 3 mean 0.8 x 0.8
  expect(w).toBeCloseTo(0.64);
  expect(C.boxAt(f, [0.99, 0.95, 0.9], w)).toBe(1); // a how-to video beats every text result but the top one
  const g = C.fmtShares({ video: 0.05, image: 0.05, text: 0.9 });
  expect(C.boxAt(g, [0.9, 0.8, 0.7], C.boxWorth(g, [0.9], "video"))).toBe(3); // text search: after the last
});

test("M2: fetch cutoff and blocks that may go first", () => {
  expect(C.median([0.3, null, 0.1, 0.2])).toBeCloseTo(0.2);
  expect(C.median([0.1, 0.2, 0.3, 0.4])).toBeCloseTo(0.25);
  expect(C.median([])).toBe(null);
  expect(C.blockGo(0.4, null)).toBe(true); // no samples yet: fetch, so the cutoff gets measured
  expect(C.blockGo(0.4, 0.5)).toBe(false);
  expect(C.blockGo(0.6, 0.5)).toBe(true);
  expect(C.blockGo(undefined, 0.1)).toBe(false);
  const f = C.fmtShares({ video: 0, image: 0, text: 1 });
  expect(C.boxAt(f, [0.5, 0.4], 0.9, 0)).toBe(0); // a sure answer may go above the top result
  expect(C.boxAt(f, [0.5, 0.4], 0.45, 0)).toBe(1);
});

test("M2: block share against plain web pages", () => {
  const f = C.fmtShares({ video: 0.2, image: 0.2, text: 0.6 });
  expect(C.blockShare(f, { forums: 0.8, web: 0.4 }, "forums")).toBeCloseTo(1.2);
  expect(C.blockShare(f, { forums: 0.8, web: 0 }, "forums")).toBe(null);
  expect(C.blockShare(null, { forums: 0.8, web: 0.4 }, "forums")).toBe(null);
});

test("M3/v164: copies on other sites are hidden (the first stays); variety tie-break is off until measured", () => {
  const S = "How to reset your AirPods: put them in the case, close the lid, wait 30 seconds";
  const items = [
    { url: "https://a.example.com/reset", title: "How to reset AirPods - Guide", snippet: S },
    { url: "https://b.example.net/airpods", title: "How to reset AirPods", snippet: S + "..." },
    { url: "https://c.example.org/x", title: "How to reset AirPods - Copy Site", snippet: S.slice(0, 50) + " ..." },
    { url: "https://d.example.org/y", title: "AirPods not connecting? Fixes", snippet: "Different page about connection problems and fixes" },
  ];
  const p = C.planPage(items, C.listCtx("how to reset airpods", null));
  expect(p.shown.map((r) => r.url)).toEqual(["https://a.example.com/reset", "https://d.example.org/y"]);
  expect(p.dups.map((r) => r.url)).toEqual(["https://b.example.net/airpods", "https://c.example.org/x"]);
  expect(p.folds.size).toBe(0);
  expect(C.sameCopy(C.copyKey({ title: "Home", snippet: S }), C.copyKey({ title: "Home", snippet: S }))).toBe(false); // too short to tell apart
});

test("M4: shape pick from the needs call", () => {
  expect(C.shapePick({ s: { steps: 0.4, compare: 0.15, timeline: 0.15, chart: 0.1, plain: 0.2 } })).toBe("steps");
  expect(C.shapePick({ s: { steps: 0.19, compare: 0.2, timeline: 0.2, chart: 0.2, plain: 0.21 } })).toBe("");
  expect(C.shapePick({ s: { steps: 0.1, compare: 0.1, timeline: 0.1, chart: 0.1, plain: 0.6 } })).toBe("");
  expect(C.shapePick(null)).toBe("");
});

test("boxes hold only what's worth the results they push down; never stacked", async () => {
  const CT = await import("../files/core.js");
  const it = (ai) => ({ ai });
  expect(CT.blockPick([it(0.9), it(0.2), it(0.7), it(0.5)], 0.5, 0.3).map((r) => r.ai)).toEqual([0.9, 0.7]); // 0.5*0.5 < 0.3
  expect(CT.blockPick([it(0.9), it(0.2)], 0.5, 0.3)).toEqual([]); // one worthy item is just a result
  expect(CT.blockPick([it(0.9), it(0.2)], 0.5, 0.3, 8, 0).length).toBe(1); // a drawn box may take one more
  expect(CT.blockPick([{}, {}, {}], 0.5, 0.3, 2).length).toBe(2); // no AI scores: degoog's order up to the cap
  expect(CT.blockPick([it(0.9), it(0.8)], null, null, 1).length).toBe(1);
  // v168 ⚑: every item fits well -> still no more than the cap (18 forum threads were drawn)
  expect(CT.blockPick(Array.from({ length: 18 }, () => it(1)), 0.5, 0.3, 4).length).toBe(4);
  expect(CT.boxSpot(2, 5, (i) => i === 2 || i === 3)).toBe(4);
  expect(CT.boxSpot(4, 5, () => true)).toBe(5);
});

// v111: the searched-for name's own account on a shared site counts as one place (first shown, the rest folded)
test("page plan: a name's own account on another site folds like its own site", () => {
  const r = (url, title) => ({ url, title, snippet: `${title} snippet words here` });
  const items = [r("https://examplenet.com/", "Examplenet home"), r("https://github.com/examplenet/examplenet", "examplenet/examplenet repo"),
    r("https://github.com/examplenet", "Examplenet org"), r("https://github.com/someone/other", "Other project"), r("https://news.site.org/a", "Examplenet review")];
  const p = C.planPage(items, C.listCtx("examplenet", psl));
  const shown = p.shown.map((x) => x.url);
  expect(shown).toContain("https://github.com/examplenet/examplenet");
  expect(shown).not.toContain("https://github.com/examplenet");
  expect(shown).toContain("https://github.com/someone/other");
  const f = p.folds.get("github.com/examplenet");
  expect(f && f.items.map((x) => x.url)).toEqual(["https://github.com/examplenet"]);
  expect(C.acctOf("https://github.com/someone/examplenet", "examplenet")).toBe("");
});

// v125: spaces an engine broke into one token are joined back only when the joined form is in the page's address
test("joinBroken: address-checked joins only", () => {
  const u = "https://www.reddit.com/r/ProtonMail/wiki/faq";
  expect(C.tidyTitle("r/ ProtonMail FAQ: Answers", u)).toBe("r/ProtonMail FAQ: Answers");
  expect(C.tidyText("Visit proton. me today", "https://proton.me/family")).toBe("Visit proton.me today");
  expect(C.tidyText("follow @ discord now", "https://x.com/discord")).toBe("follow @discord now");
  expect(C.tidyTitle("Proton Mail plans", "https://protonmail.com/x")).toBe("Proton Mail plans");
  expect(C.tidyTitle("and/ or something", u)).toBe("and/ or something");
  expect(C.tidyTitle("r/ ProtonMail FAQ")).toBe("r/ ProtonMail FAQ"); // no address: nothing to judge by
});

// v145 ⚑: what the results are about, and a card that answers something else
test("resultsSubject / cardOff", () => {
  const drop = /^(weather|forecast|hourly|daily|day)$/i;
  const titles = ["Brookvale Weather News and Updates", "Brookvale, ZZ Hourly Weather", "7-Day Forecast 40.43N 79.98W", "10-Day Weather Forecast for Brookvale, Zedland", "Brookvale, ZZ Weather Forecast, Conditions, and Maps", "Brookvale, ZZ"];
  expect(C.resultsSubject(titles, drop)).toBe("Brookvale");
  expect(C.resultsSubject(["Alpha thing", "Beta thing", "Gamma thing", "Delta thing"], drop)).toBe(null);
  expect(C.cardOff("Bavlinsk, Elsewhere", "bvl", "Brookvale")).toBe(true);
  expect(C.cardOff("Brookvale, Zedland", "bvl", "Brookvale")).toBe(false);
  expect(C.cardOff("Paris, France", "paris", "Brookvale")).toBe(false);
  expect(C.cardOff("Paris, France", "paris tx", null)).toBe(false);
});

test("vidSimilar: same thing in other packaging stacks; another video on the same search doesn't", () => {
  expect(C.vidSimilar("Acme Band - Zorbel Song (Lyrics)", "Acme Band - Zorbel Song Live at Example Hall")).toBe(true);
  expect(C.vidSimilar("How to reset Widget Pro", "How to reset Widget Max")).toBe(true);
  expect(C.vidSimilar("Zorbel Song guitar tutorial for beginners", "Zorbel Song reaction first time")).toBe(false);
  expect(C.vidSimilar("Official Video HD", "Official Audio HD")).toBe(false); // packaging words only
});

test("v164: one YouTube video under any address is one page; copies hidden; videos stack per channel, pages per site", () => {
  const ids = ["https://www.youtube.com/watch?v=VsmNQyntKL8", "https://m.youtube.com/watch?v=VsmNQyntKL8&t=3", "https://youtu.be/VsmNQyntKL8", "https://www.youtube.com/shorts/VsmNQyntKL8"].map(C.docKey);
  expect(new Set(ids).size).toBe(1);
  const ctx = C.listCtx("zorbel", null);
  const v = (id, ch, t) => ({ url: `https://www.youtube.com/watch?v=${id}`, ch, title: t, snippet: `${t} video` });
  const items = [
    v("aaaaaaaaaaa", "Acme", "Zorbel one"), v("bbbbbbbbbbb", "Acme", "Zorbel two"), v("ccccccccccc", "Acme", "Zorbel three"),
    v("ddddddddddd", "Other", "Zorbel four"),
    { url: "https://example.com/a", title: "The zorbel explained in full detail", snippet: "A long explanation of the zorbel and its uses." },
    { url: "https://copy.example.org/x", title: "The zorbel explained in full detail", snippet: "A long explanation of the zorbel and its uses." },
  ];
  const p = C.planPage(items, ctx);
  expect(p.shown.map((r) => r.title)).toEqual(["Zorbel one", "Zorbel two", "Zorbel four", "The zorbel explained in full detail"]);
  expect([...p.folds.values()].map((f) => [f.label, f.items.map((r) => r.title)])).toEqual([["Acme", ["Zorbel three"]]]);
  expect(p.dups.map((r) => r.url)).toEqual(["https://copy.example.org/x"]); // a copy on another site is hidden, not folded
});

test("contentAsk: searches for the thing itself (lyrics, recipe, specs), not for talk about it", () => {
  expect(C.contentAsk("zorbel song lyrics")).toBe(true);
  expect(C.contentAsk("banana bread recipe")).toBe(true);
  expect(C.contentAsk("widget pro specs")).toBe(true);
  expect(C.contentAsk("zorbel song lyrics reddit")).toBe(false);
  expect(C.contentAsk("why is widget pro price so high")).toBe(false);
  expect(C.contentAsk("best mechanical keyboard")).toBe(false);
});

// v216 (NEXT task 17): dictionary pages are dropped unless the search asks about the word
test("core v216: dictAsk / dictOff", () => {
  for (const q of ["define under", "under meaning", "what does ngl mean", "synonym for happy", "happy synonyms", "how to pronounce quinoa", "how to spell necessary", "def ephemeral", "ephemeral def", "under in a sentence", "what does lol stand for", "plural of cactus", "how do you say hello in spanish"]) expect([q, C.dictAsk(q)]).toEqual([q, true]);
  for (const q of ["under", "something", "default settings", "undefined is not a function", "microsoft word download", "mean girls", "elden ring spells", "nyt games"]) expect([q, C.dictAsk(q)]).toEqual([q, false]);
  expect(C.dictOff("under", "https://www.merriam-webster.com/dictionary/under", "Under Definition & Meaning")).toBe(true);
  expect(C.dictOff("under", "https://en.wiktionary.org/wiki/under", "under - Wiktionary")).toBe(true);
  expect(C.dictOff("something", "https://www.britannica.com/dictionary/something", "Something")).toBe(true);
  expect(C.dictOff("using dbr 12 on a pole", "https://blog.example.com/useing", "Useing or Using – Which Spelling Is Correct?")).toBe(true);
  expect(C.dictOff("under meaning", "https://www.merriam-webster.com/dictionary/under", "Under Definition & Meaning")).toBe(false);
  expect(C.dictOff("nyt games", "https://www.nytimes.com/puzzles/spelling-bee", "Spelling Bee - The New York Times")).toBe(false);
  expect(C.dictOff("best tv", "https://example.com/hd", "High Definition TVs reviewed")).toBe(false);
  expect(C.dictOff("something beatles", "https://songmeanings.com/x", "Something by The Beatles - meaning of the lyrics")).toBe(false);
  expect(C.dictOff("britannica beatles", "https://www.britannica.com/topic/the-Beatles", "The Beatles | History")).toBe(false);
});

// v229 (DESIGN.md): a card shows only when the search names its subject; one shared word is not naming it
test("v229 namesIt: the search must name the card's thing", () => {
  expect(C.namesIt("wearing sports goggles uncomfy", "Intraocular pressure while wearing swimming goggles", "doi.org a study")).toBe(false);
  expect(C.namesIt("yamaha dbr10 specs", "Yamaha DBR10", "powered speaker")).toBe(true);
  expect(C.namesIt("how did george harrison die", "George Harrison", "")).toBe(true);
  expect(C.namesIt("tailscale", "tailscale/tailscale", "GitHub repository")).toBe(true);
  expect(C.namesIt("dbr10 review", "Yamaha DBR10", "powered speaker")).toBe(true);
});
// v229 (Alex: "why are discussions and forums 4"): with the worths of the results it pushes down, each extra item must
// beat the next result it costs: the count comes from the scores, not a cap
test("v229 blockPick: each item must beat the next result it pushes down", () => {
  const it = (ai) => ({ ai });
  const xs = [it(0.9), it(0.8), it(0.7), it(0.6), it(0.5), it(0.4)];
  // share 1: items 0.9, 0.8, 0.7 beat results 0.75, 0.72, 0.65; item 0.6 loses to 0.62
  expect(C.blockPick(xs, 1, 0.3, 4, 2, [0.75, 0.72, 0.65, 0.62, 0.3]).map((r) => r.ai)).toEqual([0.9, 0.8, 0.7]);
  // weak results below: more than the old cap of 4 stay
  expect(C.blockPick(xs, 1, 0.1, 4, 2, [0.1, 0.1, 0.1, 0.1, 0.1, 0.1]).length).toBe(6);
  // without the list, the old rule and cap
  expect(C.blockPick(xs, 1, 0.1, 4).length).toBe(4);
});

test("v237 images: cards whose words say little go to the image AI; folded only well under the page's typical score", async () => {
  const { relWords, mediaWeak, mediaWeakFold } = await import("../files/core.js");
  const w = relWords("acme widget deluxe");
  expect(mediaWeak(w, "https://example.org/ Jane Doe", 2)).toBe(true); // short title, none of the words
  expect(mediaWeak(w, "https://example.org/ IMG_6022", 2)).toBe(true);
  expect(mediaWeak(w, "https://example.org/ Acme Widget Deluxe boxed set", 5)).toBe(false); // names it
  expect(mediaWeak(w, "https://example.org/ Acme logo on a red mug", 6)).toBe(true); // 1 of 3 words
  expect(mediaWeak(w, "https://example.org/ a long title about something else entirely", 7)).toBe(false); // words already fold it
  expect(mediaWeak([], "anything", 1)).toBe(false); // nothing to judge with
  expect(mediaWeakFold(0.01, 0.2)).toBe(true);
  expect(mediaWeakFold(0.15, 0.2)).toBe(false); // near the page's typical score: stays
  expect(mediaWeakFold(undefined, 0.2)).toBe(false); // no AI score: stays
});

// v256 (task 58 ⚑): "why is it called <product>": results and questions that share only the question's frame leave
test("question frame: a result or PAA question sharing only why/is/it/called with the search leaves", async () => {
  const { relWords, relJudgeable, matchShare, qOnly } = await import("../files/core.js");
  const q = "why is it called zorblex";
  expect(relWords(q)).toEqual(["zorblex"]);
  expect(relJudgeable(q)).toBe(true);
  expect(qOnly(q, "youtube.com Some Artist - Why (Official Music Video)")).toBe(true);
  expect(qOnly(q, "youtube.com Why - YouTube")).toBe(true);
  expect(matchShare(relWords(q), "Why is it called tailgating?")).toBe(0);
  expect(qOnly(q, "Why is it called tailgating?")).toBe(true);
  expect(qOnly(q, "zorblex.com Why Zorblex? Our story")).toBe(false);
  expect(qOnly(q, "A page about cooking pasta")).toBe(false); // no frame word either: the usual fold decides
  expect(qOnly("zorblex why", "Why - YouTube")).toBe(false); // not a question search
  expect(qOnly("why is it called", "Why - YouTube")).toBe(false); // all frame: nothing else to judge by
  expect(relWords("why is it called")).toEqual(["called"]);
  expect(relJudgeable("who are you who do you work for")).toBe(false);
});

// v282 (task 42, SNIPPETS 4.6): three answer sizes from the search words. Fails on v281 (no aiSize).
test("aiSize: Steps for how-tos, Short for facts, Medium for explanations, overviews and bare names", async () => {
  const C = await import("../files/core.js");
  const k = (q) => C.aiSize(q).k;
  expect(k("how to reset airpods")).toBe("steps"); expect(C.aiSize("how to reset airpods").lines).toBe(8);
  expect(k("golden gate bridge height")).toBe("short"); expect(C.aiSize("when was rome founded").lines).toBe(2);
  expect(k("is coffee bad for you")).toBe("short");
  expect(k("ephemeral def")).toBe("short");
  expect(k("why did rome fall")).toBe("medium"); expect(C.aiSize("why did rome fall").lines).toBe(5);
  expect(k("how does a transistor work")).toBe("medium");
  expect(k("best mechanical keyboard")).toBe("medium");
  expect(k("cardamom")).toBe("medium");
  expect(k("ecoflow river3")).toBe("medium");
});

test("audit U6: one date wording (dayDiff, relDate, ageShort, ageLong)", () => {
  const now = new Date(2026, 10, 22, 9, 0).getTime();
  expect([new Date(2026, 10, 22, 0, 5), new Date(2026, 10, 21, 23, 59), new Date(2026, 10, 23, 8, 0)].map((d) => C.dayDiff(d, now))).toEqual([0, 1, -1]);
  expect(C.relDate(now - 3 * 864e5, now)).toBe("3 days ago"); // a number works like a date
  expect([36e5 * 5, 864e5, 864e5 * 3, 864e5 * 10, 864e5 * 100, 864e5 * 800].map((d) => C.ageLong(now - d, now))).toEqual(["5 hours ago", "1 day ago", "3 days ago", "1 week ago", "3 months ago", "2 years ago"]);
  expect([36e5 * 5, 864e5, 864e5 * 3].map((d) => C.ageShort(now - d, now))).toEqual(["5 hr", "1 day", "3 days"]);
  expect(C.ageLong(0, now)).toBe("");
});

// Task 166 (⚑ 1797908505667): published dates on rows and cards are short and relative, one rule
test("task 166: published dates, every edge", () => {
  const now = new Date(2026, 10, 22, 9, 7, 3).getTime(), M = 6e4, H = 36e5, D = 864e5, MO = 2629800e3, Y = 31557600e3;
  const at = (ms) => C.ageShort(now - ms, now);
  expect([0, M, 59 * M, H - 1, H, D - 1, D, 2 * D, 7 * D - 1, 7 * D, 30 * D - 1, 30 * D, 2 * MO, 365 * D - 1, 365 * D, 2 * Y - 1, 2 * Y].map(at))
    .toEqual(["1 min", "1 min", "59 min", "59 min", "1 hr", "23 hr", "1 day", "2 days", "6 days", "1 wk", "4 wk", "1 mo", "2 mo", "11 mo", "1 yr", "1 yr", "2 yr"]);
  // what an engine wrote keeps its count
  expect(["30 seconds ago", "5 minutes ago", "45 mins ago", "3 hours ago", "2 hr. ago", "1 day ago", "3 weeks ago", "1 month ago", "2 months ago", "11 months ago", "1 year ago", "Streamed 2 years ago"].map((s) => C.dateLabel(s, now)))
    .toEqual(["1 min", "5 min", "45 min", "3 hr", "2 hr", "1 day", "3 wk", "1 mo", "2 mo", "11 mo", "1 yr", "2 yr"]);
  // only the day is known: today or whole days, never an hour, at any time of the day
  for (const h of [0, 9, 23]) {
    const n = new Date(2026, 10, 22, h, 30).getTime();
    expect(["Nov 22, 2026", "2026-11-22", "2026-11-22T00:00:00Z", "2026-11-22T00:00:00", "today", "22 Nov 2026", "11/22/2026"].map((s) => C.dateLabel(s, n))).toEqual(Array(7).fill("today"));
    expect(["Nov 21, 2026", "2026-11-21", "yesterday"].map((s) => C.dateLabel(s, n))).toEqual(["1 day", "1 day", "1 day"]);
    expect(C.ageShort(Date.UTC(2026, 10, 19), n)).toBe("3 days"); // a midnight stamp is a day too
  }
  expect(C.dateLabel(new Date(now - 5 * H).toISOString(), now)).toBe("5 hr"); // a real time gives hours
  // still ahead: the exact date; a clock a few minutes off: just published; no date: as written, or nothing
  expect(["Nov 23, 2026", "Dec 30, 2026"].map((s) => C.dateLabel(s, now))).toEqual(["Nov 23, 2026", "Dec 30, 2026"]);
  expect(at(-5 * M)).toBe("1 min");
  expect(at(-3 * D)).toBe("Nov 25, 2026");
  expect([C.dateLabel("Spring sale", now), C.ageShort(0, now), C.pubStamp("", now)]).toEqual(["Spring sale", "", 0]);
});

// Task 139 (b): the Discussions box's one rule; (c): crossposts share one key
test("core task 139: forumsAsked and threadKey", () => {
  expect(C.forumsAsked(null)).toBe(false);
  expect(C.forumsAsked({ b: { forums: 0.2, web: 0.8 }, n: { people: 0.1, knowing: 0.7 } })).toBe(false);
  expect(C.forumsAsked({ b: { forums: 0.6, web: 0.5 } })).toBe(true);
  expect(C.forumsAsked({ b: { forums: 0.3, web: 0.6 }, n: { people: 0.8, knowing: 0.5, question: 0.2 } })).toBe(true);
  expect(C.forumsAsked({ b: { web: 0.6 }, n: { people: 0.9 } })).toBe(false);
  const k = C.threadKey("Is Brindle Supply legit? : r/tools", "");
  expect(k).toBe(C.threadKey("Is Brindle Supply legit? : r/BuyItForLife", ""));
  expect(k).toBe(C.threadKey("r/tools on Reddit: Is Brindle Supply legit?", ""));
  expect(k).not.toBe(C.threadKey("Is Brindle Supply worth it? : r/tools", ""));
  expect(C.threadKey("Help", "short")).toBe("");
});

test("task 140 (b): one Reddit title rule for every tab; cut-off quotes go, inch marks stay", () => {
  expect(C.redditTitle("r/pics on Reddit: My cat on a sunny day")).toEqual({ title: "My cat on a sunny day", sub: "pics" });
  expect(C.redditTitle("From the aww community on Reddit: Look at him")).toEqual({ title: "Look at him", sub: "aww" });
  expect(C.redditTitle("Best desk setup : r/battlestations - Reddit")).toEqual({ title: "Best desk setup", sub: "battlestations" });
  expect(C.redditTitle("r/EarthPorn - Sunset over Yosemite")).toEqual({ title: "Sunset over Yosemite", sub: "EarthPorn" });
  expect(C.redditTitle("My new keyboard (r/MechanicalKeyboards)")).toEqual({ title: "My new keyboard", sub: "MechanicalKeyboards" });
  expect(C.redditTitle("Just a post | Reddit")).toEqual({ title: "Just a post", sub: "" });
  expect(C.redditTitle("Reddit - Dive into anything").title).toBe("");
  expect(C.fixQuotes('"How I fixed my bike')).toBe("How I fixed my bike");
  expect(C.fixQuotes('Best lines from “')).toBe("Best lines from");
  expect(C.fixQuotes('Dell 27" monitor review')).toBe('Dell 27" monitor review');
  expect(C.fixQuotes('"Quoted" title')).toBe('"Quoted" title');
});

test("task 161: mainTopic = what over half of the results share; relThin = under half of a 3+ word search", async () => {
  const { mainTopic, relThin } = await import("../files/core.js");
  const good = (i) => ({ title: `Garden bench ${i}`, snippet: "Wooden benches for the garden." }), odd = (i) => ({ title: `Casino bonus ${i}`, snippet: "Spin casino slots." });
  const on = mainTopic([good(1), odd(1), good(2), odd(2), good(3), odd(3), good(4), odd(4), good(5), good(6)]);
  expect(on(good(9))).toBe(true);
  expect(on({ title: "Benches on sale", snippet: "" })).toBe(true);
  expect(on(odd(9))).toBe(false); // 4 of 10 share "casino": not the topic
  expect(mainTopic(["Alpha one", "Bravo two", "Delta four", "Gamma five"].map((title) => ({ title })))).toBeNull();
  expect(mainTopic([])).toBeNull();
  expect(relThin("walnut desk organizer", "Walnut - Wikipedia. A walnut is the seed of a tree")).toBe(true);
  expect(relThin("walnut desk organizer", "Desk organizer in oak")).toBe(false);
  expect(relThin("walnut desk", "Walnut")).toBe(false); // two words: one of them is half
  expect(relThin("mount dbr 12 pole", "DBR12 speaker pole")).toBe(false);
  expect(relThin("best air fryer basket", "Airfryer liners")).toBe(false);
});
test("task 190: page stamps leave the description wherever they stand, sentences keep theirs", () => {
  expect(C.cleanSnippet("Great overview of mixers and filters · Dec 22, 2026 · Includes a full demo of the board.")).toEqual({ date: "Dec 22, 2026", text: "Great overview of mixers and filters … Includes a full demo of the board." });
  expect(C.cleanSnippet("A long talk about amplifiers and tubes | 3 days ago")).toEqual({ date: "3 days ago", text: "A long talk about amplifiers and tubes" });
  expect(C.cleanSnippet("Comments; Six reasons to get a better microphone today").text).toBe("Six reasons to get a better microphone today");
  const s = "In 1999 the lab moved. On May 3, 1999 he left the company and started again.";
  expect(C.cleanSnippet(s)).toEqual({ date: "", text: s });
  const t = "The firm was founded — May 3, 1999 — by two friends from school.";
  expect(C.cleanSnippet(t).date).toBe("");
});
