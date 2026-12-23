/* Demo school: Admin Portal (overview, Portals switcher, people, classes and posting, exams and release,
   timetable, attendance, results, Guardian Diary, messages, notices). */
(function () {
  'use strict';
  var D = PZDemo, U = DemoUI, esc = U.esc;

  function years() { return D.curriculum().years; }
  function avgOf(list) { return list.length ? Math.round(list.reduce(function (a, b) { return a + b; }, 0) / list.length) : null; }
  function studentAvg(s) {
    var v = D.studentWork(s.id).map(function (w) { var x = D.sub(w.id, s.id); return D.isMarked(w, x) ? D.pct(w, x) : null; }).filter(function (x) { return x != null; });
    return avgOf(v);
  }
  function engagement(pid) {
    var p = D.person(pid), n = 0, of = 0, since = Date.now() - D.PENDING_DAYS * D.DAY;
    (p.children || []).forEach(function (sid) { D.studentWork(sid).forEach(function (w) { if (w.setAt < since) return; of++; if (D.diaryOf(pid, sid, w).posted) n++; }); });
    return of ? Math.round(100 * n / of) : null;
  }
  function schoolToMark() { return Object.keys(D.get().work).reduce(function (a, k) { return a + D.toMark(D.get().work[k]); }, 0); }
  function weekRate() {
    var d = D.get(), since = D.dateKey(Date.now() - 7 * D.DAY), ok = 0, n = 0;
    Object.keys(d.regs).forEach(function (k) { var r = d.regs[k]; if (r.status !== 'submitted' || r.date < since) return; for (var i = 0; i < r.marks.length; i++) { var m = r.marks[i]; if (m === '-') continue; n++; if (m !== 'A') ok++; } });
    return n ? Math.round(100 * ok / n) : null;
  }
  function pending() { return D.list('student', true).filter(function (s) { return s.status === 'Pending'; }); }
  function openAs(role, id) { location.href = U.portalUrl(role, id); }

  /* ---------- posting work (homework, classwork, exams with several papers) ---------- */
  function postModal(ctx, preset) {
    preset = preset || {};
    var papers = preset.kind === 'exam' ? ['Paper 1', 'Paper 2'] : ['Worksheet'];
    var kind = preset.kind || 'homework', pick = false, chosen = {};
    U.modal({ title: 'Post work', sub: 'Students are told, parents get it in the Guardian Diary (and exam papers), the tutor is told.', live: false, body: function (el) {
      function due(k) { var t = new Date(Date.now() + (k === 'exam' ? 7 : k === 'classwork' ? 1 : 5) * D.DAY); t.setHours(k === 'exam' ? 9 : 17, 0, 0, 0); var p = function (n) { return ('0' + n).slice(-2); }; return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()) + 'T' + p(t.getHours()) + ':00'; }
      function draw() {
        var cid = (el.querySelector('[name=cls]') || {}).value || preset.classId || D.classes()[0].id;
        var rs = D.roster(cid);
        el.innerHTML = '<div class="fgrid"><div class="field"><label>Class</label><select name="cls">' + D.classes().map(function (c) { return '<option value="' + c.id + '"' + (c.id === cid ? ' selected' : '') + '>' + esc(D.classLabel(c)) + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label>Type</label><select name="kind">' + ['homework', 'classwork', 'exam'].map(function (k) { return '<option value="' + k + '"' + (k === kind ? ' selected' : '') + '>' + U.KIND[k][1] + '</option>'; }).join('') + '</select></div></div>' +
          '<div class="field"><label>Title</label><input name="title" value="' + esc(el.__title || '') + '" placeholder="' + (kind === 'exam' ? 'End of year exam' : 'Homework 4: Circle theorems') + '"></div>' +
          '<div class="field"><label>Instructions</label><textarea name="brief">' + esc(el.__brief || '') + '</textarea></div>' +
          '<div class="fgrid"><div class="field"><label>' + (kind === 'exam' ? 'Exam day' : 'Due') + '</label><input type="datetime-local" name="due" value="' + (el.__due || due(kind)) + '"></div><div class="field"><label>Marked out of</label><input type="number" name="outOf" min="1" value="' + (el.__outOf || (kind === 'exam' ? 100 : kind === 'homework' ? 20 : 10)) + '"></div></div>' +
          '<div class="field"><label>' + (kind === 'exam' ? 'Papers' : 'Files') + '</label><div class="files">' + papers.map(function (p, i) { return '<div class="file"><i class="fas fa-file-pdf"></i><input class="inp" data-paper="' + i + '" value="' + esc(p) + '" style="flex:1;padding:.4rem .6rem"><button type="button" class="btn ghost sm" data-rm="' + i + '" aria-label="Remove"><i class="fas fa-xmark"></i></button></div>'; }).join('') + '</div><button type="button" class="btn ghost sm" data-addp style="margin-top:.45rem"><i class="fas fa-plus"></i>Add ' + (kind === 'exam' ? 'another paper' : 'a file') + '</button><div class="hint">' + (kind === 'exam' ? 'An exam can have several papers. Parents receive every paper; students are only told.' : 'In the demo each file becomes a PDF with your school’s name.') + '</div></div>' +
          '<div class="field"><label>Who gets it</label><div class="pills">' + '<button type="button" class="pill' + (!pick ? ' active' : '') + '" data-who="all"><i class="fas fa-users"></i>Whole class (' + rs.length + ')</button><button type="button" class="pill' + (pick ? ' active' : '') + '" data-who="pick"><i class="fas fa-user-check"></i>Choose students</button></div>' +
          (pick ? '<div class="checks" style="margin-top:.5rem">' + rs.map(function (s) { return '<label><input type="checkbox" data-s="' + s.id + '"' + (chosen[s.id] ? ' checked' : '') + '>' + esc(s.name) + '</label>'; }).join('') + '</div>' : '') + '</div>';
        var keep = function () { el.__title = el.querySelector('[name=title]').value; el.__brief = el.querySelector('[name=brief]').value; el.__due = el.querySelector('[name=due]').value; el.__outOf = el.querySelector('[name=outOf]').value; papers = Array.from(el.querySelectorAll('[data-paper]')).map(function (i) { return i.value; }); el.querySelectorAll('[data-s]').forEach(function (c) { chosen[c.dataset.s] = c.checked; }); };
        el.querySelector('[name=cls]').onchange = function () { keep(); chosen = {}; draw(); };
        el.querySelector('[name=kind]').onchange = function (e) { keep(); kind = e.target.value; el.__due = ''; el.__outOf = ''; papers = kind === 'exam' ? ['Paper 1', 'Paper 2'] : ['Worksheet']; draw(); };
        el.querySelector('[data-addp]').onclick = function () { keep(); papers.push(kind === 'exam' ? 'Paper ' + (papers.length + 1) : 'File ' + (papers.length + 1)); draw(); };
        el.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { keep(); papers.splice(+b.dataset.rm, 1); draw(); }; });
        el.querySelectorAll('[data-who]').forEach(function (b) { b.onclick = function () { keep(); pick = b.dataset.who === 'pick'; draw(); }; });
        el.__keep = keep;
      }
      draw();
    }, foot: [{ label: 'Post it', cls: 'deep', icon: 'fa-paper-plane', onClick: function (close, btn) {
      var el = btn.closest('.mod').querySelector('.mb');
      el.__keep();
      var cid = el.querySelector('[name=cls]').value, title = el.__title.trim(), dueAt = new Date(el.__due).getTime();
      if (!title) { U.toast('Give it a title.', 'fa-circle-info'); return; }
      if (!dueAt || isNaN(dueAt)) { U.toast('Choose a date.', 'fa-circle-info'); return; }
      var to = pick ? Object.keys(chosen).filter(function (k) { return chosen[k]; }) : null;
      if (pick && !to.length) { U.toast('Tick at least one student.', 'fa-circle-info'); return; }
      var w = D.postWork(ctx.me.id, { classId: cid, kind: kind, title: title, brief: el.__brief.trim(), dueAt: dueAt, outOf: el.__outOf, papers: papers.filter(function (p) { return p.trim(); }), to: to });
      close();
      var c = D.cls(cid), n = to ? to.length : D.roster(cid).length;
      U.toast('Posted to ' + U.plural(n, 'student') + ' in ' + D.classLabel(c) + '.', 'fa-paper-plane');
      if (w && ctx.current === 'classes') ctx.refresh();
    } }] });
  }

  /* ---------- people ---------- */
  function profile(ctx, sid) {
    U.modal({ title: D.person(sid).name, sub: D.yearLabel(D.person(sid).year) + ' · ' + D.person(sid).email, wide: true, body: function (el) {
      var s = D.person(sid), att = D.attendanceOf(sid, 30), avg = studentAvg(s);
      var bySub = D.studentClasses(sid).map(function (c) { var v = D.workIn(c.id).map(function (w) { var x = D.sub(w.id, sid); return D.isMarked(w, x) ? D.pct(w, x) : null; }).filter(function (x) { return x != null; }); return { c: c, avg: avgOf(v) }; }).filter(function (x) { return x.avg != null; });
      el.innerHTML = '<div class="grid2"><div><div class="row" style="gap:1rem;margin-bottom:1rem">' + U.ring(att.rate, 'present') + U.ring(avg, 'average') + '</div><dl class="kv"><dt>Status</dt><dd>' + esc(s.status) + '</dd><dt>Parents</dt><dd>' + esc((s.parents || []).map(function (p) { return D.person(p).name + ' (' + D.person(p).email + ')'; }).join(', ')) + '</dd><dt>Absences</dt><dd>' + att.A + ' in 30 days</dd><dt>Late</dt><dd>' + att.L + '</dd></dl></div><div><div class="section-t" style="margin-top:0">Average by subject</div>' + U.bars(bySub.map(function (x) { return { label: x.c.subjectName, icon: U.subjectIcon(x.c.subjectName), value: x.avg, text: x.avg + '%', tone: x.avg < 50 ? 'warn' : '' }; }), { max: 100 }) + '</div></div>';
    }, foot: D.person(sid).status === 'Active' ? [
      { label: 'Open student portal as ' + D.person(sid).first, cls: 'ghost', icon: 'fa-user-graduate', onClick: function () { openAs('student', sid); } },
      { label: 'Open parent portal', cls: 'ghost', icon: 'fa-people-roof', onClick: function () { openAs('parent', D.person(sid).parents[0]); } }
    ] : [] });
  }
  function addStudentModal(ctx) {
    U.modal({ title: 'Add a student', sub: 'They and their parent can sign in straight away with the demo password.', live: false, body: function (el) {
      el.innerHTML = '<div class="field"><label>Student’s full name</label><input name="n" placeholder="e.g. Tumaini Wekesa"></div><div class="fgrid"><div class="field"><label>' + (D.get().school.curriculum === 'cbc' ? 'Grade' : 'Year') + '</label><select name="y">' + years().map(function (y) { return '<option value="' + y + '">' + esc(D.yearLabel(y)) + '</option>'; }).join('') + '</select></div><div class="field"><label>Parent’s name</label><input name="p" placeholder="e.g. Mrs Ann Wekesa"></div></div>';
    }, foot: [{ label: 'Add student', cls: 'deep', icon: 'fa-user-plus', onClick: function (close, btn) {
      var m = btn.closest('.mod'), n = m.querySelector('[name=n]').value.trim();
      if (n.split(/\s+/).length < 2) { U.toast('Enter a first and last name.', 'fa-circle-info'); return; }
      var s = D.addStudent(ctx.me.id, { name: n, year: m.querySelector('[name=y]').value, parent: m.querySelector('[name=p]').value.trim() });
      close();
      U.modal({ title: s.name + ' is in', live: false, body: function (el) { var p = D.person(s.parents[0]); el.innerHTML = '<dl class="kv"><dt>Student login</dt><dd>' + esc(s.email) + '</dd><dt>Parent login</dt><dd>' + esc(p.email) + '</dd><dt>Password</dt><dd>The demo password</dd></dl>'; }, foot: [{ label: 'Done', cls: 'deep', onClick: function (c) { c(); } }] });
    } }] });
  }
  function students(el, ctx) {
    var st = ctx.state.students; st.year = st.year || 'all'; st.q = st.q || '';
    var pend = pending();
    var list = D.list('student').filter(function (s) { return (st.year === 'all' || String(s.year) === st.year) && (!st.q || (s.name + ' ' + s.email).toLowerCase().indexOf(st.q.toLowerCase()) !== -1); });
    el.innerHTML = (pend.length ? '<div class="panel" style="border-left:5px solid var(--brand)"><div class="ph"><h3><i class="fas fa-user-clock"></i> Waiting to be activated</h3><span class="muted small">New sign-ups start as Pending until the school activates them</span></div><div class="list">' + pend.map(function (s) { return '<div class="li">' + U.avatar(s.name, true) + '<div class="tx"><b>' + esc(s.name) + '</b><span>' + esc(D.yearLabel(s.year)) + ' · parent ' + esc(D.person(s.parents[0]).name) + ' · applied ' + U.ago(s.joinedAt) + '</span></div><button class="btn deep sm" data-act="' + s.id + '"><i class="fas fa-user-check"></i>Activate</button></div>'; }).join('') + '</div></div>' : '') +
      '<div class="panel"><div class="row" style="margin-bottom:.9rem">' + U.pills('year', [{ v: 'all', label: 'All' }].concat(years().map(function (y) { return { v: y, label: D.yearLabel(y), count: D.list('student').filter(function (s) { return s.year === y; }).length }; })), st.year) + '<span class="sp"></span><input class="inp" data-q placeholder="Search students" value="' + esc(st.q) + '" style="max-width:240px"><button class="btn sm" data-add><i class="fas fa-user-plus"></i>Add student</button></div>' +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>Student</th><th>' + (D.get().school.curriculum === 'cbc' ? 'Grade' : 'Year') + '</th><th>Attendance</th><th>Average</th><th>Parent</th><th>Login</th></tr></thead><tbody>' + list.map(function (s) {
        var a = D.attendanceOf(s.id, 30).rate, avg = studentAvg(s);
        return '<tr class="click" data-s="' + s.id + '"><td><div class="row">' + U.avatar(s.name, true) + '<b>' + esc(s.name) + '</b></div></td><td>' + esc(D.yearLabel(s.year)) + '</td><td>' + (a == null ? '-' : '<span class="badge ' + (a >= 90 ? 'good' : a >= 80 ? 'neutral' : 'warn') + '">' + a + '%</span>') + '</td><td>' + (avg == null ? '-' : U.gradeBadge(avg)) + '</td><td class="small">' + esc(D.person(s.parents[0]).name) + '</td><td class="small muted">' + esc(s.email) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
    U.onPills(el, 'year', function (v) { st.year = v; ctx.refresh(); });
    var q = el.querySelector('[data-q]'); q.oninput = function () { st.q = q.value; clearTimeout(q.__t); q.__t = setTimeout(function () { ctx.refresh(); var n = document.querySelector('[data-q]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); };
    el.querySelector('[data-add]').onclick = function () { addStudentModal(ctx); };
    el.querySelectorAll('[data-act]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); D.activate(ctx.me.id, b.dataset.act); U.toast('Activated. Student and parent were welcomed.'); }; });
    el.querySelectorAll('[data-s]').forEach(function (tr) { tr.onclick = function () { profile(ctx, tr.dataset.s); }; });
  }
  function tutors(el, ctx) {
    var day = D.schoolDay();
    el.innerHTML = '<div class="cards">' + D.list('tutor').map(function (t) {
      var cs = D.tutorClasses(t.id), tm = cs.reduce(function (a, c) { return a + D.workIn(c.id).reduce(function (b, w) { return b + D.toMark(w); }, 0); }, 0);
      var ls = D.lessonsOn(day, function (c) { return c.tutorId === t.id; }), done = ls.filter(function (l) { return l.reg && l.reg.status === 'submitted'; }).length;
      return '<div class="card" style="cursor:default">' + (tm ? '<span class="bubble">' + tm + '</span>' : '') + '<div class="row">' + U.avatar(t.name) + '<div><h4>' + esc(t.name) + '</h4><div class="meta">' + esc(t.email) + '</div></div></div><div class="foot">' + t.subjects.map(function (s) { var n = D.get().subjects.filter(function (x) { return x.id === s; })[0].name; return '<span class="badge neutral"><i class="fas ' + U.subjectIcon(n) + '"></i>' + esc(n) + '</span>'; }).join('') + '</div>' +
        '<div class="small muted" style="margin-top:.6rem">' + U.plural(cs.length, 'class', 'classes') + ' · ' + tm + ' to mark · registers today ' + done + '/' + ls.length + '</div><div class="foot"><button class="btn ghost sm" data-as="' + t.id + '"><i class="fas fa-chalkboard-user"></i>Open tutor portal</button></div></div>';
    }).join('') + '</div>';
    el.querySelectorAll('[data-as]').forEach(function (b) { b.onclick = function () { openAs('tutor', b.dataset.as); }; });
  }
  function parents(el) {
    var list = D.list('parent');
    el.innerHTML = '<div class="panel"><div class="ph"><h3>' + U.plural(list.length, 'parent') + '</h3><span class="muted small">How much of the Guardian Diary each family has seen in the last ' + D.PENDING_DAYS + ' days</span></div><div class="tblwrap"><table class="tbl"><thead><tr><th>Parent</th><th>Children</th><th>Seen in the Diary</th><th>Login</th><th></th></tr></thead><tbody>' + list.map(function (p) {
      var e = engagement(p.id);
      return '<tr><td><div class="row">' + U.avatar(p.name, true) + '<b>' + esc(p.name) + '</b></div></td><td class="small">' + esc(p.children.map(function (c) { var s = D.person(c); return s.first + ' (' + D.yearLabel(s.year) + ')'; }).join(', ')) + '</td><td style="min-width:170px">' + (e == null ? '-' : U.bars([{ label: '', value: e, text: e + '%', tone: e < 40 ? 'warn' : '' }], { max: 100 }).replace('class="bar"', 'class="bar" style="grid-template-columns:0 1fr 46px;margin:0"')) + '</td><td class="small muted">' + esc(p.email) + '</td><td><button class="btn ghost sm" data-as="' + p.id + '">Open portal</button></td></tr>';
    }).join('') + '</tbody></table></div></div>';
    el.querySelectorAll('[data-as]').forEach(function (b) { b.onclick = function () { openAs('parent', b.dataset.as); }; });
  }

  /* ---------- classes, exams ---------- */
  function classesView(el, ctx) {
    var st = ctx.state.classes; st.year = st.year || String(years()[0]);
    if (!st.cid) {
      var cs = D.classes().filter(function (c) { return String(c.year) === st.year; });
      el.innerHTML = '<div class="row" style="margin-bottom:1rem">' + U.pills('year', years().map(function (y) { return { v: y, label: D.yearLabel(y) }; }), st.year) + '<span class="sp"></span><button class="btn deep" data-post><i class="fas fa-paper-plane"></i>Post work</button></div><div class="cards">' + cs.map(function (c) {
        var ws = D.workIn(c.id), tm = ws.reduce(function (a, w) { return a + D.toMark(w); }, 0);
        return U.subjectCard({ key: c.id, name: c.subjectName, count: tm, meta: esc(D.person(c.tutorId).name) + ' · ' + D.roster(c.id).length + ' students', foot: '<span class="badge neutral">' + U.plural(ws.length, 'piece', 'pieces') + ' of work</span>' + (tm ? '<span class="badge warn">' + tm + ' to mark</span>' : '') });
      }).join('') + '</div>';
      U.onPills(el, 'year', function (v) { st.year = v; ctx.refresh(); });
      el.querySelector('[data-post]').onclick = function () { postModal(ctx); };
      el.querySelectorAll('[data-card]').forEach(function (b) { b.onclick = function () { st.cid = b.dataset.card; ctx.refresh(); }; });
      return;
    }
    var c = D.cls(st.cid), ws = D.workIn(c.id), rs = D.roster(c.id);
    el.innerHTML = '<button class="back" data-back><i class="fas fa-arrow-left"></i> All classes</button><div class="panel"><div class="ph"><div class="row"><div class="card" style="padding:0;border:none;width:auto;cursor:default;transform:none;box-shadow:none"><div class="ic" style="margin:0"><i class="fas ' + U.subjectIcon(c.subjectName) + '"></i></div></div><div><h3 style="margin:0">' + esc(D.classLabel(c)) + '</h3><span class="muted small">' + esc(D.person(c.tutorId).name) + ' · ' + rs.length + ' students · ' + esc(c.room) + '</span></div></div><button class="btn deep" data-post><i class="fas fa-paper-plane"></i>Post work to this class</button></div>' +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>Work</th><th>Set</th><th>Due</th><th>Handed in</th><th>Marked</th><th>Papers</th></tr></thead><tbody>' + ws.map(function (w) {
        var who = rs.filter(function (s) { return D.canSee(w, s.id); }), n = who.filter(function (s) { return D.sub(w.id, s.id); }).length, m = who.filter(function (s) { var x = D.sub(w.id, s.id); return x && x.status === 'graded'; }).length;
        return '<tr class="click" data-w="' + w.id + '"><td><b>' + esc(w.title) + '</b><div class="muted small"><i class="fas ' + U.KIND[w.kind][0] + '"></i> ' + U.KIND[w.kind][1] + (w.to ? ' · ' + w.to.length + ' chosen students' : '') + '</div></td><td class="small">' + U.day(w.setAt) + '</td><td class="small">' + U.day(w.dueAt) + '</td><td>' + n + '/' + who.length + '</td><td>' + m + '</td><td>' + (w.papers || []).length + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
    el.querySelector('[data-back]').onclick = function () { st.cid = null; ctx.refresh(); };
    el.querySelector('[data-post]').onclick = function () { postModal(ctx, { classId: c.id }); };
    el.querySelectorAll('[data-w]').forEach(function (tr) { tr.onclick = function () { var w = D.get().work[tr.dataset.w]; U.modal({ title: w.title, sub: D.classLabel(c), live: false, body: function (b) { b.innerHTML = '<div class="small" style="line-height:1.6;margin-bottom:.7rem">' + esc(w.brief) + '</div><div data-f></div>'; U.files(b.querySelector('[data-f]'), w); } }); }; });
  }
  function exams(el, ctx) {
    var d = D.get(), list = Object.keys(d.work).map(function (k) { return d.work[k]; }).filter(function (w) { return w.kind === 'exam'; }).sort(function (a, b) { return b.dueAt - a.dueAt; });
    var rowsH = list.map(function (w) {
      var c = D.cls(w.classId), rs = D.roster(c.id).filter(function (s) { return D.canSee(w, s.id); }), subs = rs.map(function (s) { return D.sub(w.id, s.id); }).filter(Boolean);
      var graded = subs.filter(function (x) { return x.status === 'graded'; }), held = graded.filter(function (x) { return !x.released; }).length, rel = graded.length - held;
      var parentsGot = 0, parentsAll = 0;
      rs.forEach(function (s) { (s.parents || []).forEach(function (p) { parentsAll++; if (d.diary[p + '|' + s.id + '|' + w.id + '|posted']) parentsGot++; }); });
      var status = w.dueAt > Date.now() ? '<span class="badge activity">Exam ' + U.day(w.dueAt) + '</span>' : held ? '<span class="badge warn">' + held + ' marked, not released</span>' : rel ? '<span class="badge good">Results released</span>' : '<span class="badge neutral">Marking</span>';
      return '<tr><td><b>' + esc(w.title) + '</b><div class="muted small">' + U.plural((w.papers || []).length, 'paper') + '</div></td><td><i class="fas ' + U.subjectIcon(c.subjectName) + '"></i> ' + esc(D.classLabel(c)) + '</td><td class="small">' + U.day(w.dueAt) + '</td><td>' + subs.length + '/' + rs.length + '</td><td>' + graded.length + '</td><td class="small">' + parentsGot + '/' + parentsAll + ' received</td><td>' + status + '</td><td style="text-align:right">' + (held ? '<button class="btn deep sm" data-rel="' + w.id + '"><i class="fas fa-bullhorn"></i>Release results</button>' : '<button class="btn ghost sm" data-view="' + w.id + '">Papers</button>') + '</td></tr>';
    }).join('');
    el.innerHTML = '<div class="panel"><div class="ph"><h3>Exams</h3><button class="btn deep" data-post><i class="fas fa-file-signature"></i>Post an exam</button></div><div class="muted small" style="margin-bottom:.8rem"><i class="fas fa-circle-info"></i> Parents get the papers, students are told, tutors are told to get ready to mark. Tutors mark; only the school releases results.</div>' +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>Exam</th><th>Class</th><th>Date</th><th>Hand-ins</th><th>Marked</th><th>Parents</th><th>Status</th><th></th></tr></thead><tbody>' + rowsH + '</tbody></table></div></div>';
    el.querySelector('[data-post]').onclick = function () { postModal(ctx, { kind: 'exam' }); };
    el.querySelectorAll('[data-rel]').forEach(function (b) { b.onclick = function () { var w = D.get().work[b.dataset.rel]; U.ask('Release results?', 'Students and parents in ' + D.classLabel(D.cls(w.classId)) + ' will see their marks for ' + w.title + ' now.', 'Release results', function () { var n = D.releaseExam(ctx.me.id, w.id); U.toast(U.plural(n, 'result') + ' released.'); }); }; });
    el.querySelectorAll('[data-view]').forEach(function (b) { b.onclick = function () { var w = D.get().work[b.dataset.view]; U.modal({ title: w.title, sub: D.classLabel(D.cls(w.classId)), live: false, body: function (x) { U.files(x, w); } }); }; });
  }

  /* ---------- attendance, results ---------- */
  function attendance(el, ctx) {
    var day = D.schoolDay(), ls = D.lessonsOn(day), done = ls.filter(function (l) { return l.reg && l.reg.status === 'submitted'; });
    var d = D.get(), since = D.dateKey(Date.now() - 14 * D.DAY), absences = [];
    Object.keys(d.regs).forEach(function (k) { var r = d.regs[k]; if (r.status !== 'submitted' || r.date < since) return; for (var i = 0; i < r.marks.length; i++) if (r.marks[i] === 'A') absences.push({ r: r, s: d.people[d.years[r.year].roster[i]] }); });
    absences.sort(function (a, b) { return b.r.date.localeCompare(a.r.date) || b.r.p - a.r.p; });
    var byStudent = {};
    absences.forEach(function (a) { if (a.s) byStudent[a.s.id] = (byStudent[a.s.id] || 0) + 1; });
    var worst = Object.keys(byStudent).sort(function (a, b) { return byStudent[b] - byStudent[a]; }).slice(0, 6);
    var days = D.weekdaysBack(10).concat([D.schoolDay()]).map(function (t) {
      var k = D.dateKey(t), ok = 0, n = 0;
      D.registersOn(k).forEach(function (r) { if (r.status !== 'submitted') return; for (var i = 0; i < r.marks.length; i++) { n++; if (r.marks[i] !== 'A') ok++; } });
      return { label: new Date(t).toLocaleDateString('en-GB', { weekday: 'short' }).slice(0, 2) + ' ' + new Date(t).getDate(), value: n ? Math.round(100 * ok / n) : 0 };
    });
    el.innerHTML = U.stats([{ label: 'Present this week', value: (weekRate() == null ? '-' : weekRate() + '%'), icon: 'fa-user-check' }, { label: 'Registers today', value: done.length + '/' + ls.length, icon: 'fa-clipboard-list' }, { label: 'Absences, 14 days', value: absences.length, icon: 'fa-user-xmark' }, { label: 'Students', value: D.list('student').length, icon: 'fa-users' }]) +
      '<div class="grid2"><div class="panel"><div class="ph"><h3>Daily attendance</h3><span class="muted small">% present, last 11 school days</span></div>' + U.cols(days) + '</div>' +
      '<div class="panel"><div class="ph"><h3>Most absences</h3><span class="muted small">Last 14 days</span></div>' + (worst.length ? '<div class="list">' + worst.map(function (id) { var s = d.people[id]; return '<div class="li click" data-s="' + id + '">' + U.avatar(s.name, true) + '<div class="tx"><b>' + esc(s.name) + '</b><span>' + esc(D.yearLabel(s.year)) + '</span></div><span class="badge bad">' + byStudent[id] + ' lessons</span></div>'; }).join('') + '</div>' : '<div class="empty">No absences.</div>') + '</div></div>' +
      '<div class="panel" style="margin-top:1.1rem"><div class="ph"><h3>Registers for ' + U.dayLong(day) + '</h3></div><div class="tblwrap"><table class="tbl"><thead><tr><th>Time</th><th>Class</th><th>Tutor</th><th>Status</th></tr></thead><tbody>' + ls.map(function (l) { var s = l.reg && l.reg.status === 'submitted', a = s ? (l.reg.marks.match(/A/g) || []).length : 0; return '<tr><td>' + U.time(l.start) + '</td><td><i class="fas ' + U.subjectIcon(l.cls.subjectName) + '"></i> ' + esc(D.classLabel(l.cls)) + '</td><td>' + esc(D.person(l.cls.tutorId).name) + '</td><td>' + (s ? '<span class="badge good">Submitted' + (a ? ' · ' + a + ' absent' : '') + '</span>' : l.start > Date.now() ? '<span class="badge neutral">Later today</span>' : '<span class="badge warn">Not taken yet</span>') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    el.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { profile(ctx, b.dataset.s); }; });
  }
  function results(el, ctx) {
    var st = ctx.state.results; st.year = st.year || 'all';
    var d = D.get(), C = D.curriculum();
    var studs = D.list('student').filter(function (s) { return st.year === 'all' || String(s.year) === st.year; });
    var bySub = {}, dist = {}, perStudent = [];
    C.grades.forEach(function (g) { dist[g] = 0; });
    studs.forEach(function (s) {
      var mine = [];
      D.studentWork(s.id, 'exam').forEach(function (w) {
        var x = D.sub(w.id, s.id);
        if (!D.isMarked(w, x)) return;
        var p = D.pct(w, x), c = D.cls(w.classId);
        (bySub[c.subjectName] = bySub[c.subjectName] || []).push(p);
        dist[D.grade(p)]++;
        mine.push(p);
      });
      if (mine.length) perStudent.push({ s: s, avg: avgOf(mine), n: mine.length });
    });
    perStudent.sort(function (a, b) { return b.avg - a.avg; });
    el.innerHTML = '<div class="row" style="margin-bottom:1rem">' + U.pills('year', [{ v: 'all', label: 'Whole school' }].concat(years().map(function (y) { return { v: y, label: D.yearLabel(y) }; })), st.year) + '<span class="muted small">Released exam results only</span></div>' +
      '<div class="grid2"><div class="panel"><div class="ph"><h3>Average by subject</h3></div>' + U.bars(Object.keys(bySub).sort().map(function (k) { var a = avgOf(bySub[k]); return { label: k, icon: U.subjectIcon(k), value: a, text: a + '%', tone: a < 50 ? 'warn' : '' }; }), { max: 100 }) + '</div>' +
      '<div class="panel"><div class="ph"><h3>Grades</h3><span class="muted small">' + Object.keys(dist).reduce(function (a, k) { return a + dist[k]; }, 0) + ' exam results</span></div>' + U.cols(C.grades.map(function (g) { return { label: g, value: dist[g] }; })) + '</div></div>' +
      '<div class="panel" style="margin-top:1.1rem"><div class="ph"><h3>Students by exam average</h3></div><div class="tblwrap"><table class="tbl"><thead><tr><th>#</th><th>Student</th><th>' + (d.school.curriculum === 'cbc' ? 'Grade' : 'Year') + '</th><th>Exams</th><th>Average</th></tr></thead><tbody>' + perStudent.map(function (r, i) { return '<tr class="click" data-s="' + r.s.id + '"><td>' + (i + 1) + '</td><td><b>' + esc(r.s.name) + '</b></td><td>' + esc(D.yearLabel(r.s.year)) + '</td><td>' + r.n + '</td><td>' + U.gradeBadge(r.avg) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    U.onPills(el, 'year', function (v) { st.year = v; ctx.refresh(); });
    el.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { profile(ctx, b.dataset.s); }; });
  }

  /* ---------- messages, notices ---------- */
  function messages(el, ctx) {
    var st = ctx.state.messages, ts = D.threadsFor();
    if (!st.id && ts.length) st.id = ts[0].id;
    var t = st.id && D.get().threads[st.id];
    el.innerHTML = '<div class="split"><div class="panel"><div class="ph"><h3>Parents</h3></div><div class="list">' + ts.map(function (x) { var p = D.person(x.parentId), un = D.unreadThread(x, 'admin'); return '<div class="li click" data-t="' + x.id + '"' + (x.id === st.id ? ' style="background:var(--sage)"' : '') + '>' + U.avatar(p.name, true) + '<div class="tx"><b>' + esc(p.name) + '</b><span>' + esc(x.subject) + '</span></div>' + (un ? '<span class="badge bad">New</span>' : '') + '</div>'; }).join('') + '</div></div>' +
      '<div class="panel">' + (t ? '<div class="ph"><h3>' + esc(t.subject) + '</h3><span class="muted small">' + esc(D.person(t.parentId).name) + ' · parent of ' + esc(D.person(t.studentId).name) + '</span></div>' + U.threadHtml(t, ctx.me.id, true) + '<div class="compose"><textarea data-text placeholder="Reply as ' + esc(D.get().school.name) + '"></textarea><button class="btn" data-send><i class="fas fa-paper-plane"></i></button></div>' : '<div class="empty">No messages.</div>') + '</div></div>';
    if (t && D.unreadThread(t, 'admin')) setTimeout(function () { D.readThread('admin', t.id); }, 0);
    var th = el.querySelector('.thread'); if (th) th.scrollTop = th.scrollHeight;
    el.querySelectorAll('[data-t]').forEach(function (b) { b.onclick = function () { st.id = b.dataset.t; ctx.refresh(); }; });
    var sb = el.querySelector('[data-send]'); if (sb) sb.onclick = function () { var v = el.querySelector('[data-text]').value; if (!v.trim()) return; D.sendMessage(ctx.me.id, t.id, v); U.toast('Reply sent. The parent was notified.'); };
  }
  function notices(el, ctx) {
    var ns = D.get().notices.slice().sort(function (a, b) { return b.at - a.at; });
    el.innerHTML = '<div class="grid2"><div class="panel"><h3>Send a notice</h3><div class="field"><label>Title</label><input name="t" placeholder="e.g. School closes early on Friday"></div><div class="field"><label>Message</label><textarea name="b"></textarea></div><div class="field"><label>Send to</label><div class="checks"><label><input type="checkbox" value="students" checked>Students</label><label><input type="checkbox" value="parents" checked>Parents</label><label><input type="checkbox" value="tutors">Tutors</label></div></div><button class="btn deep" data-send><i class="fas fa-bullhorn"></i>Send notice</button></div>' +
      '<div class="panel"><h3>Sent</h3><div class="list">' + ns.map(function (n) { return '<div class="li"><div class="ic"><i class="fas ' + n.icon + '"></i></div><div class="tx"><b>' + esc(n.title) + '</b><span>' + esc(n.to.join(', ')) + ' · ' + U.ago(n.at) + '</span></div></div>'; }).join('') + '</div></div></div>';
    el.querySelector('[data-send]').onclick = function () {
      var t = el.querySelector('[name=t]').value.trim(), b = el.querySelector('[name=b]').value.trim(), to = Array.from(el.querySelectorAll('.checks input:checked')).map(function (c) { return c.value; });
      if (!t || !to.length) { U.toast('Add a title and choose who gets it.', 'fa-circle-info'); return; }
      D.postNotice(ctx.me.id, { title: t, body: b, to: to }); U.toast('Notice sent. Everyone chosen has it in their bell.', 'fa-bullhorn');
    };
  }

  /* ---------- Portals: open any portal as anyone ---------- */
  function portals(el, ctx) {
    var d = D.get();
    var roles = [['admin', 'You run the school: people, classes, posting, exams, results.'], ['tutor', 'Marking, registers, classes, what parents have seen.'], ['student', 'Work by subject, hand-ins, exams, results, timetable.'], ['parent', 'Guardian Diary, exam papers, results, attendance, messages.']];
    el.innerHTML = '<div class="panel" style="border-left:5px solid var(--brand)"><div class="row"><div style="flex:1"><h3 style="margin:0 0 .2rem">Every portal, one password</h3><div class="muted small">Everyone’s password is ' + esc(d.auth.word) + '. Open several portals in different tabs and watch what one person does appear for the others.</div></div><a class="btn ghost" href="/demo/home" target="_blank"><i class="fas fa-globe"></i>School website</a></div></div>' +
      '<div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">' + roles.map(function (r) {
        var P = U.PORTALS[r[0]], f = d.people[d.featured[r[0]]];
        var people = D.list(r[0]);
        return '<div class="card" style="cursor:default"><div class="ic"><i class="fas ' + P.icon + '"></i></div><h4>' + P.label + '</h4><div class="meta" style="min-height:2.4em">' + r[1] + '</div><dl class="kv" style="margin:.7rem 0;font-size:.76rem"><dt>Login</dt><dd>' + esc(f.email) + '</dd><dt>Name</dt><dd>' + esc(f.name) + '</dd></dl>' +
          '<select class="inp" data-sel="' + r[0] + '" style="margin-bottom:.5rem">' + people.map(function (p) { return '<option value="' + p.id + '"' + (p.id === f.id ? ' selected' : '') + '>' + esc(p.name) + (p.year ? ' (' + D.yearLabel(p.year) + ')' : '') + '</option>'; }).join('') + '</select>' +
          '<div class="row"><button class="btn deep sm" style="flex:1" data-open="' + r[0] + '"><i class="fas fa-arrow-right"></i>Open</button><button class="btn ghost sm" data-tab="' + r[0] + '" title="Open in a new tab"><i class="fas fa-up-right-from-square"></i></button></div></div>';
      }).join('') + '</div>' +
      '<div class="panel" style="margin-top:1.1rem"><div class="ph"><h3>This demo</h3><button class="btn danger sm" data-end><i class="fas fa-trash-can"></i>End demo and delete everything</button></div><dl class="kv"><dt>School</dt><dd>' + esc(d.school.name) + '</dd><dt>Curriculum</dt><dd>' + esc(D.curriculum().label) + '</dd><dt>Created</dt><dd>' + U.when(d.createdAt) + '</dd><dt>Deleted at</dt><dd>' + U.when(d.expiresAt) + ' (in ' + U.leftText() + ')</dd><dt>Stored</dt><dd>Only in this browser. Nothing is sent to a server.</dd></dl></div>';
    el.querySelectorAll('[data-open],[data-tab]').forEach(function (b) {
      b.onclick = function () {
        var role = b.dataset.open || b.dataset.tab, id = el.querySelector('[data-sel="' + role + '"]').value;
        var url = role === 'admin' && id === ctx.me.id ? '/demo/admin' : U.portalUrl(role, id);
        if (b.dataset.tab) window.open(url, '_blank'); else location.href = url;
      };
    });
    el.querySelector('[data-end]').onclick = U.endDemo;
  }

  function overview(el, ctx) {
    var d = D.get(), pend = pending(), unread = D.threadsFor().filter(function (t) { return D.unreadThread(t, 'admin'); }).length;
    var parentsList = D.list('parent'), eng = avgOf(parentsList.map(function (p) { return engagement(p.id); }).filter(function (x) { return x != null; }));
    var held = Object.keys(d.work).map(function (k) { return d.work[k]; }).filter(function (w) { return w.kind === 'exam' && D.roster(w.classId).some(function (s) { var x = D.sub(w.id, s.id); return x && x.status === 'graded' && !x.released; }); });
    var ls = D.lessonsOn(D.schoolDay()), done = ls.filter(function (l) { return l.reg && l.reg.status === 'submitted'; }).length;
    el.innerHTML = '<div class="panel" style="background:linear-gradient(120deg,var(--brand-deep),var(--brand));color:#fff;border:none"><div class="row"><div style="flex:1;min-width:240px"><div style="font-size:.72rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;opacity:.85">' + esc(d.school.title) + ' · ' + esc(D.curriculum().label) + '</div><div style="font-size:1.4rem;font-weight:800;margin-top:.2rem">Welcome, ' + esc(ctx.me.first) + '</div><div style="opacity:.9;font-size:.85rem;margin-top:.2rem">' + esc(d.school.name) + ' at a glance. Every number here comes from the registers, the marking and the Guardian Diary.</div></div><button class="btn" style="background:#fff;color:var(--brand-deep)" data-go="portals"><i class="fas fa-table-cells-large"></i>Portals</button></div></div><div data-brief></div>' +
      U.stats([{ label: 'Students', value: D.list('student').length, icon: 'fa-user-graduate', go: 'students' }, { label: 'Tutors', value: D.list('tutor').length, icon: 'fa-chalkboard-user', go: 'tutors' }, { label: 'Parents', value: parentsList.length, icon: 'fa-people-roof', go: 'parents' }, { label: 'Classes', value: D.classes().length, icon: 'fa-chalkboard', go: 'classes' }]) +
      U.stats([{ label: 'Present this week', value: weekRate() == null ? '-' : weekRate() + '%', icon: 'fa-clipboard-user', go: 'attendance' }, { label: 'Waiting to be marked', value: schoolToMark(), icon: 'fa-pen-to-square', go: 'classes' }, { label: 'Parents seeing work', value: eng == null ? '-' : eng + '%', icon: 'fa-book-open-reader', go: 'diary' }, { label: 'Registers today', value: done + '/' + ls.length, icon: 'fa-clipboard-check', go: 'attendance' }]) +
      '<div class="grid2"><div class="panel"><div class="ph"><h3>Needs you</h3></div><div class="list">' +
      (pend.length ? '<div class="li click" data-go="students"><div class="ic"><i class="fas fa-user-clock"></i></div><div class="tx"><b>' + U.plural(pend.length, 'application') + ' to activate</b><span>New students and their parents</span></div><span class="badge bad">' + pend.length + '</span></div>' : '') +
      (held.length ? '<div class="li click" data-go="exams"><div class="ic"><i class="fas fa-bullhorn"></i></div><div class="tx"><b>' + U.plural(held.length, 'exam') + ' marked, results not released</b><span>' + esc(held.map(function (w) { return D.cls(w.classId).subjectName; }).join(', ')) + '</span></div><span class="badge warn">' + held.length + '</span></div>' : '') +
      (unread ? '<div class="li click" data-go="messages"><div class="ic"><i class="fas fa-envelope"></i></div><div class="tx"><b>' + U.plural(unread, 'message') + ' from parents</b><span>Waiting for a reply</span></div><span class="badge bad">' + unread + '</span></div>' : '') +
      '<div class="li click" data-post><div class="ic"><i class="fas fa-paper-plane"></i></div><div class="tx"><b>Post homework, classwork or an exam</b><span>Reaches students, parents and tutors at once</span></div><i class="fas fa-chevron-right muted"></i></div>' +
      '</div></div><div class="panel"><div class="ph"><h3>Latest activity</h3></div><div class="list">' + d.log.slice(0, 7).map(function (l) { var p = d.people[l.who]; return '<div class="li"><div class="ic"><i class="fas ' + esc(l.icon) + '"></i></div><div class="tx"><b style="white-space:normal">' + esc(l.text) + '</b><span>' + esc(p ? p.name : '') + ' · ' + U.ago(l.at) + '</span></div></div>'; }).join('') + '</div></div></div>';
    el.querySelector('[data-post]').onclick = function () { postModal(ctx); };
    DemoAdminPlus.briefCard(el.querySelector('[data-brief]'), ctx);
  }

  window.addEventListener('DOMContentLoaded', function () {
    U.shell({
      portal: 'admin', label: 'Admin Portal',
      nav: [
        { id: 'overview', label: 'Overview', icon: 'fa-house' }, { id: 'brief', label: 'Today’s brief', icon: 'fa-lightbulb' }, { id: 'portals', label: 'Portals', icon: 'fa-table-cells-large' },
        { id: 'students', label: 'Students', icon: 'fa-user-graduate' }, { id: 'tutors', label: 'Tutors', icon: 'fa-chalkboard-user' },
        { id: 'parents', label: 'Parents', icon: 'fa-people-roof' }, { id: 'classes', label: 'Classes & Work', icon: 'fa-chalkboard' },
        { id: 'exams', label: 'Exams', icon: 'fa-file-signature' }, { id: 'live', label: 'Live test', icon: 'fa-stopwatch' }, { id: 'reports', label: 'Report cards', icon: 'fa-file-lines' }, { id: 'timetable', label: 'Timetable', icon: 'fa-calendar-week' },
        { id: 'attendance', label: 'Attendance', icon: 'fa-clipboard-user' }, { id: 'results', label: 'Results', icon: 'fa-chart-column', title: 'Exam results' },
        { id: 'diary', label: 'Guardian Diary', icon: 'fa-book-open-reader' }, { id: 'messages', label: 'Messages', icon: 'fa-envelope' },
        { id: 'notices', label: 'Notices', icon: 'fa-bullhorn' }
      ],
      badge: function (id) {
        if (id === 'students') return pending().length;
        if (id === 'brief') return PZLive.brief().filter(function (x) { return x.level === 'high'; }).length;
        if (id === 'messages') return D.threadsFor().filter(function (t) { return D.unreadThread(t, 'admin'); }).length;
        if (id === 'exams') { var d = D.get(); return Object.keys(d.work).filter(function (k) { var w = d.work[k]; return w.kind === 'exam' && D.roster(w.classId).some(function (s) { var x = D.sub(w.id, s.id); return x && x.status === 'graded' && !x.released; }); }).length; }
        return 0;
      },
      sub: function (id) { var n = D.get().school.name; return { overview: n, brief: 'Who needs attention, why, and what to do about it.', live: 'Every student’s progress, and anyone who leaves the test.', reports: 'Worked out from marks already given. One press sends them home.', portals: 'Open the school as any tutor, student or parent.', students: 'Everyone enrolled at ' + n + '.', tutors: 'Who teaches what, and what is waiting for them.', parents: 'Families and how closely they follow the work.', classes: 'Every class by subject; post work from here.', exams: 'Post exams with several papers, follow hand-ins, release results.', timetable: 'The weekly timetable.', attendance: 'From every lesson register.', results: 'How each subject and year is doing.', diary: 'What parents have seen and said, in every class.', messages: 'Conversations with parents.', notices: 'Tell students, parents and tutors at once.' }[id]; },
      views: {
        overview: overview, brief: DemoAdminPlus.brief, live: DemoAdminPlus.live, reports: DemoAdminPlus.reports, portals: portals, students: students, tutors: tutors, parents: parents, classes: classesView, exams: exams,
        timetable: function (el, ctx) {
          var st = ctx.state.timetable; st.year = st.year || String(years()[0]);
          el.innerHTML = '<div class="row" style="margin-bottom:1rem">' + U.pills('year', years().map(function (y) { return { v: y, label: D.yearLabel(y) }; }), st.year) + '</div><div class="panel">' + U.timetable(function (s) { return String(s.year) === st.year; }, function (c) { return c.room + ' · ' + D.person(c.tutorId).name; }) + '</div>';
          U.onPills(el, 'year', function (v) { st.year = v; ctx.refresh(); });
        },
        attendance: attendance, results: results,
        diary: function (el, ctx) { U.staffDiary(el, D.classes(), ctx.state.diary, true); },
        messages: messages, notices: notices
      }
    });
  });
})();
