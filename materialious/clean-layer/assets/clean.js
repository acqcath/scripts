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

/* The app cuts names to 12 or 14 letters. YouTube's answers hold the full ones: channel id to name, used on the watch page. */
const cleanNames = new Map();

/* Languages: a video keeps its original voice and English, never another dub. Captions list only English; a video without any
   gets YouTube's own English translation of its captions. */
(() => {
  const real = window.fetch, en = s => /^en\b/i.test(s || '');
  window.fetch = async function (u) {
    const r = await real.apply(window, arguments);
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

/* Marks the watch page before the app draws it, so its layout is there from the first moment. */
(() => {
  const mark = () => document.documentElement.toggleAttribute('data-watch', location.pathname.startsWith('/watch/'));
  for (const f of ['pushState', 'replaceState']) { const real = history[f]; history[f] = function () { const r = real.apply(this, arguments); mark(); return r; }; }
  addEventListener('popstate', mark); mark();
})();

/* The player reads clicks on itself as play and pause: our own controls keep theirs. */
const cleanQuiet = box => { for (const t of ['click', 'dblclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) box.addEventListener(t, e => e.stopPropagation(), { passive: true }); };

/* Theatre mode in the player bar, before fullscreen. It presses the app's own button, which is hidden under the video. */
const cleanWide = () => {
  const row = document.querySelector('#player-controls > nav > nav:last-child'), own = document.querySelector('.video-buttons > button.m.l');
  let box = row?.querySelector('.clean-wide');
  if (row && own && !box) {
    box = document.createElement('span'); box.className = 'clean-wide'; box.innerHTML = '<button type="button" title="Theatre mode" aria-label="Theatre mode"><i>width_wide</i></button>';
    box.firstChild.onclick = () => document.querySelector('.video-buttons > button.m.l')?.click();
    cleanQuiet(box); row.querySelector(':scope > button:last-of-type').before(box);
  }
  box?.toggleAttribute('data-on', !!own && !own.classList.contains('surface-container-highest'));
};

/* Speed in the player bar (from Alex's old layout): "1x" opens a slider above it. It sets the video itself, so the app's own menu and keys stay in step. */
const cleanSpeed = () => {
  const row = document.querySelector('#player-controls > nav > nav:last-child'), v = document.querySelector('#player-container video');
  if (!row?.firstElementChild || !v || row.querySelector('.clean-speed')) return;
  const box = document.createElement('span'); box.className = 'clean-speed';
  box.innerHTML = '<button type="button" aria-label="Playback speed"></button><input type="range" min="0.25" max="3" step="0.25" aria-label="Playback speed">';
  const [b, range] = box.children, draw = () => {
    b.textContent = v.playbackRate + 'x'; range.value = v.playbackRate; box.toggleAttribute('data-changed', v.playbackRate !== 1);
    range.style.setProperty('--at', (range.value - range.min) / (range.max - range.min) * 100 + '%');
  };
  b.onclick = () => box.toggleAttribute('data-open');
  range.oninput = () => { v.playbackRate = +range.value; };
  range.onchange = () => range.blur();
  v.addEventListener('ratechange', draw); draw();
  cleanQuiet(box);
  row.firstElementChild.after(box);
};
document.addEventListener('click', e => { const open = document.querySelector('.clean-speed[data-open]'); if (open && !open.contains(e.target)) open.removeAttribute('data-open'); }, true);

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
    wait = 0; more(); name(); cleanSpeed(); cleanWide(); moreReplies(); counts();
    document.querySelectorAll('.comment-info > .author > .bold, .video-meta .author-text > .bold').forEach(b => {
      const full = cleanNames.get(b.closest('a')?.pathname.split('/')[2]), t = [...b.childNodes].find(n => n.nodeType === 3 && n.data.trim());
      if (full && t?.data.trim().endsWith('...')) t.data = full;
    });
    document.querySelectorAll('.recommended .thumbnail-details .bold:not([title])').forEach(b => { b.title = b.textContent.trim(); });
    const sub = $('.video-meta .author .group > button:not(.circle)'); if (sub && sub.title !== sub.textContent.trim()) sub.title = sub.textContent.trim();
    const about = $('.description'); // nothing to open: no "more"
    about?.closest('details').toggleAttribute('data-short', !about.textContent.trim());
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
