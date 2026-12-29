/* =========================================================
   FIREBASE CONFIG — Paisley Studio
   -----------------------------------------------------------
   This file initialises Firebase and creates a shared `db`
   object. Every page that needs to save or read data must
   load this file BEFORE any code that calls saveEnrolment(),
   saveTutorApplication(), saveMessage(), or saveNewsletterSignup().

   Required script tag order on every form page:

     <script src="https://www.gstatic.com/firebasejs/10.13.0/firebase-app-compat.js"></script>
     <script src="https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore-compat.js"></script>
     <script src="firebase-config.js"></script>
     <script src="firestore-helpers.js"></script>

   That's it — no build step, no npm, just static files.

   NOTE ON `var` vs `const`:
   `firebaseConfig` and `db` are declared with `var`, not `const`,
   on purpose. If any page loads this file twice, or if another
   included script declares the same top-level name, `const` would
   throw "Identifier 'X' has already been declared" which aborts
   the entire file and leaves `db` undefined. `var` tolerates the
   duplicate declaration without aborting, and `firebase.initializeApp`
   is idempotent enough that a second call is harmless.
========================================================= */

var firebaseConfig = {
  apiKey: "AIzaSyAWoYsa1mwAi6guBU8LuDi2fN5hTj5AXkw",
  authDomain: "paisley-89c77.firebaseapp.com",
  projectId: "paisley-89c77",
  storageBucket: "paisley-89c77.firebasestorage.app",
  messagingSenderId: "868570828182",
  appId: "1:868570828182:web:30569aef997646d902a1b7",
  measurementId: "G-ENF7YHKMDY"
};

// Initialise Firebase once, reuse everywhere.
// Guarded so a second load of this file doesn't throw
// "Firebase App named '[DEFAULT]' already exists".
if (!firebase.apps || !firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

// Shared Firestore handle — every helper uses this
var db = firebase.firestore();

/* =========================================================
   ONE SAVED SIGN-IN PER PORTAL (PaisleyPortal)
   -----------------------------------------------------------
   Firebase keeps the signed-in user in the browser under the app's name, so every
   portal used to share one sign-in: opening the tutor portal replaced the admin's.
   Here each portal keeps its own, so admin, tutor, student, parent and the rest can
   all be open in one browser with different accounts. Must run before the first
   firebase.auth() call; pages need no other change.

   PaisleyPortal.current            -> this page's portal ('admin', 'tutor', ...), '' on public pages
   PaisleyPortal.go(url, opts)      -> open another portal with the SAME account
       opts.move     this portal lets go of the account (wrong portal, login pages)
       opts.replace  no history entry
   <a data-portal-go="copy|move">   -> the same, for a link

   Never send a signed-in account to another portal with a plain location.href:
   the other portal has its own sign-in and would ask for the password again.
========================================================= */
(function (g) {
  'use strict';
  if (g.PaisleyPortal) return;
  var DB = 'firebaseLocalStorageDb', STORE = 'firebaseLocalStorage';   // Firebase Auth's own store
  var CTX = 'pz-portal-ctx', LINK = 'pz-portal-link:', MOVED = 'pz-portal-moved';

  function portalOf(path) {
    var p = String(path || '').toLowerCase().replace(/\.html$/, '').replace(/\/+$/, '');
    if (/^\/tech\/(p|b)(\/|$)|^\/tech\/(project|ide)$|^\/tech$/.test(p)) return '';
    if (/^\/tech\/coach(\/|$)/.test(p)) return 'coach';
    if (/^\/tech\/parent(\/|$)/.test(p)) return 'guardian';
    if (/^\/tech\//.test(p)) return 'builder';
    if (p === '/tuition') return '';                                   // the public CBC page
    var m = p.match(/^\/(admin|tutor|student|parent|remote|selfled|tuition)(\/|$)/);
    return m ? m[1] : '';
  }
  /* Pages opened from several portals use the sign-in of the portal they were opened from. */
  function sharedFallback(path) {
    var p = String(path || '').toLowerCase().replace(/\.html$/, '');
    if (p === '/live-class' || p === '/activity/play') return 'student';
    if (p === '/live-class-integrity' || /^\/activity\//.test(p)) return 'tutor';
    if (p === '/tech/ide') return 'builder';
    return '';
  }
  function store(area, key, val) {
    try { if (val === undefined) return g[area].getItem(key) || ''; g[area].setItem(key, val); } catch (e) { }
    return '';
  }
  function detect() {
    var own = portalOf(location.pathname);
    if (own) {
      store('sessionStorage', CTX, own);
      if (own === 'admin' || /dashboard/.test(location.pathname)) store('localStorage', CTX, own);
      return own;
    }
    var fallback = sharedFallback(location.pathname);
    if (!fallback) return '';
    var from = '';
    try { var r = new URL(document.referrer); if (r.origin === location.origin) from = portalOf(r.pathname); } catch (e) { }
    from = from || store('sessionStorage', CTX) || store('localStorage', CTX) || fallback;
    store('sessionStorage', CTX, from);
    return from;
  }

  var current = detect();
  function keyOf(portal) { return 'firebase:authUser:' + firebaseConfig.apiKey + ':' + nameOf(portal); }
  function nameOf(portal) { return portal ? 'paisley-' + portal : '[DEFAULT]'; }

  /* Run fn(objectStore) in one transaction on Firebase Auth's store. Never rejects or hangs. */
  function withStore(fn) {
    return new Promise(function (resolve) {
      var timer = setTimeout(function () { resolve(false); }, 1500);
      function done(ok) { clearTimeout(timer); resolve(ok); }
      try {
        var req = indexedDB.open(DB, 1);
        req.onupgradeneeded = function () { req.result.createObjectStore(STORE, { keyPath: 'fbase_key' }); };
        req.onerror = function () { done(false); };
        req.onsuccess = function () {
          var d = req.result;
          try {
            var tx = d.transaction(STORE, 'readwrite');
            tx.oncomplete = function () { d.close(); done(true); };
            tx.onerror = tx.onabort = function () { d.close(); done(false); };
            fn(tx.objectStore(STORE));
          } catch (e) { d.close(); done(false); }
        };
      } catch (e) { done(false); }
    });
  }
  function drop(portal) { try { localStorage.removeItem(keyOf(portal)); } catch (e) { } }

  if (current) {
    try {
      /* Auth names its saved sign-in after the app, so this page's app answers with the portal's name. */
      Object.defineProperty(firebase.app()._delegate, 'name', { value: nameOf(current), configurable: true });
    } catch (e) { console.warn('Portal sign-in stays shared', e); }

    /* People signed in before each portal had its own sign-in keep it, in the first portal they open. */
    if (current !== 'admin' && portalOf(location.pathname) && !store('localStorage', MOVED)) {
      withStore(function (os) {
        os.get(keyOf('')).onsuccess = function (e) {
          var old = e.target.result;
          if (!old) return;
          os.get(keyOf(current)).onsuccess = function (e2) {
            if (!e2.target.result) os.put({ fbase_key: keyOf(current), value: old.value });
            os.delete(keyOf(''));
          };
        };
      }).then(function (ok) { if (ok) store('localStorage', MOVED, '1'); });
    }
  }

  function go(url, opts) {
    opts = opts || {};
    function leave() { if (opts.replace) location.replace(url); else location.href = url; }
    var target = portalOf(new URL(url, location.href).pathname);
    var user = firebase.auth && firebase.auth().currentUser;
    if (!target || target === current || !user) { leave(); return Promise.resolve(); }
    return carry(target, user, !!opts.move).then(leave);
  }
  function carry(target, user, move) {
    var value = user.toJSON(), source = current;
    value.appName = nameOf(target);
    if (!move) { store('localStorage', LINK + target, source); store('localStorage', LINK + source, target); }
    return withStore(function (os) {
      os.put({ fbase_key: keyOf(target), value: value });
      if (move) os.delete(keyOf(source));
    }).then(function (ok) {
      if (ok) return;
      try { localStorage.setItem(keyOf(target), JSON.stringify(value)); } catch (e) { }   // Auth reads this where IndexedDB is blocked
      if (move) drop(source);
    });
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-portal-go]');
    if (!a || e.defaultPrevented) return;
    var move = a.getAttribute('data-portal-go') === 'move';
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || a.target === '_blank') {
      var t = portalOf(new URL(a.href).pathname), u = firebase.auth && firebase.auth().currentUser;
      if (t && t !== current && u) carry(t, u, false);
      return;
    }
    e.preventDefault();
    go(a.href, { move: move });
  });

  /* Signing out also signs the same account out of a portal it was switched to from here
     (school portal <-> Tech Studio), so nobody is left signed in on a shared computer. */
  function watchSignOut() {
    if (!current || !firebase.auth) return;
    var auth = firebase.auth(), signOut = auth.signOut.bind(auth);
    auth.signOut = function () {
      var uid = auth.currentUser && auth.currentUser.uid, other = store('localStorage', LINK + current);
      return signOut().then(function () {
        if (!uid || !other) return;
        try { localStorage.removeItem(LINK + current); localStorage.removeItem(LINK + other); } catch (e) { }
        return withStore(function (os) {
          os.get(keyOf(other)).onsuccess = function (e) {
            var r = e.target.result;
            if (r && r.value && r.value.uid === uid) os.delete(keyOf(other));
          };
        }).then(function () { });
      });
    };
  }
  if (firebase.auth) watchSignOut(); else document.addEventListener('DOMContentLoaded', watchSignOut);

  g.PaisleyPortal = { current: current, go: go, of: portalOf };
})(window);
