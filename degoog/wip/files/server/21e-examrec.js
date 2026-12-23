// ----- server/21e-examrec.js: task 181: record the 122 exam searches' real results on the PC, for task 174 -----
// Task 174 (fold results that break the search, and a second try) can only be judged on real results. The 122 public
// searches of RESEARCH.md "The Exam" (test/fixtures/exam122.txt, copied below as EXAM_TEXT and held to it by the test; never Alex's) are asked
// like task 170's card exam (21d-exam.js): through degoog's own /api/search, one at a time (never two asks at once to an
// engine), only while degoog is idle (prIdle), PROBE_GAP (90 s) apart, each tagged by probeMark (never counted in the real
// searches' numbers, never recorded or personalized). It rides the eval's wakes after the card exam (16-probe probeKick).
// Per row it keeps the results in the order the page gets them: t title, u address, s snippet, e engines, g Google's
// position (1 = first; null = Google didn't have it). need = what the search insists on, by plain code (quoted phrases,
// versions and code-like words; else its longest word: the rare one); miss = the needed things no result holds. A row
// with a miss gets the ONE extra ask task 174 describes, on the same engines: phrase loosened, a hyphenated code split,
// question words dropped, else the missing word forced (in quotes); kept as two = {q, why, rs}.
// Kept in exam-rec.json in the plugin folder, saved after every row, so a restart goes on at the next unsaved row; a row
// that failed EX_TRIES times is given up; three failures in a row = the search is down: on at the next wake.
// Read on the PC with `python3 examrec.py` in degoog/wip. Feed: probe.m174 = {st: "run" | "done", n: rows saved, of: 122}.
const EX_V = 1, EX_TRIES = 3;
export const exParse = (t) => String(t || "").split("\n").map((l) => l.trim().match(/^(\d+)\.\s+(.*)$/)).filter(Boolean).map((m) => {
  const [q, must = "", not = ""] = m[2].split("|").map((x) => x.trim());
  return { i: Number(m[1]), q, must, not };
});
// the rows of test/fixtures/exam122.txt, word for word (test/examrec.test.js holds both to RESEARCH.md)
const EXAM_TEXT = `
1. broad beans eleonora tamar organics | eleonora
2. raspberry pi 5 "undervoltage detected" nvme | undervoltage
3. "i luv argu" | i luv argu / says none
4. "the mitochondria is the powerhouse of the cell" origin | powerhouse of the cell
5. AR05CA-LF datasheet | AR05CA
6. MS3015S20-27SZ connector | 20-27SZ
7. 3c0614109aj abs module | 3c0614109aj
8. LM317T pinout | LM317T
9. 0x80070057 windows update | 0x80070057
10. TypeError: 'NoneType' object is not subscriptable json.loads | NoneType, subscriptable
11. ERESOLVE unable to resolve dependency tree npm | ERESOLVE
12. WH-1000XM5 replacement ear pads | XM5
13. Cardone 22242 | 22242
14. RFC 9110 section 15.5 | 9110
15. F# pattern matching | F#
16. what does ?? mean in javascript | nullish
17. => meaning php | arrow
18. -webkit-overflow-scrolling | overflow-scrolling
19. C++ std::span vs string_view | span
20. .NET 9 breaking changes | .NET 9
21. c# record vs class | record
22. git rebase --onto example | onto
23. headphones -bluetooth | headphones | bluetooth
24. python pdf library -pypdf | pdf | pypdf
25. hourglass brunette -Kardashian | | Kardashian
26. Oracle APEX -salesforce | APEX | salesforce
27. jaguar -car -cars | jaguar | car
28. headphones without bluetooth | wired
29. chocolate cake no eggs no dairy | egg-free or vegan
30. laptop without touchscreen | non-touch
31. phone without camera | no camera
32. pasta sauce no tomato | no tomato
33. running shoes not nike | | nike
34. python 3.13 asyncio changes | 3.13 | python 2
35. AngularJS $scope digest | AngularJS
36. postgres 13 merge statement | 15
37. ubuntu 22.04 netplan static ip | 22.04
38. bank holidays 2027 uk | 2027
39. best laptop 2026 under $800 32gb ram | 32gb
40. tire pressure 700x28c 160 lb | 28
41. macos 26 disable spotlight | 26
42. iphone 13 mini battery replacement cost | 13 mini
43. minecraft 1.8.9 optifine | 1.8.9
44. minimum wage pennsylvania 2026 | 2026
45. usb-c hub with ethernet under $30 | ethernet
46. men's boots size 14 wide | 14
47. GraphQL | GraphQL | graphical
48. Swift closures | Swift language
49. Gatsby image plugin | gatsbyjs
50. Rust tutorial | rust-lang | rust game
51. Actor Model | concurrency
52. mercury thermostat disposal | mercury
53. python bite treatment | snake
54. java island volcano | indonesia
55. SAGE anti-aging conference | SAGE
56. crane migration nebraska | bird
57. apple pruning winter | tree
58. bass tuning drop d | guitar
59. turkey brine time | cook
60. delta plumbing cartridge | faucet
61. uk eta application | gov.uk first
62. esta application | dhs.gov first
63. tap air portugal customer service number | flytap.com first
64. download vlc | videolan.org first
65. download firefox | mozilla.org first
66. irs refund status | irs.gov first
67. pennsylvania drivers license renewal | pa.gov first
68. canada eta | canada.ca first
69. usps change of address | usps.com first
70. amazon customer service number | amazon first
71. obs studio download | obsproject.com first
72. ticketmaster support | ticketmaster first
73. passport renewal online | travel.state.gov first
74. how to descale a keurig | steps
75. wool vs down comforter | compares both
76. is a standing desk worth it | experience
77. buy cast iron skillet 12 inch | shop | encyclopedia
78. best air purifier for pets | tested review
79. why is the sky blue | explanation
80. tailscale vs zerotier self-hosted controller | both
81. reddit best budget earbuds | reddit
82. pittsburgh pierogi restaurants | restaurants
83. chicken tikka masala recipe | recipe
84. Volvo XC60 | volvocars first
85. Why do wider tires have better grip? | wider tires
86. Why do they keep making cpu transistors smaller? | transistors
87. postgres documentation json functions | current docs
88. ad blocker | uBlock Origin
89. book about a soldier from the planet golden | Armor
90. Eat fat, get thin book 1950s | Eat Fat and Grow Slim
91. sun went around the Earth Wittgenstein | Wittgenstein
92. movie where a man relives the same day fighting aliens | Edge of Tomorrow
93. song that goes na na na hey hey goodbye | Steam
94. short story house runs itself after nuclear war | There Will Come Soft Rains
95. painting of melting clocks | Persistence of Memory
96. that puzzle game with portals and an evil ai | Portal
97. runningshoes for flat feet | running shoes
98. kiln themocouple degradation | thermocouple
99. restraunt depot membership | Restaurant Depot
100. recieve package tracking | receive
101. boilingpoint of water | boiling point
102. Ja'marr Chase stats | Ja'marr
103. export dia word | Dia diagram
104. widgetframer | widgetframer
105. stickynotes windows export | sticky notes
106. definately vs definitely | definitely
107. Taras Shevchenko biography ukrainian | Ukrainian page
108. brave forum | English page
109. population of pittsburgh | Pittsburgh
110. pharmacy open now 15213 | Pittsburgh
111. weather tomorrow pittsburgh | Pittsburgh
112. currency of colombia | peso
113. stifado site:tbray.org | tbray.org only
114. site:docs.python.org asyncio taskgroup | docs.python.org only
115. marginalia search engine blog | marginalia.nu
116. gopher protocol servers still running | gopher
117. 1998 geocities archive neighborhoods | geocities
118. did Maria von Trapp remarry after Georg died | no
119. what happened to Dave Barry humorist | alive, writer
120. can dogs eat grapes | no
121. is the great wall visible from space | no
122. michael jordan statistician berkeley | professor | basketball
`;
export let EX_ROWS = exParse(EXAM_TEXT);
let EX = null, EX_DIR = "", EX_OPT = {}, EX_RUN = null;
export const _exSet = (o) => { EX_OPT = o || {}; EX_DIR = ""; EX = null; EX_ROWS = exParse(EX_OPT.text || EXAM_TEXT); }; // tests: text, search, gap
const exFile = () => `${DIR}/exam-rec.json`;
const exNew = () => ({ v: EX_V, rows: {}, tries: {}, err: "" });
const exLoad = () => {
  if (EX && EX_DIR === DIR) return EX;
  EX_DIR = DIR; EX = exNew();
  try { const j = JSON.parse(fs.readFileSync(exFile(), "utf8")); if (j && j.v === EX_V && j.rows) EX = { ...EX, ...j }; } catch {}
  return EX;
};
const exSave = () => { try { fs.writeFileSync(`${exFile()}.tmp`, JSON.stringify(EX)); fs.renameSync(`${exFile()}.tmp`, exFile()); } catch {} };
const exLeft = () => { exLoad(); return EX_ROWS.filter((r) => !EX.rows[r.i] && (EX.tries[r.i] || 0) < EX_TRIES); };

const EX_PLAIN = new Set("without within between through before during against should around really versus".split(" "));
// what the search insists on: its quoted phrases, versions and code-like words, else its longest word (6+ letters)
export const exNeed = (q) => {
  const s = String(q || ""), low = txtFold(s), joined = low.replace(/(\d)[-\/](?=\d)/g, "$1"); // "S20-27SZ" is one token: s2027sz
  const ph = [...s.matchAll(/(?:^|[^-\w])"([^"]+)"/g)].map((m) => txtFold(m[1]).trim()).filter(Boolean);
  const ws = relWords(s).filter((w) => (low.includes(w) || joined.includes(w)) && !ph.some((p) => p.includes(w)));
  const code = ws.filter((w) => /\d|[#+]|^\./.test(w));
  if (ph.length || code.length) return [...ph.map((p) => `"${p}"`), ...code];
  const rare = ws.filter((w) => /^\p{L}{6,}$/u.test(w) && !EX_PLAIN.has(w)).sort((a, b) => b.length - a.length)[0];
  return rare ? [rare] : [];
};
const exText = (r) => `${r.t} ${r.u} ${r.s}`;
export const exHolds = (need, r) => {
  const t = exText(r);
  if (need.startsWith('"')) return txtFold(t).replace(/\s+/g, " ").includes(need.slice(1, -1).replace(/\s+/g, " "));
  return matchShare([need], t) > 0;
};
export const exMiss = (need, rs) => need.filter((n) => !rs.some((r) => exHolds(n, r)));
// the one change that fits the first thing no result holds; a word is changed whole, as typed (the space-separated word
// holding it: "-webkit-overflow-scrolling" is forced as one)
export const exTwo = (q, miss) => {
  const s = String(q || ""), m = miss[0];
  if (!m) return null;
  if (m.startsWith('"')) return { q: s.replace(/"/g, "").replace(/\s+/g, " ").trim(), why: "phrase loosened" };
  const ws = s.split(/\s+/), k = ws.findIndex((w) => !/^-\p{L}[\p{L}\p{N}]*$/u.test(w) && txtFold(w).replace(/(\d)[-\/](?=\d)/g, "$1").includes(m));
  if (k < 0) return null;
  const w = ws[k], put = (x) => ws.map((y, i) => (i === k ? x : y)).join(" ");
  if (/\d/.test(m) && /\w-\w/.test(w)) return { q: put(w.replace(/(\w)-(?=\w)/g, "$1 ")), why: "split" };
  const rq = relaxQ(s);
  if (rq) return { q: rq, why: "question words dropped" };
  return w.includes('"') ? null : { q: put(`"${w}"`), why: "word forced" };
};
const exRs = (l) => l.map((r) => {
  const pos = Object.entries((r && r.ctPos) || {}).filter(([k, v]) => GOOGLE.test(k) && typeof v === "number").map(([, v]) => v);
  const e = Array.isArray(r.sources) && r.sources.length ? r.sources : r.source ? [r.source] : [];
  return { t: stripT(r.title).slice(0, 200), u: String(r.url || "").slice(0, 300), s: stripT(r.snippet).slice(0, 400), e: e.map((x) => String(x).slice(0, 24)), g: pos.length ? Math.min(...pos) + 1 : null };
});
const exAsk = async (q) => {
  while (!prIdle()) await prSleep(15000);
  probeMark(q);
  const got = await (EX_OPT.search || measSearch)(q, "web"), l = got && got.status === 200 && got.j && got.j.results;
  if (!Array.isArray(l)) throw new Error(`search answered ${got ? got.status : 0}`);
  return exRs(l);
};
const exGap = () => prSleep(EX_OPT.gap ?? PROBE_GAP);
const exOne = async (row) => {
  const rs = await exAsk(row.q), need = exNeed(row.q), miss = exMiss(need, rs), out = { q: row.q, at: Date.now(), rs, need, miss };
  const two = miss.length ? exTwo(row.q, miss) : null;
  if (two) { await exGap(); out.two = { ...two, rs: await exAsk(two.q) }; }
  return out;
};
export const exRun = async () => {
  exLoad();
  let down = 0;
  for (const row of exLeft()) {
    try { EX.rows[row.i] = await exOne(row); delete EX.tries[row.i]; down = 0; EX.err = ""; } catch (e) {
      EX.tries[row.i] = (EX.tries[row.i] || 0) + 1;
      EX.err = `${row.i}: ${String((e && e.message) || e).slice(0, 80)}`;
      if (++down >= 3) { for (const r of EX_ROWS) if (!EX.rows[r.i]) delete EX.tries[r.i]; exSave(); return; } // the search is down: on at the next wake
    }
    exSave();
    await exGap();
  }
};
export const exKick = () => (EX_RUN ||= exRun().catch((e) => { if (EX) EX.err = String((e && e.message) || e).slice(0, 80); }).finally(() => { EX_RUN = null; }));
export const exProg = () => { exLoad(); const left = exLeft().length; return left ? [EX_ROWS.length - left, EX_ROWS.length] : [0, 0]; };
export const exStatus = () => {
  exLoad();
  const n = EX_ROWS.filter((r) => EX.rows[r.i]).length, gave = EX_ROWS.length - n - exLeft().length;
  return { st: exLeft().length ? "run" : "done", n, of: EX_ROWS.length, ...(gave ? { gave } : {}), ...(EX.err ? { err: EX.err } : {}) };
};
