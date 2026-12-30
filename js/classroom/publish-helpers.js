/* =========================================================
   WORK UI (core + staff) — Paisley Studio
========================================================= */
(function (global) {
  'use strict';

  var U = global.ClassroomUI && global.ClassroomUI.util;
  if (!U) { console.error('work-helpers.js needs classroom-helpers.js loaded first.'); return; }
  var esc = U.esc;
  var FV = function () { return firebase.firestore.FieldValue; };
  var DAY = 86400000;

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
      '.wk-chips{display:flex;gap:.35rem;flex-wrap:wrap;align-items:center}',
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

  function workState(item, sub, kind, hardCopy) {
    var now = Date.now();
    if (sub && sub.status === 'Graded') return { k: 'graded', cls: 'b-confirmed', icon: 'fa-circle-check', text: 'Graded: ' + (fmtScore(sub) || 'done') };
    if (sub && sub.status === 'Corrections') return { k: 'corrections', cls: 'b-declined', icon: 'fa-rotate-left', text: 'Corrections requested' };
    if (sub && sub.status === 'Suspended') return { k: 'suspended', cls: 'b-declined', icon: 'fa-ban', text: 'Suspended' };
    if (sub && sub.status === 'In progress') return { k: 'progress', cls: 'b-pending', icon: 'fa-hourglass-half', text: 'In progress' };
    if (sub && sub.handIn === 'physical' && sub.status === 'Submitted') return { k: 'submitted', resub: false, round: 1, cls: 'b-new', icon: 'fa-school', text: 'Physical hand-in received \u2013 awaiting grading' };
    if (sub) return { k: 'submitted', cls: 'b-pending', icon: 'fa-inbox', text: 'Submitted \u2013 awaiting grading' };
    if (hardCopy) return { k: 'paper', cls: 'b-plain', icon: 'fa-school', text: 'Physical hand-in' };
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

  function pad(n) { return U.pad2(n); }
  function dtParts(d) { return d ? { date: d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), time: pad(d.getHours()) + ':' + pad(d.getMinutes()) } : { date: '', time: '17:00' }; }
  function tsFromLocal(dateStr, timeStr) {
    if (!dateStr || !timeStr) return null;
    var d = new Date(dateStr + 'T' + timeStr);
    if (isNaN(d.getTime())) return null;
    return firebase.firestore.Timestamp.fromDate(d);
  }

  function recipientsHtml(prefix) {
    return '<div class="cr-field"><label>Recipients</label>' +
      '<div class="wk-radio"><label><input type="radio" name="' + prefix + 'Aud" value="class" checked> Whole class</label>' +
      '<label><input type="radio" name="' + prefix + 'Aud" value="students"> Select students</label></div>' +
      '<div id="' + prefix + 'Pick" style="display:none;margin-top:.5rem"><div class="wk-pick" id="' + prefix + 'List"><div class="cr-note" style="padding:.5rem">Loading students\u2026</div></div></div></div>';
  }
  function wireRecipients(m, prefix, cls, existing) {
    var pick = m.body.querySelector('#' + prefix + 'Pick'), list = m.body.querySelector('#' + prefix + 'List');
    var chosen = {}; (existing || []).forEach(function (id) { chosen[id] = true; });
    var loaded = false;
    function setAud(v) { pick.style.display = v === 'students' ? '' : 'none'; if (v === 'students' && !loaded) load(); }
    Array.prototype.forEach.call(m.body.querySelectorAll('input[name="' + prefix + 'Aud"]'), function (r) {
      r.addEventListener('change', function () { setAud(r.value); });
    });
    if (existing && existing.length) { m.body.querySelector('input[name="' + prefix + 'Aud"][value="students"]').checked = true; setAud('students'); }
    async function load() {
      loaded = true;
      try {
        var students = await loadEnrolled(cls);
        list.innerHTML = students.length ? students.map(function (s) {
          return '<label><input type="checkbox" value="' + esc(s.id) + '"' + (chosen[s.id] ? ' checked' : '') + '> ' + esc(s.name || s.email || s.id) + '</label>';
        }).join('') : '<div class="cr-note" style="padding:.5rem">No students are enrolled in this classroom yet.</div>';
      } catch (e) { list.innerHTML = '<div class="cr-err" style="padding:.5rem">Could not load students: ' + esc(e.message || e) + '</div>'; }
    }
    return function read() {
      var aud = m.body.querySelector('input[name="' + prefix + 'Aud"]:checked').value;
      if (aud === 'class') return { audience: 'class', recipients: [] };
      var ids = Array.prototype.map.call(list.querySelectorAll('input[type=checkbox]:checked'), function (c) { return c.value; });
      return { audience: 'students', recipients: ids };
    };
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

  /* Attachments (many files) + links shown on homework / classwork cards and detail screens. */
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

  /* Only the Studio Desk draws from the bank and saves homework drafts. */
  function canDraw() { return !!(global.ResourcesUI && global.ResourcesUI.canPad && global.ResourcesUI.canPad()); }

  function openPostAssignment(o) {
    injectStyle();
    var cls = o.cls, topics = o.topics, user = o.user, ex = o.existing || null;
    var aid = ex ? ex.id : U.clsRef(cls.id).collection('topics').doc().id;
    var uploaded = null, busy = false;
    var due = ex ? dueOf(ex, 'assignment') : null, dp = dtParts(due);
    var topicId0 = ex ? ex.tid : (o.topicId || (topics[0] && topics[0].id) || '');

    var m = U.openModal({ title: ex ? 'Edit assignment' : 'Prepare assignment \u2014 ' + U.displayName(cls) + ' Year ' + cls.year, wide: true,
      beforeClose: function () { if (busy) { alert('An upload is still in progress.'); return false; } return true; } });
    
    var currentAud = ex && ex.audiences ? ex.audiences : { online: false, remote: false, tuition: false, tutors: true };
    if (o.scope === 'remote') currentAud = { online: false, remote: true, tuition: false, tutors: true };
    if (o.scope === 'tuition') currentAud = { online: false, remote: false, tuition: true, tutors: true };
    /* Self-led work is marked by the Studio Desk, so it goes to tutors only if they already had it. */
    if (o.scope === 'selfled') currentAud = ex && ex.audiences ? Object.assign({}, ex.audiences, { selfled: true }) : { online: false, remote: false, tuition: false, selfled: true, tutors: false };

    /* On the Studio Desk, work nobody has yet is saved first. Who gets it is chosen in the next step, and only then is anyone told. */
    var posted = !!(ex && (((ex.audiences || {}).online || (ex.audiences || {}).remote || (ex.audiences || {}).selfled || (ex.audiences || {}).tuition || (ex.audiences || {}).tutors) || (ex.releasedTo || []).length || !ex.audiences));
    var asks = canDraw() && !posted && !o.scope && !!(global.PublishUI && global.PublishUI.sendWork);
    m.body.innerHTML =
      '<div class="cr-row2"><div class="cr-field"><label>Title</label><input type="text" id="wkTitle" maxlength="200" value="' + esc(ex ? ex.title : (o.lessonTitle ? 'Homework: ' + o.lessonTitle : '')) + '"></div>' +
      '<div class="cr-field"><label>Topic</label><select id="wkTopic"' + (ex ? ' disabled' : '') + '>' + topics.map(function (t) {
        return '<option value="' + esc(t.id) + '"' + (t.id === topicId0 ? ' selected' : '') + '>' + esc(t.title) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="cr-field"><label>Description / instructions</label><textarea id="wkDesc" rows="4" style="width:100%">' + esc(ex ? ex.description : '') + '</textarea></div>' +
      '<div class="cr-field"><label>Deadline <span class="cr-note" style="font-weight:600">(optional)</span></label><div class="cr-actions"><input type="date" id="wkDate" value="' + dp.date + '"><input type="time" id="wkTime" value="' + dp.time + '"></div></div>' +
      
      '<div class="cr-field" data-who style="background:var(--sage); padding:.7rem; border-radius:9px; margin-top:.5rem; margin-bottom:1rem;' + (asks ? 'display:none' : '') + '">' +
        '<label style="margin-bottom:.4rem;">Who is this for? (Default: Tutors)</label>' +
        '<div class="wk-radio" style="gap:1.5rem;">' +
          '<label><input type="checkbox" id="wkAudTutors" ' + (currentAud.tutors ? 'checked' : '') + '> Tutors</label>' +
          '<label><input type="checkbox" id="wkAudOnline" ' + (currentAud.online ? 'checked' : '') + '> Online Students</label>' +
          '<label><input type="checkbox" id="wkAudRemote" ' + (currentAud.remote ? 'checked' : '') + '> Remote Students</label>' +
          (currentAud.selfled || o.scope === 'selfled' ? '<label><input type="checkbox" id="wkAudSelf" ' + (currentAud.selfled ? 'checked' : '') + '> Self-Led Students</label>' : '') +
        '</div>' +
        '<div class="cr-note" style="margin-top:.4rem">If you select Tutors, they must release it to their students.</div>' +
      '</div>' +

      '<div class="cr-field"><label>Attachments <span class="cr-note" style="font-weight:600">(add as many files as you need)</span></label><div id="wkAttList"></div><div id="wkAttPend"></div>' +
      '<button type="button" class="cr-btn sm" data-a="pdf"><i class="fas fa-upload"></i> Add files</button> ' +
      (global.ResourceBank && canDraw() ? '<button type="button" class="cr-btn sm primary" data-a="bank"><i class="fas fa-layer-group"></i> Draw from Resource Bank</button>' : '') +
      '<input type="file" id="wkPdfIn" multiple style="display:none"></div>' +
      '<div class="cr-field"><label>Links <span class="cr-note" style="font-weight:600">(add as many as you need)</span></label><div id="wkLinkList"></div><button type="button" class="cr-btn sm" data-a="addlink"><i class="fas fa-plus"></i> Add link</button></div>' +
      '<div class="cr-field" id="wkTools"></div>' +
      '<div class="cr-field" id="wkTutorPad"></div>' +
      '<div' + (asks ? ' style="display:none"' : '') + '>' + recipientsHtml('wkR') + '</div>';
      
    m.foot.innerHTML = '<span class="cr-err" id="wkErr"></span><button type="button" class="cr-btn" data-a="cancel">Cancel</button>' +
      (global.ResourceBank && canDraw() ? '<button type="button" class="cr-btn" data-a="look"><i class="fas fa-eye"></i> Preview</button>' : '') +
      (asks || (!ex && canDraw()) ? '<button type="button" class="cr-btn" data-a="draft"><i class="fas fa-floppy-disk"></i> Save draft</button>' : '') +
      (asks ? '<button type="button" class="cr-btn primary" data-a="save"><i class="fas fa-paper-plane"></i> Save and choose who gets it</button>'
        : '<button type="button" class="cr-btn primary" data-a="save"><i class="fas fa-paper-plane"></i> ' + (ex ? 'Save changes' : 'Save assignment') + '</button>');
    var errEl = m.foot.querySelector('#wkErr');
    var toolsHost = m.body.querySelector('#wkTools');
    var toolsUi = global.WorkTools ? global.WorkTools.toolsField(toolsHost, { tools: ex && ex.tools, subjectId: cls.subjectId, subjectName: U.displayName(cls), isNew: !ex, title: ex ? ex.title : '' }) : null;
    if (!toolsUi && toolsHost) toolsHost.remove();
    var tutorPad = null, tutorPadHost = m.body.querySelector('#wkTutorPad');
    if (global.ResourcesUI && global.ResourcesUI.canPad && global.ResourcesUI.canPad()) {
      tutorPad = global.ResourcesUI.tutorPad(tutorPadHost, { cls: cls, workType: 'homework', sourceId: aid, getTopic: function () { var s = m.body.querySelector('#wkTopic'); return s && s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : ''; } });
      m.body.querySelector('#wkTopic').addEventListener('change', function () { if (tutorPad) tutorPad.retag(); });
    } else if (tutorPadHost) { tutorPadHost.remove(); }
    var readRecipients = wireRecipients(m, 'wkR', cls, ex ? ex.recipients : []);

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
    /* What was drawn from the Resource Bank. Its marking scheme is kept once the homework is saved. */
    var blobs = {}, drawn = [], bankBtn = m.body.querySelector('[data-a="bank"]');
    if (bankBtn) bankBtn.onclick = async function () {
      var sel = m.body.querySelector('#wkTopic'), had = atts.length, t = m.body.querySelector('#wkTitle');
      try {
        var d = await global.ResourceBank.draw({ cls: cls, topicTitle: sel && sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : '' }); if (!d) return;
        if (d.official) {
          var pp = d.official.paper; if (pp.storagePath) { atts.push({ name: pp.name, url: pp.url, storagePath: '', size: pp.size || 0, type: pp.type || '' }); d.att = atts[atts.length - 1]; drawAtts(); } else { d.link = { label: d.title, url: pp.url }; links.push(d.link); drawLinks(); }
        } else { await takeFiles([d.file]); if (atts.length === had) return; d.att = atts[atts.length - 1]; }
        drawn.push(d); if (!t.value.trim()) t.value = d.title;
      } catch (e) { console.error('resource bank:', e); errEl.textContent = 'The Resource Bank could not be opened. Try again.'; }
    };
    fileIn.onchange = function () { var picked = Array.prototype.slice.call(fileIn.files); fileIn.value = ''; return takeFiles(picked); };
    async function takeFiles(picked) {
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
          blobs[up.url] = f; atts.push({ name: f.name, url: up.url, storagePath: up.path, size: f.size, type: f.type || '' });
        } catch (e) { errEl.textContent = f.name + ': ' + e.message; }
        pendingUploads--; busy = pendingUploads > 0; row.remove(); drawAtts();
      }
    };
    m.foot.querySelector('[data-a="cancel"]').onclick = function () { m.close(); };
    
    m.foot.querySelector('[data-a="save"]').onclick = save;
    var draftBtn = m.foot.querySelector('[data-a="draft"]'); if (draftBtn) draftBtn.onclick = save;
    /* The homework as students will see it, before anything is saved or posted. */
    var lookBtn = m.foot.querySelector('[data-a="look"]'); if (lookBtn) lookBtn.onclick = function () {
      var dv = m.body.querySelector('#wkDate').value, tv = m.body.querySelector('#wkTime').value, sel = m.body.querySelector('#wkTopic'); if (busy) { errEl.textContent = 'Please wait for the upload to finish.'; return; } errEl.textContent = '';
      global.ResourceBank.previewWork({ title: m.body.querySelector('#wkTitle').value.trim(), text: m.body.querySelector('#wkDesc').value.trim(), className: U.displayName(cls) + ' Year ' + cls.year, topic: sel && sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : '', due: dv ? new Date(dv + 'T' + (tv || '17:00')).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '', files: atts.map(function (a) { return { name: a.name, url: a.url, type: a.type, blob: blobs[a.url] }; }), links: links.filter(function (l) { return String(l.url || '').trim(); }), drawn: drawn.filter(function (d) { return d.spec && atts.indexOf(d.att) >= 0; }) });
    };
    async function save() {
      var btn = this, draft = asks || (btn === draftBtn && !!draftBtn), send = asks && btn !== draftBtn; errEl.textContent = '';
      if (busy) { errEl.textContent = 'Please wait for the upload to finish.'; return; }
      if (tutorPad && tutorPad.busy()) { errEl.textContent = 'Please wait for the tutor resource upload to finish.'; return; }
      var title = m.body.querySelector('#wkTitle').value.trim();
      var tid = m.body.querySelector('#wkTopic').value;
      var d = m.body.querySelector('#wkDate').value, t = m.body.querySelector('#wkTime').value;
      if (!title) { errEl.textContent = 'Please enter a title.'; return; }
      if (!tid) { errEl.textContent = 'Choose a topic.'; return; }
      var when = null;
      if (!d) t = ''; /* the time is filled in for them, so without a date there is no deadline */ if (d || t) {
        if (!d || !t) { errEl.textContent = 'Set both a date and a time for the deadline, or leave both empty.'; return; }
        when = new Date(d + 'T' + t);
        if (isNaN(when.getTime())) { errEl.textContent = 'That deadline is not valid.'; return; }
        if (!ex && when.getTime() <= Date.now()) { errEl.textContent = 'The deadline must be in the future.'; return; }
      }
      
      var rec = readRecipients();
      var auds = {
        tutors: m.body.querySelector('#wkAudTutors').checked,
        online: m.body.querySelector('#wkAudOnline').checked,
        remote: m.body.querySelector('#wkAudRemote').checked,
        tuition: !!(ex && currentAud.tuition),
        selfled: !!(m.body.querySelector('#wkAudSelf') || {}).checked
      };
      
      /* A draft goes to nobody. It waits in the classroom until it is posted. */
      if (draft) auds = { tutors: false, online: false, remote: false, tuition: false, selfled: false };
      if (!draft && !auds.tutors && !auds.online && !auds.remote && !auds.selfled && !auds.tuition) {
        errEl.textContent = 'Choose at least one audience (Tutors or Students).'; return;
      }
      
      if (auds.online || auds.remote || auds.selfled) {
         if (rec.audience === 'students' && !rec.recipients.length) { errEl.textContent = 'Tick at least one student, or choose Whole class.'; return; }
      }

      var topic = topics.filter(function (x) { return x.id === tid; })[0];
      var data = {
        title: title, description: m.body.querySelector('#wkDesc').value.trim(),
        subjectId: cls.subjectId, subjectName: U.displayName(cls), keyStage: cls.keyStage, year: cls.year,
        topicId: tid, topicTitle: topic ? topic.title : '',
        recipients: rec.recipients, audience: rec.audience,
        audiences: auds,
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
      } else if (when && due && when.getTime() !== due.getTime()) {
        data.reminderSent = false; data.graceNoticeSent = false; data.reportSent = false;
      }
      btn.disabled = true;
      try {
        await coll(cls.id, tid, 'assignment').doc(aid).set(data, { merge: true });
        if (tutorPad && tutorPad.canSync()) {
          try { await global.ResourcesUI.syncFromWork({ cls: cls, sourceId: aid, workType: 'homework', title: title, topicId: tid, topicTitle: topic ? topic.title : '', items: tutorPad.items(), uid: user.uid, name: user.name }); tutorPad.commit(); }
          catch (se) { console.warn('tutor resources sync:', se); }
        }
        for (var dk = 0; dk < drawn.length; dk++) {
          var dr = drawn[dk]; if (dr.att ? atts.indexOf(dr.att) < 0 : links.indexOf(dr.link) < 0) continue; /* taken out again */
          try { await global.ResourceBank.keep(dr, { cls: cls, aid: aid, title: title, topicId: tid, topicTitle: topic ? topic.title : '', uid: user.uid, name: user.name, kind: 'homework', paper: dr.att ? dr.att.storagePath || '' : '', release: !draft }); }
          catch (ke) { console.error('marking scheme:', ke); alert('The homework is saved, but its marking scheme was not. Open the homework and draw it again.'); }
        }
        removedPaths.forEach(function (rp) { try { firebase.storage().ref(rp).delete().catch(function () {}); } catch (e) {} });
        m.close(true);
        if (o.afterSave) await o.afterSave();
        if (send) global.PublishUI.sendWork(cls, user, { kind: 'homework', path: 'classrooms/' + cls.id + '/topics/' + tid + '/assignments/' + aid, id: aid, title: title }, o.afterSave);
        else if (!o.afterSave) alert(draft ? 'Draft saved. Nobody has it until you post it.' : 'Assignment saved.');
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
        (global.ResourceBank && canDraw() ? '<button type="button" class="cr-btn sm primary" data-a="bank"><i class="fas fa-layer-group"></i> Draw from Resource Bank</button> ' : '') +
        (global.WorkTools ? '<button type="button" class="cr-btn sm" data-a="ibpaper"><i class="fas fa-chalkboard"></i> Make one on the iBoard</button>' : '') +
        '<input type="file" id="xPdfIn" accept="application/pdf,.pdf" multiple style="display:none">' +
        '<div class="cr-prog" id="xProg" style="display:none"><div></div></div>' +
      '</div>' +
      '<div class="cr-field"><label>Submission window</label>' +
        '<div class="wk-radio">' +
          '<label><input type="checkbox" id="xManualOpen"' + (manualOpen0 ? ' checked' : '') + '> Open submissions now (manual override)</label>' +
        '</div>' +
        '<div class="cr-note" style="margin-top:.4rem">If not overridden, submissions open automatically at the exam date.</div>' +
      '</div>';

    /* Saving never sends the exam to anyone. Posting does, from the Publish dialog, where the desk
       chooses the students (everyone or picked) and the tutors (all, picked or none), and where
       developer mode's freeze applies. An already posted exam just saves its changes. */
    var posted = !!(ex && ex.status === 'Published' && ex.audiences && typeof ex.audiences === 'object' &&
      (ex.audiences.online || ex.audiences.remote || ex.audiences.tuition || ex.audiences.selfled || ex.audiences.tutors || (ex.releasedTo || []).length));
    m.foot.innerHTML =
      '<span class="cr-err" id="xErr"></span>' +
      '<button type="button" class="cr-btn" data-a="cancel">Cancel</button>' +
      (global.ResourceBank && canDraw() ? '<button type="button" class="cr-btn" data-a="look"><i class="fas fa-eye"></i> Preview</button>' : '') +
      (posted
        ? '<button type="button" class="cr-btn primary" data-s="Published"><i class="fas fa-floppy-disk"></i> Save changes</button>'
        : '<button type="button" class="cr-btn" data-s="Draft"><i class="fas fa-floppy-disk"></i> Save draft</button>' +
          '<button type="button" class="cr-btn primary" data-s="Draft" data-post="1"><i class="fas fa-paper-plane"></i> Save and choose who gets it</button>');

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
    /* Questions from the Resource Bank become one paper of the exam. Their marking scheme is kept when the exam is saved. */
    var blobs = {}, drawn = [], bankBtn = m.body.querySelector('[data-a="bank"]'), lookBtn = m.foot.querySelector('[data-a="look"]');
    if (bankBtn) bankBtn.onclick = async function () {
      try {
        var d = await global.ResourceBank.draw({ cls: cls, kind: 'exam' }), had = papers.length, t = m.body.querySelector('#xTitle'); if (!d) return; errEl.textContent = '';
        if (d.official) { if (papers.length > 9) { errEl.textContent = 'An exam can have at most 10 papers.'; return; } var pp = d.official.paper; papers.push({ url: pp.url, name: pp.name || d.title + '.pdf', path: '' }); uploaded = papers[0]; renderPapers(); } else await takePapers([d.file]);
        if (papers.length === had) return; d.at = papers[papers.length - 1]; drawn.push(d); if (!t.value.trim()) t.value = d.title;
      } catch (e) { console.error('resource bank:', e); errEl.textContent = 'The Resource Bank could not be opened. Try again.'; }
    };
    if (lookBtn) lookBtn.onclick = function () {
      if (busy) { errEl.textContent = 'Please wait for the upload to finish.'; return; } var f = readForm();
      global.ResourceBank.previewWork({ title: f.title, text: f.req, className: U.displayName(cls) + ' Year ' + cls.year, topic: f.type + ' exam', when: f.examTs ? f.examTs.toDate().toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : 'No exam date yet', files: papers.map(function (p) { return { name: p.name, url: p.url, type: 'application/pdf', blob: blobs[p.url] }; }), links: [], drawn: drawn.filter(function (d) { return d.spec && papers.indexOf(d.at) >= 0; }) });
    };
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
          blobs[res.url] = fl; papers.push({ url: res.url, name: fl.name, path: res.path });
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

    Array.prototype.forEach.call(m.foot.querySelectorAll('[data-s]'), function (btn) {
      btn.onclick = async function () {
        errEl.textContent = '';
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
        var status = btn.dataset.s;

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
          status: status,
          updatedAt: FV().serverTimestamp()
        };

        if (!ex) {
          data.tutorId = user.uid;
          data.tutorName = user.name || '';
          data.createdBy = user.uid;
          data.createdAt = FV().serverTimestamp();
          data.notificationsSentAt = null;
          /* Posted to nobody until the desk posts it (an exam without audiences used to count as posted to everyone). */
          data.audiences = { online: false, remote: false, tuition: false, tutors: false };
          data.audience = 'class'; data.recipients = [];
        } else {
          if (!ex.audiences || typeof ex.audiences !== 'object') {
            /* An older exam with no audiences keeps what it had: live to online students and tutors if it was published. */
            var wasLive = ex.status === 'Published';
            data.audiences = { online: wasLive, remote: false, tuition: false, tutors: wasLive };
            if (wasLive) data.notificationsSent = { online: true, tutors: true };
          }
          if (!ex.audience) { data.audience = 'class'; data.recipients = []; }
          if (ex.status === 'Published') data.status = 'Published';
          if (f.examTs.toDate().getTime() !== (ex.examDate ? U.toDate(ex.examDate).getTime() : 0)) data.parentNoticeSent = false;
        }

        btn.disabled = true;
        try {
          await flatExamRef(cls.id, eid).set(data, { merge: true });
          for (var dk = 0; dk < drawn.length; dk++) {
            var dr = drawn[dk]; if (papers.indexOf(dr.at) < 0) continue; /* taken off again */
            try { await global.ResourceBank.keep(dr, { cls: cls, kind: 'exam', aid: eid, title: data.title, uid: user.uid, name: user.name, paper: dr.at.path || '', release: false }); }
            catch (ke) { console.error('marking scheme:', ke); alert('The exam is saved, but its marking scheme was not. Open the exam and draw it again.'); }
          }
          /* Papers taken off the exam: their files go too (never one still on the exam). */
          removedPapers.filter(function (rp) { return !papers.some(function (p) { return p.path === rp; }); }).forEach(function (rp) { try { firebase.storage().ref(rp).delete().catch(function () {}); } catch (e) {} });
          m.close(true);
          if (o.afterSave) await o.afterSave();
          /* Straight to who gets it: the class's enrolled students and its tutors (exams have no topics). */
          if (btn.dataset.post && global.PublishUI && global.PublishUI.sendExam) {
            global.PublishUI.sendExam(cls, user, { id: eid, path: 'classrooms/' + cls.id + '/exams/' + eid, title: data.title || (ex && ex.title) || 'Exam' }, o.afterSave);
          }
        } catch (e) {
          console.error('save flat exam:', e);
          errEl.textContent = 'Could not save: ' + (e.code === 'permission-denied' ? 'you do not have permission to post in this subject.' : (e.message || e));
          btn.disabled = false;
        }
      };
    });
  }

  /* Exams that reached students but never their tutors (so tutors could not see them or their hand-ins)
     are posted to their tutors by repairExamTutorAccess. Idempotent; run once per admin session. */
  function repairExamTutorsOnce() {
    try { if (sessionStorage.getItem('pz-exam-tutor-repair')) return; sessionStorage.setItem('pz-exam-tutor-repair', '1'); } catch (e) { return; }
    firebase.functions().httpsCallable('repairExamTutorAccess')({}).then(function (r) {
      var d = r.data || {};
      if (d.fixed) console.info('Exam tutor access repaired:', d.fixed, 'exam(s); tutors emailed about', d.toldTutors, 'still open.');
    }).catch(function (e) { console.warn('repairExamTutorAccess:', e.message || e); try { sessionStorage.removeItem('pz-exam-tutor-repair'); } catch (x) {} });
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

  async function openRelease(it, user) {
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
        if (rw.getTime() <= Date.now()) { err.textContent = 'The deadline must be in the future.'; return; }
        dueIso = rw.toISOString();
      }
      var btn = this; btn.disabled = true;
      
      // Items carry their topic as `tid` (loaded from the topic's sub-collection); `topicId` only exists
      // on some newer documents, and never on lessons. Using topicId alone built a wrong path and the
      // server answered "That item no longer exists".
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
      } catch (e2) {
        PaisleyUI.loader.hide(true);
        errEl.textContent = '';
        btn.disabled = false;
        PaisleyUI.alert((e2 && e2.message) || 'Could not release.', { type: 'error', title: 'Release failed' });
      }
    };
  }

  function mountManagement(root, opts) {
    injectStyle();
    var kind = opts.kind === 'exams' ? 'exam' : 'assignment';
    var isAdmin = opts.role === 'admin';
    var title = kind === 'exam' ? 'Exam Management' : 'Homework Management';
    var tutorSubjects = lmzSubjectKeys(opts.subjects || []);
    var tutorKS = opts.keyStages || [];
    var user = { uid: opts.uid, name: opts.name || (isAdmin ? 'Studio Desk' : 'Tutor') };
    var S = { screen: 'list', tab: 'classes', classrooms: null, cls: null, topics: [], items: [], subs: {}, enrolled: [], collapsed: {}, filters: { subject: '', ks: '', year: '', board: '' }, view: 'active', granted: [], monitoringOnly: !!opts.monitoringOnly };
    root.classList.add('cr-root');

    async function loadClassrooms() {
      root.innerHTML = '<div class="cr-empty">Loading\u2026</div>';
      try {
        if (isAdmin) S.classrooms = U.snapDocs(await db.collection('classrooms').get());
        else {
          var parts = await Promise.all(tutorSubjects.map(function (k) { return db.collection('classrooms').where('subjectId', '==', k).get().then(U.snapDocs); }));
          S.classrooms = [].concat.apply([], parts).filter(function (c) { return !tutorKS.length || tutorKS.indexOf(c.keyStage) !== -1; });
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
        return (!f.subject || c.subjectId === f.subject) && (!f.ks || c.keyStage === f.ks) && (!f.year || String(c.year) === f.year) && (!f.board || U.boardOf(c) === f.board);
      });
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
            '</h4><div class="meta">Year ' + esc(c.year) + ' \u00b7 ' + esc(U.ksShort(c.keyStage)) + '</div><div style="margin-top:.4rem">' + U.boardBadge(c) + '</div></button>';
        }).join('') + '</div>';
      }
      root.innerHTML = h;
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
        await reload();
      } catch (e) { root.innerHTML = '<div class="cr-empty">Could not open: ' + esc(e.message || e) + '</div>'; return; }
      render();
      if (focusItemId) { var it = S.items.filter(function (x) { return x.id === focusItemId; })[0]; if (it) openDetail(it); }
    }
    async function reload() {
      S.topics = await U.loadTopics(S.cls.id);
      var enrolledP = loadEnrolled(S.cls).catch(function () { return []; });
      if (kind === 'exam' && isAdmin) repairExamTutorsOnce();
      if (kind === 'exam') {
        var res = await Promise.all([loadFlatExams(S.cls.id, !isAdmin), enrolledP]);
        S.items = res[0].items; S.subs = res[0].subs; S.enrolled = res[1];
      } else {
        var res2 = await Promise.all([loadClassHomework(S.cls.id, S.topics, !isAdmin), enrolledP]);
        S.items = res2[0].items; S.subs = res2[0].subs; S.enrolled = res2[1];
      }
      if (opts.audience) {
        S.items = S.items.filter(function (it) { return effAudiences(it)[opts.audience] === true; });
        S.enrolled = S.enrolled.filter(function (st) { return studentAud(st) === opts.audience; });
      }
    }
    async function refresh() { await reload(); render(); }

    function counts(it) {
      var aud = audienceOf(it, S.enrolled), subs = S.subs[it.id] || {};
      var submitted = 0, graded = 0, paper = 0;
      aud.forEach(function (s) {
        var x = subs[s.id];
        if (!x) { if (global.PaperHandIns.isFlagged(s, subjectOf(it))) paper++; return; }
        if (x.status !== 'In progress' && x.status !== 'Suspended') submitted++;
        if (x.status === 'Graded') graded++;
      });
      return { total: aud.length, submitted: submitted, graded: graded, paper: paper };
    }

    /* Who the exam was given to, by name (whole-class portals plus students named in releasedTo). */
    function givenTo(it) {
      var aud = audienceOf(it, S.enrolled), seen = {};
      aud.forEach(function (s) { seen[s.id] = 1; });
      var byId = {}; S.enrolled.forEach(function (s) { byId[s.id] = s; });
      (it.releasedTo || []).forEach(function (id) { if (!seen[id]) { seen[id] = 1; aud.push(byId[id] || { id: id, name: 'Student' }); } });
      return aud;
    }
    function givenToHtml(it) {
      if (it.status !== 'Published') return '';
      var aud = givenTo(it), subs = S.subs[it.id] || {};
      if (!aud.length) return '<div class="cr-note" style="margin-top:.3rem"><i class="fas fa-user-slash"></i> Not given to any student yet.</div>';
      return '<details style="margin-top:.35rem"><summary class="cr-note" style="cursor:pointer"><i class="fas fa-users"></i> Given to ' + aud.length + ' student' + (aud.length === 1 ? '' : 's') + '</summary><div class="wk-chips" style="margin-top:.3rem;flex-wrap:wrap">' +
        aud.map(function (s) { var x = subs[s.id], done = x && x.status !== 'In progress' && x.status !== 'Suspended'; return '<span class="wk-chip" title="' + (done ? 'Handed in' : 'Not handed in yet') + '" style="' + (done ? 'background:rgba(46,184,114,.14);color:#1d8b57' : '') + '">' + (done ? '<i class="fas fa-check"></i> ' : '') + esc(s.name || 'Student') + '</span>'; }).join('') + '</div></details>';
    }

    // Past Work = every recipient has handed in AND every piece is graded.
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
      if (c.total && c.graded === c.total) return pill('b-confirmed', 'All graded', 'fa-circle-check');
      if (due && due.getTime() < Date.now() && c.submitted + c.paper < c.total) return pill('b-declined', 'Overdue', 'fa-triangle-exclamation');
      if (due && due.getTime() < Date.now() && c.paper > 0) return pill('b-pending', c.paper + ' paper to collect', 'fa-school');
      if (c.submitted > c.graded) return pill('b-pending', (c.submitted - c.graded) + ' to grade', 'fa-inbox');
      return pill('b-plain', 'Open');
    }

    function canEdit(it) { return isAdmin; }

    // Admin-only. Rendered on EVERY assignment, classwork and exam row (and in the detail view): never conditional on state.
    // Withdraw (safe, keeps the item) is on every row. Delete (permanent) is only for homework and exams, never classwork.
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
        '<div class="cr-bar"><div><h3>' + esc(name) + ' \u2014 Year ' + esc(c.year) + '</h3><div class="cr-board-row">' + U.boardBadge(c) + '</div><div class="cr-sub">' + esc(U.ksShort(c.keyStage)) + ' \u00b7 ' + S.enrolled.length + ' enrolled student' + (S.enrolled.length === 1 ? '' : 's') + '</div>' + (isAdmin && !S.monitoringOnly && !opts.audience ? '<div class="cr-note" style="margin-top:.25rem">Prepared work reaches students only when you post it: Classroom \u2192 Publish.</div>' : '') + '</div>' +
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
            var subs = S.subs[id] || {}, toMark = 0, resub = 0;
            Object.keys(subs).forEach(function (k) { var x = subs[k]; if (x && x.status === 'Submitted') { toMark++; if ((Array.isArray(x.history) && x.history.length) || x.gradedAt) resub++; } });
            return X.card({
              title: it.title || 'Exam', sub: it.tutorName || '', state: itemPill(it),
              toMark: toMark, resub: resub, examDate: examDate, deadline: deadline, cnt: cnt,
              aud: audChips(it), given: givenToHtml(it),
              main: [
                '<button type="button" class="cr-btn sm primary" data-a="detail" data-id="' + esc(id) + '"><i class="fas fa-inbox"></i> Open</button>',
                isAdmin && it.status !== 'Closed' && global.PublishUI && global.PublishUI.sendExam ? '<button type="button" class="cr-btn sm" data-a="send-exam" data-id="' + esc(id) + '" title="Give this exam to students (more students any time) and tell its tutors"><i class="fas fa-paper-plane"></i> Send to students</button>' : '',
                global.WorkTools ? '<button type="button" class="cr-btn sm" data-a="preview" data-id="' + esc(id) + '" title="See it as students see it"><i class="fas fa-eye"></i> Preview</button>' : ''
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
          var rows = ITEMS.filter(function (x) { return x.tid === t.id; }).sort(lmzWorkOrder);   /* number order: 1, 2, 3 ... */
          if (S.view === 'past' && !rows.length) return;
          var open = !S.collapsed[t.id];
          var topicActions = (isAdmin && !S.monitoringOnly && !opts.audience) ? '<div class="cr-actions"><button type="button" class="cr-btn sm primary" data-a="add-assignment" data-id="' + esc(t.id) + '"><i class="fas fa-plus"></i> Prepare assignment</button></div>' : '';
          h += '<div class="cr-topic"><div class="cr-topic-head"><span class="t" data-a="toggle" data-id="' + esc(t.id) + '"><i class="fas fa-chevron-' + (open ? 'down' : 'right') + '" style="font-size:.7rem;margin-right:.4rem"></i>' +
            esc(t.title) + '<small>' + rows.length + ' assignment' + (rows.length === 1 ? '' : 's') + '</small></span>' +
            topicActions + '</div>';
          if (open) {
            if (!rows.length) h += '<div class="cr-empty">' + (isAdmin && !S.monitoringOnly && !opts.audience ? 'No assignments in this topic yet. Use \u201cPrepare assignment\u201d above.' : 'No assignments posted to this audience yet.') + '</div>';
            /* Card per item, like Exam Management: main actions up front, the rarer ones in More. */
            var X = global.PaisleyExamCards; X.style();
            h += '<div class="wx-list wx-compact">' + rows.map(function (it) {
              var cnt = counts(it), due = dueOf(it, 'assignment'), id = it.id;
              var isLesson = it.isClasswork === true;
              var subsH = S.subs[id] || {}, toMark = 0, resub = 0;
              Object.keys(subsH).forEach(function (k) { var x = subsH[k]; if (x && x.status === 'Submitted') { toMark++; if ((Array.isArray(x.history) && x.history.length) || x.gradedAt) resub++; } });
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
                  !isAdmin && !isLesson ? '<button type="button" class="cr-btn sm" data-a="release" data-id="' + esc(id) + '"><i class="fas fa-share-from-square"></i> Release to my students</button>' : '',
                  !S.monitoringOnly && global.WorkUI.renewItem ? '<button type="button" class="cr-btn sm" data-a="renew" data-id="' + esc(id) + '" title="Open hand-ins again so students can hand in more work (e.g. the next questions). Earlier work and marks are kept."><i class="fas fa-rotate-right"></i> Renew</button>' : ''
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
    }

    async function openDetail(it) {
      var m = U.openModal({ title: it.title, wide: true });
      m.foot.innerHTML = (isAdmin ? '<button type="button" class="cr-btn" data-a="wd-here" style="margin-right:.4rem;border-color:#D98A00;color:#9A6200;background:#FFF8E6"><i class="fas fa-eye-slash"></i> Withdraw</button>' : '') +
        (isAdmin && opts.audience !== 'selfled' && (kind === 'exam' || !it.isClasswork) ? '<button type="button" class="cr-btn danger" data-a="del-here" style="margin-right:auto;border-color:#E74C3C;color:#E74C3C;background:#fff"><i class="fas fa-trash"></i> Delete</button>' : (isAdmin ? '<span style="margin-right:auto"></span>' : '')) +
        (global.WorkTools ? '<button type="button" class="cr-btn" data-a="preview-here" title="See it as students see it. Read-only, with downloads."><i class="fas fa-eye"></i> Preview</button>' : '') +
        '<button type="button" class="cr-btn" data-a="close">Close</button>';
      m.foot.querySelector('[data-a="close"]').onclick = function () { m.close(); };
      var pvHere = m.foot.querySelector('[data-a="preview-here"]');
      if (pvHere) pvHere.onclick = function () { global.WorkTools.previewItem(it, { kind: kind === 'exam' ? 'exam' : (it.isClasswork ? 'lesson' : 'assignment') }); };
      var delHere = m.foot.querySelector('[data-a="del-here"]');
      if (delHere) delHere.onclick = async function () { var ok = await deleteItem(it); if (ok) m.close(); };
      var wdHere = m.foot.querySelector('[data-a="wd-here"]');
      if (wdHere) wdHere.onclick = async function () { var ok = await withdrawItem(it); if (ok) m.close(); };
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

        var aud = audienceOf(it, S.enrolled);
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

        var rows = aud.map(function (s) {
          var sub = subs[s.id] || null;
          var st = workState(it, sub, kind, global.PaperHandIns.isFlagged(s, subjectOf(it)));
          var canGrade = sub && sub.status !== 'In progress' && !global.PaperHandIns.isPaperSub(sub);
          return '<tr>' + global.PaperHandIns.checkCell(s) +
            '<td><b>' + esc(s.name || s.email || s.id) + '</b>' + global.PaperHandIns.chip(s, subjectOf(it)) + '</td>' +
            '<td>' + pill(st.cls, st.text, st.icon) + '</td>' +
            '<td>' + (sub && (sub.submittedAt || sub.updatedAt) ? esc(U.fmtDateTime(sub.submittedAt || sub.updatedAt)) : '—') + '</td>' +
            '<td>' +
              (sub && sub.fileUrl ? '<a class="cr-btn sm" href="' + esc(sub.fileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-file"></i> File</a>' : '') +
              (global.WorkTools && global.WorkTools.hasBoard(sub) ? '<button type="button" class="cr-btn sm" data-a="board" data-s="' + esc(s.id) + '" title="Open their board, already checked"><i class="fas fa-chalkboard"></i> iBoard</button>' : '') +
              (global.WorkTools && global.WorkTools.hasCode(sub) ? '<button type="button" class="cr-btn sm" data-a="code" data-s="' + esc(s.id) + '" title="Open and run the code"><i class="fas fa-code"></i> Code</button>' : '') +
              (sub && sub.gradedFileUrl ? '<a class="cr-btn sm" href="' + esc(sub.gradedFileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-download"></i> Graded</a>' : '') +
              global.PaperHandIns.rowButtons(s, sub, subjectOf(it)) +
              (canGrade
                ? (kind === 'exam'
                    ? '<button type="button" class="cr-btn sm primary" data-a="grade-flat" data-s="' + esc(s.id) + '"><i class="fas fa-pen-nib"></i> ' + (sub.status === 'Graded' ? 'Review' : 'Grade') + '</button>'
                    : (global.InkGrader
                        ? '<button type="button" class="cr-btn sm primary" data-a="grade-ink" data-s="' + esc(s.id) + '"><i class="fas fa-pen-nib"></i> ' + (sub.status === 'Graded' ? 'Review' : 'Grade') + '</button>'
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

    // ------------------------------------------------------------------------------------
    // WITHDRAW vs DELETE (Studio Desk only)
    //
    // WITHDRAW  = pull the item out of every tutor, student and parent portal. The item itself
    //             (its text, attached files, tutor resources) is KEPT in the Studio Desk so it can be
    //             posted again from Classroom -> Publish. Works on classwork, homework and exams.
    //             Hand-ins and graded copies for it are cleared so a re-post starts fresh.
    // DELETE    = hard delete of a homework / exam and everything attached to it. Cannot be undone.
    //             Classwork is a lesson (the notes) so it only ever has Withdraw.
    // ------------------------------------------------------------------------------------
    function isLive(d) {
      if (!d) return false;
      var a = effAudiences(d);
      return a.online === true || a.remote === true || a.tuition === true || a.selfled === true || a.tutors === true ||
        (Array.isArray(d.releasedTo) && d.releasedTo.length > 0) || (Array.isArray(d.releasedParents) && d.releasedParents.length > 0);
    }

    // Tutor-only copies of an item's files live in Resources (classroomResources/wk_<type>_<id>).
    // Withdrawing hides them from tutors; posting the item again (or saving it) brings them back.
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

    // Does the actual withdrawal for ONE item. No confirmation here (callers confirm).
    // type: 'lesson' (classwork) | 'assignment' (homework) | 'exam' (flat exam).
    async function withdrawCore(it, type, subj) {
      var isFlat = type === 'exam';
      var itemRef = isFlat ? flatExamRef(it.cid, it.id) : coll(it.cid, it.tid, type).doc(it.id);
      var sn = await itemRef.collection('submissions').get();
      if (!isLive(it) && !sn.size) return { changed: false, handins: 0 };

      // Only files that live in THIS item's own folders may be deleted.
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

      // Stop it reaching anyone. The item and its attached files stay so it can be posted again.
      await itemRef.update({
        audiences: { online: false, remote: false, tuition: false, tutors: false },
        releasedTo: [], releasedParents: [],
        withdrawnAt: firebase.firestore.FieldValue.serverTimestamp(),
        withdrawnBy: user.uid
      });

      // Bell notifications that point at this item (students, parents, tutors).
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

    // START FRESH: withdraw everything in the classrooms currently listed (respects the filters).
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

    // Hard delete (homework / exams only). Removes the posted item, its text and files, its tutor
    // resources and the hand-ins. It never touches the classroom, its topics or the lesson notes.
    async function deleteItem(it) {
      if (!isAdmin) { alert('Only the Studio Desk (admin) can delete work.'); return false; }
      // Classwork is a lesson: it can only be withdrawn, never deleted from here.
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
        // Bell notifications that point at this item (students, parents, tutors).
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
        // The tutor-only copy of its files in Resources goes too.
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
        else if (a === 'release' && item) global.WorkUI.openRelease(item, user);
        else if (a === 'renew' && item && global.WorkUI.renewItem) global.WorkUI.renewItem(item, user, function (n) { refresh(); alert('Renewed: ' + n + ' student' + (n === 1 ? '' : 's') + ' can hand in again.'); });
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
        else if (a === 'send-exam' && item) { if (isAdmin && global.PublishUI && global.PublishUI.sendExam) global.PublishUI.sendExam(S.cls, user, { path: 'classrooms/' + item.cid + '/exams/' + item.id, title: item.title || 'Exam' }, refresh); }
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

    // Live refresh: keeps statuses current without a page reload.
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
    loadClassrooms();
    return { reload: loadClassrooms };
  }

  global.WorkUI = global.WorkUI || {};
  Object.assign(global.WorkUI, {
    mountManagement: mountManagement,
    openPostAssignment: openPostAssignment,
    openCreateExam: openCreateExam,
    openGradeFlatExamInk: openGradeFlatExamInk,
    openRelease: openRelease,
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