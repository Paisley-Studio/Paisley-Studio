/* Demo school: Tutor Portal (classes with bubbles, marking, registers, timetable, Guardian Diary). */
(function () {
  'use strict';
  var D = PZDemo, U = DemoUI, esc = U.esc;
  var QUICK = ['Excellent work, clear and accurate.', 'Good effort. Show every step of your working.', 'Revise the key terms and try again.', 'Neat and complete. Keep it up.'];

  function queue(ctx) {
    var d = D.get(), out = [];
    D.tutorClasses(ctx.me.id).forEach(function (c) {
      D.workIn(c.id).forEach(function (w) {
        D.roster(c.id).forEach(function (s) { var x = d.subs[w.id + '|' + s.id]; if (x && x.status === 'submitted') out.push({ w: w, c: c, s: s, sub: x }); });
      });
    });
    return out.sort(function (a, b) { return a.sub.at - b.sub.at; });
  }
  function myLessons(ctx) { return D.lessonsOn(D.schoolDay(), function (c) { return c.tutorId === ctx.me.id; }); }
  function openRegs(ctx) { return myLessons(ctx).filter(function (l) { return !l.reg || l.reg.status !== 'submitted'; }); }

  /* Marking one hand-in; next() opens the following one in the queue. */
  function markModal(ctx, wid, sid, next) {
    var w = D.get().work[wid], s = D.person(sid), c = D.cls(w.classId);
    U.modal({ title: 'Mark: ' + s.name, sub: w.title + ' · ' + D.classLabel(c), live: false, body: function (el) {
      var x = D.sub(wid, sid);
      el.innerHTML = (x ? '<div class="section-t" style="margin-top:0">Hand-in</div><div class="small">' + U.when(x.at) + (x.late ? ' <span class="badge warn">Late</span>' : '') + '</div>' + (x.text ? '<div class="quote">' + esc(x.text) + '</div>' : '') + (x.file ? '<div class="file" style="margin-top:.4rem"><i class="fas fa-file-pdf"></i><span class="n">' + esc(x.file) + '</span><span class="muted small">student upload</span></div>' : '') : '<div class="confirm"><i class="fas fa-circle-info"></i>Nothing handed in. You can still record a mark.</div>') +
        '<div class="section-t">The paper</div><div data-files></div>' +
        '<div class="fgrid" style="margin-top:.9rem"><div class="field"><label>Mark (out of ' + w.outOf + ')</label><input type="number" min="0" max="' + w.outOf + '" data-mark value="' + (x && x.mark != null ? x.mark : '') + '"></div></div>' +
        '<div class="field"><label>Feedback</label><textarea data-fb>' + esc(x && x.feedback || '') + '</textarea><div class="checks" style="margin-top:.4rem">' + QUICK.map(function (q, i) { return '<label style="cursor:pointer" data-q="' + i + '"><i class="fas fa-plus"></i>' + esc(q.split('.')[0]) + '</label>'; }).join('') + '</div></div>' +
        (w.kind === 'exam' ? '<div class="muted small"><i class="fas fa-circle-info"></i> Exam marks stay with the school until the office releases the results to students and parents.</div>' : '<div class="muted small"><i class="fas fa-circle-info"></i> The student and their parent are told when you return it.</div>');
      U.files(el.querySelector('[data-files]'), w);
      el.querySelectorAll('[data-q]').forEach(function (q) { q.onclick = function () { var t = el.querySelector('[data-fb]'); t.value = (t.value ? t.value + ' ' : '') + QUICK[+q.dataset.q]; }; });
    }, foot: [
      { label: next ? 'Save and next' : (w.kind === 'exam' ? 'Save mark' : 'Return marked work'), cls: 'deep', icon: 'fa-check', onClick: function (close, btn) {
        var root = btn.closest('.mod'), m = root.querySelector('[data-mark]').value;
        if (m === '' || isNaN(+m) || +m < 0 || +m > w.outOf) { U.toast('Enter a mark from 0 to ' + w.outOf + '.', 'fa-circle-info'); return; }
        D.gradeWork(ctx.me.id, wid, sid, +m, root.querySelector('[data-fb]').value);
        close();
        U.toast(w.kind === 'exam' ? 'Mark saved.' : 'Returned to ' + s.first + '.');
        if (next) next();
      } }
    ] });
  }
  function markNext(ctx) { var q = queue(ctx); if (!q.length) { U.toast('All marked. Nice work.'); return; } markModal(ctx, q[0].w.id, q[0].s.id, q.length > 1 ? function () { markNext(ctx); } : null); }

  function handinsModal(ctx, wid) {
    U.modal({ title: D.get().work[wid].title, sub: D.classLabel(D.cls(D.get().work[wid].classId)), wide: true, body: function (el) {
      var w = D.get().work[wid];
      var rs = D.roster(w.classId).filter(function (s) { return D.canSee(w, s.id); });
      el.innerHTML = '<div data-files style="margin-bottom:.8rem"></div><div class="tblwrap"><table class="tbl"><thead><tr><th>Student</th><th>Handed in</th><th>Mark</th><th></th></tr></thead><tbody>' + rs.map(function (s) {
        var x = D.sub(wid, s.id), st = D.statusOf(w, x), p = D.pct(w, x);
        return '<tr><td><b>' + esc(s.name) + '</b></td><td>' + (x ? U.when(x.at) + (x.late ? ' <span class="badge warn">Late</span>' : '') : U.badge(st)) + '</td><td>' + (x && x.mark != null ? x.mark + '/' + w.outOf + ' ' + U.gradeBadge(p) + (w.kind === 'exam' && !x.released ? ' <span class="badge neutral">Not released</span>' : '') : '-') + '</td><td style="text-align:right"><button class="btn sm ' + (x && x.status === 'submitted' ? 'deep' : 'ghost') + '" data-m="' + s.id + '">' + (x && x.status === 'graded' ? 'Edit mark' : 'Mark') + '</button></td></tr>';
      }).join('') + '</tbody></table></div>';
      U.files(el.querySelector('[data-files]'), w);
      el.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { markModal(ctx, wid, b.dataset.m); }; });
    } });
  }

  function registerModal(ctx, lesson) {
    var roster = D.get().years[lesson.slot.year].roster.map(D.person);
    var marks = (lesson.reg && lesson.reg.marks) || roster.map(function () { return 'P'; }).join('');
    while (marks.length < roster.length) marks += 'P';
    var arr = marks.split('');
    U.modal({ title: 'Register: ' + D.classLabel(lesson.cls), sub: U.dayLong(lesson.start) + ', ' + U.time(lesson.start) + ' to ' + U.time(lesson.end) + ' · ' + lesson.cls.room, live: false, body: function (el) {
      function draw() {
        el.innerHTML = '<div class="row" style="margin-bottom:.6rem"><span class="badge good">' + arr.filter(function (m) { return m === 'P'; }).length + ' present</span><span class="badge warn">' + arr.filter(function (m) { return m === 'L'; }).length + ' late</span><span class="badge bad">' + arr.filter(function (m) { return m === 'A'; }).length + ' absent</span><span class="sp"></span><button class="btn ghost sm" data-allp>Everyone present</button></div>' +
          '<div class="list reg">' + roster.map(function (s, i) { return '<div class="li">' + U.avatar(s.name, true) + '<div class="tx"><b>' + esc(s.name) + '</b></div><div class="marks">' + ['P', 'L', 'A'].map(function (k) { return '<button class="mk ' + k + (arr[i] === k ? ' on' : '') + '" data-i="' + i + '" data-k="' + k + '" title="' + { P: 'Present', L: 'Late', A: 'Absent' }[k] + '">' + k + '</button>'; }).join('') + '</div></div>'; }).join('') + '</div>' +
          '<div class="muted small" style="margin-top:.6rem"><i class="fas fa-circle-info"></i> Parents of absent students are told when you submit.</div>';
        el.querySelectorAll('.mk').forEach(function (b) { b.onclick = function () { arr[+b.dataset.i] = b.dataset.k; draw(); }; });
        el.querySelector('[data-allp]').onclick = function () { arr = arr.map(function () { return 'P'; }); draw(); };
      }
      draw();
    }, foot: [
      { label: 'Save for later', cls: 'ghost', onClick: function (close) { D.saveRegister(ctx.me.id, lesson, arr.join(''), false); close(); U.toast('Register saved.'); } },
      { label: 'Submit register', cls: 'deep', icon: 'fa-clipboard-check', onClick: function (close) { D.saveRegister(ctx.me.id, lesson, arr.join(''), true); close(); U.toast('Register submitted.'); } }
    ] });
  }

  function classesView(el, ctx) {
    var st = ctx.state.classes, mine = D.tutorClasses(ctx.me.id);
    if (!st.cid) {
      el.innerHTML = '<div class="cards">' + mine.map(function (c) {
        var tm = D.workIn(c.id).reduce(function (a, w) { return a + D.toMark(w); }, 0);
        return U.subjectCard({ key: c.id, name: c.subjectName, count: tm, meta: esc(D.yearLabel(c.year)) + ' · ' + D.roster(c.id).length + ' students · ' + esc(c.room), foot: tm ? '<span class="badge warn">' + tm + ' to mark</span>' : '<span class="badge good"><i class="fas fa-check"></i>All marked</span>' });
      }).join('') + '</div>';
      el.querySelectorAll('[data-card]').forEach(function (b) { b.onclick = function () { st.cid = b.dataset.card; st.tab = 'work'; ctx.refresh(); }; });
      return;
    }
    var c = D.cls(st.cid), ws = D.workIn(c.id), rs = D.roster(c.id);
    var h = '<button class="back" data-back><i class="fas fa-arrow-left"></i> My classes</button><div class="panel"><div class="row"><div class="card" style="padding:0;border:none;width:auto;cursor:default;transform:none;box-shadow:none"><div class="ic" style="margin:0"><i class="fas ' + U.subjectIcon(c.subjectName) + '"></i></div></div><div><h3 style="margin:0">' + esc(D.classLabel(c)) + '</h3><span class="muted small">' + rs.length + ' students · ' + esc(c.room) + '</span></div><span class="sp"></span>' + U.pills('tab', [{ v: 'work', label: 'Work', icon: 'fa-layer-group' }, { v: 'students', label: 'Students', icon: 'fa-users' }], st.tab) + '</div></div>';
    if (st.tab === 'students') {
      h += '<div class="panel"><div class="tblwrap"><table class="tbl"><thead><tr><th>Student</th><th>Attendance</th><th>Average</th><th>Missing</th><th>Parent</th></tr></thead><tbody>' + rs.map(function (s) {
        var att = D.attendanceOf(s.id, 30), marks = ws.map(function (w) { var x = D.sub(w.id, s.id); return D.isMarked(w, x) ? D.pct(w, x) : null; }).filter(function (v) { return v != null; });
        var avg = marks.length ? Math.round(marks.reduce(function (a, b) { return a + b; }, 0) / marks.length) : null, miss = ws.filter(function (w) { return D.statusOf(w, D.sub(w.id, s.id)).k === 'missing'; }).length;
        return '<tr><td><b>' + esc(s.name) + '</b></td><td>' + (att.rate == null ? '-' : '<span class="badge ' + (att.rate >= 90 ? 'good' : att.rate >= 80 ? 'neutral' : 'warn') + '">' + att.rate + '%</span>') + '</td><td>' + (avg == null ? '-' : U.gradeBadge(avg)) + '</td><td>' + (miss ? '<span class="badge bad">' + miss + '</span>' : '<span class="muted">0</span>') + '</td><td class="small">' + esc((s.parents || []).map(function (p) { return D.person(p).name; }).join(', ')) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
    } else {
      h += '<div class="panel"><div class="tblwrap"><table class="tbl"><thead><tr><th>Work</th><th>Set</th><th>Due</th><th>Handed in</th><th>To mark</th></tr></thead><tbody>' + ws.map(function (w) {
        var n = rs.filter(function (s) { return D.sub(w.id, s.id); }).length, tm = D.toMark(w);
        return '<tr class="click" data-w="' + w.id + '"><td><b>' + esc(w.title) + '</b><div class="muted small"><i class="fas ' + U.KIND[w.kind][0] + '"></i> ' + U.KIND[w.kind][1] + ((w.papers || []).length ? ' · ' + U.plural(w.papers.length, 'paper') : '') + '</div></td><td class="small">' + U.day(w.setAt) + '</td><td class="small">' + U.day(w.dueAt) + '</td><td>' + n + '/' + rs.length + '</td><td>' + (tm ? '<span class="badge warn">' + tm + '</span>' : '<span class="muted">-</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="muted small" style="margin-top:.6rem"><i class="fas fa-circle-info"></i> Work is posted by the school office; you mark it and follow it up.</div></div>';
    }
    el.innerHTML = h;
    el.querySelector('[data-back]').onclick = function () { st.cid = null; ctx.refresh(); };
    U.onPills(el, 'tab', function (v) { st.tab = v; ctx.refresh(); });
    el.querySelectorAll('[data-w]').forEach(function (tr) { tr.onclick = function () { handinsModal(ctx, tr.dataset.w); }; });
  }

  function marking(el, ctx) {
    var q = queue(ctx);
    el.innerHTML = '<div class="panel"><div class="ph"><h3>' + U.plural(q.length, 'hand-in') + ' to mark</h3>' + (q.length ? '<button class="btn deep sm" data-start><i class="fas fa-play"></i>Start marking</button>' : '') + '</div>' +
      (q.length ? '<div class="list">' + q.map(function (r) { return '<div class="li click" data-w="' + r.w.id + '" data-s="' + r.s.id + '">' + U.avatar(r.s.name, true) + '<div class="tx"><b>' + esc(r.s.name) + ' · ' + esc(r.w.title) + '</b><span>' + esc(D.classLabel(r.c)) + ' · handed in ' + U.ago(r.sub.at) + '</span></div>' + (r.sub.late ? '<span class="badge warn">Late</span>' : '') + '<span class="badge neutral"><i class="fas ' + U.KIND[r.w.kind][0] + '"></i>' + U.KIND[r.w.kind][1] + '</span></div>'; }).join('') + '</div>' : '<div class="empty"><i class="fas fa-mug-hot"></i> Everything is marked.</div>') + '</div>';
    var sb = el.querySelector('[data-start]'); if (sb) sb.onclick = function () { markNext(ctx); };
    el.querySelectorAll('[data-w]').forEach(function (b) { b.onclick = function () { markModal(ctx, b.dataset.w, b.dataset.s); }; });
  }

  function attendance(el, ctx) {
    var ls = myLessons(ctx), dayT = D.schoolDay();
    el.innerHTML = '<div class="panel"><div class="ph"><h3>Registers for ' + U.dayLong(dayT) + '</h3><span class="muted small">Take each register in the lesson, then submit it</span></div>' +
      (ls.length ? '<div class="list">' + ls.map(function (l, i) {
        var s = l.reg && l.reg.status === 'submitted', a = s ? (l.reg.marks.match(/A/g) || []).length : 0;
        return '<div class="li click" data-i="' + i + '"><div class="ic"><i class="fas ' + U.subjectIcon(l.cls.subjectName) + '"></i></div><div class="tx"><b>' + esc(D.classLabel(l.cls)) + '</b><span>' + U.time(l.start) + ' to ' + U.time(l.end) + ' · ' + esc(l.cls.room) + '</span></div>' +
          (s ? '<span class="badge good"><i class="fas fa-check"></i>Submitted' + (a ? ' · ' + a + ' absent' : '') + '</span>' : l.reg ? '<span class="badge neutral">Saved, not submitted</span>' : '<span class="badge warn">To take</span>') + '<button class="btn sm ' + (s ? 'ghost' : 'deep') + '">' + (s ? 'Edit' : 'Take register') + '</button></div>';
      }).join('') + '</div>' : '<div class="empty">No lessons today.</div>') + '</div>';
    el.querySelectorAll('[data-i]').forEach(function (b) { b.onclick = function () { registerModal(ctx, ls[+b.dataset.i]); }; });
  }

  function overview(el, ctx) {
    var q = queue(ctx), regs = openRegs(ctx), ls = myLessons(ctx), d = D.get();
    var cids = {}; D.tutorClasses(ctx.me.id).forEach(function (c) { cids[c.id] = 1; });
    var comments = Object.keys(d.diary).map(function (k) { return d.diary[k]; }).filter(function (r) { return r.comment && d.work[r.wid] && cids[d.work[r.wid].classId]; }).sort(function (a, b) { return b.commentAt - a.commentAt; });
    el.innerHTML = U.stats([{ label: 'To mark', value: q.length, icon: 'fa-pen-to-square', go: 'marking' }, { label: 'Registers to take', value: regs.length, icon: 'fa-clipboard-user', go: 'attendance' }, { label: 'My classes', value: D.tutorClasses(ctx.me.id).length, icon: 'fa-chalkboard', go: 'classes' }, { label: 'Parent comments', value: comments.length, icon: 'fa-comment-dots', go: 'diary' }]) +
      '<div class="grid2"><div class="panel"><div class="ph"><h3>Today’s lessons</h3><button class="btn ghost sm" data-go="attendance">Registers</button></div>' + (ls.length ? '<div class="list">' + ls.map(function (l) { var s = l.reg && l.reg.status === 'submitted'; return '<div class="li"><div class="ic"><i class="fas ' + U.subjectIcon(l.cls.subjectName) + '"></i></div><div class="tx"><b>' + esc(D.classLabel(l.cls)) + '</b><span>' + U.time(l.start) + ' · ' + esc(l.cls.room) + '</span></div>' + (s ? '<span class="badge good">Register done</span>' : '<span class="badge warn">Register open</span>') + '</div>'; }).join('') + '</div>' : '<div class="empty">No lessons today.</div>') + '</div>' +
      '<div class="panel"><div class="ph"><h3>Waiting to be marked</h3><button class="btn ghost sm" data-go="marking">Marking</button></div>' + (q.length ? '<div class="list">' + q.slice(0, 5).map(function (r) { return '<div class="li click" data-w="' + r.w.id + '" data-s="' + r.s.id + '">' + U.avatar(r.s.name, true) + '<div class="tx"><b>' + esc(r.s.name) + '</b><span>' + esc(r.w.title) + ' · ' + U.ago(r.sub.at) + '</span></div></div>'; }).join('') + '</div>' : '<div class="empty">All marked.</div>') + '</div></div>' +
      '<div class="panel" style="margin-top:1.1rem"><div class="ph"><h3>Latest from parents</h3><button class="btn ghost sm" data-go="diary">Guardian Diary</button></div>' + (comments.length ? '<div class="list">' + comments.slice(0, 4).map(function (r) { return '<div class="li">' + U.avatar(d.people[r.pid].name, true) + '<div class="tx"><b>' + esc(d.people[r.pid].name) + ' <span class="muted">· ' + esc(d.work[r.wid].title) + '</span></b><div class="quote">' + esc(r.comment) + '</div></div><span class="muted small">' + U.ago(r.commentAt) + '</span></div>'; }).join('') + '</div>' : '<div class="empty">No comments yet.</div>') + '</div>';
    el.querySelectorAll('[data-w]').forEach(function (b) { b.onclick = function () { markModal(ctx, b.dataset.w, b.dataset.s); }; });
  }

  window.addEventListener('DOMContentLoaded', function () {
    U.shell({
      portal: 'tutor', label: 'Tutor Portal',
      nav: [
        { id: 'overview', label: 'Overview', icon: 'fa-house' }, { id: 'classes', label: 'My Classes', icon: 'fa-chalkboard' },
        { id: 'marking', label: 'Marking', icon: 'fa-pen-to-square' }, { id: 'attendance', label: 'Registers', icon: 'fa-clipboard-user' },
        { id: 'timetable', label: 'My Timetable', icon: 'fa-calendar-week' }, { id: 'diary', label: 'Guardian Diary', icon: 'fa-book-open-reader' },
        { id: 'notices', label: 'Notices', icon: 'fa-bullhorn' }
      ],
      badge: function (id, ctx) { if (id === 'marking') return queue(ctx).length; if (id === 'attendance') return openRegs(ctx).length; return 0; },
      sub: function (id, ctx) { return { overview: 'Good to see you, ' + ctx.me.first + '. Subjects: ' + ctx.me.subjects.map(function (s) { return D.get().subjects.filter(function (x) { return x.id === s; })[0].name; }).join(', ') + '.', classes: 'Your classes; the bubble is what is waiting to be marked.', marking: 'Oldest first.', attendance: 'One register per lesson.', timetable: 'Your teaching week.', diary: 'What parents have seen and said, class by class.', notices: 'From the school.' }[id]; },
      views: {
        overview: overview, classes: classesView, marking: marking, attendance: attendance,
        timetable: function (el, ctx) { el.innerHTML = '<div class="panel">' + U.timetable(function (s, c) { return c.tutorId === ctx.me.id; }, function (c) { return D.yearLabel(c.year) + ' · ' + c.room; }) + '</div>'; },
        diary: function (el, ctx) { U.staffDiary(el, D.tutorClasses(ctx.me.id), ctx.state.diary, false); },
        notices: function (el) { var ns = D.noticesFor('tutors'); el.innerHTML = '<div class="panel">' + (ns.length ? '<div class="list">' + ns.map(function (n) { return '<div class="li"><div class="ic"><i class="fas ' + n.icon + '"></i></div><div class="tx"><b>' + esc(n.title) + '</b><span>' + esc(n.body) + '</span></div><span class="muted small">' + U.when(n.at) + '</span></div>'; }).join('') + '</div>' : '<div class="empty">No notices.</div>') + '</div>'; }
      }
    });
  });
})();
