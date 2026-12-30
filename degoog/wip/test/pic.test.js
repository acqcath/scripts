// task 175: the picture card's sources, buttons and the probe that decides which kinds get it (server/24-pics.js,
// answers picLines/picButtons/picOn). FAILS before task 175 (no picture card, no probe.m175). Made-up things and sites.
process.env.CT_NO_TIMERS = "1";
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
const S = await import("../files/index.js");
import * as A from "../files/answers.js";

const REAL = Object.fromEntries(Object.entries(S.PC_SET)); // before a test swaps in its own list
const sign = (u) => `/api/proxy/image?url=${encodeURIComponent(u)}&sig=t`;

test("picture card: pictures come from JSON-LD, the Cover Art Archive and Wikidata P18, always through the PC's route", () => {
  S._pcSet({ sign });
  const html = `<script type="application/ld+json">${JSON.stringify({ "@type": "Movie", name: "Zorbel", image: "https://img.example.com/zorbel.jpg", director: { name: "A. Isles" }, datePublished: "2031-03-01", duration: "PT2H46M" })}</script>`;
  expect(S.qvFrom(html).img).toBe("https://img.example.com/zorbel.jpg");
  expect(S.pcUrl("https://img.example.com/zorbel.jpg")).toBe(sign("https://img.example.com/zorbel.jpg"));
  expect(S.pcUrl("http://localhost/x.jpg")).toBe(""); // never this machine
  const cl = (p, v) => ({ [p]: [{ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: v } } }] });
  const album = S.kpPlan({ claims: { ...cl("P31", { "entity-type": "item", id: "Q482994" }), ...cl("P436", "0f8c3d2a-1111-2222-3333-444455556666") }, sitelinks: { enwiki: { title: "Zorbel (album)" } } });
  expect([album.type, album.mb]).toEqual(["album", "0f8c3d2a-1111-2222-3333-444455556666"]);
  expect(S.caaUrl(album.mb)).toBe("https://coverartarchive.org/release-group/0f8c3d2a-1111-2222-3333-444455556666/front-250");
  const actor = (id, role) => ({ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { "entity-type": "item", id } } }, ...(role ? { qualifiers: { P453: [{ datavalue: { value: { id: role } } }] } } : {}) });
  const film = S.kpPlan({ claims: { ...cl("P31", { "entity-type": "item", id: "Q11424" }), P161: [actor("Q1", "Q11"), actor("Q2"), actor("Q3"), actor("Q4"), actor("Q5")] }, sitelinks: { enwiki: { title: "Zorbel (film)" } } });
  expect([film.type, film.cast]).toEqual(["film", [{ id: "Q1", role: "Q11" }, { id: "Q2", role: "" }, { id: "Q3", role: "" }, { id: "Q4", role: "" }]]);
  expect(S.commonsUrl("Ann Lee.jpg", 120)).toBe("https://commons.wikimedia.org/w/index.php?title=Special:FilePath/Ann%20Lee.jpg&width=120");
  // an album card takes its cover; a person's Wikipedia-only thumbnail stays off the card (only P18 or a cover)
  expect(A.kpGlance({ title: "Zorbel (album)", name: "Zorbel", type: "album", desc: "album", facts: [], photo: "/api/proxy/image?url=c", cover: true }, "zorbel").pic).toBe("/api/proxy/image?url=c");
  expect(A.kpGlance({ title: "Ann Lee", name: "Ann Lee", type: "person", desc: "actor", facts: [], photo: "/api/proxy/image?url=w" }, "ann lee").pic).toBe("");
  // a Wikidata card with no picture takes the top page's picture of the same thing, never another thing's
  expect(A.picFill({ name: "Zorbel", pic: "" }, { title: "Zorbel (2031)", pic: "p" }).pic).toBe("p");
  expect(A.picFill({ name: "Zorbel", pic: "" }, { title: "Quillborn", pic: "p" }).pic).toBe("");
  expect([S.pcFill({ name: "Zorbel", pic: "" }, { title: "Zorbel (2031)", pic: "p" }).pic, S.pcFill({ name: "Zorbel", pic: "" }, { title: "Quillborn", pic: "p" }).pic]).toEqual(["p", ""]); // the server's copy (probe)
});

test("picture card: lines, scores and only the buttons the results hold; a place gets Apple Maps directions", () => {
  const film = { kind: "film", name: "Zorbel", facts: [{ k: "Ratings", v: "8.1 IMDb · 93% RT · 74 Metacritic" }, { k: "Released", v: "Mar 1, 2031" }, { k: "Director", v: "A. Isles" }, { k: "Length", v: "2 hr 53 min" }] };
  expect(A.picLines(film).lines).toEqual(["Film · 2031 · 2 hr 53 min", "A. Isles"]);
  expect(A.picScores(film.facts[0].v)).toEqual([{ n: "8.1", t: "IMDb" }, { n: "93%", t: "RT" }, { n: "74", t: "Metacritic" }]);
  expect(A.picButtons(film, [{ url: "https://films.example.com/zorbel", title: "Zorbel review" }])).toEqual([]); // no service in the results: no button
  expect(A.picButtons(film, [{ url: "https://www.youtube.com/watch?v=1", title: "Zorbel official trailer" }]).map((b) => b.t)).toEqual(["Trailer"]);
  expect(A.picButtons(film, [{ url: "https://www.youtube.com/watch?v=2", title: "Quillborn official trailer" }])).toEqual([]); // another film's trailer
  const album = { kind: "album", name: "Night Glass", facts: [{ k: "Artist", v: "The Quills" }, { k: "Released", v: "2024" }] };
  expect(A.picLines(album).lines).toEqual(["Album · 2024", "The Quills"]);
  const res = [{ url: "https://music.apple.com/us/album/night-glass/1", title: "Night Glass by The Quills on Apple Music" }, { url: "https://www.deezer.com/album/9", title: "Night Glass - The Quills" }, { url: "https://open.spotify.com/album/x", title: "Night Glass - Album by The Quills | Spotify" }];
  expect(A.picButtons(album, res).map((b) => b.t)).toEqual(["Apple Music", "Spotify"]);
  // a song keeps its Lyrics page from the results after its services; a person's line says what the date is
  expect(A.picButtons({ kind: "song", name: "Night Glass", facts: [{ k: "Artist", v: "The Quills" }], act: { t: "Lyrics", u: "https://lyrics.example.com/night-glass", fix: 1 } }, []).map((b) => b.t)).toEqual(["Lyrics"]);
  expect(A.picLines({ kind: "person", name: "Ann Lee", what: "Actor", facts: [{ k: "Born", v: "May 2, 1990" }, { k: "Known for", v: "Zorbel" }] })).toMatchObject({ lines: ["Actor", "Born May 2, 1990"], rest: [{ k: "Known for", v: "Zorbel" }] });
  const shop = { kind: "business", name: "Brindle Supply", what: "Place", facts: [{ k: "Address", v: "1 Main St, Portland" }, { k: "Hours", v: "Open until 9 PM" }, { k: "Phone", v: "(503) 228-4651" }] };
  expect(A.picButtons(shop, [])).toEqual([{ t: "Directions", u: "https://maps.apple.com/?q=Brindle%20Supply%2C%201%20Main%20St%2C%20Portland" }, { t: "Call", u: "tel:5032284651" }]);
  expect(A.picLines(shop)).toMatchObject({ lines: ["Place", "Open until 9 PM"], open: true });
  // a kind gets the card only once its pictures passed (a business is judged with the places)
  expect([A.picOn("film", ["film"]), A.picOn("film", []), A.picOn("film", undefined), A.picOn("business", ["place"]), A.picOn("recipe", ["recipe"])]).toEqual([false, false, false, false, false]); // task 241: the picture card is cut
  expect([A.picShape("film"), A.picShape("book"), A.picShape("album"), A.picShape("person")]).toEqual(["tall", "tall", "sq", "sq"]);
});

const SET = `
# film
zorbel|zorbel
quillborn|quillborn
glass rivers film|glass rivers
paper moons film|paper moons
vex night|vex night
# album
night glass album|night glass
dune sands album|dune sands
amber road album|amber road
low tide album|low tide
`;
test("probe m175: per kind, how often the right card had a picture that loads; >= 60% over 4+ = that kind's picture card", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/pc-`);
  S._setDegoog({}, dir); S.ctrLoad(); S._probeSet({ idle: 0, gap: 0 });
  const at = (t) => [1, 2, 3, 4, 5].map((i) => ({ title: `${t} ${i}`, snippet: `${t} film by The Quills`, url: i === 1 ? `https://en.wikipedia.org/wiki/${t.replace(/ /g, "_")}` : `https://s${i}.example.com/` }));
  const name = (q) => q.replace(/ (?:film|album)$/, "").replace(/\b\w/g, (c) => c.toUpperCase());
  // films: 4 of 5 with a picture (one of them won't load) -> 3/5 = 60% passes; albums: 1 of 4 -> stays today's card
  const pics = { zorbel: 1, quillborn: 1, "glass rivers film": 1, "paper moons film": "broken", "night glass album": 1 };
  const look = async (q) => {
    const n = name(q), alb = / album$/.test(q), p = pics[q] ? S.pcUrl(`https://img.example.com/${pics[q] === "broken" ? "gone" : "ok"}/${encodeURIComponent(q)}.jpg`) : "";
    const kp = { qid: "Q1", title: n, name: n, type: alb ? "album" : "film", desc: alb ? "album by The Quills" : "film", p18: true, photo: p, facts: alb ? [{ k: "Artist", v: "The Quills" }, { k: "Released", v: "2024" }, { k: "Label", v: "Quill Records" }] : [{ k: "Released", v: "2031" }, { k: "Director", v: "A. Isles" }, { k: "Length", v: "2 hr 1 min" }] };
    return { all: at(n), kp, prod: null, vs: null };
  };
  // task 241: the picture card is cut (answers/08 SNIP_CUT): the probe asks nothing and no kind gets the card
  let asked = 0;
  S._pcSet({ reset: 1, set: SET, look: async (q) => { asked++; return look(q); }, gap: 0, sign, load: async (u) => (u.includes("/ok/") ? { data: new Uint8Array(1), type: "image/jpeg" } : null) });
  await S.pcRun();
  expect(asked).toBe(0); expect(S.pcOn()).toEqual([]); expect(S.cxSend({ kp: 1 }).pk).toBeUndefined();
  S._pcSet({ reset: 1, set: SET, sign: null }); S.ctrWrite();
  if (A.SNIP_CUT.includes("picture")) return;
  await S.pcRun();
  const st = S.pcStatus();
  expect(st).toMatchObject({ st: "done", n: "9/9", on: ["film"], k: { film: "pic 3/5 none 2 nocard 0", album: "pic 1/4 none 3 nocard 0" } });
  expect(st.miss).toContain("film: paper moons film");
  // the card data the page gets carries the passing kinds
  expect(S.cxSend({ kp: 1 }).pk).toEqual(["film"]);
  // survives a restart, and is on the status feed
  S.ctrWrite(); S._pcSet({ reset: 1, set: SET }); expect(S.pcOn()).toEqual([]); S.ctrLoad(); expect(S.pcOn()).toEqual(["film"]);
  expect(S.probeStatus().m175.on).toEqual(["film"]);
  S._pcSet({ reset: 1, set: SET, sign: null }); S.ctrWrite();
});

test("probe m175's own list: 40 film/show/album/book/game searches + the other picture kinds, no search twice", () => {
  const all = Object.entries(REAL);
  expect(["film", "show", "album", "book", "game"].map((k) => REAL[k].length)).toEqual([8, 8, 8, 8, 8]);
  for (const k of ["person", "place", "song", "product"]) expect(REAL[k].length).toBeGreaterThanOrEqual(PC_MIN_SEEN);
  const qs = all.flatMap(([, r]) => r.map((x) => x.q));
  expect(new Set(qs).size).toBe(qs.length);
});
const PC_MIN_SEEN = 4;
