// Task 368 (found/368.md version I, SPEC.md The AI answer): like the Gemini app, the first answer may say steady knowledge
// from what the model knows, reads the top pages, and links only the words that name a place to go, by the number of a
// result it read (our code puts that result's own address there). The check cuts a sentence a page contradicts and an
// unbacked one of the changing kind (a price, a version, "latest"); steady knowledge no page mentions stays. All made up.
import { test, expect } from "bun:test";
const S = await import("../files/index.js");

const R = (t, s, u) => ({ t, s, u });
const rs = [
  R("Quillmoss care guide", "Quillmoss is a low garden moss that likes shade. It costs $4 a tray at most garden centres.", "https://garden.example.com/quillmoss"),
  R("Download Brindle Editor - free video editor", "Brindle Editor 3.2 is free for Windows and Mac.", "https://brindle.example.org/download"),
  R("Brindle Editor review", "We tried Brindle Editor for a month.", "https://reviews.example.net/brindle"),
];
const page = "Quillmoss grows best in damp shade and never in full sun. It spreads about 10 cm a year.";
const hay = S.aiwHay("quillmoss care", rs, "", [{ t: "", s: page, u: rs[0].u }]);

test("task 368: a sentence a page contradicts is cut", () => {
  expect(S.aiwKeep("Quillmoss grows best in full sun.", hay)).not.toBe("");
});
test("task 368: an unbacked price is cut, a price a result holds is kept", () => {
  expect(S.aiwKeep("A tray of quillmoss costs $9.", hay)).not.toBe("");
  expect(S.aiwKeep("A tray of quillmoss costs $4.", hay)).toBe("");
});
test("task 368: steady knowledge no page mentions stays", () => {
  const s = "Mosses were among the first land plants, in the Ordovician.";
  expect(S.aiwWhy(s, hay)).not.toBe(""); // the check of the results alone (main) cut it
  expect(S.aiwKeep(s, hay)).toBe("");
});
test("task 368: a link mark becomes that result's own address; a made-up number or a wrong page stays plain text", () => {
  expect(S.aiwLinks("Get it from the [Brindle Editor download page](2).", rs)).toBe("Get it from the [Brindle Editor download page](https://brindle.example.org/download).");
  expect(S.aiwLinks("Get it from the [Brindle Editor download page](9).", rs)).toBe("Get it from the Brindle Editor download page.");
  // the words name a thing that is neither in result 1's address nor its title
  expect(S.aiwLinks("Get it from the [Brindle Editor download page](1).", rs)).toBe("Get it from the Brindle Editor download page.");
  expect(S.aiwLinks("See [canva.com](2) instead.", rs)).toBe("See instead."); // an address as words: not a page it read, so it goes
});
test("task 368: only http and https: a javascript: address is never a link", () => {
  const bad = [R("Download Brindle Editor", "free", "javascript:alert(1)")];
  expect(S.aiwLinks("Get the [Brindle Editor download](1).", bad)).toBe("Get the Brindle Editor download.");
  expect(S.aiwLinks("Get the [Brindle Editor download](javascript:alert(1)).", rs)).not.toMatch(/\]\(|javascript/);
});
test("task 368: an address the model wrote is a link only as a page it read, else it goes", () => {
  expect(S.aiwLinks("Download it from brindle.example.org/download.", rs)).toBe("Download it from [brindle.example.org](https://brindle.example.org/download).");
  expect(S.aiwLinks("Get it at [the site](https://brindle.example.org/download/).", rs)).toBe("Get it at [the site](https://brindle.example.org/download).");
  expect(S.aiwLinks("Download it from evil.example.com/x.", rs)).not.toMatch(/evil|\]\(/);
  expect(S.aiwLinks("It is built on Node.js.", rs)).toBe("It is built on Node.js.");
  // its own link whose words are an address (live: "[libreoffice.org/download](https://...)" stayed as a bare address)
  expect(S.aiwLinks("Get it at [brindle.example.org/download](https://x.example.com/y).", rs)).toBe("Get it at [brindle.example.org](https://brindle.example.org/download).");
  expect(S.aiwLinks("Get it at [evil.example.com/dl](https://evil.example.com/dl).", rs)).toBe("");
});
test("task 368: a sentence that only pointed at an address that went goes with it (never \"Download it from.\")", () => {
  expect(S.aiwLinks("Brindle Editor is free. Download it from evil.example.com/x.", rs)).toBe("Brindle Editor is free.");
  expect(S.aiwLinks("Download it from evil.example.com/x. It runs on Linux.", rs)).toBe(" It runs on Linux.");
  expect(S.aiwLinks("Get it at www.evil.example.com or evil.example.net.\n", rs)).toBe("\n");
  expect(S.aiwLinks("Visit: https://evil.example.com/dl", rs)).toBe("");
  // the address was a side note: the sentence stays, without it
  expect(S.aiwLinks("The evil.example.com forum says it runs on Linux.", rs)).toBe("The forum says it runs on Linux.");
  expect(S.aiwLinks("It runs on Linux (evil.example.com).", rs)).toBe("It runs on Linux.");
  // a kept address stays a link
  expect(S.aiwLinks("Download it from brindle.example.org/download.", rs)).toBe("Download it from [brindle.example.org](https://brindle.example.org/download).");
});
test("task 368: a result whose page was read and found gone (404) is never linked; the same site's live one is", () => {
  const mp = [R("Directions - Quillmoss Maps", "Get directions.", "https://maps.quillmoss.com/maps/dir"), R("Quillmoss Maps", "Maps and directions.", "https://maps.quillmoss.com/")];
  expect(S.aiwLinks("Get directions at maps.quillmoss.com/maps/dir.", mp)).toBe("Get directions at [maps.quillmoss.com](https://maps.quillmoss.com/maps/dir).");
  S.qvGoneAdd("https://maps.quillmoss.com/maps/dir");
  expect(S.aiwLinks("Get directions at maps.quillmoss.com/maps/dir.", mp)).toBe("Get directions at [maps.quillmoss.com](https://maps.quillmoss.com/).");
  expect(S.aiwLinks("Open the [Quillmoss Maps directions page](1).", mp)).toBe("Open the Quillmoss Maps directions page.");
  // a bare site name goes to that site's home (or its shortest page), not a deeper page of it that came first
  const sh = [R("Quillmoss shop search", "Results for log in.", "https://www.quillmoss.com/s?k=log+in"), R("Quillmoss", "Shop moss.", "https://www.quillmoss.com/")];
  expect(S.aiwLinks("Sign in at quillmoss.com.", sh)).toBe("Sign in at [quillmoss.com](https://www.quillmoss.com/).");
});
test("task 368: a step's own number is not a number it states (steady steps stay); a sentence pointing back at a cut one goes", () => {
  // "tree hole" is in no result or page: steady knowledge, kept; the step's "1." made it count as a sentence with a number
  expect(S.aiwKeep('1. Make a small loop in the moss mat (the "tree hole"), with the end hanging above.', hay)).toBe("");
  expect(S.aiwKeep('Make a small loop in the moss mat (the "tree hole"), 3 cm wide.', hay)).not.toBe("");
  expect(S.aiwRef("The difference reflects varying methods of counting.")).toBe(true);
  expect(S.aiwRef("This means it needs shade.")).toBe(true);
  expect(S.aiwRef("Quillmoss needs shade.")).toBe(false);
});
test("task 368: a half-written mark is never seen", () => {
  expect(S.aiwLinks("Get it from the [Brindle Editor", rs)).toBe("Get it from the Brindle Editor");
  expect(S.aiwLinks("Get it from the [Brindle Editor](", rs)).toBe("Get it from the Brindle Editor");
  expect(S.aiwPlain("Get it from the [Brindle Editor](2")).toBe("Get it from the Brindle Editor");
});
test("task 368: the gate asks the model about the search words alone, first in line, and caches it", async () => {
  const asks = [];
  const srv = Bun.serve({ port: 0, async fetch(req) {
    if (req.method !== "POST") return Response.json({ loaded: true });
    const b = await req.json(); asks.push(b);
    return Response.json({ choices: [{ message: { content: /youtube/.test(b.messages[1].content) ? "No" : "Yes" } }] });
  } });
  const u = `http://127.0.0.1:${srv.port}`; S._setVis(u); S._setBas(u, "k");
  expect((await S.aiwGate("why do quillmoss purr")).g).toBe(1);
  expect((await S.aiwGate("youtube")).g).toBe(0);
  expect((await S.aiwGate("Youtube")).g).toBe(0);
  expect(asks.length).toBe(2);
  expect(asks[0].messages[1].content).toBe("Search: why do quillmoss purr"); // nothing but the words
  srv.stop(true);
});
