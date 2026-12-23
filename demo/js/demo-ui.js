/* =========================================================
   Paisley Studio demo school: the shared UI (shell, demo strip,
   bell, modals, subject cards, papers as real PDFs, charts,
   timetable, the staff side of the Guardian Diary).
   Needs demo-core.js first.
========================================================= */
var DemoUI = (function () {
  'use strict';
  var D = PZDemo;

  /* ---------- text and dates ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function day(t) { return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); }
  function dayLong(t) { return new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function time(t) { return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
  function when(t) { return dayLong(t) + ', ' + time(t); }
  function ago(t) {
    var s = (Date.now() - t) / 1000, f = s < 0, a = Math.abs(s);
    var txt = a < 60 ? 'just now' : a < 3600 ? Math.round(a / 60) + ' min' : a < 86400 ? Math.round(a / 3600) + ' h' : Math.round(a / 86400) + ' day' + (Math.round(a / 86400) === 1 ? '' : 's');
    if (txt === 'just now') return txt;
    return f ? 'in ' + txt : txt + ' ago';
  }
  function initials(n) { return String(n || '?').replace(/^(Mr|Mrs|Ms|Dr)\.?\s+/i, '').split(/\s+/).map(function (x) { return x[0]; }).join('').slice(0, 2).toUpperCase(); }
  function avatar(n, sm) { return '<span class="avatar' + (sm ? ' sm' : '') + '">' + esc(initials(n)) + '</span>'; }
  function plural(n, w, ws) { return n + ' ' + (n === 1 ? w : (ws || w + 's')); }

  /* ---------- subject icons (same table as the Guardian Diary) ---------- */
  var ICONS = [
    [/comput|ict|coding|programming/, 'fa-laptop-code'], [/statistic/, 'fa-chart-column'], [/math/, 'fa-calculator'],
    [/physical ed|sport|athlet/, 'fa-person-running'], [/physic/, 'fa-atom'], [/chemi/, 'fa-flask'], [/biolog/, 'fa-dna'],
    [/agricult/, 'fa-seedling'], [/pre.?tech|technical/, 'fa-screwdriver-wrench'], [/scien/, 'fa-microscope'],
    [/literature/, 'fa-feather-pointed'], [/english/, 'fa-spell-check'], [/kiswahili|french|spanish|language/, 'fa-language'],
    [/histor/, 'fa-landmark'], [/geograph/, 'fa-earth-africa'], [/econom/, 'fa-chart-line'], [/business/, 'fa-briefcase'],
    [/social/, 'fa-people-group'], [/relig/, 'fa-hands-praying'], [/music/, 'fa-music'], [/art|creative/, 'fa-palette']
  ];
  function subjectIcon(name) { var s = String(name || '').toLowerCase(); for (var i = 0; i < ICONS.length; i++) if (ICONS[i][0].test(s)) return ICONS[i][1]; return 'fa-book'; }
  var KIND = { homework: ['fa-book', 'Homework'], classwork: ['fa-chalkboard', 'Classwork'], exam: ['fa-file-signature', 'Exam'] };

  /* ---------- school mark ---------- */
  function logo(size) {
    var d = D.get(), s = d ? d.school : { name: 'School' };
    size = size || 40;
    return '<span class="logo" style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.36) + 'px">' +
      (s.logo ? '<img src="' + esc(s.logo) + '" alt="">' : esc(initials(s.name))) + '</span>';
  }

  /* ---------- toast, modal ---------- */
  function toast(msg, icon) {
    var t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = '<i class="fas ' + (icon || 'fa-circle-check') + '"></i>' + esc(msg);
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }
  /* True while someone is typing inside el: a live update must never wipe what they wrote. */
  function typing(el) { var a = document.activeElement; return !!a && a !== document.body && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'radio' && a.type !== 'checkbox'; }
  /* Keeps what someone has typed when el is drawn again because something else changed.
     A press on a button inside el is their own action, so that redraw starts clean. */
  function keeper(el) {
    var dirty = false, own = false, q = 'textarea,input:not([type=file]):not([type=radio]):not([type=checkbox])';
    el.addEventListener('input', function () { dirty = true; });
    el.addEventListener('click', function (e) { if (e.target.closest('button')) { own = true; setTimeout(function () { own = false; }, 0); } }, true);
    return function (draw) {
      if (own) dirty = false;
      var old = dirty ? Array.prototype.map.call(el.querySelectorAll(q), function (i) { return i.value; }) : null;
      draw();
      if (old) { var now = el.querySelectorAll(q); if (now.length === old.length) old.forEach(function (v, i) { now[i].value = v; }); else dirty = false; }
    };
  }
  /* modal({ title, sub, wide, body(el), foot: [{ label, cls, icon, onClick(close) }] }); body re-runs when the data changes. */
  function modal(o) {
    var bg = document.createElement('div');
    bg.className = 'mod-bg';
    bg.innerHTML = '<div class="mod' + (o.wide ? ' wide' : '') + '" role="dialog" aria-modal="true"><div class="mh"><div class="t"><h3></h3><p></p></div><button class="x" aria-label="Close"><i class="fas fa-xmark"></i></button></div><div class="mb"></div><div class="mf"></div></div>';
    bg.querySelector('h3').textContent = o.title || '';
    var p = bg.querySelector('.mh p'); if (o.sub) p.textContent = o.sub; else p.remove();
    var body = bg.querySelector('.mb'), foot = bg.querySelector('.mf');
    var open = true, off = null, keep = keeper(bg);
    function close() { if (!open) return; open = false; if (off) off(); bg.remove(); document.removeEventListener('keydown', key); if (o.onClose) o.onClose(); }
    function key(e) { if (e.key === 'Escape') close(); }
    function draw() { if (!open || !D.get() || typing(body)) return; if (o.body) keep(function () { o.body(body, close); }); }
    function drawFoot() {
      foot.innerHTML = '';
      (o.foot || []).forEach(function (b) {
        var x = document.createElement('button');
        x.className = 'btn ' + (b.cls || '');
        x.innerHTML = (b.icon ? '<i class="fas ' + b.icon + '"></i>' : '') + esc(b.label);
        x.onclick = function () { b.onClick(close, x); };
        foot.appendChild(x);
      });
      if (!foot.children.length) foot.remove();
    }
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) close(); });
    bg.querySelector('.x').onclick = close;
    document.addEventListener('keydown', key);
    document.body.appendChild(bg);
    draw(); drawFoot();
    if (o.live !== false) off = D.onChange(draw);
    return { close: close, body: body, redraw: draw };
  }
  function ask(title, text, yes, onYes, danger) {
    return modal({ title: title, body: function (el) { el.innerHTML = '<p style="margin:0;font-size:.9rem;line-height:1.6">' + esc(text) + '</p>'; }, live: false,
      foot: [{ label: 'Cancel', cls: 'ghost', onClick: function (c) { c(); } }, { label: yes, cls: danger ? 'danger' : 'deep', onClick: function (c) { c(); onYes(); } }] });
  }

  /* ---------- papers: real PDFs, made in the browser, with the school's name ---------- */
  var QUESTIONS = [
    'Define the key terms used in %t and give an example of each.', 'Explain, step by step, how you would approach a typical %t problem.',
    'Describe one real-life situation where %t is used, and why it matters.', 'Work through the three short problems on %t from the lesson.',
    'Compare two methods used in %t. Which would you choose, and why?', 'Find and correct the mistake in the worked example on %t.',
    'Write a short summary (about 100 words) of what you have learnt about %t.', 'Answer the extended question on %t, showing all of your working.'
  ];
  function pdfText(s) { return String(s).replace(/[^\x20-\x7E]/g, function (c) { return c === '’' ? "'" : c === '–' || c === '—' || c === '·' ? '-' : ''; }).replace(/[\\()]/g, '\\$&'); }
  function wrap(s, n) { var out = [], line = ''; String(s).split(/\s+/).forEach(function (w) { if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); }); if (line) out.push(line); return out; }
  function makePdf(band, lines) {
    var ops = ['0.333 0.749 0.702 rg 0 772 595 70 re f', '1 1 1 rg', 'BT /F2 18 Tf 50 812 Td (' + pdfText(band[0]) + ') Tj ET', 'BT /F1 10 Tf 50 792 Td (' + pdfText(band[1]) + ') Tj ET', '0.149 0.2 0.192 rg'];
    var y = 740;
    lines.forEach(function (l) {
      var size = l.size || 11, rows = wrap(l.t, Math.floor(480 / (size * 0.52)));
      y -= l.gap || 0;
      rows.forEach(function (r) { if (y < 60) return; ops.push('BT /' + (l.bold ? 'F2' : 'F1') + ' ' + size + ' Tf ' + (l.indent ? 68 : 50) + ' ' + y + ' Td (' + pdfText(r) + ') Tj ET'); y -= size * 1.45; });
    });
    ops.push('0.353 0.431 0.416 rg', 'BT /F1 8 Tf 50 34 Td (' + pdfText(band[0] + '  |  Made on Paisley Studio (demo)') + ') Tj ET');
    var content = ops.join('\n');
    var objs = [
      '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
      '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream'
    ];
    var out = '%PDF-1.4\n', offs = [];
    objs.forEach(function (o, i) { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var x = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map(function (o) { return ('000000000' + o).slice(-10) + ' 00000 n \n'; }).join('') +
      'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF';
    return new Blob([out], { type: 'application/pdf' });
  }
  function paperPdf(w, paper) {
    var d = D.get(), c = D.cls(w.classId), topic = w.topic || w.title;
    var n = (w.papers || []).indexOf(paper) + 1 || 1;
    var lines = [
      { t: w.title, size: 15, bold: true }, { t: paper.name.replace(/\.pdf$/i, '') + (w.kind === 'exam' ? '   |   Time allowed: 1 hour 30 minutes   |   Total: ' + w.outOf + ' marks' : ''), size: 10, gap: 4 },
      { t: (w.kind === 'exam' ? 'Exam date: ' : 'Due: ') + new Date(w.dueAt).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), size: 10 },
      { t: 'Instructions', size: 11, bold: true, gap: 14 }, { t: w.brief || 'Answer all questions.', size: 10 },
      { t: 'Name: ______________________________        Class: ' + D.classLabel(c), size: 10, gap: 10 }
    ];
    if (/notes/i.test(paper.name)) {
      lines.push({ t: 'Key points', size: 12, bold: true, gap: 16 });
      ['What ' + topic + ' means, in one sentence.', 'The three ideas to remember from this lesson.', 'A worked example, step by step.', 'Common mistakes and how to avoid them.', 'Practice: try the questions at the end of the lesson.'].forEach(function (t, i) { lines.push({ t: (i + 1) + '.  ' + t, size: 10.5, gap: 6, indent: true }); });
    } else {
      var marks = w.kind === 'exam' ? [8, 10, 12, 10, 15, 15, 14, 16] : [3, 3, 3, 3, 4, 4];
      lines.push({ t: 'Questions', size: 12, bold: true, gap: 16 });
      marks.forEach(function (m, i) {
        var q = QUESTIONS[(i + n * 3) % QUESTIONS.length].replace('%t', topic.toLowerCase());
        lines.push({ t: (i + 1) + '.  ' + q + '   [' + m + ' mark' + (m === 1 ? '' : 's') + ']', size: 10.5, gap: 9, indent: true });
      });
    }
    return makePdf([d.school.name, c.subjectName + '  |  ' + D.yearLabel(c.year) + '  |  ' + (KIND[w.kind] || KIND.homework)[1]], lines);
  }
  function viewPaper(w, paper) {
    var url = URL.createObjectURL(paperPdf(w, paper));
    modal({ title: paper.name, sub: w.title, wide: true, live: false, onClose: function () { URL.revokeObjectURL(url); },
      body: function (el) { el.style.padding = '0'; el.innerHTML = '<iframe title="Paper" src="' + url + '"></iframe>'; },
      foot: [{ label: 'Download', icon: 'fa-download', onClick: function () { downloadPaper(w, paper); } }] });
  }
  function downloadPaper(w, paper) {
    var url = URL.createObjectURL(paperPdf(w, paper)), a = document.createElement('a');
    a.href = url; a.download = paper.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  /* The files box: View / Download per paper; onDownload(paper) runs after each download. */
  function files(el, w, onDownload) {
    var ps = w.papers || [];
    if (!ps.length) { el.innerHTML = '<div class="muted small">No files attached.</div>'; return; }
    el.innerHTML = '<div class="files">' + ps.map(function (p, i) {
      return '<div class="file"><i class="fas fa-file-pdf"></i><span class="n">' + esc(p.name) + '</span><button class="btn ghost sm" data-v="' + i + '"><i class="fas fa-eye"></i>View</button><button class="btn sm" data-dl="' + i + '"><i class="fas fa-download"></i>Download</button></div>';
    }).join('') + '</div>';
    el.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { viewPaper(w, ps[+b.dataset.v]); }; });
    el.querySelectorAll('[data-dl]').forEach(function (b) { b.onclick = function () { downloadPaper(w, ps[+b.dataset.dl]); if (onDownload) onDownload(ps[+b.dataset.dl], b); }; });
  }

  /* ---------- pieces ---------- */
  function stats(items) {
    return '<div class="statgrid">' + items.map(function (s) {
      return '<div class="stat' + (s.go ? ' click" data-go="' + esc(s.go) : '') + '"><div class="si"><i class="fas ' + s.icon + '"></i></div><div><strong>' + esc(s.value) + '</strong><span>' + esc(s.label) + '</span></div></div>';
    }).join('') + '</div>';
  }
  function bars(rows, opts) {
    opts = opts || {};
    if (!rows.length) return '<div class="empty">Nothing to show yet.</div>';
    var max = opts.max || Math.max.apply(null, rows.map(function (r) { return r.value; }).concat([1]));
    return '<div class="bars">' + rows.map(function (r) {
      var w = Math.max(0, Math.min(100, 100 * r.value / max));
      return '<div class="bar"><div class="l" title="' + esc(r.label) + '">' + (r.icon ? '<i class="fas ' + r.icon + '"></i>' : '') + esc(r.label) + '</div><div class="track"><div class="fill ' + (r.tone || '') + '" style="width:' + w + '%"></div></div><div class="v">' + esc(r.text != null ? r.text : r.value) + '</div></div>';
    }).join('') + '</div>';
  }
  function ring(p, label) { return '<div class="ring" style="--p:' + (p || 0) + '"><div><b>' + (p == null ? '-' : p + '%') + '</b><span>' + esc(label) + '</span></div></div>'; }
  function cols(rows) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; }).concat([1]));
    return '<div class="cols">' + rows.map(function (r) { return '<div class="c"><em>' + r.value + '</em><div class="b" style="height:' + Math.max(2, 100 * r.value / max) + '%"></div><small>' + esc(r.label) + '</small></div>'; }).join('') + '</div>';
  }
  function subjectCard(o) {
    return '<button type="button" class="card" data-card="' + esc(o.key) + '">' + (o.count ? '<span class="bubble">' + o.count + '</span>' : '') +
      '<div class="ic"><i class="fas ' + (o.icon || subjectIcon(o.name)) + '"></i></div><h4>' + esc(o.name) + '</h4><div class="meta">' + (o.meta || '') + '</div>' + (o.foot ? '<div class="foot">' + o.foot + '</div>' : '') + '</button>';
  }
  function badge(st) { return '<span class="badge ' + st.tone + '">' + esc(st.label) + '</span>'; }
  function gradeBadge(p) { if (p == null) return ''; var tone = p >= 70 ? 'good' : p >= 50 ? 'neutral' : 'warn'; return '<span class="badge ' + tone + '">' + p + '% · ' + esc(D.grade(p)) + '</span>'; }
  function pills(name, options, value) {
    return '<div class="pills" data-pills="' + name + '">' + options.map(function (o) {
      return '<button type="button" class="pill' + (String(o.v) === String(value) ? ' active' : '') + '" data-v="' + esc(o.v) + '">' + (o.icon ? '<i class="fas ' + o.icon + '"></i>' : '') + esc(o.label) + (o.count != null ? '<span class="count">' + o.count + '</span>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function onPills(root, name, fn) { var g = root.querySelector('[data-pills="' + name + '"]'); if (g) g.querySelectorAll('.pill').forEach(function (b) { b.onclick = function () { fn(b.dataset.v); }; }); }

  /* Weekly timetable. filter(slot, cls) picks the lessons; label(cls) is what each slot shows. */
  function timetable(filter, label) {
    var d = D.get(), P = D.PERIODS, today = new Date().getDay(), nowM = new Date().getHours() * 60 + new Date().getMinutes();
    var days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    var h = '<div class="tblwrap"><div class="tt"><div></div>' + days.map(function (x, i) { return '<div class="h' + (today === i + 1 ? ' today' : '') + '">' + x + (today === i + 1 ? ' · today' : '') + '</div>'; }).join('');
    P.forEach(function (per, p) {
      h += '<div class="tm"><b>' + per[0] + '</b>' + per[1] + '</div>';
      for (var dd = 1; dd <= 5; dd++) {
        var here = Object.keys(d.tt).map(function (k) { return d.tt[k]; }).filter(function (s) { return s.day === dd && s.p === p && filter(s, d.classes[s.classId]); });
        if (!here.length) { h += '<div class="slot free"></div>'; continue; }
        var mins = function (x) { var a = x.split(':'); return +a[0] * 60 + +a[1]; };
        var now = dd === today && nowM >= mins(per[0]) && nowM < mins(per[1]);
        h += '<div class="slot' + (now ? ' now' : '') + '">' + here.map(function (s) { var c = d.classes[s.classId]; return '<b><i class="fas ' + subjectIcon(c.subjectName) + '"></i>' + esc(c.subjectName) + '</b><span>' + esc(label(c, s)) + '</span>'; }).join('') + '</div>';
      }
    });
    return h + '</div></div>';
  }

  function threadHtml(t, meId, adminSide) {
    var d = D.get();
    return '<div class="thread">' + t.msgs.map(function (m) {
      var p = d.people[m.from], mine = adminSide ? p.role === 'admin' : m.from === meId;
      return '<div class="msg ' + (mine ? 'out' : 'in') + '">' + esc(m.text) + '<small>' + esc(p.role === 'admin' ? (mine ? 'You' : d.school.name + ' office') : p.name) + ' · ' + when(m.at) + '</small></div>';
    }).join('') + '</div>';
  }

  /* ---------- the staff Guardian Diary (tutors: their classes; admin: every class) ---------- */
  function staffDiary(el, classesList, state, adminSide) {
    var d = D.get(), t = Date.now(), since = t - D.PENDING_DAYS * D.DAY;
    var cids = {}; classesList.forEach(function (c) { cids[c.id] = 1; });
    var recs = Object.keys(d.diary).map(function (k) { return d.diary[k]; }).filter(function (r) { return d.work[r.wid] && cids[d.work[r.wid].classId]; });
    var comments = recs.filter(function (r) { return r.comment; }).sort(function (a, b) { return b.commentAt - a.commentAt; });
    function familiesOf(c) { var out = []; D.roster(c.id).forEach(function (s) { (s.parents || []).forEach(function (pid) { if (d.people[pid] && d.people[pid].status === 'Active') out.push({ s: s, p: d.people[pid] }); }); }); return out; }
    function seenRate(c) {
      var fam = familiesOf(c), ws = D.workIn(c.id).filter(function (w) { return w.setAt >= since; }), n = 0, of = 0;
      ws.forEach(function (w) { fam.forEach(function (f) { if (!D.canSee(w, f.s.id)) return; of++; if (d.diary[f.p.id + '|' + f.s.id + '|' + w.id + '|posted']) n++; }); });
      return of ? Math.round(100 * n / of) : null;
    }
    if (!state.cid) {
      var h = '<div class="panel"><div class="ph"><h3><i class="fas fa-comment-dots"></i> Parent comments</h3><span class="muted small">' + plural(comments.length, 'comment') + '</span></div>';
      h += comments.length ? '<div class="list">' + comments.slice(0, 6).map(function (r) {
        var w = d.work[r.wid], c = d.classes[w.classId];
        return '<div class="li click" data-c="' + esc(c.id) + '">' + avatar(d.people[r.pid].name, true) + '<div class="tx"><b>' + esc(d.people[r.pid].name) + ' <span class="muted">· parent of ' + esc(d.people[r.sid].first) + '</span></b><span>' + esc(w.title) + ' · ' + esc(D.classLabel(c)) + '</span><div class="quote">' + esc(r.comment) + '</div></div><span class="muted small">' + ago(r.commentAt) + '</span></div>';
      }).join('') + '</div>' : '<div class="empty">No comments from parents yet.</div>';
      h += '</div><h2>Classes</h2><div class="cards">' + classesList.map(function (c) {
        var rate = seenRate(c), recent = comments.filter(function (r) { return d.work[r.wid].classId === c.id && t - r.commentAt < 7 * D.DAY; }).length;
        return subjectCard({ key: c.id, name: c.subjectName, count: recent, meta: esc(D.yearLabel(c.year)) + (adminSide ? ' · ' + esc(d.people[c.tutorId].name) : ''), foot: '<span class="badge ' + (rate >= 70 ? 'good' : rate >= 40 ? 'neutral' : 'warn') + '"><i class="fas fa-eye"></i>' + (rate == null ? 'No work yet' : rate + '% seen by parents') + '</span>' });
      }).join('') + '</div>';
      el.innerHTML = h;
      el.querySelectorAll('[data-card],[data-c]').forEach(function (b) { b.onclick = function () { state.cid = b.dataset.card || b.dataset.c; staffDiary(el, classesList, state, adminSide); window.scrollTo(0, 0); }; });
      return;
    }
    var c = d.classes[state.cid], fam = familiesOf(c);
    var ws = D.workIn(c.id).filter(function (w) { return w.setAt >= since; });
    var rows = ws.map(function (w) {
      var f = fam.filter(function (x) { return D.canSee(w, x.s.id); }), seen = 0, mk = 0, mkOf = 0, com = 0;
      f.forEach(function (x) { var st = D.diaryOf(x.p.id, x.s.id, w); if (st.posted) seen++; if (st.isMarked) { mkOf++; if (st.marked) mk++; } if (st.comment) com++; });
      return { w: w, of: f.length, seen: seen, mk: mk, mkOf: mkOf, com: com };
    });
    var h2 = '<button class="back" data-back><i class="fas fa-arrow-left"></i> All classes</button>' +
      '<div class="panel"><div class="ph"><div class="row"><div class="card" style="padding:0;border:none;width:auto;cursor:default;transform:none;box-shadow:none"><div class="ic" style="margin:0"><i class="fas ' + subjectIcon(c.subjectName) + '"></i></div></div><div><h3 style="margin:0">' + esc(D.classLabel(c)) + '</h3><span class="muted small">' + plural(fam.length, 'family', 'families') + ' · work set in the last ' + D.PENDING_DAYS + ' days</span></div></div>' + ring(seenRate(c), 'seen') + '</div>' +
      '<div class="tblwrap"><table class="tbl"><thead><tr><th>Work</th><th>Set</th><th>Parents saw the work</th><th>Parents saw the marking</th><th>Comments</th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        var p1 = r.of ? Math.round(100 * r.seen / r.of) : 0, p2 = r.mkOf ? Math.round(100 * r.mk / r.mkOf) : 0;
        return '<tr class="click" data-w="' + r.w.id + '"><td><b>' + esc(r.w.title) + '</b><div class="muted small"><i class="fas ' + KIND[r.w.kind][0] + '"></i> ' + KIND[r.w.kind][1] + '</div></td><td class="small">' + day(r.w.setAt) + '</td>' +
          '<td style="min-width:150px">' + bars([{ label: '', value: p1, text: r.seen + '/' + r.of }], { max: 100 }).replace('class="bar"', 'class="bar" style="grid-template-columns:0 1fr 52px;margin:0"') + '</td>' +
          '<td style="min-width:150px">' + (r.mkOf ? bars([{ label: '', value: p2, text: r.mk + '/' + r.mkOf, tone: 'deep' }], { max: 100 }).replace('class="bar"', 'class="bar" style="grid-template-columns:0 1fr 52px;margin:0"') : '<span class="muted small">Not marked yet</span>') + '</td>' +
          '<td>' + (r.com ? '<span class="badge neutral"><i class="fas fa-comment"></i>' + r.com + '</span>' : '<span class="muted small">-</span>') + '</td></tr>';
      }).join('') : '<tr><td colspan="5"><div class="empty">No work set in the last ' + D.PENDING_DAYS + ' days.</div></td></tr>') + '</tbody></table></div></div>';
    el.innerHTML = h2;
    el.querySelector('[data-back]').onclick = function () { state.cid = null; staffDiary(el, classesList, state, adminSide); };
    el.querySelectorAll('[data-w]').forEach(function (tr) { tr.onclick = function () { diaryWorkModal(d.work[tr.dataset.w], fam); }; });
  }
  function diaryWorkModal(w, fam) {
    modal({ title: w.title, sub: D.classLabel(D.cls(w.classId)) + ' · set ' + when(w.setAt), wide: true, body: function (el) {
      var f = fam.filter(function (x) { return D.canSee(w, x.s.id); });
      el.innerHTML = '<div class="tblwrap"><table class="tbl"><thead><tr><th>Student</th><th>Parent</th><th>Saw the work</th><th>Saw the marking</th><th>Comment</th></tr></thead><tbody>' + f.map(function (x) {
        var st = D.diaryOf(x.p.id, x.s.id, w);
        var via = function (r) { return r.via === 'download' ? ' · downloaded' : r.via === 'all' ? ' · mark all' : ''; };
        return '<tr><td><b>' + esc(x.s.name) + '</b></td><td>' + esc(x.p.name) + '</td>' +
          '<td>' + (st.posted ? '<span class="badge good"><i class="fas fa-check"></i>' + when(st.posted.at) + '</span><div class="muted small">' + via(st.posted).replace(' · ', '') + '</div>' : '<span class="badge warn">Not yet</span>') + '</td>' +
          '<td>' + (!st.isMarked ? '<span class="muted small">Not marked</span>' : st.marked ? '<span class="badge good"><i class="fas fa-check"></i>' + when(st.marked.at) + '</span>' : '<span class="badge warn">Not yet</span>') + '</td>' +
          '<td class="small">' + (st.comment ? '<div class="quote" style="margin:0">' + esc(st.comment) + '</div>' : '<span class="muted">-</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    } });
  }

  /* ---------- opening a portal ---------- */
  var PORTALS = {
    home: { label: 'School website', icon: 'fa-globe', page: '/demo/home' },
    admin: { label: 'Admin portal', icon: 'fa-user-shield', page: '/demo/admin' },
    tutor: { label: 'Tutor portal', icon: 'fa-chalkboard-user', page: '/demo/tutor' },
    student: { label: 'Student portal', icon: 'fa-user-graduate', page: '/demo/student' },
    parent: { label: 'Parent portal', icon: 'fa-people-roof', page: '/demo/parent' }
  };
  function portalUrl(p, asId) {
    if (p === 'home') return '/demo/home';
    if (asId && D.openAs(p, asId)) return PORTALS[p].page;
    if (D.me(p)) return PORTALS[p].page;
    if (D.openAs(p)) return PORTALS[p].page;
    return '/demo/login?as=' + p;
  }
  function leftText() { var ms = D.timeLeft(), h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000); return h ? h + 'h ' + ('0' + m).slice(-2) + 'm' : m + ' min'; }
  function endDemo() {
    ask('End this demo?', 'Every account, class, mark and message in this demo school will be deleted from this browser now. This cannot be undone.', 'Delete everything', function () { D.wipe(); location.href = '/demo?ended=1'; }, true);
  }
  /* The strip on every demo page: school, time left, Portals menu, End demo. */
  function demoBar(current) {
    if (window.top !== window) { document.body.classList.add('framed'); return null; } /* inside /demo/story */
    var d = D.get(), bar = document.createElement('div');
    bar.className = 'dz-bar';
    bar.innerHTML = '<span class="tag">Demo</span><b>' + esc(d.school.name) + '</b><span class="clock"><i class="fas fa-hourglass-half"></i><span data-left></span> left, then everything is deleted</span><span class="tick" aria-live="off"></span><span class="sp"></span>' +
      '<button type="button" data-live aria-pressed="true"></button><a class="b" href="/demo/story"><i class="fas fa-play"></i>Guided story</a><a class="b go-next" href="/demo/next">Get this for your school</a>' +
      '<button type="button" data-portals><i class="fas fa-table-cells-large"></i>Portals <i class="fas fa-chevron-down" style="font-size:.6rem"></i></button><button type="button" data-end><i class="fas fa-trash-can"></i>End demo</button>';
    document.body.insertBefore(bar, document.body.firstChild);
    var tick = function () { if (!D.get()) return; bar.querySelector('[data-left]').textContent = leftText(); bar.style.background = D.timeLeft() < 15 * 60000 ? '#9a3412' : ''; };
    tick(); setInterval(tick, 20000);
    bar.querySelector('[data-end]').onclick = endDemo;
    /* The school keeps working by itself; the strip says what just happened, and can stop it. */
    var lb = bar.querySelector('[data-live]'), tk = bar.querySelector('.tick'), lastLog = d.log[0] && d.log[0].at;
    var liveBtn = function () { var on = PZLive.pulse.on(); lb.innerHTML = '<i class="fas ' + (on ? 'fa-pause' : 'fa-play') + '"></i>' + (on ? 'School is live' : 'School is paused'); lb.setAttribute('aria-pressed', on); lb.classList.toggle('on', on); };
    lb.onclick = function () { PZLive.pulse.set(!PZLive.pulse.on()); liveBtn(); };
    liveBtn(); PZLive.pulse.start();
    D.onChange(function () { var x = D.get() && D.get().log[0]; if (!x || x.at === lastLog) return; lastLog = x.at; tk.innerHTML = '<i class="fas ' + esc(x.icon) + '"></i>' + esc(x.text); tk.classList.remove('in'); void tk.offsetWidth; tk.classList.add('in'); });
    var menu = null;
    bar.querySelector('[data-portals]').onclick = function (e) {
      e.stopPropagation();
      if (menu) { menu.remove(); menu = null; return; }
      menu = document.createElement('div');
      menu.className = 'dz-menu';
      var dd = D.get();
      menu.innerHTML = Object.keys(PORTALS).map(function (k) {
        var who = k === 'home' ? 'Public homepage' : (D.me(k) ? 'Signed in: ' + D.me(k).name : dd.people[dd.featured[k]].name);
        return '<a href="#" data-p="' + k + '"' + (k === current ? ' style="background:var(--sage)"' : '') + '><i class="fas ' + PORTALS[k].icon + '"></i><span>' + PORTALS[k].label + '<small>' + esc(who) + '</small></span></a>';
      }).join('') + '<a href="/demo"><i class="fas fa-key"></i><span>All logins<small>Demo setup page</small></span></a>';
      bar.appendChild(menu);
      menu.querySelectorAll('[data-p]').forEach(function (a) { a.onclick = function (ev) { ev.preventDefault(); location.href = portalUrl(a.dataset.p); }; });
    };
    document.addEventListener('click', function () { if (menu) { menu.remove(); menu = null; } });
    return bar;
  }

  /* ---------- the portal shell ---------- */
  /* shell({ portal, label, nav: [{ id, label, icon }], views: { id: fn(el, ctx) }, badge(id), sub(id), pre(el, ctx) }) */
  function shell(cfg) {
    if (!D.guard()) return null;
    var me = D.me(cfg.portal);
    if (!me) { location.replace('/demo/login?as=' + cfg.portal); return null; }
    var d = D.get();
    document.title = cfg.label + ' · ' + d.school.name;
    demoBar(cfg.portal);
    var app = document.createElement('div');
    app.className = 'app';
    app.innerHTML = '<aside class="sidebar"><div class="brand">' + logo(42) + '<div><b>' + esc(d.school.name) + '</b><small>' + esc(cfg.label) + '</small></div></div><nav></nav><button class="signout" type="button"><i class="fas fa-arrow-right-from-bracket"></i> Sign out</button></aside>' +
      '<main class="main"><div class="topbar"><div class="t"><h1></h1><p></p></div><div style="position:relative"><button class="bellbtn" type="button" aria-label="Notifications"><i class="fas fa-bell"></i></button></div><div class="me">' + avatar(me.name, true) + '<span>' + esc(me.name) + '</span></div></div><div class="pre"></div><div class="viewhost"></div></main>';
    document.body.appendChild(app);
    var nav = app.querySelector('nav'), host = app.querySelector('.viewhost'), pre = app.querySelector('.pre');
    var ctx = { me: me, state: {}, current: null, go: go, refresh: render, portal: cfg.portal };
    cfg.nav.forEach(function (n) { ctx.state[n.id] = {}; });
    nav.innerHTML = cfg.nav.map(function (n) { return '<button class="nav-item" type="button" data-v="' + n.id + '"><i class="fas ' + n.icon + '"></i><span>' + esc(n.label) + '</span></button>'; }).join('');
    nav.querySelectorAll('.nav-item').forEach(function (b) { b.onclick = function () { go(b.dataset.v, true); }; });
    app.querySelector('.signout').onclick = function () { D.logout(cfg.portal); location.href = '/demo/login?as=' + cfg.portal; };

    var fresh = true, keep = keeper(host);
    function go(id, reset) {
      fresh = true;
      if (!cfg.views[id]) id = cfg.nav[0].id;
      if (reset) ctx.state[id] = {};
      if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
      ctx.current = id;
      render();
      window.scrollTo(0, 0);
    }
    function render() {
      if (!D.get()) return;
      ctx.me = D.me(cfg.portal);
      if (!ctx.me) { location.replace('/demo/login?as=' + cfg.portal); return; }
      var id = ctx.current, n = cfg.nav.filter(function (x) { return x.id === id; })[0];
      nav.querySelectorAll('.nav-item').forEach(function (b) {
        b.classList.toggle('active', b.dataset.v === id);
        var c = cfg.badge ? cfg.badge(b.dataset.v, ctx) : 0, nb = b.querySelector('.nb');
        if (c && !nb) { nb = document.createElement('span'); nb.className = 'nb'; b.appendChild(nb); }
        if (nb) { if (c) nb.textContent = c > 99 ? '99+' : c; else nb.remove(); }
      });
      app.querySelector('.topbar h1').textContent = n.title || n.label;
      app.querySelector('.topbar p').textContent = cfg.sub ? cfg.sub(id, ctx) : '';
      if (cfg.pre) cfg.pre(pre, ctx);
      var y = window.scrollY;
      keep(function () { host.innerHTML = '<div class="view' + (fresh ? ' fresh' : '') + '"></div>'; cfg.views[id](host.firstChild, ctx); });
      fresh = false;
      host.querySelectorAll('[data-go]').forEach(function (x) { x.addEventListener('click', function () { go(x.dataset.go, true); }); });
      window.scrollTo(0, y);
      bellCount();
    }

    /* Bell */
    var bellBtn = app.querySelector('.bellbtn'), pop = null;
    function bellCount() {
      var n = D.notes(ctx.me.id).filter(function (x) { return !x.read; }).length, nb = bellBtn.querySelector('.nb');
      if (n && !nb) { nb = document.createElement('span'); nb.className = 'nb'; bellBtn.appendChild(nb); }
      if (nb) { if (n) nb.textContent = n > 99 ? '99+' : n; else nb.remove(); }
    }
    bellBtn.onclick = function (e) {
      e.stopPropagation();
      if (pop) { pop.remove(); pop = null; return; }
      var list = D.notes(ctx.me.id).slice(0, 30);
      pop = document.createElement('div');
      pop.className = 'bellpop';
      pop.innerHTML = '<div class="hd"><span>Notifications</span>' + (list.some(function (x) { return !x.read; }) ? '<button class="btn ghost sm" data-all>Mark all read</button>' : '') + '</div>' +
        (list.length ? list.map(function (x) { return '<div class="it' + (x.read ? '' : ' unread') + '" data-view="' + esc(x.view) + '"><i class="fas ' + esc(x.icon) + '"></i><div><b>' + esc(x.title) + '</b><span>' + esc(x.body) + '</span><small>' + ago(x.at) + '</small></div></div>'; }).join('') : '<div class="empty">Nothing new.</div>');
      bellBtn.parentNode.appendChild(pop);
      pop.addEventListener('click', function (ev) { ev.stopPropagation(); });
      var all = pop.querySelector('[data-all]');
      if (all) all.onclick = function () { D.readNotes(ctx.me.id); pop.remove(); pop = null; };
      pop.querySelectorAll('.it').forEach(function (it) { it.onclick = function () { pop.remove(); pop = null; D.readNotes(ctx.me.id); if (it.dataset.view && cfg.views[it.dataset.view]) go(it.dataset.view, true); }; });
    };
    document.addEventListener('click', function () { if (pop) { pop.remove(); pop = null; } });

    var late = false;
    D.onChange(function () { if (!D.get()) return; if (typing(host)) { late = true; return; } render(); });
    host.addEventListener('focusout', function () { if (late) setTimeout(function () { if (late && !typing(host)) { late = false; render(); } }, 400); });
    window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (h && h !== ctx.current) go(h, true); });
    go(location.hash.slice(1) || cfg.nav[0].id);
    document.body.classList.add('ready');
    return ctx;
  }

  var api = {
    esc: esc, day: day, dayLong: dayLong, time: time, when: when, ago: ago, initials: initials, avatar: avatar, plural: plural,
    subjectIcon: subjectIcon, KIND: KIND, logo: logo, toast: toast, modal: modal, ask: ask,
    paperPdf: paperPdf, viewPaper: viewPaper, downloadPaper: downloadPaper, files: files,
    stats: stats, bars: bars, ring: ring, cols: cols, subjectCard: subjectCard, badge: badge, gradeBadge: gradeBadge, pills: pills, onPills: onPills,
    timetable: timetable, threadHtml: threadHtml, staffDiary: staffDiary, PORTALS: PORTALS, portalUrl: portalUrl, demoBar: demoBar, endDemo: endDemo, leftText: leftText, shell: shell
  };

  /* Every password box gets an eye button to show or hide what was typed. */
  function passwordEyes(root) {
    (root || document).querySelectorAll('input[type=password]:not([data-eye])').forEach(function (inp) {
      inp.setAttribute('data-eye', '1');
      var wrap = document.createElement('span');
      wrap.className = 'pw-wrap';
      inp.parentNode.insertBefore(wrap, inp);
      wrap.appendChild(inp);
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'pw-eye'; b.setAttribute('aria-label', 'Show password'); b.title = 'Show password';
      b.innerHTML = '<i class="fas fa-eye"></i>';
      b.onclick = function () {
        var show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        b.innerHTML = '<i class="fas ' + (show ? 'fa-eye-slash' : 'fa-eye') + '"></i>';
        b.title = show ? 'Hide password' : 'Show password'; b.setAttribute('aria-label', b.title);
        inp.focus();
      };
      wrap.appendChild(b);
    });
  }
  api.passwordEyes = passwordEyes;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { passwordEyes(); });
  else passwordEyes();
  return api;
})();
