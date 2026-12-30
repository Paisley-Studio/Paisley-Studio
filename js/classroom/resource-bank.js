/* =========================================================
   LEARNING RESOURCES BANK
   ---------------------------------------------------------
   Inside Resources. Questions by subject and topic, past papers, and what was drawn for homework.
     ResourceBank.mount(host, { role: 'admin'|'tutor', uid, name, subjects, teaching, onBack })
     ResourceBank.draw({ cls, topicTitle })      -> Promise of a drawing, or null     (the homework form)
     ResourceBank.keep(drawing, { cls, aid, title, topicId, topicTitle, uid, name })   once the homework is saved

   Firestore  resourceBank/{id}       kind: topic | paper          (functions/resource-bank.js has the shape)
              resourceBankSets/{id}   a drawing: its questions, its marking scheme file, and if tutors have it
              classroomResources/rb_{setId}   the marking scheme once tutors have it
   Needs bank-paper.js. The database rules keep every answer away from students.
========================================================= */
(function (global) {
  'use strict';
  var P = global.BankPaper, MAX_FILE = 25 * 1024 * 1024;
  function db() { return firebase.firestore(); }
  function now() { return firebase.firestore.FieldValue.serverTimestamp(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(n) { return '<i class="fas ' + n + '" aria-hidden="true"></i>'; }
  function btn(a, icon, label, cls, more) { return '<button type="button" class="rb-b' + (cls ? ' ' + cls : '') + '" data-a="' + a + '"' + (more || '') + '>' + (icon ? ic(icon) + ' ' : '') + label + '</button>'; }
  function marks(q) { return q.parts.reduce(function (a, p) { return a + p.m; }, 0); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function toast(t, k) { if (global.PaisleyUI) PaisleyUI.toast(t, k || 'success'); }
  function sure(t, o) { return global.PaisleyUI ? PaisleyUI.confirm(t, o || {}) : Promise.resolve(confirm(t)); }
  function wrong(e) { console.error('resource bank:', e); return e && e.code === 'permission-denied' ? 'You do not have permission to do that.' : (e && e.message) || 'Something went wrong. Try again.'; }
  function boardName(b) { return typeof lmzBoardLabel === 'function' ? lmzBoardLabel(b) : ({ cambridge: 'Cambridge', edexcel: 'Pearson Edexcel', oxford_aqa: 'Oxford AQA' })[b] || b; }
  function subjectName(id) { return typeof lmzSubjectLabel === 'function' ? lmzSubjectLabel(id) : id; }
  function link(u) { u = String(u || '').trim(); if (u && !/^https?:\/\//i.test(u)) u = 'https://' + u; return /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(u) ? u : ''; }
  function clean(n) { return String(n).replace(/[^\w\- ]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Paper'; }
/* Curriculum, key stage and year of a subject. CBC subjects have grades and bands, and no exam board. */
  function cbc(id) { return /^cbc-/.test(String(id || '')); }
  function stageOf(id, year) { var y = Number(year), Y = global.LMZ_KEY_STAGE_YEARS || {}; return (cbc(id) ? [21, 22, 23, 24] : [2, 3, 4, 5]).filter(function (k) { return (Y[k] || []).indexOf(y) >= 0; })[0] || 0; }
  function stageText(k) { return (k > 20 ? (global.CBC_BANDS || [])[k - 21] : (global.KEY_STAGES || [])[k - 2]) || ''; }
  function keyStageOf(year, id) { return stageText(stageOf(id, year)); }
  function yearText(id, y) { return (cbc(id) ? 'Grade ' : 'Year ') + y; }
  function place(r) { return yearText(r.subjectId, r.year) + (cbc(r.subjectId) ? '' : ', ' + boardName(r.board)); }
  var LEVELS = ['', 'Foundation', 'Standard', 'Challenge'];

  var CSS = '.rb{color:var(--ink,#263331);font-family:inherit}.rb *{box-sizing:border-box}.rb h2{margin:0;font-size:1.25rem;font-weight:800}.rb h3{margin:0;font-size:1rem;font-weight:800}.rb p{margin:0}.rb-top{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;margin-bottom:1rem}.rb-top>div{flex:1;min-width:200px}.rb-top p,.rb-soft{color:var(--muted,#5A6E6A);font-size:.84rem;line-height:1.5}' +
    '.rb-b{min-height:36px;display:inline-flex;align-items:center;justify-content:center;gap:.4rem;padding:.35rem .75rem;border:1px solid var(--line,#D5E4E0);border-radius:8px;background:var(--surface,#fff);color:var(--ink,#263331);font:700 .82rem inherit;font-family:inherit;cursor:pointer;text-decoration:none;white-space:nowrap}.rb-b:hover{border-color:var(--brand,#55BFB3);background:var(--paper,#F1F9F7)}.rb-b:focus-visible,.rb-row:focus-visible{outline:2px solid var(--brand,#55BFB3);outline-offset:2px}.rb-b.go{background:var(--brand-deep,#245F5A);border-color:var(--brand-deep,#245F5A);color:#fff}.rb-b.go:hover{background:#1B4B47}.rb-b.red{color:#b8362a}.rb-b.sm{min-height:30px;font-size:.76rem;padding:.2rem .55rem}.rb-b:disabled{opacity:.5;cursor:not-allowed}.rb-b.bare{border-color:transparent;background:none}' +
    '.rb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:.8rem}' +
    '.rb-filter{display:flex;flex-wrap:wrap;gap:.8rem;align-items:flex-end;padding:.9rem 1rem;margin-bottom:1.1rem;border:1px solid var(--line,#D5E4E0);border-radius:10px;background:var(--surface,#fff)}.rb-filter label,.rb-filter .cur{display:flex;flex-direction:column;gap:.3rem;flex:1 1 150px;min-width:0}.rb-filter .cur{flex:0 0 auto}.rb-filter .find{flex:1.4 1 170px}.rb-filter span{font-size:.76rem;font-weight:700;color:var(--muted,#5A6E6A)}.rb-filter :is(select,input){width:100%}.rb-count{display:flex;align-items:center;gap:.7rem;min-height:32px;margin-bottom:.7rem;font-size:.92rem}' +
    '.rb-grid.wide{grid-template-columns:repeat(auto-fill,minmax(270px,1fr))}.rb-card{display:flex;flex-direction:column;gap:.8rem;align-items:stretch;text-align:left;padding:1rem;border:1px solid var(--line,#D5E4E0);border-radius:10px;background:var(--surface,#fff);color:inherit;font-family:inherit;cursor:pointer}.rb-card:hover{border-color:var(--brand,#55BFB3);background:var(--paper,#F1F9F7)}.rb-card:focus-visible{outline:2px solid var(--brand,#55BFB3);outline-offset:2px}.rb-card .hd{display:flex;align-items:center;gap:.8rem}.rb-card .hd>span{flex:1;min-width:0}.rb-card .hd>i:first-child{width:44px;height:44px;flex:none;display:grid;place-items:center;border-radius:9px;background:var(--brand-deep,#245F5A);color:#fff;font-size:1.1rem}.rb-card .hd>i:last-child{color:var(--muted,#5A6E6A);font-size:.8rem}.rb-card .hd b{display:block;font-size:1.02rem;line-height:1.3}.rb-card small{color:var(--muted,#5A6E6A);font-size:.8rem;font-weight:600}.rb-card .nums{display:grid;grid-template-columns:repeat(3,1fr);border-top:1px solid var(--line,#D5E4E0);padding-top:.7rem}.rb-card .nums span{font-size:.76rem;font-weight:600;color:var(--muted,#5A6E6A)}.rb-card .nums b{display:block;font-size:1.2rem;line-height:1.25;color:var(--brand-deep,#245F5A)}.rb-card .rb-tag{align-self:flex-start}' +
    '.rb-more{margin-top:1.4rem;border-top:1px solid var(--line,#D5E4E0);padding-top:.9rem}.rb-more summary{cursor:pointer;font-weight:700;font-size:.88rem;color:var(--muted,#5A6E6A)}.rb-more>div{display:flex;flex-wrap:wrap;gap:.45rem;margin-top:.8rem}' +
    '.rb-bar{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin-bottom:1rem}.rb-seg{display:inline-flex;border:1px solid var(--line,#D5E4E0);border-radius:8px;overflow:hidden;background:var(--surface,#fff)}.rb-seg button{border:0;border-left:1px solid var(--line,#D5E4E0);background:none;min-height:36px;padding:0 .8rem;font:700 .82rem inherit;font-family:inherit;color:inherit;cursor:pointer;white-space:nowrap}.rb-seg button:first-child{border-left:0}.rb-seg button[aria-pressed=true]{background:var(--brand-deep,#245F5A);color:#fff}.rb select,.rb input:not([type=checkbox]):not([type=radio]),.rb textarea{border:1px solid var(--line,#D5E4E0);border-radius:8px;min-height:36px;padding:.4rem .6rem;font:600 .86rem inherit;font-family:inherit;color:inherit;background:var(--surface,#fff);max-width:100%}.rb textarea{width:100%;line-height:1.5;resize:vertical}.rb :is(select,input,textarea):focus{outline:2px solid var(--brand,#55BFB3);outline-offset:0}' +
    '.rb-list{border:1px solid var(--line,#D5E4E0);border-radius:10px;background:var(--surface,#fff);overflow:hidden}.rb-row{display:flex;align-items:center;gap:.8rem;width:100%;padding:.75rem .9rem;border:0;border-top:1px solid var(--line,#D5E4E0);background:none;text-align:left;color:inherit;font-family:inherit}.rb-row:first-child{border-top:0}button.rb-row{cursor:pointer}button.rb-row:hover{background:var(--paper,#F1F9F7)}.rb-row>div:not(.end){flex:1;min-width:0}.rb-row b{display:block;font-size:.92rem;overflow-wrap:anywhere}.rb-row small{color:var(--muted,#5A6E6A);font-size:.78rem;font-weight:600}.rb-row .end{display:flex;gap:.4rem;align-items:center;flex-wrap:wrap;justify-content:flex-end}' +
    '.rb-tag{display:inline-flex;align-items:center;gap:.3rem;font-size:.72rem;font-weight:700;padding:.12rem .5rem;border-radius:6px;background:var(--sage,#E5F2EF);color:var(--brand-deep,#245F5A);white-space:nowrap}.rb-tag.amber{background:#FFF4DC;color:#8A5A00}.rb-tag.good{background:#DFF3E7;color:#1d6f45}.rb-tag.plain{background:#EEF1F0;color:#4b5c59}' +
    '.rb-q{padding:1rem;border:1px solid var(--line,#D5E4E0);border-radius:10px;background:var(--surface,#fff);margin-bottom:.7rem}.rb-q header{display:flex;align-items:center;gap:.4rem;flex-wrap:wrap;margin-bottom:.6rem}.rb-q header>b{width:26px;height:26px;display:grid;place-items:center;border-radius:6px;background:var(--brand-deep,#245F5A);color:#fff;font-size:.8rem}.rb-q header .sp{flex:1}.rb-stem,.rb-part{font-size:.94rem;line-height:1.65;font-weight:500}.rb-part{display:flex;gap:.6rem;margin-top:.45rem}.rb-part>span:nth-child(2){flex:1}.rb-part>b{color:var(--brand-deep,#245F5A)}.rb-ans{margin-top:.8rem;background:var(--paper,#F1F9F7);border-radius:8px;padding:.7rem .9rem;font-size:.86rem;line-height:1.6}.rb-ans[hidden]{display:none}.rb-ans div{display:grid;grid-template-columns:minmax(120px,1fr) 2fr;gap:.8rem;padding:.35rem 0;border-top:1px solid var(--line,#D5E4E0)}.rb-ans div:first-child{border-top:0}.rb-ans ul{margin:0;padding:0;list-style:none}.rb-ans li b{color:var(--brand-deep,#245F5A);display:inline-block;width:30px}' +
    '.rb-none{text-align:center;padding:2.2rem 1rem;border:1px dashed var(--line,#D5E4E0);border-radius:10px;color:var(--muted,#5A6E6A);font-weight:600;font-size:.9rem;line-height:1.6}.rb-none .rb-b{margin-top:.8rem}.rb-err{color:#b8362a;font-weight:700;font-size:.82rem}.rb-err:empty{display:none}' +
    '.rb-ov{position:fixed;inset:0;z-index:9600;background:rgba(20,40,38,.55);display:flex;align-items:center;justify-content:center;padding:1rem}.rb-md{background:var(--surface,#fff);border-radius:12px;width:min(640px,100%);max-height:calc(100dvh - 2rem);display:flex;flex-direction:column;box-shadow:0 24px 60px rgba(20,60,56,.35);overflow:hidden}.rb-md.big{width:min(1180px,100%);height:calc(100dvh - 2rem)}.rb-md>header,.rb-md>footer{display:flex;align-items:center;gap:.6rem;padding:.8rem 1rem;border-bottom:1px solid var(--line,#D5E4E0)}.rb-md>header h2{flex:1;font-size:1.05rem}.rb-md>footer{border:0;border-top:1px solid var(--line,#D5E4E0);flex-wrap:wrap;justify-content:flex-end}.rb-md>footer .rb-err,.rb-md>footer .rb-soft{margin-right:auto}.rb-md>main{flex:1;overflow:auto;padding:1rem;min-height:0}.rb-f{margin-bottom:.8rem}.rb-f>label,.rb-f>b{display:block;font-weight:700;font-size:.82rem;margin-bottom:.3rem}.rb-f :is(input:not([type=checkbox]):not([type=radio]),select){width:100%!important}.rb-2{display:grid;grid-template-columns:1fr 1fr;gap:.8rem}.rb-tick{display:flex;gap:.55rem;align-items:flex-start;font-weight:600;font-size:.86rem;line-height:1.45;cursor:pointer}.rb-tick input{margin:.15rem 0 0;width:17px;height:17px;flex:none;accent-color:var(--brand-deep,#245F5A)}' +
    '.rb-draw{display:grid;grid-template-columns:1fr 330px;height:100%;padding:0!important}.rb-draw>section{overflow:auto;padding:1rem;min-height:0}.rb-draw>aside{overflow:auto;border-left:1px solid var(--line,#D5E4E0);background:var(--paper,#F1F9F7);padding:1rem;min-height:0}.rb-sum{display:grid;grid-template-columns:repeat(3,1fr);gap:.4rem;margin:.6rem 0 .9rem}.rb-sum div{background:var(--surface,#fff);border:1px solid var(--line,#D5E4E0);border-radius:8px;padding:.5rem;text-align:center;font-size:.72rem;font-weight:700;color:var(--muted,#5A6E6A)}.rb-sum b{display:block;font-size:1.15rem;color:var(--brand-deep,#245F5A)}.rb-pick{background:var(--surface,#fff);border:1px solid var(--line,#D5E4E0);border-radius:8px;padding:.55rem .6rem;margin-bottom:.4rem;font-size:.82rem;line-height:1.45;animation:rbin .22s ease-out}.rb-pick>div:first-child{display:flex;align-items:center;gap:.3rem}.rb-pick>div:first-child b{flex:1;min-width:0}.rb-pick .rb-b{min-height:26px;min-width:26px;padding:0}.rb-pick ul{margin:.3rem 0 0;padding:0;list-style:none;color:var(--muted,#5A6E6A)}.rb-q.on{border-color:var(--brand-deep,#245F5A);background:var(--paper,#F1F9F7)}@keyframes rbin{from{opacity:0;transform:translateY(-6px)}}@media(prefers-reduced-motion:reduce){.rb-pick{animation:none}}' +
    '.rb iframe{width:100%;height:100%;border:0;display:block}@media(max-width:820px){.rb-draw{display:block;overflow:auto!important}.rb-draw>section,.rb-draw>aside{overflow:visible}.rb-draw>aside{border-left:0;border-top:1px solid var(--line,#D5E4E0)}}@media(max-width:560px){.rb-filter{padding:.8rem;gap:.6rem}.rb-filter label{flex:1 1 40%}.rb-filter .cur,.rb-filter .find{flex:1 1 100%}.rb-filter .rb-seg button{flex:1}.rb-ov{padding:0}.rb-md,.rb-md.big{width:100%;height:100dvh;max-height:none;border-radius:0}.rb-2{grid-template-columns:1fr}.rb-row{flex-wrap:wrap}.rb-ans div{grid-template-columns:1fr;gap:.2rem}.rb-bar select{flex:1}}' + P.css;
  function style() { if (document.getElementById('rb-css')) return; var s = document.createElement('style'); s.id = 'rb-css'; s.textContent = CSS; document.head.appendChild(s); }

  /* ---------- small windows ---------- */
  function windowed(title, big) {
    style(); var ov = document.createElement('div'), before = document.activeElement; ov.className = 'rb rb-ov';
    ov.innerHTML = '<div class="rb-md' + (big ? ' big' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><header><h2>' + esc(title) + '</h2><button type="button" class="rb-b bare" data-x aria-label="Close">' + ic('fa-xmark') + '</button></header><main></main><footer></footer></div>';
    document.body.appendChild(ov);
    var w = { ov: ov, main: ov.querySelector('main'), foot: ov.querySelector('footer'), onclose: null, busy: false, close: function () { if (w.busy) return; document.removeEventListener('keydown', key, true); ov.remove(); if (before && before.focus) before.focus(); if (w.onclose) w.onclose(); } };
    function key(e) { if (e.key === 'Escape' && ov === [].slice.call(document.querySelectorAll('.rb-ov')).pop() && !document.querySelector('.pui-modal,.pui-overlay')) { e.stopPropagation(); w.close(); } }
    document.addEventListener('keydown', key, true); ov.querySelector('[data-x]').onclick = w.close; ov.querySelector('[data-x]').focus(); return w;
  }

  /* ---------- reading the bank ---------- */
  function read(d) {
    var v = Object.assign({ id: d.id }, d.data()); if (v.kind !== 'topic') { try { v.own = JSON.parse(v.data || '[]'); } catch (e) { v.own = []; } return v; }
    try { v.qs = JSON.parse(v.data || '[]'); } catch (e) { v.qs = []; } v.checked = v.checked || []; v.links = v.links || []; return v;
  }
  async function load(o) {
    if (o.role === 'admin') { var c = db().collection('resourceBank'), s = await (o.subjectId ? c.where('subjectId', '==', o.subjectId) : c).get(); return s.docs.map(read); }
    var ids = typeof lmzTutorSubjectKeys === 'function' ? lmzTutorSubjectKeys({ teaching: o.teaching, subjects: o.subjects, keyStages: o.keyStages }) : o.subjects || [];
    var all = await Promise.all(ids.map(function (id) { return db().collection('resourceBank').where('subjectId', '==', id).where('tutors', '==', true).get(); }));
    return [].concat.apply([], all.map(function (s) { return s.docs.map(read); })).filter(function (r) { return !Array.isArray(o.teaching) || typeof lmzTutorCovers !== 'function' || lmzTutorCovers({ teaching: o.teaching, subjects: o.subjects, keyStages: o.keyStages }, r.subjectId, keyStageOf(r.year, r.subjectId), r.year, r.board); });
  }
  function byId(rows) { var m = {}; rows.forEach(function (r) { (r.qs || []).forEach(function (q) { m[q.id] = q; }); }); return m; }
  function inOrder(a, b) { return (a.year || 0) - (b.year || 0) || (a.order || 99) - (b.order || 99) || String(a.topic || a.title).localeCompare(String(b.topic || b.title)); }

  /* ---------- a question on the page ---------- */
  function questionHtml(q, n, tools, o) {
    o = o || {}; var many = q.parts.length > 1;
    return '<article class="rb-q' + (o.on ? ' on' : '') + '" data-q="' + esc(q.id) + '"><header><b>' + n + '</b><span class="rb-tag">' + esc(q.sub || 'Question') + '</span><span class="rb-tag plain">' + LEVELS[q.level || 1] + '</span><span class="rb-tag plain">' + ic('fa-calculator') + (q.calc ? ' Calculator' : ' No calculator') + '</span><span class="rb-tag plain">' + plural(marks(q), 'mark') + '</span>' + (o.unchecked ? '<span class="rb-tag amber">Not checked yet</span>' : '') + '<span class="sp"></span>' + (tools || '') + '</header>' +
      (q.stem ? '<div class="rb-stem">' + P.html(q.stem) + '</div>' : '') + P.figHtml(q.fig) + q.parts.map(function (p, i) { return '<div class="rb-part">' + (many ? '<b>(' + 'abcdefgh'[i] + ')</b>' : '<b></b>') + '<span>' + P.html(p.t) + '</span><b>[' + p.m + ']</b></div>'; }).join('') +
      '<div class="rb-ans" hidden>' + q.parts.map(function (p, i) { return '<div><b>' + (many ? '(' + 'abcdefgh'[i] + ') ' : '') + P.html(p.a) + '</b><ul>' + p.s.map(function (l) { return '<li><b>' + esc(l.slice(0, 2)) + '</b>' + P.html(l.slice(3)) + '</li>'; }).join('') + '</ul></div>'; }).join('') + '</div></article>';
  }
  var ANSWERS = btn('ans', 'fa-key', 'Marking scheme', 'sm', ' aria-expanded="false"');
  function flip(t) { var a = t.closest('.rb-q').querySelector('.rb-ans'); a.hidden = !a.hidden; t.setAttribute('aria-expanded', String(!a.hidden)); }

  /* ---------- PDFs ---------- */
  function specOf(o, scheme) {
    var need = o.questions.some(function (q) { return q.calc; });
    return { scheme: scheme, head: o.head, title: o.title, sub: yearText(o.subjectId, o.year) + '  |  ' + (cbc(o.subjectId) ? 'CBC' : boardName(o.board)) + '  |  Original Paisley Studio questions', questions: o.questions,
      cells: [['Subject', o.subjectName], [cbc(o.subjectId) ? 'Grade' : 'Year', String(o.year)], cbc(o.subjectId) ? ['Curriculum', 'CBC'] : ['Board', boardName(o.board)], ['Marks', String(P.total(o.questions))]].concat(o.minutes ? [['Time', o.minutes + ' minutes']] : [], [['Calculator', need ? 'Allowed' : 'Not allowed']]) };
  }
  async function pdfFile(o, scheme) { var b = await P.pdf(specOf(o, scheme)); return new File([b], clean(o.title) + (scheme ? ' - Marking scheme' : '') + '.pdf', { type: 'application/pdf' }); }
  async function showPdf(t, o, scheme) {
    var was = t.innerHTML; t.disabled = true; t.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Making it';
    try {
      var f = await pdfFile(o, scheme), u = URL.createObjectURL(f), w = windowed(f.name.replace(/\.pdf$/, ''), true); w.main.style.padding = 0; w.main.innerHTML = '<iframe src="' + u + '" title="' + esc(f.name) + '"></iframe>';
      w.foot.innerHTML = '<a class="rb-b go" href="' + u + '" download="' + esc(f.name) + '">' + ic('fa-download') + ' Download</a>'; w.onclose = function () { setTimeout(function () { URL.revokeObjectURL(u); }, 5000); };
    } catch (e) { toast(wrong(e), 'error'); }
    t.disabled = false; t.innerHTML = was;
  }
  function put(path, file) { var r = firebase.storage().ref(path); return r.put(file, { contentType: file.type || 'application/octet-stream' }).then(function () { return r.getDownloadURL(); }).then(function (u) { return { name: file.name, url: u, storagePath: path, size: file.size, type: file.type || '' }; }); }

  /* =====================================================
     The bank in Resources
  ===================================================== */
  function mount(host, o) {
    style(); var admin = o.role === 'admin', rows = [], sets = null, S = { subject: '', tab: 'topic', topic: '', cur: '', ks: '', year: '', board: '', find: '' }, FILTERS = ['cur', 'ks', 'year', 'board', 'find'];
    host.className = 'rb'; host.innerHTML = '<div class="rb-none"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Opening the bank</div>';
    function refresh() { return load(o).then(function (r) { rows = r.sort(inOrder); draw(); }).catch(function (e) { host.innerHTML = '<div class="rb-none">' + esc(wrong(e)) + '</div>'; }); }
    function fits(r) { return (!S.cur || (S.cur === 'cbc') === cbc(r.subjectId)) && (!S.ks || String(stageOf(r.subjectId, r.year)) === S.ks) && (!S.year || String(r.year) === S.year) && (!S.board || !cbc(r.subjectId) && r.board === S.board); }
    function here() { return rows.filter(function (r) { return r.subjectId === S.subject && fits(r); }); }
    function filtered() { return FILTERS.some(function (k) { return S[k]; }); }
    function row(id) { return rows.filter(function (r) { return r.id === id; })[0]; }
    function top(back, title, text, right) { return '<div class="rb-top">' + btn(back, 'fa-arrow-left', 'Back', 'bare') + '<div><h2>' + title + '</h2>' + (text ? '<p>' + text + '</p>' : '') + '</div>' + (right || '') + '</div>'; }
    function draw() { if (S.topic && row(S.topic)) topicPage(); else if (S.subject) subjectPage(); else subjects(); }

    /* ---------- the first screen: filters, the subjects that have something, and the rest folded away ---------- */
    function mine() {
      var ids = admin ? (global.LMZ_SUBJECTS || []).filter(function (s) { return !/^tech-/.test(s.id); }).map(function (s) { return s.id; }) : (typeof lmzTutorSubjectKeys === 'function' ? lmzTutorSubjectKeys({ teaching: o.teaching, subjects: o.subjects, keyStages: o.keyStages }) : o.subjects || []).slice();
      rows.forEach(function (r) { if (ids.indexOf(r.subjectId) < 0) ids.push(r.subjectId); }); return ids;
    }
    function stagesOf(id) { var k = (global.LMZ_SUBJECTS || []).filter(function (s) { return s.id === id; })[0]; return k ? k.keyStages : []; }
    function filterBar(ids) {
      var both = ids.some(cbc) && !ids.every(cbc), only = S.cur || (both ? '' : ids.every(cbc) ? 'cbc' : 'brit'), Y = global.LMZ_KEY_STAGE_YEARS || {};
      var ks = uniq([].concat.apply([], ids.filter(function (id) { return !only || (only === 'cbc') === cbc(id); }).map(stagesOf))).filter(function (k) { return k < 30; }).sort(function (a, b) { return a - b; });
      var word = only === 'cbc' ? 'grade' : 'year', years = uniq([].concat.apply([], ks.filter(function (k) { return !S.ks || String(k) === S.ks; }).map(function (k) { return Y[k] || []; }))).sort(function (a, b) { return a - b; });
      function pick(k, label, any, L) { return '<label><span>' + label + '</span><select data-s="' + k + '"><option value="">' + any + '</option>' + L.map(function (l) { return '<option value="' + esc(l[0]) + '"' + (String(l[0]) === S[k] ? ' selected' : '') + '>' + esc(l[1]) + '</option>'; }).join('') + '</select></label>'; }
      return '<div class="rb-filter">' + (both ? '<div class="cur"><span>Curriculum</span><div class="rb-seg" role="group" aria-label="Curriculum">' + [['', 'All'], ['brit', 'British'], ['cbc', 'CBC']].map(function (c) { return '<button type="button" data-a="cur" data-id="' + c[0] + '" aria-pressed="' + (S.cur === c[0]) + '">' + c[1] + '</button>'; }).join('') + '</div></div>' : '') +
        pick('ks', only === 'cbc' ? 'Level' : 'Key stage', only === 'cbc' ? 'All levels' : 'All key stages', ks.map(function (k) { return [k, stageText(k).replace(/^CBC /, k > 20 && both && !only ? 'CBC ' : '')]; })) + pick('year', word === 'grade' ? 'Grade' : 'Year', 'All ' + word + 's', years.map(function (y) { return [y, (word === 'grade' ? 'Grade ' : !only ? 'Year or Grade ' : 'Year ') + y]; })) +
        (only === 'cbc' ? '' : pick('board', 'Exam board', 'All boards', LMZ_BOARDS.map(function (b) { return [b.id, b.label]; }))) + '<label class="find"><span>Subject or topic</span><input type="search" data-find placeholder="Search" value="' + esc(S.find) + '"></label></div>';
    }
    function subjects() { host.innerHTML = top('out', 'Learning Resources Bank', admin ? 'Exam questions, past papers and marking schemes. Tutors see only what you switch on for them.' : 'Exam questions, past papers and marking schemes for your subjects.', admin ? btn('packs', 'fa-box-open', 'Starter packs', 'go') : '') + filterBar(mine()) + '<div data-found></div>'; found(); }
    function found() {
      var q = S.find.trim().toLowerCase(), full = [], empty = [];
      mine().forEach(function (id) {
        if ((S.cur && (S.cur === 'cbc') !== cbc(id)) || (S.board && cbc(id))) return; var name = subjectName(id), hit = name.toLowerCase().indexOf(q) >= 0, R = rows.filter(function (r) { return r.subjectId === id && fits(r) && (hit || String(r.topic || r.title).toLowerCase().indexOf(q) >= 0); });
        if (R.length) return full.push({ id: id, name: name, R: R });
        var Y = global.LMZ_KEY_STAGE_YEARS || {}, st = stagesOf(id); if (hit && (!S.ks || st.map(String).indexOf(S.ks) >= 0) && (!S.year || st.some(function (k) { return (Y[k] || []).map(String).indexOf(S.year) >= 0; }))) empty.push({ id: id, name: name });
      });
      full.sort(function (a, b) { return a.name.localeCompare(b.name); }); empty.sort(function (a, b) { return a.name.localeCompare(b.name); });
      host.querySelector('[data-found]').innerHTML = '<div class="rb-count"><b>' + (full.length ? plural(full.length, 'subject') + ' with resources' : 'Nothing found') + '</b>' + (filtered() ? btn('clear', 'fa-xmark', 'Clear filters', 'sm') : '') + '</div>' +
        (full.length ? '<div class="rb-grid wide">' + full.map(function (s) {
          var T = s.R.filter(function (r) { return r.kind === 'topic'; }), n = T.reduce(function (a, r) { return a + r.qs.length; }, 0), left = T.reduce(function (a, t) { return a + t.qs.filter(function (k) { return t.checked.indexOf(k.id) < 0; }).length; }, 0), pp = s.R.length - T.length, at = uniq(s.R.map(place)), top3 = q ? T.filter(function (t) { return t.topic.toLowerCase().indexOf(q) >= 0; }) : [];
          return '<button type="button" class="rb-card" data-a="subject" data-id="' + esc(s.id) + '"><span class="hd">' + ic(iconOf(s.id)) + '<span><b>' + esc(s.name) + '</b><small>' + esc(at.slice(0, 2).join('. ')) + (at.length > 2 ? ' and ' + (at.length - 2) + ' more' : '') + '</small></span>' + ic('fa-chevron-right') + '</span><span class="nums"><span><b>' + T.length + '</b>' + (T.length === 1 ? 'topic' : 'topics') + '</span><span><b>' + n + '</b>' + (n === 1 ? 'question' : 'questions') + '</span><span><b>' + pp + '</b>' + (pp === 1 ? 'paper' : 'papers') + '</span></span>' + (top3.length && top3.length < T.length ? '<small>' + esc(top3.slice(0, 3).map(function (t) { return t.topic; }).join(', ')) + '</small>' : '') + (admin && left ? '<span class="rb-tag amber">' + left + ' to check</span>' : '') + '</button>';
        }).join('') + '</div>' : '<div class="rb-none">' + (filtered() ? 'No resources match these filters yet.' : admin ? 'The bank is empty. Start with a starter pack.' : 'The Studio Desk has not shared anything for your subjects yet.') + (admin && !filtered() ? '<br>' + btn('packs', 'fa-box-open', 'See the starter packs', 'go') : '') + '</div>') +
        (admin && empty.length ? '<details class="rb-more"' + (S.more ? ' open' : '') + '><summary>' + plural(empty.length, 'subject') + ' with nothing yet</summary><div>' + empty.map(function (s) { return '<button type="button" class="rb-b sm" data-a="subject" data-id="' + esc(s.id) + '">' + ic(iconOf(s.id)) + ' ' + esc(s.name) + '</button>'; }).join('') + '</div></details>' : '');
    }
    function iconOf(id) { var m = [['math', 'fa-square-root-variable'], ['physics', 'fa-atom'], ['chem', 'fa-flask'], ['bio', 'fa-dna'], ['english', 'fa-book-open'], ['kiswahili', 'fa-language'], ['comput', 'fa-laptop-code'], ['history', 'fa-landmark'], ['geog', 'fa-earth-africa'], ['business', 'fa-briefcase'], ['econom', 'fa-chart-line'], ['account', 'fa-calculator'], ['psych', 'fa-brain'], ['socio', 'fa-people-group'], ['agri', 'fa-seedling'], ['art', 'fa-palette'], ['scien', 'fa-microscope']].filter(function (k) { return id.indexOf(k[0]) >= 0; })[0]; return m ? m[1] : 'fa-book'; }

    function subjectPage() {
      var all = rows.filter(function (r) { return r.subjectId === S.subject; }), years = uniq(all.map(function (r) { return r.year; })).sort(function (a, b) { return a - b; }), boards = uniq(all.map(function (r) { return r.board; })), R = here(), ST = uniq(all.map(function (r) { return stageOf(r.subjectId, r.year); })).sort(function (a, b) { return a - b; }), T = R.filter(function (r) { return r.kind === 'topic'; }), PP = R.filter(function (r) { return r.kind === 'paper'; });
      var tabs = [['topic', 'Exam questions'], ['paper', 'Past papers']].concat(admin ? [['set', 'Drawn for homework']] : []);
      var h = top('subjects', esc(subjectName(S.subject)), '', admin ? (S.tab === 'topic' ? btn('newtopic', 'fa-plus', 'Add a topic') : S.tab === 'paper' ? btn('newpaper', 'fa-plus', 'Add a past paper', 'go') : '') : '') +
        '<div class="rb-bar"><div class="rb-seg" role="group">' + tabs.map(function (t) { return '<button type="button" data-a="tab" data-id="' + t[0] + '" aria-pressed="' + (S.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>' + (S.tab === 'set' ? '' : pickList('ks', cbc(S.subject) ? 'All levels' : 'All key stages', ST.map(function (k) { return [k, stageText(k)]; })) + pickList('year', cbc(S.subject) ? 'All grades' : 'All years', years.map(function (y) { return [y, yearText(S.subject, y)]; })) + (cbc(S.subject) ? '' : pickList('board', 'All boards', boards.map(function (b) { return [b, boardName(b)]; }))) + (S.ks || S.year || S.board ? btn('clear', 'fa-xmark', 'Clear filters', 'sm') : '')) + '</div>';
      if (S.tab === 'topic') h += T.length ? '<div class="rb-list">' + T.map(function (t) { var left = t.qs.length - t.qs.filter(function (q) { return t.checked.indexOf(q.id) >= 0; }).length; return '<button type="button" class="rb-row" data-a="topic" data-id="' + esc(t.id) + '"><div><b>' + esc(t.topic) + '</b><small>' + esc(place(t)) + '. ' + plural(t.qs.length, 'question') + ', ' + plural(P.total(t.qs), 'mark') + '</small></div><div class="end">' + (admin ? (left ? '<span class="rb-tag amber">' + left + ' to check</span>' : t.qs.length ? '<span class="rb-tag good">' + ic('fa-check') + ' Checked</span>' : '') + '<span class="rb-tag ' + (t.tutors ? 'good' : 'plain') + '">' + (t.tutors ? 'Tutors can see it' : 'Studio Desk only') + '</span>' : '') + ic('fa-chevron-right') + '</div></button>'; }).join('') + '</div>' : none(all.length && (S.ks || S.year || S.board) ? 'No questions match these filters.' : 'No questions here yet.', admin && !all.length ? btn('packs', 'fa-box-open', 'See the starter packs', 'go') : '');
      if (S.tab === 'paper') h += PP.length ? '<div class="rb-list">' + PP.map(paperRow).join('') + '</div>' : none(all.length && (S.ks || S.year || S.board) ? 'No papers match these filters.' : 'No papers here yet.', '');
      if (S.tab === 'set') h += sets ? setList() : '<div class="rb-none"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Loading</div>';
      host.innerHTML = h;
      if (S.tab === 'set' && !sets) db().collection('resourceBankSets').where('subjectId', '==', S.subject).get().then(function (s) { sets = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return (b.createdAt ? b.createdAt.seconds : 0) - (a.createdAt ? a.createdAt.seconds : 0); }); if (S.tab === 'set') subjectPage(); }).catch(function (e) { toast(wrong(e), 'error'); });
    }
    function uniq(a) { return a.filter(function (x, i) { return x != null && a.indexOf(x) === i; }); }
    function pickList(k, any, L) { if (S[k] && !L.some(function (l) { return String(l[0]) === S[k]; })) L = L.concat([[S[k], k === 'ks' ? stageText(Number(S[k])) : k === 'board' ? boardName(S[k]) : yearText(S.subject, S[k])]]); return L.length < 2 && !S[k] ? '' : '<select data-s="' + k + '" aria-label="' + any + '"><option value="">' + any + '</option>' + L.map(function (l) { return '<option value="' + esc(l[0]) + '"' + (String(l[0]) === S[k] ? ' selected' : '') + '>' + esc(l[1]) + '</option>'; }).join('') + '</select>'; }
    function none(t, more) { return '<div class="rb-none">' + t + (more ? '<br>' + more : '') + '</div>'; }
    function tutorsButton(r) { return btn('share', r.tutors ? 'fa-eye' : 'fa-eye-slash', r.tutors ? 'Tutors can see it' : 'Show to tutors', 'sm' + (r.tutors ? '' : ' go'), ' data-id="' + esc(r.id) + '" title="' + (r.tutors ? 'Press to hide it from tutors' : 'Let the tutors of this subject see it') + '"'); }
    function paperRow(r) {
      var d = ' data-id="' + esc(r.id) + '"', own = r.type === 'practice';
      return '<div class="rb-row"><div><b>' + esc(r.title) + '</b><small>' + esc(yearText(r.subjectId, r.year)) + ', ' + (own ? 'Paisley Studio practice paper. ' + esc([r.note, r.minutes ? r.minutes + ' minutes' : ''].filter(Boolean).join(', ')) : esc(boardName(r.board)) + ' past paper' + (r.session ? ', ' + esc(r.session) : '')) + '</small></div><div class="end">' +
        (own ? btn('ppdf', 'fa-file-pdf', 'Paper', 'sm', d) + btn('pms', 'fa-key', 'Marking scheme', 'sm', d) : [[r.paper, 'Paper', 'fa-file-pdf'], [r.scheme, 'Marking scheme', 'fa-key']].map(function (f) { return f[0] && f[0].url ? '<a class="rb-b sm" target="_blank" rel="noopener noreferrer" href="' + esc(link(f[0].url)) + '">' + ic(f[2]) + ' ' + f[1] + '</a>' : ''; }).join('')) + (admin ? tutorsButton(r) + btn('delpaper', 'fa-trash-can', '', 'sm red', d + ' aria-label="Delete ' + esc(r.title) + '"') : '') + '</div></div>';
    }
    function setList() {
      return sets.length ? '<div class="rb-list">' + sets.map(function (s) { return '<div class="rb-row"><div><b>' + esc(s.title) + '</b><small>' + esc(place(s)) + (s.marks ? '. ' + plural(s.marks, 'mark') : '') + (s.createdAt && s.createdAt.toDate ? '. Drawn ' + s.createdAt.toDate().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '') + '</small></div><div class="end">' + (s.scheme && s.scheme.url ? '<a class="rb-b sm" target="_blank" rel="noopener noreferrer" href="' + esc(link(s.scheme.url)) + '">' + ic('fa-key') + ' Marking scheme</a>' : '') + (s.released ? '<span class="rb-tag good">' + ic('fa-check') + ' Tutors have it</span>' : btn('release', 'fa-paper-plane', 'Release to tutors', 'sm go', ' data-id="' + esc(s.id) + '"')) + '</div></div>'; }).join('') + '</div>' : none('Nothing has been drawn for homework yet. In a homework form, press Draw from Resource Bank.', '');
    }

    function topicPage() {
      var t = row(S.topic), d = ' data-id="' + esc(t.id) + '"';
      host.innerHTML = top('topics', esc(t.topic), esc(subjectName(t.subjectId)) + ', ' + esc(place(t)) + '. ' + plural(t.qs.length, 'question') + ', ' + plural(P.total(t.qs), 'mark') + '.') +
        '<div class="rb-bar">' + (t.qs.length ? btn('tpdf', 'fa-file-pdf', 'Questions PDF', '', d) + btn('tms', 'fa-key', 'Marking scheme PDF', '', d) : '') + (admin ? btn('newq', 'fa-plus', 'Add a question', '', d) + btn('links', 'fa-link', 'Links', '', d) + tutorsButton(t).replace(' sm', '') : '') + '</div>' +
        (t.links.length ? '<div class="rb-bar">' + t.links.map(function (l) { return '<a class="rb-b sm" target="_blank" rel="noopener noreferrer" href="' + esc(link(l.url)) + '">' + ic('fa-arrow-up-right-from-square') + ' ' + esc(l.label) + '</a>'; }).join('') + '</div>' : '') +
        (t.qs.map(function (q, i) { var ok = t.checked.indexOf(q.id) >= 0; return questionHtml(q, i + 1, ANSWERS + (admin ? btn('check', ok ? 'fa-circle-check' : 'fa-circle', ok ? 'Checked' : 'Mark checked', 'sm') + btn('editq', 'fa-pen', '', 'sm', ' aria-label="Edit question ' + (i + 1) + '" title="Edit"') + btn('delq', 'fa-trash-can', '', 'sm red', ' aria-label="Delete question ' + (i + 1) + '" title="Delete"') : ''), { unchecked: admin && !ok }); }).join('') || none('No questions in this topic yet.', ''));
    }
    async function saveTopic(t, patch) { var v = Object.assign({ updatedAt: now() }, patch); if (patch.qs) { delete v.qs; v.data = JSON.stringify(patch.qs); if (v.data.length > 900000) throw new Error('This topic is full. Add the question to a new topic.'); v.count = patch.qs.length; v.marks = P.total(patch.qs); } await db().collection('resourceBank').doc(t.id).update(v); Object.assign(t, patch); if (!patch.qs) return; t.count = v.count; t.marks = v.marks;
      var ids = t.qs.map(function (q) { return q.id; }); for (var k of rows.filter(function (r) { return r.type === 'practice' && r.tutors && r.questions.some(function (q) { return ids.indexOf(q) >= 0; }); })) { k.own = practice(k, rows).questions; await db().collection('resourceBank').doc(k.id).update({ data: JSON.stringify(k.own), updatedAt: now() }); } }

    host.onchange = function (e) { var k = e.target.dataset && e.target.dataset.s, was; if (!k) return; S[k] = e.target.value; if (k === 'ks') { was = (global.LMZ_KEY_STAGE_YEARS || {})[S.ks] || []; if (S.ks && was.map(String).indexOf(S.year) < 0) S.year = ''; if (!S.subject && S.ks && !S.cur) S.cur = Number(S.ks) > 20 ? 'cbc' : 'brit'; if (S.cur === 'cbc') S.board = ''; } draw(); var again = host.querySelector('[data-s=' + k + ']'); if (again) again.focus({ preventScroll: true }); };
    host.oninput = function (e) { if (e.target.hasAttribute('data-find')) { S.find = e.target.value; found(); } };
    host.addEventListener('toggle', function (e) { if (e.target.classList.contains('rb-more')) S.more = e.target.open; }, true);
    host.onclick = async function (e) {
      var t = e.target.closest('[data-a]'); if (!t || t.disabled) return; var a = t.dataset.a, id = t.dataset.id, r = id && row(id), T = S.topic && row(S.topic), card = t.closest('.rb-q'), q = card && T && T.qs.filter(function (k) { return k.id === card.dataset.q; })[0];
      try {
        if (a === 'out') return o.onBack && o.onBack();
        if (a === 'subjects') { S.subject = S.topic = ''; return draw(); } if (a === 'topics') { S.topic = ''; return draw(); }
        if (a === 'clear') { FILTERS.forEach(function (k) { S[k] = ''; }); return draw(); }
        if (a === 'cur') { S.cur = id; S.ks = S.year = ''; if (id === 'cbc') S.board = ''; draw(); return host.querySelector('[data-a=cur][aria-pressed=true]').focus({ preventScroll: true }); }
        if (a === 'subject') { S.subject = id; S.topic = ''; S.tab = 'topic'; sets = null; return draw(); }
        if (a === 'tab') { S.tab = id; return draw(); } if (a === 'topic') { S.topic = id; draw(); return host.scrollIntoView({ block: 'nearest' }); }
        if (a === 'ans') return flip(t);
        if (a === 'tpdf' || a === 'tms') return showPdf(t, { title: r.topic, subjectId: r.subjectId, subjectName: subjectName(r.subjectId), year: r.year, board: r.board, questions: r.qs }, a === 'tms');
        if (a === 'ppdf' || a === 'pms') return showPdf(t, practice(r, rows), a === 'pms');
        if (!admin) return;
        if (a === 'packs') return packs(rows, refresh);
        if (a === 'share') { var pp = { tutors: !r.tutors, updatedAt: now() }; if (r.type === 'practice' && !r.tutors) { r.own = practice(r, rows).questions; pp.data = JSON.stringify(r.own); } await db().collection('resourceBank').doc(id).update(pp); r.tutors = !r.tutors; toast(r.tutors ? 'Tutors of this subject can see it now' : 'Hidden from tutors'); return draw(); }
        if (a === 'newtopic') return newTopic(); if (a === 'newpaper') return newPaper(); if (a === 'links') return links(r); if (a === 'newq') return editQuestion(r, null);
        if (a === 'editq') return editQuestion(T, q);
        if (a === 'check') { var on = T.checked.indexOf(q.id) >= 0; await db().collection('resourceBank').doc(T.id).update({ checked: firebase.firestore.FieldValue[on ? 'arrayRemove' : 'arrayUnion'](q.id) }); T.checked = on ? T.checked.filter(function (k) { return k !== q.id; }) : T.checked.concat(q.id); return draw(); }
        if (a === 'delq') { if (!await sure('Delete this question and its marking scheme? This cannot be undone.', { title: 'Delete question', confirmLabel: 'Delete', danger: true })) return; await saveTopic(T, { qs: T.qs.filter(function (k) { return k !== q; }), removed: (T.removed || []).concat(q.id) }); return draw(); }
        if (a === 'delpaper') { if (!await sure('Delete ' + r.title + '? This cannot be undone.', { title: 'Delete paper', confirmLabel: 'Delete', danger: true })) return; await db().collection('resourceBank').doc(id).delete(); [r.paper, r.scheme].forEach(function (f) { if (f && f.storagePath) firebase.storage().ref(f.storagePath).delete().catch(function () {}); }); rows = rows.filter(function (k) { return k !== r; }); return draw(); }
        if (a === 'release') { var s = sets.filter(function (k) { return k.id === id; })[0]; t.disabled = true; await release(s, o); s.released = true; toast('Tutors have the marking scheme in Resources'); return draw(); }
      } catch (err) { t.disabled = false; toast(wrong(err), 'error'); }
    };

    function field(label, inner) { return '<div class="rb-f"><label>' + label + inner.replace(/^/, '</label>') + '</div>'; }
    function yearAndBoard() { var own = cbc(S.subject), Y = global.LMZ_KEY_STAGE_YEARS || {}, L = uniq([].concat.apply([], stagesOf(S.subject).map(function (k) { return Y[k] || []; }))).sort(function (a, b) { return a - b; }); if (!L.length) L = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]; return '<div class="rb-2">' + field(own ? 'Grade' : 'Year', '<select name="year" aria-label="' + (own ? 'Grade' : 'Year') + '">' + L.map(function (y) { return '<option' + (y === Number(S.year || 10) ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select>') + (own ? '<input type="hidden" name="board" value="cambridge">' : '') + (own ? '' : field('Exam board', '<select name="board" aria-label="Exam board">' + LMZ_BOARDS.map(function (b) { return '<option value="' + b.id + '"' + (b.id === S.board ? ' selected' : '') + '>' + esc(b.label) + '</option>'; }).join('') + '</select>')) + '</div>'; }
    function val(w, n) { return String(w.ov.querySelector('[name=' + n + ']').value).trim(); }
    function saver(w, label, fn) {
      w.foot.innerHTML = '<span class="rb-err" role="alert"></span>' + btn('', '', 'Cancel') + btn('', 'fa-check', label, 'go'); var b = w.foot.querySelectorAll('button'), er = w.foot.querySelector('.rb-err'); b[0].onclick = w.close;
      b[1].onclick = async function () { er.textContent = ''; b[1].disabled = true; w.busy = true; try { await fn(); w.busy = false; w.close(); draw(); } catch (e) { w.busy = false; er.textContent = wrong(e); b[1].disabled = false; } };
    }
    function newTopic() {
      var w = windowed('Add a topic'); w.main.innerHTML = field('Topic', '<input name="topic" maxlength="90" aria-label="Topic" placeholder="Such as Electricity">') + yearAndBoard(); w.main.querySelector('input').focus();
      saver(w, 'Add topic', async function () { var n = val(w, 'topic'); if (!n) throw new Error('Type the name of the topic.'); var ref = db().collection('resourceBank').doc(), v = { kind: 'topic', subjectId: S.subject, subjectName: subjectName(S.subject), board: val(w, 'board'), year: Number(val(w, 'year')), topic: n, order: 50, data: '[]', count: 0, marks: 0, checked: [], removed: [], links: [], tutors: false, createdBy: o.uid, createdAt: now(), updatedAt: now() }; await ref.set(v); rows.push(Object.assign({ id: ref.id }, v, { qs: [] })); rows.sort(inOrder); S.topic = ref.id; });
    }
    function links(t) {
      var w = windowed('Links for ' + t.topic); w.main.innerHTML = '<p class="rb-soft" style="margin-bottom:.8rem">Send people to a page on another site, such as a Save My Exams topic. They open it with their own login there.</p><div></div>' + btn('', 'fa-plus', 'Add a link'); var box = w.main.querySelector('div');
      function line(l) { var d = document.createElement('div'); d.className = 'rb-2 rb-f'; d.innerHTML = '<input aria-label="Name" maxlength="80" placeholder="Name" value="' + esc(l.label || '') + '"><input aria-label="Web address" maxlength="500" placeholder="https://" value="' + esc(l.url || '') + '">'; box.appendChild(d); }
      (t.links.length ? t.links : [{}]).forEach(line); w.main.querySelector('.rb-b').onclick = function () { line({}); };
      saver(w, 'Save links', async function () { var L = []; box.querySelectorAll('.rb-2').forEach(function (d) { var i = d.querySelectorAll('input'), u = i[1].value.trim(); if (!u) return; if (!link(u)) throw new Error(u + ' is not a web address.'); L.push({ label: i[0].value.trim() || 'Open page', url: link(u) }); }); await saveTopic(t, { links: L.slice(0, 12) }); });
    }
    function newPaper() {
      var w = windowed('Add a past paper'), F = {};
      w.main.innerHTML = '<p class="rb-soft" style="margin-bottom:.8rem">Past papers belong to the exam board, so they keep the board\u2019s own name and look. Link to the board\u2019s page, or upload the file if you are allowed to.</p>' + field('Name', '<input name="title" maxlength="120" aria-label="Name" placeholder="Such as Paper 2, Variant 1">') + field('Exam session', '<input name="session" maxlength="40" aria-label="Exam session" placeholder="Such as May/June 2024">') + yearAndBoard() +
        [['paper', 'Question paper'], ['scheme', 'Marking scheme']].map(function (f) { return '<div class="rb-f"><b>' + f[1] + '</b><div style="display:flex;gap:.5rem"><input name="' + f[0] + '" maxlength="500" aria-label="Link to the ' + f[1].toLowerCase() + '" placeholder="Paste a link"><button type="button" class="rb-b" data-up="' + f[0] + '">' + ic('fa-upload') + ' Upload</button></div><small class="rb-soft" data-n="' + f[0] + '"></small></div>'; }).join('') +
        '<label class="rb-tick"><input type="checkbox" name="ok"> <span>For files: we have permission to keep and share this paper with our students.</span></label>';
      w.main.querySelectorAll('[data-up]').forEach(function (b) { b.onclick = function () { var i = document.createElement('input'); i.type = 'file'; i.accept = 'application/pdf,.pdf'; i.onchange = function () { var f = i.files[0]; if (!f) return; if (f.size > MAX_FILE) return toast('That file is larger than 25 MB.', 'warning'); F[b.dataset.up] = f; w.main.querySelector('[data-n=' + b.dataset.up + ']').textContent = f.name; }; i.click(); }; });
      saver(w, 'Add paper', async function () {
        var title = val(w, 'title'); if (!title) throw new Error('Type a name for the paper.'); if ((F.paper || F.scheme) && !w.ov.querySelector('[name=ok]').checked) throw new Error('Tick the box to say you may use these files, or paste links instead.');
        var ref = db().collection('resourceBank').doc(), v = { kind: 'paper', type: 'official', subjectId: S.subject, subjectName: subjectName(S.subject), board: val(w, 'board'), year: Number(val(w, 'year')), title: title, session: val(w, 'session'), order: 60, tutors: false, createdBy: o.uid, createdAt: now(), updatedAt: now() };
        for (var k of ['paper', 'scheme']) { if (F[k]) v[k] = await put('resource-files/' + S.subject + '/rb_' + ref.id + '/' + k + '_' + F[k].name.replace(/[^\w.-]/g, '_'), F[k]); else if (val(w, k)) { if (!link(val(w, k))) throw new Error('One of the links is not a web address.'); v[k] = { name: title, url: link(val(w, k)) }; } }
        if (!v.paper) throw new Error('Add a link or a file for the question paper.'); await ref.set(v); rows.push(Object.assign({ id: ref.id }, v)); rows.sort(inOrder);
      });
    }
    /* One question: its words, and each part with its marks, answer and scheme. */
    function editQuestion(t, q) {
      var w = windowed(q ? 'Edit question' : 'Add a question', true), K = q ? JSON.parse(JSON.stringify(q)) : { sub: '', level: 1, calc: false, stem: '', fig: null, parts: [{ t: '', m: 1, a: '', s: ['B1 '] }] };
      function part(p, i) { return '<fieldset class="rb-q" data-i="' + i + '" style="margin:0 0 .7rem"><div class="rb-top" style="margin:0 0 .5rem"><h3 style="flex:1">Part (' + 'abcdefgh'[i] + ')</h3>' + (K.parts.length > 1 ? '<button type="button" class="rb-b sm red" data-rm="' + i + '">' + ic('fa-trash-can') + ' Remove</button>' : '') + '</div>' + field('Question', '<textarea rows="2" data-k="t" aria-label="Question">' + esc(p.t) + '</textarea>') + '<div class="rb-2">' + field('Marks', '<input type="number" min="1" max="20" data-k="m" aria-label="Marks" value="' + p.m + '">') + field('Answer', '<input data-k="a" maxlength="400" aria-label="Answer" value="' + esc(p.a) + '">') + '</div>' + field('How the marks are given, one line each, such as M1 Correct method', '<textarea rows="3" data-k="s" aria-label="Marking scheme">' + esc(p.s.join('\n')) + '</textarea>') + '</fieldset>'; }
      function take() { K.stem = val(w, 'stem'); K.sub = val(w, 'sub'); K.level = Number(val(w, 'level')); K.calc = val(w, 'calc') === '1'; w.main.querySelectorAll('[data-i]').forEach(function (f) { var p = K.parts[Number(f.dataset.i)]; f.querySelectorAll('[data-k]').forEach(function (i) { var v = i.value.trim(); p[i.dataset.k] = i.dataset.k === 'm' ? Number(v) : i.dataset.k === 's' ? v.split('\n').map(function (l) { return l.trim(); }).filter(Boolean) : v; }); }); }
      function show() {
        w.main.innerHTML = '<div class="rb-2">' + field('Subtopic', '<input name="sub" maxlength="60" aria-label="Subtopic" value="' + esc(K.sub) + '">') + '<div class="rb-2">' + field('Level', '<select name="level" aria-label="Level">' + [1, 2, 3].map(function (l) { return '<option value="' + l + '"' + (l === K.level ? ' selected' : '') + '>' + LEVELS[l] + '</option>'; }).join('') + '</select>') + field('Calculator', '<select name="calc" aria-label="Calculator"><option value="0">Not needed</option><option value="1"' + (K.calc ? ' selected' : '') + '>Needed</option></select>') + '</div></div>' + field('Introduction, if there is one', '<textarea name="stem" rows="2" aria-label="Introduction">' + esc(K.stem) + '</textarea>') + (K.fig ? '<p class="rb-soft">The diagram or table stays as it is.</p>' + P.figHtml(K.fig) : '') + '<p class="rb-soft" style="margin-bottom:.8rem">Type {3/4} for a fraction and {v:3|-2} for a column vector.</p>' + K.parts.map(part).join('') + (K.parts.length < 8 ? btn('', 'fa-plus', 'Add a part', '', ' data-more') : '');
        w.main.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { take(); K.parts.splice(Number(b.dataset.rm), 1); show(); }; }); var m = w.main.querySelector('[data-more]'); if (m) m.onclick = function () { take(); K.parts.push({ t: '', m: 1, a: '', s: ['B1 '] }); show(); };
      }
      show(); saver(w, 'Save question', async function () {
        take(); K.parts.forEach(function (p, i) { var n = 'Part (' + 'abcdefgh'[i] + '): '; if (!p.t) throw new Error(n + 'type the question.'); if (!p.a) throw new Error(n + 'type the answer.'); if (!(p.m > 0 && p.m <= 20) || p.m % 1) throw new Error(n + 'marks are a whole number from 1 to 20.'); var bad = p.s.filter(function (l) { return !/^[MAB]\d \S/.test(l); })[0]; if (!p.s.length || bad) throw new Error(n + 'start each marking line with M1, A1 or B1, then a space.'); var sum = p.s.reduce(function (a, l) { return a + Number(l[1]); }, 0); if (sum !== p.m) throw new Error(n + 'the marking lines add up to ' + sum + ', but the part has ' + plural(p.m, 'mark') + '.'); });
        var L = t.qs.slice(); if (q) L[L.indexOf(q)] = K; else { K.id = 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); L.push(K); } await saveTopic(t, { qs: L, checked: t.checked.filter(function (k) { return k !== K.id; }) });
      });
    }
    refresh();
  }
  /* A paper tutors can see carries its own questions, because some of its topics may still be hidden from them. */
  function practice(r, rows) { var m = byId((r.own ? [{ qs: r.own }] : []).concat(rows)); return { head: 'PRACTICE PAPER', title: r.title, subjectId: r.subjectId, subjectName: subjectName(r.subjectId), year: r.year, board: r.board, minutes: r.minutes, questions: r.questions.map(function (id) { return m[id]; }).filter(Boolean) }; }

  /* ---------- starter packs ---------- */
  async function packs(rows, done) {
    var w = windowed('Starter packs'); w.main.innerHTML = '<div class="rb-none"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Loading</div>'; w.foot.remove();
    try {
      var call = firebase.functions().httpsCallable('bankPacks'), L = (await call({ action: 'list' })).data.packs;
      w.main.innerHTML = '<p class="rb-soft" style="margin-bottom:.8rem">Original questions written for Paisley Studio. They arrive hidden from tutors and marked Not checked yet, so you can look them over first.</p><div class="rb-list">' + L.map(function (p) { var had = rows.some(function (r) { return r.packId === p.id; }); return '<div class="rb-row"><div><b>' + esc(p.name) + '</b><small>' + esc(boardName(p.board)) + '. ' + plural(p.topics, 'topic') + ', ' + plural(p.questions, 'question') + ', ' + plural(p.papers, 'practice paper') + '</small></div><div class="end">' + (had ? '<span class="rb-tag good">In the bank</span>' : '') + btn('', had ? 'fa-rotate' : 'fa-plus', had ? 'Check for new' : 'Add', 'sm' + (had ? '' : ' go'), ' data-p="' + esc(p.id) + '"') + '</div></div>'; }).join('') + '</div>';
      w.main.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = async function () { b.disabled = true; b.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Adding'; try { var n = (await call({ action: 'add', id: b.dataset.p })).data.added; w.close(); toast(n ? plural(n, 'question') + ' added' : 'Nothing new to add'); done(); } catch (e) { b.disabled = false; b.textContent = 'Try again'; toast(wrong(e), 'error'); } }; });
    } catch (e) { w.main.innerHTML = '<div class="rb-none">' + esc(wrong(e)) + '</div>'; }
  }

  /* =====================================================
     Draw from Resource Bank (the homework form)
     -> { title, file | link, marks, questions, spec, official, when: 'now' | 'later' }
  ===================================================== */
  function draw(o) {
    return new Promise(function (resolve) {
      var c = o.cls, w = windowed('Draw from Resource Bank', true), rows = [], map = {}, picked = [], result = null, S = { tab: 'topic', topic: '', level: '', calc: '', find: '', board: typeof lmzBoardOf === 'function' ? lmzBoardOf(c) : c.board || 'cambridge' };
      w.onclose = function () { resolve(result); }; w.main.innerHTML = '<div class="rb-none"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Opening the bank</div>';
      load({ role: 'admin', subjectId: c.subjectId }).then(function (r) { rows = r.filter(function (k) { return Number(k.year) === Number(c.year) && k.board === S.board; }).sort(inOrder); map = byId(rows); begin(); }).catch(function (e) { w.main.innerHTML = '<div class="rb-none">' + esc(wrong(e)) + '</div>'; });
      function topics() { return rows.filter(function (r) { return r.kind === 'topic' && r.qs.length; }); }
      function begin() {
        if (!rows.length) { w.main.innerHTML = '<div class="rb-none">The bank has nothing for ' + esc(subjectName(c.subjectId)) + ', ' + esc(place({ subjectId: c.subjectId, year: c.year, board: S.board })) + ' yet.<br>Add some in Resources, under Learning Resources Bank.</div>'; w.foot.innerHTML = ''; return; }
        w.main.className = 'rb-draw'; w.main.innerHTML = '<section><div class="rb-bar"><div class="rb-seg" role="group"><button type="button" data-tab="topic" aria-pressed="true">Exam questions</button><button type="button" data-tab="paper" aria-pressed="false">Past papers</button></div><span data-f style="display:contents"><select data-s="topic" aria-label="Topic"><option value="">All topics</option>' + topics().map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.topic) + '</option>'; }).join('') + '</select><select data-s="level" aria-label="Level"><option value="">Any level</option>' + [1, 2, 3].map(function (l) { return '<option value="' + l + '">' + LEVELS[l] + '</option>'; }).join('') + '</select><select data-s="calc" aria-label="Calculator"><option value="">Calculator or not</option><option value="0">No calculator</option><option value="1">Calculator</option></select><input type="search" data-s="find" placeholder="Search" aria-label="Search the questions" style="width:140px"></span></div><div data-list></div></section><aside aria-live="polite"></aside>';
        var t = topics().filter(function (k) { return o.topicTitle && (k.topic.toLowerCase().indexOf(o.topicTitle.toLowerCase()) >= 0 || o.topicTitle.toLowerCase().indexOf(k.topic.toLowerCase()) >= 0); })[0]; if (t) { S.topic = t.id; w.main.querySelector('[data-s=topic]').value = t.id; }
        w.foot.innerHTML = '<span class="rb-err" role="alert"></span>' + btn('cancel', '', 'Cancel') + btn('use', 'fa-check', 'Use in homework', 'go'); list(); side();
      }
      function found() { var q = S.find.toLowerCase(); return [].concat.apply([], topics().filter(function (t) { return !S.topic || t.id === S.topic; }).map(function (t) { return t.qs.filter(function (k) { return (!S.level || String(k.level) === S.level) && (!S.calc || String(+!!k.calc) === S.calc) && (!q || (t.topic + ' ' + k.sub + ' ' + k.stem + ' ' + k.parts.map(function (p) { return p.t; }).join(' ')).toLowerCase().indexOf(q) >= 0); }).map(function (k) { return { q: k, ok: t.checked.indexOf(k.id) >= 0 }; }); })); }
      function list() {
        var box = w.main.querySelector('[data-list]'), papers = rows.filter(function (r) { return r.kind === 'paper'; }), L;
        if (S.tab === 'paper') { box.innerHTML = papers.length ? '<div class="rb-list">' + papers.map(function (r) { var own = r.type === 'practice', p = own && practice(r, rows); return '<div class="rb-row"><div><b>' + esc(r.title) + '</b><small>' + (own ? 'Paisley Studio practice paper. ' + plural(p.questions.length, 'question') + ', ' + plural(P.total(p.questions), 'mark') + '. ' + esc(r.note || '') : esc(boardName(r.board)) + ' past paper' + (r.session ? ', ' + esc(r.session) : '')) + '</small></div><div class="end">' + btn('paper', 'fa-arrow-right', own ? 'Put its questions in' : 'Use this paper', 'sm go', ' data-id="' + esc(r.id) + '"') + '</div></div>'; }).join('') + '</div>' : '<div class="rb-none">No past papers for this class yet.</div>'; return; }
        L = found(); box.innerHTML = L.map(function (k, i) { var on = picked.indexOf(k.q.id) >= 0; return questionHtml(k.q, i + 1, ANSWERS + btn('pick', on ? 'fa-check' : 'fa-plus', on ? 'Added' : 'Add', 'sm' + (on ? '' : ' go')), { on: on, unchecked: !k.ok }); }).join('') || '<div class="rb-none">No questions match. Change the filters.</div>';
      }
      function chosen() { return picked.map(function (id) { return map[id]; }).filter(Boolean); }
      var title = '', touched = false, official = null, when = 'now';
      function named() { var Q = chosen(), T = topics().filter(function (t) { return t.qs.some(function (q) { return picked.indexOf(q.id) >= 0; }); }).map(function (t) { return t.topic; }); return official ? official.title : T.length && T.length < 3 ? T.join(' and ') : Q.length ? 'Mixed practice' : ''; }
      function side() {
        var a = w.main.querySelector('aside'), Q = chosen(), sum = P.total(Q); if (!touched) title = named();
        a.innerHTML = '<h3>This homework</h3>' + (official ? '<div class="rb-pick" style="margin-top:.7rem"><div><b>' + esc(official.title) + '</b>' + btn('unpaper', 'fa-xmark', '', 'sm bare', ' aria-label="Take it out"') + '</div><p class="rb-soft">' + esc(boardName(official.board)) + ' past paper. It keeps the board\u2019s own name and look.</p></div>' :
          '<div class="rb-sum"><div><b>' + Q.length + '</b>questions</div><div><b>' + sum + '</b>marks</div><div><b>' + Math.round(sum * 1.2) + '</b>minutes</div></div>') +
          '<div class="rb-f"><label for="rbT">Title on the paper</label><input id="rbT" maxlength="90" value="' + esc(title) + '"></div>' +
          (official ? '' : '<div class="rb-f"><b>Choose for me</b><div style="display:flex;gap:.4rem"><input type="number" data-want min="5" max="100" value="' + (sum || 25) + '" aria-label="Marks to aim for" style="width:76px!important"><span class="rb-soft" style="align-self:center;flex:1">marks, from the filters</span>' + btn('auto', 'fa-wand-magic-sparkles', 'Choose') + '</div></div>') +
          '<div class="rb-f"><b>Tutors get the marking scheme</b><label class="rb-tick"><input type="radio" name="rbW" value="now"' + (when === 'now' ? ' checked' : '') + '><span>As soon as I save the homework</span></label><label class="rb-tick" style="margin-top:.4rem"><input type="radio" name="rbW" value="later"' + (when === 'later' ? ' checked' : '') + '><span>Later. I will release it from the bank</span></label></div>' +
          (Q.length && !official ? '<div class="rb-bar" style="margin:.2rem 0 .7rem"><b style="flex:1;font-size:.86rem">Marking scheme so far</b>' + btn('see', 'fa-file-pdf', 'Paper', 'sm') + btn('seems', 'fa-key', 'Scheme', 'sm') + '</div>' : '') +
          (official ? '' : Q.map(function (q, i) { return '<div class="rb-pick" data-id="' + esc(q.id) + '"><div><b>' + (i + 1) + '. ' + esc(q.sub) + ' [' + marks(q) + ']</b>' + btn('up', 'fa-arrow-up', '', 'sm bare', (i ? '' : ' disabled') + ' aria-label="Move up"') + btn('out', 'fa-xmark', '', 'sm bare', ' aria-label="Take out"') + '</div><ul>' + q.parts.map(function (p, k) { return '<li>' + (q.parts.length > 1 ? '(' + 'abcdefgh'[k] + ') ' : '') + P.html(p.a) + '</li>'; }).join('') + '</ul></div>'; }).join('') || '<p class="rb-soft">Add questions from the left. The marking scheme builds itself here as you choose.</p>');
        w.foot.querySelector('[data-a=use]').disabled = !Q.length && !official;
      }
      /* A fair spread: the filters' questions, easier ones first, from as many subtopics as possible, close to the marks asked for. */
      function auto(want) {
        var L = found().sort(function (a, b) { return b.ok - a.ok || Math.random() - 0.5; }), used = {}, out = [], sum = 0;
        for (var turn = 0; turn < 6 && sum < want; turn++) L.forEach(function (k) { var m = marks(k.q); if (out.indexOf(k.q) >= 0 || (used[k.q.sub] || 0) > turn || sum + m > want + 1) return; out.push(k.q); used[k.q.sub] = (used[k.q.sub] || 0) + 1; sum += m; });
        picked = out.sort(function (a, b) { return a.level - b.level; }).map(function (q) { return q.id; }); return sum;
      }
      function spec() { return { title: title || named() || 'Homework', subjectId: c.subjectId, subjectName: subjectName(c.subjectId), year: c.year, board: S.board, questions: chosen() }; }
      w.ov.addEventListener('input', function (e) { var t = e.target; if (t.dataset.s) { S[t.dataset.s] = t.value; list(); } if (t.id === 'rbT') { title = t.value.trim(); touched = !!title; } if (t.name === 'rbW') when = t.value; });
      w.ov.addEventListener('click', async function (e) {
        var t = e.target.closest('button'); if (!t || t.disabled) return; var a = t.dataset.a, er = w.foot.querySelector('.rb-err'), card = t.closest('.rb-q'), pk = t.closest('.rb-pick'), i;
        if (t.dataset.tab) { S.tab = t.dataset.tab; w.main.querySelectorAll('[data-tab]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === t)); }); w.main.querySelector('[data-f]').style.display = S.tab === 'topic' ? 'contents' : 'none'; return list(); }
        if (a === 'ans') return flip(t); if (a === 'cancel') return w.close();
        if (a === 'pick') { i = picked.indexOf(card.dataset.q); if (i < 0) picked.push(card.dataset.q); else picked.splice(i, 1); official = null; var on = i < 0; card.classList.toggle('on', on); t.classList.toggle('go', !on); t.innerHTML = ic(on ? 'fa-check' : 'fa-plus') + (on ? ' Added' : ' Add'); return side(); }
        if (a === 'out' || a === 'up') { i = picked.indexOf(pk.dataset.id); var id = picked.splice(i, 1)[0]; if (a === 'up') picked.splice(i - 1, 0, id); if (S.tab === 'topic') list(); return side(); }
        if (a === 'auto') { var want = Math.max(5, Math.min(100, Number(w.main.querySelector('[data-want]').value) || 25)), got = auto(want); if (S.tab === 'topic') list(); side(); return toast(got ? plural(picked.length, 'question') + ' chosen, ' + plural(got, 'mark') : 'No questions fit. Change the filters.', got ? 'success' : 'warning'); }
        if (a === 'paper') { var r = rows.filter(function (k) { return k.id === t.dataset.id; })[0]; if (r.type === 'practice') { picked = practice(r, rows).questions.map(function (q) { return q.id; }); official = null; title = r.title; touched = true; } else { official = r; picked = []; touched = false; } return side(); }
        if (a === 'unpaper') { official = null; return side(); }
        if (a === 'see' || a === 'seems') return showPdf(t, spec(), a === 'seems');
        if (a === 'use') {
          er.textContent = ''; t.disabled = true; w.busy = true; var was = t.innerHTML; t.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Making the paper';
          try {
            if (official) result = { title: title || official.title, official: official, when: when, questions: [], marks: 0 };
            else { var sp = spec(), raw = chosen().filter(function (q) { return rows.some(function (r) { return r.kind === 'topic' && r.qs.indexOf(q) >= 0 && r.checked.indexOf(q.id) < 0; }); }).length; w.busy = false; if (raw && !await sure(plural(raw, 'question') + ' in this homework ' + (raw === 1 ? 'has' : 'have') + ' not been marked as checked. Use ' + (raw === 1 ? 'it' : 'them') + ' anyway?', { title: 'Not checked yet', confirmLabel: 'Use anyway' })) { t.disabled = false; t.innerHTML = was; return; } w.busy = true; result = { title: sp.title, spec: sp, file: await pdfFile(sp, false), when: when, questions: picked.slice(), marks: P.total(sp.questions) }; }
            w.busy = false; w.close();
          } catch (x) { w.busy = false; result = null; t.disabled = false; t.innerHTML = was; er.textContent = wrong(x); }
        }
      });
    });
  }

  /* ---------- once the homework is saved ---------- */
  async function keep(d, o) {
    var c = o.cls, ref = db().collection('resourceBankSets').doc(), sch = null, board = typeof lmzBoardOf === 'function' ? lmzBoardOf(c) : c.board || 'cambridge';
    if (d.official) sch = d.official.scheme || null; else sch = await put('resource-files/' + c.subjectId + '/rb_' + ref.id + '/marking_scheme.pdf', await pdfFile(d.spec, true));
    var s = { title: d.title, cid: c.id, subjectId: c.subjectId, subjectName: c.subjectName || subjectName(c.subjectId), keyStage: c.keyStage || keyStageOf(c.year, c.subjectId), year: c.year == null ? null : c.year, board: board, assignmentId: o.aid, assignmentTitle: o.title || '', topicId: o.topicId || '', topicTitle: o.topicTitle || '', questions: d.questions, marks: d.marks, scheme: sch ? { name: sch.name || 'Marking scheme.pdf', url: sch.url, storagePath: sch.storagePath || '', size: sch.size || 0, type: sch.type || '' } : null, released: false, createdBy: o.uid, createdAt: now() };
    await ref.set(s); if (d.when === 'now' && sch) await release(Object.assign({ id: ref.id }, s), o); return ref.id;
  }
  /* The marking scheme goes into the tutors' Resources folder, where they are told about it. */
  async function release(s, o) {
    if (!s.scheme) throw new Error('This paper has no marking scheme to release.');
    var file = s.scheme.storagePath || s.scheme.type, b = db().batch();
    b.set(db().collection('classroomResources').doc('rb_' + s.id), { title: s.title + ' \u2014 marking scheme', category: 'Marking scheme', workType: 'homework', workSourceId: s.assignmentId || '', sourceTitle: s.assignmentTitle || '', note: '', cid: s.cid || '', subjectId: s.subjectId, subjectName: s.subjectName, keyStage: s.keyStage || '', year: s.year, board: s.board || '', topicId: s.topicId || '', topicTitle: s.topicTitle || '', files: file ? [s.scheme] : [], links: file ? [] : [{ label: 'Marking scheme', url: s.scheme.url }], withdrawn: false, createdBy: o.uid || '', createdByName: o.name || 'Studio Desk', createdAt: now(), updatedAt: now(), msgCount: 0, unreadAdmin: false, unreadTutor: true });
    b.update(db().collection('resourceBankSets').doc(s.id), { released: true, releasedAt: now() }); await b.commit();
  }
  global.ResourceBank = { mount: mount, draw: draw, keep: keep };
})(window);
