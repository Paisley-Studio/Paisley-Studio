/* =========================================================
   Paisley Studio: light and dark mode (every public page)
   -----------------------------------------------------------
   Load in <head>, before the page paints, with css/paisley-ui.css:
     <link rel="stylesheet" href="/css/paisley-ui.css?v=1" />   (after the page's own <style>)
     <script src="/js/ui/theme.js?v=1"></script>
   Light is the default; visitors switch with the moon/sun button in the header
   and the choice is remembered on that device (localStorage 'pz-theme').
   The button goes just before the mobile menu button (.nav-toggle), so it shows
   on phones and computers; a page without a header gets a floating one.

   PaisleyTheme.get()            'light' | 'dark'
   PaisleyTheme.set('dark')      switch (colours ease across)
   PaisleyTheme.toggle()
   window 'pz-themechange' event (detail: theme) for pages that draw colours in JS
========================================================= */
(function (g) {
  'use strict';
  if (g.PaisleyTheme) return;
  var KEY = 'pz-theme', META = { light: '#245F5A', dark: '#0D1715' };
  var root = document.documentElement;

  function stored() { try { return g.localStorage.getItem(KEY); } catch (e) { return null; } }
  function get() { return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function meta(t) { var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', META[t]); }

  /* before first paint: no flash of the wrong theme */
  root.setAttribute('data-theme', stored() === 'dark' ? 'dark' : 'light');

  var timer = null;
  function set(t) {
    t = t === 'dark' ? 'dark' : 'light';
    root.classList.add('pz-theme-switching');
    root.setAttribute('data-theme', t);
    try { g.localStorage.setItem(KEY, t); } catch (e) { }
    meta(t); paint();
    try { g.dispatchEvent(new CustomEvent('pz-themechange', { detail: t })); } catch (e) { }
    clearTimeout(timer);
    timer = setTimeout(function () { root.classList.remove('pz-theme-switching'); }, 450);
  }
  function toggle() { set(get() === 'dark' ? 'light' : 'dark'); }

  function label() { return get() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'; }
  function paint() {
    var list = document.querySelectorAll('.pz-theme-btn');
    for (var i = 0; i < list.length; i++) {
      list[i].innerHTML = '<i class="fas fa-' + (get() === 'dark' ? 'sun' : 'moon') + '" aria-hidden="true"></i>';
      list[i].setAttribute('aria-label', label()); list[i].title = label();
    }
  }
  function button(extra) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'pz-theme-btn' + (extra ? ' ' + extra : '');
    b.addEventListener('click', toggle);
    return b;
  }
  function mount() {
    if (document.querySelector('.pz-theme-btn')) return paint();
    var toggleBtn = document.querySelector('.site-header .nav-toggle, header .nav-toggle');
    var cta = document.querySelector('.header-cta');
    if (toggleBtn && toggleBtn.parentNode) toggleBtn.parentNode.insertBefore(button(), toggleBtn);
    else if (cta) cta.appendChild(button());
    else document.body.appendChild(button('pz-theme-float'));
    meta(get()); paint();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  g.PaisleyTheme = { get: get, set: set, toggle: toggle, mount: mount };
})(window);
