/* Demo school: Student Portal (classwork and homework by subject, hand-ins, exams, results, timetable, attendance). */
(function () {
  'use strict';
  var D = PZDemo, U = DemoUI, esc = U.esc;

  function rows(ctx, kinds) {
    return D.studentWork(ctx.me.id).filter(function (w) { return kinds.indexOf(w.kind) !== -1; }).map(function (w) {
      var sub = D.sub(w.id, ctx.me.id);
      return { w: w, c: D.cls(w.classId), sub: sub, stat: D.statusOf(w, sub) };
    });
  }
  function todo(r) { return (r.stat.k === 'todo') || (r.stat.k === 'missing' && Date.now() - r.w.dueAt < 7 * D.DAY); }

  function openWork(ctx, wid) {
    var picked = '';
    U.modal({ title: D.get().work[wid].title, sub: D.classLabel(D.cls(D.get().work[wid].classId)), body: function (el) {
      var w = D.get().work[wid], sub = D.sub(wid, ctx.me.id), stat = D.statusOf(w, sub), p = D.pct(w, sub), isExam = w.kind === 'exam';
      var canHand = !sub && (!isExam || Date.now() >= w.dueAt - D.DAY / 2);
      el.innerHTML = '<dl class="kv"><dt>Type</dt><dd><i class="fas ' + U.KIND[w.kind][0] + '"></i> ' + U.KIND[w.kind][1] + '</dd><dt>Tutor</dt><dd>' + esc(D.person(D.cls(w.classId).tutorId).name) + '</dd><dt>Set</dt><dd>' + U.when(w.setAt) + '</dd><dt>' + (isExam ? 'Exam day' : 'Due') + '</dt><dd>' + U.when(w.dueAt) + ' <span class="muted small">(' + U.ago(w.dueAt) + ')</span></dd><dt>Status</dt><dd>' + U.badge(stat) + '</dd></dl>' +
        (w.brief ? '<div class="section-t">Instructions</div><div class="small" style="line-height:1.6">' + esc(w.brief) + '</div>' : '') +
        (isExam ? '<div class="confirm"><i class="fas fa-envelope-open-text"></i><span>Your exam papers were sent to your parent. Ask them for the papers on the exam day.</span></div>' : '<div class="section-t">Files</div><div data-files></div>') +
        (sub ? '<div class="section-t">Your hand-in</div><div class="small">' + U.when(sub.at) + (sub.late ? ' <span class="badge warn">Late</span>' : '') + '</div>' + (sub.text ? '<div class="quote">' + esc(sub.text) + '</div>' : '') + (sub.file ? '<div class="file" style="margin-top:.4rem"><i class="fas fa-file-pdf"></i><span class="n">' + esc(sub.file) + '</span></div>' : '') : '') +
        (D.isMarked(w, sub) ? '<div class="section-t">Marking</div><div class="row"><b style="font-size:1.25rem;color:var(--brand-deep)">' + sub.mark + ' / ' + w.outOf + '</b>' + U.gradeBadge(p) + '</div>' + (sub.feedback ? '<div class="quote">' + esc(sub.feedback) + '</div>' : '') : sub && sub.status === 'graded' ? '<div class="confirm"><i class="fas fa-hourglass-half"></i>Marked. The school releases exam results to everyone together.</div>' : '') +
        (canHand ? '<div class="section-t">Hand in</div><div class="field"><label>Your answer or a note for your tutor</label><textarea data-text placeholder="Type your answer, or say what you are attaching"></textarea></div><div class="field"><label>Attach your work</label><input type="file" data-file accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"><div class="hint">In the demo only the file name is kept.</div></div><button class="btn deep" data-hand><i class="fas fa-paper-plane"></i>Hand in</button>'
          : !sub && isExam ? '<div class="muted small" style="margin-top:.8rem"><i class="fas fa-lock"></i> Hand-in opens on the exam day.</div>' : '');
      var f = el.querySelector('[data-files]'); if (f) U.files(f, w);
      var fi = el.querySelector('[data-file]'); if (fi) fi.onchange = function () { picked = fi.files[0] ? fi.files[0].name : ''; };
      var hb = el.querySelector('[data-hand]');
      if (hb) hb.onclick = function () {
        var text = el.querySelector('[data-text]').value.trim();
        if (!text && !picked) { U.toast('Write an answer or attach a file.', 'fa-circle-info'); return; }
        D.handIn(ctx.me.id, wid, { text: text, file: picked });
        U.toast('Handed in. Your tutor has been told.');
      };
    } });
  }

  function workView(el, ctx, kinds, key) {
    var st = ctx.state[key], all = rows(ctx, kinds);
    st.show = st.show || 'todo';
    if (!st.subject) {
      el.innerHTML = '<div class="cards">' + D.studentClasses(ctx.me.id).map(function (c) {
        var mine = all.filter(function (r) { return r.c.id === c.id; });
        if (!mine.length && kinds.length === 1) return '';
        var t = mine.filter(todo).length, m = mine.filter(function (r) { return r.stat.k === 'marked'; }).length;
        return U.subjectCard({ key: c.id, name: c.subjectName, count: t, meta: esc(D.person(c.tutorId).name) + ' · ' + c.room, foot: (t ? '<span class="badge warn">' + t + ' to do</span>' : '<span class="badge good"><i class="fas fa-check"></i>Up to date</span>') + '<span class="badge neutral">' + m + ' marked</span>' });
      }).join('') + '</div>';
      if (!el.querySelector('.card')) el.innerHTML = '<div class="panel"><div class="empty">Nothing here yet.</div></div>';
      el.querySelectorAll('[data-card]').forEach(function (b) { b.onclick = function () { st.subject = b.dataset.card; ctx.refresh(); }; });
      return;
    }
    var c = D.cls(st.subject), mine = all.filter(function (r) { return r.c.id === c.id; });
    var F = { todo: todo, handed: function (r) { return r.stat.k === 'submitted' || r.stat.k === 'held'; }, marked: function (r) { return r.stat.k === 'marked'; }, all: function () { return true; } };
    var shown = mine.filter(F[st.show]);
    el.innerHTML = '<button class="back" data-back><i class="fas fa-arrow-left"></i> All subjects</button><div class="panel"><div class="row"><b style="color:var(--brand-deep)"><i class="fas ' + U.subjectIcon(c.subjectName) + '"></i> ' + esc(c.subjectName) + '</b><span class="sp"></span>' +
      U.pills('show', [['todo', 'To do'], ['handed', 'Handed in'], ['marked', 'Marked'], ['all', 'All']].map(function (o) { return { v: o[0], label: o[1], count: mine.filter(F[o[0]]).length }; }), st.show) + '</div></div>' +
      (shown.length ? '<div class="wcards">' + shown.map(function (r) {
        var p = D.pct(r.w, r.sub);
        return '<div class="wcard' + (r.stat.k === 'marked' ? ' done' : '') + '">' + (todo(r) ? '<span class="bubble">1</span>' : '') + '<div class="k"><i class="fas ' + U.KIND[r.w.kind][0] + '"></i>' + U.KIND[r.w.kind][1] + '</div><h4>' + esc(r.w.title) + '</h4><div class="dates">Set ' + U.day(r.w.setAt) + ' · ' + (r.w.kind === 'exam' ? 'Exam ' : 'Due ') + U.day(r.w.dueAt) + '</div><div class="chips">' + U.badge(r.stat) + (r.stat.k === 'marked' ? U.gradeBadge(p) : '') + '</div><div class="acts"><button class="btn ' + (todo(r) ? 'deep' : 'ghost') + ' sm" data-open="' + r.w.id + '"><i class="fas ' + (todo(r) ? 'fa-pen' : 'fa-up-right-from-square') + '"></i>' + (todo(r) && r.w.kind !== 'exam' ? 'Open and hand in' : 'Open') + '</button></div></div>';
      }).join('') + '</div>' : '<div class="panel"><div class="empty"><i class="fas fa-mug-hot"></i> Nothing here.</div></div>');
    el.querySelector('[data-back]').onclick = function () { st.subject = null; ctx.refresh(); };
    U.onPills(el, 'show', function (v) { st.show = v; ctx.refresh(); });
    el.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { openWork(ctx, b.dataset.open); }; });
  }

  function overview(el, ctx) {
    var all = rows(ctx, ['homework', 'classwork', 'exam']), due = all.filter(todo).sort(function (a, b) { return a.w.dueAt - b.w.dueAt; });
    var marked = all.filter(function (r) { return r.stat.k === 'marked'; }).sort(function (a, b) { return (b.sub.releasedAt || b.sub.gradedAt) - (a.sub.releasedAt || a.sub.gradedAt); });
    var avg = marked.length ? Math.round(marked.reduce(function (a, r) { return a + D.pct(r.w, r.sub); }, 0) / marked.length) : null;
    var att = D.attendanceOf(ctx.me.id, 30);
    var today = D.lessonsOn(Date.now(), function (c, s) { return s.year === ctx.me.year; });
    var wd = new Date().getDay();
    el.innerHTML = '<div class="panel" style="background:linear-gradient(120deg,var(--brand-deep),var(--brand));color:#fff;border:none"><div class="row"><div style="flex:1"><div style="font-size:.72rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.85">' + esc(D.yearLabel(ctx.me.year)) + ' · ' + esc(D.get().school.name) + '</div><div style="font-size:1.35rem;font-weight:800;margin-top:.2rem">Hello, ' + esc(ctx.me.first) + '</div><div style="opacity:.9;font-size:.85rem;margin-top:.2rem">' + (due.length ? 'You have ' + U.plural(due.length, 'piece', 'pieces') + ' of work to do.' : 'You are up to date. Well done.') + '</div></div><button class="btn" style="background:#fff;color:var(--brand-deep)" data-go="work"><i class="fas fa-book"></i>My work</button></div></div>' +
      U.stats([{ label: 'To do', value: due.length, icon: 'fa-list-check', go: 'work' }, { label: 'Average mark', value: avg == null ? '-' : avg + '%', icon: 'fa-chart-column', go: 'results' }, { label: 'Attendance', value: att.rate == null ? '-' : att.rate + '%', icon: 'fa-clipboard-user', go: 'attendance' }, { label: 'Exams coming', value: all.filter(function (r) { return r.w.kind === 'exam' && r.w.dueAt > Date.now(); }).length, icon: 'fa-file-signature', go: 'exams' }]) +
      '<div class="grid2"><div class="panel"><div class="ph"><h3>Due soon</h3></div>' + (due.length ? '<div class="list">' + due.slice(0, 6).map(function (r) { return '<div class="li click" data-open="' + r.w.id + '"><div class="ic"><i class="fas ' + U.subjectIcon(r.c.subjectName) + '"></i></div><div class="tx"><b>' + esc(r.w.title) + '</b><span>' + esc(r.c.subjectName) + ' · ' + (r.stat.k === 'missing' ? 'was due ' : 'due ') + U.ago(r.w.dueAt) + '</span></div>' + U.badge(r.stat) + '</div>'; }).join('') + '</div>' : '<div class="empty">Nothing due.</div>') + '</div>' +
      '<div class="panel"><div class="ph"><h3>' + (wd === 0 || wd === 6 ? 'Friday’s lessons' : 'Today’s lessons') + '</h3><button class="btn ghost sm" data-go="timetable">Timetable</button></div>' + (today.length ? '<div class="list">' + today.map(function (l) { var live = Date.now() >= l.start && Date.now() < l.end; return '<div class="li"><div class="ic"><i class="fas ' + U.subjectIcon(l.cls.subjectName) + '"></i></div><div class="tx"><b>' + esc(l.cls.subjectName) + '</b><span>' + U.time(l.start) + ' to ' + U.time(l.end) + ' · ' + esc(l.cls.room) + '</span></div>' + (live ? '<span class="badge good">Now</span>' : '') + '</div>'; }).join('') + '</div>' : '<div class="empty">No lessons.</div>') + '</div></div>' +
      '<div class="panel" style="margin-top:1.1rem"><div class="ph"><h3>Latest marks</h3><button class="btn ghost sm" data-go="results">Results</button></div>' + (marked.length ? '<div class="list">' + marked.slice(0, 4).map(function (r) { return '<div class="li click" data-open="' + r.w.id + '"><div class="ic"><i class="fas fa-circle-check"></i></div><div class="tx"><b>' + esc(r.w.title) + '</b><span>' + esc(r.c.subjectName) + ' · ' + esc(r.sub.feedback || '') + '</span></div>' + U.gradeBadge(D.pct(r.w, r.sub)) + '</div>'; }).join('') + '</div>' : '<div class="empty">No marks yet.</div>') + '</div>';
    el.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { openWork(ctx, b.dataset.open); }; });
  }

  function results(el, ctx) {
    var all = rows(ctx, ['homework', 'classwork', 'exam']).filter(function (r) { return r.stat.k === 'marked'; });
    var subs = D.studentClasses(ctx.me.id).map(function (c) { var m = all.filter(function (r) { return r.c.id === c.id; }); return { c: c, avg: m.length ? Math.round(m.reduce(function (a, r) { return a + D.pct(r.w, r.sub); }, 0) / m.length) : null }; }).filter(function (x) { return x.avg != null; });
    var exams = all.filter(function (r) { return r.w.kind === 'exam'; });
    var overall = subs.length ? Math.round(subs.reduce(function (a, x) { return a + x.avg; }, 0) / subs.length) : null;
    el.innerHTML = '<div class="grid2"><div class="panel"><div class="ph"><h3>My average by subject</h3></div>' + U.bars(subs.map(function (x) { return { label: x.c.subjectName, icon: U.subjectIcon(x.c.subjectName), value: x.avg, text: x.avg + '%', tone: x.avg < 50 ? 'warn' : '' }; }), { max: 100 }) + '</div>' +
      '<div class="panel"><div class="ph"><h3>Overall</h3></div><div class="row" style="gap:1.2rem">' + U.ring(overall, 'average') + '<div><b style="font-size:1.6rem;color:var(--brand-deep)">' + esc(D.grade(overall)) + '</b><div class="muted small">' + U.plural(all.length, 'marked piece', 'marked pieces') + ' of work</div></div></div></div></div>' +
      '<div class="panel" style="margin-top:1.1rem"><div class="ph"><h3>Exam results</h3></div>' + (exams.length ? '<div class="tblwrap"><table class="tbl"><thead><tr><th>Exam</th><th>Subject</th><th>Mark</th><th>Grade</th></tr></thead><tbody>' + exams.map(function (r) { return '<tr class="click" data-open="' + r.w.id + '"><td><b>' + esc(r.w.title) + '</b></td><td>' + esc(r.c.subjectName) + '</td><td>' + r.sub.mark + '/' + r.w.outOf + '</td><td>' + U.gradeBadge(D.pct(r.w, r.sub)) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">No exam results yet.</div>') + '</div>';
    var rc = PZLive.reports.get(ctx.me.id);
    if (rc) { var top = document.createElement('div'); top.className = 'banner'; top.innerHTML = '<div class="bi"><i class="fas fa-file-lines"></i></div><div class="bt"><b>Your report card is ready</b><span>Overall ' + rc.card.avg + '% (' + esc(rc.card.g) + '), position ' + rc.card.pos + ' of ' + rc.card.of + '. Published ' + U.when(rc.at) + '.</span></div><button class="btn deep"><i class="fas fa-file-pdf"></i>Open the report card</button>'; el.insertBefore(top, el.firstChild); top.querySelector('button').onclick = function () { DemoAdminPlus.showCard(rc.card, rc.note, rc.at); }; }
    el.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { openWork(ctx, b.dataset.open); }; });
  }

  function attendance(el, ctx) {
    var a = D.attendanceOf(ctx.me.id, 30);
    el.innerHTML = '<div class="panel"><div class="row" style="gap:1.4rem">' + U.ring(a.rate, 'present') + '<div class="stack" style="gap:.4rem;font-size:.85rem"><span><span class="badge good">' + a.P + '</span> on time</span><span><span class="badge warn">' + a.L + '</span> late</span><span><span class="badge bad">' + a.A + '</span> absent</span></div></div></div>' +
      '<div class="panel"><div class="ph"><h3>Recent lessons</h3></div><div class="tblwrap"><table class="tbl"><thead><tr><th>Date</th><th>Time</th><th>Subject</th><th>Status</th></tr></thead><tbody>' + a.rows.slice(0, 30).map(function (r) { var c = D.cls(r.classId); return '<tr><td>' + U.dayLong(new Date(r.date + 'T12:00').getTime()) + '</td><td>' + D.PERIODS[r.p][0] + '</td><td>' + esc(c.subjectName) + '</td><td>' + (r.st === 'A' ? '<span class="badge bad">Absent</span>' : r.st === 'L' ? '<span class="badge warn">Late</span>' : '<span class="badge good">Present</span>') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
  }

  /* ---------- the online test: leaving this window is noticed for real ---------- */
  var gone = 0, watching = false;
  function writing() { var q = D.get() && PZLive.quiz.get(), m = D.me('student'), t = q && m && q.tries[m.id]; return t && !t.done && q.ends > Date.now() ? m.id : null; }
  function watchTest() {
    if (watching) return; watching = true;
    var out = function () { if (!gone && writing()) gone = Date.now(); }, back = function () { if (!gone || document.hidden) return; var ms = Date.now() - gone, id = writing(); gone = 0; if (id && ms > 700) { PZLive.quiz.left(id, ms / 1000); U.toast('You left the test. The school can see this.', 'fa-eye'); } };
    document.addEventListener('visibilitychange', function () { if (document.hidden) out(); else back(); });
    if (window.top === window) { window.addEventListener('blur', out); window.addEventListener('focus', back); }
  }
  function test(el, ctx) {
    var q = PZLive.quiz.get(), t = q && q.tries[ctx.me.id], QS = PZLive.quiz.QS;
    if (!q || (q.ends < Date.now() && !t)) { el.innerHTML = '<div class="panel"><div class="empty"><i class="fas fa-mug-hot"></i> No test is open. When the school opens one, it appears here.</div></div>'; return; }
    if (!t) {
      el.innerHTML = '<div class="panel" style="text-align:center;padding:2.4rem 1.2rem"><div class="bigic"><i class="fas fa-stopwatch"></i></div><h3>' + esc(q.title) + '</h3><p class="muted" style="line-height:1.6">Six questions. Closes at ' + U.time(q.ends) + '. Stay on this page: the school sees when you leave it.</p><button class="btn deep" data-begin><i class="fas fa-play"></i>Start the test</button></div>';
      el.querySelector('[data-begin]').onclick = function () { PZLive.quiz.begin(ctx.me.id); }; return;
    }
    watchTest();
    var done = !!t.done || q.ends < Date.now();
    el.innerHTML = (done ? '<div class="panel"><div class="row" style="gap:1.2rem">' + U.ring(Math.round(100 * (t.score || 0) / QS.length), 'score') + '<div><b style="font-size:1.3rem;color:var(--brand-deep)">' + (t.score || 0) + ' out of ' + QS.length + '</b><div class="muted small">Marked straight away.' + (t.ev.length ? ' You left the test ' + U.plural(t.ev.length, 'time') + '.' : ' You stayed on the test throughout.') + '</div></div></div></div>' : '') +
      QS.map(function (x, i) { return '<div class="panel qz"><h3>' + (i + 1) + '. ' + esc(x.q) + '</h3><div class="opts">' + x.a.map(function (a, k) { var on = t.ans[i] === k; return '<button type="button" class="' + (on ? 'on' : '') + (done && k === x.k ? ' right' : '') + (done && on && k !== x.k ? ' wrong' : '') + '" data-q="' + i + '" data-k="' + k + '"' + (done ? ' disabled' : '') + '>' + esc(a) + '</button>'; }).join('') + '</div></div>'; }).join('') +
      (done ? '' : '<div class="row"><span class="muted small">' + Object.keys(t.ans).length + ' of ' + QS.length + ' answered</span><span class="sp"></span><button class="btn deep" data-finish><i class="fas fa-check"></i>Finish the test</button></div>');
    el.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { PZLive.quiz.answer(ctx.me.id, +b.dataset.q, +b.dataset.k); }; });
    var f = el.querySelector('[data-finish]'); if (f) f.onclick = function () { PZLive.quiz.finish(ctx.me.id); window.scrollTo(0, 0); };
  }

  window.addEventListener('DOMContentLoaded', function () {
    U.shell({
      portal: 'student', label: 'Student Portal',
      nav: [
        { id: 'overview', label: 'Overview', icon: 'fa-house' }, { id: 'work', label: 'Classwork & Homework', icon: 'fa-book' },
        { id: 'exams', label: 'Exams', icon: 'fa-file-signature' }, { id: 'test', label: 'Live test', icon: 'fa-stopwatch' }, { id: 'results', label: 'My Results', icon: 'fa-chart-column' },
        { id: 'timetable', label: 'Timetable', icon: 'fa-calendar-week' }, { id: 'attendance', label: 'Attendance', icon: 'fa-clipboard-user' },
        { id: 'notices', label: 'Notices', icon: 'fa-bullhorn' }
      ],
      badge: function (id, ctx) {
        if (id === 'work') return rows(ctx, ['homework', 'classwork']).filter(todo).length;
        if (id === 'test') { var q = PZLive.quiz.get(); return q && q.ends > Date.now() && !(q.tries[ctx.me.id] || {}).done ? 1 : 0; }
        if (id === 'exams') return rows(ctx, ['exam']).filter(function (r) { return r.w.dueAt > Date.now(); }).length;
        return 0;
      },
      sub: function (id, ctx) { return { overview: D.yearLabel(ctx.me.year), work: 'Pick a subject to see its work and hand it in.', exams: 'Your papers go to your parent; hand in your answers here.', test: 'Marked the moment you finish.', results: 'Your marks and grades.', timetable: 'Your week.', attendance: 'From each lesson register.', notices: 'From the school.' }[id]; },
      views: {
        overview: overview,
        work: function (el, ctx) { workView(el, ctx, ['homework', 'classwork'], 'work'); },
        exams: function (el, ctx) { workView(el, ctx, ['exam'], 'exams'); },
        test: test, results: results, attendance: attendance,
        timetable: function (el, ctx) { el.innerHTML = '<div class="panel">' + U.timetable(function (s) { return s.year === ctx.me.year; }, function (c) { return c.room + ' · ' + D.person(c.tutorId).name; }) + '</div>'; },
        notices: function (el) { var ns = D.noticesFor('students'); el.innerHTML = '<div class="panel">' + (ns.length ? '<div class="list">' + ns.map(function (n) { return '<div class="li"><div class="ic"><i class="fas ' + n.icon + '"></i></div><div class="tx"><b>' + esc(n.title) + '</b><span>' + esc(n.body) + '</span></div><span class="muted small">' + U.when(n.at) + '</span></div>'; }).join('') + '</div>' : '<div class="empty">No notices.</div>') + '</div>'; }
      }
    });
  });
})();
