// task 178: the 51 switched-off trial engines are uninstalled once at the plugin's start (server/14b-egone.js). FAILS on v442
// (no egRun / probe.m178). Made-up engines in a temp folder.
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
const S = await import("../files/index.js");

const fake = (dir) => {
  const defaultsFile = `${dir}/default-engines.json`;
  const on = "searx-bing_news-engine", store = "degoog-org-official-extensions-nasa-images", off2 = "degoog-org-official-extensions-google-images";
  let ents = ["bing-engine", "searx-giphy-engine", on, `${store}-engine`, `${off2}-engine`, "searx-mine-engine", "searx-pexels-engine"];
  let inst = [{ type: "engine", installedAs: store, repoUrl: "r1", itemPath: "engines/nasa-images" }, { type: "engine", installedAs: off2, repoUrl: "r1", itemPath: "engines/google-images" }];
  fs.writeFileSync(defaultsFile, JSON.stringify({ "bing-engine": true, "searx-giphy-engine": false, [on]: true, [`${store}-engine`]: false, [`${off2}-engine`]: false, "searx-mine-engine": false }));
  fs.writeFileSync(`${defaultsFile}.t126-bak`, "{}");
  const log = [];
  let locked = 0;
  return {
    log, defaultsFile, ents: () => ents,
    dg: {
      defaultsFile,
      entries: () => ents.map((id) => ({ id })),
      installed: async () => inst,
      uninstallItem: async (u, p) => { log.push(`store ${u} ${p}`); const i = inst.find((x) => x.itemPath === p); inst = inst.filter((x) => x !== i); ents = ents.filter((e) => e !== `${i.installedAs}-engine`); },
      compat: (l) => l === "searx" ? {
        lock: async (f) => { locked++; try { return await f(); } finally { locked--; } },
        uninstall: async (code) => { expect(locked).toBe(1); log.push(`searx ${code}`); ents = ents.filter((e) => e !== `searx-${code}-engine`); },
      } : null,
      reload: async () => { log.push("reload"); },
    },
  };
};

test("probe m178: listed + off engines leave, on/unlisted stay, the status carries the counts, a second start does nothing", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/eg-`);
  S._setDegoog({}, dir);
  const f = fake(dir);
  S._egSet(f.dg);
  expect(S.EG_IDS.length).toBe(51);
  expect(S.probeStatus().m178).toEqual({ st: "wait" });
  const r = await S.egRun();
  expect(f.log.filter((x) => x !== "reload").sort()).toEqual(["searx giphy", "store r1 engines/google-images", "store r1 engines/nasa-images"].sort());
  // on (bing_news), unlisted (bing, mine) and listed-without-off (pexels: not false in the file) stay
  expect(f.ents()).toEqual(["bing-engine", "searx-bing_news-engine", "searx-mine-engine", "searx-pexels-engine"]);
  expect(r).toEqual({ st: "done", before: 7, after: 4, left: 2, ids: ["searx-bing_news-engine", "searx-pexels-engine"] });
  expect(S.probeStatus().m178).toEqual(r);
  expect(fs.existsSync(`${f.defaultsFile}.t126-bak`)).toBe(true); // not all gone: the backup stays
  // a second start (fresh process state, same folder): nothing runs
  const g = fake(dir); fs.writeFileSync(`${g.defaultsFile}.t126-bak`, "{}");
  S._egSet(g.dg);
  expect(S.probeStatus().m178.st).toBe("done");
  await S.egRun();
  expect(g.log).toEqual([]);
  expect(g.ents().length).toBe(7);
});

test("probe m178: when every listed engine is gone the t126 backup goes too; a failed start is tried again", async () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/eg-`);
  S._setDegoog({}, dir);
  const f = fake(dir);
  const defs = JSON.parse(fs.readFileSync(f.defaultsFile, "utf8"));
  defs["searx-bing_news-engine"] = false; defs["searx-pexels-engine"] = false;
  fs.writeFileSync(f.defaultsFile, JSON.stringify(defs));
  S._egSet({ ...f.dg, installed: async () => { throw new Error("store down"); } });
  expect((await S.egRun()).st).toBe("err");
  expect(f.log).toEqual([]);
  S._egSet(f.dg);
  const r = await S.egRun();
  expect(r).toEqual({ st: "done", before: 7, after: 2, left: 0 });
  expect(f.ents()).toEqual(["bing-engine", "searx-mine-engine"]);
  expect(fs.existsSync(`${f.defaultsFile}.t126-bak`)).toBe(false);
});
