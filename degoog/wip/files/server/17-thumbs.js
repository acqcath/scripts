// ----- server/17-thumbs.js: Images-tab thumbnails fetched and kept on the PC (task 40) -----
// degoog's image proxy (/api/proxy/image) fetched every thumbnail from its outside host on every ask and kept nothing.
// Now: the moment an Images answer exists (results hook), its first TH_WARM thumbnails are fetched here, in parallel,
// while the answer is still on its way to the page, and kept on disk (DIR/thumbs, newest TH_MAX bytes; the engines'
// own thumbnails, already the small box-sized version = lowest-res first, the sharp one stays an opt-in upgrade).
// degoog's proxy route asks __ctImg (patched in by inline.js) right after it checked the signature: a kept thumbnail
// is served from disk, one still on its way is waited for (one outside fetch, never two), any other Images thumbnail
// is fetched and kept the same way; anything else (or any failure here) = degoog's own fetch, as before.
// Status spd.th: hit/miss/wait/fail counts, up = outside fetch ms (what every thumbnail cost before), disk = ms to
// serve a kept one. The page's own number is spd.pg.images|<dev>.th (page/04: first screen's thumbnails, p50).
export const TH_MAX = 300 * 1024 * 1024, TH_WARM = 24, TH_ONE = 3 * 1024 * 1024;
const TH_EXT = { "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp", "image/avif": "avif" };
const TH_TYPE = Object.fromEntries(Object.entries(TH_EXT).map(([t, e]) => [e, t]));
const TH = { idx: null, load: null, bytes: 0, fly: new Map(), known: new Map() }; // idx: hash -> {ext, size, at}; known: Images thumbnails seen (url -> at)
const thDir = () => `${DIR}/thumbs`;
const thHash = (u) => createHash("sha1").update(u).digest("hex");
const thStat = () => SPDS.th || (SPDS.th = { hit: 0, miss: 0, wait: 0, fail: 0 });
// Task 250 (feed: fail 352 of ~1400 downloads, reason unknown): every fail is also counted by why, spd.th.why =
// {pub: host not public, http: the host refused (h4/h5 = 4xx/5xx), type: not a picture, size: empty or over TH_ONE,
// net: timeout or no connection}. A fail is never a lost picture: thServe answers null and degoog fetches it itself,
// and degoog's tile falls back to the original picture when that fails too.
const thFail = (why) => { const st = thStat(); st.fail++; const w = st.why && typeof st.why === "object" ? st.why : (st.why = {}); w[why] = (w[why] || 0) + 1; return null; };
// A host that labels a real picture wrong (octet-stream, text/plain, none): its first bytes say what it is
const thSniff = (b) => {
  const at = (i, xs) => xs.every((x, j) => b[i + j] === x);
  if (at(0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (at(0, [0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (at(0, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50])) return "image/webp";
  if (at(4, [0x66, 0x74, 0x79, 0x70]) && /^avi[fs]$/.test(String.fromCharCode(...b.slice(8, 12)))) return "image/avif";
  return "";
};
// Task 290: the kept thumbnails are counted with the non-blocking disk calls, started when the plugin starts. The
// sync version (statSync per file) held the whole server 13 s on the first search after every restart: 7000 kept
// thumbnails on the PC's Windows-mounted data folder at ~2 ms a file, and the first page's Images prefetch landed in it
// (measured: first paint 11-12 s instead of 0.1 s for whichever page came next). Everything that needs the index
// awaits thIndexLoad(); TH.idx is set only once it is complete.
const thIndexLoad = () => TH.idx ? Promise.resolve(TH.idx) : TH.load || (TH.load = (async () => {
  const idx = new Map(); let bytes = 0;
  try {
    await fs.promises.mkdir(thDir(), { recursive: true });
    const fs_ = (await fs.promises.readdir(thDir())).map((f) => [f, /^([0-9a-f]{40})\.(\w+)$/.exec(f)]).filter(([, m]) => m && TH_TYPE[m[2]]);
    for (let i = 0; i < fs_.length; i += 64) await Promise.all(fs_.slice(i, i + 64).map(async ([f, m]) => {
      try { const s = await fs.promises.stat(`${thDir()}/${f}`); idx.set(m[1], { ext: m[2], size: s.size, at: s.mtimeMs }); bytes += s.size; } catch {}
    }));
  } catch {}
  TH.idx = idx; TH.bytes = bytes; TH.load = null;
  return idx;
})());
// oldest out until the folder is under 90% of TH_MAX
const thTrim = () => {
  if (TH.bytes <= TH_MAX) return;
  const all = [...TH.idx.entries()].sort((a, b) => a[1].at - b[1].at);
  for (const [h, e] of all) {
    if (TH.bytes <= TH_MAX * 0.9) break;
    try { fs.unlinkSync(`${thDir()}/${h}.${e.ext}`); } catch {}
    TH.idx.delete(h); TH.bytes -= e.size;
  }
};
// Only outside https/http hosts by name (never an address or this machine): the URL came from an engine's answer
const thOk = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && /[a-z]/i.test(x.hostname.split(".").pop() || "") && !/^(localhost|.*\.local|.*\.internal)$/i.test(x.hostname); } catch { return false; } };
const thFetch = (u) => {
  const h = thHash(u);
  if (TH.fly.has(h)) return TH.fly.get(h);
  const p = (async () => {
    const t0 = Date.now();
    try {
      const kept = (await thIndexLoad()).get(h); // asked before the index was ready: maybe it is kept already
      if (kept) try { return { data: await fs.promises.readFile(`${thDir()}/${h}.${kept.ext}`), type: TH_TYPE[kept.ext] }; } catch {}
      // audit SB24: thOk only checks the name's shape; a name that resolves to this machine or the home network is refused
      if (!(await publicUrl(u))) return thFail("pub");
      let o = null; try { o = new URL(u).origin + "/"; } catch {}
      const f = _fetch || fetch;
      const r = await f(u, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8", ...(o ? { Referer: o } : {}) }, signal: AbortSignal.timeout(8000), redirect: "follow" });
      if (!r || !r.ok) return thFail(r && r.status >= 500 ? "h5" : r && r.status >= 400 ? "h4" : "http");
      const said = String((r.headers && r.headers.get("content-type")) || "").split(";")[0].trim().toLowerCase();
      if (said && !TH_EXT[said] && !/^(application\/octet-stream|binary\/octet-stream|text\/plain|image\/.+)$/.test(said)) return thFail("type"); // a page, not a picture
      const data = new Uint8Array(await r.arrayBuffer());
      if (!data.length || data.length > TH_ONE) return thFail("size");
      const type = TH_EXT[said] ? said : thSniff(data);
      if (!TH_EXT[type]) return thFail("type");
      spdPush(thStat(), "up", Date.now() - t0);
      const ext = TH_EXT[type], idx = await thIndexLoad();
      try { fs.writeFileSync(`${thDir()}/${h}.${ext}.tmp`, data); fs.renameSync(`${thDir()}/${h}.${ext}.tmp`, `${thDir()}/${h}.${ext}`); const old = idx.get(h); if (old) TH.bytes -= old.size; idx.set(h, { ext, size: data.length, at: Date.now() }); TH.bytes += data.length; thTrim(); } catch {}
      return { data, type };
    } catch { return thFail("net"); }
    finally { TH.fly.delete(h); }
  })();
  TH.fly.set(h, p);
  return p;
};
const thInner = (t) => { try { const x = new URL(String(t || ""), "http://local"); return /\/api\/proxy\/image$/.test(x.pathname) ? x.searchParams.get("url") || "" : /^https?:/.test(String(t)) ? String(t) : ""; } catch { return ""; } };
// Results hook (server/11), Images answers only: remember every thumbnail, start fetching the first screen's now
export const thWarm = (result, params) => {
  try {
    if (mtType(params) !== "images" || !result || !Array.isArray(result.results)) return 0;
    const idx = TH.idx || new Map(), now = Date.now(); // not counted yet: thFetch checks the disk once it is
    let n = 0;
    for (const [i, r] of result.results.entries()) {
      const u = thInner(r && r.thumbnail);
      if (!u || !thOk(u)) continue;
      TH.known.set(u, now);
      if (i < TH_WARM && !idx.has(thHash(u))) { thFetch(u).catch(() => {}); n++; }
    }
    if (TH.known.size > 5000) for (const k of [...TH.known.keys()].slice(0, 1000)) TH.known.delete(k);
    return n;
  } catch { return 0; }
};
// degoog's proxy route (after its signature check): {data, type} = serve this; null = degoog fetches it itself
export const thServe = async (u) => {
  try {
    if (!thOk(u)) return null;
    const t0 = Date.now(), h = thHash(u), idx = await thIndexLoad(), e = idx.get(h);
    if (e) {
      try {
        const data = await fs.promises.readFile(`${thDir()}/${h}.${e.ext}`);
        e.at = Date.now(); thStat().hit++; spdPush(thStat(), "disk", Date.now() - t0);
        return { data, type: TH_TYPE[e.ext] };
      } catch { idx.delete(h); TH.bytes -= e.size; }
    }
    if (TH.fly.has(h)) { thStat().wait++; return await TH.fly.get(h); }
    if (!TH.known.has(u)) return null; // not an Images thumbnail: degoog's own path
    thStat().miss++;
    return await thFetch(u);
  } catch { return null; }
};
globalThis.__ctImg = thServe;
export const _thFetch = (u) => thFetch(u);
export { thIndexLoad };
export const _thReset = () => { TH.idx = null; TH.load = null; TH.bytes = 0; TH.fly.clear(); TH.known.clear(); SPDS.th = { hit: 0, miss: 0, wait: 0, fail: 0 }; };
