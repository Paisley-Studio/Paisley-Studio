/* Demo Admin Portal: the principal's brief, report cards and the live test. Used by admin.js. */
var DemoAdminPlus = (function () {
  'use strict';
  var D = PZDemo, U = DemoUI, L = PZLive, esc = U.esc;
  function row(x, i) { return '<div class="bf ' + x.level + '"><div class="ic"><i class="fas ' + x.icon + '"></i></div><div class="tx"><b>' + esc(x.title) + '</b><span>' + esc(x.why) + '</span></div><button class="btn ' + (x.level === 'high' ? 'deep' : 'ghost') + ' sm" data-bf="' + i + '">' + esc(x.label) + '</button></div>'; }
  function bind(el, list, ctx) {
    el.querySelectorAll('[data-bf]').forEach(function (b) {
      b.onclick = function () {
        var x = list[+b.dataset.bf];
        if (!x.sid) { L.settle(ctx.me.id, x); U.toast(x.tid ? 'Reminder sent.' : L.plural(x.pids.length, 'family', 'families') + ' reminded.', 'fa-paper-plane'); return; }
        U.modal({ title: x.label, sub: D.person(D.person(x.sid).parents[0]).name + ', about ' + D.person(x.sid).name, live: false, body: function (m) { m.innerHTML = '<div class="field"><label>Drafted from the school’s own records. Change anything you like.</label><textarea data-msg style="min-height:210px">' + esc(L.draft(x)) + '</textarea></div>'; },
          foot: [{ label: 'Send', cls: 'deep', icon: 'fa-paper-plane', onClick: function (close, btn) { var t = btn.closest('.mod').querySelector('[data-msg]').value.trim(); if (!t) return; close(); L.message(ctx.me.id, x, t); U.toast('Sent. It is in the parent’s portal now.', 'fa-paper-plane'); } }] });
      };
    });
  }
  function briefCard(el, ctx) {
    var list = L.brief();
    el.innerHTML = '<div class="panel"><div class="ph"><div><h3>Your brief for today</h3><span class="muted small">Worked out from registers, marks, hand-ins and the Guardian Diary</span></div>' + (list.length > 3 ? '<button class="btn ghost sm" data-go="brief">All ' + list.length + '</button>' : '') + '</div>' + (list.length ? '<div class="bfs">' + list.slice(0, 3).map(row).join('') + '</div>' : '<div class="empty">Nothing needs you right now.</div>') + '</div>';
    bind(el, list, ctx);
  }
  function brief(el, ctx) {
    var list = L.brief(), all = D.list('student').map(function (s) { return L.student(s.id); }).filter(function (x) { return x.now != null && x.before != null; }).sort(function (a, b) { return b.drop - a.drop; });
    el.innerHTML = '<div class="panel"><div class="ph"><h3>What needs you</h3><span class="muted small">' + L.plural(list.length, 'thing') + '</span></div>' + (list.length ? '<div class="bfs">' + list.map(row).join('') + '</div>' : '<div class="empty">Everything is dealt with.</div>') + '</div>' +
      '<div class="panel"><div class="ph"><h3>Marks: the last ten days against before</h3><span class="muted small">Largest falls first</span></div><div class="tblwrap"><table class="tbl"><thead><tr><th>Student</th><th>Before</th><th>Now</th><th>Change</th><th>Attendance, 14 days</th><th>Not handed in</th></tr></thead><tbody>' + all.map(function (x) {
        return '<tr><td><b>' + esc(x.s.name) + '</b><div class="muted small">' + esc(D.yearLabel(x.s.year)) + '</div></td><td>' + x.before + '%</td><td>' + x.now + '%</td><td><span class="badge ' + (x.drop >= 8 ? 'bad' : x.drop <= -8 ? 'good' : 'neutral') + '">' + (x.drop > 0 ? '-' : '+') + Math.abs(x.drop) + '</span></td><td>' + (x.att == null ? '-' : x.att + '%') + '</td><td>' + x.missing + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
    bind(el, list, ctx);
  }
  function showCard(c, note, at) {
    var url = URL.createObjectURL(L.reports.pdf(c, note, at));
    U.modal({ title: c.name, sub: 'Report card, ' + D.yearLabel(c.year), wide: true, live: false, onClose: function () { URL.revokeObjectURL(url); }, body: function (b) { b.style.padding = '0'; b.innerHTML = '<iframe title="Report card" src="' + url + '"></iframe>'; },
      foot: [{ label: 'Download', icon: 'fa-download', onClick: function () { var a = document.createElement('a'); a.href = url; a.download = c.name + ' - report card.pdf'; a.click(); } }] });
  }
  function reports(el, ctx) {
    var st = ctx.state.reports, ys = D.curriculum().years; st.year = st.year || String(D.person(D.get().featured.student).year);
    var cards = L.reports.compute(st.year), pub = (D.get().reports || {})[st.year];
    el.innerHTML = '<div class="row" style="margin-bottom:1rem">' + U.pills('year', ys.map(function (y) { return { v: y, label: D.yearLabel(y) }; }), st.year) + '</div>' +
      '<div class="panel"><div class="ph"><div><h3>' + L.plural(cards.length, 'report card') + ', already written</h3><span class="muted small">70% exams, 30% coursework. Grades, positions and comments come from marks the tutors have already given.</span></div>' + (pub ? '<span class="badge good"><i class="fas fa-check"></i>With parents since ' + U.time(pub.at) + '</span>' : '') + '</div>' +
      '<div class="field"><label>Your remarks on every card</label><textarea data-note placeholder="Leave this empty to use the standard remark.">' + esc(st.note != null ? st.note : pub ? pub.note : '') + '</textarea></div><div class="row"><span class="sp"></span><button class="btn deep" data-pub><i class="fas fa-paper-plane"></i>' + (pub ? 'Publish again' : 'Publish to every parent') + '</button></div></div>' +
      '<div class="panel"><div class="tblwrap"><table class="tbl"><thead><tr><th>Position</th><th>Student</th><th>Average</th><th>Best subject</th><th>Needs work</th><th></th></tr></thead><tbody>' + cards.map(function (c, i) {
        var o = c.subs.slice().sort(function (a, b) { return b.p - a.p; });
        return '<tr class="click" data-c="' + i + '"><td>' + c.pos + '</td><td><b>' + esc(c.name) + '</b></td><td>' + U.gradeBadge(c.avg) + '</td><td class="small">' + esc(o[0].name) + ' ' + o[0].p + '%</td><td class="small">' + esc(o[o.length - 1].name) + ' ' + o[o.length - 1].p + '%</td><td style="text-align:right"><button class="btn ghost sm"><i class="fas fa-file-pdf"></i>Open</button></td></tr>';
      }).join('') + '</tbody></table></div></div>';
    var note = el.querySelector('[data-note]'); note.oninput = function () { st.note = note.value; };
    U.onPills(el, 'year', function (v) { st.year = v; st.note = null; ctx.refresh(); });
    el.querySelectorAll('[data-c]').forEach(function (r) { r.onclick = function () { showCard(cards[+r.dataset.c], note.value.trim()); }; });
    el.querySelector('[data-pub]').onclick = function () { var n = L.reports.publish(ctx.me.id, st.year, note.value.trim()); U.toast(L.plural(n, 'family has', 'families have') + ' the report card now.', 'fa-paper-plane'); };
  }
  function live(el, ctx) {
    var q = L.quiz.get(), d = D.get(), open = q && q.ends > Date.now(), n = L.quiz.QS.length;
    if (!q) {
      el.innerHTML = '<div class="panel" style="text-align:center;padding:2.6rem 1.4rem"><div class="bigic"><i class="fas fa-stopwatch"></i></div><h3>Watch a test while it happens</h3><p class="muted" style="max-width:52ch;margin:.4rem auto 1.2rem;line-height:1.6">Open a six-question Mathematics test. Nine classmates begin at once. Then open the student portal, start the test and switch to another window: you will see it here.</p><button class="btn deep" data-open><i class="fas fa-play"></i>Open the test</button></div>';
      el.querySelector('[data-open]').onclick = function () { L.quiz.open(ctx.me.id); U.toast('The test is open.', 'fa-stopwatch'); }; return;
    }
    var rs = D.roster(q.cid), tries = rs.map(function (s) { return { s: s, t: q.tries[s.id] }; }).sort(function (a, b) { return ((b.t && b.t.ev.length) || 0) - ((a.t && a.t.ev.length) || 0) || (b.t ? 1 : 0) - (a.t ? 1 : 0); });
    var doing = tries.filter(function (x) { return x.t && !x.t.done; }).length, done = tries.filter(function (x) { return x.t && x.t.done; }), away = tries.reduce(function (a, x) { return a + (x.t ? x.t.ev.length : 0); }, 0);
    el.innerHTML = U.stats([{ label: 'Writing now', value: doing, icon: 'fa-pen' }, { label: 'Finished', value: done.length + '/' + rs.length, icon: 'fa-circle-check' }, { label: 'Times someone left', value: away, icon: 'fa-eye' }, { label: 'Average so far', value: done.length ? Math.round(100 * done.reduce(function (a, x) { return a + x.t.score; }, 0) / done.length / n) + '%' : '-', icon: 'fa-chart-column' }]) +
      '<div class="panel"><div class="ph"><div><h3>' + esc(q.title) + ', ' + esc(D.yearLabel(d.classes[q.cid].year)) + '</h3><span class="muted small">' + (open ? 'Closes at ' + U.time(q.ends) + '. Marked the moment each student finishes.' : 'Closed at ' + U.time(q.ends) + '.') + '</span></div><div class="row"><button class="btn ghost sm" data-student><i class="fas fa-user-graduate"></i>Take it as ' + esc(D.person(d.featured.student).first) + '</button><button class="btn ghost sm" data-open><i class="fas fa-rotate"></i>Start again</button></div></div>' +
      '<div class="seats">' + tries.map(function (x) {
        var t = x.t, k = t ? Object.keys(t.ans).length : 0, bad = t && t.ev.length;
        return '<div class="seat' + (bad ? ' away' : '') + (t ? '' : ' idle') + '"><div class="row">' + U.avatar(x.s.name, true) + '<b>' + esc(x.s.name) + '</b></div><div class="dots">' + L.quiz.QS.map(function (_, i) { return '<i class="' + (i < k ? 'on' : '') + '"></i>'; }).join('') + '</div><span>' + (!t ? 'Not started' : t.done ? 'Finished, ' + t.score + '/' + n : 'Question ' + Math.min(n, k + 1) + ' of ' + n) + '</span>' + (bad ? '<em><i class="fas fa-eye"></i> Left ' + (bad === 1 ? 'once' : bad + ' times') + ', ' + t.ev.reduce(function (a, e) { return a + e.secs; }, 0) + ' s away</em>' : '') + '</div>';
      }).join('') + '</div></div>';
    el.querySelector('[data-open]').onclick = function () { L.quiz.open(ctx.me.id); };
    el.querySelector('[data-student]').onclick = function () { D.quick('student', d.featured.student); window.open('/demo/student#test', '_blank'); };
  }
  return { briefCard: briefCard, brief: brief, reports: reports, live: live, showCard: showCard };
})();
