/* =========================================================
   STUDIO DESK: overview, search, top bar and Settings > General   (styles: css/desk.css)
   ---------------------------------------------------------
   DeskLook.render(DB) draws the overview cards, students by programme and the activity table.
   Uses the page's own openers (viewEnrol, viewTutor, viewMsg, viewTicket, viewStudent).
========================================================= */
(function (g) {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, DATA = null, kind = '', find = '';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(n) { return '<i class="fas ' + n + '" aria-hidden="true"></i>'; }
  function num(n) { return Number(n || 0).toLocaleString('en-GB'); }
  function put(el, h) { if (el && el._h !== h) { el._h = h; el.innerHTML = h; } }
  function go(view) { var b = document.querySelector('.nav-item[data-view="' + view + '"]'); if (b) b.click(); }
  function fresh(L) { var n = new Date(); return (L || []).filter(function (x) { return x.date && x.date.getFullYear() === n.getFullYear() && x.date.getMonth() === n.getMonth(); }).length; }
  function chip(n, word) { return '<span class="up' + (n ? '' : ' flat') + '">' + (n ? '+' + num(n) + ' ' : 'None ') + (word || 'this month') + (n ? ' ' + ic('fa-arrow-up') : '') + '</span>'; }

  /* ---------- overview ---------- */
  function cards(D) {
    var unread = D.messages.filter(function (m) { return m.status === 'New'; }).length, L = [
      ['enrolments', 'fa-user-graduate', 'Enrolments', 'Forms from families', D.enrolments.length, chip(fresh(D.enrolments)), 'See enrolments'],
      ['tutors', 'fa-chalkboard-teacher', 'Tutor applications', 'People asking to teach', D.tutors.length, chip(fresh(D.tutors)), 'Review applicants'],
      ['messages', 'fa-envelope', 'Unread messages', 'From the contact form', unread, chip(fresh(D.messages)), 'Open messages'],
      ['newsletter', 'fa-paper-plane', 'Subscribers', 'Newsletter readers', D.newsletter.length, chip(fresh(D.newsletter)), 'See subscribers']];
    put($('ovCards'), L.map(function (c, i) { return '<button type="button" class="ov-card' + (i ? '' : ' hero') + '" data-go="' + c[0] + '"><span class="ov-in"><span class="ov-top"><span class="ov-tile">' + ic(c[1]) + '</span><span><b>' + c[2] + '</b><small>' + c[3] + '</small></span></span><span class="ov-num"><strong>' + num(c[4]) + '</strong>' + c[5] + '</span></span><span class="ov-foot">' + c[6] + ic('fa-arrow-right') + '</span></button>'; }).join(''));
    $('msgPing').hidden = !unread;
  }
  function programmes(D) {
    var S = (D.students || []).filter(function (s) { return s.studentType !== 'tech'; }), of = function (t) { return S.filter(function (s) { return t ? s.studentType === t : ['remote', 'selfled', 'tuition'].indexOf(s.studentType) < 0; }); };
    var P = [['studentmgmt', 'fa-video', '#245F5A', 'Online', of('')], ['remotestudents', 'fa-house-laptop', '#2F8FB8', 'Remote', of('remote')], ['selfledstudents', 'fa-compass', '#B9820B', 'Self-Led', of('selfled')], ['tuition', 'fa-graduation-cap', '#8A5AB5', 'CBC tuition', of('tuition')]];
    $('progTotal').textContent = num(S.length) + ' student account' + (S.length === 1 ? '' : 's');
    put($('progGrid'), P.map(function (p) { var n = p[4].length, f = fresh(p[4]); return '<button type="button" data-go="' + p[0] + '" style="--c:' + p[2] + '"><span>' + ic(p[1]) + p[3] + ic('fa-arrow-right') + '</span><strong>' + num(n) + '</strong><small>' + (S.length ? Math.round(n / S.length * 100) : 0) + '% of students</small><em' + (f ? '' : ' class="no"') + '>' + (f ? '+' + f + ' this month' : 'None new this month') + '</em></button>'; }).join(''));
  }
  var STATUS = { New: '#4A90D9', Pending: '#F39C12', Review: '#9B59B6', Open: '#F39C12', Confirmed: '#2EB872', Active: '#2EB872', Answered: '#2EB872', Replied: '#2EB872', Declined: '#E74C3C', Closed: '#8FA8A2' };
  function rows(D) {
    var R = [], add = function (L, k, name, icon, cls, who, about, fn) { (L || []).forEach(function (x) { R.push({ k: k, name: name, icon: icon, cls: cls, who: who(x) || 'No name', about: about(x) || '', date: x.date, st: x.status || 'New', fn: fn, id: x.id }); }); };
    add(D.enrolments, 'enrol', 'Enrolment', 'fa-user-graduate', 'ic-1', function (x) { return x.studentName || x['Student Name']; }, function (x) { return String(x.keyStage || x['Key Stage'] || '').replace(/\s*\(.*$/, ''); }, 'viewEnrol');
    add(D.tutors, 'tutor', 'Tutor application', 'fa-chalkboard-teacher', 'ic-3', function (x) { return x.fullName || x['Full Name']; }, function (x) { return x.primarySubject || x['Primary Subject Specialism']; }, 'viewTutor');
    add(D.messages, 'msg', 'Message', 'fa-envelope', 'ic-4', function (x) { return x.name || x.Name; }, function (x) { return x.subject || x.Subject; }, 'viewMsg');
    add(D.tickets, 'ticket', 'Student ticket', 'fa-headset', 'ic-2', function (x) { return x.studentName; }, function (x) { return x.subject; }, 'viewTicket');
    return R.sort(function (a, b) { return b.date - a.date; });
  }
  function activity(D) {
    var q = find.toLowerCase(), L = rows(D).filter(function (r) { return (!kind || r.k === kind) && (!q || (r.who + ' ' + r.about + ' ' + r.name + ' ' + r.st).toLowerCase().indexOf(q) >= 0); });
    put($('activityList'), L.length ? '<div class="table-wrap"><table><thead><tr><th>Activity</th><th>From</th><th>About</th><th>Date</th><th>Time</th><th>Status</th></tr></thead><tbody>' + L.slice(0, 8).map(function (r) {
      return '<tr tabindex="0" data-fn="' + r.fn + '" data-id="' + esc(r.id) + '"><td><span class="act-k"><i class="fas ' + r.icon + ' ' + r.cls + '" aria-hidden="true"></i>' + r.name + '</span></td><td class="w">' + esc(r.who) + '</td><td class="w">' + esc(r.about) + '</td><td>' + r.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + '</td><td>' + r.date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '</td><td><span class="st" style="--sc:' + (STATUS[r.st] || '#8FA8A2') + '">' + esc(r.st) + '</span></td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="table-empty">' + ic('fa-inbox') + (q || kind ? 'Nothing matches that.' : 'No activity yet') + '</div>');
  }
  function render(D) { DATA = D; cards(D); programmes(D); activity(D); }
  var ov = $('view-dashboard');
  ov.addEventListener('click', function (e) { var b = e.target.closest('[data-go]'), r = e.target.closest('tr[data-fn]'); if (b) go(b.dataset.go); else if (r && g[r.dataset.fn]) g[r.dataset.fn](r.dataset.id); });
  ov.addEventListener('keydown', function (e) { var r = e.key === 'Enter' && e.target.closest('tr[data-fn]'); if (r && g[r.dataset.fn]) g[r.dataset.fn](r.dataset.id); });
  $('actFind').addEventListener('input', function () { find = this.value.trim(); if (DATA) activity(DATA); });
  $('actKind').addEventListener('change', function () { kind = this.value; if (DATA) activity(DATA); });

  /* ---------- search: pages and people ---------- */
  var box = $('globalSearch'), list = $('findList'), hits = [], at = 0;
  function search() {
    var q = box.value.trim().toLowerCase(); if (!q) { list.hidden = true; return; }
    var has = function (t) { return String(t || '').toLowerCase().indexOf(q) >= 0; }, D = DATA || {}; hits = []; at = 0;
    [].forEach.call(document.querySelectorAll('.sidebar .nav-item'), function (b) { var t = [].filter.call(b.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join('').trim(); if (has(t)) hits.push({ g: 'Pages', i: (b.querySelector('i').className.match(/fa-(?!solid)[\w-]+/g) || ['fa-file'])[0], t: t, s: '', f: function () { b.click(); } }); });
    hits = hits.slice(0, 5); var people = function (L, i, s, name, fn) { (L || []).filter(function (x) { var m = String(x.email || x.Email || ''); return has(name(x)) || has(q.indexOf('@') < 0 ? m.split('@')[0] : m); }).slice(0, 4).forEach(function (x) { hits.push({ g: 'People and messages', i: i, t: name(x) || x.email, s: s, f: function () { if (g[fn]) g[fn](x.id); } }); }); };
    people(D.students, 'fa-graduation-cap', 'Student', function (x) { return x.name; }, 'viewStudent'); people(D.enrolments, 'fa-user-graduate', 'Enrolment', function (x) { return x.studentName || x['Student Name']; }, 'viewEnrol');
    people(D.tutors, 'fa-chalkboard-teacher', 'Applicant', function (x) { return x.fullName || x['Full Name']; }, 'viewTutor'); people(D.messages, 'fa-envelope', 'Message', function (x) { return x.name || x.Name; }, 'viewMsg'); people(D.tickets, 'fa-headset', 'Ticket', function (x) { return x.studentName; }, 'viewTicket');
    var last = ''; list.innerHTML = hits.length ? hits.map(function (h, n) { var head = h.g === last ? '' : '<small>' + h.g + '</small>'; last = h.g; return head + '<button type="button" data-n="' + n + '"' + (n ? '' : ' class="on"') + '>' + ic(h.i) + '<span>' + esc(h.t) + '</span>' + (h.s ? '<em>' + h.s + '</em>' : '') + '</button>'; }).join('') : '<p>Nothing found. Try a name or a page.</p>'; list.hidden = false;
  }
  function pick(n) { var h = hits[n]; if (!h) return; box.value = ''; list.hidden = true; box.blur(); h.f(); }
  box.addEventListener('input', search); box.addEventListener('focus', search);
  box.addEventListener('keydown', function (e) { if (e.key === 'Escape') { box.value = ''; list.hidden = true; box.blur(); } else if (e.key === 'Enter') pick(at); else if (/^Arrow(Up|Down)$/.test(e.key) && hits.length) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; [].forEach.call(list.querySelectorAll('button'), function (b, n) { b.classList.toggle('on', n === at); if (n === at) b.scrollIntoView({ block: 'nearest' }); }); } });
  list.addEventListener('mousedown', function (e) { e.preventDefault(); }); list.addEventListener('click', function (e) { var b = e.target.closest('[data-n]'); if (b) pick(Number(b.dataset.n)); });
  box.addEventListener('blur', function () { list.hidden = true; });
  document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && !document.querySelector('.ibp,.cl-shell')) { e.preventDefault(); if (g.innerWidth <= 900 && !$('sidebar').classList.contains('open')) $('menuToggle').click(); box.focus(); } });

  /* ---------- top bar ---------- */
  var title = $('pageTitle'), crumb = $('crumbNow'), trail = ['dashboard'], here = 0, moving = false;
  function name() { crumb.textContent = title.textContent; } new MutationObserver(name).observe(title, { childList: true, characterData: true, subtree: true }); name();
  function steps() { $('stepBack').disabled = here < 1; $('stepOn').disabled = here >= trail.length - 1; }
  document.querySelector('.sidebar-nav').addEventListener('click', function (e) { var b = e.target.closest('.nav-item[data-view]'); if (!b) return; if (!moving && trail[here] !== b.dataset.view) { trail = trail.slice(0, here + 1); trail.push(b.dataset.view); here++; } steps(); if (!moving) g.scrollTo(0, 0); });
  function move(d) { var v = trail[here + d]; if (!v) return; here += d; moving = true; try { go(v); } finally { moving = false; } steps(); }
  $('stepBack').onclick = function () { move(-1); }; $('stepOn').onclick = function () { move(1); }; steps();
  $('topMsg').onclick = function () { go('messages'); }; $('topHelp').onclick = function () { settings('docs'); };
  function settings(tab) { go('settings'); var b = document.querySelector('.set-tab[data-set="' + tab + '"]'); if (b) b.click(); }
  var who = $('whoBtn'), menu = $('whoMenu'); function shut() { menu.hidden = true; who.setAttribute('aria-expanded', 'false'); }
  who.onclick = function () { menu.hidden = !menu.hidden; who.setAttribute('aria-expanded', String(!menu.hidden)); };
  document.addEventListener('click', function (e) { if (!e.target.closest('.who-wrap')) shut(); }); document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { shut(); who.focus(); } });
  menu.onclick = function (e) { var b = e.target.closest('[data-w]'); if (!b) return; shut(); if (b.dataset.w === 'out') $('signOutBtn').click(); else settings(b.dataset.w); };

  /* ---------- light and dark ---------- */
  var T = g.DeskTheme, tb = $('themeBtn');
  function mini(d) { var f = d ? '#111C1A' : '#FFFFFF', p = d ? '#0D1715' : '#E9EFED', c = d ? '#1E302C' : '#FFFFFF', m = d ? '#3A524C' : '#C9D8D4'; return '<rect width="120" height="74" fill="' + f + '"/><path d="M30 12h90v62H30z" fill="' + p + '"/><path d="M6 18h17v5H6z" fill="#245F5A"/><path d="M6 28h13v3H6zM6 36h15v3H6zM6 44h11v3H6z" fill="' + m + '"/><rect x="36" y="18" width="36" height="20" rx="3" fill="#245F5A"/><rect x="77" y="18" width="36" height="20" rx="3" fill="' + c + '"/><rect x="36" y="43" width="77" height="25" rx="3" fill="' + c + '"/><path d="M43 60h8v8h-8zM56 54h8v14h-8zM82 57h8v11h-8zM95 61h8v7h-8z" fill="' + m + '"/><path d="M69 48h8v20h-8z" fill="#55BFB3"/>'; }
  function svg(k) { return '<svg viewBox="0 0 120 74" aria-hidden="true">' + (k === 'auto' ? mini(false) + '<svg x="60" width="60" height="74" viewBox="60 0 60 74">' + mini(true) + '</svg>' : mini(k === 'dark')) + '</svg>'; }
  $('looks').innerHTML = [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Same as device']].map(function (x) { return '<button type="button" role="radio" data-look="' + x[0] + '">' + svg(x[0]) + '<span>' + x[1] + ic('fa-circle-check') + '</span></button>'; }).join('');
  function look() { var d = T.dark(), v = T.get(); tb.innerHTML = ic(d ? 'fa-sun' : 'fa-moon'); tb.setAttribute('aria-label', d ? 'Switch to light' : 'Switch to dark'); tb.title = tb.getAttribute('aria-label'); [].forEach.call($('looks').children, function (b) { b.setAttribute('aria-checked', String(b.dataset.look === v)); }); }
  T.onChange(look); look(); tb.onclick = T.toggle; $('looks').onclick = function (e) { var b = e.target.closest('[data-look]'); if (b) T.set(b.dataset.look); };

  g.DeskLook = { render: render, settings: settings };
})(window);
