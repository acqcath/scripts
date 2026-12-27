/* Alex's Materialious layer (acqcath/scripts, materialious/). Only built-in settings, set once per browser.
   Browsers give Materialious separate, empty storage on every site it is embedded in, so this runs there too. */
(() => {
  // Dark Reader's own opt-out: the app is already dark, and it recolours the theme.
  document.head.append(Object.assign(document.createElement('meta'), { name: 'darkreader-lock' }));
  try {
    const s = localStorage;
    const has = (k, v) => (s.getItem(k) || '').includes(v);
    // The app's Catppuccin Mocha preset (degoog's theme), with grey instead of cyan for --secondary-container.
    const c = ['#cba6f7', '#89b4fa', '#f5c2e7', '#f38ba8'], base = '#1e1e2e', text = '#cdd6f4', t = {};
    ['primary', 'secondary', 'tertiary', 'error'].forEach((k, i) => { t['--' + k] = c[i]; t['--on-' + k] = base; });
    Object.assign(t, {
      '--primary-container': '#b4befe', '--on-primary-container': base, '--secondary-container': '#585b70', '--on-secondary-container': text,
      '--tertiary-container': '#f2cdcd', '--on-tertiary-container': base, '--error-container': '#eba0ac', '--on-error-container': base,
      '--background': base, '--on-background': text, '--surface': base, '--on-surface': text, '--surface-variant': '#313244',
      '--on-surface-variant': '#bac2de', '--outline': '#7f849c', '--outline-variant': '#6c7086', '--shadow': '#000000', '--scrim': '#000000',
      '--inverse-surface': text, '--inverse-on-surface': base, '--inverse-primary': c[0], '--surface-dim': base, '--surface-bright': '#45475a',
      '--surface-container-lowest': '#11111b', '--surface-container-low': '#181825', '--surface-container': '#313244',
      '--surface-container-high': '#3b3d4f', '--surface-container-highest': '#45475a'
    });
    // Runs before the app starts (nginx loads it without defer), so the first visit needs no reload.
    if (!has('backendInUse', '"yt"') && !/https?:/.test(s.getItem('invidiousInstance') || '')) s.setItem('backendInUse', '"yt"');
    // Set once: a theme picked later in Settings stays.
    if (s.getItem('clean-theme') !== '1') { s.setItem('advancedTheming', JSON.stringify(t)); s.setItem('clean-theme', '1'); }
    // SponsorBlock is on by default with no categories, so it skips nothing. Set once, in the app's own saved form.
    if (s.getItem('clean-skip') !== '1') {
      if (!/automatic|manual|timeline/.test(s.getItem('sponsorBlockCategoriesv2') || '')) s.setItem('sponsorBlockCategoriesv2', JSON.stringify({
        sponsor: 'automatic', selfpromo: 'automatic', interaction: 'manual', intro: 'manual', outro: 'manual', preview: 'timeline', filler: 'timeline', '#$@__reference__': 0
      }));
      s.setItem('clean-skip', '1');
    }
  } catch {}
  // No browser picture-in-picture button floating over the player (Firefox and Zen draw their own on every video).
  addEventListener('loadstart', e => e.target.setAttribute?.('disablepictureinpicture', ''), true);
})();

/* Faster start: the app asks for a video's playback token only after its details, comments page and channel have loaded.
   Ask for the same token at the start instead and hand it over when the app asks. Any problem = the app's own request, as before. */
(() => {
  const real = window.fetch, early = new Map(), url = '/api/poToken/';
  const mint = id => {
    if (early.has(id)) return;
    const p = real(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestKey: 'O43z0dpjhgX20SCx4KAo', contextData: id, forceRefresh: false }) })
      .then(r => r.ok ? r.text() : '').catch(() => '');
    early.set(id, p);
    setTimeout(() => early.get(id) === p && early.delete(id), 6e4);
  };
  const first = location.pathname.match(/^\/(?:watch|embed)\/([\w-]{11})\/?$/);
  if (first) mint(first[1]);
  window.fetch = async function (u, o) {
    try {
      const a = String(u?.url || u), b = typeof o?.body === 'string' ? o.body : '';
      if (a.includes('youtubei%2Fv1%2Fplayer')) { const id = b.match(/"videoId":"([\w-]{11})"/); if (id) mint(id[1]); }
      else if (a === url) {
        const { contextData: id, forceRefresh, requestKey } = JSON.parse(b), p = early.get(id);
        if (p && !forceRefresh && requestKey === 'O43z0dpjhgX20SCx4KAo') {
          early.delete(id);
          const t = await p;
          if (t) return new Response(t);
        }
      }
    } catch {}
    return real.apply(window, arguments);
  };
})();

/* Languages: a video keeps its original voice and English, never another dub. Captions list only English; a video without any
   gets YouTube's own English translation of its captions. */
(() => {
  const real = window.fetch, en = s => /^en\b/i.test(s || '');
  window.fetch = async function (u) {
    const r = await real.apply(window, arguments);
    if (!r.ok || !String(u?.url || u).includes('youtubei%2Fv1%2Fplayer')) return r;
    try {
      const j = await r.clone().json(), s = j.streamingData, c = j.captions?.playerCaptionsTracklistRenderer, all = c?.captionTracks || [];
      const own = a => a.audioIsDefault || /\boriginal\b/i.test(a.displayName);
      if (s?.adaptiveFormats?.some(f => f.audioTrack && own(f.audioTrack))) s.adaptiveFormats = s.adaptiveFormats.filter(f => !f.audioTrack || own(f.audioTrack) || en(f.audioTrack.id));
      if (all.length) {
        c.captionTracks = all.filter(t => en(t.languageCode));
        const t = !c.captionTracks.length && (all.find(t => t.kind === 'asr' && t.isTranslatable) || all.find(t => t.isTranslatable));
        if (t) c.captionTracks = [{ ...t, kind: undefined, baseUrl: t.baseUrl + '&tlang=en', languageCode: 'en', name: { simpleText: 'English (auto-translated)' } }];
        c.audioTracks?.forEach(a => { delete a.captionTrackIndices; delete a.defaultCaptionTrackIndex; }); // they point into the full list
      }
      return new Response(JSON.stringify(j), { status: r.status, headers: { 'content-type': 'application/json' } });
    } catch { return r; }
  };
})();

/* Comments and tab names. */
(() => {
  const $ = s => document.querySelector(s), watch = () => /^\/watch\//.test(location.pathname);
  // The app reads "78K" as 78. Give it whole numbers, and YouTube's exact comment total, which is in the same answer.
  const whole = s => { const m = s.match(/^([\d.]+)([KMB])$/); return m ? String(Math.round(m[1] * { K: 1e3, M: 1e6, B: 1e9 }[m[2]])) : s; };
  const fix = t => {
    const total = t.match(/"commentsHeaderRenderer":\{"countText":\{"runs":\[\{"text":"([\d,]+)"/);
    if (total) t = t.replace(/("commentsCount":\{"runs":\[\{"text":")[^"]*/, '$1' + total[1]);
    return t.replace(/("(?:likeCountLiked|likeCountNotliked|replyCount)":")([\d.]+[KMB])"/g, (_, a, n) => a + whole(n) + '"');
  };
  // Like YouTube: comments are fetched at the first scroll, or at once if their place is already on screen.
  let done = '';
  const wanted = path => new Promise((go, stop) => {
    const i = setInterval(() => {
      if (location.pathname !== path) { clearInterval(i); stop(new DOMException('Left the page', 'AbortError')); return; }
      const box = $('main article[aria-busy="true"]');
      if ($('main.root')?.scrollTop > 0 || (box && box.getBoundingClientRect().top < innerHeight)) { clearInterval(i); done = path; go(); }
    }, 100);
  });
  const real = window.fetch;
  window.fetch = async function (u, o) {
    const b = typeof o?.body === 'string' ? o.body : '';
    if (!watch() || !String(u?.url || u).includes('youtubei%2Fv1%2Fnext') || !b.includes('"continuation"') || b.includes('"videoId"')) return real.apply(window, arguments);
    if (done !== location.pathname) await wanted(location.pathname);
    const r = await real.apply(window, arguments);
    return r.ok ? new Response(fix(await r.text()), { status: r.status, headers: { 'content-type': 'application/json' } }) : r;
  };
  // The next comments load before the end of the list is reached. A failed load leaves the app's own button.
  let list, count;
  const more = () => {
    const b = watch() && $('.comment-list > button');
    if (!b || b.getBoundingClientRect().top > innerHeight * 2.5) return;
    const l = b.parentElement, n = l.childElementCount;
    if (l === list && n === count) return;
    list = l; count = n; b.click();
  };
  addEventListener('scroll', more, { capture: true, passive: true });
  // Tab names: the app names only its video pages.
  const names = { '': 'Home', channel: () => $('main .author-text .bold')?.textContent.trim(), playlist: () => $('main h3')?.textContent.trim(), search: q => q, hashtag: q => '#' + q };
  const name = () => {
    const [a, b = ''] = location.pathname.slice(1).split('/').map(decodeURIComponent);
    if (/^(watch|embed|tv)$/.test(a)) return;
    const n = a in names ? names[a] : a[0].toUpperCase() + a.slice(1), t = typeof n === 'function' ? n(b) : n;
    if (t && document.title !== t) document.title = t;
  };
  const tick = () => {
    wait = 0; more(); name();
    // 78000 is YouTube's rounded 78K, so show it that way.
    document.querySelectorAll('.comment-actions > p:not([data-short])').forEach(p => {
      p.dataset.short = 1; const x = p.lastChild, n = +x.data?.replace(/\D/g, '');
      if (n >= 1e3) x.data = ' ' + Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
    });
  };
  let wait = 0;
  new MutationObserver(() => { wait ||= setTimeout(tick, 100); }).observe(document, { childList: true, subtree: true });
})();

/* Jumping in a video. The app's arrow keys pause, seek to an already old clock time and resume, so a tap stutters and goes nowhere;
   its seek bar waits 0.3 s. Arrows jump 5 s like YouTube, and the bar jumps on release. The app never gets these keys, not even while a video loads. */
(() => {
  const step = 5, get = () => document.querySelector('#player-container video');
  const clock = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
  let want = null, at = 0, sent = 0, timer = 0, drawn = null;
  // While a key is held, seeks go out at most every 0.2 s or when the last one lands, always to the newest target.
  const send = v => {
    clearTimeout(timer);
    if (want === null) return;
    const left = sent + 200 - performance.now();
    if (v.seeking && left > 0) { timer = setTimeout(send, left, v); return; }
    if (Math.abs(clock.get.call(v) - want) > 0.5 || !v.seeking) { sent = performance.now(); clock.set.call(v, want); }
  };
  const own = v => {
    if (v.dataset.jump) return;
    v.dataset.jump = 1;
    v.addEventListener('seeked', () => { if (want !== null && Math.abs(clock.get.call(v) - want) > 0.5) send(v); else want = null; });
    // The app repeats a seek bar jump 0.3 s later, which would play that moment twice. Its other seeks replace ours.
    Object.defineProperty(v, 'currentTime', { configurable: true, get() { return drawn ?? clock.get.call(v); }, set(x) { if (performance.now() - at < 600 && Math.abs(x - (want ?? clock.get.call(v))) < 1.5) return; want = null; clock.set.call(v, x); } });
  };
  const jump = (v, t) => { own(v); want = Math.max(0, Math.min(t, (v.duration || Infinity) - 0.1)); send(v); };
  // The app redraws its bar only when a seek has landed. Draw the target on the key press.
  let last = 0, moved = 0, hide = 0;
  const show = (v, to) => {
    own(v); last = performance.now();
    v.dispatchEvent(new MouseEvent('mousemove', { bubbles: true })); // the app shows its controls
    drawn = to; v.dispatchEvent(new Event('timeupdate')); drawn = null;
    clearTimeout(hide);
    hide = setTimeout(() => { if (moved < last && !v.paused) v.closest('#player-container')?.dispatchEvent(new MouseEvent('mouseleave')); }, 1000); // keys only: don't leave the controls up for 5 s
  };
  // Until the first picture there is nothing to seek: add the presses up, then go there from where the video starts.
  const ready = new WeakSet();
  let early = 0, base = 0, page = '';
  addEventListener('emptied', e => { ready.delete(e.target); if (e.target === get()) want = null; }, true);
  addEventListener('loadeddata', e => {
    const v = e.target; if (v !== get()) return;
    ready.add(v);
    if (early && page === location.pathname) { jump(v, clock.get.call(v) + early); show(v, want); }
    early = 0;
  }, true);
  addEventListener('keydown', e => {
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key], v = dir && get(), el = e.target;
    if (!dir || !(v || /^\/(watch|embed)\//.test(location.pathname)) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || el.isContentEditable || el.closest?.('input, textarea, select, dialog, [role="menu"], [role="listbox"], .volume-control')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!v) return;
    if (ready.has(v)) { jump(v, (want ?? v.currentTime) + dir * step); show(v, want); return; }
    const b = document.querySelector('#player-controls .player-slider:not(.volume)');
    if (!early || page !== location.pathname) { early = 0; page = location.pathname; base = +b?.getAttribute('aria-valuenow') || 0; }
    early += dir * step;
    show(v, Math.max(0, Math.min(base + early, +b?.getAttribute('aria-valuemax') || Infinity)));
  }, true);
  addEventListener('mousemove', e => { if (e.isTrusted) moved = performance.now(); }, { capture: true, passive: true });
  // The app hides its controls the instant the mouse crosses the player's edge, right next to the buttons. Wait 1 s; coming back keeps them.
  addEventListener('mouseleave', e => {
    const box = e.target;
    if (!e.isTrusted || box.id !== 'player-container') return;
    e.stopImmediatePropagation(); clearTimeout(hide);
    const left = performance.now();
    hide = setTimeout(() => { if (moved <= left) box.dispatchEvent(new MouseEvent('mouseleave')); }, 1000);
  }, true);
  // While a jump is on its way the video still reports older places; they would pull the dot back.
  addEventListener('timeupdate', e => { if (e.isTrusted && (want !== null || early) && e.target === get()) e.stopImmediatePropagation(); }, true);
  let bar = null;
  addEventListener('pointerdown', e => { const b = e.target.closest?.('.player-slider'); bar = b && !b.closest('.volume-control') ? b : null; }, true);
  addEventListener('pointerup', () => {
    const v = bar && get(), b = bar; bar = null;
    const t = v ? +b.getAttribute('aria-valuenow') : NaN;
    if (t >= 0) { at = performance.now(); sent = 0; jump(v, t); }
  }, true);
})();

/* The minute-one hang: YouTube leaves some loads' playback token "pending" and sends nothing past about a minute. A new load gets
   a new token, so when a pending video has stood still for 6 s, load it again at the same spot (3 tries per video per tab). */
(() => {
  let pending = false, last = -1, still = 0;
  for (const k of ['warn', 'info']) {
    const log = console[k];
    console[k] = function (m) { if (/^\[SABR\] Attestation/.test(m)) pending = !/accepted/.test(m); return log.apply(console, arguments); };
  }
  setInterval(() => {
    const v = document.querySelector('#player-container video'), t = v?.currentTime;
    // A retry that gets no answer at all logs no status, so it counts as pending too.
    const key = 'clean-again:' + location.pathname, n = +sessionStorage.getItem(key) || 0;
    still = (pending || n) && v && !v.paused && !v.ended && v.readyState < 3 && t === last ? still + 1 : 0;
    last = t;
    if (still < 6) return;
    still = 0;
    if (n >= 3) return;
    sessionStorage.setItem(key, n + 1);
    const u = new URL(location.href);
    u.searchParams.set('time', Math.floor(t));
    location.replace(u);
  }, 1000);
})();
