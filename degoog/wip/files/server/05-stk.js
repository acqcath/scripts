// ----- server/05-stk.js: stock / index / crypto card data (Round 5 5.1.1, task 85): name -> symbol on this server, Yahoo chart -----
// SNIPPETS.md Round 5 5.1.1 + V5: the words ("apple", "aapl", "dow", "bitcoin") are resolved HERE: company names from
// Nasdaq Trader's symbol directory (every US-listed security, no key, downloaded once and kept a week in the data
// dir), indices and coins from the short lists below. Only the symbol goes to Yahoo's chart JSON (no key, like ESPN).
// Replies cached 60 s while the market trades, 15 min otherwise; the last one stays as the answer (its own time) when
// Yahoo doesn't answer. Every lookup's outcome is counted in WHY.stk (the kill signal: Yahoo failing > 5%).
const SYMDIR = ["https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt", "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt"];
const stkNorm = (s) => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/\.com\b/g, "").replace(/[.'’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// "Apple Inc. - Common Stock", "Ford Motor Company Common Stock", "Coca-Cola Company (The) Common Stock" -> "apple",
// "ford motor", "coca cola"; null for warrants, rights, units, preferreds and notes (never what a search means)
const STK_SKIP = /\b(warrants?|rights?|units?|preferred|depositary shares? representing|notes? due|debentures?|%|subordinated|trust preferred|when issued)\b/i;
export const stkClean = (name) => {
  const n = String(name || "");
  if (STK_SKIP.test(n)) return null;
  const s = n.replace(/\s+-\s+.*$/, "").replace(/\b(common stock|common shares?|ordinary shares?|class [a-z]\b|american depositary shares?|shares of beneficial interest|capital stock)\b.*$/i, "").replace(/\s+new$/i, "").replace(/\(the\)/i, "");
  return stkNorm(s).split(" ").filter((w, i, a) => !(i === a.length - 1 && /^(inc|incorporated|corp|corporation|co|company|ltd|limited|plc|sa|nv|ag|se)$/.test(w)) && !(i === 0 && w === "the")).join(" ").replace(/ (inc|corp|corporation|co|company|ltd|plc)$/, "").trim();
};
// Nasdaq Trader's two pipe files -> { by: Map(clean name -> [rows]), sym: Map(SYMBOL -> row) }, row = [sym, name, exch, etf, clean]
export const stkIndex = (nasdaqTxt, otherTxt = "") => {
  const by = new Map(), sym = new Map();
  const add = (s, name, exch, etf) => {
    if (!s || !name || sym.has(s)) return;
    const c = stkClean(name);
    const row = [s, name, exch, etf, c];
    sym.set(s, row);
    if (!c) return;
    const a = by.get(c); if (a) a.push(row); else by.set(c, [row]);
  };
  for (const l of String(nasdaqTxt).split("\n").slice(1)) {
    const c = l.split("|"); // Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares
    if (c.length < 7 || c[3] === "Y" || /^File Creation/.test(c[0])) continue;
    add(c[0].trim().toUpperCase(), c[1].trim(), "NASDAQ", c[6] === "Y");
  }
  const EX = { A: "NYSE American", N: "NYSE", P: "NYSE Arca", Z: "Cboe", V: "IEX" };
  for (const l of String(otherTxt).split("\n").slice(1)) {
    const c = l.split("|"); // ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol
    if (c.length < 7 || c[6] === "Y" || /^File Creation/.test(c[0])) continue;
    add((c[3] || c[0]).trim().toUpperCase(), c[1].trim(), EX[c[2]] || c[2], c[4] === "Y");
  }
  return { by, sym };
};
// Indices and coins people search by name; their Yahoo symbols
const STK_IDX = [
  [/^(?:the )?(?:dow(?: jones)?(?: industrial average)?|djia)$/, "^DJI", "Dow Jones Industrial Average"],
  [/^(?:s ?(?:and|&) ?p(?: 500)?|sp ?500|spx)$/, "^GSPC", "S&P 500"],
  [/^nasdaq(?: composite)?$/, "^IXIC", "Nasdaq Composite"],
  [/^(?:nasdaq 100|ndx)$/, "^NDX", "Nasdaq 100"],
  [/^russell(?: 2000)?$/, "^RUT", "Russell 2000"],
  [/^(?:vix|volatility index)$/, "^VIX", "CBOE Volatility Index"],
  [/^ftse(?: 100)?$/, "^FTSE", "FTSE 100"],
  [/^nikkei(?: 225)?$/, "^N225", "Nikkei 225"],
  [/^dax$/, "^GDAXI", "DAX"],
];
const STK_COIN = { bitcoin: "BTC", btc: "BTC", ethereum: "ETH", eth: "ETH", ether: "ETH", solana: "SOL", sol: "SOL", dogecoin: "DOGE", doge: "DOGE", xrp: "XRP", ripple: "XRP", cardano: "ADA", ada: "ADA", litecoin: "LTC", ltc: "LTC", bnb: "BNB", tron: "TRX", polkadot: "DOT", chainlink: "LINK", avalanche: "AVAX", shiba: "SHIB", "shiba inu": "SHIB", monero: "XMR", tether: "USDT", usdc: "USDC", toncoin: "TON", stellar: "XLM" };
const COIN_NAME = { BTC: "Bitcoin", ETH: "Ethereum", SOL: "Solana", DOGE: "Dogecoin", XRP: "XRP", ADA: "Cardano", LTC: "Litecoin", BNB: "BNB", TRX: "TRON", DOT: "Polkadot", LINK: "Chainlink", AVAX: "Avalanche", SHIB: "Shiba Inu", XMR: "Monero", USDT: "Tether", USDC: "USD Coin", TON: "Toncoin", XLM: "Stellar" };
// Brands whose listed name differs from what people type
const STK_ALIAS = { google: "GOOGL", facebook: "META", fb: "META", jpmorgan: "JPM", "jp morgan": "JPM", chase: "JPM", disney: "DIS", "walt disney": "DIS", att: "T", "at and t": "T", tsmc: "TSM", "berkshire": "BRK.B", "berkshire hathaway": "BRK.B", "coke": "KO", "home depot": "HD", "bank of america": "BAC", "goldman": "GS", "goldman sachs": "GS", "morgan stanley": "MS", "exxon": "XOM", "exxonmobil": "XOM", "pepsi": "PEP", "pepsico": "PEP", "procter and gamble": "PG", "p and g": "PG", "johnson and johnson": "JNJ", "j and j": "JNJ", "unitedhealth": "UNH", "lilly": "LLY", "eli lilly": "LLY", "spotify": "SPOT", "alibaba": "BABA", "toyota": "TM", "sony": "SONY", "nintendo": "NTDOY", "shopify": "SHOP", "uber": "UBER", "snapchat": "SNAP", "x": null, "twitter": null };
// The words -> { sym (Yahoo), name, exch, kind: "stock" | "index" | "crypto" } or null
export const stkResolve = (idx, words) => {
  const raw = String(words || "").trim().replace(/^\$/, "");
  // Typed in capitals ("NET", "F" alone is too short to tell) or with "$": a ticker was meant
  const caps = /^\$/.test(String(words).trim()) || (/^[A-Z]{2,5}(?:\.[A-Z])?$/.test(raw));
  const w = stkNorm(raw);
  if (!w || w.length > 60) return null;
  for (const [re, sym, name] of STK_IDX) if (re.test(w)) return { sym, name, exch: "Index", kind: "index" };
  const coin = Object.hasOwn(STK_COIN, w) && STK_COIN[w];
  if (coin) return { sym: `${coin}-USD`, name: COIN_NAME[coin] || coin, exch: "", tick: coin, kind: "crypto" };
  if (!idx || !idx.sym) {
    // No symbol file yet: a ticker-looking word still works (Yahoo knows it), names wait for the file
    return /^[A-Za-z]{1,5}(?:\.[A-Za-z])?$/.test(raw) && caps ? { sym: raw.toUpperCase().replace(".", "-"), name: "", exch: "", tick: raw.toUpperCase(), kind: "stock" } : null;
  }
  const yh = (r) => ({ sym: r[0].replace(".", "-"), name: r[1].replace(/\s+-\s+.*$/, "").replace(/\s+(Common Stock|Ordinary Shares|Class [A-Z]\b.*)$/i, "").trim(), exch: r[2], tick: r[0], kind: "stock", etf: !!r[3] });
  const best = (rows) => rows.slice().sort((a, b) => (a[3] - b[3]) || (/class a\b/i.test(b[1]) - /class a\b/i.test(a[1])) || (/common|ordinary/i.test(b[1]) - /common|ordinary/i.test(a[1])) || a[1].length - b[1].length)[0];
  const tick = raw.toUpperCase();
  const asTick = /^[A-Za-z]{1,5}(?:\.[A-Za-z])?$/.test(raw) && idx.sym.get(tick);
  // Typed in capitals or with "$": the ticker first ("NET stock" = Cloudflare, "$F")
  if (asTick && caps) return yh(asTick);
  if (Object.hasOwn(STK_ALIAS, w)) { const r = STK_ALIAS[w] && idx.sym.get(STK_ALIAS[w]); return r ? yh(r) : null; }
  const exact = idx.by.get(w);
  if (exact) return yh(best(exact));
  // The words are the name's first words ("ford" -> Ford Motor, not FORD = Forward Industries; "berkshire hathaway"
  // -> its classes): most common listing wins (stock over ETF, class A, plain common stock, shortest name)
  const pre = [];
  for (const [k, rows] of idx.by) if (k.startsWith(`${w} `)) pre.push(...rows);
  if (pre.length) return yh(best(pre));
  return asTick ? yh(asTick) : null;
};
let SYM = null, _symLoad = null;
const symFile = (i) => `${DIR}/stk-syms-${i}.txt`;
const symLoad = () => _symLoad || (_symLoad = (async () => {
  const txt = ["", ""];
  let fresh = false;
  try { fresh = Date.now() - fs.statSync(symFile(0)).mtimeMs < 7 * 86400000; txt[0] = fs.readFileSync(symFile(0), "utf8"); txt[1] = fs.readFileSync(symFile(1), "utf8"); } catch {}
  if (!fresh || !txt[0]) {
    const r = await Promise.all(SYMDIR.map((u) => net(u, { timeout: 30000, max: 3_000_000, headers: { "User-Agent": UA_BROWSER } })));
    if (r[0].status === 200 && r[0].text.length > 100000 && r[1].status === 200) { r.forEach((x, i) => { txt[i] = x.text; try { fs.writeFileSync(symFile(i), x.text); } catch {} }); why("stksym", "downloaded"); }
    else why("stksym", `download failed (${r.map((x) => x.status).join("/")})`);
  }
  if (txt[0]) SYM = stkIndex(txt[0], txt[1]);
  _symLoad = null;
  return SYM;
})());
if (!process.env.CT_NO_TIMERS) setTimeout(() => symLoad().catch(() => {}), 25000);
const UA_BROWSER = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
// Range chips -> Yahoo range + interval (1D: 5-minute points with pre/post, for the after-hours line)
export const STK_R = { "1d": ["1d", "5m"], "5d": ["5d", "15m"], "1mo": ["1mo", "60m"], "6mo": ["6mo", "1d"], "1y": ["1y", "1d"], "5y": ["5y", "1wk"] };
const thin = (pts, n = 240) => (pts.length <= n ? pts : pts.filter((_, i) => i % Math.ceil(pts.length / n) === 0 || i === pts.length - 1));
// Yahoo's /v8/finance/chart reply -> the card's data. 1D = the last regular session (the day's session, or the last
// one when the market is closed) with its own previous close; other ranges = every point, change from the range start.
export const stkShape = (j, r = "1d", now = Date.now()) => {
  const res = j && j.chart && Array.isArray(j.chart.result) && j.chart.result[0];
  const m = res && res.meta;
  if (!m || !Number.isFinite(m.regularMarketPrice)) return null;
  const ts = res.timestamp || [], q = (res.indicators && res.indicators.quote && res.indicators.quote[0]) || {};
  const all = ts.map((t, i) => ({ t: t * 1000, c: (q.close || [])[i], o: (q.open || [])[i], h: (q.high || [])[i], l: (q.low || [])[i], v: (q.volume || [])[i] })).filter((p) => Number.isFinite(p.c));
  const crypto = m.instrumentType === "CRYPTOCURRENCY";
  const ctp = m.currentTradingPeriod && m.currentTradingPeriod.regular;
  const open = crypto || (ctp && now >= ctp.start * 1000 && now < ctp.end * 1000);
  const out = { cur: m.currency || "", type: crypto ? "crypto" : m.instrumentType === "INDEX" ? "index" : "stock", r, price: m.regularMarketPrice, t: (m.regularMarketTime || 0) * 1000, tz: m.exchangeTimezoneName || "", delay: Number(m.exchangeDataDelayedBy) || 0, open: !!open, name: m.longName || m.shortName || "", w52: Number.isFinite(m.fiftyTwoWeekLow) && Number.isFinite(m.fiftyTwoWeekHigh) ? [m.fiftyTwoWeekLow, m.fiftyTwoWeekHigh] : null };
  if (r !== "1d") {
    out.base = Number.isFinite(m.chartPreviousClose) ? m.chartPreviousClose : all.length ? all[0].c : null;
    out.pts = thin(all).map((p) => [p.t, p.c]);
    return out.pts.length >= 2 && Number.isFinite(out.base) ? out : null;
  }
  // The regular sessions this reply covers (tradingPeriods is [[{start,end}]] or {pre, regular, post} with pre/post)
  const tp = m.tradingPeriods;
  const regs = (Array.isArray(tp) ? tp : tp && tp.regular ? tp.regular : []).flat().filter((x) => x && x.start && x.end).map((x) => [x.start * 1000, x.end * 1000]);
  let sess = crypto ? null : regs.filter(([a, b]) => all.filter((p) => p.t >= a && p.t < b).length >= 2).pop();
  if (!crypto && !sess) return null; // pre-market: the caller asks 5 days for the last session
  const pts = crypto ? all : all.filter((p) => p.t >= sess[0] && p.t < sess[1]);
  if (pts.length < 2) return null;
  // Previous close = the last regular point of an earlier session in this reply (never a pre-market trade), else Yahoo's
  const before = !crypto && all.filter((p) => p.t < sess[0] && regs.some(([a, b]) => b <= sess[0] && p.t >= a && p.t < b)).pop();
  out.prev = before ? before.c : Number.isFinite(m.previousClose) ? m.previousClose : m.chartPreviousClose;
  if (!Number.isFinite(out.prev)) return null;
  // The session's own price (its last regular point, or Yahoo's price when this is today's session)
  const last = pts[pts.length - 1];
  out.price = crypto || !ctp || ctp.start * 1000 <= sess[0] ? m.regularMarketPrice : last.c;
  out.base = out.prev;
  out.pts = thin(pts).map((p) => [p.t, p.c]);
  out.sess = sess;
  out.openPx = pts.find((p) => Number.isFinite(p.o))?.o ?? pts[0].c;
  const hs = pts.map((p) => p.h).filter(Number.isFinite), ls = pts.map((p) => p.l).filter(Number.isFinite);
  out.hi = hs.length ? Math.max(...hs, out.price) : Number(m.regularMarketDayHigh) || null;
  out.lo = ls.length ? Math.min(...ls, out.price) : Number(m.regularMarketDayLow) || null;
  const vol = pts.reduce((s, p) => s + (Number.isFinite(p.v) ? p.v : 0), 0);
  out.vol = crypto ? null : Number(m.regularMarketVolume) || vol || null;
  // After hours / pre-market: only when the market is closed and the last trade outside the session differs
  if (!crypto && !open) {
    const ext = all.filter((p) => p.t >= sess[1]).pop();
    if (ext && Math.abs(ext.c - out.price) >= 0.005) out.ext = { label: ext.t - sess[1] < 5 * 3600000 ? "After hours" : "Pre-market", price: ext.c, t: ext.t };
  }
  return out;
};
const _stk = new Map(), STKN = { ok: 0, all: 0 };
const yahoo = (sym, range, interval, extra = "") => net(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}${extra}`, { timeout: 2500, max: 1_500_000, accept: "application/json", headers: { "User-Agent": UA_BROWSER }, imp: true });
export const stkFor = async (words, r = "1d", now = Date.now()) => {
  const p = String(words || "").trim().slice(0, 60);
  if (!p || !STK_R[r]) return null;
  if (!SYM) await Promise.race([symLoad(), new Promise((res) => setTimeout(res, 1500))]);
  const at = stkResolve(SYM, p);
  if (!at) return why("stk", `not a listed name (ok ${STKN.ok}/${STKN.all})`);
  const key = `${at.sym}|${r}`, hit = _stk.get(key);
  if (hit && now - hit.at < (hit.open ? 60000 : 900000)) return { ...at, ...hit, name: at.name || hit.name };
  STKN.all++;
  let res = await yahoo(at.sym, ...STK_R[r], r === "1d" ? "&includePrePost=true" : "");
  let s = null;
  try { s = res.status === 200 ? stkShape(JSON.parse(res.text), r, now) : null; } catch {}
  // Before the open (no points of today's session yet): the last full session, from 5 days of 5-minute points
  if (!s && r === "1d" && res.status === 200) { res = await yahoo(at.sym, "5d", "5m", "&includePrePost=true"); try { s = res.status === 200 ? stkShape(JSON.parse(res.text), r, now) : null; } catch {} }
  if (s) STKN.ok++;
  why("stk", `${res.status !== 200 ? `Yahoo ${res.status ? `http ${res.status}` : "no answer"}` : s ? "ok" : "reply not understood"} (ok ${STKN.ok}/${STKN.all})`);
  if (s) { const v = { at: now, ...s }; _stk.set(key, v); if (_stk.size > 300) _stk.delete(_stk.keys().next().value); return { ...at, ...v, name: at.name || s.name }; }
  return hit ? { ...at, ...hit, name: at.name || hit.name } : null; // Yahoo down: the last answer, with its own time
};
