// ----- server/10-pers.js: personalized order (M3 of degoog/wip/PERSONAL.md): scorer, shadow replay, gate -----

// ===== Personalized order (M3): estimated chance you keep each result, learned from your own recorded searches =====
// Personalized results on only. Nothing here changes what you see yet (M4 turns it on, behind interleaving): it scores
// in the shadow and replays your own history to decide whether it would have helped.
// Every number comes from your data, none is fixed:
// - position baseline: how often you keep the result at each place on searches nobody reordered, made non-increasing
//   (pool-adjacent-violators), so with no other evidence Google's order stays exactly as it is;
// - lift over that baseline, shrunk level by level (empirical Bayes, Gamma-Poisson): this page in this topic
//   (re-finding) -> this site in this topic -> this site overall -> 1. Each level's prior strength is estimated from
//   how much its groups really differ (method of moments); no spread = no movement;
// - topic = meaning, no clusters: each past search weighted by a Gaussian kernel of its embedding distance to the
//   current search (and to this sitting's searches, weighted by their own closeness); the kernel width is the median
//   distance from your searches to their nearest neighbour;
// - kept = you didn't come back to open another result of that search or search the same meaning again; when a
//   2-component fit of your own times away is preferred by BIC, a long stay counts as kept and a short one as not;
// - a sitting ends at a gap read the same way from your own gaps between searches (no clear split: each search
//   stands alone); the same search repeated within a sitting counts once.
// Never: adds or removes results, moves across Google-lead tiers (pictures, Prefer, Normal, Lower stay in their tier),
// boosts Wikipedia, learns from a reordered impression.
// Proof (Dou, Song, Wen, WWW 2007 log replay): every finished search with a kept result is re-ranked using only the
// history before it; win = the kept result ranks higher than in Google's order, loss = lower. On when the share of wins
// is above one half with 95% posterior probability (the same rule anti-SEO uses). Status: counts only.

const PERS_GATE = () => `${persDir()}/gate.json`;
// A Prefer/Lower site rule or a picture puts a result in its own tier (googleLead): the logged order keeps it
export const persTier = (r) => (r && r.visual ? -1 : 1); // task 88: site rules no longer make tiers, pictures still do
const persHost = (u) => { try { return new URL(u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };
const WIKI = /(^|\.)wikipedia\.org$/;

// Two-component Gaussian mixture on xs (EM), kept only when BIC prefers it to one. -> {cut} the point between the two
// means where both are equally likely, or null.
export const mix2 = (xs) => {
  const n = xs.length;
  if (n < 6) return null;
  const s = [...xs].sort((a, b) => a - b), mean = s.reduce((a, b) => a + b, 0) / n;
  const v1 = s.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
  if (!(v1 > 0)) return null;
  const pdf = (x, m, v) => Math.exp(-((x - m) ** 2) / (2 * v)) / Math.sqrt(2 * Math.PI * v);
  const ll1 = s.reduce((a, x) => a + Math.log(pdf(x, mean, v1) || 1e-300), 0);
  let w = 0.5, m1 = s[Math.floor(n / 4)], m2 = s[Math.floor((3 * n) / 4)], va = v1, vb = v1, ll2 = -Infinity;
  if (m1 === m2) return null;
  const floor = v1 * 1e-6;
  for (let it = 0; it < 200; it++) {
    let sw = 0, sa = 0, sb = 0, qa = 0, qb = 0, ll = 0;
    const g = s.map((x) => { const a = w * pdf(x, m1, va), b = (1 - w) * pdf(x, m2, vb), t = a + b || 1e-300; ll += Math.log(t); return a / t; });
    for (let i = 0; i < n; i++) { sw += g[i]; sa += g[i] * s[i]; sb += (1 - g[i]) * s[i]; }
    if (sw < 1e-9 || n - sw < 1e-9) return null;
    m1 = sa / sw; m2 = sb / (n - sw);
    for (let i = 0; i < n; i++) { qa += g[i] * (s[i] - m1) ** 2; qb += (1 - g[i]) * (s[i] - m2) ** 2; }
    va = Math.max(qa / sw, floor); vb = Math.max(qb / (n - sw), floor); w = sw / n;
    if (Math.abs(ll - ll2) < 1e-9 * Math.abs(ll)) { ll2 = ll; break; }
    ll2 = ll;
  }
  if (-2 * ll2 + 5 * Math.log(n) >= -2 * ll1 + 2 * Math.log(n)) return null;
  let [lo, hi] = m1 < m2 ? [m1, m2] : [m2, m1];
  const [wl, ml, vl, wh, mh, vh] = m1 < m2 ? [w, m1, va, 1 - w, m2, vb] : [1 - w, m2, vb, w, m1, va];
  const f = (x) => wl * pdf(x, ml, vl) - wh * pdf(x, mh, vh);
  if (!(f(lo) > 0 && f(hi) < 0)) return null;
  for (let i = 0; i < 60; i++) { const c = (lo + hi) / 2; if (f(c) > 0) lo = c; else hi = c; }
  return { cut: (lo + hi) / 2 };
};

// Prior strength m of a Gamma(m, m) lift over groups {k (kept), e (expected from the baseline)}: method of moments,
// Var(k) = L e + tau2 L^2 e^2 -> m = 1 / tau2. No spread beyond chance (or fewer than 2 groups) = Infinity (no movement).
export const ebStrength = (gs) => {
  const g = gs.filter((x) => x.e > 0);
  if (g.length < 2) return Infinity;
  let K = 0, E = 0, E2 = 0;
  for (const x of g) { K += x.k; E += x.e; E2 += x.e * x.e; }
  if (!(K > 0)) return Infinity;
  const L = K / E;
  let ss = 0;
  for (const x of g) ss += (x.k - L * x.e) ** 2;
  const tau2 = (ss - L * E) / (L * L * E2);
  return tau2 > 0 ? 1 / tau2 : Infinity;
};
const shrink = (k, e, m, parent) => (m === Infinity ? parent : (k + m * parent) / (e + m));

// Non-increasing fit (pool-adjacent-violators), weights w
const pav = (ys, ws) => {
  const b = [];
  ys.forEach((y, i) => { b.push({ y, w: ws[i], n: 1 }); while (b.length > 1 && b[b.length - 2].y < b[b.length - 1].y) { const c = b.pop(), a = b.pop(); const w = a.w + c.w; b.push({ y: w > 0 ? (a.y * a.w + c.y * c.w) / w : (a.y + c.y) / 2, w, n: a.n + c.n }); } });
  return b.flatMap((x) => Array(x.n).fill(x.y));
};

// ----- History: the log read into finished searches ("units") -----
// lines -> { units: [{t, q, r: [[u, g, tier?, moved?]], kept: url|null, sit}], vec: Map q -> Float32Array, gapCut, dwellCut }
export const persHistory = (lines) => {
  const S = [], O = [], B = [], V = new Map(), I = [];
  let model = "";
  for (const e of lines) if (e && e.k === "e" && e.m) model = e.m; // the newest model's vectors only
  for (const e of lines) {
    if (!e || typeof e.t !== "number") continue;
    if (e.k === "s" && e.tab === "web" && (e.page || 1) === 1 && Array.isArray(e.r) && e.r.length) S.push(e);
    else if (e.k === "o") O.push(e);
    else if (e.k === "b") B.push(e);
    else if (e.k === "i" && e.q && e.u) I.push(e); // M5: imported (search words -> page opened)
    else if (e.k === "e" && e.v && (e.m || "") === model) try { V.set(e.q, f16(e.v)); } catch {}
  }
  S.sort((a, b) => a.t - b.t);
  const lg = (x) => Math.log(Math.max(x, 1));
  const gm = mix2(S.slice(1).map((s, i) => s.t - S[i].t).filter((d) => d > 0).map(lg));
  const gapCut = gm ? Math.exp(gm.cut) : null;
  const dm = mix2(B.map((b) => b.away).filter((a) => a > 0).map(lg));
  const dwellCut = dm ? Math.exp(dm.cut) : null;
  // Sittings; the same words again within one = the same unit
  const units = [];
  let sit = -1, last = -Infinity;
  const open = new Map(); // q -> unit in this sitting
  for (const s of S) {
    if (gapCut == null || s.t - last > gapCut) { sit++; open.clear(); }
    last = s.t;
    const u = open.get(s.q);
    if (u) { u.tLast = s.t; continue; }
    const x = { t: s.t, tLast: s.t, q: s.q, r: s.r, sit, opens: [] };
    if (typeof s.il === "string" && s.il.length === s.r.length) x.il = s.il; // M4: team per Google-led place
    if (s.f && typeof s.f === "object") x.f = s.f; // M8: what touched each result
    units.push(x); open.set(s.q, x);
  }
  // Each open goes to the newest unit with its words started before it; each back to the open it ended
  const byQ = new Map();
  units.forEach((u) => { const a = byQ.get(u.q) || []; a.push(u); byQ.set(u.q, a); });
  for (const o of O) { const a = byQ.get(o.q); if (!a) continue; let u = null; for (const x of a) if (x.t <= o.t) u = x; if (u) u.opens.push({ t: o.t, u: o.u, sub: !!o.sub }); }
  for (const b of B) { const a = byQ.get(b.q); if (!a) continue; let best = null; for (const x of a) for (const o of x.opens) if (o.u === b.u && o.t <= b.t && (!best || o.t > best.t) && o.away == null) best = o; if (best) best.away = b.away; }
  // Kept: the last open of a unit, unless the same meaning was searched again later in the sitting; a dwell fit
  // overrides both ways (a long stay before opening another = kept, a short one = not)
  units.forEach((u, i) => {
    u.opens.sort((a, b) => a.t - b.t);
    let again = false;
    for (let j = i + 1; j < units.length && units[j].sit === u.sit; j++) if (units[j].q !== u.q && sameMeaning(units[j].q, u.q)) { again = true; break; }
    u.kept = null;
    u.opens.forEach((o, k) => {
      const lastOne = k === u.opens.length - 1;
      let ok = lastOne && !again;
      if (dwellCut != null && o.away != null) ok = o.away > dwellCut;
      if (ok) u.kept = o.u; // the latest kept one wins
    });
    u.done = !!u.opens.length;
  });
  return { units, vec: V, gapCut, dwellCut, imports: I };
};

// ----- Model: counts over a set of finished units -----
// v360 (audit P1): one width per history (persModel runs once per sitting in a replay and per shadow run; the vectors
// are the same each time), recomputed only when that Map's size changed
const KW = new WeakMap();
const kernelWidth = (vec) => {
  const c = KW.get(vec);
  if (c && c.n === vec.size) return c.h;
  const h = kernelWidth0(vec);
  KW.set(vec, { n: vec.size, h });
  return h;
};
const kernelWidth0 = (vec) => {
  const vs = [...vec.values()].slice(-300); // cost bound: the newest 300 searches
  if (vs.length < 3) return null;
  const nn = vs.map((a, i) => { let b = Infinity; vs.forEach((c, j) => { if (j !== i) b = Math.min(b, 1 - dot(a, c)); }); return b; }).filter((d) => d > 1e-6).sort((a, b) => a - b);
  return nn.length ? nn[nn.length >> 1] : null;
};
export const persModel = (H, upto = H.units.length) => {
  const units = H.units.slice(0, upto).filter((u) => u.done);
  const kp = [], np = [];
  const site = new Map(), url = new Map();
  units.forEach((u, ui) => {
    u.r.forEach((x, p) => {
      if (x[3]) return; // reordered by personalization: never learned from (no feedback loop)
      const kept = x[0] === u.kept ? 1 : 0;
      kp[p] = (kp[p] || 0) + kept; np[p] = (np[p] || 0) + 1;
      const h = persHost(x[0]);
      if (!site.has(h)) site.set(h, []);
      site.get(h).push([ui, p, kept]);
      if (!url.has(x[0])) url.set(x[0], []);
      url.get(x[0]).push([ui, p, kept]);
    });
  });
  // Baseline per position: pooled rate, each position shrunk toward it, then made non-increasing
  const P = np.length, K = kp.reduce((a, b) => a + (b || 0), 0), N = np.reduce((a, b) => a + (b || 0), 0);
  const pooled = N ? K / N : 0;
  const pg = []; for (let p = 0; p < P; p++) pg.push({ k: kp[p] || 0, e: (np[p] || 0) * pooled });
  const mp = ebStrength(pg);
  const raw = pg.map((g) => pooled * shrink(g.k, g.e, mp, 1));
  const base = pav(raw, np.map((n) => n || 0));
  const baseAt = (p) => (base.length ? base[Math.min(p, base.length - 1)] : 0);
  // M5: imported pairs: page-level (re-finding) evidence only, marked p = -1 (expected rate = the baseline at the
  // page's place on the page being ordered), never for the position baseline or a site's lift; only those before
  // the units in play (replay never sees the future)
  const tMax = upto < H.units.length ? H.units[upto].t : Infinity;
  for (const x of H.imports || []) if (x.t < tMax) { if (!url.has(x.u)) url.set(x.u, []); url.get(x.u).push([-1, -1, 1, x.q]); }
  const sg = [...site].map(([h, a]) => ({ h, k: a.reduce((s, x) => s + x[2], 0), e: a.reduce((s, x) => s + baseAt(x[1]), 0) }));
  const mSite = ebStrength(sg);
  const siteLift = new Map(sg.map((g) => [g.h, shrink(g.k, g.e, mSite, 1)]));
  return { units, baseAt, site, url, siteLift, mSite, vec: H.vec, h: kernelWidth(H.vec), K };
};

// Topic weight of each past unit for this context: Gaussian kernel of embedding distance to the search, or through a
// search earlier in this sitting (weighted by its own closeness). No vector: exact words only.
const persWeights = (M, q, ctx, vq0) => {
  const vq = vq0 || M.vec.get(q), h = M.h, w = new Map();
  const K = (a, b) => Math.exp(-(((1 - dot(a, b)) / h) ** 2) / 2);
  const cs = vq && h ? (ctx || []).filter((c) => c !== q && M.vec.has(c)).map((c) => [M.vec.get(c), K(vq, M.vec.get(c))]) : [];
  // by search words (units and imported pairs alike)
  return (ui, qq) => {
    const uq = ui >= 0 ? M.units[ui].q : qq;
    if (w.has(uq)) return w.get(uq);
    const vu = M.vec.get(uq);
    let x = uq === q ? 1 : 0;
    if (vq && vu && h) { x = Math.max(x, K(vq, vu)); for (const [vc, a] of cs) x = Math.max(x, a * K(vc, vu)); }
    w.set(uq, x);
    return x;
  };
};

// Task 77: the rules that keep personal order bounded, per topic and free of echo.
// - cold start: a topic (the kernel-weighted past searches) needs PERS_MIN_SIGNALS clear keeps before anything moves;
//   an unseen topic is Google's order, and a site's lift never carries over from another topic (no site-wide level);
// - bounded: place 1 is never changed, no result moves more than PERS_MOVE places either way (near ties of Google's
//   order), tiers and pinned Wikipedia hold; never adds or drops a result;
// - anti-echo, relevance first: at most PERS_SITECAP results of one site are lifted inside the first 10 (a lift past
//   the cap is skipped, never swapped for a worse result), and one discovery slot in places 4-8 goes back to the best
//   Google-ranked result of a site you have never kept when a familiar site's lift pushed it down.
export const PERS_MIN_SIGNALS = 5, PERS_MOVE = 3, PERS_SITECAP = 2;
export const persBound = (order, hosts, pin, familiar = () => true) => {
  const n = order.length, rank = new Map(order.map((g, r) => [g, r]));
  const out = Array(n).fill(-1), used = new Set(), lifted = new Map();
  pin.forEach((x, i) => { if (x) { out[i] = i; used.add(i); } });
  if (n && out[0] < 0) { out[0] = 0; used.add(0); }
  for (let p = 0; p < n; p++) {
    if (out[p] >= 0) continue;
    const cand = [];
    for (let g = 0; g < n; g++) if (!used.has(g) && g <= p + PERS_MOVE) cand.push(g);
    if (!cand.length) for (let g = 0; g < n; g++) if (!used.has(g)) { cand.push(g); break; }
    let pick = cand.filter((g) => g + PERS_MOVE <= p).sort((a, b) => a - b)[0];
    if (pick == null) {
      cand.sort((a, b) => rank.get(a) - rank.get(b) || a - b);
      pick = cand.find((g) => !(g > p && p < 10 && (lifted.get(hosts[g]) || 0) >= PERS_SITECAP));
      if (pick == null) pick = cand.slice().sort((a, b) => a - b)[0]; // all capped: the Google-first one
    }
    out[p] = pick; used.add(pick);
    if (pick > p && p < 10) lifted.set(hosts[pick], (lifted.get(hosts[pick]) || 0) + 1);
  }
  // Discovery slot (places 4-8): a lifted familiar result there, and a never-kept site's result it pushed down that
  // Google ranked above it -> that one takes the slot; if none qualifies the slot stays as ranked
  for (let s = 3; s < Math.min(n, 8); s++) {
    const f = out[s];
    if (f <= s || !familiar(hosts[f])) continue;
    let best = -1;
    for (let t = s + 1; t < n; t++) { const g = out[t]; if (g < t && g < f && !pin[g] && !familiar(hosts[g]) && Math.abs(g - s) <= PERS_MOVE && (best < 0 || g < out[best])) best = t; }
    if (best < 0) continue;
    const g = out[best];
    out[best] = f; out[s] = g;
    if (Math.abs(f - best) > PERS_MOVE) { out[best] = g; out[s] = f; continue; }
    break;
  }
  return out;
};
// Does taste matter for these words? Opinion, browsing, discussion, shopping research. Never: a one-word search
// (ambiguous), a lookup or definition, a site or address, a calculation, a number-first question.
export const persIntent = (query) => {
  const q = String(query || "").trim().toLowerCase();
  const w = q.split(/\s+/).filter(Boolean);
  if (w.length < 2) return false;
  if (/(^|\s)(site|inurl|intitle|filetype|define|weather|time in|convert|translate)(:|\s|$)/.test(q) || /^(what|who|when|where|which|why) (is|are|was|were|did|does|do)\b|^(define|meaning of|definition of|how (many|much|old|tall|long|far)|population of|capital of)\b|\b(meaning|definition|lyrics|login|log in|sign in|near me|release date|stock price|score|time zone)\b/.test(q)) return false;
  if (w.some((x) => /^(https?:\/\/|www\.)|\.(com|org|net|io|gov|edu|co|app|dev)(\/|$)/.test(x))) return false;
  if (/^[\d\s+\-*/^().,%=]+$/.test(q)) return false;
  if (/\b(best|top|worst|better|review|reviews|vs|versus|alternative|alternatives|recommend|recommended|compare|comparison|guide|reddit|forum|discussion|opinion|worth it|should i|tips|ideas|cheap|affordable|buy|deals?)\b/.test(q)) return true;
  return w.length >= 3;
};

// rs: [[url, g, tier?]] in the order shown (Google-led) -> {order: indices, est} ; split: credible sources disagree
export const persOrder = (M, q, rs, ctx = [], split = false, vq = null) => {
  const idx = rs.map((_, i) => i);
  if (!M || !M.K || split) return { order: idx, moved: false }; // split: credible sources disagree -> Google's order
  const W = persWeights(M, q, ctx, vq);
  // Cold start: clear keeps in this topic (kernel mass of the kept units) before any movement
  let mass = 0;
  M.units.forEach((u, ui) => { if (u.kept) mass += W(ui); });
  if (mass < PERS_MIN_SIGNALS) return { order: idx, moved: false };
  const tk = (a, at) => { let k = 0, e = 0; for (const [ui, p, kept, qq] of a) { const w = W(ui, qq); k += w * kept; e += w * M.baseAt(p < 0 ? at : p); } return { k, e }; };
  const hosts = rs.map((x) => persHost(x[0]));
  const uh = [...new Set(hosts)];
  const stG = uh.map((h) => ({ h, ...tk(M.site.get(h) || []) }));
  const mST = ebStrength(stG);
  const stLift = new Map(stG.map((g) => [g.h, shrink(g.k, g.e, mST, 1)])); // per (site x topic): no lift from other topics
  const uG = rs.map((x, i) => ({ u: x[0], ...tk(M.url.get(x[0]) || [], i) }));
  const mU = ebStrength(uG);
  const est = rs.map((x, i) => M.baseAt(i) * shrink(uG[i].k, uG[i].e, mU, stLift.get(hosts[i]) ?? 1));
  // Wikipedia keeps its own place (never boosted, user 2026-12-03); the rest are sorted around it
  const pin = rs.map((x) => WIKI.test(persHost(x[0])));
  const free = idx.filter((i) => !pin[i]).sort((a, b) => (rs[a][2] ?? 1) - (rs[b][2] ?? 1) || est[b] - est[a] || a - b);
  const want = idx.map((i) => (pin[i] ? i : free.shift()));
  const familiar = (h) => (M.site.get(h) || []).some((x) => x[2]);
  const order = persBound(want, hosts, pin, familiar);
  return { order, est, moved: order.some((v, i) => v !== i) };
};

// Log replay (Dou et al.): each finished unit from time `after` on, re-ranked with only the sittings before its own
// (one model per sitting); acc = {w, l, t: the last unit replayed}
export const persReplay = (H, acc = { w: 0, l: 0, t: 0 }) => {
  const lastSit = H.units.length ? H.units[H.units.length - 1].sit : -1;
  let M = null, mSit = -1;
  for (let i = 0; i < H.units.length; i++) {
    const u = H.units[i];
    if (u.t <= (acc.t || 0)) continue;
    if (u.sit === lastSit) break; // the sitting still going on: its outcome isn't known yet
    acc.t = u.t;
    if (!u.kept) continue;
    const g = u.r.findIndex((x) => x[0] === u.kept);
    if (g < 0) continue;
    if (mSit !== u.sit) { mSit = u.sit; M = persModel(H, H.units.findIndex((x) => x.sit === u.sit)); }
    const ctx = H.units.slice(0, i).filter((x) => x.sit === u.sit).map((x) => x.q);
    const ord = persOrder(M, u.q, u.r, ctx).order, pr = ord.indexOf(g);
    if (pr < g) acc.w++; else if (pr > g) acc.l++;
    // Task 77 gain and echo, both sides: reciprocal rank of the kept result, and the share of the first 10 from the 3
    // sites kept most before this search (and how many sites the first 10 span)
    acc.n = (acc.n || 0) + 1; acc.mrrG = (acc.mrrG || 0) + 1 / (g + 1); acc.mrrP = (acc.mrrP || 0) + 1 / (pr + 1);
    const cnt = new Map();
    for (const [h, a] of M.site) { const k = a.reduce((s2, x) => s2 + x[2], 0); if (k) cnt.set(h, k); }
    const top3 = new Set([...cnt].sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]));
    const sh = (o) => { const f = o.slice(0, 10); return f.filter((i) => top3.has(persHost(u.r[i][0]))).length / (f.length || 1); };
    const dv = (o) => new Set(o.slice(0, 10).map((i) => persHost(u.r[i][0]))).size;
    const gi = u.r.map((_, i) => i);
    acc.echoG = (acc.echoG || 0) + sh(gi); acc.echoP = (acc.echoP || 0) + sh(ord);
    acc.divG = (acc.divG || 0) + dv(gi); acc.divP = (acc.divP || 0) + dv(ord);
  }
  return acc;
};
// Ship only if gain is up (wins beat losses with 95% posterior, mean reciprocal rank not lower) and echo is not worse
// (share of the first 10 from your top 3 sites not higher, distinct sites not lower)
export const persGateOn = (acc) => !!acc && seoVerdict({ seen: acc.w + acc.l, hits: acc.w })
  && (acc.mrrP == null || acc.mrrP >= acc.mrrG) && (acc.echoP == null || acc.echoP <= acc.echoG + 1e-9) && (acc.divP == null || acc.divP >= acc.divG - 1e-9);

// ----- Shadow run: at idle after a recorded search, replay what finished since last time -----
let PGATE = null;
// ===== M3b (4): your quick backs as anti-SEO evidence (Personalized results on only) =====
// A quick back = you opened a result, came back within the short-stay component of your own dwell fit (dwellCut, only
// when BIC prefers two components) and opened another result of the same search. Per site: quick backs seen vs the
// number expected from your quick-back rate at the same Google position (exposure: every unmoved appearance counts,
// opened or not), Gamma(1,1) prior on the ratio (= no difference). A site whose ratio is above 1 with 95% posterior
// probability counts as showing a sign on each appearance (server/06 seoReport); it reverses itself like the others.
let PQUICK = new Set();
const gammaAbove1 = (k, b) => { let t = Math.exp(-b), s = t; for (let j = 1; j <= k; j++) { t *= b / j; s += t; } return s; }; // P(Gamma(k+1, b) > 1)
export const persQuickFrom = (H) => {
  const out = new Set();
  if (!H || H.dwellCut == null) return out;
  const n = [], q = [], imp = [];
  for (const u of H.units) {
    if (!u.done) continue;
    const quick = new Set();
    u.opens.forEach((o, k) => { if (k < u.opens.length - 1 && o.away != null && o.away <= H.dwellCut) quick.add(o.u); });
    for (const e of u.r) {
      if (!Array.isArray(e) || e[3] || typeof e[1] !== "number") continue;
      const p = e[1], y = quick.has(e[0]);
      n[p] = (n[p] || 0) + 1; if (y) q[p] = (q[p] || 0) + 1;
      imp.push([persHost(e[0]), p, y]);
    }
  }
  const Q = new Map(), E = new Map();
  for (const [h, p, y] of imp) { if (!h) continue; E.set(h, (E.get(h) || 0) + (q[p] || 0) / n[p]); if (y) Q.set(h, (Q.get(h) || 0) + 1); }
  for (const [h, e] of E) { const k = Q.get(h) || 0; if (k && gammaAbove1(k, e + 1) >= 0.95) out.add(h); }
  return out;
};
const quickHas = (S, d) => { if (S.has(d)) return true; for (const h of S) if (h.endsWith(`.${d}`)) return true; return false; };
export const persQuick = () => (PERSONAL && PQUICK.size ? { has: (d) => quickHas(PQUICK, d) } : { has: () => false });
export const _persQuickSet = (a) => { PQUICK = new Set(a || []); };
const gateRead = () => { if (PGATE) return PGATE; try { PGATE = JSON.parse(fs.readFileSync(PERS_GATE(), "utf8")); } catch {} if (!PGATE || typeof PGATE !== "object") PGATE = { w: 0, l: 0, t: 0 }; return PGATE; };
const persLines = () => persLogLines().concat(histLines());
// v360 (audit P1): the log is append-only between caps, so only the text after the last parsed newline is parsed again;
// a log that no longer starts with the cached text (cap rewrite, new file) is parsed whole
let PLT = "", PLP = [];
const parseLine = (l) => { try { return JSON.parse(l); } catch { return null; } };
const persLogLines = () => {
  try {
    const t = fs.readFileSync(persLog(), "utf8");
    if (!(PLT && t.startsWith(PLT))) { PLT = ""; PLP = []; }
    const end = t.lastIndexOf("\n") + 1, add = t.slice(PLT.length, end);
    if (add) { for (const l of add.split("\n")) if (l) PLP.push(parseLine(l)); PLT = t.slice(0, end); }
    const tail = t.slice(end);
    return tail ? PLP.concat([parseLine(tail)]) : PLP.slice();
  } catch { PLT = ""; PLP = []; return []; }
};
let PRUN = null;
export const persShadow = () => {
  if (!PERSONAL) return Promise.resolve(null);
  if (PRUN) return PRUN;
  PRUN = (async () => {
    try {
      const H = persHistory(persLines());
      // Only units after the last one replayed (the log's older half going never restarts the count)
      // Task 77 changed the order rules: counts from the older rules (no v) start again, never mix
      const g = gateRead(), acc = persReplay(H, g.v === 2 ? { ...g } : { w: 0, l: 0, t: 0 });
      delete acc.on;
      PGATE = { ...acc, v: 2, on: persGateOn(acc) };
      PQUICK = persQuickFrom(H);
      PM = persLiveModel(H);
      PROVE = proveFrom(H, PGATE);
      if (PERSONAL) { fs.mkdirSync(persDir(), { recursive: true }); fs.writeFileSync(PERS_GATE(), JSON.stringify(PGATE)); }
      return PGATE;
    } catch { return null; } finally { PRUN = null; }
  })();
  return PRUN;
};
const persShadowSoon = () => { if (process.env.CT_NO_TIMERS) return; const t = setTimeout(() => persShadow().catch(() => {}), 2000); if (t.unref) t.unref(); };
const r3 = (x) => Math.round(x * 1000) / 1000;
// Numbers only (task 77): gain = mean reciprocal rank of the kept result, personal vs Google; echo = share of the first
// 10 from your 3 most-kept sites and distinct sites in the first 10; discovery = share of kept results from sites first
// kept within 30 days is added by the live feed when it has them
const persNums = (g) => (g.n ? { n: g.n, mrr: [r3(g.mrrP / g.n), r3(g.mrrG / g.n)], top3: [r3(g.echoP / g.n), r3(g.echoG / g.n)], sites: [r3(g.divP / g.n), r3(g.divG / g.n)] } : null);
export const persGate = () => { const g = gateRead(); return { replay: `${g.w}/${g.l}`, ...(persNums(g) ? { nums: persNums(g) } : {}), live: !!g.on, il: PM ? `${PM.il.b}/${PM.il.a}` : "0/0", ...(PERSONAL ? { prove: persProve() } : {}) }; };
// pers.prove: per-rule wins/losses from the recorder (proveFrom) + layout learning and the cutoff's A/B (F6)
const persProve = () => { const lp = layoutProve(); return { ...(PROVE || {}), layout: lp.layout, cut: lp.cut, flag: [...((PROVE && PROVE.flag) || []), ...lp.flag] }; };
export const _persGateReset = () => { PGATE = null; };

// ===== M4: live, behind the replay gate, proven again by team-draft interleaving =====
// Once the replay gate is on (persGate live), a page-1 Web search whose personalized order differs from Google's is
// shown as a team-draft interleaving of the two (Radlinski, Kurup, Joachims, CIKM 2008): each round a coin decides
// which order picks first, each picks its best result not yet shown, and every result remembers its team. Your kept
// result (the M3 definition) credits its team. Personalization stays on only where it isn't losing: a pooled Beta
// posterior over every interleaved search, and one weighted by the same topic kernel as the scorer; either one saying
// Google wins (P(share < 1/2) >= 0.95) shows Google's order. Interleaving never crosses tiers (both orders hold the same
// results in each tier) and never lifts Wikipedia (pinned in both, so it can only land at its place or lower).
// "Not for this topic" in a moved result's menu: Google's order for every search within one typical neighbour
// distance of it (the scorer's own kernel width), or the same words when there are no vectors.
// The log keeps each interleaved search in GOOGLE's order (so replay and the position baseline stay right) with
// il = the team of each place and moved entries marked [url, g, tier, 1] (never learned from).
let PM = null;
const ilWins = (units, W) => {
  let a = 0, b = 0;
  units.forEach((u, ui) => {
    if (!u.il || !u.kept) return;
    const i = u.r.findIndex((x) => x[0] === u.kept);
    if (i < 0) return;
    const w = W ? W(ui) : 1;
    if (u.il[i] === "B") b += w; else if (u.il[i] === "A") a += w;
  });
  return { a, b };
};
const persLiveModel = (H) => {
  const M = persModel(H);
  // Re-found pages (Teevan et al. WSDM 2011: the same search kept the same page twice predicts the next click):
  // search words -> {u, n, t}
  const kept = new Map();
  for (const u of M.units) {
    if (!u.kept) continue;
    const k = `${u.q}\n${u.kept}`, x = kept.get(k) || { q: u.q, u: u.kept, n: 0, t: 0 };
    x.n++; x.t = Math.max(x.t, u.t); kept.set(k, x);
  }
  for (const i of H.imports || []) {
    const k = `${i.q}\n${i.u}`, x = kept.get(k) || { q: i.q, u: i.u, n: 0, t: 0 };
    x.n++; x.t = Math.max(x.t, i.t); kept.set(k, x);
  }
  const refind = new Map();
  for (const x of kept.values()) if (x.n >= 2) { const y = refind.get(x.q); if (!y || x.t > y.t) refind.set(x.q, x); }
  return { H, M, il: ilWins(M.units), refind };
};
const losing = (w) => w.a + w.b > 0 && betaAbove(w.a + w.b, w.b) <= 0.05;
// The searches just before this one in the same sitting (gap cut from your own gaps)
const sittingCtx = (H, now) => {
  const out = [];
  if (!H || H.gapCut == null) return out;
  let last = now;
  for (let i = H.units.length - 1; i >= 0; i--) { const u = H.units[i]; if (last - u.tLast > H.gapCut) break; out.push(u.q); last = u.t; }
  return out;
};
export const teamDraft = (A, B, rnd = Math.random) => {
  const out = [], team = new Map(), used = new Set();
  let na = 0, nb = 0;
  const next = (L) => L.find((i) => !used.has(i));
  while (out.length < A.length) {
    const a = na < nb || (na === nb && rnd() < 0.5);
    const i = next(a ? A : B);
    if (i == null) break;
    used.add(i); out.push(i); team.set(i, a ? "A" : "B");
    if (a) na++; else nb++;
  }
  return { out, team };
};
// result (after googleLead), the search's vector if in hand -> {list (Google-led), il, moved: Set} or null
export const persLive = (result, query, params, vq = null, now = Date.now(), rnd = null) => {
  if (!PERSONAL || !PM || !gateRead().on || !result || !Array.isArray(result.results)) return null;
  if (mtType(params) !== "web" || Number((params && params.page) || 1) > 1) return null;
  const q = normQ(query);
  if (!q || String(query).trim().startsWith("!") || !persIntent(query)) return null;
  if (result.ctMeant || result.ctFix || result.ctMeanings || result.ctPills) return null; // a meaning pill / correction is on: Google's order stands
  const { M, H } = PM;
  if (!M.K) return null;
  const v = vq || M.vec.get(q) || null;
  const ctx = sittingCtx(H, now);
  if (losing(PM.il) || losing(ilWins(M.units, persWeights(M, q, ctx, v)))) return null;
  const top = result.results.slice(0, 60).filter((x) => x && !x.ctWide && /^https?:\/\//.test(x.url || ""));
  if (top.length < 2) return null;
  const rows = top.map((x) => [String(x.url).slice(0, 500), gPos(x), persTier(x)]);
  const pr = persOrder(M, q, rows, ctx, false, v);
  if (!pr.moved) return null;
  // task 69: the interleaving coin is seeded by the words (a reload of the same search gets the same order)
  const { out, team } = teamDraft(rows.map((_, i) => i), pr.order, rnd || seedRnd(`il|${q}`));
  const moved = new Set();
  out.forEach((g, at) => { if (g !== at) moved.add(g); });
  if (!moved.size) return null; // the coins gave Google's order exactly
  const rest = result.results.filter((x) => !top.includes(x));
  result.results = out.map((g) => top[g]).concat(rest);
  return { list: top, il: top.map((_, g) => team.get(g) || "A").join(""), moved };
};
// The search box (page/03): a page you kept twice for these words, offered while you type them again
export const persRefind = (typed) => {
  if (!PERSONAL || !PM) return null;
  const t = normQ(typed);
  if (!t) return null;
  let best = null;
  for (const x of PM.refind.values()) if (x.q.startsWith(t) && (!best || (x.q === t) > (best.q === t) || ((x.q === t) === (best.q === t) && x.t > best.t))) best = x;
  return best ? { q: best.q, u: best.u } : null;
};
export const persLiveReady = () => !!(PERSONAL && PM && gateRead().on);
export const _persLiveSet = (pm) => { PM = pm; };
export const persLiveFrom = (lines) => persLiveModel(persHistory(lines));

// ===== M8: every rule that moves, folds or adds proves itself on your own finished searches (Personalized results on) =====
// Per finished search with a kept result (the M3 definition):
// - seo (results judged mass-produced, lowered within the page) and lower (sites anti-SEO lowered by itself): a loss
//   when the kept result was one of them, a win when some were shown and you kept another;
// - fold (folds and stacks: the page's "N more" groups): a loss when the kept result had to be dug out of one (opened
//   from an expanded group), a win otherwise;
// - widen (results added for thin searches): used / searches where it added any (it adds at the end, it can't lose
//   a place for anything else);
// - personalized order: its own replay and interleaving counts (pers.replay, pers.il).
// A rule whose wins share is below one half with 95% posterior probability is flagged (status pers.prove.flag): fix it
// or cut it with a CUTS.md row. With Personalized results off nothing is kept, so the proof is the public test suite.
let PROVE = null;
export const proveFrom = (H, gate = null) => {
  const c = { seo: [0, 0], lower: [0, 0], fold: [0, 0], widen: [0, 0] };
  for (const u of H.units) {
    if (!u.kept) continue;
    const i = u.r.findIndex((x) => x[0] === u.kept), f = u.f || {};
    for (const [k, F] of [["seo", "S"], ["lower", "L"]]) if (Array.isArray(f[F]) && f[F].length) c[k][f[F].includes(i) ? 1 : 0]++;
    const last = u.opens.filter((o) => o.u === u.kept).pop();
    c.fold[last && last.sub ? 1 : 0]++;
    if (Array.isArray(f.W) && f.W.length) { c.widen[1]++; if (f.W.includes(i)) c.widen[0]++; }
  }
  const flag = ["seo", "lower", "fold"].filter((k) => c[k][0] + c[k][1] > 0 && betaAbove(c[k][0] + c[k][1], c[k][0]) <= 0.05);
  if (gate && gate.w + gate.l > 0 && betaAbove(gate.w + gate.l, gate.w) <= 0.05) flag.push("pers");
  return { seo: c.seo.join("/"), lower: c.lower.join("/"), fold: c.fold.join("/"), widen: c.widen.join("/"), flag };
};
