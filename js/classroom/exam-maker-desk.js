/* =========================================================
   Paisley Exam Maker, from the Studio Desk (Resources > Learning Resources > Exam Maker)
   -----------------------------------------------------------
   What other schools may use, and who is using it.
     ExamMakerDesk.open(rows, done)     rows: the resourceBank rows already loaded
   Opening writes `open: true` on a resourceBank row. functions/exam-maker.js serves open rows that we wrote,
   and nothing else. Questions by someone else cannot be opened here, and the server refuses them anyway.
========================================================= */
var ExamMakerDesk = (function () {
  'use strict';
  var LINK = 'https://www.paisleystudio.online/exam-maker', KIND = { school: 'School', centre: 'Tuition centre', tutor: 'Tutor', parent: 'Parent' };
  function db() { return firebase.firestore(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function ic(n) { return '<i class="fas ' + n + '" aria-hidden="true"></i>'; }
  function btn(a, icon, label, cls, more) { return '<button type="button" class="rb-b' + (cls ? ' ' + cls : '') + '" data-a="' + a + '"' + (more || '') + '>' + (icon ? ic(icon) + ' ' : '') + label + '</button>'; }
  function toast(t, k) { if (window.PaisleyUI) PaisleyUI.toast(t, k || 'success'); }
  function sure(t, o) { return window.PaisleyUI ? PaisleyUI.confirm(t, o || {}) : Promise.resolve(confirm(t)); }
  /* A name such as 0580_s23_qp_42, or an exam board's, means somebody should look twice. */
  function board(r) { return r.kind === 'import' && /\b\d{4}[ _\/-]?(?:\d{2}[ _\/-])?[msw]\d\d|[ _]qp[ _]|past paper|ucles|cambridge|pearson|edexcel|aqa|\bocr\b|igcse/i.test(r.title || ''); }
  function count(r) { return r.kind === 'topic' ? r.qs.length : r.count || 0; }
  function unchecked(r) { return r.kind === 'topic' ? r.qs.filter(function (q) { return r.checked.indexOf(q.id) < 0; }).length : 0; }

  function open(rows, done) {
    var w = ResourceBank.window('Exam Maker', true), tab = 'open', makers = null, touched = false, can = rows.filter(function (r) { return (r.kind === 'topic' || r.kind === 'import') && count(r); });
    w.onclose = function () { if (touched && done) done(); }; w.foot.innerHTML = '<a class="rb-b" href="' + LINK + '" target="_blank" rel="noopener">' + ic('fa-arrow-up-right-from-square') + ' See the page</a>' + btn('copy', 'fa-link', 'Copy the link', 'go');
    function draw() {
      var mine = can.filter(function (r) { return r.own !== false; }), on = mine.filter(function (r) { return r.open; }), others = can.length - mine.length, by = {}; mine.forEach(function (r) { (by[r.subjectName || r.subjectId] = by[r.subjectName || r.subjectId] || []).push(r); });
      w.main.innerHTML = '<div class="rb"><p class="rb-soft" style="margin-bottom:.9rem">Other schools, tutors and parents make exams from the questions you open here, under their own name and logo.</p><div class="rb-bar"><div class="rb-seg" role="group"><button type="button" data-a="tab" data-id="open" aria-pressed="' + (tab === 'open') + '">Questions they can use</button><button type="button" data-a="tab" data-id="who" aria-pressed="' + (tab === 'who') + '">Who is using it' + (makers ? ' (' + makers.length + ')' : '') + '</button></div></div>' + (tab === 'who' ? who() :
        (mine.length ? '<div class="rb-many"><b>' + plural(on.reduce(function (a, r) { return a + count(r); }, 0), 'question') + ' open</b><span class="sp"></span>' + (on.length < mine.length ? btn('all', 'fa-lock-open', 'Open all', 'sm') : '') + (on.length ? btn('none', 'fa-lock', 'Close all', 'sm') : '') + '</div>' + Object.keys(by).sort().map(function (s) { return '<h3 style="margin:1rem 0 .5rem">' + esc(s) + '</h3><div class="rb-list">' + by[s].map(function (r) { var u = unchecked(r); return '<div class="rb-row"><div><b>' + esc(r.topic || r.title) + '</b><small>' + (r.kind === 'import' ? 'Uploaded PDF. ' : '') + 'Year ' + esc(r.year) + '. ' + plural(count(r), 'question') + '</small></div><div class="end">' + (u ? '<span class="rb-tag amber">' + u + ' to check</span>' : '') + (board(r) ? '<span class="rb-tag amber">Exam board name</span>' : '') + (r.open ? '<span class="rb-tag good">' + ic('fa-check') + ' Open</span>' : '') + btn('flip', r.open ? 'fa-lock' : 'fa-lock-open', r.open ? 'Close' : 'Open', 'sm', ' data-id="' + esc(r.id) + '"') + '</div></div>'; }).join('') + '</div>'; }).join('') : '<div class="rb-none">There are no questions written by us yet. Add a starter pack or write some first.</div>') +
        (others ? '<p class="rb-soft" style="margin-top:1rem">' + plural(others, 'paper') + ' written by someone else ' + (others === 1 ? 'is' : 'are') + ' not listed. Only questions you wrote can go out under another school’s name.</p>' : '')) + '</div>';
    }
    function who() {
      if (!makers) return '<div class="rb-none"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Loading</div>';
      return makers.length ? '<div class="rb-list">' + makers.map(function (m) { var at = m.createdAt && m.createdAt.toDate ? m.createdAt.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; return '<div class="rb-row"><div><b>' + esc(m.org) + '</b><small>' + esc(KIND[m.kind] || '') + '. ' + esc(m.name) + ', <a href="mailto:' + esc(m.email) + '">' + esc(m.email) + '</a></small></div><div class="end"><span class="rb-tag plain">' + plural(m.papers || 0, 'exam') + '</span><span class="rb-tag plain">Since ' + esc(at) + '</span>' + (m.blocked ? '<span class="rb-tag amber">Blocked</span>' : '') + btn('block', m.blocked ? 'fa-lock-open' : 'fa-ban', m.blocked ? 'Unblock' : 'Block', 'sm', ' data-id="' + esc(m.id) + '"') + '</div></div>'; }).join('') + '</div>' : '<div class="rb-none">Nobody has started yet. Share the link to invite them.</div>';
    }
    async function set(L, on) {
      if (on) {
        var u = L.reduce(function (a, r) { return a + unchecked(r); }, 0), b = L.filter(board).length, n = L.reduce(function (a, r) { return a + count(r); }, 0);
        if (!await sure('Did Paisley Studio write ' + (n === 1 ? 'this question' : 'these ' + n + ' questions') + '? They will be printed under other schools’ names. Past papers from Cambridge, Pearson or another board must stay closed.' + (b ? ' ' + plural(b, 'paper') + ' here ' + (b === 1 ? 'has' : 'have') + ' an exam board’s name.' : '') + (u ? ' ' + plural(u, 'question') + ' ' + (u === 1 ? 'is' : 'are') + ' not marked as checked yet.' : ''), { title: 'Open to the Exam Maker', confirmLabel: 'Yes, we wrote them' })) return;
      }
      for (var i = 0; i < L.length; i += 400) { var g = db().batch(); L.slice(i, i + 400).forEach(function (r) { g.update(db().collection('resourceBank').doc(r.id), { open: on }); }); await g.commit(); }
      L.forEach(function (r) { r.open = on; }); touched = true; toast(on ? 'Open. The page shows them within two minutes' : 'Closed. They leave the page within two minutes'); draw();
    }
    w.ov.addEventListener('click', async function (e) {
      var t = e.target.closest('[data-a]'); if (!t || t.disabled) return; var a = t.dataset.a, id = t.dataset.id, mine = can.filter(function (r) { return r.own !== false; });
      try {
        if (a === 'copy') { await navigator.clipboard.writeText(LINK); return toast('Link copied'); }
        if (a === 'tab') { tab = id; draw(); if (id === 'who' && !makers) { var s = await db().collection('examMakers').orderBy('createdAt', 'desc').limit(300).get(); makers = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); draw(); } return; }
        if (a === 'flip') { var r = can.filter(function (k) { return k.id === id; })[0]; return await set([r], !r.open); }
        /* Open all leaves out anything that looks like an exam board's paper: those are opened one at a time. */
        if (a === 'all') { var L = mine.filter(function (k) { return !k.open && !board(k); }); return L.length ? await set(L, true) : toast('What is left has an exam board’s name. Open those one at a time', 'warning'); }
        if (a === 'none') return await set(mine.filter(function (k) { return k.open; }), false);
        if (a === 'block') { var m = makers.filter(function (k) { return k.id === id; })[0]; if (!m.blocked && !await sure(m.org + ' will not be able to open its workspace.', { title: 'Block ' + m.org, confirmLabel: 'Block', danger: true })) return; await db().collection('examMakers').doc(id).update({ blocked: !m.blocked }); m.blocked = !m.blocked; draw(); }
      } catch (x) { console.error('exam maker desk:', x); toast(x.code === 'permission-denied' ? 'You do not have permission to do that.' : 'That did not work. Try again.', 'error'); }
    });
    draw();
  }
  return { open: open, looksLikeBoard: board };
})();
