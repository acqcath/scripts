// Round 3 (task 44): source-line data read from the engines' own answers, Videos holds only videos, empty tabs
import { test, expect } from "bun:test";
process.env.CT_NO_TIMERS = "1";
const S = await import("../files/index.js");
const C = await import("../files/core.js");

const res = (body) => new Response(body, { status: 200 });
// An engine as degoog runs it: asks context.fetch, reads the answer, returns results
const engine = (name, url, results) => ({ name, async executeSearch(q, p, t, context) { const f = context?.fetch ?? fetch; await (await f(url)).text(); context?.mark?.(); return results; } });
const run = async (name, url, body, results) => {
  const e = engine(name, url, results);
  expect(S.mtWrap(e)).toBe(true);
  expect(S.mtWrap(e)).toBe(false); // never twice
  let marked = 0;
  const out = await e.executeSearch("q", 1, "any", { fetch: async () => res(body), mark: () => marked++ });
  expect(out).toBe(results);
  expect(marked).toBe(1); // the rest of the context still works
  return out;
};
const applied = (results, type) => { const r = { results: results.map((x) => ({ ...x })) }; S.mtApply(r, type); return r.results; };

test("video engines: channel and age by address", async () => {
  const bing = `<div data-svcptid="VideoResults"><div mmeta='{"murl":"https://www.youtube.com/watch?v=AAAAAAAAAAA","turl":"x"}'><div class="mc_vtvc_meta"><div class="mc_vtvc_meta_row"><span>1.2M views</span><span>2 years ago</span></div><div class="mc_vtvc_meta_row"><span>YouTube</span><span>Chan Cooks</span></div></div></div></div>`;
  await run("Bing Videos", "https://www.bing.com/videos/search?q=x", bing, [{ url: "https://www.youtube.com/watch?v=AAAAAAAAAAA" }]);
  const brave = `x={results:[{url:"https://vimeo.com/12345",title:"t",age:"May 3, 2022",video:{duration:"1:00",creator:"Edge Lab"}},{url:"https://vimeo.com/999",title:"u",video:{}}]}`;
  await run("Brave Videos", "https://search.brave.com/videos?q=x", brave, []);
  await run("DuckDuckGo Videos", "https://duckduckgo.com/v.js?q=x", JSON.stringify({ results: [{ content: "https://www.youtube.com/watch?v=BBBBBBBBBBB", uploader: "DDG Chan", published: "2021-05-03T10:00:00.0000000" }] }), []);
  const sp = `junk\nReact.createElement(UIStartpage.AppSerpVideos, ${JSON.stringify({ render: { presenter: { regions: { mainline: [{ display_type: "video-youtube", results: [{ clickUrl: "https://www.youtube.com/watch?v=CCCCCCCCCCC", publishDate: "2020-01-02", channelTitle: "SP Chan" }] }] } } } })}),\n`;
  await run("Startpage Videos", "https://www.startpage.com/sp/search", sp, []);
  const yt = `var ytInitialData = {"c":[{"videoRenderer":{"videoId":"DDDDDDDDDDD","publishedTimeText":{"simpleText":"3 months ago"},"ownerText":{"runs":[{"text":"YT \\u0026 Co"}]}}}]};`;
  await run("YouTube", "https://www.youtube.com/results?search_query=x", yt, []);
  const r = applied(["https://youtu.be/AAAAAAAAAAA", "https://vimeo.com/12345", "https://www.youtube.com/watch?v=BBBBBBBBBBB", "https://www.youtube.com/watch?v=CCCCCCCCCCC", "https://www.youtube.com/watch?v=DDDDDDDDDDD", "https://vimeo.com/999"].map((url) => ({ url })), "videos");
  expect(r.map((x) => x.ctCh || "")).toEqual(["Chan Cooks", "Edge Lab", "DDG Chan", "SP Chan", "YT & Co", ""]);
  expect(r.map((x) => C.ageShort(x.ctUp || 0)).slice(0, 5).every((a) => /^\d+ (?:mo|yr)$/.test(a))).toBe(true);
  expect(C.ageShort(r[0].ctUp)).toBe("2 yr");
  expect(r[5].ctUp).toBeUndefined();
});

test("science engines: journal, year, citations by title", async () => {
  const cases = [
    ["Europe PMC", "https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=x", JSON.stringify({ resultList: { result: [{ title: "Sleep and memory.", journalInfo: { journal: { title: "Nature Reviews" } }, pubYear: "2019", citedByCount: 1234 }] } }), "Sleep and memory", { j: "Nature Reviews", y: 2019, c: 1234 }],
    ["OpenAlex", "https://api.openalex.org/works?search=x", JSON.stringify({ results: [{ title: "Alex paper", primary_location: { source: { display_name: "Cell" } }, publication_year: 2020, cited_by_count: 7 }] }), "Alex Paper", { j: "Cell", y: 2020, c: 7 }],
    ["Semantic Scholar", "https://www.semanticscholar.org/api/1/search", JSON.stringify({ results: [{ title: { text: "S2 paper" }, journal: { name: "PNAS" }, citationStats: { numCitations: 3 }, pubDate: "2018-02-01" }] }), "S2 paper", { j: "PNAS", y: 2018, c: 3 }],
    ["Crossref", "https://api.crossref.org/works?query=x", JSON.stringify({ message: { items: [{ title: ["CR paper"], "container-title": ["BMJ"], issued: { "date-parts": [[2017, 1]] }, "is-referenced-by-count": 0 }] } }), "CR paper", { j: "BMJ", y: 2017, c: 0 }],
    ["CORE", "https://api.core.ac.uk/v3/search/works/?q=x", JSON.stringify({ results: [{ title: "Core paper", journals: [{ title: "PLOS ONE" }], yearPublished: 2016 }] }), "Core paper", { j: "PLOS ONE", y: 2016, c: null }],
    ["arXiv", "https://export.arxiv.org/api/query?q=x", `<feed><entry><title>A model of\n replay</title><published>2024-03-01T00:00:00Z</published></entry></feed>`, "A model of replay", { j: "", y: 2024, c: null }],
    ["PubMed", "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?id=1", `<PubmedArticleSet><PubmedArticle><Article><Journal><JournalIssue><PubDate><Year>2022</Year></PubDate></JournalIssue><Title>The Journal of Neuroscience</Title></Journal><ArticleTitle>Spindles &amp; recall.</ArticleTitle></Article></PubmedArticle></PubmedArticleSet>`, "Spindles & recall", { j: "The Journal of Neuroscience", y: 2022, c: null }],
  ];
  for (const [name, url, body, title, want] of cases) {
    await run(name, url, body, [{ title, url: "https://doi.org/10/x" }]);
    expect(applied([{ title, url: "https://doi.org/10/x" }], "science")[0].ctSci).toEqual(want);
    expect(S.mtStatus()[name]).toEqual({ n: 1, d: 1 });
  }
  // a Web page that merely shares a paper's title gets no journal
  expect(applied([{ title: "CR paper", url: "https://example.com/cr" }], "web")[0].ctSci).toBeUndefined();
});

test("a parse that finds nothing keeps the answer's field names, not its text", async () => {
  await run("OpenAlex 2", "https://api.openalex.org/works?search=secretword", JSON.stringify({ items: [{ heading: "secretword" }] }), [{ title: "zzz", url: "https://x.org/z" }]);
  const s = S.mtStatus()["OpenAlex 2"];
  expect(s.d).toBe(0);
  expect(s.shape).toContain("heading");
  expect(s.shape).not.toContain("secretword");
});

test("a broken answer or fetch leaves the engine as it was", async () => {
  const e = engine("X Videos", "https://duckduckgo.com/v.js", [{ url: "https://a.b/c" }]);
  S.mtWrap(e);
  expect(await e.executeSearch("q", 1, "any", { fetch: async () => ({ text: async () => "{" }) })).toEqual([{ url: "https://a.b/c" }]);
  await expect(e.executeSearch("q", 1, "any", { fetch: async () => { throw new Error("blocked"); } })).rejects.toThrow("blocked");
});

test("parsing a big answer takes a few ms", () => {
  const row = (i) => `<div mmeta='{"murl":"https://www.youtube.com/watch?v=${String(i).padStart(11, "z")}"}'><div class="mc_vtvc_meta"><span>5 views</span><span>1 day ago</span><span>C${i}</span></div>${"<i>x</i>".repeat(200)}</div>`;
  const big = Array.from({ length: 200 }, (_, i) => row(i)).join("");
  const t = performance.now();
  expect(S.mtParse("https://www.bing.com/videos/search", big)).toBe(true);
  expect(performance.now() - t).toBeLessThan(60);
});

test("Videos holds only videos", () => {
  const r = { results: [{ url: "https://www.youtube.com/watch?v=AAAAAAAAAAA" }, { url: "https://www.wikihow.com/Sharpen" }, { url: "https://site.com/clip", duration: "2:00" }] };
  S.mtVideosOnly(r, "videos");
  expect(r.results.length).toBe(2);
  const w = { results: [{ url: "https://www.wikihow.com/Sharpen" }] };
  S.mtVideosOnly(w, "web");
  expect(w.results.length).toBe(1);
});

test("empty tab: its kind from Web, else plain Web; never on page 2", async () => {
  const web = [{ url: "https://zitherforum.org/threads/tuning/1", title: "a" }, { url: "https://en.wikipedia.org/wiki/Zither", title: "b" }];
  const asked = [];
  const hs = async (p) => { asked.push(p.searchType); return { results: p.searchType === "web" ? web : [] }; };
  const forums = { results: [] };
  await S.mtFill(forums, "rare zither tuning", { searchType: "forums", page: 1 }, hs);
  expect(forums.results.map((x) => x.url)).toEqual([web[0].url]);
  expect(forums.ctFall).toBe("kind");
  const news = { results: [] };
  await S.mtFill(news, "rare zither tuning", { searchType: "news", page: 1 }, hs);
  expect(news.results.length).toBe(2);
  expect(news.ctFall).toBe("web");
  asked.length = 0;
  const p2 = { results: [] };
  await S.mtFill(p2, "rare zither tuning", { searchType: "news", page: 2 }, hs);
  expect(asked).toEqual([]);
});

test("the results hook reads degoog's searchType: Videos drops pages, an empty Forums tab is filled", async () => {
  const v = { results: [{ url: "https://www.wikihow.com/Sharpen", title: "how to sharpen a knife" }, { url: "https://www.youtube.com/watch?v=EEEEEEEEEEE", title: "sharpen a knife" }], engineTimings: [] };
  await globalThis.__ctResults(v, "sharpen a knife", { searchType: "videos", type: "videos", page: 1 }, async () => ({ results: [] }));
  expect(v.results.map((x) => x.url)).toEqual(["https://www.youtube.com/watch?v=EEEEEEEEEEE"]);
  const f = { results: [], engineTimings: [] };
  await globalThis.__ctResults(f, "zither tuning chart", { searchType: "forums", type: "forums", page: 1 }, async (p) => ({ results: p.searchType === "web" ? [{ url: "https://old.reddit.com/r/zither/comments/1/x", title: "zither tuning chart" }] : [] }));
  expect(f.results.length).toBe(1);
}, 20000);

test("counts, ages, comment counters", () => {
  expect([850, 1000, 1234, 2000, 9999, 10400, 999600, 1400000].map(C.shortCount)).toEqual(["850", "1k", "1.2k", "2k", "10k", "10k", "1M", "1.4M"]);
  const now = Date.UTC(2026, 11, 10, 15, 20);
  expect([3600e3 * 5, 864e5 * 3, 864e5 * 100, 864e5 * 800].map((d) => C.ageShort(now - d, now))).toEqual(["5 hr", "3 days", "3 mo", "2 yr"]);
  const a = "r/ProtonMail · 12 votes · 84 comments · I moved my mail";
  expect(C.commentCut(a).n).toBe(84);
  expect(a.slice(C.commentCut(a).len)).toBe("I moved my mail");
  const h = "120 points • 45 comments • by x • Discussion: https://news.ycombinator.com/item?id=1";
  expect(C.commentCut(h, false).n).toBe(45);
  expect(C.commentCut("84 comments. Great thread").n).toBe(84);
  expect(C.commentCut("3 comments on the new rule", false)).toBe(null);
  expect(C.commentCut("We found 5 comments")).toBe(null);
  expect(C.commentLabel(1)).toBe("1 reply");
  expect(C.commentLabel(1200)).toBe("1.2k replies");
  expect(C.sciBits({ y: 2019, c: 1200 })).toBe("2019 · 1.2k cit.");
  expect(C.sciBits({ y: 0, c: null })).toBe("");
});

test("a tapped meaning pill leaves the typed words in the box (⚑ 1796760979162)", async () => {
  const A = await import("../files/answers.js");
  const chips = [{ text: "element", sc: 0.6 }, { text: "planet", sc: 0.4 }];
  expect(A.meaningTyped(chips, "mercury", "mercury planet")).toBe("mercury");
  expect(A.meaningTyped(chips, "mercury", "mercury")).toBe("");
  expect(A.meaningTyped(chips, "mercury", "venus")).toBe("");
});

test("reply counts (task 167): engine text anywhere on a forum row, thread keys for the site APIs", async () => {
  const t = "How I set it up for my family. · 84 comments";
  const a = C.commentAny(t);
  expect(a.n).toBe(84);
  expect(t.slice(0, a.at) + t.slice(a.at + a.len)).toBe("How I set it up for my family.");
  expect(C.commentAny("12 replies · 3 yr ago").n).toBe(12);
  expect(C.commentAny("We found 5 comments in the log")).toBe(null);
  expect(C.commentAny("no count here")).toBe(null);
  expect(S.ccKey("https://stackoverflow.com/questions/123/how-to")).toEqual({ kind: "stackoverflow", site: "stackoverflow", id: "123" });
  expect(S.ccKey("https://unix.stackexchange.com/questions/9/x")).toEqual({ kind: "stackexchange", site: "unix", id: "9" });
  expect(S.ccKey("https://news.ycombinator.com/item?id=42")).toEqual({ kind: "hn", id: "42" });
  expect(S.ccKey("https://community.home-assistant.io/t/some-topic/5501")).toEqual({ kind: "discourse", site: "community.home-assistant.io", id: "5501" });
  expect(S.ccKey("https://lemmy.world/post/77")).toEqual({ kind: "lemmy", site: "lemmy.world", id: "77" });
  // Reddit: counted, never asked (its .json is blocked)
  expect(S.ccKey("https://www.reddit.com/r/x/comments/abc/y/")).toEqual({ kind: "reddit" });
  expect(await S.ccFor([], ["https://www.reddit.com/r/x/comments/abc/y/"])).toEqual({});
  expect(S.ccStatus().rows.reddit[1]).toBeGreaterThanOrEqual(1);
});

test("reply counts (task 262): a failing Hacker News answer and the Reddit count field are recorded", async () => {
  const st0 = S.ccStatus();
  expect(st0.fld).toBeDefined();
  S.ccProbe({ results: [{ url: "https://www.reddit.com/r/x/comments/zz1/y/", source: "probeeng", title: "t", snippet: "plain", description: "55 comments" }] });
  expect(S.ccStatus().fld.probeeng).toEqual({ description: 1 });
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response("null", { status: 200 });
  try { await S.ccFor(["https://news.ycombinator.com/item?id=987654"]); } finally { globalThis.fetch = real; }
  const e = S.ccStatus().err.hn;
  expect(e[e.length - 1]).toEqual({ s: 200, h: "null", j: false });
});

test("reply counts (task 281): a Reddit count set off by separators and ended with a full stop is read", () => {
  const a = C.commentAny("Reddit · r/x · 5 yr ago · 45 comments. Some text after");
  expect(a && a.n).toBe(45);
  expect(C.commentAny("5 yr ago · 1,204 replies, 3 votes").n).toBe(1204);
  expect(C.commentAny("We found 5 comments. Then more")).toBe(null);
});

// Task 356: the Images engines send each picture's size in their own answers (degoog's result has none); it rides on the
// result as ctAR (height / width) so the page draws the tile in that shape before the picture arrives. Fails before 356.
test("image engines: each picture's shape from the engine's own answer", async () => {
  const q = (o) => JSON.stringify(o).replace(/"/g, "&quot;");
  const bing = `<a class="iusc" style="height:180px" m="${q({ murl: "https://a.example/full1.jpg", turl: "https://ts1.mm.bing.net/th?id=OIP.aa&pid=15.1" })}" href="/images/search?view=detailV2&amp;exph=1440&amp;expw=1920&amp;q=x">` +
    `<a class="iusc" m="${q({ murl: "https://a.example/nosize.jpg", turl: "https://ts1.mm.bing.net/th?id=OIP.bb" })}" href="/images/search?q=x">`;
  await run("Bing Images", "https://www.bing.com/images/async?q=x", bing, []);
  const brave = `results:[{title:"t",thumbnail:{src:"https://imgs.search.brave.com/abc/rs:fit:500:0",alt:null,height:750,width:500,original:r},properties:{url:r}},{thumbnail:{src:"https://imgs.search.brave.com/def",alt:null,height:null,width:null},properties:{url:r,height:800,width:1000}},{thumbnail:{src:"https://imgs.search.brave.com/ghi",alt:null,height:null,width:null},properties:{url:r,height:null,width:null}}]`;
  await run("Brave Images", "https://search.brave.com/images?q=x", brave, []);
  await run("DuckDuckGo Images", "https://duckduckgo.com/i.js?o=json&q=x", JSON.stringify({ results: [{ image: "https://c.example/d.png", thumbnail: "https://tse3.mm.bing.net/th/id/OIP.cc", width: 600, height: 300 }] }), []);
  const sp = `x\nReact.createElement(UIStartpage.AppSerpImages, ${JSON.stringify({ render: { presenter: { regions: { mainline: [{ display_type: "images-bing", results: [{ clickUrl: "/av/proxy-image?piurl=x", rawImageUrl: "https://e.example/f.jpg", thumbnailUrl: "/av/proxy-image?piurl=th1", width: 1000, height: 1250 }] }] } } } })}),\n`;
  await run("Startpage Images", "https://www.startpage.com/sp/search?cat=images", sp, []);
  const got = applied([
    { url: "https://p1", imageUrl: "https://a.example/full1.jpg", thumbnail: "/api/proxy/image?url=" + encodeURIComponent("https://ts1.mm.bing.net/th?id=OIP.aa&pid=15.1") },
    { url: "https://p2", imageUrl: "https://a.example/nosize.jpg", thumbnail: "https://ts1.mm.bing.net/th?id=OIP.bb" },
    { url: "https://p3", imageUrl: "https://x.example/y.jpg", thumbnail: "/api/proxy/image?url=" + encodeURIComponent("https://imgs.search.brave.com/abc/rs:fit:500:0") },
    { url: "https://p4", imageUrl: "https://x.example/z.jpg", thumbnail: "https://imgs.search.brave.com/def" },
    { url: "https://p4b", imageUrl: "https://x.example/w.jpg", thumbnail: "https://imgs.search.brave.com/ghi" },
    { url: "https://p5", imageUrl: "https://c.example/d.png", thumbnail: "https://tse3.mm.bing.net/th/id/OIP.cc" },
    { url: "https://p6", imageUrl: "https://e.example/f.jpg", thumbnail: "https://www.startpage.com/av/proxy-image?piurl=th1" },
  ], "images");
  expect(got.map((r) => r.ctAR)).toEqual([0.75, undefined, 1.5, 0.8, undefined, 0.5, 1.25]);
  expect(S.mtStatus()["Bing Images"]).toBeTruthy(); // the share with a size is in the status feed, per engine
});
