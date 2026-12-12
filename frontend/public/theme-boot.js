// Match initialState before first paint, even if storage is unavailable.
(function () {
  var params = new URLSearchParams(location.search);
  var mode = params.get('mode');
  var tab = params.get('tab');
  // Profile aliases are resolved by the app and take precedence over a tab link.
  if (!params.has('profile') && ['intake', 'triage', 'oscal', 'eval', 'tines', 'knowledge'].includes(tab)) {
    document.documentElement.dataset.tab = tab;
  }
  var theme;
  if (mode === 'night' || mode === 'dark') theme = 'dark';
  else if (mode === 'day' || mode === 'light') theme = 'light';
  else {
    try {
      var raw = localStorage.getItem('vendoraudit:v1:state');
      var saved = raw && JSON.parse(raw);
      if (saved && saved.v === 1 && saved.seed === 20261207) theme = saved.theme;
    } catch (e) {
      /* Use the default light theme. */
    }
  }
  if (theme === 'dark' || theme === 'light') {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
  }
})();
