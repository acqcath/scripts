// ----- server/05-pkg.js: software package card data (Round 5 5.1.14b, task 85): npm, PyPI, crates.io -----
// Only the package name goes out, at submit, cached 1 h (no keys). npm: /name/latest decides it exists; the registry
// search gives the release date and weekly downloads. PyPI: its JSON; weekly downloads from pypistats (left out if it
// doesn't answer). crates.io gives 90-day downloads only, so that is what the card says. Counted in WHY.pkg (kill
// signal: < 90% ok).
const PKG_TTL = 3600000, _pkg = new Map(), PST = { n: 0, ok: 0 };
export const pkgRepo = (u) => {
  let s = String((u && u.url) || u || "").trim().replace(/^git\+/, "").replace(/^git@([^:]+):/, "https://$1/").replace(/^(?:git|ssh):\/\/(?:git@)?/, "https://").replace(/^github:/, "https://github.com/");
  if (/^[\w.-]+\/[\w.-]+$/.test(s)) s = `https://github.com/${s}`;
  s = s.replace(/#.*$/, "").replace(/\.git\/?$/, "").replace(/\/$/, "");
  return /^https?:\/\/[^\s]+$/.test(s) ? s.slice(0, 200) : "";
};
// The registry's replies -> { n, v, t (release date), lic, dl, dlDays, repo }
export const pkgFrom = (eco, j, x = {}) => {
  const lic = (s) => { s = String(s || "").trim(); return s.length <= 40 && !/\n/.test(s) ? s : ""; };
  if (eco === "npm" && j && j.name && j.version) {
    const o = ((x.search && x.search.objects) || []).find((e) => e && e.package && e.package.name === j.name);
    return { n: j.name, v: j.version, t: (o && o.package.version === j.version && o.package.date) || "", lic: lic(j.license && j.license.type ? j.license.type : j.license), dl: (o && o.downloads && o.downloads.weekly) || 0, dlDays: 7, repo: pkgRepo(j.repository) };
  }
  if (eco === "pypi" && j && j.info && j.info.version) {
    const i = j.info, urls = Object.entries(i.project_urls || {});
    const cls = (i.classifiers || []).map((c) => /^License :: OSI Approved :: (.+?)(?: License)?$/.exec(c)).find(Boolean);
    const repo = urls.find(([k]) => /source|repo|code|github/i.test(k)) || urls.find(([, v]) => /^https?:\/\/(?:github|gitlab)\.com\/[^/]+\/[^/]+\/?$/.test(v));
    const up = (j.urls || [])[0];
    return { n: i.name, v: i.version, t: (up && up.upload_time_iso_8601) || "", lic: lic(i.license_expression) || lic(i.license) || (cls ? lic(cls[1]) : ""), dl: (x.stats && x.stats.data && x.stats.data.last_week) || 0, dlDays: 7, repo: repo ? pkgRepo(repo[1]) : "" };
  }
  if (eco === "crates" && j && j.crate && j.crate.name) {
    const c = j.crate, ver = (j.versions || [])[0] || {}, v = c.default_version || c.max_stable_version || ver.num;
    return v ? { n: c.name, v, t: (ver.num === v && ver.created_at) || "", lic: lic(ver.license), dl: c.recent_downloads || 0, dlDays: 90, repo: pkgRepo(c.repository) } : null;
  }
  return null;
};
// -> the data, { nf: true } (no such package), or null (the registry didn't answer: asked again next time)
export const pkgFor = async (eco, name, now = Date.now()) => {
  const n = String(name || "").trim().slice(0, 214);
  if (!["npm", "pypi", "crates"].includes(eco) || !/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9_][a-z0-9._-]*$/i.test(n)) return null;
  const k = `${eco}\n${n.toLowerCase()}`, c = _pkg.get(k);
  if (c && now - c.t < PKG_TTL) return c.v;
  let status = 0;
  const get = async (u, first) => {
    const r = await net(u, { timeout: first ? 3500 : 2000, max: 2_000_000, accept: "application/json", headers: WD_UA }).catch(() => null);
    if (first) status = (r && r.status) || 0;
    try { return r && r.status === 200 ? JSON.parse(r.text) : null; } catch { return null; }
  };
  const e = encodeURIComponent(n).replace("%40", "@");
  let v = null;
  if (eco === "npm") { const [j, s] = await Promise.all([get(`https://registry.npmjs.org/${e.toLowerCase()}/latest`, true), get(`https://registry.npmjs.org/-/v1/search?size=5&text=${e}`)]); v = pkgFrom(eco, j, { search: s }); }
  else if (eco === "pypi") { const [j, s] = await Promise.all([get(`https://pypi.org/pypi/${e}/json`, true), get(`https://pypistats.org/api/packages/${e.toLowerCase().replace(/[._]+/g, "-")}/recent`)]); v = pkgFrom(eco, j, { stats: s }); }
  else v = pkgFrom(eco, await get(`https://crates.io/api/v1/crates/${e}?include=default_version,downloads`, true));
  if (!v && status === 404) v = { nf: true };
  PST.n++; if (v) PST.ok++;
  why("pkg", `ok ${PST.ok}/${PST.n}${v ? (v.nf ? " · last: no such package" : !v.dl ? ` · last: ${eco} no downloads` : "") : ` · last: ${eco} ${status || "no answer"}`}`);
  if (!v) return null;
  if (_pkg.size > 300) _pkg.clear();
  _pkg.set(k, { t: now, v });
  return v;
};
