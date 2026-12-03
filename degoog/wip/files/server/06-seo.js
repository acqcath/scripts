// ----- server/06-seo.js: anti-SEO auto-Lower -----
// ===== Anti-SEO auto-Lower =====
// Each search's first page sends its signs (core seoSigns: copies, SEO-bait wording, stale "best 20XX" lists, AI
// tells, essay-writing services). Per site: searches it was in, and how many of those showed a sign. A site with
// sign rate above one half with 95% posterior probability (core seoVerdict, copied in by build.py) is set to Lower in degoog's score list, marked auto. Only Lower, ever.
// A site you've set yourself is never counted, and changing an auto one yourself stops auto for it for good.
// Kept in sites-auto.json here: site names and two counts, nothing about the searches.
// M1 (user 2026-12-03): counting across searches is kept only with Personalized results on (Settings). Off, the page
// judges each result from its own page alone and lowers it within that page (page/02 listPass); nothing is kept.
let SEO_ON = true;
const autoFile = () => `${DIR}/sites-auto.json`;
let AUTO = null;
const readAuto = () => { if (AUTO) return AUTO; try { const j = JSON.parse(fs.readFileSync(autoFile(), "utf8")); AUTO = j && typeof j === "object" && !Array.isArray(j) ? j : {}; } catch { AUTO = {}; } return AUTO; };
const autoList = () => Object.keys(readAuto()).filter((d) => AUTO[d].auto && !AUTO[d].off).sort();
let _seoHour = 0, _seoCount = 0;
export const seoReport = (raw) => queueSites(async () => {
  if (!SEO_ON || !PERSONAL) return;
  // At most 300 reports an hour (the bridge needs no sign-in)
  const hr = Math.floor(Date.now() / 3600000);
  if (hr !== _seoHour) { _seoHour = hr; _seoCount = 0; }
  if (++_seoCount > 300) return;
  let j = {};
  try { j = JSON.parse(raw); } catch { return; }
  const seen = (Array.isArray(j.seen) ? j.seen : []).map((d) => String(d).toLowerCase()).filter((d) => plainHost(d) && d.length < 100).slice(0, 60);
  const hit = j.hit && typeof j.hit === "object" ? j.hit : {};
  const dg = await degoog();
  let lists = null;
  try { lists = dg ? await dg.readDomainLists() : null; } catch {}
  const mine = lists ? sitesFromLists(lists.domainBlockList, lists.domainScoreList) : {};
  const A = readAuto(), lower = [];
  let gave = false;
  // v156: counts kept before then included the cut "AI wording" sign: start every site's count over once, and give
  // back sites it lowered (they re-earn Lower from the signs left). Sites you set or switched off are untouched.
  if (A._v !== 2 && lists) {
    const back = Object.keys(A).filter((d) => A[d] && A[d].auto && !A[d].off && mine[d] === "lower");
    for (const d of Object.keys(A)) if (A[d] && typeof A[d] === "object" && !A[d].off) A[d] = { seen: 0, hits: 0 };
    if (back.length && dg) { const nx = applySites(lists.domainBlockList, lists.domainScoreList, Object.fromEntries(back.map((d) => [d, "normal"]))); await dg.writeDomainList("domainScoreList", nx.score); lists.domainScoreList = nx.score; for (const d of back) delete mine[d]; gave = true; }
    A._v = 2;
  }
  for (const d of new Set(seen)) {
    const t = (A[d] ||= { seen: 0, hits: 0 });
    if (t.off) continue;
    if (t.auto) { if (lists && mine[d] !== "lower") t.off = true; continue; } // you changed it: auto stops
    if (mine[d]) continue; // your own choice: not counted
    t.seen++;
    if (Array.isArray(hit[d]) && hit[d].length) t.hits++;
    if (seoVerdict(t)) lower.push(d);
  }
  if (lower.length && dg && lists) {
    const delta = Object.fromEntries(lower.map((d) => [d, "lower"]));
    const next = applySites(lists.domainBlockList, lists.domainScoreList, delta);
    await dg.writeDomainList("domainScoreList", next.score);
    for (const d of lower) A[d].auto = true;
  }
  // Sites seen once and clean are dropped after 5,000 entries, so the file stays small
  const keys = Object.keys(A);
  if (keys.length > 5000) for (const d of keys) if (!A[d].auto && !A[d].off && A[d].hits === 0 && A[d].seen <= 1) delete A[d];
  fs.writeFileSync(autoFile(), JSON.stringify(A));
  if ((lower.length || gave) && dg) { const now = await dg.readDomainLists(); await showSites(dg, sitesFromLists(now.domainBlockList, now.domainScoreList)); }
});
// Personalized results turned off (or never on, after the v157 upgrade): sites this lowered go back to Normal
// (your own choices stay), and the counts are deleted
export const seoGiveBack = () => queueSites(async () => {
  const A = readAuto(), back = Object.keys(A).filter((d) => A[d] && A[d].auto && !A[d].off);
  if (back.length) {
    const dg = await degoog();
    let lists = null;
    try { lists = dg ? await dg.readDomainLists() : null; } catch {}
    if (lists) {
      const mine = sitesFromLists(lists.domainBlockList, lists.domainScoreList), give = back.filter((d) => mine[d] === "lower");
      if (give.length) {
        const nx = applySites(lists.domainBlockList, lists.domainScoreList, Object.fromEntries(give.map((d) => [d, "normal"])));
        await dg.writeDomainList("domainScoreList", nx.score);
        const now = await dg.readDomainLists(); await showSites(dg, sitesFromLists(now.domainBlockList, now.domainScoreList));
      }
    } else return; // degoog's lists not reachable yet: keep the file, so the sites are given back next time
  }
  AUTO = {};
  try { fs.rmSync(autoFile(), { force: true }); } catch {}
});
