// Round 5 dictionary card (task 85): which searches, the word read off them, Wiktionary parsing, the card's data
process.env.CT_NO_TIMERS = "1";
import { test, expect } from "bun:test";
import * as A from "../files/answers.js";
import * as C from "../files/core.js";

test("dict query: the word off a search that asks about it; nothing else", () => {
  const q = (s) => A.dictQuery(s);
  expect(q("define ephemeral")).toEqual({ w: "ephemeral", mode: "def" });
  expect(q("ephemeral def")).toEqual({ w: "ephemeral", mode: "def" });
  expect(q("Ephemeral meaning?")).toEqual({ w: "ephemeral", mode: "def" });
  expect(q("ephemeral definition")).toEqual({ w: "ephemeral", mode: "def" });
  expect(q("meaning of ephemeral")).toEqual({ w: "ephemeral", mode: "def" });
  expect(q("what does ephemeral mean")).toEqual({ w: "ephemeral", mode: "def" });
  expect(q("what is the meaning of ad hoc")).toEqual({ w: "ad hoc", mode: "def" });
  expect(q("synonyms for happy")).toEqual({ w: "happy", mode: "syn" });
  expect(q("happy synonym")).toEqual({ w: "happy", mode: "syn" });
  expect(q("another word for happy")).toEqual({ w: "happy", mode: "syn" });
  expect(q("how to pronounce quinoa")).toEqual({ w: "quinoa", mode: "say" });
  expect(q("quinoa pronunciation")).toEqual({ w: "quinoa", mode: "say" });
  expect(q("how do you say gif")).toEqual({ w: "gif", mode: "say" });
  expect(q("how to spell necessary")).toEqual({ w: "necessary", mode: "def" });
  expect(q("what does nasa stand for")).toEqual({ w: "nasa", mode: "def" });
  expect(q("how do you say hello in spanish")).toBe(null); // a translation
  // the shared rule both ways (v311 fix: "pronunciation" has no o after n): asking keeps dictionary pages, others don't gain
  expect(C.dictAsk("quinoa pronunciation")).toBe(true);
  for (const s of ["mean girls", "microsoft word", "spells in elden ring", "pronoun list"]) expect(C.dictAsk(s)).toBe(false);
  // one rule with the dictionary-page drop: every search that gets the card also counts as asking (core dictAsk)
  for (const s of ["define x", "x def", "x meaning", "meaning of x", "what does x mean", "synonyms for x", "another word for x", "x thesaurus", "how to pronounce x", "x pronunciation", "how do you say x", "pronunciation of x", "x dictionary definition", "what's the definition of x", "how to spell x", "what does x stand for"])
    { expect(q(s)).not.toBe(null); expect(C.dictAsk(s)).toBe(true); }
  // not asking, a translation, a song/dream/name meaning, too long, or not a word
  for (const s of ["ephemeral", "ephemeral meaning in hindi", "what does hola mean in english", "stairway to heaven lyrics meaning", "snake dream meaning",
    "olivia name meaning", "what does the fox say meaning of the song lyrics", "define 42", "mean girls", "microsoft word"]) expect(q(s)).toBe(null);
});

const ENTRY = { w: "ephemeral", ipa: "/ɪˈfɛm(ə)ɹəl/", au: "En-us-ephemeral.ogg", syn: ["transient", "fleeting", "short-lived"],
  pos: [{ p: "Adjective", d: [{ t: "Lasting for a short period of time.", ex: "Fame is ephemeral." }, { t: "Existing for one day only.", ex: "" }, { t: "(botany) Of a plant: completing its life cycle quickly.", ex: "" }] },
    { p: "Noun", d: [{ t: "Something which lasts for a short period of time.", ex: "" }] }] };

test("dict card data: groups, modes, hidden count, copy", () => {
  const a = A.dictAnswer(ENTRY, "def");
  expect(a.kind).toBe("dict");
  expect(a.label).toBe("ephemeral");
  expect(a.groups.map((g) => g.p)).toEqual(["Adjective", "Noun"]);
  expect(a.hidden).toBe(2); // the 3rd adjective sense + the synonyms line
  expect(a.copy).toBe("ephemeral /ɪˈfɛm(ə)ɹəl/: Lasting for a short period of time.");
  expect(A.dictAnswer(ENTRY, "syn").mode).toBe("syn");
  expect(A.dictAnswer({ ...ENTRY, syn: [] }, "syn").mode).toBe("def"); // nothing to put first
  expect(A.dictAnswer(ENTRY, "say").mode).toBe("say");
  expect(A.dictAnswer({ ...ENTRY, ipa: "", au: "" }, "say").mode).toBe("def");
  expect(A.dictAnswer(null)).toBe(null);
  expect(A.dictAnswer({ w: "x", pos: [] })).toBe(null);
});

test("dict server: REST definitions + wikitext parsed; cached; audio address", async () => {
  const srv = await import("../files/index.js");
  const rest = { en: [
    { partOfSpeech: "Adjective", language: "English", definitions: [
      { definition: 'Lasting for a <a href="/wiki/short">short</a> period of time.', parsedExamples: [{ example: "<i>Fame</i> is ephemeral &amp; fickle." }] },
      { definition: "", examples: [] },
      { definition: "Existing for one day only." }] },
    { partOfSpeech: "Noun", language: "English", definitions: [{ definition: "Something short-lived.", examples: ["An <b>ephemeral</b> thing."] }] },
  ], fr: [{ partOfSpeech: "Adjective", language: "French", definitions: [{ definition: "éphémère" }] }] };
  const defs = srv.dictDefs(rest);
  expect(defs).toEqual([
    { p: "Adjective", d: [{ t: "Lasting for a short period of time.", ex: "Fame is ephemeral & fickle." }, { t: "Existing for one day only.", ex: "" }] },
    { p: "Noun", d: [{ t: "Something short-lived.", ex: "An ephemeral thing." }] },
  ]);
  const wt = "==English==\n===Etymology===\nFrom Greek.\n===Pronunciation===\n* {{a|UK}} {{IPA|en|/ɪˈfɛm(ə)ɹəl/|/əˈfɛm(ə)ɹəl/}}\n* {{audio|en|En-uk-ephemeral.ogg|a=UK}}\n* {{audio|en|En-us-ephemeral.ogg|a=US}}\n===Adjective===\n{{en-adj}}\n# Lasting a short time.\n#: {{syn|en|transient|fleeting|Thesaurus:transient}}\n====Synonyms====\n* {{l|en|short-lived}}\n* {{l|en|fleeting}}\n\n----\n==French==\n{{IPA|fr|/e.fe.mɛʁ/}}\n{{syn|fr|passager}}\n";
  expect(srv.dictWiki(wt)).toEqual({ ipa: "/ɪˈfɛm(ə)ɹəl/", au: "En-us-ephemeral.ogg", syn: ["transient", "fleeting", "short-lived"] });
  expect(srv.dictWiki("==French==\n{{IPA|fr|/x/}}")).toEqual({ ipa: "", au: "", syn: [] });
  const u = srv.dictAudioUrls("En-us-ephemeral.ogg");
  expect(u.length).toBe(2);
  expect(u[0]).toMatch(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/transcoded\/[0-9a-f]\/[0-9a-f]{2}\/En-us-ephemeral\.ogg\/En-us-ephemeral\.ogg\.mp3$/);
  expect(u[1]).toMatch(/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/En-us-ephemeral\.ogg$/);
  // dictFor: the two Wiktionary requests, then from the cache (no request); a word with no entry -> null
  const fs = await import("node:fs"), os = await import("node:os");
  const dir = fs.mkdtempSync(`${os.tmpdir()}/ct-dict-`);
  const asked = [];
  const fake = async (url) => {
    asked.push(String(url));
    const ok = (t) => new Response(t, { status: 200 });
    if (/rest_v1\/page\/definition\/ephemeral$/.test(url)) return ok(JSON.stringify(rest));
    if (/title=ephemeral&action=raw$/.test(url)) return ok(wt);
    return new Response("", { status: 404 });
  };
  srv.default.init({ id: "clean-titles", dir, fetch: fake });
  const g = srv.dictFor;
  {
  const d = await g("Ephemeral");
  expect(d && d.w).toBe("ephemeral");
  expect(d.ipa).toBe("/ɪˈfɛm(ə)ɹəl/");
  expect(d.pos.length).toBe(2);
  const n = asked.length;
  expect((await g("ephemeral")).w).toBe("ephemeral");
  expect(asked.length).toBe(n);
  expect(await g("zzqxj")).toBe(null);
  expect(await g("<script>")).toBe(null);
  expect(JSON.parse(fs.readFileSync(`${dir}/dict.json`, "utf8")).ephemeral.v.w).toBe("ephemeral");
  }
});
