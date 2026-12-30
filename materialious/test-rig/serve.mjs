import http from 'http'; import fs from 'fs';
const A=process.env.ASSETS;
http.createServer((q,r)=>{
 const m=q.url.match(/^\/__clean-layer\/v9\/(clean\.\w+)/);
 if(m){r.writeHead(200,{'content-type':m[1].endsWith('css')?'text/css':'text/javascript','cache-control':'no-store'});return r.end(fs.readFileSync(A+m[1]))}
 const p=http.request({host:'127.0.0.1',port:3000,path:q.url,method:q.method,headers:{...q.headers,'accept-encoding':''}},s=>{
  if(!/html/.test(s.headers['content-type']||'')){r.writeHead(s.statusCode,s.headers);return s.pipe(r)}
  let b='';s.on('data',d=>b+=d).on('end',()=>{const h={...s.headers};delete h['content-length'];delete h['transfer-encoding'];delete h['content-security-policy'];r.writeHead(s.statusCode,h);r.end(b.split('</head>').join('<link rel="stylesheet" href="/__clean-layer/v9/clean.css"><script src="/__clean-layer/v9/clean.js"></script></head>'))})});
 p.on('error',()=>{r.writeHead(502);r.end()});q.pipe(p)}).listen(3011)
