# A fake Invidious server for the app: video, captions, comments, side list. Setup: setup.sh.
import json,re,glob,os,mimetypes
from playwright.sync_api import sync_playwright
D='/tmp/mt/dash/'; L='A longer line that says a bit more here'
cues=['wait, say that again','okay, here is the plan','no way that worked, and nobody is\ngoing to believe us when we tell them']
def ts(s): return f'00:{s//60:02}:{s%60:02}.000'
VTT='WEBVTT\n\n'+''.join(f'{ts(i*3)} --> {ts(i*3+3)}\n{cues[i%3]}\n\n' for i in range(30))
png=bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c636078f8ff3f0005fe02fea735816b0000000049454e44ae426082')
def rec(i): return dict(type='video',videoId=f'rec{i:08}',title=f'Another video with a fairly long title number {i}, it takes two lines',videoThumbnails=[dict(quality='medium',url='http://iv.test/t.png',width=320,height=180)],author=f'Channel {i}',authorId=f'UC{i:022}',authorUrl='/',lengthSeconds=600+i,viewCountText='1.2M',viewCount=1200000)
def video(id,cap=True,desc=True): return dict(type='video',videoId=id,title='A video title that sits right here',videoThumbnails=[dict(quality='maxres',url='http://iv.test/t.png',width=1280,height=720)],author='Channel name',authorId='UC'+'a'*22,authorUrl='/',authorVerified=False,authorThumbnails=[dict(url='http://iv.test/t.png',width=48,height=48)],description='x',descriptionHtml=('Links and credits for this video.\n\n'+'\n'.join(f'{i}. a line of the description with <a href="https://example.com/{i}">a link</a> in it' for i in range(40))) if desc else '',published=1256428800,publishedText='16 years ago',liveNow=False,premium=False,isUpcoming=False,keywords=['one','two'],likeCount=19600000,dislikeCount=0,viewCount=1900000000,subCountText='4.5M',allowRatings=True,rating=5,isListed=1,isFamilyFriendly=True,allowedRegions=['US'],genre='',genreUrl='',lengthSeconds=90,dashUrl='http://iv.test/dash/m.mpd',adaptiveFormats=[],formatStreams=[],recommendedVideos=[rec(i) for i in range(14)],captions=[dict(label='English',language_code='en',url='/api/v1/captions/x?label=English')] if cap else [])
def comment(i): return dict(author=f'@someone{i}',authorThumbnails=[dict(url='http://iv.test/t.png',width=48,height=48)],authorId=f'UCc{i:021}',authorUrl='/',isEdited=False,isPinned=False,content=L,contentHtml=L*(1+i%4),published=1600000000,publishedText='2 years ago',likeCount=[12000,433,0][i%3],authorIsChannelOwner=False,**({} if i%3==2 else dict(replies=dict(replyCount=85,continuation='r'))))
def handle(route):
    u=route.request.url; H={'access-control-allow-origin':'*','access-control-allow-headers':'*'}; j=lambda o:route.fulfill(status=200,headers=H,content_type='application/json',body=json.dumps(o))
    if route.request.method=='OPTIONS': return route.fulfill(status=204,headers=H)
    if u.endswith('.png'): return route.fulfill(status=200,headers=H,content_type='image/png',body=png)
    if '/dash/' in u: return route.fulfill(status=200,headers=H,content_type='application/dash+xml' if '.mpd' in u else 'video/webm',body=open(D+u.split('/dash/')[1].split('?')[0],'rb').read())
    if '/captions/' in u: return route.fulfill(status=200,headers=H,content_type='text/vtt',body=VTT)
    m=re.search(r'/videos/([\w-]+)',u)
    if m: return j(video(m[1],cap=not m[1].startswith('nocap'),desc=not m[1].startswith('nocap')))
    if '/comments/' in u: return j(dict(commentCount=2461234,videoId='x',comments=[comment(i) for i in range(9)] ) if 'continuation=r' not in u else dict(commentCount=3,videoId='x',comments=[comment(i+20) for i in range(3)]))
    return j([])
def start(p,w=1280,h=800,**k):
    b=p.chromium.launch(executable_path=glob.glob('/opt/pw-browsers/chromium-*/chrome-linux*/chrome')[0],args=['--autoplay-policy=no-user-gesture-required','--mute-audio']); c=b.new_context(viewport=dict(width=w,height=h),**k)
    c.add_init_script("localStorage.getItem('invidiousInstance')||(localStorage.setItem('invidiousInstance','\"http://iv.test\"'),localStorage.setItem('backendInUse','\"ivg\"'))")
    c.route(lambda u:not u.startswith('http://127.0.0.1'),lambda r:handle(r) if 'iv.test' in r.request.url else r.abort())
    g=c.new_page(); g.err=[]; g.on('pageerror',lambda e:g.err.append(str(e)[:300])); g.on('console',lambda m:m.type=='error' and g.err.append(m.text[:200])); return b,g
