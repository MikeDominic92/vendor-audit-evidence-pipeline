// Applies the saved theme before first paint (external file so CSP can forbid inline scripts).
(function () {
  try {
    var raw = localStorage.getItem('vendoraudit:v1:state');
    var theme = raw ? JSON.parse(raw).theme : null;
    if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme;
  } catch (e) {
    /* storage unavailable: light sheet */
  }
})();
