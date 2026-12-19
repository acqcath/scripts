// ----- demo.js: Result-types gallery (task 147; Alex 2026-12-19: "show them to me and let's tinker") -----
// The real search page (degoog's own page, CSS and our page script) with made-up results, so every kind the Web tab
// can draw is seen at its true size and styling: /search?q=<sample>&ctdemo=<kind> (in a page), &ctalone=1 too (that
// kind alone on a blank page). The gallery page (server/22-demo.js, /gallery) frames both views of every kind.
// Loaded only when the address has ctdemo= (the early listener writes this tag first, inline.js), BEFORE the early
// listener, so the early listener's own fetch is this one: degoog's searches and every bridge call (/api/command) are
// answered here from the sample packs below; nothing reaches the engines or the plugin's server except the Settings
// read (bridge "sites", so your site choices still apply). Nothing a demo page stores lasts: localStorage and
// sessionStorage writes go to an in-memory copy (learned layouts, news/visual memory, outbox), and the plugin's
// write routes (rec, seen, spd, learn...) are answered here, never sent.
(() => {
  let L;
  try { L = new URL(location.href); } catch { return; }
  const kind = L.searchParams.get("ctdemo");
  if (globalThis.__ctDemo) return;
  const NOW = Date.now(), DAY = 864e5;
  const iso = (msAgo) => new Date(NOW - msAgo).toISOString().slice(0, 10); // degoog's publishedAt: the day
  // Pictures: drawn here (no picture host to reach): a soft gradient with a few shapes, one hue per picture
  const pic = (hue, w = 320, h = 180) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},55%,62%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},50%,38%)"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${w * 0.72}" cy="${h * 0.34}" r="${h * 0.16}" fill="hsla(${(hue + 180) % 360},70%,85%,.75)"/><path d="M0 ${h} L${w * 0.35} ${h * 0.5} L${w * 0.6} ${h * 0.78} L${w * 0.8} ${h * 0.6} L${w} ${h} Z" fill="hsla(${hue},40%,22%,.55)"/></svg>`);
  // One result as degoog's search answer has it; p = the answer AI's fit (ctRel), best = its best sentence
  const R = (title, url, snippet, o = {}) => ({ title, url, snippet, source: "Google", sources: o.sources || ["google", "bing"], score: 1, ctRel: o.p == null ? 0.8 : o.p, ...(o.best ? { ctBest: o.best } : {}), ...(o.thumb ? { thumbnail: o.thumb } : {}), ...(o.dur ? { duration: o.dur } : {}), ...(o.at ? { publishedAt: o.at } : {}) });
  // The needs call's answer (server/10-needs): f = formats, n = what the search asks, b = blocks, cut = first-screen line
  const needs = (b, f = { video: 0, image: 0, text: 1 }, n = {}, s) => ({ n: { f, n, b: { web: 0.5, ...b }, ...(s ? { s } : {}), ms: 5, cut: 0.2 } });
  const filler = (topic, from = 0, n = 4, p = 0.6) => Array.from({ length: n }, (_, i) => R(`${topic}: ${["a complete guide", "everything you need to know", "tips from experts", "common questions answered", "what to know before you start", "a beginner's overview"][(from + i) % 6]}`,
    `https://www.${["guidebook", "learnhub", "howtozone", "dailyexplainer", "thereference", "factfile"][(from + i) % 6]}.com/${topic.toLowerCase().replace(/\W+/g, "-")}`, `${topic} explained in plain words, with examples, pictures and answers to the questions people ask most.`, { p }));
  // ---- the sample packs: q = the search, web = its results, bridge = the plugin's answers, typed = other tabs' ----
  const PACKS = {
    fold: { ai: "The Brookvale ferry runs every 30 minutes from 6 AM to midnight, and the crossing takes about 25 minutes.", q: "brookvale ferry", alone: ".ct-fold",
      web: () => [R("Brookvale ferry overview", "https://lead.example/brookvale-ferry", "Brookvale ferry times, routes and tickets in one place.", { p: 0.3 }),
        ...["Brookvale ferry timetable", "Brookvale ferry fares and passes", "Brookvale ferry parking", "Brookvale ferry accessibility", "Brookvale ferry lost property"].map((t) => R(t, `https://docs.zedferry.example/${t.toLowerCase().replace(/\W+/g, "-")}`, `${t}: everything about it on the Zed Ferry site.`, { p: 0.1 })),
        ...Array.from({ length: 5 }, (_, i) => R(`Brookvale ferry guide ${i + 1}`, `https://other${i}.example/brookvale-ferry`, "Brookvale ferry routes, crossing times and what to bring.", { p: 0.3 }))],
      bridge: { needs: needs({}) } },
    sitelinks: { ai: "The Rust book, The Rust Programming Language, is the official free guide to Rust, from installing it to ownership, vectors and more.", q: "rust book", alone: ".result-item:has(.ct-sl)",
      web: () => [R("Getting Started - The Rust Programming Language", "https://doc.rust-lang.org/book/ch01-00-getting-started.html", "Getting Started for the rust programming language, with examples."),
        R("What is Ownership? - The Rust Programming Language", "https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html", "Ownership is a set of rules that govern how a Rust program manages memory."),
        R("Storing Lists of Values with Vectors - The Rust Programming Language", "https://doc.rust-lang.org/book/ch08-01-vectors.html", "Vectors allow you to store more than one value in a single data structure."),
        R("Learning the rust book in 2026 : r/rust", "https://www.reddit.com/r/rust/comments/abc/learning_rust_book/", "I'm halfway through the book, here's what helped me."),
        R("Rust book chapter question - Stack Overflow", "https://stackoverflow.com/questions/123/rust-book-chapter", "A question about a chapter of the rust book and its examples."),
        ...filler("The Rust book", 0, 3)],
      bridge: { needs: needs({}) } },
    site: { ai: "The Brookvale ferry runs every 30 minutes from 6 AM to midnight, and the crossing takes about 25 minutes.", q: "brookvale ferry", alone: ".ct-site",
      web: () => [R("Brookvale ferry overview", "https://lead.example/brookvale-ferry", "Brookvale ferry times, routes and tickets in one place.", { p: 0.3 }),
        ...["Brookvale ferry timetable", "Brookvale ferry fares and passes", "Brookvale ferry parking", "Brookvale ferry accessibility", "Brookvale ferry lost property"].map((t) => R(t, `https://docs.zedferry.example/${t.toLowerCase().replace(/\W+/g, "-")}`, `${t}: everything about it on the Zed Ferry site.`, { p: 0.9 })),
        ...Array.from({ length: 5 }, (_, i) => R(`Brookvale ferry guide ${i + 1}`, `https://other${i}.example/brookvale-ferry`, "Brookvale ferry routes, crossing times and what to bring.", { p: 0.3 }))],
      bridge: { needs: needs({}) } },
    forum: { ai: "People who ordered from Brindle Supply mostly praise the tools' quality, while several mention shipping that took two to three weeks.", q: "brindle supply reviews", alone: ".ct-forum",
      web: () => [R("Brindle Supply Co - Official Store", "https://brindlesupply.example/", "Shop Brindle Supply Co tools and gear.", { p: 0.6 }),
        R("Is Brindle Supply legit? : r/tools", "https://www.reddit.com/r/tools/comments/aaa111/is_brindle_supply_legit/", "Ordered from Brindle Supply last week, anyone else used them before?", { p: 0.95 }),
        R("Brindle Supply review thread", "https://forum.example/threads/brindle-supply-review.9/", "My experience with Brindle Supply orders and shipping times.", { p: 0.95 }),
        R("Brindle Supply - worth it? : r/BuyItForLife", "https://www.reddit.com/r/BuyItForLife/comments/ccc333/brindle_supply_worth_it/", "Three years with their hand planes, here's how they held up.", { p: 0.9 }),
        R("Brindle Supply reviews | Read customer service reviews", "https://reviews.example/brindlesupply.example", "Customers rate Brindle Supply 4.4 out of 5 from 1,200 reviews.", { p: 0.5 }),
        R("Brindle Supply Co on Instagram", "https://instagram.example/brindlesupply", "Brindle Supply Co photos.", { p: 0.3 }),
        ...filler("Brindle Supply", 2, 3, 0.4)],
      typed: { forums: () => [R("Brindle Supply shipping took 3 weeks : r/woodworking", "https://www.reddit.com/r/woodworking/comments/ddd444/brindle_supply_shipping/", "Finally got my order from Brindle Supply, here's the full story.", { p: 0.9 }),
        R("Brindle Supply chisels vs the big brands", "https://forum.example/threads/brindle-chisels.31/", "Side by side after six months of daily use.", { p: 0.85 })] },
      bridge: { needs: needs({ forums: 0.6, web: 0.4 }, undefined, { people: 0.9, knowing: 0.4 }) } },
    video: { ai: "Put your AirPods in their case, close the lid for 30 seconds, then open it and hold the setup button until the light flashes amber, then white.", q: "how to reset airpods", alone: ".ct-video",
      web: () => [R("Reset your AirPods and AirPods Pro - Apple Support", "https://support.apple.com/en-us/118531", "Put your AirPods in their charging case, close the lid, wait 30 seconds, then press and hold the setup button."),
        R("How to Reset AirPods (Every Model) - YouTube", "https://www.youtube.com/watch?v=AAAAAAAAAA1", "A quick walkthrough for every AirPods model.", { thumb: pic(210), dur: "3:12" }),
        R("AirPods Pro factory reset in 60 seconds", "https://www.youtube.com/watch?v=AAAAAAAAAA2", "Factory reset and pair again.", { thumb: pic(20), dur: "1:04" }),
        R("Fix AirPods not connecting: reset and re-pair", "https://www.youtube.com/watch?v=AAAAAAAAAA3", "When one AirPod won't connect, reset both.", { thumb: pic(140), dur: "6:48" }),
        R("How to reset AirPods | Tom's Gadget Guide", "https://gadgetguide.example/how-to/reset-airpods", "Resetting your AirPods fixes most connection problems. Here's how for each model."),
        ...filler("Resetting AirPods", 1, 4)],
      bridge: { needs: needs({}, { video: 0.5, image: 0, text: 0.5 }, { doing: 0.9 }) } },
    images: { ai: "The Golden Gate Bridge is a suspension bridge in San Francisco, painted International Orange, that opened in 1937.", q: "golden gate bridge", alone: ".ct-imgs",
      web: () => [R("Golden Gate Bridge - Wikipedia", "https://en.wikipedia.org/wiki/Golden_Gate_Bridge", "The Golden Gate Bridge is a suspension bridge spanning the Golden Gate, the one-mile-wide strait connecting San Francisco Bay and the Pacific Ocean."),
        R("Golden Gate Bridge | Official Site", "https://www.goldengate.org/bridge/", "Plan your visit to the Golden Gate Bridge: parking, walking and biking across."),
        ...filler("Golden Gate Bridge", 0, 6)],
      typed: { images: () => Array.from({ length: 16 }, (_, i) => ({ ...R(`Golden Gate Bridge ${["at sunset", "in fog", "from Baker Beach", "at night", "from Battery Spencer", "aerial view", "south tower", "from the Marin Headlands"][i % 8]}`, `https://photos${i % 5}.example.com/golden-gate-${i}`, "", { p: 0.9 }), thumbnail: pic((i * 37) % 360, i % 3 ? 300 : 200, 200) })) },
      bridge: { needs: needs({}, { video: 0, image: 0.7, text: 0.3 }) } },
    news: { ai: "The city council approved the transit plan 7 to 2 after a five-hour meeting; the first routes open next spring.", q: "city council vote", alone: ".ct-news",
      web: () => [R("City council vote: what was decided last night", "https://www.citynews.example/council-vote", "The council voted 7-2 to approve the new transit plan after a five-hour meeting.", { at: iso(5 * 36e5) }),
        R("Council approves transit plan in late-night vote", "https://www.dailytimes.example/2026/12/council-transit", "Members approved the plan; the first routes open next spring.", { at: iso(9 * 36e5) }),
        ...filler("City council votes", 0, 6)],
      typed: { news: () => [["Council approves $40M transit plan after five-hour debate", "www.citynews.example", 3], ["What the council vote means for your commute", "www.dailytimes.example", 6], ["Two members explain why they voted no", "www.metroherald.example", 10], ["Transit plan: the routes that open first", "www.localwire.example", 20]].map(([t, h, hrs], i) => R(t, `https://${h}/news/${i}`, "The city council voted on the transit plan; here is what changes and when.", { at: iso(hrs * 36e5), thumb: pic(200 + i * 30), p: 0.9 })) },
      bridge: { needs: needs({ news: 0.9, web: 0.3 }) } },
    paper: { ai: "Studies measure CRISPR off-target effects genome wide, and high-fidelity Cas9 variants reduce them.", q: "crispr off target effects study", alone: ".ct-paper",
      web: () => Array.from({ length: 8 }, (_, i) => R(`Crispr off target effects explained part ${i + 1}`, `https://site${i}.example.com/crispr-${i}`, "Crispr off target effects and how they are measured in cells.", { p: 0.5 })),
      typed: { science: () => [["Genome-wide detection of CRISPR-Cas9 off-target effects", "https://journal0.example.org/crispr-off-target-0"], ["High-fidelity Cas9 variants reduce off-target editing", "https://journal1.example.org/crispr-off-target-1"], ["Off-target effects of base editors in human cells", "https://journal2.example.org/crispr-off-target-2"]].map(([t, u]) => R(t, u, "We measure crispr off target effects genome wide.", { p: 0.95, at: iso(400 * DAY) })) },
      bridge: { needs: needs({ forums: 0.1, news: 0.1, papers: 0.9, info: 0.1, answer: 0.1, web: 0.3 }) } },
    ai: { q: "what is the golden gate bridge", alone: "#at-a-glance > .ct-ans, #at-a-glance > .ct-ai",
      web: () => Array.from({ length: 6 }, (_, i) => R(`Golden Gate Bridge facts and history ${i + 1}`, `https://gg${i}.example.com/golden-gate-${i}`, "The Golden Gate Bridge is a suspension bridge spanning the Golden Gate strait in San Francisco. It opened in 1937.", { p: 0.9 })),
      bridge: { needs: needs({ answer: 0.9 }), aiw: { t: "The Golden Gate Bridge is a suspension bridge in San Francisco that spans the Golden Gate strait. It opened in 1937 and was the longest suspension bridge in the world until 1964.", d: 1, x: 0, s: "medium" } } },
    shape: { q: "how to tie a tie", alone: "#at-a-glance > .ct-ai",
      web: () => Array.from({ length: 6 }, (_, i) => R(`How to tie a tie step by step guide ${i + 1}`, `https://tie${i}.example.com/how-to-tie-${i}`, "Drape the tie, cross the wide end over, loop it up and through, pull tight.", { p: 0.9 })),
      bridge: { needs: needs({}, { video: 0.5, image: 0.1, text: 0.4 }, { question: 0.1, doing: 0.9, knowing: 0.2 }, { steps: 0.6, compare: 0.1, timeline: 0.1, chart: 0.1, plain: 0.1 }),
        shape: { a: { k: "steps", steps: ["Drape the tie around your neck, wide end on the right, hanging lower", "Cross the wide end over the narrow end", "Bring it up through the neck loop", "Pass it down through the knot in front", "Hold the knot and pull the narrow end to tighten"], src: [0, 1] } } } },
    glance: { ai: "A zorbel is a small round counter used in old board games.", q: "zorbel", alone: "#at-a-glance > .ct-ans",
      web: () => [R("Zorbel - Wikipedia", "https://en.wikipedia.org/wiki/Zorbel", "A zorbel is a small round counter used in old board games."),
        R("Zorbel rules", "https://games.example.com/zorbel", "The zorbel is a small round counter used in old board games. Players move it clockwise."),
        R("Buy zorbel sets", "https://shop.example.com/zorbel", "Zorbel sets in stock."), ...filler("Zorbel", 3, 4)],
      bridge: { kp: { kp: { qid: "Q999001", title: "Zorbel", name: "Zorbel", type: "game", desc: "small round counter used in board games", extract: "A zorbel is a small round counter. It was used in old board games across the Example Isles, where players moved it clockwise around a ring of 24 holes.", facts: [{ k: "Made by", v: "Example Isles" }, { k: "Players", v: "2 to 4" }] } } } },
    product: { ai: "The Acme ZX40 is a 700 W powered speaker with a 10-inch woofer, rated 4.7 out of 5.", q: "acme zx40", alone: "#at-a-glance > .ct-ans",
      web: () => [R("Acme ZX40 or ZX50?", "https://forum.example.org/t/zx40-or-zx50", "Thinking about the Acme ZX40 for small gigs."),
        R("Acme ZX40 700W 10-inch Powered Speaker", "https://shop.example.com/acme-zx40", "Delivering an accurate, controlled performance, the Acme ZX40 is a great speaker for every stage.", { p: 0.9, best: { s: "Delivering an accurate, controlled performance, the Acme ZX40 is a great speaker for every stage.", p: 0.92 } }),
        R("ZX40 Overview", "https://acme.example.com/zx40", "The ZX40 is the most compact model in its series."), ...filler("Acme ZX40", 0, 4)],
      prod: { name: "ZX40 Powered Speaker", brand: "Acme", img: "", url: "https://acme.example.com/zx40", price: null, rating: { v: 4.7, n: 312 }, specs: [["Power", "700 W"], ["Woofer", "10 in"], ["Weight", "14.5 kg"]], rel: "2016-01-21", from: ["acme.example.com", "shop.example.com"] } },
    weather: { ai: "Pittsburgh is cloudy at 5 °C, with rain likely this evening.", q: "weather pittsburgh", alone: "#at-a-glance > .ct-ans",
      web: () => Array.from({ length: 8 }, (_, i) => R(`Pittsburgh, PA Weather Forecast ${["Today", "Hourly", "10-Day", "Radar", "Monthly", "Alerts", "Tomorrow", "Weekend"][i]}`, `https://wxsite${i}.example.com/pittsburgh`, "Today's and tonight's Pittsburgh, PA weather forecast, weather conditions and Doppler radar.")),
      bridge: { wx: () => {
        const h0 = new Date(NOW); h0.setMinutes(0, 0, 0);
        const loc = (t) => { const d = new Date(t); const p = (x) => String(x).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:00`; };
        return { w: { place: "Pittsburgh, PA", at: NOW, now: { t: loc(+h0), c: 5, feels: 2, code: 3, day: 1 },
          hours: Array.from({ length: 24 }, (_, i) => ({ t: loc(+h0 + (i + 1) * 36e5), c: 5 - Math.round(i / 6), code: i >= 5 && i < 9 ? 63 : 3, p: i >= 5 && i < 9 ? 80 : 0, day: 1 })),
          days: Array.from({ length: 7 }, (_, i) => ({ d: loc(+h0 + i * DAY).slice(0, 10), hi: 6 + (i % 3), lo: -2 + (i % 2), code: [3, 63, 2, 0, 71, 3, 1][i], p: [0, 80, 10, 0, 60, 20, 0][i] })) } };
      } } },
    stock: { ai: "Apple (AAPL) closed at $232.15, up 1% on the day.", q: "apple stock", alone: "#at-a-glance > .ct-ans",
      web: () => Array.from({ length: 8 }, (_, i) => R(`Apple Inc. (AAPL) Stock Price ${["& News", "Quote", "History", "Chart", "Forecast", "Earnings", "Dividends", "Analysis"][i]}`, `https://fin${i}.example.com/aapl`, "Find the latest Apple Inc. (AAPL) stock quote, history, news and other vital information.")),
      bridge: { stk: () => {
        const t0 = NOW - 7 * 36e5;
        return { s: { sym: "AAPL", tick: "AAPL", exch: "NASDAQ", kind: "stock", name: "Apple Inc.", cur: "USD", type: "stock", r: "1d", price: 232.15, prev: 229.84, base: 229.84, t: t0 + 23400000, tz: "America/New_York", delay: 0, open: false, at: NOW, w52: [164.08, 260.1], openPx: 231.02, hi: 232.6, lo: 229.7, vol: 39000000, sess: [t0, t0 + 23400000], pts: Array.from({ length: 78 }, (_, i) => [t0 + i * 300000, 230 + (2.15 * i) / 77 + Math.sin(i / 4) * 0.6]) } };
      } } },
    dict: { ai: "Ephemeral means lasting for a very short time.", q: "ephemeral meaning", alone: "#at-a-glance > .ct-ans",
      web: () => Array.from({ length: 6 }, (_, i) => R(`Ephemeral: meaning and usage ${i + 1}`, `https://words${i}.example.com/ephemeral`, "Ephemeral means lasting for a very short time.")),
      bridge: { dict: { d: { w: "ephemeral", ipa: "/ɪˈfɛm(ə)ɹəl/", au: "", syn: ["transient", "fleeting", "short-lived"], pos: [{ p: "Adjective", d: [{ t: "Lasting a short time.", ex: "Fame is ephemeral." }, { t: "Existing one day only.", ex: "" }, { t: "(botany) Short-lived.", ex: "" }] }, { p: "Noun", d: [{ t: "A short-lived thing.", ex: "" }] }] } } } },
    convert: { ai: "5 miles is about 8.05 kilometers.", q: "5 miles in km", alone: "#at-a-glance > .ct-ans",
      web: () => filler("Miles to kilometers", 0, 7), bridge: {} },
  };
  globalThis.__ctDemoPacks = PACKS; // test/gallery.test.js keeps server/22-demo.js GALLERY the same list
  const P = kind && PACKS[kind];
  if (!P) return;
  globalThis.__ctDemo = kind;
  // The gallery frames /search?ctdemo=<kind>: the pack's search goes into the address before degoog reads it
  if (L.searchParams.get("q") !== P.q) { L.searchParams.set("q", P.q); try { history.replaceState(history.state, "", L.pathname + L.search + L.hash); } catch {} }
  // ---- storage: reads see what you have, writes stay in this page ----
  try {
    const S = Storage.prototype, g = S.getItem, M = new Map();
    const k = (st, x) => (st === window.sessionStorage ? "s:" : "l:") + x;
    S.getItem = function (x) { const kk = k(this, x); return M.has(kk) ? M.get(kk) : g.call(this, x); };
    S.setItem = function (x, v) { M.set(k(this, x), String(v)); };
    S.removeItem = function (x) { M.set(k(this, x), null); };
    // every kind shows, whatever your Settings switches (page/08 SHOW), and the AI spot's model counts as set
    const rd = (x) => { try { return JSON.parse(g.call(localStorage, x) || "null") || {}; } catch { return {}; } };
    const sh = rd("ct-show");
    M.set("l:ct-show", JSON.stringify({ ...sh, sl: true, forum: true, video: true, news: true, papers: true, ans: true, kp: true, img: true, mean: true, plain: true }));
    const sa = rd("ct-sites-auto");
    M.set("l:ct-sites-auto", JSON.stringify({ auto: [], ...sa, ai: { ...(sa.ai || {}), on: true, model: true } }));
  } catch {}
  // ---- the alone view: only the kind, where the page drew it, on a blank page ----
  if (L.searchParams.get("ctalone") === "1") {
    document.documentElement.classList.add("ct-alone");
    const st = document.createElement("style");
    st.textContent = "html.ct-alone #results-header,html.ct-alone #results-tabs,html.ct-alone #results-meta,html.ct-alone #pagination,html.ct-alone .degoog-infinite,html.ct-alone [id^=slot-],html.ct-alone #ct-flag{display:none!important}"
      + "html.ct-alone #sidebar-col{visibility:hidden}"
      + "html.ct-alone #results-main>*:not(:has(.ct-alone-on)):not(.ct-alone-on){display:none!important}"
      + "html.ct-alone #results-list>*:not(.ct-alone-on):not(:has(.ct-alone-on)),html.ct-alone #at-a-glance>*:not(.ct-alone-on):not(:has(.ct-alone-on)){display:none!important}"
      + "html.ct-alone #results-page{padding-top:24px}";
    document.head.append(st);
    const mark = () => {
      try {
        for (const el of document.querySelectorAll(P.alone)) if (!el.classList.contains("ct-alone-on")) {
          el.classList.add("ct-alone-on");
          // the fold line belongs to the results above it
          if (kind === "fold") { const pr = el.previousElementSibling; if (pr && pr.classList.contains("result-item")) pr.classList.add("ct-alone-on"); }
        }
      } catch {}
    };
    new MutationObserver(mark).observe(document.documentElement, { childList: true, subtree: true });
    // the gallery sizes its frame to what is shown
    globalThis.__ctDemoH = () => { let b = 0; for (const el of document.querySelectorAll(".ct-alone-on")) b = Math.max(b, el.getBoundingClientRect().bottom + scrollY); return Math.ceil(b + 24); };
  }
  // ---- answers ----
  const f0 = window.fetch.bind(window);
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const val = (v) => (typeof v === "function" ? v() : v);
  const answer = (q, type, page) => {
    const t = type || "web", n = Number(page) || 1, same = String(q || "").trim().toLowerCase() === P.q;
    let results = [];
    if (n <= 1 && same) results = t === "web" ? val(P.web) : P.typed && P.typed[t] ? val(P.typed[t]) : [];
    const j = { results, totalTime: 420, engineTimings: [{ name: "Google", id: "google", time: 420, resultCount: results.length }], relatedSearches: [], totalPages: 1, ctAi: 1 };
    if (t === "web" && same && P.prod) j.ctProd = { n: P.q, v: P.prod, src: null };
    return j;
  };
  const ev = (n, d) => `event: ${n}\ndata: ${JSON.stringify(d)}\n\n`;
  const sse = (j) => new Response(j.engineTimings.map((x) => ev("engine-result", { engine: x.name, timing: x, results: j.results, retry: false, attempt: 0 })).join("") + ev("results-settled", {})
    + ev("done", { totalTime: j.totalTime, engineTimings: j.engineTimings, relatedSearches: [], totalPages: 1 }), { status: 200, headers: { "Content-Type": "text/event-stream" } });
  // bridge routes: the pack's answer, else no answer (null); "sites" is read from your server, with the AI on
  const bridgeAns = async (route, input, init) => {
    if (route === "sites") {
      let j = null;
      try { const r = await f0(input, init); j = r.ok ? JSON.parse(new DOMParser().parseFromString((await r.json()).html, "text/html").documentElement.textContent) : null; } catch {}
      j = j && typeof j === "object" ? j : { sites: {}, auto: [] };
      j.ai = { ...(j.ai || {}), on: true, model: true };
      return j;
    }
    if (route === "prefs") return null;
    if (route === "aiw" && P.ai && !(P.bridge && P.bridge.aiw)) return { t: P.ai, d: 1, x: 0, s: "short" };
    if (route === "needs") return P.bridge && P.bridge.needs ? val(P.bridge.needs) : needs({});
    return P.bridge && route in P.bridge ? val(P.bridge[route]) : null;
  };
  window.fetch = async (input, init) => {
    let u;
    try { u = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href); } catch { return f0(input, init); }
    if (u.origin !== location.origin) return f0(input, init);
    let bd = null;
    try { if (init && typeof init.body === "string") bd = JSON.parse(init.body); } catch {}
    const p = u.pathname;
    if (p === "/api/search" || p === "/api/search/stream" || p === "/api/search/retry") {
      const q = bd && bd.query != null ? bd.query : u.searchParams.get("q");
      const j = answer(q, (bd && bd.type) || u.searchParams.get("type"), (bd && bd.page) || u.searchParams.get("page"));
      // the engines' time: the page's own early asks (needs, then the other tabs' searches it starts) are answered
      // first, as on a real search; boxes drawn from an answer that came after the results are left out by design
      const ty = (bd && bd.type) || u.searchParams.get("type") || "web";
      await wait(ty === "web" ? 450 : 60);
      return p === "/api/search/stream" ? sse(j) : json(j);
    }
    if (p === "/api/slots" || p === "/api/slots/glance") return new Response(ev("done", {}), { status: 200, headers: { "Content-Type": "text/event-stream" } });
    if (p === "/api/command") {
      const m = /^!cleantitles bridge (\w+)/.exec((bd && bd.query) || u.searchParams.get("q") || "");
      if (!m) return json({ html: "" }, 404);
      await wait(30);
      const a = await bridgeAns(m[1], input, init);
      return json({ html: JSON.stringify(a).replace(/&/g, "&amp;").replace(/</g, "&lt;") });
    }
    if (p.startsWith("/api/plugin/")) return json({}, 404);
    return f0(input, init);
  };
})();
