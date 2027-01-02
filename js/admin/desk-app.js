/* =========================================================
   STUDIO DESK AS AN APP  (admin/index.html)
   ---------------------------------------------------------
   1. The menu. On phones it slides in over the page and closes with its own button, a press beside it,
      a swipe to the left or Escape. Its sections fold, and stay as they were left.
   2. Updates. An installed app is often only woken up, never opened anew, so it can stay on an old
      version for weeks. This asks the server, when the app is opened or woken and every five minutes,
      whether the Studio Desk page has changed (its ETag). If so an Update button shows in the top bar and in Settings > General. When the app
      comes back after a while and nothing was typed or left open, it updates by itself.
   3. What is new. /admin/updates.json, newest first: [{ id, title, items: [] }]. Add an entry with a new
      id for every release people should hear about. It is listed in Settings > General, with a dot beside
      Settings until it is opened, and deskUpdatePush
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
    '.sidebar :focus-visible,.menu-toggle:focus-visible{outline:2px solid var(--brand);outline-offset:2px}' +
    '.menu-toggle{position:relative}.menu-toggle.dot::after{content:"";position:absolute;top:4px;right:3px;width:9px;height:9px;border-radius:50%;background:var(--gold);border:2px solid var(--paper)}' +
    '@media(max-width:900px){.sidebar{width:min(290px,86vw);visibility:hidden;transition:transform .25s ease,visibility 0s .25s}.sidebar.open{visibility:visible;transition:transform .25s ease}.side-x{display:grid;place-items:center}.sidebar-brand{padding:.9rem 1rem}.side-dim{display:block;position:fixed;inset:0;z-index:190;background:rgba(15,26,20,.5);opacity:0;pointer-events:none;transition:opacity .25s ease}.sidebar.open~.side-dim{opacity:1;pointer-events:auto}body:has(.sidebar.open){overflow:hidden}.menu-toggle{width:40px;height:40px;flex:none;border:1px solid var(--line);border-radius:10px;background:var(--surface)}.sidebar-foot{padding:.8rem 1rem}}' +
    '@media(prefers-reduced-motion:reduce){.sidebar,.side-dim{transition:none!important;animation:none}}';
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
  function dots() { nav.querySelectorAll('.nav-badge').forEach(function (k) { k.classList.toggle('zero', !Number(k.textContent)); }); nav.querySelectorAll('button.sidebar-section-label').forEach(function (b) { b.querySelector('em').classList.toggle('on', [].some.call(b.nextElementSibling.querySelectorAll('.nav-badge'), function (k) { return k.style.display !== 'none' && Number(k.textContent) > 0; }) || !!b.nextElementSibling.querySelector('.nav-dot:not([hidden])')); }); }
  var soon = null; new MutationObserver(function () { if (!soon) soon = setTimeout(function () { soon = null; dots(); }, 300); }).observe(nav, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style'] });
  nav.addEventListener('click', function (e) { var b = e.target.closest('.nav-item'); if (!b) return; var h = b.closest('.side-set').previousElementSibling; if (h.getAttribute('aria-expanded') === 'false') fold(h, false); shut(); });

  /* ---------- 2. updates ---------- */
  var up = $('deskUp'), upSay = $('upSay'), upCheck = $('upCheck'), dot = $('newsDot'), sw = $('bellSw');
  var mine = null, ready = false, last = 0, typed = false, away = 0, reg = null;
  document.addEventListener('input', function () { typed = true; }, true);
  async function stamp() { var r = await fetch('/admin/', { method: 'HEAD', cache: 'no-store' }); if (!r.ok) throw new Error('offline'); return r.headers.get('etag') || r.headers.get('last-modified') || ''; }
  async function news() { try { var r = await fetch('/admin/updates.json?t=' + Date.now(), { cache: 'no-store' }); return r.ok ? await r.json() : []; } catch (e) { return []; } }
  function busy() { return typed || !!document.fullscreenElement || [].some.call(document.querySelectorAll('.rb-ov,.pui-modal,.pui-overlay,[role=dialog],dialog[open]'), function (d) { return d.getClientRects().length && getComputedStyle(d).visibility !== 'hidden'; }); }
  async function check(back) {
    if (document.hidden || Date.now() - last < 15000) return; last = Date.now(); var now; try { now = await stamp(); } catch (e) { return; } if (!now) return;
    if (mine === null) { mine = now; ls('deskStamp', now); return; } if (now === mine) return;
    if (reg) reg.update().catch(function () {}); if (back > 10 * 60000 && !busy()) return update();
    if (!ready) { ready = true; offer(); }
  }
  async function update() {
    up.disabled = upCheck.disabled = true; up.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i><span>Updating</span>';
    try { var K = await caches.keys(); await Promise.all(K.filter(function (k) { return k.indexOf('paisley-admin-') === 0; }).map(function (k) { return caches.delete(k); })); if (reg) await Promise.race([reg.update(), new Promise(function (r) { setTimeout(r, 2500); })]); } catch (e) { /* the new page still loads */ }
    location.reload();
  }
  function offer() { up.hidden = false; toggle.classList.add('dot'); upSay.textContent = 'A new version is ready'; upCheck.textContent = 'Update now'; }
  up.onclick = update;
  upCheck.onclick = async function () { if (ready) return update(); upCheck.disabled = true; upSay.textContent = 'Checking…'; last = 0; await check(0); upCheck.disabled = false; if (!ready) upSay.textContent = navigator.onLine ? 'You have the latest version' : 'You are offline'; };
  /* A page that opened without a connection may be an old copy, so it is compared with the last version this device saw online. */
  if (!navigator.onLine) mine = ls('deskStamp') || null;
  g.addEventListener('load', function () {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/', updateViaCache: 'none' }).then(function (r) { reg = r; r.update().catch(function () {}); }).catch(function (e) { console.warn('[admin-app] SW', e); });
    check(0);
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { away = Date.now(); return; } check(away ? Date.now() - away : 0); });
  g.addEventListener('online', function () { check(0); }); setInterval(function () { check(0); }, 5 * 60000);

  /* ---------- 3. what is new, and notifications on this device ---------- */
  /* A new entry only puts a dot beside Settings; opening Settings > General clears it. */
  var NEWS = [];
  async function paintNews() {
    NEWS = await news(); dot.hidden = !NEWS[0] || NEWS[0].id === ls('deskNews'); dots();
    $('newsList').innerHTML = NEWS.length ? NEWS.slice(0, 8).map(function (N, i) { return '<details' + (i ? '' : ' open') + '><summary>' + esc(N.title) + (i ? '' : ' <span class="up">Latest</span>') + ic('fa-chevron-down') + '</summary><ul>' + (N.items || []).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></details>'; }).join('') : '<p>Could not load this. Check your internet.</p>';
  }
  function seen() { if (NEWS[0]) ls('deskNews', NEWS[0].id); dot.hidden = true; dots(); }
  function paintBell() { var P = g.PaisleyPush, st = P.state(); sw.setAttribute('aria-checked', String(st === 'on')); sw.disabled = st === 'unsupported'; $('bellSay').textContent = st === 'unsupported' ? 'This browser cannot show notifications' : st === 'on' ? 'On. You hear about new messages and updates' : 'Off. Turn on to hear about new messages and updates'; }
  sw.onclick = function () {
    var P = g.PaisleyPush, say = function (t, k) { if (g.PaisleyUI) PaisleyUI.toast(t, k); }, on = P.state() === 'on'; sw.disabled = true;
    (on ? P.disable() : P.enable()).then(function () { say(on ? 'Notifications are off on this device' : 'Notifications are on for this device', on ? undefined : 'success'); }, function (e) { say(e.message, 'warning'); }).finally(function () { sw.disabled = false; paintBell(); });
  };
  firebase.auth().onAuthStateChanged(async function (u) {
    if (!u) return; if (g.PaisleyPush) { PaisleyPush.init({ uid: u.uid, role: 'admin', app: 'desk' }); PaisleyPush.onChange(paintBell); paintBell(); }
    paintNews();
  });
  g.DeskApp = { check: check, seen: seen, _: { reset: function () { last = 0; }, set: function (v) { mine = v; } } };
})(window);
