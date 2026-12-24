/* Applies the saved appearance before first paint so the theme never flashes. */
(function () {
  var root = document.documentElement;
  var saved = {};
  try {
    saved = JSON.parse(localStorage.getItem('cronoboard:boot') || '{}') || {};
  } catch {
    /* Storage can be blocked; the system appearance is a fine default. */
  }
  var dark = saved.theme === 'dark' || (saved.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.accent = saved.accent || 'blue';
  root.dataset.density = saved.density || 'comfortable';
  root.dataset.motion = saved.motion || 'system';
  if (saved.lang) root.lang = saved.lang;
})();
