// Round 5 stock card (task 85): server symbol lookup + Yahoo chart shape, the card's data
process.env.CT_NO_TIMERS = "1";
import { test, expect } from "bun:test";
import * as A from "../files/answers.js";

// Nasdaq Trader's symbol files (the documented pipe layout), a few rows each
const NASDAQ = ["Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares",
  "AAPL|Apple Inc. - Common Stock|Q|N|N|100|N|N", "APLE|Apple Hospitality REIT, Inc. - Common Shares|Q|N|N|100|N|N",
  "GOOGL|Alphabet Inc. - Class A Common Stock|Q|N|N|100|N|N", "GOOG|Alphabet Inc. - Class C Capital Stock|Q|N|N|100|N|N",
  "AMZN|Amazon.com, Inc. - Common Stock|Q|N|N|100|N|N", "FORD|Forward Industries, Inc. - Common Stock|S|N|N|100|N|N",
  "NFLX|Netflix, Inc. - Common Stock|Q|N|N|100|N|N", "QQQ|Invesco QQQ Trust, Series 1|G|N|N|100|Y|N",
  "ZZZZW|Zed Corp - Warrants|S|N|N|100|N|N", "TEST|Test Co - Common Stock|Q|Y|N|100|N|N",
  "File Creation Time: 1210202620:01|||||||"].join("\n");
const OTHER = ["ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol",
  "F|Ford Motor Company Common Stock|N|F|N|100|N|F", "KO|Coca-Cola Company (The) Common Stock|N|KO|N|100|N|KO",
  "BRK.A|Berkshire Hathaway Inc. Class A|N|BRK.A|N|1|N|BRK.A", "BRK.B|Berkshire Hathaway Inc. Class B|N|BRK.B|N|100|N|BRK.B",
  "NET|Cloudflare, Inc. Class A Common Stock|N|NET|N|100|N|NET", "DIS|Walt Disney Company (The) Common Stock|N|DIS|N|100|N|DIS",
  "File Creation Time: 1210202620:01|||||||"].join("\n");

// A made-up Yahoo /v8/finance/chart reply for 1d with pre/post: session 9:30-16:00 New York (14:30-21:00 UTC) on
// 2026-12-10, a pre-market trade, the session's 5-minute closes 230 -> 232.15, two after-hours trades
const T0 = Date.parse("2026-12-10T14:30:00Z") / 1000, T1 = T0 + 6.5 * 3600;
const yReply = ({ closed = true, ext = 233.1 } = {}) => {
  const ts = [T0 - 1800], close = [229.5], open = [229.5], high = [229.6], low = [229.4], vol = [0];
  for (let i = 0; i < 78; i++) { ts.push(T0 + i * 300); const c = 230 + (2.15 * i) / 77; close.push(Math.round(c * 100) / 100); open.push(i ? close[close.length - 2] : 231.02); high.push(c + 0.3); low.push(c - 0.3); vol.push(500000); }
  if (closed) { ts.push(T1 + 600, T1 + 3600); close.push(232.5, ext); open.push(232.15, 232.5); high.push(232.6, ext); low.push(232.1, 232.4); vol.push(0, 0); }
  return { chart: { result: [{ meta: { currency: "USD", symbol: "AAPL", exchangeName: "NMS", fullExchangeName: "NasdaqGS", instrumentType: "EQUITY", regularMarketPrice: 232.15, regularMarketTime: T1, exchangeTimezoneName: "America/New_York", exchangeDataDelayedBy: 0, regularMarketVolume: 39000000, fiftyTwoWeekHigh: 260.1, fiftyTwoWeekLow: 164.08, longName: "Apple Inc.", previousClose: 229.84, chartPreviousClose: 229.84, currentTradingPeriod: { regular: { start: T0, end: T1 } }, tradingPeriods: { pre: [[{ start: T0 - 19800, end: T0 }]], regular: [[{ start: T0, end: T1 }]], post: [[{ start: T1, end: T1 + 14400 }]] } }, timestamp: ts, indicators: { quote: [{ open, high, low, close, volume: vol }] } }], error: null } };
};

test("stk server: symbol files -> name/ticker lookup (exact name, brand alias, capitals = ticker, first words), indices, coins", async () => {
  const srv = await import("../files/index.js");
  expect(srv.stkClean("Apple Inc. - Common Stock")).toBe("apple");
  expect(srv.stkClean("Coca-Cola Company (The) Common Stock")).toBe("coca cola");
  expect(srv.stkClean("Amazon.com, Inc. - Common Stock")).toBe("amazon");
  expect(srv.stkClean("Zed Corp - Warrants")).toBe(null);
  const idx = srv.stkIndex(NASDAQ, OTHER);
  expect(idx.sym.has("TEST")).toBe(false);
  const R = (w) => { const r = srv.stkResolve(idx, w); return r && `${r.sym}|${r.kind}|${r.exch}`; };
  expect(R("apple")).toBe("AAPL|stock|NASDAQ");
  expect(srv.stkResolve(idx, "apple").name).toBe("Apple Inc.");
  expect(R("aapl")).toBe("AAPL|stock|NASDAQ");
  expect(R("AAPL")).toBe("AAPL|stock|NASDAQ");
  expect(R("$aapl")).toBe("AAPL|stock|NASDAQ");
  expect(R("ford")).toBe("F|stock|NYSE"); // the name, not Forward Industries' ticker
  expect(R("FORD")).toBe("FORD|stock|NASDAQ"); // capitals: the ticker was meant
  expect(R("net")).toBe("NET|stock|NYSE"); // no company named "net": the ticker
  expect(R("NET")).toBe("NET|stock|NYSE");
  expect(R("coca cola")).toBe("KO|stock|NYSE");
  expect(R("coca-cola")).toBe("KO|stock|NYSE");
  expect(R("amazon")).toBe("AMZN|stock|NASDAQ");
  expect(R("alphabet")).toBe("GOOGL|stock|NASDAQ"); // class A
  expect(R("google")).toBe("GOOGL|stock|NASDAQ");
  expect(R("berkshire hathaway")).toBe("BRK-B|stock|NYSE");
  expect(R("disney")).toBe("DIS|stock|NYSE");
  expect(R("netflix")).toBe("NFLX|stock|NASDAQ");
  expect(R("dow jones")).toBe("^DJI|index|Index");
  expect(R("s&p 500")).toBe("^GSPC|index|Index");
  expect(R("nasdaq")).toBe("^IXIC|index|Index");
  expect(R("bitcoin")).toBe("BTC-USD|crypto|");
  expect(R("eth")).toBe("ETH-USD|crypto|");
  expect(R("constructor")).toBe(null);
  expect(R("twitter")).toBe(null);
  expect(R("atlantis widgets")).toBe(null);
  // No symbol file yet: only a ticker typed as one
  expect(srv.stkResolve(null, "AAPL").sym).toBe("AAPL");
  expect(srv.stkResolve(null, "apple")).toBe(null);
});

test("stk server: Yahoo chart -> session, previous close (never a pre-market trade), after hours, ranges", async () => {
  const srv = await import("../files/index.js");
  const closedAt = (T1 + 7200) * 1000;
  const s = srv.stkShape(yReply(), "1d", closedAt);
  expect(s).toMatchObject({ cur: "USD", type: "stock", price: 232.15, prev: 229.84, open: false, name: "Apple Inc.", w52: [164.08, 260.1], vol: 39000000, tz: "America/New_York" });
  expect(s.openPx).toBe(231.02);
  expect(s.pts.length).toBe(78);
  expect(s.sess).toEqual([T0 * 1000, T1 * 1000]);
  expect(s.ext).toMatchObject({ label: "After hours", price: 233.1 });
  // Same after-hours price as the close: no line
  expect(srv.stkShape(yReply({ ext: 232.15 }), "1d", closedAt).ext).toBe(undefined);
  // Trading: open, no after-hours
  const o = srv.stkShape(yReply({ closed: false }), "1d", (T0 + 3600) * 1000);
  expect(o.open).toBe(true); expect(o.ext).toBe(undefined);
  // Other ranges: every point, change from the range's start
  const j = yReply({ closed: false }); j.chart.result[0].meta.chartPreviousClose = 200;
  const r5 = srv.stkShape(j, "5d", closedAt);
  expect(r5.base).toBe(200); expect(r5.pts.length).toBe(79);
  expect(srv.stkShape({}, "1d")).toBe(null);
  expect(srv.stkShape({ chart: { result: [{ meta: { regularMarketPrice: 1 }, timestamp: [], indicators: { quote: [{}] } }] } }, "1d")).toBe(null);
});

test("stk card data: which searches, price/change/meta lines, facts, 52-week bar, ranges", async () => {
  const Q = (q) => (A.stkQuery(q) || {}).p || null;
  expect(Q("$aapl")).toBe("$AAPL");
  expect(Q("apple stock")).toBe("apple");
  expect(Q("AAPL stock price")).toBe("AAPL");
  expect(Q("tesla share price")).toBe("tesla");
  expect(Q("stock price of nvidia")).toBe("nvidia");
  expect(Q("mcdonald's stock")).toBe("mcdonald's");
  expect(Q("dow jones")).toBe("dow jones");
  expect(Q("s&p 500 today")).toBe("s&p 500");
  expect(Q("nasdaq")).toBe("nasdaq");
  expect(Q("bitcoin price")).toBe("bitcoin");
  expect(Q("eth usd")).toBe("eth");
  for (const q of ["bitcoin", "apple", "best stocks", "penny stock", "how to buy apple stock", "apple stocks to buy now", "should i buy tesla stock", "stock market", "ai stock", "apple pie recipe"]) expect(Q(q)).toBe(null);
  const srv = await import("../files/index.js");
  const closedAt = (T1 + 7200) * 1000;
  const s = { sym: "AAPL", tick: "AAPL", exch: "NASDAQ", kind: "stock", at: closedAt, ...srv.stkShape(yReply(), "1d", closedAt), name: "Apple Inc." };
  const a = A.stkAnswer(s, { now: closedAt + 1000 });
  expect(a).toMatchObject({ kind: "stk", label: "Apple Inc.", sub: "AAPL · NASDAQ", src: "Yahoo Finance", value: "232.15", cur: "USD", chg: "▲ 2.31 (1.01%)", dir: "up", when: "today", r: "1d" });
  expect(a.meta).toBe("At close: Dec 10, 4:00 PM EST · After hours 233.10 ▲ 0.95 (0.41%)");
  expect(a.chart).toMatchObject({ base: 229.84, prev: true, x0: T0 * 1000, x1: T1 * 1000 });
  expect(a.facts.map((f) => f[0])).toEqual(["Open", "High", "Low", "Volume"]); // task 349: on 1D the chart's dashed line says Prev close
  expect(a.facts[3][1]).toBe("39.00M");
  expect(a.w52).toMatchObject({ lo: "164.08", hi: "260.10" });
  expect(a.w52.at).toBeGreaterThan(0.6); expect(a.w52.at).toBeLessThan(0.75);
  expect(a.copy).toBe("AAPL 232.15 USD");
  // A range chip: that range's change, no previous-close line
  const rs = { price: 232.15, base: 250, pts: [[1, 250], [2, 240], [3, 232.15]] };
  const b = A.stkAnswer(s, { r: "1mo", rs, now: closedAt });
  expect(b).toMatchObject({ chg: "▼ 17.85 (7.14%)", dir: "down", when: "past month" });
  expect(b.chart.prev).toBe(false);
  // Delayed source and old answers say so; crypto shows the coin, no "at close"
  // task 155: no price time from the source = said so, never the time it was fetched
  expect(A.stkAnswer({ ...s, t: 0, sess: null, at: closedAt }, { now: closedAt }).meta).toContain("Price time unknown");
  expect(A.stkAnswer({ ...s, delay: 15 }, { now: closedAt }).src).toBe("Delayed 15 min");
  expect(A.stkAnswer(s, { now: closedAt + 2 * 3600000 }).src).toMatch(/^Yahoo Finance · as of /);
  const c = A.stkAnswer({ ...s, kind: "crypto", type: "crypto", tick: "BTC", name: "Bitcoin", ext: null, vol: null }, { now: closedAt });
  expect(c.sub).toBe("BTC"); expect(c.meta).toMatch(/^As of /); expect(c.chart.prev).toBe(false);
  expect(A.stkNum(0.00002345)).toBe("0.00002345"); expect(A.stkNum(41234.5)).toBe("41,234.50"); expect(A.stkVol(1.2e9)).toBe("1.20B");
  expect(A.stkAnswer(null)).toBe(null);
});
