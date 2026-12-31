# Clicks through the app like a person and counts the different screens between a click and done (goal: at most 2). Setup: setup.sh.
import sys; sys.path.insert(0,'/tmp/mt'); from mock import *; from walk import REC,LATE
def go(g,name,act,t=2600):
    g.evaluate('S.length=0;CLS.length=0;window.T0=performance.now()'); 
    try: g.set_default_timeout(4000); act()
    except Exception as e: print(name,'CANNOT CLICK',str(e).split('\n')[0][:90],[l.strip()[:150] for l in str(e).split('\n') if 'intercept' in l][:1])
    g.wait_for_timeout(t); S=g.evaluate('S.map(s=>[Math.round(s[0]-T0),s[1]])'); C=[c for c in g.evaluate('CLS') if c[0]>.02]
    print(f"{name:34} {len(S)-1} | "+' > '.join(f'{a}:{k}' for a,k in S),'| MOVED '+str(C) if C else '','| ERR '+str(g.err[:2]) if [e for e in g.err if 'Failed to load' not in e and 'ERR_FAILED' not in e] else '',flush=True); g.err.clear()
with sync_playwright() as p:
    for w,h in [(1280,800),(375,760)]:
        b,g=start(p,w,h,**(dict(is_mobile=True,has_touch=True) if w==375 else {})); g.add_init_script(REC+LATE); g.goto('http://127.0.0.1:3011/'); g.wait_for_timeout(2500); print('##',w)
        nav='#left-nav' if w>600 else 'nav.bottom'; link=lambda n:(lambda:g.locator(f'{nav} a',has_text=n).first.click())
        def search(q):
            def f():
                home=g.locator('main .search-field input:visible').count()
                if w<600 and not home and not g.locator('.mobile-search-container input').count(): g.locator('#top-content > button').first.click()
                i=g.locator(('main' if home else '#top-content')+' input:visible').first; i.fill(q); i.press('Enter')
            return f
        go(g,'home > search',search('red panda')); go(g,'search > other search',search('blue bird')); go(g,'back',lambda:g.go_back()); go(g,'search > video',lambda:g.locator('main article a.thumbnail').nth(2).click(),4000); go(g,'video > back',lambda:g.go_back()); go(g,'search > channel',lambda:g.locator('main a.author').first.click())
        for t in ['Shorts','Playlists','Videos']: go(g,'channel tab '+t,lambda:g.locator('main .tabs a',has_text=t).click())
        go(g,'channel: oldest',lambda:g.locator('main button',has_text='Oldest').click()); go(g,'channel > back',lambda:g.go_back())
        go(g,'filters open',lambda:g.locator('main button',has_text='Filters').first.click(),900); go(g,'filter: playlist',lambda:g.locator('.filter-option',has_text='Playlist').first.click()); go(g,'filter reset',lambda:g.locator('.filter-reset').click())
        for n in ['Subscriptions','Playlists','History','Home']: go(g,'menu '+n,link(n))
        go(g,'settings open',lambda:g.locator('#top-content button',has_text='settings').click(),900); g.screenshot(path=f'/tmp/mt/set{w}.png'); go(g,'settings closed by Escape',lambda:g.keyboard.press('Escape'),900); print('  dialog open after:',g.evaluate("!!document.querySelector('dialog[open],dialog.active')"))
        go(g,'queue open',lambda:g.locator('#top-content button',has_text='queue_music').click(),900); g.screenshot(path=f'/tmp/mt/queue{w}.png'); go(g,'queue closed by Escape',lambda:g.keyboard.press('Escape'),900); print('  dialog open after:',g.evaluate("!!document.querySelector('dialog[open],dialog.active')"))
        b.close()
