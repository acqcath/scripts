/* Skips the first-run setup. Browsers give Materialious separate, empty storage on every site it is embedded in,
   so without this the setup screen covers the video on each new site. Picks what setup's "Use YouTube directly" picks. */
(() => {
  try {
    const s = localStorage, k = 'clean-setup-tries', tries = +sessionStorage.getItem(k) || 0;
    if (s.getItem('backendInUse') === '"yt"' || /https?:/.test(s.getItem('invidiousInstance') || '') || tries > 2) return;
    s.setItem('backendInUse', '"yt"');
    sessionStorage.setItem(k, tries + 1);
    const first = new URL(performance.getEntriesByType('navigation')[0].name);
    location.replace(first.pathname.endsWith('/setup') ? '/' : first.href);
  } catch {}
})();
