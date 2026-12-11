// ----- server/10-hist.js: browser history import + delete all (M5 of degoog/wip/PERSONAL.md) -----

// ===== Import browser history (Settings > Browser history; Personalized results on only) =====
// Reads a history file the user picks: Chrome-family `History` (Chrome, Edge, Brave, Opera, Vivaldi, Arc), Firefox
// `places.sqlite`, Safari `History.db` (a Mac's, which holds the iPhone's too with iCloud Safari), Google Takeout
// (My Activity > Search `MyActivity.json`, or Chrome `BrowserHistory.json`). Kept: only (search words -> page opened
// from that search) pairs, in personal/import.jsonl. They count as re-finding evidence (the same words led to the same
// page) and for the search box's re-found pages, never as a click at a place in a results list (no impression was
// seen) and never for a site's overall lift (only the pages you picked are in a history, not the ones you passed over:
// counting them would lift every site you ever visited).
// Pairing: a visit whose referring visit was a search page (Chrome/Firefox from_visit); without referrers (Safari,
// Takeout) the first page opened after a search and before the next one, within the gap between visits that a
// 2-component fit of the file's own gaps puts inside one sitting (no such split: no pairing, nothing guessed).
const HIST_IMP = () => `${persDir()}/import.jsonl`;
const HIST_MAX = 2 * 1024 * 1024; // the newest pairs that fit (~14,000)
const SE_HOST = /(^|\.)(google|bing|duckduckgo|startpage|ecosia|yahoo|yandex|baidu|kagi|qwant|brave)\.[a-z.]+$/;
export const histSearchQ = (u) => {
  try {
    const x = new URL(u);
    if (!/^https?:$/.test(x.protocol) || x.pathname === "/url") return null;
    const q = x.searchParams.get("q") ?? x.searchParams.get("query") ?? x.searchParams.get("p");
    if (q && q.trim() && (SE_HOST.test(x.hostname) || /\/search\b/.test(x.pathname))) return q.trim();
  } catch {}
  return null;
};
const unwrap = (u) => { try { const x = new URL(u); if (x.pathname === "/url" && SE_HOST.test(x.hostname)) return x.searchParams.get("q") || x.searchParams.get("url") || u; } catch {} return u; };
// visits [{id?, t (ms), u, from?}] -> pairs [{t, q, u}]
export const histPairs = (visits) => {
  const vs = visits.filter((v) => v && v.u && typeof v.t === "number" && /^https?:\/\//.test(v.u)).sort((a, b) => a.t - b.t);
  const byId = new Map(vs.filter((v) => v.id != null).map((v) => [v.id, v]));
  const hasFrom = vs.some((v) => v.from);
  const gm = hasFrom ? null : mix2(vs.slice(1).map((v, i) => v.t - vs[i].t).filter((d) => d > 0).map((d) => Math.log(Math.max(d, 1))));
  const cut = gm ? Math.exp(gm.cut) : null;
  const out = [];
  let last = null, used = false;
  for (const v of vs) {
    const q = histSearchQ(v.u);
    if (q) { last = { q, t: v.t }; used = false; continue; }
    if (hasFrom) {
      const f = v.from && byId.get(v.from), fq = f && histSearchQ(f.u);
      if (fq) out.push({ t: v.t, q: normQ(fq), u: v.u });
    } else if (last && !used && cut != null && v.t - last.t <= cut) { out.push({ t: v.t, q: normQ(last.q), u: v.u }); used = true; }
  }
  return out.filter((p) => p.q && !histSearchQ(p.u));
};
const histRead = async (buf) => {
  const head = new TextDecoder().decode(buf.slice(0, 16));
  if (head.startsWith("SQLite format 3")) {
    const { Database } = await import("bun:sqlite");
    fs.mkdirSync(persDir(), { recursive: true });
    const f = `${persDir()}/import.tmp.sqlite`;
    fs.writeFileSync(f, buf);
    let db = null;
    try {
      db = new Database(f, { readonly: true });
      const T = new Set(db.query("select name from sqlite_master where type='table'").all().map((r) => r.name));
      if (T.has("visits") && T.has("urls")) // Chrome family: microseconds since 1601
        return { kind: "chrome", v: db.query("select v.id id, v.from_visit fr, v.visit_time t, u.url u from visits v join urls u on u.id = v.url").all().map((r) => ({ id: r.id, from: r.fr || null, t: r.t / 1000 - 11644473600000, u: r.u })) };
      if (T.has("moz_historyvisits") && T.has("moz_places")) // Firefox: microseconds since 1970
        return { kind: "firefox", v: db.query("select v.id id, v.from_visit fr, v.visit_date t, p.url u from moz_historyvisits v join moz_places p on p.id = v.place_id").all().map((r) => ({ id: r.id, from: r.fr || null, t: r.t / 1000, u: r.u })) };
      if (T.has("history_visits") && T.has("history_items")) // Safari: seconds since 2001
        return { kind: "safari", v: db.query("select v.visit_time t, i.url u from history_visits v join history_items i on i.id = v.history_item").all().map((r) => ({ t: (r.t + 978307200) * 1000, u: r.u })) };
      return null;
    } finally { try { db && db.close(); } catch {} rmf(f); }
  }
  let j = null;
  try { j = JSON.parse(new TextDecoder().decode(buf)); } catch { return null; }
  if (j && Array.isArray(j["Browser History"])) // Takeout Chrome: no referrers
    return { kind: "takeout-chrome", v: j["Browser History"].map((x) => ({ t: Number(x.time_usec) / 1000, u: x.url })) };
  if (Array.isArray(j)) { // Takeout My Activity: "Searched for …" and "Visited …" (google.com/url wrappers), no referrers
    const v = [];
    for (const x of j) {
      const t = Date.parse(x && x.time), u = x && x.titleUrl;
      if (!u || !(t > 0)) continue;
      v.push({ t, u: unwrap(u) });
    }
    return { kind: "takeout-activity", v };
  }
  return null;
};
// -> {ok, kind, pairs} ; nothing is kept with Personalized results off
export const histImport = async (buf) => {
  if (!PERSONAL) return { ok: false, why: "off" };
  let r = null;
  try { r = await histRead(buf); } catch { r = null; }
  if (!r) return { ok: false, why: "format" };
  const ps = histPairs(r.v);
  // Dedupe on the stored form (rounded time, cut url): the raw pair's fractional ms never matched (audit SB13)
  const key = (p) => `${p.t}|${p.q}|${p.u}`;
  const old = histLines(), seen = new Set(old.map(key)), add = [];
  for (const p of ps) { const n = { k: "i", t: Math.round(p.t), q: p.q, u: String(p.u).slice(0, 500) }; if (!seen.has(key(n))) { seen.add(key(n)); add.push(n); } }
  const all = old.concat(add).sort((a, b) => a.t - b.t);
  const ls = all.map((p) => JSON.stringify(p));
  let size = 0, from = ls.length;
  while (from > 0 && size + ls[from - 1].length + 1 <= HIST_MAX) size += ls[--from].length + 1;
  fs.mkdirSync(persDir(), { recursive: true });
  fs.writeFileSync(`${HIST_IMP()}.tmp`, ls.slice(from).join("\n") + (ls.length > from ? "\n" : ""));
  fs.renameSync(`${HIST_IMP()}.tmp`, HIST_IMP());
  persShadowSoon();
  return { ok: true, kind: r.kind, pairs: ps.length, kept: ls.length - from };
};
const histLines = () => { try { return fs.readFileSync(HIST_IMP(), "utf8").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; } };
export const histCount = () => histLines().length;
// The page Settings links to: import a file, delete everything kept.
// v246 (task 18, principle Consistency 2): degoog itself is always Catppuccin Mocha (custom.css top block, whatever
// the device's light/dark setting), so this page uses the same colours and pill-shaped buttons like its others,
// instead of Google's palette that turned white on a light-mode device.
export const histPage = () => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Browser history</title>
<style>:root{color-scheme:dark;--fg:#cdd6f4;--mut:#a6adc8;--bg:#1e1e2e;--line:#585b70;--acc:#89b4fa;--bad:#f38ba8}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}main{max-width:640px;margin:0 auto;padding:24px 16px}h1{font-size:20px;margin:0 0 4px}p,li{color:var(--mut)}h2{font-size:16px;margin:24px 0 4px}
button,label.b{display:inline-block;font:inherit;padding:8px 18px;border-radius:999px;border:1px solid var(--line);background:none;color:var(--acc);cursor:pointer}button.del{color:var(--bad)}#st{min-height:1.5em;color:var(--fg)}input[type=file]{display:none}</style></head><body><main>
<h1>Browser history</h1><p id="n"></p>
<h2>Import</h2><p>Only searches and the page you opened from each are kept, on this server, to bring back pages you return to. Nothing leaves it.</p>
<ul><li>Chrome, Edge, Brave, Arc: the <b>History</b> file in your profile folder (close the browser first, or copy the file)</li><li>Firefox: <b>places.sqlite</b> in your profile folder</li><li>Safari on a Mac (iPhone history too, with iCloud Safari): <b>~/Library/Safari/History.db</b></li><li>Google Takeout: <b>My Activity/Search/MyActivity.json</b> or Chrome <b>BrowserHistory.json</b></li></ul>
<label class="b">Choose a file<input type="file" id="f"></label>
<h2>Delete all</h2><p>Deletes everything Personalized results kept: your searches, imported history, learned words and site counts. The switch stays as it is.</p>
<button class="del" id="d">Delete all</button><p id="st" role="status"></p>
<script>const st=document.getElementById("st"),n=document.getElementById("n");
const load=()=>fetch("history.json",{cache:"no-store"}).then(r=>r.json()).then(j=>{n.textContent=j.on?(j.searches+" searches recorded, "+j.imported+" imported"):"Personalized results is off in Settings: nothing is kept, so there is nothing to import into or delete.";document.getElementById("f").disabled=!j.on;}).catch(()=>{});load();
document.getElementById("f").onchange=async e=>{const f=e.target.files[0];if(!f)return;st.textContent="Reading "+f.name+"…";try{const j=await (await fetch("import",{method:"POST",headers:{"X-CT":"1"},body:f})).json();st.textContent=j.ok?("Imported "+j.pairs+" searches with the page opened ("+j.kind+")."):j.why==="off"?"Turn on Personalized results in Settings first.":"That file isn't a history file this can read.";}catch{st.textContent="The import failed.";}e.target.value="";load();};
document.getElementById("d").onclick=async()=>{if(!confirm("Delete everything Personalized results kept?"))return;try{await fetch("delete",{method:"POST",headers:{"X-CT":"1"}});st.textContent="Deleted.";}catch{st.textContent="Delete failed.";}load();};</script></main></body></html>`;
