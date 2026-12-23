/* Demo school: Parent Portal (Guardian Diary, exams with papers, results, attendance, timetable, messages, notices). */
(function () {
  'use strict';
  var D = PZDemo, U = DemoUI, esc = U.esc;
  var DAYS = { '7': 7, '30': 30, '90': 90, all: 0 };

  function childId(ctx) {
    var kids = ctx.me.children.filter(function (id) { var s = D.person(id); return s && s.status === 'Active'; });
    var k = 'pzdemo:child:' + ctx.me.id, c = localStorage.getItem(k);
    if (kids.indexOf(c) === -1) c = kids[0];
    return c;
  }
  function setChild(ctx, id) { localStorage.setItem('pzdemo:child:' + ctx.me.id, id); ctx.state.diary = {}; ctx.state.exams = {}; ctx.refresh(); }
  function rows(ctx, only) {
    var sid = childId(ctx);
    return D.studentWork(sid).filter(function (w) { return !only || w.kind === only; }).map(function (w) {
      return { w: w, c: D.cls(w.classId), st: D.diaryOf(ctx.me.id, sid, w), sub: D.sub(w.id, sid) };
    });
  }

  /* ---------- work detail (the paper, the hand-in, the marking, seen and comments) ---------- */
  function openWork(ctx, wid) {
    var sid = childId(ctx), s = D.person(sid), confirmFor = null;
    U.modal({ title: D.get().work[wid].title, sub: D.classLabel(D.cls(D.get().work[wid].classId)), body: function (el, close) {
      var w = D.get().work[wid], st = D.diaryOf(ctx.me.id, sid, w), sub = st.sub, stat = D.statusOf(w, sub), p = D.pct(w, sub);
      el.innerHTML = '<dl class="kv"><dt>Type</dt><dd><i class="fas ' + U.KIND[w.kind][0] + '"></i> ' + U.KIND[w.kind][1] + '</dd><dt>Set</dt><dd>' + U.when(w.setAt) + '</dd><dt>' + (w.kind === 'exam' ? 'Exam day' : 'Due') + '</dt><dd>' + U.when(w.dueAt) + '</dd><dt>' + esc(s.first) + '</dt><dd>' + U.badge(stat) + '</dd></dl>' +
        (w.brief ? '<div class="section-t">Instructions</div><div class="small" style="line-height:1.6">' + esc(w.brief) + '</div>' : '') +
        '<div class="section-t">' + (w.kind === 'exam' ? 'Exam papers' : 'Files') + '</div><div data-files></div><div data-confirm></div>' +
        (w.kind === 'exam' && w.dueAt > Date.now() ? '<div class="muted small" style="margin-top:.5rem"><i class="fas fa-circle-info"></i> Print the papers and give them to ' + esc(s.first) + ' on the exam day.</div>' : '') +
        (sub ? '<div class="section-t">' + esc(s.first) + '\'s hand-in</div><div class="small">' + U.when(sub.at) + (sub.late ? ' <span class="badge warn">Late</span>' : '') + '</div>' + (sub.text ? '<div class="quote">' + esc(sub.text) + '</div>' : '') + (sub.file ? '<div class="file" style="margin-top:.4rem"><i class="fas fa-file-pdf"></i><span class="n">' + esc(sub.file) + '</span></div>' : '') : '') +
        (st.isMarked ? '<div class="section-t">Marking</div><div class="row"><b style="font-size:1.2rem;color:var(--brand-deep)">' + sub.mark + ' / ' + w.outOf + '</b>' + U.gradeBadge(p) + '<span class="muted small">Marked ' + U.when(sub.gradedAt) + '</span></div>' + (sub.feedback ? '<div class="quote">' + esc(sub.feedback) + '</div>' : '') : '') +
        '<div class="section-t">Guardian Diary</div><div class="small" style="line-height:1.8">' +
        (st.posted ? '<i class="fas fa-circle-check" style="color:var(--success)"></i> You saw the work ' + U.when(st.posted.at) + (st.posted.via === 'download' ? ' (received the paper)' : '') : '<i class="fas fa-circle" style="color:var(--error);font-size:.55rem"></i> Not marked as seen yet') +
        (st.isMarked ? '<br>' + (st.marked ? '<i class="fas fa-circle-check" style="color:var(--success)"></i> You saw the marking ' + U.when(st.marked.at) : '<i class="fas fa-circle" style="color:var(--error);font-size:.55rem"></i> The marking is waiting for you') : '') + '</div>' +
        '<div class="field" style="margin-top:.7rem"><label>Comment for the tutor and the school</label><textarea data-com placeholder="Anything the tutor should know?">' + esc(st.comment) + '</textarea><div class="hint">The tutor and the school office see your comment.</div></div>' +
        '<div class="row"><button class="btn ghost sm" data-save><i class="fas fa-comment"></i>Save comment</button><span class="sp"></span>' + (st.pending ? '<button class="btn deep" data-seen><i class="fas fa-eye"></i>Mark as seen</button>' : '<span class="badge good"><i class="fas fa-check"></i>Seen</span>') + '</div>';
      U.files(el.querySelector('[data-files]'), w, function (paper) { confirmFor = paper.name; showConfirm(); });
      function showConfirm() {
        var box = el.querySelector('[data-confirm]');
        if (!confirmFor || !D.diaryOf(ctx.me.id, sid, w).pending) { box.innerHTML = ''; return; }
        box.innerHTML = '<div class="confirm"><i class="fas fa-circle-question"></i><span style="flex:1">Did you receive “' + esc(confirmFor) + '”?</span><button class="btn sm deep" data-yes><i class="fas fa-check"></i>Yes, I have it</button></div>';
        box.querySelector('[data-yes]').onclick = function () { confirmFor = null; D.markSeen(ctx.me.id, sid, wid, 'download'); U.toast('Received. The tutor can see it.'); };
      }
      showConfirm();
      var seen = el.querySelector('[data-seen]');
      if (seen) seen.onclick = function () { D.markSeen(ctx.me.id, sid, wid, 'button'); U.toast('Marked as seen. The tutor and school can see it.'); };
      el.querySelector('[data-save]').onclick = function () {
        var t = el.querySelector('[data-com]').value.trim();
        if (!t) { U.toast('Write a comment first.', 'fa-circle-info'); return; }
        D.comment(ctx.me.id, sid, wid, t); U.toast('Comment sent to the tutor and the school.');
      };
    } });
  }

  /* ---------- the Guardian Diary (also the Exams tab, with only = 'exam') ---------- */
  function diary(el, ctx, only) {
    var st = ctx.state[only ? 'exams' : 'diary'];
    st.show = st.show || 'check'; st.time = st.time || '30'; st.type = st.type || 'all';
    var all = rows(ctx, only), s = D.person(childId(ctx));
    if (!st.subject) {
      var pend = all.filter(function (r) { return r.st.pending; });
      var subs = D.studentClasses(s.id);
      el.innerHTML = U.stats([
        { label: 'To check', value: pend.filter(function (r) { return r.st.needPosted; }).length, icon: 'fa-eye' },
        { label: 'Newly marked', value: pend.filter(function (r) { return r.st.needMarked; }).length, icon: 'fa-circle-check' },
        { label: only ? 'Exams this term' : 'Pieces of work', value: all.length, icon: only ? 'fa-file-signature' : 'fa-layer-group' },
        { label: 'Seen by you', value: all.length ? Math.round(100 * all.filter(function (r) { return r.st.seen; }).length / all.length) + '%' : '-', icon: 'fa-book-open-reader' }
      ]) + '<div class="row" style="margin-bottom:.8rem"><h2 style="margin:0">' + (only ? 'Exams by subject' : esc(s.first) + '’s subjects') + '</h2><span class="sp"></span><button class="btn ghost sm" data-allsub><i class="fas fa-layer-group"></i>All subjects together</button></div>' +
        '<div class="cards">' + subs.map(function (c) {
          var mine = all.filter(function (r) { return r.c.id === c.id; }), p = mine.filter(function (r) { return r.st.pending; }).length;
          var marked = mine.filter(function (r) { return r.st.isMarked; }).length;
          if (only && !mine.length) return '';
          return U.subjectCard({ key: c.id, name: c.subjectName, count: p, meta: U.plural(mine.length, only ? 'exam' : 'piece of work', only ? 'exams' : 'pieces of work') + ' · ' + marked + ' marked', foot: p ? '<span class="badge bad">' + p + ' waiting</span>' : '<span class="badge good"><i class="fas fa-check"></i>All seen</span>' });
        }).join('') + '</div>';
      if (only && !all.length) el.querySelector('.cards').innerHTML = '<div class="empty">No exams yet.</div>';
      el.querySelectorAll('[data-card]').forEach(function (b) { b.onclick = function () { st.subject = b.dataset.card; ctx.refresh(); window.scrollTo(0, 0); }; });
      el.querySelector('[data-allsub]').onclick = function () { st.subject = 'all'; ctx.refresh(); };
      return;
    }
    var since = DAYS[st.time] ? Date.now() - DAYS[st.time] * D.DAY : 0;
    var base = all.filter(function (r) { return (st.subject === 'all' || r.c.id === st.subject) && (st.type === 'all' || r.w.kind === st.type) && (!since || r.w.setAt >= since || (r.st.isMarked && r.st.markedAt >= since)); });
    var shows = { check: function (r) { return r.st.pending; }, marked: function (r) { return r.st.isMarked; }, seen: function (r) { return r.st.seen && !r.st.pending; }, all: function () { return true; } };
    var shown = base.filter(shows[st.show]);
    var subjects = D.studentClasses(s.id);
    var c = st.subject === 'all' ? null : D.cls(st.subject);
    var pendingShown = shown.filter(function (r) { return r.st.pending; });
    el.innerHTML = '<button class="back" data-back><i class="fas fa-arrow-left"></i> ' + (only ? 'All exams' : 'All subjects') + '</button>' +
      '<div class="panel"><div class="filters">' +
      U.pills('subject', [{ v: 'all', label: 'All subjects' }].concat(subjects.filter(function (x) { return !only || all.some(function (r) { return r.c.id === x.id; }); }).map(function (x) { return { v: x.id, label: x.subjectName, icon: U.subjectIcon(x.subjectName) }; })), st.subject) +
      U.pills('time', [{ v: '7', label: '7 days' }, { v: '30', label: '30 days' }, { v: '90', label: '3 months' }, { v: 'all', label: 'All time' }], st.time) +
      U.pills('show', [['check', 'To check'], ['marked', 'Marked'], ['seen', 'Seen'], ['all', 'All']].map(function (o) { return { v: o[0], label: o[1], count: base.filter(shows[o[0]]).length }; }), st.show) +
      (only ? '' : U.pills('type', [{ v: 'all', label: 'All types' }, { v: 'homework', label: 'Homework', icon: 'fa-book' }, { v: 'classwork', label: 'Classwork', icon: 'fa-chalkboard' }, { v: 'exam', label: 'Exams', icon: 'fa-file-signature' }], st.type)) +
      '</div><div class="row"><b style="color:var(--brand-deep)">' + (c ? '<i class="fas ' + U.subjectIcon(c.subjectName) + '"></i> ' + esc(c.subjectName) : 'All subjects') + '</b><span class="muted small">' + U.plural(shown.length, 'item') + ' shown</span><span class="sp"></span>' +
      (pendingShown.length ? '<button class="btn deep sm" data-allseen><i class="fas fa-check-double"></i>Mark all ' + pendingShown.length + ' shown as seen</button>' : '') + '</div></div>' +
      (shown.length ? '<div class="wcards">' + shown.map(function (r) { return card(r, s); }).join('') + '</div>' : '<div class="panel"><div class="empty"><i class="fas fa-mug-hot"></i> Nothing here. ' + (st.show === 'check' ? 'You are up to date.' : 'Try another filter.') + '</div></div>');
    ['subject', 'time', 'show', 'type'].forEach(function (k) { U.onPills(el, k, function (v) { st[k] = v; ctx.refresh(); }); });
    el.querySelector('[data-back]').onclick = function () { st.subject = null; ctx.refresh(); };
    var ab = el.querySelector('[data-allseen]');
    if (ab) ab.onclick = function () { var n = D.markAllSeen(ctx.me.id, s.id, pendingShown.map(function (r) { return r.w.id; })); U.toast(U.plural(n, 'item') + ' marked as seen.'); };
    el.querySelectorAll('[data-seen]').forEach(function (b) { b.onclick = function () { D.markSeen(ctx.me.id, s.id, b.dataset.seen, 'button'); U.toast('Marked as seen.'); }; });
    el.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { openWork(ctx, b.dataset.open); }; });
  }
  function card(r, s) {
    var w = r.w, st = r.st, stat = D.statusOf(w, r.sub), p = D.pct(w, r.sub);
    var chips = [];
    if (st.needPosted) chips.push('<span class="badge bad">New</span>');
    if (st.needMarked) chips.push('<span class="badge bad">Newly marked</span>');
    chips.push(U.badge(stat));
    if (st.isMarked) chips.push(U.gradeBadge(p));
    if ((w.papers || []).length) chips.push('<span class="badge neutral"><i class="fas fa-paperclip"></i>' + w.papers.length + '</span>');
    var waiting = (st.needPosted ? 1 : 0) + (st.needMarked ? 1 : 0);
    return '<div class="wcard' + (st.pending ? '' : ' done') + '">' + (waiting ? '<span class="bubble">' + waiting + '</span>' : '') +
      '<div class="k"><i class="fas ' + U.KIND[w.kind][0] + '"></i>' + U.KIND[w.kind][1] + ' · <i class="fas ' + U.subjectIcon(r.c.subjectName) + '"></i>' + esc(r.c.subjectName) + '</div>' +
      '<h4>' + esc(w.title) + '</h4><div class="dates">Set ' + U.day(w.setAt) + ' · ' + (w.kind === 'exam' ? 'Exam ' : 'Due ') + U.day(w.dueAt) + (st.comment ? ' · <i class="fas fa-comment"></i> commented' : '') + '</div>' +
      '<div class="chips">' + chips.join('') + '</div>' +
      '<div class="acts">' + (st.pending ? '<button class="btn deep sm" data-seen="' + w.id + '"><i class="fas fa-eye"></i>Mark as seen</button>' : '<span class="badge good" style="align-self:center"><i class="fas fa-check"></i>' + (st.posted && st.posted.via === 'download' && !st.isMarked ? 'Received' : 'Seen') + '</span>') + '<button class="btn ghost sm" data-open="' + w.id + '"><i class="fas fa-up-right-from-square"></i>Open</button></div></div>';
  }

  /* ---------- overview ---------- */
  function overview(el, ctx) {
    var sid = childId(ctx), s = D.person(sid), all = rows(ctx), pend = all.filter(function (r) { return r.st.pending; });
    var bySub = {};
    pend.forEach(function (r) { bySub[r.c.id] = (bySub[r.c.id] || 0) + 1; });
    var att = D.attendanceOf(sid, 30);
    var marked = all.filter(function (r) { return r.st.isMarked; }).sort(function (a, b) { return b.st.markedAt - a.st.markedAt; });
    var avg = marked.length ? Math.round(marked.reduce(function (a, r) { return a + D.pct(r.w, r.sub); }, 0) / marked.length) : null;
    var soon = all.filter(function (r) { return r.w.dueAt > Date.now() && !r.sub; }).sort(function (a, b) { return a.w.dueAt - b.w.dueAt; });
    var h = '';
    if (pend.length) {
      h += '<div class="banner"><div class="bi"><i class="fas fa-book-open-reader"></i><span class="bubble">' + pend.length + '</span></div><div class="bt"><b>' + U.plural(pend.length, 'item') + ' waiting in ' + esc(s.first) + '’s Guardian Diary</b><span>New work and new marking to look at. Open a subject and mark each one as seen; the tutors see it.</span>' +
        '<div class="pills">' + Object.keys(bySub).map(function (cid) { var c = D.cls(cid); return '<button class="pill" data-sub="' + cid + '"><i class="fas ' + U.subjectIcon(c.subjectName) + '"></i>' + esc(c.subjectName) + '<span class="count">' + bySub[cid] + '</span></button>'; }).join('') + '</div></div>' +
        '<button class="btn deep" data-go="diary"><i class="fas fa-arrow-right"></i>Open the Guardian Diary</button></div>';
    }
    h += U.stats([
      { label: 'Attendance, 30 days', value: att.rate == null ? '-' : att.rate + '%', icon: 'fa-clipboard-user', go: 'attendance' },
      { label: 'Average mark', value: avg == null ? '-' : avg + '%', icon: 'fa-chart-column', go: 'results' },
      { label: 'Waiting for you', value: pend.length, icon: 'fa-eye', go: 'diary' },
      { label: 'Upcoming exams', value: all.filter(function (r) { return r.w.kind === 'exam' && r.w.dueAt > Date.now(); }).length, icon: 'fa-file-signature', go: 'exams' }
    ]);
    h += '<div class="grid2"><div class="panel"><div class="ph"><h3>Latest marks</h3><button class="btn ghost sm" data-go="results">All results</button></div>' +
      (marked.length ? '<div class="list">' + marked.slice(0, 5).map(function (r) { return '<div class="li click" data-open="' + r.w.id + '"><div class="ic"><i class="fas ' + U.subjectIcon(r.c.subjectName) + '"></i></div><div class="tx"><b>' + esc(r.w.title) + '</b><span>' + esc(r.c.subjectName) + ' · marked ' + U.ago(r.st.markedAt) + '</span></div>' + U.gradeBadge(D.pct(r.w, r.sub)) + '</div>'; }).join('') + '</div>' : '<div class="empty">No marks yet.</div>') + '</div>' +
      '<div class="panel"><div class="ph"><h3>Coming up</h3></div>' + (soon.length ? '<div class="list">' + soon.slice(0, 5).map(function (r) { return '<div class="li click" data-open="' + r.w.id + '"><div class="ic"><i class="fas ' + U.KIND[r.w.kind][0] + '"></i></div><div class="tx"><b>' + esc(r.w.title) + '</b><span>' + esc(r.c.subjectName) + ' · ' + (r.w.kind === 'exam' ? 'exam ' : 'due ') + U.ago(r.w.dueAt) + '</span></div><span class="badge ' + (r.w.kind === 'exam' ? 'activity' : 'warn') + '">' + U.day(r.w.dueAt) + '</span></div>'; }).join('') + '</div>' : '<div class="empty">Nothing due.</div>') + '</div></div>';
    var nts = D.noticesFor('parents').slice(0, 2);
    if (nts.length) h += '<div class="panel" style="margin-top:1.1rem"><div class="ph"><h3>Notices</h3><button class="btn ghost sm" data-go="notices">All notices</button></div><div class="list">' + nts.map(function (n) { return '<div class="li"><div class="ic"><i class="fas ' + n.icon + '"></i></div><div class="tx"><b>' + esc(n.title) + '</b><span>' + esc(n.body) + '</span></div><span class="muted small">' + U.ago(n.at) + '</span></div>'; }).join('') + '</div></div>';
    el.innerHTML = h;
    el.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { ctx.state.diary = { subject: b.dataset.sub }; ctx.go('diary'); }; });
    el.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { openWork(ctx, b.dataset.open); }; });
  }

  function results(el, ctx) {
    var sid = childId(ctx), s = D.person(sid), all = rows(ctx).filter(function (r) { return r.st.isMarked; });
    var exams = all.filter(function (r) { return r.w.kind === 'exam'; }).sort(function (a, b) { return b.w.dueAt - a.w.dueAt; });
    var subs = D.studentClasses(sid).map(function (c) {
      var m = all.filter(function (r) { return r.c.id === c.id; });
      return { c: c, avg: m.length ? Math.round(m.reduce(function (a, r) { return a + D.pct(r.w, r.sub); }, 0) / m.length) : null };
    }).filter(function (x) { return x.avg != null; });
    var overall = subs.length ? Math.round(subs.reduce(function (a, x) { return a + x.avg; }, 0) / subs.length) : null;
    el.innerHTML = '<div class="grid2"><div class="panel"><div class="ph"><h3>Average by subject</h3><span class="muted small">Marked homework, classwork and released exams</span></div>' +
      U.bars(subs.map(function (x) { return { label: x.c.subjectName, icon: U.subjectIcon(x.c.subjectName), value: x.avg, text: x.avg + '%', tone: x.avg < 50 ? 'warn' : '' }; }), { max: 100 }) + '</div>' +
      '<div class="panel"><div class="ph"><h3>Overall</h3></div><div class="row" style="gap:1.2rem">' + U.ring(overall, 'average') + '<div><b style="font-size:1.6rem;color:var(--brand-deep)">' + esc(D.grade(overall)) + '</b><div class="muted small">' + esc(s.first) + '’s overall grade' + (D.curriculum().gradeNames ? ': ' + esc(D.curriculum().gradeNames[D.grade(overall)] || '') : '') + '</div><div class="muted small" style="margin-top:.4rem">' + U.plural(all.length, 'marked piece', 'marked pieces') + ' of work</div></div></div></div></div>' +
      '<div class="panel" style="margin-top:1.1rem"><div class="ph"><h3>Exam results</h3></div>' + (exams.length ? '<div class="tblwrap"><table class="tbl"><thead><tr><th>Exam</th><th>Subject</th><th>Date</th><th>Mark</th><th>Grade</th></tr></thead><tbody>' + exams.map(function (r) { var p = D.pct(r.w, r.sub); return '<tr class="click" data-open="' + r.w.id + '"><td><b>' + esc(r.w.title) + '</b></td><td><i class="fas ' + U.subjectIcon(r.c.subjectName) + '"></i> ' + esc(r.c.subjectName) + '</td><td>' + U.day(r.w.dueAt) + '</td><td>' + r.sub.mark + '/' + r.w.outOf + '</td><td>' + U.gradeBadge(p) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">No exam results released yet.</div>') + '</div>';
    var rc = PZLive.reports.get(sid);
    if (rc) { var top = document.createElement('div'); top.className = 'banner'; top.innerHTML = '<div class="bi"><i class="fas fa-file-lines"></i></div><div class="bt"><b>' + esc(s.first) + '’s report card is ready</b><span>Overall ' + rc.card.avg + '% (' + esc(rc.card.g) + '), position ' + rc.card.pos + ' of ' + rc.card.of + '. Published ' + U.when(rc.at) + '.</span></div><button class="btn deep"><i class="fas fa-file-pdf"></i>Open the report card</button>'; el.insertBefore(top, el.firstChild); top.querySelector('button').onclick = function () { DemoAdminPlus.showCard(rc.card, rc.note, rc.at); }; }
    el.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { openWork(ctx, b.dataset.open); }; });
  }

  function attendance(el, ctx) {
    var sid = childId(ctx), s = D.person(sid), a = D.attendanceOf(sid, 30);
    var bySub = {};
    a.rows.forEach(function (r) { var k = r.classId; bySub[k] = bySub[k] || { n: 0, ok: 0 }; bySub[k].n++; if (r.st !== 'A') bySub[k].ok++; });
    var issues = a.rows.filter(function (r) { return r.st !== 'P'; });
    el.innerHTML = '<div class="grid2"><div class="panel"><div class="ph"><h3>Last 30 days</h3></div><div class="row" style="gap:1.4rem">' + U.ring(a.rate, 'present') + '<div class="stack" style="gap:.4rem;font-size:.85rem"><span><span class="badge good">' + a.P + '</span> lessons on time</span><span><span class="badge warn">' + a.L + '</span> late</span><span><span class="badge bad">' + a.A + '</span> absent</span></div></div></div>' +
      '<div class="panel"><div class="ph"><h3>By subject</h3></div>' + U.bars(Object.keys(bySub).map(function (k) { var c = D.cls(k), p = Math.round(100 * bySub[k].ok / bySub[k].n); return { label: c.subjectName, icon: U.subjectIcon(c.subjectName), value: p, text: p + '%', tone: p < 85 ? 'warn' : '' }; }), { max: 100 }) + '</div></div>' +
      '<div class="panel" style="margin-top:1.1rem"><div class="ph"><h3>Late and absent</h3><span class="muted small">Every register is taken by the subject tutor</span></div>' + (issues.length ? '<div class="tblwrap"><table class="tbl"><thead><tr><th>Date</th><th>Lesson</th><th>Subject</th><th>Status</th></tr></thead><tbody>' + issues.slice(0, 25).map(function (r) { var c = D.cls(r.classId); return '<tr><td>' + U.dayLong(new Date(r.date + 'T12:00').getTime()) + '</td><td>' + D.PERIODS[r.p][0] + '</td><td>' + esc(c.subjectName) + '</td><td>' + (r.st === 'A' ? '<span class="badge bad">Absent</span>' : '<span class="badge warn">Late</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="empty">' + esc(s.first) + ' has not missed a lesson.</div>') + '</div>';
  }

  function messages(el, ctx) {
    var st = ctx.state.messages, ts = D.threadsFor(ctx.me.id);
    if (!st.id && ts.length) st.id = ts[0].id;
    var t = st.id && D.get().threads[st.id];
    el.innerHTML = '<div class="split"><div class="panel"><div class="ph"><h3>Conversations</h3><button class="btn sm" data-new><i class="fas fa-plus"></i>New</button></div><div class="list">' +
      (ts.length ? ts.map(function (x) { var last = x.msgs[x.msgs.length - 1]; return '<div class="li click" data-t="' + x.id + '"' + (x.id === st.id ? ' style="background:var(--sage)"' : '') + '><div class="ic"><i class="fas fa-envelope' + (D.unreadThread(x, ctx.me.id) ? '' : '-open') + '"></i></div><div class="tx"><b>' + esc(x.subject) + '</b><span>' + esc(last.text.slice(0, 48)) + '</span></div>' + (D.unreadThread(x, ctx.me.id) ? '<span class="badge bad">New</span>' : '') + '</div>'; }).join('') : '<div class="empty">No messages yet.</div>') + '</div></div>' +
      '<div class="panel">' + (st.compose || !t ? '<h3>New message to ' + esc(D.get().school.name) + '</h3><div class="field"><label>Subject</label><input data-subj placeholder="What is it about?"></div><div class="field"><label>Message</label><textarea data-text></textarea></div><button class="btn" data-send><i class="fas fa-paper-plane"></i>Send</button>'
        : '<div class="ph"><h3>' + esc(t.subject) + '</h3><span class="muted small">With the school office</span></div>' + U.threadHtml(t, ctx.me.id) + '<div class="compose"><textarea data-text placeholder="Write a reply"></textarea><button class="btn" data-send><i class="fas fa-paper-plane"></i></button></div>') + '</div></div>';
    if (t && !st.compose && D.unreadThread(t, ctx.me.id)) setTimeout(function () { D.readThread(ctx.me.id, t.id); }, 0);
    var th = el.querySelector('.thread'); if (th) th.scrollTop = th.scrollHeight;
    el.querySelectorAll('[data-t]').forEach(function (b) { b.onclick = function () { st.id = b.dataset.t; st.compose = false; ctx.refresh(); }; });
    el.querySelector('[data-new]').onclick = function () { st.compose = true; ctx.refresh(); };
    el.querySelector('[data-send]').onclick = function () {
      var text = el.querySelector('[data-text]').value, subj = el.querySelector('[data-subj]');
      if (!text.trim()) return;
      var id = D.sendMessage(ctx.me.id, st.compose || !t ? null : t.id, text, subj ? (subj.value.trim() || 'Message') : null, childId(ctx));
      st.id = id; st.compose = false; U.toast('Sent to the school office.');
    };
  }
  function notices(el) {
    var ns = D.noticesFor('parents');
    el.innerHTML = '<div class="panel">' + (ns.length ? '<div class="list">' + ns.map(function (n) { return '<div class="li"><div class="ic"><i class="fas ' + n.icon + '"></i></div><div class="tx"><b>' + esc(n.title) + '</b><span style="white-space:pre-wrap">' + esc(n.body) + '</span></div><span class="muted small">' + U.when(n.at) + '</span></div>'; }).join('') + '</div>' : '<div class="empty">No notices.</div>') + '</div>';
  }

  window.addEventListener('DOMContentLoaded', function () {
    U.shell({
      portal: 'parent', label: 'Parent Portal',
      nav: [
        { id: 'overview', label: 'Overview', icon: 'fa-house' }, { id: 'diary', label: 'Guardian Diary', icon: 'fa-book-open-reader' },
        { id: 'exams', label: 'Exams', icon: 'fa-file-signature' }, { id: 'results', label: 'Results', icon: 'fa-chart-column', title: 'Results' },
        { id: 'attendance', label: 'Attendance', icon: 'fa-clipboard-user' }, { id: 'timetable', label: 'Timetable', icon: 'fa-calendar-week' },
        { id: 'messages', label: 'Messages', icon: 'fa-envelope' }, { id: 'notices', label: 'Notices', icon: 'fa-bullhorn' }
      ],
      badge: function (id, ctx) {
        if (id === 'diary') return rows(ctx).filter(function (r) { return r.st.pending && r.w.kind !== 'exam'; }).length;
        if (id === 'exams') return rows(ctx, 'exam').filter(function (r) { return r.st.pending; }).length;
        if (id === 'messages') return D.threadsFor(ctx.me.id).filter(function (t) { return D.unreadThread(t, ctx.me.id); }).length;
        return 0;
      },
      sub: function (id, ctx) {
        var s = D.person(childId(ctx));
        return { overview: 'Everything about ' + s.first + ' in one place.', diary: 'Mark each piece of work as seen; the tutors and the school see it.', exams: 'Exam papers come to you. Download them and give them to ' + s.first + ' on the exam day.', results: s.first + '’s marks and grades.', attendance: 'From every lesson register.', timetable: s.first + '’s week.', messages: 'Talk to the school office.', notices: 'From the school.' }[id];
      },
      pre: function (el, ctx) {
        var kids = ctx.me.children.map(D.person).filter(function (s) { return s && s.status === 'Active'; }), cur = childId(ctx), s = D.person(cur);
        el.innerHTML = '<div class="childbar">' + U.avatar(s.name) + '<div class="who"><small>Viewing</small><b>' + esc(s.name) + '</b><span class="muted small">' + esc(D.yearLabel(s.year)) + ' · ' + esc(D.get().school.name) + '</span></div>' +
          (kids.length > 1 ? '<div class="kids">' + kids.map(function (k) { return '<button class="pill' + (k.id === cur ? ' active' : '') + '" data-kid="' + k.id + '"><i class="fas fa-child"></i>' + esc(k.first) + '</button>'; }).join('') + '</div>' : '') + '</div>';
        el.querySelectorAll('[data-kid]').forEach(function (b) { b.onclick = function () { setChild(ctx, b.dataset.kid); }; });
      },
      views: {
        overview: overview, diary: function (el, ctx) { diary(el, ctx, null); }, exams: function (el, ctx) { diary(el, ctx, 'exam'); },
        results: results, attendance: attendance,
        timetable: function (el, ctx) { var s = D.person(childId(ctx)); el.innerHTML = '<div class="panel">' + U.timetable(function (sl) { return sl.year === s.year; }, function (c) { return c.room + ' · ' + D.person(c.tutorId).name; }) + '</div>'; },
        messages: messages, notices: notices
      }
    });
  });
})();
