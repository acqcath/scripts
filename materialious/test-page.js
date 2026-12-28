// Paste into the browser pane's JavaScript tool on http://127.0.0.1:3011/subscriptions, then: const f = await __page('/watch/aqz-KE-bpKQ', 1280, 720)
// Opens a page in a frame of that size and really plays its video. Wraps fetch before the app loads, because the app refuses POSTs without
// a JSON-like content type on this address (its ORIGIN is the real one). Remove frames when done: document.querySelectorAll('iframe.t').forEach(f => f.remove())
window.__page = async (p, W, H) => {
  document.querySelectorAll('iframe.t').forEach(f => f.remove());
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const f = document.createElement('iframe'); f.className = 't';
  f.style.cssText = `width:${W}px;height:${H}px;border:0;position:fixed;left:0;top:0;z-index:99999;background:#000`;
  document.body.append(f); f.src = p;
  for (let i = 0; i < 4000; i++) {
    const w = f.contentWindow;
    try {
      if (w.location.pathname === p && !w.__p) {
        w.__p = 1; const nf = w.fetch.bind(w);
        // Silent from the first moment: the pane is on his PC and he hears it (2026-12-27).
        const hush = o => { o.muted = true; return o; }, play = w.HTMLMediaElement.prototype.play;
        w.HTMLMediaElement.prototype.play = function () { return play.call(hush(this)); };
        w.document.addEventListener('play', e => hush(e.target), true);
        w.fetch = (u, o) => {
          if (o && /post/i.test(o.method || '') && typeof o.body === 'string') {
            const h = new w.Headers(o.headers || {});
            h.set('content-type', h.has('__is_base64_encoded') ? 'application/x-protobuf' : (h.get('content-type') || 'application/json'));
            o = { ...o, headers: h };
          }
          return nf(u, o);
        };
        break;
      }
    } catch {}
    await sleep(1);
  }
  await sleep(6000);
  const v = f.contentDocument.querySelector('video');
  if (v) { v.muted = true; v.play().catch(() => {}); await sleep(2500); v.pause(); await sleep(700); }
  return f;
};
