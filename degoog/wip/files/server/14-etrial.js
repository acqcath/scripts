// ----- server/14-etrial.js: degoog's own engine modules (etrDegoog), for server/18-meta -----
// v349 (task 113): the engine trial runner (every engine worth trying, measured on the eval's public searches; ran once at
// v189, GATE.md v189) is gone with its candidates list, keep rule and metrics; only the handle on degoog's engine
// modules stays: the engine list for 18-meta.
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
        instances: () => load.allEngineEntries(), // server/18 (task 44)
        layer: async (l) => { const L = reg.compatLayer(l); return L && (await reg.isLayerOn(L)) ? L : null; },
        addRepo: (u) => store[0].addRepo(u).catch((e) => { if (!/already/i.test(String(e && e.message))) throw e; }),
        installItem: (u, p) => store[1].installItem(u, p, "engine"),
        uninstallItem: (u, p) => store[1].uninstallItem(u, p, "engine"),
        removeRepo: (u) => store[0].removeRepo(u),
        compat: (l) => reg.compatLayer(l) || null, // task 178: a SearX engine's uninstall (server/14b), on or off
        installed: () => store[1].getInstalledItems(),
        setSettings: ps.setSettings,
        reload: () => rs.reloadSync("engine", "bust").catch(() => {}),
        defaultsFile: paths.defaultEnginesFile(),
      };
    } catch {}
  }
  throw new Error("degoog's engine modules not found");
})());
