// task 212: how much of Startpage's list is Bing's, and where the engines think we are (server/21f-engsplit.js). FAILS on v454
// (no esRun / probe.m179). Made-up answers; the searches are RESEARCH.md's public exam rows.
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
const S = await import("../files/index.js");

const mk = (n, host, sp, bi) => Array.from({ length: n }, (_, k) => ({ title: `T${k}`, url: `https://${host}${k}.example.com/p`, snippet: "x", ctPos: { ...(sp(k) != null ? { Startpage: sp(k) } : {}), ...(bi(k) != null ? { Bing: bi(k) } : {}) } }));

test("one search's line: Google-only, both, Bing-only, and a page that is Bing's", () => {
  // Startpage lists 0..9; Bing lists 0..5 in the same order, then others
  const rs = [...mk(10, "a", (k) => k, (k) => (k < 6 ? k : null)), ...mk(4, "z", () => null, (k) => 6 + k)];
  expect(S.esRow(5, rs)).toMatchObject({ sp: 10, both: 6, g: 4, b: 4, like: 0 });
  const same = mk(10, "a", (k) => k, (k) => k);
  expect(S.esRow(5, same)).toMatchObject({ sp: 10, both: 10, g: 0, b: 0, like: 1 });
  const rev = mk(10, "a", (k) => k, (k) => 9 - k);
  expect(S.esRow(5, rev).like).toBe(0);
});

test("country and language of what an engine returns", () => {
  expect(S.esLang("the best way to learn and to cook for you")).toBe("en");
  expect(S.esLang("der Hund ist nicht mit dem Mann und die Frau")).toBe("de");
  expect(S.esLang("Тарас Шевченко біографія")).toBe("uk");
  expect(S.esTld("https://www.gov.uk/eta")).toBe("uk");
  expect(S.esTld("https://dhs.gov/x")).toBe("gen");
});

test("probe m179: 106 searches, one at a time, probe-tagged; the feed carries the counts; a restart goes on", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/es-`);
  S._setDegoog({}, dir); S._probeSet({ idle: 0, gap: 0 });
  let live = 0, most = 0, calls = 0;
  const asked = [];
  const search = async (q, tab) => {
    live++; most = Math.max(most, live); calls++;
    try {
      expect([tab, S.probeKind(q)]).toEqual(["web", "probe"]);
      await new Promise((r) => setTimeout(r, 1));
      asked.push(q);
      if (calls === 40) throw new Error("down");
      const city = /pittsburgh/i.test(q) ? " Pittsburgh" : "";
      return { status: 200, j: { results: [
        { title: `the ${q}${city}`, url: "https://a.example.com/1", snippet: "and the rest", ctPos: { Startpage: 0, Bing: 0 } },
        { title: "Zwei", url: "https://b.example.de/2", snippet: "der und die", ctPos: { Startpage: 1 } },
        { title: "Three", url: "https://c.example.com/3", snippet: "x", ctPos: { Bing: 1 } },
      ] } };
    } finally { live--; }
  };
  S._esSet({ search, gap: 0 });
  expect(S.probeStatus().m179).toMatchObject({ st: "run", n: "0/106" });
  await S.esRun(); // one failed ask is tried again at the next wake of this run
  await S.esRun();
  expect(most).toBe(1);
  const m = S.probeStatus().m179;
  expect(m.st).toBe("done"); expect(m.n).toBe("106/106");
  expect(m.sp).toEqual({ searches: 100, top10: 200, g: 100, both: 100, b: 100, like: 0 });
  expect(m.eng.startpage.tld.de).toBe(19); expect(m.eng.bing.tld.de).toBeUndefined();
  expect(m.eng.startpage.lang.de).toBe(19);
  expect(m.eng.startpage.pit).toBe(2); // rows 109 and 111 say Pittsburgh in the search
  expect(S.progStatus(1000).m179).toBeUndefined();
  // restart: nothing asked again
  const n = asked.length; S._esSet({ search, gap: 0 });
  expect(S.probeStatus().m179.st).toBe("done");
  await S.esRun(); expect(asked.length).toBe(n);
});
