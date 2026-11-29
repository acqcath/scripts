const fs = require("fs");
const crypto = require("crypto");
const f = "/app/src/public/themes/degoog-theme/layout.html";
let h = fs.readFileSync(f, "utf8");
const code = fs.readFileSync("/tmp/ct.js", "utf8");
const dir = "/app/src/public/ct";
fs.mkdirSync(dir, { recursive: true });
// Static files degoog serves with a 1-year immutable cache (/public/*.js), named by their content so a new version
// gets a new name. degoog doesn't compress pages, so these used to cost ~280 KB on every page load (the page script
// was inlined, 208 KB): as files the browser downloads them once and keeps them (and their compiled code).
const put = (name, body) => {
  const hash = crypto.createHash("sha256").update(body).digest("hex").slice(0, 12);
  for (const old of fs.readdirSync(dir)) if (new RegExp(`^${name}\\.[0-9a-f]+\\.js$`).test(old) && old !== `${name}.${hash}.js`) fs.rmSync(`${dir}/${old}`);
  fs.writeFileSync(`${dir}/${name}.${hash}.js`, body);
  return `/public/ct/${name}.${hash}.js`;
};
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
const early = `(function(){var A=globalThis.__ctAIW||(globalThis.__ctAIW=new Map()),P=globalThis.__ctPUBW||(globalThis.__ctPUBW=new Map()),f0=window.fetch.bind(window);
var k=function(u){try{var x=new URL(u,location.href);return (x.host.replace(/^www\\./,"")+x.pathname.replace(/\\/$/,"")+x.search).toLowerCase()}catch(e){return String(u||"")}};
globalThis.__ctEarly=1;window.fetch=function(i,o){var s=false;try{var u=new URL(typeof i==="string"?i:i instanceof URL?i.href:i.url,location.href);s=u.origin===location.origin&&u.pathname==="/api/search";var m=s&&/^(images|videos)$/.test(u.searchParams.get("type")||"")}catch(e){}
var r=f0(i,o);if(!s)return r;return r.then(function(res){try{if(res.ok)res.clone().json().then(function(j){if(m){var I=globalThis.__ctIMGU||(globalThis.__ctIMGU=new Map());if(j&&Array.isArray(j.results))j.results.forEach(function(x){if(x&&x.url&&x.thumbnail)I.set(x.thumbnail,x.url)});if(I.size>3000)Array.from(I.keys()).slice(0,1000).forEach(function(z){I.delete(z)});return}if(j&&(j.ctAi||j.ctPub)&&Array.isArray(j.results))j.results.forEach(function(x){if(!x||!x.url)return;if(typeof x.ctRel==="number")A.set(k(x.url),{p:x.ctRel,best:x.ctBest||null});if(x.ctPub)P.set(k(x.url),String(x.ctPub)+(x.ctFav?"\\n"+String(x.ctFav):""))});if(A.size>3000)Array.from(A.keys()).slice(0,1000).forEach(function(z){A.delete(z)})}).catch(function(){})}catch(e){}return res})}})();
`;
const earlyUrl = put("early", early);
const eTag = `<script src="${earlyUrl}" id="ct-early"></script>`;
const eRe = /<script src="\/public\/ct\/early\.[0-9a-f]+\.js" id="ct-early"><\/script>/;
h = eRe.test(h) ? h.replace(eRe, () => eTag) : h.replace(/<head[^>]*>/, (m) => `${m}\n${eTag}`);
const pre = `<link rel="modulepreload" href="${ctUrl}" id="ct-pre">`;
const preRe = /<link rel="modulepreload" href="\/public\/ct\/ct\.[0-9a-f]+\.js" id="ct-pre">/;
h = preRe.test(h) ? h.replace(preRe, () => pre) : h.replace("</head>", () => `${pre}\n</head>`);
fs.writeFileSync(f, h);
console.log(`public suffix list: ${pslUrl} (${psl.length} chars)`);
console.log(`page script: ${ctUrl} (${code.length} chars, cached by the browser)`);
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
