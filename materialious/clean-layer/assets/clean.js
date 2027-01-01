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
    s.setItem('theatreModeByDefault', 'false'); // it hides the side column, and its button is gone
    // Set once: a theme picked later in Settings stays.
    if (s.getItem('clean-theme') !== '1') { s.setItem('advancedTheming', JSON.stringify(t)); s.setItem('clean-theme', '1'); }
    // SponsorBlock is on by default with no categories, so it skips nothing. Set once, in the app's own saved form.
    if (s.getItem('clean-skip') !== '1') {
      if (!/automatic|manual|timeline/.test(s.getItem('sponsorBlockCategoriesv2') || '')) s.setItem('sponsorBlockCategoriesv2', JSON.stringify({
        sponsor: 'automatic', selfpromo: 'automatic', interaction: 'manual', intro: 'manual', outro: 'manual', preview: 'timeline', filler: 'timeline', '#$@__reference__': 0
      }));
      s.setItem('clean-skip', '1');
    }
    // The app paints its saved colours only once it runs; until then the page stood in another dark. Same colours from the first moment.
    const saved = JSON.parse(s.getItem('advancedTheming') || '{}');
    for (const [k, v] of Object.entries(saved.dark || saved)) if (k.startsWith('--') && typeof v === 'string') document.documentElement.style.setProperty(k, v);
    document.documentElement.toggleAttribute('data-early', !!(saved.dark || saved)['--background'] && !location.pathname.startsWith('/embed/'));
  } catch {}
  // The app draws nothing at all until a search or a tag has its answer (1 to 2 s): the list's own shape stands there meanwhile.
  // clean.css shows it only after 0.25 s, so quick pages never flash it, and drops it the moment the app draws.
  if (/^\/(search|hashtag)\/./.test(location.pathname)) addEventListener('DOMContentLoaded', () => {
    const wait = document.createElement('div'); wait.id = 'clean-wait'; wait.setAttribute('aria-busy', 'true');
    wait.innerHTML = '<i></i><div>' + '<article><b></b><p></p><p></p></article>'.repeat(18) + '</div>';
    document.body.append(wait);
  });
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

/* The app cuts names to 12 or 14 letters. YouTube's answers hold the full ones: channel id to name, used on the watch page. */
const cleanNames = new Map();
/* Live now. The app never reads it from YouTube's lists: a live video stood there with no length, no date and no word why. */
const cleanLive = new Set();

/* Languages: a video keeps its original voice and English, never another dub. Captions list only English; a video without any
   gets YouTube's own English translation of its captions. */
(() => {
  const real = window.fetch, en = s => /^en\b/i.test(s || '');
  window.fetch = async function (u) {
    const r = await real.apply(window, arguments);
    if (r.ok && /youtubei%2Fv1%2F(search|browse|next)/.test(u?.url || u)) r.clone().text().then(t => {
      if (!/_STYLE(_TYPE)?_LIVE/.test(t)) return;
      let live = false; // JSON.parse hands over the inside of a thing before the thing itself, so a live mark belongs to the next video that closes.
      JSON.parse(t, (k, v) => {
        if (/^(BADGE_STYLE_TYPE_LIVE_NOW|THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE)$/.test(v)) live = true;
        const id = v && typeof v === 'object' && (v.thumbnailOverlays ? v.videoId : v.contentId);
        if (id) { if (live) cleanLive.add(id); live = false; }
        return v;
      });
    }).catch(() => {});
    if (!r.ok || !String(u?.url || u).includes('youtubei%2Fv1%2Fplayer')) return r;
    try {
      const j = await r.clone().json(), s = j.streamingData, c = j.captions?.playerCaptionsTracklistRenderer, all = c?.captionTracks || [];
      if (j.videoDetails?.channelId) cleanNames.set(j.videoDetails.channelId, j.videoDetails.author);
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

/* Numbers. The app turns every count into a number in one place, by dropping all but the digits (replace(/\D+/g, '')): "15.8M subscribers" became 158.
   Read K, M and B there, which covers comments, likes, replies, channels, views and playlists at once. */
(() => {
  const real = String.prototype.replace, short = /^\s*(\d+(?:[.,]\d+)?)\s?([KMB])\b/;
  String.prototype.replace = function (a, b) {
    const m = b === '' && a?.source === '\\D+' && short.exec(this);
    return m ? String(Math.round(parseFloat(m[1].split(',').join('.')) * { K: 1e3, M: 1e6, B: 1e9 }[m[2]])) : real.call(this, a, b);
  };
})();

/* A channel's tabs are links to #video, #shorts and so on: each one became a step in the browser's history that changes nothing, so Back had to be
   pressed once per tab before it left the channel. The click still works the app's own switch. */
addEventListener('click', e => { if (e.target.closest?.('.tabs > a[href^="#"]')) e.preventDefault(); }, true);

/* Marks the watch page before the app draws it, so its layout is there from the first moment. */
(() => {
  const mark = () => {
    document.documentElement.toggleAttribute('data-watch', location.pathname.startsWith('/watch/'));
    // On a phone the open search field takes the place of the queue and settings buttons. It stays with its results; any other page closes it.
    if (!location.pathname.startsWith('/search/')) document.querySelector('.mobile-search-container button')?.click();
  };
  for (const f of ['pushState', 'replaceState']) { const real = history[f]; history[f] = function () { const r = real.apply(this, arguments); mark(); return r; }; }
  addEventListener('popstate', mark); mark();
})();

/* Player bar (SPEC.md 2026-12-30): play, sound, time | speed, quality, CC, fullscreen. Speed and quality are small wheels, CC a plain switch.
   They work the app's own controls: speed is the video's own, quality and captions press the buttons of the app's menus, which stay closed to the eye. */
const cleanBar = (() => {
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), still = matchMedia('(prefers-reduced-motion: reduce)');
  // The player reads clicks on itself as play and pause.
  const own = el => { for (const t of ['click', 'dblclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) el.addEventListener(t, e => e.stopPropagation(), { passive: true }); return el; };

  // Highest on top; pulled down or scrolled up = higher; a click goes to `rest` (1x, Auto) and back to the last one.
  const wheel = (cls, label, unit, live, pick) => {
    const el = own(document.createElement('span')); el.className = 'clean-wheel ' + cls; el.tabIndex = 0;
    for (const [k, v] of [['role', 'slider'], ['aria-label', label], ['aria-orientation', 'vertical'], ['aria-valuemin', 0]]) el.setAttribute(k, v);
    let L = [], items = [], home = 0, rest = 0, last = 0, pos = 0, to = 0, v = 0, y = null, from = 0, pulled = false, near = 0, want = 0, run = 0, time = 0, roll = 0;
    const draw = () => {
      const i = clamp(Math.round(pos), 0, L.length - 1);
      el.setAttribute('aria-valuenow', i); el.setAttribute('aria-valuetext', L[i] + unit); el.toggleAttribute('data-changed', pulled || to !== home);
      items.forEach((s, j) => { const d = pos - j, a = Math.abs(d); s.style.transform = `translateY(${d * 20}px) scale(${Math.max(.7, 1 - a * .2)})`; s.style.opacity = a < 1 ? 1 - a * (1 - .5 * near) : Math.max(0, .5 * near * (2 - a)); });
    };
    // Settles without overshoot, at the same speed on every screen (steps of 1/120 s).
    const loop = t => {
      for (let n = clamp(Math.round((t - time) / 8.333), 1, 6); n--;) { near += (want - near) * .11; if (y === null) { v = (v + (to - pos) * .0358) * .7071; pos += v; } }
      time = t;
      if (Math.abs(want - near) < .01) near = want;
      const done = y === null && near === want && Math.abs(to - pos) < .002 && Math.abs(v) < .002;
      if (done) { pos = to; v = 0; }
      draw(); run = done ? 0 : requestAnimationFrame(loop);
    };
    const wake = () => { if (still.matches || document.hidden) { if (y === null) pos = to; near = want; draw(); } else if (!run) { time = performance.now(); run = requestAnimationFrame(loop); } };
    const go = (i, send = true) => { i = clamp(Math.round(i), 0, L.length - 1); const moved = i !== to; to = i; if (to !== rest) last = to; if (send && moved) pick(L[to]); wake(); };
    const over = e => { const r = el.getBoundingClientRect(); return e.pointerType === 'mouse' && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; };
    el.onpointerenter = () => { want = 1; el.dispatchEvent(new Event('wanted')); wake(); };
    el.onpointerleave = () => { if (y === null) { want = 0; wake(); } };
    el.onpointerdown = e => { if (e.button) return; y = e.clientY; from = pos; v = 0; pulled = false; want = 1; el.setPointerCapture(e.pointerId); wake(); };
    el.onpointermove = e => {
      if (y === null) return;
      let d = e.clientY - y;
      if (!pulled && Math.abs(d) > 4) { pulled = true; y += Math.sign(d) * 4; d = e.clientY - y; }
      if (!pulled) return;
      pos = clamp(from + d / 20, 0, L.length - 1); if (live) go(pos); wake();
    };
    el.onpointerup = el.onpointercancel = e => {
      if (y === null) return;
      y = null; if (!over(e)) want = 0;
      const was = pulled; pulled = false;
      if (was || e.type !== 'pointerup') go(pos); else go(to === rest ? last : rest);
      el.blur(); // or the next Space would land here instead of pausing
    };
    el.addEventListener('wheel', e => { e.preventDefault(); e.stopPropagation(); roll += e.deltaY * (e.deltaMode ? 20 : 1); if (Math.abs(roll) >= 40) { go(to - Math.sign(roll)); roll = 0; } }, { passive: false });
    el.onkeydown = e => {
      const d = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (!d && e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault(); e.stopPropagation(); go(d ? to + d : to === rest ? last : rest);
    };
    el.set = (list, at, homeAt, restAt, lastAt) => {
      if (list.join() !== L.join()) {
        L = list; el.setAttribute('aria-valuemax', L.length - 1);
        el.replaceChildren(...(unit ? [Object.assign(document.createElement('b'), { textContent: unit, ariaHidden: true })] : []), ...(items = L.map(t => Object.assign(document.createElement('span'), { textContent: t }))));
        pos = at; v = 0; last = lastAt;
      }
      home = homeAt; rest = restAt; if (y === null) { to = at; if (to !== rest) last = to; } wake();
    };
    return el;
  };

  // A menu of the app, worked without being seen: opened in place (no focus, no backdrop), used, closed.
  const nav = '#player-controls > nav > nav:last-child', icon = b => b.querySelector(':scope > i')?.textContent.trim();
  const inMenu = async (b, use) => {
    const d = b?.nextElementSibling; if (d?.localName !== 'dialog' || d.open) return;
    const flush = async () => { for (let i = 0; i < 12; i++) await 0; };
    d.dataset.quiet = ''; d.showModal = () => d.setAttribute('open', ''); d.focus = () => {};
    try { b.click(); await flush(); return await use(() => [...d.querySelectorAll('.popup-body button')], flush); }
    finally { d.close(); delete d.showModal; delete d.focus; setTimeout(() => delete d.dataset.quiet, 400); }
  };
  const settings = () => [...document.querySelectorAll(nav + ' > button')].find(b => icon(b) === 'settings');
  const caps = () => [...document.querySelectorAll(nav + ' > button[aria-haspopup]')].find(b => b.dataset.b === 'closed_caption');

  // Quality: the app names a track by its height. Films are lower than their class (800 is a 1080 one), upright videos higher (1920 is a 1080 one).
  const rungs = [360, 480, 720, 1080, 1440, 2160];
  const rung = (h, v) => { const r = v.videoWidth / v.videoHeight || 16 / 9, n = r > 16 / 9 ? h * r * 9 / 16 : r < 1 ? h * r : h; return rungs.reduce((a, b) => Math.abs(Math.log(b / n)) < Math.abs(Math.log(a / n)) ? b : a); };
  const heights = list => list().map(b => [+/^\s*(\d+)p\s*$/.exec(b.querySelector('.label')?.textContent)?.[1], b]).filter(x => x[0]);
  const openQuality = async (list, flush) => { list().find(b => icon(b) === 'high_quality')?.click(); await flush(); };

  // The app's "Auto" hands the player `abr: true` where `abr: { enabled: true }` is meant, so it is refused: Auto never comes back on, and a picked quality never turns it off.
  // The player lists the keys of what it gets before it reads them; for this one click that is where the right value goes in.
  const adapt = (b, on) => {
    const keys = Object.keys;
    Object.keys = o => { if (o?.abr === true) o.abr = { enabled: on }; return keys(o); };
    try { b?.click(); } finally { Object.keys = keys; }
  };

  const build = () => {
    const row = document.querySelector(nav), v = document.querySelector('#player-container video');
    if (!row || !v || row.querySelector('.clean-wheel') || !settings()) return;
    const speeds = [.25, .5, 1, 1.5, 2];
    const speed = wheel('speed', 'Playback speed', 'x', true, x => { v.playbackRate = +x; });
    // Keys can land between the stops (1.25x): that value then stands in the list as long as it is on.
    // The player holds a loading video at speed 0: that is no speed anyone picked.
    let rate = 1;
    const drawSpeed = () => { const r = rate = v.playbackRate || rate, L = speeds.includes(r) ? speeds : [...speeds, r].sort((a, b) => a - b), one = L.indexOf(1); speed.set(L.map(String), L.indexOf(r), one, one, L.indexOf(1.5)); };
    v.addEventListener('ratechange', drawSpeed); drawSpeed();

    // What is on: the default from the settings until something is picked. The app's own label can't say it: it names the track that plays, also on Auto, and keeps the last video's.
    let first = '', now = '', busy = false;
    const quality = wheel('quality', 'Quality', '', false, async x => {
      busy = true; now = x;
      await inMenu(settings(), async (list, flush) => {
        await openQuality(list, flush);
        adapt(list()[0], x === 'Auto');
        if (x === 'Auto') return;
        await flush(); await openQuality(list, flush);
        const at = heights(list);
        (at.find(([h]) => String(rung(h, v)) === x) || at[0])?.[1].click();
      }).catch(() => {});
      busy = false;
    });
    const read = async () => {
      if (busy) return;
      const all = await inMenu(settings(), async (list, flush) => { await openQuality(list, flush); return heights(list).map(x => x[0]); }).catch(() => {});
      if (!all?.length || busy) return;
      const use = all.filter(h => h * Math.min(1, v.videoWidth / v.videoHeight || 1) >= 300 && rung(h, v) * 1.5 > h * Math.min(1, v.videoWidth / v.videoHeight || 1));
      const names = use.length ? [...new Set(use.map(h => String(rung(h, v))))] : all.slice(0, 1).map(String);
      const L = [...names.sort((a, b) => a - b), 'Auto'], auto = L.length - 1;
      if (!now) { let d; try { d = +JSON.parse(localStorage.getItem('defaultQuality')); } catch {} now = d ? names.findLast(n => +n <= d) || names[0] : 'Auto'; first = now; }
      const at = L.includes(now) ? L.indexOf(now) : auto;
      quality.set(L, at, Math.max(0, L.indexOf(first)), auto, at !== auto ? at : L.includes('1080') ? L.indexOf('1080') : Math.max(0, auto - 1));
    };
    quality.set(['Auto'], 0, 0, 0, 0);
    v.addEventListener('emptied', () => { now = ''; });
    v.addEventListener('canplay', () => { if (!now) read(); }); // once per video, not after every jump
    quality.addEventListener('wanted', read); if (v.readyState > 2) read();

    const cc = own(document.createElement('button')); cc.type = 'button'; cc.className = 'clean-cc'; cc.innerHTML = '<span>CC</span>'; cc.setAttribute('aria-label', 'Captions');
    const layer = document.querySelector('#captions'), drawCc = () => { cc.hidden = !caps(); cc.setAttribute('aria-pressed', !layer?.classList.contains('hide')); };
    cc.onclick = () => { const on = cc.getAttribute('aria-pressed') === 'true'; inMenu(caps(), async list => { const all = list().filter(b => !b.querySelector(':scope > i:first-child') || icon(b) === 'check'); all[on ? 0 : 1]?.click(); }); cc.blur(); };
    if (layer) new MutationObserver(drawCc).observe(layer, { attributes: true, attributeFilter: ['class'] });

    // The sound icon mutes; its slider slides out while pointed at.
    const box = document.querySelector('#player-controls .volume-control'), horn = box?.querySelector('i');
    const drawSound = () => box?.toggleAttribute('data-muted', v.muted || !v.volume);
    if (horn) { own(horn).addEventListener('click', () => { v.muted = !v.muted; }); let loud = v.volume; v.addEventListener('volumechange', () => { if (v.muted && v.volume !== loud) v.muted = false; loud = v.volume; drawSound(); }); drawSound(); }

    // Names the app's icons, so that clean.css can draw them all in one style.
    const bar = row.parentElement, name = () => { bar.querySelectorAll(':scope > nav i').forEach(i => { if (i.closest('dialog')) return; const n = i.textContent.trim(); i.dataset.i = n; const b = i.parentElement; if (b.localName === 'button') b.dataset.b = n; }); bar.querySelectorAll('button:has(> progress)').forEach(b => { b.dataset.b = 'closed_caption'; }); drawCc(); };
    row.append(speed, quality, cc); name();
    new MutationObserver(name).observe(bar, { childList: true, subtree: true, characterData: true });
  };

  // + and - make the captions bigger or smaller, on top of the size that fits the player. Remembered.
  const root = document.documentElement; let size = 1;
  try { size = clamp(+localStorage.getItem('clean-cc') || 1, .5, 2); } catch {}
  root.style.setProperty('--clean-cc', size);
  addEventListener('keydown', e => {
    const d = { '+': 1, '=': 1, '-': -1, _: -1 }[e.key];
    if (!d || e.ctrlKey || e.metaKey || e.altKey || !document.querySelector('#captions:not(.hide)') || e.target.isContentEditable || e.target.closest?.('input, textarea, select, dialog')) return;
    e.preventDefault(); size = clamp(Math.round((size + d * .1) * 10) / 10, .5, 2); root.style.setProperty('--clean-cc', size);
    try { localStorage.setItem('clean-cc', size); } catch {}
  }, true);
  return build;
})();

/* Beside the video: Videos, About (date and description) and Transcript. On narrow pages the last two open under the channel line.
   About is a copy of the app's description; the transcript is the app's own. */
const cleanSide = (() => {
  const root = document.documentElement, $ = s => document.querySelector(s), names = { '': 'Videos', about: 'About', transcript: 'Transcript' };
  let side = '', page = '', pressed = 0;
  const choose = s => { side = s; draw(); };
  const draw = () => {
    if (page !== location.pathname) { page = location.pathname; side = ''; }
    root.toggleAttribute('data-side', !!side); if (side) root.setAttribute('data-side', side);
    const box = $('main > .grid > .recommended'); if (!box) return;
    let tabs = box.querySelector(':scope > .clean-tabs');
    if (!tabs) {
      tabs = document.createElement('div'); tabs.className = 'clean-tabs'; tabs.setAttribute('role', 'tablist');
      for (const k in names) { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = names[k]; b.setAttribute('role', 'tab'); b.onclick = () => choose(side === k && innerWidth < 994 ? '' : k); tabs.append(b); }
      box.prepend(tabs);
    }
    for (const b of tabs.children) { const on = String(b.dataset.k === side); if (b.getAttribute('aria-selected') !== on) b.setAttribute('aria-selected', on); }
    const text = $('.description > div'), date = $('#description nav > .max > span:last-of-type')?.firstChild?.data?.trim() || '';
    let about = box.querySelector(':scope > .clean-about');
    if (side === 'about' && text) {
      if (!about) { about = document.createElement('div'); about.className = 'clean-about'; about.innerHTML = '<p></p><div></div>'; tabs.after(about); }
      const [p, d] = about.children; if (p.textContent !== date) p.textContent = date;
      if (about.from !== text.innerHTML) { about.from = text.innerHTML; d.innerHTML = text.innerHTML; }
    } else about?.remove();
    const open = !!box.querySelector('.transcript-panel'), b = [...document.querySelectorAll('.video-buttons > button')].find(b => b.querySelector('i')?.textContent.trim() === 'description');
    if (b && open !== (side === 'transcript') && performance.now() - pressed > 200) { pressed = performance.now(); b.click(); }
    // One language is left (clean.js keeps English): no need to ask for it.
    const pick = box.querySelector('.transcript-panel:not([data-picked])'), options = pick?.querySelectorAll('[role="option"]');
    if (options?.length > 1) { pick.dataset.picked = options.length; options[1].click(); }
    // A video without captions has no transcript.
    if ($('#player-controls button[data-b="settings"]')) root.toggleAttribute('data-no-cc', !$('#player-controls button[data-b="closed_caption"]'));
  };
  return draw;
})();

/* Comments, tab names and the watch page's clicks. */
(() => {
  const $ = s => document.querySelector(s), watch = () => /^\/watch\//.test(location.pathname);
  // YouTube's exact comment total is in the same answer as the rounded one the app shows.
  const fix = t => {
    const total = t.match(/"commentsHeaderRenderer":\{"countText":\{"runs":\[\{"text":"([\d,]+)"/);
    if (total) t = t.replace(/("commentsCount":\{"runs":\[\{"text":")[^"]*/, '$1' + total[1]);
    // Replies: YouTube sends their link as "contents" and the replies bare; the app only knows "subThreads" and wrapped ones, so it showed none.
    return t.includes('"commentRepliesRenderer":{') || t.includes('"commentViewModel":{') ? JSON.stringify(JSON.parse(t, (k, v) => {
      if (k === 'author' && v.displayName && v.channelId) cleanNames.set(v.channelId, v.displayName);
      if (k === 'commentRepliesRenderer' && !v.subThreads && v.contents?.[0]?.continuationItemRenderer) v.subThreads = v.contents;
      return k === 'continuationItems' && Array.isArray(v) ? v.map(i => i.commentViewModel ? { commentThreadRenderer: { commentViewModel: { commentViewModel: i.commentViewModel } } } : i) : v;
    })) : t;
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
    const token = b.match(/"continuation":"([^"]+)"/)?.[1], kept = pages.get(token), json = { headers: { 'content-type': 'application/json' } };
    if (kept) return new Response(kept.text(), json);
    const at = asked; asked = null;
    const r = await real.apply(window, arguments);
    if (r.ok && at) {
      const page = replies(fix(await r.text())), all = { ...page, u, o, token, text() { page.list.splice(0, page.list.length, ...this.items); return JSON.stringify(page.j); } };
      pages.set(token, all); threads.set(at, all);
      return new Response(all.text(), json);
    }
    return r.ok ? new Response(fix(await r.text()), { status: r.status, headers: { 'content-type': 'application/json' } }) : r;
  };
  // The app opens only the first ten replies. "more replies" fetches the next page, then has the app draw the thread again from what is kept here.
  const pages = new Map(), threads = new WeakMap(); let asked = null;
  const replies = t => {
    const j = JSON.parse(t), list = j.onResponseReceivedEndpoints?.map(e => e.appendContinuationItemsAction?.continuationItems).find(Boolean) || [];
    const c = list.find(i => i.continuationItemRenderer)?.continuationItemRenderer, go = c?.button?.buttonRenderer?.command || c?.continuationEndpoint;
    return { j, list, texts: j.frameworkUpdates?.entityBatchUpdate?.mutations || [], items: list.filter(i => !i.continuationItemRenderer), next: go?.continuationCommand?.token };
  };
  addEventListener('click', e => { const b = e.target.closest?.('.comment.border > .comment-header button.replies'); if (b && !b.closest('.comment').querySelector('.comment')) asked = b.closest('.comment'); }, true);
  const moreReplies = () => document.querySelectorAll('.comment.border').forEach(c => {
    const all = threads.get(c), old = c.querySelector(':scope > .clean-more'), open = c.querySelector(':scope > .comment');
    if (!open || !all?.next) { old?.remove(); return; }
    if (old) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'clean-more'; b.textContent = 'more replies';
    b.onclick = async () => {
      b.disabled = true;
      try {
        const r = await fetch(all.u, { ...all.o, body: all.o.body.replace(all.token, all.next) }); if (!r.ok) throw r.status;
        const page = replies(await r.text()); all.items.push(...page.items); all.texts.push(...page.texts); all.next = page.next; // the texts travel apart from the list
        const box = $('main.root'), y = box.scrollTop, nap = () => new Promise(go => setTimeout(go, 16)), press = () => c.querySelector(':scope > .comment-header button.replies').click();
        press(); await nap(); press();
        for (let i = 0; i < 100 && !c.querySelector(':scope > .comment'); i++) await nap();
        box.scrollTop = y;
      } catch { b.textContent = 'could not load, try again'; b.disabled = false; }
    };
    c.append(b);
  });
  // One rule for every count: whole from 10 up, one decimal below ("20M", "1.9B", "433K"). The exact total stays in the tooltip.
  const short = n => { let i = 0; while (n >= 999.5 && i < 3) { n /= 1e3; i++; } return (n < 9.95 ? Math.round(n * 10) / 10 : Math.round(n)) + ['', 'K', 'M', 'B'][i]; };
  const counts = () => {
    const main = $('main'), walk = main && document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    for (let t; t = walk?.nextNode();) {
      const m = /^(\s*)(\d[\d,]*(?:\.\d+)?)([KMB]?)(\s+(?:views|subscribers|likes|comments|videos|replies)\s*)?$/.exec(t.data);
      if (!m || !(m[3] || (m[4] && m[2].length > 3)) || t.parentElement.closest('.description, .comment-info > p, h5, .video-title, .tooltip, #player-container, input')) continue;
      const n = m[2].split(',').join('') * { '': 1, K: 1e3, M: 1e6, B: 1e9 }[m[3]], to = m[1] + short(n) + (m[4] || '');
      if (to !== t.data) { if (m[2].includes(',')) t.parentElement.title = t.data.trim(); t.data = to; }
    }
  };
  // Views stand with the likes, as an icon and a number. The exact count is in the tooltip.
  const views = () => {
    const row = $('.video-actions-row'), all = row && /[\d,.\s]*\d/.exec($('#description .tooltip')?.textContent)?.[0].trim(); if (!all) return;
    let el = row.querySelector('.clean-views');
    if (!el) { el = document.createElement('span'); el.className = 'clean-views'; el.innerHTML = '<i></i><b></b>'; row.append(el); }
    const n = short(+all.replace(/\D/g, '')); if (el.title !== all + ' views') { el.title = all + ' views'; el.lastChild.textContent = n; }
  };
  // Replies: a bubble and the number; the app drops the number while they are open.
  const bubbles = () => document.querySelectorAll('.comment-actions > .replies').forEach(b => {
    const c = b.closest('.comment'), n = /\d[\d.,]*[KMB]?/.exec(b.textContent)?.[0], open = !n; if (n) c.dataset.replies = n;
    const all = c.dataset.replies || ''; if (b.dataset.n !== all) { b.dataset.n = all; b.setAttribute('aria-label', all + ' replies'); }
    if (b.getAttribute('aria-expanded') !== String(open)) b.setAttribute('aria-expanded', open);
  });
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
    const n = a in names ? names[a] : a[0].toUpperCase() + a.slice(1), t = (typeof n === 'function' ? n(b) : n)?.replace(/\s+/g, ' ').trim(); // as the browser stores it, else this would set it forever
    if (t && document.title !== t) document.title = t;
  };
  const tick = () => {
    // A page that failed shows a sad face and an error number, with no way on.
    const failed = $('main.root > div[style*="90px"]');
    if (failed && !failed.querySelector('.clean-retry')) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'clean-retry'; b.textContent = 'Try again'; b.onclick = () => location.reload();
      failed.append(b);
    }
    wait = 0; more(); name(); cleanBar(); cleanSide(); views(); moreReplies(); counts(); bubbles();
    document.querySelectorAll('.comment-info > .author > .bold, .video-meta .author-text > .bold').forEach(b => {
      const full = cleanNames.get(b.closest('a')?.pathname.split('/')[2]), t = [...b.childNodes].find(n => n.nodeType === 3 && n.data.trim());
      if (full && t?.data.trim().endsWith('...')) t.data = full;
    });
    document.querySelectorAll('.recommended .thumbnail-details .bold:not([title])').forEach(b => { b.title = b.textContent.trim(); });
    const sub = $('.video-meta .author .group > button:not(.circle)'); if (sub && sub.title !== sub.textContent.trim()) sub.title = sub.textContent.trim();
    if (cleanLive.size) document.querySelectorAll('main a.thumbnail[href*="/watch/"]').forEach(a => {
      const live = cleanLive.has(a.pathname.split('/')[2]), on = a.querySelector('.clean-live');
      if (live === !!on) return;
      if (!live) { on.remove(); return; }
      const b = document.createElement('div'); b.className = 'absolute right bottom small-margin white-text small-text thumbnail-corner clean-live'; b.textContent = 'LIVE'; a.append(b);
      const n = [...a.closest('article, .recommended-item')?.querySelectorAll('.author-details span, .details p') || []].find(e => /\d[KMB]?\s*•\s*$/.test(e.textContent)); if (n) n.firstChild.data = n.textContent.replace(/\s*•\s*$/, ' watching');
    });
    // Emoji pictures come from youtube.com, which refuses them here (broken images). Their text is the emoji itself.
    document.querySelectorAll('.comment-info img[src*="/s/gaming/emoji/"], .description img[src*="/s/gaming/emoji/"]').forEach(i => i.replaceWith(i.alt));
    // The app never reads a playlist's length in lists and writes 0 on all of them.
    document.querySelectorAll('.thumbnail-corner').forEach(e => { e.style.display = /^\s*0\s/.test(e.textContent) ? 'none' : ''; });
    // 78000 is YouTube's rounded 78K, so show it that way.
    document.querySelectorAll('.comment-actions > p:not([data-short])').forEach(p => {
      const text = p.parentElement.previousElementSibling; if (text?.scrollHeight > text?.clientHeight + 4) text.dataset.long = 1;
      p.dataset.short = 1; const x = p.lastChild, n = +x.data?.replace(/\D/g, '');
      if (n >= 1e3) x.data = ' ' + short(n);
    });
  };
  addEventListener('click', e => {
    const t = e.target, p = t.closest?.('.comment-info')?.querySelector(':scope > p[data-long]'), title = t.closest?.('h5:has(+ .video-meta)');
    if (getSelection().toString() || t.closest?.('a, button')) return;
    if (p && (p.contains(t) || t === p.nextElementSibling)) p.dataset.open = 1;
    else if (title) navigator.clipboard?.writeText('https://www.youtube.com/watch?v=' + location.pathname.split('/')[2]).then(() => { title.dataset.copied = 1; setTimeout(() => delete title.dataset.copied, 1500); }, () => {});
  });
  let wait = 0;
  new MutationObserver(() => { wait ||= setTimeout(tick, 100); if ($('main > .grid > .recommended:not(:has(> .clean-tabs))')) cleanSide(); }).observe(document, { childList: true, subtree: true });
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
