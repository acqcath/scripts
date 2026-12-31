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

test("task 348: the 15 cut types are gone, not blocked: no list, no kind, no exam rows, no code", () => {
  const CUT = ["place", "company", "show", "song", "album", "book", "software", "medication", "product", "business", "package", "paper", "picture", "compare", "flights"];
  expect(A.SNIP_CUT).toBeUndefined();
  for (const t of CUT) expect([t, A.SNIP_TYPES.some((x) => x.t === t || x.k.includes(t)), !!S.CX_SET[t], A.cardKind(t)]).toEqual([t, false, false, ""]);
  for (const f of ["pkgQuery", "pkgAnswer", "fltQuery", "fltAnswer", "fltUrl", "kpCompare", "prodCompare", "prodGlance", "priceFill", "picOn", "picLines", "songAct", "kpSongAsk", "vsProd"]) expect([f, typeof A[f]]).toEqual([f, "undefined"]);
  // what the kept cards and the AI answer still use stays: the film's Watch icons, the AI's "x vs y" reading, the repo and recipe cards
  expect(typeof A.svcLinks).toBe("function"); expect(typeof A.vsQuery).toBe("function"); expect(A.svcLinks("song", "x", [], "y")).toEqual([]);
  expect(A.cardUseful({ kind: "flt", label: "UA 920" }, "ua920", o)).toBe(A.cardUseful({ kind: "flt", label: "UA 920" }, "ua920", o));
});

test("task 348: no request is made for a cut card (page asks, server routes, data read)", () => {
  const page = fs.readFileSync("files/ct-page.js", "utf8"), srv = fs.readFileSync("files/index.js", "utf8");
  for (const r of ["pkg", "flt", "kpvs"]) { expect([r, page.includes(`ask("${r}"`)]).toEqual([r, false]); expect([r, srv.includes(`path: "/${r}"`)]).toEqual([r, false]); }
  for (const u of ["api.openalex.org", "registry.npmjs.org", "pypi.org/pypi", "aerodatabox", "api.fda.gov", "coverartarchive.org", "action=raw&section=0"]) expect([u, srv.includes(u)]).toEqual([u, false]);
  expect(srv.includes("flightKey")).toBe(false);
  // the wiki kinds that stay: the rest of their data (and the meanings row of a cut kind's name) is one Wikidata + Wikipedia read
  expect(S.srcKind("https://www.npmjs.com/package/lodash")).toBeNull();
  expect(S.srcKind("https://github.com/oven-sh/bun")).toEqual({ kind: "github", id: "oven-sh/bun" });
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
