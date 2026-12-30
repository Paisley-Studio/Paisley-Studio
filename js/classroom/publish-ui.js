/* =========================================================
   PUBLISH UI — Paisley Studio (admin Classroom area)
   -----------------------------------------------------------
   The central place where the Studio Desk SELECTS prepared content and
   POSTS it to an audience. It is mounted inside the existing admin
   Classroom (a "Publish" tab and a per-classroom "Publish…" button) —
   it is NOT a separate navigation item and it never authors content.

   One Publish button → four explicit choices:
     Post to All · Post to Tutors · Post to Online Students ·
     Post to Remote Students
   Every choice goes through a review step that lists the selected
   items, the audiences that will receive them and the recipient counts,
   and requires explicit confirmation. The write itself is done by the
   publishClassroomContent Cloud Function (admin-only, idempotent).

   IMPORTANT — audiences are ADDITIVE, never destructive.
   The Cloud Function sets audiences[aud] = true on each posted item.
   It never clears other flags. So a lesson already posted to Remote
   stays posted to Remote even after you later post it to Online.
   The review panel makes this explicit so admins aren't surprised.

   SCOPE
   When mounted with { scope:'remote' }, CHOICES is narrowed to
   "Post to Remote Students" and the item list is filtered to remote-
   posted content only. Not used by the main Classroom Publish tab.
   Used by anything that wants a remote-only publisher.

   Data written per item (see functions/publishing.js):
     audiences:   { online, remote, tutors }
     publication: { <audience>: { publishedAt, publishedBy, ... } }

   Requires: classroom-helpers.js, work-helpers.js, firebase functions SDK.
========================================================= */
(function (global) {
  'use strict';
  var CU = global.ClassroomUI && global.ClassroomUI.util;
  var WH = global.WorkUI && global.WorkUI._h;
  if (!CU || !WH) { console.error('publish-helpers.js needs classroom-helpers.js and work-helpers.js loaded first.'); return; }
  var esc = CU.esc;

  var AUD = {
    online: { label: 'Online Students', icon: 'fa-laptop', desc: 'Normal online students in the matching Key Stage, Year and subject.' },
    remote: { label: 'Remote Students', icon: 'fa-house-laptop', desc: 'Admitted remote students in the matching Key Stage, Year and subject.' },
    selfled: { label: 'Self-Led Students', icon: 'fa-compass', desc: 'Self-led students in the matching Key Stage, Year and subject.' },
    tutors: { label: 'Tutors', icon: 'fa-chalkboard-user', desc: 'Authorised tutors for the subject; they deliver it to their own students.' }
  };
  var ALL_CHOICES = [
    { id: 'all', label: 'Post to All', icon: 'fa-bullhorn', desc: 'Online students, remote students and tutors.', auds: ['online', 'remote', 'tutors'] },
    { id: 'tutors', label: 'Post to Tutors', icon: 'fa-chalkboard-user', desc: 'Tutors only. They can then release it to their own students.', auds: ['tutors'] },
    { id: 'online', label: 'Post to Online Students', icon: 'fa-laptop', desc: 'Normal online students only. Not shown to remote students.', auds: ['online'] },
    { id: 'remote', label: 'Post to Remote Students', icon: 'fa-house-laptop', desc: 'Remote students (and their parents) only. Not shown to online students.', auds: ['remote'] }
  ];
  /* Offered only inside Admin > Self-Led Students ({ scope: 'selfled' }), never in the main Publish tab. */
  var SELFLED_CHOICE = { id: 'selfled', label: 'Send to Self-Led Students', icon: 'fa-compass', desc: 'Everyone self-led in the class, or only the students you pick. Their parents see it too.', auds: ['selfled'] };
  var TYPE_LABEL = { lesson: 'Lesson', assignment: 'Homework', exam: 'Exam', flatExam: 'Exam' };
  var TYPE_ICON = { lesson: 'fa-book-open', assignment: 'fa-clipboard-check', exam: 'fa-file-pen', flatExam: 'fa-file-pen' };
  var MAX_CLASSROOMS = 12;

  function injectStyle() {
    if (document.getElementById('pb-style')) return;
    var st = document.createElement('style'); st.id = 'pb-style';
    st.textContent = [
      '.pb-bar{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:.7rem;flex-wrap:wrap;background:var(--surface,#fff);border:1px solid var(--line,rgba(38,51,49,.1));border-radius:14px;padding:.7rem .9rem;margin:.8rem 0;box-shadow:0 6px 18px rgba(36,95,90,.08)}',
      '.pb-bar .n{font-weight:800;color:var(--brand-deep,#245F5A);font-size:.86rem}',
      '.pb-menu-wrap{position:relative;margin-left:auto}',
      '.pb-menu{position:absolute;right:0;top:calc(100% + 6px);width:min(340px,86vw);background:var(--surface,#fff);border:1px solid var(--line,rgba(38,51,49,.12));border-radius:14px;box-shadow:0 18px 40px rgba(36,95,90,.2);padding:.4rem;z-index:40}',
      '.pb-menu button{display:flex;gap:.7rem;align-items:flex-start;width:100%;text-align:left;border:0;background:transparent;border-radius:10px;padding:.65rem .7rem;cursor:pointer;font-family:inherit;color:inherit}',
      '.pb-menu button:hover,.pb-menu button:focus{background:var(--sage,#E5F2EF);outline:none}',
      '.pb-menu .ic{width:34px;height:34px;border-radius:10px;background:rgba(85,191,179,.16);color:var(--brand-deep,#245F5A);display:flex;align-items:center;justify-content:center;flex-shrink:0}',
      '.pb-menu b{display:block;font-size:.86rem;color:var(--brand-deep,#245F5A)}',
      '.pb-menu small{display:block;font-size:.72rem;color:var(--muted,#5A6E6A);line-height:1.35}',
      '.pb-chip{display:inline-flex;align-items:center;gap:.25rem;padding:.14rem .5rem;border-radius:99px;font-size:.66rem;font-weight:800;margin:0 .15rem .15rem 0}',
      '.pb-chip.on{background:rgba(46,184,114,.14);color:#1d8b57}',
      '.pb-chip.off{background:rgba(90,110,106,.1);color:var(--muted,#5A6E6A);opacity:.75}',
      '.pb-row{display:flex;align-items:center;cursor:pointer;gap:.7rem;padding:.65rem .9rem;border-top:1px solid var(--line-soft,rgba(38,51,49,.06))}',
      '.pb-row:hover{background:var(--paper,#F1F9F7)}',
      '.pb-row input[type=checkbox]{margin:0;flex:0 0 auto;width:17px;height:17px;accent-color:var(--brand-deep,#245F5A)}',
      '.pb-row .pb-main{flex:1;min-width:0}',
      '.pb-row .pb-ic{flex:0 0 auto;width:2rem;height:2rem;border-radius:9px;background:rgba(85,191,179,.16);color:var(--brand-deep,#245F5A);display:grid;place-items:center;font-size:.82rem}',
      '.pb-row .pb-auds{flex:0 0 auto}',
      '.cr-filters.pb-find{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:.6rem;margin-bottom:.6rem}.cr-filters.pb-find select,.cr-filters.pb-find input{width:100%;min-width:0}',
      '@media (max-width:760px){.pb-row{flex-wrap:wrap}.pb-row .pb-auds{flex:1 1 100%;padding-left:1.8rem}}',
      '.pb-row .t{display:block;overflow-wrap:anywhere;font-weight:700;font-size:.88rem}',
      '.pb-row .s{display:block;margin-top:.1rem;font-size:.74rem;color:var(--muted,#5A6E6A)}',
      '.pb-group{border:1px solid var(--line,rgba(38,51,49,.1));border-radius:14px;background:var(--surface,#fff);overflow:hidden;margin-bottom:.9rem}',
      '.pb-group-head .gt{flex:1;min-width:160px;cursor:pointer}.pb-group-head small{display:block;font-weight:500;color:var(--muted,#5A6E6A);font-size:.74rem;padding-left:1.05rem}',
      '.pb-group-head{display:flex;align-items:center;gap:.6rem;background:var(--sage,#E5F2EF);padding:.6rem .9rem;font-weight:800;color:var(--brand-deep,#245F5A);font-size:.86rem;flex-wrap:wrap}',
      '.pb-review ul{margin:.3rem 0 .8rem;padding-left:1.1rem;font-size:.84rem}',
      '.pb-review .box{background:var(--paper,#F1F9F7);border:1px solid var(--line,rgba(38,51,49,.1));border-radius:12px;padding:.7rem .9rem;margin-bottom:.8rem;font-size:.84rem}',
      '.pb-review h4{margin:.2rem 0 .3rem;font-size:.74rem;text-transform:uppercase;letter-spacing:.04em;color:var(--brand-deep,#245F5A)}',
      '.pb-warn{background:rgba(232,163,61,.13);border:1px solid rgba(232,163,61,.4);border-radius:12px;padding:.6rem .8rem;font-size:.82rem;margin-bottom:.8rem}',
      '.pb-info{background:rgba(74,144,217,.1);border:1px solid rgba(74,144,217,.35);color:#2b6cad;border-radius:12px;padding:.6rem .8rem;font-size:.82rem;margin-bottom:.8rem}',
      '.pb-list{max-height:220px;overflow:auto}',
      '.pb-who{border:1px solid var(--line,rgba(38,51,49,.12));border-radius:14px;padding:.85rem .95rem;margin-bottom:.8rem;background:var(--surface,#fff)}',
      '.pb-who h4{display:flex;align-items:center;gap:.45rem}',
      '.pb-opts{display:flex;flex-wrap:wrap;gap:.45rem;margin:.35rem 0 .55rem}',
      '.pb-opt{display:inline-flex;align-items:center;gap:.4rem;padding:.42rem .75rem;border:1.5px solid var(--line,rgba(38,51,49,.14));border-radius:99px;font-size:.8rem;font-weight:700;cursor:pointer;background:#fff}',
      '.pb-opt:has(input:checked){border-color:var(--brand-deep,#245F5A);background:rgba(85,191,179,.12);color:var(--brand-deep,#245F5A)}',
      '.pb-opt input{accent-color:var(--brand-deep,#245F5A);margin:0}',
      '.pb-pick{border:1px solid var(--line,rgba(38,51,49,.1));border-radius:12px;overflow:hidden}',
      '.pb-pick-tools{display:flex;gap:.4rem;flex-wrap:wrap;align-items:center;padding:.5rem;background:var(--paper,#F1F9F7);border-bottom:1px solid var(--line,rgba(38,51,49,.08))}',
      '.pb-pick-tools input[type=search]{flex:1;min-width:160px;padding:.42rem .6rem;border:1px solid var(--line,rgba(38,51,49,.15));border-radius:8px;font:inherit;font-size:.82rem}',
      '.pb-pick-tools .cnt{font-size:.76rem;font-weight:800;color:var(--brand-deep,#245F5A);margin-left:auto}',
      '.pb-pick-list{max-height:240px;overflow:auto}',
      '.pb-pick-list label{display:flex;align-items:center;gap:.6rem;padding:.45rem .7rem;border-top:1px solid var(--line-soft,rgba(38,51,49,.06));font-size:.83rem;cursor:pointer}',
      '.pb-pick-list label:hover{background:var(--paper,#F1F9F7)}',
      '.pb-pick-list input{width:16px;height:16px;accent-color:var(--brand-deep,#245F5A)}',
      '.pb-pick-list small{color:var(--muted,#5A6E6A);margin-left:auto;font-size:.72rem}',
      '.pb-freeze{display:flex;gap:.6rem;align-items:flex-start;background:rgba(243,156,18,.1);border:1px solid rgba(243,156,18,.45);border-radius:12px;padding:.7rem .85rem;font-size:.83rem;margin-bottom:.8rem}',
      '.pb-freeze i{color:#9A5B00;margin-top:.15rem}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function typeRank(it) { return { lesson: 0, assignment: 1 }[it.type] == null ? 2 : { lesson: 0, assignment: 1 }[it.type]; }
  function ksNum(ks) { var m = /Key Stage\s*(\d)/i.exec(String(ks || '')); return m ? m[1] : ''; }
  function legacyAud(type, d) {
    var live = type === 'lesson' ? (d.status === 'published' || d.status === 'scheduled') : (type === 'assignment' ? true : d.status === 'Published');
    return { online: live, remote: false, tutors: true };
  }
  function effAud(type, d) { return d.audiences && typeof d.audiences === 'object' ? d.audiences : legacyAud(type, d); }
  function chips(a) {
    return Object.keys(AUD).map(function (k) {
      return '<span class="pb-chip ' + (a[k] ? 'on' : 'off') + '" title="' + (a[k] ? 'Posted to ' : 'Not posted to ') + esc(AUD[k].label) + '"><i class="fas ' + AUD[k].icon + '"></i> ' + esc(AUD[k].label.replace(' Students', '')) + '</span>';
    }).join('');
  }
  function stateText(it) {
    if (it.type === 'lesson') return it.status === 'published' ? 'Ready' : (it.status === 'scheduled' ? 'Scheduled ' + (it.publishAt ? CU.fmtDateTime(it.publishAt) : '') : (it.status === 'archived' ? 'Archived' : 'Draft'));
    if (it.type === 'assignment') return it.dueAt ? 'Due ' + CU.fmtDateTime(it.dueAt) : 'No deadline';
    return (it.status || 'Draft') + (it.examDate ? ' · ' + CU.fmtDateTime(it.examDate) : '');
  }
  function blocked(it) { return it.status === 'archived' || it.status === 'Closed'; }

  /* ---------------------------------------------------------
     Load every item of one classroom
  --------------------------------------------------------- */
  async function loadClassroomItems(cls) {
    var cid = cls.id, items = [];
    var topics = await CU.loadTopics(cid);
    var base = { cid: cid, ks: cls.keyStage, year: cls.year, subjectId: cls.subjectId, clsLabel: CU.displayName(cls) + ' · Year ' + cls.year };
    await Promise.all(topics.map(async function (t) {
      var res = await Promise.all([
        CU.clsRef(cid).collection('topics').doc(t.id).collection('lessons').get().catch(function () { return { docs: [] }; }),
        WH.coll(cid, t.id, 'assignment').get().catch(function () { return { docs: [] }; }),
        WH.coll(cid, t.id, 'exam').get().catch(function () { return { docs: [] }; })
      ]);
      [['lesson', 'lessons', res[0]], ['assignment', 'assignments', res[1]], ['exam', 'exams', res[2]]].forEach(function (g) {
        g[2].docs.forEach(function (d) {
          var data = d.data();
          items.push(Object.assign({}, base, data, { id: d.id, type: g[0], path: 'classrooms/' + cid + '/topics/' + t.id + '/' + g[1] + '/' + d.id, tid: t.id, topicTitle: t.title, audiencesEff: effAud(g[0], data) }));
        });
      });
    }));
    var flat = await WH.flatExamsRef(cid).get().catch(function () { return { docs: [] }; });
    flat.docs.forEach(function (d) {
      var data = d.data();
      items.push(Object.assign({}, base, data, { id: d.id, type: 'flatExam', path: 'classrooms/' + cid + '/exams/' + d.id, tid: '', topicTitle: 'Midterm / End of Term exams', audiencesEff: effAud('flatExam', data) }));
    });
    return items;
  }

  function audOf(s) { var t = s && s.studentType; return /^(remote|tuition|selfled)$/.test(t || '') ? t : 'online'; }
  async function freezeState(types) {
    try {
      var d = await db.collection('devMode').doc('freeze').get();
      if (!d.exists) return null;
      var c = d.data() || {}, until = c.until && c.until.toMillis ? c.until.toMillis() : 0;
      if (c.on !== true || (until && until < Date.now())) return null;
      var areas = types.map(function (t) { return t === 'lesson' ? 'classes' : (t === 'assignment' ? 'homework' : 'exams'); });
      if (!areas.some(function (a) { return c.areas && c.areas[a] === true; })) return null;
      return c;
    } catch (e) { return null; }
  }
  /* ---------------------------------------------------------
     Workspace
     opts: { user, classrooms?, lockClassroom?, scope?, onChange? }
       scope: 'remote'  → only "Post to Remote Students" is offered, and only
                          remote-posted items are loaded. Optional.
  --------------------------------------------------------- */
  function mount(root, opts) {
    injectStyle(); CU.injectStyle(); WH.injectStyle && WH.injectStyle();
    root.classList.add('cr-root');
    var scope = opts.scope || null;
    var selfled = scope === 'selfled';
    var CHOICES = selfled ? [SELFLED_CHOICE] : scope === 'remote'
      ? ALL_CHOICES.filter(function (c) { return c.id === 'remote'; })
      : ALL_CHOICES;
    var S = { classrooms: opts.classrooms || null, items: [], selected: {}, folded: {}, loaded: false,
      f: { ks: '', year: '', subject: '', topic: '', type: '', state: '', aud: '', q: '' }, menuOpen: false };
    if (opts.lockClassroom) S.lock = opts.lockClassroom;

    function sel(id, all, pairs, cur) {
      return '<select data-f="' + id + '" aria-label="' + esc(all) + '"><option value="">' + esc(all) + '</option>' +
        pairs.map(function (p) { return '<option value="' + esc(p[0]) + '"' + (String(cur) === String(p[0]) ? ' selected' : '') + '>' + esc(p[1]) + '</option>'; }).join('') + '</select>';
    }

    async function ensureClassrooms() {
      if (S.classrooms) return;
      S.classrooms = CU.snapDocs(await db.collection('classrooms').get());
    }
    function matchingClassrooms() {
      return (S.classrooms || []).filter(function (c) {
        if (S.lock) return c.id === S.lock;
        return (!S.f.ks || c.keyStage === S.f.ks) && (!S.f.year || String(c.year) === S.f.year) && (!S.f.subject || c.subjectId === S.f.subject);
      });
    }

    async function loadItems() {
      var list = matchingClassrooms();
      if (!S.lock && !S.f.ks && !S.f.subject && !S.f.year) { S.items = []; S.loaded = false; S.hint = 'Choose a Key Stage, Year or subject to load its content.'; return render(); }
      if (list.length > MAX_CLASSROOMS) { S.items = []; S.loaded = false; S.hint = 'That matches ' + list.length + ' classrooms. Narrow the filters to ' + MAX_CLASSROOMS + ' or fewer.'; return render(); }
      if (!list.length) { S.items = []; S.loaded = true; S.hint = 'No classroom matches these filters.'; return render(); }
      S.hint = ''; S.loading = true; render();
      try {
        var parts = await Promise.all(list.map(loadClassroomItems));
        S.items = [].concat.apply([], parts);
        // scope:'remote' → only items already posted to remote, or authored in
        // the Classwork tab (which forces remote). Everything else is hidden so
        // a remote-only publisher cannot accidentally widen the audience.
        if (scope === 'remote') S.items = S.items.filter(function (it) { return it.audiencesEff.remote === true; });
        S.loaded = true;
      } catch (e) { S.hint = 'Could not load content: ' + (e.message || e); S.items = []; }
      S.loading = false; S.selected = {};
      /* Opened from an editor ("Save and choose who gets it"): that item comes ticked. */
      if (opts.preselect && !S.preselected) { S.preselected = true; opts.preselect.forEach(function (pth) { if (S.items.some(function (i) { return i.path === pth; })) S.selected[pth] = true; }); }
      render();
    }

    function visible() {
      var f = S.f;
      return S.items.filter(function (it) {
        if (f.topic && it.topicTitle !== f.topic) return false;
        if (f.type && (f.type === 'exam' ? (it.type !== 'exam' && it.type !== 'flatExam') : it.type !== f.type)) return false;
        if (f.aud) {
          var parts = f.aud.split(':'); var on = !!it.audiencesEff[parts[1]];
          if (parts[0] === 'posted' && !on) return false;
          if (parts[0] === 'not' && on) return false;
        }
        if (f.state === 'draft' && !(it.status === 'draft' || it.status === 'Draft')) return false;
        if (f.state === 'ready' && !(it.status === 'published' || it.status === 'Published' || it.type === 'assignment')) return false;
        if (f.state === 'scheduled' && it.status !== 'scheduled') return false;
        if (f.q && (String(it.title) + ' ' + String(it.topicTitle || '')).toLowerCase().indexOf(f.q.toLowerCase()) === -1) return false;
        return true;
      }).sort(function (a, b) { return String(a.clsLabel).localeCompare(String(b.clsLabel)) || String(a.topicTitle).localeCompare(String(b.topicTitle)) || typeRank(a) - typeRank(b) || CU.byOrder(a, b); });
    }

    function render() {
      var f = S.f, rows = visible(), nSel = Object.keys(S.selected).length;
      var topics = {}; S.items.forEach(function (i) { topics[i.topicTitle] = 1; });
      var h = '<div class="cr-bar"><div><h3>' + (selfled ? 'Send lessons, homework and exams' : 'Publish content') + '</h3><div class="cr-sub">' + (selfled ? 'Everything already prepared for the school is here. Tick what you want, then send it to self-led students.' : 'Select prepared lessons, homework and exams, then post them to the right audience. Content is prepared once (in the classroom) — posting never duplicates it.') + '</div></div></div>';
      if (scope === 'remote') {
        h += '<div class="pb-info"><i class="fas fa-house-laptop"></i> <b>Remote only.</b> This publisher posts content to remote students. Adding a Remote audience does not remove other audiences already set on an item.</div>';
      }
      if (!S.lock) {
        h += '<div class="cr-filters pb-find">' +
          sel('ks', 'Key Stage', CU.KEY_STAGES.map(function (k) { return [k, CU.ksShort(k)]; }), f.ks) +
          sel('year', 'Year', [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(function (y) { return [String(y), 'Year ' + y]; }), f.year) +
          sel('subject', 'Subject', LMZ_SUBJECTS.map(function (s) { return [s.id, s.name]; }), f.subject) + '</div>';
      }
      if (S.loaded) h += '<div class="cr-filters pb-find">' +
        sel('topic', 'All topics', Object.keys(topics).sort().map(function (t) { return [t, t]; }), f.topic) +
        sel('type', 'All content types', [['lesson', 'Lessons'], ['assignment', 'Homework'], ['exam', 'Exams']], f.type) +
        sel('state', 'Any state', [['draft', 'Draft'], ['ready', 'Ready'], ['scheduled', 'Scheduled']], f.state) +
        sel('aud', 'Any publication status', [['posted:online', 'Posted to Online'], ['not:online', 'Not posted to Online'], ['posted:remote', 'Posted to Remote'], ['not:remote', 'Not posted to Remote'], ['posted:selfled', 'Sent to Self-Led'], ['not:selfled', 'Not sent to Self-Led'], ['posted:tutors', 'Posted to Tutors'], ['not:tutors', 'Not posted to Tutors']], f.aud) +
        '<input type="search" data-f="q" placeholder="Search title or topic…" value="' + esc(f.q) + '" aria-label="Search"></div>';

      h += '<div class="pb-bar" role="region" aria-label="Publishing actions"><span class="n">' + nSel + ' selected</span>' +
        '<button type="button" class="cr-btn sm" data-a="select-all">Select all shown</button>' +
        '<button type="button" class="cr-btn sm" data-a="clear"' + (nSel ? '' : ' disabled') + '>Clear</button>' +
        '<div class="pb-menu-wrap"><button type="button" class="cr-btn primary" data-a="menu" aria-haspopup="true" aria-expanded="' + S.menuOpen + '"' + (nSel ? '' : ' disabled') + '><i class="fas fa-paper-plane"></i> ' + (selfled ? 'Send' : 'Publish') + ' <i class="fas fa-chevron-down" style="font-size:.65rem"></i></button>' +
        (S.menuOpen ? '<div class="pb-menu" role="menu">' + CHOICES.map(function (c) {
          return '<button type="button" role="menuitem" data-a="choose" data-c="' + c.id + '"><span class="ic"><i class="fas ' + c.icon + '"></i></span><span><b>' + esc(c.label) + '</b><small>' + esc(c.desc) + '</small></span></button>';
        }).join('') + '</div>' : '') + '</div></div>';

      if (S.loading) h += '<div class="cr-empty">Loading content…</div>';
      else if (S.hint) h += '<div class="cr-panel"><div class="cr-empty">' + esc(S.hint) + '</div></div>';
      else if (!S.loaded) h += '<div class="cr-panel"><div class="cr-empty">Choose a Key Stage, Year or subject to see its work.</div></div>';
      else if (!rows.length) h += '<div class="cr-panel"><div class="cr-empty">Nothing matches these filters. Prepare lessons and homework in the classroom first, then come back to post them.</div></div>';
      else {
        var groups = {}, order = [];
        rows.forEach(function (it) { var k = it.clsLabel + ' — ' + it.topicTitle; if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(it); });
        order.forEach(function (k) {
          var g = groups[k], shut = !!S.folded[k], free = g.filter(function (it) { return !blocked(it); }), allOn = free.length > 0 && free.every(function (it) { return S.selected[it.path]; });
          h += '<div class="pb-group"><div class="pb-group-head"><span class="gt" data-a="fold" data-k="' + esc(k) + '" role="button" tabindex="0" aria-expanded="' + !shut + '"><i class="fas fa-chevron-' + (shut ? 'right' : 'down') + '" style="font-size:.7rem;margin-right:.4rem"></i>' + esc(g[0].topicTitle) + '<small>' + esc(g[0].clsLabel) + ' · ' + g.length + (g.length === 1 ? ' item' : ' items') + '</small></span>' +
            '<button type="button" class="cr-btn sm" data-a="topic-all" data-k="' + esc(k) + '"' + (free.length ? '' : ' disabled') + '>' + (allOn ? 'Clear these' : 'Select these') + '</button></div>' + (shut ? '' : g.map(function (it) {
            var dis = blocked(it);
            return '<label class="pb-row"><input type="checkbox" data-p="' + esc(it.path) + '"' + (S.selected[it.path] ? ' checked' : '') + (dis ? ' disabled' : '') + ' aria-label="Select ' + esc(it.title) + '">' +
              '<span class="pb-ic"><i class="fas ' + TYPE_ICON[it.type] + '"></i></span><span class="pb-main"><span class="t">' + esc(it.title) + '</span>' +
              '<span class="s">' + esc(TYPE_LABEL[it.type]) + ' · ' + esc(stateText(it)) + (it.type === 'lesson' && it.attachments && it.attachments.length ? ' · ' + it.attachments.length + ' resource' + (it.attachments.length === 1 ? '' : 's') : '') + '</span></span>' +
              '<span class="pb-auds">' + chips(it.audiencesEff) + '</span></label>';
          }).join('')) + '</div>';
        });
      }
      root.innerHTML = h;
    }

    /* -------------------- review + confirm -------------------- */
    async function countRecipients(clsIds) {
      var out = { online: 0, remote: 0, tuition: 0, selfled: 0 };
      var seen = {};
      for (var i = 0; i < clsIds.length; i++) {
        var cls = (S.classrooms || []).filter(function (c) { return c.id === clsIds[i]; })[0]; if (!cls) continue;
        try {
          var students = await WH.loadEnrolled(cls);
          students.forEach(function (s) {
            if (String(s.status || '').toLowerCase() === 'suspended' || seen[s.id]) return; seen[s.id] = 1;
            out[audOf(s)]++;
          });
        } catch (e) { out.error = true; }
      }
      return out;
    }

    /* ---------- who exactly gets it ----------
       Students: the whole class, or the ones the desk ticks (delivered by name, like a tutor's release).
       Tutors: everyone who teaches it, only the ones ticked (only they are told), or none.
       Developer mode's freeze narrows it further, on the server. */
    async function whoBox(host, picked, choice) {
      var cids = Array.from(new Set(picked.map(function (i) { return i.cid; })));
      var cls = cids.length === 1 ? (S.classrooms || []).filter(function (c) { return c.id === cids[0]; })[0] : null;
      var studentAuds = choice.auds.filter(function (a) { return a !== 'tutors'; }), wantsTutors = choice.auds.indexOf('tutors') !== -1;
      var W = { students: 'all', tutors: 'all', studentList: [], tutorList: [], pickS: {}, pickT: {}, q: '', qt: '' };
      host.innerHTML = '<div class="cr-empty">Loading students and tutors…</div>';
      var fz = await freezeState(picked.map(function (i) { return i.type; }));
      if (cls && studentAuds.length) {
        try { W.studentList = (await WH.loadEnrolled(cls)).filter(function (s) { return String(s.status || '').toLowerCase() !== 'suspended' && studentAuds.indexOf(audOf(s)) !== -1; }); } catch (e) { W.studentList = []; }
      }
      if (cls && wantsTutors) {
        try {
          var ts = await db.collection('tutorAccounts').where('subjects', 'array-contains', cls.subjectId).get();
          W.tutorList = ts.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).filter(function (t) {
            if (String(t.status || '').toLowerCase() === 'suspended') return false;
            return !(t.keyStages || []).length || t.keyStages.indexOf(cls.keyStage) !== -1;
          }).sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
        } catch (e) { W.tutorList = []; }
      }
      /* Self-led: how many of the chosen items this student already has. */
      function hasText(s) {
        var n = picked.filter(function (it) { return (it.releasedTo || []).indexOf(s.id) !== -1 || (it.audiencesEff.selfled === true && !lmzWorkPredatesStudent(s, it, s.id)); }).length;
        return n === picked.length ? 'Has it' : (n ? 'Has ' + n + ' of ' + picked.length : '');
      }
      function listHtml(kind) {
        var all = kind === 's' ? W.studentList : W.tutorList, q = (kind === 's' ? W.q : W.qt).toLowerCase(), pick = kind === 's' ? W.pickS : W.pickT;
        var rows = all.filter(function (x) { return !q || (String(x.name || '') + ' ' + String(x.email || '')).toLowerCase().indexOf(q) !== -1; });
        var n = Object.keys(pick).length;
        return '<div class="pb-pick"><div class="pb-pick-tools"><input type="search" data-wq="' + kind + '" placeholder="Search by name or email" value="' + esc(kind === 's' ? W.q : W.qt) + '">' +
          '<button type="button" class="cr-btn sm" data-wall="' + kind + '">Tick all shown</button><button type="button" class="cr-btn sm" data-wnone="' + kind + '">Clear</button><span class="cnt">' + n + ' ticked</span></div>' +
          '<div class="pb-pick-list">' + (rows.length ? rows.map(function (x) {
            return '<label><input type="checkbox" data-wp="' + kind + '" value="' + esc(x.id) + '"' + (pick[x.id] ? ' checked' : '') + '><span>' + esc(x.name || 'No name') + '</span><small>' + esc(kind === 's' ? (selfled ? hasText(x) : audOf(x) === 'online' ? 'Online' : audOf(x) === 'remote' ? 'Remote' : 'Tuition') : (x.email || '')) + '</small></label>';
          }).join('') : '<div class="cr-empty" style="padding:.8rem">Nobody matches.</div>') + '</div></div>';
      }
      function paint() {
        var allowNames = fz ? (fz.allow || []).map(function (a) { return a.name || a.email || 'Test account'; }) : [];
        var h = (fz ? '<div class="pb-freeze"><i class="fas fa-snowflake"></i><div><b>Developer mode freeze is on.</b> ' +
            ((fz.audiences || {}).students ? 'Students get this only if they are one of your test accounts' + (allowNames.length ? ' (' + esc(allowNames.slice(0, 6).join(', ')) + (allowNames.length > 6 ? '…' : '') + ')' : ': you have none, so no student gets it') + '. ' : '') +
            ((fz.audiences || {}).tutors ? 'Only tutor test accounts are told. ' : '') +
            'Alerts and emails to frozen people are held. Admin > Settings > Developer mode changes this.</div></div>' : '');
        if (studentAuds.length) {
          h += '<div class="pb-who"><h4><i class="fas fa-user-graduate"></i> Students</h4>' +
            (cls ? '<div class="pb-opts"><label class="pb-opt"><input type="radio" name="pbS" value="all"' + (W.students === 'all' ? ' checked' : '') + '> Everyone in the class (' + W.studentList.length + ')</label>' +
              '<label class="pb-opt"><input type="radio" name="pbS" value="pick"' + (W.students === 'pick' ? ' checked' : '') + '> Only students I pick</label></div>' +
              (W.students === 'pick' ? listHtml('s') + '<div class="cr-note" style="margin-top:.4rem">Only the ticked students and their parents get it. Nobody else in the class sees it.</div>' : '')
              : '<div class="cr-note">Several classes are selected, so it goes to everyone in each class. To pick students, post one class at a time.</div>') + '</div>';
        }
        if (wantsTutors) {
          h += '<div class="pb-who"><h4><i class="fas fa-chalkboard-user"></i> Tutors</h4><div class="pb-opts">' +
            '<label class="pb-opt"><input type="radio" name="pbT" value="all"' + (W.tutors === 'all' ? ' checked' : '') + '> All tutors who teach it' + (cls ? ' (' + W.tutorList.length + ')' : '') + '</label>' +
            (cls ? '<label class="pb-opt"><input type="radio" name="pbT" value="pick"' + (W.tutors === 'pick' ? ' checked' : '') + '> Only tutors I pick</label>' : '') +
            '<label class="pb-opt"><input type="radio" name="pbT" value="none"' + (W.tutors === 'none' ? ' checked' : '') + '> No tutors</label></div>' +
            (W.tutors === 'pick' ? listHtml('t') + '<div class="cr-note" style="margin-top:.4rem">Only the ticked tutors are told. They get their own email (get ready to mark); never the paper or the students’ email.</div>' : '') + '</div>';
        }
        host.innerHTML = h;
      }
      host.addEventListener('change', function (e) {
        var t = e.target;
        if (t.name === 'pbS') { W.students = t.value; paint(); }
        else if (t.name === 'pbT') { W.tutors = t.value; paint(); }
        else if (t.dataset.wp) { var m2 = t.dataset.wp === 's' ? W.pickS : W.pickT; if (t.checked) m2[t.value] = 1; else delete m2[t.value]; var c = t.closest('.pb-pick').querySelector('.cnt'); if (c) c.textContent = Object.keys(m2).length + ' ticked'; }
      });
      host.addEventListener('input', function (e) {
        var k = e.target.dataset.wq; if (!k) return;
        if (k === 's') W.q = e.target.value; else W.qt = e.target.value;
        var pos = e.target.selectionStart; paint();
        var i = host.querySelector('[data-wq="' + k + '"]'); if (i) { i.focus(); i.setSelectionRange(pos, pos); }
      });
      host.addEventListener('click', function (e) {
        var a = e.target.closest('[data-wall],[data-wnone]'); if (!a) return;
        var k = a.dataset.wall || a.dataset.wnone, m2 = k === 's' ? W.pickS : W.pickT;
        if (a.dataset.wnone) Object.keys(m2).forEach(function (x) { delete m2[x]; });
        else [].forEach.call(host.querySelectorAll('[data-wp="' + k + '"]'), function (b) { m2[b.value] = 1; });
        paint();
      });
      paint();
      return {
        frozen: !!fz,
        targets: function () {
          var t = {};
          if (W.students === 'pick') { var ss = Object.keys(W.pickS); if (!ss.length) throw new Error('Tick at least one student, or choose Everyone in the class.'); t.students = ss; }
          if (wantsTutors) {
            if (W.tutors === 'none') t.tutors = 'none';
            else if (W.tutors === 'pick') { var tt = Object.keys(W.pickT); if (!tt.length) throw new Error('Tick at least one tutor, or choose All tutors / No tutors.'); t.tutors = tt; }
            else t.tutors = 'all';
          }
          return t;
        }
      };
    }

    async function review(choiceId) {
      var choice = CHOICES.filter(function (c) { return c.id === choiceId; })[0];
      var picked = S.items.filter(function (it) { return S.selected[it.path]; });
      if (!picked.length) return;
      S.menuOpen = false; render();
      var requestId = 'pub_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      var m = CU.openModal({ title: choice.label + ' — review', wide: true });
      m.body.innerHTML = '<div class="cr-empty">Preparing review…</div>';
      m.foot.innerHTML = '<button type="button" class="cr-btn" data-a="x">Cancel</button>';
      m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(true); };
      var counts = await countRecipients(Array.from(new Set(picked.map(function (i) { return i.cid; }))));

      var already = [], fresh = [], drafts = [], skipped = [], scheduled = [];
      var alreadyRemoteWidening = [];   // items that already had remote=true and now get a different audience added
      picked.forEach(function (it) {
        var need = choice.auds.filter(function (a) { return !it.audiencesEff[a]; });
        if (blocked(it)) skipped.push(it);
        else if (!need.length && !selfled) already.push(it);   /* self-led: a student who joined later may still need it */
        else {
          fresh.push(it);
          if (it.status === 'draft' || it.status === 'Draft') drafts.push(it);
          if (it.status === 'scheduled') scheduled.push(it);
          // If this item already carries remote=true and the current choice would
          // add some other audience, flag it — the CF is additive, so Remote stays.
          var addsOther = !selfled && choice.auds.some(function (a) { return a !== 'remote'; });
          if (it.audiencesEff.remote === true && addsOther) alreadyRemoteWidening.push(it);
        }
      });
      var ksList = Array.from(new Set(picked.map(function (i) { return CU.ksShort(i.ks); }))).join(', ');
      var subjList = Array.from(new Set(picked.map(function (i) { return i.clsLabel; }))).join('; ');
      var topicList = Array.from(new Set(picked.map(function (i) { return i.topicTitle; })));
      var recipients = choice.auds.map(function (a) {
        if (a === 'tutors') return '<li><b>Tutors</b> — authorised tutors for the subject (they deliver it to their own students).</li>';
        return '<li><b>' + esc(AUD[a].label) + '</b> — ' + (counts.error ? 'recipient count unavailable' : counts[a] + ' enrolled student' + (counts[a] === 1 ? '' : 's')) + ' (plus their linked parents).</li>';
      }).join('');
      var needsTick = fresh.length >= 5 || choice.id === 'all';

      m.body.className = 'cr-modal-body pb-review';
      m.body.innerHTML =
        '<div class="box"><h4>Audience</h4><ul style="margin:.2rem 0 0">' + recipients + '</ul>' +
        (choice.id === 'online' ? '<div class="cr-note">Remote students will <b>not</b> see this. Items already posted to Remote stay posted to Remote.</div>' : '') +
        (choice.id === 'remote' ? '<div class="cr-note">Online students will <b>not</b> see this.</div>' : '') +
        (selfled ? '<div class="cr-note">Only self-led students and their parents get this. A student who joins later starts fresh: pick them by name to send them earlier work.</div>' : '') +
        (choice.id === 'tutors' ? '<div class="cr-note">Students will not see this until a tutor releases it.</div>' : '') +
        (choice.id === 'all' ? '<div class="cr-note">Every item in the list will be visible to Online, Remote and Tutors.</div>' : '') +
        '</div>' +
        (alreadyRemoteWidening.length ? '<div class="pb-info"><i class="fas fa-circle-info"></i> <b>Audiences are additive.</b> ' + alreadyRemoteWidening.length + ' item' + (alreadyRemoteWidening.length === 1 ? '' : 's') + ' in this selection ' + (alreadyRemoteWidening.length === 1 ? 'is' : 'are') + ' already posted to Remote. Adding another audience does not remove Remote — the item stays visible to remote students unless it is explicitly retracted elsewhere.</div>' : '') +
        '<div id="pbWho"></div>' +
        '<div class="box"><h4>Content</h4>Key Stage: <b>' + esc(ksList) + '</b><br>Subject / Year: <b>' + esc(subjList) + '</b><br>Topics: ' + esc(topicList.join(', ')) + '</div>' +
        '<h4>Will be posted (' + fresh.length + ')</h4><div class="pb-list"><ul>' + (fresh.length ? fresh.map(function (it) {
          return '<li>' + esc(it.title) + ' <span class="cr-note">— ' + esc(TYPE_LABEL[it.type]) + ', ' + esc(stateText(it)) + '</span></li>';
        }).join('') : '<li class="cr-note">Nothing new — everything selected is already posted to this audience.</li>') + '</ul></div>' +
        (already.length ? '<div class="cr-note">Already posted to this audience (left unchanged): ' + already.length + '.</div>' : '') +
        (skipped.length ? '<div class="pb-warn">Skipped (archived or closed): ' + skipped.map(function (i) { return esc(i.title); }).join(', ') + '.</div>' : '') +
        (drafts.length ? '<div class="pb-warn"><b>' + drafts.length + ' draft item' + (drafts.length === 1 ? '' : 's') + '</b> will be marked ready/published as part of posting: ' + drafts.map(function (i) { return esc(i.title); }).join(', ') + '.</div>' : '') +
        (scheduled.length ? '<div class="cr-note">Scheduled lessons stay scheduled: they appear at their release time.</div>' : '') +
        (fresh.length ? '<div class="cr-note">Homework and exam notifications (and emails) are sent to the audience as soon as you confirm.</div>' : '') +
        (needsTick ? '<label style="display:flex;gap:.5rem;align-items:flex-start;margin-top:.8rem;font-size:.84rem"><input type="checkbox" id="pbAck" style="margin-top:.2rem"> <span>I have checked the audience and the ' + fresh.length + ' item' + (fresh.length === 1 ? '' : 's') + ' above and want to post them now.</span></label>' : '');
      var who = await whoBox(m.body.querySelector('#pbWho'), fresh.length ? fresh : picked, choice);
      m.foot.innerHTML = '<span class="cr-err" id="pbErr"></span><button type="button" class="cr-btn" data-a="x">Cancel</button>' +
        '<button type="button" class="cr-btn primary" data-a="go"' + (fresh.length ? '' : ' disabled') + '><i class="fas fa-paper-plane"></i> ' + esc(choice.label) + '</button>';
      m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(true); };
      var go = m.foot.querySelector('[data-a="go"]'), err = m.foot.querySelector('#pbErr');
      function sync() { var t = m.body.querySelector('#pbAck'); go.disabled = !fresh.length || (t && !t.checked); }
      sync(); var tick = m.body.querySelector('#pbAck'); if (tick) tick.onchange = sync;
      go.onclick = async function () {
        var targets;
        try { targets = who.targets(); } catch (er) { err.textContent = er.message; return; }
        go.disabled = true; err.textContent = ''; go.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Posting…';
        try {
          var res = await firebase.functions().httpsCallable('publishClassroomContent')({ audience: choice.id, paths: fresh.map(function (i) { return i.path; }), requestId: requestId, targets: targets });
          var d = res.data || {};
          // Items that were withdrawn earlier get their tutor-only resources back when they are posted again.
          (d.results || []).forEach(function (r) {
            if (!r || r.status !== 'published') return;
            var t = r.type === 'lesson' ? 'classwork' : (r.type === 'assignment' ? 'homework' : '');
            var id = String(r.path || '').split('/').pop();
            if (!t || !id) return;
            firebase.firestore().collection('classroomResources').doc('wk_' + t + '_' + id).update({ withdrawn: false }).catch(function () {});
          });
          m.body.innerHTML = '<div class="cr-panel" style="margin:0"><h4 style="margin:0 0 .4rem;color:var(--brand-deep)"><i class="fas fa-circle-check" style="color:#1d8b57"></i> Done</h4>' +
            '<div style="font-size:.88rem">Posted: <b>' + (d.published || 0) + '</b> · Already posted: ' + (d.already || 0) + ' · Skipped: ' + (d.skipped || 0) + (d.held ? ' · Held by the freeze: ' + d.held : '') + (d.failed ? ' · <span style="color:var(--error)">Failed: ' + d.failed + '</span>' : '') + '</div>' +
            (d.frozen ? '<div class="pb-freeze" style="margin:.6rem 0 0"><i class="fas fa-snowflake"></i><div>The developer mode freeze was on: only your test accounts got it, and alerts to everyone else were held. When you finish testing and switch the freeze off, post it again to send it to everyone.</div></div>' : '') +
            ((d.results || []).filter(function (r) { return r.status === 'error' || r.status === 'skipped'; }).map(function (r) { return '<div class="cr-note">' + esc(r.path.split('/').pop()) + ': ' + esc(r.reason || r.status) + '</div>'; }).join('')) + '</div>';
          m.foot.innerHTML = '<button type="button" class="cr-btn primary" data-a="x">Close</button>';
          m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(true); };
          if (opts.onChange) opts.onChange();
          S.selected = {}; await loadItems();
        } catch (e) {
          console.error('publish:', e);
          err.textContent = (e && e.message) || 'Could not publish. Nothing was lost — you can safely try again.';
          go.disabled = false; go.innerHTML = '<i class="fas fa-paper-plane"></i> ' + esc(choice.label);
        }
      };
    }

    /* -------------------- events -------------------- */
    root.addEventListener('click', function (e) {
      var el = e.target.closest('[data-a]');
      if (!el) { if (S.menuOpen && !e.target.closest('.pb-menu-wrap')) { S.menuOpen = false; render(); } return; }
      var a = el.dataset.a;
      if (a === 'load') loadItems();
      else if (a === 'select-all') { visible().forEach(function (it) { if (!blocked(it)) S.selected[it.path] = true; }); render(); }
      else if (a === 'clear') { S.selected = {}; render(); }
      else if (a === 'fold') { S.folded[el.dataset.k] = !S.folded[el.dataset.k]; render(); }
      else if (a === 'topic-all') {
        var its = visible().filter(function (it) { return it.clsLabel + ' — ' + it.topicTitle === el.dataset.k && !blocked(it); }), on = its.every(function (it) { return S.selected[it.path]; });
        its.forEach(function (it) { if (on) delete S.selected[it.path]; else S.selected[it.path] = true; }); render();
      }
      else if (a === 'menu') { S.menuOpen = !S.menuOpen; render(); }
      else if (a === 'choose') review(el.dataset.c);
    });
    root.addEventListener('change', function (e) {
      if (e.target.dataset.p) { if (e.target.checked) S.selected[e.target.dataset.p] = true; else delete S.selected[e.target.dataset.p]; var n = root.querySelector('.pb-bar .n'); if (n) n.textContent = Object.keys(S.selected).length + ' selected'; var any = Object.keys(S.selected).length; ['menu', 'clear'].forEach(function (k) { var b = root.querySelector('[data-a="' + k + '"]'); if (b) b.disabled = !any; }); return; }
      var f = e.target.dataset.f; if (!f) return;
      S.f[f] = e.target.value;
      if (f === 'ks' || f === 'year' || f === 'subject') { if (f === 'ks') S.f.year = ''; render(); loadItems(); } else render();
    });
    root.addEventListener('input', function (e) {
      if (e.target.dataset.f === 'q') { S.f.q = e.target.value; var pos = e.target.selectionStart; render(); var i = root.querySelector('[data-f="q"]'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } }
    });
    root.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.a === 'fold') { e.preventDefault(); e.target.click(); } else if (e.key === 'Escape' && S.menuOpen) { S.menuOpen = false; render(); } });

    (async function init() {
      root.innerHTML = '<div class="cr-empty">Loading…</div>';
      try { await ensureClassrooms(); } catch (e) { root.innerHTML = '<div class="cr-empty">Could not load classrooms: ' + esc(e.message || e) + '</div>'; return; }
      if (S.lock) loadItems(); else render();
    })();
    return { reload: loadItems };
  }

  /* ---------------------------------------------------------
     Send ONE exam (the exam editor's "Save and choose who gets it").
     Exams are not in topics, so this never shows the topic list: it shows
     the students enrolled in the class (subject + Year) and its tutors,
     and posts through publishClassroomContent with those targets.
     ex: { path, title }
  --------------------------------------------------------- */
  function sendWork(cls, user, ex, onChange) { return sendExam(cls, user, ex, onChange); }
  /* ex: { kind: 'homework' (else an exam), id, path, title }. The marking scheme of a paper drawn from the Resource Bank can go to tutors with it. */
  function sendExam(cls, user, ex, onChange) {
    var hw = ex.kind === 'homework', noun = hw ? 'homework' : 'exam', schemes = [], giveScheme = hw;
    injectStyle(); CU.injectStyle();
    var m = CU.openModal({ title: 'Who gets this ' + noun + '? — ' + CU.displayName(cls) + ' Year ' + cls.year, wide: true });
    m.body.classList.add('pb-review');
    m.body.innerHTML = '<div class="cr-empty">Loading students and tutors…</div>';
    m.foot.innerHTML = '<button type="button" class="cr-btn" data-a="x">Close</button>';
    m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(true); if (onChange) onChange(); };
    var W = { students: 'all', tutors: 'all', studentList: [], tutorList: [], pickS: {}, pickT: {}, q: '', qt: '' };
    var requestId = 'pub_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    var fz = null, X = {};   /* X: the exam as it is now (who already has it) */
    function has(s) {
      var a = X.audiences || {};
      return (Array.isArray(X.releasedTo) && X.releasedTo.indexOf(s.id) !== -1) || ((hw || X.status === 'Published') && a[audOf(s)] === true && (!Array.isArray(X.recipients) || !X.recipients.length || X.recipients.indexOf(s.id) !== -1) && !isGcse(s));
    }
    /* GCSE students sit no school exams: "All enrolled" leaves them out; picking them by name gives it to them. */
    function isGcse(s) { return !hw && typeof lmzIsGcse === 'function' && lmzIsGcse(s); }
    function tutorsHave() { return (hw || X.status === 'Published') && (X.audiences || {}).tutors === true; }

    function listHtml(kind) {
      var all = kind === 's' ? W.studentList : W.tutorList, q = (kind === 's' ? W.q : W.qt).toLowerCase(), pick = kind === 's' ? W.pickS : W.pickT;
      var rows = all.filter(function (x) { return !q || (String(x.name || '') + ' ' + String(x.email || '')).toLowerCase().indexOf(q) !== -1; });
      return '<div class="pb-pick"><div class="pb-pick-tools"><input type="search" data-wq="' + kind + '" placeholder="Search by name or email" value="' + esc(kind === 's' ? W.q : W.qt) + '">' +
        '<button type="button" class="cr-btn sm" data-wall="' + kind + '">Tick all shown</button><button type="button" class="cr-btn sm" data-wnone="' + kind + '">Clear</button><span class="cnt">' + Object.keys(pick).length + ' ticked</span></div>' +
        '<div class="pb-pick-list">' + (rows.length ? rows.map(function (x) {
          var got = kind === 's' && has(x);
          return '<label' + (got ? ' style="opacity:.65"' : '') + '><input type="checkbox" data-wp="' + kind + '" value="' + esc(x.id) + '"' + (pick[x.id] || got ? ' checked' : '') + (got ? ' disabled' : '') + '><span>' + esc(x.name || 'No name') + '</span><small>' + (got ? '<i class="fas fa-check"></i> Has it · ' : '') + esc(kind === 's' ? (audOf(x) === 'remote' ? 'Remote' : 'Online') + (isGcse(x) ? ' · GCSE' : '') : (x.email || '')) + '</small></label>';
        }).join('') : '<div class="cr-empty" style="padding:.8rem">Nobody matches.</div>') + '</div></div>';
    }
    function paint() {
      var nHave = W.studentList.filter(has).length, nGcse = W.studentList.filter(function (s) { return isGcse(s) && !has(s); }).length;
      var nNew = W.studentList.length - nHave - nGcse;
      var allowNames = fz ? (fz.allow || []).map(function (a) { return a.name || a.email || 'Test account'; }) : [];
      var h = '<div class="box"><h4>' + (hw ? 'Homework' : 'Exam') + '</h4><b>' + esc(ex.title || (hw ? 'Homework' : 'Exam')) + '</b><div class="cr-note">' + esc(CU.displayName(cls)) + ' · Year ' + esc(cls.year) + '</div></div>';
      if (fz) h += '<div class="pb-freeze"><i class="fas fa-snowflake"></i><div><b>Developer mode freeze is on.</b> ' +
        ((fz.audiences || {}).students ? 'Students get this only if they are one of your test accounts' + (allowNames.length ? ' (' + esc(allowNames.slice(0, 6).join(', ')) + (allowNames.length > 6 ? '…' : '') + ')' : ': you have none, so no student gets it') + '. ' : '') +
        ((fz.audiences || {}).tutors ? 'Only tutor test accounts are told. ' : '') + 'Alerts and emails to frozen people are held.</div></div>';
      h += '<div class="pb-who"><h4><i class="fas fa-user-graduate"></i> Students enrolled in ' + esc(CU.displayName(cls)) + ' Year ' + esc(cls.year) + '</h4><div class="pb-opts">' +
        (nHave ? '<div class="cr-note" style="margin:.1rem 0 .4rem"><i class="fas fa-circle-check" style="color:#1d8b57"></i> ' + nHave + ' of ' + W.studentList.length + ' already have it. You can give it to more students now.</div>' : '') +
        '<label class="pb-opt"><input type="radio" name="pxS" value="all"' + (W.students === 'all' ? ' checked' : '') + '> All enrolled students (' + (nHave ? nNew + ' more' : nNew) + ')</label>' +
        '<label class="pb-opt"><input type="radio" name="pxS" value="pick"' + (W.students === 'pick' ? ' checked' : '') + '> Only students I pick</label>' +
        '<label class="pb-opt"><input type="radio" name="pxS" value="none"' + (W.students === 'none' ? ' checked' : '') + '> No students</label></div>' +
        (W.students === 'pick' ? listHtml('s') + '<div class="cr-note" style="margin-top:.4rem">Only the ticked students and their parents get it.</div>'
          : (W.students === 'all' ? '<div class="cr-note">Every student enrolled in this subject and Year, and their parents.' + (nGcse ? ' <b>' + nGcse + ' GCSE student' + (nGcse === 1 ? ' is' : 's are') + ' left out</b>: the school sets GCSE students no exams. To give one this exam, choose Only students I pick and tick them.' : '') + '</div>' : '')) + '</div>';
      if (tutorsHave()) h += '<div class="pb-who"><h4><i class="fas fa-chalkboard-user"></i> Tutors</h4><div class="cr-note">The tutors already have this ' + noun + '. They are told which students you add, and see every hand-in.</div></div>';
      else h += '<div class="pb-who"><h4><i class="fas fa-chalkboard-user"></i> Tutors</h4><div class="pb-opts">' +
        '<label class="pb-opt"><input type="radio" name="pxT" value="all"' + (W.tutors === 'all' ? ' checked' : '') + '> All tutors who teach it (' + W.tutorList.length + ')</label>' +
        '<label class="pb-opt"><input type="radio" name="pxT" value="pick"' + (W.tutors === 'pick' ? ' checked' : '') + '> Only tutors I pick</label>' +
        '<label class="pb-opt"><input type="radio" name="pxT" value="none"' + (W.tutors === 'none' ? ' checked' : '') + '> No tutors</label></div>' +
        (W.tutors === 'pick' ? listHtml('t') : '') + '<div class="cr-note" style="margin-top:.4rem">' + (hw ? 'Tutors who get it can mark it, and can give it to more of their own students.' : 'Tutors who teach it always see the exam and its hand-ins so they can mark. This chooses who is told (get ready to mark, with the opening and closing dates); never the paper.') + '</div></div>';
      if (schemes.length) h += '<div class="pb-who"><h4><i class="fas fa-key"></i> Marking scheme</h4><label class="pb-opt"><input type="checkbox" name="pxK"' + (giveScheme ? ' checked' : '') + '> Put the marking scheme in the tutors\u2019 Resources now</label><div class="cr-note">' + (hw ? 'Tutors of this subject see it in their folder. Students never do.' : 'Best left until the exam is over.') + ' You can also release it later in Learning Resources, under Marking schemes.</div></div>';
      h += '<div class="cr-note">Students and parents are emailed as soon as you send it.</div>';
      m.body.innerHTML = h;
    }
    m.body.addEventListener('change', function (e) {
      var t = e.target;
      if (t.name === 'pxK') { giveScheme = t.checked; return; }
      if (t.name === 'pxS') { W.students = t.value; paint(); }
      else if (t.name === 'pxT') { W.tutors = t.value; paint(); }
      else if (t.dataset.wp) { var mp = t.dataset.wp === 's' ? W.pickS : W.pickT; if (t.checked) mp[t.value] = 1; else delete mp[t.value]; var c = t.closest('.pb-pick').querySelector('.cnt'); if (c) c.textContent = Object.keys(mp).length + ' ticked'; }
    });
    m.body.addEventListener('input', function (e) {
      var k = e.target.dataset.wq; if (!k) return;
      if (k === 's') W.q = e.target.value; else W.qt = e.target.value;
      var pos = e.target.selectionStart; paint();
      var i = m.body.querySelector('[data-wq="' + k + '"]'); if (i) { i.focus(); i.setSelectionRange(pos, pos); }
    });
    m.body.addEventListener('click', function (e) {
      var a = e.target.closest('[data-wall],[data-wnone]'); if (!a) return;
      var k = a.dataset.wall || a.dataset.wnone, mp = k === 's' ? W.pickS : W.pickT;
      if (a.dataset.wnone) Object.keys(mp).forEach(function (x) { delete mp[x]; });
      else [].forEach.call(m.body.querySelectorAll('[data-wp="' + k + '"]'), function (b) { mp[b.value] = 1; });
      paint();
    });

    function request() {
      if (W.students === 'none' && (W.tutors === 'none' || tutorsHave())) throw new Error('Choose students, tutors or both.');
      var t = {};
      if (W.students === 'pick') { var ss = Object.keys(W.pickS); if (!ss.length) throw new Error('Tick at least one student, or choose All enrolled students.'); t.students = ss; }
      if (W.tutors === 'pick') { var tt = Object.keys(W.pickT); if (!tt.length) throw new Error('Tick at least one tutor, or choose All tutors / No tutors.'); t.tutors = tt; }
      else t.tutors = W.tutors;
      /* "all" = online + remote students + tutors; the targets narrow it. No students = tutors only. */
      return { audience: W.students === 'none' ? 'tutors' : 'all', targets: t };
    }

    (async function () {
      fz = await freezeState([hw ? 'assignment' : 'flatExam']);
      try { var xd = await db.doc(ex.path).get(); X = xd.exists ? xd.data() : {}; } catch (e) { X = {}; }
      if (ex.id && global.ResourceBank) { try { schemes = (await global.ResourceBank.schemesOf(ex.id, (hw ? (X.attachments || []).map(function (a) { return a.storagePath; }) : (X.papers || []).map(function (p) { return p.path; })))).filter(function (k) { return !k.released; }); } catch (e) { console.warn('marking schemes:', e); } }
      try {
        W.studentList = (await WH.loadEnrolled(cls)).filter(function (s) { return String(s.status || '').toLowerCase() !== 'suspended' && (audOf(s) === 'online' || audOf(s) === 'remote'); })
          .sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
      } catch (e) { W.studentList = []; }
      try {
        var ts = await db.collection('tutorAccounts').where('subjects', 'array-contains', cls.subjectId).get();
        W.tutorList = ts.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).filter(function (t) {
          if (String(t.status || '').toLowerCase() === 'suspended') return false;
          return !(t.keyStages || []).length || t.keyStages.indexOf(cls.keyStage) !== -1;
        }).sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
      } catch (e) { W.tutorList = []; }
      paint();
      m.foot.innerHTML = '<span class="cr-err" id="pxErr"></span><button type="button" class="cr-btn" data-a="x">Not now (keep as draft)</button>' +
        '<button type="button" class="cr-btn primary" data-a="go"><i class="fas fa-paper-plane"></i> Send ' + noun + '</button>';
      m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(true); if (onChange) onChange(); };
      var go = m.foot.querySelector('[data-a="go"]'), err = m.foot.querySelector('#pxErr');
      go.onclick = async function () {
        var rq; try { rq = request(); } catch (er) { err.textContent = er.message; return; }
        go.disabled = true; err.textContent = ''; go.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending…';
        try {
          var res = await firebase.functions().httpsCallable('publishClassroomContent')({ audience: rq.audience, paths: [ex.path], requestId: requestId, targets: rq.targets });
          var d = res.data || {}, r = (d.results || [])[0] || {}, gave = 0;
          if (schemes.length && giveScheme && (r.status === 'published' || r.status === 'already')) { try { for (var si = 0; si < schemes.length; si++) { await global.ResourceBank.release(schemes[si], { uid: user && user.uid, name: user && user.name }); gave++; } } catch (se) { console.error('marking scheme:', se); gave = -1; } }
          m.body.innerHTML = '<div class="cr-panel" style="margin:0"><h4 style="margin:0 0 .4rem;color:var(--brand-deep)"><i class="fas fa-circle-check" style="color:#1d8b57"></i> ' +
            (r.status === 'published' ? (hw ? 'Homework sent' : 'Exam sent') : r.status === 'already' ? 'Already sent to them' : 'Not sent') + '</h4>' +
            (r.reason ? '<div class="cr-note">' + esc(r.reason) + '</div>' : '') +
            (gave > 0 ? '<div class="cr-note">The marking scheme is in the tutors\u2019 Resources.</div>' : gave < 0 ? '<div class="cr-note" style="color:#b8362a">The marking scheme was not released. Release it in Learning Resources, under Marking schemes.</div>' : '') +
            (d.frozen ? '<div class="pb-freeze" style="margin:.6rem 0 0"><i class="fas fa-snowflake"></i><div>The developer mode freeze was on: only your test accounts got it.</div></div>' : '') + '</div>';
          m.foot.innerHTML = '<button type="button" class="cr-btn primary" data-a="x">Close</button>';
          m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(true); if (onChange) onChange(); };
        } catch (e) {
          console.error('send exam:', e);
          err.textContent = (e && e.message) || 'Could not send. The ' + noun + ' is saved as a draft; try again.';
          go.disabled = false; go.innerHTML = '<i class="fas fa-paper-plane"></i> Send ' + noun;
        }
      };
    })();
  }

  /* Modal wrapper used by the per-classroom "Publish…" button. */
  function openForClassroom(cls, user, onChange, extra) {
    var m = CU.openModal({ title: 'Publish — ' + CU.displayName(cls) + ' Year ' + cls.year, wide: true });
    m.body.style.minHeight = '60vh';
    mount(m.body, { user: user, classrooms: [cls], lockClassroom: cls.id, onChange: onChange, preselect: extra && extra.preselect });
    m.foot.innerHTML = '<button type="button" class="cr-btn" data-a="x">Close</button>';
    m.foot.querySelector('[data-a="x"]').onclick = function () { m.close(true); if (onChange) onChange(); };
  }

  global.PublishUI = { mount: mount, openForClassroom: openForClassroom, sendExam: sendExam, sendWork: sendWork, CHOICES: ALL_CHOICES, _internal: { effAud: effAud, legacyAud: legacyAud } };
})(window);