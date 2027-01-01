# Videos that are not normal, and things that fail while watching. Setup: setup.sh. usage: odd.py [name] [width]
import sys,json; sys.path.insert(0,'/tmp/mt'); import mock; from mock import *; from walk import REC,LATE,LOOK
LONG='A very long title that goes on and on, with everything the video is about and then some more words after that because people do this, and it still does not stop here'
def v(id,**k): return {**mock.video(id),**k}
ODD=dict(live=lambda i:v(i,liveNow=True,lengthSeconds=0,viewCount=1234),
 upco=lambda i:v(i,isUpcoming=True,premiereTimestamp=1900000000000,lengthSeconds=0,dashUrl='',adaptiveFormats=[],formatStreams=[]),
 priv='This video is private',dele='Video unavailable',ages='Sign in to confirm your age',bots="Sign in to confirm you're not a bot",
 long=lambda i:v(i,title=LONG,author='A channel with a really quite long name, longer than any card, and more',lengthSeconds=36125),
 zero=lambda i:v(i,likeCount=0,viewCount=0,subCountText='0',recommendedVideos=[],captions=[],description='',descriptionHtml=''),
 nocom=lambda i:v(i),badcom=lambda i:v(i),badrec=lambda i:v(i),nomedia=lambda i:v(i))
real=mock.handle
def handle(r):
    u=r.request.url; H={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
    if r.request.method!='OPTIONS':
        m=re.search(r'/videos/([a-z]+)_',u)
        if m and m[1] in ODD:
            o=ODD[m[1]]; i=re.search(r'/videos/([\w-]+)',u)[1]
            if isinstance(o,str): return r.fulfill(status=500,headers=H,content_type='application/json',body=json.dumps(dict(error=o)))
            d=o(i); 
            if m[1]=='nomedia': d=json.loads(json.dumps(d).replace('/dash/','/gone/'))
            return r.fulfill(status=200,headers=H,content_type='application/json',body=json.dumps(d))
        if '/comments/nocom' in u: return r.fulfill(status=200,headers=H,content_type='application/json',body=json.dumps(dict(commentCount=0,videoId='x',comments=[])))
        if '/comments/badcom' in u: return r.fulfill(status=500,headers=H,content_type='application/json',body='{"error":"Comments are turned off"}')
        if '/gone/' in u: return r.fulfill(status=403,headers=H,body='')
    return real(r)
mock.handle=handle
if __name__=='__main__':
    want=sys.argv[1] if len(sys.argv)>1 else ''; only=int(sys.argv[2]) if len(sys.argv)>2 else 0
    with sync_playwright() as p:
        for w,h in [(1280,800),(375,760)]:
            if only and w!=only: continue
            b,g=start(p,w,h); g.add_init_script(REC+LATE)
            for n in ODD:
                if want and want!=n: continue
                g.err.clear(); g.goto('http://127.0.0.1:3011/watch/'+(n+'_0000000000')[:11]); g.wait_for_timeout(5500)
                S=g.evaluate('S'); r=g.evaluate(LOOK)['out']; g.screenshot(path=f'/tmp/mt/shots/odd_{n}_{w}.png')
                V=g.evaluate("(()=>{const v=document.querySelector('video');return v&&[v.currentTime.toFixed(1),v.videoHeight,v.paused]})()")
                T=g.evaluate("(document.querySelector('main')?.innerText||'').replace(/\\s+/g,' ').slice(0,170)")
                print(n,w,' > '.join(f'{t}:{k}' for t,k in S[-4:]),'| video',V,'|',T,'|',[o[:3] for o in r if o[0] in('sideways scroll','sideways scroll in main','off the right edge','text cut','junk words','empty stretch','overlap') and 'Subscribe' not in str(o)][:4],'| ERR',[e[:110] for e in dict.fromkeys(g.err) if 'Sponsor' not in e and 'Failed to load' not in e][:3],flush=True)
            b.close()
