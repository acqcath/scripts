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
  } catch {}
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
