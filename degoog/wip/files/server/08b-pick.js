// ----- server/08b-pick.js: the pill you type in (task 373): which pill, or which search, the typed words mean -----
// Task 373 (report 1798734236603: "a first pill where i can type anything and ai will try to decipher which pill i most
// likely want or do a diff search entirely"). The page sends the search, what was typed and the pills on screen; the PC's
// own model (Basalt, first in our line) answers with a pill's number or the search meant, written out in full. Nothing
// else is shown. No answer in PICK_MS (busy, slow, paused for a game, down) = {k: "add"}: the page adds the words to the
// search, as task 370 did. Nothing is kept: the words live only for this ask.
export const PICK_MS = 700;
const PICK = { ms: [], n: 0, pill: 0, q: 0, add: 0 };
const NL = String.fromCharCode(10);
export const pickPrompt = (q, t, pills) => [{ role: "user", content: [
  `A person searched: "${q}".`,
  pills.length ? ["Under the search are buttons:", ...pills.map((p, i) => `${i + 1}. ${p[0]}`)].join(NL) : "There are no buttons under the search.",
  `They typed this in a box next to the buttons: "${t}"`,
  "",
  "Pick one:",
  ...(pills.length ? ["A) If what they typed names, describes or misspells one of the buttons, reply with that button's number only."] : []),
  `${pills.length ? "B) Else, if" : "A) If"} the typed words ask about something that is not ${q} (a question or a search of their own), reply with a new search made of the typed words alone, every spelling mistake fixed.`,
  `${pills.length ? "C" : "B"}) Else (the typed words narrow "${q}" down), reply with "${q}" and their words as one search, every spelling mistake fixed.`,
  "Reply with the number or the search only, nothing else.",
].join(NL) }];
// word sets, so "Mercury  planet" = "mercury planet" and "planets" = "planet"
const pickWs = (s) => [...new Set(String(s || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => w.replace(/(?<=\p{L}{3})s$/u, "")))].sort().join(" ");
// the model's words -> {k: "p", i} (0-based) | {k: "q", q} | null (nothing usable). A search that is a pill's own words,
// its search, or this search with them is that pill.
export const pickParse = (txt, q, t, pills) => {
  let s = String(txt || "").split(NL).map((x) => x.trim()).find(Boolean) || "";
  s = s.replace(/[*_`]+/g, "").replace(/^(?:[a-c]\)\s*)?(?:(?:new )?search|button|answer)?\s*:?\s*/i, "").replace(/^["'“‘]+|["'”’.]+$/g, "").trim();
  const n = /^#?(\d{1,2})$/.exec(s);
  if (n) { const i = Number(n[1]) - 1; return i >= 0 && i < pills.length ? { k: "p", i } : null; }
  if (!s || s.length > 200 || /[<>{}]/.test(s)) return null;
  const w = pickWs(s);
  const i = pills.findIndex((p) => w === pickWs(p[1]) || w === pickWs(p[0]) || w === pickWs(`${q} ${p[0]}`));
  return i >= 0 ? { k: "p", i } : { k: "q", q: s };
};
// -> {k, i?, q?, ms}; never waits more than PICK_MS for the model
export const pickAsk = async (q, t, pills) => {
  const t0 = Date.now();
  let timer;
  const slow = new Promise((r) => { timer = setTimeout(() => r(null), PICK_MS); });
  const txt = await Promise.race([visChat(pickPrompt(q, t, pills), 40, PICK_MS, null, -1).catch(() => null), slow]);
  clearTimeout(timer);
  const out = { ...(pickParse(txt, q, t, pills) || { k: "add" }), ms: Date.now() - t0 };
  PICK.n++; PICK[out.k === "p" ? "pill" : out.k]++; PICK.ms.push(out.ms); if (PICK.ms.length > 200) PICK.ms.shift();
  return out;
};
const pickPct = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
// feed status `pick`: asks, outcomes and the wait [p50, p90] ms
export const pickStatus = () => ({ n: PICK.n, pill: PICK.pill, q: PICK.q, add: PICK.add, ms: [pickPct(PICK.ms, 0.5), pickPct(PICK.ms, 0.9)] });
export const _pickReset = () => { PICK.ms = []; PICK.n = PICK.pill = PICK.q = PICK.add = 0; }; // tests
