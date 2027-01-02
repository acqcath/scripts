// ----- server/12-routes.js: routes: the one route table (every /bridge call lands here) -----
// (a one-word name's card offered "How do desmo valves work?": the engines' "People also ask" can be
// about a near-miss word, and the reranker scores it as on topic). A question is kept, for the card's spare lines and
// the PAA box alike, only when it names what was searched: every word of a short search (1-3 words), at least half of
// a longer one; a word counts with a plural or possessive ending, never as a shorter or different word.
const QS_FRAME = new Set("what whats does do did is are was were the a an of how who why when where which can could mean means meaning definition define to in on for it its this that".split(" "));
const qsWords = (t) => String(t || "").toLowerCase().replace(/['\u2019]s\b/g, "").split(/[^\p{L}\p{N}]+/u).filter((w) => w && !QS_FRAME.has(w));
export const qsNames = (t, q) => {
  const qw = [...new Set(qsWords(q))], tw = new Set(qsWords(t));
  if (!qw.length) return true;
  const n = qw.filter((w) => tw.has(w) || tw.has(`${w}s`) || tw.has(`${w}es`)).length;
  return qw.length <= 3 ? n === qw.length : n * 2 >= qw.length;
};
// one People-also-ask run per search (the questions and their fit), shared by the page's /qs ask (made at
// page load by the early listener, inline.js) and the search itself: qsWith puts it on the results, so the box is in
// hand in the pass that draws them even when the results land first. Only a run the page asked starts anything.
const QSRUN = new Lru(300);
const QS_WAIT_MS = 400;
export const qsFor = (q) => {
  const k = String(q || "").trim().toLowerCase(), hit = QSRUN.get(k);
  if (hit && Date.now() - hit.t < 600000) return hit.p;
  const p = (async () => {
    let qs = [], sc = null;
    try { if (!skip(norm(q))) qs = (await questions(q)).filter((t) => qsNames(t, q)); } catch {}
    // each question's fit to the search on the results' own scale (the answer AI, same as ctRel), so the page
    // places the box by the same worth rule as every box (page/08 placeAt); no AI in time = no scores (old place)
    if (qs.length) try { const j = await vis("/rank", { q, docs: qs }, 1200); if (j && Array.isArray(j.s) && j.s.length === qs.length) sc = j.s; } catch {}
    return sc ? { q: qs, s: sc } : { q: qs };
  })();
  QSRUN.set(k, { p, t: Date.now() });
  p.then((j) => { if (!j.q.length && QSRUN.get(k)?.p === p) QSRUN.delete(k); }, () => QSRUN.delete(k)); // none: asked afresh next time, as before
  return p;
};
// The run the page already asked for this search, waited for at most QS_WAIT_MS once the hook's own work is done (a
// run still going then was 200-250 ms from done in the bench, found/360.md; the results it holds still land sooner
// than before the early asks) -> result.ctQs
// {q, j} -> inline.js __ctQSW -> page/04 ready("qs"). No run (the page didn't ask: other tabs, page 2, its own
// background searches) = nothing asked here.
export const qsWith = async (result, query, params) => {
  const q = String(query || "").trim().slice(0, 300), hit = q && QSRUN.get(q.toLowerCase());
  if (!result || !hit || q.startsWith("!") || mtType(params) !== "web" || Number((params && params.page) || 1) > 1) return;
  const cap = new Promise((r) => { const t = setTimeout(() => r(null), QS_WAIT_MS); if (t.unref) t.unref(); });
  const j = await Promise.race([hit.p.catch(() => null), cap]);
  if (j && j.q.length) result.ctQs = { q: q.toLowerCase(), j };
};
// /relay only reaches plugin routes: the path is checked as fetch will resolve it, so `..` / `.` segments can't step
// out to Settings or any other degoog route (audit B1/SB12: `/api/plugin/x/../../api/...` passed the old regex)
export const relayPathOk = (path) => {
  const p = String(path || "").split("?")[0];
  if (!/^\/api\/plugin\/[\w.-]+\/[\w./-]*$/.test(p) || p.split("/").some((x) => x === "." || x === "..")) return false;
  try { return new URL(p, "http://127.0.0.1").pathname === p; } catch { return false; }
};
// degoog's GETs the page makes before its first search (no query string); the early script answers them from /boot
const BOOT_PATHS = ["/api/engines", "/api/search-tabs", "/api/settings/tab-order", "/api/settings/languages", "/api/settings/appearance", "/api/search-bar/actions", "/api/settings/streaming", "/api/commands"];
export const routes = [
  {
    // ⚑ Save: {q, type, cats, note, ctx, top: [{title, url, snippet}]} is kept until you send -> {n: how many wait}
    method: "post",
    path: "/flag",
    async handler(req) {
      const b = await bodyOf(req);
      const q = String(b.q || "").trim().slice(0, 300);
      if (!q) return jsonOut({ n: flagCount() });
      const F = readFlags(), now = Date.now();
      // the page sends again until it hears back (cid = that one report): never saved twice
      const cid = String(b.cid || "").slice(0, 40);
      if (cid) {
        if ((F.cids || []).includes(cid)) return jsonOut({ n: flagCount() });
        F.cids = [...(F.cids || []), cid].slice(-200);
      }
      // a report that waited for degoog keeps the time you sent it
      const at = +b.at > now - 7 * 864e5 && +b.at <= now ? +b.at : now;
      // ids stay unique even for two saves in the same millisecond
      const id = Math.max(now, ...F.list.map((f) => +f.id + 1 || 0));
      // shots: how many pictures of the screen follow (/flagshot); the report waits for them up to SHOT_WAIT
      const shotsWant = Math.max(0, Math.min(2, Math.round(+b.shots || 0)));
      F.list.push({ id, t: at, saved: now, ...(cid ? { cid } : {}), ...(shotsWant && cid ? { shotsWant } : {}), q, type: String(b.type || "web").slice(0, 40), cats: flagCats(b.cats), note: String(b.note || "").trim().slice(0, 20000), ctx: flagCtxClean(b.ctx), snap: flagSnapClean(b.snap), log: flagLogClean(b.log), glance: flagGlanceClean(b.glance), unshown: flagUnshownClean(b.unshown), srvWhy: flagSrvWhy(WHY),
        page: (Array.isArray(b.page) ? b.page : []).slice(0, 60).map((x) => String(x || "").slice(0, 180)).filter(Boolean),
        top: (Array.isArray(b.top) ? b.top : []).slice(0, 10).map((r) => ({ ai: r && r.ai !== null && r.ai !== "" && Number.isFinite(+r.ai) ? Math.max(0, Math.min(1, +r.ai)) : null, title: String((r && r.title) || "").slice(0, 200), url: String((r && r.url) || "").slice(0, 500), snippet: String((r && r.snippet) || "").slice(0, 300) })).filter((r) => /^https?:\/\//.test(r.url)) });
      flagKindTrim(F.list[F.list.length - 1], b.kind); // the kind of problem decides what it carries
      if (F.list.length > 500) { F.list = F.list.slice(-500); shotPrune(F.list); }
      saveFlags(); pcWrite(); statusSoon();
      // its pictures didn't all come: it goes without them once SHOT_WAIT is over (the PC's watcher wakes on pc.json)
      if (F.list[F.list.length - 1].shotsWant) { const w = setTimeout(() => pcWrite(), SHOT_WAIT + 500); if (w.unref) w.unref(); }
      return jsonOut({ n: flagCount() });
    },
  },
  {
    // One part of a ⚑'s picture of the screen (page/06 shotSend): {cid, state, i, n, part, w, h, ms} or {cid, state, err}
    method: "post",
    path: "/flagshot",
    async handler(req) {
      const b = await bodyOf(req);
      const F = readFlags(), r = shotPart(F, b);
      if (r === "done") { saveFlags(); pcWrite(); }
      // unknown report (already pruned) or a bad part: answered as done, so the page doesn't keep sending it
      return jsonOut({ ok: true, ...(r && r !== "done" ? { why: r } : {}) });
    },
  },
  {
    // ⚑ What's waiting: {flags, issue: the updater's last problem}; ?sent=1 (the Send tap) marks it all as sent
    method: "post",
    path: "/flags",
    async handler(req) {
      // a report still waiting for its pictures (at most SHOT_WAIT) isn't sent yet
      const open = flagOpen().filter((f) => flagReady(f)), i = flagIssue();
      // The PC job's reason a send failed: shown on /status, so a check from any device sees it (no PC log)
      const why = new URL(req.url).searchParams.get("why");
      if (why !== null) { FLAG_JOB.why = String(why).slice(0, 300); FLAG_JOB.whyAt = Date.now(); statusSoon(); return jsonOut({ ok: true }); }
      if (new URL(req.url).searchParams.get("sent") === "1") {
        // only what the prompt carried (ids=..., issue=1): a ⚑ saved while it was being sent, or one left out to fit,
        // stays waiting for the next send; no ids = an old job: everything
        const sp = new URL(req.url).searchParams, F = readFlags(), now = Date.now();
        FLAG_JOB.sent = now; FLAG_JOB.why = "";
        // what that send cost (the PC passes claude -p's total_cost_usd) and how long its prompt was, on /status as
        // job.cost / job.chars, so report-token trims are based on numbers
        const cost = parseFloat(sp.get("cost")); FLAG_JOB.cost = Number.isFinite(cost) && cost >= 0 ? Math.round(cost * 1e4) / 1e4 : null; FLAG_JOB.chars = FLAG_JOB.pchars;
        const ids = sp.has("ids") ? new Set(String(sp.get("ids")).split(",").filter(Boolean).map(Number)) : null;
        for (const f of F.list) if (!f.handed && (!ids || ids.has(+f.id))) f.handed = now;
        if (i && (!ids || sp.get("issue") === "1")) F.issueAt = i.t;
        saveFlags(); pcWrite(); statusSoon();
        return jsonOut({ flags: [], issue: "" });
      }
      // The PC's job (../runner.js takeReports): the prompt itself, with no " or \ in it, because
      // Windows PowerShell mangles those in arguments to programs
      const send = flagDue(open, i);
      if (new URL(req.url).searchParams.get("prompt") === "1") { FLAG_JOB.prompt = Date.now();
        // each picture as an encrypted ntfy link + key (uploaded once per 2 h; a failure is named in the prompt instead)
        // ?only=<id>: one report by its number, sent or not (a task made from it in the dg chat, or a second try)
        const only = new URL(req.url).searchParams.get("only"), list = only ? readFlags().list.filter((f) => String(f.id) === only) : open;
        const withShots = [];
        for (const f of list) withShots.push(f.shots && Object.keys(f.shots).length ? { ...f, links: await shotLinks(f, shotPut) } : f);
        const pk = flagPick(withShots, i && !only ? i.text : ""), before = flagBefore(readFlags().list, pk.ids, CT_FIXED), prompt = (pk.text + (before.length ? "\nReports just before it (it may carry on from one): " + JSON.stringify(before) : "") + (installTiming() ? "\nLast install " + installTiming() : "")).replace(/["\\]/g, "'"); FLAG_JOB.pchars = prompt.length; return jsonOut({ n: pk.ids.length + (i && !only ? 1 : 0), more: list.length - pk.ids.length, issue: !!i, ids: pk.ids.join(","), send, prompt }); }
      return jsonOut({ flags: open, issue: i ? i.text : "", send });
    },
  },
  {
    // "Fixed" note: reports the installed version fixed, told once (whichever device asks first) -> {items: [{ver, what}]}
    method: "post",
    path: "/fixednews",
    async handler() {
      const F = readFlags(), n0 = F.list.length, items = fixedNews(F.list, CT_FIXED);
      F.list = flagPrune(F.list); shotPrune(F.list);
      if (items.length || F.list.length !== n0) saveFlags();
      return jsonOut({ items });
    },
  },
  {
    // Image AI: {q, u: [image addresses]} -> {p: [0..1 or null]} (how well each picture shows the search)
    method: "post",
    path: "/vis",
    async handler(req) {
      const b = await bodyOf(req);
      const q = meanQual(String(b.q || "").slice(0, 200), "images", 1), urls = Array.isArray(b.u) ? b.u.slice(0, 300).map(String) : [];
      const j = await vis("/score", { q, urls, budget: 1.6 }, 2500);
      return jsonOut(j && Array.isArray(j.p) ? { p: j.p, ms: j.ms, d: j.device } : { p: null });
    },
  },
  {
    // One-look health for Claude (one JS call in the browser pane, since each pane action needs the user's approval):
    // {ver, pageMissing, ai, aiMs, flags, timing, issue, up}
    method: "get",
    path: "/status",
    async handler(req) {
      // ?push=1 (the PC job after each run): post now and say how it went; a failure -> the job posts `txt` itself
      const sp = new URL(req.url).searchParams;
      if (sp.get("push") === "1") return jsonOut(await statusPush(true));
      return jsonOut(await statusNow());
    },
  },
  {
    // task 368: the AI box's gate, asked by the page at load next to the engines (server/11-aiw.js aiwGate)
    method: "get",
    path: "/aiwg",
    async handler(req) { return jsonOut(await aiwGate(qOf(new URL(req.url).searchParams))); },
  },
  {
    // What this search needs: {n: {f, n, b, ms, cut}} (null when the AI is off); one batched GPU pass, cached per search
    method: "get",
    path: "/needs",
    async handler(req) {
      const q = qOf(new URL(req.url).searchParams), n = await needsFor(q);
      if (!n) return jsonOut({ n: null });
      if (!SHOW_LEARN()) return jsonOut({ n: { ...n, cut: cutNow() } });
      const ar = layoutArms(n, q); // F6: each rule that would act is on or off for this search by its own A/B record
      learnSearch(q, n, Date.now(), aiAsk, ar).catch(() => {}); // never waited on: the search goes on at once
      return jsonOut({ n: { ...(ar.N === 0 ? n : learnNudge(n)), cut: ar.C === 0 ? null : cutNow() } });
    },
  },
  {
    // A link opened from the results (M5): {q, k: block kind} -> {ok}
    method: "get",
    path: "/seen",
    async handler(req) { const p = new URL(req.url).searchParams; return jsonOut({ ok: SHOW_LEARN() && learnOpen(qOf(p), String(p.get("k") || "")) }); },
  },
  {
    // the AI answer, streamed by long poll (the command bridge can't stream). Body {q, r, n, f?, h?,
    // base?, c?: a facts box's card (its follow-up)} -> {t: the text shown so far, d: 1 when done, x: 1 = no answer (Load again), s: size}; waits up to 8 s for
    // more than n characters
    method: "post",
    path: "/aiw",
    async handler(req) { const b = await bodyOf(req); return jsonOut(await aiwPoll(b)); },
  },
  {
    // the one app's wall (server/11b-wall.js): is it on and proven, and what waits for Alex's yes
    method: "get",
    path: "/wall",
    async handler() { return jsonOut(wallStatus()); },
  },
  {
    // Alex's yes from the page for one waiting request: body {id} -> {ok}
    method: "post",
    path: "/wallok",
    async handler(req) { const b = await bodyOf(req); return jsonOut(wallApprove(b.id)); },
  },
  {
    // the PC job takes the yes's (once: the queue is emptied as it is read) -> {ids}
    method: "get",
    path: "/walltake",
    async handler() { return jsonOut(wallTake()); },
  },
  {
    // the chat app's (Open WebUI on the PC) web search, in SearXNG's JSON shape: ?q= -> {query, results}
    method: "get",
    path: "/owui",
    async handler(req) { return jsonOut(await owuiSearch(new URL(req.url).searchParams.get("q"))); },
  },
  {
    // the chat app's page reader (Open WebUI's "external" web loader): {urls} -> [{page_content, metadata}]
    method: "post",
    path: "/owui-page",
    async handler(req) { let b = {}; try { b = await req.json(); } catch {} return jsonOut(await owuiPages(b && b.urls)); },
  },
  {
    // Search time (self-check): median ms the hook added per search, the reranker's median run, the wait in use
    method: "get",
    path: "/speed",
    async handler() { return jsonOut({ hook: median(SPEED.hook), rank: median(SPEED.rank), gpu: median(SPEED.gpu), queue: median(SPEED.queue), n: SPEED.hook.length, wait: rankWait(SPEED.rank) }); },
  },
  {
    // First-screen cutoff sample from the page: {w: worth of the last result on its first screen} -> {cut: median}
    method: "get",
    path: "/cut",
    async handler(req) { cutAdd(new URL(req.url).searchParams.get("w")); return jsonOut({ cut: cutNow() }); },
  },
  {
    // Answer AI: {q, d: [passages]} -> {s: [0..1 or null]} (how well each passage answers the question)
    method: "post",
    path: "/rank",
    async handler(req) {
      const b = await bodyOf(req);
      const j = await vis("/rank", { q: String(b.q || "").slice(0, 300), docs: Array.isArray(b.d) ? b.d.slice(0, 96).map(String) : [] }, 3000);
      return jsonOut(j && Array.isArray(j.s) ? { s: j.s } : { s: null });
    },
  },
  {
    // Image AI: {u: opened image, us: others} -> {sim: [-1..1 or null]} (how alike they look)
    method: "post",
    path: "/near",
    async handler(req) {
      const b = await bodyOf(req);
      const j = await vis("/near", { url: String(b.u || ""), urls: Array.isArray(b.us) ? b.us.slice(0, 300).map(String) : [], budget: 1 }, 1800);
      return jsonOut(j && Array.isArray(j.sim) ? { sim: j.sim } : { sim: null });
    },
  },
  {
    // Task 373: the pill you type in. Body {q: the search, t: what was typed, p: [[pill text, its search], ...]} ->
    // {k: "p", i} (that pill) | {k: "q", q} (the search meant) | {k: "add"} (the model busy or slow: add the words), ms
    method: "post",
    path: "/pick",
    async handler(req) {
      const b = await bodyOf(req);
      const q = String(b.q || "").trim().slice(0, 200), t = String(b.t || "").trim().slice(0, 200);
      const p = (Array.isArray(b.p) ? b.p : []).slice(0, 16).filter((x) => Array.isArray(x)).map((x) => [String(x[0] || "").slice(0, 100), String(x[1] || "").slice(0, 200)]);
      if (!q || !t) return jsonOut({ k: "add", ms: 0 });
      return jsonOut(await pickAsk(q, t, p));
    },
  },
  {
    method: "get",
    path: "/fix",
    async handler(req) {
      const u = new URL(req.url);
      const q = qOf(u.searchParams);
      if (u.searchParams.get("keep")) { keep(q); keepOnce(q); _fix.clear(); _fixRun.clear(); }
      if (u.searchParams.get("acc")) { accept(u.searchParams.get("acc").slice(0, 200), q); _fix.clear(); _fixRun.clear(); }
      const { fix, words, dym, via } = await check(q);
      // no related searches row, no suggestions fetch of its own: the pills' next searches (task 370) are the list check() fetched
      return jsonOut({ fix, words, dym, via, nx: await nextOf(fix || q).catch(() => []) });
    },
  },
  {
    method: "get",
    path: "/qs",
    async handler(req) {
      const j = await qsFor(qOf(new URL(req.url).searchParams)); // the run the search's results carry too
      return new Response(JSON.stringify(j), { headers: { "Content-Type": "application/json", "Cache-Control": j.q.length ? "private, max-age=3600" : "no-store" } });
    },
  },
  {
    // Another plugin's request the iPhone couldn't send (AI Summary...): made here inside degoog, answer sent back whole
    method: "post",
    path: "/relay",
    async handler(req) {
      let j = {};
      try { j = await req.json(); } catch {}
      const path = String(j.path || "");
      if (!relayPathOk(path)) return new Response("bad path", { status: 400 });
      const post = j.method === "POST";
      try {
        const r = await fetch(selfUrl(path), { method: post ? "POST" : "GET", headers: j.type ? { "Content-Type": String(j.type) } : {}, body: post ? String(j.body ?? "") : undefined, signal: AbortSignal.timeout(90000) });
        return jsonOut({ status: r.status, type: r.headers.get("content-type") || "", text: await r.text() });
      } catch (e) {
        return new Response(JSON.stringify({ status: 502, type: "text/plain", text: String(e) }), { headers: { "Content-Type": "application/json" } });
      }
    },
  },
  {
    // one request at page start (the early script, inline.js) instead of eight: degoog's own start-up asks
    // (engines, tabs, tab order, languages, theme, search-bar actions, streaming, commands), read here inside degoog.
    // Each answer is used once; a missing one is asked the usual way.
    method: "get",
    path: "/boot",
    async handler() {
      const d = {};
      await Promise.all(BOOT_PATHS.map(async (p) => { try { const r = await fetch(selfUrl(p), { signal: AbortSignal.timeout(3000) }); if (r.ok) d[p] = await r.json(); } catch {} }));
      return jsonOut({ d });
    },
  },
  {
    // Your site choices (Prefer / Lower / Hide), read from degoog's own block and score lists: domains only. The
    // page keeps a copy, so the next page knows before paint which sites skip the 2-per-site limit. Read-only:
    // changes go through degoog's Settings routes with your Settings sign-in, never through here.
    method: "get",
    path: "/sites",
    handler: () => {
      let block = "", score = "";
      const data = process.env.DEGOOG_DATA_DIR || `${process.cwd()}/data`;
      try {
        const j = JSON.parse(fs.readFileSync(process.env.DEGOOG_SEARCH_LISTS_FILE || `${data}/search/search-lists.json`, "utf8"));
        block = typeof j.domainBlockList === "string" ? j.domainBlockList : ""; score = typeof j.domainScoreList === "string" ? j.domainScoreList : "";
      } catch {
        try { const s = JSON.parse(fs.readFileSync(`${data}/server-settings.json`, "utf8")).settings || {}; block = String(s.domainBlockList || ""); score = String(s.domainScoreList || ""); } catch {}
      }
      const sites = sitesFromLists(block, score);
      mirrorTo(sites);
      return jsonOut({ sites, auto: autoList().filter((d) => sites[d] === "lower"), seo: SEO_ON, ai: aiWith(aiStatus()), flags: flagCount(), flagDue: flagDue(flagOpen(), flagIssue()), fx: fxPage(), fold: foldLine(), weak: weakLine() });
    },
  },
  {
    // Self-check only: why the last lookup of each kind came back empty (feature reasons, never search words)
    method: "get",
    path: "/why",
    handler: () => jsonOut({ why: WHY }),
  },
  {
    method: "get",
    path: "/wd",
    async handler(req) {
      const u = new URL(req.url).searchParams;
      const d = await wdFor(u.get("f") || "", u.get("s") || "", u.get("s2") || "");
      return jsonOut({ d });
    },
  },
  {
    method: "get",
    path: "/product",
    // Product panel (M6): ?q=search&u=top result addresses (| separated, at most 6) -> {v: merged product or null}
    async handler(req) {
      const sp = new URL(req.url).searchParams, q = qOf(sp);
      const us = (sp.get("u") || "").split("|").map((x) => x.trim()).filter((x) => /^https?:\/\//.test(x)).slice(0, 6);
      // + src: the glance card for a repo/package/paper among the top results (srcFor), which takes the card's place
      if (!q || !us.length) return jsonOut({ v: null, src: null });
      // the results hook's run for this search when there is one (prodBundle), so the card is the same either way
      return jsonOut(cxSend(await prodBundle(q, async () => {
        const [v, src] = await Promise.all([productFor(q, us), srcFor(us).catch(() => null)]);
        return { v, src, ld: ldFor(q) }; // + a top page's JSON-LD kind card (recipe, film, book, app, shop)
      })));
    },
  },
  {
    method: "get",
    path: "/qv",
    async handler(req) {
      const u = (new URL(req.url).searchParams.get("u") || "").slice(0, 2000);
      return jsonOut({ v: u ? await qvFor(u) : null });
    },
  },
  {
    method: "post",
    path: "/qvs",
    async handler(req) {
      let u = [];
      try { const j = await req.json(); if (Array.isArray(j.u)) u = j.u.filter((x) => typeof x === "string" && x.length < 2000); } catch {}
      return jsonOut({ s: await starsFor(u) });
    },
  },
  {
    method: "get",
    path: "/arch",
    async handler(req) {
      const p = new URL(req.url).searchParams;
      return jsonOut({ a: await archFind((p.get("u") || "").slice(0, 2000), p.get("pw") === "1") });
    },
  },
  {
    // task 69 slice 10 (i): the scores of this search's own rank run, for a first load that missed rankWait (page/02 relLate)
    method: "get",
    path: "/rel",
    async handler(req) {
      const g = await relBundle(qOf(new URL(req.url).searchParams));
      return jsonOut({ r: g ? g.u.map((u, i) => [u, g.rel[i]]).filter((x) => typeof x[1] === "number") : null });
    },
  },
  {
    // task 69 slice 9: a search's video channels the results didn't carry, waited for (server/11 chFor, page/03 vidLate)
    method: "get",
    path: "/ch",
    async handler(req) {
      return jsonOut({ ch: await chFor((new URL(req.url).searchParams.get("ids") || "").split(",").slice(0, 60)) });
    },
  },
  {
    // forum rows' reply counts, asked by the page after the rows are drawn (server/23-cc ccFor, page/02 ccPass)
    method: "get",
    path: "/cc",
    async handler(req) {
      const sp = new URL(req.url).searchParams, sp2 = (k) => (sp.get(k) || "").split(" ").filter((x) => /^https?:\/\//.test(x)).slice(0, 40);
      return jsonOut({ c: await ccFor(sp2("u"), sp2("h")) });
    },
  },
  {
    method: "get",
    path: "/kp",
    async handler(req) {
      const sp = new URL(req.url).searchParams, q = qOf(sp), id = sp.get("id") || "";
      return jsonOut({ kp: cxSend(id ? await kpById(id) : await kpBundle(q, () => kpFor(q))) });
    },
  },
  {
    // M2b: this tab's earlier searches (newest first, sent by the page, kept nowhere) pick the search's meaning
    method: "get",
    path: "/ctx",
    async handler(req) {
      const sp = new URL(req.url).searchParams, q = qOf(sp);
      let p = []; try { p = JSON.parse(sp.get("p") || "[]"); } catch {}
      p = Array.isArray(p) ? p.map((x) => String(x || "").slice(0, 200)).filter(Boolean).slice(0, 16) : [];
      const kp = q && p.length ? await kpFor(q) : null;
      return jsonOut({ pick: kp && kp.alts ? await ctxFor(q, p, kp.alts.slice(0, 64 - 1 - p.length)) : "" });
    },
  },
  {
    method: "get",
    path: "/sports",
    async handler(req) {
      const q = qOf(new URL(req.url).searchParams);
      return jsonOut(cxSend({ g: await sportsFor(q) }));
    },
  },
  {
    // Round 5 weather card: the place words only; resolved and forecast on this server (server/05-wx)
    method: "get",
    path: "/wx",
    async handler(req) {
      const p = (new URL(req.url).searchParams.get("p") || "").slice(0, 80);
      return jsonOut(cxSend({ w: await wxFor(p) }));
    },
  },
  {
    // Food calories and nutrients: the food words only (one or two foods); USDA FoodData Central (server/05-food)
    method: "get",
    path: "/food",
    async handler(req) {
      const p = new URL(req.url).searchParams, fq = foodQuery(p.get("q") || "");
      if (!fq) return jsonOut(cxSend({ f: null }));
      const f = await Promise.all(fq.foods.map((w) => foodFor(w, fq.one && fq.foods.length === 1)));
      return jsonOut(cxSend({ f: f.every((x) => x && !x.nf) ? f : null }));
    },
  },
  {
    // More date answers: the search's sun / moon / eclipse / holiday / on-this-day words, the browser's day and
    // time zone (its city is the place of a sun search that names none); looked up at the named source (server/05-cal)
    method: "get",
    path: "/cal",
    async handler(req) {
      const p = new URL(req.url).searchParams, cq = calQuery(p.get("q") || "");
      return jsonOut(cxSend({ c: cq ? await calFor(cq, { day: p.get("d") || "", tz: (p.get("tz") || "").slice(0, 60) }) : null }));
    },
  },
  {
    // Physical constants: the search's words only; the value is NIST's CODATA listing's (server/05-cst)
    method: "get",
    path: "/cst",
    async handler(req) {
      const cq = cstQuery(new URL(req.url).searchParams.get("q") || "");
      return jsonOut(cxSend({ c: cq ? await cstFor(cq) : null }));
    },
  },
  {
    // Round 5 dictionary card: the word only (a search that asks about it); Wiktionary, cached forever (server/05-dict)
    method: "get",
    path: "/dict",
    async handler(req) {
      const w = (new URL(req.url).searchParams.get("w") || "").slice(0, 60);
      return jsonOut(cxSend({ d: await dictFor(w) }));
    },
  },
  {
    // its pronunciation, on a tap only: fetched here, sent as base64 (the page plays it from a blob)
    method: "get",
    path: "/dicta",
    async handler(req) {
      const f = (new URL(req.url).searchParams.get("f") || "").slice(0, 200);
      return jsonOut({ a: await dictAudio(f) });
    },
  },
  {
    // The currency card's chart: one pair and range out of the ECB history kept here (no search words)
    method: "get",
    path: "/fxh",
    async handler(req) {
      const u = new URL(req.url).searchParams;
      let t;
      await Promise.race([fxHist(), new Promise((ok) => { t = setTimeout(ok, 8000); })]);
      clearTimeout(t);
      const pts = fxSeries((u.get("f") || "").toUpperCase(), (u.get("t") || "").toUpperCase(), u.get("r") || "30d");
      return jsonOut({ pts });
    },
  },
  {
    // Round 5 stock card: the name/ticker words + a range chip; resolved here, only the symbol goes to Yahoo
    method: "get",
    path: "/stk",
    async handler(req) {
      const u = new URL(req.url).searchParams, r = u.get("r") || "1d";
      return jsonOut(cxSend({ s: await stkFor((u.get("p") || "").slice(0, 60), r) }));
    },
  },
  {
    method: "get",
    path: "/cmu",
    async handler(req) {
      const id = (new URL(req.url).searchParams.get("id") || "").replace(/^(\d{2})(\d{3})$/, "$1-$2");
      return jsonOut({ c: await cmuFor(id) });
    },
  },
  {
    method: "get",
    path: "/eol",
    async handler(req) {
      const p = (new URL(req.url).searchParams.get("p") || "").toLowerCase();
      const cycles = await eolFor(p);
      return jsonOut({ cycles });
    },
  },
  {
    // AI-image sites for the Images tab: the whole list only when the page's copy (v) is out of date
    method: "get",
    path: "/aiimg",
    handler(req) {
      const a = readAi(), v = new URL(req.url).searchParams.get("v") || "";
      const body = !a.list.length ? { v: "" } : v === a.v ? { v } : { v: a.v, list: a.list };
      return jsonOut(body);
    },
  },
  {
    // Anti-SEO signs from one search (see seoReport); answers at once, the counting happens after
    method: "post",
    path: "/seo",
    async handler(req) {
      let t = "";
      try { t = await req.text(); } catch {}
      if (t.length < 20000) seoReport(t);
      return new Response(null, { status: 204 });
    },
  },
  {
    // M5: Settings > Browser history links here: import a history file, delete everything Personalized results kept
    method: "get",
    path: "/history",
    handler: () => new Response(histPage(), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }),
  },
  {
    // Settings > Result types links here (server/22-demo.js)
    method: "get",
    path: "/gallery",
    handler: () => new Response(galleryPage(), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }),
  },
  {
    method: "get",
    path: "/history.json",
    handler: () => jsonOut({ on: PERSONAL, searches: persCount().s, imported: PERSONAL ? histCount() : 0 }),
  },
  {
    method: "post",
    path: "/import",
    // X-CT required: a custom header needs a CORS preflight, so another website can't post here from your browser
    async handler(req) { if (!req.headers.get("X-CT")) return jsonOut({ ok: false }); let b = null; try { b = new Uint8Array(await req.arrayBuffer()); } catch {} return jsonOut(b && b.length ? await histImport(b) : { ok: false, why: "format" }); },
  },
  {
    method: "post",
    path: "/delete",
    async handler(req) { if (!req.headers.get("X-CT")) return jsonOut({ ok: false }); await persDrop(); return jsonOut({ ok: true }); },
  },
  {
    // M4: a page you kept twice for these words, for the search box's suggestions while you type them (on only)
    method: "get",
    path: "/refind",
    handler: (req) => jsonOut(persRefind(qOf(new URL(req.url).searchParams))),
  },
  {
    // Personalized results (M1): a result opened / back on the results, from the page; kept only when it's on
    method: "post",
    path: "/rec",
    async handler(req) { let t = ""; try { t = await req.text(); } catch {} return jsonOut({ ok: t.length < 4000 && recEvent(t) }); },
  },
  {
    method: "get",
    path: "/prefs",
    handler: () => jsonOut(SHOW),
  },
  {
    // one search's timings as the page saw them (page/04 spdMark), numbers only, never the search
    method: "post",
    path: "/spd",
    async handler(req) { const b = await bodyOf(req); return jsonOut({ ok: spdPage(b) }); },
  },
  {
    // where the intent's best result landed on the page: ?q, body {s: [[address...] per result/box]}
    method: "post",
    path: "/rkp",
    async handler(req) { const b = await bodyOf(req); const q = qOf(new URL(req.url).searchParams); return jsonOut({ ok: !!q && rkPage(q, b && b.s, b && b.h) }); },
  },
  {
    // Page-load timings from the page (milliseconds only), last 60 kept in perf.json for the installer's self-check
    method: "post",
    path: "/perf",
    async handler(req) {
      try {
        const j = await req.json();
        const num = (o) => (o && typeof o === "object" ? Object.fromEntries(Object.entries(o).filter(([k, v]) => /^[a-z]{2,10}$/.test(k) && (typeof v === "number" || typeof v === "boolean" || (k === "type" && typeof v === "string" && v.length < 20)))) : null);
        const e = { t: Date.now(), dev: j.dev === "phone" ? "phone" : "pc", nav: num(j.nav), search: num(j.search) };
        let list = [];
        try { list = JSON.parse(fs.readFileSync(`${DIR}/perf.json`, "utf8")); } catch {}
        list = (Array.isArray(list) ? list : []).concat([e]).slice(-60);
        fs.writeFileSync(`${DIR}/perf.json`, JSON.stringify(list));
      } catch {}
      return new Response(null, { status: 204 });
    },
  },
  {
    method: "post",
    path: "/learn",
    async handler(req) {
      try {
        const j = await req.json();
        if (Array.isArray(j.t)) learn(j.t.filter((x) => typeof x === "string").map((x) => x.slice(0, 300)));
      } catch {}
      return new Response(null, { status: 204 });
    },
  },
  {
    // A YouTube video's own still (every video has hqdefault), signed for degoog's image proxy; the page asks only
    // for video cards whose result came without a working picture. Only an 11-character video id is accepted.
    method: "get",
    path: "/yt",
    handler(req) {
      const id = new URL(req.url).searchParams.get("id") || "";
      if (!/^[\w-]{11}$/.test(id)) return new Response("bad id", { status: 400 });
      if (!_sign) return new Response("not ready", { status: 503 });
      return new Response(null, { status: 302, headers: { Location: _sign(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`), "Cache-Control": "public, max-age=86400" } });
    },
  },
  {
    method: "get",
    path: "/hd",
    handler(req) {
      const src = new URL(req.url).searchParams.get("src") || "";
      let inner = src;
      let sig = "";
      if (src.includes("/api/proxy/image")) {
        const p = new URLSearchParams(src.split("?")[1] || "");
        inner = p.get("url") || "";
        sig = p.get("sig") || "";
      }
      if (!_sign) return new Response("not ready: restart degoog after enabling the plugin", { status: 503 });
      // Brave thumbnails can point anywhere, so only follow ones degoog itself signed for a real result
      if (/^https?:\/\/imgs\.search\.brave\.com\//i.test(inner)) {
        const want = new URLSearchParams((_sign(inner).split("?")[1]) || "").get("sig");
        if (!sig || sig !== want) return new Response("unsigned", { status: 403 });
      }
      const w = Math.min(1280, Math.max(160, parseInt(new URL(req.url).searchParams.get("w") || "1280", 10) || 1280));
      const better = upgrade(inner, w); // only as big as the picture is shown, so phones get small files
      if (!better) return new Response("no upgrade", { status: 404 });
      return new Response(null, { status: 302, headers: { Location: _sign(better), "Cache-Control": "public, max-age=86400" } });
    },
  },
];

export default {
  isClientExposed: false,
  name: "Clean Titles & HD Thumbnails",
  description: (PAGE_MISSING ? "Run the installer again: a degoog update removed this plugin's page part, so it is off on the results page until then. " : "") + "Google-style result titles, and sharper news and video thumbnails.",
  trigger: "cleantitles",
  aliases: ["ct"],
  settingsSchema: [
    { key: "showSitelinks", label: "Sitelinks", type: "toggle", default: true, description: "The top result's other pages as links under it." },
    { key: "showDiscussions", label: "Discussions and forums", type: "toggle", default: true, description: "Reddit, Stack Overflow and forum threads from your results in one box." },
    { key: "showVideos", label: "Videos", type: "toggle", default: true, description: "Video results as a row of cards." },
    { key: "showTopStories", label: "Top stories", type: "toggle", default: true, description: "Fresh news cards when your results look like news (one extra News search)." },
    { key: "showAnswers", label: "Instant answers", type: "toggle", default: true, description: "One answer above the results: sums, conversions, currency, tracking numbers, versions, facts, CMU courses, scores." },
    { key: "showKnowledge", label: "Knowledge panel", type: "toggle", default: true, description: "About a person, place or thing, when your results include its encyclopedia article (replaces degoog's Wikipedia card)." },
    { key: "showMeanings", label: "Other meanings", type: "toggle", default: true, description: "A line offering a word's other meanings when all your results are about one of them." },
    { key: "showImagesRow", label: "Images row", type: "toggle", default: true, description: "A row of pictures for searches that clearly want them (one extra Images search, usually from degoog's cache)." },
    { key: "plainLists", label: "Plain lists for type and site searches", type: "toggle", default: true, description: "Searches naming a type (pdf, reddit, recipe…) or a site get a plain list, official docs first for programming." },
    { key: "showPaywall", label: "Paywall tag", type: "toggle", default: true, description: "The word \"Paywall\" on results from subscription sites." },
    { key: "showQuickView", label: "Quick view", type: "toggle", default: true, description: "In each result's menu: the page's recipe, steps, facts or first paragraphs, read by your server when you tap." },
    { key: "showStars", label: "Ratings on recipe and review results", type: "toggle", default: true, description: "Rating and time on the first results' source line (your server reads those pages after the results are drawn)." },
    { key: "showArchive", label: "Archived copy", type: "toggle", default: true, description: "In each result's menu: open a saved copy (archive.today, Wayback Machine, Ghostarchive), looked up when you tap." },
    { key: "sites", label: "Sites", type: "list", addLabel: "Add a site", description: "Hide: never shown. Same list as Show / Hide in each result's menu, kept in degoog's own block list. Results come in Google's order (task 88): sites you once set to Prefer or Lower stay saved in degoog's score list but no longer move anything.", itemSchema: [{ key: "site", label: "Site", type: "text", placeholder: "example.com" }, { key: "choice", label: "Choice", type: "select", options: ["hide", "normal"], optionLabels: ["Hide", "Show"], default: "hide" }] },
    { key: "autoLower", label: "Lower SEO junk automatically", type: "toggle", default: true, description: "Results that are copies of another result, or stale \"best 20XX\" lists move down, and so do sites on public anti-SEO lists. With Personalized results on, a site that shows these signs on most of its recent appearances is lowered on every search, and goes back by itself when it stops. Never hidden; Hide in a result's menu always wins." },
    { key: "aiBase", label: "AI base URL", type: "text", default: "http://host.docker.internal:11435/v1", description: "Any OpenAI-compatible server (Ollama: its address plus /v1). Used for the snippet's ✦ AI and answers when the ct-vision model is not enough." },
    { key: "aiModel", label: "AI model", type: "text", default: "qwen3:8b", description: "Model name on that server. Thinking is always off here." },
    { key: "aiKey", label: "AI key", type: "password", secret: true, default: "", description: "Only if the server wants one; empty for Ollama." },
    { key: "aiTimeout", label: "AI timeout (seconds)", type: "text", default: "60", description: "How long to wait for that model before giving up." },
    { key: "gallery", label: "Result types", type: "info", description: "[See every kind of result with sample results, in a page and alone](/api/plugin/clean-titles/gallery)" },
    { key: "personal", label: "Personalized results", type: "toggle", default: false, description: "Off: nothing about your searches is kept after you close the tab, and every feature works from the page in front of you. On: this server (and only this server) keeps your searches and the results you open, so the typo fixer learns names you use, the layout learns which boxes solve your searches, and SEO junk sites are lowered for good. Turning it off deletes all of it." },
    { key: "personalHistory", label: "Browser history", type: "info", visibleWhen: { key: "personal", equals: "true" }, description: "[Import browser history, or delete everything kept](/api/plugin/clean-titles/history)" },
  ],
  configure(s) {
    sitesFromSettings(s ? s.sites : undefined);
    aiClSet(s);
    SEO_ON = !(s && (s.autoLower === false || s.autoLower === "false"));
    const off = (k) => !!s && (s[k] === false || s[k] === "false");
    // Personalized results (M1): one switch for everything that keeps data from your searches, default off
    const on = !!s && (s.personal === true || s.personal === "true");
    SHOW = { sl: !off("showSitelinks"), forum: !off("showDiscussions"), video: !off("showVideos"), news: !off("showTopStories"), ans: !off("showAnswers"), kp: !off("showKnowledge"), img: !off("showImagesRow"), qv: !off("showQuickView"), arch: !off("showArchive"), mean: !off("showMeanings"), stars: !off("showStars"), plain: !off("plainLists"), pw: !off("showPaywall"), pers: on };
    // Off deletes what it fed (also once after the upgrade: the old switches' data and the auto-Lowered sites);
    // a moment later, so degoog has finished loading the plugin
    if (process.env.CT_NO_TIMERS) persSet(on).catch(() => {});
    else { PERSONAL = on; const t = setTimeout(() => persSet(on).catch(() => {}), 2000); if (t.unref) t.unref(); }
    if (on === LEARN) return;
    LEARN = on;
    if (on) { if (loaded) readLearned(); } else { dirty = false; learned = EMPTY(); }
    _fix.clear();
  },

  init(ctx) {
    // degoog keeps a command's settings under "<folder>-command"
    if (ctx && ctx.id) SID = /-command$/i.test(ctx.id) ? String(ctx.id).toLowerCase() : `${String(ctx.id).toLowerCase()}-command`;
    if (ctx && ctx.dir) DIR = ctx.dir;
    if (ctx && typeof ctx.signProxyUrl === "function") _sign = ctx.signProxyUrl;
    if (ctx && typeof ctx.fetch === "function") _fetch = ctx.fetch;
    try { if (!process.env.CT_NO_TIMERS) { const m = setTimeout(() => mtHook(), 1500); if (m.unref) m.unref(); } } catch {}
    try { if (!process.env.CT_NO_TIMERS) { const g = setTimeout(() => egRun().catch(() => {}), 60000); if (g.unref) g.unref(); } } catch {} // once, after degoog has loaded its engines
    ntfyLoad();
    try { ctrLoad(); } catch {} // blocked-site and ranking counts survive restarts (server/16-probe.js)
    if (!process.env.CT_NO_TIMERS) { aiSchedule(); fxSchedule(); trendSchedule(); evalSchedule(); seoListSchedule(); const t = setTimeout(() => ensureData(), 90000); if (t.unref) t.unref();
      // First search after a restart: read the typo fixer's word lists now (off the request path) instead of on it
      const p = setTimeout(() => { try { load(); } catch {} }, 500); if (p.unref) p.unref();
      // count the kept Images thumbnails now, off the request path and without blocking (server/17)
      const th = setTimeout(() => { thIndexLoad().catch(() => {}); }, 3000); if (th.unref) th.unref();
      // pc.json at start, so reports waiting from before a restart are sent
      const w = setTimeout(() => { try { pcListen(); pcWrite(); } catch {} }, 1000); if (w.unref) w.unref(); }
  },

  // Bridge: the page reaches the routes above through degoog's command address (/api/command),
  // because iPhone content blockers reject /api/plugin/ addresses. "!cleantitles bridge <route> <query string>"
  async execute(args) {
    const m = /^bridge\s+(\w+)\s*([\s\S]*)$/.exec(String(args || ""));
    if (m && m[1] !== "flags" && m[1] !== "status") try { searchSeen(); } catch {} // a page in use (the PC job's own flags call isn't)
    if (!m) return { title: "Clean Titles & HD Thumbnails", html: INFO_HTML };
    const r = routes.find((x) => x.path === "/" + m[1]);
    if (!r) return { title: "", html: "" };
    const params = new URLSearchParams(m[2].trim());
    const body = params.get("__body");
    params.delete("__body");
    const req = new Request(`http://local/${m[1]}?${params}`, body != null ? { method: "POST", headers: { "Content-Type": "application/json" }, body } : {});
    let out = "";
    try {
      const res = await r.handler(req);
      out = res.status >= 300 && res.status < 400 ? JSON.stringify({ to: res.headers.get("Location") || "" })
        : res.ok && res.status !== 204 ? await res.text() : JSON.stringify({ status: res.status });
    } catch { out = JSON.stringify({ status: 500 }); }
    return { title: "", html: out.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") };
  },
};
