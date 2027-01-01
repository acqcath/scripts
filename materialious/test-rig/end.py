# The end of a video, next, back, and the internet dropping in the middle. Setup: setup.sh.
import sys; sys.path.insert(0,'/tmp/mt'); import odd; from odd import *
V="(()=>{const v=document.querySelector('#player-container video');return JSON.stringify({u:location.pathname,n:document.querySelectorAll('video').length,t:v&&+v.currentTime.toFixed(1),p:v&&v.paused,h:v&&v.videoHeight,title:document.title.slice(0,30),err:document.querySelector('.player-error')?.innerText.replace(/\\s+/g,' ').slice(0,90)})})()"
with sync_playwright() as p:
    for w,h in [(1280,800),(375,760)]:
        b,g=start(p,w,h); g.add_init_script(REC+LATE); print('##',w); P=lambda n:(print(' ',n,g.evaluate(V),[e[:120] for e in g.err if 'Failed to load' not in e and 'Sponsor' not in e][:2],flush=True),g.err.clear()); J="document.querySelector('#player-container video')"
        g.goto('http://127.0.0.1:3011/search/red'); g.wait_for_timeout(2500); g.locator('main article a.thumbnail').nth(3).click(); g.wait_for_timeout(5000); P('opened from search')
        g.evaluate(f"{J}.currentTime=89"); g.wait_for_timeout(4000); P('ended'); g.screenshot(path=f'/tmp/mt/end{w}.png')
        g.evaluate(f"{J}.play()"); g.wait_for_timeout(1500); P('play after end')
        g.evaluate("document.querySelector('.recommended a.thumbnail, .recommended a').scrollIntoView()"); g.locator('.recommended a.thumbnail').first.click(); g.wait_for_timeout(5000); P('next from side list'); print('   scroll',g.evaluate("[scrollY,document.querySelector('main').scrollTop]"))
        g.go_back(); g.wait_for_timeout(5000); P('back to first video'); g.go_back(); g.wait_for_timeout(2500); P('back to search'); g.go_forward(); g.wait_for_timeout(4500); P('forward')
        g.context.set_offline(True); g.evaluate(f"{J}.currentTime=70"); g.wait_for_timeout(9000); P('offline 9 s'); g.screenshot(path=f'/tmp/mt/off{w}.png'); g.context.set_offline(False); g.wait_for_timeout(8000); P('online again')
        for i in range(3): g.locator('.recommended a.thumbnail').nth(i+1).click(no_wait_after=True); g.wait_for_timeout(250)
        g.wait_for_timeout(5500); P('3 quick clicks')
        g.reload(); g.wait_for_timeout(5000); P('reload'); b.close()
