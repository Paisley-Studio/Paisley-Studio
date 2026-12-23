/* =========================================================
   Paisley Studio demo school: what makes it feel alive.
   -----------------------------------------------------------
   PZLive.pulse     the school working by itself (hand-ins, marking, registers, parents reading)
   PZLive.brief()   who needs attention today, and why, worked out from the demo's own records
   PZLive.reports   report cards: worked out, published, made into a PDF
   PZLive.quiz      a short online test that really notices when the student leaves the window
   Everything reads and writes the same store as demo-core.js, so nothing leaves the browser.
========================================================= */
var PZLive = (function () {
  'use strict';
  var D = PZDemo, I = D._internals, DAY = D.DAY;
  function avg(l) { return l.length ? Math.round(l.reduce(function (a, b) { return a + b; }, 0) / l.length) : null; }
  function plural(n, a, b) { return n + ' ' + (n === 1 ? a : b || a + 's'); }
  function featured() { var f = D.get().featured, m = {}; Object.keys(f).forEach(function (k) { m[f[k]] = 1; }); return m; }

  /* ---------- the brief ---------- */
  function marksOf(sid) {
    return D.studentWork(sid).map(function (w) { var s = D.sub(w.id, sid); return s && s.status === 'graded' ? { at: w.setAt, p: D.pct(w, s) } : null; }).filter(Boolean).sort(function (a, b) { return a.at - b.at; });
  }
  function student(sid) {
    var s = D.person(sid), m = marksOf(sid), cut = Date.now() - 10 * DAY, now = avg(m.filter(function (x) { return x.at >= cut; }).map(function (x) { return x.p; })), before = avg(m.filter(function (x) { return x.at < cut; }).map(function (x) { return x.p; }));
    var att = D.attendanceOf(sid, 14), miss = D.studentWork(sid).filter(function (w) { return w.kind !== 'exam' && w.dueAt > Date.now() - 14 * DAY && D.statusOf(w, D.sub(w.id, sid)).k === 'missing'; }).length;
    var drop = now != null && before != null ? before - now : 0, why = [], score = 0;
    if (drop >= 8) { why.push('marks fell from ' + before + '% to ' + now + '%'); score += drop * 2; }
    if (att.rate != null && att.rate < 88) { why.push('missed ' + plural(att.A, 'lesson') + ' in two weeks'); score += (95 - att.rate) * 1.5; }
    if (miss >= 3) { why.push(miss + ' pieces of work not handed in'); score += miss * 4; }
    return { s: s, now: now, before: before, drop: drop, att: att.rate, absent: att.A, missing: miss, why: why, score: why.length > 1 ? score * 1.5 : score };
  }
  function brief() {
    var d = D.get(), out = [], all = D.list('student').map(function (s) { return student(s.id); });
    all.filter(function (x) { return x.score > 22; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 4).forEach(function (x) {
      out.push({ level: x.why.length > 1 ? 'high' : 'mid', icon: 'fa-user-graduate', title: x.s.name + ' needs someone to step in', why: sentence(x.why), act: 'message', label: 'Message the parent', sid: x.s.id });
    });
    D.list('tutor').map(function (t) {
      var old = 0, n = 0;
      D.tutorClasses(t.id).forEach(function (c) { D.workIn(c.id).forEach(function (w) { D.roster(c.id).forEach(function (s) { var x = D.sub(w.id, s.id); if (x && x.status === 'submitted') { n++; if (Date.now() - Math.max(x.at, w.dueAt) > 3 * DAY) old++; } }); }); });
      return { t: t, n: n, old: old };
    }).filter(function (x) { return x.old >= 3; }).sort(function (a, b) { return b.old - a.old; }).slice(0, 2).forEach(function (x) {
      out.push({ level: 'mid', icon: 'fa-pen-to-square', title: x.t.name + ' has marking falling behind', why: x.old + ' of ' + plural(x.n, 'hand-in') + ' waiting more than three days.', act: 'nudge', label: 'Send a reminder', tid: x.t.id });
    });
    var quiet = D.list('parent').filter(function (p) { var of = 0, n = 0; p.children.forEach(function (sid) { D.studentWork(sid).forEach(function (w) { if (Date.now() - w.setAt > 21 * DAY) return; of++; if (D.diaryOf(p.id, sid, w).posted) n++; }); }); return of > 5 && n / of < 0.35; });
    if (quiet.length) out.push({ level: 'low', icon: 'fa-people-roof', title: plural(quiet.length, 'family is', 'families are') + ' not opening the Guardian Diary', why: 'They have seen less than a third of the last three weeks of work.', act: 'invite', label: 'Remind them all', pids: quiet.map(function (p) { return p.id; }) });
    var up = all.filter(function (x) { return x.drop <= -8; }).sort(function (a, b) { return a.drop - b.drop; })[0];
    if (up) out.push({ level: 'good', icon: 'fa-arrow-trend-up', title: up.s.name + ' is climbing', why: 'Marks rose from ' + up.before + '% to ' + up.now + '%. Worth telling the family.', act: 'praise', label: 'Send the good news', sid: up.s.id });
    var done = d.briefDone || {};
    return out.map(function (x) { x.id = x.act + '|' + (x.sid || x.tid || 'all'); return x; }).filter(function (x) { return !done[x.id]; });
  }
  function sentence(l) { var t = l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0]; return t.charAt(0).toUpperCase() + t.slice(1) + '.'; }
  function draft(x) {
    var d = D.get(), s = D.person(x.sid), p = D.person(s.parents[0]), who = p.name;
    return x.act === 'praise'
      ? 'Dear ' + who + ',\n\nGood news about ' + s.first + '. ' + x.why.replace(' Worth telling the family.', '') + ' It shows in the work, and we wanted you to hear it from us.\n\n' + d.school.owner + '\n' + d.school.name
      : 'Dear ' + who + ',\n\nWe have noticed a change in ' + s.first + '’s work: ' + x.why.charAt(0).toLowerCase() + x.why.slice(1) + ' We would like to help early. Could we speak this week?\n\n' + d.school.owner + '\n' + d.school.name;
  }
  function message(by, x, text) {
    return D.change(function (d) {
      var s = d.people[x.sid], pid = s.parents[0], id = 't' + (++d.seq).toString(36), at = Date.now();
      d.threads[id] = { id: id, parentId: pid, studentId: s.id, subject: x.act === 'praise' ? 'Good news about ' + s.first : 'How ' + s.first + ' is doing', msgs: [{ from: by, text: text, at: at }], readBy: { admin: at } };
      (d.briefDone = d.briefDone || {})[x.id] = at;
      I.notify(d, pid, { title: 'Message from ' + d.school.name, body: text.replace(/\s+/g, ' ').slice(0, 140), icon: 'fa-envelope', view: 'messages' });
      I.log(d, by, 'Wrote to ' + d.people[pid].name + ' about ' + s.first, 'fa-envelope');
      return id;
    });
  }
  function settle(by, x) {
    return D.change(function (d) {
      (d.briefDone = d.briefDone || {})[x.id] = Date.now();
      if (x.tid) { I.notify(d, x.tid, { title: 'A reminder about marking', body: x.why + ' Can the oldest go back this week?', icon: 'fa-pen-to-square', view: 'marking' }); I.log(d, by, 'Reminded ' + d.people[x.tid].name + ' about marking', 'fa-bell'); }
      else { x.pids.forEach(function (pid) { I.notify(d, pid, { title: 'Your child’s work is waiting for you', body: 'Open the Guardian Diary to see what was set and how it was marked.', icon: 'fa-book-open-reader', view: 'diary' }); }); I.log(d, by, 'Reminded ' + plural(x.pids.length, 'family', 'families') + ' about the Guardian Diary', 'fa-bell'); }
    });
  }

  /* ---------- report cards ---------- */
  function remark(p, d) {
    if (d <= -12) return 'A clear rise since the start of term. Keep the same routine.';
    if (d >= 12) return 'Marks have slipped lately. Go back over the last two topics with the tutor.';
    return p >= 85 ? 'Excellent understanding. Ready for harder questions.' : p >= 70 ? 'Secure in most topics. Check the last step of longer answers.' : p >= 55 ? 'Steady work. More practice on exam questions will lift the grade.' : 'Needs regular support. Start with the corrections in the marked work.';
  }
  function compute(year) {
    var cards = D.list('student').filter(function (s) { return s.year === +year; }).map(function (s) {
      var subs = D.studentClasses(s.id).map(function (c) {
        var ex = [], cw = [];
        D.workIn(c.id).slice().reverse().forEach(function (w) { var x = D.sub(w.id, s.id); if (x && x.status === 'graded') (w.kind === 'exam' ? ex : cw).push(D.pct(w, x)); });
        var e = avg(ex), k = avg(cw), p = e == null ? k : k == null ? e : Math.round(e * 0.7 + k * 0.3), h = Math.floor(cw.length / 2);
        return p == null ? null : { cid: c.id, name: c.subjectName, exam: e, work: k, p: p, g: D.grade(p), tutor: D.person(c.tutorId).name, say: remark(p, h ? avg(cw.slice(0, h)) - avg(cw.slice(h)) : 0) };
      }).filter(Boolean), a = D.attendanceOf(s.id, 30), all = avg(subs.map(function (x) { return x.p; }));
      return { sid: s.id, name: s.name, first: s.first, year: s.year, subs: subs, avg: all, g: D.grade(all), att: a.rate, absent: a.A, late: a.L };
    }).filter(function (c) { return c.subs.length; });
    var order = cards.map(function (c) { return c.avg; }).sort(function (a, b) { return b - a; });
    cards.forEach(function (c) { c.pos = order.indexOf(c.avg) + 1; c.of = cards.length; });
    return cards.sort(function (a, b) { return a.pos - b.pos || a.name.localeCompare(b.name); });
  }
  function publish(by, year, note) {
    return D.change(function (d) {
      var cards = compute(year), m = {};
      cards.forEach(function (c) {
        m[c.sid] = c;
        (d.people[c.sid].parents || []).forEach(function (pid) { I.notify(d, pid, { title: c.first + '’s report card is ready', body: 'Overall ' + c.avg + '% (' + c.g + '). Open Results to read and download it.', icon: 'fa-file-lines', view: 'results' }); });
        I.notify(d, c.sid, { title: 'Your report card is ready', body: 'Open My Results to read it.', icon: 'fa-file-lines', view: 'results' });
      });
      (d.reports = d.reports || {})[year] = { at: Date.now(), by: by, note: note || '', cards: m };
      I.log(d, by, 'Published ' + plural(cards.length, 'report card') + ' for ' + D.yearLabel(year), 'fa-file-lines');
      return cards.length;
    });
  }
  function published(sid) { var d = D.get(), s = d.people[sid], r = d.reports && d.reports[s.year]; return r && r.cards[sid] ? { card: r.cards[sid], note: r.note, at: r.at } : null; }

  /* ---------- PDF: pages of text, boxes and one picture, no library ---------- */
  var mctx = null;
  function width(s, size, bold) { mctx = mctx || document.createElement('canvas').getContext('2d'); mctx.font = (bold ? 'bold ' : '') + size + 'px Helvetica, Arial, sans-serif'; return mctx.measureText(s).width; }
  function clean(s) { return String(s == null ? '' : s).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\x7E\xA0-\xFF]/g, ''); }
  function rgb(h) { return [1, 3, 5].map(function (i) { return (parseInt(h.substr(i, 2), 16) / 255).toFixed(3); }).join(' '); }
  function Pdf() {
    var pages = [], cur = null, img = null;
    var P = {
      page: function () { cur = []; pages.push(cur); return P; },
      rect: function (x, y, w, h, c) { cur.push(rgb(c) + ' rg ' + [x, y, w, h].map(function (n) { return n.toFixed(2); }).join(' ') + ' re f'); return P; },
      box: function (x, y, w, h, c) { cur.push(rgb(c) + ' RG 0.8 w ' + [x, y, w, h].map(function (n) { return n.toFixed(2); }).join(' ') + ' re S'); return P; },
      ring: function (x, y, r, c, w) { var k = r * 0.5523; cur.push(rgb(c) + ' RG ' + (w || 1) + ' w ' + [x + r, y].join(' ') + ' m ' + [x + r, y + k, x + k, y + r, x, y + r].join(' ') + ' c ' + [x - k, y + r, x - r, y + k, x - r, y].join(' ') + ' c ' + [x - r, y - k, x - k, y - r, x, y - r].join(' ') + ' c ' + [x + k, y - r, x + r, y - k, x + r, y].join(' ') + ' c S'); return P; },
      text: function (s, x, y, size, o) {
        o = o || {}; s = clean(s);
        if (o.max) while (s.length > 1 && width(s, size, o.bold) > o.max) size > (o.min || 7) ? size -= 0.5 : s = s.slice(0, -1);
        var w = width(s, size, o.bold); if (o.align === 'right') x -= w; if (o.align === 'center') x -= w / 2;
        cur.push(rgb(o.color || '#263331') + ' rg BT /' + (o.bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + x.toFixed(2) + ' ' + y.toFixed(2) + ' Td (' + s.replace(/[\\()]/g, '\\$&') + ') Tj ET'); return P;
      },
      wrap: function (s, x, y, size, max, o) { var line = '', lead = size * 1.45; clean(s).split(/\s+/).forEach(function (w) { if (line && width(line + ' ' + w, size) > max) { P.text(line, x, y, size, o); y -= lead; line = w; } else line = line ? line + ' ' + w : w; }); if (line) { P.text(line, x, y, size, o); y -= lead; } return y; },
      logo: function (data, x, y, s) { var m = /^data:image\/jpeg;base64,(.+)$/.exec(data || ''); if (!m) return false; img = atob(m[1]); cur.push('q ' + s + ' 0 0 ' + s + ' ' + x + ' ' + y + ' cm /Im Do Q'); return true; },
      blob: function () {
        var o = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>', ''], kids = [];
        o[4] = img ? '<< /Type /XObject /Subtype /Image /Width ' + jpg(img)[0] + ' /Height ' + jpg(img)[1] + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.length + ' >>\nstream\n' + img + '\nendstream' : '<< >>';
        pages.forEach(function (p) { var c = p.join('\n'); o.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>' + (img ? ' /XObject << /Im 5 0 R >>' : '') + ' >> /Contents ' + (o.length + 2) + ' 0 R >>'); kids.push(o.length + ' 0 R'); o.push('<< /Length ' + c.length + ' >>\nstream\n' + c + '\nendstream'); });
        o[1] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + kids.length + ' >>';
        var out = '%PDF-1.4\n', at = []; o.forEach(function (b, i) { at.push(out.length); out += (i + 1) + ' 0 obj\n' + b + '\nendobj\n'; });
        var x = out.length; out += 'xref\n0 ' + (o.length + 1) + '\n0000000000 65535 f \n' + at.map(function (n) { return ('000000000' + n).slice(-10) + ' 00000 n \n'; }).join('') + 'trailer\n<< /Size ' + (o.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF';
        var bytes = new Uint8Array(out.length); for (var i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
        return new Blob([bytes], { type: 'application/pdf' });
      }
    };
    return P;
  }
  /* The size of a JPEG, from its own start-of-frame marker. */
  function jpg(s) { for (var i = 2; i < s.length;) { var m = s.charCodeAt(i + 1), n = s.charCodeAt(i + 2) * 256 + s.charCodeAt(i + 3); if (m >= 0xC0 && m <= 0xC3) return [s.charCodeAt(i + 7) * 256 + s.charCodeAt(i + 8), s.charCodeAt(i + 5) * 256 + s.charCodeAt(i + 6)]; i += 2 + n; } return [1, 1]; }
  function head(p, title, sub) {
    var s = D.get().school;
    p.rect(0, 742, 595, 100, '#245F5A').rect(0, 737, 595, 5, '#F5C842').rect(40, 762, 60, 60, '#FFFFFF');
    if (!p.logo(s.logo, 43, 765, 54)) p.text(s.name.split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase(), 70, 784, 22, { bold: true, color: '#245F5A', align: 'center' });
    p.text(s.name, 116, 802, 19, { bold: true, color: '#FFFFFF', max: 430 }).text(title, 116, 782, 12, { bold: true, color: '#F5C842', max: 430 }).text(sub, 116, 765, 9.5, { color: '#E5F2EF', max: 430 });
  }
  function cardPdf(c, note, at) {
    var p = Pdf().page(), s = D.get().school, y = 690, date = new Date(at || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    head(p, 'Student report card', D.curriculum().label + '   |   ' + date);
    p.rect(40, y - 40, 515, 76, '#F1F9F7').text(c.name, 54, y + 12, 17, { bold: true, color: '#245F5A', max: 300 }).text(D.yearLabel(c.year) + '     Position ' + c.pos + ' of ' + c.of, 54, y - 6, 10).text('Attendance ' + (c.att == null ? '-' : c.att + '%') + '     Absent ' + c.absent + '     Late ' + c.late, 54, y - 22, 10, { color: '#5A6E6A' });
    p.rect(435, y - 40, 120, 76, '#245F5A').text(c.avg + '%', 495, y + 4, 25, { bold: true, color: '#FFFFFF', align: 'center' }).text('Overall grade ' + c.g, 495, y - 18, 10, { bold: true, color: '#F5C842', align: 'center' });
    y -= 64; p.rect(40, y - 6, 515, 20, '#245F5A');
    [['SUBJECT', 50], ['COURSEWORK', 196], ['EXAM', 270], ['FINAL', 316], ['GRADE', 358], ['COMMENT', 402]].forEach(function (h) { p.text(h[0], h[1], y, 7.5, { bold: true, color: '#FFFFFF' }); });
    y -= 22;
    c.subs.forEach(function (x, i) {
      if (i % 2) p.rect(40, y - 26, 515, 42, '#F6FBFA');
      p.text(x.name, 50, y + 2, 10.5, { bold: true, max: 140 }).text(x.tutor, 50, y - 11, 8, { color: '#5A6E6A', max: 140 }).text(x.work == null ? '-' : x.work + '%', 206, y - 3, 10).text(x.exam == null ? '-' : x.exam + '%', 272, y - 3, 10).text(x.p + '%', 318, y - 3, 11, { bold: true }).text(x.g, 366, y - 4, 13, { bold: true, color: '#245F5A' });
      p.wrap(x.say, 402, y + 5, 7.8, 146, { color: '#263331' }); y -= 42;
    });
    y -= 12; p.text('Remarks from the ' + s.title.toLowerCase(), 40, y, 11, { bold: true, color: '#245F5A' });
    p.wrap(note || 'Thank you for following ' + c.first + '\'s work this term. Every mark here can be opened in the Guardian Diary.', 40, y - 18, 10, 340);
    p.rect(40, 92, 180, 0.8, '#263331').text(/^The /.test(s.owner) ? s.title : s.owner + ', ' + s.title, 40, 78, 9, { bold: true, max: 300 });
    p.ring(478, 112, 44, '#245F5A', 2).ring(478, 112, 39, '#245F5A', 0.7).text(s.name.toUpperCase(), 478, 126, 7.5, { bold: true, color: '#245F5A', align: 'center', max: 68, min: 4 }).text('ISSUED', 478, 109, 11, { bold: true, color: '#245F5A', align: 'center' }).text(date, 478, 95, 7, { color: '#245F5A', align: 'center' });
    p.rect(0, 0, 595, 34, '#245F5A').text('Demo school. Every student, mark and comment is made up.', 40, 13, 8, { color: '#E5F2EF' }).text('Made on Paisley Studio', 555, 13, 8, { bold: true, color: '#FFFFFF', align: 'right' });
    return p.blob();
  }

  /* ---------- the online test ---------- */
  var QS = [
    { q: 'Solve 3x + 7 = 22.', a: ['x = 3', 'x = 5', 'x = 7', 'x = 15'], k: 1 }, { q: 'What is 15% of 240?', a: ['24', '30', '36', '40'], k: 2 },
    { q: 'Two angles of a triangle are 65° and 48°. What is the third?', a: ['57°', '67°', '77°', '113°'], k: 1 }, { q: 'Simplify 2a + 3b - a + 4b.', a: ['a + 7b', '3a + 7b', 'a - b', '10ab'], k: 0 },
    { q: 'A circle has radius 7 cm. Using 22/7 for pi, what is its area?', a: ['44 cm²', '49 cm²', '154 cm²', '308 cm²'], k: 2 }, { q: 'A fair die is rolled once. What is the chance of an even number?', a: ['1/6', '1/3', '1/2', '2/3'], k: 2 }
  ];
  var quiz = {
    QS: QS, get: function () { return D.get().quiz || null; },
    open: function (by) {
      return D.change(function (d) {
        var c = d.classes['c_maths_' + d.people[d.featured.student].year];
        d.quiz = { id: 'q' + (++d.seq).toString(36), cid: c.id, title: 'Mathematics quick test', at: Date.now(), ends: Date.now() + 15 * 60000, tries: {} };
        d.years[c.year].roster.forEach(function (sid, i) {
          var s = d.people[sid];
          I.notify(d, sid, { title: 'Test open now: ' + c.subjectName, body: 'Six questions, 15 minutes. It opens in your portal.', icon: 'fa-stopwatch', view: 'test' });
          if (sid !== d.featured.student && i < 9) d.quiz.tries[sid] = { at: Date.now() - i * 4000, ans: {}, ev: [], ab: s.ability };
        });
        I.log(d, by, 'Opened "' + d.quiz.title + '" for ' + D.classLabel(c), 'fa-stopwatch');
      });
    },
    begin: function (sid) { return D.change(function (d) { if (d.quiz && !d.quiz.tries[sid]) { d.quiz.tries[sid] = { at: Date.now(), ans: {}, ev: [] }; I.log(d, sid, d.people[sid].name + ' started the test', 'fa-stopwatch'); } }); },
    answer: function (sid, i, k) { return D.change(function (d) { var t = d.quiz && d.quiz.tries[sid]; if (t && !t.done) t.ans[i] = k; }); },
    left: function (sid, secs) {
      return D.change(function (d) {
        var t = d.quiz && d.quiz.tries[sid]; if (!t || t.done) return;
        t.ev.push({ at: Date.now(), secs: Math.max(1, Math.round(secs)) });
        var s = d.people[sid], c = d.classes[d.quiz.cid], n = { title: s.name + ' left the test', body: 'Away for ' + plural(Math.max(1, Math.round(secs)), 'second') + ' during ' + d.quiz.title + '. It is on the record for you to judge.', icon: 'fa-eye', view: 'live' };
        I.notify(d, c.tutorId, n); I.notify(d, d.featured.admin, n); I.log(d, sid, s.name + ' left the test window', 'fa-eye');
      });
    },
    finish: function (sid) {
      return D.change(function (d) {
        var t = d.quiz && d.quiz.tries[sid]; if (!t || t.done) return;
        t.done = Date.now(); t.score = QS.filter(function (q, i) { return t.ans[i] === q.k; }).length;
        I.log(d, sid, d.people[sid].name + ' finished the test: ' + t.score + '/' + QS.length, 'fa-circle-check'); return t.score;
      });
    }
  };

  /* ---------- the pulse ---------- */
  var ME = Math.random().toString(36).slice(2), LEAD = 'pzdemo:lead', OFF = 'pzdemo:still', HOLD = 'pzdemo:hold', timer = null, turn = 0;
  function pick(l) { return l[Math.floor(Math.random() * l.length)]; }
  function lead() { var l; try { l = JSON.parse(localStorage.getItem(LEAD) || 'null'); } catch (e) { l = null; } if (l && l.id !== ME && Date.now() - l.at < 12000) return false; localStorage.setItem(LEAD, JSON.stringify({ id: ME, at: Date.now() })); return true; }
  function on() { return !localStorage.getItem(OFF); }
  var STEPS = [
    function handin(d, f) {
      var o = []; Object.keys(d.work).forEach(function (k) { var w = d.work[k]; if (w.kind === 'exam' || w.dueAt < Date.now() - 2 * DAY) return; D.roster(w.classId).forEach(function (s) { if (!f[s.id] && D.canSee(w, s.id) && !d.subs[k + '|' + s.id]) o.push([s, w]); }); });
      if (!o.length) return false; var x = pick(o); D.handIn(x[0].id, x[1].id, { text: 'Done. I have shown my working.', file: x[0].first + ' - homework.pdf' }); return true;
    },
    function mark(d, f) {
      var o = []; Object.keys(d.subs).forEach(function (k) { var s = d.subs[k], p = k.split('|'), w = d.work[p[0]]; if (s.status === 'submitted' && w && w.kind !== 'exam' && !f[p[1]] && !f[d.classes[w.classId].tutorId]) o.push([w, d.people[p[1]]]); });
      if (!o.length) return false; var x = pick(o), pct = Math.max(0.3, Math.min(1, x[1].ability + (Math.random() - 0.5) * 0.2)); D.gradeWork(d.classes[x[0].classId].tutorId, x[0].id, x[1].id, Math.round(pct * x[0].outOf), pick(['Clear method. Well done.', 'Good. Check your units.', 'Much better than last week.'])); return true;
    },
    function seen(d, f) {
      var ps = D.list('parent').filter(function (p) { return !f[p.id]; }), p = pick(ps), s = p && D.person(p.children[0]), w = s && D.pendingFor(p.id, s.id)[0];
      if (!w) return false; D.markSeen(p.id, s.id, w.id, 'button'); D.change(function (x) { I.log(x, p.id, p.name + ' opened ' + s.first + '’s "' + w.title + '"', 'fa-eye'); }); return true;
    },
    function test(d) {
      var q = d.quiz; if (!q || q.ends < Date.now()) return false;
      var go = Object.keys(q.tries).filter(function (id) { return id !== d.featured.student && !q.tries[id].done; }); if (!go.length) return false;
      var id = pick(go), n = Object.keys(q.tries[id].ans).length;
      if (n >= QS.length) quiz.finish(id); else quiz.answer(id, n, Math.random() < (q.tries[id].ab || 0.6) + 0.1 ? QS[n].k : (QS[n].k + 1) % 4);
      return true;
    }
  ];
  function beat() {
    if (!on() || !D.get() || document.hidden || Date.now() - (+localStorage.getItem(HOLD) || 0) < 15000 || !lead()) return;
    var d = D.get(), f = featured();
    for (var i = 0; i < STEPS.length; i++) if (STEPS[turn++ % STEPS.length](d, f)) return;
  }
  var pulse = {
    start: function () { if (!timer) timer = setInterval(beat, 7000); }, on: on,
    set: function (v) { if (v) localStorage.removeItem(OFF); else localStorage.setItem(OFF, '1'); },
    hold: function () { localStorage.setItem(HOLD, Date.now()); }, _beat: beat
  };
  return { brief: brief, student: student, draft: draft, message: message, settle: settle, reports: { compute: compute, publish: publish, get: published, pdf: cardPdf }, quiz: quiz, pulse: pulse, Pdf: Pdf, pdfHead: head, plural: plural };
})();
