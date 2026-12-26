/* Alex's Materialious layer (acqcath/scripts, materialious/). Only built-in settings, set once per browser.
   Browsers give Materialious separate, empty storage on every site it is embedded in, so this runs there too. */
(() => {
  // Dark Reader's own opt-out: the app is already dark, and it recolours the theme.
  document.head.append(Object.assign(document.createElement('meta'), { name: 'darkreader-lock' }));
  try {
    const s = localStorage, n = 'clean-tries', tries = +sessionStorage.getItem(n) || 0;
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
    const setup = has('backendInUse', '"yt"') || /https?:/.test(s.getItem('invidiousInstance') || '');
    // Once seen in place it is marked done, so a theme picked later in Settings stays.
    if (has('advancedTheming', '#585b70') && has('advancedTheming', c[0])) s.setItem('clean-theme', '1');
    const theme = s.getItem('clean-theme') === '1';
    if ((setup && theme) || tries > 2) return;
    if (!setup) s.setItem('backendInUse', '"yt"');
    if (!theme) s.setItem('advancedTheming', JSON.stringify(t));
    sessionStorage.setItem(n, tries + 1);
    const first = new URL(performance.getEntriesByType('navigation')[0].name);
    location.replace(first.pathname.endsWith('/setup') ? '/' : first.href);
  } catch {}
})();
