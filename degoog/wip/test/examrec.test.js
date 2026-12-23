// task 181: the 122 exam searches recorded on the PC for task 174 (server/21e-examrec.js). FAILS on v429 (no fixture, no
// exRun / probe.m174). Made-up engines; the searches are RESEARCH.md's public exam rows.
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
const S = await import("../files/index.js");
const FIX = fs.readFileSync(new URL("./fixtures/exam122.txt", import.meta.url), "utf8");
const RES = fs.readFileSync(new URL("../RESEARCH.md", import.meta.url), "utf8");

test("the fixture is RESEARCH.md's 122 exam rows word for word, and the plugin is built with it", () => {
  const sec = RES.slice(RES.indexOf("## The Exam")).split("\n").filter((l) => /^\d+\. /.test(l));
  const fix = FIX.split("\n").filter((l) => /^\d+\. /.test(l));
  expect(fix).toEqual(sec);
  const rows = S.exParse(FIX);
  expect(rows.map((r) => r.i)).toEqual(Array.from({ length: 122 }, (_, i) => i + 1));
  expect(rows[24]).toEqual({ i: 25, q: "hourglass brunette -Kardashian", must: "", not: "Kardashian" });
  expect(rows[1]).toEqual({ i: 2, q: 'raspberry pi 5 "undervoltage detected" nvme', must: "undervoltage", not: "" });
  S._exSet({});
  expect(S.EX_ROWS).toEqual(rows);
});

test("what a search insists on, and the one extra ask", () => {
  expect(S.exNeed('raspberry pi 5 "undervoltage detected" nvme')).toEqual(['"undervoltage detected"']);
  expect(S.exNeed("python 3.13 asyncio changes")).toEqual(["3.13"]);
  expect(S.exNeed("broad beans eleonora tamar organics")).toEqual(["eleonora"]);
  expect(S.exTwo('raspberry pi 5 "undervoltage detected" nvme', ['"undervoltage detected"'])).toEqual({ q: "raspberry pi 5 undervoltage detected nvme", why: "phrase loosened" });
  expect(S.exTwo("AR05CA-LF datasheet", ["ar05ca-lf"])).toEqual({ q: "AR05CA LF datasheet", why: "split" });
  expect(S.exTwo("MS3015S20-27SZ connector", S.exNeed("MS3015S20-27SZ connector"))).toEqual({ q: "MS3015S20 27SZ connector", why: "split" });
  expect(S.exTwo("-webkit-overflow-scrolling", ["scrolling"])).toEqual({ q: '"-webkit-overflow-scrolling"', why: "word forced" });
  expect(S.exNeed("phone without camera")).toEqual(["camera"]);
  expect(S.exTwo("why is the sky blue", ["sky"]).why).toBe("question words dropped");
  expect(S.exTwo("broad beans eleonora tamar organics", ["eleonora"])).toEqual({ q: 'broad beans "eleonora" tamar organics', why: "word forced" });
  const r = { t: "Undervoltage detected on Pi 5", u: "https://x.example.com/", s: "" };
  expect(S.exMiss(['"undervoltage detected"', "nvme"], [r])).toEqual(["nvme"]);
});

test("recorder: one ask at a time, probe-tagged, through a restart: done, every row saved once, the extra ask kept", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/ex-`);
  S._setDegoog({}, dir); S._probeSet({ idle: 0, gap: 0 });
  let live = 0, most = 0, calls = 0, down = false;
  const ok = {}, asked = [];
  const search = async (q, tab) => {
    live++; most = Math.max(most, live); calls++;
    try {
      expect([tab, S.probeKind(q)]).toEqual(["web", "probe"]); // never counted as a real search
      await new Promise((r) => setTimeout(r, 1));
      if (down) throw new Error("engines down");
      asked.push(q); ok[q] = (ok[q] || 0) + 1;
      // a page that never says the quoted phrase: the second try's moment
      const t = q.includes('"undervoltage detected"') ? "Raspberry Pi 5 power warning" : q.replace(/"/g, "");
      return { status: 200, j: { results: [{ title: `<b>${t}</b>`, url: "https://a.example.com/1", snippet: `about ${t}`, source: "Startpage", ctPos: { Startpage: 0, Bing: 3 } }, { title: "Other", url: "https://b.example.com/2", snippet: "x", sources: ["Bing", "Brave"], ctPos: { Bing: 0 } }] } };
    } finally { live--; }
  };
  S._exSet({ search: async (q, tab) => { if (calls === 40) down = true; return search(q, tab); }, gap: 0 });
  expect(S.probeStatus().m174).toEqual({ st: "run", n: 0, of: 122 });
  await S.exRun(); // the engines go down after 40 asks: three failures in a row end this wake
  const m1 = S.probeStatus().m174;
  expect(m1.st).toBe("run"); expect(m1.n).toBeGreaterThan(30); expect(m1.n).toBeLessThan(122);
  expect(S.progStatus(1000).m174.slice(0, 2)).toEqual([m1.n, 122]);
  // restart: nothing in memory, the saved file only, the engines back
  down = false;
  S._exSet({ search, gap: 0 });
  await S.exRun();
  expect(S.probeStatus().m174).toEqual({ st: "done", n: 122, of: 122 });
  expect(S.progStatus(2000).m174).toBeUndefined();
  expect(most).toBe(1);
  for (const r of S.exParse(FIX)) expect([r.q, ok[r.q]]).toEqual([r.q, 1]);
  const j = JSON.parse(fs.readFileSync(`${dir}/exam-rec.json`, "utf8"));
  expect(Object.keys(j.rows).length).toBe(122);
  expect(j.rows[8].rs[0]).toEqual({ t: "LM317T pinout", u: "https://a.example.com/1", s: "about LM317T pinout", e: ["Startpage"], g: 1 });
  expect(j.rows[8].rs[1]).toMatchObject({ e: ["Bing", "Brave"], g: null });
  expect(j.rows[8].two).toBeUndefined();
  expect(j.rows[2]).toMatchObject({ need: ['"undervoltage detected"'], miss: ['"undervoltage detected"'], two: { q: "raspberry pi 5 undervoltage detected nvme", why: "phrase loosened" } });
  expect(j.rows[2].two.rs.length).toBe(2);
  expect(asked.filter((q) => q === "raspberry pi 5 undervoltage detected nvme").length).toBe(1);
  // a third start asks nothing
  const n = calls; S._exSet({ search, gap: 0 }); await S.exRun(); expect(calls).toBe(n);
  S._exSet({});
});
