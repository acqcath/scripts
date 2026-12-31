const fs = require("fs");
const crypto = require("crypto");
const f = "/app/src/public/themes/degoog-theme/layout.html";
let h = fs.readFileSync(f, "utf8");
const code = fs.readFileSync("/tmp/ct.js", "utf8");
const dir = "/app/src/public/ct";
fs.mkdirSync(dir, { recursive: true });
// Static files named by their content so a new version gets a new name. degoog doesn't compress pages, so these used
// to cost ~280 KB on every page load (the page script was inlined, 208 KB): as files the browser downloads them once
// and keeps them (and their compiled code). v335 (task 79): only once the cache rule below is in degoog's server:
// its own `/public/*.js` rule matches top-level files only, so before v335 these were sent with no cache header.
const put = (name, body, ext = "js") => {
  const hash = crypto.createHash("sha256").update(body).digest("hex").slice(0, 12);
  for (const old of fs.readdirSync(dir)) if (new RegExp(`^${name}\\.[0-9a-f]+\\.${ext}$`).test(old) && old !== `${name}.${hash}.${ext}`) fs.rmSync(`${dir}/${old}`);
  fs.writeFileSync(`${dir}/${name}.${hash}.${ext}`, body);
  return `/public/ct/${name}.${hash}.${ext}`;
};
// v335 (task 79, speed): degoog's static cache rule `${BASE_PATH}/public/*.js` (Hono) matches /public/app.js but no
// file in a folder, so every page load (each address-bar search) downloaded again, with no cache header and no
// validator: this page script (369 KB since v331), the public suffix list (78 KB), the early listener, the theme's style.css and
// its preloaded 534 KB font. One more rule for everything under /public, after degoog's own (a header already set
// wins): content-named files here (/public/ct/<name>.<12 hex>.<ext>) and degoog's own versioned links (?v=) for a
// year, fonts and pictures for a day; pages (.html) and anything else as before. Idempotent; degoog's code changed =
// not patched (then the custom CSS also stays inline, below).
const CACHE_MARK = "// clean-titles: public cache (v335)";
const CACHE_MW = `app.use(\`\${BASE_PATH}/public/*\`, async (c, next) => {
  await next();
  if (c.res.status !== 200 || c.res.headers.has("Cache-Control")) return;
  const p = c.req.path, v = new URL(c.req.url).searchParams.has("v");
  if (/\\/public\\/ct\\/[\\w-]+\\.[0-9a-f]{12}\\.(js|css)$/.test(p) || (v && /\\.(js|css|woff2?|ico|png|svg)$/.test(p))) c.res.headers.set("Cache-Control", "public, max-age=31536000, immutable");
  else if (/\\.(woff2?|ttf|otf|png|svg|ico|webp|jpe?g|gif)$/.test(p)) c.res.headers.set("Cache-Control", "public, max-age=86400");
});`;
let pubCache = false;
try {
  const xf = "/app/src/server/index.ts";
  let s = fs.readFileSync(xf, "utf8");
  const a = "app.use(`${BASE_PATH}/public/*.js`, async (c, next) => {";
  if (s.includes(CACHE_MARK)) { pubCache = true; console.log("public cache: in place"); }
  else if (s.split(a).length === 2) {
    fs.writeFileSync(xf, s.replace(a, () => `${CACHE_MARK}\n${CACHE_MW}\n${a}`));
    pubCache = true; console.log("public cache: patched");
  } else console.log("public cache: degoog's static rule changed, not patched");
} catch (e) { console.log(`public cache: not patched (${e.message})`); }
// Public suffix list (which part of a host is the site: bbc.co.uk, user.github.io), then the page script; defer and
// module scripts run in page order, before results arrive. modulepreload starts the page script's download with the
// page's head instead of at its end.
const psl = fs.readFileSync("/tmp/psl.enc", "utf8").trim();
const pslUrl = put("psl", `window.CT_PSL=${JSON.stringify(psl)};\n`);
const ctUrl = put("ct", `const __PLUGIN_ID__="clean-titles";\n${code}\n`);
const block = `<script defer src="${pslUrl}" id="ct-psl"></script>\n<script type="module" src="${ctUrl}" id="ct-inline"></script>`;
const re = /(?:<script defer src="\/public\/ct\/psl\.[0-9a-f]+\.js" id="ct-psl"><\/script>\n)?(?:<script type="module" id="ct-inline">[\s\S]*?\n<\/script>|<script type="module" src="\/public\/ct\/ct\.[0-9a-f]+\.js" id="ct-inline"><\/script>)/;
h = re.test(h) ? h.replace(re, () => block) : h.replace("</body>", () => block + "\n</body>");
// Early listener (v108): a tiny plain script at the very top of <head>, so it runs before degoog's own scripts and
// sees the first search's answer even on a reload (the page script runs last and missed it then, so the answer AI's
// scores and featured snippet went missing after a reload). It keeps the AI's verdicts in the same map the page
// script reads (globalThis.__ctAIW, __ctPUBW); the page script then skips its own copy of this step.
// v137: every tab gets its results the same way. degoog's page asks /api/search/stream for every search (Web and the
// engine tabs alike), a route our results hook never sees: no answer-AI scores, no empty retry (Forums came back
// "No results found" for "hello" when its engines timed out once), and what the page did depended on which earlier
// /api/search call (a block's or another tab's) had left scores behind. Progressive results are off, so the stream
// only ever delivered everything at once: it's answered from /api/search (hooked: reranker, retry) and replayed as the
// same events. Each answer is kept for the current search, so going back to a tab is instant and identical. A search
// with an uploaded picture, or an /api/search that fails, goes to the real stream. Scores are cleared on a new search,
// so one search's verdicts never judge another's results.
// v140: the glance card's data (ctKp, from the results hook) is kept by name in __ctKPW for the page's ready("kp").
// v149: the product/repo card's data (ctProd) likewise in __ctPRW (page/10 prodEarly).
// v189: the search as meant (ctMeant {q, to}: server/07 meantSwap ran it again) in __ctMEANT for the page's fix line.
// v262: the typo answer (ctFix {q, j}: server/11 fixWith) by search in __ctFIXW for the page's ready("fix"), every tab.
// v164: each video result's channel (ctCh) in __ctCHW, by address and by thumbnail (page/02 Web stacks, page/03 Videos); task 356: each picture's shape (ctAR) by thumbnail in __ctIMAR (page/07 picLoad).
// v166: results the server's reranker judged mass-produced SEO content (ctSeo, cached from an earlier look) in __ctSEOW.
// Task 226: what a result lacks of what the search insists on (ctMiss: server/11 exactFold) in __ctMISSW, this search only.
// v167 (M4): results Personalized results moved (ctPers {g: Google's place, w: why}) in __ctPERW for their menu.
// v213 (task 19): each search request's start/end, the server's ctT {e: engines ms, h: hook ms} and the answer's size in
// __ctT, for the page's speed report (page/04 spdMark). Background searches never overwrite it.
// v155: the page's own background searches carry X-CT-BG: never a new search (no clearing, no address redirect),
// and one for another query (People also ask) is not read either (its verdicts are for that question, not your results).
// v154: a search that is one whole web address (Alfred, the phone, degoog's own box) opens that page instead of
// searching it, like a browser's address bar; Images/Videos keep it as a search; degoog's own pages never redirect.
// Task 157 (⚑ 1797713370864): __ctHas(q, type, page) = this search's answer for that tab is in hand (a switch to it
// draws no placeholder, page/07 skelHeld); on an address-bar search, the placeholder the page last drew for this tab
// and window width (localStorage ct-skel4, page/07 sk0Put) is put over the page as soon as <body> exists, so it is in
// the first paint instead of ~0.5 s later when degoog's script starts the search (#ct-sk0, out of the flow; the page
// drops it once its own placeholder or a result is drawn; 15 s at most). __ctSK0 = its paint time (spd ph).
// Task 360: PRE = the page script's own asks that ride on the address alone (typo check, People also ask; a page-1 Web
// search), started here at page load; the page's identical ask (same body) gets that answer once. One list, one place.
const early = `(function(){var A=globalThis.__ctAIW||(globalThis.__ctAIW=new Map()),P=globalThis.__ctPUBW||(globalThis.__ctPUBW=new Map()),f0=window.fetch.bind(window),NL=String.fromCharCode(10);
var k=function(u){try{var x=new URL(u,location.href);return (x.host.replace(/^www\\./,"")+x.pathname.replace(/\\/$/,"")+x.search).toLowerCase()}catch(e){return String(u||"")}};
var C=new Map(),HQ=new Map(),CQ=null;var newQ=function(q){q=String(q==null?"":q).trim().toLowerCase();if(q===CQ)return;CQ=q;C.clear();HQ.clear();A.clear();globalThis.__ctMEANT=null;if(globalThis.__ctPERW)globalThis.__ctPERW.clear();if(globalThis.__ctMISSW)globalThis.__ctMISSW.clear()};
var read=function(j,m){if(j&&Array.isArray(j.results)){var H=globalThis.__ctCHW||(globalThis.__ctCHW=new Map());j.results.forEach(function(x){if(x&&(x.ctUp||x.ctSci)){var MW=globalThis.__ctMETAW||(globalThis.__ctMETAW=new Map()),mv={u:x.ctUp||0,s:x.ctSci||null};if(x.url)MW.set(k(x.url),mv);if(x.thumbnail&&x.ctUp)MW.set(x.thumbnail,mv);if(MW.size>3000)Array.from(MW.keys()).slice(0,1000).forEach(function(z){MW.delete(z)})}if(x&&x.ctCh){if(x.url)H.set(k(x.url),x.ctCh);if(x.thumbnail)H.set(x.thumbnail,x.ctCh)}if(x&&x.ctPers&&x.url&&!GO()){var Q=globalThis.__ctPERW||(globalThis.__ctPERW=new Map());Q.set(k(x.url),x.ctPers)}if(x&&x.ctSeo&&x.url){var S=globalThis.__ctSEOW||(globalThis.__ctSEOW=new Set());S.add(k(x.url));if(S.size>3000)S.delete(S.values().next().value)}if(x&&x.ctMiss&&x.url){var X=globalThis.__ctMISSW||(globalThis.__ctMISSW=new Map());X.set(k(x.url),String(x.ctMiss));if(X.size>3000)X.delete(X.keys().next().value)}});if(H.size>3000)Array.from(H.keys()).slice(0,1000).forEach(function(z){H.delete(z)})}if(j&&Array.isArray(j.results)){var I=globalThis.__ctIMGU||(globalThis.__ctIMGU=new Map()),IR=globalThis.__ctIMAR||(globalThis.__ctIMAR=new Map());j.results.forEach(function(x){if(x&&x.url&&x.thumbnail)I.set(x.thumbnail,x.url);if(x&&x.thumbnail&&x.ctAR)IR.set(x.thumbnail,x.ctAR)});if(I.size>3000)Array.from(I.keys()).slice(0,1000).forEach(function(z){I.delete(z)});if(IR.size>3000)Array.from(IR.keys()).slice(0,1000).forEach(function(z){IR.delete(z)})}if(m){if(j&&Array.isArray(j.results))j.results.forEach(function(x){if(x&&x.url&&typeof x.ctRel==="number")A.set(k(x.url),{p:x.ctRel,best:null})});return}if(j&&j.ctMeant&&j.ctMeant.q){globalThis.__ctMEANT=j.ctMeant}if(j&&j.ctFix&&j.ctFix.q&&j.ctFix.j){var X=globalThis.__ctFIXW||(globalThis.__ctFIXW=new Map());X.set(j.ctFix.q,j.ctFix.j);if(X.size>50)X.delete(X.keys().next().value)}if(j&&j.ctQs&&j.ctQs.q&&j.ctQs.j){var QW=globalThis.__ctQSW||(globalThis.__ctQSW=new Map());QW.set(j.ctQs.q,j.ctQs.j);if(QW.size>50)QW.delete(QW.keys().next().value)}if(j&&j.ctTeam&&j.ctTeam.q){var TM=globalThis.__ctTEAMW||(globalThis.__ctTEAMW=new Map());TM.set(j.ctTeam.q,j.ctTeam.label);if(TM.size>50)TM.delete(TM.keys().next().value)}if(j&&j.ctKp&&j.ctKp.n){var K=globalThis.__ctKPW||(globalThis.__ctKPW=new Map());K.set(j.ctKp.n,j.ctKp.kp);if(K.size>50)K.delete(K.keys().next().value)}if(j&&j.ctProd&&j.ctProd.n){var W=globalThis.__ctPRW||(globalThis.__ctPRW=new Map());W.set(j.ctProd.n,j.ctProd);if(W.size>50)W.delete(W.keys().next().value)}if(j&&(j.ctAi||j.ctPub)&&Array.isArray(j.results))j.results.forEach(function(x){if(!x||!x.url)return;if(typeof x.ctRel==="number")A.set(k(x.url),{p:x.ctRel,best:x.ctBest||null});if(x.ctPub)P.set(k(x.url),String(x.ctPub)+(x.ctFav?NL+String(x.ctFav):""))});if(A.size>3000)Array.from(A.keys()).slice(0,1000).forEach(function(z){A.delete(z)})};
var ev=function(n,d){return "event: "+n+NL+"data: "+JSON.stringify(d)+NL+NL};
var sse=function(t){var j=JSON.parse(t);globalThis.__ctFALL=j.ctFall||"";var rs=Array.isArray(j.results)?j.results:[];var tm=Array.isArray(j.engineTimings)?j.engineTimings:[],s="";tm.forEach(function(x){s+=ev("engine-result",{engine:x.name,timing:x,results:rs,retry:false,attempt:0})});s+=ev("results-settled",{});s+=ev("done",{totalTime:j.totalTime||0,engineTimings:tm,relatedSearches:j.relatedSearches||[],totalPages:j.totalPages,imageQuery:j.imageQuery,imageQueryError:j.imageQueryError});return new Response(s,{status:200,headers:{"Content-Type":"text/event-stream"}})};
var go=function(q,t){q=String(q||"").trim();if(/^(images|videos)$/.test(t||"")||!/^https?:\\/\\/\\S+$/i.test(q))return false;try{var x=new URL(q);if(x.host===location.host)return false;location.replace(x.href);return true}catch(e){return false}};try{var L=new URL(location.href);go(L.searchParams.get("q"),L.searchParams.get("type"))}catch(e){}
globalThis.__ctEarly=1;globalThis.__ctHas=function(q,t,p){var x=HQ.get(String(q==null?"":q).trim().toLowerCase()+"|"+(t||"web")+"|"+(p||1));return !!x&&C.has(x)};(function(){try{var L=new URL(location.href),pn=L.pathname;if(pn.charAt(pn.length-1)==="/")pn=pn.slice(0,-1);if(pn.slice(-7)!=="/search"||!L.searchParams.get("q"))return;var ty=L.searchParams.get("type")||"web",all=JSON.parse(localStorage.getItem("ct-skel4")||"{}")||{};var draw=function(){var sk=all[ty+"|"+(matchMedia("(max-width: 767px)").matches?"p":"d")+"|"+innerWidth];if(!sk||!sk.b||!sk.b.length||document.getElementById("ct-sk0"))return;var d=document.createElement("div"),dl=-(performance.now()%1600);d.id="ct-sk0";d.setAttribute("aria-hidden","true");d.style.setProperty("--ct-skd",dl+"ms");sk.b.forEach(function(a){var b=document.createElement("span");b.className="ct-skb";b.style.cssText="left:"+a[0]+"px;top:"+(a[1]+(sk.h||0))+"px;width:"+a[2]+"px;height:"+a[3]+"px;border-radius:"+a[4]+"px";d.appendChild(b)});document.body.appendChild(d);requestAnimationFrame(function(t){if(d.isConnected)globalThis.__ctSK0=t});setTimeout(function(){d.remove()},15000)};if(document.body)draw();else{var mo=new MutationObserver(function(){if(document.body){mo.disconnect();draw()}});mo.observe(document.documentElement,{childList:true})}}catch(e){}})();var J=function(t){return new Response(t,{status:200,headers:{"Content-Type":"application/json"}})},NO={"/api/uovadipasqua/client-storage":'{"bindings":[]}',"/api/uovadipasqua/match":'{"matches":[]}'},BU={},SQK="ct-sq0",E0=null,BOOT=null,PRE={};
try{BOOT=f0("/api/command",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:"!cleantitles bridge boot"}),cache:"no-store"}).then(function(r){return r.ok?r.json():null}).then(function(j){var t=document.createElement("textarea");t.innerHTML=j&&j.html||"";return JSON.parse(t.value)}).catch(function(){return null})}catch(e){}globalThis.__ctBoot=BOOT;
var e0=function(a,h){var sp=new URLSearchParams(a.search),r=null;if(sp.get("type")||sp.get("page"))return null;if(E0&&!E0.used&&E0.u===sp.toString()){E0.used=1;r=E0.t}try{sp.set("q","");if(h["x-search-sig"]||h["x-search-nonce"])localStorage.removeItem(SQK);else localStorage.setItem(SQK,sp.toString())}catch(e){}return r};
globalThis.__ctStreamSse=sse;window.fetch=function(i,o){var u=null,s=false,st=false,m=false,bd=null;try{u=new URL(typeof i==="string"?i:i instanceof URL?i.href:i.url,location.href);if(u.origin===location.origin){s=u.pathname==="/api/search";st=u.pathname==="/api/search/stream"}m=s&&/^(images|videos)$/.test(u.searchParams.get("type")||"")}catch(e){}
if(u&&u.origin===location.origin){if(u.pathname==="/api/command"&&o&&typeof o.body==="string"&&PRE[o.body]&&!PRE[o.body].used){var pr=PRE[o.body];pr.used=1;return pr.t.then(J,function(){return f0(i,o)})}if(NO[u.pathname]!=null)return Promise.resolve(J(NO[u.pathname]));if(BOOT&&!u.search&&u.pathname.indexOf("/api/")===0&&!BU[u.pathname]&&!(o&&o.method&&o.method!=="GET")){var bp=u.pathname;return BOOT.then(function(b){var t=b&&b.d&&b.d[bp];if(t==null||BU[bp])return f0(i,o);BU[bp]=1;return J(JSON.stringify(t))})}}
if(!s&&!st)return f0(i,o);if(st&&typeof i!=="string"&&!(i instanceof URL))st=false;
if(o&&o.body!=null){if(typeof o.body!=="string")st=false;else{try{bd=JSON.parse(o.body)}catch(e){st=false}}}if(st&&bd&&bd.image)st=false;
var bg=false;try{var hh=o&&o.headers;bg=!!(hh&&(typeof hh.get==="function"?hh.get("X-CT-BG"):hh["X-CT-BG"]))}catch(e){}var other=false;
if(s||st){var qq=bd&&bd.query!=null?bd.query:u.searchParams.get("q");if(bg)other=String(qq==null?"":qq).trim().toLowerCase()!==CQ;else{if(go(qq,(bd&&bd.type)||u.searchParams.get("type")))return new Promise(function(){});newQ(qq)}}
if(s){return f0(i,o).then(function(res){try{if(res.ok&&!other)res.clone().json().then(function(j){read(j,m)}).catch(function(){})}catch(e){}return res})}
if(!st)return f0(i,o);
var key=(bd?"P":"G")+u.search+"|"+(bd?o.body:""),sig=o&&o.signal,hit=C.get(key);var T0=performance.now(),TQ=CQ,HK=String(qq==null?"":qq).trim().toLowerCase()+"|"+String((bd&&bd.type)||u.searchParams.get("type")||"web")+"|"+String((bd&&bd.page)||u.searchParams.get("page")||1);
var a=new URL(u.href);a.pathname="/api/search";
var h={},oh=o&&o.headers;if(oh){if(typeof oh.forEach==="function")oh.forEach(function(v,n){h[n]=v});else Object.keys(oh).forEach(function(n){h[n]=oh[n]})}
if(hit&&!bg)globalThis.__ctT={q:TQ,t0:T0,t1:T0,hit:1};var p=hit?Promise.resolve(hit):(!bd&&!bg&&e0(a,h)||f0(a.href,bd?{method:"POST",headers:h,body:o.body,signal:sig}:{headers:h,signal:sig}).then(function(res){if(!res.ok)throw new Error("search "+res.status);return res.text()})).then(function(t){var j=JSON.parse(t);if(!j||!Array.isArray(j.results))throw new Error("search answer");read(j,false);if(!bg)globalThis.__ctT={q:TQ,t0:T0,t1:performance.now(),srv:j.ctT||null,b:t.length};if(j.results.length){C.set(key,t);HQ.set(HK,key);if(C.size>40)C.delete(C.keys().next().value)}return t});
return p.then(sse,function(e){if(sig&&sig.aborted)throw e;return f0(i,o)})};
try{var L0=new URL(location.href),pn0=L0.pathname,q0=L0.searchParams.get("q"),tp=localStorage.getItem(SQK);if(tp!=null&&q0&&!/^https?:/i.test(q0)&&pn0.slice(-7)==="/search"&&Array.from(L0.searchParams.keys()).join()==="q"){var sp1=new URLSearchParams(tp);sp1.set("q",q0);var eu=sp1.toString();E0={u:eu,used:0,t:f0(pn0.slice(0,-7)+"/api/search?"+eu).then(function(r){if(!r.ok)throw new Error("search "+r.status);return r.text()})};E0.t.catch(function(){})}}catch(e){}try{var L2=new URL(location.href),pn2=L2.pathname,q2=String(L2.searchParams.get("q")||"").trim();if(pn2.charAt(pn2.length-1)==="/")pn2=pn2.slice(0,-1);if(q2&&q2.charAt(0)!=="!"&&!/^https?:/i.test(q2)&&pn2.slice(-7)==="/search"&&Array.from(L2.searchParams.keys()).join()==="q")[["fix",{q:q2,w:1}],["qs",{q:q2}]].forEach(function(a){var b=JSON.stringify({query:"!cleantitles bridge "+a[0]+" "+new URLSearchParams(a[1])});var t=f0("/api/command",{method:"POST",headers:{"Content-Type":"application/json"},body:b,cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("pre "+r.status);return r.text()});t.catch(function(){});PRE[b]={t:t,used:0}})}catch(e){}})();
`;
// Task 147: the Result-types gallery's sample searches (files/demo.js, copied to /tmp/ct-demo.js) as a content-named
// file. Every other page pays nothing: only an address with ctdemo= loads it, written by the early listener's first
// line BEFORE the early listener itself (written again after it), so the early listener's fetch is the demo's.
let demoUrl = ""; try { demoUrl = put("demo", fs.readFileSync("/tmp/ct-demo.js", "utf8")); } catch {}
const demoGate = demoUrl ? `if(/[?&]ctdemo=/.test(location.search)&&!globalThis.__ctDemoW&&document.currentScript){globalThis.__ctDemoW=1;document.write('<script src="${demoUrl}"><\\/script><script src="'+document.currentScript.src+'"><\\/script>')}else ` : "";
const earlyUrl = put("early", demoGate + early);
const eTag = `<script src="${earlyUrl}" id="ct-early"></script>`;
const eRe = /<script src="\/public\/ct\/early\.[0-9a-f]+\.js" id="ct-early"><\/script>/;
h = eRe.test(h) ? h.replace(eRe, () => eTag) : h.replace(/<head[^>]*>/, (m) => `${m}\n${eTag}`);
const pre = `<link rel="modulepreload" href="${ctUrl}" id="ct-pre">`;
const preRe = /<link rel="modulepreload" href="\/public\/ct\/ct\.[0-9a-f]+\.js" id="ct-pre">/;
h = preRe.test(h) ? h.replace(preRe, () => pre) : h.replace("</head>", () => `${pre}\n</head>`);
// v335 (task 79, speed): degoog put the whole custom.css (148 KB) inline into every page it sends, uncompressed. It is
// now a content-named file linked at the very place degoog's <style> went (__CUSTOM_CSS__: same order among the
// stylesheets, so the same cascade; a stylesheet link in <head> holds the first paint like the <style> did), cached
// by the browser. Same text (degoog's own tag only escapes "</", which custom.css never has). The no-JS and Settings
// pages keep degoog's inline copy (setcss.js still saves it). No cache rule (degoog changed): stays inline.
const cssTag = (u) => `<link rel="stylesheet" href="${u}" id="ct-css">`;
const cssRe = /<link rel="stylesheet" href="\/public\/ct\/css\.[0-9a-f]+\.css" id="ct-css">/;
let css = null; try { css = fs.readFileSync("/tmp/ct.css", "utf8").trim(); } catch {}
if (pubCache && css && !css.includes("</") && (cssRe.test(h) || h.split("__CUSTOM_CSS__").length === 2)) {
  const cssUrl = put("css", css, "css");
  h = cssRe.test(h) ? h.replace(cssRe, () => cssTag(cssUrl)) : h.replace("__CUSTOM_CSS__", () => cssTag(cssUrl));
  console.log(`custom CSS: ${cssUrl} (${css.length} chars, cached by the browser)`);
} else if (cssRe.test(h)) { h = h.replace(cssRe, "__CUSTOM_CSS__"); console.log("custom CSS: inline (degoog's own tag)"); }
else console.log("custom CSS: inline (degoog's own tag)");
fs.writeFileSync(f, h);
console.log(`public suffix list: ${pslUrl} (${psl.length} chars)`);
console.log(`page script: ${ctUrl} (${code.length} chars, cached by the browser)`);
// Settings page (v206, NEXT task 12). (1) "Last checked" in Settings > General > About stayed at the day the browser
// last finished degoog's own check (12/2 on Alex's Mac, 2026-12-07): degoog runs it only at the END of the General
// tab's setup chain (theme, region, sync... each awaited), so any step that stalls or fails, or a settings tab left open
// or restored from the back/forward cache, skips it. This small script does the same check by itself (degoog's route,
// its localStorage keys, its hourly interval) on load, on back/forward restore and when the tab comes back into view;
// the date changes only when the check really answered. (2) No keyboard shortcuts (Alex: none in degoog): degoog gets
// no shortcut config (window.__DEGOOG_SHORTCUTS__ = null, so its initShortcuts registers nothing: built-in "/" and any
// plugin's) and Settings no longer lists the Shortcuts tab. Idempotent; when degoog's code changes nothing is patched.
try {
  const sf = "/app/src/public/settings.html";
  let s = fs.readFileSync(sf, "utf8");
  const js = `(function(){var H=36e5,K="last-update-check",V="last-update-check-version",busy=false;
var num=function(v){var m=/(\\d+)\\.(\\d+)\\.(\\d+)/.exec(v||"");return m?[+m[1],+m[2],+m[3]]:null};
var newer=function(a,b){a=num(a);b=num(b);if(!a||!b)return false;for(var i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i]}return false};
var run=function(n){var el=document.getElementById("settings-update-check-lastchecked");if(!el){if(n<40)setTimeout(function(){run(n+1)},250);return}
var last=0;try{last=Date.parse(localStorage.getItem(K)||"")||0}catch(e){}
if(Date.now()-last<=H){el.textContent=new Date(last).toLocaleDateString();return}
if(busy)return;busy=true;var h={};try{var t=sessionStorage.getItem("degoog-settings-token");if(t)h["x-settings-token"]=t}catch(e){}
fetch("/api/settings/update-check",{headers:h}).then(function(r){return r.ok?r.json():null}).then(function(j){if(!j)return;var now=new Date();
try{localStorage.setItem(K,now.toUTCString())}catch(e){}el.textContent=now.toLocaleDateString();var nv=j.newest;if(!nv||nv==="Unknown")return;
try{localStorage.setItem(V,nv)}catch(e){}var ne=document.getElementById("settings-update-check-newestversion");if(ne)ne.textContent=nv;
var row=el.closest(".setting-row,.settings-row")||el.parentNode&&el.parentNode.parentNode,cur=row&&row.textContent,na=document.getElementById("settings-update-check-newversionavailable");
if(na&&cur)na.hidden=!newer(nv,(/(\\d+\\.\\d+\\.\\d+)/.exec(cur)||[])[1])}).catch(function(){}).then(function(){busy=false})};
run(0);addEventListener("pageshow",function(e){if(e.persisted)run(0)});document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")run(0)})})();
`;
  const url = put("settings", js);
  const tag = `<script src="${url}" id="ct-settings"></script>`;
  const re = /<script src="\/public\/ct\/settings\.[0-9a-f]+\.js" id="ct-settings"><\/script>/;
  if (re.test(s)) s = s.replace(re, () => tag);
  else if (s.includes("</body>")) s = s.replace("</body>", () => `${tag}\n</body>`);
  fs.writeFileSync(sf, s); console.log(`settings update check: ${re.test(s) ? url : "not placed"}`);
} catch (e) { console.log(`settings update check: not placed (${e.message})`); }
try {
  const rf = "/app/src/server/routes/pages/render.tsx";
  let s = fs.readFileSync(rf, "utf8");
  const a = 'windowGlobalScript("__DEGOOG_SHORTCUTS__", shortcutsConfig)', b = 'windowGlobalScript("__DEGOOG_SHORTCUTS__", null)';
  if (s.includes(b)) console.log("shortcuts off: in place");
  else if (s.split(a).length === 2) { fs.writeFileSync(rf, s.replace(a, () => b)); console.log("shortcuts off: patched"); }
  else console.log("shortcuts off: degoog's code changed, not patched");
  const tf = "/app/src/shared/settings-tabs.ts";
  let t = fs.readFileSync(tf, "utf8");
  const nav = /\n[ \t]*\{ id: "shortcuts", icon: "[^"]*" \},/;
  if (nav.test(t)) { fs.writeFileSync(tf, t.replace(nav, "")); console.log("shortcuts tab: hidden"); }
  else console.log(t.includes('id: "shortcuts"') ? "shortcuts tab: degoog's code changed, not hidden" : "shortcuts tab: hidden already");
} catch (e) { console.log(`shortcuts off: not patched (${e.message})`); }
// Results hook: degoog's search step hands each search's results to clean-titles before sending them (the answer AI
// scores relevance and picks the featured snippet on the server, so nothing moves on the phone). Idempotent; when
// degoog's code doesn't match (an update changed it), nothing is patched and the page keeps its word rules.
try {
  const sf = "/app/src/server/routes/search/search-routes.ts";
  let s = fs.readFileSync(sf, "utf8");
  // v127: the hook also gets handleSearch, so a search that came back empty because engines timed out is run again
  // once (an older 3-argument hook line is upgraded in place)
  const old = /(__ctResults\?\.\(result, query, (\w+))\)/g;
  if (s.includes("__ctResults")) {
    let u = 0;
    s = s.replace(old, (m, a1, p) => { if (m.includes("handleSearch")) return m; u++; return `${a1}, handleSearch)`; });
    if (u) { fs.writeFileSync(sf, s); console.log(`results hook: upgraded ${u}`); } else console.log("results hook: in place");
  } else {
    let n = 0;
    s = s.replace(/(const result = await handleSearch\(\{ query, \.\.\.(\w+) \}\);)/g, (m, all, p) => { n++; return `${all}\n    try { await (globalThis as any).__ctResults?.(result, query, ${p}, handleSearch); } catch {}`; });
    if (n) { fs.writeFileSync(sf, s); console.log(`results hook: patched ${n} search routes`); }
    else console.log("results hook: degoog's search route changed, not patched");
  }
} catch (e) { console.log(`results hook: not patched (${e.message})`); }
// v232 (SPEC.md Meanings): a pre-search hook, so the name's Wikidata lookup (the meanings row the results wait
// for) runs during the engine wait (server/11 __ctPre). Idempotent; degoog's code changed = not patched (the lookup
// then starts with the results hook, as before).
try {
  const sf = "/app/src/server/routes/search/search-routes.ts";
  let s = fs.readFileSync(sf, "utf8");
  if (s.includes("__ctPre")) console.log("pre-search hook: in place");
  else {
    let n = 0;
    s = s.replace(/(const result = await handleSearch\(\{ query, \.\.\.(\w+) \}\);)/g, (m, all, p) => { n++; return `try { (globalThis as any).__ctPre?.(query, ${p}); } catch {}\n    ${all}`; });
    if (n) { fs.writeFileSync(sf, s); console.log(`pre-search hook: patched ${n} search routes`); }
    else console.log("pre-search hook: degoog's search route changed, not patched");
  }
} catch (e) { console.log(`pre-search hook: not patched (${e.message})`); }
// v247 (task 56): the engines of Images/Videos/News are asked the search with the default meaning pill's words
// (server/11 __ctQ, "something" -> "something Beatles song"). Idempotent; degoog's code changed = not patched (the
// search then stays plain on those tabs).
try {
  const sf = "/app/src/server/routes/search/search-routes.ts";
  let s = fs.readFileSync(sf, "utf8");
  if (s.includes("__ctQ")) console.log("meaning query hook: in place");
  else {
    let n = 0;
    s = s.replace(/const result = await handleSearch\(\{ query, (\.\.\.\w+) \}\);/g, (m, p) => { n++; return `const result = await handleSearch({ query: (globalThis as any).__ctQ?.(query, ${p.slice(3)}) ?? query, ${p} });`; });
    if (n) { fs.writeFileSync(sf, s); console.log(`meaning query hook: patched ${n} search routes`); }
    else console.log("meaning query hook: degoog's search route changed, not patched");
  }
} catch (e) { console.log(`meaning query hook: not patched (${e.message})`); }
// v243 (task 40): degoog's image proxy asks the plugin first (server/17 __ctImg): an Images thumbnail already on the
// PC's disk, or on its way there, is served from it; null or any error = degoog's own fetch. Idempotent; degoog's
// code changed = not patched (thumbnails then load as before).
try {
  const pf = "/app/src/server/routes/proxy.ts";
  let s = fs.readFileSync(pf, "utf8");
  const a = `  if (!sig || !verifyProxyUrl(url, sig)) {\n    return c.body("Invalid or missing signature", 403);\n  }\n`;
  if (s.includes("__ctImg")) console.log("thumbnail cache: in place");
  else if (s.split(a).length === 2 && s.includes("SANDBOXED_IMAGE_CSP")) {
    s = s.replace(a, () => `${a}  try { const ct = await (globalThis as any).__ctImg?.(url); if (ct && ct.data) return c.body(ct.data, 200, { "Content-Type": ct.type, "Cache-Control": "public, max-age=604800", "X-Content-Type-Options": "nosniff", [CSP_HEADER]: SANDBOXED_IMAGE_CSP }); } catch {}\n`);
    fs.writeFileSync(pf, s); console.log("thumbnail cache: patched");
  } else console.log("thumbnail cache: degoog's proxy changed, not patched");
} catch (e) { console.log(`thumbnail cache: not patched (${e.message})`); }
// Google's order (v153): degoog's merge adds 10..1 per engine plus 5 for every extra engine that has a result, so two
// engines agreeing on a so-so page beat Google's (Startpage's) top explainer. Each merged result now carries where
// every engine put it (ctPos) and its score before site rules (ctBase); the results hook (server/11 googleLead) puts
// Google's order first. Idempotent; when degoog's merge code changes nothing is patched and degoog's order stays.
try {
  const sf = "/app/src/server/search/scoring.ts";
  let s = fs.readFileSync(sf, "utf8");
  if (s.includes("ctPos")) console.log("google order: in place");
  else {
    const a = "existing.score += positionScore + 5;", b = "score: positionScore,", c = "scored.sort(compareScored);";
    if ([a, b, c].every((x) => s.split(x).length === 2)) {
      s = s.replace(a, () => `${a} { const ctP = ((existing as any).ctPos ||= {}); if (!(r.source in ctP)) ctP[r.source] = i; }`)
        .replace(b, () => `${b} ...({ ctPos: { [r.source]: i } } as any),`)
        .replace(c, () => `for (const x of scored) (x as any).ctBase = x.score; ${c}`);
      fs.writeFileSync(sf, s); console.log("google order: patched");
    } else console.log("google order: degoog's merge changed, not patched");
  }
} catch (e) { console.log(`google order: not patched (${e.message})`); }
// Engine hedge (task 69, Alex 2026-12-10: a page never depends on which engine answered in time): every engine of a
// search is asked through the plugin's hedge (server/19 __ctHedge: a second try in parallel at 60% of the engine's
// timeout, a quick transient failure retried once, the first good answer wins, never a longer wait than before), and
// a transient failure (timeout / network / parse error) is no longer kept in degoog's engine cache (it was served for
// 2 min as "this engine had nothing"). Blocks, captchas and rate limits are still kept. Idempotent; when degoog's code
// changes nothing is patched and degoog asks each engine once, as before.
try {
  const xf = "/app/src/server/search/index.ts";
  let s = fs.readFileSync(xf, "utf8");
  // task r20261231: the hedge also gets the engine's id (a refusing engine rests, server/19); an older patch is upgraded
  const oldH = "return h ? h(run, getEngineTimeout(a[0]).catch(() => null)) : run(false);", newH = "return h ? h(run, getEngineTimeout(a[0]).catch(() => null), 0.6, String(a[0] || '')) : run(false);";
  if (s.includes("__ctSSE") && s.includes(oldH)) { s = s.replace(oldH, newH); fs.writeFileSync(xf, s); console.log("engine hedge: engine id added"); }
  else if (s.includes("__ctSSE")) console.log("engine hedge: in place");
  else {
    const call = /rawActiveEngines\.map\(\(\{ id, input \}\) =>(\s*)searchSingleEngine\(/g, def = "export const search = async (";
    const keep = /\n(\s*)await _keepRun\(key, \{ \.\.\.run, \.\.\.\(await boxScore\(engineContext\)\) \}\);/g;
    if ((s.match(call) || []).length === 1 && s.split(def).length === 2 && (s.match(keep) || []).length === 1 && s.includes("getEngineTimeout")) {
      s = s.replace(call, (m, ws) => `rawActiveEngines.map(({ id, input }) =>${ws}__ctSSE(`)
        .replace(def, () => `const __ctSSE = (...a: any[]): ReturnType<typeof searchSingleEngine> => { const h = (globalThis as any).__ctHedge; const run = (fresh: boolean) => (searchSingleEngine as any)(...a.slice(0, 10), ...a.slice(10, 11).map((o: any) => (fresh ? { ...(o || {}), forceFresh: true } : o))); return h ? h(run, getEngineTimeout(a[0]).catch(() => null), 0.6, String(a[0] || '')) : run(false); };
${def}`)
        .replace(keep, (m, ws) => `\n${ws}if (!/^(timeout|network|parse_error)$/.test(String(run.timing.status))) await _keepRun(key, { ...run, ...(await boxScore(engineContext)) }); else await boxScore(engineContext);`);
      fs.writeFileSync(xf, s); console.log("engine hedge: patched");
    } else console.log("engine hedge: degoog's search changed, not patched");
  }
} catch (e) { console.log(`engine hedge: not patched (${e.message})`); }
// Startpage's Anubis gate (v178): Startpage serves a proof-of-work at difficulty 5; degoog refuses anything above 4
// (DEFAULT_MAX_DIFFICULTY), so 14 of 49 Startpage asks came back empty and Google's order led only 40 of 98 searches
// (feed 2026-12-04). Measured: difficulty 5 = 0.34-1.16 s per solve in Bun (median ~0.5 s), inside the 2 s engine
// timeout and solved once per hour (degoog keeps the pass cookie 1 h); 6 would be ~16x that (~8 s), past the timeout,
// so the limit becomes 5. DEGOOG_ANUBIS_MAX_DIFFICULTY, when you set it, still wins. Idempotent.
try {
  const af = "/app/src/server/utils/net/challenges/anubis.ts";
  let s = fs.readFileSync(af, "utf8");
  if (s.includes("const DEFAULT_MAX_DIFFICULTY = 5;")) console.log("anubis limit: in place");
  else if (s.split("const DEFAULT_MAX_DIFFICULTY = 4;").length === 2) { s = s.replace("const DEFAULT_MAX_DIFFICULTY = 4;", "const DEFAULT_MAX_DIFFICULTY = 5;"); fs.writeFileSync(af, s); console.log("anubis limit: patched to 5"); }
  else console.log("anubis limit: degoog's code changed, not patched");
} catch (e) { console.log(`anubis limit: not patched (${e.message})`); }
// Task 292: degoog crashed (uncaught "EPIPE: broken pipe, write", exit 1) about 44 s after every restart, right after
// "Youtube Noapi failed after ~11 s status=timeout". degoog's searx runner (compatibility-layer/rpc.ts) writes a page it
// fetched for the Python runner into its stdin; a big page doesn't fit the pipe, so Bun's write/flush return a promise,
// the engine's timeout kills the runner, and that promise rejects with EPIPE with nobody listening = the whole server
// dies. Each write/flush/end on that pipe now ignores EPIPE only (the runner is gone; runBridge already reports the
// engine's failure); any other error still surfaces as before. Idempotent; degoog's code changed = not patched.
try {
  const rf = "/app/src/server/extensions/compatibility-layer/rpc.ts";
  let s = fs.readFileSync(rf, "utf8");
  const call = /^(\s*)((?:proc\.)?stdin\.(?:write|flush|end)\((?:`[^`]*`)?\));$/gm, def = "const RUNNER_TIMEOUT_MS";
  if (s.includes("__ctPipe")) console.log("runner pipe: in place");
  else if ((s.match(call) || []).length === 5 && s.split(def).length === 2) {
    s = s.replace(call, (m, ws, c) => `${ws}__ctPipe(${c});`)
      .replace(def, () => `const __ctPipe = (p: unknown): void => { if (p && typeof (p as any).then === "function") (p as Promise<unknown>).catch((e: any) => { if (e?.code !== "EPIPE") throw e; }); };\n${def}`);
    fs.writeFileSync(rf, s); console.log("runner pipe: patched");
  } else console.log("runner pipe: degoog's code changed, not patched");
} catch (e) { console.log(`runner pipe: not patched (${e.message})`); }
// v249 (task 55): Images on a phone are 2 columns (degoog's own steps start at 3 columns up to 800 px). The client bundle
// is built, so its column steps are patched in place; page/07-layout.js's loading tiles count the same 2 up to 520 px.
// Idempotent; if degoog's bundle changed the phone keeps its 3 columns (the loading tiles read the real count there).
try {
  const bf = "/app/src/public/app.js";
  let s = fs.readFileSync(bf, "utf8");
  const a = "{upTo:800,columns:3}", b = "{upTo:520,columns:2},{upTo:800,columns:3}";
  if (s.includes(b)) console.log("image columns: in place");
  else if (s.split(a).length === 2) { fs.writeFileSync(bf, s.replace(a, b)); console.log("image columns: patched (2 up to 520 px)"); }
  else console.log("image columns: degoog's code changed, not patched");
  // Task 304: the count itself comes from the grid's own CSS (custom.css --ct-cols, the rules the loading tiles show
  // their columns by), so pictures and tiles can't differ; the steps above stay degoog's fallback outside the list
  s = fs.readFileSync(bf, "utf8");
  const cnt = /(=e=>\{let t=e\.clientWidth\|\|window\.innerWidth;)(return [\w$]+\.find\(n=>t<=n\.upTo\)\?\.columns\?\?[\w$]+\})/;
  const colsFromCss = (src) => src.replace(cnt, (m, a, b) => `${a}let __ctCols=parseInt(getComputedStyle(e).getPropertyValue("--ct-cols"),10);if(__ctCols>0)return __ctCols;${b}`);
  if (s.includes("__ctCols")) console.log("image column source: in place");
  else if ((s.match(new RegExp(cnt.source, "g")) || []).length === 1) {
    fs.writeFileSync(bf, colsFromCss(s));
    console.log("image column source: patched (the grid's CSS)");
  } else console.log("image column source: degoog's code changed, not patched");
} catch (e) { console.log(`image columns: not patched (${e.message})`); }
