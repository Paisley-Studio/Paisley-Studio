/* =========================================================
   Self-led students: what their portal has that no other portal does.
     SelfLed.mountHome(host, { uid, profile, open })   the "My Plan" page: what to do next,
                                                       progress in each subject. open(view) switches tab.
     SelfLed.mountRequest(host, { uid, role, student, name })
                                                       ask the Studio Desk for a tutor. role 'student' | 'parent'.
   Requests live in selfledRequests (fields: functions/selfled.js). The desk answers in
   Admin > Self-Led Students > Tutor requests.
   Needs firebase, lms-helpers.js, classroom-helpers.js and the WorkUI scripts.
   ========================================================= */
(function (g) {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function date(v) { var d = v && v.toDate ? v.toDate() : (v ? new Date(v) : null); return d && !isNaN(d) ? d : null; }
  function when(v) { var d = date(v); return d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : ''; }

  var styled = false;
  function style() {
    if (styled) return; styled = true;
    var st = document.createElement('style');
    st.textContent = [
      '.sl{color:var(--ink,#263331);font-family:Quicksand,sans-serif}',
      '.sl-hi{background:linear-gradient(120deg,#17433f,#245F5A 60%,#2f7a73);color:#fff;border-radius:14px;padding:1.4rem 1.5rem;display:flex;align-items:center;gap:1.4rem;margin-bottom:1.1rem}',
      '.sl-hi h2{margin:0 0 .3rem;font-size:1.35rem;font-weight:800;color:#fff}.sl-hi p{margin:0;font-size:.9rem;line-height:1.5;color:#d5ebe7}',
      '.sl-ring{width:92px;height:92px;flex:none;margin-left:auto}.sl-ring text{font:800 20px Quicksand,sans-serif;fill:#fff}',
      '.sl-ring .v{transition:stroke-dashoffset 1.1s cubic-bezier(.2,.7,.2,1)}',
      '.sl-box{background:#fff;border:1px solid var(--line,rgba(38,51,49,.1));border-radius:12px;padding:1.1rem 1.2rem;margin-bottom:1.1rem}',
      '.sl-box h3{margin:0 0 .2rem;font-size:1rem;font-weight:800;color:#245F5A}.sl-sub{font-size:.82rem;color:#5A6E6A;margin:0 0 .8rem;line-height:1.5}',
      '.sl-row{display:flex;align-items:center;gap:.8rem;width:100%;padding:.7rem .2rem;border:0;border-top:1px solid rgba(38,51,49,.08);background:none;font:inherit;color:inherit;text-align:left}',
      'button.sl-row{cursor:pointer}button.sl-row:hover{background:#F1F9F7}.sl-row:first-of-type{border-top:0}',
      '.sl-row i.k{width:34px;height:34px;flex:none;border-radius:7px;background:#E5F2EF;color:#245F5A;display:grid;place-items:center;font-size:.9rem}',
      '.sl-row b{display:block;font-size:.9rem}.sl-row span{font-size:.78rem;color:#5A6E6A}.sl-row .m{flex:1;min-width:0}.sl-row .late{color:#b8362a;font-weight:700}',
      '.sl-two{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);gap:1.1rem;align-items:start}',
      '.sl-bar{height:8px;border-radius:4px;background:#E5F2EF;overflow:hidden;margin-top:.35rem}.sl-bar i{display:block;height:100%;background:#55BFB3;border-radius:4px;transition:width .9s cubic-bezier(.2,.7,.2,1)}',
      '.sl-checks{display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:.9rem}.sl-checks label{display:flex;align-items:center;gap:.45rem;min-height:36px;padding:0 .8rem;border:1px solid rgba(38,51,49,.16);border-radius:7px;font-size:.86rem;font-weight:700;cursor:pointer}',
      '.sl-checks label:has(input:checked){background:#E5F2EF;border-color:#55BFB3}.sl-checks input{accent-color:#245F5A}',
      '.sl textarea{width:100%;padding:.7rem .85rem;border:1px solid rgba(38,51,49,.18);border-radius:7px;font:inherit;font-size:.9rem;background:#fff;color:inherit;margin-bottom:.8rem}',
      '.sl-lab{display:block;font-size:.84rem;font-weight:800;color:#245F5A;margin-bottom:.4rem}',
      '.sl-btn{height:36px;padding:0 1rem;border:0;border-radius:7px;background:#245F5A;color:#fff;font:800 .86rem Quicksand,sans-serif;cursor:pointer}.sl-btn:hover{background:#1b4b47}.sl-btn:disabled{opacity:.6}',
      '.sl-pill{margin-left:auto;font-size:.75rem;font-weight:800;padding:.2rem .55rem;border-radius:5px;background:#FFF3D6;color:#7a5600}.sl-pill.ok{background:#DDF5E8;color:#17693f}.sl-pill.no{background:#FBE3E0;color:#a02c20}',
      '.sl-msg{font-size:.84rem;margin-top:.6rem;color:#b8362a;min-height:1em}.sl-empty{padding:.8rem 0;color:#5A6E6A;font-size:.88rem;line-height:1.5}',
      '@media(max-width:900px){.sl-two{grid-template-columns:minmax(0,1fr)}.sl-hi{padding:1.1rem}.sl-ring{width:72px;height:72px}}',
      '@media(prefers-reduced-motion:reduce){.sl-ring .v,.sl-bar i{transition:none}}'
    ].join('');
    document.head.appendChild(st);
  }

  /* ---------- My Plan ---------- */
  async function loadAll(uid, profile) {
    var U = g.ClassroomUI.util, year = profile.year != null && profile.year !== '' ? Number(profile.year) : null;
    return Promise.all(lmzSubjectKeys(profile.subjects).map(async function (k) {
      var row = { key: k, name: lmzSubjectLabel(k), items: [] };
      try {
        var cls = await U.findClassroomCached(k, year, profile.keyStage, U.studentBoardFor(profile, k));
        if (!cls) return row;
        var w = await g.WorkUI.loadStudentWork(cls, await U.loadTopicsCached(cls.id), uid, profile);
        w.lessons.forEach(function (x) { row.items.push({ view: 'classroom', icon: 'fa-book-open-reader', what: 'Lesson', x: x, kind: 'lesson' }); });
        w.assignments.forEach(function (x) { row.items.push({ view: 'homework', icon: 'fa-pen', what: 'Homework', x: x, kind: 'assignment' }); });
        w.exams.forEach(function (x) { row.items.push({ view: 'exams', icon: 'fa-file-pen', what: 'Exam', x: x, kind: 'exam' }); });
      } catch (e) { console.warn('self-led plan', k, e); row.failed = true; }
      row.items.forEach(function (it) { it.subject = row.name; it.state = g.WorkUI._h.workState(it.x, it.x.sub, it.kind); it.due = g.WorkUI._h.dueOf(it.x, it.kind); it.done = !!it.x.sub && ['graded', 'submitted'].indexOf(it.state.k) !== -1; });
      return row;
    }));
  }
  async function mountHome(host, o) {
    style();
    var rows = await loadAll(o.uid, o.profile), all = [].concat.apply([], rows.map(function (r) { return r.items; }));
    var done = all.filter(function (i) { return i.done; }).length, pct = all.length ? Math.round(done / all.length * 100) : 0;
    var todo = all.filter(function (i) { return !i.done; }).sort(function (a, b) { return (a.due ? a.due.getTime() : 9e15) - (b.due ? b.due.getTime() : 9e15); });
    var first = String(o.profile.name || '').split(' ')[0] || 'there', R = 38, C = 2 * Math.PI * R;
    host.innerHTML = '<div class="sl"><div class="sl-hi"><div><h2>Hello, ' + esc(first) + '</h2><p>' +
      (!all.length ? 'Your first lessons will appear here as soon as the Studio Desk sends them.'
        : todo.length ? 'You have ' + todo.length + ' thing' + (todo.length === 1 ? '' : 's') + ' to do. Start with the first one below and go at your own pace.'
        : 'Everything sent to you is done. Well done.') + '</p></div>' +
      '<svg class="sl-ring" viewBox="0 0 92 92" role="img" aria-label="' + pct + '% of your work is done"><circle cx="46" cy="46" r="' + R + '" fill="none" stroke="rgba(255,255,255,.2)" stroke-width="8"/>' +
      '<circle class="v" cx="46" cy="46" r="' + R + '" fill="none" stroke="#F5C842" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + C + '" stroke-dashoffset="' + C + '" transform="rotate(-90 46 46)"' + (pct ? '' : ' opacity="0"') + '/>' +
      '<text x="46" y="53" text-anchor="middle">' + pct + '%</text></svg></div>' +
      '<div class="sl-two"><div class="sl-box"><h3>What to do next</h3><p class="sl-sub">Work with a deadline comes first.</p>' +
      (todo.length ? todo.slice(0, 8).map(function (i) {
        return '<button type="button" class="sl-row" data-v="' + i.view + '"><i class="k fas ' + i.icon + '" aria-hidden="true"></i><div class="m"><b>' + esc(i.x.title || i.what) + '</b><span>' + esc(i.subject + ' · ' + i.what) +
          (i.due ? ' · <span class="' + (i.state.k === 'overdue' ? 'late' : '') + '">' + (i.state.k === 'overdue' ? 'Was due ' : 'Due ') + esc(when(i.due)) + '</span>' : '') + (i.state.k === 'corrections' ? ' · Corrections to do' : '') + '</span></div><i class="fas fa-chevron-right" aria-hidden="true" style="color:#9db3ae"></i></button>';
      }).join('') + (todo.length > 8 ? '<div class="sl-empty">And ' + (todo.length - 8) + ' more in your classroom, homework and exams.</div>' : '') : '<div class="sl-empty">Nothing waiting for you right now.</div>') + '</div>' +
      '<div class="sl-box"><h3>My subjects</h3><p class="sl-sub">How much of each subject you have finished.</p>' +
      (rows.length ? rows.map(function (r) {
        var d = r.items.filter(function (i) { return i.done; }).length, n = r.items.length;
        return '<div class="sl-row"><div class="m"><b>' + esc(r.name) + '</b><span>' + (r.failed ? 'Could not load. Try again later.' : n ? d + ' of ' + n + ' done' : 'Nothing sent yet') + '</span><div class="sl-bar"><i data-w="' + (n ? Math.round(d / n * 100) : 0) + '" style="width:0"></i></div></div></div>';
      }).join('') : '<div class="sl-empty">No subjects yet. The Studio Desk adds them.</div>') + '</div></div></div>';
    host.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { o.open(b.dataset.v); }; });
    setTimeout(function () {
      var v = host.querySelector('.sl-ring .v'); if (v) v.style.strokeDashoffset = C * (1 - pct / 100);
      host.querySelectorAll('[data-w]').forEach(function (i) { i.style.width = i.dataset.w + '%'; });
    }, 60);
  }

  /* ---------- ask for a tutor ---------- */
  function mountRequest(host, o) {
    style();
    var s = o.student, mine = o.role !== 'parent', subjects = lmzSubjectKeys(s.subjects), child = String(s.name || 'your child').split(' ')[0];
    var tutors = {}, m = s.subjectTutors || {};
    Object.keys(m).forEach(function (k) { if (m[k] && m[k].tutorId) (tutors[m[k].tutorName || 'Tutor'] = tutors[m[k].tutorName || 'Tutor'] || []).push(lmzSubjectLabel(k)); });
    host.innerHTML = '<div class="sl">' + (Object.keys(tutors).length ? '<div class="sl-box"><h3>' + (mine ? 'My tutors' : esc(child) + '’s tutors') + '</h3>' + Object.keys(tutors).map(function (n) {
      return '<div class="sl-row"><i class="k fas fa-chalkboard-user" aria-hidden="true"></i><div class="m"><b>' + esc(n) + '</b><span>' + esc(tutors[n].join(', ')) + '</span></div></div>';
    }).join('') + '</div>' : '') +
      '<div class="sl-box"><h3>Ask for a tutor</h3><p class="sl-sub">' + (mine ? 'You learn on your own, and that is fine. If a subject gets hard, ask for a tutor and the Studio Desk will find you one.' : esc(child) + ' learns on their own. If a subject gets hard, ask for a tutor here and the Studio Desk will find one.') + '</p><div data-form></div></div>' +
      '<div class="sl-box"><h3>Requests</h3><div data-list><div class="sl-empty">Loading…</div></div></div></div>';
    var form = host.querySelector('[data-form]'), list = host.querySelector('[data-list]');
    async function load() {
      var rows;
      try {
        var snap = await db.collection('selfledRequests').where('studentId', '==', s.id).get();
        rows = snap.docs.map(function (d) { return d.data(); }).sort(function (a, b) { return (date(b.createdAt) || 0) - (date(a.createdAt) || 0); });
      } catch (e) { list.innerHTML = '<div class="sl-empty">Could not load the requests. Check your connection and try again.</div>'; rows = []; }
      if (rows.length) list.innerHTML = rows.map(function (r) {
        return '<div class="sl-row"><div class="m"><b>' + esc((r.subjectNames || []).join(', ') || 'All subjects') + '</b><span>' + esc(when(r.createdAt)) + (r.note ? ' · ' + esc(r.note) : '') + '</span>' + (r.adminNote ? '<div style="font-size:.84rem;margin-top:.25rem"><b style="display:inline">Studio Desk:</b> ' + esc(r.adminNote) + '</div>' : '') + '</div>' +
          '<em class="sl-pill ' + (r.status === 'Approved' ? 'ok' : r.status === 'Declined' ? 'no' : '') + '" style="font-style:normal">' + (r.status === 'Approved' ? 'Tutor assigned' : r.status === 'Declined' ? 'Not yet' : 'Waiting') + '</em></div>';
      }).join(''); else if (!/Could not/.test(list.textContent)) list.innerHTML = '<div class="sl-empty">No requests yet.</div>';
      if (rows.some(function (r) { return r.status === 'Pending'; })) { form.innerHTML = '<div class="sl-empty">Your request is with the Studio Desk. You will get a notification when they answer.</div>'; return; }
      form.innerHTML = '<span class="sl-lab">Which subjects?</span><div class="sl-checks">' + (subjects.length ? subjects.map(function (k) { return '<label><input type="checkbox" value="' + esc(k) + '"> ' + esc(lmzSubjectLabel(k)) + '</label>'; }).join('') : '<span class="sl-empty">No subjects yet.</span>') + '</div>' +
        '<label class="sl-lab">What is hard at the moment? (optional)<textarea rows="3" maxlength="1000" style="margin-top:.4rem;font-weight:500"></textarea></label><button type="button" class="sl-btn">Ask for a tutor</button><div class="sl-msg" role="status"></div>';
      form.querySelector('button').onclick = async function () {
        var btn = this, msg = form.querySelector('.sl-msg'), ids = Array.prototype.map.call(form.querySelectorAll('input:checked'), function (c) { return c.value; });
        if (!ids.length) { msg.textContent = 'Tick at least one subject.'; return; }
        btn.disabled = true; msg.textContent = '';
        try {
          await db.collection('selfledRequests').add({ studentId: s.id, studentName: s.name || '', keyStage: s.keyStage || '', year: s.year || null,
            subjects: ids, subjectNames: ids.map(lmzSubjectLabel), note: form.querySelector('textarea').value.trim(),
            askedBy: mine ? 'student' : 'parent', askedById: o.uid, askedByName: o.name || '', status: 'Pending', createdAt: firebase.firestore.FieldValue.serverTimestamp() });
          load();
        } catch (e) { btn.disabled = false; msg.textContent = 'Could not send your request. Check your connection and try again.'; console.warn(e); }
      };
    }
    load();
    return { reload: load };
  }

  g.SelfLed = { mountHome: mountHome, mountRequest: mountRequest };
})(window);
