# Anti-SEO study (task 91, 2026-12-11) and the design to build

## Parts and how often they fire (feed v327, 2026-12-11)
| Part | Fires | Why |
|---|---|---|
| Public lists (server/06 `seoListed`, server/11 leadScore +8) | 1,547 hosts / 2,044 rules; `seo.lists.moved` 3 | works, but see bugs 1-3 |
| Page-only signs, Personalized off (page/02: stale "best 20XX", copy) | not counted anywhere | lowers the whole SITE to the bottom of page one |
| Auto-Lower (server/06 `seoReport`) | `seo.lowered` 0 | never runs: Personalized results is off (`pers.on` false), so it returns at once (Alex's M1 rule: nothing kept). Not a broken detector; leave it |

## Replay set (never Alex's searches)
20 made-up spam-prone searches through the cloud WebSearch tool (not Google; a proxy), 351 results: best robot vacuum for pet
hair 2026 / budget wireless earbuds / air purifier for allergies review / VPN for streaming / mattress for back pain / free
video editing software / standing desk under $300; coffee stain from carpet / windows 11 error 0x80070057 / recover deleted
files usb / fruit flies; chicken tikka masala / fluffy pancakes; vlc download / minecraft optifine download / realtek driver;
python no module named pip / npm ERESOLVE; stardew best crops; can dogs eat grapes. Snippets not captured (copy sign unmeasured).

## Measured
- Current three lists hit 17/351. Stale sign: 10 stale results, and 10 more results of the same sites moved down with them.
- Bug 1, rules widened to whole sites: `seoRules` cuts a path at its first `*`, so `*://*.shopify.com/*/blog/*` lowers ALL of
  shopify.com. 16 sites: nordvpn ionos avira shopify avg simplilearn gg.deals adguard imobie datanumen workintool veepn
  boostingfactory hix.ai revouninstaller adobe.com. Replay: an Adobe community npm answer and shopify.com/tools lowered.
- Bug 2, the AI-IMAGE list is applied to web results: laylavish "HUGE AI Blocklist" lists whole openai.com, chatgpt.com,
  claude.ai, perplexity.ai, huggingface.co, midjourney, suno, civitai. Each is lowered 8 places on any web search, and the
  nav bonus is off for them (searching "claude" or "huggingface" pushes the site down).
- Bug 3, a listed site is lowered even when the search names it ("easeus", "wondershare filmora").

## Other published lists (hits on the 351)
| List | Hosts | Hits | Verdict |
|---|---|---|---|
| NotaInutilis Super-SEO-Spam-Suppressor | 410k | 57 | no: flags sleepfoundation, xda-developers, gizmodo, linuxize, ostechnix, screenrant; 10 MB |
| ngoomie suspicious-downloads | 112 | 14 | no: flags softpedia, techspot, digitaltrends |
| arosh StackOverflow + GitHub copycats, quenhus dev-filter | 797 | 0 | add: copycat class the current three don't cover (~790 new hosts) |
| fmhy unsafe sites | 297 | 0 | add: malware / fake-download sites (284 new) |
| wdmpa content farms 7k, hagezi fake 10k, franga2000 818, brave copycats | - | 0 | no: no hit, precision unchecked or covered |
Page-fetch / learned score (affiliate links, Bevendorff ECIR 2024): still no (GATE v185: no labels to certify it; affiliate
density would also hit tomsguide/rtings).

## Design to build (small; no extra network or time in a search)
1. `seoRules`/`seoListed`: keep `*` inside paths (match the parts in order against pathname+search); never widen. Store a
   parser version in seo-lists.json and refetch when it differs (ETag 304 would otherwise keep the widened rules).
2. laylavish list applies to picture results / the Images tab only.
3. No list penalty when a search word (4+ letters) or the whole name is the site's own label.
4. Add arosh x2, quenhus `dist/other_format/uBlacklist/all.txt`, fmhy `filterlist-wildcard-urls.txt` (raw.githubusercontent).
   URLs: arosh/ublacklist-stackoverflow-translation/master, arosh/ublacklist-github-translation/master,
   quenhus/uBlock-Origin-dev-filter/main, fmhy/FMHYFilterlist/main.
5. Stale/copy signs move into leadScore: per RESULT (not per site), bounded (like `stale`, 4), when `autoLower` is on and the
   user set no rule; drop the page's non-Personalized site grouping. Personalized-on counting stays as is.
6. Fix the `autoLower` setting text (it still names the AI judgment cut in v183).
Tests: the 16 widened hosts, openai.com web vs picture, a named listed site, a stale result beside a fresh one of the same site.

## Built: v334
1-4 and 6 as above. 5: v328 had already moved the signs to the server; v334 made them per result (kept the weight 8).
After, with the live lists: replay 14/351 listed, 0.9 us a result. Check on the feed: `seo.lists.rules` about 3,100.
