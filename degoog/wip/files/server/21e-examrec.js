// ----- server/21e-examrec.js: task 181: record the 122 exam searches' real results on the PC, for task 174 -----
// Task 174 (fold results that break the search, and a second try) can only be judged on real results. The 122 public
// searches of RESEARCH.md "The Exam" (test/fixtures/exam122.txt, built in by build.py as EXAM_TEXT; never Alex's) are asked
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
export let EX_ROWS = exParse(typeof EXAM_TEXT === "string" ? EXAM_TEXT : "");
let EX = null, EX_DIR = "", EX_OPT = {}, EX_RUN = null;
export const _exSet = (o) => { EX_OPT = o || {}; EX_DIR = ""; EX = null; EX_ROWS = exParse(EX_OPT.text || (typeof EXAM_TEXT === "string" ? EXAM_TEXT : "")); }; // tests: text, search, gap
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
