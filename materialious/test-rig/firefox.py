import time; from selenium import webdriver; from selenium.webdriver.common.action_chains import ActionChains as A; from selenium.webdriver.common.by import By
o=webdriver.FirefoxOptions(); o.binary_location='/tmp/mt/ff/x/bin/FirefoxApp/firefox'; [o.add_argument(a) for a in ('-headless','--width=1280','--height=985')]
for k,v in {'network.dns.forceResolve':'127.0.0.1','network.proxy.type':0,'media.autoplay.default':0,'media.volume_scale':'0.0','dom.security.https_first':False}.items(): o.set_preference(k,v)
d=webdriver.Firefox(o,webdriver.FirefoxService('/tmp/mt/ff/geckodriver')); J=d.execute_script; U='http://127.0.0.1:3011'
d.get(U+'/logo.svg'); J("localStorage.setItem('invidiousInstance','\"http://iv.test\"');localStorage.setItem('backendInUse','\"ivg\"')"); d.get(U+'/watch/abcdefghijk'); time.sleep(6)
J("window.E=[];addEventListener('error',e=>E.push(e.message));[...document.querySelectorAll('button')].find(b=>/No thank you/.test(b.textContent))?.click()"); time.sleep(.5)
q=lambda s:d.find_element(By.CSS_SELECTOR,s); v=lambda s:q(s).get_attribute('aria-valuetext')
def drag(s,dy):
    a=A(d,duration=20).move_to_element(q(s)).click_and_hold(); [a.move_by_offset(0,dy//8) for _ in range(8)]; a.release().perform(); time.sleep(2.5); return v(s)
print('playing',J("const v=document.querySelector('video');return [v.currentTime>1,v.videoHeight]")); print('speed pull',drag('.speed',24),'rate',J("return document.querySelector('video').playbackRate")); print('quality',v('.quality'),'pull',drag('.quality',-64),J("return document.querySelector('video').videoHeight"))
A(d).move_to_element(q('.clean-cc')).click().perform(); time.sleep(1.5); print('cc',q('.clean-cc').get_attribute('aria-pressed'),J("const c=document.querySelector('#captions [part~=cue]');return c&&getComputedStyle(c).fontSize"))
q('.clean-tabs [data-k=transcript]').click(); time.sleep(1); print('transcript',len(d.find_elements(By.CSS_SELECTOR,'.transcript-line')),'still playing',J("return !document.querySelector('video').paused"),'errors',J("return E")); A(d).move_to_element(q('.volume-control i')).perform(); time.sleep(.6); d.save_screenshot('/tmp/mt/ff.png'); d.quit()
