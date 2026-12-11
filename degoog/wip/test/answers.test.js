// Local answer card (files/answers.js): every kind, plus things that must NOT get a card
import { test, expect } from "bun:test";
import { existsSync as __ex } from "node:fs";
const HAS_RECS = __ex(new URL("../rec/ct-recordings.json.gz", import.meta.url)); // recordings are private: kept with the user, not in the repo
import * as A from "../files/answers.js";
const now = Date.parse("2026-11-23T10:00:00"); // a Monday
const v = (q) => { const r = A.answer(q, now); return r && (r.value || r.title); };

test("answers: math (safe parser, radians, implicit multiply, factorial)", () => {
  expect(v("12 x 350")).toBe("4,200");
  expect(v("2^10")).toBe("1,024");
  expect(v("sqrt(16)+3!")).toBe("10");
  expect(v("(1+2)*3/4")).toBe("2.25");
  expect(v("what is 7 * 6")).toBe("42");
  expect(v("-3 - -2")).toBe("−1");
  expect(A.answer("12 x 350", now).detail).toBe("12 × 350 = 4,200");
  expect(v("1/0")).toBe(null);
  expect(v("2x+3")).toBe(null);
  for (const q of ["15-213", "412-268-3000", "15213-3890", "2026-11-23", "11/23/2026", "1.2.3", "10-3", "python", "e", "2024"]) expect([q, v(q)]).toEqual([q, null]);
});
test("answers: units, temperature and cooking (US cups)", () => {
  expect(v("5 mi in km")).toBe("8.04672 km");
  expect(v("100 f to c")).toBe("37.78°C");
  expect(v("100 degrees f to c")).toBe("37.78°C");
  expect(v("1 c to ml")).toBe("236.588 ml");
  expect(v("how many ml in 1 cup")).toBe("236.588 ml");
  expect(v("2 cups flour in grams")).toBe("240 g");
  expect(v("200 g sugar to cups")).toBe("1.01 cups");
  expect(v("1 gb in mib")).toBe("953.674 MiB");
  expect(v("5 km")).toBe(null);
  expect(v("100 usd to eur")).toBe(null); // currency is a network answer (M4)
});
test("answers: tip and percent", () => {
  expect(A.answer("20% tip on 85", now)).toMatchObject({ value: "$17.00", detail: "20% of $85.00 · total $102.00", copy: "17.00" });
  expect(v("15% of 200")).toBe("30");
  expect(v("30 is what percent of 120")).toBe("25%");
  expect(v("percent change from 80 to 100")).toBe("+25%");
});
test("answers: date math (local days, next year when this year's date passed)", () => {
  expect(A.answer("days until christmas", now)).toMatchObject({ label: "Until Christmas", value: "32 days", detail: "Friday, December 25, 2026 · 4 weeks 4 days" });
  expect(v("days until thanksgiving")).toBe("3 days");
  expect(A.answer("days until halloween", now).detail).toContain("2027");
  expect(v("days until easter")).toBe(`${Math.round((new Date(2027, 2, 28) - new Date(2026, 10, 23)) / 864e5)} days`);
  expect(v("days since jan 1")).toBe("326 days");
  expect(v("30 days from today")).toBe("Wed, Dec 23, 2026");
  expect(v("2 weeks ago")).toBe("Mon, Nov 9, 2026");
});
test("answers: patterns with checksums; look-alikes get nothing", () => {
  expect(A.answer("1Z999AA10123456784", now)).toMatchObject({ label: "UPS tracking number", href: "https://www.ups.com/track?tracknum=1Z999AA10123456784" });
  expect(v("1Z999AA10123456785")).toBe(null); // wrong check digit
  expect(A.answer("9780140328721", now).href).toBe("https://openlibrary.org/isbn/9780140328721");
  expect(v("9780140328722")).toBe(null);
  expect(v("0306406152")).toBe(null); // 10 digits only after "isbn"
  expect(v("isbn 0306406152")).toBe("Open Library: ISBN 0306406152");
  expect(A.answer("CVE-2021-44228", now).href).toBe("https://nvd.nist.gov/vuln/detail/CVE-2021-44228");
  expect(A.answer("10.1038/nature14539", now).href).toBe("https://doi.org/10.1038/nature14539");
  expect(A.answer("arxiv 1706.03762", now).href).toBe("https://arxiv.org/abs/1706.03762");
  expect(A.answer("0x80070005", now).label).toBe("Windows error code");
  expect(A.answer("8.8.8.8", now).detail).toBe("Public address");
  expect(A.answer("192.168.1.1", now).detail).toBe("Private network address");
  expect(v("256.1.1.1")).toBe(null);
  expect(A.answer("#ff8800", now)).toMatchObject({ value: "#FF8800", swatch: "#FF8800", detail: "rgb(255, 136, 0) · hsl(32, 100%, 50%)" });
  expect(v("c0ffee")).toBe(null);
  expect(A.answer("pip requests", now).href).toBe("https://pypi.org/project/requests/");
  expect(A.answer("npm lodash", now).href).toBe("https://www.npmjs.com/package/lodash");
  expect(A.answer("facebook/react", now).href).toBe("https://github.com/facebook/react");
  for (const q of ["km/h", "and/or", "24/7", "rx 7800", "gt 710", "ps 5", "fedex", "123456789012"]) expect([q, v(q)]).toEqual([q, null]);
  expect(A.answer("UA 123", now).href).toBe("https://www.flightaware.com/live/flight/UAL123");
  expect(A.answer("fedex 123456789012", now).label).toBe("FedEx tracking number");
  expect(A.answer("TBA123456789012", now).label).toBe("Amazon tracking number");
  expect(A.answer("9400111899223197428490", now).label).toBe("USPS tracking number");
});

test("answers: currency from the ECB copy (none without it)", () => {
  const fx = { date: "2026-11-20", rates: { USD: 1.05, GBP: 0.83, JPY: 160.5, CAD: 1.47 } };
  expect(A.answer("100 usd to eur", now, { fx })).toMatchObject({ label: "Currency · ECB rate of Nov 20", value: "€95.24", detail: "$100.00 · 1 USD = 0.95238 EUR", copy: "95.24" });
  expect(A.answer("€50 in dollars", now, { fx }).value).toBe("$52.50");
  expect(A.answer("50 euros to yen", now, { fx }).value).toBe("¥8,025");
  expect(A.answer("100 usd to eur", now)).toBe(null);
  expect(A.answer("100 to eur", now, { fx })).toBe(null);
});

test("answers: versions and support from endoflife.date cycles", () => {
  const win = [{ cycle: "11-25h2-e", eol: "2028-10-10", latest: "10.0.26200" }, { cycle: "11-25h2-w", eol: "2027-10-12", latest: "10.0.26200" }, { cycle: "10-22h2-e", eol: "2025-10-14", latest: "10.0.19045" }, { cycle: "10-22h2-w", eol: "2025-10-14", latest: "10.0.19045" }, { cycle: "10-21h2-iot-lts", eol: "2032-01-13" }];
  expect(A.eolAnswer(A.eolQuery("is windows 10 supported"), win, now)).toMatchObject({ label: "Windows 10 support", value: "No", detail: "Ended Oct 14, 2025 · 22H2 · latest 10.0.19045" });
  expect(A.eolAnswer(A.eolQuery("is windows 11 supported"), win, now)).toMatchObject({ value: "Yes", detail: "Supported until Oct 12, 2027 · 25H2 · latest 10.0.26200" });
  const py = [{ cycle: "3.14", releaseDate: "2025-10-07", eol: "2030-10-31", latest: "3.14.1", latestReleaseDate: "2026-11-18" }, { cycle: "3.8", eol: "2024-10-07", latest: "3.8.20" }];
  expect(A.eolAnswer(A.eolQuery("latest python"), py, now)).toMatchObject({ value: "Python 3.14.1", detail: "Released 5 days ago · supported until Oct 31, 2030", copy: "3.14.1" });
  expect(A.eolAnswer(A.eolQuery("python 3.8 end of life"), py, now).value).toBe("No");
  expect(A.eolAnswer(A.eolQuery("is python 2.7 supported"), py, now)).toBe(null); // unknown cycle: nothing
  expect(A.eolQuery("node latest version").slug).toBe("nodejs");
  for (const q of ["latest news", "is it supported", "python tutorial", "latest"]) expect([q, A.eolQuery(q)]).toEqual([q, null]);
});

test("answers: Wikidata facts (query shapes, metric + imperial, as-of, age, distance)", () => {
  expect(A.wdQuery("how tall is the eiffel tower")).toEqual({ fact: "height", s: "eiffel tower" });
  expect(A.wdQuery("pittsburgh population")).toEqual({ fact: "population", s: "pittsburgh" });
  expect(A.wdQuery("distance between pittsburgh and new york")).toEqual({ fact: "distance", s: "pittsburgh", s2: "new york" });
  expect(A.wdQuery("nvidia ceo")).toEqual({ fact: "ceo", s: "nvidia" });
  for (const q of ["jaguar", "python", "taylor swift", "react useEffect cleanup"]) expect([q, A.wdQuery(q)]).toEqual([q, null]);
  expect(A.wdAnswer(A.wdQuery("eiffel tower height"), { label: "Eiffel Tower", desc: "tower in Paris, France", v: [{ amount: "+330", unit: "Q11573" }] }, now)).toMatchObject({ value: "330 m", detail: "1,083 ft · tower in Paris, France", src: "Wikidata" });
  expect(A.wdAnswer(A.wdQuery("pittsburgh population"), { label: "Pittsburgh", desc: "city in Pennsylvania", v: [{ amount: "+302971", asOf: "+2020-04-01T00:00:00Z" }] }, now)).toMatchObject({ value: "302,971", detail: "as of 2020 · city in Pennsylvania" });
  expect(A.wdAnswer(A.wdQuery("how old is taylor swift"), { label: "Taylor Swift", desc: "American singer-songwriter", v: [{ time: "+1989-12-13T00:00:00Z", prec: 11 }] }, now)).toMatchObject({ value: "36 years", detail: "born December 13, 1989 · American singer-songwriter" });
  expect(A.wdAnswer(A.wdQuery("distance between pittsburgh and new york"), { label: "Pittsburgh", v: [{ lat: 40.4397, lon: -79.9764 }], b: { label: "New York City", v: [{ lat: 40.7127, lon: -74.0059 }] } }, now)).toMatchObject({ value: "505 km", detail: "314 mi as the crow flies" });
  expect(A.wdAnswer(A.wdQuery("eiffel tower height"), { label: "Eiffel Tower", v: [{ amount: "+330", unit: "Q99999" }] }, now)).toBe(null); // unknown unit: nothing
});

test("answers: CMU course numbers by CMU Courses' method (2 recent fall/spring semesters, weighted, Pittsburgh, no 0% rows)", () => {
  const r = (year, semester, instructor, n, hrs, t, c, extra = {}) => ({ year, semester, instructor, numRespondents: n, responseRate: "50%", hrsPerWeek: hrs, rating: [0, 0, 0, 0, 0, 0, 0, t, c], location: "Pittsburgh, Pennsylvania", ...extra });
  const rows = [r(2026, "spring", "RAILING, BRIAN", 100, 14, 4.4, 4.1), r(2026, "spring", "GIBBONS, PHILLIP", 80, 15, 4.2, 3.9), r(2026, "spring", "GIBBONS, PHILLIP", 80, 15, 4.2, 3.9), r(2025, "fall", "RAILING, BRIAN", 120, 13, 4.2, 4.0), r(2025, "summer", "X, Y", 10, 30, 1, 1), r(2025, "spring", "OLD, PROF", 100, 20, 2, 2), r(2025, "fall", "QATAR, PROF", 20, 10, 5, 5, { location: "Doha, Qatar" }), r(2025, "fall", "ZERO, RESP", 50, 10, 1, 1, { responseRate: "0%" })];
  const g = A.cmuAgg(rows);
  expect(g.n).toBe(300); // duplicate merged; summer, older semester, Qatar and 0% rows left out
  expect(g.hrs).toBeCloseTo((14 * 100 + 15 * 80 + 13 * 120) / 300, 6);
  expect(g.sem).toBe("Spring 2026");
  expect(g.profs.map((p) => [p.full, p.last])).toEqual([["Brian Railing", "Railing"], ["Phillip Gibbons", "Gibbons"]]);
  const a = A.cmuAnswer({ id: "15-213", level: true, prof: false }, { name: "Introduction to Computer Systems", units: "12", prereqs: "15-122 and (21-127 or 15-151)" }, rows);
  expect(a).toMatchObject({ title: "15-213 Introduction to Computer Systems", href: "https://cmucourses.com/course/15-213", parts: ["12 units", "13.9 hrs/wk", { stars: 4 }, "prereq 15-122 +2"], sem: "Spring 2026" });
  expect(a.profs[0]).toEqual({ full: "Brian Railing", last: "Railing", r: "4.3" });
  expect(A.cmuAnswer({ id: "15-213", level: false }, { name: "x" }, rows)).toBe(null); // "15-213 malloc lab": no card
  expect(A.cmuAnswer({ id: "15-213", level: true }, { name: "Intro" }, []).parts).toEqual([]); // no evaluations: just the course
});

test("answers: sports card data (Round 5: game view with line score, live, today; team view with last/next)", () => {
  const t0 = Date.parse("2026-11-22T18:00Z");
  const g = { state: "post", detail: "Final", date: "2026-11-22T18:00Z", league: "NFL", week: "Week 12", team: "PIT", teamName: "Steelers", away: { abbr: "CLE", name: "Browns", score: "17", record: "3-7", lines: ["0", "7", "3", "7"] }, home: { abbr: "PIT", name: "Steelers", score: "24", winner: true, record: "7-3", lines: ["7", "10", "0", "7"] } };
  const a = A.sportsAnswer(g, t0 + 6 * 3600000);
  expect(a).toMatchObject({ mode: "game", label: "NFL · Week 12", status: "Final", live: false, showScore: true, copy: "CLE 17 – 24 PIT" });
  expect(a.teams.map((x) => x.record)).toEqual(["3–7", "7–3"]);
  expect(a.lines).toEqual({ heads: ["1", "2", "3", "4", "T"], rows: [["CLE", "0", "7", "3", "7", "17"], ["PIT", "7", "10", "0", "7", "24"]] });
  expect(A.sportsAnswer({ ...g, home: { ...g.home, lines: ["7"] } }, t0).lines).toBe(null);
  expect(A.sportsAnswer({ ...g, state: "in", detail: "Q3 4:12", play: "Pickens 12 yd pass", poss: "home" }, t0)).toMatchObject({ live: true, status: "Q3 4:12", play: "Pickens 12 yd pass", poss: "home" });
  const pre = A.sportsAnswer({ ...g, state: "pre", tv: "CBS" }, t0 - 3 * 3600000);
  expect(pre).toMatchObject({ mode: "game", showScore: false, copy: "", lines: null });
  expect(pre.status.endsWith(" · CBS")).toBe(true);
  // No game today: Last and Next rows from the team's side, the standing line
  const last = { ...g }, next = { state: "pre", date: "2026-11-30T18:00Z", tv: "FOX", away: { abbr: "PIT", name: "Steelers" }, home: { abbr: "BAL", name: "Ravens" } };
  const tv = A.sportsAnswer({ ...g, last, next, rec: "7-3", stand: "1st in AFC North" }, t0 + 3 * 86400000);
  expect(tv).toMatchObject({ mode: "team", label: "NFL · Steelers", stand: "7–3 · 1st in AFC North", last: { res: "W", score: "24–17", at: "vs", opp: { abbr: "CLE" } }, next: { at: "at", opp: { abbr: "BAL" }, res: "" } });
  expect(tv.next.when.endsWith(" · FOX")).toBe(true);
  expect(A.sportsAnswer({ ...g, state: "postponed" }, t0)).toBe(null);
});

test("knowledge panel: which searches ask, and the same-article check", () => {
  for (const q of ["taylor swift", "golden gate bridge", "jaguar", "mercury", "Pittsburgh", "AC/DC".replace("/", "")]) expect([q, !!A.kpQuery(q)]).toEqual([q, true]);
  for (const q of ["how to reset airpods", "best laptop 2026", "react useEffect cleanup", "iphone 16 vs iphone 17", "nvidia stock", "1Z999AA10123456784", "15-213", "chocolate chip cookie recipe", "time in tokyo", "weather pittsburgh", "apple support", "a", "one two three four five six"]) expect([q, A.kpQuery(q)]).toEqual([q, null]);
  const urls = ["https://www.taylorswift.com", "https://en.wikipedia.org/wiki/Taylor_Swift", "https://www.britannica.com/biography/Taylor-Swift"];
  expect(A.kpMatch("Taylor Swift", urls)).toEqual({ ok: true, wiki: [1] });
  expect(A.kpMatch("Taylor Swift", [urls[0], urls[2]])).toEqual({ ok: true, wiki: [] });
  expect(A.kpMatch("Golden Gate Bridge", ["https://www.wikiwand.com/en/Golden_Gate_Bridge"]).ok).toBe(true);
  // v134: title + words of the thing's own description count; another meaning of the name doesn't
  const el = "chemical element with symbol Li and atomic number 3";
  expect(A.kpMatch("Lithium", ["https://www.britannica.com/science/lithium-chemical-element"], [], el).ok).toBe(true);
  expect(A.kpMatch("Lithium", ["https://en.wikipedia.org/wiki/Lithium_(medication)"], [], el).ok).toBe(false);
  expect(A.kpMatch("Lithium", ["https://www.britannica.com/science/lithium-chemical-element"]).ok).toBe(false);
  expect(A.kpMatch("Mercury (planet)", ["https://en.wikipedia.org/wiki/Mercury_(planet)"]).wiki).toEqual([0]);
  expect(A.kpMatch("Jaguar", ["https://www.britannica.com/animal/jaguar-mammal", "https://en.wikipedia.org/wiki/Jaguar_Cars"]).ok).toBe(false);
  expect(A.kpMatch("Spider-Man", ["https://en.wikipedia.org/wiki/Spider-Man%3A_Homecoming", "not a url"]).ok).toBe(false);
  expect(A.kpMatch("", urls).ok).toBe(false);
  expect(A.kpLine([{ k: "Born", v: "Dec 13, 1989" }, { k: "Occupation", v: "singer, songwriter" }])).toEqual(["Born Dec 13, 1989", "Occupation singer, songwriter"]);
});

test("!deepl: DeepL translator link, optional target language", () => {
  expect(A.deeplUrl("!deepl guten Morgen")).toBe("https://www.deepl.com/translator#auto/en/guten%20Morgen");
  expect(A.deeplUrl("!deepl de good morning")).toBe("https://www.deepl.com/translator#auto/de/good%20morning");
  expect(A.deeplUrl("!DeepL so am I")).toBe("https://www.deepl.com/translator#auto/en/so%20am%20I"); // "so" isn't a code
  expect(A.deeplUrl("!deepl a/b")).toBe("https://www.deepl.com/translator#auto/en/a%5C%2Fb");
  expect(A.deeplUrl("!deepl")).toBe("https://www.deepl.com/translator");
  expect(A.deeplUrl("deepl hello")).toBe("");
  expect(A.deeplUrl("!deeplx hello")).toBe("");
});

test("images row: clearly visual searches from their words", () => {
  for (const q of ["golden gate bridge photos", "eiffel tower pictures", "nike logo", "short hairstyles", "what does a capybara look like", "minimalist wallpaper"]) expect([q, A.visualQ(q)]).toEqual([q, true]);
  for (const q of ["golden gate bridge", "how to reset airpods", "image processing python", "resize photo", "logo generator", "!images cats", ""]) expect([q, A.visualQ(q)]).toEqual([q, false]);
});

test("meaning switcher: every meaning named, the one the results cover marked, none marked when mixed", () => {
  // Descriptions written the way Wikidata writes them (not fetched here)
  const py = [{ label: "Python", desc: "general-purpose programming language" }, { label: "Python", desc: "genus of reptiles" }, { label: "Pythonidae", desc: "family of snakes" }];
  const lang = Array.from({ length: 6 }, (_, i) => `Python ${i}: a tutorial for the programming language`);
  expect(A.meaningSwitch("python", py, lang)).toMatchObject([
    { text: "general-purpose programming language", q: "python", cur: true, title: "Python: general-purpose programming language" },
    { text: "genus of reptiles", q: "python genus of reptiles", cur: false, title: "Python: genus of reptiles" },
    { text: "family of snakes", q: "python family of snakes", cur: false, title: "Pythonidae: family of snakes" }]);
  // one result about the snakes among them: mixed, nothing marked, every chip a search
  const mixed = A.meaningSwitch("python", py, [...lang, "Ball python care: the snake that curls into a ball"]);
  expect(mixed.map((c) => [c.q, c.cur])).toEqual([["python general-purpose programming language", false], ["python genus of reptiles", false], ["python family of snakes", false]]);
  expect(A.meaningSwitch("python", py.slice(0, 1), lang)).toBeNull(); // one meaning: nothing to switch
  // v135: the card's meaning = the one the results are about (cov), the user's pick first; row: shown one first
  const ch = [{ id: "Q1", cov: 0 }, { id: "Q2", cov: 3 }, { id: "Q3", cov: 3 }, { id: "Q4", cov: 9 }];
  expect(A.meaningPick(ch, (id) => id !== "Q4", "").id).toBe("Q2"); // Q4 has no card in hand; tie -> Wikidata order
  expect(A.meaningPick(ch, () => true, "Q1").id).toBe("Q1");
  expect(A.meaningPick([{ id: "Q1", cov: 0 }], () => true, "")).toBeNull();
  expect(A.meaningOrder(ch, "Q3").map((c) => c.id)).toEqual(["Q3", "Q4", "Q2", "Q1"]);
  expect(A.meaningSwitch("python", py, [])).toHaveLength(3); // no results read yet: the row, nothing marked
});

test("meaning switcher v193: Wikipedia's primary topic shown when results cover it; v194 chips: Wikidata's description, not one guessed word", () => {
  // made-up person who also names a song; every result about the person says "songs"
  const alts = [{ id: "Q1", label: "Ada Vell", desc: "American singer and actor (1900–1990)", wiki: "Ada Vell" }, { id: "Q2", label: "Ada Vell", desc: "song by Kip Lorn", wiki: "Ada Vell (Kip Lorn song)" }];
  const texts = ["Ada Vell | Biography, Songs, Death", "Ada Vell - Songs & Life", "Ada Vell was an American singer", "Ada Vell greatest songs"];
  const ch = A.meaningSwitch("ada vell", alts, texts);
  expect(ch.map((c) => [c.text, c.prim])).toEqual([["American singer and actor", true], ["Kip Lorn song", false]]);
  expect(A.meaningPick(ch, () => true, "").id).toBe("Q1");
  expect(A.meaningPick(ch, () => true, "Q2").id).toBe("Q2"); // your own pick still wins
  expect(A.meaningOrder(ch, "").map((c) => c.id)).toEqual(["Q1", "Q2"]);
});

(HAS_RECS ? test : test.skip)("featured snippet: per-model how-tos get none (airpods), sentence cleanup", async () => {
  const zlib = await import("zlib");
  const fs = await import("fs");
  const rows = (s) => s.results.map((r) => { let h = ""; try { h = new URL(r.url).hostname.replace(/^www\./, ""); } catch {} return { title: r.title, href: r.url, h, snippet: r.snippet }; });
  const old = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL("../rec/ct-recordings.json.gz", import.meta.url))));
  expect(A.featuredSnippet("how to reset airpods", rows(old.searches.find((s) => s.q === "how to reset airpods")))).toBeNull();
  expect(A.snipSentences("Jun 29, 2011 ... So there are two ways to skin a cat : alive or dead. ... @x How many?")).toEqual(["So there are two ways to skin a cat: alive or dead."]);
});

test("knowledge panel: product searches (model numbers, specs/price/release date words) and official-site backing", () => {
  for (const [q, s] of [["iphone 15 pro specs", "iphone 15 pro"], ["ps5 price", "ps5"], ["galaxy s24 release date", "galaxy s24"], ["macbook pro m1", "macbook pro m1"], ["rtx 4090 discontinued", "rtx 4090"], ["sony a7iv", "sony a7iv"]]) expect([q, A.kpQuery(q)]).toEqual([q, s]);
  for (const q of ["nvidia stock price", "1Z999AA10123456784 price", "react useEffect specs"]) expect([q, A.kpQuery(q)]).toEqual([q, null]);
  expect(A.kpMatch("IPhone 15 Pro", ["https://www.apple.com/iphone-15-pro/", "https://example.com"], ["apple.com"])).toEqual({ ok: true, wiki: [] });
  expect(A.kpMatch("IPhone 15 Pro", ["https://support.apple.com/kb/x"], ["apple.com"]).ok).toBe(true);
  expect(A.kpMatch("IPhone 15 Pro", ["https://notapple.com/x"], ["apple.com"]).ok).toBe(false);
});

test("people also ask: an answer must be about the question's own words, not its question word", () => {
  const dict = "WHY - English meaning When we ask for reasons in speaking, we can use the phrase why is that? In informal conversations we often say why's that?";
  for (const q of ["Why is my nose dry and stuffy?", "Why is my nose so dry it hurts?", "Why do my nostrils feel dry?"]) expect([q, A.qaAbout(q, dict)]).toEqual([q, false]);
  expect(A.qaAbout("Why is my nose dry and stuffy?", "Dry, stuffy nose: causes include low humidity and allergies")).toBe(true);
  expect(A.qaAbout("Why do my nostrils feel dry?", "Dry nostrils are common in winter when indoor air is dry")).toBe(true);
  expect(A.QA_LEAD.test("why") && !A.QA_LEAD.test("nose")).toBe(true);
});

test("featured snippet: why-questions count as questions; a fact must cover everything asked", async () => {
  const A = await import("../files/answers.js");
  expect(A.snipQuery("why are they called jaguar cars").subj).toEqual(["called", "jaguar", "car"]);
  expect(A.snipQuery("how does a heat pump work")).not.toBe(null);
  const r = [{ title: "Where does the name jaguar come from?", h: "reddit.com", href: "https://reddit.com/x", snippet: "The jaguar is a large cat species and the only living member of the genus Panthera native to the Americas. It is…" }];
  expect(A.featuredSnippet("what are jaguar cars", r)).toBe(null);
  r.push({ title: "Jaguar cars", h: "example.com", href: "https://example.com/j", snippet: "Jaguar is a British luxury car brand that makes sports cars, saloons and electric SUVs." });
  expect(A.featuredSnippet("what are jaguar cars", r).h).toBe("example.com");
});

test("glance: facts in the source's/kind's order whatever the search adds (v220); kp action is the official site", () => {
  const facts = [{ k: "Founded", v: "2003" }, { k: "CEO", v: "Elon Musk" }, { k: "Headquarters", v: "Austin, Texas" }, { k: "Founders", v: "Martin Eberhard" }, { k: "Employees", v: "140,000" }];
  // v231 (task 41(c)): Founders is gone from the company kind (CEO + Founded cover it)
  expect(A.glanceFacts(A.kindFacts("company", facts), "tesla", "Tesla").map((f) => f.k)).toEqual(["Founded", "CEO", "Headquarters"]);
  expect(A.glanceFacts(A.kindFacts("company", facts), "tesla headquarters", "Tesla").map((f) => f.k)).toEqual(["Founded", "CEO", "Headquarters"]);
  expect(A.glanceFacts(facts, "tesla founders", "Tesla")[0].k).toBe("Founded");
  const g = A.kpGlance({ title: "Tesla, Inc.", name: "Tesla", desc: "american automaker", facts, site: "https://www.tesla.com" }, "tesla");
  expect(g.what).toBe("American automaker");
  expect(g.act).toEqual({ t: "Official site", u: "https://www.tesla.com" });
  expect(g.src.u).toBe("https://en.wikipedia.org/wiki/Tesla%2C_Inc.");
  const p = A.prodGlance({ name: "DBR10", brand: "Yamaha", url: "https://usa.yamaha.com/dbr10", price: { lo: 329, hi: 329, cur: "USD", list: true }, rating: null, specs: [["Power", "700 W"]], rel: "Jan 21, 2016" }, "yamaha dbr10 release");
  expect(p.facts.map((f) => f.k)).toEqual(["Price", "Released", "Made by", "Power"]); // v220: the product kind's order (v231 labels)
  expect(A.glanceClean(p).facts.map((f) => f.k)).toEqual(["Price", "Released", "Power"]); // v231: "Made by Yamaha" is already in the name line
  expect(p.src.t).toBe("usa.yamaha.com");
});

// v113: chips use Wikipedia's bracketed name when there is one (a readable name, not a lone word)
test("meaning chips: Wikipedia's bracketed names", () => {
  const alts = [
    { label: "Discord", desc: "instant messaging and VoIP social platform", wiki: "Discord (software)" },
    { label: "Discord", desc: "album by Edwards", wiki: "Discord (Edwards album)" },
    { label: "Discord", desc: "character in My Little Pony", wiki: "Discord (My Little Pony)" },
  ];
  const c = A.meaningSwitch("discord", alts, ["Discord is an instant messaging platform for voice and text chat"]);
  expect(c.map((x) => x.text)).toEqual(["software", "Edwards album", "My Little Pony"]);
  expect(c[0].cur).toBe(true);
  expect(c[1].q).toBe("discord Edwards album");
});

// v150 ⚑: a section heading pulled from a PDF is not a sentence; a short pick brings the next sentences of its page
import { wholeSentence, snipMore, featuredSnippetAI as fsAI } from "../files/answers.js";
test("snippet: whole sentences only, and the following sentences fill the spot", () => {
  expect(wholeSentence("3 Learning Monotone Rules .")).toBe(false);
  expect(wholeSentence("Chapter 2 Kernel Methods And Margins.")).toBe(false);
  expect(wholeSentence("Paris is the capital of France.")).toBe(true);
  const snippet = "This part is harder to compute. 3 Learning Monotone Rules . A monotone rule only uses positive literals. It can be learned online with few mistakes.";
  const rs = [{ title: "Lecture 3: Online Learning", href: "https://uni.example.edu/l3.pdf", h: "uni.example.edu", snippet, best: { s: "3 Learning Monotone Rules .", p: 0.95 } }];
  expect(fsAI("monotone rules learning", rs)).toBeNull(); // the heading never takes the spot: the AI summary does
  rs[0].best = { s: "A monotone rule only uses positive literals.", p: 0.95 };
  const f = fsAI("monotone rules learning", rs);
  expect(f.text).toBe("A monotone rule only uses positive literals.");
  expect(f.more).toEqual(["It can be learned online with few mistakes."]);
  expect(snipMore(snippet, "nothing like it")).toEqual([]);
});

test("M2b: sameMeaning = a re-search in other words (one's words inside the other's), not the same words again", () => {
  expect(A.sameMeaning("sort a list in python descending", "python sort list")).toBe(true);
  expect(A.sameMeaning("python sort lists", "python list sort")).toBe(false); // same words: a repeat keeps its snippet
  expect(A.sameMeaning("python snake", "python sort list")).toBe(false);
  expect(A.sameMeaning("the", "python")).toBe(false);
});

// v161 ⚑: a snippet for any wording
test("leadSnippet: any wording, skips I/you lines and store calls to action", () => {
  const rs = [
    { href: "https://f.example.org/1", h: "f.example.org", title: "Help with zorbel", snippet: "I think it's just a word for hello." },
    { href: "https://m.example.com/z", h: "m.example.com", title: "Zorbel", snippet: "Listen to Zorbel on Example Music." },
    { href: "https://d.example.com/z", h: "d.example.com", title: "ZORBEL meaning", snippet: "The meaning of ZORBEL is a small round counter from old games. More here." },
  ];
  expect(A.leadSnippet("zorbel", rs)?.href).toBe("https://d.example.com/z");
  expect(A.leadSnippet("zorbel", rs.slice(0, 2))).toBeNull();
  // the AI's pick at the lower bar wins when the AI scored these results
  const ai = rs.map((r, i) => (i === 2 ? { ...r, best: { s: "The meaning of ZORBEL is a small round counter from old games.", p: 0.4 } } : r));
  expect(A.leadSnippet("zorbel", ai)?.p).toBe(0.4);
});

// v182 ⚑: a store's listing page is sales copy, never the snippet's source (reviews, guides, forums still are)
test("storePage: store hosts, listing addresses and listing-count titles", () => {
  expect(A.storePage({ href: "https://www.amazon.com/widgets/s?k=widgets", h: "amazon.com", title: "Widgets" })).toBe(true);
  expect(A.storePage({ href: "https://www.homedepot.com/b/Widgets/N-5yc1v", title: "Widget Kits" })).toBe(true);
  expect(A.storePage({ href: "https://shop.example.com/collections/widgets", title: "Widgets" })).toBe(true);
  expect(A.storePage({ href: "https://www.example.com/widgets", title: "25+ Widgets for sale" })).toBe(true);
  expect(A.storePage({ href: "https://www.example-news.com/reviews/best-widgets", title: "Best widgets: tested and reviewed" })).toBe(false);
  expect(A.storePage({ href: "https://www.reddit.com/r/widgets/comments/abc/which_widget", title: "Which widget?" })).toBe(false);
});

test("snipMarks (v184): search words and the asked-for number/date/price in bold, nothing else", () => {
  const b = (q, t) => A.snipMarks(q, t).filter((x) => x[1]).map((x) => x[0]);
  expect(b("how tall is the eiffel tower", "The Eiffel Tower is 330 metres (1,083 ft) tall.")).toEqual(["Eiffel Tower", "330 metres"]);
  expect(b("when was the iphone released", "The first iPhone was released on June 29, 2007 by Apple.")).toEqual(["iPhone", "released", "June 29, 2007"]);
  expect(b("how much does a tesla cost", "The Model 3 starts at $38,990 in the US.")).toEqual(["$38,990"]);
  expect(b("python list comprehension", "A list comprehension builds a list.")).toEqual(["list comprehension", "list"]);
  expect(A.snipMarks("!g x", "text")).toEqual([["text", false]]);
  for (const [q, t] of [["how old is the earth", "Earth is about 4.54 billion years old."], ["x", "no match here"]]) expect(A.snipMarks(q, t).map((x) => x[0]).join("")).toBe(t);
});

// v232 (SNIPPETS Round 2 rule 1, Alex 2026-12-08: "it should always be pill at the top", "no All", "the disambiguation
// is for the whole search", "default to first meaning"): one row, no "All" pill, the first meaning = the plain search and
// marked, every other pill = the whole search with its qualifier, the same row marked on a switched search
test("meanings row v232: no All pill, first meaning on by default, pills switch the whole search", () => {
  const py = [{ id: "Q1", label: "Python", desc: "general-purpose programming language" }, { id: "Q2", label: "Python", desc: "genus of reptiles" }, { id: "Q3", label: "Pythonidae", desc: "family of snakes" }];
  const lang = Array.from({ length: 6 }, (_, i) => `Python ${i}: a tutorial for the programming language`);
  const ch = A.meaningSwitch("python", py, lang);
  const row = A.meaningRow(ch, "python", "python");
  expect(row.map((c) => [c.text, c.q, c.cur])).toEqual([["general-purpose programming language", "python", true], ["genus of reptiles", "python genus of reptiles", false], ["family of snakes", "python family of snakes", false]]);
  expect(row.some((c) => /all meanings/i.test(c.text))).toBe(false);
  // a pill tapped: its own search, the same row with it marked; the first pill leads back to the plain search
  expect(A.meaningRow(ch, "python", "Python family of snakes").map((c) => [c.q, c.cur])).toEqual([["python", false], ["python genus of reptiles", false], ["python family of snakes", true]]);
  expect(A.meaningRow(ch, "python", "anything else")).toBeNull();
  // mixed results, nothing covered: still a row, the first meaning (ties = Wikipedia's primary topic, then Wikidata order) on
  const tie = A.meaningSwitch("brelt", [{ id: "Q1", label: "Brelt", desc: "card game", wiki: "Brelt (game)" }, { id: "Q2", label: "Brelt", desc: "town in Zarnovia", wiki: "Brelt" }], []);
  expect(A.meaningRow(tie, "brelt", "brelt").map((c) => [c.id, c.cur])).toEqual([["Q2", true], ["Q1", false]]);
  // shares decide when every meaning has one
  const sc = A.meaningRow([{ id: "Q1", text: "a", sc: 0.2, prim: true }, { id: "Q2", text: "b", sc: 0.7 }], "x", "x");
  expect(sc.map((c) => [c.id, c.q])).toEqual([["Q2", "x"], ["Q1", "x a"]]);
  expect(A.meaningRow([{ id: "Q1", text: "a" }], "x", "x")).toBeNull(); // one meaning: no row
});
test("meanings row v232: the page has no All pill, no in-card swap; the server waits for the row's data on every tab", () => {
  const fs = require("fs"), page = fs.readFileSync(`${__dirname}/../files/page/10-panels.js`, "utf8"), srv = fs.readFileSync(`${__dirname}/../files/server/11-rank.js`, "utf8");
  expect(page.includes("All meanings")).toBe(false);
  expect(/glanceSwap|kpSel\(/.test(page)).toBe(false);
  expect(srv.includes("if (meanW) await meanW;")).toBe(true);
  expect(/kn = pg1 \? kpQuery\(q\)/.test(srv)).toBe(true);
  expect(fs.readFileSync(`${__dirname}/../../install.ps1`, "utf8").includes("__ctPre?.(query")).toBe(true);
});

// v234 (task 41(d), Alex 2026-12-08: a perfume search got a card about a plant): a Wikidata card only when the search
// names it and most of the top 5 results are about that thing and its kind; animal/"other" kinds have no card at all
test("v234 (d): a card shows only when the top results agree on the thing and its kind; animal and other kinds cut", () => {
  const plant = { name: "Vetiver", title: "Chrysopogon zizanioides", desc: "species of grass in the family Poaceae", type: "" };
  // recorded shape of the perfume search: shops and fragrance sites name "vetiver", none says what the plant card is
  const perfume = [
    ["https://www.fragrantica.com/perfume/Guerlain/Vetiver-1084.html", "Vetiver Guerlain cologne - a fragrance for men 1961. Top notes are bergamot, lemon and neroli"],
    ["https://www.sephora.com/product/vetiver-eau-de-toilette-P12345", "Vetiver Eau de Toilette - Guerlain | Sephora. A woody, aromatic scent for men"],
    ["https://www.basenotes.com/fragrances/vetiver-by-guerlain.2069", "Vetiver by Guerlain (1961) — Basenotes.com. Fragrance reviews and notes"],
    ["https://en.wikipedia.org/wiki/Chrysopogon_zizanioides", "Chrysopogon zizanioides - Wikipedia. Vetiver is a perennial bunchgrass of the family Poaceae"],
    ["https://www.guerlain.com/us/en-us/p/vetiver-eau-de-toilette-P013341.html", "Vetiver Eau de Toilette | GUERLAIN. The iconic men's fragrance"],
  ].map(([url, text]) => ({ url, text }));
  expect(A.kpAgree(plant, perfume, "guerlain vetiver")).toBe(false); // old rule: the Wikipedia article anywhere = card (it showed)
  expect(A.kpMatch(plant.title, perfume.map((r) => r.url)).ok).toBe(true);
  expect(A.cardKind("animal")).toBe(""); // and the plant's kind (taxon) is cut anyway
  expect(A.cardKind("")).toBe("");
  // the same plant searched as a plant: results agree
  const grass = [
    ["https://en.wikipedia.org/wiki/Chrysopogon_zizanioides", "Chrysopogon zizanioides - Wikipedia"],
    ["https://www.britannica.com/plant/vetiver", "Vetiver | Description, Grass, Uses | Britannica. Vetiver, a perennial grass of the family Poaceae"],
    ["https://plants.example.org/vetiver-grass", "Vetiver grass: growing erosion control hedges"],
    ["https://news.example.com/x", "Something else entirely"],
  ].map(([url, text]) => ({ url, text }));
  expect(A.kpAgree(plant, grass, "vetiver")).toBe(true);
  // a kept kind: Mercury the planet vs element results (name alone can't tell them apart; the kind word does)
  const planet = { name: "Mercury", title: "Mercury (planet)", desc: "first planet from the Sun", type: "place" };
  const elem = ["Mercury (element) - Wikipedia. Mercury is a chemical element with symbol Hg", "Mercury | Definition, Uses, Density | Britannica. chemical element, liquid metal", "Mercury poisoning: symptoms of the toxic metal", "Mercury facts: the liquid element", "Mercury thermometers and the element Hg"].map((text, i) => ({ url: `https://e${i}.example.com/mercury`, text }));
  expect(A.kpAgree(planet, elem, "mercury")).toBe(false);
  const sky = ["Mercury - NASA Science. The smallest planet in our solar system", "Mercury: facts about the planet closest to the Sun", "Mercury (planet) - Wikipedia", "Mercury transit 2032", "Mercury retrograde dates"].map((text, i) => ({ url: `https://p${i}.example.com/mercury`, text }));
  expect(A.kpAgree(planet, sky, "mercury")).toBe(true);
  // most of the top 5: an encyclopedia page at #5 and nothing else about it is not agreement
  const person = { name: "Taylor Swift", title: "Taylor Swift", desc: "American singer-songwriter (born 1989)", site: "https://www.taylorswift.com/" };
  const ts = [["https://en.wikipedia.org/wiki/Taylor_Swift", "Taylor Swift - Wikipedia"], ["https://www.taylorswift.com/", "Taylor Swift | Official Website"], ["https://www.instagram.com/taylorswift/", "Taylor Swift (@taylorswift) • Instagram"], ["https://news.example.com/a", "Taylor Swift, the singer, announces tour"], ["https://x.example.com/b", "Eras tour tickets"]].map(([url, text]) => ({ url, text }));
  expect(A.kpAgree(person, ts, "taylor swift")).toBe(true);
  expect(A.kpAgree(person, [ts[4], ts[4], ts[4], ts[4], ts[0]], "taylor swift")).toBe(false);
  // the page runs every Wikidata card through it, after the cut-kind check
  const page = require("fs").readFileSync(`${__dirname}/../files/page/10-panels.js`, "utf8");
  expect(page.includes("!CT.cardKind(kp.type)) return;")).toBe(true);
  expect(/CT\.kpAgree\(kp, top5, q\)/.test(page) && page.includes("!CT.namesIt(q, `${kp.name} ${kp.desc")).toBe(true);
  expect(page.includes("shared ? !!(best && kp === cards[best.id] && best.sc > 0.5)")).toBe(true); // 2+ meanings: vectors only
});

// v194: chips are Wikipedia's qualifier or Wikidata's description shortened to fit; meaning vectors (ms) decide and order
test("meaning switcher v194: description chips shortened to fit, /embed shares pick, mark and order the meanings", () => {
  expect(A.chipText({ desc: "fictional sea-going trading company founded by the brothers Quorn and Vell in 1790" })).toBe("fictional sea-going trading company…");
  expect(A.chipText({ desc: "fictional sea-going trading company founded by the brothers Quorn and Vell in 1790" }).length).toBeLessThanOrEqual(36);
  expect(A.chipText({ desc: "town in Zarnovia (1200–)", wiki: "Brelt" })).toBe("town in Zarnovia");
  expect(A.chipText({ desc: "anything", wiki: "Brelt (Ovro band)" })).toBe("Ovro band");
  const alts = [{ id: "Q1", label: "Brelt", desc: "town in Zarnovia", wiki: "Brelt" }, { id: "Q2", label: "Brelt", desc: "band from Ovro", wiki: "Brelt (band)" }, { id: "Q3", label: "Brelt", desc: "card game", wiki: "Brelt (game)" }];
  // word coverage would mark nothing here (no result uses an own word); the vectors say the band
  const texts = ["Brelt tour dates 2026", "Brelt new album review", "Brelt lyrics"];
  const ms = { Q1: 0.25, Q2: 0.625, Q3: 0.125 };
  const ch = A.meaningSwitch("brelt", alts, texts, ms);
  expect(ch.map((c) => [c.id, c.text, c.cur])).toEqual([["Q2", "band", true], ["Q1", "town in Zarnovia", false], ["Q3", "game", false]]);
  expect(A.meaningPick(ch, () => true, "").id).toBe("Q2"); // the primary topic is only a prior: the results decide
  expect(A.meaningPick(ch, () => true, "Q3").id).toBe("Q3"); // your own pick still wins
  expect(A.meaningOrder(ch, "Q3").map((c) => c.id)).toEqual(["Q3", "Q2", "Q1"]);
  // no majority: nothing marked
  expect(A.meaningSwitch("brelt", alts, texts, { Q1: 0.4, Q2: 0.4, Q3: 0.2 }).some((c) => c.cur)).toBe(false);
  // /embed down (no shares, or one missing): the old word rule
  const old = A.meaningSwitch("brelt", alts, texts, { Q1: 0.5 });
  expect(old.every((c) => c.sc === undefined)).toBe(true);
});

// v194: the card's thing from the results (an encyclopedia article most top titles name, else their shared name)
test("kpFromResults: the thing the top results are about, whatever the search's wording", () => {
  const r = (title, url) => ({ title, url });
  const ws = [r("How did Ada Quillborn die? - Answers", "https://a.example/q1"), r("Ada Quillborn - Wikipedia", "https://en.wikipedia.org/wiki/Ada_Quillborn"),
    r("Ada Quillborn's last years | Music Weekly", "https://b.example/x"), r("Remembering Ada Quillborn (1901-1977)", "https://c.example/y"), r("Cause of death: singers", "https://d.example/z"), r("Ada Quillborn obituary - Daily", "https://e.example/w")];
  expect(A.kpFromResults(ws)).toEqual({ wiki: "Ada Quillborn" });
  // no encyclopedia page: the longest name most top titles share
  expect(A.kpFromResults(ws.filter((x) => !/wikipedia/.test(x.url)))).toEqual({ name: "ada quillborn" });
  // a Wikipedia page the titles don't name is not the subject (a broad article among "best X" results)
  const best = [r("Best zorbel keyboards 2026", "https://a.example/1"), r("The 9 best zorbel keyboards", "https://b.example/2"), r("Keyboard technology - Wikipedia", "https://en.wikipedia.org/wiki/Keyboard_technology"), r("Zorbel keyboards tested | Lab", "https://c.example/3")];
  expect(A.kpFromResults(best)).toEqual({ name: "zorbel keyboards" });
  // nothing shared by most titles
  expect(A.kpFromResults([r("Alpha one", "https://a.example/1"), r("Beta two", "https://b.example/2"), r("Gamma three", "https://c.example/3")])).toBeNull();
});

test("kpGlance v194: same facts in the same order whatever the search adds", () => {
  const kp = { title: "Ada Quillborn", name: "Ada Quillborn", desc: "singer", facts: [{ k: "Born", v: "1901" }, { k: "Genre", v: "jazz" }, { k: "Died", v: "1977" }] };
  expect(A.kpGlance(kp, "ada quillborn died").facts).toEqual(A.kpGlance(kp, "ada quillborn").facts);
  expect(A.kpGlance(kp, "how did ada quillborn die").facts.map((f) => f.k)).toEqual(["Born", "Genre", "Died"]);
});

test("kpGlance task 86 (f): a lone mobile OS 'Runs on' row is dropped, a real list stays", () => {
  const kp = (v) => ({ title: "Desmos", name: "Desmos", type: "software", desc: "graphing calculator", facts: [{ k: "Runs on", v }] });
  expect(A.kpGlance(kp("Android"), "desmos").facts).toEqual([]);
  expect(A.kpGlance(kp("iOS"), "desmos").facts).toEqual([]);
  expect(A.kpGlance(kp("Android, iOS, web browser"), "desmos").facts.map((f) => f.v)).toEqual(["Android, iOS, web browser"]);
  expect(A.kpGlance(kp("cross-platform"), "python").facts.map((f) => f.k)).toEqual(["Runs on"]);
  expect(A.kpTrust([{ k: "Platforms", v: "Android" }, { k: "Made by", v: "Desmos Studio" }]).map((f) => f.k)).toEqual(["Made by"]);
});

test("shortWhat v210: Wikidata descriptions as a short plain what-it-is line", () => {
  expect(A.shortWhat("original song written and composed by George Harrison")).toBe("song by George Harrison");
  expect(A.shortWhat("2011 film directed by Christopher Nolan")).toBe("2011 film by Christopher Nolan");
  expect(A.shortWhat("American automaker")).toBe("American automaker");
  expect(A.shortWhat("capital and largest city of France, located on the Seine river in northern Europe")).toBe("capital and largest city of France");
  expect(A.kpGlance({ title: "Something (Beatles song)", name: "Something", desc: "original song written and composed by George Harrison", facts: [], extract: "Something is a song." }, "something").what).toBe("Song by George Harrison");
});

// v220 (NEXT task 21, Alex 2026-12-07: "i dont want random snippet info every time i want the same info for every
// search"): two things of one kind, from different sources and worded searches, give the same rows in the same order;
// keys outside the kind never show. Fails on v217 (glanceFacts moved a fact the search named to the top; no kinds).
test("v220: every card of a kind shows the same fields in the same order", () => {
  const a = A.prodGlance({ name: "Pixel 9", brand: "Google", url: "https://store.google.com/p9", price: { lo: 799, hi: 799, cur: "USD", list: true }, rating: { v: 4.5, n: 120 }, specs: [["Battery", "4700 mAh"], ["Color", "Obsidian"], ["Display", "6.3 in"]], rel: "Aug 22, 2024" }, "pixel 9 battery");
  const b = A.prodGlance({ name: "Galaxy S24", brand: "Samsung", url: "https://www.samsung.com/s24", price: { lo: 799, hi: 799, cur: "USD", list: true }, rating: { v: 4.4, n: 90 }, specs: [["Screen size", "6.2 in"], ["Battery life", "4000 mAh"], ["Weight", "167 g"]], rel: "Jan 31, 2024" }, "galaxy s24");
  expect(A.glanceClean(a).facts.map((f) => f.k)).toEqual(["Price", "Rating", "Released", "Display", "Battery"]);
  expect(A.glanceClean(b).facts.map((f) => f.k).slice(0, 5)).toEqual(A.glanceClean(a).facts.map((f) => f.k));
  expect(a.facts.some((f) => f.k === "Color")).toBe(false);
  // Wikidata cards: a TV show's fields, not a film's; any wording gives the same rows
  const kp = { title: "Severance (TV series)", name: "Severance", type: "show", desc: "American TV series", facts: [{ k: "First aired", v: "2022" }, { k: "Network", v: "Apple TV+" }, { k: "Seasons", v: "2" }] };
  expect(A.kpGlance(kp, "severance network").facts.map((f) => f.k)).toEqual(["First aired", "Network", "Seasons"]);
  // kind mapping: aliases land on the kind's label, in the kind's order
  expect(A.kindFacts("song", [{ k: "Year", v: "1969" }, { k: "Album", v: "Abbey Road" }, { k: "Singer", v: "The Beatles" }, { k: "Label", v: "Apple" }])).toEqual([{ k: "Artist", v: "The Beatles" }, { k: "Album", v: "Abbey Road" }, { k: "Released", v: "1969" }]);
  // a top page's JSON-LD recipe -> the recipe kind's rows
  const r = A.ldGlance({ kind: "recipe", title: "Chewy Chocolate Chip Cookies", facts: [["Rating", "4.8 ★ (2,000)"], ["Total time", "45 min"], ["Serves", "24"]], url: "https://www.example.com/cookies" }, "chocolate chip cookies");
  expect(r.facts.map((f) => f.k)).toEqual(["Total time", "Serves", "Rating"]);
  expect(A.ldGlance({ kind: "article", title: "x", facts: [["By", "a"], ["Published", "b"]], url: "https://x.com" }, "x")).toBe(null);
});

// v231 (NEXT task 41, SNIPPETS Round 2 rules 2, 3, 6, 10 + task 41(c); Alex 2026-12-08: "price? shouldnt that be
// included in product? can we get rid of redundancies"): one label per meaning, Price from the shops when no maker
// page (a range when they disagree), and no fact the name line already says. Fails on v230 (List price/Launch price,
// Running time, Developer, Founders, Built rows; store prices dropped; "Made by Yamaha" on a Yamaha card).
test("v231: one field list per kind, no redundant labels, Price from shops, name line not repeated", async () => {
  const labels = Object.values(A.CARD_KINDS).flat();
  for (const gone of ["List price", "Launch price", "Running time", "Developer", "Manufacturer", "Founders", "Built", "Discontinued", "Predecessor", "Successor", "Occupation", "Category", "License"]) expect(labels).not.toContain(gone);
  expect(A.CARD_KINDS.app).toBeUndefined(); expect(A.CARD_KINDS.language).toBeUndefined();
  expect(A.CARD_KINDS.software).toEqual(["Made by", "Latest version", "Runs on", "Price"]);
  // every duration is Length, every maker Made by, whatever the source calls it
  expect(A.kindFacts("film", [{ k: "Running time", v: "2h 49m" }]).map((f) => f.k)).toEqual(["Length"]);
  expect(A.kindFacts("app", [{ k: "Developer", v: "Duolingo" }, { k: "Platform", v: "iOS, Android" }]).map((f) => f.k)).toEqual(["Made by", "Runs on"]);
  expect(A.kindFacts("game", [{ k: "Developer", v: "Nintendo" }, { k: "Platforms", v: "Switch" }]).map((f) => f.k)).toEqual(["Made by", "Platforms"]);
  expect(A.kindFacts("structure", [{ k: "Built", v: "1937" }]).map((f) => f.k)).toEqual(["Opened"]);
  expect(A.kindFacts("product", [{ k: "Launch price", v: "$999" }, { k: "Manufacturer", v: "Apple" }]).map((f) => f.k)).toEqual(["Price", "Made by"]);
  // product: its 4 fields, then at most 4 specs
  const specs = ["Processor", "Display", "Memory", "Storage", "Battery", "Camera"].map((k) => ({ k, v: "x1" }));
  expect(A.kindFacts("product", [{ k: "Price", v: "$1" }, ...specs]).map((f) => f.k)).toEqual(["Price", "Processor", "Display", "Memory", "Storage"]);
  // dbr10 and dbr12: the same fields; shops' prices fill Price (no maker page), "Made by Yamaha" is not a row
  const dbr = (n, price) => A.glanceClean(A.prodGlance({ name: `DBR${n}`, brand: "Yamaha", url: `https://shop.example/dbr${n}`, price, rating: { v: 4.6, n: 50 }, specs: [["Power", "700 W"], ["Weight", "10.5 kg"]], rel: "" }, `yamaha dbr${n}`));
  const d10 = dbr(10, { lo: 329, hi: 329, cur: "USD" }), d12 = dbr(12, { lo: 399, hi: 449, cur: "USD" });
  expect(d10.facts.map((f) => f.k)).toEqual(["Price", "Rating", "Power", "Weight"]);
  expect(d12.facts.map((f) => f.k)).toEqual(d10.facts.map((f) => f.k));
  expect(d12.facts[0].v).toBe("$399–$449"); // shops disagree: the range
  expect(d10.facts.some((f) => f.v === "Yamaha")).toBe(false);
  expect(A.glanceClean({ name: "Shake It Off", what: "Song by Taylor Swift", facts: [{ k: "Artist", v: "Taylor Swift" }, { k: "Album", v: "1989" }] }).facts.map((f) => f.k)).toEqual(["Album"]);
  // server: one price per shop page; a clear majority wins, otherwise the range
  const srv = await import("../files/index.js");
  const pg = (...ps) => ({ offers: ps.map((p) => ({ p, cur: "USD" })) });
  expect(srv.shopPrice([pg(329), pg(329, 340), pg(349)])).toEqual({ lo: 329, hi: 329, cur: "USD", list: true, us: [] });
  expect(srv.shopPrice([pg(329), pg(349)])).toEqual({ lo: 329, hi: 349, cur: "USD", list: true, us: [] });
  expect(srv.shopPrice([{ offers: [] }])).toBe(null);
  expect(srv.shopPrice([pg(329), pg(349), pg(39)])).toEqual({ lo: 329, hi: 349, cur: "USD", list: true, us: [] }); // a $39 accessory listing is not the range
  // task 41 (Round 2 rule 13): each fact knows the result pages it came from: the price's shops (not the outlier's),
  // the rating's page, a spec's page; the card keeps them for the tap
  const at = (u, ru, ...ps) => ({ ...pg(...ps), url: u, ru });
  expect(srv.shopPrice([at("https://a.ex/x", "https://a.ex/x?r=1", 329), at("https://b.ex/x", "", 349), at("https://c.ex/x", "", 39)]).us).toEqual(["https://a.ex/x?r=1", "https://b.ex/x"]);
  expect(srv.shopPrice([at("https://a.ex/x", "", 329), at("https://b.ex/x", "", 329), at("https://c.ex/x", "", 349)]).us).toEqual(["https://a.ex/x", "https://b.ex/x"]);
  const it = (host, o) => ({ name: "Yamaha DBR10", brand: "Yamaha", host, url: `https://${host}/dbr10`, img: "", pic: "", specs: [], offers: [], rating: null, rel: "", id: "", ...o });
  const mv = srv.productMerge([it("shop.ex", { offers: [{ p: 329, cur: "USD" }], specs: [["Power", "700 W"]] }), it("rev.ex", { rating: { v: 4.6, n: 50 } })]);
  expect(mv.u).toEqual({ Price: ["https://shop.ex/dbr10"], Rating: ["https://rev.ex/dbr10"], "Made by": ["https://shop.ex/dbr10"], Power: ["https://shop.ex/dbr10"] });
  const gl = A.prodGlance(mv, "yamaha dbr10");
  expect(gl.facts.find((f) => f.k === "Rating").u).toEqual(["https://rev.ex/dbr10"]);
  expect(gl.facts.find((f) => f.k === "Power").u).toEqual(["https://shop.ex/dbr10"]);
  expect(A.ldGlance({ kind: "recipe", title: "Pancakes", url: "https://r.ex/p", ru: "https://r.ex/p?a", facts: [["Total time", "20 min"], ["Serves", "4"]] }, "pancakes").facts[0].u).toEqual(["https://r.ex/p?a"]);
  // Wikidata: a programming language is software; a film's duration is Length; a game's developer is Made by
  const snak = (value) => ({ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value } } }), item = (id) => snak({ "entity-type": "item", id });
  const lang = srv.kpPlan({ claims: { P31: [item("Q9143")], P287: [item("Q1")], P348: [snak("3.13")] } });
  expect(lang.type).toBe("software"); expect(lang.rows.map((r) => r.k)).toEqual(["Made by", "Latest version"]);
  expect(srv.kpPlan({ claims: { P31: [item("Q11424")], P2047: [snak({ amount: "+169", unit: "http://www.wikidata.org/entity/Q7727" })] } }).rows.map((r) => r.k)).toEqual(["Length"]);
  expect(srv.kpPlan({ claims: { P31: [item("Q7889")], P178: [item("Q8093")] } }).rows.map((r) => r.k)).toEqual(["Made by"]);
});

// v238 (task 41, Round 2 rule 4): product specs reach the PC card: up to 2 x GLANCE_ROWS rows kept, drawn in 2 columns
// when every value is short; one long value = 1 column of GLANCE_ROWS. Fails on v237 (glanceClean cut at GLANCE_ROWS).
test("v238: 2-column facts on PC hold twice the rows", () => {
  const g = A.glanceClean(A.prodGlance({ name: "Galaxy S24", brand: "Samsung", url: "https://www.samsung.com/s24", price: { lo: 799, hi: 799, cur: "USD" }, rating: { v: 4.4, n: 90 }, specs: [["Screen size", "6.2 in"], ["Battery life", "4000 mAh"], ["Weight", "167 g"]], rel: "Jan 31, 2024" }, "galaxy s24"));
  expect(g.facts.map((f) => f.k)).toEqual(["Price", "Rating", "Released", "Display", "Battery", "Weight"]);
  expect(A.glanceTwo(g.facts)).toBe(true);
  expect(A.glanceTwo(g.facts.slice(0, A.GLANCE_ROWS))).toBe(false); // 4 or fewer: one column, nothing to gain
  expect(A.glanceTwo([...g.facts, { k: "Known for", v: "a value far too long to sit in half the card" }])).toBe(false);
  expect(A.glanceClean({ name: "X", facts: Array.from({ length: 12 }, (_, i) => ({ k: `K${i}`, v: "v" })) }).facts.length).toBe(A.GLANCE_ROWS * 2);
});

// Round 2 rule 5 (task 41): X vs Y compare card from the two things' own cards
test("vsQuery: two card names, else null", () => {
  expect(A.vsQuery("iphone 15 vs iphone 16")).toEqual(["iphone 15", "iphone 16"]);
  expect(A.vsQuery("Inception versus Interstellar")).toEqual(["Inception", "Interstellar"]);
  expect(A.vsQuery("why is x vs y")).toBe(null);
  expect(A.vsQuery("dune vs dune")).toBe(null);
  expect(A.vsQuery("golden gate bridge")).toBe(null);
});
test("kpCompare: same kind only, shared fields, a mark only on fixed-direction fields", () => {
  const p = (name, facts, qid) => ({ qid, name, type: "product", facts: facts.map(([k, v]) => ({ k, v })) });
  const a = p("Phone A", [["Price", "$799"], ["Weight", "171 g"], ["Battery", "3,349 mAh"], ["Storage", "128 GB"]], "Q1");
  const b = p("Phone B", [["Price", "$899"], ["Weight", "170 g"], ["Battery", "3,561 mAh"], ["Storage", "1 TB"], ["Rating", "4.5 ★"]], "Q2");
  const c = A.kpCompare(a, b);
  expect(c.cols).toEqual(["Phone A", "Phone B"]);
  expect(c.rows.map((r) => r[0])).toEqual(["Price", "Storage", "Battery", "Weight"]);
  expect(c.rows.find((r) => r[0] === "Price")[3]).toBe(-1); // lower price: A
  expect(c.rows.find((r) => r[0] === "Battery")[3]).toBe(1);
  expect(c.rows.find((r) => r[0] === "Storage")[3]).toBe(1); // 1 TB > 128 GB
  expect(c.rows.find((r) => r[0] === "Weight")[3]).toBe(0); // no fixed direction
  expect(A.kpCompare(a, { ...b, type: "film" })).toBe(null); // different kinds: the AI answer
  expect(A.kpCompare(a, { ...b, qid: "Q1" })).toBe(null);
  expect(A.kpCompare(p("X", [["Price", "$1"]], "Q3"), p("Y", [["Price", "$2"]], "Q4"))).toBe(null); // < 2 rows
});

test("task 76: the skeleton's prediction is local, from the words only, and says a piece only when the finals agree", () => {
  expect(A.predClass("mercury")).toBe("name");
  expect(A.predClass("how tall is the eiffel tower")).toBe("ask");
  expect(A.predClass("is it raining?")).toBe("ask");
  expect(A.predClass("iphone 16 vs pixel 9")).toBe("vs");
  expect(A.predClass("iphone 16")).toBe("num");
  expect(A.predClass("best budget mechanical keyboards for typing")).toBe("long");
  expect(A.predClass("  ")).toBe("none");
  // same words = same class, whatever the spacing (deterministic)
  expect(A.predClass("Mercury   planet")).toBe(A.predClass("mercury planet"));
  // too few finals: no prediction (a neutral slot)
  expect(A.predPick([1, 1, 1])).toBe(null);
  // 9 of 10 agree: predicted; 8 of 10: not (never a wrong shape)
  expect(A.predPick([1, 1, 1, 1, 1, 1, 1, 1, 1, 0])).toBe(1);
  expect(A.predPick([1, 1, 1, 1, 1, 1, 1, 1, 0, 0])).toBe(null);
  // px offsets agree within the tolerance
  expect(A.predPick([52, 54, 52, 51, 53, 52, 52, 55, 52, 52], 4)).toBe(52);
  expect(A.predPick([0, 52, 0, 52, 0, 52, 0, 52, 0, 52], 4)).toBe(null);
  // only the last PRED_N finals count
  expect(A.predPick([...Array(30).fill(0), ...Array(20).fill(1)])).toBe(1);
});

// v282 (task 42, SNIPPETS 4.5 D1): the card row the search asks for is found from the words (label, other names, or
// the question); a bare name asks for none. Fails on v281 (no askedField).
test("askedField: the asked row is the one the search names or asks for", () => {
  expect(A.askedField("golden gate bridge height", "Height")).toBe(true);
  expect(A.askedField("how tall is the eiffel tower", "Height")).toBe(true);
  expect(A.askedField("iphone 16 price", "Price")).toBe(true);
  expect(A.askedField("dune director", "Director")).toBe(true);
  expect(A.askedField("starbucks hours", "Hours")).toBe(true);
  expect(A.askedField("golden gate bridge", "Height")).toBe(false);
  expect(A.askedField("golden gate bridge height", "Location")).toBe(false);
});
test("prodCompare (v286): two products from their own pages, shared fields only, never the same product", () => {
  const g = (name, facts) => ({ name, facts: facts.map(([k, v]) => ({ k, v })) });
  const a = g("DBR10", [["Price", "$499"], ["Rating", "4.2 ★"], ["Made by", "Acme"]]);
  const b = g("DBR12", [["Price", "$599"], ["Rating", "4.6 ★ (20)"], ["Weight", "2 kg"]]);
  const c = A.prodCompare(a, b);
  expect(c.cols).toEqual(["DBR10", "DBR12"]);
  expect(c.rows.map((r) => r[0])).toEqual(["Price", "Rating"]);
  expect(c.rows[0][3]).toBe(-1);
  expect(c.rows[1][3]).toBe(1);
  expect(A.prodCompare(a, null)).toBe(null);
  expect(A.prodCompare(a, { ...b, name: "dbr10" })).toBe(null);
  expect(A.prodCompare(a, g("Z", [["Price", "$1"]]))).toBe(null);
});

// v288 (task 24 step 2, GATE v223 data: "lyrics" follows 22/24 song names): the song card's one action is Lyrics, aimed
// at the song's own lyrics page in the results only; nothing usable = the usual action
test("songAct v288: a song card's Lyrics action targets the song's lyrics page in the results", () => {
  const res = [
    { url: "https://en.wikipedia.org/wiki/Bohemian_Rhapsody", title: "Bohemian Rhapsody - Wikipedia" },
    { url: "https://genius.com/artists/Queen", title: "Queen Lyrics, Songs, and Albums | Genius" },
    { url: "https://www.azlyrics.com/lyrics/queen/bohemianrhapsody.html", title: "Queen - Bohemian Rhapsody Lyrics | AZLyrics.com" },
    { url: "https://genius.com/Queen-bohemian-rhapsody-lyrics", title: "Queen – Bohemian Rhapsody Lyrics | Genius Lyrics" },
  ];
  expect(A.songAct("Bohemian Rhapsody", res)).toEqual({ t: "Lyrics", u: "https://www.azlyrics.com/lyrics/queen/bohemianrhapsody.html", fix: 1 });
  // an artist index, a front page or another song is never the target; no lyrics page at all = null
  expect(A.songAct("Bohemian Rhapsody", res.slice(0, 2))).toBe(null);
  expect(A.songAct("Bohemian Rhapsody", [{ url: "https://genius.com/", title: "Genius | Song Lyrics & Knowledge" }])).toBe(null);
  expect(A.songAct("Bohemian Rhapsody", [{ url: "https://genius.com/Queen-we-will-rock-you-lyrics", title: "Queen – We Will Rock You Lyrics" }])).toBe(null);
  // a half match is never the target (fresh-eyes review: another song's lyrics); the artist, when known, must match
  expect(A.songAct("Don't Stop Me Now", [{ url: "https://www.lyrics.com/lyric/1/Queen/Dont+Stop+Me", title: "Queen - Don't Stop Me" }])).toBe(null);
  expect(A.songAct("Hurt", [{ url: "https://genius.com/Nine-inch-nails-hurt-lyrics", title: "Nine Inch Nails – Hurt Lyrics" }, { url: "https://genius.com/Johnny-cash-hurt-lyrics", title: "Johnny Cash – Hurt Lyrics" }], "Johnny Cash").u).toBe("https://genius.com/Johnny-cash-hurt-lyrics");
  expect(A.songAct("Bohemian Rhapsody", res, "Queen").u).toBe("https://www.azlyrics.com/lyrics/queen/bohemianrhapsody.html");
  // "(song)" disambiguation is not part of the name; a page with "lyrics" in its title counts on any site
  expect(A.songAct("Creep (song)", [{ url: "https://example.org/creep", title: "Creep lyrics - Radiohead" }]).u).toBe("https://example.org/creep");
  const kp = { title: "Bohemian Rhapsody", name: "Bohemian Rhapsody", type: "song", desc: "1975 single by Queen", facts: [{ k: "Artist", v: "Queen" }] };
  expect(A.kpGlance(kp, "bohemian rhapsody", res).act.t).toBe("Lyrics");
  expect(A.kpGlance(kp, "bohemian rhapsody").act.t).toBe("Read more"); // no results given: the usual action
  expect(A.kpGlance({ ...kp, type: "film" }, "bohemian rhapsody", res).act.t).toBe("Read more"); // only songs
});

test("task 72: the asked spare field leads and is highlighted", () => {
  expect(A.askedField("who wrote yesterday", "Written by")).toBe(true);
  expect(A.askedField("who starred in inception", "Starring")).toBe(true);
  expect(A.askedField("yesterday beatles", "Written by")).toBe(false);
});
test("task 72: kpGlance carries the item's spare facts (server KP_SPARE), never as card rows", () => {
  const g = A.kpGlance({ name: "Yesterday", title: "Yesterday (Beatles song)", type: "song", desc: "song by the Beatles", facts: [{ k: "Artist", v: "The Beatles" }], more: [{ k: "Written by", v: "Paul McCartney" }, { k: "", v: "x" }] }, "yesterday", []);
  expect(g.facts.map((f) => f.k)).toEqual(["Artist"]);
  expect(g.more).toEqual([{ k: "Written by", v: "Paul McCartney" }]);
});

test("svcLinks task 85: Listen / Watch icons only from results on a service that name the thing, one per service", () => {
  const res = [
    { url: "https://open.spotify.com/track/1", title: "Bohemian Rhapsody - Queen | Spotify", fav: "f1" },
    { url: "https://open.spotify.com/track/2", title: "Bohemian Rhapsody - Queen (live) | Spotify" },
    { url: "https://music.apple.com/us/album/bohemian-rhapsody/1", title: "Bohemian Rhapsody by Queen on Apple Music" },
    { url: "https://www.youtube.com/watch?v=x", title: "Queen - Another One Bites the Dust" },
    { url: "https://www.netflix.com/title/1", title: "Bohemian Rhapsody | Netflix" },
  ];
  expect(A.svcLinks("song", "Bohemian Rhapsody", res, "Queen").map((x) => x.t)).toEqual(["Spotify", "Apple Music"]);
  expect(A.svcLinks("song", "Bohemian Rhapsody", res, "Queen")[0].f).toBe("f1");
  expect(A.svcLinks("film", "Bohemian Rhapsody", res).map((x) => x.t)).toEqual(["Netflix"]);
  expect(A.svcLinks("song", "Bohemian Rhapsody", res, "Adele")).toEqual([]);
  expect(A.svcLinks("book", "x", res)).toEqual([]);
});

test("audit B5: impossible day rejected, Volaris/Icelandair flight URLs use ICAO codes", () => {
  expect(A.dateMath("days until feb 31")).toBeNull();
  expect(A.dateMath("days until 2026-02-30")).toBeNull();
  expect(A.fltUrl("Y4", "123")).toContain("VOI123");
  expect(A.fltUrl("FI", "450")).toContain("ICE450");
});

test("answers: task 122 time in a place, uuid, my ip, speed test (the built-in plugins they replace are off)", () => {
  const t = (q) => A.answer(q, Date.parse("2026-12-11T12:00:00Z"));
  expect(t("time in tokyo").label).toBe("Time in Tokyo");
  expect(t("time in tokyo").value).toMatch(/^9:00 PM/);
  expect(t("what time is it in london").value).toMatch(/^12:00 PM/);
  expect(t("new york time").label).toBe("Time in New York");
  expect(t("what time is it").label).toBe("Time now");
  expect(t("time in zzzzville")).toBe(null);
  for (const q of ["time management", "time travel movies", "tokyo", "uuid library python", "my ip camera"]) expect([q, t(q)]).toEqual([q, null]);
  expect(t("generate uuid").value).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(t("guid").label).toBe("UUID (version 4)");
  expect(t("what's my ip").href).toBe("https://api.ipify.org/");
  expect(t("speed test").href).toBe("https://speed.cloudflare.com/");
  expect(t("how fast is my internet?").label).toBe("Speed test");
});
