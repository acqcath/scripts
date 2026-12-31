# Walks every page at every size and lists what the drawn page does wrong, worst first. Setup: setup.sh. usage: walk.py [page-part] [width]
import sys,time,json,collections; sys.path.insert(0,'/tmp/mt'); import mock; from mock import *
SLOW=.6
PAGES=['/','/search/red%20panda','/channel/UC'+'a'*22,'/playlist/PLtest0000000000000000000000000000','/subscriptions','/subscriptions/manage','/history','/playlists','/hashtag/panda','/watch/abcdefghijk','/watch/nocap000001','/embed/abcdefghijk','/search/nothing','/watch/fail0000001','/search/broken']
SIZES=[(375,760),(768,1000),(1280,800),(1366,650),(1920,1000),(2560,1300)]; EMB=[(560,315),(340,191),(1280,720)]
REC=r"""window.S=[];window.CLS=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>!e.hadRecentInput&&CLS.push([+e.value.toFixed(3),Math.round(e.startTime),e.sources.slice(0,3).map(s=>(s.node?.className||s.node?.localName||'?')+'').join('/').slice(0,90)]))).observe({type:'layout-shift',buffered:true});
(function f(){const m=document.querySelector('main.root')||document.body;if(m){const v=e=>{const r=e.getBoundingClientRect();return r.width>4&&r.height>4&&r.top<innerHeight&&r.bottom>0&&getComputedStyle(e).visibility!='hidden'};const n=q=>[...m.querySelectorAll(q)].filter(v).length;
const k=[document.querySelector('nav.top,#top-content')?'frame':'',n('.skeleton')?'skeleton':'',n('progress.circle')?'spinner':'',n('video')?'player':'',n('article img, .thumbnail img')?'cards':'',n('h1,h2,h3,h4,h5,h6')?'title':'',n('.comments,.comment')?'comments':'',/\w{4}/.test(m.innerText||'')?'text':''].filter(Boolean).join('+')||'EMPTY';if(S.at(-1)?.[1]!==k)S.push([Math.round(performance.now()),k])}requestAnimationFrame(f)})();"""
LATE='{const f=window.fetch;window.fetch=async function(u){if(String(u?.url||u).includes("/api/v1/"))await new Promise(r=>setTimeout(r,%d));return f.apply(window,arguments)}}'%int(SLOW*1000)
LOOK=r"""(()=>{const out=[],vis=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>1&&r.height>1&&c.visibility!='hidden'&&+c.opacity>.05&&e.checkVisibility?.({opacityProperty:true,visibilityProperty:true})},nm=e=>(e.localName+'.'+(e.className?.baseVal??e.className??'')).slice(0,50)+' "'+(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,30).replace(/\n/g,'|')+'"';
const root=document.scrollingElement,m=document.querySelector('main.root')||document.body;
if(root.scrollWidth>innerWidth+1)out.push(['sideways scroll',root.scrollWidth-innerWidth]); if(m.scrollWidth>m.clientWidth+1)out.push(['sideways scroll in main',m.scrollWidth-m.clientWidth]);
const all=[...document.body.querySelectorAll('*')].filter(e=>!e.closest('dialog:not([open])')&&vis(e));
for(const e of all){const r=e.getBoundingClientRect(),c=getComputedStyle(e),own=[...e.childNodes].some(n=>n.nodeType==3&&n.data.trim());
 if(own&&r.right>innerWidth+1&&r.left<innerWidth&&!e.closest('.shaka-text-container'))out.push(['off the right edge',nm(e),Math.round(r.right-innerWidth)]);
 if(own&&e.localName!='i'&&e.scrollWidth>e.clientWidth+1&&c.overflowX!='visible'&&!/title|name/.test(e.className))out.push(['text cut',nm(e),e.scrollWidth-e.clientWidth]);
 if(own&&e.localName!='i'&&parseFloat(c.fontSize)<12)out.push(['tiny text',nm(e),c.fontSize]);
 if(e.matches('button,a[href],input,select,[role=button],[tabindex="0"]:not(main)')&&(r.width<24||r.height<24)&&r.height>1&&!(e.localName=='a'&&c.display=='inline'&&e.parentElement.innerText.trim()!=e.innerText.trim()))out.push(['small target',nm(e),Math.round(r.width)+'x'+Math.round(r.height)]);
 if(e.matches('button,a[href],[role=button]')&&!(e.innerText||'').trim()&&!e.getAttribute('aria-label')&&!e.title&&!e.querySelector('img[alt]:not([alt=""]),[aria-label]'))out.push(['no name',nm(e)]);
 if(e.localName=='img'&&e.complete&&!e.naturalWidth)out.push(['broken picture',(e.currentSrc||e.src).slice(0,60)]);
 if(own&&/undefined|NaN|\[object|null\b|\{\{/.test([...e.childNodes].filter(n=>n.nodeType==3).map(n=>n.data).join('')))out.push(['junk words',nm(e)]);}
// two clickable things on top of each other
const T=all.filter(e=>e.matches('button,a[href],[role=button],.clean-wheel')&&!e.closest('nav.bottom')).slice(0,400);for(let i=0;i<T.length;i++)for(let j=i+1;j<T.length;j++){const a=T[i],b=T[j];if(a.contains(b)||b.contains(a))continue;const p=a.getBoundingClientRect(),q=b.getBoundingClientRect(),w=Math.min(p.right,q.right)-Math.max(p.left,q.left),h=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(w>3&&h>3&&!(a.closest('.thumbnail')||b.closest('.thumbnail')))out.push(['overlap',nm(a),nm(b),Math.round(w)+'x'+Math.round(h)])}
// empty stretches in the column, over 48 px, that are inside the first two screens
const B=all.filter(e=>m.contains(e)&&([...e.childNodes].some(n=>n.nodeType==3&&n.data.trim())||e.matches('img,video,button,input,.skeleton,progress'))).map(e=>e.getBoundingClientRect()).filter(r=>r.height<innerHeight*1.5).map(r=>[r.top,r.bottom]).sort((a,b)=>a[0]-b[0]);let end=null;for(const [t,b] of B){if(end!==null&&t-end>48&&t<innerHeight*2&&end>-50)out.push(['empty stretch',Math.round(t-end)+' px at y '+Math.round(end)]);end=Math.max(end??b,b)}
return {out,title:document.title,fs:[...new Set(all.filter(e=>e.localName!='i'&&[...e.childNodes].some(n=>n.nodeType==3&&n.data.trim())).map(e=>getComputedStyle(e).fontSize))]}})()"""
if __name__=='__main__':
    part=sys.argv[1] if len(sys.argv)>1 else ''; only=int(sys.argv[2]) if len(sys.argv)>2 else 0; H=collections.OrderedDict()
    with sync_playwright() as p:
        for w,h in SIZES+EMB:
            if only and w!=only: continue
            b,g=start(p,w,h,**(dict(is_mobile=True,has_touch=True) if w==375 else {})); g.add_init_script(REC+LATE)
            for u in PAGES:
                if part not in u or (u.startswith('/embed')!=((w,h) in EMB)): continue
                g.err.clear(); g.goto('http://127.0.0.1:3011'+u); g.wait_for_timeout(5000 if 'watch' in u or 'embed' in u else 3000)
                r=g.evaluate(LOOK); S=g.evaluate('S'); C=g.evaluate('CLS'); g.screenshot(path=f"/tmp/mt/shots/{u.strip('/').replace('/','_')[:20] or 'home'}_{w}.png")
                for o in r['out']+[['moved']+c for c in C if c[0]>.005]+[['error',e[:140]] for e in dict.fromkeys(g.err) if 'Sponsor' not in e and 'ERR_FAILED' not in e]:
                    H.setdefault((o[0],str(o[1]) if o[0]!='moved' else str(o[3])),[]).append((u[:16],w,o[2:] if o[0]!='moved' else o[1:3]))
                print(u[:18],w,' > '.join(f'{t}:{k}' for t,k in S),'| fonts',len(r['fs']),'|',r['title'][:40],flush=True)
            b.close()
    print('\n== by kind'); 
    for (k,n),v in sorted(H.items(),key=lambda x:(x[0][0],-len(x[1]))): print(k,'|',n,'|',len(v),'x',v[0])
