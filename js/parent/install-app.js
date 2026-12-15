// Parent Portal app install prompt.
// Android / desktop Chrome / Edge: uses the browser's install prompt (beforeinstallprompt).
// iPhone / iPad Safari: shows the Share > Add to Home Screen steps (Apple has no install prompt).
// Hidden when already running as the app, and for 7 days after "Not now".
(function () {
  'use strict';
  if (window.__pzParentInstall) return;
  window.__pzParentInstall = true;

  var KEY = 'pz-parent-install-dismissed';
  var WAIT_DAYS = 7;
  var deferred = null;
  var box = null;

  function standalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  }
  function isIos() {
    var ua = navigator.userAgent || '';
    return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function snoozed() {
    try { var t = +localStorage.getItem(KEY) || 0; return t && (Date.now() - t) < WAIT_DAYS * 864e5; } catch (e) { return false; }
  }
  function snooze() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }

  function css() {
    if (document.getElementById('pz-install-css')) return;
    var s = document.createElement('style');
    s.id = 'pz-install-css';
    s.textContent =
      '#pz-install{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9000;width:min(440px,calc(100% - 24px));' +
      'background:#fff;border:1px solid rgba(38,51,49,.12);border-radius:16px;box-shadow:0 12px 32px rgba(36,95,90,.18);' +
      'padding:14px 16px;font-family:Quicksand,sans-serif;color:#263331;display:flex;gap:12px;align-items:flex-start;animation:pzIn .25s ease}' +
      '@keyframes pzIn{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}' +
      '#pz-install img{width:44px;height:44px;border-radius:10px;flex:none}' +
      '#pz-install .t{font-weight:800;font-size:.95rem;margin:0 0 2px}' +
      '#pz-install .d{font-size:.8rem;color:#5A6E6A;margin:0;line-height:1.45}' +
      '#pz-install .d i{color:#245F5A;margin:0 2px}' +
      '#pz-install .a{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}' +
      '#pz-install button{font:inherit;font-weight:700;font-size:.8rem;border-radius:999px;padding:7px 14px;cursor:pointer;border:1px solid rgba(38,51,49,.15);background:#fff;color:#263331}' +
      '#pz-install button.go{background:#245F5A;border-color:#245F5A;color:#fff}' +
      '#pz-install .x{position:absolute;top:6px;right:8px;border:none;background:none;padding:4px 6px;color:#5A6E6A}';
    document.head.appendChild(s);
  }

  function close(remember) {
    if (remember) snooze();
    if (box) { box.remove(); box = null; }
  }

  function show(mode) {
    if (box || standalone() || snoozed()) return;
    css();
    box = document.createElement('div');
    box.id = 'pz-install';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Install the Parent Portal app');
    var body = mode === 'ios'
      ? '<p class="d">Tap <i class="fas fa-arrow-up-from-bracket"></i> <b>Share</b> in Safari, then <i class="far fa-square-plus"></i> <b>Add to Home Screen</b>. The portal will open from your phone like an app.</p>'
      : '<p class="d">Add the Parent Portal to your phone and open it with one tap, without looking for the website.</p>';
    box.innerHTML =
      '<button class="x" aria-label="Close"><i class="fas fa-xmark"></i></button>' +
      '<img src="/icon-192.png" alt="" />' +
      '<div><p class="t">Get the Paisley Parent app</p>' + body +
      '<div class="a">' + (mode === 'ios' ? '<button class="later">Got it</button>' : '<button class="go"><i class="fas fa-download"></i> Install app</button><button class="later">Not now</button>') + '</div></div>';
    document.body.appendChild(box);
    box.querySelector('.x').onclick = function () { close(true); };
    box.querySelector('.later').onclick = function () { close(true); };
    var go = box.querySelector('.go');
    if (go) go.onclick = function () {
      if (!deferred) return close(false);
      deferred.prompt();
      deferred.userChoice.then(function (r) { if (r && r.outcome !== 'accepted') snooze(); }).catch(function () {});
      deferred = null;
      close(false);
    };
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    setTimeout(function () { show('prompt'); }, 2500);
  });
  window.addEventListener('appinstalled', function () { close(false); snooze(); });

  if (isIos() && !standalone()) {
    window.addEventListener('load', function () { setTimeout(function () { show('ios'); }, 2500); });
  }

  // Lets a button elsewhere (e.g. a menu item) reopen the prompt on demand.
  window.PaisleyParentApp = {
    canInstall: function () { return !standalone() && (!!deferred || isIos()); },
    show: function () { try { localStorage.removeItem(KEY); } catch (e) {} show(deferred ? 'prompt' : (isIos() ? 'ios' : 'prompt')); }
  };
})();
