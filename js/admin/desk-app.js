/* =========================================================
   STUDIO DESK AS AN APP  (admin/index.html)
   ---------------------------------------------------------
   1. The menu. On phones it slides in over the page and closes with its own button, a press beside it,
      a swipe to the left or Escape. Its sections fold, and stay as they were left.
   2. Updates. An installed app is often only woken up, never opened anew, so it can stay on an old
      version for weeks. This asks the server, when the app is opened or woken and every five minutes,
      whether the Studio Desk page has changed (its ETag). If so a card offers the update. When the app
      comes back after a while and nothing was typed or left open, it updates by itself.
   3. What is new. /admin/updates.json, newest first: [{ id, title, items: [] }]. Add an entry with a new
      id for every release people should hear about. It shows once on each device, and deskUpdatePush
      (functions/push.js) sends its title to phones that turned notifications on.
========================================================= */
(function (g) {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, side = $('sidebar'), toggle = $('menuToggle'); if (!side || !toggle) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function ic(n) { return '<i class="fas ' + n + '" aria-hidden="true"></i>'; }
  var css = document.createElement('style'); css.textContent =
    '.side-x{display:none;margin-left:auto;width:38px;height:38px;border:0;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;font-size:1rem;cursor:pointer;flex:none}.side-dim{display:none}' +
    '.sidebar button.sidebar-section-label{display:flex;align-items:center;width:100%;border:0;background:none;font-family:inherit;cursor:pointer;text-align:left;border-radius:8px;opacity:.75}.sidebar button.sidebar-section-label:hover{opacity:1}.sidebar button.sidebar-section-label i{margin-left:auto;font-size:.62rem;transition:transform .2s ease}.sidebar button.sidebar-section-label[aria-expanded=false] i{transform:rotate(-90deg)}.sidebar-section-label em{display:none;width:7px;height:7px;border-radius:50%;background:var(--gold);margin-left:.45rem}.sidebar-section-label[aria-expanded=false] em.on{display:block}.side-set[hidden]{display:none}' +
    '.sidebar :focus-visible,.menu-toggle:focus-visible{outline:2px solid var(--brand);outline-offset:2px}.side-more{border-top:1px solid var(--dark-line);padding:.5rem .8rem;display:grid;gap:.1rem}.side-more button{display:flex;align-items:center;gap:.65rem;border:0;background:none;color:var(--dark-muted);font:inherit;font-size:.8rem;font-weight:600;padding:.5rem .7rem;border-radius:8px;cursor:pointer;text-align:left}.side-more button[hidden]{display:none}.side-more button:hover{color:#fff;background:rgba(255,255,255,.05)}.side-more button i{width:16px;text-align:center;color:var(--brand-soft)}.side-more button.go{background:var(--gold);color:#263331}.side-more button.go i{color:#263331}' +
    '.menu-toggle{position:relative}.menu-toggle.dot::after{content:"";position:absolute;top:4px;right:3px;width:9px;height:9px;border-radius:50%;background:var(--gold);border:2px solid var(--paper)}' +
    '.desk-up{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9990;width:min(340px,calc(100vw - 32px));background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:12px;box-shadow:0 14px 36px rgba(15,26,20,.24);padding:1rem;font-size:.86rem;line-height:1.5;animation:deskUp .25s ease}@keyframes deskUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}.desk-up h3{font-size:.95rem;font-weight:700;margin:0;display:flex;align-items:center;gap:.5rem}.desk-up h3 i{color:var(--brand-deep)}.desk-up p{margin:.25rem 0 0;color:var(--muted);font-weight:600}.desk-up ul{margin:.5rem 0 0;padding:0 .6rem 0 1.1rem;list-style:disc;max-height:38vh;overflow:auto}.desk-up li{margin:.2rem 0}.desk-up div{display:flex;gap:.5rem;margin-top:.8rem}.desk-up button{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:8px;padding:.5rem .85rem;font:inherit;font-weight:700;font-size:.82rem;cursor:pointer}.desk-up button.go{background:var(--brand-deep);border-color:var(--brand-deep);color:#fff}' +
    '@media(max-width:900px){.sidebar{width:min(290px,86vw);visibility:hidden;transition:transform .25s ease,visibility 0s .25s}.sidebar.open{visibility:visible;transition:transform .25s ease}.side-x{display:grid;place-items:center}.sidebar-brand{padding:.9rem 1rem}.side-dim{display:block;position:fixed;inset:0;z-index:190;background:rgba(15,26,20,.5);opacity:0;pointer-events:none;transition:opacity .25s ease}.sidebar.open~.side-dim{opacity:1;pointer-events:auto}body:has(.sidebar.open){overflow:hidden}.menu-toggle{width:40px;height:40px;flex:none;border:1px solid var(--line);border-radius:10px;background:var(--surface)}.sidebar-foot{padding:.8rem 1rem}}' +
    '@media(prefers-reduced-motion:reduce){.sidebar,.side-dim,.desk-up{transition:none!important;animation:none}}';
  document.head.appendChild(css);

  /* ---------- 1. the menu ---------- */
  function phone() { return g.innerWidth <= 900; }
  function shut(back) { if (!side.classList.contains('open')) return; side.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); if (back) toggle.focus(); }
  toggle.setAttribute('aria-controls', 'sidebar'); toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Menu');
  toggle.addEventListener('click', function () { var on = side.classList.toggle('open'); toggle.setAttribute('aria-expanded', String(on)); if (on) { var a = side.querySelector('.nav-item.active'); x.focus({ preventScroll: true }); if (a) a.scrollIntoView({ block: 'nearest' }); } });
  var x = document.createElement('button'); x.type = 'button'; x.className = 'side-x'; x.setAttribute('aria-label', 'Close the menu'); x.innerHTML = ic('fa-xmark'); side.querySelector('.sidebar-brand').appendChild(x); x.onclick = function () { shut(true); };
  var dim = document.createElement('div'); dim.className = 'side-dim'; side.after(dim); dim.onclick = function () { shut(); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && phone()) shut(true); });
  var from = null; side.addEventListener('touchstart', function (e) { from = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true });
  side.addEventListener('touchend', function (e) { if (!from) return; var t = e.changedTouches[0], dx = t.clientX - from[0]; if (dx < -60 && Math.abs(t.clientY - from[1]) < 50) shut(); from = null; }, { passive: true });

  var nav = side.querySelector('.sidebar-nav'), folded; try { folded = JSON.parse(ls('deskFold') || 'null'); } catch (e) { folded = null; }
  nav.querySelectorAll('.sidebar-section-label').forEach(function (l, i) {
    var name = l.textContent.trim(), b = document.createElement('button'), box = document.createElement('div'), n = l.nextElementSibling; b.type = 'button'; b.className = l.className; b.innerHTML = esc(name) + '<em></em>' + ic('fa-chevron-down'); box.className = 'side-set'; box.id = 'sideSet' + i; b.setAttribute('aria-controls', box.id); l.replaceWith(b); b.after(box);
    while (n && !n.classList.contains('sidebar-section-label')) { var next = n.nextElementSibling; box.appendChild(n); n = next; }
    b.dataset.name = name; b.onclick = function () { fold(b, !box.hidden); keep(); };
    /* the first time, a phone shows only the first two sections open, so the whole menu fits */
    fold(b, folded ? folded.indexOf(name) >= 0 : phone() && i > 1);
  });
  function fold(b, on) { var box = b.nextElementSibling; box.hidden = on; b.setAttribute('aria-expanded', String(!on)); if (on) dots(); }
  function keep() { ls('deskFold', JSON.stringify([].slice.call(nav.querySelectorAll('.sidebar-section-label[aria-expanded=false]')).map(function (b) { return b.dataset.name; }))); }
  /* a folded section still says that something in it is waiting */
  function dots() { nav.querySelectorAll('button.sidebar-section-label').forEach(function (b) { b.querySelector('em').classList.toggle('on', [].some.call(b.nextElementSibling.querySelectorAll('.nav-badge'), function (k) { return k.style.display !== 'none' && Number(k.textContent) > 0; })); }); }
  var soon = null; new MutationObserver(function () { if (!soon) soon = setTimeout(function () { soon = null; dots(); }, 300); }).observe(nav, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style'] });
  nav.addEventListener('click', function (e) { var b = e.target.closest('.nav-item'); if (!b) return; var h = b.closest('.side-set').previousElementSibling; if (h.getAttribute('aria-expanded') === 'false') fold(h, false); shut(); });

  /* ---------- 2. updates ---------- */
  var more = document.createElement('div'); more.className = 'side-more'; more.innerHTML = '<button type="button" class="go" data-up hidden>' + ic('fa-rotate') + 'Update the app</button><button type="button" data-bell hidden></button><button type="button" data-new>' + ic('fa-gift') + 'What is new</button>'; side.querySelector('.sidebar-foot').before(more);
  var mine = null, ready = false, last = 0, typed = false, away = 0, quiet = 0, reg = null;
  document.addEventListener('input', function () { typed = true; }, true);
  async function stamp() { var r = await fetch('/admin/', { method: 'HEAD', cache: 'no-store' }); if (!r.ok) throw new Error('offline'); return r.headers.get('etag') || r.headers.get('last-modified') || ''; }
  async function news() { try { var r = await fetch('/admin/updates.json?t=' + Date.now(), { cache: 'no-store' }); return r.ok ? await r.json() : []; } catch (e) { return []; } }
  function busy() { return typed || !!document.fullscreenElement || [].some.call(document.querySelectorAll('.rb-ov,.pui-modal,.pui-overlay,[role=dialog],dialog[open]'), function (d) { return d.getClientRects().length && getComputedStyle(d).visibility !== 'hidden'; }); }
  async function check(back) {
    if (document.hidden || Date.now() - last < 15000) return; last = Date.now(); var now; try { now = await stamp(); } catch (e) { return; } if (!now) return;
    if (mine === null) { mine = now; ls('deskStamp', now); return; } if (now === mine) return;
    if (reg) reg.update().catch(function () {}); if (back > 10 * 60000 && !busy()) return update();
    if (!ready) { ready = true; more.querySelector('[data-up]').hidden = false; toggle.classList.add('dot'); } if (Date.now() < quiet || document.querySelector('.desk-up')) return;
    var N = (await news())[0]; card(ic('fa-rotate') + 'Studio Desk has an update', N && N.id !== ls('deskNews') ? '<p>' + esc(N.title) + '</p>' : '<p>Save what you are doing, then press Update.</p>', [['Update', 'go', update], ['Later', '', function () { quiet = Date.now() + 3600000; }]]);
  }
  async function update() {
    var b = document.querySelector('.desk-up .go'); if (b) { b.disabled = true; b.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Updating'; }
    try { var K = await caches.keys(); await Promise.all(K.filter(function (k) { return k.indexOf('paisley-admin-') === 0; }).map(function (k) { return caches.delete(k); })); if (reg) await Promise.race([reg.update(), new Promise(function (r) { setTimeout(r, 2500); })]); } catch (e) { /* the new page still loads */ }
    location.reload();
  }
  more.querySelector('[data-up]').onclick = update;
  function card(title, body, acts) {
    var old = document.querySelector('.desk-up'); if (old) old.remove(); var c = document.createElement('section'); c.className = 'desk-up'; c.setAttribute('role', 'status'); c.innerHTML = '<h3>' + title + '</h3>' + body + '<div>' + acts.map(function (a, i) { return '<button type="button" class="' + a[1] + '" data-n="' + i + '">' + a[0] + '</button>'; }).join('') + '</div>'; document.body.appendChild(c);
    c.onclick = function (e) { var b = e.target.closest('[data-n]'); if (!b || b.disabled) return; var f = acts[Number(b.dataset.n)][2]; if (f !== update) c.remove(); if (f) f(); };
  }
  /* A page that opened without a connection may be an old copy, so it is compared with the last version this device saw online. */
  if (!navigator.onLine) mine = ls('deskStamp') || null;
  g.addEventListener('load', function () {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/', updateViaCache: 'none' }).then(function (r) { reg = r; r.update().catch(function () {}); }).catch(function (e) { console.warn('[admin-app] SW', e); });
    check(0);
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { away = Date.now(); return; } check(away ? Date.now() - away : 0); });
  g.addEventListener('online', function () { check(0); }); setInterval(function () { check(0); }, 5 * 60000);

  /* ---------- 3. what is new, and notifications on this device ---------- */
  function showNews(N) { ls('deskNews', N.id); card(ic('fa-gift') + 'What is new', '<p>' + esc(N.title) + '</p><ul>' + (N.items || []).map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>', [['OK', 'go', null]]); }
  more.querySelector('[data-new]').onclick = async function () { var L = await news(); shut(); if (L[0]) showNews(L[0]); };
  var bell = more.querySelector('[data-bell]');
  function paintBell() { var P = g.PaisleyPush, st = P.state(); bell.hidden = st === 'unsupported'; bell.innerHTML = ic(st === 'on' ? 'fa-bell' : 'fa-bell-slash') + (st === 'on' ? 'Notifications are on' : 'Turn on notifications'); }
  bell.onclick = function () {
    var P = g.PaisleyPush, st = P.state(), say = function (t, k) { if (g.PaisleyUI) PaisleyUI.toast(t, k); }; if (st === 'on') { bell.disabled = true; return P.disable().then(function () { say('Notifications are off on this device'); }).finally(function () { bell.disabled = false; }); }
    bell.disabled = true; P.enable().then(function () { say('Notifications are on for this device', 'success'); }, function (e) { say(e.message, 'warning'); }).finally(function () { bell.disabled = false; });
  };
  firebase.auth().onAuthStateChanged(async function (u) {
    if (!u) return; if (g.PaisleyPush) { PaisleyPush.init({ uid: u.uid, role: 'admin', app: 'desk' }); PaisleyPush.onChange(paintBell); paintBell(); }
    var N = (await news())[0]; if (N && N.id !== ls('deskNews') && !document.querySelector('.desk-up')) showNews(N);
  });
  g.DeskApp = { check: check, _: { reset: function () { last = 0; }, set: function (v) { mine = v; } } };
})(window);
