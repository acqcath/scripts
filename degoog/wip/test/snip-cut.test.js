// task 241 (Alex: "some snippets i notuice are kinda useless so we literally have to just weed those out and let the ai do
// the work instead"): the failing searches of the v488 card exam (580 rows). The types useful on under 60% of their
// must-show rows, or no better than the AI answer for a quick look, are cut (answers/08 SNIP_CUT: never drawn, the AI
// keeps the box); the wrong show ("godfather cocktail" got a picture card) is gone with the picture card; repo cards no
// longer drop for a version number; the exam reads versions and course data the way the page does (both were 0/8).
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import * as A from "../files/answers.js";
const S = await import("../files/index.js");
const now = Date.parse("2026-12-30T10:00:00"), o = { now, at: now - 3600e3 };
const glance = (kind, name, facts) => ({ kind, name, what: kind, facts: facts.map(([k, v]) => ({ k, v })) });

test("cut types: their must-show rows from the run get no card (the AI answers), kept types still do", () => {
  expect(A.SNIP_CUT).toEqual(["place", "company", "show", "song", "album", "book", "software", "medication", "product", "business", "package", "paper", "picture", "compare", "flights"]);
  const rows = [
    ["place", "iceland", glance("place", "Iceland", [["Population", "387,758 (2024)"], ["Area", "102,775 km²"], ["Capital", "Reykjavík"]])],
    ["company", "nintendo", glance("company", "Nintendo", [["Founded", "1889"], ["CEO", "Shuntaro Furukawa (2024)"], ["Headquarters", "Kyoto"]])],
    ["show", "seinfeld", glance("show", "Seinfeld", [["First aired", "1989"], ["Network", "NBC"], ["Seasons", "9 seasons"]])],
    ["song", "billie jean", glance("song", "Billie Jean", [["Artist", "Michael Jackson"], ["Released", "1983"], ["Album", "Thriller"]])],
    ["album", "ok computer", glance("album", "OK Computer", [["Artist", "Radiohead"], ["Released", "1997"], ["Length", "53 min"]])],
    ["book", "dune novel", glance("book", "Dune", [["Author", "Frank Herbert"], ["Published", "1965"], ["Pages", "412 pages"]])],
    ["software", "vlc media player", glance("software", "VLC media player", [["Made by", "VideoLAN"], ["Latest version", "3.0.21 (2024)"], ["Runs on", "Windows, macOS, Linux"]])],
    ["medication", "ibuprofen", glance("medication", "Ibuprofen", [["Used for", "pain, fever"], ["Brand names", "Advil"], ["Class", "NSAID"]])],
  ];
  for (const [kind, q, g] of rows) expect([q, A.cardUseful(g, q, o)]).toEqual([q, `cut ${kind}`]);
  expect(A.cardUseful(glance("film", "Heat", [["Released", "Dec 15, 1995"], ["Director", "Michael Mann"], ["Length", "2 hr 50 min"]]), "heat", o)).toBe("");
  // the live cut type (flights) has its words but no card; the exam has no rows for any cut type
  expect(A.cardUseful({ kind: "flt", label: "UA 920" }, "ua920", o)).toBe("cut flights");
  for (const t of A.SNIP_CUT) expect([t, !!S.CX_SET[t]]).toEqual([t, false]);
});

test("the wrong show: 'godfather cocktail' gets no picture card, and the page is sent no picture kinds", () => {
  expect(A.picOn("film", ["film"])).toBe(false);
  expect(S.cxSend({ kp: 1 }).pk).toBeUndefined();
});

test("compare is cut: an 'x vs y' search gets no card and says why", () => {
  const o2 = {};
  expect(S.smCard("iphone 16 vs galaxy s24", [], null, null, null, o2)).toBe(null);
  expect(o2.lost).toBe("cut compare");
});

test("repo cards: a dotted version number is a version, not a count missing its unit (the run's 7 'no unit Latest version')", () => {
  const g = A.srcGlance({ name: "obs-studio", what: "live streaming and recording software", facts: [{ k: "Stars", v: "62k" }, { k: "Language", v: "C" }, { k: "Latest version", v: "31.0.2" }], src: { t: "GitHub", u: "https://github.com/obsproject/obs-studio" } }, "obs studio");
  expect(A.glanceKind(g)).toBe("repo");
  expect(A.cardUseful(g, "obs studio", o)).toBe("");
  expect(A.cardUseful({ ...g, facts: [...g.facts.slice(0, 2), { k: "Latest version", v: "31" }] }, "obs studio", o)).toBe("no unit Latest version");
});

test("'guacamole recipe': the commonest way to ask goes to the recipe type", () => {
  for (const q of ["guacamole recipe", "banana bread recipe", "recipe for guacamole"]) expect([q, A.snipWord(q, now, {})]).toEqual([q, "recipe"]);
});

test("exam: versions and course rows read their data the way the page does (the run's 0/8 for both)", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/cx241-`);
  S._setDegoog({}, dir);
  const course = { name: "Introduction to Computer Systems", units: 12, prereqString: "15-122" };
  S.default.init({ id: "clean-titles", fetch: async (u) => {
    if (u.includes("endoflife.date")) return new Response(JSON.stringify([{ cycle: "3.14", releaseDate: "2025-10-07", eol: "2030-10-31", latest: "3.14.2", latestReleaseDate: "2026-12-02" }, { cycle: "3.13", releaseDate: "2024-10-07", eol: "2029-10-31", latest: "3.13.11", latestReleaseDate: "2026-12-02" }]));
    if (u.includes("/course/15-213")) return new Response(JSON.stringify({ course }));
    if (u.includes("/fces")) return new Response(JSON.stringify([{ year: 2026, semester: "fall", instructor: "SMITH, ANN", numRespondents: 90, frequency: 1, hrsPerWeek: 12, rating: [4.2, 4.1, 4.0, 4.3, 4.1, 4.2, 4.0, 4.1, 4.2] }]));
    return new Response("", { status: 404 });
  } });
  expect(await S.cxLive("versions", { q: "latest version of python", want: [] })).toBe("s");
  expect(await S.cxLive("course", { q: "15-213", want: [] })).toBe("s");
});
