// 2.11: modo claro / oscuro. Se aplica antes de pintar para que no parpadee.
(function () {
  var K = 'dzts-theme';
  function get() { try { return localStorage.getItem(K) || 'dark'; } catch (_) { return 'dark'; } }
  function apply(t) { document.documentElement.classList.toggle('light', t === 'light'); }
  apply(get());
  window.DZTheme = {
    get: get,
    set: function (t) { try { localStorage.setItem(K, t); } catch (_) { } apply(t); },
    toggle: function () { var t = get() === 'light' ? 'dark' : 'light'; this.set(t); return t; }
  };
})();
