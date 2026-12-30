import sys; sys.path.insert(0,'/tmp/mt'); import mock; from http.server import *
class R:
    def __init__(s,h): s.request=type('Q',(),dict(url='http://iv.test'+h.path,method=h.command)); s.h=h
    def fulfill(s,status=200,headers={},content_type='text/plain',body=b''):
        body=body.encode() if isinstance(body,str) else body; s.h.send_response(status); [s.h.send_header(k,v) for k,v in headers.items()]; s.h.send_header('content-type',content_type); s.h.send_header('content-length',str(len(body))); s.h.end_headers(); s.h.wfile.write(body)
class H(BaseHTTPRequestHandler):
    def do_GET(s):
        try: mock.handle(R(s))
        except Exception as e: s.send_error(404)
    do_OPTIONS=do_POST=do_GET
    def log_message(s,*a): pass
ThreadingHTTPServer(('127.0.0.1',80),H).serve_forever()
