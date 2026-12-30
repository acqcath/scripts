// Task 337: developer tools (Alex 2026-12-29, "first seven groups"): random values, hashes, encodings, lorem ipsum, unix
// time, chmod and cron, subnets, CSS sizes and screens, colors and resistor bands are computed on the page from the
// search itself (nothing is asked of any server), in the existing answer card; ordinary searches get no new box.
import { test, expect } from "bun:test";
import * as A from "../files/answers.js";
const now = new Date(2026, 11, 30, 10, 0).getTime();
const a = (q) => A.answer(q, now, {});
const det = (q) => { const x = a(q); return x && (x.parts ? x.parts.join(" · ") : x.detail); };
const v = (q) => { const x = a(q); return x && [x.label, x.value]; };

test("dev tools: the examples give the right answer", () => {
  // hashes (the published test values of each algorithm)
  expect(v("md5 hello")).toEqual(["MD5 hash", "5d41402abc4b2a76b9719d911017c592"]);
  expect(v("sha256 text")).toEqual(["SHA-256 hash", "982d9e3eb996f559e633f4d194def3761d909f5a3b647d1a851fead67c32c9d1"]);
  expect(v("sha1 abc")).toEqual(["SHA-1 hash", "a9993e364706816aba3e25717850c26c9cd0d89d"]);
  expect(v("sha512 abc")[1]).toBe("ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f");
  expect(v("md5 of hello world")[1]).toBe("5eb63bbbe01eeed093cb22bb8f5acdc3");
  expect(v("sha256 of \"abc\"")[1]).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  // encodings
  expect(v("base64 encode hello")).toEqual(["Base64", "aGVsbG8="]);
  expect(v("base64 decode aGVsbG8=")).toEqual(["Base64 decoded", "hello"]);
  expect(v("url encode a b")).toEqual(["URL encoded", "a%20b"]);
  expect(v("url decode a%20b")).toEqual(["URL decoded", "a b"]);
  expect(v("html entities for &")).toEqual(["HTML entities", "&amp;"]);
  expect(v("rot13 hello")).toEqual(["ROT13", "uryyb"]);
  expect(v("morse code sos")).toEqual(["Morse code", "... --- ..."]);
  expect(v("... --- ...")).toEqual(["Morse code", "SOS"]);
  expect(v("hello in binary")).toEqual(["Text in binary", "01101000 01100101 01101100 01101100 01101111"]);
  expect(v("binary to text 01101000 01101001")).toEqual(["Binary to text", "hi"]);
  expect(v("48656c6c6f hex to text")).toEqual(["Hex to text", "Hello"]);
  expect(v("nato alphabet")[1]).toMatch(/^Alfa, Bravo, Charlie, .* Yankee, Zulu$/);
  expect(v("spell hello in nato alphabet")).toEqual(["NATO spelling", "Hotel Echo Lima Lima Oscar"]);
  expect(v("ascii for A")).toEqual(["Character code of “A”", "65"]);
  expect(v("ascii 65")).toEqual(["ASCII 65", "A"]);
  // lorem ipsum: the classic first sentence, the whole text to copy
  const l = a("lorem ipsum 3 paragraphs");
  expect([l.label, l.value, l.copy.split("\n\n").length, l.copy.startsWith("Lorem ipsum dolor sit amet")]).toEqual(["Lorem ipsum", "Lorem ipsum dolor sit amet, consectetur adipiscing elit.", 3, true]);
  expect(a("lorem ipsum 50 words").copy.split(" ").length).toBe(50);
  // unix time
  expect(v("unix timestamp 1700000000")).toEqual(["Unix time", "Tue, Nov 14, 2023, 22:13:20 UTC"]);
  expect(det("unix timestamp 1700000000")).toMatch(/^2023-11-14T22:13:20Z · your time /);
  expect(v("epoch now")).toEqual(["Unix time now", String(Math.floor(now / 1000))]);
  expect(v("1700000000000 epoch")).toEqual(["Unix time (milliseconds)", "Tue, Nov 14, 2023, 22:13:20 UTC"]);
  // chmod and cron
  expect(v("chmod 755")).toEqual(["chmod 755", "rwxr-xr-x"]);
  expect(det("chmod 755")).toBe("Owner read, write, execute · group read, execute · others read, execute");
  expect(v("chmod rwxr-xr-x")).toEqual(["chmod rwxr-xr-x", "755"]);
  expect(v("chmod 4755")[1]).toBe("rwsr-xr-x");
  expect(v("cron 0 5 * * 1")).toEqual(["Cron schedule", "At 05:00 on Monday"]);
  expect(det("cron 0 5 * * 1")).toBe("Next: Mon, Jan 4, 2027, 5:00 AM (your time) · 0 5 * * 1");
  expect(v("*/15 * * * *")).toEqual(["Cron schedule", "Every 15 minutes"]);
  expect(v("cron 30 9 1 * *")[1]).toBe("At 09:30 on day 1 of the month");
  // subnets (only private / loopback and the like are named; "10.0.0.0/8" used to be read as 1000 ÷ 8 = 0)
  expect(v("10.0.0.0/8")).toEqual(["Subnet 10.0.0.0/8", "10.0.0.0 – 10.255.255.255"]);
  expect(det("10.0.0.0/8")).toBe("Mask 255.0.0.0 · 16,777,216 addresses (16,777,214 hosts) · Private network address");
  expect(v("cidr 192.168.1.0/24")).toEqual(["Subnet 192.168.1.0/24", "192.168.1.0 – 192.168.1.255"]);
  expect(det("8.8.8.0/24")).toBe("Mask 255.255.255.0 · 256 addresses (254 hosts)");
  expect(v("subnet mask 255.255.255.0")).toEqual(["Subnet mask", "/24 = 255.255.255.0"]);
  expect(det("subnet mask 255.255.255.0")).toBe("256 addresses (254 hosts) · wildcard 0.0.0.255");
  expect(v("/20 subnet mask")).toEqual(["Subnet mask", "/20 = 255.255.240.0"]);
  expect(a("subnet mask 255.255.0.255")).toBe(null); // not a mask
  // sizes and screens
  expect(v("16px in em")).toEqual(["CSS units", "1em"]);
  expect(v("1.5rem to px")).toEqual(["CSS units", "24px"]);
  expect(v("12pt in px")).toEqual(["CSS units", "16px"]);
  expect(v("1920x1080 aspect ratio")).toEqual(["Aspect ratio", "16:9"]);
  expect(v("aspect ratio 2560x1080")).toEqual(["Aspect ratio", "64:27"]);
  expect(v("ppi of 27 inch 4k")).toEqual(["Pixel density", "163 PPI"]);
  expect(v("24 inch 1920x1080 ppi")).toEqual(["Pixel density", "92 PPI"]);
  // colors
  expect(v("rgb(255,0,0)")).toEqual(["Color", "#FF0000"]);
  expect(det("rgb(255,0,0)")).toBe("rgb(255, 0, 0) · hsl(0, 100%, 50%) · hsv(0, 100%, 100%) · cmyk(0%, 100%, 100%, 0%)");
  expect(a("rgb(255,0,0)").swatch).toBe("#FF0000");
  expect(v("hsl(100 10% 10%)")).toEqual(["Color", "#191C17"]);
  expect(v("#f00 to cmyk")).toEqual(["Color", "cmyk(0%, 100%, 100%, 0%)"]);
  expect(v("cmyk(0,100,100,0)")).toEqual(["Color", "#FF0000"]);
  // resistor bands
  expect(v("resistor color code brown black red")).toEqual(["Resistor", "1 kΩ ±20%"]);
  expect(v("resistor yellow violet red gold")).toEqual(["Resistor", "4.7 kΩ ±5%"]);
  expect(v("brown black black red brown resistor")).toEqual(["Resistor", "10 kΩ ±1%"]);
  // every one is the existing answer card that passes the one gate, and the words alone decide it
  for (const q of ["md5 hello", "chmod 755", "10.0.0.0/8", "rgb(255,0,0)", "lorem ipsum 3 paragraphs", "random password 16"]) expect([q, a(q).kind, A.cardUseful(a(q), q, { now }), A.snipWord(q, now)]).toEqual([q, "pattern", "", "patterns"]);
});

test("dev tools: random values are crypto random, the right shape, new each search", () => {
  const p = a("random password 16").value;
  expect(p).toHaveLength(16);
  expect([/[a-z]/, /[A-Z]/, /\d/, /[^a-z\d]/i].every((r) => r.test(p))).toBe(true);
  expect(a("random password 16").value).not.toBe(p);
  expect(a("random password 24").value).toHaveLength(24);
  expect(a("random string").value).toMatch(/^[a-zA-Z\d]{16}$/);
  const c = a("random color");
  expect([c.label, /^#[0-9A-F]{6}$/.test(c.value), c.swatch === c.value]).toEqual(["Random color", true, true]);
  const d = a("random date between 2000 and 2001");
  expect(d.label).toBe("Random date");
  expect(d.copy).toMatch(/^200[01]-\d\d-\d\d$/);
  expect(v("pick a number between 1 and 10")).toEqual(["Random number", undefined]); // the chance card, as before
});

test("dev tools: a CSS color name is read by the browser itself (no list in the code)", () => {
  const real = globalThis.document;
  // the browser's canvas: an unknown name leaves the fill as it was
  const known = { red: "#ff0000", rebeccapurple: "#663399" };
  globalThis.document = { createElement: () => ({ getContext: () => { let f = "#000000"; return { get fillStyle() { return f; }, set fillStyle(x) { if (/^#/.test(x)) f = x; else if (known[x]) f = known[x]; } }; } }) };
  try {
    expect(v("color red")).toEqual(["Color · red", "#FF0000"]);
    expect(det("color red")).toBe("rgb(255, 0, 0) · hsl(0, 100%, 50%) · hsv(0, 100%, 100%) · cmyk(0%, 100%, 100%, 0%)");
    expect(v("rebeccapurple in rgb")).toEqual(["Color · rebeccapurple", "rgb(102, 51, 153)"]);
    expect(a("color mystery")).toBe(null);
    expect(a("hello in hex").label).toBe("Text in hex"); // not a color name: the text's bytes
  } finally { globalThis.document = real; }
  expect(a("color red")).toBe(null); // outside a browser: nothing (no list to fall back on)
});

test("dev tools: ordinary searches get no new box", () => {
  const plain = ["md5 vs sha256", "md5 decrypt", "sha256 python", "md5 checksum", "md5 hash", "sha256", "what is sha256", "base64", "base64 encode", "url encode", "html entities", "rot13", "morse code", "morse code alphabet", "sos", "binary", "binary options", "count in binary", "life in binary", "nato", "nato summit", "ukraine in nato", "nato alphabet chart", "ascii", "ascii art", "ascii table", "lorem ipsum", "lorem ipsum meaning", "unix", "unix timestamp", "epoch", "epoch games", "chmod", "chmod 777 meaning", "cron", "cron job", "subnet", "subnet mask", "cidr notation", "em to px", "aspect ratio", "16:9 aspect ratio", "4k", "ppi", "rgb", "color", "color red meaning", "red color", "hsl", "cmyk", "resistor", "resistor color code", "resistor calculator", "random", "password", "strong password", "random string theory", "random date ideas", "red hot chili peppers", "green day", "black and white", "red white and blue", "python 3.12.1", "10.0.0.1/24 router", "1.1.1.1 dns", "the quick brown fox", "hello world", "100 to rgb"];
  for (const q of plain) expect([q, a(q)]).toEqual([q, null]);
});
