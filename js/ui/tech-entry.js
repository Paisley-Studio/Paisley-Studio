/* =========================================================
   Switch between a student's school portal and Tech Studio, both ways,
   on the same login (no sign-out, no second sign-in).
   - In the school portal (online, remote, CBC tuition): a student the Studio
     Desk admitted to Tech Studio (admitToTechStudio, techStudents/{uid} Active)
     gets "Paisley Tech Studio" in the sidebar.
   - In the Tech Studio builder portal (/tech/...): a builder who is also a
     Paisley student (students/{uid}, not Pending or Suspended) gets a link back
     to their school portal, chosen by studentType like PaisleyRoles.
   Load after the Firebase SDKs and firebase-config.js:
     <script src="/js/ui/tech-entry.js?v=2"></script>
   ========================================================= */
(function (g) {
  'use strict';
  if (g.PaisleyTechEntry || !g.firebase || !firebase.auth) return;
  g.PaisleyTechEntry = true;
  var inTech = /^\/tech(\/|$)/.test(location.pathname);

  function schoolPortal(type) {
    if (type === 'remote') return ['Remote school portal', '/remote/dashboard.html'];
    if (type === 'selfled') return ['Self-led portal', '/selfled/dashboard.html'];
    if (type === 'tuition') return ['CBC tuition portal', '/tuition/dashboard.html'];
    return ['School portal', '/student/dashboard.html'];
  }

  function add(nav, label, href, icon) {
    if (!nav || nav.querySelector('[data-tech-entry]')) return;
    if (inTech) {
      var sep = document.createElement('div');
      sep.className = 'nav-sep'; sep.textContent = 'Switch';
      nav.appendChild(sep);
    }
    var a = document.createElement('a');
    a.className = inTech ? 'nav' : 'nav-item';
    a.href = href; a.setAttribute('data-tech-entry', ''); a.setAttribute('data-portal-go', 'copy');
    a.style.textDecoration = 'none';
    a.innerHTML = '<i class="fas ' + icon + '" aria-hidden="true"></i> ' + label;
    nav.appendChild(a);
  }
  function whenNav(fn) {
    var nav = document.querySelector('.sidebar-nav');
    if (nav) fn(nav);
    else document.addEventListener('DOMContentLoaded', function () { fn(document.querySelector('.sidebar-nav')); });
  }

  firebase.auth().onAuthStateChanged(function (user) {
    if (!user) return;
    var fs = firebase.firestore();
    if (inTech) {
      fs.collection('students').doc(user.uid).get().then(function (d) {
        if (!d.exists) return;
        var s = d.data() || {}, st = String(s.status || '').toLowerCase();
        if (s.studentType === 'tech' || st === 'pending' || st === 'suspended') return;
        var p = schoolPortal(s.studentType);
        whenNav(function (nav) { add(nav, p[0], p[1], 'fa-graduation-cap'); });
      }).catch(function () { /* not a Paisley student, or offline: no button */ });
    } else {
      fs.collection('techStudents').doc(user.uid).get().then(function (d) {
        if (!d.exists || d.data().status !== 'Active') return;
        whenNav(function (nav) { add(nav, 'Paisley Tech Studio', '/tech/dashboard.html', 'fa-wand-magic-sparkles'); });
      }).catch(function () { /* not a builder, or offline: no button */ });
    }
  });
})(window);
