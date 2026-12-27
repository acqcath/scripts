// Server plugin (files/index.js) routes that need no network
process.env.CT_NO_TIMERS = "1";
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("server: /sites reads degoog's lists file (domains only) and agrees with core", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-"));
  fs.mkdirSync(path.join(dir, "search"));
  fs.writeFileSync(path.join(dir, "search", "search-lists.json"), JSON.stringify({ domainBlockList: "pinterest.com\n/x/", domainScoreList: "wikipedia.org|40\nw3schools.com|-15", domainReplaceList: "" }));
  process.env.DEGOOG_DATA_DIR = dir;
  const srv = await import("../files/index.js");
  const r = srv.routes.find((x) => x.path === "/sites");
  const j = await (await r.handler(new Request("http://local/sites"))).json();
  expect(j.sites).toEqual({ "pinterest.com": "hide", "wikipedia.org": "prefer", "w3schools.com": "lower" });
  expect(j.auto).toEqual([]);
  expect(srv.sitesFromLists("a.com\n||b.com^\nC.org", "d.net|5\ne.io|-1\nf.com|0\ng|3")).toEqual({ "d.net": "prefer", "e.io": "lower", "a.com": "hide", "c.org": "hide" });
  // No lists file: falls back to the older place (server-settings.json), else nothing
  fs.rmSync(path.join(dir, "search"), { recursive: true });
  const k = await (await r.handler(new Request("http://local/sites"))).json();
  expect(k.sites).toEqual({});
  delete process.env.DEGOOG_DATA_DIR;
});

test("server: Sites in Settings mirror degoog's lists, and only rows changed there are written back", async () => {
  const srv = await import("../files/index.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-sites-"));
  const lists = { domainBlockList: "pinterest.com\n/.*\\.spam\\..*/\nwww.example.org", domainScoreList: "docs.example.net|40\nw3schools.com|-15", domainReplaceList: "" };
  const stored = {}, writes = [];
  srv._setDegoog({
    readDomainLists: async () => ({ ...lists }),
    writeDomainList: async (k, v) => { writes.push(k); lists[k] = v; },
    setSettings: async (id, v) => { stored[id] = { ...(stored[id] || {}), ...v }; },
  }, dir);
  const cmd = srv.default;
  cmd.init({ id: "clean-titles", dir });
  // First start: nothing stored yet -> the setting is filled from the lists, nothing written to them
  cmd.configure({});
  await srv._sitesIdle();
  expect(writes).toEqual([]);
  const shown = JSON.parse(stored["clean-titles-command"].sites);
  // task 88: Hide only; stored Prefer/Lower rows stay in the score list, unshown and unapplied
  expect(shown).toEqual([{ site: "pinterest.com", choice: "hide" }, { site: "www.example.org", choice: "hide" }]);
  // Start-up / unrelated save with the same rows: lists untouched
  cmd.configure({ sites: stored["clean-titles-command"].sites, showVideos: "false" });
  await srv._sitesIdle();
  expect(writes).toEqual([]);
  // You edit in Settings: pinterest -> Show (row deleted), w3schools -> Hide; an old-style Prefer row is ignored
  const edited = JSON.stringify([{ site: "w3schools.com", choice: "hide" }, { site: "www.example.org", choice: "hide" }, { site: "https://developer.mozilla.org/en-US/", choice: "prefer" }]);
  cmd.configure({ sites: edited });
  await srv._sitesIdle();
  expect(lists.domainBlockList).toBe("/.*\\.spam\\..*/\nwww.example.org\nw3schools.com");
  expect(lists.domainScoreList).toBe("docs.example.net|40\nw3schools.com|-15"); // SA2: Hide/Show leave old score lines as they were
  expect(JSON.parse(stored["clean-titles-command"].sites).map((r) => r.site)).toEqual(["w3schools.com", "www.example.org"]);
  // A change made from a result's menu (lists changed elsewhere) reaches Settings through /sites, and a start-up
  // afterwards with the old stored rows would be stale -- but rows were refreshed, so nothing is undone
  lists.domainBlockList += "\nreddit.com";
  fs.mkdirSync(path.join(dir, "search"), { recursive: true });
  fs.writeFileSync(path.join(dir, "search", "search-lists.json"), JSON.stringify(lists));
  process.env.DEGOOG_DATA_DIR = dir;
  await srv.routes.find((x) => x.path === "/sites").handler(new Request("http://local/sites"));
  await srv._sitesIdle();
  delete process.env.DEGOOG_DATA_DIR;
  expect(stored["clean-titles-command"].sites).toContain("reddit.com");
  const n = writes.length;
  cmd.configure({ sites: stored["clean-titles-command"].sites });
  await srv._sitesIdle();
  expect(writes.length).toBe(n);
  expect(lists.domainBlockList).toContain("reddit.com");
  // Bad value: lists untouched, the setting is shown again from the lists
  cmd.configure({ sites: "{not json" });
  await srv._sitesIdle();
  expect(writes.length).toBe(n);
  expect(srv.applySites("a.com\n", "b.com|5\n", { "b.com": "normal", "c.com": "lower" })).toEqual({ block: "a.com\n", score: "c.com|-40" });
  // SA2: Show (hide -> normal) edits the block list only; a score line saved before task 88 stays
  expect(srv.applySites("a.com\nb.com", "a.com|40\nb.com|-15", { "a.com": "show", "c.com": "hide" })).toEqual({ block: "b.com\nc.com", score: "a.com|40\nb.com|-15" });
});

test("server: anti-SEO lowers a site with signs on most of 5+ searches; your choice wins and stops it", async () => {
  const srv = await import("../files/index.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-seo-"));
  const lists = { domainBlockList: "", domainScoreList: "mine.com|40", domainReplaceList: "" };
  const stored = {};
  srv._setDegoog({ readDomainLists: async () => ({ ...lists }), writeDomainList: async (k, v) => { lists[k] = v; }, setSettings: async (id, v) => { stored[id] = v; } }, dir);
  srv.default.init({ id: "clean-titles", dir });
  srv.default.configure({ personal: true }); // M1: counting across searches needs Personalized results
  const send = async (seen, hit) => { await srv.routes.find((x) => x.path === "/seo").handler(new Request("http://l/seo", { method: "POST", body: JSON.stringify({ seen, hit }) })); await srv._sitesIdle(); };
  // junk.com: signs on 4 of 4 searches -> Lower (P(rate > 1/2) = 0.97); ok.com: none -> nothing; mine.com (yours) never counted
  for (let i = 0; i < 4; i++) await send(["junk.com", "ok.com", "mine.com"], { "junk.com": ["copy"], "mine.com": ["copy"] });
  expect(lists.domainScoreList).toBe("mine.com|40\njunk.com|-40");
  const auto = JSON.parse(fs.readFileSync(path.join(dir, "sites-auto.json"), "utf8"));
  expect(auto["junk.com"]).toMatchObject({ seen: 4, hits: 4, auto: true });
  expect(auto["mine.com"]).toEqual({ seen: 0, hits: 0 });
  expect(auto._ll.length).toBe(srv.SEO_RATES.length);
  // Self-reversing (v166): clean appearances bring it back to Normal; signs again bring Lower back
  for (let i = 0; i < 2; i++) await send(["junk.com"], {});
  expect(lists.domainScoreList).toBe("mine.com|40");
  expect(JSON.parse(fs.readFileSync(path.join(dir, "sites-auto.json"), "utf8"))["junk.com"].auto).toBeUndefined();
  for (let i = 0; i < 6; i++) await send(["junk.com"], { "junk.com": ["mass"] });
  expect(lists.domainScoreList).toBe("mine.com|40\njunk.com|-40");
  expect(JSON.parse(stored["clean-titles-command"].sites)).not.toContainEqual({ site: "junk.com", choice: "lower" }); // task 88: Settings shows Hide only
  // task 88: the auto-Lowered site moves down in the server's order (Lower in degoog's list is no longer applied)
  const ord = { results: [{ url: "https://junk.com/a", ctPos: { Startpage: 0 } }, ...Array.from({ length: 10 }, (_, i) => ({ url: `https://ok${i}.org/`, ctPos: { Startpage: i + 1 } }))] };
  srv.googleLead(ord, "zz qq");
  expect(ord.results.findIndex((x) => x.url === "https://junk.com/a")).toBe(7);
  // You set junk.com to Normal: auto stops for it for good, even with more signs
  lists.domainScoreList = "mine.com|40";
  for (let i = 0; i < 6; i++) await send(["junk.com"], { "junk.com": ["copy"] });
  expect(lists.domainScoreList).toBe("mine.com|40");
  expect(JSON.parse(fs.readFileSync(path.join(dir, "sites-auto.json"), "utf8"))["junk.com"].off).toBe(true);
  // Switched off in Settings: nothing counted
  srv.default.configure({ autoLower: "false", personal: true });
  await send(["new.com"], { "new.com": ["copy"] });
  expect(JSON.parse(fs.readFileSync(path.join(dir, "sites-auto.json"), "utf8"))["new.com"]).toBeUndefined();
  // Personalized results off (M1): nothing counted, sites it lowered go back to Normal, the counts are deleted
  srv.default.configure({ personal: true });
  for (let i = 0; i < 5; i++) await send(["bait.com"], { "bait.com": ["mass"] });
  expect(lists.domainScoreList).toBe("mine.com|40\nbait.com|-40");
  srv.default.configure({});
  await srv._sitesIdle(); await srv._sitesIdle();
  expect(lists.domainScoreList).toBe("mine.com|40");
  expect(fs.existsSync(path.join(dir, "sites-auto.json"))).toBe(false);
  for (let i = 0; i < 5; i++) await send(["bait.com"], { "bait.com": ["mass"] });
  expect(fs.existsSync(path.join(dir, "sites-auto.json"))).toBe(false);
});

test("M1: Personalized results recorder keeps searches and opens only when on; off deletes everything it fed", async () => {
  const srv = await import("../files/index.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-pers-"));
  srv._setDegoog({ readDomainLists: async () => ({ domainBlockList: "", domainScoreList: "", domainReplaceList: "" }), writeDomainList: async () => {}, setSettings: async () => {} }, dir);
  srv.default.init({ id: "clean-titles", dir });
  const res = () => ({ results: [{ url: "https://a.com/x", ctPos: { startpage: 2, bing: 0 } }, { url: "https://b.com/y", ctPos: { bing: 1 } }] });
  const log = () => { try { return fs.readFileSync(path.join(dir, "personal", "log.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
  // Off (the default): nothing kept, no file written
  srv.default.configure({});
  expect(srv.recSearch(res(), "Python  Lists!", { page: 1 })).toBe(false);
  expect(srv.recEvent({ k: "o", q: "python lists", u: "https://a.com/x", i: 0 })).toBe(false);
  expect(srv.cutAdd(0.3)).toBe(false);
  expect(srv.cutNow()).toBe(null);
  expect(fs.existsSync(path.join(dir, "personal"))).toBe(false);
  // On: a search (normalized words, Google's position per result) and an open + a back
  srv.default.configure({ personal: true });
  expect(srv.recSearch(res(), "Python  Lists!", { page: 1 })).toBe(true);
  expect(srv.recSearch(res(), "!w python", {})).toBe(false);
  const rt = srv.routes.find((x) => x.path === "/rec");
  expect((await (await rt.handler(new Request("http://l/rec", { method: "POST", body: JSON.stringify({ k: "o", q: "Python lists", u: "https://a.com/x", i: 0 }) }))).json()).ok).toBe(true);
  expect(srv.recEvent({ k: "b", q: "python lists", u: "https://a.com/x", away: 4200 })).toBe(true);
  expect(srv.recEvent({ k: "b", q: "python lists", u: "javascript:1", away: 1 })).toBe(false);
  expect(srv.recEvent("{bad")).toBe(false);
  const L = log();
  expect(L.map((e) => e.k)).toEqual(["s", "o", "b"]);
  expect(L[0]).toMatchObject({ q: "python lists", tab: "web", page: 1, r: [["https://a.com/x", 2], ["https://b.com/y", null]] });
  expect(L[1]).toMatchObject({ q: "python lists", u: "https://a.com/x", i: 0 });
  expect(L[2].away).toBe(4200);
  expect(srv.persStatus()).toMatchObject({ on: true, searches: 1, opens: 1, backs: 1, vectors: 0, replay: "0/0", live: false, il: "0/0" });
  expect(srv.cutAdd(0.3)).toBe(true);
  expect(fs.existsSync(path.join(dir, "cut.json"))).toBe(true);
  fs.writeFileSync(path.join(dir, "learned.json"), "{}");
  fs.writeFileSync(path.join(dir, "learn.json"), "{}");
  fs.writeFileSync(path.join(dir, "qv-domains.json"), "{}");
  // M3 shadow: replays what finished (nothing yet) and keeps only counts in personal/gate.json
  srv._persGateReset();
  expect(await srv.persShadow()).toMatchObject({ w: 0, l: 0, on: false });
  expect(fs.existsSync(path.join(dir, "personal", "gate.json"))).toBe(true);
  // Off again: everything it fed is deleted; status keeps counts only (no searches in it)
  srv.default.configure({});
  await srv._sitesIdle(); await srv._sitesIdle();
  for (const f of ["personal", "cut.json", "learned.json", "learn.json", "qv-domains.json"]) expect(fs.existsSync(path.join(dir, f))).toBe(false);
  expect(srv.persStatus()).toEqual({ on: false, searches: 0, opens: 0, backs: 0, vectors: 0, replay: "0/0", live: false, il: "0/0" });
  expect(srv.default.settingsSchema.find((x) => x.key === "personal").default).toBe(false);
  expect(srv.default.settingsSchema.some((x) => x.key === "learnFromResults" || x.key === "learnLayout")).toBe(false);
});

test("server: shared fetch helper survives slow, empty, malformed and error answers", async () => {
  const srv = await import("../files/index.js");
  let pulls = 0;
  const answers = {
    "https://t/slow": (init) => new Promise((r, no) => { const t = setTimeout(() => r(new Response("late")), 300); init.signal.addEventListener("abort", () => { clearTimeout(t); no(init.signal.reason); }); }),
    "https://t/empty": () => new Response(""),
    "https://t/500": () => new Response("x", { status: 500 }),
    "https://t/throw": () => { throw new Error("dns"); },
    "https://t/etag": (init) => (init.headers["If-None-Match"] === '"v1"' ? new Response(null, { status: 304 }) : new Response("body", { headers: { etag: '"v1"' } })),
    "https://t/big": () => new Response("x".repeat(3000)),
    // audit P3/SA1: refused on a stated length, and a stream with none is cut as soon as it passes max (never read whole)
    "https://t/stated": () => new Response("small", { headers: { "content-length": "5000000" } }),
    "https://t/endless": () => new Response(new ReadableStream({ pull(c) { if (++pulls > 1000) return c.close(); c.enqueue(new Uint8Array(500).fill(120)); } })),
    "https://t/uni": () => new Response("caf\u00e9 \u2713"),
  };
  srv.default.init({ id: "clean-titles", fetch: async (u, init) => answers[u](init) });
  expect((await srv.net("https://t/slow", { timeout: 50 })).status).toBe(0);
  expect(await srv.net("https://t/empty")).toEqual({ status: 200, text: "", etag: "" });
  expect((await srv.net("https://t/500")).status).toBe(500);
  expect((await srv.net("https://t/throw")).status).toBe(0);
  expect(await srv.net("https://t/etag")).toEqual({ status: 200, text: "body", etag: '"v1"' });
  expect((await srv.net("https://t/etag", { etag: '"v1"' })).status).toBe(304);
  expect((await srv.net("https://t/big", { max: 1000 })).status).toBe(0);
  expect((await srv.net("https://t/stated")).status).toBe(0);
  expect((await srv.net("https://t/endless", { max: 10000 })).status).toBe(0);
  expect(pulls).toBeLessThan(40);
  expect((await srv.net("https://t/uni")).text).toBe("caf\u00e9 \u2713");
});

test("server: AI-image list: every list format parsed; downloaded again only when changed; a bad download keeps the old list", async () => {
  const srv = await import("../files/index.js");
  expect(srv.aiDomains("! comment\n*://*.aiart.com/*\n*://pics.gen.io/*\n0.0.0.0 www.fake.net\n||slop.org^\ngoogle.com##.g:has(a[href*=\"aislop.co\"])\nplain.ai\n# x\n[Adblock]")).toEqual(["aiart.com", "aislop.co", "fake.net", "pics.gen.io", "plain.ai", "slop.org"]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-ai-"));
  const big = Array.from({ length: 1116 }, (_, i) => `*://*.ai${i}.com/*`).join("\n");
  let calls = [], mode = "ok";
  srv._setDegoog(null, dir);
  srv.default.init({ id: "clean-titles", dir, fetch: async (u, init) => {
    calls.push([u, init.headers["If-None-Match"] || ""]);
    if (mode === "down") throw new Error("offline");
    if (mode === "tiny") return new Response("<html>rate limited</html>", { headers: { etag: '"t"' } });
    if (init.headers["If-None-Match"] === '"e1"') return new Response(null, { status: 304 });
    return new Response(big, { headers: { etag: '"e1"' } });
  } });
  const a = await srv.aiRefresh();
  expect(a.list.length).toBe(1116);
  expect(calls.length).toBe(1);
  const route = srv.routes.find((x) => x.path === "/aiimg");
  const full = await (await route.handler(new Request("http://l/aiimg?v="))).json();
  expect(full.list.length).toBe(1116);
  expect(await (await route.handler(new Request(`http://l/aiimg?v=${full.v}`))).json()).toEqual({ v: full.v });
  calls = [];
  await srv.aiRefresh();
  expect(calls).toEqual([[a.url, '"e1"']]); // unchanged: one small request, nothing downloaded
  for (mode of ["down", "tiny"]) { await srv.aiRefresh(); expect(JSON.parse(fs.readFileSync(path.join(dir, "ai-images.json"), "utf8")).list.length).toBe(1116); }
});

test("installer: ai-summary's 2-minute cache line becomes degoog's TTL_MS (exactly one match; 0 or many -> untouched + notice)", () => {
  const { execFileSync } = require("node:child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-ai-ttl-"));
  const plug = path.join(dir, "degoog-org-official-extensions-ai-summary");
  fs.mkdirSync(plug);
  // The three lines recorded from the user's server (rec: plugins[...ai-summary].ttl), in a file around them
  const real = "const A = 1;\nconst SHORT_TTL_MS = 2 * 60 * 1000;\nfunction x(ctx) {\n    return ctx.useCache(SUMMARY_NAMESPACE, SHORT_TTL_MS);\n    const sync = ctx.createCache(SHORT_TTL_MS);\n}\n";
  fs.writeFileSync(path.join(plug, "index.js"), real);
  const run = (env = {}) => execFileSync("bun", [path.join(import.meta.dir, "../files/aittl.js")], { env: { ...process.env, DEGOOG_PLUGINS_DIR: dir, ...env } }).toString();
  expect(run()).toContain("now keeps answers as long as search results");
  const out = fs.readFileSync(path.join(plug, "index.js"), "utf8");
  expect(out.split("\n")[1]).toContain("DEGOOG_CACHE_TTL_MS");
  expect(out.replace(out.split("\n")[1], "")).toBe(real.replace(real.split("\n")[1], ""));
  // The patched line evaluates to 12 h, or to DEGOOG_CACHE_TTL_MS when set
  const val = (env) => execFileSync("bun", ["-e", `${out.split("\n")[1]}; console.log(SHORT_TTL_MS)`], { env: { ...process.env, ...env } }).toString().trim();
  expect(val({ DEGOOG_CACHE_TTL_MS: "" })).toBe(String(12 * 3600 * 1000));
  expect(val({ DEGOOG_CACHE_TTL_MS: "60000" })).toBe("60000");
  expect(run()).toContain("already");
  fs.writeFileSync(path.join(plug, "index.js"), real + real);
  expect(run()).toContain("found 2 copies");
  expect(fs.readFileSync(path.join(plug, "index.js"), "utf8")).toBe(real + real);
  fs.writeFileSync(path.join(plug, "index.js"), "const SHORT_TTL_MS = 5 * 60 * 1000;\n");
  expect(run()).toContain("found 0 copies");
});

test("server: AI status reads only our own model, never ai-summary's settings (task 132)", async () => {
  const srv = await import("../files/index.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-aist-"));
  fs.writeFileSync(path.join(dir, "plugin-settings.json"), JSON.stringify({ "ai-summary-slot": { model: "llama3", disabled: "true" } }));
  process.env.DEGOOG_PLUGIN_SETTINGS_FILE = path.join(dir, "plugin-settings.json");
  srv.aiClSet({ aiModel: "" });
  expect(srv.aiStatus()).toEqual({ on: false, model: false }); // ai-summary's model no longer counts
  srv.aiClSet({}); // our own default model (qwen3:8b)
  expect(srv.aiStatus()).toEqual({ on: true, model: true }); // ai-summary off: the AI spot still on
  expect(srv.aiWith({ on: false, model: false }, () => "chat")).toEqual({ on: true, model: true }); // ct-vision's chat model
  expect(srv.aiWith({ on: false, model: false }, () => "")).toEqual({ on: false, model: false });
  delete process.env.DEGOOG_PLUGIN_SETTINGS_FILE;
});

test("server: ECB rates: parsed with a shape check, fetched only when a newer publication is due, kept on failure", async () => {
  const srv = await import("../files/index.js");
  const xml = `<?xml version="1.0"?><gesmes:Envelope><Cube><Cube time='2026-11-20'>${["USD|1.0512", "JPY|160.5", "GBP|0.8312", ...Array.from({ length: 27 }, (_, i) => `X${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}|${i + 1}`)].map((x) => `<Cube currency='${x.split("|")[0]}' rate='${x.split("|")[1]}'/>`).join("")}</Cube></Cube></gesmes:Envelope>`;
  expect(srv.parseEcb(xml).rates.USD).toBe(1.0512);
  expect(srv.parseEcb("<html>busy</html>")).toBe(null);
  // Due dates (Berlin time): Mon 2026-11-23 10:00 UTC = 11:00 CET -> Friday's; 16:30 CET -> today's; Sunday -> Friday's
  expect(srv.ecbDue(Date.parse("2026-11-23T10:00:00Z"))).toBe("2026-11-20");
  expect(srv.ecbDue(Date.parse("2026-11-23T15:30:00Z"))).toBe("2026-11-23");
  expect(srv.ecbDue(Date.parse("2026-11-22T20:00:00Z"))).toBe("2026-11-20");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-fx-"));
  let calls = 0, mode = "ok";
  srv._setDegoog(null, dir);
  srv.default.init({ id: "clean-titles", dir, fetch: async () => { calls++; if (mode === "down") throw new Error("x"); return new Response(xml, { headers: { etag: '"f1"' } }); } });
  const a = await srv.fxRefresh(Date.parse("2026-11-23T10:00:00Z"));
  expect(a.date).toBe("2026-11-20");
  expect(calls).toBe(1);
  await srv.fxRefresh(Date.parse("2026-11-23T12:00:00Z")); // nothing newer due: no request
  expect(calls).toBe(1);
  mode = "down";
  const b = await srv.fxRefresh(Date.parse("2026-11-23T16:00:00Z")); // due, ECB unreachable: old rates kept
  expect(calls).toBe(2);
  expect(b.date).toBe("2026-11-20");
});

test("server: endoflife.date cycles from either API shape, RAM-cached, failures hidden and retried soon", async () => {
  const srv = await import("../files/index.js");
  expect(srv.eolCycles([{ cycle: "3.14", releaseDate: "2025-10-07", eol: "2030-10-31", latest: "3.14.1", latestReleaseDate: "2026-11-18", lts: false }])).toEqual([{ cycle: "3.14", releaseDate: "2025-10-07", eol: "2030-10-31", latest: "3.14.1", latestReleaseDate: "2026-11-18" }]);
  expect(srv.eolCycles({ result: { releases: [{ name: "26", releaseDate: "2025-09-15", isEol: false, eolFrom: null, latest: { name: "26.1", date: "2026-11-03" } }] } })).toEqual([{ cycle: "26", releaseDate: "2025-09-15", eol: false, latest: "26.1", latestReleaseDate: "2026-11-03" }]);
  expect(srv.eolCycles({ error: "x" })).toBe(null);
  let calls = [];
  srv.default.init({ id: "clean-titles", fetch: async (u) => { calls.push(u); return u.includes("/api/ios.json") ? new Response("<html>moved</html>") : new Response(JSON.stringify({ result: { releases: [{ name: "26", latest: { name: "26.1", date: "2026-11-03" } }] } })); } });
  expect((await srv.eolFor("ios"))[0].latest).toBe("26.1");
  expect(calls.length).toBe(2); // v0 gave HTML, v1 answered
  await srv.eolFor("ios");
  expect(calls.length).toBe(2); // RAM cache
  expect(await srv.eolFor("../etc")).toBe(null);
  expect(calls.length).toBe(2);
});

test("server: Wikidata lookup sends only the subject, picks the current preferred claim, caches in RAM", async () => {
  const srv = await import("../files/index.js");
  const claim = (amount, rank, at, ended) => ({ rank, mainsnak: { snaktype: "value", datavalue: { value: { amount, unit: "1" } } }, qualifiers: { ...(at ? { P585: [{ datavalue: { value: { time: at } } }] } : {}), ...(ended ? { P582: [{}] } : {}) } });
  expect(srv.wdBest([claim("+1", "normal", "+2010-01-01T00:00:00Z"), claim("+2", "normal", "+2020-04-01T00:00:00Z"), claim("+3", "deprecated", "+2023-01-01T00:00:00Z")])[0].mainsnak.datavalue.value.amount).toBe("+2");
  const urls = [];
  srv.default.init({ id: "clean-titles", fetch: async (u, init) => {
    urls.push(u);
    expect(init.headers["User-Agent"]).toContain("degoog");
    const p = new URL(u).searchParams;
    if (p.get("action") === "wbsearchentities") return new Response(JSON.stringify({ search: [{ id: "Q1342", label: "Pittsburgh", description: "city in Pennsylvania" }] }));
    if (p.get("action") === "wbgetclaims") return new Response(JSON.stringify({ claims: { P1082: [claim("+300000", "normal", "+2010-04-01T00:00:00Z"), claim("+302971", "preferred", "+2020-04-01T00:00:00Z")] } }));
    return new Response("{}", { status: 500 });
  } });
  const d = await srv.wdFor("population", "pittsburgh");
  expect(d).toEqual({ label: "Pittsburgh", desc: "city in Pennsylvania", v: [{ amount: "+302971", unit: "1", asOf: "+2020-04-01T00:00:00Z" }] });
  expect(urls.length).toBe(2);
  expect(urls.every((u) => !u.includes("population"))).toBe(true); // the search words aren't sent, only the subject
  await srv.wdFor("population", "pittsburgh");
  expect(urls.length).toBe(2);
  expect(await srv.wdFor("shoe size", "pittsburgh")).toBe(null);
});

test("server: CMU course data cached in the plugin folder until the next semester; missing course -> null", async () => {
  const srv = await import("../files/index.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-cmu-"));
  const urls = [];
  srv._setDegoog(null, dir);
  srv.default.init({ id: "clean-titles", dir, fetch: async (u) => {
    urls.push(u);
    if (u.endsWith("/course/15-213")) return new Response(JSON.stringify({ course: { courseID: "15-213", name: "Introduction to Computer Systems", units: 12, prereqString: "15-122" } }));
    if (u.includes("/fces?courseID=15-213")) return new Response(JSON.stringify([{ year: 2026, semester: "spring", instructor: "RAILING, BRIAN", numRespondents: 100, responseRate: "50%", hrsPerWeek: 14, rating: [0, 0, 0, 0, 0, 0, 0, 4.4, 4.1], location: "Pittsburgh", extra: "x" }]));
    return new Response("not found", { status: 404 });
  } });
  const now = Date.parse("2026-11-23T10:00:00Z");
  const v = await srv.cmuFor("15-213", now);
  expect(v.course).toEqual({ name: "Introduction to Computer Systems", units: "12", prereqs: "15-122" });
  expect(v.fces[0].extra).toBeUndefined();
  expect(urls.length).toBe(2);
  expect(fs.existsSync(path.join(dir, "cmu-15-213.json"))).toBe(true);
  await srv.cmuFor("15-213", now + 30 * 86400000); // same semester: no request
  expect(urls.length).toBe(2);
  expect(await srv.cmuFor("15-999", now)).toBe(null); // the ZIP-code case: no such course
  const r = await (await srv.routes.find((x) => x.path === "/cmu").handler(new Request("http://l/cmu?id=15213"))).json();
  expect(r.c.course.name).toBe("Introduction to Computer Systems");
});

test("server: sports: team names from ESPN's lists (search stays here), live > recent > next game, logos signed", async () => {
  const srv = await import("../files/index.js");
  const teams = (arr) => ({ sports: [{ leagues: [{ teams: arr.map(([id, abbreviation, displayName, name, location]) => ({ team: { id, abbreviation, displayName, name, location } })) }] }] });
  const list = [...srv.espnTeams(teams([["23", "PIT", "Pittsburgh Steelers", "Steelers", "Pittsburgh"], ["19", "NYG", "New York Giants", "Giants", "New York"]]), "football/nfl", "NFL"), ...srv.espnTeams(teams([["26", "SF", "San Francisco Giants", "Giants", "San Francisco"]]), "baseball/mlb", "MLB")];
  expect(srv.teamFor("steelers", list).abbr).toBe("PIT");
  expect(srv.teamFor("pittsburgh steelers score", list).abbr).toBe("PIT");
  expect(srv.teamFor("giants", list)).toBe(null); // NFL and MLB: ambiguous
  // task 69 iv: the team the results name (ctTeam), from the lists in RAM only
  expect(srv.teamNow("Steelers score", list)).toEqual({ q: "steelers score", label: expect.stringMatching(/^NFL · /) });
  expect(srv.teamNow("giants", list)).toBe(null);
  expect(srv.teamNow("steelers", [])).toBe(null);
  expect(srv.teamFor("giants mlb", list).abbr).toBe("SF");
  expect(srv.teamFor("python", list)).toBe(null);
  const ev = (date, state, ps, os, detail) => ({ date, competitions: [{ status: { type: { state, shortDetail: detail } }, competitors: [{ homeAway: "home", winner: ps > os, score: { value: ps, displayValue: String(ps) }, team: { abbreviation: "PIT", shortDisplayName: "Steelers", logos: [{ href: "https://a.espncdn.com/i/teamlogos/nfl/500/pit.png" }] }, record: [{ displayValue: "7-3" }] }, { homeAway: "away", winner: os > ps, score: { value: os, displayValue: String(os) }, team: { abbreviation: "CLE", shortDisplayName: "Browns", logo: "https://a.espncdn.com/i/teamlogos/nfl/500/cle.png" } }] }] });
  const now = Date.parse("2026-11-23T10:00:00Z");
  const evs = [ev("2026-11-16T18:00Z", "post", 20, 10, "Final"), ev("2026-11-22T18:00Z", "post", 24, 17, "Final"), ev("2026-11-30T18:00Z", "pre", 0, 0, "Sun 1:00 PM")];
  expect(srv.pickGame(evs, now).date).toBe("2026-11-22T18:00Z");
  expect(srv.pickGame(evs, Date.parse("2026-11-26T10:00:00Z")).date).toBe("2026-11-30T18:00Z");
  expect(srv.pickGame([...evs, ev("2026-11-23T09:00Z", "in", 7, 3, "Q2 4:12")], now).date).toBe("2026-11-23T09:00Z");
  const g = srv.espnGame(evs[1], (u) => `/api/proxy/image?url=${encodeURIComponent(u)}&sig=x`);
  expect(g).toMatchObject({ state: "post", detail: "Final", home: { abbr: "PIT", score: "24", winner: true, record: "7-3" }, away: { abbr: "CLE", score: "17", winner: false } });
  expect(g.home.logo.startsWith("/api/proxy/image?url=")).toBe(true);  // Round 5: the day's scoreboard adds the line score, the last play and who has the ball (live only)
  const g2 = { ...srv.espnGame({ ...evs[1], id: "401" }, null), away: { ...g.away, id: "5" }, home: { ...g.home, id: "23" } };
  const board = { events: [{ id: "401", competitions: [{ status: { type: { state: "in", shortDetail: "Q4 2:00" } }, situation: { lastPlay: { text: "  J.Warren  run for 5  " }, possession: "23" }, competitors: [{ homeAway: "home", score: "24", linescores: [{ value: 7 }, { displayValue: "10" }] }, { homeAway: "away", score: "17", linescores: [{ value: 0 }, { value: 7 }] }] }] }] };
  const m = srv.boardMerge(g2, board);
  expect(m.got).toBe(true);
  expect(m.g).toMatchObject({ state: "in", detail: "Q4 2:00", play: "J.Warren run for 5", poss: "home", home: { lines: ["7", "10"] }, away: { lines: ["0", "7"] } });
  expect(srv.boardMerge(g2, { events: [] }).got).toBe(false);
  expect(srv.etDay(Date.parse("2026-11-23T02:00:00Z"))).toBe("20261122");
});

test("server: knowledge panel data: type from P31, facts per type with labels, as-of, metric + imperial, signed photo", async () => {
  const srv = await import("../files/index.js");
  const snak = (value, extra = {}) => ({ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value } }, ...extra });
  const item = (id) => snak({ "entity-type": "item", id });
  const eiffel = { claims: { P31: [item("Q12518")], P131: [item("Q90")], P2048: [snak({ amount: "+330", unit: "http://www.wikidata.org/entity/Q11573" })], P1619: [snak({ time: "+1889-03-31T00:00:00Z", precision: 11 })], P84: [item("Q20882")], P18: [snak("Tour Eiffel Wikimedia Commons.jpg")] }, sitelinks: { enwiki: { title: "Eiffel Tower" } } };
  const plan = srv.kpPlan(eiffel);
  expect(plan.type).toBe("structure");
  expect(plan.title).toBe("Eiffel Tower");
  expect(plan.rows.map((r) => [r.k, srv.kpText(r, { Q90: "Paris", Q20882: "Stephen Sauvestre" })])).toEqual([["Location", "Paris"], ["Height", "330 m (1,083 ft)"], ["Opened", "Mar 31, 1889"], ["Architect", "Stephen Sauvestre"]]);
  const pgh = { claims: { P31: [item("Q1093829")], P17: [item("Q30")], P1082: [snak({ amount: "+300000" }, { qualifiers: { P585: [{ datavalue: { value: { time: "+2010-04-01T00:00:00Z" } } }] } }), snak({ amount: "+302971" }, { qualifiers: { P585: [{ datavalue: { value: { time: "+2020-04-01T00:00:00Z" } } }] } })], P2046: [snak({ amount: "+151.1", unit: "http://www.wikidata.org/entity/Q712226" })] }, sitelinks: { enwiki: { title: "Pittsburgh" } } };
  const p2 = srv.kpPlan(pgh);
  expect(p2.rows.map((r) => srv.kpText(r, { Q30: "United States" }))).toEqual(["United States", "302,971 (2020)", "151.1 km² (58.3 sq mi)"]);
  expect(srv.kpPlan({ claims: { P31: [item("Q999999")] } }).rows).toEqual([]);
  // v140 (⚑ 1795999286104): a song gets artist, album, year, length; (v234: an unknown kind gets none)
  const song = { claims: { P31: [item("Q7366")], P175: [item("Q1299")], P361: [item("Q173643")], P577: [snak({ time: "+1969-10-06T00:00:00Z", precision: 11 })], P2047: [snak({ amount: "+183", unit: "http://www.wikidata.org/entity/Q11574" })] }, sitelinks: { enwiki: { title: "Something (Beatles song)" } } };
  const ps = srv.kpPlan(song);
  expect(ps.type).toBe("song");
  expect(ps.rows.map((r) => [r.k, srv.kpText(r, { Q1299: "The Beatles", Q173643: "Abbey Road" })])).toEqual([["Artist", "The Beatles"], ["Album", "Abbey Road"], ["Released", "1969"], ["Length", "3:03"]]);
  // v296 (task 72): the song's spare facts from the same claims (composer, else lyricist), never card rows
  const sp = srv.kpPlan({ ...song, claims: { ...song.claims, P676: [item("Q2599")], P162: [item("Q191819")] } });
  expect(sp.rows.length).toBe(4);
  expect(sp.spare.map((r) => [r.k, srv.kpText(r, { Q2599: "Paul McCartney", Q191819: "George Martin" })])).toEqual([["Written by", "Paul McCartney"], ["Producer", "George Martin"]]);
  expect(ps.spare).toEqual([]);
  const odd = srv.kpPlan({ claims: { P31: [item("Q999999")], P170: [item("Q5598")], P571: [snak({ time: "+1642-01-01T00:00:00Z", precision: 9 })] } });
  expect(odd.rows).toEqual([]); // v234 (Round 2 rule 10): the "other" kind is cut, no card fields
  const taxon = srv.kpPlan({ claims: { P31: [item("Q16521")], P141: [item("Q211005")] } });
  expect([taxon.type, taxon.rows]).toEqual(["", []]); // v234: animal (taxon) cut too
  expect(srv.kpQuery("something")).toBe("something"); // the server asks for the same names the page does
  // Whole lookup with a fake network: 4 requests on the first search, none on the next
  const urls = [];
  srv.default.init({ id: "clean-titles", signProxyUrl: (u) => `/api/proxy/image?url=${encodeURIComponent(u)}&sig=s`, fetch: async (u) => {
    urls.push(u);
    const q = new URL(u);
    if (q.hostname === "en.wikipedia.org") return new Response(JSON.stringify({ description: "tower in Paris", extract: "The Eiffel Tower is a wrought-iron lattice tower on the Champ de Mars in Paris, France." }));
    const a = q.searchParams.get("action");
    if (a === "wbsearchentities") return new Response(JSON.stringify({ search: [{ id: "Q243", label: "Eiffel Tower", description: "tower in Paris, France" }] }));
    if (a === "wbgetentities" && q.searchParams.get("ids") === "Q243") return new Response(JSON.stringify({ entities: { Q243: eiffel } }));
    if (a === "wbgetentities") return new Response(JSON.stringify({ entities: { Q90: { labels: { en: { value: "Paris" } } }, Q20882: { labels: { en: { value: "Stephen Sauvestre" } } } } }));
    return new Response("", { status: 404 });
  } });
  const kp = await srv.kpFor("eiffel tower");
  expect(kp).toMatchObject({ qid: "Q243", title: "Eiffel Tower", name: "Eiffel Tower", type: "structure", desc: "tower in Paris, France" });
  expect(kp.facts[0]).toEqual({ k: "Location", v: "Paris" });
  expect(kp.extract.startsWith("The Eiffel Tower")).toBe(true);
  expect(kp.photo.startsWith("/api/proxy/image?url=")).toBe(true);
  expect(urls.length).toBe(4);
  await srv.kpFor("Eiffel Tower");
  expect(urls.length).toBe(4);
});

test("meaning switcher data: items named exactly the search, with an English Wikipedia article, in Wikidata's order", async () => {
  const srv = await import("../files/index.js");
  const asked = [];
  srv.default.init({ id: "clean-titles", fetch: async (u) => {
    const q = new URL(u), a = q.searchParams.get("action");
    if (a === "wbsearchentities") { asked.push(q.searchParams.get("limit")); return new Response(JSON.stringify({ search: [
      { id: "Q28865", label: "Python", description: "general-purpose programming language" },
      { id: "Q271", label: "Python", description: "genus of reptiles" },
      { id: "Q83", label: "Python Software Foundation", description: "nonprofit organization" },
      { id: "Q9", label: "Pythonidae", description: "family of snakes", match: { type: "alias", text: "pythons" } },
      { id: "Q7", label: "Python", description: "village in Nowhere" },
      { id: "Q5", label: "Python", description: "Wikimedia disambiguation page" }] })); }
    if (a === "wbgetentities" && q.searchParams.get("props") === "sitelinks") return new Response(JSON.stringify({ entities: { Q28865: { sitelinks: { enwiki: { title: "Python (programming language)" } } }, Q271: { sitelinks: { enwiki: { title: "Python (genus)" } } }, Q9: { sitelinks: { enwiki: { title: "Pythonidae" } } }, Q7: { sitelinks: {} } } }));
    return new Response("", { status: 404 });
  } });
  const kp = await srv.kpFor("python meanings test");
  expect(kp).toBeNull(); // no item named that
  const k2 = await srv.kpFor("python");
  expect(k2.alts.map((x) => x.desc)).toEqual(["general-purpose programming language", "genus of reptiles", "family of snakes"]);
  expect(asked[0]).toBe("50");
});

test("v234 (Round 2 rule 10): a cut kind (planet, taxon) keeps its meanings row data (alts, qid, title) but has no card fields", async () => {
  const srv = await import("../files/index.js");
  const item = (id) => ({ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { "entity-type": "item", id } } } });
  srv.default.init({ id: "clean-titles", fetch: async (u) => {
    const q = new URL(u), a = q.searchParams.get("action");
    if (q.hostname === "en.wikipedia.org") return new Response(JSON.stringify({ description: "planet", extract: "Mercury is the first planet from the Sun." }));
    if (a === "wbsearchentities") return new Response(JSON.stringify({ search: [
      { id: "Q308", label: "Mercury", description: "first planet from the Sun" },
      { id: "Q925", label: "mercury", description: "chemical element with symbol Hg and atomic number 80" },
      { id: "Q1", label: "Mercury", description: "Roman god of commerce" }] }));
    if (a === "wbgetentities" && q.searchParams.get("props") === "sitelinks") return new Response(JSON.stringify({ entities: { Q308: { sitelinks: { enwiki: { title: "Mercury (planet)" } } }, Q925: { sitelinks: { enwiki: { title: "Mercury (element)" } } }, Q1: { sitelinks: { enwiki: { title: "Mercury (mythology)" } } } } }));
    if (a === "wbgetentities") return new Response(JSON.stringify({ entities: {
      Q308: { claims: { P31: [item("Q634")], P2067: [item("Q2")] }, sitelinks: { enwiki: { title: "Mercury (planet)" } } },
      Q925: { claims: { P31: [item("Q11344")] }, sitelinks: { enwiki: { title: "Mercury (element)" } } },
      Q1: { claims: { P31: [item("Q16521")], P141: [item("Q211005")] }, sitelinks: { enwiki: { title: "Mercury (mythology)" } } } } }));
    if (a === "wbgetclaims") return new Response(JSON.stringify({ claims: {} }));
    return new Response("", { status: 404 });
  } });
  const k = await srv.kpFor("mercury");
  expect(k.alts.map((x) => x.id)).toEqual(["Q308", "Q925", "Q1"]);
  expect([k.qid, k.title, k.type, k.facts]).toEqual(["Q308", "Mercury (planet)", "", []]);
  expect(Object.values(k.cards || {}).every((c) => c.type === "" && c.facts.length === 0)).toBe(true);
});

test("Bing suggestions: exponential backoff from 1 minute, capped at 1 hour", async () => {
  const srv = await import("../files/index.js");
  expect([1, 2, 3, 4, 6, 7, 20].map(srv.bingBackoff)).toEqual([60000, 120000, 240000, 480000, 1920000, 3600000, 3600000]);
});

test("archived copy: parallel lookup, paywall order, save page when none has it", async () => {
  const srv = await import("../files/index.js");
  const seen = [];
  const fake = (have) => async (u, init) => {
    seen.push(u);
    const q = new URL(u);
    if (q.hostname === "archive.ph") return have.today ? new Response(null, { status: 302, headers: { location: "https://archive.ph/AbC12" } }) : new Response("", { status: 404 });
    if (q.hostname === "archive.org") return new Response(JSON.stringify({ archived_snapshots: have.wb ? { closest: { available: true, url: "http://web.archive.org/web/20240101000000/https://x.com/a", timestamp: "20240101000000", status: "200" } } : {} }));
    if (q.hostname === "ghostarchive.org") return new Response(have.ghost ? '<a href="/archive/Zy9x1">x</a>' : "<p>No archives</p>");
    return new Response("", { status: 404 });
  };
  srv.default.init({ id: "clean-titles", fetch: fake({ today: true, wb: true, ghost: true }) });
  expect(await srv.archFind("https://www.nytimes.com/2026/1/a.html", true)).toEqual({ url: "https://archive.ph/AbC12", src: "archive.today" });
  expect(await srv.archFind("https://x.com/a", false)).toEqual({ url: "https://web.archive.org/web/20240101000000/https://x.com/a", src: "Wayback Machine" });
  const n = seen.length;
  await srv.archFind("https://x.com/a", false); // cached
  expect(seen.length).toBe(n);
  srv.default.init({ id: "clean-titles", fetch: fake({ ghost: true }) });
  expect(await srv.archFind("https://y.com/b", false)).toEqual({ url: "https://ghostarchive.org/archive/Zy9x1", src: "Ghostarchive" });
  srv.default.init({ id: "clean-titles", fetch: fake({}) });
  expect(await srv.archFind("https://z.com/c?d=1", true)).toEqual({ url: "https://archive.ph/?url=https%3A%2F%2Fz.com%2Fc%3Fd%3D1", src: "save" });
  expect(await srv.archFind("javascript:alert(1)", true)).toBeNull();
  // A redirect elsewhere (captcha page) is not a copy
  srv.default.init({ id: "clean-titles", fetch: async (u) => (new URL(u).hostname === "archive.ph" ? new Response(null, { status: 302, headers: { location: "https://archive.ph/challenge?x" } }) : new Response("{}")) });
  expect((await srv.archFind("https://w.com/e", true)).src).toBe("save");
});

// updateIssue 2026-12-22: the self-check's "Archived copy" row FAILed on every install with only "4014 ms", and a lookup
// that timed out was kept for 10 min as "not archived"
test("archived copy: an archive that gave no answer is named and asked again next time; all answered 'none' = kept; the self-check prints it", async () => {
  const srv = await import("../files/index.js");
  let n = 0;
  const use = (f) => { n = 0; srv.default.init({ id: "clean-titles", fetch: async (u) => { n++; return f(new URL(u).hostname); } }); };
  const nothing = (h) => (h === "archive.org" ? new Response('{"archived_snapshots":{}}') : new Response("none", { status: 404 }));
  use((h) => { if (h === "archive.org") throw new Error("timeout"); return new Response("", { status: h === "ghostarchive.org" ? 403 : 404 }); });
  expect((await srv.archFind("https://a.example/one")).why).toBe("Ghostarchive 403, Wayback Machine no answer");
  use((h) => (h === "archive.org" ? new Response('{"archived_snapshots":{"closest":{"available":true,"url":"http://web.archive.org/web/20200101/https://a.example/one"}}}') : nothing(h)));
  expect((await srv.archFind("https://a.example/one")).src).toBe("Wayback Machine");
  use(nothing);
  const v = await srv.archFind("https://a.example/two");
  expect([v.src, v.why]).toEqual(["save", undefined]);
  await srv.archFind("https://a.example/two");
  expect(n).toBe(3);
  expect(fs.readFileSync(new URL("../files/ctcheck.js", import.meta.url), "utf8")).toContain("g.j.a.why");
});

test("quick view: JSON-LD recipe/FAQ/article/product, main text fallback, JS-only pages give nothing", async () => {
  const srv = await import("../files/index.js");
  expect(["PT1H30M", "PT45M", "P0DT2H", "PT0S", "bad", "P1D"].map(srv.isoDur)).toEqual(["1 hr 30 min", "45 min", "2 hr", "", "", "24 hr"]);
  const ld = (o) => `<html><head><script type="application/ld+json">${JSON.stringify(o)}</script></head><body><div id=app></div></body></html>`;
  const recipe = srv.qvFrom(ld({ "@context": "https://schema.org", "@graph": [{ "@type": "WebPage" }, { "@type": "Recipe", name: "Chewy Chocolate Chip Cookies", totalTime: "PT1H15M", recipeYield: ["24", "24 cookies"], aggregateRating: { ratingValue: "4.9", ratingCount: "3120" }, recipeIngredient: ["2 cups flour", "1 cup <b>butter</b>"], recipeInstructions: [{ "@type": "HowToSection", name: "Dough", itemListElement: [{ "@type": "HowToStep", text: "Whisk the flour." }, { "@type": "HowToStep", text: "Cream the butter &amp; sugar." }] }, "Bake 12 minutes."] }] }));
  expect(recipe.kind).toBe("recipe");
  expect(recipe.facts).toEqual([["Rating", "4.9 ★ (3,120)"], ["Total time", "1 hr 15 min"], ["Serves", "24"]]);
  expect(recipe.lists).toEqual([{ label: "ingredients", items: ["2 cups flour", "1 cup butter"] }, { label: "steps", items: ["Whisk the flour.", "Cream the butter & sugar.", "Bake 12 minutes."], ordered: true }]);
  const faq = srv.qvFrom(ld({ "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: "Is it free?", acceptedAnswer: { "@type": "Answer", text: "<p>Yes, always.</p>" } }] }));
  expect(faq.lists[0]).toEqual({ label: "questions", items: ["Is it free?\nYes, always."], qa: true });
  const prod = srv.qvFrom(ld({ "@type": "Product", name: "Keyboard", brand: { "@type": "Brand", name: "Keychron" }, offers: { price: "99.00", priceCurrency: "USD" }, aggregateRating: { ratingValue: 9, bestRating: 10, reviewCount: 12 } }));
  expect(prod.facts).toEqual([["Rating", "4.5 ★ (12)"], ["Brand", "Keychron"]]);
  expect(JSON.stringify(prod)).not.toContain("99");
  const para = "The Eiffel Tower is a wrought-iron lattice tower on the Champ de Mars in Paris, France, named after Gustave Eiffel.";
  const art = srv.qvFrom(`<script type="application/ld+json">{"@type":"NewsArticle","headline":"Big news","author":[{"@type":"Person","name":"Ann Lee"}],"datePublished":"2026-11-20T10:00:00Z","wordCount":1150,"isAccessibleForFree":false}</script><article><p>${para}</p><p>Short.</p></article>`);
  expect(art.facts).toEqual([["By", "Ann Lee"], ["Published", "Nov 20, 2026"], ["Reading time", "5 min"], ["Access", "Paywall"]]);
  expect(art.text).toEqual([para]);
  expect(srv.qvFrom(`<main><p>${para}</p></main>`)).toEqual({ kind: "page", title: "", facts: [], lists: [], text: [para] });
  expect(srv.qvFrom('<div id="root"></div><script src="app.js"></script>')).toBeNull();
  expect(srv.qvFrom('<script type="application/ld+json">{bad json</script>')).toBeNull();
});

test("quick view: never fetches this server's own network; follows redirects with a check at every hop", async () => {
  const srv = await import("../files/index.js");
  for (const u of ["http://localhost/x", "http://127.0.0.1/", "http://192.168.1.5/admin", "http://[::1]/", "ftp://x.com/", "http://nas.local/", "http://user:pw@example.com/", "http://example.com:8080/"]) expect([u, await srv.publicUrl(u)]).toEqual([u, false]);
  const seen = [];
  srv.default.init({ id: "clean-titles", fetch: async (u) => {
    seen.push(u);
    if (u === "https://a.com/r") return new Response(null, { status: 301, headers: { location: "/final" } });
    if (u === "https://a.com/final") return new Response('<script type="application/ld+json">{"@type":"HowTo","name":"Reset","step":[{"@type":"HowToStep","text":"Hold the button."}]}</script>');
    if (u === "https://b.com/r") return new Response(null, { status: 302, headers: { location: "http://10.0.0.1/" } });
    return new Response("", { status: 404 });
  } });
  const ok = (u) => Promise.resolve(!/10\.0\.0\.1/.test(u));
  expect((await srv.qvFor("https://a.com/r", ok)).lists[0].items).toEqual(["Hold the button."]);
  expect(await srv.qvFor("https://b.com/r", ok)).toBeNull();
  expect(seen).toEqual(["https://a.com/r", "https://a.com/final", "https://b.com/r"]);
});

test("inline stars: rating + time for recipes, rating for reviews; a blocking site is skipped after its first block", async () => {
  const srv = await import("../files/index.js");
  expect(srv.starLine({ kind: "recipe", facts: [["Rating", "4.9 ★ (3,120)"], ["Total time", "1 hr 15 min"]] })).toBe("4.9 ★ · 1 hr 15 min");
  expect(srv.starLine({ kind: "product", facts: [["Rating", "4.5 ★ (12)"], ["Brand", "K"]] })).toBe("4.5 ★");
  expect(srv.starLine({ kind: "article", facts: [["By", "x"]] })).toBe("");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-qvs-"));
  let n = 0;
  srv.default.init({ id: "clean-titles", dir, fetch: async (u) => { n++; return /good\.com/.test(u) ? new Response('<script type="application/ld+json">{"@type":"Recipe","name":"x","totalTime":"PT30M","aggregateRating":{"ratingValue":4.8,"ratingCount":10}}</script>') : new Response("", { status: 403 }); } });
  const ok = () => Promise.resolve(true);
  srv._blkReset();
  expect(await srv.starsFor(["https://good.com/a", "https://blocker.com/1"], ok)).toEqual({ "https://good.com/a": "4.8 ★ · 30 min" });
  expect(srv.hostBlocked("blocker.com")).toBe(true);
  const before = n;
  await srv.starsFor(["https://blocker.com/4"], ok);
  expect(n).toBe(before); // not asked any more
  expect(srv.hostBlocked("good.com")).toBe(false);
  expect(srv.blkStatus()).toMatchObject({ hosts: 1, skipped: 1 });
});

test("typo fixer data is fetched by the plugin when missing (not by the installer); names made in a separate process", async () => {
  const srv = await import("../files/index.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-data-"));
  fs.writeFileSync(path.join(dir, "names.js"), "// helper");
  const asked = [], spawned = [];
  srv.default.init({ id: "clean-titles", dir, fetch: async (u) => { asked.push(u); return new Response(Array.from({ length: /bigram/.test(u) ? 200001 : 50001 }, (_, i) => `w${i} ${i}`).join("\n")); } });
  const ok = await srv.ensureData((cmd) => { spawned.push(cmd); fs.writeFileSync(path.join(dir, "names.txt"), "openai"); return { exited: Promise.resolve(0) }; });
  expect(ok).toBe(true);
  expect(asked.map((u) => u.split("/").pop())).toEqual(["frequency_dictionary_en_82_765.txt", "frequency_bigramdictionary_en_243_342.txt"]);
  expect(spawned[0].map((x) => x.replaceAll("\\", "/"))).toEqual(["bun", path.join(dir, "names.js").replaceAll("\\", "/")]);
  expect(fs.readFileSync(path.join(dir, "words.txt"), "utf8").split("\n").length).toBe(50001);
});

test("page part check: a degoog update that wiped layout.html's block or the psl file is reported in Settings", async () => {
  const srv = await import("../files/index.js");
  const ok = '<body>x<script defer src="/public/ct/psl.0123456789ab.js" id="ct-psl"></script>\n<script type="module" id="ct-inline">const a=1;\n</script>\n</body>';
  const yes = () => true, no = () => false;
  expect(srv.pagePartMissing(ok, yes)).toBe(false);
  expect(srv.pagePartMissing(ok, no)).toBe(true); // psl file gone
  expect(srv.pagePartMissing("<body>stock degoog page</body>", yes)).toBe(true);
  expect(srv.pagePartMissing('<script type="module" id="ct-inline">x\n</script>', yes)).toBe(true); // v49 block, no psl tag
  expect(srv.pagePartMissing(undefined, yes)).toBe(false); // unreadable: no warning
  // Same tags inline.js writes
  const inl = fs.readFileSync(new URL("../files/inline.js", import.meta.url), "utf8");
  expect(inl).toContain('id="ct-psl"></script>\\n<script type="module" src="${ctUrl}" id="ct-inline"></script>');
  // Page script as a cached file (current installs)
  const ext = '<head><link rel="modulepreload" href="/public/ct/ct.aaaaaaaaaaaa.js" id="ct-pre">\n</head><body><script defer src="/public/ct/psl.0123456789ab.js" id="ct-psl"></script>\n<script type="module" src="/public/ct/ct.aaaaaaaaaaaa.js" id="ct-inline"></script></body>';
  expect(srv.pagePartMissing(ext, yes)).toBe(false);
  expect(srv.pagePartMissing(ext, (p) => !p.includes("/ct.aaaa"))).toBe(true); // page script file gone
  expect(srv.PAGE_MISSING).toBe(false); // no layout.html in tests
  expect(srv.default.description.startsWith("Google-style")).toBe(true);
});

test("self-check fixes: subclass type (suspension bridge), Wikidata next item when the top one has no value, reasons", async () => {
  const srv = await import("../files/index.js");
  const snak = (value, extra = {}) => ({ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value } }, ...extra });
  const item = (id) => snak({ "entity-type": "item", id });
  const ggb = { claims: { P31: [item("Q12570")], P131: [item("Q62")] }, sitelinks: { enwiki: { title: "Golden Gate Bridge" } } };
  expect(srv.kpPlan(ggb).type).toBe("");
  expect(srv.kpPlan(ggb, { Q12570: ["Q12280"] }).type).toBe("structure");
  // population: top hit has no P1082 and a qualifier without a value -> second hit answers
  const claim = { rank: "normal", mainsnak: { snaktype: "value", datavalue: { value: { amount: "+302971", unit: "1" } } }, qualifiers: { P585: [{ snaktype: "somevalue" }] } };
  srv.default.init({ id: "clean-titles", fetch: async (u) => {
    const p = new URL(u).searchParams;
    if (p.get("action") === "wbsearchentities") return new Response(JSON.stringify({ search: [{ id: "Q1", label: "Pittsburgh" }, { id: "Q1342", label: "Pittsburgh", description: "city" }] }));
    if (p.get("action") === "wbgetclaims") return new Response(JSON.stringify({ claims: p.get("entity") === "Q1342" ? { P1082: [claim] } : {} }));
    return new Response("", { status: 404 });
  } });
  const d = await srv.wdFor("population", "pittsburgh x");
  expect(d.v[0].amount).toBe("+302971");
  expect(d.v[0].asOf).toBeUndefined();
  srv.default.init({ id: "clean-titles", fetch: async () => new Response("", { status: 403 }) });
  expect(await srv.wdFor("population", "nowhere y")).toBe(null);
  expect(srv.WHY.wd).toContain("http 403");
});

test("video still for YouTube cards: only an 11-character id, signed for degoog's image proxy", async () => {
  const srv = await import("../files/index.js");
  srv.default.init({ id: "clean-titles", signProxyUrl: (u) => `/api/proxy/image?url=${encodeURIComponent(u)}&sig=s` });
  const r = await srv.default.execute("bridge yt id=8lnlUrHBqOE");
  expect(JSON.parse(r.html.replace(/&amp;/g, "&")).to).toBe("/api/proxy/image?url=https%3A%2F%2Fi.ytimg.com%2Fvi%2F8lnlUrHBqOE%2Fhqdefault.jpg&sig=s");
  const bad = await srv.default.execute("bridge yt id=..%2Fetc");
  expect(JSON.parse(bad.html).status).toBe(400);
});

test("net: a 403 is asked once more through degoog's curl-impersonate transport (only when asked for)", async () => {
  const srv = await import("../files/index.js");
  const seen = [];
  srv.default.init({ id: "clean-titles", fetch: async (u, init, transport) => { seen.push(transport || "fetch"); return transport === "curl-impersonate" ? new Response("ok") : new Response("", { status: 403 }); } });
  expect((await srv.net("https://x.test/", { imp: true })).text).toBe("ok");
  expect(seen).toEqual(["fetch", "curl-impersonate"]);
  expect((await srv.net("https://x.test/")).status).toBe(403);
  expect(seen.length).toBe(3);
});

test("load timings: only numbers kept, last 60, nothing else stored", async () => {
  const srv = await import("../files/index.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-perf-"));
  srv.default.init({ id: "clean-titles", dir });
  const body = JSON.stringify({ dev: "phone", nav: { wait: 0, dns: 12, ready: 340, type: "navigate", q: "secret search" }, search: { wait: 900, total: 420, url: "x" } });
  await srv.default.execute(`bridge perf ${new URLSearchParams({ __body: body })}`);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, "perf.json"), "utf8"));
  expect(saved[0].dev).toBe("phone");
  expect(saved[0].nav).toEqual({ wait: 0, dns: 12, ready: 340, type: "navigate" });
  expect(JSON.stringify(saved)).not.toContain("secret");
});

test("server: DOI prefixes, trending words, slow rank kept for the next request", async () => {
  const srv = await import("../files/index.js");
  expect(srv.doiPrefixOf("https://doi.org/10.9999/abc.1")).toBe("10.9999");
  expect(srv.doiPrefixOf("https://example.com/10.9999/abc")).toBe("");
  expect(srv.trendWords(["Main_Page", "Special:Search", "Kalimba", "Taylor_Swift", "AI", "2026_in_film", "Dune_(2021_film)"]).sort()).toEqual(["ai", "dune", "film", "kalimba", "swift", "taylor"].sort());
  // Fake network: Crossref answers at once; ct-vision answers after 2.2 s (longer than the 1.6 s wait)
  const real = globalThis.fetch; let ranks = 0, rankAt = 0;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u === "https://doi.org/10.9999/x.1") return new Response("", { status: 302, headers: { location: "https://press.acme.org/article/x1" } });
    if (u.startsWith("https://press.acme.org/")) return new Response("<html>paper</html>", { status: 200 });
    if (u.includes("/rank")) { ranks++; await new Promise((r) => setTimeout(r, 2200)); rankAt = Date.now(); return new Response(JSON.stringify({ s: [0.9, 0.1], ms: 2200 })); }
    return new Response("", { status: 404 });
  };
  srv._setVis("http://ct-vision:8077"); // an earlier test's search may have marked ct-vision down (M2 vectors)
  const tdir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-doi-"));
  srv.default.init({ id: "clean-titles", dir: tdir, fetch: globalThis.fetch });
  try {
    const mk = () => ({ results: [{ url: "https://doi.org/10.9999/x.1", title: "A study of kalimba", snippet: "Kalimba tines vibrate." }, { url: "https://example.com/a", title: "B", snippet: "Other." }] });
    const a = mk(); await globalThis.__ctResults(a, "kalimba physics", { type: "science" });
    expect(a.results[0].ctPub).toBe("press.acme.org"); // the site the DOI leads to (v121)
    expect(a.ctPub).toBe(1);
    expect(a.ctAi).toBeUndefined(); // too slow for this response...
    // task 141 (audit tests 9): until the slow answer is in (was a fixed 1 s), plus a tick for the server to keep it
    for (let t0 = Date.now(); !rankAt && Date.now() - t0 < 3000;) await new Promise((r) => setTimeout(r, 10));
    await new Promise((r) => setTimeout(r, 20));
    const b = mk(); await globalThis.__ctResults(b, "kalimba physics", { type: "science" });
    expect(b.ctAi).toBe(1); // ...but kept, so the same results one request later have it at once
    expect(b.results[0].ctRel).toBe(0.9);
    expect(ranks).toBe(1);
  } finally { globalThis.fetch = real; }
}, 15000);

test("server: product panel: manufacturer makes a product, dates to the month, launch price by currency label, infobox specs", async () => {
  const srv = await import("../files/index.js");
  const snak = (value) => ({ rank: "normal", mainsnak: { snaktype: "value", datavalue: { value } } });
  const item = (id) => snak({ "entity-type": "item", id });
  const ph = { claims: { P31: [item("Q19723451")], P176: [item("Q312")], P577: [snak({ time: "+2023-09-22T00:00:00Z", precision: 11 })], P2669: [snak({ time: "+2024-09-00T00:00:00Z", precision: 10 })], P2284: [snak({ amount: "+999", unit: "http://www.wikidata.org/entity/Q4917" })], P2928: [snak({ amount: "+8", unit: "http://www.wikidata.org/entity/Q79738" })], P856: [snak("https://www.apple.com/iphone-15-pro/")] }, sitelinks: { enwiki: { title: "iPhone 15 Pro" } } };
  const plan = srv.kpPlan(ph);
  expect(plan.type).toBe("product");
  expect(plan.site).toBe("https://www.apple.com/iphone-15-pro/");
  expect(plan.rows.map((r) => [r.k, srv.kpText(r, { Q312: "Apple", Q4917: "United States dollar", Q79738: "gigabyte" })])).toEqual([["Released", "Sep 22, 2023"], ["Price", "$999"], ["Made by", "Apple"], ["Memory", "8 GB"]]);
  // A company is still a company, not a product
  expect(srv.kpPlan({ claims: { P31: [item("Q4830453")], P1716: [item("Q1")] } }).type).toBe("company");
  const wt = `'''iPhone 15 Pro''' {{Infobox mobile phone
| name = iPhone 15 Pro
| released = {{Start date|2023|9|22}}<ref>{{cite web|url=x|title=y}}</ref>
| discontinued = {{End date|2024|9|9}}
| price = 15 Pro: {{US$|999}}<br />15 Pro Max: {{US$|1199}}
| soc = [[Apple A17 Pro|Apple A17 Pro]]
| memory = 8&nbsp;GB [[LPDDR5]]
| storage = {{ubl|128 GB|256 GB|512 GB|1 TB}}
| weight = {{convert|187|g|oz|abbr=on}}
| display = 6.1 in<!-- note -->
| colors = Black Titanium
}}
The iPhone 15 Pro is...`;
  expect(srv.kpInfobox(wt)).toEqual([{ k: "Released", v: "Sep 22, 2023" }, { k: "Price", v: "15 Pro: $999, 15 Pro Max: $1199" }, { k: "Processor", v: "Apple A17 Pro" }, { k: "Memory", v: "8 GB LPDDR5" }, { k: "Storage", v: "128 GB, 256 GB, 512 GB, 1 TB" }, { k: "Weight", v: "187 g" }, { k: "Display", v: "6.1 in" }]);
  expect(srv.kpInfobox("no infobox here")).toEqual([]);
});

import { NEEDS, needsParse } from "../files/index.js";
test("needs: one batched pass parses into format shares, needs and block fits", () => {
  const n = Object.values(NEEDS).reduce((a, [, o]) => a + Object.keys(o).length, 0);
  const v = needsParse(Array.from({ length: n }, (_, i) => (i === 0 ? 0.6 : 0.2)));
  expect(v.f.video + v.f.image + v.f.text).toBeCloseTo(1);
  expect(v.f.video).toBeCloseTo(0.6);
  expect(Object.keys(v.n)).toContain("fresh");
  expect(Object.keys(v.b)).toContain("forums");
  expect(needsParse([0.1])).toBe(null);
});

// v291 (task 41, Round 2 rule 13 drug card): FDA label -> Side effects (its "most common" list) + OTC Used for (Purpose)
test("fdaFacts: common side effects from the label's own list, OTC purpose as Used for, nothing guessed", async () => {
  const srv = await import("../files/index.js");
  expect(srv.fdaSide(["6 ADVERSE REACTIONS The following adverse reactions are discussed elsewhere. Most common adverse reactions (>5%) are diarrhea, nausea/vomiting, flatulence, asthenia, indigestion, abdominal discomfort, and headache. (6.1)"])).toEqual(["diarrhea", "nausea/vomiting", "flatulence"]);
  expect(srv.fdaSide("The most common adverse reactions (≥5% and twice placebo) in pooled placebo-controlled trials were nausea, diarrhea/loose stool, tremor, dyspepsia, decreased appetite, hyperhidrosis, ejaculation failure, and decreased libido.")).toEqual(["nausea", "diarrhea/loose stool", "tremor"]);
  expect(srv.fdaSide("Adverse reactions were reported in clinical trials. Seizures may occur.")).toEqual([]);
  expect(srv.fdaPurpose(["Purpose Pain reliever/fever reducer"])).toBe("Pain reliever/fever reducer");
  expect(srv.fdaPurpose(["Purpose Antihistamine"])).toBe("Antihistamine");
  expect(srv.fdaPurpose(["This product is used to relieve pain. It also reduces fever and is great for headaches of all sorts."])).toBe("");
  expect(srv.fdaFacts({ results: [{ purpose: ["Purpose Pain reliever/fever reducer"] }, { adverse_reactions: ["Most common adverse reactions (incidence >5%) are diarrhea, nausea and headache."] }] })).toEqual({ used: "Pain reliever/fever reducer", side: "diarrhea, nausea, headache" });
  expect(srv.fdaFacts(null)).toEqual({ used: "", side: "" });
  expect(srv.fdaUrl("Ibuprofen")).toBe('https://api.fda.gov/drug/label.json?search=openfda.generic_name%3A%22ibuprofen%22+openfda.brand_name%3A%22ibuprofen%22&limit=5');
  expect(srv.fdaUrl("x")).toBe("");
});

test("M2: first-screen cutoff store keeps a running median", async () => {
  const fs2 = await import("node:fs"), os2 = await import("node:os"), path2 = await import("node:path");
  const srv2 = await import("../files/index.js");
  srv2._setDegoog({}, fs2.mkdtempSync(path2.join(os2.tmpdir(), "ct-cut-")));
  srv2.default.configure({ personal: true }); // M1: kept only with Personalized results on
  srv2._cutReset();
  expect(srv2.cutNow()).toBe(null);
  for (const w of [0.3, 0.1, 0.2]) expect(srv2.cutAdd(w)).toBe(true);
  expect(srv2.cutAdd("x")).toBe(false);
  expect(srv2.cutAdd(3)).toBe(false);
  expect(srv2.cutNow()).toBeCloseTo(0.2);
  const r = srv2.routes.find((x) => x.path === "/cut");
  const j = await (await r.handler(new Request("http://local/cut?w=0.4"))).json();
  expect(j.cut).toBeCloseTo(0.25);
  srv2._cutReset();
  expect(srv2.cutNow()).toBeCloseTo(0.25); // read back from cut.json
  srv2.default.configure({});
});

test("task 244: the shaped answers are gone: no /shape route, no shape group in the needs call, old profiles folded", async () => {
  const S = await import("../files/index.js");
  expect(S.shapeParse).toBeUndefined();
  expect(S.shapeFor).toBeUndefined();
  expect(S.routes.some((r) => r.path === "/shape")).toBe(false);
  expect(S.routes.some((r) => r.path === "/aiw")).toBe(true); // the checked answer they get instead
  expect(Object.keys(S.NEEDS)).toEqual(["f", "n", "b"]); // one fewer reranker group per search
  const n = S.needsParse(Array.from({ length: Object.values(S.NEEDS).reduce((a, [, o]) => a + Object.keys(o).length, 0) }, () => 0.5));
  expect(n.s).toBeUndefined();
  expect(Object.values(n.f).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  // learn.json saved before the cut: "video|doing|steps" and "video|doing|plain" are one profile now
  const L = S.learnFold({ log: [{ t: 1, q: "a", k: "video|doing|steps", open: "" }], stat: { "video|doing|steps": { video: 2 }, "video|doing|plain": { video: 1, forums: 1 }, "text|knowing": { web: 3 } } });
  expect(L.stat).toEqual({ "video|doing": { video: 3, forums: 1 }, "text|knowing": { web: 3 } });
  expect(L.log[0].k).toBe("video|doing");
});

import { median, rankWait } from "../files/index.js";
test("search time: the reranker wait is skipped once its measured median run is over the wait", () => {
  expect(median([])).toBe(null);
  expect(median([3, 1, 2])).toBe(2);
  expect(rankWait([])).toBe(1600); // nothing measured: wait as before
  expect(rankWait([400, 500, 600, 700, 800])).toBe(1600); // fast model: the race returns as soon as it answers
  expect(rankWait([2500, 2600, 2700, 2400, 3000])).toBe(0); // slow model: waiting would time out anyway
  expect(rankWait([2500, 2600])).toBe(1600); // too few runs to judge
});

import { needsKey, nudgeNeeds, learnFactors, learnWindow, sameParse, learnSearch, learnOpen, learnNudge, _learnReset } from "../files/index.js";
test("M5: profile key, factors and nudge keep each group's total; no solves = unchanged", () => {
  const n = { f: { video: 0.5, image: 0.1, text: 0.4 }, n: { doing: 0.9, knowing: 0.2 }, s: { steps: 0.6, plain: 0.1 }, b: { forums: 0.2, web: 0.5, answer: 0.3 } };
  expect(needsKey(n)).toBe("video|doing"); // task 244: the answer shape is no longer part of the profile
  expect(learnFactors({}, ["a", "b"])).toEqual({ a: 1, b: 1 });
  expect(nudgeNeeds(n, {})).toEqual(n);
  const m = nudgeNeeds(n, { answer: 4 });
  expect(m.b.answer).toBeGreaterThan(n.b.answer);
  expect(m.b.forums + m.b.web + m.b.answer).toBeCloseTo(1, 6);
  expect(m.f).toEqual(n.f);
  expect(sameParse("SAME.")).toBe("same");
  expect(sameParse("next question")).toBe("next");
  expect(learnWindow([{ t: 0 }, { t: 10 }])).toBe(null);
  expect(learnWindow([0, 10, 30, 60, 100, 150].map((t) => ({ t })))).toBe(30);
});
test("M5: a same-need search right after leaves the first unsolved; a next question credits the block opened", async () => {
  _learnReset();
  const n = { f: { video: 0.2, text: 0.8 }, n: { knowing: 0.9 }, s: { plain: 1 }, b: { forums: 0.3, web: 0.4, answer: 0.3 } };
  const ask = (v) => async () => v;
  let t = 0;
  for (const q of ["a", "b", "c", "d", "e", "f"]) await learnSearch(q, n, (t += 600000), ask("next")); // gaps of 10 min: window 10 min
  learnOpen("f", "forums");
  await learnSearch("f again", n, (t += 60000), ask("same")); // 1 min later, same need: no credit
  expect(learnNudge(n)).toEqual(n);
  learnOpen("f again", "forums");
  await learnSearch("g", n, (t += 60000), ask("next")); // solved: forums credited
  const m = learnNudge(n);
  expect(m.b.forums).toBeGreaterThan(n.b.forums);
  expect(learnOpen("zzz", "forums")).toBe(false);
  expect(learnOpen("g", "nonsense")).toBe(false);
  _learnReset();
});

// M6 product panel: one page's Product JSON-LD, and pages merged (maker page leads, price range across sellers)
import { productFrom, productMerge } from "../files/index.js";
test("product: JSON-LD read and merged across pages", () => {
  const ld = (o) => `<html><head><script type="application/ld+json">${JSON.stringify(o)}</script></head></html>`;
  const maker = productFrom(ld({ "@type": "Product", name: "DBR10 Powered Speaker", brand: { "@type": "Brand", name: "Yamaha" }, image: "https://usa.yamaha.com/dbr10.jpg", releaseDate: "2016-01-21", additionalProperty: [{ name: "Power", value: "700", unitText: "W" }, { name: "Woofer", value: "10 in" }] }), "https://usa.yamaha.com/products/dbr10");
  const shop = productFrom(ld({ "@context": "https://schema.org", "@graph": [{ "@type": "Product", name: "Yamaha DBR10 10\" Powered Speaker", brand: "Yamaha", offers: { "@type": "AggregateOffer", lowPrice: "299.99", highPrice: "349.99", priceCurrency: "USD" }, aggregateRating: { ratingValue: 4.7, reviewCount: 312 } }] }), "https://www.sweetwater.com/dbr10");
  const other = productFrom(ld({ "@type": "Product", name: "DXR12 mkII", brand: "Yamaha", offers: { price: 899, priceCurrency: "USD" } }), "https://shop.com/dxr12");
  expect(productFrom("<html><p>no product</p></html>")).toBeNull();
  const p = productMerge([shop, maker, other], [0.9, 0.8, 0.2]);
  expect(p.name).toBe("DBR10 Powered Speaker"); // maker page leads
  expect(p.img).toBe("https://usa.yamaha.com/dbr10.jpg");
  expect(p.price).toBeNull(); // v104: stores' prices never shown, and the maker page lists none
  const makerPriced = productFrom(ld({ "@type": "Product", name: "DBR10 Powered Speaker", brand: "Yamaha", offers: { price: 329, priceCurrency: "USD" } }), "https://usa.yamaha.com/dbr10");
  expect(productMerge([shop, makerPriced], [0.9, 0.8]).price).toEqual({ lo: 329, hi: 329, cur: "USD", list: true, us: ["https://usa.yamaha.com/dbr10"] }); // the maker's list price
  expect(p.rating.n).toBe(312);
  expect(p.rel).toMatch(/2016/);
  expect(p.specs[0]).toEqual(["Power", "700 W"]);
  expect(p.from).not.toContain("shop.com"); // a different product stays out
});

// v104 glance card sources: a top result that is a repo/package/paper
import { srcKind, srcCard, aiWith as srvAiWith } from "../files/index.js";
test("glance: repo/package/paper kinds and cards from their APIs", () => {
  expect(srcKind("https://github.com/oven-sh/bun")).toEqual({ kind: "github", id: "oven-sh/bun" });
  expect(srcKind("https://github.com/topics/search")).toBeNull();
  expect(srcKind("https://www.npmjs.com/package/@types/node")).toEqual({ kind: "npm", id: "@types/node" });
  expect(srcKind("https://pypi.org/project/requests/")).toEqual({ kind: "pypi", id: "requests" });
  expect(srcKind("https://doi.org/10.1038/nature14539")).toEqual({ kind: "paper", id: "10.1038/nature14539" });
  expect(srcKind("https://example.com/10.1038/x")).toBeNull();
  const now = Date.parse("2026-11-28T00:00:00Z");
  const g = srcCard("github", "oven-sh/bun", { full_name: "oven-sh/bun", description: "Fast JS runtime", stargazers_count: 80000, pushed_at: "2026-11-27T00:00:00Z", language: "Zig", license: { spdx_id: "MIT" }, html_url: "https://github.com/oven-sh/bun" }, {}, now);
  expect(g.facts.slice(0, 3)).toEqual([{ k: "Stars", v: "80,000" }, { k: "Last update", v: "yesterday" }, { k: "Language", v: "Zig" }]);
  expect(g.act).toEqual({ t: "Open repo", u: "https://github.com/oven-sh/bun" });
  expect(srcCard("npm", "x", { name: "left-pad", version: "1.3.0", license: "WTFPL" }, { dl: 1234 }).facts[1]).toEqual({ k: "Weekly downloads", v: "1,234" });
  expect(srcCard("paper", "10.1/x", { title: "Deep learning", publication_year: 2015, authorships: [{ author: { display_name: "Y. LeCun" } }, { author: { display_name: "Y. Bengio" } }], cited_by_count: 50000, open_access: { is_oa: false } }).what).toBe("Y. LeCun et al., 2015");
  expect(srcCard("github", "a/b", null)).toBeNull();
});

// v121: DOI landing pages that redirect without a 3xx
test("doiLanding: meta refresh and redirectURL fields", async () => {
  const srv = await import("../files/index.js");
  expect(srv.doiLanding('<meta http-equiv="refresh" content="0;URL=https://www.sciencedirect.com/science/article/pii/X">', "https://linkinghub.elsevier.com/retrieve/pii/X")).toBe("https://www.sciencedirect.com/science/article/pii/X");
  expect(srv.doiLanding('<input type="hidden" name="redirectURL" value="https%3A%2F%2Fwww.sciencedirect.com%2Fscience%2Farticle%2Fpii%2FX">', "https://linkinghub.elsevier.com/")).toBe("https://www.sciencedirect.com/science/article/pii/X");
  expect(srv.doiLanding("<html>no redirect</html>", "https://a.org/")).toBe("");
});

test("early listener (v137): degoog's stream asks go to the hooked /api/search, replayed as events, kept per search", async () => {
  const s = fs.readFileSync(new URL("../files/inline.js", import.meta.url), "utf8");
  const a = s.indexOf("const early = `") + 15, b = s.indexOf("`;\n", a);
  const code = eval("`" + s.slice(a, b) + "`");
  const calls = [];
  const g = { location: { href: "http://x.test/search?q=hello", origin: "http://x.test" }, window: {} };
  g.window.fetch = async (u) => { calls.push(String(u)); return new Response(JSON.stringify({ results: [{ url: "https://a.com/x", title: "Hello", ctRel: 0.9 }], ctAi: 1, engineTimings: [{ name: "bing", time: 5, resultCount: 1 }], totalTime: 5, relatedSearches: [] })); };
  const A = new Map();
  new Function("location", "window", "globalThis", code)(g.location, g.window, { __ctAIW: A, __ctPUBW: new Map() });
  const t = await (await g.window.fetch("http://x.test/api/search/stream?q=hello&type=engine%3Aforums", { headers: {} })).text();
  expect(t.split("\n\n").filter(Boolean).map((x) => x.split("\n")[0])).toEqual(["event: engine-result", "event: results-settled", "event: done"]);
  expect(JSON.parse(t.split("\n\n")[0].split("\n")[1].slice(6)).results.length).toBe(1);
  await g.window.fetch("http://x.test/api/search/stream?q=hello&type=engine%3Aforums", { headers: {} });
  expect(calls).toEqual(["http://x.test/api/search?q=hello&type=engine%3Aforums"]); // second visit: from the page's copy
  expect(A.get("a.com/x").p).toBe(0.9);
  await g.window.fetch("http://x.test/api/search/stream?q=bye", { headers: {} });
  expect(calls.length).toBe(2);
  // an uploaded picture keeps degoog's own stream
  await g.window.fetch("http://x.test/api/search/stream", { method: "POST", headers: {}, body: JSON.stringify({ query: "bye", image: "data:x" }) });
  expect(calls[2]).toBe("http://x.test/api/search/stream");
});

// v149 ⚑: the product card's data comes with the results (ctProd), so the page can put the card on top before paint
test("server: product card data rides with the results", async () => {
  const srv = await import("../files/index.js");
  const real = globalThis.fetch;
  const ld = (o) => `<html><head><script type="application/ld+json">${JSON.stringify(o)}</script></head></html>`;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.startsWith("https://shop.example.com/")) return new Response(ld({ "@type": "Product", name: "Acme ZX40 Powered Speaker", brand: "Acme", aggregateRating: { ratingValue: 4.7, reviewCount: 312 }, additionalProperty: [{ name: "Power", value: "700", unitText: "W" }, { name: "Woofer", value: "10 in" }] }), { status: 200, headers: { "content-type": "text/html" } });
    if (u.startsWith("https://forum.example.org/")) return new Response("<html><p>thread</p></html>", { status: 200, headers: { "content-type": "text/html" } });
    return new Response("", { status: 404 });
  };
  const tdir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-prod-"));
  srv.default.init({ id: "clean-titles", dir: tdir, fetch: globalThis.fetch });
  try {
    const result = { results: [{ url: "https://forum.example.org/t/1" }, { url: "https://shop.example.com/zx40" }] };
    await srv.prodWith(result, "acme zx40", result.results, async () => true);
    expect(result.ctProd.n).toBe("acme zx40");
    expect(result.ctProd.v.name).toBe("Acme ZX40 Powered Speaker");
    expect(result.ctProd.v.specs[0]).toEqual(["Power", "700 W"]);
    const none = { results: [{ url: "https://forum.example.org/t/2" }] };
    await srv.prodWith(none, "acme thread", none.results, async () => true);
    expect(none.ctProd).toBeUndefined(); // no product page among them: nothing sent
  } finally { globalThis.fetch = real; }
}, 15000);

// v152: engine health on /status comes from degoog's own engineTimings, per engine, with why an engine came back empty
test("server: engine health counts which engines answered, and why one didn't", async () => {
  const srv = await import("../files/index.js");
  let posted = 0; const was = globalThis.__ctStatusSoon; globalThis.__ctStatusSoon = () => { posted++; };
  const run = (sp) => globalThis.__ctResults({ results: [], engineTimings: [{ name: "bing", time: 600, resultCount: 9, status: "ok" }, sp] }, "x", { type: "videos" });
  await run({ name: "startpage", time: 500, resultCount: 10, status: "ok" });
  await run({ name: "startpage", time: 2000, resultCount: 0, status: "error", errorReason: "captcha" });
  const e = srv.engStatus();
  expect(e.bing).toEqual({ n: 2, empty: 0, ms: 600, p90: 600 });
  expect(e.startpage).toEqual({ n: 2, empty: 1, ms: 500, p90: 2000, why: "captcha" }); // task 250: p90 counts the failed wait too
  expect(posted).toBe(1); // Startpage starting to fail is posted at once
  await run({ name: "startpage", time: 2000, resultCount: 0, status: "error", errorReason: "captcha" });
  expect(posted).toBe(1); // still failing: nothing new to post
  globalThis.__ctStatusSoon = was;
  // task 250: kept with the saved counters, so an install doesn't start every engine at n 0
  expect(srv.ctrSnap().eng.startpage.length).toBe(3);
  srv.engPut({ "Slow Papers": [{ ok: false, ms: 5000, why: "Engine timeout" }, { ok: true, ms: 4400 }] });
  expect(srv.engStatus()["Slow Papers"]).toMatchObject({ n: 2, empty: 1, p90: 5000, why: "Engine timeout" });
});

// v153: Google's (Startpage's) order leads; agreement between engines never beats it; site rules and pictures still win
test("server: Google's order leads the merge, other engines only fill in", async () => {
  const srv = await import("../files/index.js");
  const R = (url, score, ctPos, extra = {}) => ({ url, score, ctBase: score, ctPos, ...extra });
  const res = { results: [
    R("a", 23, { Bing: 1, Startpage: 4 }),       // two engines agree: degoog's #1
    R("b", 18, { Bing: 0 }),                     // Bing only
    R("c", 10, { Startpage: 0 }),                // Google's #1 explainer
    R("d", 9, { Startpage: 1, Wikipedia: 0 }),
    R("e", 30, { Bing: 5 }, { ctBase: 5 }),      // a preferred site (rule +25)
    R("f", -40, { Startpage: 2 }, { ctBase: 8 }), // a lowered site
    R("p", 1, { "Startpage Images": 0 }, { visual: true }),
  ] };
  expect(srv.googleLead(res)).toBe(true);
  // task 88: stored Prefer/Lower no longer apply: Google's order, then the rest by degoog's score before rules
  expect(res.results.map((r) => r.url)).toEqual(["p", "c", "d", "f", "a", "b", "e"]);
  const none = { results: [R("x", 5, { Bing: 1 }), R("y", 9, { Bing: 0 })] };
  expect(srv.googleLead(none)).toBe(false); // Google didn't answer: degoog's order stays
  expect(none.results.map((r) => r.url)).toEqual(["x", "y"]);
  expect(srv.googleLead({ results: [R("z", 1, null)] })).toBe(false);
});

// v155 ⚑: the page's background searches (People also ask answers) never clear this search's AI verdicts or cached
// answers, and one for another question is not read into them
test("early listener: background searches keep the page's own search", async () => {
  const s = fs.readFileSync(new URL("../files/inline.js", import.meta.url), "utf8");
  const a = s.indexOf("const early = `") + 15, b = s.indexOf("`;\n", a);
  const code = eval("`" + s.slice(a, b) + "`");
  const calls = [];
  const g = { location: { href: "http://x.test/search?q=acme+idiom", origin: "http://x.test" }, window: {} };
  g.window.fetch = async (u) => { calls.push(String(u)); const q = new URL(String(u)).searchParams.get("q"); return new Response(JSON.stringify({ results: [{ url: "https://a.com/x", title: "A", ctRel: q === "acme idiom" ? 0.9 : 0.1, ctBest: { s: `For ${q}.`, p: 0.8 } }], ctAi: 1, engineTimings: [] })); };
  const A = new Map();
  new Function("location", "window", "globalThis", code)(g.location, g.window, { __ctAIW: A, __ctPUBW: new Map() });
  await g.window.fetch("http://x.test/api/search/stream?q=acme+idiom", { headers: {} });
  await new Promise((r) => setTimeout(r, 10));
  expect(A.get("a.com/x").p).toBe(0.9);
  await g.window.fetch("http://x.test/api/search?q=what%20is%20an%20acme%20idiom", { headers: { "X-CT-BG": "1" } });
  await new Promise((r) => setTimeout(r, 10));
  expect(A.get("a.com/x").p).toBe(0.9); // not cleared, not overwritten by the question's verdict
  await g.window.fetch("http://x.test/api/search/stream?q=acme+idiom", { headers: {} });
  expect(calls.filter((c) => c.includes("q=acme")).length).toBe(1); // this search's answer still kept
  await g.window.fetch("http://x.test/api/search/stream?q=other", { headers: {} });
  await new Promise((r) => setTimeout(r, 10));
  expect(A.get("a.com/x").p).toBe(0.1); // a real new search still starts fresh
});

test("M2: each distinct search gets one meaning vector line (ct-vision /embed), cached; down -> none, retried next time", async () => {
  const srv = await import("../files/index.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-emb-"));
  srv._setDegoog({ readDomainLists: async () => ({ domainBlockList: "", domainScoreList: "", domainReplaceList: "" }), writeDomainList: async () => {}, setSettings: async () => {} }, dir);
  srv.default.init({ id: "clean-titles", dir });
  srv.default.configure({ personal: true });
  let calls = 0, up = false;
  const fake = Bun.serve({ port: 0, async fetch(req) {
    if (req.method !== "POST") return Response.json({ ok: true });
    if (!up) return new Response("no", { status: 503 });
    calls++;
    const b = await req.json();
    return Response.json({ v: b.q.map((q) => Buffer.from(q.padEnd(8, "x").slice(0, 8)).toString("base64")), model: "Qwen/Qwen3-Embedding-0.6B", dim: 4 });
  } });
  srv._setVis(`http://127.0.0.1:${fake.port}`);
  const res = () => ({ results: [{ url: "https://a.com/x", ctPos: { startpage: 1 } }] });
  const log = () => fs.readFileSync(path.join(dir, "personal", "log.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const settle = () => new Promise((r) => setTimeout(r, 120));
  // ct-vision answers 503 (no embed model): the search is kept, no vector
  expect(srv.recSearch(res(), "Rust traits", {})).toBe(true); await settle();
  expect(log().map((e) => e.k)).toEqual(["s"]);
  up = true;
  srv._setVis(`http://127.0.0.1:${fake.port}`);
  // Up: the same words get their vector now (retried), once; a repeat search adds no second vector
  expect(srv.recSearch(res(), "rust  TRAITS", {})).toBe(true); await settle();
  expect(srv.recSearch(res(), "rust traits", {})).toBe(true); await settle();
  expect(srv.recSearch(res(), "go generics", {})).toBe(true); await settle();
  const L = log();
  expect(L.map((e) => e.k)).toEqual(["s", "s", "e", "s", "s", "e"]);
  expect(L[2]).toMatchObject({ k: "e", q: "rust traits", m: "Qwen/Qwen3-Embedding-0.6B" });
  expect(typeof L[2].v).toBe("string");
  expect(calls).toBe(2);
  expect(srv.persStatus().vectors).toBe(2);
  // embFor keeps order, caches, and marks the model
  const e = await srv.embFor(["go generics", "new one"]);
  expect(e.length).toBe(2); expect(e.m).toBe("Qwen/Qwen3-Embedding-0.6B"); expect(calls).toBe(3);
  srv.default.configure({});
  await srv._sitesIdle(); await srv._sitesIdle();
  expect(srv.persStatus()).toMatchObject({ on: false, vectors: 0 });
  srv._setVis("http://ct-vision:8077");
  fake.stop(true);
});

test("M2b: this tab's earlier searches pick the meaning only when they pull toward exactly one (signs, no thresholds)", async () => {
  const srv = await import("../files/index.js");
  // newest earlier search pulls toward meaning 1 only -> 1
  expect(srv.ctxWalk([0.5, 0.5], [[0.4, 0.7]])).toBe(1);
  // newest is about something else (pulls toward none) -> stop, even if an older one would pick
  expect(srv.ctxWalk([0.5, 0.5], [[0.3, 0.4], [0.9, 0.1]])).toBe(-1);
  // newest is related but just as ambiguous (pulls toward both) -> the one before decides
  expect(srv.ctxWalk([0.5, 0.5], [[0.6, 0.6], [0.4, 0.8]])).toBe(1);
  expect(srv.ctxWalk([0.5, 0.5], [])).toBe(-1);
  // end to end with a fake ct-vision: 2-d unit vectors in fp16 (snake = x, language = y)
  const h = (x) => { const b = Buffer.alloc(2); b.writeUInt16LE(x); return b; };
  const ONE = 0x3c00, ZERO = 0, HALF = 0x3800, S87 = 0x3aee; // 1, 0, 0.5, ~0.866
  const vec = (a, b) => Buffer.concat([h(a), h(b)]).toString("base64");
  const V = { "python": vec(S87, HALF), "Python: genus of snakes": vec(ONE, ZERO), "Python: programming language": vec(ZERO, ONE), "pandas dataframe\npython": vec(HALF, S87), "weather\npython": vec(ZERO, ZERO) };
  const fake = Bun.serve({ port: 0, async fetch(req) { if (req.method !== "POST") return Response.json({ ok: true }); const b = await req.json(); return Response.json({ v: b.q.map((q) => V[q] || vec(ZERO, ZERO)), model: "m" }); } });
  srv._setVis(`http://127.0.0.1:${fake.port}`);
  const alts = [{ id: "Q1", label: "Python", desc: "genus of snakes" }, { id: "Q2", label: "Python", desc: "programming language" }];
  expect(await srv.ctxFor("python", ["pandas dataframe"], alts)).toBe("Q2");
  expect(await srv.ctxFor("python", ["weather"], alts)).toBe("");
  expect(await srv.ctxFor("python", [], alts)).toBe("");
  expect(await srv.ctxFor("python", ["pandas dataframe"], alts.slice(0, 1))).toBe("");
  srv._setVis("http://ct-vision:8077");
  fake.stop(true);
});

// v160 ⚑: a niche subtopic got two off-topic Web results while its Top stories had the right pages
test("server: thin Web results look wider (plain words + news), keeping only what the reranker finds on topic", async () => {
  const srv = await import("../files/index.js");
  expect(srv.relaxQ("can acme widget sneaky mode?")).toBe("acme widget sneaky mode");
  expect(srv.relaxQ("acme widget sneaky mode")).toBe("");
  expect(srv.relaxQ("how do")).toBe("");
  const mk = (u, rel) => ({ url: `https://${u}`, title: u, snippet: u, ...(rel == null ? {} : { ctRel: rel }) });
  const asked = [];
  const hs = async (p) => { asked.push([p.query, p.type]); return { results: p.type === "news" ? [mk("news.example.com/acme-sneaky", 0.9), mk("junk.example.com/x")] : [mk("guide.example.org/acme-sneaky-mode"), mk("off.example.org/y"), mk("a.example.com/1")] }; };
  const score = { "https://news.example.com/acme-sneaky": 0.6, "https://guide.example.org/acme-sneaky-mode": 0.8, "https://junk.example.com/x": 0.01, "https://off.example.org/y": 0.0 };
  const rank = async (t, q, rs) => { rs.forEach((r) => { if (r.url in score) r.ctRel = score[r.url]; }); t.ctAi = 1; };
  const result = { ctAi: 1, results: [mk("a.example.com/1", 0), mk("b.example.com/2", 0.001)] };
  const ev0 = srv.EVAL.res; srv.EVAL.res = { rel: { fold: 0.02 } }; // v185: the eval's fold line decides "on topic"
  await srv.widen(result, "can acme widget sneaky mode?", { type: "web" }, hs, rank);
  srv.EVAL.res = ev0;
  expect(asked).toEqual([["can acme widget sneaky mode?", "news"], ["acme widget sneaky mode", "web"]]);
  expect(result.results.map((r) => r.url)).toEqual(["https://guide.example.org/acme-sneaky-mode", "https://news.example.com/acme-sneaky", "https://a.example.com/1", "https://b.example.com/2"]);
  expect(result.results[0].ctWide).toBe(1);
  // the news search's own score never rides along: only this search's reranker decides
  expect(result.results[1].ctRel).toBe(0.6);
  // enough on-topic results, page 2, another tab or no scores: nothing asked
  for (const [r, p] of [[{ ctAi: 1, results: [mk("a.com/1", 0.5), mk("b.com/2", 0.4), mk("c.com/3", 0.3)] }, { type: "web" }], [{ ctAi: 1, results: [mk("a.com/1", 0)] }, { type: "web", page: 2 }], [{ ctAi: 1, results: [mk("a.com/1", 0)] }, { type: "news" }], [{ results: [mk("a.com/1")] }, { type: "web" }]]) {
    asked.length = 0;
    const before = r.results.slice();
    await srv.widen(r, "acme widget sneaky mode", p, hs, rank);
    expect(asked).toEqual([]);
    expect(r.results).toEqual(before);
  }
});


// Task 77 test helper: an embedding line near one shared topic direction (kernel weight ~ high), fp16 base64
const f16enc = (x) => { const b = new DataView(new ArrayBuffer(4)); b.setFloat32(0, x); const f = b.getUint32(0), s = (f >>> 16) & 0x8000, e = ((f >>> 23) & 255) - 127 + 15, m = (f >>> 13) & 1023; return e <= 0 ? s : e >= 31 ? s | 0x7c00 : s | (e << 10) | m; };
const ballast = () => [12, 31, 48, 84, 89, 101, 104, 115, 126].map((c, j) => embLine(`ballast ${j}`, c)); // unrelated searches far apart: the kernel width is the median nearest-neighbour distance
const embLine = (q, i, t = 0) => { const v = new Float32Array(8); v[0] = 0.75; for (let k = 1; k < 8; k++) v[k] = (i >> (k - 1)) & 1 ? -0.25 : 0.25; const u = new Uint16Array(8); for (let k = 0; k < 8; k++) u[k] = f16enc(v[k]); return { k: "e", t, q, v: Buffer.from(u.buffer).toString("base64"), m: "Qwen/Qwen3-Embedding-0.6B" }; };
test("M3: personalized order learns from your own keeps (log replay with prior history only), never crosses tiers or boosts Wikipedia", async () => {
  const srv = await import("../files/index.js");
  // 40 sittings hours apart; each a search whose Google order is a, b, c, fav and you keep fav (4th); every 5th you keep a (1st)
  const L = ballast();
  const H0 = Date.UTC(2026, 0, 1);
  for (let i = 0; i < 40; i++) {
    const t = H0 + i * 3 * 3600e3 + (i % 7) * 60e3, q = `topic ${i}`;
    const r = [[`https://a.com/${i}`, 0], [`https://b.com/${i}`, 1], [`https://c.com/${i}`, 2], [`https://fav.com/${i}`, 3]];
    L.push(embLine(q, (i % 3) + 1, t - 1));
    L.push({ k: "s", t, q, tab: "web", page: 1, r });
    const u = i % 5 === 4 ? r[0][0] : r[3][0];
    L.push({ k: "o", t: t + 5000, q, u, i: 0 });
  }
  L.push(embLine("new topic", 2, H0 + 1));
  const H = srv.persHistory(L);
  expect(H.units.length).toBe(40);
  expect(H.units.filter((u) => u.kept && u.kept.includes("fav.com")).length).toBe(32);
  const acc = srv.persReplay(H);
  expect(acc.w).toBeGreaterThan(acc.l * 3);
  expect(srv.persGateOn(acc)).toBe(true);
  // Both sides measured: gain up, echo not worse
  expect(acc.mrrP).toBeGreaterThan(acc.mrrG);
  expect(acc.echoP).toBeLessThanOrEqual(acc.echoG + 1e-9);
  // A new search: fav.com moves up (never to place 1, at most 3 places); nothing added or removed
  const M = srv.persModel(H);
  const rs = [["https://a.com/n", 0], ["https://b.com/n", 1], ["https://c.com/n", 2], ["https://fav.com/n", 3]];
  const o = srv.persOrder(M, "new topic", rs);
  expect(o.moved).toBe(true);
  expect(o.order[0]).toBe(0);
  expect(o.order[1]).toBe(3);
  expect([...o.order].sort()).toEqual([0, 1, 2, 3]);
  // A Lowered fav stays below the Normal tier; where sources disagree, or on Wikipedia, nothing is boosted
  expect(srv.persOrder(M, "new topic", rs.map((x, i) => (i === 3 ? [...x, 2] : x))).order).toEqual([0, 1, 2, 3]);
  expect(srv.persOrder(M, "new topic", rs, [], true).order).toEqual([0, 1, 2, 3]);
  const W = L.map((e) => (e.u ? { ...e, u: e.u.replace("fav.com", "en.wikipedia.org") } : e.r ? { ...e, r: e.r.map(([u, g]) => [u.replace("fav.com", "en.wikipedia.org"), g]) } : e));
  expect(srv.persOrder(srv.persModel(srv.persHistory(W)), "x", rs.map(([u, g]) => [u.replace("fav.com", "en.wikipedia.org"), g])).order).toEqual([0, 1, 2, 3]);
  // An unseen topic (no vector near it): Google's order, whatever the site did elsewhere
  expect(srv.persOrder(M, "gardening tips", rs).moved).toBe(false);
  // Bounded: place 1 fixed, nobody moves more than 3, at most 2 lifted per site, any order in
  for (let s0 = 1; s0 < 60; s0++) {
    let x = s0; const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
    const n = 6 + Math.floor(rnd() * 10), want = [...Array(n).keys()].sort(() => rnd() - 0.5), hosts = Array.from({ length: n }, () => `h${Math.floor(rnd() * 4)}`);
    const o = srv.persBound(want, hosts, Array(n).fill(false));
    expect([...o].sort((a, b) => a - b)).toEqual([...Array(n).keys()]);
    expect(o[0]).toBe(0);
    o.forEach((g, at) => expect(Math.abs(g - at)).toBeLessThanOrEqual(3));
  }
  // Intent gate: taste searches only
  for (const q of ["best budget headphones", "sony vs bose headphones review", "reddit good mechanical keyboards"]) expect(srv.persIntent(q)).toBe(true);
  for (const q of ["something", "facebook", "what is a monad", "weather paris", "github.com login", "2+2", "define ephemeral", "population of france"]) expect(srv.persIntent(q)).toBe(false);
  // No history, or no spread between sites: Google's order exactly
  expect(srv.persOrder(srv.persModel(srv.persHistory([])), "q", rs).order).toEqual([0, 1, 2, 3]);
  const flat = L.map((e) => (e.k === "o" ? { ...e, u: L.find((s) => s.k === "s" && s.q === e.q).r[0][0] } : e));
  expect(srv.persOrder(srv.persModel(srv.persHistory(flat)), "new topic", rs).moved).toBe(false);
  // Re-ranking a search uses only sittings before it: the first one can't be won or lost
  expect(srv.persReplay(srv.persHistory(L.slice(0, 2)))).toEqual({ w: 0, l: 0, t: 0 });
});

test("M4: team-draft interleaving behind the gate; Google's order logged; never crosses tiers or lifts Wikipedia; re-found pages", async () => {
  const srv = await import("../files/index.js");
  // Team draft keeps tiers (both orders hold the same results in each tier); Wikipedia pinned in both never rises
  for (let s0 = 1; s0 < 21; s0++) {
    let x = s0;
    const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
    const { out } = srv.teamDraft([0, 1, 2, 3, 4], [1, 0, 3, 2, 4], rnd);
    expect(out.slice(0, 2).sort()).toEqual([0, 1]);
    expect(out.slice(2, 4).sort()).toEqual([2, 3]);
    expect(srv.teamDraft([0, 1, 2, 3], [1, 0, 2, 3], rnd).out.indexOf(2)).toBeGreaterThanOrEqual(2);
  }
  // History as in M3 (fav kept 32 of 40); "same q" kept the same page twice
  const L = ballast(), H0 = Date.UTC(2026, 0, 1);
  for (let i = 0; i < 40; i++) {
    const t = H0 + i * 3 * 3600e3 + (i % 7) * 60e3, q = i < 2 ? "same q" : `topic ${i}`;
    const r = [[`https://a.com/${i}`, 0], [`https://b.com/${i}`, 1], [`https://c.com/${i}`, 2], [i < 2 ? "https://fav.com/same" : `https://fav.com/${i}`, 3]];
    L.push(embLine(q, (i % 3) + 1, t - 1));
    L.push({ k: "s", t, q, tab: "web", page: 1, r });
    L.push({ k: "o", t: t + 5000, q, u: i % 5 === 4 ? r[0][0] : r[3][0], i: 0 });
  }
  L.push(embLine("best new gadget reviews", 2, H0 + 1));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-m4-"));
  srv._setDegoog({ readDomainLists: async () => ({ domainBlockList: "", domainScoreList: "", domainReplaceList: "" }), writeDomainList: async () => {}, setSettings: async () => {} }, dir);
  srv.default.init({ id: "clean-titles", dir });
  srv.default.configure({ personal: true });
  srv._persLiveSet(srv.persLiveFrom(L));
  expect(srv.persRefind("sam")).toEqual({ q: "same q", u: "https://fav.com/same" });
  expect(srv.persRefind("topic 9")).toBe(null);
  const mk = () => ({ results: ["a.com/n", "b.com/n", "c.com/n", "fav.com/n"].map((u, i) => ({ url: `https://${u}`, ctPos: { startpage: i + 1 } })) });
  // Gate off: nothing moves
  srv._persGateReset();
  expect(srv.persLive(mk(), "best new gadget reviews", { type: "web" })).toBe(null);
  // Gate on: interleaved; logged in Google's order with each place's team; moved ones marked
  fs.mkdirSync(path.join(dir, "personal"), { recursive: true });
  fs.writeFileSync(path.join(dir, "personal", "gate.json"), JSON.stringify({ w: 30, l: 2, t: 0, on: true }));
  srv._persGateReset();
  const res = mk();
  const live = srv.persLive(res, "best new gadget reviews", { type: "web" }, null, Date.now(), () => 0.9);
  expect(live).not.toBe(null);
  expect(res.results[0].url).toBe("https://a.com/n"); // place 1 is never changed
  expect(res.results.some((x) => x.ctPers)).toBe(false); // no why line, no buttons
  // Intent gate: a one-word search, or one with a correction on, keeps Google's order
  expect(srv.persLive(mk(), "something", { type: "web" }, null, Date.now(), () => 0.9)).toBe(null);
  expect(srv.persLive({ ...mk(), ctMeant: { q: "x", to: "y" } }, "best new gadget reviews", { type: "web" }, null, Date.now(), () => 0.9)).toBe(null);
  expect(srv.recSearch(res, "best new gadget reviews", { type: "web" }, Date.now(), live)).toBe(true);
  const s = fs.readFileSync(path.join(dir, "personal", "log.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((e) => e.k === "s");
  expect(s.r.map((e) => e[0])).toEqual(mk().results.map((x) => x.url));
  expect(s.r.find((e) => e[0] === "https://fav.com/n").slice(1)).toEqual([4, 1, 1]);
  expect(s.il).toMatch(/^[AB]{4}$/);
  // Other tabs and page 2: never
  expect(srv.persLive(mk(), "best new gadget reviews", { type: "news" })).toBe(null);
  expect(srv.persLive(mk(), "best new gadget reviews", { type: "web", page: 2 })).toBe(null);
  // Interleaving that Google keeps winning switches it off (pooled posterior)
  const T = H0 + 200 * 3600e3;
  const LL = L.concat(Array.from({ length: 12 }, (_, i) => [{ k: "s", t: T + i * 3 * 3600e3, q: `z ${i}`, tab: "web", page: 1, r: [["https://a.com/z", 0], ["https://fav.com/z", 1, 1, 1]], il: "AB" }, { k: "o", t: T + i * 3 * 3600e3 + 5000, q: `z ${i}`, u: "https://a.com/z", i: 0 }]).flat());
  srv._persLiveSet(srv.persLiveFrom(LL));
  expect(srv.persGate().il).toBe("0/12");
  expect(srv.persLive(mk(), "best another gadget reviews", { type: "web" }, null, Date.now(), () => 0.9)).toBe(null);
  srv.default.configure({});
  await srv.persSet(false);
  expect(fs.existsSync(path.join(dir, "personal"))).toBe(false);
  srv._setDegoog({ readDomainLists: async () => ({ domainBlockList: "", domainScoreList: "", domainReplaceList: "" }), writeDomainList: async () => {}, setSettings: async () => {} }, fs.mkdtempSync(path.join(os.tmpdir(), "ct-m4b-")));
});

test("M5: browser history import (Chrome, Firefox, Safari, Takeout) keeps only search -> page pairs; re-finding evidence only; delete all", async () => {
  const srv = await import("../files/index.js");
  const { Database } = await import("bun:sqlite");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-m5-"));
  srv._setDegoog({ readDomainLists: async () => ({ domainBlockList: "", domainScoreList: "", domainReplaceList: "" }), writeDomainList: async () => {}, setSettings: async () => {} }, dir);
  srv.default.init({ id: "clean-titles", dir });
  const T0 = Date.UTC(2026, 5, 1);
  const file = (name, sql) => { const f = path.join(dir, name); const db = new Database(f); db.exec(sql); db.close(); const b = new Uint8Array(fs.readFileSync(f)); fs.rmSync(f); return b; };
  // Chrome: search visit 1 -> result visit 2 (from_visit 1); visit 3 typed (no referrer)
  const cu = (ms) => (ms + 11644473600000) * 1000;
  const chrome = file("History", `create table urls(id integer primary key, url text); create table visits(id integer primary key, url integer, visit_time integer, from_visit integer);
    insert into urls values (1, 'https://www.google.com/search?q=Rust+Book'), (2, 'https://doc.rust-lang.org/book/'), (3, 'https://news.example.com/');
    insert into visits values (1, 1, ${cu(T0)}, 0), (2, 2, ${cu(T0 + 4000)}, 1), (3, 3, ${cu(T0 + 9000)}, 0);`);
  const fx = file("places.sqlite", `create table moz_places(id integer primary key, url text); create table moz_historyvisits(id integer primary key, from_visit integer, place_id integer, visit_date integer);
    insert into moz_places values (1, 'https://duckduckgo.com/?q=rust+book'), (2, 'https://doc.rust-lang.org/book/');
    insert into moz_historyvisits values (1, 0, 1, ${(T0 + 86400e3) * 1000}), (2, 1, 2, ${(T0 + 86400e3 + 3000) * 1000});`);
  const sf = file("History.db", `create table history_items(id integer primary key, url text); create table history_visits(id integer primary key, history_item integer, visit_time real);
    insert into history_items values (1, 'https://www.bing.com/search?q=x');
    insert into history_visits values (1, 1, ${(T0 - 978307200000) / 1000});`);
  // Off: nothing kept
  srv.default.configure({});
  expect(await srv.histImport(chrome)).toEqual({ ok: false, why: "off" });
  srv.default.configure({ personal: true });
  expect(await srv.histImport(chrome)).toMatchObject({ ok: true, kind: "chrome", pairs: 1 });
  expect(await srv.histImport(fx)).toMatchObject({ ok: true, kind: "firefox", pairs: 1 });
  expect(await srv.histImport(sf)).toMatchObject({ ok: true, kind: "safari", pairs: 0 });
  expect(await srv.histImport(new TextEncoder().encode("not a history"))).toEqual({ ok: false, why: "format" });
  // Importing the same file again adds nothing
  await srv.histImport(chrome);
  expect(srv.histCount()).toBe(2);
  // Takeout My Activity: pairs a Visited with the search before it only within the file's own sitting gap
  const act = [];
  for (let i = 0; i < 30; i++) {
    const t = T0 + i * 6 * 3600e3;
    act.push({ title: `Searched for topic ${i}`, titleUrl: `https://www.google.com/search?q=topic+${i}`, time: new Date(t).toISOString() });
    act.push({ title: "Visited x", titleUrl: `https://www.google.com/url?q=https://site${i}.com/page`, time: new Date(t + 20e3 + (i % 5) * 1e3).toISOString() });
  }
  expect(srv.histPairs(act.map((x) => ({ t: Date.parse(x.time), u: x.titleUrl.includes("/url?") ? new URL(x.titleUrl).searchParams.get("q") : x.titleUrl }))).length).toBe(30);
  const tk = await srv.histImport(new TextEncoder().encode(JSON.stringify(act)));
  expect(tk).toMatchObject({ ok: true, kind: "takeout-activity", pairs: 30 });
  // "rust book" led to the same page twice: a re-found page; the import only feeds page-level evidence
  srv._persLiveSet(srv.persLiveFrom([...fs.readFileSync(path.join(dir, "personal", "import.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l))]));
  expect(srv.persRefind("rust")).toEqual({ q: "rust book", u: "https://doc.rust-lang.org/book/" });
  const M = srv.persModel(srv.persHistory(fs.readFileSync(path.join(dir, "personal", "import.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l))));
  expect(M.site.size).toBe(0);
  expect(M.url.get("https://doc.rust-lang.org/book/").length).toBe(2);
  // Settings page + delete all (a custom header is required: no cross-site posts)
  const r = (p) => srv.routes.find((x) => x.path === p);
  expect(await (await r("/history").handler(new Request("http://l/history"))).text()).toContain("Delete all");
  expect(await (await r("/history.json").handler(new Request("http://l/history.json"))).json()).toEqual({ on: true, searches: 0, imported: 32 });
  expect(await (await r("/delete").handler(new Request("http://l/delete", { method: "POST" }))).json()).toEqual({ ok: false });
  expect(fs.existsSync(path.join(dir, "personal", "import.jsonl"))).toBe(true);
  expect(await (await r("/delete").handler(new Request("http://l/delete", { method: "POST", headers: { "X-CT": "1" } }))).json()).toEqual({ ok: true });
  expect(fs.existsSync(path.join(dir, "personal"))).toBe(false);
  expect(srv.persRefind("rust")).toBe(null);
  srv.default.configure({});
  await srv.persSet(false);
  srv._setDegoog({ readDomainLists: async () => ({ domainBlockList: "", domainScoreList: "", domainReplaceList: "" }), writeDomainList: async () => {}, setSettings: async () => {} }, fs.mkdtempSync(path.join(os.tmpdir(), "ct-m5b-")));
});

test("M7: card waits come from measured runs, never below the reranker's own wait", async () => {
  const srv = await import("../files/index.js");
  expect(srv.sideWait([])).toBe(1600);
  expect(srv.sideWait([3000, 3000, 3000, 3000])).toBe(1600); // fewer than 5 measured
  expect(srv.sideWait([900, 1200, 2500, 2600, 2700])).toBe(2500);
  expect(srv.sideWait([100, 200, 300, 400, 500])).toBe(1600);
});

test("M8: each rule proves itself on your finished searches; learned typo words fade when unused", async () => {
  const srv = await import("../files/index.js");
  const L = [], H0 = Date.UTC(2026, 0, 1);
  for (let i = 0; i < 30; i++) {
    const t = H0 + i * 3 * 3600e3, q = `q ${i}`;
    // seo-judged result at 1; you keep it in 25 of 30 searches -> the rule loses; widen added one at 3, used twice
    L.push({ k: "s", t, q, tab: "web", page: 1, r: [[`https://a.com/${i}`, 0], [`https://farm.io/${i}`, 1], [`https://c.com/${i}`, 2], [`https://w.com/${i}`, null]], f: { S: [1], W: [3] } });
    const u = i < 25 ? `https://farm.io/${i}` : i < 28 ? `https://a.com/${i}` : `https://w.com/${i}`;
    L.push({ k: "o", t: t + 5000, q, u, i: 0, ...(i === 0 ? { sub: 1 } : {}) });
  }
  const P = srv.proveFrom(srv.persHistory(L), { w: 1, l: 9 });
  expect(P).toEqual({ seo: "5/25", lower: "0/0", fold: "29/1", widen: "2/30", flag: ["seo", "pers"] });
  // The recorder marks what touched each result
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-m8-"));
  srv._setDegoog({ readDomainLists: async () => ({ domainBlockList: "", domainScoreList: "", domainReplaceList: "" }), writeDomainList: async () => {}, setSettings: async () => {} }, dir);
  srv.default.init({ id: "clean-titles", dir });
  srv.default.configure({ personal: true });
  expect(srv.recSearch({ results: [{ url: "https://a.com/1", ctPos: { startpage: 1 } }, { url: "https://farm.io/x", ctSeo: 1 }, { url: "https://w.com/z", ctWide: 1 }] }, "zz", { type: "web" })).toBe(true);
  expect(srv.recEvent({ k: "o", q: "zz", u: "https://w.com/z", i: 2, sub: 1 })).toBe(true);
  const lg = fs.readFileSync(path.join(dir, "personal", "log.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  expect(lg[0].f).toEqual({ S: [1], W: [2] });
  expect(lg[1].sub).toBe(1);
  srv.default.configure({});
  await srv.persSet(false);
  // Fade: half-life = median gap between sightings; under half a sighting is dropped; your choices stay
  const T = { n: 40, sn: 0, g: Array(30).fill(10), w: { old: 1, often: 40 }, b: { "a b": 2 }, cap: { nm: 3 }, t: { old: 1, often: 40 }, keep: { x: 1 }, fix: { teh: "the" } };
  expect(srv.typoFade(T)).toBe(3); // 4 half-lives: old (1), the pair (2) and the name (3) fall under half a sighting
  expect(T.w.old).toBeUndefined();
  expect(T.w.often).toBeCloseTo(40 / 16);
  expect(T.keep.x).toBe(1);
  expect(T.fix.teh).toBe("the");
  expect(srv.typoFade({ n: 40, sn: 0, g: [10], w: { a: 1 } })).toBe(0); // fewer than 20 gaps: nothing fades yet
  srv._setDegoog({ readDomainLists: async () => ({ domainBlockList: "", domainScoreList: "", domainReplaceList: "" }), writeDomainList: async () => {}, setSettings: async () => {} }, fs.mkdtempSync(path.join(os.tmpdir(), "ct-m8b-")));
});

test("M3: two-component fits only when BIC prefers them; prior strength from real spread", async () => {
  const srv = await import("../files/index.js");
  const xs = [];
  for (let i = 0; i < 50; i++) xs.push(Math.log(20e3) + Math.sin(i) * 0.3, Math.log(4 * 3600e3) + Math.cos(i) * 0.5);
  const m = srv.mix2(xs);
  expect(Math.exp(m.cut)).toBeGreaterThan(20e3);
  expect(Math.exp(m.cut)).toBeLessThan(4 * 3600e3);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  expect(srv.mix2(Array.from({ length: 200 }, () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd())))).toBe(null);
  expect(srv.ebStrength([{ k: 5, e: 5 }, { k: 5, e: 5 }])).toBe(Infinity);
  expect(srv.ebStrength([{ k: 0, e: 10 }, { k: 20, e: 10 }])).toBeLessThan(Infinity);
});

// v164: each YouTube result's channel comes from oEmbed (only the video's address is sent), cached, waited for briefly
test("server: video channels ride with the results (oEmbed, cached, never the search)", async () => {
  const srv = await import("../files/index.js");
  expect(srv.ytId("https://m.youtube.com/watch?v=AbCdEfGhIjK&t=4")).toBe("AbCdEfGhIjK");
  expect(srv.ytId("https://youtu.be/AbCdEfGhIjK")).toBe("AbCdEfGhIjK");
  expect(srv.ytId("https://example.com/watch?v=AbCdEfGhIjK")).toBe("");
  const asked = [];
  const get = async (u) => { asked.push(u); return u.includes("ZZZZZZZZZZZ") ? { status: 404, text: "" } : { status: 200, text: JSON.stringify({ author_name: "Acme Channel" }) }; };
  const result = { results: [{ url: "https://www.youtube.com/watch?v=QQQQQQQQQQQ", title: "t" }, { url: "https://youtu.be/ZZZZZZZZZZZ", title: "u" }, { url: "https://example.com/a", title: "v" }] };
  await srv.chWith(result, get, 500);
  expect(result.results.map((r) => r.ctCh || "")).toEqual(["Acme Channel", "", ""]);
  expect(asked.length).toBe(2);
  expect(asked.every((u) => u.startsWith("https://www.youtube.com/oembed?") && !/search|q=/.test(u.replace("oembed?format=json&url=", "")))).toBe(true);
  await srv.chWith({ results: [{ url: "https://www.youtube.com/watch?v=QQQQQQQQQQQ" }] }, get, 500);
  expect(asked.length).toBe(2); // cached, including "no channel" for a gone video
});

// Task 69: while the rest of the hook runs, a channel slower than the short wait is still waited for (costs nothing)
test("server: video channels are waited for while the rank still runs", async () => {
  const srv = await import("../files/index.js");
  const later = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));
  const get = () => later(40, { status: 200, text: JSON.stringify({ author_name: "Slow Channel" }) });
  const a = { results: [{ url: "https://www.youtube.com/watch?v=SLOWSLOWSL1" }] };
  await srv.chWith(a, get, 5, later(200));
  expect(a.results[0].ctCh).toBe("Slow Channel");
  const b = { results: [{ url: "https://www.youtube.com/watch?v=SLOWSLOWSL2" }] };
  await srv.chWith(b, get, 5, later(1));
  expect(b.results[0].ctCh).toBeUndefined();
});

test("M3b: forgetting rate learned from your own signs; model judgments at idle, memory only; quick backs count with Personalized results on", async () => {
  const srv = await import("../files/index.js");
  // A site that changed: 20 clean, then 6 with signs. Never forgetting can't call it.
  const A = {}, t = { seen: 0, hits: 0 };
  for (let i = 0; i < 20; i++) srv.seoStep(A, t, false);
  for (let i = 0; i < 6; i++) srv.seoStep(A, t, true);
  expect(srv.betaAbove(...t.d[0])).toBeLessThan(0.5);
  // the same flips on many sites make a forgetting rate predict better than never forgetting, and then it calls it
  const B = {};
  for (let s = 0; s < 30; s++) { const u = { seen: 0, hits: 0 }; for (let i = 0; i < 20; i++) srv.seoStep(B, u, i >= 10); }
  expect(B._ll.indexOf(Math.max(...B._ll))).toBeGreaterThan(0);
  const u = { seen: 0, hits: 0 }; for (let i = 0; i < 20; i++) srv.seoStep(B, u, i >= 8);
  expect(srv.seoIs(B, u)).toBe(true);
  // Quick backs: a site you keep leaving quickly, more than your rate at its Google position predicts
  const L = [];
  let tm = 1e12;
  for (let i = 0; i < 40; i++) {
    tm += 864e5;
    const q = `q${i}`, top = i % 2 ? `https://farm.io/${i}` : `https://top${i}.org/`;
    L.push({ k: "s", t: tm, q, tab: "web", page: 1, r: [[top, 0], [`https://good${i}.org/`, 1], [`https://x${i}.net/`, 2]] });
    if (i % 2) { // farm.io at the top: opened, back within seconds, another opened
      L.push({ k: "o", t: tm + 1000, q, u: top });
      L.push({ k: "b", t: tm + 6000, q, u: top, away: 4000 + (i % 4) * 500 });
      L.push({ k: "o", t: tm + 9000, q, u: `https://good${i}.org/` });
      L.push({ k: "b", t: tm + 9e5, q, u: `https://good${i}.org/`, away: i % 3 ? 6e5 : 9e5 });
    } else { L.push({ k: "o", t: tm + 1000, q, u: top }); L.push({ k: "b", t: tm + 9e5, q, u: top, away: i % 3 ? 6e5 : 8e5 }); }
  }
  const H = srv.persHistory(L);
  expect(H.dwellCut).not.toBe(null);
  const Q = srv.persQuickFrom(H);
  expect(Q.has("farm.io")).toBe(true);
  expect(Q.has("good1.org")).toBe(false);
  expect(Q.has("top2.org")).toBe(false);
  srv._persQuickSet(["farm.io"]);
  srv.default.configure({});
  expect(srv.persQuick().has("farm.io")).toBe(false); // off: nothing read
  srv.default.configure({ personal: true });
  expect(srv.persQuick().has("farm.io")).toBe(true);
  srv._persQuickSet([]);
  srv.default.configure({});
});

// v172 ⚑ ("the ai summary shouldnt be off"): no ai-summary model -> ct-vision's own chat model answers the AI box
test("server: the AI falls back to ct-vision's chat model; status counts it as a model (and the AI on)", () => {
  expect(srvAiWith({ on: false, model: false }, () => "Qwen/Qwen3-4B-Instruct-2507")).toEqual({ on: true, model: true });
  expect(srvAiWith({ on: false, model: false }, () => "")).toEqual({ on: false, model: false });
});

// F6: layout learning and the cutoff prove themselves (Thompson A/B on solved rate) and turn themselves off when losing
import { betaGreater, armCounts, armPick, layoutArms, layoutProve } from "../files/index.js";
test("F6: arms, counts, Thompson pick and flag", () => {
  expect(betaGreater(1, 1, 1, 1)).toBeCloseTo(0.5, 2);
  expect(betaGreater(30, 2, 2, 30)).toBeGreaterThan(0.99);
  const mk = (R, on, ok, k) => Array.from({ length: k }, () => ({ q: "x", a: { [R]: on }, ok }));
  const log = [...mk("N", 1, 0, 20), ...mk("N", 1, 1, 2), ...mk("N", 0, 1, 20), ...mk("N", 0, 0, 2), { q: "y", a: { N: 1 } }];
  expect(armCounts(log, "N")).toEqual([2, 20, 20, 2]); // an entry with no outcome isn't counted
  let on = 0; for (let i = 0; i < 200; i++) on += armPick(log, "N");
  expect(on).toBeLessThan(10); // losing rule: nearly always off, still tried now and then
  expect(armPick([], "N", () => 0.3)).toBe(1); // no data: a fair draw (ties keep the rule)
  _learnReset({ log, stat: { "video|doing": { forums: 3 } } });
  const p = layoutProve();
  expect(p.layout).toBe("2/20 vs 20/2");
  expect(p.flag).toContain("layout");
  expect(p.flag).not.toContain("cut");
  const n = { f: { video: 1 }, n: { doing: 1 } };
  const a = layoutArms(n, "new words");
  expect(Object.keys(a)).toEqual(["N"]); // no cutoff kept: the cutoff gets no arm
  _learnReset({ log: [{ q: "same", a: { N: 0 } }], stat: {} });
  expect(layoutArms(n, "same")).toEqual({ N: 0 }); // a reload keeps its arms
  _learnReset();
});

// F1: the real model scored on public labeled sets at idle; metrics only
import { evalAuc, evalPav, evalCutUp, evalCutDown, evalSummary, evalNdcg, evalDoc, evalKindSample, evalRun, evalStatus, _evalUrls, _evalIdleMs, EVAL, _setVis } from "../files/index.js";
test("F1: AUC, isotonic cuts, summary, nDCG", () => {
  expect(evalAuc([0.1, 0.2, 0.3, 0.4], [0, 0, 1, 1])).toBe(1);
  expect(evalAuc([0.5, 0.5], [0, 1])).toBe(0.5);
  const s = [0.01, 0.02, 0.03, 0.2, 0.3, 0.4], y = [0, 0, 1, 0, 1, 1], bl = evalPav(s, y);
  expect(bl.map((b) => b.p)).toEqual([0, 0.5, 1]);
  expect(evalCutUp(bl, 0.5)).toBe(0.03);
  expect(evalCutDown(bl, 0.05)).toBe(0.02);
  const m = evalSummary(s, y);
  expect(m).toMatchObject({ n: 6, pos: 3, cut: 0.03, old: 0 });
  expect(evalNdcg([{ qid: "1", g: 3 }, { qid: "1", g: 0 }], [0.9, 0.1])).toBe(1);
  expect(evalDoc("Short title here for sure. Then the body text goes on.")).toBe("Short title here for sure.\n\nThen the body text goes on.");
  const k = evalKindSample(["ID\t" + "x".repeat(100), "NA ne\t" + "y".repeat(100), "IN\t" + "z".repeat(100)]);
  expect(k.forum.map((x) => x.y)).toEqual([1, 0]);
  expect(k.paper).toEqual([]);
  expect(k.prior.forum).toBeCloseTo(1 / 3);
});
test("F1: eval run end to end on fake sets and a fake ct-vision", async () => {
  const fs3 = require("fs"), os3 = require("os"), path3 = require("path"), zlib = require("zlib");
  const gz = (t) => zlib.gzipSync(Buffer.from(t));
  const top = ["1\t10\tq one\trelevant passage", "1\t11\tq one\toff passage", "1\t12\tq one\tunjudged", "2\t20\tq two\trelevant passage"].join("\n");
  const core = Array.from({ length: 12 }, (_, i) => `${["ID", "IP ds", "NA ne", "IN ra"][i % 4]}\t${"word ".repeat(30)}doc ${i}. relevant ${i % 4 === 0 ? "relevant" : ""}`).join("\n");
  const srv = Bun.serve({ port: 0, fetch(req) {
    const u = new URL(req.url);
    if (u.pathname === "/qrels") return new Response("1 Q0 10 3\n1 Q0 11 0\n2 Q0 20 2\n");
    if (u.pathname === "/top") return new Response(gz(top));
    if (u.pathname === "/core") return new Response(gz(core));
    if (u.pathname === "/zen") return Response.json({ files: [{ key: "serps.jsonl.gz", size: 5e8 }] });
    if (u.pathname === "/health") return Response.json({ rerank: "Qwen/Qwen3-Reranker-0.6B" });
    if (u.pathname === "/rank") return req.json().then((b) => Response.json({ s: b.docs.map((d) => (/relevant/.test(d) ? 0.3 : 0.001)) }));
    return new Response("no", { status: 404 });
  } });
  const b = `http://127.0.0.1:${srv.port}`;
  _evalUrls({ qrels: b + "/qrels", top: b + "/top", core: b + "/core", zenodo: b + "/zen" });
  _setVis(b); _evalIdleMs(0);
  const ix = await import("../files/index.js");
  ix._setDegoog({}, fs3.mkdtempSync(path3.join(os3.tmpdir(), "ct-eval-")));
  await evalRun();
  srv.stop(true);
  const st = evalStatus();
  expect(EVAL.err).toBe("");
  expect(st.rel).toMatchObject({ n: 3, pos: 2, auc: 1, judged: 3 });
  expect(st.kind.forum.n).toBeGreaterThan(0);
  expect(st.seo.files[0]).toBe("serps.jsonl.gz 500MB");
  expect(st.kind.forum.prior).toBeGreaterThan(0);
  const { kindCut, kindYes } = ix;
  expect(kindCut("forum")).toBe(st.kind.forum.cut == null ? Infinity : st.kind.forum.cut);
  expect(kindCut("puzzle")).toBe(0.5); // no labeled set: the model's own p >= 1/2
  // v185: the fold line from the labels: the off passage's block (P(on) 0 <= 0.05) tops at 0.001
  expect(st.rel).toMatchObject({ fold: 0.001, fold95: true, lowN: 1, lowOff: 1 });
  expect(ix.foldLine()).toBe(0.001);
  expect(kindYes("puzzle", 0.6)).toBe(true); expect(kindYes("puzzle", 0.4)).toBe(false);
  expect(st.seobench).toBeUndefined();
  expect(JSON.stringify(st)).not.toContain("passage"); // metrics only
  _setVis("http://ct-vision:8077");
});



// v185: the public anti-SEO lists Lower listed sites (and their subdomains) below the rest, Google's order otherwise
test("v185: listed sites move down 8 places (task 88: once, on the server); no Google = degoog's order with listed last", async () => {
  const fs4 = require("fs"), os4 = require("os"), path4 = require("path");
  const ix = await import("../files/index.js");
  const dir = fs4.mkdtempSync(path4.join(os4.tmpdir(), "ct-seol-"));
  ix._setDegoog({}, dir);
  const L = ix.SEO_LIST_URLS;
  fs4.writeFileSync(`${dir}/seo-lists.json`, JSON.stringify({ at: 1, by: { [L[0]]: { list: ix.seoRules("*://*.spam.com/*\n*://*.big.com/blog/*") }, [L[2]]: { list: ix.seoRules("*://aiart.net/*\n# c\n/regex/") } } }));
  ix.SEOL.by = null; ix.SEOL.moved = 0;
  expect(ix.seoListed("https://www.spam.com/x")).toBe(true);
  expect(ix.seoListed("aiart.net")).toBe(false); // task 91: the AI picture list counts for pictures only
  expect(ix.seoListed("aiart.net", true)).toBe(true);
  expect(ix.seoListed("blog.aiart.net")).toBe(false); // "*://aiart.net/*" = that host only
  expect(ix.seoListed("notspam.com")).toBe(false);
  expect(ix.seoListed("https://big.com/blog/x")).toBe(true);
  expect(ix.seoListed("https://big.com/docs")).toBe(false); // a path rule never lowers the rest of the site
  expect(ix.seoListed("big.com")).toBe(false);
  const r = (u, g, extra = {}) => ({ url: `https://${u}/`, ctPos: g == null ? {} : { Startpage: g }, ...extra });
  const res = { results: [r("spam.com", 1), r("a.org", 2), r("aiart.net", 3), r("b.org", 4), r("c.org", null)] };
  res.results.forEach((x) => { x.score = 1; x.ctBase = 1; });
  ix.googleLead(res, "", "images");
  // task 88: a listed result moves LEADW.seo (8) places down (no longer a hard tier)
  expect(res.results.map((x) => x.url)).toEqual(["https://a.org/", "https://b.org/", "https://c.org/", "https://spam.com/", "https://aiart.net/"]);
  const many = { results: [r("spam.com", 0), ...Array.from({ length: 12 }, (_, i) => r(`n${i}.org`, i + 1))] };
  ix.googleLead(many);
  expect(many.results.findIndex((x) => x.url === "https://spam.com/")).toBe(7); // e 0+8 ties n7 (e 8); the merge order breaks the tie
  expect(ix.SEOL.moved).toBe(3);
  // task 88: a stored Prefer no longer applies, so a listed site stays lowered
  const p = { results: [r("a.org", 1), r("spam.com", 2, { score: 2, ctBase: 1 })] };
  ix.googleLead(p);
  expect(p.results[0].url).toBe("https://a.org/");
  // no Google positions: degoog's order, only the listed site moves down
  const n = { results: [r("spam.com", null), r("x.org", null), r("y.org", null)] };
  expect(ix.googleLead(n)).toBe(false);
  expect(n.results.map((x) => x.url)).toEqual(["https://x.org/", "https://y.org/", "https://spam.com/"]);
  expect(ix.seoListStatus()).toMatchObject({ n: 3, per: [2, 0, 1, 0, 0, 0, 0], moved: 4 });
  ix.SEOL.by = null; ix.SEOL.map = new Map(); ix.SEOL.n = 0;
});

test("v189: what you meant is read from the results; niche words the results use stay; Search instead keeps it", async () => {
  const srv = await import("../files/index.js");
  const R = (t, s, u) => ({ title: t, snippet: s, url: u });
  const common = (w) => ["pokemon", "the", "best"].includes(w);
  // made-up results shaped like a misspelled monster name: most results spell it one way, one thread the typed way
  const mon = [R("Go team blorpie!", "a thread", "https://forum.example/t/1"), ...Array.from({ length: 9 }, (_, i) => R(`Blorpey - Monsterdex ${i}`, "Blorpey is a grass monster", `https://site${i}.example/blorpey`))];
  expect(srv.meantFrom("blorpie", mon, common)).toBe("blorpey");
  expect(srv.meantFrom("blorpeie pokemon", mon, common)).toBe("blorpey pokemon"); // several letters off, still found
  // a niche real name the results themselves use: never changed
  const brand = [...Array.from({ length: 6 }, (_, i) => R(`Blorpie granola ${i}`, "Blorpie makes granola", `https://b${i}.example`)), ...Array.from({ length: 4 }, (_, i) => R(`Blorpey ${i}`, "Blorpey", `https://m${i}.example`))];
  expect(srv.meantFrom("blorpie", brand, common)).toBe(null);
  // everyday words and too few results: left alone
  expect(srv.meantFrom("pokemon", mon, common)).toBe(null);
  expect(srv.meantFrom("blorpie", mon.slice(0, 4), common)).toBe(null);
  // joined words the results write apart
  const sc = Array.from({ length: 8 }, (_, i) => R(`Asura Scans ${i}`, "read on asura scans", `https://a${i}.example`));
  expect(srv.meantFrom("asurascxns", sc, common)).toBe("asura scans");
  // v192: letters alone force only one slip; a name 2 letters from a real word ("kelpery" ~ "kelpify") is searched as
  // typed with "Did you mean", and its results decide (a niche name the web uses stays, like brand above)
  expect(srv.forceFix("tomorow weather", "tomorrow weather")).toBe(true); // missing letter
  expect(srv.forceFix("teh news", "the news")).toBe(true); // swapped letters
  expect(srv.forceFix("kelpery", "kelpify")).toBe(false); // 2 letters off
  expect(srv.forceFix("restraunt near me", "restaurant near me")).toBe(false); // 2 off: the results switch it (meantSwap)
  expect(srv.forceFix("blorpie", "blorpey")).toBe(false);
  // task 140 (d): fewer words is forced only when a half is no word ("blen der"); two real words joined, or a word
  // dropped, are only offered
  srv._typoSet({ best: 900000, blender: 300000, sun: 900000, day: 900000, sunday: 900000, shoes: 500000, red: 900000, bull: 400000, drink: 500000 }, {});
  expect(srv.forceFix("best blen der", "best blender")).toBe(true);
  expect(srv.forceFix("sun day shoes", "sunday shoes")).toBe(false);
  expect(srv.forceFix("red bull drink", "red drink")).toBe(false);
  srv._typoSet(null);
  // the hook runs the search again as meant; Search instead (KEPT) stops it
  const asked = [];
  const hs = async (p) => { asked.push(p.query); return { results: Array.from({ length: 5 }, (_, i) => R(`x${i}`, "", `https://n${i}.example`)) }; };
  const res = { results: mon.map((r) => ({ ...r })) };
  await srv.meantSwap(res, "zzblorpie", { type: "web" }, hs); // no close word in the results: nothing
  expect(asked.length).toBe(0);
  const res2 = { results: mon.map((r) => ({ ...r })) };
  await srv.meantSwap(res2, "blorpie", { type: "web" }, hs);
  expect(asked).toEqual(["blorpey"]);
  expect(res2.ctMeant).toEqual({ q: "blorpie", to: "blorpey" });
  srv.keepOnce("blorpie");
  const res3 = { results: mon.map((r) => ({ ...r })) };
  await srv.meantSwap(res3, "blorpie", { type: "web" }, hs);
  expect(asked.length).toBe(1);
  expect(res3.ctMeant).toBe(undefined);
});

// task 250: the Related searches row was cut in v229; /fix no longer fetches or sends related searches
test("task 250: /fix sends no related searches and keeps no related counter", async () => {
  const srv = await import("../files/index.js");
  srv._typoSug((q) => [q, `${q} history`, `${q} tips`, `${q} near me`]);
  try {
    const j = await (await srv.routes.find((x) => x.path === "/fix").handler(new Request("http://l/fix?q=zorbel%20quandry&w=1"))).json();
    expect("related" in j).toBe(false);
    expect("REL" in srv).toBe(false);
    expect("rel" in srv.ctrSnap()).toBe(false);
  } finally { srv._typoSug(null); }
});

// v216 (NEXT task 17): the server drops dictionary pages on every tab unless the search asks about the word
test("server v216: dictionary pages dropped from results unless the search asks", async () => {
  const srv = await import("../files/index.js");
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response("", { status: 404 });
  const tdir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-dict-"));
  srv.default.init({ id: "clean-titles", dir: tdir, fetch: globalThis.fetch });
  try {
    const mk = () => ({ results: [{ url: "https://www.merriam-webster.com/dictionary/under", title: "Under Definition &amp; Meaning", snippet: "x" }, { url: "https://example.com/under-armour", title: "Under Armour", snippet: "y", duration: "1:00" }] }); // a length: stays on Videos (task 44)
    const n0 = srv.DICTN.n;
    // not "web": test/speed.test.js counts this process's Web searches (same module instance); Web goes the same path
    for (const type of ["images", "videos", "news", "forums"]) {
      const a = mk(); await globalThis.__ctResults(a, "under", { type });
      expect([type, a.results.map((r) => r.url)]).toEqual([type, ["https://example.com/under-armour"]]);
    }
    expect(srv.DICTN.n - n0).toBe(4);
    const b = mk(); await globalThis.__ctResults(b, "under meaning", { type: "news" });
    expect(b.results.some((r) => r.url.includes("merriam-webster"))).toBe(true);
  } finally { globalThis.fetch = real; }
}, 30000);

test("v237: every AI text call asks for English", async () => {
  const { enMsgs, EN_RULE } = await import("../files/index.js");
  const a = enMsgs([{ role: "system", content: "S." }, { role: "user", content: "q" }]);
  expect(a[0].content).toBe("S." + EN_RULE);
  expect(a[1].content).toBe("q");
  const b = enMsgs([{ role: "user", content: "q" }]);
  expect(b[0].role).toBe("system");
  expect(b.length).toBe(2);
});

// v246 (task 18): Settings says only what's true with the defaults, and our Settings page matches degoog's colours
test("settings: typo fixer claims learning only with Personalized results; history page is Catppuccin Mocha", async () => {
  const m = await import("../files/index.js");
  expect(m.interceptor.description).not.toMatch(/learns from your results\.$/);
  expect(m.interceptor.description).toMatch(/Personalized results on/);
  const h = m.histPage();
  expect(h).not.toMatch(/prefers-color-scheme/);
  expect(h).toMatch(/--bg:#1e1e2e/);
});

test("server: Images/Videos/News carry the default meaning pill's words (task 56); Web, one meaning and no data stay as asked", async () => {
  const srv = await import("../files/index.js");
  const alts = [{ id: "Q1", label: "Something", desc: "song by the Beatles", wiki: "Something (Beatles song)" }, { id: "Q2", label: "Something", desc: "American rock band", wiki: "Something Corporate" }];
  expect(srv.meanQual("something", "images", 1)).toBe("something");
  srv.kpSeed("something", { alts });
  expect(srv.meanQual("something", "images", 1)).toBe("something");
  srv.meanSeed("something", { Q1: 0.7, Q2: 0.3 });
  expect(srv.meanQual("something", "images", 1)).toBe("something Beatles song");
  expect(srv.meanQual("something", "videos", 1)).toBe("something Beatles song");
  expect(srv.meanQual("something", "news", 1)).toBe("something Beatles song");
  expect(srv.meanQual("something", "web", 1)).toBe("something");
  expect(srv.meanQual("something", "images", 2)).toBe("something");
  expect(srv.meanQual("something Beatles song", "images", 1)).toBe("something Beatles song");
  expect(globalThis.__ctQ("something", { type: "images" })).toBe("something Beatles song");
});

test("v256 task 58: question-frame-only results dropped on every tab; the rest keep their order (task 169)", async () => {
  const srv = await import("../files/index.js");
  const q = "why is it called zorblex";
  const mk = (url, title, snippet, extra = {}) => ({ url, title, snippet, ...extra });
  const result = { results: [
    mk("https://zorblex.com/", "Zorblex - Home", "Zorblex is the fast widget tool."),
    mk("https://blog.example/what-is-zorblex", "What is Zorblex?", "Zorblex is a tool for widgets."),
    mk("https://en.wikipedia.org/wiki/Zorblex", "Zorblex - Wikipedia", "Zorblex was named after the founder's dog."),
    mk("https://www.youtube.com/watch?v=1", "Some Artist - Why (Official Music Video)", "Official video for Why."),
    mk("https://faq.example/zorblex-name", "Zorblex FAQ", "The name came from a typo, because the domain was free."),
    mk("https://www.youtube.com/watch?v=2", "Why - YouTube", ""),
  ] };
  const before = srv.QAN.drop;
  srv.qOnlyDrop(result, q);
  expect(result.results.length).toBe(4);
  expect(srv.QAN.drop).toBe(before + 2);
  expect(result.results.map((r) => r.url)).toEqual(["https://zorblex.com/", "https://blog.example/what-is-zorblex", "https://en.wikipedia.org/wiki/Zorblex", "https://faq.example/zorblex-name"]);
});

// v262 ⚑ (phone Images: no "Did you mean" where Web had one): the typo answer rides with the results on every tab,
// page 1 only, and the typo line is never hidden on Images/Videos (v259 had hidden it there)
import { fixWith } from "../files/index.js";
test("server: fixWith puts the typo answer on page-1 results of any tab, normalized", async () => {
  const a = { results: [] };
  await fixWith(a, "  Ab  \"x\" ", { type: "images" }); // a quoted search: skipped by the checker, answered at once
  expect(a.ctFix).toEqual({ q: 'ab "x"', j: { fix: null, words: [], dym: null, via: "" } });
  const b = { results: [] };
  await fixWith(b, "ab \"x\"", { type: "images", page: 2 });
  expect(b.ctFix).toBeUndefined();
  const c = { results: [] };
  await fixWith(c, "!w thing", {});
  expect(c.ctFix).toBeUndefined();
  const css = fs.readFileSync(new URL("../files/custom.css", import.meta.url), "utf8");
  expect(css).not.toMatch(/media-mode :is\([^)]*#ct-fix/);
});

// v272 ⚑ 1796881522305 (one stray key in an unknown name, junk results): a word no list knows is tried
// one keyboard slip away, and the web's suggestions say which spelling exists; a word the web knows as typed stays
test("server v272: keyboard slips the web knows are fixed; a name the web knows stays", async () => {
  process.env.DEGOOG_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ct-"));
  const srv = await import("../files/index.js");
  const c = srv.slipCands("glimopad");
  expect(c.slice(0, 10)).toContain("glimpad"); // o pressed with its neighbour p
  expect(c.indexOf("glimpad")).toBeLessThan(c.indexOf("glimopsd")); // a stray key before a wrong key
  const web = { glimpad: ["glimpad", "glimpad app", "glimpad ios"], amperfy: ["amperfy", "amperfy app"] };
  const sug = async (w) => web[w] || [];
  expect((await srv.webSlip("glimopad", sug)).c).toBe("glimpad");
  expect((await srv.webSlip("amperfy", sug)).c).toBe(null); // known as typed: untouched
  expect((await srv.webSlip("zqxjvbnmw", sug)).c).toBe(null); // nothing known either way: untouched
});

test("task 76: spd.pred on the feed = the skeleton's match rate per word class and the mean shift in px", async () => {
  const srv = await import("../files/index.js");
  const s0 = srv.spdStatus().pred["predweb|phone"];
  const n0 = s0 ? s0.n : 0;
  srv.spdPage({ ty: "predweb", dev: "phone", first: 900, pcl: "name", skt: 40, pm: 1, fm: 1, pt: 1, sh: 0 });
  srv.spdPage({ ty: "predweb", dev: "phone", first: 900, pcl: "name", skt: 60, pm: 1, fm: 0, pt: 0, sh: 48 });
  srv.spdPage({ ty: "predweb", dev: "phone", first: 900, pcl: "ask", skt: 50, pm: null, fm: 0, pt: 0, sh: 0 });
  srv.spdPage({ ty: "predimg", dev: "pc", first: 900, pcl: "name", skt: 30, pcol: 5, fcol: 5 });
  srv.spdPage({ ty: "predweb", dev: "phone", first: 900, pcl: "evil<script>", sh: 5 }); // unknown class: ignored
  const p = srv.spdStatus().pred;
  expect(p["predweb|phone"].n - n0).toBe(3);
  expect(p["predweb|phone"].cls.name.mRate).toBe(0.5);
  expect(p["predweb|phone"].cls.name.shMean).toBe(24);
  expect(p["predweb|phone"].cls.ask.mPred).toBe(0);
  expect(p["predimg|pc"].cols).toBe("1/1");
});

// v300 (task 86): one score, Prefer/Lower bounded, never a hard tier over relevance; a site-name search keeps its site first
test("server v300: leadScore bounds Prefer, nav site beats a Prefer, social profiles and stale pages sink", async () => {
  const srv = await import("../files/index.js");
  const R = (url, g, extra = {}) => ({ url, score: 1, ctBase: 1, ctPos: g == null ? {} : { Startpage: g }, ...extra });
  const mk = () => ({ results: [R("https://www.reddit.com/r/a", 0, { score: 26 }), R("https://www.reddit.com/r/b", 1, { score: 26 }), R("https://www.desmos.com/", 2, { ctPos: { Startpage: 2, Bing: 0 } }), R("https://www.facebook.com/desmos", 3), R("https://other.org/x", 4, { description: "This page is no longer updated" }), R("https://far.org/", 30, { score: 26 })] });
  const a = mk(); srv.googleLead(a, "desmos");
  expect(a.results[0].url).toBe("https://www.desmos.com/"); // the named site beats two Prefer'd threads
  const b = mk(); srv.googleLead(b, "how do graphs work");
  expect(b.results.map((r) => r.url).indexOf("https://far.org/")).toBeGreaterThan(2); // Prefer moves 8 places, not to the top
  expect(b.results[0].url).toBe("https://www.reddit.com/r/a");
  const c = mk(); srv.googleLead(c, "how do graphs work");
  const u = c.results.map((r) => r.url);
  expect(u.indexOf("https://www.facebook.com/desmos")).toBeGreaterThan(u.indexOf("https://other.org/x") - 3);
});

// v305 (task 86 slice a): the search's intent is a score term: forum threads sink on fact/nav/topic searches, stay on
// how-to, rise a little when the search asks for opinions; the named site is never moved by it
test("server: intent from the words; task 88: forum threads keep Google's place on every intent", async () => {
  const srv = await import("../files/index.js");
  expect(srv.queryIntent("what is desmos")).toBe("fact");
  expect(srv.queryIntent("best graphing calculator")).toBe("opinion");
  expect(srv.queryIntent("how to graph a parabola")).toBe("howto");
  expect(srv.queryIntent("buy ti-84 cheap")).toBe("product");
  expect(srv.queryIntent("photosynthesis")).toBe("other");
  expect(srv.queryIntent("word vs wrod")).not.toBe("opinion"); // task 279: "vs" alone is a spelling question
  expect(srv.queryIntent("iphone 15 vs pixel 8")).toBe("opinion");
  expect(srv.queryIntent("cats vs dogs better pet")).toBe("opinion");
  expect(srv.queryIntent("desmos", true)).toBe("nav");
  const R = (url, g) => ({ url, score: 1, ctBase: 1, ctPos: { Startpage: g } });
  const mk = () => ({ results: [R("https://www.reddit.com/r/math/comments/1", 0), R("https://forum.example.org/t/x/12", 1), R("https://en.wikipedia.org/wiki/Parabola", 2), R("https://mathsite.org/parabola", 3), R("https://b.org/", 4), R("https://c.org/", 5), R("https://d.org/", 6), R("https://e.org/", 7)] });
  const a = mk(); srv.googleLead(a, "what is a parabola");
  expect(a.results[0].url).toBe("https://www.reddit.com/r/math/comments/1");
  expect(a.ctIntent).toBe("fact");
  expect(a.results.find((r) => /reddit/.test(r.url)).ctWhy).toBeUndefined();
  const b = mk(); srv.googleLead(b, "how to graph a parabola");
  expect(b.results[0].url).toBe("https://www.reddit.com/r/math/comments/1"); // how-to: Q&A threads keep Google's place
  const c = mk(); srv.googleLead(c, "parabola reddit");
  expect(c.results[0].url).toBe("https://www.reddit.com/r/math/comments/1");
  const d = { results: [R("https://www.reddit.com/r/x", 0), R("https://reddit.com/", 1)] }; srv.googleLead(d, "photosynthesis");
  expect(d.results[0].url).toBe("https://www.reddit.com/r/x"); // only 2 results, both forums: same move, order kept
});

// Task 69 slice 9: the page's /ch ask waits for every channel (no 250 ms cut), retries a failed answer once, and
// takes only video ids
test("server: chFor waits for late channels, retries a failed answer once, ignores what isn't a video id", async () => {
  const srv = await import("../files/index.js");
  let n = 0;
  const get = async (u) => {
    if (u.includes("SSSSSSSSSS1")) { await new Promise((r) => setTimeout(r, 400)); return { status: 200, text: JSON.stringify({ author_name: "Slow Chan" }) }; }
    if (u.includes("FFFFFFFFFF1")) return ++n === 1 ? { status: 503, text: "" } : { status: 200, text: JSON.stringify({ author_name: "Flaky Chan" }) };
    return { status: 404, text: "" };
  };
  expect(await srv.chFor(["SSSSSSSSSS1", "FFFFFFFFFF1", "GGGGGGGGGG1", "not an id", "../x"], get)).toEqual({ SSSSSSSSSS1: "Slow Chan", FFFFFFFFFF1: "Flaky Chan" });
  expect(await srv.chFor("x", get)).toEqual({});
});

test("server: relBundle (task 69 slice 10 i) has nothing for a search that never ranked", async () => {
  const srv = await import("../files/index.js");
  expect(await srv.relBundle("never-ranked-search")).toBe(null);
});

test("task 91: a path rule never widens, a named listed site is not lowered, a sign lowers one result", async () => {
  const fs5 = require("fs"), os5 = require("os"), path5 = require("path");
  const ix = await import("../files/index.js");
  const dir = fs5.mkdtempSync(path5.join(os5.tmpdir(), "ct-seo91-"));
  ix._setDegoog({}, dir);
  fs5.writeFileSync(`${dir}/seo-lists.json`, JSON.stringify({ v: 2, at: 1, by: { [ix.SEO_LIST_URLS[0]]: { list: ix.seoRules("*://*.shopify.com/blog/*\n*://*.shopify.com/*/blog/*\n*://*.easeus.com/*\n*://*.half.co.*/*") } } }));
  ix.SEOL.by = null;
  expect(ix.seoListed("https://www.shopify.com/blog/x")).toBe(true);
  expect(ix.seoListed("https://www.shopify.com/es/blog/x")).toBe(true);
  expect(ix.seoListed("https://www.shopify.com/tools/online-video-maker")).toBe(false);
  expect(ix.seoListed("https://half.co/")).toBe(false);
  const r = (url, g, title = "") => ({ url, title, ctPos: { Startpage: g }, score: 1, ctBase: 1 });
  const urls = (x) => x.results.map((y) => y.url);
  const named = { results: [r("https://www.easeus.com/", 0), r("https://a.org/", 1)] };
  ix.googleLead(named, "easeus partition master");
  expect(urls(named)[0]).toBe("https://www.easeus.com/");
  const other = { results: [r("https://www.easeus.com/", 0), r("https://a.org/", 1)] };
  ix.googleLead(other, "recover deleted files");
  expect(urls(other)[0]).toBe("https://a.org/");
  const stale = () => ({ results: [r("https://t.com/old", 0, "Best editors of 2021"), r("https://t.com/new", 1, "Video editors tested"), r("https://a.org/", 2)] });
  const s = stale(); ix.googleLead(s, "video editors");
  expect(urls(s)).toEqual(["https://t.com/new", "https://a.org/", "https://t.com/old"]);
  const y = stale(); ix.googleLead(y, "best editors 2021");
  expect(urls(y)[0]).toBe("https://t.com/old");
  ix.SEOL.by = null; ix.SEOL.map = new Map(); ix.SEOL.pic = new Map(); ix.SEOL.n = 0;
});

// Audit task 110 (PLAN B1, B3, B8, B11)
test("B1: /relay refuses paths that step out of /api/plugin (.. / . segments), keeps plugin paths", async () => {
  const srv = await import("../files/index.js");
  expect(srv.relayPathOk("/api/plugin/x/../../api/settings/admin")).toBe(false);
  expect(srv.relayPathOk("/api/plugin/x/../../../admin")).toBe(false);
  expect(srv.relayPathOk("/api/plugin/x/./y")).toBe(false);
  expect(srv.relayPathOk("/api/plugin/../settings")).toBe(false);
  expect(srv.relayPathOk("/api/plugin/x/%2e%2e/y")).toBe(false);
  expect(srv.relayPathOk("/api/plugin/ai-summary/run?q=a/../b")).toBe(true);
  expect(srv.relayPathOk("/api/plugin/clean-titles/v1.2/x.json")).toBe(true);
  const r = srv.routes.find((x) => x.path === "/relay");
  const res = await r.handler(new Request("http://l/relay", { method: "POST", body: JSON.stringify({ path: "/api/plugin/x/../../api/settings/admin", method: "POST", body: "{}" }) }));
  expect(res.status).toBe(400);
});

test("B8: rankWait learns a hung reranker (timeouts are samples, quick failures are not)", async () => {
  const srv = await import("../files/index.js");
  expect(srv.rankSample(true, 300)).toBe(300);
  expect(srv.rankSample(false, 6000)).toBe(6000);
  expect(srv.rankSample(false, 40)).toBe(null);
  expect(srv.rankWait([6000, 6000, 6000, 6000, 6000].map((x) => srv.rankSample(false, x)))).toBe(0);
});

test("B3 + B11: history re-import with fractional times adds nothing; Delete all leaves no learn.json behind", async () => {
  const srv = await import("../files/index.js");
  const { Database } = await import("bun:sqlite");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-b3-"));
  srv._setDegoog({ readDomainLists: async () => ({ domainBlockList: "", domainScoreList: "", domainReplaceList: "" }), writeDomainList: async () => {}, setSettings: async () => {} }, dir);
  srv.default.init({ id: "clean-titles", dir });
  srv.default.configure({ personal: true });
  const T0 = Date.UTC(2026, 5, 1) + 0.123; // Chrome keeps microseconds: times come out with fractional ms
  const cu = (ms) => Math.round((ms + 11644473600000) * 1000);
  const f = path.join(dir, "History"); const db = new Database(f);
  db.exec(`create table urls(id integer primary key, url text); create table visits(id integer primary key, url integer, visit_time integer, from_visit integer);
    insert into urls values (1, 'https://www.google.com/search?q=Rust+Book'), (2, 'https://doc.rust-lang.org/book/${"p".repeat(600)}');
    insert into visits values (1, 1, ${cu(T0)}, 0), (2, 2, ${cu(T0 + 4000.456)}, 1);`);
  db.close(); const chrome = new Uint8Array(fs.readFileSync(f)); fs.rmSync(f);
  expect(await srv.histImport(chrome)).toMatchObject({ ok: true, pairs: 1, kept: 1 });
  expect(await srv.histImport(chrome)).toMatchObject({ ok: true, pairs: 1, kept: 1 });
  expect(srv.histCount()).toBe(1);
  // SB20: a learn save still pending when Delete all runs must not write learn.json back
  await srv.learnSearch("rust book", null, Date.now(), async () => null);
  await srv.persSet(false);
  await new Promise((r) => setTimeout(r, 1300));
  expect(fs.existsSync(path.join(dir, "learn.json"))).toBe(false);
});

test("⚑ 1797665350225: the default meaning pill filters: another pill's results drop, unrelated ones go to Other", async () => {
  const srv = await import("../files/index.js");
  const alts = [
    { id: "Q2", label: "Zorbel", desc: "salutation or greeting", wiki: "Zorbel" },
    { id: "Q3", label: "Zorbel", desc: "2015 single by Quillan", wiki: "Zorbel (Quillan song)" },
    { id: "Q4", label: "Zorbel", desc: "British glam rock band", wiki: "Zorbel (band)" },
  ];
  const ms = { Q2: 0.5, Q3: 0.4, Q4: 0.1 };
  const texts = ["Quillan - Zorbel (Official Music Video). Listen here", "ZORBEL magazine. Latest celebrity news", "Zorbel - song and lyrics by Quillan", "Zorbel is a greeting. A salutation used", "Zorbel by Quillan"];
  // task 158: each result's place from server/08 meanNear (meaning index, -1 = Other, null = no vector)
  const places = [1, -1, 1, 0, null];
  srv.kpSeed("zorbel", { alts }); srv.meanSeed("zorbel", ms);
  const rs = texts.map((t) => ({ title: t.split(". ")[0], snippet: t.split(". ")[1] || "", url: "https://x.test/" + t.length }));
  const near = async () => places;
  const gone = await srv.meanDrop("zorbel", rs, null, null, near);
  expect(gone.oth).toBe(1);
  const result = { results: rs.slice() };
  srv.meanCut(result, gone);
  expect(result.results.map((r) => r.title)).toEqual(["Zorbel is a greeting", "Zorbel by Quillan"]);
  // the song pill's own search keeps the song's; the Other pill's only the magazine
  expect([...(await srv.meanDrop("zorbel Quillan song", rs, null, null, near))].map((r) => r.title)).toEqual(["ZORBEL magazine", "Zorbel is a greeting"]);
  expect([...(await srv.meanDrop("zorbel Other", rs, null, null, near))].map((r) => r.title)).toEqual(["Quillan - Zorbel (Official Music Video)", "Zorbel - song and lyrics by Quillan", "Zorbel is a greeting"]);
  // /embed down: unchanged; a filter that would empty the page: unchanged
  expect(await srv.meanDrop("zorbel", rs, null, null, async () => null)).toBeFalsy();
  expect(await srv.meanDrop("zorbel", rs, null, null, async () => rs.map(() => 2))).toBeFalsy();
});

// Task 139 (d): a site: search keeps only the named site's pages; Wikipedia is asked directly when the engines gave few
import { siteOnly, siteOf } from "../files/index.js";
test("server task 139: site: operator honored, Wikipedia asked directly", async () => {
  expect(siteOf("paris site:wikipedia.org")).toBe("wikipedia.org");
  expect(siteOf("site:https://www.Example.com/x paris")).toBe("example.com");
  const travel = [{ title: "Paris trip", url: "https://travel.example/paris", score: 3 }, { title: "Paris hotels", url: "https://hotels.example/p", score: 2 }];
  const wiki = JSON.stringify({ query: { search: [{ title: "Paris", snippet: "<span>Paris</span> is the capital" }, { title: "Paris Commune", snippet: "x" }] } });
  const r = { results: travel.slice() };
  let asked = "";
  expect(await siteOnly(r, "paris site:wikipedia.org", {}, async (u) => { asked = u; return { status: 200, text: wiki }; })).toBe(true);
  expect(asked).toContain("srsearch=paris&");
  expect(r.results.map((x) => x.url)).toEqual(["https://en.wikipedia.org/wiki/Paris", "https://en.wikipedia.org/wiki/Paris_Commune"]);
  expect(r.results[0].snippet).toBe("Paris is the capital");
  // another site: only its pages; none at all -> unchanged
  const r2 = { results: [...travel, { title: "Paris", url: "https://www.example.com/paris", score: 1 }] };
  expect(await siteOnly(r2, "paris site:example.com", {}, async () => ({ status: 0 }))).toBe(true);
  expect(r2.results.length).toBe(1);
  const r3 = { results: travel.slice() };
  expect(await siteOnly(r3, "paris site:nowhere.example", {}, async () => ({ status: 0 }))).toBe(false);
  expect(r3.results.length).toBe(2);
  expect(await siteOnly({ results: travel.slice() }, "paris", {})).toBe(false);
});

test("task 143: nat counts the optional degoog card extensions installed next to the plugin (names only)", async () => {
  const srv = await import("../files/index.js");
  const fs5 = require("fs"), os5 = require("os"), path5 = require("path");
  const root = fs5.mkdtempSync(path5.join(os5.tmpdir(), "ct-nat-"));
  for (const d of ["clean-titles", "degoog-org-official-extensions-weather-command", "math-slot", "speedtest", "timer-command"]) fs5.mkdirSync(`${root}/${d}`);
  expect(srv.natCards(`${root}/clean-titles`)).toEqual({ n: 2, ext: "degoog-org-official-extensions-weather-command,math-slot" });
  expect(srv.natCards(`${root}/missing/x`)).toBe(null);
});

// ⚑ report 2026-12-11: results mostly about no listed meaning (Other) no longer make the only counted meaning "all of
// them": shares count Other, no default meaning, Images keep the plain name
test("server: Other outnumbering the top meaning: honest shares, no default, no Images qualifier", async () => {
  const srv = await import("../files/index.js");
  const alts = [{ id: "Q90", label: "Zorbels", desc: "2016 film by Ann Example" }, { id: "Q91", label: "Zorbel", desc: "genus of plants" }];
  const K = srv.MEAN_KIND.length, row = (m0, m1, k) => [m0, m1, ...Array(K).fill(k)];
  const film = row(0.8, 0.3, 0.4), other = row(0.3, 0.3, 0.7), plant = row(0.3, 0.8, 0.4);
  const mixed = [film, film, ...Array(7).fill(other), plant];
  const ms = srv.meanOtherLead(mixed, alts, srv.meanShares(mixed, alts));
  expect(ms.other).toBeCloseTo(0.7, 5);
  expect(ms.Q90).toBeCloseTo(0.2, 5);
  expect(srv.meanDef(alts, ms)).toBe(-1);
  const plain = [film, film, film, other, plant];
  const ms2 = srv.meanOtherLead(plain, alts, srv.meanShares(plain, alts));
  expect(ms2.other).toBeUndefined();
  expect(ms2).toEqual(Object.fromEntries(alts.map((a, i) => [a.id, srv.meanShares(plain, alts)[i]])));
  srv.kpSeed("zorbels", { alts });
  srv.meanSeed("zorbels", ms);
  expect(srv.meanQual("zorbels", "images", 1)).toBe("zorbels");
  srv.meanSeed("zorbels", ms2);
  expect(srv.meanQual("zorbels", "images", 1)).toBe("zorbels 2016 film by Ann Example");
});

// ⚑ report 2026-12-11 (a tap at the round ⚑'s bounding-box corner hit #results-header): the square tap area is on
// every screen size, not only phones
test("css: the flag button's square tap area applies on PC too", () => {
  const css = fs.readFileSync(path.join(import.meta.dir, "../files/custom.css"), "utf8");
  const i = css.indexOf("#ct-flag::after"), m = css.lastIndexOf("@media", i), close = css.lastIndexOf("\n}", i);
  expect(i).toBeGreaterThan(-1);
  expect(m < 0 || close > m).toBe(true);
  expect(css).toMatch(/#ct-flag \{ position: relative; \}/);
});

// Task 270: "<thing> wiki" wants the article, whose title can be another name for the thing (the searched name only a
// redirect to it); Wikipedia's search says which redirect it matched, and that article leads
import { wikiNamed, googleLead } from "../files/index.js";
test("task 270: a search naming Wikipedia gets the article under its other name", async () => {
  const rows = () => [{ title: "Fizzle gadget shop", url: "https://shop.example/fizzle", score: 3 }, { title: "Fizzle gadgets list", url: "https://list.example/g", score: 2 }];
  const api = JSON.stringify({ query: { search: [{ title: "Sparkwork device", redirecttitle: "Fizzle gadget", snippet: "A <b>sparkwork</b> device is" }, { title: "Gadget", snippet: "x" }] } });
  let asked = "";
  const ask = async (u) => { asked = u; return { status: 200, text: api }; };
  for (const q of ["fizzle gadgets wiki", "fizzle gadgets wikipedia"]) {
    const r = { results: rows() };
    expect(await wikiNamed(r, q, {}, ask)).toBe(true);
    expect(asked).toContain("srsearch=fizzle%20gadgets&");
    expect(asked).toContain("redirecttitle");
    googleLead(r, q, "web");
    expect(r.results[0].url).toBe("https://en.wikipedia.org/wiki/Sparkwork_device");
  }
  // the engines' own copy of the article (deep in the list) moves up, never twice
  const r2 = { results: [...rows(), { title: "Sparkwork device - Wikipedia", url: "https://en.m.wikipedia.org/wiki/Sparkwork_device", score: 1 }] };
  expect(await wikiNamed(r2, "fizzle gadgets wiki", {}, ask)).toBe(true);
  googleLead(r2, "fizzle gadgets wiki", "web");
  expect(r2.results.length).toBe(3);
  expect(r2.results[0].url).toBe("https://en.m.wikipedia.org/wiki/Sparkwork_device");
  // Wikipedia's hit names neither the thing nor the redirect: nothing added; no site word or page 2: not asked
  const off = async () => ({ status: 200, text: JSON.stringify({ query: { search: [{ title: "Gadget", snippet: "x" }] } }) });
  const r3 = { results: rows() };
  expect(await wikiNamed(r3, "fizzle gadgets wiki", {}, off)).toBe(false);
  expect(r3.results.length).toBe(2);
  let n = 0; const cnt = async () => { n++; return { status: 200, text: api }; };
  expect(await wikiNamed({ results: rows() }, "fizzle gadgets", {}, cnt)).toBe(false);
  expect(await wikiNamed({ results: rows() }, "fizzle gadgets wiki", { page: 2 }, cnt)).toBe(false);
  expect(n).toBe(0);
});

test("task 276: the feed's spd.bg has one time per background fetch kind (News, Forums, Science), no search text", async () => {
  const srv = await import("../files/index.js");
  const n0 = (k) => (srv.spdStatus().bg[k] || { n: 0 }).n;
  const b = { news: n0("news"), forums: n0("forums"), science: n0("science") };
  srv.spdPage({ bg: "news", ms: 10300, q: "secret words" }); srv.spdPage({ bg: "forums", ms: 900 }); srv.spdPage({ bg: "science", ms: 450 });
  srv.spdPage({ bg: "", ms: 5 }); srv.spdPage({ bg: "news", ms: "x" }); // unusable: ignored
  const g = srv.spdStatus().bg;
  expect([g.news.n - b.news, g.forums.n - b.forums, g.science.n - b.science]).toEqual([1, 1, 1]);
  expect(g.news.ms[1]).toBeGreaterThanOrEqual(10300);
  expect(JSON.stringify(g)).not.toContain("secret");
});

// task 287: Wikipedia is never hidden as a site nor lifted; once per install its lines leave degoog's lists, and a
// Hide given to it afterwards stays
test("server: task 287: Wikipedia's block and score lines leave the lists once, other lines and patterns stay", async () => {
  const srv = await import("../files/index.js");
  expect(srv.wikiBack("pinterest.com\nwikipedia.org\n/wiki/\nen.m.wikipedia.org", "wikipedia.org|8\nreddit.com|10\nwww.wikipedia.org|-5")).toEqual({ block: "pinterest.com\n/wiki/", score: "reddit.com|10" });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-wiki-"));
  const lists = { domainBlockList: "pinterest.com\nwikipedia.org", domainScoreList: "wikipedia.org|8\nreddit.com|10", domainReplaceList: "" };
  srv._setDegoog({ readDomainLists: async () => ({ ...lists }), writeDomainList: async (k, v) => { lists[k] = v; }, setSettings: async () => {} }, dir);
  srv.default.configure({});
  await srv._sitesIdle();
  expect(lists.domainBlockList).toBe("pinterest.com");
  expect(lists.domainScoreList).toBe("reddit.com|10");
  lists.domainBlockList += "\nwikipedia.org"; // hidden again later, by hand
  srv.default.configure({});
  await srv._sitesIdle();
  expect(lists.domainBlockList).toBe("pinterest.com\nwikipedia.org");
});
