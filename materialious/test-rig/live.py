# A live video in a list says so. Setup: setup.sh.
import sys; sys.path.insert(0,'/tmp/mt'); import mock; from mock import *
R=mock.handle; J=json.dumps(dict(c=[dict(videoId='card0000001',thumbnailOverlays=[1],badges=[dict(style='BADGE_STYLE_TYPE_VERIFIED')]),dict(videoId='card0000003',thumbnailOverlays=[1],badges=[dict(style='BADGE_STYLE_TYPE_LIVE_NOW')]),dict(videoId='card0000004',thumbnailOverlays=[1]),dict(contentId='card0000006',x=dict(y='THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE'))]))
mock.handle=lambda r: r.fulfill(status=200,headers={'access-control-allow-origin':'*'},content_type='application/json',body=J) if 'youtubei' in r.request.url else R(r)
with sync_playwright() as p:
    b,g=start(p); g.goto('http://127.0.0.1:3011/search/red'); g.wait_for_timeout(2000); g.evaluate("fetch('http://iv.test/youtubei%2Fv1%2Fsearch')"); g.wait_for_timeout(500); g.evaluate("document.body.append(document.createElement('i'))"); g.wait_for_timeout(500)
    print('live:',g.evaluate("[...document.querySelectorAll('.clean-live')].map(e=>[e.closest('a').pathname,e.textContent])"),g.err[:2]); g.screenshot(path='/tmp/mt/live.png'); b.close()
