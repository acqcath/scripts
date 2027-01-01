# The video as a person uses it: every way to play, seek, go full screen, end, go on and go back. Setup: setup.sh.
import sys; sys.path.insert(0,'/tmp/mt'); import odd; from odd import *
V="(()=>{const v=document.querySelector('#player-container video');return v?{t:+v.currentTime.toFixed(1),p:v.paused,end:v.ended,u:location.pathname,fs:!!document.fullscreenElement}:null})()"
def main():
    with sync_playwright() as p:
        for w,h,path in [(1280,800,'/watch/'),(375,760,'/watch/'),(560,315,'/embed/')]:
            b,g=start(p,w,h,**(dict(is_mobile=True,has_touch=True) if w==375 else {})); g.add_init_script(REC); print('##',w,path)
            def at(n,act,t=900):
                a=g.evaluate(V)
                try: act()
                except Exception as e: print(' ',n,'CANNOT',str(e).split('\n')[0][:120]); return
                g.wait_for_timeout(t); z=g.evaluate(V); print(f'  {n:26}',a,'->',z,('ERR '+str(g.err[:2])) if [e for e in g.err if 'Failed to load' not in e and 'Sponsor' not in e] else '',flush=True); g.err.clear()
            g.set_default_timeout(4000); g.goto('http://127.0.0.1:3011'+path+'abcdefghijk'); g.wait_for_timeout(4500); box=g.locator('#player-container').bounding_box(); mid=(box['x']+box['width']/2,box['y']+box['height']/2-20)
            if w==375:
                at('tap once',lambda:g.touchscreen.tap(*mid)); at('tap again',lambda:g.touchscreen.tap(*mid))
                def dbl(x): g.touchscreen.tap(x,mid[1]); g.wait_for_timeout(90); g.touchscreen.tap(x,mid[1])
                at('double tap right',lambda:dbl(box['x']+box['width']*.85)); at('double tap left',lambda:dbl(box['x']+box['width']*.15))
            else:
                at('click picture (pause)',lambda:g.mouse.click(*mid)); at('click picture (play)',lambda:g.mouse.click(*mid)); at('double click (full)',lambda:g.mouse.dblclick(*mid),1500); g.screenshot(path=f'/tmp/mt/fs{w}.png'); at('Escape',lambda:g.evaluate('document.exitFullscreen()'),1000)
            for k in ['Space','Space','k','k','ArrowRight','ArrowRight','ArrowLeft','l','j','3','Home','m','m','f','f','t','Shift+N']:
                if k=='Shift+N' and path!='/watch/': continue
                at('key '+k,lambda:g.keyboard.press(k),1100 if k!='Shift+N' else 3000)
            if path=='/watch/':
                at('go back',lambda:g.go_back(),3500); at('to the end',lambda:g.evaluate("(()=>{const v=document.querySelector('#player-container video');v.currentTime=88.6})()"),6000); g.screenshot(path=f'/tmp/mt/end{w}.png')
            b.close()
main()
