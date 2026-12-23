// ----- server/14b-egone.js: task 178: the 51 switched-off trial engines are uninstalled, once -----
// Alex 2026-12-22 (dg chat, "Remove them"): the task 126 trial installed 51 engines on 2026-12-22; none beat the set that was
// on, so all were switched off but stayed installed (NOTES.md "Settings and engines walk"). At the plugin's start, once:
// each listed engine that is still installed AND still off (data/default-engines.json says false) goes through degoog's own
// uninstall (store items: uninstallItem; SearX ones: the SearX layer's uninstall, under its lock). An engine that is on or not
// listed is never touched. When no listed engine is left, data/default-engines.json.t126-bak goes too.
// Done = egone.json in the plugin folder: never runs again. Feed: probe.m178 = {st, before, after, left} (engine counts).
const EG_SEARX = "360search_videos 500px acfun ansa artic artstation bing_images bing_news bing_videos bitchute ccc_media dailymotion deviantart devicons findthatmeme flickr_noapi frinkiac giphy google_images iconify il_post ipernity iqiyi mediathekviewweb odysee openclipart openverse pexels picjumbo pinterest selfhst sogou_images sogou_videos sogou_wechat tagesschau uxwing wallhaven yahoo_news".split(" ").map((c) => `searx-${c}-engine`);
const EG_STORE = ["degoog-org-official-extensions-internet-archive", "degoog-org-official-extensions-nasa-images", "degoog-org-official-extensions-openverse",
  "degoog-org-official-extensions-the-guardian", "redue-wq-macrogem-web-suite-gbif-images", "redue-wq-macrogem-web-suite-inaturalist-images",
  "redue-wq-macrogem-web-suite-pixabay-images", "sjclayton-degoog-store-yandex-images", "sjclayton-degoog-store-yandex-videos",
  // the 4 official ones installed the same day
  "degoog-org-official-extensions-google-images", "degoog-org-official-extensions-google-videos", "degoog-org-official-extensions-wikimedia-commons",
  "degoog-org-official-extensions-yandex-visual"].map((x) => `${x}-engine`);
export const EG_IDS = [...EG_STORE, ...EG_SEARX];
let EG = null, EG_DG = null;
export const _egSet = (dg) => { EG = null; EG_DG = dg ? Promise.resolve(dg) : null; }; // tests
const egFile = () => `${DIR}/egone.json`;
const egId = (installedAs) => { const l = String(installedAs || "").toLowerCase(); return l.endsWith("-engine") ? l : `${l}-engine`; }; // degoog's makeExtID
export const egStatus = () => {
  if (EG) return EG;
  try { const j = JSON.parse(fs.readFileSync(egFile(), "utf8")); if (j && j.st) return (EG = j); } catch {}
  return { st: "wait" };
};
export const egRun = async () => {
  if (egStatus().st === "done") return EG;
  EG = { st: "run" };
  try {
    const dg = await (EG_DG || etrDegoog());
    const defs = (() => { try { return JSON.parse(fs.readFileSync(dg.defaultsFile, "utf8")) || {}; } catch { return null; } })();
    if (!defs) throw new Error("default-engines.json unreadable");
    const items = ((await dg.installed()) || []).filter((i) => i && i.type === "engine");
    const have = async () => {
      const s = new Set((dg.entries() || []).map((e) => e.id));
      for (const i of (await dg.installed()) || []) if (i && i.type === "engine") s.add(egId(i.installedAs));
      return s;
    };
    const before = (dg.entries() || []).length, was = await have();
    let searx = null;
    for (const id of EG_IDS) {
      if (!was.has(id) || defs[id] !== false) continue; // not installed, or on: never touched
      try {
        if (id.startsWith("searx-")) {
          searx ||= dg.compat ? dg.compat("searx") : null;
          if (!searx) throw new Error("no SearX layer");
          const code = id.slice(6, -7);
          await searx.lock(() => searx.uninstall(code));
        } else {
          const it = items.find((i) => egId(i.installedAs) === id);
          if (!it) throw new Error("not a store item");
          await dg.uninstallItem(it.repoUrl, it.itemPath);
        }
      } catch (e) { (EG.err ||= []).push(`${id}: ${String((e && e.message) || e).slice(0, 80)}`); }
    }
    await dg.reload();
    const now = await have(), left = EG_IDS.filter((id) => now.has(id));
    if (!left.length) try { fs.rmSync(`${dg.defaultsFile}.t126-bak`, { force: true }); } catch {}
    EG = { st: "done", before, after: (dg.entries() || []).length, left: left.length, ...(left.length ? { ids: left } : {}), ...(EG.err ? { err: EG.err } : {}) };
    try { fs.writeFileSync(egFile(), JSON.stringify(EG)); } catch {}
  } catch (e) { EG = { st: "err", err: String((e && e.message) || e).slice(0, 200) }; } // not saved: tried again at the next start
  return EG;
};
