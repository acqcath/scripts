# Personalization: decided design (user-approved 2026-12-03, not built yet)

Goal (user): a toggle for very well personalized, relevant results; evidence-based, proven to work on the user's own
data; never a filter bubble; not distracting; Google's (Startpage's) order stays the base; recorded searches private.

## Evidence it rests on
- Re-finding is the best-proven personalization: same query -> same single URL twice predicts the next click at ~93%
  for ~13% of queries (Teevan, Liebling, Geetha, WSDM 2011). Up to 40% of queries are re-finding; result changes
  hinder re-finding (Teevan et al., SIGIR 2007).
- Click-based personalization is consistent; topic-profile methods were unstable and hurt low-entropy queries
  (Dou, Song, Wen, WWW 2007). Click entropy needs many users: degoog has one, so it is NOT used.
- Individual domain preferences are stable and topic mostly doesn't flip them (13% of domain pairs); frequent visits
  != preference; correct for how often a domain is shown (Tyler, Teevan et al., MSR-TR 2015).
- Domain bias: people click familiar domains regardless of content (Ieong et al., WSDM 2012) -> learn only from
  visits where the site sat at Google's position (never from boosted impressions): no feedback loop.
- Session + history beats either alone (Bennett et al., SIGIR 2012).
- SAT click = dwell >= 30 s or last click (Fox et al. 2005; Bennett 2012), but the right threshold varies by page
  (Kim et al., WSDM 2014) -> learned from the user's own dwell, below.
- Position bias: weight evidence by exposure/position propensity (Joachims et al., WSDM 2017).
- Interleaving (team-draft, Radlinski et al. CIKM 2008); tiny differences need ~50k impressions (Radlinski &
  Craswell SIGIR 2010) -> for one user it is a kill switch for clear losses, pooled across topics for the global gate.
- Labels change what people click (Tintarev et al. 2023) -> no badges on results.

## Ranking (no fixed numbers in the logic)
- Start = order after server/11 googleLead (site rules and pictures keep their tiers; reorder within a tier only).
- Each result's estimated chance of being kept: Google-position baseline (from the user's own keep rate by position on
  unmoved impressions) shrunk-toward by evidence: URL (re-finding) -> site-in-topic -> site overall -> baseline
  (empirical-Bayes shrinkage; prior strength estimated from the data). Sort by it; ties keep Google order. Weak
  evidence barely moves anything; strong re-finding can reach #1 and holds its place.
- Topic = meaning, no clusters: each past search weighted by similarity of its embedding to the current context
  (current search + this sitting's searches weighted by their similarity); kernel width from the user's own
  nearest-neighbour distances. Embeddings: Qwen3-Embedding-0.6B in ct-vision (/embed); down -> exact normalized
  query match only.
- Kept = the user didn't come back to open another result of that search or re-search the same meaning; borderline
  cases decided by a 2-component fit of the user's own dwell times (only once BIC prefers 2 components).
- A sitting ends at a gap read from the user's own search-gap distribution; repeat visits within a sitting = one.
- Never: add/remove results, boost Wikipedia, boost when sidesFor (cached) says credible sources disagree, break the
  2-per-site cap, override Prefer/Lower/Hide.

## Proof it works
- Shadow first: records + scores from day one, shows Google order; turns itself on when a replay of the user's own
  history (Dou's log-replay framework: rank of the kept result, personalized vs Google, using only prior history) wins.
- Then team-draft interleaving whenever the orders differ; kernel-weighted per-topic and pooled global Beta
  posteriors; off wherever Google's order wins. Status feed: counts only (replay wins/losses, interleave wins).

## Placement (rule: a control lives where you notice what it changes, at the same scope; shown only when it acts)
- Personalized on/off default: Settings only.
- "Show Google's order" + why it moved + "Not for this topic": only in the menu of a result personalization moved.
- Re-found page: offered in the search box's suggestions while typing that search again.
- Import browser history (any browser: Chrome-family History, Firefox places.sqlite, Safari History.db incl. iPhone
  via iCloud, Google Takeout JSON) + delete all: Settings. The user declined importing their own history.
- Storage: /app/data only (never repo, never status feed).

## Build chain (started 2026-12-03, one milestone per run; each = its own version: build, test, PR, merge per QUICKSTART)
Status: the first milestone without [done] is next; all [done] = DONE (last run disables the watchdog, pushes the user).
Each run: read QUICKSTART.md, MAP.md line ranges, this file only. Take the next free version from `git log -3 origin/main`.
Release from a fresh `origin/main` branch (cherry-pick nothing from here except this file's notes); keep this file
updated on personal-wip (done / next / decisions / measured minutes) after every milestone.
- M1 recorder + Settings: page records per search (normalized query, shown order with each result's Google position
  ctPos, which result opened, time away via visibilitychange/pagehide, re-search of the same query, sitting gaps);
  server stores it under /app/data/plugins/clean-titles/personal/ only (never repo/status text; status = counts).
  Settings: "Personalized results" on/off (default on = shadow until proven). Cheap: one beacon per opened result.
- M2 /embed: Qwen3-Embedding-0.6B in vision/app.py (one batched call per search, cached); server stores the
  search's vector with its record; down -> exact normalized match.
- M3 scorer + shadow + replay gate: keep estimate per PERSONAL.md (position baseline from unmoved impressions,
  empirical-Bayes shrinkage URL -> site-in-topic -> site -> baseline, kernel width from own NN distances, sitting gap
  from own gap distribution, dwell 2-component fit gated by BIC), reorder within googleLead tiers only, every "Never"
  rule; Dou log-replay (only prior history) decides when it turns on; status: replay wins/losses.
- M4 live: team-draft interleaving whenever orders differ; kernel-weighted per-topic + pooled Beta posteriors, off
  wherever Google wins. Result menu (only on a moved result): "Show Google's order", why it moved, "Not for this
  topic". Re-found page offered in the search box suggestions. Headless check on all tabs (cls 0).
- M5 import + delete all (Settings): Chrome-family History, Firefox places.sqlite, Safari History.db, Google Takeout
  JSON; imported visits count only as re-finding/site evidence, never as clicks at a position. Final full headless
  check, release, confirm the status feed shows the version.

## Chain notes
- watchdog: (id below)
