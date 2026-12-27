/* =========================================================
   WORK UI (core + staff + student) — Paisley Studio
   ========================================================= */
(function (global) {
  'use strict';

  var U = global.ClassroomUI && global.ClassroomUI.util;
  if (!U) { console.error('work-helpers.js needs classroom-helpers.js loaded first.'); return; }
  var esc = U.esc;
  var FV = function () { return firebase.firestore.FieldValue; };

  function injectStyle() {
    U.injectStyle();
    if (document.getElementById('wk-style')) return;
    var st = document.createElement('style');
    st.id = 'wk-style';
    st.textContent = [
      '.cr-badge.b-confirmed{background:rgba(46,184,114,.12);color:#1d8b57}',
      '.cr-badge.b-pending{background:rgba(232,163,61,.14);color:#96690f}',
      '.cr-badge.b-declined{background:rgba(231,76,60,.1);color:#b8362a}',
      '.cr-badge.b-plain{background:var(--sage,#E5F2EF);color:var(--brand-deep,#245F5A)}',
      '.cr-badge.b-grant{background:rgba(155,89,182,.12);color:#7c3f96}',
      '.cr-badge.b-resub{background:#E6ECFF;color:#243b73;border:1px solid #6C8EE8;font-weight:800}',
      '.cr-badge.b-new{background:#FFF1D6;color:#8a5a00;border:1px solid #E8A33D;font-weight:800}',
      '.wk-bubble{display:inline-flex;align-items:center;gap:.25rem;background:#E74C3C;color:#fff;font-size:.68rem;font-weight:800;border-radius:99px;padding:.1rem .55rem;margin-left:.5rem;vertical-align:middle}',
      '.wk-bubble.resub{background:#4a6fd6}',
      '.wk-grp td{background:var(--sage,#E5F2EF);font-size:.74rem;font-weight:800;letter-spacing:.02em;color:var(--brand-deep,#245F5A);padding:.4rem .7rem!important}',
      '.wk-grp.r0 td{background:#E6ECFF;color:#243b73}.wk-grp.r1 td{background:#FFF1D6;color:#8a5a00}',
      '.wk-chips{display:flex;gap:.35rem;flex-wrap:wrap;align-items:center}',
      '.wk-sec{border-radius:14px;padding:1rem 1.1rem;margin:0 0 .9rem;border:1.5px solid var(--line,#D8E6E2)}',
      '.wk-sec h4{margin:0 0 .55rem;font-size:.78rem;text-transform:uppercase;letter-spacing:.05em;display:flex;align-items:center;gap:.45rem}',
      '.wk-sec.mine{background:#F4F8FF;border-color:#C9DBF5}.wk-sec.mine h4{color:#2F5FA8}',
      '.wk-sec.graded{background:#EEFAF3;border-color:#2EB872;border-width:2px}.wk-sec.graded h4{color:#1d8b57}',
      '.wk-sec.corr{background:#FFF6E8;border-color:#E8A33D;border-width:2px}.wk-sec.corr h4{color:#96690f}',
      '.wk-sec.wait{background:#FAFAF6;border-style:dashed}.wk-sec.wait h4{color:#6b6b5a}',
      '.wk-score{font-size:1.9rem;font-weight:800;color:#1d8b57;line-height:1.1}',
      '.wk-fb{background:#fff;border-radius:10px;padding:.7rem .85rem;font-size:.88rem;white-space:pre-wrap;margin:.6rem 0;border:1px solid rgba(46,184,114,.3)}',
      '.wk-dl{display:inline-flex;align-items:center;gap:.45rem;background:#2EB872;color:#fff!important;font-weight:800;border-radius:10px;padding:.6rem 1rem;text-decoration:none;font-size:.88rem}',
      '.wk-dl.alt{background:#2F5FA8}.wk-dl.warn{background:#E8A33D}',
      '.cr-btn.wk-gbtn{background:#2EB872;color:#fff;border-color:#2EB872}',
      '.wk-chip{font-size:.7rem;font-weight:700;color:var(--muted,#5A6E6A);background:var(--paper,#F1F9F7);border-radius:99px;padding:.15rem .55rem;display:inline-flex;gap:.3rem;align-items:center}',
      '.wk-ic{width:2rem;text-align:center;color:var(--brand-deep,#245F5A)}',
      '.wk-drop{border:2px dashed var(--line,rgba(38,51,49,.25));border-radius:14px;padding:1.2rem;text-align:center;color:var(--muted,#5A6E6A);cursor:pointer;background:var(--paper,#F1F9F7);transition:border-color .15s}',
      '.wk-drop:hover,.wk-drop.over{border-color:var(--brand,#55BFB3)}',
      '.wk-drop b{color:var(--brand-deep,#245F5A)}',
      '.wk-pick{max-height:200px;overflow:auto;border:1.5px solid var(--line,rgba(38,51,49,.1));border-radius:10px;padding:.3rem}',
      '.wk-pick label{display:flex;gap:.5rem;align-items:center;padding:.3rem .4rem;font-size:.84rem;cursor:pointer;border-radius:8px}',
      '.wk-pick label:hover{background:var(--paper,#F1F9F7)}',
      '.wk-q{border:1px solid var(--line,rgba(38,51,49,.1));border-radius:12px;padding:.7rem;margin-bottom:.6rem;background:var(--paper,#F1F9F7)}',
      '.wk-radio{display:flex;gap:1rem;flex-wrap:wrap;font-size:.86rem}',
      '.wk-radio label{display:inline-flex;gap:.4rem;align-items:center;cursor:pointer;text-transform:none;letter-spacing:0;font-weight:600;color:inherit}',
      '.wk-tbl td .cr-btn{margin-right:.25rem}',
      '.cr-btn.wk-del{border-color:var(--error,#E74C3C);color:var(--error,#E74C3C);background:var(--surface,#fff);flex-shrink:0;white-space:nowrap}',
      '.cr-btn.wk-del:hover{background:var(--error,#E74C3C);border-color:var(--error,#E74C3C);color:#fff}',
      '.wk-box{background:var(--sage,#E5F2EF);border-radius:12px;padding:.8rem 1rem;font-size:.84rem;margin-bottom:.9rem;white-space:pre-wrap}',
      '.wk-mono{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.76rem}',
      '.wk-btn-row{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.7rem}',
      '.wk-pill-window{display:inline-flex;align-items:center;gap:.35rem;font-size:.7rem;font-weight:800;padding:.2rem .6rem;border-radius:99px;letter-spacing:.03em}',
      '.wk-pill-window.open{background:rgba(46,184,114,.14);color:#1d8b57}',
      '.wk-pill-window.closed{background:rgba(90,110,106,.14);color:#4b5e5a}',
      '.wk-pill-window.auto{background:rgba(74,144,217,.14);color:#2b6cad}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function pill(cls, text, icon) {
    return '<span class="cr-badge ' + cls + '">' + (icon ? '<i class="fas ' + icon + '" style="margin-right:.3rem"></i>' : '') + esc(text) + '</span>';
  }
  function collName(kind) { return kind === 'exam' ? 'exams' : (kind === 'lesson' ? 'lessons' : 'assignments'); }
  function subName(kind) { return kind === 'exam' ? 'attempts' : 'submissions'; }
  function coll(cid, tid, kind) { return U.clsRef(cid).collection('topics').doc(tid).collection(collName(kind)); }
  function flatExamsRef(cid) { return U.clsRef(cid).collection('exams'); }
  function flatExamRef(cid, eid) { return flatExamsRef(cid).doc(eid); }
  function flatExamSubmissionsRef(cid, eid) { return flatExamRef(cid, eid).collection('submissions'); }
  function dueOf(item, kind) { return U.toDate(kind === 'exam' ? item.examDate : item.dueAt); }
  function fmtScore(s) {
    if (!s) return '';
    if (s.grade != null && s.maxScore != null) return s.grade + '/' + s.maxScore;
    return s.grade != null ? String(s.grade) : '';
  }

  function windowState(exam) {
    var now = Date.now();
    var examDate = exam.examDate ? U.toDate(exam.examDate) : null;
    var deadline = exam.submissionDeadline ? U.toDate(exam.submissionDeadline) : null;
    if (exam.submissionsOpen === true) return { mode: 'manual-open', label: 'Submissions open', cls: 'open' };
    if (examDate && deadline && now >= examDate.getTime() && now <= deadline.getTime()) {
      return { mode: 'auto-open', label: 'Submissions open (auto)', cls: 'auto' };
    }
    if (examDate && now < examDate.getTime()) return { mode: 'not-started', label: 'Not open yet', cls: 'closed' };
    return { mode: 'closed', label: 'Submissions closed', cls: 'closed' };
  }
  function isWindowOpen(exam) {
    var w = windowState(exam);
    return w.mode === 'manual-open' || w.mode === 'auto-open';
  }

  function subRound(sub) {
    var h = sub && Array.isArray(sub.history) ? sub.history : [];
    var resub = !!sub && sub.status === 'Submitted' && (h.length > 0 || !!sub.gradedAt);
    return { resub: resub, round: h.length ? h.length + 1 : (resub ? 2 : 1), history: h };
  }
  /* Open again because staff pressed Renew (not sent back for corrections): status Corrections
     with a renewedAt newer than the last marking. */
  function renewedOpen(sub) {
    if (!sub || sub.status !== 'Corrections' || !sub.renewedAt) return false;
    var r = U.toDate(sub.renewedAt), g = sub.gradedAt ? U.toDate(sub.gradedAt) : null;
    return !g || !r || r.getTime() >= g.getTime();
  }

  /* Renew: every marked hand-in of this homework or classwork opens again, so students hand in
     the next part (e.g. "do questions 6-10 now"). The earlier upload, mark and feedback go into
     the hand-in's history, so nothing is lost; the student and parents get a notice. */
  async function renewItem(it, user, done) {
    if (!it || it.kind === 'exam' || it.flat) return;
    injectStyle();
    var ref = coll(it.cid, it.tid, it.isClasswork ? 'lesson' : 'assignment').doc(it.id).collection('submissions');
    var m = U.openModal({ title: 'Renew — ' + (it.title || 'work') });
    m.body.innerHTML = '<div class="cr-empty">Loading…</div>';
    var snap;
    try { snap = await ref.get(); } catch (e) { m.body.innerHTML = '<div class="cr-empty">Could not load the hand-ins: ' + esc(e.message || e) + '</div>'; return; }
    var marked = [], waiting = 0;
    snap.docs.forEach(function (d) {
      var s = d.data() || {};
      if (s.handIn === 'physical') return;
      if (s.status === 'Graded') marked.push(d);
      else if (s.status === 'Submitted') waiting++;
    });
    var close = '<button type="button" class="cr-btn" data-a="x">Cancel</button>';
    if (!marked.length) {
      m.body.innerHTML = '<div class="cr-note">There is no marked work to open again yet.' + (waiting ? ' ' + waiting + ' hand-in' + (waiting === 1 ? ' is' : 's are') + ' not marked yet; those students can still replace their upload.' : '') + ' Students who have not handed in can still hand in.</div>';
      m.foot.innerHTML = close.replace('Cancel', 'Close');
      m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(); };
      return;
    }
    m.body.innerHTML = '<div class="cr-note" style="margin-bottom:.7rem">Opens hand-ins again for <b>' + marked.length + ' student' + (marked.length === 1 ? '' : 's') + '</b> whose work is marked, so they can hand in the next part. Their earlier work, mark and feedback stay in their history. Each student and their parents get a notice.' +
      (waiting ? '<br>' + waiting + ' hand-in' + (waiting === 1 ? ' is' : 's are') + ' not marked yet. Mark ' + (waiting === 1 ? 'it' : 'them') + ' first, or the student can simply replace the upload.' : '') + '</div>' +
      '<div class="cr-field"><label>What should they hand in now? (optional)</label><textarea id="wkRenewNote" rows="3" style="width:100%;box-sizing:border-box" maxlength="500" placeholder="For example: now do questions 6 to 10"></textarea></div>';
    m.foot.innerHTML = '<span class="cr-err" id="wkRenewErr"></span>' + close + '<button type="button" class="cr-btn primary" data-a="go"><i class="fas fa-rotate-right"></i> Renew</button>';
    m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(); };
    m.foot.querySelector('[data-a="go"]').onclick = async function () {
      var btn = this; btn.disabled = true;
      var note = m.body.querySelector('#wkRenewNote').value.trim();
      var F = firebase.firestore.FieldValue, now = Date.now();
      try {
        for (var i = 0; i < marked.length; i += 400) {
          var batch = db.batch();
          marked.slice(i, i + 400).forEach(function (d) {
            var s = d.data() || {}, hist = Array.isArray(s.history) ? s.history : [];
            var sMs = s.submittedAt ? (U.toDate(s.submittedAt) || { getTime: function () { return 0; } }).getTime() : 0;
            batch.update(d.ref, {
              status: 'Corrections', grade: null, maxScore: null,
              renewedAt: F.serverTimestamp(), renewedBy: user.uid, renewedByName: user.name || user.displayName || '', renewNote: note,
              history: F.arrayUnion({
                round: hist.length + 1, outcome: 'Renewed',
                studentFileUrl: s.fileUrl || '', studentFileName: s.fileName || '', studentText: s.textAnswer || '', submittedAtMs: sMs,
                markedFileUrl: s.gradedFileUrl || '', markedFileName: s.gradedFileName || '',
                feedback: s.feedback || '', grade: s.grade != null ? s.grade : null, maxScore: s.maxScore != null ? s.maxScore : null,
                gradedByName: s.gradedByName || '', note: note, at: now
              })
            });
          });
          await batch.commit();
        }
        m.close();
        if (typeof done === 'function') done(marked.length);
      } catch (e) {
        m.foot.querySelector('#wkRenewErr').textContent = 'Could not renew: ' + (e.message || e);
        btn.disabled = false;
      }
    };
  }
  // hardCopy: the student hands in on paper (students use item._hardCopy, set by loadStudentWork).
  function workState(item, sub, kind, hardCopy) {
    var now = Date.now();
    if (sub && sub.status === 'Graded') return { k: 'graded', cls: 'b-confirmed', icon: 'fa-circle-check', text: 'Graded: ' + (fmtScore(sub) || 'done') };
    if (renewedOpen(sub)) return { k: 'corrections', renewed: true, cls: 'b-pending', icon: 'fa-rotate-right', text: 'Open again \u2013 hand in the next part' };
    if (sub && sub.status === 'Corrections') return { k: 'corrections', cls: 'b-declined', icon: 'fa-rotate-left', text: 'Corrections sent \u2013 with student' };
    if (sub && sub.status === 'Suspended') return { k: 'suspended', cls: 'b-declined', icon: 'fa-ban', text: 'Suspended' };
    if (sub && sub.status === 'In progress') return { k: 'progress', cls: 'b-pending', icon: 'fa-hourglass-half', text: 'In progress' };
    if (sub && sub.handIn === 'physical' && sub.status === 'Submitted') return { k: 'submitted', resub: false, round: 1, cls: 'b-new', icon: 'fa-school', text: 'Physical hand-in received \u2013 awaiting grading' };
    if (sub) {
      var ri = subRound(sub);
      if (ri.resub) return { k: 'submitted', resub: true, round: ri.round, cls: 'b-resub', icon: 'fa-rotate', text: 'Resubmitted \u2013 Attempt ' + ri.round + ' \u2013 awaiting grading' };
      return { k: 'submitted', resub: false, round: 1, cls: 'b-new', icon: 'fa-inbox', text: 'New hand-in \u2013 awaiting grading' };
    }
    if (hardCopy === undefined ? item && item._hardCopy : hardCopy) return { k: 'paper', cls: 'b-plain', icon: 'fa-school', text: 'Physical hand-in' };
    var due = dueOf(item, kind);
    if (due && due.getTime() < now) return { k: 'overdue', cls: 'b-declined', icon: 'fa-triangle-exclamation', text: 'Overdue' };
    return { k: 'pending', cls: 'b-plain', icon: 'fa-circle', text: 'Not submitted' };
  }

  async function loadEnrolled(cls) {
    var snap = await db.collection('students').where('keyStage', '==', cls.keyStage).get();
    var want = lmzSubjectKey(cls.subjectId);
    return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).filter(function (s) {
      if (String(s.status || '').toLowerCase() === 'pending') return false;
      var subs = lmzSubjectKeys(s.subjects);
      if (subs.indexOf(want) === -1) return false;
      if (U.studentBoardFor(s, cls.subjectId) !== U.boardOf(cls)) return false;
      return !(s.year != null && cls.year != null && Number(s.year) !== Number(cls.year));
    }).sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
  }

  async function loadClassHomework(cid, topics, tutorOnly) {
    var items = [];
    
    var parts = await Promise.all(topics.map(function (t) {
      var q = coll(cid, t.id, 'assignment');
      if (tutorOnly) q = q.where('audiences.tutors', '==', true);
      return q.get().then(function (snap) {
        return snap.docs.map(function (d) { return Object.assign({ id: d.id, tid: t.id, cid: cid, kind: 'assignment' }, d.data()); });
      });
    }));
    parts.forEach(function (p) { items = items.concat(p); });

    var lParts = await Promise.all(topics.map(function (t) {
      var q = coll(cid, t.id, 'lesson');
      if (tutorOnly) q = q.where('audiences.tutors', '==', true);
      else q = q.where('status', '==', 'published');
      
      return q.get().then(function (snap) {
        return snap.docs.map(function (d) { 
          return Object.assign({ id: d.id, tid: t.id, cid: cid, kind: 'lesson', isClasswork: true }, d.data()); 
        });
      });
    }));
    lParts.forEach(function (p) { items = items.concat(p); });

    var subs = {};
    await Promise.all(items.map(function (it) {
      return coll(cid, it.tid, it.kind).doc(it.id).collection('submissions').get().then(function (snap) {
        var m = {}; snap.docs.forEach(function (d) { m[d.id] = Object.assign({ id: d.id }, d.data()); });
        subs[it.id] = m;
      }).catch(function () { subs[it.id] = {}; });
    }));

    return { items: items, subs: subs };
  }

  async function loadFlatExams(cid, tutorOnly) {
    var fq = flatExamsRef(cid);
    if (tutorOnly) fq = fq.where('audiences.tutors', '==', true);
    var snap = await fq.get();
    var items = snap.docs.map(function (d) { return Object.assign({ id: d.id, cid: cid, flat: true }, d.data()); });
    items.sort(function (a, b) {
      var da = (a.examDate && U.toDate(a.examDate)) || (a.createdAt && U.toDate(a.createdAt)) || 0;
      var db2 = (b.examDate && U.toDate(b.examDate)) || (b.createdAt && U.toDate(b.createdAt)) || 0;
      return db2 - da;
    });
    var subs = {};
    await Promise.all(items.map(function (it) {
      return flatExamSubmissionsRef(cid, it.id).get().then(function (s) {
        var m = {}; s.docs.forEach(function (d) { m[d.id] = Object.assign({ id: d.id }, d.data()); });
        subs[it.id] = m;
      }).catch(function () { subs[it.id] = {}; });
    }));
    return { items: items, subs: subs };
  }

  var AUD_LABEL = { online: 'Online', remote: 'Remote', tuition: 'Tuition', selfled: 'Self-led', tutors: 'Tutors' };
  function studentAud(s) { var t = s && s.studentType; return /^(remote|tuition|selfled)$/.test(t || '') ? t : 'online'; }
  function effAudiences(it) { return it && it.audiences && typeof it.audiences === 'object' ? it.audiences : { online: true, remote: false, tuition: false, tutors: true }; }
  function studentSees(s, it) {
    if (Array.isArray(it.releasedTo) && it.releasedTo.indexOf(s.id) !== -1) return true;
    if ((it.kind === 'exam' || it.flat) && typeof lmzIsGcse === 'function' && lmzIsGcse(s)) return false;   /* GCSE: no class-wide exams */
    return effAudiences(it)[studentAud(s)] === true && !lmzWorkPredatesStudent(s, it, s.id);
  }
  function audChips(it) {
    var a = effAudiences(it);
    return Object.keys(AUD_LABEL).map(function (k) {
      return '<span class="wk-chip" style="' + (a[k] ? 'background:rgba(46,184,114,.14);color:#1d8b57' : 'opacity:.5') + '" title="' + (a[k] ? 'Posted to ' : 'Not posted to ') + AUD_LABEL[k] + '">' + AUD_LABEL[k] + '</span>';
    }).join('');
  }
  function audienceOf(item, enrolled) {
    if (item.recipients && item.recipients.length) {
      var byId = {}; enrolled.forEach(function (s) { byId[s.id] = s; });
      return item.recipients.map(function (id) { return byId[id] || { id: id, name: 'Student' }; }).filter(function (s) { return !s.status || studentSees(s, item); });
    }
    return enrolled.filter(function (s) { return studentSees(s, item); });
  }

  function uploadTo(path, file, contentType, onProgress) {
    var ref = firebase.storage().ref(path);
    var task = ref.put(file, { contentType: contentType || file.type });
    return new Promise(function (resolve, reject) {
      task.on('state_changed', function (s) { if (onProgress) onProgress(Math.round(s.bytesTransferred / s.totalBytes * 100)); },
        function (err) { reject(new Error(err.code === 'storage/unauthorized' ? 'You do not have permission to upload here.' : 'Upload failed. Check your connection and try again.')); },
        function () { ref.getDownloadURL().then(function (url) { resolve({ url: url, path: path, name: file.name }); }).catch(reject); });
    });
  }
  function cleanName(n) { return Date.now() + '_' + String(n).replace(/[^a-zA-Z0-9._-]/g, '_'); }
  /* Student hand-ins: any document, photo, spreadsheet or slide deck the marking screen can open
     (ink-grader.js + file-convert.js). Keep in step with studentWorkFileOk() in storage.rules. */
  var HANDIN_ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif,.tif,.tiff,.avif,.doc,.docx,.odt,.rtf,.txt,.md,.xls,.xlsx,.xlsm,.ods,.csv,.ppt,.pptx,.odp,application/pdf,image/*';
  var HANDIN_TYPES = {
    pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp',
    heic: 'image/heic', heif: 'image/heif', tif: 'image/tiff', tiff: 'image/tiff', avif: 'image/avif',
    doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', odt: 'application/vnd.oasis.opendocument.text',
    rtf: 'application/rtf', txt: 'text/plain', md: 'text/plain', csv: 'text/csv',
    xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12', ods: 'application/vnd.oasis.opendocument.spreadsheet',
    ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', odp: 'application/vnd.oasis.opendocument.presentation'
  };
  /* The content type to store: from the file's extension, since browsers often give none
     (HEIC on Windows, CSV, ODF) or a generic one. null = not a file we accept. */
  function handInType(file) {
    var m = /\.([a-z0-9]+)$/i.exec(String(file && file.name || '')), e = m ? m[1].toLowerCase() : '';
    if (HANDIN_TYPES[e]) return HANDIN_TYPES[e];
    var t = String(file && file.type || '').toLowerCase();
    return /^image\/(jpeg|png|webp|gif|bmp|heic|heif|tiff|avif)$/.test(t) || t === 'application/pdf' ? t : null;
  }

  function pad(n) { return U.pad2(n); }
  function dtParts(d) { return d ? { date: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), time: pad(d.getHours()) + ':' + pad(d.getMinutes()) } : { date: '', time: '17:00' }; }
  function tsFromLocal(dateStr, timeStr) {
    if (!dateStr || !timeStr) return null;
    var d = new Date(dateStr + 'T' + timeStr);
    if (isNaN(d.getTime())) return null;
    return firebase.firestore.Timestamp.fromDate(d);
  }

  /* Every paper of an exam: papers[] (an exam can have several), else the older single examPdf* fields. */
  function examPapersOf(it) {
    it = it || {};
    var list = (Array.isArray(it.papers) ? it.papers : []).filter(function (p) { return p && /^https?:/i.test(String(p.url || '')); });
    if (list.length) return list.map(function (p) { return { url: p.url, name: p.name || 'Exam paper.pdf', path: p.path || '' }; });
    return it.examPdfUrl ? [{ url: it.examPdfUrl, name: it.examPdfName || 'exam.pdf', path: it.examPdfPath || '' }] : [];
  }
  function examPaperLinks(it) {
    return examPapersOf(it).map(function (p) { return '<a class="cr-btn sm" href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-file-pdf"></i> ' + esc(p.name) + '</a>'; }).join(' ');
  }

  function attLinksHtml(it) {
    it = it || {};
    var list = Array.isArray(it.attachments) ? it.attachments.slice() : [];
    if (!list.length && it.attachedPdfUrl) list.push({ name: it.attachedPdfName || 'Attached PDF', url: it.attachedPdfUrl });
    var h = '';
    list.forEach(function (a) {
      if (!a || !/^https?:\/\//i.test(String(a.url || ''))) return;
      h += '<a class="cr-btn sm" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-paperclip"></i> ' + esc(a.name || 'Attachment') + '</a> ';
    });
    (Array.isArray(it.links) ? it.links : []).forEach(function (l) {
      if (!l || !/^https?:\/\//i.test(String(l.url || ''))) return;
      h += '<a class="cr-btn sm" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-link"></i> ' + esc(l.label || l.url) + '</a> ';
    });
    return h;
  }

  function openPostAssignment(o) {
    injectStyle();
    var cls = o.cls, topics = o.topics, user = o.user, ex = o.existing || null;
    var aid = ex ? ex.id : U.clsRef(cls.id).collection('topics').doc().id;
    var uploaded = null, busy = false;
    var due = ex ? dueOf(ex, 'assignment') : null, dp = dtParts(due);
    var topicId0 = ex ? ex.tid : (o.topicId || (topics[0] && topics[0].id) || '');

    var m = U.openModal({ title: ex ? 'Edit assignment' : 'Prepare assignment \u2014 ' + U.displayName(cls) + ' Year ' + cls.year, wide: true,
      beforeClose: function () { if (busy) { alert('An upload is still in progress.'); return false; } return true; } });
    
    m.body.innerHTML =
      '<div class="cr-row2"><div class="cr-field"><label>Title</label><input type="text" id="wkTitle" maxlength="200" value="' + esc(ex ? ex.title : (o.lessonTitle ? 'Homework: ' + o.lessonTitle : '')) + '"></div>' +
      '<div class="cr-field"><label>Topic</label><select id="wkTopic"' + (ex ? ' disabled' : '') + '>' + topics.map(function (t) {
        return '<option value="' + esc(t.id) + '"' + (t.id === topicId0 ? ' selected' : '') + '>' + esc(t.title) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="cr-field"><label>Description / instructions</label><textarea id="wkDesc" rows="4" style="width:100%">' + esc(ex ? ex.description : '') + '</textarea></div>' +
      '<div class="cr-field"><label>Deadline <span class="cr-note" style="font-weight:600">(optional)</span></label><div class="cr-actions"><input type="date" id="wkDate" value="' + dp.date + '"><input type="time" id="wkTime" value="' + dp.time + '"></div></div>' +
      '<div class="cr-field"><label>Attachments <span class="cr-note" style="font-weight:600">(add as many files as you need)</span></label><div id="wkAttList"></div><div id="wkAttPend"></div>' +
      '<button type="button" class="cr-btn sm" data-a="pdf"><i class="fas fa-upload"></i> Add files</button>' +
      '<input type="file" id="wkPdfIn" multiple style="display:none"></div>' +
      '<div class="cr-field"><label>Links <span class="cr-note" style="font-weight:600">(add as many as you need)</span></label><div id="wkLinkList"></div><button type="button" class="cr-btn sm" data-a="addlink"><i class="fas fa-plus"></i> Add link</button></div>' +
      '<div class="cr-field" id="wkTools"></div>' +
      '<div class="cr-field" id="wkTutorPad"></div>' +
      '<div class="cr-note" style="margin-top:.6rem; background:var(--sage); padding:.6rem .8rem; border-radius:8px;">Nothing is visible to anyone yet. After saving, open <strong>Publish</strong> to send it to Tutors or Students.</div>';
      
    m.foot.innerHTML = '<span class="cr-err" id="wkErr"></span><button type="button" class="cr-btn" data-a="cancel">Cancel</button>' +
      '<button type="button" class="cr-btn primary" data-a="save"><i class="fas fa-paper-plane"></i> ' + (ex ? 'Save changes' : 'Save assignment') + '</button>';
    var errEl = m.foot.querySelector('#wkErr');
    var toolsHost = m.body.querySelector('#wkTools');
    var toolsUi = global.WorkTools ? global.WorkTools.toolsField(toolsHost, { tools: ex && ex.tools, subjectId: cls.subjectId, subjectName: U.displayName(cls), isNew: !ex, title: ex ? ex.title : '' }) : null;
    if (!toolsUi && toolsHost) toolsHost.remove();
    var tutorPad = null, tutorPadHost = m.body.querySelector('#wkTutorPad');
    if (global.ResourcesUI && global.ResourcesUI.canPad && global.ResourcesUI.canPad()) {
      tutorPad = global.ResourcesUI.tutorPad(tutorPadHost, { cls: cls, workType: 'homework', sourceId: aid, getTopic: function () { var s = m.body.querySelector('#wkTopic'); return s && s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : ''; } });
      m.body.querySelector('#wkTopic').addEventListener('change', function () { if (tutorPad) tutorPad.retag(); });
    } else if (tutorPadHost) { tutorPadHost.remove(); }

    var fileIn = m.body.querySelector('#wkPdfIn');
    var atts = ex ? (Array.isArray(ex.attachments) ? ex.attachments.map(function (a) { return Object.assign({}, a); })
      : (ex.attachedPdfUrl ? [{ name: ex.attachedPdfName || 'Attached PDF', url: ex.attachedPdfUrl, storagePath: ex.attachedPdfPath || '', type: 'application/pdf' }] : [])) : [];
    var links = ex && Array.isArray(ex.links) ? ex.links.map(function (l) { return Object.assign({}, l); }) : [];
    var removedPaths = [], pendingUploads = 0;
    function drawAtts() {
      var box = m.body.querySelector('#wkAttList');
      box.innerHTML = atts.map(function (a, i) {
        return '<div class="cr-res"><i class="fas fa-paperclip"></i><span class="nm">' + esc(a.name) + '</span>' +
          '<button type="button" class="cr-btn sm danger" data-rm="' + i + '">Remove</button></div>';
      }).join('');
      box.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () {
        var gone = atts.splice(Number(b.getAttribute('data-rm')), 1)[0];
        if (gone && gone.storagePath) removedPaths.push(gone.storagePath);
        drawAtts();
      }; });
    }
    function drawLinks() {
      var box = m.body.querySelector('#wkLinkList');
      box.innerHTML = links.map(function (l, i) {
        return '<div class="cr-actions" style="margin-bottom:.4rem"><input type="text" data-l="label" data-i="' + i + '" placeholder="Label (optional)" value="' + esc(l.label || '') + '" style="flex:1">' +
          '<input type="text" data-l="url" data-i="' + i + '" placeholder="https://\u2026" value="' + esc(l.url || '') + '" style="flex:2">' +
          '<button type="button" class="cr-btn sm danger" data-rl="' + i + '">&times;</button></div>';
      }).join('');
      box.querySelectorAll('input').forEach(function (inp) { inp.oninput = function () { links[Number(inp.getAttribute('data-i'))][inp.getAttribute('data-l')] = inp.value; }; });
      box.querySelectorAll('[data-rl]').forEach(function (b) { b.onclick = function () { links.splice(Number(b.getAttribute('data-rl')), 1); drawLinks(); }; });
    }
    drawAtts(); drawLinks();
    m.body.querySelector('[data-a="addlink"]').onclick = function () { links.push({ label: '', url: '' }); drawLinks(); };
    m.body.querySelector('[data-a="pdf"]').onclick = function () { fileIn.click(); };
    fileIn.onchange = async function () {
      var picked = Array.prototype.slice.call(fileIn.files); fileIn.value = '';
      errEl.textContent = '';
      for (var k = 0; k < picked.length; k++) {
        var f = picked[k];
        if (f.size > 100 * 1024 * 1024) { errEl.textContent = f.name + ' is larger than 100 MB.'; continue; }
        var row = document.createElement('div'); row.className = 'cr-res';
        row.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span class="nm">' + esc(f.name) + '<small>Uploading\u2026</small></span>';
        m.body.querySelector('#wkAttPend').appendChild(row);
        pendingUploads++; busy = true;
        try {
          var path = 'classroom-files/' + cls.subjectId + '/' + cls.id + '/' + aid + '/' + cleanName(f.name);
          var up = await uploadTo(path, f, f.type || 'application/octet-stream');
          atts.push({ name: f.name, url: up.url, storagePath: up.path, size: f.size, type: f.type || '' });
        } catch (e) { errEl.textContent = f.name + ': ' + e.message; }
        pendingUploads--; busy = pendingUploads > 0; row.remove(); drawAtts();
      }
    };
    m.foot.querySelector('[data-a="cancel"]').onclick = function () { m.close(); };
    
    m.foot.querySelector('[data-a="save"]').onclick = async function () {
      var btn = this; errEl.textContent = '';
      if (busy) { errEl.textContent = 'Please wait for the upload to finish.'; return; }
      if (tutorPad && tutorPad.busy()) { errEl.textContent = 'Please wait for the tutor resource upload to finish.'; return; }
      var title = m.body.querySelector('#wkTitle').value.trim();
      var tid = m.body.querySelector('#wkTopic').value;
      var d = m.body.querySelector('#wkDate').value, t = m.body.querySelector('#wkTime').value;
      if (!title) { errEl.textContent = 'Please enter a title.'; return; }
      if (!tid) { errEl.textContent = 'Choose a topic.'; return; }
      var when = null;
      if (d || t) {
        if (!d || !t) { errEl.textContent = 'Set both a date and a time for the deadline, or leave both empty.'; return; }
        when = new Date(d + 'T' + t);
        if (isNaN(when.getTime())) { errEl.textContent = 'That deadline is not valid.'; return; }
        if (!ex && when.getTime() <= Date.now()) { errEl.textContent = 'The deadline must be in the future.'; return; }
      }
      
      var topic = topics.filter(function (x) { return x.id === tid; })[0];
      var data = {
        title: title, description: m.body.querySelector('#wkDesc').value.trim(),
        subjectId: cls.subjectId, subjectName: U.displayName(cls), keyStage: cls.keyStage, year: cls.year,
        topicId: tid, topicTitle: topic ? topic.title : '',
        recipients: [], audience: 'class',
        updatedAt: FV().serverTimestamp()
      };
      if (toolsUi) data.tools = toolsUi.value();
      if (when) data.dueAt = firebase.firestore.Timestamp.fromDate(when);
      
      var cleanLinks = [];
      for (var li = 0; li < links.length; li++) {
        var lu = String(links[li].url || '').trim(); if (!lu) continue;
        if (!/^https?:\/\//i.test(lu)) lu = 'https://' + lu;
        if (!/^https?:\/\/[^\s.]+\.[^\s]+/i.test(lu)) { errEl.textContent = 'One of the links is not a valid web address.'; return; }
        cleanLinks.push({ label: String(links[li].label || '').trim().slice(0, 120), url: lu });
      }
      data.attachments = atts.map(function (a) { return { name: a.name, url: a.url, storagePath: a.storagePath || '', size: a.size || 0, type: a.type || '' }; });
      data.links = cleanLinks;
      var firstAtt = atts.filter(function (a) { return /pdf/i.test(a.type || a.name); })[0] || atts[0];
      data.attachedPdfUrl = firstAtt ? firstAtt.url : ''; data.attachedPdfName = firstAtt ? firstAtt.name : ''; data.attachedPdfPath = firstAtt ? (firstAtt.storagePath || '') : '';
      if (!ex) {
        data.attachedPdfUrl = data.attachedPdfUrl || ''; data.attachedPdfName = data.attachedPdfName || '';
        data.reminderSent = false; data.graceNoticeSent = false; data.reportSent = false;
        data.tutorId = user.uid; data.tutorName = user.name || ''; data.createdBy = user.uid; data.createdAt = FV().serverTimestamp();
        data.status = 'Draft';
        data.audiences = { online: false, remote: false, tuition: false, tutors: false };
      }
      
      btn.disabled = true;
      try {
        await coll(cls.id, tid, 'assignment').doc(aid).set(data, { merge: true });
        if (tutorPad && tutorPad.canSync()) {
          try { await global.ResourcesUI.syncFromWork({ cls: cls, sourceId: aid, workType: 'homework', title: title, topicId: tid, topicTitle: topic ? topic.title : '', items: tutorPad.items(), uid: user.uid, name: user.name }); tutorPad.commit(); }
          catch (se) { console.warn('tutor resources sync:', se); }
        }
        removedPaths.forEach(function (rp) { try { firebase.storage().ref(rp).delete().catch(function () {}); } catch (e) {} });
        m.close(true);
        if (o.afterSave) await o.afterSave();
      } catch (e) {
        console.error('post assignment:', e);
        errEl.textContent = 'Could not save: ' + (e.code === 'permission-denied' ? 'you do not have permission.' : (e.message || e));
        btn.disabled = false;
      }
    };
  }

  function openCreateExam(o) {
    injectStyle();
    var cls = o.cls, user = o.user, ex = o.existing || null;
    var eid = ex ? ex.id : flatExamsRef(cls.id).doc().id;
    var papers = examPapersOf(ex), removedPapers = [];
    var uploaded = papers[0] || null;
    var busy = false;
    var examDateParts = dtParts(ex && ex.examDate ? U.toDate(ex.examDate) : null);
    var deadlineParts  = dtParts(ex && ex.submissionDeadline ? U.toDate(ex.submissionDeadline) : null);
    var type0 = (ex && ex.examType) || 'Midterm';
    var manualOpen0 = ex ? (ex.submissionsOpen === true) : false;

    var m = U.openModal({
      title: ex ? 'Edit exam' : 'Create exam \u2014 ' + U.displayName(cls) + ' Year ' + cls.year,
      wide: true,
      beforeClose: function () { if (busy) { alert('An upload is still in progress.'); return false; } return true; }
    });

    m.body.innerHTML =
      '<div class="cr-field"><label>Exam type</label>' +
        '<div class="wk-radio">' +
          '<label><input type="radio" name="xType" value="Midterm"' + (type0 === 'Midterm' ? ' checked' : '') + '> Midterm</label>' +
          '<label><input type="radio" name="xType" value="End of Term"' + (type0 === 'End of Term' ? ' checked' : '') + '> End of Term</label>' +
        '</div>' +
      '</div>' +
      '<div class="cr-field"><label>Exam title</label><input type="text" id="xTitle" maxlength="200" value="' + esc(ex ? ex.title : '') + '" placeholder="e.g. Midterm Paper 1"></div>' +
      '<div class="cr-row2">' +
        '<div class="cr-field"><label>Exam date</label>' +
          '<div class="cr-actions"><input type="date" id="xDate" value="' + examDateParts.date + '"><input type="time" id="xTime" value="' + (examDateParts.time || '09:00') + '"></div>' +
          '<div class="cr-note" style="margin-top:.3rem">The day the student sits the paper.</div>' +
        '</div>' +
        '<div class="cr-field"><label>Submission deadline</label>' +
          '<div class="cr-actions"><input type="date" id="xDeadDate" value="' + deadlineParts.date + '"><input type="time" id="xDeadTime" value="' + (deadlineParts.time || '21:00') + '"></div>' +
          '<div class="cr-note" style="margin-top:.3rem">After this, the window closes automatically.</div>' +
        '</div>' +
      '</div>' +
      '<div class="cr-field"><label>Requirements / instructions (optional)</label>' +
        '<textarea id="xReq" rows="3" style="width:100%" placeholder="e.g. Calculator allowed.">' + esc(ex ? (ex.requirements || '') : '') + '</textarea>' +
      '</div>' +
      '<div class="cr-field"><label>Exam papers (PDF)</label>' +
        '<div class="cr-note" style="margin-bottom:.4rem">An exam can have several papers (Paper 1, Paper 2, an insert...). Parents get every paper attached.</div>' +
        '<div id="xPdfNow"></div>' +
        '<button type="button" class="cr-btn sm" data-a="pdf"><i class="fas fa-plus"></i> Add paper(s)</button> ' +
        (global.WorkTools ? '<button type="button" class="cr-btn sm" data-a="ibpaper"><i class="fas fa-chalkboard"></i> Make one on the iBoard</button>' : '') +
        '<input type="file" id="xPdfIn" accept="application/pdf,.pdf" multiple style="display:none">' +
        '<div class="cr-prog" id="xProg" style="display:none"><div></div></div>' +
      '</div>' +
      '<div class="cr-field"><label>Submission window</label>' +
        '<div class="wk-radio">' +
          '<label><input type="checkbox" id="xManualOpen"' + (manualOpen0 ? ' checked' : '') + '> Open submissions now (manual override)</label>' +
        '</div>' +
        '<div class="cr-note" style="margin-top:.4rem">If not overridden, submissions open automatically at the exam date.</div>' +
      '</div>' +
      '<div class="cr-note" style="margin-top:.6rem; background:var(--sage); padding:.6rem .8rem; border-radius:8px;">Nothing is visible to anyone yet. After saving, open <strong>Publish</strong> to send it to Tutors or Students.</div>';

    m.foot.innerHTML =
      '<span class="cr-err" id="xErr"></span>' +
      '<button type="button" class="cr-btn" data-a="cancel">Cancel</button>' +
      '<button type="button" class="cr-btn primary" data-a="save"><i class="fas fa-paper-plane"></i> ' + (ex ? 'Save changes' : 'Save exam') + '</button>';

    var errEl = m.foot.querySelector('#xErr');

    var fileIn = m.body.querySelector('#xPdfIn'), prog = m.body.querySelector('#xProg');
    m.body.querySelector('[data-a="pdf"]').onclick = function () { fileIn.click(); };
    function renderPapers() {
      var box = m.body.querySelector('#xPdfNow');
      box.innerHTML = papers.length ? papers.map(function (p, i) {
        return '<div class="cr-res"><i class="fas fa-file-pdf"></i><span class="nm">' + esc(p.name) + '<small>' + (papers.length > 1 ? 'Paper ' + (i + 1) : 'Paper') + '</small></span>' +
          (i > 0 ? '<button type="button" class="cr-btn sm" data-pup="' + i + '" title="Move up"><i class="fas fa-arrow-up"></i></button>' : '') +
          '<button type="button" class="cr-btn sm" data-prm="' + i + '" title="Remove"><i class="fas fa-xmark"></i></button></div>';
      }).join('') : '<div class="cr-note">No paper yet.</div>';
      Array.prototype.forEach.call(box.querySelectorAll('[data-prm]'), function (b) {
        b.onclick = function () { var gone = papers.splice(Number(b.dataset.prm), 1)[0]; if (gone && gone.path) removedPapers.push(gone.path); uploaded = papers[0] || null; renderPapers(); };
      });
      Array.prototype.forEach.call(box.querySelectorAll('[data-pup]'), function (b) {
        b.onclick = function () { var i = Number(b.dataset.pup), x = papers[i]; papers[i] = papers[i - 1]; papers[i - 1] = x; uploaded = papers[0] || null; renderPapers(); };
      });
    }
    renderPapers();
    var ibp = m.body.querySelector('[data-a="ibpaper"]');
    if (ibp) ibp.onclick = function () {
      global.WorkTools.drawFile({ title: m.body.querySelector('#xTitle').value.trim() || 'Exam paper', sub: 'Making an exam paper. Every page here is a page of the PDF.', subjectId: cls.subjectId, pdf: true })
        .then(function (f) { if (f) takePapers([f]); }).catch(function (e) { errEl.textContent = e.message || String(e); });
    };
    fileIn.onchange = function () { var files = Array.prototype.slice.call(fileIn.files || []); fileIn.value = ''; if (files.length) takePapers(files); };
    async function takePapers(files) {
      for (var k = 0; k < files.length; k++) {
        var f = files[k];
        if (!/[.]pdf$/i.test(f.name) && f.type !== 'application/pdf') { errEl.textContent = f.name + ' is not a PDF file.'; return; }
        if (f.size > 25 * 1024 * 1024) { errEl.textContent = f.name + ' is larger than 25 MB.'; return; }
      }
      if (papers.length + files.length > 10) { errEl.textContent = 'An exam can have at most 10 papers.'; return; }
      errEl.textContent = ''; busy = true; prog.style.display = '';
      try {
        for (var j = 0; j < files.length; j++) {
          var fl = files[j];
          var path = 'classroom-files/' + cls.subjectId + '/' + cls.id + '/exams/' + eid + '/' + Date.now().toString(36) + '_' + cleanName(fl.name);
          var res = await uploadTo(path, fl, 'application/pdf', function (p) { prog.firstChild.style.width = p + '%'; });
          papers.push({ url: res.url, name: fl.name, path: res.path });
          uploaded = papers[0];
          renderPapers();
        }
      } catch (e) { errEl.textContent = e.message; }
      busy = false; prog.style.display = 'none';
    };

    m.foot.querySelector('[data-a="cancel"]').onclick = function () { m.close(); };

    function readForm() {
      var type = m.body.querySelector('input[name="xType"]:checked').value;
      var title = m.body.querySelector('#xTitle').value.trim();
      var d = m.body.querySelector('#xDate').value, t = m.body.querySelector('#xTime').value;
      var dd = m.body.querySelector('#xDeadDate').value, dt = m.body.querySelector('#xDeadTime').value;
      var req = m.body.querySelector('#xReq').value.trim();
      var manualOpen = m.body.querySelector('#xManualOpen').checked;
      return { type: type, title: title, examTs: tsFromLocal(d, t), deadlineTs: tsFromLocal(dd, dt), req: req, manualOpen: manualOpen };
    }

    m.foot.querySelector('[data-a="save"]').onclick = async function () {
      var btn = this; errEl.textContent = '';
      if (busy) { errEl.textContent = 'Please wait for the upload to finish.'; return; }
      var f = readForm();
      if (!f.title) { errEl.textContent = 'Please enter the exam title.'; return; }
      if (!f.examTs) { errEl.textContent = 'Choose the exam date and time.'; return; }
      if (!f.deadlineTs) { errEl.textContent = 'Choose the submission deadline.'; return; }
      if (f.deadlineTs.toDate().getTime() < f.examTs.toDate().getTime()) {
        errEl.textContent = 'The submission deadline must be after the exam date.'; return;
      }
      if (!papers.length) { errEl.textContent = 'Upload at least one exam paper (PDF).'; return; }
        uploaded = papers[0];

      var data = {
        examType: f.type,
        title: f.title,
        subjectId: cls.subjectId,
        subjectName: U.displayName(cls),
        keyStage: cls.keyStage,
        year: cls.year,
        examDate: f.examTs,
        submissionDeadline: f.deadlineTs,
        requirements: f.req,
        papers: papers.map(function (p) { return { url: p.url, name: p.name, path: p.path || '' }; }),
        examPdfUrl: uploaded.url,
        examPdfName: uploaded.name,
        examPdfPath: uploaded.path,
        submissionsOpen: f.manualOpen === true,
        updatedAt: FV().serverTimestamp()
      };

      if (!ex) {
        data.tutorId = user.uid;
        data.tutorName = user.name || '';
        data.createdBy = user.uid;
        data.createdAt = FV().serverTimestamp();
        data.notificationsSentAt = null;
        data.status = 'Draft';
        data.audiences = { online: false, remote: false, tuition: false, tutors: false };
        data.recipients = [];
        data.audience = 'class';
      } else if (f.examTs.toDate().getTime() !== (ex.examDate ? U.toDate(ex.examDate).getTime() : 0)) {
        data.parentNoticeSent = false;
      }

      btn.disabled = true;
      try {
        await flatExamRef(cls.id, eid).set(data, { merge: true });
        /* Papers taken off the exam: their files go too (never one still on the exam). */
        removedPapers.filter(function (rp) { return !papers.some(function (p) { return p.path === rp; }); }).forEach(function (rp) { try { firebase.storage().ref(rp).delete().catch(function () {}); } catch (e) {} });
        m.close(true);
        if (o.afterSave) await o.afterSave();
      } catch (e) {
        console.error('save flat exam:', e);
        errEl.textContent = 'Could not save: ' + (e.code === 'permission-denied' ? 'you do not have permission to post in this subject.' : (e.message || e));
        btn.disabled = false;
      }
    };
  }

  async function setFlatExamStatus(cid, eid, patch) {
    await flatExamRef(cid, eid).update(Object.assign({ updatedAt: FV().serverTimestamp() }, patch));
  }

  function openGradeFlatExamInk(ctx) {
    if (!global.InkGrader) {
      alert('The grading workspace did not load. Refresh the page and try again.');
      return;
    }
    var subRef = flatExamSubmissionsRef(ctx.cid, ctx.exam.id).doc(ctx.student.id);
    var data = Object.assign({ studentName: ctx.student.name || (ctx.sub && ctx.sub.studentName) }, ctx.sub || {});
    global.InkGrader.open({
      docRef: subRef,
      data: data,
      item: ctx.exam,
      cid: ctx.cid,
      itemId: ctx.exam.id,
      user: ctx.user,
      kind: 'exam',
      onDone: async function () {
        if (ctx.onDone) await ctx.onDone();
      }
    });
  }

  async function openRelease(it, user, onDone) {
    var m = U.openModal({ title: 'Release to my students \u2014 ' + it.title });
    m.body.innerHTML = '<div class="cr-empty">Loading your students\u2026</div>';
    m.foot.innerHTML = '<button type="button" class="cr-btn" data-a="x">Close</button>';
    m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(); };
    
    var found = {};
    var qs = [db.collection('students').where('tutorIds', 'array-contains', user.uid), db.collection('students').where('tutorId', '==', user.uid)];
    var snaps = await Promise.all(qs.map(function (q) { return q.get().catch(function () { return { docs: [] }; }); }));
    snaps.forEach(function (sn) { sn.docs.forEach(function (d) { found[d.id] = Object.assign({ id: d.id }, d.data()); }); });
    
    var clsSnap = await U.clsRef(it.cid).get();
    var cls = clsSnap.exists ? clsSnap.data() : {};
    var want = lmzSubjectKey(it.subjectId || cls.subjectId);
    
    var list = Object.keys(found).map(function (k) { return found[k]; }).filter(function (st) {
      if (['pending', 'suspended'].indexOf(String(st.status || '').toLowerCase()) !== -1) return false; if (st.studentType === 'selfled') return false; /* the desk sends their work */
      if (lmzSubjectKeys(st.subjects).indexOf(want) === -1) return false;
      if (U.studentBoardFor(st, cls.subjectId) !== U.boardOf(cls)) return false;
      return !(st.year != null && cls.year != null && Number(st.year) !== Number(cls.year));
    }).sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
    
    if (!list.length) { m.body.innerHTML = '<div class="cr-empty">None of your students take this subject in this Year.</div>'; return; }
    
    var rdp = dtParts(it.dueAt ? U.toDate(it.dueAt) : null);
    var needsDue = !it.examDate;
    m.body.innerHTML = (needsDue ? '<div class="cr-field" style="margin-bottom:.8rem"><label>Deadline <span style="color:#c0392b">*</span></label><div class="cr-actions"><input type="date" id="rlDate" value="' + rdp.date + '"><input type="time" id="rlTime" value="' + (rdp.time || '17:00') + '"></div><div class="cr-note" style="margin-top:.3rem">Set the deadline for your students. This is the date we track for this work.</div></div>' : '') +
      '<div class="cr-note" style="margin-bottom:.6rem">Choose the students you teach who should receive this now.</div>' +
      '<label style="display:flex; align-items:center; gap:.5rem; margin-bottom:.8rem; font-weight:800; color:var(--brand-deep); cursor:pointer; padding:.5rem; background:var(--sage); border-radius:8px;">' +
        '<input type="checkbox" id="rlSelectAll" checked> Select All Students' +
      '</label>' +
      '<div class="wk-pick" style="max-height:300px; overflow-y:auto;">' +
      list.map(function (st) {
        var already = (it.releasedTo || []).indexOf(st.id) !== -1;
        return '<label style="display:flex; align-items:center; gap:.5rem; padding:.4rem; border-bottom:1px solid var(--line-soft); cursor:pointer;">' +
          '<input type="checkbox" value="' + esc(st.id) + '" checked> ' + 
          esc(st.name || st.email || st.id) +
          (st.studentType === 'remote' ? ' <span class="cr-note">(remote)</span>' : (st.studentType === 'tuition' ? ' <span class="cr-note">(CBC tuition)</span>' : '')) + 
          (already ? ' <span class="cr-note" style="color:var(--brand)">— already released</span>' : '') +
        '</label>';
      }).join('') + '</div>';
      
    m.foot.innerHTML = '<span class="cr-err" id="rlErr"></span><button type="button" class="cr-btn" data-a="x">Cancel</button><button type="button" class="cr-btn primary" data-a="go"><i class="fas fa-share-from-square"></i> Release</button>';
    m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(); };

    var selectAllBox = m.body.querySelector('#rlSelectAll');
    var studentBoxes = m.body.querySelectorAll('.wk-pick input[type="checkbox"]');
    
    selectAllBox.onchange = function() {
      studentBoxes.forEach(function(box) { box.checked = selectAllBox.checked; });
    };
    studentBoxes.forEach(function(box) {
      box.onchange = function() {
        var allChecked = true;
        studentBoxes.forEach(function(b) { if (!b.checked) allChecked = false; });
        selectAllBox.checked = allChecked;
      };
    });
    
    m.foot.querySelector('[data-a="go"]').onclick = async function () {
      var ids = Array.prototype.map.call(m.body.querySelectorAll('.wk-pick input:checked'), function (c) { return c.value; });
      var err = m.foot.querySelector('#rlErr');
      if (!ids.length) { err.textContent = 'Tick at least one student.'; return; }
      var dueIso = null;
      if (needsDue) {
        var rd = m.body.querySelector('#rlDate').value, rt = m.body.querySelector('#rlTime').value;
        if (!rd || !rt) { err.textContent = 'Please set the deadline before releasing.'; return; }
        var rw = new Date(rd + 'T' + rt);
        if (isNaN(rw.getTime())) { err.textContent = 'That deadline is not valid.'; return; }
        // Releasing again without touching the deadline keeps it, even when it has already passed.
        if (!(it.dueAt && rd === rdp.date && rt === rdp.time)) {
          if (rw.getTime() <= Date.now()) { err.textContent = 'The deadline must be in the future.'; return; }
          dueIso = rw.toISOString();
        }
      }
      var btn = this; btn.disabled = true;
      
      var topicRef = it.tid || it.topicId || '';
      var typeCol = it.kind === 'lesson' || it.isClasswork === true ? 'lessons'
        : (it.kind === 'assignment' ? 'assignments'
        : (it.kind === 'exam' ? 'exams' : (it.examDate ? 'exams' : 'assignments')));
      var path = (it.flat || !topicRef)
        ? 'classrooms/' + it.cid + '/exams/' + it.id
        : 'classrooms/' + it.cid + '/topics/' + topicRef + '/' + typeCol + '/' + it.id;

      var errEl = err;
      try {
        PaisleyUI.loader.show('Releasing to ' + ids.length + ' student' + (ids.length === 1 ? '' : 's'), 'Sending it out and notifying your students');
        var r = await firebase.functions().httpsCallable('tutorReleaseWork')({ path: path, studentIds: ids, dueAt: dueIso });
        var n = ((r.data && r.data.released) || []).length;
        PaisleyUI.loader.hide(true);
        m.close(true);
        PaisleyUI.alert('\u201c' + (it.title || 'This work') + '\u201d is now live for ' + n + ' student' + (n === 1 ? '' : 's') + '. They can open it straight away.', { type: 'success', title: 'Released successfully', okLabel: 'Great' });
        if (window.ClassroomUI && window.ClassroomUI._refresh) window.ClassroomUI._refresh();
        if (onDone) onDone();
      } catch (e2) {
        PaisleyUI.loader.hide(true);
        errEl.textContent = '';
        btn.disabled = false;
        PaisleyUI.alert((e2 && e2.message) || 'Could not release.', { type: 'error', title: 'Release failed' });
      }
    };
  }

  /* ---------- Exam cards (tutor and admin Exam Management share this look) ----------
     One card per exam: title and state, dates and counts, who it was given to, then the
     actions: the main ones as buttons, the rarer admin ones in a "More" menu. */
  function examCardStyle() {
    if (document.getElementById('wx-style')) return;
    var st = document.createElement('style'); st.id = 'wx-style';
    st.textContent = [
      '.wx-list{display:grid;gap:.75rem}',
      '.wx-card{background:var(--surface,#fff);border:1px solid var(--line,rgba(38,51,49,.1));border-radius:14px;padding:.9rem 1rem;display:grid;gap:.6rem;min-width:0}',
      '.wx-card.wx-due{background:#FFF6F5}',
      '.wx-list.wx-compact{gap:.55rem;padding:.6rem}',
      '.wx-list:empty{display:none}',
      '.cr-topic-head .wx-more .wx-menu{min-width:200px}',
      '.wx-compact .wx-card{padding:.7rem .85rem;gap:.45rem;border-radius:12px}',
      '.wx-compact .wx-actions{padding-top:.5rem}',
      '.wx-card.wx-click{cursor:pointer}.wx-card.wx-click:hover{border-color:var(--brand-soft,#7BCBC2);box-shadow:0 6px 18px rgba(36,95,90,.08)}',
      '.wx-num{flex:0 0 auto;min-width:2.1rem;height:2.1rem;border-radius:10px;background:var(--sage,#E5F2EF);color:var(--brand-deep,#245F5A);display:grid;place-items:center;font-weight:800;font-size:.8rem;padding:0 .4rem}',
      '.wx-lead{display:flex;gap:.7rem;align-items:flex-start;min-width:0;flex:1 1 240px}',
      '.wx-icon{flex:0 0 auto;width:2.1rem;height:2.1rem;border-radius:10px;background:rgba(85,191,179,.16);color:var(--brand-deep,#245F5A);display:grid;place-items:center;font-size:.85rem}',
      '.wx-iconbtn{min-width:2.1rem;justify-content:center}',
      '.wx-head{display:flex;align-items:flex-start;justify-content:space-between;gap:.6rem;flex-wrap:wrap}',
      '.wx-title{min-width:0;flex:1 1 220px}',
      '.wx-title b{display:block;font-size:.98rem;color:var(--brand-deep,#245F5A);line-height:1.3;overflow-wrap:anywhere}',
      '.wx-title small{display:block;font-size:.74rem;color:var(--muted,#5A6E6A);margin-top:.15rem}',
      '.wx-state{display:flex;gap:.35rem;flex-wrap:wrap;align-items:center;justify-content:flex-end}',
      '.wx-tomark{display:inline-flex;align-items:center;gap:.3rem;background:#E74C3C;color:#fff;border-radius:99px;padding:.18rem .6rem;font-size:.72rem;font-weight:800}',
      '.wx-tomark.resub{background:#4a6fd6}',
      '.wx-meta{display:flex;flex-wrap:wrap;gap:.4rem 1.1rem;font-size:.8rem;color:var(--muted,#5A6E6A);align-items:center}',
      '.wx-meta i{color:var(--brand,#55BFB3);margin-right:.3rem}',
      '.wx-meta b{color:var(--ink,#263331);font-weight:700}',
      '.wx-stats{display:inline-flex;gap:.35rem;margin-left:auto}',
      '.wx-stat{display:inline-flex;align-items:center;gap:.3rem;background:var(--paper,#F1F9F7);border:1px solid var(--line,rgba(38,51,49,.08));border-radius:8px;padding:.15rem .5rem;font-weight:700;color:var(--ink,#263331)}',
      '.wx-stat i{margin:0}',
      '.wx-aud{display:flex;flex-wrap:wrap;gap:.35rem .8rem;align-items:center}',
      '.wx-aud details{flex:1 1 100%}',
      '.wx-actions{display:flex;align-items:center;justify-content:space-between;gap:.5rem;flex-wrap:wrap;border-top:1px solid var(--line-soft,rgba(38,51,49,.07));padding-top:.65rem}',
      '.wx-main,.wx-side{display:flex;gap:.4rem;flex-wrap:wrap;align-items:center}',
      '.wx-actions .cr-btn{white-space:nowrap}',
      '.wx-more{position:relative}',
      '.wx-more>summary{list-style:none;cursor:pointer}',
      '.wx-more>summary::-webkit-details-marker{display:none}',
      '.wx-menu{position:absolute;right:0;top:calc(100% + 6px);z-index:30;min-width:220px;background:var(--surface,#fff);border:1px solid var(--line,rgba(38,51,49,.12));border-radius:12px;box-shadow:0 14px 34px rgba(36,95,90,.18);padding:.3rem;display:grid}',
      '.wx-menu button{display:flex;align-items:center;gap:.55rem;width:100%;text-align:left;border:0;background:transparent;border-radius:8px;padding:.55rem .65rem;font:inherit;font-size:.84rem;color:var(--ink,#263331);cursor:pointer}',
      '.wx-menu button:hover,.wx-menu button:focus-visible{background:var(--sage,#E5F2EF);outline:none}',
      '.wx-menu button i{width:1rem;text-align:center;color:var(--brand-deep,#245F5A)}',
      '.wx-menu hr{border:0;border-top:1px solid var(--line-soft,rgba(38,51,49,.08));margin:.25rem 0}',
      '.wx-menu .warn,.wx-menu .warn i{color:#9A6200}',
      '.wx-menu .danger,.wx-menu .danger i{color:#C0392B}',
      '@media (max-width:640px){',
      '.wx-card{padding:.8rem}',
      '.wx-state{justify-content:flex-start}',
      '.wx-stats{margin-left:0}',
      '.wx-actions{display:grid;grid-template-columns:1fr;gap:.45rem}',
      '.wx-main,.wx-side{display:grid;grid-template-columns:1fr 1fr;gap:.45rem}',
      '.wx-actions .cr-btn,.wx-more>summary{width:100%;justify-content:center}',
      '.wx-main .cr-btn.primary:first-child{grid-column:1/-1}',
      '.wx-menu{left:0;right:auto;min-width:0;width:100%}',
      '.wx-more{grid-column:auto}',
      '}'
    ].join('\n');
    document.head.appendChild(st);
    /* One open "More" menu at a time; a click elsewhere or Escape closes it. */
    document.addEventListener('click', function (e) {
      [].forEach.call(document.querySelectorAll('.wx-more[open]'), function (d) { if (!d.contains(e.target) || e.target.closest('.wx-menu button')) d.removeAttribute('open'); });
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') [].forEach.call(document.querySelectorAll('.wx-more[open]'), function (d) { d.removeAttribute('open'); }); });
  }
  /* o: { title, sub, subHtml, state, toMark, resub, examDate, deadline, meta: [[icon, label, value]] (replaces the exam
          dates; [] for none), cnt: {total, submitted, graded} (optional), aud, given, lead: html (a number or icon
          before the title), click: 'data-a=".." data-id=".."' (the whole card opens it), compact,
          main: [html], side: [html], more: [html] } */
  function examCardHtml(o) {
    var esc2 = U.esc;
    var mark = o.toMark ? '<span class="wx-tomark' + (o.resub ? ' resub' : '') + '" title="' + o.toMark + ' to mark' + (o.resub ? ' (' + o.resub + ' resubmitted)' : '') + '"><i class="fas fa-inbox"></i> ' + o.toMark + ' to mark</span>' : '';
    var more = (o.more || []).filter(Boolean);
    var meta = Array.isArray(o.meta) ? o.meta : [['fa-calendar-day', 'Exam', o.examDate], ['fa-hourglass-half', 'Hand-ins close', o.deadline]];
    var stats = o.cnt ? '<span class="wx-stats"><span class="wx-stat" title="Students given it"><i class="fas fa-users"></i>' + o.cnt.total + '</span><span class="wx-stat" title="Handed in"><i class="fas fa-inbox"></i>' + o.cnt.submitted + '</span><span class="wx-stat" title="Marked"><i class="fas fa-circle-check"></i>' + o.cnt.graded + '</span></span>' : '';
    var titleHtml = '<div class="wx-title"><b>' + esc2(o.title || 'Exam') + '</b>' + (o.subHtml ? '<small>' + o.subHtml + '</small>' : (o.sub ? '<small>' + esc2(o.sub) + '</small>' : '')) + '</div>';
    return '<article class="wx-card' + (o.toMark ? ' wx-due' : '') + (o.click ? ' wx-click' : '') + '"' + (o.click ? ' ' + o.click : '') + '>' +
      '<div class="wx-head">' + (o.lead ? '<div class="wx-lead">' + o.lead + titleHtml + '</div>' : titleHtml) +
        '<div class="wx-state">' + mark + (o.state || '') + '</div></div>' +
      ((meta.length || stats) ? '<div class="wx-meta">' + meta.filter(Boolean).map(function (m) { return '<span><i class="fas ' + m[0] + '"></i>' + esc2(m[1]) + ' <b>' + esc2(m[2]) + '</b></span>'; }).join('') + stats + '</div>' : '') +
      ((o.aud || o.given) ? '<div class="wx-aud">' + (o.aud ? '<span class="wk-chips">' + o.aud + '</span>' : '') + (o.given || '') + '</div>' : '') +
      '<div class="wx-actions"><div class="wx-main">' + (o.main || []).filter(Boolean).join('') + '</div>' +
        ((o.side || []).filter(Boolean).length || more.length ? '<div class="wx-side">' + (o.side || []).filter(Boolean).join('') +
          (more.length ? '<details class="wx-more"><summary class="cr-btn sm" aria-label="More actions"><i class="fas fa-ellipsis"></i> More</summary><div class="wx-menu" role="menu">' + more.join('') + '</div></details>' : '') + '</div>' : '') +
      '</div></article>';
  }
  /* A "More" menu item. tone: '' | 'warn' | 'danger' | 'hr'; disabled greys it out. */
  function examMenuItem(a, id, icon, label, tone, tip, disabled) {
    if (tone === 'hr') return '<hr>';
    return '<button type="button" role="menuitem" class="' + (tone || '') + '" data-a="' + a + '" data-id="' + U.esc(id) + '"' + (tip ? ' title="' + U.esc(tip) + '"' : '') + (disabled ? ' disabled style="opacity:.45;cursor:default"' : '') + '><i class="fas ' + icon + '"></i> ' + U.esc(label) + '</button>';
  }
  /* A "More" menu on its own (topic headers). */
  function examMoreMenu(items, label) {
    items = (items || []).filter(Boolean); if (!items.length) return '';
    return '<details class="wx-more"><summary class="cr-btn sm" aria-label="' + U.esc(label || 'More actions') + '"><i class="fas fa-ellipsis"></i>' + (label ? ' ' + U.esc(label) : '') + '</summary><div class="wx-menu" role="menu">' + items.join('') + '</div></details>';
  }
  global.PaisleyExamCards = { style: examCardStyle, card: examCardHtml, item: examMenuItem, menu: examMoreMenu };

  async function tutorPendingCount(cid, what) {
    var d = await tutorPendingDetail(cid, what);
    return d.unreleased + d.toMark;
  }
  async function tutorPendingDetail(cid, what) {
    var topics = await U.loadTopics(cid);
    var res, items;
    if (what === 'exams') { res = await loadFlatExams(cid, true); items = res.items; }
    else {
      res = await loadClassHomework(cid, topics, true);
      items = res.items.filter(function (it) { return what === 'classwork' ? it.isClasswork === true : !it.isClasswork; });
    }
    var unreleased = 0, toMark = 0, resub = 0;
    items.forEach(function (it) {
      if (it.status === 'Draft' || it.status === 'draft') return;
      /* Exams are released by the Studio Desk only, so they never wait on a tutor's release. */
      if (what !== 'exams' && (!it.releasedTo || !it.releasedTo.length)) unreleased++;
      var subs = res.subs[it.id] || {};
      Object.keys(subs).forEach(function (k) {
        if (subs[k] && subs[k].status === 'Submitted') { toMark++; if (subRound(subs[k]).resub) resub++; }
      });
    });
    return { unreleased: unreleased, toMark: toMark, resub: resub };
  }

  function mountManagement(root, opts) {
    injectStyle();
    var kind = opts.kind === 'exams' ? 'exam' : 'assignment';
    var isAdmin = opts.role === 'admin';
    var title = kind === 'exam' ? 'Exam Management' : 'Homework Management';
    var tutorScope = { teaching: opts.teaching, subjects: opts.subjects, keyStages: opts.keyStages };
    var tutorSubjects = lmzTutorSubjectKeys(tutorScope);
    var tutorKS = lmzTutorKeyStages(tutorScope);
    var user = { uid: opts.uid, name: opts.name || (isAdmin ? 'Studio Desk' : 'Tutor') };
    var S = { screen: 'list', tab: 'classes', classrooms: null, cls: null, topics: [], items: [], subs: {}, enrolled: [], collapsed: {}, filters: { subject: '', ks: '', year: '', board: '' }, view: 'active', granted: [], monitoringOnly: !!opts.monitoringOnly };
    root.classList.add('cr-root');

    async function loadClassrooms() {
      root.innerHTML = '<div class="cr-empty">Loading\u2026</div>';
      try {
        if (isAdmin) S.classrooms = U.snapDocs(await db.collection('classrooms').get());
        else {
          var parts = await Promise.all(tutorSubjects.map(function (k) { return db.collection('classrooms').where('subjectId', '==', k).get().then(U.snapDocs); }));
          S.classrooms = [].concat.apply([], parts).filter(function (c) { return lmzTutorCovers(tutorScope, c.subjectId, c.keyStage, c.year, U.boardOf(c)); });
          S.granted = await loadGranted();
        }
      } catch (e) { root.innerHTML = '<div class="cr-empty">Could not load: ' + esc(e.message || e) + '</div>'; return; }
      renderList();
    }

    async function loadGranted() {
      try {
        var snap = await db.collection('gradingGrants').where('tutorId', '==', user.uid).get();
        var want = kind === 'exam' ? 'exam' : 'homework';
        var rows = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
          .filter(function (g) { return g.revoked !== true && g.taskType === want && g.taskPath; });
        var out = [];
        for (var i = 0; i < rows.length; i++) {
          var taskPath = rows[i].taskPath;
          var p = taskPath.split('/');
          var cid, tid = null, itemId, isFlat = false;
          if (p[0] === 'classrooms' && p[2] === 'topics' && p.length === 6) {
            cid = p[1]; tid = p[3]; itemId = p[5];
          } else if (p[0] === 'classrooms' && p[2] === 'exams' && p.length === 4) {
            cid = p[1]; itemId = p[3]; isFlat = true;
          } else {
            continue;
          }
          try {
            var doc = await db.doc(taskPath).get();
            if (doc.exists) out.push(Object.assign({ id: doc.id, cid: cid, tid: tid, flat: isFlat }, doc.data()));
          } catch (e) { /* not readable any more */ }
        }
        return out;
      } catch (e) { return []; }
    }

    function renderList() {
      S.screen = 'list';
      if (!isAdmin && !tutorSubjects.length) { root.innerHTML = '<div class="cr-panel"><div class="cr-empty">No subjects have been assigned to your account yet.</div></div>'; return; }
      var subText;
      if (kind === 'exam') {
        subText = isAdmin
          ? 'Subject \u2192 Exams. Pick a subject, then create Midterm or End-of-Term papers.'
          : 'Subject \u2192 Exams. Open an exam to see every student\u2019s hand-in and grade their work.';
      } else {
        subText = 'Subject \u2192 Topic \u2192 Assignment. Open an assignment to see every student and grade their work.';
      }
      var h = '<div class="cr-bar"><div><h3>' + title + '</h3><div class="cr-sub">' + subText + '</div></div>' +
        (isAdmin && opts.audience !== 'remote' && opts.audience !== 'selfled' /* it empties the whole school */ ? '<div class="cr-actions"><button type="button" class="cr-btn" data-a="withdraw-all" title="Remove all ' + (kind === 'exam' ? 'exams' : 'homework and classwork') + ' from every tutor, student and parent portal" style="border-color:#D98A00;color:#9A6200;background:#FFF8E6"><i class="fas fa-eye-slash"></i> Withdraw all (start fresh)</button><button type="button" class="cr-btn primary" data-a="add-class"><i class="fas fa-plus"></i> Add classroom</button></div>' : '') + '</div>';
      if (isAdmin) {
        h += '<div class="cr-tabs">' +
          '<button type="button" class="cr-btn ' + (S.tab === 'classes' ? 'on' : '') + '" data-a="tab" data-v="classes"><i class="fas fa-chalkboard"></i> Classrooms</button>' +
          '<button type="button" class="cr-btn ' + (S.tab === 'legacy' ? 'on' : '') + '" data-a="tab" data-v="legacy"><i class="fas fa-box-archive"></i> Legacy</button>' +
          (kind === 'assignment' ? '<button type="button" class="cr-btn ' + (S.tab === 'jobs' ? 'on' : '') + '" data-a="tab" data-v="jobs"><i class="fas fa-bolt"></i> Automation</button>' : '') +
        '</div>';
        if (S.tab === 'legacy') { root.innerHTML = h + '<div id="wkLegacy"></div>'; renderLegacy(); return; }
        if (S.tab === 'jobs') { root.innerHTML = h + '<div id="wkJobs"></div>'; renderJobs(); return; }
      }
      var list = (S.classrooms || []).filter(function (c) {
        var f = S.filters;
        if ((opts.audience === 'tuition') !== /^CBC\b/i.test(String(c.keyStage || ''))) return false;
        return (!f.subject || c.subjectId === f.subject) && (!f.ks || c.keyStage === f.ks) && (!f.year || String(c.year) === f.year);
      });
      list = U.groupClassrooms(list, S.filters.board);
      if (isAdmin) {
        h += '<div class="cr-filters"><select data-f="f-board" aria-label="Exam board">' + U.boardOptionsHtml(S.filters.board, true) + '</select>' + sel('f-subject', 'All subjects', LMZ_SUBJECTS.map(function (s) { return [s.id, s.name]; }), S.filters.subject) +
          sel('f-ks', 'All Key Stages', (opts.audience === 'tuition' && typeof CBC_BANDS !== 'undefined' ? CBC_BANDS : U.KEY_STAGES).map(function (k) { return [k, U.ksShort(k)]; }), S.filters.ks) +
          sel('f-year', 'All Years', (opts.audience === 'tuition' ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]).map(function (y) { return [String(y), (opts.audience === 'tuition' ? 'Grade ' : 'Year ') + y]; }), S.filters.year) + '</div>';
      }
      if (!isAdmin && S.granted.length) {
        h += '<div class="cr-panel"><h4 style="margin:0 0 .5rem;color:var(--brand-deep,#245F5A)"><i class="fas fa-user-shield"></i> Granted to me</h4>' +
          S.granted.map(function (g, i) {
            return '<div class="cr-lesson"><span class="tt">' + esc(g.title) +
              '<small>' + esc(g.subjectName || g.subject || '') + (g.topicTitle ? ' \u00b7 ' + esc(g.topicTitle) : '') + (g.flat ? ' \u00b7 ' + esc(g.examType || '') : '') + '</small></span>' +
              pill('b-grant', 'Granted', 'fa-user-shield') +
              '<button type="button" class="cr-btn sm primary" data-a="open-granted" data-i="' + i + '"><i class="fas fa-eye"></i> Open</button></div>';
          }).join('') + '</div>';
      }
      if (!list.length) {
        h += '<div class="cr-panel"><div class="cr-empty">' + ((S.classrooms || []).length
          ? 'No classrooms match these filters.'
          : (isAdmin ? 'No classrooms yet. Use \u201cAdd classroom\u201d to start one.' : 'No classroom exists yet for your subjects. The Studio Desk creates classrooms.')) + '</div></div>';
      } else {
        list.sort(function (a, b) { return U.displayName(a).localeCompare(U.displayName(b)) || (a.year || 0) - (b.year || 0); });
        h += '<div class="cr-grid">' + list.map(function (c) {
          return '<button type="button" class="cr-card" data-a="open" data-id="' + esc(c.id) + '"><div class="ic"><i class="fas ' + (kind === 'exam' ? 'fa-file-pen' : 'fa-book-open') + '"></i></div><h4>' + esc(U.displayName(c)) +
            '</h4><div class="meta">Year ' + esc(c.year) + ' \u00b7 ' + esc(U.ksShort(c.keyStage)) + '</div>' +
            (isAdmin ? '<div style="margin-top:.4rem">' + U.boardBadge(c) + '</div>' : U.tutorBoardChips(U.tutorBoardRows(S.classrooms, tutorScope, c))) + '</button>';
        }).join('') + '</div>';
      }
      root.innerHTML = h;
      if (!isAdmin) fillTutorBubbles();
    }
    var bubbleToken = 0;
    function boardCount(cid) {
      var what = kind === 'exam' ? 'exams' : 'homework';
      return tutorPendingDetail(cid, what).then(function (d) {
        var live = typeof opts.pendingFor === 'function' ? opts.pendingFor(cid, what) : null;
        return { n: d.unreleased + (live ? live.toMark : d.toMark), resub: live ? live.resub : d.resub };
      });
    }
    function fillTutorBubbles() {
      var token = ++bubbleToken;
      Array.prototype.forEach.call(root.querySelectorAll('.cr-card[data-a="open"]'), function (card) {
        var c = (S.classrooms || []).filter(function (x) { return x.id === card.dataset.id; })[0];
        if (!c) return;
        var rows = U.tutorBoardRows(S.classrooms, tutorScope, c);
        U.tutorBoardCounts(rows, boardCount).then(function (counts) {
          if (token === bubbleToken && card.isConnected) U.paintBoardCard(card, rows, counts);
        });
      });
    }
    function fillBoardSwitcher() {
      if (isAdmin) return;
      var rows = U.tutorBoardRows(S.classrooms, tutorScope, S.cls);
      if (rows.length < 2) return;
      if (S.boardCounts) { U.paintBoardSwitcher(root, rows, S.boardCounts); return; }
      U.tutorBoardCounts(rows, boardCount).then(function (counts) {
        S.boardCounts = counts;
        if (S.screen === 'class') U.paintBoardSwitcher(root, rows, counts);
      });
    }
    if (!isAdmin) {
      if (global.__wkPendingHandler) global.removeEventListener('wk:pending-changed', global.__wkPendingHandler);
      global.__wkPendingHandler = function () { if (S.screen === 'list' && root.isConnected) fillTutorBubbles(); };
      global.addEventListener('wk:pending-changed', global.__wkPendingHandler);
    }
    function sel(id, all, pairs, cur) {
      return '<select data-f="' + id + '" aria-label="' + esc(all) + '"><option value="">' + esc(all) + '</option>' +
        pairs.map(function (p) { return '<option value="' + esc(p[0]) + '"' + (String(cur) === String(p[0]) ? ' selected' : '') + '>' + esc(p[1]) + '</option>'; }).join('') + '</select>';
    }

    async function openClass(cid, focusItemId) {
      root.innerHTML = '<div class="cr-empty">Loading\u2026</div>';
      try {
        var doc = await U.clsRef(cid).get();
        if (!doc.exists) throw new Error('Classroom not found.');
        S.cls = Object.assign({ id: doc.id }, doc.data());
        S.view = 'active';
        S.boardCounts = null;
        await reload();
      } catch (e) { root.innerHTML = '<div class="cr-empty">Could not open: ' + esc(e.message || e) + '</div>'; return; }
      render();
      if (focusItemId) { var it = S.items.filter(function (x) { return x.id === focusItemId; })[0]; if (it) openDetail(it); }
    }
    async function reload() {
      S.topics = await U.loadTopics(S.cls.id);
      var enrolledP = loadEnrolled(S.cls).catch(function () { return []; });
      if (kind === 'exam') {
        var res = await Promise.all([loadFlatExams(S.cls.id, !isAdmin), enrolledP]);
        S.items = res[0].items; S.subs = res[0].subs; S.enrolled = res[1];
      } else {
        var res2 = await Promise.all([loadClassHomework(S.cls.id, S.topics, !isAdmin), enrolledP]);
        S.items = res2[0].items; S.subs = res2[0].subs; S.enrolled = res2[1];
      }
      if (opts.audience) {
        S.enrolled = S.enrolled.filter(function (st) { return studentAud(st) === opts.audience; });
        /* Posted to this audience, or sent by name to one of its students. */
        S.items = S.items.filter(function (it) {
          return effAudiences(it)[opts.audience] === true || S.enrolled.some(function (st) { return (it.releasedTo || []).indexOf(st.id) !== -1; });
        });
      }
    }
    async function refresh() { await reload(); render(); }

    function expectedAudience(it) {
      var aud = audienceOf(it, S.enrolled);
      if (it.releasedTo && it.releasedTo.length) {
        var seen = {};
        aud.forEach(function(s){ seen[s.id] = true; });
        it.releasedTo.forEach(function(id){
          if (!seen[id] && !opts.audience) { aud.push({ id: id, name: 'Student' }); seen[id] = true; }
        });
        /* Tutors see only the students it was released to, unless it is open to the whole class on some portal. */
        var ea = effAudiences(it), classWide = ea.online === true || ea.remote === true || ea.tuition === true || ea.selfled === true;
        if (!isAdmin && !classWide) aud = aud.filter(function (s) { return it.releasedTo.indexOf(s.id) !== -1; });
      }
      return aud;
    }
    function counts(it) {
      var aud = expectedAudience(it);
      var subs = S.subs[it.id] || {};
      var submitted = 0, graded = 0, toGrade = 0, corr = 0, resub = 0, paper = 0;
      aud.forEach(function (s) {
        var x = subs[s.id];
        if (!x) { if (global.PaperHandIns.isFlagged(s, subjectOf(it))) paper++; return; }
        if (x.status !== 'In progress' && x.status !== 'Suspended') submitted++;
        if (x.status === 'Graded') graded++;
        if (x.status === 'Submitted') { toGrade++; if (subRound(x).resub) resub++; }
        if (x.status === 'Corrections') corr++;
      });
      return { total: aud.length, submitted: submitted, graded: graded, toGrade: toGrade, corr: corr, resub: resub, paper: paper };
    }

    /* Who the exam was given to, by name, so tutors know whose hand-ins to expect. */
    function givenToHtml(it) {
      if (it.status !== 'Published') return '';
      var aud = expectedAudience(it), subs = S.subs[it.id] || {};
      if (!aud.length) return '<div class="cr-note" style="margin-top:.3rem"><i class="fas fa-user-slash"></i> Not given to any student yet.</div>';
      var names = aud.map(function (s) {
        var x = subs[s.id], done = x && x.status !== 'In progress' && x.status !== 'Suspended';
        return '<span class="wk-chip" title="' + (done ? 'Handed in' : 'Not handed in yet') + '" style="' + (done ? 'background:rgba(46,184,114,.14);color:#1d8b57' : '') + '">' + (done ? '<i class="fas fa-check"></i> ' : '') + esc(s.name || 'Student') + '</span>';
      });
      return '<details style="margin-top:.35rem"><summary class="cr-note" style="cursor:pointer"><i class="fas fa-users"></i> Given to ' + aud.length + ' student' + (aud.length === 1 ? '' : 's') + '</summary><div class="wk-chips" style="margin-top:.3rem;flex-wrap:wrap">' + names.join('') + '</div></details>';
    }

    function isPast(it) {
      var c = counts(it);
      return c.total > 0 && c.graded === c.total;
    }

    function itemPill(it) {
      if (it.withdrawnAt && !isLive(it)) return pill('b-plain', 'Withdrawn', 'fa-eye-slash');
      var c = counts(it);
      if (kind === 'exam') {
        var statusPill = it.status === 'Published'
          ? pill('b-confirmed', 'Published')
          : it.status === 'Closed'
            ? pill('b-plain', 'Closed')
            : pill('b-pending', 'Draft');
        var typePill = pill('b-plain', it.examType || 'Exam');
        var w = windowState(it);
        var windowPill = '<span class="wk-pill-window ' + w.cls + '">' + (w.mode === 'auto-open' ? '<i class="fas fa-clock"></i> ' : (w.mode === 'manual-open' ? '<i class="fas fa-lock-open"></i> ' : '<i class="fas fa-lock"></i> ')) + esc(w.label) + '</span>';
        return statusPill + ' ' + typePill + ' ' + windowPill;
      }
      
      var due = dueOf(it, 'assignment');
      var isReleased = it.releasedTo && it.releasedTo.length > 0;
      
      if (c.total && c.graded === c.total) return pill('b-confirmed', 'All graded', 'fa-circle-check');
      if (c.toGrade > 0) {
        var newOnes = c.toGrade - c.resub;
        return (c.resub > 0 ? pill('b-resub', c.resub + ' resubmitted', 'fa-rotate') + ' ' : '') +
               (newOnes > 0 ? pill('b-new', newOnes + ' new to grade', 'fa-inbox') : '') +
               (c.corr > 0 ? ' ' + pill('b-declined', c.corr + ' with student', 'fa-rotate-left') : '');
      }
      if (c.corr > 0) return pill('b-declined', c.corr + ' with student for corrections', 'fa-rotate-left');
      if (isReleased && c.total && c.submitted === c.total) return pill('b-confirmed', 'All submitted', 'fa-inbox');
      if (due && due.getTime() < Date.now() && c.submitted + c.paper < c.total) return pill('b-declined', 'Overdue', 'fa-triangle-exclamation');
      if (due && due.getTime() < Date.now() && c.paper > 0) return pill('b-pending', c.paper + ' paper to collect', 'fa-school');
      if (isReleased) return pill('b-confirmed', 'Released', 'fa-share-from-square');
      return pill('b-plain', 'Open');
    }

    function canEdit(it) { return isAdmin; }

    function delBtnHtml(it) {
      if (!isAdmin) return '';
      if (opts.audience === 'selfled') return '';   /* these act on the whole school; Self-Led has its own Take back */
      var wd = '<button type="button" class="cr-btn sm wk-wd" data-a="withdraw" data-id="' + esc(it.id) + '" title="Removes it from every tutor, student and parent portal. Keeps the item so you can post it again." style="border-color:#D98A00;color:#9A6200;background:#FFF8E6;flex-shrink:0;white-space:nowrap"><i class="fas fa-eye-slash"></i> Withdraw</button>';
      if (kind !== 'exam' && it.isClasswork) return wd;
      return wd + '<button type="button" class="cr-btn sm danger wk-del" data-a="del" data-id="' + esc(it.id) + '" title="Permanently deletes it, its files and the hand-ins" style="border-color:#E74C3C;color:#E74C3C;background:#fff;flex-shrink:0;white-space:nowrap"><i class="fas fa-trash"></i> Delete</button>';
    }

    function render() {
      S.screen = 'class';
      var c = S.cls, name = U.displayName(c);
      var pastCount = S.items.filter(isPast).length;
      if (S.view === 'past' && !pastCount) S.view = 'active';
      var ITEMS = S.items.filter(function (it) { return isPast(it) === (S.view === 'past'); });
      var topBtn;
      if (kind === 'exam') {
        topBtn = isAdmin ? '<button type="button" class="cr-btn primary" data-a="add-flat-exam"><i class="fas fa-plus"></i> New exam</button>' : '';
      } else {
        topBtn = (isAdmin && !S.monitoringOnly && !opts.audience) ? '<button type="button" class="cr-btn primary" data-a="add-topic"><i class="fas fa-plus"></i> Add Topic</button>' : '';
      }
      var h = '<div class="cr-crumb"><a data-a="back">' + title + '</a><i class="fas fa-chevron-right" style="font-size:.6rem"></i><span>' + esc(name) + ' \u2014 Year ' + esc(c.year) + '</span></div>' +
        '<div class="cr-bar"><div><h3>' + esc(name) + ' \u2014 Year ' + esc(c.year) + '</h3>' + (isAdmin ? U.boardSwitcherHtml(c) : U.tutorBoardSwitcher(U.tutorBoardRows(S.classrooms, tutorScope, c), c)) + '<div class="cr-sub">' + esc(U.ksShort(c.keyStage)) + ' \u00b7 ' + S.enrolled.length + ' enrolled student' + (S.enrolled.length === 1 ? '' : 's') + '</div>' + (isAdmin && !S.monitoringOnly && !opts.audience ? '<div class="cr-note" style="margin-top:.25rem">Prepared work reaches students only when you post it: Classroom \u2192 Publish.</div>' : '') + '</div>' +
        topBtn + '</div>' +
        '<div class="cr-tabs"><button type="button" class="cr-btn ' + (S.view === 'active' ? 'on' : '') + '" data-a="view" data-v="active"><i class="fas fa-inbox"></i> Current</button>' +
        '<button type="button" class="cr-btn ' + (S.view === 'past' ? 'on' : '') + '" data-a="view" data-v="past"><i class="fas fa-box-archive"></i> Past Work (' + pastCount + ')</button></div>' +
        (S.view === 'past' ? '<div class="cr-note" style="margin-bottom:.6rem">Past Work holds only work that every student has handed in and that has been fully graded.' + (isAdmin ? ' Withdraw takes an item away from tutors and students but keeps it here; Delete erases it for good.' : '') + '</div>' : '');

      if (kind === 'exam') {
        if (!ITEMS.length) {
          h += '<div class="cr-panel"><div class="cr-empty">' + (S.view === 'past' ? 'Nothing in Past Work yet.' : isAdmin
            ? 'No exams in this subject yet. Click \u201cNew exam\u201d to create a Midterm or End-of-Term paper.'
            : 'No exams posted for this subject yet. The Studio Desk sets exams — check back soon.') + '</div></div>';
        } else {
          var X = global.PaisleyExamCards; X.style();
          h += '<div class="wx-list">' + ITEMS.map(function (it) {
            var cnt = counts(it), id = it.id;
            var examDate = it.examDate ? U.fmtDateTime(U.toDate(it.examDate)) : '—';
            var deadline = it.submissionDeadline ? U.fmtDateTime(U.toDate(it.submissionDeadline)) : '—';
            return X.card({
              title: it.title || 'Exam', sub: it.tutorName || '', state: itemPill(it),
              toMark: cnt.toGrade, resub: cnt.resub, examDate: examDate, deadline: deadline, cnt: cnt,
              aud: isAdmin ? audChips(it) : '', given: givenToHtml(it),
              main: [
                '<button type="button" class="cr-btn sm primary" data-a="detail" data-id="' + esc(id) + '"><i class="fas fa-inbox"></i> ' + (cnt.toGrade ? 'Open and mark' : 'Open') + '</button>',
                global.WorkTools ? '<button type="button" class="cr-btn sm" data-a="preview" data-id="' + esc(id) + '" title="See it as students see it. Read-only, with downloads."><i class="fas fa-eye"></i> Preview</button>' : ''
                /* No Release for tutors: only the Studio Desk releases an exam. Tutors open, preview and mark. */
              ],
              side: [canEdit(it) ? '<button type="button" class="cr-btn sm" data-a="edit" data-id="' + esc(id) + '"><i class="fas fa-pen"></i> Edit</button>' : ''],
              more: isAdmin ? [
                it.status === 'Published' ? X.item('close-exam', id, 'fa-lock', 'Close exam') : X.item('publish-exam', id, 'fa-upload', 'Mark ready'),
                it.submissionsOpen === true ? X.item('close-window', id, 'fa-lock', 'Close hand-ins') : X.item('open-window', id, 'fa-lock-open', 'Open hand-ins now'),
                X.item('', '', '', '', 'hr'),
                X.item('withdraw', id, 'fa-eye-slash', 'Withdraw', 'warn', 'Removes it from every tutor, student and parent portal. Keeps the item so you can post it again.'),
                X.item('del', id, 'fa-trash', 'Delete for good', 'danger', 'Permanently deletes it, its files and the hand-ins')
              ] : []
            });
          }).join('') + '</div>';
        }
      } else {
        if (!S.topics.length) h += '<div class="cr-panel"><div class="cr-empty">' + (isAdmin && !S.monitoringOnly && !opts.audience
          ? 'No topics yet. Add a topic, then add assignments inside it.'
          : 'No topics have been added to this classroom yet. The Studio Desk manages topics — check back soon.') + '</div></div>';
        S.topics.forEach(function (t) {
          /* Always in number order (1, 2, 3 ...); the bubbles show what needs marking. */
          var rows = ITEMS.filter(function (x) { return x.tid === t.id; }).sort(lmzWorkOrder);
          var tMark = 0, tResub = 0;
          rows.forEach(function (x) { var cx = counts(x); tMark += cx.toGrade; tResub += cx.resub; });
          if (S.view === 'past' && !rows.length) return;
          var open = !S.collapsed[t.id];
          var topicActions = (isAdmin && !S.monitoringOnly && !opts.audience) ? '<div class="cr-actions"><button type="button" class="cr-btn sm primary" data-a="add-assignment" data-id="' + esc(t.id) + '"><i class="fas fa-plus"></i> Prepare assignment</button></div>' : '';
          h += '<div class="cr-topic"><div class="cr-topic-head"><span class="t" data-a="toggle" data-id="' + esc(t.id) + '"><i class="fas fa-chevron-' + (open ? 'down' : 'right') + '" style="font-size:.7rem;margin-right:.4rem"></i>' +
            esc(t.title) + '<small>' + rows.length + ' assignment' + (rows.length === 1 ? '' : 's') + '</small>' +
            (tResub ? '<span class="wk-bubble resub"><i class="fas fa-rotate"></i> ' + tResub + ' resubmitted</span>' : '') +
            (tMark - tResub > 0 ? '<span class="wk-bubble">' + (tMark - tResub) + ' to mark</span>' : '') + '</span>' +
            topicActions + '</div>';
          if (open) {
            if (!rows.length) h += '<div class="cr-empty">' + (isAdmin && !S.monitoringOnly && !opts.audience ? 'No assignments in this topic yet. Use \u201cPrepare assignment\u201d above.' : 'No assignments posted to this audience yet.') + '</div>';
            /* Card per item, like Exam Management: main actions up front, the rarer ones in More. */
            var X = global.PaisleyExamCards; X.style();
            h += '<div class="wx-list wx-compact">' + rows.map(function (it) {
              var cnt = counts(it), due = dueOf(it, 'assignment'), id = it.id;
              var isLesson = it.isClasswork === true;
              var toMark = cnt.toGrade || 0, resub = cnt.resub || 0;
              var subBits = [isLesson ? 'Classwork' : 'Homework', it.tutorName || ''].filter(Boolean).map(function (x) { return esc(x); });
              if (global.WorkTools && global.WorkTools.toolName(it)) subBits.push(global.WorkTools.toolName(it));
              return X.card({
                title: it.title, subHtml: subBits.join(' · '), state: itemPill(it), toMark: toMark, resub: resub,
                lead: '<span class="wx-icon"><i class="fas ' + (isLesson ? 'fa-book-open' : 'fa-clipboard-check') + '"></i></span>',
                meta: [['fa-calendar-day', 'Due', due ? U.fmtDateTime(due) : 'No deadline']], cnt: cnt,
                aud: audChips(it),
                main: [
                  '<button type="button" class="cr-btn sm primary" data-a="detail" data-id="' + esc(id) + '"><i class="fas fa-inbox"></i> ' + (toMark ? 'Open and mark' : 'Open') + '</button>',
                  global.WorkTools ? '<button type="button" class="cr-btn sm" data-a="preview" data-id="' + esc(id) + '" title="See it as students see it. Read-only, with downloads."><i class="fas fa-eye"></i> Preview</button>' : '',
                  !isAdmin ? U.releaseBtnHtml(it, user.uid, 'data-a="release" data-id="' + esc(id) + '"') : '',
                  !S.monitoringOnly ? '<button type="button" class="cr-btn sm" data-a="renew" data-id="' + esc(id) + '" title="Open hand-ins again so students can hand in more work (e.g. the next questions). Earlier work and marks are kept."><i class="fas fa-rotate-right"></i> Renew</button>' : ''
                ],
                side: [canEdit(it) && !isLesson ? '<button type="button" class="cr-btn sm" data-a="edit" data-id="' + esc(id) + '"><i class="fas fa-pen"></i> Edit</button>' : ''],
                more: isAdmin ? [
                  X.item('withdraw', id, 'fa-eye-slash', 'Withdraw', 'warn', 'Removes it from every tutor, student and parent portal. Keeps the item so you can post it again.'),
                  !isLesson ? X.item('del', id, 'fa-trash', 'Delete for good', 'danger', 'Permanently deletes it, its files and the hand-ins') : ''
                ] : []
              });
            }).join('') + '</div>';
          }
          h += '</div>';
        });
      }
      root.innerHTML = h;
      fillBoardSwitcher();
    }

    async function openDetail(it) {
      var m = U.openModal({ title: it.title, wide: true });
      
      m.foot.innerHTML = 
        (isAdmin ? '<button type="button" class="cr-btn" data-a="wd-here" style="margin-right:.4rem;border-color:#D98A00;color:#9A6200;background:#FFF8E6"><i class="fas fa-eye-slash"></i> Withdraw</button>' : '') +
        (isAdmin && opts.audience !== 'selfled' && (kind === 'exam' || !it.isClasswork) ? '<button type="button" class="cr-btn danger" data-a="del-here" style="margin-right:auto;border-color:#E74C3C;color:#E74C3C;background:#fff"><i class="fas fa-trash"></i> Delete</button>' : (isAdmin ? '<span style="margin-right:auto"></span>' : '')) +
        (!isAdmin && kind !== 'exam' ? U.releaseBtnHtml(it, user.uid, 'data-a="release-here" style="margin-right:auto;"', U.releasedByMe(it, user.uid) ? ' ' : 'primary') : (!isAdmin ? '<span style="margin-right:auto"></span>' : '')) +
        (kind !== 'exam' && !S.monitoringOnly ? '<button type="button" class="cr-btn" data-a="renew-here" title="Open hand-ins again so students can hand in more work"><i class="fas fa-rotate-right"></i> Renew</button>' : '') +
        (global.WorkTools ? '<button type="button" class="cr-btn" data-a="preview-here" title="See it as students see it. Read-only, with downloads."><i class="fas fa-eye"></i> Preview</button>' : '') +
        '<button type="button" class="cr-btn" data-a="close">Close</button>';
      m.foot.querySelector('[data-a="close"]').onclick = function () { m.close(); };
      var pvHere = m.foot.querySelector('[data-a="preview-here"]');
      if (pvHere) pvHere.onclick = function () { global.WorkTools.previewItem(it, { kind: kind === 'exam' ? 'exam' : (it.isClasswork ? 'lesson' : 'assignment') }); };
      var renewHere = m.foot.querySelector('[data-a="renew-here"]');
      if (renewHere) renewHere.onclick = function () { renewItem(it, user, function () { paint(); refresh(); }); };
      var delHere = m.foot.querySelector('[data-a="del-here"]');
      if (delHere) delHere.onclick = async function () { var ok = await deleteItem(it); if (ok) m.close(); };
      var wdHere = m.foot.querySelector('[data-a="wd-here"]');
      if (wdHere) wdHere.onclick = async function () { var ok = await withdrawItem(it); if (ok) m.close(); };
      var relBtn = m.foot.querySelector('[data-a="release-here"]');
      if (relBtn) relBtn.onclick = function () {
        global.WorkUI.openRelease(it, user, function () {
          relBtn.className = 'cr-btn cr-released';
          relBtn.title = 'Released. Click to release again.';
          relBtn.innerHTML = '<i class="fas fa-circle-check"></i> Released';
          it.releaseLog = (it.releaseLog || []).concat({ by: user.uid });
        });
      };

      async function paint() {
        m.body.innerHTML = '<div class="cr-empty">Loading\u2026</div>';
        var subs = {};
        try {
          if (kind === 'exam') {
            var sn = await flatExamSubmissionsRef(it.cid, it.id).get();
            sn.docs.forEach(function (d) { subs[d.id] = Object.assign({ id: d.id }, d.data()); });
          } else {
            var k = it.isClasswork ? 'lesson' : 'assignment';
            var sn2 = await coll(it.cid, it.tid, k).doc(it.id).collection('submissions').get();
            sn2.docs.forEach(function (d) { subs[d.id] = Object.assign({ id: d.id }, d.data()); });
          }
        } catch (e) { m.body.innerHTML = '<div class="cr-empty">Could not load: ' + esc(e.message || e) + '</div>'; return; }

        var aud = expectedAudience(it);

        var head = '<div style="margin-bottom:.8rem">' +
          '<div class="cr-note"><b>' + esc(it.subjectName || '') + '</b>' +
            (kind === 'exam' ? ' \u00b7 ' + esc(it.examType || '') : ' \u00b7 ' + esc(it.topicTitle || '')) + '<br>' +
            (kind === 'exam'
              ? 'Exam date: ' + esc(it.examDate ? U.fmtDateTime(U.toDate(it.examDate)) : '—') + '<br>' +
                'Submissions by: ' + esc(it.submissionDeadline ? U.fmtDateTime(U.toDate(it.submissionDeadline)) : '—') + '<br>' +
                windowState(it).label
              : (it.dueAt ? 'Deadline: ' + esc(U.fmtDateTime(U.toDate(it.dueAt))) : 'No deadline')) +
          '</div>' +
          '<div class="wk-chips" style="margin-top:.5rem">' + itemPill(it) +
            (kind === 'exam' ? examPaperLinks(it) : '') +
            (!it.isClasswork ? attLinksHtml(it) : '') +
            ((isAdmin && !it.isClasswork) ? '<button type="button" class="cr-btn sm" data-a="grant"><i class="fas fa-user-shield"></i> Grant grading rights</button>' : '') +
          '</div>' +
          (it.requirements ? '<div class="wk-box" style="margin-top:.6rem">' + esc(it.requirements) + '</div>' : '') +
          (it.description && !it.isClasswork ? '<div class="wk-box" style="margin-top:.6rem">' + esc(it.description) + '</div>' : '') +
        '</div>';

        function rankOf(sub, st) {
          if (!sub) return 4;
          if (st.k === 'submitted') return st.resub ? 0 : 1;
          if (st.k === 'corrections') return 2;
          if (st.k === 'graded') return 3;
          return 4;
        }
        function msOfSub(sub) { var t = sub && (sub.submittedAt || sub.updatedAt); t = t && U.toDate ? U.toDate(t) : null; return t ? t.getTime() : 0; }
        var GROUP = {
          0: 'Resubmitted \u2013 corrected work to grade', 1: 'New hand-ins to grade',
          2: 'Sent back for corrections \u2013 waiting on the student', 3: 'Graded', 4: 'Not handed in'
        };
        var ordered = aud.map(function (s) {
          var sub = subs[s.id] || null, st = workState(it, sub, kind, global.PaperHandIns.isFlagged(s, subjectOf(it)));
          return { s: s, sub: sub, st: st, rank: rankOf(sub, st) };
        }).sort(function (a, b) {
          if (a.rank !== b.rank) return a.rank - b.rank;
          if (a.rank <= 1) return msOfSub(a.sub) - msOfSub(b.sub);
          return String(a.s.name || '').localeCompare(String(b.s.name || ''));
        });
        var lastRank = -1;
        var rows = ordered.map(function (o) {
          var s = o.s, sub = o.sub, st = o.st;
          var canGrade = sub && sub.status !== 'In progress' && !global.PaperHandIns.isPaperSub(sub);
          var ri = subRound(sub);
          var prevN = ri.history.length;
          var grp = '';
          if (o.rank !== lastRank) {
            grp = '<tr class="wk-grp r' + o.rank + '"><td colspan="5">' + esc(GROUP[o.rank]) + '</td></tr>';
            lastRank = o.rank;
          }
          var when = sub && (sub.submittedAt || sub.updatedAt) ? esc(U.fmtDateTime(sub.submittedAt || sub.updatedAt)) : '\u2014';
          var whenCell = when;
          if (sub && st.k === 'submitted' && st.resub) whenCell = '<b>Resubmitted</b><br>' + when;
          else if (sub && st.k === 'submitted') whenCell = '<b>First hand-in</b><br>' + when;
          var upLabel = st.k === 'submitted' && st.resub ? 'Attempt ' + st.round + ' upload' : 'Student\u2019s upload';
          return grp + '<tr>' + global.PaperHandIns.checkCell(s) +
            '<td><b>' + esc(s.name || s.email || s.id) + '</b>' + global.PaperHandIns.chip(s, subjectOf(it)) + '</td>' +
            '<td>' + pill(st.cls, st.text, st.icon) + (prevN && st.k !== 'graded' ? '<div class="cr-note" style="margin-top:.25rem">' + prevN + ' earlier attempt' + (prevN === 1 ? '' : 's') + ' sent back</div>' : '') + '</td>' +
            '<td>' + whenCell + '</td>' +
            '<td>' +
              (sub && sub.fileUrl ? '<a class="cr-btn sm" href="' + esc(sub.fileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-file"></i> ' + esc(upLabel) + '</a>' : '') +
              (global.WorkTools && global.WorkTools.hasBoard(sub) ? '<button type="button" class="cr-btn sm" data-a="board" data-s="' + esc(s.id) + '" title="Open their board, already checked"><i class="fas fa-chalkboard"></i> iBoard</button>' : '') +
              (global.WorkTools && global.WorkTools.hasCode(sub) ? '<button type="button" class="cr-btn sm" data-a="code" data-s="' + esc(s.id) + '" title="Open and run the code"><i class="fas fa-code"></i> Code</button>' : '') +
              (sub && sub.gradedFileUrl ? '<a class="cr-btn sm" href="' + esc(sub.gradedFileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-circle-check"></i> ' + (st.k === 'submitted' && st.resub ? 'Last marked copy' : 'Graded copy') + '</a>' : '') +
              global.PaperHandIns.rowButtons(s, sub, subjectOf(it)) +
              (prevN ? '<button type="button" class="cr-btn sm" data-a="hist" data-s="' + esc(s.id) + '"><i class="fas fa-clock-rotate-left"></i> Previous attempts (' + prevN + ')</button>' : '') +
              (canGrade
                ? (kind === 'exam'
                    ? '<button type="button" class="cr-btn sm primary" data-a="grade-flat" data-s="' + esc(s.id) + '"><i class="fas fa-pen-nib"></i> ' + (sub.status === 'Graded' || sub.status === 'Corrections' ? 'Review' : (st.resub ? 'Grade resubmission' : 'Grade')) + '</button>'
                    : (global.InkGrader
                        ? '<button type="button" class="cr-btn sm primary" data-a="grade-ink" data-s="' + esc(s.id) + '"><i class="fas fa-pen-nib"></i> ' + (sub.status === 'Graded' || sub.status === 'Corrections' ? 'Review' : (st.resub ? 'Grade resubmission' : 'Grade')) + '</button>'
                        : ''))
                : '') +
            '</td>' +
          '</tr>';
        }).join('');

        m.body.innerHTML = head + (aud.length
          ? global.PaperHandIns.panelHtml() + '<div class="cr-table-wrap"><table class="cr-table wk-tbl" style="min-width:560px"><thead><tr><th></th><th>Student</th><th>State</th><th>Handed in</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : '<div class="cr-empty">No students are assigned to this item.</div>');

        global.PaperHandIns.wire(m.body, {
          col: kind === 'exam' ? flatExamSubmissionsRef(it.cid, it.id) : coll(it.cid, it.tid, it.isClasswork ? 'lesson' : 'assignment').doc(it.id).collection('submissions'),
          students: aud, subs: subs, user: user, subjectId: subjectOf(it),
          onDone: async function () { await refresh(); paint(); }
        });

        Array.prototype.forEach.call(m.body.querySelectorAll('[data-a="hist"]'), function (b) {
          b.onclick = function () {
            var sid = b.dataset.s, stu = aud.filter(function (x) { return x.id === sid; })[0] || {};
            openHistory(stu.name || (subs[sid] && subs[sid].studentName) || 'Student', subs[sid]);
          };
        });

        var gb = m.body.querySelector('[data-a="grant"]'); if (gb) gb.onclick = function () { openGrant(it); };

        Array.prototype.forEach.call(m.body.querySelectorAll('[data-a="grade-flat"]'), function (b) {
          b.onclick = function () {
            var sid = b.dataset.s, sub = subs[sid], stu = aud.filter(function (x) { return x.id === sid; })[0] || {};
            openGradeFlatExamInk({
              cid: it.cid, exam: it, student: Object.assign({ id: sid }, stu), sub: sub, user: user,
              onDone: async function () { await refresh(); paint(); }
            });
          };
        });

        function gradeInk(sid, btn) {
          var sub = subs[sid], stu = aud.filter(function (x) { return x.id === sid; })[0] || {};
          if (!global.InkGrader) { alert('The grading workspace did not load. Refresh the page and try again.'); return; }
          var col = it.isClasswork ? 'lessons' : 'assignments';
          var label = btn ? btn.innerHTML : '';
          if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Opening'; }
          /* Code with no uploaded file is marked as a PDF of the code. */
          var srcP = global.WorkTools ? global.WorkTools.inkSource(sub, it, stu.name || sub.studentName) : Promise.resolve(null);
          srcP.catch(function (e) { console.warn('code pdf:', e); return null; }).then(function (source) {
            if (btn) { btn.disabled = false; btn.innerHTML = label; }
            global.InkGrader.open({
              docRef: U.clsRef(it.cid).collection('topics').doc(it.tid).collection(col).doc(it.id).collection('submissions').doc(sid),
              data: Object.assign({ studentName: stu.name || sub.studentName }, sub), item: it, cid: it.cid, itemId: it.id, user: user, kind: it.isClasswork ? 'lesson' : 'assignment',
              source: source || undefined,
              onDone: async function () { await refresh(); paint(); }
            });
          });
        }
        Array.prototype.forEach.call(m.body.querySelectorAll('[data-a="grade-ink"]'), function (b) {
          b.onclick = function () { gradeInk(b.dataset.s, b); };
        });
        Array.prototype.forEach.call(m.body.querySelectorAll('[data-a="board"]'), function (b) {
          b.onclick = function () {
            var sid = b.dataset.s, sub = subs[sid], stu = aud.filter(function (x) { return x.id === sid; })[0] || {};
            var canMark = !!(sub && sub.status !== 'In progress' && !global.PaperHandIns.isPaperSub(sub) && kind !== 'exam' && global.InkGrader);
            global.WorkTools.openBoardView({ sub: sub, item: it, studentName: stu.name || sub.studentName, onMark: canMark ? function () { gradeInk(sid); } : null });
          };
        });
        Array.prototype.forEach.call(m.body.querySelectorAll('[data-a="code"]'), function (b) {
          b.onclick = function () {
            var sid = b.dataset.s, sub = subs[sid], stu = aud.filter(function (x) { return x.id === sid; })[0] || {};
            var canMark = !!(sub && sub.status !== 'In progress' && !global.PaperHandIns.isPaperSub(sub) && kind !== 'exam' && global.InkGrader);
            global.WorkTools.openCodeView({ sub: sub, item: it, studentName: stu.name || sub.studentName, onMark: canMark ? function () { gradeInk(sid); } : null });
          };
        });
      }
      paint();
    }

    function openHistory(name, sub) {
      var hm = U.openModal({ title: 'Previous attempts \u2014 ' + name });
      var h = (sub && Array.isArray(sub.history) ? sub.history : []).slice().sort(function (a, b) { return (a.round || 0) - (b.round || 0); });
      function safe(u) { return /^https:\/\//.test(String(u || '')); }
      hm.body.innerHTML = h.length ? h.map(function (e) {
        var ren = e.outcome === 'Renewed', sc = e.grade != null ? ' (' + e.grade + (e.maxScore != null ? '/' + e.maxScore : '') + ')' : '';
        return '<div class="wk-sec corr" style="margin-bottom:.8rem"><h4><i class="fas ' + (ren ? 'fa-rotate-right' : 'fa-rotate-left') + '"></i> Attempt ' + esc(e.round || '?') + ' \u2014 ' + (ren ? 'marked' + esc(sc) + ', then renewed' + (e.note ? ': ' + esc(e.note) : '') : 'sent back for corrections') +
          (e.at ? ' \u00b7 ' + esc(U.fmtDateTime(new Date(e.at))) : '') + '</h4>' +
          (e.studentText ? '<div class="wk-box">' + esc(e.studentText) + '</div>' : '') +
          '<div class="wk-chips" style="margin:.4rem 0">' +
            (safe(e.studentFileUrl) ? '<a class="cr-btn sm" href="' + esc(e.studentFileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-file"></i> Student\u2019s upload</a>' : '') +
            (safe(e.markedFileUrl) ? '<a class="cr-btn sm" href="' + esc(e.markedFileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-file-pen"></i> My marked copy</a>' : '') +
          '</div>' +
          '<div class="wk-fb"><b>Feedback given' + (e.gradedByName ? ' by ' + esc(e.gradedByName) : '') + ':</b><br>' + esc(e.feedback || '(none)') + '</div></div>';
      }).join('') : '<div class="cr-empty">No earlier attempts recorded.</div>';
      hm.foot.innerHTML = '<button type="button" class="cr-btn" data-a="x">Close</button>';
      hm.foot.querySelector('[data-a="x"]').onclick = function () { hm.close(); };
    }

    function openGrant(it) {
      var m = U.openModal({ title: 'Grant grading rights' });
      m.body.innerHTML = '<div class="cr-note" style="margin-bottom:.7rem">Choose a tutor who may see and mark this ' + (kind === 'exam' ? 'exam' : 'assignment') + '. It then appears in their \u201cGranted to me\u201d list.</div><div class="cr-field"><label>Tutor</label><select id="gTutor"><option value="">Loading\u2026</option></select></div>';
      m.foot.innerHTML = '<span class="cr-err" id="gErr"></span><button type="button" class="cr-btn" data-a="cancel">Cancel</button><button type="button" class="cr-btn primary" data-a="go"><i class="fas fa-user-shield"></i> Grant</button>';
      var tsel = m.body.querySelector('#gTutor'), tut = {};
      getAllTutorAccounts().then(function (snap) {
        tsel.innerHTML = '<option value="">Choose a tutor</option>' + snap.docs.map(function (d) { tut[d.id] = d.data(); return '<option value="' + esc(d.id) + '">' + esc(d.data().name || d.data().email) + '</option>'; }).join('');
      });
      m.foot.querySelector('[data-a="cancel"]').onclick = function () { m.close(); };
      m.foot.querySelector('[data-a="go"]').onclick = async function () {
        var id = tsel.value; if (!id) { m.foot.querySelector('#gErr').textContent = 'Choose a tutor.'; return; }
        try {
          var type = kind === 'exam' ? 'exam' : 'homework';
          await grantGradingRight(type, it.id, id, tut[id].name || '', user.uid);
          var taskPath = (kind === 'exam' && it.flat)
            ? 'classrooms/' + it.cid + '/exams/' + it.id
            : 'classrooms/' + it.cid + '/topics/' + it.tid + '/' + collName(kind) + '/' + it.id;
          await db.collection('gradingGrants').doc(gradingGrantId(type, it.id, id)).update({ taskPath: taskPath, taskTitle: it.title });
          m.close(); alert('Grading rights granted.');
        } catch (e) { m.foot.querySelector('#gErr').textContent = e.message || String(e); }
      };
    }

    function openAddClassroom() {
      if (!isAdmin) return;
      var m = U.openModal({ title: 'Add classroom' });
      m.body.innerHTML = '<div class="cr-field"><label>Key Stage</label><select id="nKs">' + U.KEY_STAGES.map(function (k) { return '<option value="' + esc(k) + '">' + esc(k) + '</option>'; }).join('') + '</select></div>' +
        '<div class="cr-row2"><div class="cr-field"><label>Year</label><select id="nYear"></select></div><div class="cr-field"><label>Subject</label><select id="nSub"></select></div></div>' +
        '<div class="cr-field"><label>Exam board</label><select id="nBoard">' + U.boardOptionsHtml(U.DEFAULT_BOARD, false) + '</select></div>' +
        '<div class="cr-note">A classroom is one subject for one Year on one exam board.</div>';
      m.foot.innerHTML = '<span class="cr-err" id="nErr"></span><button type="button" class="cr-btn" data-a="cancel">Cancel</button><button type="button" class="cr-btn primary" data-a="create">Open classroom</button>';
      var ks = m.body.querySelector('#nKs'), yr = m.body.querySelector('#nYear'), sb = m.body.querySelector('#nSub');
      function fill() {
        yr.innerHTML = lmzYearsForKeyStage(ks.value).map(function (y) { return '<option value="' + y + '">Year ' + y + '</option>'; }).join('');
        sb.innerHTML = lmzSubjectsForKeyStage(ks.value).map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join('');
      }
      ks.onchange = fill; fill();
      m.foot.querySelector('[data-a="cancel"]').onclick = function () { m.close(); };
      m.foot.querySelector('[data-a="create"]').onclick = async function () {
        this.disabled = true;
        try { var c = await U.ensureClassroom(sb.value, ks.value, yr.value, user, m.body.querySelector('#nBoard').value); m.close(true); S.classrooms = null; await openClass(c.id); }
        catch (e) { m.foot.querySelector('#nErr').textContent = 'Could not create: ' + (e.message || e); this.disabled = false; }
      };
    }

    function openTopicModal() {
      if (!isAdmin) return;
      var m = U.openModal({ title: 'Add topic' });
      m.body.innerHTML = '<div class="cr-field"><label>Topic title</label><input type="text" id="tT" maxlength="200" placeholder="e.g. Algebra"></div>';
      m.foot.innerHTML = '<span class="cr-err" id="tE"></span><button type="button" class="cr-btn" data-a="cancel">Cancel</button><button type="button" class="cr-btn primary" data-a="save">Add topic</button>';
      m.foot.querySelector('[data-a="cancel"]').onclick = function () { m.close(); };
      m.foot.querySelector('[data-a="save"]').onclick = async function () {
        var t = m.body.querySelector('#tT').value.trim(); if (!t) { m.foot.querySelector('#tE').textContent = 'Enter a title.'; return; }
        var max = S.topics.reduce(function (a, x) { return Math.max(a, x.order || 0); }, 0);
        try {
          await U.clsRef(S.cls.id).collection('topics').add({ title: t, description: '', order: max + 1, createdAt: FV().serverTimestamp(), createdBy: user.uid });
          m.close(true); await refresh();
        } catch (e) { m.foot.querySelector('#tE').textContent = e.message || String(e); }
      };
    }

    function isLive(d) {
      if (!d) return false;
      var a = effAudiences(d);
      return a.online === true || a.remote === true || a.tuition === true || a.selfled === true || a.tutors === true ||
        (Array.isArray(d.releasedTo) && d.releasedTo.length > 0) || (Array.isArray(d.releasedParents) && d.releasedParents.length > 0);
    }

    async function setResourceHidden(type, id, hidden) {
      var t = type === 'lesson' ? 'classwork' : (type === 'assignment' ? 'homework' : '');
      if (!t || !id) return;
      try {
        var ref = db.collection('classroomResources').doc('wk_' + t + '_' + id);
        var snap = await ref.get();
        if (!snap.exists) return;
        await ref.update(hidden
          ? { withdrawn: true, withdrawnAt: FV().serverTimestamp() }
          : { withdrawn: false });
      } catch (e) { console.warn('resource visibility skipped:', e && (e.code || e.message)); }
    }

    async function withdrawCore(it, type, subj) {
      var isFlat = type === 'exam';
      var itemRef = isFlat ? flatExamRef(it.cid, it.id) : coll(it.cid, it.tid, type).doc(it.id);
      var sn = await itemRef.collection('submissions').get();
      if (!isLive(it) && !sn.size) return { changed: false, handins: 0 };

      var own = [
        'classroom-files/' + subj + '/' + it.cid + '/' + (isFlat ? 'exams/' : '') + it.id + '/',
        'graded-submissions/' + subj + '/' + it.cid + '/' + it.id + '/'
      ];
      function ownFile(p) { p = String(p || ''); return !!subj && own.some(function (pre) { return p.indexOf(pre) === 0; }); }
      var paths = [];
      sn.docs.forEach(function (d) {
        var x = d.data() || {};
        if (ownFile(x.storagePath)) paths.push(x.storagePath);
        if (ownFile(x.gradedStoragePath)) paths.push(x.gradedStoragePath);
        (x.files || x.attachments || []).forEach(function (f) { if (f && ownFile(f.storagePath)) paths.push(f.storagePath); });
      });
      for (var i = 0; i < sn.docs.length; i += 400) {
        var b = db.batch();
        sn.docs.slice(i, i + 400).forEach(function (d) { b.delete(d.ref); });
        await b.commit();
      }

      await itemRef.update({
        audiences: { online: false, remote: false, tuition: false, tutors: false },
        releasedTo: [], releasedParents: [],
        withdrawnAt: firebase.firestore.FieldValue.serverTimestamp(),
        withdrawnBy: user.uid
      });

      try {
        var ids = [it.cid + '/' + (it.tid || '') + '/' + it.id, it.cid + '/' + it.id];
        for (var q = 0; q < ids.length; q++) {
          var ns = await db.collection('personalNotifications').where('relatedEntityId', '==', ids[q]).get();
          for (var j = 0; j < ns.docs.length; j += 400) {
            var nb = db.batch();
            ns.docs.slice(j, j + 400).forEach(function (d) { nb.delete(d.ref); });
            await nb.commit();
          }
        }
      } catch (ne) { console.warn('notification cleanup skipped:', ne && (ne.code || ne.message)); }

      await setResourceHidden(type, it.id, true);
      await Promise.all(paths.map(function (pth) { return firebase.storage().ref(pth).delete().catch(function () {}); }));
      return { changed: true, handins: sn.size };
    }

    function subjectOf(it) {
      return (S.cls && S.cls.subjectId) || String((String(it.cid).match(/^(.*?)_y\d+/) || [])[1] || '');
    }

    async function withdrawItem(it) {
      if (!isAdmin) { alert('Only the Studio Desk (admin) can withdraw work.'); return false; }
      var isFlat = kind === 'exam';
      var isLesson = !isFlat && it.isClasswork === true;
      var type = isFlat ? 'exam' : (isLesson ? 'lesson' : 'assignment');
      var cnt = Object.keys(S.subs[it.id] || {}).length;
      var handins = cnt ? (cnt + ' handed-in piece' + (cnt === 1 ? '' : 's') + ' of student work and their graded copies') : 'any student hand-ins and graded copies';
      var what = isFlat ? 'exam' : (isLesson ? 'classwork' : 'homework');
      var msg = 'WITHDRAW \u201c' + it.title + '\u201d from tutors, students and parents?\n\n' +
        'It disappears from every portal straight away, and ' + handins + ' for it are cleared so it starts fresh.\n\n' +
        'The ' + what + ' itself, its text and attached files are KEPT in the Studio Desk. You can post it again from Classroom \u2192 Publish.';
      if (!await PaisleyUI.confirm(msg, { title: 'Withdraw ' + what + '?', confirmLabel: 'Yes, withdraw', danger: true })) return false;
      try {
        PaisleyUI.loader.show('Withdrawing', 'Removing it from tutors, students and parents.');
        await withdrawCore(Object.assign({}, it), type, subjectOf(it));
        PaisleyUI.loader.hide(true);
        S.view = 'active';
        await refresh();
        PaisleyUI.toast('Withdrawn. Nobody can see it now.', 'success');
        return true;
      } catch (e) { PaisleyUI.loader.hide(true); alert('Could not withdraw: ' + (e.message || e)); return false; }
    }

    function filteredClassrooms() {
      return (S.classrooms || []).filter(function (c) {
        var f = S.filters;
        if ((opts.audience === 'tuition') !== /^CBC\b/i.test(String(c.keyStage || ''))) return false;
        return (!f.subject || c.subjectId === f.subject) && (!f.ks || c.keyStage === f.ks) && (!f.year || String(c.year) === f.year) && (!f.board || U.boardOf(c) === f.board);
      });
    }

    async function withdrawAll() {
      if (!isAdmin) return;
      var list = filteredClassrooms();
      if (!list.length) { alert('No classrooms are listed, so there is nothing to withdraw.'); return; }
      var scope = (S.filters.subject || S.filters.ks || S.filters.year || S.filters.board)
        ? 'the ' + list.length + ' classroom' + (list.length === 1 ? '' : 's') + ' matching your current filters'
        : 'ALL ' + list.length + ' classroom' + (list.length === 1 ? '' : 's');
      var what = kind === 'exam' ? 'every exam' : 'all classwork and homework';
      var typed = await PaisleyUI.prompt(
        'START FRESH: this withdraws ' + what + ' in ' + scope + ' from every tutor, student and parent portal.\n\n' +
        'Student hand-ins and graded copies for that work are cleared. The prepared work itself is kept in the Studio Desk, so you can post anything again from Classroom \u2192 Publish.\n\n' +
        'Type WITHDRAW to confirm.',
        { title: 'Withdraw everything?', placeholder: 'WITHDRAW', confirmLabel: 'Withdraw all', danger: true });
      if (typed == null) return;
      if (String(typed).trim().toUpperCase() !== 'WITHDRAW') { alert('Nothing was changed because WITHDRAW was not typed.'); return; }

      var stats = { items: 0, handins: 0, errors: [] };
      try {
        PaisleyUI.loader.show('Withdrawing', 'Starting\u2026');
        for (var ci = 0; ci < list.length; ci++) {
          var c = list[ci], subj = c.subjectId;
          PaisleyUI.loader.update('Withdrawing', 'Classroom ' + (ci + 1) + ' of ' + list.length + ' \u00b7 ' + U.displayName(c) + ' Year ' + c.year);
          try {
            var jobs = [];
            if (kind === 'exam') {
              var es = await flatExamsRef(c.id).get();
              es.docs.forEach(function (d) { jobs.push([Object.assign({ id: d.id, cid: c.id, flat: true }, d.data()), 'exam']); });
            } else {
              var topics = await U.loadTopics(c.id);
              for (var ti = 0; ti < topics.length; ti++) {
                var types = ['assignment', 'lesson'];
                for (var yi = 0; yi < types.length; yi++) {
                  var ds = await coll(c.id, topics[ti].id, types[yi]).get();
                  ds.docs.forEach(function (d) { jobs.push([Object.assign({ id: d.id, tid: topics[ti].id, cid: c.id }, d.data()), types[yi]]); });
                }
              }
            }
            for (var ji = 0; ji < jobs.length; ji++) {
              try {
                var r = await withdrawCore(jobs[ji][0], jobs[ji][1], subj);
                if (r.changed) { stats.items++; stats.handins += r.handins; }
              } catch (ie) { stats.errors.push((jobs[ji][0].title || jobs[ji][0].id) + ': ' + (ie.message || ie)); }
            }
          } catch (ce) { stats.errors.push(U.displayName(c) + ' Year ' + c.year + ': ' + (ce.message || ce)); }
        }
      } finally { PaisleyUI.loader.hide(true); }
      alert('Done. Withdrew ' + stats.items + ' item' + (stats.items === 1 ? '' : 's') + ' and cleared ' + stats.handins + ' hand-in' + (stats.handins === 1 ? '' : 's') + '. Tutors, students and parents no longer see them.' +
        (stats.errors.length ? '\n\nCould not withdraw ' + stats.errors.length + ' item(s):\n' + stats.errors.slice(0, 6).join('\n') : ''));
    }

    async function deleteItem(it) {
      if (!isAdmin) { alert('Only the Studio Desk (admin) can delete work.'); return false; }
      if (kind !== 'exam' && it.isClasswork === true) return withdrawItem(it);
      var isFlat = kind === 'exam';
      var itemRef = isFlat ? flatExamRef(it.cid, it.id) : coll(it.cid, it.tid, 'assignment').doc(it.id);
      var subCol = itemRef.collection('submissions');
      var cnt = Object.keys(S.subs[it.id] || {}).length;
      var handins = cnt ? (cnt + ' handed-in piece' + (cnt === 1 ? '' : 's') + ' of student work and their graded copies') : 'any student hand-ins';
      var msg = 'DELETE \u201c' + it.title + '\u201d PERMANENTLY?\n\nThis erases the ' + (isFlat ? 'exam' : 'homework') + ' itself, the text and files attached to it, its tutor resources and ' + handins + '.\n\n' +
        'Your classroom, topics and lesson notes are NOT touched.\n\nThis cannot be undone. To just take it away from tutors and students and keep it, use Withdraw instead.';
      if (!await PaisleyUI.confirm(msg, { title: 'Delete permanently?', confirmLabel: 'Yes, delete it', danger: true })) return false;
      try {
        var subj = subjectOf(it);
        var own = [
          'classroom-files/' + subj + '/' + it.cid + '/' + (isFlat ? 'exams/' : '') + it.id + '/',
          'graded-submissions/' + subj + '/' + it.cid + '/' + it.id + '/'
        ];
        function ownFile(p) { p = String(p || ''); return !!subj && own.some(function (pre) { return p.indexOf(pre) === 0; }); }
        var sn = await subCol.get();
        var paths = [];
        sn.docs.forEach(function (d) {
          var x = d.data() || {};
          if (ownFile(x.storagePath)) paths.push(x.storagePath);
          if (ownFile(x.gradedStoragePath)) paths.push(x.gradedStoragePath);
        });
        if (ownFile(it.attachedPdfPath)) paths.push(it.attachedPdfPath);
        examPapersOf(it).forEach(function (p) { if (p.path && ownFile(p.path) && paths.indexOf(p.path) === -1) paths.push(p.path); });
        if (ownFile(it.examPdfPath) && paths.indexOf(it.examPdfPath) === -1) paths.push(it.examPdfPath);
        (it.attachments || []).forEach(function (a) { if (a && ownFile(a.storagePath)) paths.push(a.storagePath); });
        for (var i = 0; i < sn.docs.length; i += 400) {
          var b = db.batch();
          sn.docs.slice(i, i + 400).forEach(function (d) { b.delete(d.ref); });
          await b.commit();
        }
        await itemRef.delete();
        try {
          var ids = [it.cid + '/' + (it.tid || '') + '/' + it.id, it.cid + '/' + it.id];
          for (var q = 0; q < ids.length; q++) {
            var ns = await db.collection('personalNotifications').where('relatedEntityId', '==', ids[q]).get();
            for (var j = 0; j < ns.docs.length; j += 400) {
              var nb = db.batch();
              ns.docs.slice(j, j + 400).forEach(function (d) { nb.delete(d.ref); });
              await nb.commit();
            }
          }
        } catch (ne) { console.warn('notification cleanup skipped:', ne && (ne.code || ne.message)); }
        try { if (!isFlat && global.ResourcesUI && global.ResourcesUI.removeWork) await global.ResourcesUI.removeWork('homework', it.id); } catch (re) {}
        await Promise.all(paths.map(function (pth) { return firebase.storage().ref(pth).delete().catch(function () {}); }));
        S.view = 'active';
        await refresh();
        return true;
      } catch (e) { alert('Could not delete: ' + (e.message || e)); return false; }
    }

    async function renderLegacy() {
      if (!isAdmin) return;
      var host = root.querySelector('#wkLegacy');
      host.innerHTML = '<div class="cr-panel"><h4 style="margin:0 0 .4rem;color:var(--brand-deep,#245F5A)">Move legacy ' + (kind === 'exam' ? 'exams' : 'homework') + ' into the classroom tree</h4>' +
        '<div class="cr-note" style="margin-bottom:.7rem">The old lists below stay readable and are never deleted. The migration copies homework, exams and submissions under \u201cEarlier homework and exams\u201d. Running it again is safe: nothing already moved is touched, and no one is emailed.</div>' +
        '<div class="cr-actions"><button type="button" class="cr-btn" data-a="mig" data-dry="1"><i class="fas fa-magnifying-glass"></i> Preview (no changes)</button>' +
        '<button type="button" class="cr-btn primary" data-a="mig"><i class="fas fa-right-left"></i> Run migration</button></div><pre class="wk-box wk-mono" id="wkMigOut" style="display:none;margin-top:.7rem"></pre></div>' +
        '<div class="cr-panel"><h4 style="margin:0 0 .6rem;color:var(--brand-deep,#245F5A)">Legacy ' + (kind === 'exam' ? 'exams' : 'homework') + ' (read-only)</h4><div id="wkLegacyTbl"><div class="cr-empty">Loading\u2026</div></div></div>';
      try {
        var snap = await db.collection(kind === 'exam' ? 'exams' : 'homework').get();
        var rows = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
        host.querySelector('#wkLegacyTbl').innerHTML = rows.length
          ? '<div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Title</th><th>Subject</th><th>Key Stage</th><th>' + (kind === 'exam' ? 'Type' : 'Due') + '</th><th>Status</th></tr></thead><tbody>' +
              rows.map(function (r) {
                return '<tr><td><b>' + esc(r.title || '') + '</b></td><td>' + esc(r.subject || '') + '</td><td>' + esc(U.ksShort(r.keyStage)) + '</td><td>' +
                  esc(kind === 'exam' ? (r.examMode === 'link' ? 'External' : 'Questions') : (r.dueDate || '')) + '</td><td>' + pill('b-plain', r.status || 'Posted') + '</td></tr>';
              }).join('') +
            '</tbody></table></div>'
          : '<div class="cr-empty">Nothing in the legacy list.</div>';
      } catch (e) {
        host.querySelector('#wkLegacyTbl').innerHTML = '<div class="cr-empty">Could not load: ' + esc(e.message || e) + '</div>';
      }
    }
    async function runMigration(dry, btn) {
      if (!isAdmin) return;
      var out = root.querySelector('#wkMigOut'); out.style.display = ''; out.textContent = 'Working\u2026';
      btn.disabled = true;
      try {
        var res = await firebase.functions().httpsCallable('migrateLegacyHomeworkAndExams')({ dryRun: !!dry });
        var r = res.data;
        out.textContent = (r.dryRun ? 'PREVIEW (nothing written)\n' : 'DONE\n') +
          'Homework:    ' + r.homework.created + ' to create, ' + r.homework.existing + ' already moved, ' + r.homework.skipped + ' skipped\n' +
          'Exams:       ' + r.exams.created + ' to create, ' + r.exams.existing + ' already moved, ' + r.exams.skipped + ' skipped\n' +
          'Submissions: ' + r.submissions.created + ' to create, ' + r.submissions.existing + ' already moved\n' +
          'Classrooms created: ' + r.classroomsCreated + '\n' + (r.notes.length ? '\nNotes:\n- ' + r.notes.join('\n- ') : '');
      } catch (e) { out.textContent = 'Failed: ' + (e.message || e); }
      btn.disabled = false;
    }

    function renderJobs() {
      if (!isAdmin) return;
      var jobs = [['reminder', 'Deadline reminder (24h)', 'fa-bell'], ['grace', 'Overdue + 48h extension notice', 'fa-hourglass-half'], ['report', 'Unattended Work Report', 'fa-clipboard-list'], ['overdue', 'Pending work report (24h+ overdue)', 'fa-file-circle-exclamation'], ['exam', 'Exam paper to parents (48h)', 'fa-file-pen']];
      root.querySelector('#wkJobs').innerHTML = '<div class="cr-panel"><h4 style="margin:0 0 .4rem;color:var(--brand-deep,#245F5A)">Run an automation now</h4>' +
        '<div class="cr-note" style="margin-bottom:.7rem">These jobs run every hour on their own. Use these buttons to test. Each item is only ever processed once, so pressing a button twice is harmless.</div>' +
        '<div class="cr-actions">' + jobs.map(function (j) { return '<button type="button" class="cr-btn" data-a="job" data-j="' + j[0] + '"><i class="fas ' + j[2] + '"></i> ' + j[1] + '</button>'; }).join('') + '</div>' +
        '<pre class="wk-box wk-mono" id="wkJobOut" style="display:none;margin-top:.7rem"></pre></div>';
    }
    async function runJob(j, btn) {
      if (!isAdmin) return;
      var out = root.querySelector('#wkJobOut'); out.style.display = ''; out.textContent = 'Running\u2026'; btn.disabled = true;
      try { var r = await firebase.functions().httpsCallable('runDeadlineJob')({ job: j }); out.textContent = JSON.stringify(r.data, null, 2); }
      catch (e) { out.textContent = 'Failed: ' + (e.message || e); }
      btn.disabled = false;
    }

    root.addEventListener('click', async function (e) {
      var el = e.target.closest('[data-a]'); if (!el) return;
      var a = el.dataset.a, id = el.dataset.id;
      var item = id ? S.items.filter(function (x) { return x.id === id; })[0] : null;
      try {
        if (a === 'open') openClass(id);
        else if (a === 'switch-board') { U.switchBoardTarget(S.classrooms, S.cls, el.dataset.b, user).then(function (tid) { if (tid && tid !== S.cls.id) openClass(tid); }).catch(function (err) { alert('Could not switch board: ' + (err.message || err)); }); }
        else if (a === 'back') { S.classrooms = null; loadClassrooms(); }
        else if (a === 'tab') { S.tab = el.dataset.v; renderList(); }
        else if (a === 'view') { S.view = el.dataset.v; render(); }
        else if (a === 'add-class') { if (isAdmin) openAddClassroom(); }
        else if (a === 'add-topic') { if (isAdmin) openTopicModal(); }
        else if (a === 'toggle') { S.collapsed[id] = !S.collapsed[id]; render(); }
        else if (a === 'detail' && item) openDetail(item);
        else if (a === 'preview' && item && global.WorkTools) global.WorkTools.previewItem(item, { kind: kind === 'exam' ? 'exam' : (item.isClasswork ? 'lesson' : 'assignment') });
        else if (a === 'open-granted') {
          var g = S.granted[Number(el.dataset.i)];
          if (g) {
            var c = await U.clsRef(g.cid).get();
            S.cls = Object.assign({ id: c.id }, c.data());
            await reload(); render();
            var it2 = S.items.filter(function (x) { return x.id === g.id; })[0] || g;
            openDetail(it2);
          }
        }
        else if (a === 'release' && item && kind !== 'exam') global.WorkUI.openRelease(item, user);
        else if (a === 'renew' && item) renewItem(item, user, function (n) { refresh(); alert('Renewed: ' + n + ' student' + (n === 1 ? '' : 's') + ' can hand in again.'); });
        else if (a === 'add-assignment') {
          if (!isAdmin) { alert('Assignments are prepared by the Studio Desk.'); return; }
          openPostAssignment({ cls: S.cls, topics: S.topics, topicId: id, user: user, afterSave: refresh });
        }
        else if (a === 'add-flat-exam') { if (isAdmin) openCreateExam({ cls: S.cls, user: user, afterSave: refresh }); }
        else if (a === 'edit' && item) {
          if (!canEdit(item)) { alert('Only the Studio Desk can edit prepared work.'); return; }
          if (kind === 'exam') openCreateExam({ cls: S.cls, existing: item, user: user, afterSave: refresh });
          else openPostAssignment({ cls: S.cls, topics: S.topics, existing: item, user: user, afterSave: refresh });
        }
        else if (a === 'del' && item) deleteItem(item);
        else if (a === 'withdraw' && item) withdrawItem(item);
        else if (a === 'withdraw-all') withdrawAll();
        else if (a === 'publish-exam' && item) { if (isAdmin) { await setFlatExamStatus(item.cid, item.id, { status: 'Published' }); await refresh(); } }
        else if (a === 'close-exam' && item) { if (isAdmin) { await setFlatExamStatus(item.cid, item.id, { status: 'Closed' }); await refresh(); } }
        else if (a === 'open-window' && item) { if (isAdmin) { await setFlatExamStatus(item.cid, item.id, { submissionsOpen: true }); await refresh(); } }
        else if (a === 'close-window' && item) { if (isAdmin) { await setFlatExamStatus(item.cid, item.id, { submissionsOpen: false }); await refresh(); } }
        else if (a === 'mig') { if (isAdmin) runMigration(el.dataset.dry === '1', el); }
        else if (a === 'job') { if (isAdmin) runJob(el.dataset.j, el); }
      } catch (err) { console.error(err); alert('Something went wrong: ' + (err.message || err)); }
    });
    root.addEventListener('change', function (e) {
      var f = e.target.dataset && e.target.dataset.f; if (!f) return;
      if (f === 'f-subject') S.filters.subject = e.target.value;
      if (f === 'f-ks') S.filters.ks = e.target.value;
      if (f === 'f-year') S.filters.year = e.target.value;
      if (f === 'f-board') S.filters.board = e.target.value;
      renderList();
    });

    var refreshing = false;
    async function smartRefresh() {
      if (refreshing || !root.isConnected || S.screen !== 'class' || !S.cls) return;
      refreshing = true;
      var y = window.scrollY;
      try { await reload(); render(); window.scrollTo(0, y); } catch (e) { /* keep the current view */ }
      refreshing = false;
    }
    if (window.ClassroomUI) window.ClassroomUI._refresh = smartRefresh;
    var pollTimer = setInterval(function () {
      if (!root.isConnected) { clearInterval(pollTimer); return; }
      if (document.hidden || document.querySelector('.cr-overlay, .pui-ov')) return;
      smartRefresh();
    }, 15000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && !document.querySelector('.cr-overlay, .pui-ov')) smartRefresh(); });
    loadClassrooms().then(function () {
      if (opts.focus && opts.focus.cid) openClass(opts.focus.cid, opts.focus.itemId);
    });
    return { reload: loadClassrooms };
  }

  // =========================================================
  // STUDENT SIDE FUNCTIONS
  // =========================================================

  function studentQuery(baseQuery, aud, uid, withRecipients, parentUid) {
    function run(q) {
      return q.get().then(function (snap) { return snap.docs; }).catch(function (e) {
        console.warn('student work query skipped:', e && e.code, e && e.message);
        return [];
      });
    }
    var A = 'audiences.' + aud;
    var jobs = [run(baseQuery().where(A, '==', true).where('audience', '==', 'class'))];
    if (withRecipients) {
      jobs.push(run(baseQuery().where(A, '==', true).where('recipients', 'array-contains', uid)));
      jobs.push(run(baseQuery().where('releasedTo', 'array-contains', uid)));
      if (parentUid) jobs.push(run(baseQuery().where('releasedParents', 'array-contains', parentUid)));
    }
    return Promise.all(jobs).then(function (parts) {
      var seen = {}, out = [];
      parts.forEach(function (docs) { docs.forEach(function (d) { if (!seen[d.id]) { seen[d.id] = 1; out.push(d); } }); });
      return out;
    });
  }

  async function loadStudentWork(cls, topics, uid, profile, kinds, parentUid) {
    if (!cls) return { assignments: [], lessons: [], exams: [] };
    var items = [];
    var aud = studentAud(profile || {});
    var k = kinds || ['assignments', 'lessons', 'exams'];

    if (k.indexOf('assignments') !== -1 || k.indexOf('lessons') !== -1) {
      var aParts = await Promise.all(topics.map(function(t) {
        var p = [];
        if (k.indexOf('assignments') !== -1) {
          p.push(studentQuery(function () { return coll(cls.id, t.id, 'assignment'); }, aud, uid, true, parentUid).then(function(docs) {
            return docs.map(function(d){ return Object.assign({ id: d.id, tid: t.id, cid: cls.id, kind: 'assignment', topicTitle: t.title }, d.data()); });
          }));
        }
        if (k.indexOf('lessons') !== -1) {
          var live = function () { return coll(cls.id, t.id, 'lesson').where('status', '==', 'published'); };
          /* The rules answer only for lessons sent to this student: by programme, or by name. */
          var lessonJobs = [live().where('audiences.' + aud, '==', true), live().where('releasedTo', 'array-contains', uid)]
            .concat(parentUid ? [live().where('releasedParents', 'array-contains', parentUid)] : []).map(function (q) {
              return q.get().catch(function (e) {
                console.warn('lessons query skipped:', e && e.code, e && e.message);
                return { docs: [] };
              });
            });
          p.push(Promise.all(lessonJobs).then(function (snaps) {
            var seenL = {}, outL = [];
            snaps.forEach(function (snap) {
              (snap.docs || []).forEach(function (d) {
                if (seenL[d.id]) return;
                var data = d.data();
                var a = data.audiences && typeof data.audiences === 'object'
                  ? data.audiences
                  : { online: true, remote: false, tuition: false, tutors: true };
                var allowed = a[aud] === true
                  || (Array.isArray(data.releasedTo) && data.releasedTo.indexOf(uid) !== -1)
                  || (parentUid && Array.isArray(data.releasedParents) && data.releasedParents.indexOf(parentUid) !== -1);
                if (!allowed) return;
                seenL[d.id] = 1;
                outL.push(Object.assign({ id: d.id, tid: t.id, cid: cls.id, kind: 'lesson', isClasswork: true, topicTitle: t.title }, data));
              });
            });
            return outL;
          }));
        }
        return Promise.all(p).then(function(arr){ return [].concat.apply([], arr); });
      }));
      aParts.forEach(function(p){ items = items.concat(p); });
    }

    var exams = [];
    if (k.indexOf('exams') !== -1) {
      var eDocs = await studentQuery(function () { return flatExamsRef(cls.id).where('status', '==', 'Published'); }, aud, uid, true, parentUid);
      exams = eDocs.map(function(d){ return Object.assign({ id: d.id, cid: cls.id, kind: 'exam', flat: true }, d.data()); });
    }

    var subs = {};
    await Promise.all(items.concat(exams).map(function (it) {
      var c = it.kind === 'exam' ? flatExamSubmissionsRef(it.cid, it.id) : coll(it.cid, it.tid, it.kind).doc(it.id).collection('submissions');
      return c.doc(uid).get().then(function (d) {
        var m = {}; if (d.exists) m[d.id] = Object.assign({ id: d.id }, d.data());
        subs[it.id] = m;
      }).catch(function (e) { console.warn('own submission read failed:', e && e.code); subs[it.id] = {}; });
    }));

    var out = { assignments: [], lessons: [], exams: [] };
    var hardCopy = lmzHandsInOnPaper(profile, cls.subjectId);
    // An account that became active after the work was posted starts fresh. Anything already
    // handed in stays, so a student never loses their own record.
    function keep(it) { return !!it.sub || !lmzWorkPredatesStudent(profile, it, uid); }
    items.forEach(function(it) {
      it.sub = subs[it.id] ? subs[it.id][uid] : null;
      it._hardCopy = hardCopy;
      if (!keep(it)) return;
      if (it.kind === 'assignment') out.assignments.push(it);
      else if (it.kind === 'lesson') out.lessons.push(it);
    });
    exams.forEach(function(it) {
      it.sub = subs[it.id] ? subs[it.id][uid] : null;
      it._hardCopy = hardCopy;
      if (keep(it)) out.exams.push(it);
    });
    var tix = {}; (topics || []).forEach(function (t, i) { tix[t.id] = i; });
    items.forEach(function (it) { it._tix = tix[it.tid] != null ? tix[it.tid] : 9999; });
    out.assignments.sort(lmzWorkOrder); out.lessons.sort(lmzWorkOrder); out.exams.sort(lmzWorkOrder);
    return out;
  }

  function isGradedItem(it) { return !!(it && it.sub && it.sub.status === 'Graded'); }

  async function mountStudentHome(root, opts) {
    injectStyle();
    var kind = opts.kind || 'homework';
    var isEx = kind === 'exams';
    var student = Object.assign({ id: opts.uid }, opts.profile || {});
    var uid = opts.uid;
    var subjKeys = lmzSubjectKeys(student.subjects);
    root.classList.add('cr-root');
    if (root._wkTimer) { clearInterval(root._wkTimer); root._wkTimer = null; }
    var CACHE = global.__wkStudentCache = global.__wkStudentCache || {};
    var S = { items: [], clsBySubject: {}, sel: null, loaded: false };

    function isTodo(it) {
      var st = it.sub && it.sub.status;
      if (st === 'Corrections') return true;
      if (it._hardCopy) return false;
      if (isEx) {
        if (st === 'Submitted' || st === 'Graded') return false;
        if (it.flat && !isWindowOpen(it)) return false;
        return true;
      }
      return !it.sub;
    }

    function buildFrom(per) {
      var all = [];
      S.clsBySubject = {};
      per.forEach(function (pc) {
        S.clsBySubject[pc.cls.subjectId] = pc.cls;
        var pick = isEx ? pc.w.exams : pc.w.assignments.concat(pc.w.lessons);
        pick.forEach(function (x) { x._cls = pc.cls; all.push(x); });
      });
      S.items = all.filter(function (it) { return studentSees(student, it); }).sort(lmzWorkOrder);
      S.loaded = true;
    }

    function groups() {
      return subjKeys.map(function (k) {
        var items = S.items.filter(function (it) { return it._cls.subjectId === k; });
        return { key: k, cls: S.clsBySubject[k] || null, items: items };
      });
    }

    function rowHtml(it) {
      var isExam = it.kind === 'exam';
      var due = dueOf(it, isExam ? 'exam' : 'assignment');
      var state = workState(it, it.sub, isExam ? 'exam' : 'assignment');
      return '<div class="cr-lesson"><span class="wk-ic"><i class="fas ' + (isExam ? 'fa-file-pen' : (it.isClasswork ? 'fa-book-open' : 'fa-clipboard-check')) + '"></i></span>' +
        '<span class="tt">' + esc(it.title) + '<small>' + (isExam ? 'Exam' : (it.isClasswork ? 'Classwork' : 'Homework')) + (due ? ' \u00b7 Due: ' + esc(U.fmtDateTime(due)) : '') + '</small></span>' +
        '<span class="cr-badge ' + state.cls + '">' + esc(state.text) + '</span>' +
        rowActionHtml(it, 'data-a="wk-open" data-id="' + esc(it.id) + '"') + '</div>';
    }

    function drawHome() {
      if (!subjKeys.length) { root.innerHTML = '<div class="cr-empty">No ' + (isEx ? 'exams' : 'homework') + ' posted yet.</div>'; return; }
      root.innerHTML = '<div class="cr-bar"><div><h3>My ' + (isEx ? 'Exams' : 'Homework') + '</h3><div class="cr-sub">Pick a subject. The red bubble shows how many ' + (isEx ? 'exams' : 'pieces of work') + ' need you; graded work waits inside the subject.</div></div></div>' +
        '<div class="cr-grid">' + groups().map(function (g) {
          var todo = g.items.filter(isTodo).length;
          var done = g.items.filter(isGradedItem).length;
          var yr = g.cls && g.cls.year != null ? g.cls.year : student.year;
          return '<button type="button" class="cr-card" data-a="wk-subj" data-c="' + esc(g.key) + '">' +
            (todo ? '<div class="cr-badge-red">' + todo + '</div>' : '') +
            '<div class="ic"><i class="fas ' + (isEx ? 'fa-file-pen' : 'fa-clipboard-check') + '"></i></div><h4>' + esc(g.cls ? (g.cls.subjectName || lmzSubjectLabel(g.key)) : lmzSubjectLabel(g.key)) + '</h4>' +
            '<div class="meta">' + (yr != null && yr !== '' ? 'Year ' + esc(yr) : '') + '</div>' +
            (g.cls && U.boardAssigned(student, g.key) ? '<div style="margin-top:.4rem">' + U.boardBadge(g.cls) + '</div>' : '') +
            (done ? '<div style="margin-top:.45rem"><span class="cr-badge b-confirmed"><i class="fas fa-circle-check"></i> ' + done + ' graded</span></div>' : '') +
            '</button>';
        }).join('') + '</div>';
    }

    function drawSubject() {
      var g = groups().filter(function (x) { return x.key === S.sel; })[0];
      if (!g) { S.sel = null; return drawHome(); }
      var title = g.cls ? (g.cls.subjectName || lmzSubjectLabel(g.key)) : lmzSubjectLabel(g.key);
      var h = '<div class="cr-crumb"><a data-a="wk-home">My ' + (isEx ? 'Exams' : 'Homework') + '</a><i class="fas fa-chevron-right" style="font-size:.6rem"></i><span>' + esc(title) + '</span></div>';
      if (!S.loaded) { root.innerHTML = h + '<div class="cr-panel"><div class="cr-empty">Loading\u2026</div></div>'; return; }
      var cur = g.items.filter(function (it) { return !isGradedItem(it); });
      var past = g.items.filter(isGradedItem);
      var byTopic = {}, order = [];
      cur.forEach(function (it) {
        var key = it.tid || '_flat';
        if (!byTopic[key]) { byTopic[key] = { title: it.topicTitle || (isEx ? 'Exams' : 'Work'), tix: it._tix != null ? it._tix : 9999, items: [] }; order.push(key); }
        byTopic[key].items.push(it);
      });
      order.sort(function (a, b) { return byTopic[a].tix - byTopic[b].tix; });   /* topics in the class's own order */
      if (!order.length) h += '<div class="cr-panel"><div class="cr-empty">Nothing waiting for you here.</div></div>';
      order.forEach(function (key) {
        h += '<div class="cr-panel" style="margin-bottom:1rem"><h4 style="margin:0 0 .6rem;color:var(--brand-deep,#245F5A)">' + esc(byTopic[key].title) + '</h4>' + byTopic[key].items.map(rowHtml).join('') + '</div>';
      });
      if (past.length) {
        h += '<details class="cr-past" open><summary><i class="fas fa-circle-check"></i> Graded work \u2014 Past Work (' + past.length + ')</summary>' +
          '<div class="cr-note" style="margin-bottom:.4rem">Open an item to see your score, feedback and your tutor\u2019s marked copy.</div>' + past.map(rowHtml).join('') + '</details>';
      }
      root.innerHTML = h;
    }

    function draw() { if (S.sel) drawSubject(); else drawHome(); }

    async function fetchAll() {
      var classLists = await Promise.all(subjKeys.map(function (k) {
        return db.collection('classrooms').where('subjectId', '==', k).get().then(function (snap) {
          return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).filter(function (c) {
            return (student.year == null || Number(student.year) === Number(c.year)) && U.boardOf(c) === U.studentBoardFor(student, c.subjectId);
          });
        }).catch(function (e) { console.warn('classroom lookup skipped:', k, e && e.code); return []; });
      }));
      var classes = [].concat.apply([], classLists);
      return Promise.all(classes.map(function (c) {
        return U.loadTopics(c.id).then(function (topics) { return loadStudentWork(c, topics, uid, student); })
          .then(function (w) { return { cls: c, w: w }; })
          .catch(function (e) { console.warn('work load skipped:', c.id, e && e.code); return { cls: c, w: { assignments: [], lessons: [], exams: [] } }; });
      }));
    }

    var loading = null, rerun = null;
    function load(silent, force) {
      if (loading) {
        if (force) rerun = { silent: silent, force: force };
        return loading;
      }
      loading = fetchAll().then(function (per) {
        CACHE[uid] = { at: Date.now(), per: per };
        buildFrom(per);
        try { global.dispatchEvent(new CustomEvent('wk:loaded', { detail: { kind: kind } })); } catch (e6) { /* ignore */ }
        if (!root.isConnected) { clearInterval(root._wkTimer); return; }
        if (silent && !force && document.querySelector('.cr-overlay, .pui-ov')) return;
        draw();
        if (S.focusId) tryFocus();
      }).catch(function (e) {
        console.error(e);
        if (!S.loaded) root.innerHTML = '<div class="cr-empty">Error loading work: ' + esc(e.message || e) + '</div>';
      }).then(function () {
        loading = null;
        if (rerun) { var r = rerun; rerun = null; load(r.silent, r.force); }
      });
      return loading;
    }

    function tryFocus() {
      if (!S.focusId || !S.loaded) return;
      var it = S.items.filter(function (x) { return x.id === S.focusId; })[0];
      if (!it) return;
      var open = S.focusOpen;
      S.focusId = null; S.focusOpen = false;
      S.sel = it._cls.subjectId; draw(); window.scrollTo({ top: 0 });
      if (open) openStudentDetail(it.cid, it.tid || '', it.id, it.kind === 'exam' ? 'exam' : (it.isClasswork ? 'lesson' : 'assignment'), function () { load(true, true); });
    }
    root._wkFocus = function (itemId, openIt) { S.focusId = itemId; S.focusOpen = !!openIt; tryFocus(); };
    root._wkReload = function () { return load(true, true); };

    root.addEventListener('click', function (e) {
      var el = e.target.closest('[data-a]'); if (!el || !root.contains(el)) return;
      var a = el.dataset.a;
      if (a === 'wk-subj') { S.sel = el.dataset.c; draw(); window.scrollTo({ top: 0 }); return; }
      if (a === 'wk-home') { S.sel = null; draw(); return; }
      if (a === 'wk-open') {
        var it = S.items.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (!it) return;
        openStudentDetail(it.cid, it.tid || '', it.id, it.kind === 'exam' ? 'exam' : (it.isClasswork ? 'lesson' : 'assignment'), function () { load(true, true); });
      }
    });

    if (CACHE[uid] && CACHE[uid].per) buildFrom(CACHE[uid].per);
    draw();
    load(true);
    root._wkTimer = setInterval(function () { if (!root.isConnected) clearInterval(root._wkTimer); else if (!document.hidden) load(true); }, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && root.isConnected) load(true); });
  }

  function okUrl(u) { return /^https?:\/\//i.test(String(u || '')) ? String(u) : ''; }

  function mineSectionHtml(sub, label) {
    if (!sub || (!sub.fileUrl && !sub.textAnswer)) return '';
    var when = sub.submittedAt || sub.updatedAt || sub.createdAt;
    return '<div class="wk-sec mine"><h4><i class="fas fa-upload"></i> ' + esc(label || 'Your uploaded work') + '</h4>' +
      (when ? '<div class="cr-note" style="margin-bottom:.45rem">Handed in ' + esc(U.fmtDateTime(when)) + '</div>' : '') +
      (sub.textAnswer ? '<div class="wk-box" style="margin-bottom:.5rem">' + esc(sub.textAnswer) + '</div>' : '') +
      (okUrl(sub.fileUrl) ? '<a class="wk-dl alt" href="' + esc(sub.fileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-file"></i> ' + esc(sub.fileName || 'Open my upload') + '</a>' : '') +
      '</div>';
  }

  function gradedSectionHtml(sub) {
    if (!sub) return '';
    var gAt = sub.gradedAt || sub.releasedAt;
    if (sub.status === 'Graded') {
      var sc = fmtScore(sub);
      return '<div class="wk-sec graded"><h4><i class="fas fa-circle-check"></i> Graded work from your tutor</h4>' +
        (sc ? '<div class="wk-score">' + esc(sc) + '</div>' : '<div style="font-weight:800;color:#1d8b57">Marked \u2014 see feedback below</div>') +
        '<div class="cr-note" style="margin:.2rem 0 .3rem">' + (sub.gradedByName ? 'Marked by ' + esc(sub.gradedByName) : 'Marked') + (gAt ? ' \u00b7 ' + esc(U.fmtDateTime(gAt)) : '') + '</div>' +
        (sub.feedback ? '<div class="wk-fb"><b>Tutor feedback</b><br>' + esc(sub.feedback) + '</div>' : '') +
        (okUrl(sub.gradedFileUrl)
          ? '<a class="wk-dl" href="' + esc(sub.gradedFileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-download"></i> Download marked copy</a>'
          : '<div class="cr-note">No marked copy was attached \u2014 the score and feedback above are your result.</div>') +
        '</div>';
    }
    if (renewedOpen(sub)) {
      var last = (Array.isArray(sub.history) ? sub.history : []).filter(function (x) { return x && x.outcome === 'Renewed'; }).sort(function (a, b) { return (a.round || 0) - (b.round || 0); }).pop() || {};
      var was = last.grade != null && last.maxScore != null ? last.grade + '/' + last.maxScore : (last.grade != null ? String(last.grade) : '');
      return '<div class="wk-sec wait"><h4><i class="fas fa-rotate-right"></i> Open again: hand in the next part</h4>' +
        '<div class="cr-note" style="margin-bottom:.4rem">' + (sub.renewedByName ? esc(sub.renewedByName) + ' opened' : 'Your tutor opened') + ' this work again' + (sub.renewedAt ? ' · ' + esc(U.fmtDateTime(sub.renewedAt)) : '') + '. Your earlier work' + (was ? ' and mark (' + esc(was) + ')' : '') + ' are kept.</div>' +
        (sub.renewNote ? '<div class="wk-fb"><b>What to hand in now</b><br>' + esc(sub.renewNote) + '</div>' : '') +
        (okUrl(last.markedFileUrl) ? '<a class="wk-dl alt" href="' + esc(last.markedFileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-download"></i> Earlier marked copy</a>' : '') +
        '</div>';
    }
    if (sub.status === 'Corrections') {
      return '<div class="wk-sec corr"><h4><i class="fas fa-rotate-left"></i> Corrections requested</h4>' +
        '<div class="cr-note" style="margin-bottom:.4rem">Your tutor sent this back' + (gAt ? ' \u00b7 ' + esc(U.fmtDateTime(gAt)) : '') + '. Read the notes, fix your work and upload it again below.</div>' +
        (sub.feedback ? '<div class="wk-fb" style="border-color:rgba(232,163,61,.5)"><b>What to fix</b><br>' + esc(sub.feedback) + '</div>' : '') +
        (okUrl(sub.gradedFileUrl) ? '<a class="wk-dl warn" href="' + esc(sub.gradedFileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-download"></i> Download tutor\u2019s marked notes</a>' : '') +
        '</div>';
    }
    if (sub.status === 'Submitted') {
      return '<div class="wk-sec wait"><h4><i class="fas fa-hourglass-half"></i> Graded work</h4><div class="cr-note">Not graded yet. When your tutor marks this, your score, feedback and marked copy will appear here and you will get a notification.</div></div>';
    }
    return '';
  }

  function openStudentDetail(cid, tid, id, kind, onDone) {
    injectStyle();
    var ref = U.clsRef(cid);
    if (kind !== 'exam') ref = ref.collection('topics').doc(tid).collection(collName(kind)).doc(id);
    else ref = ref.collection('exams').doc(id);

    var ide = null, bd = null;   /* Paisley VS Code and the iBoard, when the work uses them (WorkTools) */
    var m = U.openModal({ title: 'My work', wide: true, onClose: function () { if (ide) ide.destroy(); if (bd) bd.destroy(); } });
    m.body.innerHTML = '<div class="cr-empty">Loading\u2026</div>';
    var me = firebase.auth().currentUser;

    Promise.all([
      ref.get(),
      ref.collection('submissions').doc(me.uid).get().catch(function (e) { console.warn('own submission read failed:', e && e.code); return null; }),
      db.collection('students').doc(me.uid).get().catch(function () { return null; })
    ]).then(function (res) {
      var doc = res[0], subDoc = res[1], meDoc = res[2];
      if (!doc.exists) { m.body.innerHTML = '<div class="cr-empty">Item not found.</div>'; return; }
      var it = Object.assign({ id: doc.id, cid: cid, tid: tid }, doc.data());
      var sub = subDoc && subDoc.exists ? subDoc.data() : null;
      var status = sub ? sub.status : '';
      var isGraded = status === 'Graded';
      var isCorr = status === 'Corrections';
      var isRenew = renewedOpen(sub);
      var hardCopy = !!(meDoc && meDoc.exists) && lmzHandsInOnPaper(meDoc.data(), it.subjectId || String((String(cid).match(/^(.*?)_y\d+/) || [])[1] || ''));
      var canUpload = !isGraded && !(hardCopy && !isCorr);
      var WT = global.WorkTools;
      var tool = WT && kind !== 'exam' ? WT.ideOf(it) : null;
      var codeIn = tool && canUpload;                       /* code in the IDE and hand it in */
      var codeShow = WT && !codeIn && WT.hasCode(sub);      /* read-only: what they handed in */
      var board = WT && kind !== 'exam' ? WT.boardOf(it) : null, boardIn = board && canUpload, boardShow = board && !boardIn && WT.hasBoard(sub);

      var head ='<div class="cr-panel"><h3>' + esc(it.title) + '</h3>' +
        '<div class="cr-note">' + (it.description || it.requirements || 'No instructions provided.') + '</div>' +
        ((attLinksHtml(it) || examPapersOf(it).length) ? '<div class="wk-box">' + attLinksHtml(it) + (!it.attachedPdfUrl ? examPaperLinks(it) : '') + '</div>' : '') +
        '</div>';

      var zones = '';
      if (isGraded) zones = gradedSectionHtml(sub) + mineSectionHtml(sub, 'Your uploaded work (as handed in)');
      else if (isCorr) zones = gradedSectionHtml(sub) + mineSectionHtml(sub, 'Your previous upload');
      else zones = mineSectionHtml(sub, 'Your uploaded work') + gradedSectionHtml(sub);

      var paperNote = hardCopy && !isCorr && !isGraded
        ? '<div class="wk-sec mine"><h4><i class="fas fa-school"></i> Physical hand-in</h4><div class="cr-note">' + (sub ? 'Your tutor has received your paper copy.' : 'You hand in your work on paper at school. Your tutor records it here, so there is nothing to upload.') + '</div></div>'
        : (sub && sub.handIn === 'physical' && !isGraded ? '<div class="wk-sec mine"><h4><i class="fas fa-school"></i> Physical hand-in received</h4><div class="cr-note">Your tutor has received your paper copy.</div></div>' : '');
      zones = paperNote + zones;
      if (codeShow) zones += '<div class="wk-sec mine"><h4><i class="fas fa-code"></i> Your code (as handed in)</h4><div id="subIdeView"></div></div>';

      if (boardShow) zones += '<div class="wk-sec mine"><h4><i class="fas fa-chalkboard"></i> Your iBoard</h4><div id="subBoardView"></div></div>';

      var form = '';
      if (canUpload) {
        form = '<div class="cr-panel"><h4 style="margin:0 0 .5rem">' + (isRenew ? 'Hand in the next part' : (isCorr ? (boardIn ? 'Fix your board and hand it in again' : codeIn ? 'Fix your code and hand it in again' : 'Upload your corrected work') : (sub ? (codeIn || boardIn ? 'Change my work' : 'Replace my upload') : 'Hand in my work'))) + '</h4>' +
          (boardIn ? '<div class="cr-field"><div id="subBoard"></div></div>' : '') +
          (codeIn ? '<div class="cr-field"><label><i class="fas fa-code"></i> Your code in Paisley VS Code</label>' +
            '<div class="wt-ide-note"><i class="fas fa-circle-info"></i><span>Your code saves as you type, so you can close this and carry on later. Press <b>Run</b> to try it, then <b>Submit</b> to hand it in.</span></div>' +
            '<div id="subIde"></div></div>' : '') +
          '<div class="cr-field"><label>' + (codeIn || boardIn ? 'Anything to explain? (optional)' : 'Your Answer (Optional)') + '</label><textarea id="subText" rows="' + (boardIn ? 2 : 4) + '" style="width:100%" placeholder="Type your answer here...">' + esc(sub && sub.textAnswer || '') + '</textarea></div>' +
          '<div class="cr-field"><label>' + (codeIn || boardIn ? 'Upload a file too (optional)' : 'Upload your work (any document or photo)') + '</label><div class="wk-drop" id="subDrop"><b>Click to upload</b> or drag and drop<br><small>PDF, photo, Word, Excel, PowerPoint or text file (max 25MB)</small></div><input type="file" id="subFile" accept="' + HANDIN_ACCEPT + '" style="display:none"></div>' +
          '<div class="cr-prog" id="subProg" style="display:none;height:4px;background:var(--line);margin-top:1rem;border-radius:2px"><div style="height:100%;background:var(--brand);width:0%;transition:width .2s"></div></div></div>';
      }
      m.body.innerHTML = head + zones + form;
      if (codeIn) ide = WT.mountStudentIde(m.body.querySelector('#subIde'), { item: it, sub: sub, uid: me.uid, cid: cid, kind: kind });
      else if (codeShow) ide = WT.mountStudentIde(m.body.querySelector('#subIdeView'), { item: it, sub: sub, uid: me.uid, cid: cid, kind: kind, readOnly: true });

      if (boardIn) bd = WT.mountStudentBoard(m.body.querySelector('#subBoard'), { item: it, sub: sub, uid: me.uid, cid: cid, kind: kind, onHand: function () { m.foot.querySelector('[data-a="submit"]').click(); } });
      else if (boardShow) bd = WT.mountStudentBoard(m.body.querySelector('#subBoardView'), { item: it, sub: sub, uid: me.uid, cid: cid, kind: kind, readOnly: true });

      if (!canUpload) {
        m.foot.innerHTML = '<button class="cr-btn" data-a="cancel">Close</button>';
        m.foot.querySelector('[data-a="cancel"]').onclick = function () { m.close(); };
        return;
      }
      m.foot.innerHTML = '<span class="cr-err" id="subErr"></span><button class="cr-btn" data-a="cancel">Cancel</button><button class="cr-btn primary" data-a="submit"><i class="fas fa-paper-plane"></i> ' + (isRenew ? 'Hand in again' : (isCorr ? 'Resubmit' : 'Submit')) + '</button>';

      var fileIn = m.body.querySelector('#subFile');
      var file = null;
      m.body.querySelector('#subDrop').onclick = function () { fileIn.click(); };
      fileIn.onchange = function () {
        file = fileIn.files[0];
        if (file) m.body.querySelector('#subDrop').innerHTML = '<b>' + esc(file.name) + '</b><br><small>Ready to upload</small>';
      };
      m.foot.querySelector('[data-a="cancel"]').onclick = function () { m.close(); };

      m.foot.querySelector('[data-a="submit"]').onclick = async function () {
        var btn = this;
        var text = m.body.querySelector('#subText').value.trim();
        var err = m.foot.querySelector('#subErr');
        btn.disabled = true;
        err.textContent = '';
        var code = null;
        if (codeIn && ide) {
          try { code = await ide.payload(); } catch (ce) { code = null; }
          if (code && !WT.hasCode(code)) code = null;
        }
        var drawn = null;
        if (boardIn && bd) { try { drawn = await bd.payload(); } catch (be) { drawn = null; } }
        if (!text && !file && !code && !drawn) { err.textContent = boardIn ? 'Open your iBoard and do some of the work first (or type an answer or upload a file).' : codeIn ? 'Write some code first (or type an answer or upload a file).' : 'Please type an answer or upload a file.'; btn.disabled = false; return; }
        try {
          if (code) WT.checkCodeSize(code);
          var fileData = {};
          if (file) {
            var prog = m.body.querySelector('#subProg');
            prog.style.display = 'block';
            var upType = handInType(file);
            if (!upType) throw new Error('This kind of file cannot be handed in. Use a PDF, a photo, or a Word, Excel, PowerPoint or text file.');
            if (file.size >= 25 * 1024 * 1024) throw new Error('That file is larger than 25MB.');
            var uidNow = firebase.auth().currentUser.uid;
            var clsDoc = await U.clsRef(cid).get();
            var subjectId = clsDoc.exists ? clsDoc.data().subjectId : '';
            if (!subjectId) throw new Error('Could not find this class. Please refresh and try again.');
            var path = 'classroom-files/' + subjectId + '/' + cid + '/' + (kind === 'exam' ? 'exams/' : '') + id + '/submissions/' + uidNow + '/' + cleanName(file.name);
            var task = firebase.storage().ref(path).put(file, { contentType: upType });
            task.on('state_changed', function (s) {
              prog.firstChild.style.width = Math.round((s.bytesTransferred / s.totalBytes) * 100) + '%';
            });
            await new Promise(function (res2, rej) { task.on('state_changed', null, rej, res2); });
            var url = await firebase.storage().ref(path).getDownloadURL();
            fileData = { fileUrl: url, fileName: file.name, fileType: upType, storagePath: path };
          }

          var meNow = firebase.auth().currentUser;
          var subRef = ref.collection('submissions').doc(meNow.uid);
          var prev = await subRef.get().catch(function () { return null; });
          var FVs = firebase.firestore.FieldValue;
          if (code) fileData = Object.assign({ codeFiles: code.codeFiles, codeFolders: code.codeFolders || [], codeActive: code.codeActive || '', codeAt: FVs.serverTimestamp() }, fileData);
          if (drawn) fileData = Object.assign({ board: drawn, boardAt: FVs.serverTimestamp() }, fileData);
          if (prev && prev.exists) {
            if (prev.data().status === 'Graded') throw new Error('This work has already been graded and can no longer be changed.');
            var upd = Object.assign({ textAnswer: text, updatedAt: FVs.serverTimestamp() }, fileData);
            if (prev.data().status === 'Corrections') {
              upd.status = 'Submitted';
              upd.submittedAt = FVs.serverTimestamp();
              upd.inkData = null;
            }
            try { await subRef.update(upd); } catch (we) { throw wrapWriteErr(we, 'update', subRef, prev.data().status); }
          } else {
            try { await subRef.set(Object.assign({
              studentId: meNow.uid,
              studentName: meNow.displayName || 'Student',
              studentEmail: meNow.email || '',
              textAnswer: text,
              status: 'Submitted',
              released: false,
              createdAt: FVs.serverTimestamp(),
              submittedAt: FVs.serverTimestamp(),
              updatedAt: FVs.serverTimestamp()
            }, fileData)); } catch (we2) { throw wrapWriteErr(we2, 'create', subRef, ''); }
          }
          if (code && ide) ide.clearDraft();
          if (drawn && bd) bd.clearDraft();
          m.close();
          try { global.__wkStudentCache = {}; } catch (e4) { /* ignore */ }
          try { global.dispatchEvent(new CustomEvent('wk:submitted', { detail: { cid: cid, id: id, kind: kind } })); } catch (e5) { /* ignore */ }
          alert('Handed in. Your work is now waiting to be marked.');
          if (typeof onDone === 'function') { try { onDone(); } catch (e3) { console.warn(e3); } }
        } catch (e) {
          console.error(e);
          err.textContent = 'Upload failed: ' + (e.message || e);
          btn.disabled = false;
        }
      };
    }).catch(function (e) {
      m.body.innerHTML = '<div class="cr-empty">Error loading item: ' + esc(e.message) + '</div>';
    });
  }

  function wrapWriteErr(e, op, ref, prevStatus) {
    var code = e && e.code ? e.code : '';
    var msg = 'Your ' + (op === 'create' ? 'first hand-in' : 're-submission') + ' was refused by the database' + (code ? ' (' + code + ')' : '') + '.';
    try { console.error('[submit] ' + op + ' refused at', ref.path, 'previous status:', prevStatus || '(none)', 'uid:', firebase.auth().currentUser && firebase.auth().currentUser.uid, e); } catch (x) { /* ignore */ }
    var w = new Error(msg + ' Path: ' + (ref && ref.path)); w.code = code; return w;
  }

  function rowActionHtml(it, onclickAttr) {
    var st = it.sub && it.sub.status;
    var again = renewedOpen(it.sub);
    var label = st === 'Graded' ? 'View graded work' : (again ? 'Hand in again' : (st === 'Corrections' ? 'Fix &amp; resubmit' : (it.sub ? 'View my work' : 'Open')));
    var icon = st === 'Graded' ? 'fa-circle-check' : (again ? 'fa-rotate-right' : (st === 'Corrections' ? 'fa-rotate-left' : 'fa-eye'));
    var cls = st === 'Graded' ? 'cr-btn sm wk-gbtn' : 'cr-btn sm primary';
    var extra = st === 'Graded' && okUrl(it.sub.gradedFileUrl)
      ? '<a class="cr-btn sm" href="' + esc(it.sub.gradedFileUrl) + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none"><i class="fas fa-download"></i> Marked copy</a>' : '';
    return '<div class="cr-actions">' + extra + '<button type="button" class="' + cls + '" ' + onclickAttr + '><i class="fas ' + icon + '"></i> ' + label + '</button></div>';
  }

  // =========================================================
  // PARENT SIDE (read-only)
  // FIX: Match classrooms by year OR keyStage.
  // FIX: Include work released to parents (releasedParents).
  // FIX: Load in parallel, show loader, and show explicit errors instead of failing silently.
  // =========================================================
  /* Files a parent can view and download for one item: every exam paper, or the homework's attachments. */
  function parentFilesOf(it) {
    if (it.kind === 'exam') return examPapersOf(it).map(function (p) { return { url: p.url, name: p.name || 'Exam paper.pdf' }; });
    var list = Array.isArray(it.attachments) ? it.attachments.slice() : [];
    if (!list.length && it.attachedPdfUrl) list.push({ name: it.attachedPdfName || 'Attached PDF', url: it.attachedPdfUrl });
    return list.filter(function (a) { return a && a.kind !== 'link' && okUrl(a.url); }).map(function (a) { return { url: a.url, name: a.name || 'Attachment' }; });
  }
  function parentFilesHtml(it) {
    var files = parentFilesOf(it);
    if (!files.length) return '';
    var isExam = it.kind === 'exam';
    var head = isExam ? (files.length > 1 ? 'Exam papers (' + files.length + ')' : 'Exam paper') : 'Files';
    return '<div class="wk-sec" style="margin-bottom:.5rem;padding:.6rem .8rem"><h4 style="margin:0 0 .45rem"><i class="fas ' + (isExam ? 'fa-file-pdf' : 'fa-paperclip') + '"></i> ' + head + '</h4>' +
      files.map(function (p) {
        return '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:.4rem;margin:.25rem 0">' +
          '<span style="flex:1 1 12rem;min-width:0;overflow-wrap:anywhere;font-weight:600">' + esc(p.name) + '</span>' +
          '<button type="button" class="cr-btn sm primary" data-pfview="' + esc(p.url) + '" data-pfname="' + esc(p.name) + '"><i class="fas fa-eye"></i> View</button>' +
          '<button type="button" class="cr-btn sm" data-pfdl="' + esc(p.url) + '" data-pfname="' + esc(p.name) + '"><i class="fas fa-download"></i> Download</button>' +
        '</div>';
      }).join('') + '</div>';
  }
  /* Save a file under its own name. Storage links are on another origin, so the download attribute alone is
     ignored there: fetch it as a blob first, and if that is refused, open it so the browser can save it. */
  async function parentDownload(url, name) {
    try {
      var r = await fetch(url);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var blob = await r.blob();
      var obj = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = obj; a.download = name || 'file'; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(obj); }, 60000);
    } catch (e) {
      console.warn('download fell back to opening the file:', e.message || e);
      global.open(url, '_blank', 'noopener');
    }
  }
  function parentView(url, name) {
    var path = String(url).split('?')[0];
    try { path = decodeURIComponent(path); } catch (e) { /* keep it encoded */ }
    var isPdf = /[.]pdf$/i.test(name || '') || /[.]pdf$/i.test(path);
    var isImg = /[.](png|jpe?g|gif|webp)$/i.test(name || '');
    var m = U.openModal({ title: name || 'File', wide: true });
    m.body.innerHTML = isImg
      ? '<img src="' + esc(url) + '" alt="' + esc(name || '') + '" style="max-width:100%;display:block;margin:0 auto">'
      : '<iframe src="' + esc(url) + (isPdf ? '#view=FitH' : '') + '" title="' + esc(name || 'File') + '" style="width:100%;height:72vh;border:1px solid rgba(0,0,0,.1);border-radius:8px;background:#fff"></iframe>' +
        '<div class="cr-note" style="margin-top:.4rem">Not showing? Use Open in a new tab or Download.</div>';
    m.foot.innerHTML = '<a class="cr-btn" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-up-right-from-square"></i> Open in a new tab</a>' +
      '<button type="button" class="cr-btn primary" data-a="dl"><i class="fas fa-download"></i> Download</button>';
    m.foot.querySelector('[data-a="dl"]').onclick = function () { parentDownload(url, name); };
  }
  function wireParentFiles(root) {
    if (root.__pfWired) return;
    root.__pfWired = true;
    root.addEventListener('click', function (ev) {
      var v = ev.target.closest && ev.target.closest('[data-pfview]');
      if (v) { ev.preventDefault(); parentView(v.getAttribute('data-pfview'), v.getAttribute('data-pfname')); return; }
      var d = ev.target.closest && ev.target.closest('[data-pfdl]');
      if (d) {
        ev.preventDefault();
        var html = d.innerHTML; d.disabled = true; d.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Downloading';
        parentDownload(d.getAttribute('data-pfdl'), d.getAttribute('data-pfname')).then(function () { d.disabled = false; d.innerHTML = html; });
      }
    });
  }

  /* Every piece of work a parent may see for one child, across all their subjects:
     { homework: [...assignments + classwork], exams: [...] }, each item with `_cls` (its classroom) and `sub`
     (the child's own hand-in). Same visibility as the child's portal (audiences, releasedTo, releasedParents). */
  async function loadParentWork(child, parentUid) {
    var student = Object.assign({ id: child.id }, child);
    var clsSnap = await db.collection('classrooms').get();
    var subs = lmzSubjectKeys(student.subjects);
    var myClassrooms = clsSnap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).filter(function (c) {
      if (subs.indexOf(c.subjectId) === -1) return false;
      if (U.boardOf(c) !== U.studentBoardFor(student, c.subjectId)) return false;
      var sYear = String(student.year || '').trim(), sKs = String(student.keyStage || '').trim();
      var cYear = String(c.year || '').trim(), cKs = String(c.keyStage || '').trim();
      if (sYear && cYear) return sYear === cYear;
      return !!(sKs && cKs && sKs === cKs);
    });
    var out = { homework: [], exams: [], classrooms: myClassrooms };
    await Promise.all(myClassrooms.map(async function (c) {
      try {
        var topics = await U.loadTopics(c.id);
        var w = await loadStudentWork(c, topics, child.id, student, null, parentUid);
        w.assignments.concat(w.lessons).forEach(function (x) { x._cls = c; out.homework.push(x); });
        w.exams.forEach(function (x) { x._cls = c; out.exams.push(x); });
      } catch (e) { console.error('Failed to load work for classroom', c.id, e); }
    }));
    function sees(it) {
      var audOk = effAudiences(it)[studentAud(student)] === true;
      var relOk = Array.isArray(it.releasedTo) && it.releasedTo.indexOf(student.id) !== -1;
      var relParOk = parentUid && Array.isArray(it.releasedParents) && it.releasedParents.indexOf(parentUid) !== -1;
      return audOk || relOk || relParOk;
    }
    out.homework = out.homework.filter(sees);
    out.exams = out.exams.filter(sees);
    return out;
  }

  async function mountParentWork(root, opts) {
    injectStyle();
    opts = opts || {};
    var child = opts.child;
    if (!root) return;
    if (!child || !child.id) { root.innerHTML = ''; return; }
    var kind = opts.kind === 'exams' ? 'exams' : 'homework';
    var student = Object.assign({ id: child.id }, child);
    var parentUid = firebase.auth().currentUser ? firebase.auth().currentUser.uid : null;

    // 1. Show the standard loader
    root.innerHTML = U.loaderHtml('Loading ' + (kind === 'exams' ? 'exams' : 'homework') + '...');

    try {
      // 2. Fetch classrooms and filter by year OR keyStage (matching DB rules)
      var clsSnap = await db.collection('classrooms').get();
      var subs = lmzSubjectKeys(student.subjects);
      var myClassrooms = clsSnap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).filter(function (c) {
        if (subs.indexOf(c.subjectId) === -1) return false;
        if (U.boardOf(c) !== U.studentBoardFor(student, c.subjectId)) return false;
        
        // Match by year OR keyStage
        var sYear = String(student.year || '').trim();
        var sKs = String(student.keyStage || '').trim();
        var cYear = String(c.year || '').trim();
        var cKs = String(c.keyStage || '').trim();
        if (sYear && cYear && sYear === cYear) return true;
        if (sKs && cKs && sKs === cKs) return true;
        return false;
      });

      // 3. Load work for all classrooms in parallel
      var all = [];
      await Promise.all(myClassrooms.map(async function (c) {
        try {
          var topics = await U.loadTopics(c.id);
          // Pass parentUid so loadStudentWork knows to include releasedParents
          var w = await loadStudentWork(c, topics, child.id, student, null, parentUid);
          var pick = kind === 'exams' ? w.exams : w.assignments.concat(w.lessons);
          pick.forEach(function (x) { x._cls = c; all.push(x); });
        } catch (e) {
          console.error('Failed to load work for classroom', c.id, e);
          // Don't fail the whole page if one classroom fails
        }
      }));

      // 4. Filter results (ensure studentSees allows releasedParents)
      all = all.filter(function (it) { 
        var audOk = effAudiences(it)[studentAud(student)] === true;
        var relOk = Array.isArray(it.releasedTo) && it.releasedTo.indexOf(student.id) !== -1;
        var relParOk = parentUid && Array.isArray(it.releasedParents) && it.releasedParents.indexOf(parentUid) !== -1;
        return audOk || relOk || relParOk;
      });

      var f = String(opts.filter || 'all').toLowerCase();
      if (f !== 'all') {
        var filtered = all.filter(function (it) {
          var st = workState(it, it.sub, it.kind === 'exam' ? 'exam' : 'assignment');
          return st.k === f || String(it._cls.subjectId || '').toLowerCase() === f || String(it._cls.subjectName || '').toLowerCase() === f;
        });
        if (filtered.length || ['graded', 'submitted', 'pending', 'overdue', 'corrections'].indexOf(f) !== -1) all = filtered;
      }

      if (!all.length) { 
        root.innerHTML = '<div class="cr-empty">No ' + kind + ' to show for ' + esc(child.name || 'your child') + ' yet.</div>'; 
        return; 
      }

      // 5. Render (in number order: Homework 1, 2, 3 ...)
      all.sort(lmzWorkOrder);
      var by = {};
      all.forEach(function (it) { var n = it._cls.subjectName || it._cls.subjectId; (by[n] = by[n] || []).push(it); });
      var h = '';
      Object.keys(by).forEach(function (name) {
        h += '<div class="cr-panel" style="margin-bottom:1rem"><h4 style="margin:0 0 .6rem;color:var(--brand-deep,#245F5A)">' + esc(name) + '</h4>';
        by[name].forEach(function (it) {
          var isExam = it.kind === 'exam';
          var due = dueOf(it, isExam ? 'exam' : 'assignment');
          var st = workState(it, it.sub, isExam ? 'exam' : 'assignment');
          var sub = it.sub;
          h += '<div class="cr-lesson" style="flex-wrap:wrap"><span class="wk-ic"><i class="fas ' + (isExam ? 'fa-file-pen' : (it.isClasswork ? 'fa-book-open' : 'fa-clipboard-check')) + '"></i></span>' +
            '<span class="tt">' + esc(it.title || (isExam ? 'Exam' : 'Homework')) + '<small>' + (isExam ? 'Exam' : (it.isClasswork ? 'Classwork' : 'Homework')) + (due ? ' \u00b7 Due: ' + esc(U.fmtDateTime(due)) : '') + '</small></span>' +
            '<span class="cr-badge ' + st.cls + '">' + esc(st.text) + '</span>';
          var filesHtml = parentFilesHtml(it);
          if (filesHtml) h += '<div style="flex-basis:100%;margin-top:.5rem">' + filesHtml + '</div>';
          if (sub && (okUrl(sub.fileUrl) || okUrl(sub.gradedFileUrl) || sub.status === 'Graded' || sub.status === 'Corrections')) {
            h += '<div style="flex-basis:100%;margin-top:.5rem">';
            if (okUrl(sub.fileUrl)) h += '<div class="wk-sec mine" style="margin-bottom:.5rem;padding:.6rem .8rem"><h4 style="margin:0 0 .35rem"><i class="fas fa-upload"></i> ' + esc(child.name || 'Your child') + '\u2019s uploaded work</h4><a class="wk-dl alt" href="' + esc(sub.fileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-file"></i> ' + esc(sub.fileName || 'Open upload') + '</a></div>';
            if (sub.status === 'Graded' || sub.status === 'Corrections') h += gradedSectionHtml(sub);
            h += '</div>';
          }
          h += '</div>';
        });
        h += '</div>';
      });
      root.innerHTML = h;
      wireParentFiles(root);

    } catch (e) {
      console.error('mountParentWork:', e);
      // 6. Explicit error message instead of silent failure
      root.innerHTML = '<div class="cr-empty" style="color:#c2415f;"><i class="fas fa-triangle-exclamation"></i> Could not load the ' + kind + ': ' + esc(e.message || 'Permission denied. Please contact support.') + '</div>';
    }
  }

  function studentRowHtml(it) {
    var isExam = it.kind === 'exam';
    var due = dueOf(it, isExam ? 'exam' : 'assignment');
    var st = workState(it, it.sub, isExam ? 'exam' : 'assignment');
    var k = isExam ? 'exam' : 'assignment';
    return '<div class="cr-lesson"><span class="wk-ic"><i class="fas ' + (isExam ? 'fa-file-pen' : 'fa-clipboard-check') + '"></i></span>' +
      '<span class="tt">' + esc(it.title || (isExam ? 'Exam' : 'Homework')) + '<small>' + (isExam ? 'Exam' : 'Homework') +
      (due ? ' \u00b7 Due: ' + esc(U.fmtDateTime(due)) : '') + (!isExam && global.WorkTools && global.WorkTools.toolName(it) ? ' \u00b7 ' + global.WorkTools.toolName(it) : '') + '</small></span>' +
      '<span class="cr-badge ' + st.cls + '">' + esc(st.text) + '</span>' +
      rowActionHtml(it, 'data-a="work-open" data-k="' + k + '" data-t="' + esc(it.tid || '') + '" data-id="' + esc(it.id) + '"') + '</div>';
  }

  function studentTopicRows(work, topicId, cls) {
    if (!work) return '';
    var rows = [];
    (work.assignments || []).forEach(function (it) { if (it.tid === topicId && !isGradedItem(it)) rows.push(it); });
    var exams = work.exams || [];
    var claimed = work._examsClaimed || (work._examsClaimed = {});
    exams.forEach(function (it) {
      if (claimed[it.id] || isGradedItem(it)) return;
      if (!it.topicId || it.topicId === topicId) { claimed[it.id] = 1; rows.push(it); }
    });
    return rows.map(studentRowHtml).join('');
  }

  function studentPastWork(work) {
    if (!work) return '';
    var past = (work.assignments || []).concat(work.exams || []).filter(isGradedItem);
    if (!past.length) return '';
    return '<details class="cr-past"><summary><i class="fas fa-box-archive"></i> Past Work (' + past.length + ')</summary>' +
      '<div class="cr-note" style="margin-bottom:.4rem">Submitted and graded \u2014 open an item to see your score, feedback and marked copy.</div>' + past.map(studentRowHtml).join('') + '</details>';
  }

  function openStudentItem(o) {
    o = o || {};
    openStudentDetail(o.cid, o.tid || '', o.id, o.kind === 'exam' ? 'exam' : 'assignment', o.onChange);
  }
  function openStudentLesson(cls, lesson, uid, profile, onDone) {
    if (!cls || !lesson) return;
    openStudentDetail(cls.id, lesson.topicId || lesson.tid || '', lesson.id, 'lesson', onDone);
  }

  function isStudentTodo(it, isEx) {
    var st = it.sub && it.sub.status;
    if (st === 'Corrections') return true;
    if (it._hardCopy) return false;
    if (isEx) {
      if (st === 'Submitted' || st === 'Graded') return false;
      if (it.flat && !isWindowOpen(it)) return false;
      return true;
    }
    return !it.sub;
  }

  global.WorkUI = global.WorkUI || {};
  Object.assign(global.WorkUI, {
    isStudentTodo: isStudentTodo,
    renewItem: renewItem,
    renewedOpen: renewedOpen,
    mountManagement: mountManagement,
    openPostAssignment: openPostAssignment,
    openCreateExam: openCreateExam,
    openGradeFlatExamInk: openGradeFlatExamInk,
    openRelease: openRelease,
    tutorPendingCount: tutorPendingCount,
    tutorPendingDetail: tutorPendingDetail,
    loadStudentWork: loadStudentWork,
    mountStudentHome: mountStudentHome,
    mountParentWork: mountParentWork,
    loadParentWork: loadParentWork,
    parentFilesHtml: parentFilesHtml, wireParentFiles: wireParentFiles, gradedSectionHtml: gradedSectionHtml,
    parentFilesOf: parentFilesOf, parentDownload: parentDownload, parentView: parentView,
    studentTopicRows: studentTopicRows, studentPastWork: studentPastWork,
    openStudentDetail: openStudentDetail,
    openStudentItem: openStudentItem,
    openStudentLesson: openStudentLesson,
    openSubmitWork: openStudentDetail,
    _h: {
      U: U, esc: esc, pill: pill,
      coll: coll, collName: collName, subName: subName,
      flatExamsRef: flatExamsRef, flatExamRef: flatExamRef, flatExamSubmissionsRef: flatExamSubmissionsRef,
      workState: workState, dueOf: dueOf, fmtScore: fmtScore,
      windowState: windowState, isWindowOpen: isWindowOpen,
      loadEnrolled: loadEnrolled, uploadTo: uploadTo, cleanName: cleanName,
      injectStyle: injectStyle, audienceOf: audienceOf, effAudiences: effAudiences, studentAud: studentAud, studentSees: studentSees
    }
  });
})(window);