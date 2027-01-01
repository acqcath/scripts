# Lists and pages stand still when they appear. Setup: setup.sh.
import sys; sys.path.insert(0,'/tmp/mt'); from mock import *
with sync_playwright() as p:
    b,g=start(p); g.add_init_script("window.X=new Set;(function f(){const e=document.querySelector('main .grid article, main h1');if(e&&e.checkVisibility()){X.add(Math.round(e.getBoundingClientRect().left));}document.getAnimations().forEach(a=>{const t=a.effect?.target;if(t?.closest?.('main')&&a.animationName&&!/spin|rotate|clean-in/.test(a.animationName))X.add(a.animationName+' '+(t.className+'').slice(0,40))});requestAnimationFrame(f)})()")
    for u in ['/search/red','/channel/UC'+'a'*22,'/playlists','/history','/']: g.goto('http://127.0.0.1:3011'+u); g.wait_for_timeout(2200); print(u[:12],g.evaluate('[...X]'))
    b.close()
