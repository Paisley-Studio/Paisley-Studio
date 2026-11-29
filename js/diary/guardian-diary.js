/* =========================================================
   Paisley Studio: Guardian Diary (GuardianDiary)
   -----------------------------------------------------------
   Parents check every piece of their child's work and mark it as seen; tutors and the
   Studio Desk see who checked what and read the parents' comments.

   Records: guardianDiary/{parentUid}_{studentId}_{stage}_{itemPath with / as ~}
     stage "posted"  = the parent saw the work when it was set
     stage "marked"  = the parent saw it once it was marked
     { parentUid, studentId, stage, itemPath, itemKind, itemTitle, cid, subjectId, subjectName,
       seenAt, comment, commentAt }
   Parents write their own (firestore.rules); staff read through the guardianDiary callable
   (functions/guardian-diary.js), which checks the tutor teaches the class.

   "To check" counts work set or marked in the last PENDING_DAYS days that is not marked as
   seen yet; older work can still be marked as seen but is not counted.

   Parent page needs: ClassroomUI (classroom-helpers.js) and WorkUI (work-helpers.js).
   Staff pages need: ClassroomUI and the functions SDK.
========================================================= */
(function (global) {
  'use strict';

  var PENDING_DAYS = 30;
  var COL = 'guardianDiary';

  function U() { return global.ClassroomUI.util; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toDate(v) {
    if (!v) return null;
    if (v.toDate) return v.toDate();
    if (typeof v === 'object' && typeof v._seconds === 'number') return new Date(v._seconds * 1000);
    if (typeof v === 'object' && typeof v.seconds === 'number') return new Date(v.seconds * 1000);
    var d = new Date(v); return isNaN(d.getTime()) ? null : d;
  }
  function fmt(d) { d = toDate(d); return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''; }
  function fmtTime(d) { d = toDate(d); return d ? d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''; }
  function subjectLabel(k) { return typeof global.lmzSubjectLabel === 'function' ? global.lmzSubjectLabel(k) : String(k || ''); }

  /* ---------------------------------------------------------
     Items, stages and records
  --------------------------------------------------------- */
  function itemPath(it) {
    if (it.kind === 'exam') return 'classrooms/' + it.cid + '/exams/' + it.id;
    return 'classrooms/' + it.cid + '/topics/' + it.tid + '/' + (it.kind === 'lesson' ? 'lessons' : 'assignments') + '/' + it.id;
  }
  function kindOf(it) { return it.kind === 'exam' ? 'exam' : ((it.kind === 'lesson' || it.isClasswork) ? 'classwork' : 'homework'); }
  var KIND = {
    homework: { label: 'Homework', icon: 'fa-clipboard-check' },
    classwork: { label: 'Classwork', icon: 'fa-book-open' },
    exam: { label: 'Exam', icon: 'fa-file-pen' }
  };
  function entryId(parentUid, studentId, stage, path) { return parentUid + '_' + studentId + '_' + stage + '_' + path.replace(/\//g, '~'); }
  function postedAt(it) {
    var best = 0;
    var pub = it.publication || {};
    Object.keys(pub).forEach(function (a) { var d = toDate(pub[a] && pub[a].publishedAt); if (d && d.getTime() > best) best = d.getTime(); });
    (Array.isArray(it.releaseLog) ? it.releaseLog : []).forEach(function (r) { var d = toDate(r && r.at); if (d && d.getTime() > best) best = d.getTime(); });
    if (!best) { var d0 = toDate(it.publishedAt) || toDate(it.createdAt); if (d0) best = d0.getTime(); }
    return best ? new Date(best) : null;
  }
  function isMarked(it) {
    var s = it.sub;
    if (!s || s.status !== 'Graded') return false;
    if (it.kind === 'exam' && s.released === false) return false;
    return true;
  }
  function markedAt(it) { var s = it.sub || {}; return toDate(s.gradedAt) || toDate(s.releasedAt) || toDate(s.updatedAt); }

  /* One child's diary for one parent: items with their stages, and what is still to check. */
  function build(child, parentUid, work, entries) {
    var since = Date.now() - PENDING_DAYS * 86400000;
    var byId = {};
    entries.forEach(function (e) { byId[e.id] = e; });
    var items = work.homework.concat(work.exams).map(function (it) {
      var path = itemPath(it);
      var stages = [{ stage: 'posted', at: postedAt(it) }];
      if (isMarked(it)) stages.push({ stage: 'marked', at: markedAt(it) });
      stages.forEach(function (st) {
        st.id = entryId(parentUid, child.id, st.stage, path);
        st.entry = byId[st.id] || null;
        st.pending = !st.entry && !!st.at && st.at.getTime() >= since;
        st.unseen = !st.entry;
      });
      var subjectId = (it._cls && it._cls.subjectId) || it.subjectId || '';
      return {
        it: it, path: path, kind: kindOf(it), subjectId: subjectId,
        subjectName: (it._cls && (it._cls.subjectName || subjectLabel(it._cls.subjectId))) || it.subjectName || subjectLabel(subjectId),
        stages: stages,
        pending: stages.some(function (s) { return s.pending; }),
        unseen: stages.some(function (s) { return s.unseen; }),
        marked: isMarked(it),
        latest: Math.max.apply(null, stages.map(function (s) { return s.at ? s.at.getTime() : 0; }))
      };
    });
    items.sort(function (a, b) { return b.latest - a.latest; });
    var subjects = {};
    (Array.isArray(child.subjects) && typeof global.lmzSubjectKeys === 'function' ? global.lmzSubjectKeys(child.subjects) : []).forEach(function (k) { subjects[k] = { id: k, name: subjectLabel(k), items: [], pending: 0 }; });
    items.forEach(function (x) {
      var s = subjects[x.subjectId] || (subjects[x.subjectId] = { id: x.subjectId, name: x.subjectName, items: [], pending: 0 });
      s.items.push(x);
      if (x.pending) s.pending++;
    });
    var list = Object.keys(subjects).map(function (k) { return subjects[k]; }).sort(function (a, b) { return b.pending - a.pending || a.name.localeCompare(b.name); });
    return { child: child, parentUid: parentUid, items: items, subjects: list, pending: items.filter(function (x) { return x.pending; }).length };
  }

  /* ---------------------------------------------------------
     Loading (cached per parent + child) and change listeners
  --------------------------------------------------------- */
  var cache = {}, listeners = [];
  function key(child, parentUid) { return parentUid + '|' + child.id; }
  async function fetchEntries(child, parentUid) {
    var snap = await firebase.firestore().collection(COL).where('parentUid', '==', parentUid).where('studentId', '==', child.id).get();
    return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
  }
  function load(child, parentUid, fresh) {
    var k = key(child, parentUid);
    if (fresh || !cache[k]) {
      cache[k] = Promise.all([global.WorkUI.loadParentWork(child, parentUid), fetchEntries(child, parentUid).catch(function (e) { console.warn('guardian diary records:', e); return []; })])
        .then(function (r) { var d = build(child, parentUid, r[0], r[1]); d._work = r[0]; d._entries = r[1]; return d; });
      cache[k].catch(function () { delete cache[k]; });
    }
    return cache[k];
  }
  function onChange(fn) { listeners.push(fn); }
  function emit(d) { listeners.forEach(function (fn) { try { fn(d); } catch (e) { console.warn(e); } }); }
  /* Rebuild from what is already loaded after a write, without fetching the work again. */
  function apply(d, entry) {
    var i = d._entries.findIndex(function (e) { return e.id === entry.id; });
    if (i === -1) d._entries.push(entry); else d._entries[i] = Object.assign({}, d._entries[i], entry);
    var nd = build(d.child, d.parentUid, d._work, d._entries); nd._work = d._work; nd._entries = d._entries;
    cache[key(d.child, d.parentUid)] = Promise.resolve(nd);
    emit(nd);
    return nd;
  }

  function baseRecord(d, x, stage) {
    var it = x.it, c = it._cls || {};
    return {
      parentUid: d.parentUid, studentId: d.child.id, stage: stage, itemPath: x.path,
      itemKind: x.kind, itemTitle: String(it.title || KIND[x.kind].label).slice(0, 200),
      cid: it.cid, subjectId: String(x.subjectId || ''), subjectName: String(x.subjectName || '').slice(0, 120)
    };
  }
  /* Mark every unseen stage of an item as seen (new work, and marked work once it is marked). */
  async function markSeen(d, x) {
    var FV = firebase.firestore.FieldValue, db = firebase.firestore();
    var todo = x.stages.filter(function (s) { return !s.entry; });
    for (var i = 0; i < todo.length; i++) {
      var st = todo[i];
      var rec = Object.assign(baseRecord(d, x, st.stage), { seenAt: FV.serverTimestamp(), comment: '' });
      await db.collection(COL).doc(st.id).set(rec);
      d = apply(d, Object.assign({}, rec, { id: st.id, seenAt: new Date() }));
    }
    return d;
  }
  /* A comment goes on the item's latest stage (marked work once it is marked); saving one also marks it as seen. */
  async function saveComment(d, x, text) {
    text = String(text || '').trim().slice(0, 1000);
    var FV = firebase.firestore.FieldValue, db = firebase.firestore();
    d = await markSeen(d, x);
    x = d.items.filter(function (y) { return y.path === x.path; })[0];
    var st = x.stages[x.stages.length - 1];
    await db.collection(COL).doc(st.id).update({ comment: text, commentAt: FV.serverTimestamp() });
    return apply(d, { id: st.id, comment: text, commentAt: new Date() });
  }

  /* ---------------------------------------------------------
     Styles (Paisley colours; cards from classroom-helpers)
  --------------------------------------------------------- */
  function injectStyle() {
    try { U().injectStyle(); } catch (e) {}
    /* Status badges, hand-in and marking boxes come from the work screens' styles. */
    try { if (global.WorkUI && global.WorkUI._h && global.WorkUI._h.injectStyle) global.WorkUI._h.injectStyle(); } catch (e) {}
    if (document.getElementById('gd-style')) return;
    var st = document.createElement('style'); st.id = 'gd-style';
    st.textContent = [
      '.gd-card{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start}',
      '.gd-intro{font-size:.84rem;color:var(--muted,#5A6E6A);margin:-.4rem 0 1rem;max-width:62rem}',
      '.gd-sum{display:flex;gap:.6rem;flex-wrap:wrap;margin-bottom:1rem}',
      '.gd-sum .s{background:var(--surface,#fff);border:1px solid var(--line,rgba(38,51,49,.1));border-radius:12px;padding:.55rem .85rem;font-size:.8rem;color:var(--muted,#5A6E6A)}',
      '.gd-sum .s b{display:block;font-size:1.15rem;color:var(--brand-deep,#245F5A)}',
      '.gd-card-meta{display:flex;gap:.35rem;flex-wrap:wrap;margin-top:.5rem}',
      '.gd-chip{display:inline-flex;align-items:center;gap:.3rem;padding:.14rem .5rem;border-radius:99px;font-size:.68rem;font-weight:800;background:var(--sage,#E5F2EF);color:var(--brand-deep,#245F5A)}',
      '.gd-chip.new{background:#FFF4DB;color:#8A5A00}',
      '.gd-chip.marked{background:#E3F6EC;color:#1D8B57}',
      '.gd-chip.seen{background:#EEF2F1;color:#5A6E6A}',
      '.gd-item{background:var(--surface,#fff);border:1px solid var(--line,rgba(38,51,49,.1));border-radius:14px;padding:.9rem 1rem;margin-bottom:.75rem}',
      '.gd-item.pending{border-color:#F5C842;box-shadow:0 0 0 3px rgba(245,200,66,.18)}',
      '.gd-head{display:flex;gap:.7rem;align-items:flex-start;flex-wrap:wrap}',
      '.gd-ic{width:36px;height:36px;border-radius:10px;background:rgba(85,191,179,.14);color:var(--brand-deep,#245F5A);display:flex;align-items:center;justify-content:center;flex:none}',
      '.gd-tt{flex:1;min-width:12rem}',
      '.gd-tt b{display:block;font-size:.92rem;color:var(--ink,#263331)}',
      '.gd-tt small{display:block;font-size:.74rem;color:var(--muted,#5A6E6A);margin-top:.1rem}',
      '.gd-body{margin-top:.6rem}',
      '.gd-foot{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center;margin-top:.7rem;padding-top:.6rem;border-top:1px solid var(--line-soft,rgba(38,51,49,.06))}',
      '.gd-seen{font-size:.78rem;color:#1D8B57;font-weight:700;display:inline-flex;align-items:center;gap:.35rem}',
      '.gd-comments{margin-top:.5rem}',
      '.gd-comment{background:var(--paper,#F1F9F7);border-radius:10px;padding:.5rem .7rem;font-size:.82rem;margin:.3rem 0;white-space:pre-wrap}',
      '.gd-comment small{display:block;color:var(--muted,#5A6E6A);font-size:.7rem;margin-bottom:.15rem}',
      '.gd-cbox{width:100%;margin-top:.5rem}',
      '.gd-cbox textarea{width:100%;min-height:70px;padding:.55rem .7rem;border:1.5px solid var(--line,rgba(38,51,49,.1));border-radius:10px;font-family:inherit;font-size:.84rem;box-sizing:border-box}',
      '.gd-banner{display:flex;gap:.8rem;align-items:center;flex-wrap:wrap;background:#FFF8E6;border:1px solid #F5C842;border-radius:14px;padding:.85rem 1rem;margin-bottom:1rem}',
      '.gd-banner .bi{width:40px;height:40px;border-radius:12px;background:#F5C842;color:#5C4300;display:flex;align-items:center;justify-content:center;flex:none}',
      '.gd-banner .bt{flex:1;min-width:14rem}',
      '.gd-banner .bt b{display:block;color:var(--ink,#263331);font-size:.92rem}',
      '.gd-banner .bt span{font-size:.8rem;color:#6B5A2E}',
      '.gd-banner .chips{display:flex;gap:.35rem;flex-wrap:wrap;margin-top:.4rem}',
      '.gd-banner .chips button{border:1px solid #E8C35A;background:#fff;border-radius:99px;padding:.2rem .6rem;font-size:.74rem;font-weight:700;cursor:pointer;color:#5C4300;font-family:inherit}',
      '.gd-banner .chips button b{display:inline;color:#C0392B;margin-left:.25rem}',
      '.gd-table{width:100%;border-collapse:collapse;font-size:.8rem}',
      '.gd-table th{text-align:left;font-size:.7rem;text-transform:uppercase;color:var(--muted,#5A6E6A);padding:.4rem .5rem;border-bottom:1px solid var(--line,rgba(38,51,49,.1))}',
      '.gd-table td{padding:.45rem .5rem;border-bottom:1px solid var(--line-soft,rgba(38,51,49,.06));vertical-align:top}',
      '.gd-ok{color:#1D8B57;font-weight:700}',
      '.gd-no{color:#B7791F;font-weight:700}',
      '.gd-muted{color:var(--muted,#5A6E6A)}',
      '.gd-bar{height:6px;border-radius:99px;background:#EEF2F1;overflow:hidden;margin-top:.45rem}',
      '.gd-bar span{display:block;height:100%;background:var(--brand,#55BFB3)}'
    ].join('');
    document.head.appendChild(st);
  }

  /* ---------------------------------------------------------
     PARENT: the diary
  --------------------------------------------------------- */
  function mountParent(root, opts) {
    injectStyle();
    root.classList.add('cr-root');
    var child = opts.child, parentUid = opts.parentUid;
    var S = { subject: opts.subject || null, tab: null, d: null, openComment: null };
    var token = 0;

    function itemHtml(x) {
      var it = x.it, k = KIND[x.kind];
      var due = it.kind === 'exam' ? it.examDate : it.dueAt;
      var h = global.WorkUI._h;
      var st = h.workState(it, it.sub, it.kind === 'exam' ? 'exam' : 'assignment');
      var posted = x.stages[0], marked = x.stages[1];
      var chips = '';
      if (posted.unseen) chips += '<span class="gd-chip new"><i class="fas fa-star"></i> New work</span>';
      if (marked && marked.unseen) chips += '<span class="gd-chip marked"><i class="fas fa-circle-check"></i> Newly marked</span>';
      var sub = it.sub;
      var body = (global.WorkUI.parentFilesHtml ? global.WorkUI.parentFilesHtml(it) : '');
      if (sub && /^https?:/i.test(String(sub.fileUrl || ''))) body += '<div class="wk-sec mine" style="margin-bottom:.5rem;padding:.6rem .8rem"><h4 style="margin:0 0 .35rem"><i class="fas fa-upload"></i> ' + esc(child.name || 'Your child') + '’s hand-in</h4><a class="wk-dl alt" href="' + esc(sub.fileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-file"></i> ' + esc(sub.fileName || 'Open hand-in') + '</a></div>';
      if (sub && (sub.status === 'Graded' || sub.status === 'Corrections') && (it.kind !== 'exam' || sub.released !== false)) body += global.WorkUI.gradedSectionHtml(sub);
      if (it.requirements || it.description || it.instructions) body = '<div class="cr-note" style="margin-bottom:.5rem;white-space:pre-wrap">' + esc(String(it.requirements || it.description || it.instructions).slice(0, 600)) + '</div>' + body;

      var seen = x.stages.filter(function (s) { return s.entry; });
      var foot = x.unseen
        ? '<button type="button" class="cr-btn primary" data-gd="seen" data-p="' + esc(x.path) + '"><i class="fas fa-check"></i> Mark as seen</button>'
        : '';
      foot += seen.map(function (s) {
        return '<span class="gd-seen"><i class="fas fa-circle-check"></i> ' + (s.stage === 'marked' ? 'Marked work seen' : 'Seen') + ' ' + esc(fmtTime(s.entry.seenAt)) + '</span>';
      }).join('');
      foot += '<button type="button" class="cr-btn sm" data-gd="comment" data-p="' + esc(x.path) + '" style="margin-left:auto"><i class="fas fa-comment"></i> ' + (seen.some(function (s) { return s.entry.comment; }) ? 'Edit comment' : 'Add a comment') + '</button>';
      var comments = seen.filter(function (s) { return s.entry.comment; }).map(function (s) {
        return '<div class="gd-comment"><small>Your comment' + (s.stage === 'marked' ? ' on the marked work' : '') + (s.entry.commentAt ? ' · ' + esc(fmtTime(s.entry.commentAt)) : '') + ' · seen by the tutor and the Studio Desk</small>' + esc(s.entry.comment) + '</div>';
      }).join('');
      var box = S.openComment === x.path
        ? '<div class="gd-cbox"><textarea maxlength="1000" data-gd-text placeholder="Anything the tutor or the Studio Desk should know about this work?">' + esc((seen.slice().reverse().filter(function (s) { return s.entry.comment; })[0] || { entry: { comment: '' } }).entry.comment) + '</textarea>' +
          '<div class="cr-actions" style="margin-top:.4rem"><button type="button" class="cr-btn primary sm" data-gd="save" data-p="' + esc(x.path) + '"><i class="fas fa-paper-plane"></i> Save comment</button><button type="button" class="cr-btn sm" data-gd="cancel">Cancel</button><span class="cr-err" data-gd-err></span></div></div>'
        : '';
      return '<div class="gd-item' + (x.pending ? ' pending' : '') + '" data-item="' + esc(x.path) + '">' +
        '<div class="gd-head"><span class="gd-ic"><i class="fas ' + k.icon + '"></i></span>' +
          '<div class="gd-tt"><b>' + esc(it.title || k.label) + '</b><small>' + esc(k.label) + (it.topicTitle ? ' · ' + esc(it.topicTitle) : '') +
            (posted.at ? ' · Set ' + esc(fmt(posted.at)) : '') + (due ? ' · ' + (it.kind === 'exam' ? 'Exam date ' : 'Due ') + esc(fmt(due)) : '') + '</small>' +
            '<div class="gd-card-meta">' + chips + '</div></div>' +
          '<span class="cr-badge ' + st.cls + '"><i class="fas ' + st.icon + '"></i> ' + esc(st.text) + '</span></div>' +
        (body ? '<div class="gd-body">' + body + '</div>' : '') +
        '<div class="gd-foot">' + foot + '</div>' +
        (comments ? '<div class="gd-comments">' + comments + '</div>' : '') + box +
      '</div>';
    }

    function home() {
      var d = S.d; S.subject = null;
      var waiting = d.pending;
      var h = '<p class="gd-intro">Every piece of ' + esc(child.name || 'your child') + '’s work, by subject. Open a subject, look at the work and press <b>Mark as seen</b>. Your tutor and the Studio Desk can see what you have checked and read your comments.</p>' +
        '<div class="gd-sum"><div class="s"><b>' + waiting + '</b>to check</div>' +
        '<div class="s"><b>' + d.items.filter(function (x) { return x.marked; }).length + '</b>marked</div>' +
        '<div class="s"><b>' + d.items.length + '</b>pieces of work</div></div>';
      if (!d.subjects.length) return root.innerHTML = h + '<div class="cr-panel"><div class="cr-empty">No subjects are recorded for ' + esc(child.name || 'your child') + ' yet.</div></div>';
      h += '<div class="cr-grid">' + d.subjects.map(function (s) {
        var marked = s.items.filter(function (x) { return x.marked; }).length;
        var hw = s.items.filter(function (x) { return x.kind === 'homework'; }).length, cw = s.items.filter(function (x) { return x.kind === 'classwork'; }).length, ex = s.items.filter(function (x) { return x.kind === 'exam'; }).length;
        return '<button type="button" class="cr-card gd-card" data-gd="open" data-s="' + esc(s.id) + '">' +
          (s.pending ? '<span class="cr-badge-red" title="' + s.pending + ' to check">' + s.pending + '</span>' : '') +
          '<div class="ic"><i class="fas fa-book-open-reader"></i></div><h4>' + esc(s.name) + '</h4>' +
          '<div class="meta">' + (s.pending ? '<b style="color:#C0392B">' + s.pending + ' to check</b>' : (s.items.length ? 'All checked' : 'No work yet')) + '</div>' +
          '<div class="gd-card-meta">' + (hw ? '<span class="gd-chip"><i class="fas fa-clipboard-check"></i> ' + hw + ' homework</span>' : '') + (cw ? '<span class="gd-chip"><i class="fas fa-book-open"></i> ' + cw + ' classwork</span>' : '') +
            (ex ? '<span class="gd-chip"><i class="fas fa-file-pen"></i> ' + ex + ' exam' + (ex === 1 ? '' : 's') + '</span>' : '') + (marked ? '<span class="gd-chip marked"><i class="fas fa-circle-check"></i> ' + marked + ' marked</span>' : '') + '</div>' +
        '</button>';
      }).join('') + '</div>';
      root.innerHTML = h;
    }

    function subject() {
      var d = S.d;
      var s = d.subjects.filter(function (x) { return x.id === S.subject; })[0];
      if (!s) return home();
      var tabs = {
        check: s.items.filter(function (x) { return x.unseen; }),
        marked: s.items.filter(function (x) { return x.marked; }),
        all: s.items
      };
      if (!S.tab) S.tab = tabs.check.length ? 'check' : 'all';
      var list = tabs[S.tab];
      var h = '<div class="cr-crumb"><a data-gd="home">Guardian Diary</a><i class="fas fa-chevron-right" style="font-size:.6rem"></i><span>' + esc(s.name) + '</span></div>' +
        '<div class="cr-bar"><div><h3>' + esc(s.name) + '</h3><div class="cr-sub">' + (s.pending ? s.pending + ' piece' + (s.pending === 1 ? '' : 's') + ' of work waiting for you' : 'You are up to date in this subject') + '</div></div>' +
        (tabs.check.length > 1 ? '<button type="button" class="cr-btn" data-gd="seenall"><i class="fas fa-check-double"></i> Mark all ' + tabs.check.length + ' as seen</button>' : '') + '</div>' +
        '<div class="cr-tabs">' +
          [['check', 'To check', 'fa-list-check'], ['marked', 'Marked work', 'fa-circle-check'], ['all', 'All work', 'fa-layer-group']].map(function (t) {
            return '<button type="button" class="cr-btn' + (S.tab === t[0] ? ' on' : '') + '" data-gd="tab" data-t="' + t[0] + '"><i class="fas ' + t[2] + '"></i> ' + t[1] + ' (' + tabs[t[0]].length + ')</button>';
          }).join('') + '</div>';
      h += list.length ? list.map(itemHtml).join('') : '<div class="cr-panel"><div class="cr-empty">' + (S.tab === 'check' ? 'Nothing to check in ' + esc(s.name) + '. Well done.' : S.tab === 'marked' ? 'No marked work in ' + esc(s.name) + ' yet.' : 'No work has been set in ' + esc(s.name) + ' yet.') + '</div></div>';
      root.innerHTML = h;
      if (global.WorkUI.wireParentFiles) global.WorkUI.wireParentFiles(root);
    }

    function paint() { if (S.subject) subject(); else home(); }
    function find(path) { return S.d.items.filter(function (x) { return x.path === path; })[0]; }

    root.onclick = async function (e) {
      var el = e.target.closest('[data-gd]'); if (!el) return;
      var a = el.dataset.gd;
      if (a === 'home') { S.tab = null; home(); return; }
      if (a === 'open') { S.subject = el.dataset.s; S.tab = null; subject(); root.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
      if (a === 'tab') { S.tab = el.dataset.t; subject(); return; }
      if (a === 'comment') { S.openComment = S.openComment === el.dataset.p ? null : el.dataset.p; subject(); var ta = root.querySelector('[data-gd-text]'); if (ta) ta.focus(); return; }
      if (a === 'cancel') { S.openComment = null; subject(); return; }
      if (a === 'seen' || a === 'save' || a === 'seenall') {
        el.disabled = true; var html = el.innerHTML; el.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving';
        try {
          if (a === 'seen') S.d = await markSeen(S.d, find(el.dataset.p));
          else if (a === 'save') {
            var ta2 = root.querySelector('[data-gd-text]');
            S.d = await saveComment(S.d, find(el.dataset.p), ta2 ? ta2.value : '');
            S.openComment = null;
          } else {
            var todo = S.d.items.filter(function (x) { return x.subjectId === S.subject && x.unseen; });
            for (var i = 0; i < todo.length; i++) S.d = await markSeen(S.d, find(todo[i].path));
          }
          subject();
        } catch (err) {
          console.error('guardian diary:', err);
          el.disabled = false; el.innerHTML = html;
          var er = root.querySelector('[data-gd-err]');
          var msg = 'Could not save: ' + (err && err.code === 'permission-denied' ? 'your account is not linked to this child.' : (err.message || err));
          if (er) er.textContent = msg; else alert(msg);
        }
      }
    };

    async function start(fresh) {
      var t = ++token;
      root.innerHTML = U().loaderHtml('Loading the Guardian Diary…');
      try {
        var d = await load(child, parentUid, fresh);
        if (t !== token) return;
        S.d = d; paint();
      } catch (e) {
        console.error('guardian diary load:', e);
        root.innerHTML = '<div class="cr-panel"><div class="cr-empty" style="color:#c2415f"><i class="fas fa-triangle-exclamation"></i> Could not load the Guardian Diary: ' + esc(e.message || e) + '</div></div>';
      }
    }
    start(opts.fresh);
    return {
      openSubject: function (k) { S.subject = k; S.tab = null; if (S.d) subject(); },
      reload: function () { start(true); }
    };
  }

  /* Overview banner: what is waiting in the diary, by subject. opts.onOpen(subjectId|null). */
  function mountBanner(host, opts) {
    injectStyle();
    var child = opts.child, parentUid = opts.parentUid;
    function paint(d) {
      if (!d || d.child.id !== child.id) return;
      if (opts.onCount) opts.onCount(d.pending);
      if (!d.pending) { host.innerHTML = ''; host.style.display = 'none'; return; }
      host.style.display = '';
      var subs = d.subjects.filter(function (s) { return s.pending; });
      host.innerHTML = '<div class="gd-banner" role="status"><span class="bi"><i class="fas fa-book-open-reader"></i></span>' +
        '<div class="bt"><b>' + d.pending + ' piece' + (d.pending === 1 ? '' : 's') + ' of work waiting in ' + esc(child.name || 'your child') + '’s Guardian Diary</b>' +
        '<span>Please look at ' + (d.pending === 1 ? 'it' : 'them') + ' and press Mark as seen. Your tutor and the Studio Desk can see what you have checked.</span>' +
        '<div class="chips">' + subs.map(function (s) { return '<button type="button" data-s="' + esc(s.id) + '">' + esc(s.name) + '<b>' + s.pending + '</b></button>'; }).join('') + '</div></div>' +
        '<button type="button" class="cr-btn primary" data-s=""><i class="fas fa-arrow-right"></i> Open Guardian Diary</button></div>';
      host.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { if (opts.onOpen) opts.onOpen(b.dataset.s || null); }; });
    }
    onChange(paint);
    load(child, parentUid).then(paint).catch(function (e) { console.warn('guardian diary banner:', e); host.innerHTML = ''; });
  }

  /* ---------------------------------------------------------
     STAFF (tutor / admin): who saw what, and their comments
  --------------------------------------------------------- */
  function call(data) { return firebase.functions().httpsCallable('guardianDiary')(data).then(function (r) { return r.data || {}; }); }

  function mountStaff(root, opts) {
    injectStyle();
    root.classList.add('cr-root');
    opts = opts || {};
    var S = { classes: null, cls: null, report: null, days: 30, onlyUnseen: false };

    function boardBadge(c) { try { return U().boardBadge(c); } catch (e) { return ''; } }

    async function home() {
      S.cls = null;
      root.innerHTML = U().loaderHtml('Loading the Guardian Diary…');
      try {
        var r = await Promise.all([S.classes ? Promise.resolve({ classes: S.classes }) : call({ mode: 'classes' }), call({ mode: 'comments' })]);
        S.classes = r[0].classes || [];
        var comments = r[1].comments || [];
        var h = '<p class="gd-intro">Parents mark each piece of work as seen and can leave a comment. Open a class to see, for each piece of work, which parents have checked it.</p>';
        h += '<div class="cr-panel"><h3 style="margin:0 0 .6rem;font-size:.95rem;color:var(--brand-deep,#245F5A)"><i class="fas fa-comments"></i> Latest comments from parents</h3>' +
          (comments.length ? comments.map(function (c) {
            return '<div class="gd-comment"><small><b>' + esc(c.parentName || 'Parent') + '</b> (parent of ' + esc(c.studentName || 'a student') + ') on <b>' + esc(c.itemTitle || 'work') + '</b> · ' + esc(c.subjectName || '') + (c.stage === 'marked' ? ' · marked work' : '') + ' · ' + esc(fmtTime(c.commentAt)) + '</small>' + esc(c.comment) + '</div>';
          }).join('') : '<div class="cr-empty">No comments from parents yet.</div>') + '</div>';
        if (!S.classes.length) h += '<div class="cr-panel"><div class="cr-empty">' + (opts.role === 'tutor' ? 'No classes are assigned to you yet.' : 'No classes yet.') + '</div></div>';
        else h += '<div class="cr-bar"><div><h3>Classes</h3><div class="cr-sub">Choose a class</div></div></div><div class="cr-grid">' + S.classes.map(function (c) {
          return '<button type="button" class="cr-card gd-card" data-gd="cls" data-id="' + esc(c.id) + '"><div class="ic"><i class="fas fa-book-open-reader"></i></div><h4>' + esc(c.subjectName || subjectLabel(c.subjectId)) + '</h4>' +
            '<div class="meta">' + esc([c.keyStage, c.year != null && c.year !== '' ? 'Year ' + c.year : ''].filter(Boolean).join(' · ')) + '</div>' + (c.board ? '<div style="margin-top:.4rem">' + boardBadge(c) + '</div>' : '') + '</button>';
        }).join('') + '</div>';
        root.innerHTML = h;
      } catch (e) {
        console.error('guardian diary (staff):', e);
        root.innerHTML = '<div class="cr-panel"><div class="cr-empty" style="color:#c2415f">Could not load the Guardian Diary: ' + esc(e.message || e) + '</div></div>';
      }
    }

    function reportHtml() {
      var r = S.report, c = S.cls;
      var items = r.items || [];
      var totalTold = 0, totalSeen = 0;
      items.forEach(function (it) { it.rows.forEach(function (row) { row.parents.forEach(function (p) { totalTold++; if (p.posted) totalSeen++; }); }); });
      var h = '<div class="cr-crumb"><a data-gd="home">Guardian Diary</a><i class="fas fa-chevron-right" style="font-size:.6rem"></i><span>' + esc(c.subjectName || subjectLabel(c.subjectId)) + (c.year != null ? ' · Year ' + esc(c.year) : '') + '</span></div>' +
        '<div class="cr-bar"><div><h3>' + esc(c.subjectName || subjectLabel(c.subjectId)) + '</h3><div class="cr-sub">Work set in the last ' + S.days + ' days · parents have checked ' + totalSeen + ' of ' + totalTold + '</div></div>' +
        '<div class="cr-actions"><select data-gd="days" class="cr-btn">' + [14, 30, 60, 120].map(function (n) { return '<option value="' + n + '"' + (n === S.days ? ' selected' : '') + '>Last ' + n + ' days</option>'; }).join('') + '</select>' +
        '<button type="button" class="cr-btn' + (S.onlyUnseen ? ' on' : '') + '" data-gd="unseen"><i class="fas fa-filter"></i> Only not checked</button></div></div>';
      if (r.noParents) h += '<div class="cr-note" style="margin-bottom:.8rem">' + r.noParents + ' student' + (r.noParents === 1 ? ' has' : 's have') + ' no linked parent account, so nobody can check their work.</div>';
      if (!items.length) return h + '<div class="cr-panel"><div class="cr-empty">No work was set in this class in the last ' + S.days + ' days.</div></div>';
      items.forEach(function (it) {
        var k = KIND[it.kind] || KIND.homework;
        var told = 0, seen = 0;
        it.rows.forEach(function (row) { row.parents.forEach(function (p) { told++; if (p.posted) seen++; }); });
        var rows = it.rows.filter(function (row) { return !S.onlyUnseen || row.parents.some(function (p) { return !p.posted || (row.marked && !p.marked); }); });
        h += '<div class="gd-item"><div class="gd-head"><span class="gd-ic"><i class="fas ' + k.icon + '"></i></span><div class="gd-tt"><b>' + esc(it.title || k.label) + '</b><small>' + esc(k.label) + (it.topicTitle ? ' · ' + esc(it.topicTitle) : '') + (it.postedAt ? ' · Set ' + esc(fmt(it.postedAt)) : '') + '</small>' +
          '<div class="gd-bar"><span style="width:' + (told ? Math.round(seen / told * 100) : 0) + '%"></span></div></div>' +
          '<span class="gd-chip' + (told && seen === told ? ' marked' : ' new') + '">' + seen + ' of ' + told + ' parents checked</span></div>';
        if (!rows.length) { h += '<div class="cr-note" style="margin-top:.5rem">Every parent has checked this.</div></div>'; return; }
        h += '<div style="overflow-x:auto;margin-top:.6rem"><table class="gd-table"><thead><tr><th>Student</th><th>Parent</th><th>Saw the work</th><th>Saw the marking</th><th>Comment</th></tr></thead><tbody>';
        rows.forEach(function (row) {
          if (!row.parents.length) { h += '<tr><td>' + esc(row.name) + '</td><td colspan="4" class="gd-muted">No parent account linked</td></tr>'; return; }
          row.parents.forEach(function (p, i) {
            var comments = [p.postedComment, p.markedComment].filter(Boolean);
            h += '<tr><td>' + (i ? '' : esc(row.name)) + '</td><td>' + esc(p.name || 'Parent') + '</td>' +
              '<td>' + (p.posted ? '<span class="gd-ok"><i class="fas fa-circle-check"></i> ' + esc(fmtTime(p.posted)) + '</span>' : '<span class="gd-no"><i class="fas fa-clock"></i> Not yet</span>') + '</td>' +
              '<td>' + (!row.marked ? '<span class="gd-muted">Not marked yet</span>' : (p.marked ? '<span class="gd-ok"><i class="fas fa-circle-check"></i> ' + esc(fmtTime(p.marked)) + '</span>' : '<span class="gd-no"><i class="fas fa-clock"></i> Not yet</span>')) + '</td>' +
              '<td>' + (comments.length ? comments.map(function (t) { return '<div class="gd-comment" style="margin:0 0 .2rem">' + esc(t) + '</div>'; }).join('') : '<span class="gd-muted">—</span>') + '</td></tr>';
          });
        });
        h += '</tbody></table></div></div>';
      });
      return h;
    }

    async function openClass(id) {
      S.cls = (S.classes || []).filter(function (c) { return c.id === id; })[0] || { id: id };
      root.innerHTML = U().loaderHtml('Loading who has checked the work…');
      try {
        S.report = await call({ mode: 'report', cid: id, days: S.days });
        root.innerHTML = reportHtml();
      } catch (e) {
        console.error('guardian diary report:', e);
        root.innerHTML = '<div class="cr-crumb"><a data-gd="home">Guardian Diary</a></div><div class="cr-panel"><div class="cr-empty" style="color:#c2415f">Could not load this class: ' + esc(e.message || e) + '</div></div>';
      }
    }

    root.onclick = function (e) {
      var el = e.target.closest('[data-gd]'); if (!el || el.tagName === 'SELECT') return;
      var a = el.dataset.gd;
      if (a === 'home') home();
      else if (a === 'cls') openClass(el.dataset.id);
      else if (a === 'unseen') { S.onlyUnseen = !S.onlyUnseen; root.innerHTML = reportHtml(); }
    };
    root.onchange = function (e) {
      if (e.target.dataset && e.target.dataset.gd === 'days') { S.days = Number(e.target.value) || 30; openClass(S.cls.id); }
    };
    home();
    return { reload: home };
  }

  global.GuardianDiary = {
    mountParent: mountParent, mountBanner: mountBanner, mountStaff: mountStaff,
    load: load, onChange: onChange, PENDING_DAYS: PENDING_DAYS,
    _internals: { build: build, itemPath: itemPath, entryId: entryId, postedAt: postedAt, isMarked: isMarked, kindOf: kindOf }
  };
})(window);
