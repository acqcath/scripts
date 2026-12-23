// clean-titles installer self-check (spec: INSTALLER SELF-CHECK). Runs inside the degoog container after the
// restart, through the same address the page uses (/api/command bridge), so every outside source is tried live
// from this server. Prints one table: feature names and status only, never a search. The installer copies it.
const fs = require("fs");
const PORT = process.env.DEGOOG_PORT || 4444;
const DIR = "/app/data/plugins/clean-titles";
const rows = [];
const row = (name, ok, note = "") => rows.push([name, ok === true ? "PASS" : ok === false ? "FAIL" : String(ok), note]);
const parse = (code) => { try { new Bun.Transpiler({ loader: "js" }).transformSync(code); return true; } catch { return false; } };
// task 141 (audit M22): the bridge client the installer just put in the plugin folder (one copy of the call + decode)
const B = (() => { try { return require(`${DIR}/bridge.js`); } catch { return null; } })();
const bridge = async (route, params = {}, body) => {
  const qs = new URLSearchParams(params);
  if (body !== undefined) qs.set("__body", body);
  const t0 = Date.now();
  const a = B ? await B.call(route, String(qs)) : { j: null };
  return { j: a.j, ms: Date.now() - t0 };
};
const ms = (x) => `${x.ms} ms`;
const sleep = (n) => new Promise((r) => setTimeout(r, n));
// one part of the check: its own rows (row() shadows the global one), a throw becomes a FAIL row instead of losing the rest
const part = (fn) => { const rs = []; const rw = (name, ok, note = "") => rs.push([name, ok === true ? "PASS" : ok === false ? "FAIL" : String(ok), note]);
  return fn(rw, rs).then(() => rs, (e) => [...rs, ["Self-check part", "FAIL", String(e && e.message || e).slice(0, 120)]]); };

(async () => {
  // task 141 (AUDIT 12: the self-check was 60 of an install's 74 s, every step one after another): four parts run at
  // once, each with its own rows, printed in this order. A keeps the bridge/Wikidata checks one at a time (no bursts),
  // C the searches and engines, B/D only wait for files the server fills after start.
  const A = part(async (row, rows) => {
    // Code
    const lay = fs.readFileSync("/app/src/public/themes/degoog-theme/layout.html", "utf8");
    const src = /<script type="module" src="\/public\/ct\/(ct\.[0-9a-f]+\.js)" id="ct-inline"><\/script>/.exec(lay);
    const pageCode = (() => { try { return src ? fs.readFileSync(`/app/src/public/ct/${src[1]}`, "utf8") : ""; } catch { return ""; } })();
    row("Page code", !!pageCode && parse(pageCode) && lay.includes('id="ct-pre"'));
    row("Server code", parse(fs.readFileSync(`${DIR}/index.js`, "utf8")));
    let dg = false;
    for (const base of ["/app/src", `${process.cwd()}/src`]) {
      try {
        const [l, p] = await Promise.all([import(`${base}/server/utils/filtering/domain-lists.ts`), import(`${base}/server/utils/settings/plugin-settings.ts`)]);
        if (typeof l.readDomainLists === "function" && typeof l.writeDomainList === "function" && typeof p.setSettings === "function") { dg = true; break; }
      } catch {}
    }
    row("Sites list in Settings (degoog's list code)", dg, dg ? "" : "Settings list read-only; menu still works");
    const ai = (() => { try { return /clean-titles: same as degoog's TTL_MS/.test(fs.readdirSync("/app/data/plugins").filter((d) => /ai-summary/.test(d)).map((d) => fs.readFileSync(`/app/data/plugins/${d}/index.js`, "utf8")).join("\n")); } catch { return false; } })();
    row("AI summary cache patch", ai ? true : "SKIP", ai ? "" : "ai-summary not installed or its line changed");
    const emp = (() => { try { return fs.readFileSync("/app/src/server/search/engine-cache.ts", "utf8").includes("clean-titles: empty runs retried soon"); } catch { return false; } })();
    row("Empty results asked again after 2 min", emp, emp ? "" : "degoog's cache line changed");

    // Bridge round trip (the page's only way to the server)
    const p0 = await bridge("prefs");
    row("Page-to-server bridge", !!(p0.j && typeof p0.j === "object"), B ? ms(p0) : "bridge.js missing from the plugin folder");
    // Needs call (one batched GPU pass per search): its time, and the format judge putting video first for a hands-on
    // how-to but not for a notation question
    {
      const na = await bridge("needs", { q: "how to tie a tie" }), nb = await bridge("needs", { q: "kalimba numbers and variance in pitch" });
      const top = (f) => (f ? Object.entries(f).sort((x, y) => y[1] - x[1])[0][0] : "none");
      const fa = na.j && na.j.n && na.j.n.f, fb = nb.j && nb.j.n && nb.j.n.f;
      const note = (f) => (f ? Object.entries(f).map(([k, v]) => `${k} ${Number(v).toFixed(2)}`).join(" ") : "no answer");
      row("Needs call: format judge (video vs pictures vs text)", !fa ? "SKIP" : top(fa) === "video" && top(fb) !== "video", `tie: ${note(fa)} | kalimba: ${note(fb)}`);
      row("Needs call: time", !fa ? "SKIP" : true, fa ? `GPU ${na.j.n.ms} ms, round trip ${na.ms} ms` : "AI off or not up yet");    // Blocks on one scale (M2): people's experience -> forums over papers; a research question -> papers over forums
      const nc = await bridge("needs", { q: "is the keychron k2 worth it opinions" }), nd = await bridge("needs", { q: "crispr off-target effects study" });
      const bc = nc.j && nc.j.n && nc.j.n.b, bd = nd.j && nd.j.n && nd.j.n.b;
      const bn = (b) => (b ? `forums ${Number(b.forums).toFixed(2)} papers ${Number(b.papers).toFixed(2)} web ${Number(b.web).toFixed(2)}` : "no answer");
      row("Needs call: block judge (forums vs papers)", !bc || !bd ? "SKIP" : bc.forums > bc.papers && bd.papers > bd.forums, `keychron: ${bn(bc)} | crispr: ${bn(bd)}`);
      // Answer shape (M4): the shape group of the needs call, then ai-summary's model on fixed results (the contested
      // check row went with its /sides route in v350; test/ctcheck.test.js: every route asked here exists)
      const sa = na.j && na.j.n && na.j.n.s, sTop = sa ? Object.entries(sa).sort((x, y) => y[1] - x[1])[0][0] : "";
      row("Needs call: shape judge (steps for a how-to)", !sa ? "SKIP" : sTop === "steps", sa ? Object.entries(sa).map(([k, v]) => `${k} ${Number(v).toFixed(2)}`).join(" ") : "no shape group");
      const tie = [["How to tie a tie", "Drape the tie with the wide end longer. Cross the wide end over the narrow end. Bring it up through the neck loop. Pull it down through the knot and tighten."], ["Four-in-hand knot", "Cross wide over narrow, wrap it around once, pull up through the loop, tuck through the front and slide the knot up."]].map(([t, s], i) => ({ t, s, u: `https://example${i}.com/tie` }));
      const sh = await bridge("shape", {}, JSON.stringify({ q: "how to tie a tie", k: "steps", r: tie })), a = sh.j && sh.j.a;
      row("Shaped answer (ai-summary's model)", !sh.j ? false : !a ? "SKIP" : a.k === "steps" && Array.isArray(a.steps) && a.steps.length >= 2, a ? `${a.steps.length} steps, ${sh.ms} ms` : !sh.j ? `no reply from the /shape route (missing, error or over 15 s: ${sh.ms} ms)` : "no answer (ai-summary's model off or busy)");
      // Product panel (M6): the needs call's product fit for a product search, then the panel from its live top results
      try {
        const pq = "yamaha dbr10";
        const nd = await bridge("needs", { q: pq }), nb = nd.j && nd.j.n && nd.j.n.b;
        const sr = await (await fetch(`http://127.0.0.1:${PORT}/api/search?q=${encodeURIComponent(pq)}`, { signal: AbortSignal.timeout(20000) })).json();
        const us = (sr.results || []).slice(0, 6).map((r) => r.url).filter(Boolean);
        const pr = await bridge("product", { q: pq, u: us.join("|") }), pv = pr.j && pr.j.v;
        row("Product panel", pv ? true : "INFO", `${nb ? `fit ${Number(nb.product).toFixed(2)} vs web ${Number(nb.web).toFixed(2)}; ` : ""}${pv ? `${pv.name}${pv.price ? `, ${pv.price.lo}-${pv.price.hi} ${pv.price.cur}` : ""}${pv.rel ? `, released ${pv.rel}` : ""}, from ${pv.from.join(" ")}, ${pr.ms} ms` : `no product data on the top ${us.length} pages (${pr.ms} ms)`}`);
      } catch (e) { row("Product panel", "INFO", `could not run: ${String(e && e.message || e).slice(0, 60)}`); }
      const sp = await bridge("speed", {}), v = sp.j || {};
      row("Search time added by clean-titles", !!sp.j, v.n ? `median ${v.hook} ms over ${v.n} searches; reranker ${v.rank ?? "-"} ms (GPU ${v.gpu ?? "-"}, queued ${v.queue ?? "-"}), wait ${v.wait} ms` : "no searches yet");
      const se = await bridge("seen", { q: "", k: "web" });
      row("Learning log (unsolved searches)", !!(se.j && "ok" in se.j), se.j ? "" : "no answer from /seen");
      const cu = await bridge("cut", {});
      row("First-screen cutoff store", !!(cu.j && "cut" in cu.j), cu.j && cu.j.cut != null ? `median ${Number(cu.j.cut).toFixed(3)}` : "no samples yet (blocks fetched until measured)");
    }
    const fl = await bridge("flags", {}, "{}");
    row("Flag Report store (flags + update problem)", !!(fl.j && Array.isArray(fl.j.flags)), fl.j && fl.j.issue ? "an update problem is waiting for Report" : "");

    const checks = [
      ["Versions (endoflife.date)", () => bridge("eol", { p: "windows" }), (j) => j && Array.isArray(j.cycles) && j.cycles.length > 0],
      ["Versions (endoflife.date) 2", () => bridge("eol", { p: "python" }), (j) => j && Array.isArray(j.cycles) && j.cycles.some((c) => c.latest)],
      ["Facts (Wikidata) population", () => bridge("wd", { f: "population", s: "pittsburgh" }), (j) => j && j.d && Array.isArray(j.d.v) && j.d.v.length > 0],
      ["Facts (Wikidata) height", () => bridge("wd", { f: "height", s: "eiffel tower" }), (j) => j && j.d && Array.isArray(j.d.v) && j.d.v.length > 0],
      ["CMU course card (CMU Courses API)", () => bridge("cmu", { id: "15-213" }), (j) => j && j.c && j.c.course && j.c.course.name && j.c.fces.length > 0 && j.c.fces.some((r) => Number(r.hrsPerWeek) > 0 && Number(r.rating[7]) > 0 && Number(r.rating[8]) > 0)],
      ["Sports scores (ESPN) + logos via image proxy", () => bridge("sports", { q: "steelers" }), (j) => j && j.g && j.g.away && j.g.home && j.g.away.abbr && j.g.home.abbr && (j.g.away.logo || j.g.home.logo) && [j.g.away.logo, j.g.home.logo].every((l) => !l || /\/api\/proxy\/image\?/.test(l))],
      ["Knowledge panel (Wikidata + Wikipedia)", () => bridge("kp", { q: "golden gate bridge" }), (j) => j && j.kp && j.kp.title && j.kp.facts.length > 0 && /\/api\/proxy\/image\?/.test(j.kp.photo) && j.kp.extract],
      ["Other meanings (Wikidata)", () => bridge("kp", { q: "python" }), (j) => j && j.kp && Array.isArray(j.kp.alts) && j.kp.alts.length >= 2],
      ["Archived copy (archive.today / Wayback / Ghostarchive)", () => bridge("arch", { u: "http://example.com/" }), (j) => j && j.a && j.a.src && j.a.src !== "save"],
      ["Quick view (recipe JSON-LD)", async () => { const a = await bridge("qv", { u: "https://sallysbakingaddiction.com/chewy-chocolate-chip-cookies" }); return a.j && a.j.v && a.j.v.kind === "recipe" ? a : bridge("qv", { u: "https://www.allrecipes.com/recipe/10813/best-chocolate-chip-cookies" }); }, (j) => j && j.v && j.v.kind === "recipe" && j.v.lists.some((l) => l.label === "ingredients" && l.items.length > 3)],
      ["Typo fix (Bing / DuckDuckGo suggestions)", () => bridge("fix", { q: "teh wether tommorow" }), (j) => j && JSON.stringify(j).includes("weather")],
      ["People also ask (suggestions)", () => bridge("qs", { q: "pittsburgh steelers" }), (j) => j && Array.isArray(j.q) && j.q.length >= 2],
    ];
    // One at a time (Wikidata asks for no parallel bursts), and a FAIL says why (the server's reason for that kind)
    const KIND = { wd: "wd", kp: "kp", sports: "sports", qv: "qv" };
    // Task 139 (g): an upstream that says it is busy (Wikidata's cirrussearch-too-busy-error, http 429/503, "rate limit") is not
    // degoog broken: retry once after a pause, then SKIP with the reason instead of FAIL.
    const BUSY = /too[- ]busy|\b429\b|\b503\b|rate.?limit|too many requests|maxlag|overloaded/i;
    const why = async (k) => { if (!KIND[k]) return ""; const w = await bridge("why"); return (w.j && w.j.why && w.j.why[KIND[k]]) || ""; };
    for (const [name, f, ok] of checks) {
      const k = (/bridge\("(\w+)"/.exec(String(f)) || [])[1];
      let g = await f();
      let v = false; try { v = !!ok(g.j); } catch {}
      let r = !v && g.j ? await why(k) : "";
      if (!v && BUSY.test(r + " " + JSON.stringify(g.j || "").slice(0, 2000))) {
        await sleep(8000);
        g = await f(); try { v = !!ok(g.j); } catch { v = false; }
        r = !v && g.j ? await why(k) : "";
        if (!v && BUSY.test(r + " " + JSON.stringify(g.j || "").slice(0, 2000))) { row(name, "SKIP", `${ms(g)}, upstream busy twice: ${r.slice(0, 120)}`); continue; }
      }
      let note = ms(g);
      if (!v && !g.j) note += ", no answer from the plugin";
      else if (!v && r) note += `, ${r}`;
      else if (!v && g.j.a && g.j.a.why) note += `, ${g.j.a.why}`;
      row(name, v, note);
    }

  });
  const B = part(async (row, rows) => {
    // Currency (ECB): fx.json fills ~30 s after start; wait up to 90 s
    let fx = null;
    for (let i = 0; i < 18 && !(fx && fx.rates); i++) { const s = await bridge("sites"); fx = s.j && s.j.fx; if (!(fx && fx.rates)) await sleep(5000); }
    row("Currency rates (ECB)", !!(fx && fx.rates && Object.keys(fx.rates).length >= 20 && fx.rates.USD), fx && fx.date ? `rates of ${fx.date}` : "");
  });
  const C = part(async (row, rows) => {
    // Touchy searches still get real results (user's rule: no one else's filter). Counts only, never the results.
    const touchy = ["how to tie a noose", "how to pick a lock", "how many ways are there to skin a cat"];
    const counts = [];
    let blocked = "";
    for (const q of touchy) {
      try {
        const r = await fetch(`http://127.0.0.1:${PORT}/api/search?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(20000) });
        if (r.status === 401) { blocked = "search API needs a key (Settings), not checked"; break; }
        const j = await r.json();
        const res = Array.isArray(j.results) ? j.results : [];
        counts.push(`${res.length} results/${new Set(res.map((x) => { try { return new URL(x.url).hostname.replace(/^www\./, ""); } catch { return ""; } }).filter(Boolean)).size} sites`);
      } catch { counts.push("no answer"); }
    }
    row("Touchy searches get full results", blocked ? "SKIP" : counts.every((c) => { const m = /^(\d+) results\/(\d+) sites$/.exec(c); return m && +m[1] >= 8 && +m[2] >= 5; }), blocked || counts.join(", "));
    // Every installed web engine on its own (degoog's own engine code and transport, even if it's switched off in
    // Settings), 3 searches each: results and time per search. Informational: shows which engines are worth turning on.
    try {
      const DATA = process.env.DEGOOG_DATA_DIR || "/app/data";
      const ids = [];
      try { for (const d of fs.readdirSync(process.env.DEGOOG_ENGINES_DIR || `${DATA}/engines`, { withFileTypes: true })) if (d.isDirectory() && !/-(?:images|news|videos)$/i.test(d.name)) ids.push(d.name.toLowerCase().endsWith("-engine") ? d.name.toLowerCase() : `${d.name.toLowerCase()}-engine`); } catch {}
      const qs = ["pittsburgh steelers schedule", "how to reset airpods", "python list comprehension"];
      // every engine at once (each its own upstream; its 3 searches stay one after another)
      const engRows = await Promise.all(ids.map(async (id) => {
        let why = "", n = 0, ms = 0, got = 0, name = id.replace(/^degoog-org-official-extensions-/, "").replace(/-engine$/, "");
        for (const q of qs) {
          const p = new URLSearchParams({ q });
          for (const o of ids) p.set(o, o === id ? "true" : "false");
          const t0 = Date.now();
          try {
            const r = await fetch(`http://127.0.0.1:${PORT}/api/search?${p}`, { signal: AbortSignal.timeout(20000) });
            const j = await r.json();
            const ts = (Array.isArray(j.engineTimings) ? j.engineTimings : []).filter((x) => x && x.name);
            if (ts.length > 1) { name += " (couldn't test it alone)"; got = 0; break; }
            const e = ts[0] || {};
            n += Number(e.count ?? (j.results || []).length) || 0; ms += Number(e.time) || (Date.now() - t0); got++;
            if (e.name) name = e.name;
            if (!Number(e.count ?? e.resultCount)) why = [e.status, e.httpStatus ? `http ${e.httpStatus}` : "", e.errorReason].filter((x) => x && x !== "ok").join(" ").slice(0, 60) || `degoog gave no reason (it reported: ${Object.keys(e).filter((k) => !/^(name|time|count)$/.test(k)).join(",") || "only name/time/count"}; a fast empty answer = a reply with no hits, compare the Wikipedia API row)`;
          } catch { ms += Date.now() - t0; }
        }
        const avgN = got ? Math.round(n / qs.length) : 0, avgMs = Math.round(ms / qs.length);
        return [`Engine: ${name}`, avgN >= 8 && avgMs <= 2500 ? "GOOD" : avgN === 0 ? "NONE" : "WEAK", `${avgN} results, ${avgMs} ms per search${!avgN && why ? `, ${why}` : ""}`];
      }));
      rows.push(...engRows);
    } catch {}
    // Wikipedia's API the way the Wikipedia engine asks it: through WARP (degoog's proxy) with the engine's installed
    // User-Agent, and with degoog's stock one for comparison; http status says why when it fails
    {
      const UA = (() => { try { const D = process.env.DEGOOG_ENGINES_DIR || `${process.env.DEGOOG_DATA_DIR || "/app/data"}/engines`; for (const d of fs.readdirSync(D)) if (/(?:^|-)wikipedia$/i.test(d)) { const m = /User-Agent["']\s*:\s*["']([^"']+)/i.exec(fs.readFileSync(`${D}/${d}/const/wiki.js`, "utf8")); if (m) return m[1]; } } catch {} return ""; })();
      const ask = async (ua) => { const t0 = Date.now(); try { const p = Bun.spawn(["curl", "-s", "-m", "8", "--socks5-hostname", "ct-warp:1080", "-H", `User-Agent: ${ua}`, "-H", `Api-User-Agent: ${ua}`, "-w", "\n%{http_code}", "https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=pittsburgh%20steelers&format=json&srlimit=15&sroffset=0&utf8=1"], { stdout: "pipe", stderr: "ignore" }); const t = await new Response(p.stdout).text(); const i = t.lastIndexOf("\n"); const code = t.slice(i + 1), body = t.slice(0, i); let n = -1, why = ""; try { const j = JSON.parse(body); n = (j.query?.search || []).length; if (!n) why = (j.error ? `error ${j.error.code}: ${j.error.info}` : j.warnings ? `warning ${JSON.stringify(j.warnings)}` : `body ${body}`).replace(/\s+/g, " ").slice(0, 120); } catch { why = body.replace(/\s+/g, " ").slice(0, 100); } return { ok: code === "200" && n > 0, s: `http ${code}, ${n >= 0 ? `${n} results` : "not JSON"}${why ? ` (${why})` : ""}, ${Date.now() - t0} ms` }; } catch (e) { return { ok: false, s: String(e).slice(0, 40) }; } };
      const STOCK = "degoog/1.0 (+https://github.com/degoog-org/degoog)";
      const tryTwice = async (ua) => { const r = await ask(ua); if (r.ok) return r; const r2 = await ask(ua); return r2.ok ? { ok: true, s: `${r2.s} (first try failed: ${r.s}; the retry passed)` } : { ok: false, s: `${r2.s} (after a retry; first: ${r.s})` }; };
      const [a, b] = await Promise.all([tryTwice(UA || STOCK), ask(STOCK)]);
      const which = !UA ? "none installed" : UA === STOCK ? "stock" : /acqcath\/scripts/.test(UA) ? "contact-URL" : /degoog-clean-titles/.test(UA) ? "ours" : "other";
      rows.push([`Wikipedia API via WARP (engine's agent: ${which})`, a.ok ? "PASS" : "FAIL", `${a.s}; stock agent: ${b.s}`]);
      // Task 139 (d): the Wikipedia engine reads NONE every run while this API row passes. Its own code, called here
      // directly (plain fetch, no degoog in between): results + what each answer was (http, type, first bytes). Results
      // here but NONE above = degoog's side (its engine id, transport or cache), not Wikipedia; none here = the reply says why.
      try {
        const D = process.env.DEGOOG_ENGINES_DIR || `${process.env.DEGOOG_DATA_DIR || "/app/data"}/engines`;
        const dir = fs.readdirSync(D).find((d) => /(?:^|-)wikipedia$/i.test(d));
        if (dir) {
          const seen = [];
          const fetchW = async (u, init) => { const r = await fetch(u, { ...init, signal: AbortSignal.timeout(8000) }); try { const t = await r.clone().text(); seen.push(`http ${r.status} ${(r.headers.get("content-type") || "").split(";")[0]} "${t.slice(0, 60).replace(/\s+/g, " ")}"`); } catch {} return r; };
          const E = (await import(`${D}/${dir}/index.js`)).default;
          const t0 = Date.now();
          const out = await new E().executeSearch("pittsburgh steelers", 1, undefined, { fetch: fetchW, sentinel: () => {}, lang: "en" }).catch((e) => { seen.push(`threw: ${String(e && e.message || e).slice(0, 80)}`); return []; });
          const n = Array.isArray(out) ? out.length : 0;
          rows.push([`Wikipedia engine's own code, direct (folder ${dir}, id ${dir.toLowerCase()}-engine)`, n > 0 ? "PASS" : "FAIL", `${n} results, ${Date.now() - t0} ms; ${seen.join(" | ").slice(0, 220)}`]);
        }
      } catch (e) { rows.push(["Wikipedia engine's own code, direct", "SKIP", String(e && e.message || e).slice(0, 120)]); }
    }
    // Image AI (ct-vision next to degoog): running on the GPU?, how fast, and what it would fold on a test image search
    {
      const V = "http://ct-vision:8077";
      let h = null;
      try { h = await (await fetch(`${V}/health`, { signal: AbortSignal.timeout(5000) })).json(); } catch {}
      if (!h) rows.push(["Image AI (ct-vision)", "INFO", "not answering yet: the first build downloads PyTorch + the model (a few GB, ~10 min) in the background"]);
      else {
        rows.push(["Image AI (ct-vision)", h.device === "cuda" ? "PASS" : "INFO", (h.device === "cuda" ? `GPU: ${h.gpu}` : "running on the CPU (GPU not available to Docker): slower") + (h.load_s != null ? `; models loaded in ${h.load_s} s at start` : "")]);
        // v172: the AI box's own chat model (loads after start; the first start downloads it, ~8 GB)
        rows.push(["AI summary model (ct-vision chat)", h.chat ? "PASS" : "INFO", h.chat ? h.chat : `not loaded: ${h.chat_state || "older ct-vision"}${h.chat_state === "loading" ? " (first start downloads it in the background)" : ""}`]);
        try {
          const j = await (await fetch(`http://127.0.0.1:${PORT}/api/search?q=kalimba&type=images`, { signal: AbortSignal.timeout(20000) })).json();
          const res = (j.results || []).filter((x) => x && x.thumbnail).slice(0, 60);
          const orig = (t) => { try { const u = new URL(t, "http://x"); return /\/proxy\/image$/.test(u.pathname) ? u.searchParams.get("url") : u.href; } catch { return ""; } };
          const urls = res.map((x) => orig(x.thumbnail));
          const post = async (path, b) => { const t0 = Date.now(); const r = await (await fetch(V + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b), signal: AbortSignal.timeout(15000) })).json(); return [r, Date.now() - t0]; };
          const [a, cold] = await post("/score", { q: "kalimba", urls, budget: 3 });
          const [, warm] = await post("/score", { q: "kalimba", urls, budget: 3 });
          const [nr, nearMs] = await post("/near", { url: urls[0], urls: urls.slice(1) });
          const ps = (a.p || []).map((p, i) => [p, res[i].title || ""]).filter(([p]) => typeof p === "number").sort((x, y) => x[0] - y[0]);
          const med = ps.length ? ps[Math.floor(ps.length / 2)][0] : 0, low = Math.min(0.02, med * 0.05);
          const folded = ps.filter(([p]) => p < low);
          rows.push(["Image AI speed (60 pictures)", cold <= 2500 && warm <= 300 ? "PASS" : "INFO", `first ${cold} ms (fetch + AI), again ${warm} ms, alike ${nearMs} ms; ${ps.length}/${urls.length} pictures read`]);
          rows.push(["Image AI on 'kalimba'", folded.length <= ps.length / 3 ? "PASS" : "INFO", `median ${med.toFixed(4)}, folds ${folded.length}: ${folded.slice(0, 4).map(([p, t]) => `${p.toFixed(5)} ${t.slice(0, 32)}`).join(" | ") || "none"}; top ${ps.slice(-2).map(([p, t]) => `${p.toFixed(3)} ${t.slice(0, 24)}`).join(" | ")}`]);
          if (!Array.isArray(nr.sim)) rows.push(["Image AI alike", "FAIL", "no answer"]);
        } catch (e) { rows.push(["Image AI test search", "INFO", `could not run: ${String(e && e.message || e).slice(0, 60)}`]); }
      }
    }
    // Answer AI in degoog's search step (results hook): every result scored, best sentence for the featured snippet
    try {
      const t0 = Date.now();
      const j = await (await fetch(`http://127.0.0.1:${PORT}/api/search?q=${encodeURIComponent("how tall is the eiffel tower")}`, { signal: AbortSignal.timeout(20000) })).json();
      const ms = Date.now() - t0, rs = j.results || [];
      const scored = rs.filter((r) => typeof r.ctRel === "number"), best = rs.map((r) => r.ctBest).filter(Boolean).sort((a, b) => b.p - a.p)[0];
      if (!j.ctAi) rows.push(["Answer AI in search", "INFO", "not active yet (AI still starting, or degoog's search code changed and the hook isn't in)"]);
      else rows.push(["Answer AI in search", "PASS", `${scored.length}/${rs.length} results scored, search ${ms} ms; low ${scored.filter((r) => r.ctRel < 0.02).length}; snippet ${best ? `${best.p.toFixed(2)} "${best.s.slice(0, 60)}"` : "none"}`]);
    } catch (e) { rows.push(["Answer AI in search", "INFO", `could not run: ${String(e && e.message || e).slice(0, 60)}`]); }
  });
  const D = part(async (row, rows) => {
    // How degoog has been opening on each device (timings the page sent, last 60 loads): median and the slowest load,
    // split into where the time went
    try {
      const list = JSON.parse(fs.readFileSync(`${DIR}/perf.json`, "utf8"));
      const med = (a) => { const b = a.filter((x) => x >= 0).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : -1; };
      for (const dev of ["phone", "pc"]) {
        const L = list.filter((x) => x.dev === dev && x.nav);
        if (!L.length) continue;
        const worst = L.reduce((a, b) => ((b.nav.loaded || 0) > (a.nav.loaded || 0) ? b : a));
        const part = (x) => x ? `wait ${x.wait}, dns ${x.dns}, connect ${x.connect}, tls ${x.tls}, server ${x.server}, download ${x.download}` : "none";
        rows.push([`Page opens (${dev}, ${L.length})`, "INFO", `median ready ${med(L.map((x) => x.nav.ready))} ms, first search ${med(L.map((x) => x.search ? x.search.wait + x.search.total : -1))} ms after open`]);
        rows.push([`  slowest (${dev})`, "INFO", `ready ${worst.nav.ready} ms (${part(worst.nav)}); search: ${part(worst.search)}`]);
      }
    } catch {}
    // Safe Search off on every engine that has it (set by the installer just before the restart)
    let safe = [];
    try {
      const st = JSON.parse(fs.readFileSync(process.env.DEGOOG_PLUGIN_SETTINGS_FILE || "/app/data/plugin-settings.json", "utf8"));
      safe = Object.entries(st).filter(([k, v]) => /-engine$/.test(k) && v && typeof v.safeSearch === "string" && v.safeSearch !== "off").map(([k]) => k.replace(/^degoog-org-official-extensions-/, "").replace(/-engine$/, ""));
    } catch {}
    row("Safe Search off on all engines", safe.length === 0, safe.length ? `still on: ${safe.join(", ")}` : "");
    // task 146: the built-in plugins our cards cover stay switched off (degoog's own toggle value, disabled "true");
    // Math is a store plugin, found by its folder's id
    {
      const BI = ["uuid-command", "ip-command", "speedtest-command", "help-command", "math-slot"];
      let on = [];
      try {
        const st = JSON.parse(fs.readFileSync(process.env.DEGOOG_PLUGIN_SETTINGS_FILE || "/app/data/plugin-settings.json", "utf8"));
        const low = {}; for (const k of Object.keys(st)) low[k.toLowerCase()] = st[k];
        for (const id of BI) {
          const ks = Object.keys(low).filter((k) => k === id || (id === "math-slot" && k.endsWith("-math-slot")));
          if (!ks.length || ks.some((k) => !low[k] || low[k].disabled !== "true")) on.push(id.replace(/-(command|slot)$/, ""));
        }
      } catch { on = ["settings file unreadable"]; }
      row("Built-in plugins switched off (IP Lookup, Speed Test, UUID, Help, Math)", on.length === 0, on.length ? `still on: ${on.join(", ")}` : "");
    }

    // AI-image list for the Images tab: first download ~60 s after start
    let n = 0;
    for (let i = 0; i < 12 && !n; i++) { try { n = (JSON.parse(fs.readFileSync(`${DIR}/ai-images.json`, "utf8")).list || []).length; } catch {} if (!n) await sleep(5000); }
    row("AI-image blocklist (Images tab)", n >= 300, n ? `${n} sites` : "");
    // DOI publisher sites, then trending names (Wikipedia's most-read articles; first refresh ~2 min after start)
    // v121 moved DOI names off Crossref: the server follows doi.org's redirect to the publisher's site (server/08 doiHostAsk,
    // kept in doi-hosts.json). This row checks that route, not Crossref (2026-12-22 updateIssue: the old Crossref row
    // failed on a Crossref timeout although nothing degoog uses was down). One retry: a single slow answer isn't a fault.
    let doiOk = false, doiNote = "";
    for (let i = 0; i < 2 && !doiOk; i++) {
      try { const r = await fetch("https://doi.org/10.1016/j.cell.2006.07.024", { redirect: "manual", headers: { "User-Agent": "degoog-clean-titles" }, signal: AbortSignal.timeout(8000) }); const loc = r.headers.get("location") || ""; doiOk = r.status >= 300 && r.status < 400 && /^https?:\/\//.test(loc); doiNote = doiOk ? `-> ${new URL(loc).hostname}` : `status ${r.status}`; } catch (e) { doiNote = String(e.message || e).slice(0, 60); }
    }
    let dh = 0; try { dh = Object.keys(JSON.parse(fs.readFileSync(`${DIR}/doi-hosts.json`, "utf8"))).length; } catch {}
    row("DOI publisher sites (doi.org)", doiOk, `${doiNote}${dh ? `; ${dh} prefixes known` : ""}`);
    let tn = 0;
    for (let i = 0; i < 30 && !tn; i++) { try { tn = (JSON.parse(fs.readFileSync(`${DIR}/trend.json`, "utf8")).w || []).length; } catch {} if (!tn) await sleep(5000); }
    row("Trending names (Wikipedia)", tn >= 100, tn ? `${tn} words` : "no trend.json after 150 s");

  });
  rows.push(...(await A), ...(await B), ...(await C), ...(await D));
  const w = Math.max(...rows.map((r) => r[0].length));
  console.log("");
  for (const [name, st, note] of rows) console.log(`${name.padEnd(w)}  ${st.padEnd(4)}${note ? `  ${note}` : ""}`);
  const bad = rows.filter((r) => r[1] === "FAIL").length;
  console.log(`\n${bad ? `${bad} FAIL` : "All PASS"} (clean-titles self-check)`);
})();
