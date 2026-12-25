// ----- server/22-demo.js: Result-types gallery page (task 147; Alex 2026-12-19: "show them to me and let's tinker") -----
// Settings > Result types links here. Every kind the Web tab can draw, each twice: live inside a results page, and
// alone on a blank page at the same size and styling. Both are degoog's real search page with made-up results
// (/search?ctdemo=<kind>, files/demo.js answers the searches and the plugin's calls), framed here; "Open" shows one
// full screen. GALLERY's keys are demo.js's sample packs (test/gallery.test.js keeps the two lists the same).
export const GALLERY = [
  ["fold", "Results with the 'N more from site' line"], ["sitelinks", "Sitelinks"], ["site", "More from site box"],
  ["forum", "Discussions and forums"], ["video", "Videos box"], ["images", "Images row"], ["news", "Top stories"],
  ["paper", "Research papers"], ["ai", "AI answer box"], ["shape", "Shaped answer (steps)"],
  ["glance", "At a glance: Wikipedia card"], ["product", "At a glance: product card"], ["weather", "Weather card"],
  ["stock", "Stock card"], ["dict", "Dictionary card"], ["convert", "Converter card"],
];
// Same colours as degoog (Catppuccin Mocha, custom.css top block) and the Browser history page (server/10-hist)
export const galleryPage = () => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Result types</title>
<style>:root{color-scheme:dark;--fg:#cdd6f4;--mut:#a6adc8;--bg:#1e1e2e;--bg2:#181825;--line:#3a4160;--acc:#89b4fa}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}
header{max-width:1320px;margin:0 auto;padding:20px 16px 8px}h1{font-size:20px;margin:0 0 4px}p{color:var(--mut);margin:0 0 12px}
nav{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px}nav a,.b{font:inherit;font-size:13px;padding:4px 12px;border-radius:999px;border:1px solid var(--line);background:none;color:var(--acc);text-decoration:none;cursor:pointer}
.b[aria-pressed=true]{background:var(--acc);color:var(--bg);border-color:var(--acc)}.bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px}
section{max-width:1320px;margin:0 auto;padding:20px 16px 8px;scroll-margin-top:8px}h2{font-size:17px;margin:0 0 10px;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
.views{display:grid;gap:14px;grid-template-columns:1fr}.v{min-width:0}.vh{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--mut);margin-bottom:6px}
.vh a{color:var(--acc);text-decoration:none}.fr{border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--bg2);margin:0 auto;max-width:100%}
iframe{display:block;width:100%;border:0;background:var(--bg)}.pg iframe{height:720px}.al iframe{height:200px}
body.phone .fr{width:390px}</style></head><body>
<header><h1>Result types</h1><p>Every kind of result the Web tab can draw, with made-up results: first inside a results page, then alone on a blank page at the same size. It is degoog's real page and code, so what you see here is what a search shows. Nothing here is searched or kept.</p>
<div class="bar"><button class="b" id="w" aria-pressed="false">Phone width</button></div>
<nav>${GALLERY.map(([k, l]) => `<a href="#${k}">${l}</a>`).join("")}</nav></header>
${GALLERY.map(([k, l]) => `<section id="${k}"><h2>${l}</h2><div class="views">
<div class="v pg"><div class="vh"><span>In a results page</span><a href="/search?ctdemo=${k}" target="_blank" rel="noopener">Open ↗</a></div><div class="fr"><iframe loading="lazy" title="${l}: in a results page" src="/search?ctdemo=${k}"></iframe></div></div>
<div class="v al"><div class="vh"><span>Alone</span><a href="/search?ctdemo=${k}&amp;ctalone=1" target="_blank" rel="noopener">Open ↗</a></div><div class="fr"><iframe loading="lazy" title="${l}: alone" src="/search?ctdemo=${k}&amp;ctalone=1"></iframe></div></div>
</div></section>`).join("\n")}
<script>
// The alone view is as tall as what it shows (same origin, so its height is readable)
setInterval(()=>{for(const f of document.querySelectorAll(".al iframe")){try{const d=f.contentDocument;if(!d||!d.body)continue;const fn=f.contentWindow.__ctDemoH;if(!fn)continue;const h=Math.max(80,Math.min(2400,fn()));if(Math.abs(h-f.offsetHeight)>4)f.style.height=h+"px"}catch(e){}}},700);
const w=document.getElementById("w");let ph=false;try{ph=localStorage.getItem("ct-gallery-phone")==="1"}catch(e){}
const set=()=>{document.body.classList.toggle("phone",ph);w.setAttribute("aria-pressed",String(ph))};set();
w.onclick=()=>{ph=!ph;try{localStorage.setItem("ct-gallery-phone",ph?"1":"0")}catch(e){}set()};
</script></body></html>`;
