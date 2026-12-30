import sys; sys.path.insert(0,'/tmp/mt'); from mock import *
from PIL import Image
with sync_playwright() as p:
    b,g=start(p,1280,900); g.goto('http://127.0.0.1:3011/watch/abcdefghijk'); g.wait_for_timeout(4500); E=g.evaluate
    E("[...document.querySelectorAll('button')].find(b=>/No thank you/.test(b.textContent))?.click()"); g.wait_for_timeout(300)
    V=lambda:E("(()=>{const v=document.querySelector('video');return {rate:v.playbackRate,h:v.videoHeight,paused:v.paused,muted:v.muted,vol:v.volume}})()")
    T=lambda s:g.get_attribute(s,'aria-valuetext')
    def at(s): r=g.locator(s).first.bounding_box(); return r['x']+r['width']/2,r['y']+r['height']/2
    def mv(s): g.mouse.move(*at(s),steps=6); g.wait_for_timeout(250)
    def click(s): mv(s); g.mouse.click(*at(s)); g.wait_for_timeout(500)
    def drag(s,dy):
        mv(s); x,y=at(s); g.mouse.down(); [ (g.mouse.move(x,y+dy*i/8),g.wait_for_timeout(16)) for i in range(1,9)]; g.mouse.up(); g.wait_for_timeout(500)
    S='.clean-wheel.speed'; Q='.clean-wheel.quality'
    click(S); print('speed click',T(S),V()); click(S); print('again',T(S)); drag(S,44); print('pull +2',T(S),V()['rate']); drag(S,-84); print('pull -4',T(S),V()['rate']); mv(S); g.mouse.wheel(0,-100); g.wait_for_timeout(400); print('scroll up',T(S))
    E("document.querySelector('video').playbackRate=1.25"); g.wait_for_timeout(400); print('off list',T(S),E("[...document.querySelectorAll('.speed span')].map(s=>s.textContent).join()")); click(S); print('click to 1',T(S),V()['rate'],E("[...document.querySelectorAll('.speed span')].length"))
    E("document.querySelector('video').playbackRate=0"); g.wait_for_timeout(300); print('loading (speed 0) shows',T(S)); E("document.querySelector('video').playbackRate=1")
    print('quality list',E("[...document.querySelectorAll('.quality span')].map(s=>s.textContent).join()"),T(Q)); drag(Q,-44); g.wait_for_timeout(1500); print('pull -2',T(Q),V()); click(Q); g.wait_for_timeout(800); print('click',T(Q)); click(Q); g.wait_for_timeout(1500); print('click',T(Q),V()['h'],'still playing',not V()['paused'],'open dialogs',E("document.querySelectorAll('dialog[open]').length"))
    print('cc',g.get_attribute('.clean-cc','aria-pressed')); click('.clean-cc'); g.wait_for_timeout(1500); cap=lambda:E("(()=>{const c=document.querySelector('#captions [part~=cue]');return c&&[getComputedStyle(c).fontSize,c.textContent.slice(0,20),document.querySelector('video').getBoundingClientRect().height]})()"); print('cc on',g.get_attribute('.clean-cc','aria-pressed'),cap()); g.mouse.move(500,300); g.wait_for_timeout(200); g.screenshot(path='/tmp/mt/f1.png')
    g.keyboard.press('+'); g.keyboard.press('+'); g.wait_for_timeout(200); print('++',cap()); g.keyboard.press('-'); g.keyboard.press('-'); print('--',cap()); g.keyboard.press('c'); g.wait_for_timeout(400); print('key c',g.get_attribute('.clean-cc','aria-pressed')); g.keyboard.press('c'); g.wait_for_timeout(400); click('.clean-cc'); print('click off',g.get_attribute('.clean-cc','aria-pressed'))
    mv('.volume-control i'); g.wait_for_timeout(300); g.screenshot(path='/tmp/mt/f2.png'); g.mouse.click(*at('.volume-control i')); g.wait_for_timeout(300); print('mute',V()['muted'],V()['paused']); g.mouse.click(*at('.volume-control i')); r=g.locator('.volume-control .player-slider').bounding_box(); g.mouse.click(r['x']+r['width']*.8,r['y']+r['height']/2); g.wait_for_timeout(300); print('slider',V())
    click('.clean-tabs [data-k=about]'); g.screenshot(path='/tmp/mt/f3.png'); print('about',E("document.querySelector('.clean-about')?.textContent.slice(0,60)")); click('.clean-tabs [data-k=transcript]'); g.wait_for_timeout(1000); g.screenshot(path='/tmp/mt/f4.png'); print('lines',E("document.querySelectorAll('.transcript-line').length")); g.locator('.transcript-line').nth(8).click(); g.wait_for_timeout(500); print('jump',E("document.querySelector('video').currentTime"))
    click('.clean-tabs [data-k=""]'); print('back',E("[!!document.querySelector('.transcript-panel'),document.querySelector('.recommended article').offsetHeight]"))
    E("document.querySelector('main.root').scrollTop=300"); g.wait_for_timeout(1500); g.locator('.replies').first.click(); g.wait_for_timeout(700); g.screenshot(path='/tmp/mt/f5.png'); print('replies',E("[document.querySelectorAll('.comment.border > .comment').length, (b=>[b.dataset.n,b.getAttribute('aria-expanded')])(document.querySelector('.replies'))]"))
    g.locator('.recommended a.video-title, .recommended .thumbnail-details a').first.click(); g.wait_for_timeout(4000); print('next video',g.url[-12:],E("[document.querySelectorAll('.clean-wheel').length,document.querySelectorAll('.clean-tabs').length,document.querySelectorAll('.clean-views').length]"),T(Q),T(S))
    g.keyboard.press('f'); g.wait_for_timeout(800); print('fullscreen',E("!!document.fullscreenElement"),E("document.querySelector('.clean-wheel').getBoundingClientRect().bottom<=innerHeight")); 
    print([e for e in g.err if 'Failed to load' not in e and 'Sponsor' not in e][:5]); b.close()
