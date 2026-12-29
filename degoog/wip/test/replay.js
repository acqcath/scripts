// Task 88 (Alex 2026-12-11, ranking rework): the fixed replay set every release is checked on (test/replay.test.js).
// Public, unlike searches shaped from each past ranking complaint (never Alex's recorded searches): each row is the
// merge as degoog hands it to the server (array order = degoog's merge order, `score` after site rules, `ctBase`
// before them, `ctPos` = each engine's own 0-based position) and the result that should lead. Baseline = Google's
// (Startpage's) own order; a push in the server's order stays only if it makes more of these pass (see CODE.md
// "Ranking rework"). Add a row for every new ranking complaint; never remove one.
const R = (url, pos = {}, extra = {}) => ({ url, title: extra.title || url.replace(/^https?:\/\//, ""), snippet: extra.snippet || "", score: 10, ctBase: 10, ctPos: pos, ...extra });
const sp = (n) => ({ startpage: n });
export const REPLAY = [
  { id: "quill & fern: a typed & names the site that spells it and", q: "quill & fern", want: "quillandfern.com", top: 1,
    rs: [R("https://www.reddit.com/r/crafts/comments/q1/quill/", sp(0)), R("https://www.etsy.example/quill-fern", sp(1)), R("https://blog.example/quill", sp(2)), R("https://quillandfern.com/", { startpage: 3, bing: 0, duckduckgo: 0 })] },
  { id: "v153 explainer: pages other engines agree on stay under Google's first", q: "how does a heat pump work", want: "energy.gov", top: 1,
    rs: [R("https://en.wikipedia.org/wiki/Heat_pump", { startpage: 2, bing: 0, duckduckgo: 0 }), R("https://hvacblog.example/heat-pumps", { startpage: 1, bing: 1, duckduckgo: 1 }), R("https://www.energy.gov/heat-pump-systems", sp(0)), R("https://www.carrier.com/heat-pumps", { startpage: 3, bing: 2 })] },
  { id: "something borrowed blooms: the brand's own site above two reddit threads", q: "something borrowed blooms", want: "somethingborrowedblooms.com", top: 1,
    rs: [R("https://www.reddit.com/r/weddingplanning/comments/a1/sbb/", sp(0)), R("https://www.reddit.com/r/wedding/comments/a2/sbb/", sp(1)), R("https://www.somethingborrowedblooms.com/", { startpage: 2, bing: 0, duckduckgo: 0 }), R("https://www.theknot.com/sbb-review", { startpage: 3, bing: 1 })] },
  { id: "desmos: the site searched for leads, a stored Prefer on reddit no longer lifts threads", q: "desmos", want: "desmos.com", top: 1,
    rs: [R("https://www.reddit.com/r/math/comments/b1/desmos/", sp(0), { score: 50 }), R("https://www.desmos.com/calculator", { startpage: 1, bing: 0, duckduckgo: 0 }), R("https://www.k20center.ou.edu/desmos", sp(2)), R("https://www.reddit.com/r/learnmath/comments/b2/desmos/", sp(3), { score: 50 })] },
  { id: "named site deep in every engine is not lifted (top-3 rule)", q: "zorbel tools", want: "toolguide.example", top: 1,
    rs: [R("https://toolguide.example/zorbel", { startpage: 0, bing: 0 }), R("https://shop.example/zorbel", sp(1)), R("https://news.example/z", sp(2)), R("https://a.example/1", sp(3)), R("https://b.example/2", sp(4)), R("https://www.zorbeltools.com/", { startpage: 8, bing: 9 })] },
  { id: "site name Bing has first and Google 5th leads (v211)", q: "asura scans", want: "asurascans.com", top: 1,
    rs: [R("https://www.reddit.com/r/manga/comments/c1/asura/", sp(0)), R("https://mangadex.example/asura", sp(1)), R("https://fandom.example/asura", sp(2)), R("https://x.com/asurascans", sp(3)), R("https://asurascans.com/", { startpage: 4, bing: 0 })] },
  { id: "how-to: Google's order holds, Q&A threads where Google put them", q: "python list comprehension", want: "realpython.com", top: 1,
    rs: [R("https://stackoverflow.com/questions/1/list-comprehension", { startpage: 1, bing: 0, duckduckgo: 0 }), R("https://realpython.com/list-comprehension-python/", sp(0)), R("https://www.w3schools.com/python/python_lists_comprehension.asp", { startpage: 2, bing: 1 })] },
  { id: "opinion: Google's first review site leads", q: "best mechanical keyboard", want: "rtings.com", top: 1,
    rs: [R("https://www.reddit.com/r/MechanicalKeyboards/comments/d1/best/", { startpage: 1, bing: 0, duckduckgo: 0 }), R("https://www.rtings.com/keyboard/reviews/best/mechanical", sp(0)), R("https://www.pcmag.com/picks/best-mechanical-keyboards", { startpage: 2, bing: 1 })] },
  { id: "fact: Google's answer page leads", q: "capital of peru", want: "wikipedia.org", top: 1,
    rs: [R("https://www.britannica.com/place/Lima", { startpage: 1, bing: 0, duckduckgo: 0 }), R("https://en.wikipedia.org/wiki/Lima", sp(0)), R("https://www.facebook.com/lima.peru", sp(2))] },
  { id: "nav with social profiles: the site itself first", q: "tailscale", want: "tailscale.com", top: 1,
    rs: [R("https://www.linkedin.com/company/tailscale", sp(0)), R("https://tailscale.com/", { startpage: 1, bing: 0, duckduckgo: 0 }), R("https://github.com/tailscale/tailscale", sp(2))] },
  { id: "Google silent: a stored Lower no longer sinks the best of degoog's own order", q: "rust borrow checker", want: "doc.rust-lang.org", top: 1,
    rs: [R("https://blog.example/rust", { bing: 2 }, { score: 15, ctBase: 15 }), R("https://forum.example/rust", { bing: 1 }, { score: 12, ctBase: 12 }), R("https://doc.rust-lang.org/book/ch04-02-references-and-borrowing.html", { bing: 0, duckduckgo: 0 }, { score: -20, ctBase: 20 })] },
  { id: "Google silent: a stored Prefer no longer lifts a weak page", q: "sourdough starter", want: "kingarthurbaking.com", top: 1,
    rs: [R("https://spamrecipes.example/starter", { bing: 5 }, { score: 45, ctBase: 5 }), R("https://www.kingarthurbaking.com/recipes/sourdough-starter-recipe", { bing: 0, duckduckgo: 0 }, { score: 30, ctBase: 30 }), R("https://www.seriouseats.com/sourdough", { bing: 1 }, { score: 25, ctBase: 25 })] },
  { id: "stored Lower on Google's first: stays first", q: "iphone 16 price", want: "apple.com", top: 1,
    rs: [R("https://deals.example/iphone16", { startpage: 1, bing: 0, duckduckgo: 0 }), R("https://www.apple.com/shop/buy-iphone/iphone-16", sp(0), { score: -30 }), R("https://www.bestbuy.com/iphone-16", sp(2))] },
  { id: "pictures stay first", q: "golden retriever", want: "images.example", top: 1,
    rs: [R("https://akc.example/golden-retriever", sp(0)), R("https://images.example/golden", {}, { visual: true }), R("https://en.wikipedia.org/wiki/Golden_Retriever", sp(1))] },
  { id: "'no longer updated' text: Google's order holds (no text rule)", q: "command line video downloader", want: "github.com", top: 1,
    rs: [R("https://oldtool.example/", { startpage: 1, bing: 0 }, { snippet: "This page is no longer updated" }), R("https://github.com/yt-dlp/yt-dlp", sp(0)), R("https://pypi.org/project/yt-dlp/", sp(2))] },
  { id: "nav false positive: a 2-word dish is not the brand's name", q: "apple pie", want: "allrecipes.com", top: 1,
    rs: [R("https://www.allrecipes.com/recipe/12682/apple-pie/", sp(0)), R("https://www.apple.com/", { bing: 0 }), R("https://www.bbcgoodfood.com/recipes/apple-pie", sp(1))] },
  { id: "anti-SEO fires: a stale 'best 2021' list Google put first moves under the current review", q: "best air fryer", want: "rtings.com", top: 1,
    rs: [R("https://listicle.example/best-air-fryers", sp(0), { title: "The 10 Best Air Fryers of 2021 ranked" }), R("https://www.rtings.com/air-fryer/reviews/best", sp(1)), R("https://www.seriouseats.com/best-air-fryers", sp(2))] },
  { id: "anti-SEO fires: a copy of an earlier result from another site moves down", q: "sourdough hydration explained", want: "theperfectloaf.com", top: 2,
    rs: [R("https://www.theperfectloaf.com/hydration/", sp(1), { title: "Sourdough hydration explained for home bakers today", snippet: "Hydration is the ratio of water to flour in your dough and it changes how the crumb and crust turn out in the oven" }), R("https://copyfarm.example/hydration", sp(0), { title: "Sourdough hydration explained for home bakers today", snippet: "Hydration is the ratio of water to flour in your dough and it changes how the crumb and crust turn out in the oven" }), R("https://www.kingarthurbaking.com/hydration", sp(2))] },
  { id: "task 58: a 'why is it called' search keeps Google's order (task 169: moving the page that states the reason up lost probe m89)", q: "why is it called a zorblex lamp", want: "shop.example", top: 1,
    rs: [R("https://shop.example/zorblex", sp(0), { title: "Zorblex lamp - buy online", snippet: "The zorblex lamp in five colours, free delivery." }), R("https://reviews.example/zorblex", sp(1), { title: "Zorblex lamp review", snippet: "We tested the zorblex lamp for a month." }), R("https://lamphistory.example/zorblex", sp(2), { title: "The story of the zorblex lamp", snippet: "The zorblex lamp was named after the workshop's street in Lyon." })] },
  { id: "task 232: a word naming a school's site scopes the search: that site's own page on the topic leads (site scope)", q: "how to use zotero uvm", want: "uvm.edu", top: 1,
    rs: [R("https://www.reddit.com/r/uvm/comments/z1/zotero_help/", sp(0), { title: "Zotero help? : r/uvm" }), R("https://www.youtube.com/watch?v=zz1", sp(1), { title: "How to use Zotero in 10 minutes" }), R("https://www.zotero.org/support/quick_start_guide", sp(2), { title: "Quick start guide - Zotero" }),
      R("https://guides.otheruni.example/zotero", sp(3), { title: "Zotero - Other University Library" }), R("https://medium.example/uvm-cs-notes", sp(4), { title: "UVM CS 2240 notes" }), R("https://libguides.uvm.edu/zotero", { bing: 6 }, { title: "Zotero - Research Guides at UVM Libraries" })] },
  { id: "task 232: a word naming a site whose page lacks the topic moves nothing (site scope)", q: "standing desk ikea", want: "rtings.com", top: 1,
    rs: [R("https://www.rtings.com/desk/reviews/best/standing", sp(0), { title: "The best standing desks" }), R("https://www.ikea.com/", { bing: 0 }, { title: "IKEA - affordable furniture" }), R("https://www.wirecutter.example/standing-desks", sp(1), { title: "Standing desks we like" })] },
  { id: "task 279: the shop the search names leads with its product page: 'SPF 50' is 'spf50', the snippet supplies a topic word the title lacks (site scope)", q: "supergoop spf50 mineral sunscreen", want: "supergoop.com", top: 1,
    rs: [R("https://www.reddit.com/r/SkincareAddiction/comments/e1/sunscreen/", sp(0)), R("https://supergoop.com/products/mineral-shield", { startpage: 1, bing: 0 }, { title: "Mineral Shield SPF 50 Sunscreen", snippet: "Mineral sunscreen with zinc." }), R("https://www.allure.com/best-sunscreens", sp(2))] },
  { id: "task 279: the snippet supplies a topic word when the title has half (site scope)", q: "supergoop spf50 mineral sunscreen", want: "supergoop.com", top: 1,
    rs: [R("https://www.reddit.com/r/SkincareAddiction/comments/e2/sunscreen/", sp(0)), R("https://supergoop.com/products/shield", { startpage: 1, bing: 0 }, { title: "Mineral Shield Sunscreen", snippet: "Broad spectrum SPF 50 every day." }), R("https://www.allure.com/best-sunscreens", sp(2))] },
  { id: "task 328: a comparison whose top 8 is one product's pages gets the page about both products in (two products)", q: "macbook air m3 vs dell xps 13 price and weight", want: "notebookcheck.net", top: 8,
    rs: [...["apple.com/macbook-air", "apple.com/macbook-air/specs", "bestbuy.com/macbook-air-m3", "amazon.com/macbook-air-m3", "theverge.com/macbook-air-m3-review", "backmarket.com/macbook-air", "walmart.com/macbook-air-m3", "en.wikipedia.org/wiki/MacBook_Air"].map((u, k) => R(`https://www.${u}`, sp(k), { title: `MacBook Air M3 ${k}` })),
      R("https://www.dell.com/xps-13-laptop", sp(9), { title: "XPS 13 Laptop | Dell" }), R("https://www.notebookcheck.net/MacBook-Air-M3-vs-Dell-XPS-13.html", { bing: 2 }, { title: "MacBook Air M3 vs Dell XPS 13 comparison" })] },
];
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };
export const hits = (row, ordered) => ordered.slice(0, row.top).some((r) => { const h = hostOf(r.url); return h === row.want || h.endsWith(`.${row.want}`); });
export const fresh = (row) => ({ results: row.rs.map((r) => ({ ...r, ctPos: { ...r.ctPos } })) });
