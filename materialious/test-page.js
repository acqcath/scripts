// Paste into the browser pane's JavaScript tool on http://127.0.0.1:3011/subscriptions, then: const f = await __page('/watch/aqz-KE-bpKQ', 1280, 720)
// Opens a page in a frame of that size. Its video loads and can be seeked, but never plays: Alex hears his PC (2026-12-27). clean.js does that for a
// frame with this name, before the app starts; without it the frame is removed. Never open a video page in the pane any other way.
// Also wraps fetch, because the app refuses POSTs without a JSON-like content type on this address (its ORIGIN is the real one).
window.__page = async (p, W, H) => {
  document.querySelectorAll('iframe.t').forEach(f => f.remove());
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  if (!(await (await fetch('/__clean-layer/v9/clean.js')).text()).includes("'silent-test'")) throw 'silent mode is not installed: load nothing';
  const f = document.createElement('iframe'); f.className = 't'; f.name = 'silent-test';
  f.style.cssText = `width:${W}px;height:${H}px;border:0;position:fixed;left:0;top:0;z-index:99999;background:#000`;
  document.body.append(f); f.src = p;
  for (let i = 0; i < 4000; i++) {
    const w = f.contentWindow;
    try {
      if (w.location.pathname === p && !w.__p) {
        w.__p = 1; const nf = w.fetch.bind(w);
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
  if (!f.contentWindow.__silent) { f.remove(); throw 'the page was not silent: removed'; }
  return f;
};
