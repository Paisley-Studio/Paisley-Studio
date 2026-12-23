/* Demo: the guided story. Real demo portals side by side; each scene does one real thing in the
   demo school and every portal it reaches changes by itself. Needs demo-core, demo-live, demo-ui. */
(function () {
  'use strict';
  var D = PZDemo, U = DemoUI, L = PZLive, esc = U.esc, $ = function (i) { return document.getElementById(i); };
  if (!D.guard()) return;
  var d = D.get(), f = d.featured, stu = d.people[f.student], tut = d.people[f.tutor], par = d.people[f.parent], adm = d.people[f.admin];
  /* The four featured people are the ones on stage, whoever was signed in before. */
  ['admin', 'tutor', 'student', 'parent'].forEach(function (p) { D.quick(p, f[p]); });
  localStorage.setItem('pzdemo:child:' + par.id, stu.id);
  L.pulse.hold(); setInterval(L.pulse.hold, 5000);
  $('nm').textContent = d.school.name;
  var DEV = { admin: { cap: 'School office', icon: 'fa-user-shield' }, tutor: { cap: tut.name + ', tutor', icon: 'fa-chalkboard-user' }, student: { cap: stu.first + ', student', icon: 'fa-user-graduate', phone: 1 }, parent: { cap: par.name + ', parent', icon: 'fa-people-roof', phone: 1 } };
  var M = {}, cid = 'c_maths_' + stu.year, cl = D.cls(cid), ran = {}, at = 0, auto = false, busy = false, run = 0;
  function brk() { return L.brief().filter(function (x) { return x.sid && x.act === 'message'; })[0]; }

  var SCENES = [
    { h: 'One press, and the whole class has its homework.', was: 'Usually: written on the board, copied wrongly, and forgotten in the bag.', p: function () { return 'The office posts Mathematics homework to ' + D.yearLabel(stu.year) + '. Watch both phones.'; },
      show: { admin: 'classes', student: 'overview', parent: 'overview' }, act: function () { M.w = D.postWork(adm.id, { classId: cid, kind: 'homework', title: 'Homework: Circle theorems', topic: 'Circle theorems', brief: 'Answer all six questions. Show every step.', dueAt: Date.now() + 2 * D.DAY, outOf: 20, papers: ['Circle theorems worksheet'] }).id; } },
    { h: 'The work comes back without a single sheet of paper.', was: 'Usually: “I did it, but I left it at home.”', p: function () { return stu.first + ' hands it in from a phone. ' + tut.name + ' has it to mark, with the time it arrived.'; },
      show: { student: 'work', tutor: 'marking' }, act: function () { D.handIn(stu.id, M.w, { text: 'All six done. I found question 5 hard.', file: stu.first + ' - circle theorems.pdf' }); } },
    { h: 'Marked tonight. Seen at home tonight.', was: 'Usually: parents first hear how it went on report day.', p: function () { return tut.name + ' gives 17 out of 20 with a comment. The mark goes to ' + stu.first + ' and ' + par.name + ' together.'; },
      show: { tutor: 'marking', student: 'overview', parent: 'overview' }, act: function () { D.gradeWork(tut.id, M.w, stu.id, 17, 'Excellent reasoning. In question 5, remember the angle at the centre is twice the angle at the edge.'); } },
    { h: 'And the parent answers.', was: 'Usually: nobody knows whether the letter was ever opened.', p: function () { return par.name + ' opens the work, and writes back. The school can see who is following and who is not.'; },
      show: { parent: 'diary', tutor: 'diary', admin: 'diary' }, act: function () { D.markSeen(par.id, stu.id, M.w, 'button'); D.comment(par.id, stu.id, M.w, 'Thank you. We went through question 5 together this evening.'); } },
    { h: 'Missing from a lesson? Home knows before it ends.', was: 'Usually: discovered at the end of the week, if at all.', p: function () { return 'The tutor submits the register with ' + stu.first + ' absent.'; },
      show: { tutor: 'attendance', parent: 'attendance' }, act: function () {
        var ls = D.lessonsOn(D.schoolDay(), function (c) { return c.year === stu.year; }), l = ls.filter(function (x) { return x.cls.tutorId === tut.id; })[0] || ls[0]; if (!l) return;
        var ros = D.get().years[stu.year].roster; D.saveRegister(l.cls.tutorId, l, ros.map(function (id) { return id === stu.id ? 'A' : 'P'; }).join(''), true);
      } },
    { h: 'An online test that notices when someone looks away.', was: 'Usually: online tests run on trust.', p: function () { return 'The class is writing. ' + stu.first + ' leaves the test for nine seconds. The school sees it as it happens, and decides what it means.'; },
      show: { admin: 'live', student: 'test' }, act: function () { L.quiz.open(adm.id); L.quiz.begin(stu.id); [1, 2, 1].forEach(function (k, i) { L.quiz.answer(stu.id, i, k); }); Object.keys(D.get().quiz.tries).forEach(function (id, i) { if (id !== stu.id) for (var q = 0; q < i % 5 + 1; q++) L.quiz.answer(id, q, L.quiz.QS[q].k); }); }, then: function () { L.quiz.left(stu.id, 9); } },
    { h: 'It tells you who is slipping, while there is still time.', was: 'Usually: noticed when the term’s results come out.', p: function () { var b = M.b = M.b || brk(); return b ? D.person(b.sid).name + '’s marks, attendance and missing work are read together. The message home is already drafted; you press send.' : 'Marks, attendance and missing work are read together, and the message home is drafted for you.'; },
      show: { admin: 'brief' }, act: function () { }, then: function () { var b = M.b; if (b) { var t = L.draft(b); L.message(adm.id, b, t); say('fa-paper-plane', 'Sent: “' + t.split('\n\n')[1].slice(0, 150) + '…”'); } } },
    { h: 'Report cards, finished before the holiday starts.', was: 'Usually: a week of evenings, a calculator and a printer.', p: function () { return 'Every mark is already here, so every card is already written. One press sends the whole of ' + D.yearLabel(stu.year) + ' home.'; },
      show: { admin: 'reports', parent: 'results', student: 'results' }, act: function () { M.n = L.reports.publish(adm.id, stu.year, ''); } }
  ];

  /* ---------- the stage ---------- */
  var stage = $('stage'), el = {};
  Object.keys(DEV).forEach(function (k) {
    var v = document.createElement('div'); v.className = 'dev off' + (DEV[k].phone ? ' phone' : '');
    v.innerHTML = '<div class="cap"><i class="fas ' + DEV[k].icon + '"></i><span></span></div><iframe title="' + esc(DEV[k].cap) + '" src="/demo/' + k + '"></iframe>';
    v.querySelector('span').textContent = DEV[k].cap; stage.appendChild(v); el[k] = v;
  });
  var end = document.createElement('div'); end.className = 'end';
  end.innerHTML = '<h2></h2><p>None of that was a video. Every portal you saw works: open any of them and try it yourself, or see what it would change at your school.</p><div class="row"><a class="btn gold" href="/demo/next">See what changes for us</a><a class="btn ghost" href="/demo/admin">Explore on your own</a></div>';
  end.querySelector('h2').textContent = 'That was one day at ' + d.school.name + '.'; stage.appendChild(end);
  function layout() {
    var sc = SCENES[at], keys = sc ? Object.keys(sc.show) : [], W = stage.clientWidth, H = stage.clientHeight, narrow = W < 700, gap = 16;
    if (narrow && keys.length) keys = [keys[keys.length - 1]];
    var ph = keys.filter(function (k) { return DEV[k].phone; }), lap = keys.filter(function (k) { return !DEV[k].phone; });
    var pw = ph.length ? Math.min(narrow ? W : 300, Math.max(210, (W - (lap.length ? 420 : 0)) / ph.length - gap)) : 0, x = 0;
    Object.keys(el).forEach(function (k) { el[k].classList.toggle('off', keys.indexOf(k) === -1); });
    function put(k, x, y, w, h, design) { var v = el[k], fr = v.querySelector('iframe'), b = DEV[k].phone ? 12 : 4, s = (w - b) / design; v.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px'; fr.style.width = design + 'px'; fr.style.height = (h - b - 30) / s + 'px'; fr.style.transform = 'scale(' + s + ')'; }
    if (lap.length) { var lw = W - ph.length * (pw + gap), lh = Math.min((H - (lap.length - 1) * gap) / lap.length, ph.length ? lw * 1.12 : H), top = (H - lh * lap.length - gap * (lap.length - 1)) / 2; lap.forEach(function (k, i) { put(k, 0, top + i * (lh + gap), lw, lh, narrow ? 420 : Math.max(850, Math.min(lw * 1.25, 1150))); }); x = lw + gap; } else x = Math.max(0, (W - ph.length * (pw + gap) + gap) / 2);
    ph.forEach(function (k) { var h = Math.min(H, pw * 2.05); put(k, x, (H - h) / 2, pw, h, 390); x += pw + gap; });
  }
  window.addEventListener('resize', layout);
  function point(sc) { Object.keys(sc.show).forEach(function (k) { try { var w = el[k].querySelector('iframe').contentWindow; if (w.location.hash !== '#' + sc.show[k]) w.location.hash = sc.show[k]; } catch (e) { } }); }

  /* ---------- a scene ---------- */
  function wait(ms) { var me = run; return new Promise(function (ok, no) { setTimeout(function () { me === run ? ok() : no('moved on'); }, ms); }); }
  function did(fn, quiet) {
    var seq = D.get().seq; fn();
    var fresh = D.get().notes.filter(function (n) { return parseInt(n.id.slice(1), 36) > seq; }); if (quiet) return;
    var by = {}, people = {}; fresh.forEach(function (n) { if (!people[n.to]) { people[n.to] = 1; var r = D.person(n.to).role; by[r] = (by[r] || 0) + 1; } });
    [['student', 'student'], ['parent', 'parent'], ['tutor', 'tutor'], ['admin', 'person in the office', 'people in the office']].forEach(function (r) { if (by[r[0]]) say(DEV[r[0]].icon, 'Reached ' + L.plural(by[r[0]], r[1], r[2])); });
    var on = SCENES[at] ? SCENES[at].show : {};
    Object.keys(DEV).forEach(function (k) {
      var n = fresh.filter(function (x) { return x.to === f[k]; }).pop(); if (!n || !on[k]) return;
      var v = el[k], p = document.createElement('div'); p.className = 'ping'; p.innerHTML = '<b>' + esc(n.title) + '</b>' + esc(n.body);
      v.appendChild(p); v.classList.add('hit'); setTimeout(function () { p.remove(); v.classList.remove('hit'); }, 5500);
    });
  }
  function say(icon, t) { var li = document.createElement('li'); li.innerHTML = '<i class="fas ' + icon + '"></i><span>' + esc(t) + '</span>'; $('log').appendChild(li); }
  /* A scene builds on the ones before it, so skipping ahead first does what was skipped, silently. */
  function catchUp(n) { for (var i = 0; i < n; i++) if (!ran[i]) { ran[i] = 1; SCENES[i].p(); did(SCENES[i].act, true); if (SCENES[i].then) did(SCENES[i].then, true); } }
  function show(n) {
    run++; at = Math.max(0, Math.min(SCENES.length, n)); var sc = SCENES[at], me = run;
    $('log').innerHTML = ''; end.classList.toggle('on', !sc); $('back').disabled = at === 0; $('next').style.display = sc ? '' : 'none';
    $('bars').innerHTML = SCENES.map(function (s, i) { return '<button type="button" data-i="' + i + '" class="' + (i <= at ? 'on' : '') + '" aria-label="Scene ' + (i + 1) + ': ' + esc(s.h) + '"></button>'; }).join('');
    catchUp(at);
    if (!sc) { layout(); $('say').innerHTML = '<h1>Now it is your turn.</h1><p>The demo school stays open in this browser for ' + esc(U.leftText()) + '. Sign in as anyone and carry on from here.</p>'; setAuto(false); return; }
    $('say').innerHTML = '<h1>' + esc(sc.h) + '</h1><p>' + esc(sc.p()) + '</p><p class="was">' + esc(sc.was) + '</p>';
    $('next').textContent = at === SCENES.length - 1 ? 'Finish' : 'Next';
    layout(); point(sc);
    if (ran[at]) { if (auto) wait(5000).then(function () { show(at + 1); }, function () { }); return; }
    wait(2200).then(function () { ran[at] = 1; did(sc.act); return wait(sc.then ? 3000 : 0); }).then(function () { if (sc.then) did(sc.then); return wait(7500); }).then(function () { if (auto && me === run) show(at + 1); }, function (e) {
      /* Left mid-scene: finish the part that had not happened yet, quietly. */
      if (e !== 'moved on') console.error(e);
    });
  }
  function setAuto(v) { auto = v; $('auto').innerHTML = '<i class="fas ' + (v ? 'fa-pause' : 'fa-play') + '"></i>' + (v ? 'Pause' : 'Play by itself'); $('auto').setAttribute('aria-pressed', v); }
  $('auto').onclick = function () { setAuto(!auto); if (auto) show(ran[at] ? at + 1 : at); };
  $('next').onclick = function () { show(at + 1); }; $('back').onclick = function () { setAuto(false); show(at - 1); };
  $('bars').onclick = function (e) { var b = e.target.closest('[data-i]'); if (b) show(+b.dataset.i); };
  document.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') show(at + 1); if (e.key === 'ArrowLeft') show(at - 1); });
  var left = 4, begun = false; function begin() { if (!begun) { begun = true; layout(); show(0); if (/auto=1/.test(location.search)) setAuto(true); } }
  Object.keys(el).forEach(function (k) { el[k].querySelector('iframe').addEventListener('load', function () { if (--left <= 0) begin(); }, { once: true }); });
  layout(); setTimeout(begin, 6000);
})();
