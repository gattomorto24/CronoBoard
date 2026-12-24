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

  /*
   * Publishing removes the previous version's files. If this page was stored before that and asks
   * for one of them, drop the stored copy of the app (never the boards) and load the current one.
   */
  addEventListener(
    'error',
    function (event) {
      var el = event.target;
      if (!(el instanceof HTMLScriptElement) || el.src.indexOf('/assets/') < 0 || !navigator.onLine) return;
      try {
        if (sessionStorage.getItem('cronoboard:reloaded')) return;
        sessionStorage.setItem('cronoboard:reloaded', '1');
      } catch {
        return;
      }
      var stale = function (key) {
        return key.indexOf('cronoboard-shell-') === 0;
      };
      var clear = function (keys) {
        return Promise.all(keys.filter(stale).map((key) => caches.delete(key)));
      };
      var again = function () {
        location.reload();
      };
      if (!('caches' in window)) return again();
      caches.keys().then(clear).then(again, again);
    },
    true,
  );
})();
