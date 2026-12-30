// Task 334: more facts above the results: countries, codes, elements, molar mass, planets. Alex 2026-12-29: no fact
// tables in the code; each fact is looked up live at a named source when searched (Wikidata's current claim, PubChem,
// NASA) and the box names it; source down = no box; balancing an equation is math, done here. The replies are the
// sources' own (test/facts-live.json, recorded 2026-12-30, Wikidata's references dropped; NASA's page cut to its summary).
import { test, expect } from "bun:test";
import fs from "node:fs";
import * as A from "../files/answers.js";
import * as S from "../files/index.js";
const LIVE = JSON.parse(fs.readFileSync(new URL("./facts-live.json", import.meta.url), "utf8"));

const replay = (mode = "") => {
  const asked = [];
  globalThis.fetch = async (u) => {
    asked.push(String(u));
    if (mode === "down") throw new Error("down");
    const b = LIVE[String(u)];
    return b != null ? new Response(b, { status: 200, headers: { "content-type": "application/json" } }) : new Response("", { status: 404 });
  };
  return asked;
};
const box = async (q) => { const w = A.wdQuery(q), d = w ? await S.wdFor(w.fact, w.s, w.s2) : null; return d ? A.wdAnswer(w, d) : null; };

test("task 334: every example search answers from its named source", async () => {
  const real = globalThis.fetch;
  try {
    replay();
    const want = {
      "capital of peru": ["Peru · capital", "Lima", "Wikidata"],
      "currency of japan": ["Japan · currency", "yen", "Wikidata"],
      // the current head of state only: France's claim list also holds the presidents before him, each with an end
      "president of france": ["France · head of state", "Emmanuel Macron", "Wikidata"],
      "area of texas": ["Texas · area", "696,241 km²", "Wikidata"],
      "languages of india": ["India · official languages", "Hindi, English", "Wikidata"],
      "director of inception": ["Inception · director", "Christopher Nolan", "Wikidata"],
      "runtime of dune": ["Dune · runtime", "2 h 35 min", "Wikidata"],
      "how long is the nile": ["Nile · length", "6,650 km", "Wikidata"],
      "latitude of paris": ["Paris · latitude", "48.8567° N", "Wikidata"],
      "country code germany": ["Germany · ISO country code", "DE", "Wikidata"],
      "iso code for welsh": ["Welsh · ISO 639-1 code", "cy", "Wikidata"],
      "dial code 44": ["Calling code +44", "United Kingdom", "Wikidata"],
      ".de domain": ["Domain .de", "Germany", "Wikidata"],
      "airport code jfk": ["Airport code JFK", "John F. Kennedy International Airport", "Wikidata"],
      "atomic mass of iron": ["Iron · atomic mass", "55.845 u", "Wikidata"],
      "element 26": ["Element 26", "Iron", "Wikidata"],
      "symbol for gold": ["Gold · symbol", "Au", "Wikidata"],
      "molar mass of h2so4": ["Sulfuric Acid · molar mass", "98.08 g/mol", "PubChem"],
      "molecular weight of caffeine": ["Caffeine · molar mass", "194.19 g/mol", "PubChem"],
      "mass of jupiter": ["Jupiter · mass", "1.898 × 10²⁷ kg", "Wikidata"],
      "distance earth to mars": ["Mars · distance from Earth", "54.6 million to 401.4 million km", "Wikidata"],
      "moons of saturn": ["Saturn · moons", "274", "NASA"],
    };
    for (const [q, [label, value, src]] of Object.entries(want)) {
      const a = await box(q);
      expect([q, a && a.label, a && a.value, a && a.src]).toEqual([q, label, value, src]);
      expect([q, S.cardUseful(a, q, {})]).toEqual([q, ""]);
    }
    expect((await box("country code germany")).detail).toBe("ISO alpha-3 DEU · calling code +49 · domain .de");
    expect((await box("element 26")).detail).toBe("symbol Fe · atomic mass 55.845 u");
    expect((await box("latitude of paris")).detail).toMatch(/^longitude 2\.35222° E/);
  } finally { globalThis.fetch = real; }
});

test("task 334: balancing an equation is math done here", () => {
  expect(A.answer("balance h2+o2=h2o")).toMatchObject({ label: "Balanced equation", value: "2H₂ + O₂ → 2H₂O" });
  expect(A.answer("balance C3H8 + O2 -> CO2 + H2O")).toMatchObject({ value: "C₃H₈ + 5O₂ → 3CO₂ + 4H₂O" });
  expect(A.answer("Fe + O2 = Fe2O3")).toMatchObject({ value: "4Fe + 3O₂ → 2Fe₂O₃" });
  expect(A.answer("KMnO4 + HCl = KCl + MnCl2 + H2O + Cl2")).toMatchObject({ value: "2KMnO₄ + 16HCl → 2KCl + 2MnCl₂ + 8H₂O + 5Cl₂" });
  for (const q of ["a+b=c", "x+y=z", "e=mc2", "2x+3=7", "1+1=2", "f=ma", "h2o=h2o", "balance h2=o2"]) expect([q, !!A.answer(q) && A.answer(q).label === "Balanced equation"]).toEqual([q, false]);
});

test("task 334: ordinary searches get no new box", async () => {
  for (const q of ["node runtime", "area code 412", "area of a circle", "capital one", "capital gains tax", "currency converter", "mass effect", "mass of a proton", "molar mass", "atomic habits", "element tv", "country code", "iso 9001", "dial code", "airport code", "jfk", "jfk airport", "dune", "the nile", ".net core", "latitude", "how long is a marathon", "how long is it until christmas", "length of my commute", "area 51", "moons", "languages", "h2o", "periodic table"]) expect([q, A.wdQuery(q)]).toEqual([q, null]);
  const real = globalThis.fetch;
  try {
    replay();
    // asked, but the name means something else first ("photography" the art), or no item holds it: no box
    expect(await box("director of photography")).toBe(null);
    expect(await box("how long is the flight to paris")).toBe(null);
  } finally { globalThis.fetch = real; }
});

test("task 334: source down = no box", async () => {
  const real = globalThis.fetch;
  try {
    const asked = replay("down");
    for (const q of ["capital of chile", "molar mass of nacl", "moons of neptune", "airport code lax", "element 8"]) expect([q, await box(q)]).toEqual([q, null]);
    expect(asked.some((u) => /pubchem\.ncbi\.nlm\.nih\.gov/.test(u)) && asked.some((u) => /science\.nasa\.gov\/neptune\/moons/.test(u))).toBe(true);
    // only the subject goes out, never the whole search
    expect(asked.some((u) => /capital(?:%20|\+| )of/.test(u))).toBe(false);
  } finally { globalThis.fetch = real; }
});

test("task 334: a name Wikidata holds only for all languages (mul) is found in the older cards too", async () => {
  const snak = (value) => ({ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value } } });
  const item = (id) => snak({ "entity-type": "item", id });
  const film = { claims: { P31: [item("Q11424")], P57: [item("Q25191")], P577: [snak({ time: "+2010-07-16T00:00:00Z", precision: 11 })] }, sitelinks: { enwiki: { title: "Inception" } } };
  const co = { claims: { P31: [item("Q4830453")], P169: [item("Q25191")] }, sitelinks: { enwiki: { title: "Syncopy" } } };
  // Wikidata answers only the languages asked for: Christopher Nolan's name is under "mul" alone
  const lab = (q) => { const langs = (q.searchParams.get("languages") || "").split("|"), out = {};
    for (const id of q.searchParams.get("ids").split("|")) out[id] = { labels: langs.includes("mul") ? { mul: { language: "mul", value: "Christopher Nolan" } } : {} };
    return out; };
  S.default.init({ id: "clean-titles", signProxyUrl: (u) => u, fetch: async (u) => {
    const q = new URL(u);
    if (q.hostname === "en.wikipedia.org") return new Response(JSON.stringify({ description: "", extract: "" }));
    const a = q.searchParams.get("action"), ids = q.searchParams.get("ids");
    if (a === "wbsearchentities") { const n = q.searchParams.get("search"); return new Response(JSON.stringify({ search: [{ id: /syncopy/i.test(n) ? "Q7662052" : "Q25188", label: /syncopy/i.test(n) ? "Syncopy" : "Inception", description: "" }] })); }
    if (a === "wbgetentities" && ids === "Q25188") return new Response(JSON.stringify({ entities: { Q25188: film } }));
    if (a === "wbgetentities" && ids === "Q7662052") return new Response(JSON.stringify({ entities: { Q7662052: co } }));
    if (a === "wbgetentities") return new Response(JSON.stringify({ entities: lab(q) }));
    if (a === "wbgetclaims") return new Response(JSON.stringify({ claims: {} }));
    return new Response("", { status: 404 });
  } });
  const f = await S.kpFor("inception");
  expect((f.facts || []).concat(f.more || []).find((x) => x.k === "Director")).toEqual({ k: "Director", v: "Christopher Nolan" });
  const c = await S.kpFor("syncopy");
  expect((c.facts || []).find((x) => x.k === "CEO")).toEqual({ k: "CEO", v: "Christopher Nolan" });
  expect((await S.pcCast([{ id: "Q25191" }])).map((x) => x.n)).toEqual(["Christopher Nolan"]);
});
