// ----- server/14-etrial.js: engine trial: every engine worth trying, measured on PUBLIC searches, winners kept -----
// The user (2026-12-04): "test everything worth testing": new engines that could add results the current ones miss,
// and replacements that could make search faster. Candidates were picked from every store degoog lists, SearXNG's
// catalog (degoog's searx layer) and 4get's (degoog's 4get layer): engines with their OWN index (Bing resellers like
// Yahoo/Ecosia/DDG/Qwant add nothing new), specialists for Forums and Science, and Wolfram Alpha for answers.
// How (idle only, like the eval; nothing from your searches is read or written):
// 1. install every candidate that isn't installed, switched OFF for real searches (default-engines.json false), with
//    the engine rule's settings (timeout 2000 ms, Safe Search off, score by role);
// 2. run the 43 TREC DL 2019 searches (the eval's public set) on every engine of a group, current ones included,
//    one engine at a time per search, ETR_GAP ms apart per engine (no bursts that a site would rate-limit);
// 3. the reranker scores every result (title + snippet) against its search; on topic = at or above the eval's
//    calibrated P(on topic) >= 1/2 cut (EVAL.res.rel.cut, from NIST's labels);
// 4. per engine: p10 = on-topic results in its top 10, per search; new10 = on-topic results no CURRENT engine of its
//    group found, per 10 searches (a current engine: none of the others found, leave-one-out); err = share of searches
//    that failed (blocked, captcha, rate limit, timeout); empty = no results; ms = median time.
// Keep rule (set before the run, GATE.md v189): a candidate stays when new10 >= 1 (one new on-topic result every 10
// searches), err <= 30% and median ms <= 2000; general web engines also need empty <= 30% (a specialist is empty off its
// topic by design). Two versions of one engine (Mojeek from SearXNG and from a store) -> the one with more new10, then
// faster. Losers are uninstalled. A CURRENT general web engine that fails the same rule is switched off (speed: every
// search waits for the slowest engine), except Startpage (Google's order leads, the user's choice) and Bing.
const ETR_V = 1; // v192 needs no bump: the v190/v191 run never finished // bump to re-run (new candidates or rule)
const ETR_GAP = 1500;
const ETR = { state: "idle", at: 0, err: "", res: null, run: null };
const etrFile = () => `${DIR}/etrial.json`;
// [group, layer or store repo, code or item path, label]
const ETR_OFFICIAL = "https://github.com/degoog-org/official-extensions";
export const ETR_CANDIDATES = [
  ["web", "searx", "mojeek", "Mojeek (SearXNG)"],
  ["web", "searx", "google", "Google (SearXNG)"],
  ["web", "searx", "chatnoir", "ChatNoir"],
  ["web", "fourget", "yandex", "Yandex (4get)"],
  ["web", "fourget", "yep", "Yep (4get)"],
  ["web", "fourget", "mojeek", "Mojeek (4get)"],
  ["web", "fourget", "marginalia", "Marginalia (4get)"],
  ["web", ETR_OFFICIAL, "engines/google", "Google"],
  ["web", "https://github.com/keenableai/degoog-store", "engines/keenable", "Keenable"],
  ["web", "https://github.com/sjclayton/degoog-store", "engines/mojeek", "Mojeek (store)"],
  ["web", "https://github.com/sjclayton/degoog-store", "engines/yandex", "Yandex (store)"],
  ["web", "https://github.com/redue-wq/macrogem-web-suite", "engines/marginalia", "Marginalia (store)"],
  ["answer", "searx", "wolframalpha_noapi", "Wolfram Alpha"],
  ["forum", "searx", "stackexchange", "Stack Exchange (SearXNG)"],
  ["forum", "https://github.com/Pross/degoog-stackexchange-engine", "engines/stackexchange", "Stack Exchange (store)"],
  ["forum", ETR_OFFICIAL, "engines/reddit", "Reddit"],
  ["forum", ETR_OFFICIAL, "engines/lemmy", "Lemmy"],
  ["forum", ETR_OFFICIAL, "engines/hacker-news", "Hacker News"],
  ["science", "searx", "europepmc", "Europe PMC"],
  ["science", "searx", "arxiv", "arXiv"],
  ["science", "searx", "core", "CORE"],
];
// Current engines by group, from their ids/names (images/news/videos variants are other tabs)
const ETR_GROUP = [
  ["science", /crossref|openalex|pubmed|semantic|arxiv|europepmc|(?:^|-)core(?:-|$)/i],
  ["forum", /forum|reddit|lemmy|hacker|stackexchange|stack-exchange/i],
  ["web", /startpage|bing|brave|duckduckgo|google|mojeek|yandex|yep|keenable|marginalia|chatnoir|qwant/i],
];
const ETR_PROTECT = /startpage|(?:^|-)bing(?:-|$)|wikipedia/i;
const etrGroupOf = (id, name) => { if (/(?:images|news|videos|visual)/i.test(`${id} ${name}`)) return null; for (const [g, re] of ETR_GROUP) if (re.test(id) || re.test(name || "")) return g; return null; };
// Same page = same address without scheme, www., trailing slash, fragment or tracking parameters
export const etrKey = (u) => {
  try { const x = new URL(u); for (const k of [...x.searchParams.keys()]) if (/^(?:utm_|ref$|fbclid|gclid)/i.test(k)) x.searchParams.delete(k); return (x.host.replace(/^www\./, "") + x.pathname.replace(/\/+$/, "") + (x.search || "")).toLowerCase(); } catch { return String(u || "").toLowerCase(); }
};
// The keep rule (pure, tested)
export const etrKeep = (m, g) => m.new10 >= 1 && m.err <= 0.3 && m.ms != null && m.ms <= 2000 && (g !== "web" || m.empty <= 0.3);
// Metrics from runs (pure, tested): runs[engine] = [{ok, n, ms, keys:[on-topic keys of its top 10], all:n10}] per search
export const etrMetrics = (runs, current, nq) => {
  const out = {};
  for (const [e, rs] of Object.entries(runs)) {
    const others = current.filter((c) => c !== e);
    let fresh = 0, on = 0;
    rs.forEach((r, qi) => {
      on += r.keys.length;
      const seen = new Set(others.flatMap((c) => (runs[c] && runs[c][qi] ? runs[c][qi].keys : [])));
      fresh += r.keys.filter((k) => !seen.has(k)).length;
    });
    const ms = rs.filter((r) => r.ok).map((r) => r.ms);
    out[e] = { p10: +(on / nq).toFixed(2), new10: +((fresh / nq) * 10).toFixed(1), err: +(rs.filter((r) => !r.ok).length / nq).toFixed(2), empty: +(rs.filter((r) => r.ok && !r.n).length / nq).toFixed(2), ms: ms.length ? Math.round(median(ms)) : null };
  }
  return out;
};

let _etrDg = null;
export const _setEtrDegoog = (x) => { _etrDg = Promise.resolve(x); }; // tests
const etrDegoog = () => (_etrDg ||= (async () => {
  for (const base of [process.env.DEGOOG_SRC, `${process.cwd()}/src`, "/app/src"].filter(Boolean)) {
    try {
      const S = `${base}/server`;
      const [srch, load, reg, store, ps, rs, paths] = await Promise.all([
        import(`${S}/search/index.ts`), import(`${S}/extensions/engines/loader.ts`), import(`${S}/extensions/compatibility-layer/registry.ts`),
        Promise.all([import(`${S}/extensions/store/repo-ops.ts`), import(`${S}/extensions/store/item-lifecycle.ts`)]),
        import(`${S}/utils/settings/plugin-settings.ts`), import(`${S}/extensions/store/reload-sync.ts`), import(`${S}/utils/paths.ts`),
      ]);
      return {
        one: (id, q) => srch.searchSingleEngine(id, q, 1, "any", undefined, undefined, undefined, undefined, undefined, undefined, { forceFresh: true, hardTimeout: true }),
        entries: () => load.allEngineEntries().map((e) => ({ id: e.id, name: e.instance && e.instance.name })),
        layer: async (l) => { const L = reg.compatLayer(l); return L && (await reg.isLayerOn(L)) ? L : null; },
        addRepo: (u) => store[0].addRepo(u).catch((e) => { if (!/already/i.test(String(e && e.message))) throw e; }),
        installItem: (u, p) => store[1].installItem(u, p, "engine"),
        uninstallItem: (u, p) => store[1].uninstallItem(u, p, "engine"),
        removeRepo: (u) => store[0].removeRepo(u),
        installed: () => store[1].getInstalledItems(),
        setSettings: ps.setSettings,
        reload: () => rs.reloadSync("engine", "bust").catch(() => {}),
        defaultsFile: paths.defaultEnginesFile(),
      };
    } catch {}
  }
  throw new Error("degoog's engine modules not found");
})());
const etrDefaults = (dg, patch) => {
  let d = {}; try { d = JSON.parse(fs.readFileSync(dg.defaultsFile, "utf8")) || {}; } catch {}
  Object.assign(d, patch);
  fs.writeFileSync(dg.defaultsFile + ".ct-tmp", JSON.stringify(d, null, 2)); fs.renameSync(dg.defaultsFile + ".ct-tmp", dg.defaultsFile);
};
const etrSleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); if (t.unref) t.unref(); });

// Install one candidate (off for real searches); returns its engine id, or {err}
const etrInstall = async (dg, c) => {
  const [g, src, code] = c, before = new Set(dg.entries().map((e) => e.id));
  try {
    if (src === "searx" || src === "fourget") {
      const L = await dg.layer(src); if (!L) return { err: `${src} layer off` };
      await L.install(code);
    } else { await dg.addRepo(src); await dg.installItem(src, code); }
    await dg.reload();
  } catch (e) { return { err: String((e && e.message) || e).slice(0, 80) }; }
  const fresh = dg.entries().filter((e) => !before.has(e.id) && !/(?:images|news|videos|visual)/i.test(e.id));
  if (!fresh.length) { const m = dg.entries().find((e) => e.id.toLowerCase().includes(code.split("/").pop().replace(/_noapi$/, ""))); return m ? { id: m.id, had: true } : { err: "installed, engine not found" }; }
  etrDefaults(dg, Object.fromEntries(fresh.map((e) => [e.id, false])));
  return { id: fresh[0].id, ids: fresh.map((e) => e.id) };
};
const etrSettings = async (dg, sid, g) => { try { await dg.setSettings(sid, { score: g === "web" ? "1" : "0.25", timeoutMs: "2000", safeSearch: "off", outgoingTransport: /brave/i.test(sid) ? "curl-impersonate" : "curl-fallback" }); } catch {} };

export const etrialRun = async () => {
  if (ETR.run) return ETR.run;
  ETR.run = (async () => {
    const cut = EVAL.res && EVAL.res.rel && typeof EVAL.res.rel.cut === "number" ? EVAL.res.rel.cut : null;
    if (cut == null) { ETR.state = "waiting for the eval"; return; }
    const sig = JSON.stringify([ETR_V, EVAL.res.model, ETR_CANDIDATES.map((c) => c[2] + c[1])]);
    let saved = null; try { saved = JSON.parse(fs.readFileSync(etrFile(), "utf8")); } catch {}
    if (saved && saved.sig === sig && saved.res) { Object.assign(ETR, { state: "done", res: saved.res, at: saved.at }); return; }
    const t0 = Date.now(), dg = await etrDegoog();
    await evalWaitIdle();
    ETR.state = "installing";
    // v192: what this trial installed survives a restart (another release mid-run restarted degoog and the re-run took
    // its own candidates for current engines): etrial-cand.json lists them until the run decides
    const candFile = `${DIR}/etrial-cand.json`;
    let mine = null; try { mine = JSON.parse(fs.readFileSync(candFile, "utf8")) || {}; } catch {}
    // no list yet (the v190/v191 runs wrote none): a candidate switched off in default-engines.json was installed by them
    if (!mine) { mine = {}; let d = {}; try { d = JSON.parse(fs.readFileSync(dg.defaultsFile, "utf8")) || {}; } catch {} for (const [k, v] of Object.entries(d)) if (v === false) mine[k] = { ids: [k] }; }
    const cand = {}, failed = {};
    for (const c of ETR_CANDIDATES) {
      const r = await etrInstall(dg, c);
      if (r.err) { failed[c[3]] = r.err; continue; }
      const ours = !r.had || mine[r.id];
      cand[r.id] = { c, had: !ours, ids: r.ids || (mine[r.id] && mine[r.id].ids) || [r.id] };
      if (ours) mine[r.id] = { ids: cand[r.id].ids };
    }
    try { fs.writeFileSync(candFile, JSON.stringify(mine)); } catch {}
    // engines in each group: current (installed before, on) + candidates
    const groups = { web: [], forum: [], science: [], answer: [] }, label = {};
    for (const e of dg.entries()) {
      if (cand[e.id]) { groups[cand[e.id].c[0]].push(e.id); label[e.id] = cand[e.id].c[3]; continue; }
      const g = etrGroupOf(e.id, e.name); if (g) { groups[g].push(e.id); label[e.id] = e.name || e.id; }
    }
    const current = Object.fromEntries(Object.entries(groups).map(([g, ids]) => [g, ids.filter((id) => !cand[id] || cand[id].had)]));
    const sets = await evalData();
    const qs = [...new Set(sets.rel.map((x) => x.q))];
    // run: every engine, every search, ETR_GAP apart per engine, engines side by side; idle before each search
    const raw = {}, sid = {};
    const all = Object.values(groups).flat();
    let done = 0;
    await Promise.all(all.map(async (id) => {
      raw[id] = [];
      for (const q of qs) {
        await evalWaitIdle();
        let r = null; try { r = await dg.one(id, q); } catch (e) { r = { results: [], timing: { status: "error", time: 0 } }; }
        const t = r.timing || {};
        if (t.id && !sid[id]) { sid[id] = t.id; if (cand[id] && !cand[id].had) await etrSettings(dg, t.id, cand[id].c[0]); }
        raw[id].push({ ok: String(t.status || "ok") === "ok" && !t.errorReason, n: (r.results || []).length, ms: t.time || 0, top: (r.results || []).slice(0, 10).map((x) => ({ k: etrKey(x.url), d: `${x.title || ""}\n${String(x.snippet || x.content || "").slice(0, 400)}` })) });
        done++; ETR.state = `searching ${done}/${all.length * qs.length}`;
        await etrSleep(ETR_GAP);
      }
    }));
    // score: one reranker pass per search over every distinct result of every engine
    const onTopic = new Set();
    for (let qi = 0; qi < qs.length; qi++) {
      const docs = new Map();
      for (const id of all) for (const x of raw[id][qi].top) if (!docs.has(x.k)) docs.set(x.k, x.d);
      if (!docs.size) continue;
      const keys = [...docs.keys()], s = await evalScore(keys.map(() => qs[qi]), keys.map((k) => docs.get(k)), null, `engines ${qi + 1}/${qs.length}`);
      keys.forEach((k, i) => { if (s[i] >= cut) onTopic.add(`${qi}|${k}`); });
    }
    const runs = Object.fromEntries(all.map((id) => [id, raw[id].map((r, qi) => ({ ok: r.ok, n: r.n, ms: r.ms, keys: r.top.map((x) => x.k).filter((k) => onTopic.has(`${qi}|${k}`)) }))]));
    // decide per group
    const res = { n: qs.length, cut, eng: {}, failed, kept: [], dropped: [], off: [] };
    for (const [g, ids] of Object.entries(groups)) {
      if (!ids.length) continue;
      const sub = Object.fromEntries(ids.map((id) => [id, runs[id]]));
      const m = etrMetrics(sub, current[g], qs.length);
      // a candidate's new results are counted against the CURRENT engines only (candidates don't hide each other)
      const win = ids.filter((id) => cand[id] && !cand[id].had && etrKeep(m[id], g));
      // two versions of one engine: keep the better one
      const base = (id) => label[id].replace(/\s*\(.*\)$/, "").toLowerCase();
      const best = {};
      for (const id of win) { const b = best[base(id)]; if (!b || m[id].new10 > m[b].new10 || (m[id].new10 === m[b].new10 && (m[id].ms || 9e9) < (m[b].ms || 9e9))) best[base(id)] = id; }
      const keep = new Set(Object.values(best));
      for (const id of ids) {
        const isCand = cand[id] && !cand[id].had;
        const k = isCand ? keep.has(id) : !(g === "web" && !ETR_PROTECT.test(id) && !etrKeep(m[id], g));
        res.eng[label[id]] = { g, ...m[id], ...(isCand ? { new: 1 } : {}), keep: k ? 1 : 0 };
        if (isCand && k) res.kept.push(label[id]);
        else if (isCand) res.dropped.push(label[id]);
        else if (!k) res.off.push(label[id]);
      }
    }
    // apply: winners on, losers uninstalled, failing current web engines off
    const on = {};
    for (const [id, x] of Object.entries(cand)) {
      if (x.had) continue;
      if (res.kept.includes(x.c[3])) { for (const i of x.ids) on[i] = true; continue; }
      try {
        if (x.c[1] === "searx" || x.c[1] === "fourget") { const L = await dg.layer(x.c[1]); if (L) await L.uninstall(x.c[2]); }
        else await dg.uninstallItem(x.c[1], x.c[2]);
      } catch {}
    }
    for (const id of Object.keys(label)) if (res.off.includes(label[id])) on[id] = false;
    etrDefaults(dg, on);
    // store repos added only for the trial and left with nothing installed: removed again
    try {
      const inst = await dg.installed(), used = new Set(inst.map((i) => normalizeRepo(i.repoUrl)));
      for (const u of new Set(ETR_CANDIDATES.map((c) => c[1]).filter((s) => /^https:/.test(s) && s !== ETR_OFFICIAL))) if (!used.has(normalizeRepo(u))) await dg.removeRepo(u).catch(() => {});
    } catch {}
    await dg.reload();
    try { fs.unlinkSync(candFile); } catch {}
    res.min = +((Date.now() - t0) / 60000).toFixed(1);
    Object.assign(ETR, { state: "done", res, at: Date.now(), err: "" });
    try { fs.writeFileSync(etrFile(), JSON.stringify({ sig, res, at: ETR.at })); } catch {}
  })().catch((e) => { ETR.state = "error"; ETR.err = String((e && e.message) || e).slice(0, 160); }).finally(() => { ETR.run = null; try { statusSoon(); } catch {} });
  return ETR.run;
};
const normalizeRepo = (u) => String(u || "").toLowerCase().replace(/\.git$/, "").replace(/\/+$/, "");
// Runs after the eval (it needs the eval's cut and data), at idle; a no-op once etrial.json matches
export const etrialAfterEval = async () => { try { await evalRun(); } catch {} if (EVAL.res) etrialRun(); };
export const etrialStatus = () => (ETR.res ? { ...ETR.res, at: new Date(ETR.at).toISOString() } : { state: ETR.state, ...(ETR.err ? { err: ETR.err } : {}) });
