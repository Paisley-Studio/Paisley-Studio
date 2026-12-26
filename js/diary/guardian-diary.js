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

  /* A Font Awesome icon that fits the subject (IGCSE, A-Level and CBC names). More specific names first:
     "computer science" before "science", "further mathematics" before "mathematics". */
  var SUBJECT_ICONS = [
    [/comput|ict|information tech|coding|programming/, 'fa-laptop-code'],
    [/statistic/, 'fa-chart-column'],
    [/further math|add(itional)? math/, 'fa-square-root-variable'],
    [/math|arithmetic|numeracy/, 'fa-calculator'],
    [/physical ed|(^| )pe( |$)|sport|movement|health/, 'fa-person-running'],
    [/physic/, 'fa-atom'],
    [/chemi/, 'fa-flask'],
    [/biolog/, 'fa-dna'],
    [/environment/, 'fa-leaf'],
    [/agricult/, 'fa-seedling'],
    [/pre.?tech|technical|engineering|design and tech|design & tech/, 'fa-screwdriver-wrench'],
    [/scien/, 'fa-microscope'],
    [/literature/, 'fa-feather-pointed'],
    [/english|literacy|reading|writing|grammar/, 'fa-spell-check'],
    [/french|spanish|german|kiswahili|swahili|chinese|mandarin|arabic|latin|language/, 'fa-language'],
    [/histor/, 'fa-landmark'],
    [/geograph/, 'fa-earth-africa'],
    [/global|perspective|citizenship/, 'fa-globe'],
    [/econom/, 'fa-chart-line'],
    [/account/, 'fa-file-invoice-dollar'],
    [/business|commerce|entrepreneur/, 'fa-briefcase'],
    [/law|legal/, 'fa-scale-balanced'],
    [/psycholog/, 'fa-brain'],
    [/sociolog|social stud|social/, 'fa-people-group'],
    [/relig|cre\b|ire\b|divinity|theolog|bible|islam/, 'fa-hands-praying'],
    [/music/, 'fa-music'],
    [/drama|theatre|theater|perform/, 'fa-masks-theater'],
    [/art|design|creative|craft/, 'fa-palette'],
    [/home sci|food|nutrition|cook/, 'fa-utensils'],
    [/media|film/, 'fa-film'],
    [/travel|tourism/, 'fa-plane'],
    [/marine/, 'fa-water']
  ];
  function subjectIcon(id, name) {
    var s = (String(id || '') + ' ' + String(name || '')).toLowerCase().replace(/[-_]+/g, ' ');
    for (var i = 0; i < SUBJECT_ICONS.length; i++) if (SUBJECT_ICONS[i][0].test(s)) return SUBJECT_ICONS[i][1];
    return 'fa-book';
  }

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
  /* Mark every unseen stage of an item as seen (new work, and marked work once it is marked).
     via: "button" (Mark as seen), "download" (confirmed after downloading a file) or "all" (Mark all shown as seen). */
  async function markSeen(d, x, via) {
    var FV = firebase.firestore.FieldValue, db = firebase.firestore();
    var todo = x.stages.filter(function (s) { return !s.entry; });
    for (var i = 0; i < todo.length; i++) {
      var st = todo[i];
      var rec = Object.assign(baseRecord(d, x, st.stage), { seenAt: FV.serverTimestamp(), comment: '', via: via || 'button' });
      await db.collection(COL).doc(st.id).set(rec);
      d = apply(d, Object.assign({}, rec, { id: st.id, seenAt: new Date() }));
    }
    return d;
  }
  /* A comment goes on the item's latest stage (marked work once it is marked); saving one also marks it as seen. */
  async function saveComment(d, x, text) {
    text = String(text || '').trim().slice(0, 1000);
    var FV = firebase.firestore.FieldValue, db = firebase.firestore();
    d = await markSeen(d, x, 'button');
    x = d.items.filter(function (y) { return y.path === x.path; })[0];
    var st = x.stages[x.stages.length - 1];
    await db.collection(COL).doc(st.id).update({ comment: text, commentAt: FV.serverTimestamp() });
    return apply(d, { id: st.id, comment: text, commentAt: new Date() });
  }

  /* ---------------------------------------------------------
     Styles: the Parent Portal's own scheme (white panels, teal and deep green, sage,
     pill chips). Cards and buttons come from classroom-helpers (.cr-*).
  --------------------------------------------------------- */
  function injectStyle() {
    try { U().injectStyle(); } catch (e) {}
    /* Status badges, hand-in and marking boxes come from the work screens' styles. */
    try { if (global.WorkUI && global.WorkUI._h && global.WorkUI._h.injectStyle) global.WorkUI._h.injectStyle(); } catch (e) {}
    if (document.getElementById('gd-style')) return;
    var st = document.createElement('style'); st.id = 'gd-style';
    st.textContent = [
      '.gd-card{display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start}',
      '.gd-card .ic{width:46px;height:46px;border-radius:14px}',
      '.gd-card .ic i{font-size:1.25rem}',
      '.gd-intro{font-size:.84rem;color:var(--muted,#5A6E6A);margin:-.4rem 0 1rem;max-width:62rem}',
      /* summary tiles: the portal's .stat look */
      '.gd-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.7rem;margin-bottom:1.1rem}',
      '.gd-sum .s{background:var(--sage,#E5F2EF);border:1px solid rgba(85,191,179,.15);border-radius:12px;padding:.8rem;text-align:center}',
      '.gd-sum .s b{display:block;font-size:1.35rem;color:var(--brand-deep,#245F5A);font-weight:800}',
      '.gd-sum .s span{font-size:.7rem;color:var(--muted,#5A6E6A);text-transform:uppercase;letter-spacing:.04em;font-weight:600}',
      '.gd-card-meta{display:flex;gap:.3rem;flex-wrap:wrap;margin-top:.5rem}',
      '.gd-chip{display:inline-flex;align-items:center;gap:.3rem;padding:.14rem .5rem;border-radius:99px;font-size:.66rem;font-weight:800;background:var(--sage,#E5F2EF);color:var(--brand-deep,#245F5A);white-space:nowrap}',
      '.gd-chip.new{background:var(--brand,#55BFB3);color:#fff}',
      '.gd-chip.marked{background:rgba(22,163,74,.12);color:#15803d}',
      '.gd-chip.seen{background:rgba(38,51,49,.06);color:var(--muted,#5A6E6A)}',
      /* filters: the portal's .chipbar look */
      '.gd-filters{background:var(--surface,#fff);border:1px solid var(--line,rgba(38,51,49,.1));border-radius:16px;padding:.8rem 1rem;margin-bottom:1rem;box-shadow:0 4px 14px rgba(36,95,90,.04);display:flex;flex-direction:column;gap:.55rem}',
      '.gd-frow{display:flex;gap:.4rem;flex-wrap:wrap;align-items:center}',
      '.gd-frow .lbl{font-size:.66rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#5A6E6A);min-width:4.4rem}',
      '.gd-pill{padding:.38rem .85rem;border-radius:999px;border:1.5px solid var(--line,rgba(38,51,49,.1));background:var(--surface,#fff);font-family:inherit;font-size:.74rem;font-weight:700;color:var(--muted,#5A6E6A);cursor:pointer;display:inline-flex;align-items:center;gap:.35rem;transition:all .2s ease}',
      '.gd-pill:hover{border-color:var(--brand,#55BFB3);color:var(--brand-deep,#245F5A)}',
      '.gd-pill.on{background:var(--brand,#55BFB3);border-color:var(--brand,#55BFB3);color:#fff}',
      '.gd-pill .n{background:rgba(38,51,49,.10);padding:.02rem .38rem;border-radius:999px;font-size:.64rem;font-weight:800}',
      '.gd-pill.on .n{background:rgba(255,255,255,.28);color:#fff}',
      '.gd-select{padding:.4rem .8rem;border-radius:999px;border:1.5px solid var(--brand-soft,#7BCBC2);background:var(--sage,#E5F2EF);font-family:inherit;font-weight:700;color:var(--brand-deep,#245F5A);font-size:.76rem;cursor:pointer}',
      '.gd-toolbar{display:flex;justify-content:space-between;align-items:center;gap:.6rem;flex-wrap:wrap;margin-bottom:.8rem}',
      '.gd-toolbar .cnt{font-size:.8rem;color:var(--muted,#5A6E6A)}',
      /* the work grid: 4 per row on a normal screen */
      /* at most 4 per row, each card at least 215px: 4 on a laptop beside the sidebar, fewer on small screens */
      '.gd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(max(215px,calc((100% - 2.55rem) / 4)),1fr));gap:.85rem}',
      '@media (max-width:520px){.gd-grid{grid-template-columns:1fr}}',
      '.gd-work{position:relative;background:var(--surface,#fff);border:1px solid var(--line,rgba(38,51,49,.1));border-radius:16px;padding:.95rem 1rem;display:flex;flex-direction:column;gap:.45rem;box-shadow:0 4px 14px rgba(36,95,90,.04);cursor:pointer;transition:border-color .15s,transform .15s;text-align:left;font-family:inherit;color:inherit;min-width:0}',
      '.gd-work:hover{border-color:var(--brand,#55BFB3);transform:translateY(-2px)}',
      '.gd-work.pending{border-color:var(--brand,#55BFB3);box-shadow:0 0 0 3px rgba(85,191,179,.16)}',
      '.gd-work .top{display:flex;align-items:center;gap:.5rem}',
      '.gd-work .ic{width:34px;height:34px;border-radius:10px;background:rgba(85,191,179,.14);color:var(--brand-deep,#245F5A);display:flex;align-items:center;justify-content:center;flex:none}',
      '.gd-work .kind{font-size:.66rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#5A6E6A)}',
      '.gd-work .subj{font-size:.72rem;font-weight:700;color:var(--brand-deep,#245F5A)}',
      '.gd-work h4{margin:0;font-size:.9rem;line-height:1.3;color:var(--ink,#263331);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
      '.gd-work .dates{font-size:.72rem;color:var(--muted,#5A6E6A)}',
      '.gd-work .st{font-size:.72rem;font-weight:700;color:var(--brand-deep,#245F5A);display:flex;align-items:center;gap:.3rem}',
      '.gd-work .acts{display:flex;gap:.35rem;margin-top:auto;padding-top:.45rem;border-top:1px solid var(--line-soft,rgba(38,51,49,.06));flex-wrap:wrap;align-items:center}',
      '.gd-work .seen{font-size:.72rem;color:var(--success,#16a34a);font-weight:700;display:inline-flex;align-items:center;gap:.3rem}',
      '.gd-dot{position:absolute;top:-7px;right:-7px;min-width:22px;height:22px;border-radius:99px;background:var(--error,#E74C3C);color:#fff;font-size:.68rem;font-weight:800;display:flex;align-items:center;justify-content:center;border:2px solid #fff;padding:0 4px}',
      /* detail window */
      '.gd-meta{display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:.8rem}',
      '.gd-seen{font-size:.78rem;color:var(--success,#16a34a);font-weight:700;display:inline-flex;align-items:center;gap:.35rem}',
      '.gd-confirm{display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;background:var(--sage,#E5F2EF);border:1.5px solid var(--brand-soft,#7BCBC2);border-radius:12px;padding:.7rem .9rem;margin:.6rem 0}',
      '.gd-confirm .q{flex:1;min-width:12rem;font-size:.84rem;color:var(--brand-deep,#245F5A);font-weight:700}',
      '.gd-comments{margin-top:.5rem}',
      '.gd-comment{background:var(--paper,#F1F9F7);border-radius:10px;padding:.5rem .7rem;font-size:.82rem;margin:.3rem 0;white-space:pre-wrap}',
      '.gd-comment small{display:block;color:var(--muted,#5A6E6A);font-size:.7rem;margin-bottom:.15rem}',
      '.gd-cbox{width:100%;margin-top:.5rem}',
      '.gd-cbox textarea{width:100%;min-height:70px;padding:.55rem .7rem;border:1.5px solid var(--line,rgba(38,51,49,.1));border-radius:10px;font-family:inherit;font-size:.84rem;box-sizing:border-box}',
      /* overview banner: a portal panel */
      '.gd-banner{display:flex;gap:1rem;align-items:center;flex-wrap:wrap;background:var(--surface,#fff);border:1px solid var(--line,rgba(38,51,49,.1));border-radius:16px;padding:1rem 1.2rem;margin-bottom:1.2rem;box-shadow:0 4px 14px rgba(36,95,90,.04)}',
      '.gd-banner .bi{position:relative;width:44px;height:44px;border-radius:12px;background:var(--sage,#E5F2EF);color:var(--brand-deep,#245F5A);display:flex;align-items:center;justify-content:center;flex:none;font-size:1.05rem}',
      '.gd-banner .bi .gd-dot{top:-8px;right:-8px}',
      '.gd-banner .bt{flex:1;min-width:14rem}',
      '.gd-banner .bt b{display:block;color:var(--brand-deep,#245F5A);font-size:.95rem;font-weight:800}',
      '.gd-banner .bt span{font-size:.8rem;color:var(--muted,#5A6E6A)}',
      '.gd-banner .chips{display:flex;gap:.4rem;flex-wrap:wrap;margin-top:.55rem}',
      /* staff report */
      '.gd-item{background:var(--surface,#fff);border:1px solid var(--line,rgba(38,51,49,.1));border-radius:14px;padding:.9rem 1rem;margin-bottom:.75rem}',
      '.gd-head{display:flex;gap:.7rem;align-items:flex-start;flex-wrap:wrap}',
      '.gd-ic{width:36px;height:36px;border-radius:10px;background:rgba(85,191,179,.14);color:var(--brand-deep,#245F5A);display:flex;align-items:center;justify-content:center;flex:none}',
      '.gd-tt{flex:1;min-width:12rem}',
      '.gd-tt b{display:block;font-size:.92rem;color:var(--ink,#263331)}',
      '.gd-tt small{display:block;font-size:.74rem;color:var(--muted,#5A6E6A);margin-top:.1rem}',
      '.gd-table{width:100%;border-collapse:collapse;font-size:.8rem}',
      '.gd-table th{text-align:left;font-size:.7rem;text-transform:uppercase;color:var(--muted,#5A6E6A);padding:.4rem .5rem;border-bottom:1px solid var(--line,rgba(38,51,49,.1))}',
      '.gd-table td{padding:.45rem .5rem;border-bottom:1px solid var(--line-soft,rgba(38,51,49,.06));vertical-align:top}',
      '.gd-ok{color:var(--success,#16a34a);font-weight:700}',
      '.gd-no{color:#B7791F;font-weight:700}',
      '.gd-muted{color:var(--muted,#5A6E6A)}',
      '.gd-bar{height:6px;border-radius:99px;background:#EEF2F1;overflow:hidden;margin-top:.45rem}',
      '.gd-bar span{display:block;height:100%;background:var(--brand,#55BFB3)}'
    ].join('');
    document.head.appendChild(st);
  }

  /* ---------------------------------------------------------
     PARENT: subject cards, then the work as a grid of cards with filters.
     opts.only = 'exam' gives the Exams tab (exams only, same records).
  --------------------------------------------------------- */
  var TIMES = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 3 months'], ['all', 'All time']];
  var STATUSES = [['check', 'To check', 'fa-list-check'], ['marked', 'Marked', 'fa-circle-check'], ['seen', 'Seen', 'fa-eye'], ['all', 'All', 'fa-layer-group']];
  var KINDS = [['all', 'All work'], ['homework', 'Homework'], ['classwork', 'Classwork'], ['exam', 'Exams']];

  function mountParent(root, opts) {
    injectStyle();
    root.classList.add('cr-root');
    var child = opts.child, parentUid = opts.parentUid, only = opts.only || null;
    var noun = only === 'exam' ? 'exams' : 'work';
    var S = { d: null, f: { subject: opts.subject || null, status: null, kind: 'all', time: 'all' } };
    var token = 0, modal = null, gen = root.__gdGen = (root.__gdGen || 0) + 1;

    function scope(d) {
      var items = only ? d.items.filter(function (x) { return x.kind === only; }) : d.items;
      var subjects = d.subjects.map(function (s) {
        var its = only ? s.items.filter(function (x) { return x.kind === only; }) : s.items;
        return { id: s.id, name: s.name, items: its, pending: its.filter(function (x) { return x.pending; }).length };
      }).sort(function (a, b) { return b.pending - a.pending || a.name.localeCompare(b.name); });
      return { items: items, subjects: subjects, pending: items.filter(function (x) { return x.pending; }).length };
    }
    function find(path) { return S.d.items.filter(function (x) { return x.path === path; })[0]; }
    function statusOf(x) { var it = x.it; return global.WorkUI._h.workState(it, it.sub, it.kind === 'exam' ? 'exam' : 'assignment'); }

    /* ---- Home: summary and subject cards with bubbles ---- */
    function home() {
      var v = scope(S.d);
      var h = '<p class="gd-intro">' + (only === 'exam'
        ? 'Every exam for ' + esc(child.name || 'your child') + ', by subject. Open a subject to view and download the papers and see the results; press <b>Mark as seen</b> so the Studio Desk knows you have them.'
        : 'Every piece of ' + esc(child.name || 'your child') + '’s work, by subject. Open a subject, look at the work and press <b>Mark as seen</b>. Your tutor and the Studio Desk can see what you have checked and read your comments.') + '</p>' +
        '<div class="gd-sum"><div class="s"><b>' + v.pending + '</b><span>To check</span></div>' +
        '<div class="s"><b>' + v.items.filter(function (x) { return x.marked; }).length + '</b><span>Marked</span></div>' +
        '<div class="s"><b>' + v.items.filter(function (x) { return !x.unseen; }).length + '</b><span>Seen by you</span></div>' +
        '<div class="s"><b>' + v.items.length + '</b><span>' + (only === 'exam' ? 'Exams' : 'Pieces of work') + '</span></div></div>';
      if (!v.subjects.length) { root.innerHTML = h + '<div class="cr-panel"><div class="cr-empty">No subjects are recorded for ' + esc(child.name || 'your child') + ' yet.</div></div>'; return; }
      h += '<div class="gd-toolbar"><div class="cnt">Choose a subject</div><button type="button" class="cr-btn" data-gd="open" data-s="all"><i class="fas fa-layer-group"></i> All subjects together</button></div>';
      h += '<div class="cr-grid">' + v.subjects.map(function (s) {
        var c = function (k) { return s.items.filter(function (x) { return x.kind === k; }).length; };
        var marked = s.items.filter(function (x) { return x.marked; }).length;
        return '<button type="button" class="cr-card gd-card" data-gd="open" data-s="' + esc(s.id) + '">' +
          (s.pending ? '<span class="cr-badge-red" title="' + s.pending + ' to check">' + s.pending + '</span>' : '') +
          '<div class="ic"><i class="fas ' + subjectIcon(s.id, s.name) + '"></i></div><h4>' + esc(s.name) + '</h4>' +
          '<div class="meta">' + (s.pending ? '<b style="color:var(--error,#E74C3C)">' + s.pending + ' to check</b>' : (s.items.length ? 'All checked' : (only === 'exam' ? 'No exams yet' : 'No work yet'))) + '</div>' +
          '<div class="gd-card-meta">' +
            (only ? '' : (c('homework') ? '<span class="gd-chip"><i class="fas fa-clipboard-check"></i> ' + c('homework') + ' homework</span>' : '') + (c('classwork') ? '<span class="gd-chip"><i class="fas fa-book-open"></i> ' + c('classwork') + ' classwork</span>' : '')) +
            (c('exam') ? '<span class="gd-chip"><i class="fas fa-file-pen"></i> ' + c('exam') + ' exam' + (c('exam') === 1 ? '' : 's') + '</span>' : '') +
            (marked ? '<span class="gd-chip marked"><i class="fas fa-circle-check"></i> ' + marked + ' marked</span>' : '') + '</div>' +
        '</button>';
      }).join('') + '</div>';
      root.innerHTML = h;
    }

    /* ---- Work: filters + a grid of cards ---- */
    function filtered(v) {
      var f = S.f, since = f.time === 'all' ? 0 : Date.now() - Number(f.time) * 86400000;
      return v.items.filter(function (x) {
        if (f.subject && f.subject !== 'all' && x.subjectId !== f.subject) return false;
        if (!only && f.kind !== 'all' && x.kind !== f.kind) return false;
        if (since && x.latest < since) return false;
        if (f.status === 'check') return x.unseen;
        if (f.status === 'marked') return x.marked;
        if (f.status === 'seen') return !x.unseen;
        return true;
      });
    }
    function cardHtml(x) {
      var it = x.it, k = KIND[x.kind], st = statusOf(x);
      var due = it.kind === 'exam' ? it.examDate : it.dueAt;
      var posted = x.stages[0], marked = x.stages[1];
      var files = global.WorkUI.parentFilesOf ? global.WorkUI.parentFilesOf(it).length : 0;
      var waiting = x.stages.filter(function (s) { return s.unseen; }).length;
      var flags = (posted.unseen ? '<span class="gd-chip new"><i class="fas fa-star"></i> New</span>' : '') +
        (marked && marked.unseen ? '<span class="gd-chip marked"><i class="fas fa-circle-check"></i> Newly marked</span>' : '') +
        (files ? '<span class="gd-chip"><i class="fas fa-paperclip"></i> ' + files + '</span>' : '');
      return '<div class="gd-work' + (x.pending ? ' pending' : '') + '" data-gd="detail" data-p="' + esc(x.path) + '" role="button" tabindex="0">' +
        (waiting ? '<span class="gd-dot" title="Waiting for you">' + waiting + '</span>' : '') +
        '<div class="top"><span class="ic"><i class="fas ' + k.icon + '"></i></span><div style="min-width:0"><div class="kind">' + esc(k.label) + '</div><div class="subj">' + esc(x.subjectName) + '</div></div></div>' +
        '<h4>' + esc(it.title || k.label) + '</h4>' +
        '<div class="dates">' + (posted.at ? 'Set ' + esc(fmt(posted.at)) : '') + (due ? (posted.at ? ' · ' : '') + (it.kind === 'exam' ? 'Exam ' : 'Due ') + esc(fmt(due)) : '') + '</div>' +
        '<div class="st"><i class="fas ' + st.icon + '"></i> ' + esc(st.text) + '</div>' +
        (flags ? '<div class="gd-card-meta" style="margin-top:0">' + flags + '</div>' : '') +
        '<div class="acts">' + (x.unseen
          ? '<button type="button" class="cr-btn sm primary" data-gd="seen" data-p="' + esc(x.path) + '"><i class="fas fa-check"></i> Mark as seen</button>'
          : '<span class="seen"><i class="fas fa-circle-check"></i> Seen</span>') +
          '<button type="button" class="cr-btn sm" data-gd="detail" data-p="' + esc(x.path) + '" style="margin-left:auto"><i class="fas fa-up-right-from-square"></i> Open</button></div>' +
      '</div>';
    }
    function work() {
      var v = scope(S.d), f = S.f;
      var inSubject = v.items.filter(function (x) { return !f.subject || f.subject === 'all' || x.subjectId === f.subject; });
      if (!f.status) f.status = inSubject.some(function (x) { return x.unseen; }) ? 'check' : 'all';
      var list = filtered(v);
      var subj = f.subject && f.subject !== 'all' ? v.subjects.filter(function (s) { return s.id === f.subject; })[0] : null;
      var count = function (st) { var keep = f.status; f.status = st; var n = filtered(v).length; f.status = keep; return n; };
      var unseenShown = list.filter(function (x) { return x.unseen; });
      var h = '<div class="cr-crumb"><a data-gd="home">' + (only === 'exam' ? 'Exams' : 'Guardian Diary') + '</a><i class="fas fa-chevron-right" style="font-size:.6rem"></i><span>' + esc(subj ? subj.name : 'All subjects') + '</span></div>' +
        '<div class="gd-filters">' +
          '<div class="gd-frow"><span class="lbl">Subject</span><select class="gd-select" data-gd-f="subject"><option value="all">All subjects</option>' +
            v.subjects.map(function (s) { return '<option value="' + esc(s.id) + '"' + (f.subject === s.id ? ' selected' : '') + '>' + esc(s.name) + (s.pending ? ' (' + s.pending + ' to check)' : '') + '</option>'; }).join('') + '</select>' +
            '<span class="lbl" style="margin-left:.6rem">Time</span><select class="gd-select" data-gd-f="time">' + TIMES.map(function (t) { return '<option value="' + t[0] + '"' + (f.time === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></div>' +
          '<div class="gd-frow"><span class="lbl">Show</span>' + STATUSES.map(function (s) {
            return '<button type="button" class="gd-pill' + (f.status === s[0] ? ' on' : '') + '" data-gd="status" data-v="' + s[0] + '"><i class="fas ' + s[2] + '"></i> ' + s[1] + ' <span class="n">' + count(s[0]) + '</span></button>';
          }).join('') + '</div>' +
          (only ? '' : '<div class="gd-frow"><span class="lbl">Type</span>' + KINDS.map(function (k) {
            return '<button type="button" class="gd-pill' + (f.kind === k[0] ? ' on' : '') + '" data-gd="kind" data-v="' + k[0] + '">' + k[1] + '</button>';
          }).join('') + '</div>') +
        '</div>' +
        '<div class="gd-toolbar"><div class="cnt">' + list.length + ' ' + (only === 'exam' ? (list.length === 1 ? 'exam' : 'exams') : (list.length === 1 ? 'piece of work' : 'pieces of work')) + ' shown' + (unseenShown.length ? ', ' + unseenShown.length + ' not seen yet' : '') + '</div>' +
          (unseenShown.length ? '<button type="button" class="cr-btn primary" data-gd="seenall"><i class="fas fa-check-double"></i> Mark all ' + unseenShown.length + ' shown as seen</button>' : '') + '</div>';
      h += list.length ? '<div class="gd-grid">' + list.map(cardHtml).join('') + '</div>'
        : '<div class="cr-panel"><div class="cr-empty">' + (f.status === 'check' ? 'Nothing to check here. You are up to date.' : 'Nothing matches these filters.') + '</div></div>';
      root.innerHTML = h;
    }

    /* ---- Detail window: files (download asks to confirm receipt), hand-in, marking, comment ---- */
    function openDetail(path) {
      var x = find(path); if (!x) return;
      var it = x.it, k = KIND[x.kind];
      if (modal) { try { modal.close(true); } catch (e) {} }
      modal = U().openModal({ title: it.title || k.label, wide: true, onClose: function () { modal = null; } });
      modal.el.classList.add('gd-modal');
      var askFor = null;   /* the file just downloaded, waiting for "I have it" */
      var commenting = false;
      function paintDetail() {
        x = find(path);
        var st = statusOf(x), due = it.kind === 'exam' ? it.examDate : it.dueAt, sub = it.sub;
        var b = '<div class="gd-meta"><span class="gd-chip"><i class="fas ' + k.icon + '"></i> ' + esc(k.label) + '</span><span class="gd-chip">' + esc(x.subjectName) + '</span>' +
          (it.topicTitle ? '<span class="gd-chip seen">' + esc(it.topicTitle) + '</span>' : '') +
          (x.stages[0].at ? '<span class="gd-chip seen">Set ' + esc(fmt(x.stages[0].at)) + '</span>' : '') +
          (due ? '<span class="gd-chip seen">' + (it.kind === 'exam' ? 'Exam ' : 'Due ') + esc(fmt(due)) + '</span>' : '') +
          '<span class="cr-badge ' + st.cls + '"><i class="fas ' + st.icon + '"></i> ' + esc(st.text) + '</span></div>';
        if (it.requirements || it.description || it.instructions) b += '<div class="cr-note" style="margin-bottom:.7rem;white-space:pre-wrap">' + esc(String(it.requirements || it.description || it.instructions).slice(0, 1200)) + '</div>';
        b += global.WorkUI.parentFilesHtml ? global.WorkUI.parentFilesHtml(it) : '';
        if (askFor && x.unseen) b += '<div class="gd-confirm"><span class="q"><i class="fas fa-circle-question"></i> Did you receive “' + esc(askFor) + '”? Confirm and this ' + (it.kind === 'exam' ? 'exam' : 'work') + ' is marked as seen.</span>' +
          '<button type="button" class="cr-btn primary sm" data-gd="got"><i class="fas fa-check"></i> Yes, I have it</button><button type="button" class="cr-btn sm" data-gd="notyet">Not yet</button></div>';
        if (sub && /^https?:/i.test(String(sub.fileUrl || ''))) b += '<div class="wk-sec mine" style="margin-bottom:.5rem;padding:.6rem .8rem"><h4 style="margin:0 0 .35rem"><i class="fas fa-upload"></i> ' + esc(child.name || 'Your child') + '’s hand-in</h4><a class="wk-dl alt" href="' + esc(sub.fileUrl) + '" target="_blank" rel="noopener noreferrer"><i class="fas fa-file"></i> ' + esc(sub.fileName || 'Open hand-in') + '</a></div>';
        if (sub && (sub.status === 'Graded' || sub.status === 'Corrections') && (it.kind !== 'exam' || sub.released !== false)) b += global.WorkUI.gradedSectionHtml(sub);
        var seen = x.stages.filter(function (s) { return s.entry; });
        var comments = seen.filter(function (s) { return s.entry.comment; }).map(function (s) {
          return '<div class="gd-comment"><small>Your comment' + (s.stage === 'marked' ? ' on the marked work' : '') + (s.entry.commentAt ? ' · ' + esc(fmtTime(s.entry.commentAt)) : '') + ' · seen by the tutor and the Studio Desk</small>' + esc(s.entry.comment) + '</div>';
        }).join('');
        if (comments) b += '<div class="gd-comments">' + comments + '</div>';
        if (commenting) b += '<div class="gd-cbox"><textarea maxlength="1000" data-gd-text placeholder="Anything the tutor or the Studio Desk should know about this work?">' + esc((seen.slice().reverse().filter(function (s) { return s.entry.comment; })[0] || { entry: { comment: '' } }).entry.comment) + '</textarea>' +
          '<div class="cr-actions" style="margin-top:.4rem"><button type="button" class="cr-btn primary sm" data-gd="save"><i class="fas fa-paper-plane"></i> Save comment</button><button type="button" class="cr-btn sm" data-gd="cancel">Cancel</button></div></div>';
        modal.body.innerHTML = b;
        modal.foot.innerHTML = '<span class="cr-err" data-gd-err></span>' +
          seen.map(function (s) { return '<span class="gd-seen"><i class="fas fa-circle-check"></i> ' + (s.stage === 'marked' ? 'Marked work seen' : (s.entry.via === 'download' ? 'Received' : 'Seen')) + ' ' + esc(fmtTime(s.entry.seenAt)) + '</span>'; }).join(' ') +
          '<button type="button" class="cr-btn" data-gd="comment"><i class="fas fa-comment"></i> ' + (seen.some(function (s) { return s.entry.comment; }) ? 'Edit comment' : 'Add a comment') + '</button>' +
          (x.unseen ? '<button type="button" class="cr-btn primary" data-gd="seen"><i class="fas fa-check"></i> Mark as seen</button>' : '<button type="button" class="cr-btn" data-gd="close">Close</button>');
        if (commenting) { var ta = modal.body.querySelector('[data-gd-text]'); if (ta) ta.focus(); }
      }
      async function act(el, fn) {
        el.disabled = true; var html = el.innerHTML; el.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving';
        try { await fn(); askFor = null; paintDetail(); work2(); }
        catch (err) {
          console.error('guardian diary:', err);
          el.disabled = false; el.innerHTML = html;
          var er = modal && modal.foot.querySelector('[data-gd-err]');
          if (er) er.textContent = 'Could not save: ' + (err && err.code === 'permission-denied' ? 'your account is not linked to this child.' : (err.message || err));
        }
      }
      modal.el.addEventListener('click', function (e) {
        var v = e.target.closest('[data-pfview]');
        if (v) { e.preventDefault(); e.stopPropagation(); global.WorkUI.parentView(v.getAttribute('data-pfview'), v.getAttribute('data-pfname')); return; }
        var dl = e.target.closest('[data-pfdl]');
        if (dl) {
          e.preventDefault(); e.stopPropagation();
          var name = dl.getAttribute('data-pfname'), html = dl.innerHTML;
          dl.disabled = true; dl.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Downloading';
          global.WorkUI.parentDownload(dl.getAttribute('data-pfdl'), name).then(function () {
            dl.disabled = false; dl.innerHTML = html;
            if (find(path).unseen) { askFor = name; paintDetail(); }
          });
          return;
        }
        var el = e.target.closest('[data-gd]'); if (!el) return;
        var a = el.dataset.gd;
        if (a === 'close') modal.close();
        else if (a === 'notyet') { askFor = null; paintDetail(); }
        else if (a === 'comment') { commenting = !commenting; paintDetail(); }
        else if (a === 'cancel') { commenting = false; paintDetail(); }
        else if (a === 'got') act(el, async function () { S.d = await markSeen(S.d, find(path), 'download'); });
        else if (a === 'seen') act(el, async function () { S.d = await markSeen(S.d, find(path), 'button'); });
        else if (a === 'save') act(el, async function () { var ta = modal.body.querySelector('[data-gd-text]'); S.d = await saveComment(S.d, find(path), ta ? ta.value : ''); commenting = false; });
      });
      paintDetail();
    }
    function work2() { if (S.f.subject) work(); else home(); }

    function paint() { if (S.f.subject) work(); else home(); }

    root.onclick = async function (e) {
      var el = e.target.closest('[data-gd]'); if (!el || !root.contains(el)) return;
      var a = el.dataset.gd;
      if (a === 'home') { S.f.subject = null; S.f.status = null; home(); return; }
      if (a === 'open') { S.f.subject = el.dataset.s; S.f.status = null; work(); root.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
      if (a === 'status') { S.f.status = el.dataset.v; work(); return; }
      if (a === 'kind') { S.f.kind = el.dataset.v; work(); return; }
      if (a === 'detail' && !e.target.closest('[data-gd="seen"]')) { openDetail(el.dataset.p); return; }
      if (a === 'seen' || a === 'seenall') {
        e.stopPropagation();
        el.disabled = true; var html = el.innerHTML; el.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving';
        try {
          if (a === 'seen') S.d = await markSeen(S.d, find(el.dataset.p), 'button');
          else {
            var todo = filtered(scope(S.d)).filter(function (x) { return x.unseen; });
            for (var i = 0; i < todo.length; i++) S.d = await markSeen(S.d, find(todo[i].path), 'all');
          }
          work();
        } catch (err) {
          console.error('guardian diary:', err);
          el.disabled = false; el.innerHTML = html;
          alert('Could not save: ' + (err && err.code === 'permission-denied' ? 'your account is not linked to this child.' : (err.message || err)));
        }
      }
    };
    root.onkeydown = function (e) { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.gd === 'detail') openDetail(e.target.dataset.p); };
    root.onchange = function (e) {
      var k = e.target.dataset && e.target.dataset.gdF; if (!k) return;
      S.f[k] = e.target.value; if (k === 'subject') S.f.status = null; work();
    };
    /* Another view of the same diary (the Exams tab, the banner) saved something: show it here too. */
    onChange(function (d) { if (root.__gdGen === gen && d.child.id === child.id && d.parentUid === parentUid && S.d) { S.d = d; if (!modal) paint(); } });

    async function start(fresh) {
      var t = ++token;
      root.innerHTML = U().loaderHtml(only === 'exam' ? 'Loading exams…' : 'Loading the Guardian Diary…');
      try {
        var d = await load(child, parentUid, fresh);
        if (t !== token) return;
        S.d = d; paint();
      } catch (e) {
        console.error('guardian diary load:', e);
        root.innerHTML = '<div class="cr-panel"><div class="cr-empty" style="color:var(--error,#c2415f)"><i class="fas fa-triangle-exclamation"></i> Could not load: ' + esc(e.message || e) + '</div></div>';
      }
    }
    start(opts.fresh);
    return {
      openSubject: function (k) { S.f.subject = k || null; S.f.status = null; if (S.d) paint(); },
      reload: function () { start(true); }
    };
  }

  /* Overview banner, in the portal's panel style: what is waiting, by subject. opts.onOpen(subjectId|null). */
  function mountBanner(host, opts) {
    injectStyle();
    var child = opts.child, parentUid = opts.parentUid, gen = host.__gdGen = (host.__gdGen || 0) + 1;
    function paint(d) {
      if (host.__gdGen !== gen || !d || d.child.id !== child.id || d.parentUid !== parentUid) return;
      if (opts.onCount) opts.onCount(d.pending);
      if (!d.pending) { host.innerHTML = ''; host.style.display = 'none'; return; }
      host.style.display = '';
      var subs = d.subjects.filter(function (s) { return s.pending; });
      host.innerHTML = '<div class="gd-banner" role="status"><span class="bi"><i class="fas fa-book-open-reader"></i><span class="gd-dot">' + d.pending + '</span></span>' +
        '<div class="bt"><b>Guardian Diary: ' + d.pending + ' piece' + (d.pending === 1 ? '' : 's') + ' of work to check</b>' +
        '<span>' + (child.studentType === 'selfled' ? 'The Studio Desk is' : esc(child.name || 'Your child') + '’s tutors are') + ' waiting for you to look at ' + (d.pending === 1 ? 'it' : 'them') + ' and press Mark as seen.</span>' +
        '<div class="chips">' + subs.map(function (s) { return '<button type="button" class="gd-pill" data-s="' + esc(s.id) + '">' + esc(s.name) + ' <span class="n" style="background:var(--error,#E74C3C);color:#fff">' + s.pending + '</span></button>'; }).join('') + '</div></div>' +
        '<button type="button" class="cr-btn primary" data-s=""><i class="fas fa-book-open-reader"></i> Open Guardian Diary</button></div>';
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
          return '<button type="button" class="cr-card gd-card" data-gd="cls" data-id="' + esc(c.id) + '"><div class="ic"><i class="fas ' + subjectIcon(c.subjectId, c.subjectName) + '"></i></div><h4>' + esc(c.subjectName || subjectLabel(c.subjectId)) + '</h4>' +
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
              '<td>' + (p.posted ? '<span class="gd-ok"><i class="fas fa-circle-check"></i> ' + esc(fmtTime(p.posted)) + (p.postedVia === 'download' ? ' · downloaded' : '') + '</span>' : '<span class="gd-no"><i class="fas fa-clock"></i> Not yet</span>') + '</td>' +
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
    subjectIcon: subjectIcon,
    _internals: { subjectIcon: subjectIcon, build: build, itemPath: itemPath, entryId: entryId, postedAt: postedAt, isMarked: isMarked, kindOf: kindOf }
  };
})(window);
