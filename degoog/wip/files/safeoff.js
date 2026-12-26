// clean-titles installer: Safe Search off on every installed engine that has a Safe Search setting (the user's
// standing choice, 2026-11-23: no one else's filter on what they can search). Runs before the restart, like aittl.js.
// Only the safeSearch value of those engines' settings is touched; everything else in plugin-settings.json stays.
const fs = require("fs");
const path = require("path");
const DATA = process.env.DEGOOG_DATA_DIR || "/app/data";
const ED = process.env.DEGOOG_ENGINES_DIR || `${DATA}/engines`;
const SF = process.env.DEGOOG_PLUGIN_SETTINGS_FILE || `${DATA}/plugin-settings.json`;
let store = {};
if (fs.existsSync(SF)) {
  try { store = JSON.parse(fs.readFileSync(SF, "utf8")) || {}; } catch { console.log("Safe Search: NOTICE plugin-settings.json could not be read, nothing changed"); process.exit(0); }
}
let dirs = [];
try { dirs = fs.readdirSync(ED, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch {}
const changed = [];
let found = 0;
for (const d of dirs) {
  let has = false;
  for (const f of ["settings.js", "index.js"]) { try { if (/key:\s*["']safeSearch["']/.test(fs.readFileSync(path.join(ED, d, f), "utf8"))) has = true; } catch {} }
  if (!has) continue;
  found++;
  const id = d.toLowerCase().endsWith("-engine") ? d.toLowerCase() : `${d.toLowerCase()}-engine`;
  const key = Object.keys(store).find((k) => k.toLowerCase() === id) || id;
  const cur = store[key] && typeof store[key] === "object" ? store[key] : {};
  if (cur.safeSearch === "off") continue;
  store[key] = { ...cur, safeSearch: "off" };
  changed.push(`${d.replace(/^degoog-org-official-extensions-/, "")} (was ${cur.safeSearch || "its default"})`);
}
// Wikipedia engine's User-Agent (v144): degoog's stock one ("degoog/1.0 (+github)") is shared by every degoog install,
// and through WARP it also shares Cloudflare's exit addresses; Wikimedia throttles/refuses generic agents from busy
// shared addresses, so the engine came back with 0 results while the same API answered directly. Our own plugin's
// Wikipedia asks (unique agent, same WARP) work, so the engine gets a unique agent too. Reapplied on every install
// (an engine update rewrites the file).
// v249 (task 62): the agent Wikimedia accepts through WARP's shared exits flips over time (v144: stock refused, ours
// answered; 2026-12-09: ours hung, stock answered), so no fixed string is right. At install each candidate asks the
// API through ct-warp and the first that returns hits is kept (logged here, named by the self-check row). If none
// answers (WARP down at install), the one already installed stays, else ours.
const WIKI_UAS = [
  ["ours", "degoog-clean-titles/1.0 (+https://github.com/degoog-org/degoog; self-hosted search engine, wikipedia engine)"],
  ["stock", "degoog/1.0 (+https://github.com/degoog-org/degoog)"],
  ["contact", "degoog-clean-titles/1.0 (https://github.com/acqcath/scripts; self-hosted search engine, wikipedia engine)"],
];
// task 141 (shared 42): the candidates ask at once (was one after another, up to 3 x 8 s at every install when WARP is
// slow), the installed one first in the order, so the stable case keeps it and a bad WARP costs one 8 s wait, not 24
const wikiHits = (ua) => new Promise((res) => {
  try {
    require("child_process").execFile("curl", ["-s", "-m", "8", "--socks5-hostname", process.env.DEGOOG_WARP || "ct-warp:1080", "-H", `User-Agent: ${ua}`, "-H", `Api-User-Agent: ${ua}`, "https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=pittsburgh%20steelers&format=json&srlimit=15&sroffset=0&utf8=1"], { encoding: "utf8", timeout: 10000 }, (e, out) => {
      try { res(((JSON.parse(out).query || {}).search || []).length); } catch { res(0); }
    });
  } catch { res(0); }
});
(async () => { for (const d of dirs) {
  if (!/(?:^|-)wikipedia$/i.test(d)) continue;
  const f = path.join(ED, d, "const", "wiki.js");
  try {
    const src = fs.readFileSync(f, "utf8");
    const have = (/["'](?:Api-)?User-Agent["']\s*:\s*["']([^"']*)/i.exec(src) || [])[1] || "";
    let pick = null, tried = [];
    if (!process.env.DEGOOG_WIKI_UA_SKIP) {
      const order = [...WIKI_UAS.filter(([, ua]) => ua === have), ...WIKI_UAS.filter(([, ua]) => ua !== have)];
      const hits = await Promise.all(order.map(([, ua]) => wikiHits(ua)));
      order.forEach(([n], x) => tried.push(`${n} ${hits[x]}`));
      const x = hits.findIndex((h) => h > 0); if (x >= 0) pick = order[x];
    }
    if (!pick) { const k = WIKI_UAS.find(([, ua]) => ua === have) || WIKI_UAS[0]; pick = [`${k[0]} (kept: none answered)`, have || k[1]]; }
    const out = src.replace(/(["'](?:Api-)?User-Agent["']\s*:\s*)(["'])[^"']*\2/gi, (_, k, q) => `${k}${q}${pick[1]}${q}`);
    if (out !== src) fs.writeFileSync(f, out);
    console.log(/User-Agent/i.test(src) ? `Wikipedia engine: User-Agent ${pick[0]} (${tried.join(", ") || "not probed"}) (OK)` : "Wikipedia engine: NOTICE no User-Agent found in const/wiki.js");
  } catch (e) { console.log(`Wikipedia engine: NOTICE ${String(e && e.message || e).slice(0, 60)}`); }
} })();
// SearXNG engines degoog runs through its compatibility layer: one <code>.py each, settings id searx-<code>-engine;
// every one has the Safe Search setting (default "moderate" for image/video engines)
const SX = process.env.DEGOOG_SEARX_ENGINES_DIR || `${DATA}/searx/engines`;
let sx = [];
try { sx = fs.readdirSync(SX).filter((f) => /\.py$/.test(f) && !f.startsWith("_")).map((f) => f.slice(0, -3)); } catch {}
for (const code of sx) {
  found++;
  const id = `searx-${code}-engine`.toLowerCase();
  const key = Object.keys(store).find((k) => k.toLowerCase() === id) || id;
  const cur = store[key] && typeof store[key] === "object" ? store[key] : {};
  if (cur.safeSearch === "off") continue;
  store[key] = { ...cur, safeSearch: "off" };
  changed.push(`searx ${code} (was ${cur.safeSearch || "its default"})`);
}
// One rule for every installed engine, set from the user's own recorded searches (60 web searches, 2026-11-23):
// - score: general web engines 1; specialist sources (Wikipedia, Reddit, Hacker News, Lemmy, The Guardian, archives,
//   media libraries) 0.25. degoog ranks by (10 - position) x score; with the ~30 results a first page has here, a
//   specialist's best hit lands at #17 at 0.25 (#12 at 0.5, #2 at 1): on the first page, under the general answers.
//   The knowledge panel already brings Wikipedia's summary to the top for things and people, so the article itself
//   doesn't need to be high, and for other searches a specialist's loose match is mostly noise.
// - timeout 2000 ms. It only matters when an engine misbehaves (hangs, rate-limits, serves a captcha): then every
//   search waits the full timeout and shows the other engines' results. So it should be as short as possible without
//   cutting a healthy answer. Measured worst cases on this server: Bing 674 ms, Startpage 625 ms (60 searches each),
//   Brave News 1,029 ms. A blocked first try retried with curl ("curl-fallback") takes about two normal requests,
//   ~1.3 s for the web engines, so 2 s keeps those and caps a bad case at 2 s instead of degoog's default 10 s.
// - outgoing client: the engine's own setting is kept (the user picked what works); unset -> "curl-fallback".
//   Brave always "curl-impersonate": measured on the user's server, Brave returned 0 results with curl-fallback
//   (it turns away anything that doesn't look like a browser). Wikipedia "fetch": an official API that wants its own
//   User-Agent header, which the curl retry path can't be relied on to keep; it returned 0 results on curl-fallback.
const SPECIAL = /(?:^|-)(?:wikipedia|reddit|hacker-news|lemmy|the-guardian|internet-archive|wikimedia-commons|openverse|nasa-images|immich)$/i;
const tuned = [];
for (const d of dirs) {
  const id = d.toLowerCase().endsWith("-engine") ? d.toLowerCase() : `${d.toLowerCase()}-engine`;
  const key = Object.keys(store).find((k) => k.toLowerCase() === id) || id;
  const cur = store[key] && typeof store[key] === "object" ? store[key] : {};
  const want = { score: SPECIAL.test(d) ? "0.25" : "1", timeoutMs: "2000", outgoingTransport: /(?:^|-)brave(?:-|$)/i.test(d) ? "curl-impersonate" : /(?:^|-)wikipedia$/i.test(d) ? "fetch" : String(cur.outgoingTransport || "curl-fallback") };
  const diff = Object.entries(want).filter(([k, v]) => String(cur[k] ?? "") !== v);
  if (!diff.length) continue;
  store[key] = { ...cur, ...want };
  tuned.push(`${d.replace(/^degoog-org-official-extensions-/, "")} (${diff.map(([k, v]) => `${k} ${cur[k] ?? "default"} -> ${v}`).join(", ")})`);
}
// Task 122 (Alex 2026-12-11: "can ours do better, so I can drop them?"): degoog's built-in and store plugins that our own
// cards now cover are switched off here, like the engine rules above (degoog's "disabled" setting; the Settings list then
// shows only what is used). Per-plugin reasons: NOTES.md "Built-in plugins". Task 128: At a Glance off too (its box was
// already hidden by custom.css, yet it fetched a result's page on every search; a real-degoog run with it off kept
// #at-a-glance in place, our cards in it and store slots placed in it). Task 132: AI Summary off too (the AI spot is our
// own streamed answer, server/11-aiw + page/09; its panel was hidden and its model call doubled the GPU queue). Kept on
// purpose: No-JS page (not asked).
// [folder name in data/plugins or built-in id, kind]: store plugins are found by folder (any prefix), built-ins by fixed id
const OFF = [["define", "command"], ["time", "command"], ["weather", "command"], ["math-slot", "slot"]];
const OFF_BUILTIN = ["uuid-command", "ip-command", "speedtest-command", "help-command", "wikipedia-slot", "at-a-glance-slot"];
const offIds = [...OFF_BUILTIN];
// AI Summary: the key it already has (built-in id or a store folder's id), else the built-in id
offIds.push((Object.keys(store).find((k) => k.toLowerCase() === "ai-summary-slot") || Object.keys(store).find((k) => /ai-summary/i.test(k)) || "ai-summary-slot").toLowerCase());
let pdirs = [];
try { pdirs = fs.readdirSync(`${DATA}/plugins`, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch {}
for (const [name, kind] of OFF) {
  const d = pdirs.find((x) => new RegExp(`(?:^|-)${name}(?:-${kind})?$`, "i").test(x));
  if (!d) continue;
  const low = d.toLowerCase();
  offIds.push(low.endsWith(`-${kind}`) ? low : `${low}-${kind}`);
}
const dropped = [];
for (const id of offIds) {
  const key = Object.keys(store).find((k) => k.toLowerCase() === id) || id;
  const cur = store[key] && typeof store[key] === "object" ? store[key] : {};
  if (cur.disabled === true || cur.disabled === "true") continue;
  store[key] = { ...cur, disabled: "true" };
  dropped.push(id);
}
// task 146: degoog keeps the whole settings store in memory and rewrites the whole file on any settings save, so an edit made
// here while it runs can be written over by its older copy. The installer runs this once more after the restart with
// --again: if any plugin had come back on, it is switched off again and the exit code is 3 (the installer restarts degoog).
if (process.argv.includes("--again") && dropped.length) { process.exitCode = 3; console.log(`Built-in plugins: came back on after the restart: ${dropped.join(", ")}`); }
if (dropped.length) { tuned.push(`switched off (our cards cover them): ${dropped.join(", ")}`); }
if (tuned.length) changed.push("");
if (changed.length) {
  fs.writeFileSync(SF + ".ct-tmp", JSON.stringify(store, null, 2));
  fs.renameSync(SF + ".ct-tmp", SF);
  const ss = changed.filter(Boolean);
  console.log(ss.length ? `Safe Search: now off for ${ss.join(", ")} (OK)` : `Safe Search: off on all ${found} engines that have it (OK)`);
  console.log(tuned.length ? `Engine settings made uniform: ${tuned.join("; ")} (OK)` : "Engine settings: already uniform (OK)");
} else { console.log(`Safe Search: off on all ${found} engines that have it (OK)`); console.log("Engine settings: already uniform (OK)"); }
