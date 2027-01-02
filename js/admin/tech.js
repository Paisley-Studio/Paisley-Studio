/* =========================================================
   Tech Studio (admin) — Paisley Studio · mounted inside admin/index.html
   TechAdmin.mount(rootEl, { uid, name }) -> { destroy() }
   Tabs: Applications · Builders · Coaches · Builds · Studio Builder · AI Toolbox · Messages · Tech Studio Wall
   Tech Studio is its own architecture: techStudents (applications + builders), techCoaches (not tutors),
   techGuardianLinks / techGuardianChats (families), techNotifications (Tech Studio bell), plus techBuilds,
   techContent, techShowcase, techChats, techProgress, shareTokens. See functions/tech.js.
   Needs: classroom-helpers.js (ClassroomUI), tech-helpers.js (TechUI), firebase (+ functions).
========================================================= */
(function (g) {
  'use strict';
  var CU = g.ClassroomUI.util, T = g.TechUI, esc = CU.esc;
  var FV = function () { return firebase.firestore.FieldValue; };
  var KINDS = [
    ['resource', 'Resource'],
    ['template', 'Template'],
    ['tool', 'General tool'],
    ['aiTool', 'AI tool']
  ];
  var AI_CATEGORIES = ['BUILD', 'CREATE', 'THINK', 'WORK', 'SAFETY'];

  function ts(d) { var x = CU.toDate(d); return x ? x.getTime() : 0; }
  function errMsg(e) { return T.errMsg(e); }
  function badge(s) {
    var cls = s === 'Active' ? 'b-confirmed' : (s === 'Inactive' || s === 'Declined' ? 'b-declined' : 'b-pending');
    return '<span class="badge ' + cls + '">' + esc(s || 'Pending') + '</span>';
  }
  function stat(n, l) { return '<div class="cr-panel" style="margin:0;padding:.8rem 1rem"><div style="font-size:1.4rem;font-weight:800;color:var(--brand-deep)">' + n + '</div><div class="cr-note">' + l + '</div></div>'; }
  function fmtDate(d) { var x = CU.toDate(d); return x ? x.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '—'; }

  /* Tech Studio workspace: its own side menu, and the open section filling the page beside it. */
  function shellStyle() {
    if (document.getElementById('tx-shell-style')) return;
    var st = document.createElement('style'); st.id = 'tx-shell-style';
    st.textContent = [
      '.tx-shell{display:grid;grid-template-columns:220px minmax(0,1fr);gap:1.25rem;align-items:start}',
      '.tx-shell.folded{grid-template-columns:minmax(0,1fr)}.tx-shell.folded>.tx-side{display:none}',
      '.tx-top{display:flex;align-items:center;gap:.7rem;margin:-.2rem 0 1rem;padding-bottom:.8rem;border-bottom:1px solid var(--line,rgba(38,51,49,.08))}',
      '.tx-menu{display:inline-flex;align-items:center;gap:.5rem;height:40px;padding:0 .85rem;border:1px solid var(--line,rgba(38,51,49,.12));border-radius:12px;background:#fff;font:inherit;font-size:.82rem;font-weight:700;color:var(--brand-deep,#245F5A);cursor:pointer}',
      '.tx-menu:hover{border-color:var(--brand,#55BFB3)}',
      '.tx-crumb{min-width:0;flex:1;font-size:.95rem;font-weight:800;color:var(--ink,#263331);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.tx-crumb small{font-weight:600;color:var(--muted,#5A6E6A);font-size:.78rem}',
      '#txBellRow{margin-left:auto;flex:none}',
      /* While a section is open the admin menu folds away too, for the widest view; Sections brings both back. */
      '@media(min-width:901px){body.tx-wide:has(#view-tech.active) .sidebar{transform:translateX(-100%)}body.tx-wide:has(#view-tech.active) .main{margin-left:0}}',
      '.sidebar,.main{transition:transform .2s ease,margin-left .2s ease}',
      '.tx-side{position:sticky;top:.75rem;max-height:calc(100vh - 1.5rem);overflow:auto;background:#fff;border:1px solid var(--line,rgba(38,51,49,.1));border-radius:16px;padding:.7rem .55rem}',
      '.tx-side-head{display:flex;align-items:center;justify-content:space-between;gap:.5rem;padding:.1rem .45rem .55rem;margin-bottom:.3rem;border-bottom:1px solid var(--line,rgba(38,51,49,.08))}',
      '.tx-side-head b{font-size:.9rem;color:var(--brand-deep,#245F5A)}',
      '.tx-group{margin:.55rem .5rem .25rem;font-size:.64rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#5A6E6A)}',
      '.tx-tab{display:flex;align-items:center;gap:.6rem;width:100%;padding:.5rem .6rem;border:0;border-radius:9px;background:none;font:inherit;font-size:.84rem;font-weight:600;color:var(--ink,#263331);text-align:left;cursor:pointer}',
      '.tx-tab i{width:16px;text-align:center;color:var(--muted,#5A6E6A);font-size:.85rem}',
      '.tx-tab:hover{background:var(--paper,#F4F8F7)}',
      '.tx-tab.on{background:rgba(85,191,179,.16);color:var(--brand-deep,#245F5A);font-weight:700}.tx-tab.on i{color:var(--brand,#55BFB3)}',
      '.tx-tab .cr-badge-red,.tx-tab .tk-bub{margin-left:auto}',
      '.tx-main{min-width:0;min-height:60vh;background:#fff;border:1px solid var(--line,rgba(38,51,49,.1));border-radius:16px;padding:1.2rem 1.3rem}',
      '.tx-main>.cr-bar:first-child,.tx-main>div>.cr-bar:first-child{margin-top:0}',
      '@media(max-width:900px){.tx-shell{grid-template-columns:minmax(0,1fr)}.tx-side{position:static;max-height:none;display:flex;gap:.3rem;overflow-x:auto;padding:.45rem}.tx-side-head,.tx-group{display:none}.tx-tab{width:auto;white-space:nowrap;flex:none}.tx-main{padding:1rem}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function mount(root, o) {
    var db = (typeof g.db !== 'undefined' && g.db) || (typeof window.db !== 'undefined' && window.db) || firebase.firestore();
    CU.injectStyle(); T.injectStyle(); shellStyle();
    root.classList.add('cr-root');
    var S = {
      tab: 'applications',
      students: [], builds: [], wall: [], pubWork: [], pubPractice: [], content: [], chats: [], gchats: [], classes: [], desk: [],
      bf: 'all', panel: null,
      coaches: [], legacy: 0, loaded: false,
      q: '', status: 'all', skill: 'all',
      kind: 'all', discipline: 'all', level: 'all',
      unsubs: [], ws: null, chat: null,
      folded: false
    };
    var TAB_NAMES = {};

    function status(s) { return s.status || 'Pending'; }
    function pending() { return S.students.filter(function (s) { return status(s) === 'Pending'; }); }
    function reviewNeeded() { return S.builds.filter(function (b) { return b.reviewState === 'requested' || b.showcase === 'requested' || b.mastery === 'requested'; }); }
    function publishAsks() { return S.pubWork.filter(function (x) { return x.publishState === 'requested'; }).length + S.pubPractice.filter(function (x) { return x.publishState === 'requested'; }).length + S.builds.filter(function (x) { return x.showcase === 'requested'; }).length; }
    function prId(pid) { return 'pr_' + String(pid).replace(/[^\w-]/g, '_').slice(0, 200); }
    /* Practice projects (Practice lab, Advanced IDE): read-only and runnable, with the decision buttons. */
    function openPracticeReview(p) {
      var CU = g.ClassroomUI && g.ClassroomUI.util; if (!CU) return;
      var lab = null, m = CU.openModal({ title: (p.studentName ? p.studentName + ' · ' : '') + (p.title || 'Practice'), wide: true, onClose: function () { if (lab) lab.destroy(); } });
      var lang = p.type === 'advanced' ? 'Advanced IDE' : 'Practice lab';
      m.body.innerHTML = '<div class="cr-note" style="margin-bottom:.6rem">' + esc(lang) + (g.TechWork ? ' · ' + esc(g.TechWork.codeLangLabel(p.codeFiles)) : '') + ' · saved ' + fmtDate(p.updatedAt) + '. Press Run to try it: it runs sealed off from your account.</div><div id="txPrLab"></div>' +
        (p.writingHtml ? '<div class="tw-article">' + T.cleanHtml(p.writingHtml) + '</div>' : '') + (p.text ? '<div class="tc-plain">' + esc(p.text) + '</div>' : '');
      if ((p.codeFiles || []).length && g.CodeLab) lab = g.CodeLab.mount(m.body.querySelector('#txPrLab'), { build: { id: p.id, codeFiles: p.codeFiles, codeFolders: p.codeFolders || [], codeAssets: p.codeAssets || [], codeActive: (p.ide && p.ide.entry) || p.codeActive || '' }, canEdit: false, title: p.studentName || 'Practice' });
      m.foot.innerHTML = '<button type="button" class="cr-btn" data-x>Close</button>' + (p.publishState === 'requested' ? '<button type="button" class="cr-btn" data-d="decline"><i class="fas fa-rotate-left"></i> Decline</button><button type="button" class="cr-btn primary" data-d="approve"><i class="fas fa-globe"></i> Approve publishing</button>' : '');
      m.foot.querySelector('[data-x]').onclick = function () { m.close(); };
      [].forEach.call(m.foot.querySelectorAll('[data-d]'), function (b) {
        b.onclick = function () { b.disabled = true; g.TechWork.decidePublish(db.collection('techPractice').doc(p.id), p, b.dataset.d, me(), p.studentName).then(function (up) { b.disabled = false; if (up) { m.close(); toast(b.dataset.d === 'approve' ? 'Published. ' + T.firstName(p.studentName) + ' gets a notification, and their family gets the link.' : 'Declined. ' + T.firstName(p.studentName) + ' sees your note.'); } }).catch(function (e) { b.disabled = false; fail(e); }); };
      });
    }
    function cwId(wid) { return 'cw_' + String(wid).replace(/[^\w-]/g, '_').slice(0, 200); }
    function coachName(id) { var t = S.coaches.filter(function (x) { return x.id === id; })[0]; return t ? t.name : ''; }
    function activeCoaches() { return S.coaches.filter(function (c) { return c.status === 'Active'; }); }
    function call(name, data) { return firebase.functions().httpsCallable(name)(data || {}).then(function (r) { return r.data; }); }
    function toast(m, bad) { var el = root.querySelector('#txMsg'); if (el) { el.textContent = m; el.style.color = bad ? 'var(--error,#E74C3C)' : 'var(--brand-deep,#245F5A)'; setTimeout(function () { if (el.textContent === m) el.textContent = ''; }, 4000); } }
    function cleanLive() { if (S.ws) { S.ws.destroy(); S.ws = null; } if (S.chat) { S.chat.destroy(); S.chat = null; } if (S.panel) { S.panel.destroy(); S.panel = null; } }
    var me = function () { return { uid: o.uid, role: 'admin', name: o.name || 'Studio Desk' }; };
    var missionOf = function (id) { return S.content.filter(function (c) { return c.id === id; })[0] || null; };

    /* ---------------- data ---------------- */
    function listen(q, key, after) {
      S.unsubs.push(q.onSnapshot(function (snap) {
        S[key] = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
        if (after) after();
        if (key === 'students') { S.loaded = true; if (S.panel && S.panel.setStudents) S.panel.setStudents(S.students); }
        if (key === 'coaches' && S.panel && S.panel.setCoaches) S.panel.setCoaches(S.coaches);
        /* Open modals and the live Activity / Practice panels keep their state; only the tab badges refresh. */
        var busy = document.querySelector('.cr-overlay') || (S.panel && (S.tab === 'activity' || S.tab === 'practice' || S.tab === 'classes' || S.tab === 'results' || S.tab === 'groups' || S.tab === 'homework' || S.tab === 'timetable' || S.tab === 'bootcamp' || S.tab === 'controls'));
        if (S.loaded && !busy) render(); else if (S.loaded) renderTabsOnly();
      }, function (e) { console.warn('tech ' + key + ':', e); if (key === 'students') { root.innerHTML = '<div class="cr-panel"><div class="cr-empty">Could not load Tech Studio students: ' + esc(errMsg(e)) + '</div></div>'; } }));
    }
    listen(db.collection('techStudents'), 'students');
    listen(db.collection('techBuilds'), 'builds', function () { S.builds.sort(function (a, b) { return ts(b.updatedAt) - ts(a.updatedAt); }); });
    listen(db.collection('techShowcase'), 'wall');
    /* Class work waiting to be published, or published (its Wall copy is techShowcase/cw_{workId}). */
    listen(db.collection('techLessonWork').where('publishState', 'in', ['requested', 'approved']), 'pubWork', function () { S.pubWork.sort(function (a, b) { return ts(b.publishRequestedAt || b.updatedAt) - ts(a.publishRequestedAt || a.updatedAt); }); });
    listen(db.collection('techPractice').where('publishState', 'in', ['requested', 'approved']), 'pubPractice', function () { S.pubPractice.sort(function (a, b) { return ts(b.publishRequestedAt || b.updatedAt) - ts(a.publishRequestedAt || a.updatedAt); }); });
    listen(db.collection('techContent'), 'content', function () { S.content.sort(function (a, b) { return ts(b.createdAt) - ts(a.createdAt); }); });
    listen(db.collection('techChats'), 'chats', function () { S.chats.sort(function (a, b) { return ts(b.lastAt) - ts(a.lastAt); }); });
    listen(db.collection('techGuardianChats'), 'gchats', function () { S.gchats.sort(function (a, b) { return ts(b.lastAt) - ts(a.lastAt); }); });
    listen(db.collection('techCoaches'), 'coaches', function () { S.coaches = S.coaches.filter(function (c) { return c.status !== 'Moved'; }); S.coaches.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }); });
    listen(db.collection('techLiveClasses'), 'classes', function () { S.classes = T.sortLive(S.classes); });
    listen(db.collection('parentConversations').where('programme', '==', 'tech'), 'desk', function () { S.desk.sort(function (a, b) { return ts(b.lastMessageAt) - ts(a.lastMessageAt); }); });
    /* Legacy Tech Studio builders still stored as students/{uid} studentType "tech" (before migrateTechArchitecture). */
    db.collection('students').where('studentType', '==', 'tech').get().then(function (snap) {
      S.legacy = snap.docs.filter(function (d) { return !d.data().techMigratedAt; }).length;
      if (S.loaded) render();
    }).catch(function (e) { console.warn('legacy tech students:', e); });

    /* ---------------- shell ---------------- */
    function tabsHtml() {
      var pa = pending().length, rv = reviewNeeded().length;
      var tabs = [
        ['applications', 'fa-user-plus', 'Applications', pa],
        ['builders', 'fa-user-graduate', 'Builders', 0],
        ['paisley', 'fa-school', 'Paisley students', 0],
        ['coaches', 'fa-chalkboard-user', 'Coaches', S.coaches.filter(function (c) { return c.status === 'Pending'; }).length],
        ['builds', 'fa-hammer', 'Projects & reviews', rv],
        ['classes', 'fa-chalkboard', 'Classes', 0],
        ['homework', 'fa-book-open-reader', 'Homework', 0],
        ['results', 'fa-square-poll-vertical', 'Results', 0],
        ['groups', 'fa-users-rectangle', 'Groups', 0],
        ['missions', 'fa-bullseye', 'Older missions', 0],
        ['content', 'fa-toolbox', 'Resources', 0],
        ['aitools', 'fa-robot', 'AI Toolbox', 0],
        ['timetable', 'fa-calendar-week', 'Timetable', 0],
        ['activity', 'fa-wave-square', 'Activity', 0],
        ['practice', 'fa-flask', 'Practice', 0],
        ['reports', 'fa-chart-column', 'Performance', 0],
        ['messages', 'fa-comments', 'Messages', 0],
        ['desk', 'fa-headset', 'Family desk', S.desk.filter(function (c) { return c.unreadForAdmin; }).length],
        ['wall', 'fa-trophy', 'Showcase', publishAsks()],
        ['navvideo', 'fa-circle-play', 'Navigation video', 0],
        ['bootcamp', 'fa-campground', 'Bootcamp', 0],
        ['controls', 'fa-sliders', 'Controls', 0]
      ];
      tabs.forEach(function (t) { TAB_NAMES[t[0]] = t[2]; });
      tabs = tabs.filter(function (t) { return t[0] !== 'missions' || S.tab === 'missions' || S.content.some(function (c) { return c.kind === 'mission' || c.kind === 'challenge'; }); });
      var GROUP = { applications: 'People', builds: 'Learning', content: 'Resources', timetable: 'Running the studio', messages: 'Messages', bootcamp: 'Settings' };
      return '<nav class="tx-side" role="tablist" aria-label="Tech Studio" aria-orientation="vertical" id="txTabs"><div class="tx-side-head"><b>Tech Studio</b></div>' + tabs.map(function (t) {
        return (GROUP[t[0]] ? '<div class="tx-group">' + GROUP[t[0]] + '</div>' : '') +
          '<button type="button" role="tab" aria-selected="' + (S.tab === t[0]) + '" class="tx-tab' + (S.tab === t[0] ? ' on' : '') + '" data-a="tab" data-v="' + t[0] + '"><i class="fas ' + t[1] + '" aria-hidden="true"></i><span>' + t[2] + '</span>' +
          (t[3] ? '<span class="cr-badge-red" style="position:static;display:inline-flex">' + t[3] + '</span>' : '') + '</button>';
      }).join('') + '</nav>';
    }
    function renderTabsOnly() { var el = root.querySelector('#txTabs'); if (el) { var keep = el.scrollTop; el.outerHTML = tabsHtml(); mountAdminBell(); var n = root.querySelector('#txTabs'); if (n) n.scrollTop = keep; } if (S.bubbles) S.bubbles.paint(); }
    function render() {
      cleanLive();
      var sideScroll = (root.querySelector('#txTabs') || {}).scrollTop || 0;
      fold(S.folded);
      root.innerHTML = legacyBanner() + '<div class="tx-shell' + (S.folded ? ' folded' : '') + '">' + tabsHtml() + '<main class="tx-main" id="txMain">' + topHtml() + '<div id="txBody"></div><div class="cr-note" id="txMsg" role="status" style="margin-top:.6rem"></div></main></div>';
      var side = root.querySelector('#txTabs'); if (side) side.scrollTop = sideScroll;
      mountAdminBell();
      var b = root.querySelector('#txBody');
      if (!S.loaded) { b.innerHTML = '<div class="cr-empty">Loading Tech Studio…</div>'; return; }
      var view = ({ applications: applications, builders: builders, coaches: coaches, builds: builds, classes: classesTab, results: resultsTab, groups: groupsTab, missions: missionsTab, content: content, aitools: aiTools, live: timetableTab, timetable: timetableTab, homework: homeworkTab, paisley: paisleyTab, activity: activityTab, practice: practiceTab, reports: reports, messages: messages, desk: deskTab, wall: wall, navvideo: navVideoTab, bootcamp: bootcampTab, controls: controlsTab }[S.tab] || applications);
      view(b);
      if (S.bubbles) S.bubbles.sync();
    }
    /* The bar above each section: the Sections button (shows or hides the section list) and the bell. */
    function topHtml() {
      return '<div class="tx-top"><button type="button" class="tx-menu" data-a="fold" aria-expanded="' + !S.folded + '" aria-controls="txTabs" title="' + (S.folded ? 'Show the sections' : 'Hide the sections for a wider view') + '"><i class="fas ' + (S.folded ? 'fa-bars' : 'fa-angles-left') + '" aria-hidden="true"></i><span>' + (S.folded ? 'Sections' : 'Hide') + '</span></button>' +
        '<div class="tx-crumb"><small>Tech Studio · </small>' + esc(TAB_NAMES[S.tab] || 'Applications') + '</div><span id="txBellRow"></span></div>';
    }
    /* Folded: the section list and the admin menu hide so the open section fills the page. */
    function fold(on) {
      S.folded = !!on;
      document.body.classList.toggle('tx-wide', S.folded);
      var sh = root.querySelector('.tx-shell'); if (sh) sh.classList.toggle('folded', S.folded);
      var mb = root.querySelector('.tx-menu');
      if (mb) { mb.setAttribute('aria-expanded', String(!S.folded)); mb.title = S.folded ? 'Show the sections' : 'Hide the sections for a wider view'; mb.innerHTML = '<i class="fas ' + (S.folded ? 'fa-bars' : 'fa-angles-left') + '" aria-hidden="true"></i><span>' + (S.folded ? 'Sections' : 'Hide') + '</span>'; }
    }
    /* The Tech Studio bell survives re-renders: its element is moved into each new header row. */
    var bellEl = null;
    function mountAdminBell() {
      var row = root.querySelector('#txBellRow'); if (!row) return;
      if (!bellEl) { bellEl = document.createElement('div'); S.bell = T.mountBell(bellEl, { uid: o.uid, onOpen: function (n) {
        if (n.type === 'tech_publish') {
          S.tab = 'wall'; render();
          var pw = n.workId && S.pubWork.filter(function (x) { return x.id === n.workId; })[0];
          if (pw) g.TechWork.openHandIn({ me: me(), row: pw, who: pw.studentName });
          var pp = n.practiceId && S.pubPractice.filter(function (x) { return x.id === n.practiceId; })[0];
          if (pp) openPracticeReview(pp);
          return true;
        }
        if (n.buildId && S.builds.some(function (x) { return x.id === n.buildId; })) { openBuild(n.buildId); return true; }
        if (n.type === 'tech_application') { S.tab = 'applications'; render(); return true; }
        if (n.type === 'tech_beginner') { S.tab = 'builders'; S.skill = 'beginner'; render(); return true; }
        if (n.section === 'homework') { S.tab = 'homework'; render(); return true; }
        if (n.classId) { S.tab = 'timetable'; render(); return true; }
        if (n.type === 'tech_desk_message') { S.tab = 'desk'; render(); return true; }
        if (n.chatId) { S.tab = 'messages'; render(); return true; }
        return true;
      } }); }
      row.appendChild(bellEl);
    }
    S.bubbles = T.mountBubbles({ root: root, selector: '[data-a="tab"][data-v]', uid: o.uid, role: 'admin', current: function () { return root.offsetParent === null ? '' : S.tab; } });
    S.unsubs.push(db.collection('techSettings').doc('portal').onSnapshot(function (s) {
      S.navVideo = s.exists ? (s.data().navVideo || null) : null;
      var was = S.selfAll; S.selfAll = s.exists && s.data().selfProjects === true;
      if (was !== S.selfAll && S.tab === 'builders') render();
      if (S.tab === 'navvideo' && !S.navUp) render();
    }, function (e) { console.warn('tech settings:', e); }));

    /* ---------------- Navigation video ---------------- */
    function navHas(v) { return !!(v && (v.url || v.path)); }
    function navVideoTab(b) {
      var v = S.navVideo, has = navHas(v);
      b.innerHTML = '<div class="cr-bar"><div><h3>Navigation video</h3><div class="cr-sub">Builders open this from the Watch navigation video button on their home banner. It plays nearly full screen with no download option.</div></div></div>' +
        '<div class="cr-panel">' +
        (has
          ? '<p style="margin:0 0 .3rem"><b>' + esc(v.url ? 'Video link' : (v.name || 'Navigation video')) + '</b></p><div class="cr-note" style="margin-bottom:.8rem;overflow-wrap:anywhere">' + (v.url ? esc(v.url) + ' · ' : (v.size ? (v.size / 1048576).toFixed(1) + ' MB · ' : '')) + (v.url ? 'added ' : 'uploaded ') + esc(fmtDate(v.uploadedAt)) + (v.uploadedByName ? ' by ' + esc(v.uploadedByName) : '') + '</div>'
          : '<div class="cr-empty" style="margin-bottom:.8rem">No video yet. The button appears on the builders\u2019 banner as soon as you add one.</div>') +
        '<div class="cr-field"><label for="txNavUrl">Video link (AWS, YouTube or Vimeo)</label><input id="txNavUrl" type="url" maxlength="1200" placeholder="https://" value="' + esc((v && v.url) || '') + '"></div>' +
        '<div class="cr-actions">' +
          '<button type="button" class="cr-btn primary" data-a="navvid-link"' + (S.navUp ? ' disabled' : '') + '><i class="fas fa-link"></i> Save link</button>' +
          '<button type="button" class="cr-btn" data-a="navvid-test"><i class="fas fa-gauge-high"></i> Test link</button>' +
          '<button type="button" class="cr-btn" data-a="navvid-pick"' + (S.navUp ? ' disabled' : '') + '><i class="fas fa-upload"></i> Upload from computer instead</button>' +
          (has ? '<button type="button" class="cr-btn" data-a="navvid-play"><i class="fas fa-circle-play"></i> Preview</button><button type="button" class="cr-btn" data-a="navvid-del"><i class="fas fa-trash"></i> Remove</button>' : '') +
        '</div><input type="file" id="txNavFile" accept="video/*" hidden><div class="cr-note" id="txNavUp" role="status" style="margin-top:.6rem">' + esc(S.navUp || 'A link is the fastest way to play a video. Uploaded files can be up to 500 MB.') + '</div></div>';
      b.querySelector('#txNavFile').addEventListener('change', function (e) { if (e.target.files[0]) uploadNavVideo(e.target.files[0]); });
    }
    function saveNavLink() {
      var inp = root.querySelector('#txNavUrl'), url = inp ? inp.value.trim() : '', old = S.navVideo;
      var why = g.FastVideo.problem(url);
      if (!url) { toast('Paste a video link first.', true); return; }
      if (why) { toast(why, true); return; }
      db.collection('techSettings').doc('portal').set({ navVideo: { url: url, uploadedAt: FV().serverTimestamp(), uploadedBy: o.uid, uploadedByName: o.name || 'Studio Desk' } }, { mergeFields: ['navVideo'] }).then(function () {
        if (old && old.path) firebase.storage().ref(old.path).delete().catch(function (e) { console.warn('old video:', e); });
        toast('Navigation video is live.');
      }).catch(function (e) { toast(errMsg(e), true); });
    }
    function navStatus(t) { S.navUp = t; var el = root.querySelector('#txNavUp'); if (el) el.textContent = t; }
    function uploadNavVideo(f) {
      if (!/^video\//.test(f.type || '')) { toast('Please choose a video file.', true); return; }
      if (f.size >= 500 * 1048576) { toast('That video is over the 500 MB limit.', true); return; }
      var old = S.navVideo, path = 'techSettings/navVideo/' + Date.now() + '_' + f.name.replace(/[^\w.\-]/g, '_');
      navStatus('Uploading 0%…');
      var btn = root.querySelector('[data-a="navvid-pick"]'); if (btn) btn.disabled = true;
      var task = firebase.storage().ref(path).put(f, { contentType: f.type, cacheControl: 'public,max-age=31536000' });
      task.on('state_changed', function (s) { navStatus('Uploading ' + Math.round(s.bytesTransferred / s.totalBytes * 100) + '%…'); });
      task.then(function () {
        return db.collection('techSettings').doc('portal').set({ navVideo: { path: path, name: f.name.slice(0, 140), size: f.size, contentType: f.type, uploadedAt: FV().serverTimestamp(), uploadedBy: o.uid, uploadedByName: o.name || 'Studio Desk' } }, { mergeFields: ['navVideo'] });
      }).then(function () {
        /* Deleting the old file also kills any link to it. */
        if (old && old.path) firebase.storage().ref(old.path).delete().catch(function (e) { console.warn('old video:', e); });
        S.navUp = ''; render(); toast('Navigation video is live.');
      }).catch(function (e) { S.navUp = ''; render(); toast(errMsg(e), true); });
    }
    function legacyBanner() {
      if (!S.legacy) return '';
      return '<div class="cr-panel" style="margin-bottom:1rem"><b>' + S.legacy + ' Tech Studio builder' + (S.legacy === 1 ? ' is' : 's are') + ' still on the old student records.</b>' +
        '<div class="cr-note" style="margin:.3rem 0 .7rem">Move them to the new Tech Studio architecture: builders keep their status and coach, tutors who coach become Tech Studio coaches (same login), and guardians of active builders get their Tech Studio guardian login by email. Safe to run more than once.</div>' +
        '<div class="cr-actions"><button type="button" class="cr-btn sm" data-a="migrate" data-dry="1"><i class="fas fa-magnifying-glass"></i> Preview</button><button type="button" class="cr-btn sm primary" data-a="migrate"><i class="fas fa-right-left"></i> Move to new Tech Studio</button></div><div class="cr-note" id="txMig" style="margin-top:.5rem"></div></div>';
    }

    /* ---------------- applications ---------------- */
    function applications(b) {
      var list = pending().sort(function (a, c) { return ts(a.createdAt) - ts(c.createdAt); });
      var h = '<div class="cr-bar"><div><h3>Applications</h3><div class="cr-sub">New Tech Studio sign-ups waiting for approval. Approving unlocks their studio, emails them and (optionally) pairs a coach.</div></div></div>';
      if (!list.length) { b.innerHTML = h + '<div class="cr-panel"><div class="cr-empty"><i class="fas fa-circle-check"></i> No applications waiting.</div></div>'; return; }
      b.innerHTML = h + '<div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Applicant</th><th>Level</th><th>Age</th><th>Interests</th><th>Guardian</th><th>Applied</th><th></th></tr></thead><tbody>' + list.map(function (s) {
        var tp = s.techProfile || {}, gs = (s.guardians || []).length ? s.guardians : (s.guardianEmail ? [{ name: s.guardianName, email: s.guardianEmail, phone: s.guardianPhone }] : []);
        return '<tr><td><b>' + esc(s.name) + '</b><div class="cr-note">' + esc(s.email) + (s.phone ? ' · ' + esc(s.phone) : '') + '</div>' +
          ((s.programmes || []).length ? '<span class="badge b-plain">Also: ' + esc(s.programmes.join(', ')) + '</span>' : '') + '</td>' +
          '<td>' + levelPill(s) + '</td><td>' + (/^u/.test(s.ageGroup || '') ? 'Under 18' : (s.ageGroup ? '18+' : '—')) + '</td>' +
          '<td class="cr-note">' + esc(tp.identity || '') + ((tp.interests || []).length ? ' · ' + esc(tp.interests.join(', ')) : '') + '</td>' +
          '<td class="cr-note">' + (gs.length ? gs.map(function (g) { return esc(g.name || '') + (g.relationship ? ' (' + esc(g.relationship) + ')' : '') + '<br>' + esc(g.email || '') + (g.phone ? '<br>' + esc(g.phone) : ''); }).join('<hr style="border:0;border-top:1px solid var(--line);margin:.35rem 0">') : '—') + '</td>' +
          '<td class="cr-note">' + fmtDate(s.createdAt) + '</td>' +
          '<td><div class="cr-actions"><button type="button" class="cr-btn sm primary" data-a="approve" data-id="' + esc(s.id) + '"><i class="fas fa-check"></i> Approve</button>' +
          '<button type="button" class="cr-btn sm danger" data-a="decline" data-id="' + esc(s.id) + '"><i class="fas fa-xmark"></i> Decline</button></div></td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    function levelPill(s) { return s.skillLevel ? '<span class="tk-pill ' + (s.skillLevel === 'beginner' ? 'gold' : '') + '">' + esc(T.SKILL_LABEL[s.skillLevel]) + '</span>' : '<span class="cr-note">Not chosen</span>'; }
    function levelSelect(s) { return '<select data-skill="' + esc(s.id) + '" style="padding:.35rem .5rem;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:.8rem;background:#fff" aria-label="Level for ' + esc(s.name) + '"><option value=""' + (s.skillLevel ? '' : ' selected') + ' disabled>Choose…</option>' + T.SKILL_LEVELS.map(function (k) { return '<option value="' + k + '"' + (s.skillLevel === k ? ' selected' : '') + '>' + T.SKILL_LABEL[k] + '</option>'; }).join('') + '</select>'; }
    function coachOpts(cur) { return '<option value="">— No coach yet —</option>' + activeCoaches().map(function (t) { return '<option value="' + esc(t.id) + '"' + (t.id === cur ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join(''); }
    function noCoachNote() { return activeCoaches().length ? '' : '<div class="cr-note" style="margin-top:.4rem">No Tech Studio coaches yet. Add one in the <b>Coaches</b> tab.</div>'; }
    function openApprove(s) {
      var m = CU.openModal({ title: 'Approve — ' + s.name });
      m.body.innerHTML = '<div class="cr-note" style="margin-bottom:.8rem">' + esc(s.email) + '</div><div class="cr-field"><label for="txCoach">Pair a Tech Studio coach (optional)</label><select id="txCoach">' + coachOpts('') + '</select>' + noCoachNote() + '</div>' +
        '<div class="cr-note">Approving unlocks the studio immediately, sends the builder a welcome email, and emails each parent or guardian their Tech Studio guardian login.</div>';
      m.foot.innerHTML = '<span class="cr-err" id="txErr"></span><button type="button" class="cr-btn" data-a="x">Cancel</button><button type="button" class="cr-btn primary" data-a="go"><i class="fas fa-check"></i> Approve and unlock</button>';
      m.foot.querySelector('[data-a="x"]').onclick = m.close;
      m.foot.querySelector('[data-a="go"]').onclick = function () {
        var btn = this, cid = m.body.querySelector('#txCoach').value; btn.disabled = true;
        setStatus(s.id, 'Active', cid ? { coachId: cid, coachName: coachName(cid) } : null).then(function () { m.close(); toast(s.name + ' approved and unlocked.'); }).catch(function (e) { btn.disabled = false; m.foot.querySelector('#txErr').textContent = errMsg(e); });
      };
    }
    function setStatus(id, st, extra) {
      var d = { status: st, updatedAt: FV().serverTimestamp() };
      if (st === 'Active') { d.admittedBy = o.uid; d.approvedAt = FV().serverTimestamp(); }
      if (extra) Object.assign(d, extra);
      return db.collection('techStudents').doc(id).update(d);
    }

    /* ---------------- builders ---------------- */
    function builders(b) {
      var all = S.students.filter(function (s) { return status(s) !== 'Pending'; }), q = S.q.trim().toLowerCase();
      var list = all.filter(function (s) { return (S.status === 'all' || status(s) === S.status) && (S.skill === 'all' || (S.skill === 'none' ? !s.skillLevel : s.skillLevel === S.skill)) && (!q || (s.name + ' ' + s.email).toLowerCase().indexOf(q) > -1); }).sort(function (a, c) { return String(a.name).localeCompare(String(c.name)); });
      var n = function (f) { return all.filter(f).length; };
      var h = '<div class="cr-bar"><div><h3>Tech Studio builders</h3><div class="cr-sub">Approved students. Pair coaches, lock or unlock accounts, and choose who may start projects of their own.</div></div>' +
        '<div class="cr-actions"><button type="button" class="cr-btn' + (S.selfAll ? ' primary' : '') + '" data-a="selfall" title="Turn own projects on or off for every builder"><i class="fas ' + (S.selfAll ? 'fa-toggle-on' : 'fa-toggle-off') + '"></i> Own projects for everyone: ' + (S.selfAll ? 'On' : 'Off') + '</button></div></div>' +
        '<div class="cr-grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-bottom:1rem">' + stat(all.length, 'Total') + stat(n(function (s) { return s.status === 'Active'; }), 'Active') + stat(n(function (s) { return s.skillLevel === 'beginner'; }), 'Beginners') + stat(n(function (s) { return s.skillLevel === 'intermediate' || s.skillLevel === 'expert'; }), 'Intermediate & expert') + stat(n(function (s) { return s.status === 'Inactive'; }), 'Locked') + stat(n(function (s) { return s.coachId; }), 'With a coach') + stat(S.builds.length, 'Builds') + '</div>' +
        '<div class="cr-filters"><input type="search" data-f="q" placeholder="Search name or email…" value="' + esc(S.q) + '" aria-label="Search" style="min-width:230px"><select data-f="status" aria-label="Status">' +
        [['all', 'All'], ['Active', 'Active'], ['Inactive', 'Locked'], ['Declined', 'Declined']].map(function (x) { return '<option value="' + x[0] + '"' + (S.status === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select><select data-f="skill" aria-label="Level">' + [['all', 'All levels'], ['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['expert', 'Expert'], ['none', 'Not chosen']].map(function (x) { return '<option value="' + x[0] + '"' + (S.skill === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>';
      if (!list.length) { b.innerHTML = h + '<div class="cr-panel"><div class="cr-empty">' + (all.length ? 'No builders match these filters.' : 'No approved Tech Studio builders yet. Approve an application to start.') + '</div></div>'; return; }
      b.innerHTML = h + '<div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Builder</th><th>Level</th><th>Status</th><th>Coach</th><th>Guardians</th><th>Builds</th><th>Mastered</th><th>Own projects</th><th>Last seen</th><th></th></tr></thead><tbody>' + list.map(function (s) {
        var nb = S.builds.filter(function (x) { return x.studentId === s.id; }).length;
        var nm = S.builds.filter(function (x) { return x.studentId === s.id && x.mastery === 'approved'; }).length;
        var id = esc(s.id);
        var ng = (s.guardianAccounts || []).length;
        return '<tr><td><b>' + esc(s.name) + '</b><div class="cr-note">' + esc(s.email) + '</div>' + ((s.programmes || []).length ? '<span class="badge b-plain">Also: ' + esc(s.programmes.join(', ')) + '</span>' : '') + '</td><td>' + levelSelect(s) + '</td><td>' + badge(status(s)) + '</td>' +
          '<td>' + esc(s.coachName || coachName(s.coachId) || '—') + '</td><td>' + (ng ? ng + ' linked' : ((s.guardians || []).length ? '<span class="cr-note">Not linked</span>' : '—')) + '</td><td>' + nb + '</td><td>' + nm + '</td><td>' + (S.selfAll ? '<span class="cr-note">On for everyone</span>' : '<button type="button" class="cr-btn sm' + (s.selfProjects ? ' primary' : '') + '" data-a="selfone" data-id="' + id + '" aria-pressed="' + !!s.selfProjects + '" title="Let ' + esc(s.name) + ' start projects of their own"><i class="fas ' + (s.selfProjects ? 'fa-toggle-on' : 'fa-toggle-off') + '"></i> ' + (s.selfProjects ? 'On' : 'Off') + '</button>') + '</td><td class="cr-note" title="' + esc(fmtDate(T.lastSeen(s))) + '">' + esc(T.ago(T.lastSeen(s))) + '</td>' +
          '<td><div class="cr-actions"><button type="button" class="cr-btn sm" data-a="coach" data-id="' + id + '" title="Pair coach"><i class="fas fa-chalkboard-user"></i></button>' +
          '<button type="button" class="cr-btn sm" data-a="guardians" data-id="' + id + '" title="Parents and guardians"><i class="fas fa-user-shield"></i></button>' +
          '<button type="button" class="cr-btn sm" data-a="actof" data-id="' + id + '" title="Activity timeline"><i class="fas fa-wave-square"></i></button>' +
          (s.status === 'Active' ? '<button type="button" class="cr-btn sm danger" data-a="lock" data-id="' + id + '" title="Lock account"><i class="fas fa-lock"></i></button>'
            : '<button type="button" class="cr-btn sm primary" data-a="unlock" data-id="' + id + '" title="Unlock account"><i class="fas fa-lock-open"></i> Unlock</button>') + '</div></td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    function openCoach(s) {
      var m = CU.openModal({ title: 'Coach — ' + s.name });
      m.body.innerHTML = '<div class="cr-field"><label for="txCoach">Tech Studio coach</label><select id="txCoach">' + coachOpts(s.coachId || '') + '</select>' + noCoachNote() + '</div><div class="cr-note">The coach sees this builder, their projects and their family in the Tech Studio coach portal. Projects, class work, homework and every conversation (the builder’s and the family’s, with their history) move to the new coach automatically. The builder and family are not notified of the change; only the new coach is.</div>';
      m.foot.innerHTML = '<span class="cr-err" id="txErr"></span><button type="button" class="cr-btn" data-a="x">Cancel</button><button type="button" class="cr-btn primary" data-a="go"><i class="fas fa-floppy-disk"></i> Save</button>';
      m.foot.querySelector('[data-a="x"]').onclick = m.close;
      m.foot.querySelector('[data-a="go"]').onclick = function () {
        var btn = this, cid = m.body.querySelector('#txCoach').value, nm = cid ? coachName(cid) : ''; btn.disabled = true;
        db.collection('techStudents').doc(s.id).update({ coachId: cid, coachName: nm, updatedAt: FV().serverTimestamp() }).then(function () { m.close(); toast('Coach updated.'); }).catch(function (e) { btn.disabled = false; m.foot.querySelector('#txErr').textContent = errMsg(e); });
      };
    }

    function openGuardians(s) {
      var m = CU.openModal({ title: 'Parents and guardians — ' + s.name });
      var linked = s.guardianAccounts || [], given = s.guardians || [], res = s.guardianLinkResults || [];
      m.body.innerHTML = '<div class="cr-note" style="margin-bottom:.6rem">Linked guardians sign in to the Tech Studio guardian portal (/tech/parent) with their email or phone. Parents who already use the Parent Portal keep the same login.</div>' +
        '<h4 style="margin:.2rem 0 .4rem;color:var(--brand-deep)">Linked</h4>' + (linked.length ? linked.map(function (g) { return '<div>• ' + esc(g.name || 'Guardian') + '</div>'; }).join('') : '<div class="cr-note">Nobody linked yet.</div>') +
        (given.length ? '<h4 style="margin:.9rem 0 .4rem;color:var(--brand-deep)">On the application</h4>' + given.map(function (g) { return '<div class="cr-note">' + esc(g.name || '') + (g.relationship ? ' (' + esc(g.relationship) + ')' : '') + ' · ' + esc(g.email || '') + ' · ' + esc(g.phone || '') + '</div>'; }).join('') : '') +
        (res.some(function (r) { return r.skipped; }) ? '<div class="cr-note" style="margin-top:.5rem;color:#b8362a">' + res.filter(function (r) { return r.skipped; }).map(function (r) { return esc(r.email) + ': ' + esc(r.skipped); }).join('<br>') + '</div>' : '') +
        '<h4 style="margin:1rem 0 .4rem;color:var(--brand-deep)">Add a guardian</h4>' +
        '<div class="cr-field"><label for="tgN">Name</label><input id="tgN" maxlength="80"></div>' +
        '<div class="cr-field"><label for="tgR">Relationship</label><input id="tgR" maxlength="40" placeholder="Mother, Father, Guardian…"></div>' +
        '<div class="cr-field"><label for="tgE">Email</label><input id="tgE" type="email"></div>' +
        '<div class="cr-field"><label for="tgP">Phone (their first password)</label><input id="tgP" type="tel"></div>';
      m.foot.innerHTML = '<span class="cr-err" id="txErr"></span><button type="button" class="cr-btn" data-a="x">Close</button>' +
        '<button type="button" class="cr-btn" data-a="relink" title="Link everyone on the application, the student record and the Parent Portal"' + (s.status === 'Active' ? '' : ' disabled') + '><i class="fas fa-link"></i> Re-link all</button>' +
        '<button type="button" class="cr-btn primary" data-a="add"' + (s.status === 'Active' ? '' : ' disabled title="Approve the builder first"') + '><i class="fas fa-user-plus"></i> Add and link</button>';
      m.foot.querySelector('[data-a="x"]').onclick = m.close;
      function run(btn, guardian) {
        btn.disabled = true; m.foot.querySelector('#txErr').textContent = '';
        call('techLinkGuardians', { studentId: s.id, guardian: guardian }).then(function (r) {
          var ok = (r.results || []).filter(function (x) { return x.parentUid; }).length;
          m.close(); toast(ok + ' guardian' + (ok === 1 ? '' : 's') + ' linked.');
        }).catch(function (e) { btn.disabled = false; m.foot.querySelector('#txErr').textContent = errMsg(e); });
      }
      m.foot.querySelector('[data-a="relink"]').onclick = function () { run(this, null); };
      m.foot.querySelector('[data-a="add"]').onclick = function () {
        var g = { name: m.body.querySelector('#tgN').value.trim(), relationship: m.body.querySelector('#tgR').value.trim(), email: m.body.querySelector('#tgE').value.trim(), phone: m.body.querySelector('#tgP').value.trim() };
        if (!g.name || !/^\S+@\S+\.\S+$/.test(g.email)) { m.foot.querySelector('#txErr').textContent = 'Name and a valid email are required.'; return; }
        run(this, g);
      };
    }

    /* ---------------- coaches ---------------- */
    function coaches(b) {
      var h = '<div class="cr-bar"><div><h3>Tech Studio coaches</h3><div class="cr-sub">Coaches are separate from tutors. Each signs in at their own link /tech/coach/{slug} and sees only their own builders, projects and families. You can also create and edit coaches on the Tutors page.</div></div><button type="button" class="cr-btn primary" data-a="new-coach"><i class="fas fa-plus"></i> Add coach</button></div>';
      if (!S.coaches.length) { b.innerHTML = h + '<div class="cr-panel"><div class="cr-empty">No Tech Studio coaches yet. Add your first coach to start pairing builders.</div></div>'; return; }
      b.innerHTML = h + '<div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Coach</th><th>Status</th><th>Builders</th><th>Waiting reviews</th><th>Disciplines</th><th></th></tr></thead><tbody>' + S.coaches.map(function (c) {
        var nb = S.students.filter(function (s) { return s.coachId === c.id && s.status === 'Active'; }).length;
        var nr = S.builds.filter(function (x) { return x.coachId === c.id && (x.reviewState === 'requested' || x.showcase === 'requested' || x.mastery === 'requested'); }).length;
        return '<tr><td><b>' + esc(c.name) + '</b><div class="cr-note">' + esc(c.email || '') + (c.phone ? ' · ' + esc(c.phone) : '') + '</div><div class="cr-note">' + (c.slug ? 'Link: /tech/coach/' + esc(c.slug) : 'No personal link yet (set one on the Tutors page)') + '</div>' + (c.migratedFromTutor ? '<span class="badge b-plain">Was a tutor coach</span>' : '') + '</td>' +
          '<td>' + badge(c.status === 'Active' || c.status === 'Pending' || c.status === 'Declined' ? c.status : 'Inactive') + '</td><td>' + nb + '</td><td>' + nr + '</td><td class="cr-note">' + esc((c.disciplines || []).map(T.disciplineLabel).join(', ') || '—') + '</td>' +
          '<td><div class="cr-actions">' + (c.status === 'Pending'
            ? '<button type="button" class="cr-btn sm primary" data-a="coach-approve" data-id="' + esc(c.id) + '"><i class="fas fa-check"></i> Approve</button><button type="button" class="cr-btn sm danger" data-a="coach-decline" data-id="' + esc(c.id) + '">Decline</button>'
            : c.status === 'Active'
            ? '<button type="button" class="cr-btn sm danger" data-a="coach-off" data-id="' + esc(c.id) + '" title="Pause coach"><i class="fas fa-pause"></i></button>'
            : '<button type="button" class="cr-btn sm primary" data-a="coach-on" data-id="' + esc(c.id) + '"><i class="fas fa-play"></i> Activate</button>') + '</div></td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    function openNewCoach() {
      var m = CU.openModal({ title: 'Add a Tech Studio coach' });
      m.body.innerHTML = '<div class="cr-field"><label for="tcN">Name</label><input id="tcN" maxlength="120"></div>' +
        '<div class="cr-field"><label for="tcE">Email (their sign-in)</label><input id="tcE" type="email"></div>' +
        '<div class="cr-field"><label for="tcP">Phone (optional)</label><input id="tcP" type="tel"></div>' +
        '<div class="cr-field"><label>Disciplines</label><div style="display:flex;flex-wrap:wrap;gap:.4rem">' + T.DISCIPLINES.map(function (d) { return '<label style="display:inline-flex;gap:.3rem;align-items:center;font-size:.85rem"><input type="checkbox" value="' + esc(d) + '"> ' + esc(T.disciplineLabel(d)) + '</label>'; }).join('') + '</div></div>' +
        '<div class="cr-note">A new email gets a Tech Studio coach login and a set-password email. If the email already has a Paisley login (for example a tutor), that same login becomes a Tech Studio coach too.</div>';
      m.foot.innerHTML = '<span class="cr-err" id="txErr"></span><button type="button" class="cr-btn" data-a="x">Cancel</button><button type="button" class="cr-btn primary" data-a="go"><i class="fas fa-check"></i> Add coach</button>';
      m.foot.querySelector('[data-a="x"]').onclick = m.close;
      m.foot.querySelector('[data-a="go"]').onclick = function () {
        var btn = this, d = { name: m.body.querySelector('#tcN').value.trim(), email: m.body.querySelector('#tcE').value.trim(), phone: m.body.querySelector('#tcP').value.trim(),
          disciplines: [].map.call(m.body.querySelectorAll('input[type=checkbox]:checked'), function (x) { return x.value; }) };
        btn.disabled = true;
        call('createTechCoach', d).then(function (r) { m.close(); toast(d.name + ' added as a Tech Studio coach' + (r.emailSent ? ' and emailed.' : '.')); })
          .catch(function (e) { btn.disabled = false; m.foot.querySelector('#txErr').textContent = errMsg(e); });
      };
    }

    /* ---------------- builds ---------------- */
    /* Every project — assigned missions and SELF-LED student projects, submitted or not. */
    function builds(b) {
      var F = {
        all: function () { return true; },
        waiting: function (x) { return x.reviewState === 'requested' || x.reviewState === 'reviewing' || x.showcase === 'requested'; },
        mission: function (x) { return !T.isSelfLed(x); }, self: function (x) { return T.isSelfLed(x); },
        draft: function (x) { return T.projectState(x) === 'in_progress'; },
        revision: function (x) { return T.projectState(x) === 'revision'; },
        approved: function (x) { return ['approved', 'mastered'].indexOf(T.projectState(x)) !== -1; },
        published: function (x) { return x.showcase === 'approved'; },
        nocoach: function (x) { return !x.coachId; }
      };
      var LAB = { all: 'All', waiting: 'Waiting for review', mission: 'Missions', self: 'Self-led', draft: 'Not submitted', revision: 'Revision', approved: 'Approved', published: 'Published', nocoach: 'No coach' };
      var list = S.builds.filter(F[S.bf] || F.all);
      var h = '<div class="cr-bar"><div><h3>Projects &amp; reviews</h3><div class="cr-sub">Every mission and self-led project, including work not submitted yet. Open one to see the work, assess it, grade it, approve mastery or publish it.</div></div></div>' +
        '<div class="cr-filters">' + Object.keys(LAB).map(function (k) { return '<button type="button" class="cr-btn sm ' + (S.bf === k ? 'on primary' : '') + '" data-a="bf" data-v="' + k + '">' + LAB[k] + ' (' + S.builds.filter(F[k]).length + ')</button>'; }).join('') + '</div>';
      if (!list.length) { b.innerHTML = h + '<div class="cr-panel"><div class="cr-empty">Nothing here.</div></div>'; return; }
      b.innerHTML = h + '<div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Project</th><th>Builder</th><th>Coach</th><th>State</th><th>Grade</th><th>Updated</th><th></th></tr></thead><tbody>' + list.map(function (x) {
        var disc = T.disciplinesOf(x).map(T.disciplineLabel).join(', ');
        return '<tr><td><b>' + esc(x.title) + '</b><div style="margin:.2rem 0">' + T.originTag(x) + '</div><div class="cr-note">' + esc(T.CREATION_LABEL[x.category] || x.category || '') + (disc ? ' · ' + esc(disc) : '') + '</div></td><td>' + esc(x.studentName) + '</td><td class="cr-note">' + esc(x.coachName || '—') + '</td>' +
          '<td>' + T.statePill(x) + (x.showcase === 'approved' ? ' <span class="tk-pill gold">Published</span>' : x.showcase === 'requested' ? ' <span class="tk-pill warn">Publish request</span>' : '') + ((Number(x.submissionCount) || 0) > 1 ? '<div class="cr-note">' + x.submissionCount + ' submissions</div>' : '') + '</td>' +
          '<td>' + (x.gradeLabel ? esc(x.gradeLabel) + (x.gradeScore != null && x.gradeScore !== '' ? ' · ' + esc(x.gradeScore) + '%' : '') : '—') + '</td><td class="cr-note">' + fmtDate(x.updatedAt) + '</td>' +
          '<td><button type="button" class="cr-btn sm primary" data-a="open" data-id="' + esc(x.id) + '"><i class="fas fa-eye"></i> Open</button></td></tr>';
      }).join('') + '</tbody></table></div>';
    }

    /* ---------------- Classes and results (shared with the coach portal) ---------------- */
    function classesTab(b) { b.innerHTML = '<div id="txPanel"></div>'; S.panel = g.TechClasses.mountManager(b.querySelector('#txPanel'), { me: me(), students: S.students }); }
    function groupsTab(b) { b.innerHTML = '<div id="txPanel"></div>'; S.panel = g.TechGroups.mountManager(b.querySelector('#txPanel'), { me: me(), students: S.students }); }
    function resultsTab(b) {
      b.innerHTML = '<div class="cr-bar"><div><h3>Results</h3><div class="cr-sub">Quizzes and tests are marked automatically. Class work is handed in for you to run and mark with ink.</div></div></div><div id="txPanel"></div>';
      S.panel = g.TechClasses.mountResults(b.querySelector('#txPanel'), { me: me(), students: S.students });
    }

    /* ---------------- Older missions: kept so builders can finish them. New work goes in Classes. ---------------- */
    function missionsTab(b) {
      var list = S.content.filter(function (c) { return c.kind === 'mission' || c.kind === 'challenge'; });
      var h = '<div class="cr-bar"><div><h3>Older missions</h3><div class="cr-sub">New work now goes in Classes. These stay here so builders can finish them; take one down when nobody needs it.</div></div></div>';
      if (!list.length) { b.innerHTML = h + '<div class="cr-panel"><div class="cr-empty">No missions yet.</div></div>'; return; }
      b.innerHTML = h + '<div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Mission</th><th>Level</th><th>Materials</th><th>For</th><th>Started</th><th>By</th><th>Status</th><th></th></tr></thead><tbody>' + list.map(function (c) {
        var mats = c.materials || [], vids = mats.filter(function (x) { return x.type === 'video'; }).length;
        var started = S.builds.filter(function (x) { return x.missionId === c.id || x.challengeId === c.id; });
        return '<tr><td><b>' + esc(c.title) + '</b><div class="cr-note">' + esc(c.kind === 'challenge' ? 'Challenge' : 'Mission') + (T.disciplinesOf(c).length ? ' · ' + esc(T.disciplinesOf(c).map(T.disciplineLabel).join(', ')) : '') + (c.deadline ? ' · due ' + esc(c.deadline) : '') + '</div></td>' +
          '<td>' + (c.level ? esc(T.levelName(c.level)) : '—') + '</td><td class="cr-note">' + mats.length + (vids ? ' (' + vids + ' video' + (vids === 1 ? '' : 's') + ')' : '') + ' · ' + (c.practice || []).length + ' practice · ' + (c.criteria || []).length + ' criteria</td>' +
          '<td class="cr-note">' + (c.audience === 'selected' ? (c.studentIds || []).length + ' builder(s)' : 'Everyone') + '</td>' +
          '<td>' + started.length + ' <span class="cr-note">(' + started.filter(function (x) { return x.mastery === 'approved'; }).length + ' mastered)</span></td>' +
          '<td class="cr-note">' + esc(coachName(c.createdBy) || (c.createdByName || 'Studio Desk')) + '</td>' +
          '<td>' + (c.status === 'published' ? '<span class="badge b-confirmed">Released</span>' : '<span class="badge b-pending">Draft</span>') + '</td>' +
          '<td><div class="cr-actions"><button type="button" class="cr-btn sm" data-a="editm" data-id="' + esc(c.id) + '"><i class="fas fa-pen"></i></button><button type="button" class="cr-btn sm" data-a="toggle" data-id="' + esc(c.id) + '" title="' + (c.status === 'published' ? 'Unrelease' : 'Release') + '"><i class="fas ' + (c.status === 'published' ? 'fa-eye-slash' : 'fa-paper-plane') + '"></i></button></div></td></tr>';
      }).join('') + '</tbody></table></div>';
    }
    function openMission(id) {
      TechManage.editMission({ me: me(), item: id ? missionOf(id) : null, students: S.students, missions: S.content,
        aiTools: S.content.filter(function (c) { return c.kind === 'aiTool' && c.status === 'published'; }), onSaved: function () { toast('Mission saved.'); } });
    }

    /* ---------------- Timetable (replaced live classes) ---------------- */
    function timetableTab(b) {
      b.innerHTML = '<div id="txPanel"></div>';
      S.panel = g.TechTimetable.mountManager(b.querySelector('#txPanel'), { coaches: S.coaches });
    }
    /* ---------------- Homework ---------------- */
    function homeworkTab(b) {
      b.innerHTML = '<div id="txPanel"></div>';
      S.panel = g.TechHomework.mountManager(b.querySelector('#txPanel'), { me: me(), students: S.students });
    }

    /* ---------------- Paisley students: admit them to Tech Studio ----------------
       Every Paisley Studio student (students/{uid}) with their programme and subjects.
       Admitting (admitToTechStudio) adds Tech Studio to the same login: they get a
       congratulations email, their Parent Portal parents are linked and emailed, and
       the parents see a Paisley Tech Studio button. */
    var PZ = { list: null, loading: false, q: '', prog: 'all', show: 'out', cs: false, sel: {}, open: {} };
    function pzStyle() {
      if (document.getElementById('pzStyle')) return;
      var st = document.createElement('style'); st.id = 'pzStyle';
      st.textContent = [
        '.pz-list{background:var(--surface,#fff);border:1px solid var(--line,#dfe7e5);border-radius:14px;overflow:hidden}',
        '.pz-head,.pz-row{display:grid;grid-template-columns:28px minmax(180px,1.6fr) minmax(110px,.8fr) minmax(200px,2fr) minmax(120px,.9fr) 118px;gap:.9rem;align-items:center;padding:.7rem 1rem}',
        '.pz-head{background:var(--sage,#F3F8F7);font-size:.68rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#5A6E6A)}',
        '.pz-row{border-top:1px solid var(--line,#dfe7e5);transition:background .12s}.pz-row:hover{background:#fafcfc}.pz-row.sel{background:rgba(85,191,179,.07)}',
        '.pz-who{display:flex;gap:.65rem;align-items:center;min-width:0}',
        '.pz-av{flex:0 0 34px;height:34px;border-radius:50%;background:var(--brand-deep,#245F5A);color:#fff;display:grid;place-items:center;font-weight:800;font-size:.8rem}',
        '.pz-who b{display:block;font-size:.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '.pz-who small{display:block;font-size:.74rem;color:var(--muted,#5A6E6A);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '.pz-who>div{min-width:0}',
        '.pz-prog b{display:block;font-size:.8rem;font-weight:700}.pz-prog small{font-size:.72rem;color:var(--muted,#5A6E6A)}',
        '.pz-subs{display:flex;flex-wrap:wrap;gap:.3rem;align-items:center;min-width:0}',
        '.pz-chip{font-size:.7rem;font-weight:700;padding:.18rem .55rem;border-radius:20px;background:var(--sage,#E5F2EF);color:var(--brand-deep,#245F5A);white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}',
        '.pz-more{border:0;background:none;color:var(--brand-deep,#245F5A);font-family:inherit;font-size:.72rem;font-weight:800;cursor:pointer;padding:.18rem .3rem;white-space:nowrap;display:inline-flex;gap:.3rem;align-items:center}',
        '.pz-more:hover{text-decoration:underline}.pz-more i{font-size:.65rem;transition:transform .15s}.pz-more.on i{transform:rotate(180deg)}',
        '.pz-state{display:flex;flex-direction:column;gap:.15rem;font-size:.74rem;color:var(--muted,#5A6E6A)}',
        '.pz-dot{display:inline-flex;align-items:center;gap:.35rem;white-space:nowrap}.pz-dot:before{content:"";width:7px;height:7px;border-radius:50%;background:#c3cfcc}',
        '.pz-dot.ok:before{background:#2eb872}.pz-dot.wait:before{background:#f39c12}',
        '.pz-in{font-weight:800;color:#1d8b57;white-space:nowrap}',
        '.pz-admit{white-space:nowrap;display:inline-flex;align-items:center;gap:.4rem;padding:.45rem .85rem;border-radius:9px;border:0;background:var(--brand-deep,#245F5A);color:#fff;font-family:inherit;font-weight:800;font-size:.76rem;cursor:pointer;justify-self:end}',
        '.pz-admit:hover{background:var(--brand,#55BFB3)}',
        '.pz-done{justify-self:end;font-size:.74rem;color:var(--muted,#5A6E6A);white-space:nowrap}',
        '@media (max-width:900px){.pz-head{display:none}.pz-row{grid-template-columns:28px 1fr auto;grid-template-areas:"c who act" ". prog prog" ". subs subs" ". state state";row-gap:.45rem}',
        '.pz-row>.c{grid-area:c}.pz-row>.pz-who{grid-area:who}.pz-row>.pz-prog{grid-area:prog}.pz-row>.pz-subs{grid-area:subs}.pz-row>.pz-state{grid-area:state;flex-direction:row;gap:.8rem}.pz-row>.act{grid-area:act}}'
      ].join('');
      document.head.appendChild(st);
    }
    function pzSubsHtml(s, subs) {
      if (!subs.length) return '<span class="cr-note">No subjects recorded</span>';
      var open = PZ.open[s.id], shown = open ? subs : subs.slice(0, 2), rest = subs.length - 2;
      return shown.map(function (x) { return '<span class="pz-chip" title="' + esc(x) + '">' + esc(x) + '</span>'; }).join('') +
        (rest > 0 ? '<button type="button" class="pz-more' + (open ? ' on' : '') + '" data-pz="more" data-id="' + esc(s.id) + '" aria-expanded="' + !!open + '">' + (open ? 'Show less' : '+' + rest + ' more') + ' <i class="fas fa-chevron-down" aria-hidden="true"></i></button>' : '');
    }
    function pzLoad(force) {
      if (PZ.loading || (PZ.list && !force)) return;
      PZ.loading = true; PZ.err = '';
      db.collection('students').get().then(function (snap) {
        PZ.list = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
          .filter(function (s) { return s.studentType !== 'tech'; })
          .sort(function (a, c) { return String(a.name || '').localeCompare(String(c.name || '')); });
      }).catch(function (e) { PZ.err = errMsg(e); }).then(function () { PZ.loading = false; if (S.tab === 'paisley') render(); });
    }
    function pzProg(s) { return s.studentType === 'tuition' ? 'CBC tuition' : s.studentType === 'remote' ? 'Remote' : s.studentType === 'selfled' ? 'Self-led' : 'Online'; }
    function pzSubjects(s) { return typeof g.lmzSubjectLabels === 'function' ? g.lmzSubjectLabels(s.subjects) : (s.subjectNames || s.subjects || []); }
    function pzTech(s) { return S.students.filter(function (x) { return x.id === s.id; })[0] || null; }
    function pzComputing(s) { return (s.subjects || []).some(function (k) { return /comput|ict/i.test(String((k && (k.id || k)) || '')); }); }
    function paisleyTab(b) {
      if (!PZ.list) {
        pzLoad();
        b.innerHTML = '<div class="cr-panel"><div class="cr-empty">' + (PZ.err ? 'Could not load Paisley students: ' + esc(PZ.err) : 'Loading Paisley students…') + '</div></div>';
        return;
      }
      var q = PZ.q.trim().toLowerCase();
      var list = PZ.list.filter(function (s) {
        var t = pzTech(s), inTech = t && t.status === 'Active';
        if (PZ.prog !== 'all' && pzProg(s) !== PZ.prog) return false;
        if (PZ.show === 'out' && inTech) return false;
        if (PZ.show === 'in' && !inTech) return false;
        if (PZ.cs && !pzComputing(s)) return false;
        return !q || ((s.name || '') + ' ' + (s.email || '') + ' ' + pzSubjects(s).join(' ')).toLowerCase().indexOf(q) > -1;
      });
      Object.keys(PZ.sel).forEach(function (id) { if (!list.some(function (s) { return s.id === id; })) delete PZ.sel[id]; });
      var nSel = Object.keys(PZ.sel).length, inCount = PZ.list.filter(function (s) { var t = pzTech(s); return t && t.status === 'Active'; }).length;
      var h = '<div class="cr-bar"><div><h3>Paisley students</h3><div class="cr-sub">Admit Paisley students to Tech Studio on the same login. They and their parents are emailed.</div></div>' +
        '<div class="cr-actions"><button type="button" class="cr-btn" data-pz="reload"><i class="fas fa-rotate"></i> Refresh</button><button type="button" class="cr-btn primary" data-pz="admitsel"' + (nSel ? '' : ' disabled') + '><i class="fas fa-wand-magic-sparkles"></i> Admit selected (' + nSel + ')</button></div></div>' +
        '<div class="cr-grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-bottom:1rem">' + stat(PZ.list.length, 'Paisley students') + stat(inCount, 'In Tech Studio') + stat(PZ.list.filter(pzComputing).length, 'Study computing') + '</div>' +
        '<div class="cr-filters"><input type="search" data-pzf="q" placeholder="Search name, email or subject…" value="' + esc(PZ.q) + '" aria-label="Search" style="min-width:230px">' +
        '<select data-pzf="prog" aria-label="Programme">' + [['all', 'All programmes'], ['Online', 'Online'], ['Remote', 'Remote'], ['Self-led', 'Self-led'], ['CBC tuition', 'CBC tuition']].map(function (x) { return '<option value="' + x[0] + '"' + (PZ.prog === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' +
        '<select data-pzf="show" aria-label="Tech Studio">' + [['out', 'Not in Tech Studio yet'], ['in', 'Already in Tech Studio'], ['all', 'Everyone']].map(function (x) { return '<option value="' + x[0] + '"' + (PZ.show === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>' +
        '<label class="cr-note" style="display:inline-flex;gap:.35rem;align-items:center;cursor:pointer"><input type="checkbox" data-pzf="cs"' + (PZ.cs ? ' checked' : '') + '> Computing / Computer Science only</label></div>';
      if (!list.length) { b.innerHTML = h + '<div class="cr-panel"><div class="cr-empty">No students match these filters.</div></div>'; return; }
      var open = list.filter(function (s) { var t = pzTech(s); return !(t && t.status === 'Active'); });
      var allOn = open.length && open.every(function (s) { return PZ.sel[s.id]; });
      pzStyle();
      b.innerHTML = h + '<div class="pz-list"><div class="pz-head"><span><input type="checkbox" data-pz="all" aria-label="Select all"' + (allOn ? ' checked' : '') + '></span><span>Student</span><span>Programme</span><span>Subjects</span><span>Status</span><span></span></div>' + list.map(function (s) {
        var t = pzTech(s), inTech = t && t.status === 'Active', subs = pzSubjects(s), name = s.name || s.email || 'Student';
        var initials = String(name).trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase();
        var acct = s.status || 'Pending';
        return '<div class="pz-row' + (PZ.sel[s.id] ? ' sel' : '') + '">' +
          '<span class="c">' + (inTech ? '' : '<input type="checkbox" data-pz="sel" data-id="' + esc(s.id) + '" aria-label="Select ' + esc(name) + '"' + (PZ.sel[s.id] ? ' checked' : '') + '>') + '</span>' +
          '<div class="pz-who"><span class="pz-av" aria-hidden="true">' + esc(initials || '?') + '</span><div><b title="' + esc(name) + '">' + esc(name) + '</b><small title="' + esc(s.email || '') + '">' + esc(s.email || '') + '</small></div></div>' +
          '<div class="pz-prog"><b>' + esc(pzProg(s)) + '</b><small>' + esc(String(s.keyStage || '').replace(/\s*\(.*/, '') || '—') + '</small></div>' +
          '<div class="pz-subs">' + pzSubsHtml(s, subs) + '</div>' +
          '<div class="pz-state"><span class="pz-dot ' + (acct === 'Active' ? 'ok' : 'wait') + '">' + esc(acct) + '</span>' +
            (inTech ? '<span class="pz-in"><i class="fas fa-circle-check" aria-hidden="true"></i> Tech · ' + esc(T.SKILL_LABEL[t.skillLevel] || 'Builder') + '</span>' : t ? '<span>Applied to Tech</span>' : '') + '</div>' +
          '<span class="act" style="justify-self:end">' + (inTech ? '<span class="pz-done">Admitted</span>' : '<button type="button" class="pz-admit" data-pz="admit" data-id="' + esc(s.id) + '"><i class="fas fa-plus" aria-hidden="true"></i> Admit</button>') + '</span>' +
        '</div>';
      }).join('') + '</div>';
    }
    function pzAdmit(ids) {
      var people = ids.map(function (id) { return (PZ.list || []).filter(function (s) { return s.id === id; })[0]; }).filter(Boolean);
      if (!people.length) return;
      var m = CU.openModal({ title: 'Admit to Paisley Tech Studio' });
      m.body.innerHTML = '<p style="margin:0 0 .8rem">' + esc(people.length === 1 ? (people[0].name || 'This student') : people.length + ' students') + ' will keep their Paisley login, get a congratulations email telling them to sign in to Tech Studio, and their parents will be told about the new Tech Studio button in the Parent Portal.</p>' +
        (people.length > 1 ? '<div class="cr-note" style="margin-bottom:.8rem;max-height:120px;overflow:auto">' + people.map(function (s) { return esc(s.name || s.email || 'Student'); }).join(', ') + '</div>' : '') +
        '<div class="form-grid"><div class="form-field"><label for="pzLevel">Level</label><select id="pzLevel">' + T.SKILL_LEVELS.map(function (l) { return '<option value="' + l + '">' + esc(T.SKILL_LABEL[l]) + '</option>'; }).join('') + '</select></div>' +
        '<div class="form-field"><label for="pzCoach">Coach <span class="cr-note">(optional)</span></label><select id="pzCoach"><option value="">Choose later</option>' + activeCoaches().map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name || c.email) + '</option>'; }).join('') + '</select></div></div>' +
        '<div class="cr-note" id="pzOut" role="status" style="margin-top:.7rem"></div>';
      m.foot.innerHTML = '<button type="button" class="cr-btn" data-x="no">Cancel</button><button type="button" class="cr-btn primary" data-x="yes"><i class="fas fa-wand-magic-sparkles"></i> Admit' + (people.length === 1 ? '' : ' ' + people.length + ' students') + '</button>';
      m.foot.addEventListener('click', function (e) {
        var bt = e.target.closest('[data-x]'); if (!bt) return;
        if (bt.dataset.x === 'no') { m.close(); return; }
        var out = m.body.querySelector('#pzOut');
        bt.disabled = true; out.textContent = 'Admitting…';
        call('admitToTechStudio', { studentIds: ids, skillLevel: m.body.querySelector('#pzLevel').value, coachId: m.body.querySelector('#pzCoach').value }).then(function (r) {
          var bad = (r.results || []).filter(function (x) { return !x.ok; });
          ids.forEach(function (id) { delete PZ.sel[id]; });
          if (!bad.length) { m.close(); render(); toast((r.admitted || 0) + ' admitted to Tech Studio. Their emails are on the way.'); return; }
          out.innerHTML = '<b>' + (r.admitted || 0) + ' admitted.</b> Not admitted:<br>' + bad.map(function (x) { return esc((x.name || x.id) + ': ' + x.reason); }).join('<br>');
          bt.hidden = true; m.foot.querySelector('[data-x="no"]').textContent = 'Close';
        }).catch(function (er) { bt.disabled = false; out.textContent = 'Could not admit: ' + errMsg(er); });
      });
    }
    root.addEventListener('click', function (e) {
      if (S.tab !== 'paisley') return;
      var t = e.target.closest('[data-pz]'); if (!t || t.tagName === 'INPUT') return;
      var a = t.dataset.pz;
      if (a === 'reload') { PZ.list = null; pzLoad(true); render(); }
      else if (a === 'admit') pzAdmit([t.dataset.id]);
      else if (a === 'more') { if (PZ.open[t.dataset.id]) delete PZ.open[t.dataset.id]; else PZ.open[t.dataset.id] = 1; render(); }
      else if (a === 'admitsel') pzAdmit(Object.keys(PZ.sel));
    });
    root.addEventListener('change', function (e) {
      if (S.tab !== 'paisley') return;
      var t = e.target;
      if (t.dataset.pz === 'sel') { if (t.checked) PZ.sel[t.dataset.id] = 1; else delete PZ.sel[t.dataset.id]; render(); return; }
      if (t.dataset.pz === 'all') {
        root.querySelectorAll('[data-pz="sel"]').forEach(function (c) { if (t.checked) PZ.sel[c.dataset.id] = 1; else delete PZ.sel[c.dataset.id]; });
        render(); return;
      }
      if (t.dataset.pzf === 'prog' || t.dataset.pzf === 'show') { PZ[t.dataset.pzf] = t.value; render(); }
      else if (t.dataset.pzf === 'cs') { PZ.cs = t.checked; render(); }
    });
    root.addEventListener('input', function (e) {
      if (S.tab !== 'paisley' || e.target.dataset.pzf !== 'q') return;
      PZ.q = e.target.value; var pos = e.target.selectionStart;
      clearTimeout(PZ.t); PZ.t = setTimeout(function () { render(); var i = root.querySelector('[data-pzf="q"]'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) { } } }, 250);
    });

    /* ---------------- Live classes ---------------- */
    function liveTab(b) {
      var h = '<div class="cr-bar"><div><h3>Live classes</h3><div class="cr-sub">Google Meet sessions. Builders, their parents or guardians, the coach and admins are notified when a class is scheduled, changed or cancelled.</div></div><button type="button" class="cr-btn primary" data-a="newlive"><i class="fas fa-plus"></i> Schedule a class</button></div>';
      b.innerHTML = h + (S.classes.length ? '<div style="display:grid;gap:.7rem">' + S.classes.map(function (c) {
        return T.liveCardHtml(c, { manage: true }) + '<div class="cr-note" style="margin:-.3rem 0 0 .4rem">' + (c.audience === 'selected' ? 'For ' + esc((c.studentIds || []).map(function (id) { var s = S.students.filter(function (x) { return x.id === id; })[0]; return s ? s.name : 'a builder'; }).join(', ')) : 'For every active builder') + ((c.parentUids || []).length ? ' · ' + c.parentUids.length + ' guardian(s) can see it' : '') + '</div>';
      }).join('') + '</div>' : '<div class="cr-panel"><div class="cr-empty">No live classes yet.</div></div>');
    }
    function activityTab(b) {
      b.innerHTML = '<div class="cr-bar"><div><h3>Activity</h3><div class="cr-sub">Real events recorded as builders work: sessions, projects opened and saved, materials and videos, practice, submissions, revisions, reviews, mastery and publication. Last seen is the latest of sign-in and activity.</div></div></div><div id="txPanel"></div>';
      S.panel = TechManage.mountActivity(b.querySelector('#txPanel'), { me: me(), students: S.students });
    }
    /* Bootcamp on the public Tech page (js/admin/tech-bootcamp.js). */
    function bootcampTab(b) {
      b.innerHTML = '<div id="txPanel"></div>';
      S.panel = g.TechBootcampAdmin.mount(b.querySelector('#txPanel'), { me: me() });
    }
    /* Controls: who sees the Advanced Paisley IDE (js/admin/tech-controls.js). */
    function controlsTab(b) {
      if (!g.TechControls) { b.innerHTML = '<div class="cr-empty">The controls did not load. Check that js/admin/tech-controls.js is deployed.</div>'; return; }
      b.innerHTML = '<div id="txPanel"></div>';
      S.panel = g.TechControls.mount(b.querySelector('#txPanel'), { me: me(), students: S.students });
    }
    function practiceTab(b) {
      b.innerHTML = '<div class="cr-bar"><div><h3>Practice</h3><div class="cr-sub">Practice work is never graded. Coaches answer help requests; you can too.</div></div></div><div id="txPanel"></div>';
      S.panel = TechManage.mountPractice(b.querySelector('#txPanel'), { me: me(), students: S.students });
    }
    function openActivityOf(id) {
      var s = S.students.filter(function (x) { return x.id === id; })[0]; if (!s) return;
      var m = CU.openModal({ title: (s.name || 'Builder') + ' · activity', wide: true, onClose: cleanLive });
      m.body.innerHTML = '<div id="txAct"></div>';
      S.panel = TechManage.mountActivity(m.body.querySelector('#txAct'), { me: me(), students: S.students, studentId: id });
      m.foot.innerHTML = '<button type="button" class="cr-btn" data-a="x">Close</button>';
      m.foot.querySelector('[data-a="x"]').onclick = function () { cleanLive(); m.close(); };
    }

    /* ---------------- Performance ---------------- */
    function reports(b) {
      var act = S.students.filter(function (s) { return s.status === 'Active'; });
      var week = Date.now() - 7 * 864e5;
      var seen7 = act.filter(function (s) { return (CU.toDate(T.lastSeen(s)) || 0) > week; }).length;
      var subs = S.builds.filter(function (x) { return (Number(x.submissionCount) || 0) > 0; });
      var grades = {}; T.GRADES.forEach(function (g2) { grades[g2] = 0; });
      S.builds.forEach(function (x) { if (x.gradeLabel && grades[x.gradeLabel] != null) grades[x.gradeLabel]++; });
      var byDisc = T.DISCIPLINES.map(function (d) {
        var inD = S.builds.filter(function (x) { return T.disciplinesOf(x).indexOf(d) !== -1; });
        return '<tr><td><b>' + esc(T.disciplineLabel(d)) + '</b></td><td>' + inD.length + '</td><td>' + inD.filter(function (x) { return (Number(x.submissionCount) || 0) > 0; }).length + '</td><td>' + inD.filter(function (x) { return x.mastery === 'approved'; }).length + '</td><td>' + inD.filter(function (x) { return x.showcase === 'approved'; }).length + '</td></tr>';
      }).join('');
      var byCoach = S.coaches.map(function (c) {
        var cb = S.builds.filter(function (x) { return x.coachId === c.id; });
        var waiting = cb.filter(function (x) { return x.reviewState === 'requested' || x.reviewState === 'reviewing'; });
        var oldest = waiting.reduce(function (m2, x) { var t2 = ts(x.submittedAt); return t2 && (!m2 || t2 < m2) ? t2 : m2; }, 0);
        return '<tr><td><b>' + esc(c.name) + '</b></td><td>' + S.students.filter(function (s) { return s.coachId === c.id && s.status === 'Active'; }).length + '</td><td>' + waiting.length + '</td><td class="cr-note">' + (oldest ? T.ago(new Date(oldest)) : '—') + '</td><td>' + cb.filter(function (x) { return x.reviewedAt; }).length + '</td></tr>';
      }).join('');
      b.innerHTML = '<div class="cr-bar"><div><h3>Performance</h3><div class="cr-sub">Live figures from Tech Studio records.</div></div></div>' +
        '<div class="cr-grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-bottom:1rem">' + stat(act.length, 'Active builders') + stat(seen7, 'Seen in the last 7 days') + stat(S.builds.length, 'Projects') + stat(S.builds.filter(function (x) { return T.isSelfLed(x); }).length, 'Self-led projects') + stat(subs.length, 'Submitted at least once') + stat(S.builds.filter(function (x) { return x.reviewState === 'requested' || x.reviewState === 'reviewing'; }).length, 'Waiting for review') + stat(S.builds.filter(function (x) { return x.mastery === 'approved'; }).length, 'Mastered') + stat(S.builds.filter(function (x) { return x.showcase === 'approved'; }).length, 'Published') + '</div>' +
        '<h4 style="margin:.4rem 0 .6rem;color:var(--brand-deep)">Grades given</h4><div class="cr-grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-bottom:1rem">' + T.GRADES.map(function (g2) { return stat(grades[g2], g2); }).join('') + '</div>' +
        '<h4 style="margin:.4rem 0 .6rem;color:var(--brand-deep)">By discipline</h4><div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Discipline</th><th>Projects</th><th>Submitted</th><th>Mastered</th><th>Published</th></tr></thead><tbody>' + byDisc + '</tbody></table></div>' +
        '<h4 style="margin:1.2rem 0 .6rem;color:var(--brand-deep)">By coach</h4><div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Coach</th><th>Builders</th><th>Waiting</th><th>Oldest waiting</th><th>Reviewed</th></tr></thead><tbody>' + (byCoach || '<tr><td colspan="5">No coaches.</td></tr>') + '</tbody></table></div>';
    }

    /* ---------------- Family desk (parent ↔ Studio Desk) ---------------- */
    function deskTab(b) {
      var h = '<div class="cr-bar"><div><h3>Family desk</h3><div class="cr-sub">Private messages from Tech Studio parents and guardians to the Studio Desk (the same system as the Parent Portal). Coach conversations stay in Messages.</div></div></div>';
      b.innerHTML = h + (S.desk.length ? '<div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Parent / guardian</th><th>Builder</th><th>Last message</th><th>When</th><th></th></tr></thead><tbody>' + S.desk.map(function (c) {
        return '<tr><td><b>' + esc(c.parentName || 'Guardian') + '</b></td><td>' + esc(c.studentName || '') + '</td><td class="cr-note">' + (c.unreadForAdmin ? '<span class="badge b-pending">New</span> ' : '') + esc(c.lastMessage || '') + '</td><td class="cr-note">' + fmtDate(c.lastMessageAt) + '</td>' +
          '<td><button type="button" class="cr-btn sm primary" data-a="desk" data-id="' + esc(c.parentUid + '_' + c.studentUid) + '"><i class="fas fa-comments"></i> Open</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="cr-panel"><div class="cr-empty">No messages from Tech Studio families yet.</div></div>');
    }
    function openDesk(cid) {
      var c = S.desk.filter(function (x) { return x.parentUid + '_' + x.studentUid === cid; })[0]; if (!c) return;
      var ref = db.collection('parentConversations').doc(cid);
      var m = CU.openModal({ title: (c.parentName || 'Guardian') + ' about ' + (c.studentName || 'their child'), wide: true, onClose: cleanLive });
      m.body.innerHTML = '<div class="cr-note" style="margin-bottom:.6rem"><i class="fas fa-lock"></i> Private between the Studio Desk and this family. They get an email when you reply.</div><div id="dkList" style="max-height:360px;overflow:auto;display:flex;flex-direction:column;gap:.4rem"></div>' +
        '<textarea id="dkText" rows="3" maxlength="4000" style="width:100%;margin-top:.8rem;padding:.6rem;border:1.5px solid var(--line);border-radius:10px;font:inherit" placeholder="Reply…"></textarea>';
      var list = m.body.querySelector('#dkList');
      var u = ref.collection('messages').orderBy('createdAt').limitToLast(200).onSnapshot(function (s) {
        var msgs = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
        list.innerHTML = msgs.map(function (x) { var mine = x.senderRole === 'admin'; return '<div style="align-self:' + (mine ? 'flex-end' : 'flex-start') + ';max-width:80%;background:' + (mine ? 'var(--brand,#55BFB3)' : 'var(--sage,#E5F2EF)') + ';border-radius:12px;padding:.5rem .75rem;white-space:pre-wrap"><div class="cr-note" style="font-weight:800">' + esc(mine ? (x.senderName || 'Studio Desk') : (x.senderName || 'Parent')) + ' · ' + fmtDate(x.createdAt) + '</div>' + esc(x.text) + '</div>'; }).join('') || '<div class="cr-empty">No messages.</div>';
        list.scrollTop = list.scrollHeight;
        var unread = msgs.filter(function (x) { return x.senderRole === 'parent' && x.read !== true; });
        if (unread.length) { var bt = db.batch(); unread.forEach(function (x) { bt.update(ref.collection('messages').doc(x.id), { read: true }); }); bt.update(ref, { unreadForAdmin: false }); bt.commit().catch(function () { }); }
      });
      S.panel = { destroy: u };
      m.foot.innerHTML = '<span class="cr-err" id="txErr"></span><button type="button" class="cr-btn" data-a="x">Close</button><button type="button" class="cr-btn primary" data-a="go"><i class="fas fa-paper-plane"></i> Send</button>';
      m.foot.querySelector('[data-a="x"]').onclick = function () { cleanLive(); m.close(); };
      m.foot.querySelector('[data-a="go"]').onclick = function () {
        var text = m.body.querySelector('#dkText').value.trim(), btn = this; if (!text) return; btn.disabled = true;
        var bt = db.batch();
        bt.set(ref, { lastMessage: text.slice(0, 140), lastMessageAt: FV().serverTimestamp(), lastSenderRole: 'admin', unreadForAdmin: false, unreadForParent: true }, { merge: true });
        bt.set(ref.collection('messages').doc(), { conversationId: cid, parentUid: c.parentUid, studentUid: c.studentUid, adminUid: o.uid, senderUid: o.uid, senderRole: 'admin', senderName: o.name || 'Studio Desk', text: text.slice(0, 4000), read: false, createdAt: FV().serverTimestamp() });
        bt.commit().then(function () { m.body.querySelector('#dkText').value = ''; btn.disabled = false; }).catch(function (e) { btn.disabled = false; m.foot.querySelector('#txErr').textContent = errMsg(e); });
      };
    }
    function openBuild(id) {
      var x = S.builds.filter(function (y) { return y.id === id; })[0]; if (!x) return;
      var m = CU.openModal({ title: x.title || 'Build', wide: true, onClose: cleanLive });
      m.body.innerHTML = '<div id="txWs"></div>';
      S.ws = T.mountWorkspace(m.body.querySelector('#txWs'), { id: id, me: me(), mission: x.missionId ? missionOf(x.missionId) : null, findMission: missionOf });
      m.foot.innerHTML = '<button type="button" class="cr-btn" data-a="x">Close</button>';
      m.foot.querySelector('[data-a="x"]').onclick = function () { cleanLive(); m.close(); };
    }

    /* ---------------- Studio Builder (content) ---------------- */
    function content(b) {
      var list = S.content.filter(function (c) {
        if (c.kind === 'mission' || c.kind === 'challenge') return false;
        if (S.kind !== 'all' && c.kind !== S.kind) return false;
        if (S.discipline !== 'all') {
          var d = T.disciplinesOf(c);
          if (d.indexOf(S.discipline) === -1) return false;
        }
        if (S.level !== 'all' && String(c.level || '') !== String(S.level)) return false;
        return true;
      });
      var levelOpts = '<option value="all">All levels</option>' + T.LEVELS.map(function (n, i) { return '<option value="' + (i + 1) + '"' + (S.level === String(i + 1) ? ' selected' : '') + '>' + (i + 1) + ' · ' + n + '</option>'; }).join('');
      var discOpts = '<option value="all">All disciplines</option>' + T.DISCIPLINES.map(function (d) { return '<option value="' + esc(d) + '"' + (S.discipline === d ? ' selected' : '') + '>' + esc(T.disciplineLabel(d)) + '</option>'; }).join('');
      var h = '<div class="cr-bar"><div><h3>Resources</h3><div class="cr-sub">Resources, templates and general tools. Lessons and practice tests go in Classes. Drafts stay hidden until published.</div></div><button type="button" class="cr-btn primary" data-a="new"><i class="fas fa-plus"></i> New item</button></div>' +
        '<div class="cr-filters"><select data-f="kind" aria-label="Type"><option value="all">All types</option>' + KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (S.kind === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') + '</select>' +
        '<select data-f="discipline" aria-label="Discipline">' + discOpts + '</select>' +
        '<select data-f="level" aria-label="Level">' + levelOpts + '</select></div>';
      if (!list.length) { b.innerHTML = h + '<div class="cr-panel"><div class="cr-empty">Nothing here yet. Add the first item.</div></div>'; return; }
      b.innerHTML = h + '<div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Title</th><th>Type</th><th>Level</th><th>Discipline</th><th>By</th><th>Status</th><th></th></tr></thead><tbody>' + list.map(function (c) {
        var live = c.status === 'published', id = esc(c.id);
        var disc = T.disciplinesOf(c).map(T.disciplineLabel).join(', ') || '—';
        return '<tr><td><b>' + esc(c.title) + '</b><div class="cr-note">' + esc(c.summary || '') + '</div></td><td><span class="badge b-plain">' + esc(c.kind || '') + '</span></td><td>' + (c.level ? esc(T.levelName(c.level)) : '—') + '</td><td class="cr-note">' + esc(disc) + '</td><td class="cr-note">' + esc(coachName(c.createdBy) || (c.createdBy === o.uid ? 'Studio Desk' : '—')) + '</td><td>' + (live ? '<span class="badge b-confirmed">Live</span>' : '<span class="badge b-pending">Draft</span>') + '</td>' +
          '<td><div class="cr-actions"><button type="button" class="cr-btn sm" data-a="toggle" data-id="' + id + '" title="' + (live ? 'Unpublish' : 'Publish') + '"><i class="fas ' + (live ? 'fa-eye-slash' : 'fa-eye') + '"></i></button>' +
          '<button type="button" class="cr-btn sm" data-a="edit" data-id="' + id + '" title="Edit"><i class="fas fa-pen"></i></button><button type="button" class="cr-btn sm danger" data-a="del" data-id="' + id + '" title="Delete"><i class="fas fa-trash"></i></button></div></td></tr>';
      }).join('') + '</tbody></table></div>';
    }

    function openEditor(id) {
      var c = S.content.filter(function (x) { return x.id === id; })[0] || { kind: 'resource', status: 'draft' };
      var isAI = c.kind === 'aiTool';
      var m = CU.openModal({ title: id ? 'Edit item' : 'New item', wide: true });
      var kindOpts = KINDS.concat(KINDS.some(function (k) { return k[0] === c.kind; }) ? [] : [[c.kind, c.kind]]).map(function (k) { return '<option value="' + k[0] + '"' + (c.kind === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('');
      var discChecks = T.DISCIPLINES.map(function (d) {
        var on = T.disciplinesOf(c).indexOf(d) !== -1;
        return '<label style="display:inline-flex;gap:.35rem;align-items:center;margin:0 .5rem .35rem 0;font-size:.82rem;font-weight:600;text-transform:none;letter-spacing:0;cursor:pointer"><input type="checkbox" class="ctDisc" value="' + esc(d) + '"' + (on ? ' checked' : '') + '> ' + esc(d) + '</label>';
      }).join('');
      var creationOpts = '<option value="">—</option>' + (c.creationType === 'AI' ? T.CREATION_TYPES.concat(['AI']) : T.CREATION_TYPES).map(function (k) { return '<option value="' + k + '"' + (c.creationType === k ? ' selected' : '') + '>' + esc(T.CREATION_LABEL[k] || k) + '</option>'; }).join('');
      var aiCatOpts = AI_CATEGORIES.map(function (k) { return '<option value="' + k + '"' + (c.category === k ? ' selected' : '') + '>' + k + '</option>'; }).join('');
      m.body.innerHTML =
        '<div class="cr-row2"><div class="cr-field"><label for="ctK">Type</label><select id="ctK">' + kindOpts + '</select></div>' +
        '<div class="cr-field"><label for="ctL">Level (1–7)</label><input id="ctL" type="number" min="1" max="7" value="' + esc(c.level || '') + '"></div></div>' +
        '<div class="cr-field"><label for="ctT">Title</label><input id="ctT" maxlength="120" value="' + esc(c.title || '') + '"></div>' +
        '<div class="cr-field"><label for="ctS">One-line summary</label><input id="ctS" maxlength="300" value="' + esc(c.summary || '') + '"></div>' +
        '<div class="cr-field"><label>Disciplines</label><div id="ctDisc">' + discChecks + '</div></div>' +
        '<div class="cr-field"><label for="ctCt">Creation type</label><select id="ctCt">' + creationOpts + '</select></div>' +
        '<div class="cr-field"><label for="ctObj">Learning objectives (optional)</label><textarea id="ctObj" rows="2" maxlength="1000">' + esc(c.objectives || '') + '</textarea></div>' +
        '<div class="cr-field"><label for="ctB">Details / activities</label><textarea id="ctB" rows="6" maxlength="8000">' + esc(c.body || '') + '</textarea></div>' +
        '<div class="cr-field"><label for="ctBr">Creation brief (optional)</label><textarea id="ctBr" rows="3" maxlength="2000">' + esc(c.brief || '') + '</textarea></div>' +
        '<div class="cr-field"><label for="ctSr">Submission requirements (optional)</label><textarea id="ctSr" rows="2" maxlength="1000">' + esc(c.submissionReq || '') + '</textarea></div>' +
        '<div class="cr-row2"><div class="cr-field"><label for="ctU">Link (https://…)</label><input id="ctU" value="' + esc(c.url || '') + '"></div>' +
        '<div class="cr-field"><label for="ctP">Status</label><select id="ctP"><option value="draft"' + (c.status === 'draft' ? ' selected' : '') + '>Draft (hidden)</option><option value="published"' + (c.status === 'published' ? ' selected' : '') + '>Published</option></select></div></div>' +
        '<div id="ctAIBLOCKS" style="' + (isAI ? '' : 'display:none') + '"><div class="cr-field"><label for="ctAC">AI tool category</label><select id="ctAC">' + aiCatOpts + '</select></div>' +
        '<div class="cr-field"><label for="ctAD">Description</label><textarea id="ctAD" rows="2" maxlength="800">' + esc(c.description || '') + '</textarea></div>' +
        '<div class="cr-row2"><div class="cr-field"><label for="ctAAge">Age guidance</label><input id="ctAAge" value="' + esc(c.ageGuidance || '') + '"></div>' +
        '<div class="cr-field"><label for="ctADis">Disclosure required</label><input id="ctADis" value="' + esc(c.disclosure || '') + '"></div></div>' +
        '<div class="cr-field"><label for="ctAPerm">Permitted uses</label><textarea id="ctAPerm" rows="2" maxlength="800">' + esc(c.permitted || '') + '</textarea></div>' +
        '<div class="cr-field"><label for="ctARes">Restrictions</label><textarea id="ctARes" rows="2" maxlength="800">' + esc(c.restrictions || '') + '</textarea></div>' +
        '<div class="cr-field"><label for="ctASaf">Safety instructions</label><textarea id="ctASaf" rows="2" maxlength="800">' + esc(c.safety || '') + '</textarea></div></div>' +
        '<div id="ctMISSIONBLOCKS" style="' + (isAI ? 'display:none' : '') + '"><div class="cr-field"><label for="ctAIRules">AI usage rules (optional)</label><textarea id="ctAIRules" rows="3" maxlength="2000">' + esc(c.aiRules || '') + '</textarea></div>' +
        '<div class="cr-field"><label>Approved AI tools (pick from the AI Toolbox)</label><div id="ctAITools">' + renderAiToolPicker(c.aiTools || []) + '</div></div></div>';
      m.foot.innerHTML = '<span class="cr-err" id="txErr"></span><button type="button" class="cr-btn" data-a="x">Cancel</button><button type="button" class="cr-btn primary" data-a="go"><i class="fas fa-floppy-disk"></i> Save</button>';
      m.foot.querySelector('[data-a="x"]').onclick = m.close;

      var kindSel = m.body.querySelector('#ctK');
      kindSel.addEventListener('change', function () {
        var isAI2 = kindSel.value === 'aiTool';
        m.body.querySelector('#ctAIBLOCKS').style.display = isAI2 ? '' : 'none';
        m.body.querySelector('#ctMISSIONBLOCKS').style.display = isAI2 ? 'none' : '';
      });

      m.foot.querySelector('[data-a="go"]').onclick = function () {
        var $ = function (i) { return m.body.querySelector('#' + i); }, err = m.foot.querySelector('#txErr'), btn = this;
        if (!$('ctT').value.trim()) { err.textContent = 'A title is required.'; return; }
        var kind = $('ctK').value;
        var disciplines = Array.prototype.map.call(m.body.querySelectorAll('.ctDisc:checked'), function (x) { return x.value; });
        var aiToolIds = Array.prototype.map.call(m.body.querySelectorAll('.ctAiTool:checked'), function (x) { return x.value; });
        var aiTools = aiToolIds.map(function (tid) {
          var t = S.content.filter(function (x) { return x.id === tid; })[0];
          if (!t) return null;
          return { name: t.name || t.title || '', url: T.safeUrl(t.url) || '', category: t.category || '' };
        }).filter(Boolean);
        var d = {
          kind: kind,
          title: $('ctT').value.trim().slice(0, 120),
          summary: $('ctS').value.trim().slice(0, 300),
          body: $('ctB').value.trim().slice(0, 8000),
          objectives: $('ctObj').value.trim().slice(0, 1000),
          brief: $('ctBr').value.trim().slice(0, 2000),
          submissionReq: $('ctSr').value.trim().slice(0, 1000),
          creationType: $('ctCt').value || '',
          url: T.safeUrl($('ctU').value),
          level: Math.max(0, Math.min(7, Number($('ctL').value) || 0)),
          status: $('ctP').value,
          disciplines: disciplines,
          updatedAt: FV().serverTimestamp()
        };
        if (kind === 'aiTool') {
          d.category = $('ctAC').value;
          d.description = $('ctAD').value.trim().slice(0, 800);
          d.ageGuidance = $('ctAAge').value.trim().slice(0, 200);
          d.disclosure = $('ctADis').value.trim().slice(0, 400);
          d.permitted = $('ctAPerm').value.trim().slice(0, 800);
          d.restrictions = $('ctARes').value.trim().slice(0, 800);
          d.safety = $('ctASaf').value.trim().slice(0, 800);
        } else {
          d.aiRules = $('ctAIRules').value.trim().slice(0, 2000);
          d.aiTools = aiTools;
        }
        btn.disabled = true;
        var p = id ? db.collection('techContent').doc(id).update(d) : db.collection('techContent').add(Object.assign(d, { createdBy: o.uid, createdAt: FV().serverTimestamp() }));
        p.then(function () { m.close(); toast('Saved.'); }).catch(function (e) { btn.disabled = false; err.textContent = errMsg(e); });
      };
    }

    function renderAiToolPicker(selectedTools) {
      var tools = S.content.filter(function (c) { return c.kind === 'aiTool' && c.status === 'published'; });
      if (!tools.length) return '<div class="cr-note">No published AI tools yet. Add one in the AI Toolbox tab.</div>';
      var selectedNames = selectedTools.map(function (t) { return t.name || ''; });
      return tools.map(function (t) {
        var on = selectedNames.indexOf(t.name || '') !== -1 || selectedNames.indexOf(t.title || '') !== -1;
        return '<label style="display:flex;gap:.4rem;align-items:flex-start;padding:.35rem .5rem;border-radius:8px;margin:0 0 .2rem 0;font-size:.82rem;font-weight:600;text-transform:none;letter-spacing:0;cursor:pointer"><input type="checkbox" class="ctAiTool" value="' + esc(t.id) + '"' + (on ? ' checked' : '') + '> <span><b>' + esc(t.name || t.title) + '</b>' + (t.category ? ' <span class="cr-note">· ' + esc(t.category) + '</span>' : '') + '</span></label>';
      }).join('');
    }

    /* ---------------- AI Toolbox (dedicated tab) ---------------- */
    function aiTools(b) {
      var list = S.content.filter(function (c) { return c.kind === 'aiTool'; });
      var h = '<div class="cr-bar"><div><h3>AI Toolbox</h3><div class="cr-sub">Approved AI tools students can use. Attach them to missions in the Studio Builder.</div></div><button type="button" class="cr-btn primary" data-a="new-ai"><i class="fas fa-plus"></i> New AI tool</button></div>';
      if (!list.length) { b.innerHTML = h + '<div class="cr-panel"><div class="cr-empty">No AI tools yet. Add Claude, ChatGPT, an image generator — whatever you approve for your builders.</div></div>'; return; }
      b.innerHTML = h + '<div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Tool</th><th>Category</th><th>Age</th><th>Status</th><th></th></tr></thead><tbody>' + list.map(function (c) {
        var live = c.status === 'published';
        return '<tr><td><b>' + esc(c.name || c.title) + '</b><div class="cr-note">' + esc(c.description || c.summary || '') + '</div>' + (c.url ? '<div class="cr-note"><a href="' + esc(T.safeUrl(c.url)) + '" target="_blank" rel="noopener">' + esc(c.url) + '</a></div>' : '') + '</td>' +
          '<td><span class="badge b-plain">' + esc(c.category || '—') + '</span></td>' +
          '<td class="cr-note">' + esc(c.ageGuidance || '—') + '</td>' +
          '<td>' + (live ? '<span class="badge b-confirmed">Live</span>' : '<span class="badge b-pending">Draft</span>') + '</td>' +
          '<td><div class="cr-actions"><button type="button" class="cr-btn sm" data-a="toggle" data-id="' + esc(c.id) + '"><i class="fas ' + (live ? 'fa-eye-slash' : 'fa-eye') + '"></i></button>' +
          '<button type="button" class="cr-btn sm" data-a="edit" data-id="' + esc(c.id) + '"><i class="fas fa-pen"></i></button>' +
          '<button type="button" class="cr-btn sm danger" data-a="del" data-id="' + esc(c.id) + '"><i class="fas fa-trash"></i></button></div></td></tr>';
      }).join('') + '</tbody></table></div>';
    }

    /* ---------------- messages ---------------- */
    function messages(b) {
      var h = '<div class="cr-bar"><div><h3>Messages</h3><div class="cr-sub">Coach ↔ builder and coach ↔ family conversations. You can read and join any of them.</div></div></div>';
      var bt = S.chats.length ? '<div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Builder</th><th>Coach</th><th>Last message</th><th>When</th><th></th></tr></thead><tbody>' + S.chats.map(function (c) {
        return '<tr><td><b>' + esc(c.studentName || 'Builder') + '</b></td><td>' + esc(c.coachName || c.tutorName || '—') + '</td><td class="cr-note">' + esc(c.lastMessage || '—') + '</td><td class="cr-note">' + fmtDate(c.lastAt) + '</td>' +
          '<td><button type="button" class="cr-btn sm primary" data-a="chat" data-id="' + esc(c.id) + '"><i class="fas fa-comments"></i> Open</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="cr-panel"><div class="cr-empty">No builder conversations yet.</div></div>';
      var gt = S.gchats.length ? '<div class="cr-table-wrap"><table class="cr-table"><thead><tr><th>Guardian</th><th>Builder</th><th>Coach</th><th>Last message</th><th>When</th><th></th></tr></thead><tbody>' + S.gchats.map(function (c) {
        return '<tr><td><b>' + esc(c.parentName || 'Guardian') + '</b></td><td>' + esc(c.studentName || '') + '</td><td>' + (c.coachId ? esc(c.coachName || '') : '<span class="badge b-pending">No coach — reply as Studio Desk</span>') + '</td><td class="cr-note">' + esc(c.lastMessage || '—') + '</td><td class="cr-note">' + fmtDate(c.lastAt) + '</td>' +
          '<td><button type="button" class="cr-btn sm primary" data-a="gchat" data-id="' + esc(c.id) + '"><i class="fas fa-comments"></i> Open</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="cr-panel"><div class="cr-empty">No family conversations yet.</div></div>';
      b.innerHTML = h + '<h4 style="margin:.2rem 0 .6rem;color:var(--brand-deep)">Builders</h4>' + bt + '<h4 style="margin:1.4rem 0 .6rem;color:var(--brand-deep)">Families</h4>' + gt;
    }
    function openGuardianChat(id) {
      var c = S.gchats.filter(function (x) { return x.id === id; })[0]; if (!c) return;
      var m = CU.openModal({ title: (c.parentName || 'Guardian') + ' ↔ ' + (c.coachName || 'Studio Desk') + ' · ' + (c.studentName || ''), wide: true, onClose: cleanLive });
      m.body.innerHTML = '<div id="txCh"></div>';
      S.chat = T.mountChat(m.body.querySelector('#txCh'), { kind: 'guardian', parentUid: c.parentUid, parentName: c.parentName, studentId: c.studentId, studentName: c.studentName, coachId: c.coachId, coachName: c.coachName, me: { uid: o.uid, role: 'admin', name: o.name || 'Studio Desk' } });
      m.foot.innerHTML = '<button type="button" class="cr-btn primary" data-a="x">Close</button>';
      m.foot.querySelector('[data-a="x"]').onclick = function () { cleanLive(); m.close(); };
    }
    function openChat(id) {
      var c = S.chats.filter(function (x) { return x.id === id; })[0]; if (!c) return;
      var m = CU.openModal({ title: (c.studentName || 'Builder') + ' ↔ ' + (c.coachName || c.tutorName || 'Coach'), wide: true, onClose: cleanLive });
      m.body.innerHTML = '<div id="txCh"></div>';
      S.chat = T.mountChat(m.body.querySelector('#txCh'), { studentId: c.studentId, studentName: c.studentName, coachId: c.coachId || c.tutorId, coachName: c.coachName || c.tutorName, me: { uid: o.uid, role: 'admin', name: o.name || 'Studio Desk' } });
      m.foot.innerHTML = '<button type="button" class="cr-btn primary" data-a="x">Close</button>';
      m.foot.querySelector('[data-a="x"]').onclick = function () { cleanLive(); m.close(); };
    }

    /* ---------------- Tech Studio Wall ---------------- */
    function wall(b) {
      var req = S.builds.filter(function (x) { return x.showcase === 'requested'; });
      var reqW = S.pubWork.filter(function (x) { return x.publishState === 'requested'; });
      var reqP = S.pubPractice.filter(function (x) { return x.publishState === 'requested'; });
      var pic = function (u) { u = T.safeUrl(u); return u ? '<img src="' + esc(u) + '" alt="" loading="lazy" style="display:block;width:92px;height:58px;object-fit:cover;object-position:top;border-radius:8px;border:1px solid var(--line,rgba(38,51,49,.1))">' : '<div style="width:92px;height:58px;border-radius:8px;background:var(--paper,#F4F8F7);display:grid;place-items:center;color:var(--muted)"><i class="fas fa-image"></i></div>'; };
      var h = '<div class="cr-bar"><div><h3>Showcase</h3><div class="cr-sub">Builders ask to publish their work here. Review it, then approve it for a public link that shows their first name only, or decline it with a note. The builder gets a notification either way, and their family is emailed the link when it is published.</div></div></div>';
      h += '<h4 style="margin:.2rem 0 .6rem;color:var(--brand-deep)">Publish requests' + (reqW.length + reqP.length + req.length ? ' (' + (reqW.length + reqP.length + req.length) + ')' : '') + '</h4>';
      h += reqW.length + reqP.length + req.length ? '<div class="cr-table-wrap"><table class="cr-table"><tbody>' +
        reqP.map(function (x) {
          return '<tr><td style="width:104px">' + pic('') + '</td><td><b>' + esc(x.title || 'Practice project') + '</b><div class="cr-note">by ' + esc(x.studentName || 'Builder') + ' · ' + (x.type === 'advanced' ? 'Advanced IDE' : 'Practice lab') + (g.TechWork ? ' · ' + esc(g.TechWork.codeLangLabel(x.codeFiles)) : '') + '</div>' +
            '<div class="cr-note">Asked ' + fmtDate(x.publishRequestedAt || x.updatedAt) + '</div></td>' +
            '<td style="text-align:right"><div class="cr-actions" style="justify-content:flex-end"><button type="button" class="cr-btn sm" data-a="pr-open" data-id="' + esc(x.id) + '"><i class="fas fa-play"></i> Review and run</button><button type="button" class="cr-btn sm" data-a="pr-decline" data-id="' + esc(x.id) + '"><i class="fas fa-rotate-left"></i> Decline</button><button type="button" class="cr-btn sm primary" data-a="pr-approve" data-id="' + esc(x.id) + '"><i class="fas fa-globe"></i> Approve</button></div></td></tr>';
        }).join('') +
        reqW.map(function (x) {
          return '<tr><td style="width:104px">' + pic(x.snapshotUrl) + '</td><td><b>' + esc(x.lessonTitle || 'Class work') + '</b><div class="cr-note">by ' + esc(x.studentName || 'Builder') + ' · Class work' + (x.courseName ? ' · ' + esc(x.courseName) : '') + (x.topicTitle ? ' · ' + esc(x.topicTitle) : '') + '</div>' +
            '<div class="cr-note">Asked ' + fmtDate(x.publishRequestedAt || x.updatedAt) + ' · ' + esc(x.status === 'Graded' ? 'Marked' + (x.grade != null && x.grade !== '' && x.maxScore ? ' ' + x.grade + '/' + x.maxScore : '') : x.status === 'Corrections' ? 'Corrections asked' : 'Not marked yet') + '</div></td>' +
            '<td style="text-align:right"><div class="cr-actions" style="justify-content:flex-end"><button type="button" class="cr-btn sm" data-a="cw-open" data-id="' + esc(x.id) + '"><i class="fas fa-eye"></i> Review</button><button type="button" class="cr-btn sm" data-a="cw-decline" data-id="' + esc(x.id) + '"><i class="fas fa-rotate-left"></i> Decline</button><button type="button" class="cr-btn sm primary" data-a="cw-approve" data-id="' + esc(x.id) + '"><i class="fas fa-globe"></i> Approve</button></div></td></tr>';
        }).join('') +
        req.map(function (x) { return '<tr><td style="width:104px">' + pic('') + '</td><td><b>' + esc(x.title) + '</b><div class="cr-note">by ' + esc(x.studentName || T.firstName(x.studentName)) + ' · Project</div></td><td style="text-align:right"><button type="button" class="cr-btn sm primary" data-a="open" data-id="' + esc(x.id) + '"><i class="fas fa-eye"></i> Review &amp; publish</button></td></tr>'; }).join('') +
        '</tbody></table></div>' : '<div class="cr-panel"><div class="cr-empty">No publish requests right now. When a builder presses Ask to publish, it appears here and on your bell.</div></div>';
      h += '<h4 style="margin:1.4rem 0 .6rem;color:var(--brand-deep)">Published (' + S.wall.length + ')</h4>';
      h += S.wall.length ? '<div class="cr-table-wrap"><table class="cr-table"><tbody>' + S.wall.map(function (w) {
        var url = T.shareUrl(w.id);
        return '<tr><td><b>' + esc(w.title) + '</b><div class="cr-note">by ' + esc(w.displayName) + ' · ' + (w.origin === 'class' ? 'Class work' : w.origin === 'practice' ? 'Practice' + (w.language ? ' · ' + esc(w.language) : '') : esc(w.category || 'Project')) + ' · <a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Open</a></div></td><td style="text-align:right"><div class="cr-actions" style="justify-content:flex-end"><button type="button" class="cr-btn sm ' + (w.featured ? 'primary' : '') + '" data-a="feat" data-id="' + esc(w.id) + '"><i class="fas fa-star"></i> ' + (w.featured ? 'Featured' : 'Feature') + '</button><button type="button" class="cr-btn sm danger" data-a="unpub" data-id="' + esc(w.id) + '"><i class="fas fa-xmark"></i> Remove</button></div></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="cr-panel"><div class="cr-empty">Nothing published yet.</div></div>';
      b.innerHTML = h;
    }

    /* ---------------- events ---------------- */
    function fail(e) { toast(errMsg(e), true); }
    root.addEventListener('click', function (e) {
      var t = e.target.closest('[data-a]'); if (!t) return; var a = t.dataset.a, id = t.dataset.id;
      if ((S.tab === 'classes' || S.tab === 'results' || S.tab === 'groups' || S.tab === 'homework' || S.tab === 'timetable') && t.closest('#txPanel')) return;   // the classes module handles its own clicks
      var stu = function () { return S.students.filter(function (x) { return x.id === id; })[0]; };
      if (a === 'fold') { fold(!S.folded); return; }
      if (a === 'tab') {
        S.tab = t.dataset.v; S.folded = true; render();
        var top = root.querySelector('.tx-shell'); if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: 'start' });
      }
      else if (a === 'navvid-pick') { var nf = root.querySelector('#txNavFile'); if (nf) nf.click(); }
      else if (a === 'navvid-link') saveNavLink();
      else if (a === 'navvid-test') {
        var ntu = root.querySelector('#txNavUrl');
        navStatus('Testing the link…');
        g.FastVideo.test(ntu ? ntu.value : '').then(function (r) { S.navUp = ''; var el = root.querySelector('#txNavUp'); if (el) el.textContent = g.FastVideo.testMessage(r); });
      }
      else if (a === 'navvid-play') { if (navHas(S.navVideo)) T.openVideoModal({ url: S.navVideo.url, path: S.navVideo.path, title: 'Navigation video' }); }
      else if (a === 'navvid-del') {
        var nv = S.navVideo;
        if (nv && confirm('Remove the navigation video? The button disappears from the builders\u2019 banner.'))
          db.collection('techSettings').doc('portal').set({ navVideo: FV().delete() }, { merge: true }).then(function () {
            return nv.path ? firebase.storage().ref(nv.path).delete().catch(function (e) { console.warn('old video:', e); }) : null;
          }).then(function () { toast('Navigation video removed.'); }).catch(fail);
      }
      else if (a === 'approve') { var s = stu(); if (s) openApprove(s); }
      else if (a === 'decline') { var d = stu(); if (d && confirm('Decline ' + d.name + '? They will not be able to use Tech Studio.')) setStatus(id, 'Declined').then(function () { toast('Application declined.'); }).catch(fail); }
      else if (a === 'selfall') {
        var on = !S.selfAll;
        if (!confirm(on ? 'Let every builder start projects of their own? The Create something buttons appear on their dashboards.' : 'Hide Create something from every builder? Builders you switched on one by one keep it.')) return;
        db.collection('techSettings').doc('portal').set({ selfProjects: on, updatedAt: FV().serverTimestamp() }, { merge: true }).then(function () { toast(on ? 'Own projects are on for everyone.' : 'Own projects are off, except builders you switched on.'); }).catch(fail);
      }
      else if (a === 'selfone') {
        var so = stu(); if (!so) return;
        db.collection('techStudents').doc(id).update({ selfProjects: !so.selfProjects, updatedAt: FV().serverTimestamp() }).then(function () { toast(so.selfProjects ? so.name + ' can no longer start own projects.' : so.name + ' can now start projects of their own.'); }).catch(fail);
      }
      else if (a === 'lock') { var l = stu(); if (l && confirm('Lock ' + l.name + '’s account? They will lose access until you unlock it.')) setStatus(id, 'Inactive').then(function () { toast('Account locked.'); }).catch(fail); }
      else if (a === 'unlock') { setStatus(id, 'Active').then(function () { toast('Account unlocked.'); }).catch(fail); }
      else if (a === 'coach') { var c = stu(); if (c) openCoach(c); }
      else if (a === 'guardians') { var gs = stu(); if (gs) openGuardians(gs); }
      else if (a === 'new-coach') openNewCoach();
      else if (a === 'coach-approve') {
        var ca = S.coaches.filter(function (x) { return x.id === id; })[0]; if (!ca) return;
        t.disabled = true;
        call('createTechCoach', { name: ca.name, email: ca.email, phone: ca.phone, bio: ca.bio, disciplines: ca.disciplines || [] })
          .then(function () { toast(ca.name + ' is now a coach. They have been emailed.'); })
          .catch(function (e) { t.disabled = false; fail(e); });
      }
      else if (a === 'coach-decline') {
        var cd = S.coaches.filter(function (x) { return x.id === id; })[0];
        if (cd && confirm('Decline ' + cd.name + '\u2019s coach application?')) db.collection('techCoaches').doc(id).update({ status: 'Declined', updatedAt: FV().serverTimestamp() }).then(function () { toast('Application declined.'); }).catch(fail);
      }
      else if (a === 'coach-off' || a === 'coach-on') {
        var on = a === 'coach-on', co = S.coaches.filter(function (x) { return x.id === id; })[0];
        if (co && (on || confirm('Pause ' + co.name + '? They will not be able to sign in to the coach portal until you activate them again.')))
          db.collection('techCoaches').doc(id).update({ status: on ? 'Active' : 'Inactive', updatedAt: FV().serverTimestamp() }).then(function () { toast(on ? 'Coach activated.' : 'Coach paused.'); }).catch(fail);
      }
      else if (a === 'gchat') openGuardianChat(id);
      else if (a === 'migrate') {
        var dry = !!t.dataset.dry, out = root.querySelector('#txMig');
        if (!dry && !confirm('Move all legacy Tech Studio builders to the new Tech Studio architecture now? Guardians of active builders will be emailed their Tech Studio login.')) return;
        t.disabled = true; out.textContent = dry ? 'Checking…' : 'Moving…';
        call('migrateTechArchitecture', { dryRun: dry }).then(function (r) {
          var line = r.students + ' builder(s), ' + r.coaches + ' coach(es), ' + r.builds + ' build(s), ' + r.chats + ' chat(s)' + (dry ? ' would move.' : ' moved, ' + r.guardiansLinked + ' guardian link(s).') + (r.errors && r.errors.length ? ' Errors: ' + r.errors.join('; ') : '');
          if (!dry) { S.legacy = 0; render(); toast(line); } else { t.disabled = false; out.textContent = line; }
        }).catch(function (e) { t.disabled = false; out.textContent = errMsg(e); });
      }
      else if (a === 'open') openBuild(id);
      else if (a === 'bf') { S.bf = t.dataset.v; render(); }
      else if (a === 'newm') openMission(null);
      else if (a === 'editm') openMission(id);
      else if (a === 'newlive') TechManage.editLive({ me: me(), students: S.students, coaches: S.coaches });
      else if (a === 'actof') openActivityOf(id);
      else if (a === 'desk') openDesk(id);
      else if (a === 'new') openEditor();
      else if (a === 'new-ai') {
        /* Jump to the editor pre-set to aiTool */
        var fake = document.createElement('div');
        /* simplest: open editor with a synthetic kind */
        var origContent = S.content;
        /* we can't prefill via the shared editor cleanly, so just call openEditor without id and then set the kind dropdown */
        openEditor();
        setTimeout(function () {
          var k = document.querySelector('.cr-overlay #ctK');
          if (k) { k.value = 'aiTool'; k.dispatchEvent(new Event('change')); }
        }, 20);
      }
      else if (a === 'edit') { var ed = missionOf(id); if (ed && (ed.kind === 'mission' || ed.kind === 'challenge')) openMission(id); else openEditor(id); }
      else if (a === 'toggle') { var it = S.content.filter(function (x) { return x.id === id; })[0]; if (it) db.collection('techContent').doc(id).update({ status: it.status === 'published' ? 'draft' : 'published', updatedAt: FV().serverTimestamp() }).catch(fail); }
      else if (a === 'del') { if (confirm('Delete this item? This cannot be undone.')) db.collection('techContent').doc(id).delete().catch(fail); }
      else if (a === 'chat') openChat(id);
      else if (a === 'feat') { var w = S.wall.filter(function (x) { return x.id === id; })[0]; if (w) db.collection('techShowcase').doc(id).update({ featured: !w.featured }).catch(fail); }
      else if (a === 'unpub') {
        var cw = S.pubWork.filter(function (x) { return cwId(x.id) === id; })[0];
        var cp = S.pubPractice.filter(function (x) { return prId(x.id) === id; })[0];
        if (cw) g.TechWork.decidePublish(db.collection('techLessonWork').doc(cw.id), cw, 'unpublish', me(), cw.studentName).then(function (up) { if (up) toast('Taken down. The link no longer works.'); }).catch(fail);
        else if (cp) g.TechWork.decidePublish(db.collection('techPractice').doc(cp.id), cp, 'unpublish', me(), cp.studentName).then(function (up) { if (up) toast('Taken down. The link no longer works.'); }).catch(fail);
        else if (confirm('Remove this from the public showcase? The link stops working.')) T.removeShowcase({ id: id }).then(function () { toast('Removed from the showcase.'); }).catch(fail);
      }
      else if (a === 'pr-open' || a === 'pr-approve' || a === 'pr-decline') {
        var pr = S.pubPractice.filter(function (x) { return x.id === id; })[0]; if (!pr) return;
        if (a === 'pr-open') { openPracticeReview(pr); return; }
        t.disabled = true;
        g.TechWork.decidePublish(db.collection('techPractice').doc(id), pr, a === 'pr-approve' ? 'approve' : 'decline', me(), pr.studentName).then(function (up) {
          t.disabled = false;
          if (up) toast(a === 'pr-approve' ? 'Published. ' + T.firstName(pr.studentName) + ' gets a notification, and their family gets the link.' : 'Declined. ' + T.firstName(pr.studentName) + ' sees your note.');
        }).catch(function (e) { t.disabled = false; fail(e); });
      }
      else if (a === 'cw-open' || a === 'cw-approve' || a === 'cw-decline') {
        var pw = S.pubWork.filter(function (x) { return x.id === id; })[0]; if (!pw) return;
        if (a === 'cw-open') { g.TechWork.openHandIn({ me: me(), row: pw, who: pw.studentName }); return; }
        t.disabled = true;
        g.TechWork.decidePublish(db.collection('techLessonWork').doc(id), pw, a === 'cw-approve' ? 'approve' : 'decline', me(), pw.studentName).then(function (up) {
          t.disabled = false;
          if (up) toast(a === 'cw-approve' ? 'Published. ' + T.firstName(pw.studentName) + ' gets a notification, and their family gets the link.' : 'Declined. ' + T.firstName(pw.studentName) + ' sees your note.');
        }).catch(function (e) { t.disabled = false; fail(e); });
      }
    });
    /* Live-class cards render their own edit buttons (TechUI.liveCardHtml). */
    root.addEventListener('click', function (e) {
      var t = e.target.closest('[data-editlive]'); if (!t) return;
      TechManage.editLive({ me: me(), item: S.classes.filter(function (c) { return c.id === t.dataset.editlive; })[0], students: S.students, coaches: S.coaches });
    });
    root.addEventListener('input', function (e) { if (e.target.dataset.f === 'q') { S.q = e.target.value; var pos = e.target.selectionStart; render(); var i = root.querySelector('[data-f="q"]'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) { } } } });
    root.addEventListener('change', function (e) {
      var f = e.target.dataset.f;
      if (f === 'status' || f === 'skill' || f === 'kind' || f === 'discipline' || f === 'level') { S[f] = e.target.value; render(); }
      if (e.target.dataset.skill) {
        db.collection('techStudents').doc(e.target.dataset.skill).update({ skillLevel: e.target.value, updatedAt: FV().serverTimestamp() }).then(function () { toast('Level updated. They now see ' + T.TRACK_LABEL[T.trackOf(e.target.value)] + ' classes.'); }).catch(fail);
      }
    });

    return { destroy: function () { document.body.classList.remove('tx-wide'); S.unsubs.forEach(function (u) { u(); }); cleanLive(); if (S.bell) S.bell.destroy(); if (S.bubbles) S.bubbles.destroy(); } };
  }
  g.TechAdmin = { mount: mount };
})(window);