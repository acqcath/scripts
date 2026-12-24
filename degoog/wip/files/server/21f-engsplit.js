// ----- server/21f-engsplit.js: task 212: how much of Startpage's list is Bing's, and where the engines think we are -----
// Two unknowns, measured on public exam searches only (RESEARCH.md "The Exam"; never Alex's), asked like the exam recorder
// (21e-examrec.js): through degoog's /api/search, one at a time, only while idle (prIdle), PROBE_GAP apart, probeMark-tagged.
// (1) rows 1-100: Startpage's top 10 (ctPos key /startpage/) against our Bing engine's list (ctPos key /bing/). Per search:
//     g = Startpage's top-10 results Bing does not list at all (Google-only), both = Bing lists it too, b = Bing's top 10
//     that Startpage does not list (Bing-only), like = 1 when 8+ of Startpage's top 10 are Bing's AND the shared ones come in
//     Bing's order (a page that is mostly Bing's). Finding only, no fix: our code still treats every Startpage position as Google's.
// (2) rows 61-73 (official pages) and 107-112 (language, place, local): per engine, the top 10's country (address ending) and
//     language (stop words of title + snippet; Cyrillic/Ukrainian letters), and the Pittsburgh rows' hits on "Pittsburgh".
// Kept in engsplit.json in the plugin folder after every row. Feed: probe.m179 = {st, n: "done/of", sp, eng: {startpage, bing}}.
const ES_V = 1, ES_TRIES = 3;
const ES_ROWS = () => EX_ROWS.filter((r) => r.i <= 100 || (r.i >= 107 && r.i <= 112));
const ES_ENG = { startpage: /startpage/i, bing: /bing/i };
const ES_WORDS = {
  en: "the and of to in is for with on that this are you", de: "der die das und ist nicht mit für ein von den",
  fr: "le la les et est des une pour dans que pas sur", es: "el los las y es una para con que por del",
  pt: "o os as e é uma para com que não do da", it: "il lo gli e è una per con che non del della", nl: "de het een en is van voor met niet op",
};
export const esLang = (txt) => {
  const s = String(txt || "").toLowerCase();
  if (/[іїєґ]/.test(s)) return "uk";
  const cy = (s.match(/[Ѐ-ӿ]/g) || []).length;
  if (cy > 3) return "ru";
  if (/[぀-ヿ一-鿿]/.test(s)) return "cjk";
  const w = s.match(/[\p{L}']+/gu) || [];
  let best = "", n = 1;
  for (const [l, list] of Object.entries(ES_WORDS)) { const set = new Set(list.split(" ")); const c = w.filter((x) => set.has(x)).length; if (c > n) { n = c; best = l; } }
  return best || "?";
};
const esKey = (u) => { try { const x = new URL(u); return `${x.hostname.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}`.toLowerCase(); } catch { return String(u || "").toLowerCase(); } };
export const esTld = (u) => { try { const h = new URL(u).hostname.split("."); const t = h[h.length - 1]; return /^[a-z]{2}$/.test(t) ? t : "gen"; } catch { return "?"; } };
const esPos = (r, re) => { const p = r && r.ctPos; let b = null; if (p) for (const k in p) if (re.test(k) && !/image|news|video/i.test(k) && typeof p[k] === "number" && (b == null || p[k] < b)) b = p[k]; return b; };
const esList = (rs, re) => rs.map((r) => [esPos(r, re), r]).filter((x) => x[0] != null).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
// one search's answer -> its saved line
export const esRow = (i, rs) => {
  const sp = esList(rs, ES_ENG.startpage), bi = esList(rs, ES_ENG.bing), out = { i };
  if (i <= 100) {
    const top = sp.slice(0, 10), bk = bi.map((r) => esKey(r.url)), sset = new Set(sp.map((r) => esKey(r.url)));
    const shared = top.map((r) => bk.indexOf(esKey(r.url))).filter((x) => x >= 0);
    out.sp = top.length; out.both = shared.length; out.g = top.length - shared.length;
    out.b = bi.slice(0, 10).filter((r) => !sset.has(esKey(r.url))).length;
    out.like = top.length >= 8 && shared.length >= 8 && shared.every((x, k) => !k || x > shared[k - 1]) ? 1 : 0;
  }
  if (i >= 61 && i <= 73 || i >= 107) {
    out.eng = {};
    for (const [name, l] of [["startpage", sp], ["bing", bi]]) {
      const top = l.slice(0, 10), tld = {}, lang = {};
      let pit = 0;
      for (const r of top) {
        const t = esTld(r.url), g = esLang(`${stripT(r.title)} ${stripT(r.snippet)}`);
        tld[t] = (tld[t] || 0) + 1; lang[g] = (lang[g] || 0) + 1;
        if (/pittsburgh/i.test(`${stripT(r.title)} ${stripT(r.snippet)} ${r.url}`)) pit++;
      }
      out.eng[name] = { n: top.length, tld, lang, pit };
    }
  }
  return out;
};
let ES = null, ES_DIR = "", ES_OPT = {}, ES_RUN = null;
export const _esSet = (o) => { ES_OPT = o || {}; ES_DIR = ""; ES = null; };
const esFile = () => `${DIR}/engsplit.json`;
const esLoad = () => {
  if (ES && ES_DIR === DIR) return ES;
  ES_DIR = DIR; ES = { v: ES_V, rows: {}, tries: {}, err: "" };
  try { const j = JSON.parse(fs.readFileSync(esFile(), "utf8")); if (j && j.v === ES_V && j.rows) ES = { ...ES, ...j }; } catch {}
  return ES;
};
const esSave = () => { try { fs.writeFileSync(`${esFile()}.tmp`, JSON.stringify(ES)); fs.renameSync(`${esFile()}.tmp`, esFile()); } catch {} };
const esLeft = () => { esLoad(); return ES_ROWS().filter((r) => !ES.rows[r.i] && (ES.tries[r.i] || 0) < ES_TRIES); };
export const esRun = async () => {
  esLoad();
  let down = 0;
  for (const row of esLeft()) {
    try {
      while (!prIdle()) await prSleep(15000);
      probeMark(row.q);
      const got = await (ES_OPT.search || measSearch)(row.q, "web"), l = got && got.status === 200 && got.j && got.j.results;
      if (!Array.isArray(l)) throw new Error(`search answered ${got ? got.status : 0}`);
      ES.rows[row.i] = esRow(row.i, l); delete ES.tries[row.i]; down = 0; ES.err = "";
    } catch (e) {
      ES.tries[row.i] = (ES.tries[row.i] || 0) + 1;
      ES.err = `${row.i}: ${String((e && e.message) || e).slice(0, 80)}`;
      if (++down >= 3) { for (const r of ES_ROWS()) if (!ES.rows[r.i]) delete ES.tries[r.i]; esSave(); return; }
    }
    esSave();
    await prSleep(ES_OPT.gap ?? PROBE_GAP);
  }
};
export const esKick = () => (ES_RUN ||= esRun().catch((e) => { if (ES) ES.err = String((e && e.message) || e).slice(0, 80); }).finally(() => { ES_RUN = null; }));
export const esProg = () => { esLoad(); const left = esLeft().length, n = ES_ROWS().length; return left ? [n - left, n] : [0, 0]; };
export const esStatus = () => {
  esLoad();
  const rows = Object.values(ES.rows), n = ES_ROWS().length, sp = { searches: 0, top10: 0, g: 0, both: 0, b: 0, like: 0 }, eng = {};
  for (const r of rows) {
    if (r.sp !== undefined) { sp.searches++; sp.top10 += r.sp; sp.g += r.g; sp.both += r.both; sp.b += r.b; sp.like += r.like; }
    for (const [k, x] of Object.entries(r.eng || {})) {
      const e = (eng[k] ||= { n: 0, tld: {}, lang: {}, pit: 0 });
      e.n += x.n; e.pit += x.pit;
      for (const [t, c] of Object.entries(x.tld)) e.tld[t] = (e.tld[t] || 0) + c;
      for (const [t, c] of Object.entries(x.lang)) e.lang[t] = (e.lang[t] || 0) + c;
    }
  }
  return { st: esLeft().length ? "run" : "done", n: `${rows.length}/${n}`, sp, eng, ...(ES.err ? { err: ES.err } : {}) };
};
