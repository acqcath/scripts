// Round 5 films (task 85): the ratings line off the rating sites' own pages
process.env.CT_NO_TIMERS = "1";
import { test, expect } from "bun:test";
import * as A from "../files/answers.js";
import * as S from "../files/index.js";

const page = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const mv = (v, extra = {}) => page({ "@type": "Movie", name: "Dune: Part Two", aggregateRating: { ratingValue: v, bestRating: 10 }, ...extra });

test("film ratings: each site as it shows it, in the results' order, repeats and unknown sites dropped", () => {
  const r = [S.filmRating(mv(8.1), "www.imdb.com"), S.filmRating(mv(93), "rottentomatoes.com"), S.filmRating(mv(74), "www.metacritic.com"), S.filmRating(mv(9), "m.imdb.com"), S.filmRating(mv(7), "example.com")];
  expect(r[4]).toBe(null);
  expect(S.filmRatings(r)).toBe("8.1 IMDb · 93% RT · 74 Metacritic");
  expect(S.filmRatings([null, r[1]])).toBe("93% RT");
  expect(S.filmRatings([null])).toBe("");
});

test("film ratings: no data or a non-film page gives nothing", () => {
  expect(S.filmRating(page({ "@type": "Movie", name: "x" }), "imdb.com")).toBe(null);
  expect(S.filmRating(page({ "@type": "Recipe", name: "x", aggregateRating: { ratingValue: 4 } }), "imdb.com")).toBe(null);
  expect(S.filmRating("<html></html>", "imdb.com")).toBe(null);
});

test("film card: Ratings is the first fact", () => {
  const g = A.ldGlance({ kind: "movie", title: "Dune: Part Two", url: "https://r.ex/p", facts: [["Released", "Mar 1, 2024"], ["Ratings", "8.1 IMDb · 93% RT"], ["Director", "Denis Villeneuve"]] }, "dune part two");
  expect(g.facts.map((f) => f.k)).toEqual(["Ratings", "Released", "Director"]);
});
