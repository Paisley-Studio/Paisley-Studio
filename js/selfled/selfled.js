/* =========================================================
   Self-led students: what their portal has that no other portal does.
     SelfLed.mountHome(host, { uid, profile, open, unread, onWork })
                                                       the "My Plan" page. open(view, subject, lessonId) switches tab;
                                                       unread() gives the count of new messages; onWork(rows) gets the work.
     SelfLed.dressCards(host, view, rows)              subject icons and progress on the shared subject cards.
     SelfLed.mountRequest(host, { uid, role, student, name, pick })
                                                       ask the Studio Desk for a tutor. role 'student' | 'parent'.
                                                       pick: a subject to tick already.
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
  var CSS = `
.sl{color:var(--ink,#263331);font-family:Quicksand,sans-serif}.sl *{box-sizing:border-box}.sl h2,.sl h3,.sl h4,.sl p{margin:0}
.sl button{font-family:inherit}.sl button:focus-visible,.sl a:focus-visible{outline:3px solid #F5C842;outline-offset:2px}
.sl-btn{height:36px;padding:0 1rem;border:0;border-radius:7px;background:#245F5A;color:#fff;font:800 .84rem Quicksand,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:.5rem;white-space:nowrap;transition:background .15s,transform .15s}
.sl-btn:hover{background:#1b4b47}.sl-btn:active{transform:translateY(1px)}.sl-btn:disabled{opacity:.6}
.sl-btn.gold{background:#F5C842;color:#1d2b12}.sl-btn.gold:hover{background:#ffd75e}.sl-btn.line{background:none;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.45)}.sl-btn.line:hover{background:rgba(255,255,255,.12)}
.sl-btn.soft{background:#E5F2EF;color:#245F5A}.sl-btn.soft:hover{background:#d3e9e4}.sl-btn.sm{height:31px;padding:0 .75rem;font-size:.77rem}
.sl-hi{position:relative;overflow:hidden;background:#245F5A;color:#fff;border-radius:16px;padding:1.7rem 1.8rem;margin-bottom:1.1rem;min-height:196px;display:flex;align-items:center}
.sl-hi:before{content:"";position:absolute;width:380px;height:380px;border-radius:50%;background:#2f7a73;right:-50px;top:-90px}
.sl-hi:after{content:"";position:absolute;width:120px;height:120px;border-radius:50%;border:18px solid rgba(245,200,66,.9);right:330px;bottom:-84px}
.sl-hi img{position:absolute;right:28px;bottom:0;width:auto;height:188px;z-index:1}.sl-hi .t{position:relative;z-index:2;max-width:min(620px,62%)}
.sl-hi small{font-size:.76rem;font-weight:700;color:#a9dcd5}.sl-hi h2{font-size:1.65rem;font-weight:800;line-height:1.2;margin:.2rem 0 .4rem;color:#fff}.sl-hi p{font-size:.92rem;line-height:1.55;color:#d9efeb}
.sl-hi .b{display:flex;flex-wrap:wrap;gap:.55rem;margin-top:1rem}
.sl-stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:.9rem;margin-bottom:1.1rem}
.sl-stat{background:#fff;border:1px solid var(--line,rgba(38,51,49,.1));border-radius:14px;padding:1rem 1.05rem;text-align:left;color:inherit;cursor:pointer;display:block;width:100%;transition:transform .18s,box-shadow .18s}
.sl-stat:hover,.sl-sub-card:hover{transform:translateY(-3px);box-shadow:0 12px 26px rgba(36,95,90,.12)}
.sl-stat .h{display:flex;align-items:center;justify-content:space-between;font-size:.8rem;font-weight:700;color:#5A6E6A}.sl-stat .n{font-size:1.75rem;font-weight:800;line-height:1.15;margin:.35rem 0 .15rem;color:#1b4b47}.sl-stat .d{font-size:.76rem;color:#5A6E6A;font-weight:600}.sl-stat .d.late{color:#b8362a;font-weight:700}
.sl-ic{width:36px;height:36px;flex:none;border-radius:10px;display:grid;place-items:center;font-size:.9rem;background:#E5F2EF;color:#245F5A}
.tn0{background:#E0F3F0!important;color:#1f6f67!important}.tn1{background:#FFF1CC!important;color:#8a6200!important}.tn2{background:#E4EEFB!important;color:#2b5f9e!important}.tn3{background:#FBE7E3!important;color:#a8412f!important}.tn4{background:#ECE8FA!important;color:#5a48a3!important}.tn5{background:#E3F4E4!important;color:#2f7a3b!important}
.sl-two{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:1.1rem;align-items:start;margin-bottom:1.1rem}.sl-two.eq{align-items:stretch}.sl-two .sl-box{margin-bottom:0}
.sl-box{background:#fff;border:1px solid var(--line,rgba(38,51,49,.1));border-radius:14px;padding:1.15rem 1.25rem;margin-bottom:1.1rem;min-width:0}
.sl-box h3{font-size:1.02rem;font-weight:800;color:#1b4b47}.sl-sub{font-size:.82rem;color:#5A6E6A;line-height:1.5}.sl-box>h3+.sl-sub{margin:.15rem 0 .9rem}
.sl-hd{display:flex;align-items:center;justify-content:space-between;gap:.8rem;flex-wrap:wrap;margin-bottom:.9rem}
.sl-chips{display:flex;flex-wrap:wrap;gap:.35rem}.sl-chips button{height:29px;padding:0 .7rem;border-radius:7px;border:1px solid rgba(38,51,49,.14);background:#fff;color:#3c524e;font-size:.76rem;font-weight:700;cursor:pointer}.sl-chips button:hover{border-color:#55BFB3}.sl-chips button[aria-pressed=true]{background:#245F5A;border-color:#245F5A;color:#fff}
.sl-next{display:flex;align-items:center;gap:1rem;background:#F1F9F7;border-radius:12px;padding:1.05rem 1.1rem;margin-bottom:.4rem}.sl-next .sl-ic{width:48px;height:48px;font-size:1.15rem}.sl-next .m{flex:1;min-width:0}.sl-next b{display:block;font-size:1.05rem;line-height:1.3;margin:.1rem 0 .15rem}.sl-next small{font-size:.75rem;font-weight:800;color:#1f6f67}
.sl-row{display:flex;align-items:center;gap:.8rem;width:100%;padding:.68rem .45rem;border:0;border-top:1px solid rgba(38,51,49,.08);background:none;font:inherit;color:inherit;text-align:left;border-radius:0}
button.sl-row{cursor:pointer}button.sl-row:hover{background:#F1F9F7}button.sl-row:hover .go{transform:translateX(3px);color:#245F5A}.sl-row:first-child,h3+.sl-row{border-top:0}
.sl-row .go{color:#9db3ae;font-size:.78rem;transition:transform .15s}.sl-row b{display:block;font-size:.89rem;line-height:1.35}.sl-row .m{flex:1;min-width:0}.sl-row .m>span,.sl-next .m>span{font-size:.78rem;color:#5A6E6A}
.sl .late{color:#b8362a!important;font-weight:700}
.sl-row i.k{width:34px;height:34px;flex:none;border-radius:9px;background:#E5F2EF;color:#245F5A;display:grid;place-items:center;font-size:.9rem}
.sl-week{display:grid;grid-template-columns:repeat(7,1fr);gap:.35rem;margin-bottom:.7rem}.sl-day{text-align:center;border-radius:10px;padding:.45rem 0 .4rem;background:#F1F9F7;font-size:.68rem;font-weight:700;color:#5A6E6A}.sl-day b{display:block;font-size:.98rem;color:#1b4b47;line-height:1.35}.sl-day i{display:block;width:6px;height:6px;border-radius:50%;margin:.15rem auto 0}.sl-day.has i{background:#E8A33D}.sl-day.now{background:#245F5A;color:#c9e8e3}.sl-day.now b{color:#fff}
.sl-date{width:42px;flex:none;border-radius:10px;background:#E5F2EF;text-align:center;padding:.28rem 0 .32rem;color:#245F5A;font-size:.67rem;font-weight:800;line-height:1.15}.sl-date b{font-size:1.05rem!important;line-height:1.1!important}
.sl-subs{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,238px),1fr));gap:.95rem;margin-bottom:1.1rem}
.sl-sub-card{position:relative;background:#fff;border:1px solid var(--line,rgba(38,51,49,.1));border-radius:14px;padding:1.1rem;display:flex;flex-direction:column;transition:transform .18s,box-shadow .18s}
.sl-sub-card .cn{position:absolute;right:0;top:0;width:70px;height:70px;border-radius:0 13px 0 100%;opacity:.55}
.sl-bub{position:absolute;top:-9px;right:-9px;z-index:2;min-width:26px;height:26px;padding:0 .4rem;border-radius:13px;border:2px solid #fff;background:#D93A2B;color:#fff;font:800 .78rem/1 Quicksand,sans-serif;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 8px rgba(217,58,43,.4)}.sl-bub[hidden]{display:none}
.sl-sub-card .top{display:flex;align-items:center;gap:.75rem;position:relative}.sl-sub-card .sl-ic{width:44px;height:44px;font-size:1.1rem;border-radius:12px}.sl-sub-card h4{font-size:1rem;font-weight:800;line-height:1.25}.sl-sub-card .tu{font-size:.76rem;color:#5A6E6A;font-weight:600}
.sl-pr{display:flex;justify-content:space-between;font-size:.77rem;font-weight:700;color:#5A6E6A;margin-top:1rem}.sl-pr b{color:#1b4b47}
.sl-bar{height:7px;border-radius:4px;background:#E5F2EF;overflow:hidden;margin-top:.35rem}.sl-bar i{display:block;height:100%;background:#55BFB3;border-radius:4px;transition:width .9s cubic-bezier(.2,.7,.2,1)}
.sl-trio{display:grid;grid-template-columns:repeat(3,1fr);margin:.9rem 0;border-top:1px solid rgba(38,51,49,.08);border-bottom:1px solid rgba(38,51,49,.08);padding:.6rem 0}.sl-trio div{text-align:center;font-size:.7rem;color:#5A6E6A;font-weight:700}.sl-trio div+div{border-left:1px solid rgba(38,51,49,.08)}.sl-trio b{display:block;font-size:1.05rem;color:#1b4b47;line-height:1.3}
.sl-nx{font-size:.78rem;color:#5A6E6A;line-height:1.45;margin-bottom:.9rem;min-height:2.3em}.sl-nx b{color:var(--ink,#263331)}
.sl-sub-card .ft{display:flex;gap:.5rem;margin-top:auto}.sl-sub-card .ft .sl-btn{flex:1}
.sl-chart{display:grid;grid-template-columns:repeat(14,1fr);gap:6px;height:150px;align-items:end;border-bottom:1px solid rgba(38,51,49,.12)}.sl-col{height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;font-size:.72rem;font-weight:800;color:#1b4b47}.sl-col i{display:block;width:100%;max-width:26px;border-radius:4px 4px 0 0;background:#55BFB3;margin-top:3px}.sl-col.now i{background:#245F5A}
.sl-days{display:grid;grid-template-columns:repeat(14,1fr);gap:6px;margin-top:.35rem;font-size:.68rem;font-weight:700;color:#5A6E6A;text-align:center}.sl-days .now{color:#1b4b47;font-weight:800}
.sl-mark{min-width:52px;text-align:center;font-weight:800;font-size:.86rem;border-radius:8px;padding:.35rem .4rem;background:#E5F2EF;color:#245F5A}.sl-mark.hi{background:#DDF5E8;color:#17693f}.sl-mark.lo{background:#FFF1CC;color:#7a5600}
.sl-fb{display:-webkit-box!important;-webkit-line-clamp:1;-webkit-box-orient:vertical;overflow:hidden}
.sl-links{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.9rem}.sl-link{display:flex;align-items:center;gap:.75rem;padding:.9rem 1rem;background:#fff;border:1px solid var(--line,rgba(38,51,49,.1));border-radius:14px;color:inherit;text-align:left;cursor:pointer}.sl-link:hover{border-color:#55BFB3}.sl-link b{display:block;font-size:.87rem}.sl-link span span{font-size:.75rem;color:#5A6E6A}
.sl-h{display:flex;align-items:baseline;justify-content:space-between;gap:.8rem;margin:1.5rem 0 .8rem}.sl-h h3{font-size:1.12rem;font-weight:800;color:#1b4b47}
.sl-none{text-align:center;padding:1.5rem .8rem;color:#5A6E6A;font-size:.86rem;line-height:1.5}.sl-none i{display:grid;place-items:center;width:46px;height:46px;border-radius:50%;background:#E5F2EF;color:#245F5A;font-size:1.1rem;margin:0 auto .6rem}.sl-none b{display:block;color:#1b4b47;font-size:.94rem}.sl-none .sl-btn{margin-top:.8rem}
.sl-sk{border-radius:14px;background:#e3efec;animation:slsk 1.2s ease-in-out infinite alternate}@keyframes slsk{to{opacity:.5}}
.sl-checks{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:.5rem;margin-bottom:1rem}.sl-checks label{display:flex;align-items:center;gap:.55rem;min-height:42px;padding:0 .8rem;border:1px solid rgba(38,51,49,.16);border-radius:9px;font-size:.86rem;font-weight:700;cursor:pointer}
.sl-checks label:hover{border-color:#55BFB3}.sl-checks label:has(input:checked){background:#E5F2EF;border-color:#55BFB3}.sl-checks input{accent-color:#245F5A;width:16px;height:16px}
.sl textarea{width:100%;padding:.7rem .85rem;border:1px solid rgba(38,51,49,.18);border-radius:9px;font:inherit;font-size:.9rem;background:#fff;color:inherit;margin-bottom:.8rem;resize:vertical}.sl textarea:focus{outline:none;border-color:#55BFB3}
.sl-lab{display:block;font-size:.84rem;font-weight:800;color:#245F5A;margin-bottom:.45rem}
.sl-pill{margin-left:auto;flex:none;font-size:.75rem;font-weight:800;padding:.2rem .55rem;border-radius:5px;background:#FFF3D6;color:#7a5600}.sl-pill.ok{background:#DDF5E8;color:#17693f}.sl-pill.no{background:#FBE3E0;color:#a02c20}
.sl-msg{font-size:.84rem;margin-top:.6rem;color:#b8362a;min-height:1em}.sl-empty{padding:.8rem 0;color:#5A6E6A;font-size:.88rem;line-height:1.5}
@media(max-width:1180px){.sl-stats{grid-template-columns:repeat(3,minmax(0,1fr))}.sl-links{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:1100px){.sl-hi img{height:140px;right:18px}.sl-hi:after{display:none}}
@media(max-width:900px){.sl-two{grid-template-columns:minmax(0,1fr)}}
@media(max-width:640px){.sl-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:.7rem}.sl-stat{padding:.85rem .9rem}.sl-stat:first-child{grid-column:1/-1}.sl-hi{padding:1.2rem 1.2rem 0;display:block}.sl-hi .t{max-width:none}.sl-hi h2{font-size:1.35rem}.sl-hi img{position:relative;right:auto;display:block;margin:.8rem 0 0 auto;height:130px}.sl-hi:before{width:240px;height:240px;top:auto;bottom:-110px;right:-60px}.sl-hi:after{display:block;right:225px}.sl-box{padding:1rem}.sl-next{flex-wrap:wrap}.sl-next .sl-btn{width:100%}.sl-links{gap:.7rem}.sl-link{padding:.8rem;gap:.6rem}.sl-chart,.sl-days{gap:3px}.sl-days span:nth-child(odd){visibility:hidden}}
@media(prefers-reduced-motion:reduce){.sl *{transition:none!important;animation:none!important}}
`;
  function style() {
    if (styled) return; styled = true;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  }

  var LOOK = [[/further|math/, 'fa-square-root-variable', 0], [/physics/, 'fa-atom', 2], [/chem/, 'fa-flask', 1], [/bio|environment/, 'fa-dna', 5], [/english|kiswahili/, 'fa-feather-pointed', 4], [/comput|tech|prompt/, 'fa-laptop-code', 2],
    [/geog/, 'fa-earth-africa', 5], [/hist/, 'fa-landmark', 3], [/business|econ|account/, 'fa-chart-line', 1], [/psych|socio|social/, 'fa-people-group', 4], [/science/, 'fa-microscope', 0], [/art/, 'fa-palette', 3], [/agri/, 'fa-seedling', 5], [/relig/, 'fa-hands-praying', 4]];
  function look(k) { for (var i = 0; i < LOOK.length; i++) if (LOOK[i][0].test(k)) return { icon: LOOK[i][1], tone: 'tn' + LOOK[i][2] }; return { icon: 'fa-book', tone: 'tn0' }; }
  function tile(k) { var l = look(k); return '<span class="sl-ic ' + l.tone + '" aria-hidden="true"><i class="fas ' + l.icon + '"></i></span>'; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function sum(a, f) { return a.filter(f).length; }
  function flat(rows) { return [].concat.apply([], rows.map(function (r) { return r.items; })); }

  /* ---------- the student's work, one row per subject ---------- */
  function fill(row, w) {
    var H = g.WorkUI._h;
    function add(list, o) { (list || []).forEach(function (x) { row.items.push(Object.assign({ x: x }, o)); }); }
    add(w.lessons, { view: 'classroom', icon: 'fa-book-open-reader', what: 'Lesson', kind: 'lesson' });
    add(w.assignments, { view: 'homework', icon: 'fa-pen', what: 'Homework', kind: 'assignment' });
    add(w.exams, { view: 'exams', icon: 'fa-file-pen', what: 'Exam', kind: 'exam' });
    row.items = row.items.filter(function (i) { return i.kind !== 'exam' || H.studentSees(row.student, i.x); });
    row.items.forEach(function (i) {
      var s = i.x.sub, ex = i.kind === 'exam';
      i.key = row.key; i.subject = row.name; i.state = H.workState(i.x, s, i.kind);
      i.done = !!s && ['graded', 'submitted'].indexOf(i.state.k) !== -1;
      i.todo = !i.done && g.WorkUI.isStudentTodo(i.x, ex);
      i.soon = ex && !i.done && !i.todo && H.windowState(i.x).mode === 'not-started';
      /* An exam that is open now is due when its window closes, not on the day it opened. */
      i.due = ex && i.todo ? date(i.x.submissionDeadline) : H.dueOf(i.x, i.kind);
      i.late = i.todo && !!i.due && i.due.getTime() < Date.now() && i.state.k !== 'corrections';
      if (s && s.status === 'Graded' && s.grade != null && s.grade !== '' && !(ex && s.released === false)) {
        var n = Number(s.grade), m = Number(s.maxScore);
        if (isFinite(n) && m > 0) i.mark = Math.max(0, Math.min(100, n / m * 100));
      }
    });
    return row;
  }
  function blank(k, profile, uid) { return { key: k, name: lmzSubjectLabel(k), items: [], student: Object.assign({ id: uid }, profile) }; }
  async function loadAll(uid, profile) {
    var U = g.ClassroomUI.util, year = profile.year != null && profile.year !== '' ? Number(profile.year) : null;
    return Promise.all(lmzSubjectKeys(profile.subjects).map(async function (k) {
      var row = blank(k, profile, uid);
      try {
        var cls = await U.findClassroomCached(k, year, profile.keyStage, U.studentBoardFor(profile, k));
        if (cls) fill(row, await g.WorkUI.loadStudentWork(cls, await U.loadTopicsCached(cls.id), uid, profile));
      } catch (e) { console.warn('self-led plan', k, e); row.items = []; row.failed = true; }
      return row;
    }));
  }
  /* The Homework and Exams tabs load the same work. Use theirs, so the counts stay right without reading twice. */
  function fromTabs(uid, profile) {
    var c = g.__wkStudentCache && g.__wkStudentCache[uid]; if (!c || !c.per) return null;
    var rows = lmzSubjectKeys(profile.subjects).map(function (k) {
      var row = blank(k, profile, uid);
      c.per.forEach(function (p) { if (p.cls.subjectId === k) fill(row, p.w); });
      return row;
    });
    setWork(uid, rows);
    return rows;
  }
  function average(items) { var m = items.filter(function (i) { return i.mark != null; }); return m.length ? Math.round(m.reduce(function (t, i) { return t + i.mark; }, 0) / m.length) : null; }
  function byDue(a, b) { return (a.due ? a.due.getTime() : 9e15) - (b.due ? b.due.getTime() : 9e15); }
  function dueText(i) {
    if (i.state.k === 'corrections') return '<span class="late">' + (i.state.renewed ? 'Open again' : 'Corrections to do') + '</span>';
    if (i.soon) return 'Opens ' + esc(when(i.due));
    if (!i.due) return 'No deadline';
    return i.late ? '<span class="late">Was due ' + esc(when(i.due)) + '</span>' : (i.kind === 'exam' ? 'Open now, closes ' : 'Due ') + esc(when(i.due));
  }
  function none(icon, title, text, btn) { return '<div class="sl-none"><i class="fas ' + icon + '" aria-hidden="true"></i><b>' + title + '</b>' + text + (btn || '') + '</div>'; }

  /* ---------- red bubbles: work sent to the student that they have not opened ----------
     What has been opened is kept in this browser only (localStorage). Work handed in counts as opened;
     work sent back for corrections counts as new again. */
  var live = { uid: '', rows: [], at: 0 };
  function newKey(i) { return i.x.id + (i.state.k === 'corrections' ? ':' + ((date(i.x.sub.renewedAt) || date(i.x.sub.gradedAt) || 0) * 1) : ''); }
  function opened() { try { return JSON.parse(localStorage.getItem('sl-opened-' + live.uid)) || []; } catch (e) { return []; } }
  function markOpened(id) {
    var keys = flat(live.rows).filter(function (i) { return i.x.id === id; }).map(newKey), had = opened();
    keys = keys.filter(function (k) { return had.indexOf(k) === -1; });
    if (!keys.length) return;
    try { localStorage.setItem('sl-opened-' + live.uid, JSON.stringify(had.concat(keys).slice(-3000))); } catch (e) { /* storage is off: the bubble stays */ }
    paintBubbles();
  }
  function inView(i, view) { return !view || (view === 'homework' ? i.view !== 'exams' : i.view === view); }
  function bubble(key, view) { return '<span class="sl-bub" data-bub="' + esc(key) + '" data-in="' + (view || '') + '" hidden></span>'; }
  function paintBubbles() {
    var had = opened();
    document.querySelectorAll('[data-bub]').forEach(function (b) {
      var row = live.rows.filter(function (r) { return r.key === b.dataset.bub; })[0];
      var n = row ? sum(row.items, function (i) { return inView(i, b.dataset.in) && (i.todo || i.soon || i.state.k === 'paper') && had.indexOf(newKey(i)) === -1; }) : 0;
      var t = n > 99 ? '99+' : String(n);
      if (b.textContent !== t) { b.textContent = t; b.title = plural(n, 'piece') + ' of work not opened yet'; b.setAttribute('aria-label', b.title); }
      if (b.hidden !== !n) b.hidden = !n;
    });
  }
  function setWork(uid, rows) { live = { uid: uid, rows: rows, at: Date.now() }; paintBubbles(); }
  /* The tabs open work themselves, so listen for the press on a lesson, homework or exam. */
  function onOpen(e) {
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    var el = live.uid && e.target.closest && e.target.closest('[data-a="lesson"][data-id],[data-a="work-open"][data-id],[data-a="wk-open"][data-id]');
    if (el) markOpened(el.dataset.id);
  }
  document.addEventListener('click', onOpen, true); document.addEventListener('keydown', onOpen, true);
  g.addEventListener('storage', paintBubbles);

  /* Open one piece of work where it lives. changed() runs after the student hands something in. */
  function openItem(i, o, changed) {
    if (i.kind === 'lesson') o.open('classroom', i.key, i.done ? '' : i.x.id);
    else if (i.soon) o.open('exams', i.key);
    else { markOpened(i.x.id); g.WorkUI.openStudentItem({ kind: i.kind, cid: i.x.cid, tid: i.x.tid, id: i.x.id, onChange: changed }); }
  }

  /* ---------- My Plan ---------- */
  function skeleton() {
    function s(h) { return '<div class="sl-sk" style="height:' + h + 'px"></div>'; }
    return '<div class="sl" aria-busy="true"><div style="margin-bottom:1.1rem">' + s(196) + '</div><div class="sl-stats">' + s(118) + s(118) + s(118) + s(118) + s(118) + '</div><div class="sl-two">' + s(380) + s(380) + '</div></div>';
  }
  async function mountHome(host, o) {
    style();
    if (!host.firstChild) host.innerHTML = skeleton();
    var rows = await loadAll(o.uid, o.profile);
    if (o.onWork) o.onWork(rows);
    var all = flat(rows), p = o.profile, now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    function dayNo(d) { return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - today) / 864e5); }
    var todo = all.filter(function (i) { return i.todo; }).sort(byDue), done = all.filter(function (i) { return i.done; });
    var total = todo.length + done.length, late = sum(todo, function (i) { return i.late; }), avg = average(all);
    var ahead = all.filter(function (i) { return (i.todo || i.soon) && i.due && dayNo(i.due) >= 0 && !i.late; }).sort(byDue), week = ahead.filter(function (i) { return dayNo(i.due) < 7; });
    var marked = all.filter(function (i) { return i.mark != null; }).sort(function (a, b) { return (date(b.x.sub.gradedAt) || date(b.x.sub.submittedAt) || 0) - (date(a.x.sub.gradedAt) || date(a.x.sub.submittedAt) || 0); });
    var failed = rows.filter(function (r) { return r.failed; }), hr = now.getHours(), first = String(p.name || '').split(' ')[0] || 'there', tut = p.subjectTutors || {}, unread = o.unread ? o.unread() : 0;
    function ref(i) { return ' data-i="' + all.indexOf(i) + '"'; }

    function stat(v, label, icon, tone, n, d, isLate, x) { return '<button type="button" class="sl-stat" data-v="' + v + '"><span class="h">' + label + '<span class="sl-ic ' + tone + '" aria-hidden="true"><i class="fas ' + icon + '"></i></span></span><div class="n"' + (x || '') + '>' + n + '</div><div class="d' + (isLate ? ' late' : '') + '">' + d + '</div></button>'; }
    var hi = '<section class="sl-hi"><div class="t"><small>' + esc(now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })) + '</small><h2>Good ' + (hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening') + ', ' + esc(first) + '</h2><p>' +
      (failed.length ? 'Some of your work could not be loaded. Check your connection and refresh the page.' : !total ? (rows.length ? 'Your first lessons will appear here as soon as the Studio Desk sends them.' : 'Welcome to Paisley Studio. The Studio Desk is setting up your subjects.')
        : todo.length ? 'You have ' + plural(todo.length, 'thing') + ' to do' + (late ? ', and ' + late + (late === 1 ? ' is' : ' are') + ' late' : '') + '. Go at your own pace, one at a time.' : 'Everything sent to you is done. Well done.') +
      '</p><div class="b">' + (todo.length ? '<button type="button" class="sl-btn gold"' + ref(todo[0]) + '><i class="fas fa-play" aria-hidden="true"></i> Start next</button>' : '') +
      '<button type="button" class="sl-btn line" data-v="tutor"><i class="fas fa-user-plus" aria-hidden="true"></i> Ask for a tutor</button></div></div><img src="/img/app/friends.webp" alt="" width="274" height="188"></section>';
    var stats = '<div class="sl-stats">' +
      stat(todo.length ? todo[0].view : 'classroom', 'To do', 'fa-list-check', 'tn0', todo.length, late ? late + ' late' : todo.length ? 'Nothing late' : 'All clear', !!late) +
      stat('homework', 'Due this week', 'fa-calendar-day', 'tn1', week.length, week.length ? 'First: ' + esc(when(week[0].due)) : 'Nothing due') +
      stat('classroom', 'Finished', 'fa-circle-check', 'tn5', done.length, total ? 'of ' + total + ' sent (' + Math.round(done.length / total * 100) + '%)' : 'Nothing sent yet') +
      stat('exams', 'Average mark', 'fa-star', 'tn4', avg == null ? '–' : avg + '%', avg == null ? 'No marks yet' : 'from ' + plural(marked.length, 'marked piece')) +
      stat('messages', 'New messages', 'fa-comments', 'tn2', unread, 'From your tutors', false, ' data-unread') + '</div>';

    var strip = '', d, k;
    for (k = 0; k < 7; k++) { d = new Date(today); d.setDate(d.getDate() + k); var c = sum(ahead, function (i) { return dayNo(i.due) === k; }); strip += '<div class="sl-day' + (k ? '' : ' now') + (c ? ' has' : '') + '" title="' + (c ? plural(c, 'thing') + ' due' : 'Nothing due') + '">' + d.toLocaleDateString('en-GB', { weekday: 'short' }) + '<b>' + d.getDate() + '</b><i></i></div>'; }
    var coming = '<section class="sl-box"><div class="sl-hd"><h3>Coming up</h3></div><div class="sl-week">' + strip + '</div><div>' + (ahead.length ? ahead.slice(0, 6).map(function (i) {
      return '<button type="button" class="sl-row"' + ref(i) + '><span class="sl-date"><b>' + i.due.getDate() + '</b>' + i.due.toLocaleDateString('en-GB', { month: 'short' }) + '</span><span class="m"><b>' + esc(i.x.title || i.what) + '</b><span>' + esc(i.subject) + ' · ' + (i.soon ? 'Exam opens' : i.what + ' due') + [' today', ' tomorrow'].concat('')[Math.min(2, dayNo(i.due))] + '</span></span></button>';
    }).join('') : none('fa-mug-hot', 'No deadlines ahead', 'Dates for homework and exams show here.')) + '</div></section>';

    var subs = rows.map(function (r) {
      var l = look(r.key), dn = sum(r.items, function (i) { return i.done; }), td = r.items.filter(function (i) { return i.todo; }).sort(byDue), n = dn + td.length, a = average(r.items), t = tut[r.key];
      function left(v) { return sum(td, function (i) { return i.view === v; }); }
      return '<article class="sl-sub-card">' + bubble(r.key) + '<span class="cn ' + l.tone + '"></span><div class="top">' + tile(r.key) + '<div><h4>' + esc(r.name) + '</h4><div class="tu">' + (t && t.tutorId ? 'Tutor: ' + esc(t.tutorName || 'assigned') : 'Learning on your own') + '</div></div></div>' +
        '<div class="sl-pr"><span>' + (r.failed ? 'Could not load' : n ? dn + ' of ' + n + ' done' : 'Nothing sent yet') + '</span><b>' + (a == null ? 'No marks yet' : 'Average ' + a + '%') + '</b></div><div class="sl-bar"><i style="width:' + (n ? Math.round(dn / n * 100) : 0) + '%"></i></div>' +
        '<div class="sl-trio"><div><b>' + left('classroom') + '</b>Lessons</div><div><b>' + left('homework') + '</b>Homework</div><div><b>' + (left('exams') + sum(r.items, function (i) { return i.soon; })) + '</b>Exams ahead</div></div>' +
        '<div class="sl-nx">' + (td.length ? 'Next: <b>' + esc(td[0].x.title || td[0].what) + '</b><br>' + dueText(td[0]) : n ? 'You are up to date here.' : 'Your first lesson will show here.') + '</div>' +
        '<div class="ft"><button type="button" class="sl-btn sm" data-s="' + esc(r.key) + '">Open subject</button>' + (t && t.tutorId ? '<button type="button" class="sl-btn sm soft" data-v="messages">Message tutor</button>' : '<button type="button" class="sl-btn sm soft" data-ask="' + esc(r.key) + '">Get a tutor</button>') + '</div></article>';
    }).join('');

    var days = []; for (k = 13; k >= 0; k--) { d = new Date(today); d.setDate(d.getDate() - k); days.push({ d: d, n: 0 }); }
    done.forEach(function (i) { var s = date(i.x.sub.submittedAt), at = s ? 13 + dayNo(s) : -1; if (at >= 0 && at < 14) days[at].n++; });
    var top = Math.max.apply(null, days.map(function (x) { return x.n; })), handed = days.reduce(function (t, x) { return t + x.n; }, 0);
    var chart = '<section class="sl-box"><div class="sl-hd"><div><h3>Work handed in</h3><p class="sl-sub">Last 14 days: ' + plural(handed, 'piece') + '</p></div></div>' + (handed ? '<div class="sl-chart" role="img" aria-label="' + plural(handed, 'piece') + ' of work handed in over the last 14 days">' + days.map(function (x, n) {
      return '<div class="sl-col' + (n === 13 ? ' now' : '') + '" title="' + esc(when(x.d)) + ': ' + x.n + '">' + (x.n || '') + '<i style="height:' + (x.n ? Math.round(x.n / top * 120) : 0) + 'px"></i></div>';
    }).join('') + '</div><div class="sl-days" aria-hidden="true">' + days.map(function (x, n) { return '<span' + (n === 13 ? ' class="now"' : '') + '>' + x.d.getDate() + '</span>'; }).join('') + '</div>' : none('fa-chart-column', 'Nothing handed in yet', 'Each piece you hand in adds to this chart.')) + '</section>';
    var marks = '<section class="sl-box"><div class="sl-hd"><h3>Latest marks</h3></div><div>' + (marked.length ? marked.slice(0, 4).map(function (i) {
      return '<button type="button" class="sl-row"' + ref(i) + '><span class="sl-mark ' + (i.mark >= 70 ? 'hi' : i.mark < 50 ? 'lo' : '') + '">' + Math.round(i.mark) + '%</span><span class="m"><b>' + esc(i.x.title || i.what) + '</b><span class="sl-fb">' + esc(i.subject) + (i.x.sub.feedback ? ' · ' + esc(i.x.sub.feedback) : '') + '</span></span><i class="fas fa-chevron-right go" aria-hidden="true"></i></button>';
    }).join('') : none('fa-star', 'No marks yet', 'Scores and feedback show here once your work is marked.')) + '</div></section>';
    function link(v, icon, tone, t, s) { return '<button type="button" class="sl-link" data-v="' + v + '"><span class="sl-ic ' + tone + '" aria-hidden="true"><i class="fas ' + icon + '"></i></span><span><b>' + t + '</b><span>' + s + '</span></span></button>'; }

    host.innerHTML = '<div class="sl">' + hi + stats + '<div class="sl-two"><section class="sl-box"><div class="sl-hd"><h3>Up next</h3><div class="sl-chips" data-chips></div></div><div data-next></div></section>' + coming + '</div>' +
      '<div class="sl-h"><h3>My subjects</h3><span class="sl-sub">' + (rows.length ? plural(rows.length, 'subject') : '') + '</span></div>' + (rows.length ? '<div class="sl-subs">' + subs + '</div>' : '<section class="sl-box">' + none('fa-shapes', 'No subjects yet', 'The Studio Desk adds your subjects. Write to us if you are still waiting.', '<br><button type="button" class="sl-btn sm" data-v="tickets">Contact support</button>') + '</section>') +
      '<div class="sl-two eq">' + chart + marks + '</div><div class="sl-links">' + link('exams', 'fa-award', 'tn1', 'Report cards', 'And exam results') + link('timetable', 'fa-calendar-week', 'tn0', 'My timetable', 'Plan your study week') + link('tickets', 'fa-headset', 'tn3', 'Support', 'Ask the Studio Desk') + link('profile', 'fa-id-card', 'tn2', 'My profile', 'Your details') + '</div></div>';

    var pick = '', chips = host.querySelector('[data-chips]'), next = host.querySelector('[data-next]');
    function drawNext() {
      var list = todo.filter(function (i) { return !pick || i.view === pick; }), f = list[0];
      chips.innerHTML = todo.length ? [['', 'All'], ['classroom', 'Lessons'], ['homework', 'Homework'], ['exams', 'Exams']].map(function (c) { return '<button type="button" data-p="' + c[0] + '" aria-pressed="' + (pick === c[0]) + '">' + c[1] + ' ' + (c[0] ? sum(todo, function (i) { return i.view === c[0]; }) : todo.length) + '</button>'; }).join('') : '';
      next.innerHTML = !f ? (todo.length ? none('fa-circle-check', 'Nothing here', 'You are up to date with these.') : total ? none('fa-circle-check', 'All done', 'New work will show here when it is sent.') : none('fa-paper-plane', 'Nothing sent yet', 'Lessons, homework and exams will show here.')) :
        '<div class="sl-next">' + tile(f.key) + '<div class="m"><small>' + esc(f.subject) + ' · ' + f.what + '</small><b>' + esc(f.x.title || f.what) + '</b><span>' + (f.x.topicTitle ? esc(f.x.topicTitle) + ' · ' : '') + dueText(f) + '</span></div><button type="button" class="sl-btn"' + ref(f) + '>' + (f.state.k === 'corrections' ? 'Fix it' : f.kind === 'lesson' ? 'Start lesson' : f.kind === 'exam' ? 'Open exam' : 'Open homework') + '</button></div>' +
        list.slice(1, 6).map(function (i) { return '<button type="button" class="sl-row"' + ref(i) + '>' + tile(i.key) + '<span class="m"><b>' + esc(i.x.title || i.what) + '</b><span>' + esc(i.subject) + ' · ' + i.what + ' · ' + dueText(i) + '</span></span><i class="fas fa-chevron-right go" aria-hidden="true"></i></button>'; }).join('') +
        (list.length > 6 ? '<div class="sl-empty" style="padding:.7rem .45rem 0">And ' + (list.length - 6) + ' more. Open a subject below to see everything.</div>' : '');
    }
    drawNext(); setWork(o.uid, rows);
    host.onclick = function (e) {
      var b = e.target.closest('button'); if (!b || !host.contains(b)) return;
      var a = b.dataset;
      if (a.p != null) { pick = a.p; drawNext(); var on = chips.querySelector('[aria-pressed=true]'); if (on) on.focus(); }
      else if (a.i) {
        openItem(all[a.i], o, function () { mountHome(host, o); });
      }
      else if (a.s) o.open('classroom', a.s); else if (a.ask) o.open('tutor', a.ask); else if (a.v) o.open(a.v);
    };
  }

  /* Subject cards in the Classroom, Homework and Exams tabs: the subject's own icon and how much is left.
     Those tabs redraw themselves, so watch the host and dress new cards as they come. */
  function dressCards(host, view, rowsNow) {
    style();
    function paint() {
      var rows = rowsNow() || [], tip = host.querySelector('.cr-bar .cr-sub');
      if (tip && /red bubble/.test(tip.textContent)) tip.textContent = 'Pick a subject to see what is waiting and what is done.';
      host.querySelectorAll('.cr-card[data-s],.cr-card[data-c]').forEach(function (c) {
        var k = c.dataset.s || c.dataset.c, l = look(k), ic = c.querySelector('.ic'), r = rows.filter(function (x) { return x.key === k; })[0];
        if (ic && !c.dataset.sl) { c.dataset.sl = '1'; ic.classList.add(l.tone); ic.innerHTML = '<i class="fas ' + l.icon + '"></i>'; c.insertAdjacentHTML('beforeend', bubble(k, view)); }
        if (!r || r.failed || c.querySelector('.sl-ci')) return;
        var its = r.items.filter(function (i) { return inView(i, view); }), d = sum(its, function (i) { return i.done; }), t = sum(its, function (i) { return i.todo; }), s = sum(its, function (i) { return i.soon; });
        c.insertAdjacentHTML('beforeend', '<div class="sl-ci"><div class="sl-pr"><span>' + (d + t ? d + ' of ' + (d + t) + ' done' : s ? plural(s, 'exam') + ' coming up' : 'Nothing sent yet') + '</span>' + (t ? '<b>' + t + ' to do</b>' : '') + '</div><div class="sl-bar"><i style="width:' + (d + t ? Math.round(d / (d + t) * 100) : 0) + '%"></i></div></div>');
      });
      paintBubbles();
    }
    if (host._slDress) host._slDress.disconnect();
    (host._slDress = new MutationObserver(paint)).observe(host, { childList: true, subtree: true });
    paint();
  }

  /* ---------- ask for a tutor ---------- */
  function mountRequest(host, o) {
    style();
    var s = o.student, mine = o.role !== 'parent', subjects = lmzSubjectKeys(s.subjects), child = String(s.name || 'your child').split(' ')[0];
    var tutors = {}, m = s.subjectTutors || {};
    Object.keys(m).forEach(function (k) { if (m[k] && m[k].tutorId) (tutors[m[k].tutorName || 'Tutor'] = tutors[m[k].tutorName || 'Tutor'] || []).push(lmzSubjectLabel(k)); });
    var names = Object.keys(tutors);
    host.innerHTML = '<div class="sl"><div class="sl-two"><div class="sl-box"><h3>Ask for a tutor</h3><p class="sl-sub">' + (mine ? 'You learn on your own, and that is fine. If a subject gets hard, ask for a tutor and the Studio Desk will find you one.' : esc(child) + ' learns on their own. If a subject gets hard, ask for a tutor here and the Studio Desk will find one.') + '</p><div data-form></div></div>' +
      '<div><div class="sl-box" style="margin-bottom:1.1rem"><h3>' + (mine ? 'My tutors' : esc(child) + '’s tutors') + '</h3>' + (names.length ? names.map(function (n) {
        return '<div class="sl-row"><i class="k fas fa-chalkboard-user" aria-hidden="true"></i><div class="m"><b>' + esc(n) + '</b><span>' + esc(tutors[n].join(', ')) + '</span></div></div>';
      }).join('') : none('fa-chalkboard-user', 'No tutor yet', 'Tutors show here once the Studio Desk assigns them.')) + '</div>' +
      '<div class="sl-box"><h3>Requests</h3><div data-list><div class="sl-empty">Loading…</div></div></div></div></div></div>';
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
      }).join(''); else if (!/Could not/.test(list.textContent)) list.innerHTML = none('fa-inbox', 'No requests yet', 'Your requests and the answers show here.');
      if (rows.some(function (r) { return r.status === 'Pending'; })) { form.innerHTML = none('fa-hourglass-half', 'Your request is with the Studio Desk', 'You will get a notification when they answer.'); return; }
      form.innerHTML = '<span class="sl-lab">Which subjects?</span><div class="sl-checks">' + (subjects.length ? subjects.map(function (k) { return '<label><input type="checkbox" value="' + esc(k) + '"' + (o.pick === k ? ' checked' : '') + '> ' + esc(lmzSubjectLabel(k)) + '</label>'; }).join('') : '<span class="sl-empty">No subjects yet.</span>') + '</div>' +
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

  /* Shared with timetable.js. */
  var shared = { esc: esc, date: date, look: look, plural: plural, none: none, style: style, loadAll: loadAll, setWork: setWork, openItem: openItem, live: function () { return live; } };
  g.SelfLed = { _h: shared, mountHome: mountHome, dressCards: dressCards, fromTabs: fromTabs, average: average, tile: function (k) { style(); return tile(k); }, mountRequest: mountRequest };
})(window);
