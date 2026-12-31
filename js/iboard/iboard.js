/* Paisley iBoard: the panel in the admin and tutor dashboards.

     IBoard.mountAdmin(el, { uid, name })
     IBoard.mountTutor(el, { uid, name, tutor: () => tutorAccount })
     IBoard.css()    the panel's styles, for the lesson plans (iboard-plan.js)
     IBoard.watchTutor({ tutor: () => tutorAccount }, onChange(ok))    -> { check(), stop() }

   Subjects > classes > boards. The desk also has the Bin and Settings (which subjects and Years are
   in iBoard, and which tutors have it). The page a board opens into is iboard-page.js.

   iboards/{id}            title, topic, class (subjectId, keyStage, year, board), owner, shared, status, thumb
   iboards/{id}/pages/{p}  order, ink (JSON), notes, paper, rev
   iboardSettings/access   see iboard-core.js */
var IBoard = (function () {
  'use strict';
  var C = IBoardCore, LIMIT = 300;
  function db() { return firebase.firestore(); }
  function stamp() { return firebase.firestore.FieldValue.serverTimestamp(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(n) { return '<i class="fas ' + n + '" aria-hidden="true"></i>'; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function ms(t) { return t && t.toMillis ? t.toMillis() : 0; }
  function ago(t) {
    var v = ms(t); if (!v) return 'just now';
    var m = Math.round((Date.now() - v) / 60000);
    return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : m < 10080 ? plural(Math.round(m / 1440), 'day') + ' ago' : new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function toast(m, t) { PaisleyUI.toast(m, t || 'success'); }
  function fail(e) {
    console.error('iboard:', e);
    PaisleyUI.alert(e && e.code === 'permission-denied' ? 'You do not have access to do that. iBoard may have been switched off for this subject.' : 'That did not work. Check your connection and try again.', { type: 'error', title: 'Not done' });
  }
  function settingsRef() { return db().collection('iboardSettings').doc('access'); }
  function boards() { return db().collection('iboards'); }
  function sameClass(b, c) { return b.subjectId === c.subjectId && b.keyStage === c.keyStage && b.year === c.year; }

  var CSS = '.ib-top{display:flex;gap:.7rem;align-items:center;flex-wrap:wrap;margin-bottom:1.2rem}.ib-top .sp{flex:1}' +
    '.ib-find{display:flex;align-items:center;gap:.5rem;border:1.5px solid var(--line);border-radius:10px;background:var(--surface);padding:0 .8rem;min-width:220px}.ib-find i{color:var(--muted);font-size:.8rem}' +
    '.ib-find input{border:0;background:none;font:600 .84rem var(--font);color:var(--ink);padding:.6rem 0;width:100%;outline:none}.ib-find:focus-within{border-color:var(--brand)}' +
    '.ib-h{display:flex;align-items:center;gap:.6rem;margin:1.6rem 0 .8rem;font-size:1rem;font-weight:800;color:var(--ink)}.ib-h:first-child{margin-top:0}.ib-h small{font-size:.76rem;font-weight:600;color:var(--muted)}' +
    '.ib-subs{display:grid;grid-template-columns:repeat(auto-fill,minmax(215px,1fr));gap:.9rem}' +
    '.ib-sub{display:flex;flex-direction:column;gap:.75rem;text-align:left;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:1.1rem;cursor:pointer;font:inherit;color:var(--ink);transition:border-color .2s,transform .2s,box-shadow .2s}' +
    '.ib-sub:hover,.ib-card:hover{border-color:var(--brand);transform:translateY(-2px);box-shadow:0 12px 26px rgba(36,95,90,.1)}.ib-sub:focus-visible,.ib-card button:focus-visible{outline:2px solid var(--brand);outline-offset:2px}' +
    '.ib-ic{width:46px;height:46px;border-radius:12px;background:var(--sage);color:var(--brand-deep);display:grid;place-items:center;font-size:1.2rem;flex:none}' +
    '.ib-sub b{display:block;font-size:.96rem}.ib-sub span.s,.ib-card .s{font-size:.75rem;color:var(--muted);font-weight:600}' +
    '.ib-tag{display:inline-flex;align-items:center;gap:.35rem;font-size:.68rem;font-weight:800;border-radius:6px;padding:.18rem .5rem;background:var(--sage);color:var(--brand-deep);white-space:nowrap}.ib-tag.on{background:rgba(46,184,114,.14);color:#1b7a4c}.ib-tag.off{background:rgba(38,51,49,.07);color:var(--muted)}' +
    '.ib-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(235px,1fr));gap:.9rem}' +
    '.ib-card{position:relative;background:var(--surface);border:1px solid var(--line);border-radius:14px;overflow:hidden;transition:border-color .2s,transform .2s,box-shadow .2s;display:flex;flex-direction:column}' +
    '.ib-open{border:0;background:none;padding:0;font:inherit;color:inherit;text-align:left;cursor:pointer;display:block;width:100%}' +
    '.ib-thumb{aspect-ratio:16/9;background:var(--paper);display:grid;place-items:center;border-bottom:1px solid var(--line);color:var(--brand-soft);font-size:1.7rem;overflow:hidden}.ib-thumb img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.ib-info{padding:.8rem .9rem .5rem}.ib-info b{display:block;font-size:.9rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ib-info .s{display:block;margin-top:.15rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.ib-acts{display:flex;align-items:center;gap:.35rem;padding:.2rem .7rem .7rem;margin-top:auto}.ib-acts .sp{flex:1}.ib-acts .mini-btn{flex:none}' +
    '.ib-chips{display:flex;flex-wrap:wrap;gap:.4rem}.ib-chip{border:1.5px solid var(--line);background:var(--surface);color:var(--muted);border-radius:8px;padding:.36rem .7rem;font:700 .76rem var(--font);cursor:pointer}.ib-chip:hover{border-color:var(--brand)}.ib-chip[aria-pressed=true]{background:var(--brand-deep);border-color:var(--brand-deep);color:#fff}.ib-chip:disabled{opacity:.45;cursor:not-allowed}' +
    '.ib-sw{position:relative;width:42px;height:24px;border-radius:12px;border:0;background:rgba(90,110,106,.35);cursor:pointer;flex:none;padding:0;transition:background .2s}.ib-sw:after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .2s}.ib-sw[aria-checked=true]{background:var(--brand-deep)}.ib-sw[aria-checked=true]:after{transform:translateX(18px)}.ib-sw:disabled{opacity:.4;cursor:not-allowed}.ib-sw:focus-visible,.ib-chip:focus-visible{outline:2px solid var(--brand);outline-offset:2px}' +
    '.ib-set{background:var(--surface);border:1px solid var(--line);border-radius:14px;overflow:hidden}.ib-row{display:flex;gap:1rem;align-items:center;padding:.85rem 1.1rem;border-top:1px solid var(--line);flex-wrap:wrap}.ib-row:first-child{border-top:0}.ib-row .n{flex:1 1 210px;min-width:0}.ib-row .n b{display:block;font-size:.88rem}.ib-row .n span{font-size:.76rem;color:var(--muted);font-weight:600}' +
    '.ib-row .ib-ic{width:36px;height:36px;border-radius:10px;font-size:.95rem}.ib-sl{display:flex;align-items:center;gap:.5rem;font-size:.76rem;font-weight:700;color:var(--muted)}.ib-yrs{flex-basis:100%;padding-left:52px}@media(max-width:640px){.ib-yrs{padding-left:0}.ib-find{flex:1 1 100%}}' +
    '.ib-empty{border:1.5px dashed var(--line);border-radius:14px;padding:2.4rem 1rem;text-align:center;color:var(--muted);font-size:.88rem;font-weight:600}.ib-empty i{display:block;font-size:1.8rem;color:var(--brand-soft);margin-bottom:.7rem}.ib-empty .btn{margin-top:1rem}';
  function css() { if (document.getElementById('ib-css')) return; var s = document.createElement('style'); s.id = 'ib-css'; s.textContent = CSS; document.head.appendChild(s); }
  function empty(icon, text, more) { return '<div class="ib-empty">' + ic(icon) + text + (more || '') + '</div>'; }
  function sw(on, data, label, disabled) { return '<button type="button" class="ib-sw" role="switch" aria-checked="' + !!on + '" aria-label="' + esc(label) + '" ' + data + (disabled ? ' disabled' : '') + '></button>'; }

  function mount(el, me) {
    css();
    var admin = me.role === 'admin', dead = false, unsub = [];
    var S = { tab: 'home', settings: undefined, list: null, sub: '', cls: '', find: '', tutors: null, tfind: '', err: '' }, page = null, loadNo = 0, plansView = null;
    el.innerHTML = '<div data-head></div><div data-body></div>';
    var head = el.querySelector('[data-head]'), body = el.querySelector('[data-body]');

    function classes() { return admin ? C.deskClasses(S.settings) : C.tutorAccess(S.settings, me.tutor()).classes; }
    function active() { return (S.list || []).filter(function (b) { return b.status === 'active' && C.subjectOn(S.settings, b.subjectId); }); }
    function binned() { return (S.list || []).filter(function (b) { return b.status === 'bin'; }); }
    function byId(id) { return (S.list || []).filter(function (b) { return b.id === id; })[0]; }
    function mine(b) { return b.ownerId === me.uid; }
    function editable(b) { return admin || mine(b); }
    function setList(docs) { S.list = docs.map(function (d) { return Object.assign({ id: d.id }, d.data({ serverTimestamps: 'estimate' })); }).sort(function (a, b) { return ms(b.updatedAt) - ms(a.updatedAt); }); }

    /* ---------- loading ---------- */
    unsub.push(settingsRef().onSnapshot(function (d) {
      S.settings = d.exists ? d.data() : {}; S.err = '';
      if (admin) paint(); else tutorCheck();
    }, function (e) { S.err = e.code === 'permission-denied' ? 'iBoard needs its new database rules. Deploy firestore.rules, then reload this page.' : 'iBoard could not be loaded. Check your connection and reload.'; paint(); }));
    if (admin) unsub.push(boards().orderBy('updatedAt', 'desc').limit(LIMIT).onSnapshot(function (q) { setList(q.docs); paint(); }, function (e) { if (!S.err) S.err = 'Boards could not be loaded (' + (e.code || 'error') + ').'; paint(); }));

    /* A tutor's queries name the class, because the rules check it. */
    function tutorLoad() {
      var no = ++loadNo, qs = [];
      classes().forEach(function (c) {
        c.boards.forEach(function (b) {
          var q = boards().where('subjectId', '==', c.subjectId).where('keyStage', '==', c.keyStage).where('year', '==', c.year).where('board', '==', b);
          qs.push(q.where('ownerId', '==', me.uid).get(), q.where('shared', '==', true).where('status', '==', 'active').get());
        });
      });
      return Promise.all(qs).then(function (r) {
        if (dead || no !== loadNo) return;
        var seen = {}, docs = [];
        r.forEach(function (q) { q.docs.forEach(function (d) { if (!seen[d.id]) { seen[d.id] = 1; docs.push(d); } }); });
        setList(docs); paint();
      }).catch(function (e) { if (no === loadNo && !dead) { console.error('iboard:', e); S.list = S.list || []; toast('Your boards could not be loaded. Reload to try again.', 'error'); paint(); } });
    }
    var lastAccess = '';
    function tutorCheck() {
      var a = C.tutorAccess(S.settings, me.tutor()), key = JSON.stringify(a.classes);
      if (page && !a.classes.some(function (c) { return sameClass(page.board, c); })) { page.close(true); page = null; PaisleyUI.alert('The Studio Desk has switched iBoard off for this class. Work that was not saved yet is kept on this device.', { title: 'iBoard switched off' }); }
      if (key === lastAccess) return;
      lastAccess = key; S.sub = ''; S.cls = '';
      if (a.ok) { paint(); tutorLoad(); } else { S.list = []; paint(); }
    }
    function changed() { return admin ? Promise.resolve() : tutorLoad(); }

    /* ---------- painting ---------- */
    function paint() {
      if (dead) return;
      if (S.err) { head.innerHTML = ''; body.innerHTML = empty('fa-lock', esc(S.err)); return; }
      if (S.settings === undefined || S.list === null) { head.innerHTML = ''; body.innerHTML = empty('fa-spinner fa-spin', 'Opening iBoard…'); return; }
      if (!admin && !C.tutorAccess(S.settings, me.tutor()).ok) { head.innerHTML = ''; body.innerHTML = empty('fa-chalkboard', 'iBoard is not switched on for your classes. Ask the Studio Desk if you need it.'); return; }
      if (S.sub && !classes().some(function (c) { return c.subjectId === S.sub; })) { S.sub = ''; S.cls = ''; }
      paintHead();
      if (S.tab === 'plans') { if (!plansView) { body.innerHTML = '<div></div>'; plansView = LessonPlans.mountDesk(body.firstChild); } return; }
      if (plansView) { plansView.destroy(); plansView = null; }
      var keep = document.activeElement && body.contains(document.activeElement) ? document.activeElement.getAttribute('data-k') : null, y = window.scrollY;
      body.innerHTML = S.tab === 'settings' ? settingsHtml() : S.tab === 'bin' ? binHtml() : S.find ? foundHtml() : S.sub ? subjectHtml() : homeHtml();
      if (keep) { var f = body.querySelector('[data-k="' + keep + '"]'); if (f) f.focus({ preventScroll: true }); }
      window.scrollTo(0, y);
    }
    function paintHead() {
      var n = binned().filter(editable).length, key = [S.tab, n].join('|');
      if (head.dataset.key === key && head.firstChild) return;
      head.dataset.key = key;
      function t(id, icon, text) { return '<button type="button" class="subtab-btn' + (S.tab === id ? ' active' : '') + '" data-tab="' + id + '">' + ic(icon) + ' ' + text + '</button>'; }
      head.innerHTML = '<div class="ib-top">' + t('home', 'fa-chalkboard', 'Boards') + t('bin', 'fa-trash-can', 'Bin' + (n ? ' (' + n + ')' : '')) + (admin && typeof LessonPlans !== 'undefined' ? t('plans', 'fa-list-check', 'Lesson plans') : '') + (admin ? t('settings', 'fa-sliders', 'Settings') : '') + '<span class="sp"></span>' +
        (S.tab === 'home' ? '<label class="ib-find">' + ic('fa-magnifying-glass') + '<input type="search" placeholder="Find a board" aria-label="Find a board" value="' + esc(S.find) + '"></label><button type="button" class="btn btn-primary btn-sm" data-a="new">' + ic('fa-plus') + ' New board</button>' : '') + '</div>';
    }
    function card(b, bin) {
      var own = mine(b), thumb = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(b.thumb || '') ? '<img alt="" src="' + b.thumb + '">' : ic(C.icon(b.subjectId));
      function act(a, icon, label, cls) { return '<button type="button" class="mini-btn ' + (cls || '') + '" data-a="' + a + '" data-id="' + esc(b.id) + '" title="' + label + '" aria-label="' + label + ': ' + esc(b.title) + '">' + ic(icon) + '</button>'; }
      return '<div class="ib-card"><button type="button" class="ib-open" ' + (bin ? 'disabled style="cursor:default;opacity:.7"' : 'data-a="open" data-id="' + esc(b.id) + '"') + '><div class="ib-thumb">' + thumb + '</div><div class="ib-info"><b title="' + esc(b.title) + '">' + esc(b.title) + '</b>' +
        '<span class="s">' + esc(lmzSubjectLabel(b.subjectId) + ' ' + C.classLabel(b)) + '</span><span class="s">' + esc(b.topic || b.words || plural(b.pageCount || 1, 'page')) + '</span></div></button>' +
        '<div class="ib-acts"><span class="s">' + (bin ? 'Deleted ' + ago(b.binnedAt) : ago(b.updatedAt)) + '</span>' +
        (!own ? '<span class="ib-tag">' + esc(b.ownerRole === 'admin' ? 'Studio Desk' : b.ownerName || 'Tutor') + '</span>' : '') + (admin && b.shared ? '<span class="ib-tag on" title="Tutors of this class can view it">Shown to tutors</span>' : '') + '<span class="sp"></span>' +
        (bin ? act('restore', 'fa-rotate-left', 'Put back') + act('erase', 'fa-trash', 'Delete for good', 'danger')
          : (admin && b.ownerRole === 'admin' ? act('share', b.shared ? 'fa-eye-slash' : 'fa-eye', b.shared ? 'Hide from tutors' : 'Show to tutors') : '') + act('copy', 'fa-copy', 'Make a copy') + (editable(b) ? act('edit', 'fa-pen', 'Name and topic') + act('bin', 'fa-trash-can', 'Move to Bin', 'danger') : '')) + '</div></div>';
    }
    function grid(list, bin) { return '<div class="ib-grid">' + list.map(function (b) { return card(b, bin); }).join('') + '</div>'; }
    function homeHtml() {
      var cs = classes(), order = [], by = {}, act = active(), recent = act.filter(mine).slice(0, 4);
      cs.forEach(function (c) { if (!by[c.subjectId]) { by[c.subjectId] = []; order.push(c.subjectId); } by[c.subjectId].push(c); });
      if (!order.length) return empty('fa-chalkboard', 'No subjects are in iBoard yet.', '<br><button type="button" class="btn btn-primary btn-sm" data-tab="settings">Choose subjects</button>');
      return (recent.length ? '<div class="ib-h">Carry on where you stopped</div>' + grid(recent) : '') +
        '<div class="ib-h">Choose a subject</div><div class="ib-subs">' + order.map(function (id) {
          var n = act.filter(function (b) { return b.subjectId === id; }).length;
          return '<button type="button" class="ib-sub" data-a="sub" data-id="' + esc(id) + '"><span class="ib-ic">' + ic(C.icon(id)) + '</span><span><b>' + esc(lmzSubjectLabel(id)) + '</b><span class="s">' +
            esc(C.yearsText(by[id])) + '</span></span><span><span class="ib-tag">' + (n ? plural(n, 'board') : 'No boards yet') + '</span>' +
            (admin ? ' <span class="ib-tag ' + (C.tutorsOn(S.settings, id) ? 'on">Tutors on' : 'off">Tutors off') + '</span>' : '') + '</span></button>';
        }).join('') + '</div>';
    }
    function subjectHtml() {
      var cs = classes().filter(function (c) { return c.subjectId === S.sub; }), all = active().filter(function (b) { return b.subjectId === S.sub; });
      var list = all.filter(function (b) { return !S.cls || String(b.year) === S.cls; }), topics = {}, names = [];
      list.forEach(function (b) { var t = b.topic || ''; if (!topics[t]) { topics[t] = []; names.push(t); } topics[t].push(b); });
      names.sort(function (a, b) { return !a ? 1 : !b ? -1 : a.localeCompare(b); });
      function chip(v, text) { return '<button type="button" class="ib-chip" data-a="cls" data-k="cls' + v + '" data-id="' + v + '" aria-pressed="' + (S.cls === v) + '">' + text + '</button>'; }
      return '<div class="ib-h"><button type="button" class="mini-btn" data-a="home" title="All subjects" aria-label="All subjects">' + ic('fa-arrow-left') + '</button><span class="ib-ic">' + ic(C.icon(S.sub)) + '</span>' + esc(lmzSubjectLabel(S.sub)) + '</div>' +
        '<div class="ib-chips" style="margin-bottom:1.2rem">' + chip('', 'All') + cs.map(function (c) { return chip(String(c.year), C.word(c.keyStage) + ' ' + c.year); }).join('') + '</div>' +
        (list.length ? names.map(function (t) { return (names.length > 1 || t ? '<div class="ib-h">' + esc(t || 'No topic') + '<small>' + plural(topics[t].length, 'board') + '</small></div>' : '') + grid(topics[t]); }).join('')
          : empty('fa-chalkboard', 'No boards here yet.', '<br><button type="button" class="btn btn-primary btn-sm" data-a="new">' + ic('fa-plus') + ' New board</button>'));
    }
    function foundHtml() {
      var words = S.find.toLowerCase().split(/\s+/).filter(Boolean);
      var hit = active().filter(function (b) { var t = [b.title, b.topic, b.words, b.ownerName, lmzSubjectLabel(b.subjectId), C.classLabel(b)].join(' ').toLowerCase(); return words.every(function (w) { return t.indexOf(w) !== -1; }); });
      return hit.length ? '<div class="ib-h">' + plural(hit.length, 'board') + ' found</div>' + grid(hit) : empty('fa-magnifying-glass', 'No board matches “' + esc(S.find) + '”.');
    }
    function binHtml() {
      var l = binned().filter(editable);
      return l.length ? '<div class="ib-h">Bin<small>Boards stay here until you put them back or delete them for good.</small></div>' + grid(l, true) : empty('fa-trash-can', 'The Bin is empty.');
    }

    /* ---------- settings (desk) ---------- */
    function settingsHtml() {
      var set = S.settings, master = !!set.tutorsOn, ts = S.tutors;
      function row(s) {
        var on = C.subjectOn(set, s.id), tut = C.conf(set, s.id).tutors === true, n = ts ? ts.filter(function (t) { return C.tutorAccess(set, t).classes.some(function (c) { return c.subjectId === s.id; }); }).length : 0;
        var kept = (S.list || []).filter(function (b) { return b.subjectId === s.id && b.status === 'active'; }).length;
        return '<div class="ib-row"><span class="ib-ic">' + ic(C.icon(s.id)) + '</span><div class="n"><b>' + esc(s.name) + '</b><span>' +
          (!on ? (kept ? 'Off. ' + plural(kept, 'board') + ' kept' : 'Off') : plural(kept, 'board') + (tut && master && ts ? ', ' + plural(n, 'tutor') + ' can use it' : '')) + '</span></div>' +
          '<span class="ib-sl">In iBoard ' + sw(on, 'data-set="on" data-id="' + s.id + '" data-k="on-' + s.id + '"', s.name + ' in iBoard') + '</span>' +
          '<span class="ib-sl">Tutors ' + sw(on && tut, 'data-set="tutors" data-id="' + s.id + '" data-k="tu-' + s.id + '"', 'Tutors may use ' + s.name, !on) + '</span>' +
          (on ? '<div class="ib-yrs ib-chips">' + C.yearsOf(s.id).map(function (c) { return '<button type="button" class="ib-chip" data-set="year" data-id="' + s.id + '" data-y="' + c.year + '" data-k="y-' + s.id + c.year + '" aria-pressed="' + C.yearOn(set, s.id, c.year) + '">' + C.word(c.keyStage) + ' ' + c.year + '</button>'; }).join('') + '</div>' : '') + '</div>';
      }
      var subs = C.allSubjects(), main = subs.filter(function (s) { return !/^cbc-/.test(s.id); }), cbc = subs.filter(function (s) { return /^cbc-/.test(s.id); });
      var shown = (ts || []).filter(function (t) { return !S.tfind || (t.name + ' ' + (t.email || '')).toLowerCase().indexOf(S.tfind.toLowerCase()) !== -1; });
      return '<div class="ib-set"><div class="ib-row"><span class="ib-ic">' + ic('fa-chalkboard-user') + '</span><div class="n"><b>iBoard for tutors</b><span>' + (master ? 'On. Tutors get the subjects you switch on below, for the classes they teach.' : 'Off. No tutor sees iBoard. Their boards are kept.') + '</span></div>' + sw(master, 'data-set="master" data-k="master"', 'iBoard for tutors') + '</div>' +
        '<div class="ib-row"><span class="ib-ic">' + ic('fa-list-check') + '</span><div class="n"><b>Lesson plans for tutors</b><span>' + (!master ? 'Switch on iBoard for tutors first. Lesson plans use its tools.' : planOn() ? 'On. Tutors with iBoard prepare lessons by date, with every tool ready. Switch one tutor off below.' : 'Off. Tutors do not see Lesson Plan. Plans already made are kept.') + '</span></div>' + sw(master && planOn(), 'data-set="plans" data-k="plans"', 'Lesson plans for tutors', !master) + '</div></div>' +
        '<div class="ib-h">Subjects and Years</div><div class="ib-set">' + main.map(row).join('') + '</div>' +
        '<div class="ib-h">CBC tuition</div><div class="ib-set">' + cbc.map(row).join('') + '</div>' +
        '<div class="ib-h">Tutors</div>' + (!ts ? empty('fa-spinner fa-spin', 'Loading tutors…') : !ts.length ? empty('fa-chalkboard-user', 'No tutor accounts yet.') :
          '<label class="ib-find" style="margin-bottom:.8rem;max-width:320px">' + ic('fa-magnifying-glass') + '<input type="search" data-tfind data-k="tfind" placeholder="Find a tutor" aria-label="Find a tutor" value="' + esc(S.tfind) + '"></label><div class="ib-set">' +
          (shown.map(function (t) {
            var a = C.tutorAccess(set, t), off = !!(set.blocked || {})[t.id], noPlan = !!((set.lessonPlans || {}).off || {})[t.id];
            return '<div class="ib-row"><div class="n"><b>' + esc(t.name || t.email || 'Tutor') + '</b><span>' + esc(a.ok ? C.classesText(a.classes) : a.why) + '</span></div><span class="ib-tag ' + (a.ok ? 'on">Has iBoard' : 'off">No iBoard') + '</span><span class="ib-sl">iBoard ' + sw(!off, 'data-set="tutor" data-id="' + esc(t.id) + '" data-k="t-' + esc(t.id) + '"', 'iBoard for ' + (t.name || 'this tutor')) + '</span>' +
              (planOn() ? '<span class="ib-sl">Lesson plans ' + sw(a.ok && !noPlan, 'data-set="plan" data-id="' + esc(t.id) + '" data-k="p-' + esc(t.id) + '"', 'Lesson plans for ' + (t.name || 'this tutor'), !a.ok) + '</span>' : '') + '</div>';
          }).join('') || '<div class="ib-row"><div class="n"><span>No tutor matches.</span></div></div>') + '</div>');
    }
    function planOn() { return ((S.settings || {}).lessonPlans || {}).on === true; }
    function loadTutors() {
      db().collection('tutorAccounts').get().then(function (q) {
        S.tutors = q.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
        if (S.tab === 'settings') paint();
      }).catch(fail);
    }
    function saveSettings(patch) { return settingsRef().set(Object.assign(patch, { updatedAt: stamp(), updatedBy: me.uid }), { merge: true }).catch(fail); }
    function change(b) {
      var k = b.dataset.set, id = b.dataset.id, p = {};
      if (k === 'master') return saveSettings({ tutorsOn: !S.settings.tutorsOn });
      if (k === 'tutor') { p[id] = (S.settings.blocked || {})[id] ? firebase.firestore.FieldValue.delete() : true; return saveSettings({ blocked: p }); }
      if (k === 'plans') return saveSettings({ lessonPlans: { on: !planOn() } });
      if (k === 'plan') { p[id] = ((S.settings.lessonPlans || {}).off || {})[id] ? firebase.firestore.FieldValue.delete() : true; return saveSettings({ lessonPlans: { off: p } }); }
      if (k === 'on') p[id] = { on: !C.subjectOn(S.settings, id) };
      if (k === 'tutors') p[id] = { on: true, tutors: C.conf(S.settings, id).tutors !== true };
      if (k === 'year') {
        var all = C.yearsOf(id).map(function (c) { return c.year; }), y = Number(b.dataset.y);
        var now = all.filter(function (v) { return C.yearOn(S.settings, id, v) !== (v === y); });
        if (!now.length) return toast('Keep at least one, or switch the subject off.', 'warning');
        p[id] = { on: true, years: now.length === all.length ? [] : now };
      }
      return saveSettings({ subjects: p });
    }

    /* ---------- boards ---------- */
    /* Name, class and topic. Topics come from the class itself, so boards line up with its lessons. */
    function form(b) {
      var U = ClassroomUI.util, cs = classes(), order = [], m;
      U.injectStyle();
      cs.forEach(function (c) { if (order.indexOf(c.subjectId) === -1) order.push(c.subjectId); });
      if (!order.length) return;
      m = U.openModal({ title: b ? 'Name and topic' : 'New board' });
      m.body.innerHTML = (b ? '' : '<div class="cr-row2"><div class="cr-field"><label for="ibSub">Subject</label><select id="ibSub">' + order.map(function (id) { return '<option value="' + esc(id) + '"' + (id === S.sub ? ' selected' : '') + '>' + esc(lmzSubjectLabel(id)) + '</option>'; }).join('') + '</select></div>' +
        '<div class="cr-field"><label for="ibCls">Class</label><select id="ibCls"></select></div></div><div class="cr-field" id="ibExamF"><label for="ibExam">Exam board</label><select id="ibExam"></select></div>') +
        '<div class="cr-field"><label for="ibTopic">Topic</label><input type="text" id="ibTopic" list="ibTopics" maxlength="120" autocomplete="off" placeholder="Choose one or type your own" value="' + esc(b ? b.topic : '') + '"><datalist id="ibTopics"></datalist></div>' +
        '<div class="cr-field"><label for="ibTitle">Board name</label><input type="text" id="ibTitle" maxlength="120" autocomplete="off" placeholder="e.g. Solving quadratics" value="' + esc(b ? b.title : '') + '"></div>';
      m.foot.innerHTML = '<span class="cr-err" id="ibErr"></span><button type="button" class="cr-btn" data-no>Cancel</button><button type="button" class="cr-btn primary" data-yes>' + (b ? 'Save' : 'Open board') + '</button>';
      function $(id) { return m.body.querySelector('#' + id); }
      function options() { return cs.filter(function (c) { return c.subjectId === $('ibSub').value; }); }
      function picked() { return b || Object.assign({}, options()[$('ibCls').selectedIndex], { board: $('ibExam').value }); }
      function topics() {
        var c = picked(), list = $('ibTopics'); list.innerHTML = '';
        U.findClassroomCached(c.subjectId, c.year, c.keyStage, c.board).then(function (k) { return k ? U.loadTopicsCached(k.id) : []; }).then(function (ts) {
          if (picked().year !== c.year || picked().subjectId !== c.subjectId || picked().board !== c.board) return;
          list.innerHTML = ts.map(function (t) { return '<option value="' + esc(t.title) + '"></option>'; }).join('');
        }).catch(function () { /* typing a topic still works */ });
      }
      function exams() {
        var c = options()[$('ibCls').selectedIndex];
        $('ibExam').innerHTML = c.boards.map(function (x) { return '<option value="' + x + '">' + esc(lmzBoardLabel(x)) + '</option>'; }).join('');
        $('ibExamF').style.display = c.boards.length > 1 ? '' : 'none'; topics();
      }
      function years() { $('ibCls').innerHTML = options().map(function (c) { return '<option' + (S.cls === String(c.year) ? ' selected' : '') + '>' + C.word(c.keyStage) + ' ' + c.year + '</option>'; }).join(''); exams(); }
      if (b) topics(); else { $('ibSub').onchange = years; $('ibCls').onchange = exams; $('ibExam').onchange = topics; years(); }
      m.foot.querySelector('[data-no]').onclick = function () { m.close(true); };
      function go() {
        var topic = $('ibTopic').value.trim(), title = $('ibTitle').value.trim() || topic, btn = m.foot.querySelector('[data-yes]');
        if (!title) { m.foot.querySelector('#ibErr').textContent = 'Give the board a name or a topic.'; $('ibTitle').focus(); return; }
        if (btn.disabled) return;
        btn.disabled = true;
        var c = picked(), job;
        if (b) job = boards().doc(b.id).update({ title: title, topic: topic, updatedAt: stamp() }).then(changed);
        else {
          var ref = boards().doc(), data = fresh(c, title, topic);
          job = ref.set(data).then(function () { changed(); open(Object.assign({ id: ref.id }, data)); });
        }
        job.then(function () { m.close(true); }).catch(function (e) { btn.disabled = false; fail(e); });
      }
      m.foot.querySelector('[data-yes]').onclick = go;
      m.body.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); go(); } });
      $(b ? 'ibTitle' : 'ibTopic').focus();
    }
    function fresh(c, title, topic) {
      return { title: title, topic: topic || '', subjectId: c.subjectId, keyStage: c.keyStage, year: Number(c.year), board: c.board || LMZ_DEFAULT_BOARD, ownerId: me.uid, ownerName: me.name || '', ownerRole: me.role,
        shared: false, status: 'active', pageCount: 1, words: '', thumb: '', createdAt: stamp(), updatedAt: stamp() };
    }
    function open(b) {
      if (page) return;
      page = IBoardPage.open({ board: b, uid: me.uid, readOnly: !editable(b), onClose: function () { page = null; changed(); } });
    }
    function copy(b) {
      var ref = boards().doc(), data = fresh(b, (b.title + ' (copy)').slice(0, 120), b.topic);
      data.pageCount = b.pageCount || 1; data.words = b.words || ''; data.thumb = b.thumb || '';
      return boards().doc(b.id).collection('pages').get().then(function (q) {
        return ref.set(data).then(function () { return q.docs.reduce(function (p, d) { return p.then(function () { return ref.collection('pages').doc(d.id).set(d.data()); }); }, Promise.resolve()); });
      }).then(function () { toast('Copied to your boards'); return changed(); }).catch(fail);
    }
    function erase(b) {
      return PaisleyUI.confirm('Delete “' + b.title + '” and everything on it for good? This cannot be undone.', { title: 'Delete for good', confirmLabel: 'Delete for good', danger: true }).then(function (yes) {
        if (!yes) return;
        var ref = boards().doc(b.id);
        return ref.collection('pages').get().then(function (q) { var w = db().batch(); q.docs.forEach(function (d) { w.delete(d.ref); }); w.delete(ref); return w.commit(); })
          .then(function () { toast('Deleted for good'); return changed(); });
      }).catch(fail);
    }
    function patch(b, data, msg) { data.updatedAt = b.updatedAt || stamp(); return boards().doc(b.id).update(data).then(function () { toast(msg); return changed(); }).catch(fail); }

    /* ---------- clicks ---------- */
    function onClick(e) {
      var t = e.target.closest('[data-tab],[data-a],[data-set]'); if (!t || !el.contains(t) || t.disabled) return;
      if (t.dataset.tab) { head.dataset.key = ''; S.tab = t.dataset.tab; S.find = ''; S.sub = ''; S.cls = ''; if (S.tab === 'settings') loadTutors(); return paint(); }
      if (t.dataset.set) return change(t);
      var a = t.dataset.a, b = byId(t.dataset.id);
      if (a === 'home') { S.sub = ''; S.cls = ''; return paint(); }
      if (a === 'sub') { S.sub = t.dataset.id; S.cls = ''; return paint(); }
      if (a === 'cls') { S.cls = t.dataset.id; return paint(); }
      if (a === 'new') return form();
      if (!b) return;
      if (a === 'open') open(b);
      if (a === 'edit') form(b);
      if (a === 'copy') { t.disabled = true; copy(b).then(function () { t.disabled = false; }); }
      if (a === 'share') patch(b, { shared: !b.shared }, b.shared ? 'Hidden from tutors' : 'Tutors of this class can now view it');
      if (a === 'bin') patch(b, { status: 'bin', binnedAt: stamp() }, 'Moved to the Bin');
      if (a === 'restore') patch(b, { status: 'active' }, 'Put back');
      if (a === 'erase') erase(b);
    }
    function onInput(e) {
      if (e.target.hasAttribute('data-tfind')) { S.tfind = e.target.value; var at = e.target.selectionStart; paint(); var f = body.querySelector('[data-tfind]'); if (f) f.setSelectionRange(at, at); return; }
      if (head.contains(e.target)) { S.find = e.target.value.trim(); paint(); }
    }
    el.addEventListener('click', onClick); el.addEventListener('input', onInput);
    paint();
    return {
      refresh: function () { if (!admin && S.settings !== undefined) { lastAccess = ''; tutorCheck(); } },
      destroy: function () { dead = true; unsub.forEach(function (f) { f(); }); el.removeEventListener('click', onClick); el.removeEventListener('input', onInput); if (page) page.close(); }
    };
  }

  /* Shows or hides the tutor's menu item the moment the desk changes a switch. */
  function watchTutor(opts, onChange) {
    var set = null;
    function check() { onChange(C.tutorAccess(set, opts.tutor()).ok); }
    var stop = settingsRef().onSnapshot(function (d) { set = d.exists ? d.data() : null; check(); }, function () { onChange(false); });
    return { check: check, stop: stop };
  }
  return {
    css: css,
    mountAdmin: function (el, o) { return mount(el, { uid: o.uid, name: o.name, role: 'admin' }); },
    mountTutor: function (el, o) { return mount(el, { uid: o.uid, name: o.name, role: 'tutor', tutor: o.tutor }); },
    watchTutor: watchTutor
  };
})();
